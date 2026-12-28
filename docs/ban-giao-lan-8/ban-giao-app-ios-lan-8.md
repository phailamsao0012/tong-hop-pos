# Bàn Giao Sửa App iPhone — Lần 8 (19/12/2026)

## 1. Thông tin nhánh nộp & bản dựng đi kèm

| Hạng mục | Giá trị |
|---|---|
| Nhánh nền | `codex/ios-app-lan-7`, commit **`1233a22d`** (**Build `19`**) |
| Nhánh app nộp | **`codex/ios-app-lan-8`** |
| Phạm vi mã nguồn đã sửa | Chỉ sửa trong **`ios/**`** (`29` tệp trong `ios/Megatech/`, `0` tệp máy chủ/web, `0` `drizzle/`, `0` `wrangler*`, `0` `.github/`) + tài liệu bàn giao `docs/ban-giao-lan-8/**` |
| Phiên bản & Build app | `1.0.0` · **Build `20`** (`CURRENT_PROJECT_VERSION = 20` đồng bộ cả `Megatech` và `MegatechWidget`, Debug & Release) |
| Máy chủ đi kèm | Nhánh `codex/server-ios-lan-6`, commit **`324038c8`** (giữ nguyên, không sửa máy chủ ở lần 8) |
| Giữ nguyên các mục đã đạt | Toàn bộ các mục đã đạt ở lần 5–7 (`A1–A5`, `B1–B8`, `D1`, `D2`, `E`, `#1–#11`, `Q8`) giữ nguyên 100% |
| C1 (`Q1`) & C2 (`S15` máy chủ) | Giữ nguyên chưa làm, chờ duyệt |

---

## 2. Quy chuẩn trung thực về ảnh bàn giao

- **Ảnh đơn nguyên màn, không ghép, không cắt:** Toàn bộ **19 tệp PNG** trong `docs/ban-giao-lan-8/anh/` là ảnh nguyên màn hình xuất trực tiếp từ `xcrun simctl io screenshot` trên máy ảo `iPhone Air`, kích thước đúng **`1260×2736` px** (đã kiểm từng tệp bằng `sips -g pixelWidth -g pixelHeight`).
- **Phân định nhãn bản dựng đúng sự thật 100%:**
  - **14 ảnh kiểm `G1`, `G2` và `Build 20`** chụp trực tiếp từ gói **`Release · Build 20`** (`Release-iphonesimulator/Megatech.app`, **không Demo**, gọi HTTP thật vào máy chủ giả cục bộ `127.0.0.1:18920`).
  - **5 ảnh kiểm `G3`** (sửa 4 lỗi dữ liệu số ảo còn lại ở chế độ Demo) chụp từ gói **`Debug · Demo · Build 20`** (`Debug-iphonesimulator/Megatech.app`), vì toàn bộ `DemoMode.swift` chỉ biên dịch trong `#if DEBUG`.
- **Sạch dữ liệu nhạy cảm:** Không có số thật, tên khách thật, số điện thoại đầy đủ, email tên miền công ty, khoá bí mật hay đường dẫn máy cá nhân trong mã nguồn và ảnh chụp.

---

## 3. Bảng tổng hợp kết quả sửa Lần 8

