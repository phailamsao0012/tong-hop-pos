import { segmentStatsReady } from '@/lib/reports/stats';
// Báo cáo tổng quan (dùng chung cho API web và bot Telegram). Đọc bảng số liệu ngày đã tính sẵn;
// số khách (đếm SĐT khác nhau) đọc bảng đơn theo index.
import { env } from 'cloudflare:workers';
import { POS } from '@/lib/shared/report-model';
import { compareWindow, comparePeriod, vnRangeUtc } from '@/lib/shared/report-time';
import { PRODUCT_COLUMNS, STAT_COLUMNS, STATUS_GROUPS, ensureStatsSchema, sellerProductStatsReady, type GroupKey } from '@/lib/reports/stats';
import { parseCursor } from '@/lib/pancake/sync';
import { HIDDEN_STAFF_SQL, countedFilter, khoaPhamVi, teamFilter, type HrUnit, type Team } from '@/lib/teams/team';
import { sharedPeriod } from '@/lib/reports/period-share';

import { readDoiChieuDem } from '@/lib/reports/so-dem-doi-chieu';
import { khachKyCounts } from '@/lib/reports/khach-ky';
import { SEGMENT_RULE_TEXT, segmentsFor, EMPTY_ORDER_FILTERS, closedDate, closedWhere, orderFilterSql, originMarketer, segmentedStats, type OrderFilters, type SegmentKey } from '@/lib/pancake/order-segments';
import { slimSegmentCard, type SegmentCards } from '@/lib/reports/segment-cards';

type Row = Record<string, number | string | null>;
const sumColumns = STAT_COLUMNS.map((c) => `SUM(${c}) AS ${c}`).join(',');
const sumProductColumns = PRODUCT_COLUMNS.map((c) => `SUM(${c}) AS ${c}`).join(',');

function toMetrics(row: Row | null, customers?: { all: number; closed: number }) {
  const n = (k: string) => Number(row?.[k] ?? 0);
  const groups = Object.fromEntries((Object.keys(STATUS_GROUPS) as GroupKey[]).map((key) => [
    key, { orders: n(`${key}_orders`), net: n(`${key}_net`) },
  ])) as Record<GroupKey, { orders: number; net: number }>;
  const closedOrders = n('closed_orders');
  // Tỷ lệ chốt không vượt 100% (29/09/2026): tử số là đơn của CHÍNH mẫu số đã chốt. Từ 27/11/2026 đơn chốt đã theo ngày tạo đơn
  // nên tử số chính là đơn chốt (đơn tạo trong kỳ, nay ở Chờ xác nhận trở đi, không mới / hủy / xoá).
  const createdClosedOrders = closedOrders;
  // Doanh thu đã nhận: trong các đơn tính doanh thu, đơn đang ở Đã nhận / Đã thu tiền (luôn ≤ doanh thu).
  const receivedNet = n('received_net');
  const assignedClosedOrders = n('assigned_closed_orders');
  return {
    orders: n('orders'), deletedOrders: n('deleted_orders'), gross: n('gross'), discount: n('discount'), net: n('net'),
    shippingFee: n('shipping_fee'), cod: n('cod'), customers: customers?.all ?? null,
    closedOrders, closedGross: n('closed_gross'), closedDiscount: n('closed_discount'), closedNet: n('closed_net'),
    closedShippingFee: n('closed_shipping_fee'), closedCustomers: customers?.closed ?? null, closedQuantity: n('closed_quantity'),
    receivedOrders: n('received_orders'), receivedNet, receivedShare: n('closed_net') ? receivedNet / n('closed_net') * 100 : null,
    assignedOrders: n('assigned_orders'), assignedHidden: false, createdClosedOrders, assignedClosedOrders,
    closeRate: n('orders') ? createdClosedOrders / n('orders') * 100 : null,
    assignedCloseRate: n('assigned_orders') ? assignedClosedOrders / n('assigned_orders') * 100 : null,
    averageOrder: closedOrders ? n('closed_net') / closedOrders : null,
    deliveredAverage: groups.delivered.orders ? groups.delivered.net / groups.delivered.orders : null,
    groups,
    /** Tỷ lệ theo "Cách tính" (điền bởi annotateRates; app và bot đọc thẳng). */
    rate: null as number | null, rateTop: null as number | null, rateDen: null as number | null, returnRatio: null as number | null, cancelRatio: null as number | null,
    /** Mẫu số tỷ lệ chốt khi lọc nhóm đơn (điền bởi withRateBase); không lọc thì bỏ trống, dùng orders / assignedOrders. */
    rateOrders: undefined as number | undefined, rateAssigned: undefined as number | undefined,
  };
}
export type Metrics = ReturnType<typeof toMetrics>;

