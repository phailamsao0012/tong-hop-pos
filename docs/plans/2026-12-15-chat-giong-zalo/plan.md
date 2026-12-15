# Plan: chat trong app giống Zalo (bản 2, theo ảnh thật, 15/12/2026)

Anh Vũ 15/12 9h24: giao diện chat phải giống app Zalo trên điện thoại về bố cục, thao tác và vị trí nút. Chỉ khác màu: dùng xanh MEGATECH (#186932 → #7dbe34). Không dùng logo, biểu tượng, nhãn dán hay tên Zalo.

Bản 1 bị anh chê "không giống tí nào" lúc 12h00. Bản 2 viết lại theo ảnh thật:
- Mac chụp Zalo trên iPhone anh qua Phản chiếu iPhone, chỉ xem. Lúc 10h00 chụp Cloud của tôi. Lúc 14h12, sau khi anh bấm đồng ý, chụp thêm danh sách, phòng 1-1, phòng nhóm, nhấn giữ, trả lời và tuỳ chọn.
- Ảnh đã che nằm ở Artifact riêng tư A4a2MDSfjyXrpyE356T6Ed. Ảnh gốc giữ trên Mac, KHÔNG đưa lên repo.
- Số đo: ảnh 617px ≈ 440pt, sai ±2pt.

## Đổi màu (giữ đúng chỗ dùng màu của Zalo, chỉ thay sắc)

| Chỗ dùng | Zalo | App mình |
|---|---|---|
| Thanh trên (gradient ngang) | #4798F8 → #5BB7F2 | #186932 → #7DBE34 |
| Mục chọn (tab dưới, chữ tiêu đề khối, công tắc, nút gửi) | #4A98FA | #2E8B3E |
| Bong bóng của mình | nền #DBEFF9, viền 1pt #6FB4E5 | nền #E4F4D8, viền 1pt #8CC56B |
| Nền phòng | #E9EDF2 | #E9EDF2 (giữ nguyên) |
| Chữ phụ | #8A8A8E | #8A8A8E |
| Viên mốc ngày | #D8D9DD, chữ trắng | giữ nguyên |
| Vạch chia | #E5E5EA | giữ nguyên |
| Đỏ (Xoá, Rời nhóm, chấm chưa đọc) | #E34D23 | giữ nguyên |

## Từng màn, đúng số đo

**Z1. Danh sách hội thoại**
- Thanh trên gradient: bên trái là kính lúp + "Tìm kiếm" 17pt trắng mờ, không khung; bên phải là "+" trắng 22pt. Không có tiêu đề lớn.
- Không có mã QR, vì app không có kết bạn bằng QR.
- Tab "Ưu tiên | Khác" cao 44pt, chữ 16pt. Tab đang chọn chữ đen đậm, gạch 2pt. Tab còn lại #8A8A8E, có chấm đỏ 6pt khi có tin chưa đọc.
  - Ưu tiên: phòng ghim, phòng 1-1, nhóm đang bật thông báo.
  - Khác: phòng Hệ thống, nhóm đã tắt thông báo.
- Dòng cao 72pt.
  - Ảnh tròn 52pt, lề 16; nhóm dùng ảnh ghép.
  - Tên 17pt; chưa đọc thì in đậm; nhóm có biểu tượng 2 người trước tên.
  - Xem trước 15pt #8A8A8E, kiểu "Bạn: …" hoặc "Tên: …".
  - Giờ 13pt xám bên phải.
  - Chưa đọc: chấm đỏ 8pt, hoặc ô số "5+".
  - Nhóm tắt thông báo: chuông gạch trước giờ, ô số xám #D2D6D8.
  - Bị @: huy hiệu @ tròn xanh nhạt.
- Dòng ghim nền #FAFAFB, ghim xám trước giờ. Vạch chia thụt bắt đầu từ mép chữ.
- "+": menu trắng bo 12, rộng 195pt, mỗi dòng 50pt. Gồm: Tạo nhóm · Danh bạ · Cloud của tôi (phòng ghi chú riêng).
- Vuốt trái một dòng, mỗi nút 78pt: Thêm #A0A3A9 (Ghim, Tắt thông báo, Ẩn) · Xoá #E34D23 (chỉ ẩn khỏi danh sách) · Chưa đọc #3981F6, đổi thành xanh MEGATECH.
- Tab dưới của app giữ 5 mục như hiện tại. Mục đang chọn tô màu xanh như Zalo.

**Z2. Thanh trên trong phòng**
- Gradient liền với thanh trạng thái, chữ trắng.
- "<", tên 17pt đậm canh trái. Dòng phụ 13pt: lần đầu là "Bấm để xem thông tin", sau 2 giây đổi thành "N thành viên" (nhóm) hoặc "Vừa truy cập" (1-1).
- Bấm vào tên thì mở trang tuỳ chọn.
- Nút bên phải:
  - Nhóm: kính lúp · ≡.
  - 1-1: gọi thoại · kính lúp · ≡. Nút gọi mở cuộc gọi điện thoại thường, vì app không có gọi trong app.
- Bỏ nút "i" và cách canh giữa hiện tại.

**Z3. Bong bóng**
- Người khác: nền trắng, bo 14, đệm 12/8, chữ 17pt.
  - Ảnh 32pt chỉ ở tin ĐẦU cụm.
  - Ở nhóm, tên 13pt nằm TRONG bong bóng, mỗi người một màu riêng (băm theo mã người).
  - Tin sau trong cùng cụm cách 4pt, không ảnh, không tên.
- Giờ 11pt chỉ ở tin cuối cụm, nằm trong bong bóng.
- Của mình: nền xanh lá nhạt, viền 1pt, canh phải. Dưới tin cuối của mình có viên 11pt nền #D8DDE2: "✓ Đã gửi" → "✓✓ Đã nhận" → "Đã xem".
- Mốc ngày: viên #D8D9DD, chữ trắng 13pt, giữa màn.
- Thả tim: nút tròn trắng 22pt ở góc dưới phải tin cuối nhận được. Bỏ nút tim đang hiện ở mọi bong bóng.
- Tin ảnh/link/thẻ đơn: nút chuyển tiếp nhanh tròn trắng 30pt nằm cạnh tin.
- Tin hệ thống (nhắc hẹn, thêm người): thẻ trắng bo 12, gần hết chiều ngang.

**Z4. Thanh nhập**
- Hàng trắng phẳng cao 48pt, vạch trên #E5E5EA.
- Thứ tự: mặt cười 26pt (lề 12) · "Tin nhắn" 17pt #A0A0A5 không khung · ••• 22 · micro 22 · ảnh 24. Ba nút phải cách nhau 22pt, lề phải 12.
- Có chữ thì ba nút phải đổi thành nút gửi xanh.
- Mặt cười, •••, micro mở bảng cao 300pt thay chỗ bàn phím. Nút đang mở tô xanh.

**Z5. Bảng •••**
- Lưới 4 cột × 2 hàng, vòng tròn 50pt có gradient nhẹ, biểu tượng trắng, chữ 13pt dưới vòng cách 6pt. Hàng cách 24pt, hàng đầu cách mép trên 20pt.
- Giữ vị trí và màu từng ô theo Zalo, đổi nội dung sang việc app làm được:
  - Hàng 1: Vị trí → Thẻ đơn (#EB968F) · Tài liệu (#4C64CF) · Nhắc hẹn (#CE5E71) · Tin nhắn nhanh (#366CC7).
  - Hàng 2: Danh thiếp nhân viên (#5498D6) · Báo khẩn @Sếp (#80C990 đổi thành đỏ) · 2 ô còn lại để trống.
- Báo khẩn: tin có cờ khẩn. Máy chủ chat gửi thông báo mức time-sensitive và bật đảo động "@SẾP · TIN KHẨN". Mỗi người tối đa 3 lần mỗi giờ.

**Z6. Bảng cảm xúc**
- Hàng tab cao 40pt, nền #FBFBFB, mỗi ô 32pt. Ô đang chọn là viên #ECEDEF bo 8.
- Các tab: Gần đây · Mặt cười · Cử chỉ · Đồ vật · Ký hiệu. Không có nhãn dán.
- Tiêu đề nhóm 14pt xám, lề 14. Lưới emoji 8 cột (app không có nhãn dán nên không dùng lưới 4 cột nhãn dán lớn).

**Z7. Ghi âm**
- Bảng cao 300pt.
  - Chữ "Bấm hoặc bấm giữ để ghi âm" 15pt, cách mép trên 50pt.
  - Nút tròn 80pt xanh, micro trắng.
  - Công tắc viên thuốc 310×34 nền #F2F2F2, cách đáy 40pt: "Gửi bản ghi âm" | "Gửi dạng văn bản". Ô "văn bản" làm sau; hiện nay ô đó mờ.
- Cách ghi:
  - Bấm giữ thì thả tay là gửi, vuốt lên là huỷ.
  - Bấm một lần thì ghi đến khi bấm dừng, rồi nghe lại trước khi gửi.
- Mỗi tin tối đa 2 phút, định dạng m4a, đi qua đường gửi file sẵn có. Máy chủ chat nhận thêm `audio/mp4`.
- Bong bóng thoại: nút phát, sóng âm, số giây.
- Xin quyền micro ở lần đầu ghi.

**Z8. Nhấn giữ một tin**
- Nền tối, tin được nhấc lên.
- Hàng cảm xúc: thẻ trắng cao 44pt gồm ❤️👍😆😮😭😡 và "+".
- Lưới thao tác 4 cột, biểu tượng màu 28pt, chữ 14pt, mỗi hàng 76pt. Giữ đúng vị trí theo Zalo, bỏ ô app không có:
  - Hàng 1: Trả lời (tím) · Chuyển tiếp · Lưu Cloud của tôi · Thu hồi (cam, chỉ tin của mình).
  - Hàng 2: Sao chép · Ghim (cam) · Nhắc hẹn · Chọn nhiều.
  - Hàng 3: Tạo tin nhắn nhanh · Chi tiết · Xoá (đỏ, chỉ xoá phía mình).
  - Bỏ ô Dịch & Đọc văn bản.

**Z9. Đang trả lời**
- Vuốt phải một tin, hoặc bấm Trả lời, thì thanh trích dẫn hiện trên ô nhập.
- Thanh trích dẫn: nền #F8F8F8 cao 44pt, vạch xanh 3pt bên trái, tên 14pt đậm, 1 dòng 13pt xám, nút X bên phải.
- Ở nhóm, ô nhập tự gắn "@Tên" màu xanh.
- Bong bóng có trích dẫn hiện khối trích bên trong bong bóng.

**Z10. Dải ghim đầu phòng**
- Thẻ trắng nổi bo 10, có bóng, cách mép 6pt, cao 62pt.
  - Bên trái: biểu tượng bong bóng xanh 20pt.
  - Giữa: nội dung 16pt và dòng "Tin nhắn của …" 13pt xám.
  - Bên phải: viên "+N ∨" viền xám.
- Bấm "+N ∨" thì mở 2 thẻ "Nhắc hẹn sắp tới" và "Danh sách ghim" trên nền tối 55%, có nút "Thu gọn ∧".
- Máy chủ chat thêm bảng `pins` (SQLite trên PC).

**Z11. Gõ "@" trong nhóm**
- Bảng gợi ý tên hiện ngay trên thanh nhập. Chờ anh chụp bảng này từ iPhone (Mac gõ từ bàn phím không bật được bảng); trong lúc chờ, theo bố cục dòng thành viên ở Z12.

**Z12. Trang tuỳ chọn (đẩy sang, không phải sheet)**
- Nhóm:
  - Ảnh ghép 70pt, tên 20pt đậm.
  - 4 nút tròn xám 40pt, chữ 13pt: Tìm tin nhắn · Thêm thành viên · Quản lý nhóm · Tắt thông báo.
  - Khối Ảnh, file, link: dải 5 ô 70pt.
  - Mỗi dòng cao 56pt. Giữa các khối có dải #F2F2F7 cao 8pt.
  - Thứ tự dòng: Thành viên · Tin ghim | Ẩn trò chuyện | Xoá lịch sử (đỏ) · Rời nhóm (đỏ).
- Thành viên:
  - Tab Tất cả / Trưởng và phó.
  - Dòng 70pt, ảnh 48pt. Trưởng nhóm có chìa khoá vàng. Vai trò 14pt xám.
- Quản lý nhóm (chỉ trưởng hoặc phó):
  - Tiêu đề khối 13pt màu xanh, công tắc xanh.
  - Quyền: đổi tên, ghim, thêm người.
  - "Giải tán nhóm" màu đỏ.
- 1-1:
  - 3 nút: Tìm tin nhắn · Trang cá nhân (hồ sơ nhân viên) · Tắt thông báo.
  - Dòng "Nhóm chung".

**Z13. Tìm trong phòng**
- Thanh trên đổi sang trắng: "<" và ô viên thuốc #F2F2F7 cao 34pt, bo 17pt, "Tìm tin nhắn". Con trỏ vào ô ngay.
- Thanh nhập đổi thành thanh công cụ cao 48pt.
  - Bên trái: lọc theo người, lọc theo ngày (22pt, cách nhau 24).
  - Bên phải: ∨ ∧ (18pt, cách nhau 28).
- Nhảy tới tin khớp ngay trong phòng, tô vàng chữ khớp. Máy chủ thêm tham số `from` và `date`.

**Z14. Thẻ đơn**
- Thẻ trắng bo 12 trong luồng tin. Gồm mã đơn, trạng thái, giá trị, người lên đơn.
- Bấm thẻ thì mở trang đơn. Số lấy lúc mở thẻ, theo quyền của người xem.

## Thứ tự làm và cách kiểm

| Đợt | Màn | Anh xem |
|---|---|---|
| 1 | Z2 thanh trên, Z3 bong bóng, Z4 thanh nhập, Z5 bảng ••• | Cài M Test lên iPhone anh + Artifact ảnh máy ảo cạnh ảnh Zalo đã che |
| 2 | Z1 danh sách, Z12 tuỳ chọn, Z13 tìm | Như trên |
| 3 | Z8 nhấn giữ, Z9 trả lời, Z10 dải ghim, Z11 @, Z6 cảm xúc | Như trên |
| 4 | Z7 ghi âm, Z14 thẻ đơn, Báo khẩn | PC đổi bản máy chủ chat |

Mỗi đợt xong khi:
- CI iOS xanh, gồm build và preview;
- ảnh máy ảo ChatStore.demo đặt cạnh ảnh Zalo đã che, lệch không quá 2pt ở các số đo trên.

## Chi phí, rủi ro
- Cloudflare: không đổi gì.
- Máy chủ chat trên PC có thêm:
  - bảng `pins`;
  - cột `urgent` trên `messages` (chỉ thêm cột);
  - file ghi âm, khoảng 1 MB mỗi phút.
- Repo công khai: không ảnh Zalo thật, không tên người thật, số trên ảnh là số ảo.
- Chức năng Zalo app không có thì bỏ ô đó và giữ nguyên chỗ các ô còn lại: QR, Thêm bạn, Lịch, Dịch, Bảng tin, Link nhóm, gọi video.
