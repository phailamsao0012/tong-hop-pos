# Voucher giấy tặng quà: phát, khoá mã, theo dõi

Anh Vũ giao ngày 24/12/2026. Trạng thái: **anh duyệt 10h30, lên web 15h16 ngày 24/12/2026** (bản `59628fff`, nhánh `claude/voucher-2412`), đã nạp đủ 300 mã. Nút quét trên app iPhone nằm ở bản 24, chưa đẩy TestFlight. Các chỗ đổi sau khi duyệt nằm ở mục 12.

Bản bấm thử (số ảo): https://claude.ai/artifact/1BaYS6kVXgVfz87ekawsar

## 1. Mục tiêu

Lời anh: "có cách nào để tung voucher và quản lý được chúng", "voucher tặng sản phẩm cho khách hàng, không phải giảm giá, tặng cho khách hàng mua đơn sau, 1 mã dùng 1 lần, voucher giấy".

Làm xong thì anh có:
- **Biết từng tờ đang ở đâu**: còn ở kho, khách nào đang giữ, đã đổi ở đơn nào, hay đã quá hạn.
- **Một mã không dùng được hai lần**: mã xuất hiện ở đơn thứ hai thì web báo ngay trong 5 phút.
- **Biết voucher có kéo khách quay lại không**: bao nhiêu khách đổi quà, tỉ lệ trên số tờ đã phát, doanh thu các đơn đó.
- **Danh sách nên gọi**: khách đang cầm voucher mà chưa mua lại, xếp theo ngày sắp hết hạn.

### Nhân viên phải làm gì
| Lúc nào | Ai | Làm gì |
|---|---|---|
| Bỏ voucher vào gói hàng | Người đóng gói | Vào trang Voucher, gõ 6 ký tự cuối của mã và số đơn, bấm "Phát tờ này". Hoặc bấm "Quét voucher" rồi quét ô QR. Không có tài khoản web thì ghi chữ **KÈM** và mã vào ô ghi chú của chính đơn đó trên Pancake, web tự hiểu là đã phát. |
| Khách mua đơn sau và đọc mã | Sale, CSKH | Ghi vào ô ghi chú của đơn trên Pancake: chữ **ĐỔI**, mã, tên quà. Không cần mở trang nào khác. |
| Có chuyện lạ | Anh hoặc người anh giao | Mở mục "Cần xem", bấm một nút cho mỗi việc. |

## 2. Không được đổi

- Doanh thu, đơn chốt, KPI, hoa hồng, tỉ lệ chốt: giữ nguyên cách tính. Dòng quà tặng hiện đã không tính vào doanh thu, giữ như vậy.
- Số lượt gọi Pancake: không thêm lượt nào. Web chỉ đọc đơn đã kéo về sẵn 5 phút một lần, và **không ghi gì lên Pancake**.
- Quyền xem của tài khoản đang có: không đổi. Trang Voucher là mục riêng trong menu, ai được tick mới thấy.
- Không thêm chỉ mục trên `raw_pos_orders`, không thêm tệp trong `drizzle/`.
- **Mã voucher là thứ đổi được quà**: danh sách mã không bao giờ nằm trong repo, commit, ảnh hay nhật ký. Repo chỉ có mã giả để chạy thử.

## 3. Hiện trạng

- Pancake có khuyến mại tặng kèm và phiếu giảm giá, nhưng tài liệu của họ không có cách tạo hàng loạt mã khác nhau, mỗi mã dùng một lần để đổi quà. Mỗi cửa hàng lại phải khai riêng. Vì vậy mã quản lý trên web mình, đúng một nơi cho mọi POS.
- `lib/pancake/sync.ts`: `orderRow` đã lưu ô ghi chú nội bộ của đơn vào cột `note`; ô ghi chú để in nằm trong JSON gốc. `itemRows` đã đánh dấu dòng quà bằng `is_bonus`. Đơn đổi ghi chú thì `orderStatements` trả về thay đổi, nên móc đọc mã đặt ngay sau chỗ đó.
- Mã đơn trong web là `<POS>:<số đơn>`; hai POS có thể trùng số đơn. `lib/shared/tim-ban-ghi.ts` đã có cách tra một số đơn ở mọi POS bằng khoá chính.
- `lib/shared/tim-ban-ghi.ts`, `shownPhone`: chủ hệ thống và giám đốc thấy đủ số điện thoại, vai khác bị che.
- Bảng tạo bằng `CREATE TABLE IF NOT EXISTS` trong `lib/` đã có tiền lệ (`lib/ops/sheet-costs.ts`, `lib/reports/san-pham-ngay.ts`).

