// Báo cáo tổng quan cho sếp qua Zalo (anh Vũ 14/11/2026, mẫu đã chốt: https://claude.ai/artifact/TyXGkhnrCa3f3NpneSPsMs).
// 2 ảnh: ảnh 1 tổng quan (3 số lớn Sale / CSKH / MKT kèm số đưa về, KPI ngày + tháng từng bộ phận, từng team Sale / CSKH,
// khối Marketing, bảng POS); ảnh 2 chi tiết & cảnh báo. Luôn giao diện sáng. Gửi 8h / 12h / 17h / 22h cho người nhận loại 'boss'.
// Phần này thuần (không đụng cloudflare:workers) để test được; số lấy ở lib/zalo/boss-data.ts.
import { CANCEL_RATE_RED as BOSS_CANCEL_RED, CLOSE_RATE_RED as BOSS_CLOSE_RED, RETURN_RATE_RED as BOSS_RETURN_RED } from '@/lib/shared/close-rate';
import { daysInMonthOf, kpiDay, type KpiDay } from '@/lib/kpi/kpi-day';
import type { SpNewRow } from '@/lib/zalo/new-theo-sp';
import { oldLine, type OldClosed } from '@/lib/zalo/don-cu';

// Ngưỡng đỏ dùng chung với web, chủ hệ thống đổi ở Cài đặt › Cảnh báo (lib/shared/close-rate.ts).
export { BOSS_CANCEL_RED, BOSS_CLOSE_RED, BOSS_RETURN_RED };
export const COACH_MIN_BASE = 20; // "cần kèm": chốt thấp nhất trong người có từ 20 số
export const OUTSIDE_TEAM = 'Ngoài team';

export type Money = { today: number; month: number; yesterday: number };
/** Dòng team Sale / CSKH. kpi: KPI tháng của team (cộng KPI người); null = chưa đặt. */
export type TeamRow = { name: string; net: number; orders: number; base: number; closed: number; monthNet: number; goal: number | null;
  /** Leader có người đứng chung với team này: dòng chỉ gồm phần của người đó. */ phanChung?: true };
export type PersonRow = { name: string; team: string; net: number; orders: number; base: number; closed: number;
  /** CSKH: đơn cũ chốt trong khung (lib/zalo/don-cu.ts, 15/12/2026); không cộng vào net. */ old?: OldClosed;
  /** Mã người bán (thẻ báo cáo trong app bấm vào mở chi tiết, 22/12/2026); số lưu cũ không có. */ id?: string;
  /** Đã nghỉ hoặc nằm trong danh sách "Không báo cáo" (lib/zalo/khong-bao-cao.ts): không nêu tên ở "Cần kèm", "Cần chú ý"; bảng theo người vẫn có dòng để
   *  cộng ra ô tổng (24/12/2026). */ an?: true };
/** Số của một người ở một POS (gói báo cáo từng người, 09/12/2026): cộng các ô theo POS / team / người của gói. teamId '' = Ngoài team.
 *  Cộng mọi ô của bộ phận = ô tổng bộ phận. Số lưu trước ngày này không có. */
export type GoiCell = { id: string; name: string; teamId: string; team: string; pos: string; net: number; orders: number; month: number; prev: number; base: number; closed: number };
export type MktTeamRow = { name: string; cost: number; newNet: number; leads: number; closed: number; leadsGoal: number | null; monthLeads: number;
  /** Cùng khoảng giờ hôm qua (báo cáo trọn ngày: trọn ngày trước). */ prevNewNet?: number; prevLeads?: number;
  /** DT New đã nhận (01/12/2026): đơn New ở Đã nhận / Đã thu tiền, số của trang Marketing (newReceivedNet). */ receivedNet?: number;
  /** Số new theo POS (04/12/2026), ký hiệu POS ngắn; số lưu cũ không có. */ leadsByPos?: LeadsByPos };
