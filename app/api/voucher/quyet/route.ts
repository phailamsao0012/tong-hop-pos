import { guiVoucher } from '@/lib/voucher/duong';
import { quyetViec } from '@/lib/voucher/thao-tac';

/** Nút ở "Cần xem" (chủ hệ thống, giám đốc) và "Đã gọi" (ai có trang). chon = null là hoàn tác. */
export const POST = (request: Request) => guiVoucher(request, 'voucher.quyet', quyetViec);
