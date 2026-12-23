# App bản 23: giao diện Kiểu 5 "Thẻ xanh", bộ nút, bộ icon, cài đặt từng bot

**Anh Vũ chốt Kiểu 5 lúc 11h19 23/12/2026.** Làm hết mọi màn. TestFlight nội bộ sau khi Đầu não kiểm. Không gửi App Store.

- Yêu cầu gốc (23/12 10h07): "Các con bot để báo cáo, thì phải có phần setting, setting con bot nào tên gì, báo cáo gì... Ngoài ra phải sửa toàn bộ hệ thống nút bấm, hệ thống phím, icon, biểu tượng, cách dùng. Chứ như trên nó basic quá, không ấn tượng... cứ nghiên cứu sâu, kĩ vào... t cần là kết quả tốt." (10h59): "t thấy mấy app ngân hàng làm cũng đẹp, bắt chước thử xem."
- Mẫu: 18 ảnh trong `mau/` (số ảo). Bản bấm được: https://claude.ai/artifact/QHvrA1UhMmhrBFzaVfT2GA, chọn Kiểu 5.
- Nhánh `codex/ios-app-lan-10`, tách từ `codex/ios-app-lan-9` 9e5f84c7. Máy chủ: `claude/bot-cai-dat-2312` 95af59d0.
- Giữ nguyên: mọi con số, cách tính, quyền xem, đường dẫn, thanh dưới 7 mục có chấm trượt, màn vào kiểu B, màu `#186932` / `#7dbe34`, luật bảng 16/12 (hàng lẻ tô xanh mờ, kẻ xanh mảnh, không dùng xám).
- **Không màn nào mất số hay nút đang có.** Mẫu chỉ vẽ phần đầu của mỗi màn; phần còn lại của màn thật xếp tiếp bên dưới theo cùng khuôn.
- Không dùng logo, tên, hình của ngân hàng nào.
- Thứ tự: A, D, C, B, E. Xong mỗi mục thì commit và nộp ảnh, không đợi xong hết.

## Luật chung

| Hình | Nghĩa |
|---|---|
| Thẻ xanh | Con số hoặc đối tượng chính của màn. Mỗi màn tối đa **một** |
| Nút có chữ, viên thuốc | Làm một việc |
| Tròn trắng 44 pt | Đi lại, công cụ: tìm, thêm, chuông |
| Ô vuông bo, hình hai màu | Loại nội dung, chức năng: bot, bộ phận, Khách hàng |
| Tròn có chữ hoặc ảnh | Người |

- Mỗi màn tối đa **một** nút chính. Nút xoá chữ đỏ, đứng riêng cuối trang.
- Một màu nhấn là xanh logo. Đỏ, cam chỉ báo trạng thái. Bộ phận phân biệt bằng hình và chữ, không bằng màu riêng.
- Vùng bấm tối thiểu 44 × 44 pt. Chữ trên mọi nền đạt tương phản 4,5 (số lớn: 3).
- Bấm giữ thì có menu ở mọi dòng danh sách. Việc nào làm được bằng vuốt thì phải làm được bằng bấm.

## A. Nền

**A1. Màu, bo góc, bóng.** Sửa giá trị trong `Palette.swift` và `MT` (`MTKit.swift`), để phần lớn màn đổi theo mà không sửa từng chỗ.

| Tên | Sáng | Tối | Ghi chú |
|---|---|---|---|
| `mtBackground` | `#f2f6f3` | `#08120f` | nền trang |
| `nenTren` (mới) | `#cfeeb0` → `#e4f5d3` (110 pt) → `#eef6ec` (210) → nền trang (340) | `#123321` → nền trang (260) | vệt xanh nhạt ở đầu mọi màn, đứng yên khi cuộn |
| `mtSurfaceCard` | `#ffffff` | `#12211b` | |
| `mtCardBorder` | bỏ viền | giữ như cũ | thẻ sáng dùng bóng `0 10 24 -18`, màu `#0c321c` 40% |
| `mtBrandPrimary`, `brandTop` | `#186932` | `#26803b` | nút chính, công tắc bật, viên đang chọn |
| `accent` | `#186932` | `#8fd048` | chữ bấm được, hình nét |
| `oHinh` (mới) | `#e4f5d5` | `#1f3327` | nền ô chứa hình, nền nút phụ |
| `hinhA`, `hinhB` (mới) | `#186932`, `#8fd048` | `#a9dd6a`, `#4f8f3d` | hai màu của icon |
| `chuPhu` (mới) | `#125028` | `#cdefa0` | chữ trên nút phụ |
| `oBao`, `baoA`, `baoB` (mới) | `#ffeced`, `#c2253f`, `#f58d9d` | `#3a1a20`, `#ff9aa8`, `#a3465a` | ô báo động |
| `theXanh` (mới) | `#0d4d27` → `#186932` (48%) → `#26803b`, hướng 110°, thêm vệt tròn `#96d642` 55% ở góc trên phải | như sáng, vệt còn 25% | nền thẻ xanh |

- Bo góc cả app chỉ còn 5 mức: thẻ xanh 24, thẻ trắng 20, ô trong thẻ 14 (ô số 18), phiếu trượt 28, viên thuốc. Hiện có hơn 20 mức.
- 223 chỗ `Color(hex:` trong 23 tệp chuyển về tên trong `Palette`, trừ màu POS, màu hãng vận chuyển, màu biểu đồ.

**A2. Bộ icon một nguồn.** Bộ Solar (480 Design, CC BY 4.0), 145 hình trong `icon-solar.json`.
- Chạy `python3 dung-icon.py <Assets.xcassets>`: ra `Solar/so_*.imageset`, 580 hình, không có mặt nạ nên Xcode đọc thẳng.
- `so_x` nét một màu; `so_x_dac` đặc một màu; hai màu gồm `so_x_dac_b` (vẽ trước, `hinhB`) và `so_x_dac_a` (đè lên, `hinhA`). Thiếu tệp `_b` thì chỉ vẽ `_a`.
- **Hai màu** ở ô chứa hình, nút nhanh, 8 ô hay dùng, thanh dưới (màu nhạt `#4d7a60` và `#b9dc93`; mục đang mở trắng). **Nét** ở đầu màn, công cụ, dải việc của thẻ xanh. **Đặc một màu** cho hình dưới 18 pt.
- `bang-icon.json` nối 229 tên đang dùng (SF Symbol, `ic_m_*`) sang Solar. `MetricIcon` và `Reicon.swift` đọc bảng này, nên phần lớn chỗ gọi không phải sửa.
- Giữ SF Symbol cho đúng các ký hiệu: `chevron.*`, `checkmark`, `xmark`, `plus`, `minus`, `ellipsis`, `faceid`, `circle`, `circle.fill`, `circle.inset.filled`, `square`, `arrowtriangle.down.fill`.
- Bỏ thư mục `Reicon` và 16 hình `ic_m_*` khi hết chỗ gọi. Ghi nguồn vào `THIRD_PARTY_NOTICES.md` và màn Giấy phép: "Solar Icon Set của 480 Design, giấy phép CC BY 4.0, https://creativecommons.org/licenses/by/4.0/".

**A3. Khối dùng lại.** Sửa bên trong khối cũ để giữ chỗ gọi; chỉ thêm khối mới khi chưa có.

| Khối | Từ khối cũ | Quy cách |
|---|---|---|
| `TheXanh` | `MTPortfolioHero`, `MTMetricHeroCard`, `MTDeptHero`, `heroSurface`, `brandBanner` | Bo 24, lề 17. Nhãn 14 kèm con mắt; số 46 đậm 750, co còn 60% khi dài; dòng so sánh: viên trắng 18% cao 25 và chữ 13,5. Góc phải: đường nhỏ hoặc cụm hình. Hình ruộng của logo (`LogoArt.fieldD`) trắng 15%, rộng 380, lệch ra góc trên phải. Chân thẻ: dải cao 47, nền `#042813` 30%, hai ô bằng nhau có vạch ngăn |
| `OHinh` | `IconSquare`, `StatCard`, `KpiCard` | Ô bo 31% cạnh, hình chiếm 62%. Cỡ 40, 44, 50, 66. Bỏ `tint` theo bộ phận |
| `LuoiChucNang` | `HomeShortcuts` | 4 cột, 8 ô 50 pt bo 17, chữ 12,5, tối đa hai dòng |
| `TheBoPhan` | `MTSectorCard`, `DeptTile` | Hai cột, cao 112: tên, số 25 đậm, chênh lệch; hình 72 cắt ở góc dưới phải |
| `DongSo` | `ListRow`, `RankRow` | Hình 40, tên và dòng phụ, số thẳng cột bên phải (chữ số đều nhau), chênh lệch dưới số |
| `ThanhChon` | `MTSegmentedControl`, `Segmented` | Nền trắng, nút đang chọn xanh đậm chữ trắng, trượt 0,38 giây |
| `DauMan` | `TabHeader`, `ChildHeader`, `StatusBarBackdrop` | Trang con: mũi tên trần, tên màn 22 đậm lệch trái, nút tròn trắng bên phải. Trang gốc: ảnh đại diện, lời chào, viên "Tìm", chuông. Cuộn thì đầu màn đứng yên, có vệt mờ 14 pt bên dưới |

- Nhãn nằm trên góc sáng của thẻ xanh (ví dụ "Thân thiết") dùng nền `#042813` 45%, không dùng trắng 18%: ở góc đó chữ trắng không đủ tương phản.
- Con mắt dùng khoá có sẵn `thp_hide_money`: số tiền thành `•••••`, số đơn và tỉ lệ vẫn hiện. Thêm: ảnh app ở màn chuyển ứng dụng cũng che theo.

**A4. Bộ nút** (`Nut.swift`), thay 361 chỗ `.buttonStyle(.plain)` và nút tự vẽ. Gộp `PrimaryButton`, `MTPressStyle`, `IconButton`, `HeaderSquare`, `FilterChip`, `QuickChip` về đây.

