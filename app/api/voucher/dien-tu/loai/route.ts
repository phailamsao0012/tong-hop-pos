import { guiVoucher } from '@/lib/voucher/duong';
import { luuLoai } from '@/lib/voucher/dien-tu-viec';

/** Thêm hoặc sửa loại voucher điện tử: tên, ngày, mức giảm, hình hai mặt. Chỉ chủ hệ thống. */
export const POST = (request: Request) => guiVoucher(request, 'voucher.dien-tu-loai', luuLoai);
