import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { loginAs } from './support/session';
import { apDungKpi, kiemSua, phanSepDat, suaSepDat, type ThangKpi } from '../lib/kpi/kpi-ap-dung';
import { chotNhomThang, docKho, luuKpiCongTy, thangSau, xepNhom } from '../lib/kpi/kpi-cong-ty';
import { listTargets, storedTargets, type TargetRow } from '../lib/kpi/targets';
import { parseAccess, scopeApi } from '../lib/auth/access';
import { todayVn } from '../lib/shared/report-time';
import { MA_CO_CHE, POS_DU_AN_TRONG, maCoChe, type DuAn, type PosDuAn } from '../lib/luong/hoa-hong-rules';
import { POS } from '../lib/shared/report-model';
import * as KPI from '../app/api/kpi-cong-ty/route';
import * as TARGETS from '../app/api/targets/route';
import * as KPI2 from '../app/api/kpi2/route';

const nay = todayVn().slice(0, 7), truoc = new Date(Date.UTC(Number(nay.slice(0, 4)), Number(nay.slice(5)) - 2, 1)).toISOString().slice(0, 7);
const posA = POS[0].id, posB = POS[1].id, duAnA: DuAn = 'ga', duAnB: DuAn = 'lon';
const posDuAn: PosDuAn = { ...POS_DU_AN_TRONG, ga: [posA], lon: [posB] };
const G = maCoChe('cskh', duAnA), G2 = maCoChe('cskh', duAnB), S = maCoChe('sale', duAnA);
const dong = (refId: string, revenue: number, closeRate: number | null = null): TargetRow => ({ scope: 'employee', refId, revenue, closedOrders: 0, workingDays: null, updatedAt: '', closeRate });
const muc = (ma: string, doanhThu: number, tiLeChot: number | null = null) => { const [boPhan, ...d] = ma.split('-'); return { boPhan: boPhan as 'sale', duAn: d.join('-') as DuAn, cap: null, doanhThu, tiLeChot }; };
const thang = (x: Partial<ThangKpi>): ThangKpi => ({ muc: [], tay: {}, khong: [], nhom: {}, phu: {}, ...x });

/** a, b: CSKH dự án A; a2: tài khoản phụ của a; c: CSKH dự án B; s: Sale dự án A; moi: CSKH chưa bán tháng trước. */
function world() {
  const { raw, db } = emptyDb();
  const u = raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,department,fetched_at) VALUES (?,?,?,?,?,?)');
  for (const [id, ten, pos] of [['a', 'An CSKH', posA], ['a2', 'An Hai CSKH', posB], ['b', 'Bình CSKH', posA], ['c', 'Chi CSKH', posB], ['s', 'Sơn SALE', posA], ['moi', 'Mới CSKH', posA]])
    u.run(`${pos}:${id}`, pos, id, ten, ten.endsWith('SALE') ? 'Sale' : 'CSKH', new Date().toISOString());
  for (const id of ['a', 'a2']) raw.prepare("INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,status) VALUES (?,'E1','An','cskh','chinh_thuc')").run(id);
  const d = raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,seller_id,status_code,net_total,created_at,first_confirmed_at,first_closed_at,fetched_at) VALUES (?1,?2,'x',?1,?3,3,?4,?5,?5,?5,?5)`);
  for (const [id, pos, net] of [['a', posA, 900], ['a2', posB, 100], ['b', posA, 500], ['c', posB, 700], ['s', posA, 300]] as const) d.run(`o-${id}`, pos, id, net, `${truoc}-05T03:00:00`);
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('luong_co_che_v1',?,'x')").run(JSON.stringify({ coChe: [], posDuAn, capNhat: null }));
  return { raw, db };
}
const datSep = (raw: ReturnType<typeof world>['raw'], m: string, id: string, so: number) => raw.prepare("INSERT INTO targets (id,month,scope,ref_id,revenue,closed_orders,working_days,updated_at) VALUES (?,?,'employee',?,?,0,NULL,'x')").run(`${m}:employee:${id}`, m, id, so);
const ghi = (body: unknown) => KPI.PUT(new Request('http://local/api/kpi-cong-ty', { method: 'PUT', body: JSON.stringify(body) }));
type Trang = { ban: number; nguoi: { id: string; nhom: string | null }[]; lichSu: { boi: string; thang: string; chu: string[]; luc: string }[]; coLui: unknown };
const doc = async (m = nay) => (await KPI.GET(new Request(`http://local/api/kpi-cong-ty?month=${m}`))).json() as Promise<Trang>;
const luu = async (sua: unknown, m = nay) => { const r = await ghi({ month: m, ban: (await doc(m)).ban, sua }); assert.equal(r.status, 200, JSON.stringify(await r.clone().json())); return r.json() as Promise<Trang>; };
const kpi = async (db: D1Database, m = nay) => Object.fromEntries((await listTargets(m, db)).filter((t) => t.scope === 'employee').map((t) => [t.refId, t.revenue]));

