// Tắt bot Zalo, báo cáo chỉ vào app (anh Vũ 22/12/2026 "cho chạy thông báo như bên zalo qua app"): không gọi Zalo lần nào,
// người chọn kênh App nhận đủ, người để kênh Zalo không nhận và không bị ghi tin / giữ ảnh chờ. Số và tên là đồ ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { HAN_MUC_KEY, duocGuiChuDong } from '../lib/zalo/han-muc';
import { KENH_KEY } from '../lib/zalo/kenh-ten';
import { kenhPhotoSender, kenhTextSender } from '../lib/zalo/kenh';
import { TAT_KEY, loadTat, locNhanDuoc, parseTat } from '../lib/zalo/tat-bot';
import { sendZalo, sendZaloPhoto } from '../lib/zalo/zalo';
import { maybeZaloTick, sendBossReportNow } from '../lib/zalo/zalo-tick';
import { saveContact, writeZaloSetting, type Contact } from '../lib/zalo/zalo-work';
import { GOI_KEY, emptyGoi } from '../lib/zalo/goi/goi';
import { PHOTO_WAIT_KEY } from '../lib/zalo/photo-wait';
import { BOSS_FIVE_KEY, type BossData } from '../lib/zalo/boss-report';
import { botCua } from '../lib/zalo/gop-gui';

const at = (time: string) => Date.parse(`2026-10-27T${time}:00+07:00`);
const blank = (day: string): BossData => ({ day, until: '17h', title: 't', range: 'r', company: { net: 0, orders: 0, yesterday: 0 },
  sale: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, base: 0, closed: 0, prevBase: 0, prevClosed: 0, packed: 0, returned: 0, cancelled: 0, teams: [], people: [] },
  cskh: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, orders: 0, prevOrders: 0, base: 0, closed: 0, prevBase: 0, prevClosed: 0, teams: [], people: [] },
  mkt: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, leads: 0, monthLeads: 0, leadsGoal: null, cost: 0, teams: [], people: [] },
  pos: [], ship: { packed: 0, closed: 0, vtp: 0, spx: 0 }, overdueTasks: 0 });

/** Hai sếp cùng gói ảnh sếp + 1 team ở mốc 17h: A chọn App, B để Zalo. Leader C để Zalo. Bot chạy thật (không phải demo), mọi lần gọi mạng được ghi lại. */
async function fixture(tat = true) {
  const { raw, db } = emptyDb({ DEMO_MODE: '0', ZALO_BOT_TOKEN: 'ma-bot-ao', CHAT_SHARED_SECRET: 'khoa-thu-chi-dung-trong-test-123', CHAT_INTERNAL_URL: 'http://chat.invalid' });
  const a = await saveContact(db, { name: 'Sếp A', kind: 'boss' }), b = await saveContact(db, { name: 'Sếp B', kind: 'boss' });
  const c = await saveContact(db, { name: 'Leader C', kind: 'leader', team_id: 'team-a', team_name: 'Team A', dept: 'sale' });
  raw.prepare('UPDATE zalo_contacts SET chat_id=id, user_id=?1||id').run('u-');
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_tick_v1','{\"morningTest\":\"anh-1\"}','2026-10-27T00:00:00Z')").run();
  const daily = { times: ['17:00'], days: [0, 1, 2, 3, 4, 5, 6] }, teams = [{ id: 'team-a', name: 'Team A', dept: 'sale' }], none = emptyGoi();
  await writeZaloSetting(db, GOI_KEY, { v: 1, at: '', people: { [a.id]: { ...none, teams, slots: daily, boss: daily }, [b.id]: { ...none, teams, slots: daily, boss: daily }, [c.id]: { ...none, teams, slots: daily } } });
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES (?, '1', '2026-10-27T00:00:00Z')").run(BOSS_FIVE_KEY);
  await writeZaloSetting(db, KENH_KEY, { [a.id]: 'app' });
  if (tat) await writeZaloSetting(db, TAT_KEY, { on: true });
  const goi: string[] = [], chat: { uid: string; png?: string; text?: string; bot?: string; tomTat?: string; zbs?: { title: string } }[] = [], ok = { app: true, the: true };
  const cu = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input); goi.push(url);
    if (url.startsWith('http://chat.invalid')) { if (!ok.app) return Response.json({ error: 'x' }, { status: 500 }); const tin = JSON.parse(init?.body as string); if (tin.zbs && !ok.the) return Response.json({ error: 'x' }, { status: 400 }); chat.push(tin as never); return Response.json({ ok: true }); }
    if (url.includes('/api/zalo/anh/')) return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } });
    return Response.json({ ok: true, result: {} });
  }) as typeof fetch;
  const opts = { db, snapshot: async (x: Contact) => ({ total: 100, orders: 1, people: { a: { name: `NV ${x.team_name}`, total: 100, orders: 1 } } }), morningData: async () => null, bossData: async (day: string) => blank(day) };
  const zalo = () => goi.filter((u) => u.includes('zaloplatforms'));
  return { raw, db, a, b, c, opts, chat, ok, zalo, done: () => { globalThis.fetch = cu; raw.close(); } };
}

