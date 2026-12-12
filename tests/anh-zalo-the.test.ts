// Ảnh báo cáo Zalo giống hẳn mẫu thẻ ZBS màu xanh lá (anh Vũ 12/12/2026: "Giống hẳn mẫu thẻ ZBS"; "phải đọc lại các thông báo hiện tại,
// xem t cần những thông tin gì thì m phải giữ nguyên cho t"). Mốc tests/fixtures/anh-zalo-chu-cu.json chụp từ bản cũ (daefacec) với cùng số ảo
// (tests/support/anh-zalo-mau.tsx): mỗi ảnh mới phải có đủ mọi chữ/số của ảnh cũ (đủ số lần, không phân biệt hoa thường),
// trừ các chữ của biểu đồ và thanh đã bỏ theo yêu cầu (danh sách BO dưới đây, có lý do).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { caoMoiAnh, tuMoiAnh } from './support/anh-zalo-dump';
import { bossImageHeight } from '../app/zalo-boss-image';
import type { BossImage, BossPage } from '../lib/zalo/boss-report';
import { bossNhieu } from './support/anh-zalo-mau';

const cu = JSON.parse(readFileSync(new URL('./fixtures/anh-zalo-chu-cu.json', import.meta.url), 'utf8')) as { cao: Record<string, number>; tu: Record<string, string[]> };

/** Chữ đã bỏ có chủ ý. Khoá = đầu tên ảnh. */
const BO: Record<string, { tu: RegExp; ly_do: string }[]> = {
  sang: [
    { tu: /^(—|-|7|ngày,?|tuần|trước|cùng|\d\d\/\d\d|\d\dh(\d\d)?|\(vạch|đen\)|biểu|đồ|giờ|các|sẽ|hiện|sau|vài|có|số\.?)$/, ly_do: 'Đầu não 12/12: bỏ biểu đồ đường ở ảnh sáng (nhãn, ngày đầu/cuối) và chữ "(vạch đen)" của thanh KPI' },
  ],
  ca: [{ tu: /^(thanh|doanh|số|khung)$/, ly_do: 'bỏ thanh ngang: chú giải "Thanh: doanh số khung" không còn thanh để chỉ' }],
};
const loai = (name: string) => (name.startsWith('sep-') ? 'sep' : name.startsWith('goi-') ? 'goi' : name.startsWith('ca-') && !name.startsWith('ca-team') ? 'ca' : 'sang');
const norm = (w: string) => w.toLowerCase().replace(/[▲▼]/g, '').replace(/[.,;:]+$/, '');

void test('ảnh thẻ giữ đủ mọi chữ và số của ảnh cũ', () => {
  const moi = tuMoiAnh();
  assert.deepEqual(Object.keys(moi).sort(), Object.keys(cu.tu).sort(), 'đủ mọi loại ảnh mẫu');
  const thieuHet: Record<string, string[]> = {};
  for (const [name, old] of Object.entries(cu.tu)) {
    const bag = new Map<string, number>();
    for (const w of moi[name].map(norm)) bag.set(w, (bag.get(w) ?? 0) + 1);
    const thieu: string[] = [];
    for (const raw of old) {
      const w = norm(raw);
      if (!w) continue;
      const n = bag.get(w) ?? 0;
      if (n > 0) bag.set(w, n - 1);
      else if (!(BO[loai(name)] ?? []).some((b) => b.tu.test(w))) thieu.push(raw);
    }
    if (thieu.length) thieuHet[name] = thieu;
    const all = moi[name].join(' ');
    assert.ok(all.includes('MEGATECH') && all.includes('Hệ thống báo cáo tự động'), `${name}: có đầu thẻ`);
    assert.ok(all.includes('Kính gửi'), `${name}: có câu Kính gửi`);
    assert.ok(all.includes('Xem chi tiết: posmegatech.com'), `${name}: có nút xanh`);
  }
  assert.deepEqual(thieuHet, {}, 'ảnh mới thiếu chữ');
});

void test('ảnh thẻ: nhiều dòng hơn thì ảnh cao hơn (không cắt dòng)', () => {
  const h: Record<string, number> = { ...caoMoiAnh() };
  for (const page of ['tong', 'sale', 'cskh', 'mkt'] as BossPage[]) h[`nhieu-${page}`] = bossImageHeight({ page, data: bossNhieu() } as BossImage);
  assert.ok(h['nhieu-sale'] > h['sep-sale'] && h['nhieu-mkt'] > h['sep-mkt'] && h['nhieu-cskh'] > h['sep-cskh'], 'nhiều team/POS → cao hơn');
  assert.ok(h['sang-bo-muc'] < h['sang-du'], 'bỏ mục ở Cài đặt báo cáo → thấp hơn');
});
