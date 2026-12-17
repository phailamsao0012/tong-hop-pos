# Bàn giao sửa ứng dụng iPhone — Lần 5 (`codex/ios-app-lan-5`, 17/12/2026)

- **Nhánh nộp:** `codex/ios-app-lan-5` (tách sạch từ nền `1576dcb9`, chỉ gồm `ios/**` và `docs/ban-giao-lan-5/**`, `0` tệp máy chủ web, không đụng `drizzle/**`, `wrangler*`, `.github/workflows/**`).
- **Phiên bản & số build (`A3`):** **`1.0.0` — Build `17`** (`CURRENT_PROJECT_VERSION = 17` đồng bộ trên cả app và widget; chân trang tab `Thêm` hiển thị rõ `Phiên bản 1.0.0 (Build 17)`). Bản lần 4 trước đó là Build `16`.
- **Phụ thuộc máy chủ (`A2`):**
  - Để dùng đầy đủ đường kiểm quyền 5 cấp mới `/api/app/khach-chi-tiet` cùng các bản vá `B1–B3` và `D1`, app lần 5 đi cùng nhánh máy chủ **`codex/server-ios-lan-5` (commit `5315a26c`)**.
  - **Tương thích ngược khi lên TestFlight trước web:** Khi máy chủ web thật chưa lên commit `5315a26c` (đường `/api/app/khach-chi-tiet` trả `404`), app Build `17` tự động quay về đường cũ `/api/reports/customers/detail` (hoặc hiện thẻ trạng thái gọn `"Máy chủ chưa cập nhật"` kèm nút `"Thử lại"` khi mở từ thẻ chat chỉ có `ref`), tuyệt đối không vỡ màn hình.
- **Kết quả dựng & tự kiểm:**
  - `xcodebuild ... -configuration Debug`: **BUILD SUCCEEDED** (`0` lỗi, `0` cảnh báo).
  - `xcodebuild ... -configuration Release`: **BUILD SUCCEEDED** (`0` lỗi, `0` cảnh báo — cả bản máy ảo `Release-iphonesimulator` lẫn bản thiết bị `Release-iphoneos`).
  - Kiểm chặn định dạng số/ngày ngoài `Format.swift` (`ios.yml`): **Đạt (`0` vi phạm trên toàn bộ 86 tệp Swift)**.
  - Tự kiểm `MEGATECH_FORMAT_TEST=1`: **`FORMAT_TEST OK 1132 cases`** đạt 100%.
  - Tự kiểm `MEGATECH_DECODE_TEST=1` (gồm bộ kiểm `demoWorldLan5`): **`DECODE_TEST OK 750 cases`** đạt 100%.
- **Vệ sinh mã nguồn công khai:** `0` số điện thoại thật, `0` tên khách thật, `0` email tên miền công ty, `0` khoá bí mật, `0` đường dẫn máy riêng trong tài liệu nhánh. Toàn bộ ảnh đối chiếu dưới đây chụp toàn màn hình từ bản **`Release`** (`TRƯỚC`: Release Build 16 / Lần 3 Release; `SAU`: Release Build 17) trên dữ liệu số ảo.

---

## 1. Bảng tự chấm trung thực toàn bộ hạng mục Lần 5 (`A`, `C1–C3 / Q8`, `D`, `E`)

