// Đọc mã voucher trong ghi chú đơn (lib/voucher/nhan-ma.ts). Mọi mã ở đây là mã giả.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boPhanDau, cheMa, chuanDau, coTuKhoa, docMa, ghiKieu, maGan, phimDaGo, quanhMa, type KhoMa } from '@/lib/voucher/nhan-ma';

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

void test('mã dính liền chữ khác vẫn nhận, khi 6 ký tự đầu hoặc cuối của từ là mã có thật', () => {
  for (const s of ['ĐỔI7K4MPA', 'đổi7k4mpa', 'A7K4MPA', '7K4MPAX1', '7K4MPA1bộ', '7K4MPA7K4MPA', 'voucher7K4MPA', 'XXYY7K4MPAX2', 'đổi XX-YY-7K4MPAtặng men']) assert.deepEqual(docMa(s, kho), [{ ma: '7K4MPA', dung: true }], s);
  assert.deepEqual(dung('đổi7K4MPA9QX3TD'), ['7K4MPA', '9QX3TD']);
});

void test('không bắt mã nằm giữa từ dài, số điện thoại, số đơn, chữ thường', () => {
  for (const s of ['AB7K4MPACD', '0987654321', 'giao trước 9h, gọi trước khi giao', '3 gói men + 1 kg', '', 'XX-YY', 'đơn 734679'])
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
  // Bộ gõ dời dấu thanh sang nguyên âm khác: gõ "4YJE7K" ra "4YẸ7K", gõ "R9J3UX" ra "R9J3Ũ".
  for (const [go, m] of [['4YẸ7K', '4YJE7K'], ['r9j3ũ', 'R9J3UX'], ['xx-yy-r9j3ũ', 'R9J3UX']]) assert.deepEqual(docMa(`đổi ${go}`, { ma: new Set([m]), dau: ['XXYY'] }), [{ ma: m, dung: true }], go);
  for (const s of ['giao trước tối nay nhé chị ơi', 'khách hẹn thứ sáu, để ở cổng', 'cộng thêm 2 gói men tiêu hoá']) assert.deepEqual(docMa(s, kho), [], s);
});

