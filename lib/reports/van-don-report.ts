// Tách khỏi app/api/reports/van-don/route.ts (cải tổ B4, 05/11/2026): chỉ dời chỗ, câu SQL và số liệu giữ nguyên.
import { vnRangeUtc } from '@/lib/shared/report-time';
import { teamOf, unitSubquery, type HrUnit } from '@/lib/teams/team';
import { DELIVERED_CODES, RETURNED_CODES, SENT_CODES } from '@/lib/reports/shipping-lines';
import { SENT_ESTIMATED_KEY } from '@/lib/reports/stats';
import { PACKED_SQL, WH_CONFIRMED_SQL, buildVanDon, deptFor, type VdPerson, type VdRow } from '@/lib/reports/van-don';
import { khoChe } from '@/lib/voucher/bang';
import { cheMa } from '@/lib/voucher/nhan-ma';

// Đo team Vận đơn, xem lib/van-don.ts. Đơn vào Chờ xác nhận trong kỳ theo ngày vào Chờ XN, xét trạng thái hiện tại.
// Đơn chuyển đi, đã nhận, hoàn theo ngày gửi hàng (lần đầu giao cho đơn vị vận chuyển, anh Vũ 10/10/2026), khi đã điền đủ giờ gửi cho đơn cũ.
const NET = 'COALESCE(o.net_total,COALESCE(o.current_total,0)-COALESCE(o.total_discount,0))';
// Đã qua bước Đã xác nhận: có giờ xác nhận, hoặc đang ở trạng thái sau đó (đơn thiếu lịch sử).
const CONFIRMED = `CASE WHEN ${WH_CONFIRMED_SQL()} THEN 1 ELSE 0 END`;
// Người bấm hủy (bước hủy gần nhất trong lịch sử), chỉ cho đơn hủy khi chưa xác nhận.
const CANCEL_BY = `CASE WHEN o.status_code=6 AND o.first_confirmed_at IS NULL THEN (SELECT json_extract(h.value,'$.editor_id') FROM json_each(o.status_history_json) h
  WHERE json_extract(h.value,'$.status')=6 ORDER BY json_extract(h.value,'$.updated_at') DESC LIMIT 1) END`;
/** Lý do không xác nhận được: thẻ đơn Pancake bắt đầu bằng "VĐ" hoặc "Vận đơn" (vd "VĐ: Không nghe máy"). */
const REASON = `CASE WHEN o.status_code=6 AND o.first_confirmed_at IS NULL THEN (SELECT TRIM(SUBSTR(json_extract(t.value,'$.name'), INSTR(json_extract(t.value,'$.name'), ':')+1))
  FROM json_each(CASE WHEN json_valid(o.tags_json) THEN o.tags_json ELSE '[]' END) t WHERE json_extract(t.value,'$.name') LIKE 'VĐ:%' OR json_extract(t.value,'$.name') LIKE 'Vận đơn:%' LIMIT 1) END`;

export function estimatedIn(row: { value?: string } | undefined, start: string, end: string) {
  let map: Record<string, number> = {};
  try { map = JSON.parse(row?.value ?? '{}') as Record<string, number>; } catch { return 0; }
  return Object.entries(map).filter(([m]) => m >= start.slice(0, 7) && m <= end.slice(0, 7)).reduce((a, [, n]) => a + Number(n || 0), 0);
}

export type VdUserRow = { user_id: string; name: string | null; department: string | null };
export type VdHrRow = { pos_user_id: string; employee_name: string; team: string | null; department: string | null; department_id: string | null };
export type VdDeptRow = { id: string; name: string; parent_id: string | null };
/** Người lên đơn → bộ phận (Sale / CSKH / Vận đơn / Khác). Dùng chung cho trang Vận đơn và ảnh Vận đơn gửi sếp. */
export function vdPeopleMap(users: VdUserRow[], hr: VdHrRow[], depts: VdDeptRow[]): Map<string, VdPerson> {
  const deptRows = new Map(depts.map((d) => [d.id, d]));
  const chain = (id: string | null) => {
    const names: string[] = [];
    for (let d = id ? deptRows.get(id) : undefined; d && names.length < 6; d = d.parent_id ? deptRows.get(d.parent_id) : undefined) names.push(d.name);
    return names;
  };
  const people = new Map<string, VdPerson>();
  for (const u of users) {
    const t = teamOf(u.department);
    people.set(u.user_id, { id: u.user_id, name: u.name || u.user_id, team: u.department ?? '', dept: t === 'sale' ? 'Sale' : t === 'cskh' ? 'CSKH' : deptFor(null, [u.department ?? '']) });
  }
  // Web nhân sự (nếu đã gắn) thắng bộ phận trên Pancake: team = đơn vị trực tiếp, bộ phận theo team Sale / CSKH hoặc phòng Vận đơn.
  for (const h of hr) people.set(h.pos_user_id, { id: h.pos_user_id, name: h.employee_name, team: h.department ?? '', dept: deptFor(h.team, chain(h.department_id)) });
  return people;
}

