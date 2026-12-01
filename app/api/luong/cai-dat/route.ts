import { env } from 'cloudflare:workers';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { auditHeaders } from '@/lib/ops/audit';
import { kiemCaiDat, kiemGan, readLuongSettings, saveLuongSettings } from '@/lib/luong/cai-dat';

// Cài đặt cơ chế hoa hồng và gán cơ chế từng người (lib/luong/cai-dat.ts): chỉ chủ hệ thống đọc và sửa (anh Vũ 30/11/2026).
const headers = { 'Cache-Control': 'private, no-store' };
/** Lỗi 400 cũng khai nhật ký, để worker không chép nội dung gửi lên (có bậc, phần trăm) vào audit_log. */
const bad = (error: string) => Response.json({ error }, { status: 400, headers: { ...headers, ...auditHeaders(`Lưu cơ chế hoa hồng lỗi: ${error}`, 'luong.cai-dat') } });

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden();
  return Response.json(await readLuongSettings(env.DB), { headers });
}

/** Body: { caiDat?: { coChe, posNhomGaMycos, teamNhomGaMycos? }, gan?: { [mã người]: mã cơ chế | null } }; phần nào gửi thì lưu phần đó.
 *  Mã team nhóm Gà và Mycos không còn ở Chia team (team CSKH) bị bỏ khi lưu. */
export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user) || user.actingAs) return forbidden();
  let body: { caiDat?: unknown; gan?: unknown };
  try { body = await request.json(); } catch { return bad('JSON không hợp lệ.'); }
  if (!body || typeof body !== 'object' || (body.caiDat === undefined && body.gan === undefined)) return bad('Không có gì để lưu.');
  const c = body.caiDat === undefined ? null : kiemCaiDat(body.caiDat, (await readLuongSettings(env.DB)).teamCskh.map((t) => t.id));
  if (c && !c.caiDat) return bad(c.loi ?? 'Cài đặt không hợp lệ.');
  const g = body.gan === undefined ? null : kiemGan(body.gan);
  if (g && !g.gan) return bad(g.loi ?? 'Gán cơ chế không hợp lệ.');
  await saveLuongSettings(env.DB, { caiDat: c?.caiDat, gan: g?.gan }, user.displayName || user.email, new Date().toISOString());
  // Nhật ký (worker ghi audit_log theo header này thay cho nội dung gửi lên): chỉ ghi phần nào được sửa, không ghi bậc, phần trăm hay tiền.
  const summary = [c?.caiDat ? `Sửa cơ chế hoa hồng: ${c.caiDat.coChe.map((x) => x.id).join(', ') || 'không còn cơ chế nào'}; team nhóm Gà và Mycos: ${c.caiDat.teamNhomGaMycos.length ? `${c.caiDat.teamNhomGaMycos.length} team` : 'chưa chọn (theo POS chính)'}` : '', g?.gan ? `Gán cơ chế tay: ${Object.keys(g.gan).length} người` : ''].filter(Boolean).join('; ');
  return Response.json({ ok: true, ...(await readLuongSettings(env.DB)) }, { headers: { ...headers, ...auditHeaders(summary, 'luong.cai-dat') } });
}
