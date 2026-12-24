import { guiVoucher } from '@/lib/voucher/duong';
import { suaBo } from '@/lib/voucher/thao-tac';

/** { action: 'bo_to' | 'mo_to', to, lyDo } bỏ hoặc mở lại một tờ; { action: 'sua', bo, ten, han, tuKhoa } sửa loại quà. Chỉ chủ hệ thống. */
export const POST = (request: Request) => guiVoucher(request, 'voucher.bo', suaBo);
