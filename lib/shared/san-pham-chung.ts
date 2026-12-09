// Bảng tên chung sản phẩm (việc 13, plan 14 việc; anh Vũ ok bảng gợi ý 09/12/2026 16h19).
// 270 tên mặt hàng trên 8 POS gộp về một tên chung + ký hiệu + nhóm lớn. Anh chốt: Bio-Nano Clean = Bencid, Bio Nano Shield = Gentadox.
// Xếp theo tên món (raw_pos_order_items.name), xét luật từ trên xuống, khớp luật đầu tiên. Tên mới chưa khớp luật nào = "Chưa xếp nhóm".
// Mẫu so theo kiểu LIKE của SQLite: không phân biệt hoa thường với chữ không dấu; chữ có dấu phải đúng (hoặc dùng _ thay một chữ).
// Không ghi số đơn hay tên khách ở đây (repo công khai).

export const SP_NHOM_LON = ['Thuốc chính', 'Hỗ trợ hô hấp', 'Sát trùng', 'Dinh dưỡng', 'Vỗ béo', 'Men, vi sinh', 'Gan', 'Diệt ruồi', 'Phân bón', 'Thuỷ sản', 'Không tính là hàng bán'] as const;
export type SpNhomLon = (typeof SP_NHOM_LON)[number];
export type SpChung = { kh: string; ten: string; nhom: SpNhomLon };

export const SP_CHUNG: readonly SpChung[] = [
  { kh: 'GEN', ten: 'Gentadox', nhom: 'Thuốc chính' },
  { kh: 'DXT', ten: 'Doxytylo', nhom: 'Thuốc chính' },
  { kh: 'OXY', ten: 'Oxytetra (Mycos)', nhom: 'Thuốc chính' },
  { kh: 'FLO', ten: 'Flo-Doxy', nhom: 'Thuốc chính' },
  { kh: 'MNC', ten: 'Monocoz', nhom: 'Thuốc chính' },
  { kh: 'BRM', ten: 'Long đờm Brom', nhom: 'Hỗ trợ hô hấp' },
  { kh: 'BEN', ten: 'Sát trùng Bencid', nhom: 'Sát trùng' },
  { kh: 'BDD', ten: 'Bổ đậm đặc', nhom: 'Dinh dưỡng' },
  { kh: 'GKC', ten: 'Điện giải Gluco KC', nhom: 'Dinh dưỡng' },
  { kh: 'CXK', ten: 'Canxi khoáng', nhom: 'Dinh dưỡng' },
  { kh: 'GLU', ten: 'Glucan Immuno', nhom: 'Dinh dưỡng' },
  { kh: 'KSU', ten: 'Kích sữa', nhom: 'Dinh dưỡng' },
  { kh: 'MVP', ten: 'Mega Vita Plus', nhom: 'Dinh dưỡng' },
  { kh: 'AD3', ten: 'AD3E selen', nhom: 'Dinh dưỡng' },
  { kh: 'NMX', ten: 'Vỗ béo Nutri-Max', nhom: 'Vỗ béo' },
  { kh: 'GRW', ten: 'Vỗ béo Bio-Nano Growth / Growmix', nhom: 'Vỗ béo' },
  { kh: 'MTA', ten: 'Men tỏi All Zym', nhom: 'Men, vi sinh' },
  { kh: 'SBI', ten: 'Rắc chuồng Super Bio', nhom: 'Men, vi sinh' },
  { kh: 'MCT', ten: 'Men cao tỏi', nhom: 'Men, vi sinh' },
  { kh: 'DTX', ten: 'Detox giải độc gan', nhom: 'Gan' },
  { kh: 'HEP', ten: 'Bổ gan ruột (Hepa Plus / Bogaru)', nhom: 'Gan' },
  { kh: 'GKL', ten: 'Diệt ruồi Goodkill', nhom: 'Diệt ruồi' },
  { kh: 'SVG', ten: 'Phân bón Siêu Vô Gạo', nhom: 'Phân bón' },
  { kh: 'MRT', ten: 'Phân bón Megaroot', nhom: 'Phân bón' },
  { kh: 'MAZ', ten: 'Mega All Zyme Thuỷ Sản', nhom: 'Thuỷ sản' },
  { kh: 'MGR', ten: 'Mega Green', nhom: 'Thuỷ sản' },
  { kh: 'QUA', ten: 'Quà tặng', nhom: 'Không tính là hàng bán' },
  { kh: 'PKI', ten: 'Phụ kiện / đóng gói', nhom: 'Không tính là hàng bán' },
  { kh: 'XXX', ten: '(không phải sản phẩm)', nhom: 'Không tính là hàng bán' },
];
export const SP_KH = SP_CHUNG.map((s) => s.kh);
export const SP_BY_KH: Readonly<Record<string, SpChung>> = Object.fromEntries(SP_CHUNG.map((s) => [s.kh, s]));
/** Nhóm là hàng bán (bộ lọc sản phẩm chỉ cho chọn những nhóm này). */
export const SP_HANG_BAN = SP_CHUNG.filter((s) => s.nhom !== 'Không tính là hàng bán');

