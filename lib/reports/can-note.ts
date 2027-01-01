// "Cần note" ở trang Khách theo nhân viên đếm theo thứ khách đã mua (sếp 01/01/2027): mặc định khách từng mua kháng sinh.
// Đọc products_json của customer_stats (sản phẩm trong đơn thành công). Món tặng (thành tiền 0) không tính là đã mua.
// Sát khuẩn (Bencid, Bio Nano Clean, Godkill, SK, GK), men tỏi, bổ, điện giải không có trong danh sách này nên không tự đưa khách vào Cần note;
// khách mua cả hai vẫn tính vì có kháng sinh.
export const QUA_HAN_NGAY = 20;

/** Mẫu LIKE không phân biệt hoa thường; tên thật có nhiều kiểu viết: "Doxytylo", "Flo - Doxy", "Oxytetra", "BIO-NANO SHIELD". */
export const KHANG_SINH = {
  gentadox: { ten: 'Gentadox', mau: '%gentadox%' },
  doxytylo: { ten: 'Doxy Tylo', mau: '%doxy%tylo%' },
  'flo-doxy': { ten: 'Flo-Doxy', mau: '%flo%doxy%' },
  oxytetra: { ten: 'Combo Oxytetra', mau: '%oxy%tetra%' },
  'oxy-bo-huyet': { ten: 'Oxy + Bổ huyết', mau: '%oxy%huy%' },
  'nano-shield': { ten: 'Bio Nano Shield', mau: '%nano%shield%' },
} as const;
type MaThuoc = keyof typeof KHANG_SINH;
export type LoaiNote = 'ks' | 'all' | MaThuoc;
export const LOAI_NOTE: [LoaiNote, string][] = [['ks', 'Kháng sinh'], ['all', 'Tất cả'], ...Object.entries(KHANG_SINH).map(([k, x]) => [k as MaThuoc, x.ten] as [LoaiNote, string])];
export const tenLoaiNote = (l: LoaiNote) => LOAI_NOTE.find(([k]) => k === l)?.[1] ?? 'Kháng sinh';
export const docLoaiNote = (v: string | null): LoaiNote => LOAI_NOTE.find(([k]) => k === v)?.[0] ?? 'ks';
const mauCua = (l: Exclude<LoaiNote, 'all'>) => l === 'ks' ? Object.values(KHANG_SINH).map((x) => x.mau) : [KHANG_SINH[l].mau];

/** Bản thuần để kiểm: khách đã mua loại này chưa. */
export function daMua(products: { name: string; total: number }[], loai: LoaiNote) {
  if (loai === 'all') return true;
  const re = mauCua(loai).map((m) => new RegExp(m.slice(1, -1).split('%').join('.*'), 'i'));
  return products.some((p) => p.total > 0 && re.some((r) => r.test(p.name)));
}

/**
 * Biểu thức 0/1: khách (bí danh c của pos_customers) đang cần note, tức chưa note lần nào hoặc quá hạn, và đã mua loại đang chọn.
 * Có đúng một dấu ? là mốc quá hạn. Ô tổng, cột từng nhân viên và danh sách đều dùng biểu thức này nên luôn bằng nhau.
 * Chỉ đọc customer_stats của khách quá hạn (theo khoá), dò chữ thô trước rồi mới mở JSON.
 */
export function canNoteSql(loai: LoaiNote) {
  const han = '(c.last_note_at IS NULL OR c.last_note_at<?)';
  if (loai === 'all') return han;
  const mau = mauCua(loai), co = (cot: string) => `(${mau.map((m) => `${cot} LIKE '${m}'`).join(' OR ')})`;
  return `(CASE WHEN ${han} THEN EXISTS (SELECT 1 FROM customer_stats k WHERE k.id=c.pos_id||':'||c.phone AND ${co('k.products_json')} AND EXISTS (
    SELECT 1 FROM json_each(CASE WHEN json_valid(k.products_json) THEN k.products_json ELSE '[]' END) p WHERE json_extract(p.value,'$.total')>0 AND ${co("json_extract(p.value,'$.name')")})) ELSE 0 END)`;
}
