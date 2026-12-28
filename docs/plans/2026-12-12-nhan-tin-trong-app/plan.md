# Nhắn tin trong app MEGATECH: đợt 1 (máy chủ chat)

Anh Vũ duyệt plan tổng 12/12/2026 21h55 ("ok plan nhắn tin", Artifact 1BthvAy2xVjSJByAvhBLYx). File này là plan kỹ thuật đợt 1 phần máy chủ (Tổ web tổng), có **hợp đồng API + sự kiện WebSocket** (mục 6, 7) để Tổ iOS làm màn chat song song.
Nền: nhánh `claude/dang-nhap-nhieu-cach` (87f97734): chat dùng chung tài khoản web tổng; tài khoản Chờ duyệt không vào chat.

## 1. Mục tiêu (lời anh)
- Nhân viên và sếp nhắn tin ngay trong app MEGATECH, đủ như Zalo; giao diện của MEGATECH (xanh lá), không chép hình Zalo.
- Đợt 1: chat 1-1 + nhóm (trưởng nhóm, thêm/bớt người), chữ, emoji, ảnh (tự nén), file ≤ 50 MB, trả lời trích dẫn, thả cảm xúc, thu hồi trong 24 giờ, đã gửi/đã xem, đang soạn, ghim, tìm, tắt thông báo nhóm; danh bạ từ nhân sự web tổng, tự có nhóm theo team; thông báo trên màn khoá + số đỏ.
- Luật Apple 1.2: báo cáo tin, chặn người, chủ hệ thống xử lý báo cáo trên web. Không ai đọc tin riêng người khác, trừ tin bị báo cáo. Nội quy chat đồng ý lần đầu.
- Tin nằm trên PC công ty, không chạm DB web tổng; ảnh/file ở thư mục cấu hình được (sau chuyển ổ NVMe), sao lưu đêm.

## 2. Không được đổi
- Số liệu, cách tính, quyền xem của web tổng. DB web tổng (`THP_DB`) không thêm bảng, không ghi gì cho chat.
- `wrangler*`, `.github/workflows/*`, `migrations/**`, `drizzle/**`: không đụng (chat có SQLite riêng, lược đồ tạo lúc chạy).
- Không thêm gói npm mới (WebSocket và APNs viết bằng `node:http`, `node:http2`, `node:crypto`).
- Không lên web thật khi anh chưa nhắn "PC lên …". Tin thử chỉ gửi tài khoản Admin.

## 3. Hiện trạng
- Web tổng chạy trên PC: `pc/server.ts` (cổng 8787), đường hầm Cloudflare `thp-pc` trỏ `posmegatech.com`.
- Phiên đăng nhập: cookie `thp_session` (`lib/auth/auth.ts` `getSessionUserFromRequest`), tài khoản `status` / `is_demo` (`lib/auth/mfa-gate.ts`, `lib/auth/demo-account.ts`).
- Team: `app_settings` khoá `WEB_TEAMS_KEY` (`lib/teams/web-teams.ts`), tài khoản ↔ hồ sơ nhân sự `user_employee:<id>` / `hr_employees.main_user_id`.
- Chưa có thư viện WebSocket, chưa có gửi APNs.

