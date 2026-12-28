import { env } from 'cloudflare:workers';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { auditHeaders } from '@/lib/ops/audit';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE } from '@/lib/shared/report-time';
import { locDatabase, resolveBranchUnit, resolveMktLens } from '@/lib/shared/scope-filter';
import { parseTeam } from '@/lib/teams/team';
import { BO_RA, kiemCho, type ChoChieu, type ChoNhom } from '@/lib/reports/cho-xac-nhan';
import { choDon, choReport, luuCho } from '@/lib/reports/cho-xac-nhan-report';

const headers = { 'Cache-Control': 'private, no-store' };
const bad = (error: string) => Response.json({ error }, { status: 400, headers });

/** Thời gian chờ Vận đơn xác nhận theo kỳ, POS, team và bộ lọc đang chọn. ?ds=<nhóm>[&qua=1][&chieu=vd|sale|pos&ma=…][&offset=]: danh sách đơn của một số. */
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
  const ds = p.get('ds');
  if (ds === null) return Response.json(await choReport(db, posIds, start, end, scope.unit), { headers });
  const chieu = p.get('chieu'), offset = Number(p.get('offset') ?? 0);
  if (!['xong', 'ngoaiGio', 'dangCho', ...BO_RA].includes(ds) || (chieu !== null && !['vd', 'sale', 'pos'].includes(chieu))) return bad('Danh sách không hợp lệ.');
  return Response.json(await choDon(db, posIds, start, end, scope.unit, { nhom: ds as ChoNhom, qua: p.get('qua') === '1', chieu: (chieu ?? undefined) as ChoChieu | undefined, ma: p.get('ma') ?? '' }, Number.isSafeInteger(offset) && offset > 0 ? offset : 0), { headers });
}

/** Ngưỡng chờ lâu và giờ làm của Vận đơn: chỉ chủ hệ thống sửa. Body { nguong, tu, den } (phút). */
export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user) || user.actingAs) return forbidden();
  let body: unknown;
  try { body = await request.json(); } catch { return bad('JSON không hợp lệ.'); }
  const k = kiemCho(body);
  if (!k.caiDat) return bad(k.loi ?? 'Cài đặt không hợp lệ.');
  await luuCho(env.DB, k.caiDat, new Date().toISOString());
  return Response.json({ ok: true, caiDat: k.caiDat }, { headers: { ...headers, ...auditHeaders(`Thời gian chờ Vận đơn: ngưỡng ${k.caiDat.nguong} phút, giờ làm ${k.caiDat.tu}–${k.caiDat.den} (phút trong ngày)`, 'van-don.cho') } });
}
