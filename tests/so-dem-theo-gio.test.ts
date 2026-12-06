// Sổ đêm theo giờ (06/12/2026, lib/reports/so-theo-gio.ts): Xu hướng (Sale / CSKH / MKT), So cùng kỳ theo giờ và Giờ vàng của Phân tích Sale
// đọc stats_hourly cho ngày trọn tới hôm qua phải ra GIỐNG HỆT đường cũ (cùng dòng, thứ tự, con số) trên bộ số ảo, kể cả sau khi đơn cũ
// đổi trạng thái (chốt muộn, hủy, hoàn, xoá), và đọc đơn gốc khi chưa có cờ sổ hoặc dùng bộ lọc sổ không có.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DatabaseSync } from 'node:sqlite';
import { demoWorld } from './support/d1-sqlite';
import { POS } from '../lib/shared/report-model';
import { addDays, compareWindow, todayVn } from '../lib/shared/report-time';
import { markDirty, rebuildStats, type DirtyBuckets } from '../lib/reports/stats';
import { HOURLY_EPOCH, HOURLY_THROUGH_KEY, buildHourlyMonth, hourlyMonths, hourlyNightly, resetHourlyMemo, splitHourly } from '../lib/reports/so-theo-gio';
import { emptyDb } from './support/d1-sqlite';
import { trendCards, trendQuery, type TrendOptions } from '../lib/reports/trend-period';
import { MKT_STAFF, teamFilter } from '../lib/teams/team';
import { marketingTeamFilter } from '../lib/teams/marketing-teams';
import { trendHourlyQuery } from '../lib/reports/so-theo-gio';
import { vnDayStartUtc } from '../lib/shared/report-time';
import { staffCompareBody } from '../lib/reports/staff-compare-report';
import type { HrUnit, Team } from '../lib/teams/team';

const NOW = Date.now();
const TODAY = todayVn(NOW);
const DAYS = [-9, -8, -3, -2, -1, 0].map((d) => addDays(TODAY, d));
const ALL = POS.map((p) => p.id);
const POS_SETS = [ALL, ALL.slice(0, 2), [ALL[3]]];

type World = Awaited<ReturnType<typeof demoWorld>>;
let world: World | null = null;
/** Thế giới ảo + việc đêm chạy trọn (điền tháng cũ, cờ tới hôm qua). */
const setup = async () => {
  if (world) return world;
  world = await demoWorld(DAYS, NOW);
  await hourlyNightly(world.db, { pending: null, listDay: null }, () => true, async () => {}, NOW);
  return world;
};
const YESTERDAY = addDays(TODAY, -1);

/** Bật cờ sổ tới ngày `day` (mặc định hôm qua) hoặc tắt hẳn. */
const setReady = (raw: DatabaseSync, on: boolean, day = YESTERDAY) => {
  if (on) raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
    .run(HOURLY_THROUGH_KEY, `${HOURLY_EPOCH}|${day}`, '2026-01-01T00:00:00Z');
  else raw.prepare('DELETE FROM app_settings WHERE key=?').run(HOURLY_THROUGH_KEY);
  resetHourlyMemo();
};
/** Ghi lại câu SQL đã chạy để biết có đọc sổ hay không. */
function recordSql(db: D1Database) {
  const seen: string[] = [];
  const prepare = db.prepare.bind(db);
  db.prepare = ((sql: string) => { seen.push(sql); return prepare(sql); }) as typeof db.prepare;
  return { seen, restore: () => { db.prepare = prepare; } };
}
/** Chạy `fn` theo đường cũ (không cờ) và đường sổ (có cờ); hai kết quả phải giống hệt. Trả số lần đường sổ đọc stats_hourly. */
async function same<T>(w: World, label: string, fn: () => Promise<T>, through = YESTERDAY) {
  setReady(w.raw, false);
  const rec0 = recordSql(w.db);
  const before = await fn();
  rec0.restore();
  assert.equal(rec0.seen.filter((s) => s.includes('stats_hourly')).length, 0, `${label}: chưa có cờ thì không đọc sổ`);
  setReady(w.raw, true, through);
  const rec = recordSql(w.db);
  const after = await fn();
  rec.restore();
  assert.deepEqual(after, before, label);
  return { before, hits: rec.seen.filter((s) => /FROM stats_hourly/.test(s)).length };
}