void test('chưa đặt KPI công ty: mọi dòng KPI giữ đúng từng ô như trước', async () => {
  const { raw, db } = world();
  datSep(raw, nay, 'a', 100); datSep(raw, nay, 'c', 50);
  assert.deepEqual(await listTargets(nay, db), await storedTargets(nay, db));
  const rows = [dong('a', 1)]; assert.equal(apDungKpi(rows, null), rows); assert.equal(apDungKpi(rows, thang({ nhom: { a: G } })), rows);
  raw.close();
});

void test('KPI sếp đặt thắng KPI công ty; để trống theo công ty; người mới trong nhóm có ngay; người nhiều tài khoản tính một lần', async () => {
  const { raw, db } = world(); await loginAs(raw, 'owner');
  datSep(raw, nay, 'a', 100);
  const t = await luu({ muc: { [G]: { doanhThu: 300, tiLeChot: null } } });
  assert.equal(t.nguoi.find((n) => n.id === 'moi')?.nhom, null, 'không có doanh số tháng trước thì không đoán nhóm');
  assert.ok(!t.nguoi.some((n) => n.id === 'a2'), 'tài khoản phụ không thành dòng riêng');
  let k = await kpi(db);
  assert.equal(k.a, 100); assert.equal(k.b, 300); assert.ok(!k.a2); assert.ok(!k.c); assert.ok(!k.moi); assert.ok(!k.s);
  await luu({ tay: { moi: G } }); k = await kpi(db); assert.equal(k.moi, 300);
  // Sếp xoá ô riêng: về KPI công ty, vẫn chỉ một lần cho hai tài khoản.
  raw.prepare("UPDATE targets SET revenue=0 WHERE ref_id='a'").run();
  k = await kpi(db); assert.equal(k.a, 300); assert.ok(!k.a2);
  raw.close();
});

void test('tài khoản phụ có KPI sếp đặt thì tài khoản chính không cộng thêm KPI công ty', () => {
  const r = apDungKpi([dong('a', 0), dong('a2', 40)], thang({ muc: [muc(G, 300)], nhom: { a: G }, phu: { a2: 'a' } }));
  assert.deepEqual(r.map((x) => x.revenue), [0, 40]);
});

void test('tỉ lệ chốt Sale: sếp đặt thắng, trống thì theo công ty, tách khỏi doanh thu', () => {
  const t = thang({ muc: [muc(S, 200, 45)], nhom: { x: S, y: S } });
  const [x, y] = apDungKpi([dong('x', 500), dong('y', 0, 60)], t);
  assert.deepEqual([x.revenue, x.closeRate, x.nguon], [500, 45, 'sep']); assert.deepEqual([y.revenue, y.closeRate, y.nguon], [200, 60, 'cong-ty']);
  assert.deepEqual([phanSepDat(y).revenue, phanSepDat(y).closeRate, 'nguon' in phanSepDat(y)], [0, 60, false], 'màn sửa gửi lại số sếp đặt, không gửi số công ty');
  assert.deepEqual([suaSepDat(y, { revenue: 9 }).revenue, suaSepDat(x, { revenue: 0 }).revenue], [9, 200]);
});

void test('"Không tính KPI": không có trong tổng, bỏ dấu thì có lại; số sếp đặt còn nguyên trong kho', async () => {
  const { raw, db } = world(); await loginAs(raw, 'owner'); datSep(raw, nay, 'b', 80);
  await luu({ muc: { [G]: { doanhThu: 300, tiLeChot: null } }, khong: { b: true, a2: true } });
  const tong = async () => Object.values(await kpi(db)).reduce((a, x) => a + x, 0);
  assert.equal(await tong(), 0, 'dấu đặt ở tài khoản phụ tính cho cả người');
  assert.equal((await storedTargets(nay, db)).find((x) => x.refId === 'b')?.revenue, 80);
  await luu({ khong: { b: false } }); assert.equal(await tong(), 80);
  raw.close();
});