| Tên | Quy cách | Khi ấn |
|---|---|---|
| `NutChinh` | viên thuốc cao 50, `#186932`, chữ trắng 16 đậm, bóng xanh nhẹ | co 0,96, nền `#11502a` |
| `NutPhu` | cao 50 (nhỏ: 38), nền `#e4f5d5`, chữ `#125028` | co 0,96, nền `#cfeab8` |
| `NutXoa` | nền trắng, viền đỏ 28%, chữ đỏ | co 0,96 |
| `NutTron` | 44, nền trắng, bóng nhẹ. Hai nút cạnh nhau gộp thành một viên | co 0,96 |
| `NutNhanh` | hình 52 bo 18 nền `#e4f5d5`, chữ 12,5 dưới. Việc chính hoặc đang bật: nền xanh, hình trắng | hình co 0,94, chữ đứng yên |
| `Vien` | cao 40, nền `#f1f6f2`; đang chọn: xanh đậm, chữ trắng | co 0,96 |
| `PhimHoi` | cao 50 bo 18, nền `#e9f6dd`, hình 21 và chữ 14,5 | nền `#cfeab8` |
| `PhimSo` | cao 62, viên thuốc, nền `#f1f6f2`, số 27 | nền `#cfeab8` |
| `DongBam` | cao tối thiểu 56 | nền `#eef4f0`, không co |
| `TheBam` | thẻ số, thẻ bộ phận | co 0,97 |

- Ấn xuống 0,12 giây, nhả bật lò xo 0,35 giây. Rung nhẹ khi ấn nút chính, nút tròn, công tắc; rung "xong" khi lưu được; rung "lỗi" khi hỏng. Bật "Giảm chuyển động" thì chỉ đổi màu, không co.
- Đang chạy: nút giữ bề rộng, chữ đổi thành vòng quay rồi dấu tích 0,9 giây. Không bấm được hai lần.
- Tắt: mờ 42% kèm một dòng nói vì sao chưa bấm được, nếu người dùng không tự thấy lý do.

**A5. Bàn phím và ô nhập.** Ô nhập cao 52, bo 18, viền xanh 2 px khi đang gõ. Loại phím đúng nội dung: số điện thoại `.phonePad`, tiền và số lượng `.numberPad`, email `.emailAddress`, tìm kiếm có nút "Tìm". Phím số có thanh "Xong". Kéo danh sách thì bàn phím tự ẩn. Ô đang gõ không bị bàn phím che.

## D. Áp cho mọi màn

**Bốn khuôn.** Màn nào cũng thuộc một khuôn, không vẽ riêng.

| Khuôn | Cách xếp | Màn |
|---|---|---|
| Có số chính | Đầu màn, thẻ xanh, bộ lọc, nội dung | Tổng quan, Sale, CSKH, MKT, Vận đơn, Nhân sự, chi tiết nhân viên, hồ sơ khách, chi tiết đơn, Trong ca, KPI, Báo cáo cuối tháng, chi tiết hãng vận chuyển |
| Danh sách | Đầu màn, ô tìm, viên lọc, thẻ danh sách. Không có thẻ xanh | Tin nhắn, Danh bạ, Đơn, Khách, Cuộc gọi, Nhân viên, Data, Khách lâu chưa mua, Mua lại, Cảnh báo, Nhật ký, Tuyển dụng, Đơn nguồn |
| Cài đặt, biểu mẫu | Đầu màn, nhóm dòng có hình; nút chính ở cuối | Khác, Tài khoản, Bảo mật, Cấu hình, Cách tính, Cài đặt trên máy, Báo cáo tuỳ chỉnh, Tuỳ chọn nhóm, Giấy phép, Nội quy |
| Phiếu trượt | Bo 28, nền `#f5f9f5`, tay nắm, tên phiếu 20 đậm, một nút chính | mọi `.sheet` |

- **D1. Tổng quan** (`mau/tong-1`, `tong-2`, `tong-an-so`), từ trên xuống:
  1. Đầu màn: ảnh, lời chào, Tìm, chuông. Nút đồng bộ chuyển vào kéo xuống để tải lại và dòng "Cập nhật 10:12" cạnh bộ lọc.
  2. Thẻ xanh "Doanh thu công ty": lấy `/api/reports/pancake-ref`, trường `total.revenue` cộng các POS (cùng cách với bot Tổng quan). **Không lấy Sale cộng CSKH.** So kỳ trước lấy cùng API; chỉ ghi "so cùng giờ hôm qua" khi `prevCutoff` bật, không thì bỏ dòng so sánh. Bấm số mở trang Theo POS.
  3. Dải của thẻ: **"Sale" và "CSKH"**, mỗi ô một số riêng, bấm mở bộ phận đó (thay cho hai ô "đơn chốt", "Xem chi tiết" trong mẫu, để giữ việc anh Vũ dặn 22/12 là tách Sale khỏi CSKH). Số đơn chốt của từng bộ phận nằm ở thẻ bộ phận bên dưới.
  4. Đường nhỏ ở góc thẻ: đơn chốt theo giờ hôm nay (nét liền) và hôm qua (nét đứt) từ `/api/reports/shift`. Chỉ hiện ở kỳ Hôm nay; thiếu số thì bỏ, không vẽ giả.
  5. Kỳ: "Hôm nay", "7 ngày", "Tháng", "Khác". "Khác" mở phiếu có Hôm qua, Tháng trước, chọn ngày. Bỏ các mã "1N, HQ, 7N, 1T, TT". Dưới là viên POS, team, nhóm đơn như hiện có.
  6. Tám ô hay dùng: Khách hàng, Đơn hàng, Cuộc gọi, Nhân viên, Trong ca, Cuối tháng, Bot báo cáo, Xem tất cả. Chỉ hiện trang tài khoản được xem. Ô cuối cố định. "Tuỳ chỉnh": kéo đổi chỗ, bớt, thêm; lưu theo tài khoản trên máy.
  7. Bốn bộ phận dạng `TheBoPhan`, rồi Cần chú ý, rồi các khối đang có (tiến độ KPI, bảng 4 bộ phận, Số liệu, Theo POS) giữ nguyên nội dung.
- **D2. Bốn trang bộ phận.** Số chính trên thẻ xanh: Sale "Doanh thu Sale"; CSKH "Doanh thu CSKH"; MKT "DT New"; Vận đơn **"Đơn chuyển đi"** (không gọi là doanh thu, bán hàng hay chốt). Dải hai ô: Sale, CSKH là đơn chốt và phần trăm KPI tháng; MKT là Số new và Chi phí; Vận đơn là Doanh số chuyển đi và Tỉ lệ hoàn. Ngưỡng đỏ giữ như cũ.
- **D3. Hồ sơ khách** (`mau/khach-1`, `khach-2`). Thẻ xanh: tên, số điện thoại che theo quyền, nhãn, Tổng chi tiêu; dải: số lần mua, trung bình mỗi lần. Hàng nút nhanh, ba nút, tên nói đúng việc nó làm: **Gọi khách** (nút chính, theo `canDial`), **Ghi cuộc gọi** (mở hộp ghi cuộc gọi, điền sẵn khách), **Gửi vào chat** (icon chuyển tiếp; chọn phòng bằng `ForwardSheet`, gửi thẻ `.khach`). Không dùng chữ "Nhắn" hay "Ghi chú": dễ tưởng là nhắn cho khách hoặc có sổ ghi chú riêng. Chưa mở Zalo/SMS tới khách. "Tạo việc" ẩn tới khi có màn tạo việc. Bốn ô số. Đơn hàng, Cuộc gọi, Ghi chú bằng `ThanhChon`. Cuộn qua hàng nút thì thanh "Ghi cuộc gọi, Gọi khách" hiện ở đáy; không có quyền gọi thì "Gọi khách" mờ và ghi ai đang cầm khách như bản 22.
- **D4. Tin nhắn, phòng người với người** (`mau/tin-nhan`). Danh sách theo khuôn; trong phòng đổi nền `#edf4ea`, tin của mình nền xanh đậm chữ trắng, phần còn lại của bản 22 giữ nguyên.
- **D5. Khoá máy, đăng nhập** (`mau/nut-3`). Màn vào kiểu B giữ nguyên, chỉ đổi ô nhập, nút và bàn phím số. Chi tiết ở "Việc D5, D6, D7" cuối file.
- **D6. Rỗng, lỗi, đang tải**: một mẫu chung: hình hai màu 66, một câu, một nút. Khung xám lúc tải giống bố cục thật.
- **D7. Tiện ích màn chính, thẻ thông báo trên app**: đổi màu và hình theo A1, A2; bố cục giữ.

## C. Bot báo cáo

Dữ liệu từ web, app không viết cứng tên, hình, tên mục nữa (bỏ `enum ReportBot` cứng ở `Chat/BaoCaoCard.swift`). Mẫu JSON số ảo: `mau-api-bot.json`.

| Gọi | Để làm gì |
|---|---|
| `GET /api/giao-viec/bot` | Danh sách bot, người nhận, lịch, `danhMuc` (tên mục, hình, màu) |
| `PUT /api/giao-viec/bot` `{id, caiDat, lich?}` | Lưu một bot (chỉ chủ hệ thống) |
| `POST /api/giao-viec/bot/nguoi` `{bot, nguoi, nhan}` | Thêm, bỏ người nhận, có hiệu lực ngay |
| `GET /api/giao-viec/bot/xem?id=` | Thẻ của lượt gần nhất (`the`, giờ ở `luc`) hoặc tin chữ (`tin`). Đủ mục, app tự lọc theo `caiDat.phan` |
| `POST /api/giao-viec/bot/thu` `{id, caiDat}` | Gửi thử bản đang chỉnh, chỉ về chính người bấm |
| `GET /api/giao-viec/bot/so?id=` | `{the, luc}`: thẻ như `xem` nhưng tính tới lúc bấm (`luc`), chỉ 5 bot báo cáo. Lần đầu có thể mất vài chục giây: hiện khung xương, đặt thời gian chờ 90 giây. Trả 403 hoặc 404 thì ẩn hàng phím hỏi số; 400 thì hiện câu `error` |
| `POST /api/giao-viec/bot/so` `{id}` | Khi bấm **Chuyển tiếp** ở phiếu số: máy chủ đặt thẻ đó vào phòng bot của chính người bấm, trả `{roomId, msgId}`. Mở màn chuyển tiếp có sẵn với `msgId` này. Máy chủ chat bản cũ thì trả 400, hiện câu `error` |
| `POST /api/giao-viec/bot/im` `{den}` | Chỉ chủ hệ thống (`owner`). `den`: giờ ISO tối đa 31 ngày tới, `"vo-han"` = tới khi bật lại, `null` = bật lại ngay. `GET /bot` trả thêm `imDen` cùng ba kiểu giá trị đó; không có trường này thì ẩn nút Tạm im. "Tới sáng mai" = 7h ngày mai giờ VN |

