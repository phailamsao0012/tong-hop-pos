// Bảng tên chung sản phẩm (việc 13, plan 14 việc 09/12/2026): luật xếp tên món giống nhau ở JS và SQL, đúng các ca dễ nhầm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { SP_BY_KH, SP_CHUNG, SP_HANG_BAN, SP_LUAT, spKhOf, spKhSql } from '../lib/shared/san-pham-chung';

// Tên món mẫu theo bảng anh đã duyệt (bỏ mã số đầu tên cho gọn): tên → ký hiệu.
const CASES: [string, string | null][] = [
  ['THUỐC THÚ Y GENTADOX', 'GEN'],
  ['NANO01 - GENTADOX BIO - NANOSHIELD Hỗ Trợ Hô Hấp & Tiêu Hóa Cho Gà Vịt Heo Bò Gói 100g', 'GEN'],
  ['THUỐC THÚ Y BIO NANO SHIELD', 'GEN'],
  ['1 hôp NANO SHIELD', 'GEN'],
  ['Thuốc thú y Doxytylo 10g', 'DXT'],
  ['DOXY150 - DOXY - TYLO Giải Pháp Hỗ Trợ Các Vấn Đề Hô Hấp Cho Gia Cầm', 'DXT'],
  ['Thuốc Thú Y Flo - Doxy', 'FLO'],
  ['FLO01 - Flodoxy – Giải pháp hỗ trợ đường hô hấp & tiêu hóa cho gia súc, gia cầm', 'FLO'],
  ['OXY1G - OXYTETRA 50 Hỗ Trợ Các Vấn Đề Về Đường Hô Hấp Tiêu Hóa Cho Gia Súc Gia Cầm', 'OXY'],
  ['Monocoz', 'MNC'],
  ['LONG ĐỜM BROM', 'BRM'],
  ['SÁT TRÙNG BENCID', 'BEN'],
  ['SÁT TRÙNG BIO-NANO CLEAN', 'BEN'],
  ['NL01 - BIO-NANO CLEAN – Chế phẩm làm sạch bề mặt chuồng trại & dụng cụ chăn nuôi 1KG', 'BEN'],
  ['Bổ đậm đặc (1kg)', 'BDD'],
  ['BDD1 - Bổ Đậm Đặc Megatech Thức Ăn Bổ Sung Vitamin Axit Amin Cho Heo Chất Lượng Cao', 'BDD'],
  ['Gluco KC (200g)', 'GKC'],
  ['Điện Giải GlUCO K C Cho Vật Nuôi, Giải Pháp Bổ Sung Vitamin Khoáng Chất Cho Gia Súc Gia Cầm', 'GKC'],
  ['THỨC ĂN BỔ SUNG VITAMIN GLUCAN IMMUNO 1KG', 'GLU'],
  ['CANXI KHOÁNG', 'CXK'],
  ['KÍCH SỮA PRO 1KG', 'KSU'],
  ['GOLD MILK 1KG', 'KSU'],
  ['Megatech Mega Vita Plus - Bổ Sung Vitamin & Khoáng Chất Cho Vật Nuôi', 'MVP'],
  ['AD3E selen 1kg', 'AD3'],
  ['DINH DƯỠNG VỖ BÉO NUTRI - MAX (500g)', 'NMX'],
  ['VỖ BÉO', 'NMX'],
  ['VỖ BÉO BIO - NANO GROWTH', 'GRW'],
  ['VỖ BÉO GROWMIX', 'GRW'],
  ['Men tỏi ALL ZYM (100G)', 'MTA'],
  ['Men Tỏi All Zym - Bổ Sung Lợi Khuẩn, Tăng Sức Đề Kháng Cho Gia Súc, Gia Cầm (1kg)', 'MTA'],
  ['tỏi', 'MTA'],
  ['MEN CAO TỎI 200g (200G)', 'MCT'],
  ['Cao tỏi ALL ZYM', 'MCT'],
  ['Men Cao Tỏi All Zym cho Gà Heo Bò – Bổ Sung Lợi Khuẩn (Gói 1kg)', 'MCT'],
  ['Mega All Zyme Thuỷ Sản', 'MAZ'],
  ['Rắc chuồng SUPER BIO-100', 'SBI'],
  ['Giải độc gan Detox Powder', 'DTX'],
  ['BỔ GAN RUỘT THÚ Y - BOGARU NANO', 'HEP'],
  ['HEPA PLUS 1 Lit', 'HEP'],
  ['Diệt Ruồi GOOD KILL', 'GKL'],
  ['Diệt ruồi XRN 800ml', 'GKL'],
  ['Vòi xịt ruồi', 'PKI'],
  ['PHÂN BÓN SUPER FERTILIZER', 'SVG'],
  ['SIÊU VÔ GẠO', 'SVG'],
  ['SVG - Siêu Vô Gạo new', 'SVG'],
  ['PHÂN BÓN MEGAROOT', 'MRT'],
  ['MEGA GREEN – Vi sinh xử lý nước ao nuôi (Gói 500g)', 'MGR'],
  ['Quà Tặng', 'QUA'],
  ['Quà tết khách VIP', 'QUA'],
  ['đóng túi', 'PKI'],
  ['túi', 'PKI'],
  ['Hàng mẫu', 'XXX'],
  ['SIM', 'XXX'],
  ['Sản phẩm mới chưa có trong bảng', null],
];

void test('xếp tên món về tên chung, đúng các ca dễ nhầm', () => {
  for (const [name, kh] of CASES) assert.equal(spKhOf(name), kh, name);
});

void test('SQL xếp giống JS', () => {
  const db = new DatabaseSync(':memory:');
  const q = db.prepare(`WITH t(x) AS (SELECT ?) SELECT ${spKhSql('x')} AS k FROM t`);
  for (const [name] of CASES) assert.equal((q.get(name) as { k: string | null }).k, spKhOf(name), name);
});

void test('bảng gọn: ký hiệu không trùng, luật nào cũng trỏ về nhóm có thật, đã gộp theo anh', () => {
  assert.equal(new Set(SP_CHUNG.map((s) => s.kh)).size, SP_CHUNG.length);
  for (const [kh] of SP_LUAT) assert.ok(SP_BY_KH[kh], kh);
  assert.equal(SP_LUAT.length, SP_CHUNG.length);
  assert.equal(SP_BY_KH.BNS, undefined);
  assert.equal(SP_BY_KH.BNC, undefined);
  assert.ok(!SP_HANG_BAN.some((s) => s.kh === 'QUA' || s.kh === 'PKI' || s.kh === 'XXX'));
});

void test('ký hiệu C: mã luôn 3 chữ, ảnh có thật trong public/sp, combo và thẻ đơn trỏ về mã có thật', async () => {
  const { existsSync } = await import('node:fs');
  const { SP_ANH, SP_COMBO, SEGMENT_KY_HIEU } = await import('../lib/shared/san-pham-chung');
  for (const s of SP_CHUNG) assert.match(s.kh, /^[A-Z0-9]{3}$/, s.kh);
  for (const kh of SP_ANH) assert.ok(existsSync(new URL(`../public/sp/${kh}.png`, import.meta.url)), kh);
  for (const c of Object.values(SP_COMBO)) for (const m of c.mon) assert.ok(SP_BY_KH[m], m);
  for (const kh of Object.values(SEGMENT_KY_HIEU)) assert.ok(SP_BY_KH[kh] || SP_COMBO[kh], kh);
});
