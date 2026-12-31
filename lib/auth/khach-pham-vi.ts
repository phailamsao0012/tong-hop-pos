import type { Access } from '@/lib/auth/access';

/** Hồ sơ khách mở theo SĐT (31/12/2026): tài khoản xem theo phạm vi chỉ mở được khách người trong phạm vi đang giữ hoặc đã từng có đơn. */
export async function khachTrongPhamVi(db: D1Database, user: Pick<Access, 'teamScope' | 'nguoiXem'>, posIds: readonly string[], phone: string): Promise<boolean> {
  if (!user.teamScope) return true;
  const ai = JSON.stringify(user.nguoiXem ?? []), pos = JSON.stringify(posIds), mkt = user.teamScope.dept === 'mkt';
  const trong = (cot: string) => `${cot} IN (SELECT value FROM json_each(?1))`;
  const o = `SELECT 1 FROM raw_pos_orders INDEXED BY idx_raw_orders_phone WHERE pos_id IN (SELECT value FROM json_each(?2)) AND phone=?3 AND `;
  const r = await db.prepare(mkt ? `SELECT EXISTS (${o}${trong('+marketer_id')}) AS co`
    : `SELECT EXISTS (${o}(${trong('+seller_id')} OR ${trong('+care_id')})) OR EXISTS (SELECT 1 FROM pos_customers INDEXED BY idx_pos_customers_phone WHERE pos_id IN (SELECT value FROM json_each(?2)) AND phone=?3 AND ${trong('+assigned_user_id')})
      OR EXISTS (SELECT 1 FROM customer_stats WHERE id IN (SELECT value || ':' || ?3 FROM json_each(?2)) AND ${trong('+seller_id')}) AS co`).bind(ai, pos, phone).first<{ co: number }>();
  return !!r?.co;
}
