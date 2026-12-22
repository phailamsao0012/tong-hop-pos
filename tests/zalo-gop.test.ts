// Ghép ảnh Zalo và hạn mức tháng (plan docs/plans/2026-12-17-gop-anh-zalo): mỗi người mỗi mốc 1 ảnh, đếm tin, gần hết chỉ gửi sếp, 429 thì dừng.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { env } from 'cloudflare:workers';
import { emptyDb } from './support/d1-sqlite';
import { DEFAULT_GOP, chiaAnh, noiChu, parseGop, xepGop, type GopImage } from '../lib/zalo/gop';
import { HAN_MUC_KEY, HAN_MUC_SEP, demGui, docHanMuc, dungToi, duocGuiChuDong, ghi429, laHetThang, loadHanMuc } from '../lib/zalo/han-muc';
import { photoRetry, sendZalo, sendZaloPhoto } from '../lib/zalo/zalo';
import { docPng, ghepPng } from '../lib/zalo/png-ghep';
import { maybeZaloTick, sendBossReportNow } from '../lib/zalo/zalo-tick';
import { saveContact, writeZaloSetting, type Contact } from '../lib/zalo/zalo-work';
import { GOI_KEY, emptyGoi } from '../lib/zalo/goi/goi';
import { BOSS_FIVE_KEY, type BossData } from '../lib/zalo/boss-report';
import { PHOTO_WAIT_KEY } from '../lib/zalo/photo-wait';

const at = (time: string) => Date.parse(`2026-10-27T${time}:00+07:00`);
const blank = (day: string, until: string | null): BossData => ({ day, until, title: 't', range: 'r', company: { net: 0, orders: 0, yesterday: 0 },
  sale: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, base: 0, closed: 0, prevBase: 0, prevClosed: 0, packed: 0, returned: 0, cancelled: 0, teams: [], people: [] },
  cskh: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, orders: 0, prevOrders: 0, base: 0, closed: 0, prevBase: 0, prevClosed: 0, teams: [], people: [] },
  mkt: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, leads: 0, monthLeads: 0, leadsGoal: null, cost: 0, teams: [], people: [] },
  pos: [], ship: { packed: 0, closed: 0, vtp: 0, spx: 0 }, overdueTasks: 0 });

/** Sếp nhận ảnh sếp (5 trang ở mốc 17h) và 2 team; leader nhận 2 team; mốc 17h. */
async function fixture() {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  const boss = await saveContact(db, { name: 'Sếp demo', kind: 'boss' });
  const leader = await saveContact(db, { name: 'Leader demo', kind: 'leader', team_id: 'team-a', team_name: 'Team A', dept: 'sale' });
  raw.prepare('UPDATE zalo_contacts SET chat_id=id').run();
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_tick_v1','{\"morningTest\":\"anh-1\"}','2026-10-27T00:00:00Z')").run();
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES (?, '1', '2026-10-27T00:00:00Z')").run(BOSS_FIVE_KEY);
  const daily = { times: ['17:00'], days: [0, 1, 2, 3, 4, 5, 6] };
  const teams = [{ id: 'team-a', name: 'Team A', dept: 'sale' }, { id: 'team-b', name: 'Team B', dept: 'cskh' }];
  const none = emptyGoi();
  await writeZaloSetting(db, GOI_KEY, { v: 1, at: '', people: { [boss.id]: { ...none, teams, slots: daily, boss: daily }, [leader.id]: { ...none, teams, slots: daily } } });
  const photos: { chat: string; id: string; caption: string }[] = [], messages: { chat: string; text: string }[] = [], ok = { value: true };
  const opts = {
    db, send: async (chat: string, text: string) => { messages.push({ chat, text }); },
    sendPhoto: async (chat: string, url: string, caption: string) => { photos.push({ chat, id: url.split('/').at(-1)!, caption }); return ok.value; },
    snapshot: async (c: Contact) => ({ total: 100, orders: 1, people: { a: { name: `NV ${c.team_name}`, total: 100, orders: 1 } } }),
    morningData: async () => null, bossData: async (day: string) => blank(day, '17h'),
  };
  const image = (id: string) => JSON.parse((raw.prepare('SELECT value FROM app_settings WHERE key=?').get(`zalo_img:${id}`) as { value: string }).value) as GopImage & { page?: string; team?: string };
  return { raw, db, boss, leader, photos, messages, ok, opts, image };
}

