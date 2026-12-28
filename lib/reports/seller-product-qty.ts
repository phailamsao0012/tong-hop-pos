// Số lượng sản phẩm bán theo từng người bán (anh Vũ 07/11/2026: "các sale - cskh tháng này bán bao nhiêu số lượng sản phẩm,
// để cân đo nên bán gì"). Đếm hộp / chai trên đơn chốt trong kỳ (từ Chờ xác nhận trở đi, theo ngày tạo đơn, không tính hủy / xóa),
// bỏ quà tặng, cùng phạm vi trang Sản phẩm (lib/reports/products-report.ts). Gom theo dòng sản phẩm (lib/reports/mkt-product-split.ts).
import { lineCaseSql, type LineKey } from '@/lib/reports/mkt-product-split';
import { revenueDate, sellerProductStatsReady } from '@/lib/reports/stats';
import { VN_OFFSET_HOURS, addDays, todayVn, vnDayStartUtc } from '@/lib/shared/report-time';

export type QtyBySeller = Record<string, Partial<Record<LineKey, number>>>;

export function sellerQtySql(posIds: string[], startUtc: string, endUtc: string) {
  const ph = posIds.map(() => '?').join(',');
  const sql = `SELECT o.seller_id AS seller_id, ${lineCaseSql('i.name')} AS line, SUM(i.quantity) AS qty
    FROM raw_pos_orders o JOIN raw_pos_order_items i ON i.order_id=o.id
    WHERE o.pos_id IN (${ph}) AND ${revenueDate('o.')}>=? AND ${revenueDate('o.')}<? AND o.status_code NOT IN (0,6,7)
      AND NULLIF(o.seller_id,'') IS NOT NULL AND i.is_bonus=0 AND i.quantity>0 AND TRIM(i.name)<>'' AND LOWER(TRIM(i.name)) NOT LIKE 'quà tặng%'
    GROUP BY 1,2`;
  return { sql, binds: [...posIds, startUtc, endUtc] };
}

/** Cùng số với sellerQtySql nhưng đọc sổ đêm stats_daily_seller_product (sale_quantity = dòng bán, đơn chốt, theo ngày tạo đơn)
 *  cho các ngày VN fromDay..toDay; bỏ tên trống, quà tặng và đơn không người bán lúc đọc, như câu đơn gốc. */
export function sellerQtyStatsSql(posIds: string[], fromDay: string, toDay: string) {
  const ph = posIds.map(() => '?').join(',');
  const sql = `SELECT seller_id, ${lineCaseSql('name')} AS line, SUM(sale_quantity) AS qty FROM stats_daily_seller_product
    WHERE pos_id IN (${ph}) AND day>=? AND day<=? AND NULLIF(seller_id,'') IS NOT NULL AND TRIM(name)<>'' AND LOWER(TRIM(name)) NOT LIKE 'quà tặng%'
    GROUP BY 1,2 HAVING SUM(sale_quantity)>0`;
  return { sql, binds: [...posIds, fromDay, toDay] };
}

/** Mốc UTC dạng chuỗi (có hoặc không có Z) ra mili giây. */
const ms = (s: string) => new Date(/[zZ]$/.test(s) ? s : `${s}Z`).getTime();
const dayOfUtc = (s: string) => new Date(ms(s) + VN_OFFSET_HOURS * 3600000).toISOString().slice(0, 10);

/** Chia khoảng [startUtc, endUtc) thành các ngày VN trọn đã qua (đọc sổ đêm, tối đa tới hôm qua) và phần lẻ còn lại (đọc đơn gốc):
 *  đầu kỳ không tròn ngày, hôm nay, và mốc giờ cắt của kỳ so sánh. */
export function splitFullDays(startUtc: string, endUtc: string, today = todayVn()) {
  const sd = dayOfUtc(startUtc);
  const fromDay = ms(startUtc) === ms(vnDayStartUtc(sd)) ? sd : addDays(sd, 1);
  const lastFull = addDays(dayOfUtc(endUtc), -1);
  const yesterday = addDays(today, -1);
  const toDay = lastFull < yesterday ? lastFull : yesterday;
  if (toDay < fromDay) return { days: null, raw: [[startUtc, endUtc]] as [string, string][] };
  const raw: [string, string][] = [];
  const headEnd = vnDayStartUtc(fromDay);
  if (ms(startUtc) < ms(headEnd)) raw.push([startUtc, headEnd]);
  const tailStart = vnDayStartUtc(addDays(toDay, 1));
  if (ms(tailStart) < ms(endUtc)) raw.push([tailStart, endUtc]);
  return { days: { fromDay, toDay }, raw };
}

// Sổ đêm (06/12/2026): khi sổ sản phẩm đã điền đủ lịch sử thì các ngày trọn đã qua đọc stats_daily_seller_product, phần lẻ còn lại
// (hôm nay, giờ cắt kỳ so) đọc đơn gốc; chưa đủ thì đọc đơn gốc cả kỳ như trước. Số không đổi (tests/so-dem-chuyen.test.ts).
export async function sellerProductQty(db: D1Database, posIds: string[], startUtc: string, endUtc: string): Promise<QtyBySeller> {
  const parts = await sellerProductStatsReady(db) ? splitFullDays(startUtc, endUtc) : { days: null, raw: [[startUtc, endUtc]] as [string, string][] };
  const queries = [
    ...(parts.days ? [sellerQtyStatsSql(posIds, parts.days.fromDay, parts.days.toDay)] : []),
    ...parts.raw.map(([a, b]) => sellerQtySql(posIds, a, b)),
  ];
  const out: QtyBySeller = {};
  for (const q of queries) {
    for (const r of (await db.prepare(q.sql).bind(...q.binds).all<{ seller_id: string; line: LineKey; qty: number }>()).results) {
      const m = (out[String(r.seller_id)] ??= {});
      m[r.line] = (m[r.line] ?? 0) + Number(r.qty);
    }
  }
  return out;
}

/** Cộng số lượng của một nhóm người theo dòng sản phẩm. */
export function qtyOf(map: QtyBySeller, ids: Iterable<string>) {
  const out: Partial<Record<LineKey, number>> = {};
  for (const id of ids) for (const [k, v] of Object.entries(map[id] ?? {})) out[k as LineKey] = (out[k as LineKey] ?? 0) + (v ?? 0);
  return out;
}