const bucketOf = (groupBy: 'day' | 'week' | 'month') =>
  groupBy === 'month' ? 'substr(day,1,7)'
    : groupBy === 'week' ? "date(day,'-' || ((strftime('%w',day)+6)%7) || ' days')"
    : 'day';

/** Chỉ tính vài phần của một kỳ (thẻ nhóm đơn trong một lượt, segmentCardsReport): tổng luôn có; phần không xin thì không chạy câu SQL,
 *  trả mảng rỗng. Phần được tính dùng đúng câu SQL của bản đủ nên số không đổi. */
type PeriodParts = { byEmployee?: boolean; byProduct?: boolean };

async function computePeriod(
  posIds: string[], start: string, end: string, groupBy: 'day' | 'week' | 'month', employeeIds: string[], team: Team = 'all', filters: OrderFilters = EMPTY_ORDER_FILTERS,
  cutoffUtc: string | null = null, unit: HrUnit | null = null, noCustomers = false, only: PeriodParts | null = null,
) {
  const db = env.DB;
  const posPlaceholders = posIds.map(() => '?').join(',');
  // Chỉ người được tính doanh số (tên có hậu tố MKT / CSKH / SALE, lib/team.ts); đơn chưa có người bán vẫn giữ.
  const employeeFilter = (employeeIds.length ? ` AND seller_id IN (${employeeIds.map(() => '?').join(',')})` : '') + teamFilter('seller_id', team, true, unit) + countedFilter('seller_id');
  const where = `pos_id IN (${posPlaceholders}) AND day>=? AND day<=?${employeeFilter}`;
  const binds = [...posIds, start, end, ...employeeIds];
  // cutoffUtc: dùng bảng tính sẵn cho ngày đủ khi phù hợp, chỉ ngày cuối đọc đơn gốc tới cùng mốc giờ.
  const { startUtc, endUtc } = cutoffUtc ? { startUtc: vnRangeUtc(start, end).startUtc, endUtc: cutoffUtc } : vnRangeUtc(start, end);
  const rawFilter = orderFilterSql(filters, team, 'raw_pos_orders');
  const narrowed = filters.productSegment !== 'all' || team === 'cskh' || !filters.status.isDefault;
  // Bảng tính sẵn chỉ dùng khi đã dựng lại theo ngày tạo đơn (revenueStatsReady); chưa xong thì mọi số tính từ đơn gốc, không trộn hai cách.
  const segmentReady = await segmentStatsReady(db);
  const base = cutoffUtc && filters.status.isDefault && segmentReady ? { start, lastDay: end, lastDayStartUtc: vnRangeUtc(end, end).startUtc } : null;
  const read = { start, end, ready: segmentReady };
  const virtual = segmentedStats(posIds, startUtc, endUtc, team, filters, employeeIds, base, unit, read);
  const totals = segmentedStats(posIds, startUtc, endUtc, team, filters, employeeIds, base, unit, { ...read, withProducts: false });
  const filtered = narrowed || !!cutoffUtc || !segmentReady;
  const sellerProductReady = (!filtered || (!!base && !narrowed)) && await sellerProductStatsReady(db);
  // Kỳ so sánh cắt giờ (tốc độ bước 1, anh Vũ duyệt 08/12/2026): sản phẩm của các ngày đủ đọc sổ theo người bán, chỉ ngày cuối
  // (tới cùng mốc giờ) đọc đơn gốc, thay vì quét đơn gốc + dòng hàng cả kỳ. Số giữ nguyên (test toc-do-buoc-1 đối chiếu hai đường).
  const productBase = !!base && !narrowed && sellerProductReady;
  const lastDayProducts = productBase ? segmentedStats(posIds, base.lastDayStartUtc, endUtc, team, filters, employeeIds, null, unit, null) : null;
  const fullDays = `pos_id IN (${posPlaceholders}) AND day>=? AND day<?${employeeFilter}`;
  const stats = (sql: string) => {
    const useRaw = filtered;
    return { bind: (...args: (string | number)[]) => db.prepare((useRaw ? totals.sql : '') + sql).bind(...(useRaw ? totals.binds : []), ...args) };
  };
  // Số khách: SĐT khác nhau của đơn tạo trong kỳ (all) và của đơn chốt tạo trong kỳ (closed).
  const customerWhere = `pos_id IN (${posPlaceholders}) AND phone IS NOT NULL AND phone<>'' AND status_code<>7${employeeFilter}${rawFilter.sql}`;
  const customerBinds = [...posIds, ...employeeIds, ...rawFilter.binds];
  // Số khách tuần này / tháng này (sổ đêm, cách C' 06/12/2026): tập tính sẵn + SĐT có đơn đổi từ lúc dựng, ra đúng số đếm đơn gốc.
  // Có lọc người / chi nhánh / nhóm hàng / trạng thái, kỳ khác, hoặc tập chưa dùng được thì đếm đơn gốc như trước.
  const plain = !cutoffUtc && !employeeIds.length && !unit && rawFilter.sql === '' && filters.status.isDefault;
  // noCustomers (Xu hướng 30 ngày ở Điều hành, 07/12/2026): không đếm SĐT, số khách để trống (null), các số khác giữ nguyên.
  const fastCustomers = noCustomers || only ? new Map<string, { all: number; closed: number }>() : plain ? await khachKyCounts(db, { posIds, start, end, team, plain }) : null;
  const none = db.prepare('SELECT NULL AS pos_id WHERE 0');
  // only: câu của phần không xin thay bằng câu rỗng (giữ đủ 9 vị trí của batch).
  const part = (wanted: boolean | undefined, statement: () => D1PreparedStatement) => only && !wanted ? none : statement();
  const [total, byPos, series, byEmployee, byEmployeePos, byProduct, customers, closedCustomers, employeeSeries] = await db.batch([
    stats(`SELECT ${sumColumns} FROM stats_daily WHERE ${where}`).bind(...binds),
    part(false, () => stats(`SELECT pos_id, ${sumColumns} FROM stats_daily WHERE ${where} GROUP BY pos_id`).bind(...binds)),
    part(false, () => stats(`SELECT ${bucketOf(groupBy)} AS bucket, pos_id, ${sumColumns} FROM stats_daily WHERE ${where} GROUP BY bucket, pos_id ORDER BY bucket`).bind(...binds)),
    part(only?.byEmployee, () => stats(`SELECT seller_id, ${sumColumns} FROM stats_daily WHERE ${where} GROUP BY seller_id ORDER BY closed_net DESC LIMIT 150`).bind(...binds)),
    // Nhân viên × POS: mỗi POS chỉ có số của nhân viên POS đó (yêu cầu 19/09/2026).
    part(false, () => stats(`SELECT pos_id, seller_id, ${sumColumns} FROM stats_daily WHERE ${where} GROUP BY pos_id, seller_id ORDER BY closed_net DESC LIMIT 600`).bind(...binds)),
    // Sản phẩm chỉ tính đơn của người được tính doanh số (cùng tổng phía trên): bảng tính sẵn theo người bán khi đã điền đủ lịch sử,
    // chưa đủ thì đọc đơn gốc (bảng stats_daily_product không có người bán).
    part(only?.byProduct, () => lastDayProducts
      ? db.prepare(lastDayProducts.sql + `SELECT pos_id, product_id, MAX(name) AS name, ${sumProductColumns} FROM (
          SELECT pos_id, product_id, name, ${PRODUCT_COLUMNS.join(',')} FROM stats_daily_seller_product WHERE ${fullDays}
          UNION ALL SELECT pos_id, product_id, name, ${PRODUCT_COLUMNS.join(',')} FROM stats_daily_product) GROUP BY pos_id, product_id ORDER BY closed_total DESC LIMIT 200`)
        .bind(...lastDayProducts.binds, ...posIds, start, end, ...employeeIds)
      : !filtered && sellerProductReady
      ? db.prepare(`SELECT pos_id, product_id, MAX(name) AS name, ${sumProductColumns} FROM stats_daily_seller_product WHERE ${where} GROUP BY pos_id, product_id ORDER BY closed_total DESC LIMIT 200`).bind(...binds)
      : db.prepare(virtual.sql + `SELECT pos_id, product_id, MAX(name) AS name, ${sumProductColumns} FROM stats_daily_product WHERE pos_id IN (${posPlaceholders}) AND day>=? AND day<=? GROUP BY pos_id, product_id ORDER BY closed_total DESC LIMIT 200`).bind(...virtual.binds, ...posIds, start, end)),
    // Số khách: đếm SĐT khác nhau trong kỳ (đọc bảng đơn theo index pos_id+created_at).
    fastCustomers ? none : db.prepare(`SELECT pos_id, COUNT(DISTINCT phone) AS all_customers FROM raw_pos_orders WHERE ${customerWhere} AND created_at>=? AND created_at<? GROUP BY pos_id`)
      .bind(...customerBinds, startUtc, endUtc),
    fastCustomers ? none : db.prepare(`SELECT pos_id, COUNT(DISTINCT phone) AS closed_customers FROM raw_pos_orders WHERE ${customerWhere} AND ${closedWhere(filters)} AND ${closedDate(filters)}>=? AND ${closedDate(filters)}<? GROUP BY pos_id`)
      .bind(...customerBinds, startUtc, endUtc),
    // Chuỗi theo nhân viên × ngày (cho sparkline so sánh nhân viên).
    part(false, () => stats(`SELECT seller_id, day, SUM(closed_orders) AS closed_orders, SUM(assigned_orders) AS assigned_orders, SUM(closed_net) AS closed_net FROM stats_daily WHERE ${where} GROUP BY seller_id, day`).bind(...binds)),
  ]);
  const closedMap = new Map((closedCustomers.results as Row[]).map((r) => [String(r.pos_id), Number(r.closed_customers)]));
  const customerMap = new Map<string, { all: number; closed: number }>();
  for (const r of customers.results as Row[]) customerMap.set(String(r.pos_id), { all: Number(r.all_customers), closed: closedMap.get(String(r.pos_id)) ?? 0 });
  for (const [posId, closed] of closedMap) if (!customerMap.has(posId)) customerMap.set(posId, { all: 0, closed });
  if (fastCustomers) for (const [posId, c] of fastCustomers) customerMap.set(posId, c);
  const totalCustomers = [...customerMap.values()].reduce((a, c) => ({ all: a.all + c.all, closed: a.closed + c.closed }), { all: 0, closed: 0 });
  return {
    period: { start, end },
    total: toMetrics((total.results[0] as Row) ?? null, noCustomers ? undefined : totalCustomers),
    byPos: (byPos.results as Row[]).map((r) => ({ posId: String(r.pos_id), ...toMetrics(r, noCustomers ? undefined : customerMap.get(String(r.pos_id)) ?? { all: 0, closed: 0 }) })),
    series: (series.results as Row[]).map((r) => ({ bucket: String(r.bucket), posId: String(r.pos_id), ...toMetrics(r) })),
    byEmployee: (byEmployee.results as Row[]).map((r) => ({ sellerId: String(r.seller_id ?? ''), ...toMetrics(r) })),
    byEmployeePos: (byEmployeePos.results as Row[]).map((r) => ({ posId: String(r.pos_id), sellerId: String(r.seller_id ?? ''), ...toMetrics(r) })),
    byEmployeeDay: (employeeSeries.results as Row[]).map((r) => ({ sellerId: String(r.seller_id ?? ''), day: String(r.day), closedOrders: Number(r.closed_orders), assignedOrders: Number(r.assigned_orders), closedNet: Number(r.closed_net) })),
    byProduct: (byProduct.results as Row[]).map((r) => ({
      posId: String(r.pos_id), productId: String(r.product_id ?? ''), itemName: String(r.name ?? ''),
      orders: Number(r.orders), quantity: Number(r.quantity), total: Number(r.total),
      closedQuantity: Number(r.closed_quantity), closedTotal: Number(r.closed_total),
      deliveredQuantity: Number(r.delivered_quantity), deliveredTotal: Number(r.delivered_total),
      returnedQuantity: Number(r.returned_quantity),
    })),
  };
}


