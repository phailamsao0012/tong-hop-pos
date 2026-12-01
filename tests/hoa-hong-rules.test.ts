// Luật hoa hồng (lib/luong/hoa-hong-rules.ts) bằng cơ chế ẢO: số tròn tự đặt, không phải cơ chế thật của công ty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { giaiDoanCuaThang, goiYCoChe, goiYCoCheLyDo, phanTramDat, timBac, tinhHoaHong, type CoChe } from '../lib/luong/hoa-hong-rules';

// Cơ chế ảo: dưới 10 triệu không có mức; [10tr, 20tr) 1%; [20tr, 30tr) không ghi mức; [30tr, 50tr) 2% + thưởng 500k;
// "trên 50 triệu" 3% + thưởng 1tr. Thử việc: mốc 5tr tháng 1, 8tr tháng 2, hưởng 1,5%.
const TR = 1_000_000;
const ao: CoChe = {
  id: 'sale', ten: 'Sale ảo', boPhan: 'sale', kpi: 40 * TR, thuViec: [5 * TR, 8 * TR], phanTramThuViec: 1.5,
  bac: [
    { tu: 10 * TR, den: 20 * TR, phanTram: 1, thuong: 0 },
    { tu: 30 * TR, den: 50 * TR, phanTram: 2, thuong: 500_000 },
    { tu: 50 * TR, den: null, tuLoaiTru: true, phanTram: 3, thuong: TR },
  ],
};

void test('biên bậc: đúng mốc vào bậc, dưới mốc 1 đồng chưa vào', () => {
  assert.equal(timBac(ao, 10 * TR), 0);
  assert.equal(timBac(ao, 10 * TR - 1), null);
  assert.equal(timBac(ao, 20 * TR - 1), 0);
  assert.equal(timBac(ao, 30 * TR), 1);
  assert.equal(timBac(ao, 30 * TR - 1), null);
  const r = tinhHoaHong(ao, 10 * TR, 'chinh-thuc');
  assert.deepEqual([r.bac, r.phanTram, r.hoaHong, r.thuong, r.tong], [0, 1, 100_000, 0, 100_000]);
});

void test('bậc "trên X": đúng X chưa vào bậc, X + 1 đồng mới vào', () => {
  assert.equal(timBac(ao, 50 * TR), null);
  assert.equal(timBac(ao, 50 * TR + 1), 2);
  const r = tinhHoaHong(ao, 60 * TR, 'chinh-thuc');
  assert.deepEqual([r.bac, r.phanTram, r.hoaHong, r.thuong, r.tong], [2, 3, 1_800_000, TR, 2_800_000]);
});

void test('khoảng không ghi mức ra 0 (cả hoa hồng lẫn thưởng)', () => {
  for (const ds of [0, 9 * TR, 25 * TR]) {
    const r = tinhHoaHong(ao, ds, 'chinh-thuc');
    assert.deepEqual([r.bac, r.phanTram, r.hoaHong, r.thuong, r.tong], [null, 0, 0, 0, 0]);
  }
});

void test('phần trăm nhân với toàn bộ doanh số (không luỹ tiến), thưởng cộng vào tổng', () => {
  const r = tinhHoaHong(ao, 40 * TR, 'chinh-thuc');
  assert.equal(r.hoaHong, 800_000);
  assert.equal(r.thuong, 500_000);
  assert.equal(r.tong, r.hoaHong + r.thuong);
});

void test('làm tròn tới đồng', () => {
  assert.equal(tinhHoaHong(ao, 10_000_033, 'chinh-thuc').hoaHong, 100_000);
  assert.equal(tinhHoaHong(ao, 10_000_050, 'chinh-thuc').hoaHong, 100_001);
});

