import { env } from 'cloudflare:workers';
import { canView } from '@/lib/auth/access';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { trangVoucher } from '@/lib/voucher/so-lieu';

/** Số của trang Voucher: số tổng, từng loại quà, "Cần xem", "Nên gọi", danh sách tờ. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!canView(user, 'voucher')) return forbidden('Tài khoản của bạn chưa được mở trang Voucher.');
  return Response.json(await trangVoucher(env.DB, user), { headers: { 'Cache-Control': 'private, no-store' } });
}
