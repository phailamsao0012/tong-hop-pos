# Chuyển báo cáo Zalo sang app (anh Vũ bấm "ok chuyển báo cáo sang app" 13/12/2026 19h33)

Nhánh `claude/bao-cao-vao-app`, làm tiếp từ `f070f1d7` (nhắn tin trong app).

## 1. Máy chủ chat: người "Hệ thống"
- uid cố định `he-thong`, tên "Hệ thống". Tạo sẵn lúc máy chủ chat chạy. Đồng bộ danh bạ không tắt người này.
- Không đăng nhập được: vé mang uid `he-thong` bị từ chối. Không có trong danh bạ (`/api/danh-ba`).
- Không ai mở phòng với Hệ thống (`/api/phong/rieng` trả 403). Nhắn vào phòng Hệ thống trả 403 "Đây là kênh báo cáo, không trả lời được.".
- Phòng 1-1 Hệ thống ↔ người nhận có `kind: "rieng"`, người còn lại là `he-thong` (app M Test 343eb0f đọc theo uid này).
- `POST /noi-bo/gui`: chỉ nhận từ 127.0.0.1, cần header `x-chat-secret` (= CHAT_SHARED_SECRET) như mọi đường nội bộ.
  - Thân JSON `{ uid, text?, png? (base64), tomTat?, clientId?, fileName? }`. `uid` là id tài khoản web.
  - Trả `{ ok, roomId, msgId, created }`. Gửi lại cùng `clientId` thì không nhân đôi.
  - Lỗi: 400 tin trống / ảnh không phải PNG; 404 người nhận chưa có trong danh bạ chat (hoặc đã xoá, tài khoản thử); 413 ảnh quá 5 MB.
- Ảnh từ Hệ thống không qua máy quét (nguồn tin cậy), vẫn giới hạn 5 MB và phải đúng đầu tệp PNG. Lưu như tin có tệp `image/png`, có rộng × cao.
- Phát WS `tin` + `phong`. Gửi APNs qua thiết bị sẵn có (topic theo từng máy). Tiêu đề "Hệ thống", nội dung là `tomTat` (vd "Báo cáo 12h"), không có thì dùng dòng đầu của tin.

## 2. Web tổng: kênh gửi theo người nhận
- `app_settings` khoá mới `zalo_kenh_v1` = `{ "<id danh bạ Zalo>": "app" | "ca_hai" }`. Không có = `zalo` (mặc định), nên không đổi ai khác. Không cần migration.
- `lib/zalo/kenh.ts` (`kenhTextSender`, `kenhPhotoSender`) và phần thuần `lib/zalo/kenh-ten.ts` (`deliverByKenh`).
  - Thay bộ gửi Zalo mặc định ở mọi tin chủ động: ảnh báo cáo sếp theo giờ và tin thử (`zalo_boss_now`), ảnh chờ gửi lại, báo cáo team/ca, ảnh tự chọn của gói, nhắc quá hạn, nhắc họp, sổ nhắc việc (ghi chú hằng ngày), báo thiếu số, cảnh báo chốt thấp (cả bản thử).
  - Trả lời hội thoại (người nhắn bot Zalo, chat trong Giao việc) vẫn ở Zalo.
  - `app`: gửi vào app tới tài khoản web gắn với người đó (`zalo_contacts.user_id`). App lỗi, hoặc người chưa gắn tài khoản web → ghi log và gửi Zalo, để không hụt báo cáo.
  - `ca_hai`: gửi cả app và Zalo.
  - Ảnh: tải PNG từ đường ảnh đã vẽ (`/api/zalo/anh/<id>`), gửi app kèm chữ. Không tải được → coi như app lỗi.
  - Chưa ai chọn App thì không đọc thêm gì (1 lần đọc `app_settings` mỗi lượt).
- Màn Giao việc → Danh bạ Zalo: thẻ "Kênh gửi báo cáo", chỉ chủ hệ thống thấy và đổi. Mỗi người đang hoạt động có ô Zalo / App / Cả hai; người chưa gắn tài khoản web chỉ chọn được Zalo.
  - Lưu bằng `PUT /api/giao-viec/zalo` `{ kenh }`; chỉ id có trong danh bạ, chỉ 3 giá trị.

## 3. Lên PC (sau khi Đầu não kiểm và anh bấm thẻ lên)
1. Build như mọi lần (`pnpm build`, `pnpm build:pc`, `pnpm build:chat`), khởi động lại web tổng và máy chủ chat.
2. Sao lưu trước khi ghi: `zalo_report_goi_v1`, `zalo_kenh_v1` (nếu có) trong `app_settings`, và bảng `zalo_contacts`, ra `C:\thp\sao-luu\` (đặt tên kèm ngày).
3. Gửi thử vào app cho Admin (chỉ Admin, luật tin thử):
   - Lấy `user_id` của người tên "Admin" trong `zalo_contacts`. Phải có và trùng tài khoản đã đăng nhập app M Test.
   - Gửi 1 tin chữ: `POST http://127.0.0.1:8795/noi-bo/gui` với header `x-chat-secret` (đọc từ `C:\thp\bi-mat\chat.vars`, không in ra), thân `{ "uid": "<user_id>", "text": "Tin thử báo cáo vào app", "tomTat": "Tin thử" }` → 200.
   - Gửi 1 ảnh: thân `{ "uid": "<user_id>", "text": "Ảnh thử", "png": "<base64 một ảnh báo cáo PNG có sẵn>", "tomTat": "Ảnh thử" }` → 200.
   - Anh thấy cả hai trong app (phòng "Hệ thống") và có thông báo màn khoá.
4. Chỉ khi bước 3 đạt: ở Giao việc → Danh bạ Zalo → Kênh gửi báo cáo, đặt Admin = App, bấm Lưu. Người khác giữ Zalo.
5. Quay lại: đặt Admin về Zalo (hoặc ghi lại bản sao lưu `zalo_kenh_v1`). Không cần quay bản.

## Kiểm
- `tests/bao-cao-vao-app.test.ts`: máy chủ chat thật trên cổng ngẫu nhiên (`/noi-bo/gui` chữ + ảnh, gửi lại không nhân đôi, không quét, 403 khi nhắn lại, không có trong danh bạ, vé `he-thong` bị chặn); hàm chọn kênh (zalo / app / cả hai, rơi về Zalo); bộ gửi chữ / ảnh theo người nhận.
- typecheck, test, lint (≤ 1164), build, build:pc, build:chat.