/** Số new theo POS: chỉ POS có số, nhiều trước. Mỗi POS đếm SĐT khác nhau riêng, nên cộng các POS có thể lớn hơn tổng. */
export type LeadsByPos = { code: string; n: number }[];
export const leadsSplit = (rows: LeadsByPos): LeadsByPos => rows.filter((r) => r.n > 0).sort((a, b) => b.n - a.n || a.code.localeCompare(b.code));
/** "OXY 60 · SVG 30 · HH2 10" (rỗng khi không có số). */
export const leadsSplitText = (rows: LeadsByPos | undefined) => (rows ?? []).map((r) => `${r.code} ${num(r.n)}`).join(' · ');
/** Số new theo POS chia nhiều dòng, mỗi dòng tối đa maxChars ký tự, để ảnh Zalo ghi đủ mọi POS, không cắt "…" (Đầu não 04/12/2026). */
export const leadsSplitLines = (rows: LeadsByPos | undefined, maxChars: number): string[] => {
  const out: string[] = [];
  for (const r of rows ?? []) {
    const part = `${r.code} ${num(r.n)}`, last = out.at(-1);
    if (last !== undefined && last.length + 3 + part.length <= maxChars) out[out.length - 1] = `${last} · ${part}`;
    else out.push(part);
  }
  return out;
};
/** Sale theo POS (mẫu rút gọn 17/11/2026): doanh thu, đơn, tỉ lệ chốt hôm nay và cùng khoảng giờ hôm qua. Cộng các dòng = ô SALE. */
export type SalePosRow = { name: string; net: number; prevNet: number; orders: number; base: number; closed: number; prevBase: number; prevClosed: number };
/** CSKH theo POS: doanh thu, đơn, doanh thu cùng khoảng giờ hôm qua. Cộng các dòng = ô CSKH. */
export type CskhPosRow = { name: string; net: number; prevNet: number; orders: number };
export type MktPersonRow = { name: string; team: string; cost: number; newNet: number; leads: number; /** Đơn New chốt (trang Marketing). */ closed?: number; /** Mã marketer (gói báo cáo, 09/12/2026). */ id?: string; /** Như PersonRow.an. */ an?: true };
export type PosRow = { name: string; net: number; orders: number; yesterday: number };
export type DeptKpi = { goal: number | null; monthNet: number; todayNet: number };

export type BossData = {
  /** Ngày của số (VN). Báo cáo sáng: hôm qua (trọn ngày). */ day: string;
  /** "17h" … hoặc null = trọn ngày (báo cáo sáng). */ until: string | null;
  /** Nhãn gửi: "17h thứ Bảy 14/11" / "sáng thứ Bảy 14/11". */ title: string;
  /** Khoảng số: "số từ 0h tới 17h" / "số trọn ngày 13/11". */ range: string;
  company: { net: number; orders: number; yesterday: number };
  sale: { kpi: DeptKpi; base: number; closed: number; prevBase: number; prevClosed: number; packed: number; returned: number; cancelled: number; teams: TeamRow[]; people: PersonRow[]; prevNet?: number; byPos?: SalePosRow[]; cells?: GoiCell[]; goals?: Record<string, number>; /** KPI đặt cho cả team, chỉ có khi Leader xem team mình. */ teamGoal?: number | null };
  cskh: { kpi: DeptKpi; orders: number; prevOrders: number; base: number; closed: number; prevBase: number; prevClosed: number; teams: TeamRow[]; people: PersonRow[]; prevNet?: number; byPos?: CskhPosRow[]; cells?: GoiCell[]; goals?: Record<string, number>; /** KPI đặt cho cả team, chỉ có khi Leader xem team mình. */ teamGoal?: number | null;
    /** Đơn tạo trước ngày báo cáo, chốt trong khung giờ báo cáo (dòng "Chốt đơn cũ", 15/12/2026). Thiếu = 0 đơn hoặc số lưu cũ. */ old?: OldClosed };
  mkt: { kpi: DeptKpi; leads: number; monthLeads: number; leadsGoal: number | null; cost: number; /** Số new theo POS (04/12/2026). */ leadsByPos?: LeadsByPos; prevNewNet?: number; prevLeads?: number; /** Lúc chi phí QC của ngày được nhập lần cuối (ISO), null = chưa có. */ costAt?: string | null; teams: MktTeamRow[]; people: MktPersonRow[];
    /** TL chốt theo sản phẩm (việc 10, 09/12/2026): số new chia theo sản phẩm marketer chạy, đơn chốt theo món; số lưu cũ không có thì ảnh bỏ bảng. */ bySp?: SpNewRow[] };
  pos: PosRow[];
  ship: { packed: number; closed: number; vtp: number; spx: number; others?: { name: string; orders: number }[];
    /** Doanh số chuyển đi trong khoảng giờ báo cáo (ảnh Vận đơn, 27/11/2026); số lưu cũ không có. */ net?: number; /** Doanh số theo hãng. */ nets?: { name: string; net: number }[];
    /** Từ ngày 1 tới mốc báo cáo, theo hãng (01/12/2026); số lưu cũ không có thì ảnh bỏ bảng. */ month?: ShipMonthRow[];
    /** Từ ngày 1 tới mốc báo cáo, theo dự án × Sale / CSKH (06/12/2026); số lưu cũ không có thì ảnh vẽ kiểu cũ. */ byPos?: ShipByPos };
  overdueTasks: number;
  /** Đang vẽ trong ảnh ghép: chân ảnh bỏ chữ "Ảnh n/5" (lib/zalo/gop.ts). Không lưu. */ gop?: boolean;
  /** Người hỏi "Số bây giờ" là Leader đã gán team (lib/zalo/bot-may-chu.ts): Sale, CSKH, MKT chỉ là số của team đó. Chi phí QC, KPI theo POS, việc quá hạn vẫn là của
   *  cả công ty nên không đem so với số của team. Báo cáo gửi theo giờ không có cờ này. Không lưu. */ chiTeam?: true;
};

