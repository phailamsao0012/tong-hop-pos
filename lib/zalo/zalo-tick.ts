import { memoTick } from '@/lib/zalo/memo';
import { env } from 'cloudflare:workers';
import { overviewReport } from '@/lib/reports/overview-report';
import { resolveHrUnit } from '@/lib/teams/hr-unit';
import { countedFilter, teamFilter } from '@/lib/teams/team';
import { todayVn, addDays, vnDayStartUtc, vnRangeUtc } from '@/lib/shared/report-time';
import { chiNhanApp, kenhPhotoSender, kenhTextSender, kenhTheSender, nguoiNhanDuoc, sendToApp } from '@/lib/zalo/kenh';
import type { BotId } from '@/lib/chat/bot';
import { BOT_IM_KEY, botGui, botGuiNgay, botIm, docIm, phanBat, theoLich, type LuotGui } from '@/lib/chat/bot-cai-dat';
import { ghiDaGui, loadBotCaiDat, loadBotChay, loadIm } from '@/lib/zalo/bot-kho';
import { baoHanMuc, botCua, chuThich, gomAnh, loadGop, type KetQua, type Phan } from '@/lib/zalo/gop-gui';
import { parseGop, type GopSettings } from '@/lib/zalo/gop';
import { pruneMorningImages } from '@/lib/zalo/morning-store';
import { retryWaitingPhotos } from '@/lib/zalo/photo-wait';
import { webOrigin } from '@/lib/notify/origin';
import { logMessage, pruneMessages, type ChatKind } from '@/lib/zalo/zalo-chat';
import { loadGoiStore } from '@/lib/zalo/goi/chep';
import { goiOf, goiTimeOptions, nhanBot, sendsAny, sendsAt, type Goi, type GoiStore } from '@/lib/zalo/goi/goi';
import { buildGoiReport, caCongTy, goiText, type GoiReport } from '@/lib/zalo/goi/danh-muc';
import { theGoi } from '@/lib/zalo/the-team';
import type { BaoCao } from '@/lib/chat/the-bao-cao';
import { goiPages } from '@/lib/zalo/goi/trang';
import { buildBossSlotReport, bossSlotText, type BossSlotReport, type BossSlotTeam } from '@/lib/zalo/slot-report';
import { BOSS_FIVE_KEY, BOSS_YESTERDAY_PAGES, bossImages, type BossImage } from '@/lib/zalo/boss-report';
import { bossReportData } from '@/lib/zalo/boss-data';
import { buildMorningReport, morningText, withHidden, type MorningData, type MorningReport } from '@/lib/zalo/morning-report';
import { dropHidden, hiddenReportIds } from '@/lib/zalo/khong-bao-cao';
import { REPORT_SCHEDULE_KEY, hiddenSections, legacySlotKey, parseReportSchedule, previousTime, runsOn, timeKey, timeLabel } from '@/lib/zalo/report-schedule';

const MORNING_TEST = 'anh-1';
import { listTargets } from '@/lib/kpi/targets';
import { KPI2_KEY, parseKpi2 } from '@/lib/kpi/kpi2';
import { kpi2Rows, type Kpi2Row } from '@/lib/zalo/kpi2-report';
import { sellerProductQty, qtyOf } from '@/lib/reports/seller-product-qty';
import { cskhUpsell, upsellOf } from '@/lib/reports/cskh-upsell';
import { POS } from '@/lib/shared/report-model';
import { LOW_RATE_KEY, currentSlot, lowRateDue, lowRateText, pickLowRate, todayRates, type LowRateState } from '@/lib/zalo/low-rate';
import { WEB_TEAMS_KEY, parseWebTeams } from '@/lib/teams/web-teams';
import { mktTeams } from '@/lib/teams/mkt-teams-source';
import { analyzeSources, pickSourceAlerts, sellerNames, sourceAlertText, sourceRows, weakSourceText, type SourceAlertState } from '@/lib/reports/sale-nguon';
import { SOURCE_ALERT_KEY, mktLeaderContacts, ownerContacts } from '@/lib/zalo/alert-recipients';
import { SO_MOC_KEY, nhanMoc, type LuotMoc, type PhanMoc } from '@/lib/zalo/so-moc';
import { DEFAULT_ZALO_SETTINGS, listContacts, writeZaloSetting, formatList, formatOverdue, formatIdleAlert, formatMeetingMessage, type Contact, type Task, type Meeting, type ZaloSend } from '@/lib/zalo/zalo-work';
import { employeeGoals, monthByPerson, withStaffKpi, type StaffMonth } from '@/lib/zalo/staff-kpi';
import { oldClosedSql, sumOld } from '@/lib/zalo/don-cu';
import { REVENUE_AT } from '@/lib/reports/stats';

type Snapshot = { total: number; orders: number; created?: number; createdClosed?: number; people: Record<string, { name: string; total: number; orders: number }>;
  /** CSKH: đơn cũ chốt trong khung (chỉ để vẽ, không lưu vào state). */ old?: TeamOld };
type TeamOld = ReturnType<typeof sumOld>;
type TickState = { day?: string; morning?: string; morningTest?: string; overdue?: string; slot12?: string; slot17?: string; slot22?: string; idle?: string; prune?: string; snap?: Record<string, Record<string, Snapshot>>;
  /** Ngày đã gửi báo cáo ca theo giờ "HH:MM" (Cài đặt báo cáo); ca 12:00/17:00/22:00 vẫn ghi thêm khoá cũ slot12… */
  slots?: Record<string, string>;
  /** Ngày đã gửi báo cáo sếp theo giờ "HH:MM" (lịch riêng của sếp, 04/12/2026). */
  boss?: Record<string, string>;
  /** Ngày đã gửi ảnh Sale + MKT trọn ngày hôm qua cho sếp. */
  bossY?: string;
  /** Ngày đã gửi ảnh tự chọn của gói theo giờ "HH:MM" (gói báo cáo từng người, 09/12/2026). */
  goi?: Record<string, string>;
  /** Số cùng giờ các ngày trước để báo cáo ca so sánh (giữ 15 ngày): team → ngày → giờ. */
  hist?: Record<string, Record<string, Record<string, { net: number; orders: number; created: number; createdClosed: number }>>>;
  /** Doanh số tháng tới hết hôm qua + KPI, lưu lúc 8h để báo cáo ca khỏi đọc lại D1. */
  month?: Record<string, { day: string; monthNet: number; goal: number | null; workingDays: number | null; staff?: StaffMonth }> };
/** CSKH: đơn tạo trước `day`, chốt lần đầu trong [đầu ngày `day`, endUtc) của người trong team (dòng "Chốt đơn cũ", 15/12/2026). Sale: null.
 *  Mọi POS cộng dồn theo người, cùng phạm vi người như số team (teamFilter). Một câu đọc theo chỉ mục (pos_id, first_closed_at). */
export async function zaloTeamOld(dept: string, scope: { team: Parameters<typeof teamFilter>[1]; unit: Parameters<typeof teamFilter>[3] }, day: string, endUtc: string): Promise<TeamOld | null> {
  if (dept !== 'cskh') return null;
  const start = vnDayStartUtc(day), posIds = POS.map((p) => p.id);
  const rows = await env.DB.prepare(oldClosedSql(posIds.length, REVENUE_AT, teamFilter('o.seller_id', scope.team, true, scope.unit) + countedFilter('o.seller_id')))
    .bind(...posIds, start, endUtc, start).all<{ id: string; orders: number; net: number }>();
  return sumOld(rows.results);
}
export async function zaloTeamSnapshot(leader: Contact, day: string): Promise<Snapshot | null> {
  if (!leader.team_id || !['sale', 'cskh'].includes(leader.dept)) return null;
  const scope = await resolveHrUnit(new URLSearchParams({ hrTeam: leader.team_id }), leader.dept as 'sale' | 'cskh');
  if (scope instanceof Response || scope.dropped || !scope.unit) return null;
  const report = await overviewReport({ posIds: [], start: day, end: day, team: scope.team, unit: scope.unit });
  const people = Object.fromEntries(report.current.byEmployee.filter(r => r.sellerId).map(r => [r.sellerId, { name: r.name, total: r.closedNet, orders: r.closedOrders }]));
  const members = (await env.DB.prepare(`SELECT DISTINCT user_id,name FROM pos_users WHERE name<>''${teamFilter('user_id', scope.team, true, scope.unit)}${countedFilter('user_id')}`).all<{ user_id: string; name: string }>()).results;
  for (const member of members) people[member.user_id] ??= { name: member.name, total: 0, orders: 0 };
  // Người đã nghỉ (mọi tài khoản Pancake đã khoá, hoặc trong danh sách "Không báo cáo") ra khỏi danh sách theo người; tổng team giữ nguyên (11/12/2026).
  const hidden = await hiddenReportIds(env.DB);
  const endUtc = [vnRangeUtc(day, day).endUtc, new Date().toISOString().slice(0, 19)].sort()[0];
  const old = await zaloTeamOld(leader.dept, scope, day, endUtc).catch(() => null);
  return { total: report.current.total.closedNet, orders: report.current.total.closedOrders, created: report.current.total.orders, createdClosed: report.current.total.createdClosedOrders, people: dropHidden(people, hidden), ...(old ? { old } : {}) };
}
export type ZaloPhotoSend = (chatId: string, photoUrl: string, caption: string, bot?: BotId) => Promise<boolean>;
/** Gửi báo cáo dạng thẻ số vào app (lib/zalo/kenh.ts kenhTheSender). Test truyền sendPhoto giả thì không gọi máy chủ chat thật. */
export type TheSend = ReturnType<typeof kenhTheSender>;
type MorningNumbers = Omit<MorningData, 'overdue' | 'dueToday' | 'meetings'> & {
  /** Số tháng + KPI từng người cho ảnh ca hôm nay (tháng của hôm nay: ngày 1 thì m trống). */ staff?: StaffMonth };
