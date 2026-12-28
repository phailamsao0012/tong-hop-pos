// Phần máy chủ cho app Android (28/12/2026, plan android-du-nhu-iphone): tải bản cài, báo bản mới, thông báo đẩy FCM. Khoá và số liệu đều là đồ giả.
import assert from 'node:assert/strict';
import { createHash, createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { env } from 'cloudflare:workers';
import { emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { GET as hoi } from '../app/api/app/android/route';
import { GET as tai } from '../app/api/app/android/tai/route';
import { createChatApp } from '../chat/app';
import { apnsPayload } from '../chat/lib/apns';
import { docKhoaFcm, Fcm, fcmMessage } from '../chat/lib/fcm';
import { khoApk } from '../pc/apk';
import { docBanMoi, type TraLoiBan } from '../lib/shared/ban-android';
import { RULES_VERSION } from '../chat/lib/kho';
import { signChatTicket } from '../lib/chat/ve';

const sha = (b: string) => createHash('sha256').update(b).digest('hex');
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const KHOA = JSON.stringify({ type: 'service_account', project_id: 'du-an-thu', client_email: 'gui@du-an-thu.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const TOKEN = `${'a'.repeat(22)}:APA91b${'Z'.repeat(120)}`;

void test('ban-moi.json: thiếu trường, tên tệp lạ, bắt buộc cao hơn bản đang phát thì coi như chưa có bản', () => {
  const du = { maBan: 3, tenBan: '1.0', tep: 'megatech-1.0.apk', sha256: 'A'.repeat(64), ngay: '2026-12-28', ghiChu: ['Bản đầu', '', 5], batBuocTu: 2 };
  assert.deepEqual(docBanMoi(`\uFEFF${JSON.stringify(du)}`), { ...du, sha256: 'a'.repeat(64), ghiChu: ['Bản đầu'] });
  for (const sai of [{ maBan: 0 }, { maBan: '3' }, { tenBan: 'a"b' }, { sha256: 'x' }, { tep: 5 }, { batBuocTu: 4 }, { batBuocTu: -1 }]) assert.equal(docBanMoi(JSON.stringify({ ...du, ...sai })), null, JSON.stringify(sai));
  for (const sai of [null, '', 'hỏng', '[]', 'null']) assert.equal(docBanMoi(sai), null);
});

void test('tải bản cài: phải đăng nhập, báo bản mới và bắt buộc, tệp sai mã SHA256 hoặc nằm ngoài thư mục thì không phát', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'apk-')), { raw } = emptyDb(), e = env as unknown as { APK?: unknown };
  const ghi = (x: object) => writeFileSync(join(dir, 'ban-moi.json'), JSON.stringify({ maBan: 12, tenBan: '1.2', tep: 'app.apk', sha256: sha('noi dung apk'), ngay: '2026-12-28', ghiChu: ['Sửa lỗi'], batBuocTu: 10, ...x }));
  const goi = async (q = '') => (await hoi(new Request(`https://x/api/app/android${q}`))).json() as Promise<TraLoiBan>;
  const taiVe = () => tai(new Request('https://x/api/app/android/tai'));
  try {
    assert.equal((await hoi(new Request('https://x/api/app/android'))).status, 401);
    assert.equal((await taiVe()).status, 401);
    await loginAs(raw, 'staff', { views: [], team: 'sale' });
    delete e.APK;
    assert.deepEqual(await goi(), { coBan: false });
    e.APK = khoApk(dir);
    assert.deepEqual(await goi('?maBan=1'), { coBan: false });
    assert.equal((await taiVe()).status, 404);
    writeFileSync(join(dir, 'app.apk'), 'noi dung apk'); ghi({});
    const b = async (q: string) => { const r = await goi(q); return r.coBan ? [r.coMoi, r.batBuoc] : null; };
    assert.deepEqual([await b(''), await b('?maBan=9'), await b('?maBan=10'), await b('?maBan=12'), await b('?maBan=13')], [[false, false], [true, true], [true, false], [false, false], [false, false]]);
    assert.equal((await hoi(new Request('https://x/api/app/android?maBan=abc'))).status, 400);
    const r = await taiVe();
    assert.deepEqual([r.status, r.headers.get('content-type'), r.headers.get('content-length'), r.headers.get('content-disposition'), await r.text()], [200, 'application/vnd.android.package-archive', '12', 'attachment; filename="MEGATECH-1.2.apk"', 'noi dung apk']);
    assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='app.tai-android'").get()!.n, 1);
    // Chép dở hoặc sai tệp: không phát.
    ghi({ sha256: sha('khac') }); assert.equal((await taiVe()).status, 404);
    ghi({ tep: '../bi-mat.apk' }); assert.equal((await taiVe()).status, 404);
    ghi({ tep: 'ban-moi.json' }); assert.equal((await taiVe()).status, 404);
  } finally { delete e.APK; logout(); rmSync(dir, { recursive: true, force: true }); }
});

void test('FCM: xin phép một lần cho nhiều tin, ký đúng khoá; phép hỏng xin lại một lần; máy gỡ app thì đánh dấu bỏ', async () => {
  let gio = 1_800_000_000_000, xin = 0; const tin: { auth: string; body: ReturnType<typeof fcmMessage> }[] = [];
  let tra: (n: number) => Response = () => Response.json({ name: 'ok' });
  const fetcher = (async (url: string, init: RequestInit) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      const jwt = new URLSearchParams(init.body as string).get('assertion')!, [h, p, s] = jwt.split('.');
      assert.ok(verify('sha256', Buffer.from(`${h}.${p}`), createPublicKey(publicKey.export({ type: 'spki', format: 'pem' })), Buffer.from(s, 'base64url')));
      const c = JSON.parse(Buffer.from(p, 'base64url').toString()) as { iat: number; exp: number };
      assert.equal(c.exp - c.iat, 3600);
      return Response.json({ access_token: `phep-${++xin}`, expires_in: 3600 });
    }
    assert.equal(url, 'https://fcm.googleapis.com/v1/projects/du-an-thu/messages:send');
    tin.push({ auth: new Headers(init.headers).get('authorization')!, body: JSON.parse(init.body as string) });
    return tra(tin.length);
  }) as typeof fetch;
  const fcm = new Fcm(docKhoaFcm(KHOA), { clock: () => gio, fetcher }), p = apnsPayload({ roomName: 'Nhóm A', direct: false, fromName: 'Một', text: 'họp', badge: 3, roomId: 'c1', msgId: 'm1' });
  assert.deepEqual(await Promise.all([fcm.send(TOKEN, p), fcm.send(TOKEN, p)]), [{ status: 200, dead: false }, { status: 200, dead: false }]);
  assert.equal(xin, 1);
  assert.deepEqual([tin[0].body.message.notification, tin[0].body.message.data], [{ title: 'Nhóm A', body: 'Một: họp' }, { roomId: 'c1', msgId: 'm1' }]);
  gio += 56 * 60_000; await fcm.send(TOKEN, p);
  assert.equal(xin, 2, 'phép sắp hết hạn thì xin mới');
  const loi = (status: number, code: string) => Response.json({ error: { status: code, details: [{ errorCode: code }] } }, { status });
  tra = () => loi(401, 'UNAUTHENTICATED');
  assert.deepEqual(await fcm.send(TOKEN, p), { status: 401, reason: 'UNAUTHENTICATED', dead: false });
  assert.equal(xin, 3, 'chỉ xin lại một lần');
  tra = () => loi(404, 'UNREGISTERED'); assert.equal((await fcm.send(TOKEN, p)).dead, true);
  tra = () => loi(503, 'UNAVAILABLE'); assert.equal((await fcm.send(TOKEN, p)).dead, false);
  tra = () => { throw new Error('mất mạng'); }; assert.deepEqual(await fcm.send(TOKEN, p), { status: 0, reason: 'mất mạng', dead: false });
  for (const sai of ['', '{}', JSON.stringify({ project_id: 'du-an-thu', client_email: 'a', private_key: 'BIMAT' })]) assert.throws(() => docKhoaFcm(sai), (x: Error) => !x.message.includes('BIMAT'));
});

