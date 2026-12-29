// Trang riêng một hãng vận chuyển của app: GET /api/app/van-don-s3?carrier=. Số phải bằng dòng của hãng đó ở màn chính. Dữ liệu ảo.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { GET } from '../app/api/app/van-don-s3/route';
import { xoaVanDonS3San } from '../lib/reports/app-s2-s3';
import { clearSentPartnerCache } from '../lib/reports/van-don-sent';
import { POS } from '../lib/shared/report-model';
import { addDays } from '../lib/shared/report-time';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';

type So = { orders: number; shipping: number; delivered: number; returned: number; cancelled: number; net: number };
type Hang = { carrier: string; period: { start: string; end: string }; summary: So & { carrier: string }; byDay: (So & { day: string })[]; byPos: (So & { posId: string })[]; otherPartners: { name: string; orders: number }[] };
type Chinh = { periodCarriers: { rows: (So & { carrier: string })[]; total: So }; otherPartners: { name: string; orders: number }[] };
const O = ['orders', 'shipping', 'delivered', 'returned', 'cancelled', 'net'] as const;
const HANG = ['VTP', 'SPX', 'J&T', 'GHN', 'GHTK', 'Khác'];
const TEN = ['Viettel Post', 'SPX Express', 'J&T Express', 'GHN', 'Giao Hàng Tiết Kiệm', 'Hãng Ảo'];

void test('van-don-s3?carrier=: tổng, theo ngày, theo POS của mỗi hãng bằng dòng hãng đó ở màn chính; giữ đúng POS được xem', async () => {
  const now = Date.parse('2026-10-12T09:00:00Z');
  mock.timers.enable({ apis: ['Date'], now });
  const { raw, db } = await demoWorld(Array.from({ length: 16 }, (_, i) => addDays('2026-09-27', i)), now);
  try {
    raw.exec('BEGIN');
    (raw.prepare('SELECT id FROM raw_pos_orders ORDER BY id').all() as { id: string }[]).forEach(({ id }, i) => {
      raw.prepare('INSERT INTO raw_pos_order_json (id,raw_json) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET raw_json=excluded.raw_json').run(id, JSON.stringify({ partner_name: TEN[i % TEN.length] }));
      if (i % 2 === 0) raw.prepare('UPDATE raw_pos_orders SET first_sent_at=COALESCE(first_sent_at,created_at),status_code=? WHERE id=?').run([2, 3, 4, 5, 6][(i / 2) % 5], id);
    });
    raw.exec('COMMIT');
    clearSentPartnerCache(); xoaVanDonS3San(db);
    await loginAs(raw, 'owner');
    const get = async <T>(q: Record<string, string>) => {
      const res = await GET(new Request(`http://local/api/app/van-don-s3?${new URLSearchParams(q)}`));
      return { status: res.status, body: await res.json() as T };
    };
    const [p1, p2] = POS.map((p) => p.id as string);
    // Kỳ trong tháng này, một ngày, kỳ lấn tháng trước (đường tính khác), và lọc một POS.
    for (const ky of [{ start: '2026-10-01', end: '2026-10-12', posIds: '' }, { start: '2026-10-05', end: '2026-10-05', posIds: '' }, { start: '2026-09-28', end: '2026-10-03', posIds: '' }, { start: '2026-10-01', end: '2026-10-12', posIds: p1 }]) {
      const chinh = (await get<Chinh>(ky)).body;
      let don = 0;
      for (const carrier of HANG) {
        const nhan = `${carrier} ${JSON.stringify(ky)}`, { status, body: h } = await get<Hang>({ ...ky, carrier });
        assert.equal(status, 200, nhan);
        assert.deepEqual([h.carrier, h.period], [carrier, { start: ky.start, end: ky.end }], nhan);
        const dong = chinh.periodCarriers.rows.find((r) => r.carrier === carrier);
        for (const o of O) {
          assert.equal(h.summary[o], dong?.[o] ?? 0, `${nhan}: ${o} bằng màn chính`);
          assert.equal(h.byDay.reduce((t, r) => t + r[o], 0), h.summary[o], `${nhan}: cộng theo ngày ${o}`);
          assert.equal(h.byPos.reduce((t, r) => t + r[o], 0), h.summary[o], `${nhan}: cộng theo POS ${o}`);
        }
        assert.ok(h.byDay.every((r) => r.day >= ky.start && r.day <= ky.end), nhan);
        if (ky.posIds) assert.ok(h.byPos.every((r) => r.posId === ky.posIds), nhan);
        assert.deepEqual(h.otherPartners, carrier === 'Khác' ? chinh.otherPartners : [], nhan);
        don += h.summary.orders;
      }
      assert.ok(don > 0 && don === chinh.periodCarriers.total.orders, 'sáu hãng cộng lại đủ mọi đơn chuyển đi');
    }
    // Hãng lạ: trả gói của màn chính (không có summary), app coi là chưa có trang riêng.
    assert.equal('summary' in (await get<object>({ start: '2026-10-01', end: '2026-10-12', carrier: 'La' })).body, false);
    // Người chỉ được một POS: không chọn POS thì chỉ ra POS đó, chọn POS khác thì bị chặn.
    await loginAs(raw, 'director', { views: ['van-don'], posIds: [p1] });
    const rieng = await get<Hang>({ start: '2026-10-01', end: '2026-10-12', carrier: 'VTP' });
    assert.equal(rieng.status, 200);
    assert.deepEqual(rieng.body.byPos.map((r) => r.posId), [p1]);
    assert.equal((await get({ start: '2026-10-01', end: '2026-10-12', carrier: 'VTP', posIds: p2 })).status, 403);
  } finally {
    logout(); raw.close(); mock.timers.reset();
  }
});
