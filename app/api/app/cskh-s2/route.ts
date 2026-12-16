import { env } from 'cloudflare:workers';
import { allowedPos, NO_POS } from '@/lib/auth/access';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { buildCskhS2Addon } from '@/lib/reports/app-s2-s3';
import { DATE_RE, todayVn } from '@/lib/shared/report-time';

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const permitted = allowedPos(user).filter((id) => id !== NO_POS);
  if (!permitted.length) {
    return Response.json({ error: 'Tài khoản chưa được cấp quyền POS.' }, { status: 403 });
  }

  const p = new URL(request.url).searchParams;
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
