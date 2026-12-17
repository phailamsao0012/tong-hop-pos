import { env } from 'cloudflare:workers';
import { recordChatCardSentAudit } from '@/lib/chat/nhat-ky-the';
import { CHAT_SECRET_HEADER, chatSecretMatches } from '@/lib/chat/ve';

// S17 (17/12/2026): Máy chủ chat báo sang web tổng khi người dùng gửi Thẻ Khách hoặc Thẻ Đơn vào phòng chat.
// Xác thực bằng CHAT_SHARED_SECRET giống /api/chat-noi-bo/danh-ba.
export async function POST(request: Request) {
  if (!chatSecretMatches((env as unknown as { CHAT_SHARED_SECRET?: string }).CHAT_SHARED_SECRET, request.headers.get(CHAT_SECRET_HEADER))) {
    return Response.json({ error: 'Sai khoá nội bộ.' }, { status: 403 });
  }
  let body: Record<string, unknown>;
  try {
    const v: unknown = await request.json();
    body = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch {
    return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 });
  }

  const uid = typeof body.uid === 'string' ? body.uid.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : uid;
  const roomId = typeof body.roomId === 'string' ? body.roomId.trim() : '';
  const kind = body.kind === 'khach' || body.kind === 'don' ? body.kind : null;
  const payload = body.payload && typeof body.payload === 'object' ? (body.payload as Record<string, unknown>) : null;
  if (!uid || !roomId || !kind || !payload) {
    return Response.json({ error: 'Thiếu thông tin nhật ký thẻ chat.' }, { status: 400 });
  }

  const out = await recordChatCardSentAudit(env.DB, { uid, name, roomId, kind, payload }, request);
  return Response.json(out, { headers: { 'Cache-Control': 'no-store' } });
}
