# Web đào tạo: sửa để nhân viên thật học được hết khoá (22/12/2026)

Người viết: Đầu não. Người làm: Codex. Căn cứ: anh Vũ 21/12 9h16 "hoàn thiện web cho t, để t dùng web thật luôn".

**Nhánh:** `codex/dao-tao-sua-2212`, tách từ `codex/dao-tao-bai-hoc` commit `b359d552` (bản đang chạy thật). Chỉ sửa trong `dao-tao/`. Không migration mới. Xong thì đẩy nhánh, ghi mục "Sửa 22/12" vào `dao-tao/BAN-GIAO.md`, dòng cuối ghi `XONG SUA 2212`.

## Vì sao phải làm (Đầu não đọc mã và PC đếm trên web thật sáng 22/12)

1. **Nhân viên thật kẹt ở Ngày 1.** Muốn mở Ngày 2 phải đạt "ôn nhanh" Ngày 1. Ôn nhanh chỉ lấy câu từ tab `BÀI TEST` của sheet, mà sheet không có tab đó, nên máy chủ trả 409 "Chưa có câu hỏi ôn nhanh cho ngày này". Ngày 2, 3 và bài thi cuối khoá vì vậy không bao giờ mở. Hiện chưa có nhân viên nào đăng nhập nên chưa ai bị.
2. **Ngày 4 (Pancake) trống** vì sheet không có tab `PANCAKE`, và Ngày 4 cũng đòi ôn nhanh.
3. **Câu hỏi lộ đáp án.** Trong 221 câu 4 lựa chọn, 193 câu có đúng một lựa chọn kết thúc bằng dấu chấm, và đó là đáp án đúng. Ngoài ra 60 câu có đáp án đúng dài hơn hẳn ba ý sai. Lỗi này do file câu hỏi của Đầu não, không phải của Codex.

## Việc 1. Lấy câu từ bài học khi sheet chưa có câu

Tạo `src/ngan-hang-cau.ts`, một hàm duy nhất `layNganHang(env, goi)` trả `CauHoiNganHang[]`. Mọi nơi đang gọi `docNganHangCauHoi(...).cauHopLe` để ra đề (`src/hoc-thi.ts` dòng 307 và 701) đổi sang hàm này. Trang Quản lý › "Câu hỏi lỗi" vẫn dùng `docNganHangCauHoi` như cũ.

Luật chọn nguồn, tính **riêng từng chủ đề và từng bộ phận** (Sale hoặc CSKH, câu "chung" tính cho cả hai):
- Sheet có từ 5 câu hợp lệ trở lên cho chủ đề đó: chỉ dùng câu của sheet, như hiện nay.
- Ít hơn 5 câu: gộp câu của sheet với câu lấy từ 56 bài học.

Câu lấy từ bài học:
- Chỉ lấy câu được chấm điểm (không `cho_duyet`, không `on_tap`), của bài không nằm trong `BAI_AN`.
- Loại có `lua_chon` từ 2 đến 4 ý và đúng 1 đáp án: giữ nguyên thành A–D. Có `ngu_canh` thì ghép vào trước câu hỏi, cách một dòng.
- Loại `dung-sai`: thành hai ý "Đúng" và "Sai". Câu hỏi mở đầu bằng "Đúng hay sai: ".
- Bỏ `ghep-cap` và câu nhập số.
- Mã câu: `BAI-<mã bài>-<số thứ tự trong cau_hoi, từ 1>`, ví dụ `BAI-L10-3`. Bộ phận: `chung`.
- Chủ đề theo ngày của bài trong `src/lo-trinh.json`: ngày 1 là Sản phẩm, ngày 2 là Kịch bản, ngày 3 là Chương trình, ngày 4 là Pancake.
- Trong một đề không lấy quá 2 câu của cùng một bài, trừ khi thiếu câu.

Đáp án của câu lấy từ bài học không được lộ ra trình duyệt trước khi trả lời, giống luật đang có.

## Việc 2. Ngày chưa có nội dung thì không chặn đường

"Chưa có nội dung" nghĩa là: không có mục nào từ sheet, không có bài học nào trong lộ trình, và ngân hàng câu của chủ đề đó trống (tính cho bộ phận của học viên). Hiện chỉ Ngày 4 rơi vào trường hợp này.
- Ngày đó coi là xong ngay khi ngày trước đã xong, để mở ngày sau. Không ghi gì vào D1.
- Thẻ ngày ở trang chủ ghi "Đang soạn nội dung, tạm thời không cần học" thay cho phần trăm và nút ôn nhanh.
- Khi sheet có tab `PANCAKE` hoặc có câu, ngày đó tự trở lại bình thường. Người đã đạt bài thi thì giữ kết quả đạt.
- Bài thi cuối khoá: chủ đề thiếu câu thì chia số câu thiếu cho các chủ đề còn lại theo đúng tỉ lệ, để đề vẫn đủ `SO_CAU_THI` (30). Chỉ khi cả ngân hàng không đủ 30 câu thì mới ra ít hơn.

## Việc 3. Câu hỏi không lộ đáp án