/** Một kỳ của một phạm vi. Đi qua sharedPeriod (lib/reports/period-share.ts): các lượt xin cùng kỳ bằng URL viết khác nhau, và lượt làm nóng,
 *  dùng chung một lần tính. Khoá gồm đủ tham số và phạm vi người xem (khoaPhamVi); mỗi nơi gọi nhận bản sao riêng. */
function periodReport(...args: Parameters<typeof computePeriod>) {
  const [posIds, start, end, groupBy, employeeIds, team = 'all', filters = EMPTY_ORDER_FILTERS, cutoffUtc = null, unit = null, noCustomers = false, only = null] = args;
  const key = JSON.stringify([posIds, start, end, groupBy, employeeIds, team, filters, cutoffUtc, unit, noCustomers, only, khoaPhamVi()]);
  return sharedPeriod(env.DB, key, () => computePeriod(...args));
}

type PeriodReport = Awaited<ReturnType<typeof periodReport>>;
/** Lọc nhóm đơn (Gentadox, SK + GK): tỷ lệ chốt = đơn lên trong kỳ đã chốt thuộc nhóm ÷ MỌI đơn lên cùng phạm vi (POS, NV, ngày),
 *  giống bảng "Chốt theo nhóm sản phẩm". Đơn mới lên chưa có sản phẩm nên đếm "đơn lên của nhóm" gần như chỉ còn đơn đã chốt → 100%. */
