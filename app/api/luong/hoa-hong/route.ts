import { env } from 'cloudflare:workers';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { todayVn } from '@/lib/shared/report-time';
import { THANG_RE, hoaHongReport } from '@/lib/luong/hoa-hong-report';

// Bảng lương (mục Lương, lib/luong/hoa-hong-report.ts): chỉ chủ hệ thống (anh Vũ 30/11/2026). ?month=yyyy-mm. Luôn tính trên mọi POS (28/12/2026).
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden();
  const today = todayVn();
  const month = new URL(request.url).searchParams.get('month') || today.slice(0, 7);
  if (!THANG_RE.test(month)) return Response.json({ error: 'Tháng không hợp lệ.' }, { status: 400 });
  return Response.json(await hoaHongReport(env.DB, month, today), { headers: { 'Cache-Control': 'private, no-store' } });
}
