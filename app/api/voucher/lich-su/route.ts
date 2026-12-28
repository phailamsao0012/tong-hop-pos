import { chuGui, guiVoucher } from '@/lib/voucher/duong';
import { lichSuTo, type LichSuTo } from '@/lib/voucher/lich-su';

/** { to } dòng thời gian của một tờ. Chỉ đọc: không có đường sửa hay xoá lịch sử. */
export const POST = (request: Request) => guiVoucher<LichSuTo | { error: string }>(request, 'voucher.lich-su', async (db, user, vao) => {
  const to = chuGui(vao.to), r = await lichSuTo(db, user, to);
  return r ? { body: r, ghi: `Xem lịch sử voucher tờ số ${to}` } : { status: 404, body: { error: 'Không thấy tờ này.' }, ghi: 'Xem lịch sử voucher: không có tờ' };
});
