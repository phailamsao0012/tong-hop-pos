// Lương cơ bản theo team, mốc doanh số bằng tiền (anh Vũ duyệt plan 30/12/2026). Toàn số ảo, tên ảo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { emptyDb } from './support/d1-sqlite';
import { MocCoBan } from '../app/luong-khung-moc';
import { LUONG_AO } from '../lib/demo/luong-ao';
import { LUONG_CO_CHE_KEY, docCaiDat, hoanTacLuong, readLichSuLuong, readLuongSettings, saveLuongSettings, suaLuong } from '../lib/luong/cai-dat';
import { docTrieu } from '../lib/luong/doc-so';
import { hoaHongReport } from '../lib/luong/hoa-hong-report';
import type { KpiLuong } from '../lib/luong/hoa-hong-rules';
import { KPI_KHONG_XET, apSua, conDonDangGiao, mocDuLuong, kiemKpi, kiemSua, kpiSan, mucCuaNguoi, sanCua, tinhMocTien, type NoiDungLuong, type SuaLuong } from '../lib/luong/muc-luong';
import { banSauThang, demMucSan, apMucSan, docTepSan, kiemThangAp } from '../lib/luong/dat-muc-san';
import { doiKieu, hangTuKpi, kpiTuHang, kpiTuSan, themHang, xepHang, type HangNhap } from '../lib/luong/nhap-moc';
import { KPI_CT_KEY } from '../lib/kpi/kpi-cong-ty';
import { listTargets } from '../lib/kpi/targets';
import { SEGMENT_READY_KEY, SEGMENT_READY_VALUE, resetSegmentReadyMemo } from '../lib/reports/stats';
import { withSegLens } from '../lib/shared/seg-lens';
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
    // Số xét mốc chia ở hai POS, số kia khác hẳn: tháng 12 phải lấy số đã nhận, tháng 11 lấy số chốt, cộng mọi POS.
    for (const [p, phan] of [['bio-nano', 0.75], ['thuy-san', 0.25]] as const) for (const thang of ['2026-11', '2026-12'])
      run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,closed_net,orders,updated_at) VALUES (?,?,?,?,?,?,?,?,?)', `${p}:${thang}:${id}`, p, `${thang}-05`, id, thang === '2026-12' ? Math.round(chot(tr) * phan) : 7 * TR, 2, thang === '2026-12' ? 300 * TR : Math.round(chot(tr) * phan), 5, NOW);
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

// ---- Mức sàn (31/12/2026): đạt bao nhiêu % sàn nhận bấy nhiêu %, có thể có mức tối thiểu ----
void test('mức sàn: đúng tỷ lệ, đúng sàn là đủ, vượt không thêm, lương cơ bản 0 vẫn 0', () => {
  const t = (chot: number, du = 6 * TR, tt?: number) => tinhMocTien(du, kpiSan(100 * TR, tt), { chot, ngay: 31, soNgay: 31 });
  assert.deepEqual([0, -5, 85 * TR, 100 * TR, 260 * TR].map((n) => [t(n).tien, t(n).san!.dat]), [[0, 0], [0, 0], [5.1 * TR, 85], [6 * TR, 100], [6 * TR, 260]]);
  const sat = t(99_990_000);
  assert.deepEqual([sat.tien, sat.nhan, sat.san!.dat, sat.thieu, sat.moc], [5_999_400, 99.9, 99.9, 10_000, 0], '99,99% không được làm tròn thành đủ');
  assert.deepEqual([t(33_333_333).tien, t(100 * TR).thieu, t(100 * TR).nhan], [2_000_000, undefined, 100], 'làm tròn đồng');
  assert.deepEqual([t(85 * TR, 0).tien, t(85 * TR, 0).san!.dat, t(0, 0, 3 * TR).tien, t(0, 0, 3 * TR).san!.toiThieu], [0, 85, 0, false]);
  assert.deepEqual([tinhMocTien(6 * TR, kpiSan(100 * TR), null).tien, tinhMocTien(6 * TR, kpiSan(100 * TR), null).mien], [6 * TR, true]);
});

