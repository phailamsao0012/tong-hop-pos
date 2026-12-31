// Phân quyền: vai trò, danh sách trang, phạm vi POS/nhóm, và cách áp lên từng API (không phụ thuộc runtime Cloudflare).
import { POS } from '@/lib/shared/report-model';
import type { Team } from '@/lib/teams/team';
import type { TeamScope } from '@/lib/teams/web-teams';
import { CA_CONG_TY, LEADER_GET, TICK_THEM, TRANG_SO_CHUNG, MKT_GET, nhanVienDuoc, staffOpen } from '@/lib/auth/staff-paths';

export type Role = 'owner' | 'director' | 'lead' | 'mentor' | 'staff';
export const ROLE_LABELS: Record<Role, string> = { owner: 'Chủ hệ thống', director: 'Giám đốc', lead: 'Trưởng nhóm', mentor: 'Mentor', staff: 'Nhân viên' };
export const parseRole = (v: unknown): Role => v === 'owner' || v === 'admin' ? 'owner' : v === 'director' ? 'director' : v === 'lead' ? 'lead' : v === 'mentor' ? 'mentor' : 'staff';

/** Mọi trang của web (id trùng với View trong dashboard). 'config' chỉ chủ hệ thống. */
export const VIEW_LABELS: Record<string, string> = {
  'ai-ask': 'Hỏi AI',
  mentor: 'Team của tôi',
  'giao-viec': 'Giao việc', 'giao-viec-chat': 'Chat', 'giao-viec-hop': 'Họp', 'giao-viec-zalo': 'Danh bạ Zalo', 'giao-viec-kpi': 'KPI team', 'giao-viec-bao-cao': 'Cài đặt báo cáo',
  tasks: 'Việc của tôi', returns: 'Lý do hoàn',
  center: 'Điều hành', overview: 'Tổng quan POS', shift: 'Trong ngày · chốt nóng',
  'cskh-overview': 'Tổng quan CSKH', 'sale-overview': 'Tổng quan Sale',
  calls: 'Cuộc gọi CSKH', care: 'Khách theo nhân viên', repurchase: 'Mua lại & Upsell', dormant: 'Khách lâu chưa mua',
  origin: 'Tự ups & từ MKT', marketing: 'Tổng quan MKT',
  compare: 'So sánh nhân viên', batches: 'Data được cấp', pipeline: 'Vận hành đơn', 'van-don': 'Vận đơn',
  customers: 'Hồ sơ khách hàng', monthly: 'Báo cáo cuối tháng', custom: 'Báo cáo tùy chỉnh', 'raw-orders': 'Đơn nguồn Pancake POS',
  recruit: 'Tuyển dụng', 'cskh-analytics': 'Phân tích CSKH', 'sale-analytics': 'Phân tích Sale', 'sale-quality': 'Chất lượng khách Sale', 'ly-do-chot': 'Lý do không chốt', 'mkt-roas': 'Chi phí & ROAS', 'customer360': 'Khách hàng 360', products: 'Sản phẩm',
  'sale-teams': 'Sale theo team', 'cskh-teams': 'CSKH theo team', uncounted: 'Doanh thu ngoài hậu tố',
  voucher: 'Voucher giấy',
};
export const ALL_VIEWS = Object.keys(VIEW_LABELS);

export type Access = {
  role: Role;
  /** null = mọi trang (chủ hệ thống). */
  views: string[] | null;
  /** null = mọi POS. */
  posIds: string[] | null;
  team: Team;
  /** Mentor / Leader được gán ở Cài đặt → Team: chỉ xem người trong các team này, chỉ trang của bộ phận đó. Không có = quyền cũ. */
  teamScope?: TeamScope | null;
  /** Mọi mã người trên POS tài khoản được xem (nhân viên: chính mình; Mentor / Leader: team và mình). Có teamScope thì mã gửi lên ngoài danh sách bị từ chối. */
  nguoiXem?: string[];
};

