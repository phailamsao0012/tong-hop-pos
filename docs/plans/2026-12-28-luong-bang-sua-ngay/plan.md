# Plan: mục Lương kiểu "Bảng sửa ngay"

Ngày viết: 28/12/2026. Người viết: Đầu não. Trạng thái: anh Vũ đã chọn Kiểu 1 trên hình mẫu lúc 16h32 ngày 28/12/2026.

## 1. Anh cần gì
Sếp và anh thấy mục Lương khó dùng. Anh muốn sếp tự sửa được lương cơ bản của từng người, mức hoa hồng của từng người, từng mốc
doanh số ăn bao nhiêu; không đạt KPI thì không nhận đủ lương cơ bản; tất cả đặt tay được.

## 2. Sẽ làm (Tổ web tổng)
1. Một bảng cho mọi người trong mục Lương: gõ thẳng vào ô lương cơ bản và phần trăm hoa hồng; nút "Mốc" mở các mốc doanh số của
   người đó để sửa.
2. Mặc định mỗi người theo nhóm đang có (8 nhóm Sale, CSKH theo dự án). Sửa riêng một người thì ô đổi màu và có dấu "riêng";
   có nút trả về mặc định của nhóm.
3. Bảng "Lương cơ bản theo KPI": các mốc "đạt từ bao nhiêu phần trăm KPI thì nhận bao nhiêu phần trăm lương cơ bản", đặt theo
   nhóm, ghi đè được cho từng người, chọn được KPI nào dùng để xét (lấy từ KPI đang đặt trên web). Người chưa có KPI thì nhận đủ
   và có dấu nhắc.
4. Tự lưu, tính lại ngay, có hoàn tác. Mỗi dòng có câu giải thích cách ra số: doanh số giao thành công × phần trăm của mốc +
   thưởng doanh số + lương cơ bản sau khi xét KPI.
5. Lịch sử sửa: ai sửa, lúc nào, từ số nào sang số nào.
6. Lương của một tháng luôn tính trên doanh số của mọi POS, không phụ thuộc bộ lọc POS đang chọn ở trang khác.
7. Cài đặt đã lưu cho một tháng được giữ riêng cho tháng đó; sửa hôm nay không làm đổi lương các tháng đã qua, trừ khi bấm
   "áp cho cả tháng trước".
8. Một nút lưu duy nhất cho cả trang; phần Cài đặt cơ chế cũ gộp vào trang này, không còn chỗ lưu thứ hai ghi đè.

## 3. Cách tính giữ nguyên
- Doanh số xét hoa hồng: đơn giao thành công tới hết ngày cuối tháng, như đang tính. Thử việc giữ như hiện nay.
- Lương cơ bản tính đủ tháng (chưa trừ ngày nghỉ).
- Xét KPI cho lương cơ bản: dùng đúng số đang hiện ở trang KPI, để nhân viên không thấy hai kết quả khác nhau. Tháng chưa hết
  thì hiện theo tiến độ ngày và ghi "tạm tính"; chốt lương theo KPI cả tháng.
- Khi chuyển sang kiểu mới, các khoảng trống giữa hai bậc cũ được nhập thành mốc 0% để không ai bị đổi tiền.

## 4. Không làm
- Không đổi quyền: mục Lương vẫn chỉ chủ hệ thống xem và sửa. Không tính công, phụ cấp, phạt. Không đưa số lương hay bậc thật vào kho.

## 5. Chi phí và rủi ro
- Không bảng mới, không migration; lưu trong cài đặt như hiện nay, D1 không tăng. Sao lưu cài đặt lương trước khi lên.
- Rủi ro: lương tháng đang xem có thể khác bản cũ ở những người trước đây bị tính theo bộ lọc. Trước khi lên, tổ lập bảng so cũ
  và mới bằng số ảo; trên web thật PC so tổng từng nhóm (chỉ đọc) và báo riêng cho anh.

## 6. Cách kiểm và tiêu chí xong
- Bài kiểm cho hàm tính: mốc, ghi đè riêng, lương cơ bản theo KPI, tháng cũ không đổi, không phụ thuộc bộ lọc POS.
- Đổi phần trăm của một người còn tối đa 2 thao tác. Không kéo ngang ở 390, 1280, 2560.
- Đủ bốn lệnh typecheck, test, lint, build. Gửi anh hình bản thử số ảo. Lên web thật chờ anh bấm thẻ.

## 7. Thứ tự
Làm một đợt, khoảng một buổi.

## 8. Kết quả
- Đã lên web thật tối 28/12/2026 (bản d7fed113), hiện nằm trong bản 05559eec.
- Trước khi dùng, sếp phải nhập mức lương cơ bản. Các con số chỉ nhập trên web, không ghi ở đây.
