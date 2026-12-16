import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { checkCustomerFindRate, findCustomersAndOrders } from '@/lib/reports/customer-find';

// Một đường tìm khách & đơn hàng duy nhất (E3.4 + Z15 + E2.1): dùng cho ghi cuộc gọi CSKH, app iPhone và Thẻ Khách / Thẻ Đơn trong Chat.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.status === 'cho_duyet') return Response.json({ customers: [], orders: [] }, { headers: { 'Cache-Control': 'private, no-store' } });
  if (!checkCustomerFindRate(user.userId)) {
    return Response.json({ error: 'Tìm quá nhanh, chờ một nhịp.' }, { status: 429, headers: { 'Cache-Control': 'no-store' } });
  }
  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 60);
  const out = await findCustomersAndOrders(env.DB, user, q);
  return Response.json(out, { headers: { 'Cache-Control': 'private, no-store' } });
}