/** Đơn xuất đi theo dự án (POS), chia theo bộ phận của người lên đơn. other = người lên đơn không thuộc Sale / CSKH. */
export type ShipPosRow = { name: string; sale: number; cskh: number; other: number; total: number; net: number };
/** "Khác gồm": từng nhóm ghi số đơn và tối đa 3 người nhiều đơn nhất (anh Vũ 06/12/2026: "nếu có khác phải ghi rõ ràng"). */
export type ShipOtherGroup = { label: string; orders: number; people: { name: string; orders: number }[] };
export type ShipByPos = { rows: ShipPosRow[]; total: ShipPosRow; other: ShipOtherGroup[] };
/** Ảnh Vận đơn chỉ gửi trong lượt 17h (ý sếp 05/12/2026: "hằng ngày báo cáo vận đơn này gửi 1 lần là 17h thôi"). */
export const SHIP_PAGE_UNTIL = '17h';
/** Các trang của một lượt ảnh sếp theo giờ: lượt 17h đủ 5 trang, các mốc khác 4 trang (không có Vận đơn). */
export const bossPagesAt = (until: string | null) => BOSS_PAGES.filter((p) => p.page !== 'vandon' || until === SHIP_PAGE_UNTIL);
export type ShipMonthRow = { name: string; orders: number; delivered: number; returned: number; cancelled: number };
/** Tên hãng hiện trên ảnh: VTP / SPX đọc đầy đủ, hãng khác giữ nhãn gọn. */
export const carrierLabel = (carrier: string) => (carrier === 'VTP' ? 'Viettel Post' : carrier === 'SPX' ? 'Shopee Express' : carrier);
/** Ghép bảng "TỪ NGÀY 1 THEO HÃNG" từ các dòng vanDonCarriers: chỉ hãng có đơn, giữ thứ tự hãng. */
export const shipMonthRows = (rows: readonly { carrier: string; orders: number; delivered: number; returned: number; cancelled: number }[]): ShipMonthRow[] =>
  rows.filter((r) => r.orders > 0).map((r) => ({ name: carrierLabel(r.carrier), orders: r.orders, delivered: r.delivered, returned: r.returned, cancelled: r.cancelled }));

export const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);
export const rateText = (v: number | null, digits = 1) => (v == null ? '–' : `${v.toFixed(digits).replace('.', ',')}%`);
const nf = new Intl.NumberFormat('vi-VN');
export const num = (n: number) => nf.format(Math.round(n));
/** 412 tr · 1,24 tỷ · 650k (gọn, đúng kiểu web). */
export function money(n: number) {
  const a = Math.abs(n), s = n < 0 ? '−' : '';
  if (a >= 1e9) return `${s}${(a / 1e9).toFixed(2).replace('.', ',').replace(/,?0+$/, '')} tỷ`;
  if (a >= 1e6) return `${s}${Math.round(a / 1e6)} tr`;
  if (a >= 1e3) return `${s}${Math.round(a / 1e3)}k`;
  return `${s}${Math.round(a)}`;
}
/** Thiếu / dư có dấu: "+18 tr", "−58 tr", số: "+420", "−116". */
export const signed = (n: number, fmt: (n: number) => string = money) => (n >= 0 ? `+${fmt(n)}` : `−${fmt(Math.abs(n))}`);

