// Sinh sheet-gia.json: nội dung sheet GIẢ cho bộ kiểm thử web đào tạo. Không có sản phẩm, giá hay khách thật.
// Chạy: node tao-sheet-gia.mjs  (ghi đè sheet-gia.json cạnh file này)
import { writeFileSync } from 'node:fs';
const H = (arr) => arr;
const sp = [['STT', 'TÊN SẢN PHẨM', 'QUY CÁCH', 'HÌNH ẢNH', 'THÔNG TIN SẢN PHẨM', 'LINK TÀI NGUYÊN', 'GHI CHÚ']];
const ten = ['THỬ ALPHA', 'THỬ BETA', 'THỬ GAMMA', 'THỬ DELTA'];
ten.forEach((t, i) => sp.push([String(i + 1), t, `Hộp ${i + 1}00g`, '', `${t}\nCông dụng: dùng để kiểm thử số ${i + 1}.\nLiều: ${i + 1}g/10kg thể trọng.\nNgưng thuốc: ${(i + 1) * 7} ngày.`, i % 2 ? '' : 'https://example.com/tai-nguyen-' + (i + 1), '']));
const saleMycos = [['KỊCH BẢN THỬ SALE'], ['1. MỞ ĐẦU\nChào anh/chị, em gọi từ bên kiểm thử.'], ['2. KHAI THÁC\nHỏi triệu chứng thử.'], ['3. NỖI ĐAU\nNêu hậu quả thử.'], ['4. GIỚI THIỆU\nGiới thiệu THỬ ALPHA.'], ['5. CHỐT\nChốt đơn thử.']];
const kichBan = [['', 'NỘI DUNG', 'THOẠI'], ['HƯỚNG DẪN SAU MUA', 'Chào khách', 'Dạ em chào anh/chị (thử).'], ['', 'Hướng dẫn dùng', 'Dùng THỬ BETA theo liều trên nhãn.'], ['THEO DÕI 3-5 NGÀY', 'Hỏi hiệu quả', 'Vật nuôi đã ăn khoẻ chưa ạ (thử)?'], ['CHĂM SÓC ĐỊNH KỲ', 'Nhắc dùng tiếp', 'Câu thoại thử CSKH.']];
const cskhMycos = [['KỊCH BẢN THỬ CSKH MYCOS'], ['1. HỎI THĂM\nCâu thử.'], ['2. NHẮC LIỀU\nCâu thử.']];
const giaLon = [['COMBO', 'GIÁ', 'QUÀ'], ['Combo thử Lợn 1', 'Giá thử A', 'Quà thử 1'], ['Combo thử Lợn 2', 'Giá thử B', 'Quà thử 2']];
const giaGa = [['COMBO', 'GIÁ', 'QUÀ'], ['Combo thử Gà 1', 'Giá thử C', 'Quà thử 3']];
const ctSale = [['COMBO', 'GIÁ', 'QUÀ'], ['Combo thử khách mới', 'Giá thử D', 'Quà thử 4']];
const benh = [['F', 'TÌNH TRẠNG BỆNH', 'ĐIỀU TRỊ'], ['1', 'BỆNH THỬ KHÔNG ĐƯỢC HIỆN', 'NỘI DUNG CẤM HIỆN 7Q2X']];
const phacDo = [['PHÁC ĐỒ THỬ'], ['PHÁC ĐỒ CẤM HIỆN 8W3Z']];
const vaccine = [['LỊCH THỬ'], ['1-2 NGÀY TUỔI', 'Việc thử 1']];
const lichGa = [['NGÀY', 'PHÒNG BỆNH', 'THUỐC'], ['1', 'Phòng thử', 'THỬ GAMMA']];
const pancake = [['BÀI', 'BỘ PHẬN', 'TÊN BÀI', 'BƯỚC', 'LÀM GÌ', 'ẢNH', 'VIDEO', 'LƯU Ý']];
[['PK-01', 'Chung', 'Đăng nhập (thử)'], ['PK-06', 'Chung', 'Tạo đơn (thử)'], ['PK-S1', 'Sale', 'Nhận khách mới (thử)'], ['PK-C1', 'CSKH', 'Tìm khách cần chăm sóc (thử)']].forEach(([m, bp, t]) => {
  for (let b = 1; b <= 3; b++) pancake.push([m, bp, t, String(b), `Bước ${b} của ${m} (thử)`, b === 1 ? 'https://example.com/anh-' + m + '.png' : '', b === 1 ? 'https://example.com/video-' + m : '', b === 3 ? 'Lưu ý thử' : '']);
});
// Ngân hàng câu hỏi
const test = [['MÃ', 'BỘ PHẬN', 'CHỦ ĐỀ', 'CÂU HỎI', 'A', 'B', 'C', 'D', 'ĐÁP ÁN', 'GIẢI THÍCH', 'BẬT']];
const L = 'ABCD';
let n = 0;
const add = (bp, cd, so, prefix) => {
  for (let i = 1; i <= so; i++) {
    n++;
    const dung = L[n % 4];
    const ma = `${prefix}-${String(i).padStart(3, '0')}`;
    const q = `[${bp}/${cd}] Câu thử số ${n}?`;
    const opt = L.split('').map((x) => `Đáp án ${x} của câu ${n}`);
    test.push([ma, bp, cd, q, ...opt, dung, `GIAI-THICH-${ma}-${n}`, 'x']);
  }
};
add('Chung', 'Sản phẩm', 14, 'SP');
add('Chung', 'Kịch bản', 2, 'KBC');
add('Sale', 'Kịch bản', 6, 'KBS');
add('CSKH', 'Kịch bản', 6, 'KBK');
add('Sale', 'Chương trình', 5, 'CTS');
add('CSKH', 'Chương trình', 5, 'CTK');
add('Chung', 'Pancake', 6, 'PKC');
add('Sale', 'Pancake', 4, 'PKS');
add('CSKH', 'Pancake', 4, 'PKK');
// 2 câu tắt (BẬT trống) — không được ra đề
test.push(['OFF-001', 'Chung', 'Sản phẩm', 'CÂU TẮT KHÔNG ĐƯỢC RA ĐỀ 1', 'a', 'b', '', '', 'A', 'x', '']);
test.push(['OFF-002', 'Sale', 'Pancake', 'CÂU TẮT KHÔNG ĐƯỢC RA ĐỀ 2', 'a', 'b', '', '', 'B', 'x', '']);
// 3 câu lỗi — phải bị bỏ qua và hiện ở "Câu hỏi lỗi"
test.push(['LOI-001', 'Chung', 'Sản phẩm', 'CÂU LỖI THIẾU ĐÁP ÁN', 'a', 'b', 'c', 'd', '', 'x', 'x']);
test.push(['LOI-002', 'Chung', 'Sản phẩm', 'CÂU LỖI ĐÁP ÁN TRỎ Ô TRỐNG', 'a', 'b', '', '', 'D', 'x', 'x']);
test.push(['SP-001', 'Chung', 'Sản phẩm', 'CÂU LỖI TRÙNG MÃ', 'a', 'b', 'c', 'd', 'A', 'x', 'x']);
// Việc sửa lần 2 (V1): tab giả Vô gạo, tên có dấu cách cuối, mã ẩn 9V4G.
const voGao = [['KỊCH BẢN THỬ VÔ GẠO'], ['1. MỞ ĐẦU\nChào anh/chị trồng lúa, mã thử 9V4G.'], ['2. KHAI THÁC\nHỏi giai đoạn lúa thử.'], ['3. CHỐT\nChốt đơn lúa thử.']];
const tabs = [
  ['SẢN PHẨM ', 1727344161, sp], ['SALE MYCOS', 1514127411, saleMycos], ['KỊCH BẢN', 1248775350, kichBan], ['CSKH MYCOS', 1017384748, cskhMycos],
  ['GIÁ CSKH LỢN', 1706471123, giaLon], ['GIÁ CSKH GÀ', 1362491486, giaGa], [' BỆNH THƯỜNG GẶP SAU KHI CHĂM SÓC', 1375552233, benh],
  ['VACINE CHO LỢN', 1709928574, vaccine], ['LỊCH CHĂM GÀ', 297953729, lichGa], ['PHÁC ĐỒ GÀ', 1432612457, phacDo],
  ['CHƯƠNG TRÌNH SALE', 11, ctSale], ['PANCAKE', 12, pancake], ['BÀI TEST', 13, test], ['KỊCH BẢN VÔ GẠO ', 798038742, voGao],
].map(([ten, gid, hang]) => ({ ten, gid, hang: H(hang) }));
const out = { file: { id: 'sheet-gia-kiem-thu', ten: 'SHEET GIẢ KIỂM THỬ' }, guiLuc: '2026-12-17T15:00:00+07:00', tabs };
writeFileSync(new URL('./sheet-gia.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log('câu hỏi:', test.length - 1);
