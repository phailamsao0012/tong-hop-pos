# Kết quả kiểm web đào tạo lần 3 (18/12/2026)

Bản kiểm: nhánh `codex/dao-tao`, commit `73300a06` (code V2 ở `0c5a0bf5`, nền `40ffd2e5`).
Việc được giao: [viec-sua-lan-3.md](viec-sua-lan-3.md), V2 chế độ admin.

## Kết luận: ĐẠT

- Phạm vi sửa: chỉ trong `dao-tao/`, thêm `migrations/0002_admin.sql` (2 cột ở bảng `phien`, 1 chỉ mục ở `nhat_ky`). Không chạm web tổng, không sửa `0001`.
- Test riêng của web đào tạo: 20/20 đạt (13 ca V2a–V2m, 2 ca V1, 5 ca gốc). `tsc` sạch.
- Bộ kiểm thử `kiem-thu/chay.mjs --anh`: 64 dòng đạt, 0 chưa đạt (học viên thường không bị ảnh hưởng; 360px không tràn).
- Em tự gọi thật 20 phép thử chế độ admin trên bản dựng thử, đều đạt:
  - mật khẩu sai 401; đúng 200, cookie có `HttpOnly`, `Secure`;
  - `/api/toi` có `laAdmin:true`, 5 ngày đều mở; Ngày 1–4 trả 200 ngay sau đăng nhập;
  - đổi vai Sale ↔ CSKH thì nội dung Ngày 2 đổi đúng, không lẫn;
  - thi và nộp 4 lần liên tiếp đều 200; đề không lộ đáp án trước khi nộp;
  - danh sách học viên và file CSV không có dòng admin;
  - nhật ký không chứa mật khẩu (đúng lẫn sai);
  - sai 5 lần thì lần 6 trả 429, mật khẩu đúng trong lúc khoá vẫn 429, IP khác vẫn vào được;
  - mã `ADMIN` nhập ở cửa đăng nhập thường bị từ chối 401;
  - Thoát admin: sau đó `/api/toi` trả 401;
  - xoá dữ liệu thử chạy được.
- Đăng nhập admin không gọi sang web tổng (theo mã `xuLyDangNhapQuanTri` và ca V2c).

## Ghi chú nhỏ (không chặn)

- Chống dò mật khẩu đếm theo IP trong bảng `nhat_ky`; nhiều người chung một IP văn phòng sẽ chung bộ đếm 5 lần/15 phút. Chấp nhận được vì chỉ 1–2 người dùng admin.
- Admin có nhiều phiên cùng lúc, đúng yêu cầu.

## Việc bên mình khi đưa lên

- Tạo secret `ADMIN_MAT_KHAU` (từ 12 ký tự), cất 2 bản theo luật khoá.
- Chạy `0002_admin.sql` trên D1 thật rồi deploy.