void test('mức tối thiểu: tỷ lệ ra thấp hơn thì nhận tối thiểu, bằng thì không tính là nâng, không vượt lương cơ bản', () => {
  const t = (chot: number, du: number, tt: number) => { const k = tinhMocTien(du, kpiSan(100 * TR, tt), { chot, ngay: 1, soNgay: 1 }); return [k.tien / TR, k.san!.toiThieu, k.nhan]; };
  assert.deepEqual([t(10 * TR, 6 * TR, 3 * TR), t(50 * TR, 6 * TR, 3 * TR), t(50 * TR + 100, 6 * TR, 3 * TR)[1], t(85 * TR, 6 * TR, 3 * TR), t(100 * TR, 6 * TR, 3 * TR)], [[3, true, 50], [3, false, 50], false, [5.1, false, 85], [6, false, 100]]);
  assert.deepEqual([t(10 * TR, 2 * TR, 3 * TR), t(0, 3 * TR, 3 * TR)], [[2, true, 100], [3, true, 100]], 'lương cơ bản không quá tối thiểu thì nhận đủ lương cơ bản');
});

void test('mức sàn tháng đang chạy: so với phần sàn phải có đến hôm nay', () => {
  const t = (chot: number, ngay: number, soNgay = 30) => tinhMocTien(6 * TR, kpiSan(90 * TR), { chot, ngay, soNgay });
  assert.deepEqual([t(30 * TR, 10).tien, t(15 * TR, 10).tien, t(15 * TR, 10).san!.can, t(15 * TR, 10).thieu], [6 * TR, 3 * TR, 30 * TR, 15 * TR]);
  const can = Math.ceil(90 * TR * 7 / 31);
  assert.deepEqual([t(can, 7, 31).tien, t(can - 1, 7, 31).moc, t(can - 1, 7, 31).thieu], [6 * TR, 0, 1]);
});

void test('mức sàn gửi lên và gõ trong ô: chỉ nhận đúng dạng; mốc từng bậc vẫn như cũ', () => {
  const S = kpiSan(100 * TR, 3 * TR);
  assert.deepEqual([kiemKpi(S), kiemKpi(JSON.parse(JSON.stringify(kpiSan(100 * TR)))), kiemKpi({ ...S, toiThieu: 0 })], [S, kpiSan(100 * TR), kpiSan(100 * TR)]);
  for (const x of [{ ...S, toiThieu: -1 }, { ...S, toiThieu: 'x' }, { ...S, moc: [{ tu: 0, nhan: 50 }, { tu: 5, nhan: 100 }] }, { ...S, moc: [{ tu: 0, nhan: 0 }] }, { ...S, moc: MOC.moc }]) assert.equal(kiemKpi(x), null, JSON.stringify(x));
  assert.deepEqual([kiemKpi(MOC), sanCua(MOC), sanCua(S)], [MOC, null, 100 * TR]);
  assert.deepEqual([kpiTuSan('100', '3tr').kpi, kpiTuSan('100').kpi, kpiTuSan(''), hangTuKpi(S)[0].tu], [S, kpiSan(100 * TR), { kpi: null }, '']);
  for (const [a, b] of [['x', ''], ['0', ''], ['', '3tr'], ['100', 'x']]) assert.ok(kpiTuSan(a, b).loi, `${a}|${b}`);
});

void test('mức sàn áp cho team: tiền, lịch sử, hoàn tác; hoa hồng giữ', async () => {
  const { bang, sua, db } = await nap(), dau = await bang();
  assert.equal(await sua(team([A], { kpi: kpiSan(100 * TR, 2 * TR) })), 'Team ảo A: mốc: theo mức chung thành đủ lương từ 100 triệu, dưới đó theo tỷ lệ đạt, tối thiểu 2.000.000');
  const b = await bang();
  assert.deepEqual([cb(b), b.co.rg.coBan.san?.toiThieu, b.co.a2.coBan.san?.dat], [[5, 4.25, 5, 4.25, 5, 2], true, 85]);
  for (const [i] of NGUOI) assert.equal(b.co[i].hoaHong, dau.co[i].hoaHong);
  await hoanTacLuong(db, boi, NOW);
  assert.deepEqual(cb(await bang()), [5, 5, 5, 5, 5, 5]);
});

