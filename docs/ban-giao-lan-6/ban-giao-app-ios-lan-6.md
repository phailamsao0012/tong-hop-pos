# Bàn giao sửa ứng dụng iPhone — Lần 6 (`codex/ios-app-lan-6`, 18/12/2026)

- **Nhánh nộp:** `codex/ios-app-lan-6` (tách sạch từ nền `1576dcb9`, chỉ gồm `ios/**` và `docs/ban-giao-lan-6/**`, **`0` tệp máy chủ web**, không đụng `drizzle/**`, `wrangler*`, `.github/**`).
- **Phiên bản & số build:** **`Phiên bản 1.0.0 (Build 18)`** (`CURRENT_PROJECT_VERSION = 18` đồng bộ trên cả target ứng dụng `Megatech` và tiện ích `MegatechWidget`, tăng từ Build `17` của lần 5).
- **Nhánh & commit máy chủ cần dùng cùng:** **`codex/server-ios-lan-6` — commit `324038c8`** (`324038c821d8e64735f55fc76119176cd11cbbe5`, đã sửa `B3b` và `B4`, công tắc `goi_cap_quyen_v1` giữ nguyên mặc định TẮT). Khi web thật chưa lên commit này, ứng dụng Build `18` vẫn giữ nguyên cơ chế tương thích ngược `A2` (tự lùi về đường cũ `/api/reports/customers/detail` hoặc hiện thông báo gọn `"Máy chủ chưa cập nhật"`, không vỡ màn).
- **Kết quả biên dịch, tự kiểm & quét nhị phân `Release`:**
  - Chặn định dạng số/ngày ngoài `Format.swift` (`ios.yml`): **Đạt (`86` tệp Swift, `0` vi phạm)**.
  - `xcodebuild ... -configuration Debug`: **`BUILD SUCCEEDED`** (`0` lỗi, `0` cảnh báo).
  - `xcodebuild ... -configuration Release` (máy ảo `iphonesimulator` & thiết bị `generic/platform=iOS`): **`BUILD SUCCEEDED`** (`0` lỗi, `0` cảnh báo).
  - Tự kiểm định dạng `MEGATECH_FORMAT_TEST=1`: **`FORMAT_TEST OK 1132 cases`**.
  - Tự kiểm giải mã & đối chiếu chéo `MEGATECH_DECODE_TEST=1`: **`DECODE_TEST OK 772 cases`** (giữ trọn `750` ca cũ + `22` ca mới `demoWorldLan6` kiểm `A4` và `#1`–`#10`).
  - Quét nhị phân Mach-O bản `Release` (`#11`):
    - `TRƯỚC` (`9d7a3c35`, Build `17` Release): còn `6` chuỗi khách/SĐT mẫu (`Khách Mẫu`, `Đồng Tháp 01`, `Bến Tre 02`, `090•••1101`, `091•••2202`, `090•••0000`).
    - `SAU` (Build `18` `Release-iphonesimulator/Megatech.app/Megatech` & `Release-iphoneos/Megatech.app/Megatech`): **`0` chuỗi mẫu (`[]`)**.
- **Tuân thủ mục `E` về ảnh bàn giao & vệ sinh repo công khai:**
  - Mọi ảnh đều chụp trực tiếp từ đúng mã nguồn nộp (`TRƯỚC`: commit `9d7a3c35` Build `17`; `SAU`: commit nộp Build `18`), giữ nguyên khung màn hình gốc `1260×2736` không cắt đỉnh hay đáy (hiện rõ thanh trạng thái `09:41` trên cùng và thanh điều hướng / bàn phím dưới cùng).
  - Các màn chạy trên bản phát hành (`#1`, `#2`, `#3`, `#7`, `#8`, `#9a`, `#9b`, `#10`, `#11`) chụp trực tiếp từ bản **`Release`**.
  - 4 màn thuộc phòng chat mẫu `DemoChat` (`A4`, `#4`, `#5`, `#6` — nằm trong `#if DEBUG` dành cho bản `M Test`) đều ghi rõ **`Debug Demo`** trên nhãn ảnh và khớp 100% số liệu của bản nộp (`Khách Mẫu Đồng Tháp 01`: `3 đơn tạo · 710k · Hôm nay 08:10`; phòng `Điều hành Sale & MKT 6 POS`: `5 thành viên`; `Khách Mẫu Trà Vinh 12`: đơn gần nhất `#MT90131` · `1,31 tr`).
  - `0` SĐT thật, `0` tên khách thật, `0` email tên miền công ty, `0` khoá bí mật, `0` đường dẫn máy riêng trong nhánh.