/** Trang theo bộ phận cho Mentor / Leader (anh Vũ 31/10/2026: "mentor hay lead của cskh chỉ xem đc mục cskh, tương tự với sale"). */
export const DEPT_VIEWS: Record<'sale' | 'cskh' | 'mkt', string[]> = {
  mkt: ['marketing'],
  sale: ['sale-overview', 'compare'],
  cskh: ['cskh-overview', 'calls', 'care', 'origin', 'repurchase', 'dormant'],
};
/** Trang tick thêm thuộc bộ phận của Mentor / Leader: số luôn thu về team. Trang tick ngoài danh sách này xem trangMoThem. */
const TICK_CHUNG = ['tasks', 'mentor', 'voucher', 'returns', 'customers', 'customer360', 'raw-orders'];
const TICK_BO_PHAN: Record<'sale' | 'cskh' | 'mkt', string[]> = {
  mkt: ['tasks', 'voucher'],
  sale: [...TICK_CHUNG, 'sale-analytics', 'sale-quality', 'ly-do-chot', 'sale-teams', 'batches', 'shift'],
  cskh: [...TICK_CHUNG, 'cskh-analytics', 'cskh-teams'],
};
const tickDuoc = (s: TeamScope, view: string) => view.startsWith('giao-viec') || (s.dept === 'all' ? [...TICK_BO_PHAN.sale, ...TICK_BO_PHAN.cskh] : TICK_BO_PHAN[s.dept]).includes(view);
const scopeViews = (s: TeamScope) => s.dept === 'all' ? [...DEPT_VIEWS.sale, ...DEPT_VIEWS.cskh] : DEPT_VIEWS[s.dept];

/** Xuất Excel danh sách khách (Hồ sơ khách hàng, Khách lâu chưa mua) và lịch sử cuộc gọi: mọi vai trò trừ nhân viên
 *  (anh Vũ 06/11/2026: "giám đốc phải xuất được, trừ nhân viên mới k được"). */
export const OWNER_EXPORT_VIEWS = ['customers', 'dormant', 'calls'];
export const canExport = (a: { role: Role }) => a.role !== 'staff';
export const canExportView = (a: { role: Role }, view: string) => !OWNER_EXPORT_VIEWS.includes(view) || canExport(a);
/** Số khách tối đa một lượt tải danh sách khách cho vai trò không được xuất (đủ cho "Xem toàn bộ" 5.000 dòng, không đủ để tải hết). */
export const NON_OWNER_MAX_ROWS = 5000;
/** Báo cáo mà nội dung trả về đổi theo trang được cấp của từng tài khoản (không chỉ theo vai trò / URL đã thu hẹp):
 *  khoá cache phải kèm phạm vi người xem (cacheScopeFor), để người này không nhận bản tính cho người khác. */
export const VIEWER_SCOPED_REPORTS = ['/api/reports/returns', '/api/reports/advisor', '/api/reports/trend-cards'];
export function cacheScopeFor(a: Access, pathname: string): string {
  if (!VIEWER_SCOPED_REPORTS.includes(pathname)) return '';
  const views = a.views === null ? '*' : [...a.views].sort().join(',');
  const pos = a.posIds === null ? '*' : [...a.posIds].sort().join(',');
  const scope = a.teamScope ? `${a.teamScope.dept}:${[...a.teamScope.ids].sort().join(',')}` : '';
  return `v=${views};p=${pos};t=${a.team};s=${scope}`;
}
export const canViewForecast = (a: Access) => isOwner(a) || a.role === 'director' && a.posIds === null && a.team === 'all';
export const isOwner = (a: { role: Role }) => a.role === 'owner';
/** Trang KPI theo đầu người (CSKH, Sale): số nhạy cảm, chỉ chủ hệ thống xem và đặt được (giám đốc cũng không). */
export const KPI_VIEWS = ['cskh-kpi', 'sale-kpi'];
/** Trang chỉ chủ hệ thống: cấu hình, nhật ký, KPI. */
/** Tăng trưởng nhân viên: số của từng người theo ngày, chỉ chủ hệ thống (anh Vũ 28/10/2026). */
/** Hồ sơ nhân sự ('ho-so'): chỉ chủ hệ thống (anh Vũ 09/11/2026). */
/** Lương ('luong', hoa hồng theo cơ chế): chỉ chủ hệ thống (anh Vũ 30/11/2026). */
export const OWNER_VIEWS = ['ai-ask', 'config', 'audit', 'thoi-quen-xem', 'dispatch', 'growth', 'ho-so', 'luong', ...KPI_VIEWS];
/** Trang Tuyển dụng (ứng viên, SĐT, CV): chỉ chủ hệ thống và giám đốc, không cần cấp trong danh sách trang. */
export const DIRECTOR_VIEWS = ['recruit', 'people', 'person', 'levels', 'org'];
// Trang tự mở theo trang đã được cấp (khỏi phải cấp thêm quyền): Tự ups & từ MKT cho ai xem được Cuộc gọi / Khách theo nhân viên;
// Tổng quan CSKH cho ai xem được một trang CSKH; Tổng quan Sale cho ai xem được So sánh nhân viên / Data được cấp / Tổng quan POS.
const IMPLIED: Record<string, string[]> = {
  returns: ['van-don', 'pipeline', 'sale-overview'],
  origin: ['calls', 'care'],
  'cskh-overview': ['calls', 'care', 'origin', 'repurchase', 'dormant'],
  'sale-overview': ['compare', 'batches', 'overview'],
  'sale-teams': ['sale-overview', 'compare', 'batches', 'overview', 'sale-analytics'],
  'cskh-teams': ['cskh-overview', 'calls', 'care', 'origin', 'repurchase', 'dormant', 'cskh-analytics'],
  'mkt-roas': ['marketing'],
  products: ['overview', 'center', 'pipeline'],
  'van-don': ['pipeline'],
  // Doanh thu của người không có hậu tố tên (08/10/2026): ai xem được Tổng quan POS thì xem và ghi nguyên nhân được.
  uncounted: ['overview'],
  customer360: ['customers', 'repurchase', 'dormant', 'care'],
  'sale-analytics': ['compare', 'batches', 'overview', 'sale-overview', 'shift'],
  'ly-do-chot': ['sale-quality', 'sale-analytics', 'compare', 'sale-overview'],
  'sale-quality': ['sale-analytics', 'compare', 'sale-overview'],
  'cskh-analytics': ['calls', 'care', 'origin', 'repurchase', 'dormant', 'cskh-overview'],
};
/** Trang KPI CSKH / Sale của Mentor / Leader đã gán team: luôn mở, chỉ xem số team mình, không sửa (anh Vũ 07/12/2026 "Chỉ xem, không sửa").
 *  Ghi KPI vẫn chỉ chủ hệ thống (và giám đốc như cũ): scopeApi + canWriteTarget chặn ở máy chủ. */
