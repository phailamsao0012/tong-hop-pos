import { env } from 'cloudflare:workers';
import { canView } from '@/lib/auth/access';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { guiVoucher } from '@/lib/voucher/duong';
import { xemBo } from '@/lib/voucher/so-lieu';
import { suaBo } from '@/lib/voucher/thao-tac';

/** Các loại quà và hạn dùng (không có mã): app iPhone hiện hạn và biết tài khoản có đổi được hạn không. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!canView(user, 'voucher')) return forbidden('Tài khoản của bạn chưa được mở trang Voucher.');
  return Response.json(await xemBo(env.DB, user), { headers: { 'Cache-Control': 'private, no-store' } });
}

/**
 * { action: 'bo_to' | 'mo_to', to, lyDo } bỏ hoặc mở lại một tờ; { action: 'sua', bo, ten, han, tuKhoa } sửa loại quà;
 * { action: 'doi_han', han, bo? } đổi hạn dùng của mọi loại quà, hoặc của một loại. Chỉ chủ hệ thống.
 */
export const POST = (request: Request) => guiVoucher(request, 'voucher.bo', suaBo);
