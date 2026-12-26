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
  '/api/reports/pancake-ref',
  '/api/targets/pos-share',
  '/api/staff-tenure',
  '/api/marketing/analytics',
]);

/** Tổng quan là trang mở nhiều nhất: chỉ kỳ dài hơn OVERVIEW_LIGHT_DAYS ngày hoặc có lọc nhóm sản phẩm mới đi luồng nặng; kỳ ngắn
 *  (Hôm nay, 7 ngày) đi luồng nhẹ như cũ (Đầu não kiểm đợt E 09/12/2026). cskh-badge không ở đây: câu đếm đã đọc thẳng chỉ mục. */
export const OVERVIEW_LIGHT_DAYS = 7;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
function overviewHeavy(params: URLSearchParams) {
  const seg = params.get('productSegment');
  if (seg && seg !== 'all') return true;
  if (params.get('loc')) return true; // bộ lọc Bao gồm / Loại trừ: tính từ đơn gốc (việc 3, 09/12/2026)
  if (params.get('segmentCards') === '1') return true; // mọi thẻ nhóm đơn trong một lượt (26/12/2026): kỳ so sánh và thẻ Khác đọc đơn gốc
  const start = params.get('start') ?? '', end = params.get('end') ?? '';
  if (!DAY.test(start) || !DAY.test(end)) return false;
  return (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000 + 1 > OVERVIEW_LIGHT_DAYS;
}

export const isHeavyRoute = (method: string, pathname: string, params: URLSearchParams = new URLSearchParams()) =>
  method === 'GET' && HEAVY_ROUTES.has(pathname) && (pathname !== '/api/reports/overview' || overviewHeavy(params));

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
