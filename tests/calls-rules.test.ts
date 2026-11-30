import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hetCaPhut, khoaKhach, khongNgheMayLan, luatNgay, mucTrong, quangTrongDaiNhat, tiLeNgheMay, type GhiChu } from '../lib/reports/calls-rules';

// Dữ liệu ảo: khách A/B/C, nội dung bịa. Giờ viết theo giờ VN, đổi sang UTC như customer_notes.created_at (không có Z).
const at = (hhmmss: string, day = '2026-11-20') => {
  const [h, m, s = '0'] = hhmmss.split(':');
  return new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), Number(h) - 7, Number(m), Number(s))).toISOString().slice(0, 19);
};
let seq = 0;
const note = (hhmmss: string, khach: string | null, text = 'Tư vấn liều dùng', day?: string): GhiChu => ({ id: `n${++seq}`, at: at(hhmmss, day), khach, text });

void test('knm: chỉ knm / knm x N, có thể kèm ngày ở đầu; knm kèm nội dung khác là gọi được', () => {
  for (const s of ['knm', 'KNM', ' knm ', 'knm.', 'knm!!', 'Knm x 1', 'knmx1']) assert.equal(khongNgheMayLan(s), 1, s);
  assert.equal(khongNgheMayLan('knmx2'), 2);
  assert.equal(khongNgheMayLan('knm x 3'), 3);
  assert.equal(khongNgheMayLan('27/11 knmx2'), 2);
  assert.equal(khongNgheMayLan('31.10 knm'), 1);
  assert.equal(khongNgheMayLan('6-31/10 knm'), 1);
  assert.equal(khongNgheMayLan('1-31/10 knm x2'), 2);
  assert.equal(khongNgheMayLan('27/11/2026 knm'), 1);
  assert.equal(khongNgheMayLan('knmx22'), 5, 'chặn tối đa 5');
  for (const s of ['gọi knm', 'knm hẹn chiều gọi lại', '31/10 knm, nhắn Zalo', 'khách knm', 'knm2', '', 'Không nghe máy']) assert.equal(khongNgheMayLan(s), null, s);
});

void test('gộp: cùng khách dưới 30 phút = 1 cuộc; đúng 30 phút = 2; 29 phút 59 giây = 1', () => {
  const one = luatNgay([note('09:00:00', 'p:A'), note('09:29:59', 'p:A')]);
  assert.equal(one.tong.cuoc, 1);
  assert.equal(one.tong.ghiChu, 2);
  assert.equal(one.dong[1].gopVao, one.dong[0].id);
  assert.equal(one.dong[0].gopVao, null);
  assert.equal(luatNgay([note('09:00:00', 'p:A'), note('09:30:00', 'p:A')]).tong.cuoc, 2);
});

void test('gộp: khách khác chen giữa = cuộc mới; sáng gọi chiều gọi lại = 2', () => {
  assert.equal(luatNgay([note('09:00', 'p:A'), note('09:05', 'p:B'), note('09:10', 'p:A')]).tong.cuoc, 3);
  assert.equal(luatNgay([note('09:00', 'p:A', 'Hỏi thăm ao'), note('15:00', 'p:A', 'Gọi lại theo hẹn')]).tong.cuoc, 2);
});

void test('gộp: qua nửa đêm giờ VN là 2 cuộc dù cách vài phút', () => {
  const r = luatNgay([note('23:55', 'p:A', 'a', '2026-11-20'), note('00:05', 'p:A', 'b', '2026-11-21')]);
  assert.equal(r.tong.cuoc, 2);
});

void test('không nghe máy: knmx2 = 1 cuộc không nghe máy; knm rồi có nội dung trong cùng cuộc = gọi được', () => {
  const k = luatNgay([note('10:00', 'p:A', 'knmx2')]);
  assert.deepEqual([k.tong.cuoc, k.tong.khongNgheMay, k.tong.goiDuoc], [1, 1, 0]);
  assert.equal(k.dong[0].khongNgheMayLan, 2);
  const mixed = luatNgay([note('10:00', 'p:A', 'knm'), note('10:10', 'p:A', 'Khách gọi lại, tư vấn combo')]);
  assert.deepEqual([mixed.tong.cuoc, mixed.tong.khongNgheMay, mixed.tong.goiDuoc], [1, 0, 1]);
  const twoKnm = luatNgay([note('10:00', 'p:A', 'knm'), note('10:05', 'p:A', 'knm x2')]);
  assert.deepEqual([twoKnm.tong.cuoc, twoKnm.tong.khongNgheMay], [1, 1]);
  assert.equal(tiLeNgheMay(mixed.tong.goiDuoc, mixed.tong.cuoc), 1);
  assert.equal(tiLeNgheMay(0, 0), null);
});

