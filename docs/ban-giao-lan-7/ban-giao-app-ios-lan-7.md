# Bàn Giao Sửa App iPhone — Lần 7 (18/12/2026)

## 1. Thông tin nhánh nộp & bản dựng đi kèm

| Hạng mục | Giá trị |
|---|---|
| Nhánh app nộp | `codex/ios-app-lan-7` (tách sạch trực tiếp từ nền `1576dcb9`) |
| Phạm vi tệp trong nhánh | Chỉ `ios/**` và `docs/ban-giao-lan-7/**` (`0` tệp máy chủ, `0` `drizzle/`, `0` `wrangler*`, `0` `.github/`) |
| Phiên bản & Build app | `1.0.0` · **Build `19`** (`CURRENT_PROJECT_VERSION = 19` đồng bộ cả `Megatech` và `MegatechWidget`) |
| Máy chủ đi kèm | Nhánh `codex/server-ios-lan-6`, commit **`324038c8`** (đã kiểm ĐẠT 100% ở lần 6; lần 7 không nộp lại máy chủ) |
| Bản so sánh TRƯỚC | Nhánh `codex/ios-app-lan-6`, commit `0e6ca0a8` (**Build `18`**) |
| C1 (`Q1`) & C2 (`S15` máy chủ) | Giữ nguyên chưa code theo đúng chỉ đạo, chờ duyệt |

---

## 2. Quy chuẩn trung thực về ảnh bàn giao (Mục E & B8)

- **Ảnh đơn nguyên màn, không ghép, không cắt:** Toàn bộ **20 tệp PNG** trong `docs/ban-giao-lan-7/anh/` đều là ảnh nguyên màn hình xuất trực tiếp từ `xcrun simctl io screenshot` trên máy ảo `iPhone Air`, kích thước đúng **`1260×2736` px** (đã kiểm từng tệp bằng `sips -g pixelWidth -g pixelHeight`). Không dùng bất kỳ ảnh ghép đôi hay cắt bớt chân màn hình nào.
- **Nhãn bản dựng đúng sự thật 100%:**
  - Mọi ảnh chụp chế độ số ảo (`"Khách Mẫu"`, `DemoMode`) đều chụp từ bản biên dịch `Debug` và ghi đúng **`Debug · Demo · Build 18`** (TRƯỚC) / **`Debug · Demo · Build 19`** (SAU), vì `DemoMode.swift` nằm trọn trong `#if DEBUG`.
  - Chỉ ảnh chụp trực tiếp từ bản biên dịch `-configuration Release` mở không kèm biến môi trường (`anh/e-release-build-19-man-dang-nhap-sau.png` — mở thẳng ra màn Đăng nhập, không có nút Demo, không có chuỗi mẫu) mới ghi nhãn **`Release · Build 19`**.

---

## 3. Bảng tổng hợp kết quả sửa Lần 7

