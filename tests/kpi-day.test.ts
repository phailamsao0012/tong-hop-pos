import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daysInMonthOf, kpiDay } from '../lib/kpi/kpi-day';

// Ví dụ anh Vũ 12/11/2026: tháng 30 ngày, 300 tr → 10 tr/ngày. Từ 07/12/2026 (anh Vũ, theo sếp) phải đạt tính cả hôm nay:
// ngày 2 phải có 2 ngày KPI = 20 tr; đạt 8 tr → thiếu −12, hôm nay cần 12 (cùng số "hôm nay cần" như trước).
void test('kpiDay: phải đạt tính cả hôm nay (07/12/2026)', () => {
  const a = kpiDay({ goal: 300e6, today: '2026-11-02', achieved: 8e6, achievedToday: 0 })!;
  assert.equal(a.daily, 10e6);
  assert.equal(a.mustByToday, 20e6);
  assert.equal(a.diff, -12e6);
  assert.equal(a.needToday, 12e6);
  const b = kpiDay({ goal: 300e6, today: '2026-11-02', achieved: 22e6, achievedToday: 0 })!;
  assert.equal(b.diff, 2e6);
  assert.equal(b.needToday, 0);
  const c = kpiDay({ goal: 300e6, today: '2026-11-02', achieved: 8e6 + 3e6, achievedToday: 3e6 })!;
  assert.equal(c.diff, -9e6, 'trong ngày có đơn chốt mới 3 tr thì từ −12 thành −9');
  // Ví dụ sếp 07/12: mùng 7 nhân 7.
  const d7 = kpiDay({ goal: 310e6, today: '2026-12-07', achieved: 0, achievedToday: 0 })!;
  assert.equal(d7.mustByToday, 70e6);
});

void test('kpiDay: ngày 1 phải đạt 1 ngày KPI; 200 tr / 30 ngày; tháng 31 ngày; chưa đặt KPI', () => {
  const d1 = kpiDay({ goal: 200e6, today: '2026-11-01', achieved: 0, achievedToday: 0 })!;
  assert.ok(Math.abs(d1.mustByToday - 200e6 / 30) < 1e-6);
  assert.ok(Math.abs(d1.diff + 200e6 / 30) < 1e-6);
  assert.ok(Math.abs(d1.daily - 200e6 / 30) < 1e-6);
  assert.equal(daysInMonthOf('2026-12'), 31);
  assert.equal(daysInMonthOf('2028-02'), 29);
  assert.equal(kpiDay({ goal: 0, today: '2026-11-05', achieved: 1, achievedToday: 1 }), null);
});