| Mã | Nội dung yêu cầu | Chỗ sửa chính | Tự chấm |
|---|---|---|---|
| **G1.1** | Viết một hàm dùng chung quyết định "đường mới chưa có" (`404`, `3xx` / đổi đường dẫn cuối sau chuyển hướng, `Content-Type` không phải JSON, lỗi giải mã JSON trên đường có khai dự phòng) và thay cho mọi chỗ `where err.status == 404` | `API.swift:146-167` (`API.isEndpointUnavailable(_:allowMethodNotAllowed:)`), `API.swift:129-144` (`API.isJSONContentType`), `API.swift:281-394` (`request(..., hasFallback:)`) + thay tại toàn bộ **23 điểm gọi** trên toàn app | **Đạt** |
| **G1.2** | Không tự đi theo chuyển hướng HTTP cho các request API để bắt chính xác mã `3xx` | `API.swift:100-124` (`NoRedirectSessionDelegate` trả `completionHandler(nil)` gắn cho cả `API.session` và `API.memoryOnlySession`) | **Đạt** |
| **G1.3** | Phân biệt rõ "đường mới chưa có" với **hết phiên**: nếu đường cũ cũng bị đẩy về `/login` hoặc trả `401` thì đưa về màn đăng nhập, không hiện `"Không tải được"` | `API.swift:292-360` & `API.swift:415-433` (`confirmSessionExpired` + phát `API.sessionExpired` đưa `AuthModel` về `LoginView` kèm thông báo `"Phiên đã hết hạn, nhập mật khẩu một lần."`; tuyệt đối không đăng xuất nhầm khi chỉ đường mới `/api/app/*` bị đẩy về `/login` mà phiên vẫn sống) | **Đạt** |
| **G1.4** | Thẻ lỗi nói rõ lý do thật (mạng chậm / không có quyền / hết phiên / máy chủ chưa hỗ trợ / mất mạng / quá giới hạn / dữ liệu không hợp lệ), không gom vào `"Không tải được"` | `Kit.swift:990-1037` (`LoadError.text(_:)` đọc `API.FailureReason`, `URLError`, `DecodingError` và thông điệp máy chủ) | **Đạt** |
| **G1.5** | Tự kiểm bắt buộc trên máy chủ giả cục bộ (**không Demo**, bản `Release · Build 20`) với 4 kiểu trả lời `(a) 404`, `(b) 307 -> /login`, `(c) HTML 200`, `(d) JSON đúng` cho `/api/app/van-don-s3` và `/api/app/khach-chi-tiet` (+ kịch bản `(e)` hết phiên thật) | Đã chạy đủ 5 kịch bản trên `Release · Build 20`, ghi đầy đủ log HTTP và nộp đủ ảnh 4 trường hợp cho Vận đơn, 4 trường hợp cho Hồ sơ khách, và ảnh tự quay về màn Đăng nhập khi hết phiên | **Đạt** |
| **G2.1** | Bỏ hẳn chấm xanh và chữ `"Vừa mới truy cập"` ghi cứng ở Chat 1-1; ẩn dòng phụ dưới tên khi chưa có dữ liệu trạng thái thật | `Chat/ChatRoom.swift:579-612` (`headerSubtitle` bỏ nhánh `else` ghi cứng; khi `store.peerPresence(in: room) == nil` thì ẩn hoàn toàn dòng phụ) | **Đạt** |
| **G2.2** | Đọc `online` (`Bool?`) và `lastSeenAt` (ISO 8601) từ phòng/thành viên/danh bạ & sự kiện WebSocket: `online == true` hoặc `lastSeenAt <= 5 phút` hiện chấm xanh + `"Đang hoạt động"`; quá 5 phút hiện không chấm + `"Truy cập X phút trước"` / `"X giờ trước"` / `"hôm qua"` / `"dd/MM"`; thiếu cả 2 thì ẩn | `WidgetShared/Format.swift:413-448` (`Fmt.chatPresence`), `Chat/ChatLive.swift:31-69` (`Wire.Person`, `Wire.Member`, `Wire.Room`), `Chat/ChatModels.swift:591-616` & `1076-1091` (`peerPresence`, `isPersonOnline`, sự kiện WS `"trang-thai"` / `"presence"`) | **Đạt** |
| **G2.3** | Soát toàn app các chữ/chấm trạng thái ghi cứng tương tự (đang gõ, đã xem, chấm xanh danh sách chat & danh bạ, nhóm) và liệt kê đầy đủ trong bàn giao | Đã bỏ `showOnline: true` ghi cứng ở `Chat/ChatList.swift:692` và `Chat/ChatExtras.swift:85` (nối vào `store.isPersonOnline`); lập bảng kiểm toán đầy đủ ở Mục 5.2 | **Đạt** |
| **G3.1** | Giờ hẹn gọi lại trong Demo luôn ở tương lai so với giờ máy | `DemoMode.swift:281-312` (`futureCallbackSlots(anchor:now:)` neo các mốc hẹn ở tương lai gần của đồng hồ máy; vượt cuối ngày tự lùi sang sáng hôm sau) | **Đạt** |
| **G3.2** | Mọi khách Demo có hẹn gọi lại còn hiệu lực trong hồ sơ đều nằm trong danh sách `Hẹn gọi lại` | `DemoMode.swift:815-821` (đổi cuộc gọi lịch sử đã xong của `Khách Mẫu Tây Ninh 14` sang kết quả `nghe`, không để treo `hen_goi_lai` mồ côi) + `DemoMode.swift:1653-1677` & `CskhHubView.swift:271-298` (gộp cuộc gọi `hen_goi_lai` vừa lưu trong phiên vào danh sách `Hẹn gọi lại`) | **Đạt** |
| **G3.3** | Tin nhắn CSKH Demo không đếm cuộc gọi của tài khoản chủ (`owner-demo` / `NV100`) vào số cuộc gọi của nhân viên CSKH | `DemoMode.swift:357-366` (lọc bỏ `owner-demo` và mã `NV100` trong `zbsAlertSnapshot()`) + `Chat/ChatModels.swift:741-753` (`refreshDemoSnapshotMessagesIfNeeded()`) | **Đạt** |
| **G3.4** | Thống nhất tổng số Marketing Demo giữa các màn cho cùng một kỳ | `DemoMode.swift:1158-1275` & `2248-2352` (tính từ cùng nguồn đơn của các marketer `NV177, NV011, NV121, NV015`, khớp chi phí quảng cáo và số ĐT từng ngày/tháng) + `MarketingView.swift:86-98` & `287-332` (tách `monthPeopleData` riêng cho thẻ `KPI doanh số theo người · Tháng MM/YYYY` để không trộn số kỳ 1N/7N vào bảng KPI tháng) | **Đạt** |

---

## 4. Chi tiết mục G1 — Hạ bậc `/api/app/*`, chặn tự chuyển hướng & phân biệt hết phiên

### 4.1 Kết quả tự kiểm bắt buộc trên máy chủ giả cục bộ (`Release · Build 20`, không Demo)

Chạy trực tiếp gói **`Release-iphonesimulator/Megatech.app` (`Release · Build 20`)** nối vào máy chủ HTTP giả cục bộ `http://127.0.0.1:18920` với phiên hợp lệ (`GET /api/auth/me -> 200`), lần lượt đổi 4 chế độ trả lời cho các đường mới `/api/app/*` (trong đó có `/api/app/van-don-s3` và `/api/app/khach-chi-tiet`) cùng chế độ thứ 5 kiểm tra hết phiên thật:

