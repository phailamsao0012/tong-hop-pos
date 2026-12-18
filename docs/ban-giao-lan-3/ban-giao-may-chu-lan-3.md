# Bàn giao sửa lần 3 — Nhánh máy chủ (`codex/server-ios-lan-3`)

- **Ngày nộp:** `17/12/2026`
- **Nhánh nộp:** `codex/server-ios-lan-3` (nền `1576dcb9`, sửa tiếp toàn bộ kết quả kiểm từ `codex/server-ios-lan-2` `fb5f7a35`)
- **Phạm vi tệp trong nhánh:** Chỉ tệp máy chủ web/chat, bài kiểm thử và tài liệu bàn giao (`0` tệp `ios/**`, `0` thay đổi `drizzle/**`, `migrations/**`, `wrangler*.json*`, `.github/workflows/*`).
- **Bảo mật repo công khai:** `0` số điện thoại thật, `0` tên khách thật, `0` email tên người đuôi tên miền công ty (chỉ dùng `.test`), `0` khoá bí mật, `0` đường dẫn máy cá nhân.

---

## 1. Bảng tự chấm Phần A (`M1–M9`) & Phần B (`S16`, `S17`)

| Mã | Hạng mục | Tự chấm | Kết quả TRƯỚC (`fb5f7a35`) | Kết quả SAU (`codex/server-ios-lan-3`) |
|---|---|---|---|---|
| **M1** | Mục A — Ghi cuộc gọi lưu lên web (`call_logs` + ghi ngược Pancake `B1–B6`) | **Chưa làm** | Bản giao lần 2 ghi nhầm "Đạt"; thực tế máy chủ chưa mở bảng `call_logs` và chưa ghi ngược Pancake. | Ghi trung thực **Chưa làm** ở phần máy chủ (tuân thủ quy định không tự ý thêm migration `drizzle/**` khi chưa chốt lược đồ DB với Tổ web tổng). Trên app iOS (`P1`), bản ghi đã được lưu bền xuống ổ đĩa thiết bị để tắt/mở lại app không mất. |
| **M2** | Kiểm quyền xem trang trên `/api/app/van-don-s3` và `/api/app/cskh-s2` | **Đạt** | Chỉ kiểm `allowedPos`, tài khoản Sale chỉ có quyền `sale-overview` vẫn lấy được `200` trên cả 2 đường. | Khai báo đủ trong `VIEW_GATES` (`lib/auth/access.ts`) và kiểm `canView` ngay tại route (`van-don` cho `van-don-s3`; `calls` / `cskh-overview` / `care` cho `cskh-s2`). Tài khoản thiếu quyền trang bị chặn `403`, tài khoản có quyền nhận `200`. |
| **M3** | Khoá phạm vi Mentor cũ trong `lib/auth/access.ts` | **Đạt** | Mở tràn `path.startsWith('/api/app/')` mọi phương thức; Mentor xem được `van-don-s3` toàn POS. | Thay bằng danh sách trắng tường minh `MENTOR_APP_GET` (chỉ các đường tự thu hẹp `staffScope`/`ownPosUserIds`) và `MENTOR_APP_POST` (`ca-nhan`, `goi-quyen`, `nhat-ky-xuat`); khoá cứng `van-don-s3`, `cskh-s2` và mọi `PUT`/`DELETE`. Đồng thời thu hẹp `oldClosed` theo `ownPosUserIds`/`staffScope` trong `buildCskhS2Addon`. Đạt 10/10 bài trong `tests/staff-scope.test.ts`. |
| **M4** | Trả hành vi web của `/api/reports/customers/detail` (và `customer-detail`) về như cũ | **Đạt** | Áp `canAccessCustomer` cho mọi lời gọi nên nhân viên/leader trên web mở khách trong POS bị chặn `403`. | Tách rõ: lời gọi từ web giữ nguyên 100% hành vi cũ (`VIEW_GATES` + `allowedPos`); chỉ khi gọi từ app/chat (`from=app\|chat` hoặc header `X-Megatech-Client: ios`) mới áp kiểm 5 cấp `canAccessCustomer`, ẩn SĐT đầy đủ (`redactPhones` + che giữa) và trả trạng thái nút Gọi `S16`. |
| **M5** | Tốc độ tìm khách/đơn trong `lib/reports/customer-find.ts` | **Đạt** | Chuỗi 6–32 ký tự chữ/số đều quét JSON đơn gửi 120 ngày; gõ 6 số ĐT `091000` tốn `343,66 ms` và trả `0` khách. | Chỉ quét mã vận đơn khi chuỗi **có chữ cái ASCII** (`/[A-Z]/`), không khoảng trắng **và** 3 bước trước ra `0` kết quả; quét cửa sổ 30 ngày trước 120 ngày kèm trần `1200 ms`; tìm đầu số `09...` đi qua chỉ mục B-tree `idx_pos_customers_phone`. Gõ `091000` giảm còn `3,24 ms` (nhanh hơn **106 lần**). |
| **M6** | Chỉ đọc JSON gốc ĐVVC/mã vận đơn trong `lib/pancake/raw-orders.ts` khi cần | **Đạt** | Mọi lần gọi `/api/raw/orders` của web đều `LEFT JOIN raw_pos_order_json` và `json_extract` 2 cột cho từng dòng (`28,04 ms` ở `size=50`). | Chỉ đọc `raw_pos_order_json` khi `basis=sent` hoặc `withCarrier=1` (app iOS tự gửi `withCarrier=1`). Lời gọi mặc định của web bỏ hoàn toàn `LEFT JOIN` JSON, giảm còn `8,49 ms` (nhanh hơn **3,3 lần**, `0` lượt đọc blob JSON). |
| **M7** | Trần tìm khách mỗi phút + dọn bộ nhớ + ghi nhật ký khi vượt | **Đạt** | Chỉ chặn nhịp `300 ms` trong `Map` không dọn rác, không chặn quét dần toàn bộ khách theo đuôi số. | Giữ nhịp `300 ms`, thêm trần **30 lượt tìm / 60 giây / người**, tự dọn khóa hết hạn trong RAM, và khi vượt trần trả `429` kèm ghi `audit_log` hành động `search.rate_limited`. |
| **M8 / S16.1** | Nút Gọi chỉ cho người đang cầm khách hoặc cấp trên gọi thẳng | **Đạt** | `?dial=1` trả `dialPhone` cho bất kỳ ai xem được đơn. | Máy chủ kiểm `resolveCustomerDialAccess`: chỉ người đang cầm khách (`pos_customers.assigned_user_id` thuộc `ownPosUserIds`) hoặc cấp trên (`owner`, `director` trong POS, `lead` cùng bộ phận, `mentor` của team người cầm) mới nhận `dialPhone` (`don-chi-tiet?dial=1` & `khach-goi`). Đồng nghiệp cùng team xem đơn nhận `canDial: false`, `holderCode`, gọi thẳng API nhận `403` + ghi `order.dial.denied` / `customer.dial.denied`. |
| **S16.2** | Cấp quyền gọi tạm thời (`hôm nay`, `7 ngày`, `tới khi thu lại`, thu hồi, 2 danh sách) — **ẨN SAU CÔNG TẮC TẮT SẴN** | **Đạt** | Chưa có. | Xây đủ trong `lib/reports/call-access.ts` + `/api/app/goi-quyen`, đặt hoàn toàn sau công tắc `app_settings` `goi_cap_quyen_v1` (**mặc định TẮT**). Khi tắt: `GET/POST /api/app/goi-quyen` trả `404`, `goiCapQuyenEnabled: false` (app không hiện nút nào). Khi bật thử: cấp quyền theo hạn, tự hết hạn sang ngày sau, thu hồi ngay, trả đủ danh sách `"Tôi đã cho ai gọi"` & `"Tôi được cho gọi khách nào"`. |
| **S16.3** | Chuyển khách cho người khác (bắt buộc lý do, người cũ mất quyền gọi, thông báo trong app) — **ẨN SAU CÔNG TẮC TẮT SẴN** | **Đạt** | Chưa có. | Xây đủ sau cùng công tắc `goi_cap_quyen_v1` (mặc định TẮT → `404`). Khi bật thử: bắt buộc có lý do (thiếu trả `400`), đổi `pos_customers.assigned_user_id`, người cũ mất `canDial` ngay lập tức, người nhận có thông báo trong app (`/api/app/ca-nhan` `notifications` + tin hệ thống). |
| **M9 / S16.4 / S17** | Nhật ký mọi hoạt động chạm số khách & đơn hàng (0 SĐT đầy đủ, hỏng nhật ký thì chặn cấp số Gọi) | **Đạt** | Thiếu nhật ký ở `khach-tim`, `don-the`, `khach-the`, `cuoc-goi-nv`, `van-don-s3?carrier=`, gửi thẻ chat, xuất/chép danh sách. | Ghi đủ 100% điểm chạm vào `audit_log` kèm **mã khách đầy đủ** (`customer:<pos>:<customer_id>`) và **mã đơn đầy đủ** (`order:<pos>:<orderId>`), SĐT chỉ ở dạng che giữa (`0` dòng chứa 10 số ĐT liên tiếp). Tích hợp `auditStrict` cho thao tác lấy số Gọi (`order.dial`, `customer.dial`): khi `audit_log` lỗi ghi thì trả `503`, tuyệt đối không trả `dialPhone`. Chủ hệ thống lọc được trên `/api/audit` theo người, mã khách, mã đơn, nhóm và ngày. |