## 4. Luật của voucher

Anh duyệt plan là duyệt luôn các luật này. Muốn khác chỗ nào thì nói số của dòng đó.

1. **Nhận mã** theo 6 ký tự cuối, không phân biệt hoa thường, có hay không có dấu gạch đều được. Ghi thiếu phần đầu vẫn nhận.
2. **Đơn nào là phát, đơn nào là đổi**: tờ đã phát ở trang Voucher thì mọi đơn khác ghi mã đó là đổi quà. Tờ chưa phát ở trang thì đọc chữ cạnh mã: "kèm" (hoặc chỉ ghi mã trơn) là đơn phát, "đổi" là đơn đổi quà. Ghi cả hai chữ, hoặc đơn trước chỉ ghi mã trơn rồi đơn sau ghi "đổi", thì vào "Cần xem" để hỏi.
3. **Đọc sai mã**: có phần đầu đúng mà 6 ký tự cuối không có trong danh sách thì vào "Cần xem". Sai đúng một ký tự thì web gợi ý mã gần nhất.
4. **Hạn dùng** tính theo ngày tạo đơn đổi quà, tới hết ngày in trên tờ. Đơn tạo sau ngày đó vào "Cần xem", cho đổi hay không là quyền anh.
5. **Một mã ở hai đơn**: đơn tạo trước được giữ, đơn sau vào "Cần xem".
6. **Đơn đổi quà bị huỷ, xoá hoặc hoàn cả đơn**: mã tự mở lại cho khách. Hoàn một phần thì mã vẫn coi là đã dùng.
7. **Đơn phát bị hoàn hoặc huỷ** (khách chưa cầm được tờ voucher): tờ đó về lại số chưa phát.
8. **Khách khác cầm mã đi đổi** (số điện thoại không trùng khách được phát): vẫn ghi nhận, vào "Cần xem" với hai nút "Cho đổi" và "Không cho". Bấm "Không cho" thì mã trả về khách cũ và web nhắc gỡ quà khỏi đơn.
9. **Có mã mà đơn chưa ghi quà**: tìm từ khoá của loại quà trong ghi chú và trong tên món 0đ. Không thấy thì báo khi đơn chưa gửi đi để còn kịp thêm. Loại quà không khai từ khoá thì không kiểm.
10. **Tờ chưa ghi là đã phát mà đơn đã ghi "đổi"**: vào "Cần xem", vì tờ đó đáng lẽ còn ở kho. Nếu thật ra là lúc phát thì bấm "Đây là lúc phát".
11. **Một đơn ghi hai mã khác nhau**: đổi được hai quà, khoá cả hai mã.
12. **Tờ mất hoặc in hỏng**: chủ hệ thống bấm "Bỏ tờ này", mã hết dùng được.
13. **Đơn đã gửi thì giữ mã**, dù ghi chú sau đó bị xoá hay sửa: quà hoặc voucher đã đi theo gói. Gõ nhầm mã thì xử lý ở "Cần xem".

## 5. Thiết kế

### `lib/voucher/`
- `bang.ts`: bốn bảng nhỏ, tạo lúc chạy.
  - `voucher_bo`: mỗi loại quà một dòng (tên bộ, từ khoá nhận ra dòng quà trong đơn, phần đầu của mã, ngày hết hạn).
  - `voucher_ma`: mỗi tờ một dòng (6 ký tự cuối, bộ, số thứ tự, đơn phát, giờ phát, ai phát, số điện thoại khách lúc phát, giờ bỏ tờ và lý do).
  - `voucher_don`: cặp (mã, đơn) cho mỗi đơn có ghi mã đó.
  - `voucher_quyet`: điều anh đã bấm ở "Cần xem" (mã, đơn, loại việc, chọn gì, ai bấm, lúc nào).
