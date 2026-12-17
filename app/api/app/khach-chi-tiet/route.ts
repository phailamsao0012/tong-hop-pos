import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { audit } from '@/lib/ops/audit';
import { loadAppCustomerDetail } from '@/lib/reports/customer-find';

// N3 + N4 + N5 + N6 (17/12/2026): Đường riêng xem hồ sơ khách trên app iPhone và Thẻ Khách trong Chat.
// Route mỏng, không chứa SQL (tuân thủ tests/arch/tang.test.ts).
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const p = new URL(request.url).searchParams;
  const sourceLabel = p.get('from') === 'chat' ? 'chat' : 'app';
  const res = await loadAppCustomerDetail(env.DB, user, {
    ref: p.get('ref'),
    posId: p.get('posId'),
    phone: p.get('phone'),
    sourceLabel,
  });

  if ('auditAction' in res) {
    await audit({
      action: res.auditAction,
      target: res.auditTarget,
      detail: res.auditDetail,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: res.status,
    });
  }

  return Response.json(res.body, {
    status: res.status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
