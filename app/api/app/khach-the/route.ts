import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { audit } from '@/lib/ops/audit';
import { loadAppCustomerCard } from '@/lib/reports/customer-find';

// Tóm tắt Thẻ Khách trong Chat (Z15 + S17): giải mã phoneRef, kiểm quyền POS + cấp bậc của người nhận ở máy chủ, và ghi nhật ký.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const ref = (new URL(request.url).searchParams.get('ref') ?? '').trim();
  if (!ref) return Response.json({ error: 'Thiếu mã tham chiếu khách.' }, { status: 400 });
  const res = await loadAppCustomerCard(env.DB, user, ref);

  if (res.status === 200 || res.status === 403) {
    await audit({
      action: res.status === 200 ? 'customer.card.view' : 'customer.denied',
      target: res.auditTarget ?? 'GET /api/app/khach-the',
      detail: res.status === 200
        ? `from=chat ${res.auditDetailToken ?? ''}`.trim()
        : `from=chat ${res.auditDetailToken ?? ''} ly_do=chat_card_restricted`.trim(),
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: res.status,
    });
  }

  return Response.json(res.body, { status: res.status, headers: { 'Cache-Control': 'private, no-store' } });
}
