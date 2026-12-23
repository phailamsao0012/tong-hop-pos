// Gộp thẻ trùng giờ (23/12/2026): gói xem cả công ty vừa nhận báo cáo theo giờ vừa có báo cáo tự chọn cùng mốc thì người nhận trong app chỉ còn một thẻ
// mỗi bot. Số ảo; không gọi mạng ngoài.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOT_CAI_DAT_KEY, PHAN_BOT, macDinhBot, type BotCaiDat } from '../lib/chat/bot-cai-dat';
import type { BotId } from '../lib/chat/bot';
import type { BaoCao } from '../lib/chat/the-bao-cao';
import { POS } from '../lib/shared/report-model';
import { BOSS_FIVE_KEY, bossImages, type BossData } from '../lib/zalo/boss-report';
import { GOI_METRICS, buildGoiReport, caCongTy } from '../lib/zalo/goi/danh-muc';
import { GOI_KEY, emptyGoi, gioTrungChung, type Goi, type GoiCustom, type GoiScope } from '../lib/zalo/goi/goi';
import { goiPages } from '../lib/zalo/goi/trang';
import { DEFAULT_GOP } from '../lib/zalo/gop';
import { gomAnh } from '../lib/zalo/gop-gui';
import { DEFAULT_REPORT_SCHEDULE } from '../lib/zalo/report-schedule';
import { theGoi } from '../lib/zalo/the-team';
import { maybeZaloTick, themGoi } from '../lib/zalo/zalo-tick';
import { saveContact, writeZaloSetting, type Contact } from '../lib/zalo/zalo-work';
import { emptyDb } from './support/d1-sqlite';

const GIO = DEFAULT_REPORT_SCHEDULE.boss.times, MOI_NGAY = [0, 1, 2, 3, 4, 5, 6];
const MA = GOI_METRICS.map((m) => m.code), DU_POS = POS.map((p) => p.id);
const o = (dept: 'sale' | 'cskh', id: string, pos: string) => ({ id, name: `NV ảo ${id} ${dept.toUpperCase()}`, teamId: `t-${dept}`, team: `Team ảo ${dept}`, pos, net: 5e6, orders: 5, month: 9e6, prev: 4e6, base: 20, closed: 5 });
const so = (until: string | null = '10h'): BossData => ({ day: '2026-10-27', until, title: 't', range: 'r', company: { net: 9e6, orders: 9, yesterday: 8e6 },
  sale: { kpi: { goal: null, monthNet: 0, todayNet: 5e6 }, prevNet: 4e6, base: 20, closed: 5, prevBase: 20, prevClosed: 6, packed: 100, returned: 8, cancelled: 2, teams: [{ name: 'Team ảo sale', net: 5e6, orders: 5, base: 20, closed: 5 }],
    people: [{ id: 'a', name: 'NV ảo a SALE', team: 'Team ảo sale', net: 5e6, orders: 5, base: 20, closed: 5 }], cells: [o('sale', 'a', DU_POS[0])] },
  cskh: { kpi: { goal: null, monthNet: 0, todayNet: 4e6 }, prevNet: 4e6, orders: 4, prevOrders: 3, base: 0, closed: 0, prevBase: 0, prevClosed: 0, teams: [],
    people: [{ id: 'b', name: 'NV ảo b CSKH', team: 'Team ảo cskh', net: 4e6, orders: 4, base: 0, closed: 0 }], cells: [o('cskh', 'b', DU_POS[1])] },
  mkt: { kpi: { goal: null, monthNet: 0, todayNet: 2e6 }, leads: 20, monthLeads: 0, leadsGoal: null, cost: 1e6, teams: [], people: [] },
  pos: [{ name: 'Gentadox', net: 9e6, orders: 9, yesterday: 8e6 }], ship: { packed: 12, closed: 0, vtp: 0, spx: 0 }, overdueTasks: 0 } as unknown as BossData);
