// Trả lời API cho báo cáo có thể chạy nền (lib/ops/long-job.ts). Kỳ ngắn: tính và trả ngay như cũ.
// Kỳ dài: một lượt nền cho mỗi khoá; đang tính thì 202 + "x-thp-long: 1" để trình duyệt hỏi lại (app/api-fetch.ts); xong thì trả kết quả đã nhớ.
import { isLongRange, longJob, longPriority } from '@/lib/ops/long-job';

export type Computed = { status: number; body: unknown };
/** Phản hồi "đang tính" của báo cáo kỳ dài: KHÔNG được nhớ vào cache báo cáo (worker.ts cachedReport) hay dùng làm bản cũ,
 * không thì lần hỏi lại nhận mãi 202 và không tới được longJob (Đầu não thử số ảo 26/11/2026). */
export const isLongPending = (r: { status: number; headers: Headers }) => r.status === 202 || r.headers.get('x-thp-long') === '1';
const HEADERS = { 'Cache-Control': 'private, no-store' };

/** key: người xem + đường dẫn đầy đủ (gồm mọi bộ lọc), để mỗi người chỉ thấy đúng kết quả theo quyền của mình. */
export async function longOrNow(request: Request, userId: string, start: string, end: string, compute: () => Promise<Computed>): Promise<Response> {
  if (!isLongRange(start, end)) {
    const r = await compute();
    return Response.json(r.body, { status: r.status, headers: HEADERS });
  }
  const u = new URL(request.url);
  const s = longJob(`${userId}|${u.pathname}?${[...u.searchParams].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('&')}`, compute, Date.now, u.pathname, longPriority(u.pathname));
  if (s.state === 'done') {
    const r = s.value as Computed;
    return Response.json(r.body, { status: r.status, headers: HEADERS });
  }
  if (s.state === 'error') return Response.json({ error: `Không tính được kỳ dài: ${s.error}` }, { status: 500, headers: HEADERS });
  return Response.json({ longJob: { state: s.state, waitedMs: s.waitedMs, ahead: s.ahead } }, { status: 202, headers: { ...HEADERS, 'x-thp-long': '1' } });
}

/** App tự bỏ một lời gọi sau 45 giây, nên phải trả lời sớm hơn. */
const APP_CHO_MS = 35_000, APP_NHIP_MS = 2_000;
/** App iPhone không biết hỏi lại như trình duyệt: nhận 202 là đọc như số thật rồi báo "chưa đúng định dạng" (bản 25 trở về trước). Hỏi lại giúp app tới khi có số.
 *  Quá lâu thì trả 409, không phải 5xx: app hiện nguyên câu của mã 409, còn mọi mã 5xx thì đổi thành "Máy chủ chậm". */
export async function choKyDaiChoApp(dau: Response, hoiLai: () => Promise<Response>, toiDaMs = APP_CHO_MS, nhipMs = APP_NHIP_MS): Promise<Response> {
  let r = dau;
  for (const het = Date.now() + toiDaMs; isLongPending(r) && Date.now() + nhipMs <= het;) {
    await new Promise((xong) => setTimeout(xong, nhipMs));
    r = await hoiLai();
  }
  return isLongPending(r) ? Response.json({ error: 'Kỳ dài đang tính, thử lại sau 1 đến 2 phút.' }, { status: 409, headers: HEADERS }) : r;
}
