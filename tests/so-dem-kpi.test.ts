// Sổ đêm (06/12/2026): cột KPI ngày ever_closed_* của stats_daily (đơn đã từng chốt, kể cả hủy / hoàn, bỏ đơn xoá, theo ngày tạo đơn).
// KPI ngày và chia mục tiêu POS đọc cột này phải ra ĐÚNG số như đọc đơn gốc, trên bộ số ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { POS } from '../lib/shared/report-model';
import { addDays, todayVn, vnRangeUtc } from '../lib/shared/report-time';
import { KPI_EPOCH, KPI_READY_KEY, fillEverClosedMonth, resetKpiReadyMemo } from '../lib/reports/stats';

const setReady = (raw: { prepare: (s: string) => { run: (...a: string[]) => unknown } }, on: boolean) => {
  raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
    .run(KPI_READY_KEY, on ? String(KPI_EPOCH) : '0', '2026-01-01T00:00:00Z');
  resetKpiReadyMemo();
};

void test('KPI ngày: đầu tháng tới hôm qua đọc cột KPI của stats_daily, hôm nay đọc đơn gốc, ra đúng số cũ', async (t) => {
  // Giờ cố định giữa tháng: chạy thật vào ngày 1 thì tháng mới có một ngày, số ảo chưa có doanh thu.
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-20T09:00:00.000Z') });
  const { kpiDayReport } = await import('../lib/kpi/kpi-day-report');
  const today = todayVn();
  const month = today.slice(0, 7);
  // Vài ngày trong tháng này và hôm nay (đầu tháng thì chỉ có hôm nay).
  const days = [addDays(today, -3), addDays(today, -2), addDays(today, -1), today].filter((d) => d.startsWith(month));
  const { raw, db } = await demoWorld(days, Date.now());
  try {
    const all = POS.map((p) => p.id);
    for (const posIds of [all, all.slice(0, 2)]) {
      setReady(raw, false);
      const before = await kpiDayReport(posIds);
      assert.ok(before.depts.sale.byPos.some((r) => r.achieved > 0) || before.depts.cskh.byPos.some((r) => r.achieved > 0), 'bộ số ảo có doanh thu');
      setReady(raw, true);
      assert.deepEqual(await kpiDayReport(posIds), before);
    }
    // Cột đã đúng từ lượt dựng stats: điền tháng không ghi gì; xoá cột rồi điền lại thì ra đúng số cũ.
    setReady(raw, false);
    const before = await kpiDayReport(all);
    for (const p of all) assert.equal(await fillEverClosedMonth(db, p, month), 0);
    raw.exec('UPDATE stats_daily SET ever_closed_orders=0, ever_closed_net=0');
    let writes = 0;
    for (const p of all) writes += await fillEverClosedMonth(db, p, month);
    assert.ok(writes > 0);
    setReady(raw, true);
    assert.deepEqual(await kpiDayReport(all), before);
  } finally { raw.close(); }
});

void test('Chia mục tiêu POS: doanh thu tháng trước theo người × POS đọc cột KPI ra đúng số như đơn gốc', async () => {
  const { prevMonthNet } = await import('../lib/kpi/goal-share');
  const days = ['2026-11-28', '2026-11-29', '2026-11-30'];
  const { raw, db } = await demoWorld(days, Date.parse('2026-12-01T03:00:00Z'));
  try {
    const { startUtc, endUtc } = vnRangeUtc('2026-11-01', '2026-11-30');
    const norm = (r: { results: { s: string; pos: string; net: number }[] }) => r.results.map((x) => `${x.s}|${x.pos}|${Math.round(Number(x.net))}`).sort();
    setReady(raw, false);
    const before = norm(await prevMonthNet(db, '2026-11', startUtc, endUtc));
    assert.ok(before.length > 0, 'bộ số ảo có đơn chốt tháng trước');
    setReady(raw, true);
    assert.deepEqual(norm(await prevMonthNet(db, '2026-11', startUtc, endUtc)), before);
    // Đúng là đọc bảng: xoá đơn gốc vẫn ra số cũ.
    raw.exec('DELETE FROM raw_pos_orders');
    assert.deepEqual(norm(await prevMonthNet(db, '2026-11', startUtc, endUtc)), before);
  } finally { raw.close(); }
});
