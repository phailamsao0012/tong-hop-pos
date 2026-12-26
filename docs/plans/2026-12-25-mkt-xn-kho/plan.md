# Trang Marketing: tỷ lệ kho xác nhận trên Số về

Yêu cầu của anh Vũ 25/12/2026 16h32 (sếp cần): "phần tỉ lệ mà số về - số đã xác nhận của kho".

## Làm gì
- Bảng Xếp hạng marketer (theo nhân viên, theo team, dòng tổng), nhóm cột Chốt, thêm cột **Kho XN / Số về** ngay sau TL chốt.
- Số lớn là phần trăm, dòng nhỏ là số đơn. Có trong ô chọn sắp xếp và tệp Excel.
- Rê chuột ra phép chia; bấm ra đúng các đơn đó, giữ nguyên bộ lọc.

## Cách tính (tử số đã đổi 26/12, xem mục cuối)
- Tử số: đơn New đã chốt, người bấm sang Đã xác nhận biết rõ là ai và khác người bán. Cùng nghĩa "Đã XN kho" của trang Sale. Kể cả đơn hủy / hoàn sau đó.
- Đơn Sale tự xác nhận hoặc chưa rõ ai bấm không tính, và hiện riêng ở khung rê chuột.
- Mẫu số: Số về (SĐT khác nhau trên đơn chia cho Sale), như TL chốt. Tối đa 100%.
- Các số cũ không đổi. Không thêm bảng, cột hay chỉ mục nào.

## Kiểm
- Bấm từng ô khớp số trên bảng, mọi dòng, hai cách xếp ngày (tests/mkt-cell-orders.test.ts).
- Bảng gốc và bảng gọn cho kết quả giống hệt (tests/mkt-slim-source.test.ts).
- Phép chia, số lưu cũ, không có Số về (tests/mkt-rank-groups.test.ts).

## Quay lại
Đổi về bản web trước. Không có dữ liệu cần trả.

## Sửa 26/12/2026: đổi cách nhận ra đơn kho đã xác nhận
- Lỗi: cột luôn bằng 0. Bản đầu tìm người bấm bước Đã xác nhận khác người bán, nhưng trên POS bước đó do người bán tự bấm; kho chỉ bấm từ Đang đóng hàng.
- Cách tính mới: đơn New đã sang Đang đóng hàng trở đi (kể cả hủy / hoàn sau đó) ÷ Số về, tối đa 100%.
- Bấm vào số mở đúng các đơn đó. Tên cột và cột Excel giữ nguyên.
- Xong khi: số ở cột bằng Đơn đi (New), danh sách bấm vào đủ số đơn, đủ bộ bài kiểm.