void test('một người nhận ảnh sếp 5 trang và 2 team cùng mốc: đúng 1 lần gửi, ảnh ghép đủ 7 phần, chữ kèm đúng 1 dòng', async () => {
  const f = await fixture();
  await maybeZaloTick(at('17:00'), f.opts);
  assert.deepEqual(f.photos.map((p) => p.chat).sort(), [f.boss.id, f.leader.id].sort(), 'mỗi người 1 ảnh');
  assert.equal(f.messages.length, 0);
  assert.ok(f.photos.every((p) => p.caption === 'Báo cáo 17h · 27/10'), JSON.stringify(f.photos.map((p) => p.caption)));
  const mine = f.image(f.photos.find((p) => p.chat === f.boss.id)!.id);
  assert.equal(mine.kind, 'gop');
  // Trang sếp trước, ảnh team sau, không mất phần nào.
  assert.deepEqual(mine.ids.map((id) => f.image(id).page ?? f.image(id).team), ['tong', 'sale', 'cskh', 'mkt', 'vandon', 'Team A', 'Team B']);
  const lead = f.image(f.photos.find((p) => p.chat === f.leader.id)!.id);
  assert.deepEqual(lead.ids.map((id) => f.image(id).team), ['Team A', 'Team B']);
  // Cùng mốc chạy lại không gửi thêm.
  await maybeZaloTick(at('17:00') + 30000, f.opts);
  assert.equal(f.photos.length, 2);
  f.raw.close();
});

void test('Zalo không nhận ảnh: sếp giữ 1 ảnh ghép trong hàng chờ, leader nhận bản chữ đủ 2 team trong 1 tin', async () => {
  const f = await fixture(); f.ok.value = false;
  await maybeZaloTick(at('17:00'), f.opts);
  const wait = JSON.parse((f.raw.prepare('SELECT value FROM app_settings WHERE key=?').get(PHOTO_WAIT_KEY) as { value: string }).value) as { chatId: string; label: string; imageId: string }[];
  assert.deepEqual(wait.map((w) => [w.chatId, w.label]), [[f.boss.id, '17h · 27/10']]);
  assert.equal(f.image(wait[0].imageId).kind, 'gop');
  assert.deepEqual(f.messages.map((m) => m.chat), [f.leader.id]);
  assert.match(f.messages[0].text, /Team A[\s\S]*Team B/);
  f.raw.close();
});

void test('cài đặt: tắt ghép thì gửi rời như trước; moiAnh chia nhiều ảnh, có số thứ tự', async () => {
  const off = await fixture(); await writeZaloSetting(off.db, 'zalo_gop_v1', { on: false });
  await maybeZaloTick(at('17:00'), off.opts);
  assert.equal(off.photos.filter((p) => p.chat === off.boss.id).length, 7);
  off.raw.close();
  const two = await fixture(); await writeZaloSetting(two.db, 'zalo_gop_v1', { moiAnh: 3 });
  await maybeZaloTick(at('17:00'), two.opts);
  const mine = two.photos.filter((p) => p.chat === two.boss.id);
  assert.deepEqual(mine.map((p) => p.caption), ['Báo cáo 17h · 27/10 (1/2)', 'Báo cáo 17h · 27/10 (2/2)']);
  assert.deepEqual(mine.map((p) => two.image(p.id).ids.length), [3, 4]);
  two.raw.close();
  assert.deepEqual(parseGop('hỏng'), DEFAULT_GOP);
  assert.deepEqual(parseGop({ cols: 2, moiAnh: -1, baoCho: ['u1', 3] }), { on: true, cols: 2, moiAnh: 0, baoCho: ['u1'] });
  assert.deepEqual(chiaAnh([{ nho: true }, { nho: true }, { nho: false }], { on: true, moiAnh: 1 }).map((x) => x.length), [2, 1]);
});

