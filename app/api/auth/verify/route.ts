import { userById } from '@/lib/auth/auth-db';
import { LOCKED_MESSAGE } from '@/lib/auth/auth';
import { startSession } from '@/lib/auth/login-session';
import { audit } from '@/lib/ops/audit';
import { appRedirect, issueAppCode } from '@/lib/auth/self-signup';
import { bumpChallenge, decryptText, dropChallenge, loadChallenge, mfaState, sha256b64, verifyTotp } from '@/lib/auth/mfa';

// Bước 2 đăng nhập: xác minh mã OTP email hoặc mã ứng dụng, rồi tạo phiên và ghi nhớ thiết bị.
export async function POST(request: Request) {
  let body: { challengeId?: unknown; code?: unknown; kind?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  const id = typeof body.challengeId === 'string' ? body.challengeId : '';
  const code = typeof body.code === 'string' ? body.code.replace(/\s+/g, '') : '';
  const kind = body.kind === 'totp' ? 'totp' : 'otp';
  const c = await loadChallenge(id, kind);
  if (!c) return Response.json({ error: 'Mã đã hết hạn hoặc nhập sai quá nhiều lần. Đăng nhập lại.' }, { status: 410 });
  let ok = false;
  if (kind === 'otp') ok = code.length === 6 && (await sha256b64(code)) === c.secret;
  else {
    const m = await mfaState(c.user_id);
    ok = !!m.totpSecretEnc && await verifyTotp(await decryptText(m.totpSecretEnc), code);
  }
  const who = await userById(c.user_id);
  if (!ok) { await bumpChallenge(id); await audit({ action: 'login.fail', userId: c.user_id, email: who?.email, name: who?.name, detail: kind === 'otp' ? 'Sai mã email' : 'Sai mã ứng dụng', request, status: 401 }); return Response.json({ error: 'Mã không đúng.' }, { status: 401 }); }
  await dropChallenge(id);
  if (!who || who.disabled) return Response.json({ error: LOCKED_MESSAGE }, { status: 503 });
  // Bước mã ứng dụng sau khi đăng nhập bằng Google (app/api/auth/google) đánh dấu secret = 'google';
  // Apple trên app = 'apple', Google trên app = 'google-app' (12/12/2026, lib/auth/identity-login.ts).
  const via = kind === 'totp' && (c.secret === 'google' || c.secret === 'apple' || c.secret === 'google-app') ? c.secret : null;
  const remember = (() => { try { return (JSON.parse(c.meta ?? '{}') as { remember?: boolean }).remember !== false; } catch { return true; } })();
  const label = { google: 'Google', apple: 'Apple', 'google-app': 'Google trên app' } as const;
  await audit({ action: 'login', userId: c.user_id, email: who.email, name: who.name, detail: kind === 'otp' ? 'Mật khẩu + mã email (thiết bị mới)' : via ? `${label[via]} + mã ứng dụng` : 'Mật khẩu + mã ứng dụng', request, status: 200 });
  // Google trên app: trang đăng nhập đang mở trong cửa sổ Google của app → trả mã một lần để app đổi lấy phiên (megatech://login?code=).
  if (via === 'google-app') return Response.json({ step: 'app', redirect: appRedirect({ code: await issueAppCode(c.user_id, remember, 'google-app+totp') }) });
  return new Response(JSON.stringify({ step: 'done' }), { headers: await startSession(request, { id: c.user_id, name: who.name, email: who.email }, kind === 'otp' ? 'password+otp' : via ? `${via}+totp` : 'password+totp', { trust: via ? remember : true }) });
}
