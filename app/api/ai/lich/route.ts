import { env } from 'cloudflare:workers';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { heavyTable } from '@/lib/ops/lich-nang';
import { AI_SOURCE_NAMES, pickAiReady } from '@/lib/ai/ai-provider';

// Bảng lịch tính nặng ở Cài đặt (việc 4, 09/12/2026): việc gì, chạy lúc nào, mất bao lâu, RAM trống, nguồn AI. Chỉ chủ hệ thống.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden('Chỉ chủ hệ thống xem lịch tính nặng.');
  const ai = await pickAiReady(env.DB);
  return Response.json({ ...(await heavyTable(env.DB)), ai: ai.source ? { name: AI_SOURCE_NAMES[ai.source], model: ai.model } : { name: null, reason: ai.reason } },
    { headers: { 'Cache-Control': 'private, no-store' } });
}