- `nhan-ma.ts`: tách mã từ ô ghi chú (hàm thuần). Chỉ nhận cụm đúng 6 ký tự đứng riêng, hoặc phần đầu của bộ + 6 ký tự; không dò bên trong từ dài để khỏi bắt nhầm.
- `trang-thai.ts`: tính trạng thái từng tờ và danh sách "Cần xem" từ bốn bảng trên cộng với đơn hiện tại (hàm thuần). **Trạng thái không cất sẵn**, nên đơn huỷ hay sửa ghi chú là trang đổi theo, không có số cũ nằm lại.
- `moc-dong-bo.ts`: gọi sau khi ghi đơn ở ba chỗ dùng `orderStatements` (lượt 5 phút, lượt kéo đơn cũ, đối chiếu đêm). Danh sách mã đọc một lần mỗi lượt. Chỉ ghi khi đơn có mã, hoặc đơn từng có mã mà nay bị xoá khỏi ghi chú. Lỗi ở đây chỉ ghi một dòng log, **không bao giờ làm hỏng lượt kéo đơn**.
- `so-lieu.ts`: các con số của trang và danh sách nên gọi.
- Công tắc `voucher_v1` trong `app_settings`: tắt là ẩn trang và ngừng đọc mã, dữ liệu giữ nguyên.

### `app/api/voucher/`
| Đường | Việc | Ai |
|---|---|---|
| `GET /api/voucher` | số tổng, "Cần xem", "Nên gọi", danh sách tờ | tài khoản có trang Voucher |
| `GET /api/voucher/kiem?q=` | tra một mã hoặc số điện thoại | như trên |
| `POST /api/voucher/phat` | gắn tờ với đơn; số đơn trùng ở nhiều POS thì trả về để chọn; sửa được trong ngày | như trên |
| `POST /api/voucher/quyet` | các nút ở "Cần xem" | chủ hệ thống, giám đốc |
| `POST /api/voucher/bo` | sửa tên bộ, ngày hết hạn, từ khoá quà; bỏ một tờ | chủ hệ thống |

Danh sách mã **chưa phát** chỉ chủ hệ thống và giám đốc xem được. Người khác chỉ tra từng mã, để không ai lấy mã trên màn hình đi đổi quà.
Mọi lần phát, quyết, bỏ tờ đều vào Nhật ký; dòng nhật ký ghi số thứ tự tờ, không ghi mã.

### Giao diện `app/voucher-view.tsx`
Đúng bản bấm thử, ba mục:
- **Quản lý**: khối xanh "khách đã quay lại mua và đổi quà" kèm thanh đã đổi, đang giữ, chưa phát; bốn ô số; mỗi loại quà một thẻ; bảng ba tab Cần xem, Nên gọi, Tất cả mã.
- **Phát cho khách**: hai ô nhập, nhận súng quét (quét xong tự nhảy ô), danh sách vừa phát có nút sửa.
- **Đổi quà**: ô "Kiểm mã trước khi hứa với khách", nhận 6 ký tự hoặc số điện thoại, kèm ba dòng hướng dẫn ghi mã trong Pancake.

Menu có mục riêng "Voucher" (khoá `voucher` trong `lib/shared/nav-structure.ts`, tên trang trong `VIEW_LABELS`). Đứng riêng một bộ phận nên mức quyền đã cấp ở các bộ phận khác không đổi.

### Mỗi con số là gì
| Chữ trên trang | Cách tính | Bấm vào thì mở |
|---|---|---|
| Chưa phát | tờ chưa gắn đơn nào, cộng tờ có đơn phát đã hoàn hoặc huỷ, trừ tờ đã bỏ | Tất cả mã, lọc "Chưa phát" |
| Khách đang giữ | đã phát, chưa đổi, chưa quá hạn | Tất cả mã, lọc "Khách đang giữ" |
| Đã đổi quà | có đơn đổi còn hiệu lực theo luật 4 tới 8 | Tất cả mã, lọc "Đã đổi" |
| Tỉ lệ quay lại | Đã đổi quà ÷ số tờ đã phát | như trên |
| Quá hạn chưa dùng | đã phát, chưa đổi, đã qua ngày hết hạn | Tất cả mã, lọc "Quá hạn" |
| Doanh thu đơn đổi voucher | tổng tiền các đơn đổi quà còn hiệu lực, cùng công thức doanh thu đơn của web (`NET` trong `lib/reports/stats.ts`), mọi POS | danh sách các đơn đó |
| Nên gọi | khách đang giữ, đơn phát đã giao được 14 ngày trở lên, xếp theo ngày còn lại | hồ sơ khách |

### Bản số ảo
`lib/demo/voucher.ts`: mã giả, khách giả, đủ mọi tình huống ở mục 4.