- Phòng chat trả thêm `botIcon`, `botMau`; `name` là tên bot đã đặt. Máy chủ chat cũ không trả thì dùng hình mặc định theo `bot`.
- App vẽ bot bằng hai màu xanh; riêng `mau` = `do` là ô báo động. `mau` là màu trên web: app không cho chọn, khi lưu gửi lại nguyên giá trị cũ.

- **C1. Danh sách bot** (`mau/bot-ds.webp`). Lối vào: ô Bot báo cáo ở Tổng quan, mục Khác, Tuỳ chọn của phòng bot. Thẻ xanh: "Lượt gửi kế tiếp", giờ lớn, hình các bot sẽ gửi lượt đó, "7 trên 8 bot đang chạy"; dải việc: Xem thử, Tạm im tất cả (1 giờ, tới sáng mai, tới khi bật lại). Đang im thì thẻ ghi "Đang im tới 7h mai" và nút đổi thành Bật lại. Dưới: mỗi dòng một bot gồm hình, tên, các mục đang bật, giờ gửi, công tắc; chưa ai nhận thì ghi rõ. Nút "Thêm bot" trong mẫu **chưa làm** ở bản này.
- **C2. Cài đặt một bot** (`mau/bot-1`, `bot-2`, `bot-doi-hinh`, `bot-xem-thu`). Thẻ xanh: hình lớn có bút, tên, trạng thái; dải việc: Xem thử, Gửi cho tôi. Dưới: Báo cáo những gì (công tắc từng mục, giữ và kéo để đổi thứ tự); Gửi lúc nào (viên giờ, viên thứ); Gửi cho ai (hàng người, Thêm người, ai chưa nhận được thì ghi vì sao); Gửi kiểu gì (Thẻ bấm được, Ảnh); một câu tóm tắt; Đã gửi gần đây.
- Có thay đổi thì thanh "Lưu" và "Bỏ" trượt lên từ dưới. Rời màn khi chưa lưu thì hỏi. Lưu hỏng thì giữ nguyên phần đang chỉnh, hiện nguyên câu lỗi của máy chủ.
- Ràng buộc giống web: giữ ít nhất một mục, một giờ, một ngày. Chọn đủ mọi giờ thì gửi `gio: null`.
- **C3. Phòng của bot** (`mau/phong.webp`). Đầu phòng: hình, tên, "Gửi 12h hôm nay", nút tìm và bánh răng mở C2. Không có ô gõ tin. Thay vào đó là 4 phím: "Số bây giờ" và ba mục đầu tiên đang bật của bot đó (ví dụ Theo POS). Bấm thì mở phiếu trượt có thẻ số tới lúc bấm, ghi rõ giờ, có nút Chuyển tiếp. Hỏi số không tạo tin trong phòng; chỉ khi bấm Chuyển tiếp thì thẻ đó mới vào phòng (xem `POST /bot/so`).
- **C4. Tuỳ chọn của phòng bot** (`mau/tuy-chon-1`, `tuy-chon-2`). Thẻ xanh: hình, tên, lượt kế tiếp; dải việc: Cài đặt bot, Đã gửi. Hàng nút nhanh: Tìm tin, Ghim, Hình nền, Tắt báo. Dưới: tóm tắt nội dung, giờ, người nhận; Ảnh, tệp, liên kết; Tin đã ghim; Ẩn khỏi danh sách; Xoá lịch sử trên máy này.
- Không phải chủ hệ thống: xem được C1, C2 ở dạng chỉ đọc nếu máy chủ cho; bị 403 thì ẩn lối vào.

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

## Kiểm mục A (09572c70)

Nền, icon, nút, đầu màn đạt. Không mất chỗ gọi nào. Sửa 7 chỗ:

1. **Mũi tên giảm đang vẽ thành biểu đồ đi lên.** `arrow.down.right` nối vào `graph_up`, nên số giảm ở `Kit.swift`, `DashboardView.swift`, `TheXanh.swift` hiện hình tăng. Đã thêm `arrow-right-down` và `arrow-up` vào `icon-solar.json`, `bang-icon.json`: chạy lại `dung-icon.py` (588 hình) và sửa hai dòng trong `Solar.swift` (`arrow.down.right` → `arrow_right_down`, `arrow.up` → `arrow_up`).
2. **Trang con dùng thanh điều hướng của máy** (`Kit.swift`, `.toolbarBackground(.hidden…)`): cuộn xuống thì nội dung chạy đè dưới tên màn vì nền thanh bị tắt hẳn. Đổi thành `.automatic` để lúc ở đầu trang trong suốt, lúc cuộn có nền mờ như `MegatechApp` đã đặt. Chụp một trang con đang cuộn giữa chừng.
3. `NhanNut`: vòng quay luôn màu trắng, nên không thấy trên nút phụ nền nhạt. Lấy màu theo kiểu nút.
4. `TheXanhSoSanh`, `TheBoPhan`, `DongSo`: chênh lệch 0 thì không vẽ mũi tên, không đọc "tăng", chữ màu thường.
5. `NutNhanh` việc chính (nền xanh): khi ấn đổi nền sang `chinhAn`. Bật "Giảm chuyển động" thì đang không có dấu hiệu gì khi ấn.
6. Chữ trong `Nut.swift`, `TheXanh.swift`, `TabHeader`, `ChildHeader` là cỡ cứng, không lớn theo cỡ chữ của máy (trước đây có, nhờ `mtFont`). Dùng một modifier chung có `@ScaledMetric`, chặn trên 1,3 lần.
7. App chưa có chỗ ghi nguồn bộ icon (CC BY 4.0 bắt buộc). Thêm dòng "Giấy phép" cuối màn Khác, mở trang chữ có câu ở A2.

Thêm 4 chỗ thấy trên ảnh A (sửa luôn khi làm D):

8. **Hình ruộng trên thẻ xanh gần như mất ở thẻ thấp** (thẻ tài khoản ở màn Khác chỉ còn một mẩu ở mép dưới). `TheXanhNen` đang lệch cố định -70. Đặt theo chiều cao thẻ: `y = chiều cao × 0,47 - 178`, để lá luôn bắt đầu ở khoảng nửa thẻ như mẫu.
9. **Thẻ tài khoản ở màn Khác**: ảnh chữ cái thành cục đen, dòng "Chủ hệ thống" xám mờ, viên "Demo" xanh dương. Trên thẻ xanh: ảnh chữ cái nền trắng 18% chữ trắng, dòng phụ trắng 86%, viên dùng nền `nhanThe` chữ trắng.
10. **Dòng trong thẻ đang có bo góc và bóng riêng** (màn Khác, "Cảnh báo khẩn hôm nay" ở Tổng quan), nhìn như thẻ chồng thẻ. Trong thẻ trắng, dòng phải phẳng: hàng lẻ tô xanh mờ kín hết chiều ngang, kẻ xanh mảnh, chỉ thẻ ngoài có bo và bóng. `OHinh` không có bóng.
11. Hai thẻ xanh cạnh nhau (Doanh thu Sale, Doanh thu CSKH) ở Tổng quan phải hết khi xong D1: mỗi màn tối đa một thẻ xanh.

Lưu ý cho mục D: chữ đỏ, xanh lá nằm trên thẻ xanh không đủ tương phản. Trên thẻ xanh mọi chữ là trắng; tốt hay xấu thể hiện bằng mũi tên và chữ. Cần tô đỏ (dưới ngưỡng) thì đặt trong viên nền `oBao` chữ `baoA`.

## Kiểm mục D1 (a81e1e6e, 5c7ad70e)

11 chỗ của mục A đã sửa đủ. Tổng quan đúng mẫu. Số lấy đúng nguồn. Sửa 9 chỗ, ba chỗ đầu là sai số trên màn:

1. **Đổi kỳ thì số cũ vẫn đứng dưới tên kỳ mới.** `TheDoanhThuCongTy.ref` không gắn với `key`: bấm "Tháng" thì số Hôm nay còn nằm đó tới khi tải xong, và nằm luôn nếu tải lỗi. Lưu kèm khoá; khoá khác thì hiện khung xương. Tải lỗi mà cùng khoá thì giữ số cũ, khác khoá thì hiện "—" và bấm để thử lại.
2. **Kéo xuống để tải lại không tải lại thẻ xanh** (`.refreshable` chỉ gọi `load` của màn). Dòng "Cập nhật" lại nói kéo xuống để tải lại. Cho thẻ và đường nhỏ cùng tải theo lượt kéo. Mở lại tab mà số chưa quá 60 giây thì không tải, như `Freshness` của màn.
3. **Mất số đơn chốt của Sale và CSKH.** Bản 22 có "8 đơn chốt hôm nay" ở hai ô đầu. Thêm dòng dưới số lớn của `TheBoPhan`: Sale, CSKH "8 đơn chốt"; MKT "12 số new"; Vận đơn "26 tr chuyển đi" (doanh số chuyển đi). Không có số thì bỏ dòng, không ghi 0.
4. Đường nhỏ: chấm cuối bị cắt nửa ở mép trên (`TheXanhDuong` chừa 2 pt mà chấm bán kính 5). Chừa 7 pt mọi phía.
5. Giờ hiện tại để cắt đường hôm nay đang lấy theo múi giờ của máy. Dùng giờ Việt Nam như chỗ khác.
6. Đường hôm qua chỉ cần tải một lần mỗi ngày cho mỗi POS: giữ trong bộ nhớ, không gọi lại mỗi lần mở tab.
7. Bỏ dòng "Chạm vào bộ phận để xem chi tiết, số Pancake đồng bộ…" dưới "4 bộ phận" vì giờ đồng bộ đã có ở dòng "Cập nhật". Nút "i" giữ. Viên lọc bỏ chữ "Hôm nay" ở đầu vì thanh kỳ nằm ngay trên.
8. Dữ liệu ảo cần có `prevCutoff` và số hôm qua để chụp được viên "+24 tr, so cùng giờ hôm qua". Cho Doanh thu công ty của số ảo khác tổng Sale cộng CSKH, để ảnh không gây hiểu nhầm là cộng hai bộ phận.
9. Bỏ `sensoryFeedback` trả `false` trong `TatCaChucNang` (không làm gì).

Đầu màn trang con đang có hai kiểu: 9 màn dùng `ChildHeader` (tên lệch trái), 33 màn dùng thanh của máy (tên ở giữa). Màn nào có trong `mau/` hoặc có thẻ xanh thì dùng `ChildHeader`. Màn cài đặt nhỏ giữ thanh của máy.

