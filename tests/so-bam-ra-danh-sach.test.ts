// Bấm một con số trên app thì danh sách mở ra phải đúng các đơn tạo ra số đó (25/12/2026): gọi báo cáo lấy con số, gọi /api/raw/orders?dem=<khoá> như app gọi,
// rồi so số đơn (và tiền, số SĐT) của hai bên. Đổi cách tính một báo cáo mà quên khoá của nó ở lib/pancake/raw-orders-dung-so.ts thì bài này đỏ. Số và tên là ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GET } from '../app/api/raw/orders/route';
import { batchesReport } from '../lib/reports/batches-report';
import { callsReport } from '../lib/reports/calls-report';
import { overviewReport } from '../lib/reports/overview-report';
import { pipelineReport } from '../lib/reports/pipeline-report';
import { shiftReport } from '../lib/reports/shift-report';
import { vanDonByPos } from '../lib/reports/van-don-by-pos';
import { vanDonReport } from '../lib/reports/van-don-report';
import { POS } from '../lib/shared/report-model';
import { addDays, vnRangeUtc } from '../lib/shared/report-time';
import { withSegLens } from '../lib/shared/seg-lens';
import type { HrUnit, Team } from '../lib/teams/team';
import { oldClosedSql, sumOld } from '../lib/zalo/don-cu';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';

const START = '2026-10-08', END = '2026-10-12', MOI_POS = POS.map((p) => p.id), WT = 'wt_11111111-1111-4111-8111-111111111111';
const loc = (...ma: number[]) => `loc=${encodeURIComponent(JSON.stringify([{ f: 'status', m: 'in', v: ma.map(String) }]))}`;
type Dong = { total: { orders: number; phones: number; net: number }; orders: { id: string; net: number | null }[]; hasMore: boolean };
const goi = async (them: string) => { const r = await GET(new Request(`http://local/api/raw/orders?${them}`)); return { status: r.status, body: await r.json() as Dong }; };

