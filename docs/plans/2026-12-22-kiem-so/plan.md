# Sửa chỗ lệch số giữa web, app và Pancake (22/12/2026)

Anh Vũ chọn "Sửa cả 7" ngày 22/12/2026. File này là phần máy chủ; ba chỗ trong app do Tổ iOS sửa.

## Việc
1. **Đối chiếu đơn mỗi đêm** (`lib/pancake/doi-chieu-don.ts`, 22h30–05h30): đọc lại đơn theo ngày tạo, 35 ngày gần nhất, từng POS.
   - Đơn Pancake có mà web thiếu hoặc cũ: ghi lại như lượt đồng bộ thường.
   - Đơn web còn đếm mà danh sách ngày đó không có: hỏi thẳng Pancake từng đơn. Không còn thì chuyển sang "Đã xóa" (mã 7), web thôi đếm. Không xoá dòng nào.
   - Danh sách đọc thiếu, Pancake lỗi hoặc trả lời không rõ thì không đụng tới đơn. Tối đa 100 đơn/đêm/POS.
   - Sổ hoàn tác: `app_settings` khoá `doi_chieu_don_v1`, mục `hidden` (mã đơn, trạng thái cũ, giờ đổi). Trạng thái cũ đặt lại được bằng tay; Pancake trả lại đơn thì web tự đếm lại.
2. **Ghi chú CSKH ban ngày** (`syncNotesByStaff`): trần 100 lượt/giờ/POS và cách giãn khi gặp 429 giữ nguyên.
   - Quét thêm người ngoài CSKH đang giữ khách mà CSKH hay ghi chú, mỗi 60 phút.
   - Người vừa có ghi chú mới được quét 15 phút/lần khi còn dư lượt sau khi đủ vòng 30 phút của mọi người.
   - Bị cắt giữa chừng thì lượt sau đọc tiếp từ trang đang dở.
3. **`/api/app/van-don-s3`**: đọc tên hãng vận chuyển một lần cho mỗi đơn thay vì nhiều câu mở lại JSON gốc; nhớ tên hãng theo `fetched_at`. Dạng JSON trả về không đổi.

## Chi phí
- Pancake: khoảng 60 lượt gọi/đêm/POS cho việc 1 (POS nhiều đơn hơn thì thêm theo số trang). Việc 2 không vượt trần cũ.
- Ghi D1: chỉ đơn có thay đổi. Web chạy trên PC (SQLite), không tính vào gói Cloudflare.

## Kiểm
- Test: `tests/doi-chieu-don.test.ts`, `tests/ghi-chu-theo-nguoi.test.ts`, `tests/van-don-s3-mot-lan.test.ts` (so với cách tính cũ).
- Sau khi lên: so lại với Pancake sáng hôm sau; đo giờ tải `/api/app/van-don-s3`.

## Quay lại
Quay về bản web trước. Đơn đã chuyển sang mã 7 đặt lại theo sổ hoàn tác.

## Bổ sung 23/12: màn Vận đơn app, lần mở đầu
- Đo sáng 23/12: lần mở đầu sau khi web khởi động quá 45 giây (bị ngắt), các lần sau 1–4 giây. Sổ nhớ tên hãng nằm trong bộ nhớ nên mất khi khởi động lại.
- Sửa: cron mỗi phút đọc sẵn tối đa 1.000 đơn từ đầu tháng, đủ rồi nghỉ 10 phút (`warmSentPartners`). Chỉ đọc, không ghi database.
- Xong khi: vài chục phút sau khi khởi động lại, lần mở đầu dưới 5 giây. Quay lại: bỏ dòng gọi trong `worker.ts`.

## Bổ sung 23/12 chiều: giữ sẵn số, trả ngay rồi tính lại ở nền
- Đo 12h38 (bản 41899b56): lần mở đầu 38,7 giây. Tên hãng đã đọc sẵn (0,6 giây); chậm vì đọc dòng thường của cả tháng lúc ổ đĩa nguội (câu lấy đơn 11,6 giây, theo dự án 4 giây) và phải xếp hàng. Cùng lúc `cskh-badge` chạy 24,6 giây.
- `giuSan` (`lib/shared/heavy-query.ts`): số dưới 60 giây trả luôn; tới 10 phút trả luôn và tính lại một lượt ở luồng nền; quá 10 phút hoặc sang ngày mới thì chờ tính. Luôn trả kèm `luc` (giờ tính).
- `/api/app/van-don-s3`: giữ phần tháng theo đúng bộ POS của người xem, quyền kiểm trước. Kỳ và chi tiết hãng nằm trong tháng thì lọc từ đó.
- Cron: đi hết tên hãng một lần thì cứ 3 phút tính sẵn bản tất cả POS.
- `cskh-badge`: giữ tối đa 30 phút, tên mục trên menu ghi "cập nhật HH:MM". Tầng cache báo cáo không nhớ bản đang cũ (`x-thp-cu`).
- Cách tính không đổi, không thêm bảng hay chỉ mục, chỉ đọc. Test: `tests/giu-san.test.ts`, `tests/van-don-s3-mot-lan.test.ts`.
- Còn chờ như cũ: người mở trước khi cron đi hết danh sách tên hãng sau khi khởi động lại; bộ POS khác "tất cả" ở lần mở đầu; kỳ ra ngoài tháng này.
- Xong khi: sau khi cron tính sẵn, lần mở đầu dưới 5 giây. Quay lại: bản web trước.

