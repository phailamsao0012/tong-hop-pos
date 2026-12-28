// Lương kiểu bảng sửa ngay (28/12/2026): mốc, mức riêng, lương cơ bản theo KPI, tháng cũ giữ nguyên, hoàn tác. Toàn số ảo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyDb } from './support/d1-sqlite';
import { LUONG_AO } from '../lib/demo/luong-ao';
import { hoanTacLuong, readLichSuLuong, readLuongSettings, saveLuongSettings, suaLuong } from '../lib/luong/cai-dat';
import { hoaHongReport } from '../lib/luong/hoa-hong-report';
import { tinhHoaHong } from '../lib/luong/hoa-hong-rules';
import { apSua, bacTuMoc, kiemKpi, kiemMoc, kiemSua, mocDat, mocTuBac, mucCuaNguoi, tinhLuongCoBan, type NoiDungLuong, type SuaLuong } from '../lib/luong/muc-luong';
import { docPhan, docTien } from '../lib/luong/doc-so';
import { SEGMENT_READY_KEY, SEGMENT_READY_VALUE, resetSegmentReadyMemo } from '../lib/reports/stats';

const TR = 1_000_000, NOW = '2026-12-28T03:00:00Z';
const nd: NoiDungLuong = { ...LUONG_AO, nguoi: {} };
const moc = (...a: [number, number, number][]) => a.map(([tu, phanTram, thuong]) => ({ tu: tu * TR, phanTram, thuong }));

void test('bậc cũ thành mốc liền nhau: khoảng hở là mốc 0%, tiền mọi mức doanh số không đổi', () => {
  // Sale Mycos ảo hở 150 tới 200 triệu.
  assert.deepEqual(mocTuBac(LUONG_AO.coChe[0].bac).map((m) => [m.tu / TR, m.phanTram]), [[0, 0], [80, 1.5], [150, 0], [200, 2.5]]);
  for (const c of LUONG_AO.coChe) {
    const moi = { ...c, bac: bacTuMoc(mocTuBac(c.bac)) };
    for (let ds = 0; ds <= 260; ds += 10) for (const lech of [-1, 0, 1]) {
      const d = ds * TR + lech;
      // Đúng X đồng ở bậc "trên X": nay thuộc mốc dưới, như bậc cũ "đến dưới X"; trước đây rơi vào khe không bậc nào.
      if (c.bac.some((b) => b.tuLoaiTru && b.tu === d)) continue;
      for (const gd of ['chinh-thuc', 'thu-viec-1', 'thu-viec-2'] as const) assert.equal(tinhHoaHong(moi, d, gd).tong, tinhHoaHong(c, d, gd).tong, `${c.id} ${d} ${gd}`);
    }
  }
});

void test('mốc: tự xếp, chặn trùng, thêm mốc 0; tìm đúng mốc đạt', () => {
  assert.equal(kiemMoc([...moc([50, 2, 0]), ...moc([50, 3, 0])]), null);
  const m = kiemMoc([...moc([100, 3, 0]), ...moc([50, 2, 0])])!;
  assert.deepEqual(m.map((x) => x.tu / TR), [0, 50, 100]);
  assert.deepEqual([0, 49.999999, 50, 100].map((x) => mocDat(m, x * TR)), [0, 0, 1, 2]);
});

void test('mức riêng thay mức nhóm, về mức chung thì bỏ hết phần riêng nhưng giữ nhóm chọn tay', () => {
  const sua = (n: NoiDungLuong, s: SuaLuong) => apSua(n, s);
  let n = sua(nd, { loai: 'nhom', ma: 'sale-ga', dat: { luongCoBan: 5 * TR } });
  n = sua(n, { loai: 'nguoi', id: 'a', dat: { coChe: 'sale-ga', luongCoBan: 7 * TR, moc: moc([0, 9, 0]) } });
  assert.equal(mucCuaNguoi(n, 'sale-ga', n.nguoi.a).luongCoBan, 7 * TR);
  assert.equal(mucCuaNguoi(n, 'sale-ga', n.nguoi.b).luongCoBan, 5 * TR);
  assert.equal(tinhHoaHong(mucCuaNguoi(n, 'sale-ga', n.nguoi.a).coChe!, 10 * TR, 'chinh-thuc').hoaHong, 900_000);
  assert.deepEqual(sua(n, { loai: 've-chung', id: 'a' }).nguoi, { a: { coChe: 'sale-ga' } });
  // 0 đồng riêng khác với "không có số riêng".
  assert.equal(mucCuaNguoi(n, 'sale-ga', { luongCoBan: 0 }).luongCoBan, 0);
  assert.deepEqual(nd.nguoi, {}, 'không đổi bản gốc');
  assert.ok(kiemSua({ loai: 'nguoi', id: '__proto__', dat: { luongCoBan: 1 } }, []).loi);
});

