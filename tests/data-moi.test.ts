import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDb } from './support/d1-sqlite';
import { ALL_TEAMS, DATA_MOI_TABLE, buildDataMoiNightly, dataMoiRanges, readDataMoi, type DataMoiCounter } from '../lib/reports/data-moi';

void test('data mới: khoảng ngày tháng này tới hôm qua, cùng kỳ tháng trước, 11 tháng trọn', () => {
  const r = dataMoiRanges('2026-12-09');
  assert.deepEqual(r.current, { start: '2026-12-01', until: '2026-12-08' });
  assert.deepEqual(r.prevSame, { start: '2026-11-01', until: '2026-11-08' });
  assert.equal(r.months.length, 11);
  assert.deepEqual(r.months[0], { start: '2026-11-01', until: '2026-11-30' });
  assert.deepEqual(r.months.at(-1), { start: '2026-01-01', until: '2026-01-31' });
  // Ngày 1: tháng này chưa có ngày trọn.
  const d1 = dataMoiRanges('2026-12-01');
  assert.equal(d1.current, null); assert.equal(d1.prevSame, null);
  // Tháng trước ngắn hơn: cùng kỳ cắt ở cuối tháng trước.
  assert.deepEqual(dataMoiRanges('2026-03-31').prevSame, { start: '2026-02-01', until: '2026-02-28' });
});

void test('data mới: dựng sổ đêm bằng hàm đếm, đọc cộng theo POS / team, chỉ POS đang chọn', async () => {
  const { raw, db } = emptyDb();
  const calls: string[] = [];
  const counter: DataMoiCounter = async (pos, start, until) => {
    calls.push(`${pos}|${start}|${until}`);
    const n = pos === 'a' ? 10 : 3;
    return { total: n, teams: { t1: n - 1, t2: 1, t0: 0 } };
  };
  let budget = 5;
  const w1 = await buildDataMoiNightly(db, counter, () => budget-- > 0, '2026-12-09', ['a', 'b']);
  assert.ok(w1 > 0);
  assert.equal(calls.length, 5, 'dừng khi hết lượt');
  await buildDataMoiNightly(db, counter, () => true, '2026-12-09', ['a', 'b']);
  assert.equal(calls.length, 26, '13 khoảng × 2 POS, không đếm lại khoảng đã có');
  const rows = raw.prepare(`SELECT COUNT(*) AS n FROM ${DATA_MOI_TABLE} WHERE team_id='t0'`).get() as { n: number };
  assert.equal(rows.n, 0, 'team 0 số không cất');

  const all = await readDataMoi(db, ['a', 'b'], '2026-12-09');
  assert.equal(all.current?.total, 13);
  assert.deepEqual(all.current?.byTeam, { t1: 11, t2: 2 });
  assert.equal(all.prevSame?.total, 13);
  assert.equal(all.months.length, 12);
  assert.equal(all.months[0].partial, true);
  assert.equal(all.months[0].month, '2026-12');
  const onlyB = await readDataMoi(db, ['b'], '2026-12-09');
  assert.equal(onlyB.current?.total, 3, 'chọn POS b chỉ ra số POS b');
  assert.deepEqual(onlyB.current?.byPos, { b: 3 });

  // Hôm sau: dựng khoảng mới, tháng vừa qua dựng lại (10 ngày đầu tháng), khoảng cũ của hôm qua bị xoá.
  calls.length = 0;
  await buildDataMoiNightly(db, counter, () => true, '2026-12-10', ['a', 'b']);
  assert.deepEqual(calls.sort(), ['a|2026-11-01|2026-11-09', 'a|2026-11-01|2026-11-30', 'a|2026-12-01|2026-12-09', 'b|2026-11-01|2026-11-09', 'b|2026-11-01|2026-11-30', 'b|2026-12-01|2026-12-09']);
  const stale = raw.prepare(`SELECT COUNT(*) AS n FROM ${DATA_MOI_TABLE} WHERE until_day='2026-12-08'`).get() as { n: number };
  assert.equal(stale.n, 0);
  // Qua ngày 10: tháng vừa qua giữ nguyên.
  calls.length = 0;
  await buildDataMoiNightly(db, counter, () => true, '2026-12-11', ['a', 'b']);
  assert.ok(calls.every((c) => !c.endsWith('2026-11-30')));
  // POS chưa có sổ: nằm trong missingPos.
  const miss = await readDataMoi(db, ['a', 'c'], '2026-12-11');
  assert.deepEqual(miss.current?.missingPos, ['c']);
  assert.ok(raw.prepare(`SELECT 1 FROM ${DATA_MOI_TABLE} WHERE team_id=?`).get(ALL_TEAMS));
});

void test('data mới: chưa có bảng sổ thì đọc ra rỗng, không lỗi', async () => {
  const { db } = emptyDb();
  const r = await readDataMoi(db, ['a'], '2026-12-09');
  assert.equal(r.current?.total, 0);
  assert.deepEqual(r.current?.missingPos, ['a']);
});