## 4. Kiến trúc
```
iPhone ──https/wss──► Cloudflare (Free) ──► đường hầm thp-pc ──┬─► posmegatech.com      → web tổng  127.0.0.1:8787
                                                               └─► chat.posmegatech.com → máy chủ chat 127.0.0.1:8795
máy chủ chat ──(nội bộ, khoá CHAT_SHARED_SECRET)──► web tổng /api/chat-noi-bo/* (danh bạ, team, kiểm tài khoản)
máy chủ chat ──HTTP/2──► api.push.apple.com (APNs, khoá .p8)
```
- **Tiến trình riêng** `chat/server.ts` → build `dist/chat/server.js` (`pnpm build:chat`), chạy bằng script PowerShell riêng như web tổng. Web tổng khởi động lại (đổi bản) thì chat **không** rớt.
- **Chọn `chat.posmegatech.com`** (không phải đường `/chat` dưới web tổng): tách hẳn tiến trình và tải, web tổng không phải chuyển tiếp WebSocket. Việc PC: thêm 1 dòng ingress `chat.posmegatech.com → http://127.0.0.1:8795` vào cấu hình đường hầm + 1 CNAME (Cloudflare Free, 0 đồng). WebSocket qua đường hầm Free được.
- **DB riêng**: `CHAT_DB` (mặc định `C:\thp\chat\chat.sqlite`, WAL). **Tệp**: `CHAT_FILES_DIR` (mặc định `C:\thp\chat\tep`), đổi sang ổ NVMe chỉ cần đổi biến và chép thư mục.
- Một tiến trình, giữ kết nối WebSocket trong bộ nhớ (công ty ~60 tài khoản, không cần nhiều máy).

## 5. Xác thực
1. App (đã đăng nhập web tổng) gọi `POST https://posmegatech.com/api/chat/ve` (route mới của web tổng, qua cổng phiên bình thường: Chờ duyệt bị 403, tài khoản dùng thử được vào "phòng thử" riêng, xem 5.4).
   Trả `{ token, expiresAt, chatUrl: "https://chat.posmegatech.com", wsUrl: "wss://chat.posmegatech.com/ws" }`.
2. `token` = `base64url(payload).base64url(HMAC-SHA256(CHAT_SHARED_SECRET, payload))`, payload `{ uid, name, demo, sid (băm phiên), exp }`, hạn **1 giờ**. App lấy vé mới khi còn < 10 phút hoặc khi chat trả 401.
3. Máy chủ chat tự kiểm chữ ký + hạn (không gọi web mỗi lần). Khoá / xoá tài khoản: web gọi `POST chat/noi-bo/thu-hoi {uid}` (kèm khoá) → chat ngắt mọi kết nối của người đó; chậm nhất 1 giờ vé cũng hết hạn.
4. Tài khoản dùng thử (người duyệt Apple, `is_demo`): vào **không gian thử** tách biệt: chỉ thấy danh bạ ảo + nhóm "Team thử" do máy chủ dựng sẵn bằng tên ảo; không thấy và không nhắn được người thật.
5. REST: header `Authorization: Bearer <token>`. WebSocket: `wss://chat.posmegatech.com/ws?token=<token>` (iOS URLSessionWebSocketTask không gửi header tuỳ ý ổn định qua mọi phiên bản; chuỗi truy vấn qua https, máy chủ không ghi log URL).

## 6. Hợp đồng REST (máy chủ chat, JSON, giờ ISO UTC)
Lỗi: `{ error: "<câu tiếng Việt>" }` + mã 400/401/403/404/409/413/429. Mã tin, phòng: chuỗi `c_…`, `m_…` (ULID, sắp theo thời gian).