- **Dữ liệu đặt trên máy chủ giả để phân biệt bằng mắt trên ảnh chụp:**
  - **Đường cũ dự phòng** (`/api/reports/van-don-carriers`, `/api/reports/chuyen-hom-nay`, `/api/reports/van-don`, `/api/reports/customers/detail`): Vận đơn tháng **`215` đơn · `333,5 tr`**, hôm nay **`29` đơn** (`VTP 12 · SPX 8 · J&T 5 · GHN 3 · GHTK 1`); Hồ sơ `Đại lý Nông nghiệp An Phú` **`2,96 tr` · Đơn tạo/chốt `5 / 5`** (`#MT88190`).
  - **Đường mới `/api/app/*`** (`/api/app/van-don-s3`, `/api/app/khach-chi-tiet`): Vận đơn tháng **`248` đơn · `386,4 tr`**, hôm nay **`34` đơn** (`VTP 14 · SPX 9 · J&T 6 · GHN 3 · GHTK 2`); Hồ sơ `Đại lý Nông nghiệp An Phú` **`3,10 tr` · Đơn tạo/chốt `6 / 6`** (`#MT88201` + thẻ `Nhật ký cuộc gọi CSKH`).

| Trường hợp | Phản hồi của `/api/app/van-don-s3` & `/api/app/khach-chi-tiet` | Hành vi thực tế của app (`Release · Build 20`) | Kết quả |
|---|---|---|---|
| **(a) `404`** | `HTTP 404 Not Found` | `API.isEndpointUnavailable` trả `true` -> tự lùi về 3 đường cũ Vận đơn (`215` đơn, `333,5 tr`, hôm nay `29` đơn) và đường cũ `/api/reports/customers/detail` (`5 / 5`, `2,96 tr`) | **Đạt** |
| **(b) `307 -> /login`** | `HTTP 307 Temporary Redirect` (`Location: /login`) | `NoRedirectSessionDelegate` chặn không đi theo `/login`, `API.request` ghi nhận `.redirected(status: 307, location: "/login")`, `API.isEndpointUnavailable` trả `true` -> tự lùi về đường cũ và hiển thị đủ số (`215` đơn / `5 / 5`), **không** đá văng phiên đăng nhập | **Đạt** |
| **(c) `HTML 200`** | `HTTP 200 OK` (`Content-Type: text/html; charset=utf-8`, trang HTML `/login`) | `API.isJSONContentType` bác bỏ `text/html`, `API.request` ném `.nonJSONContentType("text/html")`, `API.isEndpointUnavailable` trả `true` -> tự lùi về đường cũ và hiển thị đủ số (`215` đơn / `5 / 5`) | **Đạt** |
| **(d) `JSON 200`** | `HTTP 200 OK` (`Content-Type: application/json; charset=utf-8`, gói JSON chuẩn) | Dùng trực tiếp dữ liệu mới (`248` đơn · `386,4 tr`, hôm nay `34` đơn; Hồ sơ khách `6 / 6` kèm nhật ký cuộc gọi), **`0` lượt gọi** đường cũ | **Đạt** |
| **(e) Hết phiên thật (`G1.3`)** | Đường mới trả `307 -> /login` **và** các đường cũ `/api/reports/*` cũng trả `307 -> /login` (`GET /api/auth/me -> 401`) | Đường cũ không khai `hasFallback` nhận `307 -> /login` -> phát `API.sessionExpired` -> `AuthModel` đưa người dùng về thẳng màn **Đăng nhập** (`ki***@example.test`), không kẹt thẻ `"Không tải được"` | **Đạt** |

#### Nhật ký HTTP thực tế thu từ máy chủ giả cục bộ

