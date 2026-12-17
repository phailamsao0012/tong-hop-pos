# E6 xong: Thêm người vào Danh bạ Zalo chia 2 phần, gõ chữ ra gợi ý

Anh Vũ yêu cầu 17/12 11h22. Làm ở nhánh `claude/them-nguoi-zalo` (commit 7a5a353c), dựng trên bản web đang chạy ff911508.
Ảnh chụp trên bản số ảo (người, mã NV đều ảo).

## Chỗ sửa
Giao việc › Danh bạ Zalo › nút **+ Thêm người**.

## Trước
Phải tự gõ tên, tự chọn vai trò, team, leader, tự tick người bán POS. Gõ sai tên hoặc thêm trùng người cũ không có gì báo.

![Trước](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-ke-hoach-chung/anh/e6/truoc.jpg)

## Sau
**1. Mở ra có 2 phần:** "Người trong POS" (mặc định) và "Người ngoài web" (chỉ chủ hệ thống thấy).

![Sau: mở](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-ke-hoach-chung/anh/e6/sau-1-mo.jpg)

**2. Gõ 1 chữ là hiện gợi ý** (tối đa 8 người, chỉ người còn làm việc). Gõ có dấu hay không dấu đều được, gõ mã NV cũng được. Mỗi dòng có tên, mã NV, team, nhãn Sale/CSKH/MKT. Người đã có trong danh bạ hiện "Đã có · Sửa".

![Sau: gõ n](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-ke-hoach-chung/anh/e6/sau-2-go-n.jpg)

**3. Chọn 1 người mới:** tên lấy từ POS (không phải gõ), team tự chọn, leader của team tự chọn nếu team đã có leader trong danh bạ, mã người bán POS tự tick. Vẫn chọn Leader hoặc Nhân viên. Bấm "Đổi người" để chọn lại.

![Sau: đã chọn](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-ke-hoach-chung/anh/e6/sau-3-chon.jpg)

**4. Chọn người đã có:** không thêm trùng, mở luôn phần Sửa của người đó.

![Sau: đã có thì mở Sửa](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-ke-hoach-chung/anh/e6/sau-4-da-co.jpg)

**5. Người ngoài web:** giống mục "Chỉ nhận báo cáo" cũ: gõ tên + ghi chú, chỉ nhận báo cáo Zalo.

![Sau: người ngoài web](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-ke-hoach-chung/anh/e6/sau-5-ngoai-web.jpg)

## Kiểm
| Việc kiểm | Kết quả |
|---|---|
| Gõ "n" ra gợi ý | Đạt (ảnh 2) |
| Gõ mã NV ra đúng người | Đạt (test tự động) |
| Người đã có mở Sửa, không thêm trùng | Đạt (ảnh 4) |
| Người mới tự điền tên, team, leader, mã POS | Đạt (ảnh 3) |
| Người ngoài web chỉ chủ hệ thống thấy | Đạt (giữ luật cũ) |
| Tài khoản không vào được trang Danh bạ Zalo thì không gọi được danh sách gợi ý | Đạt (dùng chung lớp quyền của trang) |
| typecheck, test Zalo 186/186, lint, build | Đạt |

## Ghi chú
- Chỉ đọc bản sao nhân sự và danh sách tài khoản POS, không thêm bảng, không đổi dữ liệu.
- Phần "tự nối tài khoản web" trong plan em **chưa làm**, vì ô đó đang dùng cho việc nối team của bot; làm thì phải kiểm lại cả bot, để sau nếu anh cần.
- Mã nối Zalo sau khi lưu vẫn lấy như cũ: bấm "Mã nối" ở dòng người đó.
