# Kết quả lượt 2, 3 và con số lặp (6/12, bản 7bfd7832, số ảo, 2560×1440)

Anh 6/12 11h20: "Ưu tiên trên web trước" (Đầu não hiểu: sửa bản máy tính trước, điện thoại sau) và "đánh giá trên cả các con số, xem có những con số nào bị lặp lại hơn 2 lần mà vô dụng vô nghĩa".

## Cách đo số lặp
Playwright đọc mọi nút chữ trong `<main>` ngoài `tbody`, tách số (≥ 3 chữ số hoặc có %), đếm theo giá trị trên từng trang. 44 trang, khoảng 1.700 con số ngoài bảng.

| Trang | Số ngoài bảng | Lặp ≥ 3 lần |
|---|---|---|
| Tổng quan POS | 279 | đơn chốt ×4, doanh thu Sale ×3, DT đã nhận ×3; cùng số ghi hai kiểu (rút gọn và đầy đủ) |
| KPI team | 175 | KPI team ×4, % đạt lặp theo từng người |
| Điều hành | 161 | doanh thu ×4, đơn tạo ×4, % mục tiêu ×4, đơn chốt ×3, dự báo ×3 |
| Tổng quan Sale | 157 | "0,0%" ×9 (ô chưa có dữ liệu) |
| Tổng quan MKT | 132 | đơn chốt New ×8, TL chốt ×5, DT MKT ×4, ROAS ×4, số ×4, chi phí/số ×4, % chi phí ×4 |
| Tổng quan CSKH | 125 | doanh thu ×3, % mục tiêu ×3, mục tiêu ×3 |
| Vận hành đơn | 53 | 5 số hành trình ×3–5 |
| Chất lượng khách Sale | 30 | "0,0%" ×12 |
| Khách lâu chưa mua, Data được cấp, Cuộc gọi, Khách theo nhân viên | 21–41 | số thẻ đầu ×3–4 (thẻ, biểu đồ, tiêu đề bảng) |

## Giao Tổ web tổng · đợt G1b (trái quy tắc, máy tính trước)
| Bước | Việc | Xong khi |
|---|---|---|
| 1 | Tô đỏ hủy ≥ 5%, hoàn ≥ 7% ở thẻ số Tổng quan CSKH (cùng hằng số với G1 bước 2) | ảnh |
| 2 | Vận đơn: thẻ "Đơn chốt" đổi nhãn theo quy tắc gọi tên trong AGENTS.md ("Đơn vào Chờ xác nhận"); dòng "% so với" trên 100% thêm chú thích cách tính | ảnh; không đổi số |
| 3 | `people`, `person`, `levels`, `org`, `recruit`, `mentor`: chủ hệ thống mở đường dẫn thì ra Điều hành. Xác định trang nào còn dùng; trang không còn thì bỏ khỏi `ROUTES` / ô tìm theo quyền, trang còn thì mở đúng | Ctrl K không còn đưa ra trang mở sai |
| 4 | Ô chưa có dữ liệu in "0,0%" (Tổng quan Sale, Chất lượng khách Sale): hiện "–" kèm chú thích "chưa có" | đếm "0,0%" ngoài bảng ≤ 2 mỗi trang |
| 5 | Khối "Dự đoán & khuyến nghị", "Phân tích sâu sáng nay": mục nào ở trạng thái chưa đủ số / tin cậy thấp thì thu về một dòng, không chiếm thẻ lớn | ảnh |
| 6 | Tổng quan MKT: hàng cột nhỏ dưới thẻ có chú thích (mỗi cột là ngày nào, màu nghĩa là gì) hoặc một màu trung tính | ảnh |
G1 bước 1 (điện thoại hết kéo ngang) chuyển xuống làm sau cùng theo lời anh.

## Đợt S (bỏ số lặp, chờ anh "ok bỏ số lặp")
Nguyên tắc: mỗi con số một chỗ gốc trên trang; chỗ khác chỉ nhắc khi kèm ý mới (so sánh, mục tiêu). Theo trang:
- Tổng quan MKT: đơn chốt New giữ ở thẻ số chính và phễu; TL chốt, số giữ ở phễu; ROAS, chi phí/số, % chi phí bỏ khỏi khối xu hướng; DT MKT giữ ở thẻ.
- Điều hành: bỏ doanh thu và % mục tiêu khỏi tóm tắt tự động; gộp thẻ "Mục tiêu tháng" vào khối tiến độ; dự báo cuối tháng chỉ ở "Cần xử lý".
- Tổng quan POS: gộp vào Điều hành (trùng gần hết), giữ phần theo POS.
- Vận hành đơn: bỏ hàng thẻ đầu, giữ hành trình.
- Tổng quan CSKH: bỏ khối theo kỳ lặp doanh thu.
- KPI team: KPI mỗi team hiện một chỗ.
- Các trang danh sách: bỏ số trong tiêu đề bảng khi đã có ở thẻ.
Mỗi số bị bỏ khỏi một chỗ vẫn phải còn ở chỗ gốc, bấm vào vẫn ra chi tiết.
