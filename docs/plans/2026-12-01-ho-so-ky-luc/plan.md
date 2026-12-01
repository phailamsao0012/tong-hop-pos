# Hồ sơ nhân sự (giao diện mới): thông tin cơ bản lên đầu, khối kỷ lục

## 1. Mục tiêu
Anh Vũ 30/11/2026: trang Hồ sơ ở giao diện mới "phải có những thông tin cơ bản như ngày vào làm, ngày bắt đầu có đơn, rồi ở dưới có những cái tốt nhất, như đơn lớn nhất là bao tiền, ấn vào ra chi tiết, ngày, tuần, tháng, năm có tỉ lệ chốt tốt nhất là thời gian nào, tỉ lệ chốt bao nhiêu". Anh duyệt 01/12/2026 "ok plan hồ sơ".

## 2. Không được đổi
- Quyền xem hồ sơ, cách tính doanh số và tỷ lệ chốt đang dùng.
- Giao diện cũ (cờ THP_UI_MOI tắt) giữ nguyên từng điểm ảnh.
- Không bảng mới, không migration, không chỉ mục mới trên bảng đơn.

## 3. Hiện trạng (nhánh claude/giao-dien-bo-thiet-ke)
- `app/staff-profile.tsx`, `lib/reports/staff-profile.ts`: đã có Ngày vào làm, Có tài khoản POS, Ngày có đơn đầu tiên, Có đơn gần nhất, và Thành tích tốt nhất (tháng doanh số cao nhất, ngày doanh số cao nhất, tháng tỷ lệ chốt cao nhất). Ở bố cục mới các mốc này bị thu gọn xuống cuối.
- Chưa có: đơn lớn nhất; tỷ lệ chốt cao nhất theo ngày, tuần, năm.

## 4. Thiết kế
- **Dải thông tin cơ bản** ngay dưới tên: Ngày vào làm, Có tài khoản POS, Ngày có đơn đầu tiên, Có đơn gần nhất, tổng từ trước tới nay.
- **Khối "Tốt nhất từ trước tới nay"**:
  - Đơn lớn nhất: đơn đã chốt trở đi, không hủy; hiện số tiền và ngày; bấm mở chi tiết đơn.
  - Ngày nhiều đơn chốt nhất.
  - Doanh thu chốt cao nhất theo ngày, tuần, tháng, năm.
  - Tỷ lệ chốt cao nhất theo ngày, tuần, tháng, năm, ghi rõ thời gian và phép chia. Chỉ xét kỳ đủ số đơn tối thiểu: ngày 10, tuần 20, tháng 30, năm 300 (hằng số một chỗ, dễ đổi). Chỉ Sale có khối tỷ lệ chốt; CSKH, MKT không có.
  - Bấm vào mỗi số mở trang đã lọc đúng người và đúng kỳ.
- **lib**: tính từ `stats_daily` (gộp ngày thành tuần, tháng, năm) và một lần đọc bảng đơn theo chỉ mục sẵn có cho đơn lớn nhất. Có test; có dữ liệu ảo.

## 5. Các bước
1. Nhánh `claude/ho-so-ky-luc` từ đầu `claude/giao-dien-bo-thiet-ke`: lib + test, giao diện mới của Hồ sơ.
2. Cloud kiểm: typecheck, lint không tăng, test, build, chụp 1366 và 2560, so cờ tắt không đổi.
3. Dựng vào bản thử giao diện mới để anh xem. Lên web thật cùng lúc giao diện mới lên.

## 6. Kiểm thử
- Test: gộp tuần, tháng, năm; kỳ dưới mốc tối thiểu không được chọn; đơn hủy không là đơn lớn nhất; người chưa có đơn hiện trạng thái rỗng.

## 7. Rủi ro
- Một lần đọc bảng đơn cho đơn lớn nhất: phải đi theo chỉ mục người bán sẵn có, giới hạn 1 dòng; nếu chậm thì bỏ số này ra tải sau.