---

## 1. Bảng tự chấm trung thực toàn bộ hạng mục Lần 6 (`A4`, `E`, `#1`–`#11`)

| Mã | Hạng mục theo `viec-sua-lan-6.md` | Tệp sửa chính | Bản chụp ảnh | Tự chấm | Ảnh đối chiếu TRƯỚC / SAU & Ca tự kiểm |
|---|---|---|---|---|---|
| **A4** | Chat Demo: gửi tin không còn tự thoát sau ~2 giây (tách việc đọc số thành viên `rooms` ra biến tạm trước khi ghi `rooms`, đồng thời cập nhật qua bản sao cục bộ trong `ChatStore.update`) | `Chat/ChatModels.swift`, `DecodeSelfTest.swift` | **Debug Demo** (`M Test`) | **Đạt** | [`./anh/cmp-a4-chat-demo-gui-tin-khong-vang.png`](./anh/cmp-a4-chat-demo-gui-tin-khong-vang.png) + `L6_A4_DEMO_SEND_APPENDED`, `L6_A4_DEMO_SEEN_NO_CRASH` |
| **E** | Ảnh bàn giao chụp trực tiếp từ đúng commit nộp, không cắt mất thanh trạng thái `09:41` hay phần dưới màn hình; ảnh phòng chat mẫu ghi rõ `Debug Demo`; số liệu khớp 100% bản nộp (`710k`, `5 thành viên`, `#MT90131`) | `MegatechApp.swift` (trả rõ `systemColorScheme` để thanh trạng thái hiện rõ trên nền sáng), toàn bộ `docs/ban-giao-lan-6/anh/*.png` | **Release** & **Debug Demo** (ghi rõ từng ảnh) | **Đạt** | Toàn bộ 13 ảnh `./anh/cmp-*.png` dưới mục 2 |
| **#1** | Cuộc gọi vừa ghi cho khách (ví dụ `Khách Mẫu Trà Vinh 12` ghi `Sim · Nghe máy`) hiện ngay ở đầu mục `Nhật ký cuộc gọi CSKH` và `Ghi chú gần nhất` trong `Hồ sơ khách hàng` (cùng `Chi tiết đơn`) | `StaffCallHistoryView.swift` (`LocalCallLedger.mergedCustomerCallLogs`), `Shared.swift`, `DemoMode.swift` | **Release** | **Đạt** | [`./anh/cmp-01-nhat-ky-cuoc-goi-ho-so-khach-tra-vinh-12.png`](./anh/cmp-01-nhat-ky-cuoc-goi-ho-so-khach-tra-vinh-12.png) + `L6_1_LOGGED_CALL_IN_CUSTOMER_PROFILE` |
| **#2** | Ô số người gọi ở tab CSKH và màn Cuộc gọi CSKH bỏ tài khoản chủ hệ thống `NV100` (giữ đúng `"4 người gọi"` của tổ CSKH `NV905–NV908`, không đội lên `"5 người gọi"`) | `StaffCallHistoryView.swift` (`isOwnerAccount`, `activeCallerCount`), `CskhHubView.swift`, `CskhViews.swift` | **Release** | **Đạt** | [`./anh/cmp-02-cskh-4-nguoi-goi-bo-tai-khoan-chu-nv100.png`](./anh/cmp-02-cskh-4-nguoi-goi-bo-tai-khoan-chu-nv100.png) + `L6_2_EXCLUDE_OWNER_NV100_CALLERS` |
| **#3** | Nút đổi bàn phím cạnh ô tìm ở `Ghi cuộc gọi` bỏ chữ lặp `"Abc ABC · Gõ chữ"`, chỉ để một nhãn gọn `"Gõ chữ"` / `"Gõ số"` (và thanh phụ trên bàn phím ghi gọn `"Đổi sang gõ chữ / tên khách"`) | `CskhHubView.swift` | **Release** | **Đạt** | [`./anh/cmp-03-ghi-cuoc-goi-nut-go-chu-mot-nhan.png`](./anh/cmp-03-ghi-cuoc-goi-nut-go-chu-mot-nhan.png) |
| **#4** | Thẻ `Báo cáo POS` không còn hiện `"+2440% so với kỳ trước"`: phân bổ đơn số ảo kỳ tháng trước hợp lý (`+13%`), đồng thời `Fmt.reasonableDelta` tự ẩn `%` (hiện `"Tỷ lệ chốt ..."`) khi kỳ trước quá nhỏ (`> 200%`) | `WidgetShared/Format.swift`, `Chat/ChatRoom.swift`, `DemoMode.swift` | **Debug Demo** | **Đạt** | [`./anh/cmp-04-the-bao-cao-pos-khong-nhay-2440-phan-tram.png`](./anh/cmp-04-the-bao-cao-pos-khong-nhay-2440-phan-tram.png) + `L6_4_SUPPRESS_SPIKE_PCT`, `L6_4_MONTH_PREV_NOT_TINY` |
| **#5** | Tin mẫu phòng `Đội CSKH & Tái mua VIP` lấy trực tiếp từ cùng bộ số ảo `DemoWorld` (`"đã gọi 12 cuộc"`), khớp 100% với tab CSKH (bỏ số cứng `348 cuộc`) | `Chat/ChatModels.swift`, `DemoMode.swift` | **Debug Demo** | **Đạt** | [`./anh/cmp-05-tin-mau-cskh-khop-12-cuoc.png`](./anh/cmp-05-tin-mau-cskh-khop-12-cuoc.png) + `L6_5_CSKH_MSG_MATCHES_12_CALLS` |
| **#6** | Giờ đơn gần nhất trên `Thẻ khách hàng` (`Khách Mẫu Đồng Tháp 01 · 3 đơn tạo · 710k · Hôm nay 08:10`) luôn nằm trước giờ đăng tin trong mọi phòng chat | `DemoMode.swift`, `Chat/ChatModels.swift` | **Debug Demo** | **Đạt** | [`./anh/cmp-06-gio-tin-the-khach-sau-gio-don-gan-nhat.png`](./anh/cmp-06-gio-tin-the-khach-sau-gio-don-gan-nhat.png) + `L6_6_CARD_MSG_AFTER_LAST_ORDER` |
| **#7** | `CSKH · Khách đang cầm`: tính `"ngày chưa chăm"` trực tiếp từ ngày cuộc gọi gần nhất (`Khách Mẫu Vĩnh Long 10` có cuộc gọi hôm nay hiện đúng **`0 ngày chưa chăm`**, bỏ số tĩnh `11 ngày`) | `DemoMode.swift`, `CskhHubView.swift`, `StaffCallHistoryView.swift` | **Release** | **Đạt** | [`./anh/cmp-07-khach-dang-cam-vinh-long-10-0-ngay.png`](./anh/cmp-07-khach-dang-cam-vinh-long-10-0-ngay.png) + `L6_7_VINH_LONG_10_ZERO_DAYS` |
| **#8** | `CSKH · Tháng này`: ô `"Nghe / K.Nghe"` đọc `goiDuoc` & `khongNgheMay` từ `/api/reports/calls`, hiện rõ **2 số tách biệt** (`30 / 6`) thay vì gộp `"36 cuộc"` / `"37 cuộc"` | `API.swift`, `CskhHubView.swift`, `StaffCallHistoryView.swift`, `DemoMode.swift` | **Release** | **Đạt** | [`./anh/cmp-08-cskh-thang-nay-tach-2-so-nghe-khong-nghe.png`](./anh/cmp-08-cskh-thang-nay-tach-2-so-nghe-khong-nghe.png) + `L6_8_MONTH_SPLIT_TWO_NUMBERS` |
| **#9** | SĐT che dùng thống nhất một kiểu `"•••"` ở cả kết quả tìm kiếm (bỏ font `.monospaced` gây chấm to `"090●●●1101"`); tại danh sách cuộc gọi `NV906`, khoá `fixedSize` + `ViewThatFits` để SĐT `"098•••5510"` luôn liền 1 dòng, không bao giờ bẻ `"098•••551 / 0"` | `WidgetShared/Format.swift`, `GlobalSearch.swift`, `StaffCallHistoryView.swift`, `CskhHubView.swift` | **Release** | **Đạt** | [`./anh/cmp-09a-tim-kiem-sdt-che-mot-kieu-cham-tron.png`](./anh/cmp-09a-tim-kiem-sdt-che-mot-kieu-cham-tron.png), [`./anh/cmp-09b-cuoc-goi-nv906-sdt-khong-xuong-dong.png`](./anh/cmp-09b-cuoc-goi-nv906-sdt-khong-xuong-dong.png) + `L6_9_MASKED_PHONE_UNIFIED_DOTS` |
| **#10** | Ghi và chụp đúng mã đơn gần nhất của `Khách Mẫu Trà Vinh 12` theo bản nộp là **`#MT90131` (`1,31 tr`)** (khớp 100% giữa `Khách vừa gọi`, `Tìm kiếm` và `Hồ sơ khách hàng`) | `docs/ban-giao-lan-6/ban-giao-app-ios-lan-6.md`, `DecodeSelfTest.swift` | **Release** | **Đạt** | [`./anh/cmp-10-tra-vinh-12-don-gan-nhat-mt90131.png`](./anh/cmp-10-tra-vinh-12-don-gan-nhat-mt90131.png) + `L6_10_TV12_LAST_ORDER_MT90131` |
| **#11** | Đưa toàn bộ chuỗi mẫu & nhánh kiểm thử vào `#if DEBUG`, dọn sạch giá trị mặc định mẫu ngoài `#if DEBUG` để tệp thực thi Mach-O bản `Release` còn **`0` chuỗi mẫu**; tăng lên **Build `18`** | `ZbsNotificationCard.swift`, `Tabs.swift`, `StaffCallHistoryView.swift`, `WidgetShared/Format.swift`, `WidgetShared/MegatechActivityAttributes.swift`, `IslandCenter.swift`, `MegatechApp.swift`, `Anim.swift`, `project.pbxproj` | **Release** | **Đạt** | [`./anh/cmp-11-release-build-18-sach-chuoi-mau.png`](./anh/cmp-11-release-build-18-sach-chuoi-mau.png) + `L6_BUILD_18_PLUS` |
| **C1 / C2** | `Q1` (lưu cuộc gọi lên web) & `S15` (`/api/demo-app` chờ lên web) | — | — | **Giữ nguyên chờ duyệt** | Đúng chỉ đạo mục kết quả lần 5 trong `viec-sua-lan-6.md`. |

