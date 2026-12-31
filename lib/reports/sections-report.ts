// Tách khỏi app/api/reports/sections/route.ts (cải tổ B4, 05/11/2026): chỉ dời chỗ, câu SQL và số liệu giữ nguyên.
import { env } from 'cloudflare:workers';
import { mktAnalytics } from '@/lib/reports/mkt-analytics';
import { branchFilter } from '@/lib/teams/branch';
import { teamDatabase, lensDatabase, MSCOPE_LENS, mscopeIds, type resolveMktLens } from '@/lib/shared/scope-filter';
import { packedBySeller } from '@/lib/reports/sale-packed';
import { parseTeam } from '@/lib/teams/team';
import { vnRangeUtc } from '@/lib/shared/report-time';
import { MKT_STAFF, teamSubquery } from '@/lib/teams/team';
import { buildSections, type ClosedAgg, type CohortAgg, type MktAgg } from '@/lib/reports/sections';
import { CLOSED, STATUS_GROUPS, revenueDate, sentAtReady } from '@/lib/reports/stats';
import { parseSegment, EMPTY_ORDER_FILTERS, orderFilterSql } from '@/lib/pancake/order-segments';
import { RETURNED_CODES, SENT_CODES } from '@/lib/reports/shipping-lines';
import { mktSummary, newSplitSql, type NewSplit } from '@/lib/ops/ad-costs';
import { mktClosedSql } from '@/lib/reports/mkt-closed';

// Tổng quan 4 mục (Sale / CSKH / MKT / Vận đơn), xem lib/sections.ts. Nhóm theo người bán trên đơn (bộ phận Sale / CSKH);
// MKT = đơn có Marketer. Đơn chốt Sale / CSKH = từ Chờ xác nhận trở đi, xếp theo ngày tạo đơn (revenueDate, cùng Tổng quan POS, 27/11/2026);
// MKT chốt = đã xác nhận.
const NET = 'COALESCE(o.net_total,COALESCE(o.current_total,0)-COALESCE(o.total_discount,0))';
const IS_CLOSED = `o.${CLOSED}`;
// Doanh thu đã nhận: trong các đơn tính doanh thu, đơn đang ở Đã nhận / Đã thu tiền.
const RECEIVED = `o.status_code IN (${STATUS_GROUPS.delivered.join(',')})`;
// Đơn MKT đã chốt, kể cả hủy / hoàn sau đó (lib/reports/mkt-closed.ts, anh Vũ 24/11/2026).
const IS_CONFIRMED = mktClosedSql('o');

