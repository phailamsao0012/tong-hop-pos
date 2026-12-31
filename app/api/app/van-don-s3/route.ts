import { env } from 'cloudflare:workers';
import { allowedPos, canView, NO_POS, scopeApi } from '@/lib/auth/access';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { audit } from '@/lib/ops/audit';
import { buildVanDonS3Bundle, loadCarrierDetailS3b } from '@/lib/reports/app-s2-s3';
import type { CarrierKey } from '@/lib/reports/van-don-carriers';
import { coPhamViTeam, teamDatabase } from '@/lib/shared/scope-filter';
import { DATE_RE, todayVn } from '@/lib/shared/report-time';

const CARRIER_KEYS: readonly CarrierKey[] = ['VTP', 'SPX', 'J&T', 'GHN', 'GHTK', 'Khác'];

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const url = new URL(request.url);
  const scoped = scopeApi(user, 'GET', url);
  if (scoped.blocked || !canView(user, 'van-don')) {
    const reason = scoped.blocked ?? 'Tài khoản của bạn không được cấp quyền xem Vận đơn.';
    await audit({
      action: 'order.denied',
      target: 'GET /api/app/van-don-s3',
      detail: reason,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 403,
    });
    return Response.json({ error: reason }, { status: 403 });
  }

  const permitted = allowedPos(user).filter((id) => id !== NO_POS);
  if (!permitted.length) {
    return Response.json({ error: 'Tài khoản chưa được cấp quyền POS.' }, { status: 403 });
  }

  const p = url.searchParams;
  const today = todayVn();
  const monthStart = `${today.slice(0, 7)}-01`;
  const start = p.get('start') ?? monthStart;
  const end = p.get('end') ?? today;
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) {
    return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
  }

  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !permitted.includes(id))) {
    await audit({
      action: 'order.denied',
      target: 'GET /api/app/van-don-s3',
      detail: `ngoai_pos=${requested.join(',')}`,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 403,
    });
    return Response.json({ error: 'Bạn không có quyền xem POS này.' }, { status: 403 });
  }
  const posIds = requested.length ? requested : permitted;
  // App gửi moi=1 khi người xem kéo tải lại: chờ số mới thay vì trả số giữ sẵn.
  const moi = p.get('moi') === '1';
  const carrierFilter = CARRIER_KEYS.find((c) => c === p.get('carrier')) ?? null;

  // Leader, Mentor: mọi số tính lại từ đơn của team, không dùng bản giữ sẵn của cả công ty.
  const pv = scoped.url.searchParams, chiTeam = coPhamViTeam(pv), db = teamDatabase(env.DB, pv);
  if (carrierFilter) {
    const detail = await loadCarrierDetailS3b(db, posIds, start, end, carrierFilter, chiTeam ? undefined : { today, monthStart, moi });
    await audit({
      action: 'carrier.orders.view',
      target: `carrier:${carrierFilter}`,
      detail: `${start}..${end} pos=${posIds.join(',')} orders=${detail.summary.orders}`,
      userId: user.userId,
      email: user.email,
      name: user.displayName,
      request,
      status: 200,
    });
    return Response.json(detail, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  const bundle = await buildVanDonS3Bundle(db, posIds, today, monthStart, start, end, moi, chiTeam);
  return Response.json(bundle, { headers: { 'Cache-Control': 'private, no-store' } });
}
