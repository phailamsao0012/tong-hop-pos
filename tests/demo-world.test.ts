import test from 'node:test';
import assert from 'node:assert/strict';
import { STAFF, customerNotes, dayData, findOrder, hrSnapshot, listCustomers, listOrders, toSourceOrder } from '../lib/demo/world';
import { fakePancake } from '../lib/demo/fake-pancake';
import { computePosTeams } from '../lib/teams/hr-copy';
import { POS } from '../lib/shared/report-model';
import { matchShops } from '../lib/pancake/shop-map';

const now = Date.parse('2026-10-04T11:00:00Z');
const sec = (iso: string) => String(Date.parse(iso) / 1000);

test('demo data is deterministic', () => {
  const a = JSON.stringify(dayData('thuy-san', '2026-09-10').orders.map((o) => toSourceOrder(o, now)));
  const b = JSON.stringify(dayData('thuy-san', '2026-09-10').orders.map((o) => toSourceOrder(o, now)));
  assert.equal(a, b);
  assert.ok(dayData('thuy-san', '2026-09-10').orders.length > 20);
});

test('orders never show events from the future', () => {
  const early = Date.parse('2026-10-04T02:00:00Z');
  for (const o of dayData('bio-nano', '2026-10-04').orders) {
    const src = toSourceOrder(o, early);
    if (o.t0 > early) { assert.equal(src, null); continue; }
    for (const h of src!.status_history!) assert.ok(Date.parse(`${h.updated_at}Z`) <= early);
  }
});

test('order list filters by creation window and pages without overlap', () => {
  const params = (page: number) => new URLSearchParams({ page_size: '50', page_number: String(page), updateStatus: 'inserted_at', option_sort: 'inserted_at_asc',
    startDateTime: sec('2026-08-31T17:00:00Z'), endDateTime: sec('2026-09-30T16:59:59Z') });
  const first = listOrders('megaroot', params(1), now);
  const second = listOrders('megaroot', params(2), now);
  assert.ok(first.total_entries > 100);
  const ids = new Set(first.data.map((o) => o.id));
  assert.ok(second.data.every((o) => !ids.has(o.id)));
  for (const o of first.data) assert.ok(o.inserted_at! >= '2026-08-31T17:00:00' && o.inserted_at! <= '2026-09-30T16:59:59');
  assert.equal(findOrder('megaroot', String(first.data[0].id), now)?.id, first.data[0].id);
});

test('recent updates include orders whose status changed in the window', () => {
  const r = listOrders('thuy-san', new URLSearchParams({ page_size: '100', updateStatus: 'updated_at', startDateTime: String(now / 1000 - 6 * 3600), endDateTime: String(now / 1000) }), now);
  assert.ok(r.total_entries > 0);
  for (const o of r.data) assert.ok(Date.parse(`${o.updated_at}Z`) >= now - 6 * 3600000 - 1000);
});

test('customers carry CSKH notes and a holder', () => {
  const r = listCustomers('sieu-vo-gao', new URLSearchParams({ page_size: '100', start_time_updated_at: String(now / 1000 - 2 * 86400), end_time_updated_at: String(now / 1000) }), now);
  assert.ok(r.data.some((c) => (c.notes ?? []).length > 0));
  assert.ok(r.data.every((c) => STAFF.some((s) => s.id === c.assigned_user_id)));
});

test('fake Pancake answers the shop list and users', () => {
  const [, shops] = fakePancake('GET', new URL('https://pos.pages.fm/api/v1/shops')) as [number, { shops: { id: number; name: string }[] }];
  assert.equal(shops.shops.length, POS.length);
  // Danh sách cửa hàng ảo ghép đủ mọi POS theo tên.
  const matched = matchShops(shops.shops.map((s) => ({ id: String(s.id), name: s.name })));
  assert.equal(matched.size, POS.length);
  const [status] = fakePancake('GET', new URL('https://pos.pages.fm/api/v1/shops/999/orders'));
  assert.equal(status, 404);
});

test('HR snapshot puts every seller in a team with a Leader and a head', () => {
  const rows = computePosTeams(hrSnapshot(), '2026-10-04');
  const sellers = rows.filter((r) => r.team === 'sale' || r.team === 'cskh');
  assert.ok(sellers.length >= 25);
  for (const r of sellers) {
    assert.ok(r.department && r.head_name, r.employee_name);
    if (r.level !== 'Leader') assert.ok(r.leader_name, r.employee_name);
  }
  assert.ok(rows.some((r) => r.status === 'da_nghi'));
});

void test('demo có đủ 7 POS: POS mới HÔ HẤP - COMBO 2 cũng có đơn và ghi chú ảo', () => {
  assert.equal(POS.length, 7);
  for (const p of POS) {
    const d = dayData(p.id, '2026-10-03');
    assert.ok(d.orders.length > 0, `${p.id}: không có đơn ảo`);
    assert.ok(d.orders.every((o) => o.posId === p.id));
  }
  assert.ok(dayData('ho-hap-combo-2', '2026-10-03').notes.length > 0);
});

void test('demo: ghi chú của POS mới nằm khung riêng 7h00–7h59 (không đè giờ ghi chú POS gốc từ 8h)', () => {
  const day = '2026-10-03', start = Date.parse(`${day}T00:00:00+07:00`);
  const early = (posId: string) => dayData(posId, day).notes.map((n) => (n.at - start) / 60000).filter((m) => m >= 420 && m < 480);
  // Ngoài khung 7h chỉ còn 8 ghi chú kịch bản (8h05–19h00, có ở mọi POS), không tính vào khung riêng.
  const scenario = new Set([485, 492, 520, 530, 550, 550.5, 870, 1140]);
  const rest = dayData('ho-hap-combo-2', day).notes.map((n) => (n.at - start) / 60000).filter((m) => !scenario.has(m));
  assert.ok(early('ho-hap-combo-2').length > 0);
  assert.equal(early('ho-hap-combo-2').length, rest.length, 'mọi ghi chú thường của POS mới trong khung 7h');
  assert.ok(early('ho-hap-combo-2').every((m) => m % 2 === 0), 'lưới 2 phút');
});

void test('demo: mỗi POS mỗi ngày có một ghi chú đã xoá, Pancake giả vẫn trả về kèm giờ xoá như thật', () => {
  const day = '2026-10-03', at = Date.parse(`${day}T17:00:00Z`);
  for (const p of POS) {
    const d = dayData(p.id, day), gone = d.removed[0];
    assert.equal(d.removed.length, 1);
    assert.ok(gone.note.removed_at && !d.notes.some((n) => n.note.id === gone.note.id || n.note.removed_at));
    const c = listCustomers(p.id, new URLSearchParams({ page_size: '500' }), at).data.find((x) => x.id === gone.customer.customerId);
    assert.ok(c?.notes?.some((n) => n.id === gone.note.id && n.removed_at) && c.notes.some((n) => !n.removed_at));
    assert.ok(customerNotes(p.id, gone.customer.customerId, at).some((n) => n.id === gone.note.id));
  }
});