## Chốt: số MKT trên app là DT New

`mkt.net` là "Doanh thu MKT" (khách mới + khách cũ + khác). `mkt.newNet` mới là "DT New". Web tính KPI Marketing bằng DT New (`lib/kpi/kpi-day-report.ts`), bot Marketing và bot Tổng quan cũng báo DT New. Hai số cùng nằm sẵn trong một API, không phải cách tính mới.

- Thẻ "MKT, DT New" ở Tổng quan và thẻ xanh trang MKT: dùng `newNet`. Lấy từ `mktAnalytics`; tài khoản không xem được trang Chi phí thì lấy `sections.mkt.newNet`.
- Trang MKT, dòng dưới số lớn của thẻ xanh ghi "Doanh thu MKT … (cả khách cũ)" bằng `net`, để không mất số bản 22. Khối "Cơ cấu doanh thu" giữ nguyên.
- Vòng KPI của MKT trong `DeptProgressCard` đang lấy `net` chia mục tiêu, nên cao hơn web. Đổi sang `newNet`.
- Máy chủ không trả `newNet` thì hiện `net` và nhãn đổi thành "Doanh thu MKT", bỏ phần trăm KPI. Không bao giờ để nhãn "DT New" trên số `net`.
- So kỳ trước cũng phải cùng loại số (`previous.newNet`).
- Thêm test: nhãn và số đi đôi trong ba trường hợp (có `newNet`, chỉ có `sections.mkt.newNet`, không có).

## Kiểm mục D2 (87063d1e)

Đã đọc mã và xem ảnh Sale, CSKH, Vận đơn, bốn ô Tổng quan. Khuôn đúng mẫu, số đúng nguồn.

Bốn chỗ làm khác plan, chốt:

- (a) Dải Sale/CSKH giữ ba ô của bản 22: **đồng ý**.
- (b) Tab CSKH thêm thẻ Doanh thu CSKH, "Ghi cuộc gọi" là nút chính: **đồng ý**.
- (c) Tab Vận đơn lấy Đơn chuyển đi làm số chính: **đồng ý**, sửa điểm 1 dưới đây.
- (d) Bảng bốn bộ phận kiểu "2A có màu": **giữ nguyên**, vì đã được chọn trước đó.

Tám chỗ sửa:

1. **Hoàn / Huỷ tô đỏ cả hai.** Ảnh hiện "8 / 0" đỏ hết trong khi huỷ là 0%. Bản 22 tô riêng: hoàn từ 7% chỉ đỏ số hoàn, huỷ từ 5% chỉ đỏ số huỷ. Làm lại như vậy: viên đỏ chỉ ôm số vượt ngưỡng, dấu "/" và số kia trắng.
2. **Thẻ xanh tab CSKH kẹt khung xương khi lỗi.** `load()` chỉ đặt `secKhoa` khi `sections` tải được. Nếu riêng `sections` lỗi mà phần khác tải được thì `error = nil` và thẻ đứng khung xương mãi. Làm theo luật chung của thẻ xanh: lỗi cùng khoá thì giữ số cũ, khác khoá thì "—" và "Bấm để thử lại".
3. **Thẻ xanh tab CSKH chờ cả 11 lượt gọi.** `load()` đợi tất cả mới gán. Gán `periodSections` ngay khi nó về để số chính hiện trước.
4. **Số kỳ cũ dưới tên kỳ mới ở tab CSKH.** "Cuộc gọi · <kỳ>", "Doanh thu CSKH · <kỳ>", "Xếp hạng CSKH · <kỳ>" đổi tên kỳ ngay lúc bấm nhưng số vẫn của kỳ trước tới khi tải xong. Cùng lỗi với D1: gắn khoá cho `callsToday`, `periodSections`, `periodOverview`.
5. **Tab CSKH thiếu thanh kỳ.** Ba trang kia có `ThanhKy`, tab CSKH chỉ có viên lọc. Thêm `ThanhKy` dưới nút "Ghi cuộc gọi", viên lọc dùng `hidePeriod: true`. `PipelineView` đang để viên lọc trên thanh kỳ: đổi lại cho cùng thứ tự.
6. **Đầu trang bốn bộ phận chưa giống nhau.** Sale chữ nhỏ không dòng phụ; CSKH, Vận đơn chữ to, có dòng phụ viết hoa, Vận đơn bị xuống hai dòng. Bỏ hai dòng phụ, một cỡ tên trang. Mắt ẩn số chỉ có một chỗ là trên thẻ xanh (Sale đang có hai, Vận đơn để ở đầu trang). Bên phải đầu trang: Tìm, Chuông; Vận đơn giữ thêm nút đồng bộ.
7. **Tên mục viết hoa toàn bộ.** "HẸN GỌI LẠI HÔM NAY", "THEO DỰ ÁN · TỪ 01/12", "KHÁCH ĐANG CẦM", "THEO HÃNG", "DANH SÁCH CUỘC GỌI", "QUẢN LÝ CHUYÊN SÂU CSKH"… còn bên Sale là "KPI doanh số theo người". Đổi hết sang viết thường kiểu `TenMuc`, chữ màu mực; chỉ icon mang màu cảnh báo. Bỏ mã nội bộ lọt ra màn hình: "TÊN ĐỐI TÁC GỐC TRÊN PANCAKE (S3B.3)". Trong Vận đơn, "Đơn xuất đi" đổi thành "Đơn chuyển đi" cho cùng một tên với thẻ xanh.
8. **Trang MKT.** Tên bảng giải thích đang là "Doanh thu MKT" trong khi thẻ ghi "DT New": dùng `k.nhan`. Đường nhỏ lấy `newNet ?? 0`, thiếu số thì rơi về 0: có ngày thiếu `newNet` thì bỏ đường.

Ảnh cần thêm: trang MKT; Tổng quan kỳ Tháng; tab CSKH cuộn xuống phần doanh thu và xếp hạng; Vận đơn khi hoàn dưới 7%; Sale với cỡ chữ máy lớn nhất.

## Kiểm mục D3 và sửa D2 (5c09c831, 47082ec8, eeee652f)

Tám chỗ của D2 đã đủ. Chặn cỡ chữ ở 1,3 lần: đồng ý. Hồ sơ khách đúng mẫu. Không cần đổi số ảo để chụp Vận đơn dưới ngưỡng: thay bằng test cho hàm ngưỡng (hoàn 6,9 và 7,0; huỷ 4,9 và 5,0).

Chín chỗ sửa:

1. **KPI từng marketer đang lấy `net`.** `MarketingView`, `achieved: p.m.net`: tổng các dòng bằng Doanh thu MKT (cả khách cũ), trong khi thẻ xanh ngay trên là DT New. Đổi sang `p.m.newNet`, xếp theo số đó; máy chủ thiếu `newNet` thì ghi tên "Doanh thu MKT" và không tính phần trăm. Bấm vào người thì danh sách đơn cũng chỉ gồm đơn New (người bán thuộc Sale), để cộng lại ra đúng số.
2. **Ngày lệch một ngày với đơn từ 0h đến 7h sáng.** Máy chủ trả giờ UTC (`last_success_at` = `created_at` của đơn). `ngayTu` cắt 10 ký tự đầu nên đơn 1h sáng hôm nay thành "1 ngày". Đổi ra giờ Việt Nam trước rồi mới lấy ngày. "Khách từ" dùng `Fmt.day` cũng vậy. Thêm test: `…T18:30:00Z` là ngày hôm sau ở Việt Nam.
3. **Câu nội bộ lọt ra màn hình** ở mục Cuộc gọi: "Sẵn sàng hiện nhật ký khi bảng call_logs Phần A lên web." Đổi thành "Chưa có cuộc gọi nào. Bấm Ghi cuộc gọi để thêm."
4. **Ghi cuộc gọi xong phải mở mục Cuộc gọi**, không phải Ghi chú, vì người ghi muốn thấy cuộc vừa ghi.
5. **Góc vuông lòi ra ngoài thẻ.** Tab CSKH, khối "Khách đang cầm": nền sọc của dòng cuối không bị cắt theo góc bo. Cắt trong `cardSurface` để mọi bảng sọc đều đúng, không sửa từng chỗ.
6. **Lặp số Doanh thu CSKH.** Thẻ xanh và khối dưới cùng ghi 24,38 tr. Đổi khối dưới thành "KPI tháng CSKH": thanh tiến độ, số đạt trên KPI, dòng "Chốt đơn cũ"; bỏ số lớn.
7. **Bảng "Theo hãng"**: cột "Đơn chuyển đi" bị xuống hai dòng và lệch cột. Ghi "Chuyển đi", canh phải.
8. **Dòng thời gian đơn hàng** ghi ngày hai lần ("23/12/2026" rồi "08:10 23/12"). Dòng dưới chỉ để giờ.
9. **Thông tin khách**: hai dòng Marketing, Nguồn thiếu icon nên lệch lề; nhãn POS lệch dòng với "Khách từ". Thanh đáy hồ sơ khách có mép xám cứng: thay bằng nền trang mờ dần lên trên.

## Kiểm mục D4 (4652e75a, dbc63a67)

Chín chỗ của D3 đã đủ, số marketer cộng lại khớp DT New. D4 đúng hướng nhưng danh sách và phòng còn lệch mẫu đã được chọn (`mau/tin-nhan`, `mau/phong`). Câu "phần còn lại của bản 22 giữ nguyên" ở D4 chỉ nói về chức năng, không nói về màu đầu phòng.

