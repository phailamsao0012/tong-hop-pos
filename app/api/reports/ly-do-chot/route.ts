import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import type { LyDo } from '@/lib/reports/ly-do-chot';
import { NHOM, lyDoOrders, lyDoReport } from '@/lib/reports/ly-do-report';
import { heavyQuery } from '@/lib/shared/heavy-query';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE, daysBetween } from '@/lib/shared/report-time';
import { resolveBranchUnit } from '@/lib/shared/scope-filter';
import { mktTeams } from '@/lib/teams/mkt-teams-source';

// Lý do không chốt của Sale. list=1 trả danh sách đơn của một ô (nhom, sellerId, mktTeam); list=all trả hết đơn đang lọc để xuất Excel.
export async function GET(request: Request) {
  if (!(await getSessionUser())) return unauthorized();
  const p = new URL(request.url).searchParams;
  const start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  if (p.get('team') === 'cskh') return Response.json({ error: 'Tài khoản chỉ xem bộ phận CSKH.' }, { status: 403 });
  const scope = await resolveBranchUnit(p, 'sale');
  if (scope instanceof Response) return scope;
  const { teams } = await mktTeams(env.DB);
  const o = { posIds: requested.length ? requested : [...valid], start, end, unit: scope.unit, teams };
  const list = p.get('list');
  // Kỳ dài đi luồng đọc nặng như các báo cáo nặng khác, không chiếm luồng của trang thường.
  const nang = <T>(chay: () => Promise<T>) => (daysBetween(start, end) > 62 ? heavyQuery(chay) : chay());
  if (list) {
    const nhom = p.get('nhom') ?? '';
    if (nhom && !NHOM.includes(nhom as LyDo)) return Response.json({ error: 'Nhóm lý do không hợp lệ.' }, { status: 400 });
    const r = await nang(() => lyDoOrders(env.DB, { ...o, max: list === 'all' ? 20_000 : 500, loc: { nhom: (nhom as LyDo) || undefined, sellerId: p.get('sellerId') || undefined, mktTeam: p.get('mktTeam') || undefined } }));
    return Response.json(r, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  return Response.json(await nang(() => lyDoReport(env.DB, o)), { headers: { 'Cache-Control': 'private, no-store' } });
}
