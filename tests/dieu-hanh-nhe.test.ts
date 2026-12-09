// Điều hành mở nhanh đợt 2 (07/12/2026): ba lời gọi bản nhẹ cho Điều hành và vỏ web, số không đổi.
// - /api/reports/customers?only=groups: chỉ đếm nhóm / phân khúc (không câu danh sách, không COUNT).
// - /api/reports/overview?customers=0: chuỗi theo ngày như cũ, không đếm số khách (để trống).
// - /api/sync/pos?lite=1: giờ đồng bộ / lỗi / trạng thái như bản đủ, không đếm lại đơn.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { POS } from '../lib/shared/report-model';
import { addDays } from '../lib/shared/report-time';
import { buildCustomerStatsMonth } from '../lib/reports/customer-stats';

const NOW = Date.parse('2026-11-05T05:00:00Z');
const TODAY = '2026-11-05';
const DAYS = Array.from({ length: 10 }, (_, i) => addDays(TODAY, i - 9));
const ALL = POS.map((p) => p.id).join(',');

function recordSql(db: D1Database) {
  const seen: string[] = [];
  const prepare = db.prepare.bind(db);
  db.prepare = ((sql: string) => { seen.push(sql); return prepare(sql); }) as typeof db.prepare;
  return { seen, restore: () => { db.prepare = prepare; } };
}
const get = async (handler: (r: Request) => Promise<Response>, path: string) => {
  const res = await handler(new Request(`http://local${path}`));
  assert.equal(res.status, 200, path);
  return await res.json() as Record<string, unknown>;
};

void test('bản nhẹ cho Điều hành ra đúng số bản đủ', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const { db, raw } = await demoWorld(DAYS, NOW);
  try {
    for (const p of POS) for (const m of ['2026-10', '2026-11']) await buildCustomerStatsMonth(db, p.id, m);
    await loginAs(raw, 'owner');
    const customers = (await import('../app/api/reports/customers/route')).GET;
    const overview = (await import('../app/api/reports/overview/route')).GET;
    const sync = (await import('../app/api/sync/pos/route')).GET;

    // Khách hàng: bản đủ trước, quá 10 phút nhớ rồi bản chỉ nhóm tự đếm lại.
    const full = await get(customers, `/api/reports/customers?posIds=${ALL}&group=all&page=1&sort=spend`);
    mock.timers.tick(11 * 60000);
    let rec = recordSql(db);
    const only = await get(customers, `/api/reports/customers?posIds=${ALL}&group=all&only=groups`);
    rec.restore();
    assert.ok((full.groups as { total: number }).total > 0);
    assert.deepEqual(only, { groups: full.groups, groupNets: full.groupNets, segments: full.segments });
    assert.equal(rec.seen.filter((s) => s.includes('customer_stats')).length, 1, 'một câu đếm nhóm');
    assert.ok(!rec.seen.some((s) => /ORDER BY|products_json/.test(s)));

    // Xu hướng 30 ngày: chuỗi như cũ, số khách để trống, không đếm SĐT.
    const q = `posIds=${ALL}&start=${addDays(TODAY, -29)}&end=${TODAY}&groupBy=day&compare=none`;
    const a = await get(overview, `/api/reports/overview?${q}`);
    rec = recordSql(db);
    const b = await get(overview, `/api/reports/overview?${q}&customers=0`);
    rec.restore();
    type Cur = { series: unknown[]; total: { customers: number | null; closedNet: number } };
    const ca = a.current as Cur, cb = b.current as Cur;
    assert.ok(ca.series.length > 0);
    assert.deepEqual(cb.series, ca.series);
    assert.equal(cb.total.closedNet, ca.total.closedNet);
    assert.ok(ca.total.customers! > 0);
    assert.equal(cb.total.customers, null);
    assert.ok(!rec.seen.some((s) => s.includes('COUNT(DISTINCT phone)')));

    // Đồng bộ: bản nhẹ giữ đúng các trường giờ / lỗi / trạng thái, không đụng bảng đơn.
    const fullSync = await (await sync(new Request('http://local/api/sync/pos'))).json() as Record<string, unknown>[];
    rec = recordSql(db);
    const lite = await (await sync(new Request('http://local/api/sync/pos?lite=1'))).json() as Record<string, unknown>[];
    rec.restore();
    assert.equal(lite.length, POS.length);
    const pick = (r: Record<string, unknown>) => ({ posId: r.posId, fetchedAt: r.fetchedAt, lastSyncAt: r.lastSyncAt, lastError: r.lastError, status: r.status, backfillCursor: r.backfillCursor });
    assert.deepEqual(lite.map(pick), fullSync.map(pick));
    assert.deepEqual(lite, lite.map(pick));
    assert.ok(!rec.seen.some((s) => /raw_pos_orders|sync_runs/.test(s)));
  } finally { logout(); raw.close(); mock.timers.reset(); }
});