function withRateBase(report: PeriodReport, base: PeriodReport) {
  const set = (m: Metrics, b: Metrics | undefined) => { m.rateOrders = b?.orders ?? m.orders; m.rateAssigned = b?.assignedOrders ?? m.assignedOrders; };
  set(report.total, base.total);
  const byPos = new Map(base.byPos.map((r) => [r.posId, r]));
  report.byPos.forEach((r) => set(r, byPos.get(r.posId)));
  const byEmp = new Map(base.byEmployee.map((r) => [r.sellerId, r]));
  report.byEmployee.forEach((r) => set(r, byEmp.get(r.sellerId)));
  const byEmpPos = new Map(base.byEmployeePos.map((r) => [`${r.posId}:${r.sellerId}`, r]));
  report.byEmployeePos.forEach((r) => set(r, byEmpPos.get(`${r.posId}:${r.sellerId}`)));
  const series = new Map(base.series.map((r) => [`${r.bucket}:${r.posId}`, r]));
  report.series.forEach((r) => set(r, series.get(`${r.bucket}:${r.posId}`)));
  return report;
}

export type OverviewOptions = {
  posIds: string[]; start: string; end: string; groupBy?: 'day' | 'week' | 'month'; employeeIds?: string[]; team?: Team;
  filters?: OrderFilters;
  /** Một team bên web nhân sự (lib/hr-unit.ts): lọc người bán theo team đó thay cho cả bộ phận `team`. */
  unit?: HrUnit | null;
  compare?: 'none' | 'previous' | 'year' | { start: string; end: string };
  /** Không đếm số khách (SĐT khác nhau trên đơn gốc): số khách để trống. Cho lời gọi chỉ cần chuỗi theo ngày (?customers=0). */
  noCustomers?: boolean;
};