/** Phạm vi chung của trang (khoảng giờ, POS, đơn không xác nhận được, team web nhân sự). */
function vdScope(posIds: string[], start: string, end: string, unit: HrUnit | null) {
  const { startUtc, endUtc } = vnRangeUtc(start, end);
  const ph = posIds.map(() => '?').join(',');
  // Đơn không xác nhận được trong kỳ: để liệt kê thẻ và ghi chú thật đang có (chưa biết Vận đơn ghi lý do ở đâu, anh Vũ 08/10).
  const failedWhere = `o.pos_id IN (${ph}) AND o.first_closed_at>=? AND o.first_closed_at<? AND o.status_code=6 AND o.first_confirmed_at IS NULL`;
  const unitSql = unit ? ` AND o.seller_id IN ${unitSubquery(unit, false)}` : '';
  return { startUtc, endUtc, ph, failedWhere, unitSql };
}

/** Danh sách đơn của một bước (?card=); bước lạ trả null. */
export async function vanDonCard(db: D1Database, posIds: string[], start: string, end: string, unit: HrUnit | null, bySent: boolean, card: string, offsetParam: string | null) {
  const { startUtc, endUtc, ph, unitSql } = vdScope(posIds, start, end, unit);
  const conditions: Record<string, string> = {
    confirmed: WH_CONFIRMED_SQL(), packed: PACKED_SQL(),
    sent: `o.status_code IN (${SENT_CODES.join(',')})`,
    delivered: `o.status_code IN (${DELIVERED_CODES.join(',')})`, returned: `o.status_code IN (${RETURNED_CODES.join(',')})`,
    waiting: 'o.status_code=17', failed: 'o.status_code=6 AND o.first_confirmed_at IS NULL',
  };
  if (!Object.hasOwn(conditions, card)) return null;
  const time = bySent && ['sent', 'delivered', 'returned'].includes(card) ? 'first_sent_at' : 'first_closed_at';
  const pageOffset = Number(offsetParam);
  const offset = Number.isSafeInteger(pageOffset) && pageOffset >= 0 ? pageOffset : 0;
  const orders = await db.prepare(`SELECT o.id, o.source_order_id AS orderId, o.status_code AS status, ${NET} AS net
      FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND o.${time}>=? AND o.${time}<? AND o.status_code NOT IN (0,7)${unitSql}
      AND (${conditions[card]}) ORDER BY o.${time}, o.id LIMIT 101 OFFSET ?`).bind(...posIds, startUtc, endUtc, offset).all();
  return { orders: orders.results.slice(0, 100), more: orders.results.length > 100 };
}

