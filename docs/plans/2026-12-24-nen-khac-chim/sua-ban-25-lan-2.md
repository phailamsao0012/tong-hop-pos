# App bản 25: sửa lần 2 (24/12/2026)

Bản đã kiểm: nhánh `codex/ios-app-lan-11`, commit `54897528`. Mười chỗ của lần 1 đều đã vào. Lần này phần sửa đã viết sẵn thành một tệp vá, Tổ iOS áp vào, dựng, chạy bài kiểm, chụp lại ảnh.

## Làm theo thứ tự

1. Đứng ở `54897528`, cây làm việc sạch:
   ```bash
   git fetch origin claude/project-thread-lu0258
   git show origin/claude/project-thread-lu0258:docs/plans/2026-12-24-nen-khac-chim/ban-25-lan-2.patch > /tmp/ban-25-lan-2.patch
   git apply --check /tmp/ban-25-lan-2.patch && git apply /tmp/ban-25-lan-2.patch
   ```
   Phải áp sạch: 38 tệp, 197 dòng thêm, 160 dòng bỏ. Có dòng nào không khớp thì dừng và báo lại, không áp từng phần.
2. Dựng Debug và Release, chạy đủ bài kiểm. Tệp vá mới soát cú pháp, chưa biên dịch: lỗi kiểu nhỏ thì sửa tại chỗ rồi ghi lại đã sửa gì.
3. Số bản giữ 25.
4. Chụp lại theo danh sách ở cuối, nộp như lần trước. Chưa đưa nút tải lên TestFlight, Đầu não xem ảnh xong sẽ báo.

## Tệp vá sửa gì

1. **Quầng chữ nhỏ hơn chữ 12 pt** (`ChuTrenNen` trong TheXanh.swift). Đoạn mẫu ở lần 1 có `.padding(6)` trong `.mask`, nên quầng co lại còn một mẩu ở giữa và nét khắc vẫn cắt qua hai đầu dòng. Bỏ `.padding(6)`.
2. **Chữ trong thẻ và trong phiếu nền trơn thì không vẽ quầng.** Thêm biến môi trường `trongThe`: `cardSurface`, thanh tìm trong phòng chat và các phiếu nền trơn bật lên; khung trang `brandNav`, `childChrome`, `TabPage` tắt lại. Nhờ vậy các mảnh dùng chung như `TrangRong`, `SectionHead` tự biết đang nằm trên nền nào.
3. **Khoảng 100 dòng chữ nằm thẳng trên nền khắc mà lần 1 chưa gắn quầng**: Cuộc gọi, Kho CSKH, Vận đơn, MKT, Bộ phận, Nhân sự, Tuyển dụng, Đơn gốc, Báo cáo tháng, Bảo mật, Cài đặt bot, Thông báo, Quét voucher.
4. **Trang còn nền trơn**: Bảng nhân viên và Giao việc mở từ thẻ báo cáo, trang "Không còn cuộc trò chuyện này", ô tìm trong Tin nhắn.
5. **Thanh "đang xem team" cắt cứng ở đầu trang**: dùng `DauManNen()` như đầu màn của tab.
6. **App để qua đêm.** Mọi trang có kỳ xem dùng khoá tải `period.khoa`, tức là kỳ cộng ngày hôm nay. Sáng mở lại app là các trang tự tải số ngày mới. Tổng quan mở lúc mất mạng thì khi quay lại app cũng tự thử lại.

## Chụp lại (máy ảo iPhone 17 Pro Max, số ảo, cả sáng và tối)

- Vận đơn, thấy dòng "kéo xuống để tải lại".
- Chi tiết đơn.
- Tab Tin nhắn, và ô tìm trong Tin nhắn đang gõ một chữ.
- Thông báo.
- Cài đặt bot, một ảnh mở thành trang và một ảnh mở trong phiếu Tuỳ chọn.
- Một trang rỗng hoặc lỗi có `TrangRong` nằm trong thẻ, nền tối.
- Bảng nhân viên mở từ thẻ báo cáo.
- Một trang đang chọn team, thấy thanh team ở đầu.
- Cuối tab Khác và cuối tab MKT.
- Phiếu Bộ lọc.

## Thử tay thêm hai việc

- Mở app ở Tổng quan và Cuộc gọi, đưa app xuống nền, đổi ngày của máy ảo sang hôm sau, mở lại app. Hai trang phải tự tải lại, không còn số ngày cũ dưới chữ "Hôm nay".
- Trong phòng chat, bấm vào thẻ khách để mở phiếu "Hồ sơ khách". Nhìn xem dải nền vùng giờ có đè lên tiêu đề hay nút quay lại không. Có đè thì chụp gửi kèm, Đầu não đưa cách sửa.

## Để lần sau, không làm ở bản 25

- Danh sách Tin nhắn cuộn lên bị cắt thẳng dưới hàng nút lọc.
- Hồ sơ đơn mở trong phiếu còn dải nền ở đầu.
