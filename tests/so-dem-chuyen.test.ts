// Sổ đêm (06/12/2026): báo cáo chuyển sang đọc bảng theo ngày phải ra ĐÚNG số như đọc đơn gốc, trên bộ số ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { markRevenueReady } from './support/revenue-ready';
import { POS } from '../lib/shared/report-model';
import { vnRangeUtc } from '../lib/shared/report-time';
import { closedTrendFromRaw, closedTrendFromStats, closedTrendWhere } from '../lib/reports/trends-report';

const DAYS = ['2026-12-01', '2026-12-02', '2026-12-03'];
const NOW = Date.parse('2026-12-04T03:00:00Z');
type R = { day: string; seller_id: string | null; team: string; sent: number; ret: number; counted: number; n: number; net: number };
const norm = (rows: R[]) => rows.map((r) => `${r.day}|${r.seller_id ?? '∅'}|${r.team}|${r.sent}|${r.ret}|${r.counted}|${Number(r.n)}|${Math.round(Number(r.net))}`).sort();

void test('Xu hướng 10 tuần: đơn chốt theo ngày × người đọc stats_daily ra đúng số như đơn gốc', async () => {
  const { raw, db } = await demoWorld(DAYS, NOW);
  try {
    const all = POS.map((p) => p.id), some = all.slice(0, 2);
    for (const posIds of [all, some]) {
      const { startUtc, endUtc } = vnRangeUtc(DAYS[0], DAYS.at(-1)!);
      const before = (await closedTrendFromRaw(db, closedTrendWhere(posIds, 'all'), [...posIds, startUtc, endUtc], true).all<R>()).results;
      assert.ok(before.length > 0, 'bộ số ảo có đơn chốt');
      markRevenueReady(raw);
      const after = (await closedTrendFromStats(db, posIds, DAYS[0], DAYS.at(-1)!).all<R>()).results;
      assert.deepEqual(norm(after), norm(before));
    }
    // Đúng là đọc bảng: xoá đơn gốc vẫn ra số cũ.
    const before = norm((await closedTrendFromStats(db, POS.map((p) => p.id), DAYS[0], DAYS.at(-1)!).all<R>()).results);
    raw.exec('DELETE FROM raw_pos_orders');
    assert.deepEqual(norm((await closedTrendFromStats(db, POS.map((p) => p.id), DAYS[0], DAYS.at(-1)!).all<R>()).results), before);
  } finally { raw.close(); }
});

void test('So nhân viên cùng kỳ: ngày đã trọn đọc stats_daily ra đúng số như đơn gốc (Sale, CSKH, chọn vài người)', async () => {
  const { staffCompareBody } = await import('../lib/reports/staff-compare-report');
  const { raw, db } = await demoWorld(DAYS, NOW);
  try {
    const all = POS.map((p) => p.id);
    const cases = [
      { team: 'sale', q: '' }, { team: 'cskh', q: '' }, { team: 'all', q: '' },
      { team: 'all', q: 'by=care' }, { team: 'all', q: 'tag=Khach%20moi' }, { team: 'sale', q: 'status=delivered' },
    ] as const;
    const run = (c: (typeof cases)[number]) => staffCompareBody(new URLSearchParams(c.q), DAYS[1], DAYS[2], 'previous', { start: DAYS[0], end: DAYS[1] }, all, db, c.team, null);
    const before = await Promise.all(cases.map(run));
    markRevenueReady(raw);
    const after = await Promise.all(cases.map(run));
    for (const [i, c] of cases.entries()) assert.equal(after[i], before[i], `${c.team} ${c.q}`);
    assert.ok(JSON.parse(before[0]).staff.length > 0, 'bộ số ảo có nhân viên');
    // Đúng là đọc bảng: xoá đơn gốc thì cách mặc định (ngày đã trọn) vẫn ra số cũ.
    raw.exec('DELETE FROM raw_pos_orders');
    assert.equal(await run(cases[0]), before[0]);
  } finally { raw.close(); }
});

