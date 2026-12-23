# App bản 23: bộ nút, bộ icon, thao tác và cài đặt bot

Anh Vũ 23/12/2026 10h07: "Các con bot để báo cáo, thì phải có phần setting, setting con bot nào tên gì, báo cáo gì, chứ như này chung chung không quản lý được. Ngoài ra phải sửa toàn bộ hệ thống nút bấm, hệ thống phím, icon, biểu tượng, cách dùng. Chứ như trên nó basic quá, không ấn tượng... cứ nghiên cứu sâu, kĩ vào... t cần là kết quả tốt."

Anh Vũ 10h59, sau khi xem 3 kiểu: "kiểu 3 ok, nhưng chưa tốt nhất, t thấy mấy app ngân hàng làm cũng đẹp, bắt chước thử xem."

- Mẫu bấm được, 8 màn: https://claude.ai/artifact/QHvrA1UhMmhrBFzaVfT2GA
- **CHƯA LÀM. Chờ anh chọn kiểu.** Ba kiểu đang chờ: Kiểu 4 (Đầu trang xanh), Kiểu 5 (Thẻ xanh) và Kiểu 6 (đầu trang, nút của Kiểu 4; hình hai màu và ô chứa hình của Kiểu 5). Phần nào các kiểu khác nhau thì ghi ở bảng "Giá trị theo kiểu"; còn lại dùng chung.
- Mọi giá trị của kiểu nằm ở một tệp `Kieu.swift`. Màn hình không viết cứng màu, bo góc, bóng.
- Chỉ học cách bày của app ngân hàng. Không dùng logo, tên, hình của ngân hàng nào.
- Nhánh: `codex/ios-app-lan-10`, tách từ `codex/ios-app-lan-9` 9e5f84c7. Phần máy chủ: `claude/bot-cai-dat-2312` 95af59d0.
- Không đổi con số, cách tính, quyền xem, thanh dưới 7 mục, màu chủ đạo `#186932` / `#7dbe34`.
- Làm theo thứ tự A, B, C, D, E. Xong mỗi mục thì commit và nộp ảnh. App Store: không.

## Luật chung (viết một lần, mọi màn theo)

| Hình | Nghĩa | Ví dụ |
|---|---|---|
| Thẻ hoặc đầu trang xanh | Con số hay đối tượng chính của màn, mỗi màn **một** cái | Doanh thu công ty, bot đang cài đặt, khách đang xem |
| Nút có chữ | Làm một việc | Lưu, Gửi thử, Đăng nhập |
| Tròn 44 pt | Đi lại, công cụ | Quay lại, Tìm, Thêm |
| Ô có hình hai màu | Loại nội dung, chức năng | Bot, bộ phận, Khách hàng |
| Tròn có chữ hoặc ảnh | Người | Ảnh đại diện |

- Mỗi màn tối đa **một** nút chính. Nút xoá chữ đỏ, đứng riêng.
- Một màu nhấn là xanh logo. Đỏ, cam chỉ để báo trạng thái (hỏng, cần chú ý). Bộ phận phân biệt bằng hình và chữ, không bằng màu.
- Vùng bấm tối thiểu 44 × 44 pt, kể cả khi hình nhỏ hơn.
- Bấm giữ thì có menu ở mọi dòng danh sách. Vuốt chỉ là đường tắt: việc nào làm được bằng vuốt thì phải làm được bằng bấm.

## Giá trị theo kiểu

