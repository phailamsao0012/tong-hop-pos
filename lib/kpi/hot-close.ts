// Chốt nóng theo số điện thoại trong một khung giờ (UTC), theo NGÀY TẠO ĐƠN (anh Vũ 03/12/2026, plan
// docs/plans/2026-12-03-chot-nong-ngay-tao):
// - nhóm đơn của khung = đơn TẠO trong khung, đã có người bán, không phải đơn xoá;
// - số nhận = SĐT khác nhau trong nhóm đó, tính cho người bán đang gán trên đơn (đơn cũ chia lại trong khung không tính);
// - số chốt = trong nhóm đó, SĐT có đơn đang ở trạng thái đã chốt (từ Chờ xác nhận trở đi, trừ hủy / xoá), tính cho người
//   chốt nếu người đó có nhận SĐT này, không thì cho người bán của đơn. Một số nhiều đơn chỉ tính một số chốt;
//   đơn chốt nóng và giá trị đếm theo đơn.
// - đơn hoạt động = mọi đơn được chốt lần đầu trong khung (theo giờ chốt), kể cả đơn tạo ngoài khung.
import { normalizePhone } from '@/lib/reports/customer-stats';
import { CLOSED } from '@/lib/reports/stats';

export type HotCloseRow = {
  employeeId: string; received: number; closed: number; rate: number | null;
  hotOrders: number; hotValue: number; activityOrders: number; activityValue: number;
};

const NET = 'COALESCE(net_total,COALESCE(current_total,0)-COALESCE(total_discount,0))';

export async function hotCloseByEmployee(
  db: D1Database, posIds: string[], startUtc: string, endUtc: string, employeeIds: string[] = [], extraSql = '',
  /** Ca cá nhân: khung giờ riêng (UTC ISO) của từng nhân viên; null = dùng nguyên khung chung. */
  windowOf?: (employeeId: string) => [string, string] | null,
) {
  const ph = posIds.map(() => '?').join(',');
  const eh = employeeIds.length ? ` AND seller_id IN (${employeeIds.map(() => '?').join(',')})` : '';
  const ch = employeeIds.length ? ` AND COALESCE(first_confirmed_by,seller_id) IN (${employeeIds.map(() => '?').join(',')})` : '';
  const [cohort, confirmed] = await db.batch([
    db.prepare(`SELECT pos_id,phone,seller_id,created_at,COALESCE(first_confirmed_by,seller_id) AS closer_id,${NET} AS net,
        CASE WHEN ${CLOSED} THEN 1 ELSE 0 END AS is_closed FROM raw_pos_orders
      WHERE pos_id IN (${ph}) AND phone IS NOT NULL AND phone<>'' AND seller_id IS NOT NULL
        AND created_at>=? AND created_at<? AND status_code<>7${eh}${extraSql.replace('__COL__', 'seller_id')}`).bind(...posIds, startUtc, endUtc, ...employeeIds),
    db.prepare(`SELECT COALESCE(first_confirmed_by,seller_id) AS closer_id,first_closed_at AS first_confirmed_at,${NET} AS net FROM raw_pos_orders
      WHERE pos_id IN (${ph}) AND phone IS NOT NULL AND phone<>'' AND COALESCE(first_confirmed_by,seller_id) IS NOT NULL
        AND first_closed_at>=? AND first_closed_at<? AND status_code<>7${ch}${extraSql.replace('__COL__', 'COALESCE(first_confirmed_by,seller_id)')}`).bind(...posIds, startUtc, endUtc, ...employeeIds),
  ]);
  type O = { pos_id: string; phone: string; seller_id: string; created_at: string; closer_id: string; net: number; is_closed: number };
  type C = { closer_id: string; net: number; first_confirmed_at: string };
  const inWindow = (id: string, at: string) => { const w = windowOf?.(id); return !w || (at >= w[0] && at < w[1]); };
  const rows = new Map<string, HotCloseRow & { receivedPhones: Set<string>; closedPhones: Set<string> }>();
  const row = (id: string) => {
    if (!rows.has(id)) rows.set(id, { employeeId: id, received: 0, closed: 0, rate: null, hotOrders: 0, hotValue: 0, activityOrders: 0, activityValue: 0, receivedPhones: new Set(), closedPhones: new Set() });
    return rows.get(id)!;
  };
  const orders: (O & { key: string })[] = [];
  for (const o of cohort.results as O[]) {
    const phone = normalizePhone(o.phone);
    if (phone && inWindow(o.seller_id, o.created_at)) orders.push({ ...o, key: `${o.pos_id}:${phone}` });
  }
  for (const o of orders) row(o.seller_id).receivedPhones.add(o.key);
  for (const o of orders) {
    if (!Number(o.is_closed)) continue;
    const r = rows.get(o.closer_id)?.receivedPhones.has(o.key) ? row(o.closer_id) : row(o.seller_id);
    r.closedPhones.add(o.key); r.hotOrders++; r.hotValue += Number(o.net);
  }
  for (const c of confirmed.results as C[]) {
    if (!inWindow(c.closer_id, c.first_confirmed_at)) continue;
    const r = row(c.closer_id);
    r.activityOrders++; r.activityValue += Number(c.net);
  }
  return [...rows.values()].map((r) => ({
    employeeId: r.employeeId, received: r.receivedPhones.size, closed: r.closedPhones.size,
    rate: r.receivedPhones.size ? r.closedPhones.size / r.receivedPhones.size * 100 : null,
    hotOrders: r.hotOrders, hotValue: r.hotValue, activityOrders: r.activityOrders, activityValue: r.activityValue,
  })).sort((a, b) => b.received - a.received);
}