```text
============================================================
CASE: (a) 404 -> fallback to legacy Vận đơn & Hồ sơ khách
  GET /api/auth/me -> 200 (auth-ok)
  GET /api/app/van-don-s3?start=2026-12-01&end=2026-12-19&posIds= -> 404 (new-route-404)
  GET /api/reports/chuyen-hom-nay?posIds=&rateBase=created&returnBase=shipped&success=delivered -> 200 (legacy-chuyen-hom-nay)
  GET /api/reports/van-don-carriers?start=2026-12-01&end=2026-12-19&posIds=&rateBase=created&returnBase=shipped&success=delivered -> 200 (legacy-van-don-carriers)
  GET /api/reports/van-don?start=2026-12-01&end=2026-12-19&posIds=&rateBase=created&returnBase=shipped&success=delivered -> 200 (legacy-van-don(all))
  GET /api/app/khach-chi-tiet?ref=ref_live_an_phu_01 -> 404 (new-route-404)
  GET /api/reports/customers/detail?ref=ref_live_an_phu_01&rateBase=created&returnBase=shipped&success=delivered -> 200 (legacy-customer-detail-ok)
============================================================
CASE: (b) 307 Location: /login -> blocked redirect, fallback to legacy Vận đơn & Hồ sơ khách
  GET /api/app/van-don-s3?start=2026-12-01&end=2026-12-19&posIds= -> 307 (new-route-307-login)
  GET /api/auth/me -> 200 (auth-ok)
  GET /api/reports/van-don-carriers?start=2026-12-01&end=2026-12-19&posIds=&rateBase=created&returnBase=shipped&success=delivered -> 200 (legacy-van-don-carriers)
  GET /api/reports/van-don?start=2026-12-01&end=2026-12-19&posIds=&rateBase=created&returnBase=shipped&success=delivered -> 200 (legacy-van-don(all))
  GET /api/reports/chuyen-hom-nay?posIds=&rateBase=created&returnBase=shipped&success=delivered -> 200 (legacy-chuyen-hom-nay)
  GET /api/app/khach-chi-tiet?ref=ref_live_an_phu_01 -> 307 (new-route-307-login)
  GET /api/reports/customers/detail?ref=ref_live_an_phu_01&rateBase=created&returnBase=shipped&success=delivered -> 200 (legacy-customer-detail-ok)
============================================================
CASE: (c) 200 Content-Type: text/html -> detected non-JSON, fallback to legacy Vận đơn & Hồ sơ khách
  GET /api/auth/me -> 200 (auth-ok)
  GET /api/app/van-don-s3?start=2026-12-01&end=2026-12-19&posIds= -> 200 (new-route-html-200)
  GET /api/reports/van-don-carriers?start=2026-12-01&end=2026-12-19&posIds=&rateBase=created&returnBase=shipped&success=delivered -> 200 (legacy-van-don-carriers)
  GET /api/reports/chuyen-hom-nay?posIds=&rateBase=created&returnBase=shipped&success=delivered -> 200 (legacy-chuyen-hom-nay)
  GET /api/reports/van-don?start=2026-12-01&end=2026-12-19&posIds=&rateBase=created&returnBase=shipped&success=delivered -> 200 (legacy-van-don(all))
  GET /api/app/khach-chi-tiet?ref=ref_live_an_phu_01 -> 200 (new-route-html-200)
  GET /api/reports/customers/detail?ref=ref_live_an_phu_01&rateBase=created&returnBase=shipped&success=delivered -> 200 (legacy-customer-detail-ok)
============================================================
CASE: (d) 200 application/json -> used new /api/app/van-don-s3 & /api/app/khach-chi-tiet directly (0 legacy calls)
  GET /api/app/van-don-s3?start=2026-12-01&end=2026-12-19&posIds= -> 200 (new-route-json-ok)
  GET /api/auth/me -> 200 (auth-ok)
  GET /api/app/khach-chi-tiet?ref=ref_live_an_phu_01 -> 200 (new-customer-detail-json-ok)
============================================================
CASE: (e) Legacy route also 307 -> /login -> sessionExpired notification -> returned to LoginView
  GET /api/app/van-don-s3?start=2026-12-19&end=2026-12-19&posIds= -> 307 (new-route-307-login)
  GET /api/reports/van-don-carriers?start=2026-12-01&end=2026-12-19&posIds=&rateBase=created&returnBase=shipped&success=delivered -> 307 (legacy-route-307-login-expired)
  GET /api/reports/van-don-carriers?start=2026-12-19&end=2026-12-19&posIds=&rateBase=created&returnBase=shipped&success=delivered -> 307 (legacy-route-307-login-expired)
  GET /api/reports/chuyen-hom-nay?posIds=&rateBase=created&returnBase=shipped&success=delivered -> 307 (legacy-route-307-login-expired)
  GET /api/reports/van-don?start=2026-12-01&end=2026-12-19&posIds=&rateBase=created&returnBase=shipped&success=delivered -> 307 (legacy-route-307-login-expired)
```

---

### 4.2 Ảnh 4 trường hợp cho tab Vận đơn (`Release · Build 20` · `1260×2736`)

| (a) `/api/app/van-don-s3` trả `404` → lùi về đường cũ (`215` đơn · `29` hôm nay) (`Release · Build 20`) | (b) `/api/app/van-don-s3` trả `307 -> /login` → lùi về đường cũ (`215` đơn · `29` hôm nay) (`Release · Build 20`) |
|---|---|
| ![G1a Vận đơn 404](anh/g1-a-vandon-404-fallback-release.png) | ![G1b Vận đơn 307](anh/g1-b-vandon-307-login-fallback-release.png) |

| (c) `/api/app/van-don-s3` trả `200 text/html` → lùi về đường cũ (`215` đơn · `29` hôm nay) (`Release · Build 20`) | (d) `/api/app/van-don-s3` trả `200 JSON` → dùng số mới (`248` đơn · `34` hôm nay) (`Release · Build 20`) |
|---|---|
| ![G1c Vận đơn HTML 200](anh/g1-c-vandon-html200-fallback-release.png) | ![G1d Vận đơn JSON mới](anh/g1-d-vandon-json-moi-release.png) |

---

### 4.3 Ảnh 4 trường hợp cho Hồ sơ khách & kịch bản hết phiên thật (`Release · Build 20` · `1260×2736`)

| (a) `/api/app/khach-chi-tiet` trả `404` → đường cũ `5 / 5` (`Release · Build 20`) | (b) `/api/app/khach-chi-tiet` trả `307 -> /login` → đường cũ `5 / 5` (`Release · Build 20`) |
|---|---|
| ![G1a Khách 404](anh/g1-a-khach-404-fallback-release.png) | ![G1b Khách 307](anh/g1-b-khach-307-login-fallback-release.png) |

| (c) `/api/app/khach-chi-tiet` trả `200 text/html` → đường cũ `5 / 5` (`Release · Build 20`) | (d) `/api/app/khach-chi-tiet` trả `200 JSON` → dữ liệu mới `6 / 6` (`Release · Build 20`) |
|---|---|
| ![G1c Khách HTML 200](anh/g1-c-khach-html200-fallback-release.png) | ![G1d Khách JSON mới](anh/g1-d-khach-json-moi-release.png) |

| (e) Đường cũ cũng `307 -> /login` → phát `sessionExpired` đưa về màn Đăng nhập (`Release · Build 20`) | Chân trang tab Thêm ghi `Phiên bản 1.0.0 (Build 20)` (`Release · Build 20`) |
|---|---|
| ![G1e Hết phiên về Đăng nhập](anh/g1-e-het-phien-ve-dang-nhap-release.png) | ![Build 20 chân trang Release](anh/build-20-them-chan-trang-release.png) |

---

### 4.4 Danh sách đầy đủ mọi chỗ đã đổi sang hàm dùng chung `API.isEndpointUnavailable` (`file:dòng`)