## 6. Các bước

| Bước | Việc | Xong khi |
|---|---|---|
| 1 | `lib/voucher/` và bài kiểm | 12 luật ở mục 4 mỗi luật có bài kiểm; cố ý làm sai từng luật thì bài phải đỏ |
| 2 | Móc vào lượt kéo đơn | Đơn không có mã: câu lệnh ghi giống hệt bản cũ từng dòng. Móc bị lỗi: lượt kéo đơn vẫn xong |
| 3 | API và quyền | Tài khoản không được tick nhận 403 ở mọi đường; vai thấp không thấy mã chưa phát và số điện thoại đủ |
| 4 | Giao diện, bản số ảo | Ảnh máy tính và điện thoại giống bản bấm thử, không kéo ngang |
| 5 | Soi độc lập, đủ bốn lệnh kiểm, đóng gói | Không còn lỗi chặn |
| 6 | PC sao lưu, lên web ngoài giờ báo cáo, nạp mã thẳng vào cơ sở dữ liệu trên PC | Số mã nạp bằng số tờ in; tra thử một mã ra đúng tờ |
| 7 | Chạy thử 5 tờ thật rồi mới phát hết | Cả 5 tờ hiện đúng khách ở "Khách đang giữ" |

Bước 1 tới 6 làm liền một mạch khi anh duyệt. Khách mua lại sớm nhất cũng sau khi nhận hàng 3 tới 5 ngày, nên trang kịp chạy trước khi có mã đầu tiên quay về.

## 7. Kiểm thử

- Bài kiểm mới: tách mã (gõ liền, có gạch, chữ thường, dính dấu câu, từ dài không bắt nhầm), 12 luật, hai POS trùng số đơn, đơn sửa ghi chú rồi xoá mã, đơn đổi huỷ rồi đơn khác dùng lại, tờ về kho rồi phát lại, ranh giới 23h59 ngày hết hạn theo giờ Việt Nam.
- So trước và sau trên cùng dữ liệu: doanh thu, đơn chốt, KPI không đổi một số nào.
- Đo lượt kéo đơn 5 phút trước và sau: không dài thêm đáng kể.
- Tệp in của nhà in: đọc lại đủ mọi QR, đối chiếu từng mã với danh sách, trước khi in.

## 8. Chi phí

- Không thêm lượt gọi Pancake, không dùng Cloudflare D1, không phần mềm trả phí.
- Cơ sở dữ liệu trên PC thêm vài trăm dòng nhỏ. Mỗi lượt kéo đơn đọc thêm một bảng vài trăm dòng.

## 9. Rủi ro và cách lùi

- **Nhân viên quên ghi mã khi đổi quà**: web không thấy, tờ đó vẫn là "Khách đang giữ". Giảm bằng cách nhắc trong danh sách "Nên gọi" (khách đã có đơn mới mà chưa ghi mã thì hiện dấu hỏi). Không chặn được hoàn toàn nếu nhân viên không ghi.
- **Kho không ghi lúc phát**: mã vẫn đổi được, chỉ mất phần biết khách nào đang giữ. Luật 10 sẽ báo từng trường hợp.
- **Web chậm 5 phút**: hai Sale nhận cùng một mã trong vòng 5 phút thì cả hai đơn đã tạo; web báo và đơn chưa gửi nên còn sửa kịp.
- **Lùi lại**: tắt công tắc `voucher_v1`, hoặc quay về bản web trước. Các bảng mới không ai khác dùng.
- **Thủ tục khuyến mại**: theo các bài tóm tắt Nghị định 239/2026/NĐ-CP (hiệu lực 26/06/2026), phiếu kèm hàng thuộc nhóm không phải thông báo Sở Công Thương. Em chưa đối chiếu văn bản gốc; kế toán nên xem cách hạch toán hàng tặng.

## 10. Việc cần anh

1. Duyệt trang như bản bấm thử.
2. Tên quà của bộ 2 và bộ 3.
3. Ngày hết hạn in trên tờ.
4. Khi có tệp in: gửi em soát toàn bộ mã và QR trước khi in.

Cả bốn việc đã xong trong ngày 24/12: tên quà và hạn theo chữ in trên tờ, đủ 300 QR và 300 mã chữ khớp danh sách gốc.

## 11. Để sau (không làm trong lần này)

