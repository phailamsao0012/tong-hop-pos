# Kết quả kiểm web đào tạo lần 2 (18/12/2026)

Bản kiểm: nhánh `codex/dao-tao`, commit `40ffd2e5` (code V1 ở `6976317a`, nền `05e0d762`).
Việc được giao: [viec-sua-lan-2.md](viec-sua-lan-2.md), V1 thêm tab KỊCH BẢN VÔ GẠO vào Ngày 2.

## Kết luận: ĐẠT

- Bộ kiểm thử `kiem-thu/chay.mjs` (đã thêm tab giả Vô gạo mã ẩn `9V4G` và 4 dòng V1): **64 dòng đạt, 0 chưa đạt**, gồm 60 dòng cũ và 4 dòng mới. B29 (360px, không tràn ngang) chạy bằng trình duyệt: đạt.
- 4 dòng V1 mới:
  - V1a: Sale và CSKH đều thấy mục "Kịch bản Vô gạo (lúa)" ở Ngày 2; Ngày 1 không có.
  - V1b: mục Vô gạo đứng sau kịch bản bộ phận, ở cuối Ngày 2.
  - V1c: ôn nhanh đúng 5/5 nhưng chưa xem mục Vô gạo thì Ngày 2 chưa xong, Ngày 3 vẫn khoá (403).
  - V1d: Ngày 3, 4 không có nội dung Vô gạo.
- Test riêng của web đào tạo: 7/7 đạt (có V1b: sheet thiếu tab hoặc tab trống thì Ngày 2 vẫn chạy bình thường). `tsc` sạch.
- Phạm vi sửa: chỉ trong `dao-tao/` (`src/noi-dung.ts`, `src/trang.ts`, test, BAN-GIAO.md, 4 ảnh). Không chạm web tổng.

## Ghi chú nhỏ (không chặn)

- Phần đọc tab KỊCH BẢN của CSKH được viết lại thành hàm dùng chung: nhóm trống bị bỏ, nội dung có thêm dòng tên nhóm ở đầu. Các ca cũ B9, B10b vẫn đạt.
- 3 ca kiểm tay (A10-503, B3, B31) không chạy lại lần này vì phần mã liên quan không đổi so với lần 1.

## Còn lại trước khi lên thật (việc bên mình)

- Sửa sheet: liều thuốc, thời gian ngưng thuốc, tab Bệnh.
- Thêm tab BÀI TEST, PANCAKE, CHƯƠNG TRÌNH SALE vào sheet thật.
- Tạo D1 thật và các khoá, cất bản sao khoá theo luật.
