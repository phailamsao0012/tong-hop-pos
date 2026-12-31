// Tài khoản Nhân viên (28/12/2026, plan quyền xem theo vai trò, Đợt 1): đường API không gắn với trang nào (VIEW_GATES trong access.ts)
// thì mặc định đóng, chỉ mở những đường ghi ở đây. Thêm đường mới mà muốn nhân viên gọi được thì phải khai vào đây
// hoặc vào VIEW_GATES; tests/staff-paths.test.ts báo đỏ khi có đường chưa khai.
/** Đường tự giới hạn theo bản thân, theo trang, hoặc không chứa số liệu kinh doanh. */
export const STAFF_OPEN: Record<string, readonly string[]> = {
  GET: [
    '/api/app/android', '/api/app/android/tai', '/api/app/ca-nhan', '/api/app/cuoc-goi-nv', '/api/app/don-chi-tiet', '/api/app/don-the', '/api/app/goi-quyen',
    '/api/app/khach-chi-tiet', '/api/app/khach-goi', '/api/app/khach-the', '/api/app/khach-tim', '/api/app/modules',
    '/api/giao-viec/me', '/api/holidays', '/api/kpi2', '/api/prefs/metrics', '/api/reports/customer-detail', '/api/reports/kpi-extra',
    '/api/reports/returns', '/api/targets', '/api/zalo/bot-link',
  ],
  POST: ['/api/activity', '/api/app/ca-nhan', '/api/app/goi-quyen', '/api/app/nhat-ky-xuat', '/api/chat/ve'],
  PUT: ['/api/prefs/metrics'],
};