1. **Đầu phòng còn nền xanh cũ.** Từ danh sách sáng bước vào phòng thì đổi sang mảng xanh ngả lam. Mọi phòng dùng đầu trang sáng như `mau/phong`: nền trang nhạt dần, nút quay lại và tên chữ mực, dòng phụ xám, các nút (gọi, tìm, tuỳ chọn) nằm chung một viên trắng, thanh trạng thái chữ đen. Bỏ `headerGradient`.
2. **Thanh lọc theo mẫu: Tất cả, Chưa đọc, Người, Bot.** Giờ có tám bot nên tách Người với Bot có ích hơn "Ưu tiên, Khác". Không bỏ mục Khác: khi có hội thoại đã chuyển sang Khác thì hiện một dòng "Mục Khác" ở cuối danh sách, bấm vào xem; nút ⇅ giữ phần lọc theo thẻ phân loại. "Chưa đọc" lên thanh nên bỏ khỏi menu.
3. **Nút soạn tin theo mẫu:** viên "Soạn tin" nổi góc dưới phải, mở đúng menu của nút "+" hiện nay; đầu trang còn Tìm và Danh bạ trong một viên trắng. Viên nổi không che dòng cuối (chừa lề đáy).
4. **Dòng xem trước của bot nói số, không nói tên báo cáo.** "[Thông báo] Báo cáo Sale 17h thứ Sá…" đổi thành số chính của thẻ, ví dụ "Doanh thu 128 tr, tăng 18 tr so hôm qua". Bỏ chữ "[Thông báo]" ở mọi thẻ. Đang ẩn số thì ghi "Báo cáo Sale 17h".
5. **Chữ trích trả lời trong tin xanh quá mờ**: đo 3,2, cần 4,5. Dùng trắng 86%, vạch bên trái trắng.
6. **Xem thử hình nền phòng** (`ChatExtras`, quanh dòng 905): bong bóng của mình đã xanh đậm nhưng chữ vẫn màu mực, không đọc được. Đổi chữ trắng.
7. **Thẻ "BÁO CÁO NHANH POS"** còn nền xanh ngả lam và hình tia sét. Dùng `.theXanh()`, tên viết thường "Báo cáo nhanh POS", icon biểu đồ cột. Toàn app không dùng hình tia sét; tìm hết `bolt` và thay.
8. **Màu lẻ trong phòng**: icon ảnh màu cam đổi sang hai màu xanh của bảng; viên ngày giờ xám lam đổi sang nền nhạt chữ xám đậm như mẫu.

Ảnh cần: phòng người với người sau khi sửa, danh sách ở mục Bot, xem thử hình nền, phòng ở chế độ tối.

## Kiểm lại D4 (f684f4b2) và việc D5, D6, D7

Tám chỗ của D4 đã đủ, danh sách và phòng giống mẫu. **D4 đạt.** Còn ba chỗ nhỏ, làm chung lượt D5:

1. **Tên người trong nhóm ở chế độ tối khó đọc**: tính theo mã màu được 2,8 đến 4,3 với bảy trong tám màu, cần 4,5; chế độ sáng cũng có bốn màu dưới 4,5 (`ZaloTheme.memberHexes`). Dùng cặp sáng, tối theo đúng thứ tự cũ để không ai bị đổi màu:
   `0D9488`→`0F766E`/`5EEAD4`, `2563EB`→`1D4ED8`/`93C5FD`, `D97706`→`B45309`/`FCD34D`, `DB2777`→`BE185D`/`F9A8D4`, `7C3AED`→`6D28D9`/`C4B5FD`, `059669`→`047857`/`6EE7B7`, `DC2626`→`B91C1C`/`FCA5A5`, `0284C7`→`0369A1`/`7DD3FC`.
   Chữ trong ảnh đại diện ở chế độ tối (`avatarColors`) dùng cùng tám màu tối này.
2. **Nhãn "BẢN XEM TRƯỚC PHÒNG CHAT"** (`ChatExtras` dòng 889): chữ trắng trên xám đo 2,1. Dùng `statusPillFill` và `statusPillInk`, viết thường "Xem trước phòng chat".
3. **Thẻ khách trong chat** (`ChatCards` dòng 28 đến 34): xanh `059669` viết cứng, chữ hoa cỡ 10,5. Hình dùng `hinhA`, `hinhB`; chữ `Palette.chuPhu`, viết thường "Thẻ khách hàng", cỡ 12,5. Bong bóng người khác ở chế độ tối đang ngả lam (`1A2226`, viền `2A363B`): đổi sang `mtSurfaceCard` và `mtCardBorder` cho cùng tông với cả app.

**D5. Khoá máy, đăng nhập**

- **Tia chớp: bỏ hẳn.** Anh Vũ 22/12 đã nói "sét sét cứ sợ" và chọn kiểu B. `LoginBackdrop` (nền đêm, sao, vạch dọc, tia chớp) không còn chỗ nào gọi vì màn vào đang dùng `EntryBackdrop`: xoá cả struct, `boltMain`, `boltBranch`, `bolt(...)`, tham số `themed` (không chỗ nào truyền `true`), và các dòng chú thích còn tả nền đêm, tia chớp ở `LoginShell`, `Security`, `LogoMotion`. Giữ nguyên ba quầng sáng trôi chậm và logo cử động.
- **Bàn phím số có dùng**: `mau/nut-3` có "Bàn phím khoá app" và `PhimSoStyle` đã viết ở A3 nhưng chưa ai gọi. App có mã PIN 6 số: `PinVerifySheet` và `PinSetupSheet` đang gõ vào ô chữ của hệ thống. Đổi cả hai sang `BanPhimSo`:
  - Tên phiếu, một câu nói đang nhập gì, sáu chấm tròn, bàn phím 3 cột (1 đến 9, trống, 0, xoá).
  - Đủ 6 số thì tự kiểm, không cần nút. Sai: chấm rung, rung máy kiểu báo lỗi, xoá chấm, câu đỏ "Mã PIN chưa đúng". Đúng: chấm đầy màu xanh rồi mới đóng.
  - Đặt mã: từng bước "Mã hiện tại" (nếu đã có), "Mã mới", "Nhập lại mã mới"; nhập lại không khớp thì về bước "Mã mới" và nói rõ.
  - Giữ phím xoá thì xoá hết. VoiceOver đọc "đã nhập 3 trên 6 số", không đọc số. Không chụp mã vào log hay ảnh.
  - Cách lưu và kiểm mã (`AppPinStore`) giữ nguyên. Không thêm mở khoá app bằng PIN trong bản này.
  - Mã 6 số của ứng dụng xác thực và mã gửi email vẫn dùng bàn phím hệ thống để máy tự điền.
- **Nút trên màn vào**: `limeButton` thành `NutChinhStyle`, `outline` thành `NutPhuStyle`, "Đăng xuất" là nút chữ đỏ cao 44. Ô nhập: bo 18, cao 54, viền mảnh, đang gõ thì viền xanh 2; ô sai viền đỏ kèm một câu dưới ô. Nút con mắt giữ như cũ.
- Màn khoá: ô Face ID 92 thành hình hai màu trên nền `oHinh`, bấm được để thử lại. Bỏ dải màu chạy quanh ô (`thinkingGlow`), thay bằng vòng tải nhỏ.
- `PrivacyCover` (màn đa nhiệm) và `BrandSplash` cùng nền `EntryBackdrop`; bỏ `Brand.gradient` nếu không còn ai dùng.
- Nút "Xem thử giao diện V3" (chỉ bản Debug) dùng `NutPhuStyle`, bỏ màu lam.

**D6. Rỗng, lỗi, đang tải**

- Một chỗ sửa: `MTStateContainerView`, nên 86 chỗ gọi `StateView` đổi theo. Hình hai màu 66 trên ô bo 22 (rỗng `oHinh`; lỗi, mất mạng nền cam nhạt), một câu 16 đậm, một dòng phụ nói làm gì tiếp, một nút `NutPhuStyle` "Thử lại". `compact`: hình 40, chữ và nút cùng hàng.
- 13 chỗ `ContentUnavailableView` chuyển sang `StateView`. Mỗi chỗ một hình đúng nghĩa (đơn, ảnh, tài liệu, liên kết, ghim, lịch), không dùng chung cái khay.
- Rỗng do bộ lọc thì nút là "Bỏ lọc", không phải "Thử lại".
- Khung xám lúc tải: mỗi khuôn một khung (thẻ xanh có dải; danh sách có hình vuông, hai dòng; bảng). Bỏ `ThinkingLoader`, `thinkingGlow` nhiều màu ở mọi màn. Số cũ còn thì giữ số cũ và chỉ hiện vòng nhỏ cạnh "Cập nhật".
- Câu chữ nói với người dùng, không nhắc tên bảng, tên API, mã lỗi.

**D7. Thẻ sống (Dynamic Island, màn khoá) và thẻ thông báo**

- Không có tiện ích màn chính: phần đó đã bỏ 12/12, nên chỉ sửa `MegatechLiveActivity`. Nếu `ProbeWidgetView` và các tệp `Probe*` không còn ai dùng thì ghi ra, chưa xoá.
- `IslandColor`: `mint`, `green` thành `#8fd046`; bỏ `cskh` lam và `mkt` vàng (bộ phận phân biệt bằng hình, không bằng màu); `red` giữ cho báo động. Nền màn khoá: dải `#0d4d27` → `#186932` như thẻ xanh, chữ trắng.
- Hình dùng bộ Solar trong gói tiện ích (chép đúng các hình cần, không chép cả bộ). Chữ gửi sẵn, "Ẩn số tiền" giữ như cũ.
- `ZbsNotificationCard`: màu lấy từ `Palette`, nút `NutChinhStyle` và `NutPhuStyle`, bỏ kẻ sọc xen kẽ trong bảng, hình bộ phận hai màu. Nội dung và nút giữ nguyên.

Ảnh cần: đăng nhập (trống, đang gõ, sai), màn khoá, phiếu PIN (đang nhập, sai), sáng và tối; ba trạng thái rỗng, lỗi, mất mạng; khung xám của Tổng quan và Tin nhắn; Dynamic Island gọn và mở, thẻ trên màn khoá; phòng nhóm chế độ tối sau khi đổi màu tên.

## Kiểm mục D5 (c09b8972)

Tia chớp đã sạch, phiếu PIN đúng mẫu, ô nhập và nút màn vào thống nhất. Sửa chung với lượt D6, D7:

