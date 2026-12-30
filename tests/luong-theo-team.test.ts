// Lương cơ bản theo team, mốc doanh số bằng tiền (anh Vũ duyệt plan 30/12/2026). Toàn số ảo, tên ảo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { emptyDb } from './support/d1-sqlite';
import { MocCoBan } from '../app/luong-khung-moc';
import { LUONG_AO } from '../lib/demo/luong-ao';
import { LUONG_CO_CHE_KEY, docCaiDat, hoanTacLuong, readLichSuLuong, readLuongSettings, saveLuongSettings, suaLuong } from '../lib/luong/cai-dat';
import { docTrieu } from '../lib/luong/doc-so';
import { hoaHongReport } from '../lib/luong/hoa-hong-report';
import type { KpiLuong } from '../lib/luong/hoa-hong-rules';
import { KPI_KHONG_XET, apSua, kiemKpi, kiemSua, mucCuaNguoi, tinhMocTien, type NoiDungLuong, type SuaLuong } from '../lib/luong/muc-luong';
import { doiKieu, hangTuKpi, kpiTuHang, themHang, xepHang, type HangNhap } from '../lib/luong/nhap-moc';
import { KPI_CT_KEY } from '../lib/kpi/kpi-cong-ty';
import { SEGMENT_READY_KEY, SEGMENT_READY_VALUE, resetSegmentReadyMemo } from '../lib/reports/stats';
import { WEB_TEAMS_KEY } from '../lib/teams/web-teams';

const TR = 1_000_000, NOW = '2026-12-28T03:00:00Z';
const [A, B, C] = ['a', 'b', 'c'].map((x) => `wt_${x.repeat(8)}-0000-4000-a000-${x.repeat(12)}`);
const TEAMS = [{ id: A, name: 'Team ảo A' }, { id: B, name: 'Team ảo B' }];
/** 100 triệu đủ, 80 triệu nhận 80%, 50 triệu nhận 3 triệu, dưới nữa 30%. */
const MOC: KpiLuong = { xet: 'tien', moc: [{ tu: 0, nhan: 30 }, { tu: 50 * TR, nhan: 0, tien: 3 * TR }, { tu: 80 * TR, nhan: 80 }, { tu: 100 * TR, nhan: 100 }] };
const team = (ids: string[], dat: Extract<SuaLuong, { loai: 'team' }>['dat']): SuaLuong => ({ loai: 'team', ids, dat, ten: Object.fromEntries(TEAMS.filter((t) => ids.includes(t.id)).map((t) => [t.id, t.name])) });

void test('mốc tiền: đúng mốc là đạt, dưới một đồng là chưa; dưới mốc thấp nhất; tiền không vượt lương cơ bản', () => {
  const t = (chot: number, du = 6 * TR) => tinhMocTien(du, MOC, { chot, ngay: 31, soNgay: 31 });
  assert.deepEqual([100 * TR, 100 * TR - 1, 80 * TR, 80 * TR - 1, 50 * TR, 50 * TR - 1, 0, -5].map((n) => t(n).tien / TR), [6, 4.8, 4.8, 3, 3, 1.8, 1.8, 1.8]);
  assert.equal(t(60 * TR, 2 * TR).tien, 2 * TR, 'mốc ghi 3 triệu mà lương cơ bản 2 triệu thì nhận 2 triệu');
  assert.deepEqual([t(90 * TR).thieu, t(100 * TR).thieu, t(90 * TR).moc], [10 * TR, undefined, 2]);
  assert.equal(t(0, 0).tien, 0);
  assert.deepEqual([tinhMocTien(6 * TR, MOC, null).tien, tinhMocTien(6 * TR, MOC, null).mien], [6 * TR, true], 'người không tính KPI nhận đủ');
});

void test('tháng đang chạy so với phần mốc phải có đến hôm nay, không lệch vì phép chia', () => {
  const t = (chot: number, ngay: number, soNgay = 31) => tinhMocTien(6 * TR, MOC, { chot, ngay, soNgay });
  assert.equal(t(50 * TR, 15, 30).tien, 6 * TR); assert.equal(t(50 * TR - 1, 15, 30).tien, 4.8 * TR);
  // 100 triệu × 7/31 lẻ: đủ là đồng nguyên kế trên.
  const can = Math.ceil(100 * TR * 7 / 31);
  assert.deepEqual([t(can, 7).tien, t(can - 1, 7).tien, t(can - 1, 7).thieu], [6 * TR, 4.8 * TR, 1]);
});

