import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { allowedPos } from '@/lib/auth/access';
import { openPhoneRef, phoneRef, privateJson, redactPhones, seesFullPhone } from '@/lib/auth/phone-privacy';
import { audit } from '@/lib/ops/audit';
import { resolveCustomerDialAccess } from '@/lib/reports/call-access';
import { canAccessCustomer, loadCustomerCallLogsIfAvailable } from '@/lib/reports/customer-find';
import { customerDetail } from '@/lib/reports/customer-report';
import { customerAuditTarget } from '@/lib/reports/customer-timeline';
import { POS } from '@/lib/shared/report-model';

// Hồ sơ một khách:
// - M4 (17/12/2026): Giữ nguyên 100% hành vi & quyền xem của web cũ (chỉ kiểm allowedPos sau VIEW_GATES của web).
// - Khi gọi từ app iPhone hoặc Thẻ Khách trong Chat (`from=chat|app` hoặc header `x-megatech-client: ios`):
//   kiểm quyền 5 cấp bậc (`canAccessCustomer`), trả thêm trạng thái nút Gọi (`S16`), và ghi nhật ký đầy đủ (`S17`).
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const fromParam = p.get('from');
  const isIosHeader = request.headers.get('x-megatech-client')?.toLowerCase() === 'ios';
  const isAppOrChat = fromParam === 'chat' || fromParam === 'app' || isIosHeader;
  const sourceLabel = fromParam === 'chat' ? 'chat' : isAppOrChat ? 'app' : 'web';

  let posId = p.get('posId') ?? '';
  let phone = seesFullPhone(user.role) ? (p.get('phone') ?? '').trim() : '';
  const ref = p.get('ref');
  if (ref) {
    const opened = await openPhoneRef(ref);
    if (!opened) return Response.json({ error: 'Mã khách không hợp lệ.' }, { status: 400 });
    ({ posId, phone } = opened);
    posId = posId.split(',')[0] ?? '';
  }
  if (!POS.some((x) => x.id === posId) || !phone) return Response.json({ error: 'Thiếu POS hoặc SĐT.' }, { status: 400 });

  const dialAccess = await resolveCustomerDialAccess(env.DB, user, { posId, phone });

  if (!allowedPos(user).includes(posId)) {
    await audit({
      action: 'customer.denied',
      target: dialAccess.auditTarget,
      detail: `from=${sourceLabel} ${dialAccess.auditDetailToken} ly_do=outside_pos`,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 403,
    });
    return Response.json({ error: 'POS này không thuộc phạm vi của bạn.' }, { status: 403 });
  }

  if (isAppOrChat && !(await canAccessCustomer(env.DB, user, posId, phone))) {
    await audit({
      action: 'customer.denied',
      target: dialAccess.auditTarget,
      detail: `from=${sourceLabel} ${dialAccess.auditDetailToken} ly_do=outside_tier_scope`,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 403,
    });
    return Response.json({ error: 'Bạn không có quyền xem khách POS này.' }, { status: 403 });
  }

  const [detail, callLogs, target] = await Promise.all([
    customerDetail(posId, phone),
    loadCustomerCallLogsIfAvailable(env.DB, posId, phone),
    customerAuditTarget(phone, [posId]),
  ]);

  await audit({
    action: 'customer.view',
    target,
    detail: `from=${sourceLabel} ${dialAccess.auditDetailToken}`,
    userId: user.userId,
    email: user.email,
    name: user.displayName,
    request,
    status: 200,
  });

  if (isAppOrChat) {
    const redacted = await redactPhones({
      ...detail,
      callLogsAvailable: callLogs.available,
      calls: callLogs.items,
    });
    return Response.json(
      {
        ...redacted,
        phone: dialAccess.maskedPhone,
        maskedPhone: dialAccess.maskedPhone,
        phoneRef: dialAccess.phone ? await phoneRef(posId, dialAccess.phone) : null,
        customerId: dialAccess.customerId,
        canDial: dialAccess.canDial && !!dialAccess.phone,
        holderCode: dialAccess.holderCode,
        holderName: dialAccess.holderName,
        goiCapQuyenEnabled: dialAccess.goiCapQuyenEnabled,
        canManageCallGrant: dialAccess.canManageCallGrant,
        grantedUntil: dialAccess.grantedUntil,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  return privateJson(user.role, { ...detail, callLogsAvailable: callLogs.available, calls: callLogs.items }, { headers: { 'Cache-Control': 'private, no-store' } });
}
