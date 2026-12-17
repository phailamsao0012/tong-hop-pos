# Việc sửa lần 5: app iPhone + máy chủ (kiểm bản lần 4 ngày 17/12/2026)

Bản kiểm: máy chủ `codex/server-ios-lan-4` (646a5935), app `codex/ios-app-lan-4` (d57c9d46), cùng nền 1576dcb9.
Giữ nguyên các mục đã đạt. Chỉ sửa đúng danh sách dưới. Mỗi mục phải có ảnh TRƯỚC/SAU chụp từ bản **Release**.

## Kết quả lần 4
- **Máy chủ**: N1–N10 đạt (N9 đạt một phần). typecheck đạt, test 1349/1349, lint bằng nền, build / build:pc / build:chat đạt. Không đụng drizzle, migrations, wrangler, workflows.
- **App**: Debug và Release đều 0 lỗi, 0 cảnh báo; 679 ca tự kiểm đạt. 13 Đạt, 3 Chưa đạt, Q8 chưa làm.
- Đã đạt: Q2 bàn phím số, Q3 đổi cả POS lẫn kỳ, Q4 hết giờ tương lai, Q5 bảng CSKH khớp tổng, Q6 Lần đầu / Mua lại, Q7 Release không còn phòng chat mẫu. Các mục đạt ở lần 3 không mục nào hỏng lại.

## A. Phải sửa trước khi đưa TestFlight

**A1. Nút "Báo cáo POS" trong phòng chat gửi số viết sẵn vào phòng thật.**
Bấm nút này, kể cả ở bản Release, gửi vào phòng thật một thẻ số cố định (148,6 tr, 312 đơn). Đây là số giả, người đọc sẽ tưởng là số thật.
- Sửa: lấy số thật từ máy chủ theo POS và kỳ đang chọn. Chưa có API thì ẩn nút ở bản Release.
- Bản Release không được có số mẫu nào gửi ra ngoài.
- Lỗi này có từ trước lần 3.

**A2. App gọi `/api/app/khach-chi-tiet` mà web thật chưa có.**
- App lần 4 chỉ chạy đúng khi máy chủ lần 4 đã lên web. Đưa app lên TestFlight trước thì mở hồ sơ khách sẽ lỗi.
- Sửa: khi gặp 404 ở đường này thì quay về đường cũ hoặc báo "Máy chủ chưa cập nhật", không vỡ màn hình.
- Ghi rõ trong bàn giao: app lần 5 cần máy chủ commit nào.

**A3. Tăng số build mỗi lần nộp.**
Lần 2, 3 và 4 đều là "M Test 1.0.0 build 16", nên không biết iPhone đang cài bản nào. Mỗi lần nộp phải tăng build (lần 5 dùng build 17 trở lên) và ghi build trong bàn giao.

## B. Máy chủ: sửa trước khi bật công tắc chuyển khách (goi_cap_quyen_v1)
Công tắc đang tắt nên 2 lỗi này chưa chạy. Vẫn phải sửa trong lần 5.

**B1. Ô "lý do" chuyển khách chưa chặn số điện thoại.**
- `lib/reports/call-access.ts`, hàm `transferCustomerHolder`: ô lý do nhận chữ tự do tới 240 ký tự.
- Chữ này được lưu vào app_settings hoặc bảng override (có trong bản sao lưu), audit_log, tin chat và thông báo app. Nhân viên gõ số khách vào lý do là số đầy đủ lọt ra các chỗ đó.
- Sửa: trả 400 hoặc che SĐT (dùng lại `RAW_PHONE_RE`), kèm test.

**B2. Băm mã khách không có khoá bí mật.**
- `safeCustomerGrantKeyId` dùng SHA-256 của chuỗi cố định ("megatech-cid:pos:cid"). Khi mã khách trông giống SĐT, thử hết dải số Việt Nam là dò ngược ra.
- Sửa: dùng HMAC với khoá bí mật sẵn có, cùng khoá với `phoneRef`. Không tạo khoá mới.

**B3. Nên sửa luôn:**
- `customer-find.ts` khoảng dòng 422: `canAccessCustomer` chạy trong vòng lặp kết quả tìm khách, mỗi dòng đọc lại công tắc. Đọc công tắc 1 lần rồi truyền vào.
- `listCallDelegationState` và `revoke` tra khách bằng mã đã băm thì không ra khách: cấp trên không thu lại được quyền. Lưu kèm mã gốc ở chỗ an toàn, hoặc tra bằng cả hai.

## C. App: chưa đạt

**C1. Q1/P1: cuộc gọi chỉ lưu trên máy, chưa lên web.**
Phụ thuộc M1. Bản thiết kế M1 (`docs/ban-giao-lan-4/thiet-ke-m1-call-logs.md`, migration đề xuất 0061/0062/0063) đang chờ anh Vũ duyệt. Chưa có duyệt thì **chưa code**. Có duyệt sẽ báo riêng.

**C2. S15: `/api/demo-app` chưa có trên web thật.**
Phần máy chủ ở nhánh `claude/demo-cho-app` đang chờ lên web, không phải lỗi của bên làm app. Giữ nguyên, không sửa.

