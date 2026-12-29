# Plan: nút "Xuất theo ngày", file Excel mỗi dòng một người một ngày

Ngày 29/12/2026. Anh Vũ hỏi 13h39, chọn "Làm cho cả ba bộ phận" lúc 13h41. Người làm: Tổ web tổng. Nền: f89bbe7f.

## 1. Anh cần gì
Nhân viên hỏi mỗi ngày mình có bao nhiêu số New, bao nhiêu số CSKH, tỉ lệ chốt bao nhiêu. Anh muốn lấy một file Excel trả lời câu đó, không phải chọn từng ngày rồi xuất từng file.

## 2. Hiện trạng
- Sale > Nhân viên và Marketing > Tổng quan đã có nút Xuất Excel, mỗi người một dòng, là tổng cả kỳ, không có cột ngày.
- CSKH chưa có file tương ứng. Web đang ẩn "Đơn chia" với CSKH.
- "Báo cáo tùy chỉnh" chỉ chọn theo người hoặc theo ngày, không ghép được hai chiều.

## 3. Sẽ làm
Thêm nút "Xuất theo ngày" cạnh nút Xuất Excel. File mỗi dòng là một người trong một ngày, theo đúng kỳ, POS, team và người đang lọc trên trang.
1. Đợt 1, Sale: Ngày, Nhân viên, POS, Đơn chia, Đơn chốt, Tỷ lệ chốt, Doanh thu đơn chốt.
2. Đợt 2, Marketing: Ngày, Marketer, SĐT trên đơn, Đơn New, Đơn CSKH, TL chốt New, DT chốt, DT CSKH.
3. Đợt 3, CSKH: Ngày, Nhân viên, Đơn chốt, Doanh thu. Chưa có cột số được chia, xem mục 7.
Mỗi file có thêm dòng tổng của từng người để so với file tổng kỳ đang có.

## 4. Cách tính đã chọn
- Dùng đúng các hàm đang tính số trên trang. Không viết cách tính mới, không đổi số nào đang hiện.
- Ngày theo đúng kiểu ngày trang đó đang dùng. Tên cột ghi rõ là số đơn hay số điện thoại.
- Sale và CSKH không cộng vào nhau.
- Quyền xem như trang gốc: ai thấy được người nào trên trang thì file có người đó, máy chủ kiểm.
- Kỳ tối đa 92 ngày một lần xuất.

## 5. Chi phí và rủi ro
Không migration, không gọi Pancake, không ghi dữ liệu thật. Đọc D1 chỉ khi bấm nút, ngang một lần mở trang cùng kỳ. Phần Marketing phải tính thêm theo từng ngày cho mọi marketer nên nặng hơn: đo thời gian trên số ảo kỳ một tháng trước khi nộp.

## 6. Cách kiểm và tiêu chí xong
- Bài kiểm: cộng các ngày của một người trong file bằng dòng của người đó ở file tổng kỳ, với đơn và doanh thu. Tỉ lệ chốt của kỳ tính lại từ tổng, không cộng tỉ lệ.
- Tài khoản bị giới hạn team không lấy được người ngoài phạm vi.
- Mở file bằng Excel đọc được tiếng Việt, ngày đúng định dạng.
- Bốn lệnh typecheck, test, lint, build đạt. Hình và file mẫu bằng số ảo.

## 7. Câu hỏi cho anh
"Số CSKH" của nhân viên CSKH là gì: số khách được chia cho bạn đó chăm trong ngày, hay số đơn bạn đó chốt? Web đang ẩn số chia của CSKH, nên đợt 3 mới có đơn chốt và doanh thu.

## 8. Kết quả
Chưa có.
