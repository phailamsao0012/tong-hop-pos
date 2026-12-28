import { userByEmail } from '@/lib/auth/auth-db';
import { LOCKED_MESSAGE, normalizeEmail } from '@/lib/auth/auth';
import { emailVerified, exchangeAppleCode, verifyAppleIdToken } from '@/lib/auth/apple-id';
import { finishIdentityLogin } from '@/lib/auth/identity-login';
import { encryptText } from '@/lib/auth/mfa';
import { NO_PASSWORD_HASH, createPendingUser, identityUser, linkIdentity, markTokenUsed, saveRefreshToken, signupLimited, touchIdentity } from '@/lib/auth/self-signup';
import { audit, clientIp } from '@/lib/ops/audit';

// Đăng nhập bằng Apple trên app (12/12/2026, plan app iOS S3, hợp đồng mục 10):
// POST {identityToken, nonce, name?, remember, authorizationCode?} → như /api/auth/login ('done' / 'totp').
// - Apple ID đã liên kết (sub) → vào tài khoản đó.
// - Chưa liên kết mà email trùng tài khoản có sẵn → chỉ liên kết khi Apple báo email đã xác minh.
// - Chưa có → tạo tài khoản Chờ duyệt (không thấy số liệu tới khi chủ hệ thống duyệt).
// authorizationCode (không bắt buộc): đổi lấy refresh_token Apple, cất mã hoá để thu hồi khi xoá tài khoản.
export async function POST(request: Request) {
  let body: { identityToken?: unknown; nonce?: unknown; name?: unknown; remember?: unknown; authorizationCode?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  const token = typeof body.identityToken === 'string' ? body.identityToken : '';
  const nonce = typeof body.nonce === 'string' ? body.nonce : '';
  const claims = token && nonce ? await verifyAppleIdToken(token, { nonce }) : null;
  if (!claims) { await audit({ action: 'login.fail', detail: 'Apple: token không hợp lệ', request, status: 401 }); return Response.json({ error: 'Apple không xác nhận được tài khoản. Thử lại.' }, { status: 401 }); }
  if (!(await markTokenUsed(token, claims.exp))) { await audit({ action: 'login.fail', detail: 'Apple: token đã dùng', request, status: 401 }); return Response.json({ error: 'Phiên đăng nhập Apple đã dùng. Bấm lại nút Apple.' }, { status: 401 }); }
  const remember = body.remember !== false;
  const email = claims.email ? normalizeEmail(claims.email) : null;
  let user: { id: string; email: string; name: string; disabled: number } | null = await identityUser('apple', claims.sub);
  let detail = 'Apple';
  if (user) await touchIdentity('apple', claims.sub).catch(() => undefined);
  else if (email && emailVerified(claims) && (user = await userByEmail(email))) {
    if (user.disabled) { await audit({ action: 'login.fail', userId: user.id, email: user.email, name: user.name, detail: 'Apple: tài khoản đã khóa', request, status: 403 }); return Response.json({ error: LOCKED_MESSAGE }, { status: 503 }); }
    await linkIdentity('apple', claims.sub, user.id, email);
    detail = 'Apple (liên kết lần đầu theo email đã xác minh)';
  } else {
    if (!email) return Response.json({ error: 'Apple không gửi email. Vào Cài đặt iPhone → Apple ID → Mật khẩu & bảo mật → Đăng nhập bằng Apple, gỡ MEGATECH rồi thử lại.' }, { status: 400 });
    if (await userByEmail(email)) return Response.json({ error: 'Email này đã có tài khoản nhưng Apple chưa xác minh email. Đăng nhập bằng mật khẩu.' }, { status: 409 });
    if (signupLimited(clientIp(request))) return Response.json({ error: 'Tạo tài khoản quá nhiều lần. Thử lại sau 1 giờ.' }, { status: 429 });
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().replace(/\s+/g, ' ') : email.split('@')[0];
    user = { ...(await createPendingUser({ email, name, hash: NO_PASSWORD_HASH, via: 'apple' })), disabled: 0 };
    await linkIdentity('apple', claims.sub, user.id, email);
    await audit({ action: 'signup', userId: user.id, email: user.email, name: user.name, detail: 'Tự tạo bằng Apple, chờ duyệt', request, status: 200 });
    detail = 'Apple (tài khoản mới, chờ duyệt)';
  }
  if (user.disabled) { await audit({ action: 'login.fail', userId: user.id, email: user.email, name: user.name, detail: 'Apple: tài khoản đã khóa', request, status: 403 }); return Response.json({ error: LOCKED_MESSAGE }, { status: 503 }); }
  if (typeof body.authorizationCode === 'string' && body.authorizationCode) {
    const refresh = await exchangeAppleCode(body.authorizationCode).catch(() => null);
    if (refresh) await saveRefreshToken('apple', claims.sub, await encryptText(refresh)).catch(() => undefined);
  }
  return finishIdentityLogin(request, user, 'apple', { remember, detail });
}
