// Tài khoản Nhân viên (28/12/2026, plan quyền xem theo vai trò, Đợt 1): đường API không gắn với trang nào (VIEW_GATES trong access.ts)
// thì mặc định đóng, chỉ mở những đường ghi ở đây. Thêm đường mới mà muốn nhân viên gọi được thì phải khai vào đây
// hoặc vào VIEW_GATES; tests/staff-paths.test.ts báo đỏ khi có đường chưa khai.
/** Đường tự giới hạn theo bản thân, theo trang, hoặc không chứa số liệu kinh doanh. */
export const STAFF_OPEN: Record<string, readonly string[]> = {
  GET: [
    '/api/app/ca-nhan', '/api/app/cuoc-goi-nv', '/api/app/don-chi-tiet', '/api/app/don-the', '/api/app/goi-quyen',
    '/api/app/khach-chi-tiet', '/api/app/khach-goi', '/api/app/khach-the', '/api/app/khach-tim', '/api/app/modules',
    '/api/giao-viec/me', '/api/holidays', '/api/kpi2', '/api/prefs/metrics', '/api/reports/customer-detail', '/api/reports/kpi-extra',
    '/api/reports/returns', '/api/targets', '/api/zalo/bot-link',
  ],
  POST: ['/api/activity', '/api/app/ca-nhan', '/api/app/goi-quyen', '/api/app/nhat-ky-xuat', '/api/chat/ve'],
  PUT: ['/api/prefs/metrics'],
};

export const staffOpen = (method: string, url: URL): boolean =>
  (STAFF_OPEN[method] ?? []).includes(url.pathname)
  // Vỏ web chỉ hỏi giờ đồng bộ (lite=1); bảng đồng bộ đầy đủ không mở cho nhân viên.
  || (method === 'GET' && url.pathname === '/api/sync/pos' && url.searchParams.get('lite') === '1');
