# Lương cơ bản theo văn phòng (Hà Nội, Thái Nguyên)

Ngày: 29/12/2026. Người yêu cầu: anh Vũ. Người làm: Tổ web tổng. Nền: bản e750ed08.

## 1. Vì sao làm
Trang Lương, tab "Mức chung" đang đặt một mức lương cơ bản cho mỗi nhóm (dự án × Sale hoặc CSKH). Anh báo hai văn phòng Hà Nội và Thái Nguyên có lương cơ bản khác nhau, mà trong cùng một nhóm có người của cả hai nơi. Một mức chung cho cả nhóm vì vậy tính sai cho một trong hai nơi.

## 2. Làm gì
1. Giữ nguyên 8 nhóm. Bảng hoa hồng theo mốc doanh số và phần Thử việc vẫn dùng chung cho cả nhóm, nhập một lần.
2. Trong mỗi nhóm, "Lương cơ bản của nhóm" và bảng "Lương cơ bản theo KPI" có hai cột: Hà Nội và Thái Nguyên. Cột nào để trống thì dùng mức chung của nhóm như hiện nay.
3. Văn phòng của từng người lấy theo cách bảng lương đang dùng: team trên web tổng, rồi web nhân sự, rồi chữ HN, TN ở tên POS. Không bắt anh tick lại danh sách.
4. Bảng lương hiện văn phòng của từng người cạnh tên nhóm. Người chưa rõ văn phòng thì tính mức chung của nhóm, có dấu nhắc "chưa rõ văn phòng" và ô chọn Hà Nội / Thái Nguyên ngay trong khung của người đó.
5. Thứ tự lấy số: mức riêng của người (nút ở cuối dòng), rồi mức của văn phòng, rồi mức chung của nhóm.
6. Tab "Lịch sử" ghi rõ thay đổi thuộc văn phòng nào.

## 3. Không làm
- Không tách 8 nhóm thành 16 nhóm.
- Không đổi hoa hồng, thưởng, thử việc, cách xếp người vào nhóm.
- Không tự điền mức lương nào. Chỉ chủ hệ thống gõ số trên trang.
- Không migration, không khoá cài đặt mới.

## 4. Ảnh hưởng tới số đang hiện
Lên bản mới mà chưa ai nhập mức theo văn phòng thì lương không ai đổi (có bài kiểm). Sau khi chủ hệ thống nhập, lương cơ bản của người thuộc văn phòng đó đổi theo mức mới. Đây là đổi cách tính lương cơ bản nên cần anh duyệt.

## 5. Rủi ro và cách chặn
- Quay về bản cũ sau khi đã nhập mức theo văn phòng: bản cũ không hiểu phần này, lần lưu kế tiếp có thể làm mất. Chặn: PC sao lưu mọi khoá luong_ trước khi lên; quay lại thì trả khoá từ bản sao lưu.
- Người đổi văn phòng giữa tháng: tính theo văn phòng lúc xem, như cách xếp team hiện nay. Ghi rõ ở trang.
- Chi phí D1: không thêm bảng, không thêm lượt đọc đáng kể.

## 6. Tiêu chí xong và cách kiểm
- Bài kiểm trong tests/: chưa nhập mức văn phòng thì kết quả bảng lương y như trước; nhập mức Hà Nội thì chỉ người Hà Nội đổi; mức riêng của người vẫn thắng; người chưa rõ văn phòng dùng mức chung.
- Đủ bốn lệnh typecheck, test, lint, build. Hình trước sau bằng số ảo.
- Sau khi lên: PC so tổng lương cơ bản trước và sau khi lên (chưa nhập gì) phải bằng nhau.

## 7. Câu hỏi cần anh trả lời
1. Người chưa rõ văn phòng tính mức chung của nhóm, có đúng ý anh không.
2. Lương cơ bản theo KPI có cần khác nhau giữa hai văn phòng không, hay chỉ số tiền lương cơ bản khác.

## 8. Kết quả
Đã lên web thật 15h37 ngày 29/12/2026: bản 24da4930, quay lại 39c4dfa8. Cả bộ kiểm 2.002/2.002 bài đạt. Không migration.

Lưu ý khi quay lại: nếu đã nhập mức theo văn phòng thì phải trả các khoá `luong_` từ bản sao lưu, vì bản cũ không hiểu mức văn phòng.

- Mỗi nhóm ở tab Mức chung có ba khối: Hà Nội, Thái Nguyên, mức chung của nhóm. Mỗi khối có lương cơ bản và mốc theo KPI riêng. Văn phòng chưa đặt thì ghi "Đang theo mức chung"; đã đặt thì có nút "Về mức chung".
- Hoa hồng và thử việc dùng chung hai văn phòng.
- Bảng lương và file Excel hiện văn phòng của từng người. Người chưa rõ văn phòng có dấu nhắc và chọn tay được ở ô chi tiết.
- Thử số ảo: chưa nhập gì thì 25/25 người giữ nguyên; đổi mức Hà Nội của một nhóm thì chỉ 9 người Hà Nội của nhóm đó đổi.
- Hình trước sau: https://claude.ai/artifact/XEewwx5vTfXCC6eRsuWW6m