const the = await (async () => {
  const w = await demoWorld(Array.from({ length: 12 }, (_, i) => addDays('2026-10-01', i)), Date.parse('2026-10-12T14:00:00Z'));
  const ids = (dk: string) => (w.raw.prepare(`SELECT id FROM raw_pos_orders WHERE ${dk} ORDER BY id`).all() as { id: string }[]).map((r) => r.id);
  const sua = (dk: string, moi: number, gan: string) => ids(dk).filter((_, i) => i % moi === 0).forEach((id) => w.raw.prepare(`UPDATE raw_pos_orders SET ${gan} WHERE id=?`).run(id));
  // Các ca dễ lệch: đơn chưa có người bán, người bán không có hậu tố, đơn chốt / gửi khác ngày tạo, gửi rồi hủy, một SĐT hai đơn, đơn trống SĐT, net trống.
  sua('1=1', 23, 'seller_id=NULL'); sua('seller_id IS NOT NULL', 19, "seller_id='nguoi-la'"); sua('seller_id IS NOT NULL', 17, "seller_id='nguoi-ngoai'");
  w.raw.exec("INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at,department) SELECT id||':'||n.v,id,n.v,'Người Ảo Không Hậu Tố',1,'2026-10-01','Kho' FROM pos_shops,(SELECT 'nguoi-la' AS v UNION SELECT 'nguoi-ngoai') n");
  sua('first_closed_at IS NOT NULL', 5, "first_closed_at=datetime(first_closed_at,'+1 day')"); sua('status_code IN (2,3)', 1, 'first_sent_at=COALESCE(first_sent_at,created_at)');
  sua('first_sent_at IS NOT NULL', 9, 'status_code=6'); sua('1=1', 31, 'status_code=17'); sua('1=1', 37, 'status_code=7'); sua('1=1', 41, 'phone=NULL'); sua('1=1', 13, 'net_total=NULL');
  sua('phone IS NOT NULL', 11, "phone='0900000777'"); sua('first_confirmed_at IS NOT NULL AND seller_id IS NOT NULL', 4, "first_confirmed_by='nguoi-la'");
  w.raw.exec("UPDATE raw_pos_orders SET created_at=REPLACE(created_at,' ','T'), first_closed_at=REPLACE(first_closed_at,' ','T'), first_sent_at=REPLACE(first_sent_at,' ','T'), seller_assigned_at=REPLACE(seller_assigned_at,' ','T')");
  const sale = (w.raw.prepare("SELECT u.user_id AS id FROM pos_users u WHERE u.name LIKE '%SALE%' GROUP BY 1 ORDER BY (SELECT COUNT(*) FROM raw_pos_orders o WHERE o.seller_id=u.user_id) DESC LIMIT 3").all() as { id: string }[]).map((r) => r.id);
  w.raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('web_teams_v1',?,'x') ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify([{ id: WT, name: 'Team Ảo', dept: 'sale', office: null, memberIds: [...sale, 'nguoi-la'] }]));
  // Người chốt khác người bán mà cũng có đơn của SĐT đó trong khung: số chốt tính cho người chốt.
  w.raw.prepare("UPDATE raw_pos_orders SET first_confirmed_by=? WHERE phone='0900000777' AND seller_id<>?").run(sale[0], sale[0]);
  sua(`seller_id='${sale[1]}' AND status_code NOT IN (6,7)`, 2, `phone='0900000777',first_confirmed_by='${sale[0]}'`); sua(`seller_id='${sale[0]}' AND status_code<>7`, 2, "phone='0900000777'");
  w.raw.prepare('INSERT INTO staff_settings (user_id,shift_start,shift_end,updated_at) VALUES (?,9,15,?),(?,13,20,?)').run(sale[0], 'x', sale[1], 'x');
  w.raw.exec(`DELETE FROM customer_stats; INSERT INTO customer_stats (id,pos_id,phone,seller_id,first_assigned_at,updated_at)
    SELECT pos_id||':'||phone,pos_id,phone,(SELECT x.seller_id FROM raw_pos_orders x WHERE x.pos_id=o.pos_id AND x.phone=o.phone ORDER BY x.created_at DESC,x.id LIMIT 1),MIN(seller_assigned_at),'x' FROM raw_pos_orders o WHERE phone IS NOT NULL AND phone<>'' GROUP BY pos_id,phone`);
  // Một team bên web nhân sự có người chưa mang hậu tố: trang Vận đơn vẫn tính, Tổng quan thì không.
  const hr = w.raw.prepare("SELECT department_id AS id, team AS dept FROM hr_pos_team t WHERE team IN ('sale','cskh') AND EXISTS (SELECT 1 FROM hr_departments d WHERE d.id=t.department_id AND d.kind='team' AND d.active=1) GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 1").get() as { id: string; dept: 'sale' | 'cskh' };
  w.raw.prepare("INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,department_id,status) VALUES ('nguoi-ngoai','nv-ao','Người Ảo Không Hậu Tố',?,'Team Ảo',?,'dang_lam')").run(hr.dept, hr.id);
  return { ...w, hr: { id: hr.id, name: 'Team nhân sự ảo', dept: hr.dept } as HrUnit };
})();
const unit: HrUnit = { id: WT, name: 'Team Ảo', dept: 'sale' };

