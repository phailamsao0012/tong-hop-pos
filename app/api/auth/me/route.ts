import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { ALL_VIEWS, pagesFor } from '@/lib/auth/access';
import { phamViChoApp } from '@/lib/auth/pham-vi';
import { passwordHashOf } from '@/lib/auth/auth-db';
import { nguongNay } from '@/lib/shared/close-rate';
import { hasPassword, providersOf } from '@/lib/auth/self-signup';

// App iOS (12/12/2026, hợp đồng mục 10 plan app iOS): thêm pages (trang mở được; Chờ duyệt = []), status ('hoat_dong' | 'cho_duyet'),
// hasPassword (tài khoản chỉ Apple / Google thì false: xoá tài khoản không hỏi mật khẩu) và providers (['apple','google'] đã liên kết).
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const [hash, providers] = await Promise.all([passwordHashOf(user.userId), providersOf(user.userId)]);
  // Tài khoản dùng thử: trang theo Giám đốc demo bên tiến trình số ảo (lib/auth/demo-account.ts), không theo quyền trong DB thật.
  const pages = user.status === 'cho_duyet' ? [] : pagesFor(user.demo ? { role: 'director', views: ALL_VIEWS, posIds: null, team: 'all' } : user);
  // nguoiXem chỉ dùng ở máy chủ. phamVi: app và web chọn giao diện theo đây (28/12/2026).
  const { nguoiXem: _bo, ...ra } = user;
  return Response.json({ ...ra, /** Ngưỡng đỏ chung: tỉ lệ chốt, hoàn, hủy. */ nguong: nguongNay(), phamVi: phamViChoApp(user.demo ? { role: 'director', views: ALL_VIEWS, posIds: null, team: 'all' } : user), pages, hasPassword: hasPassword(hash), providers }, { headers: { 'Cache-Control': 'no-store' } });
}