void test('đọc cài đặt tắt bot và lọc người nhận', () => {
  assert.equal(parseTat('{"on":true}'), true);
  assert.equal(parseTat('{"on":"true"}'), false);
  assert.equal(parseTat(null), false);
  assert.equal(parseTat('hỏng'), false);
  const list = [{ id: 'a', user_id: 'u1', chat_id: 'z1' }, { id: 'b', user_id: null, chat_id: 'z2' }, { id: 'c', user_id: 'u3', chat_id: 'z3' }, { id: 'd', user_id: 'u4', chat_id: 'z4' }];
  assert.deepEqual(locNhanDuoc(list, false, {}), list);
  assert.deepEqual(locNhanDuoc(list, true, { a: 'app', b: 'app', d: 'ca_hai' }).map((x) => x.chat_id), ['z1', null, null, 'z4']);
});

/** Mốc 17h của Sếp A: mỗi loại báo cáo một tin từ bot của loại đó (anh Vũ 22/12/2026 "Mỗi con báo cáo 1 loại"). */
const TEAM = ['sale', 'Báo cáo 17h · 27/10 · Team A'];
/** Báo cáo sếp là thẻ số (không phải ảnh); ảnh team vẫn là ảnh. */
const SAU_TIN = [['sale', 'Thẻ: Team A: báo cáo 17h thứ Ba 27/10'], ['tong', 'Thẻ: Báo cáo Tổng quan t'], ['sale', 'Thẻ: Báo cáo Sale t'], ['cskh', 'Thẻ: Báo cáo CSKH t'], ['mkt', 'Thẻ: Báo cáo Marketing t'], ['vandon', 'Thẻ: Báo cáo Vận đơn t']];
const SAU_ANH = [TEAM, ...['tong', 'sale', 'cskh', 'mkt', 'vandon'].map((b) => [b, 'Báo cáo 17h · 27/10'])];
const tin = (chat: { bot?: string; text?: string; zbs?: { title: string } }[]) => chat.map((x) => [x.bot, x.zbs ? `Thẻ: ${x.zbs.title}` : x.text]);

void test('bot tắt: mốc 17h chỉ người chọn App nhận, mỗi loại báo cáo 1 thẻ từ bot riêng, không gọi Zalo, không giữ ảnh chờ hay ghi tin cho người khác', async () => {
  const f = await fixture();
  try {
    await maybeZaloTick(at('17:00'), f.opts);
    assert.deepEqual(f.zalo(), []);
    assert.deepEqual(tin(f.chat), SAU_TIN);
    assert.ok(f.chat.every((x) => x.uid === `u-${f.a.id}` && !!x.png === !x.zbs && x.tomTat === x.text));
    assert.equal(f.raw.prepare('SELECT value FROM app_settings WHERE key=?').get(PHOTO_WAIT_KEY), undefined);
    assert.equal((f.raw.prepare('SELECT COUNT(*) AS n FROM zalo_messages').get() as { n: number }).n, 0);
    assert.equal(f.raw.prepare('SELECT value FROM app_settings WHERE key=?').get(HAN_MUC_KEY), undefined);
  } finally { f.done(); }
});

void test('bot tắt, app đang hỏng: giữ ảnh chờ, có app lại thì gửi app; vẫn không gọi Zalo', async () => {
  const f = await fixture();
  try {
    f.ok.app = false;
    await maybeZaloTick(at('17:00'), f.opts);
    assert.deepEqual([f.zalo().length, f.chat.length], [0, 0]);
    assert.equal((JSON.parse((f.raw.prepare('SELECT value FROM app_settings WHERE key=?').get(PHOTO_WAIT_KEY) as { value: string }).value) as unknown[]).length, 6);
    f.ok.app = true;
    await maybeZaloTick(at('17:00') + 3 * 60000, { ...f.opts, photoWait: true });
    assert.deepEqual(tin(f.chat), SAU_TIN); // gửi lại vẫn là thẻ, đúng bot (25/12/2026; trước đây gửi lại dạng ảnh)
    assert.equal(f.zalo().length, 0);
  } finally { f.done(); }
});

void test('bot tắt: gửi ngay báo cáo sếp, trả lời, tin chữ, ảnh đều không gọi Zalo', async () => {
  const f = await fixture();
  try {
    const out = await sendBossReportNow(f.db, '2026-10-27', '17', { bossData: async (day) => blank(day) });
    assert.deepEqual(out.map((x) => [x.name, x.label.split(' ')[0], x.photo]), [['Sếp A', 'tổng', true], ['Sếp A', 'sale', true], ['Sếp A', 'cskh', true], ['Sếp A', 'marketing', true], ['Sếp A', 'vận', true]]);
    assert.deepEqual(f.chat.map((x) => x.bot), ['tong', 'sale', 'cskh', 'mkt', 'vandon']);
    assert.deepEqual(await sendZalo('ma-bot-ao', f.b.id, 'x', f.db), { ok: false, tat: true });
    assert.equal(await sendZaloPhoto('ma-bot-ao', f.b.id, 'https://vi-du.invalid/a.png', 'x', f.db), false);
    assert.equal(await duocGuiChuDong(f.db, f.b.id), false);
    assert.equal(await kenhTextSender({ db: f.db })(f.b.id, 'x'), false);
    assert.equal(await kenhPhotoSender({ db: f.db })(f.b.id, 'https://vi-du.invalid/api/zalo/anh/1', 'x'), false);
    assert.equal(await kenhTextSender({ db: f.db })(f.a.id, 'Nhắc họp'), true);
    assert.equal(f.zalo().length, 0);
  } finally { f.done(); }
});

