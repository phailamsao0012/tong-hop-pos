// Báo cáo vào app (anh Vũ 13/12/2026 "ok chuyển báo cáo sang app"): người "Hệ thống" trên máy chủ chat (/noi-bo/gui)
// và hàm chọn kênh Zalo / App / Cả hai theo từng người. Mọi tên, khoá, số là đồ ảo; không gọi mạng ngoài.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createChatApp } from '../chat/app';
import { RULES_VERSION, SYSTEM_UID } from '../chat/lib/kho';
import { signChatTicket } from '../lib/chat/ve';
import { BOTS, BOT_IDS, botOfUid, isBotId } from '../lib/chat/bot';
import { deliverByKenh, kenhOf, parseKenhMap, toBase64, tomTatOf, validateKenhMap } from '../lib/zalo/kenh-ten';
import { kenhPhotoSender, kenhTextSender } from '../lib/zalo/kenh';

const SECRET = 'khoa-thu-chi-dung-trong-test-123';
// PNG 1×1 hợp lệ (đầu tệp + IHDR rộng 3, cao 2 để kiểm đọc cỡ).
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 0, 3, 0, 0, 0, 2, 8, 2, 0, 0, 0]), Buffer.alloc(16)]);

void test('máy chủ chat: Hệ thống gửi chữ + ảnh, không ai nhắn lại, không đăng nhập được, không lẫn vào danh bạ', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chat-he-thong-'));
  let scanned = 0;
  const app = createChatApp({ dbFile: join(dir, 'chat.sqlite'), filesDir: join(dir, 'tep'), secret: SECRET, timers: false, minFreeBytes: 0, scanner: { scan: async () => { scanned++; return null; }, status: async () => true } });
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  app.applyDirectory({ people: [{ uid: 'u1', name: 'Một', title: null, team: null }, { uid: 'u2', name: 'Hai', title: null, team: null }] });
  const h = { 'x-chat-secret': SECRET, 'Content-Type': 'application/json' };
  const gui = (body: unknown, headers: Record<string, string> = h) => fetch(`${base}/noi-bo/gui`, { method: 'POST', headers, body: JSON.stringify(body) });
  const tk = await signChatTicket(SECRET, { uid: 'u1', name: 'Một', demo: false, sid: '', exp: Date.now() + 3600_000 });
  const call = async (path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => null) as Record<string, unknown> | null };
  };
  try {
    assert.equal((await gui({ uid: 'u1', text: 'x' }, { 'Content-Type': 'application/json' })).status, 403); // thiếu khoá nội bộ
    assert.equal((await gui({ uid: 'u1' })).status, 400); // tin trống
    assert.equal((await gui({ uid: 'khong-co', text: 'x' })).status, 404); // chưa có trong danh bạ chat
    assert.equal((await gui({ uid: 'u1', png: Buffer.from('khong-phai-png').toString('base64') })).status, 400);
    const a = await (await gui({ uid: 'u1', text: 'Báo cáo 12h\nchi tiết', clientId: 'bc-1', tomTat: 'Báo cáo 12h' })).json() as { roomId: string; msgId: string; created: boolean };
    assert.equal(a.created, true);
    assert.equal(((await (await gui({ uid: 'u1', text: 'Báo cáo 12h', clientId: 'bc-1' })).json()) as { created: boolean }).created, false); // gửi lại không nhân đôi
    const b = await (await gui({ uid: 'u1', text: 'Ảnh sếp 12h', png: PNG.toString('base64') })).json() as { roomId: string; msgId: string };
    assert.equal(b.roomId, a.roomId);
    assert.equal(scanned, 0); // ảnh Hệ thống không qua máy quét

    await call('/api/noi-quy', { version: RULES_VERSION });
    const rooms = (await call('/api/phong')).data as unknown as { rooms?: { id: string }[] } | { id: string }[];
    assert.ok(JSON.stringify(rooms).includes(a.roomId));
    const msgs = JSON.stringify((await call(`/api/phong/${a.roomId}/tin`)).data);
    assert.ok(msgs.includes('Báo cáo 12h') && msgs.includes('image/png') && msgs.includes(SYSTEM_UID) && msgs.includes('Hệ thống'));
    assert.ok(!msgs.includes('cho-kiem'));
    const fileId = /"fileId":"([^"]+)"/.exec(msgs)![1];
    const img = await fetch(`${base}/tep/${fileId}`, { headers: { Authorization: `Bearer ${tk}` } });
    assert.equal(img.status, 200);
    assert.deepEqual(Buffer.from(await img.arrayBuffer()), PNG);
    // Không ai nhắn lại / mở phòng với Hệ thống; Hệ thống không có trong danh bạ.
    assert.equal((await call(`/api/phong/${a.roomId}/tin`, { clientId: 'tl-1', text: 'ok' })).status, 403);
    assert.equal((await call('/api/phong/rieng', { uid: SYSTEM_UID })).status, 403);
    assert.ok(!JSON.stringify((await call('/api/danh-ba')).data).includes(SYSTEM_UID));
    // Đồng bộ danh bạ lần nữa vẫn giữ Hệ thống; vé mang uid Hệ thống không vào được.
    app.applyDirectory({ people: [{ uid: 'u1', name: 'Một', title: null, team: null }] });
    assert.equal((await gui({ uid: 'u1', text: 'sau đồng bộ' })).status, 200);
    const fake = await signChatTicket(SECRET, { uid: SYSTEM_UID, name: 'x', demo: false, sid: '', exp: Date.now() + 3600_000 });
    assert.equal((await fetch(`${base}/api/toi`, { headers: { Authorization: `Bearer ${fake}` } })).status, 401);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

