// Rê chuột ô thẻ nhóm đơn (lib/reports/segment-seller-products.ts, 10/12/2026): sản phẩm theo người bán × POS, cộng các dòng đúng bằng
// tiền chốt và số đơn ở ô. Dữ liệu ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { NO_ITEM, allocateSellerProducts, segmentSellerProducts } from '../lib/reports/segment-seller-products';
import { EMPTY_ORDER_FILTERS } from '../lib/pancake/order-segments';

void test('chia tiền chốt từng đơn cho các món, làm tròn đồng, đơn vào món lớn nhất; cộng các dòng = tổng của người', () => {
  const r = allocateSellerProducts([
    { id: 'o1', posId: 'p', sellerId: 's1', net: 1000, name: 'A', quantity: 1, total: 600 },
    { id: 'o1', posId: 'p', sellerId: 's1', net: 1000, name: 'B', quantity: 2, total: 300 },
    { id: 'o1', posId: 'p', sellerId: 's1', net: 1000, name: 'C', quantity: 1, total: 100 },
    { id: 'o2', posId: 'p', sellerId: 's1', net: 100, name: 'A', quantity: 1, total: 0 },
    { id: 'o2', posId: 'p', sellerId: 's1', net: 100, name: 'B', quantity: 1, total: 0 },
    { id: 'o2', posId: 'p', sellerId: 's1', net: 100, name: 'C', quantity: 1, total: 0 },
    { id: 'o3', posId: 'q', sellerId: 's1', net: 250, name: null, quantity: 0, total: 0 },
    { id: 'o4', posId: 'p', sellerId: 's2', net: 999, name: 'B', quantity: 3, total: 50 },
  ]);
  const s1 = r.s1;
  assert.equal(s1.net, 1350); assert.equal(s1.orders, 3);
  assert.equal(s1.lines.reduce((a, l) => a + l.net, 0), s1.net, 'cộng tiền = ô');
  assert.equal(s1.lines.reduce((a, l) => a + l.orders, 0), s1.orders, 'cộng đơn = ô');
  const a = s1.lines.find((l) => l.name === 'A')!;
  assert.equal(a.net, 600 + 34); assert.equal(a.orders, 2); assert.equal(a.quantity, 2);
  assert.deepEqual(s1.lines.find((l) => l.name === NO_ITEM), { name: NO_ITEM, posId: 'q', quantity: 0, net: 250, orders: 0 + 1 });
  assert.equal(r.s2.lines[0].net, 999);
  assert.ok(Number.isInteger(s1.lines[1].net));
});