void test('thử việc: đạt mốc thì phần trăm thử việc, không thưởng; chưa đạt mốc thì 0', () => {
  const dat = tinhHoaHong(ao, 5 * TR, 'thu-viec-1');
  assert.deepEqual([dat.theoThuViec, dat.phanTram, dat.hoaHong, dat.thuong, dat.tong], [true, 1.5, 75_000, 0, 75_000]);
  const chua = tinhHoaHong(ao, 5 * TR - 1, 'thu-viec-1');
  assert.deepEqual([chua.theoThuViec, chua.phanTram, chua.tong], [false, 0, 0]);
  // Tháng 2 mốc cao hơn: 6 triệu chưa đạt.
  assert.equal(tinhHoaHong(ao, 6 * TR, 'thu-viec-2').tong, 0);
  assert.equal(tinhHoaHong(ao, 8 * TR, 'thu-viec-2').phanTram, 1.5);
  // Bậc chính thức 1% thấp hơn thử việc 1,5% nên vẫn theo thử việc.
  assert.equal(tinhHoaHong(ao, 15 * TR, 'thu-viec-1').phanTram, 1.5);
});

void test('thử việc vượt lên bậc chính thức có phần trăm cao hơn thì theo bậc chính thức, kể cả thưởng', () => {
  const r = tinhHoaHong(ao, 35 * TR, 'thu-viec-2');
  assert.deepEqual([r.theoThuViec, r.bac, r.phanTram, r.hoaHong, r.thuong, r.tong], [false, 1, 2, 700_000, 500_000, 1_200_000]);
});

void test('cơ chế không có mức thử việc: thử việc tính như chính thức', () => {
  const khong: CoChe = { ...ao, thuViec: null };
  assert.equal(tinhHoaHong(khong, 5 * TR, 'thu-viec-1').tong, 0);
  assert.equal(tinhHoaHong(khong, 12 * TR, 'thu-viec-1').phanTram, 1);
});

void test('còn thiếu để lên bậc; bậc cao nhất không còn thiếu', () => {
  assert.equal(tinhHoaHong(ao, 9 * TR, 'chinh-thuc').conThieuDeLenBac, TR);
  // Đang 1%: bậc kế có mức là 30 triệu (khoảng 20–30 triệu không có mức nên không tính là lên bậc).
  assert.equal(tinhHoaHong(ao, 15 * TR, 'chinh-thuc').conThieuDeLenBac, 15 * TR);
  // Bậc "trên 50 triệu": đúng 50 triệu còn thiếu 1 đồng.
  assert.equal(tinhHoaHong(ao, 50 * TR, 'chinh-thuc').conThieuDeLenBac, 1);
  assert.equal(tinhHoaHong(ao, 60 * TR, 'chinh-thuc').conThieuDeLenBac, null);
  // Thử việc chưa đạt mốc: còn thiếu tới mốc thử việc.
  assert.equal(tinhHoaHong(ao, 4 * TR, 'thu-viec-1').conThieuDeLenBac, TR);
  // Thử việc đã đạt mốc 1,5%: bậc chính thức 1% không tốt hơn, bậc kế là 30 triệu (2%).
  assert.equal(tinhHoaHong(ao, 12 * TR, 'thu-viec-1').conThieuDeLenBac, 18 * TR);
});

void test('doanh số âm coi như 0', () => {
  assert.equal(tinhHoaHong(ao, -5 * TR, 'chinh-thuc').tong, 0);
});

void test('giai đoạn theo ngày vào làm', () => {
  assert.deepEqual(giaiDoanCuaThang('2026-10-20', '2026-10'), { giaiDoan: 'thu-viec-1', chuaRoNgayVao: false });
  assert.deepEqual(giaiDoanCuaThang('2026-10-20', '2026-11'), { giaiDoan: 'thu-viec-2', chuaRoNgayVao: false });
  assert.deepEqual(giaiDoanCuaThang('2026-10-20', '2026-12'), { giaiDoan: 'chinh-thuc', chuaRoNgayVao: false });
  assert.deepEqual(giaiDoanCuaThang('2025-12-01', '2026-01'), { giaiDoan: 'thu-viec-2', chuaRoNgayVao: false });
  assert.deepEqual(giaiDoanCuaThang(null, '2026-11'), { giaiDoan: 'chinh-thuc', chuaRoNgayVao: true });
  assert.deepEqual(giaiDoanCuaThang('', '2026-11'), { giaiDoan: 'chinh-thuc', chuaRoNgayVao: true });
});