| Mã | Hạng mục theo `viec-sua-lan-5.md` | Tệp sửa chính | Tự chấm | Ảnh đối chiếu bản `Release` / Bài tự kiểm |
|---|---|---|---|---|
| **A1** | Nút `"Báo cáo POS"` trong phòng chat lấy số thật từ `/api/reports/overview` theo POS & kỳ đang chọn; tài khoản không có quyền `overview` thì ẩn nút; lỗi mạng báo rõ, `0` số mẫu gửi ra ngoài | `Chat/ChatRoom.swift`, `Chat/ChatExtras.swift` | **Đạt** | [`./anh/cmp-a1-bao-cao-pos-so-that.png`](./anh/cmp-a1-bao-cao-pos-so-that.png) + `L5_Q8_11_A1_NO_FAKE_POS_REPORT` |
| **A2** | `/api/app/khach-chi-tiet` gặp `404` trên web thật thì tự quay về đường cũ `/api/reports/customers/detail` hoặc báo `"Máy chủ chưa cập nhật"`, không vỡ màn; ghi rõ commit máy chủ cần đi kèm (`5315a26c`) | `API.swift`, `Shared.swift` (`CustomerDetailView`) | **Đạt** | [`./anh/cmp-a2-khach-chi-tiet-404-quay-ve-duong-cu.png`](./anh/cmp-a2-khach-chi-tiet-404-quay-ve-duong-cu.png) |
| **A3** | Tăng số build lên **Build `17`** (`CURRENT_PROJECT_VERSION = 17`) và hiện rõ `Phiên bản 1.0.0 (Build 17)` trong ứng dụng & bàn giao | `project.pbxproj`, `Tabs.swift` | **Đạt** | [`./anh/cmp-a3-tang-so-build-17.png`](./anh/cmp-a3-tang-so-build-17.png) + `L5_A3_BUILD_17_PLUS` |
| **C1** | `Q1/P1`: Cuộc gọi lưu lên web (phụ thuộc `M1`) | — | **Chưa code (theo chỉ đạo)** | Chờ anh Vũ duyệt thiết kế migration `0061/0062/0063` (`thiet-ke-m1-call-logs.md`); chưa duyệt thì chưa code theo đúng mục `C1`. |
| **C2** | `S15`: `/api/demo-app` chưa có trên web thật | — | **Giữ nguyên (theo chỉ đạo)** | Chờ nhánh `claude/demo-cho-app` lên web theo đúng mục `C2`. |
| **Q8 #5** | Số ảo · giờ: Cuộc gọi & tin chat `"hôm nay"` không có giờ tương lai | `DemoMode.swift`, `Chat/ChatModels.swift` | **Đạt** *(kiểm lại, không hỏng lại)* | [`./anh/cmp-q8-05-gio-hom-nay-khong-tuong-lai.png`](./anh/cmp-q8-05-gio-hom-nay-khong-tuong-lai.png) + `L4_Q4_NO_FUTURE_*` |
| **Q8 #6** | Hồ sơ khách: Thẻ kết quả nhật ký gọi (`"Nghe máy"` / `"Máy bận"`) và nội dung ghi chú lấy cùng một nguồn, khớp nhau 100% | `Shared.swift` (`resolvedCallOutcomeBadge`), `DemoMode.swift` | **Đạt** | [`./anh/cmp-q8-06-ho-so-khach-the-goi-khop-ghi-chu.png`](./anh/cmp-q8-06-ho-so-khach-the-goi-khop-ghi-chu.png) + `L5_Q8_6_CALL_BADGE_MATCHES_NOTE` |
| **Q8 #7** | Hồ sơ khách: Bỏ phần tỉnh/huyện bị lặp ở cuối địa chỉ (hết `"…, Đồng Tháp, Đồng Tháp"`) | `WidgetShared/Format.swift` (`Fmt.dedupAddress`), `Shared.swift` | **Đạt** | [`./anh/cmp-q8-07-ho-so-khach-dia-chi-bo-trung-tinh.png`](./anh/cmp-q8-07-ho-so-khach-dia-chi-bo-trung-tinh.png) + `L5_Q8_7_NO_DUP_PROVINCE` |
| **Q8 #8** | Tìm kiếm & Hồ sơ khách (`Khách Mẫu Đồng Tháp 01`): dùng cùng một cách đếm đơn tạo và ghi rõ `"3 đơn tạo"` | `GlobalSearch.swift`, `Chat/ChatCards.swift`, `DemoMode.swift` | **Đạt** | [`./anh/cmp-q8-08-tim-kiem-cung-cach-dem-don-tao.png`](./anh/cmp-q8-08-tim-kiem-cung-cach-dem-don-tao.png) + `L5_Q8_8_SAME_CREATED_ORDER_COUNT` |
| **Q8 #9** | Chat: Thẻ khách tính từ thời điểm đơn gần nhất thật (`"Hôm nay 08:10"` thay vì `"1 ngày trước"`) | `WidgetShared/Format.swift` (`Fmt.recentOrderStamp`), `Chat/ChatCards.swift` | **Đạt** | [`./anh/cmp-q8-09-chat-the-khach-gio-don-gan-nhat.png`](./anh/cmp-q8-09-chat-the-khach-gio-don-gan-nhat.png) + `L5_Q8_9_TODAY_STAMP` |
| **Q8 #10** | Chat: Thẻ đơn `#MT90101`, lời dẫn và dòng xem trước ở danh sách chat dùng **một trạng thái duy nhất** lấy từ đơn (`"Đã nhận"`) | `Chat/ChatCards.swift`, `Chat/ChatModels.swift` (`syncOrderCardStatus`) | **Đạt** | [`./anh/cmp-q8-10-chat-the-don-mot-trang-thai-duy-nhat.png`](./anh/cmp-q8-10-chat-the-don-mot-trang-thai-duy-nhat.png) + `L5_Q8_10_UNIFIED_ORDER_CARD_STATUS` |
| **Q8 #11** | Chat: Bỏ ảnh vẽ sẵn `"Báo cáo nhanh ca sáng 148,6 tr · 312 đơn đã xác nhận"`, dùng thẻ số liệu từ máy chủ khớp Tổng quan (cùng `A1`) | `Chat/ChatModels.swift`, `Chat/ChatRoom.swift` | **Đạt** | [`./anh/cmp-q8-11-chat-bo-anh-bao-cao-pos-ve-san.png`](./anh/cmp-q8-11-chat-bo-anh-bao-cao-pos-ve-san.png) + `L5_Q8_11_A1_NO_FAKE_POS_REPORT` |
| **Q8 #12** | Ghi cuộc gọi: Ghi xong khách rời khỏi `"Hẹn gọi lại"`; tên thẻ cuộc gọi ở tab CSKH đi theo kỳ đang lọc (`"CUỘC GỌI · THÁNG NÀY"`) | `CskhHubView.swift` (`combinedCallbacksToday`, tiêu đề theo `period.title`) | **Đạt** | [`./anh/cmp-q8-12-ghi-cuoc-goi-roi-hen-va-ten-the-theo-ky.png`](./anh/cmp-q8-12-ghi-cuoc-goi-roi-hen-va-ten-the-theo-ky.png) |
| **Q8 #13** | Ghi cuộc gọi (`Khách Mẫu Trà Vinh 12`): Kết quả tìm và `"Khách vừa gọi"` lấy cùng một đơn gần nhất (`#MT90112 · 1,31 tr`) | `API.swift`, `CskhHubView.swift`, `DemoMode.swift` | **Đạt** | [`./anh/cmp-q8-13-khach-tra-vinh-12-cung-don-gan-nhat.png`](./anh/cmp-q8-13-khach-tra-vinh-12-cung-don-gan-nhat.png) + `L5_Q8_13_SAME_LAST_ORDER_NET` |
| **Q8 #14** | Xếp hạng Marketer: Bỏ khối `"Xếp hạng marketer"` thứ hai bị lặp bên dưới; nhãn tổng khớp số tiền (`"Tổng doanh số: 9,17 tr"`) | `MarketingView.swift`, `MarketingRank.swift` | **Đạt** | [`./anh/cmp-q8-14-xep-hang-mkt-bo-lap-va-nhan-tong-doanh-so.png`](./anh/cmp-q8-14-xep-hang-mkt-bo-lap-va-nhan-tong-doanh-so.png) |
| **Q8 #15** | CSKH · Cuộc gọi NV: Chạm **1 lần** vào số cuộc gọi mở ngay màn lịch sử cuộc gọi nhân viên | `CskhHubView.swift` (`Button { nav.push(callRoute) }`) | **Đạt** | [`./anh/cmp-q8-15-cskh-cham-mot-lan-mo-cuoc-goi-nv.png`](./anh/cmp-q8-15-cskh-cham-mot-lan-mo-cuoc-goi-nv.png) |
| **D1** | Số cuộc gọi giữa tab CSKH, màn Cuộc gọi và màn chi tiết Cuộc gọi NV lấy cùng một nguồn & quy tắc đếm gộp `cuoc` (`12 == 12`, không còn `13` và `12`) | `API.swift` (`callCount`), `StaffCallHistoryView.swift` (`LocalCallLedger`), `CskhHubView.swift`, `CskhViews.swift` | **Đạt** | [`./anh/cmp-d1-so-cuoc-goi-cskh-khop-chi-tiet.png`](./anh/cmp-d1-so-cuoc-goi-cskh-khop-chi-tiet.png) + `L5_D1_COUNT_MATCH_*` |
| **D2** | `"Tổng chi tiêu"` của khách chỉ cộng đơn đã giao thành công (`[3, 16]`), cùng quy tắc với số lần mua (`0 lần mua` → `0 đ`, không còn `6,82 tr`) | `Shared.swift` (`CustomerDetailView`), `DemoMode.swift` | **Đạt** | [`./anh/cmp-d2-tong-chi-tieu-chi-cong-don-thanh-cong.png`](./anh/cmp-d2-tong-chi-tieu-chi-cong-don-thanh-cong.png) + `L5_D2_SPEND_EQ_DELIVERED_*` |
| **E · Q2** | Chụp lại ảnh `Q2` đủ toàn màn hình có **bàn phím số phần mềm** + nút `ABC · Gõ chữ`, không cắt đáy, từ bản `Release` | — | **Đạt** | [`./anh/cmp-e-q2-ghi-cuoc-goi-ban-phim-so-du-man.png`](./anh/cmp-e-q2-ghi-cuoc-goi-ban-phim-so-du-man.png) |
| **E · Q6** | Chụp lại ảnh `Q6` cả `TRƯỚC` và `SAU` đều ở đúng màn **`Lịch sử mua`**, từ bản `Release` | — | **Đạt** | [`./anh/cmp-e-q6-lich-su-mua-lan-dau-mua-lai-dung-man.png`](./anh/cmp-e-q6-lich-su-mua-lan-dau-mua-lai-dung-man.png) |
| **E · Q7** | Chụp lại ảnh `Q7` trực tiếp từ bản **`Release`** khi máy chủ chat trả HTTP `404` thật (`0` phòng mẫu) | — | **Đạt** | [`./anh/cmp-e-q7-ban-release-chat-404-khong-hien-mau.png`](./anh/cmp-e-q7-ban-release-chat-404-khong-hien-mau.png) |

