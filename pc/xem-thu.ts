// Bản xem thử trên web chính (07/12/2026) ĐÃ BỎ (anh Vũ 10/12/2026: không muốn posmegatech.com hiện bản xem thử).
// Bản số ảo chỉ còn ở link thu-moi (tiến trình 8790 qua đường hầm riêng). Máy chủ thật KHÔNG chuyển request nào sang 8790 nữa:
//   - GET /xem-thu: không vào bản xem thử, xoá cookie thp_xt và xt_* cũ rồi về /login web thật.
//   - GET /thoat-xem-thu: xoá thp_xt và mọi xt_* rồi về /login.
//   - Request còn cookie thp_xt / xt_* cũ: phục vụ web thật bình thường, kèm Set-Cookie xoá các cookie đó.
import type { IncomingMessage, ServerResponse } from 'node:http';

export const XT_COOKIE = 'thp_xt';
export const XT_PREFIX = 'xt_';
export const XT_ENTER = '/xem-thu';
export const XT_EXIT = '/thoat-xem-thu';

const cookiePairs = (header: string | undefined) =>
  (header ?? '').split(';').map((p) => p.trim()).filter(Boolean).map((p) => {
    const i = p.indexOf('=');
    return i < 0 ? [p, ''] as const : [p.slice(0, i).trim(), p.slice(i + 1)] as const;
  });

/** Đường webhook (giữ để các nơi khác dùng chung). */
export const isWebhook = (path: string) => /webhook/i.test(path) || path === '/api/telegram' || path.startsWith('/api/telegram/');

/** Request còn cookie bản xem thử cũ (thp_xt hoặc xt_*). */
export const hasXtCookie = (cookie: string | undefined) => cookiePairs(cookie).some(([k]) => k === XT_COOKIE || (k.startsWith(XT_PREFIX) && k.length > XT_PREFIX.length));

const secureAttr = (req: IncomingMessage) => (String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim() === 'https' ? '; Secure' : '');

/** Cookie xoá thp_xt và mọi xt_*. Đứng sau Cloudflare Tunnel (https) thì có Secure; chạy thử http trên máy thì không. */
export function exitCookies(req: IncomingMessage) {
  const names = new Set([XT_COOKIE, ...cookiePairs(req.headers.cookie).map(([k]) => k).filter((k) => k.startsWith(XT_PREFIX) && k.length > XT_PREFIX.length)]);
  return [...names].map((n) => `${n}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secureAttr(req)}`);
}

const redirect = (res: ServerResponse, to: string, cookies: string[]) => {
  res.statusCode = 302;
  res.setHeader('location', to);
  res.setHeader('cache-control', 'no-store');
  res.setHeader('set-cookie', cookies);
  res.end();
};

/** /xem-thu và /thoat-xem-thu (chỉ GET): cả hai xoá cookie xem thử rồi về /login web thật. Trả true khi đã trả lời. */
export function handleXemThuRoute(req: IncomingMessage, res: ServerResponse, path: string): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  if (path === XT_ENTER || path === XT_EXIT) { redirect(res, '/login', exitCookies(req)); return true; }
  return false;
}

/** Set-Cookie xoá cookie xem thử cũ, kèm theo trả lời web thật; rỗng khi request không có. */
export const staleXtCookies = (req: IncomingMessage) => (hasXtCookie(req.headers.cookie) ? exitCookies(req) : []);
