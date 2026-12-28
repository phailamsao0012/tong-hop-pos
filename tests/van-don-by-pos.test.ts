// Ảnh Vận đơn 17h: đơn xuất đi theo dự án × Sale / CSKH, "Khác" ghi rõ gồm ai. Người và số ảo.
import assert from 'node:assert/strict';
import test from 'node:test';
import { groupShipByPos, otherGroupOf } from '../lib/reports/van-don-by-pos';
import { shipOtherText } from '../app/zalo-boss-image';
import type { VdPerson } from '../lib/reports/van-don';

const person = (id: string, name: string, dept: VdPerson['dept']): [string, VdPerson] => [id, { id, name, team: '', dept }];
const people = new Map<string, VdPerson>([
  person('s1', 'Người A SALE', 'Sale'), person('c1', 'Người B CSKH', 'CSKH'), person('v1', 'Người C', 'Vận đơn'), person('v2', 'Người D', 'Vận đơn'),
  person('x1', 'Người E Sàn', 'Khác'), person('k1', 'Người F', 'Khác'),
]);
const name = (id: string) => ({ a: 'Dự án A', b: 'Dự án B' })[id] ?? id;

void test('theo dự án: Sale / CSKH / Khác theo người lên đơn, tổng cộng khớp, dự án nhiều đơn đứng trước', () => {
  const out = groupShipByPos([
    { pos_id: 'a', seller_id: 's1', n: 5, net: 500 }, { pos_id: 'a', seller_id: 'c1', n: 2, net: 200 },
    { pos_id: 'b', seller_id: 's1', n: 10, net: 1000 }, { pos_id: 'b', seller_id: 'v1', n: 3, net: 30 }, { pos_id: 'b', seller_id: 'v2', n: 1, net: 10 },
    { pos_id: 'b', seller_id: 'x1', n: 2, net: 20 }, { pos_id: 'a', seller_id: 'k1', n: 1, net: 1 }, { pos_id: 'a', seller_id: 'la', n: 1, net: 1 }, { pos_id: 'a', seller_id: null, n: 4, net: 4 },
    { pos_id: 'c', seller_id: 's1', n: 0, net: 0 },
  ], people, name, ['a', 'b']);
  assert.deepEqual(out.rows.map((r) => [r.name, r.sale, r.cskh, r.other, r.total]), [['Dự án B', 10, 0, 6, 16], ['Dự án A', 5, 2, 6, 13]]);
  assert.deepEqual([out.total.sale, out.total.cskh, out.total.other, out.total.total, out.total.net], [15, 2, 12, 29, 1766]);
  assert.deepEqual(out.other.map((g) => [g.label, g.orders]), [['Vận đơn tự lên đơn', 4], ['Đơn không có người lên đơn', 4], ['Sàn', 2], ['Người chưa gắn bộ phận', 2]]);
  assert.deepEqual(out.other[0].people, [{ name: 'Người C', orders: 3 }, { name: 'Người D', orders: 1 }]);
  assert.deepEqual(out.other[1].people, []);
  const text = shipOtherText(out)!;
  assert.match(text, /^Khác gồm 12 đơn: Vận đơn tự lên đơn 4 \(Người C 3, Người D 1\)/);
  assert.match(text, /Sàn 2 \(Người E Sàn 2\)/);
});

void test('không có đơn Khác thì không có dòng "Khác gồm"; nhóm của từng loại người', () => {
  const out = groupShipByPos([{ pos_id: 'a', seller_id: 's1', n: 1, net: 1 }], people, name);
  assert.equal(out.total.other, 0); assert.equal(shipOtherText(out), null);
  assert.equal(otherGroupOf(null, undefined), 'Đơn không có người lên đơn');
  assert.equal(otherGroupOf('la', undefined), 'Người chưa gắn bộ phận');
  assert.equal(otherGroupOf('x1', people.get('x1')), 'Sàn');
  assert.equal(otherGroupOf('v1', people.get('v1')), 'Vận đơn tự lên đơn');
});
