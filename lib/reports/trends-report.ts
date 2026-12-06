// Đọc số cho xu hướng 10 tuần (lib/trends.ts) từ D1: dùng cho /api/reports/trends và nhận xét AI mỗi sáng.
// Điều kiện giống 4 bảng Tổng quan POS (/api/reports/sections): Sale / CSKH / MKT theo ngày tạo đơn (27/11/2026), Vận đơn = đơn chốt đã gửi đi.
// Doanh thu chỉ của người được tính (tên có hậu tố MKT / CSKH / SALE, lib/team.ts); Vận đơn đếm mọi đơn gửi đi vì không phải doanh số.
import { env } from 'cloudflare:workers';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE } from '@/lib/shared/report-time';
import { parseSegment } from '@/lib/pancake/order-segments';
import { MARKETING_TEAMS_KEY, parseMarketingTeams } from '@/lib/teams/marketing-teams';
import { EMPTY_ORDER_FILTERS, orderFilterSql, type ProductSegment } from '@/lib/pancake/order-segments';
import { addDays, todayVn, vnRangeUtc } from '@/lib/shared/report-time';
import { RETURNED_CODES, SENT_CODES } from '@/lib/reports/shipping-lines';
import { CLOSED, STATUS_GROUPS, dayExpr, revenueDate, revenueStatsReady, sellerProductStatsReady, sentAtReady } from '@/lib/reports/stats';
import { mktStatsReady } from '@/lib/reports/stats-mkt';
import { MKT_STAFF, countedCase, teamSubquery } from '@/lib/teams/team';
import { TREND_DAYS, buildTrends, type ClosedTrendRow, type CohortRow, type MktTrendRow, type ProductTrendRow } from '@/lib/reports/trends';
import { mktClosedStatus } from '@/lib/reports/mkt-closed';

const NET = 'COALESCE(o.net_total,COALESCE(o.current_total,0)-COALESCE(o.total_discount,0))';
const GROUP_CASE = `CASE ${Object.entries(STATUS_GROUPS).map(([k, codes]) => `WHEN o.status_code IN (${codes.join(',')}) THEN '${k}'`).join(' ')} END`;

/** Chú giải hiện dưới trang Xu hướng (route và lượt làm nóng dùng chung). */
export const TRENDS_DEFINITIONS = {
  'Cửa sổ': '10 tuần đến ngày cuối kỳ đang chọn (luôn đủ 10 tuần kể cả khi xem "Hôm nay"). Nền xanh nhạt là kỳ đang chọn. Tuần và % tăng giảm tính đến ngày đủ gần nhất (hôm nay chưa hết ngày thì đến hôm qua).',
  'Tăng / giảm': 'Tuần gần nhất so với trung bình 4 tuần trước đó. Lệch dưới 3% là đi ngang.',
  'Bộ phận': 'Sale, CSKH: doanh thu đơn chốt theo ngày tạo đơn. MKT: doanh thu đơn có Marketer đã xác nhận, theo ngày tạo đơn. Vận đơn: đơn chuyển đi và doanh số chuyển đi, theo ngày Sale / CSKH đưa đơn sang (ngày gần đây thấp hơn vì đơn chưa kịp chuyển đi).',
  'Team': 'Sale / CSKH theo team của người bán trên web nhân sự; MKT theo team Marketing đã xếp ở trang Marketing.',
  'Sản phẩm': 'Tiền dòng sản phẩm (sau giảm giá dòng, không tính quà) trên đơn chốt, gộp theo loại: Oxy, SK + GK, Gentadox, Vita Plus, Mega Green, Khác. Số lượng là số sản phẩm bán.',
  'Trạng thái theo ngày tạo': 'Đơn tạo mỗi ngày trong 14 ngày gần nhất, chia theo trạng thái hiện tại. Ngày cũ còn nhiều đơn chưa xong là có đơn bị kẹt.',
};

export type TrendsOpts = { posIds: string[]; productSegment: ProductSegment; start: string; end: string };