/** KPI ghi bằng tiền, không ghi % (anh Vũ 15/11/2026: "kpi ghi theo số còn dư hoặc thiếu trong ngày, ví dụ ngày 10tr, từ 0h đến 8h đc 1tr thì ghi
 *  thiếu 9tr, còn nếu hôm qua hoặc các ngày trước đang nợ hoặc dư thì ghi thêm 1 số bên cạnh là - hoặc + bao tiền").
 *  today = đạt trong ngày − KPI ngày (âm = thiếu). month = "từ đầu tháng" (anh Vũ 15/11: "đầu tháng đến giờ") = đạt từ ngày 1 tới giờ − KPI ngày × số ngày
 *  tính cả ngày của số (âm = đang nợ). before = phần của các ngày trước (month − today).
 *  day: ngày của số; monthNet: đạt từ đầu tháng gồm cả ngày đó; dayNet: đạt trong ngày đó. */
export type KpiGap = { daily: number; today: number; before: number; month: number };
export function kpiGap(goal: number | null | undefined, day: string, monthNet: number, dayNet: number): KpiGap | null {
  if (!goal || !(goal > 0)) return null;
  const daily = goal / daysInMonthOf(day.slice(0, 7)), n = Number(day.slice(8, 10)) - 1;
  return { daily, today: dayNet - daily, before: monthNet - dayNet - daily * n, month: monthNet - daily * (n + 1) };
}
/** "−9 tr" (thiếu) / "+2 tr" (dư) / "0" — anh Vũ 15/11/2026: "đừng thiếu với dư, cho + với − cho đồng bộ". */
export const gapWord = (v: number, fmt: (n: number) => string = money) => (fmt(Math.abs(v)) === '0' ? '0' : signed(v, fmt));

/** KPI ngày cho báo cáo: goal tháng, đã đạt từ đầu tháng (gồm hôm nay), đạt hôm nay. day: ngày của số. */
export function deptKpi(k: DeptKpi, day: string | BossData): KpiDay | null {
  return bossPace(k.goal, day, k.monthNet, k.todayNet);
}

/** Tiến độ KPI tháng cho báo cáo sếp: phải đạt = KPI ngày × số ngày tính cả ngày của số (anh Vũ 07/12/2026, như web).
 *  Báo cáo ca: ngày của số là hôm nay; báo cáo 8h (until = null): ngày của số là hôm qua, số trọn ngày. */
export function bossPace(goal: number | null | undefined, d: string | Pick<BossData, 'day' | 'until'>, achieved: number, achievedToday: number): KpiDay | null {
  if (!goal) return null;
  return kpiDay({ goal, today: typeof d === 'string' ? d : d.day, achieved, achievedToday });
}

/** Tỉ lệ chốt = đơn lên trong kỳ đã chốt ÷ đơn lên trong kỳ (cách tính mặc định của web). */
export const closeRate = (r: { base: number; closed: number }) => pct(Math.min(r.base, r.closed), r.base);

/** Người không thuộc team nào của bộ phận gom vào 1 hàng "Ngoài team" (anh Vũ 14/11/2026). Hàng rỗng thì bỏ. */
export function withOutside<T extends { name: string }>(teams: T[], outside: T | null): T[] {
  return outside ? [...teams, { ...outside, name: OUTSIDE_TEAM }] : teams;
}

/** "Cần kèm" MKT (Đầu não kiểm 17–18/11/2026, thay ROAS): marketer chốt thấp nhất, từ 20 số new trở lên, dưới ngưỡng đỏ. TL chốt = đơn New chốt ÷ số new. */
export function coachMkt(people: MktPersonRow[]) {
  return people.filter((p) => p.leads >= COACH_MIN_BASE && !p.an).map((p) => ({ ...p, rate: closeRate({ base: p.leads, closed: p.closed ?? 0 }) ?? 0 }))
    .filter((p) => p.rate < BOSS_CLOSE_RED).sort((a, b) => a.rate - b.rate || b.leads - a.leads);
}
/** "Cần kèm": người chốt thấp nhất, có từ 20 số trở lên, chỉ khi dưới ngưỡng đỏ. Cùng tỉ lệ (hay gặp nhất là cùng 0%) thì ai được chia nhiều số hơn đứng trước. */
export function coach(people: PersonRow[]) {
  return people.filter((p) => p.base >= COACH_MIN_BASE && !p.an).map((p) => ({ ...p, rate: closeRate(p) ?? 0 }))
    .filter((p) => p.rate < BOSS_CLOSE_RED).sort((a, b) => a.rate - b.rate || b.base - a.base);
}

