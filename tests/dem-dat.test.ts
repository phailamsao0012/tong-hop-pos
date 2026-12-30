import test from 'node:test';
import assert from 'node:assert/strict';
import { demDat, duCongTy } from '../lib/kpi/dem-dat';

// Số ảo: KPI công ty 150tr, tháng 30 ngày, đã qua 10 ngày nên phần phải có là 50tr.
type D = Parameters<typeof duCongTy>[0];
const dong: Record<string, D> = {
  dung: { revenue: 150e6, sepDat: 0, congTy: 150e6, nguon: 'cong-ty' },
  thieu1d: { revenue: 150e6, sepDat: 0, congTy: 150e6, nguon: 'cong-ty' },
  kip: { revenue: 300e6, sepDat: 300e6, congTy: 150e6, nguon: 'sep' },
  khongCoCongTy: { revenue: 90e6, sepDat: 90e6, congTy: null, nguon: 'sep' },
  khongTinh: { revenue: 0, sepDat: 0, congTy: 150e6, khongTinh: true, nguon: 'khong' },
  thangCu: { revenue: 60e6 },
  an: { revenue: 150e6, sepDat: 0, congTy: 150e6, nguon: 'cong-ty' },
};
const net: Record<string, number> = { dung: 150e6, thieu1d: 150e6 - 1, kip: 50e6, khongCoCongTy: 30e6, khongTinh: 400e6, thangCu: 20e6 - 1, an: 900e6 };
const dem = (them: Partial<Parameters<typeof demDat>[0]> = {}) => demDat({ ids: Object.keys(dong), dong: (id) => dong[id], daDat: (id) => net[id], xem: (id) => id !== 'an', soNgay: 10, ngayThang: 30, ...them });

void test('đủ KPI công ty: đúng bằng mức là đủ, thiếu 1 đồng là chưa', () => {
  assert.deepEqual(dem()['du-cong-ty'], { co: ['dung', 'thieu1d', 'kip'], dat: ['dung'] });
  assert.equal(duCongTy(dong.dung, 150e6), true);
  assert.equal(duCongTy(dong.dung, 150e6 - 1), false);
});

void test('đúng tiến độ: tính cả hôm nay, đúng bằng phần phải có là đạt', () => {
  assert.deepEqual(dem()['kip-cong-ty'], { co: ['dung', 'thieu1d', 'kip'], dat: ['dung', 'thieu1d', 'kip'] });
  assert.deepEqual(dem({ soNgay: 11 })['kip-cong-ty'].dat, ['dung', 'thieu1d']);
  assert.deepEqual(dem()['kip-sep'], { co: ['kip', 'khongCoCongTy', 'thangCu'], dat: ['khongCoCongTy'] });
});

void test('chưa có KPI công ty, không tính KPI, không được xem: không tô, không đếm', () => {
  assert.equal(duCongTy(dong.khongCoCongTy, 1e12), null);
  assert.equal(duCongTy(dong.khongTinh, 1e12), null);
  assert.equal(duCongTy(undefined, 1e12), null);
  for (const m of Object.values(dem())) for (const id of ['an', 'khongTinh']) assert.ok(!m.co.includes(id));
});

void test('chọn một POS: mức chia theo POS như KPI đang áp dụng', () => {
  const chia = (g: number) => g / 3;
  assert.deepEqual(dem({ chia })['du-cong-ty'].dat, ['dung', 'thieu1d', 'kip']);
  assert.equal(duCongTy(dong.kip, 50e6, chia), true);
  assert.equal(duCongTy(dong.kip, 50e6 - 1, chia), false);
});
