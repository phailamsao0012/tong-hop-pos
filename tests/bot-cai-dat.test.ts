// Cài đặt từng bot báo cáo (anh Vũ 23/12/2026: "phải có phần setting, setting con bot nào tên gì, báo cáo gì"). Số và tên đều ảo; không gọi mạng ngoài.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Kho } from '../chat/lib/kho';
import { BOTS, BOT_IDS, type BotId } from '../lib/chat/bot';
import {
  BOT_CAI_DAT_KEY, BOT_DA_GUI_KEY, BOT_IM_KEY, IM_VO_HAN, PHAN_BOT, botGui, botVe, docBotVe, docCaiDat, docDaGui, docIm, gioChonDuoc, kiemBot, lanToi, locPhan, macDinhBot, macDinhMap, phanBat, theoLich, type BotCaiDat,
} from '../lib/chat/bot-cai-dat';
import { theCua, type BaoCao } from '../lib/chat/the-bao-cao';
import { withSegLens } from '../lib/shared/seg-lens';
import { khoaPhamVi } from '../lib/teams/team';
import { botCuaGoi, datIm, datNguoi, goiThemBot, guiSo, luuBot, soBot, thuBot, trangBot, xemBot } from '../lib/zalo/bot-may-chu';
import { BOSS_FIVE_KEY, type BossData, type BossPage } from '../lib/zalo/boss-report';
import { GOI_KEY, cleanGoi, emptyGoi, nhanBot, type Goi } from '../lib/zalo/goi/goi';
import { DEFAULT_REPORT_SCHEDULE } from '../lib/zalo/report-schedule';
import { theBaoCao } from '../lib/zalo/the-bao-cao';
import { maybeZaloTick } from '../lib/zalo/zalo-tick';
import { DEFAULT_ZALO_SETTINGS, saveContact, writeZaloSetting } from '../lib/zalo/zalo-work';
import { emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';

const LICH = DEFAULT_REPORT_SCHEDULE.boss, GIO = LICH.times;
const so = (day = '2026-10-27', until: string | null = '10h'): BossData => ({ day, until, title: 't', range: 'r', company: { net: 9e6, orders: 9, yesterday: 8e6 },
  sale: { kpi: { goal: null, monthNet: 0, todayNet: 5e6 }, prevNet: 4e6, base: 20, closed: 5, prevBase: 20, prevClosed: 6, packed: 100, returned: 8, cancelled: 2, teams: [{ name: 'Team ảo', net: 5e6, orders: 5, base: 20, closed: 5 }], people: [{ id: 'a', name: 'NV ảo SALE', team: 'Team ảo', net: 5e6, orders: 5, base: 20, closed: 5 }] },
  cskh: { kpi: { goal: null, monthNet: 0, todayNet: 4e6 }, prevNet: 4e6, orders: 4, prevOrders: 3, base: 0, closed: 0, prevBase: 0, prevClosed: 0, teams: [], people: [{ id: 'b', name: 'NV ảo CSKH', team: 'Team ảo 2', net: 4e6, orders: 4, base: 0, closed: 0 }] },
  mkt: { kpi: { goal: null, monthNet: 0, todayNet: 2e6 }, leads: 20, monthLeads: 0, leadsGoal: null, cost: 1e6, teams: [], people: [] },
  pos: [{ name: 'Gentadox', net: 9e6, orders: 9, yesterday: 8e6 }], ship: { packed: 12, closed: 0, vtp: 0, spx: 0 }, overdueTasks: 0 } as unknown as BossData);
const chinh = (id: BotId, x: Partial<BotCaiDat>): BotCaiDat => ({ ...macDinhBot(id), ...x });
const tat = (id: BotId, ...bo: string[]): BotCaiDat['phan'] => PHAN_BOT[id].map((p) => ({ id: p.id, bat: !bo.includes(p.id) }));

void test('đọc kho: thiếu, hỏng, chỉnh một phần đều ra cài đặt chạy được; mục mới thêm sau này tự bật', () => {
  assert.deepEqual(docCaiDat(null), macDinhMap());
  assert.deepEqual(docCaiDat('{hỏng'), macDinhMap());
  const m = docCaiDat({ bots: { sale: { ten: '  Báo   cáo Sale ', icon: 'khong-co', bat: false, phan: [{ id: 'nguoi', bat: true }, { id: 'la', bat: true }, { id: 'chot', bat: false }], gio: ['10:00', 'xx'], thu: [1, 9] }, cskh: { phan: PHAN_BOT.cskh.map((p) => ({ id: p.id, bat: false })), thu: [] } } });
  assert.deepEqual([m.sale.ten, m.sale.icon, m.sale.bat, m.sale.gio, m.sale.thu], ['Báo cáo Sale', 'dien-thoai', false, ['10:00'], [1]]);
  assert.deepEqual(m.sale.phan.map((p) => p.id), ['nguoi', 'chot', 'doanh-thu', 'di-hoan-huy', 'chu-y', 'pos', 'team']);
  assert.ok(!phanBat(m.sale, 'chot') && phanBat(m.sale, 'team'));
  assert.ok(m.cskh.phan.every((p) => p.bat), 'kho hỏng tắt hết mục: coi như bật hết, không gửi thẻ rỗng');
  assert.deepEqual(m.cskh.thu, [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(docBotVe(JSON.parse(JSON.stringify(botVe(m)))), botVe(m));
  assert.deepEqual(docBotVe([{ id: 'la', ten: 'x' }, null, 'x']), []);
});

void test('kiểm khi lưu: thiếu tên, hết mục, hết giờ, giờ lạ đều báo; chọn đủ mốc thì theo lịch chung', () => {
  const co = gioChonDuoc('sale', LICH);
  assert.deepEqual(co, [...GIO, '09:30'].sort());
  assert.deepEqual(gioChonDuoc('cskh', LICH), GIO);
  assert.deepEqual(gioChonDuoc('viec', LICH), []);
  const loi = (x: object) => { try { kiemBot('sale', { ...macDinhBot('sale'), ...x }, co); return ''; } catch (e) { return (e as Error).message; } };
  assert.match(loi({ ten: '  ' }), /Đặt tên/); assert.match(loi({ icon: 'x' }), /Hình hoặc màu/); assert.match(loi({ gio: [] }), /ít nhất một giờ/);
  assert.match(loi({ gio: ['09:00'] }), /mốc đang có/); assert.match(loi({ thu: [] }), /ít nhất một ngày/);
  assert.match(loi({ phan: tat('sale', ...PHAN_BOT.sale.map((p) => p.id)) }), /ít nhất một mục/); assert.match(loi({ phan: [{ id: 'la', bat: true }] }), /tải lại trang/);
  assert.equal(kiemBot('sale', { ...macDinhBot('sale'), gio: [...co].reverse() }, co).gio, null);
  assert.deepEqual(kiemBot('sale', { ...macDinhBot('sale'), gio: ['17:00', '08:00'] }, co).gio, ['08:00', '17:00']);
  // Lịch chung bỏ hết mốc bot đang chọn: bot theo mọi mốc còn lại, không im.
  const m = { ...macDinhMap(), sale: chinh('sale', { gio: ['08:00', '10:00'] }) };
  assert.deepEqual(theoLich(m, { times: ['10:00', '12:00'], yesterdayTime: null }).sale.gio, ['10:00']);
  assert.equal(theoLich(m, { times: ['12:00'], yesterdayTime: null }).sale.gio, null);
  assert.deepEqual([macDinhBot('vandon').gio, theoLich(m, { times: ['12:00', '20:00'], yesterdayTime: null }).vandon.gio], [['17:00'], ['20:00']]);
  assert.equal(docCaiDat(JSON.stringify({ bots: { vandon: { gio: null } } })).vandon.gio, null, 'chọn mọi mốc cho Vận đơn vẫn đọc lại đúng');
});

void test('giờ và ngày gửi, lần gửi tới (27/10/2026 là thứ Ba)', () => {
  const c = chinh('sale', { gio: ['10:00', '17:00'], thu: [2, 5] });
  assert.ok(botGui(c, '10:00', '2026-10-27') && !botGui(c, '12:00', '2026-10-27') && !botGui(c, '10:00', '2026-10-28') && !botGui({ ...c, bat: false }, '10:00', '2026-10-27'));
  assert.deepEqual(lanToi(c, GIO, '2026-10-27', '10:00'), { day: '2026-10-27', time: '17:00' });
  assert.deepEqual(lanToi(c, GIO, '2026-10-27', '17:00'), { day: '2026-10-30', time: '10:00' });
  assert.equal(lanToi({ ...c, bat: false }, GIO, '2026-10-27', '08:00'), null);
});

void test('thẻ chỉ còn mục đang bật, đúng thứ tự đã xếp; ô số liền nhau chung một khối; số không đổi', () => {
  const b = theBaoCao(so(), 'sale'), id = (x: BaoCao | null) => x!.muc.map((m) => m.id);
  assert.deepEqual(id(locPhan(b, macDinhBot('sale'))), b.muc.map((m) => m.id));
  const gon = locPhan(b, chinh('sale', { phan: [{ id: 'team', bat: true }, { id: 'chot', bat: true }, { id: 'nguoi', bat: false }, { id: 'doanh-thu', bat: true }, { id: 'di-hoan-huy', bat: false }, { id: 'chu-y', bat: false }, { id: 'pos', bat: false }] }))!;
  assert.deepEqual(id(gon), ['team', 'so']);
  const o = gon.muc[1]; assert.ok(o.kieu === 'o');
  assert.deepEqual(o.o.map((x) => x.nhan), ['Tỉ lệ chốt', 'Doanh thu Sale']);
  const goc = b.muc[0]; assert.ok(goc.kieu === 'o');
  assert.equal(o.o[1].so, goc.o[0].so);
  // Bảng xen giữa hai ô số: hai khối ô, mã khác nhau để chuyển tiếp từng khối.
  assert.deepEqual(id(locPhan(b, chinh('sale', { phan: [{ id: 'doanh-thu', bat: true }, { id: 'team', bat: true }, { id: 'chot', bat: true }, ...tat('sale').filter((p) => !['doanh-thu', 'team', 'chot'].includes(p.id)).map((p) => ({ ...p, bat: false }))] }))), ['so', 'team', 'so-2']);
  assert.equal(locPhan(b, chinh('sale', { phan: tat('sale', 'doanh-thu', 'chot', 'di-hoan-huy', 'chu-y', 'team', 'nguoi') })), null, 'chỉ còn mục hôm nay không có số thì không có thẻ');
  assert.equal(theCua(b, 'Trợ lý Sale').senderTag, 'Trợ lý Sale');
  assert.ok(!JSON.stringify(theCua(b)).includes('"phan"'));
});

void test('gói từng người: thêm, bỏ một bot không đụng bot khác; bỏ hết thì không nhận gì theo giờ', () => {
  const s = DEFAULT_REPORT_SCHEDULE;
  const sau = (g: Goi, bot: BotId, on: boolean) => cleanGoi(goiThemBot(g, bot, on, s, true), s, true);
  let g = sau(emptyGoi(), 'cskh', true);
  assert.deepEqual([g.bossBots, g.boss.times, g.bossYesterday.times], [['cskh'], GIO, []]);
  g = sau(g, 'sale', true);
  assert.deepEqual([g.bossBots, g.bossYesterday.times], [['sale', 'cskh'], ['09:30']]);
  assert.ok(nhanBot(g, 'sale') && !nhanBot(g, 'tong'));
  g = sau(sau(g, 'sale', false), 'cskh', false);
  assert.deepEqual([g.bossBots, g.boss.times, g.bossYesterday.times, botCuaGoi(g)], [undefined, [], [], []]);
  const du = { ...emptyGoi(), boss: { times: ['08:00', '22:00'], days: [1, 2] } };
  assert.deepEqual(botCuaGoi(du), ['tong', 'sale', 'cskh', 'mkt', 'vandon'], 'gói cũ chưa có bossBots: nhận đủ 5 bot');
  const bo = sau(du, 'vandon', false);
  assert.deepEqual([bo.bossBots, bo.boss], [['tong', 'sale', 'cskh', 'mkt'], du.boss], 'giờ của người đó giữ nguyên');
  assert.equal(sau(bo, 'vandon', true).bossBots, undefined);
  g = sau(sau(sau(emptyGoi(), 'viec', true), 'hop', true), 'canh-bao', true);
  assert.deepEqual([g.overdue, g.meeting, g.alerts, g.idle, botCuaGoi(g)], [true, true, true, true, ['viec', 'hop', 'canh-bao']]);
  assert.throws(() => cleanGoi({ ...emptyGoi(), bossBots: ['viec'] }, s, true), /không hợp lệ/);
});

const luc = (t: string, d = '2026-10-27') => Date.parse(`${d}T${t}:00+07:00`);
async function sep() {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  const a = await saveContact(db, { name: 'Sếp ảo A', kind: 'boss' }), b = await saveContact(db, { name: 'Sếp ảo B', kind: 'boss' });
  raw.prepare("UPDATE zalo_contacts SET chat_id=id, user_id='u-'||id").run();
  const dat = (k: string, v: unknown) => writeZaloSetting(db, k, v);
  await dat('zalo_tick_v1', { morningTest: 'anh-1' }); await dat(BOSS_FIVE_KEY, 1);
  await dat('zalo_kenh_v1', { [a.id]: 'app', [b.id]: 'app' });
  const the: { chat: string; b: BaoCao }[] = [], anh: { chat: string; bot?: string }[] = [], chu: { chat: string; text: string; bot?: string }[] = [];
  const goi: Record<string, Goi> = Object.fromEntries([a, b].map((c) => [c.id, { ...emptyGoi(), boss: { times: [...GIO], days: [0, 1, 2, 3, 4, 5, 6] }, bossYesterday: { times: ['09:30'], days: [0, 1, 2, 3, 4, 5, 6] }, overdue: true, meeting: true }]));
  const ghiGoi = () => dat(GOI_KEY, { v: 1, at: '', people: goi });
  await ghiGoi();
  const tick = (now: number) => maybeZaloTick(now, { db, send: async (chat, text, bot) => { chu.push({ chat, text, bot }); return undefined as never; }, snapshot: async () => null, sendPhoto: async (chat, _u, _c, bot) => { anh.push({ chat, bot }); return true; },
    sendThe: async (chat, x) => { the.push({ chat, b: x }); return true; }, bossData: async (_d, h, homQua) => so('2026-10-27', homQua ? null : `${Number(h.slice(0, 2))}h`) });
  const xoa = () => { the.length = 0; anh.length = 0; chu.length = 0; };
  return { raw, db, a, b, dat, goi, ghiGoi, tick, the, anh, chu, xoa, cua: (id: string) => the.filter((x) => x.chat === id).map((x) => x.b.loai) };
}

void test('tick: chưa chỉnh gì thì đủ 5 thẻ như trước; tắt bot, bớt giờ, bớt mục, gửi ảnh, bớt người đều đúng; có sổ đã gửi', async () => {
  const f = await sep();
  await f.tick(luc('08:00'));
  assert.deepEqual([f.cua(f.a.id), f.cua(f.b.id)], [['tong', 'sale', 'cskh', 'mkt'], ['tong', 'sale', 'cskh', 'mkt']]);
  assert.equal(f.anh.length, 0);
  assert.deepEqual(f.the[1].b, JSON.parse(JSON.stringify(locPhan(theBaoCao(so('2026-10-27', '8h'), 'sale'), macDinhBot('sale')))));
  const daGui = docDaGui((f.raw.prepare('SELECT value FROM app_settings WHERE key=?').get(BOT_DA_GUI_KEY) as { value: string }).value);
  assert.deepEqual(daGui.sale, [{ at: new Date(luc('08:00')).toISOString(), nguoi: 2, loi: 0, kieu: 'the' }]);
  f.xoa(); await f.tick(luc('17:00'));
  assert.deepEqual(f.cua(f.a.id), ['tong', 'sale', 'cskh', 'mkt', 'vandon'], 'Vận đơn mặc định chỉ 17h, như trước');
  f.xoa(); await f.dat(BOT_CAI_DAT_KEY, { v: 1, bots: { vandon: { ...macDinhBot('vandon'), gio: ['15:00'] } } });
  await f.tick(luc('15:00')); assert.ok(f.cua(f.a.id).includes('vandon'), 'đổi giờ bot Vận đơn sang 15h');
  f.xoa(); await f.tick(luc('17:00', '2026-10-28')); assert.ok(!f.cua(f.a.id).includes('vandon'));
  f.xoa(); await f.dat('zalo_tick_v1', { morningTest: 'anh-1' }); f.raw.prepare("DELETE FROM app_settings WHERE key='bao_cao_moc_v1'").run();
  await f.dat(BOT_CAI_DAT_KEY, { v: 1, bots: {
    tong: { ...macDinhBot('tong'), bat: false }, sale: { ...macDinhBot('sale'), phan: tat('sale', 'nguoi', 'chu-y') }, cskh: { ...macDinhBot('cskh'), gio: ['12:00'] }, mkt: { ...macDinhBot('mkt'), kieu: 'anh' }, vandon: { ...macDinhBot('vandon'), gio: null, thu: [1] },
  } });
  f.goi[f.b.id].bossBots = ['sale', 'mkt'];
  await f.ghiGoi();
  await f.tick(luc('10:00'));
  assert.deepEqual([f.cua(f.a.id), f.cua(f.b.id)], [['sale'], ['sale']], 'Tổng quan tắt, CSKH chỉ 12h, Vận đơn chỉ thứ Hai');
  assert.ok(!f.the[0].b.muc.some((m) => m.id === 'nguoi' || m.id === 'chu-y'));
  assert.deepEqual(f.anh.map((x) => [x.chat, x.bot]), [[f.a.id, 'mkt'], [f.b.id, 'mkt']], 'Marketing chọn gửi ảnh');
  f.xoa(); await f.tick(luc('12:00'));
  assert.deepEqual([f.cua(f.a.id), f.cua(f.b.id)], [['sale', 'cskh'], ['sale']], 'sếp B không nhận CSKH');
  // Số trọn ngày hôm qua: bot Marketing bỏ mốc 9h30 thì chỉ còn Sale.
  f.xoa(); await f.dat(BOT_CAI_DAT_KEY, { v: 1, bots: { mkt: { ...macDinhBot('mkt'), gio: ['08:00'] } } });
  await f.tick(luc('09:30', '2026-10-28'));
  assert.deepEqual([f.cua(f.a.id), f.anh.length], [['sale'], 0]);
});

void test('tick: bot Nhắc việc, Nhắc họp tắt thì không nhắc và không dồn lại; tắt một mục thì chỉ còn mục kia', async () => {
  const f = await sep();
  f.raw.prepare("INSERT INTO zalo_tasks (id,no,title,detail,assignee_id,assigner_id,status,due_date,created_at,updated_at) VALUES ('t9',99,'Việc ảo','',?,?,'dang_lam','2026-10-25','2026-10-24T00:00:00Z','2026-10-24T00:00:00Z')").run(f.a.id, f.b.id);
  await f.dat('zalo_report_v1', { overdue: { time: '09:00' } });
  await f.dat(BOT_CAI_DAT_KEY, { bots: { viec: { bat: false } } });
  await f.tick(luc('09:00')); assert.equal(f.chu.length, 0);
  await f.dat(BOT_CAI_DAT_KEY, { bots: {} }); await f.tick(luc('09:00')); assert.equal(f.chu.length, 0, 'bật lại trong ngày không gửi bù');
  await f.dat(BOT_CAI_DAT_KEY, { bots: { viec: { phan: [{ id: 'cua-minh', bat: true }, { id: 'cua-team', bat: false }] } } });
  await f.tick(luc('09:00', '2026-10-28'));
  assert.deepEqual([...new Set(f.chu.map((x) => [x.chat, x.bot].join()))], [`${f.a.id},viec`], 'người giao không nhận mục "Việc đã giao bị trễ"');
  f.xoa(); await f.dat(BOT_CAI_DAT_KEY, { bots: { viec: { phan: [{ id: 'cua-minh', bat: false }, { id: 'cua-team', bat: true }] } } });
  await f.tick(luc('09:00', '2026-10-29'));
  assert.deepEqual([...new Set(f.chu.map((x) => x.chat))], [f.b.id]);
  // Họp: bot tắt thì đánh dấu đã nhắc, không gửi.
  f.xoa(); await f.dat(BOT_CAI_DAT_KEY, { bots: { hop: { bat: false } } });
  f.raw.prepare("INSERT INTO zalo_meetings (id,no,title,place,start_at,note,created_by,created_at,updated_at) VALUES ('h1',1,'Họp ảo','',?,'',?,'2026-10-24T00:00:00Z','2026-10-24T00:00:00Z')").run(new Date(luc('11:00', '2026-10-29')).toISOString(), f.a.id);
  f.raw.prepare("INSERT INTO zalo_meeting_invites (meeting_id,contact_id) VALUES ('h1',?)").run(f.b.id);
  await f.tick(luc('10:30', '2026-10-29'));
  assert.equal(f.chu.length, 0);
  assert.ok((f.raw.prepare("SELECT reminded_at FROM zalo_meeting_invites WHERE meeting_id='h1'").get() as { reminded_at: string | null }).reminded_at);
});

void test('trang cài đặt: danh sách bot, người nhận kèm lý do chưa nhận được; lưu tên, giờ nhắc; thêm bớt người ghi vào gói', async () => {
  const f = await sep();
  await f.dat('zalo_tat_v1', { on: true }); await f.dat('zalo_kenh_v1', { [f.a.id]: 'app' });
  let t = await trangBot(f.db, true, luc('09:00'));
  assert.deepEqual(t.bots.map((b) => b.id), [...BOT_IDS]);
  assert.ok(t.bots.every((b) => b.caiDat.phan.every((p) => t.danhMuc.phan[b.id].some((x) => x.id === p.id && x.ten)) && t.danhMuc.hinh.some((h) => h.id === b.caiDat.icon) && t.danhMuc.mau.some((m) => m.id === b.caiDat.mau && m.hex.length === 2)), 'app vẽ được từ danh mục máy chủ trả');
  assert.deepEqual(Object.fromEntries(t.nguoi.map((p) => [p.id, p.qua])), { [f.a.id]: 'app', [f.b.id]: 'chua-mo-app' });
  const goi: string[] = [], chat = (async (p: string) => { goi.push(p); return { status: 200, data: {} }; }) as never;
  const r = await luuBot(f.db, { id: 'sale', caiDat: chinh('sale', { ten: 'Trợ lý Sale', icon: 'cup', gio: ['17:00'] }) }, luc('09:00'), chat);
  assert.deepEqual([r.phong, r.caiDat.gio, goi], [true, ['17:00'], ['dong-bo']]);
  await luuBot(f.db, { id: 'viec', caiDat: macDinhBot('viec'), lich: { gioViec: '07:30' } }, luc('09:00'), chat);
  await luuBot(f.db, { id: 'hop', caiDat: macDinhBot('hop'), lich: { hopTruoc: 30 } }, luc('09:00'), chat);
  assert.equal(goi.length, 1, 'không đổi tên, hình thì không gọi máy chủ chat');
  const kho = JSON.parse((f.raw.prepare('SELECT value FROM app_settings WHERE key=?').get(BOT_CAI_DAT_KEY) as { value: string }).value) as { bots: object };
  assert.deepEqual(Object.keys(kho.bots), ['sale'], 'chỉ lưu bot khác mặc định');
  t = await trangBot(f.db, true, luc('09:00'));
  assert.deepEqual([t.bots[1].caiDat.ten, t.lich.gioViec, t.lich.hopTruoc, t.lich.guiSep], ['Trợ lý Sale', '07:30', 30, true]);
  const lichSau = JSON.parse((f.raw.prepare("SELECT value FROM app_settings WHERE key='zalo_report_v1'").get() as { value: string }).value) as typeof DEFAULT_REPORT_SCHEDULE;
  assert.deepEqual(lichSau.boss, LICH, 'đổi giờ nhắc việc không đổi lịch báo cáo');
  assert.equal((JSON.parse((f.raw.prepare("SELECT value FROM app_settings WHERE key='zalo_settings_v1'").get() as { value: string }).value) as typeof DEFAULT_ZALO_SETTINGS).idleFrom, DEFAULT_ZALO_SETTINGS.idleFrom);
  await assert.rejects(luuBot(f.db, { id: 'la', caiDat: {} }), /Không có bot/);
  await assert.rejects(luuBot(f.db, { id: 'viec', caiDat: macDinhBot('viec'), lich: { gioViec: '25:00' } }), /không hợp lệ/);
  // Máy chủ chat không trả lời: vẫn lưu, báo tên đổi sau.
  assert.equal((await luuBot(f.db, { id: 'mkt', caiDat: chinh('mkt', { ten: 'M' }) }, luc('09:00'), (async () => null) as never)).phong, false);
  assert.deepEqual((await datNguoi(f.db, { bot: 'mkt', nguoi: f.b.id, nhan: false })).bots, ['tong', 'sale', 'cskh', 'vandon', 'viec', 'hop']);
  const goiSau = JSON.parse((f.raw.prepare('SELECT value FROM app_settings WHERE key=?').get(GOI_KEY) as { value: string }).value) as { people: Record<string, Goi> };
  assert.deepEqual([goiSau.people[f.b.id].bossBots, goiSau.people[f.a.id].bossBots], [['tong', 'sale', 'cskh', 'vandon'], undefined]);
  await assert.rejects(datNguoi(f.db, { bot: 'mkt', nguoi: 'khong-co', nhan: true }), /danh bạ/);
});

void test('xem trước và gửi thử: thẻ từ số đã lưu, chỉ tới người bấm; máy chủ chat chưa nhận thẻ thì gửi ảnh', async () => {
  const f = await sep();
  f.raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_img:0000000000000000000000000000000a',?,'2026-10-27T03:00:00Z')").run(JSON.stringify({ kind: 'bossReport', part: 1, page: 'tong', data: so() }));
  for (const p of ['tong', 'sale', 'cskh', 'mkt', 'vandon'] as BossPage[]) assert.equal((await xemBot(f.db, p, false)).the!.loai, p);
  assert.match((await xemBot(f.db, 'sale', true)).anh!, /^[0-9a-f]{32}$/);
  for (const id of ['viec', 'hop', 'canh-bao'] as const) assert.deepEqual((await xemBot(f.db, id, false)).tin.map((x) => x.phan), PHAN_BOT[id].map((p) => p.id), id);
  assert.match((await xemBot(f.db, 'canh-bao', false)).tin[1].tin, /Nguồn mẫu 1/);
  const gui: { uid: string; zbs?: { title: string; senderTag: string; baoCao: BaoCao }; png?: Uint8Array; text?: string; bot?: string }[] = [];
  const ok = (async (uid: string, m: object) => { gui.push({ uid, ...m }); return true; }) as never;
  assert.equal((await thuBot(f.db, { id: 'sale', caiDat: chinh('sale', { ten: 'Trợ lý Sale', phan: tat('sale', 'nguoi') }) }, 'u-toi', luc('10:30'), ok)).kieu, 'the');
  assert.deepEqual([gui.length, gui[0].uid, gui[0].bot, gui[0].zbs!.senderTag], [1, 'u-toi', 'sale', 'Trợ lý Sale']);
  assert.match(gui[0].zbs!.title, /^\[Thử\] /); assert.ok(!gui[0].zbs!.baoCao.muc.some((m) => m.id === 'nguoi'));
  gui.length = 0;
  const cu = (async (uid: string, m: { zbs?: unknown }) => { if (m.zbs) return false; gui.push({ uid, ...m } as never); return true; }) as never, tai = async () => new Uint8Array([1]);
  assert.equal((await thuBot(f.db, { id: 'sale', caiDat: macDinhBot('sale') }, 'u-toi', luc('10:30'), cu, tai)).kieu, 'anh');
  assert.ok(gui.length === 1 && gui[0].png);
  gui.length = 0;
  assert.deepEqual(await thuBot(f.db, { id: 'viec', caiDat: chinh('viec', { phan: tat('viec', 'cua-team') }) }, 'u-toi', luc('10:30'), ok), { ok: true, kieu: 'chu', so: 1 });
  assert.match(gui[0].text!, /^\[Thử\] ⚠️ Việc tới hạn/);
  await assert.rejects(thuBot(f.db, { id: 'viec', caiDat: macDinhBot('viec') }, 'u-toi', luc('10:30'), (async () => false) as never), /chưa nhận tin thử/);
});

void test('tạm im: trong lúc im không bot nào gửi, hết giờ tự gửi lại, mốc đã qua không gửi bù, cuộc họp chưa tới thì vẫn nhắc', async () => {
  const f = await sep();
  const im = (den: unknown, t: number) => datIm(f.db, { den }, t);
  await assert.rejects(im('xx', luc('09:30')), /không hợp lệ/); await assert.rejects(im(new Date(luc('09:00')).toISOString(), luc('09:30')), /sau lúc này/);
  await assert.rejects(im('2026-12-31T00:00:00Z', luc('09:30')), /tối đa 31 ngày/); await assert.rejects(im(undefined, luc('09:30')), /Thiếu giờ/);
  await f.dat('zalo_photo_wait_v1', [{ imageId: 'x', chatId: f.a.id, caption: '', label: '8h', first: luc('08:00'), last: luc('08:00'), tries: 1 }]);
  f.raw.prepare("INSERT INTO zalo_meetings (id,no,title,place,start_at,note,created_by,created_at,updated_at) VALUES ('h1',1,'Họp ảo','',?,'',?,'2026-10-24T00:00:00Z','2026-10-24T00:00:00Z')").run(new Date(luc('11:30')).toISOString(), f.a.id);
  f.raw.prepare("INSERT INTO zalo_meeting_invites (meeting_id,contact_id) VALUES ('h1',?)").run(f.b.id);
  assert.equal((await im(new Date(luc('11:00')).toISOString(), luc('09:30'))).imDen, new Date(luc('11:00')).toISOString());
  assert.equal((await trangBot(f.db, true, luc('10:00'))).imDen, new Date(luc('11:00')).toISOString());
  assert.ok((await trangBot(f.db, true, luc('10:00'))).bots.every((b) => b.caiDat.bat), 'cài đặt từng bot giữ nguyên lúc im');
  assert.equal(f.raw.prepare("SELECT COUNT(*) AS n FROM app_settings WHERE key='zalo_photo_wait_v1'").get()!.n, 0, 'ảnh đang chờ gửi lại thì bỏ');
  await f.tick(luc('10:00')); await f.tick(luc('10:45'));
  assert.deepEqual([f.the.length, f.anh.length, f.chu.length], [0, 0, 0]);
  await f.tick(luc('11:00'));
  assert.deepEqual([f.the.length, f.chu.map((x) => [x.chat, x.bot])], [0, [[f.b.id, 'hop']]], 'hết im: nhắc họp sắp tới, không gửi bù báo cáo 10h');
  f.xoa(); await f.tick(luc('12:00'));
  assert.deepEqual(f.cua(f.a.id), ['tong', 'sale', 'cskh', 'mkt']);
  // Tới khi bật lại; dữ liệu hỏng thì coi như không im.
  await im(IM_VO_HAN, luc('13:00')); f.xoa(); await f.tick(luc('15:00')); assert.equal(f.the.length, 0);
  assert.equal((await im(null, luc('15:10'))).imDen, null); await f.tick(luc('17:00')); assert.equal(f.cua(f.a.id).length, 5);
  assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM app_settings WHERE key=?').get(BOT_IM_KEY)!.n, 0);
  assert.deepEqual(['{hỏng', null, { den: 5 }, { den: 'xx' }, { den: '2026-10-27T00:00:00Z' }].map((x) => docIm(x, luc('10:00'))), [null, null, null, null, null]);
});

void test('số bây giờ: tính tới lúc hỏi, giữ 5 phút cho mọi bot; vừa có lượt gửi thì dùng số đó; ảnh xem trước lưu lại số cũ không bị nhận nhầm', async () => {
  const f = await sep();
  const { env } = await import('cloudflare:workers'), cu = env.DEMO_MODE; (env as { DEMO_MODE?: string }).DEMO_MODE = '';
  try {
    const hoi: string[] = [], tinh = (async (day: string, h: string) => { hoi.push(`${day} ${h}`); await new Promise((r) => setTimeout(r, 5)); return so(day, `${Number(h.slice(0, 2))}h${h.slice(3)}`); }) as never;
    const [a, b] = await Promise.all([soBot(f.db, 'sale', luc('11:43'), tinh), soBot(f.db, 'tong', luc('11:43'), tinh)]);
    assert.deepEqual([hoi, a.the.loai, b.the.loai, a.luc], [['2026-10-27 11:43'], 'sale', 'tong', new Date(luc('11:43')).toISOString()]);
    await soBot(f.db, 'mkt', luc('11:47'), tinh); assert.equal(hoi.length, 1);
    await soBot(f.db, 'mkt', luc('11:49'), tinh); assert.equal(hoi.length, 2);
    const luu = (id: string, data: BossData, at: number) => f.raw.prepare('INSERT OR REPLACE INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(`zalo_img:${id.repeat(32)}`, JSON.stringify({ kind: 'bossReport', part: 1, page: 'tong', data }), new Date(at).toISOString());
    luu('a', so('2026-10-27', '12h'), luc('12:00'));
    assert.equal((await soBot(f.db, 'sale', luc('12:03'), tinh)).luc, new Date(luc('12:00')).toISOString()); assert.equal(hoi.length, 2, 'dùng số của lượt 12h');
    luu('b', so('2026-10-27', '8h'), luc('14:00'));
    assert.equal((await soBot(f.db, 'sale', luc('14:01'), tinh)).luc, new Date(luc('14:01')).toISOString(), 'số 8h lưu lại lúc 14h không phải số lúc 14h');
    assert.equal((await xemBot(f.db, 'sale', false, luc('14:01'))).luc, new Date(luc('08:00')).toISOString());
    await assert.rejects(soBot(f.db, 'viec', luc('14:01'), tinh), /không báo số/);
    await assert.rejects(soBot(f.db, 'sale', luc('16:00'), (async () => { throw new Error('SQL gì đó'); }) as never), /Chưa tính được số/);
    assert.equal((await soBot(f.db, 'sale', luc('16:01'), tinh)).luc, new Date(luc('16:01')).toISOString(), 'lỗi một lần thì lần sau tính lại');
    // Chuyển tiếp: thẻ do máy chủ dựng, vào phòng của chính người bấm, đúng tên và mục đang bật.
    await f.dat(BOT_CAI_DAT_KEY, { bots: { sale: { ten: 'Trợ lý Sale', phan: tat('sale', 'nguoi') } } });
    const goi: { path: string; body: { uid: string; bot: string; zbs: { senderTag: string; baoCao: BaoCao } } }[] = [];
    const chat = (async (path: string, x: { body: never }) => { goi.push({ path, body: x.body }); return { status: 200, data: { ok: true, roomId: 'p1', msgId: 't1' } }; }) as never;
    assert.deepEqual(await guiSo(f.db, { id: 'sale' }, 'u-toi', luc('16:02'), tinh, chat), { ok: true, roomId: 'p1', msgId: 't1', luc: new Date(luc('16:01')).toISOString() });
    assert.deepEqual([goi.length, goi[0].path, goi[0].body.uid, goi[0].body.bot, goi[0].body.zbs.senderTag, goi[0].body.zbs.baoCao.muc.some((m) => m.id === 'nguoi')], [1, 'gui', 'u-toi', 'sale', 'Trợ lý Sale', false]);
    await assert.rejects(guiSo(f.db, { id: 'sale' }, 'u-toi', luc('16:02'), tinh, (async () => ({ status: 400, data: {} })) as never), /chưa nhận thẻ/);
    // Leader đã gán team có ô nhớ riêng: không nhận số cả công ty, và không để lại số của team mình cho chủ hệ thống.
    const leader = <T>(run: () => T) => withSegLens(new URL('https://x/api/giao-viec/bot/so?wscope=wt_00000000-0000-4000-8000-000000000002'), run), pv: string[] = [];
    const tinhPv = (async (day: string, h: string) => { pv.push(khoaPhamVi()); return so(day, `${Number(h.slice(0, 2))}h${h.slice(3)}`); }) as never;
    for (const g of ['18:00', '18:01']) { await leader(() => soBot(f.db, 'sale', luc(g), tinhPv)); await soBot(f.db, 'sale', luc(g), tinhPv); }
    assert.deepEqual(pv, [leader(() => khoaPhamVi()), khoaPhamVi()]); assert.notEqual(pv[0], pv[1]);
    luu('c', so('2026-10-27', '20h'), luc('20:00'));
    await soBot(f.db, 'sale', luc('20:01'), tinhPv); assert.equal(pv.length, 2, 'người xem cả công ty dùng số vừa gửi');
    await leader(() => soBot(f.db, 'sale', luc('20:01'), tinhPv)); assert.deepEqual([pv.length, pv[2]], [3, pv[0]]);
    // Thẻ của Leader nói rõ là số của riêng team, kể cả khi chuyển tiếp; người xem cả công ty thì câu phụ giữ như cũ.
    const phu = async (x: Promise<{ the: BaoCao }>) => (await x).the.phu, caCty = await phu(soBot(f.db, 'sale', luc('20:02'), tinhPv));
    assert.equal(await phu(leader(() => soBot(f.db, 'sale', luc('20:02'), tinhPv))), `${caCty}. Chỉ tính team của người hỏi, không phải cả công ty`);
    assert.match(await phu(leader(() => soBot(f.db, 'tong', luc('20:02'), tinhPv))), /doanh thu công ty và theo POS là cả công ty$/);
    assert.match(await phu(leader(() => soBot(f.db, 'vandon', luc('20:02'), tinhPv))), /Đơn chuyển đi là cả công ty/);
    const qc = async (x: Promise<{ the: BaoCao }>) => { const { the } = await x, m = the.muc.find((y) => y.kieu === 'o'); return [the.phu, m?.kieu === 'o' ? m.o.find((y) => y.nhan === 'Chi phí QC')?.phu : undefined]; };
    const [phuMkt, phuQc] = await qc(leader(() => soBot(f.db, 'mkt', luc('20:02'), tinhPv)));
    assert.match(phuMkt ?? '', /riêng chi phí QC là cả công ty$/);
    assert.equal(phuQc, 'cả công ty', 'không chia chi phí cả công ty cho DT New của một team');
    assert.notEqual((await qc(soBot(f.db, 'mkt', luc('20:02'), tinhPv)))[1], 'cả công ty', 'người xem cả công ty giữ nguyên ô Chi phí QC');
    await leader(() => guiSo(f.db, { id: 'sale' }, 'u-leader', luc('20:02'), tinhPv, chat));
    assert.match(goi.at(-1)!.body.zbs.baoCao.phu, /Chỉ tính team của người hỏi/); assert.doesNotMatch(caCty, /team của người hỏi/);
  } finally { (env as { DEMO_MODE?: string }).DEMO_MODE = cu; }
});

void test('quyền: người được giao việc chỉ xem, chủ hệ thống mới lưu, thêm người, gửi thử', async () => {
  const f = await sep();
  const url = 'https://web.test/api/giao-viec/bot', { GET, PUT } = await import('../app/api/giao-viec/bot/route'), { POST: NGUOI } = await import('../app/api/giao-viec/bot/nguoi/route'), { POST: THU } = await import('../app/api/giao-viec/bot/thu/route'), { GET: SO } = await import('../app/api/giao-viec/bot/so/route'), { POST: IM } = await import('../app/api/giao-viec/bot/im/route');
  const goi = (m: string, u: string, b: object) => new Request(u, { method: m, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  try {
    assert.equal((await GET(new Request(url))).status, 401);
    assert.deepEqual([(await SO(new Request(`${url}/so?id=sale`))).status, (await IM(goi('POST', `${url}/im`, { den: null }))).status], [401, 401]);
    const gd = await loginAs(f.raw, 'director'); await f.dat('zalo_bosses_v1', [gd]);
    const r = await (await GET(new Request(url))).json() as { owner: boolean };
    assert.equal(r.owner, false);
    assert.equal((await PUT(goi('PUT', url, { id: 'sale', caiDat: macDinhBot('sale') }))).status, 403);
    assert.equal((await NGUOI(goi('POST', `${url}/nguoi`, { bot: 'sale', nguoi: f.a.id, nhan: false }))).status, 403);
    assert.equal((await THU(goi('POST', `${url}/thu`, { id: 'sale', caiDat: macDinhBot('sale') }))).status, 403);
    assert.equal((await IM(goi('POST', `${url}/im`, { den: 'vo-han' }))).status, 403);
    assert.equal((await SO(new Request(`${url}/so?id=hop`))).status, 400, 'giám đốc hỏi được, nhưng bot Nhắc họp không có số');
    logout(); await loginAs(f.raw, 'owner');
    assert.deepEqual([(await IM(goi('POST', `${url}/im`, { den: 'vo-han' }))).status, (await IM(goi('POST', `${url}/im`, { den: null }))).status, (await IM(goi('POST', `${url}/im`, {}))).status], [200, 200, 400]);
    assert.equal((await PUT(goi('PUT', url, { id: 'sale', caiDat: macDinhBot('sale') }))).status, 200);
    assert.equal((await NGUOI(goi('POST', `${url}/nguoi`, { bot: 'sale', nguoi: f.a.id, nhan: false }))).status, 200);
    assert.equal((await PUT(goi('PUT', url, { id: 'sale', caiDat: { ...macDinhBot('sale'), ten: '' } }))).status, 400);
  } finally { logout(); }
});

void test('máy chủ chat: đổi tên, hình bot theo web, phòng cũ đổi theo; đồng bộ danh bạ lại không trả về tên cũ; dữ liệu hỏng thì giữ nguyên', () => {
  const db = new DatabaseSync(':memory:'), kho = new Kho(db, () => Date.parse('2026-12-23T03:00:00Z'));
  const nguoi = [{ uid: 'u1', name: 'Một', title: null, team: null }];
  kho.syncPeople(nguoi);
  const phong = kho.systemRoom('u1', BOTS.sale.uid), hinh = () => { const r = kho.room(phong, 'u1'); return [r.name, r.bot, r.botIcon, r.botMau]; };
  assert.deepEqual(hinh(), ['Bot Sale', 'sale', 'dien-thoai', 'la']);
  assert.deepEqual(kho.syncBots(botVe(macDinhMap())), [], 'chưa đổi gì thì không báo');
  const m = { ...macDinhMap(), sale: chinh('sale', { ten: 'Trợ lý Sale', icon: 'cup', mau: 'cam' }) };
  assert.deepEqual(kho.syncBots(botVe(m)), ['sale']);
  assert.deepEqual(kho.roomIdsOf(BOTS.sale.uid), [phong], 'app được báo vẽ lại đúng phòng này');
  assert.deepEqual(hinh(), ['Trợ lý Sale', 'sale', 'cup', 'cam']);
  kho.syncPeople(nguoi);
  assert.deepEqual(hinh(), ['Trợ lý Sale', 'sale', 'cup', 'cam']);
  assert.deepEqual(kho.syncBots(undefined), []); assert.deepEqual(kho.syncBots([{ id: 'la' }]), []);
  assert.equal(new Kho(db).nameOf(BOTS.sale.uid), 'Trợ lý Sale', 'mở lại máy chủ vẫn giữ tên');
});