| Đường | Vào | Ra |
|---|---|---|
| `GET /api/toi` | | `{ uid, name, rulesAccepted: bool, rulesVersion, unreadTotal }` |
| `POST /api/noi-quy` | `{ version }` | `{ ok }` (bắt buộc trước mọi API khác; chưa đồng ý → 403 `{ error, needRules:true }`) |
| `GET /api/danh-ba` | | `{ people:[{ uid, name, title, team, avatarText }], updatedAt }` (người hoạt động, không gồm Chờ duyệt / dùng thử) |
| `GET /api/phong?truoc=<ISO>` | | `{ rooms:[Room], more }` sắp theo tin mới nhất, 50/lần |
| `POST /api/phong/rieng` | `{ uid }` | `Room` (tạo hoặc mở chat 1-1, không trùng) |
| `POST /api/phong/nhom` | `{ name, uids[] }` | `Room` (người tạo là trưởng nhóm; 3–200 người) |
| `PATCH /api/phong/:id` | `{ name?, muted?, pinned? }` | `Room` (đổi tên: trưởng nhóm; muted/pinned: của riêng mình) |
| `POST /api/phong/:id/thanh-vien` | `{ uids[] }` | `Room` (trưởng nhóm thêm) |
| `DELETE /api/phong/:id/thanh-vien/:uid` | | `Room` (trưởng nhóm bớt; tự rời = uid của mình) |
| `POST /api/phong/:id/truong-nhom` | `{ uid }` | `Room` (chuyển trưởng nhóm) |
| `GET /api/phong/:id/tin?truoc=<msgId>&sau=<msgId>` | | `{ messages:[Message], more }` 50/lần |
| `POST /api/phong/:id/tin` | `{ clientId, text?, fileId?, replyTo? }` | `Message` (trùng `clientId` → trả tin cũ, không nhân đôi) |
| `POST /api/tin/:id/cam-xuc` | `{ emoji }` (1 trong 👍❤️😂😮😢😡, rỗng = bỏ) | `Message` |
| `POST /api/tin/:id/thu-hoi` | | `Message` (`recalled:true`; chỉ người gửi, trong 24 giờ) |
| `POST /api/tin/:id/ghim` · `DELETE …/ghim` | | `Room` (tối đa 3 tin ghim/phòng; ai trong phòng cũng ghim được) |
| `POST /api/phong/:id/da-xem` | `{ msgId }` | `{ ok }` |
| `GET /api/tim?q=&phong=` | | `{ messages:[Message + roomId] }` (chỉ phòng mình đang ở, 50 kết quả) |
| `POST /api/tep` (multipart: `file`, `kind`=`anh`\|`tep`, `thumb`? cho ảnh) | | `{ fileId, name, size, mime, width?, height? }` |
| `GET /tep/:fileId` · `GET /tep/:fileId/nho` | | tệp gốc / ảnh nhỏ (chỉ người trong phòng chứa tin có tệp; Bearer) |
| `POST /api/bao-cao` | `{ msgId, reason }` | `{ ok }` |
| `POST /api/chan/:uid` · `DELETE /api/chan/:uid` · `GET /api/chan` | | `{ blocked:[uid] }` |
| `POST /api/thiet-bi` | `{ apnsToken, env:"prod"\|"sandbox", bundle:"vn.megatech.tonghoppos"\|"vn.megatech.tonghoppos.test" }` | `{ ok }` (bundle = Bundle ID bản app; bản thử "M Test" gửi `.test` + `sandbox`; thiếu bundle = bản chính) · `DELETE /api/thiet-bi/:apnsToken` khi đăng xuất |

`Room` = `{ id, kind:"rieng"|"nhom"|"team", name, members:[{ uid, name, role:"truong"|"thanh-vien" }], lastMessage?: Message, unread, muted, pinned, pinnedMessages:[Message], readUpTo: { [uid]: msgId } }`
`Message` = `{ id, roomId, clientId, from:{ uid, name }, at, text?, file?:{ fileId, name, size, mime, width?, height? }, replyTo?:{ id, from, text?, fileName? }, reactions:{ [emoji]: uid[] }, recalled, editedAt?, links?:[{ url, muc:"quen"|"la" }], moderation?:"cho-kiem"|"chan" }` (mục 9a)
- Chat 1-1 với người đã chặn mình / mình chặn: gửi trả 403 "Không gửi được tin cho người này."
- Nhóm theo team (`kind:"team"`): máy chủ tự tạo và tự cập nhật thành viên từ team web tổng (mỗi 10 phút + khi web báo đổi); trưởng nhóm = Leader/Mentor của team; không tự rời được nhóm team (chỉ tắt thông báo).
- Giới hạn: ảnh ≤ 5 MB **sau khi app đã nén** (app nén cạnh dài 1600 px, JPEG ~0,7, kèm ảnh nhỏ 320 px); tệp ≤ 50 MB; tin chữ ≤ 4.000 ký tự; 30 tin / 10 giây / người (quá → 429).

