import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { loadAppOrderCard, resolveOrderPk } from '@/lib/reports/order-access';

// Tóm tắt Thẻ Đơn trong Chat (E2.1 / Z14): kiểm quyền theo bảng 5 cấp bậc E1 ở máy chủ; không có quyền chỉ trả thẻ rút gọn (mã đơn + trạng thái).
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const pk = resolveOrderPk(p.get('id'), p.get('posId'), p.get('orderId'));
  if (!pk) return Response.json({ error: 'Thiếu mã đơn hoặc POS.' }, { status: 400 });
  const card = await loadAppOrderCard(env.DB, user, pk);
  if (!card) return Response.json({ error: 'Không tìm thấy đơn hàng.' }, { status: 404 });
  return Response.json(card, { status: card.authorized ? 200 : 403, headers: { 'Cache-Control': 'private, no-store' } });
}
