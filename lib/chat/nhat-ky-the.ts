// S17 (17/12/2026): Ghi nhật ký khi người dùng gửi Thẻ Khách hoặc Thẻ Đơn vào phòng chat.
// Tách toàn bộ truy vấn SQL ra khỏi app/api/**/route.ts (tuân thủ tests/arch/tang.test.ts).
import { openPhoneRef } from '@/lib/auth/phone-privacy';
import { audit } from '@/lib/ops/audit';
import { formatCustomerAuditInfo } from '@/lib/reports/call-access';
import { maskMiddlePhone } from '@/lib/reports/order-access';

const strOf = (v: unknown, fallback = ''): string =>
  typeof v === 'string' ? v : typeof v === 'number' ? String(v) : fallback;

export async function recordChatCardSentAudit(
  db: D1Database,
  input: {
    uid: string;
    name: string;
    roomId: string;
    kind: 'khach' | 'don';
    payload: Record<string, unknown>;
  },
  request: Request,
): Promise<{ ok: true }> {
  const uid = input.uid.trim().slice(0, 100);
  const name = input.name.trim().slice(0, 120) || uid;
  const roomId = input.roomId.trim().slice(0, 100);

  if (input.kind === 'don') {
    const posId = strOf(input.payload.posId).trim().slice(0, 40);
    const orderId = strOf(input.payload.orderId).trim().replace(/^#/, '').slice(0, 80);
    const pk = `${posId}:${orderId}`;
    const order = await db
      .prepare('SELECT customer_id, phone FROM raw_pos_orders WHERE id=? LIMIT 1')
      .bind(pk)
      .first<{ customer_id: string | null; phone: string | null }>()
      .catch(() => null);
    const cust = formatCustomerAuditInfo(posId, order?.customer_id, order?.phone);
    await audit({
      action: 'chat.card.send',
      userId: uid,
      name,
      target: `order:${posId}:${orderId}`,
      detail: `room=${roomId} loai=don ${cust.detailToken}`,
      request,
      status: 200,
    });
    return { ok: true };
  }

  const ref = strOf(input.payload.ref).trim();
  const posIdFallback = strOf(input.payload.posId).trim().slice(0, 40) || 'unknown';
  const rawMasked = strOf(input.payload.maskedPhone);
  const maskedFallback = maskMiddlePhone(rawMasked) || (rawMasked || '—').slice(0, 24);
  const opened = ref ? await openPhoneRef(ref) : null;
  if (opened && opened.phone) {
    const posId = opened.posId.split(',')[0] || posIdFallback;
    const custRow = await db
      .prepare('SELECT customer_id FROM pos_customers WHERE pos_id=? AND phone=? LIMIT 1')
      .bind(posId, opened.phone)
      .first<{ customer_id: string | null }>()
      .catch(() => null);
    const info = formatCustomerAuditInfo(posId, custRow?.customer_id, opened.phone);
    await audit({
      action: 'chat.card.send',
      userId: uid,
      name,
      target: info.target,
      detail: `room=${roomId} loai=khach ${info.detailToken}`,
      request,
      status: 200,
    });
    return { ok: true };
  }

  await audit({
    action: 'chat.card.send',
    userId: uid,
    name,
    target: `customer:${posIdFallback}:${maskedFallback}`,
    detail: `room=${roomId} loai=khach khach=${posIdFallback}:chua-dong-bo sdt=${maskedFallback}`,
    request,
    status: 200,
  });
  return { ok: true };
}