| | Kiểu 4: Đầu trang xanh | Kiểu 5: Thẻ xanh |
|---|---|---|
| Đầu màn | Nền xanh phủ từ mép trên, chữ trắng, cuộn đi cùng nội dung; thẻ trắng đầu tiên đè lên mép dưới | Nền sáng: `#cfeeb0` ở mép trên nhạt dần thành `#f2f6f3` ở 340 pt |
| Con số chính | Đặt thẳng trên nền xanh | Trong thẻ xanh bo 24, dưới thẻ có dải 2 việc cao 47 |
| Xanh của đầu trang, thẻ | `#0d4d27` → `#186932` (50%) → `#23793a`, góc trên phải ngả `#8dcd3e` 50% | `#0d4d27` → `#186932` (48%) → `#26803b`, góc trên phải ngả `#96d642` 55% |
| Hình ruộng của logo chìm trong nền | trắng 13% | trắng 15% |
| Hình hai màu | nét (`_net_a`, `_net_b`): `#186932` và `#7dbe34`; trên nền xanh: trắng và `#c4ee75` | đặc (`_dac_a`, `_dac_b`): `#186932` và `#8fd048` |
| Ô chứa hình | tròn, nền `#f1f8e9` | vuông bo 31%, nền `#e4f5d5` |
| Ô báo động | nền `#ffeced`, hình `#c2253f` và `#f08a99` | nền `#ffeced`, hình `#c2253f` và `#f58d9d` |
| Bo thẻ trắng | 18 | 20 |
| Nút chính | bo 14, `#3c8a2f` → `#186932` → `#125a2a` theo chiều ngang | viên thuốc, `#186932` |
| Nút phụ | trắng, viền xanh 1,2 | nền `#e4f5d5`, chữ `#125028`, không viền |
| Viên chọn, đang chọn | nền `#eef8e3`, viền xanh 1,6, bo 12 | nền `#186932`, chữ trắng, viên thuốc |
| Nút nhanh | tròn 54 | vuông bo 18, cạnh 52 |

Kiểu 6 lấy cột Kiểu 5 ở ba dòng "Hình hai màu", "Ô chứa hình", "Ô báo động" và nút nhanh vuông bo 18; mọi dòng khác lấy cột Kiểu 4. Hình đặc nằm trên nền xanh: trắng và `#c4ee75`.

Nền tối (mọi kiểu): nền `#0f1613`, thẻ `#18211c`, xanh đầu trang giữ nguyên nhưng bớt vệt sáng còn 25%, ô chứa hình `#1f3327` với hình `#a9dd6a` và `#4f8f3d`, chữ xanh `#8fd048`.

## A. Nền: nút, icon, màu

**A1. Bộ icon một nguồn.** Bộ Solar (480 Design, CC BY 4.0). Đã chọn sẵn 145 hình, mỗi hình 4 kiểu, trong `icon-solar.json`.
- Chạy `python3 dung-icon.py <Assets.xcassets>`: ra `Solar/so_*.imageset`, 870 hình, không có mặt nạ hay phần cắt nên Xcode đọc thẳng.
- Hình hai màu gồm hai lớp chồng nhau: vẽ `_b` trước (màu phụ), `_a` đè lên (màu chính). Lớp nào không có tệp thì bỏ qua.
- `bang-icon.json` nối tên đang dùng trong app (SF Symbol, `ic_m_*`) sang hình Solar. Đổi `Reicon.swift` thành `BieuTuong.swift` đọc bảng này (`net` = `so_x`, `dac` = `so_x_dac`), nên phần lớn chỗ gọi không phải sửa.
- Kiểu dùng: **nét một màu** cho công cụ và điều hướng; **đặc một màu** khi đang chọn hoặc cỡ dưới 18 pt; **hai màu** trong ô chứa hình, nút nhanh, ô chức năng.
- Giữ SF Symbol cho đúng các ký hiệu: `chevron.*`, `checkmark`, `xmark`, `plus`, `minus`, `ellipsis`, `faceid`, `circle`, `circle.fill`, `circle.inset.filled`, `square`, `arrowtriangle.down.fill`. Ngoài danh sách này không còn `Image(systemName:)` nào.
- Bỏ thư mục `Reicon` và 16 hình `ic_m_*` khi không còn chỗ gọi.
- Ghi nguồn vào `THIRD_PARTY_NOTICES.md` và màn Giấy phép: "Solar Icon Set của 480 Design, giấy phép CC BY 4.0, https://creativecommons.org/licenses/by/4.0/".

**A2. Bốn khối dùng lại** (tên cũ `OIcon`, `NRMetric`, `MTCard` gộp về đây):

- `DauTrang` (Kiểu 4) hoặc `TheChinh` (Kiểu 5): nhãn, con mắt, số chính 46 đậm, chênh lệch so kỳ trước, đường nhỏ hôm nay so hôm qua, dải việc.
- `OHinh(hinh, co)`: ô chứa hình hai màu, 4 cỡ 40, 44, 50, 66.
- `LuoiChucNang`: 4 cột, 8 ô, chữ 12,5, tối đa hai dòng.
- `DongSo`: hình, tên, dòng phụ, số thẳng hàng bên phải (chữ số đều nhau), chênh lệch dưới số.

