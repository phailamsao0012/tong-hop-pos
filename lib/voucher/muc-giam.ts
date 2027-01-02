// Mức giảm của voucher điện tử theo giá trị đơn (docs/plans/2027-01-02-voucher-dien-tu). Hàm thuần, trang web và máy chủ dùng chung. Mức là dữ liệu chủ hệ thống đặt.

/** Từ `tu` tới `den` đồng thì giảm `giam`. `tuHon` = phải lớn hơn `tu`; `denHet` = đúng bằng `den` vẫn tính; `den` null = không có trần. */
export type MucGiam = { tu: number; tuHon: boolean; den: number | null; denHet: boolean; giam: number };
/** Mức của đơn này; null = không rơi vào mức nào. Giữa hai mức có khoảng trống là do người đặt, không phải lỗi. */
export const timMuc = (muc: readonly MucGiam[], giaTri: number): MucGiam | null =>
  muc.find((m) => (m.tuHon ? giaTri > m.tu : giaTri >= m.tu) && (m.den === null || (m.denHet ? giaTri <= m.den : giaTri < m.den))) ?? null;

const so = new Intl.NumberFormat('vi-VN'), trieu = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 });
export const tien = (n: number) => `${so.format(n)}đ`;
const gon = (n: number) => `${trieu.format(n / 1e6)} triệu`;
/** "Từ 1 đến dưới 2 triệu". */
export const chuMuc = (m: MucGiam) => `${m.tuHon ? 'Trên' : 'Từ'} ${gon(m.tu)}${m.den === null ? '' : ` ${m.denHet ? 'đến hết' : 'đến dưới'} ${gon(m.den)}`}`;
export const cauGiam = (muc: readonly MucGiam[], giaTri: number) => { const m = timMuc(muc, giaTri); return m ? `Giảm ${tien(m.giam)}` : 'Chưa đủ mức giảm'; };

/** Kiểm dữ liệu gửi lên: số nguyên, mức sau không lấn mức trước. null = sai. */
export function docMuc(x: unknown): MucGiam[] | null {
  if (!Array.isArray(x) || x.length > 20) return null;
  const nguyen = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 1e10;
  const ds: MucGiam[] = [];
  for (const v of x as Record<string, unknown>[]) {
    const den = v?.den ?? null;
    if (!v || !nguyen(v.tu) || !nguyen(v.giam) || v.giam === 0 || (den !== null && (!nguyen(den) || den <= v.tu))) return null;
    ds.push({ tu: v.tu, tuHon: v.tuHon === true, den, denHet: den !== null && v.denHet === true, giam: v.giam });
  }
  ds.sort((a, b) => a.tu - b.tu);
  return ds.every((m, i) => { const t = ds[i - 1]; return !t || (t.den !== null && (t.den < m.tu || (t.den === m.tu && !(t.denHet && !m.tuHon)))); }) ? ds : null;
}