void test('đổi KPI công ty tháng này không đổi tháng trước; sửa tháng trước không đổi tháng này; đổi dự án giữa chừng không đổi nhóm đã chốt', async () => {
  const { raw, db } = world(); await loginAs(raw, 'owner');
  await luu({ muc: { [G]: { doanhThu: 300, tiLeChot: null } }, tay: { b: G } }, truoc);
  assert.equal((await kpi(db)).b, undefined, 'đặt cho tháng đã qua không lan sang tháng này');
  await luu({ muc: { [G]: { doanhThu: 400, tiLeChot: null } } });
  assert.equal((await kpi(db, thangSau(nay))).b, undefined, 'tháng sau chưa có doanh số tháng này để xếp nhóm thì không đoán');
  await luu({ tay: { b: G } }); assert.equal((await kpi(db, thangSau(nay))).b, 400, 'đặt một lần, tháng sau tự theo');
  assert.equal((await kpi(db, truoc)).b, 300); assert.equal((await kpi(db)).b, 400);
  await luu({ muc: { [G]: { doanhThu: 250, tiLeChot: null } } }, truoc);
  assert.equal((await kpi(db, truoc)).b, 250); assert.equal((await kpi(db)).b, 400);
  assert.equal((await kpi(db)).a, 400);
  raw.prepare('UPDATE raw_pos_orders SET pos_id=? WHERE seller_id=?').run(posB, 'a'); // số tháng trước tính lại
  assert.equal((await kpi(db)).a, 400, 'nhóm đã chốt cả tháng');
  raw.close();
});

void test('sửa tháng đã qua khi tháng này chưa có bản riêng: tháng này giữ số cũ', async () => {
  const { raw, db } = world(), xa = '2026-01';
  const boi = (id: string) => id;
  let k = (await luuKpiCongTy(db, await docKho(db), xa, nay, { muc: { [G]: { doanhThu: 100, tiLeChot: null } } }, boi, 'x', '1'))!.kho;
  assert.equal(k.thang[thangSau(xa)].muc.length, 0, 'trước đó tháng sau trống thì vẫn trống');
  k = (await luuKpiCongTy(db, k, nay, nay, { muc: { [G2]: { doanhThu: 70, tiLeChot: null } } }, boi, 'x', '2'))!.kho;
  assert.equal((await kpi(db)).c, 70);
  raw.close();
});

void test('chốt nhóm ban đêm: một lần mỗi tháng, chưa đặt gì thì không ghi', async () => {
  const { raw, db } = world(); await loginAs(raw, 'owner');
  assert.equal(await chotNhomThang(db, nay, 'x'), 0);
  await luu({ muc: { [G]: { doanhThu: 300, tiLeChot: null } } });
  assert.equal(await chotNhomThang(db, thangSau(nay), 'x'), 1); assert.equal(await chotNhomThang(db, thangSau(nay), 'x'), 0);
  raw.close();
});

void test('hai người sửa cùng lúc: người lưu sau được báo tải lại, không ghi đè; hoàn tác trả đúng số trước', async () => {
  const { raw, db } = world(); await loginAs(raw, 'owner');
  const cu = (await doc()).ban;
  await luu({ muc: { [G]: { doanhThu: 300, tiLeChot: null } } });
  assert.equal((await ghi({ month: nay, ban: cu, sua: { muc: { [G]: { doanhThu: 999, tiLeChot: null } } } })).status, 409);
  assert.equal((await kpi(db)).b, 300);
  await luu({ muc: { [G]: { doanhThu: 500, tiLeChot: null } } });
  assert.equal((await ghi({ month: nay, ban: (await doc()).ban, viec: 'lui' })).status, 200);
  assert.equal((await kpi(db)).b, 300);
  const ls = (await doc()).lichSu;
  assert.match(ls[0].chu[0], /Hoàn tác/); assert.match(ls[1].chu[0], /300 đ → 500 đ/); assert.match(ls[2].chu[0], /trống → 300 đ/);
  assert.ok(ls.every((l) => l.boi && l.luc && l.thang === nay));
  raw.close();
});

void test('KPI sếp đặt: lưu một ô không đổi ô khác; `cu` lệch thì báo tải lại; lịch sử ghi của ai, số cũ, số mới', async () => {
  const { raw, db } = world(); await loginAs(raw, 'owner');
  datSep(raw, nay, 'a', 100); datSep(raw, nay, 'c', 50);
  await luu({ muc: { [G]: { doanhThu: 300, tiLeChot: null } } });
  const put = (revenue: number, cu: number) => TARGETS.PUT(new Request('http://local/api/targets', { method: 'PUT', body: JSON.stringify({ month: nay, items: [{ scope: 'employee', refId: 'a', revenue }], only: ['employee:a'], cu: { 'employee:a': { revenue: cu } } }) }));
  assert.equal((await put(120, 99)).status, 409);
  assert.equal((await put(120, 100)).status, 200);
  assert.deepEqual((await storedTargets(nay, db)).map((t) => `${t.refId}:${t.revenue}`).sort((x, y) => (x < y ? -1 : 1)), ['a:120', 'c:50'], 'không ai khác bị ghi thành "sếp đặt"');
  assert.equal((await kpi(db)).b, 300);
  assert.match((await doc()).lichSu[0].chu[0], /KPI sếp đặt cho An CSKH: 100 đ → 120 đ/);
  assert.equal((await TARGETS.POST(new Request('http://local/api/targets', { method: 'POST', body: JSON.stringify({ month: nay, action: 'undo' }) }))).status, 200);
  assert.equal((await kpi(db)).a, 100); assert.match((await doc()).lichSu[0].chu[0], /120 đ → 100 đ/);
  raw.close();
});

