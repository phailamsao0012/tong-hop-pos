import { emailTaken } from '@/lib/auth/user-admin';
import { hashPassword, normalizeEmail, passwordProblem } from '@/lib/auth/auth';
import { OTP_MINUTES, maskEmail, otpCode, randomToken } from '@/lib/auth/mfa';
import { saveSignup, signupLimited, SIGNUP_MINUTES } from '@/lib/auth/self-signup';
import { mailConfigured, sendMail, signupMail, signupTakenMail } from '@/lib/ops/mail';
import { audit, clientIp } from '@/lib/ops/audit';

// Tự tạo tài khoản trên app (12/12/2026, plan app iOS S2): tên + email + mật khẩu → mã 6 số gửi về email → /api/auth/signup/verify.
// Tài khoản tạo ra ở trạng thái Chờ duyệt: không thấy số liệu nào tới khi chủ hệ thống duyệt (Cài đặt → Tài khoản → Chờ duyệt).
// Chặn spam 5 lần / giờ / IP. Email đã có tài khoản: trả lời y như email mới (không lộ ai có tài khoản), thư gửi về báo dùng Quên mật khẩu.
export async function POST(request: Request) {
  let body: { name?: unknown; email?: unknown; password?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  const email = normalizeEmail(body.email);
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ').slice(0, 100) : '';
  if (!name || !email) return Response.json({ error: 'Nhập họ tên và email hợp lệ.' }, { status: 400 });
  const problem = await passwordProblem(body.password, email);
  if (problem || typeof body.password !== 'string') return Response.json({ error: problem ?? 'Mật khẩu không hợp lệ.' }, { status: 400 });
  if (signupLimited(clientIp(request))) {
    await audit({ action: 'signup.blocked', email, detail: 'Quá 5 lần tạo tài khoản / giờ từ một IP', request, status: 429 });
    return Response.json({ error: 'Tạo tài khoản quá nhiều lần. Thử lại sau 1 giờ.' }, { status: 429 });
  }
  if (!mailConfigured()) return Response.json({ error: 'Máy chủ chưa bật gửi email nên chưa tạo tài khoản được. Báo quản trị viên.' }, { status: 503 });
  const to = maskEmail(email);
  if (await emailTaken(email)) {
    const m = signupTakenMail();
    try { await sendMail(email, m.subject, m.html); } catch (e) { console.error('signup taken mail failed', e); }
    await audit({ action: 'signup.taken', email, request, status: 200 });
    return Response.json({ step: 'otp', challengeId: randomToken(24), to, minutes: SIGNUP_MINUTES });
  }
  const code = otpCode();
  const challengeId = await saveSignup({ email, name, hash: await hashPassword(body.password), code });
  const m = signupMail(code, OTP_MINUTES);
  try { await sendMail(email, m.subject, m.html); }
  catch (e) { console.error('signup mail failed', e); return Response.json({ error: 'Không gửi được mã xác minh tới email. Thử lại sau.' }, { status: 502 }); }
  await audit({ action: 'signup.request', email, name, request, status: 200 });
  return Response.json({ step: 'otp', challengeId, to, minutes: SIGNUP_MINUTES });
}
