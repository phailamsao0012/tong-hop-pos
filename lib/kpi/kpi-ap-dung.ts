// KPI đang áp dụng cho từng người (anh Vũ 29/12/2026): "KPI công ty" đặt chung cho một nhóm (bộ phận × dự án chính), "KPI sếp đặt" là số riêng
// của một người và thắng KPI công ty. Để trống thì theo KPI công ty; người có dấu "Không tính KPI" thì không có KPI.
// Phần thuần, dùng được cả ở trình duyệt. Đọc và ghi kho: lib/kpi/kpi-cong-ty.ts.
import { MA_CO_CHE, maCoChe, type BoPhanLuong, type DuAn, type MaCoChe } from '@/lib/luong/hoa-hong-rules';

/** Một mức KPI công ty. `cap` để sẵn cho cách chia thêm theo cấp bậc: hiện luôn null, thêm chiều này sau không phải đổi dữ liệu đã lưu. */
export type MucKpi = { boPhan: BoPhanLuong; duAn: DuAn; cap: string | null; doanhThu: number; tiLeChot: number | null };
/** Nhóm của từng tài khoản trong một tháng. `phu`: tài khoản phụ → tài khoản chính của cùng một người (KPI công ty chỉ tính một lần). */
export type NhomThang = { nhom: Record<string, MaCoChe>; phu: Record<string, string> };
export type ThangKpi = { muc: MucKpi[]; /** Nhóm chọn tay, thắng nhóm tự xếp. */ tay: Record<string, MaCoChe>; /** Người có dấu "Không tính KPI". */ khong: string[];
  /** KPI công ty lấy từ mốc đủ 100% lương cơ bản ở trang Lương (01/01/2027), thắng số đặt chung của nhóm. */ rieng?: Record<string, number> } & NhomThang;

export type NguonKpi = 'sep' | 'cong-ty' | 'khong' | null;
/** Phần thêm vào dòng KPI của người khi tháng đó có KPI công ty hoặc có người "Không tính KPI". Dòng không có phần này: doanh thu là KPI sếp đặt. */
export type ThemKpi = { sepDat?: number; sepChot?: number | null; congTy?: number | null; congTyChot?: number | null; /** KPI công ty lấy từ mốc lương của người này. */ tuLuong?: boolean; nhomKpi?: MaCoChe | null; nguon?: NguonKpi; khongTinh?: boolean };
type Dong = { scope: string; refId: string; revenue: number; closedOrders: number; workingDays: number | null; updatedAt: string; closeRate?: number | null; aov?: number | null } & ThemKpi;

export const coKpiCongTy = (t: ThangKpi | null) => !!t && (t.muc.length > 0 || t.khong.length > 0 || Object.keys(t.rieng ?? {}).length > 0);
export const nguoiCua = (t: NhomThang, id: string) => t.phu[id] ?? id;
export const nhomCua = (t: ThangKpi, id: string): MaCoChe | null => { const n = nguoiCua(t, id); return t.tay[n] ?? t.nhom[n] ?? null; };
export const mucCua = (muc: readonly MucKpi[], ma: MaCoChe | null) => (ma ? muc.find((m) => m.cap === null && maCoChe(m.boPhan, m.duAn) === ma) ?? null : null);

/** Gắn KPI đang áp dụng vào các dòng của tháng. Tháng chưa có KPI công ty và không ai "Không tính KPI": trả đúng các dòng cũ. */
export function apDungKpi<T extends Dong>(rows: T[], t: ThangKpi | null): T[] {
  if (!t || !coKpiCongTy(t)) return rows;
  const khong = new Set(t.khong), theoNguoi = new Map<string, { so: boolean; chot: boolean }>();
  for (const r of rows) if (r.scope === 'employee') {
    const n = nguoiCua(t, r.refId), x = theoNguoi.get(n) ?? { so: false, chot: false };
    theoNguoi.set(n, { so: x.so || r.revenue > 0, chot: x.chot || !!r.closeRate });
  }
  const mocCua = (id: string) => (nguoiCua(t, id) === id && t.rieng?.[id]) || null;
  const mot = (r: T): T => {
    const n = nguoiCua(t, r.refId), ma = nhomCua(t, r.refId), muc = n === r.refId ? mucCua(t.muc, ma) : null;
    const sepDat = r.revenue, sepChot = r.closeRate ?? null, them = { sepDat, sepChot, congTy: mocCua(r.refId) ?? (muc?.doanhThu || null), congTyChot: muc?.tiLeChot ?? null, nhomKpi: ma, ...(mocCua(r.refId) ? { tuLuong: true } : {}) };
    if (khong.has(n)) return { ...r, ...them, revenue: 0, closedOrders: 0, closeRate: null, aov: null, khongTinh: true, nguon: 'khong' };
    const sep = theoNguoi.get(n), revenue = sepDat || (sep?.so ? 0 : them.congTy ?? 0);
    return { ...r, ...them, revenue, closeRate: sepChot ?? (sep?.chot ? null : them.congTyChot), nguon: sepDat ? 'sep' : revenue ? 'cong-ty' : null };
  };
  const co = new Set(rows.filter((r) => r.scope === 'employee').map((r) => r.refId));
  const trong = [...new Set([...Object.keys(t.nhom), ...Object.keys(t.tay), ...t.khong, ...Object.keys(t.rieng ?? {})])].filter((id) => !co.has(id) && (khong.has(id) || mocCua(id) || mucCua(t.muc, nhomCua(t, id))))
    .map((refId) => ({ scope: 'employee', refId, revenue: 0, closedOrders: 0, workingDays: null, updatedAt: '', closeRate: null }) as unknown as T);
  return [...rows.map((r) => (r.scope === 'employee' ? mot(r) : r)), ...trong.map(mot)];
}