/** Đợt 2 (28/12/2026): báo cáo mở cho nhân viên theo bộ phận; máy chủ đã thu về chính mình (wscope / mscope). Đường mới muốn mở phải ghi vào đây. */
const CHUNG_GET = ['/api/top', '/api/reports/overview', '/api/reports/staff-compare', '/api/reports/staff-detail', '/api/reports/product-groups'];
export const MKT_GET = ['/api/top', '/api/reports/marketing', '/api/reports/marketing/don', '/api/reports/marketing/products', '/api/marketing/marketer-detail', '/api/marketing/orders'];
export const NHAN_VIEN_GET: Record<'sale' | 'cskh' | 'mkt', readonly string[]> = {
  sale: [...CHUNG_GET, '/api/reports/sale-nguon'],
  cskh: [...CHUNG_GET, '/api/reports/don-cu', '/api/reports/calls', '/api/reports/calls/history', '/api/reports/care', '/api/reports/care/ladder', '/api/reports/care/notes', '/api/reports/repurchase', '/api/reports/cskh-origin', '/api/reports/origin', '/api/reports/customers', '/api/reports/cskh-badge'],
  mkt: MKT_GET,
};
/** Leader, Mentor đã gán team Sale / CSKH: đường số liệu đã thu về team (wscope) hoặc tự lọc theo nguoiXem. Đường số liệu mới không ghi ở đây thì đóng. */
export const LEADER_GET: readonly string[] = [
  ...new Set([...NHAN_VIEN_GET.sale, ...NHAN_VIEN_GET.cskh]),
  '/api/reports/customers/detail', '/api/reports/customer-detail', '/api/reports/customer360', '/api/reports/cskh-analytics', '/api/reports/sale-analytics', '/api/reports/sale-quality', '/api/reports/ly-do-chot', '/api/reports/sale-ladder',
  '/api/reports/batches', '/api/reports/shift', '/api/reports/returns', '/api/reports/trend-cards', '/api/reports/loc-options', '/api/reports/kpi-extra',
  '/api/raw/orders', '/api/raw/orders/detail', '/api/search', '/api/targets', '/api/targets/pos-share', '/api/kpi2', '/api/teams', '/api/employees', '/api/staff-settings', '/api/staff-status', '/api/staff-tenure',
  '/api/voucher', '/api/voucher/bo', '/api/voucher/kiem',
  '/api/app/khach-chi-tiet', '/api/app/khach-goi', '/api/app/khach-the', '/api/app/khach-tim', '/api/app/don-chi-tiet', '/api/app/don-the', '/api/app/cuoc-goi-nv', '/api/app/cskh-s2',
];
export const nhanVienDuoc = (dept: string, path: string): boolean => (NHAN_VIEN_GET[dept as keyof typeof NHAN_VIEN_GET] ?? []).includes(path);
/** Trang Vận đơn: máy chủ chỉ tính đơn của team (lib/shared/scope-filter.ts locDatabase). */
const VAN_DON_TEAM = ['/api/reports/van-don', '/api/reports/van-don/chi-tiet', '/api/reports/van-don/cho', '/api/reports/van-don-carriers', '/api/reports/chuyen-hom-nay'];
/** Số tổng chung, không tách được theo team: giữ số tổng, mọi dòng của người, team, đơn ngoài phạm vi bị bỏ trước khi trả (lib/auth/loc-team.ts). */
const TONG_CHUNG = [
  '/api/reports/kpi-day', '/api/reports/pancake-ref', '/api/reports/products', '/api/reports/delivered-products', '/api/reports/sections', '/api/reports/trends', '/api/reports/exec', '/api/reports/shipping-lines',
  '/api/reports/pipeline', '/api/app/van-don-s3', '/api/marketing/analytics', '/api/marketing/roas', '/api/marketing/trend', '/api/marketing-teams',
];
/** Leader, Mentor (31/12/2026, anh Vũ "không ai được xem của team khác cả"): đường ngoài bộ phận mở qua trang tick thêm. Không ghi ở đây thì đóng, dù trang được tick. */
export const TICK_THEM: Record<'sale' | 'cskh' | 'all' | 'mkt', readonly string[]> = (() => {
  const chung = [...VAN_DON_TEAM, ...TONG_CHUNG, '/api/reports/data-moi', '/api/reports/marketing', '/api/reports/marketing/products', '/api/reports/marketing/cskh'];
  return { sale: chung, cskh: chung, all: chung, mkt: [...VAN_DON_TEAM, ...TONG_CHUNG, '/api/reports/marketing/cskh', '/api/reports/overview', '/api/reports/trend-cards', '/api/reports/product-groups'] };
})();
/** Danh sách đơn của Vận đơn: đơn đã đúng phạm vi, chỉ che tên người ngoài team đứng trên đơn. */
export const laDanhSachDon = (url: URL): boolean => VAN_DON_TEAM.includes(url.pathname) && ['card', 'cot', 'ds', 'list'].some((k) => url.searchParams.has(k));

/** Số của cả công ty, không lọc theo người: đóng với nhân viên; Leader, Mentor chỉ mở khi trang chứa khối được tick thêm (trangMoThem trong access.ts). */
export const CA_CONG_TY: readonly string[] = ['/api/reports/chuyen-hom-nay', '/api/reports/van-don-carriers', '/api/reports/kpi-day', '/api/reports/data-moi', '/api/reports/pancake-ref', '/api/reports/advisor'];

/** Đường số chung không có trong VIEW_GATES: khối nằm ở trang nào. */
export const TRANG_SO_CHUNG: Record<string, readonly string[]> = {
  '/api/reports/chuyen-hom-nay': ['overview', 'van-don'],
  '/api/reports/van-don-carriers': ['van-don'],
  '/api/reports/kpi-day': ['overview'],
  '/api/reports/data-moi': ['sale-overview'],
};

export const staffOpen = (method: string, url: URL): boolean =>
  (STAFF_OPEN[method] ?? []).includes(url.pathname)
  // Vỏ web chỉ hỏi giờ đồng bộ (lite=1); bảng đồng bộ đầy đủ không mở cho nhân viên.
  || (method === 'GET' && url.pathname === '/api/sync/pos' && url.searchParams.get('lite') === '1');