const pv = (x: Partial<GoiScope> = {}): GoiScope => ({ dept: 'all', pos: [], teams: [], people: [], ...x });
const rieng = (scope: GoiScope, x: Partial<GoiCustom> = {}): GoiCustom => ({ scope, metrics: MA, times: [...GIO, '09:30'].sort(), days: MOI_NGAY, kind: 'anh', ...x });
const theoGio = (): Pick<Goi, 'boss' | 'bossYesterday'> => ({ boss: { times: [...GIO], days: MOI_NGAY }, bossYesterday: { times: ['09:30'], days: MOI_NGAY } });
const luc = (t: string, d = '2026-10-27') => Date.parse(`${d}T${t}:00+07:00`);
/** Thẻ của gói riêng ghi phạm vi ở dòng phụ; thẻ báo cáo theo giờ thì không (mốc trọn ngày hôm qua hai loại cùng kiểu tiêu đề). */
const laRieng = (b: BaoCao) => b.phu.includes('Phạm vi:');

/** Ba người nhận trong app. A: báo cáo theo giờ + gói riêng cả công ty (chọn đủ 7 POS, như gói của sếp). B: theo giờ + gói riêng một team.
 *  C: chỉ gói riêng cả công ty (POS để trống). */
async function dung(hong: (chat: string, b: BaoCao) => boolean = () => false) {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  const [a, b, c] = [await saveContact(db, { name: 'Sếp ảo A', kind: 'boss' }), await saveContact(db, { name: 'Sếp ảo B', kind: 'boss' }), await saveContact(db, { name: 'Sếp ảo C', kind: 'boss' })];
  raw.prepare("UPDATE zalo_contacts SET chat_id=id, user_id='u-'||id").run();
  const dat = (k: string, v: unknown) => writeZaloSetting(db, k, v);
  await dat('zalo_tick_v1', { morningTest: 'anh-1' }); await dat(BOSS_FIVE_KEY, 1);
  await dat('zalo_kenh_v1', { [a.id]: 'app', [b.id]: 'app', [c.id]: 'app' });
  const goi: Record<string, Goi> = {
    [a.id]: { ...emptyGoi(), ...theoGio(), custom: rieng(pv({ pos: DU_POS })) },
    [b.id]: { ...emptyGoi(), ...theoGio(), custom: rieng(pv({ teams: [{ id: 't-sale', name: 'Team ảo sale', dept: 'sale' }] })) },
    [c.id]: { ...emptyGoi(), custom: rieng(pv()) },
  };
  const ghiGoi = () => dat(GOI_KEY, { v: 1, at: '', people: goi });
  await ghiGoi();
  const the: { chat: string; b: BaoCao }[] = [], anh: { chat: string; bot?: string }[] = [];
  const tick = (now: number) => maybeZaloTick(now, { db, send: async () => undefined as never, snapshot: async () => null, sendPhoto: async (chat, _u, _c, bot) => { anh.push({ chat, bot }); return true; },
    sendThe: async (chat, x) => { if (hong(chat, x)) return false; the.push({ chat, b: x }); return true; }, bossData: async (_d, h, homQua) => so(homQua ? null : `${Number(h.slice(0, 2))}h`) });
  const cua = (id: string) => the.filter((x) => x.chat === id).map((x) => `${laRieng(x.b) ? 'riêng' : 'giờ'}:${x.b.loai}`);
  return { raw, db, a, b, c, dat, goi, ghiGoi, tick, the, anh, cua, anhCua: (id: string) => anh.filter((x) => x.chat === id).map((x) => x.bot), xoa: () => { the.length = 0; anh.length = 0; } };
}
const tatMuc = (id: BotId, ...bo: string[]): BotCaiDat => ({ ...macDinhBot(id), phan: PHAN_BOT[id].map((p) => ({ id: p.id, bat: !bo.includes(p.id) })) });

void test('caCongTy: chỉ gói không lọc team, không lọc người, POS trống hoặc đủ mọi POS', () => {
  assert.equal(caCongTy(pv()), true);
  assert.equal(caCongTy(pv({ pos: DU_POS })), true, 'tick đủ 7 POS cũng là cả công ty (gói của sếp)');
  assert.equal(caCongTy(pv({ pos: DU_POS.slice(1) })), false);
  assert.equal(caCongTy(pv({ teams: [{ id: 't', name: 'T', dept: 'sale' }] })), false);
  assert.equal(caCongTy(pv({ people: [{ id: 'p', name: 'P' }] })), false);
});

