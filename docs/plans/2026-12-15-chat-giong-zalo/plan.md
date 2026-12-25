# Plan: chat trong app theo bản mẫu Z1–Z14 (bản 3, 15/12/2026)

Anh Vũ gửi bản mẫu HTML lúc 16h39, kèm lời: "nhìn người ta làm này, thế mới là làm chứ". Bản 3 lấy bản mẫu đó làm THIẾT KẾ CHUẨN, thay cho bản 1 và bản 2.
Việc của tổ là chuyển ĐÚNG bản mẫu sang SwiftUI: kích thước, màu, khoảng cách, chữ và hiệu ứng lấy thẳng từ CSS/JS của file mẫu.

- File mẫu nằm trong thư mục chung của dự án: `app-ios/mau-chat-zalo/mau-z1-z14-anh-gui-1512.html`. File này không đưa vào repo vì có tên và số điện thoại ảo trông như thật.
- Ảnh chụp từng màn của bản mẫu nằm ở Artifact so sánh (link trong tin báo).
- Màn mẫu rộng 390px, theo điểm iOS. Code dùng đúng các số này làm pt.

## Màu (lấy từ `:root` của mẫu)

| Biến | Giá trị | Dùng ở |
|---|---|---|
| brand-start → brand-end | #186932 → #7DBE34 | Thanh trên Z1, Z2, Z12; đầu thẻ đơn |
| brand-accent | #2E8B3E | Tab đang chọn, nút gửi, công tắc, nút ghi âm, @ |
| bubble-own-bg / border | #E4F4D8 / #8CC56B | Bong bóng của mình |
| room-bg | #E9EDF2 | Nền phòng, nền dải ghim |
| text-secondary | #8A8A8E | Chữ phụ |
| divider | #E5E5EA | Vạch chia |
| danger | #E34D23 | Xoá, Rời nhóm, chấm chưa đọc, khẩn |
| date-pill / status-pill | #D8D9DD / #D8DDE2 | Viên ngày, viên "Đã xem" |
| pinned-row / section-gap | #FAFAFB / #F2F2F7 | Dòng ghim, dải ngăn khối |

Tất cả gom vào `ChatTheme.swift` (một chỗ duy nhất), để đổi màu không phải sửa từng màn.

## Từng màn (giá trị CSS → SwiftUI)

**Z1. Danh sách** (`ChatList.swift`)
- Thanh trên: gradient ngang, hàng cao 44, lề 14/12.
  - Bên trái: kính lúp và ô "Tìm kiếm" 16pt, chữ gợi ý trắng 78%, không khung.
  - Bên phải: nút "+" 34×34.
- Menu "+": rộng 195, bo 12, bóng 0 10 30 (20%), mỗi dòng 50 cao, chữ 16. Gồm Tạo nhóm · Danh bạ · Cloud của tôi. Mở có hiệu ứng nảy 0,14s.
- Tab "Ưu tiên | Khác": cao 44, lề 16, cách nhau 24, chữ 15,5.
  - Tab chọn: chữ đậm 600, gạch đen 2pt.
  - Tab kia có chấm đỏ 6pt.
- Dòng cao 72, lề 16, cách 12. Vạch chia từ x=80.
  - Ảnh 52. Nhóm dùng ảnh ghép: 3 chấm 28 và ô số 26.
  - Tên 16,5; chưa đọc thì đậm 600. Nhóm có biểu tượng 2 người.
  - Giờ 12,5.
  - Xem trước 14,5; chưa đọc thì đậm 500, màu #222.
  - Chưa đọc:
    - viên đỏ cao 18, rộng tối thiểu 24, chữ 11;
    - tắt thông báo thì viên #D2D6D8;
    - được @ thì vòng 19 màu xanh.
- Vuốt trái: 3 nút, mỗi nút rộng 74, chữ 12,5.
  - Thêm #A0A3A9: Ghim / Tắt thông báo / Ẩn.
  - Xoá #E34D23.
  - Đã đọc / Chưa đọc: màu accent.
- Tab dưới: giữ 5 tab hiện có của app. Mẫu ghi Tổng quan, Đơn hàng, Kho hàng… nhưng đó là tab của web khác. Chỉ lấy kiểu của mẫu:
  - cao 66, chữ 10,5;
  - tab chọn màu accent;
  - huy hiệu đỏ 16 trên tab Tin nhắn.
- Cần máy chủ chat: KHÔNG. Ẩn trò chuyện lưu trên máy.

