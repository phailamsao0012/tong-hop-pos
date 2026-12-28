import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { POS } from '@/lib/shared/report-model';
import { readDataMoi } from '@/lib/reports/data-moi';
import { mktTeams } from '@/lib/teams/mkt-teams-source';
import { UNASSIGNED_TEAM } from '@/lib/teams/marketing-teams';

// Data mới mỗi tháng (việc 7, lib/reports/data-moi.ts): chỉ đọc sổ đêm, POS đang chọn, không theo kỳ.
export async function GET(request: Request) {
  if (!(await getSessionUser())) return unauthorized();
  const p = new URL(request.url).searchParams;
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const posIds = requested.length ? requested : [...valid];
  const [report, teams] = await Promise.all([readDataMoi(env.DB, posIds), mktTeams(env.DB).catch(() => null)]);
  const teamNames: Record<string, string> = { [UNASSIGNED_TEAM]: 'Chưa phân nhóm' };
  for (const t of teams?.teams ?? []) teamNames[t.id] = t.name;
  return Response.json({ ...report, teamNames }, { headers: { 'Cache-Control': 'private, no-store' } });
}
