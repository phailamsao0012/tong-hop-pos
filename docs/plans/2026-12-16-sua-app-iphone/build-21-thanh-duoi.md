# Build 21: thanh dưới 7 mục, tách Sale khỏi CSKH, thẻ báo cáo bấm được

Anh Vũ chọn 22/12/2026 16h01: **Kiểu 2: 7 mục** và **Sửa cả 7** (phần app là 3 mục ở phần B).
Nền: `codex/ios-app-lan-8` d4b3eac3 (Build 20). Nhánh làm: `codex/ios-app-lan-9`. Build 21, bản 1.0.0.

Lời anh Vũ (15h44): "thanh ở dưới là vẫn tổng quan, cskh, tin nhắn, sale, khác / hoặc có kiểu khác mà thêm được vận đơn với mkt… có cách nào để cho hàng thành 1 hàng liền mạch, ấn vào đâu nổi lên đấy, cho nó tiện tiện, đẹp đẹp, chớ hiện tại xấu quá trời".

Mẫu bấm thử: https://claude.ai/artifact/QpoJ2VJkQdjTtaxdvT7KKe (điện thoại bên phải). Số trong mẫu là số ảo.

## A. Thanh dưới

| Mã | Làm gì | Xong khi |
| --- | --- | --- |
| T1 | 7 mục, đúng thứ tự: Tổng quan, Sale, CSKH, MKT, Vận đơn, Tin nhắn, Khác. "Thêm" đổi tên thành "Khác". | Đủ 7 mục trên iPhone 17 Pro Max và iPhone SE, chữ không cắt, không xuống dòng |
| T2 | Tự vẽ thanh, không dùng thanh của `TabView` (quá 5 mục iPhone sẽ dồn vào "More"). Một dải liền sát hai mép và sát đáy máy. | Không còn thanh hệ thống, không có khe hở quanh thanh |
| T3 | Mục đang chọn nằm trong vòng tròn xanh nổi lên, mép thanh cong lên ôm vòng tròn. Đổi mục thì vòng tròn trượt sang, có nhún nhẹ. | Giống mẫu ở cả nền sáng và nền tối; quay phim 60 hình/giây không giật |
| T4 | Màu: nền sáng vòng tròn #186932, hình trong vòng trắng; nền tối vòng tròn #7dbe34, hình trong vòng xanh đen. Mục khác màu xám sẵn có (`Palette.muted`). | Đo màu trên ảnh chụp |
| T5 | Bật Giảm chuyển động thì đổi ngay, không trượt. | Thử trong Cài đặt |
| T6 | Ô bấm mỗi mục cao từ 44pt, chiếm hết bề ngang phần của mục. Có tên cho VoiceOver, đọc được mục đang chọn và số tin chưa đọc. Chữ thanh không phóng to theo cỡ chữ máy; nhấn giữ thì hiện tên to (`accessibilityShowsLargeContentViewer`). | Bật VoiceOver đi hết 7 mục |
| T7 | Người không có quyền bộ phận nào thì không thấy mục đó, các mục còn lại giãn đều. Dùng đúng quyền đang có cho trang bộ phận, không thêm quyền mới. | Tài khoản CSKH, Sale, MKT, Vận đơn, chủ hệ thống: mỗi loại 1 ảnh |
| T8 | Sale và MKT mở thẳng trang bộ phận đã có (`Route.dept(.sale)`, `Route.dept(.mkt)`) làm trang gốc. Mỗi mục có đường đi riêng, bấm lại mục đang mở thì về đầu trang. | Vào sâu 2 trang ở Sale, sang CSKH rồi quay lại vẫn ở trang cũ; bấm lại Sale thì về đầu |
| T9 | Số tin chưa đọc vẫn ở Tin nhắn. Mở bàn phím trong chat thì thanh ẩn, không che ô gõ. Trong phòng chat thì giữ cách ẩn/hiện như Build 20. | Gõ tin ở phòng chat, ô gõ không bị che |
| T10 | Đường dẫn cũ `megatech://` và bấm thông báo vẫn mở đúng chỗ. Thêm `megatech://sale` và `megatech://mkt`. Nhớ tab lần trước vẫn chạy, máy đang lưu tab cũ mở lên không lỗi. | Bảng thử từng đường dẫn |
| T11 | Nội dung cuộn được hết, dòng cuối không nằm dưới thanh. | Cuộn đáy 7 trang |

