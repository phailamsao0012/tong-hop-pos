import { thuHepLens } from '@/lib/reports/loc-ids';
import { lensOrders } from '@/lib/reports/lens-orders';
import { segmentCombos } from '@/lib/reports/segment-combos';
import { segmentSellerProducts } from '@/lib/reports/segment-seller-products';
import { longOrNow } from '@/lib/ops/long-response';
import { resolveScopeLens, lensDatabase, withLocLens } from '@/lib/shared/scope-filter';
import { LOC_MAX_DAYS, locTooLong, parseLoc } from '@/lib/shared/loc-filter';
import { packedBySeller, packedOrderPage } from '@/lib/reports/sale-packed';
import { parseOrderFilters } from '@/lib/pancake/order-segments';
import { parseTeam } from '@/lib/teams/team';
import { env } from 'cloudflare:workers';
import { forecastTargetAllowed, monthForecast, type MonthForecast } from '@/lib/kpi/forecast';
import { resolveBranchUnit as resolveHrUnit } from '@/lib/shared/scope-filter';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { overviewReport, segmentCardsReport } from '@/lib/reports/overview-report';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE, todayVn } from '@/lib/shared/report-time';
import { parseMetricSettings } from '@/lib/reports/metrics';
import { annotateRates } from '@/lib/reports/overview-rates';
import { hideCskhAssigned, lensSegmentCards, overviewBranches, overviewForecastTarget } from '@/lib/reports/overview-api';
import { heavyQuery } from '@/lib/shared/heavy-query';
import { nhanVienTheoNgay } from '@/lib/reports/nhan-vien-ngay';
import { tongQuanTheoGio } from '@/lib/reports/theo-gio';
import { soCskh, xemSoCskh } from '@/lib/reports/so-cskh';
import { CAU_QUA_DAI, kyQuaDai } from '@/lib/shared/xuat-theo-ngay';

// Thẻ nhóm đơn (?productSegment=…): mỗi lượt quét đơn gốc ~0,7 s. Chạy trên luồng đọc nặng của PC (2 luồng riêng) để không chiếm hết
// luồng thường, các ô nhẹ (cskh-badge, sale-nguon) không phải xếp hàng (Đầu não đo 09/12/2026 8h52: 16 lượt overview trong 1 phút làm
// ô nhẹ lên ~3,9 s). Số liệu không đổi.
// Từ 26/12/2026 khối thẻ của Tổng quan Sale gọi MỘT lượt ?segmentCards=1 thay cho mỗi thẻ một lượt (7 lượt cùng lúc xếp hàng ~8 giây trên
// 2 luồng nặng); lượt này cũng đi luồng nặng vì kỳ so sánh và thẻ Khác còn đọc đơn gốc. ?productSegment=… chỉ còn khi mở chi tiết một thẻ.
export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const seg = params.get('productSegment');
  // Bộ lọc Bao gồm / Loại trừ (việc 3, 09/12/2026): mọi số tính lại từ đơn gốc nên cũng đi luồng nặng.
  return (seg && seg !== 'all') || params.get('loc') || params.get('segmentCards') === '1' || params.get('theoNgay') === '1' ? heavyQuery(() => overviewGet(request)) : overviewGet(request);
}

