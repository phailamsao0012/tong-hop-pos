import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { audit, maskPhonesIn } from '@/lib/ops/audit';

const ALLOWED_TYPES = new Set([
  'copy_tracking',
  'copy_order_id',
  'share_orders',
  'share_customers',
  'export_orders',
  'export_customers',
  'share_carrier_orders',
]);

// S17 (17/12/2026): Ghi nhật ký khi người dùng trên app xuất, chép, hoặc chia sẻ thông tin/danh sách có đơn hoặc khách.
// Máy chủ là nơi ghi vào audit_log (che tuyệt đối mọi chuỗi SĐT nếu có lẫn).
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  let body: Record<string, unknown>;
  try {
    const v: unknown = await request.json();
    body = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch {
    return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 });
  }

  const rawType = typeof body.listType === 'string' ? body.listType.trim().slice(0, 40) : '';
  const listType = ALLOWED_TYPES.has(rawType) ? rawType : 'share_orders';
  const rowCount = Math.max(0, Math.min(100_000, Math.round(Number(body.rowCount ?? 1) || 1)));
  const rawRef = typeof body.target === 'string' ? maskPhonesIn(body.target.trim().slice(0, 140)) : '';

  await audit({
    action: 'list.share',
    target: rawRef || `app:${listType}`,
    detail: `loai=${listType} so_dong=${rowCount}`,
    userId: user.userId,
    email: user.email,
    name: user.displayName,
    request,
    status: 200,
  });

  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'private, no-store' } });
}
