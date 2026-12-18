# Web đào tạo: việc sửa lần 2 (18/12/2026)

Bản nền: nhánh `codex/dao-tao` @ `05e0d762` (đã ĐẠT lần 1, xem [ket-qua-kiem-lan-1.md](ket-qua-kiem-lan-1.md)).
Chỉ làm đúng 1 việc dưới. Giữ nguyên mọi thứ khác.

## V1. Thêm tab "KỊCH BẢN VÔ GẠO" vào Ngày 2

Anh Vũ chốt 18/12: đưa tab này vào khoá học.

- Tab trong sheet: `KỊCH BẢN VÔ GẠO` (gid 798038742). Đọc theo tên, so sau khi `trim` và `foldVi` như các tab khác (`timTab` trong `dao-tao/src/noi-dung.ts`).
- Hiện ở **Ngày 2**, cho **cả Sale và CSKH** (bộ phận Chung), là một mục riêng đặt **sau** kịch bản của bộ phận mình, tiêu đề mục: **"Kịch bản Vô gạo (lúa)"**.
- Cách hiện: giống `SALE MYCOS` (mỗi ô là 1 bước, dòng đầu ô là tiêu đề bước). Nếu tab có dạng bảng nhiều cột (Giai đoạn / Nội dung / Thoại) thì hiện như tab `KỊCH BẢN`.
- Sheet chưa có tab này hoặc tab trống: không hiện mục, không báo lỗi, Ngày 2 vẫn xong được như cũ.
- Mở khoá ngày: mục này tính vào "xem hết mục" của Ngày 2 khi có.
- Bài thi: câu hỏi trong tab `BÀI TEST` có cột Chủ đề = `Kịch bản` vẫn dùng như cũ; không thêm chủ đề mới, không đổi `TI_LE_CAU`.

## Kiểm
- Thêm vào `kiem-thu/sheet-gia.json` 1 tab giả `KỊCH BẢN VÔ GẠO ` (có dấu cách cuối) với 3 bước giả, chữ có mã ẩn `9V4G`.
- Ca mới: học viên Sale và học viên CSKH đều thấy `9V4G` ở `/api/ngay/2`; ngày 1, 3, 4 không thấy.
- Ca mới: gửi sheet không có tab này → Ngày 2 vẫn hiện đủ như cũ, vẫn xong ngày được.
- Chạy lại toàn bộ `kiem-thu/chay.mjs`: 0 chưa đạt. Test riêng web đào tạo thêm 2 ca trên.
- Không đổi phần web tổng (`lib/dao-tao`, `app/api/dao-tao`, `worker.ts`).

## Nộp
Đẩy lên chính nhánh `codex/dao-tao`, ghi commit mới trong bàn giao.