**Con mắt ẩn số.** Bấm thì mọi số tiền ở Tổng quan, bốn trang bộ phận và hồ sơ khách thành `•••••`. Nhớ theo máy. Thông báo ngoài màn khoá và ảnh chụp nhanh khi chuyển app cũng ẩn theo. Số đơn, tỉ lệ vẫn hiện. Không gọi lại máy chủ khi bấm.

**8 ô hay dùng.** Mặc định: Khách hàng, Đơn hàng, Cuộc gọi, Nhân viên, Trong ca, Cuối tháng, Bot báo cáo, Xem tất cả. Ô cuối cố định. "Tuỳ chỉnh": kéo đổi chỗ, bớt, thêm từ danh sách trang của mục Khác. Chỉ hiện trang tài khoản đó được xem. Lưu theo máy và theo tài khoản.

**A3. Bộ nút** (`Nut.swift`), thay 361 chỗ `.buttonStyle(.plain)` và nút tự vẽ:

| Tên | Cỡ | Dùng cho | Khi ấn |
|---|---|---|---|
| `NutChinh` | cao 50, chữ 16 đậm | việc chính của màn | co 0,96, nền đậm hơn (`#11502a`) |
| `NutPhu` | cao 50 (nhỏ: 38) | việc phụ | co 0,96, nền xanh nhạt hơn một bậc |
| `NutXoa` | như NutPhu, chữ đỏ, viền đỏ nhạt | xoá, rời nhóm, đăng xuất | như trên |
| `NutTron` | 44 × 44 | quay lại, tìm, thêm | co 0,96 |
| `NutNhanh` | hình 52 đến 54, chữ 12,5 dưới | hàng việc nhanh | hình co 0,94, chữ đứng yên |
| `Vien` | cao 40 | chọn giờ, ngày, POS, bộ lọc | co 0,96 |
| `DongBam` | cao tối thiểu 56 | dòng danh sách | nền `#eef4f0`, không co |
| `TheBam` | thẻ số | thẻ mở chi tiết | co 0,97 |
| `PhimSo` | cao 54, chữ 26 | bàn phím mã khoá, gọi điện | nền xanh nhạt, rung nhẹ |

Màu, bo góc, viền lấy ở "Giá trị theo kiểu".

- Ấn xuống 0,12 giây, nhả bật lò xo 0,35 giây. Rung nhẹ khi ấn nút chính, nút tròn, công tắc; rung "xong" khi lưu được; rung "lỗi" khi hỏng. Bật "Giảm chuyển động" thì chỉ đổi màu, không co.
- Đang chạy: nút giữ nguyên bề rộng, chữ đổi thành vòng quay rồi thành dấu tích 0,9 giây. Không bấm được hai lần.
- Tắt: mờ 42% kèm một dòng nói vì sao chưa bấm được, nếu người dùng không tự thấy lý do.
- Bo góc cả app chỉ còn 5 mức lấy từ `Kieu.swift`. Hiện có hơn 20 mức.

**A4. Bàn phím và ô nhập.** Ô nhập cao 52, bo 18, viền xanh 2 px khi đang gõ. Loại phím đúng nội dung: số điện thoại `.phonePad`, tiền và số lượng `.numberPad`, email `.emailAddress`, tìm kiếm có nút "Tìm". Phím số có thanh "Xong". Kéo danh sách thì bàn phím tự ẩn. Ô đang gõ không bị bàn phím che.

## B. Thao tác

| Ở đâu | Vuốt phải | Vuốt trái | Bấm giữ |
|---|---|---|---|
| Danh sách tin nhắn | Đã đọc / Chưa đọc | Ghim, Tắt báo, Thêm | Xem nhanh phòng và menu |
| Tin nhắn trong phòng | Trả lời | (không) | Hàng cảm xúc và menu |
| Danh sách khách | Gọi | Đặt lịch gọi lại, Ghi chú | Gọi, Chép số, Mở hồ sơ, Ghim |
| Danh sách đơn | Gọi khách | Chép mã đơn | Chép mã, Mở khách, Chuyển tiếp |
| Việc, lịch hẹn | Xong | Dời ngày | Xong, Dời, Mở |
| Thẻ báo cáo của bot | (không) | (không) | Chuyển tiếp cả thẻ hoặc từng mục, Chép số, Cài đặt bot |

