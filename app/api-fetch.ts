// Bọc fetch cho các lời gọi /api/ trên trình duyệt:
// - thời gian chờ tối đa, tự thử lại một lần khi rớt mạng hoặc máy chủ bận (502/503/504) để trang không treo vô hạn;
// - GỘP các lời gọi báo cáo phát ra cùng lúc (trang Điều khiển bắn 8 API) thành một request POST /api/reports/batch:
//   trên mạng chậm (mỗi vòng đi–về ~1 giây từ Việt Nam tới workers.dev) đây là khác biệt lớn nhất.
import { segLensNow, withSeg } from './team-store';
import { longWaitEnd, longWaitStart } from './long-wait';
import { isReportApi, reportEnd, reportStart } from './view-log-client';
import { shareInflight } from './inflight-share';

const TIMEOUT_MS = 45000;
const RETRY_DELAY_MS = 1500;
// Báo cáo kỳ dài chạy nền (lib/ops/long-job.ts): máy chủ trả 202 "đang tính", trình duyệt hỏi lại mỗi 20 giây, tối đa 30 phút
// (26/11/2026: trang Marketing kỳ dài gọi 5 API nặng xếp hàng nối nhau, 10 phút không đủ cho API xếp cuối).
// Hỏi lại không tạo lượt tính mới (máy chủ dùng chung một lượt cho cùng khoá).
const LONG_POLL_MS = 20000;
const LONG_MAX_MS = 30 * 60000;
let longSeq = 0;
const BATCH_WINDOW_MS = 25;
const BATCH_MAX = 12;
// Tắt gộp mặc định: trên tên miền riêng HTTP/2 chạy song song đủ nhanh, còn gộp làm mọi khối phải chờ khối chậm nhất.
const BATCH_ENABLED = false;
const batchable = (url: string) => /^\/api\/(reports\/(?!batch)|sync\/pos(\?|$)|employees(\?|$))/.test(url);

type Pending = { url: string; signal: AbortSignal | null; resolve: (r: Response) => void; reject: (e: unknown) => void };
let queue: Pending[] = [];
let timer = 0;

/** Câu từ chối cho đường mà tài khoản này không được mở (app/quyen-xem.tsx): trả lời ngay ở trình duyệt, khỏi gọi máy chủ rồi nhận 403. */
let duongDong: ((duong: string) => string | null) | null = null;
export const datDuongDong = (f: typeof duongDong) => { duongDong = f; };

