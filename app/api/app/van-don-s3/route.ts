import { env } from 'cloudflare:workers';
import { allowedPos, NO_POS } from '@/lib/auth/access';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { buildVanDonS3Bundle, loadCarrierDetailS3b } from '@/lib/reports/app-s2-s3';
import type { CarrierKey } from '@/lib/reports/van-don-carriers';
import { DATE_RE, todayVn } from '@/lib/shared/report-time';

const CARRIER_KEYS: readonly CarrierKey[] = ['VTP', 'SPX', 'J&T', 'GHN', 'GHTK', 'Khác'];

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const permitted = allowedPos(user).filter((id) => id !== NO_POS);
  if (!permitted.length) {
    return Response.json({ error: 'Tài khoản chưa được cấp quyền POS.' }, { status: 403 });
  }

  const p = new URL(request.url).searchParams;
  const today = todayVn();
  const monthStart = `${today.slice(0, 7)}-01`;
  const start = p.get('start') ?? monthStart;
  const end = p.get('end') ?? today;
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) {
    return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
  }

  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !permitted.includes(id))) {
    return Response.json({ error: 'Bạn không có quyền xem POS này.' }, { status: 403 });
  }
  const posIds = requested.length ? requested : permitted;
  const carrierFilter = CARRIER_KEYS.find((c) => c === p.get('carrier')) ?? null;

  if (carrierFilter) {
    const detail = await loadCarrierDetailS3b(env.DB, posIds, start, end, carrierFilter);
    return Response.json(detail, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  const bundle = await buildVanDonS3Bundle(env.DB, posIds, today, monthStart, start, end);
  return Response.json(bundle, { headers: { 'Cache-Control': 'private, no-store' } });
}