## 7. Sự kiện WebSocket
Khung chữ JSON `{ "t": "<loại>", ... }`. Máy chủ gửi `ping` mỗi 25 giây (khung ping chuẩn), không có pong 60 giây thì ngắt. Mất kết nối: app nối lại (chờ 1, 2, 5, 10, 30 giây), rồi gọi `GET /api/phong` + `GET …/tin?sau=<tin cuối đã có>` để lấp tin lỡ.

App → máy chủ:
| `t` | Trường | Ý nghĩa |
|---|---|---|
| `dang-soan` | `roomId` | đang soạn (app gửi tối đa 1 lần / 3 giây) |
| `da-xem` | `roomId, msgId` | như REST `da-xem` |
| `gui` | `roomId, clientId, text?, fileId?, replyTo?` | gửi tin (tương đương REST; trả `da-nhan`) |

Máy chủ → app:
| `t` | Trường | Ý nghĩa |
|---|---|---|
| `xin-chao` | `uid, unreadTotal` | kết nối xong |
| `da-nhan` | `clientId, message` | tin của mình đã lưu (= "Đã gửi") |
| `tin` | `message` | tin mới trong phòng mình ở |
| `tin-doi` | `message` | cảm xúc / thu hồi / sửa |
| `dang-soan` | `roomId, uid, name` | người khác đang soạn (app tự ẩn sau 5 giây) |
| `da-xem` | `roomId, uid, msgId` | người khác đã xem tới tin này (= "Đã xem") |
| `phong` | `room` | phòng mới / đổi tên / thêm bớt người / ghim |
| `roi-phong` | `roomId` | mình bị bớt khỏi nhóm |
| `het-ve` | | vé hết hạn: lấy vé mới rồi nối lại |
| `loi` | `error, clientId?` | lỗi của một lệnh gửi |

## 8. Thông báo màn khoá (APNs)
- HTTP/2 tới `api.push.apple.com` (`api.sandbox.push.apple.com` khi thiết bị đăng ký `env:"sandbox"`), xác thực bằng JWT ES256 từ khoá `.p8`; topic = `bundle` thiết bị đã đăng ký: `vn.megatech.tonghoppos` (bản chính) hoặc `vn.megatech.tonghoppos.test` (bản thử "M Test", Đầu não 12/12). Một khoá .p8 dùng được cho cả hai.
- Biến: `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_KEY_FILE` (đường dẫn file .p8 trong `C:\thp\bi-mat`). Khoá anh tạo sau trên Apple Developer; chưa có thì chat vẫn chạy, chỉ không đổ thông báo.
- Gửi khi người nhận **không có kết nối WebSocket nào đang mở** và phòng không tắt thông báo. Nội dung: tiêu đề = tên phòng (1-1: tên người gửi), thân = `Tên: tin` (ảnh: "đã gửi 1 ảnh", tệp: "đã gửi 1 tệp"), `badge` = tổng tin chưa xem, `thread-id` = roomId, dữ liệu thêm `{ roomId, msgId }`.
- Apple trả 410 / `BadDeviceToken` → xoá token đó.

## 9. Luật Apple 1.2, nội quy, quyền riêng tư
- **Nội quy chat** (`rulesVersion` = "2026-12-12"): app hiện lần đầu, bấm Đồng ý mới vào; đổi nội quy thì tăng version và hỏi lại. Nội dung: chat công việc, cấm nội dung xấu, công ty lưu tin trên máy chủ công ty, không ai đọc tin riêng trừ tin bị báo cáo; thời hạn lưu chờ anh chốt (mặc định giữ tới khi người dùng thu hồi hoặc tài khoản bị xoá).
- **Báo cáo tin**: lưu bản chép tin bị báo cáo (chữ + tệp) + 5 tin trước/sau trong phòng đó. Chủ hệ thống xử lý trên web tổng: Cài đặt → Tài khoản → **Báo cáo tin nhắn** (đợt 1 làm ở web tổng, đọc qua `GET chat/noi-bo/bao-cao` kèm khoá): Bỏ qua / Xoá tin / Khoá chat người gửi N ngày. Chỉ ở đây chủ hệ thống thấy nội dung tin của người khác, và chỉ phần bị báo cáo; mỗi lần mở ghi nhật ký web tổng.
- **Chặn người**: người bị chặn không nhắn 1-1 được, tin của họ trong nhóm vẫn hiện nhưng app thu gọn "Tin của người bạn đã chặn".
- **Chữ không lọc** (anh 12/12 22h23: "chat thì thoải mái, sợ ảnh và link thôi"): bỏ danh sách từ cấm. Kiểm duyệt ảnh, link, tệp ở mục 9a.
- Xoá tài khoản (web tổng S6): web gọi `chat/noi-bo/xoa-nguoi {uid}` → xoá thiết bị, chặn, thành viên phòng; tin đã gửi trong nhóm hiện "Tài khoản đã xoá".
- Mã hoá: đường truyền https/wss; ổ lưu: bật BitLocker ổ chứa `C:\thp\chat` (việc PC, hỏi anh trước vì liên quan khởi động máy).