// Trend: mỗi lần xoá hồ sơ giờ đã lưu để cả hai đường cùng tự tính hồ sơ (hồ sơ 28 ngày đọc sổ hết).
const trend = (w: World, opts: TrendOptions) => async () => {
  w.raw.prepare("DELETE FROM app_settings WHERE key LIKE 'trend_profile:%'").run();
  return trendCards(w.db, opts, ['sale', 'cskh', 'mkt', 'vandon'], NOW);
};
const compare = (w: World, day: string, other: string, extra: Record<string, string> = {}, team: Team = 'sale', unit: HrUnit | null = null, posIds = ALL) => async () => {
  const p = new URLSearchParams({ start: day, end: day, mode: 'custom', cstart: other, cend: other, ...extra });
  return JSON.parse(await staffCompareBody(p, day, day, 'custom', { start: other, end: other }, posIds, w.db, team, unit)) as unknown;
};
const sale = (posIds: string[], start: string, end: string) => async () => {
  const { saleAnalytics } = await import('../lib/reports/sale-analytics');
  return saleAnalytics({ posIds, start, end });
};

const PERIODS = [
  [TODAY, TODAY], [addDays(TODAY, -1), addDays(TODAY, -1)], [addDays(TODAY, -6), TODAY], [`${TODAY.slice(0, 7)}-01`, TODAY],
  [addDays(TODAY, -9), addDays(TODAY, -2)], [addDays(TODAY, -40), addDays(TODAY, -1)], [addDays(TODAY, -3), addDays(TODAY, 3)],
] as const;

/** Mọi báo cáo đã chuyển × kỳ × bộ POS × team: đường sổ ra đúng đường cũ. Trả tổng số lần đọc sổ (phải > 0). */
async function allSame(w: World, tag: string) {
  let hits = 0;
  const offices = w.raw.prepare('SELECT id FROM hr_offices ORDER BY id').all().map((r) => String(r.id));
  const mktDept = w.raw.prepare("SELECT department_id AS id FROM hr_pos_team WHERE team='mkt' AND department_id IS NOT NULL LIMIT 1").get() as { id: string } | undefined;
  const unit: HrUnit = { id: 'sale-hn-1', name: 'Team', dept: 'sale' };
  for (const [start, end] of PERIODS) for (const posIds of POS_SETS) {
    for (const team of ['all', 'sale', 'cskh'] as const) {
      hits += (await same(w, `${tag} trend ${start}..${end} ${posIds.length} ${team}`, trend(w, { start, end, posIds, team, unit: null }))).hits;
    }
    if (posIds === ALL) {
      hits += (await same(w, `${tag} trend unit ${start}`, trend(w, { start, end, posIds, team: 'sale', unit }))).hits;
      hits += (await same(w, `${tag} trend branch ${start}`, trend(w, { start, end, posIds, team: 'all', unit: null, branch: offices[0] }))).hits;
      if (mktDept) hits += (await same(w, `${tag} trend mktTeam ${start}`, trend(w, { start, end, posIds, team: 'all', unit: null, mktTeam: `hr:${mktDept.id}` }))).hits;
      hits += (await same(w, `${tag} trend mkt chưa team ${start}`, trend(w, { start, end, posIds, team: 'all', unit: null, mktTeam: '__unassigned' }))).hits;
    }
    hits += (await same(w, `${tag} giờ vàng ${start}..${end} ${posIds.length}`, sale(posIds, start, end))).hits;
  }
  // So theo giờ: ngày đã qua so ngày đã qua (đọc sổ cả hai), hôm nay so hôm qua cắt giờ (đọc gốc), ngày đã qua so hôm nay.
  const pairs = [[-1, -2], [-2, -9], [-8, -3], [0, -1], [-1, 0], [-20, -1]].map(([a, b]) => [addDays(TODAY, a), addDays(TODAY, b)]);
  for (const [day, other] of pairs) for (const posIds of POS_SETS) for (const team of ['all', 'sale', 'cskh'] as const) {
    hits += (await same(w, `${tag} so giờ ${day}/${other} ${posIds.length} ${team}`, compare(w, day, other, {}, team, null, posIds))).hits;
  }
  const staff = w.raw.prepare("SELECT seller_id AS s FROM raw_pos_orders WHERE seller_id IS NOT NULL GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 3").all().map((r) => String(r.s));
  hits += (await same(w, `${tag} so giờ staffIds`, compare(w, addDays(TODAY, -1), addDays(TODAY, -2), { staffIds: staff.join(',') }))).hits;
  hits += (await same(w, `${tag} so giờ unit`, compare(w, addDays(TODAY, -1), addDays(TODAY, -2), {}, 'sale', unit))).hits;
  return hits;
}