---

## 2. Ảnh đối chiếu TRƯỚC và SAU toàn màn hình từ bản `Release`

### 2.1 Mục A — Phải sửa trước khi đưa TestFlight (`A1`, `A2`, `A3`)

#### A1 — Nút "Báo cáo POS" trong phòng chat lấy số thật từ máy chủ (`0` số mẫu gửi ra ngoài)
![A1 Báo cáo POS lấy số thật từ máy chủ](./anh/cmp-a1-bao-cao-pos-so-that.png)

#### A2 — Mở hồ sơ khách khi `/api/app/khach-chi-tiet` trả `404` trên web thật tự quay về đường cũ, không vỡ màn
![A2 Hồ sơ khách tự quay về đường cũ khi gặp 404](./anh/cmp-a2-khach-chi-tiet-404-quay-ve-duong-cu.png)

#### A3 — Tăng số build lên Build `17` (`Phiên bản 1.0.0 (Build 17)`)
![A3 Tăng số build lên Build 17](./anh/cmp-a3-tang-so-build-17.png)

---

### 2.2 Mục C3 (`Q8`) — 11 lỗi nhẹ (`#5` đến `#15`, mỗi dòng 1 ảnh TRƯỚC/SAU từ bản `Release`)

#### Q8 #5 — Số ảo · giờ: Cuộc gọi và tin chat hôm nay không có giờ tương lai
![Q8 #5 Không còn giờ tương lai](./anh/cmp-q8-05-gio-hom-nay-khong-tuong-lai.png)

#### Q8 #6 — Hồ sơ khách: Thẻ kết quả cuộc gọi khớp 100% nội dung ghi chú (`Máy bận`)
![Q8 #6 Thẻ kết quả nhật ký gọi khớp ghi chú](./anh/cmp-q8-06-ho-so-khach-the-goi-khop-ghi-chu.png)

#### Q8 #7 — Hồ sơ khách: Bỏ phần tỉnh bị lặp ở cuối địa chỉ (`…, Đồng Tháp`)
![Q8 #7 Địa chỉ bỏ tỉnh lặp ở cuối](./anh/cmp-q8-07-ho-so-khach-dia-chi-bo-trung-tinh.png)

#### Q8 #8 — Tìm kiếm & Hồ sơ khách: Cùng một cách đếm và ghi rõ `"3 đơn tạo"`
![Q8 #8 Tìm kiếm và hồ sơ cùng đếm đơn tạo](./anh/cmp-q8-08-tim-kiem-cung-cach-dem-don-tao.png)

#### Q8 #9 — Chat: Thẻ khách hiện thời điểm đơn gần nhất thật (`"Hôm nay 08:10"`)
![Q8 #9 Thẻ khách hiện Hôm nay 08:10](./anh/cmp-q8-09-chat-the-khach-gio-don-gan-nhat.png)

#### Q8 #10 — Chat: Thẻ đơn `#MT90101`, lời dẫn và dòng xem trước danh sách chat dùng 1 trạng thái duy nhất (`"Đã nhận"`)
![Q8 #10 Thẻ đơn MT90101 một trạng thái duy nhất](./anh/cmp-q8-10-chat-the-don-mot-trang-thai-duy-nhat.png)

#### Q8 #11 — Chat: Bỏ ảnh báo cáo vẽ sẵn `148,6 tr · 312 đơn`, thay bằng thẻ số liệu từ máy chủ khớp Tổng quan
![Q8 #11 Bỏ ảnh báo cáo POS vẽ sẵn](./anh/cmp-q8-11-chat-bo-anh-bao-cao-pos-ve-san.png)

#### Q8 #12 — Ghi cuộc gọi: Ghi xong khách rời `"Hẹn gọi lại"` & tên thẻ cuộc gọi đổi theo kỳ đang lọc (`CUỘC GỌI · THÁNG NÀY`)
![Q8 #12 Khách rời hẹn gọi lại và tên thẻ theo kỳ](./anh/cmp-q8-12-ghi-cuoc-goi-roi-hen-va-ten-the-theo-ky.png)

#### Q8 #13 — Ghi cuộc gọi (`Khách Mẫu Trà Vinh 12`): Kết quả tìm và `"Khách vừa gọi"` lấy cùng một đơn gần nhất (`1,31 tr`)
![Q8 #13 Khách Mẫu Trà Vinh 12 cùng đơn gần nhất 1,31 tr](./anh/cmp-q8-13-khach-tra-vinh-12-cung-don-gan-nhat.png)

#### Q8 #14 — Xếp hạng Marketer: Bỏ khối lặp bên dưới & đổi nhãn thành `"Tổng doanh số: 9,17 tr"`
![Q8 #14 Xếp hạng Marketer bỏ khối lặp và khớp nhãn Tổng doanh số](./anh/cmp-q8-14-xep-hang-mkt-bo-lap-va-nhan-tong-doanh-so.png)

#### Q8 #15 — CSKH · Cuộc gọi NV: Chạm 1 lần vào số cuộc gọi mở ngay màn chi tiết
![Q8 #15 Chạm 1 lần mở cuộc gọi nhân viên](./anh/cmp-q8-15-cskh-cham-mot-lan-mo-cuoc-goi-nv.png)

---

### 2.3 Mục D — Lỗi mức vừa mới thấy (`D1`, `D2`)

#### D1 — Số cuộc gọi giữa tab CSKH và màn chi tiết cuộc gọi khớp tuyệt đối (`12 == 12`)
![D1 Số cuộc gọi CSKH khớp màn chi tiết](./anh/cmp-d1-so-cuoc-goi-cskh-khop-chi-tiet.png)

#### D2 — `"Tổng chi tiêu"` của khách chỉ cộng đơn giao thành công (`0 lần mua` → `0 đ`)
![D2 Tổng chi tiêu chỉ cộng đơn giao thành công](./anh/cmp-d2-tong-chi-tieu-chi-cong-don-thanh-cong.png)

---

### 2.4 Mục E — Ảnh chụp lại đủ màn, đúng màn từ bản `Release` (`Q2`, `Q6`, `Q7`)

#### E · Q2 — Ghi cuộc gọi: Đủ toàn màn hình kèm bàn phím số phần mềm & nút `ABC · Gõ chữ` (bản `Release`)
![E Q2 Bàn phím số đủ màn hình trên bản Release](./anh/cmp-e-q2-ghi-cuoc-goi-ban-phim-so-du-man.png)

#### E · Q6 — Lịch sử mua của khách: Cả `TRƯỚC` và `SAU` đều ở đúng tab `Lịch sử mua` (bản `Release`)
![E Q6 Lịch sử mua đúng màn trên bản Release](./anh/cmp-e-q6-lich-su-mua-lan-dau-mua-lai-dung-man.png)

#### E · Q7 — Bản `Release` khi máy chủ chat trả HTTP `404` thật: `0` phòng chat mẫu
![E Q7 Bản Release khi chat trả 404 không hiện phòng mẫu](./anh/cmp-e-q7-ban-release-chat-404-khong-hien-mau.png)