- Đợt voucher kế tiếp: web tự tạo mã và xuất tệp cho nhà in.
- Dòng voucher trong báo cáo hằng ngày trên app.

## 12. Đổi sau khi duyệt (24/12/2026)

- **Nút "Quét voucher" bằng camera**, làm luôn cho web và app iPhone (anh nhắn 10h37). Web: nằm ngay trên trang Voucher, chỉ mở camera khi bấm, không gửi hình đi đâu. App iPhone gọi `GET /api/voucher/kiem` và `POST /api/voucher/phat`.
- **QR ở mặt sau, mã chữ ở mặt trước** của tờ in. QR chỉ chứa mã, không phải đường link.
- **Bộ đọc QR là ZXing** (`zxing-wasm`, miễn phí, tệp wasm nằm trên web mình). Bộ jsQR thử trước đó không đọc được khi hình có nhiễu. Android có sẵn bộ đọc của máy thì dùng bộ đó. Không có camera thì chụp ảnh, hoặc gõ 6 ký tự.
- **"KÈM" và "ĐỔI" thay cho dòng quà**: đơn trên Pancake gần như không có dòng quà, nên luật 2, 9, 10 đọc chữ trong ghi chú.
- **Nhân viên chỉ thấy 3 ký tự cuối** của mọi tờ. Tài khoản giới hạn theo Sale hoặc CSKH không thấy khách và tiền trên trang này; tài khoản của kho phải là "Tất cả bộ phận".
- **Nạp mã** bằng `scripts/pc/nap-ma-voucher.mjs` trên PC, từ một tệp nằm ngoài repo. Lệnh có dấu kiểm SHA-256, chép sai một ký tự là dừng, không in mã ra màn hình, không ghi đè tờ đã có.

### Sửa sau vòng soi độc lập (24/12, commit `c5626244` trên `claude/voucher-2412`)

- **Đọc mã rộng hơn**: nhận mã dính liền chữ khác ("ĐỔI7K4MPA", "7K4MPAx1"), bộ gõ Telex/VNI đổi chữ hoặc dời dấu thanh. Cách nào cũng chỉ nhận khi ra đúng một mã có thật. "Không đổi", "chưa dùng" không tính là đổi quà. "ĐỔI A và B" tính cho cả hai mã.
- **Đơn tạo sau đơn đã đổi quà không bao giờ thành đơn phát.** Hai đơn cùng ghi "kèm" một mã thì hỏi, không tự khoá mã.
- **Bấm phát nhầm vào chính đơn đổi quà** (ghi chú đơn đó viết "đổi") thì hỏi; trả lời "đổi quà" là gỡ luôn chỗ phát nhầm.
- **"Giữ đơn trước", "Giữ đơn sau" nhớ đơn được giữ** (cột `giu` của `voucher_quyet`). Đơn được giữ mà huỷ hoặc hoàn thì đơn từng bị bỏ được xét lại, không để một đơn thứ ba dùng mã mà web im lặng.
- **Phát vào đơn cũ quá 30 ngày thì hỏi lại**, vì đơn mới của gói có khi chưa kịp về web. Tờ rách đã bỏ thì đơn đó nhận được tờ thay.
- **Chống dò mã**: tài khoản chỉ thấy 3 ký tự cuối, gõ sai 20 lần trong 10 phút hoặc 60 lần trong ngày thì phải chờ. Đếm trong bộ nhớ, khởi động lại web là về 0. Các tài khoản này không được web gợi ý "gần giống mã có thật".
- **Bảng gom ghi chú của báo cáo Vận đơn che mã** (còn 3 ký tự cuối). Ghi chú của từng đơn ở các báo cáo khác vẫn hiện nguyên, vì nhân viên đọc được đúng ghi chú đó trên Pancake.
- **Không làm**: hỏi lại khi đơn ghi "kèm" mà có tên quà. Đơn đầu tiên của khách hay được tặng sẵn quà, hỏi thì ra quá nhiều câu thừa.
- **Bài kiểm**: 53 lên 77 bài, có bài mô phỏng 4.000 mã bấm nút ngẫu nhiên. Ngoài repo: thử mọi trạng thái của 3 đơn cùng một mã (38.113 tình huống), không còn chỗ nào tặng quà hai lần mà web không hỏi.

### Sửa sau vòng soi thứ hai và thứ ba (24/12, commit `4043f179` và `59628fff`)

