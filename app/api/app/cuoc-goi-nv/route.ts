import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { audit } from '@/lib/ops/audit';
import { loadScopedStaffCallsS7 } from '@/lib/reports/app-s2-s3';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE } from '@/lib/shared/report-time';
import { parseTeam } from '@/lib/teams/team';

// S7 + S17: Lịch sử cuộc gọi của một nhân viên CSKH — máy chủ kiểm quyền 5 cấp, che giữa SĐT khách, và ghi nhật ký ai xem của ai.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const authorId = (p.get('authorId') ?? '').trim().slice(0, 100);
  const start = p.get('start') ?? '';
  const end = p.get('end') ?? '';
  if (!authorId || !DATE_RE.test(start) || !DATE_RE.test(end) || start > end) {
    return Response.json({ error: 'Thiếu nhân viên hoặc khoảng ngày không hợp lệ.' }, { status: 400 });
  }
  const validPos = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !validPos.has(id))) {
    return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  }
  const res = await loadScopedStaffCallsS7(env.DB, user, authorId, start, end, requested, parseTeam(p.get('team')));
  if (res.status !== 200) {
    await audit({
      action: 'calls.history.denied',
      target: `staff:${authorId}`,
      detail: `${start}..${end} pos=${requested.join(',') || 'all'} ly_do=${res.error}`,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: res.status,
    });
    return Response.json({ error: res.error }, { status: res.status, headers: { 'Cache-Control': 'private, no-store' } });
  }

  const totalCalls = (res.body as { totalCalls?: number }).totalCalls ?? 0;
  await audit({
    action: 'calls.history.view',
    target: `staff:${authorId}`,
    detail: `${start}..${end} pos=${requested.join(',') || 'all'} totalCalls=${totalCalls}`,
    userId: user.userId,
    email: user.email,
    name: user.displayName,
    request,
    status: 200,
  });
  return Response.json(res.body, { headers: { 'Cache-Control': 'private, no-store' } });
}
