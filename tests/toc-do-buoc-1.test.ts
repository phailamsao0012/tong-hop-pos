// Tốc độ bước 1 (anh Vũ duyệt 08/12/2026 "ok plan tốc độ nâng pc"):
// - huy hiệu CSKH / thâm niên lưu sẵn 5 phút, có lượt đồng bộ mới thì tính lại, nhiều người cùng mở thì tính một lần;
// - danh sách khách sắp "gần nhất" đọc theo chỉ mục idx_customer_stats_recent, ra cùng danh sách như cách cũ.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { demoWorld, emptyDb } from './support/d1-sqlite';
import { loginAs } from './support/session';
import { POS } from '../lib/shared/report-model';
import { addDays } from '../lib/shared/report-time';
import { buildCustomerStatsMonth } from '../lib/reports/customer-stats';
import { versionedMemo } from '../lib/shared/heavy-query';

const NOW = Date.parse('2026-11-05T05:00:00Z');
const TODAY = '2026-11-05';
const DAYS = Array.from({ length: 10 }, (_, i) => addDays(TODAY, i - 9));
const ALL = POS.map((p) => p.id).join(',');

void test('lưu sẵn theo mốc dữ liệu: trúng trong 5 phút, đổi mốc hoặc quá 5 phút thì tính lại, lượt trùng tính một lần', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  try {
    const { db, raw } = emptyDb();
    const setVer = (v: string) => raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('data_changed_at',?,'x') ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(v);
    setVer('v1');
    const memo = versionedMemo<number>(5 * 60000);
    let runs = 0;
    const job = async () => { await new Promise((r) => setImmediate(r)); return ++runs; };
    const [a, b] = await Promise.all([memo(db, 'k', job), memo(db, 'k', job)]);
    assert.equal(runs, 1); assert.equal(a, 1); assert.equal(b, 1);
    assert.equal(await memo(db, 'k', job), 1, 'trong 5 phút, cùng mốc: dùng lại');
    assert.equal(await memo(db, 'khac', job), 2, 'khoá khác tính riêng');
    setVer('v2');
    assert.equal(await memo(db, 'k', job), 3, 'có lượt đồng bộ mới: tính lại');
    mock.timers.tick(5 * 60000 + 1);
    assert.equal(await memo(db, 'k', job), 4, 'quá 5 phút: tính lại');
    // DB khác không dùng chung kết quả.
    const other = emptyDb().db;
    assert.equal(await memo(other, 'k', job), 5);
  } finally { mock.timers.reset(); }
});

void test('danh sách khách "gần nhất": dùng chỉ mục, cùng thứ tự và cùng khách như cách sắp cũ', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const { db, raw } = await demoWorld(DAYS, NOW);
  try {
    for (const p of POS) for (const m of ['2026-10', '2026-11']) await buildCustomerStatsMonth(db, p.id, m);
    await loginAs(raw, 'owner');
    const plan = raw.prepare(`EXPLAIN QUERY PLAN SELECT id FROM customer_stats WHERE +pos_id IN (${POS.map(() => '?').join(',')}) ORDER BY COALESCE(last_success_at,last_order_at) DESC LIMIT 51`)
      .all(...POS.map((p) => p.id)).map((r) => String((r as { detail: string }).detail)).join(' | ');
    assert.match(plan, /idx_customer_stats_recent/);
    assert.doesNotMatch(plan, /TEMP B-TREE/);

    const customers = (await import('../app/api/reports/customers/route')).GET;
    const seen: string[] = [];
    const prepare = db.prepare.bind(db);
    db.prepare = ((sql: string) => { seen.push(sql); return prepare(sql); }) as typeof db.prepare;
    type Row = { posId: string; phone: string; lastSuccessAt: string | null; lastOrderAt: string | null };
    const pages: Row[] = [];
    for (let page = 1; ; page++) {
      const res = await customers(new Request(`http://local/api/reports/customers?posIds=${ALL}&group=all&page=${page}&size=50`));
      assert.equal(res.status, 200);
      const body = await res.json() as { customers: Row[]; hasMore: boolean };
      pages.push(...body.customers);
      if (!body.hasMore) break;
    }
    db.prepare = prepare;
    assert.ok(seen.some((s) => /WHERE \+/.test(s) && /ORDER BY COALESCE/.test(s)), 'đi đường chỉ mục');
    const old = raw.prepare("SELECT pos_id||'|'||phone AS id, COALESCE(last_success_at,last_order_at) AS r FROM customer_stats ORDER BY COALESCE(last_success_at,last_order_at) DESC").all() as { id: string; r: string | null }[];
    assert.ok(old.length > 50, 'đủ khách để thử nhiều trang');
    assert.equal(pages.length, old.length);
    assert.deepEqual(pages.map((r) => r.lastSuccessAt ?? r.lastOrderAt), old.map((r) => r.r), 'cùng thứ tự');
    assert.deepEqual(new Set(pages.map((r) => `${r.posId}|${r.phone}`)), new Set(old.map((r) => r.id)), 'cùng khách');
  } finally { mock.timers.reset(); }
});

