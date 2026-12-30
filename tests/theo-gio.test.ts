import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cotGio, donLai, duGio, trucGio, type HaiNgay } from '@/app/tg/gio';
import { EMPTY_ORDER_FILTERS } from '../lib/pancake/order-segments';
import { mktAnalytics } from '../lib/reports/mkt-analytics';
import { overviewReport } from '../lib/reports/overview-report';
import { resetSegmentReadyMemo } from '../lib/reports/stats';
import { tongQuanTheoGio } from '../lib/reports/theo-gio';
import { demoWorld } from './support/d1-sqlite';

const g = { nay: [{ gio: 7, net: 3, don: 1 }, { gio: 10, net: 5, don: 2 }], truoc: [{ gio: 9, net: 4, don: 1 }, { gio: 22, net: 6, don: 1 }] };
const cong = (a: number[]) => a.reduce((x, y) => x + y, 0);

void test('hôm nay: trục từ giờ sớm nhất, số dừng ở giờ hiện tại', () => {
  assert.deepEqual(trucGio(g, true, 11), { dau: 7, den: 11, cuoi: 23 });
  assert.deepEqual(trucGio(g, false, 11), { dau: 7, den: 23, cuoi: 23 });
  assert.deepEqual(duGio(g.nay, 7, 11, (r) => r.net), [3, 0, 0, 5, 0]);
  assert.deepEqual(donLai([3, 0, 0, 5, 0]), [3, 3, 3, 8, 8]);
});
void test('đơn có giờ mới hơn đồng hồ máy vẫn được vẽ đủ', () => {
  assert.equal(trucGio(g, true, 9).den, 10);
});
void test('cột theo giờ cộng lại bằng đúng tổng ngày, giờ chưa tới được đánh dấu', () => {
  const c = cotGio(g, true, 11);
  assert.equal(c.length, 17);
  assert.equal(cong(c.map((r) => r.v)), 8);
  assert.equal(cong(c.map((r) => r.don)), 3);
  assert.equal(cong(c.map((r) => r.truoc)), 10);
  assert.equal(c.filter((r) => r.chua).length, 12);
});
void test('sáng sớm chưa có đơn: không vỡ, chưa tới giờ nào của trục', () => {
  const t = trucGio({ nay: [], truoc: g.truoc }, true, 6);
  assert.deepEqual(t, { dau: 8, den: 6, cuoi: 23 });
  assert.deepEqual(duGio([] as HaiNgay['nay'], t.dau, t.den, (r) => r.net), []);
  assert.ok(cotGio({ nay: [], truoc: [] } as HaiNgay, true, 6).every((r) => r.v === 0 && r.chua));
});

const D30 = '2026-09-30', D01 = '2026-10-01';
void test('tổng các giờ bằng đúng số lớn của báo cáo: Tổng thể, Sale, CSKH, Marketing', async () => {
  resetSegmentReadyMemo();
  const { raw, db } = await demoWorld([D30, D01], Date.parse('2026-10-02T03:00:00Z'));
  try {
    const posIds = (raw.prepare('SELECT DISTINCT pos_id AS p FROM raw_pos_orders').all() as { p: string }[]).map((r) => r.p);
    let don = 0;
    for (const team of ['all', 'sale', 'cskh'] as const) for (const phamVi of [posIds, posIds.slice(0, 1)]) {
      const gio = await tongQuanTheoGio(db, { posIds: phamVi, day: D01, employeeIds: [], team, unit: null, filters: EMPTY_ORDER_FILTERS });
      for (const [day, ds] of [[D01, gio.nay], [D30, gio.truoc]] as const) {
        const t = (await overviewReport({ posIds: phamVi, start: day, end: day, team })).current.total;
        assert.equal(cong(ds.map((r) => r.net)), t.closedNet, `doanh thu ${team} ${day}`);
        assert.equal(cong(ds.map((r) => r.don)), t.closedOrders, `đơn chốt ${team} ${day}`);
        assert.equal(cong(ds.map((r) => r.len)), t.orders, `đơn lên ${team} ${day}`);
        assert.equal(cong(ds.map((r) => r.sl)), t.closedQuantity, `sản phẩm ${team} ${day}`);
        assert.equal(cong(ds.map((r) => r.chia)), team === 'sale' ? t.assignedOrders : 0, `số được chia ${team} ${day}: chỉ trả cho Sale`);
        don += ds.length;
      }
    }
    assert.ok(don > 0, 'số ảo có đơn để so');
    for (const team of ['all', 'sale', 'cskh'] as const) {
      const a = await mktAnalytics({ posIds, start: D01, end: D01, db, team, gio: true }), truoc = await mktAnalytics({ posIds, start: D30, end: D30, db, team });
      assert.equal(cong(a.gio!.nay.map((r) => r.net)), a.timeline.reduce((n, r) => n + r.net, 0), `MKT doanh thu ${team}`);
      assert.equal(cong(a.gio!.nay.map((r) => r.so)), a.current.phones, `MKT số về ${team}`);
      assert.equal(cong(a.gio!.nay.map((r) => r.don)), team === 'cskh' ? a.current.cskhOrders : a.current.newOrders, `MKT đơn ${team}`);
      assert.equal(cong(a.gio!.truoc.map((r) => r.net)), truoc.timeline.reduce((n, r) => n + r.net, 0), `MKT ngày trước ${team}`);
      assert.equal(truoc.gio, undefined, 'không xin thì không kèm');
    }
  } finally { raw.close(); }
});
