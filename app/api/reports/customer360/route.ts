import { env } from 'cloudflare:workers';
import { isMentorRequest, mentorReport } from '@/lib/teams/staff-scope';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { khach360DemKey, readKhach360Dem } from '@/lib/reports/khach-360-dem';
import { privateJson } from '@/lib/auth/phone-privacy';
import { customer360 } from '@/lib/reports/customer360';
import { heavyQuery, singleFlight } from '@/lib/shared/heavy-query';
import { POS } from '@/lib/shared/report-model';
import { todayVn } from '@/lib/shared/report-time';
import { parseScope } from '@/lib/shared/seg-lens';

// Ban ngày chỉ ĐỌC bản tính đêm (lib/reports/khach-360-dem.ts; luật anh Vũ 07/12/2026 "tính nặng không chạy ban ngày"): không gộp customer_stats,
// không tính sống kể cả khi chưa có bản. Tất cả POS hoặc một POS mới có bản; nhiều POS nhưng không đủ thì báo phạm vi.
// Leader, Mentor (31/12/2026): chỉ khách team mình giữ nên đọc ít dòng theo chỉ mục, tính lúc mở và nhớ 10 phút theo phạm vi.
const NHO_MS = 10 * 60000;
const khoNho = new WeakMap<D1Database, Map<string, { luc: number; body: object }>>();
const dangTinh = singleFlight<object>();
const headers = { 'Cache-Control': 'private, no-store' };
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (isMentorRequest(user, request)) return mentorReport(env.DB, user, request);
  const p = new URL(request.url).searchParams;
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const scope = parseScope(p.get('wscope'));
  if (user.teamScope || scope) {
    const day = todayVn(), ids = requested.length ? [...new Set(requested)].sort() : [...valid], khoa = JSON.stringify([day, ids, [...(scope ?? [])].sort(), [...(user.nguoiXem ?? [])].sort()]);
    let nho = khoNho.get(env.DB);
    if (!nho) khoNho.set(env.DB, nho = new Map());
    let c = nho.get(khoa);
    if (!c || Date.now() - c.luc > NHO_MS) {
      c = { luc: Date.now(), body: await dangTinh.run(khoa, () => heavyQuery(() => customer360(env.DB, { posIds: ids, scope: scope ?? [] }, day))) };
      if (nho.size >= 50) nho.clear();
      nho.set(khoa, c);
    }
    return privateJson(user.role, { status: 'ok', day, builtAt: new Date(c.luc).toISOString(), ...c.body }, { headers });
  }
  const key = khach360DemKey(requested.length ? requested : [...valid]);
  if (!key) return Response.json({ status: 'scope' }, { headers });
  const saved = await readKhach360Dem(env.DB, key);
  if (!saved) return Response.json({ status: 'missing' }, { headers });
  return privateJson(user.role, { status: 'ok', day: saved.day, builtAt: saved.builtAt, ...(saved.body as object) }, { headers });
}