export const teamKpiViews = (a: Access): string[] => a.teamScope && (a.role === 'mentor' || a.role === 'lead')
  ? (a.teamScope.dept === 'all' ? [...KPI_VIEWS] : a.teamScope.dept === 'mkt' ? [] : [`${a.teamScope.dept}-kpi`]) : [];
const ticked = (a: Access, view: string) => !OWNER_VIEWS.includes(view) && [view, ...(IMPLIED[view] ?? [])].some((v) => (a.views ?? []).includes(v));
/** Trang ngoài bộ phận mà Mentor / Leader có nhờ ô tick (anh Vũ 07/12/2026 "tích thì theo tích", chốt giữ 28/12/2026).
 *  Khối nào của trang tính được theo team thì thu về team; khối chỉ có số cả công ty thì đóng (31/12/2026). */
/** Trang chỉ gồm số từng người, từng đơn của cả công ty: không mở cho Leader, Mentor dù được tick (31/12/2026). */
export const TRANG_DONG_THEO_TEAM = ['uncounted', 'custom'];
/** Chi phí & ROAS là số cả công ty: chỉ team MKT xem phần của mình (31/12/2026). */
const TRANG_CHI_MKT = ['mkt-roas'];
/** Leader, Mentor MKT: chỉ các trang tính được theo marketer; trang Sale, CSKH toàn số từng người nên đóng. */
const TRANG_THEM_MKT = ['overview', 'center', 'monthly', 'van-don', 'pipeline', 'products', 'mkt-roas'];
export function trangMoThem(a: Access, view: string): boolean {
  const s = a.teamScope;
  if (TRANG_DONG_THEO_TEAM.includes(view) || s?.dept !== 'mkt' && TRANG_CHI_MKT.includes(view) || s?.dept === 'mkt' && !TRANG_THEM_MKT.includes(view)) return false;
  if (!s?.ids.length || (a.role !== 'lead' && a.role !== 'mentor') || OWNER_VIEWS.includes(view) || DIRECTOR_VIEWS.includes(view)) return false;
  const ngoai = (v: string) => !scopeViews(s).includes(v) && !tickDuoc(s, v);
  return ngoai(view) && [view, ...(IMPLIED[view] ?? [])].some((v) => ngoai(v) && (a.views ?? []).includes(v));
}
// Mentor / Leader đã gán team (teamScope): trang mặc định của bộ phận + KPI team mình, CỘNG mọi trang được tick, kể cả ngoài bộ phận
// (luật chung anh Vũ 07/12/2026: "nếu không tích thì giữ như mặc định, còn nếu tích thì theo tích"). Trang tick thêm hiện số theo quyền
// POS / bộ phận / team của tài khoản; trang chỉ chủ hệ thống, trang giám đốc vẫn đóng.
// Nhân viên (28/12/2026): chỉ mục của bộ phận mình, việc của mình và trang Voucher nếu được tick; trang tick khác không còn tác dụng.
export const canView = (a: Access, view: string): boolean => a.teamScope && a.role === 'staff'
  ? view === 'security' || view === 'voucher' && ticked(a, view) || !!a.teamScope.ids.length && (view === 'tasks' || scopeViews(a.teamScope).includes(view))
  : a.teamScope && !a.teamScope.ids.length ? view === 'security'
  : a.teamScope
  ? view === 'security' || scopeViews(a.teamScope).includes(view) || teamKpiViews(a).includes(view) || (tickDuoc(a.teamScope, view) && ticked(a, view)) || trangMoThem(a, view)
  : view === 'mentor' ? a.role === 'mentor' : a.role === 'mentor' ? view === 'security' : (view === 'security' || view === 'tasks') ? true : isOwner(a) ? true
  : view.startsWith('giao-viec') ? a.role === 'director' || a.role === 'lead'
  : DIRECTOR_VIEWS.includes(view) ? a.role === 'director'
  : !OWNER_VIEWS.includes(view) && [view, ...(IMPLIED[view] ?? [])].some((v) => (a.views ?? []).includes(v));
