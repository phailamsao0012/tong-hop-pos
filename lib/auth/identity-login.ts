// Bước cuối khi đã biết người dùng qua Apple / Google (12/12/2026): ai bật mã ứng dụng (TOTP) vẫn phải nhập mã như đăng nhập mật khẩu;
// còn lại mở phiên ngay. Thử thách TOTP đánh dấu secret = cách vào ('apple' | 'google-app') để /api/auth/verify ghi đúng cách vào.
import { startSession, type LoginMethod } from '@/lib/auth/login-session';
import { createChallenge, mfaState } from '@/lib/auth/mfa';
import { audit } from '@/lib/ops/audit';

export type IdentityUser = { id: string; email: string; name: string };
export async function finishIdentityLogin(request: Request, user: IdentityUser, method: 'apple' | 'google-app', opts: { remember: boolean; detail: string; extra?: Record<string, unknown> }) {
  if ((await mfaState(user.id)).totpEnabled) {
    const challengeId = await createChallenge(user.id, 'totp', method, { remember: opts.remember });
    return Response.json({ step: 'totp', challengeId, ...opts.extra });
  }
  await audit({ action: 'login', userId: user.id, email: user.email, name: user.name, detail: opts.detail, request, status: 200 });
  return new Response(JSON.stringify({ step: 'done', ...opts.extra }), { headers: await startSession(request, user, method as LoginMethod, { trust: opts.remember }) });
}
