# Việc sửa lần 7: chỉ app iPhone (kiểm bản lần 6 ngày 18/12/2026)

Bản kiểm: app `codex/ios-app-lan-6` (0e6ca0a8, build 18), máy chủ `codex/server-ios-lan-6` (324038c8), cùng nền 1576dcb9.
Giữ nguyên mọi mục đã đạt. Chỉ sửa đúng danh sách dưới.

## Kết quả lần 6
- **App**: Debug, Release máy ảo, Release thiết bị 0 lỗi 0 cảnh báo; tự kiểm 772 + 1132 ca đạt; file chạy Release không còn chuỗi mẫu. **19 Đạt, 3 Chưa đạt, 1 Không kiểm.**
  - Đạt: A4 (chat Demo không còn tự thoát), #1, #2, #3, #4–#11. Mọi mục đạt lần 5 vẫn giữ (A1, A2, A3, Q8 #5–#15, D1, D2).
  - Chưa đạt: **E** (ảnh). C1 (Q1) và C2 (S15) chưa làm là đúng chỉ đạo, chờ duyệt.
- **Máy chủ**: ĐẠT, không phải sửa gì. typecheck đạt, test 1356/1356, lint bằng nền (1163), build / build:pc / build:chat đạt; không đụng drizzle, migrations, wrangler, .github, ios. B3b đạt (chỉ trả khách khi HMAC khớp, có test 2 khách trùng đầu/đuôi số). B4 đạt (bỏ nhánh ghi chú khi cuoc=0, bỏ lưu customerRef, không trả customerIdRef ra app). Công tắc goi_cap_quyen_v1 vẫn tắt. Lần 7 không cần nộp lại máy chủ.

## A. Phải sửa

**A5. App không còn theo chế độ Tối của iPhone (lỗi mới, lùi so với lần 5).**
- `MegatechApp.swift` dòng 77: lần 6 đổi `.preferredColorScheme(nil)` thành `.preferredColorScheme(systemColorScheme)`, với `systemColorScheme` đọc bằng `@Environment` ngay trong struct App. Trong struct App giá trị này không theo máy, nên bật Tối cho iPhone thì app vẫn Sáng.
- Sửa: trả về `.preferredColorScheme(nil)` (hoặc theo cài đặt trong app nếu có). Không đổi giao diện chỉ để chụp ảnh.
- Kiểm: bật Tối cho máy, mở app (cả khi đang mở và mở lại từ đầu) phải ra giao diện Tối.

**E. Ảnh bàn giao (lần thứ 3 chưa đạt).**
- 9 ảnh ghi "Release" (#1, #2, #3, #7, #8, #9a, #9b, #10, #11) có dữ liệu "Khách Mẫu". Bản Release không vào được số ảo (`DemoMode.swift` nằm trọn trong `#if DEBUG`, Release mở ra màn đăng nhập), nên đó là ảnh bản Debug.
- Bàn giao ghi ảnh "1260×2736, không cắt", nhưng 13 tệp đều là ảnh ghép 1204×1368, mỗi màn bị cắt phần dưới (ví dụ ảnh #1 SAU mất nút Gọi).
- Sửa: ảnh số ảo ghi đúng "Debug · Demo · Build N"; chỉ ghi "Release" khi chụp đúng bản Release. Nộp từng ảnh đủ màn (không ghép), kích thước đúng như ghi trong bàn giao.

## B. Lỗi nhẹ (sửa luôn)
1. CSKH · Khách đang cầm: chữ "0 ngày chưa chăm" đọc ngược nghĩa với khách vừa được chăm hôm nay. Ghi "Đã chăm hôm nay".
2. Cùng một cuộc của Vĩnh Long 10: hồ sơ ghi 10:19, danh sách cuộc gọi NV906 ghi 10:17 (lần 5 cũng lệch 1 phút). Hai chỗ phải lấy cùng một giờ.
3. Hồ sơ Vĩnh Long 10 ghi "Chưa mua", 0 lần mua, mà cuộc gọi hôm nay ghi "Nghe máy · Chốt đơn… khách chốt đơn tái mua"; ô Đơn tạo / chốt ghi 3 / 3 trong khi Mua thành công 0. Sửa số ảo cho khớp nhau.
4. CSKH · Tháng này: ô "Sim / Zalo" ghi chữ "Pancake CRM", chưa tách 2 số như kỳ Hôm nay (ví dụ 9 / 4). Tách 2 số giống #8.
5. Tổng quan: dòng "số Pancake đồng bộ 12:22 18/12" là giờ tương lai (lúc đó máy mới 10:50). Giờ đồng bộ số ảo không được sau giờ máy.
6. Tổng quan ghi "3 khách quá 20 ngày chưa ghi chú", CSKH ghi "2 khách quá 20 ngày" chưa chăm. Hai số dễ đọc là một: thống nhất cùng cách đếm, hoặc ghi rõ khác nhau ở đâu.
7. CSKH · Hẹn gọi lại: cả 4 khách đều cùng giờ 14:30. Rải giờ số ảo cho thật.
8. Bàn giao phải ghi đúng sự thật về ảnh (xem mục E).

## Cách kiểm lần 7
- App: tăng build (lần 7 dùng build 19 trở lên), ghi build và commit máy chủ đi kèm trong bàn giao. Build Debug + Release 0 lỗi 0 cảnh báo, tự kiểm đạt.
- Chế độ Tối phải chạy lại như lần 5.
