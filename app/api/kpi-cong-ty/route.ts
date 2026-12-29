import { env } from 'cloudflare:workers';
import { isOwner } from '@/lib/auth/access';
import { forbidden, getSessionUser, unauthorized, type SessionUser } from '@/lib/auth/auth';
import { auditHeaders } from '@/lib/ops/audit';
import { kiemSua } from '@/lib/kpi/kpi-ap-dung';
import { docKho, ghiLichSuKpi, luiKpiCongTy, luuKpiCongTy, tenNguoi, trangKpiCongTy, type DongLichSuKpi } from '@/lib/kpi/kpi-cong-ty';
import { todayVn } from '@/lib/shared/report-time';

// KPI công ty theo nhóm (bộ phận × dự án chính), nhóm của từng người, "Không tính KPI" và lịch sử đặt KPI (29/12/2026). Chỉ chủ hệ thống.
const headers = { 'Cache-Control': 'private, no-store' };
const THANG = /^\d{4}-(0[1-9]|1[0-2])$/;
const loi = (error: string, status = 400) => Response.json({ error }, { status, headers });
const DA_CO_NGUOI_SUA = 'KPI công ty vừa được người khác đổi. Tải lại rồi sửa tiếp.';

async function chu(sua: boolean): Promise<SessionUser | Response> {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  return isOwner(user) && !(sua && user.actingAs) ? user : forbidden();
}
export async function GET(request: Request) {
  const user = await chu(false);
  if (user instanceof Response) return user;
  const thang = new URL(request.url).searchParams.get('month') ?? '';
  return THANG.test(thang) ? Response.json(await trangKpiCongTy(env.DB, thang), { headers }) : loi('Tháng không hợp lệ.');
}
/** {month, ban, sua}: lưu các ô vừa đổi; {month, ban, viec:'lui'}: hoàn tác lần lưu KPI công ty gần nhất. `ban` là bản trình duyệt đang giữ. */
export async function PUT(request: Request) {
  const user = await chu(true);
  if (user instanceof Response) return user;
  const body = await request.json().catch(() => null) as { month?: unknown; ban?: unknown; sua?: unknown; viec?: unknown } | null;
  const thang = typeof body?.month === 'string' ? body.month : '';
  if (!body || !THANG.test(thang)) return loi('Dữ liệu không hợp lệ.');
  const k = await docKho(env.DB), boi = user.displayName || user.email, luc = new Date().toISOString();
  if (body.ban !== k.ban) return loi(DA_CO_NGUOI_SUA, 409);
  const xong = async (kho: typeof k, dong: DongLichSuKpi | null, nhatKy: [string, string]) => {
    if (dong) await ghiLichSuKpi(env.DB, dong);
    return Response.json(await trangKpiCongTy(env.DB, thang, kho), { headers: { ...headers, ...(dong ? auditHeaders(...nhatKy) : {}) } });
  };
  if (body.viec === 'lui') {
    if (!k.lui.length) return loi('Không còn lần sửa nào để hoàn tác.');
    const ra = await luiKpiCongTy(env.DB, k, luc);
    return ra ? xong(ra.kho, { luc, boi, thang: ra.thang[0] ?? thang, chu: [`Hoàn tác lần sửa KPI công ty của ${ra.boi}`] }, ['Hoàn tác lần sửa KPI công ty', 'kpi-cong-ty.hoan-tac']) : loi(DA_CO_NGUOI_SUA, 409);
  }
  const sua = kiemSua(body.sua);
  if (!sua) return loi('KPI không hợp lệ.');
  const ten = await tenNguoi(env.DB, [...Object.keys(sua.tay ?? {}), ...Object.keys(sua.khong ?? {})]);
  const ra = await luuKpiCongTy(env.DB, k, thang, todayVn().slice(0, 7), sua, (id) => ten.get(id) ?? 'Người không còn trên Pancake', boi, luc);
  if (!ra) return loi(DA_CO_NGUOI_SUA, 409);
  return xong(ra.kho, ra.chu.length ? { luc, boi, thang, chu: ra.chu } : null, [`Đổi KPI công ty tháng ${thang} (${ra.chu.length} chỗ)`, 'kpi-cong-ty.sua']);
}
