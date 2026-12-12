// Tự tạo tài khoản và đăng nhập Apple / Google trên app iOS (12/12/2026, plan docs/plans/2026-12-12-app-ios-duyet-apple-dang-nhap S2–S4).
// Tài khoản tự tạo luôn ở trạng thái Chờ duyệt (lib/auth/mfa-gate.ts pendingBlocks): không thấy số liệu tới khi chủ hệ thống duyệt.
import { env } from 'cloudflare:workers';
import { ensureAuthSchema } from '@/lib/auth/auth-schema';
import { randomToken, sha256b64 } from '@/lib/auth/mfa';

/** Chuỗi băm "không có mật khẩu" cho tài khoản chỉ dùng Apple / Google: verifyPassword luôn sai (không phải dạng pbkdf2$). */
export const NO_PASSWORD_HASH = 'none$';
export const hasPassword = (hash: string | null | undefined) => !!hash && hash.startsWith('pbkdf2$');
export type Provider = 'apple' | 'google';
export const SIGNUP_MINUTES = 10;
export const APP_CODE_SECONDS = 60;

// ---- chặn spam: 5 lần / giờ / IP (trong tiến trình; web chạy một tiến trình trên PC) ----
const SIGNUP_PER_HOUR = 5;
const hits = new Map<string, number[]>();
/** Ghi một lượt và trả true nếu IP này đã quá 5 lượt trong 60 phút. */
export function signupLimited(ip: string | null, now = Date.now()) {
  const key = ip ?? 'khong-ro';
  const list = (hits.get(key) ?? []).filter((t) => t > now - 3600000);
  if (list.length >= SIGNUP_PER_HOUR) { hits.set(key, list); return true; }
  list.push(now);
  if (hits.size > 5000) hits.clear();
  hits.set(key, list);
  return false;
}
export const resetSignupLimits = () => hits.clear();

// ---- mã email khi tự tạo tài khoản ----
type SignupPayload = { email: string; name: string; hash: string; code: string };
/** Lưu đơn tạo tài khoản chờ mã (mật khẩu đã băm, mã 6 số đã băm). Trả challengeId. */
export async function saveSignup(p: { email: string; name: string; hash: string; code: string }, now = new Date()) {
  await ensureAuthSchema();
  const id = randomToken(24);
  const payload: SignupPayload = { email: p.email, name: p.name, hash: p.hash, code: await sha256b64(p.code) };
  await env.DB.prepare('INSERT INTO auth_codes (id,kind,user_id,payload,attempts,created_at,expires_at) VALUES (?,?,NULL,?,0,?,?)')
    .bind(id, 'signup', JSON.stringify(payload), now.toISOString(), new Date(now.getTime() + SIGNUP_MINUTES * 60000).toISOString()).run();
  return id;
}
/** Kiểm mã: đúng → trả đơn (và đánh dấu đã dùng); sai → cộng lượt sai; hết hạn / quá 5 lần sai → 'expired'. */
export async function checkSignup(id: string, code: string, now = new Date()): Promise<SignupPayload | 'wrong' | 'expired'> {
  await ensureAuthSchema();
  const row = await env.DB.prepare("SELECT payload,attempts,expires_at,used_at FROM auth_codes WHERE id=? AND kind='signup'").bind(id).first<{ payload: string; attempts: number; expires_at: string; used_at: string | null }>();
  if (!row || row.used_at || row.expires_at < now.toISOString() || row.attempts >= 5) return 'expired';
  const p = JSON.parse(row.payload) as SignupPayload;
  if (!/^\d{6}$/.test(code) || await sha256b64(code) !== p.code) {
    await env.DB.prepare('UPDATE auth_codes SET attempts=attempts+1 WHERE id=?').bind(id).run();
    return 'wrong';
  }
  const used = await env.DB.prepare('UPDATE auth_codes SET used_at=? WHERE id=? AND used_at IS NULL').bind(now.toISOString(), id).run();
  return Number(used.meta?.changes ?? 0) === 1 ? p : 'expired';
}

// ---- tài khoản Chờ duyệt ----
export async function createPendingUser(p: { email: string; name: string; hash: string; via: 'email' | Provider }, now = new Date()) {
  await ensureAuthSchema();
  const id = crypto.randomUUID(), at = now.toISOString();
  await env.DB.prepare("INSERT INTO users (id,email,name,password_hash,role,disabled,created_at,updated_at,views_json,pos_ids_json,team,status,signup_via) VALUES (?,?,?,?,'staff',0,?,?,'[]','[]','all','cho_duyet',?)")
    .bind(id, p.email, p.name.slice(0, 100), p.hash, at, at, p.via).run();
  return { id, email: p.email, name: p.name.slice(0, 100) };
}

