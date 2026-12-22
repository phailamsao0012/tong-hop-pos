// Gói báo cáo Zalo từng người (plan 2026-12-07-bao-cao-tuy-chinh, anh Vũ duyệt 09/12/2026). Số giả, người giả, hàm gửi giả.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { saveContact, writeZaloSetting, type Contact } from '../lib/zalo/zalo-work';
import { money, type BossData, type GoiCell } from '../lib/zalo/boss-report';
import { buildGoiReport, goiText, scopeCells, type GoiReport } from '../lib/zalo/goi/danh-muc';
import { GOI_KEY, cleanGoi, emptyGoi, goiSummary, parseGoiStore, sendsAt, type GoiScope, type GoiStore } from '../lib/zalo/goi/goi';
import { fromCurrent } from '../lib/zalo/goi/chep';
import { GOI_MAX_HEIGHT, goiHeight, goiPages } from '../lib/zalo/goi/trang';
import { DEFAULT_REPORT_SCHEDULE } from '../lib/zalo/report-schedule';

const at = (time: string) => Date.parse(`2026-10-27T${time}:00+07:00`);
const P1 = 'sieu-vo-gao', P2 = 'mgt-apex';
const cell = (id: string, teamId: string, team: string, pos: string, net: number, base: number, closed: number): GoiCell =>
  ({ id, name: `Nhân viên ${id} SALE`, teamId, team, pos, net, orders: net / 100, month: net * 10, prev: net / 2, base, closed });
const CELLS: GoiCell[] = [
  cell('a1', 'ta', 'Team A', P1, 1000, 10, 6), cell('a1', 'ta', 'Team A', P2, 500, 5, 1), cell('a2', 'ta', 'Team A', P1, 300, 4, 1),
  cell('b1', 'tb', 'Team B', P1, 700, 8, 5), cell('b1', 'tb', 'Team B', P2, 200, 2, 2), cell('x1', '', 'Ngoài team', P2, 100, 1, 0),
];
const sum = (cells: GoiCell[], k: 'net' | 'base' | 'closed') => cells.reduce((a, c) => a + c[k], 0);
function data(): BossData {
  return {
    day: '2026-10-27', until: '10h', title: 'Báo cáo 10h', range: 'số từ 0h tới 10h', company: { net: 2800, orders: 28, yesterday: 1400 },
    sale: { kpi: { goal: 100000, monthNet: sum(CELLS, 'net') * 10, todayNet: sum(CELLS, 'net') }, base: sum(CELLS, 'base'), closed: sum(CELLS, 'closed'), prevBase: 20, prevClosed: 10,
      packed: 100, returned: 3, cancelled: 2, prevNet: sum(CELLS, 'net') / 2,
      teams: [{ name: 'Team A', net: 1800, orders: 18, base: 19, closed: 8, monthNet: 18000, goal: 40000 }, { name: 'Team B', net: 900, orders: 9, base: 10, closed: 7, monthNet: 9000, goal: 20000 }],
      people: [], cells: CELLS, goals: { a1: 30000, b1: 15000 },
      byPos: [{ name: 'MGT - GENTADOX', net: 2000, prevNet: 1000, orders: 20, base: 22, closed: 12, prevBase: 15, prevClosed: 7 }, { name: 'MGT - APEX', net: 800, prevNet: 400, orders: 8, base: 8, closed: 3, prevBase: 5, prevClosed: 3 }] },
    cskh: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, orders: 0, prevOrders: 0, base: 0, closed: 0, prevBase: 0, prevClosed: 0, teams: [], people: [], cells: [] },
    mkt: { kpi: { goal: null, monthNet: 0, todayNet: 500 }, leads: 40, monthLeads: 400, leadsGoal: null, cost: 100, prevNewNet: 250,
      teams: [{ name: 'MKT 1', cost: 60, newNet: 300, leads: 25, closed: 10, leadsGoal: null, monthLeads: 0, prevNewNet: 150 }, { name: 'MKT 2', cost: 40, newNet: 200, leads: 15, closed: 5, leadsGoal: null, monthLeads: 0 }],
      people: [{ id: 'm1', name: 'Marketer 1 MKT', team: 'MKT 1', cost: 60, newNet: 300, leads: 25, closed: 10 }] },
    pos: [], ship: { packed: 30, closed: 0, vtp: 20, spx: 10 }, overdueTasks: 0,
  };
}
const scope = (s: Partial<GoiScope> = {}): GoiScope => ({ dept: 'sale', pos: [], teams: [], people: [], ...s });
const tile = (r: GoiReport, label: string) => r.blocks.flatMap((b) => (b.kind === 'tiles' ? b.tiles : [])).find((t) => t.label === label);