---

## 2. Bộ ảnh đối chiếu TRƯỚC và SAU toàn màn hình (không cắt đỉnh/đáy, ghi rõ `Release` / `Debug Demo`)

### A4 — Chat Demo (`Debug Demo · M Test`): Gửi tin không còn tự thoát sau 2 giây
![A4 Chat Demo gửi tin không văng sau 2 giây](./anh/cmp-a4-chat-demo-gui-tin-khong-vang.png)

### Mục #1 — Hồ sơ khách hàng (`Release`): Hiện ngay cuộc gọi `Sim · Nghe máy` vừa ghi cho `Khách Mẫu Trà Vinh 12`
![Mục 1 Nhật ký cuộc gọi hồ sơ khách Trà Vinh 12](./anh/cmp-01-nhat-ky-cuoc-goi-ho-so-khach-tra-vinh-12.png)

### Mục #2 — Tab CSKH (`Release`): Giữ đúng `"4 người gọi"` của tổ CSKH, bỏ tài khoản chủ `NV100`
![Mục 2 Tab CSKH 4 người gọi bỏ tài khoản chủ NV100](./anh/cmp-02-cskh-4-nguoi-goi-bo-tai-khoan-chu-nv100.png)

### Mục #3 — Ghi cuộc gọi (`Release`): Nút đổi bàn phím chỉ để một nhãn gọn `"Gõ chữ"` (đủ thanh trạng thái & bàn phím số)
![Mục 3 Ghi cuộc gọi nút Gõ chữ một nhãn](./anh/cmp-03-ghi-cuoc-goi-nut-go-chu-mot-nhan.png)

