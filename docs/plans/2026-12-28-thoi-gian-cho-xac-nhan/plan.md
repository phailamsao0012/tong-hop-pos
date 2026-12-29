# Plan: thời gian từ lúc Sale xác nhận đến lúc Vận đơn gọi xác nhận

Ngày viết: 28/12/2026. Người viết: Đầu não. Trạng thái: chờ anh Vũ duyệt.

## 1. Sếp cần gì
Biết mỗi đơn chờ bao lâu từ lúc Sale đổi trạng thái "Mới" sang "Đã xác nhận" đến lúc người Vận đơn gọi khách xong và đổi sang
"Đang đóng hàng".

## 2. Hiện trạng
- Web đã lưu từng lần đổi trạng thái của mỗi đơn: từ gì sang gì, ai đổi, giờ nào. Không cần gọi thêm Pancake, không bảng mới.
- Giới hạn: web chỉ biết lúc đổi trạng thái, không biết lúc nhấc máy gọi. Số đo là "đến lúc Vận đơn chuyển Đang đóng hàng".

## 3. Sẽ làm (Tổ web tổng)
1. Khối "Thời gian chờ Vận đơn xác nhận" ở trang Vận đơn, theo bộ lọc ngày và POS đang chọn:
   thường chờ (số ở giữa), trung bình, số đơn chờ quá ngưỡng, số đơn đang chờ lúc này.
2. Bảng theo người Vận đơn, theo Sale, theo POS. Bấm số nào ra danh sách đơn của số đó, giữ nguyên bộ lọc.
3. Ngưỡng "chờ lâu" đặt được, mặc định 30 phút. Đơn Sale xác nhận ngoài giờ làm của Vận đơn được tách riêng để không làm xấu số;
   giờ làm mặc định 8h tới 17h30, sửa được.
4. Mỗi số ghi rõ là số gì và tính trong phạm vi nào. Tên gọi theo quy tắc Vận đơn, không dùng chữ bán hàng, chốt, doanh thu.
5. Trước khi làm: PC đếm trên web thật (chỉ đọc, 30 ngày, chỉ in số đếm) số đơn theo từng luồng trạng thái, số đơn thiếu lịch sử
   và số phút chờ ở giữa, để biết số có đủ tin không. Sau khi lên: so 5 đơn hôm đó với lịch sử trên Pancake rồi mới nói "khớp".

## 4. Không làm
- Không ghi gì lên Pancake, không thêm lượt gọi. Không đổi các số đang có ở trang Vận đơn. App làm sau, đọc cùng số.

## 5. Chi phí và rủi ro
- Không migration; tính từ dữ liệu sẵn có, máy thử tính hơn bốn nghìn đơn trong chưa tới một giây. Cloudflare 0 đồng.
- Rủi ro: đơn thiếu lịch sử thì không tính được; web sẽ ghi rõ bao nhiêu đơn bị bỏ ra khỏi phép tính.

## 6. Cách kiểm và tiêu chí xong
- Bài kiểm cho hàm tính: đơn đủ hai mốc, đơn chưa tới mốc hai, đơn đổi trạng thái nhiều lần, đơn ngoài giờ, đơn thiếu lịch sử.
- Đủ bốn lệnh typecheck, test, lint, build. Hình bản thử số ảo gửi anh. Công sức khoảng một buổi. Lên web thật chờ anh bấm thẻ.

## 7. Thứ tự
PC đếm, tổ làm bản thử, anh xem hình, anh bấm thẻ lên web.

## 8. Kết quả
- Đã lên web thật tối 28/12/2026 (bản d7fed113).
- Bản 05559eec (29/12) tách riêng nhóm "máy tự chuyển, không ai bấm".
