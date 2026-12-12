import { emailTaken } from '@/lib/auth/user-admin';
import { startSession } from '@/lib/auth/login-session';
import { checkSignup, createPendingUser } from '@/lib/auth/self-signup';
import { audit } from '@/lib/ops/audit';

// Bước 2 tự tạo tài khoản (plan app iOS S2): đúng mã → tạo tài khoản Chờ duyệt và mở phiên (app hiện màn "Chờ duyệt").
export async function POST(request: Request) {
  let body: { challengeId?: unknown; code?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  const id = typeof body.challengeId === 'string' ? body.challengeId : '';
  const code = typeof body.code === 'string' ? body.code.replace(/\s+/g, '') : '';
  const r = await checkSignup(id, code);
  if (r === 'expired') return Response.json({ error: 'Mã đã hết hạn hoặc nhập sai quá nhiều lần. Tạo tài khoản lại.' }, { status: 410 });
  if (r === 'wrong') return Response.json({ error: 'Mã không đúng.' }, { status: 401 });
  if (await emailTaken(r.email)) return Response.json({ error: 'Email này đã có tài khoản. Dùng Quên mật khẩu để vào.' }, { status: 409 });
  const user = await createPendingUser({ email: r.email, name: r.name, hash: r.hash, via: 'email' });
  await audit({ action: 'signup', userId: user.id, email: user.email, name: user.name, detail: 'Tự tạo bằng email, chờ duyệt', request, status: 200 });
  return new Response(JSON.stringify({ step: 'done', status: 'cho_duyet' }), { headers: await startSession(request, user, 'signup', { trust: true }) });
}
