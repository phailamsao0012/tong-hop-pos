// Kiểm số lệch giữa các trang (đánh giá 21/10/2026, kiểm lại trên main 05/11/2026). Anh Vũ chốt 06/11/2026: kỳ trước cắt cùng giờ,
// CSKH theo người bán, Phân tích CSKH tính cả đơn không SĐT, MKT theo ngày xác nhận, hậu tố chỉ xét cuối tên. Tên, SĐT, số tiền đều ảo.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { emptyDb } from './support/d1-sqlite';
import { loginAs } from './support/session';
import { markDirty, rebuildStats, type DirtyBuckets } from '../lib/reports/stats';
import { COUNTED_STAFF } from '../lib/teams/team';
import { cskhAnalytics } from '../lib/reports/cskh-analytics';
import { GET as execGET } from '../app/api/reports/exec/route';
import { GET as sectionsGET } from '../app/api/reports/sections/route';
import { GET as overviewGET } from '../app/api/reports/overview/route';
import { GET as pancakeRefGET } from '../app/api/reports/pancake-ref/route';
import { GET as originGET } from '../app/api/reports/origin/route';

const POS_ID = 'thuy-san';
// "Bây giờ" = 05/11/2026 12:00 giờ Việt Nam (05:00 UTC). Giờ trên đơn ghi UTC không hậu tố như Pancake.
const NOW = Date.parse('2026-11-05T05:00:00Z');
const TODAY = '2026-11-05', MONTH_START = '2026-11-01';

type Person = { id: string; name: string; department: string };
type Order = { id: string; seller?: string; care?: string; marketer?: string; status: number; createdAt: string; closedAt?: string | null; confirmedAt?: string | null; net: number; phone?: string | null; item?: string };

/** D1 giả có một POS, các tài khoản POS và đơn ảo; dựng lại bảng tổng hợp ngày (stats_daily) như lượt đồng bộ. */
async function world(people: Person[], orders: Order[], posId = POS_ID) {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  const now = new Date(NOW).toISOString();
  raw.prepare("INSERT INTO pos_shops (id,name,status,enabled) VALUES (?,?,'connected',1)").run(posId, posId);
  for (const p of people) raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at,department) VALUES (?,?,?,?,1,?,?)')
    .run(`${posId}:${p.id}`, posId, p.id, p.name, now, p.department);
  const dirty: DirtyBuckets = new Map();
  for (const o of orders) {
    raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,created_at,updated_at,status_code,seller_id,care_id,marketer_id,
        first_closed_at,first_confirmed_at,net_total,current_total,phone,fetched_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(o.id, posId, '1', o.id, o.createdAt, o.createdAt, o.status, o.seller ?? null, o.care ?? null, o.marketer ?? null,
        o.closedAt ?? null, o.confirmedAt ?? null, o.net, o.net, o.phone ?? null, now);
    if (o.item) raw.prepare('INSERT INTO raw_pos_order_items (id,order_id,pos_id,name,quantity,line_total) VALUES (?,?,?,?,1,?)').run(`${o.id}-1`, o.id, posId, o.item, o.net);
    for (const t of [o.createdAt, o.closedAt, o.confirmedAt]) markDirty(dirty, posId, t);
  }
  await rebuildStats(db, dirty);
  await loginAs(raw, 'owner');
  return raw;
}
const done = () => mock.timers.reset();
const get = async (handler: (r: Request) => Promise<Response>, path: string, query: Record<string, string>) => {
  const res = await handler(new Request(`http://local${path}?${new URLSearchParams({ posIds: POS_ID, ...query })}`));
  assert.equal(res.status, 200, `${path} trả ${res.status}`);
  return res.json() as Promise<Record<string, unknown>>;
};
type RefPos = { pancake?: { total: { revenue: number } }; web: { total: { revenue: number } } };
/** Cùng cách cộng với ô "Doanh thu công ty" (app/overview-sections.tsx refRevenue). */
const companyRevenue = (rows: RefPos[]) => rows.reduce((s, p) => s + (p.pancake ?? p.web).total.revenue, 0);
type Total = { closedNet: number; closedOrders: number };
/** Báo cáo overview: kỳ đang xem ở `current`, kỳ so sánh ở `compare`. */
const totalOf = (r: Record<string, unknown>, part: 'current' | 'compare') => (r[part] as { total: Total }).total;