/** Mọi trang tài khoản này mở được (app đọc ở /api/auth/me). */
export const pagesFor = (a: Access): string[] => [...new Set([...ALL_VIEWS, ...OWNER_VIEWS, ...DIRECTOR_VIEWS])].filter((v) => canView(a, v));
/** Mã POS giả cho tài khoản mà mọi POS được cấp đều không còn: không khớp đơn nào. */
export const NO_POS = '__none__';
export const allowedPos = (a: Access) => a.posIds ?? POS.map((p) => p.id);

/** Quyền của tài khoản Chờ duyệt (12/12/2026): nhân viên, không trang nào, không POS nào. */
export const pendingAccess = (): Access => ({ role: 'staff', views: [], posIds: [NO_POS], team: 'all' });

export function parseAccess(row: { role: unknown; views_json?: string | null; pos_ids_json?: string | null; team?: string | null }): Access {
  const role = parseRole(row.role);
  if (role === 'owner') return { role, views: null, posIds: null, team: 'all' };
  const parseList = (v: string | null | undefined) => { if (!v) return null; try { const a = JSON.parse(v); return Array.isArray(a) ? a.map(String) : null; } catch { return null; } };
  const views = parseList(row.views_json) ?? [];
  const pos = parseList(row.pos_ids_json);
  const team: Team = row.team === 'sale' || row.team === 'cskh' ? row.team : 'all';
  // POS được cấp đều đã gỡ / đổi mã: không được hiểu thành "mọi POS" (10/10/2026) → khoá bằng mã không tồn tại, báo cáo trả 400 / rỗng.
  const kept = pos && pos.length ? pos.filter((id) => POS.some((p) => p.id === id)) : null;
  return { role, views: views.filter((v) => !OWNER_VIEWS.includes(v)), posIds: kept && !kept.length ? [NO_POS] : kept, team };
}

/** API nào cần trang nào (khớp tiền tố đường dẫn). Không có trong danh sách = mọi người đăng nhập đều gọi được
 *  (đã bị thu hẹp POS/nhóm), trừ Nhân viên: mặc định đóng, xem lib/auth/staff-paths.ts. */