## 9a. Kiểm duyệt ảnh, link, tệp (anh 12/12/2026 22h23, máy quét chạy trên PC, 0 đồng)
**Ảnh / video**
- Quét lúc tải lên (`POST /api/tep`), trước khi tin tới người nhận. Máy quét là tiến trình riêng trên PC: `scripts/pc/quet-anh/` (Python + ONNX Runtime CPU, 1 luồng, tải mô hình 1 lần lúc khởi động: NudeNet 320n cho khoả thân/khiêu dâm; CLIP ViT-B/32 hỏi theo nhãn (zero-shot) cho máu me, bạo lực, vũ khí, so với nhóm nhãn "bình thường" của công ty: trại lợn/gà, ao cá, bao cám, thịt ở chợ, dao bếp, ảnh màn hình, hoá đơn). Ảnh không ra khỏi PC. Máy chủ chat gọi `POST http://127.0.0.1:8797/quet` (thân = byte ảnh), nhận `{ scores: { khieu_dam, mau_me, bao_luc, vu_khi } }` (0–1). Đổi sang mô hình khác chỉ cần giữ hợp đồng này.
- Ngưỡng (cài ở `CHAT_SCAN_THRESHOLDS`, mặc định): điểm ≥ 0,85 = **chắc chắn xấu**; 0,4–0,85 = **không chắc**; < 0,4 = sạch (thận trọng: không chắc thì vào hàng chờ). Thiếu điểm nào cũng coi là không chắc.
- Chắc chắn xấu → tin bị chặn: người nhận không thấy gì, người gửi thấy "Ảnh bị chặn" (`Message.moderation = "chan"`). Băm SHA-256 ảnh vào danh sách chặn: tải lại / chuyển tiếp đúng ảnh đó bị chặn ngay lúc tải lên.
- Không chắc → người nhận thấy ô mờ "Đang chờ kiểm" (`moderation = "cho-kiem"`; `/tep` trả 423 cho người khác người gửi), vào hàng chờ chủ hệ thống ở Cài đặt → Tài khoản → Báo cáo tin nhắn → **Ảnh chờ kiểm**: Cho qua (gỡ mờ, phát `tin-doi`) / Chặn (như chắc chắn xấu).
- Máy quét không chạy / lỗi → coi như không chắc (vào hàng chờ), không cho lọt.
- Video: app gửi kèm ảnh khung đầu (`thumb`); quét ảnh khung đó; không có khung → chờ kiểm.
- Bị chặn ảnh 3 lần trong một ngày (giờ VN) → tự khoá gửi ảnh/video; chủ hệ thống mở ở cùng trang. Gửi khi đang khoá → 403 "Tài khoản đang bị khoá gửi ảnh."
- RAM/CPU ước tính: máy quét ~500–700 MB RAM (đỉnh lúc khởi động ~900 MB; PC 16 GB đang dùng ~12 GB nên vẫn còn chỗ), ~0,3–0,6 giây/ảnh trên 1 nhân CPU; ~60 người, vài trăm ảnh/ngày → vài phút CPU/ngày. Máy chủ chat chỉ gửi 1 ảnh một lúc sang máy quét. Ưu tiên thấp (BelowNormal). Chạy: `scripts/pc/chay-quet-anh.ps1` (lần đầu `-CaiDat`: cài onnxruntime, tokenizers, numpy, pillow bằng pip và tải ~600 MB mô hình bằng `tai_mo_hinh.py`).
- Máy quét tắt → trang Báo cáo tin nhắn hiện "Máy quét ảnh đang tắt"; người gửi thấy ảnh của mình kèm nhãn "Ảnh đang chờ kiểm" (app đọc `moderation = "cho-kiem"` trên tin của chính mình).
- Ảnh vật nuôi cho qua (anh 13/12 00h58): CLIP chỉ tính máu me, thương tích, bạo lực trên NGƯỜI. Có nhóm nhãn đối chứng vật nuôi (lợn, gà, vịt, cá, tôm, bò bệnh, mổ khám, xác vật nuôi, thịt ở chợ/lò mổ); điểm vật nuôi cao hơn điểm máu me thì máu me và bạo lực = 0. Khiêu dâm, vũ khí không đổi. Test: `python -m unittest discover scripts/pc/quet-anh`. Ngưỡng chỉnh ở `CHAT_SCAN_THRESHOLDS` mà không cần build lại.
- Hợp đồng cho app iOS: tin của mình có `moderation:"cho-kiem"` → hiện ảnh kèm nhãn "Ảnh đang chờ kiểm"; `"chan"` → ô "Ảnh bị chặn". Tin người khác `"cho-kiem"` → ô mờ "Đang chờ kiểm" (không tải ảnh, `/tep` trả 423). Tải lên trả 422 "Ảnh bị chặn" (ảnh trùng băm đã chặn), 403 khi đang khoá gửi ảnh, 400 với đuôi bị cấm / zip có mật khẩu / link rút gọn. Khi chủ hệ thống quyết, WS phát `tin-doi` với tin mới.
- Bằng chứng: tin/ảnh bị chặn hoặc bị báo cáo giữ 1 năm rồi job đêm xoá.

