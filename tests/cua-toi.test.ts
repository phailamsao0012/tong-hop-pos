// Khối số tháng "Của tôi" (28/12/2026): bằng đúng số trang bộ phận của người đó, và chỉ có số của chính mình. Số ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { GET as docCaNhan } from '../app/api/app/ca-nhan/route';
import { GET as docCuocGoi } from '../app/api/reports/calls/route';
import { GET as docMkt } from '../app/api/reports/marketing/route';
import { GET as docMktCskh } from '../app/api/reports/marketing/cskh/route';
import { GET as docTongQuan } from '../app/api/reports/overview/route';
import { ALL_VIEWS } from '../lib/auth/access';
import { getSessionUser } from '../lib/auth/auth';
import { kyThang, soCuaToi, type SoCskh, type SoCuaToi, type SoMkt, type SoSale } from '../lib/reports/cua-toi';
import { POS } from '../lib/shared/report-model';
import { todayVn } from '../lib/shared/report-time';

void test('kỳ của một tháng: tháng này tới hôm nay, tháng cũ đủ ngày, tháng sau không có', () => {
  assert.deepEqual(kyThang('2026-12', '2026-12-08'), { start: '2026-12-01', end: '2026-12-08', soNgay: 31 });
  assert.deepEqual(kyThang('2026-02', '2026-12-08'), { start: '2026-02-01', end: '2026-02-28', soNgay: 28 });
  assert.equal(kyThang('2027-01', '2026-12-08'), null);
});

