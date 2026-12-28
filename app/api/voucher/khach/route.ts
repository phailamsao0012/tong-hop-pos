import { choNhipTim } from '@/lib/reports/customer-find';
import { chuGui, guiVoucher } from '@/lib/voucher/duong';
import { timKhach } from '@/lib/voucher/thao-tac-dinh';

/** { q } vài số điện thoại hoặc vài chữ của tên. Chung nhịp và trần mỗi phút với ô tìm khách của app. */
export const POST = (request: Request) => guiVoucher(request, 'voucher.khach', async (db, user, vao) => {
  const nhip = await choNhipTim(user.userId);
  if (!nhip.ok) return Response.json({ error: 'Tìm nhiều quá, chờ ít giây rồi thử lại.' }, { status: 429, headers: { 'Retry-After': nhip.reason === 'burst' ? '1' : '15' } });
  return timKhach(db, user, chuGui(vao.q, 60));
});
