import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { loginAs } from './support/session';
import { ensureAdCostSchema } from '../lib/ops/ad-costs';
import { mktAnalytics, receivedShare } from '../lib/reports/mkt-analytics';
import { detailAddsUp, mktCellDetail } from '../lib/shared/num-detail';
import { POS } from '../lib/shared/report-model';
import type { CellResult } from '../lib/reports/mkt-cell-orders';

// Cột "% CP / DT đã nhận" (anh Vũ 29/12/2026): chi phí ÷ DT New đã nhận của người có chi phí, cùng kỳ, POS, người với cột "% CP / DT chốt".
const day = '2026-12-17', pos = POS[0].id, ky = { posIds: [pos], start: day, end: day };
async function world() {
  const { raw } = emptyDb();
  await ensureAdCostSchema();
  for (const [id, name, dept] of [['s1', 'NV A SALE', 'Sale'], ['c1', 'NV B CSKH', 'CSKH'], ['m1', 'NV D MKT', 'MKT'], ['m2', 'NV E MKT', 'MKT'], ['m3', 'NV F MKT', 'MKT']])
    raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,department,fetched_at) VALUES (?,?,?,?,?,?)').run(id, pos, id, name, dept, day);
  // m1, m2 có chi phí; m3 không có chi phí nhưng có đơn đã nhận.
  for (const [m, tien] of [['m1', 300], ['m2', 100]] as const) raw.prepare('INSERT INTO ad_costs (id,day,marketer_id,amount,campaign,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').run(m, day, m, tien, 'A', day, day);
  const don = (id: string, m: string, seller: string, status: number, net: number) => raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,seller_id,marketer_id,status_code,net_total,current_total,created_at,first_confirmed_at,fetched_at,tags_json,phone)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'[]',?)`).run(id, pos, 'x', id, seller, m, status, net, net, `${day}T02:00:00`, `${day}T03:00:00`, day, `09${id.length}${id}`);
  don('o1', 'm1', 's1', 3, 1000); don('o2', 'm1', 's1', 16, 500); don('o3', 'm1', 's1', 2, 1500); don('o4', 'm1', 'c1', 3, 700); // đã nhận New của m1 = 1500
  don('o5', 'm2', 's1', 2, 800); don('o6', 'm3', 's1', 3, 9000);
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('marketing_teams',?,?)").run(JSON.stringify([]), day);
  return raw;
}

void test('% CP / DT đã nhận: dòng người, dòng tổng chỉ tính người có chi phí; cột cũ không đổi', async () => {
  const raw = await world(), a = await mktAnalytics(ky), m = (id: string) => a.people.find((p) => p.id === id)!;
  assert.equal(m('m1').coveredReceived, 1500); assert.equal(m('m1').costShareReceived, 0.2);
  assert.equal(m('m1').costShare, 0.1, 'cột cũ: 300 ÷ 3000');
  assert.equal(m('m2').costShareReceived, null, 'chưa đơn nào được nhận');
  assert.equal(m('m3').costShareReceived, null, 'không có chi phí');
  assert.equal(a.current.coveredReceived, 1500, 'không tính 9000 của người không có chi phí');
  assert.equal(a.current.costShareReceived, 400 / 1500);
  assert.equal(a.current.costShare, 400 / 3800);
  const chung = a.teams[0];
  assert.equal(chung.costShareReceived, 400 / 1500);
  assert.equal((await mktAnalytics({ ...ky, team: 'cskh' })).current.costShareReceived, null, 'nút CSKH để trống như cột cũ');
  raw.close();
});

void test('% CP / DT đã nhận: danh sách mở ra cộng đúng bằng mẫu số; mã lạ bị từ chối', async () => {
  const raw = await world(); await loginAs(raw, 'owner');
  const { GET } = await import('../app/api/reports/marketing/don/route');
  const goi = (row: string, nguoi = '') => GET(new Request(`http://local/api/reports/marketing/don?${new URLSearchParams({ start: day, end: day, posIds: pos, basis: 'created', stage: 'confirmed', cell: 'dtNhan', cellStage: 'confirmed', row, ...(nguoi ? { nguoi } : {}) })}`));
  const so = async (row: string, nguoi = '') => (await (await goi(row, nguoi)).json() as CellResult).money;
  assert.equal(await so('m:m1'), 1500);
  assert.equal(await so('all', 'm1,m2'), 1500);
  assert.equal(await so('all'), 10500, 'không gửi danh sách người thì như cũ');
  assert.equal((await goi('all', "m1,x' OR 1")).status, 400);
  raw.close();
});

void test('% CP / DT đã nhận: khung rê chuột chia ra đúng, chia 0 để trống', () => {
  const goc = { orders: 0, phones: 0, closed: 0, net: 0, newOrders: 0, cskhOrders: 0, cskhNet: 0, otherNet: 0, newCancelled: 0 };
  assert.deepEqual(receivedShare([{ ...goc, cost: 0, newNet: 5, receivedNet: 5 }]), { coveredReceived: 0, costShareReceived: null });
  const x = { ...goc, cost: 250, newNet: 2000, roas: 8, costPerClosed: null, costPerLead: null, costShare: 0.125, ...receivedShare([{ ...goc, cost: 250, newNet: 2000, receivedNet: 1000 }]) };
  const d = mktCellDetail('shareNhan', x, { name: 'A', scope: 'k' });
  assert.deepEqual(d.parts.map((p) => p.value), [250, 1000, 25]); assert.ok(detailAddsUp(d));
  assert.match(d.how ?? '', /đang giao chưa tính/);
});
