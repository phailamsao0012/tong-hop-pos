import { chuGui, guiVoucher } from '@/lib/voucher/duong';
import { docGiaTri } from '@/lib/voucher/dien-tu-kiem';
import { dinhMa, goDinh } from '@/lib/voucher/thao-tac-dinh';

/** { ma, ref | sdt + pos, don?, vanDung?, giaTri? } đính mã cho khách; { to, huy: true } gỡ. `don` = null là để chờ đơn, không gửi `don` thì máy chủ hỏi khi khách có đơn hôm nay. */
export const POST = (request: Request) => guiVoucher(request, 'voucher.dinh', (db, user, vao) =>
  vao.huy === true ? goDinh(db, user, chuGui(vao.to)) : dinhMa(db, user, { ma: chuGui(vao.ma), ref: chuGui(vao.ref, 400), sdt: chuGui(vao.sdt), pos: chuGui(vao.pos), don: vao.don === undefined ? undefined : chuGui(vao.don) || null, vanDung: vao.vanDung === true, giaTri: docGiaTri(vao.giaTri) }));
