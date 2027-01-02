// Phần máy chủ của trang cài đặt từng bot (Giao việc → Cài đặt báo cáo, anh Vũ 23/12/2026: "phải có phần setting, setting con bot nào tên gì,
// báo cáo gì"). Cài đặt của bot ở lib/chat/bot-cai-dat.ts; ai nhận vẫn nằm ở gói từng người (lib/zalo/goi), trang này chỉ là cách nhìn theo bot.
// Xem trước và gửi thử dùng số báo cáo đã lưu gần nhất, không quét đơn gốc ban ngày.
import { env } from 'cloudflare:workers';
import { BOT_IDS, isBotId, type BotId } from '@/lib/chat/bot';
import { BOT_BAO_CAO, BOT_CAI_DAT_KEY, BOT_IM_KEY, BOT_ICONS, BOT_ICON_TEN, BOT_MAUS, BOT_MAU_HEX, BOT_MAU_TEN, PHAN_BOT, coHomQua, docCaiDat, gioChonDuoc, kiemBot, kiemIm, laBotBaoCao, locPhan, macDinhBot, phanBat, theoLich, type BotBaoCao, type BotCaiDat, type LanGui } from '@/lib/chat/bot-cai-dat';
import { theCua, type BaoCao } from '@/lib/chat/the-bao-cao';
import { callChat } from '@/lib/chat/noi-bo';
import { webOrigin } from '@/lib/notify/origin';
import { backgroundQuery, withTimeout } from '@/lib/shared/heavy-query';
import { analyzeSources, sourceAlertText, weakSourceText } from '@/lib/reports/sale-nguon';
import { addDays, todayVn } from '@/lib/shared/report-time';
import { khoaPhamVi, xemCaCongTy } from '@/lib/teams/team';
import { loadBotCaiDat, loadDaGui, loadIm } from '@/lib/zalo/bot-kho';
import { bossReportData } from '@/lib/zalo/boss-data';
import { bossImages, type BossData } from '@/lib/zalo/boss-report';
import { loadGoiStore } from '@/lib/zalo/goi/chep';
import { goiOf, goiTimeOptions, nhanBot, none, sendsAny, type Goi } from '@/lib/zalo/goi/goi';
import { goiGroupKind, latestBossData, loadSchedule, saveGoi, type GoiPerson } from '@/lib/zalo/goi/may-chu';
import { kenhOf, loadKenh, sendToApp, tomTatOf, type AppSend } from '@/lib/zalo/kenh';
import { lowRateText } from '@/lib/zalo/low-rate';
import { saveMorningImage } from '@/lib/zalo/morning-store';
import { PHOTO_WAIT_KEY } from '@/lib/zalo/photo-wait';
import { REPORT_SCHEDULE_KEY, TIME_OPTIONS, type ReportSchedule } from '@/lib/zalo/report-schedule';
import { loadTat } from '@/lib/zalo/tat-bot';
import { THE_KEY, theBaoCao, theBat } from '@/lib/zalo/the-bao-cao';
import { DEFAULT_ZALO_SETTINGS, formatIdleAlert, formatList, formatMeetingMessage, formatOverdue, listContacts, readZaloSetting, saveZaloSettings, writeZaloSetting, type Task } from '@/lib/zalo/zalo-work';