void test('thứ tự lấy số: riêng người, team, văn phòng, nhóm; lương cơ bản và mốc tách riêng', () => {
  const goc: NoiDungLuong = { ...LUONG_AO, nguoi: {} }, KPI: KpiLuong = { xet: 'doanh-so', moc: [{ tu: 0, nhan: 50 }, { tu: 100, nhan: 100 }] };
  const n = ([{ loai: 'nhom', ma: 'sale-ga', dat: { luongCoBan: 4 * TR, kpi: KPI } }, { loai: 'van-phong', ma: 'sale-ga', vp: 'hn', dat: { luongCoBan: 5 * TR } }, team([A], { luongCoBan: 6 * TR }), team([B], { kpi: MOC })] as SuaLuong[]).reduce(apSua, goc);
  const m = (id: string | null, vp: 'hn' | null, r = {}) => { const x = mucCuaNguoi(n, 'sale-ga', r, vp, id ? n.team?.[id] : null); return [x.luongCoBan / TR, x.kpi.xet]; };
  assert.deepEqual([m(null, null), m(null, 'hn'), m(A, 'hn'), m(B, 'hn'), m(A, 'hn', { luongCoBan: 9 * TR }), m(A, 'hn', { kpi: MOC }), m(B, null, { kpi: KPI_KHONG_XET })],
    [[4, 'doanh-so'], [5, 'doanh-so'], [6, 'doanh-so'], [5, 'tien'], [9, 'doanh-so'], [6, 'tien'], [4, 'khong']]);
  assert.deepEqual(mucCuaNguoi(n, 'sale-ga', {}, 'hn', n.team?.[A]).moc, mucCuaNguoi(goc, 'sale-ga', {}).moc, 'hoa hồng không theo team');
  // Bỏ mức thì hết dấu vết; đặt nhiều team mà không gửi lương cơ bản thì từng team giữ nguyên.
  assert.equal('team' in apSua(n, team([A, B], { luongCoBan: null, kpi: null })), false);
  const hai = apSua(n, team([A, B], { kpi: MOC }));
  assert.deepEqual([hai.team?.[A].luongCoBan, hai.team?.[B].luongCoBan, hai.team?.[A].kpiLuong], [6 * TR, undefined, MOC]);
});

void test('kiểm dữ liệu gửi lên: chỉ team đang có, mốc đủ và không trùng; team đã xoá chỉ được bỏ mức', () => {
  const k = (x: object) => kiemSua({ loai: 'team', ids: [A], dat: { luongCoBan: 1 }, ...x }, [], TEAMS);
  assert.deepEqual(k({ ids: [A, B, A], ten: { [A]: 'giả' } }).sua, { loai: 'team', ids: [A, B], dat: { luongCoBan: 1 }, ten: { [A]: 'Team ảo A', [B]: 'Team ảo B' } });
  for (const x of [{ ids: [] }, { ids: A }, { ids: [C] }, { ids: ['__proto__'], dat: { kpi: null } }, { dat: {} }, { dat: { luongCoBan: -1 } }, { dat: { luongCoBan: '5' } }, { dat: { moc: [] } }, { dat: { kpi: { xet: 'tien', moc: [] } } }, { ids: Array(201).fill(A).map((s, i) => s.slice(0, -3) + String(i).padStart(3, '0')) }]) assert.ok(k(x).loi, JSON.stringify(x));
  assert.ok(k({ ids: [C], dat: { luongCoBan: null, kpi: null } }).sua);
  const m = (...moc: object[]) => kiemKpi({ xet: 'tien', moc });
  assert.deepEqual(m({ tu: 100, nhan: 100 }, { tu: 0, nhan: 40, tien: 7 }), { xet: 'tien', moc: [{ tu: 0, nhan: 0, tien: 7 }, { tu: 100, nhan: 100 }] });
  for (const x of [[{ tu: 5, nhan: 1 }], [{ tu: 0, nhan: 101 }], [{ tu: 0, nhan: 1 }, { tu: 0, nhan: 2 }], [{ tu: 0, nhan: 1, tien: -1 }], [{ tu: 0, nhan: 1, tien: null }]]) assert.equal(m(...x), null, JSON.stringify(x));
});