/** Kỳ so sánh của một báo cáo (cắt giờ khi kỳ đang xem có hôm nay); dùng chung cho bản đủ và bản thẻ nhóm đơn. */
function compareWindowOf(options: OverviewOptions) {
  const compare = options.compare ?? 'none';
  const compareRange = compare === 'none' ? null : typeof compare === 'string' ? comparePeriod(options.start, options.end, compare) : compare;
  return compareRange ? compareWindow(options.end, compareRange) : null;
}
const employeeName = (names: Map<string, string>, sellerId: string) => sellerId ? names.get(sellerId) ?? `NV ${sellerId.slice(0, 8)}` : 'Chưa gán người bán';
const productName = (names: Map<string, string>, r: { posId: string; productId: string; itemName: string }) => names.get(`${r.posId}:${r.productId}`) || r.itemName || 'Sản phẩm không tên';
const NAMES_SQL = 'SELECT user_id,name,department,sale_group FROM pos_users WHERE name<>\'\'';
const productNamesSql = (posIds: string[]) => `SELECT pos_id,product_id,MAX(product_name) AS name FROM pos_products WHERE pos_id IN (${posIds.map(() => '?').join(',')}) GROUP BY pos_id,product_id`;

export async function overviewReport(options: OverviewOptions) {
  await ensureStatsSchema(env.DB);
  const posIds = options.posIds.length ? options.posIds : POS.map((p) => p.id);
  const { start, end } = options;
  const groupBy = options.groupBy ?? 'day';
  const employeeIds = options.employeeIds ?? [];
  const cmpWindow = compareWindowOf(options);
  const comparePeriodRange = cmpWindow ? { start: cmpWindow.start, end: cmpWindow.end, cutoff: cmpWindow.cutoff } : null;
  // Đang lọc nhóm đơn: tính thêm bản "mọi sản phẩm" cùng phạm vi để làm mẫu số tỷ lệ chốt (xem withRateBase).
  const grouped = !!options.filters && options.filters.productSegment !== 'all';
  const allProducts = grouped ? { ...options.filters!, productSegment: 'all' as const } : undefined;
  const unit = options.unit ?? null;
  const noCustomers = !!options.noCustomers;
  const now = (f: OrderFilters | undefined) => periodReport(posIds, start, end, groupBy, employeeIds, options.team ?? 'all', f, null, unit, noCustomers);
  const before = (f: OrderFilters | undefined) => cmpWindow
    ? periodReport(posIds, cmpWindow.start, cmpWindow.end, groupBy, employeeIds, options.team ?? 'all', f, cmpWindow.cutoff ? cmpWindow.endUtc : null, unit, noCustomers) : null;
  const [currentRaw, previousRaw, currentBase, previousBase, shops, names, products, left, nightCheck] = await Promise.all([
    now(options.filters),
    before(options.filters),
    grouped ? now(allProducts) : null,
    grouped ? before(allProducts) : null,
    env.DB.prepare(`SELECT id,shop_id,status,last_sync_at,history_start,cursor,enabled,last_error FROM pos_shops WHERE id IN (${posIds.map(() => '?').join(',')})`)
      .bind(...posIds).all<{ id: string; shop_id: string | null; status: string; last_sync_at: string | null; history_start: string | null; cursor: string | null; enabled: number; last_error: string | null }>(),
    env.DB.prepare(NAMES_SQL).all<{ user_id: string; name: string; department: string | null; sale_group: string | null }>(),
    env.DB.prepare(productNamesSql(posIds)).bind(...posIds).all<{ pos_id: string; product_id: string; name: string }>(),
    env.DB.prepare(HIDDEN_STAFF_SQL).all<{ user_id: string }>(),
    // Đối chiếu với đơn gốc: đọc kết quả lần chạy đêm gần nhất (sổ đêm 06/12/2026), không đếm lại đơn gốc mỗi lần mở trang.
    readDoiChieuDem(env.DB),
  ]);
  // Người đã nghỉ theo web nhân sự hoặc đã bị xoá khỏi mọi POS (02/11/2026): không hiện trong bảng theo nhân viên (tổng của cửa hàng vẫn giữ nguyên).
  const gone = new Set(left.results.map((r) => r.user_id));
  const current = currentBase ? withRateBase(currentRaw, currentBase) : currentRaw;
  const previous = previousRaw && previousBase ? withRateBase(previousRaw, previousBase) : previousRaw;
  const allTotal = (currentBase ?? currentRaw).total;
  const filters = options.filters ?? EMPTY_ORDER_FILTERS;
  const { startUtc, endUtc } = vnRangeUtc(start, end);
  const summaryReady = await segmentStatsReady(env.DB);
  const querySummary = (f: OrderFilters, team = options.team ?? 'all', group = '') => {
    const v = segmentedStats(posIds, startUtc, endUtc, team, f, employeeIds, null, unit, { start, end, ready: summaryReady, withProducts: false });
    return env.DB.prepare(v.sql + `SELECT ${group ? `COALESCE(${originMarketer('stats_daily')},'') AS marketer_id,` : ''}${sumColumns} FROM stats_daily ${group}`).bind(...v.binds);
  };
  const segs = segmentsFor(posIds);
  const [productSummaries, originSummary] = await Promise.all([
    options.team === 'sale' ? env.DB.batch(segs.map(productSegment => querySummary({ ...filters, productSegment }))) : null,
    options.team === 'cskh' ? querySummary({ ...filters, orderOrigin: 'all', marketerId: '' }, 'cskh', 'GROUP BY 1').all<Row>() : null,
  ]);
  const nameMap = new Map(names.results.map((r) => [r.user_id, r.name]));
  const deptMap = new Map(names.results.filter((r) => r.department).map((r) => [r.user_id, r.department!]));
  const groupMap = new Map(names.results.filter((r) => r.sale_group).map((r) => [r.user_id, r.sale_group!]));
  const productMap = new Map(products.results.map((r) => [`${r.pos_id}:${r.product_id}`, r.name]));
  const withNames = (report: Awaited<ReturnType<typeof periodReport>>) => ({
    ...report,
    byEmployee: report.byEmployee.filter((r) => !gone.has(r.sellerId)).map((r) => ({
      ...r, name: employeeName(nameMap, r.sellerId),
      department: deptMap.get(r.sellerId) ?? null, saleGroup: groupMap.get(r.sellerId) ?? null,
    })),
    byEmployeePos: report.byEmployeePos.filter((r) => !gone.has(r.sellerId)).map((r) => ({
      ...r, name: employeeName(nameMap, r.sellerId),
      department: deptMap.get(r.sellerId) ?? null, saleGroup: groupMap.get(r.sellerId) ?? null,
    })),
    byProduct: report.byProduct.map((r) => ({ ...r, name: productName(productMap, r) })),
  });
  return {

    filters,
    productSegments: productSummaries ? productSummaries.map((r, i) => {
      const m = toMetrics(r.results[0] as Row ?? null);
      m.rateOrders = allTotal.orders; m.rateAssigned = allTotal.assignedOrders;
      return { key: segs[i], ...m };
    }) : [],
    origins: originSummary ? originSummary.results.map(r => ({ marketerId: String(r.marketer_id ?? ''), marketerName: r.marketer_id ? nameMap.get(String(r.marketer_id)) ?? `MKT ${r.marketer_id}` : 'Tự ups', ...toMetrics(r) })) : [],
    generatedAt: new Date().toISOString(),
    timezone: 'Asia/Ho_Chi_Minh',
    groupBy,
    comparePeriod: comparePeriodRange,
    pos: POS.filter((p) => posIds.includes(p.id)).map((p) => {
      const shop = shops.results.find((s) => s.id === p.id);
      const cursor = parseCursor(shop?.cursor ?? null);
      return {
        id: p.id, name: p.name, connected: !!shop?.shop_id, status: shop?.status ?? 'pending',
        syncedAt: shop?.last_sync_at ?? null, historyStart: shop?.history_start ?? null,
        backfillDone: !!cursor?.completed, backfillMonth: cursor?.month ?? null, lastError: shop?.last_error ?? null,
      };
    }),
    syncedAt: shops.results.map((s) => s.last_sync_at).filter(Boolean).sort((a, b) => String(a).localeCompare(String(b)))[0] ?? null,
    current: withNames(current),
    nightCheck,
    compare: previous ? withNames(previous) : null,
    departments: [...new Set(names.results.map((r) => r.department).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'vi')),
    definitions: {
      basis: 'Giờ Việt Nam. Đơn tạo mới và các nhóm trạng thái tính theo ngày tạo đơn (trạng thái hiện tại lúc đồng bộ).',
      closed: 'Đơn chốt, Doanh thu, SL bán thực, Số khách xếp theo NGÀY TẠO ĐƠN (từ 27/11/2026): gồm mọi đơn tạo trong kỳ nay ở Chờ xác nhận trở đi (đã xác nhận, đóng gói, chờ chuyển, đang giao, đã nhận, kể cả hoàn). Đơn mới, Hủy, Xóa không tính. Đơn tạo hôm trước, chốt hôm sau vẫn tính cho ngày tạo, nên số các ngày đã qua có thể đổi khi đơn được chốt hoặc hủy muộn.',
      received: 'Doanh thu đã nhận = trong chính các đơn tính doanh thu (cùng kỳ theo ngày tạo, cùng bộ lọc), tổng tiền các đơn đang ở Đã nhận hoặc Đã thu tiền. Luôn không vượt doanh thu; % đã nhận = DT đã nhận ÷ doanh thu.',
      revenue: 'Doanh thu = tổng tiền đơn chốt sau khi trừ giảm giá / quà tặng (chưa gồm phí vận chuyển). GTTB = doanh thu ÷ đơn chốt.',
      quantity: 'SL bán thực = tổng số lượng sản phẩm trong đơn chốt. Số khách = số SĐT khác nhau có đơn chốt.',
      segments: SEGMENT_RULE_TEXT,
      origin: 'Chỉ áp dụng CSKH: ô Marketer ghi nhân viên MKT = từ MKT; để trống hoặc ghi người khác = tự ups. Lọc nguồn và người MKT áp dụng đồng thời cho mọi chỉ số, bảng, biểu đồ và kỳ so sánh trong báo cáo.',
      overviewRate: 'Tỷ lệ chốt tổng quan = đơn tạo trong kỳ đã chốt ÷ đơn tạo mới trong kỳ (cả hai theo ngày tạo đơn, không vượt 100%). Không có đơn tạo mới thì tỷ lệ để trống.',
      rate: 'Tỷ lệ chốt nhân viên = đơn chốt trong kỳ ÷ đơn chia trong kỳ (đơn được giao cho nhân viên đó theo thời điểm giao người bán).',
      groups: 'Mới: 0,17 · Đã xác nhận/đang xử lý: 1,8,9,11,12,13,20 · Đang giao: 2 · Giao thành công: 3,16 · Hoàn: 4,5,15 · Hủy: 6 · Xóa: 7.',
    },
  };
}
export type OverviewReport = Awaited<ReturnType<typeof overviewReport>>;

