// Ảnh báo cáo Zalo kiểu thẻ xanh lá (anh Vũ 12/12/2026: "phải đọc lại các thông báo hiện tại, xem t cần những thông tin gì thì m phải giữ nguyên cho t").
// Mốc tests/fixtures/anh-zalo-chu-cu.json chụp từ bản cũ (daefacec) với cùng số ảo (tests/support/anh-zalo-mau.tsx):
// mỗi ảnh mới phải có đủ mọi chữ/số của ảnh cũ (đủ số lần), và chỉ cao thêm đúng phần khung thẻ (bảng, số dòng giữ nguyên).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { caoMoiAnh, tuMoiAnh } from './support/anh-zalo-dump';

const cu = JSON.parse(readFileSync(new URL('./fixtures/anh-zalo-chu-cu.json', import.meta.url), 'utf8')) as { cao: Record<string, number>; tu: Record<string, string[]> };

void test('ảnh kiểu thẻ giữ đủ mọi chữ và số của ảnh cũ', () => {
  const moi = tuMoiAnh();
  assert.deepEqual(Object.keys(moi).sort(), Object.keys(cu.tu).sort(), 'đủ mọi loại ảnh mẫu');
  for (const [name, old] of Object.entries(cu.tu)) {
    const bag = new Map<string, number>();
    for (const w of moi[name]) bag.set(w, (bag.get(w) ?? 0) + 1);
    const thieu: string[] = [];
    for (const w of old) {
      const n = bag.get(w) ?? 0;
      if (n > 0) bag.set(w, n - 1);
      else thieu.push(w);
    }
    assert.deepEqual(thieu, [], `${name}: ảnh mới thiếu chữ`);
    assert.ok(moi[name].includes('MEGATECH') && moi[name].join(' ').includes('Hệ thống báo cáo tự động'), `${name}: có đầu thẻ`);
    assert.ok(!moi[name].some((w) => w.includes('posmegatech')), `${name}: không có nút đường dẫn (anh Vũ "bỏ link đi")`);
  }
});

void test('ảnh kiểu thẻ chỉ cao thêm đúng phần khung, mỗi loại một mức', () => {
  const moi = caoMoiAnh();
  const loai = (name: string) => (name.startsWith('sep-') ? 'sep' : name.startsWith('goi-') ? 'goi' : name.startsWith('ca-') && !name.startsWith('ca-team') ? 'ca' : 'sang');
  const them = new Map<string, Set<number>>();
  for (const [name, h] of Object.entries(cu.cao)) {
    const set = them.get(loai(name)) ?? new Set<number>();
    set.add(moi[name] - h);
    them.set(loai(name), set);
  }
  for (const [k, set] of them) {
    assert.equal(set.size, 1, `${k}: mọi ảnh cao thêm như nhau (${[...set].join(', ')})`);
    const d = [...set][0];
    assert.ok(d > 50 && d < 300, `${k}: cao thêm ${d}`);
  }
});