- Vuốt hết cỡ chỉ dùng cho việc hoàn tác được. Việc làm xong hiện thanh nhỏ có nút "Hoàn tác" 5 giây.
- Bấm lại mục đang mở ở thanh dưới thì về đầu trang (đang có, giữ).
- Lần đầu mở danh sách tin nhắn: hàng đầu tự hé 1 lần để thấy có thể vuốt. Chỉ một lần cho mỗi máy.

## C. Bot báo cáo

Dữ liệu từ web, app không viết cứng tên, hình, màu, tên mục nữa. Mẫu JSON (số ảo): `mau-api-bot.json`.

| Gọi | Để làm gì |
|---|---|
| `GET /api/giao-viec/bot` | Danh sách bot, người nhận, lịch, `danhMuc` (tên mục, hình, màu) |
| `PUT /api/giao-viec/bot` `{id, caiDat, lich?}` | Lưu một bot (chỉ chủ hệ thống) |
| `POST /api/giao-viec/bot/nguoi` `{bot, nguoi, nhan}` | Thêm, bỏ người nhận, có hiệu lực ngay |
| `GET /api/giao-viec/bot/xem?id=` | Thẻ xem trước (`the`) hoặc tin chữ (`tin`). Thẻ xem trước đủ mục, app tự lọc theo `caiDat.phan` |
| `POST /api/giao-viec/bot/thu` `{id, caiDat}` | Gửi thử bản đang chỉnh, chỉ về chính người bấm |

Phòng chat trả thêm `botIcon`, `botMau`; `name` là tên bot đã đặt. Máy chủ chat cũ không trả hai trường này thì dùng hình mặc định theo `bot`. App vẽ bot bằng xanh của kiểu, riêng `do` là ô báo động; `mau` là màu trên web, app không cho chọn nhưng khi lưu phải gửi lại nguyên giá trị cũ.

- **C1. Danh sách bot** (ô Bot báo cáo ở Tổng quan, mục Khác, Tuỳ chọn của phòng bot). Đầu màn: "Lượt gửi kế tiếp" với giờ lớn, số bot đang chạy, hai việc: Xem thử, Đã gửi. Dưới: mỗi dòng một bot gồm hình, tên, các mục đang bật, giờ gửi, công tắc; chưa ai nhận thì ghi rõ. Kéo xuống để tải lại.
- Mẫu có thêm nút "Thêm bot" và "Tạm im tất cả": máy chủ chưa có, bản này **không** đưa vào. Đầu não làm phần máy chủ rồi mới giao.
- **C2. Cài đặt một bot**, theo thứ tự: đầu màn có hình lớn và tên (bấm để đổi tên, hình), trạng thái; công tắc; Gửi lúc nào (viên giờ, viên thứ); Báo cáo những gì (công tắc từng mục, giữ và kéo để đổi thứ tự); Dạng tin (Thẻ, Ảnh); Ai nhận (hàng người, nút thêm, ghi rõ ai chưa nhận được và vì sao); Đã gửi gần đây. Thẻ xem trước ở đầu trang, đổi theo khi chỉnh.
- Thanh dưới màn: "Lưu" và "Gửi thử cho tôi". Rời màn khi chưa lưu thì hỏi "Lưu", "Bỏ thay đổi".
- Ràng buộc giống web: giữ ít nhất một mục, một giờ, một ngày. Chọn đủ mọi giờ thì gửi `gio: null`. Lỗi máy chủ hiện nguyên câu.
- **C3. Phòng của bot.** Đầu phòng: hình của bot, tên, dòng "Báo cáo Sale · lần tới 12h", nút bánh răng mở C2. Không có ô gõ tin; thay bằng một dòng "Bot chỉ gửi báo cáo. Bấm giữ thẻ để chuyển tiếp".
- **C4. Tuỳ chọn của phòng bot.** Bỏ "Đổi hình nền", "Ghim" lặp, danh sách thành viên. Hàng nút nhanh: Cài đặt bot, Tìm, Ghim, Tắt báo. Dưới là Ảnh, tệp, liên kết và Xoá lịch sử.
- Không phải chủ hệ thống: xem được C1, C2 ở dạng chỉ đọc nếu máy chủ cho; bị 403 thì ẩn lối vào.