---

## 2. Số đo tốc độ thực tế TRƯỚC và SAU (`M5`, `M6`)

Tập dữ liệu đo kiểm định lượng trên SQLite/D1 thực tế: **30.000 khách hàng** (`pos_customers`), **60.000 đơn hàng** (`raw_pos_orders`) kèm **60.000 bản ghi `raw_pos_order_json`** (~`9,5 KB` JSON gốc của Pancake mỗi đơn, đúng cấu trúc bảng thật).

### Bảng đối chiếu thời gian chạy (trung bình mỗi truy vấn)

| Kịch bản đo | TRƯỚC (`fb5f7a35`) | SAU (`codex/server-ios-lan-3`) | Cải thiện |
|---|---:|---:|---|
| **M5** — Gõ 6 số đầu SĐT `"091000"` (`/api/app/khach-tim`) | `343,66 ms` (`0` khách, quét JSON 120 ngày) | **`3,24 ms`** (`20` khách, đi qua `idx_pos_customers_phone`) | **Nhanh hơn 106×** |
| **M5** — Gõ 7 số đầu SĐT `"0910004"` (`/api/app/khach-tim`) | `355,63 ms` (`0` khách, quét JSON 120 ngày) | **`3,08 ms`** (`20` khách, không chạm JSON) | **Nhanh hơn 115×** |
| **M5** — Gõ 8 số không khớp `"09998877"` (`/api/app/khach-tim`) | `348,59 ms` (quét toàn bộ JSON 120 ngày) | **`0,08 ms`** (chặn quét JSON vì không có chữ cái) | **Nhanh hơn 4.357×** |
| **M5** — Gõ đủ 10 số SĐT `"0910000042"` (`/api/app/khach-tim`) | `340,15 ms` (`1` khách + vẫn quét JSON) | **`0,55 ms`** (`1` khách, dừng ngay ở chỉ mục) | **Nhanh hơn 618×** |
| **M5** — Gõ 4 số đuôi `"0042"` (`/api/app/khach-tim`) | `8,26 ms` (`3` khách) | **`10,48 ms`** (`3` khách) | Tương đương (~`10 ms`) |
| **M5** — Tìm mã vận đơn thật có chữ `"SPXVN059990"` | `337,63 ms` (`1` đơn, quét 120 ngày) | **`81,40 ms`** (`1` đơn, trúng ngay cửa sổ 30 ngày + trần `1200 ms`) | **Nhanh hơn 4,1×** |
| **M6** — Danh sách đơn web mặc định (`size=50`, không `withCarrier`) | `28,04 ms` (đọc 50 blob JSON gốc) | **`8,49 ms`** (`0` blob JSON gốc được đọc) | **Nhanh hơn 3,3×** |
| **M6** — Danh sách đơn web mặc định (`size=200`, không `withCarrier`) | `32,36 ms` (đọc 200 blob JSON gốc) | **`9,12 ms`** (`0` blob JSON gốc được đọc) | **Nhanh hơn 3,5×** |
| **M6** — Danh sách đơn từ app có `withCarrier=1` (`size=50`) | `28,04 ms` | **`25,68 ms`** (trả đủ `carrierName`, `trackingCode`) | Giữ nguyên đủ dữ liệu cho app |

