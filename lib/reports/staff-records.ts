// Khối "Tốt nhất từ trước tới nay" của Hồ sơ nhân sự (anh Vũ 30/11/2026, duyệt plan 01/12/2026 "ok plan hồ sơ").
// Tổng từ trước tới nay, ngày nhiều đơn chốt nhất, doanh thu chốt cao nhất và tỷ lệ chốt cao nhất theo ngày, tuần, tháng, năm:
// đọc một lần bảng tính sẵn theo ngày (stats_daily; MKT đọc stats_daily_mkt) rồi gộp ngày thành tuần, tháng, năm ở đây.
// Đơn lớn nhất: một lần đọc bảng đơn theo chỉ mục phủ sẵn có (pos_id, first_closed_at, status_code, seller_id, tiền), lấy 1 dòng.
// Tỷ lệ chốt cùng cách hồ sơ đang dùng: đơn lên trong kỳ đã chốt ÷ đơn lên trong kỳ.
import { POS } from '@/lib/shared/report-model';
import { addDays, vnRangeUtc } from '@/lib/shared/report-time';
import { weekStart } from '@/lib/shared/periods';

/** Số đơn lên tối thiểu để một kỳ được xét tỷ lệ chốt cao nhất (plan: ngày 10, tuần 20, tháng 30, năm 300). Đổi mốc ở đây. */
export const RECORD_MIN = { day: 10, week: 20, month: 30, year: 300 } as const;
export type RecordUnit = keyof typeof RECORD_MIN;
export const RECORD_UNITS: RecordUnit[] = ['day', 'week', 'month', 'year'];

/** Một ngày của một người (cộng các POS đang tính). cc = đơn lên trong ngày đã chốt. */
export type DayStat = { day: string; net: number; closed: number; orders: number; cc: number };
export type PeriodRecord = {
  unit: RecordUnit; start: string; end: string;
  /** Doanh thu chốt, đơn chốt (theo ngày chốt). */ net: number; closed: number;
  /** Đơn lên, đơn lên đã chốt (theo ngày tạo) để tính tỷ lệ chốt. */ orders: number; createdClosed: number; rate: number | null;
};
export type BiggestOrder = { id: string; orderId: string; posName: string; net: number; closedAt: string; day: string; status: number };
export type StaffRecords = {
  total: { net: number; closed: number; orders: number; createdClosed: number; rate: number | null } | null;
  /** Ngày nhiều đơn chốt nhất. */ topClosedDay: PeriodRecord | null;
  /** Doanh thu chốt cao nhất theo từng loại kỳ. */ net: Record<RecordUnit, PeriodRecord | null>;
  /** Tỷ lệ chốt cao nhất theo từng loại kỳ; null = bộ phận không có khối này (chỉ Sale có). */ rate: Record<RecordUnit, PeriodRecord | null> | null;
  biggest: BiggestOrder | null;
  min: typeof RECORD_MIN;
};

const rateOf = (orders: number, cc: number) => (orders ? Math.min(orders, cc) / orders * 100 : null);

/** Ngày đầu kỳ chứa ngày d: ngày, thứ Hai của tuần, mùng 1 của tháng, 1/1 của năm. */
export function periodStart(d: string, unit: RecordUnit) {
  return unit === 'day' ? d : unit === 'week' ? weekStart(d) : unit === 'month' ? `${d.slice(0, 7)}-01` : `${d.slice(0, 4)}-01-01`;
}
/** Ngày cuối kỳ bắt đầu từ start, không quá hôm nay. */
export function periodEnd(start: string, unit: RecordUnit, today: string) {
  const end = unit === 'day' ? start : unit === 'week' ? addDays(start, 6)
    : unit === 'month' ? new Date(Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)), 0)).toISOString().slice(0, 10)
    : `${start.slice(0, 4)}-12-31`;
  return end > today ? today : end;
}

