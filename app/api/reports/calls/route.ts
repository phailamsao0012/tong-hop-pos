import { isMentorRequest, mentorReport } from '@/lib/teams/staff-scope';
import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { callsReport, parseCallsParams } from '@/lib/reports/calls-report';

// Cuộc gọi CSKH theo nhân viên × ngày (lib/reports/calls-report.ts).
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (isMentorRequest(user, request)) return mentorReport(env.DB, user, request);
  const opts = await parseCallsParams(new URL(request.url).searchParams);
  if (opts instanceof Response) return opts;
  const report = await callsReport(opts);
  // Số ghi chú đã gom là của cả công ty: tài khoản có phạm vi riêng chỉ nhận giờ lấy mới nhất (28/12/2026).
  const c = report.coverage;
  return Response.json(user.phamVi ? { ...report, coverage: { ...c, customers: 0, notes: 0, firstNote: null, backfill: undefined, pendingCustomers: 0, unknownAuthorNotes: 0, unknownAuthors: 0, rieng: true } } : report, { headers: { 'Cache-Control': 'private, no-store' } });
}
