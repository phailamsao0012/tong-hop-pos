import { userById } from '@/lib/auth/auth-db';
import { LOCKED_MESSAGE } from '@/lib/auth/auth';
import { startSession, METHOD_LABELS, type LoginMethod } from '@/lib/auth/login-session';
import { redeemAppCode } from '@/lib/auth/self-signup';
import { audit } from '@/lib/ops/audit';

// App đổi mã một lần (megatech://login?code=…, 60 giây) lấy phiên (12/12/2026, plan app iOS S4). Mã dùng lần hai bị từ chối.
export async function POST(request: Request) {
  let body: { code?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  const r = await redeemAppCode(typeof body.code === 'string' ? body.code : '');
  if (!r) { await audit({ action: 'login.fail', detail: 'Mã đổi phiên app sai, hết hạn hoặc đã dùng', request, status: 401 }); return Response.json({ error: 'Mã đăng nhập đã hết hạn hoặc đã dùng. Đăng nhập lại.' }, { status: 401 }); }
  const user = await userById(r.userId);
  if (!user || user.disabled) return Response.json({ error: LOCKED_MESSAGE }, { status: 503 });
  const method: LoginMethod = r.method in METHOD_LABELS ? r.method as LoginMethod : 'google-app';
  await audit({ action: 'login', userId: user.id, email: user.email, name: user.name, detail: METHOD_LABELS[method], request, status: 200 });
  return new Response(JSON.stringify({ step: 'done' }), { headers: await startSession(request, user, method, { trust: r.remember }) });
}
