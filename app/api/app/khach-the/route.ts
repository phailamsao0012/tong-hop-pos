import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { loadAppCustomerCard } from '@/lib/reports/customer-find';

// Tóm tắt Thẻ Khách trong Chat (Z15): giải mã phoneRef và kiểm quyền POS + cấp bậc của người nhận ở máy chủ mỗi lần hiển thị.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const ref = (new URL(request.url).searchParams.get('ref') ?? '').trim();
  if (!ref) return Response.json({ error: 'Thiếu mã tham chiếu khách.' }, { status: 400 });
  const res = await loadAppCustomerCard(env.DB, user, ref);
  return Response.json(res.body, { status: res.status, headers: { 'Cache-Control': 'private, no-store' } });
}