void test('bảng nhập mốc: chữ ra số, để trống là chưa đặt, đổi % và đ giữ đúng tiền', () => {
  assert.deepEqual(['100', '62,5', '62.5', '1.500', '100tr', '80.000.000', '1,5 triệu', 'x', ''].map(docTrieu), [100 * TR, 62.5 * TR, 62.5 * TR, 1500 * TR, 100 * TR, 80 * TR, 1.5 * TR, null, null]);
  assert.deepEqual(kpiTuHang(hangTuKpi(MOC)).kpi, MOC, 'mở ra rồi lưu lại y nguyên');
  assert.deepEqual(kpiTuHang(hangTuKpi(null)), { kpi: null }, 'chưa đặt thì ô trống, không tự điền');
  const h = (tu: string, nhan: string, kieu: '%' | 'đ' = '%'): HangNhap => ({ id: Number(tu) || 9, tu, nhan, kieu });
  for (const l of [[h('100', ''), h('', '30')], [h('', '80'), h('', '30')], [h('100', '100'), h('', '')], [h('100', '100'), { ...h('100', '80'), id: 8 }, h('', '30')], [h('', '30')], [h('100', '101'), h('', '30')]]) assert.ok(kpiTuHang(l).loi, JSON.stringify(l));
  assert.deepEqual(doiKieu(h('80', '80'), 'đ', 6 * TR).nhan, '4.800.000'); assert.equal(doiKieu(h('50', '3.000.000', 'đ'), '%', 6 * TR).nhan, '50'); assert.equal(doiKieu(h('50', '80'), 'đ', null).nhan, '');
  assert.deepEqual(xepHang([h('50', '1'), h('', ''), h('100', '1'), h('', '30')]).map((x) => x.tu), ['100', '50', '', '']);
  assert.deepEqual(themHang([h('100', '100'), h('', '30')]).map((x) => x.tu), ['100', '50', '']);
});

void test('chỗ chưa đặt mốc có sẵn nút đặt mốc doanh số; mốc % KPI đã lưu vẫn sửa được; người chỉ xem không có nút', () => {
  const hien = (kpi: KpiLuong, khoa = false) => renderToStaticMarkup(React.createElement(MocCoBan, { kpi, dat: 2, boPhan: 'sale', khoa, noi: { ten: 'x', phu: '', coBan: 1, kpi, dangAp: 1, goi: '' }, onLuu: () => assert.fail('mở ra xem thì không được lưu') }));
  assert.match(hien(KPI_KHONG_XET), /Luôn nhận đủ[^]*Đặt mốc doanh số[^]*Theo % KPI/);
  assert.match(hien(MOC), /Từ 100 triệu[^]*Từ 80 triệu[^]*3\.000\.000đ[^]*Dưới 50 triệu[^]*Sửa mốc/);
  assert.match(hien({ xet: 'doanh-so', moc: [{ tu: 0, nhan: 55 }, { tu: 100, nhan: 100 }] }), /<select[^]*value="55"[^]*Đặt mốc doanh số/);
  for (const k of [KPI_KHONG_XET, MOC]) assert.doesNotMatch(hien(k, true), /<button/);
});

const boi = 'chu@test';
/** a1, a2 ở team A; b1 ở team B; ab ở cả hai; khong không ở team nào; rg ở team A. */
const NGUOI: [string, number][] = [['a1', 100], ['a2', 85], ['b1', 60], ['ab', 85], ['khong', 10], ['rg', 10]];
async function nap(chot: (tr: number) => number = (x) => x * TR) {
  resetSegmentReadyMemo();
  const { raw, db } = emptyDb();
  const run = (sql: string, ...v: (string | number | null)[]) => raw.prepare(sql).run(...v);
  run('INSERT INTO pos_shops (id,name,status,last_sync_at) VALUES (?,?,?,?)', 'bio-nano', 'x', 'connected', NOW);
  run('INSERT INTO pos_shops (id,name,status,last_sync_at) VALUES (?,?,?,?)', 'thuy-san', 'y', 'connected', NOW);
  run('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)', SEGMENT_READY_KEY, SEGMENT_READY_VALUE, NOW);
  for (const [id, tr] of NGUOI) {
    run('INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at) VALUES (?,?,?,?,1,?)', `b:${id}`, 'bio-nano', id, `${id} ảo SALE HN`, NOW);
    // Doanh số chốt chia ở hai POS, doanh số giao khác hẳn: mốc phải lấy số chốt, cộng mọi POS.
    for (const [p, phan] of [['bio-nano', 0.75], ['thuy-san', 0.25]] as const) for (const thang of ['2026-11', '2026-12'])
      run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,closed_net,orders,updated_at) VALUES (?,?,?,?,?,?,?,?,?)', `${p}:${thang}:${id}`, p, `${thang}-05`, id, 7 * TR, 2, Math.round(chot(tr) * phan), 5, NOW);
  }
  run('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)', WEB_TEAMS_KEY, JSON.stringify([
    { ...TEAMS[0], dept: 'sale', office: 'Hà Nội', memberIds: ['a1', 'a2', 'ab', 'rg'] }, { ...TEAMS[1], dept: 'sale', office: 'Thái Nguyên', memberIds: ['b1', 'ab'] }]), NOW);
  await saveLuongSettings(db, { caiDat: { ...LUONG_AO, coChe: LUONG_AO.coChe.map((c) => ({ ...c, luongCoBan: 5 * TR })) } }, boi, NOW);
  const sua = (s: SuaLuong, them: object = {}) => suaLuong(db, { sua: s, thang: '2026-12', thangNay: '2026-12', caThangTruoc: false, nhomCua: 'sale-ga', vpCua: 'hn', ...them }, boi, NOW);
  const bang = async (thang = '2026-12', nay = '2027-01-02') => { const b = await hoaHongReport(db, thang, nay); return { ...b, co: Object.fromEntries(b.rows.map((r) => [r.id, r])) }; };
  return { raw, db, run, sua, bang };
}
type Bang = Awaited<ReturnType<Awaited<ReturnType<typeof nap>>['bang']>>;
const cb = (b: Bang) => NGUOI.map(([i]) => b.co[i].coBan.tien / TR);
const goc = (b: Bang) => b.rows.map(({ team: _t, nhieuTeam: _n, ...r }) => r);