void test('ghi sai mã: có phần đầu mà không có mã đó, hoặc lệch một ký tự', () => {
  assert.deepEqual(sai('đổi XX-YY-7K4MPC'), ['7K4MPC']);
  assert.deepEqual(sai('đổi 7K4MPC'), ['7K4MPC']);
  assert.deepEqual(sai('đổi K74MPA'), ['K74MPA']);
  assert.deepEqual(sai('đổi 7K4MP'), ['7K4MP'], 'thiếu một ký tự'); assert.deepEqual(sai('đổi 7K4MMPA'), ['7K4MMPA'], 'thừa một ký tự');
  assert.deepEqual(sai('đổi XX-YY 7K4 MPC'), ['7K4MPC'], 'gõ cách quãng mà sai một ký tự');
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
  for (const s of ['ĐỔI XX-YY-7K4MPA', 'đổi 7k4mpa tặng men', 'doi voucher 7K4MPA', 'dùng voucher 7K4MPA', 'khách áp mã 7K4MPA', 'voucher 7K4MPA đổi men', 'đổi 1 bộ quà mã 7K4MPA', 'đổi 1 gói kẽm 7K4MPA', 'đổi 7K4MPA gửi kèm 1 gói men', 'đổi voucher, gửi kèm men, mã 7K4MPA', 'ĐỔI7K4MPA', '7K4MPA khách đổi nhé'])
    assert.equal(k(s), 'doi', s);
  for (const s of ['kèm voucher 7K4MPA', 'KEM 7K4MPA', 'khách đổi địa chỉ, kèm voucher 7K4MPA', 'đổi số nhà, kèm 7K4MPA', 'kèm voucher đổi quà 7K4MPA', 'phát thêm 1 tờ 7K4MPA']) assert.equal(k(s), 'phat', s);
  // "Chưa đổi", "không dùng" là đơn không đổi quà.
  for (const s of ['khách chưa đổi 7K4MPA', 'không dùng voucher 7K4MPA', '7K4MPA khách chưa đổi', 'ko đổi 7K4MPA']) assert.equal(k(s), 'khong', s);
  // "Gửi", "bỏ", "tặng" dùng cho cả hai việc; "doi 3 thon 5" là địa chỉ; "kèm 1 gói men" không nói về tờ voucher.
  for (const s of ['7K4MPA', 'voucher XX-YY-7K4MPA', 'tặng voucher 7K4MPA', 'khách đổi địa chỉ 7K4MPA', 'đổi hàng cho khách, mã 7K4MPA', 'đã bỏ voucher 7K4MPA vào gói', 'gửi voucher XX-YY-7K4MPA', 'khách gửi mã 7K4MPA', 'doi 3 thon 5, 7K4MPA', 'tặng kèm 1 gói men theo voucher 7K4MPA']) assert.equal(k(s), null, s);
  assert.equal(k('khách đổi quà, kèm voucher 7K4MPA'), 'lan');
  // Quà đi cùng mã trong một câu: đọc được cả hai nghĩa thì phải hỏi. "Tặng kèm voucher", hay quà ở câu khác, vẫn là lúc phát.
  for (const s of ['Tặng 1 gói men kèm theo mã 7K4MPA', 'tặng 2kg men kèm voucher 7K4MPA', 'tang 1 chai kem ma 7K4MPA', 'tặng khách hộp men kèm mã 7K4MPA']) assert.equal(k(s), 'lan', s);
  for (const s of ['tặng kèm voucher 7K4MPA', 'tặng khách kèm voucher 7K4MPA', 'Tặng 1 gói men. Kèm voucher 7K4MPA', 'tặng 1 gói men\nKÈM 7K4MPA', 'giao 2 gói kèm voucher 7K4MPA']) assert.equal(k(s), 'phat', s);
  // Mỗi mã xét phần chữ của riêng nó.
  const hai = 'ĐỔI 9QX3TD, kèm voucher mới 7K4MPA';
  assert.equal(k(hai, '9QX3TD'), 'doi'); assert.equal(k(hai), 'phat');
  // Các mã viết liền nhau dùng chung chữ đứng trước; chữ của mã sau không tính cho mã trước.
  for (const s of ['ĐỔI 7K4MPA và 9QX3TD, tặng quà', 'đổi 2 voucher 7K4MPA, 9QX3TD', 'đổi XX-YY-7K4MPA + XX-ZW-9QX3TD']) for (const m of ['7K4MPA', '9QX3TD']) assert.equal(k(s, m), 'doi', `${s} (${m})`);
  assert.deepEqual([k('KÈM 9QX3TD, ĐỔI 7K4MPA', '9QX3TD'), k('KÈM 9QX3TD, ĐỔI 7K4MPA')], ['phat', 'doi']);
  assert.equal(k('đổi 7K4MPA. Khách đọc lại 7K4MPA'), 'doi');
  assert.equal(k('không có mã'), null);
  // "ĐỔI A, B để lần sau": chữ đứng sau là của mã cuối, mã đó chưa đổi. Sang câu mới thì xét như câu riêng.
  for (const [s, a, b] of [['ĐỔI 9QX3TD, 7K4MPA để lần sau', 'doi', 'khong'], ['ĐỔI 9QX3TD và 7K4MPA chưa dùng', 'doi', 'khong'], ['đổi 9QX3TD. 7K4MPA lần sau đổi', 'doi', 'khong'], ['ĐỔI 9QX3TD, 7K4MPA. Để lần sau giao sớm', 'doi', 'doi'], ['ĐỔI 9QX3TD, 7K4MPA giao sáng', 'doi', 'doi']] as const) assert.deepEqual([k(s, '9QX3TD'), k(s)], [a, b], s);
});