**Z2. Thanh trên trong phòng** (`ChatRoom.swift`)
- Hàng cao 44 dưới thanh trạng thái, gradient.
- Tên 16,5 đậm 700, đổ bóng chữ nhẹ.
- Dòng phụ 12,5, trắng 88%:
  - lúc vào phòng ghi "Bấm để xem thông tin";
  - sau 2,5 giây đổi thành "N thành viên" (nhóm) hoặc "Vừa truy cập" (1-1).
- Nút phải 34×34, cách nhau 4:
  - phòng 1-1: gọi · tìm · ≡;
  - phòng nhóm: tìm · ≡.
- Bấm vào tên hoặc ≡ thì mở Z12.
- Nút gọi mở cuộc gọi điện thoại thường.
- Cần máy chủ: KHÔNG. "Vừa truy cập" lấy từ kết nối socket sẵn có.

**Z3. Bong bóng**
- Nền phòng: đệm 10/10/14. Tin cách nhau 8; tin cùng cụm cách 3.
- Ảnh đại diện 32, chỉ ở tin đầu cụm. Cột tin rộng tối đa 76%.
- Bong bóng:
  - bo 14, đệm 8/12, chữ 16, dòng 1,38;
  - bóng 0 1 2 (5%).
- Tên người gửi 12,5, đậm 600, nằm trong bong bóng, mỗi người một màu cố định.
- Giờ 11, chỉ ở tin cuối cụm.
- Bong bóng của mình: nền #E4F4D8, viền 1pt #8CC56B.
- Viên trạng thái dưới tin cuối của mình: chữ 11 đậm 600, đệm 2/8, bo 10, nền #D8DDE2.
- Viên ngày: chữ 12, đệm 4/12, bo 12, nằm giữa.
- Nút tim 22 viền #D4D4D8, đặt góc dưới phải (−4, −10) của tin cuối nhận được. Đã thả thì hiện chip cảm xúc.
- Nút chuyển tiếp 30 ở cạnh tin ảnh và thẻ đơn.
- Tin đã thu hồi: chữ nghiêng 14,5, màu xám.
- Thẻ hệ thống (nhắc hẹn): bo 12, đệm 14/16, tiêu đề 16 đậm, nút viên 34 rộng 78%.
- Cần máy chủ:
  - Cảm xúc, thu hồi: ĐÃ CÓ.
  - "Đã gửi" và "Đã xem": ĐÃ CÓ (da-xem).
  - "Đã nhận": CẦN THÊM, máy nhận báo đã tới.

**Z4. Thanh nhập**
- Cao 50, lề 12, cách 10, vạch trên.
- Ô chữ 16,5, gợi ý #A0A0A5, không khung.
- Ba nút phải cách 18: ••• · micro · ảnh.
- Có chữ thì 3 nút ẩn, hiện nút gửi màu accent.
- Nút đang mở bảng tô màu accent.
- Cần máy chủ: KHÔNG.

**Z5. Bảng •••**
- Ngăn kéo cao 278, mở trong 0,2s, thay chỗ bàn phím.
- Lưới 4 cột, đệm 20/14, hàng cách 22, cột cách 8.
- Vòng tròn 50 có gradient dọc, bóng 0 3 8 (12%). Chữ 12.
- Thứ tự và màu theo mẫu:
  - Thẻ đơn #F4A9A3→#EB968F
  - Tài liệu #647CE2→#4C64CF
  - Nhắc hẹn #DC7688→#CE5E71
  - Tin nhắn nhanh #4D83DC→#366CC7
  - Danh thiếp #6EAEE5→#5498D6
  - Báo khẩn @Sếp #F06449→#E34D23
- Cần máy chủ:
  - Tài liệu: ĐÃ CÓ (tep).
  - Thẻ đơn, Nhắc hẹn, Báo khẩn: CẦN THÊM (xem Z14 và phần máy chủ).
  - Tin nhắn nhanh, Danh thiếp: KHÔNG, lưu trên máy và lấy từ danh bạ.

**Z6. Bảng cảm xúc**
- Hàng tab cao 40, nền #FBFBFB. Mỗi tab cao 30, bo 8, chữ 12,5. Tab chọn nền #ECEDEF.
- Các tab: Gần đây · Mặt cười · Cử chỉ · Đồ vật · Ký hiệu.
- Tiêu đề nhóm 13. Lưới 8 cột, ô cao 38, emoji 24.
- Cần máy chủ: KHÔNG.

