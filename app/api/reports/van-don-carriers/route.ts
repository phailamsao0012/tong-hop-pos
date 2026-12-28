import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE } from '@/lib/shared/report-time';
import { vanDonCarriers } from '@/lib/reports/van-don-carriers';
import { env } from 'cloudflare:workers';
import { locDatabase } from '@/lib/shared/scope-filter';

// Vận đơn theo đơn vị vận chuyển (lib/reports/van-don-carriers.ts), theo kỳ và POS đang chọn.
export async function GET(request: Request) {
  if (!(await getSessionUser())) return unauthorized();
  const p = new URL(request.url).searchParams;
  const start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const db = locDatabase(env.DB, p);
  if (db instanceof Response) return db;
  return Response.json(await vanDonCarriers(requested.length ? requested : [...valid], start, end, undefined, db), { headers: { 'Cache-Control': 'private, no-store' } });
}