const OWNER_ONLY = ['/api/kpi-cong-ty', '/api/canh-bao', '/api/top-cai-dat', '/api/doi-bo-phan', '/api/ai/ask', '/api/ai/forecast/review', '/api/ai/pack', '/api/ai/insights', '/api/ai/pair', '/api/ai/trends', '/api/dispatch', '/api/users', '/api/config', '/api/connection', '/api/telegram', '/api/sync/scheduler', '/api/import', '/api/audit', '/api/hr-sync', '/api/backup', '/api/reports/growth', '/api/reports/staff-profile', '/api/reports/live', '/api/luong', '/api/view-habits', '/api/chat/bao-cao', '/api/chat/kiem-duyet'];
const VIEW_GATES: [string, string[]][] = [
  ['/api/reports/advisor', ['overview', 'sale-overview', 'cskh-overview', 'marketing', 'van-don']],
  ['/api/reports/trend-cards', ['overview', 'sale-overview', 'cskh-overview', 'marketing', 'van-don']],
  ['/api/reports/calls', ['calls', 'cskh-overview']],
  ['/api/reports/origin', ['origin', 'calls', 'care']],
  ['/api/reports/product-groups', ['sale-overview', 'cskh-overview', 'overview']],
  ['/api/reports/staff-compare', ['sale-overview', 'cskh-overview']],
  ['/api/reports/sale-nguon', ['sale-overview']],
  ['/api/reports/staff-detail', ['overview', 'center', 'compare', 'cskh-overview', 'sale-overview']],
  ['/api/reports/cskh-origin', ['cskh-overview']],
  // Cột Chốt đơn cũ của các bảng CSKH (30/12/2026): cùng các trang có bảng đó.
  ['/api/reports/don-cu', ['cskh-overview', 'cskh-teams', 'compare']],
  ['/api/reports/care', ['care']],
  ['/api/reports/repurchase', ['repurchase']],
  ['/api/reports/marketing', ['marketing']],
  ['/api/marketing-teams', ['marketing']],
  ['/api/reports/pipeline', ['pipeline']],
  ['/api/reports/van-don', ['van-don']],
  ['/api/reports/shipping-lines', ['pipeline', 'marketing']],
  ['/api/reports/batches', ['batches']],
  ['/api/reports/customers', ['customers', 'dormant', 'care', 'repurchase']],
  ['/api/reports/shift', ['shift', 'center']],
  ['/api/raw', ['raw-orders']],
  ['/api/data', ['custom']],
  ['/api/presets', ['custom']],
  ['/api/reports/sections', ['overview']],
  ['/api/reports/uncounted', ['uncounted', 'overview']],
  ['/api/reports/trends', ['overview']],
  ['/api/reports/overview', ['overview', 'center', 'monthly', 'compare', 'custom', 'batches', 'cskh-overview', 'sale-overview', ...KPI_VIEWS]],
  ['/api/reports/pancake-ref', ['overview', 'center', 'cskh-overview', 'sale-overview']],
  ['/api/reports/exec', ['center']],
  ['/api/ai/forecast', ['center']],
  ['/api/ai/summary', ['center']],
  ['/api/reports/cskh-analytics', ['cskh-analytics']],
  ['/api/reports/sale-analytics', ['sale-analytics']],
  ['/api/reports/sale-quality', ['sale-quality']],
  ['/api/reports/ly-do-chot', ['ly-do-chot']],
  ['/api/reports/sale-ladder', ['sale-quality']],
  ['/api/marketing/roas', ['mkt-roas']],
  // Số chính Marketing (chi phí, doanh thu, ROAS từng marketer) đầu trang Tổng quan: cùng quyền với Chi phí & ROAS.
  ['/api/marketing/analytics', ['mkt-roas']],
  ['/api/marketing/trend', ['marketing']],
  // Danh sách đơn kèm SĐT khách sau ô "x đơn", chi tiết từng marketer, bảng chéo team Sale × MKT (plan sửa web 1.2, 17/11/2026:
  // trước đây chỉ kiểm đăng nhập). Danh sách đơn còn mở từ ô số Marketing ở Chi phí & ROAS nên nhận cả quyền đó.
  ['/api/marketing/orders', ['marketing', 'mkt-roas']],
  ['/api/marketing/marketer-detail', ['marketing']],
  ['/api/marketing/cross', ['marketing']],
  // Đối chiếu SĐT / Đơn / DT trên sheet CPQC Daily với đơn Pancake (12/10/2026): cùng quyền.
  ['/api/marketing/sheet-check', ['mkt-roas']],
  ['/api/reports/customer360', ['customer360']],
  ['/api/reports/products', ['products']],
  ['/api/reports/delivered-products', ['products']],
  ['/api/marketing/costs', ['mkt-roas']],
  ['/api/marketing/sheet', ['mkt-roas']],
  // Danh sách team (ô chọn team trên thanh lọc, 10/10/2026): ai xem được trang có lọc theo team (Tổng quan Sale / CSKH / POS, Vận đơn).
  ['/api/teams', ['sale-teams', 'cskh-teams', 'van-don', ...KPI_VIEWS]],
  // Phần Nhân sự trong app (qua web nhân sự): chỉ chủ hệ thống và giám đốc.
  ['/api/sat/hr', ['people']],
  // M2 (17/12/2026): các đường báo cáo riêng của app iPhone phải qua đúng quyền xem trang như web.
  ['/api/app/van-don-s3', ['van-don']],
  ['/api/app/cskh-s2', ['calls', 'cskh-overview', 'care']],
  // Voucher giấy tặng quà (24/12/2026): trang riêng, ai được tick mới mở được mọi đường.
  ['/api/voucher', ['voucher']],
  // Top 1-2-3 (28/12/2026): route kiểm tiếp đúng trang của bộ phận đang hỏi.
  ['/api/top', ['sale-overview', 'cskh-overview', 'marketing']],
];

/** Các trang mở được một đường API (cùng bảng VIEW_GATES với scopeApi), cho đường của app trả cùng dữ liệu với một đường trên web. */
export const trangCuaDuong = (path: string): string[] => VIEW_GATES.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1] ?? [];

/** Đường /api/app/* đã tự kiểm phạm vi team (staffScope + ownPosUserIds) hoặc bản thân cho Mentor cũ (M3, 17/12/2026).
 *  Tuyệt đối KHÔNG mở /api/app/van-don-s3 hay /api/app/cskh-s2 cho Mentor cũ chưa gán teamScope. */
