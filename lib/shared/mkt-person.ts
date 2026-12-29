// Xem riêng một marketer ở trang Marketing (anh Vũ 29/12/2026: "k có chế độ xem 1 người hả"): tên, team của người đó và nhãn phạm vi.
type Named = { id: string; name: string };
export type PersonTeam = Named & { memberIds: string[] };

/** Người vừa chọn kèm team của họ; '__all' hoặc rỗng = bỏ chọn. Chưa biết tên thì để rỗng, trang tự điền khi có số. */
export function personPick(id: string, people: readonly Named[], teams: readonly PersonTeam[]) {
  if (!id || id === '__all') return null;
  const team = teams.find((t) => t.memberIds.includes(id));
  return { id, name: people.find((x) => x.id === id)?.name ?? '', team: team ? { id: team.id, name: team.name } : null };
}

/** Tên phạm vi đang tính (dòng tổng của khối CSKH chốt): một người, một team hay cả bộ phận. */
export function mktScopeLabel(person: { name: string } | null, team: Named | null): string {
  if (person) return person.name || 'Marketer đã chọn';
  if (!team || team.id === '__all') return 'Cả bộ phận MKT';
  if (team.id === '__unassigned') return 'Người chưa phân team';
  return team.name && team.name !== 'đã chọn' ? `Cả team ${team.name.replace(/^team\s+/i, '')}` : 'Cả team đã chọn';
}

/** Mã tài khoản POS của một tên trong team; người chưa gắn tài khoản thì trống (tên chỉ để đọc). */
export const accountsOf = (name: string, refs: readonly (Named & { acc?: string })[] | undefined) => [...new Set((refs ?? []).filter((r) => r.name === name).map((r) => r.acc ?? r.id).filter(Boolean))];