void test('gợi ý cơ chế: 4 trường hợp, CSKH theo POS chính khi chưa chọn team', () => {
  const nhom = { pos: ['pos-ga', 'pos-mycos'], team: [] };
  assert.equal(goiYCoChe({ boPhan: 'sale', vanPhong: 'Thái Nguyên', posChinh: 'pos-ga', teams: [] }, nhom), 'sale-tn');
  assert.equal(goiYCoChe({ boPhan: 'sale', vanPhong: 'Hà Nội', posChinh: 'pos-ga', teams: [] }, nhom), 'sale');
  assert.equal(goiYCoChe({ boPhan: 'sale', vanPhong: null, posChinh: null, teams: [] }, nhom), 'sale');
  assert.equal(goiYCoChe({ boPhan: 'cskh', vanPhong: 'Hà Nội', posChinh: 'pos-mycos', teams: [] }, nhom), 'cskh-ga-mycos');
  assert.equal(goiYCoChe({ boPhan: 'cskh', vanPhong: 'Thái Nguyên', posChinh: 'pos-khac', teams: [] }, nhom), 'cskh-tn');
  assert.equal(goiYCoChe({ boPhan: 'cskh', vanPhong: null, posChinh: null, teams: [] }, nhom), 'cskh-tn');
  assert.equal(goiYCoChe({ boPhan: 'cskh', vanPhong: null, posChinh: 'pos-ga', teams: [] }, { pos: [], team: [] }), 'cskh-tn');
  // Chưa chọn team: người thuộc team nào cũng không đổi kết quả (giữ số cũ).
  assert.equal(goiYCoChe({ boPhan: 'cskh', vanPhong: null, posChinh: 'pos-khac', teams: ['wt-ga'] }, nhom), 'cskh-tn');
  assert.deepEqual(goiYCoCheLyDo({ boPhan: 'cskh', vanPhong: null, posChinh: 'pos-ga', teams: [] }, nhom), { ma: 'cskh-ga-mycos', lyDo: 'theo-pos', team: null });
  assert.deepEqual(goiYCoCheLyDo({ boPhan: 'cskh', vanPhong: null, posChinh: null, teams: [] }, nhom), { ma: 'cskh-tn', lyDo: 'mac-dinh', team: null });
  assert.deepEqual(goiYCoCheLyDo({ boPhan: 'sale', vanPhong: 'Thái Nguyên', posChinh: null, teams: [] }, nhom), { ma: 'sale-tn', lyDo: 'theo-van-phong', team: null });
  assert.deepEqual(goiYCoCheLyDo({ boPhan: 'sale', vanPhong: null, posChinh: null, teams: [] }, nhom), { ma: 'sale', lyDo: 'mac-dinh', team: null });
});

void test('gợi ý cơ chế theo team: CSKH trong team nhóm → Gà và Mycos, ngoài team → Thái Nguyên, không xét POS; Sale không đổi', () => {
  const nhom = { pos: ['pos-ga', 'pos-mycos'], team: ['wt-ga', 'wt-mycos'] };
  // Thuộc team nhóm nhưng POS chính ngoài nhóm POS.
  assert.deepEqual(goiYCoCheLyDo({ boPhan: 'cskh', vanPhong: 'Thái Nguyên', posChinh: 'pos-khac', teams: ['wt-mycos'] }, nhom), { ma: 'cskh-ga-mycos', lyDo: 'theo-team', team: 'wt-mycos' });
  // Ngoài team nhưng POS chính trong nhóm POS.
  assert.deepEqual(goiYCoCheLyDo({ boPhan: 'cskh', vanPhong: 'Hà Nội', posChinh: 'pos-ga', teams: ['wt-khac'] }, nhom), { ma: 'cskh-tn', lyDo: 'theo-team', team: null });
  assert.deepEqual(goiYCoCheLyDo({ boPhan: 'cskh', vanPhong: null, posChinh: null, teams: [] }, nhom), { ma: 'cskh-tn', lyDo: 'theo-team', team: null });
  assert.equal(goiYCoChe({ boPhan: 'sale', vanPhong: 'Thái Nguyên', posChinh: 'pos-ga', teams: ['wt-ga'] }, nhom), 'sale-tn');
  assert.equal(goiYCoChe({ boPhan: 'sale', vanPhong: 'Hà Nội', posChinh: 'pos-ga', teams: ['wt-ga'] }, nhom), 'sale');
});

void test('% đạt KPI', () => {
  assert.equal(phanTramDat(30 * TR, 40 * TR), 75);
  assert.equal(phanTramDat(30 * TR, 0), null);
});
