import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { loadScopedStaffCallsS7 } from '@/lib/reports/app-s2-s3';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE } from '@/lib/shared/report-time';

// S7: Lịch sử cuộc gọi của một nhân viên CSKH — máy chủ kiểm quyền 5 cấp & che giữa SĐT khách (0 câu SQL trong route).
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
  const res = await loadScopedStaffCallsS7(env.DB, user, authorId, start, end, requested);
  if (res.status !== 200) {
    return Response.json({ error: res.error }, { status: res.status, headers: { 'Cache-Control': 'private, no-store' } });
  }
  return Response.json(res.body, { headers: { 'Cache-Control': 'private, no-store' } });
}
