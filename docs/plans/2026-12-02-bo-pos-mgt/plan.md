# Bỏ POS MGT khỏi web, chỉ giữ HÔ HẤP - COMBO 2

Anh Vũ 02/12/2026 9h46: "mgt là pos tổng, bỏ đi". Duyệt 9h47 (bỏ MGT khỏi web và khỏi 4 tài khoản, build và lên, nối HÔ HẤP - COMBO 2, kéo lịch sử sau 22h30).

## Vì sao
MGT trên Pancake là cửa hàng tổng, gộp đơn của các cửa hàng khác. Đưa vào web thì doanh thu bị cộng trùng. Plan `2026-12-01-them-2-pos` đã thêm mã `mgt` vào code; cửa hàng chưa nối, chưa có đơn nào.

## Cách làm
Nhánh `claude/bo-pos-mgt` từ bản đang chạy (`claude/sua-anh-zalo-0112`).

### Bước 1: gỡ mã `mgt` khỏi code
- `lib/shared/report-model.ts` (POS), `lib/shared/pos-icons.ts`, biến màu `--pos-7` của MGT, dữ liệu ảo `lib/demo/`, test đếm số POS (8 thành 7). `ho-hap-combo-2` giữ nguyên mã, nhãn, màu.
- Bot Zalo: chữ "mgt" trở lại nghĩa trước ngày 01/12 (MGT - APEX); "apex" vẫn dùng được.
- `localStorage` chọn POS: mã `mgt` còn lưu ở máy người dùng phải được bỏ qua, không lỗi.
- Xong khi: tìm `'mgt'` trong `lib/`, `app/` không còn mục POS nào; hàng viên POS còn 7 viên, không tràn ở 1366.

### Bước 2: lên web
Cloud: typecheck, lint không tăng, test, build, chụp hàng viên POS. PC build thư mục mới và lên (tránh 11h30–12h30, 16h30–17h30).

### Bước 3: dữ liệu thật (sau khi lên)
- Sao lưu rồi gỡ `mgt` khỏi `users.pos_ids_json` của đúng 4 tài khoản đã được thêm ngày 01/12 (còn 7 POS). Không đụng tài khoản khác.
- Kiểm `pos_shops` và `raw_pos_orders` không có dòng nào của `mgt`.

### Bước 4: nối HÔ HẤP - COMBO 2 (sau 22h30)
- PC nạp khoá Pancake trong tiến trình (không in, không ghi ra file, log), lấy mã cửa hàng HÔ HẤP - COMBO 2.
- Sao lưu `pos_shops`, thêm một dòng `ho-hap-combo-2`, kéo toàn bộ lịch sử, tính bảng tính sẵn cho POS này. Mỗi lần một lệnh nặng, xong hoặc tạm dừng trước 7h30.
- Sáng hôm sau so số với Pancake, báo anh tổng trước và sau.

## Chi phí
Web chạy trên PC, không tốn Cloudflare. Kéo lịch sử một cửa hàng, chạy ban đêm.

## Không làm
Không đổi cách tính số nào. Không sửa migrations, workflows. Không tính lại bảng tháng cũ của 6 POS gốc.