| Mã | Nội dung yêu cầu | Chỗ sửa chính | Tự chấm |
|---|---|---|---|
| **A5** | App không còn theo chế độ Tối của iPhone do đọc `@Environment(\.colorScheme)` trong `struct MegatechApp: App` | `MegatechApp.swift`: bỏ biến `@Environment(\.colorScheme)` trong `struct App`, trả về `.preferredColorScheme(!signedIn \|\| lock.locked ? .dark : nil)` để tự theo chế độ Sáng/Tối của iPhone cả khi đang mở lẫn khi mở lại từ đầu | **Đạt** |
| **E & B8** | Ảnh bàn giao ghi đúng nhãn `Debug · Demo · Build N` cho số ảo, chỉ ghi `Release` cho bản Release thật; nộp từng ảnh đơn đủ màn `1260×2736` không ghép, không cắt | Nộp 20 ảnh đơn nguyên màn `1260×2736` px trong `docs/ban-giao-lan-7/anh/`; ghi nhãn trung thực cho từng ảnh; bổ sung `.padding(.bottom, 84)` ở `CustomerDetailView` (`Shared.swift`) để cuộn cuối trang luôn thấy trọn nút `Gọi` trên thanh tab | **Đạt** |
| **B1** | CSKH · Khách đang cầm: chữ `"0 ngày chưa chăm"` đọc ngược nghĩa với khách vừa chăm hôm nay | `CskhHubView.swift`, `CskhViews.swift`: khi `days < 1`, hiển thị **`"Đã chăm hôm nay"`** màu xanh (xếp gọn 2 dòng bằng đúng bề rộng cột để tên POS bên trái không bị ép xuống dòng) | **Đạt** |
| **B2** | Cùng cuộc gọi của Vĩnh Long 10: hồ sơ khách và danh sách cuộc gọi NV906 lệch nhau 1–2 phút | `DemoMode.swift`, `Chat/ChatModels.swift`: thêm `DemoMode.sessionAnchorDate()` neo cố định một mốc thời gian trong suốt phiên Demo trong ngày để mọi màn hình đọc cùng một giờ cuộc gọi chính xác tới từng phút | **Đạt** |
| **B3** | Hồ sơ Vĩnh Long 10 ghi `"Chưa mua · 0 lần mua"`, `Mua thành công: 0`, `Đơn tạo / chốt: 3 / 3` mâu thuẫn với cuộc gọi hôm nay `"khách chốt đơn tái mua"` | `DemoMode.swift`: đồng bộ lịch sử mua Vĩnh Long 10 gồm 2 đơn trước đã giao thành công (`#MT90154` Lần đầu, `#MT90140` Mua lại 1) + 1 đơn tái mua `#MT90126` do `NV906` chốt hôm nay ngay sau cuộc gọi -> hiện **`"Đã mua hàng · 2 lần mua"`**, `Tổng chi tiêu: 11,16 tr`, `Đơn tạo / chốt: 3 / 3`, `Mua thành công: 2`, `Hoàn / hủy: 0 / 0` | **Đạt** |
| **B4** | CSKH · Tháng này: ô `"Sim / Zalo"` ghi `"Pancake CRM"`, chưa tách 2 số như kỳ Hôm nay | `API.swift`, `CskhHubView.swift`, `StaffCallHistoryView.swift`, `DemoMode.swift`: trả và cộng gộp `sim` / `zalo` theo từng nhân sự ở `/api/reports/calls`, hiển thị **`24 / 12`** ở kỳ Tháng này | **Đạt** |
| **B5** | Tổng quan: dòng `"số Pancake đồng bộ 12:22 18/12"` rơi vào giờ tương lai so với giờ máy | `DemoMode.swift`: bỏ toàn bộ chuỗi giờ cứng `12:22` / `12:20` / `12:30`, tính `w.syncedAt` động luôn lùi 2 phút trước mốc phiên (`<= giờ máy hiện tại`) | **Đạt** |
| **B6** | Tổng quan ghi `"3 khách quá 20 ngày chưa ghi chú"`, CSKH ghi `"2 khách quá 20 ngày"` | `DemoMode.swift`: thống nhất `/api/reports/cskh-badge` dùng đúng phạm vi khách do đội CSKH phụ trách như `/api/reports/care` -> cả Tổng quan lẫn CSKH đều hiện **`2 khách`** (khớp trên cả toàn hệ thống và khi lọc từng POS) | **Đạt** |
| **B7** | CSKH · Hẹn gọi lại: cả 4 khách đều cùng giờ `14:30` | `DemoMode.swift`: rải 4 lịch hẹn gọi lại hôm nay sang 4 khung giờ khác nhau xếp tăng dần (`13:45`, `14:30`, `15:30`, `16:30`) | **Đạt** |

---

## 4. Bằng chứng ảnh nguyên màn `1260×2736` TRƯỚC và SAU

### A5. Chế độ Tối của iPhone (đổi trực tiếp khi đang mở & khi đóng hẳn mở lại từ đầu)

- **TRƯỚC (`Debug · Demo · Build 18`):** Máy ảo đã bật chế độ Tối (`appearance dark`) nhưng app vẫn kẹt nền Sáng.
- **SAU (`Debug · Demo · Build 19`):** Chuyển ngay sang giao diện Tối khi bật Tối lúc app đang mở, và vào thẳng giao diện Tối khi tắt hẳn app mở lại từ đầu.

| TRƯỚC (`Debug · Demo · Build 18` · `1260×2736`) | SAU — bật Tối khi đang mở (`Debug · Demo · Build 19` · `1260×2736`) | SAU — mở lại từ đầu ở chế độ Tối (`Debug · Demo · Build 19` · `1260×2736`) |
|---|---|---|
| ![A5 trước](anh/a5-che-do-toi-truoc.png) | ![A5 sau đang mở](anh/a5-che-do-toi-dang-mo-sau.png) | ![A5 sau mở lại từ đầu](anh/a5-che-do-toi-mo-lai-tu-dau-sau.png) |