**Z7. Ghi âm**
- Thân bảng đệm 34/16/26, xếp dọc giãn đều.
- Chữ 14,5 đậm 500.
- Nút 78 màu accent, bóng xanh.
- Khi đang ghi:
  - nút đổi đỏ, phóng 1,08 lần;
  - có quầng 10pt đỏ 20%.
- Công tắc rộng 290, cao 34, bo 17, nền #F2F2F2. Ô "Gửi dạng văn bản" mờ, làm sau.
- Bong bóng thoại:
  - rộng tối thiểu 175;
  - nút phát 30 màu accent;
  - 14 thanh sóng rộng 3, cách nhau 2,5, thanh đã phát đậm hẳn;
  - số giây 12.
- Cần máy chủ: CẦN THÊM, chỉ cho máy chủ nhận file `audio/mp4`. File đi đường gửi tep sẵn có.

**Z8. Nhấn giữ**
- Nền tối 58%, mờ 2pt.
- Tin nổi lên: rộng tối đa 82%, bo 14, đệm 10/14, chữ 15,5, bóng 0 8 24.
- Hàng cảm xúc:
  - thẻ trắng cao 44, bo 12, bóng;
  - gồm ❤️👍😆😮😭😡, mỗi emoji 24, phóng 1,22 lần khi chạm;
  - nút "+" tròn 28.
- Lưới 4 cột: bo 14, đệm 10/6, ô cao 68, biểu tượng màu, chữ 12. Thứ tự theo mẫu:
  - Trả lời · Chuyển tiếp · Lưu Cloud · Sao chép
  - Ghim · Nhắc hẹn · Chọn nhiều · Tin nhanh
  - Chi tiết · Xoá (đỏ). Thu hồi chỉ hiện với tin của mình.
- Cần máy chủ:
  - Ghim, Thu hồi, Cảm xúc: ĐÃ CÓ.
  - Lưu Cloud: CẦN phòng "Cloud của tôi" (phòng riêng 1 người).
  - Xoá phía mình: CẦN THÊM cột ẩn theo người.
  - Chuyển tiếp: KHÔNG, app gửi lại tin.

**Z9. Trả lời**
- Thanh trích dẫn cao 44, nền #F8F8F8, lề 12, cách 10.
- Vạch accent 3×28, bo 2.
- Tên 13,5 đậm 700, nội dung 12,5 xám một dòng.
- Nút ✕.
- Ở nhóm, ô nhập tự gắn "@Tên" màu accent.
- Trong bong bóng có trích dẫn:
  - viền trái 3pt;
  - nền đen 4%, đệm 4/8, bo 4, chữ 13.
- Cần máy chủ: ĐÃ CÓ (reply_to).

**Z10. Dải ghim**
- Khung đệm 6/6/2 trên nền phòng.
- Thẻ:
  - cao 58, bo 10, bóng 0 2 8 (8%);
  - đệm 0/10/0/12;
  - biểu tượng bong bóng accent;
  - dòng 1 cỡ 15 đậm 500, dòng 2 cỡ 12,5 xám.
- Vạch 1×28, rồi viên "+N ∨" cao 26, viền #D1D5DB, chữ 12.
- Bấm vào thì mở lớp phủ tối 55%, gồm:
  - thẻ "Nhắc hẹn sắp tới";
  - thẻ "Danh sách ghim" (đầu thẻ chữ 14,5 đậm, mỗi dòng đệm 10/14);
  - nút "Thu gọn ∧" chữ trắng.
- Cần máy chủ: Ghim ĐÃ CÓ. Nhắc hẹn CẦN THÊM.

**Z11. Gõ @**
- Bảng gợi ý ngay trên thanh nhập: cao tối đa 180, bóng hướng lên.
- Mỗi dòng cao 48, gồm ảnh và tên.
- Chọn tên thì chèn "@Tên " màu accent.
- Cần máy chủ: KHÔNG, lấy danh sách thành viên sẵn có. Báo người được @ thì CẦN THÊM, vì đẩy thông báo riêng cho người đó.

**Z12. Tuỳ chọn** (mở trang mới, trượt 0,26s)
- Đầu trang:
  - đệm 20/16/18;
  - ảnh 70 (nhóm dùng ảnh ghép 36);
  - tên 19 đậm 700.