/** Luật xếp tên món → ký hiệu, xét từ trên xuống. Thứ tự quan trọng: Men cao tỏi và Mega All Zyme trước Men tỏi; Doxy-Tylo trước Flo-Doxy; món phụ (vòi xịt ruồi) trước Diệt ruồi. */
export const SP_LUAT: readonly (readonly [string, readonly string[]])[] = [
  ['XXX', ['%hàng mẫu%', '%hợp đồng lao động%', 'sim', 'supper']],
  ['QUA', ['%quà t%', '%qu_ t_ng%']],
  ['PKI', ['%vòi xịt%', '%v_i x_t%', '%đóng túi%', '%đóng gói%', 'túi']],
  ['MAZ', ['%mega all zyme%']],
  ['MCT', ['%cao t_i%']],
  ['MTA', ['%men t_i%', '%all zym%', 't_i']],
  ['GEN', ['%gentadox%', '%nano shield%', '%nanoshield%', '%oxy%huy%']],
  ['DXT', ['%doxytylo%', '%doxy%tylo%']],
  ['FLO', ['%flo%doxy%']],
  ['OXY', ['%oxytetra%']],
  ['MNC', ['%monocoz%']],
  ['BRM', ['%brom%']],
  ['BEN', ['%bencid%', '%nano clean%', '%nano-clean%']],
  ['GLU', ['%glucan%']],
  ['GKC', ['%gluco%']],
  ['BDD', ['%b_ __m __c%']],
  ['CXK', ['%canxi%']],
  ['KSU', ['%k_ch s_a%', '%gold milk%']],
  ['MVP', ['%vita plus%']],
  ['AD3', ['%ad3e%']],
  ['GRW', ['%growth%', '%growmix%']],
  ['NMX', ['%nutri%max%', '%nutrimax%', 'v_ b_o']],
  ['SBI', ['%super bio%']],
  ['DTX', ['%detox%']],
  ['HEP', ['%hepa%', '%bogaru%']],
  ['GKL', ['%goodkill%', '%good kill%', '%xrn%']],
  ['SVG', ['%fertilizer%', '%v_ g_o%', 'svg %']],
  ['MRT', ['%megaroot%']],
  ['MGR', ['%mega green%']],
];

/** LIKE của SQLite viết bằng JS: % = chuỗi bất kỳ, _ = một chữ; chỉ chữ không dấu A–Z là không phân biệt hoa thường. */
function likeMatch(text: string, pattern: string): boolean {
  const lowerAscii = (s: string) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());
  const re = lowerAscii(pattern).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('%', '.*').replaceAll('_', '.');
  return new RegExp(`^${re}$`, 'su').test(lowerAscii(text));
}

