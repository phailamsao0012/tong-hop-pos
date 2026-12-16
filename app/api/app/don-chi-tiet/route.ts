import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { audit } from '@/lib/ops/audit';
import { loadAppOrderDetail, resolveOrderPk } from '@/lib/reports/order-access';

// Chi tiết đơn hàng chuẩn E1: kiểm quyền 5 cấp bậc ở máy chủ mỗi lần mở, che giữa SĐT khách, ghi nhật ký thao tác (audit_log).
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const pk = resolveOrderPk(p.get('id'), p.get('posId'), p.get('orderId'));
  if (!pk) return Response.json({ error: 'Thiếu mã đơn hoặc POS.' }, { status: 400 });
  const dial = p.get('dial') === '1';
  const from = p.get('from') === 'chat' ? 'chat' : 'app';
  const out = await loadAppOrderDetail(env.DB, user, pk, { dial });
  if (out.kind === 'not_found') return Response.json({ error: 'Không tìm thấy đơn hàng.' }, { status: 404 });
  if (out.kind === 'forbidden') {
    await audit({
      action: 'order.denied',
      target: `order:${out.posId}:${out.orderId}`,
      detail: from,
      userId: user.userId,
      name: user.displayName,
      request,
      status: 403,
    });
    return Response.json({ error: 'Bạn không có quyền xem chi tiết đơn hàng này.' }, { status: 403 });
  }
  await audit({
    action: dial ? 'order.dial' : 'order.view',
    target: out.target,
    detail: from,
    userId: user.userId,
    name: user.displayName,
    request,
    status: 200,
  });
  return Response.json(out.data, { headers: { 'Cache-Control': 'private, no-store' } });
}