/** 'app' / 'zalo': đang nhận được. Còn lại là lý do chưa nhận được dù đã chọn. */
export type NhanQua = 'app' | 'zalo' | 'chua-mo-app' | 'chua-tai-khoan' | 'chua-noi';
export type BotNguoi = { id: string; ten: string; nhom: GoiPerson['kind']; phu: string; qua: NhanQua; bots: BotId[] };
export type BotTrang = {
  owner: boolean;
  bots: { id: BotId; caiDat: BotCaiDat; gio: string[]; lanGui: LanGui[]; /** Số người nhận báo cáo team từ bot này (lịch và nội dung riêng, ở gói từng người). */ team: number }[];
  nguoi: BotNguoi[];
  lich: { guiSep: boolean; homQua: string | null; gioViec: string; hopTruoc: number; /** Khung xét người lâu chưa nhận số; không có = đang tắt, app ghi "Báo ngay khi có". */ canhTu?: string; canhToi?: string };
  /** Bot Zalo đang tắt; báo cáo trong app đang bật dạng thẻ. */
  tatZalo: boolean; the: boolean; now: string;
  /** Đang tạm im mọi bot tới lúc nào: giờ ISO, 'vo-han' = tới khi bật lại, null = không im. */
  imDen: string | null;
  /** Tên mục, hình, màu để app vẽ, không viết cứng lại trong app. */
  danhMuc: { phan: typeof PHAN_BOT; hinh: { id: string; ten: string }[]; mau: { id: string; ten: string; hex: readonly [string, string] }[] };
};

/** Bot mà gói này nhận. Báo cáo theo giờ tính cả lượt số hôm qua (chỉ Sale, Marketing). */
export function botCuaGoi(g: Goi): BotId[] {
  const gio = sendsAny(g.boss), qua = sendsAny(g.bossYesterday);
  return BOT_IDS.filter((b) => (laBotBaoCao(b) ? (gio || (qua && coHomQua(b))) && nhanBot(g, b) : b === 'viec' ? g.overdue : b === 'hop' ? g.meeting : g.alerts || g.idle));
}
/** Thêm hoặc bỏ một bot trong gói của một người. Người chưa nhận gì theo giờ thì nhận mọi mốc của lịch chung; giờ thật còn theo giờ của bot. */
export function goiThemBot(g: Goi, bot: BotId, on: boolean, schedule: ReportSchedule, leaderSale: boolean): Goi {
  if (bot === 'viec') return { ...g, overdue: on };
  if (bot === 'hop') return { ...g, meeting: on };
  if (!laBotBaoCao(bot)) return { ...g, alerts: on, idle: on ? g.idle || leaderSale : false };
  const co = botCuaGoi(g).filter(laBotBaoCao), sau = BOT_BAO_CAO.filter((b) => (b === bot ? on : co.includes(b)));
  if (!sau.length) return { ...g, boss: none(), bossYesterday: none(), bossBots: [] };
  const t = goiTimeOptions(schedule), them = on && !co.includes(bot);
  return {
    ...g, bossBots: [...sau] as BotBaoCao[],
    boss: them && !sendsAny(g.boss) ? { ...none(), times: t.boss } : g.boss,
    bossYesterday: them && coHomQua(bot) && !co.some(coHomQua) && !sendsAny(g.bossYesterday) ? { ...none(), times: t.bossYesterday } : g.bossYesterday,
  };
}

const phutCua = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Khung ngắn hơn một nhịp xét 15 phút, hoặc ngược giờ (23:59 đến 00:00), là cách tắt khung này: không gửi ra cho app, để app không ghi "23h59–0h" (anh Vũ 02/01/2027). */
export const khungCanh = (tu: string, toi: string): { canhTu?: string; canhToi?: string } => (phutCua(toi) - phutCua(tu) >= 15 ? { canhTu: tu, canhToi: toi } : {});