void test('splitHourly: ngày trọn tới hôm qua đọc sổ, ngày cắt giờ và hôm nay đọc gốc', () => {
  const now = Date.parse('2026-12-06T05:00:00Z'); // 12:00 VN ngày 06/12
  assert.deepEqual(splitHourly('2026-12-01', '2026-12-05T17:00:00', '2026-12-31', now), { lastDay: '2026-12-05', restUtc: '2026-12-05T17:00:00' });
  assert.deepEqual(splitHourly('2026-12-01', '2026-12-06T05:00:00', '2026-12-31', now), { lastDay: '2026-12-05', restUtc: '2026-12-05T17:00:00' });
  assert.deepEqual(splitHourly('2026-12-01', '2026-12-31T17:00:00', '2026-12-31', now), { lastDay: '2026-12-05', restUtc: '2026-12-05T17:00:00' });
  // Kỳ trước cắt giữa ngày 03/11: đọc sổ tới 02/11, phần còn lại gốc.
  assert.deepEqual(splitHourly('2026-11-01', '2026-11-03T05:00:00', '2026-12-31', now), { lastDay: '2026-11-02', restUtc: '2026-11-02T17:00:00' });
  // Một ngày bị cắt: không đọc sổ.
  assert.equal(splitHourly('2026-11-03', '2026-11-03T05:00:00', '2026-12-31', now).lastDay < '2026-11-03', true);
  assert.equal(splitHourly('2026-12-06', '2026-12-06T05:00:00', '2026-12-31', now).restUtc, '2026-12-05T17:00:00');
});

