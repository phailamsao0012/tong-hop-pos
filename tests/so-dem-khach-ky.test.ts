// Sổ đêm (06/12/2026, cách C'): số khách tuần này / tháng này từ tập tính sẵn + SĐT đổi phải ra ĐÚNG số như đếm thẳng đơn gốc.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DatabaseSync } from 'node:sqlite';
import { demoWorld } from './support/d1-sqlite';
import { POS } from '../lib/shared/report-model';
import { addDays, todayVn } from '../lib/shared/report-time';
import { KINDS, SCOPES, buildKhachKy, khachKyCounts, khachKyFromRaw, markKhachKyDirty, periodStart, readKhachKyMeta } from '../lib/reports/khach-ky';

const today = todayVn();
const DAYS = [addDays(today, -2), addDays(today, -1), today];
const ALL = POS.map((p) => p.id);
const sorted = (m: Map<string, { all: number; closed: number }> | null) => (m ? [...m].sort(([a], [b]) => a.localeCompare(b)) : m);

/** So mọi kỳ đang chạy × phạm vi × (mọi POS, 2 POS). */
async function sameAsRaw(db: D1Database, label: string) {
  for (const kind of KINDS) for (const scope of SCOPES) for (const posIds of [ALL, ALL.slice(0, 2)]) {
    const start = periodStart(kind, today);
    const fast = await khachKyCounts(db, { posIds, start, end: today, team: scope, plain: true });
    assert.ok(fast, `${label}: ${kind} ${scope} dùng được tập`);
    assert.deepEqual(sorted(fast), sorted(await khachKyFromRaw(db, posIds, scope, start, today)), `${label}: ${kind} ${scope} ${posIds.length} POS`);
  }
}
/** Chép một đơn thành đơn mới (id mới, giờ tạo mới, trạng thái mới). */
function copyOrder(raw: DatabaseSync, id: string, newId: string, createdAt: string, status: number) {
  raw.exec('DROP TABLE IF EXISTS temp.t');
  raw.prepare('CREATE TEMP TABLE t AS SELECT * FROM raw_pos_orders WHERE id=?').run(id);
  raw.prepare('UPDATE temp.t SET id=?, created_at=?, status_code=?, first_closed_at=NULL').run(newId, createdAt, status);
  raw.exec('INSERT INTO raw_pos_orders SELECT * FROM temp.t');
}
const dirty = (pos: string, phone: string) => new Map([[pos, new Set([phone])]]);

void test('Khách kỳ đang chạy: tập tính sẵn ra đúng số đơn gốc, cả khi đơn trong ngày đổi', async () => {
  const { raw, db } = await demoWorld(DAYS, Date.now());
  try {
    await buildKhachKy(db, new Date());
    assert.ok(Object.keys((await readKhachKyMeta(db))!.counts.month).length > 0, 'bộ số ảo có khách');
    await sameAsRaw(db, 'vừa dựng');
    type O = { id: string; pos_id: string; phone: string; status_code: number };
    const pick = (where: string) => raw.prepare(`SELECT id, pos_id, phone, status_code FROM raw_pos_orders WHERE phone IS NOT NULL AND phone<>'' AND ${where} ORDER BY id LIMIT 1`).get() as O | undefined;
    const nowIso = new Date().toISOString();
    // 1. Khách có đơn hôm qua, hôm nay có thêm đơn (đếm một lần).
    const y = pick(`status_code NOT IN (0,6,7) AND created_at<'${DAYS[2]}'`)!;
    copyOrder(raw, y.id, `${y.id}-moi`, nowIso, 0);
    await markKhachKyDirty(db, dirty(y.pos_id, y.phone));
    await sameAsRaw(db, 'khách cũ có đơn hôm nay');
    // 2. Đơn cũ đang Mới được chốt hôm nay.
    const n = pick('status_code IN (0,17)');
    if (n) { raw.prepare('UPDATE raw_pos_orders SET status_code=1 WHERE id=?').run(n.id); await markKhachKyDirty(db, dirty(n.pos_id, n.phone)); await sameAsRaw(db, 'đơn cũ chốt hôm nay'); }
    // 3. Đơn chốt bị hủy, và đơn bị xoá (trạng thái Xóa) hôm nay.
    const c = pick('status_code NOT IN (0,6,7,17)')!;
    raw.prepare('UPDATE raw_pos_orders SET status_code=6 WHERE pos_id=? AND phone=?').run(c.pos_id, c.phone);
    await markKhachKyDirty(db, dirty(c.pos_id, c.phone));
    await sameAsRaw(db, 'đơn chốt bị hủy');
    const d = pick('status_code NOT IN (6,7)')!;
    raw.prepare('UPDATE raw_pos_orders SET status_code=7 WHERE pos_id=? AND phone=?').run(d.pos_id, d.phone);
    await markKhachKyDirty(db, dirty(d.pos_id, d.phone));
    await sameAsRaw(db, 'đơn bị xoá');
    // 4. Khách mới tinh hôm nay.
    copyOrder(raw, y.id, `${y.id}-khach-moi`, nowIso, 1);
    raw.prepare("UPDATE raw_pos_orders SET phone='0900000000' WHERE id=?").run(`${y.id}-khach-moi`);
    await markKhachKyDirty(db, dirty(y.pos_id, '0900000000'));
    await sameAsRaw(db, 'khách mới hôm nay');
    // Dựng lại đêm sau: vẫn đúng, danh sách SĐT đổi được xoá.
    await buildKhachKy(db, new Date());
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM khach_ky_doi').get() as { n: number }).n, 0);
    await sameAsRaw(db, 'dựng lại');
    // Đúng là đọc tập: đổi đơn mà KHÔNG đánh dấu thì số lệch đơn gốc (vì vậy mọi chỗ ghi đơn phải đánh dấu).
    const e = pick('status_code NOT IN (6,7)')!;
    raw.prepare('UPDATE raw_pos_orders SET status_code=7 WHERE pos_id=? AND phone=?').run(e.pos_id, e.phone);
    const fast = await khachKyCounts(db, { posIds: ALL, start: periodStart('month', today), end: today, team: 'all', plain: true });
    assert.notDeepEqual(sorted(fast), sorted(await khachKyFromRaw(db, ALL, 'all', periodStart('month', today), today)));
  } finally { raw.close(); }
});