void test('phạm vi "Tất cả" ra đúng số ảnh sếp; cộng các team (kể cả Ngoài team) bằng tổng', () => {
  const d = data();
  const all = buildGoiReport(d, scope(), ['sale.dt', 'sale.chia', 'sale.tl', 'sale.kpi', 'sale.team'])!;
  assert.equal(tile(all, 'DOANH THU SALE')!.value, money(d.sale.kpi.todayNet));
  assert.equal(tile(all, 'SỐ ĐƯỢC CHIA')!.value, String(d.sale.base));
  assert.equal(tile(all, 'KPI THÁNG')!.value, '28%'); // 28.000 / 100.000
  const byTeam = ['ta', 'tb', ''].map((id) => sum(scopeCells(CELLS, id ? scope({ teams: [{ id, name: id, dept: 'sale' }] }) : scope({ people: [{ id: 'x1', name: '' }] })), 'net'));
  assert.equal(byTeam.reduce((a, b) => a + b, 0), d.sale.kpi.todayNet, 'Team A + Team B + Ngoài team = tổng Sale');
  const table = all.blocks.find((b) => b.kind === 'table' && b.title === 'SALE THEO TEAM');
  assert.ok(table && table.kind === 'table' && table.rows.length === 3);
});

void test('thu hẹp theo team, người, POS: chỉ cộng ô trong phạm vi; lọc POS thì không có KPI', () => {
  const d = data();
  const a = buildGoiReport(d, scope({ teams: [{ id: 'ta', name: 'Team A', dept: 'sale' }] }), ['sale.dt', 'sale.tl', 'sale.kpi'])!;
  assert.equal(tile(a, 'DOANH THU SALE')!.value, money(1800));
  assert.equal(tile(a, 'TỈ LỆ CHỐT')!.value, '42,1%'); // 8 / 19
  assert.equal(tile(a, 'KPI THÁNG')!.value, '45%'); // 18.000 / 40.000 (KPI hàng team)
  const p = buildGoiReport(d, scope({ teams: [{ id: 'ta', name: 'Team A', dept: 'sale' }], pos: [P2] }), ['sale.dt', 'sale.kpi'])!;
  assert.equal(tile(p, 'DOANH THU SALE')!.value, money(500));
  assert.equal(tile(p, 'KPI THÁNG')!.value, '–');
  const one = buildGoiReport(d, scope({ people: [{ id: 'b1', name: 'B1' }] }), ['sale.dt', 'sale.kpi'])!;
  assert.equal(tile(one, 'DOANH THU SALE')!.value, money(900));
  assert.equal(tile(one, 'KPI THÁNG')!.value, '60%'); // 9.000 / 15.000
  assert.match(one.sub, /B1 · mọi POS/);
  assert.equal(buildGoiReport(d, scope(), []), null, 'không chọn con số nào thì không có ảnh');
  const old = { ...d, sale: { ...d.sale, cells: undefined } };
  const note = buildGoiReport(old, scope({ pos: [P1] }), ['sale.dt'])!;
  assert.ok(note.blocks.some((b) => b.kind === 'note' && b.bad), 'số lưu cũ không có ô: báo rõ, không đoán');
  assert.match(goiText(a), /Doanh thu sale: /);
});