export async function trangBot(db: D1Database, owner: boolean, now = Date.now()): Promise<BotTrang> {
  const schedule = await loadSchedule(db);
  const [map, daGui, store, contacts, tatZalo, kenh, the, st, imDen] = await Promise.all([
    loadBotCaiDat(db), loadDaGui(db), loadGoiStore(db, schedule, now), listContacts(db), loadTat(db), loadKenh(db),
    db.prepare('SELECT value FROM app_settings WHERE key=?').bind(THE_KEY).first<{ value: string }>(), readZaloSetting(db, 'zalo_settings_v1', DEFAULT_ZALO_SETTINGS), loadIm(db, now),
  ]);
  const bots = theoLich(map, schedule.boss), settings = { ...DEFAULT_ZALO_SETTINGS, ...st };
  const list = contacts.filter((c) => c.active && (owner || c.kind !== 'ngoai'));
  const ids = [...new Set(list.map((c) => c.user_id).filter((id): id is string => !!id))];
  const roles = new Map(ids.length ? (await db.prepare(`SELECT id, role FROM users WHERE disabled=0 AND id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<{ id: string; role: string }>()).results.map((u) => [u.id, u.role] as const) : []);
  const team = (dept: string) => list.filter((c) => { const g = goiOf(store, c.id); return g.teams.some((t) => t.dept === dept) && (sendsAny(g.morning) || sendsAny(g.slots)); }).length;
  return {
    owner,
    bots: BOT_IDS.map((id) => ({ id, caiDat: bots[id], gio: gioChonDuoc(id, schedule.boss), lanGui: daGui[id] ?? [], team: id === 'sale' || id === 'cskh' ? team(id) : 0 })),
    nguoi: list.map((c): BotNguoi => {
      const k = kenhOf(kenh, c.id);
      return {
        id: c.id, ten: c.name, nhom: goiGroupKind(c.kind, c.user_id ? roles.get(c.user_id) : undefined), phu: c.team_name || '',
        qua: !c.chat_id ? 'chua-noi' : !c.user_id ? (tatZalo ? 'chua-tai-khoan' : 'zalo') : k !== 'zalo' ? 'app' : tatZalo ? 'chua-mo-app' : 'zalo',
        bots: botCuaGoi(goiOf(store, c.id)),
      };
    }),
    lich: { guiSep: schedule.boss.send, homQua: schedule.boss.yesterdayTime, gioViec: schedule.overdue.time, hopTruoc: settings.remindBeforeMeetingMin, ...khungCanh(settings.idleFrom, settings.idleTo) },
    tatZalo, the: the ? theBat(the.value) : true, now: new Date(now).toISOString(), imDen,
    danhMuc: { phan: PHAN_BOT, hinh: BOT_ICONS.map((id) => ({ id, ten: BOT_ICON_TEN[id] })), mau: BOT_MAUS.map((id) => ({ id, ten: BOT_MAU_TEN[id], hex: BOT_MAU_HEX[id] })) },
  };
}

const idBot = (v: unknown): BotId => { if (!isBotId(v)) throw new Error('Không có bot này.'); return v; };

/** Lưu một bot. lich: giờ nhắc việc (bot Nhắc việc) hoặc số phút nhắc trước (bot Nhắc họp), cùng chỗ lưu với lịch chung.
 *  Trả phong = máy chủ chat đã nhận tên, hình mới ngay (không thì nó tự lấy trong 10 phút). */
export async function luuBot(db: D1Database, body: { id?: unknown; caiDat?: unknown; lich?: unknown }, now = Date.now(), chat: typeof callChat = callChat) {
  const id = idBot(body.id), schedule = await loadSchedule(db);
  const moi = kiemBot(id, body.caiDat, gioChonDuoc(id, schedule.boss));
  const lich = (body.lich && typeof body.lich === 'object' ? body.lich : {}) as { gioViec?: unknown; hopTruoc?: unknown };
  if (id === 'viec' && lich.gioViec !== undefined && lich.gioViec !== schedule.overdue.time) {
    if (!TIME_OPTIONS.includes(lich.gioViec as string)) throw new Error('Giờ nhắc việc không hợp lệ.');
    await writeZaloSetting(db, REPORT_SCHEDULE_KEY, { ...schedule, overdue: { time: lich.gioViec as string } });
  }
  if (id === 'hop' && lich.hopTruoc !== undefined) {
    const s = { ...DEFAULT_ZALO_SETTINGS, ...await readZaloSetting(db, 'zalo_settings_v1', DEFAULT_ZALO_SETTINGS) };
    if (s.remindBeforeMeetingMin !== lich.hopTruoc) await saveZaloSettings(db, { ...s, remindBeforeMeetingMin: lich.hopTruoc as number });
  }
  const cu = docCaiDat(await readZaloSetting<unknown>(db, BOT_CAI_DAT_KEY, null)), sau = { ...cu, [id]: moi };
  // Chỉ lưu bot đã chỉnh khác mặc định: mục hoặc mặc định đổi ở bản sau thì bot chưa chỉnh đi theo.
  const bots = Object.fromEntries(BOT_IDS.filter((b) => JSON.stringify(sau[b]) !== JSON.stringify(macDinhBot(b))).map((b) => [b, sau[b]]));
  await writeZaloSetting(db, BOT_CAI_DAT_KEY, { v: 1, at: new Date(now).toISOString(), bots });
  const doi = cu[id].ten !== moi.ten || cu[id].icon !== moi.icon || cu[id].mau !== moi.mau;
  const phong = doi ? (await chat('dong-bo', { method: 'POST', timeoutMs: 6000 }).catch(() => null))?.status === 200 : true;
  return { ok: true, caiDat: moi, phong };
}

/** Tạm im mọi bot tới giờ `den` (ISO, hoặc 'vo-han'); null = bật lại. Mốc báo cáo trong lúc im không gửi bù, ảnh đang chờ gửi lại thì bỏ. */
export async function datIm(db: D1Database, body: { den?: unknown }, now = Date.now()) {
  if (body.den === undefined) throw new Error('Thiếu giờ tạm im.');
  const imDen = kiemIm(body.den, now);
  const xoa = (key: string) => db.prepare('DELETE FROM app_settings WHERE key=?').bind(key).run();
  if (!imDen) { await xoa(BOT_IM_KEY); return { ok: true, imDen }; }
  await writeZaloSetting(db, BOT_IM_KEY, { den: imDen, at: new Date(now).toISOString() });
  await xoa(PHOTO_WAIT_KEY);
  return { ok: true, imDen };
}

/** Thêm, bỏ một người nhận của một bot. Ghi vào gói của người đó, các phần khác của gói giữ nguyên. */
export async function datNguoi(db: D1Database, body: { bot?: unknown; nguoi?: unknown; nhan?: unknown }, now = Date.now()) {
  const bot = idBot(body.bot);
  if (typeof body.nguoi !== 'string' || typeof body.nhan !== 'boolean') throw new Error('Thiếu người nhận.');
  const schedule = await loadSchedule(db), c = (await listContacts(db)).find((x) => x.id === body.nguoi);
  if (!c) throw new Error('Người này không có trong danh bạ.');
  if (body.nhan && c.kind === 'ngoai' && (bot === 'viec' || bot === 'hop')) throw new Error('Người nhận ngoài web không nhận nhắc việc, nhắc họp.');
  const g = goiThemBot(goiOf(await loadGoiStore(db, schedule, now), c.id), bot, body.nhan, schedule, c.kind === 'leader' && c.dept === 'sale');
  const goi = await saveGoi(db, c.id, g, now);
  return { ok: true, bots: botCuaGoi(goi), goi };
}

/** Tin chữ mẫu của bot, mỗi mục một tin (tên và số mẫu). */
function tinMau(bot: BotId, now: number): { phan: string; tin: string }[] {
  const today = todayVn(now);
  const viec = (no: number, title: string, due: string): Task => ({ id: String(no), no, title, detail: '', assignee_id: '', assigner_id: '', parent_id: null, urgent: 0, due_date: due, status: 'dang_lam' as Task['status'], reason: '', created_at: '', updated_at: '', done_at: null });
  if (bot === 'viec') return [
    { phan: 'cua-minh', tin: '⚠️ Việc tới hạn hôm nay / quá hạn\n' + formatList([viec(12, 'Gọi lại khách mẫu', today)]) },
    { phan: 'cua-team', tin: 'Chậm tiến độ team\n' + formatOverdue([viec(9, 'Nhân viên mẫu: Gửi báo giá', addDays(today, -2))]) },
  ];
  if (bot === 'hop') return [{ phan: 'nhac', tin: 'Nhắc họp\n' + formatMeetingMessage({ id: 'm', no: 3, title: 'Họp team mẫu', place: 'Phòng họp', start_at: new Date(now + 3600000).toISOString(), note: '', created_by: '', cancelled_at: null }) }];
  // Nguồn mẫu: hai Sale cùng chốt thấp ở "Nguồn mẫu", một Sale khác kéo mức chung lên.
  const a = analyzeSources([
    { seller_id: 'a', marketer_id: 'm', base: 10, closed: 1 }, { seller_id: 'b', marketer_id: 'm', base: 10, closed: 6 }, { seller_id: 'a', marketer_id: 'n', base: 8, closed: 4 },
  ], [{ id: 'x', name: 'Nguồn mẫu 1', memberIds: ['m'] }, { id: 'y', name: 'Nguồn mẫu 2', memberIds: ['n'] }], new Map([['a', 'Nhân viên mẫu 1'], ['b', 'Nhân viên mẫu 2']]));
  const thap = a.sellers.filter((s) => s.sources.some((x) => x.low));
  return [
    { phan: 'chot-thap', tin: lowRateText('Team mẫu', '10:30', [{ sellerId: 'a', name: 'Nhân viên mẫu 1', base: 12, closed: 3, rate: 25 }, { sellerId: 'b', name: 'Nhân viên mẫu 2', base: 10, closed: 3, rate: 30 }]) },
    { phan: 'nguon', tin: thap.length ? sourceAlertText('Team mẫu', '10:30', thap) : weakSourceText('10:30', a.weak) },
    { phan: 'lau', tin: formatIdleAlert('Nhân viên mẫu 1', 75, '09:15') },
  ];
}

/** Lúc cắt số ("10h", "11h43" của ngày đó). Không lấy giờ lưu ảnh: xem trước, gửi thử dạng ảnh lưu lại số cũ với giờ mới. */
const gioCat = (d: BossData): number | null => {
  const m = /^(\d{1,2})h(\d{2})?$/.exec(d.until ?? '');
  return m ? Date.parse(`${d.day}T${m[1].padStart(2, '0')}:${m[2] ?? '00'}:00+07:00`) : null;
};
export type BotXem = { /** Thẻ đủ mọi mục, trang tự lọc theo mục đang chọn. */ the: BaoCao | null; anh: string | null; tin: { phan: string; tin: string }[]; luc: string | null };
/** Xem trước một bot: thẻ dựng từ số báo cáo đã lưu gần nhất, hoặc ảnh khi chọn gửi dạng ảnh. Không gửi gì. */
export async function xemBot(db: D1Database, id: unknown, anh: boolean, now = Date.now()): Promise<BotXem> {
  const bot = idBot(id);
  if (!laBotBaoCao(bot)) return { the: null, anh: null, tin: tinMau(bot, now), luc: null };
  const so = await latestBossData(db, now);
  if (!so) return { the: null, anh: null, tin: [], luc: null };
  const img = anh ? bossImages(so.data, true).find((x) => x.img.page === bot)?.img : undefined;
  return { the: theBaoCao(so.data, bot), anh: img ? await saveMorningImage(db, img, now) : null, tin: [], luc: new Date(gioCat(so.data) ?? Date.parse(so.at)).toISOString() };
}

type SoNay = { at: number; data: BossData };
/** Số vừa tính dùng lại trong 5 phút cho mọi bot, mọi người hỏi, nên hỏi dồn dập cũng chỉ đọc đơn gốc tối đa 12 lần một giờ. */
export const GIU_SO_MS = 5 * 60000;
const DOI_TOI_DA_MS = 80_000;
/** Người chỉ xem team mình: KPI đặt cho cả team, chưa đặt thì cộng KPI từng người trong team (như Tổng quan). KPI đặt theo POS và KPI marketer là của cả bộ phận, so với số của một team thì ra "đạt 5%" oan. */
const cuaTeam = (d: BossData): BossData => {
  const goal = (x: { teamGoal?: number | null; goals?: Record<string, number> }) => x.teamGoal || Object.values(x.goals ?? {}).reduce((a, b) => a + b, 0) || null;
  return { ...d, chiTeam: true, sale: { ...d.sale, kpi: { ...d.sale.kpi, goal: goal(d.sale) } }, cskh: { ...d.cskh, kpi: { ...d.cskh.kpi, goal: goal(d.cskh) } }, mkt: { ...d.mkt, kpi: { ...d.mkt.kpi, goal: null } } };
};
type O = { xong?: SoNay; dang?: Promise<SoNay> };
/** Mỗi phạm vi xem một ô nhớ (24/12/2026): Leader đã gán team hỏi trước thì chủ hệ thống không nhận số của riêng team đó. */
const kho = new WeakMap<D1Database, Map<string, O>>();
/** Số báo cáo từ 0h tới lúc hỏi, cùng hàm với báo cáo gửi theo giờ. Vừa có lượt gửi trong 5 phút thì lấy số của lượt đó (số cả công ty, nên chỉ cho người xem cả công ty). */
async function soLucNay(db: D1Database, now: number, tinh: typeof bossReportData): Promise<SoNay> {
  const day = todayVn(now), caCongTy = xemCaCongTy(), pv = khoaPhamVi(), theoPv = kho.get(db) ?? new Map<string, O>(), k = theoPv.get(pv) ?? {};
  kho.set(db, theoPv); theoPv.set(pv, k);
  const con = (x: SoNay) => x.data.day === day && !!x.data.until && now >= x.at && now - x.at < GIU_SO_MS;
  if (k.xong && con(k.xong)) return k.xong;
  k.dang ??= (async () => {
    const luu = caCongTy ? await latestBossData(db, now).catch(() => null) : null, cu = luu && { at: gioCat(luu.data) ?? 0, data: luu.data };
    // Bản xem thử (số ảo) chỉ có số của những ngày đã tạo sẵn.
    if (cu && (con(cu) || env.DEMO_MODE === '1')) return cu;
    // Luồng đọc của việc nền: không chiếm luồng của các trang đang mở.
    const data = await backgroundQuery(() => tinh(day, new Date(now + 7 * 3600000).toISOString().slice(11, 16), false, now, db), DOI_TOI_DA_MS);
    return { at: now, data: caCongTy ? data : cuaTeam(data) };
  })().then((x) => (k.xong = x)).finally(() => { k.dang = undefined; });
  const loi = 'Chưa tính được số lúc này, thử lại sau ít phút.';
  return withTimeout(k.dang, DOI_TOI_DA_MS, loi).catch((e) => { console.error('bot so: tính số lỗi', e instanceof Error ? e.message : e); throw new Error(loi); });
}
const CHI_TEAM = 'Chỉ tính team của người hỏi, không phải cả công ty';
/** Câu phụ khi người hỏi là Leader đã gán team. Doanh thu công ty, theo POS, chi phí QC, đơn chuyển đi không lọc theo team (lib/zalo/boss-data.ts) nên phải nói rõ. */
const CAU_TEAM: Record<BotBaoCao, string> = {
  tong: 'Sale, CSKH, MKT chỉ tính team của người hỏi; doanh thu công ty và theo POS là cả công ty',
  sale: CHI_TEAM, cskh: CHI_TEAM,
  mkt: 'Chỉ tính team của người hỏi, riêng chi phí QC là cả công ty',
  vandon: 'Đơn chuyển đi là cả công ty; riêng Hoàn, Hủy (tháng) chỉ tính team của người hỏi',
};
/** Phím "Số bây giờ" trong phòng bot: thẻ đủ mọi mục như xemBot, app tự lọc theo mục đang bật. Không gửi tin nào. */
export async function soBot(db: D1Database, id: unknown, now = Date.now(), tinh = bossReportData): Promise<{ the: BaoCao; luc: string }> {
  const bot = idBot(id);
  if (!laBotBaoCao(bot)) throw new Error('Bot này không báo số, không hỏi số được.');
  const so = await soLucNay(db, now, tinh), the = theBaoCao(so.data, bot);
  // Leader đã gán team chỉ nhận số của team mình: thẻ phải nói rõ, để người được chuyển tiếp không hiểu là số cả công ty.
  return { the: so.data.chiTeam ? { ...the, phu: `${the.phu}. ${CAU_TEAM[bot]}` } : the, luc: new Date(so.at).toISOString() };
}
/** Muốn chuyển tiếp số vừa hỏi: đặt thẻ đó vào phòng bot của chính người bấm rồi trả mã tin, app mở màn chuyển tiếp có sẵn với tin này.
 *  Số do máy chủ dựng lại, app không gửi số lên nên không sửa được. */
export async function guiSo(db: D1Database, body: { id?: unknown }, userId: string, now = Date.now(), tinh = bossReportData, chat: typeof callChat = callChat) {
  const { the, luc } = await soBot(db, body.id, now, tinh), c = (await loadBotCaiDat(db))[the.loai];
  const r = await chat<{ ok?: boolean; roomId?: string; msgId?: string }>('gui', { body: { uid: userId, bot: the.loai, zbs: theCua(locPhan(the, c) ?? the, c.ten) }, timeoutMs: 20000 }).catch(() => null);
  if (r?.status !== 200 || !r.data.roomId || !r.data.msgId) throw new Error('Máy chủ nhắn tin chưa nhận thẻ này. Thử lại sau ít phút.');
  return { ok: true, roomId: r.data.roomId, msgId: r.data.msgId, luc };
}

/** Gửi thử bản đang chỉnh (chưa cần lưu) vào app của chính người bấm, không gửi ai khác. */
export async function thuBot(db: D1Database, body: { id?: unknown; caiDat?: unknown }, userId: string, now = Date.now(), app: AppSend = sendToApp, taiAnh: (url: string) => Promise<Uint8Array | null> = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(90000) });
  return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
}) {
  const id = idBot(body.id), schedule = await loadSchedule(db), c = kiemBot(id, body.caiDat, gioChonDuoc(id, schedule.boss));
  const hong = 'Máy chủ nhắn tin chưa nhận tin thử. Thử lại sau ít phút.';
  if (!laBotBaoCao(id)) {
    const tin = tinMau(id, now).filter((t) => phanBat(c, t.phan)).map((t) => t.tin);
    for (const t of tin) { const text = `[Thử] ${t}`; if (!await app(userId, { text, tomTat: tomTatOf(text), bot: id })) throw new Error(hong); }
    return { ok: true, kieu: 'chu' as const, so: tin.length };
  }
  const so = await latestBossData(db, now);
  if (!so) throw new Error('Chưa có số báo cáo nào trong 3 ngày qua để gửi thử. Đợi tới mốc báo cáo kế tiếp.');
  const b = locPhan(theBaoCao(so.data, id), c);
  if (c.kieu === 'the' && b && await app(userId, { zbs: theCua({ ...b, tieuDe: `[Thử] ${b.tieuDe}` }, c.ten), bot: id }).catch(() => false)) return { ok: true, kieu: 'the' as const, so: 1 };
  // Chọn dạng ảnh, hoặc máy chủ nhắn tin bản cũ chưa nhận thẻ: gửi ảnh, giống lúc gửi thật.
  const img = bossImages(so.data, true).find((x) => x.img.page === id)!.img;
  const png = await taiAnh(`${webOrigin()}/api/zalo/anh/${await saveMorningImage(db, img, now)}`).catch(() => null);
  if (!png || !await app(userId, { text: `[Thử] ${c.ten}`, png, tomTat: `[Thử] ${c.ten}`, bot: id })) throw new Error(hong);
  return { ok: true, kieu: 'anh' as const, so: 1 };
}
