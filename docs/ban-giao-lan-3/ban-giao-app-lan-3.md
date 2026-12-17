# Bàn giao sửa lần 3 — Nhánh App iPhone (`codex/ios-app-lan-3`)

- **Ngày nộp:** `17/12/2026`
- **Nhánh nộp:** `codex/ios-app-lan-3` (nền `1576dcb9`, sửa tiếp toàn bộ kết quả kiểm từ `codex/ios-app-lan-2` `a300e17a`)
- **Phạm vi tệp trong nhánh:** Chỉ `ios/**` và hồ sơ bàn giao `docs/ban-giao-lan-3/**` (`0` tệp mã nguồn máy chủ web bị chạm).
- **Build & Cảnh báo:** `0 lỗi, 0 cảnh báo` ở cả hai cấu hình `Debug` (máy ảo `iPhone Air`) và `Release` (`generic/platform=iOS`).
- **Bảo mật repo công khai:** `0` số điện thoại thật, `0` tên khách thật, `0` email mẫu đuôi tên miền công ty (toàn bộ dùng `.test`), `0` đường dẫn máy cá nhân (toàn bộ ảnh nằm trong `./anh/` cùng nhánh).

---

## 1. Bảng tự chấm Phần C (`P1–P10`) & Phần B trên App (`S16`, `S17`)

