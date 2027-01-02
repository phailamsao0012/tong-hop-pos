import { env } from 'cloudflare:workers';
import { canView } from '@/lib/auth/access';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { auditHeaders } from '@/lib/ops/audit';
import { checkSearchLimit } from '@/lib/shared/search-limit';
import { cam, chuGui, CHUA_MO, guiVoucher } from '@/lib/voucher/duong';
import { docGiaTri, moKhach } from '@/lib/voucher/dien-tu-kiem';
import { kiemGhi, laSdt } from '@/lib/voucher/thao-tac';

/** ?q= như POST bên dưới. Giữ cho bản app iPhone cũ. */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!canView(user, 'voucher')) return cam(CHUA_MO, 'trang');
  const q = new URL(request.url).searchParams.get('q') ?? '';
  const nhanh = laSdt(q) ? await checkSearchLimit(env, user.userId) : null;
  if (nhanh) return nhanh;
  // Nhật ký ghi tờ số mấy, không ghi chữ đã tra: chữ đó là mã đổi được quà.
  const { body, ghi } = await kiemGhi(env.DB, user, q);
  return Response.json(body, { headers: { 'Cache-Control': 'private, no-store', ...auditHeaders(ghi, 'voucher.kiem') } });
}
/** { ma, ref | sdt + pos, giaTri } chữ quét được từ QR, 6 ký tự cuối, hoặc đủ số điện thoại khách. Khách đang mua và giá trị đơn chỉ dùng cho voucher điện tử. Mã nằm trong thân, không nằm trong địa chỉ. */
export const POST = (request: Request) => guiVoucher(request, 'voucher.kiem', async (db, user, vao) => {
  const q = chuGui(vao.ma);
  return (laSdt(q) ? await checkSearchLimit(env, user.userId) : null) ?? kiemGhi(db, user, q, Date.now(), { mua: await moKhach(user, { ref: chuGui(vao.ref, 400), sdt: chuGui(vao.sdt), pos: chuGui(vao.pos) }), giaTri: docGiaTri(vao.giaTri) });
});
