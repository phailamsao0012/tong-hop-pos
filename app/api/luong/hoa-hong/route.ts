import { env } from 'cloudflare:workers';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { todayVn } from '@/lib/shared/report-time';
import { THANG_RE, hoaHongReport } from '@/lib/luong/hoa-hong-report';

// Bảng hoa hồng theo cơ chế (mục Lương, lib/luong/hoa-hong-report.ts): chỉ chủ hệ thống (anh Vũ 30/11/2026). ?month=yyyy-mm&posIds=a,b
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden();
  const params = new URL(request.url).searchParams;
  const today = todayVn();
  const month = params.get('month') || today.slice(0, 7);
  if (!THANG_RE.test(month)) return Response.json({ error: 'Tháng không hợp lệ.' }, { status: 400 });
  const pos = (params.get('posIds') ?? '').split(',').map((p) => p.trim()).filter(Boolean).slice(0, 20);
  return Response.json(await hoaHongReport(env.DB, month, pos, today), { headers: { 'Cache-Control': 'private, no-store' } });
}