/** Gộp các ngày thành kỳ (tăng dần theo thời gian). */
export function bucketDays(days: DayStat[], unit: RecordUnit, today: string): PeriodRecord[] {
  const map = new Map<string, PeriodRecord>();
  for (const d of days) {
    const start = periodStart(d.day, unit);
    const b = map.get(start) ?? map.set(start, { unit, start, end: periodEnd(start, unit, today), net: 0, closed: 0, orders: 0, createdClosed: 0, rate: null }).get(start)!;
    b.net += d.net; b.closed += d.closed; b.orders += d.orders; b.createdClosed += d.cc;
  }
  return [...map.values()].sort((a, b) => a.start.localeCompare(b.start)).map((b) => ({ ...b, createdClosed: Math.min(b.orders, b.createdClosed), rate: rateOf(b.orders, b.createdClosed) }));
}

/** Kỳ có giá trị lớn nhất; bằng nhau thì giữ kỳ sớm hơn. Không kỳ nào dương thì null. */
const top = (list: PeriodRecord[], val: (r: PeriodRecord) => number | null) =>
  list.reduce<PeriodRecord | null>((a, r) => { const v = val(r); return v !== null && v > 0 && (!a || v > (val(a) ?? 0)) ? r : a; }, null);

/** Các kỷ lục từ số theo ngày. withRate: chỉ Sale có tỷ lệ chốt cao nhất; kỳ dưới RECORD_MIN đơn lên không được xét. */
export function recordsOf(days: DayStat[], withRate: boolean, today: string): Omit<StaffRecords, 'biggest'> {
  const by = Object.fromEntries(RECORD_UNITS.map((u) => [u, bucketDays(days, u, today)])) as Record<RecordUnit, PeriodRecord[]>;
  const sum = days.reduce((a, d) => ({ net: a.net + d.net, closed: a.closed + d.closed, orders: a.orders + d.orders, cc: a.cc + d.cc }), { net: 0, closed: 0, orders: 0, cc: 0 });
  const has = sum.net > 0 || sum.closed > 0 || sum.orders > 0;
  return {
    total: has ? { net: sum.net, closed: sum.closed, orders: sum.orders, createdClosed: Math.min(sum.orders, sum.cc), rate: withRate ? rateOf(sum.orders, sum.cc) : null } : null,
    topClosedDay: top(by.day, (r) => r.closed),
    net: Object.fromEntries(RECORD_UNITS.map((u) => [u, top(by[u], (r) => r.net)])) as Record<RecordUnit, PeriodRecord | null>,
    rate: withRate ? Object.fromEntries(RECORD_UNITS.map((u) => [u, top(by[u].filter((r) => r.orders >= RECORD_MIN[u]), (r) => r.rate)])) as Record<RecordUnit, PeriodRecord | null> : null,
    min: RECORD_MIN,
  };
}

const vnDay = (iso: string) => new Date(Date.parse(iso.endsWith('Z') || iso.includes('+') ? iso : `${iso}Z`) + 7 * 3600000).toISOString().slice(0, 10);
const CREATED_CLOSED = 'confirmed_orders+shipping_orders+delivered_orders+returned_orders';
const NET = 'COALESCE(o.net_total,COALESCE(o.current_total,0)-COALESCE(o.total_discount,0))';

/** Câu con tìm rowid đơn lớn nhất của một người bán: chỉ đọc chỉ mục phủ (mọi cột dùng đều nằm trong chỉ mục), 1 dòng. Tham số: POS…, mốc UTC, người bán. */
export const biggestRowidSql = (ph: string) => `SELECT o.rowid FROM raw_pos_orders o INDEXED BY idx_raw_orders_pos_closed_status_money
  WHERE o.pos_id IN (${ph}) AND o.first_closed_at>=? AND o.status_code NOT IN (0,6,7) AND o.seller_id=? ORDER BY ${NET} DESC, o.first_closed_at LIMIT 1`;

/**
 * Đọc số cho khối kỷ lục của một người.
 * - Số theo ngày: stats_daily (chỉ mục pos_id, day) từ ngày có đơn đầu tiên; MKT: stats_daily_mkt (chỉ mục pos_id, day).
 * - Đơn lớn nhất (không cho MKT): chỉ mục phủ idx_raw_orders_pos_closed_status_money, lọc đơn đã chốt trở đi, không Mới / Hủy / Xóa
 *   (status_code NOT IN 0,6,7, như "Đơn chốt"), từ ngày có đơn đầu tiên; chỉ lấy rowid của 1 dòng rồi đọc mã đơn theo rowid.
 */
