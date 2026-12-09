// Luật hoa hồng (lib/luong/hoa-hong-rules.ts) bằng cơ chế ẢO: số tròn tự đặt, không phải cơ chế thật của công ty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BO_PHAN_CO_CHE, DU_AN_CO_CHE, MA_CO_CHE, POS_DU_AN_TRONG, TEN_CO_CHE, giaiDoanCuaThang, goiYCoChe, goiYCoCheLyDo, maCoChe, phanTramDat, timBac, tinhHoaHong, type CoChe,
} from '../lib/luong/hoa-hong-rules';

// Cơ chế ảo: dưới 10 triệu không có mức; [10tr, 20tr) 1%; [20tr, 30tr) không ghi mức; [30tr, 50tr) 2% + thưởng 500k;
// "trên 50 triệu" 3% + thưởng 1tr. Thử việc: mốc 5tr tháng 1, 8tr tháng 2, hưởng 1,5%.
const TR = 1_000_000;
const ao: CoChe = {
  id: 'sale-ga', ten: 'Sale ảo', boPhan: 'sale', kpi: 40 * TR, thuViec: [5 * TR, 8 * TR], phanTramThuViec: 1.5,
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

void test('8 cơ chế theo dự án: mã, tên, bộ phận, dự án, đúng thứ tự sếp ghi', () => {
  assert.deepEqual([...MA_CO_CHE], ['sale-mycos', 'cskh-mycos', 'sale-ga', 'cskh-ga', 'sale-lon', 'cskh-lon', 'sale-thuy-san', 'cskh-thuy-san']);
  assert.deepEqual(MA_CO_CHE.map((m) => TEN_CO_CHE[m]), ['Sale Mycos', 'CSKH Mycos', 'Sale Gà', 'CSKH Gà', 'Sale Lợn', 'CSKH Lợn', 'Sale Thủy sản', 'CSKH Thủy sản']);
  assert.equal(BO_PHAN_CO_CHE['cskh-thuy-san'], 'cskh');
  assert.equal(DU_AN_CO_CHE['sale-thuy-san'], 'thuy-san');
  assert.equal(maCoChe('cskh', 'lon'), 'cskh-lon');
});

// POS ảo theo dự án (không phải cách chia thật): pos-a, pos-b thuộc Gà; pos-c thuộc Lợn; pos-x không thuộc dự án nào.
const posDuAn = { mycos: [], ga: ['pos-a', 'pos-b'], lon: ['pos-c'], 'thuy-san': [] };
const ds = (posId: string, doanhSo: number, don = 1) => ({ posId, doanhSo, don, donTao: don });

void test('xếp dự án: dự án có doanh số giao thành công lớn nhất tháng (cộng các POS của dự án)', () => {
  // Gà 30 + 30 = 60 > Lợn 50, dù POS lớn nhất (pos-c) thuộc Lợn.
  const g = goiYCoCheLyDo('sale', [ds('pos-a', 30 * TR), ds('pos-b', 30 * TR), ds('pos-c', 50 * TR)], posDuAn);
  assert.deepEqual([g.ma, g.duAn, g.lyDo], ['sale-ga', 'ga', 'du-an-lon-nhat']);
  assert.deepEqual(g.theoDuAn, [{ duAn: 'ga', doanhSo: 60 * TR }, { duAn: 'lon', doanhSo: 50 * TR }]);
  assert.equal(goiYCoChe('cskh', [ds('pos-c', 10 * TR), ds('pos-x', 5 * TR)], posDuAn), 'cskh-lon');
});

void test('chưa xếp dự án: POS chính ngoài 4 dự án, không có doanh số, hoặc chưa gắn POS nào; không tự đoán', () => {
  assert.deepEqual(goiYCoCheLyDo('cskh', [ds('pos-x', 90 * TR), ds('pos-a', 10 * TR)], posDuAn).ma, null);
  assert.equal(goiYCoCheLyDo('cskh', [ds('pos-x', 90 * TR), ds('pos-a', 10 * TR)], posDuAn).lyDo, 'chua-xep');
  assert.equal(goiYCoChe('sale', [], posDuAn), null);
  assert.equal(goiYCoChe('sale', [ds('pos-a', 0, 0)], posDuAn), null);
  assert.equal(goiYCoChe('sale', [ds('pos-a', 50 * TR)], POS_DU_AN_TRONG), null);
});

void test('bằng doanh số: dự án nhiều đơn hơn, rồi theo thứ tự dự án', () => {
  assert.equal(goiYCoChe('sale', [ds('pos-a', 20 * TR, 2), ds('pos-c', 20 * TR, 5)], posDuAn), 'sale-lon');
  // Bằng cả đơn: POS chính theo thứ tự POS truyền vào, dự án theo thứ tự DU_AN (Gà trước Lợn).
  assert.equal(goiYCoCheLyDo('sale', [ds('pos-c', 20 * TR, 2), ds('pos-a', 20 * TR, 2)], posDuAn, ['pos-a', 'pos-c']).ma, 'sale-ga');
});

void test('% đạt KPI', () => {
  assert.equal(phanTramDat(30 * TR, 40 * TR), 75);
  assert.equal(phanTramDat(30 * TR, 0), null);
});
