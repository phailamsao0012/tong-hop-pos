// Số theo giờ của kỳ MỘT NGÀY (anh Vũ 30/12/2026, xem "Hôm nay" thì biểu đồ theo ngày chỉ còn một cột).
// Cùng điều kiện với đơn lên, đơn chốt, đơn được chia của báo cáo Tổng quan (segmentedStats ở lib/pancake/order-segments.ts), đều xếp theo ngày tạo đơn,
// chỉ đổi phần nhóm từ ngày sang giờ: cộng các giờ của một ngày ra đúng số lớn của ngày đó (tests/theo-gio.test.ts).
import { closedWhere, orderFilterSql, type OrderFilters } from '@/lib/pancake/order-segments';
import { NET, dayExpr } from '@/lib/reports/stats';
import { addDays, vnRangeUtc } from '@/lib/shared/report-time';
import { countedFilter, teamFilter, type HrUnit, type Team } from '@/lib/teams/team';

export type GioSo = { gio: number; net: number; don: number; len: number; chia: number; sl: number };
/** `nay` là ngày đang xem, `truoc` là trọn ngày liền trước. Chỉ gồm giờ có đơn. */
export type TheoGio = { nay: GioSo[]; truoc: GioSo[] };
type Options = { posIds: string[]; day: string; employeeIds: string[]; team: Team; unit: HrUnit | null; filters: OrderFilters };

/** Đơn được chia của CSKH chỉ chủ hệ thống và giám đốc xem, nên chỉ trả khi xem riêng Sale. */
export async function tongQuanTheoGio(db: D1Database, o: Options): Promise<TheoGio> {
  const truoc = addDays(o.day, -1), { startUtc, endUtc } = vnRangeUtc(truoc, o.day);
  const loc = orderFilterSql(o.filters, o.team), chot = closedWhere(o.filters), n = (x: string) => `SUM(CASE WHEN ${x} THEN 1 ELSE 0 END)`;
  const { results } = await db.prepare(`SELECT ${dayExpr('o.created_at')} AS day, CAST(strftime('%H',datetime(o.created_at,'+7 hours')) AS INTEGER) AS gio,
      ${n('status_code<>7')} AS len, ${n(chot)} AS don, COALESCE(SUM(CASE WHEN ${chot} THEN ${NET} END),0) AS net,
      ${n('seller_assigned_at IS NOT NULL AND status_code<>7')} AS chia,
      SUM(CASE WHEN ${chot} THEN (SELECT COALESCE(SUM(quantity),0) FROM raw_pos_order_items i WHERE i.order_id=o.id AND i.is_bonus=0) ELSE 0 END) AS sl
    FROM raw_pos_orders o WHERE o.pos_id IN (${o.posIds.map(() => '?').join(',')}) AND o.created_at>=? AND o.created_at<?${teamFilter('o.seller_id', o.team, true, o.unit)}${countedFilter('o.seller_id')}
      ${o.employeeIds.length ? `AND o.seller_id IN (${o.employeeIds.map(() => '?').join(',')})` : ''}${loc.sql} GROUP BY 1, 2 ORDER BY 1, 2`)
    .bind(...o.posIds, startUtc, endUtc, ...o.employeeIds, ...loc.binds).all<Record<string, string | number>>();
  const cua = (day: string): GioSo[] => results.filter((r) => r.day === day).map((r) => ({ gio: Number(r.gio), net: Number(r.net), don: Number(r.don), len: Number(r.len), chia: o.team === 'sale' ? Number(r.chia) : 0, sl: Number(r.sl) }));
  return { nay: cua(o.day), truoc: cua(truoc) };
}
