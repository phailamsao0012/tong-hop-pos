// Giao diện tối giản theo Bản A (plan 2026-12-29-giao-dien-toi-gian): cờ tắt mặc định, phép xếp số của Tổng quan, cột biểu tượng theo quyền, một chiều cao nút.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TOI_GIAN } from '../app/tg/co';
import { dongCot, type NhomCot } from '../app/tg/muc-cot';
import { duNgay } from '../app/tg/bo-phan';
import { PAGE_BLOCKS } from '../lib/shared/khoi-trang';
import { congDon, mocTruc, mucChot, mucDuBao, mucSo, thapXa, theoNgay, theoTuan, tomTat, tuanCua, type ThangSo } from '../app/tg/so-tong-quan';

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

// Quy tắc bắt đầu bằng .tg-... mà thiếu lớp tg phía trước sẽ lọt sang giao diện cũ, vì nhiều khối dùng chung mã.
void test('CSS giao diện mới nằm trọn trong lớp tg, nút dùng một chiều cao chung', () => {
  const css = readFileSync('app/tg/tg.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const chon = css.split('}').flatMap((k) => k.split('{').slice(0, -1)).map((s) => s.trim()).filter((s) => s && !s.startsWith('@'));
  for (const s of chon) for (const p of s.split(/,(?![^(]*\))/)) assert.match(p.trim(), /^(:where\(\.tg\)|:root\.tg|html\.tg|\.tg)(?![\w-])|^\d+%$|^(from|to)$/, p.trim());
  assert.match(css, /--tg-nut:\s*3[4-6]px/);
});

void test('mã giao diện mới chỉ đọc đường API trang cũ đang đọc, qua useApi dùng chung', () => {
  const cu = readdirSync('app').filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(`app/${f}`, 'utf8')).join('\n');
  for (const f of readdirSync('app/tg').filter((f) => /\.tsx?$/.test(f))) {
    const ma = readFileSync(`app/tg/${f}`, 'utf8');
    assert.doesNotMatch(ma, /apiFetch|\bfetch\(/, f);
    for (const [duong] of ma.matchAll(/\/api\/[\w/-]+/g)) assert.ok(cu.includes(duong), `${f}: ${duong}`);
  }
});

void test('gom tuần theo thứ Hai, cộng lại đúng tổng; ngày trống thành 0 và không vẽ ngày chưa tới', () => {
  const ngay = duNgay('2026-12-01', '2026-12-31', '2026-12-09', [{ day: '2026-12-06', net: 200, orders: 2 }, { day: '2026-12-07', net: 300, orders: 3 }]);
  assert.equal(ngay.length, 9);
  assert.deepEqual(ngay[0], { day: '2026-12-01', v: 0, don: 0 });
  assert.deepEqual(tuanCua(ngay).map((t) => [t.tu, t.den, t.ngay, t.v]), [['2026-12-01', '2026-12-06', 6, 200], ['2026-12-07', '2026-12-09', 3, 300]]);
});

void test('tab gom bảng: mỗi khối trỏ tới tab có thật và là khối tìm được', () => {
  const khoi = new Set(PAGE_BLOCKS.map((b) => b.id)), app = readdirSync('app').filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(`app/${f}`, 'utf8')).join('\n');
  for (const f of ['center-view', 'overview-view', 'team-overview-view', 'marketing-view', 'van-don-view']) {
    const ma = readFileSync(`app/${f}.tsx`, 'utf8');
    const ids = [...(/<TheTab ids=\{\{([^}]*)\}\}/.exec(ma)?.[1] ?? '').matchAll(/'?([\w-]+)'?: '([\w-]+)'/g)];
    assert.ok(ids.length > 0, f);
    for (const [, id, tab] of ids) {
      assert.ok(khoi.has(id) || app.includes(`id="${id}"`), `${f}: ${id}`);
      assert.match(ma, new RegExp(`(id|value): '${tab}'`), `${f}: tab ${tab}`);
    }
  }
});

void test('chữ Tốt, Ổn, Cần xem: số đếm so kỳ trước, tỷ lệ chốt so mốc ở trang Cảnh báo, không có gì để so thì không chấm', () => {
  assert.deepEqual([12, 5, 4.9, 0, -9.9, -10, -40].map(mucSo), ['tot', 'tot', 'on', 'on', 'on', 'xem', 'xem']);
  assert.deepEqual([mucSo(null), mucSo(Infinity), mucChot(null, 40)], [null, null, null]);
  assert.deepEqual([39.9, 40, 49.9, 50].map((v) => mucChot(v, 40)), ['xem', 'on', 'on', 'tot']);
  assert.equal(mucChot(44, 45), 'xem', 'đổi mốc ở trang Cảnh báo thì chữ đổi theo');
  assert.deepEqual([mucDuBao(50, 15, 30, 100), mucDuBao(49, 15, 30, 100), mucDuBao(50, 15, 30, 0), mucDuBao(0, 0, 30, 100)], ['tot', 'xem', null, null]);
  assert.deepEqual([30, 30.1, 38].map((v) => thapXa(v, 40)), [true, false, false]);
});

void test('bấm viên POS: đang Tất cả thì xem riêng POS đó, đang lọc thì thêm bớt, luôn còn một', async () => {
  const { bamVien } = await import('../app/tg/chon-vien');
  assert.deepEqual(bamVien('b', ['a', 'b', 'c'], true), ['b']);
  assert.deepEqual(bamVien('c', ['b'], false), ['b', 'c']);
  assert.deepEqual(bamVien('b', ['b', 'c'], false), ['c']);
  assert.deepEqual(bamVien('b', ['b'], false), ['b']);
  assert.deepEqual(bamVien('b', ['a', 'b', 'c'], false), ['a', 'c'], 'giao diện cũ giữ cách bật tắt');
});