void test('chỉ chủ hệ thống: vai trò khác bị từ chối ở mọi đường đặt KPI, cả cổng chung lẫn từng route', async () => {
  const { raw } = world();
  for (const role of ['director', 'lead', 'mentor', 'staff'] as const) {
    await loginAs(raw, role);
    const j = (o: unknown, method: 'PUT' | 'POST' = 'PUT') => new Request('http://local/x', { method, body: JSON.stringify(o) });
    for (const r of [await ghi({ month: nay, ban: 0, sua: { khong: { a: true } } }), await KPI.GET(new Request(`http://local/x?month=${nay}`)),
      await TARGETS.PUT(j({ month: nay, items: [{ scope: 'employee', refId: 'a', revenue: 1 }], only: ['employee:a'] })), await TARGETS.POST(j({ month: nay, action: 'undo' }, 'POST')),
      await KPI2.PUT(j({ month: nay, items: [{ key: 'employee:a', value: { closed: 1 } }] }))]) assert.equal(r.status, 403, role);
    for (const p of ['/api/targets', '/api/kpi2', '/api/kpi-cong-ty', '/api/staff-settings']) assert.ok(scopeApi(parseAccess({ role }), 'PUT', new URL(`http://local${p}`)).blocked, `${role} ${p}`);
  }
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM targets').get()?.n, 0);
  raw.close();
});

void test('kiểm phần sửa gửi lên', () => {
  assert.equal(kiemSua(null), null); assert.equal(kiemSua({ muc: { la: { doanhThu: 1, tiLeChot: null } } }), null);
  for (const doanhThu of [-1, NaN, '5', 1e13]) assert.equal(kiemSua({ muc: { [G]: { doanhThu, tiLeChot: null } } }), null);
  assert.equal(kiemSua({ muc: { [S]: { doanhThu: 1, tiLeChot: 101 } } }), null);
  assert.equal(kiemSua({ tay: { "x' OR": G } }), null); assert.equal(kiemSua({ khong: { a: 1 } }), null);
  assert.deepEqual(kiemSua({ muc: { [G]: { doanhThu: 0, tiLeChot: 0 } } }), { muc: { [G]: { doanhThu: 0, tiLeChot: null } } });
  assert.equal(MA_CO_CHE.length, 8);
});

void test('xếp nhóm: dự án có doanh số lớn nhất, cộng mọi tài khoản của một người', () => {
  const n = xepNhom([{ id: 'a', ten: 'A', boPhan: 'cskh', nguoi: 'E' }, { id: 'a2', ten: 'A2', boPhan: 'cskh', nguoi: 'E' }], [{ s: 'a', pos: posA, net: 60 }, { s: 'a2', pos: posB, net: 50 }, { s: 'a', pos: posB, net: 20 }], posDuAn);
  assert.deepEqual(n, { nhom: { a: G2 }, phu: { a2: 'a' } });
});

void test('mọi nơi đọc KPI của người qua listTargets, không tự đọc bảng', () => {
  const quet = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? (f.name === 'node_modules' ? [] : quet(join(d, f.name))) : /\.tsx?$/.test(f.name) ? [join(d, f.name)] : []));
  const doc = ['lib', 'app', 'pc', 'chat'].flatMap(quet).filter((f) => /(FROM|JOIN) targets\b/.test(readFileSync(f, 'utf8'))).map((f) => f.replaceAll('\\', '/')).sort();
  // kpi-bot: hiện và sao lưu số sếp đặt trước khi sửa; kpi-day-report: chỉ KPI bộ phận × POS; demo: kiểm có dữ liệu ảo chưa.
  assert.deepEqual(doc, ['lib/demo/mode.ts', 'lib/kpi/kpi-day-report.ts', 'lib/kpi/targets.ts', 'lib/zalo/kpi-bot.ts']);
});
