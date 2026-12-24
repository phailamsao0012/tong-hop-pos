import { guiVoucher } from '@/lib/voucher/duong';
import { huyPhat, phatTo } from '@/lib/voucher/thao-tac';

const chu = (x: unknown) => (typeof x === 'string' || typeof x === 'number' ? String(x).slice(0, 200) : '');
/** { ma, don, pos? } gắn tờ với đơn của gói hàng; { to, huy: true } gỡ tờ phát nhầm. */
export const POST = (request: Request) => guiVoucher(request, 'voucher.phat', (db, user, vao) =>
  vao.huy === true ? huyPhat(db, user, chu(vao.to)) : phatTo(db, user, { ma: chu(vao.ma), don: chu(vao.don), ...(vao.pos ? { pos: chu(vao.pos) } : {}) }));