const SALE: Person = { id: 'u-sale', name: 'Lan SALE', department: 'Sale' };
const CSKH: Person = { id: 'u-cskh', name: 'Mai CSKH', department: 'CSKH' };
const MKT: Person = { id: 'u-mkt', name: 'Hoa MKT', department: 'Marketing' };

// ---- Mục 1: Doanh thu công ty so kỳ trước không cắt cùng mốc giờ ----
// Hôm qua có 2 đơn (09:00 và 20:00), hôm nay 1 đơn lúc 09:00; bây giờ là 12:00. Người bán có hậu tố SALE nên hai trang cùng phạm vi người.
const day1 = async () => world([SALE], [
  { id: 'y1', seller: SALE.id, status: 1, createdAt: '2026-11-04T02:00:00', closedAt: '2026-11-04T02:00:00', confirmedAt: '2026-11-04T02:00:00', net: 100000 },
  { id: 'y2', seller: SALE.id, status: 1, createdAt: '2026-11-04T13:00:00', closedAt: '2026-11-04T13:00:00', confirmedAt: '2026-11-04T13:00:00', net: 100000 },
  { id: 't1', seller: SALE.id, status: 1, createdAt: '2026-11-05T02:00:00', closedAt: '2026-11-05T02:00:00', confirmedAt: '2026-11-05T02:00:00', net: 100000 },
]);

void test('Mục 1 sau khi thống nhất: hai trang cùng kỳ trước', async () => {
  try {
    await day1();
    const ref = await get(pancakeRefGET, '/api/reports/pancake-ref', { start: TODAY, end: TODAY });
    const ov = await get(overviewGET, '/api/reports/overview', { start: TODAY, end: TODAY, compare: 'previous', groupBy: 'day' });
    assert.equal(companyRevenue(ref.previous as RefPos[]), totalOf(ov, 'compare').closedNet);
  } finally { done(); }
});

void test('Doanh thu công ty trên app iPhone: prevCutoff là có/không, mọi số bắt buộc đều có', async () => {
  // App bản 21–25 khai (ios/Megatech/Megatech/Metrics.swift): prevCutoff là Bool?, số tiền và số đơn là Double bắt buộc.
  // Sai kiểu một ô là app bỏ cả kết quả, nên bài này khoá đúng kiểu của từng ô.
  const text = (v: unknown, name: string) => assert.equal(typeof v, 'string', `${name} phải là chữ`);
  const block = (b: Record<string, unknown>, name: string) => {
    for (const k of ['orders', 'sales', 'revenue', 'quantity']) assert.ok(typeof b[k] === 'number' && Number.isFinite(b[k]), `${name}.${k} phải là số`);
    assert.ok(b.profit === null || typeof b.profit === 'number', `${name}.profit là số hoặc trống`);
  };
  const part = (p: Record<string, Record<string, unknown>>, name: string) => {
    for (const k of ['total', 'online', 'counter']) block(p[k], `${name}.${k}`);
    for (const k of ['orders', 'revenue', 'quantity']) assert.equal(typeof p.returned[k], 'number', `${name}.returned.${k} phải là số`);
  };
  try {
    await day1();
    for (const [q, cut, time] of [
      [{ start: TODAY, end: TODAY }, true, '12:00'],
      [{ start: MONTH_START, end: TODAY }, true, '12:00'],
      [{ start: '2026-11-04', end: '2026-11-04' }, false, null],
    ] as const) {
      const ref = await get(pancakeRefGET, '/api/reports/pancake-ref', q);
      assert.equal(ref.prevCutoff, cut, `prevCutoff của kỳ ${q.start}..${q.end}`);
      assert.equal(ref.prevCutoffTime, time);
      for (const k of ['start', 'end', 'prevStart', 'prevEnd']) text(ref[k], k);
      for (const k of ['current', 'previous']) for (const p of ref[k] as Record<string, unknown>[]) {
        text(p.posId, 'posId'); text(p.source, 'source');
        assert.ok(p.error === undefined || p.error === null || typeof p.error === 'string');
        part(p.web as never, 'web');
        if (p.pancake) part(p.pancake as never, 'pancake');
      }
    }
  } finally { done(); }
});

