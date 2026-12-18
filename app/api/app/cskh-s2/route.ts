import { env } from 'cloudflare:workers';
import { allowedPos, canView, NO_POS, scopeApi } from '@/lib/auth/access';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { buildCskhS2Addon } from '@/lib/reports/app-s2-s3';
import { DATE_RE, todayVn } from '@/lib/shared/report-time';

const CSKH_GATES = ['calls', 'cskh-overview', 'care'] as const;

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const url = new URL(request.url);
  const scoped = scopeApi(user, 'GET', url);
  if (scoped.blocked || !CSKH_GATES.some((v) => canView(user, v))) {
    return Response.json({ error: scoped.blocked ?? 'Tài khoản của bạn không được cấp quyền xem CSKH.' }, { status: 403 });
  }

  const permitted = allowedPos(user).filter((id) => id !== NO_POS);
  if (!permitted.length) {
    return Response.json({ error: 'Tài khoản chưa được cấp quyền POS.' }, { status: 403 });
  }

  const p = url.searchParams;
  const day = p.get('day') ?? todayVn();
  if (!DATE_RE.test(day)) {
    return Response.json({ error: 'Ngày không hợp lệ.' }, { status: 400 });
  }

  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !permitted.includes(id))) {
    return Response.json({ error: 'Bạn không có quyền xem POS này.' }, { status: 403 });
  }
  const posIds = requested.length ? requested : permitted;

  const body = await buildCskhS2Addon(env.DB, user, posIds, day);
  return Response.json(body, { headers: { 'Cache-Control': 'private, no-store' } });
}
