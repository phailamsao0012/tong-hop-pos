// Route báo cáo có câu nặng (đợt E, nhanh như Pancake, anh Vũ duyệt 09/12/2026): PC lọc log câu chậm 8h12–14h50 09/12, các route dưới đây
// có câu chạy 14–78 s mà vẫn đi luồng đọc nhẹ (r3–r6), giữ luồng của các trang khác. Cả request chạy trên luồng nặng r1–r2
// (heavyQuery), quá HEAVY_TIMEOUT_MS thì trả 503, cùng người cùng URL đang tính thì chờ chung một kết quả.
// Không đổi câu SQL hay số liệu. Trên Cloudflare chỉ còn tác dụng gộp lượt trùng.
import { HEAVY_TIMEOUT_MS, heavyQuery, singleFlight, withTimeout } from '@/lib/shared/heavy-query';

export const HEAVY_ROUTES: ReadonlySet<string> = new Set([
  '/api/reports/overview',
  '/api/reports/care',
  '/api/reports/care/ladder',
  '/api/reports/calls',
  '/api/reports/cskh-badge',
  '/api/reports/pancake-ref',
  '/api/targets/pos-share',
  '/api/staff-tenure',
  '/api/marketing/analytics',
]);

export const isHeavyRoute = (method: string, pathname: string) => method === 'GET' && HEAVY_ROUTES.has(pathname);

const flights = singleFlight<Response>();
const TIMEOUT = 'heavy route timeout';

/** Chạy run trên luồng nặng; `key` phải phân biệt người xem (cùng khoá = cùng kết quả). Mỗi người chờ nhận một bản sao Response. */
export async function heavyRoute(key: string, run: () => Promise<Response>, timeoutMs = HEAVY_TIMEOUT_MS): Promise<Response> {
  try {
    const shared = await withTimeout(flights.run(key, () => heavyQuery(run)), timeoutMs, TIMEOUT);
    return shared.clone();
  } catch (e) {
    if ((e as Error)?.message !== TIMEOUT) throw e;
    console.warn(`báo cáo nặng quá ${Math.round(timeoutMs / 1000)} s: ${key.split('|').pop()?.split('?')[0]}`);
    return Response.json({ error: 'Báo cáo đang tính lâu, thử lại sau ít phút.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
