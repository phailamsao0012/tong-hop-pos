import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { chotDonCu } from '@/lib/reports/chot-don-cu';
import { resolveBranchUnit } from '@/lib/shared/scope-filter';
import { heavyQuery } from '@/lib/shared/heavy-query';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE, daysBetween } from '@/lib/shared/report-time';

// Cột "Chốt đơn cũ" của các bảng CSKH (lib/reports/chot-don-cu.ts): ?start&end&posIds&hrTeam. Phạm vi người theo tài khoản nằm trong teamFilter.
export async function GET(request: Request) {
  if (!(await getSessionUser())) return unauthorized();
  const p = new URL(request.url).searchParams;
  const start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
  const hoi = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (hoi.some((id) => !POS.some((x) => x.id === id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const pham = await resolveBranchUnit(p, 'cskh');
  if (pham instanceof Response) return pham;
  const chay = () => chotDonCu(env.DB, { posIds: hoi.length ? hoi : POS.map((x) => x.id), start, end, unit: pham.unit });
  return Response.json(await (daysBetween(start, end) > 62 ? heavyQuery(chay) : chay()), { headers: { 'Cache-Control': 'private, no-store' } });
}
