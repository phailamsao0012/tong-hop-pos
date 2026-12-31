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
      assert.deepEqual([chu[dept].caBang, chu[dept].minh, chu[dept].trongTeam], [true, null, false]);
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

    const ghiTeam = (key: string, v: unknown) => raw.prepare("INSERT INTO app_settings(key,value,updated_at) VALUES (?,?,'2026-12-08') ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key, JSON.stringify(v));
    const teamAo = (so: number, dept: string, memberIds: string[], them: object = {}) => ({ id: `wt_00000000-0000-4000-8000-00000000000${so}`, name: `Team ảo ${so}`, dept, office: null, memberIds, leaderUserId: null, mentorUserId: null, ...them });
    /** Soi thẳng chữ trả về: không mã, tên của ai ngoài danh sách. */
    const khongLo = (tra: TraLoiTop, ca: TraLoiTop, duoc: string[]) => {
      const chuoi = JSON.stringify(tra), tenDuoc = new Set(ca.dong.filter((r) => duoc.includes(r.id!)).map((r) => r.ten));
      for (const r of ca.dong) if (!duoc.includes(r.id!)) { assert.ok(!chuoi.includes(r.id!), 'lộ mã người ngoài team'); if (!tenDuoc.has(r.ten)) assert.ok(!chuoi.includes(JSON.stringify(r.ten)), 'lộ tên người ngoài team'); }
      assert.ok(tra.soNguoi <= duoc.length && tra.trongTeam);
    };

    // Nhân viên Sale đứng cuối bộ phận, chưa vào team: chỉ thấy mình, hạng 1 trên 1.
    const coHang = chu.sale.dong.filter((r) => r.hang), cuoi = coHang.at(-1)!;
    const nv = await loginAs(raw, 'staff', { views: ALL_VIEWS, team: 'sale' });
    raw.prepare('UPDATE pos_users SET email=(SELECT email FROM users WHERE id=?) WHERE user_id=?').run(nv, cuoi.id!);
    const mot = await top('sale');
    assert.deepEqual([mot.caBang, mot.soNguoi, mot.dong.map((r) => r.ten), mot.minh?.hang], [false, 1, [cuoi.ten], 1]);
    khongLo(mot, chu.sale, [cuoi.id!]);
    // Vào team năm người: xếp lại trong team, ba dòng đầu và dòng của mình; team khác và team CSKH không ảnh hưởng.
    const cungTeam = [...coHang.slice(-5, -1).map((r) => r.id!), cuoi.id!], teamKhac = coHang.slice(0, 2).map((r) => r.id!);
    ghiTeam('web_teams_v1', [teamAo(1, 'sale', cungTeam), teamAo(2, 'sale', teamKhac), teamAo(3, 'cskh', [cuoi.id!, ...teamKhac])]);
    const cua = await top('sale');
    assert.deepEqual([cua.caBang, cua.soNguoi, cua.dong.map((r) => r.hang), cua.minh?.hang, cua.minh?.ten], [false, 5, [1, 2, 3], 5, cuoi.ten]);
    khongLo(cua, chu.sale, cungTeam);
    assert.ok(cua.dong.every((r) => !r.id && !r.minh));
    for (const khac of ['cskh', 'mkt']) assert.equal((await goi(docTop, `/api/top?boPhan=${khac}&${ky}`)).status, 403);
    assert.equal((await goi(docCaiDat, '/api/top-cai-dat')).status, 403);
    assert.equal((await docCaiDat()).status, 403);
    logout();

    // Tài khoản chưa nối với người trên POS: không có số nào.
    await loginAs(raw, 'staff', { views: ALL_VIEWS, team: 'sale' });
    assert.equal((await goi(docTop, `/api/top?boPhan=sale&${ky}`)).status, 403);
    logout();

    // Leader và mentor CSKH: chỉ người trong team mình, xếp hạng lại từ 1; không có Sale, MKT. Tick đủ trang cũng vậy.
    const team = chu.cskh.dong.filter((r) => r.hang).slice(1, 4).map((r) => r.id!);
    for (const [vai, cot] of [['lead', 'leaderUserId'], ['mentor', 'mentorUserId']] as const) {
      const ld = await loginAs(raw, vai, { views: ALL_VIEWS, team: 'all' });
      ghiTeam('web_teams_v1', [teamAo(1, 'cskh', team, { [cot]: ld }), teamAo(2, 'cskh', [chu.cskh.dong[0].id!])]);
      const l = await top('cskh');
      assert.deepEqual([l.caBang, l.soNguoi, l.dong.map((r) => [r.id, r.hang])], [true, 3, team.map((id, i) => [id, i + 1])]);
      khongLo(l, chu.cskh, team);
      assert.equal((await goi(docTop, `/api/top?boPhan=sale&${ky}`)).status, 403);
      // Chưa gán team nào: không có số.
      ghiTeam('web_teams_v1', [teamAo(2, 'cskh', team)]);
      logout(); await loginAs(raw, vai, { views: ALL_VIEWS, team: 'all' });
      for (const d of ['sale', 'cskh', 'mkt']) assert.equal((await goi(docTop, `/api/top?boPhan=${d}&${ky}`)).status, 403);
      logout();
    }

    // Leader MKT: chỉ marketer trong team.
    const mktTeam = chu.mkt.dong.filter((r) => r.hang).slice(1, 3).map((r) => r.id!), lm = await loginAs(raw, 'lead', { views: ALL_VIEWS, team: 'all' });
    ghiTeam('marketing_teams_v1', [{ id: 'mkt_ao', name: 'MKT ảo', memberIds: mktTeam, leaderUserId: lm }]);
    const lmTop = await top('mkt');
    assert.deepEqual(new Set(lmTop.dong.map((r) => r.id)), new Set(mktTeam));
    khongLo(lmTop, chu.mkt, mktTeam);
    logout();

    // Giám đốc bị khoá một bộ phận thì không xem Top bộ phận khác.
    await loginAs(raw, 'director', { views: ALL_VIEWS, team: 'cskh' });
    assert.equal((await goi(docTop, `/api/top?boPhan=cskh&${ky}`)).status, 200);
    assert.equal((await goi(docTop, `/api/top?boPhan=sale&${ky}`)).status, 403);
  } finally { logout(); raw.close(); }
});
