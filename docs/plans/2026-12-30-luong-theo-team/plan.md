# Đặt lương cơ bản theo team, mốc bằng tiền

Ngày: 30/12/2026. Người yêu cầu: anh Vũ, theo ý sếp. Người làm: Tổ web tổng. Nền: bản web 7b17831c. Trạng thái: anh đã duyệt, đã lên web.

## 1. Vì sao làm
Trang Lương đang đặt mốc bằng phần trăm KPI ("đạt từ bao nhiêu phần trăm KPI"), khó hình dung và khó nhập. Sếp muốn đặt thẳng bằng tiền: đạt đủ một mức doanh số thì nhận đủ lương cơ bản, thấp hơn thì nhận một số tiền hoặc một phần trăm lương cơ bản. Đặt được nhanh cho cả team.

## 2. Làm gì
1. Trang Lương thêm tab "Mức theo team", liệt kê team Sale, CSKH đang chia trên web tổng: số người, lương cơ bản, đủ lương từ bao nhiêu, dưới mốc nhận bao nhiêu.
2. Bấm "Sửa" mở khung giữa màn hình. Mỗi mốc gồm "Doanh số từ ... triệu" và "Nhận ...", chọn phần trăm lương cơ bản hoặc số tiền. Thêm, xoá mốc tuỳ ý. Ngay dưới có ô thử: gõ một doanh số, thấy số tiền nhận.
3. Tick nhiều team rồi đặt một lần. Lương cơ bản của các team khác nhau thì ô đó để trống nghĩa là giữ nguyên từng team.
4. Mốc bằng tiền dùng được cả ở mức chung của nhóm, mức văn phòng và mức riêng từng người. Khi mở chỗ chưa đặt, mặc định là mốc bằng tiền. Mốc theo phần trăm KPI đã lưu vẫn giữ và vẫn chạy.
5. Thứ tự lấy số, áp riêng cho từng phần (lương cơ bản, mốc): mức riêng của người, rồi mức của team, rồi mức văn phòng, rồi mức chung của nhóm. Team chưa đặt thì theo mức như hiện nay.
6. Bảng lương hiện người đó đang theo mức của team nào, đạt mốc nào, còn thiếu bao nhiêu để lên mốc kế. Có nút "Về mức chung" cho team. Lịch sử ghi ai sửa, từ số nào sang số nào.
7. Lương thực nhận trong bảng lương và file Excel theo cách tính mới.

## 3. Cách tính
- Mốc xét theo doanh số của TỪNG NGƯỜI trong team, không phải tổng cả team.
- Doanh số để xét là doanh số chốt, đúng số trang KPI đang dùng để xét lương cơ bản hiện nay, cộng mọi POS. Hoa hồng vẫn tính trên doanh số giao thành công, không đổi.
- Mốc chọn theo mức cao nhất đã đạt. Đúng bằng mốc thì tính là đạt.
- Nhận theo số tiền thì lấy đúng số đó, không vượt lương cơ bản của người đó.
- Tháng đang chạy: so với phần mốc phải có đến hôm nay theo số ngày, ghi "tạm tính". Hết tháng so với cả mốc.
- Mốc bằng tiền không cần đặt KPI. Người được tick "không tính KPI" vẫn nhận đủ.
- Một người nằm ở nhiều team thì lấy team đầu tiên theo thứ tự Chia team và có dấu nhắc. Người chưa có team theo mức chung. Người đổi team giữa tháng thì cả tháng tính theo team lúc xem; tháng đã chốt giữ mức đã lưu.

## 4. Không làm
- Không đổi hoa hồng, thưởng, thử việc, KPI, quyền xem. Chỉ chủ hệ thống thấy và sửa.
- Không tự điền mức nào. Không ghi số lương thật vào kho. Không migration.
- Chưa làm mốc theo tổng doanh số cả team.

## 5. Rủi ro, chi phí
- Lưu trong cài đặt lương hiện có, có phiên bản theo tháng, không bảng mới. Chi phí không đáng kể.
- Bản cũ không hiểu mức team và mốc tiền. PC sao lưu mọi khoá luong_ trước khi lên; quay lại sau khi đã nhập thì phải trả khoá và hỏi anh trước.
- Xoá team ở Chia team: mức của team đó ngừng áp, người về mức chung, có dấu nhắc.

## 6. Cách kiểm
- Chưa nhập gì thì lương từng người bằng đúng bản cũ.
- Đặt một team thì chỉ người team đó đổi; đặt nhiều team một lần; mức riêng vẫn thắng.
- Đúng mốc, dưới mốc một đồng, dưới mốc thấp nhất, số tiền lớn hơn lương cơ bản, người nhiều team, người không team, tháng đang chạy, tháng cũ không đổi.
- Đủ bốn lệnh typecheck, test, lint, build. Ảnh 390, 1440, 2000 bằng số ảo.
- PC so tổng lương trước và sau khi lên phải bằng nhau.

## 7. Thứ tự
Làm một gói, chụp ảnh, Đầu não kiểm một lần, gửi anh một thẻ lên web.

## 8. Kết quả
Đã lên web thật 07h17 ngày 31/12/2026: bản 3a99bf63, quay lại 7b17831c. Bộ kiểm 2.075/2.075 bài đạt, không migration. Lương tháng 12 của từng người trước và sau khi lên khớp nhau.

Quay lại sau khi đã nhập mốc bằng tiền hoặc mức team thì phải trả các khoá `luong_` từ bản sao lưu và hỏi anh trước.