## B. Số trên app

| Mã | Làm gì | Xong khi |
| --- | --- | --- |
| S1 | Ô đầu trang Tổng quan (`Home.swift`, `inDayHeroCard`) đang cộng Sale với CSKH. Tách thành 2 ô cạnh nhau: Doanh thu Sale, Doanh thu CSKH, mỗi ô có số đơn chốt. | Không còn chỗ nào trên app cộng Sale với CSKH thành một số |
| S2 | "% so hôm qua" phải lấy hôm nay và hôm qua từ cùng một nguồn, cắt cùng giờ. Máy chủ không có số hôm qua cắt cùng giờ thì bỏ dòng %. | Ghi rõ nguồn của 2 số trong báo cáo |
| S3 | Bảng cuộc gọi: nhận chủ hệ thống theo quyền của tài khoản, không so mã nhân viên viết cứng trong code. Sửa hết các chỗ dùng chung (`activeCallerCount`, `mergedStaff`, `CskhHubView`, `CskhViews`). | Tìm trong code không còn mã nhân viên viết cứng ngoài số ảo |

Vận đơn tải chậm sửa ở máy chủ, app không phải đổi.

## E. Bot báo cáo và thẻ số bấm được (thêm 22/12/2026, 17h36–17h44)

Lời anh Vũ:

- 17h36: "Phần trắng chưa bao khớp với tin nhắn, chữ bị dính trên, không xem hết được, ngoài ra gửi tin riêng từng tổ không gửi chung… muốn chia thành nhiều con bot, như bot thông báo sale riêng, cskh riêng, vận đơn riêng".
- 17h38: "Mỗi con báo cáo 1 loại".
- 17h44: "báo cáo giờ t không muốn là ảnh, muốn là những thông tin có sự liên kết, có thể tương tác, ấn vào là ra thông tin chi tiết, có thể chuyển tiếp cho nhân sự khác các thứ".

Mẫu bấm thử: https://claude.ai/artifact/UibwYV7aumn94ei6aHarYk. Dữ liệu mẫu (số ảo, đúng dạng máy chủ gửi): [mau-the-bao-cao.json](mau-the-bao-cao.json), 5 thẻ. Thêm 23/12: báo cáo từng team và báo cáo tự chọn cũng là thẻ, cùng kiểu dữ liệu, 6 thẻ mẫu ở [mau-the-team.json](mau-the-team.json). App không cần nhánh vẽ riêng, chỉ cần vẽ đúng cả 11 thẻ.
Máy chủ: nhánh `claude/nhieu-bot-2212` (kiểu dữ liệu ở `lib/chat/the-bao-cao.ts`, `lib/chat/bot.ts`). App chỉ đọc, không tính lại số.

**Máy chủ gửi gì**

- Phòng (`Room`) có thêm `bot`: `tong`, `sale`, `cskh`, `mkt`, `vandon`, `viec`, `hop`, `canh-bao` hoặc `he-thong`. Phòng thường không có trường này. `kind` vẫn là `rieng`.
- Tin thẻ vẫn là `kind: "zbs"`. `payload` có đủ các trường cũ (tối đa 5 dòng) và thêm:
  - `baoCao`: `{v:1, loai, ngay:"2026-10-16", tieuDe, phu, muc:[…], ghiChu?, nut:[{ten, den}]}`.
  - `chuyenTu`: `{ten, luc}`, chỉ có ở thẻ được chuyển tiếp.
- Mỗi mục có `id`, `ten`, `kieu`:
  - `o`: các ô số `{nhan, so, lech?, sac?, phu?, do?, den?}`. Ô đầu tiên to hết bề ngang.
  - `dong`: các dòng `{ten, so?, phu?, lech?, sac?, chip?:{t, xau?}, den?}`, kèm `hien` (số dòng hiện sẵn) và `ghiChu`.
  - `chu-y`: các dòng `{t, den?}`.
  - `sac`: `tot` xanh, `xau` đỏ. `do: true` hoặc `chip.xau` là đỏ cảnh báo.