Đã kiểm bằng `grep` trên toàn bộ `ios/`: còn **`0` chỗ** kiểm cứng `status == 404` hoặc `status == 405` bên ngoài định nghĩa `API.isEndpointUnavailable` và bài tự kiểm `DecodeSelfTest.swift`.

| # | Tệp : dòng | Hàm / Màn hình | Đường mới kiểm tra | Hành vi hạ bậc / xử lý khi đường mới chưa mở |
|---|---|---|---|---|
| — | `ios/Megatech/Megatech/API.swift:146` | `API.isEndpointUnavailable(_:allowMethodNotAllowed:)` | *(Định nghĩa hàm dùng chung)* | Trả `true` cho `404` (hoặc `405` khi `allowMethodNotAllowed`), `3xx`, đường dẫn cuối khác đường dẫn gọi, `Content-Type` không phải JSON, lỗi giải mã JSON trên đường có `hasFallback: true`, và `ChatLiveError.endpointUnavailable` |
| 1 | `ios/Megatech/Megatech/API.swift:888` | `API.appOrderDetail` | `GET /api/app/don-chi-tiet` | Lùi về `GET /api/reports/orders` rồi lọc đúng đơn theo `pk` / `sourceOrderId` |
| 2 | `ios/Megatech/Megatech/API.swift:937` | `API.customer` (bước 1) | `GET /api/app/khach-chi-tiet` | Lùi về `/api/reports/customers/detail` hoặc `/api/reports/customer-detail` |
| 3 | `ios/Megatech/Megatech/API.swift:964` | `API.customer` (bước 2) | `GET /api/reports/customers/detail` | Lùi tiếp sang `GET /api/reports/customer-detail?posId=&phone=` khi có `posId` + `phone` |
| 4 | `ios/Megatech/Megatech/API.swift:1037` | `API.findCustomerAndOrder` | `GET /api/app/khach-tim` | Lùi về cặp đường cũ `/api/reports/customers` + `/api/reports/orders` |
| 5 | `ios/Megatech/Megatech/API.swift:1170` | `API.appCustomerCard` | `GET /api/app/khach-the` | Lùi về `API.customer` / `API.findCustomerAndOrder` để dựng thẻ khách trong chat |
| 6 | `ios/Megatech/Megatech/API.swift:1237` | `API.appOrderCard` | `GET /api/app/don-the` | Lùi về `API.appOrderDetail` để dựng thẻ đơn trong chat |
| 7 | `ios/Megatech/Megatech/API.swift:1385` | `API.myProfile` | `GET /api/app/ca-nhan` | Lùi về `API.me()` (`/api/auth/me`) để dựng hồ sơ cá nhân tối giản |
| 8 | `ios/Megatech/Megatech/VanDonTabView.swift:177` | `API.vanDonS3` | `GET /api/app/van-don-s3` | Lùi về `vanDonS3Fallback` (gộp `/api/reports/van-don-carriers`, `/api/reports/chuyen-hom-nay`, `/api/reports/van-don`) |
| 9 | `ios/Megatech/Megatech/VanDonTabView.swift:318` | `API.carrierDetail` | `GET /api/app/van-don-s3?carrier=` | Lùi về `carrierDetailFallback` (`/api/reports/van-don-carriers` + `/api/reports/orders`) |
| 10 | `ios/Megatech/Megatech/StaffCallHistoryView.swift:134` | `API.staffCallsS7` | `GET /api/app/cuoc-goi-nv` | Lùi về `GET /api/reports/calls` để tổng hợp cuộc gọi nhân viên |
| 11 | `ios/Megatech/Megatech/CskhHubView.swift:180` *(qua `StaffAPI.swift:19,58,83`)* | `API.cskhS2` / `StaffAPI.request` | `GET /api/app/cskh-s2` | `StaffAPI.request(..., hasFallback: true)` dùng `API.isEndpointUnavailable` để `cskhS2` lùi về `/api/reports/cskh` + `/api/reports/calls` + `/api/reports/care` |
| 12 | `ios/Megatech/Megatech/Shared.swift:1240` | `CustomerDetailView.dialCustomer` | `GET /api/app/don-chi-tiet?dial=1` | Lùi về `GET /api/app/khach-chi-tiet?dial=1` hoặc báo rõ máy chủ chưa nâng cấp đường cấp số gọi |
| 13 | `ios/Megatech/Megatech/HR.swift:190` | `SatelliteCenter.refresh` | `GET /api/app/modules` | Coi mô-đun vệ tinh chưa bật (`modules = []`, không báo lỗi giả) |
| 14 | `ios/Megatech/Megatech/HRViews.swift:870` | `HRMyProfileView.loadProfile` | `GET /api/hr/my-profile` | Bật cờ `profileMissing = true` để hiện thông báo phân hệ Nhân sự chưa mở |
| 15 | `ios/Megatech/Megatech/CskhViews.swift:1878` | `CareGroupRulesView.loadGroups` | `GET /api/cskh/groups` | Bật cờ `missing = true` để hiện thông báo máy chủ chưa bật cấu hình nhóm khách |
| 16 | `ios/Megatech/Megatech/MoreViews.swift:1027` | `Kpi2PageView.load` | `GET /api/reports/kpi-2` | Bật cờ `missing = true` để hiện thông báo báo cáo KPI 2 chưa mở trên máy chủ |
| 17 | `ios/Megatech/Megatech/StaffDetail.swift:202` | `StaffDetailView.loadProfile` | `GET /api/employees/:code/profile` | Bật cờ `profileMissing = true`, vẫn giữ nguyên phần doanh số nhân viên |
| 18 | `ios/Megatech/Megatech/StaffDetail.swift:408` | `EmployeeHistorySheet.load` | `GET /api/employees/:code/history` | Bật cờ `missing = true` để báo rõ lịch sử nhân sự chưa mở trên máy chủ |
| 19 | `ios/Megatech/Megatech/StaffTable.swift:634` | `StaffTableView.loadTenure` | `GET /api/employees/tenure` | Bật cờ `tenureMissing = true`, không làm hỏng bảng nhân sự chính |
| 20 | `ios/Megatech/Megatech/AccountDelete.swift:163` | `AccountDeleteSheet.submit` | `POST /api/auth/delete-account` | Báo rõ máy chủ chưa mở đường xoá tài khoản tự động kèm hướng dẫn liên hệ quản trị |
| 21 | `ios/Megatech/Megatech/LoginMore.swift:138` | `SocialLoginController` (Apple) | `POST /api/auth/apple/native` | Báo rõ `"Máy chủ chưa bật Đăng nhập bằng Apple."` |
| 22 | `ios/Megatech/Megatech/LoginMore.swift:151` | `SocialLoginController` (Google) | `POST /api/auth/google/native` | Báo rõ `"Máy chủ chưa bật Đăng nhập bằng Google cho app."` |
| 23 | `ios/Megatech/Megatech/LoginView.swift:399` | `RegisterAccountSheet.submit` | `POST /api/auth/register` | Báo rõ `"Máy chủ chưa mở tự tạo tài khoản trên app."` |
| 24 | `ios/Megatech/Megatech/Chat/ChatLive.swift:93` & `Chat/ChatModels.swift:731` & `Kit.swift:1000` | `ChatLive.ensureTicket` / `ChatStore.isNotFound` / `LoadError.text` | `POST /api/chat/ve` & thẻ lỗi chung | Chuyển thành `ChatLiveError.endpointUnavailable` (hiện trạng thái chưa mở Tin nhắn nội bộ, không dựng phòng mẫu trên Release) và hiển thị rõ `"Máy chủ chưa cập nhật tính năng này"` trên thẻ lỗi |

