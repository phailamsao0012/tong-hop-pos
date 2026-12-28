// Bậc thang "Data của NV: mua lần đầu gì" theo POS đang chọn. Anh Vũ 12/12/2026 thay luật 27/11 ("Tính vào, theo đơn đầu ở POS này"):
// T0 = đơn đã nhận đầu tiên TẠI POS đang chọn; khách từng mua ở POS khác trước vẫn tính, chỉ ghi chú nguồn; đơn ở POS khác không cộng;
// tổng bảng + "chưa có đơn đã nhận ở POS này" = data. Nhóm = thẻ sản phẩm mới của đơn T0. Số và SĐT ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { cskhLadder, ladderResponse } from '../lib/reports/purchase-ladder';

void test('CSKH bậc thang theo POS: khách từng mua POS khác trước vẫn tính theo đơn đầu ở POS này, ghi chú nguồn, tổng + chưa có đơn = data', async () => {
  const { raw } = emptyDb();
  const order = raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,phone,seller_id,care_id,status_code,net_total,created_at,fetched_at)
    VALUES (?,?,'s',?,?,?,?,3,?,?,'x')`);
  const item = raw.prepare(`INSERT INTO raw_pos_order_items (id,order_id,pos_id,name,quantity) VALUES (?,?,?,?,1)`);
  const cust = raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,phone,assigned_user_id,fetched_at) VALUES (?,?,?,?,?,?)');
  let n = 0;
  const add = (pos: string, phone: string, at: string, name: string) => { const id = `o${++n}`; order.run(id, pos, id, phone, 'nv-ban', 'nv-cskh', 1_000_000, at); item.run(`${id}:1`, id, pos, name); };
  // Khách A: đầu ở Siêu Vô Gạo (Gentadox), mua tiếp Siêu Vô Gạo (Bencid) và một đơn ở BIO NANO (không cộng khi xem Siêu Vô Gạo).
  add('sieu-vo-gao', '0900000001', '2026-09-01T03:00:00', 'GENTADOX 100g');
  add('sieu-vo-gao', '0900000001', '2026-10-01T03:00:00', 'Bencid 1 lít');
  add('bio-nano', '0900000001', '2026-10-05T03:00:00', 'Doxytylo 100g');
  // Khách B: đầu ở BIO NANO, sau mua Siêu Vô Gạo (Gentadox) → khi xem Siêu Vô Gạo vẫn tính, T0 = đơn Gentadox ở Siêu Vô Gạo; ghi chú nguồn BIO NANO.
  add('bio-nano', '0900000002', '2026-08-01T03:00:00', 'Doxytylo 100g');
  add('sieu-vo-gao', '0900000002', '2026-09-10T03:00:00', 'GENTADOX 100g');
  // Khách C: chỉ Siêu Vô Gạo, sản phẩm lạ → thẻ Khác (vẫn tính).
  add('sieu-vo-gao', '0900000003', '2026-09-03T03:00:00', 'Men tỏi');
  // Khách D: được giao nhưng chưa có đơn đã nhận. Khách E: chỉ có đơn ở BIO NANO → chưa có đơn đã nhận ở Siêu Vô Gạo.
  add('bio-nano', '0900000005', '2026-08-02T03:00:00', 'Doxytylo 100g');
  for (const [i, phone] of ['0900000001', '0900000002', '0900000003', '0900000004', '0900000005'].entries()) cust.run(`c${i}`, 'sieu-vo-gao', `c${i}`, phone, 'nv-cskh', 'x');

  const r = await cskhLadder({ staffId: 'nv-cskh', posIds: ['sieu-vo-gao'] });
  assert.equal(r.data, 5);
  assert.equal(r.noDelivered, 2, 'D chưa có đơn nào, E chỉ có đơn ở BIO NANO');
  assert.deepEqual(r.fromOther.map((x) => [x.posId, x.customers]), [['bio-nano', 1]], 'B từng mua BIO NANO trước: chỉ ghi chú');
  assert.equal(r.total.t0, 3, 'A, B và C');
  assert.equal(r.total.t0 + r.noDelivered, r.data, 'tổng bảng + chưa có đơn ở POS này = data');
  const byLabel = new Map(r.groups.map((g) => [g.label, g]));
  assert.deepEqual(r.groups.map((g) => g.key), ['gentadox', 'oxy', 'sat-trung', 'flo-doxy', 'doxytylo', 'khac'], 'bộ thẻ của Siêu Vô Gạo');
  assert.equal(byLabel.get('Gentadox')!.t0, 2, 'A và B (B theo đơn đầu ở Siêu Vô Gạo)');
  assert.equal(byLabel.get('Khác')!.t0, 1);
  assert.equal(r.groups.reduce((a, g) => a + g.t0, 0), r.total.t0, 'cộng các thẻ = tổng');
  // A: T1 là đơn Bencid ở Siêu Vô Gạo; đơn BIO NANO không cộng. B: chỉ 1 đơn ở Siêu Vô Gạo, đơn BIO NANO trước đó không thành T0.
  assert.equal(byLabel.get('Gentadox')!.ladder[0].n, 1);
  assert.equal(byLabel.get('Gentadox')!.laterOrders, 1);
  assert.equal(byLabel.get('Gentadox')!.cross, 1, 'up sang thẻ Sát trùng');
  assert.equal(r.steps, 1);
  // Danh sách khách của ô dùng tên thẻ.
  // Tên khách / người cầm khách chỉ lấy ở POS đang chọn (09/12/2026): tên và hồ sơ ở BIO NANO không lọt vào.
  raw.prepare("UPDATE raw_pos_orders SET customer_name='Tên ở BIO NANO' WHERE pos_id='bio-nano' AND phone='0900000001'").run();
  cust.run('c-bio', 'bio-nano', 'c-bio', '0900000001', 'nv-khac', 'x');
  const list = await ladderResponse(r, new URLSearchParams({ step: '0', listGroup: 'Gentadox' }), ['sieu-vo-gao']) as { total: number; group: string | null; customers: { phone: string; name: string; care: string | null }[] };
  assert.equal(list.group, 'Gentadox');
  assert.equal(list.total, 2);
  const a = list.customers.find((c) => c.phone === '0900000001')!;
  assert.equal(a.name, '');
  assert.equal(a.care, 'nv-cskh');

  // Xem cả hai POS: B đầu ở BIO NANO (đang chọn) nên tính; A đầu ở Siêu Vô Gạo, cả 3 đơn cộng.
  const both = await cskhLadder({ staffId: 'nv-cskh', posIds: ['sieu-vo-gao', 'bio-nano'] });
  assert.equal(both.fromOther.length, 0);
  assert.equal(both.total.t0, 4);
  assert.equal(both.total.laterOrders, 3);
  assert.equal(both.total.t0 + both.noDelivered, both.data);
  raw.close();
});