void test('Số lượng SP theo người (KPI thêm, Zalo): ngày trọn đọc stats_daily_seller_product ra đúng số như đơn gốc', async () => {
  const { SELLER_PRODUCT_READY_KEY, SELLER_PRODUCT_EPOCH } = await import('../lib/reports/stats');
  const { sellerQtySql, sellerProductQty, splitFullDays } = await import('../lib/reports/seller-product-qty');
  const { raw, db } = await demoWorld(DAYS, NOW);
  try {
    const all = POS.map((p) => p.id), some = all.slice(0, 2);
    const fromRaw = async (posIds: string[], a: string, b: string) => {
      const { sql, binds } = sellerQtySql(posIds, a, b);
      const out: Record<string, Record<string, number>> = {};
      for (const r of (await db.prepare(sql).bind(...binds).all<{ seller_id: string; line: string; qty: number }>()).results) (out[r.seller_id] ??= {})[r.line] = Number(r.qty);
      return out;
    };
    const full = vnRangeUtc(DAYS[0], DAYS.at(-1)!);
    // Kỳ lẻ giờ ở hai đầu: 01/12 17h VN tới 03/12 10h VN (phần lẻ đọc đơn gốc, 02/12 đọc sổ).
    const odd = { startUtc: '2026-12-01T10:00:00', endUtc: '2026-12-03T03:00:00' };
    const ranges = [full, odd];
    const before = [];
    for (const posIds of [all, some]) for (const r of ranges) before.push(await fromRaw(posIds, r.startUtc, r.endUtc));
    assert.ok(Object.keys(before[0]).length > 0, 'bộ số ảo có số lượng sản phẩm');
    raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
      .run(SELLER_PRODUCT_READY_KEY, String(SELLER_PRODUCT_EPOCH), '2026-01-01T00:00:00Z');
    const after = [];
    for (const posIds of [all, some]) for (const r of ranges) after.push(await sellerProductQty(db, posIds, r.startUtc, r.endUtc));
    assert.deepEqual(after, before);
    // Đúng là đọc sổ: kỳ trọn ngày, xoá đơn gốc vẫn ra số cũ.
    assert.deepEqual(splitFullDays(full.startUtc, full.endUtc, '2026-12-04'), { days: { fromDay: DAYS[0], toDay: DAYS[2] }, raw: [] });
    raw.exec('DELETE FROM raw_pos_order_items');
    assert.deepEqual(await sellerProductQty(db, all, full.startUtc, full.endUtc), before[0]);
  } finally { raw.close(); }
});

void test('Chia kỳ ra ngày trọn và phần lẻ: hôm nay và giờ cắt đọc đơn gốc', async () => {
  const { splitFullDays } = await import('../lib/reports/seller-product-qty');
  // 01/12 17h VN → 03/12 10h VN: 01/12 lẻ đầu, 02/12 trọn, 03/12 lẻ cuối.
  assert.deepEqual(splitFullDays('2026-12-01T10:00:00', '2026-12-03T03:00:00', '2026-12-10'), {
    days: { fromDay: '2026-12-02', toDay: '2026-12-02' }, raw: [['2026-12-01T10:00:00', '2026-12-01T17:00:00'], ['2026-12-02T17:00:00', '2026-12-03T03:00:00']],
  });
  // Kỳ có hôm nay: hôm nay đọc đơn gốc.
  assert.deepEqual(splitFullDays('2026-11-30T17:00:00Z', '2026-12-04T17:00:00', '2026-12-04'), {
    days: { fromDay: '2026-12-01', toDay: '2026-12-03' }, raw: [['2026-12-03T17:00:00', '2026-12-04T17:00:00']],
  });
  // Chỉ hôm nay: không ngày trọn nào.
  assert.deepEqual(splitFullDays('2026-12-03T17:00:00', '2026-12-04T17:00:00', '2026-12-04'), { days: null, raw: [['2026-12-03T17:00:00', '2026-12-04T17:00:00']] });
});
