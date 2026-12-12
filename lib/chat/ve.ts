// Vé vào máy chủ chat (plan 2026-12-12-nhan-tin-trong-app, C3). Web tổng ký, máy chủ chat kiểm; dùng chung khoá CHAT_SHARED_SECRET
// (khoá mới 12/12/2026: cất C:\thp\bi-mat + Drive, không ghi vào code). WebCrypto để chạy được cả Workers lẫn Node.

export type ChatTicket = { uid: string; name: string; demo: boolean; sid: string; exp: number };
export const CHAT_TICKET_TTL_MS = 3600_000;
/** Header máy chủ chat và web tổng gửi nhau ở các đường nội bộ (/api/chat-noi-bo/*, chat /noi-bo/*). */
export const CHAT_SECRET_HEADER = 'x-chat-secret';

const enc = new TextEncoder();
function b64url(bytes: Uint8Array) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64url(s: string) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const usable = (secret: string | undefined) => !!secret && secret.trim().length >= 16;
const key = (secret: string) => crypto.subtle.importKey('raw', enc.encode(secret.trim()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function signChatTicket(secret: string | undefined, t: ChatTicket) {
  if (!usable(secret)) throw new Error('CHAT_SHARED_SECRET chưa đặt');
  const body = b64url(enc.encode(JSON.stringify(t)));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await key(secret!), enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

/** Vé hợp lệ và chưa hết hạn → nội dung; sai chữ ký / hết hạn / thiếu khoá → null. */
export async function verifyChatTicket(secret: string | undefined, token: string | null | undefined, now = Date.now()): Promise<ChatTicket | null> {
  if (!usable(secret) || !token || token.length > 2000) return null;
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await key(secret!), unb64url(sig), enc.encode(body));
    if (!ok) return null;
    const t = JSON.parse(new TextDecoder().decode(unb64url(body))) as Partial<ChatTicket>;
    if (typeof t.uid !== 'string' || !t.uid || typeof t.name !== 'string' || typeof t.exp !== 'number' || t.exp <= now) return null;
    return { uid: t.uid, name: t.name, demo: t.demo === true, sid: typeof t.sid === 'string' ? t.sid : '', exp: t.exp };
  } catch { return null; }
}

/** So khoá nội bộ không lộ thời gian; thiếu khoá ở máy chủ thì luôn từ chối. */
export function chatSecretMatches(expected: string | undefined, given: string | null | undefined) {
  const a = expected?.trim() ?? '', b = given?.trim() ?? '';
  if (a.length < 16 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