void test('Sổ theo giờ: Xu hướng, So theo giờ, Giờ vàng ra giống hệt đường cũ; sau khi đơn cũ đổi trạng thái vẫn đúng', { timeout: 900000 }, async () => {
  const w = await setup();
  const hits = await allSame(w, 'gốc');
  assert.ok(hits > 50, `đường sổ phải đọc stats_hourly (${hits})`);

  // Đơn cũ đổi trạng thái như đồng bộ (đánh dấu ngày tạo, ngày chốt cũ và mới rồi rebuildStats): chốt muộn, hủy, hoàn, xoá, mất hẳn.
  const pick = (sql: string) => w.raw.prepare(`SELECT id, pos_id, created_at, first_closed_at FROM raw_pos_orders WHERE ${sql} ORDER BY id LIMIT 1`).get() as { id: string; pos_id: string; created_at: string; first_closed_at: string | null };
  const d2 = addDays(TODAY, -2), d8 = addDays(TODAY, -8);
  const inDay = (d: string) => `date(created_at,'+7 hours')='${d}'`;
  const fresh = pick(`${inDay(d8)} AND status_code=0 AND first_closed_at IS NULL`);
  const toCancel = pick(`${inDay(d2)} AND status_code IN (1,8,9,2,3) AND first_closed_at IS NOT NULL AND seller_id IS NOT NULL`);
  const toReturn = pick(`${inDay(d8)} AND status_code IN (2,3) AND first_closed_at IS NOT NULL AND id<>'${toCancel.id}'`);
  const toDelete = pick(`${inDay(d2)} AND status_code IN (1,8,9,2,3) AND first_closed_at IS NOT NULL AND marketer_id IS NOT NULL AND id<>'${toCancel.id}'`);
  const toDrop = pick(`${inDay(addDays(TODAY, -3))} AND status_code IN (1,8,9,2,3) AND first_closed_at IS NOT NULL`);
  for (const o of [fresh, toCancel, toReturn, toDelete, toDrop]) assert.ok(o?.id, 'bộ số ảo có đơn để đổi');
  setReady(w.raw, false);
  const beforeChange = await sale(ALL, d8, addDays(TODAY, -1))();
  const dirty: DirtyBuckets = new Map();
  const mark = (o: { pos_id: string; created_at: string; first_closed_at: string | null }) => { markDirty(dirty, o.pos_id, o.created_at); markDirty(dirty, o.pos_id, o.first_closed_at); };
  const lateClose = `${addDays(TODAY, -1)}T03:15:00`;
  w.raw.prepare("UPDATE raw_pos_orders SET status_code=1, first_closed_at=?, first_confirmed_at=? WHERE id=?").run(lateClose, lateClose, fresh.id);
  w.raw.prepare('UPDATE raw_pos_orders SET status_code=6 WHERE id=?').run(toCancel.id);
  w.raw.prepare('UPDATE raw_pos_orders SET status_code=5 WHERE id=?').run(toReturn.id);
  w.raw.prepare('UPDATE raw_pos_orders SET status_code=7 WHERE id=?').run(toDelete.id);
  w.raw.prepare('DELETE FROM raw_pos_order_items WHERE order_id=?').run(toDrop.id);
  w.raw.prepare('DELETE FROM raw_pos_orders WHERE id=?').run(toDrop.id);
  for (const o of [fresh, toCancel, toReturn, toDelete, toDrop]) mark(o);
  markDirty(dirty, fresh.pos_id, lateClose);
  await rebuildStats(w.db, dirty);
  const afterChange = await sale(ALL, d8, addDays(TODAY, -1))();
  assert.notDeepEqual(afterChange.days, beforeChange.days, 'đổi trạng thái làm đổi Giờ vàng');
  assert.ok(await allSame(w, 'sau đổi') > 50);
});

void test('Sổ theo giờ: từng điểm (ngày, giờ, người) của câu sổ Xu hướng trùng câu gốc, cả thứ tự, mọi bộ phận / POS / team / team MKT', { timeout: 600000 }, async () => {
  const w = await setup();
  const mktDept = w.raw.prepare("SELECT department_id AS id FROM hr_pos_team WHERE team='mkt' AND department_id IS NOT NULL LIMIT 1").get() as { id: string } | undefined;
  assert.ok(mktDept, 'bộ số ảo có team MKT');
  const from = addDays(TODAY, -12), to = addDays(TODAY, -1);
  let rows = 0;
  for (const dept of ['sale', 'cskh', 'mkt'] as const) for (const posIds of POS_SETS) for (const team of ['all', 'sale', 'cskh'] as const) for (const mktTeam of ['', `hr:${mktDept.id}`, '__unassigned']) {
    const mkt = marketingTeamFilter(mktTeam, [], 'o.marketer_id')!;
    const scope = teamFilter('o.seller_id', team, dept === 'mkt') + mkt.sql;
    const q = trendQuery(dept, posIds, vnDayStartUtc(from), vnDayStartUtc(addDays(to, 1)), scope, mkt.binds, true);
    const h = trendHourlyQuery(dept, posIds, from, to, dept === 'mkt' ? ` AND o.marketer_id IN ${MKT_STAFF}` : teamFilter('o.seller_id', dept), scope, mkt.binds);
    const a = (await w.db.prepare(q.sql).bind(...q.binds).all()).results, b = (await w.db.prepare(h.sql).bind(...h.binds).all()).results;
    assert.deepEqual(b, a, `${dept} ${posIds.length} ${team} ${mktTeam}`);
    rows += a.length;
  }
  assert.ok(rows > 1000, `đủ điểm để so (${rows})`);
});