void test('số ảo: Của tôi khớp trang bộ phận, tài khoản chưa nối thì không có số', { timeout: 120000 }, async () => {
  const now = Date.parse('2026-12-08T09:00:00.000Z'), today = '2026-12-08', thang = '2026-12';
  const { raw, db } = await demoWorld(['2026-12-06', '2026-12-07', today], now), pos = POS.map((p) => p.id) as string[];
  const ky = `start=2026-12-01&end=${today}`;
  const doc = async <T>(GET: (q: Request) => Promise<Response>, path: string) => { const r = await GET(new Request(`https://x${path}`)); assert.equal(r.status, 200); return await r.json() as T; };
  const cua = async <T extends SoSale | SoCskh | SoMkt>(team: string, id: string) => {
    const uid = await loginAs(raw, 'staff', { views: ALL_VIEWS, team });
    raw.prepare('UPDATE pos_users SET email=NULL WHERE email=(SELECT email FROM users WHERE id=?)').run(uid);
    raw.prepare('UPDATE pos_users SET email=(SELECT email FROM users WHERE id=?) WHERE user_id=?').run(uid, id);
    const so = await soCuaToi(db, (await getSessionUser())!.phamVi, pos, thang, today, now);
    logout();
    return so as T & SoCuaToi;
  };
  try {
    await loginAs(raw, 'owner');
    type Dong = { sellerId: string; closedNet: number; closedOrders: number; orders: number; assignedOrders: number; groups: Record<string, { orders: number }> };
    const nguoi = async (team: string) => (await doc<{ current: { byEmployee: Dong[] } }>(docTongQuan, `/api/reports/overview?${ky}&team=${team}`)).current.byEmployee.filter((r) => r.sellerId && r.closedOrders > 0);
    const s = (await nguoi('sale'))[1], cs = await nguoi('cskh');
    // Hai người cùng ghi chú, để thấy khối chỉ đếm người đang xem. Khách: 1 vừa ghi, 1 quá 20 ngày, 1 chưa ghi lần nào, 1 của người khác.
    const [a, b] = cs.map((r) => r.sellerId);
    const gc = raw.prepare('INSERT INTO customer_notes (id,pos_id,customer_id,author_id,message,created_at,fetched_at) VALUES (?,?,?,?,?,?,?)');
    ([['n1', 'k1', a, 'hẹn mua thêm', '02:00'], ['n2', 'k1', a, 'gửi báo giá', '02:10'], ['n3', 'k2', a, 'knm', '03:00'], ['n4', 'k4', b, 'tư vấn', '03:30']] as const).forEach(([id, k, ai, chu, gio]) => gc.run(id, pos[0], k, ai, chu, `2026-12-07T${gio}:00`, '2026-12-07T04:00:00'));
    const kh = raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,phone,assigned_user_id,last_note_at,fetched_at) VALUES (?,?,?,?,?,?,?)');
    ([['k1', a, '2026-12-07T02:10:00'], ['k2', a, '2026-11-01T02:00:00'], ['k3', a, null], ['k4', b, null]] as const).forEach(([k, ai, luc], i) => kh.run(`${pos[0]}:${k}`, pos[0], k, `090000000${i}`, ai, luc, '2026-12-08'));
    const goi = (await doc<{ staff: { authorId: string; cuoc: number; notes: number; khongNgheMay: number }[] }>(docCuocGoi, `/api/reports/calls?${ky}`)).staff;
    const c = cs.find((r) => goi.some((g) => g.authorId === r.sellerId && g.cuoc > 0))!, g = goi.find((x) => x.authorId === c.sellerId)!;
    const mk = (await doc<{ byMarketer: { marketerId: string; newNet: number; newConfirmed: number; createdNewPhones: number }[] }>(docMkt, `/api/reports/marketing?${ky}&basis=created&stage=confirmed`)).byMarketer.filter((r) => r.newNet > 0)[0];
    const ch = (await doc<{ marketers: { id: string; orders: number; cskhOrders: number; cskhOrderRate: number }[] }>(docMktCskh, `/api/reports/marketing/cskh?${ky}`)).marketers.find((r) => r.id === mk.marketerId)!;
    raw.prepare('INSERT INTO ad_costs (id,day,marketer_id,amount,campaign,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').run('c1', '2026-12-07', mk.marketerId, 2000000, 'Sản phẩm ảo', '2026-12-07', '2026-12-07');
    raw.prepare('DELETE FROM targets WHERE month=?').run(thang);
    raw.prepare("INSERT INTO targets(id,month,scope,ref_id,revenue,closed_orders,updated_at) VALUES ('kpi1',?,'employee',?,31000000,0,'2026-12-01')").run(thang, s.sellerId);
    logout();

    const sale = await cua<SoSale>('sale', s.sellerId);
    assert.deepEqual([sale.boPhan, sale.doanhThu, sale.donChot, sale.soDuocChia, sale.donHoan], ['sale', s.closedNet, s.closedOrders, s.assignedOrders, s.groups.returned.orders]);
    assert.deepEqual([sale.kpi.mucTieu, Math.round(sale.kpi.denNay!)], [31000000, 8000000]);
    assert.ok(sale.tiLeChot! > 0 && sale.tiLeChot! <= 100);

    const cskh = await cua<SoCskh>('cskh', c.sellerId);
    assert.deepEqual([cskh.boPhan, cskh.doanhThu, cskh.donChot, cskh.cuocGoi, cskh.ghiChu, cskh.khongNgheMay], ['cskh', c.closedNet, c.closedOrders, g.cuoc, g.notes, g.khongNgheMay]);
    assert.deepEqual([cskh.cuocGoi, cskh.ghiChu, cskh.khongNgheMay], [2, 3, 1]);
    assert.deepEqual([cskh.kpi, 'tiLeChot' in cskh], [{ mucTieu: null, denNay: null, phanTram: null }, false]);
    assert.deepEqual([cskh.khachDangCam, cskh.khachChuaGhiChu, cskh.khachQua20Ngay, cskh.khachCanGoiLai], [3, 1, 1, 2]);

    const mkt = await cua<SoMkt>('mkt', mk.marketerId);
    assert.deepEqual([mkt.dtNew, mkt.donNew, mkt.soVe, mkt.donMkt, mkt.donCskhChot, mkt.tiLeCskhChotDon], [mk.newNet, mk.newConfirmed, mk.createdNewPhones, ch.orders, ch.cskhOrders, ch.cskhOrderRate]);
    assert.deepEqual([mkt.chiPhi, mkt.roas], [2000000, mkt.dtNew / 2000000]);

    // Route: chỉ tính khi xin; tháng sai bị từ chối; chưa nối hồ sơ thì soThang = null.
    await loginAs(raw, 'staff', { views: ALL_VIEWS, team: 'sale' });
    assert.ok(!('soThang' in await doc<object>(docCaNhan, '/api/app/ca-nhan')));
    assert.equal((await doc<{ soThang: null }>(docCaNhan, `/api/app/ca-nhan?so=1&thang=${todayVn().slice(0, 7)}`)).soThang, null);
    assert.equal((await docCaNhan(new Request('https://x/api/app/ca-nhan?so=1&thang=2026-13'))).status, 400);
  } finally { logout(); raw.close(); }
});
