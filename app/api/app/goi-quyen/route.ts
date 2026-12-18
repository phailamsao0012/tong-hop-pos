import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { audit } from '@/lib/ops/audit';
import {
  grantCustomerCallPermission,
  isCallDelegationEnabled,
  listCallDelegationState,
  revokeCustomerCallPermission,
  transferCustomerHolder,
  type CallGrantDuration,
} from '@/lib/reports/call-access';
import { resolveOrderPk } from '@/lib/reports/order-access';
import { POS } from '@/lib/shared/report-model';

const DURATIONS: readonly CallGrantDuration[] = ['today', '7d', 'until_revoked'];

// S16.2 + S16.3 + S16.4 (17/12/2026): Cấp quyền gọi tạm thời, thu lại quyền, và chuyển khách cho người khác.
// Đặt hoàn toàn sau công tắc máy chủ `goi_cap_quyen_v1` (mặc định TẮT -> trả 404 cho mọi phương thức).
export async function GET(request: Request) {
  if (!(await isCallDelegationEnabled(env.DB))) {
    return Response.json({ error: 'Tính năng chưa mở.' }, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
  }
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const p = new URL(request.url).searchParams;
  const rawPos = (p.get('posId') ?? '').trim();
  const posId = rawPos && POS.some((x) => x.id === rawPos) ? rawPos : null;

  const state = await listCallDelegationState(env.DB, user, posId);
  return Response.json(state, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  if (!(await isCallDelegationEnabled(env.DB))) {
    return Response.json({ error: 'Tính năng chưa mở.' }, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
  }
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.actingAs) {
    return Response.json({ error: 'Chế độ xem thử tài khoản khác không cho phép cấp quyền hoặc chuyển khách.' }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    const v: unknown = await request.json();
    body = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch {
    return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 });
  }

  const action = typeof body.action === 'string' ? body.action.trim() : '';
  const customerRef = typeof body.customerRef === 'string' ? body.customerRef.trim() : null;
  const orderPk = resolveOrderPk(
    typeof body.orderId === 'string' ? body.orderId : null,
    typeof body.posId === 'string' ? body.posId : null,
    typeof body.sourceOrderId === 'string' ? body.sourceOrderId : null,
  );

  if (action === 'grant') {
    const recipientUserId = typeof body.recipientUserId === 'string' ? body.recipientUserId.trim() : '';
    const durRaw = typeof body.duration === 'string' ? body.duration.trim() : 'today';
    const duration = DURATIONS.find((d) => d === durRaw) ?? null;
    if (!duration) return Response.json({ error: 'Thời hạn cấp quyền không hợp lệ.' }, { status: 400 });

    const out = await grantCustomerCallPermission(env.DB, user, {
      customerRef,
      orderPk,
      recipientUserId,
      duration,
    });
    if (!out.ok) {
      if (out.status === 403) {
        await audit({
          action: 'call.grant',
          target: out.auditTarget ?? 'POST /api/app/goi-quyen',
          detail: out.auditDetail ?? 'denied',
          userId: user.userId,
          email: user.email,
          name: user.displayName,
          request,
          status: 403,
        });
      }
      return Response.json({ error: out.error }, { status: out.status, headers: { 'Cache-Control': 'private, no-store' } });
    }

    await audit({
      action: 'call.grant',
      target: out.auditTarget,
      detail: out.auditDetail,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 200,
    });
    return Response.json({ ok: true, grant: out.grant }, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  if (action === 'revoke') {
    const grantId = typeof body.grantId === 'string' ? body.grantId.trim() : '';
    const out = await revokeCustomerCallPermission(env.DB, user, { grantId });
    if (!out.ok) {
      if (out.status === 403) {
        await audit({
          action: 'call.revoke',
          target: `grant:${grantId}`,
          detail: 'ly_do=not_granter_or_holder',
          userId: user.userId,
          email: user.email,
          name: user.displayName,
          request,
          status: 403,
        });
      }
      return Response.json({ error: out.error }, { status: out.status, headers: { 'Cache-Control': 'private, no-store' } });
    }

    await audit({
      action: 'call.revoke',
      target: out.auditTarget,
      detail: out.auditDetail,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 200,
    });
    return Response.json({ ok: true, grant: out.grant }, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  if (action === 'transfer') {
    const recipientUserId = typeof body.recipientUserId === 'string' ? body.recipientUserId.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason : '';
    const out = await transferCustomerHolder(env.DB, user, {
      customerRef,
      orderPk,
      recipientUserId,
      reason,
    });
    if (!out.ok) {
      if (out.status === 403) {
        await audit({
          action: 'customer.transfer',
          target: out.auditTarget ?? 'POST /api/app/goi-quyen',
          detail: out.auditDetail ?? 'denied',
          userId: user.userId,
          email: user.email,
          name: user.displayName,
          request,
          status: 403,
        });
      }
      return Response.json({ error: out.error }, { status: out.status, headers: { 'Cache-Control': 'private, no-store' } });
    }

    await audit({
      action: 'customer.transfer',
      target: out.auditTarget,
      detail: out.auditDetail,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 200,
    });
    return Response.json(
      {
        ok: true,
        posId: out.posId,
        newHolderCode: out.newHolderCode,
        newHolderName: out.newHolderName,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  return Response.json({ error: 'Thao tác không hợp lệ.' }, { status: 400 });
}