void test('đọc đơn gốc theo thẻ, POS, kỳ ngày tạo; bỏ quà; đơn chưa chốt / ngoài kỳ không tính', async () => {
  const { raw, db } = emptyDb();
  try {
    const order = raw.prepare('INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,status_code,seller_id,first_confirmed_at,first_closed_at,created_at,fetched_at,net_total) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
    const item = raw.prepare('INSERT INTO raw_pos_order_items (id,order_id,pos_id,product_id,name,quantity,retail_price,line_total,is_bonus) VALUES (?,?,?,?,?,?,?,?,?)');
    const at = '2026-11-20T03:00:00.000Z';
    for (const id of ['nv1', 'nv2']) raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,fetched_at) VALUES (?,?,?,?,?)').run(`sieu-vo-gao:${id}`, 'sieu-vo-gao', id, `Nhân viên ${id} SALE`, at);
    let n = 0;
    const add = (id: string, pos: string, seller: string, names: [string, number, number?][], status = 1, net = 100, when = at) => {
      order.run(id, pos, pos, id, status, seller, when, status === 0 ? null : when, when, when, net);
      for (const [name, total, bonus] of names) item.run(`${id}:${++n}`, id, pos, `p${n}`, name, 1, total, total, bonus ?? 0);
    };
    add('a1', 'sieu-vo-gao', 'nv1', [['THUỐC THÚ Y GENTADOX', 80], ['Men tỏi ảo', 20]], 1, 90);
    add('a2', 'sieu-vo-gao', 'nv1', [['Men tỏi ảo', 50], ['Quà ảo', 0, 1]], 1, 50);
    add('a3', 'sieu-vo-gao', 'nv2', [['Men tỏi ảo', 70]], 1, 70);
    add('a4', 'sieu-vo-gao', 'nv1', [['Men tỏi ảo', 70]], 0, 70);
    add('a5', 'sieu-vo-gao', 'nv1', [['Men tỏi ảo', 70]], 1, 70, '2026-10-01T03:00:00.000Z');
    const base = { posIds: ['sieu-vo-gao'], start: '2026-11-01', end: '2026-11-30', team: 'all' as const };
    const all = await segmentSellerProducts(db, base);
    assert.deepEqual(Object.keys(all).sort(), ['nv1', 'nv2']);
    assert.equal(all.nv1.net, 140); assert.equal(all.nv1.orders, 2);
    assert.deepEqual(all.nv1.lines.map((l) => [l.name, l.net, l.orders, l.quantity]), [['THUỐC THÚ Y GENTADOX', 72, 1, 1], ['Men tỏi ảo', 68, 1, 2]]);
    const khac = await segmentSellerProducts(db, { ...base, filters: { ...EMPTY_ORDER_FILTERS, productSegment: 'khac' } });
    const genta = await segmentSellerProducts(db, { ...base, filters: { ...EMPTY_ORDER_FILTERS, productSegment: 'gentadox' } });
    assert.equal(genta.nv1.orders, 1);
    assert.equal((khac.nv1?.orders ?? 0) + genta.nv1.orders, all.nv1.orders, 'mỗi đơn đúng một thẻ');
    assert.deepEqual(await segmentSellerProducts(db, { ...base, posIds: [] }), {});
  } finally { raw.close(); }
});

void test('khớp ô của bảng: mọi thẻ, mọi người, cộng các dòng = tiền chốt và số đơn của overview cùng bộ lọc (thế giới demo)', async () => {
  const { demoWorld } = await import('./support/d1-sqlite');
  const { resetSegmentReadyMemo } = await import('../lib/reports/stats');
  const { overviewReport } = await import('../lib/reports/overview-report');
  const { SEGMENT_KEYS, segmentsFor } = await import('../lib/pancake/order-segments');
  resetSegmentReadyMemo();
  const days = ['2026-09-29', '2026-09-30'];
  const { raw, db } = await demoWorld(days, Date.parse('2026-10-01T03:00:00Z'));
  try {
    const posIds = [...new Set((raw.prepare('SELECT DISTINCT pos_id FROM raw_pos_orders').all() as { pos_id: string }[]).map((r) => r.pos_id))];
    let checked = 0;
    for (const seg of SEGMENT_KEYS.filter((k) => segmentsFor(posIds).includes(k))) {
      const filters = { ...EMPTY_ORDER_FILTERS, productSegment: seg };
      const rep = await overviewReport({ posIds, start: days[0], end: days[1], team: 'sale', filters });
      const sp = await segmentSellerProducts(db, { posIds, start: days[0], end: days[1], team: 'sale', filters });
      for (const e of rep.current.byEmployee) {
        if (!e.sellerId || !e.closedOrders) continue;
        const s = sp[e.sellerId];
        assert.ok(s, `${seg} ${e.sellerId}`);
        assert.equal(s.lines.reduce((a, l) => a + l.net, 0), Math.round(e.closedNet), `${seg} ${e.sellerId} tiền`);
        assert.equal(s.lines.reduce((a, l) => a + l.orders, 0), e.closedOrders, `${seg} ${e.sellerId} đơn`);
        checked++;
      }
    }
    assert.ok(checked > 3, `đã đối chiếu ${checked} ô`);
  } finally { raw.close(); }
});
