// Một tên chỉ còn một số (anh Vũ chọn 30/12/2026): "Từ Marketing" của CSKH chỉ tính đơn có ô Marketer ghi nhân viên MKT, "Số về" bỏ người sai hậu tố.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { loginAs } from './support/session';
import { ensureAdCostSchema, mktSummary, roasReport } from '../lib/ops/ad-costs';
import { mktSheetCheck } from '../lib/ops/mkt-sheet-check';
import { advisorLeadsQuery } from '../lib/bot/advisor';
import { mktAnalytics } from '../lib/reports/mkt-analytics';
import { mktTrend } from '../lib/reports/mkt-trend';
import { POS } from '../lib/shared/report-model';

const day = '2026-12-17', pos = POS[0].id, ky = { posIds: [pos], start: day, end: day };
const url = (path: string, p: Record<string, string> = {}) => new Request(`http://local${path}?${new URLSearchParams({ start: day, end: day, posIds: pos, ...p })}`);

/** Ô Marketer ghi: nhân viên MKT, người kho (không hậu tố), CSKH, Sale, mã lạ, trống, dấu cách. */
let chung: Awaited<ReturnType<typeof dung>> | null = null;
const world = async () => chung ??= await dung();
async function dung() {
  const { raw } = emptyDb();
  await ensureAdCostSchema();
  for (const [id, name, dept] of [['s1', 'NV A SALE', 'Sale'], ['c1', 'NV B CSKH', 'CSKH'], ['m1', 'NV C MKT', 'MKT'], ['m2', 'NV D MKT', 'MKT'], ['k1', 'NV E Kho', 'Kho']])
    raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,department,fetched_at) VALUES (?,?,?,?,?,?)').run(id, pos, id, name, dept, day);
  let n = 0;
  const don = (seller: string, m: string | null, net: number) => {
    const id = `d${++n}`;
    raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,seller_id,care_id,marketer_id,status_code,net_total,current_total,created_at,seller_assigned_at,first_closed_at,first_confirmed_at,fetched_at,tags_json,phone)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'[]',?)`).run(id, pos, 'x', id, seller, seller, m, 1, net, net, `${day}T02:00:00`, `${day}T02:00:00`, `${day}T03:00:00`, `${day}T03:00:00`, day, `090000${String(n).padStart(4, '0')}`);
  };
  for (const [m, net] of [['m1', 100], ['m2', 200], ['k1', 400], ['s1', 800], ['c1', 1600], ['ma-la', 3200], ['', 6400], ['  ', 12800], [null, 25600]] as const) don('c1', m, net);
  for (const m of ['m1', 'm1', 'm2', 'k1', 'k1', 'k1', 'c1', 'ma-la']) don('s1', m, 50);
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('marketing_teams',?,?)").run('[]', day);
  return raw;
}
type Tong = { closedOrders: number; closedNet: number; marketerId: string };

void test('CSKH: Từ Marketing và Tự upsell của Theo POS, trang CSKH, bộ lọc, trang nguồn đơn và danh sách đơn ra cùng một số', async () => {
  const raw = await world(); await loginAs(raw, 'owner');
  const theoPos = await (await (await import('../app/api/reports/sections/route')).GET(url('/api/reports/sections'))).json() as { cskh: Record<'self' | 'fromMkt', { orders: number; net: number }> };
  const tongQuan = (await import('../app/api/reports/overview/route')).GET;
  const cskh = await (await tongQuan(url('/api/reports/overview', { team: 'cskh', groupBy: 'day', compare: 'none' }))).json() as { origins: Tong[] };
  const cong = (rows: Tong[]) => rows.reduce((t, r) => ({ don: t.don + r.closedOrders, tien: t.tien + r.closedNet }), { don: 0, tien: 0 });
  assert.deepEqual(cong(cskh.origins.filter((r) => r.marketerId)), { don: 2, tien: 300 });
  assert.deepEqual(cong(cskh.origins.filter((r) => !r.marketerId)), { don: 7, tien: 50800 });
  assert.deepEqual(cskh.origins.map((r) => r.marketerId).sort(), ['', 'm1', 'm2'], 'người không thuộc MKT gộp vào một dòng Tự ups');
  assert.deepEqual([theoPos.cskh.fromMkt.orders, theoPos.cskh.fromMkt.net], [2, 300]);
  assert.deepEqual([theoPos.cskh.self.orders, theoPos.cskh.self.net], [7, 50800]);
  const nguon = await (await (await import('../app/api/reports/origin/route')).GET(url('/api/reports/origin', { sellerId: 'c1', origin: 'mkt' }))).json() as { staff: { self: number; selfNet: number; mkt: number; mktNet: number }[]; orders: unknown[] };
  assert.deepEqual([nguon.staff[0].mkt, nguon.staff[0].mktNet, nguon.staff[0].self, nguon.staff[0].selfNet], [2, 300, 7, 50800]);
  assert.equal(nguon.orders.length, 2, 'bấm số mở đúng danh sách');
  const donGoc = (await import('../app/api/raw/orders/route')).GET;
  for (const [orderOrigin, so] of [['mkt', 2], ['self', 7]] as const) {
    const loc = await (await tongQuan(url('/api/reports/overview', { team: 'cskh', groupBy: 'day', compare: 'none', orderOrigin }))).json() as { current: { total: { closedOrders: number } } };
    assert.equal(loc.current.total.closedOrders, so, `lọc ${orderOrigin}`);
    const ds = await (await donGoc(url('/api/raw/orders', { team: 'cskh', orderOrigin }))).json() as { orders: { orderOrigin: string }[]; marketers: { marketerId: string }[] };
    assert.equal(ds.orders.length, so); assert.ok(ds.orders.every((o) => o.orderOrigin === orderOrigin));
    assert.deepEqual(ds.marketers.map((m) => m.marketerId).sort(), ['m1', 'm2']);
  }
});

void test('Marketing: Số về ở ô đầu trang, xu hướng, Chi phí & ROAS, Tổng quan, so sheet, cố vấn bằng bảng Xếp hạng', async () => {
  const raw = await world(); await loginAs(raw, 'owner');
  const bang = await (await (await import('../app/api/reports/marketing/route')).GET(url('/api/reports/marketing', { basis: 'created', stage: 'confirmed' }))).json() as { byMarketer: { marketerId: string; createdNewPhones: number }[] };
  const xepHang = bang.byMarketer.reduce((t, r) => t + r.createdNewPhones, 0);
  assert.equal(xepHang, 3);
  const a = await mktAnalytics(ky);
  assert.equal(a.current.phones, xepHang);
  assert.equal(a.timeline.reduce((t, x) => t + x.phones, 0), xepHang);
  assert.deepEqual(a.people.map((p) => p.id).sort(), ['m1', 'm2']);
  assert.equal((await mktSummary(ky)).phones, xepHang);
  assert.equal((await roasReport(ky)).total.phones, xepHang);
  assert.equal((await mktSheetCheck(ky)).total.created.phones, xepHang);
  const xuHuong = await mktTrend({ ...ky, bucket: 'day' });
  assert.equal(xuHuong.rows.reduce((t, x) => t + x.phones, 0), xepHang);
  const q = advisorLeadsQuery([pos], day, day, '');
  assert.equal((raw.prepare(q.sql).all(...q.binds) as { n: number }[]).reduce((t, r) => t + r.n, 0), xepHang);
});