// ---- liên kết Apple / Google ----
export async function identityUser(provider: Provider, subject: string) {
  await ensureAuthSchema();
  return env.DB.prepare('SELECT u.id,u.email,u.name,u.disabled,u.status FROM auth_identities i JOIN users u ON u.id=i.user_id WHERE i.provider=? AND i.subject=?')
    .bind(provider, subject).first<{ id: string; email: string; name: string; disabled: number; status: string }>();
}
export async function linkIdentity(provider: Provider, subject: string, userId: string, email: string | null, now = new Date()) {
  await ensureAuthSchema();
  await env.DB.prepare('INSERT INTO auth_identities (provider,subject,user_id,email,created_at,last_used_at) VALUES (?,?,?,?,?,?) ON CONFLICT(provider,subject) DO UPDATE SET last_used_at=excluded.last_used_at')
    .bind(provider, subject, userId, email, now.toISOString(), now.toISOString()).run();
}
export const touchIdentity = (provider: Provider, subject: string) =>
  env.DB.prepare('UPDATE auth_identities SET last_used_at=? WHERE provider=? AND subject=?').bind(new Date().toISOString(), provider, subject).run();
/** Lưu mã làm mới Apple (đã mã hoá) để thu hồi khi xoá tài khoản. */
export const saveRefreshToken = (provider: Provider, subject: string, encrypted: string) =>
  env.DB.prepare('UPDATE auth_identities SET refresh_token=? WHERE provider=? AND subject=?').bind(encrypted, provider, subject).run();
export async function providersOf(userId: string): Promise<Provider[]> {
  await ensureAuthSchema();
  const rows = await env.DB.prepare('SELECT DISTINCT provider FROM auth_identities WHERE user_id=? ORDER BY provider').bind(userId).all<{ provider: string }>();
  return rows.results.map((r) => r.provider).filter((p): p is Provider => p === 'apple' || p === 'google');
}

// ---- token Apple đã dùng (chống gửi lại cùng một token) ----
/** Ghi token đã dùng; trả false nếu token này đã được dùng trước đó. */
export async function markTokenUsed(token: string, expSeconds: number, now = new Date()) {
  await ensureAuthSchema();
  const id = `apple-token:${await sha256b64(token)}`;
  const until = new Date(Math.max(expSeconds * 1000, now.getTime()) + 60000).toISOString();
  const r = await env.DB.prepare('INSERT INTO auth_codes (id,kind,created_at,expires_at,used_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO NOTHING')
    .bind(id, 'apple-token', now.toISOString(), until, now.toISOString()).run();
  return Number(r.meta?.changes ?? 0) === 1;
}

// ---- mã đổi phiên cho app (Google trên app: megatech://login?code=...) ----
export async function issueAppCode(userId: string, remember: boolean, method: string, now = new Date()) {
  await ensureAuthSchema();
  const code = randomToken(24);
  await env.DB.prepare('INSERT INTO auth_codes (id,kind,user_id,payload,created_at,expires_at) VALUES (?,?,?,?,?,?)')
    .bind(`app:${await sha256b64(code)}`, 'app', userId, JSON.stringify({ remember, method }), now.toISOString(), new Date(now.getTime() + APP_CODE_SECONDS * 1000).toISOString()).run();
  return code;
}
/** Đổi mã lấy người dùng: mã chỉ dùng được một lần, trong 60 giây. */
export async function redeemAppCode(code: string, now = new Date()) {
  await ensureAuthSchema();
  if (!code || code.length > 100) return null;
  const id = `app:${await sha256b64(code)}`;
  const used = await env.DB.prepare("UPDATE auth_codes SET used_at=? WHERE id=? AND kind='app' AND used_at IS NULL AND expires_at>?").bind(now.toISOString(), id, now.toISOString()).run();
  if (Number(used.meta?.changes ?? 0) !== 1) return null;
  const row = await env.DB.prepare('SELECT user_id,payload FROM auth_codes WHERE id=?').bind(id).first<{ user_id: string; payload: string }>();
  if (!row) return null;
  const p = JSON.parse(row.payload) as { remember?: boolean; method?: string };
  return { userId: row.user_id, remember: p.remember !== false, method: p.method ?? 'google' };
}
/** Địa chỉ trả về app sau Google: megatech://login?code=… hoặc ?error=… */
export const appRedirect = (q: { code: string } | { error: string }) => `megatech://login?${new URLSearchParams(q)}`;
/** Cookie thp_google khi mở từ app: phần "next" thay bằng dấu @app1 / @app0 (nhớ máy hay không). */
export const appCookieValue = (nonce: string, state: string, remember: boolean) => `${nonce}.${state}.@app${remember ? 1 : 0}`;
export const sweepAuthCodes = (now = new Date()) => env.DB.prepare('DELETE FROM auth_codes WHERE expires_at<?').bind(new Date(now.getTime() - 3600000).toISOString()).run();