/** Dòng "Cần chú ý" ở ảnh 2 (tối đa 8), theo thứ tự nặng trước. Mẫu rút gọn 17/11/2026: cảnh báo tỉ lệ chốt theo POS (không theo team),
 *  bỏ dòng thiếu KPI tháng / KPI số vì tin gửi sếp không còn KPI. */
export const warnings = (d: BossData): string[] => warningList(d).map((x) => x.t);
/** Doanh thu POS giảm từ ngần này phần trăm so kỳ trước (kỳ trước từ 5 triệu) thì cảnh báo. */
export const POS_DROP_RED = 20;
/** Phần trăm doanh thu POS đã giảm khi tới mức cảnh báo, null = chưa tới. Dòng "Cần chú ý" và mức xấu của thẻ kiểu B dùng chung một luật. */
export const posGiam = (p: Pick<PosRow, 'net' | 'yesterday'>) => { const ch = pct(p.net - p.yesterday, p.yesterday); return ch != null && ch <= -POS_DROP_RED && p.yesterday >= 5e6 ? -ch : null; };
/** Team marketing có chi phí mà chưa ra doanh thu New. Dòng "Cần chú ý" và mức xấu của bảng team dùng chung. Người chỉ xem một team thì không xét: chi phí là của cả công
 *  ty, DT New chỉ là phần team đó bán, bằng 0 không có nghĩa là chi phí không ra đơn. */
export const chiKhongRa = (d: Pick<BossData, 'chiTeam'>, t: Pick<MktTeamRow, 'cost' | 'newNet'>) => !d.chiTeam && t.cost > 0 && t.newNet === 0;
/** Như warnings, kèm chỗ cần mở khi bấm vào dòng (thẻ báo cáo trong app, 22/12/2026). */
export type WarningAt = { trang: 'sale' | 'mkt' | 'tong' | 'viec'; pos?: string; id?: string; don?: 'returned' | 'cancelled' };
/** t: câu đủ (ảnh, app cũ). ten, so, nhom: cùng nội dung tách sẵn cho thẻ kiểu B (23/12/2026): tên việc bên trái, số bên phải, nhom = team.
 *  Dòng của một POS có pos = tên đủ nằm trong ten, để thẻ đổi sang tên ngắn. */
