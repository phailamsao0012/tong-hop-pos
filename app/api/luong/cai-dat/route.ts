import { env } from 'cloudflare:workers';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { auditHeaders } from '@/lib/ops/audit';
import { kiemCaiDat, kiemGan, readLuongSettings, revertLuongSettings, saveLuongSettings } from '@/lib/luong/cai-dat';
import { kiemRieng, laThang } from '@/lib/luong/phien-ban';

// Cài đặt cơ chế hoa hồng và gán cơ chế từng người (lib/luong/cai-dat.ts): chỉ chủ hệ thống đọc và sửa (anh Vũ 30/11/2026).
const headers = { 'Cache-Control': 'private, no-store' };
/** Lỗi 400 cũng khai nhật ký, để worker không chép nội dung gửi lên (có bậc, phần trăm) vào audit_log. */
const bad = (error: string) => Response.json({ error }, { status: 400, headers: { ...headers, ...auditHeaders(`Lưu cơ chế hoa hồng lỗi: ${error}`, 'luong.cai-dat') } });

/** ?thang=yyyy-mm: bản áp cho tháng đó (sửa ở trang Lương, 09/12/2026); không có = bản gốc. */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden();
  const thang = new URL(request.url).searchParams.get('thang');
  return Response.json(await readLuongSettings(env.DB, laThang(thang) ? thang : null), { headers });
}

/** Body: { caiDat?: { coChe, posDuAn }, rieng?: { [mã người]: % }, gan?: { [mã người]: mã cơ chế | null }, thang?: yyyy-mm, caThangTruoc?: bool };
 *  phần nào gửi thì lưu phần đó. Một POS chỉ thuộc một dự án. Có thang: cài đặt và tỉ lệ riêng áp từ tháng đó trở đi (09/12/2026). */
export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user) || user.actingAs) return forbidden();
  let body: { caiDat?: unknown; gan?: unknown; rieng?: unknown; thang?: unknown; caThangTruoc?: unknown };
  try { body = await request.json(); } catch { return bad('JSON không hợp lệ.'); }
  if (!body || typeof body !== 'object' || (body.caiDat === undefined && body.gan === undefined && body.rieng === undefined)) return bad('Không có gì để lưu.');
  if (body.thang !== undefined && body.thang !== null && !laThang(body.thang)) return bad('Tháng không hợp lệ.');
  const thang = laThang(body.thang) ? body.thang : null;
  const r = body.rieng === undefined ? null : kiemRieng(body.rieng);
  if (r && !r.rieng) return bad(r.loi ?? 'Tỉ lệ riêng không hợp lệ.');
  const c = body.caiDat === undefined ? null : kiemCaiDat(body.caiDat);
  if (c && !c.caiDat) return bad(c.loi ?? 'Cài đặt không hợp lệ.');
  const g = body.gan === undefined ? null : kiemGan(body.gan);
  if (g && !g.gan) return bad(g.loi ?? 'Gán cơ chế không hợp lệ.');
  await saveLuongSettings(env.DB, { caiDat: c?.caiDat, rieng: r?.rieng, gan: g?.gan, thang, caThangTruoc: body.caThangTruoc === true }, user.displayName || user.email, new Date().toISOString());
  // Nhật ký (worker ghi audit_log theo header này thay cho nội dung gửi lên): chỉ ghi phần nào được sửa, không ghi bậc, phần trăm hay tiền.
  const summary = [c?.caiDat ? `Sửa cơ chế hoa hồng: ${c.caiDat.coChe.map((x) => x.id).join(', ') || 'không còn cơ chế nào'}; POS theo dự án: ${Object.values(c.caiDat.posDuAn).reduce((n, l) => n + l.length, 0)} POS` : '', r?.rieng ? `Tỉ lệ riêng: ${Object.keys(r.rieng).length} người` : '', (c?.caiDat || r?.rieng) ? (thang && body.caThangTruoc !== true ? `áp từ tháng ${thang}` : 'áp mọi tháng') : '', g?.gan ? `Gán cơ chế tay: ${Object.keys(g.gan).length} người` : ''].filter(Boolean).join('; ');
  return Response.json({ ok: true, ...(await readLuongSettings(env.DB, thang)) }, { headers: { ...headers, ...auditHeaders(summary, 'luong.cai-dat') } });
}

/** Body: { action: 've-ban-truoc', thang? }: về bản cơ chế trước lần lưu gần nhất (09/12/2026). */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user) || user.actingAs) return forbidden();
  let body: { action?: unknown; thang?: unknown };
  try { body = await request.json(); } catch { return bad('JSON không hợp lệ.'); }
  if (body?.action !== 've-ban-truoc') return bad('Thao tác không hợp lệ.');
  const bo = await revertLuongSettings(env.DB, new Date().toISOString());
  if (!bo) return bad('Không còn bản trước để quay lại.');
  const thang = laThang(body.thang) ? body.thang : null;
  const summary = `Về bản cơ chế trước: bỏ lần lưu của ${bo.boi} lúc ${bo.luc}${bo.thang && !bo.caThangTruoc ? ` (áp từ tháng ${bo.thang})` : ' (áp mọi tháng)'}`;
  return Response.json({ ok: true, ...(await readLuongSettings(env.DB, thang)) }, { headers: { ...headers, ...auditHeaders(summary, 'luong.cai-dat') } });
}
