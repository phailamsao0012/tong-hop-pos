// Danh sách biểu tượng của cột trái: trải các nhóm menu thành một hàng dọc, giữ nguyên thứ tự và quyền; nhóm Hệ thống nằm cuối cột.
export type NhomCot<V extends string> = { title: string; items: { id: V; label: string; icon: unknown; match?: V[]; deptKey?: string }[] };
export type MucCot<V extends string> = { id: V; label: string; icon: unknown; deptKey?: string; on: boolean };

export function dongCot<V extends string>(groups: readonly NhomCot<V>[], view: V, activeDept?: string): { tren: MucCot<V>[]; duoi: MucCot<V>[] } {
  const muc = (g: NhomCot<V>): MucCot<V>[] => g.items.map((n) => ({
    id: n.id, label: n.label, icon: n.icon, deptKey: n.deptKey,
    on: n.deptKey ? n.deptKey === activeDept : view === n.id || !!n.match?.includes(view),
  }));
  return {
    tren: groups.filter((g) => g.title !== 'Hệ thống').flatMap(muc),
    duoi: groups.filter((g) => g.title === 'Hệ thống').flatMap(muc),
  };
}
