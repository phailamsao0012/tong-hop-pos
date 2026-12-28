// Top 1-2-3 từng bộ phận (28/12/2026): xếp theo chỉ số chủ hệ thống đặt, số khớp trang bộ phận, nhân viên chỉ nhận ba dòng đầu và dòng của mình. Số ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { GET as docTop } from '../app/api/top/route';
import { GET as docCaiDat, PUT as datCaiDat } from '../app/api/top-cai-dat/route';
import { GET as docTongQuan } from '../app/api/reports/overview/route';
import { GET as docMkt } from '../app/api/reports/marketing/route';
import { ALL_VIEWS, scopeApi } from '../lib/auth/access';
import { getSessionUser } from '../lib/auth/auth';
import { catTop, docCaiDatTop, kiemCaiDatTop, xepTop, type NguoiTop, type TraLoiTop } from '../lib/reports/top-xep';
import { withSegLens } from '../lib/shared/seg-lens';

const n = (id: string, doanhThu: number, don: number, mau = 100, chot = don): NguoiTop => ({ id, ten: `Người ${id}`, mauTiLe: mau, so: { doanhThu, don, giaTriDon: don ? doanhThu / don : null, tiLeChot: mau ? chot / mau * 100 : null, soVe: null } });

void test('xếp hạng: đúng chỉ số, bằng nhau thì xét doanh thu, chưa có số hoặc chưa đủ mẫu thì không có hạng', () => {
  const ds = [n('a', 100, 5), n('b', 300, 5), n('c', 200, 9), n('d', 50, 1, 1), n('e', 0, 0)];
  const hang = (chiSo: Parameters<typeof xepTop>[1]['chiSo'], toiThieu = 2) => xepTop(ds, { chiSo, toiThieu }).map((r) => `${r.id}${r.hang ?? r.lyDo}`);
  assert.deepEqual(hang('doanh_thu'), ['b1', 'c2', 'a3', 'd4', 'echua_co_so']);
  assert.deepEqual(hang('so_don'), ['c1', 'b2', 'a3', 'd4', 'echua_co_so']);
  // d chốt 1 trên 1 số (100%) nhưng chưa đủ 2 số nên không được đứng Top 1.
  assert.deepEqual(hang('ti_le_chot'), ['c1', 'b2', 'a3', 'dchua_du_mau', 'echua_co_so']);
  assert.equal(hang('ti_le_chot', 1)[0], 'd1');
  assert.deepEqual(hang('gia_tri_don'), ['b1', 'c2', 'a3', 'dchua_du_mau', 'echua_co_so']);
});

void test('cắt theo người xem: nhân viên ba dòng đầu và dòng của mình, không có mã người khác', () => {
  const xep = xepTop([n('a', 5, 1), n('b', 4, 1), n('c', 3, 1), n('d', 2, 1), n('e', 1, 1)], { chiSo: 'doanh_thu', toiThieu: 1 });
  const nv = catTop(xep, { caBang: false, minh: ['e'], xemDuoc: ['e'] });
  assert.deepEqual(nv.dong.map((r) => r.ten), ['Người a', 'Người b', 'Người c']);
  assert.ok(nv.dong.every((r) => !('id' in r)));
  assert.deepEqual([nv.minh?.hang, nv.minh?.id, nv.soNguoi], [5, 'e', 5]);
  assert.ok(!JSON.stringify(nv).includes('Người d'));
  const ld = catTop(xep, { caBang: true, minh: [], xemDuoc: ['d'] });
  assert.deepEqual([ld.dong.length, ld.minh, ld.dong.filter((r) => r.id).map((r) => r.id)], [5, null, ['d']]);
  assert.equal(catTop(xep, { caBang: true, minh: [], xemDuoc: null }).dong[4].id, 'e');
});

void test('cài đặt: hỏng thì theo doanh thu; CSKH không nhận tỉ lệ chốt', () => {
  assert.deepEqual(docCaiDatTop('hỏng').cskh, { chiSo: 'doanh_thu', toiThieu: 10 });
  assert.deepEqual(docCaiDatTop('{"sale":{"chiSo":"ti_le_chot","toiThieu":20},"cskh":{"chiSo":"ti_le_chot","toiThieu":20}}'), { sale: { chiSo: 'ti_le_chot', toiThieu: 20 }, cskh: { chiSo: 'doanh_thu', toiThieu: 10 }, mkt: { chiSo: 'doanh_thu', toiThieu: 10 } });
  const du = { sale: { chiSo: 'so_don', toiThieu: 5 }, cskh: { chiSo: 'so_don', toiThieu: 5 }, mkt: { chiSo: 'so_ve', toiThieu: 5 } };
  assert.deepEqual(kiemCaiDatTop(du), du);
  for (const sai of [null, {}, { ...du, cskh: { chiSo: 'ti_le_chot', toiThieu: 5 } }, { ...du, sale: { chiSo: 'so_ve', toiThieu: 5 } }, { ...du, sale: { chiSo: 'so_don', toiThieu: 0 } }, { ...du, sale: { chiSo: 'constructor', toiThieu: 5 } }]) assert.equal(kiemCaiDatTop(sai), null);
});