/** So một con số với danh sách: dòng tổng, và đếm thật qua từng trang (trang cuối phải khớp). */
async function so(ten: string, cho: { orders?: number; net?: number; phones?: number }, q: string, lat = false) {
  const g = `start=${START}&end=${END}&${q}`.replace(/start=[^&]*&end=[^&]*&(?=start=)/, '');
  const { status, body } = await goi(`${g}&only=total`);
  assert.equal(status, 200, ten);
  if (cho.orders !== undefined) assert.equal(body.total.orders, cho.orders, `${ten}: số đơn`);
  if (cho.phones !== undefined) assert.equal(body.total.phones, cho.phones, `${ten}: số SĐT`);
  if (cho.net !== undefined) assert.ok(Math.abs(body.total.net - cho.net) < 1, `${ten}: tiền ${body.total.net} và ${cho.net}`);
  if (!lat) return body.total;
  const thay = new Set<string>(); let net = 0;
  for (let p = 1, con = true; con; p++) { const t = (await goi(`${g}&page=${p}&size=100`)).body; for (const o of t.orders) { thay.add(o.id); net += Number(o.net ?? 0); } con = t.hasMore; }
  assert.equal(thay.size, body.total.orders, `${ten}: số dòng lật hết các trang`);
  assert.ok(Math.abs(net - body.total.net) < 1, `${ten}: tiền từng dòng`);
  return body.total;
}

void test('Tổng quan, Sale, CSKH: đơn chốt, 6 nhóm trạng thái, đơn tạo, số chia, từng người, từng POS', async () => {
  await loginAs(the.raw, 'owner');
  try {
    for (const [team, u, them] of [['all', null, ''], ['sale', null, '&team=sale'], ['cskh', null, '&team=cskh'], ['sale', unit, `&team=sale&hrTeam=${WT}`], ['sale', unit, `&hrTeam=${WT}`], [the.hr.dept, the.hr, `&hrTeam=${the.hr.id}`]] as [Team, HrUnit | null, string][]) for (const pos of [MOI_POS, ['sieu-vo-gao']]) {
      const r = (await overviewReport({ posIds: pos, start: START, end: END, team, unit: u })).current as unknown as { total: Record<string, number>; byEmployee: (Record<string, number> & { sellerId: string })[] };
      const q = `posIds=${pos.join(',')}${them}`, t = r.total;
      assert.ok(t.closedOrders > 0, 'dữ liệu thử có đơn chốt');
      await so(`${team} chốt`, { orders: t.closedOrders, net: t.closedNet }, `${q}&group=closed&basis=created&dem=tong-quan`, pos.length === 1);
      await so(`${team} tạo`, { orders: t.orders }, `${q}&basis=created&dem=don-tao`);
      await so(`${team} chia`, { orders: t.assignedOrders }, `${q}&basis=created&dem=don-chia`);
      for (const [g, o] of [['new', 'newOrders'], ['confirmed', 'confirmedOrders'], ['shipping', 'shippingOrders'], ['delivered', 'deliveredOrders'], ['returned', 'returnedOrders'], ['cancelled', 'cancelledOrders']]) {
        if (typeof t[o] === 'number') await so(`${team} ${g}`, { orders: t[o] }, `${q}&group=${g}&basis=created&dem=tong-quan`);
      }
      for (const e of r.byEmployee) await so(`${team} người ${e.sellerId || 'chưa gán'}`, { orders: e.closedOrders, net: e.closedNet }, `${q}&group=closed&basis=created&dem=tong-quan&sellerId=${encodeURIComponent(e.sellerId || '__none')}`);
    }
  } finally { logout(); }
});

void test('Vận hành đơn: mọi bậc theo ngày tạo và theo giờ chốt, từng người, chưa gán', async () => {
  await loginAs(the.raw, 'owner');
  const MA: Record<string, number[]> = { unconfirmed: [0], closed: [17, 1, 8, 9, 11, 12, 13, 20, 2, 3, 16, 4, 5, 15, 6], processing: [17, 1, 8, 9, 11, 12, 13, 20], pending: [17], cancelled: [6], shipping: [2], delivered: [3, 16], returned: [4, 5, 15], shipped: [2, 3, 16, 4, 5, 15], confirmed: [1], packing: [8], waiting: [9], other: [11, 12, 13, 20] };
  try {
    for (const [basis, khoa] of [['created', 'basis=created&dem=hanh-trinh'], ['confirmed', 'basis=confirmed&dem=vao-cho-xn']] as const) for (const team of ['all', 'sale'] as Team[]) {
      const r = await pipelineReport(MOI_POS, START, END, basis, team, { sql: '', binds: [] });
      for (const [b, ma] of Object.entries(MA)) {
        const x = r.total[b as keyof typeof r.total];
        await so(`${basis} ${team} ${b}`, { orders: x.orders, net: x.net }, `team=${team}&${khoa}&${loc(...ma)}`);
      }
      for (const e of r.byEmployee) await so(`${basis} ${team} ${e.name}`, { orders: e.buckets.closed.orders }, `team=${team}&${khoa}&${loc(...MA.closed)}&sellerId=${encodeURIComponent(e.sellerId || '__none')}`);
    }
  } finally { logout(); }
});