/** Các thẻ nhóm đơn của Tổng quan Sale trong MỘT lượt (26/12/2026; dạng trả về ở lib/reports/segment-cards.ts).
 *  Mỗi thẻ chỉ chạy đúng phần khối thẻ hiện: tổng + theo nhân viên của kỳ đang xem (thẻ Khác thêm món bán ra) và tổng của kỳ so sánh.
 *  Bỏ hẳn phần bản đủ tính mà khối thẻ không dùng: bản "mọi sản phẩm" làm mẫu số tỷ lệ chốt (giống nhau ở cả 7 thẻ), theo POS, theo ngày,
 *  nhân viên × POS, số khách, tóm tắt 7 thẻ. Cùng hàm periodReport, cùng câu SQL với overviewReport nên số từng thẻ không đổi
 *  (tests/the-nhom-don-mot-luot.test.ts đối chiếu từng thẻ với bản đủ). */
export async function segmentCardsReport(options: OverviewOptions): Promise<SegmentCards> {
  await ensureStatsSchema(env.DB);
  const posIds = options.posIds.length ? options.posIds : POS.map((p) => p.id);
  const { start, end } = options;
  const employeeIds = options.employeeIds ?? [];
  const team = options.team ?? 'all', unit = options.unit ?? null;
  const filters = options.filters ?? EMPTY_ORDER_FILTERS;
  const cmpWindow = compareWindowOf(options);
  const segs = segmentsFor(posIds);
  const of = (productSegment: SegmentKey) => ({ ...filters, productSegment });
  const now = (seg: SegmentKey) => periodReport(posIds, start, end, 'day', employeeIds, team, of(seg), null, unit, true, { byEmployee: true, byProduct: seg === 'khac' });
  const before = async (seg: SegmentKey) => cmpWindow
    ? periodReport(posIds, cmpWindow.start, cmpWindow.end, 'day', employeeIds, team, of(seg), cmpWindow.cutoff ? cmpWindow.endUtc : null, unit, true, {}) : null;
  const [names, products, left, current, previous] = await Promise.all([
    env.DB.prepare(NAMES_SQL).all<{ user_id: string; name: string }>(),
    segs.includes('khac') ? env.DB.prepare(productNamesSql(posIds)).bind(...posIds).all<{ pos_id: string; product_id: string; name: string }>() : null,
    env.DB.prepare(HIDDEN_STAFF_SQL).all<{ user_id: string }>(),
    Promise.all(segs.map(now)),
    Promise.all(segs.map(before)),
  ]);
  // Người đã nghỉ / đã bị xoá khỏi mọi POS không hiện trong bảng theo nhân viên, như bản đủ.
  const gone = new Set(left.results.map((r) => r.user_id));
  const nameMap = new Map(names.results.map((r) => [r.user_id, r.name]));
  const productMap = new Map((products?.results ?? []).map((r) => [`${r.pos_id}:${r.product_id}`, r.name]));
  return {
    generatedAt: new Date().toISOString(),
    cards: segs.map((key, i) => slimSegmentCard(key, {
      total: current[i].total,
      byEmployee: current[i].byEmployee.filter((r) => !gone.has(r.sellerId)).map((r) => ({ ...r, name: employeeName(nameMap, r.sellerId) })),
      byProduct: current[i].byProduct.map((r) => ({ ...r, name: productName(productMap, r) })),
    }, previous[i])),
  };
}