const tep = (them: object = {}) => docTepSan({ nguoiSua: 'PC ảo', toiThieuTrieu: 1, nhom: [{ ma: 'sale-ga', sanTrieu: 100 }], team: [{ id: A, sanTrieu: 130, toiThieuTrieu: 2 }, { id: B, sanTrieu: 100 }], ...them });
void test('tệp mức sàn: sai chỗ nào thì dừng cả tệp, câu lỗi không nhắc số', () => {
  assert.deepEqual(tep(), { nguoiSua: 'PC ảo', nhom: [{ ma: 'sale-ga', san: 100 * TR, toiThieu: TR }], team: [{ id: A, san: 130 * TR, toiThieu: 2 * TR }, { id: B, san: 100 * TR, toiThieu: TR }] });
  for (const x of [{ nguoiSua: ' ' }, { nhom: [], team: [] }, { nhom: [{ ma: 'la', sanTrieu: 1 }] }, { nhom: [{ ma: 'sale-ga', sanTrieu: 0 }] }, { nhom: [{ ma: 'sale-ga', sanTrieu: 987654321 }] }, { nhom: [{ ma: 'sale-ga', sanTrieu: 1 }, { ma: 'sale-ga', sanTrieu: 2 }] }, { nhom: [{ ma: 'sale-ga', sanTrieu: 1, luongCoBan: 5 }] }, { la: 1 }, { toiThieuTrieu: 5_000_000 }])
    assert.throws(() => tep(x), (e: Error) => !/987654321|7000000/.test(e.message), JSON.stringify(x));
  assert.deepEqual([kiemThangAp('2026-12', '2026-12'), kiemThangAp('2027-01', '2026-12')], ['2026-12', '2027-01']);
  for (const m of ['2026-11', '2027-02', 'x', null]) assert.throws(() => kiemThangAp(m, '2026-12'));
});

void test('áp tệp từ tháng 1: tháng 12 y nguyên; chỉ đổi mốc, giữ lương cơ bản, hoa hồng và mốc riêng; chạy lại không đổi gì', async () => {
  const { db, sua } = await nap();
  await sua({ loai: 'nguoi', id: 'rg', dat: { kpi: MOC } }, { teamCua: A });
  await sua({ loai: 'van-phong', ma: 'sale-ga', vp: 'hn', dat: { luongCoBan: 7 * TR, kpi: MOC } });
  await sua(team([A], { luongCoBan: 0 }));
  const cu = await readLuongSettings(db, '2026-12'), p = { thang: '2027-01', thangNay: '2026-12', luc: NOW };
  assert.deepEqual(await apMucSan(db, tep(), p), { ghi: 4, vanPhong: 1 });
  const giua = await readLuongSettings(db, '2026-12'), moi = await readLuongSettings(db, '2027-01');
  assert.deepEqual([giua.caiDat, giua.nguoi], [cu.caiDat, cu.nguoi]);
  assert.deepEqual([moi.caiDat.team?.[A].kpiLuong, moi.caiDat.team?.[A].luongCoBan, moi.caiDat.team?.[B].kpiLuong], [kpiSan(130 * TR, 2 * TR), 0, kpiSan(100 * TR, TR)]);
  const ga = (s: typeof moi) => s.caiDat.coChe.find((c) => c.id === 'sale-ga')!;
  assert.deepEqual([ga(moi).kpiLuong, ga(moi).vanPhong], [kpiSan(100 * TR, TR), { hn: { luongCoBan: 7 * TR } }]);
  // Bỏ phần mốc ra thì mọi thứ còn lại giống hệt bản cũ.
  const boMoc = (s: typeof moi) => JSON.stringify([s.caiDat.coChe.map(({ kpiLuong: _k, vanPhong, ...c }) => [c, vanPhong?.hn?.luongCoBan]), s.caiDat.posDuAn, s.nguoi]);
  assert.equal(boMoc(moi), boMoc(cu));
  assert.equal((await apMucSan(db, tep(), p)).ghi, 0);
  assert.deepEqual([await banSauThang(db, '2026-12'), await banSauThang(db, '2027-01')], [['2027-01'], []]);
});