void test('ghi chú không rõ người viết: mỗi ghi chú một cuộc, không gắn nhãn trùng / sát nhau', () => {
  const r = luatNgay([note('09:00:00', 'p:A', 'x'), note('09:00:10', 'p:A', 'x'), note('09:00:20', 'p:B', 'x')], { coNguoiViet: false });
  assert.equal(r.tong.cuoc, 3);
  assert.equal(r.tong.canSoi, 0);
});

void test('nhãn cần soi: trùng nội dung từ lần hai, sát nhau dưới 1 phút (khách khác), ngoài giờ; knm không bị nhãn trùng', () => {
  const r = luatNgay([
    note('06:30', 'p:A', 'Hỏi thăm'),
    note('09:00:00', 'p:B', 'Đã tư vấn'),
    note('09:00:40', 'p:C', 'đã  tư vấn '),
    note('10:00', 'p:A', 'knm'),
    note('11:00', 'p:B', 'knm'),
    note('18:00', 'p:C', 'Hẹn mai'),
  ]);
  const byText = r.dong.map((d) => d.nhan);
  assert.deepEqual(byText[0], ['ngoai-gio']);
  assert.deepEqual(byText[1], ['sat-nhau']);
  assert.deepEqual(byText[2].sort(), ['sat-nhau', 'trung']);
  assert.deepEqual(byText[3], []);
  assert.deepEqual(byText[4], []);
  assert.deepEqual(byText[5], ['ngoai-gio']);
  assert.equal(r.tong.canSoi, 4);
  // Cùng khách sát nhau là cùng cuộc, không phải "sát nhau".
  assert.deepEqual(luatNgay([note('09:00:00', 'p:A', 'a'), note('09:00:20', 'p:A', 'b')]).dong[1].nhan, []);
});

void test('dải giờ và giờ có ghi: đếm cuộc bắt đầu trong giờ, 12h không tính vào x/9', () => {
  const r = luatNgay([note('07:10', 'p:A'), note('08:10', 'p:B', 'a'), note('08:15', 'p:B', 'b'), note('12:20', 'p:C', 'c'), note('17:40', 'p:A', 'd'), note('18:10', 'p:B', 'e')]);
  assert.deepEqual(r.tong.theoGio, [1, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  assert.equal(r.tong.gioCoGhi, 2);
});

void test('quãng trống: tính từ đầu ca, giữa hai ghi chú, tới hết ca; trừ nghỉ trưa; ngày không có ghi chú để trống', () => {
  // Ghi chú lúc 11h00 rồi 14h00: 60 phút buổi sáng + 30 phút buổi chiều = 90 phút.
  assert.equal(quangTrongDaiNhat([8 * 60, 9 * 60, 10 * 60, 11 * 60, 14 * 60, 15 * 60, 16 * 60, 17 * 60, 17 * 60 + 30], 17 * 60 + 30), 90);
  // Chỉ ghi buổi sáng tới 10h: từ 10h tới 17h30 trừ nghỉ trưa = 120 + 240 = 360.
  assert.equal(quangTrongDaiNhat([8 * 60, 10 * 60], 17 * 60 + 30), 360);
  assert.equal(quangTrongDaiNhat([], 17 * 60 + 30), null);
  assert.equal(luatNgay([]).tong.quangTrongPhut, null);
  assert.equal(mucTrong(59), null);
  assert.equal(mucTrong(60), 'vang');
  assert.equal(mucTrong(120), 'do');
  assert.equal(mucTrong(null), null);
});

void test('xem hôm nay: hết ca = bây giờ trừ 3 giờ; chưa tới giờ làm thì không tính quãng trống', () => {
  const vn = (day: string, h: number, m = 0) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), h - 7, m);
  const day = '2026-11-20';
  assert.equal(hetCaPhut(day, vn(day, 10)), 7 * 60);
  assert.equal(hetCaPhut(day, vn(day, 16)), 13 * 60);
  assert.equal(hetCaPhut(day, vn(day, 22)), 17 * 60 + 30);
  assert.equal(hetCaPhut('2026-11-19', vn(day, 10)), 17 * 60 + 30);
  assert.equal(hetCaPhut('2026-11-21', vn(day, 10)), null);
  // Lúc 10h: hết ca 7h, chưa tới ca → null, không tô.
  assert.equal(luatNgay([note('08:30', 'p:A')], { hetCa: hetCaPhut(day, vn(day, 10)) }).tong.quangTrongPhut, null);
  // Lúc 13h: hết ca 10h, ghi chú 8h30 → quãng 90 phút (8h30–10h), không tính phần sau 10h.
  assert.equal(luatNgay([note('08:30', 'p:A')], { hetCa: hetCaPhut(day, vn(day, 13)) }).tong.quangTrongPhut, 90);
});

void test('khoá khách: customer_id trước, thiếu thì SĐT chỉ giữ chữ số', () => {
  assert.equal(khoaKhach('p', 'c1', '0900000000'), 'p:c1');
  assert.equal(khoaKhach('p', null, '090 000-0000'), 'p:tel:0900000000');
  assert.equal(khoaKhach('p', null, null), null);
});
