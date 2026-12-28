import { env } from 'cloudflare:workers';
import { headers } from 'next/headers';
import { parseAccess, pendingAccess, type Access, type Role } from '@/lib/auth/access';
import { mfaRequiredFor } from '@/lib/auth/mfa';
import { ensureAuthSchema } from '@/lib/auth/auth-schema';
import { docPhamVi, type PhamVi } from '@/lib/auth/pham-vi';
import { isWarmRun } from '@/lib/shared/warm-run';

export type { Role } from '@/lib/auth/access';
export { isOwner } from '@/lib/auth/access';
export type SessionUser = Access & {
  userId: string;
  email: string;
  displayName: string;
  /** Phạm vi xem theo vai trò (nhân viên, mentor, leader); null = chủ hệ thống, giám đốc. */
  phamVi?: Omit<PhamVi, 'muc'> | null;
  role: Role;
  title: string;
  /** Đã bật mã ứng dụng hoặc có passkey. */
  mfaEnabled: boolean;
  /** Vai trò này bắt buộc 2 lớp; chưa bật thì chỉ được vào trang Bảo mật. */
  mfaRequired: boolean;
  /** Chủ hệ thống đang "Xem như tài khoản này" (03/11/2026): người dùng thật là chủ hệ thống này, mọi lệnh sửa bị chặn. */
  actingAs?: { ownerId: string; ownerName: string };
  /** Trạng thái tài khoản (12/12/2026): 'cho_duyet' = tự tạo trên app, chưa được chủ hệ thống duyệt, không thấy số liệu nào. */
  status: AccountStatus;
  /** Tài khoản dùng thử cho người duyệt Apple: mọi API số liệu chuyển sang tiến trình số ảo (lib/auth/demo-account.ts). */
  demo: boolean;
};
export type AccountStatus = 'hoat_dong' | 'cho_duyet';
export const parseStatus = (v: unknown): AccountStatus => v === 'cho_duyet' ? 'cho_duyet' : 'hoat_dong';

/** Cookie "Xem như": mã tài khoản đích, chỉ có hiệu lực khi phiên thật là chủ hệ thống. */
export const ACT_AS_COOKIE = 'thp_as';
export const actAsCookie = (userId: string) => `${ACT_AS_COOKIE}=${encodeURIComponent(userId)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=7200`;
export const clearActAsCookie = () => `${ACT_AS_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export const SESSION_COOKIE = 'thp_session';
const SESSION_DAYS = 30;
// Mật khẩu trộn thêm AUTH_SECRET (pepper) trước khi băm. Web chạy trên PC (không còn giới hạn CPU của Workers Free) nên nâng
// 30.000 → 600.000 vòng (plan sửa web 1.5, 17/11/2026). Mật khẩu cũ vẫn đăng nhập được (số vòng lưu trong chuỗi băm) và
// được băm lại theo mức mới ở lần đăng nhập đúng tiếp theo (upgradePasswordHash), không ai phải đổi mật khẩu.
export const PBKDF2_ITERATIONS = 600000;

const encoder = new TextEncoder();
const toBase64 = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = (value: string) =>
  Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
const randomToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const sha256 = async (value: string) =>
  toBase64(await crypto.subtle.digest('SHA-256', encoder.encode(value)));

function authSecret() {
  const secret = env.AUTH_SECRET?.trim();
  if (!secret) throw new Error('Thiếu biến bí mật AUTH_SECRET.');
  return secret;
}

async function pepper(password: string) {
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(authSecret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  return crypto.subtle.sign('HMAC', key, encoder.encode(password));
}

async function derive(password: string, salt: Uint8Array, iterations: number) {
  const material = await crypto.subtle.importKey('raw', await pepper(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, material, 256,
  );
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const bits = await derive(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toBase64(salt)}$${toBase64(bits)}`;
}

/** Chuỗi băm cũ (ít vòng hơn mức hiện tại) cần băm lại. */
export const needsRehash = (stored: string) => { const [scheme, it] = stored.split('$'); return scheme === 'pbkdf2' && Number(it) < PBKDF2_ITERATIONS; };
/** Sau khi đăng nhập đúng: băm lại mật khẩu theo mức mới (chỉ ghi khi chuỗi băm trong DB chưa đổi). */
export async function upgradePasswordHash(userId: string, password: string, stored: string) {
  if (!needsRehash(stored)) return false;
  const next = await hashPassword(password);
  const r = await env.DB.prepare('UPDATE users SET password_hash=? WHERE id=? AND password_hash=?').bind(next, userId, stored).run();
  return Number(r.meta?.changes ?? 0) > 0;
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, iterations, salt, hash] = stored.split('$');
  if (scheme !== 'pbkdf2' || !iterations || !salt || !hash) return false;
  const bits = await derive(password, fromBase64(salt), Number(iterations));
  const expected = fromBase64(hash);
  const actual = new Uint8Array(bits);
  if (expected.length !== actual.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ actual[i];
  return diff === 0;
}