void test('gioTrungChung: mốc trùng để trang cài đặt gói ghi rõ', () => {
  const g = (custom: GoiCustom | null, x: Partial<Goi> = {}) => ({ ...emptyGoi(), ...theoGio(), ...x, custom });
  assert.deepEqual(gioTrungChung(g(rieng(pv(), { times: ['08:00', '09:30', '12:00'] }))), ['08:00', '09:30', '12:00']);
  assert.deepEqual(gioTrungChung(g(rieng(pv(), { times: ['08:00', '09:30'] }), { boss: { times: ['10:00'], days: MOI_NGAY } })), ['09:30'], 'mốc 8h không có báo cáo theo giờ');
  assert.deepEqual(gioTrungChung(g(rieng(pv(), { days: [1] }), { boss: { times: [...GIO], days: [2, 3] }, bossYesterday: { times: [], days: MOI_NGAY } })), [], 'khác thứ thì không trùng');
  assert.deepEqual(gioTrungChung(g(rieng(pv({ teams: [{ id: 't', name: 'T', dept: 'sale' }] })))), [], 'gói một team không gộp');
  assert.deepEqual(gioTrungChung(g(rieng(pv(), { kind: 'chu' }))), [], 'gói chỉ chữ không ra thẻ');
  assert.deepEqual(gioTrungChung(g(rieng(pv(), { metrics: [] }))), []);
  assert.deepEqual(gioTrungChung(g(null)), []);
});

void test('lượt theo giờ: gói cả công ty chỉ còn một thẻ mỗi bot; gói một team và người chỉ có gói riêng nhận như cũ', async () => {
  const f = await dung();
  await f.tick(luc('08:00'));
  assert.deepEqual(f.cua(f.a.id), ['giờ:tong', 'giờ:sale', 'giờ:cskh', 'giờ:mkt', 'riêng:vandon'], '8h chưa có thẻ Vận đơn theo giờ nên thẻ riêng Vận đơn vẫn gửi');
  assert.deepEqual(f.cua(f.b.id).filter((x) => x.startsWith('giờ')), ['giờ:tong', 'giờ:sale', 'giờ:cskh', 'giờ:mkt']);
  assert.ok(f.cua(f.b.id).includes('riêng:sale'), 'gói một team: số khác thẻ theo giờ nên vẫn gửi thẻ riêng');
  assert.deepEqual(f.cua(f.c.id), ['riêng:sale', 'riêng:cskh', 'riêng:mkt', 'riêng:vandon'], 'không nhận báo cáo theo giờ thì đủ thẻ riêng');
  assert.equal(f.anh.length, 0, 'thẻ riêng bị gộp không đổi thành ảnh');
  f.xoa(); await f.tick(luc('17:00'));
  assert.deepEqual(f.cua(f.a.id), ['giờ:tong', 'giờ:sale', 'giờ:cskh', 'giờ:mkt', 'giờ:vandon'], '17h đủ 5 thẻ theo giờ, không còn thẻ riêng nào');
  assert.equal(f.cua(f.c.id).length, 4);
  assert.equal(f.anh.length, 0);
  // Mốc số trọn ngày hôm qua: chỉ Sale, Marketing có thẻ theo giờ.
  f.xoa(); await f.tick(luc('09:30', '2026-10-28'));
  assert.deepEqual(f.cua(f.a.id), ['giờ:sale', 'giờ:mkt', 'riêng:cskh', 'riêng:vandon']);
  assert.equal(f.anh.length, 0);
  f.raw.close();
});

