// Sổ đêm cuộc gọi (06/12/2026): số cuộc / ghi chú đọc từ calls_daily phải GIỐNG HỆT đếm thẳng ghi chú gốc (demCuocTheoNgay),
// với nhiều kỳ, bộ POS, team; cả khi ghi chú về trễ cho ngày cũ (ngày bẩn) và khi sổ chưa dựng / dựng dở / chữ ký cũ.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DatabaseSync } from 'node:sqlite';
import { demoWorld, emptyDb } from './support/d1-sqlite';
import { POS } from '../lib/shared/report-model';
import { addDays, todayVn } from '../lib/shared/report-time';
import { dayData } from '../lib/demo/world';
import { noteStatements } from '../lib/pancake/customers-sync';
import { teamFilter, type Team } from '../lib/teams/team';
import { demCuocTheoNgay } from '../lib/reports/calls-count';
import { CALLS_DAILY_READY_KEY, buildCallsDailyNightly, buildCallsDay, callsDailySig, demCuocNhanh, posMask, tapCon } from '../lib/reports/calls-daily';
import { callsReport } from '../lib/reports/calls-report';

const now = Date.now();
const today = todayVn(now);
const DAYS = Array.from({ length: 8 }, (_, i) => addDays(today, i - 7));
const ALL = POS.map((p) => p.id);
const POS_SETS = [ALL, [ALL[0]], [ALL[1], ALL[2]], ALL.slice(0, 3), ALL.slice(2)];
const TEAMS: Team[] = ['all', 'cskh', 'sale'];
const PERIODS: [string, string][] = [[DAYS[0], today], [DAYS[0], DAYS[6]], [DAYS[3], DAYS[3]], [DAYS[5], today], [today, today], [addDays(DAYS[0], -3), DAYS[2]]];

/** Ghi chú demo của các ngày qua đúng câu ghi của đồng bộ (noteStatements), nên trigger đánh dấu ngày bẩn chạy như web thật. */
async function seedNotes(db: D1Database, days: string[]) {
  const at = new Date(now).toISOString();
  for (const day of days) for (const p of ALL) {
    const st = dayData(p, day).notes.filter((n) => n.at <= now).flatMap((n) => noteStatements(db, p, n.customer.customerId, n.customer.phone, [n.note], at, 'customer'));
    for (let i = 0; i < st.length; i += 50) await db.batch(st.slice(i, i + 50));
  }
}

async function sameAsRaw(db: D1Database, label: string, opts: { periods?: [string, string][]; posSets?: string[][]; teams?: Team[] } = {}) {
  for (const [start, end] of opts.periods ?? PERIODS) for (const posIds of opts.posSets ?? POS_SETS) for (const team of opts.teams ?? TEAMS) {
    const authorSql = teamFilter('n.author_id', team, false);
    const q = { posIds, start, end, authorSql, now };
    assert.deepEqual(await demCuocNhanh(db, q), await demCuocTheoNgay(db, q), `${label}: ${start}..${end} ${posIds.length} POS ${team}`);
  }
}
const count = (raw: DatabaseSync, sql: string) => Number((raw.prepare(sql).get() as { n: number }).n);
const allDone = () => true;

void test('tập con POS: ≤ 4 POS cất mọi tập con, nhiều hơn chỉ cất từng POS + cả nhóm', () => {
  assert.deepEqual(tapCon([1]), [1]);
  assert.deepEqual(tapCon([1, 4]).sort((a, b) => a - b), [1, 4, 5]);
  assert.equal(tapCon([1, 2, 4, 8]).length, 15);
  assert.deepEqual(tapCon([1, 2, 4, 8, 16]).sort((a, b) => a - b), [1, 2, 4, 8, 16, 31]);
  assert.equal(posMask([ALL[0], ALL[2]]), 5);
});

