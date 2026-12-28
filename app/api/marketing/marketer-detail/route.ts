import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE } from '@/lib/shared/report-time';
import { marketerDetail } from '@/lib/reports/mkt-marketer-detail';

// Chi tiết một marketer theo kỳ và POS đang chọn (lib/reports/mkt-marketer-detail.ts).
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
  const marketerId = (p.get('marketerId') ?? '').trim();
  if (!/^[^\s]{1,120}$/.test(marketerId)) return Response.json({ error: 'Thiếu marketer.' }, { status: 400 });
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const detail = await marketerDetail(marketerId, requested.length ? requested : [...valid], start, end);
  // Phạm vi team Marketing: số từng người Sale, CSKH là số bộ phận khác nên không trả.
  return Response.json(user.teamScope ? { ...detail, bySale: [], names: Object.fromEntries(Object.entries(detail.names).filter(([id]) => id === marketerId)) } : detail, { headers: { 'Cache-Control': 'private, no-store' } });
}