- `den` là đường dẫn trong app: `app://<trang>?period=…&ngay=…&…`. `period` là `today`, `yesterday` hoặc `month`.
- Chuyển tiếp: `POST /api/phong/<phòng nhận>/chuyen-tiep` với `{msgId, clientId, muc?: [id…], text?}`. Trả `{message, loiNhan?}`. Thiếu `muc` là gửi cả thẻ. `clientId` bắt buộc, gửi lại cùng mã thì không nhân đôi.

| Mã | Làm gì | Xong khi |
| --- | --- | --- |
| C1 | Phòng có `bot`: hình tròn riêng cho từng bot (biểu tượng nét, một màu xanh như mẫu), tên lấy từ máy chủ, dòng phụ "Báo cáo tự động". Không có ô nhập, không có nút gọi. Bỏ chữ "Official Account", "Tài khoản OA nội bộ". | 8 bot hiện đủ trong danh sách, mỗi bot một hình; không bot nào còn ô nhập hay nút gọi |
| C2 | Có `payload.baoCao` thì vẽ thẻ đủ mục như mẫu, rộng gần hết màn, không cắt chữ. Không có thì vẽ thẻ 5 dòng như Build 20. Trường lạ thì bỏ qua, không lỗi. | 5 thẻ trong tệp mẫu vẽ đủ mọi mục; thẻ cũ vẫn hiện |
| C3 | Mục có `hien`: hiện bấy nhiêu dòng, dưới có "Xem hết N dòng". Bấm thì mở ra tại chỗ, thẻ không nhảy lên đầu. | Thử thẻ Sale và CSKH |
| C4 | Ô hoặc dòng có `den` thì bấm được, có mũi tên, ô bấm cao từ 44pt. Không có `den` thì không có mũi tên. | Bấm hết các dòng trong 5 thẻ, dòng nào cũng mở đúng |
| C5 | Bộ mở đường dẫn (`ZbsActionRouter`) đọc thêm `ngay`. Có `ngay` thì `today`/`yesterday` là đúng ngày đó, `month` là từ ngày 1 của tháng đó tới `ngay`. Mở thẻ của hôm trước vẫn ra số của hôm trước. | Mở thẻ mẫu ngày 16/10, trang chi tiết ghi 16/10 |
| C6 | Trang cho từng `den`: `tong-quan`, `sale`, `cskh`, `mkt`, `van-don` mở trang bộ phận, giữ `pos`. `sale-team` (`team`, `dept`) mở bảng từng nhân viên của bộ phận `dept`, lọc đúng team: dùng `StaffTableBlock` với `hrTeam` có `id = team` (máy chủ nhận `hrTeam=<team>`, cả mã `wt_…`), tên team lấy từ dòng vừa bấm; bấm từ ô số của thẻ team thì lấy phần trước dấu hai chấm của `tieuDe`. `sale-team` và `nhan-vien` có thêm `pos` khi báo cáo chỉ tính một POS, có thì lọc đúng POS đó. `nhan-vien` (`id`, `dept`) mở hồ sơ nhân viên (`StaffDetailQuery`, `sellerId = id`). `don` (`group`, `basis`, `team`) mở danh sách đơn (`OrderQuery`), nhóm mới `di`, `di-hoan`, `di-huy` đặt tên "Đơn đi", "Đơn hoàn", "Đơn hủy". `hang` (`ma`) mở chi tiết hãng (`CarrierDetailQuery`). `viec`: app chưa có trang Giao việc nên mở phòng của Bot Nhắc việc (phòng có `bot = viec`); chưa có phòng đó thì hiện một câu "Xem việc quá hạn ở mục Giao việc trên web", không mở Tổng quan. Đường dẫn lạ mở Tổng quan. | Bảng thử từng `den`, ghi trang mở ra và bộ lọc |
| C7 | Mở chi tiết là đẩy thêm một trang, bấm Quay lại thì về đúng chỗ đang xem trong thẻ. Không đổi bộ lọc chung của app. Không có quyền thì hiện câu báo của máy chủ, không trống trang. | Vào 1 dòng rồi quay lại, thẻ giữ nguyên chỗ cuộn |
| C8 | Nút "Chuyển tiếp" ở chân thẻ, cạnh nút mở trang; nhấn giữ thẻ cũng có "Chuyển tiếp". Mở bảng: chọn mục (mặc định chọn hết), chọn người hoặc nhóm (tìm được tên, chọn nhiều), lời nhắn. Nút Gửi mờ khi chưa chọn người hoặc bỏ hết mục. Không gửi được vào phòng bot. | Gửi 1 mục cho tài khoản ảo khác: bên nhận chỉ thấy đúng mục đó |
| C9 | Thẻ có `chuyenTu` ghi "Chuyển tiếp từ Bot Sale" ở đầu thẻ. | Ảnh chụp bên nhận |
| C10 | Máy đang "Ẩn số tiền" thì số tiền trên thẻ cũng che, tỉ lệ và số đơn vẫn hiện. | Bật Ẩn số tiền, chụp thẻ Sale |
| C11 | VoiceOver đọc trọn từng dòng: tên, số, chênh lệch, tỉ lệ. Cỡ chữ máy lớn thì dòng cao thêm, không cắt chữ. | Thử cỡ chữ to nhất |

