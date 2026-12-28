// Điều hành mở nhanh đợt 2 (07/12/2026): khối tiến độ tháng (lib/reports/exec-report.ts) đọc ngày đủ từ bảng tính sẵn (stats_daily,
// stats_daily_mkt), đơn gốc chỉ còn ngày cuối bị cắt giờ của tháng trước. Số phải bằng đúng cách cũ (6 câu quét đơn gốc cả kỳ).
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { POS } from '../lib/shared/report-model';
import { addDays, compareWindow, vnRangeUtc } from '../lib/shared/report-time';
import { CLOSED, NET, revenueDate } from '../lib/reports/stats';
import { MKT_STAFF, countedFilter, teamFilter } from '../lib/teams/team';
import { mktClosedStatus } from '../lib/reports/mkt-closed';
import { MKT_EPOCH, MKT_READY_KEY } from '../lib/reports/stats-mkt';
import { execReport } from '../lib/reports/exec-report';

// 05/11/2026 12h giờ VN: tháng trước cắt ở 05/10 12h.
const NOW = Date.parse('2026-11-05T05:00:00Z');
const DAYS = [...Array.from({ length: 6 }, (_, i) => addDays('2026-10-01', i)), ...Array.from({ length: 5 }, (_, i) => addDays('2026-11-01', i))];
const ALL = POS.map((p) => p.id);

/** Cách cũ: đọc thẳng đơn gốc cả kỳ. */
async function oldWay(db: D1Database, posIds: string[]) {
  const ph = posIds.map(() => '?').join(',');
  const cur = vnRangeUtc('2026-11-01', '2026-11-05'), prev = compareWindow('2026-11-05', { start: '2026-10-01', end: '2026-10-05' });
  const base = `pos_id IN (${ph}) AND ${CLOSED} AND ${revenueDate()}>=? AND ${revenueDate()}<?`;
  const one = async (sql: string, r: { startUtc: string; endUtc: string }) => {
    const x = await db.prepare(sql).bind(...posIds, r.startUtc, r.endUtc).first<{ n: number; net: number }>();
    return { orders: Number(x?.n ?? 0), net: Number(x?.net ?? 0) };
  };
  const raw = (extra: string, r: { startUtc: string; endUtc: string }) => one(`SELECT COUNT(*) AS n, COALESCE(SUM(${NET}),0) AS net FROM raw_pos_orders WHERE ${base}${extra}`, r);
  const MKT = ` AND NULLIF(TRIM(marketer_id),'') IS NOT NULL AND marketer_id IN ${MKT_STAFF}`;
  const mkt = (r: { startUtc: string; endUtc: string }) => one(`SELECT COUNT(*) AS n, COALESCE(SUM(${NET}),0) AS net FROM raw_pos_orders WHERE pos_id IN (${ph}) AND created_at>=? AND created_at<? AND first_confirmed_at IS NOT NULL AND ${mktClosedStatus('status_code')}${MKT}`, r);
  const sale = teamFilter('seller_id', 'sale'), cskh = teamFilter('seller_id', 'cskh');
  return {
    total: await raw(countedFilter('seller_id'), cur), prevTotal: await raw(countedFilter('seller_id'), prev),
    teams: [
      { key: 'sale', current: await raw(sale, cur), previous: await raw(sale, prev) },
      { key: 'cskh', current: await raw(cskh, cur), previous: await raw(cskh, prev) },
      { key: 'mkt', current: await mkt(cur), previous: await mkt(prev) },
    ],
  };
}

void test('Điều hành tiến độ tháng: đọc sổ ngày đủ ra đúng số cách cũ (có và chưa có sổ Số MKT)', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const { db, raw } = await demoWorld(DAYS, NOW);
  try {
    for (const ready of [false, true]) {
      if (ready) {
        raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(MKT_READY_KEY, String(MKT_EPOCH), new Date(NOW).toISOString());
        mock.timers.tick(61000); // quên cờ nhớ 60 giây
      }
      for (const posIds of [ALL, [ALL[1]]]) {
        const got = await execReport(posIds, '');
        const want = await oldWay(db, posIds);
        assert.ok(got.prevCutoff, 'tháng trước phải cắt giờ');
        assert.ok(want.prevTotal.orders > 0 && want.total.orders > 0, 'thế giới ảo phải có đơn');
        if (posIds === ALL) for (const t of want.teams) assert.ok(t.current.orders > 0 && t.previous.orders > 0, `phải có đơn ${t.key}`);
        assert.deepEqual(got.total, want.total, `tổng ${ready}`);
        assert.deepEqual(got.prevTotal, want.prevTotal, `tổng tháng trước ${ready}`);
        assert.deepEqual(got.teams.map((t) => ({ key: t.key, current: t.current, previous: t.previous })), want.teams, `bộ phận, sổ MKT ${ready}, ${posIds.length} POS`);
      }
    }
  } finally { raw.close(); mock.timers.reset(); }
});

void test('Điều hành tiến độ tháng: tháng đã qua (không cắt giờ) không đọc đơn gốc', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const { db, raw } = await demoWorld(DAYS, NOW);
  try {
    raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(MKT_READY_KEY, String(MKT_EPOCH), new Date(NOW).toISOString());
    mock.timers.tick(61000);
    const seen: string[] = [];
    const prepare = db.prepare.bind(db);
    db.prepare = ((sql: string) => { seen.push(sql); return prepare(sql); }) as typeof db.prepare;
    const got = await execReport(ALL, '2026-10');
    db.prepare = prepare;
    assert.equal(got.prevCutoff, null);
    assert.equal(got.month, '2026-10');
    assert.deepEqual(seen.filter((s) => s.includes('raw_pos_orders') && !s.includes('WITH')), []);
  } finally { raw.close(); mock.timers.reset(); }
});