1. **Viền đỏ báo sai chỗ.** `field(...)` tô đỏ cả hai ô mỗi khi có `error`, kể cả "Không thể kết nối máy chủ" và "Phiên đã hết hạn, nhập mật khẩu một lần" (vừa mở app, chưa gõ gì đã thấy hai ô đỏ). Chỉ tô đỏ khi máy chủ trả sai email hoặc mật khẩu, và tắt ngay khi người dùng gõ lại. Lỗi mạng: câu chữ thường cùng hình mất mạng, màu cảnh báo, không tô ô. Phiên hết hạn, máy không có Face ID: câu xám kèm hình thông tin, không đỏ. Áp cả `Unlock` và `SignupForm`.
2. **Nút đang tắt không đọc được.** Trắng trên xanh mờ 42% đo khoảng 1,6. Sửa ở `NutChinhStyle` và `NutPhuStyle`: tắt thì nền `vien`, chữ `muted`, không bóng, không giảm độ đậm cả nút.
3. **Bàn phím PIN nằm trên cao**, nửa dưới phiếu trống, ngón cái khó với. Phiếu cao vừa nội dung (`.height` theo nội dung, cỡ chữ lớn thì `.large`) để phím nằm gần đáy. Phím đang có bóng mờ riêng: đặt bóng vào hình nền của thẻ (hoặc `compositingGroup()`), phím phẳng như mẫu.
4. **Thẻ đơn hàng trong chat** phải cùng kiểu với thẻ khách: "Thẻ đơn hàng" chữ thường, `hinhA`, `hinhB`, `chuPhu`; nút "Mở chi tiết đơn" và nút ở thẻ khách (dòng 133) dùng `NutChinhStyle` (chữ trắng trên `7dbe34` đo khoảng 2,2). Thẻ bị hạn chế quyền không phải báo động: ổ khoá xám, nhãn xám một dòng "Hạn chế xem", không đỏ, vàng, lam. Tên thẻ không xuống dòng.
5. "Tin nhắn chưa đọc" ở chế độ tối dùng `statusPillFill`, `statusPillInk`.
6. **Quét màu viết cứng trong `Chat/`** (hơn 40 chỗ): menu bấm giữ tin nhắn và ngăn công cụ (Khách, Đơn hàng, Ảnh, Tài liệu, Nhắc hẹn, Bình chọn, Danh thiếp) đang mỗi nút một màu. Đổi hết sang hình hai màu trên ô `oHinh`; chỉ "Xoá", "Thu hồi", "Báo cáo" dùng `baoA`. Nhãn loại tệp (XLS, PDF, DOC) giữ màu riêng vì đó là màu nhận ra loại tệp.
7. Tên mục viết hoa cả chữ còn ở `StaffCallHistoryView`, `Home`, `HomeFeed`, `Tabs`, `StaffDetail`, `PipelineView`, `ChatRoom` (Nhắc hẹn nhóm, Bình chọn nhóm): đổi sang chữ thường như các màn đã đạt.

## Kiểm mục D6, D7 (7742fc94, 5402206e)

Bảy chỗ của D5 đã đủ. Màn vào, phiếu PIN, thẻ đơn, thẻ khách, menu bấm giữ, ngăn công cụ, rỗng, lỗi, thẻ thông báo cùng một kiểu. **D đạt.** Mười chỗ nhỏ, làm chung lượt C:

1. **403 không phải sai mật khẩu.** Máy chủ trả 403 khi tài khoản bị khoá hoặc chưa có. `LoaiBaoVao.tu`: chỉ 400, 401, 422 là `sai`; 403, 429 là `thongTin`.
2. **Màu nhấn ở chế độ tối còn xanh ngọc** `34D399`: nút "Hủy", các nút thanh trên của hệ thống (`MTRootTabView` đang `tint(mtSuccessInk)`). Dùng `Palette.accent` (`8FD048`). `mtSuccessInk` chỉ dành cho nghĩa "tăng, đạt". Công tắc ở màn vào bản tối cũng dùng `accent`, không dùng vàng chanh; nền thẻ màn vào bản tối `13302A` ngả lam, đổi sang `mtSurfaceCard`.
3. **Hình lỗi bị nâu đục** vì lớp phụ là nâu mờ 45%. Thêm cặp cam: chính `B45309`/`FCD34D`, phụ `F6B04D`/`8A5A1E`, dùng cho lỗi và mất mạng.
4. **Khung tải Tin nhắn hẹp hơn danh sách thật** 14 mỗi bên nên lúc có dữ liệu thì nhảy. Cùng lề, cùng nền thẻ đặc.
5. **Khung tải 4 bộ phận** hiện mảng xanh vuông ở góc (đường nhỏ bị che thành khối). Lúc tải ẩn đường nhỏ.
6. Dòng cập nhật lúc tải lần đầu ghi "… · kéo xuống để tải lại": ghi "Đang tải số", ẩn vế sau.
7. **Thẻ thông báo nhắc tên hai lần** ("MEGATECH Bot Cảnh báo" rồi "M MEGATECH"). Bỏ hàng chữ M, nút ••• lên hàng đầu thay mũi tên; hàng đầu ghi tên bot.
8. **Thẻ sống**: số phải nói là số gì. Nhãn "Sale", "CSKH", "MKT" đổi thành "Chốt Sale", "Chốt CSKH", "ROAS"; dòng đầu ghi "Doanh thu công ty · Hôm nay". Đơn vị "tr", bỏ "₫" (cả bản số ảo và lúc ẩn tiền). ROAS lấy đúng số máy chủ trả, không tự chia lại (`HomeFeed` dòng 171 và 550).
9. Icon `archivebox` ở mục Khác không có trong bảng Solar nên rơi về hình hệ thống. Dùng tên đã có hình (hộp, `tray`).
10. Ảnh `D7-dao-gon` không thấy đảo. Chụp lại đảo thu gọn và thẻ màn khoá trên iPhone thật ở lượt ảnh cuối, chỉ số ảo.

Hai chỗ tổ ghi cho mục E (tiêu đề in hoa ở trang Khác, ô màu lam ở thẻ Bảo mật) làm ở E như đã ghi.

## G. Thẻ báo cáo kiểu B: khối có tab (làm trước, xong là lên TestFlight)

Anh Vũ 23/12, sau khi xem thẻ trên bản 22:

- 13h56: "giữ như ban đầu, nhưng fix lại giao diện cho dễ nhìn đi, chứ màu sắc phân tầng chán quá, k thấy được cái nào nên chú ý, cái nào tốt, xấu cái nào cần cải thiện".
- 14h10, về mẫu đầu: "chưa cảm giác nổi khối hoặc chia khối, chưa thấy sự tách bạch, dài dòng quá".
- 14h25: anh chọn **Kiểu B, khối có tab**.

Thẻ **giữ đủ thông tin**, không rút gọn, không đổi thành ảnh. Mỗi phần là một khối nổi riêng. Bảng nằm trong tab nên cả thẻ vừa khoảng một màn hình.

Mẫu (số ảo, tên ảo). `mau/the-sale-truoc.webp` là thẻ bản 22.

| Tab Cần kèm | Tab POS | Tab Nhân viên, đang mở cách tính |
|---|---|---|
| ![Thẻ Sale, tab Cần kèm](mau/the-b-sale-can-kem.webp) | ![Thẻ Sale, tab POS](mau/the-b-sale-pos.webp) | ![Thẻ Sale, tab Nhân viên](mau/the-b-sale-nguoi.webp) |

| Tab Team | Tổng quan, tab Cần chú ý | Tổng quan, tab POS |
|---|---|---|
| ![Thẻ Sale, tab Team](mau/the-b-sale-team.webp) | ![Thẻ Tổng quan, tab Cần chú ý](mau/the-b-tong-chu-y.webp) | ![Thẻ Tổng quan, tab POS](mau/the-b-tong-pos.webp) |

Dữ liệu mẫu: `mau-the-b.json`. `sale` và `tong` là khuôn mới, `cu` là khuôn cũ (không có trường mới nào).

**Sửa 15h 23/12, sau khi thử với tên dài như thật.** Ảnh trên dùng tên ngắn ("POS A", "Nhân viên D"). Tên thật dài hơn nhiều (đủ họ tên kèm đuôi SALE, tên POS đủ), bảng một hàng sẽ cắt tên tới mức không phân biệt được người. Luật mới: **thử một hàng trước, không vừa thì tên lên hàng riêng; không cắt tên khi còn cách xuống hàng** (G3, G5, G6, G8 đã ghi lại). `mau-the-b.json` thêm 5 thẻ dựng từ đúng mã máy chủ, tên người vẫn là tên ảo nhưng dài như thật: `thatTong`, `thatSale`, `thatCskh`, `thatMkt`, `thatVandon`.

| Sale, tab Nhân viên: hai hàng | Sale, tab Team: hai hàng | Sale, tab POS: một hàng, tên ngắn |
|---|---|---|
| ![Bảng hai hàng có team](mau/the-b-that-sale-nguoi.webp) | ![Bảng hai hàng không có team](mau/the-b-that-sale-team.webp) | ![Bảng một hàng với tên ngắn của POS](mau/the-b-that-sale-pos.webp) |

| Sale, tab Cần kèm: tên và team xếp chồng | Tổng quan, tab Cần chú ý | Marketing: ô "Số new" rộng cả hàng |
|---|---|---|
| ![Khối cảnh báo xếp chồng](mau/the-b-that-sale-can-kem.webp) | ![Cần chú ý với tên dài](mau/the-b-that-tong-chu-y.webp) | ![Ô rộng và bảng team](mau/the-b-that-mkt-team.webp) |

| Marketing, tab Sản phẩm | CSKH, tab Nhân viên | Vận đơn, tab Dự án |
|---|---|---|
| ![Bảng sản phẩm hai hàng](mau/the-b-that-mkt-san-pham.webp) | ![Bảng CSKH hai hàng](mau/the-b-that-cskh-nguoi.webp) | ![Bảng dự án một hàng](mau/the-b-that-vandon-du-an.webp) |

**Sửa 15h30 23/12, chỉ đổi chữ trong dữ liệu.** Ba bảng của thẻ Vận đơn đổi tên cột: "Đơn đi" thành "Chuyển đi", "Doanh số đi" thành "DS chuyển đi". Lý do: luật gọi tên số của Vận đơn là "Đơn chuyển đi", "Doanh số chuyển đi"; "Đơn đi" là một số khác của Sale. Tên cột do web gửi (`cot`), app không ghi cứng, nên app không phải sửa mã: chỉ lấy lại `mau-the-b.json` (thẻ `thatVandon`) và ảnh `mau/the-b-that-vandon-du-an.webp`. Bảy thẻ còn lại không đổi một byte nào.

### G0. Dữ liệu thêm từ web

Bản web kế tiếp thêm các trường dưới đây vào `baoCao`. Vẫn `v: 1`, trường nào cũng tuỳ chọn, trường cũ giữ nguyên. App **không tự tính** mức, Kịp hay Chậm, thứ hạng: chỉ vẽ theo dữ liệu và theo thứ tự máy chủ gửi. Giá trị lạ thì coi như không có.

