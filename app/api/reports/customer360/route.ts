import { env } from 'cloudflare:workers';
import { isMentorRequest, mentorReport } from '@/lib/teams/staff-scope';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { khach360DemKey, readKhach360Dem } from '@/lib/reports/khach-360-dem';
import { privateJson } from '@/lib/auth/phone-privacy';
import { POS } from '@/lib/shared/report-model';

// Ban ngày chỉ ĐỌC bản tính đêm (lib/reports/khach-360-dem.ts; luật anh Vũ 07/12/2026 "tính nặng không chạy ban ngày"): không gộp customer_stats,
// không tính sống kể cả khi chưa có bản. Tất cả POS hoặc một POS mới có bản; nhiều POS nhưng không đủ thì báo phạm vi.
const headers = { 'Cache-Control': 'private, no-store' };
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (isMentorRequest(user, request)) return mentorReport(env.DB, user, request);
  const p = new URL(request.url).searchParams;
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const key = khach360DemKey(requested.length ? requested : [...valid]);
  if (!key) return Response.json({ status: 'scope' }, { headers });
  const saved = await readKhach360Dem(env.DB, key);
  if (!saved) return Response.json({ status: 'missing' }, { headers });
  return privateJson(user.role, { status: 'ok', day: saved.day, builtAt: saved.builtAt, ...(saved.body as object) }, { headers });
}
