// Làm nóng buổi sáng (07/12/2026, lib/reports/lam-nong-sang.ts): chỉ trong 06h05–06h30 VN, một lần mỗi ngày, phạm vi theo sổ lượt xem.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { POS } from '../lib/shared/report-model';
import { addDays, todayVn } from '../lib/shared/report-time';
import { insertViewLogRows } from '../lib/ops/view-log';
import { lamNongSang, resetLamNongSang, warmScopes } from '../lib/reports/lam-nong-sang';

const ALL = POS.map((p) => p.id);
const TODAY = todayVn();
const at = (hm: string) => new Date(`${TODAY}T${hm}:00+07:00`);

void test('phạm vi làm nóng: tất cả POS đứng đầu, rồi phạm vi hay xem nhất; bỏ team con', async () => {
  const { db } = emptyDb();
  assert.deepEqual(await warmScopes(db, at('06:10')), [{ posIds: ALL, team: 'all' }], 'chưa có sổ lượt xem');
  const row = (pos: string, team: string) => ({ at: at('05:00').toISOString(), userId: 'u', kind: 'api' as const, view: '/api/reports/overview', period: '', pos, team, dept: '', metric: '', ms: 100 });
  await insertViewLogRows(db, [row(ALL[1], 'sale:t1'), row(ALL[1], 'sale:t1'), row(ALL[1], 'sale:t1'), row(ALL[2], 'all'), row(ALL[2], 'all'), row('', 'sale'), row('', 'all')]);
  assert.deepEqual(await warmScopes(db, at('06:10')), [{ posIds: ALL, team: 'all' }, { posIds: [ALL[2]], team: 'all' }, { posIds: ALL, team: 'sale' }]);
});

void test('làm nóng chỉ trong 06h05–06h30, một lần mỗi ngày, gọi Hôm qua và 30 ngày', async () => {
  const { db } = emptyDb();
  resetLamNongSang();
  const calls: { start: string; end: string; compare: string }[] = [];
  const warm = async (o: { start: string; end: string; compare: string }) => { calls.push({ start: o.start, end: o.end, compare: o.compare }); };
  assert.equal(await lamNongSang(db, at('06:00'), warm), 0);
  assert.equal(await lamNongSang(db, at('06:30'), warm), 0);
  assert.equal(await lamNongSang(db, at('06:06'), warm), 2);
  assert.equal(await lamNongSang(db, at('06:07'), warm), 0, 'đã làm hôm nay');
  assert.deepEqual(calls, [{ start: addDays(TODAY, -1), end: addDays(TODAY, -1), compare: 'previous' }, { start: addDays(TODAY, -29), end: TODAY, compare: 'none' }]);
});