| Trường | Ở đâu | Nghĩa |
|---|---|---|
| `tt` | ô số, dòng của mục `dong` | Mức: `tot`, `theo-doi`, `xau` |
| `ly` | ô số | Lý do ngắn của mức xấu, ví dụ "dưới 40%", "từ 5% là đỏ" |
| `kpi` | ô số | `{dat, can, cham, t}`. `dat`: phần trăm KPI tháng đã đạt. `can`: phần trăm phải đạt tính cả hôm nay. `cham: true`: đang chậm. `t`: "đã đạt/KPI" bằng tiền |
| `cot` | mục `dong` | Tiêu đề các cột. Cột đầu là cột tên |
| `c` | dòng của mục `dong` | Các ô, theo thứ tự `cot` bỏ cột đầu. Mỗi ô `{t, sac, nen}`: `t` là chữ, `sac` là màu chữ theo mức, `nen: true` là ô xấu tô nền đỏ |
| `nhom` | dòng của mục `dong`, dòng của mục `chu-y` | Tên team, chữ nhỏ đi kèm tên |
| `ngan` | dòng của mục `dong` | Tên ngắn để hiện ở cột tên của bảng theo cột, ví dụ "Gentadox" thay cho tên POS đủ. `ten` vẫn là tên đủ |
| `tab` | mục `dong` | Nhãn tab ngắn |
| `ten`, `so` | dòng của mục `chu-y` | Tên việc bên trái, số bên phải. Không có thì vẽ `t` |

Luật máy chủ dùng để gán mức:

- **Tốt (xanh):** tăng so với hôm qua.
- **Theo dõi (cam):** giảm so với hôm qua, chưa tới mức cảnh báo.
- **Xấu (đỏ):** chốt dưới 40% (từ 20 số), hoàn từ 7%, hủy từ 5%, doanh thu POS giảm từ 20%, team MKT có chi phí mà chưa ra DT New.

Thẻ khuôn cũ vẫn gặp dài dài: web chưa lên bản mới, thẻ đã lưu, thẻ chuyển tiếp cũ, bot Nhắc việc, Lịch họp, Cảnh báo. Thẻ khuôn cũ **vẫn vẽ kiểu B**, chỉ khác phần dòng (G7):

| Khuôn cũ, tab Cần kèm | Khuôn cũ, tab Nhân viên |
|---|---|
| ![Thẻ khuôn cũ](mau/the-b-cu-can-kem.webp) | ![Thẻ khuôn cũ, bảng](mau/the-b-cu-nguoi.webp) |

### Vẽ thẻ

- **G1. Khay và khối.** Thẻ không còn là một nền trắng liền. Thẻ là một khay nền xanh xám nhạt (sáng `#E3ECE5`, tối `#1B2620`), bo 22 pt, đệm 8 pt. Trong khay là các khối xếp dọc, cách nhau 10 pt. Khối trắng (`mtSurfaceCard`) bo 16 pt, không viền, có bóng hai lớp: y 1 mờ 2 đậm 8% và y 8 mờ 18 đậm 10%, màu `#14321E`. Thứ tự: khối xanh, ô số, thanh tab, một khối của tab đang chọn, chú thích (khi mở), chân thẻ.
- **G2. Khối xanh.** Nền chuyển sắc của thẻ xanh mục A (`#0D4D27` → `#186932` 48% → `#26803B`, quầng sáng xanh mạ ở góc phải trên), bo 20 pt, đệm 14 pt, chữ trắng. Giữ nguyên ở nền tối.
  - Thẻ chuyển tiếp: dòng "Chuyển tiếp từ …" 12 pt đậm, trắng 85%, nằm trên cùng trong khối xanh.
  - Hàng 1: ô hình bot 36 pt (nền trắng 16%, bo 12), `tieuDe` 16 pt đậm một dòng (co chữ tới 0,85 rồi mới cắt), dưới là `phu` 12 pt trắng 80%.
  - Hàng 2 lấy từ **ô đầu tiên của mục `o`**: `nhan` 12 pt; `so` 38 pt rất đậm; viên trắng chứa `lech` (bỏ dấu + − ở đầu, thêm ▲ hoặc ▼; `sac` = `tot` chữ `mtSuccessInk`, còn lại chữ cam đậm). Ô không có `kpi` thì `phu` 12,5 pt nằm cạnh số.
  - Hàng 3, khi ô có `kpi`: thanh 7 pt nền trắng 22%, tô tới `dat` (trắng; `cham` thì `#FFC04D`), vạch trắng 2 pt ở `can`. Dưới thanh, bên trái "KPI tháng {dat}% · {t}", bên phải "Chậm, phải đạt {can}%" màu `#FFD88A`, hoặc "Kịp, phải đạt {can}%" màu trắng. Phần trăm làm tròn số nguyên.
  - Hàng 4, các viên đếm (nền trắng 15%): "{n} tốt" chấm xanh, "{n} theo dõi" chấm cam, đếm ô số (cả ô đầu) và dòng của mọi mục `dong` có `tt` đó. Viên chấm đỏ là "{số dòng} {`ten` của mục `chu-y` viết thường}", ví dụ "4 cần kèm". Số 0 thì ẩn viên. Bấm viên đỏ thì chuyển sang tab cảnh báo.
  - Bấm khối xanh mở `den` của ô đầu. Thẻ không có mục `o` (thẻ chuyển tiếp chỉ chọn vài mục): khối xanh chỉ còn hàng 1 và hàng 4.
- **G3. Ô số** là các ô còn lại của **mọi** mục `o`, nối theo thứ tự máy chủ gửi (sửa 15h40 23/12, xem ghi chú dưới G3). Lưới 2 cột; đúng 3 ô thường thì 3 cột; cỡ chữ rất lớn thì 1 cột. Mỗi ô là một khối trắng bo 16, đệm 10 tới 12 pt.
  - **Ô rộng cả hàng:** ô không có `kpi` mà `phu` dài hơn 36 ký tự (số new chia theo POS); và ô thường cuối cùng khi lưới 2 cột còn lẻ một ô. Ô rộng xếp ngang: bên trái là `nhan`, `so` và các viên; bên phải là `phu` canh phải (tối đa 3 dòng) hoặc thanh KPI. Số cột của lưới tính theo số ô thường, không đếm ô rộng. Thứ tự ô giữ như máy chủ gửi. Xem `mau/the-b-that-mkt-team.webp`.
  - **Thẻ có từ hai mục `o` trở lên (sửa 15h40 23/12):** ô đầu tiên của mục `o` đầu tiên vào khối xanh; mọi ô còn lại của mục đó VÀ mọi ô của các mục `o` sau vào chung một lưới ô, giữ thứ tự. Tên của mục `o` thứ hai trở đi không hiện. Không được bỏ ô nào. Thẻ kiểu này đang có thật: thẻ tự chọn Sale chọn đủ số có mục `so` (5 ô) và mục `so-thang` (2 ô Hoàn, Hủy); thẻ theo giờ sau khi đổi thứ tự mục ở cài đặt bot cũng tách ô thành nhiều mục `o` (`so`, `so-2`). Viên đếm tốt / theo dõi ở khối xanh đếm ô của mọi mục `o`. Khi chuyển tiếp riêng một mục `o` thì thẻ chuyển tiếp chỉ có các ô của mục đó, luật vẫn như trên.
  - `phu` trong ô thường tối đa 3 dòng.
  - Trên: chấm màu theo `tt`, rồi `nhan` 12 pt xám, một dòng (co chữ tới 0,8).
  - `so` 22 pt đậm.
  - Viên: `lech` (`sac` = `tot` nền xanh nhạt có ▲; `sac` = `xau` nền cam nhạt có ▼), `ly` viên nền đỏ nhạt chữ đỏ.
  - Chân ô: có `kpi` thì thanh 5 pt (xanh; `cham` thì cam; vạch đen ở `can`), dưới là "KPI {dat}%" và "Kịp" hoặc "Chậm". Không có `kpi` thì `phu` 11,5 pt xám.
  - Ô `tt` = `xau`: nền `#FFF6F5`, viền đỏ nhạt 1,5 pt, số màu đỏ. Thẻ khuôn cũ có `do: true` mà không có `tt`: vẽ như `xau`.
- **G4. Thanh tab.** Nền `#D3E0D6` bo 14, đệm 3 pt. Tab cao 38 tới 40 pt, chữ 13 pt đậm xám. Tab đang chọn nền trắng bo 11, chữ đậm màu chính, có bóng nhẹ.
  - Thứ tự: mục `chu-y` trước (nhãn là `ten`, kèm huy hiệu đỏ ghi số dòng), rồi các mục `dong` theo thứ tự máy chủ.
  - Nhãn mục `dong`: lấy `tab`. Không có thì theo `id`: `pos` là "POS", `team` là "Team", `nguoi` là "Nhân viên", `san-pham` là "Sản phẩm", `du-an` là "Dự án", `hang` là "Hãng", `hang-thang` là "Hãng tháng". Còn lại lấy `ten`.
  - Mặc định chọn tab đầu. Nhớ tab đang chọn theo từng tin trong `BaoCaoUIState` (khoá "messageId|tab") để cuộn đi cuộn lại không mất.
  - Chỉ có một mục thì không vẽ thanh tab. Nhiều tab không vừa thì thanh tab cuộn ngang.
  - Dưới thanh tab chỉ vẽ **một** khối, của tab đang chọn.
- **G5. Khối cảnh báo** (mục `chu-y`). Khối trắng có vạch trái đỏ 4 pt. Đầu khối nền đỏ nhạt (`mtDangerBg`): ô hình cảnh báo 30 pt nền đỏ hình trắng, `ten` 15 pt đậm màu đỏ, huy hiệu đỏ ghi số dòng. Mỗi dòng cao ít nhất 44 pt: bên trái `ten` 14 pt đậm rồi `nhom` 12 pt xám; bên phải `so` 13,5 pt đậm màu đỏ, một dòng, không cắt; cuối là mũi tên ›. Dòng không có `ten` (khuôn cũ): vẽ `t`, cho xuống hai dòng. Bấm mở `den`.
  - Thử **một hàng** trước: `ten` rồi `nhom` cùng hàng, không cắt chữ nào. Có dòng nào không vừa thì **cả khối xếp chồng**: `ten` tối đa hai dòng, `nhom` nằm dòng dưới; `so` và mũi tên canh giữa theo chiều dọc. Xem `mau/the-b-that-sale-can-kem.webp`, `mau/the-b-that-tong-chu-y.webp`.
