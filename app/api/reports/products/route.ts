import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { productsReport } from '@/lib/reports/products-report';
import { POS } from '@/lib/shared/report-model';
import { coPhamViTeam, teamDatabase } from '@/lib/shared/scope-filter';
import { DATE_RE } from '@/lib/shared/report-time';

export async function GET(request: Request) {
  if (!(await getSessionUser())) return unauthorized();
  const p = new URL(request.url).searchParams;
  const start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  // Sổ sản phẩm theo ngày là số cả công ty: Leader, Mentor đọc thẳng đơn của team.
  const report = await productsReport({ posIds: requested.length ? requested : [...valid], start, end }, coPhamViTeam(p) ? { soDem: false, db: teamDatabase(env.DB, p) } : {});
  return Response.json(report, { headers: { 'Cache-Control': 'private, no-store' } });
}
