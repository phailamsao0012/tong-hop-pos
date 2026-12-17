# Việc phải sửa lần 4: app iPhone + máy chủ (17/12/2026)

Gửi bên làm app. Một file này là đủ.

Bản đã kiểm: máy chủ `codex/server-ios-lan-3` (`90573173`), app `codex/ios-app-lan-3` (`27932c4a`), cùng nền `1576dcb9`.

## Kết quả lần 3

Lần này sửa đúng hướng, phần lớn đã đạt. Kiểm lại bằng máy, không dựa vào bảng tự chấm:

- Máy chủ: typecheck đạt; lint 1163 lỗi bằng nền, không thêm; build đạt; test 1344/1345 (bài hỏng là bài chập chờn có sẵn, chạy riêng đạt). Câu "k2-writes, k3-writes hỏng sẵn trên nền" trong bàn giao không đúng: hai bài đó đạt.
- App: build 0 lỗi 0 cảnh báo. 17 điểm kiểm lại: 13 Đạt, 4 Chưa đạt. S8, S14, lọc 1 POS không hỏng lại. 8/12 ảnh "sau" khớp bản tự dựng.
- Đã đạt: M2, M3, M6, M7, M8/S16.1, M9/S17 (trừ chỗ ghi kép bên dưới), P2 (4 chỗ lệch số), P3, P4, P5, P7 (nút quay lại), P8, P10.

Ảnh nút Gọi đúng yêu cầu (người không cầm khách thấy nút mờ):

![S16.1 nút Gọi mờ với người không cầm khách](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-sua-app-iphone/anh-lan-4/cmp-s16-1-nut-goi-nguoi-khong-cam-khach.jpg)

## A. Máy chủ: 3 việc PHẢI sửa trước khi lên web

| # | Chỗ | Vấn đề | Cần sửa |
|---|---|---|---|
| N1 | `chat/app.ts`, `chat/lib/kho.ts` | Người dùng thường gửi được tin loại `zbs` (thẻ "hệ thống"). Hai nút trên thẻ là chuỗi tự do, không qua kiểm link. Tức là giả được thẻ hệ thống kèm link lạ. | Đường gửi tin của người dùng từ chối loại `zbs`. Chỉ đường nội bộ của hệ thống được gửi. Nút trên thẻ phải qua kiểm link. Có test cho trường hợp bị chặn. |
| N2 | `lib/reports/customer-find.ts`, tra mã vận đơn | Vẫn chạy với mọi chuỗi liền 6–32 ký tự có chữ cái mà không ra kết quả, ví dụ gõ tên không dấu viết liền. Câu này đọc JSON gốc mọi đơn gửi 30 rồi 120 ngày, không chỉ mục. Trần 1200 ms chỉ kiểm giữa hai câu, không ngắt được câu đang chạy. | Chỉ chạy khi chuỗi có CẢ chữ và số, dạng mã vận đơn. Tốt hơn: đề xuất lưu mã vận đơn ra cột riêng có chỉ mục (cần migration, phải ghi rõ trong bàn giao để duyệt, không tự làm). |
| N3 | `app/api/reports/customers/detail` | Web giờ ghi `customer.view` trong route, trong khi worker đã ghi sẵn. Mỗi lần mở hồ sơ thành 2 dòng nhật ký. | Route chỉ ghi khi gọi từ app hoặc chat. |

## B. Máy chủ: trả hành vi web về như cũ

| # | Chỗ | Vấn đề | Cần sửa |
|---|---|---|---|
| N4 | `app/api/reports/customer-detail` | Trước đây người không có quyền trang Khách mà mở bằng `ref` luôn bị 403. Giờ được xem nếu là người cầm, người bán hoặc cùng team. Đây là NỚI quyền trên web, plan không cho. | Web giữ 403 như cũ. Quyền mới chỉ áp cho đường `/api/app/*`. |
| N5 | cùng 2 route trên | App và web chỉ phân biệt bằng tham số `from=app` hoặc header do người gọi tự khai. | Tách hẳn: app gọi đường riêng dưới `/api/app/`, không dùng chung route web rồi rẽ nhánh theo tham số. |
| N6 | `customers/detail` | Mỗi lần mở chạy thêm câu kiểm quyền gọi, kể cả khi đã bị chặn POS. | Kiểm POS trước, bị chặn thì dừng. |

## C. Máy chủ: phần sau công tắc `goi_cap_quyen_v1` (đang TẮT, giữ TẮT)

Sửa trước khi xin bật. Chưa sửa thì không bật.