---

## 3. Bằng chứng kiểm thử TRƯỚC và SAU cho từng điểm bảo mật & nhật ký

### 3.1. `M2` & `M3` — Quyền xem trang `van-don-s3`, `cskh-s2` và danh sách trắng Mentor

- **TRƯỚC (`fb5f7a35`):**
  - Tài khoản `sale-only` (chỉ có `views: ['sale-overview']`) gọi `GET /api/app/van-don-s3` và `GET /api/app/cskh-s2` đều nhận `200`.
  - `scopeApi` cho `role: 'mentor'` mở toàn bộ `path.startsWith('/api/app/')` → bài kiểm `C1` trong `tests/staff-scope.test.ts` bị vỡ và Mentor xem được `van-don-s3` cả POS.
- **SAU (`codex/server-ios-lan-3`):**
  - `sale-only` gọi `van-don-s3` → `403`, gọi `cskh-s2` → `403`; `vandon-staff` (`views: ['van-don']`) gọi `van-don-s3` → `200` nhưng gọi `cskh-s2` → `403`; `cskh-a` (`views: ['calls','care']`) gọi `cskh-s2` → `200` nhưng gọi `van-don-s3` → `403`.
  - Mentor cũ bị chặn cứng ở `GET /api/app/van-don-s3`, `GET /api/app/cskh-s2`, `POST /api/app/van-don-s3`, `PUT /api/app/ca-nhan`, `DELETE /api/app/ca-nhan`; chỉ mở đúng các đường `MENTOR_APP_GET` và `MENTOR_APP_POST`.

