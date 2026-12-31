import { env } from 'cloudflare:workers';
import { allowedPos, canView } from '@/lib/auth/access';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { caiDatTop, nguoiCungTeam, nguoiTop } from '@/lib/reports/top-bang';
import { BO_PHAN_TOP, TRANG_TOP, catTop, moTaChiSo, xepTop, type TraLoiTop } from '@/lib/reports/top-xep';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE, daysBetween } from '@/lib/shared/report-time';

// Top 1-2-3 từng bộ phận (28/12/2026): ?boPhan=sale|cskh|mkt&start&end&posIds. Nhân viên chỉ nhận ba dòng đầu và dòng của mình.
// Nhân viên, mentor, leader: xếp hạng lại trong team mình, không trả gì về người ngoài team (anh Vũ 31/12/2026).
const bad = (error: string) => Response.json({ error }, { status: 400 });
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const dept = BO_PHAN_TOP.find((d) => d === p.get('boPhan'));
  if (!dept) return bad('Bộ phận không hợp lệ.');
  if (!canView(user, TRANG_TOP[dept]) || (user.team !== 'all' && !user.teamScope && user.team !== dept)) return forbidden();
  const start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end || daysBetween(start, end) > 400) return bad('Khoảng ngày không hợp lệ.');
  const hoi = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (hoi.some((id) => !POS.some((x) => x.id === id))) return bad('POS không hợp lệ.');
  const duoc = allowedPos(user), posIds = hoi.length ? hoi.filter((id) => duoc.includes(id)) : duoc;
  if (!posIds.length) return forbidden();
  const [caiDat, caPhong] = await Promise.all([caiDatTop(env.DB), nguoiTop(env.DB, dept, posIds, start, end)]);
  const { chiSo, toiThieu } = caiDat[dept], caBang = user.role !== 'staff';
  const minh = user.phamVi?.nguoi.map((x) => x.id) ?? [];
  const trong = !user.teamScope ? null : new Set(caBang ? user.nguoiXem ?? [] : await nguoiCungTeam(env.DB, dept, minh));
  const nguoi = trong ? caPhong.filter((n) => trong.has(n.id)) : caPhong;
  const body: TraLoiTop = {
    boPhan: dept, caBang, chiSo, ...moTaChiSo(dept, chiSo), toiThieu, start, end, trongTeam: !!trong,
    ...catTop(xepTop(nguoi, caiDat[dept]), { caBang, minh, xemDuoc: user.teamScope ? user.nguoiXem ?? [] : null }),
  };
  return Response.json(body, { headers: { 'Cache-Control': 'private, no-store' } });
}