export type WarningRow = { t: string; ten: string; so: string; nhom?: string } & WarningAt;
export function warningList(d: BossData): WarningRow[] {
  const out: WarningRow[] = [];
  for (const p of d.sale.byPos ?? []) {
    const r = closeRate(p);
    if (r != null && p.base >= COACH_MIN_BASE && r < BOSS_CLOSE_RED) out.push({ t: `Sale ${p.name}: tỉ lệ chốt ${rateText(r)} (dưới ${BOSS_CLOSE_RED}%)`, ten: `Sale · ${p.name}`, so: `chốt ${rateText(r)}`, trang: 'sale', pos: p.name });
  }
  for (const p of coach(d.sale.people).slice(0, 3)) out.push({ t: `Sale ${p.name} (${p.team}): chốt ${rateText(p.rate, 0)} trên ${num(p.base)} số`, ten: p.name, ...(p.team ? { nhom: p.team } : {}), so: `chốt ${rateText(p.rate, 0)} / ${num(p.base)} số`, trang: 'sale', id: p.id });
  const ret = pct(d.sale.returned, d.sale.packed), can = pct(d.sale.cancelled, d.sale.packed);
  if (ret != null && ret >= BOSS_RETURN_RED) out.push({ t: `Sale: tỉ lệ hoàn ${rateText(ret)} trên đơn đi (từ ${BOSS_RETURN_RED}% là đỏ)`, ten: 'Sale · tỉ lệ hoàn', so: rateText(ret), trang: 'sale', don: 'returned' });
  if (can != null && can >= BOSS_CANCEL_RED) out.push({ t: `Sale: tỉ lệ hủy ${rateText(can)} trên đơn đi (từ ${BOSS_CANCEL_RED}% là đỏ)`, ten: 'Sale · tỉ lệ hủy', so: rateText(can), trang: 'sale', don: 'cancelled' });
  for (const t of d.mkt.teams) if (chiKhongRa(d, t)) out.push({ t: `${t.name}: chi ${money(t.cost)} mà chưa ra doanh thu New`, ten: t.name, so: `chi ${money(t.cost)}, chưa ra DT New`, trang: 'mkt' });
  for (const p of d.pos) {
    const g = posGiam(p);
    if (g != null) out.push({ t: `${p.name}: doanh thu giảm ${Math.round(g)}% so ${d.until ? 'cùng giờ hôm qua' : `ngày ${prevDay(d.day)}`}`, ten: `${p.name} · doanh thu`, so: `▼ ${Math.round(g)}%`, trang: 'tong', pos: p.name });
  }
  if (d.overdueTasks) out.push({ t: `${num(d.overdueTasks)} việc quá hạn (Giao việc${d.chiTeam ? ', cả công ty' : ''})`, ten: d.chiTeam ? 'Giao việc · cả công ty' : 'Giao việc', so: `${num(d.overdueTasks)} việc quá hạn`, trang: 'viec' });
  // Quá 8 dòng thì bỏ bớt dòng theo người trước (thẻ Sale đã có mục "Cần kèm"), để dòng POS giảm doanh thu, hoàn, hủy không bị đẩy ra (24/12/2026).
  for (let i = out.length - 1; i >= 0 && out.length > 8; i--) if (out[i].id) out.splice(i, 1);
  return out.slice(0, 8);
}