/** Bỏ dấu, chữ thường, bỏ khoảng trắng (đ → d) để so tên gõ tay. */
export const spLoose = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, '');
/** Tên gõ tay (cột Sản phẩm trên sheet CPQC, Đầu não 09/12/2026): cùng luật tên chung nhưng không phân biệt hoa thường, dấu,
 *  khoảng trắng; extra là tên gọi riêng của sheet, chỉ xét khi luật chung không khớp. */
export function spKhOfLoose(name: string, extra: readonly (readonly [string, readonly string[]])[] = []): string | null {
  const n = spLoose(name);
  if (!n) return null;
  for (const [kh, likes] of [...SP_LUAT, ...extra]) if (likes.some((l) => likeMatch(n, spLoose(l)))) return kh;
  return null;
}

/** Ký hiệu tên chung của một tên món (null = chưa xếp nhóm). */
export function spKhOf(name: string): string | null {
  const n = name.trim();
  for (const [kh, likes] of SP_LUAT) if (likes.some((l) => likeMatch(n, l))) return kh;
  return null;
}

const lit = (v: string) => `'${v.replaceAll("'", "''")}'`;
/** Biểu thức SQL trả ký hiệu tên chung của cột tên món (NULL = chưa xếp nhóm). Cùng luật với spKhOf. */
export function spKhSql(nameCol: string): string {
  const n = `TRIM(${nameCol})`;
  return `CASE ${SP_LUAT.map(([kh, likes]) => `WHEN ${likes.map((l) => `${n} LIKE ${lit(l)}`).join(' OR ')} THEN ${lit(kh)}`).join(' ')} ELSE NULL END`;
}

/** Điều kiện "đơn (bí danh `alias`) có món bán (không phải quà, số lượng > 0) thuộc một trong các tên chung". */
export function orderHasSpSql(alias: string, khs: readonly string[]): string {
  return `EXISTS (SELECT 1 FROM raw_pos_order_items sp WHERE sp.order_id=${alias}.id AND sp.is_bonus=0 AND sp.quantity>0 AND (${spKhSql('sp.name')}) IN (${khs.map(lit).join(',')}))`;
}

/** Ký hiệu C (anh Vũ ok 09/12/2026 16h19): ảnh sản phẩm 96px ở public/sp/<mã>.png. Mã chưa có ảnh thì hiện viên chữ theo màu nhóm. */
export const SP_ANH = new Set(['BDD', 'BEN', 'CXK', 'DTX', 'DXT', 'FLO', 'GEN', 'GKC', 'GKL', 'GLU', 'GRW', 'HEP', 'KSU', 'MAZ', 'MCT', 'MGR', 'MNC', 'MRT', 'MTA', 'MVP', 'NMX', 'OXY', 'SBI', 'SVG', 'HH', 'MYC']);
/** Combo (viên đậm): mã và các món bên trong. */
export const SP_COMBO: Readonly<Record<string, { ten: string; mon: readonly string[] }>> = {
  HH: { ten: 'Hô hấp (Flo-Doxy + Long đờm Brom)', mon: ['FLO', 'BRM'] },
  CB2: { ten: 'CB2 (Bencid + Glucan)', mon: ['BEN', 'GLU'] },
  MYC: { ten: 'Combo Oxytetra (Oxytetra + Bổ đậm đặc)', mon: ['OXY', 'BDD'] },
};
/** Thẻ đơn (lib/pancake/order-segments.ts) → ký hiệu hiện cạnh tên thẻ. Thẻ "Khác" không có ký hiệu. */
export const SEGMENT_KY_HIEU: Readonly<Record<string, string>> = { gentadox: 'GEN', oxy: 'MYC', 'ho-hap': 'HH', 'sat-trung': 'CB2', 'flo-doxy': 'FLO', doxytylo: 'DXT' };
