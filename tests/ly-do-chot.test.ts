import assert from 'node:assert/strict';
import test from 'node:test';
import { NHOM_LY_DO, xepLyDo, type LyDo } from '../lib/reports/ly-do-chot';

const dung = (ds: [string, LyDo][]) => { for (const [note, nhom] of ds) assert.equal(xepLyDo(note).chinh, nhom, `"${note}" ra ${xepLyDo(note).chinh}`); };

void test('mỗi nhóm lý do nhận đúng ghi chú của nó', () => {
  dung([
    ['khách chê đắt', 'gia_cao'], ['knm lần 2', 'khong_lien_he'], ['khách chỉ tham khảo thôi', 'tham_khao'], ['nhà nuôi ít', 'mua_le'],
    ['tưởng giá như trên live', 'lech_ky_vong'], ['để hỏi vợ đã', 'hoi_nguoi_quyet'], ['đã mua chỗ khác', 'da_dung_khac'], ['hẹn chiều mai', 'dang_hen'],
    ['trùng số', 'trung'], ['sai số', 'sai_so'], ['sợ bị lừa', 'khac'], ['abc', 'chua_ro'], ['', 'chua_ro'],
  ]);
  assert.equal(xepLyDo(null).chinh, 'chua_ro');
  assert.equal(Object.keys(NHOM_LY_DO).length, 13);
});

void test('gõ không dấu, thiếu dấu và viết tắt vẫn vào đúng nhóm', () => {
  dung([
    ['khach che dat', 'gia_cao'], ['k co tien', 'gia_cao'], ['ko có tiền', 'gia_cao'], ['KHÔNG ĐỦ TIỀN', 'gia_cao'], ['k nghe máy', 'khong_lien_he'], ['0 nghe', 'khong_lien_he'], ['t bao, thue bao', 'khong_lien_he'],
    ['hoi vk', 'hoi_nguoi_quyet'], ['về hỏi bxa', 'hoi_nguoi_quyet'], ['ngta mua giá khác', 'lech_ky_vong'], ['lấy 1g thôi', 'mua_le'], ['knm2', 'khong_lien_he'], ['kh nuôi', 'sai_so'],
  ]);
});

void test('ghi chú có dấu thì so theo dấu, không lẫn chữ', () => {
  dung([['khách đặt lịch', 'chua_ro'], ['đang mặc áo mưa', 'chua_ro'], ['gà đẻ trứng', 'chua_ro'], ['trúng thưởng', 'chua_ro'], ['bạn của khách', 'chua_ro'], ['350k', 'chua_ro']]);
  assert.equal(xepLyDo('hoà giải rồi').chinh, xepLyDo('hòa giải rồi').chinh);
});

void test('triệu chứng và câu phủ định không bị hiểu thành lý do', () => {
  dung([['gà bị hen khẹc', 'chua_ro'], ['ga ho hen', 'chua_ro'], ['vịt nhiễm trùng', 'chua_ro'], ['heo mắc bệnh', 'chua_ro'], ['khách bảo không đắt', 'chua_ro']]);
});

void test('hai lý do: một nhóm chính, nhóm còn lại ghi ở lý do phụ', () => {
  const r = xepLyDo('khách chê đắt, để hỏi vợ');
  assert.equal(r.chinh, 'gia_cao');
  assert.deepEqual(r.phu, ['hoi_nguoi_quyet']);
  assert.ok(!r.phu.includes(r.chinh));
});

void test('nhiều lần gọi nối nhau: có lý do thật thì lấy lý do thật', () => {
  const r = xepLyDo('knm\nknm lần 2\ngọi lại: khách không có tiền');
  assert.equal(r.chinh, 'gia_cao');
  assert.deepEqual(r.phu, ['khong_lien_he', 'dang_hen']);
  assert.equal(xepLyDo('knm, gọi lại sau').chinh, 'khong_lien_he');
});

void test('hỏi người nhà, lệch giá và số tiền', () => {
  dung([
    ['để về hỏi lại ông xã xem', 'hoi_nguoi_quyet'], ['hỏi chôngf đã', 'hoi_nguoi_quyet'], ['hỏi con gà bị sao', 'chua_ro'], ['300k thì mua', 'lech_ky_vong'], ['sao bảo có 199k', 'lech_ky_vong'],
    ['tg 1tr2 một bộ', 'lech_ky_vong'], ['báo giá xong dập máy', 'gia_cao'], ['đã báo giá', 'chua_ro'], ['chỉ lấy 1 gói, không đủ tiền', 'gia_cao'], ['đàn 2 con', 'chua_ro'], ['mua cho 2 con thôi', 'mua_le'],
  ]);
});