void test('Tổng quan kỳ so sánh cắt giờ: sản phẩm ngày đủ đọc sổ theo người bán, chỉ ngày cuối đọc đơn gốc; số giống hệt đường cũ', async () => {
  const now = Date.parse('2026-11-20T05:00:00Z');
  const today = '2026-11-20';
  const days = Array.from({ length: 50 }, (_, i) => addDays(today, i - 49));
  mock.timers.enable({ apis: ['Date'], now });
  const { db, raw } = await demoWorld(days, now);
  try {
    const { markRevenueReady } = await import('./support/revenue-ready');
    const { SELLER_PRODUCT_READY_KEY, SELLER_PRODUCT_EPOCH } = await import('../lib/reports/stats');
    const { overviewReport } = await import('../lib/reports/overview-report');
    markRevenueReady(raw);
    const { sellerProductStatsReady } = await import('../lib/reports/stats');
    // Cờ "sổ sản phẩm theo người bán đủ" nhớ 60 giây: đọc lại ở mốc giờ sau rồi quay về đúng giờ cũ, để hai đường cùng mốc cắt giờ của kỳ so sánh.
    let shift = 0;
    const setReady = async (v: string) => {
      raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,'x') ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(SELLER_PRODUCT_READY_KEY, v);
      mock.timers.setTime(now + (shift += 100000));
      assert.equal(await sellerProductStatsReady(db), v === String(SELLER_PRODUCT_EPOCH));
      mock.timers.setTime(now);
    };
    const cases = [
      { team: 'all' as const }, { team: 'sale' as const }, { team: 'all' as const, posIds: [POS[0].id, POS[1].id] },
    ];
    for (const c of cases) {
      const opts = { posIds: c.posIds ?? [], start: '2026-11-01', end: today, groupBy: 'day' as const, compare: 'previous' as const, team: c.team };
      await setReady(String(SELLER_PRODUCT_EPOCH));
      const seen: string[] = [];
      const prepare = db.prepare.bind(db);
      db.prepare = ((sql: string) => { seen.push(sql); return prepare(sql); }) as typeof db.prepare;
      const fast = await overviewReport(opts);
      db.prepare = prepare;
      assert.ok(seen.some((s) => s.includes('UNION ALL SELECT pos_id, product_id, name') && s.includes('stats_daily_seller_product')), 'kỳ so sánh đọc sổ sản phẩm');
      await setReady('0');
      const old = await overviewReport(opts);
      assert.ok(fast.compare && old.compare);
      const key = (r: { posId: string; productId: string }) => `${r.posId}:${r.productId}`;
      const sort = <T extends { posId: string; productId: string }>(a: T[]) => [...a].sort((x, y) => key(x).localeCompare(key(y)));
      assert.ok(fast.compare.byProduct.length > 5, 'đủ sản phẩm để so');
      assert.deepEqual(sort(fast.compare.byProduct), sort(old.compare.byProduct), `sản phẩm kỳ so sánh khớp (${c.team})`);
      assert.deepEqual(fast.compare.total, old.compare.total);
      assert.deepEqual(fast.current, old.current);
    }
  } finally { mock.timers.reset(); }
});