**Link** (kiểm lúc gửi, `Message.links = [{ url, muc: "quen"|"la" }]`)
- Danh sách quen (bấm bình thường): posmegatech.com, pancake.vn/pages.fm, drive/docs.google.com, facebook.com/fb.com/messenger.com, zalo.me/zalo.vn, shopee.vn, tiktok.com, youtube.com, apple.com; thêm bằng `CHAT_LINK_ALLOW` (cách nhau dấu phẩy).
- Link lạ → app hiện cảnh báo vàng, phải bấm xác nhận mới mở.
- Link rút gọn (bit.ly, tinyurl.com, t.co, goo.gl, is.gd, cutt.ly, shorturl.at, rb.gy, ow.ly, s.id, v.gd, tiny.cc, rebrand.ly...) → chặn hẳn, 400 "Không gửi được link rút gọn, dán link gốc.".
- Link độc theo Google Safe Browsing → chặn hẳn. Khoá `SAFE_BROWSING_API_KEY` (miễn phí, biến môi trường, cất `C:\thp\bi-mat` + Drive); chưa có khoá thì bỏ qua bước này. Chỉ gửi địa chỉ link sang Google, không gửi nội dung tin.

**Tệp**: chặn đuôi .apk .exe .ipa .bat .cmd .msi .scr .js .vbs (cả khi viết hoa / đuôi kép); chặn .zip có mật khẩu (đọc cờ mã hoá trong đầu tệp zip). .rar/.7z có mật khẩu đợt 1 chưa đọc được (không có thư viện) → chặn luôn .rar/.7z có mật khẩu khi nhận ra đầu tệp mã hoá, còn lại cho qua.

**Bằng chứng**: tin bị chặn, ảnh chờ kiểm, tin bị báo cáo giữ 1 năm (kể cả khi người gửi thu hồi); dọn đêm sau 365 ngày.