void test('mục yếu nhường nhóm khác, dòng xác nhận chỉ dùng khi không còn gì', () => {
  assert.equal(xepLyDo('tv rồi, để hỏi vợ').chinh, 'hoi_nguoi_quyet');
  assert.equal(xepLyDo('đã tư vấn rồi').chinh, 'trung');
  assert.equal(xepLyDo('chê đắt\nxn knm').chinh, 'gia_cao');
  assert.deepEqual(xepLyDo('chê đắt\nxn knm').phu, []);
  assert.equal(xepLyDo('xn knm').chinh, 'khong_lien_he');
});

void test('không có nhu cầu là nhóm riêng, tách khỏi sai số và mất liên lạc', () => {
  dung([
    ['kcnc', 'khong_nhu_cau'], ['khách k có nhu cầu', 'khong_nhu_cau'], ['không nuôi nữa', 'khong_nhu_cau'], ['bán thịt rồi', 'khong_nhu_cau'], ['không nghe giới thiệu', 'khong_nhu_cau'],
    ['nuôi bán thịt', 'chua_ro'], ['không nuôi', 'sai_so'], ['nhầm số', 'sai_so'], ['tụ huyết trùng', 'chua_ro'],
  ]);
});

void test('lỗi gõ, viết tắt và chữ k đứng rời', () => {
  dung([
    ['lần 2 k nghe', 'khong_lien_he'], ['gọi 3 k có tín hiệu', 'khong_lien_he'], ['50 k', 'chua_ro'], ['đắttt', 'gia_cao'], ['khogn có tiền', 'gia_cao'], ['đag dùng loại khác', 'da_dung_khac'],
    ['để hỏi hxom', 'hoi_nguoi_quyet'], ['rủ thêm người, hẹn mai', 'hoi_nguoi_quyet'], ['gà ăn ru rú', 'chua_ro'],
  ]);
});

void test('chê giá rồi mới tính chỗ khác thì giá là lý do chính', () => {
  const r = xepLyDo('chê đắt, ra thú y mua');
  assert.equal(r.chinh, 'gia_cao');
  assert.deepEqual(r.phu, ['da_dung_khac']);
  dung([['tận 1tr2', 'gia_cao'], ['nghe giá ối trời', 'gia_cao'], ['để mượn tiền đã', 'gia_cao'], ['hỏi giá thôi', 'tham_khao']]);
});

void test('lượt hai: mỗi luật nhận câu của nó, nhóm cũ thành lý do phụ', () => {
  const luat = (n: number, note: string, ra: LyDo, phu?: LyDo) => {
    const r = xepLyDo(note);
    assert.equal(r.chinh, ra, `"${note}" ra ${r.chinh}`);
    assert.ok(r.khop[ra]?.includes(`lượt hai, luật ${n}`), `"${note}" không qua luật ${n}: ${JSON.stringify(r.khop)}`);
    if (phu) assert.ok(r.phu.includes(phu), `"${note}" thiếu lý do phụ ${phu}`);
    assert.ok(!r.phu.includes(ra) && !r.phu.includes('chua_ro'));
  };
  luat(1, 'khách khảo giá', 'tham_khao');
  luat(2, 'tk, 250k/gói thì mới mua', 'lech_ky_vong', 'tham_khao');
  luat(3, 'đợi cuối tháng mới có tiền', 'gia_cao');
  luat(4, 'nuôi có 20 con', 'mua_le');
  luat(5, 'khách k mua đâu', 'khac');
  luat(6, 'đang kẹt tiền', 'gia_cao');
  luat(7, 'thấy gà bình thường', 'da_dung_khac');
  luat(8, 'nghe giá thôi', 'tham_khao', 'gia_cao');
  luat(9, 'máy không có tin hiếu', 'khong_lien_he');
  luat(10, 'gls hỏi thằng em', 'hoi_nguoi_quyet', 'dang_hen');
  luat(11, 'không có nhu cầu, 450k thì thôi', 'gia_cao', 'khong_nhu_cau');
  luat(12, 'khách nhận fb', 'dang_hen');
});
