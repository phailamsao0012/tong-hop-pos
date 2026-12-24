import { env } from 'cloudflare:workers';
import { canView } from '@/lib/auth/access';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { checkSearchLimit } from '@/lib/shared/search-limit';
import { kiemMa, laSdt } from '@/lib/voucher/thao-tac';

/** ?q= chữ quét được từ QR, 6 ký tự cuối, hoặc đủ số điện thoại khách. App iPhone gọi cùng đường này. */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!canView(user, 'voucher')) return forbidden('Tài khoản của bạn chưa được mở trang Voucher.');
  const q = new URL(request.url).searchParams.get('q') ?? '';
  const nhanh = laSdt(q) ? await checkSearchLimit(env, user.userId) : null;
  if (nhanh) return nhanh;
  return Response.json(await kiemMa(env.DB, user, q), { headers: { 'Cache-Control': 'private, no-store' } });
}
