# Plan: chat trong app giống Zalo (15/12/2026)

Anh Vũ 15/12 9h24: giao diện chat phải giống app Zalo trên điện thoại (bố cục, thao tác, vị trí nút). Chỉ khác màu (xanh MEGATECH #186932 → #7dbe34). Không dùng logo, biểu tượng, nhãn dán hay tên Zalo.
Gộp luôn 4 việc chat còn thiếu của giao diện 2.0: thẻ đơn, dải ghim, @Sếp tin khẩn, ghi âm.

Nguồn: Mac xem Zalo trên iPhone anh qua Phản chiếu iPhone, chỉ xem (15/12 10h00–10h06, chỉ phòng "Cloud của tôi"), cùng sổ học 12/12 (d63f4ddb).
Ảnh Zalo giữ trên Mac, KHÔNG đưa lên repo. Artifact trước/sau vẽ lại bằng tên và số ảo.

Phạm vi: chỉ app iOS (`ios/Megatech/Megatech/Chat/*`). Ghi âm và thẻ đơn có thêm phần máy chủ chat trên PC (`chat/`).
Không đụng Cloudflare, không tăng đọc/ghi D1.

## Bảng so từng màn

| Màn | Zalo | M Test hiện tại | Sửa |
|---|---|---|---|
| Danh sách | Thanh màu chỉ có ô "Tìm kiếm" + QR + "+"; tab "Ưu tiên · Khác"; dòng 58pt, ảnh 48pt | Tiêu đề lớn "Tin nhắn", ô tìm dưới tiêu đề, nút Danh bạ/Tạo nhóm, thanh trắng | Z1 |
| Thanh trên phòng | Nền màu, "<" + tên canh TRÁI, kính lúp, 3 gạch | Tên canh giữa, nút "i", nền trắng | Z2 |
| Bong bóng | Nền phòng xám xanh, giờ ở tin cuối cụm, viên "Đã gửi/Đã xem" ngoài bong bóng, ngày là viên xám | "Đã gửi" chữ trần, tim ở mọi bong bóng | Z3 |
| Thanh nhập | Phẳng, không khung: mặt cười · ô chữ · ••• · micro · ảnh; gõ chữ thì hiện máy bay giấy | Ô chữ có khung bo 20, thiếu micro | Z4 |
| Bảng ••• | Lưới 4×2 thay bàn phím | Menu "Gửi file" | Z5 |
| Cảm xúc | Hàng tab trên + lưới | Lưới 8 cột, không hàng tab | Z6 |
| Ghi âm | Bảng "Bấm hoặc bấm giữ để ghi âm", nút tròn lớn | Chưa có | Z7 |
| Thông tin phòng | Đẩy trang mới, hàng nút tròn, thẻ Ảnh/File/Link | Mở dạng sheet | Z8 |
| Tìm trong phòng | Thanh trên đổi trắng, ô viên thuốc, thanh đáy ∨ ∧, nhảy ngay trong phòng | Ô tìm chen dưới thanh trên, kết quả ra danh sách riêng | Z9 |
| Nhấn giữ / trả lời / ghim / @ | Chưa xem được (cần ảnh anh chụp) | Có menu nhấn giữ, có trả lời | Z10, Z11 |

## Các bước (mỗi bước 1 commit, CI iOS xanh, ảnh máy ảo bằng ChatStore.demo)

**Z1. Danh sách hội thoại**
- Bỏ tiêu đề lớn. Thanh trên nền gradient xanh MEGATECH, cao 44pt.
- Trái: kính lúp + "Tìm kiếm" (bấm vào mở ô tìm). Phải: "+" mở menu Tạo nhóm · Danh bạ. Không có QR.
- Dưới thanh: 2 tab chữ canh trái "Ưu tiên · Khác", gạch chân 2pt, chấm đỏ khi tab kia có tin chưa đọc.
  - "Ưu tiên" gồm phòng có ghim, phòng 1-1 và nhóm mình được @.
  - "Khác" gồm phòng Hệ thống và nhóm đã tắt thông báo.
- Dòng 58pt: ảnh 48pt, tên 17pt, dòng phụ 15pt ("Bạn: …" khi mình gửi). Giờ ở góc phải trên, có ghim nhỏ trước giờ.
- Xong khi: ảnh máy ảo khớp bố cục ở Artifact. Vuốt dòng và nhấn giữ vẫn chạy như cũ.

**Z2. Thanh trên trong phòng**
- Nền gradient xanh, liền với thanh trạng thái, chữ trắng.
- "<", rồi tên canh trái kèm dòng phụ ("Đang hoạt động" hoặc số thành viên).
- Bên phải: kính lúp (mở Z9) và 3 gạch (mở Z8). Bỏ nút "i".
- Xong khi: vào và thoát phòng mượt, không giật màu thanh trạng thái.

**Z3. Bong bóng**
- Nền phòng #E9EDF2 (bản tối riêng). Bong bóng của mình xanh lá rất nhạt, bo 8, không đuôi.
- Giờ chỉ ở tin cuối mỗi cụm, nằm trong bong bóng.
- Tin cuối của mình có viên xám "✓ Đã gửi" hoặc "Đã xem" bên ngoài, canh phải. Ngày là viên xám giữa màn.
- Nút thả tim chỉ hiện ở tin cuối nhận được.
- Xong khi: test giao diện ChatRoom đủ 4 trạng thái (đang gửi, đã gửi, đã xem, lỗi).

**Z4. Thanh nhập**
- Hàng trắng phẳng, ô chữ không khung. Thứ tự: mặt cười · "Tin nhắn" · ••• · micro · ảnh.
- Gõ chữ thì 3 nút phải đổi thành máy bay giấy xanh. Enter vẫn gửi.
- Bấm mặt cười, •••, micro thì mở bảng thay bàn phím (cao bằng bàn phím, khoảng 300pt). Nút đang mở đổi màu xanh. Bấm lại thì về bàn phím.

**Z5. Bảng •••, lưới 4 cột** (chỉ hiện mục làm được)
- Hàng 1: Tài liệu · Thẻ đơn · Báo khẩn @Sếp · Tin nhắn nhanh.
- Hàng 2: Danh thiếp nhân viên · Nhắc hẹn.
- Thẻ đơn: tìm đơn theo mã trên web tổng (POS mình được xem), gửi thành thẻ gồm mã, trạng thái, giá trị, người lên đơn. Bấm thẻ mở trang đơn.
  - Máy chủ chat lưu mã đơn. Số trên thẻ lấy lúc mở, theo quyền người xem.
- Báo khẩn @Sếp: tin có cờ khẩn. Máy chủ chat đẩy thông báo mức "time-sensitive" và bật đảo động chế độ "@SẾP · TIN KHẨN" (đã có ở đợt Dynamic Island).
  - Mỗi người tối đa 3 lần khẩn mỗi giờ.
- Tin nhắn nhanh: mẫu câu tự lưu trên máy.
- Nhắc hẹn: chọn giờ, tới giờ phòng nhận tin nhắc từ "Hệ thống".

**Z6. Bảng cảm xúc**
- Thêm hàng tab trên cùng (Gần đây · Mặt cười · Cử chỉ · Đồ vật · Ký hiệu) và giữ nút xoá lùi.
- Không có nhãn dán Zalo.

**Z7. Ghi âm**
- Bảng có chữ "Bấm hoặc bấm giữ để ghi âm" và nút tròn xanh 80pt.
  - Bấm giữ thì thả tay là gửi, vuốt lên là huỷ.
  - Bấm một lần thì ghi đến khi bấm dừng, nghe lại được trước khi gửi.
- Tối đa 2 phút, định dạng m4a, đi đường gửi file sẵn có. Máy chủ nhận thêm `audio/mp4`; âm thanh không qua bước kiểm ảnh.
- Bong bóng tin thoại có nút phát, sóng âm và số giây.
- Chưa làm "Gửi dạng văn bản" (chuyển giọng nói thành chữ); sẽ hỏi anh sau.
- Xin quyền micro ở lần ghi đầu tiên (Info.plist NSMicrophoneUsageDescription).

**Z8. Thông tin phòng**
- Đổi sheet thành trang đẩy sang.
- Trên cùng: ảnh 56pt, tên 18pt đậm, nhãn.
- Hàng nút tròn: Tìm tin nhắn · Thành viên · Tắt thông báo · Tin ghim.
- Thẻ "Ảnh · File · Link" bo 12.
- Giữ nguyên các mục quản trị đang có (đổi tên, thêm người, rời nhóm).

**Z9. Tìm trong phòng**
- Thanh trên đổi trắng: "<" và ô viên thuốc "Tìm tin nhắn", con trỏ vào ngay.
- Thanh nhập đổi thành thanh công cụ: trái là lọc theo người và theo ngày; phải là ∨ ∧ để nhảy giữa các kết quả ngay trong phòng, tô vàng chữ khớp.
- Máy chủ có sẵn tìm kiếm; chỉ thêm tham số `from` và `date`.

**Z10. Dải ghim đầu phòng**
- Dưới thanh trên có một dải trắng: biểu tượng ghim, tin ghim mới nhất và số ghim "+2".
- Bấm vào thì nhảy tới tin đó; bấm giữ thì mở danh sách ghim.
- Ghim/bỏ ghim tin qua menu nhấn giữ. Máy chủ thêm bảng `pins` (SQLite trên PC).

**Z11. Nhấn giữ một tin**
- Có hàng cảm xúc phía trên và lưới thao tác: Trả lời · Chuyển tiếp · Sao chép · Ghim · Thu hồi · Chi tiết.
- Vuốt phải một tin để trả lời. Trích dẫn hiện trong bong bóng.
- Xếp đúng bố cục theo ảnh anh chụp ở danh sách dưới.

Thứ tự làm: Z2 → Z4 → Z5 (trừ thẻ đơn) → Z1 → Z3 → Z9 → Z8 → Z6 → Z10 → Z11 → Z7 → thẻ đơn.
Mỗi 2–3 bước: cài M Test lên iPhone anh và gửi Artifact ảnh trước/sau.

## Ảnh anh cần chụp (Mac không xem được vì luật chỉ vào "Cloud của tôi")
Chụp bằng Zalo trên iPhone, chỗ nào có tên hay nội dung thì che hoặc dùng nhóm ít riêng tư. Em chỉ học bố cục.
1. Nhấn giữ một tin (menu thao tác + hàng cảm xúc).
2. Một tin đang trả lời (khung trích dẫn trên thanh nhập).
3. Bong bóng có trích dẫn trong phòng.
4. Phòng 1-1: thanh trên (nút gọi), tin cuối "Đã xem".
5. Phòng nhóm có dải tin ghim ở trên.
6. Đang gõ "@" trong nhóm (danh sách gợi ý tên).
7. Vuốt một dòng ở danh sách hội thoại (các nút hiện ra).
8. Đang ghi âm (đang bấm giữ nút micro).

## Chi phí, rủi ro
- Cloudflare: không đổi. Thẻ đơn đọc web tổng trên PC, một lần mỗi lần mở thẻ.
- Máy chủ chat (PC) có thêm:
  - bảng `pins` và cờ `urgent` trên `messages`, theo kiểu chỉ thêm cột, không sửa dữ liệu cũ;
  - file âm thanh khoảng 1 MB mỗi phút ghi.
  PC phải đổi bản máy chủ chat (Đầu não báo).
- Repo công khai: không ảnh Zalo thật, không tên người thật. Số trên ảnh là số ảo.
