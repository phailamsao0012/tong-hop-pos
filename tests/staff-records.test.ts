import assert from 'node:assert/strict';
import { test } from 'node:test';

// Khối "Tốt nhất từ trước tới nay" của Hồ sơ nhân sự (lib/reports/staff-records.ts). Số giả, người giả.
const day = (d: string, o: Partial<{ net: number; closed: number; orders: number; cc: number }> = {}) => ({ day: d, net: 0, closed: 0, orders: 0, cc: 0, ...o });

void test('gộp ngày thành tuần (thứ Hai tới Chủ nhật), tháng, năm; kỳ đang chạy dừng ở hôm nay', async () => {
  const { bucketDays } = await import('../lib/reports/staff-records');
  // 2026-11-29 là Chủ nhật, 2026-11-30 là thứ Hai.
  const days = [day('2026-11-29', { net: 100, closed: 1, orders: 4, cc: 2 }), day('2026-11-30', { net: 200, closed: 2, orders: 6, cc: 9 }), day('2026-12-01', { net: 50, closed: 1, orders: 2, cc: 1 })];
  const weeks = bucketDays(days, 'week', '2026-12-01');
  assert.deepEqual(weeks.map((w) => [w.start, w.end, w.net]), [['2026-11-23', '2026-11-29', 100], ['2026-11-30', '2026-12-01', 250]]);
  assert.equal(weeks[1].createdClosed, 8, 'đơn lên đã chốt không vượt đơn lên (min như hồ sơ tháng)');
  assert.equal(weeks[1].rate, 100);
  const months = bucketDays(days, 'month', '2026-12-01');
  assert.deepEqual(months.map((m) => [m.start, m.end, m.net, m.orders]), [['2026-11-01', '2026-11-30', 300, 10], ['2026-12-01', '2026-12-01', 50, 2]]);
  const years = bucketDays(days, 'year', '2026-12-01');
  assert.deepEqual(years.map((y) => [y.start, y.end, y.net, y.closed]), [['2026-01-01', '2026-12-01', 350, 4]]);
});

void test('tỷ lệ chốt cao nhất chỉ xét kỳ đủ đơn lên tối thiểu; doanh thu cao nhất không cần mốc', async () => {
  const { recordsOf, RECORD_MIN } = await import('../lib/reports/staff-records');
  assert.deepEqual(RECORD_MIN, { day: 10, week: 20, month: 30, year: 300 });
  const days = [
    day('2026-03-02', { net: 900, closed: 3, orders: 5, cc: 5 }), // 100% nhưng chỉ 5 đơn lên: không được chọn ngày
    day('2026-03-03', { net: 300, closed: 6, orders: 10, cc: 6 }), // 60%, đủ 10 đơn
    day('2026-03-04', { net: 400, closed: 4, orders: 12, cc: 5 }),
  ];
  const r = recordsOf(days, true, '2026-12-01');
  assert.equal(r.rate?.day?.start, '2026-03-03');
  assert.equal(r.rate?.day?.rate, 60);
  assert.equal(r.rate?.week?.start, '2026-03-02', 'tuần 27 đơn lên ≥ 20');
  assert.equal(r.rate?.month, null, 'tháng 27 đơn lên < 30: chưa có');
  assert.equal(r.rate?.year, null);
  assert.equal(r.net.day?.start, '2026-03-02', 'doanh thu ngày cao nhất không xét mốc đơn');
  assert.equal(r.net.year?.net, 1600);
  assert.equal(r.topClosedDay?.start, '2026-03-03');
  assert.deepEqual(r.total, { net: 1600, closed: 13, orders: 27, createdClosed: 16, rate: 16 / 27 * 100 });
});

void test('CSKH, MKT không có khối tỷ lệ chốt; người chưa có đơn ra trạng thái rỗng', async () => {
  const { recordsOf } = await import('../lib/reports/staff-records');
  const r = recordsOf([day('2026-03-03', { net: 300, closed: 6, orders: 40, cc: 30 })], false, '2026-12-01');
  assert.equal(r.rate, null);
  assert.equal(r.total?.rate, null);
  const empty = recordsOf([], true, '2026-12-01');
  assert.equal(empty.total, null);
  assert.equal(empty.topClosedDay, null);
  assert.deepEqual(Object.values(empty.net), [null, null, null, null]);
  assert.deepEqual(Object.values(empty.rate ?? {}), [null, null, null, null]);
});