export function installApiFetch() {
  if (typeof window === 'undefined') return;
  const w = window as Window & { __thpFetch?: boolean };
  if (w.__thpFetch) return;
  w.__thpFetch = true;
  const original = window.fetch.bind(window);

  /** Gọi mạng với thời gian chờ, tôn trọng signal của người gọi; thử lại một lần khi rớt mạng / máy chủ bận (chỉ với request đọc). */
  const send = async (input: RequestInfo | URL, init: RequestInit | undefined, outer: AbortSignal | null, retry: boolean): Promise<Response> => {
    const attempt = async () => {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(new DOMException('Máy chủ phản hồi quá lâu, hãy thử lại.', 'TimeoutError')), TIMEOUT_MS);
      const onAbort = () => controller.abort(outer?.reason);
      if (outer?.aborted) onAbort(); else outer?.addEventListener('abort', onAbort, { once: true });
      try { return await original(input, { ...init, signal: controller.signal }); }
      finally { clearTimeout(t); outer?.removeEventListener('abort', onAbort); }
    };
    try {
      let res = await attempt();
      if (retry && [502, 503, 504].includes(res.status) && !outer?.aborted) { await new Promise((r) => setTimeout(r, 1800)); res = await attempt(); }
      if (res.status === 202 && res.headers.get('x-thp-long') === '1') {
        const id = `l${++longSeq}`, t0 = Date.now();
        const aheadOf = async (r: Response) => { try { return Number(((await r.clone().json()) as { longJob?: { ahead?: number } }).longJob?.ahead ?? 0) || 0; } catch { return 0; } };
        longWaitStart(id, t0, await aheadOf(res));
        try {
          while (res.status === 202 && res.headers.get('x-thp-long') === '1' && Date.now() - t0 < LONG_MAX_MS && !outer?.aborted) {
            await new Promise((r) => setTimeout(r, LONG_POLL_MS));
            if (outer?.aborted) break;
            try { res = await attempt(); if (res.status === 202) longWaitStart(id, t0, await aheadOf(res)); } catch { /* rớt mạng giữa chừng: hỏi lại lượt sau */ }
          }
        } finally { longWaitEnd(id); }
        if (res.status === 202) return new Response(JSON.stringify({ error: 'Kỳ dài vẫn đang tính, mở lại sau ít phút sẽ có số (máy chủ vẫn tính tiếp).' }), { status: 504, headers: { 'Content-Type': 'application/json' } });
      }
      return res;
    } catch (error) {
      if (outer?.aborted || !retry) throw error;
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
      return attempt();
    }
  };

  const reports = shareInflight((u) => send(u, { cache: 'no-store' }, null, true));

  const flush = async () => {
    timer = 0;
    const items = queue.filter((p) => { if (p.signal?.aborted) { p.reject(p.signal.reason ?? new DOMException('Đã hủy.', 'AbortError')); return false; } return true; });
    queue = [];
    if (!items.length) return;
    if (items.length === 1) {
      const p = items[0];
      send(p.url, { cache: 'no-store' }, p.signal, true).then(p.resolve, p.reject);
      return;
    }
    // Nhiều hơn 12 thì chia lô.
    for (let i = 0; i < items.length; i += BATCH_MAX) {
      const chunk = items.slice(i, i + BATCH_MAX);
      const anyAlive = () => chunk.some((p) => !p.signal?.aborted);
      try {
        if (!anyAlive()) continue;
        const res = await send('/api/reports/batch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urls: chunk.map((p) => p.url) }), cache: 'no-store' }, null, true);
        if (!res.ok) throw new Error(`batch HTTP ${res.status}`);
        const data = await res.json() as { results: { url: string; status: number; body: string; long?: boolean }[] };
        for (const p of chunk) {
          const r = data.results.find((x) => x.url === p.url);
          if (!r) { p.reject(new Error('Thiếu kết quả gộp.')); continue; }
          // Báo cáo kỳ dài đang tính: gọi riêng URL này để có vòng hỏi lại (send).
          if (r.long || r.status === 202) { send(p.url, { cache: 'no-store' }, p.signal, true).then(p.resolve, p.reject); continue; }
          p.resolve(new Response(r.body, { status: r.status, headers: { 'Content-Type': 'application/json', 'x-thp-batched': '1' } }));
        }
      } catch {
        // Gộp lỗi (máy chủ cũ, mạng): gọi riêng từng URL như trước.
        for (const p of chunk) send(p.url, { cache: 'no-store' }, p.signal, true).then(p.resolve, p.reject);
      }
    }
  };

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith('/api/')) return original(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const dong = method === 'GET' ? duongDong?.(url) : null;
    if (dong) return Response.json({ error: dong }, { status: 403 });
    const outer = init?.signal ?? null;
    // Trang Sale mà đang chọn CSKH (hoặc ngược lại): mọi lời gọi đọc số cũng mang ?seg=, kể cả chỗ gọi fetch trực tiếp.
    if (method === 'GET' && typeof input === 'string' && segLensNow()) input = withSeg(input, segLensNow())!;
    if (BATCH_ENABLED && method === 'GET' && batchable(url)) {
      return new Promise<Response>((resolve, reject) => {
        queue.push({ url, signal: outer, resolve, reject });
        if (!timer) timer = window.setTimeout(() => { void flush(); }, BATCH_WINDOW_MS);
      });
    }
    // Sổ lượt xem: đếm báo cáo đang tải để biết lúc trang tải xong (view-log-client).
    // GET báo cáo cùng URL đang chạy thì dùng chung một request (A4, 09/12/2026); request chung không gắn signal của riêng ai.
    if (method === 'GET' && isReportApi(url)) {
      reportStart();
      try { return typeof input === 'string' && Object.keys(init ?? {}).every((k) => k === 'cache' || k === 'signal') ? await reports.fetch(input, outer) : await send(input, init, outer, true); } finally { reportEnd(); }
    }
    return send(input, init, outer, method === 'GET');
  };
}

/** Lỗi có câu báo của máy chủ, kèm mã HTTP để biết gửi lại có ích không (5xx = máy chủ bận). */
export class LoiApi extends Error {
  readonly status: number;
  constructor(cau: string, status: number) { super(cau); this.status = status; }
}
/** Gọi API trả JSON cho trang mới (luật 3, tests/arch): lỗi thì ném câu báo của máy chủ. */
export async function apiJson<T>(path: `/api/${string}`, method: 'GET' | 'PUT' | 'POST' | 'DELETE' = 'GET', body?: unknown): Promise<T> {
  const r = await fetch(path, method === 'GET' ? { cache: 'no-store' } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  const d = await r.json().catch(() => ({})) as T & { error?: string };
  if (!r.ok) throw new LoiApi(d.error ?? `Lỗi máy chủ (${r.status}).`, r.status);
  return d;
}

/** GET có thể huỷ (ô Tìm mọi thứ: gõ tiếp thì huỷ lời gọi cũ). Lỗi máy chủ ném Error như apiJson. */
export async function apiGet<T>(path: `/api/${string}`, signal: AbortSignal): Promise<T> {
  const r = await fetch(path, { cache: 'no-store', signal });
  const d = await r.json().catch(() => ({})) as T & { error?: string };
  if (!r.ok) throw new Error(d.error ?? `Lỗi máy chủ (${r.status}).`);
  return d;
}

/** Gửi lời báo nhỏ không chờ trả lời (sổ lượt xem, nhật ký): keepalive để vẫn đi khi rời trang; lỗi thì bỏ qua. */
export function apiSend(path: `/api/${string}`, body: unknown): void {
  void fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => undefined);
}