void test('số ảo: Top khớp trang bộ phận, từng vai trò nhận đúng phần', { timeout: 120000 }, async () => {
  const { raw } = await demoWorld(['2026-12-06', '2026-12-07', '2026-12-08'], Date.parse('2026-12-08T09:00:00.000Z'));
  const ky = 'start=2026-12-06&end=2026-12-08';
  /** Đi đúng đường của web: scopeApi thu hẹp, withSegLens áp phạm vi, rồi mới tới route. */
  const goi = async (GET: (q: Request) => Promise<Response>, path: string) => {
    const r = scopeApi((await getSessionUser())!, 'GET', new URL(`https://x${path}`));
    return r.blocked ? Response.json({ error: r.blocked }, { status: 403 }) : withSegLens(r.url, () => GET(new Request(r.url)));
  };
  const top = async (dept: string) => { const r = await goi(docTop, `/api/top?boPhan=${dept}&${ky}`); assert.equal(r.status, 200, await r.clone().text()); return await r.json() as TraLoiTop; };
  try {
    await loginAs(raw, 'owner');
    const chu = { sale: await top('sale'), cskh: await top('cskh'), mkt: await top('mkt') };
    for (const dept of ['sale', 'cskh'] as const) {
      const o = await (await goi(docTongQuan, `/api/reports/overview?${ky}&team=${dept}`)).json() as { current: { byEmployee: { sellerId: string; closedNet: number; closedOrders: number }[] } };
      const trang = o.current.byEmployee.filter((r) => r.sellerId && r.closedNet > 0).sort((a, b) => b.closedNet - a.closedNet);
      assert.ok(trang.length > 3);
      assert.deepEqual(chu[dept].dong.filter((r) => r.hang).map((r) => [r.so.doanhThu, r.so.don]), trang.map((r) => [r.closedNet, r.closedOrders]));
      assert.deepEqual([chu[dept].caBang, chu[dept].minh], [true, null]);
    }
    const m = await (await goi(docMkt, `/api/reports/marketing?${ky}&basis=created&stage=confirmed`)).json() as { byMarketer: { marketerId: string; newNet: number; createdNewPhones: number }[] };
    const theoMa = new Map(m.byMarketer.map((r) => [r.marketerId, r]));
    assert.ok(chu.mkt.dong.length > 3);
    for (const r of chu.mkt.dong) assert.deepEqual([r.so.doanhThu, r.so.soVe], [theoMa.get(r.id!)!.newNet, theoMa.get(r.id!)!.createdNewPhones]);
    assert.ok(chu.cskh.dong.every((r) => r.so.tiLeChot === null));

    // Chủ hệ thống đổi chỉ số Sale sang số đơn: hiện ngay lần hỏi sau.
    const dat = await datCaiDat(new Request('https://x/api/top-cai-dat', { method: 'PUT', body: JSON.stringify({ sale: { chiSo: 'so_don', toiThieu: 3 }, cskh: { chiSo: 'doanh_thu', toiThieu: 10 }, mkt: { chiSo: 'so_ve', toiThieu: 10 } }) }));
    assert.equal(dat.status, 200);
    const don = (await top('sale')).dong.map((r) => r.so.don);
    assert.deepEqual(don, [...don].sort((a, b) => b - a));
    assert.equal((await top('mkt')).ten, 'Số về');
    logout();

    // Nhân viên Sale đứng cuối bảng.
    const cuoi = chu.sale.dong.filter((r) => r.hang).at(-1)!, thu4 = chu.sale.dong[3];
    const nv = await loginAs(raw, 'staff', { views: ALL_VIEWS, team: 'sale' });
    raw.prepare('UPDATE pos_users SET email=(SELECT email FROM users WHERE id=?) WHERE user_id=?').run(nv, cuoi.id!);
    const cua = await top('sale');
    assert.deepEqual([cua.caBang, cua.dong.length, cua.minh?.ten], [false, 3, cuoi.ten]);
    assert.ok(cua.minh!.hang! > 3 && cua.dong.every((r) => !r.id && !r.minh));
    const chuoi = JSON.stringify(cua);
    for (const r of chu.sale.dong) if (r.id !== cuoi.id) assert.ok(!chuoi.includes(r.id!), 'lộ mã người khác');
    if (!cua.dong.some((r) => r.ten === thu4.ten) && thu4.id !== cuoi.id) assert.ok(!chuoi.includes(thu4.ten));
    for (const khac of ['cskh', 'mkt']) assert.equal((await goi(docTop, `/api/top?boPhan=${khac}&${ky}`)).status, 403);
    assert.equal((await goi(docCaiDat, '/api/top-cai-dat')).status, 403);
    assert.equal((await docCaiDat()).status, 403);
    logout();

    // Tài khoản chưa nối với người trên POS: không có số nào.
    await loginAs(raw, 'staff', { views: ALL_VIEWS, team: 'sale' });
    assert.equal((await goi(docTop, `/api/top?boPhan=sale&${ky}`)).status, 403);
    logout();

    // Leader CSKH: cả bảng bộ phận mình, chỉ mở chi tiết được người trong team; không có Sale, MKT.
    const team = chu.cskh.dong.slice(0, 2).map((r) => r.id!);
    const ld = await loginAs(raw, 'lead', { views: ALL_VIEWS, team: 'all' });
    raw.prepare("INSERT INTO app_settings(key,value,updated_at) VALUES ('web_teams_v1',?,'2026-12-08') ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify([{ id: 'wt_00000000-0000-4000-8000-000000000001', name: 'Team ảo', dept: 'cskh', office: null, memberIds: team, leaderUserId: ld, mentorUserId: null }]));
    const l = await top('cskh');
    assert.deepEqual([l.caBang, l.dong.length, l.dong.filter((r) => r.id).map((r) => r.id)], [true, chu.cskh.dong.length, team]);
    assert.equal((await goi(docTop, `/api/top?boPhan=sale&${ky}`)).status, 403);
    logout();

    // Giám đốc bị khoá một bộ phận thì không xem Top bộ phận khác.
    await loginAs(raw, 'director', { views: ALL_VIEWS, team: 'cskh' });
    assert.equal((await goi(docTop, `/api/top?boPhan=cskh&${ky}`)).status, 200);
    assert.equal((await goi(docTop, `/api/top?boPhan=sale&${ky}`)).status, 403);
  } finally { logout(); raw.close(); }
});
