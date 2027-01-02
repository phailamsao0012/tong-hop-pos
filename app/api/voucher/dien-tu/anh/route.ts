import { env } from 'cloudflare:workers';
import { canView } from '@/lib/auth/access';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { cam, CHUA_MO } from '@/lib/voucher/duong';
import { anhDt } from '@/lib/voucher/dien-tu-viec';

/** ?to=<số voucher>&mat=truoc|sau: ảnh PNG 1080 x 1720 để gửi khách. Chỉ người được xem khách đó. */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!canView(user, 'voucher')) return cam(CHUA_MO, 'trang');
  const p = new URL(request.url).searchParams, mat = p.get('mat') === 'sau' ? 'sau' : 'truoc', a = await anhDt(env.DB, user, (p.get('to') ?? '').slice(0, 20), mat);
  if (!a) return Response.json({ error: 'Không thấy voucher này.' }, { status: 404 });
  const { veVoucher } = await import('@/app/voucher-dien-tu-anh');
  return veVoucher(mat, a, { 'Cache-Control': 'private, no-store', 'Content-Disposition': `inline; filename="voucher-${mat}.png"` });
}
