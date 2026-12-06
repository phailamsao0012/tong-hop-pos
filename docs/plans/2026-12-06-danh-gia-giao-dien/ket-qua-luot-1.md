# Kết quả đánh giá giao diện lượt 1: khung chung, Điều hành, Sale (6/12, bản 7bfd7832, số ảo)

Đo bằng Playwright ở 2560×1440 và 412×915, 12 trang.

| Trang | Cao (2K) | Nút màn đầu | Điện thoại rộng | Ghi chú |
|---|---|---|---|---|
| Điều hành | 4945 | 79 | 668 / 412 | 6 bảng; "Cần xử lý" ở màn 2 |
| Tổng quan POS | 6078 | 122 | 668 / 412 | 311 nút cả trang |
| Sale › Tổng quan | 3952 | 71 | 668 / 412 | TL chốt, hủy không tô đỏ |
| Sale › Nhân viên | 1889 | 104 | 668 / 412 | 278 nút |
| Sale › Tăng trưởng | 2376 | 230 | 668 / 412 | |
| Sale › Trong ngày | 2284 | 65 | 668 / 412 | bảng cắt cột phải |
| Sale › Hồ sơ | 1470 | 82 | 412 / 412 | đạt |
Thanh trên: 16–19 nút. Mục tiêu sau sửa: màn đầu ≤ 40 nút, điện thoại không kéo ngang, trang ≤ 2 màn 2K khi chưa mở phần gập.

## Giao Tổ web tổng · đợt G1 (sửa trái quy tắc, không đổi bố cục)
| Bước | Việc | Xong khi |
|---|---|---|
| 1 | Điện thoại: hàng tab bộ phận và hàng chọn POS cuộn trong khung của nó, trang không rộng hơn màn | `scrollWidth == innerWidth` ở 360 và 412 cho mọi trang trong `ROUTES` (test Playwright chạy tay, ghi kết quả) |
| 2 | Tô đỏ theo quy tắc số liệu ở thẻ số: TL chốt Sale < ngưỡng, hoàn ≥ 7%, hủy ≥ 5%. Một hằng số ngưỡng dùng chung (hiện có chỗ 40%, chỗ 42%): tìm mọi chỗ, liệt kê cho Đầu não trước khi gộp, KHÔNG tự đổi ngưỡng đang dùng để tính cảnh báo | danh sách chỗ dùng ngưỡng + thẻ tô đúng |
| 3 | Điều hành: khối "Cần xử lý" lên ngay dưới hàng bộ lọc, trên thẻ số | ảnh 2K |
| 4 | Trang nhóm Sale: bỏ nút "Trạng thái" trong trang khi thanh trên đã có (hoặc ngược lại), chỉ còn một nơi | không còn 2 nút cùng chức năng |
| 5 | Điều hành: khối Pancake đổi nhãn thành "Đơn chốt theo Pancake"; kiểm chữ "đơn chốt theo ngày xác nhận" ở biểu đồ tiến độ có còn đúng với cách tính theo ngày tạo đơn không, sai thì sửa chữ (không sửa số) | báo Đầu não kết quả kiểm |
| 6 | Thẻ "DT đóng hàng trở đi": bỏ dòng số lặp | ảnh |

## Đợt G2 (chờ anh "ok khung mới")
Thanh trên còn tên trang, ô tìm, đồng bộ, tài khoản; nút phụ vào "Thêm". Một hàng "Đang xem" chứa mọi bộ lọc (kỳ, POS, bộ phận, văn phòng, team, trạng thái), bộ lọc trang không dùng thì mờ. Bỏ mã đường dẫn khỏi dòng đường dẫn, giữ nút sao chép. Menu trái: gộp nhóm một mục, một trang tổng quan cho mỗi cấp. Phần phụ của Điều hành gập sẵn. POS dùng một màu trung tính.