export const MENTOR_APP_GET = [
  '/api/app/android',
  '/api/app/android/tai',
  '/api/app/modules',
  '/api/app/ca-nhan',
  '/api/app/khach-tim',
  '/api/app/khach-the',
  '/api/app/khach-chi-tiet',
  '/api/app/don-the',
  '/api/app/don-chi-tiet',
  '/api/app/khach-goi',
  '/api/app/cuoc-goi-nv',
  '/api/app/goi-quyen',
];
export const MENTOR_APP_POST = [
  '/api/app/ca-nhan',
  '/api/app/goi-quyen',
  '/api/app/nhat-ky-xuat',
];

/** Tham số chỉ người ở các đường số liệu. */
const THAM_SO_NGUOI = ['sellerId', 'assigned', 'authorId', 'marketerId', 'staffId', 'staffIds', 'careId', 'mkt'];
const SO_LIEU = /^\/api\/(?:reports|marketing|raw|data|search|targets|kpi2|voucher|teams|marketing-teams|employees|staff-|top$|app\/(?:khach|don|cuoc|cskh|van))/;
const NGOAI_TEAM = 'Phần này có số của người ngoài team, không mở cho tài khoản của bạn.';
const chungChung = (v: string) => !v || v === 'all' || v === '__all';
/** Đường mở qua trang tick thêm: tham số chọn riêng một người, một team (hoặc loại trừ để suy ra) thì từ chối. */
function tachRieng(s: TeamScope, p: URLSearchParams, path: string, trong: readonly string[]): string | null {
  // Vận đơn đã thu về đơn của team: được mở danh sách của từng người trong team.
  if (path === '/api/reports/van-don/chi-tiet' ? p.getAll('nguoi').some((v) => v && !trong.includes(v)) : p.has('nguoi')) return NGOAI_TEAM;
  for (const k of [...THAM_SO_NGUOI, 'staff', 'row', 'detail', 'teamId', 'mktTeam', 'marketingTeamId']) if (p.getAll(k).some((v) => !chungChung(v))) return NGOAI_TEAM;
  if ((p.get('hrTeam') ?? '').split(',').some((v) => v && !s.ids.includes(v))) return 'Team này ngoài phạm vi tài khoản của bạn.';
  if (/"f"\s*:\s*"(?:marketer|staff)"/.test(p.get('loc') ?? '')) return NGOAI_TEAM;
  return null;
}
/** Câu từ chối khi yêu cầu vượt phạm vi của tài khoản có teamScope (nhân viên, Mentor / Leader); null = được. */
function ngoaiPhamViXem(a: Access & { userId?: string }, s: TeamScope, method: string, url: URL): string | null {
  const path = url.pathname, p = url.searchParams;
  if (path.startsWith('/api/ai/') && method === 'GET') return 'Bản tóm tắt tính cho cả công ty, không mở cho phạm vi team.';
  if (path === '/api/sync/pos' && method === 'GET' && p.get('lite') !== '1' && !(a.role !== 'staff' && s.ids.length && ticked(a, 'raw-orders'))) return 'Bảng đồng bộ đầy đủ không mở cho phạm vi team.';
  if (!SO_LIEU.test(path)) return null;
  // Voucher giấy (tài khoản kho không gắn người bán): theo ô tick, lib/voucher tự che tên và số của khách ngoài phạm vi.
  if (!s.ids.length && !(a.role === 'staff' && path.startsWith('/api/voucher'))) return 'Tài khoản chưa được cấp phạm vi xem. Nhờ chủ hệ thống gán ở Team & tài khoản.';
  if (a.role === 'staff' && !staffOpen(method, url) && !path.startsWith('/api/voucher') && !(method === 'GET' && nhanVienDuoc(s.dept, path))) return 'Tài khoản nhân viên không dùng được phần này.';
  if (path === '/api/top' && s.dept !== 'all' && p.has('boPhan') && p.get('boPhan') !== s.dept) return 'Top 1-2-3 của bộ phận khác không mở cho tài khoản này.';
  // Đường ngoài bộ phận: chỉ mở đường đã khai ở TICK_THEM và khi trang chứa nó được tick thêm; không cho tách số một người, một team ra khỏi số tổng.
  if (method === 'GET' && !(s.dept === 'mkt' ? MKT_GET : LEADER_GET).includes(path) && TICK_THEM[s.dept].includes(path) && [...trangCuaDuong(path), ...(TRANG_SO_CHUNG[path] ?? [])].some((v) => trangMoThem(a, v))) return tachRieng(s, p, path, a.nguoiXem ?? []);
  if (path === '/api/reports/trend-cards' && p.get('detail') === 'mkt') return NGOAI_TEAM;
  if (s.dept === 'mkt' && path.startsWith('/api/') && !staffOpen(method, url) && !path.startsWith('/api/voucher') && !MKT_GET.includes(path)) return 'Phần này chưa mở cho phạm vi team Marketing.';
  if (a.role !== 'staff' && s.dept !== 'mkt' && method === 'GET' && !LEADER_GET.includes(path)) return 'Phần này là số của cả công ty, không mở cho phạm vi team.';
  if (a.role === 'staff' && p.get('assigned') === '__none') return 'Khách chưa ai cầm không thuộc phạm vi tài khoản của bạn.';
  if (CA_CONG_TY.includes(path)) return 'Phần này là số của cả công ty, không mở cho phạm vi team.';
  const nguoi = new Set([...(a.userId ? [a.userId] : []), ...(a.nguoiXem ?? s.ids.filter((x) => x.startsWith('ng_')).map((x) => x.slice(3)))]);
  // Sale, CSKH lọc theo marketer trên chính đơn trong phạm vi của mình thì được (wscope vẫn áp).
  if (a.nguoiXem || a.role === 'staff') for (const k of THAM_SO_NGUOI) if (s.dept === 'mkt' || k !== 'marketerId' && k !== 'mkt') {
    for (const v of p.getAll(k).flatMap((x) => x.split(','))) if (v && v !== 'all' && !v.startsWith('__') && !nguoi.has(v)) return 'Người này ngoài phạm vi tài khoản của bạn.';
  }
  for (const v of (p.get('hrTeam') ?? '').split(',')) if (v.startsWith('wt_') && !s.ids.includes(v)) return 'Team này ngoài phạm vi tài khoản của bạn.';
  const row = p.get('row') ?? '';
  if (s.dept === 'mkt' && (row.startsWith('m:') && !nguoi.has(row.slice(2)))) return 'Người này ngoài phạm vi tài khoản của bạn.';
  return null;
}

