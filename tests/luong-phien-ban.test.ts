// Cơ chế hoa hồng theo tháng, tỉ lệ riêng, về bản trước (plan 14 việc 09/12/2026, việc 1). Bậc và người giả.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { PHIEN_BAN_TRONG, banChoThang, kiemRieng, luuBan, veBanTruoc } from '../lib/luong/phien-ban';
import { readLuongSettings, revertLuongSettings, saveLuongSettings } from '../lib/luong/cai-dat';
import { apTiLeRieng, tinhHoaHong, type CoChe } from '../lib/luong/hoa-hong-rules';
import { POS_DU_AN_TRONG } from '../lib/luong/hoa-hong-rules';

const coChe = (pt: number): CoChe => ({ id: 'sale-mycos', ten: 'Sale Mycos ảo', boPhan: 'sale', kpi: 0, thuViec: null, phanTramThuViec: 0, bac: [{ tu: 0, den: null, phanTram: pt, thuong: 50 }] });
const luu = (pt: number) => ({ coChe: [coChe(pt)], posDuAn: POS_DU_AN_TRONG });

void test('phiên bản theo tháng: áp từ tháng sửa trở đi, tháng trước giữ; "áp cả tháng trước" ghi bản gốc; về bản trước', () => {
  let s = PHIEN_BAN_TRONG, goc: string | null = 'G0';
  ({ s, goc } = luuBan(s, goc, { value: 'T12', rieng: { a: 2 }, thang: '2026-12', caThangTruoc: false, boi: 'Chủ', luc: 'l1' }));
  assert.equal(goc, 'G0');
  assert.equal(banChoThang(s, goc, '2026-11').value, 'G0');
  assert.deepEqual(banChoThang(s, goc, '2026-12'), { value: 'T12', rieng: { a: 2 }, tu: '2026-12' });
  assert.equal(banChoThang(s, goc, '2027-01').value, 'T12');
  // Sửa tháng 11 (áp từ 11): bỏ phiên bản các tháng sau.
  ({ s, goc } = luuBan(s, goc, { value: 'T11', rieng: {}, thang: '2026-11', caThangTruoc: false, boi: 'Chủ', luc: 'l2' }));
  assert.deepEqual(s.phienBan.map((p) => p.tu), ['2026-11']);
  assert.equal(banChoThang(s, goc, '2026-12').value, 'T11');
  // Áp cả tháng trước: bản gốc mới, hết phiên bản.
  ({ s, goc } = luuBan(s, goc, { value: 'ALL', rieng: { b: 1 }, thang: '2026-12', caThangTruoc: true, boi: 'Chủ', luc: 'l3' }));
  assert.equal(goc, 'ALL');
  assert.deepEqual(s.phienBan, []);
  assert.deepEqual(banChoThang(s, goc, '2026-01').rieng, { b: 1 });
  // Về bản trước từng bước.
  let v = veBanTruoc(s)!;
  assert.equal(v.goc, 'G0'); assert.equal(v.boLan.luc, 'l3');
  assert.equal(banChoThang(v.s, v.goc, '2026-12').value, 'T11');
  v = veBanTruoc(v.s)!; v = veBanTruoc(v.s)!;
  assert.equal(banChoThang(v.s, v.goc, '2026-12').value, 'G0');
  assert.equal(veBanTruoc(v.s), null);
});

void test('tỉ lệ riêng: thay % của bậc trên toàn bộ doanh số, thưởng bậc giữ; kiểm số gửi lên', () => {
  const kq = tinhHoaHong(coChe(3), 1_000_000, 'chinh-thuc');
  assert.deepEqual([kq.hoaHong, kq.thuong], [30_000, 50]);
  const r = apTiLeRieng(kq, 1_000_000, 4.5);
  assert.deepEqual([r.phanTram, r.hoaHong, r.thuong, r.tong], [4.5, 45_000, 50, 45_050]);
  assert.deepEqual(kiemRieng({ a: 2.5, b: null, c: '' }).rieng, { a: 2.5 });
  assert.ok(kiemRieng({ a: 120 }).loi);
  assert.ok(kiemRieng([1]).loi);
});

void test('lưu theo tháng trên D1: tháng trước giữ bản cũ, có lịch sử ai sửa, về bản trước', async () => {
  const { raw, db } = emptyDb();
  try {
    await saveLuongSettings(db, { caiDat: luu(2) }, 'Chủ hệ thống', '2026-12-01T01:00:00Z');
    await saveLuongSettings(db, { caiDat: luu(3), rieng: { 'u-a': 5 }, thang: '2026-12' }, 'Chủ hệ thống', '2026-12-09T01:00:00Z');
    const nov = await readLuongSettings(db, '2026-11'), dec = await readLuongSettings(db, '2026-12');
    assert.equal(nov.caiDat.coChe[0].bac[0].phanTram, 2);
    assert.deepEqual(nov.rieng, {});
    assert.equal(nov.apTu, null);
    assert.equal(dec.caiDat.coChe[0].bac[0].phanTram, 3);
    assert.deepEqual(dec.rieng, { 'u-a': 5 });
    assert.equal(dec.apTu, '2026-12');
    assert.deepEqual(dec.lichSu.map((l) => [l.thang, l.caThangTruoc]), [['2026-12', false], [null, true]]);
    assert.equal(dec.caiDat.capNhat?.boi, 'Chủ hệ thống');
    // Chỉ lưu tỉ lệ riêng: giữ bậc của tháng đó.
    await saveLuongSettings(db, { rieng: { 'u-a': 6 }, thang: '2026-12' }, 'Chủ hệ thống', '2026-12-09T02:00:00Z');
    assert.equal((await readLuongSettings(db, '2026-12')).caiDat.coChe[0].bac[0].phanTram, 3);
    assert.deepEqual((await readLuongSettings(db, '2026-12')).rieng, { 'u-a': 6 });
    const bo = await revertLuongSettings(db, '2026-12-09T03:00:00Z');
    assert.equal(bo?.luc, '2026-12-09T02:00:00Z');
    assert.deepEqual((await readLuongSettings(db, '2026-12')).rieng, { 'u-a': 5 });
    await revertLuongSettings(db, 'x'); await revertLuongSettings(db, 'x');
    assert.equal((await readLuongSettings(db, '2026-12')).caiDat.coChe.length, 0, 'về tới lúc chưa có bản nào');
    assert.equal(await revertLuongSettings(db, 'x'), null);
  } finally { raw.close(); }
});
