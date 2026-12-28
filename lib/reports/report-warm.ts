// Làm nóng cache báo cáo nặng (worker.ts, cachedReport): sau mỗi lượt đồng bộ, khóa cache đổi theo phiên bản dữ liệu nên người mở
// đầu tiên của từng báo cáo phải chờ D1 tính lại (thử tải trên PC 01/11/2026: Xu hướng 20 s, Cuộc gọi 13 s, Chăm sóc 12 s lần đầu).
// Cron mỗi phút gọi tính trước các URL vừa có người xem, cùng hàm đọc bộ lọc với route nên thân JSON giống từng byte.
import { withSegLens } from '@/lib/shared/seg-lens';
import { parseTrendsParams, trendsBody } from '@/lib/reports/trends-report';
import { callsReport, parseCallsParams } from '@/lib/reports/calls-report';
import { careReport, parseCareParams } from '@/lib/reports/care-report';
import { heavyQuery } from '@/lib/shared/heavy-query';

/** Ba báo cáo tính lại bằng hàm riêng (warmBody, không cần phiên người xem). */
export const WARM_BODY_PATHS = new Set(['/api/reports/trends', '/api/reports/calls', '/api/reports/care']);
/** Nhanh như Pancake A2 (anh Vũ duyệt 09/12/2026): thêm các trang hay mở. Tính lại bằng đúng route với phiên của người vừa xem
 *  (giữ trong bộ nhớ tiến trình, chỉ trong WARM_RECENT_MS), nên thân JSON và phân quyền y như lượt người đó tự mở.
 *  Tổng quan, Điều hành, Marketing, Khách hàng, các khối của Tổng quan Sale / CSKH. /api/marketing/* chưa nằm trong cache báo cáo
 *  (worker.ts cacheable) nên chưa làm nóng được. */
export const WARM_ROUTE_PATHS = new Set(['/api/reports/overview', '/api/reports/exec', '/api/reports/marketing', '/api/reports/customers',
  '/api/reports/sections', '/api/reports/product-groups', '/api/reports/trend-cards', '/api/reports/cskh-badge']);
export const WARM_PATHS = new Set([...WARM_BODY_PATHS, ...WARM_ROUTE_PATHS]);
/** Chỉ làm nóng URL có người xem trong khoảng này. */
export const WARM_RECENT_MS = 30 * 60000;
/** Mỗi lượt tối đa chừng này URL, trong ngân sách thời gian (chạy trên luồng đọc nặng của PC). */
export const WARM_MAX = 24;
export const WARM_BUDGET_MS = 40000;

/** key: vai trò + phạm vi người xem + URL (cùng thành phần với khoá cache). */
export type RecentReport = { key: string; url: string; role: string; scope: string; at: number };
export const recentKey = (role: string, scope: string, url: string) => `${role}|${scope}|${url}`;

/** URL cần làm nóng: vừa có người xem, không phải Mentor (Mentor thấy bản riêng), mới xem trước, tối đa WARM_MAX. */
export function pickWarm(entries: RecentReport[], now: number, max = WARM_MAX, recent = WARM_RECENT_MS): RecentReport[] {
  return entries.filter((e) => e.role !== 'mentor' && now - e.at < recent).sort((a, b) => b.at - a.at).slice(0, max);
}

/** Thân JSON đúng như route trả cho URL này (null nếu bộ lọc sai hoặc không phải báo cáo làm nóng được). */
export async function warmBody(url: URL): Promise<string | null> {
  if (!WARM_BODY_PATHS.has(url.pathname)) return null;
  const p = url.searchParams;
  // Đợt C (09/12/2026): lượt làm nóng chạy trên luồng đọc nặng của PC như lượt làm nóng bằng route, không chiếm luồng thường
  // (PC đo 9h28: lượt làm nóng xu hướng/cuộc gọi 9–19 s chiếm r3–r6, ô nhẹ phải chờ).
  return heavyQuery(() => withSegLens(url, async () => {
    if (url.pathname === '/api/reports/trends') {
      const opts = parseTrendsParams(p);
      return 'error' in opts ? null : JSON.stringify(await trendsBody(opts));
    }
    if (url.pathname === '/api/reports/calls') {
      const opts = await parseCallsParams(p);
      return opts instanceof Response ? null : JSON.stringify(await callsReport(opts));
    }
    const opts = parseCareParams(p);
    // Tìm kiếm theo tên/SĐT là mỗi người một kiểu, không làm nóng.
    return 'error' in opts || opts.q ? null : JSON.stringify(await careReport(opts));
  }));
}