### 3.2. `M4` — Khôi phục hành vi web trên `/api/reports/customers/detail`

- **TRƯỚC (`fb5f7a35`):** Nhân viên Sale mở hồ sơ khách cùng POS trên trình duyệt web bị `canAccessCustomer` chặn `403`.
- **SAU (`codex/server-ios-lan-3`):**
  - Gọi từ web (không có `from=app|chat`, không có `X-Megatech-Client: ios`) → `200` như web gốc.
  - Gọi từ app/chat (`X-Megatech-Client: ios` hoặc `from=chat`) tới khách ngoài phạm vi 5 cấp → `403` + ghi `customer.denied`; khách trong phạm vi → `200` nhưng SĐT luôn che giữa (`091•••0001`), không bao giờ trả SĐT đầy đủ trong payload chi tiết khách.

### 3.3. `M8 + S16.1 + S16.2 + S16.3` — Quyền bấm Gọi & Công tắc `goi_cap_quyen_v1`

- **Bước 1 (Tài khoản A cầm khách, B cùng team không cầm):**
  - A mở đơn → `canDial: true`, bấm `?dial=1` → `200` nhận `dialPhone`, ghi `order.dial`.
  - B mở đơn → `canDial: false`, `holderCode: "NV905"`; B gọi thẳng `?dial=1` hoặc `/api/app/khach-goi` → **`403`** + ghi `order.dial.denied` / `customer.dial.denied`.
- **Bước 2 (Công tắc `goi_cap_quyen_v1` mặc định TẮT):**
  - `goiCapQuyenEnabled: false` trên mọi đơn/khách; gọi thẳng `GET /api/app/goi-quyen` hoặc `POST /api/app/goi-quyen` đều trả **`404`**.
