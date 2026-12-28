# Lên máy chủ nhắn tin trên PC (đợt 1)

Chỉ làm khi anh Vũ nhắn "PC lên <commit>". Không ghi giá trị khoá vào chat, log hay commit.

## 1. Build (cùng thư mục bản build web)
```
pnpm install --frozen-lockfile
pnpm build && pnpm build:pc && pnpm build:chat
```
`dist/chat/server.js` là máy chủ nhắn tin (tiến trình riêng, cổng 127.0.0.1:8795).

## 2. Khoá
1. `powershell -ExecutionPolicy Bypass -File scripts\pc\chay-chat.ps1 -TaoKhoa` lần đầu: tạo `C:\thp\bi-mat\chat.vars` có `CHAT_SHARED_SECRET` mới. Dừng script (Ctrl+C) sau khi tạo.
2. Chép đúng dòng `CHAT_SHARED_SECRET=...` sang file khoá của web tổng (file `THP_VARS` của bản đang chạy), khởi động lại web tổng.
3. Đưa `C:\thp\bi-mat\chat.vars` vào bản sao lưu mã hoá trên Drive (luật khoá bí mật AGENTS.md). Báo anh nơi cất.
4. Khoá APNs (.p8) khi anh tạo: chép file vào `C:\thp\bi-mat\`, điền `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_KEY_FILE` trong `chat.vars`, cất bản sao Drive.

## 3. Đường hầm (Cloudflare Free, 0 đồng)
- Thêm vào cấu hình đường hầm `thp-pc`, **trước** dòng `posmegatech.com`:
  ```yaml
  - hostname: chat.posmegatech.com
    service: http://127.0.0.1:8795
  ```
- DNS: CNAME `chat` → đường hầm `thp-pc` (như `@` và `www`), bật proxy (mây cam).
- Khởi động lại dịch vụ cloudflared.

## 4. Chạy
```
powershell -ExecutionPolicy Bypass -File scripts\pc\chay-chat.ps1
```
Kiểm:
- `curl http://127.0.0.1:8795/suc-khoe` → `{"ok":true}`
- `curl https://chat.posmegatech.com/suc-khoe` → `{"ok":true}`
- Tình trạng (chỉ trên PC): `curl -H "x-chat-secret: <khoá>" http://127.0.0.1:8795/noi-bo/tinh-trang` → số người, phòng, tin, dung lượng ổ còn trống, lần kéo danh bạ gần nhất (không có lỗi).

## 4a. Máy quét ảnh (0 đồng, ảnh không ra khỏi PC)
Cần Python 3.10+ trên PC. Lần đầu (cài gói pip + tải ~600 MB mô hình vào `C:\thp\quet-anh\mo-hinh`):
```
powershell -ExecutionPolicy Bypass -File scripts\pc\chay-quet-anh.ps1 -CaiDat
```
Các lần sau bỏ `-CaiDat`. Kiểm: `curl http://127.0.0.1:8797/suc-khoe` → `{"ok": true}`; `/noi-bo/tinh-trang` của máy chủ chat có `scanner: true`.
RAM ~500–700 MB, 1 luồng CPU, ưu tiên thấp. Máy quét tắt thì ảnh mới vào hàng chờ kiểm, không lọt; trang Báo cáo tin nhắn báo "Máy quét ảnh đang tắt".
Khoá Safe Browsing (không bắt buộc): thêm dòng `SAFE_BROWSING_API_KEY=...` vào `C:\thp\bi-mat\chat.vars`, cất bản sao trên Drive.

## 5. Quay lại
Dừng `chay-chat.ps1`, bỏ dòng ingress `chat.posmegatech.com`. Web tổng không cần quay bản (thiếu máy chủ chat thì 3 route chat trả 503).
