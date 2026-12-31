import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { POS } from '@/lib/shared/report-model';
import { heavyQuery } from '@/lib/shared/heavy-query';
import { coPhamViTeam, teamDatabase } from '@/lib/shared/scope-filter';
import { locOptions } from '@/lib/reports/loc-options';

// Giá trị chọn của bộ lọc Bao gồm / Loại trừ (lib/reports/loc-options.ts), theo POS đang chọn. Đọc đơn 60 ngày nên chạy luồng nặng.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const posIds = requested.length ? requested : [...valid];
  const value = await heavyQuery(() => locOptions(env.DB, posIds, undefined, coPhamViTeam(p) ? { db: teamDatabase(env.DB, p), khoa: JSON.stringify([p.get('wscope'), p.get('mscope'), [...(user.nguoiXem ?? [])].sort()]) } : undefined));
  // Tài khoản xem theo phạm vi: ô chọn nhân viên chỉ có người mình được xem; marketer chỉ có người đứng trên đơn của team.
  const duoc = user.nguoiXem && user.teamScope ? new Set(user.nguoiXem) : null;
  return Response.json(duoc ? { ...value, tag: value.tag.map(({ count: _, ...x }) => x), marketer: value.marketer.map(({ count: _, ...x }) => x), staff: value.staff.filter((x) => duoc.has(x.value)) } : value, { headers: { 'Cache-Control': 'private, no-store' } });
}
