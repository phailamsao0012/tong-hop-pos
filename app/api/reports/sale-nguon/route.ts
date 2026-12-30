import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE, daysBetween } from '@/lib/shared/report-time';
import { resolveBranchUnit } from '@/lib/shared/scope-filter';
import { mktTeams } from '@/lib/teams/mkt-teams-source';
import { NO_TEAM, analyzeSources, marketerTeams, saleChiTietRows, sellerNames, sourceOrders, sourceRows, tachSale } from '@/lib/reports/sale-nguon';

// Bảng "Sale × nguồn MKT" ở Tổng quan Sale (plan 2026-12-07-chot-theo-nguon, anh Vũ 08/12/2026): tỷ lệ chốt từng Sale tách theo team MKT.
// list=1&sellerId=&mktTeam= trả danh sách đơn của một ô (giữ POS, kỳ, phạm vi Sale).
const MAX_DAYS = 120;
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end || daysBetween(start, end) > MAX_DAYS) return Response.json({ error: 'Khoảng ngày không hợp lệ (tối đa 120 ngày).' }, { status: 400 });
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const posIds = requested.length ? requested : POS.map((x) => x.id);
  const scope = await resolveBranchUnit(p, 'sale');
  if (scope instanceof Response) return scope;
  const db = env.DB;
  const { teams } = await mktTeams(db);
  // tach=1&sellerId=: một Sale thấp ở ca nào, cửa hàng nào, nguồn nào (khung chi tiết của Cần xem, anh Vũ 30/12/2026).
  if (p.get('tach') === '1') {
    const sellerId = p.get('sellerId') ?? '';
    if (!sellerId) return Response.json({ error: 'Thiếu người bán.' }, { status: 400 });
    return Response.json(tachSale(await saleChiTietRows(db, posIds, start, end, sellerId, scope.unit), teams), { headers: { 'Cache-Control': 'private, no-store' } });
  }
  if (p.get('list') === '1') {
    const sellerId = p.get('sellerId') ?? '', team = p.get('mktTeam') ?? '';
    if (!sellerId || (team !== NO_TEAM && !teams.some((t) => t.id === team))) return Response.json({ error: 'Thiếu người bán hoặc team MKT.' }, { status: 400 });
    const teamOf = marketerTeams(teams);
    const orders = await sourceOrders(db, posIds, start, end, sellerId, (m) => (teamOf.get(m)?.id ?? NO_TEAM) === team, scope.unit);
    return Response.json({ orders }, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  const rows = await sourceRows(db, posIds, start, end, scope.unit);
  const analysis = analyzeSources(rows, teams, await sellerNames(db, [...new Set(rows.map((r) => r.seller_id))]));
  return Response.json(analysis, { headers: { 'Cache-Control': 'private, no-store' } });
}
