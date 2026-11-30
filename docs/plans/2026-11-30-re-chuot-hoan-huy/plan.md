# Bảng Từng nhân viên: rê chuột vào Hoàn, Hủy thấy doanh số hoàn và hủy

Anh Vũ duyệt 30/11/2026 11h08 ("ok plan hoàn hủy"). Hình mẫu đã gửi anh ở Artifact (số ảo, tên ảo).

## 1. Mục tiêu
- Sếp: "thêm cái hoàn mà rê chuột vào có doanh số hoàn". Anh: "khi đưa chuột vào xem được doanh số hoàn và hủy".

## 2. Không được đổi
- Mọi số đang hiện, cách tính tỷ lệ hoàn, tỷ lệ hủy, mẫu số đang dùng, màu ngưỡng, quyền, route, API.
- Không thêm câu đọc DB, không migration.

## 3. Hiện trạng
- `app/team-overview-view.tsx`, bảng "Từng nhân viên", cột Hoàn và Hủy (khoảng dòng 910–970). Mỗi người đã có `groups.returned.orders/net`, `groups.cancelled.orders/net`.
- Số đơn hủy đang trừ đơn đã xoá (`deletedOrders`).

## 4. Thiết kế
- Rê chuột (điện thoại: chạm) vào ô Hoàn, ô Hủy của từng người và của dòng Tổng thì hiện khung nhỏ, dùng linh kiện khung rê chuột sẵn có của web (không chép bản mới):
  - Tiêu đề: "Hoàn · <tên>" hoặc "Hủy · <tên>".
  - Số đơn hoàn (hủy).
  - Doanh số hoàn (hủy).
  - Tỷ lệ theo đơn kèm phép chia đúng mẫu số đang dùng ở ô đó.
  - Tỷ lệ theo doanh số kèm phép chia, chỉ hiện khi mẫu số doanh số tương ứng có sẵn trong dữ liệu dòng.
- Tiền hủy phải cùng phạm vi với số đơn hủy (đã trừ đơn xoá). Nếu dữ liệu dòng không tách được tiền đơn đã xoá thì dừng, báo Đầu não, không tự ước.
- Áp cho bảng Sale; bảng CSKH cùng file nếu có cột Hoàn, Hủy. Có ở cả bố cục đang chạy và bố cục cờ `THP_UI_MOI`.
- Bấm vào số vẫn giữ hành vi cũ. Chữ tiếng Việt, màu theo token sẵn có.
- Phần dựng nội dung khung tách thành hàm thuần (trả các dòng chữ) để test.

## 5. Các bước
Một nhánh `claude/re-chuot-hoan-huy` tách từ bản đang chạy (b8ed541), một commit. PC viết, không chạy typecheck/test/build trên PC; cloud kiểm.

## 6. Kiểm thử
- Test hàm thuần: có hoàn, không hoàn (0 đơn), mẫu số 0, dòng Tổng bằng cộng các dòng.
- `pnpm typecheck`, `pnpm test`, `pnpm lint` (không thêm lỗi), `pnpm build` ở cloud; chụp khung ở 1366, 1920 và điện thoại.

## 7. Rủi ro
- Khung che ô bên dưới hoặc tràn mép phải ở 1366: đặt khung mở về phía trong bảng.
- Lùi lại: trỏ `chay-node.ps1` về thư mục bản đang chạy. Lên web thật chỉ khi anh nhắn đồng ý.
