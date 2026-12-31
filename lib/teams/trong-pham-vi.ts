import { scopeTeams, teamFilter } from '@/lib/teams/team';

/** Trong các mã người này, ai thuộc phạm vi Leader, Mentor, nhân viên của request (31/12/2026). null = xem cả công ty, không giới hạn. */
export async function nguoiTrongPhamVi(db: D1Database, ids: Iterable<string | null | undefined>): Promise<Set<string> | null> {
  if (scopeTeams() === null) return null;
  const ds = [...new Set([...ids].filter((x): x is string => !!x))];
  if (!ds.length) return new Set();
  const r = await db.prepare(`SELECT value AS id FROM json_each(?) WHERE 1=1${teamFilter('value', 'all', false)}`).bind(JSON.stringify(ds)).all<{ id: string }>();
  return new Set(r.results.map((x) => String(x.id)));
}
