import assert from 'node:assert/strict';
import test from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs } from './support/session';
import { hrSnapshot } from '../lib/demo/world';
import { demoHrApp, demoHrOrg, demoHrOverview, demoHrPeople, demoHrPerson } from '../lib/demo/hr-app';

// S15 (plan sửa app iPhone lần 2, 16/12/2026): số ảo app lấy từ web phải tự khớp — tổng = cộng các phần, số ở thẻ = số dòng danh sách,
// chi tiết đơn khớp danh sách. Kiểm trên thế giới demo (cùng nguồn với tiến trình số ảo). Phần cuộc gọi / khách cần đồng bộ khách
// nên kiểm ở scripts/dev/kiem-so-ao-app.mjs trên tiến trình số ảo chạy thật.
const NOW = Date.parse('2026-12-16T08:00:00Z');
const DAYS = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'];
const sum = <T>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + (f(r) || 0), 0);

async function get<T>(url: string): Promise<T> {
  const path = url.split('?')[0];
  const mod = (await import(`../app${path}/route.ts`)) as { GET: (r: Request) => Promise<Response> };
  const r = await mod.GET(new Request(`https://test.invalid${url}`));
  assert.equal(r.status, 200, `${url}: ${r.status}`);
  return r.json() as Promise<T>;
}

void test('S15 số ảo khớp: Tổng quan (tổng = cộng POS = cộng ngày = cộng người), Vận đơn theo hãng (tổng = cộng hãng), chi tiết đơn khớp danh sách', async (t) => {
  const realNow = Date.now;
  Date.now = () => NOW;
  t.after(() => { Date.now = realNow; });
  const { raw } = await demoWorld(DAYS, NOW);
  await loginAs(raw, 'director');
  // Phiên hết hạn theo giờ thật (Date.now giả là 16/12): đặt hạn xa để test không hỏng khi chạy sau ngày đó.
  raw.prepare("UPDATE sessions SET expires_at='2099-01-01T00:00:00.000Z'").run();
  const S = DAYS[0], E = DAYS[6];

  type Tot = { orders: number; net: number; closedOrders: number; closedNet: number };
  const ov = await get<{ current: { total: Tot; byPos: Tot[]; series: Tot[]; byEmployee: Tot[] } }>(`/api/reports/overview?posIds=&team=all&start=${S}&end=${E}&groupBy=day&compare=previous`);
  const c = ov.current;
  assert.ok(c.total.orders > 100, 'thế giới demo có đủ đơn');
  for (const k of ['orders', 'net', 'closedOrders', 'closedNet'] as const) {
    assert.equal(sum(c.byPos, (r) => r[k]), c.total[k], `tổng ${k} = cộng POS`);
    assert.equal(sum(c.series, (r) => r[k]), c.total[k], `tổng ${k} = cộng ngày`);
    assert.equal(sum(c.byEmployee, (r) => r[k]), c.total[k], `tổng ${k} = cộng người`);
  }
  // Cùng chỉ số, cùng kỳ, cùng POS: lọc từng POS ra đúng phần của POS đó trong bảng toàn công ty.
  const one = (c.byPos as (Tot & { posId: string })[]).find((r) => r.orders > 0)!;
  const ovOne = await get<{ current: { total: Tot } }>(`/api/reports/overview?posIds=${one.posId}&team=all&start=${S}&end=${E}&groupBy=day&compare=previous`);
  assert.equal(ovOne.current.total.orders, one.orders);
  assert.equal(ovOne.current.total.net, one.net);

  type Car = { carrier: string; orders: number; shipping: number; delivered: number; returned: number; cancelled: number; net: number };
  const vc = await get<{ rows: Car[]; total: Car }>(`/api/reports/van-don-carriers?start=${S}&end=${E}&posIds=`);
  assert.ok(vc.rows.length > 1);
  for (const k of ['orders', 'shipping', 'delivered', 'returned', 'cancelled', 'net'] as const) assert.equal(sum(vc.rows, (r) => r[k]), vc.total[k], `Vận đơn ${k}: tổng = cộng hãng`);
  for (const r of vc.rows) assert.ok(r.shipping + r.delivered + r.returned + r.cancelled <= r.orders, `${r.carrier}: các trạng thái không vượt số đơn`);
  // Phần trăm theo hãng app tự tính từ các dòng: cộng đủ 100%.
  assert.ok(Math.abs(sum(vc.rows, (r) => (r.orders / vc.total.orders) * 100) - 100) < 1e-9);

  type Row = { id: string; posId: string; statusName: string; net: number; customer: string; createdAt: string; sellerName: string | null };
  const list = await get<{ orders: Row[] }>(`/api/raw/orders?posIds=&start=${S}&end=${E}&page=1&size=50`);
  assert.ok(list.orders.length >= 10);
  for (const o of list.orders.slice(0, 10)) {
    const d = await get<Row>(`/api/raw/orders/detail?id=${encodeURIComponent(o.id)}`);
    for (const k of ['id', 'posId', 'statusName', 'net', 'customer', 'createdAt', 'sellerName'] as const) assert.equal(d[k], o[k], `đơn ${o.id}: ${k} chi tiết = danh sách`);
  }
});