void test('Vận đơn: trang Vận đơn cả bộ phận và từng team, bảng Theo dự án chia Sale / CSKH / Khác', async () => {
  await loginAs(the.raw, 'owner');
  try {
    for (const u of [null, unit, the.hr]) {
      const them = u ? `&hrTeam=${u.id}` : '', t = (await vanDonReport(the.db, MOI_POS, START, END, { unit: u }, true)).total;
      await so('vào chờ XN', { orders: t.closed, net: t.closedNet }, `dem=vao-cho-xn&basis=confirmed${them}`, true);
      await so('chuyển đi', { orders: t.sent, net: t.sentNet }, `dem=chuyen-di&basis=sent&group=shipped${them}`);
      await so('đã nhận', { orders: t.delivered }, `dem=chuyen-di&basis=sent&group=delivered${them}`);
      await so('hoàn', { orders: t.returned }, `dem=chuyen-di&basis=sent&group=returned${them}`);
    }
    const b = await vanDonByPos(the.db, MOI_POS, START, END, undefined, (id) => id);
    assert.ok(b.total.total > 0 && b.total.other > 0, 'dữ liệu thử có đủ cột');
    for (const r of [...b.rows, { ...b.total, posId: MOI_POS.join(','), name: MOI_POS.join(',') }]) {
      const q = `posIds=${r.name}&dem=chuyen-di&basis=sent`;
      await so(`${r.name} tổng`, { orders: r.total, net: r.net }, q);
      for (const [cot, vd] of [['sale', 'sale'], ['cskh', 'cskh'], ['other', 'khac']] as const) await so(`${r.name} ${cot}`, { orders: r[cot] }, `${q}&vdDept=${vd}`);
    }
  } finally { logout(); }
});

void test('Trong ca: số nhận, số chốt, đơn chốt nóng của từng ca, từng người, kể cả ca cá nhân', async () => {
  await loginAs(the.raw, 'owner');
  try {
    for (const shift of ['night', 'morning', 'afternoon', 'evening', 'day', 'personal']) for (const team of ['all', 'sale']) {
      const r = await shiftReport({ role: 'owner' }, new URLSearchParams({ shift, team }), MOI_POS, END, '2026-10-10');
      const q = `start=2026-10-10&end=2026-10-10&team=${team}&dem=trong-ca&shift=${shift}`;
      await so(`${shift} nhận`, { phones: r.total.received }, q); await so(`${shift} chốt`, { phones: r.total.closed, orders: r.total.hotOrders, net: r.total.hotValue }, `${q}&group=closed`);
      for (const s of r.staff) {
        await so(`${shift} ${s.name} nhận`, { phones: s.received }, `${q}&sellerId=${encodeURIComponent(s.employeeId)}`);
        await so(`${shift} ${s.name} chốt`, { phones: s.closed, orders: s.hotOrders }, `${q}&group=closed&sellerId=${encodeURIComponent(s.employeeId)}`);
      }
    }
  } finally { logout(); }
});