void test('Sổ theo giờ: bộ lọc sổ không có (thẻ, NV chăm sóc, trạng thái, lens MKT) đọc đơn gốc; sổ bị sửa thì số đổi (đúng là đọc sổ)', { timeout: 600000 }, async () => {
  const w = await setup();
  const d1 = addDays(TODAY, -1), d2 = addDays(TODAY, -2);
  for (const extra of [{ by: 'care' }, { status: 'c:6' }, { tag: 'VIP' }, { mktTeam: '__unassigned' }] as Record<string, string>[]) {
    const r = await same(w, `lọc ${JSON.stringify(extra)}`, compare(w, d1, d2, extra));
    assert.equal(r.hits, 0, `${JSON.stringify(extra)} không đọc sổ`);
  }
  // Hôm nay so hôm qua cắt giờ: cả hai đọc gốc.
  assert.equal((await same(w, 'hôm nay', compare(w, TODAY, d1))).hits, 0);
  assert.ok(compareWindow(TODAY, { start: d1, end: d1 }, NOW).cutoff);

  // Sửa sổ: đường sổ phải ra số khác đường gốc (chứng minh đọc bảng, không quét lại đơn).
  setReady(w.raw, false);
  const t0 = await trend(w, { start: d2, end: d1, posIds: ALL, team: 'all', unit: null })();
  const c0 = await compare(w, d1, d2, {}, 'all')();
  const s0 = await sale(ALL, d2, d1)();
  w.raw.exec(`UPDATE stats_hourly SET closed_net=closed_net+1000, mkt_net=mkt_net+1000, fc_net=fc_net+1000 WHERE day IN ('${d1}','${d2}')`);
  setReady(w.raw, true);
  try {
    assert.notDeepEqual(await trend(w, { start: d2, end: d1, posIds: ALL, team: 'all', unit: null })(), t0);
    assert.notDeepEqual(await compare(w, d1, d2, {}, 'all')(), c0);
    assert.notDeepEqual((await sale(ALL, d2, d1)()).days, s0.days);
  } finally {
    w.raw.exec(`UPDATE stats_hourly SET closed_net=closed_net-1000, mkt_net=mkt_net-1000, fc_net=fc_net-1000 WHERE day IN ('${d1}','${d2}')`);
  }
  // Cờ chưa bật: sổ hỏng cũng không ảnh hưởng.
  w.raw.exec(`UPDATE stats_hourly SET closed_net=closed_net+1000 WHERE day='${d1}'`);
  setReady(w.raw, false);
  assert.deepEqual(await trend(w, { start: d2, end: d1, posIds: ALL, team: 'all', unit: null })(), t0);
  w.raw.exec(`UPDATE stats_hourly SET closed_net=closed_net-1000 WHERE day='${d1}'`);
});