void test('S15 Nhân sự giả cho app: Tổng quan = cộng chi nhánh = số người đang làm ở Danh sách; Sơ đồ chỉ người đang làm; Hồ sơ mở được mọi người', () => {
  const s = hrSnapshot(), today = '2026-12-16';
  const ov = demoHrOverview(s, '2026-12-01', today);
  assert.equal(sum(ov.offices, (o) => o.headcount ?? 0), ov.total.end, 'quân số = cộng chi nhánh');
  assert.equal(sum(ov.offices, (o) => o.joined ?? 0), ov.total.joined);
  assert.equal(sum(ov.offices, (o) => o.left ?? 0), ov.total.left);
  assert.equal(ov.joined.length, ov.total.joined, 'danh sách vào = số vào');
  assert.equal(ov.left.length, ov.total.left, 'danh sách nghỉ = số nghỉ');
  assert.equal(ov.series.length, 12);
  assert.equal(ov.series.at(-1)!.headcount, ov.total.end, 'điểm tháng này = quân số cuối kỳ');
  assert.equal(ov.pending, 0);

  const people = demoHrPeople(s);
  assert.equal(people.people.length, s.employees.length);
  const working = people.people.filter((p) => p.status !== 'da_nghi' && (!p.left_on || p.left_on > today));
  assert.equal(working.length, ov.total.end, 'người đang làm ở Danh sách = quân số Tổng quan');
  assert.equal(sum(ov.departments, (d) => d.headcount ?? 0) + ov.unplaced, ov.total.end, 'cộng phòng + chưa xếp = quân số');
  for (const p of people.people) {
    assert.ok(!('cccd' in p) && !('bank_account' in p) && !('address' in p), 'không trường nhạy cảm');
    const d = demoHrPerson(s, p.id, today)!;
    assert.equal(d.employee.id, p.id);
    assert.equal(d.employee.full_name, p.full_name);
    assert.ok(d.posAccounts.length > 0, 'có tài khoản POS để web tổng ghép hiệu suất');
  }
  assert.equal(demoHrPerson(s, 'khong-co', today), null);

  const org = demoHrOrg(s, today);
  const ids = new Set(working.map((p) => p.id));
  for (const u of org.units) for (const m of u.members) assert.ok(ids.has(m.id), `${u.name}: thành viên phải đang làm`);
  assert.ok(org.units.some((u) => u.head), 'có người đứng đầu');

  // Đường chuyển: đủ 4 đường app gọi + duyệt trống; đường khác null (giữ 503 như cũ).
  for (const p of ['/api/v1/app/people', '/api/v1/app/org', '/api/v1/app/overview?from=2026-12-01&to=2026-12-16', `/api/v1/app/person?id=${people.people[0].id}`, '/api/v1/app/approvals?state=pending'])
    assert.equal(demoHrApp(s, p, today)!.status, 200, p);
  assert.equal(demoHrApp(s, '/api/v1/app/person?id=x', today)!.status, 404);
  assert.equal(demoHrApp(s, '/api/v1/app/overview?from=2026-12-10&to=2026-12-01', today)!.status, 400);
  assert.equal(demoHrApp(s, '/api/v1/employees', today), null);
});
