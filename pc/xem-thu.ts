// Bản xem thử trên web chính (anh Vũ 07/12/2026: "cấp quyền để họ vào xem web cần sửa ở đâu, nhưng không cho tiếp cận con số thật").
// Tiến trình thật KHÔNG đổi dữ liệu theo tài khoản. Trình duyệt có cookie thp_xt=1 thì máy chủ thật chuyển nguyên request sang
// tiến trình thứ hai (cùng build, DEMO_MODE=1, DB ảo riêng, khoá riêng; scripts/pc/chay-node-xem-thu.ps1) ở 127.0.0.1:8790.
//   - Cookie thật không bao giờ sang bản xem thử: chỉ cookie tên "xt_*" được gửi đi, bỏ tiền tố. Set-Cookie từ bản xem thử thêm tiền tố "xt_",
//     nên phiên đăng nhập xem thử và phiên thật nằm riêng, không đè nhau.
//   - GET /xem-thu: đặt thp_xt=1 rồi về /login (bản xem thử). GET /thoat-xem-thu: xoá thp_xt và mọi xt_* rồi về /login (web thật).
//   - Webhook (Zalo, sheet chi phí, tuyển dụng, Telegram) không bao giờ chuyển sang bản xem thử.
//   - Bản xem thử tắt: trả 503 "Bản xem thử đang tắt", không rơi về web thật.
import { request as httpRequest, type IncomingMessage, type ServerResponse } from 'node:http';

export const XT_COOKIE = 'thp_xt';
export const XT_PREFIX = 'xt_';
export const XT_ENTER = '/xem-thu';
export const XT_EXIT = '/thoat-xem-thu';
const WEEK = 7 * 86400;

const cookiePairs = (header: string | undefined) =>
  (header ?? '').split(';').map((p) => p.trim()).filter(Boolean).map((p) => {
    const i = p.indexOf('=');
    return i < 0 ? [p, ''] as const : [p.slice(0, i).trim(), p.slice(i + 1)] as const;
  });

/** Trình duyệt đang ở bản xem thử. */
export const wantsXemThu = (cookie: string | undefined) => cookiePairs(cookie).some(([k, v]) => k === XT_COOKIE && v === '1');

/** Đường webhook: luôn về web thật. */
export const isWebhook = (path: string) => /webhook/i.test(path) || path === '/api/telegram' || path.startsWith('/api/telegram/');

/** Cookie gửi sang bản xem thử: chỉ cookie "xt_*", bỏ tiền tố. Rỗng = không gửi cookie nào. */
export function demoCookie(cookie: string | undefined): string {
  return cookiePairs(cookie)
    .filter(([k]) => k.startsWith(XT_PREFIX) && k.length > XT_PREFIX.length)
    .map(([k, v]) => `${k.slice(XT_PREFIX.length)}=${v}`)
    .join('; ');
}

/** Set-Cookie từ bản xem thử: tên thêm tiền tố "xt_" (thuộc tính giữ nguyên). */
export const prefixSetCookie = (sc: string) => XT_PREFIX + sc.trimStart();

const secureAttr = (req: IncomingMessage) => (String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim() === 'https' ? '; Secure' : '');

/** Cookie vào / thoát. Đứng sau Cloudflare Tunnel (https) thì có Secure; chạy thử http trên máy thì không (trình duyệt bỏ cookie Secure qua http). */
export function enterCookies(req: IncomingMessage) {
  return [`${XT_COOKIE}=1; Path=/; Max-Age=${WEEK}; HttpOnly; SameSite=Lax${secureAttr(req)}`];
}
export function exitCookies(req: IncomingMessage) {
  const names = new Set([XT_COOKIE, ...cookiePairs(req.headers.cookie).map(([k]) => k).filter((k) => k.startsWith(XT_PREFIX))]);
  return [...names].map((n) => `${n}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secureAttr(req)}`);
}

const redirect = (res: ServerResponse, to: string, cookies: string[]) => {
  res.statusCode = 302;
  res.setHeader('location', to);
  res.setHeader('cache-control', 'no-store');
  res.setHeader('set-cookie', cookies);
  res.end();
};

/** /xem-thu và /thoat-xem-thu (chỉ GET). Trả true khi đã trả lời. */
export function handleXemThuRoute(req: IncomingMessage, res: ServerResponse, path: string): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  if (path === XT_ENTER) { redirect(res, '/login', enterCookies(req)); return true; }
  if (path === XT_EXIT) { redirect(res, '/login', exitCookies(req)); return true; }
  return false;
}

const OFF_PAGE = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bản xem thử đang tắt</title></head>
<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 16px;color:#1f2a24"><h1 style="font-size:20px">Bản xem thử đang tắt</h1>
<p>Bản xem thử (số liệu ảo) chưa chạy. Thử lại sau ít phút, hoặc <a href="${XT_EXIT}">thoát bản xem thử</a>.</p></body></html>`;

/** Chuyển nguyên request sang bản xem thử (truyền dòng, không đọc hết vào bộ nhớ). */
export function proxyXemThu(req: IncomingMessage, res: ServerResponse, port: number, host = '127.0.0.1') {
  const headers: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined && k !== 'cookie') headers[k] = v;
  const cookie = demoCookie(req.headers.cookie);
  if (cookie) headers.cookie = cookie;
  const up = httpRequest({ host, port, method: req.method, path: req.url ?? '/', headers }, (r) => {
    res.statusCode = r.statusCode ?? 502;
    for (const [k, v] of Object.entries(r.headers)) {
      if (v === undefined) continue;
      if (k === 'set-cookie') res.setHeader('set-cookie', (Array.isArray(v) ? v : [v]).map(prefixSetCookie));
      else res.setHeader(k, v);
    }
    r.pipe(res);
    r.on('error', (e) => res.destroy(e));
  });
  up.on('error', (e) => {
    if (res.headersSent) { res.destroy(e); return; }
    res.statusCode = 503;
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(OFF_PAGE);
  });
  res.on('close', () => { if (!res.writableFinished) up.destroy(); });
  req.pipe(up);
}
