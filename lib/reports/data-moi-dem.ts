// Hàm đếm của sổ Data mới (lib/reports/data-moi.ts): gọi đúng trang Marketing (Số new = summary.createdNewPhones, từng team = byTeam).
// Tách file để data-moi.ts không kéo theo cloudflare:workers (test gọi thẳng với hàm đếm giả).
import { marketingOverview } from '@/lib/reports/marketing-overview';
import type { DataMoiCounter } from '@/lib/reports/data-moi';

export { buildDataMoiNightly } from '@/lib/reports/data-moi';

type Web = { summary?: { createdNewPhones?: number }; byTeam?: { marketingTeamId: string; createdNewPhones?: number }[] } | null;

export const marketingCounter: DataMoiCounter = async (posId, start, until) => {
  const w = await marketingOverview({ role: 'owner' } as never, new URLSearchParams({ basis: 'created', stage: 'confirmed', team: 'all' }), [posId], start, until, null) as Web;
  const teams: Record<string, number> = {};
  for (const t of w?.byTeam ?? []) teams[t.marketingTeamId] = Number(t.createdNewPhones ?? 0);
  return { total: Number(w?.summary?.createdNewPhones ?? 0), teams };
};
