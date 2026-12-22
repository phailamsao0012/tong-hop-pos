// Máy chủ nhắn tin chạy thật trên cổng ngẫu nhiên (plan 2026-12-12-nhan-tin-trong-app, C3–C10): vé, REST, WebSocket, tệp, APNs giả, nội bộ.
// Mọi tên, khoá đều là đồ ảo trong test; không gọi mạng ngoài.
import assert from 'node:assert/strict';
import { generateKeyPairSync, createPublicKey, verify } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createH2 } from 'node:http2';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createChatApp } from '../chat/app';
import { Apns, apnsJwt, apnsPayload } from '../chat/lib/apns';
import { RULES_VERSION } from '../chat/lib/kho';
import { parseMultipart } from '../chat/lib/multipart';
import { buildChatDirectory } from '../lib/chat/danh-ba';
import { CHAT_SECRET_HEADER, signChatTicket, verifyChatTicket } from '../lib/chat/ve';

const SECRET = 'khoa-thu-chi-dung-trong-test-123';
const listen = (s: { listen: (p: number, h: string, cb: () => void) => unknown; address: () => unknown }) => new Promise<number>((r) => s.listen(0, '127.0.0.1', () => r((s.address() as AddressInfo).port)));

void test('vé chat: ký, kiểm, hết hạn, sai khoá, sửa nội dung', async () => {
  const now = Date.parse('2026-12-12T03:00:00Z');
  const tok = await signChatTicket(SECRET, { uid: 'u1', name: 'Người Một', demo: false, sid: 'x', exp: now + 1000 });
  assert.equal((await verifyChatTicket(SECRET, tok, now))?.uid, 'u1');
  assert.equal(await verifyChatTicket(SECRET, tok, now + 1000), null);
  assert.equal(await verifyChatTicket(`${SECRET}x`, tok, now), null);
  const [body, sig] = tok.split('.');
  const forged = Buffer.from(JSON.stringify({ uid: 'owner', name: 'x', demo: false, sid: '', exp: now + 1000 })).toString('base64url');
  assert.equal(await verifyChatTicket(SECRET, `${forged}.${sig}`, now), null);
  assert.equal(await verifyChatTicket(SECRET, `${body}`, now), null);
  await assert.rejects(signChatTicket('ngan', { uid: 'u1', name: '', demo: false, sid: '', exp: now }));
});

void test('danh bạ chat: tài khoản ↔ hồ sơ ↔ POS, team web tổng trước, team web nhân sự sau', () => {
  const dir = buildChatDirectory({
    users: [{ id: 'u1', name: 'Một', title: null, employee_id: 'e1' }, { id: 'u2', name: 'Hai', title: 'Kế toán', employee_id: 'e2' }, { id: 'u3', name: 'Ba', title: null, employee_id: 'e3' }, { id: 'u4', name: 'Bốn', title: null, employee_id: null }],
    posTeam: [
      { pos_user_id: 'p1', employee_id: 'e1', team: 'HR A', title: 'Sale', leader_employee_id: 'e3' },
      { pos_user_id: 'p2', employee_id: 'e2', team: 'HR A', title: null, leader_employee_id: 'e3' },
      { pos_user_id: 'p3', employee_id: 'e3', team: 'HR A', title: 'Leader', leader_employee_id: null },
      { pos_user_id: 'p9', employee_id: 'e9', team: 'Chưa vào team', title: null, leader_employee_id: null },
    ],
    webTeams: [{ id: 'wt_1', name: 'Team Web', dept: 'sale', office: null, memberIds: ['p1', 'p2'], leaderPosId: 'p1' }],
  });
  assert.deepEqual(dir.teams, [{ key: 'wt_1', name: 'Team Web', uids: ['u1', 'u2'], leaderUids: ['u1'] }, { key: 'hr:HR A', name: 'HR A', uids: ['u3'], leaderUids: [] }]);
  assert.deepEqual(dir.people.map((p) => [p.uid, p.title, p.team]), [['u1', 'Sale', 'Team Web'], ['u2', 'Kế toán', 'Team Web'], ['u3', 'Leader', 'HR A'], ['u4', null, null]]);
});