export function validPassword(password: unknown): password is string {
  return typeof password === 'string' && password.length >= 8 && password.length <= 200;
}
export const PASSWORD_MIN = 10;
/** Kiểm tra mật khẩu MỚI (25/09/2026): từ 10 ký tự, không trùng email, không nằm trong danh sách mật khẩu đã bị lộ
 * (Have I Been Pwned, chỉ gửi 5 ký tự đầu của mã băm SHA-1; mạng lỗi thì bỏ qua bước này). Trả lý do nếu không đạt. */
export async function passwordProblem(password: unknown, email?: string | null): Promise<string | null> {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN) return `Mật khẩu mới cần từ ${PASSWORD_MIN} ký tự.`;
  if (password.length > 200) return 'Mật khẩu quá dài.';
  if (email && password.toLowerCase().includes(email.split('@')[0].toLowerCase()) && email.split('@')[0].length >= 4) return 'Mật khẩu không được chứa tên email.';
  if (/^(.)\1+$/.test(password) || /^(0123456789|1234567890|123456789)/.test(password)) return 'Mật khẩu quá dễ đoán.';
  try {
    const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-1', encoder.encode(password)))].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 2500);
    const r = await fetch(`https://api.pwnedpasswords.com/range/${hex.slice(0, 5)}`, { headers: { 'Add-Padding': 'true' }, signal: ctrl.signal }).finally(() => clearTimeout(t));
    if (r.ok) {
      const hit = (await r.text()).split('\n').find((l) => l.startsWith(hex.slice(5)));
      if (hit && Number(hit.split(':')[1]) > 0) return 'Mật khẩu này đã từng bị lộ trên mạng (có trong danh sách mật khẩu bị đánh cắp). Chọn mật khẩu khác.';
    }
  } catch { /* mạng lỗi: không chặn */ }
  return null;
}
export function normalizeEmail(email: unknown) {
  const value = typeof email === 'string' ? email.trim().toLowerCase() : '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 200 ? value : null;
}

export async function createSession(userId: string, userAgent: string | null) {
  const token = randomToken();
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400000);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO sessions (id,user_id,created_at,expires_at,user_agent) VALUES (?,?,?,?,?)')
      .bind(await sha256(token), userId, now.toISOString(), expires.toISOString(), userAgent?.slice(0, 300) ?? null),
    env.DB.prepare('UPDATE users SET last_login_at=? WHERE id=?').bind(now.toISOString(), userId),
  ]);
  return { token, expires };
}

