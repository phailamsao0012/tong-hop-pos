import { isMentorRequest, mentorReport } from '@/lib/teams/staff-scope';
import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { allowedPos, canView, scopeApi } from '@/lib/auth/access';
import { openPhoneRef } from '@/lib/auth/phone-privacy';
import { audit } from '@/lib/ops/audit';
import { formatCustomerAuditInfo, resolveCustomerDialAccess } from '@/lib/reports/call-access';
import { customerIdPosAllowed, loadCustomerTimeline } from '@/lib/reports/customer-timeline';
import { customerById, ownsCustomer } from '@/lib/reports/customer-lookup';
import { canAccessCustomer } from '@/lib/reports/customer-find';
import { POS } from '@/lib/shared/report-model';

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const reqUrl = new URL(request.url);
  const fromParam = reqUrl.searchParams.get('from');
  const fromChat = fromParam === 'chat';
  const isAppOrChat = fromChat || fromParam === 'app' || request.headers.get('x-megatech-client')?.toLowerCase() === 'ios';
  const sourceLabel = fromChat ? 'chat' : isAppOrChat ? 'app' : 'web';
  const hasRef = !!reqUrl.searchParams.get('ref');

  if (!isAppOrChat && isMentorRequest(user, request)) return mentorReport(env.DB, user, request);
  const canReadCustomers = canView(user, 'customers') || canView(user, 'customer360');
  const customerId = reqUrl.searchParams.get('customerId');
  if (!canReadCustomers && !customerId && !hasRef) {
    await audit({
      action: 'customer.denied',
      target: 'GET /api/reports/customer-detail',
      detail: `from=${sourceLabel} ly_do=no_view_permission`,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 403,
    });
    return Response.json({ error: 'Không có quyền xem khách hàng.' }, { status: 403 });
  }
  const scoped = scopeApi(user, 'GET', reqUrl);
  if (scoped.blocked) {
    await audit({
      action: 'customer.denied',
      target: 'GET /api/reports/customer-detail',
      detail: `from=${sourceLabel} ly_do=${scoped.blocked}`,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 403,
    });
    return Response.json({ error: scoped.blocked }, { status: 403 });
  }
  const p = scoped.url.searchParams;
  let phone = (p.get('phone') ?? '').trim();
  let posIds = [...new Set((p.get('posIds') ?? '').split(',').filter(Boolean))];
  const ref = p.get('ref');
  if (ref && !customerId) {
    const opened = await openPhoneRef(ref);
    const refPos = opened ? opened.posId.split(',').filter(Boolean) : [];
    if (!opened || !refPos.length || refPos.some((id) => !allowedPos(user).includes(id))) {
      const info = formatCustomerAuditInfo(refPos[0] ?? 'unknown', null, opened?.phone);
      await audit({
        action: 'customer.denied',
        target: info.target,
        detail: `from=${sourceLabel} ${info.detailToken} ly_do=outside_pos`,
        userId: user.userId,
        email: user.email,
        name: user.displayName,
        request,
        status: 403,
      });
      return Response.json({ error: 'Không có quyền xem khách hàng.' }, { status: 403 });
    }
    if (isAppOrChat || !canReadCustomers) {
      let permitted = false;
      for (const pid of refPos) {
        if (await canAccessCustomer(env.DB, user, pid, opened.phone)) {
          permitted = true;
          break;
        }
      }
      if (!permitted) {
        const info = formatCustomerAuditInfo(refPos[0], null, opened.phone);
        await audit({
          action: 'customer.denied',
          target: info.target,
          detail: `from=${sourceLabel} ${info.detailToken} ly_do=outside_tier_scope`,
          userId: user.userId,
          email: user.email,
          name: user.displayName,
          request,
          status: 403,
        });
        return Response.json({ error: 'Không có quyền xem khách hàng.' }, { status: 403 });
      }
    }
    phone = opened.phone;
    posIds = refPos;
  }
  if (customerId) {
    const customer = await customerById(customerId);
    if (!customer || !customerIdPosAllowed(user, customer.pos_id)) {
      await audit({
        action: 'customer.denied',
        target: `customer:${customerId}`,
        detail: `from=${sourceLabel} ly_do=invalid_or_outside_pos`,
        userId: user.userId,
        email: user.email,
        name: user.displayName,
        request,
        status: 403,
      });
      return Response.json({ error: 'Không có quyền xem khách hàng.' }, { status: 403 });
    }
    if (!canReadCustomers && env.DEMO_MODE !== '1') {
      const own = await ownsCustomer(customer, user);
      if (!own) {
        const info = formatCustomerAuditInfo(customer.pos_id, customerId, customer.phone);
        await audit({
          action: 'customer.denied',
          target: info.target,
          detail: `from=${sourceLabel} ${info.detailToken} ly_do=not_owner_or_seller`,
          userId: user.userId,
          email: user.email,
          name: user.displayName,
          request,
          status: 403,
        });
        return Response.json({ error: 'Không có quyền xem khách hàng.' }, { status: 403 });
      }
    }
    phone = customer.phone;
    posIds = [customer.pos_id];
  }
  if (!/^\+?\d{9,12}$/.test(phone) || posIds.some((id) => !POS.some((pos) => pos.id === id))) {
    return Response.json({ error: 'SĐT hoặc POS không hợp lệ.' }, { status: 400 });
  }
  const detail = await loadCustomerTimeline(env.DB, user, phone, posIds);
  if (!detail) return Response.json({ error: 'Không tìm thấy khách.' }, { status: 404 });

  const primaryPos = detail.posIds[0] ?? posIds[0] ?? '';
  const dialAccess = primaryPos ? await resolveCustomerDialAccess(env.DB, user, { posId: primaryPos, phone }) : null;

  await audit({
    action: 'customer.view',
    target: detail.target,
    detail: `from=${sourceLabel}${dialAccess ? ` ${dialAccess.auditDetailToken}` : ''}`,
    userId: user.userId,
    email: user.email,
    name: user.displayName,
    request,
    status: 200,
  });
  const { target: _target, ...body } = detail;
  const outBody = isAppOrChat && dialAccess
    ? {
        ...body,
        customerId: dialAccess.customerId,
        maskedPhone: dialAccess.maskedPhone,
        canDial: dialAccess.canDial && !!dialAccess.phone,
        holderCode: dialAccess.holderCode,
        holderName: dialAccess.holderName,
        goiCapQuyenEnabled: dialAccess.goiCapQuyenEnabled,
        canManageCallGrant: dialAccess.canManageCallGrant,
        grantedUntil: dialAccess.grantedUntil,
      }
    : body;
  return new Response(JSON.stringify(outBody), {
    headers: { 'Content-Type': 'application/vnd.megatech.customer-detail+json', 'Cache-Control': 'private, no-store' },
  });
}