void test('không gộp khi thẻ theo giờ thiếu mục, gửi dạng ảnh, người không nhận bot đó, hoặc gửi thẻ lỗi', async () => {
  const f = await dung();
  await f.dat(BOT_CAI_DAT_KEY, { v: 1, bots: { sale: tatMuc('sale', 'nguoi'), mkt: { ...macDinhBot('mkt'), kieu: 'anh' } } });
  await f.tick(luc('10:00'));
  assert.deepEqual(f.cua(f.a.id), ['giờ:tong', 'giờ:sale', 'giờ:cskh', 'riêng:sale', 'riêng:mkt', 'riêng:vandon'], 'Sale tắt bớt mục, Marketing gửi ảnh: thẻ riêng của hai bot vẫn gửi');
  assert.deepEqual(f.anhCua(f.a.id), ['mkt']);
  // Người chỉ nhận bot Sale theo giờ: thẻ riêng của các bot khác giữ nguyên.
  f.xoa(); await f.dat(BOT_CAI_DAT_KEY, { v: 1, bots: {} });
  f.goi[f.a.id].bossBots = ['sale']; await f.ghiGoi();
  await f.tick(luc('12:00'));
  assert.deepEqual(f.cua(f.a.id), ['giờ:sale', 'riêng:cskh', 'riêng:mkt', 'riêng:vandon']);
  f.raw.close();
  // Máy chủ chat không nhận thẻ CSKH theo giờ: CSKH theo giờ thành ảnh, thẻ riêng CSKH vẫn gửi để không mất số.
  const g = await dung((_chat, b) => b.loai === 'cskh' && !laRieng(b));
  await g.tick(luc('08:00'));
  assert.deepEqual(g.cua(g.a.id), ['giờ:tong', 'giờ:sale', 'giờ:mkt', 'riêng:cskh', 'riêng:vandon']);
  assert.deepEqual(g.anhCua(g.a.id), ['cskh']);
  g.raw.close();
});

const nguoi = (id: string) => ({ id, name: `Người ${id}`, kind: 'boss', chat_id: `chat-${id}`, dept: 'sale' }) as unknown as Contact;
void test('gomAnh: thẻ riêng của gói cả công ty xét sau thẻ theo giờ dù thêm trước; người nhận qua Zalo vẫn đủ ảnh', async () => {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  const d = so('17h'), report = buildGoiReport(d, pv(), MA)!, ds = theGoi(d, pv(), MA), chung = bossImages(d, true, undefined, true);
  assert.deepEqual([ds.map((b) => b.loai), chung.map((x) => x.img.page)], [['sale', 'cskh', 'mkt', 'vandon'], ['tong', 'sale', 'cskh', 'mkt', 'vandon']]);
  const chay = async (app: boolean, ca: boolean) => {
    const the: string[] = [], anh: string[] = [];
    const gop = gomAnh({ db, now: luc('17:00'), settings: { ...DEFAULT_GOP, on: false }, chuThich: 'Báo cáo 17h · 27/10', tach: () => app,
      photo: async (chat) => { anh.push(chat); return true; }, sendText: async () => {}, the: async (_chat, b) => { the.push(`${laRieng(b) ? 'riêng' : 'giờ'}:${b.loai}`); return true; } });
    const sep = nguoi('sep');
    // Thêm báo cáo tự chọn TRƯỚC thẻ theo giờ: kết quả vẫn phải như nhau.
    themGoi(gop, [sep], report, 'anh', 'ảnh tự chọn 17h', ds, ca);
    for (const { img, text, label } of chung) gop.them(sep, { report: img, text, label });
    await gop.gui();
    return { the, anh: anh.length };
  };
  assert.deepEqual(await chay(true, true), { the: ['giờ:tong', 'giờ:sale', 'giờ:cskh', 'giờ:mkt', 'giờ:vandon'], anh: 0 });
  // Gói không phải cả công ty (ca = false): giữ đúng như trước, thẻ riêng đi trước theo thứ tự thêm.
  assert.deepEqual(await chay(true, false), { the: ['riêng:sale', 'riêng:cskh', 'riêng:mkt', 'riêng:vandon', 'giờ:tong', 'giờ:sale', 'giờ:cskh', 'giờ:mkt', 'giờ:vandon'], anh: 0 });
  // Người nhận qua Zalo: không thẻ, đủ ảnh của cả hai loại như trước.
  assert.deepEqual(await chay(false, true), { the: [], anh: goiPages(report).length + chung.length });
  raw.close();
});