void test('Cuộc gọi: sổ đêm ra đúng số ghi chú gốc (nhiều kỳ, POS, team), cả ghi chú về trễ và sổ chưa dựng', async () => {
  const { raw, db } = await demoWorld([today], now);
  try {
    await seedNotes(db, DAYS);
    assert.ok(count(raw, 'SELECT COUNT(*) AS n FROM customer_notes') > 100, 'bộ số ảo có ghi chú');
    const authorsMultiPos = count(raw, `SELECT COUNT(*) AS n FROM (SELECT author_id FROM customer_notes GROUP BY author_id, ${"date(datetime(created_at,'+7 hours'))"} HAVING COUNT(DISTINCT pos_id)>1)`);
    assert.ok(authorsMultiPos > 0, 'có người ghi ở nhiều POS trong một ngày');

    // 1. Chưa dựng (chưa có bảng): đọc gốc, cùng số. Trang Cuộc gọi chụp lại để so sau khi dựng.
    await sameAsRaw(db, 'chưa có sổ', { teams: ['all'] });
    const reportBefore = await callsReport({ posIds: ALL, start: DAYS[0], end: today, team: 'all', unit: null });
    const reportCskhBefore = await callsReport({ posIds: ALL.slice(0, 3), start: DAYS[0], end: today, team: 'cskh', unit: null });

    // 2. Dựng dở (một ngày): ngày có sổ đọc sổ, ngày khác đọc gốc.
    await buildCallsDay(db, DAYS[3], now);
    await sameAsRaw(db, 'dựng một ngày', { teams: ['all', 'cskh'] });

    // 3. Dựng đủ: hôm nay không cất; cờ đã xong bật.
    await buildCallsDailyNightly(db, allDone, now);
    assert.equal(count(raw, `SELECT COUNT(*) AS n FROM calls_daily WHERE day>='${today}'`), 0, 'không cất hôm nay');
    assert.equal(count(raw, `SELECT COUNT(DISTINCT day) AS n FROM calls_daily_days WHERE day<'${today}'`) >= 7, true);
    assert.equal((raw.prepare('SELECT value FROM app_settings WHERE key=?').get(CALLS_DAILY_READY_KEY) as { value: string }).value, callsDailySig());
    await sameAsRaw(db, 'đã dựng');
    assert.deepEqual(await callsReport({ posIds: ALL, start: DAYS[0], end: today, team: 'all', unit: null }), reportBefore, 'trang Cuộc gọi: mọi POS');
    assert.deepEqual(await callsReport({ posIds: ALL.slice(0, 3), start: DAYS[0], end: today, team: 'cskh', unit: null }), reportCskhBefore, 'trang Cuộc gọi: 3 POS, CSKH');

    // Đúng là đọc sổ: sửa tay số trong sổ thì kết quả lệch gốc.
    raw.exec(`UPDATE calls_daily SET cuoc=cuoc+1000 WHERE day='${DAYS[4]}'`);
    for (const posIds of [ALL, [ALL[0]]]) {
      const q = { posIds, start: DAYS[0], end: DAYS[6], now };
      assert.notDeepEqual(await demCuocNhanh(db, q), await demCuocTheoNgay(db, q), `đọc sổ: ${posIds.length} POS`);
    }
    raw.exec(`UPDATE calls_daily SET cuoc=cuoc-1000 WHERE day='${DAYS[4]}'`);

    // 4. Ghi chú về trễ cho ngày cũ (qua đúng câu ghi đồng bộ): ngày đó bẩn, đọc gốc ngay; đêm tính lại đúng ngày đó.
    const old = raw.prepare(`SELECT pos_id, customer_id, phone, author_id, author_name FROM customer_notes WHERE author_id IS NOT NULL AND created_at>='${DAYS[2]}' AND created_at<'${DAYS[3]}' ORDER BY id LIMIT 1`).get() as { pos_id: string; customer_id: string; phone: string; author_id: string; author_name: string };
    const lateAt = Date.parse(`${DAYS[2]}T03:00:00Z`);
    const late = { id: 'ghi-chu-ve-tre', message: 'knm', created_at: Math.floor(lateAt / 1000), updated_at: Math.floor(lateAt / 1000), order_id: null, created_by: { id: old.author_id, name: old.author_name } };
    await db.batch(noteStatements(db, old.pos_id, old.customer_id, old.phone, [late], new Date().toISOString(), 'customer'));
    assert.equal(count(raw, `SELECT COUNT(*) AS n FROM calls_daily_dirty WHERE day='${DAYS[2]}'`), 1, 'ngày cũ bị đánh dấu bẩn');
    await sameAsRaw(db, 'ghi chú về trễ, chưa tính lại', { teams: ['all', 'cskh'] });
    // Sửa nội dung một ghi chú cũ (về lại với updated_at mới): cũng bẩn.
    const edit = raw.prepare(`SELECT id, pos_id, customer_id, phone, author_id, author_name, created_at FROM customer_notes WHERE author_id IS NOT NULL AND created_at>='${DAYS[5]}' AND created_at<'${DAYS[6]}' ORDER BY id LIMIT 1`).get() as { id: string; pos_id: string; customer_id: string; phone: string; author_id: string; author_name: string; created_at: string };
    const editAt = Math.floor(Date.parse(`${edit.created_at}Z`) / 1000);
    await db.batch(noteStatements(db, edit.pos_id, edit.customer_id, edit.phone, [{ id: edit.id, message: 'knm', created_at: editAt, updated_at: editAt + 60, order_id: null, created_by: { id: edit.author_id, name: edit.author_name } }], new Date().toISOString(), 'customer'));
    assert.equal(count(raw, 'SELECT COUNT(*) AS n FROM calls_daily_dirty'), 2);
    await sameAsRaw(db, 'sửa ghi chú cũ, chưa tính lại', { teams: ['all'] });
    // Ghi chú hôm nay không đánh dấu (hôm nay luôn đọc gốc).
    const todayAt = Math.floor(now / 1000) - 60;
    await db.batch(noteStatements(db, old.pos_id, old.customer_id, old.phone, [{ ...late, id: 'ghi-chu-hom-nay', created_at: todayAt, updated_at: todayAt }], new Date().toISOString(), 'customer'));
    assert.equal(count(raw, 'SELECT COUNT(*) AS n FROM calls_daily_dirty'), 2);
    await buildCallsDailyNightly(db, allDone, now);
    assert.equal(count(raw, 'SELECT COUNT(*) AS n FROM calls_daily_dirty'), 0, 'đêm tính lại ngày bẩn');
    // Đã xong ngày cũ: lượt đêm soát thêm 14 ngày gần nhất (ngày không có ghi chú vẫn có dấu đã dựng, không có dòng).
    assert.equal(count(raw, `SELECT COUNT(*) AS n FROM calls_daily_days WHERE day>='${addDays(today, -14)}'`), 14);
    await sameAsRaw(db, 'sau khi tính lại ngày bẩn');

    // 5. Đổi công thức (chữ ký cũ): đọc gốc tới khi dựng lại.
    raw.exec(`UPDATE calls_daily_days SET sig='cu' WHERE day='${DAYS[1]}'`);
    raw.exec(`UPDATE calls_daily SET cuoc=cuoc+1000 WHERE day='${DAYS[1]}'`);
    await sameAsRaw(db, 'chữ ký cũ', { teams: ['all'] });
    raw.exec(`DELETE FROM app_settings WHERE key='${CALLS_DAILY_READY_KEY}'`);
    await buildCallsDailyNightly(db, allDone, now);
    await sameAsRaw(db, 'dựng lại sau đổi chữ ký', { teams: ['all'] });

    // 6. Hết giờ lượt đêm: không làm ngày nào, không bật cờ.
    raw.exec(`DELETE FROM app_settings WHERE key='${CALLS_DAILY_READY_KEY}'`);
    raw.exec(`DELETE FROM calls_daily_days WHERE day='${DAYS[0]}'`);
    await buildCallsDailyNightly(db, () => false, now);
    assert.equal(raw.prepare('SELECT value FROM app_settings WHERE key=?').get(CALLS_DAILY_READY_KEY), undefined);
    await sameAsRaw(db, 'thiếu một ngày', { teams: ['all'] });
  } finally { raw.close(); }
});

