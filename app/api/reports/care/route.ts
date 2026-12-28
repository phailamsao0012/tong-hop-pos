import { isMentorRequest, mentorReport } from '@/lib/teams/staff-scope';
import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { careReport, parseCareParams } from '@/lib/reports/care-report';
import { privateJson } from '@/lib/auth/phone-privacy';
import { heavyQuery } from '@/lib/shared/heavy-query';

// Khách theo nhân viên (lib/reports/care-report.ts).
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (isMentorRequest(user, request)) return mentorReport(env.DB, user, request);
  const opts = parseCareParams(new URL(request.url).searchParams);
  if ('error' in opts) return Response.json(opts, { status: 400 });
  // Đợt C (09/12/2026): đếm theo toàn bộ khách CSKH, chạy trên luồng đọc nặng của PC để ô nhẹ (cskh-badge) không phải chờ.
  const report = await heavyQuery(() => careReport(opts));
  // Tiến độ gom danh sách có số khách của cả POS: không gửi cho tài khoản có phạm vi riêng (28/12/2026).
  return privateJson(user.role, user.phamVi ? { ...report, backfill: [] } : report, { headers: { 'Cache-Control': 'private, no-store' } });
}
