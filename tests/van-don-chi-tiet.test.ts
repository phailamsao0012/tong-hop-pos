import assert from 'node:assert/strict';
import test from 'node:test';
import { chiTietBang, type CtRow } from '@/lib/reports/van-don-chi-tiet';

const r = (pos_id: string, seller_id: string | null, dept: string | null, status_code: number, n: number, net: number): CtRow => ({ pos_id, seller_id, dept, status_code, n, net });
const bang = (gui: CtRow[], len: CtRow[] = []) => chiTietBang(gui, len, (_p, m) => m.toUpperCase(), (p) => `POS ${p}`, ['p1', 'p2']);

void test('Chuyển đi = đã nhận + đang giao + hoàn, theo đơn và theo giá trị; trạng thái chưa gửi không tính', () => {
  const k = bang([r('p1', 'a', 'sale', 3, 5, 500), r('p1', 'a', 'sale', 16, 1, 100), r('p1', 'a', 'sale', 2, 2, 300), r('p1', 'a', 'sale', 4, 1, 50), r('p1', 'a', 'sale', 5, 1, 50), r('p1', 'a', 'sale', 6, 9, 900)]).khoi[0].tong;
  assert.deepEqual([k.chuyenDi, k.daNhan, k.dangGiao, k.hoan], [{ don: 10, tien: 1000 }, { don: 6, tien: 600 }, { don: 2, tien: 300 }, { don: 2, tien: 100 }]);
  assert.deepEqual([k.tiLe.daNhan, k.tiLe.dangGiao, k.tiLe.hoan], [{ don: 60, tien: 60 }, { don: 20, tien: 30 }, { don: 20, tien: 10 }]);
});

void test('Đã lên tính cả đơn hủy; tỉ lệ chuyển đi theo đơn và giá trị cùng nhóm đơn nên không vượt 100%', () => {
  const k = bang([r('p1', 'a', 'sale', 3, 50, 9999)], [r('p1', 'a', 'sale', 3, 6, 700), r('p1', 'a', 'sale', 6, 2, 200), r('p1', 'a', 'sale', 17, 2, 100)]).khoi[0].tong;
  assert.deepEqual([k.daLen, k.daLenDaChuyen, k.tiLe.daChuyen], [{ don: 10, tien: 1000 }, { don: 6, tien: 700 }, { don: 60, tien: 70 }]);
});

void test('Mỗi bộ phận một khối, không cộng Sale với CSKH; dòng tổng bằng tổng từng người và từng POS', () => {
  const b = bang([r('p2', 'a', 'sale', 3, 3, 30), r('p1', 'a', 'sale', 3, 2, 20), r('p1', 'b', 'sale', 2, 4, 40), r('p1', 'c', 'cskh', 3, 7, 70)]);
  assert.deepEqual(b.khoi.map((k) => [k.ma, k.tong.chuyenDi.don]), [['sale', 9], ['cskh', 7]]);
  const sale = b.khoi[0], cong = (l: { chuyenDi: { don: number } }[]) => l.reduce((s, x) => s + x.chuyenDi.don, 0);
  assert.deepEqual(sale.pos.map((p) => [p.ten, p.tong.chuyenDi.don, cong(p.nguoi)]), [['POS p1', 6, 6], ['POS p2', 3, 3]]);
  assert.deepEqual(sale.nguoi.map((n) => [n.ten, n.chuyenDi.don]), [['A', 5], ['B', 4]]);
});

void test('Người MKT, người không có hậu tố và đơn không có người lên đứng ngoài bảng nhưng được đếm; mẫu số 0 thì để trống', () => {
  const b = bang([r('p1', 'x', null, 3, 3, 30), r('p1', null, null, 6, 5, 50)], [r('p1', null, null, 6, 5, 50), r('p1', 'm', 'mkt', 17, 1, 10)]);
  assert.deepEqual([b.ngoai.chuyenDi, b.ngoai.daLen, b.ngoai.tong.daLen], [3, 6, { don: 6, tien: 60 }]);
  assert.deepEqual(b.ngoai.nguoi.map((n) => [n.ten, n.chuyenDi.don, n.daLen.don]), [['X', 3, 0], ['Đơn không ghi người lên', 0, 5], ['M', 0, 1]]);
  assert.deepEqual(b.khoi, []);
  const s = bang([], [r('p1', 'a', 'sale', 17, 1, 10)]).khoi[0].tong.tiLe;
  assert.deepEqual([s.hoan, s.daChuyen], [{ don: null, tien: null }, { don: 0, tien: 0 }]);
});

void test('Đã chuyển đi, trừ hoàn: cùng nhóm đơn đã lên, bỏ đơn đang hoàn và đã hoàn', () => {
  const k = bang([], [r('p1', 'a', 'sale', 3, 6, 600), r('p1', 'a', 'sale', 4, 1, 100), r('p1', 'a', 'sale', 5, 1, 100), r('p1', 'a', 'sale', 6, 2, 200)]).khoi[0].tong;
  assert.deepEqual([k.daLenDaChuyen, k.daLenTruHoan, k.tiLe.truHoan], [{ don: 8, tien: 800 }, { don: 6, tien: 600 }, { don: 60, tien: 60 }]);
});

void test('Theo dự án chính: mỗi người một lần, POS nhiều đơn nhất hoặc dự án đã ghi; tổng bộ phận như Theo POS', () => {
  const b = bang([r('p1', 'a', 'sale', 3, 2, 20), r('p2', 'a', 'sale', 3, 5, 50), r('p1', 'b', 'sale', 3, 4, 40), { ...r('p1', 'c', 'sale', 3, 3, 30), du_an: 'p2', quang: 'từ 05/12/2026' }]);
  assert.deepEqual(b.khoi[0].duAn.map((p) => [p.ten, p.tong.chuyenDi.don, p.nguoi.map((n) => [n.ten, n.chuyenDi.don])]), [['POS p1', 4, [['B', 4]]], ['POS p2', 10, [['A', 7], ['C', 3]]]]);
  assert.equal(b.khoi[0].duAn.reduce((s, p) => s + p.tong.chuyenDi.don, 0), b.khoi[0].tong.chuyenDi.don);
  // Dòng gồm đủ mọi quãng ngày của một người thì không ghi quãng; chỉ gồm một phần thì ghi.
  assert.equal(b.khoi[0].duAn[1].nguoi[1].quang, undefined);
  const tach = bang([{ ...r('p1', 'c', 'sale', 3, 3, 30), quang: 'trước 05/12/2026' }, { ...r('p1', 'c', 'cskh', 3, 1, 10), quang: 'từ 05/12/2026' }]);
  assert.deepEqual(tach.khoi.map((k) => k.nguoi[0].quang), ['trước 05/12/2026', 'từ 05/12/2026']);
  // Bằng nhau thì theo thứ tự POS trên web.
  assert.equal(bang([r('p2', 'a', 'sale', 3, 1, 1), r('p1', 'a', 'sale', 3, 1, 1)]).khoi[0].duAn[0].ma, 'p1');
});
