import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { audit, auditStrict } from '@/lib/ops/audit';
import { loadAppOrderDetail, resolveOrderPk } from '@/lib/reports/order-access';

// Chi tiết đơn hàng chuẩn E1 + S16.1 + S17: kiểm quyền 5 cấp bậc ở máy chủ mỗi lần mở, che giữa SĐT khách,
// chỉ cấp dialPhone cho người đang cầm khách (hoặc cấp trên / người được cấp quyền S16.2), và nếu ghi nhật ký hỏng thì từ chối cấp số.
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
      detail: `from=${from} ly_do=outside_scope`,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 403,
    });
    return Response.json({ error: 'Bạn không có quyền xem chi tiết đơn hàng này.' }, { status: 403 });
  }
  if (out.kind === 'dial_forbidden') {
    await audit({
      action: 'order.dial.denied',
      target: `order:${out.posId}:${out.orderId}`,
      detail: `from=${from} ${out.auditDetail}`,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 403,
    });
    const who = out.holderCode ? `Khách do ${out.holderCode} đang cầm.` : 'Bạn không phải người đang cầm khách này.';
    return Response.json(
      { error: `Chỉ người đang cầm khách hoặc cấp trên mới gọi được. ${who}`, holderCode: out.holderCode, holderName: out.holderName },
      { status: 403, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  if (dial) {
    // S17: Ghi nhật ký hỏng thì hoạt động lấy số đầy đủ (bấm Gọi) PHẢI bị từ chối, không được cho qua im lặng.
    try {
      await auditStrict({
        action: 'order.dial',
        target: out.target,
        detail: `from=${from} ${out.customerAuditDetail}`,
        userId: user.userId,
        email: user.email,
        name: user.displayName,
        request,
        status: 200,
      });
    } catch (error) {
      console.error('strict audit failed on order.dial', error);
      return Response.json(
        { error: 'Không ghi được nhật ký cuộc gọi nên máy chủ từ chối cấp số điện thoại.' },
        { status: 503, headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
  } else {
    await audit({
      action: 'order.view',
      target: out.target,
      detail: `from=${from} ${out.customerAuditDetail}`,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 200,
    });
  }

  return Response.json(out.data, { headers: { 'Cache-Control': 'private, no-store' } });
}