/** Đọc bộ lọc từ URL (route và lượt làm nóng cache dùng chung, lib/reports/report-warm.ts); sai thì trả câu báo lỗi. */
export function parseTrendsParams(p: URLSearchParams): TrendsOpts | { error: string } {
  const start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) return { error: 'Khoảng ngày không hợp lệ.' };
  const validPos = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !validPos.has(id))) return { error: 'POS không hợp lệ.' };
  const pp = p.get('productSegment');
  return { posIds: requested.length ? requested : POS.map((x) => x.id), productSegment: parseSegment(pp) ?? 'all', start, end };
}

/** Thân JSON mà /api/reports/trends trả: số liệu kèm chú giải. */
export async function trendsBody(opts: TrendsOpts) {
  return { ...(await trendsReport(opts)), definitions: TRENDS_DEFINITIONS };
}

/** Đơn chốt theo ngày tạo × người bán × team × cờ đi / hoàn, quét đơn gốc (cách cũ, còn dùng khi lọc nhóm hàng hoặc chưa có ngày gửi). */
export function closedTrendFromRaw(db: D1Database, closedWhere: string, binds: string[], bySent: boolean) {
  const sentFlag = bySent ? '0' : `CASE WHEN o.status_code IN (${SENT_CODES.join(',')}) THEN 1 ELSE 0 END`;
  const retFlag = `CASE WHEN o.status_code IN (${RETURNED_CODES.join(',')}) THEN 1 ELSE 0 END`;
  return db.prepare(`SELECT ${dayExpr(revenueDate('o.'))} AS day, o.seller_id,
      CASE WHEN o.seller_id IN ${teamSubquery('sale')} THEN 'sale' WHEN o.seller_id IN ${teamSubquery('cskh')} THEN 'cskh' ELSE 'other' END AS team,
      ${sentFlag} AS sent, ${bySent ? '0' : retFlag} AS ret,
      ${countedCase('o.seller_id')} AS counted, COUNT(*) AS n, COALESCE(SUM(${NET}),0) AS net
    FROM raw_pos_orders o WHERE ${closedWhere} GROUP BY 1, 2, 3, 4, 5, 6`).bind(...binds);
}

/** Điều kiện đơn chốt theo ngày tạo của trendsReport (POS, khoảng giờ UTC, lọc nhóm hàng). */
export function closedTrendWhere(posIds: string[], productSegment: ProductSegment) {
  const seg = orderFilterSql({ ...EMPTY_ORDER_FILTERS, productSegment }, 'all', 'o').sql;
  return `o.pos_id IN (${posIds.map(() => '?').join(',')}) AND ${revenueDate('o.')}>=? AND ${revenueDate('o.')}<? AND o.${CLOSED}${seg}`;
}

/** Đơn chốt theo ngày tạo × người bán từ stats_daily, cùng dạng dòng với câu đơn gốc của trendsReport khi đã có ngày gửi
 *  (cờ đi / hoàn = 0). seller_id rỗng trong bảng trả lại NULL như đơn gốc. Chỉ gọi khi bảng đã dựng xong theo ngày tạo (revenueStatsReady):
 *  bảng ảo lúc đang dựng lại (statsDailySource) chỉ có người được tính doanh số, thiếu dòng "other" mà Xu hướng cần. */
export function closedTrendFromStats(db: D1Database, posIds: string[], first: string, end: string) {
  const sid = "NULLIF(seller_id,'')";
  return db.prepare(`SELECT day, ${sid} AS seller_id,
      CASE WHEN ${sid} IN ${teamSubquery('sale')} THEN 'sale' WHEN ${sid} IN ${teamSubquery('cskh')} THEN 'cskh' ELSE 'other' END AS team,
      0 AS sent, 0 AS ret, ${countedCase(sid)} AS counted, SUM(closed_orders) AS n, COALESCE(SUM(closed_net),0) AS net
    FROM stats_daily WHERE pos_id IN (${posIds.map(() => '?').join(',')}) AND day>=? AND day<=? GROUP BY 1, 2, 3, 4, 5, 6 HAVING SUM(closed_orders)>0`)
    .bind(...posIds, first, end);
}