/** Số cho báo cáo 8h: một lần đọc báo cáo tổng quan của team, từ đầu tháng (hoặc 14 ngày trước) tới hết hôm qua. */
export async function zaloMorningData(leader: Contact, today: string): Promise<MorningNumbers | null> {
  if (!leader.team_id || !['sale', 'cskh'].includes(leader.dept)) return null;
  const dept = leader.dept as 'sale' | 'cskh';
  const scope = await resolveHrUnit(new URLSearchParams({ hrTeam: leader.team_id }), dept);
  if (scope instanceof Response || scope.dropped || !scope.unit) return null;
  const y = addDays(today, -1), monthStart = y.slice(0, 8) + '01', from = addDays(y, -13);
  const report = await overviewReport({ posIds: [], start: from < monthStart ? from : monthStart, end: y, team: scope.team, unit: scope.unit });
  const days = new Map<string, MorningData['days'][number]>();
  for (const s of report.current.series) {
    const d = days.get(s.bucket) ?? { day: s.bucket, net: 0, orders: 0, created: 0, createdClosed: 0 };
    d.net += s.closedNet; d.orders += s.closedOrders; d.created += s.orders; d.createdClosed += s.createdClosedOrders;
    days.set(s.bucket, d);
  }
  const members = (await env.DB.prepare(`SELECT DISTINCT user_id,name FROM pos_users WHERE name<>''${teamFilter('user_id', scope.team, true, scope.unit)}${countedFilter('user_id')}`).all<{ user_id: string; name: string }>()).results;
  const hidden = await hiddenReportIds(env.DB);
  const old = await zaloTeamOld(dept, scope, y, vnRangeUtc(y, y).endUtc).catch(() => null);
  const people = new Map(members.filter((m) => !hidden.has(String(m.user_id))).map((m) => [m.user_id, { id: String(m.user_id), name: m.name, net: 0, orders: 0, old: old?.byId[String(m.user_id)] }]));
  for (const r of report.current.byEmployeeDay) {
    const p = r.day === y ? people.get(r.sellerId) : undefined;
    if (p) { p.net += r.closedNet; p.orders += r.closedOrders; }
  }
  const targets = await listTargets(y.slice(0, 7));
  const target = targets.find((t) => t.scope === 'team' && t.refId === scope.unit!.id);
  // Bảng cả team (13/12/2026): ảnh 8h = tháng của hôm qua; ảnh ca hôm nay = tháng của hôm nay (ngày 1 bắt đầu từ 0).
  const yMonth: StaffMonth = { m: monthByPerson(report.current.byEmployeeDay, monthStart, y), g: employeeGoals(targets) };
  const staff: StaffMonth = today.slice(0, 7) === y.slice(0, 7) ? yMonth : { m: {}, g: employeeGoals(await listTargets(today.slice(0, 7))) };
  return {
    staff, old: old?.total ?? null,
    team: leader.team_name, dept, today, days: [...days.values()],
    monthNet: [...days.values()].filter((d) => d.day >= monthStart).reduce((a, d) => a + d.net, 0),
    goal: target?.revenue || null, workingDays: target?.workingDays ?? null, people: withStaffKpi([...people.values()], yMonth, false),
  };
}
type Kpi2Shared = Map<string, Promise<unknown>>;
const once = <T,>(cache: Kpi2Shared, key: string, load: () => Promise<T>) => {
  if (!cache.has(key)) cache.set(key, load().catch(() => null));
  return cache.get(key) as Promise<T | null>;
};
/** Dòng chỉ tiêu KPI mới của team, số từ đầu tháng tới hết toDay (lib/zalo/kpi2-report.ts). Team chưa đặt chỉ tiêu thì không đọc thêm gì.
 *  Số lượng sản phẩm và tỷ lệ upsell đọc một lần cho mọi team trong cùng lượt gửi (cache). */
export async function zaloKpi2(leader: Contact, toDay: string, cache: Kpi2Shared): Promise<Kpi2Row[]> {
  if (!leader.team_id || !['sale', 'cskh'].includes(leader.dept)) return [];
  const dept = leader.dept as 'sale' | 'cskh', month = toDay.slice(0, 7), monthStart = `${month}-01`;
  const map = await once(cache, `kpi:${month}`, async () => parseKpi2((await env.DB.prepare('SELECT value FROM app_settings WHERE key=?').bind(KPI2_KEY(month)).first<{ value: string }>())?.value));
  const scope = await resolveHrUnit(new URLSearchParams({ hrTeam: leader.team_id }), dept);
  if (scope instanceof Response || scope.dropped || !scope.unit) return [];
  const goal = map?.[`team:${scope.unit.id}`];
  if (!goal) return [];
  const ids = (await env.DB.prepare(`SELECT DISTINCT user_id FROM pos_users WHERE name<>''${teamFilter('user_id', scope.team, true, scope.unit)}${countedFilter('user_id')}`).all<{ user_id: string }>()).results.map((r) => String(r.user_id));
  if (!ids.length) return [];
  const posIds = POS.map((p) => p.id), { startUtc, endUtc } = vnRangeUtc(monthStart, toDay);
  const sums = dept === 'sale' && (goal.assigned || goal.closed || goal.orders)
    ? await env.DB.prepare(`SELECT SUM(assigned_orders) AS assigned, SUM(assigned_closed_orders) AS closed, SUM(closed_orders) AS orders FROM stats_daily
        WHERE pos_id IN (${posIds.map(() => '?').join(',')}) AND day>=? AND day<=? AND seller_id IN (${ids.map(() => '?').join(',')})`).bind(...posIds, monthStart, toDay, ...ids).first<{ assigned: number; closed: number; orders: number }>()
    : null;
  const qty = goal.products && Object.keys(goal.products).length ? await once(cache, `qty:${monthStart}:${toDay}`, () => sellerProductQty(env.DB, posIds, startUtc, endUtc)) : null;
  const upsell = dept === 'cskh' && goal.upsellRate ? await once(cache, `up:${monthStart}:${toDay}`, () => cskhUpsell(env.DB, posIds, startUtc, endUtc)) : null;
  const daysInMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  return kpi2Rows(goal, {
    assigned: Number(sums?.assigned ?? 0), closed: Number(sums?.closed ?? 0), orders: Number(sums?.orders ?? 0),
    upsellRate: upsell ? upsellOf(upsell, ids).rate : null, products: qty ? qtyOf(qty, ids) : {},
  }, dept, Number(toDay.slice(8, 10)), daysInMonth);
}