void test('không đọc được cài đặt thì coi như đang tắt, không gửi', async () => {
  const hong = { prepare() { throw new Error('hỏng'); } } as unknown as D1Database;
  assert.equal(await loadTat(hong), true);
});

void test('không tắt bot: như trước, người để Zalo vẫn được gửi qua Zalo', async () => {
  const f = await fixture(false);
  try {
    await maybeZaloTick(at('17:00'), f.opts);
    assert.equal(f.zalo().filter((u) => u.endsWith('/sendPhoto')).length, 2); // Sếp B, Leader C: vẫn ghép 1 ảnh mỗi người
    assert.equal(f.chat.length, 6);
    assert.ok(f.chat.every((x) => x.uid === `u-${f.a.id}`));
  } finally { f.done(); }
});

void test('tắt hay bật ghép ảnh không ảnh hưởng người nhận trong app: vẫn mỗi loại một tin, chú thích 1 dòng', async () => {
  const f = await fixture();
  try {
    await writeZaloSetting(f.db, 'zalo_gop_v1', { on: false });
    await maybeZaloTick(at('17:00'), f.opts);
    assert.deepEqual(tin(f.chat), SAU_TIN);
  } finally { f.done(); }
});

void test('thẻ số bị từ chối (máy chủ chat bản cũ) hoặc đã tắt bằng cài đặt: gửi ảnh như trước, không mất báo cáo', async () => {
  const f = await fixture();
  try {
    f.ok.the = false;
    await maybeZaloTick(at('17:00'), f.opts);
    assert.deepEqual(tin(f.chat), SAU_ANH);
    assert.ok(f.chat.every((x) => !!x.png));
  } finally { f.done(); }
  const g = await fixture();
  try {
    await writeZaloSetting(g.db, 'bao_cao_the_v1', { on: false });
    await maybeZaloTick(at('17:00'), g.opts);
    assert.deepEqual([tin(g.chat), g.zalo().length], [SAU_ANH, 0]);
  } finally { g.done(); }
});

void test('nhắc việc, nhắc họp đi từ bot riêng của từng loại', async () => {
  const f = await fixture();
  try {
    const none = emptyGoi();
    await writeZaloSetting(f.db, GOI_KEY, { v: 1, at: '', people: { [f.a.id]: { ...none, overdue: true, meeting: true } } });
    f.raw.prepare("INSERT INTO zalo_tasks (id,no,title,detail,assignee_id,assigner_id,urgent,due_date,status,reason,created_at,updated_at) VALUES ('t1',1,'Việc ảo','',?,?,0,'2026-10-26','moi','','2026-10-20','2026-10-20')").run(f.a.id, f.a.id);
    f.raw.prepare("INSERT INTO zalo_meetings (id,no,title,place,start_at,note,created_by,created_at,updated_at) VALUES ('m1',1,'Họp ảo','',?,'',?,'2026-10-20','2026-10-20')").run(new Date(at('09:30')).toISOString(), f.a.id);
    f.raw.prepare("INSERT INTO zalo_meeting_invites (meeting_id,contact_id) VALUES ('m1',?)").run(f.a.id);
    await maybeZaloTick(at('08:00'), f.opts); // giờ nhắc việc quá hạn mặc định
    await maybeZaloTick(at('09:00'), f.opts);
    assert.deepEqual([...new Set(f.chat.map((x) => x.bot))].toSorted((x, y) => String(x).localeCompare(String(y))), ['hop', 'viec']);
    assert.ok(f.chat.every((x) => (x.bot === 'hop') === !!x.text?.startsWith('Nhắc họp')));
    assert.equal(f.zalo().length, 0);
  } finally { f.done(); }
});

void test('bot của ảnh tự chọn: một bộ phận thì bot của bộ phận đó, nhiều bộ phận thì Tổng quan', () => {
  const goi = (...depts: ('sale' | 'cskh' | 'mkt' | 'canhbao')[]) => ({ kind: 'goi' as const, title: 't', sub: 's', foot: [], blocks: depts.map((dept) => ({ dept, kind: 'note' as const, text: 'x' })) });
  assert.equal(botCua(goi('sale', 'canhbao')), 'sale');
  assert.equal(botCua(goi('mkt')), 'mkt');
  assert.equal(botCua(goi('sale', 'cskh')), 'tong');
  assert.equal(botCua(goi()), 'tong');
});