void test('một từ dính liền dài bất thường không làm hỏng việc đọc ghi chú', () => {
  const dai = `${'7K4MPA'.repeat(5000)} ĐỔI 9QX3TD`; assert.equal(ghiKieu(dai, '9QX3TD', kho), 'doi'); assert.ok(docMa(dai, kho).some((x) => x.ma === '9QX3TD'));
  assert.equal(ghiKieu(`${'XXYY'.repeat(3000)}7K4MPA`, '7K4MPA', kho), null);
  // Quá 300 ký tự dính liền thì để nguyên cả từ, không gỡ mã ra; vừa đủ 300 thì vẫn gỡ.
  assert.deepEqual([294, 295].map((n) => docMa(`${'X'.repeat(n)}7K4MPA`, kho).map((x) => x.ma)), [['7K4MPA'], []]);
});

void test('chữ "không", "chưa" của câu khác không biến đơn đổi quà thành đơn chưa đổi', () => {
  const k = (s: string, ma = '7K4MPA') => ghiKieu(s, ma, kho);
  for (const s of ['Cho xem hàng, không thử. ĐỔI 7K4MPA', 'KO THU\nĐỔI XX-YY-7K4MPA, tặng Quà A', 'không thử hàng ĐỔI 7K4MPA', 'ship 30 k. ĐỔI 7K4MPA', 'ship 30 k ĐỔI 7K4MPA', 'khách chưa ck\nĐỔI 7K4MPA', 'khách chưa ck ĐỔI 7K4MPA', 'khách không nghe máy, đổi 7K4MPA', 'giao hôm sau, ĐỔI 7K4MPA', 'nhà đối diện chợ, ĐỔI 7K4MPA', 'ĐỔI 7K4MPA, lần sau hết', 'ĐỔI 7K4MPA để dành cho mẹ'])
    assert.equal(k(s), 'doi', s);
  for (const s of ['nhà đối diện chợ, KÈM 7K4MPA', '1 đôi ủng, KÈM 7K4MPA', 'đối với khách quen KÈM 7K4MPA', 'KÈM 7K4MPA để lần sau đổi', 'kèm voucher 7K4MPA cho khách đơn sau đổi quà', 'đơn sau kèm voucher 7K4MPA']) assert.equal(k(s), 'phat', s);
  for (const s of ['nhà đối diện chợ 7K4MPA', '1 đôi ủng 7K4MPA', 'khách có voucher 7K4MPA']) assert.equal(k(s), null, s);
  // Khách chưa đổi: không tự coi là lần đổi quà, cũng không im lặng bỏ qua.
  for (const s of ['không muốn đổi 7K4MPA', 'chưa được đổi 7K4MPA', 'lần sau đổi voucher 7K4MPA', 'để lần sau mới đổi 7K4MPA', 'khách có mã 7K4MPA chưa dùng', '7K4MPA chưa sử dụng', 'voucher 7K4MPA để dành', 'khách để dành voucher 7K4MPA', '7K4MPA khách giữ lại', '7K4MPA để lần sau đổi']) assert.equal(k(s), 'khong', s);
  assert.equal(k('khách có voucher 7K4MPA chưa đổi\nĐỔI 7K4MPA, tặng Quà A'), 'lan', 'viết nối thêm câu đổi quà thì phải hỏi');
  // "KÈM A", rồi "B đổi quà": sang câu mới là việc của mã B, liền câu thì hỏi.
  for (const [s, a, b] of [['KÈM 9QX3TD\n7K4MPA đổi quà', 'phat', 'doi'], ['KÈM 9QX3TD. 7K4MPA đổi quà', 'phat', 'doi'], ['KÈM 9QX3TD, 7K4MPA đổi quà', 'phat', 'lan'], ['KÈM 9QX3TD, 7K4MPA', 'phat', 'phat']] as const) assert.deepEqual([k(s, '9QX3TD'), k(s)], [a, b], s);
});

