// Giao diện tối giản theo Bản A (plan 2026-12-29-giao-dien-toi-gian): cờ tắt mặc định, phép xếp số của Tổng quan, cột biểu tượng theo quyền, một chiều cao nút.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TOI_GIAN } from '../app/tg/co';
import { dongCot, type NhomCot } from '../app/tg/muc-cot';
import { congDon, mocTruc, theoNgay, theoTuan, tomTat, type ThangSo } from '../app/tg/so-tong-quan';

// 01/12/2026 là thứ Ba; số ảo.
const thang: ThangSo = { month: '2026-12', day: 9, daysInMonth: 31, total: { orders: 6, net: 600 },
  daily: [{ day: '2026-12-01', orders: 1, net: 100 }, { day: '2026-12-06', orders: 2, net: 200 }, { day: '2026-12-07', orders: 3, net: 300 }] };

void test('cờ tắt khi không đặt THP_TOI_GIAN', () => assert.equal(TOI_GIAN, false));

void test('theo ngày, cộng dồn, theo tuần cộng lại đúng bằng tổng tháng', () => {
  const ngay = theoNgay(thang);
  assert.equal(ngay.length, 9);
  assert.equal(ngay[1].net, 0);
  assert.deepEqual(congDon(thang), [100, 100, 100, 100, 100, 300, 600, 600, 600]);
  assert.deepEqual(theoTuan(thang), [{ tu: 1, den: 6, ngay: 6, net: 300 }, { tu: 7, den: 9, ngay: 3, net: 300 }]);
});

void test('tóm tắt: ngày cao nhất, trung bình, cần mỗi ngày; chưa đặt mục tiêu thì để trống', () => {
  const t = tomTat(thang, 2800);
  assert.deepEqual(t.cao, { n: 7, net: 300 });
  assert.equal(Math.round(t.trungBinh), 67);
  assert.equal(t.conNgay, 22);
  assert.equal(t.canMoiNgay, 100);
  assert.equal(tomTat(thang, 0).canMoiNgay, null);
  assert.equal(tomTat(thang, 0).dat, null);
  assert.equal(tomTat({ ...thang, day: 31 }, 2800).canMoiNgay, null);
});

void test('mốc trục đứng luôn bao số lớn nhất', () => {
  for (const max of [1, 7, 149, 200, 999, 4_320_000]) assert.ok((mocTruc(max).at(-1) ?? 0) >= max, String(max));
  assert.deepEqual(mocTruc(0), [0]);
});

void test('cột biểu tượng giữ đúng mục của menu theo quyền, không thêm không bớt', () => {
  const nhom: NhomCot<string>[] = [
    { title: 'Điều hành', items: [{ id: 'center', label: 'Điều hành', icon: 1, match: ['center', 'overview'] }] },
    { title: 'Bộ phận', items: [{ id: 'sale-overview', label: 'Sale', icon: 1, deptKey: 'sale' }, { id: 'cskh-overview', label: 'CSKH', icon: 1, deptKey: 'cskh' }] },
    { title: 'Hệ thống', items: [{ id: 'config', label: 'Cài đặt', icon: 1, deptKey: 'cai-dat' }] },
  ];
  const chu = dongCot(nhom, 'overview');
  assert.deepEqual([...chu.tren, ...chu.duoi].map((m) => m.label), ['Điều hành', 'Sale', 'CSKH', 'Cài đặt']);
  assert.deepEqual(chu.tren.filter((m) => m.on).map((m) => m.label), ['Điều hành']);
  const nhanVien = dongCot([nhom[1]], 'returns', 'cskh');
  assert.deepEqual(nhanVien.tren.map((m) => [m.label, m.on]), [['Sale', false], ['CSKH', true]]);
  assert.equal(nhanVien.duoi.length, 0);
});

void test('CSS giao diện mới nằm trọn trong lớp tg, nút dùng một chiều cao chung', () => {
  const css = readFileSync('app/tg/tg.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const chon = css.split('}').flatMap((k) => k.split('{').slice(0, -1)).map((s) => s.trim()).filter((s) => s && !s.startsWith('@'));
  for (const s of chon) for (const p of s.split(/,(?![^(]*\))/)) assert.match(p, /(^|[\s.:(])\.?tg|^\d+%$|^(from|to)$/, p.trim());
  assert.match(css, /--tg-nut:\s*3[4-6]px/);
});

void test('mã giao diện mới không gọi thêm API', () => {
  for (const f of readdirSync('app/tg').filter((f) => /\.tsx?$/.test(f))) assert.doesNotMatch(readFileSync(`app/tg/${f}`, 'utf8'), /useApi|apiFetch|\bfetch\(/, f);
});
