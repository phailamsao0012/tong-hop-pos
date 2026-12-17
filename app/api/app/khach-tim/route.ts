import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { audit, maskPhonesIn } from '@/lib/ops/audit';
import { checkCustomerFindRateDetail, findCustomersAndOrders, MAX_SEARCHES_PER_MINUTE } from '@/lib/reports/customer-find';
import { maskMiddlePhone } from '@/lib/reports/order-access';
import { searchTermType } from '@/lib/shared/search-query';

function safeAuditSearchQuery(raw: string): string {
  const q = raw.trim();
  if (!q) return '';
  if (/^\+?[\d\s().-]+$/.test(q)) {
    const digits = q.replace(/\D/g, '');
    return digits.length >= 7 ? maskMiddlePhone(digits) : `•••${digits.slice(-3)}`;
  }
  return maskPhonesIn(q).replace(/\d{5,}/g, (m) => `•••${m.slice(-3)}`);
}

// Một đường tìm khách & đơn hàng duy nhất (E3.4 + Z15 + E2.1 + M5 + M7 + S17):
// giới hạn 300ms + trần mỗi phút mỗi người (vượt trần ghi nhật ký), và ghi nhật ký mọi lượt tìm với chuỗi SĐT đã che.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.status === 'cho_duyet') {
    return Response.json({ customers: [], orders: [] }, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  const rate = checkCustomerFindRateDetail(user.userId);
  if (!rate.ok) {
    if (rate.reason === 'minute_cap') {
      await audit({
        action: 'search.rate_limited',
        target: 'GET /api/app/khach-tim',
        detail: `vuot_tran=${rate.count}/${MAX_SEARCHES_PER_MINUTE}_moi_phut`,
        userId: user.userId,
        email: user.email,
        name: user.displayName,
        request,
        status: 429,
      });
      return Response.json(
        { error: 'Bạn đã tìm quá số lần cho phép trong 1 phút, vui lòng chờ ít giây.' },
        { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': '15' } },
      );
    }
    return Response.json({ error: 'Tìm quá nhanh, chờ một nhịp.' }, { status: 429, headers: { 'Cache-Control': 'no-store' } });
  }

  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 60);
  const out = await findCustomersAndOrders(env.DB, user, q);

  if (q.length >= 2) {
    await audit({
      action: 'customer.search',
      target: 'GET /api/app/khach-tim',
      detail: `q=${safeAuditSearchQuery(q)} loai=${searchTermType(q)} customers=${out.customers.length} orders=${out.orders.length}`,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 200,
    });
  }

  return Response.json(out, { headers: { 'Cache-Control': 'private, no-store' } });
}