| Mã | Chỗ cần sửa | Tự chấm | TRƯỚC (`a300e17a`) | SAU (`codex/ios-app-lan-3`) |
|---|---|---|---|---|
| **P1** | Ghi cuộc gọi (mục A) | **Đạt lưu bền trên máy / Chưa làm phần lưu lên web & Pancake (`M1`)** | Chỉ giữ `localCalls` trong RAM, tắt app mở lại là mất; bàn giao lần 2 ghi nhầm "Đạt". | Lưu bền xuống ổ đĩa thiết bị qua `CallDraftStore` (kèm `FileProtectionType.complete`, chỉ lưu SĐT che giữa & `customerRef`), tắt app mở lại giữ nguyên 100% ở cả phiên thật và phiên Demo. Phần đường máy chủ `call_logs` + ghi ngược Pancake (`M1`, `B1–B6`) ghi rõ **Chưa làm**. |
| **P2** | S15 số Demo (4 chỗ lệch số + đồng bộ `/api/demo-app`) | **Đạt** | 1) Thẻ ZBS cảnh báo hoàn Oxytetra ghi `12 đơn · 21,4 tr · 7,6%`, bấm vào ra `5 đơn`; 2) Tab Vận đơn chia 2 đơn hoàn cho 3 đơn Sale ra `66,7%`; 3) Bảng Marketer cộng `Số ĐT` 4 người ra `13` nhưng Tổng ghi `11`; 4) `ROAS` giữa `Sections`, `Marketing` và `Chat` lệch nhau. | 1) Khi máy chủ trả `x-thp-so-ao: 1`, `DemoMode.fetch` dùng trọn phản hồi `/api/demo-app/` (không trộn với kho cục bộ); 2) Thẻ ZBS đọc trực tiếp từ `DemoMode.zbsAlertSnapshot()` → đúng **`5 đơn · hoàn 40,0%`**; 3) `VanDonTabView` tính hoàn tháng trên tổng đơn xuất `monthCarriers.total` (`2 / 5 = 40,0%`); 4) `Số ĐT` và `Chi phí QC` cộng tính tuyệt đối (`Σ marketer == Σ team == Σ ngày == Tổng`), **1 số ROAS duy nhất** trên toàn app. |
| **P3** | S7.3 — Tên POS và tên nhân viên bị cắt ở "Khách đang cầm" | **Đạt** | `PosLabel` và tên nhân viên bị bó `lineLimit(1)` nên cắt `...` khi tên dài. | Bổ sung `allowWrap: true` cho `PosLabel` và mở hiển thị đầy đủ tên POS + tên kèm mã nhân viên ở cả `CskhHubView` và `CareView`. |
| **P4** | Lọc 1 POS — Nhãn `"Chi phí quảng cáo … của mọi POS"` sai | **Đạt** | Đang lọc 1 POS vẫn hiện số hoặc câu `"Chi phí là của mọi POS"`. | Khi lọc 1 POS, ô Chi phí QC và ROAS hiện `"—"` kèm chú thích rõ `"Chưa tách chi phí riêng từng POS (chọn Tất cả POS để xem)"` đồng nhất ở `Departments`, `MarketingView`, `HomeFeed`, `Terms`. |
| **P5** | Điều kiện bàn giao C3 — Đổi email mẫu công ty sang đuôi `.test` | **Đạt** | Còn email mẫu đuôi `.vn` của công ty trong `Format.swift` và `FormatSelfTest.swift`. | Đổi toàn bộ sang `@megatech.test`; rà quét toàn thư mục `ios/` trả về `0` kết quả. |
| **P6** | Ghi cuộc gọi — Chỉ tìm trong POS đang lọc; chạm lần đầu không lên bàn phím | **Đạt** | Truyền `posIds` đang lọc vào hộp Ghi cuộc gọi; thiếu `.defaultFocus` nên mở hộp phải chạm thêm mới lên phím. | Luôn tìm khách trên **mọi POS được phép** (`posIds: []`) khi mở `QuickCallLogSheet`, và gắn `@FocusState` + `.defaultFocus` tự bật bàn phím ngay khi hộp mở. |
| **P7** | Màn danh sách cuộc gọi nhân viên (`S7`) không có nút quay lại | **Đạt** | `.toolbar(.hidden, for: .navigationBar)` nhưng thiếu `ChildHeader` nên kẹt màn hình. | Gắn `ChildHeader(title: screenTitle, parent: "CSKH", eye: false)` ở đầu `StaffCallHistoryView`, có nút `< CSKH` quay lại rõ ràng. |
| **P8** | Mất mạng vẫn hiện số `0` thay vì báo mất mạng | **Đạt** | `TodayOverviewMergedSection` và `CskhHubView` vẫn vẽ thẻ `0 đ` / `0 đơn` bên dưới khi mất mạng và chưa có dữ liệu. | Khi mất mạng mà chưa có dữ liệu nền, chỉ hiện `StateView` báo mất mạng kèm nút `"Thử lại"`, tuyệt đối không vẽ số `0 đ` giả. |
| **P9** | Nút trên thẻ thông báo bấm là đổi bộ lọc cả app không báo | **Đạt** | `ZbsActionRouter` ghi đè thẳng `nav.pos` / `nav.period` toàn app không thông báo. | Các màn con (`sale`, `sale-team`, `unconfirmed`) mở theo phạm vi riêng không đụng bộ lọc chung; các tab gốc (`van-don`, `mkt`, `overview`) khi đổi bộ lọc luôn hiện băng báo **`"Đang lọc từ thẻ thông báo: …"`** kèm nút **`"Về bộ lọc cũ"`** 1 chạm. |
| **P10** | Tổng quan — Chip `%` bị cắt chữ | **Đạt** | Huy hiệu `%` và `ROAS` trên thẻ bộ phận thiếu `fixedSize(horizontal: true, vertical: false)` nên bị ép cắt mép phải. | Khoá `lineLimit(1).fixedSize(horizontal: true, vertical: false)` cho toàn bộ chip `%`, `DeltaPill`, `ROAS` trên `Home`, `Departments`, `OverviewParts`, `Kit`. |
| **S16.1** | Nút Gọi chỉ cho người đang cầm khách hoặc cấp trên | **Đạt** | Ai xem được đơn/khách đều thấy nút Gọi sáng và lấy được số. | Ở cả `OrderDetailView` và `CustomerDetailView`: khi `canDial == false`, nút Gọi bị khoá mờ, ngay dưới nút ghi rõ **`"Khách do <mã NV> đang cầm"`**, SĐT luôn che giữa; gọi thẳng API trả `403`. Cấp trên (`Leader`/`Mentor`/`Giám đốc`/`Chủ hệ thống`) gọi thẳng bình thường. |
| **S16.2 & S16.3** | Cấp quyền gọi & Chuyển khách (làm đủ nhưng ẩn sau công tắc `goi_cap_quyen_v1` mặc định TẮT) | **Đạt** | Chưa có. | Mặc định công tắc tắt (`goiCapQuyenEnabled == false`): **không hiện bất kỳ nút nào** trên app, API trả `404`. Khi bật thử công tắc trên môi trường số ảo: hiện đầy đủ `"Cho người khác gọi"` (hôm nay / 7 ngày / tới khi thu lại), `"Chuyển khách"` (bắt buộc nhập lý do), `"Thu lại quyền"` và 2 danh sách `"Tôi đã cho ai gọi"` · `"Tôi được cho gọi khách nào"`. |
| **S17** | Gửi sự kiện xuất / sao chép mã vận đơn & danh sách về nhật ký máy chủ | **Đạt** | Chép mã vận đơn chưa báo nhật ký `list.share`. | `TrackingCopyBadge` và `ExportButton` (`API.logExport`) gửi `POST /api/app/nhat-ky-xuat` để máy chủ ghi `audit_log` đầy đủ loại danh sách và số dòng. |

---

## 2. Ảnh & Kết quả lệnh đối chiếu TRƯỚC và SAU (lưu trực tiếp trong `./anh/`)

### 2.1. `P1` & `P3` — CSKH: Lưu cuộc gọi bền xuống ổ máy + Không cắt tên POS / nhân viên ở "Khách đang cầm"

![Đối chiếu Trước và Sau P1 & P3](./anh/cmp-p1-p3-cskh-luu-ben-va-khach-cam.png)

### 2.2. `P2 (1)` — Thẻ cảnh báo ZBS Oxytetra khớp 100% số đơn (`5 đơn · hoàn 40,0%`)