void test('đơn lớn nhất: bỏ đơn hủy, xóa, mới; đọc theo chỉ mục phủ sẵn có; người chưa có đơn thì rỗng', async () => {
  const { emptyDb } = await import('./support/d1-sqlite');
  const { POS } = await import('../lib/shared/report-model');
  const { staffRecords } = await import('../lib/reports/staff-records');
  const { raw, db } = emptyDb();
  const pos = POS[0].id;
  const order = raw.prepare('INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,fetched_at,seller_id,first_closed_at,created_at,status_code,net_total) VALUES (?,?,?,?,?,?,?,?,?,?)');
  order.run('o1', pos, 'demo', 'DON-1', 'x', 'nv-gia', '2026-03-03T02:00:00Z', '2026-03-03T01:00:00Z', 3, 2_000_000);
  order.run('o2', pos, 'demo', 'DON-2', 'x', 'nv-gia', '2026-03-04T02:00:00Z', '2026-03-04T01:00:00Z', 6, 9_000_000); // hủy
  order.run('o3', pos, 'demo', 'DON-3', 'x', 'nv-gia', '2026-03-05T02:00:00Z', '2026-03-05T01:00:00Z', 7, 8_000_000); // xóa
  order.run('o4', pos, 'demo', 'DON-4', 'x', 'nv-khac', '2026-03-05T02:00:00Z', '2026-03-05T01:00:00Z', 3, 7_000_000); // người khác
  order.run('o5', pos, 'demo', 'DON-5', 'x', 'nv-gia', '2026-03-06T02:00:00Z', '2026-03-06T01:00:00Z', 1, 3_000_000);
  raw.prepare("INSERT INTO stats_daily (id,pos_id,day,seller_id,orders,closed_orders,closed_net,confirmed_orders,delivered_orders,updated_at) VALUES (?,?,?,?,?,?,?,?,?,'x')")
    .run('s1', pos, '2026-03-03', 'nv-gia', 12, 2, 5_000_000, 3, 4);
  const r = await staffRecords(db, 'nv-gia', 'sale', [pos], '2026-03-01', '2026-12-01');
  assert.equal(r.biggest?.orderId, 'DON-5');
  assert.equal(r.biggest?.net, 3_000_000);
  assert.equal(r.biggest?.day, '2026-03-06');
  assert.equal(r.net.day?.net, 5_000_000);
  assert.equal(r.rate?.day?.createdClosed, 7);
  // Câu tìm đơn lớn nhất đi theo chỉ mục phủ (pos_id, first_closed_at, status_code, seller_id, tiền), không quét bảng.
  const { biggestRowidSql } = await import('../lib/reports/staff-records');
  const plan = raw.prepare(`EXPLAIN QUERY PLAN ${biggestRowidSql('?')}`).all(pos, '2026-02-28T17:00:00.000Z', 'nv-gia') as { detail: string }[];
  assert.ok(plan.some((p) => /COVERING INDEX idx_raw_orders_pos_closed_status_money/.test(p.detail)), JSON.stringify(plan));
  const none = await staffRecords(db, 'nv-moi', 'sale', [pos], null, '2026-12-01');
  assert.equal(none.biggest, null);
  assert.equal(none.total, null);
});

void test('ô Tháng gần nhất: CSKH, MKT hiện DT chốt, không xét mốc tỷ lệ chốt', async () => {
  const { lastMonthKind, closeRateWatched } = await import('../lib/reports/staff-records');
  const thang = { orders: 25 };
  assert.equal(lastMonthKind('cskh', thang), 'net');
  assert.equal(lastMonthKind('mkt', thang), 'net');
  assert.equal(closeRateWatched('cskh', thang), false, 'CSKH không bị tô đỏ, không vào Cần xem');
  assert.equal(closeRateWatched('mkt', thang), false);
  assert.equal(lastMonthKind('sale', thang), 'rate');
  assert.equal(closeRateWatched('sale', thang), true);
  assert.equal(lastMonthKind('sale', null), 'none');
});

void test('tháng đang chạy chưa có đơn lên: "chưa có đơn trong tháng", không báo vượt mốc (cả Sale)', async () => {
  const { lastMonthKind, closeRateWatched } = await import('../lib/reports/staff-records');
  assert.equal(lastMonthKind('sale', { orders: 0 }), 'empty');
  assert.equal(closeRateWatched('sale', { orders: 0 }), false);
  assert.equal(lastMonthKind(null, { orders: 0 }), 'empty');
  assert.equal(lastMonthKind('cskh', { orders: 0 }), 'net', 'CSKH vẫn hiện DT chốt (0 ₫), không có tỷ lệ');
});
