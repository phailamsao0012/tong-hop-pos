import { env } from 'cloudflare:workers';
import { canView } from '@/lib/auth/access';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { cam, chuGui, CHUA_MO, guiVoucher } from '@/lib/voucher/duong';
import { taoDt, trangDienTu } from '@/lib/voucher/dien-tu-viec';

/** Loại voucher điện tử, số tổng và danh sách voucher người này được xem. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!canView(user, 'voucher')) return cam(CHUA_MO, 'trang');
  return Response.json(await trangDienTu(env.DB, user), { headers: { 'Cache-Control': 'private, no-store' } });
}
/** { bo, ref | sdt + pos } tạo mã và gắn cho khách. Khách đã có thì trả lại voucher cũ. */
export const POST = (request: Request) => guiVoucher(request, 'voucher.dien-tu', (db, user, vao) =>
  taoDt(db, user, { bo: vao.bo, ref: chuGui(vao.ref, 400), sdt: chuGui(vao.sdt), pos: chuGui(vao.pos) }));
