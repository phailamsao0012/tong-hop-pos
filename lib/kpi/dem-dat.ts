// Đếm người đạt KPI (sếp, 30/12/2026): ai đủ KPI công ty, ai đúng tiến độ KPI công ty, ai đúng tiến độ KPI sếp đặt.
// Phần thuần. Đúng tiến độ = đã đạt từ KPI tháng × số ngày đã qua (tính cả hôm nay) ÷ số ngày của tháng, như cột "KPI thực tế".
import { phanSepDat, type ThemKpi } from '@/lib/kpi/kpi-ap-dung';

export const MUC_DAT = ['du-cong-ty', 'kip-cong-ty', 'kip-sep'] as const;
export type MucDat = (typeof MUC_DAT)[number];
export const TEN_MUC_DAT: Record<MucDat, string> = { 'du-cong-ty': 'Đủ KPI công ty', 'kip-cong-ty': 'Đúng tiến độ công ty', 'kip-sep': 'Đúng tiến độ sếp đặt' };
type Dong = { revenue: number; closeRate?: number | null } & ThemKpi;

/** Đủ KPI công ty của một người. null: chưa có KPI công ty, hoặc người này không tính KPI. */
export const duCongTy = (t: Dong | undefined, daDat: number, chia: (goal: number) => number = (g) => g): boolean | null => {
  const muc = t && !t.khongTinh ? chia(t.congTy ?? 0) : 0;
  return muc > 0 ? daDat >= muc : null;
};

/** Từng mục: danh sách người có KPI đó (`co`) và người đạt (`dat`). `xem`: người đang xem có quyền thấy KPI của người này không. */
export function demDat(p: { ids: readonly string[]; dong: (id: string) => Dong | undefined; daDat: (id: string) => number; xem: (id: string) => boolean; soNgay: number; ngayThang: number; chia?: (goal: number, id: string) => number }): Record<MucDat, { co: string[]; dat: string[] }> {
  const ra: Record<MucDat, { co: string[]; dat: string[] }> = { 'du-cong-ty': { co: [], dat: [] }, 'kip-cong-ty': { co: [], dat: [] }, 'kip-sep': { co: [], dat: [] } };
  for (const id of p.ids) {
    const t = p.dong(id);
    if (!t || t.khongTinh || !p.xem(id)) continue;
    const net = p.daDat(id), chia = (g: number) => (g > 0 ? p.chia?.(g, id) ?? g : 0);
    const congTy = chia(t.congTy ?? 0), sep = chia(phanSepDat(t).revenue);
    const kip = (goal: number) => net * p.ngayThang >= goal * p.soNgay;
    const ghi = (m: MucDat, goal: number, dat: boolean) => { if (goal > 0) { ra[m].co.push(id); if (dat) ra[m].dat.push(id); } };
    ghi('du-cong-ty', congTy, net >= congTy);
    ghi('kip-cong-ty', congTy, kip(congTy));
    ghi('kip-sep', sep, kip(sep));
  }
  return ra;
}
