# Trang Marketing: tỷ lệ kho xác nhận trên Số về

Yêu cầu của anh Vũ 25/12/2026 16h32 (sếp cần): "phần tỉ lệ mà số về - số đã xác nhận của kho".

## Làm gì
- Bảng Xếp hạng marketer (theo nhân viên, theo team, dòng tổng), nhóm cột Chốt, thêm cột **Kho XN / Số về** ngay sau TL chốt.
- Số lớn là phần trăm, dòng nhỏ là số đơn. Có trong ô chọn sắp xếp và tệp Excel.
- Rê chuột ra phép chia; bấm ra đúng các đơn đó, giữ nguyên bộ lọc.

## Cách tính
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
