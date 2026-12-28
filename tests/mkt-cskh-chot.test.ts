import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs } from './support/session';
import type { ChotLine, MktCskhChot } from '../lib/reports/mkt-cskh-chot';
import type { CellResult } from '../lib/reports/mkt-cell-orders';

type Agg = { orders: number; net: number; cskhOrders: number; cskhNet: number; newOrders: number; newNet: number };
type Report = { stageSummary: Record<string, Agg>; byMarketer: { marketerId: string; stageMetrics: Record<string, Agg> }[]; byTeam: { marketingTeamId: string; stageMetrics: Record<string, Agg> }[] };
const NUMS = ['orders', 'net', 'cskhOrders', 'cskhNet', 'saleOrders', 'saleNet', 'otherOrders', 'otherNet'] as const;

void test('Đơn MKT do CSKH chốt: khớp trang Marketing ở tổng, team, marketer; bấm số ra đúng danh sách đơn', async () => {
  const { raw } = await demoWorld(['2026-10-15', '2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  await loginAs(raw, 'owner');
  // Một đơn đổi sang người bán không thuộc Sale lẫn CSKH; một món đánh dấu quà tặng.
  const mkt = raw.prepare("SELECT o.id FROM raw_pos_orders o JOIN pos_users u ON u.user_id=o.marketer_id WHERE o.first_confirmed_at IS NOT NULL AND o.status_code NOT IN (0,17,7) AND o.created_at>='2026-10-15T00:00:00' ORDER BY o.id LIMIT 2").all() as { id: string }[];
  raw.prepare("UPDATE raw_pos_orders SET seller_id='nguoi-la' WHERE id=?").run(mkt[0].id);
  raw.prepare('UPDATE raw_pos_order_items SET is_bonus=1 WHERE order_id=?').run(mkt[1].id);
  const REPORT = (await import('../app/api/reports/marketing/route')).GET;
  const CSKH = (await import('../app/api/reports/marketing/cskh/route')).GET;
  const DON = (await import('../app/api/reports/marketing/don/route')).GET;
  for (const basis of ['created', 'confirmed']) {
    const params = new URLSearchParams({ start: '2026-10-15', end: '2026-10-16', basis });
    const rep = await (await REPORT(new Request(`http://local/api/reports/marketing?${params}&team=all`))).json() as Report;
    const res = await CSKH(new Request(`http://local/api/reports/marketing/cskh?${params}`));
    assert.equal(res.status, 200);
    const d = await res.json() as MktCskhChot;
    assert.equal(d.limited, false);
    const same = (l: ChotLine, a: Agg, what: string) => assert.deepEqual(
      [l.orders, l.net, l.cskhOrders, l.cskhNet, l.saleOrders, l.saleNet], [a.orders, a.net, a.cskhOrders, a.cskhNet, a.newOrders, a.newNet], `${basis} ${what}`);
    same(d.total!, rep.stageSummary.confirmed, 'tổng');
    assert.ok(d.total!.cskhOrders > 0 && d.total!.saleOrders > 0, 'dữ liệu ảo có đơn MKT do CSKH và do Sale chốt');
    for (const l of d.marketers) same(l, rep.byMarketer.find((m) => m.marketerId === l.id)!.stageMetrics.confirmed, l.row);
    for (const l of d.teams) same(l, rep.byTeam.find((t) => t.marketingTeamId === l.id)!.stageMetrics.confirmed, l.row);
    for (const k of NUMS) {
      assert.equal(d.marketers.reduce((a, l) => a + l[k], 0), d.total![k], `marketer cộng lại ${k}`);
      assert.equal(d.teams.reduce((a, l) => a + l[k], 0), d.total![k], `team cộng lại ${k}`);
    }
    for (const l of [d.total!, ...d.teams, ...d.marketers]) {
      assert.equal(l.cskhOrders + l.saleOrders + l.otherOrders, l.orders);
      assert.equal(l.cskhNet + l.saleNet + l.otherNet, l.net);
      assert.equal(l.cskhOrderRate, l.cskhOrders / l.orders * 100);
    }
    // Nút Sale / CSKH đầu trang và mốc của trang không làm lệch khối.
    for (const extra of ['team=cskh', 'team=sale', 'stage=delivered']) {
      const other = await (await CSKH(new Request(`http://local/api/reports/marketing/cskh?${params}&${extra}`))).json() as MktCskhChot;
      assert.deepEqual(other, d, extra);
    }
    const don = async (cell: string, row: string, sp = '') => {
      const q = new URLSearchParams(params); q.set('cell', cell); q.set('row', row); q.set('team', 'cskh'); if (sp) q.set('sp', sp);
      const r = await DON(new Request(`http://local/api/reports/marketing/don?${q}`));
      assert.equal(r.status, 200);
      return await r.json() as CellResult;
    };
    for (const l of [d.total!, ...d.teams, ...d.marketers.slice(0, 4)]) for (const [cell, n, v] of [['chot', l.orders, l.net], ['chotCskh', l.cskhOrders, l.cskhNet], ['chotSale', l.saleOrders, l.saleNet], ['chotKhac', l.otherOrders, l.otherNet]] as const) {
      const r = await don(cell, l.row);
      assert.deepEqual([r.count, r.money], [n, v], `${basis} ${l.row} ${cell}`);
    }
    assert.ok(d.products.length > 0);
    for (const x of d.products.slice(0, 5)) {
      assert.equal((await don('chot', 'all', x.key)).count, x.orders, x.key);
      assert.equal((await don('chotCskh', 'all', x.key)).count, x.cskhOrders, x.key);
      assert.ok(x.cskhOrders <= x.orders && x.orders <= d.total!.orders);
    }
    if (d.gifts) assert.equal((await don('chot', 'all', 'qua')).count, d.gifts.orders);
    // Bảng sản phẩm của một marketer: chỉ đổi sản phẩm, các dòng khác giữ nguyên.
    const m = d.marketers[0];
    const one = await (await CSKH(new Request(`http://local/api/reports/marketing/cskh?${params}&row=${encodeURIComponent(m.row)}`))).json() as MktCskhChot;
    assert.deepEqual([one.total, one.teams, one.marketers], [d.total, d.teams, d.marketers]);
    assert.ok(one.products.every((x) => x.orders <= m.orders));
    assert.equal((await don('chot', m.row, one.products[0].key)).count, one.products[0].orders);
  }
  const all = await (await CSKH(new Request('http://local/api/reports/marketing/cskh?start=2026-10-15&end=2026-10-16'))).json() as MktCskhChot;
  assert.equal(all.basis, 'created');
  for (const q of ['start=2026-10-16&end=2026-10-15', "start=2026-10-15&end=2026-10-16&row=m:'x", 'start=2026-10-15&end=2026-10-16&posIds=la']) assert.equal((await CSKH(new Request(`http://local/api/reports/marketing/cskh?${q}`))).status, 400, q);
  assert.equal((await DON(new Request('http://local/api/reports/marketing/don?start=2026-10-15&end=2026-10-16&cell=chot&sp=x'))).status, 400);
});

void test('Đơn MKT do CSKH chốt: người bán khác, quà tặng để riêng; hai nguồn đọc cùng số; tài khoản một bộ phận không có số', async () => {
  const { raw } = await demoWorld(['2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  await loginAs(raw, 'owner');
  const { mktCskhChot, seesOneSide, isSpKey } = await import('../lib/reports/mkt-cskh-chot');
  const { RAW_SOURCE, SLIM_SOURCE } = await import('../lib/reports/mkt-source');
  const { ensureSlimSchema, SLIM_ITEM_INSERT, SLIM_ORDER_INSERT } = await import('../lib/reports/mkt-slim');
  const { POS } = await import('../lib/shared/report-model');
  const pos = POS.map((x) => x.id), day = '2026-10-16', owner = { team: 'all' as const };
  const run = (src = RAW_SOURCE, user: Parameters<typeof mktCskhChot>[0] = owner) => mktCskhChot(user, new URLSearchParams(), pos, day, day, null, 'all', src);
  const before = (await run())!;
  const { mktCellOrders } = await import('../lib/reports/mkt-cell-orders');
  const sale = (await mktCellOrders(new URLSearchParams(), pos, day, day, null, 'chotSale', 'all', 'confirmed'))!.orders[0];
  raw.prepare("UPDATE raw_pos_orders SET seller_id='nguoi-la' WHERE id=?").run(sale.id);
  raw.prepare('UPDATE raw_pos_order_items SET is_bonus=1 WHERE order_id=?').run(sale.id);
  const after = (await run())!;
  assert.equal(after.total!.orders, before.total!.orders);
  assert.equal(after.total!.saleOrders, before.total!.saleOrders - 1);
  assert.equal(after.total!.otherOrders, before.total!.otherOrders + 1);
  assert.equal(after.total!.cskhOrders, before.total!.cskhOrders);
  assert.ok(after.gifts!.orders >= 1);
  assert.ok(!after.products.some((x) => x.key === 'qua'));

  const { env } = await import('cloudflare:workers');
  await ensureSlimSchema((env as { DB: D1Database }).DB);
  raw.exec(`${SLIM_ORDER_INSERT} FROM raw_pos_orders o WHERE NULLIF(TRIM(o.marketer_id),'') IS NOT NULL`);
  raw.exec(`${SLIM_ITEM_INSERT} FROM raw_pos_order_items i JOIN mkt_orders_slim s ON s.id=i.order_id`);
  assert.deepEqual(await run(SLIM_SOURCE), after);

  const limited = (await run(RAW_SOURCE, { team: 'sale' }))!;
  assert.deepEqual([limited.limited, limited.total, limited.marketers.length, limited.products.length], [true, null, 0, 0]);
  assert.equal(seesOneSide(owner), false);
  assert.ok(isSpKey('GEN') && isSpKey('qua') && isSpKey('n:Tên mới') && !isSpKey('toString') && !isSpKey('n:'));
});