// ---- Mục 2a: CSKH theo người bán hay người chăm sóc ----
// Đơn do người bán thuộc Sale lên, người chăm sóc thuộc CSKH.
const careWorld = async () => world([SALE, CSKH], [
  { id: 'a1', seller: SALE.id, care: CSKH.id, status: 1, createdAt: '2026-11-05T02:00:00', closedAt: '2026-11-05T02:00:00', confirmedAt: '2026-11-05T02:00:00', net: 120000, phone: '0000000001' },
]);
/** Tự ups & từ MKT: doanh số CSKH = tự ups + từ MKT của nhân viên CSKH trong phạm vi trang. */
const originCskh = (r: Record<string, unknown>) => { const t = r.total as { selfNet: number; mktNet: number }; return t.selfNet + t.mktNet; };

void test('Mục 2a: CSKH theo người bán ở mọi trang, chữ định nghĩa ở Điều hành khớp; tuỳ chọn "NV chăm sóc" vẫn có', async () => {
  try {
    await careWorld();
    const exec = await get(execGET, '/api/reports/exec', {});
    const cskh = (exec.teams as { key: string; current: { net: number } }[]).find((t) => t.key === 'cskh')!;
    const sections = await get(sectionsGET, '/api/reports/sections', { start: MONTH_START, end: TODAY });
    const bySeller = await get(originGET, '/api/reports/origin', { start: MONTH_START, end: TODAY });
    const byCare = await get(originGET, '/api/reports/origin', { start: MONTH_START, end: TODAY, by: 'care' });
    // Điều hành, 4 bảng Tổng quan POS, Tự ups & từ MKT (mặc định): đơn này không phải của CSKH.
    assert.equal(cskh.current.net, 0);
    assert.equal((sections.cskh as { net: number }).net, 0);
    assert.equal(originCskh(bySeller), 0);
    // Chọn "NV chăm sóc (trống thì người bán)": đơn về người CSKH.
    assert.equal(originCskh(byCare), 120000);
    // Chữ định nghĩa ở Điều hành ghi đúng theo người bán (anh Vũ 06/11/2026).
    assert.match((exec.definitions as { teams: string }).teams, /CSKH = đơn của người bán thuộc bộ phận CSKH/);
  } finally { done(); }
});

// ---- Mục 2b: Phân tích CSKH bỏ đơn không có SĐT ----
const phoneWorld = async () => world([CSKH], [
  { id: 'b1', seller: CSKH.id, status: 1, createdAt: '2026-11-05T02:00:00', closedAt: '2026-11-05T02:00:00', confirmedAt: '2026-11-05T02:00:00', net: 80000, phone: null },
  { id: 'b2', seller: CSKH.id, status: 1, createdAt: '2026-11-05T02:10:00', closedAt: '2026-11-05T02:10:00', confirmedAt: '2026-11-05T02:10:00', net: 50000, phone: '0000000002' },
]);

void test('Mục 2b sau khi thống nhất: ô tổng của Phân tích CSKH bằng Tổng quan CSKH', async () => {
  try {
    await phoneWorld();
    const analytics = await cskhAnalytics({ posIds: [POS_ID], start: TODAY, end: TODAY, staffIds: [] });
    const ov = await get(overviewGET, '/api/reports/overview', { start: TODAY, end: TODAY, team: 'cskh', groupBy: 'day' });
    assert.equal(analytics.total.net, totalOf(ov, 'current').closedNet);
  } finally { done(); }
});

// ---- Mục 3: MKT theo ngày chốt hay ngày xác nhận ----
// Đơn có Marketer, đang Chờ xác nhận (17): đã "chốt" theo cách Sale/CSKH, chưa "đã xác nhận" theo cách MKT.
const mktWorld = async () => world([SALE, MKT], [
  { id: 'k1', seller: SALE.id, marketer: MKT.id, status: 17, createdAt: '2026-11-05T02:00:00', closedAt: '2026-11-05T02:30:00', confirmedAt: null, net: 150000, phone: '0000000003' },
]);
const execMkt = (r: Record<string, unknown>) => (r.teams as { key: string; current: { orders: number; net: number } }[]).find((t) => t.key === 'mkt')!.current;

void test('Mục 3 sau khi thống nhất: Số MKT ở Điều hành bằng MKT ở Tổng quan POS', async () => {
  try {
    await mktWorld();
    const exec = await get(execGET, '/api/reports/exec', {});
    const sections = await get(sectionsGET, '/api/reports/sections', { start: MONTH_START, end: TODAY });
    assert.equal(execMkt(exec).orders, (sections.mkt as { orders: number }).orders);
  } finally { done(); }
});