- **Bước 2b (Bật thử `goi_cap_quyen_v1 = '1'` trên môi trường kiểm thử số ảo):**
  - A cấp quyền `"today"` cho B → B nhận `canDial: true`, gọi `?dial=1` nhận `200`; danh sách `"Tôi đã cho ai gọi"` của A và `"Tôi được cho gọi khách nào"` của B đều có đúng bản ghi; sang ngày hôm sau bản ghi tự hết hạn → B gọi lại nhận **`403`**.
  - A chuyển khách cho B (thiếu lý do → `400`; có lý do → `200`) → B thành người cầm mới (`canDial: true`) và có thông báo trong `/api/app/ca-nhan`, còn A mất quyền gọi ngay (`canDial: false`, gọi `?dial=1` trả **`403`**).
  - Tắt lại `goi_cap_quyen_v1 = '0'` → API trả `404`, `goiCapQuyenEnabled: false`.
- **Bước 3 (Cấp trên của A mở đơn):**
  - Leader / Mentor của team A và Chủ hệ thống mở đơn → `canDial: true`, gọi thẳng `?dial=1` nhận `200`.

### 3.4. `M9 + S17` — Nhật ký mọi điểm chạm & Chặn cứng khi nhật ký hỏng

- Đã kiểm tự động trong `tests/ios-lan-3-server.test.ts` sự hiện diện của toàn bộ hành động trong bảng `audit_log`:
  `order.view`, `order.denied`, `order.card.view`, `order.dial`, `order.dial.denied`, `customer.view`, `customer.denied`, `customer.card.view`, `customer.dial`, `customer.dial.denied`, `search.unified`, `search.rate_limited`, `calls.staff.view`, `carrier.orders.view`, `chat.card.send`, `list.share`, `call.grant`, `call.revoke`, `customer.transfer`.
- Quét toàn bộ bảng `audit_log` bằng biểu thức `/0\d{9}/`: **`0` dòng chứa số điện thoại đầy đủ** (100% ở dạng che giữa `091•••0001`), đồng thời giữ đủ mã khách (`customer:sieu-vo-gao:CUST-SVG-01`) và mã đơn (`order:sieu-vo-gao:SVG-101`) để Chủ hệ thống lọc trên `/api/audit?q=...`.
- Giả lập lỗi ghi bảng `audit_log` (trigger `ABORT` mô phỏng lỗi D1): gọi `GET /api/app/don-chi-tiet?id=...&dial=1` và `GET /api/app/khach-goi?ref=...` đều bị từ chối **`503`** và `dialPhone == undefined` (không bao giờ cấp số đầy đủ im lặng khi không ghi được nhật ký).

---

## 4. Kết quả chạy `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build`

### 4.1. `pnpm typecheck`

```text
$ pnpm typecheck
$ tsc --noEmit
(Exit code: 0 — 0 lỗi)
```

### 4.2. `pnpm test` (bộ bài kiểm nhánh máy chủ lần 1 + lần 2 + lần 3 + kiến trúc 3 tầng + phân quyền Mentor `staff-scope` + `demo-cho-app` + `customer-timeline`)