async function overviewGet(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized('Đăng nhập để xem báo cáo.');
  const params = new URL(request.url).searchParams;
  if (params.get('branches') === '1') {
    return Response.json(await overviewBranches(user.team), { headers: { 'Cache-Control': 'private, no-store' } });
  }
  const start = params.get('start') ?? '';
  const end = params.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end)
    return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
  const validPos = new Set<string>(POS.map((p) => p.id));
  const requested = (params.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !validPos.has(id)))
    return Response.json({ error: 'Bộ lọc POS không hợp lệ.' }, { status: 400 });
  const employeeIds = (params.get('employeeIds') ?? '').split(',').filter(Boolean).slice(0, 50);
  const groupBy = (['day', 'week', 'month'] as const).find((g) => g === params.get('groupBy')) ?? 'day';
  const compareParam = params.get('compare') ?? 'none';
  let compare: 'none' | 'previous' | 'year' | { start: string; end: string } = 'none';
  if (compareParam === 'previous' || compareParam === 'year') compare = compareParam;
  else if (compareParam === 'custom') {
    const cs = params.get('cstart') ?? '', ce = params.get('cend') ?? '';
    if (!DATE_RE.test(cs) || !DATE_RE.test(ce) || cs > ce)
      return Response.json({ error: 'Kỳ so sánh không hợp lệ.' }, { status: 400 });
    compare = { start: cs, end: ce };
  }
  // ?hrTeam=<mã team web nhân sự>: team đó thuộc bộ phận nào thì báo cáo đi theo bộ phận đó (che đơn chia CSKH, lọc nguồn đơn CSKH…).
  const scope = await resolveHrUnit(params, parseTeam(params.get('team')));
  if (scope instanceof Response) return scope;
  const { team, unit } = scope;
  const mktLens = await resolveScopeLens(env.DB, params);
  if (mktLens instanceof Response) return mktLens;
  const loc = parseLoc(params.get('loc'));
  if (!Array.isArray(loc)) return Response.json({ error: loc.error }, { status: 400 });
  if (loc.length && locTooLong(start, end))
    return Response.json({ error: `Bộ lọc bao gồm / loại trừ: chọn kỳ ngắn hơn (tối đa ${LOC_MAX_DAYS} ngày).` }, { status: 400 });
  // Có bộ lọc thì đi đường "lọc đơn gốc" như lọc team MKT (lensOrders): bảng tính sẵn theo ngày không có các trường này.
  const lens = withLocLens(mktLens, loc);
  const db = lensDatabase(env.DB, lens);
  const packedOpts = { posIds: requested.length ? requested : POS.map((p) => p.id), start, end,
    scope: { unit, employeeIds, filters: parseOrderFilters(params, team) } };
  // ?theoNgay=1: từng người × POS × ngày cho nút "Xuất theo ngày" (29/12/2026). Cùng phạm vi, bộ lọc và quyền xem đơn chia như số overview.
  if (params.get('theoNgay') === '1') {
    if (kyQuaDai(start, end)) return Response.json({ error: CAU_QUA_DAI }, { status: 400 });
    const rows = await nhanVienTheoNgay(db, { posIds: packedOpts.posIds, start, end, employeeIds, team, unit, filters: parseOrderFilters(params, team) }, !!lens, user.role === 'owner' || user.role === 'director');
    return Response.json({ rows }, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  // ?soNguon=1: số điện thoại CSKH được giao, tách Từ Marketing và tự upsell, cho khối "Từ Marketing và Tự upsell" (30/12/2026).
  if (params.get('soNguon') === '1') {
    if (team !== 'cskh' || !xemSoCskh(user.role)) return Response.json({ so: null }, { headers: { 'Cache-Control': 'private, no-store' } });
    const soOpts = { posIds: packedOpts.posIds, start, end, employeeIds, unit, filters: parseOrderFilters(params, team) };
    return longOrNow(request, user.userId, start, end, async () => ({ status: 200, body: { so: await soCskh(db, soOpts) } }));
  }
  if (team === 'sale' && params.get('packed') === '1') {
    const page = Math.min(100000, Math.max(0, Math.floor(Number(params.get('page')) || 0)));
    const rows = await packedOrderPage(db, packedOpts, page);
    return Response.json({ orders: rows.slice(0, 100), more: rows.length > 100 }, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  // ?combos=1: combo thực tế (tổ hợp món trong một đơn chốt) của thẻ đang lọc, cho khung chi tiết thẻ (27/11/2026). Cùng phạm vi và quyền
  // như số overview; kỳ trên 62 ngày tính nền (longOrNow).
  if (params.get('combos') === '1') {
    const comboOpts = { posIds: packedOpts.posIds, start, end, team, unit, employeeIds, filters: parseOrderFilters(params, team), limit: 10 };
    return longOrNow(request, user.userId, start, end, async () => ({ status: 200, body: { combos: await segmentCombos(db, comboOpts) } }));
  }
  // ?sellerProducts=1: sản phẩm trong đơn chốt của thẻ theo từng người bán × POS (rê chuột ô thẻ ở bảng nhân viên, 10/12/2026).
  // Một câu SQL mỗi thẻ, chỉ khi rê lần đầu; cùng phạm vi và quyền như số overview; kỳ trên 62 ngày tính nền.
  if (params.get('sellerProducts') === '1') {
    const spOpts = { posIds: packedOpts.posIds, start, end, team, unit, employeeIds, filters: parseOrderFilters(params, team) };
    return longOrNow(request, user.userId, start, end, async () => ({ status: 200, body: { bySeller: await segmentSellerProducts(db, spOpts) } }));
  }
  // ?customers=0: không đếm số khách (Xu hướng 30 ngày ở Điều hành chỉ dùng chuỗi theo ngày; 07/12/2026).
  const reportOptions = { posIds: requested, start, end, groupBy, employeeIds, compare, team, unit, filters: parseOrderFilters(params, team), noCustomers: params.get('customers') === '0' };
  // ?segmentCards=1: mọi thẻ nhóm đơn của khối thẻ Tổng quan Sale trong một lượt, chỉ các số khối thẻ hiện (doanh thu chốt, đơn chốt, giá trị
  // một đơn; theo nhân viên; thẻ Khác thêm món bán ra; tổng kỳ so sánh). Cùng phạm vi, quyền và bộ lọc như số overview của từng thẻ; không
  // có số đơn chia nên không cần che theo vai trò. Thẻ nào hiện là theo POS đang chọn, ?productSegment trên URL (nếu có) không dùng.
  if (params.get('segmentCards') === '1') {
    const cards = lens ? await lensSegmentCards(env.DB, reportOptions, lens) : await segmentCardsReport(reportOptions);
    return Response.json(cards, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  const packedStaff = team === 'sale' ? await packedBySeller(lens ? lensDatabase(env.DB, await thuHepLens(env.DB, lens, reportOptions)) : db, packedOpts) : undefined;
  const report = lens ? await lensOrders(env.DB, reportOptions, lens) : await overviewReport(reportOptions);
  // ?gio=1, kỳ một ngày: kèm số từng giờ của ngày đó và ngày liền trước cho biểu đồ (30/12/2026). Cùng phạm vi, bộ lọc với số overview.
  const gio = params.get('gio') === '1' && start === end ? await tongQuanTheoGio(db, { posIds: packedOpts.posIds, day: start, employeeIds, team, unit, filters: reportOptions.filters }) : undefined;
  // Đơn chia của CSKH chỉ chủ hệ thống và giám đốc được xem (yêu cầu 19/09/2026): các tài khoản khác không nhận số này từ máy chủ.
  const assignedVisible = user.role === 'owner' || user.role === 'director';
  if (!assignedVisible) hideCskhAssigned(report, team);
  // App iOS/Android đọc thẳng rate / returnRatio / cancelRatio theo tham số rateBase, returnBase trên URL.
  annotateRates(report, parseMetricSettings(params));
  let forecast: MonthForecast | null = null;
  const today = todayVn();
  if (params.get('forecast') === 'month' && team !== 'all'
    && start === today.slice(0, 7) + '-01' && end === today) {
    let target: number | null = null;
    // KPI CSKH và team vẫn chỉ chủ hệ thống được xem. Không chia KPI đầu người theo POS bằng ước lượng.
    const allPos = requested.length === 0 || POS.every((p) => requested.includes(p.id));
    if (allPos && forecastTargetAllowed(user.role)) {
      target = await overviewForecastTarget(team, unit, employeeIds, today, user);
    }
    forecast = monthForecast({ actual: report.current.total.closedNet, start, end, today, target });
  }
  return Response.json({ ...report, ...(gio ? { gio } : {}), ...(packedStaff ? { packedStaff } : {}), ...(params.get('forecast') === 'month' ? { forecast } : {}), assignedVisible, hrTeam: unit && !unit.branchOnly ? { id: unit.id, name: unit.name, dept: unit.dept } : null, hrTeamDropped: scope.dropped }, { headers: { 'Cache-Control': 'private, no-store' } });
}
