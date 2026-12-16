import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { allowedPos } from '@/lib/auth/access';
import { openPhoneRef, privateJson, seesFullPhone } from '@/lib/auth/phone-privacy';
import { audit } from '@/lib/ops/audit';
import { canAccessCustomer, loadCustomerCallLogsIfAvailable } from '@/lib/reports/customer-find';
import { customerDetail } from '@/lib/reports/customer-report';
import { customerAuditTarget } from '@/lib/reports/customer-timeline';
import { POS } from '@/lib/shared/report-model';

// Hồ sơ một khách: số liệu tổng, lịch sử đơn (kèm sản phẩm), ghi chú trên đơn, và dòng thời gian cuộc gọi CSKH (nếu bảng call_logs đã có).
// Vai trò không thấy đủ SĐT hoặc mở từ Thẻ Khách trong Chat (Z15): mở bằng mã tham chiếu `ref`, kiểm quyền 5 cấp bậc và ghi nhật ký.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const fromChat = p.get('from') === 'chat';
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
  if (!allowedPos(user).includes(posId)) return Response.json({ error: 'POS này không thuộc phạm vi của bạn.' }, { status: 403 });
  if (!(await canAccessCustomer(env.DB, user, posId, phone))) {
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
    detail: fromChat ? 'chat' : null,
    userId: user.userId,
    name: user.displayName,
    request,
    status: 200,
  });
  return privateJson(user.role, { ...detail, callLogsAvailable: callLogs.available, calls: callLogs.items }, { headers: { 'Cache-Control': 'private, no-store' } });
}
