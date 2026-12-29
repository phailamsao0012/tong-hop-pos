// Lương cơ bản theo văn phòng Hà Nội, Thái Nguyên (anh Vũ duyệt plan 29/12/2026). Toàn số ảo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyDb } from './support/d1-sqlite';
import { LUONG_AO } from '../lib/demo/luong-ao';
import { hoanTacLuong, readLichSuLuong, readLuongSettings, saveLuongSettings, suaLuong } from '../lib/luong/cai-dat';
import { hoaHongReport } from '../lib/luong/hoa-hong-report';
import { maVanPhong, type KpiLuong } from '../lib/luong/hoa-hong-rules';
import { apSua, kiemSua, mucCuaNguoi, type NoiDungLuong, type SuaLuong } from '../lib/luong/muc-luong';
import { SEGMENT_READY_KEY, SEGMENT_READY_VALUE, resetSegmentReadyMemo } from '../lib/reports/stats';

const TR = 1_000_000, NOW = '2026-12-28T03:00:00Z';
const KPI: KpiLuong = { xet: 'doanh-so', moc: [{ tu: 0, nhan: 50 }, { tu: 100, nhan: 100 }] };

void test('tên văn phòng ra mã; ghi cả hai nơi hoặc nơi khác thì chưa rõ', () => {
  assert.deepEqual(['Hà Nội', 'Văn phòng Thái Nguyên', 'HN', 'thai nguyen', 'Hà Nội,Thái Nguyên', 'Đà Nẵng', null].map(maVanPhong), ['hn', 'tn', 'hn', 'tn', null, null, null]);
});

void test('thứ tự lấy số: riêng của người, văn phòng, mức chung; bỏ số văn phòng thì về mức chung', () => {
  const goc: NoiDungLuong = { ...LUONG_AO, nguoi: {} }, lam = (n: NoiDungLuong, ...l: SuaLuong[]) => l.reduce(apSua, n);
  const n = lam(goc, { loai: 'nhom', ma: 'sale-ga', dat: { luongCoBan: 5 * TR } }, { loai: 'van-phong', ma: 'sale-ga', vp: 'hn', dat: { luongCoBan: 7 * TR, kpi: KPI } });
  const cb = (x: NoiDungLuong, vp: 'hn' | 'tn' | null, rieng = {}) => mucCuaNguoi(x, 'sale-ga', rieng, vp).luongCoBan / TR;
  assert.deepEqual([cb(n, 'hn'), cb(n, 'tn'), cb(n, null), cb(n, 'hn', { luongCoBan: 9 * TR })], [7, 5, 5, 9]);
  assert.deepEqual([mucCuaNguoi(n, 'sale-ga', {}, 'hn').kpi.xet, mucCuaNguoi(n, 'sale-ga', {}, 'tn').kpi.xet], ['doanh-so', 'khong']);
  assert.deepEqual(mucCuaNguoi(n, 'sale-ga', {}, 'hn').moc, mucCuaNguoi(goc, 'sale-ga', {}).moc, 'hoa hồng dùng chung');
  // Đổi mức chung không đụng số đã đặt của văn phòng; 0 đồng là một số, khác với để trống.
  assert.deepEqual([cb(lam(n, { loai: 'nhom', ma: 'sale-ga', dat: { luongCoBan: 6 * TR } }), 'hn'), cb(lam(n, { loai: 'van-phong', ma: 'sale-ga', vp: 'tn', dat: { luongCoBan: 0 } }), 'tn')], [7, 0]);
  const bo = lam(n, { loai: 'van-phong', ma: 'sale-ga', vp: 'hn', dat: { luongCoBan: null, kpi: null } });
  assert.equal('vanPhong' in bo.coChe.find((c) => c.id === 'sale-ga')!, false); assert.equal(cb(bo, 'hn'), 5);
  assert.deepEqual(lam(n, { loai: 'nguoi', id: 'a', dat: { vanPhong: 'tn', luongCoBan: 1 } }, { loai: 've-chung', id: 'a' }).nguoi.a, { vanPhong: 'tn' });
});

void test('kiểm dữ liệu gửi lên: chỉ nhận lương cơ bản và mức KPI cho hai văn phòng', () => {
  const k = (x: object) => kiemSua({ loai: 'van-phong', ma: 'sale-ga', vp: 'hn', ...x }, []);
  assert.deepEqual(k({ dat: { luongCoBan: null } }).sua, { loai: 'van-phong', ma: 'sale-ga', vp: 'hn', dat: { luongCoBan: null } });
  for (const x of [{ vp: 'dn', dat: { luongCoBan: 1 } }, { ma: 'x', dat: { luongCoBan: 1 } }, { dat: {} }, { dat: { luongCoBan: -1 } }, { dat: { moc: [] } }, { dat: { thuViec: null } }, { dat: { kpi: { xet: 'x', moc: [] } } }]) assert.ok(k(x).loi, JSON.stringify(x));
  assert.ok(kiemSua({ loai: 'nguoi', id: 'a', dat: { vanPhong: 'dn' } }, []).loi);
});