/** "So hôm qua" (mẫu rút gọn 17/11/2026): hôm nay trừ cùng khoảng giờ hôm qua; hôm qua bằng 0 thì null (ghi "–"). */
export const vsPrev = (now: number, prev: number | null | undefined) => (prev ? now - prev : null);
/** Tỉ lệ chốt hôm nay trừ cùng giờ hôm qua, đơn vị điểm %: "− 2,1%". Thiếu một bên thì null. */
export const rateVsPrev = (r: { base: number; closed: number; prevBase: number; prevClosed: number }) => {
  const a = closeRate(r), b = closeRate({ base: r.prevBase, closed: r.prevClosed });
  return a == null || b == null ? null : a - b;
};
/** "+18 tr" / "−6 tr" / "–" (hôm qua 0) / "0". */
export const vsText = (v: number | null, fmt: (n: number) => string = money) => (v == null ? '–' : gapWord(v, fmt));
export const rateVsText = (v: number | null) => (v == null ? '–' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1).replace('.', ',')}%`);
/** Chữ "so hôm qua" / "so 15/11" (báo cáo trọn ngày so trọn ngày trước). */
export const prevWordOf = (d: Pick<BossData, 'day' | 'until'>) => (d.until ? 'hôm qua' : prevDay(d.day));

/** Chữ trong chú thích đơn cũ: báo cáo trong ngày là "hôm nay", tổng kết trọn ngày là "hôm qua". */
export const oldDayOf = (d: Pick<BossData, 'until'>) => (d.until ? 'hôm nay' : 'hôm qua');
/** Tin chữ kèm ảnh (cũng là bản gửi khi Zalo không tải được ảnh). Mẫu rút gọn 17/11/2026: không còn KPI, so cùng khoảng giờ hôm qua. */
export function bossText(d: BossData) {
  const w = `so ${prevWordOf(d)}`;
  const saleRate = closeRate(d.sale);
  return [
    `📊 MEGATECH · Báo cáo tổng quan ${d.title}`,
    d.range,
    `Sale: ${money(d.sale.kpi.todayNet)} (${vsText(vsPrev(d.sale.kpi.todayNet, d.sale.prevNet))} ${w}) · TL chốt ${rateText(saleRate)} (${rateVsText(rateVsPrev(d.sale))})`,
    `CSKH: ${money(d.cskh.kpi.todayNet)} (${vsText(vsPrev(d.cskh.kpi.todayNet, d.cskh.prevNet))} ${w})`,
    ...[oldLine(d.cskh.old, money, oldDayOf(d))].filter((x): x is string => !!x).map((x) => `   ${x}`),
    `MKT (DT New): ${money(d.mkt.kpi.todayNet)} (${vsText(vsPrev(d.mkt.kpi.todayNet, d.mkt.prevNewNet))} ${w}) · Số new ${num(d.mkt.leads)} (${vsText(vsPrev(d.mkt.leads, d.mkt.prevLeads), num)})`,
    ...warnings(d).slice(0, 4).map((x) => `⚠️ ${x}`),
  ].join('\n').slice(0, 2000);
}

/** Ảnh báo cáo sếp. Kiểu cũ (14/11/2026): part 1 tổng quan, part 2 chi tiết & cảnh báo.
 *  Kiểu 5 ảnh (anh Vũ 27/11/2026: "gửi 4 ảnh, 1 ảnh sale, 1 ảnh cskh, 1 ảnh mkt, 1 ảnh tổng quan, nếu được thêm vận đơn nữa"): có page. */
export type BossPage = 'tong' | 'sale' | 'cskh' | 'mkt' | 'vandon';
export type BossImage = { kind: 'bossReport'; part: 1 | 2; page?: BossPage; data: BossData };
export const BOSS_PAGES: { page: BossPage; label: string }[] = [
  { page: 'tong', label: 'Tổng quan' }, { page: 'sale', label: 'Sale' }, { page: 'cskh', label: 'CSKH' }, { page: 'mkt', label: 'Marketing' }, { page: 'vandon', label: 'Vận đơn' },
];
export const isBossPage = (v: unknown): v is BossPage => BOSS_PAGES.some((p) => p.page === v);
/** Bật gửi 5 ảnh cho mọi người nhận báo cáo sếp: app_settings key này = '1'. Chưa bật: lịch vẫn gửi 2 ảnh kiểu cũ;
 *  lệnh gửi ngay có "five": true thì gửi thử 5 ảnh (Đầu não 27/11/2026: gửi thử cho anh Vũ trước, chưa bật cho sếp). */
export const BOSS_FIVE_KEY = 'zalo_boss_5_anh_v1';
/** Danh sách ảnh một lượt báo cáo sếp, theo thứ tự gửi: ảnh, chữ kèm, nhãn (hàng chờ gửi lại). */
/** Ảnh trọn ngày hôm qua gửi sếp lúc 9h30 (anh Vũ 04/12/2026): chỉ Sale và MKT. */
export const BOSS_YESTERDAY_PAGES: BossPage[] = ['sale', 'mkt'];
/** pages: chỉ gửi các trang này (luôn kiểu từng trang, không theo khoá 5 ảnh). allPages: gửi thử, đủ 5 trang ở mọi mốc. */
export function bossImages(data: BossData, five: boolean, pages?: BossPage[], allPages = false): { img: BossImage; text: string; label: string }[] {
  if (pages) {
    const list = BOSS_PAGES.filter((p) => pages.includes(p.page));
    return list.map(({ page, label }, i) => ({
      img: { kind: 'bossReport', part: 1, page, data },
      text: `${i + 1}/${list.length} · ${label} · ${data.title} · ${data.range}`.slice(0, 2000),
      label: `${label.toLowerCase()} ${data.title}`,
    }));
  }
  if (!five) return [
    { img: { kind: 'bossReport', part: 1, data }, text: bossText(data), label: `tổng quan ${data.title}` },
    { img: { kind: 'bossReport', part: 2, data }, text: `Chi tiết & cảnh báo · ${data.title}`, label: `chi tiết ${data.title}` },
  ];
  const list = allPages ? BOSS_PAGES : bossPagesAt(data.until);
  return list.map(({ page, label }, i) => ({
    img: { kind: 'bossReport', part: 1, page, data },
    text: (i === 0 ? bossText(data) : `${i + 1}/${list.length} · ${label} · ${data.title}`).slice(0, 2000),
    label: `${label.toLowerCase()} ${data.title}`,
  }));
}

/** "12/11" của ngày trước ngày d (dùng ở ảnh 8h thay chữ "hôm qua"). */
export function prevDay(day: string) {
  const t = new Date(`${day}T00:00:00Z`); t.setUTCDate(t.getUTCDate() - 1);
  const x = t.toISOString();
  return `${x.slice(8, 10)}/${x.slice(5, 7)}`;
}