void test('máy chủ chat: mỗi bot báo cáo một phòng riêng, tên riêng, thông báo riêng; không ai nhắn lại, không lẫn vào danh bạ', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chat-bot-'));
  const day: { title?: string; body?: string }[] = [];
  const app = createChatApp({ dbFile: join(dir, 'chat.sqlite'), filesDir: join(dir, 'tep'), secret: SECRET, timers: false, minFreeBytes: 0,
    apns: { send: async (_d: unknown, p: { aps?: { alert?: { title?: string; body?: string } } }) => { day.push(p.aps?.alert ?? {}); return { status: 200, dead: false }; }, close: () => {} } as never });
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  const nguoi = [{ uid: 'u1', name: 'Một', title: null, team: null }, { uid: 'u2', name: 'Hai', title: null, team: null }];
  app.applyDirectory({ people: nguoi });
  const gui = async (body: unknown) => (await fetch(`${base}/noi-bo/gui`, { method: 'POST', headers: { 'x-chat-secret': SECRET, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json() as Promise<{ roomId: string }>;
  const tk = await signChatTicket(SECRET, { uid: 'u1', name: 'Một', demo: false, sid: '', exp: Date.now() + 3600_000 });
  const call = async (path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => null) as unknown };
  };
  try {
    await call('/api/noi-quy', { version: RULES_VERSION });
    await call('/api/thiet-bi', { apnsToken: 'a'.repeat(64), env: 'production' });
    const phong = new Map<string, string>();
    for (const bot of BOT_IDS) phong.set(bot, (await gui({ uid: 'u1', bot, text: 'Báo cáo 17h · 22/12', png: PNG.toString('base64'), tomTat: 'Báo cáo 17h · 22/12' })).roomId);
    assert.equal(new Set(phong.values()).size, BOT_IDS.length);
    assert.equal((await gui({ uid: 'u1', bot: 'sale', text: 'lần 2' })).roomId, phong.get('sale')); // lần sau vẫn vào đúng phòng cũ
    const chung = (await gui({ uid: 'u1', text: 'không ghi bot' })).roomId;
    assert.equal((await gui({ uid: 'u1', bot: 'bot-la', text: 'bot lạ' })).roomId, chung); // bot lạ → Hệ thống, không mất tin
    const rooms = ((await call('/api/phong')).data as { rooms: { id: string; kind: string; name: string; bot?: string; unread: number }[] }).rooms;
    for (const bot of BOT_IDS) {
      const r = rooms.find((x) => x.id === phong.get(bot))!;
      assert.deepEqual([r.kind, r.name, r.bot, r.unread], ['rieng', BOTS[bot].name, bot, bot === 'sale' ? 2 : 1]);
      assert.equal((await call(`/api/phong/${r.id}/tin`, { clientId: `tl-${bot}`, text: 'ok' })).status, 403);
      assert.equal((await call('/api/phong/rieng', { uid: BOTS[bot].uid })).status, 403);
    }
    assert.equal(rooms.find((x) => x.id === chung)!.bot, SYSTEM_UID);
    assert.deepEqual(day.slice(0, 5).map((x) => x.title), ['Bot Tổng quan', 'Bot Sale', 'Bot CSKH', 'Bot Marketing', 'Bot Vận đơn']);
    assert.equal(day[1].body, 'Báo cáo 17h · 22/12');
    // Người thường không kéo bot vào nhóm, danh bạ không có bot, đồng bộ danh bạ lại vẫn gửi được, vé mang mã bot không vào được.
    assert.equal((await call('/api/phong/nhom', { name: 'Nhóm', uids: ['u2', 'bot-sale'] })).status, 400);
    assert.ok(!JSON.stringify((await call('/api/danh-ba')).data).includes('bot-'));
    app.applyDirectory({ people: nguoi });
    assert.equal((await gui({ uid: 'u1', bot: 'cskh', text: 'sau đồng bộ' })).roomId, phong.get('cskh'));
    const fake = await signChatTicket(SECRET, { uid: 'bot-sale', name: 'x', demo: false, sid: '', exp: Date.now() + 3600_000 });
    assert.equal((await fetch(`${base}/api/toi`, { headers: { Authorization: `Bearer ${fake}` } })).status, 401);
    const binhThuong = (await call('/api/phong/rieng', { uid: 'u2' })).data as { id: string; bot?: string };
    assert.equal(binhThuong.bot, undefined);
    assert.equal(isBotId('sale') && !isBotId('he-thong') && botOfUid('bot-vandon') === 'vandon' && botOfUid('u1') === null, true);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

void test('kênh gửi: đọc / kiểm dữ liệu cài đặt, mặc định Zalo', () => {
  assert.deepEqual(parseKenhMap('{"a":"app","b":"ca_hai","c":"zalo","d":"la"}'), { a: 'app', b: 'ca_hai' });
  assert.deepEqual(parseKenhMap('hỏng'), {});
  assert.equal(kenhOf({ a: 'app' }, 'a'), 'app');
  assert.equal(kenhOf({ a: 'app' }, 'b'), 'zalo');
  assert.equal(kenhOf({ a: 'app' }, null), 'zalo');
  assert.deepEqual(validateKenhMap({ a: 'app', b: 'zalo' }, new Set(['a', 'b'])), { a: 'app' });
  assert.throws(() => validateKenhMap({ x: 'app' }, new Set(['a'])));
  assert.throws(() => validateKenhMap({ a: 'sms' }, new Set(['a'])));
  assert.equal(tomTatOf('\nBáo cáo 12h\nDòng 2'), 'Báo cáo 12h');
  assert.equal(toBase64(new Uint8Array([1, 2, 3, 250])), Buffer.from([1, 2, 3, 250]).toString('base64'));
});

void test('kênh gửi: zalo / app / cả hai, app lỗi hoặc chưa gắn tài khoản thì rơi về Zalo', async () => {
  const run = async (kenh: 'zalo' | 'app' | 'ca_hai', hasUser: boolean, appOk: boolean | 'nem') => {
    const calls: string[] = [], logs: string[] = [];
    const ok = await deliverByKenh(kenh, hasUser, async () => { calls.push('zalo'); return true; }, async () => { calls.push('app'); if (appOk === 'nem') throw new Error('x'); return appOk; }, (m) => logs.push(m));
    return { ok, calls: calls.join(','), logged: logs.length };
  };
  assert.deepEqual(await run('zalo', true, true), { ok: true, calls: 'zalo', logged: 0 });
  assert.deepEqual(await run('app', true, true), { ok: true, calls: 'app', logged: 0 });
  assert.deepEqual(await run('app', true, false), { ok: true, calls: 'app,zalo', logged: 1 });
  assert.deepEqual(await run('app', true, 'nem'), { ok: true, calls: 'app,zalo', logged: 1 });
  assert.deepEqual(await run('app', false, true), { ok: true, calls: 'zalo', logged: 1 });
  assert.deepEqual(await run('ca_hai', true, true), { ok: true, calls: 'app,zalo', logged: 0 });
  assert.deepEqual(await run('ca_hai', true, false), { ok: true, calls: 'app,zalo', logged: 1 });
});

void test('kênh gửi: bộ gửi chữ / ảnh theo người nhận (chat_id → danh bạ → tài khoản web)', async () => {
  const contacts: Record<string, { id: string; user_id: string | null }> = { z1: { id: 'c-admin', user_id: 'user-admin' }, z2: { id: 'c-leader', user_id: null }, z3: { id: 'c-khac', user_id: 'user-khac' } };
  const map = { 'c-admin': 'app', 'c-leader': 'app', 'c-khac': 'ca_hai' } as const;
  const zalo: string[] = [], app: string[] = [];
  const deps = { db: null as unknown as D1Database, map: { ...map }, contactOf: async (chatId: string) => contacts[chatId] ?? null, log: () => {},
    app: async (userId: string, m: { text?: string; png?: Uint8Array; tomTat?: string }) => { app.push(`${userId}|${m.tomTat}|${m.png ? m.png.length : 0}`); return true; } };
  const text = kenhTextSender({ ...deps, zalo: async (chatId: string) => { zalo.push(chatId); } });
  await text('z1', 'Nhắc quá hạn\nviệc 1');
  await text('z2', 'Nhắc họp');
  await text('z3', 'Cảnh báo');
  await text('z9', 'Người không có kênh riêng');
  assert.deepEqual(zalo, ['z2', 'z3', 'z9']);
  assert.deepEqual(app, ['user-admin|Nhắc quá hạn|0', 'user-khac|Cảnh báo|0']);
  zalo.length = 0; app.length = 0;
  let pngOk = true;
  const photo = kenhPhotoSender({ ...deps, zalo: async (chatId: string) => { zalo.push(chatId); return true; }, fetchPng: async () => (pngOk ? new Uint8Array(PNG) : null) });
  assert.equal(await photo('z1', 'https://vi-du.invalid/anh/1', 'Báo cáo 12h'), true);
  pngOk = false; // không tải được ảnh → app hỏng → rơi về Zalo
  assert.equal(await photo('z1', 'https://vi-du.invalid/anh/2', 'Báo cáo 17h'), true);
  assert.deepEqual(app, [`user-admin|Báo cáo 12h|${PNG.length}`]);
  assert.deepEqual(zalo, ['z1']);
  // Chưa ai chọn App: không đọc danh bạ, gửi Zalo như cũ.
  let looked = 0;
  const plain = kenhTextSender({ db: null as unknown as D1Database, map: {}, contactOf: async () => { looked++; return null; }, zalo: async () => {} });
  await plain('z1', 'x');
  assert.equal(looked, 0);
});