/** Lệnh gửi ngay báo cáo sếp (anh Vũ 14/11/2026: "gửi ngay báo cáo sếp hôm nay 14/11 (mốc 22h, 2 ảnh)"): ghi app_settings
 *  key BOSS_NOW_KEY = {"day":"2026-11-14","hour":"22"} (trên PC), lượt cron kế tiếp gửi cho mọi người nhận báo cáo sếp đã nối Zalo rồi xoá key.
 *  Gửi đúng số của mốc đó (cắt tại giờ đó, như báo cáo ca). Lịch sếp 04/12/2026: hour là giờ "08" / "10" / "15" … hoặc "HH:MM"
 *  (số hôm nay từ 0h tới mốc, kể cả "08"); hour "09:30" = ảnh Sale + MKT trọn ngày hôm trước của ngày day.
 *  Gửi thử 5 ảnh (27/11/2026): thêm "five": true và "to": "<id người nhận>" (chỉ người đó, kể cả không phải sếp) — vd {"day":"2026-11-27","hour":"12","five":true,"to":"<id>"}.
 *  Không có "five": gửi 5 ảnh khi đã bật BOSS_FIVE_KEY, chưa bật thì 2 ảnh kiểu cũ.
 *  Mỗi người nhận 1 ảnh ghép (lib/zalo/gop.ts); thử kiểu ghép khác thì thêm "gop": {"cols":2} hoặc {"moiAnh":2}. */
export const BOSS_NOW_KEY = 'zalo_boss_now_v1';
/** Đã bật gửi 5 ảnh cho mọi người nhận báo cáo sếp chưa (app_settings BOSS_FIVE_KEY = '1'). */
export async function bossFiveOn(db: D1Database) {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(BOSS_FIVE_KEY).first<{ value: string }>().catch(() => null);
  return row?.value === '1';
}
export async function sendBossReportNow(db: D1Database, day: string, hour: string, opts: { sendPhoto?: ZaloPhotoSend; send?: ZaloSend; bossData?: typeof bossReportData; five?: boolean; to?: string; gop?: GopSettings; the?: TheSend } = {}) {
  const yesterday = hour === BOSS_YESTERDAY_NOW, at = Date.parse(`${day}T${hour.includes(':') ? hour : `${hour}:00`}:00+07:00`);
  const all = (await nguoiNhanDuoc(db, await listContacts(db))).filter((c) => c.active && c.chat_id);
  // Gửi thử ("to") chỉ gửi đúng người đó; còn lại người có ảnh sếp (hoặc ảnh hôm qua) trong gói của mình (gói báo cáo từng người, 09/12/2026).
  const store = opts.to ? null : await loadGoiStore(db, parseReportSchedule((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(REPORT_SCHEDULE_KEY).first<{ value: string }>())?.value));
  const bosses = opts.to ? all.filter((c) => c.id === opts.to) : all.filter((c) => sendsAny(goiOf(store, c.id)[yesterday ? 'bossYesterday' : 'boss']));
  if (!bosses.length) return [];
  const data = await (opts.bossData ?? bossReportData)(day, hour, yesterday, at, db);
  const photo = opts.sendPhoto ?? kenhPhotoSender({ db });
  const list = yesterday ? bossImages(data, true, BOSS_YESTERDAY_PAGES) : bossImages(data, opts.five ?? await bossFiveOn(db), undefined, !!opts.to);
  const bots = await loadBotCaiDat(db);
  // Ảnh chưa gửi được: chờ gửi lại ảnh (lib/zalo/photo-wait.ts), không gửi bản chữ thay ảnh (anh Vũ 20/11/2026); người nhận thử cũng vậy.
  const gop = gomAnh({ db, now: Date.now(), settings: opts.gop ?? await loadGop(db), chuThich: yesterday ? `Báo cáo trọn ngày ${ngayGon(addDays(day, -1))}` : chuThich(timeLabel(hour.includes(':') ? hour : `${hour}:00`), day), photo, tach: await chiNhanApp(db), bots, the: opts.the ?? (opts.sendPhoto ? undefined : kenhTheSender({ db })), sendText: async () => {} });
  for (const c of bosses) for (const { img, text, label } of list) if (!store || !img.page || nhanBot(goiOf(store, c.id), img.page)) gop.them({ ...c, kind: 'boss' }, { report: img, text, label });
  const ket = await gop.gui();
  await ghiDaGui(db, luotCua(ket), Date.now());
  return ket.map((r) => ({ name: r.contact.name, label: r.labels.join(' + '), photo: r.photo }));
}
/** Mã ngắn, ổn định của một chuỗi (FNV-1a) để đặt tên phần báo cáo tự chọn trong sổ mốc. */
const maNgan = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36); };
/** Kết quả gửi ảnh, thẻ của một lượt thành dòng sổ "đã gửi" của từng bot. */
const luotCua = (ket: KetQua[]): LuotGui[] => ket.flatMap((k) => k.bots.map((bot) => ({ bot, nguoi: k.contact.id, ok: k.photo, kieu: k.kieu })));
const ngayGon = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
/** Lệnh gửi ngay: giờ này = ảnh Sale + MKT trọn ngày hôm qua. */
const BOSS_YESTERDAY_NOW = '09:30';
async function maybeBossNow(db: D1Database) {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(BOSS_NOW_KEY).first<{ value: string }>();
  if (!row) return;
  // Xoá trước (có điều kiện) để hai lượt cron không gửi 2 lần.
  const del = await db.prepare('DELETE FROM app_settings WHERE key=? AND value=?').bind(BOSS_NOW_KEY, row.value).run();
  if (!Number(del.meta?.changes ?? 0)) return;
  try {
    const req = JSON.parse(row.value) as { day?: string; hour?: string; five?: boolean; to?: string; gop?: unknown };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(req.day ?? '') || !/^([01]\d|2[0-3])(:(00|15|30|45))?$/.test(req.hour ?? '')) return;
    const out = await sendBossReportNow(db, req.day!, req.hour!, { five: req.five === true ? true : undefined, to: typeof req.to === 'string' && req.to ? req.to : undefined, gop: req.gop ? parseGop(req.gop) : undefined });
    console.log('zalo boss now', req.day, req.hour, JSON.stringify(out));
  } catch (e) { console.error('zalo boss now failed', e); }
}

type TuyChon = { db?: D1Database; send?: ZaloSend; snapshot?: typeof zaloTeamSnapshot; morningData?: typeof zaloMorningData; sendPhoto?: ZaloPhotoSend; sendThe?: TheSend; kpi2?: typeof zaloKpi2;
  /** Số báo cáo sếp (test thay bằng số giả). */ bossData?: typeof bossReportData;
  /** Gửi ảnh gộp doanh số các team kiểu cũ (chỉ còn dùng trong test cũ). */ legacyBossSlot?: boolean;
  /** Chạy sổ nhắc việc trong test (production luôn chạy). */ memo?: boolean;
  /** Thử lại ảnh đang chờ trong test (production luôn chạy). */ photoWait?: boolean;
  /** Tin báo sắp hết hạn mức trên app (test thay). */ baoApp?: typeof sendToApp };
