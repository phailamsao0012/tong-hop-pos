import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { privateJson } from '@/lib/auth/phone-privacy';
import { trongPhamViBang } from '@/lib/reports/calls-history';
import { cskhLadder, ladderResponse } from '@/lib/reports/purchase-ladder';
import { POS } from '@/lib/shared/report-model';

// Bậc thang mua lại (T0 → T1 → T2…) của khách đang được phân công cho một nhân viên CSKH.
// ?step=k&listGroup=&mode=stopped|reached: danh sách khách của một ô (vd đã có T0 nhưng chưa mua T1).
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const staffId = (p.get('assigned') ?? '').trim().slice(0, 100);
  if (!staffId || staffId === 'all' || staffId === '__none') return Response.json({ error: 'Chọn một nhân viên.' }, { status: 400 });
  if (p.has('wscope') && !(await trongPhamViBang(staffId, 'cskh'))) return Response.json({ error: 'Nhân viên này ngoài phạm vi tài khoản của bạn.' }, { status: 403 });
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const posIds = requested.length ? requested : [...valid];
  return privateJson(user.role, await ladderResponse(await cskhLadder({ staffId, posIds }), p, posIds), { headers: { 'Cache-Control': 'private, no-store' } });
}
