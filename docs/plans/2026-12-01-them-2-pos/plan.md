# Đưa 2 cửa hàng Pancake còn thiếu vào web: MGT và HÔ HẤP - COMBO 2

## 1. Mục tiêu
Pancake có 8 cửa hàng, web mới có 6. Anh Vũ 01/12/2026: "đưa vào". Sau khi làm, 2 cửa hàng MGT và HÔ HẤP - COMBO 2 có mặt ở mọi nơi web chia theo POS: hàng nút chọn POS, Tổng quan, Sale, CSKH, Marketing, Vận đơn, KPI, Lương, báo cáo Zalo, Excel.

## 2. Không được đổi
- Số của 6 POS đang có. Tổng công ty sẽ tăng đúng bằng phần của 2 POS mới: phải báo anh trước và sau.
- Cách tính, quyền xem, luật "POS là lớp tính đầu tiên".
- Không migration (bảng `pos_shops` đã có). Không chỉ mục mới trên bảng đơn. Không đọc hay in khoá Pancake.
- MGT là cửa hàng khác với MGT - APEX đang có; không gộp.

## 3. Hiện trạng (bản đang chạy claude/len-0112)
- `pos_shops`: 6 dòng. Web dùng một khoá Pancake chung cho mọi cửa hàng (`lib/pancake/sync.ts`), mã cửa hàng ghép theo tên qua `lib/pancake/shop-map.ts`.
- Danh sách POS viết cứng 6 mục ở `lib/shared/report-model.ts`; biểu tượng ở `lib/shared/pos-icons.ts`; màu `--pos-1..6` ở `app/globals.css`.

## 4. Thiết kế
- **lib**: thêm 2 POS vào danh sách (mã `mgt`, `ho-hap-combo-2`), tên hiện đúng như Pancake. Rà mọi chỗ giả định đúng 6 POS (lưới, màu, độ rộng ảnh Zalo, hàng nút).
- **giao diện**: thêm màu `--pos-7`, `--pos-8` và 2 biểu tượng cùng kiểu viên màu đang dùng; hàng nút chọn POS vẫn một dòng ở 1366 (chật thì rút gọn tên trên nút, tên đủ khi rê chuột). Không ô thả xuống.
- **demo**: dữ liệu ảo có 8 POS. **test**: cập nhật các test đếm POS; thêm test hàng nút và tổng = cộng 8 POS.
- **Dữ liệu thật** (chỉ sau khi bản mới đã lên): gọi danh sách cửa hàng Pancake (chỉ đọc) để lấy mã 2 cửa hàng bằng khoá chung; thêm 2 dòng `pos_shops` qua hàm có sẵn; đồng bộ toàn bộ lịch sử chạy nền SAU 22h30; xong thì tính bảng tính sẵn cho riêng 2 POS mới. Nếu khoá chung không thấy 2 cửa hàng thì dừng, báo anh (cần anh cấp quyền tài khoản trên Pancake).

## 5. Các bước
1. Nhánh `claude/them-2-pos` từ đầu `claude/len-0112`: code, demo, test. Đẩy, báo.
2. Cloud kiểm: typecheck, lint không tăng, test đầy đủ, build, chụp hàng nút POS và Tổng quan ở 1366, 1920, 2560; ảnh Zalo.
3. PC build thư mục mới, lên web thật (tránh 30 phút quanh 8h, 12h, 17h, 22h). Lúc này 2 POS mới hiện "chưa có dữ liệu".
4. PC sao lưu `pos_shops`, thêm 2 cửa hàng, bật đồng bộ lịch sử sau 22h30, sáng hôm sau so số đơn với Pancake và báo anh tổng trước và sau.

## 6. Kiểm thử
- Số 6 POS cũ trước và sau không đổi (so Tổng quan từng POS một kỳ cố định).
- 2 POS mới: số đơn và ô "Tổng cộng" khớp Pancake cho một ngày bất kỳ.

## 7. Rủi ro
- Đồng bộ lịch sử làm PC nặng: chỉ chạy đêm, theo con trỏ lịch sử sẵn có, dừng được.
- Nhân sự bán ở 2 POS mới chưa xếp team: hiện ở nhóm chưa xếp, báo anh danh sách số lượng.
- Lùi lại: gỡ 2 dòng `pos_shops` (đơn đã về giữ nguyên, không hiện) và trỏ `chay-node.ps1` về thư mục bản trước.
