import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { audit } from '@/lib/ops/audit';
import { loadAppOrderCard, resolveOrderPk } from '@/lib/reports/order-access';
import { laAppIos } from '@/lib/shared/app-ios';

// Tóm tắt Thẻ Đơn trong Chat (E2.1 / Z14 + S17): kiểm quyền 5 cấp bậc ở máy chủ và ghi nhật ký cả lượt xem được lẫn bị chặn.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const pk = resolveOrderPk(p.get('id'), p.get('posId'), p.get('orderId'));
  if (!pk) return Response.json({ error: 'Thiếu mã đơn hoặc POS.' }, { status: 400 });
  const card = await loadAppOrderCard(env.DB, user, pk);
  if (!card) return Response.json({ error: 'Không tìm thấy đơn hàng.' }, { status: 404 });

  const { auditDetailToken, ...publicCard } = card;
  await audit({
    action: card.authorized ? 'order.card.view' : 'order.denied',
    target: `order:${card.posId}:${card.orderId}`,
    detail: card.authorized
      ? `from=chat${auditDetailToken ? ` ${auditDetailToken}` : ''}`
      : `from=chat${auditDetailToken ? ` ${auditDetailToken}` : ''} ly_do=chat_card_restricted`,
    userId: user.userId,
    email: user.email,
    name: user.displayName,
    request,
    status: card.authorized ? 200 : 403,
  });

  // App iPhone nhận cùng một thẻ rút gọn (authorized: false) với mã 200: bản app đang cài gặp 403 thì ghi đè trạng thái trên thẻ. Nhật ký vẫn ghi 403.
  return Response.json(publicCard, { status: card.authorized || laAppIos(request) ? 200 : 403, headers: { 'Cache-Control': 'private, no-store' } });
}