void test('Sổ theo giờ: việc đêm điền tháng cũ rồi dựng từng ngày đã qua và tiến cờ; ra đúng bảng; điền lại không ghi gì', { timeout: 600000 }, async () => {
  const w = await setup();
  const snap = () => w.raw.prepare('SELECT * FROM stats_hourly ORDER BY id').all().map((r) => { const x = { ...r }; delete x.updated_at; return x; });
  const cờ = () => (w.raw.prepare('SELECT value FROM app_settings WHERE key=?').get(HOURLY_THROUGH_KEY) as { value: string } | undefined)?.value;
  setReady(w.raw, true);
  const built = snap();
  assert.ok(built.length > 0);
  assert.equal(built.filter((r) => String(r.day) >= TODAY).length, 0, 'hôm nay chưa dựng (báo cáo đọc gốc hôm nay)');
  const months = await hourlyMonths(w.db, NOW);
  assert.ok(months.length >= ALL.length);
  assert.ok(months.every((m, i) => i === 0 || months[i - 1].slice(-7) >= m.slice(-7)), 'mới trước cũ sau');
  let writes = 0;
  for (const m of months) { const [p, mo] = m.split(':'); writes += await buildHourlyMonth(w.db, p, mo, NOW); }
  assert.equal(writes, 0, 'sổ đã đúng thì không ghi');
  w.raw.exec('DELETE FROM stats_hourly');
  for (const m of months) { const [p, mo] = m.split(':'); writes += await buildHourlyMonth(w.db, p, mo, NOW); }
  assert.ok(writes > 0);
  assert.deepEqual(snap(), built);

  // Cờ mới tới 4 ngày trước, sổ thiếu các ngày sau: đêm dựng từng ngày tới hôm qua và tiến cờ.
  const d4 = addDays(TODAY, -4);
  w.raw.exec(`DELETE FROM stats_hourly WHERE day>'${d4}'`);
  setReady(w.raw, true, d4);
  // Trong lúc cờ còn ở d4, báo cáo vẫn ra đúng (ngày sau d4 đọc gốc).
  await same(w, 'cờ d4', trend(w, { start: addDays(TODAY, -9), end: YESTERDAY, posIds: ALL, team: 'all', unit: null }), d4);
  await same(w, 'cờ d4 giờ vàng', sale(ALL, addDays(TODAY, -9), YESTERDAY), d4);
  setReady(w.raw, true, d4);
  let steps = 0;
  const job = { pending: null as string[] | null, listDay: null as string | null };
  await hourlyNightly(w.db, job, () => steps++ < 2, async () => {}, NOW);
  assert.equal(cờ(), `${HOURLY_EPOCH}|${addDays(d4, 2)}`, 'mỗi lượt tiến từng ngày, dừng khi hết ngân sách');
  await hourlyNightly(w.db, job, () => true, async () => {}, NOW);
  assert.equal(cờ(), `${HOURLY_EPOCH}|${YESTERDAY}`);
  assert.equal(job.pending, null, 'có cờ thì không liệt kê lại tháng cũ');
  assert.deepEqual(snap(), built);
});

void test('Sổ theo giờ: đồng bộ chưa có bảng thì không tạo bảng, không ghi; có bảng thì bỏ qua hôm nay', async () => {
  const { raw, db } = emptyDb();
  try {
    const dirty: DirtyBuckets = new Map([['p', new Set([addDays(TODAY, -1), TODAY])]]);
    await rebuildStats(db, dirty);
    assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='stats_hourly'").get()!.n, 0);
    const at = `${TODAY}T00:30:00`; // 07:30 VN hôm nay
    raw.prepare("INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,seller_id,status_code,net_total,created_at,first_closed_at,fetched_at) VALUES ('o','p','p','o','s',1,100,?,?,?)").run(at, at, at);
    await hourlyNightly(db, { pending: null, listDay: null }, () => true, async () => {}, NOW);
    assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM stats_hourly').get()!.n, 0, 'hôm nay chưa dựng');
    await rebuildStats(db, new Map([['p', new Set([TODAY])]]));
    assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM stats_hourly').get()!.n, 0, 'đồng bộ không dựng hôm nay');
    await rebuildStats(db, new Map([['p', new Set([addDays(TODAY, -1)])]]));
    assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM stats_hourly').get()!.n, 0);
  } finally { raw.close(); }
});