### Mục #4 — Thẻ Báo cáo POS (`Debug Demo`): Bỏ % nhảy vọt phi lý so với kỳ trước
![Mục 4 Thẻ Báo cáo POS không nhảy vọt phần trăm](./anh/cmp-04-the-bao-cao-pos-khong-nhay-2440-phan-tram.png)

### Mục #5 — Tin mẫu phòng CSKH (`Debug Demo`): Khớp đúng `12 cuộc` gọi của tab CSKH
![Mục 5 Tin mẫu phòng CSKH khớp 12 cuộc](./anh/cmp-05-tin-mau-cskh-khop-12-cuoc.png)

### Mục #6 & E — Thẻ khách trong Chat (`Debug Demo`): Đơn gần nhất (`710k · Hôm nay 08:10`) luôn trước giờ đăng tin
![Mục 6 Thẻ khách giờ đơn gần nhất trước giờ đăng tin](./anh/cmp-06-gio-tin-the-khach-sau-gio-don-gan-nhat.png)

### Mục #7 — CSKH · Khách đang cầm (`Release`): `Khách Mẫu Vĩnh Long 10` tính đúng `"0 ngày chưa chăm"` từ cuộc gọi hôm nay
![Mục 7 Khách đang cầm Vĩnh Long 10 0 ngày chưa chăm](./anh/cmp-07-khach-dang-cam-vinh-long-10-0-ngay.png)

