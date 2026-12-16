import { isMentorRequest, mentorReport } from '@/lib/teams/staff-scope';
import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { allowedPos, canView, scopeApi } from '@/lib/auth/access';
import { openPhoneRef } from '@/lib/auth/phone-privacy';
import { audit } from '@/lib/ops/audit';
import { customerIdPosAllowed, loadCustomerTimeline } from '@/lib/reports/customer-timeline';
import { customerById, ownsCustomer } from '@/lib/reports/customer-lookup';
import { canAccessCustomer } from '@/lib/reports/customer-find';
import { POS } from '@/lib/shared/report-model';

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const reqUrl = new URL(request.url);
  const fromChat = reqUrl.searchParams.get('from') === 'chat';
  const hasRef = !!reqUrl.searchParams.get('ref');
  if (!fromChat && isMentorRequest(user, request)) return mentorReport(env.DB, user, request);
  const canReadCustomers = canView(user, 'customers') || canView(user, 'customer360');
  const customerId = reqUrl.searchParams.get('customerId');
  if (!canReadCustomers && !customerId && !hasRef) return Response.json({ error: 'Không có quyền xem khách hàng.' }, { status: 403 });
  const scoped = scopeApi(user, 'GET', reqUrl);
  if (scoped.blocked) return Response.json({ error: scoped.blocked }, { status: 403 });
  const p = scoped.url.searchParams;
  let phone = (p.get('phone') ?? '').trim();
  let posIds = [...new Set((p.get('posIds') ?? '').split(',').filter(Boolean))];
  // Vai trò không thấy đủ SĐT hoặc bấm từ Thẻ Khách trong Chat (Z15) mở hồ sơ bằng mã tham chiếu `ref` (lib/auth/phone-privacy.ts).
  const ref = p.get('ref');
  if (ref && !customerId) {
    const opened = await openPhoneRef(ref);
    const refPos = opened ? opened.posId.split(',').filter(Boolean) : [];
    if (!opened || !refPos.length || refPos.some((id) => !allowedPos(user).includes(id))) return Response.json({ error: 'Không có quyền xem khách hàng.' }, { status: 403 });
    if (!canReadCustomers) {
      let permitted = false;
      for (const pid of refPos) {
        if (await canAccessCustomer(env.DB, user, pid, opened.phone)) { permitted = true; break; }
      }
      if (!permitted) return Response.json({ error: 'Không có quyền xem khách hàng.' }, { status: 403 });
    }
    phone = opened.phone;
    posIds = refPos;
  }
  if (customerId) {
    const customer = await customerById(customerId);
    if (!customer || !customerIdPosAllowed(user, customer.pos_id)) return Response.json({ error: 'Không có quyền xem khách hàng.' }, { status: 403 });
    if (!canReadCustomers && env.DEMO_MODE !== '1') {
      const own = await ownsCustomer(customer, user);
      if (!own) return Response.json({ error: 'Không có quyền xem khách hàng.' }, { status: 403 });
    }
    phone = customer.phone;
    posIds = [customer.pos_id];
  }
  if (!/^\+?\d{9,12}$/.test(phone) || posIds.some((id) => !POS.some((pos) => pos.id === id))) return Response.json({ error: 'SĐT hoặc POS không hợp lệ.' }, { status: 400 });
  const detail = await loadCustomerTimeline(env.DB, user, phone, posIds);
  if (!detail) return Response.json({ error: 'Không tìm thấy khách.' }, { status: 404 });
  await audit({ action: 'customer.view', target: detail.target, detail: fromChat ? 'chat' : null, userId: user.userId, name: user.displayName, request, status: 200 });
  const { target: _target, ...body } = detail;
  // Cache báo cáo dùng chung theo vai trò chưa có gate cho route mới; không đưa hồ sơ vào cache đó.
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/vnd.megatech.customer-detail+json', 'Cache-Control': 'private, no-store' } });
}
