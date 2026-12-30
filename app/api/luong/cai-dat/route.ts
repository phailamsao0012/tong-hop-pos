import { env } from 'cloudflare:workers';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { auditHeaders } from '@/lib/ops/audit';
import { POS } from '@/lib/shared/report-model';
import { todayVn } from '@/lib/shared/report-time';
import { hoanTacLuong, readLichSuLuong, suaLuong, teamCuaLuong } from '@/lib/luong/cai-dat';
import { hoaHongReport } from '@/lib/luong/hoa-hong-report';
import { MA_CO_CHE, TEN_CO_CHE, TEN_VAN_PHONG, VAN_PHONG, type MaCoChe } from '@/lib/luong/hoa-hong-rules';
import { kiemSua, type SuaLuong } from '@/lib/luong/muc-luong';
import { laThang } from '@/lib/luong/phien-ban';

// Đường lưu DUY NHẤT của mục Lương (anh Vũ 28/12/2026): mỗi lần gửi một chỗ sửa, trả ngay bảng đã tính lại. Chỉ chủ hệ thống.
const headers = { 'Cache-Control': 'private, no-store' };
/** Lỗi 400 cũng khai nhật ký, để worker không chép nội dung gửi lên (có lương, phần trăm) vào audit_log. */
const bad = (error: string) => Response.json({ error }, { status: 400, headers: { ...headers, ...auditHeaders(`Sửa mục Lương lỗi: ${error}`, 'luong.cai-dat') } });
const bangMoi = async (thang: string) => ({ baoCao: await hoaHongReport(env.DB, thang, todayVn()), ...(await readLichSuLuong(env.DB)) });

/** Lịch sử sửa: ai, lúc nào, từ số nào sang số nào. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden();
  return Response.json(await readLichSuLuong(env.DB), { headers });
}

/** Nhật ký chung chỉ ghi sửa phần nào, không ghi tiền, phần trăm. */
const tomTat = (s: SuaLuong) => {
  if (s.loai === 'pos') return 'POS theo dự án';
  if (s.loai === 've-chung') return `một người (${s.id.slice(0, 8)}): về mức chung`;
  const ten: Record<string, string> = { coChe: 'nhóm', vanPhong: 'văn phòng', luongCoBan: 'lương cơ bản', phanTram: 'phần trăm', moc: 'mốc hoa hồng', kpi: 'mốc lương cơ bản', thuViec: 'mốc thử việc', phanTramThuViec: 'phần trăm thử việc' };
  return `${s.loai === 'team' ? `${s.ids.length} team` : s.loai === 'nhom' ? `nhóm ${TEN_CO_CHE[s.ma]}` : s.loai === 'van-phong' ? `nhóm ${TEN_CO_CHE[s.ma]}, ${TEN_VAN_PHONG[s.vp]}` : `một người (${s.id.slice(0, 8)})`}: ${Object.keys(s.dat).map((k) => ten[k] ?? k).join(', ')}`;
};

/** Body: { sua, thang: yyyy-mm, caThangTruoc?: bool, nhom?, vanPhong?, team?: nhóm, văn phòng, team đang áp của người đó (để ghi lịch sử) }. */
export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user) || user.actingAs) return forbidden();
  let body: { sua?: unknown; thang?: unknown; caThangTruoc?: unknown; nhom?: unknown; vanPhong?: unknown; team?: unknown };
  try { body = await request.json(); } catch { return bad('JSON không hợp lệ.'); }
  const thangNay = todayVn().slice(0, 7);
  if (!laThang(body?.thang) || body.thang > thangNay) return bad('Tháng không hợp lệ.');
  const teams = await teamCuaLuong(env.DB);
  const { sua, loi } = kiemSua(body.sua, POS.map((p) => p.id), teams);
  if (!sua) return bad(loi ?? 'Không có gì để lưu.');
  const nhomCua = MA_CO_CHE.find((m) => m === body.nhom) ?? null as MaCoChe | null;
  const vpCua = VAN_PHONG.find((v) => v === body.vanPhong) ?? null;
  const caThangTruoc = body.caThangTruoc === true;
  const chu = await suaLuong(env.DB, { sua, thang: body.thang, thangNay, caThangTruoc, nhomCua, vpCua, teamCua: teams.find((t) => t.id === body.team)?.id ?? null }, user.displayName || user.email, new Date().toISOString());
  const pham = caThangTruoc ? 'áp cả tháng trước' : body.thang < thangNay ? `chỉ tháng ${body.thang}` : `áp từ tháng ${body.thang}`;
  return Response.json({ ok: true, chu, ...(await bangMoi(body.thang)) }, { headers: { ...headers, ...auditHeaders(`Sửa mục Lương, ${tomTat(sua)} (${pham})`, 'luong.cai-dat') } });
}

/** Body: { action: 'hoan-tac', thang }: bỏ lần sửa gần nhất. */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user) || user.actingAs) return forbidden();
  let body: { action?: unknown; thang?: unknown };
  try { body = await request.json(); } catch { return bad('JSON không hợp lệ.'); }
  if (body?.action !== 'hoan-tac' || !laThang(body.thang)) return bad('Thao tác không hợp lệ.');
  const chu = await hoanTacLuong(env.DB, user.displayName || user.email, new Date().toISOString());
  if (chu === null) return bad('Không còn lần sửa nào hoàn tác được.');
  return Response.json({ ok: true, chu, ...(await bangMoi(body.thang)) }, { headers: { ...headers, ...auditHeaders('Hoàn tác lần sửa mục Lương gần nhất', 'luong.cai-dat') } });
}