## 10. Lưu trữ, sao lưu, ổ đĩa
- Bảng SQLite (`chat/schema.ts`, tạo lúc chạy): `rooms`, `room_members (room_id, uid, role, muted, pinned, read_up_to, joined_at)`, `messages (id, room_id, client_id UNIQUE theo người gửi, from_uid, at, text, file_id, reply_to, recalled_at)`, `reactions (msg_id, uid, emoji)`, `pins`, `files (id, owner_uid, name, mime, size, path, thumb_path, width, height, at)`, `devices (token, uid, env, at)`, `blocks`, `reports`, `rules_accepts`, `bad_words`, chỉ mục `messages(room_id, id)`. Tìm tin: bảng FTS5 `messages_fts` (có sẵn trong SQLite của Node).
- Tệp lưu `CHAT_FILES_DIR/yyyy/mm/<fileId>` (tên gốc chỉ ở DB). Dọn tệp mồ côi (tải lên mà không gửi) sau 24 giờ.
- Sao lưu đêm 2h30 (ngoài giờ báo cáo): `VACUUM INTO` DB chat + chép tệp mới trong ngày vào thư mục sao lưu, rồi cùng đường lên Drive với sao lưu đêm hiện có.
- Ước dung lượng: 2–5 GB/tháng nếu cả công ty dùng (ảnh đã nén). Báo đỏ ở trang Hệ thống khi ổ chứa `CHAT_FILES_DIR` còn < 10 GB.

## 11. Chi phí
- Tiền: 0 đồng (APNs miễn phí, Cloudflare Free, PC). D1/Cloudflare: không dùng.
- DB web tổng: chỉ **đọc** danh bạ/team qua `/api/chat-noi-bo/*` mỗi 10 phút (~60 dòng users + 1 dòng team), không ghi.
- RAM PC: +200–400 MB.

## 12. Các bước (mỗi bước 1 commit, đủ 4 lệnh kiểm; logic thuần ở `chat/lib/*.ts` có test node:test)
| Bước | Việc | Xong khi | Cách kiểm |
|---|---|---|---|
| C1 | `chat/ws.ts`: máy chủ WebSocket tối giản (bắt tay RFC 6455, khung chữ, ping/pong, đóng, giới hạn khung 64 KB) | 2 kết nối nhắn qua lại | test node:test với client WebSocket có sẵn trong Node 22 |
| C2 | `chat/schema.ts` + `chat/lib/kho.ts`: bảng, phòng 1-1 không trùng, nhóm, thành viên, trưởng nhóm, tin, clientId chống trùng, đã xem, chưa xem | test lib đạt | test |
| C3 | Vé chat: web tổng `POST /api/chat/ve` + `lib/chat/ve.ts` (ký) và `chat/lib/ve.ts` (kiểm); `/api/chat-noi-bo/danh-ba` (khoá chung, ngoài cổng phiên, không trả trường nhạy cảm) | Chờ duyệt bị 403, vé sai/hết hạn 401 | test |
| C4 | REST mục 6 + sự kiện mục 7 trong `chat/server.ts` | luồng gửi/nhận/đã xem/đang soạn chạy 2 client | test tích hợp chạy máy chủ thật trên cổng ngẫu nhiên |
| C5 | Tệp: tải lên multipart (tự đọc, không gói mới), giới hạn cỡ, ảnh nhỏ, quyền tải | tệp 50 MB qua, 51 MB bị 413 | test |
| C6 | Cảm xúc, thu hồi 24 giờ, ghim, tìm (FTS5), tắt thông báo | test lib | test |
| C7 | Nhóm theo team tự dựng / cập nhật từ web | đổi team web → thành viên nhóm đổi | test |
| C8 | APNs (`chat/lib/apns.ts`: JWT ES256 + HTTP/2), badge, bỏ token chết | gửi tới máy chủ APNs giả trong test | test; thử thật khi anh có khoá .p8 |
| C9 | Luật 1.2: nội quy, báo cáo, chặn, từ cấm; trang web tổng Cài đặt → Báo cáo tin nhắn | chặn/báo cáo/từ cấm đúng như mục 9 | test + ảnh số ảo |
| C10 | `pnpm build:chat`, script PC `scripts/pc/chay-chat.ps1`, sao lưu đêm, dòng ingress đường hầm (tài liệu cho PC) | chạy trên máy với DB ảo | ảnh 2 điện thoại giả lập gửi nhau |