void test('chép gói lần đầu đúng cách nhận cũ: leader nhận team mình, sếp nhận ảnh sếp, Giám đốc nhận mọi team', () => {
  const c = (id: string, kind: Contact['kind'], extra: Partial<Contact> = {}) => ({ id, name: id, kind, active: 1, chat_id: id, user_id: null, team_id: null, team_name: '', dept: 'sale', leader_id: null, pos_seller_ids: '[]', ...extra }) as unknown as Contact;
  const contacts = [c('sep', 'boss'), c('gd', 'boss', { user_id: 'u-gd' }), c('la', 'leader', { team_id: 'ta', team_name: 'Team A' }), c('nv', 'staff', { leader_id: 'la' })];
  const teams = [{ id: 'ta', name: 'Team A', dept: 'sale' as const, office: null, memberIds: [] }, { id: 'tb', name: 'Team B', dept: 'cskh' as const, office: null, memberIds: [] }];
  const out = fromCurrent({ contacts, teams, recipients: {}, directorUserIds: new Set(['u-gd']), schedule: DEFAULT_REPORT_SCHEDULE, mktLeaderIds: new Set() });
  assert.deepEqual(out.la.teams.map((t) => t.id), ['ta']);
  assert.deepEqual(out.la.morning.times, ['08:00']); assert.deepEqual(out.la.slots.times, ['12:00', '17:00', '22:00']);
  assert.equal(out.la.boss.times.length, 0); assert.ok(out.la.idle && out.la.alerts && out.la.overdue && out.la.meeting);
  assert.equal(out.sep.teams.length, 0); assert.deepEqual(out.sep.boss.times, DEFAULT_REPORT_SCHEDULE.boss.times);
  assert.deepEqual(out.gd.teams.map((t) => t.id).sort(), ['ta', 'tb'], 'Giám đốc nhận bản từng team như cũ');
  assert.equal(out.nv.custom, null); assert.ok(out.nv.overdue, 'nhân viên vẫn nhận nhắc việc như cũ'); assert.equal(out.nv.morning.times.length, 0);
  const off = fromCurrent({ contacts, teams, recipients: { la: { slots: false } }, directorUserIds: new Set(), schedule: DEFAULT_REPORT_SCHEDULE, mktLeaderIds: new Set() });
  assert.equal(off.la.slots.times.length, 0, 'ô đã bỏ tick ở bảng cũ được giữ');
  assert.equal(goiSummary(emptyGoi()), 'Không nhận gì');
});

void test('lưu gói: kiểm chặt (giờ ngoài lịch, con số lạ, thiếu giờ); đọc từ D1 thì bỏ phần hỏng', () => {
  const S = DEFAULT_REPORT_SCHEDULE;
  assert.throws(() => cleanGoi({ boss: { times: ['09:00'] } }, S, true), /mốc đang có/);
  assert.throws(() => cleanGoi({ custom: { scope: { dept: 'sale' }, metrics: ['sale.la'], times: ['10:00'] } }, S, true), /danh mục/);
  assert.throws(() => cleanGoi({ custom: { scope: { dept: 'sale' }, metrics: ['sale.dt'], times: [] } }, S, true), /chưa chọn giờ/);
  assert.throws(() => cleanGoi({ custom: { scope: { dept: 'kho' }, metrics: [] } }, S, true), /Bộ phận/);
  assert.throws(() => cleanGoi('x', S, true), /không hợp lệ/);
  const ok = cleanGoi({ custom: { scope: { dept: 'sale', pos: [P1], teams: [{ id: 'ta', name: 'Team A', dept: 'sale' }] }, metrics: ['sale.dt', 'sale.dt'], times: ['10:00'], days: [1, 1, 3], kind: 'chu' } }, S, true);
  assert.deepEqual(ok.custom?.metrics, ['sale.dt']); assert.deepEqual(ok.custom?.days, [1, 3]);
  const loose = cleanGoi({ boss: { times: ['09:00', '10:00'] }, overdue: 'có' }, S);
  assert.deepEqual(loose.boss.times, ['10:00'], 'giờ lịch chung đã bỏ: không gửi lệch giờ'); assert.equal(loose.overdue, false);
  assert.equal(parseGoiStore('{"v":2}', S), null); assert.equal(parseGoiStore(null, S), null);
  assert.ok(sendsAt({ times: ['10:00'], days: [2] }, '10:00', '2026-10-27'), '27/10/2026 là thứ Ba');
  assert.ok(!sendsAt({ times: ['10:00'], days: [3] }, '10:00', '2026-10-27'));
});