void test('lương cơ bản theo KPI: đủ mốc, sát mốc, chưa có KPI nhận đủ, không xét nhận đủ', () => {
  const kpi = kiemKpi({ xet: 'doanh-so', moc: [{ tu: 100, nhan: 100 }, { tu: 0, nhan: 50 }, { tu: 80, nhan: 80 }] })!;
  const t = (thucTe: number, denNay = 100) => tinhLuongCoBan(6 * TR, kpi, { thucTe, mucTieu: 200, denNay });
  assert.deepEqual([79.99, 80, 99.99, 100, 150].map((x) => t(x).tien / TR), [3, 4.8, 4.8, 6, 6]);
  assert.equal(t(99.99).dat, 99.9, 'làm tròn xuống, không cho 99,99% thành 100%');
  assert.deepEqual([tinhLuongCoBan(6 * TR, kpi, null).tien, tinhLuongCoBan(6 * TR, kpi, null).thieuKpi], [6 * TR, true]);
  assert.equal(tinhLuongCoBan(6 * TR, { ...kpi, xet: 'khong' }, null).thieuKpi, false);
  assert.equal(kiemKpi({ xet: 'doanh-so', moc: [{ tu: 10, nhan: 50 }] }), null, 'mốc đầu phải từ 0%');
});

function world() {
  resetSegmentReadyMemo();
  const { raw, db } = emptyDb();
  const run = (sql: string, ...a: (string | number | null)[]) => raw.prepare(sql).run(...a);
  run('INSERT INTO pos_shops (id,name,status,last_sync_at) VALUES (?,?,?,?)', 'bio-nano', 'x', 'connected', NOW);
  for (const [id, ten] of [['u-a', 'A ảo SALE'], ['u-b', 'B ảo CSKH'], ['u-moi', 'Mới ảo SALE']]) run('INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at) VALUES (?,?,?,?,1,?)', `b:${id}`, 'bio-nano', id, ten, NOW);
  for (const m of ['2026-11', '2026-12']) for (const [id, net] of [['u-a', 100 * TR], ['u-b', 60 * TR]] as const)
    run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,closed_net,orders,updated_at) VALUES (?,?,?,?,?,?,?,?,?)', `${m}:${id}`, 'bio-nano', `${m}-05`, id, net, 5, net, 5, NOW);
  run('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)', SEGMENT_READY_KEY, SEGMENT_READY_VALUE, NOW);
  return { raw, db };
}

void test('sửa tháng này không đổi tháng trước; "áp cả tháng trước" mới đổi; hoàn tác trả đúng; lịch sử ghi từ số nào sang số nào', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    const luong = async (thang: string, id = 'u-a') => (await hoaHongReport(db, thang, '2026-12-28')).rows.find((r) => r.id === id)!.tongLuong;
    const goc = await luong('2026-11');
    assert.equal(goc, 1_500_000);
    const sua = (s: SuaLuong, caThangTruoc = false, thang = '2026-12') => suaLuong(db, { sua: s, thang, thangNay: '2026-12', caThangTruoc, nhomCua: 'sale-ga' }, 'Chủ ảo', NOW);
    const cb: SuaLuong = { loai: 'nguoi', id: 'u-a', dat: { luongCoBan: 5 * TR } };
    assert.match(await sua(cb), /A ảo SALE: lương cơ bản 0 thành 5\.000\.000/);
    assert.deepEqual([await luong('2026-11'), await luong('2026-12')], [goc, goc + 5 * TR]);
    await sua({ loai: 'nguoi', id: 'u-a', dat: { moc: moc([0, 0, 0], [80, 4, 0]) } });
    assert.deepEqual([await luong('2026-11'), await luong('2026-12')], [goc, 4 * TR + 5 * TR]);
    await sua(cb, true);
    assert.deepEqual([await luong('2026-11'), await luong('2026-12')], [goc + 5 * TR, 9 * TR], 'chỉ đúng phần sửa đó áp ngược, mốc riêng tháng 12 không áp');
    // Sửa riêng tháng 11: tháng 12 không đổi.
    await sua({ loai: 'nguoi', id: 'u-a', dat: { luongCoBan: 1 * TR } }, false, '2026-11');
    assert.deepEqual([await luong('2026-11'), await luong('2026-12')], [goc + 1 * TR, 9 * TR]);
    await hoanTacLuong(db, 'Chủ ảo', NOW); await hoanTacLuong(db, 'Chủ ảo', NOW);
    assert.deepEqual([await luong('2026-11'), await luong('2026-12')], [goc, 9 * TR]);
    await hoanTacLuong(db, 'Chủ ảo', NOW); await hoanTacLuong(db, 'Chủ ảo', NOW);
    assert.equal(await luong('2026-12'), goc);
    assert.equal(await hoanTacLuong(db, 'Chủ ảo', NOW), null);
    assert.equal(await luong('2026-12', 'u-b'), Math.round(60 * TR * 0.02), 'người khác không bị đụng');
    const ls = await readLichSuLuong(db);
    assert.equal(ls.coLui, false);
    assert.ok(ls.lichSu.some((l) => /từ 80\.000\.000 ăn 1,5% thành 4%/.test(l.chu)), JSON.stringify(ls.lichSu.map((l) => l.chu)));
  } finally { resetSegmentReadyMemo(); raw.close(); }
});