| # | Vấn đề | Cần sửa |
|---|---|---|
| N7 | "Chuyển khách" sửa thẳng người cầm trong bảng khách của web. Lần đồng bộ Pancake sau sẽ ghi đè lại, chuyển khách tự mất. | Lưu ở bảng riêng (cần migration, ghi rõ để duyệt). Không sửa bảng khách đồng bộ từ Pancake. |
| N8 | Không có dòng khách thì tự thêm một khách "local-…" vào bảng khách thật. Dòng này lọt vào báo cáo. | Bỏ hẳn việc thêm dòng. |
| N9 | Khoá lưu quyền gọi chứa số điện thoại đầy đủ, nằm trong bảng cài đặt, bảng này đi vào sao lưu. | Dùng mã khách hoặc mã tham chiếu, không dùng số. |
| N10 | Gửi tin hệ thống thật vào chat cho người nhận. | Giữ, nhưng chỉ khi công tắc bật và có test. |

## D. Máy chủ: còn nợ

- **M1. Lưu cuộc gọi lên web + ghi ngược Pancake: CHƯA LÀM** (bên làm tự ghi). Đây là việc sếp cần nhất. Lần 4 phải nộp: thiết kế bảng `call_logs` (đề xuất migration để duyệt trước), đường lưu, đường sửa/hoàn tác, ghi ngược Pancake có tiền tố "[Web · mã NV]".
- **Số đo trên dữ liệu giả không đủ.** Nộp sẵn một file lệnh đo (chỉ đọc) cho 4 câu: tra mã vận đơn; danh sách đơn `basis=sent` 1 tháng 6 POS; Vận đơn theo ngày × hãng 1 tháng; tìm khách theo đuôi số và theo tên. Bên nghiệm thu sẽ chạy trên dữ liệu thật.

## E. App: 4 điểm chưa đạt + lỗi mới

| # | Chỗ | Vấn đề |
|---|---|---|
| Q1 | P1 ghi cuộc gọi | Đã lưu bền trong máy, nhưng chưa gửi lên web. Đi cùng M1. |
| Q2 | P6 ghi cuộc gọi | Bàn phím tự lên nhưng là bàn phím chữ. Ô tìm phải lên bàn phím số trước, có nút đổi sang chữ. |
| Q3 | P9 nút trên thẻ thông báo | Bấm thì đổi POS nhưng không đổi kỳ theo thẻ. |
| Q4 | P7 danh sách cuộc gọi | Đã có nút quay lại, nhưng dữ liệu mẫu có cuộc gọi ở giờ tương lai (thấy ngay trong ảnh bàn giao). |
| Q5 | Bảng nhân sự CSKH | Các dòng cộng ra 3 cuộc, ô tổng ghi 4. |
| Q6 | Lịch sử mua của khách | Nhãn "Lần đầu" và "Mua lại" gắn sai thứ tự. |
| Q7 | Bản phát hành | Khi máy chủ chat trả 404, app hiện phòng chat mẫu với số viết sẵn. Bản phát hành không được hiện dữ liệu mẫu. Sửa trước khi đưa TestFlight. |
| Q8 | 11 lỗi nhẹ | Sẽ bổ sung danh sách ở lần sau, không chặn lần 4. |

Ảnh bàn giao P7 (còn cuộc gọi giờ tương lai) và P6 (bàn phím chữ):

![P7 danh sách cuộc gọi](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-sua-app-iphone/anh-lan-4/cmp-p7-cuoc-goi-nv-nut-quay-lai.jpg)

![P6 ghi cuộc gọi](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-sua-app-iphone/anh-lan-4/cmp-p6-ghi-cuoc-goi-moi-pos-ban-phim.jpg)

Bàn giao ghi "Đạt" cho P1, P6, P7, P9: chưa đúng.

## Thứ tự làm

1. N1, N2, N3 (chặn lên web).
2. N4, N5, N6 (trả web về như cũ).
3. M1 + Q1: nộp thiết kế bảng trước, duyệt rồi mới code.
4. Q2–Q7.
5. N7–N10 (sau công tắc, vẫn tắt).

## Điều kiện bàn giao (như lần 3)

- Mỗi điểm có ảnh hoặc kết quả lệnh TRƯỚC và SAU, ảnh nằm trong nhánh.
- Chưa làm thì ghi "Chưa làm". Không ghi "hỏng sẵn trên nền" khi chưa chạy trên nền.
- Chạy đủ `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build`.
- Không đổi quyền xem, cách tính, tên nghiệp vụ của web. Cần migration thì ĐỀ XUẤT trong bàn giao, không tự thêm.
- Công tắc `goi_cap_quyen_v1` mặc định tắt. Chỉ anh Vũ cho bật.
- Repo công khai: không số thật, tên khách, số điện thoại, khoá.
