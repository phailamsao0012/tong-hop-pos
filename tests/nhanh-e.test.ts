// Đợt E nhanh như Pancake (09/12/2026): route có câu nặng và việc nền đi luồng nặng, lô dựng số liệu ngày cắt nhỏ, chỉ mục cho
// câu đếm huy hiệu CSKH.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { env } from 'cloudflare:workers';
import { BACKGROUND_TIMEOUT_MS, backgroundQuery, heavyQuery, heavyTimeoutMs, isHeavyQuery } from '../lib/shared/heavy-query';
import { HEAVY_ROUTES, heavyRoute, isHeavyRoute } from '../lib/shared/heavy-route';
import { STATS_RANGE_DAYS, dayRanges, rebuildStats, type DirtyBuckets } from '../lib/reports/stats';
import { cskhBadge } from '../lib/reports/cskh-badge';
import { openD1 } from '../pc/d1';
import { demoWorld, emptyDb } from './support/d1-sqlite';

const dir = mkdtempSync(join(tmpdir(), 'nhanh-e-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
function fresh() {
  const file = join(dir, `t${Math.random().toString(36).slice(2)}.sqlite`);
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT); INSERT INTO t (v) VALUES ('a')");
  db.close();
  return file;
}
const SLOW = 'WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c WHERE x<30000000) SELECT count(*) AS n FROM c';

void test('việc nền: câu đọc là câu nặng với giới hạn riêng; heavyQuery bên trong theo giới hạn báo cáo', () => {
  assert.equal(heavyTimeoutMs(), undefined);
  assert.equal(BACKGROUND_TIMEOUT_MS, 300_000);
  assert.deepEqual(backgroundQuery(() => [isHeavyQuery(), heavyTimeoutMs()]), [true, 300_000]);
  assert.deepEqual(backgroundQuery(() => heavyQuery(() => [isHeavyQuery(), heavyTimeoutMs()])), [true, undefined]);
  assert.deepEqual(heavyQuery(() => [isHeavyQuery(), heavyTimeoutMs()]), [true, undefined]);
});

void test('PC: việc nền chạy trên luồng nặng và bị cắt theo giới hạn của việc nền', { timeout: 60000 }, async () => {
  const db = await openD1(fresh(), { readers: 4, heavyTimeoutMs: 600000, readerCloseMs: 300 });
  try {
    const t0 = Date.now();
    await assert.rejects(backgroundQuery(() => db.prepare(SLOW).first(), 700), /quá 1 giây, đã dừng chờ/);
    assert.ok(Date.now() - t0 < 2500, 'giới hạn việc nền thắng giới hạn mặc định');
    assert.deepEqual(await backgroundQuery(() => db.prepare('SELECT v FROM t').first()), { v: 'a' });
    assert.equal(db.stats().heavy, 2);
    assert.deepEqual(await db.prepare('SELECT v FROM t').first(), { v: 'a' });
    assert.equal(db.stats().heavy, 2, 'câu thường không đi luồng nặng');
  } finally { await db.close(); }
});

void test('route nặng: danh sách theo log PC, chỉ GET, mỗi đường dẫn có route thật', () => {
  for (const p of ['/api/reports/overview', '/api/reports/care', '/api/reports/care/ladder', '/api/reports/calls', '/api/reports/cskh-badge',
    '/api/reports/pancake-ref', '/api/targets/pos-share', '/api/staff-tenure', '/api/marketing/analytics']) {
    assert.ok(HEAVY_ROUTES.has(p), p);
    assert.equal(isHeavyRoute('GET', p), true);
    assert.equal(isHeavyRoute('POST', p), false);
  }
  for (const p of HEAVY_ROUTES) assert.ok(existsSync(join('app', p, 'route.ts')), p);
  assert.equal(isHeavyRoute('GET', '/api/reports/staff-compare'), false);
});

void test('route nặng: cùng khoá tính một lần trên luồng nặng, mỗi người nhận bản riêng; quá giờ trả 503', async () => {
  let runs = 0;
  const run = async () => { const n = ++runs; const heavy = isHeavyQuery(); await new Promise((r) => setTimeout(r, 30)); return Response.json({ heavy, runs: n }); };
  const [a, b, c] = await Promise.all([heavyRoute('u1|/api/x?a=1', run), heavyRoute('u1|/api/x?a=1', run), heavyRoute('u2|/api/x?a=1', run)]);
  assert.equal(runs, 2);
  assert.deepEqual(await a.json(), { heavy: true, runs: 1 });
  assert.deepEqual(await b.json(), { heavy: true, runs: 1 });
  assert.deepEqual(await c.json(), { heavy: true, runs: 2 });
  const late = await heavyRoute('u1|/api/cham', () => new Promise<Response>((r) => setTimeout(() => r(Response.json({})), 300)), 50);
  assert.equal(late.status, 503);
  assert.match((await late.json() as { error: string }).error, /tính lâu/);
  await assert.rejects(heavyRoute('u1|/api/loi', async () => { throw new Error('hỏng'); }), /hỏng/);
});

void test('dựng số liệu ngày: dải ngày liền nhau cắt thành lô tối đa 3 ngày', () => {
  assert.equal(STATS_RANGE_DAYS, 3);
  const days = new Set(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-09']);
  assert.deepEqual(dayRanges(days), [
    { start: '2026-11-01', end: '2026-11-03' }, { start: '2026-11-04', end: '2026-11-06' },
    { start: '2026-11-07', end: '2026-11-07' }, { start: '2026-11-09', end: '2026-11-09' },
  ]);
  assert.deepEqual(dayRanges(days, Infinity), [{ start: '2026-11-01', end: '2026-11-07' }, { start: '2026-11-09', end: '2026-11-09' }]);
  assert.deepEqual(dayRanges(new Set()), []);
});

void test('dựng số liệu ngày: cắt lô 3 ngày ra đúng các bảng như một lô cả dải', { timeout: 120000 }, async () => {
  const days = ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17', '2026-10-18'];
  const { raw, db } = await demoWorld(days, Date.parse('2026-10-19T03:00:00Z'));
  const tables = ['stats_daily', 'stats_daily_product', 'stats_daily_seller_product', 'stats_daily_mkt', 'stats_daily_segment'];
  const snap = () => Object.fromEntries(tables.map((t) => [t, (raw.prepare(`SELECT * FROM ${t} ORDER BY id`).all() as Record<string, unknown>[])
    .map(({ updated_at: _u, ...r }) => r)]));
  const dirty: DirtyBuckets = new Map();
  for (const r of raw.prepare(`SELECT DISTINCT pos_id FROM raw_pos_orders`).all() as { pos_id: string }[]) dirty.set(r.pos_id, new Set(days));
  const rebuild = async (maxDays: number) => {
    for (const t of tables) raw.exec(`DELETE FROM ${t}`);
    let batches = 0;
    const orig = db.batch.bind(db);
    (db as { batch: unknown }).batch = (list: D1PreparedStatement[]) => { batches++; return orig(list); };
    try { await rebuildStats(db, dirty, maxDays); } finally { (db as { batch: unknown }).batch = orig; }
    return { snap: snap(), batches };
  };
  const whole = await rebuild(Infinity);
  const split = await rebuild(3);
  assert.ok(whole.snap.stats_daily.length > 0 && whole.snap.stats_daily_mkt.length > 0 && whole.snap.stats_daily_segment.length > 0);
  assert.deepEqual(split.snap, whole.snap);
  assert.ok(split.batches > whole.batches, `cắt lô: ${split.batches} lô so với ${whole.batches}`);
});

void test('huy hiệu CSKH: câu đếm khách quá 20 ngày đọc chỉ mục idx_pos_customers_care, số không đổi', async () => {
  const { raw, db } = emptyDb();
  const old = new Date(Date.now() - 40 * 86400000).toISOString().slice(0, 19);
  const recent = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 19);
  const ins = raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,assigned_user_id,last_note_at,fetched_at) VALUES (?,?,?,?,?,?,?)');
  ins.run('c1', 'p1', 'k1', 'A', 'u1', old, old);
  ins.run('c2', 'p1', 'k2', 'B', 'u1', recent, old);
  ins.run('c3', 'p1', 'k3', 'C', 'u1', null, old);
  ins.run('c4', 'p1', 'k4', 'D', null, null, old);
  const sqls: string[] = [];
  const prepare = db.prepare.bind(db);
  (db as { prepare: unknown }).prepare = (s: string) => { sqls.push(s); return prepare(s); };
  Object.assign(env as object, { DB: db });
  const r = await cskhBadge([]);
  const count = sqls.find((s) => s.includes('COUNT(*) AS n FROM pos_customers'))!;
  assert.match(count, /INDEXED BY idx_pos_customers_care/);
  const plan = raw.prepare(`EXPLAIN QUERY PLAN ${count}`).all(...Array(count.split('?').length - 1).fill(old)) as { detail: string }[];
  assert.ok(plan.some((p) => /COVERING INDEX idx_pos_customers_care/.test(p.detail)), JSON.stringify(plan));
  const plain = raw.prepare(count.replace(' INDEXED BY idx_pos_customers_care', '')).get(...Array(count.split('?').length - 1).fill(new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 19))) as { n: number };
  assert.equal(r.over20, Number(plain.n));
});
