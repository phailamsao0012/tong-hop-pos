import test from 'node:test';
import assert from 'node:assert/strict';
import { kpiPace, paceDays, parseRate, signedShort } from '../lib/kpi/kpi-pace';

// Số ảo theo ví dụ của anh: 300tr / 30 ngày = 10tr một ngày.
void test('daily target and differences', () => {
  const p = kpiPace({ goal: 300e6, workingDays: null, daysInMonth: 30, daysElapsed: 5, monthNet: 47e6, todayNet: 8e6 })!;
  assert.equal(p.daily, 10e6);
  assert.equal(p.todayDiff, -2e6);
  assert.equal(p.paceTarget, 50e6);
  assert.equal(p.paceDiff, -3e6);
  // 12/11/2026: số ngày làm (workingDays) không còn dùng, luôn chia đúng số ngày của tháng (anh Vũ: "Chủ nhật hay lễ cũng làm").
  const w = kpiPace({ goal: 310e6, workingDays: 26, daysInMonth: 31, daysElapsed: 31, monthNet: 313e6, todayNet: 13e6 })!;
  assert.equal(w.daily, 10e6);
  assert.equal(w.paceTarget, 310e6);
  assert.equal(w.todayDiff, 3e6);
  assert.equal(kpiPace({ goal: 0, workingDays: null, daysInMonth: 30, daysElapsed: 1, monthNet: 0, todayNet: 0 }), null);
});

void test('signed short label', () => {
  const s = (n: number) => `${n / 1e6}tr`;
  assert.equal(signedShort(3e6, s), '+3tr');
  assert.equal(signedShort(-2e6, s), '−2tr');
  assert.equal(signedShort(0.2, s), '0');
});

void test('millions label for small differences', () => {
  assert.equal(signedShort(527692), '+0,5 tr');
  assert.equal(signedShort(-8.7e6), '−8,7 tr');
  assert.equal(signedShort(3e6), '+3 tr');
});

void test('parseRate: ô nhập KPI tỉ lệ chốt', () => {
  assert.equal(parseRate('35'), 35);
  assert.equal(parseRate('35,5%'), 35.5);
  assert.equal(parseRate(' 12.34 '), 12.3);
  assert.equal(parseRate('150'), 100);
  assert.equal(parseRate(''), null);
  assert.equal(parseRate('0'), null);
  assert.equal(parseRate('abc'), null);
});

void test('paceDays: tháng này tính cả hôm nay (anh Vũ 07/12/2026, "mùng 7 nhân 7"); tháng qua cả tháng; tháng sau 0', () => {
  assert.equal(paceDays('2026-12', '2026-12-07', 31), 7);
  assert.equal(paceDays('2026-12', '2026-12-01', 31), 1);
  assert.equal(paceDays('2026-11', '2026-12-07', 30), 30);
  assert.equal(paceDays('2027-01', '2026-12-07', 31), 0);
  const p = kpiPace({ goal: 310e6, workingDays: null, daysInMonth: 31, daysElapsed: paceDays('2026-12', '2026-12-07', 31), monthNet: 60e6, todayNet: 0 })!;
  assert.equal(p.paceTarget, 70e6);
  assert.equal(p.paceDiff, -10e6);
});
