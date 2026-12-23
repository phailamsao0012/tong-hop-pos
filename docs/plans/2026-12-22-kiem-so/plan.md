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