void test('bảng lương: chưa nhập thì không ai đổi; nhập Hà Nội thì chỉ người Hà Nội đổi; tháng cũ giữ; hoàn tác được', async () => {
  resetSegmentReadyMemo();
  const { raw, db: d1 } = emptyDb();
  const run = (sql: string, ...v: (string | number | null)[]) => raw.prepare(sql).run(...v);
  run('INSERT INTO pos_shops (id,name,status,last_sync_at) VALUES (?,?,?,?)', 'bio-nano', 'x', 'connected', NOW);
  run('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)', SEGMENT_READY_KEY, SEGMENT_READY_VALUE, NOW);
  for (const [id, ten] of [['hn', 'Lan ảo SALE HN'], ['tn', 'Mai ảo SALE TN'], ['la', 'Cúc ảo SALE'], ['rg', 'Đào ảo SALE HN']]) {
    run('INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at) VALUES (?,?,?,?,1,?)', `b:${id}`, 'bio-nano', id, ten, NOW);
    run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,closed_net,orders,updated_at) VALUES (?,?,?,?,?,?,?,?,?)', `d:${id}`, 'bio-nano', '2026-12-05', id, 100 * TR, 5, 100 * TR, 5, NOW);
  }
  const boi = 'chu@test';
  await saveLuongSettings(d1, { caiDat: { ...LUONG_AO, coChe: LUONG_AO.coChe.map((c) => ({ ...c, luongCoBan: 5 * TR })) } }, boi, NOW);
  const sua = (s: SuaLuong, vpCua: 'hn' | 'tn' | null = null) => suaLuong(d1, { sua: s, thang: '2026-12', thangNay: '2026-12', caThangTruoc: false, nhomCua: 'sale-ga', vpCua }, boi, NOW);
  const bang = async () => Object.fromEntries((await hoaHongReport(d1, '2026-12', '2026-12-28')).rows.map((r) => [r.id, r]));
  const cb = async () => { const b = await bang(); return ['hn', 'tn', 'la', 'rg'].map((i) => b[i].coBan.tien / TR); };
  const dau = await bang();
  assert.deepEqual(['hn', 'tn', 'la'].map((i) => [dau[i].vanPhong, dau[i].vanPhongNguon]), [['hn', 'ten'], ['tn', 'ten'], [null, null]]);
  assert.deepEqual(await cb(), [5, 5, 5, 5], 'chưa nhập mức văn phòng thì đúng như mức chung');
  await sua({ loai: 'nguoi', id: 'rg', dat: { luongCoBan: 9 * TR } }, 'hn');
  assert.match(await sua({ loai: 'van-phong', ma: 'sale-ga', vp: 'hn', dat: { luongCoBan: 7 * TR } }), /văn phòng Hà Nội: lương cơ bản 5\.000\.000 \(theo mức chung của nhóm\) thành 7\.000\.000$/);
  assert.deepEqual(await cb(), [7, 5, 5, 9]);
  const sau = await bang();
  for (const i of ['hn', 'tn', 'la', 'rg']) assert.deepEqual([sau[i].hoaHong, sau[i].thuong, sau[i].coChe], [dau[i].hoaHong, dau[i].thuong, dau[i].coChe], 'hoa hồng, thưởng, nhóm không đổi');
  assert.equal((await hoaHongReport(d1, '2026-12', '2026-12-28')).coChe.length, 8);
  assert.equal((await readLuongSettings(d1, '2026-11')).caiDat.coChe.some((c) => c.vanPhong), false, 'tháng trước giữ nguyên');
  // Lịch sử sửa người Hà Nội phải ghi số cũ đang áp (mức văn phòng), không phải mức chung.
  assert.match(await sua({ loai: 'nguoi', id: 'hn', dat: { luongCoBan: 8 * TR } }, 'hn'), /lương cơ bản 7\.000\.000 thành 8\.000\.000/);
  await hoanTacLuong(d1, boi, NOW);
  // Chưa rõ văn phòng: chọn tay thì theo văn phòng đó. Người đã rõ thì nguồn tự động thắng.
  assert.match(await sua({ loai: 'nguoi', id: 'la', dat: { vanPhong: 'hn' } }), /văn phòng chưa rõ thành Hà Nội$/);
  await sua({ loai: 'nguoi', id: 'tn', dat: { vanPhong: 'hn' } }, 'tn');
  assert.deepEqual(await cb(), [7, 5, 7, 9]);
  assert.equal((await bang()).la.vanPhongNguon, 'tay');
  await hoanTacLuong(d1, boi, NOW); await hoanTacLuong(d1, boi, NOW); await hoanTacLuong(d1, boi, NOW);
  assert.deepEqual(await cb(), [5, 5, 5, 9], 'hoàn tác về như trước');
  assert.match((await readLichSuLuong(d1)).lichSu[0].chu, /^Hoàn tác: Nhóm Sale Gà, văn phòng Hà Nội/);
  resetSegmentReadyMemo(); raw.close();
});
