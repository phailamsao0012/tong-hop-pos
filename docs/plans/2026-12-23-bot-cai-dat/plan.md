# Cài đặt từng bot báo cáo (anh Vũ 23/12/2026 10h07)

"Các con bot để báo cáo, thì phải có phần setting, setting con bot nào tên gì, báo cáo gì."

Mẫu bấm được: https://claude.ai/artifact/QHvrA1UhMmhrBFzaVfT2GA

## Làm gì
- 8 bot có trang riêng: tên, hình, màu, bật tắt, báo cáo mục nào (bật tắt, đổi thứ tự), giờ, thứ, ai nhận, thẻ hay ảnh.
- Xem thử và gửi thử cho chính người bấm trước khi lưu. Xem được các lần đã gửi.
- Không đổi con số, cách tính hay lịch chung. Chưa ai chỉnh thì bot chạy y như trước.

## Lưu ở đâu (app_settings, không migration)
- `bot_cai_dat_v1`: phần chỉnh của từng bot. Thiếu hoặc hỏng thì dùng mặc định, không làm lỡ báo cáo.
- `bot_da_gui_v1`: 12 lần gửi gần nhất của mỗi bot (giờ, số người, thẻ / ảnh / chữ, lỗi).
- Ai nhận vẫn ở gói từng người `zalo_report_goi_v1` (một kho). Thêm `bossBots`: người này nhận những bot nào trong 5 bot báo cáo; thiếu = đủ 5.
- Kênh nhận trong app vẫn ở `zalo_kenh_v1`.

## Code
1. `lib/chat/bot-cai-dat.ts` (thuần): danh mục mục, hình, màu, đọc, kiểm, `botGui` (có gửi giờ này không), `locPhan` (lọc và xếp mục của thẻ).
2. `lib/zalo/bot-may-chu.ts`: đọc, lưu, người nhận, xem thử, gửi thử. Route `app/api/giao-viec/bot/**` (xem: người được giao việc; sửa: chủ hệ thống).
3. `lib/zalo/zalo-tick.ts`, `gop-gui.ts`, `kenh.ts`: áp cài đặt khi gửi, ghi lại lần gửi.
4. Danh bạ cho máy chủ chat gửi kèm tên, hình, màu bot; máy chủ chat đổi tên phòng ngay, app đọc `bot`, `botIcon`, `botMau`.
5. Trang web: Giao việc, Cài đặt báo cáo, thẻ "Bot báo cáo" ở đầu trang.
6. App (Tổ iOS): màn Danh sách bot, Cài đặt bot, dùng cùng route.

## Bổ sung 23/12 trưa: số lúc này, tạm im
- `GET /api/giao-viec/bot/so?id=`: thẻ số từ 0h tới lúc hỏi, cùng hàm tính với báo cáo theo giờ. Tính một lần cho cả 5 bot, giữ 5 phút; vừa có lượt gửi thì dùng số của lượt đó. Câu đọc chạy ở luồng việc nền, không chiếm luồng của trang đang mở. Không tạo tin.
- `POST /api/giao-viec/bot/so {id}`: đặt thẻ đó vào phòng bot của chính người bấm, trả `roomId`, `msgId` để app mở màn chuyển tiếp có sẵn. Số do máy chủ dựng, app không gửi số lên.
- `POST /api/giao-viec/bot/im {den}`: `den` là giờ ISO (tối đa 31 ngày), `'vo-han'` = tới khi bật lại, `null` = bật lại ngay. Chỉ chủ hệ thống. Lưu `bot_im_v1`; `GET /api/giao-viec/bot` trả thêm `imDen`.
- Lúc im mọi bot coi như tắt, cài đặt từng bot giữ nguyên. Mốc báo cáo bị lỡ không gửi bù. Hết im mà cuộc họp chưa bắt đầu thì vẫn nhắc. Đọc `bot_im_v1` lỗi thì coi như không im.
- Kèm: danh sách đơn để đọc sẵn tên hãng (`van-don-sent.ts`) chỉ đọc trong chỉ mục, lúc web vừa khởi động không còn câu gần 10 giây.

## Tiêu chí xong
- Test: chưa chỉnh thì người nhận, giờ và nội dung y như cũ; tắt bot thì không ai nhận bot đó, bot khác vẫn gửi; bỏ mục thì thẻ không có mục đó; đổi thứ tự đúng; người chỉ nhận 1 bot thì chỉ nhận bot đó; tên mới lên phòng chat.
- `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build` đạt.

## Chi phí
Mỗi phút cron đọc thêm 1 dòng, mỗi lần gửi ghi thêm 1 dòng. Web chạy trên PC, không tốn Cloudflare.