export async function staffRecords(db: D1Database, id: string, dept: 'sale' | 'cskh' | 'mkt' | null, posIds: string[], firstDay: string | null, today: string): Promise<StaffRecords> {
  const ph = posIds.map(() => '?').join(',');
  const mkt = dept === 'mkt';
  if (!mkt && !firstDay) return { ...recordsOf([], dept === 'sale', today), biggest: null };
  const from = firstDay ?? '2000-01-01';
  const [daysRes, big] = await Promise.all([
    mkt
      ? db.prepare(`SELECT day, SUM(net) AS net, SUM(orders) AS closed, SUM(orders) AS orders, SUM(orders) AS cc FROM stats_daily_mkt WHERE pos_id IN (${ph}) AND marketer_id=? GROUP BY day`)
        .bind(...posIds, id).all<DayStat>()
      : db.prepare(`SELECT day, SUM(closed_net) AS net, SUM(closed_orders) AS closed, SUM(orders) AS orders, SUM(${CREATED_CLOSED}) AS cc
          FROM stats_daily WHERE pos_id IN (${ph}) AND day>=? AND seller_id=? GROUP BY day`).bind(...posIds, from, id).all<DayStat>(),
    mkt ? Promise.resolve(null)
      : db.prepare(`SELECT id, source_order_id, pos_id, first_closed_at, status_code, COALESCE(net_total,COALESCE(current_total,0)-COALESCE(total_discount,0)) AS net
          FROM raw_pos_orders WHERE rowid=(${biggestRowidSql(ph)})`)
        .bind(...posIds, vnRangeUtc(from, from).startUtc, id)
        .first<{ id: string; source_order_id: string; pos_id: string; first_closed_at: string; status_code: number; net: number }>().catch(() => null),
  ]);
  const days = daysRes.results.map((d) => ({ day: String(d.day), net: Number(d.net) || 0, closed: Number(d.closed) || 0, orders: Number(d.orders) || 0, cc: Number(d.cc) || 0 }));
  return {
    ...recordsOf(days, dept === 'sale', today),
    biggest: big && Number(big.net) > 0 ? {
      id: String(big.id), orderId: String(big.source_order_id), posName: POS.find((p) => p.id === big.pos_id)?.name ?? big.pos_id,
      net: Number(big.net), closedAt: big.first_closed_at, day: vnDay(big.first_closed_at), status: Number(big.status_code),
    } : null,
  };
}

/**
 * Ô "Tháng gần nhất" và thẻ "Cần xem" của Hồ sơ (giao diện mới, chỉnh 01/12/2026):
 * - 'net': CSKH, MKT không có tỷ lệ chốt (luật 31/10): hiện DT chốt (MKT: doanh số MKT) và số đơn, không tô đỏ theo mốc 40%.
 * - 'empty': tháng chưa có đơn lên nào: hiện "chưa có đơn trong tháng", không báo vượt mốc, không 0,0% đỏ.
 * - 'rate': còn lại (Sale; người chưa rõ bộ phận giữ như trước): tỷ lệ chốt, xét mốc đỏ.
 * - 'none': chưa có tháng nào.
 */
export type LastMonthKind = 'none' | 'empty' | 'rate' | 'net';
export function lastMonthKind(dept: 'sale' | 'cskh' | 'mkt' | null, m: { orders: number } | null): LastMonthKind {
  if (!m) return 'none';
  if (dept === 'cskh' || dept === 'mkt') return 'net';
  return m.orders > 0 ? 'rate' : 'empty';
}
/** Có xét mốc tỷ lệ chốt (tô đỏ, "Cần xem") cho tháng này không: chỉ khi ô hiện tỷ lệ chốt. */
export const closeRateWatched = (dept: 'sale' | 'cskh' | 'mkt' | null, m: { orders: number } | null) => lastMonthKind(dept, m) === 'rate';