---

### E & B8. Bản Release thật (`Release · Build 19`) mở thẳng màn Đăng nhập, sạch 100% số ảo

- Chụp trực tiếp từ gói `Release-iphonesimulator/Megatech.app` (**`Release · Build 19`**), khởi chạy không kèm biến môi trường: sau hiệu ứng logo mở thẳng màn Đăng nhập, không có nút vào Demo, nhị phân Mach-O sạch `0` chuỗi mẫu.

| Bản Release thật (`Release · Build 19` · `1260×2736`) | Chân trang ghi Build 19 (`Debug · Demo · Build 19` · `1260×2736`) |
|---|---|
| ![Release Build 19](anh/e-release-build-19-man-dang-nhap-sau.png) | ![Chân trang Build 19](anh/build-19-them-chan-trang-sau.png) |

---

### B1. CSKH · Khách đang cầm: `"0 ngày chưa chăm"` → `"Đã chăm hôm nay"`

| TRƯỚC (`Debug · Demo · Build 18` · `1260×2736`) | SAU (`Debug · Demo · Build 19` · `1260×2736`) |
|---|---|
| ![B1 trước](anh/b1-cskh-khach-dang-cam-truoc.png) | ![B1 sau](anh/b1-cskh-khach-dang-cam-sau.png) |

---

### B2 & B3. Giờ cuộc gọi Vĩnh Long 10 khớp tuyệt đối giữa Cuộc gọi NV906 và Hồ sơ khách; lịch sử mua khớp cuộc gọi chốt đơn tái mua & hiện trọn nút Gọi

- **Kịch bản kiểm thực tế trên máy ảo:** Mở màn `Cuộc gọi của NV906` ở cuối phút, đợi đồng hồ hệ thống nhảy sang phút kế tiếp rồi mới chuyển sang `Hồ sơ khách hàng · Khách Mẫu Vĩnh Long 10`:
  - **TRƯỚC (`Debug · Demo · Build 18`):** Đồng hồ nhảy `12:03` → `12:04` làm giờ cuộc gọi bị trôi từ `11:17` thành `11:18`; hồ sơ ghi `0 đ · 0 lần mua · Chưa mua`, `Đơn tạo / chốt: 3 / 3` nhưng `Mua thành công: 0`.
  - **SAU (`Debug · Demo · Build 19`):** Đồng hồ nhảy `12:04` → `12:05` nhưng cả hai màn vẫn giữ đúng một giờ **`11:18 18/12/2026`**; hồ sơ ghi **`11,16 tr · 2 lần mua · Đã mua hàng`**, `Đơn tạo / chốt: 3 / 3`, `Mua thành công: 2`, `Giá trị TB đơn: 5,58 tr`, `Hoàn / hủy: 0 / 0`; cuộn cuối trang thấy trọn đơn tái mua `#MT90126` (`11:19 18/12`, `Đã xác nhận`) và nút **`Gọi 098•••5510`** không bị che.

| TRƯỚC — NV906 ghi `11:17` (`Debug · Demo · Build 18` · `1260×2736`) | TRƯỚC — Hồ sơ lệch sang `11:18` & `Chưa mua · 0 đ` (`Debug · Demo · Build 18` · `1260×2736`) |
|---|---|
| ![B2 NV906 trước](anh/b2-nv906-cuoc-goi-vinh-long-10-truoc.png) | ![B2 B3 Hồ sơ trước](anh/b2-b3-ho-so-vinh-long-10-truoc.png) |

| SAU — NV906 ghi `11:18` (`Debug · Demo · Build 19` · `1260×2736`) | SAU — Hồ sơ giữ đúng `11:18` & `Đã mua hàng · 2 lần mua` (`Debug · Demo · Build 19` · `1260×2736`) | SAU — Cuối hồ sơ hiện đơn `#MT90126` & trọn nút `Gọi` (`Debug · Demo · Build 19` · `1260×2736`) |
|---|---|---|
| ![B2 NV906 sau](anh/b2-nv906-cuoc-goi-vinh-long-10-sau.png) | ![B2 B3 Hồ sơ sau](anh/b2-b3-ho-so-vinh-long-10-sau.png) | ![B3 nút Gọi đầy đủ](anh/b3-ho-so-vinh-long-10-nut-goi-day-du-sau.png) |

