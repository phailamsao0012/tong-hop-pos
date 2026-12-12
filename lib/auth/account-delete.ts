// Xoá hẳn một tài khoản (12/12/2026, plan app iOS S6 "Xoá tài khoản" trong app, và S5 "Từ chối" tài khoản Chờ duyệt):
// tài khoản, phiên, thiết bị tin cậy, mã 2 lớp, passkey, thử thách / yêu cầu đăng nhập, liên kết Apple / Google, mã một lần, liên kết hồ sơ.
// Hồ sơ nhân sự bên web nhân sự không đụng (chỉ bỏ liên kết). Thu hồi token Apple trước khi xoá liên kết.
import { env } from 'cloudflare:workers';
import { forgetUserSessions } from '@/lib/auth/auth';
import { ensureAuthSchema } from '@/lib/auth/auth-schema';
import { revokeAppleToken } from '@/lib/auth/apple-id';
import { decryptText } from '@/lib/auth/mfa';

export const ACCOUNT_TABLES = ['sessions', 'trusted_devices', 'user_mfa', 'passkeys', 'login_challenges', 'login_requests', 'auth_identities', 'auth_codes'] as const;

/** Số chủ hệ thống còn dùng được (không khoá, không chờ duyệt). */
export async function activeOwnerCount() {
  await ensureAuthSchema();
  return Number((await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role IN ('owner','admin') AND disabled=0 AND status<>'cho_duyet'").first<{ n: number }>())?.n ?? 0);
}

/** Thu hồi mọi token Apple đã cất của người này (lỗi mạng thì bỏ qua, vẫn xoá tài khoản). Trả số token Apple nhận thu hồi. */
export async function revokeAppleTokensOf(userId: string, revoke: typeof revokeAppleToken = revokeAppleToken) {
  await ensureAuthSchema();
  const rows = await env.DB.prepare("SELECT refresh_token FROM auth_identities WHERE user_id=? AND provider='apple' AND refresh_token IS NOT NULL").bind(userId).all<{ refresh_token: string }>();
  let n = 0;
  for (const r of rows.results) { try { if (await revoke(await decryptText(r.refresh_token))) n++; } catch (e) { console.error('apple revoke', e); } }
  return n;
}

export async function deleteAccount(userId: string) {
  await ensureAuthSchema();
  await env.DB.batch([
    ...ACCOUNT_TABLES.map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE user_id=?`).bind(userId)),
    env.DB.prepare('DELETE FROM app_settings WHERE key=?').bind(`user_employee:${userId}`),
    env.DB.prepare('DELETE FROM users WHERE id=?').bind(userId),
  ]);
  forgetUserSessions(userId);
}

/** Apple ID (sub) này có đúng là đã liên kết với tài khoản này không. */
export const appleLinkedTo = (sub: string, userId: string) =>
  env.DB.prepare("SELECT 1 AS x FROM auth_identities WHERE provider='apple' AND subject=? AND user_id=?").bind(sub, userId).first();
/** Thời điểm tạo phiên (để biết "đăng nhập trong 10 phút"). */
export const sessionCreatedAt = async (sessionId: string) =>
  (await env.DB.prepare('SELECT created_at FROM sessions WHERE id=?').bind(sessionId).first<{ created_at: string }>())?.created_at ?? null;
