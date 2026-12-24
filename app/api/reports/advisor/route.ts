import { env } from 'cloudflare:workers';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { canView, scopeApi } from '@/lib/auth/access';
import { advisorDemKey, readAdvisorDem } from '@/lib/reports/advisor-dem';
import { POS } from '@/lib/shared/report-model';
import { parseTeam } from '@/lib/teams/team';
import { resolveBranchUnit } from '@/lib/shared/scope-filter';
import { TREND_DEPTS } from '@/lib/reports/trend-period';
const VIEWS = { sale: 'sale-overview', cskh: 'cskh-overview', mkt: 'marketing', vandon: 'van-don' } as const;
const headers = { 'Cache-Control': 'private, no-store' };
// Ban ngày chỉ ĐỌC bản tính đêm (lib/reports/advisor-dem.ts; anh Vũ 07/12/2026 "không được chạy ban ngày"): không chạy câu nào trên bảng đơn,
// không tính sống kể cả khi chưa có bản. Kỳ cố định Hôm qua, không theo bộ lọc kỳ của trang.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const scoped = scopeApi(user, 'GET', new URL(request.url));
  if (scoped.blocked) return forbidden(scoped.blocked);
  const p = scoped.url.searchParams;
  const posIds = [...new Set((p.get('posIds') || POS.map((x) => x.id).join(',')).split(',').filter(Boolean))];
  if (!posIds.length || posIds.some((id) => !POS.some((x) => x.id === id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const unit = await resolveBranchUnit(p, parseTeam(p.get('team')));
  if (unit instanceof Response) return unit;
  const requested = (p.get('depts') ?? '').split(',');
  const depts = TREND_DEPTS.filter((d) => requested.includes(d) && (canView(user, 'overview') || canView(user, VIEWS[d])) && (unit.team === 'all' || d === unit.team || d === 'mkt' || d === 'vandon'));
  if (!depts.length) return forbidden('Không được xem bộ phận này.');
  // Chi nhánh, team con, lăng kính team MKT không có bản tính sẵn.
  const narrowed = !!unit.unit || !!p.get('branch') || !!p.get('mktTeam');
  const key = narrowed ? null : advisorDemKey(posIds, unit.team, depts);
  if (!key) return Response.json({ status: 'scope' }, { headers });
  const saved = await readAdvisorDem(env.DB, key);
  if (!saved) return Response.json({ status: 'missing' }, { headers });
  // Bản tính đêm là số của cả bộ phận: Mentor, Leader đã gán team phải được báo rõ, để không hiểu là số của team mình.
  return Response.json({ status: 'ok', day: saved.day, builtAt: saved.builtAt, ...(user.teamScope ? { chung: true } : {}), ...(saved.body as object) }, { headers });
}
