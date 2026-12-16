# App iOS 1.0: sửa cho Apple duyệt + đăng nhập nhiều cách

Ngày 12/12/2026. Tổ app iOS viết. Trạng thái: phần A (chỉ trong app) đã làm trên nhánh `claude/project-thread-avd7td`;
phần S (máy chủ) và B (app nối máy chủ) CHỜ anh duyệt plan qua Đầu não.

## 1. Mục tiêu (lời anh)
- "ok triển khai hết cái còn thiếu sót đi": sửa đủ 9 mục "Phải sửa" trong danh sách kiểm Apple + luật VN.
- "cho nhiều hình thức đăng nhập như tạo tài khoản mới, đăng nhập bằng google, đăng nhập bằng apple".

## 2. Không được đổi
- Tài khoản đang có: giữ nguyên vai trò, quyền, mật khẩu, mã 2 lớp, Face ID.
- Tài khoản MỚI (tự tạo, Apple, Google lần đầu) vào trạng thái **Chờ duyệt**: không thấy bất kỳ con số nào cho tới khi
  chủ hệ thống duyệt trên web, gắn đúng người bên nhân sự và quyền.
- Xoá tài khoản = xoá thật trên máy chủ, có nhật ký. Không xoá đơn, doanh số, hồ sơ nhân sự (dữ liệu công ty).
- Không gộp main, không đụng Cloudflare, không ghi dữ liệu thật khi chưa có anh đồng ý đúng thao tác.

## 3. Hiện trạng
- App: đăng nhập email + mật khẩu (+ mã 2 lớp), QR, duyệt từ máy khác (`ios/Megatech/Megatech/LoginView.swift`, `API.swift:193`).
- Web đã có Google cho trang web: `app/api/auth/google/route.ts` (chỉ khớp email tài khoản có sẵn, không tạo mới).
- Chưa có: đăng ký, Apple, xoá tài khoản, trạng thái Chờ duyệt.

## 4. Phần A: chỉ trong app (ĐÃ LÀM, build 15)
| Bước | Việc | Cách kiểm |
|---|---|---|
| A1 | `Info.plist`: `ITSAppUsesNonExemptEncryption = NO` (chỉ dùng HTTPS của hệ thống) | App Store Connect không hỏi lại mã hoá khi tải build |
| A2 | `PrivacyInfo.xcprivacy`: không theo dõi; dữ liệu thu = email, mã người dùng (để app chạy); UserDefaults lý do CA92.1 | Xcode Archive không cảnh báo thiếu manifest |
| A3 | Tab Thêm → "Xoá tài khoản": mật khẩu + gõ XOA + hỏi lại → `POST /api/auth/delete-account`. Máy chủ chưa có thì báo "chưa có gì bị xoá" | Bấm thử: báo đúng câu khi máy chủ chưa có |
| A4 | Bỏ widget thăm dò khỏi app (không nhúng PlugIns); `ios.yml` đổi kiểm: đỏ nếu app còn PlugIns, bỏ bản thử widget | CI iOS xanh, IPA không có PlugIns |
| A5 | Build 15 (Mac đang dùng 14 cho TestFlight, tránh trùng) | Số build trong IPA = 15 |

## 5. Phần S: máy chủ (Tổ web tổng làm, sau khi anh duyệt)
Mọi route trả JSON, lỗi `{error}` tiếng Việt. App gửi cookie phiên như hiện nay.

| Bước | Route | Nội dung | Tiêu chí xong |
|---|---|---|---|
| S1 | (lib/auth) | Thêm trạng thái tài khoản `cho_duyet`. Tài khoản `cho_duyet`: `/api/auth/me` trả `status:"cho_duyet"`, `pages:[]`; mọi route số liệu trả 403. Tài khoản cũ mặc định `hoat_dong` | Test: tài khoản chờ duyệt gọi `/api/reports/*` bị 403 |
| S2 | `POST /api/auth/signup` | `{name, email, password}` → gửi mã 6 số về email → `POST /api/auth/signup/verify {email, code}` → tạo tài khoản `cho_duyet`, mở phiên. Chặn spam: 5 lần/giờ/IP | Tạo được, chưa thấy số |
| S3 | `POST /api/auth/apple` | `{identityToken, nonce, name?}`: kiểm chữ ký theo khoá công khai Apple, `aud = vn.megatech.tonghoppos`, nonce khớp. Khớp `sub` đã liên kết → vào; email trùng tài khoản có sẵn → chỉ liên kết khi email đã xác minh; chưa có → tạo `cho_duyet`. Ai bật mã 2 lớp vẫn phải nhập mã | Test với token giả ký bằng khoá thử |
| S4 | `GET /api/auth/google/app` + `POST /api/auth/app-exchange` | App mở trang Google bằng ASWebAuthenticationSession; máy chủ xong thì chuyển về `megatech://login?code=<mã dùng 1 lần, 60 giây>`; app đổi mã lấy phiên. Email lạ → tạo `cho_duyet` (khác web hiện nay: web vẫn giữ "không tạo mới") | Mã dùng lại lần 2 bị từ chối |
| S5 | Web: Cài đặt → Người dùng → "Chờ duyệt" | Chỉ chủ hệ thống thấy. Duyệt = chọn người bên nhân sự + vai trò/quyền; Từ chối = xoá tài khoản. Ghi nhật ký | Anh duyệt thử 1 tài khoản ảo trên máy |
| S6 | `POST /api/auth/delete-account` | `{password, confirm:"XOA"}` (tài khoản Apple/Google chưa có mật khẩu: gửi `identityToken` mới thay mật khẩu). Từ chối nếu là chủ hệ thống cuối cùng. Xoá: tài khoản, phiên, thiết bị, mã 2 lớp, passkey, liên kết Apple/Google; thu hồi token Apple (`appleid.apple.com/auth/revoke`). Nhật ký `account.delete` (không ghi email đầy đủ) | Gọi xong đăng nhập lại báo sai |
| S7 | Tài khoản cho người duyệt Apple | Tài khoản cờ `demo`: mọi báo cáo trả bộ số ảo `lib/demo/`, không bao giờ chạm dữ liệu thật. Mật khẩu chỉ điền trong App Store Connect | Đăng nhập tài khoản này thấy số ảo, không tên khách thật |
| S8 | Trang `/privacy` | Điền tên công ty, địa chỉ, email/điện thoại liên hệ, mục xoá tài khoản. Chỗ chưa có thông tin để trống chờ anh | Trang không còn chữ "đang cập nhật" |

