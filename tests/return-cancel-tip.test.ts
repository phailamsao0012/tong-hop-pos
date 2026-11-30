import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rateCellValue, sumRateInputs, type RateTipInput } from '../app/return-cancel-tip';

// Số ảo. Khung rê chuột ô Hoàn, Hủy bảng Từng nhân viên (30/11/2026).
const row = (o: Partial<RateTipInput> & { ret?: [number, number]; cancel?: [number, number] } = {}): RateTipInput => ({
  orders: o.orders ?? 100, closedOrders: o.closedOrders ?? 60, closedNet: o.closedNet ?? 30_000_000, net: o.net ?? 50_000_000,
  deletedOrders: o.deletedOrders ?? 0,
  groups: {
    returned: { orders: o.ret?.[0] ?? 3, net: o.ret?.[1] ?? 1_500_000 },
    cancelled: { orders: o.cancel?.[0] ?? 10, net: o.cancel?.[1] ?? 4_000_000 },
    shipping: { orders: 7, net: 3_500_000 },
    delivered: { orders: 40, net: 20_000_000 },
  },
});
const rows = (t?: { rows?: [string, string][] }) => Object.fromEntries(t?.rows ?? []);

void test('có hoàn: số đơn, doanh số và phép chia đúng mẫu số "đã gửi ĐVVC"', () => {
  const v = rateCellValue(row(), 'shipped', 'Người A');
  assert.equal(v.ret, 6);
  assert.equal(v.tip?.ret.title, 'Hoàn · Người A');
  const r = rows(v.tip?.ret);
  assert.equal(r['Đơn hoàn'], '3 đơn');
  assert.match(r['Doanh số hoàn'], /^1\.500\.000\s₫$/);
  assert.equal(r['Tỷ lệ theo đơn'], '6,0% = 3 / 50 đơn đã gửi ĐVVC');
  assert.match(r['Tỷ lệ theo doanh số'], /^6,0% = /);
});

void test('mẫu số theo Cách tính: đơn chốt và đơn lên', () => {
  assert.equal(rows(rateCellValue(row(), 'closed', 'A').tip?.ret)['Tỷ lệ theo đơn'], '5,0% = 3 / 60 đơn chốt');
  assert.equal(rows(rateCellValue(row(), 'created', 'A').tip?.ret)['Tỷ lệ theo đơn'], '3,0% = 3 / 100 đơn lên');
});

void test('không hoàn và mẫu số 0: không chia, không hiện tỷ lệ theo doanh số', () => {
  const v = rateCellValue(row({ orders: 0, closedOrders: 0, closedNet: 0, net: 0, ret: [0, 0], cancel: [0, 0] }), 'closed', 'A');
  assert.equal(v.ret, null);
  assert.equal(v.cancel, null);
  assert.equal(rows(v.tip?.ret)['Đơn hoàn'], '0 đơn');
  assert.equal(rows(v.tip?.ret)['Tỷ lệ theo đơn'], '— (chưa có đơn chốt)');
  assert.equal(rows(v.tip?.ret)['Tỷ lệ theo doanh số'], undefined);
  assert.equal(rows(v.tip?.cancel)['Tỷ lệ theo doanh số'], undefined);
});

void test('hủy: trừ đơn đã xoá ở số đơn, ghi rõ doanh số còn gồm đơn xoá', () => {
  const none = rows(rateCellValue(row(), 'shipped', 'A').tip?.cancel);
  assert.equal(none['Đơn hủy'], '10 đơn');
  assert.doesNotMatch(none['Doanh số hủy'], /xoá/);
  assert.equal(none['Tỷ lệ theo đơn'], '10,0% = 10 / 100 đơn lên');
  assert.match(none['Tỷ lệ theo doanh số'], /^8,0% = /);
  const v = rateCellValue(row({ deletedOrders: 2 }), 'shipped', 'A');
  assert.equal(v.cancelled, 8);
  assert.equal(v.cancel, 8);
  const r = rows(v.tip?.cancel);
  assert.match(r['Doanh số hủy'], /\(gồm 2 đơn đã xoá\)$/);
  assert.equal(r['Tỷ lệ theo đơn'], '8,0% = 8 / 100 đơn lên');
  assert.equal(r['Tỷ lệ theo doanh số'], undefined);
});

void test('dòng Tổng bằng cộng các dòng', () => {
  const a = row(), b = row({ orders: 50, closedOrders: 30, ret: [2, 800_000], cancel: [5, 1_000_000], deletedOrders: 1 });
  const all = sumRateInputs([a, b]);
  assert.equal(all.orders, 150);
  assert.equal(all.closedOrders, 90);
  assert.equal(all.deletedOrders, 1);
  assert.deepEqual(all.groups.returned, { orders: 5, net: 2_300_000 });
  assert.deepEqual(all.groups.cancelled, { orders: 15, net: 5_000_000 });
  const v = rateCellValue(all, 'shipped', 'Tổng · 2 người');
  assert.equal(v.returned, 5);
  assert.equal(v.cancelled, 14);
  assert.equal(v.tip?.cancel.title, 'Hủy · Tổng · 2 người');
});