void test('multipart: tách trường và tệp, tên tiếng Việt', () => {
  const b = 'XyZ';
  const body = Buffer.concat([Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="kind"\r\n\r\nanh\r\n--${b}\r\nContent-Disposition: form-data; name="file"; filename="ảnh 1.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([1, 2, 13, 10, 3]), Buffer.from(`\r\n--${b}--\r\n`)]);
  const parts = parseMultipart(body, b);
  assert.equal(parts[0].data.toString(), 'anh');
  assert.equal(parts[1].filename, 'ảnh 1.jpg');
  assert.deepEqual([...parts[1].data], [1, 2, 13, 10, 3]);
});

void test('APNs: JWT ES256 kiểm được bằng khoá công khai, nội dung thông báo', () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const jwt = apnsJwt({ keyPem: pem, keyId: 'KEY123', teamId: 'TEAM123' }, 1_800_000_000);
  const [h, p, s] = jwt.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url').toString()), { alg: 'ES256', kid: 'KEY123' });
  assert.deepEqual(JSON.parse(Buffer.from(p, 'base64url').toString()), { iss: 'TEAM123', iat: 1_800_000_000 });
  assert.ok(verify('sha256', Buffer.from(`${h}.${p}`), { key: createPublicKey(privateKey), dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
  const pay = apnsPayload({ roomName: 'Nhóm A', direct: false, fromName: 'Một', fileKind: 'anh', badge: 3, roomId: 'c_1', msgId: 'm_1' });
  assert.equal(pay.aps.alert.body, 'Một: đã gửi 1 ảnh');
  assert.equal(pay.aps.badge, 3);
});

void test('máy chủ chat: nội quy, WS gửi/nhận/đang soạn/đã xem, tệp 50 MB, APNs giả, thu hồi vé', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chat-thu-'));
  // Web tổng giả: trả danh bạ khi đúng khoá.
  const web = createServer((req, res) => {
    if (req.url !== '/api/chat-noi-bo/danh-ba' || req.headers[CHAT_SECRET_HEADER] !== SECRET) { res.writeHead(403).end('{}'); return; }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ people: [{ uid: 'u1', name: 'Người Một', title: 'Sale', team: 'A' }, { uid: 'u2', name: 'Người Hai', title: null, team: 'A' }, { uid: 'u3', name: 'Người Ba', title: null, team: null }], teams: [{ key: 'wt_a', name: 'Team A', uids: ['u1', 'u2'], leaderUids: ['u1'] }] }));
  });
  // APNs giả (HTTP/2 không TLS): ghi lại yêu cầu, trả 410 cho thiết bị chết.
  const pushes: { path: string; topic: string; type: string; body: string }[] = [];
  const h2 = createH2((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => { body += c; });
    req.on('end', () => {
      pushes.push({ path: String(req.headers[':path']), topic: String(req.headers['apns-topic']), type: String(req.headers['apns-push-type']), body });
      if (String(req.headers[':path']).includes('dead')) { res.writeHead(410); res.end('{"reason":"Unregistered"}'); } else { res.writeHead(200); res.end(); }
    });
  });
  const [webPort, h2Port] = await Promise.all([listen(web), listen(h2)]);
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const apns = new Apns({ keyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), keyId: 'K', teamId: 'T', hosts: { prod: `http://127.0.0.1:${h2Port}`, sandbox: `http://127.0.0.1:${h2Port}` } });
  const app = createChatApp({ dbFile: join(dir, 'chat.sqlite'), filesDir: join(dir, 'tep'), backupDir: join(dir, 'sao-luu'), secret: SECRET, webUrl: `http://127.0.0.1:${webPort}`, apns, timers: false, minFreeBytes: 0 });
  const port = await listen(app.server);
  const base = `http://127.0.0.1:${port}`;
  // eslint-disable-next-line typescript/no-explicit-any -- sự kiện / JSON trả về đọc tự do trong test
  type Ev = Record<string, any>;
  const tickets: Record<string, string> = {};
  for (const u of ['u1', 'u2', 'u3']) tickets[u] = await signChatTicket(SECRET, { uid: u, name: `Tên ${u}`, demo: false, sid: '', exp: Date.now() + 3600_000 });
  const call = async (uid: string, path: string, init: { method?: string; body?: unknown; raw?: BodyInit; type?: string } = {}) => {
    const res = await fetch(`${base}${path}`, { method: init.method ?? (init.body || init.raw ? 'POST' : 'GET'), headers: { Authorization: `Bearer ${tickets[uid]}`, ...(init.raw ? (init.type ? { 'Content-Type': init.type } : {}) : { 'Content-Type': 'application/json' }) }, body: init.raw ?? (init.body ? JSON.stringify(init.body) : undefined) });
    const ct = res.headers.get('content-type') ?? '';
    return { status: res.status, data: (ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer())) as Ev };
  };
  const sockets: WebSocket[] = [];
  const connect = (uid: string) => new Promise<{ ws: WebSocket; events: Ev[]; next: (t: string) => Promise<Ev> }>((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${encodeURIComponent(tickets[uid])}`);
    sockets.push(ws);
    const events: Ev[] = [], waiters: { t: string; r: (e: Ev) => void }[] = [];
    ws.addEventListener('message', (m) => {
      const e = JSON.parse(String(m.data)) as Ev;
      const i = waiters.findIndex((w) => w.t === e.t);
      if (i >= 0) waiters.splice(i, 1)[0].r(e); else events.push(e);
    });
    const next = (t: string) => { const i = events.findIndex((e) => e.t === t); if (i >= 0) return Promise.resolve(events.splice(i, 1)[0]); return new Promise<Ev>((r) => waiters.push({ t, r })); };
    ws.addEventListener('open', () => resolve({ ws, events, next }), { once: true });
    ws.addEventListener('error', () => reject(new Error('không nối được')), { once: true });
  });
  try {
    assert.equal((await app.syncFromWeb()).error, undefined);
    assert.equal((await fetch(`${base}/api/toi`)).status, 401);
    assert.equal((await call('u1', '/api/toi')).data.rulesAccepted, false);
    const need = await call('u1', '/api/phong');
    assert.equal(need.status, 403);
    assert.equal(need.data.needRules, true);
    await assert.rejects(connect('u1'));
    for (const u of ['u1', 'u2', 'u3']) assert.equal((await call(u, '/api/noi-quy', { body: { version: RULES_VERSION } })).status, 200);

    const team = (await call('u2', '/api/phong')).data.rooms[0];
    assert.equal(team.kind, 'team');
    assert.equal((await call('u1', '/api/danh-ba')).data.people.length, 2);

    const a = await connect('u1'), b = await connect('u2');
    assert.equal((await a.next('xin-chao')).uid, 'u1');
    await b.next('xin-chao');
    const direct = (await call('u1', '/api/phong/rieng', { body: { uid: 'u2' } })).data;
    assert.equal(direct.name, 'Tên u2');
    a.ws.send(JSON.stringify({ t: 'dang-soan', roomId: direct.id }));
    assert.equal((await b.next('dang-soan')).uid, 'u1');
    a.ws.send(JSON.stringify({ t: 'gui', roomId: direct.id, clientId: 'c1', text: 'chào' }));
    const ack = await a.next('da-nhan');
    assert.equal(ack.clientId, 'c1');
    const got = await b.next('tin');
    assert.equal(got.message.text, 'chào');
    // Link: rút gọn bị chặn; link lạ gắn mức 'la' (app cảnh báo vàng), link quen 'quen'.
    a.ws.send(JSON.stringify({ t: 'gui', roomId: direct.id, clientId: 'c2', text: 'xem bit.ly/abc' }));
    const err = await a.next('loi');
    assert.equal(err.clientId, 'c2');
    assert.match(err.error, /rút gọn/);
    a.ws.send(JSON.stringify({ t: 'gui', roomId: direct.id, clientId: 'c2b', text: 'https://drive.google.com/x và lạ.vn/y, www.vi-du-la.com' }));
    assert.deepEqual((await a.next('da-nhan')).message.links.map((l: { muc: string }) => l.muc), ['quen', 'la']);
    await b.next('tin');
    b.ws.send(JSON.stringify({ t: 'da-xem', roomId: direct.id, msgId: got.message.id }));
    assert.equal((await a.next('da-xem')).msgId, got.message.id);

    // Tệp: 50 MB qua, 51 MB bị 413; người ngoài phòng không tải được.
    const form = (size: number, name = 'bao-cao.pdf') => { const f = new FormData(); f.set('kind', 'tep'); f.set('file', new Blob([new Uint8Array(size)], { type: 'application/pdf' }), name); return f; };
    const up = await call('u1', '/api/tep', { raw: form(50 * 1024 * 1024) });
    assert.equal(up.status, 200);
    assert.equal(up.data.size, 50 * 1024 * 1024);
    assert.equal((await call('u1', '/api/tep', { raw: form(51 * 1024 * 1024) })).status, 413);
    const withFile = await call('u1', `/api/phong/${direct.id}/tin`, { body: { clientId: 'c3', fileId: up.data.fileId } });
    assert.equal(withFile.data.file.name, 'bao-cao.pdf');
    assert.equal((await b.next('tin')).message.file.fileId, up.data.fileId);
    const dl = await call('u2', `/tep/${up.data.fileId}`);
    assert.equal(dl.status, 200);
    assert.equal(dl.data.length, 50 * 1024 * 1024);
    assert.equal((await call('u3', `/tep/${up.data.fileId}`)).status, 404);

    // APNs: u3 không mở app → nhận thông báo; thiết bị chết (410) bị bỏ.
    assert.equal((await call('u3', '/api/thiet-bi', { body: { apnsToken: 'ab'.repeat(32), env: 'sandbox', bundle: 'vn.megatech.tonghoppos.test' } })).status, 200);
    app.kho.addDevice('u3', `dead${'0'.repeat(60)}`, 'prod');
    // u2 đang nối WebSocket (app mở hoặc iPhone vừa tắt màn hình, chưa rớt nối) vẫn phải nhận thông báo như Zalo.
    app.kho.addDevice('u2', 'ef'.repeat(32), 'prod');
    const group = (await call('u1', '/api/phong/nhom', { body: { name: 'Nhóm việc', uids: ['u2', 'u3'] } })).data;
    await call('u1', `/api/phong/${group.id}/tin`, { body: { clientId: 'c4', text: 'họp 3h' } });
    for (let i = 0; i < 50 && pushes.length < 3; i++) await new Promise((r) => setTimeout(r, 20));
    const sent = pushes.find((p) => p.path.endsWith('ab'.repeat(32)));
    assert.equal(sent?.topic, 'vn.megatech.tonghoppos.test');
    assert.equal(JSON.parse(sent!.body).aps.alert.body, 'Tên u1: họp 3h');
    assert.equal(JSON.parse(pushes.find((p) => p.path.endsWith('ef'.repeat(32)))!.body).aps.alert.title, 'Nhóm việc');
    assert.ok(pushes.every((p) => !p.path.includes('u1')));
    for (let i = 0; i < 50 && app.kho.devices('u3').length > 1; i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(app.kho.devices('u3').length, 1);

    // Dynamic Island: u3 bật đảo ẩn tiền; web gửi số qua /noi-bo/dao → push liveactivity đúng topic, tiền bị che.
    const dao = 'cd'.repeat(40);
    assert.equal((await call('u3', '/api/live-activity', { body: { token: dao, env: 'sandbox', bundle: 'vn.megatech.tonghoppos.test', scope: 'Mọi POS', hide: true } })).status, 200);
    const list = await (await fetch(`${base}/noi-bo/dao`, { headers: { [CHAT_SECRET_HEADER]: SECRET } })).json() as { activities: { uid: string; scope: string }[] };
    assert.deepEqual(list.activities, [{ uid: 'u3', scope: 'Mọi POS' }]);
    const st = { mode: 'revenue', headlineValue: '126 tr ₫', compactValue: '126tr', deltaText: '↗ +18%', primaryProgress: 0.68, primaryLabel: 'chốt Sale', secondaryProgress: 0.46, isWarning: false, saleText: '46%', cskhText: '38%', mktText: '3,2×' };
    assert.equal((await fetch(`${base}/noi-bo/dao`, { method: 'POST', body: JSON.stringify({ state: st }) })).status, 403);
    const daoOut = await (await fetch(`${base}/noi-bo/dao`, { method: 'POST', headers: { [CHAT_SECRET_HEADER]: SECRET }, body: JSON.stringify({ state: st }) })).json() as { sent: number };
    assert.equal(daoOut.sent, 1);
    const live = pushes.find((x) => x.path.endsWith(dao))!;
    assert.equal(live.topic, 'vn.megatech.tonghoppos.test.push-type.liveactivity');
    assert.equal(live.type, 'liveactivity');
    const cs = JSON.parse(live.body).aps['content-state'];
    assert.equal(cs.compactValue, '•••');
    assert.equal(cs.deltaText, '');
    assert.equal(cs.saleText, '46%');
    assert.equal((await fetch(`${base}/noi-bo/dao`, { method: 'POST', headers: { [CHAT_SECRET_HEADER]: SECRET }, body: JSON.stringify({ state: { ...st, mode: 'la' } }) })).status, 400);

    // Nội bộ: thu hồi u2 → ngắt WS, vé cũ hết dùng được; sai khoá bị 403.
    assert.equal((await fetch(`${base}/noi-bo/thu-hoi`, { method: 'POST', body: '{"uid":"u2"}' })).status, 403);
    const closed = new Promise<number>((r) => b.ws.addEventListener('close', (e) => r(e.code), { once: true }));
    assert.equal((await fetch(`${base}/noi-bo/thu-hoi`, { method: 'POST', headers: { [CHAT_SECRET_HEADER]: SECRET }, body: '{"uid":"u2"}' })).status, 200);
    assert.equal(await closed, 4001);
    assert.equal((await call('u2', '/api/phong')).status, 401);

    // Báo cáo + xử lý qua đường nội bộ; sao lưu đêm.
    assert.equal((await call('u3', '/api/bao-cao', { body: { msgId: (await call('u3', `/api/phong/${group.id}/tin`)).data.messages[0].id, reason: 'thử' } })).status, 200);
    const reps = await (await fetch(`${base}/noi-bo/bao-cao`, { headers: { [CHAT_SECRET_HEADER]: SECRET } })).json() as { reports: { id: string }[] };
    assert.equal(reps.reports.length, 1);
    const handled = await fetch(`${base}/noi-bo/bao-cao`, { method: 'POST', headers: { [CHAT_SECRET_HEADER]: SECRET }, body: JSON.stringify({ id: reps.reports[0].id, action: 'xoa-tin', by: 'owner' }) });
    assert.equal(handled.status, 200);
    const bk = await app.backup();
    assert.ok(bk && bk.copied >= 1);
  } finally {
    for (const s of sockets) s.close();
    await app.close();
    web.close(); h2.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
