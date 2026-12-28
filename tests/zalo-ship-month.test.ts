// Ảnh Vận đơn: bảng "TỪ NGÀY 1 THEO HÃNG" (01/12/2026). Số ảo, không có số thật.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carrierLabel, shipMonthRows } from '../lib/zalo/boss-report';
import { vanDonCarriers } from '../lib/reports/van-don-carriers';
import { demoWorld } from './support/d1-sqlite';
import { POS } from '../lib/shared/report-model';

const row = (carrier: string, orders: number, delivered = 0, returned = 0, cancelled = 0) => ({ carrier, orders, delivered, returned, cancelled });

void test('carrierLabel: VTP / SPX đọc đầy đủ, hãng khác giữ nhãn', () => {
  assert.deepEqual(['VTP', 'SPX', 'J&T', 'GHN', 'GHTK', 'Khác'].map(carrierLabel), ['Viettel Post', 'Shopee Express', 'J&T', 'GHN', 'GHTK', 'Khác']);
});

void test('shipMonthRows: bỏ hãng không có đơn, giữ thứ tự và các số', () => {
  const out = shipMonthRows([row('VTP', 10, 6, 1, 1), row('SPX', 0), row('J&T', 4, 2, 0, 1), row('GHN', 1, 1)]);
  assert.deepEqual(out, [
    { name: 'Viettel Post', orders: 10, delivered: 6, returned: 1, cancelled: 1 },
    { name: 'J&T', orders: 4, delivered: 2, returned: 0, cancelled: 1 },
    { name: 'GHN', orders: 1, delivered: 1, returned: 0, cancelled: 0 },
  ]);
  assert.deepEqual(shipMonthRows([]), []);
});

void test('thế giới demo: từ ngày 1 có từ 3 hãng, tổng đơn chuyển đi khớp vanDonCarriers', async () => {
  const days = ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05'];
  await demoWorld(days, Date.parse('2026-10-06T03:00:00Z'));
  const r = await vanDonCarriers(POS.map((p) => p.id), days[0], days[days.length - 1]);
  const month = shipMonthRows(r.rows);
  assert.ok(month.length >= 3, `chỉ có ${month.length} hãng`);
  assert.equal(month.reduce((a, x) => a + x.orders, 0), r.total.orders);
  for (const m of month) assert.ok(m.delivered + m.returned + m.cancelled <= m.orders);
});
