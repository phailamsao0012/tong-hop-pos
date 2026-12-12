import { clearSessionCookie, getRealSessionUserFromRequest, getSessionUserFromRequest, loginBlocked, recordLoginFailure, verifyPassword } from '@/lib/auth/auth';
import { tellChat } from '@/lib/chat/noi-bo';
import { passwordHashOf } from '@/lib/auth/auth-db';
import { exchangeAppleCode, revokeAppleToken, verifyAppleIdToken } from '@/lib/auth/apple-id';
import { activeOwnerCount, appleLinkedTo, deleteAccount, revokeAppleTokensOf, sessionCreatedAt } from '@/lib/auth/account-delete';
import { currentSessionId } from '@/lib/auth/login-session';
import { maskEmail } from '@/lib/auth/mfa';
import { hasPassword, markTokenUsed, providersOf } from '@/lib/auth/self-signup';
import { audit } from '@/lib/ops/audit';

// Xoá tài khoản ngay trong app (12/12/2026, plan app iOS S6, Apple bắt buộc 5.1.1(v)). Hợp đồng mục 10:
// {confirm:"XOA", password}; hoặc {confirm:"XOA", identityToken, nonce} (Apple); tài khoản chỉ Google: phiên đăng nhập trong 10 phút.
// Từ chối nếu là chủ hệ thống cuối cùng. Nhật ký account.delete chỉ ghi email đã che.
const FRESH_MS = 10 * 60000;
export async function POST(request: Request) {
  const real = await getRealSessionUserFromRequest(request);
  if (!real) return Response.json({ error: 'Đăng nhập để tiếp tục.' }, { status: 401 });
  if ((await getSessionUserFromRequest(request))?.actingAs) return Response.json({ error: 'Đang "Xem như" tài khoản khác. Thoát chế độ này trước.' }, { status: 403 });
  let body: { confirm?: unknown; password?: unknown; identityToken?: unknown; nonce?: unknown; authorizationCode?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  if (body.confirm !== 'XOA') return Response.json({ error: 'Gõ XOA để xác nhận xoá tài khoản.' }, { status: 400 });
  const masked = maskEmail(real.email);
  const hash = await passwordHashOf(real.userId);
  const providers = await providersOf(real.userId);
  let proof: string | null = null;
  if (typeof body.identityToken === 'string' && typeof body.nonce === 'string') {
    const c = await verifyAppleIdToken(body.identityToken, { nonce: body.nonce });
    const linked = c ? await appleLinkedTo(c.sub, real.userId) : null;
    if (!c || !linked || !(await markTokenUsed(body.identityToken, c.exp))) return Response.json({ error: 'Apple không xác nhận đúng tài khoản này. Thử lại.' }, { status: 401 });
    proof = 'Apple';
  } else if (typeof body.password === 'string' && body.password) {
    if (loginBlocked(real.email)) return Response.json({ error: 'Sai mật khẩu quá nhiều lần. Thử lại sau 15 phút.' }, { status: 429 });
    if (!hash || !(await verifyPassword(body.password, hash))) { recordLoginFailure(real.email); return Response.json({ error: 'Mật khẩu không đúng.' }, { status: 401 }); }
    proof = 'mật khẩu';
  } else if (!hasPassword(hash) && providers.includes('google')) {
    const sid = await currentSessionId(request);
    const created = sid ? await sessionCreatedAt(sid) : null;
    if (!created || Date.now() - Date.parse(created) > FRESH_MS) return Response.json({ error: 'Đăng nhập lại bằng Google rồi xoá.' }, { status: 401 });
    proof = 'Google (đăng nhập trong 10 phút)';
  } else {
    return Response.json({ error: hasPassword(hash) ? 'Nhập mật khẩu để xoá tài khoản.' : 'Xác nhận lại bằng Apple để xoá tài khoản.' }, { status: 401 });
  }
  if (real.role === 'owner' && (await activeOwnerCount()) <= 1) return Response.json({ error: 'Đây là chủ hệ thống cuối cùng, không xoá được. Cấp quyền chủ hệ thống cho người khác trước.' }, { status: 403 });
  // Thu hồi token Apple: token đã cất lúc đăng nhập, và mã mới app gửi kèm (nếu có).
  let revoked = await revokeAppleTokensOf(real.userId);
  if (typeof body.authorizationCode === 'string' && body.authorizationCode) {
    const fresh = await exchangeAppleCode(body.authorizationCode).catch(() => null);
    if (fresh && await revokeAppleToken(fresh).catch(() => false)) revoked++;
  }
  await deleteAccount(real.userId);
  await tellChat('xoa-nguoi', real.userId);
  await audit({ action: 'account.delete', userId: real.userId, email: masked, detail: `Tự xoá tài khoản trong app · xác nhận bằng ${proof}${providers.length ? ` · liên kết ${providers.join(', ')}` : ''}${revoked ? ` · đã thu hồi ${revoked} token Apple` : ''}`, request, status: 200 });
  return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json', 'Set-Cookie': clearSessionCookie() } });
}
