// Tách khỏi app/api/raw/orders/route.ts (cải tổ B4/B5, 05/11/2026): chỉ dời chỗ, câu SQL giữ nguyên.
import { orderFilterSql, originMarketer, parseOrderFilters, marketerValue } from '@/lib/pancake/order-segments';
import { env } from 'cloudflare:workers';
import { ORDER_STATUS } from '@/lib/pancake/pancake';
import { POS } from '@/lib/shared/report-model';
import { vnRangeUtc } from '@/lib/shared/report-time';
import { mktClosedSql } from '@/lib/reports/mkt-closed';
import { CLOSED, NET, STATUS_GROUPS, type GroupKey } from '@/lib/reports/stats';
import { MKT_STAFF, parseTeam, teamFilter } from '@/lib/teams/team';
import { escapeLike, orderKeys, phoneVariants } from '@/lib/shared/search-query';
import { jsonDuoc, hasRawJsonOf, rawJsonOf } from '@/lib/pancake/raw-json';
import { locSql, parseLoc } from '@/lib/shared/loc-filter';
import { AFTER_PACK_CANCELLED_SQL, AFTER_PACK_RETURNED_SQL, PACKED_SQL } from '@/lib/reports/van-don';
import type { DungSo } from '@/lib/pancake/raw-orders-dung-so';

// Đơn nguồn Pancake: danh sách có bộ lọc (POS, ngày tạo, nhóm trạng thái, nhân viên, mã đơn / SĐT).
// Truy vấn theo chỉ mục (pos_id, created_at); tìm SĐT dùng chỉ mục (pos_id, phone) khi nhập đủ số.
type RawOrder = {
  id: string; source_order_id: string; pos_id: string; phone: string | null; customer_name: string | null; created_at: string | null; updated_at: string | null;
  marketer_id: string | null; origin_marketer: string | null; status_code: number | null; seller_id: string | null; seller_assigned_at: string | null; current_total: number | null; net_total: number | null;
  first_confirmed_at: string | null; first_confirmed_by: string | null; delivered_at: string | null; history_limited: number; has_raw: number; order_source: string | null; fetched_at: string;
  carrier_name: string | null; tracking_code: string | null;
};

/** Một trang đơn nguồn theo bộ lọc đã kiểm (POS, trang, cỡ, khoảng ngày, nhóm trạng thái, người bán, tìm mã / SĐT / tên).
 *  `so` = cách đếm của con số vừa bấm trong app (dem=, raw-orders-dung-so.ts): thay cột ngày, điều kiện người bán và team. Trang web không gửi nên luôn null. */