void test('gửi ngay báo cáo sếp: 1 ảnh ghép; sếp nhiều người dùng chung một ảnh', async () => {
  const f = await fixture();
  const b2 = await saveContact(f.db, { name: 'Sếp demo 2', kind: 'boss' });
  f.raw.prepare('UPDATE zalo_contacts SET chat_id=id').run();
  const goi = JSON.parse((f.raw.prepare('SELECT value FROM app_settings WHERE key=?').get(GOI_KEY) as { value: string }).value) as { people: Record<string, unknown> };
  goi.people[b2.id] = goi.people[f.boss.id];
  await writeZaloSetting(f.db, GOI_KEY, goi);
  const out = await sendBossReportNow(f.db, '2026-10-27', '17', f.opts);
  assert.equal(out.length, 2);
  assert.equal(f.photos.length, 2);
  assert.equal(f.photos[0].id, f.photos[1].id, 'vẽ một lần');
  assert.equal(f.photos[0].caption, 'Báo cáo 17h · 27/10');
  f.raw.close();
});

void test('xếp chỗ: ảnh lớn nối dọc, team 2 cột nhỏ, không chồng nhau, không tràn khung', () => {
  const big = { w: 1080, h: 1200 }, small = { w: 720, h: 900 };
  const check = (parts: { w: number; h: number }[], cols: 1 | 2) => {
    const r = xepGop(parts, cols);
    assert.deepEqual(r.boxes.map((b) => b.i).sort((a, b) => a - b), parts.map((_, i) => i), 'đủ mọi phần');
    for (const b of r.boxes) {
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= r.width && b.y + b.h <= r.height, 'trong khung');
      for (const o of r.boxes) if (o !== b) assert.ok(b.x + b.w <= o.x || o.x + o.w <= b.x || b.y + b.h <= o.y || o.y + o.h <= b.y, 'không chồng');
    }
    return r;
  };
  const one = check([big, big, small, small], 1);
  assert.equal(one.width, 1080);
  assert.ok(one.height < 1200 * 2 + 900);
  const teams = check([small, small, small], 1);
  assert.ok(teams.boxes.every((b) => b.scale === 1), 'toàn team: giữ cỡ chữ');
  const two = check([big, big, big, big, small, small], 2);
  assert.ok(two.height < one.height + 1200);
  check([big, small], 1); check([small], 1); check([big, small, big, small, small, small], 2);
  assert.deepEqual(noiChu(['a', '', 'b'.repeat(1998), 'c']), ['a', 'b'.repeat(1998), 'c']);
});

void test('ghép điểm ảnh: đúng chỗ, đúng màu, phần tràn khung bị cắt; tệp hỏng thì báo lỗi', async () => {
  const nen: [number, number, number] = [213, 221, 216];
  const do1 = await ghepPng(3, 2, [], [200, 0, 0]), xanh = await ghepPng(2, 5, [], [0, 150, 0]);
  const x = await docPng(await ghepPng(6, 5, [{ png: do1, x: 0, y: 0 }, { png: xanh, x: 4, y: 1 }], nen));
  assert.deepEqual([x.width, x.height, x.kenh], [6, 5, 3]);
  const mau = (cx: number, cy: number) => [...x.px.subarray((cy * 6 + cx) * 3, (cy * 6 + cx) * 3 + 3)];
  assert.deepEqual([mau(0, 0), mau(2, 1), mau(3, 0), mau(4, 0), mau(4, 1), mau(5, 4), mau(0, 2)], [[200, 0, 0], [200, 0, 0], nen, nen, [0, 150, 0], [0, 150, 0], nen]);
  await assert.rejects(docPng(new Uint8Array(20)), /png/);
});

void test('hạn mức: đếm mỗi lần gửi được, sang tháng đếm lại; báo hết tháng thì dừng tới ngày 1, đầu tháng chỉ dừng 6 giờ', async () => {
  const { raw, db } = emptyDb();
  const t = Date.parse('2026-12-17T12:00:00+07:00');
  await Promise.all([demGui(db, t), demGui(db, t), demGui(db, t)]);
  assert.equal((await loadHanMuc(db, t)).sent, 3);
  await demGui(db, Date.parse('2027-01-01T00:10:00+07:00'));
  assert.deepEqual([(await loadHanMuc(db, Date.parse('2027-01-01T01:00:00+07:00'))).sent, (await loadHanMuc(db, Date.parse('2027-01-01T01:00:00+07:00'))).month], [1, '2027-01']);
  assert.equal(new Date(dungToi(t)).toISOString(), '2026-12-31T17:00:00.000Z');
  assert.equal(dungToi(Date.parse('2027-01-01T03:00:00+07:00')), Date.parse('2027-01-01T09:00:00+07:00'));
  assert.ok(laHetThang(429, 'monthly message limit has been reached'));
  assert.ok(!laHetThang(429, 'Too many requests')); assert.ok(!laHetThang(400, 'month'));
  await ghi429(db, t, 'monthly message limit has been reached');
  assert.ok((await loadHanMuc(db, t)).until);
  assert.equal((await loadHanMuc(db, Date.parse('2027-01-01T00:00:01+07:00'))).until, undefined, 'sang tháng tự gửi lại');
  assert.deepEqual(docHanMuc('không phải json', t), { month: '2026-12', sent: 0, told: [] });
  raw.close();
});

