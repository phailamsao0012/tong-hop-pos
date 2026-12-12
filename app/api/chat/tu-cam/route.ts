import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { chatBadWords, saveChatBadWords } from '@/lib/chat/danh-ba';
import { callChat } from '@/lib/chat/noi-bo';

// Từ cấm trong tin nhắn (plan 2026-12-12-nhan-tin-trong-app, C9): chủ hệ thống sửa ở Cài đặt → Báo cáo tin nhắn; máy chủ chat kéo về.
async function guard() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  return isOwner(user) && !user.actingAs ? null : forbidden();
}

export async function GET() {
  const error = await guard();
  if (error) return error;
  return Response.json({ words: await chatBadWords() }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: Request) {
  const error = await guard();
  if (error) return error;
  let body: { words?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  if (!Array.isArray(body.words)) return Response.json({ error: 'Danh sách từ không hợp lệ.' }, { status: 400 });
  const words = await saveChatBadWords(body.words.filter((w): w is string => typeof w === 'string'));
  // Báo máy chủ chat kéo lại ngay (không chờ lượt 10 phút); chat chưa chạy thì thôi.
  await callChat('dong-bo', { body: {} });
  return Response.json({ words });
}
