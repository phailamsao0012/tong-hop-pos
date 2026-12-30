// Tỉnh, miền của khách (plan 2026-12-30, phần B). Pancake ghi lẫn tên 63 tỉnh cũ và 34 tỉnh mới, có dấu hoặc không dấu;
// quy hết về 34 tên mới. Miền Trung gồm cả Tây Nguyên. Tệp thuần, giao diện dùng chung được.
export type Mien = 'bac' | 'trung' | 'nam';
export const MIEN_TEN: Record<Mien, string> = { bac: 'Miền Bắc', trung: 'Miền Trung', nam: 'Miền Nam' };

/** [tên mới, miền, các tỉnh cũ đã gộp vào hoặc cách ghi khác]. */
const BANG: [string, Mien, string[]][] = [
  ['Hà Nội', 'bac', []], ['Cao Bằng', 'bac', []], ['Lạng Sơn', 'bac', []], ['Quảng Ninh', 'bac', []],
  ['Lai Châu', 'bac', []], ['Điện Biên', 'bac', []], ['Sơn La', 'bac', []],
  ['Tuyên Quang', 'bac', ['Hà Giang']], ['Lào Cai', 'bac', ['Yên Bái']], ['Thái Nguyên', 'bac', ['Bắc Kạn', 'Bắc Cạn']],
  ['Phú Thọ', 'bac', ['Vĩnh Phúc', 'Hòa Bình']], ['Bắc Ninh', 'bac', ['Bắc Giang']], ['Hưng Yên', 'bac', ['Thái Bình']],
  ['Hải Phòng', 'bac', ['Hải Dương']], ['Ninh Bình', 'bac', ['Hà Nam', 'Nam Định']],
  ['Thanh Hóa', 'trung', []], ['Nghệ An', 'trung', []], ['Hà Tĩnh', 'trung', []], ['Quảng Trị', 'trung', ['Quảng Bình']],
  ['Huế', 'trung', ['Thừa Thiên Huế', 'Thừa Thiên']], ['Đà Nẵng', 'trung', ['Quảng Nam']], ['Quảng Ngãi', 'trung', ['Kon Tum']],
  ['Gia Lai', 'trung', ['Bình Định']], ['Khánh Hòa', 'trung', ['Ninh Thuận']], ['Lâm Đồng', 'trung', ['Đắk Nông', 'Đắc Nông', 'Bình Thuận']],
  ['Đắk Lắk', 'trung', ['Đắc Lắc', 'Phú Yên']],
  ['TP Hồ Chí Minh', 'nam', ['Hồ Chí Minh', 'HCM', 'Sài Gòn', 'Bình Dương', 'Bà Rịa - Vũng Tàu', 'Vũng Tàu']],
  ['Đồng Nai', 'nam', ['Bình Phước']], ['Tây Ninh', 'nam', ['Long An']], ['Cần Thơ', 'nam', ['Sóc Trăng', 'Hậu Giang']],
  ['Vĩnh Long', 'nam', ['Bến Tre', 'Trà Vinh']], ['Đồng Tháp', 'nam', ['Tiền Giang']], ['Cà Mau', 'nam', ['Bạc Liêu']],
  ['An Giang', 'nam', ['Kiên Giang']],
];
export const TINH: { ten: string; mien: Mien }[] = BANG.map(([ten, mien]) => ({ ten, mien })).sort((a, b) => a.ten.localeCompare(b.ten, 'vi'));

/** Chữ thường, không dấu, gọn khoảng trắng: dùng khi tìm trong địa chỉ. */
export const khongDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
const khoa = (s: string) => khongDau(s).replace(/^(tinh|thanh pho|tp)\b[.\s]*/, '').replace(/[^a-z0-9]/g, '');
const TRA = new Map(BANG.flatMap(([ten, mien, cu]) => [ten, ...cu].map((t) => [khoa(t), { ten, mien }] as const)));

/** Tên tỉnh Pancake ghi → tên mới và miền; tên lạ giữ nguyên chữ, miền để trống. */
export function doiTinh(ten: string | null | undefined): { ten: string | null; mien: Mien | null } {
  const goc = (ten ?? '').replace(/\s+/g, ' ').trim();
  if (!goc) return { ten: null, mien: null };
  return TRA.get(khoa(goc)) ?? { ten: goc, mien: null };
}

/** Phần chi tiết (thôn, số nhà, huyện cũ) của địa chỉ đầy đủ: bỏ đuôi trùng với tên xã, tỉnh đã hiện ở dòng trên. */
export function diaChiChiTiet(diaChi: string | null, xa: string | null, tinh: string | null) {
  if (!diaChi) return null;
  const phan = diaChi.split(',').map((x) => x.trim()).filter(Boolean), bo = new Set(['viet nam', khongDau(xa ?? ''), khongDau(tinh ?? '')]);
  while (phan.length && bo.has(khongDau(phan.at(-1)!))) phan.pop();
  return phan.join(', ') || null;
}
