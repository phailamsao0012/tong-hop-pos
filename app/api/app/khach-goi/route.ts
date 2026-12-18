import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { audit, auditStrict } from '@/lib/ops/audit';
import { resolveCustomerDialByRef } from '@/lib/reports/call-access';

// S16.1 + S17: Lấy số điện thoại đầy đủ để quay số từ Hồ sơ khách (`GET /api/app/khach-goi?ref=...`).
// Chỉ người đang cầm khách, cấp trên của người đó, hoặc người được cấp quyền S16.2 mới nhận được số;
// nếu ghi nhật ký thất bại thì từ chối 503, tuyệt đối không trả số đầy đủ im lặng.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const ref = (p.get('ref') ?? '').trim();
  const from = p.get('from') === 'chat' ? 'chat' : 'app';
  if (!ref) return Response.json({ error: 'Thiếu mã tham chiếu khách.' }, { status: 400 });

  const out = await resolveCustomerDialByRef(env.DB, user, ref);
  if (out.kind === 'bad_ref') {
    return Response.json({ error: 'Mã tham chiếu khách không hợp lệ.' }, { status: 400 });
  }
  if (out.kind === 'forbidden') {
    await audit({
      action: 'customer.dial.denied',
      target: out.access.auditTarget,
      detail: `from=${from} ${out.access.auditDetailToken} ly_do=${out.access.reason ?? 'not_holder'}`,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 403,
    });
    const who = out.access.holderCode ? `Khách do ${out.access.holderCode} đang cầm.` : 'Bạn không phải người đang cầm khách này.';
    return Response.json(
      { error: `Chỉ người đang cầm khách hoặc cấp trên mới gọi được. ${who}`, holderCode: out.access.holderCode, holderName: out.access.holderName },
      { status: 403, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  try {
    await auditStrict({
      action: 'customer.dial',
      target: out.access.auditTarget,
      detail: `from=${from} ${out.access.auditDetailToken}`,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 200,
    });
  } catch (error) {
    console.error('strict audit failed on customer.dial', error);
    return Response.json(
      { error: 'Không ghi được nhật ký cuộc gọi nên máy chủ từ chối cấp số điện thoại.' },
      { status: 503, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  return Response.json(
    {
      dialPhone: out.dialPhone,
      maskedPhone: out.access.maskedPhone,
      holderCode: out.access.holderCode,
      holderName: out.access.holderName,
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