export async function rawOrdersPage(params: URLSearchParams, posIds: string[], page: number, size: number, start: string, end: string, group: string, sellerId: string, q: string, so: DungSo | null = null) {
  const phones = phoneVariants(q);
  // IN nhiều biến thể cộng ORDER BY có thể khiến SQLite chọn chỉ mục ngày và đọc cả POS.
  const source = phones.length ? 'raw_pos_orders INDEXED BY idx_raw_orders_phone' : 'raw_pos_orders';

  const where: string[] = [`pos_id IN (${posIds.map(() => '?').join(',')})`];
  const binds: (string | number)[] = [...posIds];
  // Cơ sở thời gian của khoảng ngày: tạo đơn (mặc định), chốt (xác nhận lần đầu) hoặc giao người bán — để app/ web mở đúng
  // danh sách đơn cấu thành một con số (Đơn chốt xếp theo giờ chốt, số nhận theo giờ chia).
  const basisParam = params.get('basis');
  // App iPhone bấm DT New / Doanh thu MKT của một marketer thì gửi mkt=1 (kèm marketerId): ra đúng các đơn tạo ra số đó, cùng điều kiện với
  // lib/reports/mkt-orders.ts (ngày TẠO đơn, đã xác nhận lần đầu, chỉ trừ mới / chờ / xoá, marketer được tính doanh số). Web không gửi mkt=1.
  const mkt = params.get('mkt') === '1';
  const basis = so ? so.cot : mkt && group === 'closed' ? 'created_at' : basisParam === 'confirmed' ? 'first_confirmed_at' : basisParam === 'assigned' ? 'seller_assigned_at' : basisParam === 'sent' ? 'first_sent_at' : 'created_at';
  if (basisParam === 'sent' && !so) where.push('first_sent_at IS NOT NULL AND status_code<>7');
  if (start) { where.push(`${basis}>=?`); binds.push(vnRangeUtc(start, start).startUtc); }
  if (end) { where.push(`${basis}<?`); binds.push(vnRangeUtc(end, end).endUtc); }
  // Nhóm mở rộng trùng các bậc của trang Vận hành đơn (ngoài STATUS_GROUPS).
  const EXTRA: Record<string, number[]> = { shipped: [2, 3, 16, 4, 5, 15], processing: [1, 8, 9, 11, 12, 13, 20], packing: [8], waiting: [9], justconfirmed: [1], other: [11, 12, 13, 20] };
  // Đơn đi (đã đóng hàng) và kết cục của chúng, đúng cách đếm ô "Đơn đi / Hoàn / Hủy (tháng)" của báo cáo (thẻ báo cáo trong app bấm vào, 22/12/2026).
  const DI: Record<string, string> = { di: PACKED_SQL('raw_pos_orders'), 'di-hoan': `${PACKED_SQL('raw_pos_orders')} AND ${AFTER_PACK_RETURNED_SQL('raw_pos_orders')}`, 'di-huy': AFTER_PACK_CANCELLED_SQL('raw_pos_orders') };
  if (group === 'closed') where.push(mkt ? mktClosedSql('') : CLOSED);
  else if (Object.hasOwn(DI, group)) where.push(`status_code NOT IN (0,17,7) AND ${DI[group]}`);
  else if (Object.hasOwn(EXTRA, group)) where.push(`status_code IN (${EXTRA[group].join(',')})`);
  else if (group === 'unconfirmed') where.push("first_confirmed_at IS NULL AND status_code NOT IN (0,17,6,7)");
  else if (group === 'limited') where.push(`(history_limited=1 OR NOT ${hasRawJsonOf('raw_pos_orders')})`);
  else if (Object.hasOwn(STATUS_GROUPS, group)) where.push(`status_code IN (${STATUS_GROUPS[group as GroupKey].join(',')})`);
  if (so) { where.push(...so.where); binds.push(...so.binds); }
  else if (sellerId) { where.push('seller_id=?'); binds.push(sellerId); }
  if (mkt) {
    where.push(`${marketerValue('raw_pos_orders')} IS NOT NULL AND marketer_id IN ${MKT_STAFF}`);
    const marketerId = (params.get('marketerId') ?? '').trim().slice(0, 100);
    if (marketerId) { where.push(`${marketerValue('raw_pos_orders')}=?`); binds.push(marketerId); }
    // DT New là đơn Sale chốt. Tài khoản chỉ xem CSKH bị đổi team về CSKH: không đơn nào vừa trong phạm vi vừa thuộc số này, trả rỗng thay vì đơn CSKH.
    if (group === 'closed' && parseTeam(params.get('team')) === 'cskh') where.push('1=0');
  }
  // Giờ (VN) trên cột cơ sở thời gian: cột theo giờ của Điều hành trong ca mở đúng các đơn trong giờ đó.
  const hour = params.get('hour') ?? '';
  if (/^\d{1,2}$/.test(hour) && Number(hour) < 24) { where.push(`CAST(strftime('%H', datetime(${basis}, '+7 hours')) AS INTEGER)=?`); binds.push(Number(hour)); }
  if (!so) { const tf = teamFilter('seller_id', parseTeam(params.get('team'))); if (tf) where.push(tf.slice(5)); }
  if (q) {
    const keys = orderKeys(q, posIds);
    if (phones.length) { where.push(`phone IN (${phones.map(() => '?').join(',')})`); binds.push(...phones); }
    else if (/^\d{4,8}$/.test(q)) { where.push(`(phone LIKE ? ESCAPE '\\' OR id IN (${keys.map(() => '?').join(',')}))`); binds.push(`%${escapeLike(q)}`, ...keys); }
    else if (keys.length) { where.push(`id IN (${keys.map(() => '?').join(',')})`); binds.push(...keys); }
    else { where.push("customer_name LIKE ? ESCAPE '\\'"); binds.push(`%${escapeLike(q)}%`); }
  }
  const team = parseTeam(params.get('team'));
  const filter = orderFilterSql(parseOrderFilters(params, team), team, 'raw_pos_orders');
  const loc = parseLoc(params.get('loc'));
  // Bộ lọc Bao gồm / Loại trừ (việc 3): route đã trả 400 khi sai cú pháp.
  const whereSql = where.join(' AND ') + filter.sql + (Array.isArray(loc) ? locSql(loc, 'raw_pos_orders') : '');
  binds.push(...filter.binds);
  // M6 (17/12/2026): Chỉ đọc JSON gốc lấy hãng vận chuyển + mã vận đơn khi gọi theo ngày gửi (`basis=sent`) hoặc có cờ `withCarrier=1`.
  // Web mở danh sách đơn mặc định không cần 2 cột này nên bỏ qua `raw_pos_order_json` (~10 KB/đơn).
  const wantCarrier = basisParam === 'sent' || params.get('withCarrier') === '1';
  const rjExpr = jsonDuoc(rawJsonOf('raw_pos_orders'));
  const carrierSelect = wantCarrier
    ? `COALESCE(json_extract(${rjExpr},'$.partner.partner_name'), json_extract(${rjExpr},'$.partner_name'), json_extract(${rjExpr},'$.partner.name')) AS carrier_name,
      json_extract(${rjExpr},'$.partner.extend_code') AS tracking_code`
    : 'NULL AS carrier_name, NULL AS tracking_code';
  const orderCol = so ? so.cot : basisParam === 'sent' ? 'first_sent_at' : 'created_at';
  // Dòng tổng ở đầu danh sách trong app (only=total): đếm trên đúng câu lọc của danh sách, để người xem đối chiếu ngay với con số vừa bấm.
  if (so && params.get('only') === 'total') {
    const t = await env.DB.prepare(`SELECT COUNT(*) AS orders, ${so.demSdt} AS phones, COALESCE(SUM(${NET}),0) AS net FROM ${source} WHERE ${whereSql}`).bind(...binds).first<{ orders: number; phones: number; net: number }>();
    return { marketers: [], page, size, hasMore: false, orders: [], note: '', total: { orders: Number(t?.orders ?? 0), phones: Number(t?.phones ?? 0), net: Number(t?.net ?? 0) } };
  }
  const rows = await env.DB.prepare(`SELECT marketer_id,${originMarketer('raw_pos_orders')} AS origin_marketer,id,source_order_id,pos_id,phone,customer_name,created_at,updated_at,status_code,seller_id,seller_assigned_at,current_total,${so ? `${NET} AS net_total` : 'net_total'},first_confirmed_at,first_confirmed_by,delivered_at,history_limited,${hasRawJsonOf('raw_pos_orders')} AS has_raw,order_source,fetched_at,
      ${carrierSelect}
    FROM ${source} WHERE ${whereSql} ORDER BY ${orderCol} DESC, id DESC LIMIT ? OFFSET ?`).bind(...binds, size + 1, (page - 1) * size).all<RawOrder>();
  const names = await env.DB.prepare("SELECT user_id, MAX(name) AS name FROM pos_users WHERE name<>'' GROUP BY user_id").all<{ user_id: string; name: string }>();
  const nameMap = new Map(names.results.map((r) => [r.user_id, r.name]));
  const baseWhere = where.join(' AND ');
  const marketers = team === 'cskh' ? await env.DB.prepare(`SELECT DISTINCT ${originMarketer('raw_pos_orders')} AS id FROM ${source} WHERE ${baseWhere} AND ${originMarketer('raw_pos_orders')} IS NOT NULL`).bind(...binds.slice(0, binds.length - filter.binds.length)).all<{ id: string }>() : null;
  const who = (id: string | null) => id ? nameMap.get(id) ?? `NV ${id.slice(0, 8)}` : null;
  return {
    marketers: marketers?.results.map(m => ({ marketerId: m.id, marketerName: who(m.id)! })) ?? [],
    page, size, hasMore: rows.results.length > size,
    orders: rows.results.slice(0, size).map((o) => ({
      id: o.id, orderId: o.source_order_id, posId: o.pos_id, posName: POS.find((x) => x.id === o.pos_id)?.name ?? o.pos_id,
      phone: o.phone, customer: o.customer_name, createdAt: o.created_at, updatedAt: o.updated_at, fetchedAt: o.fetched_at,
      statusCode: o.status_code, statusName: ORDER_STATUS[Number(o.status_code)] ?? String(o.status_code),
      marketerId: o.marketer_id?.trim() || null, marketerName: who(o.marketer_id?.trim() || null), orderOrigin: o.origin_marketer ? 'mkt' : 'self',
      sellerId: o.seller_id, sellerName: who(o.seller_id), sellerAssignedAt: o.seller_assigned_at,
      currentTotal: o.current_total, net: o.net_total ?? o.current_total, firstConfirmedAt: o.first_confirmed_at, closerName: who(o.first_confirmed_by), deliveredAt: o.delivered_at,
      historyLimited: !!o.history_limited, hasRaw: !!o.has_raw, source: o.order_source,
      carrier: o.carrier_name, trackingCode: o.tracking_code,
    })),
    note: 'Trạng thái và tổng tiền là giá trị hiện tại của đơn nguồn tại lúc đồng bộ.',
  };
}