---

## 5. Chi tiết mục G2 — Bỏ `"Vừa mới truy cập"` giả ở Chat 1-1 & soát toàn bộ chữ trạng thái

### 5.1 Bằng chứng ảnh Chat trên bản `Release · Build 20` (`1260×2736`)

- **Danh sách chat (`anh/g2-chat-danh-sach-cham-xanh-that-release.png`):** Chỉ `NV212 - Phạm Thu Hà` (`online: true`) có chấm xanh trên ảnh đại diện; `NV208 - Lê Hoàng Nam` (thiếu cả `online` và `lastSeenAt`) và `NV215 - Đỗ Minh Tuấn` (`online: false`, `lastSeenAt` cách 25 phút) **không** có chấm xanh.
- **Phòng 1-1 không có trường trạng thái (`anh/g2-chat-1-1-khong-trang-thai-release.png`):** Tiêu đề `NV208 - Lê Hoàng Nam` **ẩn hoàn toàn** dòng phụ và chấm xanh (đúng hiện trạng máy chủ chat hiện tại chưa trả `lastSeenAt`).
- **Phòng 1-1 có `lastSeenAt` cách 25 phút (`anh/g2-chat-1-1-truy-cap-25-phut-release.png`):** Hiện **`"Truy cập 25 phút trước"`**, không chấm xanh.
- **Phòng 1-1 có `online == true` / `lastSeenAt <= 5 phút` (`anh/g2-chat-1-1-dang-hoat-dong-release.png`):** Hiện chấm xanh + **`"Đang hoạt động"`**.

| Danh sách chat: chấm xanh chỉ hiện cho người `online` thật (`Release · Build 20`) | Chat 1-1 khi máy chủ chưa trả `online`/`lastSeenAt`: ẩn hoàn toàn (`Release · Build 20`) |
|---|---|
| ![G2 Danh sách chat](anh/g2-chat-danh-sach-cham-xanh-that-release.png) | ![G2 Chat 1-1 ẩn dòng phụ](anh/g2-chat-1-1-khong-trang-thai-release.png) |

| Chat 1-1 khi `lastSeenAt` cách 25 phút: không chấm, `"Truy cập 25 phút trước"` (`Release · Build 20`) | Chat 1-1 khi `online == true` / `<= 5 phút`: chấm xanh + `"Đang hoạt động"` (`Release · Build 20`) |
|---|---|
| ![G2 Truy cập 25 phút trước](anh/g2-chat-1-1-truy-cap-25-phut-release.png) | ![G2 Đang hoạt động](anh/g2-chat-1-1-dang-hoat-dong-release.png) |

---

### 5.2 Bảng rà soát toàn bộ chữ / chấm trạng thái trên toàn app (G2.3)

