// Bộ lọc Bao gồm / Loại trừ (việc 3, plan 14 việc 09/12/2026): đọc ?loc=, điều kiện SQL, lớp lọc chỉ đụng bảng đơn gốc.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { NO_MARKETER, carrierKeySql, locSql, locTooLong, parseLoc, type LocRule } from '../lib/shared/loc-filter';
import { carrierKey } from '../lib/reports/van-don-carriers';
import { lensSql, withLocLens } from '../lib/shared/scope-filter';
import { GENTADOX_POS } from '../lib/pancake/order-segments';

void test('đọc ?loc=: hợp lệ, bỏ luật rỗng, chặn giá trị lạ', () => {
  assert.deepEqual(parseLoc(null), []);
  assert.deepEqual(parseLoc(JSON.stringify([{ f: 'tag', m: 'out', v: ['Đơn sàn', ' Đơn sàn ', ''] }, { f: 'staff', m: 'in', v: [] }])), [{ f: 'tag', m: 'out', v: ['Đơn sàn'] }]);
  assert.ok('error' in (parseLoc('{x') as object));
  assert.ok('error' in (parseLoc(JSON.stringify([{ f: 'price', m: 'in', v: ['1'] }])) as object));
  assert.ok('error' in (parseLoc(JSON.stringify([{ f: 'status', m: 'in', v: ['1 OR 1=1'] }])) as object));
  assert.ok('error' in (parseLoc(JSON.stringify([{ f: 'product', m: 'in', v: ['gentadox'] }])) as object));
  assert.ok('error' in (parseLoc(JSON.stringify([{ f: 'carrier', m: 'in', v: ['DHL'] }])) as object));
  assert.ok('error' in (parseLoc(JSON.stringify([{ f: 'tag', m: 'in', v: Array.from({ length: 61 }, (_, i) => `t${i}`) }])) as object));
  assert.equal(locTooLong('2026-08-01', '2026-11-28'), false);
  assert.equal(locTooLong('2026-08-01', '2026-11-29'), true);
});

void test('tên hãng trong SQL chuẩn hoá giống carrierKey', () => {
  const db = new DatabaseSync(':memory:');
  const names = ['Viettel Post', 'VTP', 'vtp express', 'Shopee Express', 'SPX', 'J&T Express', 'J & T', 'JT', 'GHN', 'Giao hàng nhanh', 'GHTK', 'Giao hàng tiết kiệm', 'Ninja Van', '', 'Best Express'];
  for (const n of names) {
    const row = db.prepare(`WITH t(x) AS (SELECT ?) SELECT ${carrierKeySql('x')} AS k FROM t`).get(n) as { k: string };
    assert.equal(row.k, carrierKey(n), n);
  }
});

