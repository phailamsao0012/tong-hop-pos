// Rê chuột ô thẻ nhóm đơn ở bảng từng nhân viên (Tổng quan Sale, anh Vũ 10/12/2026: sếp muốn biết "Khác" gồm gì):
// sản phẩm trong đơn chốt của thẻ đó, theo từng người bán × POS × sản phẩm. Chỉ đọc; cùng phạm vi với số chốt của Tổng quan
// (POS, kỳ theo ngày tạo đơn, bộ phận / team, nhân viên, bộ lọc thẻ, trạng thái) như lib/reports/segment-combos.ts.
// Cộng các dòng của một người phải ra đúng số ở ô: tiền chốt của đơn chia cho các món theo tiền hàng từng món (làm tròn đồng,
// phần dư vào món lớn nhất), mỗi đơn tính 1 lần vào món có tiền hàng lớn nhất. Đơn không có món hàng bán: dòng "Không có dòng hàng".
// Tải khi rê lần đầu (một câu SQL mỗi thẻ, không quét lại cho từng người); không có sổ theo thẻ × người × sản phẩm nên đọc đơn gốc.
import { vnRangeUtc } from '@/lib/shared/report-time';
import { NET } from '@/lib/reports/stats';
import { countedFilter, teamFilter } from '@/lib/teams/team';
import { EMPTY_ORDER_FILTERS, closedDate, closedWhere, orderFilterSql } from '@/lib/pancake/order-segments';
import type { ComboOptions } from '@/lib/reports/segment-combos';

export const NO_ITEM = 'Không có dòng hàng';
export type SellerProductLine = { name: string; posId: string; quantity: number; net: number; orders: number };
export type SellerProducts = Record<string, { lines: SellerProductLine[]; net: number; orders: number }>;
export type OrderItemRow = { id: string; posId: string; sellerId: string; net: number; name: string | null; quantity: number; total: number };

export function sellerProductQuery(opts: ComboOptions) {
  const { startUtc, endUtc } = vnRangeUtc(opts.start, opts.end);
  const ids = opts.employeeIds ?? [];
  const filters = opts.filters ?? EMPTY_ORDER_FILTERS;
  const filter = orderFilterSql(filters, opts.team);
  const net = NET.replaceAll(/\b(net_total|current_total|total_discount)\b/g, 'o.$1');
  const date = closedDate(filters, 'o.');
  const where = `o.pos_id IN (${opts.posIds.map(() => '?').join(',')}) AND ${date}>=? AND ${date}<? AND ${closedWhere(filters, 'o.')}`
    + `${teamFilter('o.seller_id', opts.team, true, opts.unit ?? null)}${countedFilter('o.seller_id')}`
    + `${ids.length ? ` AND o.seller_id IN (${ids.map(() => '?').join(',')})` : ''}${filter.sql}`;
  const sql = `WITH od AS (SELECT o.id, o.pos_id, COALESCE(o.seller_id,'') AS seller_id, ${net} AS net FROM raw_pos_orders o WHERE ${where})
    SELECT od.id AS id, od.pos_id AS posId, od.seller_id AS sellerId, od.net AS net, TRIM(i.name) AS name,
      COALESCE(SUM(i.quantity),0) AS quantity, COALESCE(SUM(i.line_total),0) AS total
    FROM od LEFT JOIN raw_pos_order_items i ON i.order_id=od.id AND COALESCE(i.is_bonus,0)=0 AND i.quantity>0 AND TRIM(COALESCE(i.name,''))<>''
    GROUP BY od.id, TRIM(i.name)`;
  return { sql, binds: [...opts.posIds, startUtc, endUtc, ...ids, ...filter.binds] };
}

/** Chia tiền chốt từng đơn cho các món (tiền hàng từng món; tổng tiền hàng 0 thì theo số lượng, rồi chia đều), làm tròn đồng
 *  theo phần dư lớn nhất; đơn tính vào món có tiền hàng lớn nhất. Gộp theo người bán × POS × tên món. */
export function allocateSellerProducts(rows: readonly OrderItemRow[]): SellerProducts {
  const orders = new Map<string, OrderItemRow[]>();
  for (const r of rows) { const l = orders.get(r.id); if (l) l.push(r); else orders.set(r.id, [r]); }
  const out: SellerProducts = {};
  const keyed = new Map<string, SellerProductLine>();
  for (const items of orders.values()) {
    const { sellerId, posId } = items[0], net = Math.round(Number(items[0].net) || 0);
    const seller = out[sellerId] ??= { lines: [], net: 0, orders: 0 };
    seller.net += net; seller.orders += 1;
    const named = items.filter((i) => i.name);
    const parts = named.length ? named : [{ ...items[0], name: NO_ITEM, quantity: 0, total: 0 }];
    const weight = (i: OrderItemRow) => Math.max(0, Number(i.total) || 0);
    const qty = (i: OrderItemRow) => Math.max(0, Number(i.quantity) || 0);
    const by = parts.some((p) => weight(p) > 0) ? weight : parts.some((p) => qty(p) > 0) ? qty : () => 1;
    const sum = parts.reduce((a, p) => a + by(p), 0);
    const exact = parts.map((p) => net * by(p) / sum);
    const share = exact.map(Math.floor);
    let rest = net - share.reduce((a, v) => a + v, 0);
    const order = exact.map((v, i) => [v - share[i], i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) share[order[k][1]]++;
    // Món chính của đơn: tiền hàng lớn nhất (bằng nhau thì tên đứng trước).
    let main = 0;
    parts.forEach((p, i) => { if (by(p) > by(parts[main]) || (by(p) === by(parts[main]) && String(p.name) < String(parts[main].name))) main = i; });
    parts.forEach((p, i) => {
      const key = `${sellerId}\u0000${posId}\u0000${p.name}`;
      let line = keyed.get(key);
      if (!line) { line = { name: String(p.name), posId, quantity: 0, net: 0, orders: 0 }; keyed.set(key, line); seller.lines.push(line); }
      line.quantity += qty(p); line.net += share[i]; if (i === main) line.orders += 1;
    });
  }
  for (const s of Object.values(out)) s.lines.sort((a, b) => b.net - a.net || b.orders - a.orders || a.name.localeCompare(b.name, 'vi'));
  return out;
}

export async function segmentSellerProducts(db: D1Database, opts: ComboOptions): Promise<SellerProducts> {
  if (!opts.posIds.length) return {};
  const q = sellerProductQuery(opts);
  const rows = (await db.prepare(q.sql).bind(...q.binds).all<OrderItemRow>()).results;
  return allocateSellerProducts(rows);
}
