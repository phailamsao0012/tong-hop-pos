# Bàn giao sửa ứng dụng iPhone — Lần 4 (`codex/ios-app-lan-4`, 17/12/2026)

- **Nhánh nộp:** `codex/ios-app-lan-4` (tách sạch từ nền `1576dcb9`, chỉ gồm `ios/**` và `docs/ban-giao-lan-4/**`, `0` tệp máy chủ web).
- **Nhánh máy chủ đi kèm:** `codex/server-ios-lan-4` (đã sửa `N1–N10`, nộp thiết kế `M1 + Q1` `call_logs` chờ duyệt migration, kèm lệnh đo chỉ đọc 4 câu truy vấn).
- **Kết quả dựng & tự kiểm:**
  - `xcodebuild ... -configuration Debug`: **BUILD SUCCEEDED** (`0` lỗi, `0` cảnh báo).
  - `xcodebuild ... -configuration Release`: **BUILD SUCCEEDED** (`0` lỗi, `0` cảnh báo — `DemoChat` đã khoá trong `#if DEBUG`, không biên dịch vào bản phát hành).
  - Tự kiểm định dạng `MEGATECH_FORMAT_TEST=1` và giải mã/đối chiếu số `MEGATECH_DECODE_TEST=1` (gồm bộ kiểm `demoWorldLan4`): **Đạt 100%**.
- **Vệ sinh mã nguồn công khai:** `0` số điện thoại thật, `0` tên khách thật, `0` email tên miền nội bộ, `0` khoá bí mật, `0` đường dẫn máy cá nhân trong tài liệu nhánh.

---

## 1. Bảng tự chấm trung thực (Mục E — `Q1..Q8` & `N5`)

| Mã | Hạng mục theo `viec-sua-lan-4.md` | Tệp sửa chính | Tự chấm | Ảnh đối chiếu / Bài tự kiểm |
|---|---|---|---|---|
| **Q1** | `P1` ghi cuộc gọi: đã lưu bền trong máy, gửi đồng bộ lên web (đi cùng `M1`) | `ios/Megatech/Megatech/CskhHubView.swift` | **Chưa làm phần gửi lên web** *(đã lưu bền trên ổ máy; nộp thiết kế bảng `call_logs` & API chờ duyệt migration trước khi code theo đúng thứ tự dòng 76)* | Lưu bền đĩa kiểm qua `L3_P1_PERSIST_DISK`; thiết kế đồng bộ web xem ở nhánh máy chủ `docs/ban-giao-lan-4/thiet-ke-m1-call-logs.md`. |
| **Q2** | `P6` ghi cuộc gọi: ô tìm khách phải tự lên **bàn phím số** trước, có nút đổi sang bàn phím chữ | `ios/Megatech/Megatech/CskhHubView.swift` (`DualKeyboardCustomerSearchField`) | **Đạt** | [`./anh/cmp-q2-ghi-cuoc-goi-ban-phim-so.png`](./anh/cmp-q2-ghi-cuoc-goi-ban-phim-so.png) |
| **Q3** | `P9` nút trên thẻ thông báo: bấm phải đổi đồng bộ **cả POS lẫn Kỳ** theo thẻ (và hoàn tác về đúng kỳ cũ) | `Tabs.swift` (`opsPeriod`), `VanDonTabView.swift`, `ZbsNotificationCard.swift` | **Đạt** | [`./anh/cmp-q3-the-thong-bao-doi-ca-pos-va-ky.png`](./anh/cmp-q3-the-thong-bao-doi-ca-pos-va-ky.png) + `L4_Q3_OPS_PERIOD_CHANGED`, `L4_Q3_OPS_PERIOD_REVERTED` |
| **Q4** | `P7` danh sách cuộc gọi: giữ nút quay lại và dữ liệu mẫu **không còn cuộc gọi/đơn hàng nào ở giờ tương lai** | `ios/Megatech/Megatech/DemoMode.swift` | **Đạt** | [`./anh/cmp-q4-cuoc-goi-khong-con-gio-tuong-lai.png`](./anh/cmp-q4-cuoc-goi-khong-con-gio-tuong-lai.png) + `L4_Q4_NO_FUTURE_*`, `L4_Q4_NO_FUTURE_HOURLY_BARS` |
| **Q5** | Bảng nhân sự CSKH: tổng các dòng "Cuộc gọi" khớp tuyệt đối 100% với ô "Tổng cuộc gọi" (không còn lệch `3` và `4`, `4` và `5`) | `ios/Megatech/Megatech/CskhHubView.swift` | **Đạt** | [`./anh/cmp-q5-bang-nhan-su-cskh-cong-khop-tong.png`](./anh/cmp-q5-bang-nhan-su-cskh-cong-khop-tong.png) |
| **Q6** | Lịch sử mua của khách: nhãn `"Lần đầu"` gắn ở đơn thành công cũ nhất, `"Mua lại 1, 2…"` tăng dần theo thời gian (danh sách vẫn xếp mới nhất lên đầu) | `ios/Megatech/Megatech/DemoMode.swift`, `Shared.swift` (`OrderTimeline`) | **Đạt** | [`./anh/cmp-q6-lich-su-mua-lan-dau-mua-lai.png`](./anh/cmp-q6-lich-su-mua-lan-dau-mua-lai.png) + `L4_Q6_DESC_TIMELINE`, `L4_Q6_RANK_ORDER` |
| **Q7** | Bản phát hành (`Release`): khi máy chủ chat trả `404`, tuyệt đối không hiện phòng chat mẫu hay số viết sẵn | `Chat/ChatModels.swift`, `Chat/ChatList.swift` | **Đạt** | [`./anh/cmp-q7-ban-phat-hanh-chat-404-khong-hien-mau.png`](./anh/cmp-q7-ban-phat-hanh-chat-404-khong-hien-mau.png) + build `Release` `0` lỗi `0` cảnh báo |
| **N5** | App tách hẳn sang gọi `GET /api/app/khach-chi-tiet`, không còn gọi chung `/api/reports/customers/detail` của web | `ios/Megatech/Megatech/API.swift`, `DemoMode.swift` | **Đạt** | `L4_N5_KHACH_CHI_TIET`, `L4_N5_LOCKED_403`, `L4_N5_MASKED_PHONE` |
| **Q8** | 11 lỗi nhẹ | — | **Chờ danh sách đợt sau** | Theo `viec-sua-lan-4.md` dòng 62: *"Sẽ bổ sung danh sách ở lần sau, không chặn lần 4."* |

