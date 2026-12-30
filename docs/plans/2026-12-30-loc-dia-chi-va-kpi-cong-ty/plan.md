# Lọc khách theo địa chỉ và KPI công ty trong bảng KPI

Nền: web 1074e913 (giao diện mới, THP_TOI_GIAN=1). Người làm: Tổ web tổng. Trạng thái: CHỜ ANH DUYỆT.

## 1. Yêu cầu
- Anh Vũ 30/12/2026: "phần khách hàng ở cskh có lọc theo tỉnh, xã,... lọc theo địa chỉ, vùng miền bắc trung nam".
- Sếp 30/12/2026, trang KPI CSKH: ai đạt mức KPI công ty thì hiện màu xanh; ô "Đang đúng tiến độ" cho biết bao nhiêu người đạt KPI công ty và tiến độ.

## 2. Hiện trạng
- CSKH > Khách theo nhân viên (`app/care-view.tsx`) lọc được nhân viên, số ngày chưa note, hàng đã mua. Chưa có lọc địa chỉ.
- Bảng khách `pos_customers` không có cột địa chỉ. Địa chỉ nằm trong JSON gốc của từng đơn (`shipping_address`), đọc trực tiếp khi lọc sẽ rất chậm.
- Trang KPI (`app/cskh-kpi-view.tsx`): cột "Đã đạt" không đổi màu; ô "Đang đúng tiến độ" tính theo KPI đang áp dụng (thường là KPI sếp đặt).

## 3. Phần A: KPI công ty (đợt 1, chỉ sửa giao diện)
1. Cột "Đã đạt" chữ xanh khi doanh thu đạt từ KPI công ty của nhóm người đó. Lấy số KPI công ty đã lưu, không ghi cứng trong mã. Người chưa có KPI công ty thì để chữ thường.
2. Ô tiến độ đổi thành ba dòng: Đủ KPI công ty; Đúng tiến độ KPI công ty; Đúng tiến độ KPI sếp đặt. Mỗi dòng dạng "số người / số người có KPI đó".
3. Bấm một dòng thì bảng bên dưới chỉ còn những người đó.
4. Đúng tiến độ = đã đạt từ KPI tháng x số ngày đã qua (tính cả hôm nay) / số ngày của tháng, như cách đang dùng.
5. Áp cho trang KPI của CSKH và Sale (cùng một màn).
6. Người không được xem KPI của ai thì không đếm người đó, như luật đang có.

## 4. Phần B: lọc địa chỉ (đợt 2)
1. Bảng mới `customer_address`: khoá POS và khách; vùng, tỉnh, huyện, xã, địa chỉ đầy đủ, ngày của đơn đã lấy. Nguồn: đơn mới nhất có địa chỉ của khách.
2. Đồng bộ đơn ghi luôn địa chỉ vào bảng này. Không gọi thêm Pancake.
3. Điền khách cũ một lần sau 22h30, chia lô nhỏ, dừng và chạy tiếp được.
4. Trang Khách theo nhân viên thêm: Miền (Bắc, Trung, Nam), Tỉnh, Xã, và ô tìm chữ trong địa chỉ. Chọn miền thì danh sách tỉnh thu lại; chọn tỉnh thì danh sách xã thu lại. Có mục "Chưa có địa chỉ".
5. Danh sách khách thêm cột Địa chỉ. File Excel xuất đúng phần đang lọc.
6. Miền Trung gồm cả Tây Nguyên. Tên tỉnh cũ gom về tên tỉnh mới (34 tỉnh); xã giữ đúng tên Pancake ghi.
7. Quyền xem giữ nguyên: ai đang thấy khách nào thì chỉ lọc trong các khách đó.

## 5. Dữ liệu, chi phí, rủi ro
- Phần B có thêm một bảng và ghi dữ liệu phụ. Không sửa, không xoá dữ liệu đang có. Chạy trên PC, không tốn tiền Cloudflare. Sao lưu trước khi điền.
- Đơn cũ có thể thiếu xã hoặc ghi sai tỉnh: đếm và báo tỉ lệ có địa chỉ trước khi dựng.
- Không đổi doanh thu, KPI, lương, quyền.

## 6. Tiêu chí xong
- A: test cho ba phép đếm, gồm đúng bằng mức, thiếu KPI công ty, bị ẩn KPI. Ảnh bằng số ảo.
- B: test nhận miền, gom tỉnh cũ, chọn đơn mới nhất, lọc kết hợp, quyền xem. Lọc trả kết quả dưới 1 giây trên bản sao dữ liệu thật.
- Đủ typecheck, test, lint, build.

## 7. Thứ tự lên web
- Đợt 1 (phần A) lên trước. Đợt 2 (phần B) lên sau, điền dữ liệu trong đêm. Mỗi đợt một thẻ "PC lên <mã>".
- Quay lại: chạy bản trước; bảng `customer_address` để nguyên, không ảnh hưởng.

## 8. Kết quả
Chưa làm.
