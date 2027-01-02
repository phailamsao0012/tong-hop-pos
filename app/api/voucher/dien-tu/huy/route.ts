import { chuGui, guiVoucher } from '@/lib/voucher/duong';
import { huyDt } from '@/lib/voucher/dien-tu-viec';

/** { to } huỷ mã chưa dùng. */
export const POST = (request: Request) => guiVoucher(request, 'voucher.dien-tu-huy', (db, user, vao) => huyDt(db, user, chuGui(vao.to)));