![Đối chiếu Trước và Sau P2 thẻ cảnh báo ZBS](./anh/cmp-p2a-the-canh-bao-zbs-khop-so.png)

### 2.3. `P2 (2)` & `P9` — Vận đơn Oxytetra hoàn `2 / 5 = 40,0%` (hết lỗi `66,7%`) + Băng báo đổi bộ lọc từ thẻ thông báo

![Đối chiếu Trước và Sau P2 Vận đơn & P9 Băng báo bộ lọc](./anh/cmp-p2b-p9-vandon-40pct-va-bang-bo-loc.png)

### 2.4. `P2 (3 & 4)` — Marketing: `Số ĐT` cộng tính khớp 100% (hết lệch `11` với `13`) & `ROAS` đồng nhất một số duy nhất

![Đối chiếu Trước và Sau P2 Số ĐT & ROAS](./anh/cmp-p2c-mkt-sdt-va-roas-dong-nhat.png)

### 2.5. `P4` — Lọc 1 POS: Bỏ nhãn sai `"của mọi POS"`, hiển thị rõ chưa tách chi phí riêng từng POS

![Đối chiếu Trước và Sau P4 lọc 1 POS](./anh/cmp-p4-loc-1-pos-chi-phi-qc.png)

### 2.6. `P5` — Điều kiện bàn giao C3: Đổi email mẫu công ty sang đuôi `.test`

- **TRƯỚC (`a300e17a`):** Trong `ios/Megatech/WidgetShared/Format.swift` (dòng 127) và `ios/Megatech/Megatech/FormatSelfTest.swift` (dòng 267) còn 1 chuỗi email mẫu dạng tên người kèm đuôi tên miền công ty `.vn`.
- **SAU (`codex/ios-app-lan-3`):**
```text
$ grep -rn "megatech\.vn" ios/
(0 kết quả — đã đổi sang nv.mau@megatech.test)
```

### 2.7. `P6` — Ghi cuộc gọi: Tìm khách xuyên mọi POS được phép + Tự mở bàn phím ngay lần chạm đầu

![Đối chiếu Trước và Sau P6 Ghi cuộc gọi](./anh/cmp-p6-ghi-cuoc-goi-moi-pos-ban-phim.png)

### 2.8. `P7` — Màn danh sách cuộc gọi nhân viên (`S7`): Có thanh tiêu đề và nút `< CSKH` quay lại

![Đối chiếu Trước và Sau P7 nút quay lại](./anh/cmp-p7-cuoc-goi-nv-nut-quay-lai.png)

### 2.9. `P8` — Khi mất mạng: Báo mất mạng + nút Thử lại, không hiện số `0 đ` giả

![Đối chiếu Trước và Sau P8 mất mạng](./anh/cmp-p8-mat-mang-khong-hien-so-0.png)

### 2.10. `P10` — Tổng quan: Chip `%` và huy hiệu co giãn nguyên vẹn, không bị cắt

![Đối chiếu Trước và Sau P10 chip phần trăm](./anh/cmp-p10-tong-quan-chip-phan-tram.png)

### 2.11. `S16.1 + M8` — Nút Gọi: Người không cầm khách bị khoá mờ + ghi `"Khách do NV905 đang cầm"`

![Đối chiếu Trước và Sau S16.1 nút Gọi người không cầm khách](./anh/cmp-s16-1-nut-goi-nguoi-khong-cam-khach.png)

### 2.12. `S16.1 & S16.2/3 (Công tắc mặc định TẮT)` — Cấp trên gọi thẳng được, ẩn sạch toàn bộ nút cấp quyền/chuyển khách

![Đối chiếu Đồng nghiệp B và Leader khi công tắc tắt mặc định](./anh/cmp-s16-1-leader-va-cong-tac-tat-san.png)

### 2.13. `S16.2 & S16.3 (Kiểm thử khi bật thử công tắc goi_cap_quyen_v1)` — Cấp quyền gọi hôm nay & Chuyển khách có lý do

![Kiểm thử bật công tắc goi_cap_quyen_v1 trên bản thử số ảo](./anh/cmp-s16-2-3-thu-bat-cong-tac-cap-quyen.png)

---

## 3. Kết quả Build & Bộ tự kiểm tự động trên máy ảo

```text
=== 1. Debug Simulator Build (iPhone Air) ===
** BUILD SUCCEEDED ** (0 errors, 0 warnings)

=== 2. Release Generic iOS Build ===
** BUILD SUCCEEDED ** (0 errors, 0 warnings)

=== 3. Kiểm quy ước định dạng & dữ liệu công khai ===
grep -rn "megatech\.vn" ios/ -> 0 hits
NumberFormatter / DateFormatter / .formatted( ngoài Format.swift -> 0 hits

=== 4. Tự kiểm định dạng & giải mã + bất biến P1, P2, M6, S16 ===
FORMAT_TEST OK 1127 cases
DECODE_TEST OK 661 cases
```