void test('người ghi ở 2 POS: khách POS khác chen giữa tách cuộc; sổ cất từng tập con nên mọi bộ POS đọc sổ và ra đúng số', async () => {
  const f = emptyDb();
  try {
    const d = DAYS[2];
    const at = (hhmm: string) => new Date(Date.parse(`${d}T${hhmm}:00Z`) - 7 * 3600000).toISOString().slice(0, 19);
    const rows: [string, string, string | null, string, string, string][] = [
      ['g1', ALL[0], 'a', 'A', at('08:00'), 'Tư vấn'], ['g2', ALL[1], 'a', 'B', at('08:05'), 'knm'], ['g3', ALL[0], 'a', 'A', at('08:10'), 'Gọi lại'],
      ['g4', ALL[1], 'a', 'B', at('08:10'), 'Tư vấn'], ['g5', ALL[2], 'b', 'C', at('09:00'), 'knm'], ['g6', ALL[0], null, 'C', at('09:00'), 'x'],
    ];
    f.raw.exec(`INSERT INTO customer_notes(id,pos_id,author_id,customer_id,created_at,fetched_at,message) VALUES ${rows.map(([id, p, a, c, t, m]) => `('${id}','${p}',${a ? `'${a}'` : 'NULL'},'${c}','${t}','${t}','${m}')`).join(',')}`);
    await buildCallsDailyNightly(f.db, allDone, now);
    // a ở 2 POS: 3 tập con; b 1; không rõ người viết 1.
    assert.equal(count(f.raw, `SELECT COUNT(*) AS n FROM calls_daily WHERE day='${d}'`), 5);
    const sets = [ALL, [ALL[0]], [ALL[1]], [ALL[0], ALL[1]], [ALL[1], ALL[2]], [ALL[3]]];
    for (const posIds of sets) {
      const q = { posIds, start: d, end: d, now };
      assert.deepEqual(await demCuocNhanh(f.db, q), await demCuocTheoNgay(f.db, q), `${posIds.join('+')}`);
    }
    const both = await demCuocNhanh(f.db, { posIds: [ALL[0], ALL[1]], start: d, end: d, now });
    const one = await demCuocNhanh(f.db, { posIds: [ALL[0]], start: d, end: d, now });
    assert.equal(both.find((r) => r.authorId === 'a')!.tong.cuoc, 4, 'khách POS khác chen giữa: tách cuộc');
    assert.equal(one.find((r) => r.authorId === 'a')!.tong.cuoc, 1, 'chỉ một POS: gộp thành một cuộc');
    // Đúng là đọc sổ cho bộ 2 POS.
    f.raw.exec(`UPDATE calls_daily SET cuoc=cuoc+1000 WHERE pos_mask=${posMask([ALL[0], ALL[1]])}`);
    assert.equal((await demCuocNhanh(f.db, { posIds: [ALL[0], ALL[1]], start: d, end: d, now })).find((r) => r.authorId === 'a')!.tong.cuoc, 1004);
  } finally { f.raw.close(); }
});
