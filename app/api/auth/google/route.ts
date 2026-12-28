import { env } from 'cloudflare:workers';
import { userByEmail } from '@/lib/auth/auth-db';
import { LOCKED_MESSAGE, normalizeEmail } from '@/lib/auth/auth';
import { googleAuthUrl, verifyGoogleIdToken } from '@/lib/auth/google-id';
import { startSession } from '@/lib/auth/login-session';
import { createChallenge, mfaState, randomToken } from '@/lib/auth/mfa';
import { safeNext } from '@/lib/teams/hr-link';
import { audit, clientIp } from '@/lib/ops/audit';
import { NO_PASSWORD_HASH, appRedirect, createPendingUser, identityUser, issueAppCode, linkIdentity, signupLimited, touchIdentity } from '@/lib/auth/self-signup';
import type { GoogleClaims } from '@/lib/auth/google-id';

// Đăng nhập bằng Google (06/10/2026). GET: phát nonce + state (cookie 10 phút) rồi chuyển sang trang chọn tài khoản Google.
// POST: trang /login gửi lại ID token Google trả về; khớp email với tài khoản web tổng có sẵn (không tạo tài khoản mới,
// vai trò giữ nguyên). Ai đã bật mã ứng dụng (TOTP) vẫn phải nhập mã như khi đăng nhập bằng mật khẩu.
const COOKIE = 'thp_google';
const cookieOf = (request: Request) => request.headers.get('cookie')?.split(';').map((p) => p.trim()).find((p) => p.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? '';
const setCookie = (value: string, maxAge: number) => `${COOKIE}=${value}; Path=/api/auth/google; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const clientId = () => env.GOOGLE_CLIENT_ID?.trim() ?? '';
const redirectUri = (request: Request) => `${new URL(request.url).origin}/login`;

export async function GET(request: Request) {
  if (!clientId()) return Response.json({ error: 'Chưa bật đăng nhập Google.' }, { status: 404 });
  const nonce = randomToken(18), state = randomToken(18);
  const next = safeNext(new URL(request.url).searchParams.get('next'));
  const headers = new Headers({ Location: googleAuthUrl(clientId(), redirectUri(request), nonce, state) });
  headers.append('Set-Cookie', setCookie(`${nonce}.${state}.${encodeURIComponent(next)}`, 600));
  return new Response(null, { status: 302, headers });
}

export async function POST(request: Request) {
  let body: { credential?: unknown; state?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  const [nonce = '', state = '', ...rest] = cookieOf(request).split('.');
  const nextRaw = rest.join('.');
  const clear = setCookie('', 0);
  // Mở từ app: lỗi cũng trả về app (megatech://login?error=…) để app báo, không kẹt ở cửa sổ đăng nhập.
  const fromApp = /^@app[01]$/.test(nextRaw);
  const fail = (error: string, status: number) => fromApp
    ? new Response(JSON.stringify({ step: 'app', redirect: appRedirect({ error }) }), { headers: { 'Content-Type': 'application/json', 'Set-Cookie': clear } })
    : new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json', 'Set-Cookie': clear } });
  if (!clientId()) return fail('Chưa bật đăng nhập Google.', 404);
  if (!nonce || !state || body.state !== state) return fail('Phiên chọn tài khoản Google đã hết hạn. Bấm lại nút Google.', 400);
  // Client ID Android chỉ được nhận khi mở từ app, trình duyệt vẫn chỉ nhận client của web.
  const nhan = fromApp ? [clientId(), ...(env.GOOGLE_ANDROID_CLIENT_IDS ?? '').split(',').map((s) => s.trim())] : clientId();
  const claims = await verifyGoogleIdToken(typeof body.credential === 'string' ? body.credential : '', nhan, { nonce });
  if (!claims) { await audit({ action: 'login.fail', detail: 'Google: token không hợp lệ', request, status: 401 }); return fail('Google không xác nhận được tài khoản. Thử lại.', 401); }
  const email = normalizeEmail(claims.email);
  // Mở từ app (GET /api/auth/google/app): trả mã một lần về app thay vì mở phiên trên trình duyệt (12/12/2026, plan app iOS S4).
  if (fromApp) return appLogin(request, claims, email, nextRaw === '@app1', clear);
  const user = email ? await userByEmail(email) : null;
  if (!user) { await audit({ action: 'login.fail', email: email ?? undefined, detail: 'Google: email chưa có tài khoản', request, status: 403 }); return fail(`Tài khoản Google ${claims.email} chưa có trên web tổng. Nhờ chủ hệ thống tạo tài khoản đúng email này.`, 403); }
  if (user.disabled) { await audit({ action: 'login.fail', userId: user.id, email: user.email, name: user.name, detail: 'Google: tài khoản đã khóa', request, status: 403 }); return fail(LOCKED_MESSAGE, 503); }
  const next = safeNext(decodeURIComponent(nextRaw));
  if ((await mfaState(user.id)).totpEnabled) {
    const challengeId = await createChallenge(user.id, 'totp', 'google');
    return new Response(JSON.stringify({ step: 'totp', challengeId, next }), { headers: { 'Content-Type': 'application/json', 'Set-Cookie': clear } });
  }
  await audit({ action: 'login', userId: user.id, email: user.email, name: user.name, detail: 'Google', request, status: 200 });
  const headers = await startSession(request, user, 'google', { trust: true });
  headers.append('Set-Cookie', clear);
  return new Response(JSON.stringify({ step: 'done', next }), { headers });
}

// ---- Google trên app (12/12/2026, plan app iOS S4) ----
// Trang /login mở trong cửa sổ đăng nhập của app (ASWebAuthenticationSession) nhận trả lời { step: 'app', redirect } và chuyển sang
// megatech://login?code=<mã một lần, 60 giây> (hoặc ?error=<lời báo>); app đổi mã ở /api/auth/app-exchange.
// Khác web: email chưa có tài khoản thì tạo tài khoản Chờ duyệt (web vẫn giữ "không tạo mới").
async function appLogin(request: Request, claims: GoogleClaims, email: string | null, remember: boolean, clear: string) {
  const answer = (redirect: string, extra: Record<string, unknown> = {}) => new Response(JSON.stringify({ step: 'app', redirect, ...extra }), { headers: { 'Content-Type': 'application/json', 'Set-Cookie': clear } });
  const fail = async (error: string, detail: string, user?: { id: string; email: string; name: string }) => {
    await audit({ action: 'login.fail', userId: user?.id, email: user?.email ?? email ?? undefined, name: user?.name, detail: `Google trên app: ${detail}`, request, status: 403 });
    return answer(appRedirect({ error }));
  };
  if (!email) return fail('Google không gửi email hợp lệ.', 'không có email');
  let user: { id: string; email: string; name: string; disabled: number } | null = await identityUser('google', claims.sub);
  let detail = 'Google trên app';
  if (user) await touchIdentity('google', claims.sub).catch(() => undefined);
  else if ((user = await userByEmail(email))) { await linkIdentity('google', claims.sub, user.id, email); }
  else {
    if (signupLimited(clientIp(request))) return fail('Tạo tài khoản quá nhiều lần. Thử lại sau 1 giờ.', 'quá giới hạn tạo tài khoản');
    user = { ...(await createPendingUser({ email, name: claims.name?.trim() || email.split('@')[0], hash: NO_PASSWORD_HASH, via: 'google' })), disabled: 0 };
    await linkIdentity('google', claims.sub, user.id, email);
    await audit({ action: 'signup', userId: user.id, email: user.email, name: user.name, detail: 'Tự tạo bằng Google trên app, chờ duyệt', request, status: 200 });
    detail = 'Google trên app (tài khoản mới, chờ duyệt)';
  }
  if (user.disabled) return fail(LOCKED_MESSAGE, 'tài khoản đã khóa', user);
  if ((await mfaState(user.id)).totpEnabled) {
    const challengeId = await createChallenge(user.id, 'totp', 'google-app', { remember });
    return new Response(JSON.stringify({ step: 'totp', challengeId }), { headers: { 'Content-Type': 'application/json', 'Set-Cookie': clear } });
  }
  await audit({ action: 'login.app-code', userId: user.id, email: user.email, name: user.name, detail, request, status: 200 });
  return answer(appRedirect({ code: await issueAppCode(user.id, remember, 'google-app') }));
}