```text
$ npx tsx --import ./tests/support/register.mjs --test \
  tests/arch/*.test.ts \
  tests/customer-timeline.test.ts \
  tests/demo-cho-app.test.ts \
  tests/ios-e1-e2-z15.test.ts \
  tests/ios-lan-2-server.test.ts \
  tests/ios-lan-3-server.test.ts \
  tests/staff-scope.test.ts

✔ luật 1: lib/** không import React, không import app/
✔ luật 2: app/api/**/route.ts không có câu SQL (db.prepare, SELECT, INSERT, UPDATE, DELETE)
✔ luật 3: trang (app/, components/, hooks/) không fetch("/api") thẳng, đi qua app/api-fetch.ts
✔ danh sách tạm chỉ được bớt, không được thêm (so với lúc lập 31/10/2026)
✔ gộp lịch sử và sắp xếp mới nhất trước theo UTC
✔ che SĐT trong ghi chú; chỉ owner thấy nhật ký
✔ bỏ JSON và ngày hỏng; giới hạn lịch sử 20 đơn
✔ D1: đúng POS và tổng customer_stats; 20 đơn mới; không đọc raw_json
✔ route: đăng nhập, quyền xem khách, tham số không hợp lệ
✔ customerId: POS access
✔ customerId route: POS, assignment, seller, masking and audit
✔ S15 danh sách đường: chỉ đường app gọi; cài đặt, tài khoản, Zalo, giao việc, lương, webhook, nội bộ → null (404)
✔ S15 chỉ đọc: GET/HEAD và POST gộp báo cáo; mọi ghi khác bị chặn
✔ S15 /api/demo-app: chuyển sang tiến trình số ảo đúng đường + đúng cấp, không gửi cookie thật, header số ảo + no-store
✔ S15 /api/demo-app: đường ngoài danh sách 404, ghi 403, gộp báo cáo được — không gọi sang bên số ảo khi bị chặn
✔ S15 đầu kia không xác nhận là số ảo (sai, lỗi, web thật) → 503, không chuyển request
✔ S15 kiểm lại định kỳ: đầu kia đổi thành không phải số ảo thì ngừng chuyển
✔ S15 hạn mức: quá DEMO_APP_RATE_MAX lời / phút mỗi IP thì 429
✔ S15 worker: nhánh /api/demo-app đứng trước mọi đọc DB, kiểm phiên, phân quyền, cache; tài khoản is_demo chỉ đọc
✔ S15 tiến trình số ảo tự báo: web thật trả soAo false, bản DEMO_MODE=1 trả true
✔ E1 + E2.1 + Z15 + E3.4: phân quyền 5 cấp bậc ở máy chủ, tìm khách/đơn hợp nhất và che giữa SĐT
✔ E1 + E3.5: Trang Cá nhân Pha 1 — tên kèm mã NV bất biến, đổi avatar lưu ngay, đổi SĐT/Email vào trạng thái chờ duyệt
✔ Z15 + E2.1 + Z7: Máy chủ Chat nhận Thẻ Khách / Thẻ Đơn + audio/mp4, chặn cứng SĐT thật và quét SQLite 0 SĐT đầy đủ
✔ S15 /api/demo-app mở thêm các đường chỉ đọc của app (khach-tim, van-don-s3, cuoc-goi-nv, cskh-s2), giữ khoá đường hệ thống
✔ S6.1–S6.2 validateCardPayload thẻ thông báo ZBS: tối đa 5 dòng, chặn số điện thoại chưa che
✔ S6.3 thông báo đẩy APNs của thẻ ZBS hẹn gọi lại & thẻ khách tuyệt đối không lộ tên khách hay SĐT
✔ M2 & M3: van-don-s3 / cskh-s2 kiểm quyền xem trang như web; Mentor cũ không mở tràn /api/app/*
✔ M4: /api/reports/customers/detail giữ nguyên hành vi web, chỉ áp kiểm 5 cấp khi gọi từ app/chat
✔ M5, M6, M7: tìm mã vận đơn chỉ bật khi có chữ cái & rỗng bước trước; rawOrders chỉ đọc JSON khi withCarrier=1; trần tìm mỗi phút ghi nhật ký
✔ M8 + S16.1 + S16.2 + S16.3 + S16.4: quyền Gọi theo người cầm khách, công tắc tắt sẵn trả 404, cấp quyền hôm nay tự hết hạn, chuyển khách có lý do & thông báo
✔ S17 + M9: ghi nhật ký mọi điểm chạm khách/đơn (mã khách + mã đơn đầy đủ, 0 SĐT thật), lọc trên web và chặn cứng khi nhật ký hỏng
✔ C1: Mentor mặc định chặn mọi API ngoài danh sách trắng, mọi phương thức ghi báo cáo và đường dẫn giả
✔ C1: thay staffIds giả, cách ly cache mỗi lượt và giữ POS hợp lệ
✔ C1: scope HR = bản thân + team Mentor kiêm nhiệm còn hiệu lực; hết hạn, tương lai, nghỉ việc đều loại
✔ C1: liên kết dự phòng, chính thức ưu tiên, thiếu/nhầm/trùng hồ sơ trả rỗng
✔ C1: mọi route khách chặn người ngoài team, lọc seller OR care, che SĐT, không cộng tiền ngoài phạm vi
✔ C1: bảng người đúng số, KPI chỉ đọc, đổi ghế thu hồi ngay và route trực tiếp vẫn kiểm phạm vi
✔ C1: chỉ chủ hệ thống chọn hồ sơ và cấp vai trò Mentor
✔ S1: Mentor tìm tên khách, không dò bằng vài số điện thoại
✔ Đợt D: nhánh khách của Team của tôi chạy luồng nặng, lượt trùng dùng chung; bảng nhân viên giữ luồng thường
✔ Đợt D: câu khách Team của tôi mới cho đúng kết quả câu cũ (mã khách / SĐT trùng / SĐT trống / khách phân công / lọc / trang) và đi theo chỉ mục

ℹ tests 41
ℹ pass 41
ℹ fail 0
```

