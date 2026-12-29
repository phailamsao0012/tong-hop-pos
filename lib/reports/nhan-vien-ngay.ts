// "Xuất theo ngày" (anh Vũ 29/12/2026): số của từng người bán × POS × ngày cho file Excel ở Sale > Nhân viên.
// Cùng nguồn, cùng điều kiện với bảng nhân viên của Tổng quan (computePeriod ở overview-report.ts, lensOrders khi có bộ lọc trên đơn gốc),
// chỉ thêm ngày vào phần nhóm: cộng các ngày của một người ra đúng dòng của người đó trên trang (tests/xuat-theo-ngay.test.ts).
import { segmentStatsReady } from '@/lib/reports/stats';
import { orderFilterSql, segmentedStats, type OrderFilters } from '@/lib/pancake/order-segments';
import { dayExpr } from '@/lib/reports/stats';
import { HIDDEN_STAFF_SQL, countedFilter, teamFilter, type HrUnit, type Team } from '@/lib/teams/team';
import { vnRangeUtc } from '@/lib/shared/report-time';
import type { NhanVienNgay } from '@/lib/shared/xuat-theo-ngay';

type Options = { posIds: string[]; start: string; end: string; employeeIds: string[]; team: Team; unit: HrUnit | null; filters: OrderFilters };
const COT = ['orders', 'closed_orders', 'closed_net', 'assigned_orders', 'assigned_closed_orders'];

/** donGoc: db đã gắn bộ lọc trên đơn gốc (lensDatabase), bảng tính sẵn không có các trường đó nên phải tính từ đơn gốc.
 *  File CSKH: tách đơn lên thành đơn được giao (người khác tạo, hoặc trống người tạo) và đơn tự tạo, đếm trên đơn gốc với đúng điều kiện
 *  của cột "đơn lên", nên hai cột cộng lại bằng đơn lên trên trang. Ai không được xem đơn chia thì không nhận cả hai (trừ ra sẽ suy được số chia).
 *  hienChiaCskh: tài khoản được xem đơn chia của CSKH (yêu cầu 19/09/2026), như hideCskhAssigned. */
export async function nhanVienTheoNgay(db: D1Database, o: Options, donGoc: boolean, hienChiaCskh: boolean): Promise<NhanVienNgay[]> {
  const ready = !donGoc && await segmentStatsReady(db);
  const tuDon = donGoc || !ready || o.filters.productSegment !== 'all' || o.team === 'cskh' || !o.filters.status.isDefault;
  const { startUtc, endUtc } = vnRangeUtc(o.start, o.end);
  const v = tuDon ? segmentedStats(o.posIds, startUtc, endUtc, o.team, o.filters, o.employeeIds, null, o.unit, { start: o.start, end: o.end, ready, withProducts: false }) : null;
  const nguoi = (o.employeeIds.length ? ` AND seller_id IN (${o.employeeIds.map(() => '?').join(',')})` : '') + teamFilter('seller_id', o.team, true, o.unit) + countedFilter('seller_id');
  const tach = o.team === 'cskh' && hienChiaCskh, loc = orderFilterSql(o.filters, o.team);
  const [rows, names, left, nguon] = await db.batch([
    db.prepare(`${v?.sql ?? ''}SELECT day, pos_id, seller_id, ${COT.map((c) => `SUM(${c}) AS ${c}`).join(',')} FROM stats_daily
      WHERE pos_id IN (${o.posIds.map(() => '?').join(',')}) AND day>=? AND day<=?${nguoi} AND seller_id<>'' GROUP BY day, pos_id, seller_id ORDER BY day`)
      .bind(...(v?.binds ?? []), ...o.posIds, o.start, o.end, ...o.employeeIds),
    db.prepare("SELECT user_id,name,department FROM pos_users WHERE name<>''"),
    db.prepare(HIDDEN_STAFF_SQL),
    ...(tach ? [db.prepare(`SELECT ${dayExpr('o.created_at')} AS day, o.pos_id AS pos_id, o.seller_id AS seller_id, SUM(CASE WHEN o.creator_id=o.seller_id THEN 1 ELSE 0 END) AS tu_tao, COUNT(*) AS len
      FROM raw_pos_orders o WHERE o.pos_id IN (${o.posIds.map(() => '?').join(',')}) AND o.created_at>=? AND o.created_at<? AND o.status_code<>7${teamFilter('o.seller_id', o.team, true, o.unit)}${countedFilter('o.seller_id')}
      ${o.employeeIds.length ? `AND o.seller_id IN (${o.employeeIds.map(() => '?').join(',')})` : ''}${loc.sql} GROUP BY 1, 2, 3`).bind(...o.posIds, startUtc, endUtc, ...o.employeeIds, ...loc.binds)] : []),
  ]);
  const ten = new Map((names.results as { user_id: string; name: string; department: string | null }[]).map((r) => [r.user_id, r]));
  const nghi = new Set((left.results as { user_id: string }[]).map((r) => r.user_id));
  const nguonCua = new Map(((nguon?.results ?? []) as Record<string, string | number | null>[]).map((r) => [`${r.day}|${r.pos_id}|${r.seller_id}`, { tuTao: Number(r.tu_tao ?? 0), duocGiao: Number(r.len ?? 0) - Number(r.tu_tao ?? 0) }]));
  return (rows.results as Record<string, string | number | null>[]).flatMap((r) => {
    const id = String(r.seller_id), n = (k: string) => Number(r[k] ?? 0);
    if (nghi.has(id)) return [];
    const an = !hienChiaCskh && (o.team === 'cskh' || /cskh|chăm sóc/i.test(ten.get(id)?.department ?? ''));
    return [{
      ngay: String(r.day), posId: String(r.pos_id), sellerId: id, name: ten.get(id)?.name ?? `NV ${id.slice(0, 8)}`,
      orders: n('orders'), closedOrders: n('closed_orders'), closedNet: n('closed_net'), assignedHidden: an,
      assignedOrders: an ? 0 : n('assigned_orders'), assignedClosedOrders: an ? 0 : n('assigned_closed_orders'),
      ...(tach ? nguonCua.get(`${r.day}|${r.pos_id}|${id}`) ?? { tuTao: 0, duocGiao: 0 } : {}),
    }];
  });
}
