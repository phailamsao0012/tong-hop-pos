import { env } from 'cloudflare:workers';
import { googleAuthUrl } from '@/lib/auth/google-id';
import { randomToken } from '@/lib/auth/mfa';
import { appCookieValue, appRedirect } from '@/lib/auth/self-signup';

// Google trên app (12/12/2026, plan app iOS S4): app mở GET /api/auth/google/app?remember=1|0 trong ASWebAuthenticationSession.
// Giống nút Google trên web (nonce + state trong cookie 10 phút, Google trả ID token về /login), chỉ khác cookie đánh dấu "app":
// POST /api/auth/google thấy dấu này thì trả megatech://login?code=… thay vì mở phiên trên trình duyệt.
// Không cần GOOGLE_CLIENT_SECRET (luồng ID token, như web).
// App Android (28/12/2026) gọi kèm ?native=1: nhận JSON {clientId, nonce, state} để mở bảng chọn tài khoản của máy (Credential Manager,
// clientId điền vào serverClientId), rồi POST /api/auth/google {credential, state} cùng cookie này, trả lời như luồng cửa sổ.
export function GET(request: Request) {
  const native = new URL(request.url).searchParams.get('native') === '1';
  const clientId = env.GOOGLE_CLIENT_ID?.trim() ?? '';
  if (!clientId && native) return Response.json({ error: 'Máy chủ chưa bật đăng nhập Google.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  if (!clientId) return new Response(null, { status: 302, headers: { Location: appRedirect({ error: 'Máy chủ chưa bật đăng nhập Google.' }) } });
  const nonce = randomToken(18), state = randomToken(18);
  const remember = new URL(request.url).searchParams.get('remember') !== '0';
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  if (!native) headers.set('Location', googleAuthUrl(clientId, `${new URL(request.url).origin}/login`, nonce, state));
  headers.append('Set-Cookie', `thp_google=${appCookieValue(nonce, state, remember)}; Path=/api/auth/google; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  return native ? Response.json({ clientId, nonce, state }, { headers }) : new Response(null, { status: 302, headers });
}