void test('ảnh dài tách trang dưới mức cao tối đa; chân ảnh ở trang cuối', () => {
  const d = data();
  const many = { ...d, sale: { ...d.sale, cells: Array.from({ length: 60 }, (_, i) => cell(`n${i}`, 'ta', 'Team A', P1, 1000 - i, 5, 2)) } };
  const r = buildGoiReport(many, scope(), ['sale.dt', 'sale.so', 'sale.tl', 'sale.nguoi', 'sale.top', 'sale.team', 'sale.pos', 'mkt.team', 'mkt.top', 'canh.tl'])!;
  const pages = goiPages({ ...r, blocks: [...r.blocks, ...r.blocks] });
  assert.ok(pages.length >= 2);
  for (const p of pages) assert.ok(goiHeight(p) <= GOI_MAX_HEIGHT + 200, `trang ${p.page} cao ${goiHeight(p)}`);
  assert.equal(pages.at(-1)!.foot.length, r.foot.length); assert.equal(pages[0].foot.length, 0);
  assert.equal(goiPages(buildGoiReport(d, scope(), ['sale.dt'])!).length, 1);
});

void test('tick: Mentor team A, 3 con số lúc 10h chỉ nhận đúng một ảnh tự chọn lúc 10h; người khác không nhận gì ngoài gói', async () => {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  const mentor = await saveContact(db, { name: 'Mentor demo', kind: 'leader', team_id: 'ta', team_name: 'Team A', dept: 'sale' });
  const boss = await saveContact(db, { name: 'Sếp demo', kind: 'boss' });
  raw.prepare('UPDATE zalo_contacts SET chat_id=id').run();
  // Ca này soi từng ảnh rời: tắt ghép ảnh (ghép kiểm ở tests/zalo-gop.test.ts).
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_gop_v1','{\"on\":false}','2026-10-27T00:00:00Z')").run();
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_tick_v1','{\"morningTest\":\"anh-1\"}','2026-10-27T00:00:00Z')").run();
  const mine = { ...emptyGoi(), custom: { scope: scope({ teams: [{ id: 'ta', name: 'Team A', dept: 'sale' }] }), metrics: ['sale.dt', 'sale.tl', 'sale.nguoi'], times: ['10:00'], days: [0, 1, 2, 3, 4, 5, 6], kind: 'anh' as const } };
  const store: GoiStore = { v: 1, at: '', people: { [mentor.id]: mine, [boss.id]: emptyGoi() } };
  await writeZaloSetting(db, GOI_KEY, store);
  const photos: { chat: string; caption: string }[] = [], messages: { chat: string; text: string }[] = [];
  let loads = 0;
  const { maybeZaloTick } = await import('../lib/zalo/zalo-tick');
  const tick = (time: string) => maybeZaloTick(at(time), { db, send: async (chat, text) => { messages.push({ chat, text }); }, sendPhoto: async (chat, _u, caption) => { photos.push({ chat, caption }); return true; },
    snapshot: async () => ({ total: 1, orders: 1, people: {} }), bossData: async () => { loads++; return data(); } });
  for (const t of ['08:00', '09:30', '10:00', '10:01', '12:00', '15:00', '17:00', '22:00']) await tick(t);
  assert.equal(photos.length, 1, 'đúng một ảnh'); assert.equal(photos[0].chat, mentor.id); assert.match(photos[0].caption, /Team A/);
  assert.equal(messages.filter((m) => m.chat === boss.id).length, 0, 'sếp có gói rỗng: không nhận gì');
  assert.equal(loads, 1, 'số ảnh sếp đọc một lần ở mốc 10h, không đọc ở mốc không ai nhận');
  const img = raw.prepare("SELECT value FROM app_settings WHERE key LIKE 'zalo_img:%'").all() as { value: string }[];
  const report = JSON.parse(img[0].value) as GoiReport;
  assert.equal(report.kind, 'goi'); assert.equal(tile(report, 'DOANH THU SALE')!.value, money(1800));
  // Gói giống nhau vẽ một lần: thêm sếp cùng gói, mốc 10h hôm sau → 2 ảnh, 1 lần lưu ảnh.
  await writeZaloSetting(db, GOI_KEY, { ...store, people: { [mentor.id]: mine, [boss.id]: mine } });
  photos.length = 0;
  await maybeZaloTick(Date.parse('2026-10-28T10:00:00+07:00'), { db, sendPhoto: async (chat, _u, caption) => { photos.push({ chat, caption }); return true; }, send: async () => {}, snapshot: async () => null, bossData: async () => data() });
  assert.equal(photos.length, 2);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM app_settings WHERE key LIKE 'zalo_img:%'").get() as { n: number }).n, 2);
});