void test('Khách kỳ đang chạy: kỳ khác, có lọc, đổi team thì không dùng tập (đọc đơn gốc)', async () => {
  const { raw, db } = await demoWorld(DAYS, Date.now());
  try {
    await buildKhachKy(db, new Date());
    const month = periodStart('month', today);
    const q = { posIds: ALL, start: month, end: today, team: 'sale', plain: true };
    assert.ok(await khachKyCounts(db, q));
    assert.equal(await khachKyCounts(db, { ...q, plain: false }), null, 'có lọc người / nhóm hàng / trạng thái');
    assert.equal(await khachKyCounts(db, { ...q, end: addDays(today, -1) }), null, 'kỳ không tới hôm nay');
    const custom = [addDays(today, -1), addDays(today, -2), addDays(today, -3)].find((d) => d !== month && d !== periodStart('week', today))!;
    assert.equal(await khachKyCounts(db, { ...q, start: custom }), null, 'kỳ tự chọn');
    assert.equal(await khachKyCounts(db, { ...q, team: 'mkt' }), null, 'phạm vi khác');
    // Đổi tên một người bán Sale thành không còn hậu tố SALE (không còn được tính): dấu team khác lúc dựng.
    const u = raw.prepare("SELECT user_id FROM pos_users WHERE UPPER(name) LIKE '%SALE' ORDER BY user_id LIMIT 1").get() as { user_id: string };
    raw.prepare("UPDATE pos_users SET name=name||' cu' WHERE user_id=?").run(u.user_id);
    assert.equal(await khachKyCounts(db, q), null, 'đổi team');
  } finally { raw.close(); }
});

void test('Tổng quan "Tháng này": số khách như đếm đơn gốc, trước và sau khi có tập', async () => {
  const { overviewReport } = await import('../lib/reports/overview-report');
  const { raw, db } = await demoWorld(DAYS, Date.now());
  try {
    const month = periodStart('month', today);
    const pick = (r: Awaited<ReturnType<typeof overviewReport>>) => ({ total: r.current.total.customers, closed: r.current.total.closedCustomers, byPos: r.current.byPos.map((p) => [p.posId, p.customers, p.closedCustomers]) });
    for (const team of ['all', 'sale', 'cskh'] as const) {
      const before = pick(await overviewReport({ posIds: [], start: month, end: today, team }));
      await buildKhachKy(db, new Date());
      assert.deepEqual(pick(await overviewReport({ posIds: [], start: month, end: today, team })), before, team);
      raw.exec('DELETE FROM khach_ky_tap; DELETE FROM khach_ky_doi; DELETE FROM app_settings WHERE key=\'khach_ky_meta\'');
    }
  } finally { raw.close(); }
});