void test('đếm trước khi ghi: ai đổi mốc, ai giữ mốc riêng, ai lương cơ bản 0', async () => {
  const x = await nap(), y = await nap();
  for (const { sua } of [x, y]) { await sua({ loai: 'nguoi', id: 'rg', dat: { kpi: MOC } }, { teamCua: A }); await sua(team([B], { luongCoBan: 0 })); }
  await apMucSan(y.db, tep({ nhom: [] }), { thang: '2027-01', thangNay: '2026-12', luc: NOW });
  const d = await demMucSan(x.db, y.db, '2027-01', '2026-12-31'), c = (k: 'nguoi' | 'doiMoc' | 'daDung' | 'giuRieng' | 'coBan0') => d.reduce((s, r) => s + r[k], 0);
  assert.deepEqual([c('nguoi'), c('doiMoc'), c('daDung'), c('giuRieng'), c('coBan0')], [6, 4, 1, 1, 1]);
  assert.doesNotMatch(JSON.stringify(d), /ảo/);
});

void test('lệnh trên PC: chạy thử không ghi; ghi thì phải có tệp sao lưu mới; không in tên hay tiền', async () => {
  const { raw } = await nap(), tm = mkdtempSync(join(tmpdir(), 'muc-san-')), db = join(tm, 'thu.sqlite'), t = join(tm, 'san.json'), sl = join(tm, 'sao-luu.json');
  raw.prepare('VACUUM INTO ?').run(db);
  writeFileSync(t, JSON.stringify({ nguoiSua: 'PC ảo', toiThieuTrieu: 1.25, nhom: [{ ma: 'sale-ga', sanTrieu: 123 }], team: [{ id: A, sanTrieu: 123 }] }));
  const thang = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);
  const chay = (...a: string[]) => { const r = spawnSync(process.execPath, ['--import', 'tsx', '--import', './tests/support/register.mjs', 'scripts/pc/dat-muc-san.ts', '--db', db, '--tep', t, '--thang', thang, ...a], { encoding: 'utf8' }); return { ma: r.status, ra: r.stdout + r.stderr }; };
  const khoa = () => { const f = new DatabaseSync(db, { readOnly: true }); try { return JSON.stringify(f.prepare("SELECT key,value FROM app_settings WHERE key LIKE 'luong_%' ORDER BY key").all()); } finally { f.close(); } };
  const truoc = khoa(), thu = chay();
  assert.equal(thu.ma, 0, thu.ra);
  assert.match(thu.ra, /CHẠY THỬ, không ghi[^]*TỔNG: 6 người/);
  assert.doesNotMatch(thu.ra, /ảo|123|1\.250|1,25/);
  assert.equal(khoa(), truoc);
  assert.equal(chay('--ghi').ma, 2); assert.equal(khoa(), truoc);
  const g = chay('--ghi', '--sao-luu', sl);
  assert.equal(g.ma, 0, g.ra); assert.match(g.ra, /ĐÃ GHI, đọc lại khớp/);
  assert.notEqual(khoa(), truoc); assert.match(khoa(), /tyLe/);
  assert.deepEqual(Object.entries(JSON.parse(readFileSync(sl, 'utf8')) as object).map(([key, value]) => ({ key, value: value as string })).sort((a, b) => (a.key < b.key ? -1 : 1)), JSON.parse(truoc));
  assert.equal(chay('--ghi', '--sao-luu', sl).ma, 2, 'không đè tệp sao lưu cũ');
  assert.ok(existsSync(sl));
});

