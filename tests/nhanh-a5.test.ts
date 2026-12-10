import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOMER_WALK_VN, customerWalkOpen } from '@/lib/pancake/sync';

// A5 (anh Vũ 09/12/2026): duyệt khách cũ chỉ chạy 22h30–05h30 giờ VN.
const vn = (hhmm: string) => new Date(`2026-12-09T${hhmm}:00+07:00`);

test('khung đêm 22h30–05h30', () => {
  assert.deepEqual(CUSTOMER_WALK_VN, { from: 1350, to: 330 });
  for (const t of ['22:30', '23:59', '00:00', '03:00', '05:29']) assert.equal(customerWalkOpen(vn(t)), true, t);
  for (const t of ['05:30', '08:00', '12:00', '17:00', '22:00', '22:29']) assert.equal(customerWalkOpen(vn(t)), false, t);
});

void test('mốc mở khung đêm chứa thời điểm (10/12/2026: mỗi POS một vòng mỗi đêm)', async () => {
  const { customerWalkNightStart } = await import('@/lib/pancake/sync');
  assert.equal(customerWalkNightStart(vn('23:00')), vn('22:30').getTime());
  assert.equal(customerWalkNightStart(vn('22:30')), vn('22:30').getTime());
  assert.equal(customerWalkNightStart(vn('03:00')), vn('22:30').getTime() - 86400000);
  assert.equal(customerWalkNightStart(vn('12:00')), vn('22:30').getTime() - 86400000);
});