## Đề xuất 24/12: đơn Pancake từ chối cho xem

Trạng thái: đề xuất, chưa code, chờ Đầu não.

**Chuyện gì.** Đêm đối chiếu có một ít đơn web còn đếm, danh sách ngày của Pancake không có, và hỏi thẳng từng đơn thì Pancake trả "Bạn không có quyền xem đơn hàng này". Chưa biết đơn đã bị xoá hay khoá API thiếu quyền, nên web giữ nguyên đơn và đêm nào cũng hỏi lại.

**Vì sao cần xử lý.**
- Các đơn này lần nào cũng nằm trong mục "chưa rõ", che mất đơn chưa rõ mới.
- Mỗi ngày chỉ chịu tối đa 8 câu trả lời không rõ rồi thôi hỏi (`MAX_UNCLEAR`). Đơn bị từ chối chiếm chỗ thì đơn đã xoá thật của ngày đó có thể không được hỏi tới.

### Bước 0. Xem các đơn này đang ảnh hưởng số nào
Đọc D1, chỉ in số đếm và tổng tiền theo cửa hàng × trạng thái cho các mã trong mục `unclear`. Không gọi Pancake. Toàn đơn "Mới" 0 đ thì chỉ lệch số đơn, không lệch doanh thu.

### Bước 1. Phân biệt "khoá thiếu quyền" với "riêng đơn này bị từ chối"
Ngày nào có đơn bị từ chối thì hỏi thẳng thêm **một** đơn chắc chắn có trong danh sách ngày đó (đơn đối chứng), cùng khoá, cùng cửa hàng.
- Đối chứng cũng bị từ chối: khoá không đọc được từng đơn. Không tính đêm này cho đơn nào, ghi một dòng cảnh báo.
- Đối chứng xem được: khoá vẫn đủ quyền, việc từ chối là của riêng đơn đó. Tính một đêm.
- Ngày không có đơn nào trong danh sách để đối chứng: không tính đêm.

Kết quả này vẫn chưa chứng minh đơn đã xoá: Pancake có thể giấu riêng một số đơn với khoá này.

### Bước 2. Sổ riêng `refused` trong `doi_chieu_don_v1`
Mỗi dòng: mã, cửa hàng, ngày, trạng thái, đêm đầu, đêm gần nhất, số đêm.
- Chỉ tính đêm khi đủ cả ba: đúng câu từ chối quyền, danh sách ngày đủ (`complete`), đối chứng xem được. Lỗi mạng, quá tải hay câu trả lời khác không cộng cũng không xoá số đêm.
- Đơn hiện lại trong danh sách, hoặc hỏi thẳng ra đơn: bỏ khỏi sổ, ghi đơn như thường. Trả 404 hoặc "thành công mà không có đơn": theo đường ẩn đơn đã xoá đang có.
- Đủ **3 đêm** thì gắn nhãn "Pancake từ chối": không nằm trong `unclear`, không tính là lệch, không chiếm chỗ của `MAX_UNCLEAR`.
- Đã gắn nhãn thì 7 đêm mới hỏi lại một lần, tới khi đơn ra khỏi khoảng 35 ngày. Sổ giữ tối đa 500 dòng.

### Bước 3. Đơn đã gắn nhãn có còn được đếm không
**Đề xuất: vẫn đếm như cũ**, chỉ tách nhãn. Không đơn nào tự đổi trạng thái vì bị từ chối. Bước 0 cho thấy có đơn mang tiền thì đưa danh sách mã để người có tài khoản quản lý mở vài đơn trên Pancake.
Khi đã xác nhận là đơn xoá thì chuyển sang mã 7 qua sổ `hidden` như hiện nay (đặt lại được). Bước này đổi số trên web nên cần được duyệt riêng.

### Chi phí
- Pancake: thêm một lượt cho mỗi ngày có đơn bị từ chối, trong lúc đơn chưa đủ 3 đêm; sau đó ít lượt hơn bây giờ vì 7 đêm mới hỏi lại. Vẫn nằm trong hạn mức và khung giờ của bước đối chiếu.
- D1: không thêm bảng, thêm vài chục dòng trong một ô cài đặt.

### Bài kiểm
Đối chứng cũng bị từ chối thì không cộng đêm; 2 đêm chưa gắn, 3 đêm gắn; đêm lỗi mạng xen giữa không làm mất số đêm; đơn hiện lại thì ra khỏi sổ; đơn gắn nhãn không chiếm `MAX_UNCLEAR`; không đơn nào đổi trạng thái; sổ cũ chưa có `refused` vẫn đọc được.

### Quay lại
Bỏ bản code là web chạy như cũ; ô `refused` thừa không ai đọc.

### Chốt với Đầu não 24/12 (làm ở đợt sau, chưa code)
- Bước 0 đã chạy, chỉ đọc: mọi đơn bị từ chối đều ở trạng thái Mới, 0 đ. Chỉ lệch số đếm đơn, không lệch doanh thu.
- Bảng lệch vẫn hiện một dòng nhỏ "N đơn Pancake từ chối, không tính".
- Pancake trả lời đơn bình thường trở lại thì tự gỡ nhãn.
- Không xoá đơn nào trong database.
