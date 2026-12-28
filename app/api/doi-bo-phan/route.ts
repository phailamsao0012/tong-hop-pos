import { env } from 'cloudflare:workers';
import { isOwner } from '@/lib/auth/access';
import { forbidden, getSessionUser, unauthorized, type SessionUser } from '@/lib/auth/auth';
import { auditHeaders } from '@/lib/ops/audit';
import { POS } from '@/lib/shared/report-model';
import { docDoi, docNguoiDoi, kiemDoi, luiDoi, luuDoi, moTaDoi, type KhoDoi, type NguoiDoi } from '@/lib/teams/doi-bo-phan';

// Bảng "Đổi bộ phận, dự án" (28/12/2026): chỉ chủ hệ thống xem và sửa. Chỉ áp cho bảng Chi tiết theo người ở trang Vận đơn.
const headers = { 'Cache-Control': 'private, no-store' };
const loi = (error: string, status = 400) => Response.json({ error }, { status, headers });
const DA_CO_NGUOI_SUA = 'Có người vừa sửa bảng này ở máy khác. Tải lại rồi sửa tiếp.';

async function chu(sua: boolean): Promise<SessionUser | Response> {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  return isOwner(user) && !(sua && user.actingAs) ? user : forbidden();
}
const tra = (k: KhoDoi, nguoi: NguoiDoi[], them: Record<string, string> = {}) =>
  Response.json({ ban: k.ban, ds: k.ds, lichSu: k.lichSu.slice(0, 20), coLui: k.lui.length > 0, nguoi, pos: POS.map((p) => ({ id: p.id, ten: p.name })) }, { headers: { ...headers, ...them } });

export async function GET() {
  const user = await chu(false);
  if (user instanceof Response) return user;
  const [k, nguoi] = await Promise.all([docDoi(env.DB), docNguoiDoi(env.DB)]);
  return tra(k, nguoi);
}
/** {ban, ds}: lưu cả bảng; {viec:'lui', ban}: hoàn tác lần sửa trước. `ban` là bản trình duyệt đang giữ. */
export async function PUT(request: Request) {
  const user = await chu(true);
  if (user instanceof Response) return user;
  const body = await request.json().catch(() => null) as { ban?: unknown; ds?: unknown; viec?: unknown } | null;
  const [k, nguoi] = await Promise.all([docDoi(env.DB), docNguoiDoi(env.DB)]), boi = user.displayName || user.email, luc = new Date().toISOString();
  if (body?.ban !== k.ban) return loi(DA_CO_NGUOI_SUA, 409);
  if (body.viec === 'lui') {
    if (!k.lui.length) return loi('Không còn lần sửa nào để hoàn tác.');
    const ra = await luiDoi(env.DB, k, boi, luc);
    return ra ? tra(ra, nguoi, auditHeaders('Hoàn tác lần sửa bảng Đổi bộ phận, dự án', 'doi-bo-phan.hoan-tac')) : loi(DA_CO_NGUOI_SUA, 409);
  }
  const moi = kiemDoi(body.ds);
  if (!moi.ds) return loi(moi.loi);
  const ten = new Map(nguoi.map((n) => [n.id, n.ten]));
  if (moi.ds.some((d) => !ten.has(d.nguoi) && !k.ds.some((c) => c.nguoi === d.nguoi))) return loi('Có người không còn trên Pancake.');
  const sua = moTaDoi(k.ds, moi.ds, (ma) => ten.get(ma) ?? 'Người không còn trên Pancake');
  if (!sua.length) return tra(k, nguoi);
  const cau = sua.join('; ').slice(0, 500), luu = await luuDoi(env.DB, k, moi.ds, cau, boi, luc);
  return luu ? tra(luu, nguoi, auditHeaders(`Đổi bộ phận, dự án (${cau})`, 'doi-bo-phan.sua')) : loi(DA_CO_NGUOI_SUA, 409);
}
