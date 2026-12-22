import assert from 'node:assert/strict';
import { test } from 'node:test';
import { employeeGoals, monthByPerson, withStaffKpi } from '../lib/zalo/staff-kpi';

const rows = [
  { sellerId: 'a', day: '2026-12-01', closedNet: 10 },
  { sellerId: 'a', day: '2026-12-12', closedNet: 5 },
  { sellerId: 'b', day: '2026-11-30', closedNet: 99 }, // tháng trước: bỏ
  { sellerId: 'b', day: '2026-12-12', closedNet: 7 },
  { sellerId: '', day: '2026-12-12', closedNet: 3 }, // không mã người: bỏ
];

void test('monthByPerson cộng từ ngày 1 tới hết hôm qua, theo mã người', () => {
  assert.deepEqual(monthByPerson(rows, '2026-12-01', '2026-12-12'), { a: 15, b: 7 });
});

void test('employeeGoals chỉ lấy KPI từng người, 0 = chưa đặt', () => {
  assert.deepEqual(employeeGoals([
    { scope: 'employee', refId: 'a', revenue: 100 },
    { scope: 'employee', refId: 'b', revenue: 0 },
    { scope: 'team', refId: 'a', revenue: 999 },
  ]), { a: 100 });
});

void test('withStaffKpi: ảnh ca cộng số hôm nay, ảnh 8h không cộng lại', () => {
  const month = { m: { a: 15, b: 7 }, g: { a: 100 } };
  const people = [{ id: 'a', name: 'A', net: 4, orders: 1 }, { id: 'c', name: 'C', net: 2, orders: 1 }];
  assert.deepEqual(withStaffKpi(people, month, true), [
    { id: 'a', name: 'A', net: 4, orders: 1, monthNet: 19, goal: 100 },
    { id: 'c', name: 'C', net: 2, orders: 1, monthNet: 2, goal: null },
  ]);
  assert.deepEqual(withStaffKpi(people, month, false).map((p) => p.monthNet), [15, 0]);
});

void test('withStaffKpi: chưa có số tháng thì giữ ảnh kiểu cũ', () => {
  assert.deepEqual(withStaffKpi([{ id: 'a', name: 'A', net: 4, orders: 1 }], null, true), [{ id: 'a', name: 'A', net: 4, orders: 1 }]);
});
