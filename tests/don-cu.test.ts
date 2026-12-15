import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs } from './support/session';
import { millions } from '../lib/kpi/kpi-pace';
import { oldLine, oldSuffix, sumOld } from '../lib/zalo/don-cu';
import { buildMorningReport, morningText, type MorningData } from '../lib/zalo/morning-report';
import { bossText, money } from '../lib/zalo/boss-report';

const vn = (s: string) => Date.parse(`${s}+07:00`);

void test('sumOld cộng theo người (người 2 POS cộng dồn), bỏ dòng 0 đơn / không mã', () => {
  const r = sumOld([{ id: 'a', orders: 2, net: 3e6 }, { id: 'a', orders: 4, net: 3.6e6 }, { id: 'b', orders: 0, net: 0 }, { id: '', orders: 1, net: 1 }]);
  assert.deepEqual(r.byId, { a: { orders: 6, net: 6.6e6 } });
  assert.deepEqual(r.total, { orders: 6, net: 6.6e6 });
});

void test('dòng "Chốt đơn cũ" và đuôi từng người; N = 0 thì ẩn', () => {
  assert.equal(oldLine({ orders: 6, net: 6.6e6 }, millions), 'Chốt đơn cũ: 6 đơn · 6,6 tr (đơn tạo trước hôm nay, chốt trong khung giờ báo cáo; POS tính vào hôm nay)');
  assert.equal(oldLine({ orders: 0, net: 0 }, millions), null);
  assert.equal(oldLine(null, millions), null);
  assert.equal(oldSuffix({ orders: 6, net: 6.6e6 }, millions), ' (+ đơn cũ 6,6 tr)');
  assert.equal(oldSuffix(undefined, millions), '');
});

const base = (dept: 'sale' | 'cskh', extra: Partial<MorningData> = {}): MorningData => ({
  team: 'Team Demo', dept, today: '2026-12-16', slotHour: '10', days: [{ day: '2026-12-15', net: 8.4e6, orders: 5, created: 0, createdClosed: 0 }],
  monthNet: 100e6, goal: null, workingDays: null, overdue: [], dueToday: [],
  people: [{ name: 'Demo A CSKH', net: 8.4e6, orders: 5, old: { orders: 6, net: 6.6e6 } }, { name: 'Demo B CSKH', net: 2e6, orders: 1 }],
  old: { orders: 6, net: 6.6e6 }, ...extra,
});

void test('ảnh leader CSKH: số chính giữ nguyên, thêm dòng đơn cũ ở team và từng người', () => {
  const r = buildMorningReport(base('cskh'));
  assert.equal(r.yesterday, 8.4e6, 'số chính vẫn theo ngày tạo');
  assert.deepEqual(r.old, { orders: 6, net: 6.6e6 });
  const text = morningText(r);
  assert.match(text, /\nChốt đơn cũ: 6 đơn · 6,6 tr \(đơn tạo trước hôm nay, chốt trong khung giờ báo cáo; POS tính vào hôm nay\)\n/);
  assert.match(text, /Tốt nhất: Demo A CSKH 8,4 tr \(\+ đơn cũ 6,6 tr\), Demo B CSKH 2 tr\n/);
  // Bảng cả team (có KPI từng người): đuôi đơn cũ trên dòng người đó.
  const s = morningText(buildMorningReport(base('cskh', { people: [{ name: 'Demo A CSKH', net: 8.4e6, orders: 5, monthNet: 50e6, goal: 80e6, old: { orders: 6, net: 6.6e6 } }] })));
  assert.match(s, /• Demo A CSKH: 8,4 tr · 5 đơn \(\+ đơn cũ 6,6 tr\) · KPI/);
});

void test('báo cáo sáng ghi "hôm qua"; Sale và N = 0 không có dòng', () => {
  assert.match(morningText(buildMorningReport(base('cskh', { slotHour: undefined }))), /đơn tạo trước hôm qua, chốt trong khung giờ báo cáo; POS tính vào hôm qua/);
  const sale = buildMorningReport(base('sale'));
  assert.equal(sale.old, null);
  assert.ok(!/đơn cũ/.test(morningText(sale)));
  const zero = buildMorningReport(base('cskh', { old: { orders: 0, net: 0 }, people: [{ name: 'Demo B CSKH', net: 2e6, orders: 1 }] }));
  assert.equal(zero.old, null);
  assert.ok(!/đơn cũ/i.test(morningText(zero)));
});

void test('ảnh sếp CSKH: đơn cũ = đơn CSKH tạo trước hôm nay, chốt lần đầu trong khung; không đổi doanh thu', async () => {
  const { raw, db } = await demoWorld(['2026-10-15', '2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  await loginAs(raw, 'owner');
  const { bossReportData } = await import('../lib/zalo/boss-data');
  const before = await bossReportData('2026-10-16', '12', false, vn('2026-10-16T12:00:00'), db);
  // Một đơn CSKH tạo hôm trước, chốt 9h hôm nay; một đơn chốt sau 12h (ngoài khung) và một đơn hủy (status 7) không tính.
  const seller = (await db.prepare(`SELECT o.seller_id AS id, o.pos_id AS pos FROM raw_pos_orders o JOIN pos_users u ON u.user_id=o.seller_id WHERE u.name LIKE '%cskh%' LIMIT 1`).first<{ id: string; pos: string }>())!;
  assert.ok(seller, 'có người CSKH trong dữ liệu ảo');
  const ins = (id: string, closed: string, status: number, net: number) => db.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,created_at,status_code,seller_id,net_total,first_closed_at,fetched_at)
    VALUES (?,?,'demo',?,?,?,?,?,?,?)`).bind(id, seller.pos, id, '2026-10-14T05:00:00', status, seller.id, net, closed, '2026-10-16T05:00:00').run();
  await ins('don-cu-1', '2026-10-16T02:00:00', 3, 6.6e6);
  await ins('don-cu-2', '2026-10-16T06:00:00', 3, 1e6);
  await ins('don-cu-3', '2026-10-16T02:30:00', 7, 2e6);
  const after = await bossReportData('2026-10-16', '12', false, vn('2026-10-16T12:00:00'), db);
  const o = (d: typeof before) => d.cskh.old ?? { orders: 0, net: 0 };
  assert.deepEqual([o(after).orders - o(before).orders, o(after).net - o(before).net], [1, 6.6e6], 'chỉ đơn chốt trong khung, không hủy');
  assert.equal(after.cskh.kpi.todayNet, before.cskh.kpi.todayNet, 'doanh thu CSKH không đổi');
  assert.equal(after.cskh.orders, before.cskh.orders);
  assert.match(bossText(after), new RegExp(`Chốt đơn cũ: ${o(after).orders} đơn · ${money(o(after).net).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\(đơn tạo trước hôm nay`));
});
