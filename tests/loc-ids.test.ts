// Bộ lọc Bao gồm / Loại trừ xét một lần (31/12/2026): số phải y như xét bộ lọc ở từng câu, cả kỳ so sánh, cả phạm vi team, cả khi JSON gốc hỏng.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { d1, demoWorld } from './support/d1-sqlite';
import { EMPTY_ORDER_FILTERS } from '../lib/pancake/order-segments';
import { customer360 } from '../lib/reports/customer360';
import { buildCustomerStatsMonth } from '../lib/reports/customer-stats';
import { lensOrders } from '../lib/reports/lens-orders';
import { thuHepLens } from '../lib/reports/loc-ids';
import { lensSegmentCards } from '../lib/reports/overview-api';
import { CARRIERS, carrierKeyLike, carrierKeySql, type LocRule } from '../lib/shared/loc-filter';
import { POS } from '../lib/shared/report-model';
import { withLocLens } from '../lib/shared/scope-filter';
import { withSegLens } from '../lib/shared/seg-lens';

const DAYS = ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'];

void test('mọi loại luật: số khớp từng ô với cách xét bộ lọc ở từng câu', { timeout: 300000 }, async () => {
  const { raw } = await demoWorld(DAYS, Date.parse('2026-12-08T09:00:00.000Z'));
  try {
    const hang = ['Viettel Post', 'SPX Express', 'J&T', 'Giao hàng nhanh GHN', 'GHTK', 'Hãng lạ'];
    const ghi = raw.prepare('INSERT INTO raw_pos_order_json (id,raw_json) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET raw_json=excluded.raw_json');
    raw.prepare('SELECT id FROM raw_pos_orders ORDER BY id').all().forEach((r, i) => ghi.run(String(r.id), i % 9 === 0 ? '{hỏng' : JSON.stringify(i % 2 ? { partner: { partner_name: hang[i % 6] } } : { partner_name: hang[(i / 2) % 6] })));
    const S = raw.prepare("SELECT seller_id AS id FROM raw_pos_orders o JOIN pos_users u ON u.user_id=o.seller_id AND u.pos_id=o.pos_id WHERE u.name LIKE '% SALE' GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 2").all().map((r) => String(r.id));
    const goc = { posIds: [], start: '2026-12-07', end: '2026-12-08', compare: 'previous' as const, filters: EMPTY_ORDER_FILTERS };
    const bo: LocRule[][] = [
      [{ f: 'status', m: 'out', v: ['6'] }, { f: 'carrier', m: 'in', v: ['GHN'] }], [{ f: 'carrier', m: 'out', v: ['GHN', 'VTP'] }],
      [{ f: 'product', m: 'in', v: ['GEN', 'FLO'] }], [{ f: 'marketer', m: 'out', v: ['__none'] }, { f: 'staff', m: 'in', v: S }],
    ];
    let coDon = 0;
    for (const [i, rules] of bo.entries()) for (const team of ['sale', 'cskh', 'all'] as const) for (const pham of ['', `&wscope=${S.map((x) => `ng_${x}`).join(',')}`]) {
      const { loc, ...cu } = withLocLens(null, rules)!;
      const [a, b] = await withSegLens(new URL(`https://x/?start=2026-12-07&end=2026-12-08&team=${team}${pham}`), async () => {
        const moi = await thuHepLens(d1(raw), { ...cu, loc }, { ...goc, team });
        assert.match(moi.rawSql!, /rowid IN/);
        return [await lensOrders(d1(raw), { ...goc, team, employeeIds: i === 1 ? [] : undefined }, { ...cu, loc }), await lensOrders(d1(raw), { ...goc, team, employeeIds: i === 1 ? [] : undefined }, cu)];
      });
      assert.deepEqual({ ...a, generatedAt: '' }, { ...b, generatedAt: '' }, `${i} ${team} ${pham}`);
      coDon += a.current.total.orders + (a.compare?.total.orders ?? 0);
    }
    assert.ok(coDon > 100);
    // Khối thẻ: bảy báo cáo dùng chung phần "mọi sản phẩm" vẫn ra đúng số của từng báo cáo gọi riêng.
    const lens = withLocLens(null, bo[1])!, o = { ...goc, posIds: [POS[0].id], team: 'sale' as const };
    const the = await lensSegmentCards(d1(raw), o, lens);
    for (const c of the.cards) {
      const rieng = await lensOrders(d1(raw), { ...o, filters: { ...EMPTY_ORDER_FILTERS, productSegment: c.key } }, { ...lens, loc: undefined });
      assert.equal(c.current.total.closedNet, rieng.current.total.closedNet, c.key);
    }
  } finally { raw.close(); }
});

void test('chuẩn hoá tên hãng trong máy chủ y như trong SQL', async () => {
  const { raw } = await demoWorld([], Date.parse('2026-12-08T09:00:00.000Z'));
  try {
    for (const ten of ['', 'VTP', 'Viettel Post', 'xvtp', 'SHOPEE xpress', 'spx', 'J & T', 'JT', 'j&t express', 'Giao Hàng Nhanh', 'GIAO HÀNG NHANH', 'giao hang nhanh', 'ghn', 'Giao hàng tiết kiệm', 'TIẾT KIỆM', 'Tiet Kiem', 'GHTK', 'Best'])
      assert.equal(carrierKeyLike(ten), (raw.prepare(`WITH t(x) AS (SELECT ?) SELECT ${carrierKeySql('x')} AS k FROM t`).get(ten) as { k: string }).k, ten);
    assert.ok(CARRIERS.includes(carrierKeyLike('')));
  } finally { raw.close(); }
});

void test('Khách 360 của Leader, Mentor: tổng và danh sách tới hạn chỉ đếm khách người trong team giữ', async () => {
  const { raw, db } = await demoWorld(DAYS, Date.parse('2026-12-08T09:00:00.000Z'));
  try {
    for (const p of POS) await buildCustomerStatsMonth(db, p.id, '2026-12');
    raw.exec("UPDATE customer_stats SET success_orders=2, first_success_at='2026-10-30T03:00:00', last_success_at='2026-11-18T03:00:00'");
    const ai = raw.prepare("SELECT seller_id AS id FROM customer_stats WHERE seller_id<>'' GROUP BY 1 ORDER BY COUNT(*) DESC, 1 LIMIT 2").all().map((r) => String(r.id));
    const posIds = POS.map((p) => p.id), team = await customer360(db, { posIds, scope: ai.map((x) => `ng_${x}`) }, '2026-12-08'), het = await customer360(db, { posIds }, '2026-12-08');
    const n = Number(raw.prepare(`SELECT COUNT(DISTINCT phone) AS n FROM customer_stats WHERE seller_id IN ('${ai.join("','")}')`).get()?.n);
    assert.ok(n > 0 && team.dueTotal === n && het.dueTotal! > n, JSON.stringify([n, team.dueTotal, het.dueTotal]));
    assert.equal(team.total.unique, n);
    assert.equal((await customer360(db, { posIds, scope: [] }, '2026-12-08')).due.length, 0, 'chưa có ai trong phạm vi thì trống');
  } finally { raw.close(); }
});
