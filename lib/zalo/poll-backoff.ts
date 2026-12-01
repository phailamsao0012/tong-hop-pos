// Quyết định nghỉ bao lâu giữa hai lượt getUpdates (hàm thuần, không gọi mạng, để test).
// 30/11/2026 Zalo trả 429 liên tục: gặp 408 / "không có tin" thì hỏi lại ngay, dồn hàng trăm lượt mỗi phút.

/** Kết quả một lượt getUpdates: ok = Zalo trả tin hoặc hết giờ chờ bình thường; empty = 408 / không có tin; rate = 429; error = lỗi khác. */
export type PollOutcome = 'ok' | 'empty' | 'rate' | 'error';
export const POLL_EMPTY_MS = 1500;
export const POLL_ERROR_MS = 2000;
export const RATE_FIRST_MS = 5000;
export const RATE_MAX_MS = 60000;

/** level = mức chờ 429 hiện tại (0 = không bị chặn). Trả số ms nghỉ trước lượt sau và mức mới.
 *  429: 5, 10, 20, 40 giây rồi trần 60 giây; Zalo có Retry-After thì không hỏi sớm hơn (vẫn trần 60 giây).
 *  Trả lời tốt (có tin, hết giờ chờ, 408) thì mức về 0; lỗi khác giữ nguyên mức. */
export function pollPause(outcome: PollOutcome, level: number, retryAfterSec?: number): { pauseMs: number; level: number } {
  if (outcome === 'ok') return { pauseMs: 0, level: 0 };
  if (outcome === 'empty') return { pauseMs: POLL_EMPTY_MS, level: 0 };
  if (outcome === 'error') return { pauseMs: POLL_ERROR_MS, level };
  const next = level > 0 ? Math.min(level * 2, RATE_MAX_MS) : RATE_FIRST_MS;
  const asked = retryAfterSec != null && Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? retryAfterSec * 1000 : 0;
  return { pauseMs: Math.min(RATE_MAX_MS, Math.max(next, asked)), level: next };
}

/** Header Retry-After: số giây hoặc ngày giờ HTTP. Không có / sai thì undefined. */
export function parseRetryAfter(header: string | null | undefined, now = Date.now()): number | undefined {
  const v = header?.trim();
  if (!v) return undefined;
  if (/^\d+$/.test(v)) return Number(v);
  const at = Date.parse(v);
  return Number.isNaN(at) ? undefined : Math.max(0, Math.ceil((at - now) / 1000));
}

/** Mức chờ 429 ghi kèm cuối dòng zalo_poll_v1 để lượt cron sau nối tiếp: "[b429=mức;tới]" (tới = mốc ms). */
export function encodeBackoff(level: number, until: number) {
  return level > 0 ? ` [b429=${Math.round(level)};${Math.round(until)}]` : '';
}
export function decodeBackoff(text: string | null | undefined): { level: number; until: number } {
  const m = /\[b429=(\d+);(\d+)\]/.exec(text ?? '');
  return m ? { level: Math.min(Number(m[1]), RATE_MAX_MS), until: Number(m[2]) } : { level: 0, until: 0 };
}
