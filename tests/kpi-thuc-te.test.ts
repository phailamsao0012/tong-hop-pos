import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kpiActual, kpiPace, paceDays } from '../lib/kpi/kpi-pace';

void test('KPI thực tế = KPI tháng × số ngày đã qua (tính cả hôm nay) ÷ số ngày của tháng', () => {
  // Ví dụ của sếp: 16/12, KPI tháng 280 tr → 280 × 16/31 ≈ 144,5 tr.
  const a = kpiActual(280e6, '2026-12', '2026-12-16', 31)!;
  assert.equal(Math.round(a / 1e5) / 10, 144.5);
  assert.equal(kpiActual(280e6, '2026-11', '2026-12-16', 30), 280e6, 'tháng đã qua = cả KPI');
  assert.equal(kpiActual(280e6, '2027-01', '2026-12-16', 31), 0, 'tháng sau = 0');
  assert.equal(kpiActual(0, '2026-12', '2026-12-16', 31), null, 'chưa đặt KPI');
  assert.equal(kpiActual(null, '2026-12', '2026-12-16', 31), null);
});

void test('So tiến độ giữ nguyên và bằng Đã đạt − KPI thực tế', () => {
  for (const [goal, net, today] of [[280e6, 120e6, '2026-12-16'], [90e6, 0, '2026-12-01'], [150e6, 170e6, '2026-12-31']] as const) {
    const dim = 31, pc = kpiPace({ goal, workingDays: 26, daysInMonth: dim, daysElapsed: paceDays('2026-12', today, dim), monthNet: net, todayNet: 0 })!;
    assert.ok(Math.abs(pc.paceDiff - (net - kpiActual(goal, '2026-12', today, dim)!)) < 1e-6, `${today}`);
  }
});
