import { env } from 'cloudflare:workers';
import { forbidden, getSessionUser, isOwner, unauthorized } from '@/lib/auth/auth';
import { flushViewLog, viewHabits } from '@/lib/ops/view-log';

// Thói quen xem (chỉ chủ hệ thống, sổ đêm bước 2): top trang, bộ lọc, thông số, API chậm, giờ xem; theo một người hoặc mọi người.
export async function GET(request: Request) {
  const user = await getSessionUser(); if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden();
  const q = new URL(request.url).searchParams;
  const userId = q.get('userId');
  await flushViewLog(env.DB, true);
  const data = await viewHabits(env.DB, { days: Number(q.get('days') ?? 30), userId: userId && /^[A-Za-z0-9_-]{1,64}$/.test(userId) ? userId : null });
  return Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
}