1. Bỏ dấu chấm ở cuối **mọi** phần tử `lua_chon` trong `slide/du-lieu/*.json` (cả câu chờ duyệt và ôn tập). Không bỏ dấu chấm nằm giữa câu, không bỏ dấu "…", "?" hay "!".
2. Thay ba ý sai của 60 câu ở **Phụ lục A**. Tìm câu theo `ma` và `de` (khớp từng chữ). Giữ đáp án đúng (đã bỏ dấu chấm), giữ `giai_thich`, `slide_lien_quan`. Câu đang có 3 lựa chọn thì thành 4.
3. Xếp lại vị trí đáp án đúng cho đều bốn ô bằng hạt giống cố định, ghi lại `dap_an`.
4. Viết kiểm tự động trong `tests/`: với mọi câu 3–4 lựa chọn được chấm điểm, đáp án đúng không phải ý duy nhất có dấu câu ở cuối, không phải ý duy nhất viết hoa khác kiểu, và độ dài đáp án đúng không quá 1,45 lần ý sai dài nhất (trừ khi chênh dưới 12 ký tự).

## Việc 4. Bốn chỗ xấu trên bài học

1. Ảnh ca thật: dòng "Nguồn" đang in nguyên đường dẫn dài. Đổi thành tên tác giả, sau đó là liên kết chữ "Xem ảnh gốc" mở tab mới. Giấy phép giữ nguyên.
2. Slide mở đầu bài bệnh không có ảnh: bỏ ô trống "Chưa có ảnh ca thật", cho phần chữ dùng cả chiều rộng. Slide khác giữ như cũ.
3. Trang `/ngay/1`, khung sản phẩm lấy từ sheet: ảnh là đường dẫn Google nên học viên thấy ảnh vỡ. Ảnh nào không bắt đầu bằng `/anh/` thì thay bằng ảnh studio của bài sản phẩm cùng tên (so tên bỏ dấu, bỏ hoa thường, bỏ khoảng trắng và dấu gạch). Không khớp bài nào thì không hiện khung ảnh. Áp cho cả danh sách và hộp chi tiết.
4. Slide "Thân nhiệt" của bài N1 đang trống một cột: cho nội dung trải hết chiều rộng.

## Việc 5. `pnpm typecheck` chạy được trên máy cài sạch

`tsconfig.json` khai `vite/client` nhưng `vite` không nằm trong `package.json`. Thêm phụ thuộc phát triển đúng phiên bản mà vitest đang kéo về, hoặc khai kiểu `*?raw` trong một file `.d.ts` riêng và bỏ `vite/client`. Sửa luôn lỗi `Cannot find name 'Buffer'` ở `src/phien.ts`.

## Kiểm khi xong

| Mã | Thử | Phải ra |
|---|---|---|
| D1 | Học viên mới, sheet giả bỏ tab BÀI TEST và PANCAKE. Xem hết mục Ngày 1, bấm ôn nhanh | Ra 5 câu từ bài học Ngày 1, không có 409 |
| D2 | Trả lời đúng 3 câu trở lên | Ngày 2 mở |
| D3 | Làm tiếp Ngày 2, Ngày 3 cùng cách | Ngày 4 ghi "Đang soạn nội dung", Ngày 5 mở |
| D4 | Bắt đầu thi | Đủ 30 câu, không câu nào thuộc Pancake, không câu nào trùng |
| D5 | Gói trả về khi lấy đề | Không có đáp án, không có giải thích |
| D6 | Thi đúng 24 câu | Đạt. Đúng 23 câu: không đạt |
| D7 | Sheet giả có 5 câu Sản phẩm cho Chung | Ôn nhanh Ngày 1 chỉ lấy câu của sheet |
| D8 | Sheet giả có 4 câu Sản phẩm | Lấy lẫn cả hai nguồn |
| D9 | Sheet giả có tab PANCAKE và 5 câu Pancake | Ngày 4 trở lại bình thường, phải học và ôn nhanh |
| D10 | Đặt `BAI_AN=SP01` | Không câu nào mã `BAI-SP01-…` |
| D11 | Quét 56 JSON | 0 lựa chọn kết thúc bằng dấu chấm; đủ 60 câu của Phụ lục A |
| D12 | Bài L10 slide 7 | Nguồn ảnh là tên và liên kết "Xem ảnh gốc", không còn đường dẫn dài |
| D13 | `/ngay/1` bằng tài khoản học viên thử | 0 ảnh vỡ, 0 yêu cầu tới tên miền Google |
| D14 | Cài sạch rồi `pnpm typecheck`, `pnpm test` | Không lỗi |
| D15 | Kit cũ `kiem-thu/chay.mjs` và bộ kiểm bài học B1–B23, C1–C6 | Vẫn đạt hết (C2 so theo dữ liệu mới) |

Ảnh bàn giao, màn 1.440 px, để trong `dao-tao/anh-ban-giao/sua-2212/`: trang chủ học viên sau khi xong Ngày 3, một câu ôn nhanh, trang thi, bài L10 slide 7, `/ngay/1`.

## Không làm

- Không đổi `DIEM_DAT`, `SO_CAU_THI`, `SO_LAN_THI`, `CHO_THI_LAI_GIO`, `BAI_BAT_BUOC`.
- Không soạn nội dung Pancake, không làm bản điện thoại. Hai việc đó có plan riêng.
- Không ghi giá bán, combo, quà, tên khách vào repo. Repo công khai.
- Không deploy. Đầu não kiểm rồi PC mới lên web.

## Phụ lục A. Ba ý sai mới cho 60 câu

`de` để tìm câu, `dung` để đối chiếu đáp án đúng (đã bỏ dấu chấm cuối), `sai` là ba ý thay vào.

