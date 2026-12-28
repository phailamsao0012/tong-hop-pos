import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daoDue, daoState } from '@/lib/chat/dao-so';

// Số ảo.
const base = { company: { net: 126_000_000 }, sale: { base: 100, closed: 46, kpi: { todayNet: 60_000_000 }, prevNet: 50_000_000 },
  cskh: { base: 50, closed: 19, kpi: { todayNet: 58_000_000 }, prevNet: 50_000_000 }, mkt: { kpi: { todayNet: 32_000_000 }, cost: 10_000_000 } };

void test('đảo: số gọn, so cùng giờ, tỷ lệ chốt, ROAS', () => {
  const s = daoState(base);
  assert.equal(s.headlineValue, '126 tr ₫');
  assert.equal(s.compactValue, '126tr');
  assert.equal(s.deltaText, '↗ +18%');
  assert.equal(s.saleText, '46%');
  assert.equal(s.cskhText, '38%');
  assert.equal(s.mktText, '3,2×');
  assert.equal(s.isWarning, false);
  assert.equal(s.primaryProgress, 0.46);
});

void test('đảo: Sale dưới 40% đỏ, giảm so hôm qua, chưa có chi phí', () => {
  const s = daoState({ ...base, sale: { ...base.sale, closed: 39, kpi: { todayNet: 30_000_000 } }, mkt: { kpi: { todayNet: 1 }, cost: 0 } });
  assert.equal(s.isWarning, true);
  assert.equal(s.deltaText, '↘ -12%');
  assert.equal(s.mktText, '—');
});

void test('đảo: chỉ gửi 7h–23h giờ VN, mỗi 15 phút', () => {
  assert.equal(daoDue(Date.parse('2026-12-15T07:15:00+07:00')), true);
  assert.equal(daoDue(Date.parse('2026-12-15T07:10:00+07:00')), false);
  assert.equal(daoDue(Date.parse('2026-12-15T06:45:00+07:00')), false);
  assert.equal(daoDue(Date.parse('2026-12-15T23:45:00+07:00')), true);
});
