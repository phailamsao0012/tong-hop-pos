# App iPhone đọc đúng kiểu máy chủ trả, và bấm số nào ra đúng đơn của số đó

## Mục tiêu
- App bản 21 đến 25 đang cài đọc được mọi câu trả lời của máy chủ, không cần tải bản mới.
- Từ app bản 26: bấm một con số thì danh sách mở ra gồm đúng các đơn tạo ra số đó.

## Không được đổi
- Con số, cách tính, giao diện các trang web. Quyền xem của từng tài khoản. Cấu trúc database.

## Hiện trạng
- App khai sẵn kiểu từng ô; máy chủ trả sai kiểu một ô là app bỏ cả câu trả lời.
- Danh sách đơn trong app lọc theo ngày xác nhận, còn số đơn chốt tính theo ngày tạo, nên hai bên lệch.

## Thiết kế
1. Máy chủ trả thêm hoặc sửa kiểu các ô app cần (tab Vận đơn, trang cá nhân, tìm khách, tuyển dụng, chi tiết đơn, kỳ dài hơn 62 ngày). Bài kiểm: tests/app-dung-kieu.test.ts.
2. /api/raw/orders nhận thêm `dem=<khoá>`: mỗi khoá chép đúng điều kiện của một loại con số (lib/pancake/raw-orders-dung-so.ts). Kèm `hrTeam`, `shift`, `vdDept`, `sellerId=__none`, và `only=total` để lấy dòng tổng (số đơn, số SĐT, tiền). Tiền từng dòng khi có `dem` = net_total, thiếu thì current_total trừ total_discount, như báo cáo. Trang web không gửi `dem` nên không đổi.
3. Chi tiết đơn trên app: số điện thoại lẫn trong tên, ghi chú, địa chỉ được che. Ghi chú khách đọc từ bảng ghi chú đã đồng bộ, bỏ ghi chú đã xoá.
4. Mentor chưa được gán team mở từ app thì nhận câu báo rõ (403). Gỡ tờ voucher không được phép: app và web nhận câu giải thích, Nhật ký vẫn ghi là bị chặn.

## Các bước
- [x] Sửa máy chủ, bài kiểm từng đường app gọi.
- [x] Khoá `dem`, bài kiểm so mọi con số với danh sách: tests/so-bam-ra-danh-sach.test.ts.
- [ ] Lên web, rồi app bản 26 mới dùng `dem`: máy chủ cũ bỏ qua tham số lạ.

## Kiểm thử
- Đủ bộ kiểm, typecheck, lint, build. Chạy bản đóng gói bằng số ảo, gọi mọi đường app dùng với 7 vai trò và so kiểu từng ô với mã app.

## Rủi ro
- Sửa cách tính một báo cáo mà quên khoá `dem` của nó: bài kiểm so số sẽ đỏ.
- Có sự cố thì quay về bản web trước; không có thay đổi nào ở database phải trả lại.