- **G6. Khối bảng** (mục `dong` có `cot`).
  - Đầu khối: ô hình 30 pt nền xanh nhạt (`pos` hình cửa hàng, `team` hình nhóm người, `nguoi` hình người, còn lại hình danh sách), `ten` 15 pt đậm, một dòng. Bên phải là các viên đếm theo `tt` của dòng: "{n} xấu" đỏ nhạt, "{n} theo dõi" cam nhạt, "{n} tốt" xanh nhạt. Số 0 thì ẩn. Viên không vừa cùng hàng với tên mục thì xuống hàng dưới, canh phải.
  - Hàng tiêu đề cột: nền `#F1F6F2`, chữ 10,5 tới 11 pt xám. Cột đầu canh trái, các cột sau canh phải.
  - Mỗi dòng cao ít nhất 44 pt và chỉ **một hàng số**. Tên 14 pt đậm, một dòng. Tên hiện ở cột tên là `ngan` nếu có, không thì `ten`; VoiceOver vẫn đọc `ten`.
  - **Bảng một hàng** (thử trước): tên không cắt, `nhom` 11 pt xám ngay dưới tên, các ô số cùng hàng.
  - **Bảng hai hàng:** tên dài nhất của mục (hoặc `nhom` dài nhất) không vừa thì **cả mục** vẽ hai hàng, không theo từng dòng. Hàng trên: số thứ hạng (nếu có) và tên, chạy hết bề ngang khối. Hàng dưới: `nhom` 11,5 pt xám ở cột đầu, bắt đầu từ mép trái của dòng, rồi các ô `c` thẳng cột với tiêu đề; khoảng cách cột 10 pt. Dòng cao khoảng 56 pt. Gợi ý: `ViewThatFits(in: .horizontal)` bọc cả bảng, bản một hàng đặt tên `fixedSize`. Xem `mau/the-b-that-sale-nguoi.webp`, `mau/the-b-that-sale-team.webp`.
  - Tên chỉ được cắt "…" khi dài hơn cả bề ngang khối. `nhom` ở hàng dưới dài quá cột đầu thì cắt "…".
  - Các ô `c` canh phải, chữ số đều nét (`monospacedDigit`). Ô đầu đậm. Ô có `sac`: màu chữ theo mức (`tot` xanh, `theo-doi` cam đậm, `xau` đỏ); chữ bắt đầu bằng + hoặc − thì đổi thành ▲ hoặc ▼. Ô có `nen`: viên nền đỏ đặc, chữ trắng.
  - Vạch trái 4 pt theo `tt` của dòng. Dòng `xau` nền `#FFF6F5`.
  - Mục `id` = `nguoi`: trước tên có số thứ hạng trong vòng tròn 22 pt, ba người đầu nền xanh chữ trắng, còn lại nền xám nhạt.
  - Bề rộng: cột số rộng theo nội dung (Grid), cột tên nhận phần còn lại. Bảng một hàng thiếu chỗ thì thu khoảng cách cột từ 6 xuống 4 pt trước, vẫn thiếu thì chuyển sang bảng hai hàng. Không cuộn ngang.
  - Quá 10 dòng: hiện 8 dòng đầu và nút "Xem hết {n} dòng". Kiểu B không dùng `hien` của máy chủ.
  - Bấm dòng mở `den`.
- **G7. Khối bảng khuôn cũ** (mục `dong` không có `cot`). Đầu khối như G6. Mỗi dòng: bên trái `ten` và `phu` nhỏ; bên phải `so`, dưới là `lech` (màu theo `sac`) và `chip` (`chip.xau` là viên đỏ đặc). Xem `mau/the-b-cu-nguoi.webp`.
- **G8. Chân thẻ.** Một hàng ba nút cao 46 pt.
  - Nút "i" 44 pt, khối trắng bo 14: bật tắt khối chú thích. Khối chú thích là khối trắng, chữ 12 pt xám, gồm `ghiChu` của mục đang chọn rồi `ghiChu` của thẻ. Mặc định đóng.
  - Nút chính là `nut[0]` (`NutChinhStyle`), chữ một dòng, co tới 0,8 (ví dụ "Mở trang Marketing"). `nut[1]` không vẽ nữa: ô Sale ở thẻ Tổng quan đã mở trang Sale.
  - "Chuyển tiếp" (`NutPhuStyle`) mở bảng chuyển tiếp như bản 22. Thẻ không chuyển tiếp được thì nút chính giãn hết hàng.
- **G9. Không chỉ dựa vào màu.** Mức nào cũng có ký hiệu (▲ ▼) hoặc chữ ("Chậm", "Kịp", "dưới 40%"). VoiceOver đọc ô số: "{nhan} {so}, tăng hoặc giảm {lech}, mức {tốt, theo dõi, xấu}, {ly}"; đọc dòng bảng: tên rồi từng cặp "{tiêu đề cột} {ô}". Màu lấy từ token có sẵn (`mtSuccessInk`, `warn`, `warnSoft`, `mtDangerInk`, `mtDangerBg`), đủ cặp sáng tối, tương phản chữ từ 4,5.
- **G10. Giữ nguyên.** Che số tiền (`BaoCaoMask`) cho mọi chữ trong khối xanh, ô số, ô bảng, dòng cảnh báo. Bấm ô, bấm dòng mở đúng `den`. Bảng chọn mục khi chuyển tiếp. Thẻ không có `baoCao` vẫn vẽ 5 dòng.

### Tiêu chí xong của G

- `BaoCaoDemo` có ba thẻ `sale`, `tong`, `cu` đọc từ `mau-the-b.json`.
- Test đơn vị:
  - Đọc đủ trường mới; `tt` lạ, ô `c` thiếu, `kpi` thiếu `can` không làm hỏng tin.
  - Viên đếm: Sale là 2 tốt, 1 theo dõi, 4 cần kèm. Tổng quan là 5 tốt, 1 theo dõi, 6 cần chú ý. Thẻ `cu` chỉ có viên "4 cần kèm".
  - Nhãn tab của `cu`: Cần kèm, POS, Team, Nhân viên.
  - Ô "+8 tr" có `sac` vẽ thành "▲ 8 tr"; ô "−23 tr" vẽ thành "▼ 23 tr".
  - `kpi.dat` trên 100 thì thanh đầy, không tràn.
  - 12 dòng thì hiện 8 và nút "Xem hết 12 dòng"; 10 dòng thì hiện đủ.
  - `ngan` có thì cột tên vẽ `ngan`; thẻ `thatSale` mục `pos` vẽ "Gentadox", "Apex".
  - Ô "Số new" của `thatMkt` là ô rộng, hai ô còn lại xếp 2 cột; ba ô của `thatTong` xếp 3 cột.
  - Thẻ `thatSale` xoá `cot` và `c` ở riêng mục `nguoi`: mục đó vẽ khuôn cũ (G7), hai bảng kia vẫn vẽ cột. Máy chủ tự bỏ `cot`, `c`, `ngan` của bảng nhiều dòng nhất khi thẻ quá cỡ.
- Ảnh từng tab của ba thẻ, thêm nền tối, cỡ chữ lớn nhất, che số tiền; trên máy 375 pt và 17 Pro Max. Đặt cạnh ảnh mẫu.
- Ảnh từng tab của 5 thẻ `that…` trên máy 375 pt, đặt cạnh ảnh `mau/the-b-that-*.webp`. Không tên người, tên team, tên sản phẩm nào bị cắt ở bảng Nhân viên, Team, Sản phẩm; bảng POS và Dự án một hàng với tên ngắn; khối Cần kèm đủ tên và team.
- Xong G thì **gói bản 23 gồm A, D, G và phần C đã đạt**, gửi Đầu não kiểm để lên TestFlight nội bộ ngay. B, E và phần C chưa xong dời sang bản 24.

## Vận đơn: giờ của số và kéo tải lại

Từ bản web kế tiếp, `GET /api/app/van-don-s3` (cả khi có `carrier=`) trả thêm `luc` (giờ ISO UTC lúc máy chủ bắt đầu tính) và trả ngay số giữ sẵn, cũ nhất 10 phút.

- Dòng cạnh bộ lọc ghi "Cập nhật HH:MM" theo `luc`, giờ Việt Nam, không theo giờ app tải xong. Trang riêng của từng hãng cũng vậy. Không có `luc` (web cũ) thì ghi như hiện nay.
- Kéo xuống tải lại, bấm "Thử lại": thêm `moi=1` vào địa chỉ, máy chủ chờ số mới tối đa 8 giây. Mở màn, đổi kỳ, đổi POS thì **không** gửi `moi=1`.
- `luc` cũ quá 10 phút (đang xem số giữ trên máy): chữ giờ đổi màu cảnh báo.
- Test đọc gói có và không có `luc`.

## Tiêu chí xong

- `grep -rn 'Image(systemName:' ios` chỉ còn các ký hiệu trong danh sách giữ ở A2. `grep -rn 'buttonStyle(.plain)'` còn 0, trừ chỗ có ghi chú lý do. `Color(hex:` ngoài `Palette.swift` chỉ còn màu POS, hãng vận chuyển, biểu đồ.
- Bảng đối chiếu từng màn: số, nút, lối đi của bản 22 còn đủ ở bản 23 (ghi rõ chuyển đi đâu nếu đổi chỗ).
- Ảnh từng màn trước và sau cho **mọi màn ở bảng D**. iPhone SE và 17 Pro Max; sáng và tối; cỡ chữ lớn nhất ở 5 màn chính. Màn có trong `mau/` thì đặt cạnh mẫu.
- Phim: ấn nút chính, bấm con mắt, đổi chỗ 8 ô, vuốt danh sách, bấm giữ, đổi thứ tự mục của bot, lưu, gửi thử.
- Test đơn vị: đọc `mau-api-bot.json`; lọc và xếp mục khớp web; phòng không có `botIcon`, API không có `imDen` hay `/so` vẫn chạy; lưu lỗi thì giữ phần đang chỉnh; Doanh thu công ty lấy đúng `pancake-ref`, không cộng Sale với CSKH.
- Cuộn Tổng quan và Tin nhắn giữ 60 hình một giây trên máy thật hoặc Instruments không có khung rơi quá 5%.
- Build Debug và Release 0 lỗi, 0 cảnh báo. Không có số hay tên thật trong mã, ảnh, phim.
- Đầu não kiểm mã và ảnh, đạt mới tải lên TestFlight nội bộ.