## D. Hồ sơ khách, Tuỳ chọn nhóm, tìm kiếm

- **D1. Hồ sơ khách**: đầu trang là tên, số điện thoại (che theo quyền như hiện tại), nhãn trạng thái. Hàng nút nhanh: Gọi, Nhắn, Ghi chú, Hẹn gọi. Đầu màn: Tổng chi tiêu (ẩn được), số lần mua, trung bình mỗi lần. Dưới là dòng thời gian gộp đơn, cuộc gọi, ghi chú; lọc bằng viên. Không để hai nút 27 pt cạnh nhau.
- **D2. Tuỳ chọn nhóm và chat riêng**: cùng khung với C4, dòng nào cũng có icon và thẳng hàng, "Rời nhóm" đứng riêng cuối trang.
- **D3. Trạng thái rỗng, lỗi, đang tải**: một mẫu chung cho cả app: hình hai màu, một câu, một nút. Khung xám lúc tải giống bố cục thật.

## E. Lỗi bố cục đã thấy ở bản 22

1. Hàng cảm xúc hiện dấu "?" trên máy ảo: kiểm trên iPhone thật, thay bằng hình của app nếu vẫn lỗi.
2. Bấm giữ tin: khung xem trước cao gấp đôi chữ.
3. Thẻ cuộn xuống dưới đầu phòng vẫn nhận bấm thay cho nút Quay lại.
4. VoiceOver đọc dính nhãn: mỗi nút một nhãn, thẻ số đọc "tên, số, so với hôm qua".
5. "Ghim" có ở hai chỗ; dòng công tắc thiếu icon nên lệch hàng.
6. Tên phòng bị cắt sớm. Cho hai dòng ở Tuỳ chọn, một dòng ở đầu phòng.
7. Viên "Tin nhắn chưa đọc" xuống dòng.
8. Ảnh đại diện lệch khoảng 10 pt giữa tin chữ và tin thẻ.
9. Icon ở ô soạn tin lẫn nhiều bộ.
10. Dòng phụ của "Ghi cuộc gọi" bị cắt.
11. Tên và mã nhân viên xuống dòng xấu ở mục Khác.
12. Nút "Tạo" trong phiếu nhắc hẹn chỉ là chữ mờ: dùng `NutChinh`.
13. Ngày giờ lẫn kiểu. Dùng một kiểu: hôm nay "10:07", hôm qua "Hôm qua 10:07", trong năm "23/12", khác năm "23/12/2025".
14. Nút tròn cuộn xuống che dòng "Xem hết 12 dòng".
15. Tiêu đề "Tin nhắn" đổi cỡ sau khi quay lại.
16. Hai nút 27 pt ở Tổng quan nhỏ hơn 44 pt.
17. `DemoMode.swift`: đơn MT90101 có tên giống người thật, đổi thành "NV Mẫu 1".

## Tiêu chí xong

- `grep -rn 'Image(systemName:' ios` chỉ còn các ký hiệu trong danh sách giữ ở A1. `grep -rn 'buttonStyle(.plain)'` còn 0, trừ chỗ có ghi chú lý do.
- Ảnh từng màn trước và sau: Tin nhắn, Phòng chat, Phòng bot, Tuỳ chọn (bot, nhóm, riêng), Danh sách bot, Cài đặt bot, Hồ sơ khách, Danh sách khách, Đơn, Tổng quan, Khác, Đăng nhập. iPhone SE, 17 Pro Max; sáng và tối; cỡ chữ lớn nhất ở 5 màn chính.
- Bảng màu, bo góc, bóng chỉ có ở `Kieu.swift`: tìm mã màu `Color(hex` ngoài tệp này ra 0, trừ màu thương hiệu của POS và biểu đồ.
- Phim: ấn nút chính, bấm con mắt, đổi chỗ 8 ô, vuốt danh sách, bấm giữ, đổi thứ tự mục, lưu, gửi thử.
- Test đơn vị: đọc `mau-api-bot.json`; lọc và xếp mục khớp web; phòng không có `botIcon` vẫn hiện; lưu lỗi thì giữ phần đang chỉnh.
- Build Debug và Release 0 lỗi, 0 cảnh báo. Không có số hay tên thật trong mã, ảnh, phim.
- Đầu não kiểm mã và ảnh, đạt mới tải lên TestFlight nội bộ.