| Hạng mục / Chữ hiển thị | Vị trí (`file:dòng`) | Phân loại sau Lần 8 | Nguồn dữ liệu thực tế |
|---|---|---|---|
| Chấm xanh + `"Vừa mới truy cập"` dưới tên phòng Chat 1-1 | `Chat/ChatRoom.swift:596-603` *(cũ)* -> `Chat/ChatRoom.swift:597-607` *(mới)* | **ĐÃ BỎ chữ ghi cứng**, chuyển sang đọc dữ liệu thật (ẩn khi thiếu) | Đọc `store.peerPresence(in: room)` (`Fmt.chatPresence` từ `online` / `lastSeenAt` của `Wire.Person`, `Wire.Member`, `Wire.Room` và sự kiện WebSocket `"trang-thai"` / `"presence"`). Khi máy chủ chưa trả 2 trường này -> trả `nil`, ẩn dòng phụ |
| Chấm xanh trực tuyến trên avatar phòng Chat 1-1 ở danh sách phòng | `Chat/ChatList.swift:692` | **ĐÃ BỎ ghi cứng `showOnline: true`**, chuyển sang dữ liệu thật | Trước lần 8 ghi cứng `showOnline: true` cho mọi phòng 1-1; nay nối vào `store.isPersonOnline(peerId, in: room)` (chỉ hiện chấm xanh khi `online == true` hoặc `lastSeenAt <= 5 phút`) |
| Chấm xanh trực tuyến trên avatar danh bạ khi tạo cuộc trò chuyện mới | `Chat/ChatExtras.swift:85` | **ĐÃ BỎ ghi cứng `showOnline: true`**, chuyển sang dữ liệu thật | Trước lần 8 ghi cứng `showOnline: true` cho mọi nhân sự trong danh bạ; nay nối vào `ChatStore.shared.isPersonOnline(p.id)` |
| `"<Tên> đang nhập..."` (dưới tiêu đề phòng & dòng xem trước danh sách chat) và `"<Tên> đang soạn tin..."` (bong bóng dưới đáy phòng) | `Chat/ChatRoom.swift:580-587`, `Chat/ChatRoom.swift:780-787`, `Chat/ChatList.swift:770-776` | **Dữ liệu thật** (giữ nguyên) | Đọc mảng `room.typing` cập nhật thời gian thực từ sự kiện WebSocket `"dang-soan"` của máy chủ chat (`Chat/ChatModels.swift:1066-1075`), tự xoá sau 5 giây không gõ tiếp (`scheduleTypingClear`); mặc định rỗng `[]` |
| `"Đang gửi..."` / `"Đã gửi"` / `"Đã nhận"` / `"Đã xem"` / `"Đã xem (N)"` dưới tin nhắn của mình & trong chi tiết tin nhắn | `Chat/ChatRoom.swift:1466-1471`, `Chat/ChatRoom.swift:2803` | **Dữ liệu thật** (giữ nguyên) | `.sending` khi đang gọi `POST /api/phong/:id/tin`; `.sent` khi máy chủ xác nhận lưu tin; `.seen` và `seenBy` tính thật từ bản đồ `readUpTo: [uid: messageId]` của `/api/phong` và sự kiện WebSocket `"da-xem"` (`Chat/ChatModels.swift:1032-1064, 1175-1195`) |
| `"<N> thành viên"` ở tiêu đề phòng nhóm, danh sách tìm kiếm, thẻ thông tin nhóm & hộp chuyển tiếp | `Chat/ChatRoom.swift:589`, `Chat/ChatList.swift:513`, `Chat/ChatExtras.swift:238, 1345`, `Chat/ChatCards.swift:656` | **Dữ liệu thật** (giữ nguyên) | Đếm trực tiếp `room.memberIds.count` từ mảng `members` do `/api/phong` trả về và cập nhật qua sự kiện thành viên |
| `"Tài khoản OA nội bộ · Tự động 24/7"` / `"Tài khoản OA Hệ thống"` | `Chat/ChatRoom.swift:594`, `Chat/ChatExtras.swift:238` | **Nhãn loại kênh cố định** (giữ nguyên) | Chỉ hiển thị cho kênh thông báo hệ thống tự động (`room.kind == .bot`), không phải trạng thái trực tuyến của con người |
| Trạng thái đồng bộ POS (`"Đồng bộ X phút trước"` / giờ đồng bộ Pancake trên Tổng quan & Cấu hình) | `Kit.swift:555-580`, `Tabs.swift:649`, `Config.swift:102` | **Dữ liệu thật** (giữ nguyên) | Đọc trực tiếp trường `lastSyncAt` và `status` từ `GET /api/sync/pos` và `syncedAt` của các báo cáo máy chủ |

---

## 6. Chi tiết mục G3 — Sửa 4 lỗi dữ liệu số ảo ở chế độ Demo (`Debug · Demo · Build 20`)

