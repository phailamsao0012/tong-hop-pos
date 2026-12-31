# Leader, Mentor chỉ xem người trong team mình (31/12/2026)

Yêu cầu: anh giao 31/12/2026. Người thực hiện: Tổ web tổng. Nền: `d2cded94`.

## Mục tiêu
- Leader, Mentor: tên và số từng người, đơn, khách chỉ của team mình, ở mọi trang kể cả trang được tick thêm.
- Trang không có người trong team (Marketing, Vận đơn) thì ẩn bảng theo người.
- Chưa gán team: không trả số của người khác, trang báo "Chưa gán team".
- Tổng cả công ty không tách được thì giữ và ghi rõ "cả công ty".

## Các bước
1. Ép phạm vi xem ở máy chủ (`lib/auth/access.ts`, `lib/auth/loc-team.ts`, `lib/shared/scope-filter.ts`, `worker.ts`).
2. Giao diện ẩn bảng rỗng, đổi nhãn (`app/quyen-xem.tsx` và các trang).
3. Bài kiểm soi JSON cho từng vai (`tests/pham-vi-vai-tro.test.ts`).

## Tiêu chí xong
- Bộ kiểm, lint, typecheck, build, build:pc, build:chat đạt trên đúng commit nộp.
- Chủ hệ thống, Giám đốc thấy số như cũ.

## Rủi ro và quay lại
- Leader, Mentor sẽ thấy số khác trước ở vài trang vì đổi từ cả công ty sang team.
- Không migration, không ghi dữ liệu. Quay lại bằng bản trước.