/** Dependencies are injectable for local clock tests; production always uses the shared report and sender. */
export async function maybeZaloTick(now = Date.now(), options: TuyChon = {}) {
  const giu: { moc: LuotMoc | null } = { moc: null };
  try { await chayLuot(now, options, giu); } finally { giu.moc?.nha(); }
}
async function chayLuot(now: number, options: TuyChon, giu: { moc: LuotMoc | null }) {
  if (env.DEMO_MODE !== '1' && !env.ZALO_BOT_TOKEN?.trim()) return;
  const db = options.db ?? env.DB;
  if (!options.db) await maybeBossNow(db);
  // Ảnh báo cáo sếp đang chờ gửi lại (2 phút một lần, tối đa 60 phút). Chạy mỗi phút, trước mọi điều kiện thoát sớm.
  // Đang tạm im (nút Tạm im tất cả bot) thì không gửi lại; bấm im đã bỏ các ảnh đang chờ.
  if ((!options.db || options.photoWait) && !(await loadIm(db, now))) {
    const retryPhoto = options.sendPhoto ?? kenhPhotoSender({ db }, now);
    const textSender = options.send ?? kenhTextSender({ db }, now);
    await retryWaitingPhotos(db, now, retryPhoto, (chatId, t, bot) => textSender(chatId, t, bot), (id) => `${webOrigin()}/api/zalo/anh/${id}`,
      options.sendThe ?? (options.sendPhoto ? undefined : kenhTheSender({ db })), async (x, kieu) => {
        if (x.ghi) await logMessage(db, { ...x.ghi, dir: 'out', kind: 'text', delivered: true, now });
        if (x.bot) await ghiDaGui(db, [{ bot: x.bot, nguoi: x.chatId, ok: true, kieu }], now);
      }).catch((e) => console.error('zalo photo wait failed', e));
  }
  // Sổ nhắc việc (lib/zalo/memo.ts): đóng sổ im 15 phút, nhắc việc có hẹn, tin 8h15. Lỗi không chặn phần còn lại.
  const memoSend = options.send ?? kenhTextSender({ db }, now);
  // Bot Nhắc việc đang tắt thì coi như không ai nhận được, giống khi bot Zalo khoá.
  if (!options.db || options.memo) await memoTick(db, now, (chatId, t) => memoSend(chatId, t, 'viec'), async (l) => ((await loadBotChay(db, now)).viec.bat ? nguoiNhanDuoc(db, l) : [])).catch((e) => console.error('zalo memo tick failed', e));
  const local = new Date(now + 7 * 3600000).toISOString(), day = todayVn(now), time = local.slice(11, 16), hour = local.slice(11, 13);
  // One result row even when settings are absent. The indexed EXISTS also avoids a meeting read on quiet minutes.
  const row = await db.prepare(`WITH config AS (SELECT
    (SELECT value FROM app_settings WHERE key='zalo_settings_v1') AS settings,
    (SELECT value FROM app_settings WHERE key='zalo_tick_v1') AS tick,
    (SELECT value FROM app_settings WHERE key='${REPORT_SCHEDULE_KEY}') AS report,
    (SELECT value FROM app_settings WHERE key='${BOT_IM_KEY}') AS im,
    (SELECT value FROM app_settings WHERE key='${SO_MOC_KEY}') AS moc) SELECT settings,tick,report,im,moc,
    EXISTS(SELECT 1 FROM zalo_meetings m WHERE m.cancelled_at IS NULL AND m.start_at>? AND m.start_at<=strftime('%Y-%m-%dT%H:%M:%fZ', ?, '+' || COALESCE(json_extract(CASE WHEN json_valid(settings) THEN settings ELSE '{}' END,'$.remindBeforeMeetingMin'),60) || ' minutes') AND EXISTS(SELECT 1 FROM zalo_meeting_invites i WHERE i.meeting_id=m.id AND i.reminded_at IS NULL AND (i.answer IS NULL OR i.answer='co'))) AS meeting FROM config`)
    .bind(new Date(now).toISOString(), new Date(now).toISOString()).first<{ settings: string | null; tick: string | null; report: string | null; im: string | null; moc: string | null; meeting: number }>();
  /** Đang tạm im tới lúc nào. Đọc chung một câu với cài đặt nên phút không có việc vẫn chỉ một lần đọc. */
  const im = docIm(row?.im, now);
  const parse = <T,>(s: string | null | undefined, fallback: T): T => { try { return s ? JSON.parse(s) as T : fallback; } catch { return fallback; } };
  const settings = { ...DEFAULT_ZALO_SETTINGS, ...parse(row?.settings, {}) };
  const state = parse<TickState>(row?.tick, {});
  // Giờ gửi, lặp lại, mục trong báo cáo (Giao việc → Cài đặt báo cáo); chưa chỉnh = 08:00 và 12:00 / 17:00 / 22:00 hằng ngày, đủ mục.
  const schedule = parseReportSchedule(row?.report);
  if (state.day !== day) {
    state.day = day; state.snap = {}; state.slots = {};
    for (const t of Object.values(state.hist ?? {})) for (const d of Object.keys(t)) if (d < addDays(day, -15)) delete t[d];
  }
  // Báo cáo gửi theo giờ, mỗi giờ chia thành phần (lib/zalo/so-moc.ts). Đọc số lỗi, web tắt hay khởi động lại đúng phút đó thì lượt sau làm tiếp phần còn
  // thiếu (25/12/2026; trước đây lỡ đúng một phút là mất). Phần mà bản web trước đã gửi hôm nay thì bỏ, để lên bản giữa ngày không gửi trùng.
  const bossOn = schedule.boss.send && !options.legacyBossSlot, goiGio = options.legacyBossSlot ? [] : goiTimeOptions(schedule).custom;
  const phanMoc = (t: string): PhanMoc[] => {
    const cu = legacySlotKey(t), daCa = state.slots?.[t] === day || (cu !== null && state[cu] === day);
    return [
      // Giờ báo cáo sáng luôn chụp số của team (ca đầu tiên tính khung từ giờ này), kể cả khi tắt hoặc hôm nay không gửi.
      ...((t === schedule.morning.time && state.morning !== day) || (schedule.slots.times.includes(t) && settings.slotReports && runsOn(schedule.slots.repeat, day) && !daCa) ? ['doi' as const] : []),
      // Lịch báo cáo sếp riêng (anh Vũ 04/12/2026): giờ gửi đủ ảnh (số 0h tới giờ đó) và giờ gửi Sale + MKT trọn ngày hôm qua. Mỗi giờ một lần mỗi ngày.
      ...(bossOn && schedule.boss.times.includes(t) && state.boss?.[t] !== day ? ['sep' as const] : []),
      ...(bossOn && t === schedule.boss.yesterdayTime && state.bossY !== day ? ['homqua' as const] : []),
      // Ảnh tự chọn của gói (09/12/2026): chỉ ở các mốc ảnh sếp / ảnh hôm qua, dùng chung số của mốc đó.
      ...(goiGio.includes(t) && state.goi?.[t] !== day ? ['goi' as const] : []),
      ...(t === schedule.overdue.time && state.overdue !== day ? ['viec' as const] : []),
    ];
  };
  const luotMoc = giu.moc = await nhanMoc(db, { day, time, now, raw: row?.moc ?? null, phan: phanMoc,
    mocs: [schedule.morning.time, ...schedule.slots.times, ...(bossOn ? [...schedule.boss.times, ...(schedule.boss.yesterdayTime ? [schedule.boss.yesterdayTime] : [])] : []), ...goiGio, schedule.overdue.time] });
  /** Giờ hẹn của báo cáo đang làm; phút không có báo cáo thì là phút này (chỉ để đặt tên). */
  const gio = luotMoc?.time ?? time, lam = (p: PhanMoc) => !!luotMoc?.con.includes(p);
  const morning = lam('doi') && gio === schedule.morning.time;
  const overdue = lam('viec');
  const slotTime = schedule.slots.times.includes(gio) ? gio : null;
  const slot = lam('doi') && settings.slotReports && !!slotTime && runsOn(schedule.slots.repeat, day);
  const bossTime = lam('sep') && bossOn ? gio : null, bossYesterday = lam('homqua') && bossOn, goiTime = lam('goi') ? gio : null;
  /** Phần chưa xong ở lần này → những người còn thiếu. */
  const hong = new Map<PhanMoc, Map<string, Contact>>();
  const baoHong = (p: PhanMoc, ai: Contact[]) => { const m = hong.get(p) ?? new Map<string, Contact>(); for (const c of ai) if (c.chat_id) m.set(c.chat_id, c); hong.set(p, m); };
  const daNhan = (c: Contact, khoa: string) => !!luotMoc?.da(`${c.chat_id}|${khoa}`);
  /** Khoá giờ trong state.hist / state.snap: "08", "12" như trước; giờ lẻ "12:30". */
  const key = timeKey(gio);
  const prevTime = slotTime ? previousTime(schedule, slotTime) : null;
  const idle = (!state.idle || now - Date.parse(state.idle + ':00+07:00') >= 15 * 60000) && time >= settings.idleFrom && time <= settings.idleTo && settings.idleMinutes > 0 && state.idle !== local.slice(0, 16);
  const prune = hour === '02' && state.prune !== day;
  // Gửi thử báo cáo 8h cho sếp MỘT lần sau khi lên bản có ảnh (anh Vũ 02/11/2026: "gửi thử t xem có xem được k").
  const morningTest = settings.morningBrief && state.morningTest !== MORNING_TEST;
  // Báo ngay Sale tỷ lệ chốt dưới 40% (07/11/2026, 40% từ 06/12/2026): mỗi 15 phút, từ giờ báo cáo sáng tới giờ báo cáo ca cuối.
  const lowRate = lowRateDue(time, settings.idleFrom, settings.idleTo);
  // Đang tạm im thì chưa đánh dấu đã nhắc: hết im mà cuộc họp chưa bắt đầu thì vẫn nhắc.
  const meeting = !!row?.meeting && !im;
  if (!luotMoc && !idle && !meeting && !prune && !morningTest && !lowRate) return;
  // Cài đặt từng bot (Giao việc → Cài đặt báo cáo, 23/12/2026): bật tắt, giờ, thứ, mục, kiểu gửi. Chưa chỉnh thì mọi bot chạy như trước.
  // Đang tạm im: mọi bot coi như tắt, mốc đã qua không gửi bù; số của team vẫn chụp để ca sau so sánh đúng.
  const caiDat = await loadBotCaiDat(db), bots = theoLich(im ? botIm(caiDat) : caiDat, schedule.boss);
  const luot: LuotGui[] = [];
  // Bot Zalo đang tắt: người không nhận trong app coi như chưa nối, không gửi và không ghi tin cho họ (lib/zalo/tat-bot.ts).
  const contacts = (await nguoiNhanDuoc(db, await listContacts(db))).filter(c => c.active), leaders = contacts.filter(c => c.kind === 'leader');
  // Gói báo cáo từng người (anh Vũ duyệt 09/12/2026, "sửa cứng"): ai nhận gì chỉ theo gói anh tick; không có trong gói = không nhận.
  // Lần đầu (chưa có khoá) gói được chép từ đúng cách nhận cũ, ghi một lần.
  const store: GoiStore = await loadGoiStore(db, schedule, now);
  const goi = (c: Contact): Goi => goiOf(store, c.id);
  // Kênh gửi từng người (Zalo / App / Cả hai, 13/12/2026): lib/zalo/kenh.ts.
  const sender = options.send ?? kenhTextSender({ db }, now), chiApp = await chiNhanApp(db); let sent = 0;
  // Tin gửi leader/nhân viên cũng ghi vào tab Chat. Người chưa nối thì không ghi: nhắc họp, cảnh báo sẽ thử lại mỗi lượt.
  /** null = không gửi (chưa nối, hết trần của lượt); true / false = đã gửi, tới tay hay chưa. */
  const guiTin = async (c: Contact | undefined, text: string, bot?: BotId, kind: ChatKind = 'text', refNo?: number): Promise<boolean | null> => {
    if (!c?.chat_id || sent >= 30) return null; sent++;
    let delivered = true;
    // false: Zalo hết hạn mức tháng (lib/zalo/han-muc.ts), ghi là chưa gửi được.
    try { if (await sender(c.chat_id, text.slice(0, 2000), bot) === false) delivered = false; } catch { delivered = false; console.error('zalo tick send failed'); }
    if (bot) luot.push({ bot, nguoi: c.id, ok: delivered, kieu: 'chu' });
    if (c.kind !== 'boss') await logMessage(db, { contactId: c.id, dir: 'out', kind, refNo, body: text.slice(0, 2000), delivered, now });
    return delivered;
  };
  const send = async (...x: Parameters<typeof guiTin>) => (await guiTin(...x)) !== null;
  /** Tin chữ của một báo cáo theo giờ: đã nhận ở lần trước thì thôi. Người chỉ nhận trong app mà app đang hỏng, hoặc phút này đã hết lượt gửi, thì lần sau gửi lại. */
  const guiMoc = async (c: Contact, text: string, bot: BotId, khoa: string) => {
    if (daNhan(c, khoa)) return;
    const toi = await guiTin(c, text, bot);
    if (toi === null ? sent >= 30 : !toi && chiApp(c)) baoHong(khoa.split(':')[0] as PhanMoc, [c]);
    else if (toi !== null) await luotMoc?.ghi(`${c.chat_id}|${khoa}`, 'chu');
  };
  const snapshot = options.snapshot ?? zaloTeamSnapshot;
  const photo = options.sendPhoto ?? kenhPhotoSender({ db }, now);
  // Mọi ảnh của một người ở lượt này gom lại, cuối lượt gửi 1 ảnh ghép (anh Vũ 17/12/2026, lib/zalo/gop.ts). Zalo không nhận ảnh: sếp vào hàng chờ gửi lại,
  // leader / nhân viên nhận bản chữ như trước.
  const gopSettings = await loadGop(db);
  const gop = gomAnh({ db, now, settings: gopSettings, chuThich: gio === schedule.boss.yesterdayTime && !bossTime && !slot && !morning ? `Báo cáo trọn ngày ${ngayGon(addDays(day, -1))}` : chuThich(timeLabel(gio), day),
    ...(luotMoc ? { so: luotMoc, loi: (c: Contact, p: Phan) => { if (p.khoa) baoHong(p.khoa.split(':')[0] as PhanMoc, [c]); } } : {}),
    photo, tach: chiApp, bots, the: options.sendThe ?? (options.sendPhoto ? undefined : kenhTheSender({ db })), sendText: send, conLuot: () => sent < 30, dem: () => { sent++; } });
  const sendImage = (c: Contact, report: MorningReport | BossSlotReport | BossImage, text: string, label: string, khoa: string) => gop.them(c, { report, text: text.slice(0, 2000), label, khoa });
  // Số ảnh sếp của một mốc: đọc một lần mỗi mốc, ảnh sếp và ảnh tự chọn dùng chung. Mốc ảnh hôm qua = Sale + MKT trọn ngày hôm qua.
  const bossCache = new Map<string, ReturnType<typeof bossReportData>>();
  const bossDataAt = (t: string) => {
    if (!bossCache.has(t)) bossCache.set(t, (options.bossData ?? bossReportData)(day, timeKey(t), t === schedule.boss.yesterdayTime && !schedule.boss.times.includes(t), now, db));
    return bossCache.get(t)!;
  };
  if (morning || slot) {
    const bossTeams = new Map<string, BossSlotTeam>();
    // Một team có thể có cả Mentor và Leader nhận: số của team chỉ tính một lần.
    const teamNumbers = new Map<string, Promise<Snapshot | null>>(), morningNumbers = new Map<string, Promise<MorningNumbers | null>>();
    const kpi2Cache: Kpi2Shared = new Map(), kpi2Of = async (c: Contact, toDay: string) => (await once(kpi2Cache, `team:${c.team_id}:${c.dept}:${toDay}`, () => (options.kpi2 ?? zaloKpi2)(c, toDay, kpi2Cache))) ?? [];
    // Mỗi người × mỗi team trong gói của họ. Người không nhận giờ này vẫn đi qua vòng để chụp số của team (ca sau so sánh đúng).
    const targets = contacts.flatMap((c) => goi(c).teams.map((t): Contact => ({ ...c, team_id: t.id, team_name: t.name, dept: t.dept })));
    const guiSang = morning && settings.morningBrief && runsOn(schedule.morning.repeat, day);
    // Số của team là số lúc chạy, không cắt lại được về giờ hẹn. Làm trễ thì ghi đúng giờ chạy trên báo cáo; trễ quá 10 phút thì không lưu làm số cùng giờ.
    const gioSo = luotMoc!.tre >= 2 ? time : gio, luuGio = luotMoc!.tre <= 10;
    for (const leader of targets) {
      const nhan = (slot && sendsAt(goi(leader).slots, slotTime!, day)) || (guiSang && sendsAt(goi(leader).morning, schedule.morning.time, day)), khoa = `doi:${leader.team_id}`;
      // Lần làm lại: team đã chụp số mà người này đã nhận (hoặc không nhận giờ này) thì thôi.
      if (luotMoc!.lan > 1 && state.hist?.[leader.team_id!]?.[day]?.[key] && (!guiSang || state.month?.[leader.team_id!]?.day === day) && (!nhan || daNhan(leader, khoa))) continue;
      try {
        if (!teamNumbers.has(leader.team_id!)) teamNumbers.set(leader.team_id!, snapshot(leader, day));
        const current = await teamNumbers.get(leader.team_id!)!; if (!current) continue;
        const team = leader.team_id!;
        const snaps = (state.snap ??= {}), teamSnaps = snaps[team] ??= {};
        // Số cùng giờ để các ca sau so sánh (mỗi team ghi một lần mỗi giờ).
        ((state.hist ??= {})[team] ??= {})[day] ??= {};
        if (luuGio) state.hist[team][day][key] = { net: current.total, orders: current.orders, created: current.created ?? 0, createdClosed: current.createdClosed ?? 0 };
        const work = async () => {
          const ids = contacts.filter(c => c.id === leader.id || c.leader_id === leader.id).map(c => c.id);
          const tasks = (await db.prepare(`SELECT * FROM zalo_tasks WHERE status NOT IN ('xong','huy') AND assignee_id IN (${ids.map(() => '?').join(',')}) ORDER BY due_date LIMIT 500`).bind(...ids).all<Task>()).results;
          const meetings = (await db.prepare(`SELECT m.* FROM zalo_meetings m JOIN zalo_meeting_invites i ON i.meeting_id=m.id WHERE i.contact_id=? AND m.cancelled_at IS NULL AND m.start_at>=? AND m.start_at<?`).bind(leader.id, vnDayStartUtc(day) + 'Z', vnDayStartUtc(addDays(day, 1)) + 'Z').all<Meeting>()).results;
          const who = (t: Task) => ({ who: contacts.find((c) => c.id === t.assignee_id)?.name ?? '', title: t.title });
          return { overdue: tasks.filter((t) => t.due_date && t.due_date < day).map(who), dueToday: tasks.filter((t) => t.due_date === day).map(who), meetings: meetings.map((m) => `họp số ${m.no} ${m.title}`) };
        };
        if (slot && slotTime && sendsAt(goi(leader).slots, slotTime, day)) {
          // Ảnh ca dùng đúng kiểu ảnh 8h (anh Vũ 03/11/2026): số từ 0h tới giờ này, so cùng giờ hôm qua / tuần trước.
          const days = Array.from({ length: 13 }, (_, i) => addDays(day, i - 13)).flatMap((d) => { const h = state.hist?.[team]?.[d]?.[key]; return h ? [{ day: d, ...h }] : []; });
          const m = state.month?.[team], sameMonth = day.slice(0, 7) === addDays(day, -1).slice(0, 7);
          const kpiOk = !!m && m.day === day && sameMonth;
          const report = withHidden(buildMorningReport({
            team: leader.team_name, teamId: team, dept: leader.dept === 'cskh' ? 'cskh' : 'sale', today: addDays(day, 1), slotHour: timeKey(gioSo),
            days: [...days, { day, net: current.total, orders: current.orders, created: current.created ?? 0, createdClosed: current.createdClosed ?? 0 }],
            monthNet: (kpiOk ? m.monthNet : 0) + current.total, goal: kpiOk ? m.goal : null, workingDays: kpiOk ? m.workingDays : null,
            people: withStaffKpi(Object.entries(current.people).map(([id, p]) => ({ id, name: p.name, net: p.total, orders: p.orders, old: current.old?.byId[id] })), m && m.day === day ? m.staff : null, true),
            old: current.old?.total ?? null,
            kpi2: await kpi2Of(leader, day),
            ...await work(),
          }), hiddenSections(schedule.slots.sections));
          sendImage(leader, report, morningText(report), `báo cáo ${timeLabel(gioSo)}`, khoa);
        }
        if (slot) {
          const previous = prevTime ? teamSnaps[timeKey(prevTime)] : undefined;
          bossTeams.set(team, { team: leader.team_name, total: current.total - (previous?.total ?? 0), cumulative: current.total });
        }
        const { old: _old, ...saved } = current; if (luuGio) teamSnaps[key] = saved;
        if (guiSang) {
          if (!morningNumbers.has(team)) morningNumbers.set(team, (options.morningData ?? zaloMorningData)(leader, day));
          const numbers = await morningNumbers.get(team)!;
          if (numbers) {
            (state.month ??= {})[team] = { day, monthNet: numbers.monthNet, goal: numbers.goal, workingDays: numbers.workingDays, staff: numbers.staff };
            if (sendsAt(goi(leader).morning, schedule.morning.time, day)) { const report = withHidden(buildMorningReport({ ...numbers, teamId: team, kpi2: await kpi2Of(leader, addDays(day, -1)), ...await work() }), hiddenSections(schedule.morning.sections)); sendImage(leader, report, morningText(report), `báo cáo ${timeLabel(schedule.morning.time)}`, khoa); }
          }
        }
      } catch (e) { console.error('zalo team report failed', e instanceof Error ? e.message : e); baoHong('doi', nhan ? [leader] : []); }
    }
    // Báo cáo sếp gửi theo lịch riêng (bossTime / bossYesterday bên dưới, 04/12/2026), không theo giờ báo cáo leader.
    if (slot && bossTeams.size && schedule.boss.send && options.legacyBossSlot) {
      const report = buildBossSlotReport(`khung ${prevTime ? timeLabel(prevTime) : '0h'}–${timeLabel(gio)}`, key, day, [...bossTeams.values()], !schedule.boss.cumulative);
      for (const boss of contacts.filter(c => c.kind === 'boss')) sendImage(boss, report, bossSlotText(report), `báo cáo ${timeLabel(gio)}`, 'doi:gop');
    }
    if (morning) state.morning = day;
    if (slot && slotTime) { (state.slots ??= {})[slotTime] = day; const cu = legacySlotKey(slotTime); if (cu) state[cu] = day; }
  }
  // Báo cáo tổng quan cho sếp (anh Vũ 14/11/2026; lịch riêng 04/12/2026: 8h, 10h, 12h, 15h, 17h, 22h đủ ảnh, số từ 0h tới giờ gửi so cùng giờ hôm qua;
  // 9h30 ảnh Sale + MKT trọn ngày hôm qua). 5 ảnh khi đã bật BOSS_FIVE_KEY, chưa bật thì 2 ảnh kiểu cũ. Tắt "Báo cáo cho sếp" thì không gửi.
  // Lỗi số thì các lượt sau đọc lại và gửi phần còn thiếu, số vẫn cắt tại giờ hẹn (sổ mốc, 25/12/2026); ảnh, thẻ mà máy nhận chưa lấy được thì vào hàng chờ gửi lại.
  if (bossTime || bossYesterday) {
    // Người nhận: ai có ảnh sếp / ảnh hôm qua ở giờ này, thứ này trong gói của mình.
    const timesTo = bossTime ? contacts.filter((c) => c.chat_id && sendsAt(goi(c).boss, bossTime, day)) : [];
    const yesterdayTo = bossYesterday ? contacts.filter((c) => c.chat_id && sendsAt(goi(c).bossYesterday, schedule.boss.yesterdayTime!, day)) : [];
    if (timesTo.length || yesterdayTo.length) {
      if (bossTime && timesTo.length && !im) {
        try {
          const data = await bossDataAt(bossTime), five = await bossFiveOn(db);
          // Trang Vận đơn theo giờ của bot Vận đơn (mặc định chỉ 17h).
          const list = bossImages(data, five, undefined, five && botGui(bots.vandon, bossTime, day));
          // Bot tắt, không gửi giờ này hoặc người này không nhận bot đó thì bỏ. Ảnh kiểu cũ (chưa bật 5 ảnh) không thuộc bot nào nên luôn gửi.
          for (const boss of timesTo) for (const [i, { img, text, label }] of list.entries()) if (!img.page || (botGui(bots[img.page], bossTime, day) && nhanBot(goi(boss), img.page))) sendImage(boss, img, text, label, `sep:${img.page ?? i}`);
        } catch (e) { console.error('zalo boss report failed', e); baoHong('sep', timesTo); }
      }
      if (bossYesterday && yesterdayTo.length && !im) {
        try {
          const data = await bossDataAt(schedule.boss.yesterdayTime!);
          const list = bossImages(data, true, BOSS_YESTERDAY_PAGES);
          for (const boss of yesterdayTo) for (const [i, { img, text, label }] of list.entries()) if (!img.page || (botGui(bots[img.page], schedule.boss.yesterdayTime!, day) && nhanBot(goi(boss), img.page))) sendImage(boss, img, text, label, `homqua:${img.page ?? i}`);
        } catch (e) { console.error('zalo boss yesterday failed', e); baoHong('homqua', yesterdayTo); }
      }
    }
    if (bossTime) (state.boss ??= {})[bossTime] = day;
    if (bossYesterday) state.bossY = day;
  }
  // Ảnh tự chọn (gói báo cáo từng người, 09/12/2026): số lọc từ đúng số ảnh sếp của mốc này (một lần đọc cho mọi gói), gói giống nhau vẽ một lần.
  if (goiTime) {
    const to = contacts.filter((c) => { const g = goi(c).custom; return !!c.chat_id && !!g && g.metrics.length > 0 && sendsAt(g, goiTime, day); });
    if (to.length && !im) {
      try {
        const data = await bossDataAt(goiTime);
        const groups = new Map<string, { custom: NonNullable<Goi['custom']>; to: Contact[] }>();
        for (const c of to) { const g = goi(c).custom!, k = JSON.stringify([g.scope, g.metrics, g.kind]); const x = groups.get(k) ?? { custom: g, to: [] }; x.to.push(c); groups.set(k, x); }
        for (const [k, { custom, to: list }] of groups) {
          const report = buildGoiReport(data, custom.scope, custom.metrics), khoa = `goi:${maNgan(k)}`;
          if (!report) continue;
          if (custom.kind === 'chu') { if (bots[botCua(report)].bat) for (const c of list) await guiMoc(c, goiText(report), botCua(report), khoa); }
          else themGoi(gop, list, report, custom.kind, `ảnh tự chọn ${timeLabel(goiTime)}`, theGoi(data, custom.scope, custom.metrics), caCongTy(custom.scope), khoa);
        }
      } catch (e) { console.error('zalo goi report failed', e); baoHong('goi', to); }
    }
    (state.goi ??= {})[goiTime] = day;
  }
  luot.push(...luotCua(await gop.gui()));
  await baoHanMuc(db, now, gopSettings, options.baoApp ?? sendToApp).catch((e) => console.error('zalo han muc: báo lỗi', e));
  if (morningTest) {
    // Gửi thử một lần; tắt "Báo cáo sáng" thì không gửi. Chỉ người nhận tin thử (alertTrialUsers, anh Vũ 08/12/2026: "duy nhất t thôi"); chưa chọn thì không gửi ai.
    const trialUsers = Array.isArray(settings.alertTrialUsers) ? settings.alertTrialUsers : [];
    // Tin thử chỉ cho người nhận tin thử (chủ hệ thống anh chọn), không cần gói: tin thử không phải báo cáo hằng ngày.
    const bosses = contacts.filter((c) => c.chat_id && !!c.user_id && trialUsers.includes(c.user_id));
    for (const leader of leaders) {
      const numbers = bosses.length ? await (options.morningData ?? zaloMorningData)(leader, day).catch(() => null) : null;
      if (!numbers) continue;
      const report = buildMorningReport({ ...numbers, overdue: [], dueToday: [] });
      // Chưa chỉnh lịch thì chữ y như cũ: "Gửi thử báo cáo 8h (leader nhận lúc 8:00 mỗi sáng)".
      const mt = schedule.morning.time, when = schedule.morning.repeat.mode === 'daily' ? 'mỗi sáng' : 'theo lịch đã đặt';
      const thu = gomAnh({ db, now, settings: { ...gopSettings, on: false }, chuThich: '', photo, sendText: send });
      for (const boss of bosses) thu.them(boss, { report, text: `Gửi thử báo cáo ${timeLabel(mt)} (leader nhận lúc ${Number(mt.slice(0, 2))}:${mt.slice(3)} ${when})\n${morningText(report)}`, label: `báo cáo ${timeLabel(mt)}` });
      await thu.gui();
      break;
    }
    state.morningTest = MORNING_TEST;
  }
  if (overdue && !botGuiNgay(bots.viec, day)) state.overdue = day;
  else if (overdue) try {
    const tasks = (await db.prepare("SELECT * FROM zalo_tasks WHERE status NOT IN ('xong','huy') AND due_date<=? ORDER BY due_date,no LIMIT 500").bind(day).all<Task>()).results;
    for (const c of contacts) {
      if (!goi(c).overdue) continue;
      const own = phanBat(bots.viec, 'cua-minh') ? tasks.filter(t => t.assignee_id === c.id) : [];
      if (own.length) await guiMoc(c, '⚠️ Việc tới hạn hôm nay / quá hạn\n' + formatList(own), 'viec', 'viec:cua-minh');
      const late = !phanBat(bots.viec, 'cua-team') ? [] : tasks.filter(t => t.due_date! < day && (t.assigner_id === c.id || c.kind === 'leader' && contacts.some(s => s.id === t.assignee_id && s.leader_id === c.id)));
      if (late.length) await guiMoc(c, (c.kind === 'leader' ? 'Chậm tiến độ team\n' : '') + formatOverdue(late.map(t => ({ ...t, title: `${contacts.find(s => s.id === t.assignee_id)?.name ?? ''}: ${t.title}` }))), 'viec', 'viec:cua-team');
    }
    state.overdue = day;
  } catch (e) { console.error('zalo nhac viec failed', e instanceof Error ? e.message : e); baoHong('viec', []); }
  if (luotMoc) {
    // Hết lần làm lại mà vẫn không có số: mỗi người một tin ngắn, không để báo cáo mất lặng lẽ. Nhắc việc thì thôi, trang Giao việc vẫn có.
    if (luotMoc.cuoi && !im) {
      const ten = gio === schedule.boss.yesterdayTime && !schedule.boss.times.includes(gio) ? `trọn ngày ${ngayGon(addDays(day, -1))}` : timeLabel(gio), roi = new Set<string>();
      for (const [p, ai] of hong) if (p !== 'viec') for (const c of ai.values()) {
        const bot = ([p !== 'doi' ? 'tong' : c.dept === 'cskh' ? 'cskh' : 'sale', 'tong', 'sale', 'cskh', 'mkt', 'vandon'] as const).find((b) => bots[b].bat);
        if (!bot || roi.has(c.chat_id!)) continue;
        roi.add(c.chat_id!);
        await send(c, `Báo cáo ${ten} chưa gửi được vì lỗi khi lấy số. Số hiện tại xem ở trang Tổng quan.`, bot);
      }
    }
    await luotMoc.dong([...hong.keys()]);
  }
  if (idle && !(botGuiNgay(bots['canh-bao'], day) && phanBat(bots['canh-bao'], 'lau'))) state.idle = local.slice(0, 16);
  else if (idle) try {
    const saved = await db.prepare("SELECT value FROM app_settings WHERE key='zalo_idle_v1'").first<{ value: string }>();
    const marks = parse<Record<string, string>>(saved?.value, {});
    const shops = (await db.prepare('SELECT id FROM pos_shops WHERE enabled=1').all<{ id: string }>()).results;
    const assignments = new Map<string, string>();
    for (const shop of shops) {
      const rows = (await db.prepare('SELECT seller_id, MAX(seller_assigned_at) AS last, COUNT(*) AS n FROM raw_pos_orders WHERE pos_id=? AND seller_assigned_at>=? GROUP BY seller_id').bind(shop.id, vnDayStartUtc(day)).all<{ seller_id: string; last: string; n: number }>()).results;
      for (const r of rows) if (r.n && r.last > (assignments.get(r.seller_id) ?? '')) assignments.set(r.seller_id, r.last);
    }
    for (const leader of leaders.filter(c => c.dept === 'sale' && goi(c).idle)) {
      if (!leader.team_id) continue;
      const scope = await resolveHrUnit(new URLSearchParams({ hrTeam: leader.team_id }), 'sale');
      if (scope instanceof Response || scope.dropped || !scope.unit) continue;
      const members = new Set((await db.prepare(`SELECT DISTINCT user_id FROM pos_users WHERE 1=1${teamFilter('user_id', 'sale', true, scope.unit)}`).all<{ user_id: string }>()).results.map(r => r.user_id));
      for (const staff of contacts.filter(c => c.kind === 'staff' && c.leader_id === leader.id && c.team_id === leader.team_id)) {
        const ids = parse<string[]>(staff.pos_seller_ids, []).filter(id => members.has(id));
        const last = ids.map(id => assignments.get(id)).filter((v): v is string => !!v).sort().at(-1);
        if (!last) continue;
        const minutes = Math.floor((now - Date.parse(last.endsWith('Z') ? last : last + 'Z')) / 60000);
        if (minutes < settings.idleMinutes || marks[staff.id] === last) continue;
        if (await send(leader, formatIdleAlert(staff.name, minutes, new Date(Date.parse(last.endsWith('Z') ? last : last + 'Z') + 7 * 3600000).toISOString().slice(11, 16)), 'canh-bao')) marks[staff.id] = last;
      }
    }
    await writeZaloSetting(db, 'zalo_idle_v1', marks); state.idle = local.slice(0, 16);
  } catch (e) { console.error('zalo idle failed', e instanceof Error ? e.message : e); }
  // Lỗi ở nhắc lâu không có số, nhắc họp thì phút sau làm lại; số của team đã chụp ở lượt này vẫn phải lưu (cuối hàm).
  if (meeting) try {
    const invites = (await db.prepare(`SELECT m.*,i.contact_id FROM zalo_meetings m JOIN zalo_meeting_invites i ON i.meeting_id=m.id WHERE m.cancelled_at IS NULL AND m.start_at>? AND m.start_at<=? AND i.reminded_at IS NULL AND (i.answer IS NULL OR i.answer='co') ORDER BY m.start_at LIMIT 30`).bind(new Date(now).toISOString(), new Date(now + settings.remindBeforeMeetingMin * 60000).toISOString()).all<Meeting & { contact_id: string }>()).results;
    for (const m of invites) if (await (async () => {
      const c = contacts.find(x => x.id === m.contact_id);
      // Người bỏ tick "Nhắc họp": không gửi nhưng vẫn đánh dấu đã nhắc, để lượt sau không đọc lại mãi.
      if (c?.chat_id && (!goi(c).meeting || !botGuiNgay(bots.hop, day))) return true;
      return send(c, 'Nhắc họp\n' + formatMeetingMessage(m), 'hop', 'meeting', m.no);
    })()) await db.prepare('UPDATE zalo_meeting_invites SET reminded_at=? WHERE meeting_id=? AND contact_id=? AND reminded_at IS NULL').bind(new Date(now).toISOString(), m.id, m.contact_id).run();
  } catch (e) { console.error('zalo nhac hop failed', e instanceof Error ? e.message : e); }
  const chotThap = phanBat(bots['canh-bao'], 'chot-thap'), nguon = phanBat(bots['canh-bao'], 'nguon');
  if (lowRate && botGuiNgay(bots['canh-bao'], day) && (chotThap || nguon)) {
    try {
      const [saved, teamsRow, srcSaved] = await Promise.all([
        db.prepare('SELECT value FROM app_settings WHERE key=?').bind(LOW_RATE_KEY).first<{ value: string }>(),
        db.prepare('SELECT value FROM app_settings WHERE key=?').bind(WEB_TEAMS_KEY).first<{ value: string }>(),
        db.prepare('SELECT value FROM app_settings WHERE key=?').bind(SOURCE_ALERT_KEY).first<{ value: string }>(),
      ]);
      // Chạy thử (cài đặt alertTrial, mặc định bật, anh Vũ 08/12/2026): mọi tin cảnh báo chỉ gửi chủ hệ thống có tài khoản trong alertTrialUsers, đầu tin "[Thử]".
      // Chưa chọn người nhận thử: không gửi ai (anh Vũ 9h53 "thử chỉ cho t thấy thôi nha").
      const trial = settings.alertTrial !== false;
      const owners = trial ? await ownerContacts(db, contacts, Array.isArray(settings.alertTrialUsers) ? settings.alertTrialUsers : []) : [];
      const saleTeams = parseWebTeams(teamsRow?.value).filter((t) => t.dept === 'sale' && t.memberIds.length);
      // Người nhận cảnh báo khi tắt chạy thử: ai có "Cảnh báo" trong gói, theo các team Sale trong gói của họ.
      const targets = trial ? [] : contacts.flatMap((c) => (goi(c).alerts && c.chat_id ? goi(c).teams.filter((t) => t.dept === 'sale').map((t): Contact => ({ ...c, team_id: t.id, team_name: t.name, dept: t.dept })) : []));
      const watched = saleTeams.filter((t) => trial ? owners.length > 0 : targets.some((c) => c.team_id === t.id));
      const deliver = async (to: Contact[], text: string) => { for (const c of trial ? owners : to) await send(c, trial ? `[Thử] ${text}` : text, 'canh-bao'); };
      const window = currentSlot(schedule.slots.times, time);
      if (watched.length && chotThap) {
        let lr = parse<LowRateState>(saved?.value, {});
        const gone = await hiddenReportIds(db);
        const rows = (await todayRates(db, [...new Set(watched.flatMap((t) => t.memberIds))], day)).filter((r) => !gone.has(r.sellerId));
        for (const t of watched) {
          const picked = pickLowRate(rows.filter((r) => t.memberIds.includes(r.sellerId)), lr, day, window, t.id);
          lr = picked.state;
          if (!picked.low.length) continue;
          await deliver(targets.filter((x) => x.team_id === t.id), lowRateText(t.name, time, picked.low));
        }
        await writeZaloSetting(db, LOW_RATE_KEY, lr);
      }
      // Chốt theo nguồn MKT (plan 2026-12-07-chot-theo-nguon): một câu đọc đơn gốc hôm nay cho mọi POS, chỉ khi có người nhận.
      const { teams: mkt } = await mktTeams(db);
      const mktTargets = trial ? [] : mktLeaderContacts(contacts.filter((c) => goi(c).alerts), mkt);
      if (nguon && (watched.length || (!trial && mktTargets.length))) {
        const t0 = Date.now();
        const srcRows = await sourceRows(db, POS.map((p) => p.id), day, day, null, now);
        const names = await sellerNames(db, [...new Set(srcRows.map((r) => r.seller_id))]);
        console.log('zalo chot nguon', `${Date.now() - t0}ms`, srcRows.length);
        const analysis = analyzeSources(srcRows, mkt, names);
        let st = parse<SourceAlertState>(srcSaved?.value, {});
        for (const t of watched) {
          const picked = pickSourceAlerts(analysis, st, day, window, new Set(t.memberIds));
          st = picked.state;
          if (picked.sellers.length) await deliver(targets.filter((x) => x.team_id === t.id), sourceAlertText(t.name, time, picked.sellers));
        }
        const weak = pickSourceAlerts(analysis, st, day, window);
        st = weak.state;
        for (const w of weak.weak) {
          const to = mktTargets.filter((c) => c.mktTeam === w.team);
          if (trial ? owners.length : to.length) await deliver(to, weakSourceText(time, [w]));
        }
        await writeZaloSetting(db, SOURCE_ALERT_KEY, st);
      }
    } catch (e) { console.error('zalo low rate failed', e); }
  }
  if (prune) { try { await pruneMessages(db, now); await pruneMorningImages(db, now); } catch { console.error('zalo chat prune failed'); } state.prune = day; }
  await ghiDaGui(db, luot, now);
  await writeZaloSetting(db, 'zalo_tick_v1', state);
}

