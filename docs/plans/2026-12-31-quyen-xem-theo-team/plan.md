# Leader, Mentor chỉ xem người trong team mình (31/12/2026)

Yêu cầu: anh giao 31/12/2026. Người thực hiện: Tổ web tổng. Nền: `d2cded94`.

## Mục tiêu
- Leader, Mentor: tên và số từng người, đơn, khách chỉ của team mình, ở mọi trang kể cả trang được tick thêm.
- Trang không có người trong team (Marketing, Vận đơn) thì ẩn bảng theo người.
- Chưa gán team: không trả số của người khác, trang báo "Chưa gán team".
- Leader, Mentor không còn tổng cả công ty: khối tính lại được từ đơn của team thì tính theo team, còn lại ẩn khối và đóng đường số liệu.
- Chi phí & ROAS chỉ mở cho Leader, Mentor Marketing, tính theo marketer trong team.

## Các bước
1. Ép phạm vi xem ở máy chủ (`lib/auth/access.ts`, `lib/auth/loc-team.ts`, `lib/shared/scope-filter.ts`, `worker.ts`).
2. Giao diện ẩn khối đã đóng, xếp lại lưới (`app/quyen-xem.tsx` và các trang).
3. Bài kiểm soi JSON cho từng vai, và so JSON trước, sau khi xoá hết đơn ngoài team (`tests/pham-vi-vai-tro.test.ts`).
4. Bổ sung sau khi thử dữ liệu thật: ép phạm vi xem ở phần Khách hàng, đọc được đơn có JSON gốc hỏng, tăng tốc Tổng quan khi lọc và Chi tiết khách (`lib/reports/loc-ids.ts`, `lib/reports/customer-timeline.ts`). Số của chủ hệ thống giữ nguyên.

## Tiêu chí xong
- Bộ kiểm, lint, typecheck, build, build:pc, build:chat đạt trên đúng commit nộp.
- Chủ hệ thống, Giám đốc thấy số như cũ.

## Rủi ro và quay lại
- Leader, Mentor sẽ thấy số khác trước ở vài trang vì đổi từ cả công ty sang team.
- Không migration, không ghi dữ liệu. Quay lại bằng bản trước.
