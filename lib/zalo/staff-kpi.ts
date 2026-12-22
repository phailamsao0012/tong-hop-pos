import type { MorningPerson } from '@/lib/zalo/morning-report';
import type { OldClosed } from '@/lib/zalo/don-cu';

/** Doanh số tháng + KPI tháng từng người cho bảng cả team trong ảnh leader/Mentor (anh Vũ duyệt 13/12/2026).
 *  m = doanh số từ ngày 1 tới hết hôm qua theo mã người (đã cộng mọi POS: stats_daily gộp theo seller_id),
 *  g = KPI tháng từng người (targets scope employee; người 2 POS đã là tổng KPI các POS, như KPI T11). */
export type StaffMonth = { m: Record<string, number>; g: Record<string, number> };

/** Cộng doanh số từng người trong khoảng ngày [from, to]. */
export function monthByPerson(rows: readonly { sellerId: string; day: string; closedNet: number }[], from: string, to: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) if (r.sellerId && r.day >= from && r.day <= to) out[r.sellerId] = (out[r.sellerId] ?? 0) + (Number(r.closedNet) || 0);
  return out;
}

/** KPI doanh thu từng người của tháng (0 hay thiếu = chưa đặt). */
export function employeeGoals(targets: readonly { scope: string; refId: string; revenue: number }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of targets) if (t.scope === 'employee' && t.refId && Number(t.revenue) > 0) out[t.refId] = (out[t.refId] ?? 0) + Number(t.revenue);
  return out;
}

/** Gắn số tháng + KPI vào từng người. addNet: ảnh ca trong ngày (m tới hết hôm qua + số hôm nay tới giờ báo cáo);
 *  ảnh 8h thì m đã gồm hôm qua nên không cộng lại. Không có số tháng (state cũ, ngày 1 chưa chạy 8h) → ảnh kiểu cũ. */
export function withStaffKpi(people: readonly { id: string; name: string; net: number; orders: number; old?: OldClosed }[], month: StaffMonth | null | undefined, addNet: boolean): MorningPerson[] {
  return people.map((p) => {
    const old = p.old?.orders ? { old: p.old } : {};
    return month
      ? { id: p.id, name: p.name, net: p.net, orders: p.orders, monthNet: (month.m[p.id] ?? 0) + (addNet ? p.net : 0), goal: month.g[p.id] ?? null, ...old }
      : { id: p.id, name: p.name, net: p.net, orders: p.orders, ...old };
  });
}