## F. Ảnh trong tin nhắn giống Zalo, sửa phóng to thu nhỏ (17h36, viết lại 22h03)

22h03 anh Vũ gửi phim và ảnh mẫu Zalo: "Lỗi zoom to k zoom nhỏ được, và tin nhắn không dống zalo. Zalo tin nhắn ảnh nó nnay mà". Phần này thay cho bản K1–K3 cũ, kể cả chỗ dời chữ HD xuống dưới.

![Khung ảnh bây giờ và sau khi sửa, số ảo](anh/b21-khung-anh.png)

Số đo lấy từ ảnh Zalo trên iPhone 17 Pro Max (màn rộng 440 điểm).

| Mã | Làm gì | Xong khi |
| --- | --- | --- |
| K1 | Tin chỉ có ảnh: không có khung trắng. Ảnh dọc rộng 224 điểm (51% bề ngang màn), cao theo tỉ lệ ảnh, tối đa 448 điểm (gấp 2 bề rộng). Dài hơn thì lấy từ đầu ảnh, cắt phần dưới. Ảnh ngang rộng 246 điểm. Bo góc 12, viền mảnh. Dùng chung một hàm tính cỡ cho `ChatRemoteImage.computeSize` (`ChatExtras.swift`) và `fittedPhotoSize` (`ChatRoom.swift`), bỏ nhánh `ratio < 0.5` và chiều cao tối đa 310. | Ảnh dọc, ngang, vuông, cao gấp 4 lần rộng: đúng cỡ, không thừa nền trắng, thấy dòng đầu |
| K2 | Tin có ảnh và chữ: khung rộng đúng bằng ảnh, ảnh chạm sát mép trên, trái, phải của khung, chữ nằm dưới, lề 12 điểm. Khoảng trắng bên phải hiện nay do chữ đặt `frame(maxWidth: 246)` trong khi ảnh chỉ rộng 206, và `bubbleBody` thêm lề 13 điểm quanh ảnh. | Chữ một dòng và chữ năm dòng: khung vẫn bằng bề rộng ảnh |
| K3 | Quanh ảnh: chữ "HD" ở góc trên trái, cách mép 6 điểm, cỡ 25×16, nền đen mờ; chỉ gắn cho ảnh người gửi, ảnh báo cáo của bot không gắn để không che tên báo cáo. Bên phải chỉ một nút tròn Chuyển tiếp 31 điểm, cách ảnh 13 điểm, ngang giữa ảnh; bỏ nút ba chấm (nhấn giữ ảnh vẫn ra bảng chọn). Nút tim 22 điểm đè lên góc dưới phải ảnh. Tin có ảnh và chữ cũng có hai nút này. Ảnh của người gửi (24 điểm) nằm bên trái ở đầu cụm tin, cả phòng hai người và phòng bot. | Ảnh chụp đặt cạnh mẫu: đúng chỗ từng nút |
| K4 | Xem ảnh toàn màn (`ZoomImage`): chụm hai ngón thì ảnh thu về vừa bề ngang màn, không kẹt ở cỡ to. Nguyên nhân và cách sửa ở dưới. | Bốn bước thử ở dưới đều đạt |
| K5 | Nút Lưu / Chia sẻ và nút đóng không che đầu ảnh khi ảnh ở cỡ vừa màn: lề trên = số lớn hơn giữa "canh giữa" và "mép an toàn + 56". Chạm một lần vào ảnh thì ẩn hoặc hiện hai nút. Cuối ảnh cuộn lên trên vạch Home. | Ảnh vừa khít màn và ảnh cao gấp 6 lần rộng: đọc được dòng đầu và dòng cuối |