/** Thêm ảnh tự chọn của một gói vào lượt gửi (ảnh dài đã chia trang, mỗi trang lưu một lần dùng chung). Người chọn "ảnh + chữ" thì bản chữ đi kèm chú thích.
 *  the: cùng báo cáo dạng thẻ, người nhận trong app được thẻ thay ảnh (mỗi bộ phận một thẻ).
 *  ca: gói xem cả công ty (caCongTy của phạm vi gói): bot nào đã gửi thẻ theo giờ trong lượt thì người nhận trong app không nhận thêm thẻ tự chọn cùng bot. */
export function themGoi(gop: ReturnType<typeof gomAnh>, list: Contact[], report: GoiReport, kind: 'anh' | 'ca-hai', label: string, the: BaoCao[] = [], ca = false, khoa?: string) {
  const text = goiText(report);
  for (const [i, page] of goiPages(report).entries())
    // Bản chữ chỉ gắn ở trang đầu, để Zalo không nhận ảnh thì người nhận không đọc lặp.
    for (const c of list) gop.them(c, { report: page, text: i ? '' : text, label, kemChu: kind === 'ca-hai' && i === 0, ...(khoa ? { khoa: `${khoa}:${i}` } : {}), ...(the.length ? { the, ...(ca ? { caCongTy: true } : {}) } : {}),
      roi: kind === 'ca-hai' && i === 0 ? text : `${report.title}${page.page ? ` · ${page.page}` : ''}\n${report.sub}` });
}
/** Gửi ngay ảnh tự chọn (nút "Gửi thử"): 1 ảnh ghép mỗi người. 'chu': chỉ bản chữ. */
export async function sendGoiReport(db: D1Database, list: Contact[], report: GoiReport, kind: 'anh' | 'chu' | 'ca-hai', label: string, now: number,
  photo: ZaloPhotoSend, sendText: (c: Contact, text: string, bot?: BotId) => Promise<void>, the?: { ds: BaoCao[]; gui: TheSend }) {
  if (kind === 'chu') { for (const c of list) await sendText(c, goiText(report), botCua(report)); return; }
  const gop = gomAnh({ db, now, settings: await loadGop(db), chuThich: report.title, photo, tach: await chiNhanApp(db), bots: await loadBotCaiDat(db), the: the?.gui, sendText });
  themGoi(gop, list, report, kind, label, the?.ds);
  await ghiDaGui(db, luotCua(await gop.gui()), now);
}