- Hàng nút nhanh: mỗi nút rộng 78, vòng 40 nền #F2F2F7, chữ 12.
  - Nhóm: Tìm tin nhắn · Thêm thành viên · Quản lý nhóm · Tắt thông báo.
  - 1-1: Tìm tin nhắn · Trang cá nhân · Tắt thông báo.
  - Đang tắt thông báo thì vòng đổi nền #E4F4D8.
- Khối cách nhau 8. Tiêu đề khối 13 đậm, màu accent.
- Dải ảnh/file/link: mỗi ô 66, bo 6.
- Dòng cao 54, đệm 10/16, chữ 16, vạch chia từ x=52. Rời nhóm và Xoá lịch sử màu đỏ.
- Công tắc kiểu iOS 48×28, bật màu accent.
- Thành viên:
  - tab Tất cả / Trưởng và phó;
  - dòng cao 68;
  - chìa khoá vàng #FACC15 cỡ 18 ở góc ảnh của trưởng nhóm.
- Quản lý nhóm:
  - công tắc Đổi tên & ảnh · Ghim tin · Thêm thành viên mới · Chế độ phê duyệt;
  - "Giải tán nhóm" màu đỏ.
- Cần máy chủ:
  - Thành viên, trưởng nhóm: ĐÃ CÓ.
  - Phó nhóm, các quyền, chế độ phê duyệt, giải tán: CẦN THÊM.
  - Ảnh/file/link: CẦN một đường lấy file của phòng.

**Z13. Tìm trong phòng**
- Thanh trên trắng cao 44.
- Ô tìm viên thuốc cao 34, bo 17, nền #F2F2F7, chữ 15,5. Có số "1/3" chữ 12.
- Thanh đáy cao 50, đệm 18.
  - Trái: lọc theo người, lọc theo ngày, cách 22.
  - Phải: ∨ ∧.
- Chữ khớp tô #FDE047. Kết quả đang chọn tô #FB923C, chữ trắng.
- Cần máy chủ: tìm ĐÃ CÓ. Lọc theo người và theo ngày CẦN THÊM tham số.

**Z14. Thẻ đơn**
- Thẻ rộng 248, bo 12, viền #E5E7EB.
- Đầu thẻ: gradient, chữ 12,5 đậm, viên trạng thái nền trắng 22%.
- Thân thẻ:
  - giá trị 17 đậm;
  - dòng phụ 12,5: Người lên đơn · giờ.
- Chân thẻ: "Xem chi tiết đơn →" chữ 13, màu accent.
- Cần máy chủ: CẦN THÊM.
  - Tin kiểu `don` chỉ lưu mã đơn.
  - App gọi web tổng lấy số khi hiện thẻ, theo quyền người xem.
  - Đặt tên đúng luật: "Người lên đơn", không gọi là doanh thu.

**Báo khẩn @Sếp**
- Bong bóng khẩn: viền 1,5 màu #E34D23, nền #FEF2F2.
- Nhãn "BÁO KHẨN · @SẾP": chữ 10,5, nền đỏ.
- Đảo động hiện chế độ tin khẩn; đã làm ở đợt Dynamic Island.
- Cần máy chủ: CẦN THÊM.
  - Cột `urgent` trên tin nhắn.
  - Đẩy thông báo time-sensitive cho sếp, gửi kèm liveactivity.
  - Mỗi người tối đa 3 lần mỗi giờ.

## Z15. Thẻ khách trong chat (anh Vũ 16/12/2026, tính năng chính)

Lời anh: "ví dụ như a nghĩa lôi khách có số abc, trong phần chat zalo sẽ có đính kèm như tìm khách, theo số đt, theo tên, theo đơn hàng, theo mọi chi tiết, để cho nhân sự hoặc ai đó nhận tin nhắn, ấn vào là ra thông tin chi tiết … phần chat như zalo sinh ra để làm việc đó đó".

Chat làm ra chính là để làm việc này. Vì vậy Z15 làm ở **đợt 1**, cùng Z3–Z5.

### Người dùng thấy gì
1. **Gửi.** Trong khung chat, bấm "+" (khay Z4) và chọn ô **"Khách"** (ô đầu tiên). Một sheet tìm khách hiện ra:
   - Chỉ một ô tìm. Gõ gì cũng được: số điện thoại (đủ số hoặc vài số cuối), tên, mã đơn, mã vận đơn.
   - Kết quả hiện ngay khi gõ, mỗi dòng có tên, số đã che giữa (098•••4321), POS, người đang cầm và đơn gần nhất.
   - Bấm một dòng thì xem trước thẻ. Có thể gõ thêm một câu dặn, ví dụ "gọi lại khách này giúp anh". Bấm Gửi.
