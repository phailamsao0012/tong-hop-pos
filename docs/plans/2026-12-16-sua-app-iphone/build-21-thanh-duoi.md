# Build 21: thanh dưới 7 mục, tách Sale khỏi CSKH

Anh Vũ chọn 22/12/2026 16h01: **Kiểu 2: 7 mục** và **Sửa cả 7** (phần app là 3 mục ở phần B).
Nền: `codex/ios-app-lan-8` d4b3eac3 (Build 20). Nhánh làm: `codex/ios-app-lan-9`. Build 21, bản 1.0.0.

Lời anh Vũ (15h44): "thanh ở dưới là vẫn tổng quan, cskh, tin nhắn, sale, khác / hoặc có kiểu khác mà thêm được vận đơn với mkt… có cách nào để cho hàng thành 1 hàng liền mạch, ấn vào đâu nổi lên đấy, cho nó tiện tiện, đẹp đẹp, chớ hiện tại xấu quá trời".

Mẫu bấm thử: https://claude.ai/artifact/QpoJ2VJkQdjTtaxdvT7KKe (điện thoại bên phải). Số trong mẫu là số ảo.

## A. Thanh dưới

| Mã | Làm gì | Xong khi |
| --- | --- | --- |
| T1 | 7 mục, đúng thứ tự: Tổng quan, Sale, CSKH, MKT, Vận đơn, Tin nhắn, Khác. "Thêm" đổi tên thành "Khác". | Đủ 7 mục trên iPhone 17 Pro Max và iPhone SE, chữ không cắt, không xuống dòng |
| T2 | Tự vẽ thanh, không dùng thanh của `TabView` (quá 5 mục iPhone sẽ dồn vào "More"). Một dải liền sát hai mép và sát đáy máy. | Không còn thanh hệ thống, không có khe hở quanh thanh |
| T3 | Mục đang chọn nằm trong vòng tròn xanh nổi lên, mép thanh cong lên ôm vòng tròn. Đổi mục thì vòng tròn trượt sang, có nhún nhẹ. | Giống mẫu ở cả nền sáng và nền tối; quay phim 60 hình/giây không giật |
| T4 | Màu: nền sáng vòng tròn #186932, hình trong vòng trắng; nền tối vòng tròn #7dbe34, hình trong vòng xanh đen. Mục khác màu xám sẵn có (`Palette.muted`). | Đo màu trên ảnh chụp |
| T5 | Bật Giảm chuyển động thì đổi ngay, không trượt. | Thử trong Cài đặt |
| T6 | Ô bấm mỗi mục cao từ 44pt, chiếm hết bề ngang phần của mục. Có tên cho VoiceOver, đọc được mục đang chọn và số tin chưa đọc. Chữ thanh không phóng to theo cỡ chữ máy; nhấn giữ thì hiện tên to (`accessibilityShowsLargeContentViewer`). | Bật VoiceOver đi hết 7 mục |
| T7 | Người không có quyền bộ phận nào thì không thấy mục đó, các mục còn lại giãn đều. Dùng đúng quyền đang có cho trang bộ phận, không thêm quyền mới. | Tài khoản CSKH, Sale, MKT, Vận đơn, chủ hệ thống: mỗi loại 1 ảnh |
| T8 | Sale và MKT mở thẳng trang bộ phận đã có (`Route.dept(.sale)`, `Route.dept(.mkt)`) làm trang gốc. Mỗi mục có đường đi riêng, bấm lại mục đang mở thì về đầu trang. | Vào sâu 2 trang ở Sale, sang CSKH rồi quay lại vẫn ở trang cũ; bấm lại Sale thì về đầu |
| T9 | Số tin chưa đọc vẫn ở Tin nhắn. Mở bàn phím trong chat thì thanh ẩn, không che ô gõ. Trong phòng chat thì giữ cách ẩn/hiện như Build 20. | Gõ tin ở phòng chat, ô gõ không bị che |
| T10 | Đường dẫn cũ `megatech://` và bấm thông báo vẫn mở đúng chỗ. Thêm `megatech://sale` và `megatech://mkt`. Nhớ tab lần trước vẫn chạy, máy đang lưu tab cũ mở lên không lỗi. | Bảng thử từng đường dẫn |
| T11 | Nội dung cuộn được hết, dòng cuối không nằm dưới thanh. | Cuộn đáy 7 trang |

## B. Số trên app

| Mã | Làm gì | Xong khi |
| --- | --- | --- |
| S1 | Ô đầu trang Tổng quan (`Home.swift`, `inDayHeroCard`) đang cộng Sale với CSKH. Tách thành 2 ô cạnh nhau: Doanh thu Sale, Doanh thu CSKH, mỗi ô có số đơn chốt. | Không còn chỗ nào trên app cộng Sale với CSKH thành một số |
| S2 | "% so hôm qua" phải lấy hôm nay và hôm qua từ cùng một nguồn, cắt cùng giờ. Máy chủ không có số hôm qua cắt cùng giờ thì bỏ dòng %. | Ghi rõ nguồn của 2 số trong báo cáo |
| S3 | Bảng cuộc gọi: nhận chủ hệ thống theo quyền của tài khoản, không so mã nhân viên viết cứng trong code. Sửa hết các chỗ dùng chung (`activeCallerCount`, `mergedStaff`, `CskhHubView`, `CskhViews`). | Tìm trong code không còn mã nhân viên viết cứng ngoài số ảo |

Vận đơn tải chậm sửa ở máy chủ, app không phải đổi.

## C. Giữ nguyên

- Không đổi cách tính, tên số, quyền xem. Không đổi API.
- Thông báo tin nhắn của Build 20 giữ nguyên.
- Không thêm thư viện.

## D. Nộp

- Debug, Release máy ảo, Release thiết bị: 0 lỗi, 0 cảnh báo. DECODE_TEST và FORMAT_TEST đạt.
- Ảnh trước và sau bằng số ảo: 7 mục nền sáng, 1 ảnh nền tối, iPhone SE, 5 loại tài khoản; 1 phim đổi mục.
- Báo Đầu não commit và bảng tự kiểm. Đầu não kiểm đạt mới tải lên TestFlight nội bộ. Chưa nộp App Store.