1. **G3.1 — Giờ hẹn gọi lại luôn ở tương lai so với giờ máy:** `DemoMode.futureCallbackSlots(anchor:now:)` tính 4 khung giờ hẹn tăng dần luôn lớn hơn `Date.now` (tối thiểu `+15 phút` từ giờ máy hiện tại; nếu mở app sát nửa đêm không còn đủ 4 mốc trước `23:55` thì tự dời các mốc tràn sang sáng ngày kế tiếp). Trên ảnh chụp lúc đồng hồ máy **`09:42`**, 4 lịch hẹn lần lượt là **`09:55`, `10:40`, `11:25`, `12:10`** (100% ở tương lai).
2. **G3.2 — Không còn khách có hẹn mới trong hồ sơ nhưng thiếu khỏi danh sách `Hẹn gọi lại`:** Hồ sơ `Khách Mẫu Tây Ninh 14` (`093•••4414`) trước đây có một dòng lịch sử hôm qua mang nhãn `Hẹn gọi lại` chưa khép làm lệch với danh sách `Hẹn gọi lại` (vốn chỉ gồm 4 khách đang có hẹn mở: `Đồng Tháp 01`, `An Giang 02`, `Tiền Giang 05`, `Long An 08`); nay cuộc gọi lịch sử đã hoàn tất của `Tây Ninh 14` mang đúng trạng thái `Nghe máy`, đồng thời khi người dùng lưu thêm cuộc gọi `Hẹn gọi lại` mới trong phiên Demo thì cả `/api/app/cskh-s2`, `/api/reports/care` lẫn `CskhHubView` đều gộp ngay khách đó vào danh sách `Hẹn gọi lại`.
3. **G3.3 — Tin nhắn nhóm CSKH không đếm cuộc gọi của tài khoản chủ (`NV100` / `owner-demo`):** Đã kiểm bằng cách dùng tài khoản chủ `NV100` lưu thêm 1 cuộc gọi mới rồi mở nhóm `Đội CSKH & Tái mua`: tin nhắn báo cáo vẫn giữ đúng **`"Hôm nay đội CSKH đã gọi 12 cuộc, chốt 3 đơn chăm sóc khách cũ (11,1 tr) ạ."`** (chỉ tính cuộc gọi của nhân viên CSKH, không cộng nhầm cuộc gọi của chủ hệ thống).
4. **G3.4 — Thống nhất tổng số Marketing Demo trên mọi màn cùng kỳ:**
   - **Kỳ Hôm nay (`1N` · Mọi POS):** Cả thẻ Marketing ngoài Tổng quan, Hero `TỔNG QUAN MARKETING` và dải KPI đầu trang Marketing đều khớp **`4 đơn đã xác nhận · 7,14 tr · Chi phí QC 4,45 tr · 15 số ĐT · ROAS 1,60×`**, trong khi thẻ `KPI doanh số theo người · Tháng 12/2026` nạp dữ liệu tháng riêng (`monthPeopleData`) hiển thị đúng tiến độ luỹ kế tháng của từng marketer.
   - **Kỳ Tháng này (`1T` · Mọi POS):** Hero `TỔNG QUAN MARKETING` hiển thị **`32 đơn đã xác nhận · 64,31 tr · Chi phí QC 46,55 tr · 39 số ĐT · Chi phí/số 1,19 tr · ROAS 1,38×`**, khớp chính xác tổng 4 marketer bên dưới (`28,25 + 19,68 + 11,26 + 5,12 = 64,31 tr`) và bảng Xếp hạng MKT.

| G3.1 & G3.2 — Đồng hồ `09:42`, 4 giờ hẹn `09:55 · 10:40 · 11:25 · 12:10` đều ở tương lai (`Debug · Demo · Build 20`) | G3.2 — Hồ sơ `Khách Mẫu Tây Ninh 14` không còn dòng `Hẹn gọi lại` treo mồ côi (`Debug · Demo · Build 20`) |
|---|---|
| ![G3.1 G3.2 Hẹn gọi lại tương lai](anh/g3-1-2-cskh-hen-goi-lai-tuong-lai-debug-demo.png) | ![G3.2 Hồ sơ Tây Ninh 14](anh/g3-2-ho-so-tay-ninh-14-khong-con-hen-treo-debug-demo.png) |

| G3.3 — Nhóm CSKH giữ đúng `12 cuộc` của nhân viên, không cộng cuộc gọi của chủ `NV100` (`Debug · Demo · Build 20`) | G3.4 — Marketing `Hôm nay`: Hero `7,14 tr` (4 đơn) tách bạch rõ với bảng KPI luỹ kế `Tháng 12/2026` (`Debug · Demo · Build 20`) |
|---|---|
| ![G3.3 Chat CSKH 12 cuộc](anh/g3-3-chat-cskh-12-cuoc-khong-dem-chu-debug-demo.png) | ![G3.4 Marketing Hôm nay](anh/g3-4-marketing-kpi-dong-nhat-debug-demo.png) |

| G3.4 — Marketing `Tháng này`: Hero `64,31 tr` (32 đơn · QC `46,55 tr` · `39` số) khớp 100% tổng 4 marketer (`28,25 + 19,68 + 11,26 + 5,12 = 64,31 tr`) (`Debug · Demo · Build 20`) |
|---|
| ![G3.4 Marketing Tháng này 64,31 tr](anh/g3-4-marketing-thang-nay-6431tr-debug-demo.png) |

---

## 7. Kết quả Build, Self-Test, CI Gate & Kiểm tra nhị phân Release

```text
1) Xcode Build — Debug Simulator (iPhone Air, iOS 26.4):
   ** BUILD SUCCEEDED ** (0 errors, 0 warnings) — CFBundleVersion = 20

2) Xcode Build — Release Simulator (iPhone Air, iOS 26.4):
   ** BUILD SUCCEEDED ** (0 errors, 0 warnings) — CFBundleVersion = 20

3) Xcode Build — Release Generic iOS Device (generic/platform=iOS, CODE_SIGNING_ALLOWED=NO):
   ** BUILD SUCCEEDED ** (0 errors, 0 warnings) — CFBundleVersion = 20

4) Bộ tự kiểm định dạng & logic (FormatSelfTest + DecodeSelfTest, gồm bộ test mới L8_G1 / L8_G2 / L8_G3):
   FORMAT_TEST OK 1140 cases
   DECODE_TEST OK 894 cases

5) Cổng CI `.github/workflows/ios.yml` (cấm định dạng số/ngày ngoài Format.swift và FormatSelfTest.swift trên 86 tệp Swift):
   PASS — 0 vi phạm

6) Kiểm chuỗi nhị phân Mach-O bản phát hành (`Release-iphoneos/Megatech.app/Megatech`):
   - "Khách Mẫu" / "NV Mẫu" / "NV901" / "MT90101" / "megatech.test": 0 chuỗi
   - "Vừa mới truy cập": 0 chuỗi
   - Biến môi trường thử nghiệm `MEGATECH_BASE` / `MEGATECH_SESSION`: 0 chuỗi (chỉ bật cho `#if DEBUG || targetEnvironment(simulator)`)
```