```json
[
 {
  "ma": "G01",
  "de": "Khách nói gà khẹc về đêm, chuồng ẩm, mùi khai. Việc đầu tiên nên tư vấn?",
  "dung": "Xử lý độn chuồng và thông thoáng, sát trùng, rồi mới nói tới thuốc",
  "sai": [
   "Bán ngay kháng sinh mạnh nhất, vài hôm sau mới nói tới chuồng trại",
   "Tăng cám, che kín chuồng cho ấm, rồi chờ thêm vài ngày xem sao",
   "Tiêm vắc xin ngay trong đêm cho cả đàn, rồi mới xử lý độn chuồng"
  ]
 },
 {
  "ma": "G02",
  "de": "CCRD khác CRD ở điểm nào?",
  "dung": "Có thêm E. coli ghép, bệnh nặng hơn, chết nhiều hơn",
  "sai": [
   "Do virus gây ra, nên kháng sinh hoàn toàn không có tác dụng",
   "Nhẹ hơn, gà chỉ khẹc vài hôm rồi tự khỏi, không chết",
   "Chỉ gặp ở gà con 1 ngày tuổi, gà lớn không bao giờ mắc"
  ]
 },
 {
  "ma": "G02",
  "de": "Bệnh tích gợi ý hen ghép?",
  "dung": "Màng fibrin trắng vàng phủ tim, gan, túi khí đục",
  "sai": [
   "Manh tràng sưng to, bên trong chứa đầy máu đông",
   "Gan sưng, có nhiều ổ hoại tử hình hoa cúc",
   "Túi Fabricius sưng, xuất huyết cơ đùi, cơ ngực"
  ]
 },
 {
  "ma": "G03",
  "de": "Vì sao gọi là \"kéo màng\"?",
  "dung": "Vì có màng fibrin trắng vàng phủ tim, gan, túi khí",
  "sai": [
   "Vì gà yếu chân, kéo lê hai chân trên nền chuồng",
   "Vì mắt gà có lớp màng trắng đục che kín con ngươi",
   "Vì phân gà có lớp màng nhầy lẫn máu bao bên ngoài"
  ]
 },
 {
  "ma": "G04",
  "de": "Bệnh tích đặc trưng?",
  "dung": "Bã đậu hình ống trong phế quản, phổi viêm mủ",
  "sai": [
   "Manh tràng sưng to, bên trong chứa máu đông",
   "Gan sưng, có ổ hoại tử lõm hình hoa cúc",
   "Túi Fabricius sưng, xuất huyết cơ đùi"
  ]
 },
 {
  "ma": "G04",
  "de": "Khách: \"gà ngáp, ho khạc ra máu\". Việc đúng?",
  "dung": "Chuyển bác sĩ thú y ngay, vì có thể là bệnh virus (ILT)",
  "sai": [
   "Bán thêm FLODOXY rồi chờ đủ 5 ngày mới hỏi lại khách",
   "Bảo khách tăng cám, giữ ấm chuồng rồi theo dõi thêm",
   "Tư vấn thuốc xổ giun, vì gà ngáp là do giun khí quản"
  ]
 },
 {
  "ma": "G05",
  "de": "Dấu hiệu điển hình?",
  "dung": "Sưng phù mặt, nước mũi hôi, lây nhanh",
  "sai": [
   "Phân lẫn máu tươi, mào nhợt, gà ủ rũ",
   "Nghẹo cổ, liệt chân, đi vòng tròn",
   "Phân vàng lưu huỳnh, da mặt thâm đen"
  ]
 },
 {
  "ma": "G06",
  "de": "Khách báo sáng nay chết 20 con, mào tím. Việc đúng?",
  "dung": "Chuyển bác sĩ ngay, dặn nhặt xác, sát trùng, không bán chạy",
  "sai": [
   "Bán kháng sinh cho cả đàn, hẹn khách 1 tuần sau gọi lại",
   "Khuyên bán nhanh đàn còn lại trong hôm nay để đỡ thiệt hại",
   "Bảo khách giữ gà chết lại để ăn, đàn còn lại theo dõi thêm"
  ]
 },
 {
  "ma": "G07",
  "de": "Dấu hiệu gà con bạch lỵ?",
  "dung": "Phân trắng như vôi bết hậu môn, tụm đống",
  "sai": [
   "Phân lẫn máu tươi, mào nhợt, gầy nhanh",
   "Rướn cổ, há mỏ ngáp, thở có tiếng rít",
   "Nghẹo cổ, đi vòng tròn, phân xanh lá"
  ]
 },
 {
  "ma": "G09",
  "de": "Bệnh lây qua đâu?",
  "dung": "Côn trùng hút máu (dĩn, muỗi, ruồi đen)",
  "sai": [
   "Trứng giống lấy từ gà mẹ mang bệnh",
   "Nước uống bẩn lẫn phân gà bệnh",
   "Giun kim và giun đất gà ăn phải"
  ]
 },
 {
  "ma": "G09",
  "de": "Theo tab Bệnh dòng 10, phải dùng thuốc có thành phần gì?",
  "dung": "Sunfamono (sulfamonomethoxine)",
  "sai": [
   "Tylosin tartrate (nhóm macrolide)",
   "Gentamicin sulfate (aminoglycoside)",
   "Beta-glucan (chiết từ nấm men)"
  ]
 },
 {
  "ma": "G09",
  "de": "Khách dùng kháng sinh 5 ngày, gà vẫn khô chân teo lườn. Việc đúng?",
  "dung": "Không bán thêm kháng sinh cùng loại; nói khả năng ký sinh trùng đường máu hoặc đầu đen, chuyển bác sĩ thú y",
  "sai": [
   "Bán thêm đúng loại kháng sinh cũ, dặn uống đủ 5 ngày nữa rồi mới đánh giá lại cho chắc chắn",
   "Tăng gấp đôi liều kháng sinh đang dùng, kèm thuốc bổ để gà nhanh lấy lại sức và béo trở lại",
   "Bảo khách cứ yên tâm chờ, gà gầy là do thời tiết, hết đợt lạnh gà sẽ tự khoẻ và lên cân lại"
  ]
 },
 {
  "ma": "G10",
  "de": "Tên quốc tế bệnh đầu đen?",
  "dung": "Histomonosis (Blackhead disease)",
  "sai": [
   "Coccidiosis (Eimeria infection)",
   "Fowl cholera (Pasteurellosis)",
   "Infectious coryza (Haemophilus)"
  ]
 },
 {
  "ma": "G11",
  "de": "Bệnh tích đặc trưng?",
  "dung": "Túi Fabricius sưng, xuất huyết; xuất huyết cơ đùi, cơ ngực",
  "sai": [
   "Bã đậu hình ống trong phế quản; phổi viêm, có mủ",
   "Gan sưng, hoại tử hình hoa cúc; manh tràng đóng kén trắng",
   "Màng fibrin phủ tim, gan; túi khí đục, có bã đậu"
  ]
 },
 {
  "ma": "G12",
  "de": "Theo sheet, dấu hiệu Newcastle?",
  "dung": "Ủ rũ, xù lông, chảy dãi, nghẹo đầu, khô chân, phân xanh vàng",
  "sai": [
   "Sưng phù mặt, chảy nước mũi mùi hôi, mắt dính, hắt hơi liên tục",
   "Phân lẫn máu tươi, mào nhợt, xù lông, đứng tụm một góc chuồng",
   "Phân trắng như vôi bết hậu môn ở gà con, tụm đống kêu liên tục"
  ]
 },
 {
  "ma": "G12",
  "de": "Khách: \"gà em chết nửa đàn trong 2 ngày, đầu sưng tím, bán thuốc gì?\" Trả lời đúng?",
  "dung": "Không có thuốc chữa; không mổ, không bán chạy, báo thú y địa phương ngay; chuyển bác sĩ thú y công ty",
  "sai": [
   "Bán FLODOXY liều gấp đôi cho cả đàn; dặn uống đủ 5 ngày, chưa đỡ thì gọi lại đổi sang loại khác",
   "Khuyên bán gấp số gà còn sống trong hôm nay để gỡ vốn; tuần sau dọn chuồng rồi nhập đàn mới",
   "Bảo khách tự mổ vài con chết xem bệnh tích, chụp ảnh gửi lại; chờ kết quả rồi mới tính tiếp"
  ]
 },
 {
  "ma": "K01",
  "de": "Khác nhau chính giữa BOGARU và DETOX POWER?",
  "dung": "BOGARU dạng nước, DETOX POWER dạng bột có thêm choline, vitamin C",
  "sai": [
   "BOGARU dạng bột có thêm choline, DETOX POWER là dạng nước",
   "Hai sản phẩm giống hệt nhau, chỉ khác tên gọi và bao bì",
   "BOGARU là kháng sinh trị gan, DETOX POWER là men tiêu hoá"
  ]
 },
 {
  "ma": "K02",
  "de": "Vì sao lợn và gà chịu nóng kém?",
  "dung": "Không thoát mồ hôi, chỉ thoát nhiệt bằng thở",
  "sai": [
   "Lông và da quá mỏng nên giữ nhiệt lâu",
   "Ăn quá ít nên thiếu năng lượng thải nhiệt",
   "Tim đập chậm nên máu không ra tới da"
  ]
 },
 {
  "ma": "K02",
  "de": "Việc nên làm khi nắng gắt?",
  "dung": "Nước mát, thông thoáng, cho ăn lúc mát, pha điện giải",
  "sai": [
   "Tăng cám giữa trưa, thêm đạm cho con vật có sức",
   "Che kín bốn phía chuồng cho nắng khỏi lọt vào",
   "Ngừng cho uống nước, trộn kháng sinh phòng trước"
  ]
 },
 {
  "ma": "L01",
  "de": "Khách báo 3 ngày chết 6 con, da xuất huyết, sốt cao cả chuồng. Em làm gì?",
  "dung": "Chuyển bác sĩ thú y ngay và khuyên báo thú y địa phương",
  "sai": [
   "Tư vấn OXYTETRA liều cao cho cả chuồng, hẹn 5 ngày sau",
   "Bán thêm thuốc bổ máu và giải độc gan, dặn theo dõi",
   "Khuyên bán gấp đàn còn lại trước khi chết thêm con nữa"
  ]
 },
 {
  "ma": "L01",
  "de": "Vì sao amoxicillin không dùng cho Mycos?",
  "dung": "Vì Mycoplasma không có thành tế bào",
  "sai": [
   "Vì heo không hấp thu amoxicillin qua ruột",
   "Vì amoxicillin chỉ dùng được cho gia cầm",
   "Vì Mycoplasma là virus, không phải vi khuẩn"
  ]
 },
 {
  "ma": "L03",
  "de": "Triệu chứng của sưng phù đầu?",
  "dung": "Mí mắt sưng, kêu khàn, đi loạng choạng, chết đột ngột",
  "sai": [
   "Ho kéo dài về sáng, thở thể bụng, chậm lớn, lông xù",
   "Mụn nước ở mõm và kẽ móng, chảy dãi, đi khập khiễng",
   "Dấu đỏ hình vuông, hình thoi trên da, sốt cao, bỏ ăn"
  ]
 },
 {
  "ma": "L05",
  "de": "Khách: \"uống 2 bữa chưa thấy hiệu quả\". Giải thích đúng?",
  "dung": "Mầm bệnh đã ủ từ trước, đề kháng yếu, cần duy trì 5–7 ngày",
  "sai": [
   "Thuốc không hợp với heo nhà mình, cần đổi ngay loại khác",
   "Liều đang dùng còn thấp, bữa sau tăng gấp đôi là khỏi",
   "Thuốc cần tích đủ trong người, sau 1 tháng mới có tác dụng"
  ]
 },
 {
  "ma": "L06",
  "de": "Vì sao gọi là \"viêm phổi dính sườn\"?",
  "dung": "Màng phổi viêm tơ huyết làm phổi dính vào thành ngực",
  "sai": [
   "Xương sườn bị gãy, liền lại và dính chặt vào nhau",
   "Heo nằm ép một bên sườn xuống nền, không đứng dậy được",
   "Da vùng sườn bị ghẻ, đóng vảy dày và dính vào thịt"
  ]
 },
 {
  "ma": "L06",
  "de": "Khách hỏi \"viêm phổi dính sườn dùng thuốc nhà mình được không\". Trả lời an toàn?",
  "dung": "Dùng được theo liều nhãn cho đàn còn ăn; con bệnh nặng cần bác sĩ thú y tư vấn thêm",
  "sai": [
   "Dùng gấp đôi liều nhãn cho cả đàn; làm vậy thì chắc chắn khỏi, không cần hỏi thêm bác sĩ",
   "Không cần thuốc; bệnh này tự khỏi sau vài hôm, chỉ cần giữ ấm và cho heo ăn đủ bữa",
   "Chỉ cần phun sát trùng thật kỹ là đủ; con nặng cứ để chung đàn, vài hôm sẽ đỡ dần"
  ]
 },
 {
  "ma": "L06",
  "de": "Yếu tố làm bệnh nổ ra?",
  "dung": "Vận chuyển, ghép đàn, đổi thời tiết, chuồng bí",
  "sai": [
   "Tiêm sắt cho heo con, bấm nanh, cắt đuôi",
   "Đổi màu máng ăn, thay núm uống, quét vôi",
   "Cho ăn thêm rau xanh, bổ sung men tiêu hoá"
  ]
 },
 {
  "ma": "L07",
  "de": "Sản phẩm có ghi tụ huyết trùng hoặc Pasteurella trên nhãn?",
  "dung": "FLODOXY, GENTADOX MAX, BENCID 100 (sát trùng)",
  "sai": [
   "NUTRIMAX, AN THAI BỔ NÁI, GLUCO K C (bổ trợ)",
   "BOGARU, DETOX POWER, GLUCAN IMMUNO (giải độc)",
   "CANXI KHOÁNG, SUPER BIO-100, ALLZYME (bổ sung)"
  ]
 },
 {
  "ma": "L07",
  "de": "Khách: \"heo 50 kg sốt cao, cổ sưng, thở khò khè\". Việc đúng?",
  "dung": "Chuyển bác sĩ thú y ngay; nhắc tách đàn, sát trùng",
  "sai": [
   "Bán kháng sinh gấp đôi liều nhãn, dặn uống liền 3 ngày",
   "Bảo khách chờ thêm 3 ngày, còn sốt thì gọi báo lại",
   "Chỉ tư vấn thuốc bổ và điện giải, chưa cần tách đàn"
  ]
 },
 {
  "ma": "L08",
  "de": "Dấu hiệu thần kinh điển hình của liên cầu?",
  "dung": "Nằm nghiêng bơi chèo, co giật, nghiêng đầu",
  "sai": [
   "Ho khan về sáng, thở thể bụng, chậm lớn",
   "Tiêu chảy phân vàng, mất nước, gầy nhanh",
   "Mụn nước ở mõm, chảy dãi, đi khập khiễng"
  ]
 },
 {
  "ma": "L08",
  "de": "Vì sao không xếp thuốc bột nào vai trò T trong bài này?",
  "dung": "Nhãn không ghi liên cầu và heo co giật không tự ăn uống được",
  "sai": [
   "Thuốc bột đắt hơn thuốc tiêm nên khách thường không muốn mua",
   "Heo co giật vẫn ăn khoẻ nên không cần trộn thuốc vào cám",
   "Công ty chưa có sản phẩm thuốc bột nào dùng được cho heo"
  ]
 },
 {
  "ma": "L09",
  "de": "Việc phòng bệnh ở chuồng đẻ?",
  "dung": "Sát trùng dụng cụ bấm nanh, cắt đuôi, sát trùng rốn, nền khô có lót",
  "sai": [
   "Tăng cám cho nái ngay sau đẻ, tắm heo con mỗi ngày bằng nước mát",
   "Để nền chuồng ẩm cho mát, dùng chung kìm bấm nanh cho cả dãy chuồng",
   "Trộn kháng sinh vào cám nái suốt thời gian nuôi con, không cần sát trùng"
  ]
 },
 {
  "ma": "L10",
  "de": "Biểu hiện trên nái?",
  "dung": "Sảy thai giai đoạn cuối, đẻ non, thai chết, mất sữa",
  "sai": [
   "Mí mắt sưng húp, kêu khàn, đi loạng choạng",
   "Khớp sưng nóng, què chân, lười đứng dậy ăn",
   "Mụn nước ở núm vú, không cho con bú, chảy dãi"
  ]
 },
 {
  "ma": "L10",
  "de": "Khách: \"tai xanh uống Gentadox có khỏi không?\" Trả lời đúng?",
  "dung": "Không có thuốc chữa virus; kháng sinh chỉ chống bội nhiễm theo chỉ định bác sĩ; cần sát trùng, nâng đề kháng, tiêm phòng đàn chưa bệnh",
  "sai": [
   "Khỏi được; uống liền 5 ngày là hết virus, sau đó chỉ cần bồi bổ thêm, không cần sát trùng hay tiêm phòng cho đàn còn lại nữa",
   "Khỏi được nhưng phải dùng gấp đôi liều nhãn; uống đủ 7 ngày cho cả đàn, con nào chưa đỡ thì uống tiếp thêm một đợt nữa",
   "Gentadox thì không, nhưng đổi sang FLODOXY sẽ diệt được virus; uống 5 ngày là khỏi, đàn chưa bệnh không cần tiêm phòng"
  ]
 },
 {
  "ma": "L11",
  "de": "BỔ ĐẬM ĐẶC có mặt trong bài này vì nhãn ghi gì?",
  "dung": "Chống còi cọc, hỗ trợ sau hội chứng còi cọc",
  "sai": [
   "Diệt virus circo, thay được vắc xin",
   "Trị ghẻ, ngứa da, rụng lông ở heo con",
   "Sát trùng chuồng trại, dụng cụ đỡ đẻ"
  ]
 },
 {
  "ma": "L12",
  "de": "Khách: \"xóm em có dịch tả Châu Phi, mua thuốc gì chữa?\" Trả lời đúng?",
  "dung": "Không có thuốc chữa; tập trung sát trùng, cách ly, nâng đề kháng, hỏi thú y về vắc xin; nghi bệnh thì báo thú y địa phương",
  "sai": [
   "Dùng GENTADOX liền 5 ngày cho cả đàn; kháng sinh mạnh sẽ diệt được virus, sau đó bồi bổ thêm vitamin và men là heo khoẻ lại",
   "Tiêm vắc xin cho cả con đang sốt là khỏi ngay; không cần cách ly hay sát trùng, cũng không cần báo cho thú y địa phương biết",
   "Dùng men tiêu hoá liều cao kèm giải độc gan; heo ăn lại được là khỏi bệnh, vài hôm sau có thể bán đàn bình thường"
  ]
 },
 {
  "ma": "L12",
  "de": "Việc tuyệt đối không làm khi nghi dịch?",
  "dung": "Bán chạy, mổ thịt, vứt xác ra kênh mương",
  "sai": [
   "Phun sát trùng hằng ngày, rắc vôi lối đi",
   "Cách ly ô có heo bệnh, dừng nhập heo mới",
   "Báo thú y địa phương, hạn chế người ra vào"
  ]
 },
 {
  "ma": "L13",
  "de": "Dấu hiệu ngoài da và mắt?",
  "dung": "Xuất huyết lấm tấm như muỗi đốt, dử dính mí",
  "sai": [
   "Mụn nước ở mõm, kẽ móng, vành móng, chảy dãi",
   "Dấu đỏ hình vuông nổi gờ, sờ thấy cộm, nóng",
   "Mí mắt sưng húp, kêu khàn, da vẫn bình thường"
  ]
 },
 {
  "ma": "L13",
  "de": "Khách hỏi mua kháng sinh trị dịch tả. Trả lời đúng?",
  "dung": "Kháng sinh không chữa virus; tư vấn sát trùng, cách ly, vắc xin cho đàn chưa bệnh, báo thú y",
  "sai": [
   "Bán loại kháng sinh mạnh nhất đang có; dặn uống gấp đôi liều trong 5 ngày cho dứt bệnh",
   "Bán men tiêu hoá và thuốc bổ; heo ăn lại được là bệnh dịch tả sẽ tự khỏi, không cần tiêm",
   "Bảo khách bán nhanh cả đàn trong hôm nay để đỡ lỗ; sau đó để trống chuồng vài hôm là được"
  ]
 },
 {
  "ma": "L14",
  "de": "Vị trí mụn nước?",
  "dung": "Mõm, lưỡi, kẽ móng, vành móng, núm vú",
  "sai": [
   "Mông, đùi sau, dọc hai bên sống lưng",
   "Phổi, màng phổi, xoang ngực, tim",
   "Hạch bẹn, hạch cổ, mí mắt, gốc tai"
  ]
 },
 {
  "ma": "L14",
  "de": "Sản phẩm công ty có ghi F.M.D trên nhãn?",
  "dung": "BENCID 100 (sát trùng)",
  "sai": [
   "GENTADOX (kháng sinh)",
   "NUTRIMAX (dinh dưỡng)",
   "ALLZYME (men tiêu hoá)"
  ]
 },
 {
  "ma": "L14",
  "de": "Khách: \"3 con bỏ ăn, chảy dãi, móng loét\". Việc đúng?",
  "dung": "Chuyển bác sĩ thú y, nhắc cách ly, sát trùng, báo thú y địa phương",
  "sai": [
   "Bán kháng sinh trộn cám cho cả đàn, dặn 5 ngày sau gọi lại",
   "Khuyên bán chạy 3 con bệnh, đàn còn lại nuôi như bình thường",
   "Bảo khách rửa móng bằng nước muối rồi chờ, không cần báo ai"
  ]
 },
 {
  "ma": "L15",
  "de": "Heo nổi mẩn đỏ, bỏ ăn: câu phải hỏi trước theo tài liệu?",
  "dung": "Mới đây có phun thuốc muỗi không",
  "sai": [
   "Heo nhà mình đang ăn cám của hãng nào",
   "Bao giờ nhà mình định xuất bán lứa này",
   "Con nái này đã đẻ tới lứa thứ mấy rồi"
  ]
 },
 {
  "ma": "L15",
  "de": "Nái chửa 1 tháng nổi ban đen ở mông, ăn bình thường. Tư vấn theo tài liệu?",
  "dung": "Bổ sung điện giải, vitamin C; theo dõi, có sốt hoặc bỏ ăn thì chuyển bác sĩ",
  "sai": [
   "Bán kháng sinh liều cao dùng ngay 5 ngày; ban vẫn còn thì đổi sang loại khác mạnh hơn",
   "Khuyên loại thải nái luôn; ban đen ở mông chắc chắn là dịch tả, để lại sẽ lây cả đàn",
   "Bảo khách không cần theo dõi gì; nái chửa nổi ban là bình thường, sốt cũng không sao"
  ]
 },
 {
  "ma": "L16",
  "de": "MMA là viết tắt của?",
  "dung": "Mastitis, Metritis, Agalactia (viêm vú, viêm tử cung, mất sữa)",
  "sai": [
   "Mycoplasma, Myositis, Anemia (suyễn, viêm cơ, thiếu máu)",
   "Mucus, Malnutrition, Abortion (dịch nhầy, suy dinh dưỡng, sảy thai)",
   "Mastitis, Mycotoxin, Arthritis (viêm vú, độc tố nấm, viêm khớp)"
  ]
 },
 {
  "ma": "L16",
  "de": "Dấu hiệu sớm nhất thường thấy ở đâu?",
  "dung": "Ở đàn con: kêu đói, bụng lép, tranh vú",
  "sai": [
   "Ở móng nái: nứt móng, đau, lười đứng",
   "Ở máng uống: nái uống gấp đôi mọi ngày",
   "Ở nước tiểu: màu vàng sậm, mùi khai"
  ]
 },
 {
  "ma": "L16",
  "de": "Sản phẩm có công dụng liên quan tiết sữa, phục hồi nái trên nhãn?",
  "dung": "CANXI KHOÁNG, AN THAI BỔ NÁI, BỔ ĐẬM ĐẶC, Bio-Nano Growth",
  "sai": [
   "GENTADOX, FLODOXY, MONOCOX, OXYTETRA 50, DOXY TYLO",
   "BENCID 100, GOOD KILL, SUPER BIO-100, ALLZYME, MONOCOX",
   "BOGARU, DETOX POWER, GENTADOX MAX, GLUCAN IMMUNO"
  ]
 },
 {
  "ma": "N2",
  "de": "Bệnh virus phòng bằng gì là chính?",
  "dung": "Vắc xin, sát trùng, nâng đề kháng",
  "sai": [
   "Kháng sinh liều cao, dùng định kỳ",
   "Men tiêu hoá, trộn cám hằng ngày",
   "Giải độc gan, uống theo từng đợt"
  ]
 },
 {
  "ma": "N2",
  "de": "Vì sao không bỏ dở kháng sinh khi con vật vừa đỡ?",
  "dung": "Vì vi khuẩn còn sót sẽ lờn thuốc và bệnh quay lại",
  "sai": [
   "Vì thuốc còn thừa để lâu sẽ hỏng, bỏ đi thì phí",
   "Vì dừng sớm con vật sẽ biếng ăn và chậm lớn hẳn",
   "Vì nhãn bắt buộc phải dùng hết cả hộp mới được dừng"
  ]
 },
 {
  "ma": "N4",
  "de": "Khách: \"lợn sốt, tai tím, chết 3 con từ hôm qua\". Việc đúng?",
  "dung": "Đèn đỏ: chuyển bác sĩ ngay, dặn không bán chạy, sát trùng, cách ly",
  "sai": [
   "Đèn vàng: bán kháng sinh liều cao nhất, dặn 3 ngày nữa gọi lại báo",
   "Đèn xanh: bảo khách theo dõi thêm vài ngày, chưa cần làm gì vội",
   "Đèn đỏ: khuyên bán gấp đàn còn lại trong hôm nay để đỡ thiệt hại"
  ]
 },
 {
  "ma": "SP01",
  "de": "Khách còn 10 ngày nữa xuất chuồng heo, muốn dùng GENTADOX. Nói gì?",
  "dung": "Nhãn ghi ngưng 14 ngày, không kịp; chuyển bác sĩ tư vấn phương án khác",
  "sai": [
   "Dùng được bình thường; ngưng thuốc 3 ngày trước khi bán là đủ an toàn",
   "Dùng nửa liều nhãn; liều thấp thì không cần ngưng thuốc trước khi bán",
   "Cứ dùng đủ liều rồi bán đúng ngày; thuốc bột không để lại tồn dư đâu"
  ]
 },
 {
  "ma": "SP02",
  "de": "GENTADOX MAX khác GENTADOX chủ yếu ở?",
  "dung": "Gentamicin 100 mg/g thay vì 20 mg/g",
  "sai": [
   "Có thêm Florfenicol 40 mg/g để trị hô hấp",
   "Là dạng nước pha uống, không phải dạng bột",
   "Không còn Doxycycline, chỉ có Gentamicin"
  ]
 },
 {
  "ma": "SP02",
  "de": "Vi khuẩn có tên trên nhãn?",
  "dung": "E. coli, Salmonella, Mycoplasma, Pasteurella, Haemophilus",
  "sai": [
   "Virus tai xanh, virus dịch tả, virus Newcastle, virus circo",
   "Cầu trùng, giun đũa, giun kim, sán lá gan, ghẻ",
   "Nấm mốc, Aflatoxin, Candida, Aspergillus, độc tố"
  ]
 },
 {
  "ma": "SP06",
  "de": "Công dụng có trên nhãn?",
  "dung": "E. coli, Salmonella, Coryza, cầu trùng",
  "sai": [
   "Tai xanh, dịch tả lợn, lở mồm long móng",
   "Giải độc gan thận, phục hồi sau ốm",
   "Vỗ béo, tăng trọng, kích thích thèm ăn"
  ]
 },
 {
  "ma": "SP06",
  "de": "Khách hỏi ngưng thuốc MONOCOX bao lâu trước khi bán. Trả lời?",
  "dung": "Tài liệu công ty chưa ghi, em hỏi bác sĩ thú y rồi báo lại",
  "sai": [
   "Thuốc này không cần ngưng, anh chị bán lúc nào cũng được ạ",
   "Chắc chắn là 3 ngày, thuốc trị cầu trùng nào cũng như nhau",
   "Chắc chắn là 21 ngày, cứ lấy theo thuốc lâu nhất cho an toàn"
  ]
 },
 {
  "ma": "SP10",
  "de": "Thành phần có trên nhãn?",
  "dung": "Vitamin A, D3, E, nhóm B, lysine, methionine, Bacillus, kẽm",
  "sai": [
   "Gentamicin, Doxycycline, Tylosin, Florfenicol, Bromhexine",
   "Sorbitol, cao Actiso, Silymarin, Betaine, Inositol",
   "Sulfadimethoxine, Trimethoprim, Diclazuril, vitamin K3"
  ]
 },
 {
  "ma": "SP11",
  "de": "Tình huống tab Bệnh có dùng Growth?",
  "dung": "Heo còi teo lườn, sau tiêu chảy, sau dùng kháng sinh",
  "sai": [
   "Heo sốt cao, co giật, nằm nghiêng bơi chèo",
   "Chuồng vừa xuất bán, cần sát trùng để trống",
   "Gà bị cầu trùng, phân ra máu tươi, mào nhợt"
  ]
 },
 {
  "ma": "SP13",
  "de": "Thời điểm nên tư vấn?",
  "dung": "Sau tiêm vắc xin, giao mùa, chuyển chuồng, vùng có dịch",
  "sai": [
   "Khi heo đang co giật, bơi chèo, sốt cao không ăn uống",
   "Chỉ khi vật nuôi đã chết nhiều, các cách khác đều hết",
   "Dùng thay hẳn cho vắc xin, để khỏi phải tiêm phòng"
  ]
 },
 {
  "ma": "SP14",
  "de": "Trời nắng gắt, gà thở há mỏ. Tư vấn gì?",
  "dung": "Pha GLUCO K C 1 g/lít nước mát, thông thoáng chuồng",
  "sai": [
   "Tăng cám buổi trưa cho gà đủ sức chống lại nắng nóng",
   "Che kín bốn phía chuồng để nắng nóng không lọt vào",
   "Trộn kháng sinh vào cám 5 ngày để phòng bệnh trước"
  ]
 },
 {
  "ma": "SP15",
  "de": "Đối tượng nên tư vấn?",
  "dung": "Nái quanh đẻ, gà đẻ vỏ trứng mỏng, heo yếu chân",
  "sai": [
   "Heo sốt cao, tai tím, chết nhanh trong vài ngày",
   "Gà bị cầu trùng, phân lẫn máu, mào nhợt nhạt",
   "Chuồng nhiều ruồi muỗi, nền ẩm, có mùi khai"
  ]
 },
 {
  "ma": "SP20",
  "de": "Nơi không được dùng?",
  "dung": "Khu nuôi tằm, nhộng ong; nguồn nước có cá; nước sinh hoạt",
  "sai": [
   "Chuồng để trống giữa hai lứa; hố phân, hố rác quanh trại",
   "Quanh hố ủ phân, đống rác; tường ngoài của nhà kho cám",
   "Hành lang chuồng; tường ngoài, khe cửa, chỗ ruồi hay đậu"
  ]
 }
]
```
