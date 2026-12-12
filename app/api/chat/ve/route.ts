import { env } from 'cloudflare:workers';
import { headers } from 'next/headers';
import { getSessionUser, SESSION_COOKIE, unauthorized } from '@/lib/auth/auth';
import { chatConfigured } from '@/lib/chat/noi-bo';
import { CHAT_TICKET_TTL_MS, signChatTicket } from '@/lib/chat/ve';

// Vé vào máy chủ chat (plan 2026-12-12-nhan-tin-trong-app, C3): app đã đăng nhập web tổng xin vé 1 giờ để nối chat.posmegatech.com.
// Chờ duyệt bị chặn ở cổng phiên (worker.ts, sessionGate); tài khoản dùng thử nhận vé demo:true (chat cho vào không gian thử riêng).
const CHAT_URL = 'https://chat.posmegatech.com';

async function sessionHash() {
  const cookie = (await headers()).get('cookie') ?? '';
  const value = cookie.split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1) ?? '';
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  return Array.from(digest.slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function POST() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.actingAs) return Response.json({ error: 'Đang "Xem như" tài khoản khác, không mở nhắn tin được.' }, { status: 403 });
  if (!chatConfigured()) return Response.json({ error: 'Nhắn tin chưa bật trên máy chủ.' }, { status: 503 });
  const exp = Date.now() + CHAT_TICKET_TTL_MS;
  const secret = (env as unknown as { CHAT_SHARED_SECRET?: string }).CHAT_SHARED_SECRET;
  const token = await signChatTicket(secret, { uid: user.userId, name: user.displayName, demo: user.demo, sid: await sessionHash(), exp });
  return Response.json({ token, expiresAt: new Date(exp).toISOString(), chatUrl: CHAT_URL, wsUrl: 'wss://chat.posmegatech.com/ws' }, { headers: { 'Cache-Control': 'no-store' } });
}