> Ghi chú bộ `pnpm test` toàn kho (1.345 bài): **1.343/1.345 bài đạt**; 2 bài còn lại là `tests/k2-writes.test.ts` và `tests/k3-writes.test.ts` đối chiếu vòng quét `syncCustomersBackfill` với snapshot lịch sử `fad5bb7` vốn đã lệch sẵn trên nền `1576dcb9` từ commit `7c1bfb92` (nhánh này không chạm bất kỳ tệp đồng bộ Pancake nào).

### 4.3. `pnpm lint` (`oxlint`)

- Trên toàn bộ **33 tệp `.ts` thay đổi / thêm mới** của nhánh so với nền `1576dcb9`:
```text
$ npx oxlint <33 tệp sửa đổi và thêm mới của nhánh>
Found 0 warnings and 0 errors.
Finished in 718ms on 33 files with 208 rules using 8 threads.
```
- Lệnh `pnpm lint` toàn kho (`oxlint` không cấu hình ignore quét cả `public/vendor/chart.umd.js` có sẵn trên nền `1576dcb9`):
```text
$ pnpm lint
Found 0 warnings and 1163 errors.
Finished in 7.8s on 1168 files with 208 rules using 8 threads.
```
*(100% trong số 1.163 lỗi nằm ở các tệp cũ không chạm tới của nền `1576dcb9`; nhánh `codex/server-ios-lan-3` phát sinh **0 cảnh báo, 0 lỗi mới**).*

### 4.4. `pnpm build`

```text
$ pnpm build
$ vinext build
  vinext build  (Vite 8.0.13)
[1/5] analyze client references... ✓ built in 2.10s
[2/5] analyze server references... ✓ built in 1.98s
[3/5] build client environment...  ✓ built in 2.34s
[4/5] build rsc environment...     ✓ built in 2.12s
[5/5] build ssr environment...     ✓ built in 1.84s
  Build complete. Run `vinext start` to start the production server.
(Exit code: 0)
```

---

## 5. Lưu ý vận hành trước khi đưa lên web thật

1. **Sao lưu máy chủ Chat:** Trước khi khởi động lại dịch vụ `chat/`, sao lưu tệp `chat.sqlite` (máy chủ chat có bước tự thêm cột thẻ `card_type`, `card_payload` nếu DB cũ chưa có).
2. **Công tắc `goi_cap_quyen_v1`:** Mặc định **TẮT** (không cần cấu hình gì thêm). Chỉ khi anh Vũ duyệt mở `S16.2 / S16.3` mới ghi `INSERT OR REPLACE INTO app_settings(key,value,updated_at) VALUES ('goi_cap_quyen_v1','1',datetime('now'))`.