export async function vanDonReport(db: D1Database, posIds: string[], start: string, end: string, unitScope: { unit: HrUnit | null; dropped?: unknown }, bySent: boolean) {
  const unit = unitScope.unit;
  const { startUtc, endUtc, ph, failedWhere, unitSql } = vdScope(posIds, start, end, unit);
  // Mã voucher trong ghi chú đổi được quà: bảng gom ghi chú này ai mở trang cũng thấy, nên chỉ để lại 3 ký tự cuối.
  // Không đọc được danh sách mã thì bỏ trống bảng ghi chú, các số khác của trang vẫn hiện.
  const che = await khoChe(db).then((kho) => (s: string) => cheMa(s, kho), (e: unknown) => { console.error('voucher: không đọc được danh sách mã để che', e); return null; });
  const [orders, hr, depts, users, sync, failedTags, failedNotes, estimated, sentOrders] = await db.batch([
    db.prepare(`SELECT o.seller_id, o.first_confirmed_by AS confirm_by, ${CANCEL_BY} AS cancel_by, ${CONFIRMED} AS confirmed, ${PACKED_SQL()} AS packed, o.status_code, ${REASON} AS reason,
        COUNT(*) AS n, COALESCE(SUM(${NET}),0) AS net
      FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND o.first_closed_at>=? AND o.first_closed_at<? AND o.status_code NOT IN (0,7)${unitSql}
      GROUP BY 1, 2, 3, 4, 5, 6, 7`).bind(...posIds, startUtc, endUtc),
    db.prepare('SELECT pos_user_id, employee_name, team, department, department_id FROM hr_pos_team'),
    db.prepare('SELECT id, name, parent_id FROM hr_departments'),
    db.prepare(`SELECT user_id, MAX(name) AS name, MAX(department) AS department FROM pos_users WHERE pos_id IN (${ph}) GROUP BY user_id`).bind(...posIds),
    db.prepare(`SELECT MAX(last_sync_at) AS at FROM pos_shops WHERE id IN (${ph})`).bind(...posIds),
    db.prepare(`SELECT TRIM(json_extract(t.value,'$.name')) AS label, COUNT(*) AS n FROM raw_pos_orders o, json_each(CASE WHEN json_valid(o.tags_json) THEN o.tags_json ELSE '[]' END) t
      WHERE ${failedWhere} AND TRIM(COALESCE(json_extract(t.value,'$.name'),''))<>'' GROUP BY 1 ORDER BY 2 DESC LIMIT 40`).bind(...posIds, startUtc, endUtc),
    db.prepare(`SELECT TRIM(o.note) AS label, COUNT(*) AS n FROM raw_pos_orders o WHERE ${failedWhere} AND TRIM(COALESCE(o.note,''))<>'' GROUP BY 1 ORDER BY 2 DESC LIMIT 30`).bind(...posIds, startUtc, endUtc),
    db.prepare('SELECT value FROM app_settings WHERE key=?').bind(SENT_ESTIMATED_KEY),
    ...(bySent ? [db.prepare(`SELECT o.seller_id, o.first_confirmed_by AS confirm_by, NULL AS cancel_by, 1 AS confirmed, o.status_code, NULL AS reason,
        COUNT(*) AS n, COALESCE(SUM(${NET}),0) AS net
      FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND o.first_sent_at IS NOT NULL AND o.first_sent_at>=? AND o.first_sent_at<? AND o.status_code IN (${SENT_CODES.join(',')})${unitSql}
      GROUP BY 1, 2, 5`).bind(...posIds, startUtc, endUtc)] : []),
  ]);
  const people = vdPeopleMap(users.results as VdUserRow[], hr.results as VdHrRow[], depts.results as VdDeptRow[]);
  return {
    period: { start, end }, syncedAt: (sync.results[0] as { at?: string | null } | undefined)?.at ?? null,
    hrTeam: unit ? { id: unit.id, name: unit.name, dept: unit.dept } : null, hrTeamDropped: unitScope.dropped,
    // sentBasis: 'sent' = số chuyển đi / đã nhận / hoàn theo ngày gửi hàng; 'closed' = theo ngày vào Chờ XN (chưa điền xong giờ gửi đơn cũ).
    sentBasis: bySent ? 'sent' : 'closed',
    // Đơn thiếu lịch sử bước gửi (giờ gửi ước tính) trong các tháng tạo đơn chạm kỳ: trang ghi chú khi khác 0.
    sentEstimated: bySent ? estimatedIn(estimated.results[0] as { value?: string } | undefined, start, end) : 0,
    ...buildVanDon(orders.results as VdRow[], people, bySent ? sentOrders.results as VdRow[] : undefined),
    failedTags: failedTags.results as { label: string; n: number }[], failedNotes: che ? (failedNotes.results as { label: string; n: number }[]).map((x) => ({ ...x, label: che(x.label) })) : [],
    definitions: {
      'Người lên đơn': 'Người Sale hoặc CSKH đứng tên trên đơn. Đơn vào Chờ xác nhận = đơn người lên đơn đưa sang Vận đơn (từ Chờ xác nhận trở đi), theo ngày vào Chờ xác nhận.',
      'Người xác nhận': 'Người bấm Đã xác nhận lần đầu trên Pancake (thường là Vận đơn gọi khách). Đơn không xác nhận được tính cho người bấm hủy.',
      'Không xác nhận được': 'Đơn bị hủy khi đang Chờ xác nhận. Lý do lấy từ thẻ đơn dạng "VĐ: <lý do>"; chưa có thẻ đó thì xem danh sách thẻ và ghi chú thật đang có trên các đơn này.',
      'Đơn chuyển đi': bySent
        ? 'Đơn giao cho đơn vị vận chuyển lần đầu trong kỳ, theo ngày gửi hàng (đang giao, đã nhận, đã thu tiền, hoàn). Doanh số chuyển đi = tiền hàng của các đơn đó sau giảm giá, chưa gồm phí vận chuyển; tính riêng cho Vận đơn, không cộng vào tổng tiền của công ty.'
        : 'Đơn đã giao cho đơn vị vận chuyển (đang giao, đã nhận, đã thu tiền, hoàn), trong các đơn vào Chờ xác nhận trong kỳ. Doanh số chuyển đi = tiền hàng của các đơn đó sau giảm giá, chưa gồm phí vận chuyển; tính riêng cho Vận đơn, không cộng vào tổng tiền của công ty.',
      'Tỷ lệ hoàn': bySent
        ? 'Đơn hoàn ÷ đơn chuyển đi, cùng nhóm đơn gửi trong kỳ; theo giá trị: giá trị hoàn ÷ doanh số chuyển đi. Kỳ mới (vd hôm nay) tỷ lệ còn thấp vì đơn chưa kịp hoàn.'
        : 'Đơn hoàn ÷ đơn chuyển đi; theo giá trị: giá trị hoàn ÷ doanh số chuyển đi.',
    },
  };
}