/** Xu hướng đến ngày `end` (không quá hôm nay); `start` chỉ để tô nền kỳ đang chọn. */
export async function trendsReport(opts: TrendsOpts) {
  const today = todayVn();
  const end = opts.end > today ? today : opts.end;
  const first = addDays(end, -(TREND_DAYS - 1));
  const days = Array.from({ length: TREND_DAYS }, (_, i) => addDays(first, i));
  // Hôm nay chưa hết ngày: tuần và tăng giảm tính đến hôm qua.
  const fullIndex = end === today ? TREND_DAYS - 2 : TREND_DAYS - 1;
  const { startUtc, endUtc } = vnRangeUtc(first, end);
  const cohortStart = vnRangeUtc(addDays(end, -13), end).startUtc;
  const ph = opts.posIds.map(() => '?').join(',');
  const seg = orderFilterSql({ ...EMPTY_ORDER_FILTERS, productSegment: opts.productSegment }, 'all', 'o').sql;
  // Đơn chốt / doanh thu theo ngày tạo đơn (revenueDate, 27/11/2026).
  const closedWhere = closedTrendWhere(opts.posIds, opts.productSegment);
  const binds = [...opts.posIds, startUtc, endUtc];
  // Dòng sản phẩm: không lọc nhóm hàng thì đọc bảng tính sẵn theo ngày tạo đơn (dựng lại mỗi lượt đồng bộ, cùng điều kiện dòng bán);
  // bảng chưa điền đủ lịch sử hoặc có lọc nhóm hàng thì nối đơn gốc với dòng sản phẩm như trước.
  const products = opts.productSegment === 'all' && await sellerProductStatsReady(env.DB)
    ? env.DB.prepare(`SELECT day, name, SUM(sale_quantity) AS qty, SUM(sale_total) AS net FROM stats_daily_seller_product
        WHERE pos_id IN (${ph}) AND day>=? AND day<=? GROUP BY day, name HAVING SUM(sale_quantity)>0`).bind(...opts.posIds, first, end)
    : env.DB.prepare(`SELECT ${dayExpr(revenueDate('o.'))} AS day, i.name, COALESCE(SUM(i.quantity),0) AS qty, COALESCE(SUM(i.line_total),0) AS net
        FROM raw_pos_orders o JOIN raw_pos_order_items i ON i.order_id=o.id
        WHERE ${closedWhere} AND i.is_bonus=0 AND i.quantity>0 GROUP BY 1, 2`).bind(...binds);
  // Số MKT: không lọc nhóm hàng thì đọc bảng tính sẵn theo ngày xác nhận (stats_daily_mkt, anh Vũ 04/11/2026 "ok sửa"; câu đơn gốc
  // 4–8 giây làm Điều hành "Không tải được"); bảng chưa điền đủ lịch sử hoặc có lọc nhóm hàng thì quét đơn gốc như trước.
  const mktQuery = opts.productSegment === 'all' && await mktStatsReady(env.DB)
    ? env.DB.prepare(`SELECT day, marketer_id, SUM(orders) AS n, SUM(net) AS net FROM stats_daily_mkt
        WHERE pos_id IN (${ph}) AND day>=? AND day<=? AND marketer_id IN ${MKT_STAFF} GROUP BY 1, 2`).bind(...opts.posIds, first, end)
    : env.DB.prepare(`SELECT ${dayExpr(revenueDate('o.'))} AS day, o.marketer_id, COUNT(*) AS n, COALESCE(SUM(${NET}),0) AS net
      FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND o.created_at>=? AND o.created_at<? AND o.first_confirmed_at IS NOT NULL AND ${mktClosedStatus('o.status_code')}
        AND NULLIF(TRIM(o.marketer_id),'') IS NOT NULL AND o.marketer_id IN ${MKT_STAFF}${seg} GROUP BY 1, 2`).bind(...binds);
  // Vận đơn theo ngày gửi hàng (anh Vũ 10/10/2026) khi đã điền đủ giờ gửi đơn cũ: đơn đi lấy riêng theo first_sent_at (dòng counted=0 chỉ cộng vào
  // Vận đơn), đơn chốt không còn cờ đi / hoàn. Chưa đủ thì như cũ: đơn đi trong các đơn chốt theo ngày chốt.
  const bySent = await sentAtReady(env.DB);
  const retFlag = `CASE WHEN o.status_code IN (${RETURNED_CODES.join(',')}) THEN 1 ELSE 0 END`;
  // Sổ đêm (06/12/2026): không lọc nhóm hàng và đã có ngày gửi thì đơn chốt theo ngày × người đọc stats_daily (cùng CLOSED, NET, ngày tạo đơn),
  // không quét 98 ngày đơn gốc. Còn lại (lọc nhóm hàng / chưa có ngày gửi, cần cờ đi / hoàn) quét đơn gốc như trước.
  const closedQuery = opts.productSegment === 'all' && bySent && await revenueStatsReady(env.DB)
    ? closedTrendFromStats(env.DB, opts.posIds, first, end)
    : closedTrendFromRaw(env.DB, closedWhere, binds, bySent);
  const [closed, mkt, productRows, cohort, hr, users, mktTeams, sentRows] = await env.DB.batch([
    closedQuery,
    mktQuery,
    products,
    env.DB.prepare(`SELECT ${dayExpr('o.created_at')} AS day, ${GROUP_CASE} AS grp, COUNT(*) AS n
      FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND o.created_at>=? AND o.created_at<? AND o.status_code<>7${seg} GROUP BY 1, 2`).bind(...opts.posIds, cohortStart, endUtc),
    env.DB.prepare('SELECT pos_user_id, department FROM hr_pos_team'),
    env.DB.prepare(`SELECT user_id, MAX(department) AS department FROM pos_users WHERE pos_id IN (${ph}) GROUP BY user_id`).bind(...opts.posIds),
    env.DB.prepare('SELECT value FROM app_settings WHERE key=?').bind(MARKETING_TEAMS_KEY),
    ...(bySent ? [env.DB.prepare(`SELECT ${dayExpr('o.first_sent_at')} AS day, NULL AS seller_id, 'other' AS team, 1 AS sent, ${retFlag} AS ret, 0 AS counted,
        COUNT(*) AS n, COALESCE(SUM(${NET}),0) AS net
      FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND o.first_sent_at IS NOT NULL AND o.first_sent_at>=? AND o.first_sent_at<? AND o.status_code IN (${SENT_CODES.join(',')})${seg} GROUP BY 1, 5`).bind(...binds)] : []),
  ]);
  // Team của người bán: đơn vị trên web nhân sự, chưa gắn thì bộ phận trên Pancake.
  const unit = new Map<string, string>();
  for (const u of users.results as { user_id: string; department: string | null }[]) if (u.department) unit.set(u.user_id, u.department);
  for (const h of hr.results as { pos_user_id: string; department: string | null }[]) if (h.department) unit.set(h.pos_user_id, h.department);
  const mktOf = new Map<string, string>();
  for (const t of parseMarketingTeams((mktTeams.results[0] as { value?: string } | undefined)?.value)) for (const m of t.memberIds) mktOf.set(m, t.name);
  return buildTrends({
    days, selected: { start: opts.start < first ? first : opts.start, end }, fullIndex,
    closed: [...closed.results, ...(sentRows?.results ?? [])] as ClosedTrendRow[], mkt: mkt.results as MktTrendRow[], products: productRows.results as ProductTrendRow[], cohort: cohort.results as CohortRow[],
    sellerTeam: (id) => unit.get(id) ?? null, mktTeam: (id) => mktOf.get(id) ?? null,
  });
}
