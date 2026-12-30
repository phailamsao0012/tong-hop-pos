// "Số của CSKH" (anh Vũ 30/12/2026: "bao nhiêu số new, bao nhiêu số của cskh", và ngược lại ở trang CSKH): số điện thoại khác nhau trên đơn tạo
// trong kỳ đang giao cho CSKH, tách phần có nhân viên MKT ghi ở ô Marketer (Từ Marketing) và phần tự upsell. Một số có thể nằm ở cả hai phần.
// Là số riêng: không cộng vào "Số về" của Marketing, không dính tỷ lệ chốt hay phí một số.
import { orderFilterSql, originMarketer, type OrderFilters } from '@/lib/pancake/order-segments';
import { vnRangeUtc } from '@/lib/shared/report-time';
import { countedFilter, teamFilter, type HrUnit } from '@/lib/teams/team';

export type SoCskh = { tong: number; tuMkt: number; tuUp: number; /** Số có cả đơn từ Marketing lẫn đơn tự upsell. */ chung: number };
/** Số chia cho CSKH chỉ chủ hệ thống và giám đốc được xem (yêu cầu 19/09/2026), như hideCskhAssigned. */
export const xemSoCskh = (role: string | undefined) => role === 'owner' || role === 'director';

export async function soCskh(db: D1Database, o: { posIds: string[]; start: string; end: string; employeeIds: string[]; unit: HrUnit | null; filters: OrderFilters }): Promise<SoCskh> {
  const { startUtc, endUtc } = vnRangeUtc(o.start, o.end);
  // Luôn đủ hai nguồn để chia phần, kể cả khi trang đang lọc riêng một nguồn (như bảng "Đơn CSKH theo nguồn").
  const loc = orderFilterSql({ ...o.filters, orderOrigin: 'all', marketerId: '' }, 'cskh', 'raw_pos_orders');
  const nguoi = o.employeeIds.length ? ` AND seller_id IN (${o.employeeIds.map(() => '?').join(',')})` : '';
  const r = await db.prepare(`SELECT COUNT(DISTINCT so) AS tong, COUNT(DISTINCT CASE WHEN mkt THEN so END) AS tu_mkt, COUNT(DISTINCT CASE WHEN NOT mkt THEN so END) AS tu_up FROM (
    SELECT NULLIF(TRIM(phone),'') AS so, ${originMarketer('raw_pos_orders')} IS NOT NULL AS mkt FROM raw_pos_orders
    WHERE pos_id IN (${o.posIds.map(() => '?').join(',')}) AND created_at>=? AND created_at<? AND status_code<>7${nguoi}${teamFilter('seller_id', 'cskh', true, o.unit)}${countedFilter('seller_id')}${loc.sql})`)
    .bind(...o.posIds, startUtc, endUtc, ...o.employeeIds, ...loc.binds).first<{ tong: number; tu_mkt: number; tu_up: number }>();
  const tong = Number(r?.tong ?? 0), tuMkt = Number(r?.tu_mkt ?? 0), tuUp = Number(r?.tu_up ?? 0);
  return { tong, tuMkt, tuUp, chung: tuMkt + tuUp - tong };
}
