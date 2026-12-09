import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { POS } from '@/lib/shared/report-model';
import { heavyQuery } from '@/lib/shared/heavy-query';
import { locOptions } from '@/lib/reports/loc-options';

// Giá trị chọn của bộ lọc Bao gồm / Loại trừ (lib/reports/loc-options.ts), theo POS đang chọn. Đọc đơn 60 ngày nên chạy luồng nặng.
export async function GET(request: Request) {
  if (!(await getSessionUser())) return unauthorized();
  const p = new URL(request.url).searchParams;
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const posIds = requested.length ? requested : [...valid];
  return Response.json(await heavyQuery(() => locOptions(env.DB, posIds)), { headers: { 'Cache-Control': 'private, no-store' } });
}
