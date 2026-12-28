// Cuộc gọi CSKH "Theo team" (anh Vũ duyệt plan 14 việc 09/12/2026, việc 2): gộp bảng theo nhân viên của trang Cuộc gọi theo team con
// ở Cài đặt → Chia team. Chỉ cộng lại số đã có của từng người (không thêm câu đọc). Một người ở nhiều team chỉ tính ở team đầu tiên;
// người không thuộc team nào vào "Ngoài team".
export type CallsPerson = { authorId: string; name: string; calls: number; customers: number; assigned: number; activeDays: number; gioCoGhiTB?: number | null };
export type CallsTeamInput = { id: string; name: string; memberIds: string[] };
export type CallsTeamRow<P extends CallsPerson = CallsPerson> = {
  id: string; name: string; people: number; calls: number; customers: number; assigned: number;
  /** Cuộc gọi ÷ số người có trong bảng. */ perPerson: number;
  /** Trung bình "Giờ có ghi" của các người có số này; null = không ai có. */ gioCoGhiTB: number | null;
  members: P[];
};
export const OUTSIDE_TEAM = { id: '__ngoai', name: 'Ngoài team' };

export function groupCallsByTeam<P extends CallsPerson>(staff: readonly P[], teams: readonly CallsTeamInput[]): CallsTeamRow<P>[] {
  const teamOf = new Map<string, string>();
  for (const t of teams) for (const id of t.memberIds) if (!teamOf.has(id)) teamOf.set(id, t.id);
  const buckets = new Map<string, P[]>();
  for (const s of staff) {
    const k = teamOf.get(s.authorId) ?? OUTSIDE_TEAM.id;
    const list = buckets.get(k);
    if (list) list.push(s); else buckets.set(k, [s]);
  }
  const row = (id: string, name: string, members: P[]): CallsTeamRow<P> => {
    const sum = (k: 'calls' | 'customers' | 'assigned') => members.reduce((a, m) => a + (m[k] ?? 0), 0);
    const hours = members.map((m) => m.gioCoGhiTB).filter((h): h is number => typeof h === 'number');
    const calls = sum('calls');
    return {
      id, name, people: members.length, calls, customers: sum('customers'), assigned: sum('assigned'),
      perPerson: members.length ? calls / members.length : 0,
      gioCoGhiTB: hours.length ? hours.reduce((a, h) => a + h, 0) / hours.length : null,
      members: [...members].sort((a, b) => b.calls - a.calls || a.name.localeCompare(b.name, 'vi')),
    };
  };
  const rows = teams.filter((t) => buckets.has(t.id)).map((t) => row(t.id, t.name, buckets.get(t.id)!));
  rows.sort((a, b) => b.perPerson - a.perPerson || a.name.localeCompare(b.name, 'vi'));
  const outside = buckets.get(OUTSIDE_TEAM.id);
  if (outside) rows.push(row(OUTSIDE_TEAM.id, OUTSIDE_TEAM.name, outside));
  return rows;
}