---

## 2. Ảnh đối chiếu TRƯỚC và SAU từng mục (cùng màn hình, số liệu ảo)

### 2.1 Q2 (`P6`) — Ghi cuộc gọi: Mở bàn phím SỐ trước + nút đổi nhanh sang bàn phím CHỮ

- **Nguyên nhân cũ:** `TextField` mặc định dùng bàn phím chữ QWERTY và SwiftUI không tự đổi bàn phím đang mở khi vẫn giữ focus.
- **Cách sửa:** Bọc `UITextField` trong `DualKeyboardCustomerSearchField` với mặc định `.numberPad` ngay khi bung sheet, gọi `reloadInputViews()` khi bấm nút **`ABC · Gõ chữ`** (ngay cạnh ô tìm) hoặc nút trên thanh phụ phía trên bàn phím (`inputAccessoryView`) để chuyển tức thì qua lại giữa bàn phím số và bàn phím chữ mà không rớt tiêu điểm.

![Q2 bàn phím số trước có nút đổi sang chữ](./anh/cmp-q2-ghi-cuoc-goi-ban-phim-so.png)

---

### 2.2 Q3 (`P9`) — Nút trên thẻ thông báo ZBS: Đổi đồng bộ cả POS lẫn Kỳ trên tab Vận đơn

- **Nguyên nhân cũ:** `VanDonTabView` giữ `@State private var period: Period = .month` cục bộ, không nghe theo `AppNav`, nên khi bấm nút thẻ ZBS (`app://van-don?period=today&pos=sieu-vo-gao`) chỉ có `POS` đổi còn `Kỳ` vẫn kẹt ở `"Tháng này"`.
- **Cách sửa:** Bổ sung `opsPeriod: Period = .month` vào `AppNav` (mở tab Vận đơn bình thường vẫn mặc định `"Tháng này"` chuẩn S3.1), đồng bộ `ZbsActionRouter` và nút `"Về bộ lọc cũ"` (`previousOpsPeriod`) để đổi và hoàn tác chính xác cả `POS` lẫn `Kỳ`.

![Q3 thẻ thông báo đổi cả POS và kỳ](./anh/cmp-q3-the-thong-bao-doi-ca-pos-va-ky.png)

---

### 2.3 Q4 (`P7`) — Danh sách cuộc gọi nhân viên: Giữ nút quay lại & 0 cuộc gọi ở giờ tương lai