/** Phần sếp đặt của một dòng (số nằm trong kho). Màn sửa KPI phải sửa và gửi lại số này, không gửi KPI đang áp dụng. */
export function phanSepDat<T extends { revenue: number; closeRate?: number | null } & ThemKpi>(r: T): T {
  if (r.sepDat === undefined) return r;
  const { sepDat, sepChot, congTy: _a, congTyChot: _b, tuLuong: _f, nhomKpi: _c, nguon: _d, khongTinh: _e, ...con } = r;
  return { ...con, revenue: sepDat, closeRate: sepChot ?? null } as unknown as T;
}

const laObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const laNhom = (v: unknown): v is MaCoChe => (MA_CO_CHE as readonly unknown[]).includes(v);
export const MA_NGUOI = /^[\w-]{1,100}$/;
const soTien = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e12 ? Math.round(v) : null);
const soChot = (v: unknown) => (v === null || v === undefined || v === 0 ? 0 : typeof v === 'number' && v > 0 && v <= 100 ? Math.round(v * 10) / 10 : null);

/** Phần sửa gửi lên: chỉ các ô vừa đổi. muc: mã nhóm → số mới; tay: người → nhóm (null = tự xếp lại); khong: người → có dấu hay không. */
export type SuaKpiCongTy = { muc?: Record<string, { doanhThu: number; tiLeChot: number | null }>; tay?: Record<string, MaCoChe | null>; khong?: Record<string, boolean> };
export function kiemSua(v: unknown): SuaKpiCongTy | null {
  if (!laObj(v)) return null;
  const ra: SuaKpiCongTy = {};
  for (const k of ['muc', 'tay', 'khong'] as const) if (v[k] !== undefined && (!laObj(v[k]) || Object.keys(v[k]).length > 500)) return null;
  if (laObj(v.muc)) {
    ra.muc = {};
    for (const [ma, x] of Object.entries(v.muc)) {
      const d = laObj(x) ? soTien(x.doanhThu) : null, c = laObj(x) ? soChot(x.tiLeChot) : null;
      if (!laNhom(ma) || d === null || c === null) return null;
      ra.muc[ma] = { doanhThu: d, tiLeChot: c || null };
    }
  }
  if (laObj(v.tay)) { for (const [id, ma] of Object.entries(v.tay)) if (!MA_NGUOI.test(id) || !(ma === null || laNhom(ma))) return null; ra.tay = v.tay as SuaKpiCongTy['tay']; }
  if (laObj(v.khong)) { for (const [id, co] of Object.entries(v.khong)) if (!MA_NGUOI.test(id) || typeof co !== 'boolean') return null; ra.khong = v.khong as SuaKpiCongTy['khong']; }
  return ra;
}

/** Sửa phần sếp đặt của một dòng ngay trên trang (chưa lưu) và tính lại KPI đang áp dụng. Lưu xong trang tải lại số của máy chủ. */
export function suaSepDat<T extends { revenue: number; closeRate?: number | null } & ThemKpi>(r: T, moi: { revenue?: number; closeRate?: number | null }): T {
  if (r.sepDat === undefined) return { ...r, ...moi };
  const sepDat = moi.revenue ?? r.sepDat, sepChot = moi.closeRate === undefined ? r.sepChot ?? null : moi.closeRate;
  if (r.khongTinh) return { ...r, sepDat, sepChot };
  const revenue = sepDat || r.congTy || 0;
  return { ...r, sepDat, sepChot, revenue, closeRate: sepChot ?? r.congTyChot ?? null, nguon: sepDat ? 'sep' : revenue ? 'cong-ty' : null };
}