## 6. Phần B: app nối máy chủ (sau S)
- B1 Màn "Tạo tài khoản" (tên, email, mật khẩu, mã email).
- B2 Nút "Đăng nhập bằng Apple" (AuthenticationServices; bật quyền Sign in with Apple cho App ID trên Mac).
- B3 Nút "Đăng nhập bằng Google" (ASWebAuthenticationSession, scheme `megatech`).
- B4 Màn "Chờ duyệt": logo + "Tài khoản đang chờ chủ hệ thống duyệt", nút Đăng xuất, nút Xoá tài khoản. Không tab số liệu nào.
- B5 Xoá tài khoản cho người chỉ có Apple/Google.
- Cách kiểm: CI iOS xanh; ảnh từng màn (số ảo) gửi Đầu não; TestFlight build mới cho anh thử.

## 7. Việc trên App Store Connect (Mac làm, anh chỉ bấm khi cần)
- Phát hành **Unlisted** (chỉ ai có link mới tải): gửi đơn xin Apple.
- Nhãn quyền riêng tư: khớp `PrivacyInfo.xcprivacy` (email, mã người dùng; không theo dõi).
- Ghi chú cho người duyệt: tài khoản S7 + giải thích app nội bộ công ty.
- Độ tuổi 4+; mã hoá: không (A1).

## 8. Khoá bí mật mới
- Google: client secret cho luồng S4 (`GOOGLE_CLIENT_SECRET`); Apple: khoá Sign in with Apple (.p8, key id) cho thu hồi token.
- Cất ở `C:\thp\bi-mat` + Drive như luật. Không in ra log, không vào repo.

## 9. Rủi ro và lùi lại
- Người lạ tự tạo tài khoản: không thấy gì vì Chờ duyệt (S1 là chốt chặn, làm và test TRƯỚC S2–S4).
- Xoá nhầm chủ hệ thống: S6 chặn chủ hệ thống cuối cùng.
- Apple từ chối vì app nội bộ: dùng Unlisted; nếu vẫn bị từ chối thì chuyển Apple Business Manager (Custom App).
- Lùi phần A: bỏ commit trên nhánh; build 13 vẫn còn ở Release ios-v1.0.0-13.

## 10. Hợp đồng API app đang gọi (B1–B5 đã code, chờ máy chủ)
- `GET /api/auth/me` thêm: `status` (`"cho_duyet"` | `"hoat_dong"`), `hasPassword` (bool), `providers` (`["apple","google"]`).
- `POST /api/auth/signup {name,email,password}` → `{step:"otp", challengeId, to, minutes}` (hoặc `{step:"done"}`).
- `POST /api/auth/signup/verify {challengeId, code}` → `{step:"done"}` + cookie phiên (tài khoản `cho_duyet`).
- `POST /api/auth/apple {identityToken, nonce, name?, remember}` → như `/api/auth/login` (`done` / `totp` / `otp`). Apple nhận SHA-256 của `nonce`, máy chủ băm `nonce` rồi so với claim `nonce`.
- `GET /api/auth/google/app?remember=1|0` → … → chuyển `megatech://login?code=<1 lần, 60 giây>` hoặc `megatech://login?error=<lời báo>`.
- `POST /api/auth/app-exchange {code}` → như `/api/auth/login`.
- `POST /api/auth/delete-account {confirm:"XOA", password?}` hoặc `{confirm:"XOA", identityToken, nonce}` (chỉ Apple); chỉ Google: không gửi gì thêm, máy chủ nhận nếu phiên đăng nhập trong 10 phút, không thì 401 "Đăng nhập lại bằng Google rồi xoá". Xong trả `{ok:true}` và xoá cookie.
- Route chưa có (404/405) thì app báo "Máy chủ chưa …", không làm gì.
- App bật quyền Sign in with Apple (`ios/Megatech/Megatech.entitlements`): App ID `vn.megatech.tonghoppos` trên tài khoản Apple trả phí phải bật Sign in with Apple (Mac làm khi build TestFlight sau).