void test('API gói: chủ hệ thống lưu được, người được giao việc chỉ xem; gói sai bị từ chối; xem trước không gửi gì', async () => {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  const { loginAs, logout } = await import('./support/session');
  const leader = await saveContact(db, { name: 'Leader demo', kind: 'leader', team_id: 'ta', team_name: 'Team A', dept: 'sale' });
  raw.prepare('UPDATE zalo_contacts SET chat_id=id').run();
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_img:00000000000000000000000000000001',?,'2026-10-27T03:00:00Z')").run(JSON.stringify({ kind: 'bossReport', data: data(), part: 1 }));
  const { GET, PUT } = await import('../app/api/giao-viec/goi/route');
  const { POST: XEM } = await import('../app/api/giao-viec/goi/xem/route');
  const url = 'https://web.test/api/giao-viec/goi';
  const put = (body: unknown) => PUT(new Request(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
  try {
    await loginAs(raw, 'owner');
    const first = await (await GET(new Request(url))).json() as { people: { id: string }[]; store: GoiStore; owner: boolean; staff: { id: string }[] };
    assert.ok(first.owner && first.people.some((p) => p.id === leader.id));
    assert.deepEqual(first.store.people[leader.id].teams.map((t) => t.id), ['ta'], 'mở trang lần đầu: gói chép từ cách nhận cũ');
    assert.ok(first.staff.some((s) => s.id === 'a1'), 'người để chọn lấy từ số ảnh sếp gần nhất');
    const goi = { ...emptyGoi(), custom: { scope: scope({ pos: [P2] }), metrics: ['sale.dt'], times: ['10:00'], days: [1], kind: 'anh' } };
    assert.equal((await put({ id: leader.id, goi })).status, 200);
    assert.deepEqual((await (await GET(new Request(url))).json() as { store: GoiStore }).store.people[leader.id].custom?.scope.pos, [P2]);
    assert.equal((await put({ id: leader.id, goi: { ...goi, boss: { times: ['09:00'] } } })).status, 400);
    assert.equal((await put({ id: 'khong-co', goi })).status, 400);
    const before = (raw.prepare("SELECT COUNT(*) AS n FROM zalo_messages").get() as { n: number }).n;
    const xem = await XEM(new Request(`${url}/xem`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ custom: goi.custom }) }));
    const pv = await xem.json() as { pages: string[]; texts: string[] };
    assert.equal(pv.pages.length, 1);
    const saved = JSON.parse((raw.prepare('SELECT value FROM app_settings WHERE key=?').get(`zalo_img:${pv.pages[0]}`) as { value: string }).value) as GoiReport;
    assert.equal(tile(saved, 'DOANH THU SALE')!.value, money(800));
    // Nút "Xem" cạnh từng mục: ảnh sếp (từ số đã lưu), báo cáo team (chưa có ảnh: ảnh mẫu), tin chữ mẫu. Mục chưa tick cũng xem được.
    const xemKind = async (body: object) => (await XEM(new Request(`${url}/xem`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))).json() as Promise<{ pages: string[]; texts: string[]; note: string; error?: string }>;
    const boss = await xemKind({ kind: 'boss' });
    assert.equal(boss.pages.length, 2, 'chưa bật 5 ảnh: 2 ảnh như đang gửi'); assert.equal(boss.texts.length, 2);
    const morning = await xemKind({ kind: 'morning', teams: [{ id: 'ta', name: 'Team A', dept: 'sale' }] });
    assert.equal(morning.pages.length, 1); assert.match(morning.note, /ảnh mẫu/);
    const y = await xemKind({ kind: 'bossYesterday' });
    assert.ok(y.pages.length >= 1); assert.match(y.note, /Chưa có ảnh hôm qua/);
    for (const kind of ['overdue', 'meeting', 'idle', 'alerts']) { const r = await xemKind({ kind }); assert.equal(r.pages.length, 0); assert.ok(r.texts[0].length > 10, kind); }
    assert.match((await xemKind({ kind: 'morning', teams: [] })).error ?? '', /Chọn ít nhất một team/);
    assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM zalo_messages").get() as { n: number }).n, before, 'xem trước không gửi tin');
    logout();
    const dir = await loginAs(raw, 'director');
    await writeZaloSetting(db, 'zalo_bosses_v1', [dir]);
    assert.equal((await GET(new Request(url))).status, 200);
    assert.equal((await put({ id: leader.id, goi })).status, 403, 'chỉ chủ hệ thống lưu');
  } finally { logout(); }
});