void test('từ tháng 12/2026 mốc xét bằng doanh số đã nhận, tháng 11 vẫn xét doanh số chốt; hoa hồng không dính', async () => {
  const { bang, sua } = await nap();
  const dau = [await bang('2026-11'), await bang()];
  await sua(team([A], { kpi: MOC }), { caThangTruoc: true });
  const t11 = await bang('2026-11'), t12 = await bang();
  assert.deepEqual([cb(t11)[1], cb(t12)[1]], [4, 4], 'mỗi tháng một nguồn số, cùng 85 triệu');
  assert.deepEqual([t11.xetDaNhan, t12.xetDaNhan, t11.co.a2.coBan.mocDu, t12.co.a2.coBan.mocDu], [false, true, { so: 85 * TR, muc: 100 * TR, can: 100 * TR }, { so: 85 * TR, muc: 100 * TR, can: 100 * TR }]);
  assert.equal(t12.co.a2.coBan.mocDu!.so, t12.co.a2.doanhSo);
  for (const [i, b] of [t11, t12].entries()) for (const [id] of NGUOI) assert.deepEqual([b.co[id].hoaHong, b.co[id].thuong], [dau[i].co[id].hoaHong, dau[i].co[id].thuong]);
  assert.deepEqual([(await bang('2026-12', '2026-12-16')).co.a2.coBan.mocDu, t12.conDangGiao], [{ so: 85 * TR, muc: 100 * TR, can: 51_612_904 }, true]);
  assert.deepEqual([conDonDangGiao('2026-12', '2027-01-09'), conDonDangGiao('2026-12', '2027-01-10'), conDonDangGiao('2026-11', '2026-12-02')], [true, false, false]);
});

void test('mốc đủ lương: sàn, bậc % và bậc tiền; không mốc nào trả đủ thì không có', () => {
  assert.deepEqual([mocDuLuong(6 * TR, MOC), mocDuLuong(6 * TR, kpiSan(90 * TR)), mocDuLuong(6 * TR, KPI_KHONG_XET), mocDuLuong(6 * TR, { xet: 'doanh-so', moc: [{ tu: 0, nhan: 50 }, { tu: 100, nhan: 100 }] })], [100 * TR, 90 * TR, null, null]);
  const tien: KpiLuong = { xet: 'tien', moc: [{ tu: 0, nhan: 0, tien: TR }, { tu: 50 * TR, nhan: 0, tien: 3 * TR }] };
  assert.deepEqual([mocDuLuong(3 * TR, tien), mocDuLuong(6 * TR, tien), mocDuLuong(0, tien)], [50 * TR, null, null]);
});

void test('KPI công ty = mốc đủ 100% lương cơ bản của từng người ở trang Lương; chưa có mốc thì giữ KPI công ty đang đặt; sếp đặt vẫn thắng', async () => {
  const { bang, sua, db, run } = await nap();
  const kpi = async (thang = '2026-12') => Object.fromEntries((await listTargets(thang, db)).filter((t) => t.scope === 'employee').map((t) => [t.refId, t]));
  assert.deepEqual(await kpi(), {}, 'chưa ai đặt mốc thì không đổi gì');
  await sua(team([A], { luongCoBan: 6 * TR, kpi: MOC }));
  await sua({ loai: 'nguoi', id: 'rg', dat: { kpi: kpiSan(70 * TR) } }, { teamCua: A });
  run("INSERT INTO targets (id,month,scope,ref_id,revenue,closed_orders,updated_at) VALUES ('t','2026-12','employee','a2',?,0,'x')", 30 * TR);
  const k = await kpi(), b = await bang();
  for (const r of b.rows) assert.equal(k[r.id]?.congTy ?? null, r.coBan.mocDu?.muc ?? null, r.id);
  assert.deepEqual([k.rg.revenue, k.a1.revenue, k.a1.nguon, k.a2.revenue, k.a2.nguon, k.a2.congTy], [70 * TR, 100 * TR, 'cong-ty', 30 * TR, 'sep', 100 * TR]);
  assert.equal(k.b1, undefined);
  assert.equal((await kpi('2026-11')).a1, undefined, 'tháng trước 12/2026 giữ cách cũ');
  // Mốc nhớ một phút phải riêng theo phạm vi: Leader team B mở trước thì chủ hệ thống vẫn đủ người, và ngược lại.
  await sua(team([B], { luongCoBan: 6 * TR, kpi: MOC }));
  const leader = await withSegLens(new URL(`http://x/?wscope=${B}`), () => kpi()), chu = await kpi(), leaderSau = await withSegLens(new URL(`http://x/?wscope=${B}`), () => kpi());
  assert.deepEqual([leader.b1?.congTy, leader.a1?.congTy ?? null, leaderSau.a1?.congTy ?? null], [100 * TR, null, null]);
  assert.deepEqual([chu.a1?.congTy, chu.b1?.congTy, chu.rg?.congTy], [100 * TR, 100 * TR, 70 * TR]);
});
