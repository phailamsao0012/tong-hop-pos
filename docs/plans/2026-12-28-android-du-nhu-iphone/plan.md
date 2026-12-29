# Plan: app Android đủ như iPhone

Ngày 28/12/2026. Anh Vũ chọn hướng "Đủ như iPhone" lúc 22h01. Người làm: Tổ app iOS (app), Tổ web tổng (máy chủ). Chưa làm gì cho tới khi anh duyệt plan này.

## 1. Anh cần gì
Nhân viên dùng máy Android có app như bản iPhone: đăng nhập, đúng giao diện theo bộ phận và vai trò, đủ 7 mục thanh dưới, Top 3, Tin nhắn có thông báo. Làm đủ rồi mới phát.

## 2. Hiện trạng
- Mã Android cũ nằm ở nhánh `claude/app-android-1.0`, dừng từ 18/11: có đăng nhập, chọn POS, 3 màn Tổng quan theo giao diện cũ.
- Dùng lại được khoảng 30% (gọi máy chủ, đăng nhập email, khoá app, định dạng số, chọn POS, thanh tab cho màn gập). Các màn số liệu phải làm lại theo iPhone bản mới.
- Máy chủ chat mới chỉ gửi thông báo cho iPhone.
- Chưa kiểm Mac có Android Studio hay chưa.

## 3. Sẽ làm (5 đợt)
| Đợt | Nội dung | Ước |
|---|---|---|
| 1. Nền và vai trò | Đăng nhập email, Google; màn Chờ duyệt, Chưa cấp quyền; thanh dưới theo quyền; màn Của tôi, Team, Top 3; khoá app; xoá tài khoản | 3 đến 4 ngày |
| 2. Mục số liệu | Tổng quan, Sale, CSKH, Marketing, Vận đơn; bấm số ra danh sách đơn; xem từng người, từng team | 6 đến 8 ngày |
| 3. Tin nhắn và thông báo | Danh sách phòng, phòng chat (ảnh, tệp, thoại, thả cảm xúc, thu hồi), thẻ báo cáo vào app, thông báo đẩy | 4 đến 6 ngày |
| 4. Phần còn lại | Voucher (quét mã), mục Khác, nhân sự, tìm mọi thứ, hồ sơ cá nhân | 2 đến 3 ngày |
| 5. Kiểm trên máy thật | Oppo Find N5 lúc gập và lúc mở, sửa lỗi | 2 đến 3 ngày |

Tổng khoảng 3 tuần làm liên tục. Hết đợt 2 (khoảng 1,5 tuần) nhân viên đã xem được số của mình.

Khác iPhone, bắt buộc:
- Thông báo đẩy đi qua Firebase của Google (miễn phí). Máy chủ chat thêm bộ gửi cho Android.
- Không có Dynamic Island. Đợt đầu bỏ, dùng thông báo thường.
- Không có đăng nhập Apple. Nhân viên dùng email hoặc Google.
- Máy Oppo phải bật "Tự khởi động" cho app thì mới nhận thông báo đều. App có màn hướng dẫn.

Việc của Tổ web tổng: bộ gửi thông báo Android ở máy chủ chat; nhận đăng nhập Google từ app Android; trang tải app sau khi đăng nhập và đường báo có bản mới. Quyền xem dùng chung với iPhone, không đổi.

## 4. Cách làm đã chọn
- Dựng app trên Mac của anh, không dùng máy dựng tự động trên GitHub.
- Phát app: nhân viên đăng nhập web tổng rồi tải, app tự báo khi có bản mới. Không tốn tiền. Tệp cài nằm trên PC, không đưa lên kho công khai.
- Số liệu, cách tính, tên gọi giữ đúng như web và iPhone. Không cộng Sale với CSKH.
- Kho công khai: chỉ dùng số ảo trong mã và ảnh.

## 5. Chi phí và rủi ro
- Tiền: 0 đồng theo cách đã chọn. Google Play (không chọn) mất 25 USD một lần.
- Khoá mới: khoá ký app và khoá gửi thông báo. Mỗi khoá cất 2 nơi ngay lúc tạo (thư mục bí mật trên PC và bản mã hoá trên Drive), chỉ báo nơi cất, không in giá trị. Mất khoá ký thì mọi máy phải gỡ app cài lại.
- Mac đang hẹp ổ: Android Studio và máy ảo cần khoảng 10 đến 15 GB. Cách nhẹ: chỉ cài bộ dòng lệnh và kiểm thẳng trên Oppo.
- Máy nhân viên phải cho phép cài app ngoài cửa hàng; Oppo sẽ hỏi xác nhận.
- Không đổi dữ liệu thật, không migration, không tăng đọc ghi D1 đáng kể.

## 6. Cách kiểm và tiêu chí xong
- Mỗi đợt: dựng sạch trên Mac, bài kiểm định dạng số và đọc dữ liệu đạt, chụp hình từng màn bằng số ảo gửi anh.
- Đợt 2: so số trên Android với iPhone cùng tài khoản, cùng kỳ, cùng POS; lệch thì chưa xong.
- Đợt 3: gửi tin thử chỉ tới máy anh, nhận được thông báo khi app đang tắt.
- Đợt 5: chạy đủ trên Oppo Find N5 lúc gập và lúc mở, không tràn chữ, không kéo ngang.
- Phát cho nhân viên chỉ khi anh bấm đồng ý ở thẻ riêng.

## 7. Việc cần anh
1. Cho Mac xem một lần, chỉ đọc: đã có Android Studio chưa, đã có khoá ký cũ chưa.
2. Tạo dự án Firebase và mã đăng nhập Google cho Android bằng tài khoản Google của anh (em hướng dẫn từng bước khi tới đợt 1 và đợt 3).
3. Cắm Oppo vào Mac hoặc mở link cài khi tới lượt kiểm.
4. Câu hỏi: có phát sớm sau đợt 2 cho nhân viên xem số trước, Tin nhắn bổ sung sau không. Em đề xuất có.

## 8. Kết quả
- Phần máy chủ đã lên web thật 08h17 ngày 29/12/2026 (bản 05559eec): trang /tai-app, đường báo bản mới, đăng nhập Google cho Android. Không thêm bảng hay cột.
- Phần gửi thông báo nằm ở máy chủ chat, máy đó chưa đổi mã nên chưa chạy.
- Chưa thử FCM, đăng nhập Google và tệp cài thật. Phần app do Tổ app iOS ghi.