void test('bản lưu cũ: tỉ lệ riêng và gán tay cũ vẫn áp; sửa một số thì phần cũ không mất', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: LUONG_AO, rieng: { 'u-a': 5 }, gan: { 'u-b': 'cskh-lon' } }, 'test', NOW);
    const xem = async () => (await hoaHongReport(db, '2026-12', '2026-12-28')).rows;
    const a = (await xem()).find((r) => r.id === 'u-a')!;
    assert.deepEqual([a.phanTram, a.hoaHong, a.coRieng], [5, 5 * TR, true]);
    await suaLuong(db, { sua: { loai: 'nhom', ma: 'sale-ga', dat: { luongCoBan: 3 * TR } }, thang: '2026-12', thangNay: '2026-12', caThangTruoc: false, nhomCua: null }, 'x', NOW);
    const sau = await xem();
    assert.deepEqual([sau.find((r) => r.id === 'u-a')!.hoaHong, sau.find((r) => r.id === 'u-a')!.coBan.tien, sau.find((r) => r.id === 'u-b')!.coChe], [5 * TR, 3 * TR, 'cskh-lon']);
    assert.equal((await readLuongSettings(db, '2026-11')).caiDat.coChe.find((c) => c.id === 'sale-ga')!.luongCoBan, undefined);
  } finally { resetSegmentReadyMemo(); raw.close(); }
});

void test('người chưa có đơn vẫn có dòng ở tháng đang chạy (để đặt lương cơ bản), không hiện ở tháng cũ', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    const m = (await hoaHongReport(db, '2026-12', '2026-12-28')).rows.find((r) => r.id === 'u-moi');
    assert.deepEqual([m?.chuaCoDon, m?.coChe, m?.tongLuong], [true, null, 0]);
    assert.equal((await hoaHongReport(db, '2026-11', '2026-12-28')).rows.some((r) => r.id === 'u-moi'), false);
    await suaLuong(db, { sua: { loai: 'nguoi', id: 'u-moi', dat: { luongCoBan: 4 * TR } }, thang: '2026-12', thangNay: '2026-12', caThangTruoc: false, nhomCua: null }, 'x', NOW);
    assert.equal((await hoaHongReport(db, '2026-12', '2026-12-28')).rows.find((r) => r.id === 'u-moi')!.tongLuong, 4 * TR);
  } finally { resetSegmentReadyMemo(); raw.close(); }
});

void test('xét KPI trong bảng: lấy số trang KPI của đúng tháng', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    const kpi = { xet: 'doanh-so' as const, moc: [{ tu: 0, nhan: 50 }, { tu: 100, nhan: 100 }] };
    await suaLuong(db, { sua: { loai: 'nhom', ma: 'sale-ga', dat: { luongCoBan: 6 * TR, kpi } }, thang: '2026-11', thangNay: '2026-12', caThangTruoc: true, nhomCua: null }, 'x', NOW);
    const a = async () => (await hoaHongReport(db, '2026-11', '2026-12-28')).rows.find((r) => r.id === 'u-a')!.coBan;
    assert.deepEqual([(await a()).tien, (await a()).thieuKpi], [6 * TR, true], 'chưa đặt KPI: nhận đủ, có dấu nhắc');
    raw.prepare('INSERT INTO targets (id,month,scope,ref_id,revenue,updated_at) VALUES (?,?,?,?,?,?)').run('t1', '2026-11', 'employee', 'u-a', 200 * TR, NOW);
    assert.deepEqual([(await a()).dat, (await a()).tien], [50, 3 * TR]);
  } finally { resetSegmentReadyMemo(); raw.close(); }
});

void test('đọc số gõ tay: 6tr, 6,5 triệu, 6.000.000; số mơ hồ thì không nhận', () => {
  assert.deepEqual(['6tr', '6,5 triệu', '6.000.000', '6000000 đ', '500k', '0'].map(docTien), [6 * TR, 6.5 * TR, 6 * TR, 6 * TR, 500_000, 0]);
  assert.deepEqual(['6,5', '6.0000', '-5', '', 'abc', '1e9'].map(docTien), [null, null, null, null, null, null]);
  assert.deepEqual(['1,5', '1.5%', '100', '101', '', '-1'].map((s) => docPhan(s)), [1.5, 1.5, 100, null, null, null]);
});