### Mục #8 — CSKH · Tháng này (`Release`): Ô `"Nghe / K.Nghe"` hiện rõ 2 số tách biệt (`30 / 6`)
![Mục 8 CSKH Tháng này tách 2 số Nghe và Không nghe](./anh/cmp-08-cskh-thang-nay-tach-2-so-nghe-khong-nghe.png)

### Mục #9a — Kết quả tìm kiếm (`Release`): Thống nhất một kiểu SĐT che `"090•••1101"` (bỏ chấm to `"090●●●1101"`)
![Mục 9a Kết quả tìm kiếm thống nhất kiểu SĐT che](./anh/cmp-09a-tim-kiem-sdt-che-mot-kieu-cham-tron.png)

### Mục #9b — Danh sách cuộc gọi `NV906` (`Release`): SĐT `"098•••5510"` luôn liền 1 dòng, không bẻ giữa số
![Mục 9b Cuộc gọi NV906 SĐT không xuống dòng giữa số](./anh/cmp-09b-cuoc-goi-nv906-sdt-khong-xuong-dong.png)

### Mục #10 & E — `Khách Mẫu Trà Vinh 12` (`Release`): Khớp đúng mã đơn gần nhất `#MT90131` (`1,31 tr`) & đủ thanh trạng thái
![Mục 10 Khách Mẫu Trà Vinh 12 đơn gần nhất MT90131](./anh/cmp-10-tra-vinh-12-don-gan-nhat-mt90131.png)

### Mục #11 — Bản `Release` Build `18`: `Phiên bản 1.0.0 (Build 18)` & quét nhị phân Mach-O `0` chuỗi mẫu
![Mục 11 Bản Release Build 18 sạch chuỗi mẫu](./anh/cmp-11-release-build-18-sach-chuoi-mau.png)