void test('bộ gõ nuốt mất một phím dấu: chỉ nhận khi ra đúng một mã', () => {
  // Hai phím dấu cho cùng một nguyên âm thì phím sau thay phím trước: "AFJ4UH" gõ ra "Ạ4UH", "E34VNY" gõ ra "ẼVNY".
  const nuot = (...ma: string[]): KhoMa => ({ ma: new Set(ma), dau: ['XXYY'] });
  for (const [go, m] of [['ạ4uh', 'AFJ4UH'], ['ẽvny', 'E34VNY']]) { assert.deepEqual(docMa(`đổi ${go}`, nuot(m)), [{ ma: m, dung: true }], go); assert.deepEqual(docMa(`đổi xx-yy-${go}`, nuot(m)), [{ ma: m, dung: true }], go); }
  assert.deepEqual(docMa('đổi ạ4uh', nuot('AFJ4UH', 'ASJ4UH')), [], 'hai mã cùng ra một chữ thì không đoán hộ'); assert.deepEqual(docMa('đổi xx-yy-ạ4uh', nuot('AFJ4UH', 'ASJ4UH')).map((x) => x.dung), [false]);
  assert.deepEqual(docMa('đổi quà cho mẹ, để ở cổng', nuot('AFJ4UH', 'E34VNY')), []);
});

void test('đoạn ghi chú quanh mã: một dòng, cắt gọn hai bên', () => {
  assert.equal(quanhMa('đổi 7k4mpa', '7K4MPA', kho), 'đổi 7k4mpa');
  assert.equal(quanhMa(`${'a'.repeat(100)} khách hẹn \n\n ĐỔI XX-YY-7K4MPA, tặng quà ${'b'.repeat(100)}`, '7K4MPA', kho, 20), '…aa khách hẹn / ĐỔI XX-YY-7K4MPA, tặng quà bbbbbbbbb…');
  assert.equal(quanhMa('ĐỔI 7K4MPA abc😀 xyz', '7K4MPA', kho, 5), 'ĐỔI 7K4MPA abc…', 'không để lại nửa biểu tượng ở chỗ cắt');
  assert.equal(quanhMa(`ĐỔI 9QX3TD ${'c'.repeat(90)} KÈM 7K4MPA`, '7K4MPA', kho, 5), '…KÈM 7K4MPA', 'đúng mã đang hỏi');
  assert.equal(quanhMa('không có mã nào', '7K4MPA', kho, 5), 'không…');
});

void test('che mã trong ghi chú trước khi đưa ra báo cáo; bỏ phần đầu của bộ', () => {
  for (const [vao, ra] of [['ĐỔI XX-YY-7K4MPA, tặng quà', 'ĐỔI •••MPA, tặng quà'], ['đổi7k4mpa nhé', 'đổi•••MPA nhé'], ['đổi 7K4 MPA và XX-ZW-9QX3TD', 'đổi •••MPA và •••3TD'], ['đổi 4Ả7KM', 'đổi •••7KM'], ['đổi XX-YY-7K4MPC', 'đổi •••MPC'], ['7K4MPA', '•••MPA'], ['đổi 7K4MPA 9QX3TD ok', 'đổi •••MPA •••3TD ok']])
    assert.equal(cheMa(vao, kho), ra, vao);
  for (const s of ['giao trước 9h', '', 'XX-YY', 'đơn 734679, 0987654321']) assert.equal(cheMa(s, kho), s, s);
  assert.equal(cheMa('đổi 7K4MPA', null), 'đổi 7K4MPA'); assert.equal(cheMa('đổi 7K4MPA', { ma: new Set(), dau: [] }), 'đổi 7K4MPA');
  assert.deepEqual(['xx-yy-7k4', 'XXYY', '7K4 MPA', 'xx-zw 9qx3td', ''].map((s) => boPhanDau(s, kho)), ['7K4', '', '7K4MPA', '9QX3TD', '']);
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