void test('người nhận ngoài (10/12/2026): nhận đúng gói đã tick; người ngoài chưa tick gì không nhận', async () => {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  const ngoai = await saveContact(db, { name: 'Ngoài demo', kind: 'ngoai', team_name: 'Kế toán' });
  const empty = await saveContact(db, { name: 'Ngoài chưa tick', kind: 'ngoai' });
  raw.prepare('UPDATE zalo_contacts SET chat_id=id').run();
  // Ca này soi từng ảnh rời: tắt ghép ảnh (ghép kiểm ở tests/zalo-gop.test.ts).
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_gop_v1','{\"on\":false}','2026-10-27T00:00:00Z')").run();
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_tick_v1','{\"morningTest\":\"anh-1\"}','2026-10-27T00:00:00Z')").run();
  const mine = { ...emptyGoi(), custom: { scope: scope(), metrics: ['sale.dt'], times: ['10:00'], days: [0, 1, 2, 3, 4, 5, 6], kind: 'anh' as const } };
  await writeZaloSetting(db, GOI_KEY, { v: 1, at: '', people: { [ngoai.id]: mine } } satisfies GoiStore);
  const photos: string[] = [], messages: string[] = [];
  const { maybeZaloTick } = await import('../lib/zalo/zalo-tick');
  for (const t of ['08:00', '10:00', '12:00', '22:00']) await maybeZaloTick(at(t), { db, send: async (chat) => { messages.push(chat); }, sendPhoto: async (chat) => { photos.push(chat); return true; }, snapshot: async () => null, bossData: async () => data() });
  assert.deepEqual(photos, [ngoai.id], 'đúng một ảnh tự chọn lúc 10h');
  assert.ok(![...photos, ...messages].includes(empty.id), 'người ngoài chưa tick không nhận gì');
});