### Vì sao không thu nhỏ được (K4)

Mở ảnh lần đầu, màn xem hiện ảnh của ô chat trước, rồi đổi sang ảnh tải đủ (`full ?? img`). Lúc đổi, `updateUIView` và `layoutSubviews` gán `iv.frame` trong khi `iv.transform` vẫn còn mức thu phóng cũ, nên khung thật của ảnh to lên theo số chia đó. Mức nhỏ nhất sau đó không còn là "vừa màn".

Khớp với phim: ảnh rộng 1080 trên màn 440 thì sai đúng 1080 ÷ 440 = 2,45 lần; đo ô "Doanh thu Sale" trên phim cũng to gấp 2,45 lần cỡ vừa màn. Đóng ra mở lại thì ảnh đủ đã có sẵn, không đổi ảnh nữa, nên thu phóng bình thường.

Cách sửa:

1. Trước khi đổi ảnh, nhớ `tiLe = zoomScale / minimumZoomScale` và điểm giữa đang xem (tính theo phần của ảnh).
2. Đặt `minimumZoomScale = 1`, `maximumZoomScale = 1`, `zoomScale = 1`, `iv.transform = .identity`, rồi mới gán ảnh mới, `iv.frame` và `contentSize`.
3. Tính lại mức vừa màn. `tiLe` lớn hơn 1,01 thì đưa về đúng mức và điểm đang xem; còn lại thì để vừa màn, đầu ảnh ở trên.
4. Bề ngang màn đổi (xoay máy, chia màn) thì tính lại mức vừa màn.

Bước thử (chạy với ảnh tải lần đầu, không chỉ ảnh đã có sẵn):

1. Mở lần đầu, đợi ảnh đủ về: ảnh vừa bề ngang màn.
2. Phóng to rồi chụm lại: về đúng vừa bề ngang, không hở nền đen bên trái, không mất mép phải.
3. Chạm đúp hai lần: to rồi về vừa màn. Đóng, mở lại, làm như cũ.
4. Phóng to trước khi ảnh đủ về: vẫn ở chỗ đang xem.

Thêm một kiểm thử tự động: tạo `FitScrollView`, đổi ảnh khi `zoomScale` khác 1 (cùng cỡ và khác cỡ), ở mức nhỏ nhất `iv.frame.width` phải bằng `bounds.width` (lệch dưới 0,5).

## C. Giữ nguyên

- Không đổi cách tính, tên số, quyền xem. App không đổi API; API mới ở phần E đã có sẵn trên máy chủ.
- Thông báo tin nhắn của Build 20 giữ nguyên.
- Không thêm thư viện.

## D. Nộp

- Debug, Release máy ảo, Release thiết bị: 0 lỗi, 0 cảnh báo. DECODE_TEST và FORMAT_TEST đạt.
- Ảnh trước và sau bằng số ảo: 7 mục nền sáng, 1 ảnh nền tối, iPhone SE, 5 loại tài khoản; 1 phim đổi mục; 5 thẻ báo cáo, 1 phim bấm dòng rồi chuyển tiếp, ảnh chụp K1–K3, K5 và 1 phim phóng to thu nhỏ K4 trên ảnh mở lần đầu.
- Báo Đầu não commit và bảng tự kiểm. Đầu não kiểm đạt mới tải lên TestFlight nội bộ. Chưa nộp App Store.
