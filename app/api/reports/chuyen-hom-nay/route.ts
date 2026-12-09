import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { POS } from '@/lib/shared/report-model';
import { sentToday, sentTodayOrders } from '@/lib/reports/chuyen-hom-nay';
import type { CarrierKey } from '@/lib/reports/van-don-carriers';
import { locDatabase } from '@/lib/shared/scope-filter';

// Ô "Hôm nay đã chuyển đi" (lib/reports/chuyen-hom-nay.ts, việc 11 plan 14 việc 09/12/2026): POS đang chọn, không theo kỳ.
// ?list=1[&carrier=VTP]: danh sách đơn đã chuyển đi hôm nay.
const CARRIERS: CarrierKey[] = ['VTP', 'SPX', 'J&T', 'GHN', 'GHTK', 'Khác'];
export async function GET(request: Request) {
  if (!(await getSessionUser())) return unauthorized();
  const p = new URL(request.url).searchParams;
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const posIds = requested.length ? requested : [...valid];
  const carrier = CARRIERS.find((c) => c === p.get('carrier')) ?? null;
  const db = locDatabase(env.DB, p);
  if (db instanceof Response) return db;
  const body = p.get('list') ? await sentTodayOrders(db, posIds, carrier) : await sentToday(db, posIds);
  return Response.json(body, { headers: { 'Cache-Control': 'private, no-store' } });
}