function world() {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE raw_pos_orders (id TEXT PRIMARY KEY, pos_id TEXT, status_code INTEGER, seller_id TEXT, care_id TEXT, marketer_id TEXT, tags_json TEXT, raw_json TEXT);
    CREATE TABLE raw_pos_order_items (order_id TEXT, name TEXT, quantity INTEGER, is_bonus INTEGER);
    CREATE TABLE raw_pos_order_json (id TEXT PRIMARY KEY, raw_json TEXT);`);
  const order = db.prepare('INSERT INTO raw_pos_orders VALUES (?,?,?,?,?,?,?,?)');
  order.run('a', GENTADOX_POS, 1, 's1', null, 'm1', JSON.stringify([{ id: 1, name: 'Đơn sàn' }]), null);
  order.run('b', GENTADOX_POS, 3, 's2', 'c1', '', JSON.stringify([{ id: 2, name: "Quà 'tặng'" }]), null);
  order.run('c', GENTADOX_POS, 6, 's1', null, null, null, null);
  order.run('d', 'apex', 1, 's3', null, 'm2', 'không phải json', JSON.stringify({ partner: { partner_name: 'Viettel Post' } }));
  const item = db.prepare('INSERT INTO raw_pos_order_items VALUES (?,?,?,?)');
  item.run('a', 'Gentadox 100ml', 1, 0);
  item.run('b', 'Flo-Doxy 500g', 1, 0);
  item.run('c', 'Men tỏi ALL ZYM (100G)', 1, 1);
  item.run('d', 'MEN CAO TỎI 200g (200G)', 2, 0);
  db.prepare('INSERT INTO raw_pos_order_json VALUES (?,?)').run('b', JSON.stringify({ partner_name: 'GHTK' }));
  const ids = (rules: LocRule[]) => (db.prepare(`SELECT id FROM raw_pos_orders WHERE 1=1${locSql(rules, 'raw_pos_orders')} ORDER BY id`).all() as { id: string }[]).map((r) => r.id);
  return ids;
}

void test('Bao gồm / Loại trừ từng trường trên đơn gốc', () => {
  const ids = world();
  assert.deepEqual(ids([]), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids([{ f: 'tag', m: 'in', v: ['Đơn sàn'] }]), ['a']);
  // Loại trừ giữ cả đơn không có thẻ / thẻ hỏng.
  assert.deepEqual(ids([{ f: 'tag', m: 'out', v: ['Đơn sàn', "Quà 'tặng'"] }]), ['c', 'd']);
  assert.deepEqual(ids([{ f: 'marketer', m: 'in', v: [NO_MARKETER] }]), ['b', 'c']);
  assert.deepEqual(ids([{ f: 'marketer', m: 'out', v: ['m1', NO_MARKETER] }]), ['d']);
  assert.deepEqual(ids([{ f: 'staff', m: 'in', v: ['c1', 's3'] }]), ['b', 'd']);
  assert.deepEqual(ids([{ f: 'status', m: 'out', v: ['6'] }]), ['a', 'b', 'd']);
  // Sản phẩm theo tên chung (việc 13): món quà không tính, Men cao tỏi không lẫn vào Men tỏi.
  assert.deepEqual(ids([{ f: 'product', m: 'in', v: ['GEN'] }]), ['a']);
  assert.deepEqual(ids([{ f: 'product', m: 'in', v: ['FLO', 'MCT'] }]), ['b', 'd']);
  assert.deepEqual(ids([{ f: 'product', m: 'in', v: ['MTA'] }]), []);
  assert.deepEqual(ids([{ f: 'product', m: 'out', v: ['GEN'] }]), ['b', 'c', 'd']);
  assert.deepEqual(ids([{ f: 'carrier', m: 'in', v: ['VTP', 'GHTK'] }]), ['b', 'd']);
  // Nhiều trường: thoả tất cả.
  assert.deepEqual(ids([{ f: 'staff', m: 'in', v: ['s1'] }, { f: 'status', m: 'out', v: ['6'] }]), ['a']);
});

void test('lớp lọc chỉ áp bộ lọc cho bảng đơn gốc, giữ lọc team MKT', () => {
  const rules: LocRule[] = [{ f: 'status', m: 'in', v: ['1'] }];
  assert.equal(withLocLens(null, []), null);
  const lens = withLocLens(null, rules)!;
  const sql = lensSql('SELECT 1 FROM raw_pos_orders o JOIN x; SELECT 2 FROM ad_costs; SELECT 3 FROM mkt_orders_slim', lens);
  assert.match(sql, /FROM \(SELECT \* FROM raw_pos_orders WHERE 1=1 AND COALESCE\(\(raw_pos_orders\.status_code IN \(1\)\),0\)\) AS o/);
  assert.match(sql, /FROM \(SELECT \* FROM ad_costs WHERE 1=1\) AS ad_costs/);
  assert.match(sql, /FROM \(SELECT \* FROM mkt_orders_slim WHERE 1=1\) AS mkt_orders_slim/);
  const both = withLocLens({ id: 't', name: 'Team', sql: " AND marketer_id IN ('m1')" }, rules)!;
  assert.equal(both.id, 't');
  assert.match(lensSql('SELECT 1 FROM raw_pos_orders o', both), /marketer_id IN \('m1'\) AND COALESCE/);
});
