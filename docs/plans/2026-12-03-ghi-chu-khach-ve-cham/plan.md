# Ghi chú hồ sơ khách về web chậm (Lịch sử cuộc gọi lệch Pancake trong ngày)

Ngày 3/12/2026, anh Vũ 16h32 (ảnh một nhân viên CSKH: Pancake nhiều ghi chú "3/12", web chỉ 9).

## Nguyên nhân (PC đọc DB, log, code; chỉ đọc)
- Ghi chú mới trên hồ sơ khách thường không đổi `updated_at` của khách, nên đường kéo "gần đây" bỏ qua.
- Hai đường được làm riêng để bắt ghi chú trong ngày đang hỏng lặng lẽ từ 25/11:
  - `syncCskhWatch` (lọc theo customer_ids, `lib/pancake/customers-sync.ts`): log chưa lần nào thấy ghi chú mới; nhiều khả năng Pancake trả rỗng, code coi rỗng là bình thường.
  - `loadCustomerNotes` (`lib/pancake/pancake.ts`): mọi lượt đều "0 notes"; hàng chờ vẫn xoá khách như đã lấy xong.
- Còn lại chỉ vòng duyệt toàn bộ 12 tiếng/lần, nên ghi chú trong ngày về trễ trung bình ~15 tiếng. Số ngày hôm trước khớp sau khi duyệt bù; số trong ngày thiếu ~30%.

## Cách làm
0. Làm trước, không cần gọi thử: `lib/pancake/sync.ts` `REWALK_EVERY_MS` 12 tiếng → 0 (vòng duyệt toàn bộ xong là chạy vòng mới, vẫn trong quỹ 60% mỗi lượt). Ghi chú về chậm nhất ~1–1,5 giờ (Siêu Vô Gạo ~1 giờ/vòng, POS khác 3–18 phút). Chữ "chờ vòng 12 giờ" đổi thành "tối đa khoảng 1–2 giờ". Theo dõi 1 giờ đầu: health, dòng slow, số lệnh ghi; chậm thì quay lại.
1. Bắt bệnh: PC gọi thử Pancake một lần (khoá nạp trong bộ nhớ từ `C:\thp\bi-mat\.dev.vars`, không in), cho 1 khách CSKH: `listCustomersPage(customer_ids)` và `load_customer_notes`. Chỉ ghi tên trường và số phần tử, không ghi nội dung.
2. Sửa theo kết quả:
   - `loadCustomerNotes` đọc đúng dạng trả về; trả rỗng mà khách có note_count > 0 thì coi là lỗi, giữ trong hàng chờ.
   - `syncCskhWatch` / `syncCskhNotedWatch` dùng đúng tham số lọc; lô có khách mà Pancake trả rỗng thì ghi cảnh báo.
   - Mỗi lượt ghi một dòng log "cskh watch: hỏi X khách, Pancake trả Y".
3. Quét liên tục (anh 17h04 "quét liên tục"): khách đang giao cho CSKH được hỏi lại ghi chú xoay vòng liên tục, không chờ vòng duyệt toàn bộ 12 tiếng; mục tiêu ghi chú về web trong khoảng 15 phút. Vòng duyệt toàn bộ (156k khách Siêu Vô Gạo, ~1 tiếng/vòng) giữ để bắt phần còn lại. Có giới hạn số lần gọi mỗi phút để không bị Pancake chặn (429).
4. Không đổi cách đếm cuộc gọi, không bảng mới, không migration.

## Kiểm
- Test dữ liệu giả: dạng trả về mới vẫn đọc được ghi chú; lô rỗng có cảnh báo; hàng chờ không xoá khách chưa lấy được.
- Cloud: typecheck, lint (nền 1166), test đủ, build + build:pc.
- Sau khi lên: PC so ghi chú trong ngày của nhân viên trong ảnh với Pancake sau 15–30 phút.

## Chi phí
Số lần gọi Pancake như cũ (các đường này vốn đang chạy, chỉ là đọc sai). Ghi D1 thêm đúng số ghi chú còn thiếu.

## Lên web
Gộp với đợt lịch báo cáo sếp nếu kịp; tránh 30 phút quanh 17h, 22h.

## Kết quả gọi thử (PC 3/12, chỉ tên trường) và thay đổi so với plan
- Khách Pancake có 2 mã: `id` (đang lưu ở cột customer_id) và `customer_id` (mã nguồn). `load_customer_notes` và bộ lọc `customer_ids` chỉ nhận mã nguồn; hỏi bằng `id` thì rỗng. Đây là nguyên nhân hai đường hỏng.
- Cần lưu mã nguồn: thêm cột `pos_customers.source_customer_id` (`drizzle/0055_customer_source_id.sql`, cột text cho phép trống). Máy PC không tự chạy migration nên code thêm cột lúc chạy (bỏ qua lỗi đã có cột). Plan trước ghi "không migration": đổi vì bắt buộc phải có mã này. Không bảng mới, không chỉ mục mới.
- Vòng nóng: khách CSKH có ghi chú/cập nhật trong 2 ngày, 5 lô × 100 mỗi lượt, một vòng ~7–8 phút.
- Nhánh claude/ghi-chu-lien-tuc df5ab696.