2. **Thẻ trong tin nhắn.** Thẻ rộng như thẻ đơn hàng (Z7, 248pt) và gồm:
   - tên khách, số đã che giữa, viên POS;
   - dòng tóm tắt: số đơn, tổng đã mua, đơn gần nhất cách mấy ngày, người đang cầm;
   - nếu có: kết quả cuộc gọi gần nhất (từ plan ghi cuộc gọi CSKH);
   - nút "Xem chi tiết".
3. **Người nhận bấm thẻ.** Mở màn **Chi tiết khách** ngay trong app:
   - thông tin khách;
   - nút Gọi;
   - các đơn: trạng thái, tiền, ngày, bấm vào ra chi tiết đơn;
   - ghi chú Pancake;
   - dòng thời gian cuộc gọi (bảng `call_logs` của plan `docs/plans/2026-12-16-ghi-chu-cuoc-goi-cskh/plan.md`, khi bảng đó đã lên web; trước đó mục này ẩn);
   - nút "Ghi cuộc gọi" cho người thuộc CSKH (khi plan ghi cuộc gọi đã lên).
4. **Không có quyền.** Người nhận không được xem POS của khách thì chỉ thấy thẻ rút gọn: tên, số đã che, POS và dòng "Bạn không có quyền xem khách POS này". Không có tóm tắt đơn, không mở được chi tiết.
5. **Tìm trong chat.** Tìm (Z13) có thêm bộ lọc "Thẻ khách". Gõ số hoặc tên thì ra các tin đã gửi thẻ khách đó.

### Quyền và bảo mật (bắt buộc)
- **Tìm theo quyền người gửi.** Tìm chỉ trong các POS người gửi được xem (`lib/auth/access.ts`, `allowedPos`). Ai không có POS nào thì không thấy ô "Khách".
- **Máy chủ chat không giữ số điện thoại thật.** Tin thẻ khách lưu `kind='khach'` và một `payload` JSON gồm `ref`, `posId`, tên, số đã che giữa và tóm tắt lúc gửi. `ref` là mã `phoneRef` mà web đã có (`lib/auth/phone-privacy.ts`, AES-GCM, khoá từ AUTH_SECRET). Mã này không giải được nếu không có web tổng, nên SQLite chat có bị lộ cũng không lộ số khách.
- **Kiểm quyền mỗi lần mở.** Bấm thẻ thì app gọi web tổng `GET /api/reports/customer-detail?ref=…`. Máy chủ giải mã `ref` và kiểm POS của **người nhận** (route này đã làm như vậy). Không đủ quyền thì trả 403, app hiện thẻ rút gọn. Tóm tắt trên thẻ là ảnh chụp lúc gửi; số mới nhất lấy khi mở.
- **Số đầy đủ.** Màn Chi tiết khách hiện số theo `seesFullPhone` của web: hiện tại mọi vai trò thấy đủ số (anh 06/11). Trên **thẻ** trong chat thì luôn che giữa, vì tin chat có thể bị chụp hoặc chuyển tiếp.
- **Chuyển tiếp** thẻ sang phòng khác: được, và người nhận mới vẫn bị kiểm quyền như trên.
- **Nhật ký.** Mỗi lần mở chi tiết khách từ thẻ chat, ghi vào nhật ký thao tác hiện có (`app/api/audit`) với nguồn "chat", để biết ai đã xem khách nào.

### Phần web tổng cần thêm (repo tong-hop-pos, máy PC, không đụng Cloudflare)
1. `GET /api/app/khach-tim?q=…` (route mỏng, logic trong `lib/reports/customer-find.ts`):
   - Tìm trong `allowedPos` của người gọi, theo số (dùng `phoneVariants` sẵn có), tên (`LIKE`), mã đơn và mã vận đơn (tra `raw_pos_orders` theo khoá chính và cột mã vận đơn **đã có chỉ mục**; không tạo chỉ mục rộng mới).
   - Trả tối đa 20 dòng: `ref`, `posId`, tên, số đã che, người cầm, đơn gần nhất.
   - Giới hạn 1 lần mỗi 0,3 giây mỗi người. q tối thiểu 3 ký tự (số) hoặc 2 ký tự (chữ).