**C3. Q8: 11 lỗi nhẹ chưa làm.** Lần 4 chưa có danh sách chi tiết, đây là danh sách đủ (số thứ tự theo báo cáo kiểm lần 3, dùng số ảo).
Sửa gộp 1 lần trong bản lần 5, cùng A, B, D, E.

| # | Màn | Chỗ chưa ổn | Cần sửa thành |
|---|---|---|---|
| 5 | Số ảo · giờ | Cuộc gọi 18:37, 20:33, 21:44 và tin chat 09:53, 10:01 ghi "hôm nay" trong khi đồng hồ máy mới 09:41. | Đã đạt ở Q4 lần 4: chỉ kiểm lại, không hỏng lại. |
| 6 | Hồ sơ khách | Nhật ký gọi gắn thẻ "Nghe máy" nhưng ghi chú lại là "Máy bận". | Thẻ kết quả và ghi chú phải khớp nhau. Số ảo sửa cho đúng, và kết quả lấy từ cùng một trường. |
| 7 | Hồ sơ khách | Địa chỉ lặp tỉnh, ví dụ "…, Đồng Tháp, Đồng Tháp". Lỗi này có từ lần 2. | Bỏ phần trùng: tỉnh hoặc huyện đã có ở cuối thì không nối thêm. |
| 8 | Tìm kiếm | Khách Mẫu Đồng Tháp 01: kết quả tìm ghi "2 đơn", hồ sơ ghi Đơn tạo 3. | Hai chỗ dùng cùng một cách đếm. Ghi rõ là "đơn tạo" hay "đơn thành công". |
| 9 | Chat | Thẻ khách ghi "1 ngày trước" trong khi đơn gần nhất là 08:10 hôm nay. | Tính từ thời điểm đơn gần nhất thật: "Hôm nay 08:10". |
| 10 | Chat | Thẻ đơn #MT90101 ghi "Đã nhận" mà lời dẫn nói "thẻ đơn chờ xuất kho". Dòng xem trước ở danh sách chat lại ghi "Đã xác nhận". Lỗi này có từ lần 2. | Một trạng thái duy nhất, lấy từ đơn. Lời dẫn và dòng xem trước dùng đúng trạng thái đó. |
| 11 | Chat | Ảnh "Báo cáo nhanh ca sáng 148,6 tr · 312 đơn đã xác nhận" là ảnh vẽ sẵn, không khớp số Tổng quan. | Làm cùng A1: số lấy từ máy chủ, hoặc bỏ ảnh mẫu. |
| 12 | Ghi cuộc gọi | Ghi xong, khách vẫn nằm ở "Hẹn gọi lại 14:30". Thẻ ghi "Cuộc gọi hôm nay" trong khi đang lọc Tháng này. | Ghi xong thì khách rời khỏi danh sách hẹn (hoặc đánh dấu đã gọi). Tên thẻ đi theo kỳ đang lọc. |
| 13 | Ghi cuộc gọi | Khách Mẫu Trà Vinh 12: đơn gần nhất 1,31 tr ở kết quả tìm, 1,94 tr ở "Khách vừa gọi". | Hai chỗ lấy cùng một đơn gần nhất. |
| 14 | Xếp hạng Marketer | Khối "Xếp hạng marketer" thứ hai còn lặp bên dưới (có từ lần 2). Dòng cuối ghi "Tổng đơn duy nhất: 9,17 tr": nhãn nói đơn nhưng số là tiền. | Bỏ khối lặp. Nhãn khớp số: "Tổng doanh số: 9,17 tr" hoặc hiện số đơn. |
| 15 | CSKH · Cuộc gọi NV | Chạm vào số cuộc gọi lần đầu không mở, phải chạm lần hai mới mở. | Chạm một lần là mở. |

Mỗi dòng cần ảnh TRƯỚC/SAU từ bản Release.

## D. App: lỗi mức vừa mới thấy

**D1. Số cuộc gọi lệch:** màn chi tiết cuộc gọi ghi 12, tab CSKH ghi 13 cho cùng người, cùng kỳ. Hai chỗ phải lấy cùng một nguồn, cùng một cách đếm.

**D2. "Tổng chi tiêu" của khách cộng cả đơn chưa mua thành công.**
Có khách hiện 6,82 tr mà "0 lần mua". Chỉ cộng đơn đã giao thành công, cùng quy tắc với số lần mua.

## E. Ảnh bàn giao lần 4 chưa đúng
- Ảnh Q2 bị cắt mất bàn phím.
- Ảnh TRƯỚC của Q6 không phải màn lịch sử mua.
- Ảnh Q7 chụp bản Debug, không phải Release.

Lần 5: chụp đủ màn, đúng màn, từ bản Release, ghi build số mấy.

## Điều kiện bàn giao (giữ như cũ)
- Hai nhánh tách riêng: máy chủ (không có `ios/**`) và app (chỉ `ios/**` + docs).
- Không đụng drizzle, migrations, wrangler, workflows. Cần migration thì ĐỀ XUẤT trong bàn giao.
- Máy chủ phải đạt typecheck, test, lint không tăng, build / build:pc / build:chat.
- Không đưa số thật, tên khách, SĐT, khoá vào code, ảnh hay tài liệu.
