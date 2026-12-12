// Đăng nhập bằng Apple trên app iOS (12/12/2026, plan app iOS S3). App gửi identityToken (JWT Apple ký RS256) và nonce gốc;
// app đưa Apple SHA-256 (hex) của nonce, nên máy chủ băm nonce rồi so với claim nonce. Khoá công khai: appleid.apple.com/auth/keys.
// Thu hồi token khi xoá tài khoản (S6) cần khoá Sign in with Apple: biến APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (nội dung file .p8).
// Khoá chỉ đọc từ biến môi trường, không bao giờ ghi vào repo hay nhật ký.
import { env } from 'cloudflare:workers';
import { b64url, json, type FetchKeys } from '@/lib/auth/google-id';

export const APPLE_ISSUER = 'https://appleid.apple.com';
/** Bundle ID của app MEGATECH (aud trong identityToken). Thêm client ID khác (nếu có) bằng biến APPLE_CLIENT_IDS, cách nhau dấu phẩy. */
export const APPLE_BUNDLE_ID = 'vn.megatech.tonghoppos';
const JWKS_URL = `${APPLE_ISSUER}/auth/keys`;
export const appleAudiences = () => [APPLE_BUNDLE_ID, ...(env.APPLE_CLIENT_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean)];

export type AppleClaims = { iss: string; aud: string; sub: string; exp: number; iat?: number; nonce?: string; email?: string; email_verified?: boolean | string; is_private_email?: boolean | string };
type Jwk = JsonWebKey & { kid?: string };

export const fetchAppleKeys: FetchKeys = async () => {
  const r = await fetch(JWKS_URL, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`Apple keys ${r.status}`);
  return { keys: ((await r.json()) as { keys: Jwk[] }).keys, maxAge: 3600 };
};
let cache: { keys: Jwk[]; until: number } | null = null;
async function keyFor(kid: string, fetchKeys: FetchKeys, now: number) {
  for (let pass = 0; pass < 2; pass++) {
    if (!cache || cache.until <= now || pass === 1) { const k = await fetchKeys(); cache = { keys: k.keys, until: now + k.maxAge * 1000 }; }
    const jwk = cache.keys.find((k) => k.kid === kid);
    if (jwk) return crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  }
  return null;
}
export const resetAppleKeyCache = () => { cache = null; };

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha256hex = async (v: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
export const emailVerified = (c: AppleClaims) => c.email_verified === true || c.email_verified === 'true';

/** Kiểm identityToken Apple: chữ ký RS256, nơi phát hành, aud là app, còn hạn, nonce khớp (SHA-256 hex của nonce app gửi). Sai trả null. */
export async function verifyAppleIdToken(token: string, opts: { nonce: string; audiences?: string[]; now?: number; fetchKeys?: FetchKeys }): Promise<AppleClaims | null> {
  const now = opts.now ?? Date.now();
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3 || !opts.nonce) return null;
  try {
    const head = json(parts[0]);
    if (head.alg !== 'RS256' || typeof head.kid !== 'string') return null;
    const key = await keyFor(head.kid, opts.fetchKeys ?? fetchAppleKeys, now);
    if (!key) return null;
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`)))) return null;
    const c = json(parts[1]) as unknown as AppleClaims;
    const auds = opts.audiences ?? appleAudiences();
    if (c.iss !== APPLE_ISSUER || !auds.includes(c.aud) || typeof c.sub !== 'string' || !c.sub) return null;
    if (typeof c.exp !== 'number' || c.exp * 1000 < now - 60_000) return null;
    if (typeof c.iat === 'number' && c.iat * 1000 > now + 300_000) return null;
    if (typeof c.nonce !== 'string' || c.nonce.toLowerCase() !== await sha256hex(opts.nonce)) return null;
    return c;
  } catch {
    return null;
  }
}

// ---- khoá Sign in with Apple: đổi authorizationCode lấy refresh_token và thu hồi khi xoá tài khoản ----
export const appleKeysConfigured = () => !!(env.APPLE_TEAM_ID?.trim() && env.APPLE_KEY_ID?.trim() && env.APPLE_PRIVATE_KEY?.trim());
const b64urlOf = (v: Uint8Array | string) => btoa(String.fromCharCode(...(typeof v === 'string' ? new TextEncoder().encode(v) : v))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** client_secret = JWT ES256 ký bằng khoá .p8 (Apple yêu cầu, hạn tối đa 6 tháng; ở đây 5 phút cho mỗi lần gọi). */
export async function appleClientSecret(clientId = APPLE_BUNDLE_ID, now = Date.now()) {
  const pem = (env.APPLE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const iat = Math.floor(now / 1000);
  const input = `${b64urlOf(JSON.stringify({ alg: 'ES256', kid: env.APPLE_KEY_ID!.trim() }))}.${b64urlOf(JSON.stringify({ iss: env.APPLE_TEAM_ID!.trim(), iat, exp: iat + 300, aud: APPLE_ISSUER, sub: clientId }))}`;
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(input)));
  return `${input}.${b64urlOf(sig)}`;
}
const form = (o: Record<string, string>) => new URLSearchParams(o).toString();
/** Đổi authorizationCode (app gửi kèm) lấy refresh_token. Chưa cấu hình khoá hay Apple từ chối → null. */
export async function exchangeAppleCode(code: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  if (!appleKeysConfigured() || !code) return null;
  const r = await fetcher(`${APPLE_ISSUER}/auth/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form({ client_id: APPLE_BUNDLE_ID, client_secret: await appleClientSecret(), code, grant_type: 'authorization_code' }), signal: AbortSignal.timeout(15000) });
  if (!r.ok) return null;
  return ((await r.json()) as { refresh_token?: string }).refresh_token ?? null;
}
/** Thu hồi token Apple (appleid.apple.com/auth/revoke) khi xoá tài khoản. Trả true khi Apple nhận. */
export async function revokeAppleToken(token: string, hint: 'refresh_token' | 'access_token' = 'refresh_token', fetcher: typeof fetch = fetch) {
  if (!appleKeysConfigured() || !token) return false;
  const r = await fetcher(`${APPLE_ISSUER}/auth/revoke`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form({ client_id: APPLE_BUNDLE_ID, client_secret: await appleClientSecret(), token, token_type_hint: hint }), signal: AbortSignal.timeout(15000) });
  return r.ok;
}