- **Câu đã bấm ở "Cần xem" là trả lời cho ghi chú lúc đó.** Ghi chú đổi nghĩa ("KÈM" thành "ĐỔI", "chưa đổi" thành "ĐỔI") thì web hỏi lại. Màn hình mở sẵn từ trước mà câu hỏi đã khác thì nút đó không được nhận, trang tự tải lại.
- **Bấm "Giữ đơn trước" hoặc "Giữ đơn sau" là chốt luôn đơn đó là đơn đổi quà.** Sau này đơn được giữ hoá ra là đơn phát thì đơn từng bị bỏ được xét lại, mã không tự mở. Đơn bị bỏ mà đã gửi thì web hỏi trong gói có quà không.
- **Bấm nhầm thì mở lại được mã**, có nút riêng cho chủ hệ thống và giám đốc.
- **Phát vào đơn khách đã nhận hàng thì hỏi lại**, giống đơn cũ.
- **Quét liên tục bằng súng**: các gói gửi lần lượt theo hàng, mạng chậm không lệch cặp tờ và đơn. Gói bị từ chối không nằm lại ở ô quét. Quét sót tờ hoặc số đơn thì web khoá ô, kêu và hỏi. Đổi chiều quét (đang tờ trước lại thành đơn trước) cũng bị hỏi một lần, nên kho quét theo một chiều cố định.
- **Gõ mã khi chữ đang có dấu** thì web đợi bấm Kiểm, không tự tra giữa chừng. Mỗi lần chỉ kiểm một mã; tra theo số điện thoại đếm lượt riêng.
- **Che mã thêm ở "Đơn gần đây" của trang Marketing.** Tắt công tắc `voucher_v1` vẫn che.
- **Lưu ý vận hành**: tắt rồi bật lại `voucher_v1`, hoặc nạp mã muộn, thì ghi chú viết trong lúc đó chỉ được đọc khi đơn có thay đổi hoặc tới lượt đối chiếu đêm.
- **Bài kiểm**: 100 bài riêng cho voucher, cộng một bộ mô phỏng 180.000 chuỗi thao tác ngẫu nhiên, không có chuỗi nào web tự cho quà hai lần.

### Lên web (24/12, 15h16)
- Gói `dist-59628fff.tgz`: 3 lần dựng, đủ bộ kiểm thử đạt 1.604 bài, chạy thử với đủ 300 mã trên máy tách riêng rồi mới đổi. Web ngắt 15 giây.
- Ba lượt đồng bộ đầu 42 đến 46 giây, bằng lúc trước khi đổi; không lỗi mới.
- Nạp mã bằng `scripts/pc/nap-ma-voucher.mjs`: 3 bộ, mỗi bộ 100 tờ; chạy lại lần hai không ghi gì thêm.
- Trước khi nạp đã đếm: chưa đơn nào trong ngày có ghi sẵn mã, nên không có đơn nào bị đọc sót.
- Lùi lại: đổi về bản trước, hoặc tắt riêng trang bằng cài đặt `voucher_v1` (mã đã nạp vẫn còn).

## 13. Sửa 26/12/2026: web ưu tiên nhập mã, đổi được hạn dùng

Anh nhắn 26/12/2026:
- "phần trên web ưu tiên nhập mã voucher hơn quét, ít ai quét bằng máy tính cả";
- "hỗ trợ giúp t có thể thay đổi hạn sử dụng trên app hoặc web, hạn của voucher ấy, còn trên file in cứ kệ".

Nhánh `claude/voucher-nhap-ma-2612`, commit `61a4d1e9` (làm từ `3860b0a2`). App đi kèm: `docs/plans/2026-12-26-voucher-quet-doi-han/app-ban-28.md`.

### Ô nhập mã lên làm chính (`app/voucher-view.tsx`, `app/quet-ma.tsx`)

- Đầu trang Voucher: ô "Nhập 6 ký tự cuối của mã" và nút chính "Kiểm mã" thay cho nút lớn "Quét voucher". Quét bằng camera còn một nút nhỏ cạnh đó, vẫn một chạm trên điện thoại.
- Gõ mã rồi Enter hoặc bấm "Kiểm mã": mở đúng hộp kết quả của lúc quét, nhưng không bật camera. Phát tờ cho đơn, các câu hỏi lại giữ nguyên.
- Trong hộp: "Kiểm mã khác" để gõ tiếp, "Quét bằng camera" để chuyển sang quét. Đóng hộp trên máy có chuột thì con trỏ về ô nhập mã, súng quét gõ tiếp được ngay.
- Không đổi: luật nhận mã (`duGo`, `laQrVoucher`), giới hạn dò mã, quyền xem, `GET /api/voucher/kiem`.

