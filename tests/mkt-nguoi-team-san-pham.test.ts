import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spKhSql } from '../lib/shared/san-pham-chung';
import type { CellResult } from '../lib/reports/mkt-cell-orders';
import type { MktCskhChot } from '../lib/reports/mkt-cskh-chot';
import { demoWorld } from './support/d1-sqlite';
import { loginAs } from './support/session';

type Team = { id: string; name: string; memberIds: string[] };
type Report = { summary: Record<string, number>; byMarketer: { marketerId: string }[] };
type So = { current: Record<string, number> };
const DAYS = ['2026-10-15', '2026-10-16'];
const RANGE = `start=${DAYS[0]}&end=${DAYS[1]}`;
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.01, `${what}: ${a} khác ${b}`);

async function world() {
  const { raw } = await demoWorld(DAYS, Date.parse('2026-10-17T03:00:00Z'));
  await loginAs(raw, 'owner');
  const h = {
    report: (await import('../app/api/reports/marketing/route')).GET, cskh: (await import('../app/api/reports/marketing/cskh/route')).GET,
    don: (await import('../app/api/reports/marketing/don/route')).GET, so: (await import('../app/api/marketing/analytics/route')).GET,
  };
  const get = async <T>(k: keyof typeof h, q: string) => {
    const r = await h[k](new Request(`http://local/api/${k}?${RANGE}&${q}`));
    assert.equal(r.status, 200, `${k} ${q}`);
    return await r.json() as T;
  };
  return { raw, get };
}

void test('Đơn MKT do CSKH chốt: số lượng, tiền hàng từng sản phẩm bằng cộng tay các món trong danh sách đơn khi bấm vào số', async () => {
  const { raw, get } = await world();
  // Vài món quà và món số lượng 0: không được lẫn vào số lượng, tiền của sản phẩm.
  const items = raw.prepare('SELECT rowid AS r FROM raw_pos_order_items ORDER BY rowid LIMIT 40').all() as { r: number }[];
  items.forEach((x, i) => { if (i % 5 === 0) raw.prepare('UPDATE raw_pos_order_items SET is_bonus=1 WHERE rowid=?').run(x.r); if (i % 7 === 3) raw.prepare('UPDATE raw_pos_order_items SET quantity=0 WHERE rowid=?').run(x.r); });
  const cong = raw.prepare(`SELECT COALESCE(${spKhSql('name')},'n:'||TRIM(name)) AS k, quantity AS q, line_total AS t, is_bonus AS b, name FROM raw_pos_order_items WHERE order_id=?`);
  for (const basis of ['created', 'confirmed']) {
    const marketer = (await get<MktCskhChot>('cskh', `basis=${basis}`)).marketers[0].id;
    for (const loc of ['', `&marketerId=${encodeURIComponent(marketer)}`]) {
      const d = await get<MktCskhChot>('cskh', `basis=${basis}${loc}`);
      assert.ok(d.products.some((x) => x.cskhQuantity > 0 && x.cskhQuantity < x.quantity), 'dữ liệu ảo có sản phẩm cả hai bên bán');
      for (const sp of d.products) for (const [cell, q, t] of [['chot', sp.quantity, sp.lineTotal], ['chotCskh', sp.cskhQuantity, sp.cskhLineTotal]] as const) {
        const list = await get<CellResult>('don', `basis=${basis}${loc}&cell=${cell}&row=all&sp=${encodeURIComponent(sp.key)}`);
        assert.equal(list.truncated, false);
        const mon = list.orders.flatMap((o) => cong.all(o.id) as { k: string; q: number; t: number; b: number; name: string }[])
          .filter((x) => x.k === sp.key && !x.b && x.q > 0 && !x.name.trim().toLowerCase().startsWith('quà tặng'));
        near(mon.reduce((a, x) => a + x.q, 0), q, `${basis}${loc} ${sp.name} ${cell} số lượng`);
        near(mon.reduce((a, x) => a + x.t, 0), t, `${basis}${loc} ${sp.name} ${cell} tiền hàng`);
      }
    }
  }
});

void test('Trang Marketing: xem lần lượt từng người của một team rồi cộng lại bằng đúng số khi xem cả team', async () => {
  const { raw, get } = await world();
  const { mktTeams } = await import('../lib/teams/mkt-teams-source'), { env } = await import('cloudflare:workers');
  const teams = (await mktTeams(env.DB)).teams as Team[];
  assert.ok(teams.some((t) => t.memberIds.length > 1), 'dữ liệu ảo có team nhiều người');
  // Bộ số ảo chưa có chi phí quảng cáo: gọi một lần cho bảng có sẵn rồi thêm, mỗi người một số khác nhau.
  await get<So>('so', '');
  const chi = raw.prepare('INSERT INTO ad_costs (id,day,marketer_id,amount,campaign,created_at,updated_at) VALUES (?,?,?,?,?,?,?)');
  teams.flatMap((t) => t.memberIds).forEach((id, i) => DAYS.forEach((day, j) => chi.run(`c${i}-${j}`, day, id, 100_000 * (i + 1) + 7_000 * j, 'Mẫu', day, day)));
  let coDon = 0;
  for (const t of teams) {
    const team = encodeURIComponent(t.id);
    const mot = async <T>(k: 'report' | 'cskh' | 'so', extra: string) => Promise.all(t.memberIds.map((id) => get<T>(k, `${extra}marketerId=${encodeURIComponent(id)}`)));
    const all = await get<Report>('report', `mktTeam=${team}`), each = await mot<Report>('report', '');
    // Số điện thoại không cộng: một khách ở hai marketer là một số của team.
    for (const k of ['createdOrders', 'confirmedOrders', 'orders', 'net', 'shippedOrders', 'deliveredOrders', 'returnedOrders', 'cancelledOrders']) near(each.reduce((a, x) => a + x.summary[k], 0), all.summary[k], `${t.name} ${k}`);
    const cAll = await get<MktCskhChot>('cskh', `mktTeam=${team}`), cEach = await mot<MktCskhChot>('cskh', '');
    for (const k of ['orders', 'net', 'cskhOrders', 'cskhNet', 'saleOrders', 'saleNet', 'otherOrders', 'otherNet'] as const) near(cEach.reduce((a, x) => a + x.total![k], 0), cAll.total![k], `${t.name} khối CSKH ${k}`);
    for (const sp of cAll.products) for (const k of ['orders', 'cskhOrders', 'quantity', 'cskhQuantity', 'lineTotal', 'cskhLineTotal'] as const) near(cEach.reduce((a, x) => a + (x.products.find((y) => y.key === sp.key)?.[k] ?? 0), 0), sp[k], `${t.name} ${sp.name} ${k}`);
    const sAll = await get<So>('so', `teamId=${team}`), sEach = await mot<So>('so', '');
    assert.ok(sAll.current.cost > 0, `${t.name} có chi phí`);
    for (const k of ['cost', 'net', 'newNet']) near(sEach.reduce((a, x) => a + x.current[k], 0), sAll.current[k], `${t.name} số chính ${k}`);
    if (all.summary.orders > 0) coDon++;
  }
  assert.ok(coDon > 0, 'có team có đơn để so');
});