// ---- Mục 4: lọc "hậu tố" đang là "chứa chữ" ----
// Rosalee Trần: không có hậu tố, chỉ chứa chữ "sale" giữa tên, ở bộ phận Kho. Hà Rosalee CSKH: hậu tố CSKH nhưng tên chứa "sale".
const ROSA: Person = { id: 'u-rosa', name: 'Rosalee Trần', department: 'Kho' };
const ROSA_CSKH: Person = { id: 'u-rosa-cskh', name: 'Hà Rosalee CSKH', department: 'CSKH' };
const suffixWorld = async () => world([ROSA, ROSA_CSKH], [
  { id: 'r1', seller: ROSA.id, status: 1, createdAt: '2026-11-05T02:00:00', closedAt: '2026-11-05T02:00:00', confirmedAt: '2026-11-05T02:00:00', net: 70000, phone: '0000000004' },
  { id: 'r2', seller: ROSA_CSKH.id, status: 1, createdAt: '2026-11-05T02:20:00', closedAt: '2026-11-05T02:20:00', confirmedAt: '2026-11-05T02:20:00', net: 90000, phone: '0000000005' },
]);
const ids = (raw: Awaited<ReturnType<typeof world>>, sql: string) => (raw.prepare(sql).all() as { user_id: string }[]).map((r) => r.user_id).sort();

void test('Mục 4 sau khi thống nhất: chỉ tính đúng hậu tố, mỗi người một bộ phận', async () => {
  try {
    const raw = await suffixWorld();
    assert.deepEqual(ids(raw, `SELECT user_id FROM pos_users WHERE user_id IN ${COUNTED_STAFF}`), [ROSA_CSKH.id]);
    const sale = totalOf(await get(overviewGET, '/api/reports/overview', { start: TODAY, end: TODAY, team: 'sale', groupBy: 'day' }), 'current').closedNet;
    const cskh = totalOf(await get(overviewGET, '/api/reports/overview', { start: TODAY, end: TODAY, team: 'cskh', groupBy: 'day' }), 'current').closedNet;
    assert.deepEqual({ sale, cskh }, { sale: 0, cskh: 90000 });
  } finally { done(); }
});

// ---- Mục 5 (đã sửa): bấm số ở Tổng quan POS khi đang lọc nhóm đơn ----
// Ô Sale của 4 bảng Tổng quan POS lọc nhóm Kháng sinh; Tổng quan Sale trước đây mở mọi nhóm nên số khác ô vừa bấm.
// Nay trang nhận nhóm đơn qua gợi ý điều hướng và gửi productSegment cho cùng báo cáo overview (app/team-overview-view.tsx).
// Thẻ theo POS (27/11/2026): Gentadox chỉ là thẻ ở POS Siêu Vô Gạo (POS khác xếp Khác), nên mục này dựng đơn ở Siêu Vô Gạo.
const SEG_POS = 'sieu-vo-gao';
const segWorld = async () => world([SALE], [
  { id: 'g1', seller: SALE.id, status: 1, createdAt: '2026-11-05T02:00:00', closedAt: '2026-11-05T02:00:00', confirmedAt: '2026-11-05T02:00:00', net: 110000, phone: '0000000006', item: 'Gentadox 100ml' },
  { id: 'h1', seller: SALE.id, status: 1, createdAt: '2026-11-05T02:40:00', closedAt: '2026-11-05T02:40:00', confirmedAt: '2026-11-05T02:40:00', net: 60000, phone: '0000000007', item: 'Men tiêu hoá' },
], SEG_POS);

void test('Mục 5: Tổng quan Sale nhận nhóm đơn thì khớp ô Sale vừa bấm ở Tổng quan POS', async () => {
  try {
    await segWorld();
    const clicked = (await get(sectionsGET, '/api/reports/sections', { posIds: SEG_POS, start: TODAY, end: TODAY, productSegment: 'gentadox' })).sale as { net: number };
    const kept = totalOf(await get(overviewGET, '/api/reports/overview', { posIds: SEG_POS, start: TODAY, end: TODAY, team: 'sale', groupBy: 'day', compare: 'previous', productSegment: 'gentadox' }), 'current');
    const lost = totalOf(await get(overviewGET, '/api/reports/overview', { posIds: SEG_POS, start: TODAY, end: TODAY, team: 'sale', groupBy: 'day', compare: 'previous' }), 'current');
    assert.equal(clicked.net, 110000);
    assert.equal(kept.closedNet, clicked.net);
    // Mất bộ lọc (cách cũ): Tổng quan Sale cộng cả nhóm Khác.
    assert.equal(lost.closedNet, 170000);
  } finally { done(); }
});