export function sessionCookie(token: string, expires: Date) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Expires=${expires.toUTCString()}`;
}
export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

function readCookie(cookieHeader: string | null, name: string) {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=') || null;
  }
  return null;
}

export async function destroySession(cookieHeader: string | null) {
  const token = readCookie(cookieHeader, SESSION_COOKIE);
  if (token) { const key = await sha256(token); await env.DB.prepare('DELETE FROM sessions WHERE id=?').bind(key).run(); forgetSessionId(key); }
}

type UserRow = { id: string; email: string; name: string; role: string; disabled: number; expires_at: string; title: string | null; views_json: string | null; pos_ids_json: string | null; team: string | null; totp_enabled_at: string | null; passkeys: number; status?: string | null; is_demo?: number | null };

// Nhớ kết quả tra phiên 60 giây trong isolate; thao tác bảo mật xoá nhớ của người bị đổi.
const SESSION_MEMO_MS = 60000;
const sessionMemo = new Map<string, { user: SessionUser | null; exp: number }>();
let sessionGeneration = 0;
/** Xoá cả phiên thật lẫn các góc xem như của người bị đổi, trong isolate hiện tại. */
export function forgetUserSessions(userId: string) {
  sessionGeneration++;
  for (const [key, value] of sessionMemo) if (value.user?.userId === userId) sessionMemo.delete(key);
  for (const [key, value] of actingMemo) if (value.user?.userId === userId || key.startsWith(`${userId}|`) || key.endsWith(`|${userId}`)) actingMemo.delete(key);
}
/** Khi thu hồi bằng mã phiên, xoá đúng phiên kể cả cookie khác với phiên đang xử lý. */
export function forgetSessionId(key: string) {
  sessionGeneration++;
  const userId = sessionMemo.get(key)?.user?.userId;
  sessionMemo.delete(key);
  if (userId) forgetUserSessions(userId);
}
/** Quên phiên đã nhớ (đăng xuất, bật/tắt 2FA) để thay đổi có hiệu lực ngay. */
export async function forgetSession(cookieHeader: string | null) {
  const token = readCookie(cookieHeader, SESSION_COOKIE);
  if (token) forgetSessionId(await sha256(token));
}

async function realUserFromCookie(cookieHeader: string | null): Promise<SessionUser | null> {
  const token = readCookie(cookieHeader, SESSION_COOKIE);
  if (!token || !env.DB) return null;
  const key = await sha256(token);
  const hit = sessionMemo.get(key);
  // "Lần cuối dùng" chỉ ghi lượt của chính người dùng, không ghi lượt làm nóng báo cáo chạy bằng phiên của họ (lib/shared/warm-run.ts,
  // 26/12/2026). Lượt làm nóng cũng điền bộ nhớ phiên, nên lượt của người dùng trúng bộ nhớ vẫn ghi (touchSession tự giãn 5 phút một lần).
  const real = !isWarmRun();
  if (hit && hit.exp > Date.now()) {
    if (hit.user && real) touchSession(key);
    return hit.user;
  }
  const generation = sessionGeneration;
  const user = await loadUser(key);
  if (user && real) touchSession(key);
  if (sessionMemo.size > 500) sessionMemo.clear();
  // Lượt đọc bắt đầu trước thao tác thu hồi không được điền lại memo sau khi đã xoá.
  if (generation === sessionGeneration) sessionMemo.set(key, { user, exp: Date.now() + SESSION_MEMO_MS });
  return user;
}

const actingMemo = new Map<string, { user: SessionUser | null; exp: number }>();
async function userFromCookie(cookieHeader: string | null): Promise<SessionUser | null> {
  const real = await realUserFromCookie(cookieHeader);
  const target = readCookie(cookieHeader, ACT_AS_COOKIE);
  if (!real || !target || real.role !== 'owner') return real;
  const targetId = decodeURIComponent(target);
  const key = `${real.userId}|${targetId}`, hit = actingMemo.get(key);
  if (hit && hit.exp > Date.now()) return hit.user ?? real;
  const generation = sessionGeneration;
  const row = await env.DB.prepare('SELECT u.id,u.email,u.name,u.role,u.disabled,u.title,u.views_json,u.pos_ids_json,u.team,u.status,u.is_demo FROM users u WHERE u.id=?').bind(targetId).first<Omit<UserRow, 'expires_at' | 'totp_enabled_at' | 'passkeys'>>();
  // Không xem như chủ hệ thống khác hay tài khoản đã khoá: dùng lại tài khoản thật.
  const acting = row && !row.disabled && row.id !== real.userId && parseAccess(row).role !== 'owner'
    ? { ...(await sessionUserFor({ ...row, totp_enabled_at: null, passkeys: 0 })), mfaRequired: false, actingAs: { ownerId: real.userId, ownerName: real.displayName } }
    : null;
  if (actingMemo.size > 100) actingMemo.clear();
  if (generation === sessionGeneration) actingMemo.set(key, { user: acting, exp: Date.now() + SESSION_MEMO_MS });
  return acting ?? real;
}

/** Tài khoản đích của "Xem như" (route bật chế độ này kiểm khoá / chủ hệ thống). */
export function loadActAsTarget(userId: string) {
  return env.DB.prepare('SELECT id,email,name,role,disabled FROM users WHERE id=?').bind(userId).first<{ id: string; email: string; name: string; role: string; disabled: number }>();
}

/** Tài khoản đăng nhập thật, bỏ qua "Xem như" (để bật / tắt chế độ này). */
export async function getRealSessionUserFromRequest(request: Request) {
  return realUserFromCookie(request.headers.get('cookie'));
}

// "Lần cuối dùng" của phiên cho danh sách thiết bị: ghi tối đa 5 phút một lần mỗi phiên (mỗi isolate), không chờ.
const seen = new Map<string, number>();
function touchSession(key: string) {
  const now = Date.now();
  if ((seen.get(key) ?? 0) > now - 5 * 60000) return;
  if (seen.size > 2000) seen.clear();
  seen.set(key, now);
  void env.DB.prepare('UPDATE sessions SET last_seen_at=? WHERE id=?').bind(new Date(now).toISOString(), key).run().catch(() => undefined);
}

async function loadUser(key: string): Promise<SessionUser | null> {
  // Cột status / is_demo (12/12/2026) do ensureAuthSchema thêm trên PC; một lần mỗi tiến trình.
  await ensureAuthSchema();
  const row = await env.DB.prepare(
    'SELECT u.id,u.email,u.name,u.role,u.disabled,u.title,u.views_json,u.pos_ids_json,u.team,u.status,u.is_demo,s.expires_at,m.totp_enabled_at,(SELECT COUNT(*) FROM passkeys p WHERE p.user_id=u.id) AS passkeys FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN user_mfa m ON m.user_id=u.id WHERE s.id=?',
  ).bind(key).first<UserRow>();
  if (!row || row.disabled || row.expires_at < new Date().toISOString()) return null;
  return sessionUserFor(row);
}

async function sessionUserFor(row: Omit<UserRow, 'expires_at'>): Promise<SessionUser> {
  const status = parseStatus(row.status);
  const base = { userId: row.id, email: row.email, displayName: row.name || row.email, title: row.title ?? '', status, demo: !!row.is_demo };
  // Chờ duyệt: không trang nào, không POS nào (mã POS không tồn tại), không bắt bật 2 lớp. worker.ts còn chặn mọi API số liệu (pendingBlocks).
  if (status === 'cho_duyet') return { ...base, ...pendingAccess(), mfaEnabled: !!row.totp_enabled_at || Number(row.passkeys) > 0, mfaRequired: false, demo: false };
  const access = parseAccess(row);
  // Nhân viên chỉ thấy mình, Mentor / Leader thêm team được gán (28/12/2026). Mentor chưa gán team giữ trang Team của tôi theo web nhân sự.
  const pv = await docPhamVi(env.DB, access.role, base, row.team);
  if (pv && !(access.role === 'mentor' && !pv.teamScope?.ids.length)) { access.teamScope = pv.teamScope; access.nguoiXem = pv.nguoiXem; }
  const mfaEnabled = !!row.totp_enabled_at || Number(row.passkeys) > 0;
  return { ...access, ...base, phamVi: pv?.phamVi ?? null, mfaEnabled, mfaRequired: mfaRequiredFor(access.role) };
}

/** Người dùng đang đăng nhập (đọc cookie của request hiện tại). */
export async function getSessionUser(): Promise<SessionUser | null> {
  const requestHeaders = await headers();
  return userFromCookie(requestHeaders.get('cookie'));
}

export async function getSessionUserFromRequest(request: Request) {
  return userFromCookie(request.headers.get('cookie'));
}

export async function hasAnyUser() {
  const row = await env.DB.prepare('SELECT 1 AS present FROM users LIMIT 1').first<{ present: number }>();
  return !!row;
}

/** Lời báo cho tài khoản bị khóa (anh Vũ 23/10/2026): như lỗi hệ thống, không nhắc tới khóa hay người khóa. */
export const LOCKED_MESSAGE = 'Hệ thống đang bảo trì nâng cấp bảo mật, tạm thời chưa truy cập được. Vui lòng thử lại sau.';

export const unauthorized = (message = 'Đăng nhập để tiếp tục.') =>
  Response.json({ error: message }, { status: 401 });
export const forbidden = (message = 'Chỉ chủ hệ thống mới thực hiện được.') =>
  Response.json({ error: message }, { status: 403 });

// Chặn dò mật khẩu: tối đa 10 lần sai / 15 phút cho mỗi email (trong một isolate).
const failures = new Map<string, { count: number; until: number }>();
export function loginBlocked(key: string) {
  const entry = failures.get(key);
  return !!entry && entry.count >= 10 && entry.until > Date.now();
}
export function recordLoginFailure(key: string) {
  const entry = failures.get(key);
  if (entry && entry.until > Date.now()) entry.count++;
  else failures.set(key, { count: 1, until: Date.now() + 15 * 60000 });
}
export function clearLoginFailures(key: string) {
  failures.delete(key);
}
