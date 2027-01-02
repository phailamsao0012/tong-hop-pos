import { env } from 'cloudflare:workers';
import { isOwner } from '@/lib/auth/access';
import { forbidden, getSessionUser, unauthorized, type SessionUser } from '@/lib/auth/auth';
import { docCanhBao, luiCanhBao, luuCanhBao, type KhoCb } from '@/lib/canh-bao/kho';
import { guiThu, tinCuaCanhBao } from '@/lib/canh-bao/gui';
import { kiemCauHinh, moTaSua, tenCb } from '@/lib/canh-bao/luat';
import { docTeam, type TeamCb } from '@/lib/canh-bao/so';
import { auditHeaders } from '@/lib/ops/audit';
import { POS } from '@/lib/shared/report-model';
import { todayVn } from '@/lib/shared/report-time';

// Trang Cảnh báo (anh Vũ 28/12/2026): chỉ chủ hệ thống xem và sửa.
const headers = { 'Cache-Control': 'private, no-store' };
const loi = (error: string, status = 400) => Response.json({ error }, { status, headers });
const DA_CO_NGUOI_SUA = 'Có người vừa sửa trang này ở máy khác. Tải lại rồi sửa tiếp.';
const tra = (k: KhoCb, team: TeamCb[], them: Record<string, string> = {}) => Response.json({
  ban: k.ban, cauHinh: k.cauHinh, lichSu: k.lichSu.slice(0, 20), coLui: k.lui.length > 0, team: team.map(({ id, ten, boPhan }) => ({ id, ten, boPhan })), pos: POS.map((p) => ({ id: p.id, ten: p.name })),
}, { headers: { ...headers, ...them } });
const ten = (u: SessionUser) => u.displayName || u.email;

async function chu(sua: boolean): Promise<SessionUser | Response> {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  return isOwner(user) && !(sua && user.actingAs) ? user : forbidden();
}
export async function GET() {
  const user = await chu(false);
  if (user instanceof Response) return user;
  const [k, team] = await Promise.all([docCanhBao(env.DB), docTeam(env.DB)]);
  return tra(k, team);
}
/** {ban, cauHinh}: lưu cả cấu hình; `ban` là bản trình duyệt đang giữ. */
export async function PUT(request: Request) {
  const user = await chu(true);
  if (user instanceof Response) return user;
  const body = await request.json().catch(() => null) as { ban?: unknown; cauHinh?: unknown } | null;
  const moi = kiemCauHinh(body?.cauHinh);
  if (!moi) return loi('Cảnh báo chưa hợp lệ, chưa lưu gì.');
  const [k, team] = await Promise.all([docCanhBao(env.DB), docTeam(env.DB)]);
  if (body?.ban !== k.ban) return loi(DA_CO_NGUOI_SUA, 409);
  const tenTeam = new Map(team.map((t) => [t.id, t.ten])), tenPos = new Map<string, string>(POS.map((p) => [p.id, p.name]));
  if (moi.ds.some((a) => a.team.some((t) => !k.cauHinh.ds.find((c) => c.id === a.id)?.team.includes(t) && team.find((x) => x.id === t)?.boPhan !== a.boPhan) || a.pos.some((p) => !tenPos.has(p)))) return loi('Team hoặc POS không hợp lệ.');
  const sua = moTaSua(k.cauHinh, moi, (id) => tenTeam.get(id) ?? 'team đã xoá', (id) => tenPos.get(id) ?? id);
  if (!sua.length) return tra(k, team);
  const cau = sua.join('; ').slice(0, 500), luu = await luuCanhBao(env.DB, k, moi, cau, ten(user), new Date().toISOString());
  return luu ? tra(luu, team, auditHeaders(`Sửa cảnh báo (${cau})`, 'canh-bao.sua')) : loi(DA_CO_NGUOI_SUA, 409);
}
/** {viec:'lui', ban}: hoàn tác lần sửa trước. {viec:'thu', id}: gửi tin của cảnh báo đó cho chính người bấm, không ai khác nhận. */
export async function POST(request: Request) {
  const user = await chu(true);
  if (user instanceof Response) return user;
  const body = await request.json().catch(() => null) as { viec?: unknown; ban?: unknown; id?: unknown } | null;
  const k = await docCanhBao(env.DB);
  if (body?.viec === 'lui') {
    if (body.ban !== k.ban) return loi(DA_CO_NGUOI_SUA, 409);
    if (!k.lui.length) return loi('Không còn lần sửa nào để hoàn tác.');
    const ra = await luiCanhBao(env.DB, k, ten(user), new Date().toISOString());
    return ra ? tra(ra, await docTeam(env.DB), auditHeaders('Hoàn tác lần sửa cảnh báo gần nhất', 'canh-bao.hoan-tac')) : loi(DA_CO_NGUOI_SUA, 409);
  }
  const a = body?.viec === 'thu' ? k.cauHinh.ds.find((x) => x.id === body.id) : undefined;
  if (!a) return loi('Không có cảnh báo này.');
  const tin = await tinCuaCanhBao(env.DB, k.cauHinh, a, todayVn(), Date.now());
  const r = await guiThu(env.DB, k.cauHinh, a, tin, user.userId);
  return Response.json({ ...r, khongCoTin: !tin.length }, { headers: { ...headers, ...auditHeaders(`Gửi thử cảnh báo ${tenCb(a)} cho chính mình`, 'canh-bao.gui-thu') } });
}
