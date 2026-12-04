# Tìm mọi thứ (4/12/2026)

Anh Vũ 4/12 17h15: "thêm 1 tính năng find everything, mỗi lần tìm tính năng lú quá".

## Làm gì
Ô tìm ở thanh trên cùng (đang chỉ tìm khách) thành **ô Tìm mọi thứ**:
- Mở bằng bấm ô tìm, phím `Ctrl+K` hoặc `/`. Trên điện thoại: nút kính lúp mở khung tìm toàn màn.
- Gõ không dấu cũng ra ("hoa hong" → Hoa hồng). Kết quả chia nhóm, mũi tên lên/xuống + Enter để mở.

Nhóm kết quả:
1. **Trang và tab**: cả ~50 trang trong `navigation` (app/dashboard.tsx) + tab con (Giao việc → Cài đặt báo cáo...). Ghi đường đi, ví dụ "Giao việc › Cài đặt báo cáo".
2. **Cài đặt và thao tác**: danh sách tay có từ khoá gần nghĩa, ví dụ "nhập KPI", "bậc hoa hồng", "link bot Zalo", "ai nhận báo cáo", "đổi mật khẩu", "xuất Excel". Bấm là mở đúng trang và cuộn tới khối đó.
3. **Nhân viên**: tên → mở hồ sơ nhân viên (danh sách đã tải sẵn trên web, không đọc thêm DB).
4. **Khách hàng**: gõ số điện thoại hoặc tên → dòng "Tìm khách …" như ô cũ (giữ đường tìm khách hiện có).
5. **Mở gần đây**: khi chưa gõ gì, hiện 5 trang mở gần nhất (lưu trên máy người dùng).

Quyền: chỉ hiện trang người đó được xem (`canNavigate`/`canView`), không lộ trang ẩn.

## Code
- `lib/shared/search-index.ts`: bỏ dấu, chấm điểm khớp (đầu từ > giữa từ > từ khoá), có test `tests/search-index.test.ts`.
- `app/find-everything.tsx`: dùng `components/ui/command.tsx` (cmdk có sẵn), không thêm thư viện.
- `app/dashboard.tsx`: thay form tìm khách bằng nút mở khung; phím tắt.
- Không bảng mới, không migration, không đọc thêm DB (trừ tìm khách như cũ). Chi phí ≈ 0.

## Kiểm
typecheck, test, lint (không quá nền), build trên cloud; ảnh thật màn 2K và điện thoại gửi anh.

## Lên web
Chờ anh gõ câu duyệt. Nhánh claude/tim-moi-thu từ 22582666 (bản tối nay), lên sau bản tối nay.
