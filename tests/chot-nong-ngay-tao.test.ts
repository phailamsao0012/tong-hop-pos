// Trang "Trong ngày · chốt nóng" theo NGÀY TẠO ĐƠN (anh Vũ 03/12/2026, plan docs/plans/2026-12-03-chot-nong-ngay-tao).
// Dữ liệu ảo, không tên / số thật. Ngày 05/11/2026 giờ VN = 2026-11-04T17:00Z .. 2026-11-05T17:00Z.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDb } from './support/d1-sqlite';
import { hotCloseByEmployee } from '../lib/kpi/hot-close';
import { liveReport } from '../lib/reports/live-report';
import { shiftReport } from '../lib/reports/shift-report';

const S = '2026-11-04T17:00:00', E = '2026-11-05T17:00:00';

function seed() {
  const { raw, db } = emptyDb();
  const order = raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,phone,seller_id,seller_assigned_at,first_closed_at,first_confirmed_by,status_code,net_total,created_at,fetched_at)
    VALUES (?,?,'1',?,?,?,?,?,?,?,?,?,'x')`);
  const add = (id: string, phone: string, seller: string, assigned: string, closedAt: string | null, closer: string | null, status: number, net: number, created: string) =>
    order.run(id, 'p1', id, phone, seller, assigned, closedAt, closer, status, net, created);
  // Tạo 9h VN, đã chốt; cùng SĐT tạo thêm đơn còn Mới → chỉ một số.
  add('a1', '0900000001', 'e1', '2026-11-05T02:00:00', '2026-11-05T03:00:00', null, 1, 100, '2026-11-05T02:00:00');
  add('a2', '0900000001', 'e1', '2026-11-05T02:10:00', null, null, 0, 30, '2026-11-05T02:10:00');
  // Tạo 10h VN, còn Mới.
  add('a3', '0900000002', 'e2', '2026-11-05T03:00:00', null, null, 0, 20, '2026-11-05T03:00:00');
  // Đơn tạo 2 ngày trước, chia lại và chốt hôm nay → không vào số nhận / số chốt; vẫn là hoạt động xác nhận.
  add('old', '0900000003', 'e1', '2026-11-05T04:00:00', '2026-11-05T04:30:00', null, 1, 500, '2026-11-03T05:00:00');
  // Tạo hôm nay 16h VN, chốt sáng hôm sau → vẫn tính chốt cho ngày tạo.
  add('late', '0900000004', 'e2', '2026-11-05T09:00:00', '2026-11-06T02:00:00', null, 2, 40, '2026-11-05T09:00:00');
  // Đơn đã xoá → không tính.
  add('del', '0900000005', 'e1', '2026-11-05T05:00:00', '2026-11-05T05:10:00', null, 7, 999, '2026-11-05T05:00:00');
  // Người khác chốt SĐT không được giao cho mình → số chốt tính cho người bán của đơn.
  add('cross', '0900000006', 'e2', '2026-11-05T06:00:00', '2026-11-05T06:30:00', 'e3', 1, 60, '2026-11-05T06:00:00');
  // Tạo 0h30 VN (cột 00:00), còn Mới.
  add('night', '0900000007', 'e1', '2026-11-04T17:30:00', null, null, 0, 10, '2026-11-04T17:30:00');
  return { raw, db };
}

void test('chốt nóng theo ngày tạo: đơn cũ chia lại không vào số nhận; đơn tạo hôm nay chốt muộn vẫn tính; mỗi SĐT một lần; đơn xoá bỏ', async () => {
  const { db } = seed();
  const rows = await hotCloseByEmployee(db, ['p1'], S, E);
  const by = new Map(rows.map((r) => [r.employeeId, r]));
  assert.deepEqual(rows.map((r) => r.employeeId), ['e2', 'e1', 'e3']);
  assert.deepEqual(by.get('e1'), { employeeId: 'e1', received: 2, closed: 1, rate: 50, hotOrders: 1, hotValue: 100, activityOrders: 2, activityValue: 600 });
  assert.deepEqual(by.get('e2'), { employeeId: 'e2', received: 3, closed: 2, rate: 2 / 3 * 100, hotOrders: 2, hotValue: 100, activityOrders: 0, activityValue: 0 });
  assert.deepEqual(by.get('e3'), { employeeId: 'e3', received: 0, closed: 0, rate: null, hotOrders: 0, hotValue: 0, activityOrders: 1, activityValue: 60 });
  // Khung chỉ 9h–10h VN: chỉ a1, a2 (một SĐT, đã chốt).
  const nine = await hotCloseByEmployee(db, ['p1'], '2026-11-05T02:00:00', '2026-11-05T03:00:00');
  assert.deepEqual(nine.map((r) => [r.employeeId, r.received, r.closed, r.hotOrders]), [['e1', 1, 1, 1]]);
});

void test('liveReport cùng định nghĩa: số nhận 5, số chốt 3 theo đơn tạo trong kỳ', async () => {
  seed();
  const r = await liveReport({ posIds: ['p1'], employeeIds: [], start: S, end: E, endExclusive: E, includeHours: false, includeMonthly: false, onlyMonthly: false });
  assert.equal(r.summary.received, 5);
  assert.equal(r.summary.closed, 3);
  assert.equal(r.summary.hotOrders, 3);
  assert.equal(r.summary.currentConfirmedValue, 200);
  assert.equal(r.summary.rate, 60);
  const e2 = r.employees.find((e) => e.id === 'e2')!;
  assert.deepEqual([e2.received, e2.closed, e2.hotOrders], [3, 2, 2]);
});

void test('shiftReport cả ngày: tổng, theo giờ tạo đơn, đơn nhận trong ca theo ngày tạo; Xác nhận mới nhất vẫn theo giờ xác nhận', async () => {
  seed();
  const r = await shiftReport({ role: 'owner' }, new URLSearchParams({ shift: 'day' }), ['p1'], '2026-11-05', '2026-11-05');
  assert.equal(r.total.received, 5);
  assert.equal(r.total.closed, 3);
  assert.equal(r.total.rate, 60);
  const hour = (h: number) => r.hourly[h];
  assert.deepEqual([hour(0).received, hour(0).closed], [1, 0]);
  assert.deepEqual([hour(9).received, hour(9).closed, hour(9).value], [1, 1, 100]);
  assert.deepEqual([hour(13).received, hour(13).closed, hour(13).value], [1, 1, 60]);
  assert.deepEqual([hour(16).received, hour(16).closed, hour(16).value], [1, 1, 40]);
  assert.equal(r.hourly.reduce((s, h) => s + h.received, 0), 5);
  assert.equal(r.hourly.reduce((s, h) => s + h.closed, 0), 3);
  assert.deepEqual(r.orderStates.orders.map((o) => o.id).sort(), ['a1', 'a2', 'a3', 'cross', 'late', 'night']);
  assert.ok(r.orderStates.orders.every((o) => o.createdAt >= S && o.createdAt < E));
  assert.ok(r.feed.some((f) => f.id === 'old'), 'Xác nhận mới nhất vẫn theo giờ xác nhận');
  assert.ok(!r.feed.some((f) => f.id === 'late'), 'chốt hôm sau không nằm trong dòng xác nhận hôm nay');
  assert.match(r.definitions.received, /ngày tạo đơn/);
});
