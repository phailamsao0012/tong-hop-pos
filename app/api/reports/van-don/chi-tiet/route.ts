import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE } from '@/lib/shared/report-time';
import { locDatabase, resolveBranchUnit, resolveMktLens } from '@/lib/shared/scope-filter';
import { parseTeam } from '@/lib/teams/team';
import { sentAtReady } from '@/lib/reports/stats';
import { CT_BO_PHAN, laCot } from '@/lib/reports/van-don-chi-tiet';
import { chiTietDon, chiTietReport } from '@/lib/reports/van-don-chi-tiet-report';

const headers = { 'Cache-Control': 'private, no-store' };
const bad = (error: string) => Response.json({ error }, { status: 400, headers });

/** Bảng Vận đơn chi tiết theo bộ phận, POS, từng người. ?cot=<cột>&bp=sale|cskh|mkt|ngoai[&nguoi=][&duan=][&offset=]: danh sách đơn của một số (POS lấy theo posIds). */
export async function GET(request: Request) {
  if (!(await getSessionUser())) return unauthorized();
  const p = new URL(request.url).searchParams, start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) return bad('Khoảng ngày không hợp lệ.');
  const valid = new Set<string>(POS.map((x) => x.id)), asked = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (asked.some((id) => !valid.has(id))) return bad('POS không hợp lệ.');
  const posIds = asked.length ? asked : [...valid];
  const lens = await resolveMktLens(env.DB, p);
  if (lens instanceof Response) return lens;
  const db = locDatabase(env.DB, p, lens);
  if (db instanceof Response) return db;
  const scope = await resolveBranchUnit(p, parseTeam(p.get('team')));
  if (scope instanceof Response) return scope;
  const bySent = await sentAtReady(db), cot = p.get('cot');
  if (cot === null) return Response.json(await chiTietReport(db, posIds, start, end, scope.unit, bySent), { headers });
  const bp = p.get('bp') === 'ngoai' ? 'ngoai' as const : CT_BO_PHAN.find((b) => b.ma === p.get('bp'))?.ma, duAn = p.get('duan'), offset = Number(p.get('offset') ?? 0);
  if (!laCot(cot) || !bp || (duAn !== null && !valid.has(duAn))) return bad('Danh sách không hợp lệ.');
  return Response.json(await chiTietDon(db, posIds, start, end, scope.unit, bySent, { cot, bp, nguoi: p.get('nguoi'), duAn }, Number.isSafeInteger(offset) && offset > 0 ? offset : 0), { headers });
}