void test('Data được cấp, Chốt đơn cũ, cột Đơn chốt của Cuộc gọi', async () => {
  await loginAs(the.raw, 'owner');
  try {
    const { startUtc, endUtc } = vnRangeUtc(START, END);
    const d = await batchesReport(MOI_POS, START, END, 'all');
    assert.ok(d.batches.length > 3);
    for (const b of d.batches) await so(`data ${b.posId} ${b.sellerName}`, { orders: b.received }, `posIds=${b.posId}&dem=data-cap&basis=assigned&sellerId=${encodeURIComponent(b.sellerId || '__none')}`);
    const cu = sumOld((await the.db.prepare(oldClosedSql(MOI_POS.length, 'created_at')).bind(...MOI_POS, startUtc, endUtc, startUtc).all()).results as never);
    assert.ok(cu.total.orders > 0);
    await so('đơn cũ', cu.total, 'dem=chot-don-cu&basis=confirmed', true);
    for (const [id, x] of Object.entries(cu.byId)) await so(`đơn cũ ${id}`, x, `dem=chot-don-cu&basis=confirmed&sellerId=${encodeURIComponent(id)}`);
    for (const team of ['all', 'cskh'] as Team[]) for (const s of (await callsReport({ posIds: MOI_POS, start: START, end: END, team, unit: null })).staff) {
      await so(`cuộc gọi ${s.name}`, { orders: s.orders, net: s.net }, `team=${team}&dem=cuoc-goi&group=closed&basis=created&sellerId=${encodeURIComponent(s.authorId)}`);
    }
  } finally { logout(); }
});

void test('Gửi sai thì báo 400; không gửi dem thì các ô kèm theo không có tác dụng', async () => {
  await loginAs(the.raw, 'owner');
  try {
    for (const q of ['dem=la', 'dem=constructor', 'dem=trong-ca&shift=la', 'dem=chuyen-di&vdDept=la', 'dem=tong-quan&vdDept=sale']) assert.equal((await goi(`start=${START}&end=${END}&${q}`)).status, 400, q);
    assert.equal((await goi('dem=tong-quan&only=total')).status, 400, 'thiếu khoảng ngày');
    const web = await goi(`start=${START}&end=${END}`), them = await goi(`start=${START}&end=${END}&only=total&shift=night&vdDept=sale&hrTeam=${WT}`);
    assert.deepEqual(them, web); assert.equal('total' in web.body, false);
  } finally { logout(); }
});

void test('Không mở thêm quyền: tài khoản bị giới hạn không thấy đơn nào ngoài danh sách cũ của mình', async () => {
  const KHOA = ['tong-quan', 'don-tao', 'don-chia', 'cuoc-goi', 'hanh-trinh', 'vao-cho-xn', 'chuyen-di', 'chot-don-cu', 'trong-ca', 'data-cap'];
  const het = async (q: string) => { const ra = new Set<string>(); for (let p = 1, con = true; con; p++) { const t = await goi(`${q}&page=${p}&size=100`); assert.equal(t.status, 200, q); t.body.orders.forEach((o) => ra.add(o.id)); con = t.body.hasMore; } return ra; };
  try {
    await loginAs(the.raw, 'lead', { views: ['raw-orders'], team: 'sale', posIds: ['sieu-vo-gao', 'oxytetra'] });
    const duoc = await het('team=sale');
    assert.ok(duoc.size > 0);
    for (const k of KHOA) for (const them of ['', `&hrTeam=${WT}`]) for (const id of await het(`team=sale&start=2026-10-01&end=${END}&dem=${k}${them}`)) assert.ok(duoc.has(id), `${k}${them}: ${id}`);
    logout(); await loginAs(the.raw, 'owner');
    const trong = async (q: string) => withSegLens(new URL(`https://x/api/raw/orders?wscope=${WT}`), () => het(q));
    const cuaTeam = await trong('');
    assert.ok(cuaTeam.size > 0 && [...cuaTeam].length < (await het('')).size, 'phạm vi Mentor hẹp hơn chủ');
    for (const k of KHOA) for (const them of ['', '&sellerId=__none', '&sellerId=nguoi-la']) for (const id of await trong(`start=2026-10-01&end=${END}&dem=${k}${them}`)) assert.ok(cuaTeam.has(id), `Mentor ${k}${them}: ${id}`);
  } finally { logout(); }
});