- **Nguyên nhân cũ:** `DemoMode.buildWorld` gán cứng mảng giờ `8..21` cho toàn bộ 22 cuộc gọi của `today`, sinh ra các mốc `18:37`, `20:33` vượt quá giờ thực tế trên máy.
- **Cách sửa:** Tính trần phút hiện tại theo múi giờ Việt Nam (`maxTodayTotalMin = curHourVN * 60 + curMinVN - 3`), kẹp toàn bộ cuộc gọi và đơn hàng của `today` nằm gọn từ đầu ca tới trước giờ hiện tại (0 mốc tương lai trên cả danh sách lẫn biểu đồ cột theo giờ hôm nay), và dồn dải đầy đủ `8h–21h` sang ngày `yesterday` đã khép ca.

![Q4 danh sách cuộc gọi không còn giờ tương lai](./anh/cmp-q4-cuoc-goi-khong-con-gio-tuong-lai.png)

---

### 2.4 Q5 — Bảng nhân sự CSKH: Cộng các dòng khớp tuyệt đối 100% với ô "Tổng cuộc gọi"

- **Nguyên nhân cũ:** Ô `"Tổng cuộc gọi"` cộng thêm `filteredLocalCalls.count` (cuộc gọi nhân viên vừa ghi trên máy), nhưng bảng `"Nhân sự CSKH"` bên dưới chỉ vẽ `staffList.prefix(8)` từ API nên thiếu mất số cuộc vừa ghi trên máy (`3` so với `4`, hoặc `4` so với `5`).
- **Cách sửa:** Bổ sung dòng hiển thị rõ các cuộc gọi vừa ghi trên thiết bị vào bảng `"Nhân sự CSKH"`, bỏ cắt ngầm `.prefix(8)`, và tính `totalCalls` trực tiếp từ tổng các dòng hiển thị để tổng bảng và ô tổng luôn khớp tuyệt đối 100%.

![Q5 bảng nhân sự CSKH cộng khớp tổng cuộc gọi](./anh/cmp-q5-bang-nhan-su-cskh-cong-khop-tong.png)

---

### 2.5 Q6 — Lịch sử mua của khách: Nhãn "Lần đầu" và "Mua lại" đúng thứ tự thời gian

- **Nguyên nhân cũ:** `DemoMode` gán `"successRank": idx + 1` trực tiếp theo chỉ số mảng đang xếp từ mới xuống cũ (và gắn cả lên đơn chưa giao), khiến đơn mới nhất bị gắn `"Lần đầu"` còn đơn cũ nhất bị gắn `"Mua lại"`.
- **Cách sửa:** Đồng bộ 100% theo `lib/reports/customer-report.ts` trên máy chủ: danh sách `OrderTimeline` xếp mới nhất lên trên (`createdAt` giảm dần), còn `successRank` chỉ đánh trên các đơn giao thành công (`statusCode` thuộc `[3, 16]`) xếp theo `createdAt` **tăng dần** (`1 = Lần đầu` ở đơn cũ nhất dưới đáy, `2 = Mua lại 1`, `3 = Mua lại 2` ở các đơn mới hơn phía trên).

![Q6 lịch sử mua gắn nhãn Lần đầu và Mua lại đúng thứ tự](./anh/cmp-q6-lich-su-mua-lan-dau-mua-lai.png)

---

### 2.6 Q7 — Bản phát hành (`Release`): Máy chủ Chat trả `404` không bao giờ hiện dữ liệu mẫu

- **Nguyên nhân cũ:** Nhánh `catch where Self.isNotFound(error)` trong `ChatStore.load` gọi `DemoChat.make(me: me)` ngay cả ngoài chế độ Demo và trong bản `Release`, làm hiện 6 phòng chat mẫu cùng các con số viết sẵn khi máy chủ chat chưa mở (`404`).
- **Cách sửa:** Khoá toàn bộ `enum DemoChat` vào `#if DEBUG ... #endif` (bản `Release` không còn mã dữ liệu mẫu trong binary) và khi gặp `404` thì xoá rỗng `rooms = []`, `people = []`, `demo = false`, hiện thông báo trạng thái kèm nút `"Thử kết nối lại"` sạch sẽ.

![Q7 bản phát hành khi chat trả 404 không hiện phòng mẫu](./anh/cmp-q7-ban-phat-hanh-chat-404-khong-hien-mau.png)
