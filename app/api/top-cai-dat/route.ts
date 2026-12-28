import { env } from 'cloudflare:workers';
import { isOwner } from '@/lib/auth/access';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { auditHeaders } from '@/lib/ops/audit';
import { caiDatTop, luuCaiDatTop } from '@/lib/reports/top-bang';
import { BO_PHAN_TOP, TEN_BO_PHAN, kiemCaiDatTop, moTaChiSo } from '@/lib/reports/top-xep';

// Chỉ số xếp Top của từng bộ phận: chỉ chủ hệ thống đặt (anh Vũ 28/12/2026 "vẫn do mình set").
const headers = { 'Cache-Control': 'private, no-store' };
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden();
  return Response.json(await caiDatTop(env.DB), { headers });
}
export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user) || user.actingAs) return forbidden();
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  const v = kiemCaiDatTop(body);
  if (!v) return Response.json({ error: 'Chỉ số xếp hạng không hợp lệ.' }, { status: 400 });
  await luuCaiDatTop(env.DB, v);
  const chu = BO_PHAN_TOP.map((d) => `${TEN_BO_PHAN[d]}: ${moTaChiSo(d, v[d].chiSo).ten}, tối thiểu ${v[d].toiThieu}`).join('; ');
  return Response.json(v, { headers: { ...headers, ...auditHeaders(`Đặt chỉ số Top 1-2-3 (${chu})`, 'top.cai-dat') } });
}
