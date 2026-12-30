# Một tên chỉ còn một số (30/12/2026)

Người làm: Tổ web tổng. Nền: 6cb4d2ae. Gói riêng, không dính giao diện tối giản.

## Anh đã chọn (thẻ 07h48 30/12/2026)

1. Đơn CSKH "Từ Marketing": **"Chỉ khi người ghi là nhân viên MKT"**. Trang CSKH đổi theo trang Theo POS.
2. "Số về" đầu trang Marketing: **"Bỏ người ghi sai hậu tố"**. Ô đầu trang bằng bảng Xếp hạng.

## Cách đếm mới

- **Từ MKT** = đơn của CSKH có ô Marketer ghi nhân viên MKT (`MKT_STAFF`, `lib/teams/team.ts`).
- **Tự upsell** = ô Marketer trống, hoặc ghi người không thuộc MKT. Hai số cộng lại vẫn bằng tổng đơn CSKH.
- **Số về** = SĐT khác nhau trên đơn tạo trong kỳ, đang chia cho Sale, ô Marketer ghi nhân viên MKT.
- Người vào team MKT ở "Chia team" hoặc bật "Vẫn tính" thì vẫn được tính dù tên thiếu hậu tố, như luật cũ.

## Ô nào đổi số (số ảo, 01/12 đến 29/12/2026, mọi cửa hàng)

| Nơi | Số | Trước | Sau |
|---|---|---|---|
| CSKH, Tổng quan | Tự upsell (đơn chốt) | 1.364 | 1.455 |
| CSKH, Tổng quan | Từ Marketing (đơn chốt) | 421 | 330 |
| CSKH, Tự ups & từ MKT (và Excel) | Đơn tự ups / từ MKT, theo ngày chốt | 1.364 / 422 | 1.455 / 331 |
| CSKH, mọi trang có nút lọc nguồn | Số khi bấm "Tự ups" hoặc "Từ MKT" | theo cách cũ | theo cách mới |
| Marketing, ô đầu trang, bảng theo ngày, theo sản phẩm, theo team | Số về | 5.609 | 4.493 |
| Marketing, Xu hướng | Số về; Tỷ lệ chốt | 5.609; 28,3% | 4.493; 35,4% |
| Chi phí & ROAS | Số về | 5.609 | 4.493 |
| Tổng quan, khối MKT | Số về | 5.609 | 4.493 |
| Marketing, So với sheet | Số về phía POS | 5.609 | 4.493 |
| Cố vấn, Sức chứa Sale | Số về 28 ngày, và số Sale cần suy ra từ đó | mọi người ghi | chỉ nhân viên MKT |

Nút lọc nguồn có ở: Tổng quan CSKH, So sánh, KPI CSKH, Mua lại & Upsell, Đơn gốc, Vận hành đơn. Danh sách mở ra khi bấm số cũng theo cách mới.

Nếu có người sai hậu tố mà vẫn có chi phí: chi phí của họ vẫn nằm trong tổng, số về của họ thì không, nên Phí một số có thể tăng. Số ảo không có trường hợp này.

## Không đổi

- Trang Theo POS (Tự upsell, Từ Marketing), bảng Xếp hạng marketer, doanh thu, đơn chốt, chi phí, ROAS.
- Lương, hoa hồng, KPI. Chỉ tiêu "Tỷ lệ tự upsell" của KPI là số khác tên khác (khách MKT giao rồi CSKH bán thêm), giữ nguyên cách đếm.
- Ảnh và thẻ báo cáo: vốn đã lấy Số về theo bảng Xếp hạng.
- Quyền xem.

Tốc độ (số ảo): Marketing như cũ; Tổng quan CSKH khi bấm lọc nguồn chậm thêm khoảng 0,15 giây.

Không migration, không ghi hay xoá dữ liệu, không khoá cài đặt mới, không gọi Pancake thêm. Quay lại: 6cb4d2ae.

## Kiểm

- `tests/mot-ten-mot-so.test.ts`: dựng đơn ghi đủ loại người ở ô Marketer; mọi nơi hiện "Từ Marketing" và mọi nơi hiện "Số về" phải ra cùng một số. Bài này trượt trên mã cũ.
- So từng trường của các đường dữ liệu giữa bản cũ và bản mới trên cùng bộ số ảo: chỉ các ô trong bảng trên đổi.

## Thêm 30/12: số cho khối "New và CSKH"

Anh giao 08h13: trong kỳ đã chọn, bao nhiêu số, đơn, doanh thu là New, bao nhiêu là CSKH, tỉ lệ; trang CSKH thì ngược lại.

- **Số của CSKH** (số mới, không thay số nào): số điện thoại khác nhau trên đơn tạo trong kỳ đang giao cho CSKH, cùng cách đếm với Số về. Không cộng vào Số về, không đổi tỷ lệ chốt, phí một số. Một số có thể vừa ở New vừa ở CSKH, máy chủ trả kèm phần trùng.
- Trường mới: `so`, `cskhHuy` ở `/api/reports/marketing/cskh`; `soNguon=1` ở `/api/reports/overview` (team CSKH). Gói này chưa hiện chúng ở đâu; giao diện tối giản sẽ dùng.
- Quyền: số chia của CSKH chỉ chủ hệ thống và giám đốc nhận được (luật 19/09/2026).
- Hai trang khớp nhau: đơn và doanh thu CSKH ở Marketing trừ phần hủy sau chốt bằng "Từ Marketing" ở trang CSKH. Bài kiểm `tests/new-va-cskh.test.ts` thử mọi cửa hàng và từng cửa hàng.
- Tải: thêm hai câu đọc trong kỳ khi mở khối "Đơn MKT do CSKH chốt", một câu khi trang CSKH mới hỏi. Không ghi dữ liệu, không migration.