void test('chưa nhập gì thì bảng lương y nguyên, bản lưu không có thêm khoá; có team hay không cũng vậy', async () => {
  const { bang, run, sua, raw } = await nap(), co = await bang();
  assert.deepEqual(cb(co), [5, 5, 5, 5, 5, 5]);
  await sua({ loai: 'nhom', ma: 'sale-lon', dat: { luongCoBan: 1 } });
  for (const r of raw.prepare("SELECT value FROM app_settings WHERE key LIKE 'luong_%'").all() as { value: string }[]) assert.doesNotMatch(r.value, /"team"|"tien"/);
  run('DELETE FROM app_settings WHERE key=?', WEB_TEAMS_KEY);
  assert.deepEqual(goc(await bang()).map((r) => [r.id, r.tongLuong, r.coBan, r.hoaHong]), goc(co).map((r) => [r.id, r.tongLuong, r.coBan, r.hoaHong]));
});

void test('đặt một team thì chỉ người team đó đổi; mức riêng vẫn thắng; hoa hồng, tháng cũ giữ; hoàn tác được', async () => {
  const { bang, sua, db } = await nap(), dau = await bang();
  await sua({ loai: 'nguoi', id: 'rg', dat: { luongCoBan: 9 * TR, kpi: KPI_KHONG_XET } }, { teamCua: A });
  const chu = await sua(team([A], { luongCoBan: 6 * TR, kpi: MOC }));
  assert.equal(chu, 'Team ảo A: lương cơ bản theo mức chung thành 6.000.000; mốc: theo mức chung thành từ 100 triệu nhận 100%, từ 80 triệu nhận 80%, từ 50 triệu nhận 3.000.000, dưới 50 triệu nhận 30%');
  const sau = await bang();
  assert.deepEqual(cb(sau), [6, 4.8, 5, 4.8, 5, 9]);
  for (const [i] of NGUOI) assert.deepEqual([sau.co[i].hoaHong, sau.co[i].thuong, sau.co[i].coChe, sau.co[i].tongLuong], [dau.co[i].hoaHong, dau.co[i].thuong, dau.co[i].coChe, sau.co[i].coBan.tien + dau.co[i].tong]);
  assert.deepEqual([sau.co.a2.team?.ten, sau.co.a2.coBan.moc, sau.co.a2.coBan.thieu, sau.co.ab.team?.id, sau.co.ab.nhieuTeam, sau.co.a1.nhieuTeam, sau.co.khong.team], ['Team ảo A', 2, 15 * TR, A, true, false, null]);
  assert.deepEqual(sau.teams.map((t) => [t.nguoi, t.muc?.luongCoBan, t.chung]), [[4, 6 * TR, [5 * TR, 5 * TR]], [2, undefined, [5 * TR, 5 * TR]]]);
  assert.deepEqual(cb(await bang('2026-11')), [5, 5, 5, 5, 5, 5], 'tháng trước giữ nguyên');
  // Lịch sử sửa một người ghi số cũ đang áp là số của team.
  assert.match(await sua({ loai: 'nguoi', id: 'a1', dat: { luongCoBan: 8 * TR } }, { teamCua: A }), /lương cơ bản 6\.000\.000 thành 8\.000\.000$/);
  await hoanTacLuong(db, boi, NOW); await hoanTacLuong(db, boi, NOW);
  assert.deepEqual(cb(await bang()), [5, 5, 5, 5, 5, 9]);
});