### Đổi hạn dùng

- Hạn dùng là cột `voucher_bo.han` (ngày theo giờ Việt Nam, tính đến hết ngày). Trạng thái của từng tờ được tính lúc đọc theo cột này, không có số tính sẵn, nên đổi hạn có hiệu lực ngay trên web và app. Chữ in trên tờ không đổi theo.
- Web: nút "Đổi hạn" trên thẻ xanh của tab Quản lý, chỉ chủ hệ thống thấy. Chọn ngày, áp cho mọi loại quà. Đổi riêng một loại quà vẫn bằng cây bút ở ô của loại quà đó.
- Ô chọn ngày hiện theo ngôn ngữ của trình duyệt (có máy là tháng/ngày/năm), nên ngay dưới ô luôn in lại "Hạn mới: đến hết ngày dd/mm/yyyy, còn N ngày". Chọn ngày đã qua hoặc sớm hơn hạn đang dùng thì có dòng nhắc trước khi lưu.
- `POST /api/voucher/bo` thêm `action: "doi_han"`: `{ "action": "doi_han", "han": "YYYY-MM-DD" }` cho mọi loại quà, thêm `"bo": <id>` cho một loại. Trả `{ "ok": true, "han": "...", "soBo": N }`. Lỗi: 400 ngày sai, 403 không phải chủ hệ thống, 404 không thấy loại quà.
- `GET /api/voucher/bo` (mới, app bản 28 dùng): `{ "bat": true, "homNay": "...", "sua": <chủ hệ thống>, "bo": [{ "id", "ten", "han", "conNgay" }] }`, hoặc `{ "bat": false }`. Không trả mã, không trả phần đầu mã. Quyền như các đường voucher khác.
- Ai đổi, từ ngày nào sang ngày nào: ghi một dòng `voucher.bo` vào Nhật ký. Không thêm bảng.

### Không đổi, chi phí, cách lùi

- Không thêm bảng, cột, chỉ mục, migration. Không đổi đồng bộ, không thêm lượt gọi Pancake.
- Mỗi lần đổi hạn ghi tối đa 3 dòng (số loại quà). `GET /api/voucher/bo` đọc 3 dòng mỗi lần app mở màn Quét voucher.
- Lùi lại: đổi web về `3860b0a2`. Hạn đã đổi nằm trong cơ sở dữ liệu nên không tự về hạn cũ; muốn về thì đổi lại bằng cây bút (bản cũ có sẵn).

### Kiểm thử

- Bài mới ở `tests/voucher-trang.test.ts` (đổi hạn cho mọi loại hoặc một loại, quyền, ngày sai, tờ tính lại ngay theo hạn mới; dữ liệu hạn dùng cho app) và `tests/voucher-duong.test.ts` (quyền của `GET bo`, dòng Nhật ký). 104 bài riêng cho voucher, đủ bộ 1.872 bài đạt.
- Chạy máy chủ thật với số ảo, máy tính và điện thoại: gõ mã ra kết quả mà không bật camera; đổi hạn rồi thẻ xanh, kết quả kiểm mã và cơ sở dữ liệu theo hạn mới; không tràn ngang.

### Đã lên

- Web thật chạy bản `61a4d1e9` từ 15h04 ngày 26/12/2026: ngắt khoảng 18 giây, ba lượt đồng bộ sau đó không có dòng lỗi mới, không gửi lặp báo cáo 15h.
- Trang hướng dẫn cho kho, Sale, CSKH đã sửa theo giao diện mới: bước 1 là gõ 6 ký tự cuối rồi bấm "Kiểm mã", quét là nút phụ.
- App bản 28 (nhánh `codex/ios-app-lan-12`): sửa phần quét và thêm thẻ "Hạn dùng voucher" có nút "Đổi hạn" cho chủ hệ thống. Phần camera chỉ thử được trên máy thật, chưa có kết quả.
- Chưa có: xác nhận của chủ hệ thống sau khi thử "Kiểm mã" và "Đổi hạn" trên số thật.