Thứ tự: C1 → C2 → C3 → C4 (Tổ iOS nối được từ đây) → C5 → C6 → C7 → C8 → C9 → C10.

## 13. Kiểm thử
- `pnpm typecheck`, `pnpm test`, `pnpm lint` (không thêm lỗi), `pnpm build`, `pnpm build:pc`, thêm `pnpm build:chat`.
- Test chạy máy chủ chat thật (DB `:memory:`, thư mục tệp tạm), 2–3 client WebSocket giả; không gọi mạng ngoài (APNs giả).
- Ảnh gửi Đầu não: dữ liệu ảo, tên ảo.

## 14. Rủi ro và lùi lại
- WebSocket tự viết sai chuẩn → test với client WebSocket chuẩn của Node 22 (undici) và thử iOS thật trước khi mời cả công ty.
- PC tắt / mất mạng: chat dừng; app giữ tin chờ gửi (clientId chống nhân đôi khi gửi lại).
- Ổ đầy: chặn tải tệp khi ổ còn < 2 GB, báo đỏ từ < 10 GB.
- Lùi lại: tắt tiến trình chat và bỏ dòng ingress; web tổng không đổi gì ngoài 3 route `/api/chat/ve`, `/api/chat-noi-bo/*` và trang Báo cáo tin nhắn (gỡ bằng revert commit).

## 15. Việc cần anh / PC
- Anh: tạo khoá APNs (.p8) khi tổ gửi hướng dẫn; chốt thời hạn lưu tin (mặc định ở mục 9).
- PC (qua Đầu não): thêm ingress `chat.posmegatech.com` + CNAME; đặt `CHAT_SHARED_SECRET` (khoá mới: cất `C:\thp\bi-mat` + Drive) cho cả web tổng và chat; chạy `chay-chat.ps1` khi anh cho lên.

## 16. Đã làm (nhánh `claude/nhan-tin-trong-app`)
- Máy chủ chat: `chat/ws.ts` (C1), `chat/schema.ts` + `chat/lib/kho.ts` (C2, C6, C7, C9), `chat/lib/multipart.ts` (C5), `chat/lib/apns.ts` (C8), `chat/app.ts` (C4: REST + WS + đường nội bộ `/noi-bo/*` chỉ nhận từ 127.0.0.1 kèm khoá), `chat/server.ts` + `vite.config.chat.ts` + `scripts/pc/chay-chat.ps1` (C10). Việc PC: [pc.md](pc.md).
- Web tổng: `lib/chat/ve.ts` (vé), `lib/chat/danh-ba.ts` (danh bạ + team + từ cấm), `lib/chat/noi-bo.ts`; route `POST /api/chat/ve`, `GET /api/chat-noi-bo/danh-ba` (khoá, ngoài cổng phiên), `/api/chat/bao-cao`, `/api/chat/tu-cam` (chủ hệ thống, có nhật ký); khoá / xoá tài khoản báo chat ngắt kết nối; Cài đặt → Tài khoản → Báo cáo tin nhắn (`app/chat-reports.tsx`).
- Đường nội bộ thêm: `GET /noi-bo/tinh-trang` (số người, phòng, tin, ổ trống, lần kéo danh bạ gần nhất) cho trang Hệ thống sau này.
- Test: `tests/chat-ws.test.ts`, `tests/chat-kho.test.ts`, `tests/chat-may-chu.test.ts` (máy chủ thật trên cổng ngẫu nhiên, 2 client WebSocket, tệp 50/51 MB, APNs giả HTTP/2).