/** Kiểm tra và thu hẹp một yêu cầu API theo quyền: trả về lý do chặn, hoặc URL đã sửa tham số posIds/team. */
export const MENTOR_REPORTS = ['/api/reports/customers', '/api/reports/customer360', '/api/reports/customer-detail', '/api/reports/care', '/api/reports/calls', '/api/reports/repurchase', '/api/reports/staff-detail', '/api/reports/staff-compare'];

/** Yêu cầu từ trang Team của tôi của Mentor / Leader đã gán team (?mentorView=1, chỉ GET các báo cáo Mentor, cần được xem trang 'mentor').
 *  Người nằm trong phạm vi vẫn tính từ teamScope ở máy chủ (staffScope), không nhận từ trình duyệt. */
export const mentorPage = (a: Access, method: string, url: URL) => !!a.teamScope && method === 'GET' && MENTOR_REPORTS.includes(url.pathname)
  && url.searchParams.get('mentorView') === '1' && canView(a, 'mentor');

export function scopeApi(a: Access & { userId?: string }, method: string, url: URL): { blocked?: string; url: URL } {
  const path = url.pathname;
  if (a.role === 'mentor' && !a.teamScope) {
    // tasks hiện gộp khách trọn đời qua email, chưa nhận staffScope; đóng cho
    // Mentor đến khi route này được đưa vào danh sách file được sửa.
    const allowed = (method === 'GET' && (MENTOR_REPORTS.includes(path) || MENTOR_APP_GET.includes(path)))
      || (method === 'POST' && MENTOR_APP_POST.includes(path))
      || (path === '/api/targets' && method === 'GET')
      || path.startsWith('/api/auth/') || path === '/api/prefs/metrics' || (path === '/api/chat/ve' && method === 'POST');
    if (!allowed) return { blocked: 'Mentor chỉ được xem team của mình.', url };
    const out = new URL(url);
    // scopeApi chạy đồng bộ trước cache; route giải quyết danh sách thực từ HR,
    // tuyệt đối không sử dụng staffIds do trình duyệt gửi. Nonce ngăn cache cũ
    // tiếp tục cho xem người vừa rời team (worker.ts không nằm trong C1).
    out.searchParams.set('staffIds', '__none__');
    out.searchParams.set('mentorScope', `${a.userId ?? '__none__'}:${crypto.randomUUID()}`);
    if (a.posIds) {
      const allowedIds = allowedPos(a);
      const asked = (out.searchParams.get('posIds') ?? '').split(',').filter(Boolean);
      if (out.searchParams.has('posId') && !allowedIds.includes(out.searchParams.get('posId') ?? '')) return { blocked: 'POS này không thuộc phạm vi của bạn.', url };
      if (asked.some((id) => !allowedIds.includes(id))) return { blocked: 'POS này không thuộc phạm vi của bạn.', url };
      out.searchParams.set('posIds', (asked.length ? asked : allowedIds).join(','));
    }
    if (a.team !== 'all') out.searchParams.set('team', a.team);
    return { url: out };
  }
  if (path === '/api/telegram/webhook' || path === '/api/zalo/webhook' || path.startsWith('/api/zalo/anh/') || path === '/api/recruit/webhook' || path === '/api/marketing/sheet-webhook' || path.startsWith('/api/auth/')) return { url };
  if (path.startsWith('/api/recruit') && !canView(a, 'recruit')) return { blocked: 'Phần Tuyển dụng chỉ dành cho chủ hệ thống và giám đốc.', url };
  if (!isOwner(a)) {
    if (OWNER_ONLY.some((p) => path === p || path.startsWith(`${p}/`))) return { blocked: 'Chỉ chủ hệ thống mới dùng được phần này.', url };
    // Chỉ chủ hệ thống được đặt KPI (anh Vũ 29/12/2026); vai trò khác chỉ xem.
    if ((path === '/api/targets' || path === '/api/kpi2' || path === '/api/staff-settings') && method !== 'GET') return { blocked: 'Chỉ chủ hệ thống mới đặt KPI và mục tiêu.', url };
    if (path.startsWith('/api/sync/') && method !== 'GET') return { blocked: 'Chỉ chủ hệ thống mới chạy đồng bộ.', url };
    const gate = VIEW_GATES.find(([p]) => path === p || path.startsWith(`${p}/`));
    if (gate && !mentorPage(a, method, url) && !gate[1].some((v) => canView(a, v))) return { blocked: 'Tài khoản của bạn không được cấp quyền xem phần này.', url };
    // Nhân viên: đường không gắn với trang nào thì mặc định đóng (lib/auth/staff-paths.ts).
    if (!gate && a.role === 'staff' && !staffOpen(method, url)) return { blocked: 'Tài khoản nhân viên không dùng được phần này.', url };
    const ngoai = a.teamScope ? ngoaiPhamViXem(a, a.teamScope, method, url) : null;
    if (ngoai) return { blocked: ngoai, url };
  }
  const out = new URL(url);
  const allowed = allowedPos(a);
  if (a.posIds) {
    if (out.searchParams.has('posId')) { const one = out.searchParams.get('posId') ?? ''; if (!allowed.includes(one)) return { blocked: 'POS này không thuộc phạm vi của bạn.', url }; }
    if (out.searchParams.has('posIds') || path.startsWith('/api/reports/') || path.startsWith('/api/raw/') || path.startsWith('/api/marketing/')) {
      const asked = (out.searchParams.get('posIds') ?? '').split(',').filter(Boolean);
      const kept = asked.length ? asked.filter((id) => allowed.includes(id)) : allowed;
      out.searchParams.set('posIds', (kept.length ? kept : allowed).join(','));
    }
  }
  if (a.teamScope) {
    // Trang Team của tôi (Mentor đã gán team, có tick): route trả bảng riêng của Mentor, không qua bộ nhớ đệm (giống Mentor cũ).
    if (mentorPage(a, method, url)) out.searchParams.set('mentorScope', `${a.userId ?? '__none__'}:${crypto.randomUUID()}`);
    // Phạm vi lấy từ phiên, không nhận từ trình duyệt; mã team đã qua WEB_TEAM_ID. Nằm trong URL nên khóa cache tách theo phạm vi.
    out.searchParams.set('wscope', a.teamScope.ids.length ? a.teamScope.ids.join(',') : 'none');
    // Phạm vi MKT đi theo ô Marketer trên đơn, không theo người bán (lib/shared/scope-filter.ts resolveMktLens).
    if (a.teamScope.dept === 'mkt') { out.searchParams.delete('wscope'); out.searchParams.delete('team'); out.searchParams.set('mscope', a.teamScope.ids.length ? a.teamScope.ids.join(',') : 'none'); return { url: out }; }
    out.searchParams.delete('mscope');
    out.searchParams.set('team', a.teamScope.dept === 'all' ? (a.team === 'all' ? parseScopeTeam(out.searchParams.get('team')) : a.team) : a.teamScope.dept);
    return { url: out };
  }
  out.searchParams.delete('wscope'); out.searchParams.delete('mscope');
  if (a.team !== 'all') out.searchParams.set('team', a.team);
  return { url: out };
}
const parseScopeTeam = (v: string | null) => v === 'sale' || v === 'cskh' ? v : 'all';