void test('đặt nhiều team một lần: một dòng lịch sử, hoàn tác một lần là về hết; về mức chung; áp cả tháng trước', async () => {
  const { bang, sua, db } = await nap();
  await sua(team([A], { luongCoBan: 6 * TR })); await sua(team([B], { luongCoBan: 4 * TR }));
  const truoc = (await readLichSuLuong(db)).lichSu.length;
  assert.match(await sua(team([A, B], { kpi: MOC })), /^Team ảo A: mốc: .*\. Team ảo B: mốc: /);
  assert.equal((await readLichSuLuong(db)).lichSu.length, truoc + 1);
  assert.deepEqual(cb(await bang()), [6, 4.8, 3, 4.8, 5, 1.8]);
  assert.equal(await sua(team([A, B], { kpi: MOC })), '', 'lưu y như cũ thì không ghi gì');
  await hoanTacLuong(db, boi, NOW);
  assert.deepEqual(cb(await bang()), [6, 6, 4, 6, 5, 6]);
  await sua(team([A, B], { luongCoBan: null, kpi: null }));
  assert.deepEqual([cb(await bang()), (await readLuongSettings(db, '2026-12')).caiDat.team], [[5, 5, 5, 5, 5, 5], undefined]);
  await sua(team([A], { luongCoBan: 7 * TR }), { caThangTruoc: true });
  assert.deepEqual(cb(await bang('2026-11')), [7, 7, 5, 7, 5, 7]);
});

void test('tháng đang chạy tạm tính theo ngày; người không tính KPI nhận đủ; người đã nghỉ xét đúng doanh số của họ', async () => {
  const { bang, sua, run } = await nap();
  await sua(team([A], { kpi: MOC }));
  // Hôm nay 16/12: mốc 100 triệu cần 51,6 triệu.
  assert.deepEqual(cb(await bang('2026-12', '2026-12-16')).slice(0, 2), [5, 5]);
  assert.deepEqual(cb(await bang()).slice(0, 2), [5, 4]);
  run('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)', KPI_CT_KEY, JSON.stringify({ ban: 1, thang: { '2026-12': { muc: [], tay: {}, khong: ['a2'], chot: null } }, lui: [] }), NOW);
  let b = await bang();
  assert.deepEqual([b.co.a2.coBan.tien, b.co.a2.coBan.mien, b.co.a1.coBan.mien], [5 * TR, true, undefined]);
  // Trang KPI không còn dòng của người đã nghỉ: vẫn xét bằng doanh số chốt của chính họ, không coi là 0.
  for (const id of ['ab', 'rg']) run("INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,status) VALUES (?,?,'ảo','sale','da_nghi')", id, `e-${id}`);
  b = await bang();
  assert.deepEqual([b.co.ab.daNghi, b.co.ab.coBan.tien, b.co.rg.coBan.tien], [true, 4 * TR, 1.5 * TR]);
});

void test('xoá team ở Chia team: mức ngừng áp, về mức chung, còn dấu nhắc và bỏ được', async () => {
  const { bang, sua, run } = await nap();
  await sua(team([A], { luongCoBan: 6 * TR }));
  run('UPDATE app_settings SET value=? WHERE key=?', JSON.stringify([{ ...TEAMS[1], dept: 'sale', office: null, memberIds: ['b1'] }]), WEB_TEAMS_KEY);
  const b = await bang();
  assert.deepEqual([cb(b), b.teamMat], [[5, 5, 5, 5, 5, 5], [{ id: A, ten: 'Team ảo A' }]]);
  await sua({ loai: 'team', ids: [A], dat: { luongCoBan: null, kpi: null }, ten: {} });
  assert.deepEqual((await bang()).teamMat, []);
});

void test('đọc bản lưu: team hỏng thì bỏ riêng team đó, phần còn lại giữ', async () => {
  const { db } = await nap();
  const v = JSON.parse((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(LUONG_CO_CHE_KEY).first<{ value: string }>())!.value) as object;
  const c = docCaiDat(JSON.stringify({ ...v, team: { [A]: { luongCoBan: 5, ten: 'A' }, [B]: { luongCoBan: 'x' }, la: { luongCoBan: 1 } } }));
  assert.deepEqual([c.team, c.coChe.length], [{ [A]: { luongCoBan: 5, ten: 'A' } }, 8]);
});
