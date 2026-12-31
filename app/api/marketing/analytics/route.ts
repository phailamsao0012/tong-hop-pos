import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { longOrNow } from '@/lib/ops/long-response';
import { mktAnalytics } from '@/lib/reports/mkt-analytics';
import { POS } from '@/lib/shared/report-model';
import { mscopeIds } from '@/lib/shared/scope-filter';
import { DATE_RE } from '@/lib/shared/report-time';
import { parseTeam } from '@/lib/teams/team';

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const text = (k: string, max: number) => { const v = p.get(k); return v === null ? null : v.trim().slice(0, max); };
  const marketerId = text('marketerId', 120) || null, teamId = text('teamId', 120) || null, product = text('product', 200), saleTeam = text('saleTeam', 2500) || null;
  return longOrNow(request, user.userId, start, end, async () => ({ status: 200, body: await mktAnalytics({ chiNguoi: mscopeIds(p), posIds: requested.length ? requested : [...valid], start, end, marketerId, teamId, product, team: parseTeam(p.get('team')), saleTeam, theoNgay: p.get('theoNgay') === '1', gio: p.get('gio') === '1' }) }));
}
