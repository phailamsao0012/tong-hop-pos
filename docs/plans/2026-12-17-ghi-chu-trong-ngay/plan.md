# Plan: ghi chú (cuộc gọi) CSKH trong ngày về web đủ trong 30 phút

> Anh chốt 17/12: chu kỳ **30 phút** (`NOTES_BY_STAFF_EVERY_MIN=30`), trần riêng 100 lượt/giờ/POS, gặp 429 giãn 30→60 phút.

Ngày 17/12/2026. Lập: Claude (Đầu não). Làm: Tổ web tổng. Duyệt: anh Vũ.

## 1. Lỗi

- Trang Cuộc gọi, cột "1 ngày", xem ban ngày thấy thiếu khoảng 2/3 ghi chú. Ví dụ 17/12 lúc 15h50, một nhân viên CSKH có 61 ghi chú trên Pancake, web chỉ có 18.
- Ngày cũ thì khớp sau khi web lấy bù ban đêm. Ví dụ 15/12: web 81, Pancake 78. 16/12: 80 và 80.
- Gốc lỗi: ghi ghi chú vào khách thì Pancake **không đổi `updated_at` của khách**. Trong 61 khách của ví dụ trên, 51 khách có `updated_at` cũ hàng nghìn giờ. Bước "khách vừa đổi" (`syncCustomersRecent`) vì thế không thấy những ghi chú này. Bước canh khách CSKH (`syncCskhHotWatch` / `syncCskhWatch`, bản 4/12) không theo kịp. Vòng duyệt toàn bộ khách từ 9/12 chỉ chạy ban đêm.
- Cam kết 4/12 ("ghi chú về trong khoảng 1 giờ") **không còn đúng**. Không ai kiểm lại số trong ngày sau 9/12.

## 2. Cách sửa: hỏi Pancake theo từng nhân viên

Pancake cho lọc danh sách khách theo người được giao: `GET /shops/{shop}/customers?assigned_user_id=<id>&page_size=1000`. Mỗi khách trả kèm **toàn bộ ghi chú** (`shop_customer.notes`: người viết, giờ viết, đã xoá). Đầu não đã thử trên Pancake 17/12: 1 nhân viên CSKH giữ 1.456 khách, tốn 2 lượt gọi, ra đủ 61 ghi chú hôm nay.

Bước mới `syncNotesByStaff` (lib/pancake/customers-sync.ts), chạy trong cron, mỗi người **15 phút một lần**:
1. Danh sách người cần quét = mọi tài khoản POS thuộc bộ phận CSKH (`teamSubquery('cskh')`) còn làm việc, kèm POS của họ.
2. Mỗi lượt cron chọn những người đã quá 15 phút chưa quét, cũ nhất trước. Mỗi người gọi đủ các trang `assigned_user_id`.
3. Chỉ lấy ghi chú **viết hôm nay hoặc hôm qua (giờ VN)**, của bất kỳ người viết nào. Ghi đè / thêm vào `customer_notes` theo `id` ghi chú (không tạo trùng). Ghi chú có `removed_at` thì đánh dấu xoá như hiện nay.
4. Lưu mốc quét từng người trong `app_settings` (khoá `notes_by_staff_v1`), không thêm bảng, không migration.
5. Trần lượt gọi: tính chung vào trần hiện có của mỗi POS (`CUSTOMER_WALK_CALLS_PER_HOUR` 150/giờ). Hết trần thì để người đó sang lượt sau và ghi log.
6. Log mỗi lượt 1 dòng: `notes by staff <pos>: <số người> người, <số lượt gọi> lượt, <số ghi chú mới>`.

Giữ nguyên các bước cũ (watch, vòng duyệt đêm). Bước mới chỉ thêm, không thay.

**Ước lượt gọi (sửa 17/12 16h10 theo số PC đo):** POS Siêu Vô Gạo có 44.102 khách đang giao cho CSKH, tức ~45 lượt gọi (1.000 khách/lượt) cho 1 vòng. Quét đủ mọi người 15 phút/lần = ~180 lượt/giờ cho riêng POS này, **vượt trần 150 lượt/giờ** đang đặt (hiện đã dùng ~120 lượt/giờ cho việc khác). Các POS khác ít khách hơn nhiều.

Vì vậy:
- Chỉ chạy trong giờ làm **7h30–18h00**. Ngoài giờ để vòng đêm như cũ.
- Riêng bước này có trần riêng **200 lượt/giờ/POS** (không cộng vào trần 150 cũ). Gặp 429 từ Pancake thì tự giãn: 15 → 30 phút trong 1 giờ rồi thử lại, ghi log.
- Người có ghi chú mới trong 60 phút gần nhất được quét trước.
- Dòng đọc mỗi giờ (Siêu Vô Gạo): ~176.000 dòng khách/giờ trong giờ làm. Mức này chưa từng chạy; Pancake chưa từng trả 429 cho web (PC soát 17/12). Nếu anh muốn nhẹ hơn: 30 phút/lần = ~90 lượt/giờ, ghi chú trễ tối đa 30 phút.

## 3. Kiểm (tiêu chí xong)

1. Test trong `tests/`: tách ghi chú hôm nay/hôm qua, bỏ trùng theo id, ghi chú bị xoá, chọn người quá 15 phút, dừng khi hết trần lượt gọi.
2. `pnpm typecheck`, `pnpm test`, `pnpm lint` (không thêm lỗi mới), `pnpm build`, `pnpm build:pc`.
3. Sau khi lên web thật: Đầu não đếm trực tiếp trên Pancake 5 nhân viên CSKH ở ít nhất 2 POS. Số "1 ngày" trên web phải bằng Pancake, lệch tối đa bằng số ghi chú viết trong 15 phút gần nhất. Kiểm 3 lần trong ngày (10h, 14h, 16h30), gửi anh bảng so.
4. Đầu não thêm việc kiểm này vào kiểm hằng ngày: mỗi ngày 1 lần so 3 người ngẫu nhiên. Lệch quá 15 phút là báo anh ngay.

## 4. Lên web

Lên theo luật cũ: thư mục mới, ngoài giờ báo cáo, có đường quay lại bản đang chạy.