void test('máy chủ chat: máy Android đăng ký rồi nhận tin, không cần khoá Apple; chưa có khoá FCM thì im lặng', async () => {
  const SECRET = 'khoa-thu-khong-that-1234';
  const chay = async (fcm: Pick<Fcm, 'send'> | null) => {
    const dir = mkdtempSync(join(tmpdir(), 'chat-fcm-'));
    const app = createChatApp({ dbFile: join(dir, 'c.sqlite'), filesDir: join(dir, 'tep'), secret: SECRET, webUrl: 'http://127.0.0.1:9', apns: null, fcm: fcm as Fcm | null, timers: false, minFreeBytes: 0, webFetcher: (async () => Response.json({ people: ['u1', 'u2'].map((uid) => ({ uid, name: uid, title: null, team: null })), teams: [] })) as typeof fetch });
    const port = await new Promise<number>((r) => app.server.listen(0, '127.0.0.1', () => r((app.server.address() as { port: number }).port)));
    const goi = async (uid: string, path: string, body?: unknown, method = 'POST') => {
      const ve = await signChatTicket(SECRET, { uid, name: uid, demo: false, sid: '', exp: Date.now() + 60_000 });
      const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { Authorization: `Bearer ${ve}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: r.status, data: await r.json() as { id: string } };
    };
    for (const u of ['u1', 'u2']) await goi(u, '/api/noi-quy', { version: RULES_VERSION });
    return { app, goi, xong: async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); } };
  };
  const gui: { token: string; than: string }[] = [];
  const a = await chay({ send: (token, p) => { gui.push({ token, than: p.aps.alert.body }); return Promise.resolve({ status: 404, reason: 'UNREGISTERED', dead: true }); } });
  try {
    for (const sai of [{ loai: 'android', token: 'ngan' }, { loai: 'android', token: `${TOKEN}/../x` }, { loai: 'android', token: TOKEN, bundle: 'app.la' }, { token: TOKEN }]) assert.equal((await a.goi('u2', '/api/thiet-bi', sai)).status, 400);
    assert.equal((await a.goi('u2', '/api/thiet-bi', { loai: 'android', token: TOKEN })).status, 200);
    assert.equal(a.app.kho.devices('u2')[0].env, 'android');
    const phong = (await a.goi('u1', '/api/phong/rieng', { uid: 'u2' })).data;
    assert.equal((await a.goi('u1', `/api/phong/${phong.id}/tin`, { clientId: 'c1', text: 'chào' })).status, 200);
    for (let i = 0; i < 50 && a.app.kho.devices('u2').length; i++) await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(gui, [{ token: TOKEN, than: 'chào' }]);
    assert.equal(a.app.kho.devices('u2').length, 0, 'máy đã gỡ app thì bỏ khỏi danh sách');
    await a.goi('u2', '/api/thiet-bi', { loai: 'android', token: TOKEN });
    assert.equal((await a.goi('u2', `/api/thiet-bi/${encodeURIComponent(TOKEN)}`, undefined, 'DELETE')).status, 200);
    assert.equal(a.app.kho.devices('u2').length, 0);
  } finally { await a.xong(); }
  const b = await chay(null);
  try {
    await b.goi('u2', '/api/thiet-bi', { loai: 'android', token: TOKEN });
    const phong = (await b.goi('u1', '/api/phong/rieng', { uid: 'u2' })).data;
    assert.equal((await b.goi('u1', `/api/phong/${phong.id}/tin`, { clientId: 'c1', text: 'chào' })).status, 200);
    assert.equal(b.app.kho.devices('u2').length, 1);
  } finally { await b.xong(); }
});