---

### B4. CSKH · Tháng này: tách 2 số `"Sim / Zalo"` (`24 / 12`) thay vì `"Pancake CRM"`

| TRƯỚC (`Debug · Demo · Build 18` · `1260×2736`) | SAU (`Debug · Demo · Build 19` · `1260×2736`) |
|---|---|
| ![B4 trước](anh/b4-cskh-thang-nay-sim-zalo-truoc.png) | ![B4 sau](anh/b4-cskh-thang-nay-sim-zalo-sau.png) |

---

### B5 & B6. Tổng quan: giờ đồng bộ Pancake không vượt quá giờ máy (`12:02 <= 12:04`) & thống nhất `"2 khách quá 20 ngày"` khớp tab CSKH

- **TRƯỚC (`Debug · Demo · Build 18`):** Máy đang `12:03` nhưng chân đề mục ghi `số Pancake đồng bộ 12:22 18/12` (giờ tương lai); thẻ cảnh báo ghi `3 khách quá 20 ngày chưa ghi chú` (lệch với `2 khách quá 20 ngày` ở tab CSKH).
- **SAU (`Debug · Demo · Build 19`):** Máy đang `12:04`, ghi `số Pancake đồng bộ 12:02 18/12` (`<= giờ máy`); thẻ cảnh báo ghi **`2 khách quá 20 ngày chưa ghi chú`**, thống nhất 100% với `2 khách quá 20 ngày` ở tab CSKH.

| TRƯỚC — Đầu trang Tổng quan (`Debug · Demo · Build 18` · `1260×2736`) | SAU — Đầu trang Tổng quan (`Debug · Demo · Build 19` · `1260×2736`) |
|---|---|
| ![B6 B5 đầu trang trước](anh/b6-tong-quan-khach-qua-20-ngay-truoc.png) | ![B6 B5 đầu trang sau](anh/b6-tong-quan-khach-qua-20-ngay-sau.png) |

| TRƯỚC — Khối 4 bộ phận & giờ đồng bộ (`Debug · Demo · Build 18` · `1260×2736`) | SAU — Khối 4 bộ phận & giờ đồng bộ (`Debug · Demo · Build 19` · `1260×2736`) |
|---|---|
| ![B5 trước](anh/b5-tong-quan-gio-dong-bo-truoc.png) | ![B5 sau](anh/b5-tong-quan-gio-dong-bo-sau.png) |

---

### B7. CSKH · Hẹn gọi lại hôm nay: rải 4 khung giờ tự nhiên (`13:45`, `14:30`, `15:30`, `16:30`) thay vì cả 4 cùng `14:30`

| TRƯỚC (`Debug · Demo · Build 18` · `1260×2736`) | SAU (`Debug · Demo · Build 19` · `1260×2736`) |
|---|---|
| ![B7 trước](anh/b7-cskh-hen-goi-lai-truoc.png) | ![B7 sau](anh/b7-cskh-hen-goi-lai-sau.png) |

---

## 5. Kết quả lệnh kiểm tra kỹ thuật

```text
1. Cổng grep định dạng số/ngày CI (.github/workflows/ios.yml):
CI_GREP_GATE OK (86 files)

2. Build Debug Simulator + Release Simulator + Release Device (unsigned):
DEBUG_SIM_BUILD: errors=0 warnings=0 (CFBundleVersion=19)
RELEASE_SIM_BUILD: errors=0 warnings=0 (appBuild=19 widgetBuild=19)
RELEASE_DEV_BUILD: errors=0 warnings=0 (appBuild=19 widgetBuild=19)

3. Bộ tự kiểm thử định dạng & giải mã / đối chiếu số ảo Lần 2–Lần 7:
FORMAT_TEST OK 1132 cases
DECODE_TEST OK 812 cases

4. Quét nhị phân Mach-O bản Release (Simulator & Thiết bị thật):
BINARY_SCAN Release-iphonesimulator: hits=0 []
BINARY_SCAN Release-iphoneos: hits=0 []
```