type Lens = Exclude<Awaited<ReturnType<typeof resolveMktLens>>, Response>;
/** Tổng quan 4 mục; `p` là tham số URL (nhóm đơn, team, chi nhánh), `lens` đã kiểm ở route. */
export async function sectionsReport(p: URLSearchParams, posIds: string[], start: string, end: string, lens: Lens) {
  // Leader, Mentor Sale / CSKH: chỉ đơn của team; ô MKT (kèm chi phí) là số cả công ty nên để trống.
  const chiTeam = p.has('wscope'), goc = chiTeam ? teamDatabase(env.DB, p) : env.DB;
  const db = lensDatabase(goc, lens ? { ...lens, ordersSql: branchFilter('seller_id', p.get('branch')) } : null);
  const mktDb = lensDatabase(goc, lens ? { ...lens, sql: lens.sql + branchFilter('marketer_id', p.get('branch')) } : null);
  // Nhóm đơn (Gentadox / SK + GK): lọc đơn chốt; tỷ lệ chốt = đơn của nhóm nay đã chốt ÷ mọi đơn lên (như #36, đơn mới chưa có sản phẩm).
  const pp = p.get('productSegment');
  const productSegment = parseSegment(pp) ?? 'all';
  const seg = orderFilterSql({ ...EMPTY_ORDER_FILTERS, productSegment }, 'all', 'o').sql;
  const { startUtc, endUtc } = vnRangeUtc(start, end);
  const ph = posIds.map(() => '?').join(',');
  const team = `CASE WHEN o.seller_id IN ${teamSubquery('sale')} THEN 'sale' WHEN o.seller_id IN ${teamSubquery('cskh')} THEN 'cskh' ELSE 'other' END`;
  // MKT: chỉ Marketer được tính doanh số (tên có hậu tố MKT…); Sale / CSKH đã lọc trong teamSubquery.
  const mkt = `CASE WHEN NULLIF(TRIM(o.marketer_id),'') IS NOT NULL AND o.marketer_id IN ${MKT_STAFF} THEN 1 ELSE 0 END`;
  const sent = `o.status_code IN (${SENT_CODES.join(',')})`, returned = `o.status_code IN (${RETURNED_CODES.join(',')})`;
  // MKT khi xem mọi nhóm đơn: số về, đơn chốt, doanh thu, chi phí, chi phí / số, / đơn lấy chung với trang Chi phí & ROAS (lib/ad-costs.ts mktSummary)
  // để mọi trang ra một số MKT. Lọc nhóm đơn (Gentadox / SK + GK): chi phí không tách được theo nhóm đơn nên chỉ có đơn và doanh thu.
  const whole = productSegment === 'all';
  // Vận đơn theo ngày gửi hàng (anh Vũ 10/10/2026): đơn chuyển đi / hoàn lấy nhóm đơn gửi lần đầu trong kỳ, khi đã điền đủ giờ gửi đơn cũ.
  const bySent = await sentAtReady(db);
  const [[closed, cohort, sync, mktRows], summary, sentRows] = await Promise.all([
    db.batch([
      db.prepare(`SELECT ${team} AS team, ${mkt} AS mkt, COUNT(*) AS closed, COALESCE(SUM(${NET}),0) AS net,
          SUM(CASE WHEN ${RECEIVED} THEN 1 ELSE 0 END) AS received, COALESCE(SUM(CASE WHEN ${RECEIVED} THEN ${NET} END),0) AS received_net,
          SUM(CASE WHEN ${sent} THEN 1 ELSE 0 END) AS sent, COALESCE(SUM(CASE WHEN ${sent} THEN ${NET} END),0) AS sent_net,
          SUM(CASE WHEN ${returned} THEN 1 ELSE 0 END) AS returned, COALESCE(SUM(CASE WHEN ${returned} THEN ${NET} END),0) AS returned_net
        FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND ${revenueDate('o.')}>=? AND ${revenueDate('o.')}<? AND ${IS_CLOSED}${seg} GROUP BY 1, 2`).bind(...posIds, startUtc, endUtc),
      db.prepare(`SELECT ${team} AS team, ${mkt} AS mkt, COUNT(*) AS created, SUM(CASE WHEN ${IS_CLOSED}${seg} THEN 1 ELSE 0 END) AS closed_now, SUM(CASE WHEN ${IS_CONFIRMED}${seg} THEN 1 ELSE 0 END) AS confirmed_now
        FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND o.created_at>=? AND o.created_at<? AND o.status_code<>7 GROUP BY 1, 2`).bind(...posIds, startUtc, endUtc),
      db.prepare(`SELECT MAX(last_sync_at) AS at FROM pos_shops WHERE id IN (${ph})`).bind(...posIds),
      ...(whole ? [] : [mktDb.prepare(`SELECT COUNT(*) AS orders, COALESCE(SUM(${NET}),0) AS net, ${newSplitSql('o.seller_id', NET)} FROM raw_pos_orders o
        WHERE o.pos_id IN (${ph}) AND ${revenueDate('o.')}>=? AND ${revenueDate('o.')}<? AND ${IS_CONFIRMED} AND NULLIF(TRIM(o.marketer_id),'') IS NOT NULL AND o.marketer_id IN ${MKT_STAFF}${seg}`).bind(...posIds, startUtc, endUtc)]),
    ]),
    whole && !chiTeam ? lens
      ? mktAnalytics({ posIds, start, end, team: parseTeam(p.get('team')), teamId: lens.id === MSCOPE_LENS ? null : lens.id, chiNguoi: mscopeIds(p), db: mktDb }).then(({ current }) => ({ ...current, hasCost: current.cost > 0 }))
      : mktSummary({ posIds, start, end, team: parseTeam(p.get('team')) }) : Promise.resolve(null),
    bySent ? db.prepare(`SELECT ${team} AS team, ${mkt} AS mkt, 0 AS closed, 0 AS net, 0 AS received, 0 AS received_net, COUNT(*) AS sent, COALESCE(SUM(${NET}),0) AS sent_net,
        SUM(CASE WHEN ${returned} THEN 1 ELSE 0 END) AS returned, COALESCE(SUM(CASE WHEN ${returned} THEN ${NET} END),0) AS returned_net
      FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND o.first_sent_at IS NOT NULL AND o.first_sent_at>=? AND o.first_sent_at<? AND ${sent}${seg} GROUP BY 1, 2`).bind(...posIds, startUtc, endUtc).all<ClosedAgg>() : Promise.resolve(null),
  ]);
  const grouped = mktRows?.results[0] as (MktAgg & NewSplit) | undefined;
  const selectedTeam = parseTeam(p.get('team'));
  const mktAgg: MktAgg = summary ? { orders: summary.closed, net: summary.net } : grouped ? { orders: selectedTeam === 'sale' ? grouped.newOrders : selectedTeam === 'cskh' ? grouped.cskhOrders : grouped.orders, net: selectedTeam === 'sale' ? grouped.newNet : selectedTeam === 'cskh' ? grouped.cskhNet : grouped.net } : { orders: 0, net: 0 };
  const closedRows = closed.results as ClosedAgg[];
  const sections = buildSections(sentRows
    ? [...closedRows.map((r) => ({ ...r, sent: 0, sent_net: 0, returned: 0, returned_net: 0 })), ...sentRows.results]
    : closedRows, cohort.results as CohortAgg[], mktAgg);
  if (chiTeam) sections.mkt = buildSections([], [], { orders: 0, net: 0 }).mkt;
  const packed = await packedBySeller(db, { posIds, start, end, scope: { filters: { ...EMPTY_ORDER_FILTERS, productSegment } } });
  Object.assign(sections.sale, { packedOrders: packed.reduce((n, r) => n + r.packedOrders, 0), packedNet: packed.reduce((n, r) => n + r.packedNet, 0) });
  if (grouped && !chiTeam) Object.assign(sections.mkt, { newNet: grouped.newNet, cskhNet: grouped.cskhNet, otherNet: grouped.otherNet });
  if (summary) Object.assign(sections.mkt, {
    cost: summary.hasCost ? summary.cost : null, phones: summary.phones, leadOrders: summary.orders,
    costPerLead: summary.costPerLead, costPerClosed: summary.costPerClosed, roas: summary.roas, newNet: summary.newNet, cskhNet: summary.cskhNet, otherNet: summary.otherNet,
  });
  return {
    period: { start, end }, productSegment, sentBasis: bySent ? 'sent' : 'closed', syncedAt: (sync.results[0] as { at?: string | null } | undefined)?.at ?? null,
    ...sections,
    definitions: {
      'Sale': 'Đơn có người bán thuộc bộ phận Sale. Đơn chốt = từ Chờ xác nhận trở đi; đơn chốt, doanh thu theo ngày tạo đơn (đơn tạo hôm trước, chốt hôm sau tính cho ngày tạo). DT đã nhận = trong các đơn đó, đơn đang ở Đã nhận / Đã thu tiền. Tỷ lệ chốt = đơn tạo trong kỳ của Sale nay đã chốt ÷ đơn tạo trong kỳ của Sale.',
      'CSKH': 'Đơn có người bán thuộc bộ phận CSKH. Doanh thu theo ngày tạo đơn; DT đã nhận = trong các đơn đó, đơn đang ở Đã nhận / Đã thu tiền. Từ MKT = ô Marketer ghi nhân viên MKT (khách MKT đưa về); Tự upsell = để trống hoặc ghi người khác.',
      'MKT': 'Đơn có Marketer. Chốt = đã xác nhận trên Pancake, doanh thu theo ngày tạo đơn (từ 27/11/2026). Tỷ lệ chốt = đơn MKT tạo trong kỳ nay đã xác nhận ÷ đơn MKT tạo trong kỳ. Doanh thu chỉ tính Marketer được tính doanh số (tên có hậu tố MKT…). Số về = SĐT khác nhau trên đơn tạo trong kỳ của từng Marketer. Chi phí = số nhập ở trang Chi phí & ROAS (tay, Excel hoặc Google Sheet nối sẵn), tính cho mọi POS; chi phí / số giữ nguyên; CP/đơn New và ROAS theo đơn New (Sale chốt), chỉ tính Marketer đã có chi phí, giống trang Chi phí & ROAS.',
      'Vận đơn': bySent
        ? 'Đơn chuyển đi = đơn giao cho đơn vị vận chuyển lần đầu trong kỳ, theo ngày gửi hàng (đã gửi, đã nhận, đã thu tiền, hoàn); doanh số chuyển đi = tiền hàng của các đơn đó, tính riêng, không cộng vào tổng tiền công ty; hoàn = đang hoàn, hoàn một phần, đã hoàn, trong chính các đơn gửi trong kỳ. Tỷ lệ hoàn theo đơn và theo giá trị; kỳ mới tỷ lệ còn thấp vì đơn chưa kịp hoàn.'
        : 'Đơn vào Chờ xác nhận trong kỳ (Sale, CSKH đưa sang, theo ngày vào Chờ xác nhận), xét trạng thái hiện tại: đơn chuyển đi = đã giao cho đơn vị vận chuyển (đã gửi, đã nhận, đã thu tiền, hoàn); doanh số chuyển đi = tiền hàng của các đơn đó, tính riêng, không cộng vào tổng tiền công ty; hoàn = đang hoàn, hoàn một phần, đã hoàn. Tỷ lệ hoàn theo đơn và theo giá trị.',
    },
  };
}