2. `GET /api/app/khach-the?ref=…`: tóm tắt cho thẻ (số đơn, tổng mua, ngày đơn gần nhất, cuộc gọi gần nhất). Có kiểm quyền.
3. Màn Chi tiết khách dùng lại `customer-detail` và `customer-timeline` sẵn có. Không viết lại cách tính.
4. Bản số ảo `lib/demo/` cho cả 2 route mới.
5. Test: không có quyền POS thì 403; tìm không trả khách của POS ngoài quyền; `ref` giả thì bị từ chối; tìm theo số, tên và mã đơn đều ra.

Đọc D1/SQLite: mỗi lần tìm đọc tối đa vài trăm dòng nhờ chỉ mục sẵn có (`pos_customers` theo phone, `raw_pos_orders` theo id). Không đáng kể.

### Phần máy chủ chat cần thêm
- Thêm loại tin `khach` cạnh `text/anh/tep/don`. Kiểm `payload`: chỉ nhận đúng các khoá trên và từ chối nếu có chuỗi số giống số điện thoại đầy đủ (10–11 chữ số).
- Tìm (`/api/tim`) thêm lọc `kind=khach`, tìm trong tên và số đã che của payload.
- Thông báo đẩy của tin thẻ khách ghi "[Khách] Tên khách". Không đưa số vào thông báo.

### App iOS
- `ChatComposer`: thêm ô "Khách" vào khay (Z4), cùng kiểu với ô Vị trí/Tài liệu của bản mẫu, biểu tượng `person.text.rectangle`.
- `CustomerPickerSheet`: ô tìm có chờ 250ms sau khi gõ, hiện danh sách kết quả, khung trống ghi "Gõ số, tên hoặc mã đơn".
- `CustomerCardBubble` (248pt, bo 14) có 2 trạng thái: đủ quyền và rút gọn.
- `CustomerDetailView`: dùng chung với màn Tra cứu khách hiện có trong app, nên chỉ có một màn.
- `ChatStore.demo` thêm 2 thẻ khách ảo (tên ảo, số ảo) để chụp ảnh.

### Xong khi
- Gửi thẻ khách trong phòng thử với tài khoản ảo. Người có quyền bấm vào ra đủ chi tiết; người không có quyền chỉ thấy thẻ rút gọn.
- SQLite chat không có số điện thoại đầy đủ nào (có test quét).
- Ảnh số ảo: khay có ô Khách, sheet tìm, thẻ trong tin, màn chi tiết, thẻ rút gọn.

## Phần máy chủ chat cần thêm (PC, SQLite, không đụng Cloudflare)
1. Tin kiểu `don` (mã đơn) và cột `urgent`.
2. Bảng `reminders` (nhắc hẹn), đến giờ thì gửi tin hệ thống.
3. Cột ẩn theo người (xoá phía mình).
4. Phòng "Cloud của tôi".
5. Trạng thái "Đã nhận".
6. Nhận file `audio/mp4`.
7. Vai phó nhóm, quyền nhóm, chế độ phê duyệt, giải tán.
8. Đường `/api/phong/:id/tep` (ảnh, file, link của phòng).
9. Tìm kèm `from` và `date`.
10. Tin kiểu `khach` (Z15) và lọc tìm `kind=khach`.

Mỗi mục đều có test. Chỉ thêm cột, không sửa dữ liệu cũ. Khi lên bản, PC đổi máy chủ chat.

## Thứ tự làm

| Đợt | Phần app | Phần máy chủ | Anh xem |
|---|---|---|---|
| 1 | ChatTheme, Z2, Z3, Z4, Z5 (Tài liệu), Z6, **Z15 thẻ khách** | Mục 10 + 2 route web tổng ở Z15 | Cài M Test lên iPhone, gửi Artifact so ảnh app với ảnh bản mẫu |
| 2 | Z1, Z12 (phần đã có), Z13 | Mục 8, 9 | Như trên |
| 3 | Z8, Z9, Z10, Z11 | Mục 3, 4, 5 | Như trên |
| 4 | Z7, Z14, Báo khẩn, Nhắc hẹn, Quản lý nhóm | Mục 1, 2, 6, 7 | PC đổi bản máy chủ chat |

Mỗi đợt xong khi:
- CI iOS xanh;
- ảnh máy ảo (ChatStore.demo, tên ảo) đặt cạnh ảnh bản mẫu cùng màn, lệch không quá 2pt ở các số trên.

## Không làm
- Không chép tên hoặc số điện thoại ảo của bản mẫu vào repo. Dữ liệu demo dùng bộ tên ảo riêng của app.
- Không đổi 5 tab dưới của app.
- Không gọi video.
- Không dịch tin.
