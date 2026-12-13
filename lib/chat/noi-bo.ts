// Web tổng gọi máy chủ chat ở đường nội bộ (plan 2026-12-12-nhan-tin-trong-app): thu hồi phiên, xoá người, báo cáo tin, đồng bộ lại.
// Máy chủ chat chạy cùng PC (CHAT_INTERNAL_URL, mặc định http://127.0.0.1:8795). Chat chưa chạy / chưa đặt khoá thì trả null, không làm hỏng việc của web.
import { env } from 'cloudflare:workers';
import { CHAT_SECRET_HEADER } from '@/lib/chat/ve';

type ChatEnv = { CHAT_SHARED_SECRET?: string; CHAT_INTERNAL_URL?: string };
const chatEnv = () => env as unknown as ChatEnv;
export const chatConfigured = () => (chatEnv().CHAT_SHARED_SECRET?.trim().length ?? 0) >= 16;

export async function callChat<T>(path: string, init: { method?: string; body?: unknown; timeoutMs?: number } = {}): Promise<{ status: number; data: T } | null> {
  const e = chatEnv();
  if (!chatConfigured()) return null;
  const base = (e.CHAT_INTERNAL_URL || 'http://127.0.0.1:8795').replace(/\/+$/, '');
  try {
    const res = await fetch(`${base}/noi-bo/${path}`, {
      method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
      headers: { [CHAT_SECRET_HEADER]: e.CHAT_SHARED_SECRET!.trim(), 'Content-Type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(init.timeoutMs ?? 8000),
    });
    return { status: res.status, data: (await res.json().catch(() => ({}))) as T };
  } catch { return null; }
}

/** Khoá / xoá tài khoản bên web: chat ngắt kết nối (thu-hoi) hoặc xoá người khỏi chat (xoa-nguoi). Lỗi thì thôi (vé tự hết hạn sau 1 giờ). */
export const tellChat = (what: 'thu-hoi' | 'xoa-nguoi', uid: string) => callChat(what, { body: { uid } }).catch(() => null);

/** Lấy nguyên byte (ảnh trong hàng kiểm) từ máy chủ chat; null khi chat chưa chạy. */
export async function fetchChatRaw(path: string): Promise<Response | null> {
  const e = chatEnv();
  if (!chatConfigured()) return null;
  const base = (e.CHAT_INTERNAL_URL || 'http://127.0.0.1:8795').replace(/\/+$/, '');
  try { return await fetch(`${base}/noi-bo/${path}`, { headers: { [CHAT_SECRET_HEADER]: e.CHAT_SHARED_SECRET!.trim() }, signal: AbortSignal.timeout(15000) }); }
  catch { return null; }
}
