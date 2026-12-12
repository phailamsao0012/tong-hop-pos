import { env } from 'cloudflare:workers';
import { loadChatDirectory } from '@/lib/chat/danh-ba';
import { CHAT_SECRET_HEADER, chatSecretMatches } from '@/lib/chat/ve';

// Máy chủ chat kéo danh bạ + team mỗi 10 phút (plan 2026-12-12-nhan-tin-trong-app, C3 + C7). Không qua cổng phiên (worker.ts),
// chỉ nhận khoá CHAT_SHARED_SECRET. Chỉ trả mã tài khoản, tên, chức danh, team, từ cấm; không trả trường nhạy cảm.
export async function GET(request: Request) {
  if (!chatSecretMatches((env as unknown as { CHAT_SHARED_SECRET?: string }).CHAT_SHARED_SECRET, request.headers.get(CHAT_SECRET_HEADER))) return Response.json({ error: 'Sai khoá nội bộ.' }, { status: 403 });
  return Response.json(await loadChatDirectory(), { headers: { 'Cache-Control': 'no-store' } });
}
