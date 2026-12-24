// Đọc mã voucher trong ghi chú đơn (lib/voucher/nhan-ma.ts). Mọi mã ở đây là mã giả.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chuanDau, coTuKhoa, docMa, ghiKieu, maGan, phimDaGo, type KhoMa } from '@/lib/voucher/nhan-ma';

const kho: KhoMa = { ma: new Set(['7K4MPA', '9QX3TD', 'C6HW4N', 'RT7Y3K', '4AR7KM', '3WX9FD', '6TA3NH']), dau: ['XX-YY', 'XX-ZW'].map(chuanDau) };
const dung = (s: string) => docMa(s, kho).filter((x) => x.dung).map((x) => x.ma);
const sai = (s: string) => docMa(s, kho).filter((x) => !x.dung).map((x) => x.ma);

void test('nhận mã gõ đủ, thiếu phần đầu, gõ thường, gõ liền, cách quãng, dính dấu câu', () => {
  for (const s of ['XX-YY-7K4MPA', 'đổi 7K4MPA', 'voucher 7k4mpa nhé', 'XXYY7K4MPA', 'xx yy 7k4mpa', 'XX-YY 7K4 MPA', '7K4-MPA', '(7K4MPA)', 'KH đổi mã:7K4MPA.', 'xx–yy–7k4mpa', 'xx_yy_7k4mpa', '7K4\nMPA', 'XX-YY-\u200B7K4MPA'])
    assert.deepEqual(dung(s), ['7K4MPA'], s);
  assert.deepEqual(sai('XX-YY-7K4MPA'), []);
});

void test('hai mã trong một ghi chú, mã lặp chỉ tính một lần', () => {
  assert.deepEqual(dung('đổi XX-YY-7K4MPA và XX-ZW-9QX3TD, khách đọc lại 7k4mpa'), ['7K4MPA', '9QX3TD']);
});

void test('không bắt mã nằm trong từ dài, số điện thoại, số đơn, chữ thường', () => {
  for (const s of ['A7K4MPA', '7K4MPAX1', '7K4MPA7K4MPA', '0987654321', 'giao trước 9h, gọi trước khi giao', '3 gói men + 1 kg', '', 'XX-YY', 'đơn 734679'])
    assert.deepEqual(docMa(s, kho), [], s);
  assert.deepEqual(docMa(null, kho), []);
  assert.deepEqual(docMa(undefined, kho), []);
  assert.deepEqual(docMa('7K4MPA', { ma: new Set(), dau: [] }), []);
});

void test('bộ gõ tiếng Việt đổi chữ thành dấu vẫn ra đúng mã', () => {
  // Telex: "4AR7KM" gõ ra "4Ả7KM"; VNI: "6TA3NH" gõ ra "6TẢNH"; Telex "3WX9FD" gõ ra "3ƯX9FD".
  assert.deepEqual(dung('đổi 4Ả7KM'), ['4AR7KM']);
  assert.deepEqual(dung('đổi 6tảnh'), ['6TA3NH']);
  assert.deepEqual(dung('đổi 3ưx9fd'), ['3WX9FD']);
  assert.deepEqual(dung('đổi 6TẢNH'.normalize('NFD')), ['6TA3NH']);
  // Hai mã có thật cùng gõ ra một chữ (Telex "7AR4KP", VNI "7A34KP" đều thành "7Ả4KP") thì không đoán hộ.
  const doi: KhoMa = { ma: new Set(['7AR4KP', '7A34KP']), dau: ['XXYY'] };
  assert.deepEqual(docMa('đổi 7Ả4KP', doi), []); assert.deepEqual(docMa('đổi XX-YY-7Ả4KP', doi).map((x) => x.dung), [false]);
  assert.deepEqual(docMa('đổi 7Ả4KP', { ...doi, ma: new Set(['7A34KP']) }), [{ ma: '7A34KP', dung: true }]);
  assert.deepEqual(phimDaGo('7K4MPA'), []);
  assert.deepEqual(phimDaGo('Ả'), []);
});

void test('ghi sai mã: có phần đầu mà không có mã đó, hoặc lệch một ký tự', () => {
  assert.deepEqual(sai('đổi XX-YY-7K4MPC'), ['7K4MPC']);
  assert.deepEqual(sai('đổi 7K4MPC'), ['7K4MPC']);
  assert.deepEqual(sai('đổi K74MPA'), ['K74MPA']);
  assert.deepEqual(sai('đổi XX-YY-99999'), ['99999']);
  // Không có phần đầu và lệch từ hai ký tự: coi là chữ khác, không báo.
  assert.deepEqual(sai('đổi 7K4MCC'), []);
  assert.deepEqual(sai('XX YY gọi lại sau'), []);
  assert.deepEqual(maGan('7K4MPC', kho), ['7K4MPA']);
  assert.deepEqual(maGan('7K4MP', kho), ['7K4MPA']);
  assert.deepEqual(maGan('K74MPA', kho), ['7K4MPA']);
  assert.deepEqual(maGan('9K9K9K', kho), []);
});

void test('ghi chú nói đổi quà hay kèm gói', () => {
  const k = (s: string, ma = '7K4MPA') => ghiKieu(s, ma, kho);
  for (const s of ['ĐỔI XX-YY-7K4MPA', 'đổi 7k4mpa tặng men', 'doi voucher 7K4MPA', 'dùng voucher 7K4MPA', 'khách áp mã 7K4MPA', 'voucher 7K4MPA đổi men', 'đổi 1 bộ quà mã 7K4MPA', 'đổi 1 gói kẽm 7K4MPA', 'đổi 7K4MPA gửi kèm 1 gói men'])
    assert.equal(k(s), 'doi', s);
  for (const s of ['kèm voucher 7K4MPA', 'KEM 7K4MPA', 'đã bỏ voucher 7K4MPA vào gói', 'gửi voucher XX-YY-7K4MPA', 'khách đổi địa chỉ, kèm voucher 7K4MPA', 'đổi số nhà, kèm 7K4MPA']) assert.equal(k(s), 'phat', s);
  for (const s of ['7K4MPA', 'voucher XX-YY-7K4MPA', 'tặng voucher 7K4MPA', 'khách đổi địa chỉ 7K4MPA', 'đổi hàng cho khách, mã 7K4MPA']) assert.equal(k(s), null, s);
  for (const s of ['kèm voucher đổi quà 7K4MPA', 'đổi voucher, gửi kèm men, mã 7K4MPA']) assert.equal(k(s), 'lan', s);
  // Mỗi mã xét phần chữ của riêng nó.
  const hai = 'ĐỔI 9QX3TD, kèm voucher mới 7K4MPA';
  assert.equal(k(hai, '9QX3TD'), 'doi'); assert.equal(k(hai), 'phat');
  assert.equal(k('không có mã'), null);
});

void test('từ khoá quà so không dấu, khớp từ đầu từ', () => {
  assert.ok(coTuKhoa('Tặng MEN bào tử 1kg', ['bào tử']));
  assert.ok(coTuKhoa('tang men bao tu', ['Bào Tử']));
  assert.ok(coTuKhoa('tặng menx500', ['men']));
  assert.ok(!coTuKhoa('xmen 500', ['men']));
  assert.ok(!coTuKhoa('bao thư', ['bào tử']));
  assert.ok(!coTuKhoa('có gì cũng được', []));
  assert.ok(!coTuKhoa(null, ['bào tử']));
});