void test('gần hết hạn mức: tin chủ động chỉ còn gửi sếp', async () => {
  const f = await fixture(), t = at('17:00');
  await writeZaloSetting(f.db, HAN_MUC_KEY, { month: '2026-10', sent: HAN_MUC_SEP - 1 });
  assert.equal(await duocGuiChuDong(f.db, f.leader.id, t), true);
  await demGui(f.db, t);
  assert.equal(await duocGuiChuDong(f.db, f.leader.id, t), false);
  assert.equal(await duocGuiChuDong(f.db, f.boss.id, t), true);
  // Báo trên app một lần, chỉ người trong baoCho.
  await writeZaloSetting(f.db, 'zalo_gop_v1', { baoCho: ['anh'] });
  const app: string[] = [];
  const baoApp = async (u: string, m: { text?: string }) => { app.push(`${u}: ${m.text}`); return true; };
  await maybeZaloTick(t, { ...f.opts, baoApp }); await maybeZaloTick(at('22:00'), { ...f.opts, baoApp });
  assert.equal(app.length, 1); assert.match(app[0], /^anh: Bot Zalo đã gửi 2\.95\d \/ 3\.000 tin tháng này/);
  f.raw.close();
});

void test('Zalo trả 429: ảnh không gửi lại lần 2; hết hạn mức tháng thì các tin sau không gọi Zalo nữa', async () => {
  const { raw, db } = emptyDb(); Object.assign(env, { DEMO_MODE: '0' });
  const original = globalThis.fetch, originalError = console.error; console.error = () => {}; photoRetry.ms = 0;
  let zalo = 0, body: unknown = { ok: false, error_code: 429, description: 'Too many requests' }, status = 429;
  globalThis.fetch = (async (u: string | URL) => {
    if (!String(u).includes('zaloplatforms')) return new Response(new Uint8Array([137]), { headers: { 'Content-Type': 'image/png' } });
    zalo++; return Response.json(body, { status });
  }) as typeof fetch;
  try {
    const t = Date.parse('2026-12-17T12:00:00+07:00');
    assert.equal(await sendZaloPhoto('khoa-gia', 'c', 'https://x.test/a', 'x', db, t), false);
    assert.equal(zalo, 1, 'quá nhanh: không thử lại ngay');
    assert.equal(await sendZaloPhoto('khoa-gia', 'c', 'https://x.test/a', 'x', db, t + 60000), false);
    assert.equal(zalo, 1, 'nghỉ 10 phút');
    body = { ok: true, result: {} }; status = 200;
    assert.equal(await sendZaloPhoto('khoa-gia', 'c', 'https://x.test/a', 'x', db, t + 11 * 60000), true);
    assert.deepEqual(await sendZalo('khoa-gia', 'c', 'chữ', db, t + 11 * 60000), body);
    assert.equal((await loadHanMuc(db, t + 11 * 60000)).sent, 2, 'ảnh 1, chữ 1');
    body = { ok: false, error_code: 429, description: 'monthly message limit has been reached' }; zalo = 0;
    assert.equal(await sendZaloPhoto('khoa-gia', 'c', 'https://x.test/a', 'x', db, t + 12 * 60000), false);
    for (let i = 0; i < 5; i++) { await sendZaloPhoto('khoa-gia', 'c', 'https://x.test/a', 'x', db, t + 86400000 * i + 13 * 60000); await sendZalo('khoa-gia', 'c', 'chữ', db, t + 86400000 * i + 13 * 60000); }
    assert.equal(zalo, 1, 'dừng hẳn tới tháng sau');
  } finally { globalThis.fetch = original; console.error = originalError; photoRetry.ms = 20000; Object.assign(env, { DEMO_MODE: undefined }); raw.close(); }
});
