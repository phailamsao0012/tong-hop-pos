# Plan: KPI công ty và KPI sếp đặt

Ngày 29/12/2026. Anh Vũ giao lúc 09h01. Người làm: Tổ web tổng. Nền: bản web đang chạy 05559eec. Chưa làm gì cho tới khi anh duyệt.

## 1. Anh cần gì
KPI của mỗi người tách thành hai loại: KPI mặc định của công ty và KPI sếp đặt. Chỉ sếp Xuân Nghĩa và anh (chủ hệ thống) được đặt.

## 2. Hiện trạng
- Mỗi người chỉ có một số "KPI tháng", nhập tay từng người. Web không phân biệt số đó là mặc định hay đặt riêng.
- Trang KPI lưu lại mọi người trên màn mỗi lần bấm Lưu.
- Lịch sử chỉ ghi ai lưu, không ghi số cũ và số mới.

## 3. Sẽ làm
1. **KPI công ty**: một mức mặc định cho mỗi nhóm (bộ phận và dự án chính, 8 nhóm như mục Lương). Đặt một lần, mọi người trong nhóm nhận mức đó. Người mới vào nhóm có KPI ngay.
2. **KPI sếp đặt**: mức riêng cho từng người. Có thì lấy số này, để trống thì theo KPI công ty.
3. Bảng KPI có hai cột "KPI công ty" và "KPI sếp đặt", kèm nhãn cho biết người đó đang tính theo cột nào. Các cột KPI thực tế, So tiến độ, Cần/ngày tính theo số đang áp dụng.
4. Nút "Không tính KPI" cho người mới, người đã nghỉ, tài khoản dùng chung, để họ không kéo tổng của team.
5. Bấm Lưu chỉ ghi những ô vừa sửa.
6. Lịch sử: ai đổi, lúc nào, của ai, số cũ, số mới. Có hoàn tác.
7. Quyền đặt: chỉ chủ hệ thống (anh và sếp Xuân Nghĩa). Mọi vai trò khác, kể cả Giám đốc, Leader, Mentor, chỉ xem. Kiểm ở máy chủ cho mọi đường ghi KPI, gồm cả bot đặt KPI.
8. Mọi chỗ đang dùng KPI theo cùng số đang áp dụng: Tổng quan, KPI team, Lương cơ bản theo KPI, Cảnh báo, ảnh báo cáo sếp, trang Team của Mentor, số của tôi trên app.

## 4. Cách tính đã chọn
- Kiểu 1: mỗi người chỉ có một số đang áp dụng (sếp đặt thì lấy, không thì theo công ty). Kiểu 2 (chấm cùng lúc theo cả hai mốc) không chọn vì mọi màn, ảnh, app phải thêm mốc thứ hai.
- KPI công ty và nhóm của từng người chốt theo tháng. Đổi hôm nay không làm đổi KPI và lương của tháng cũ.
- Nhóm của một người xếp theo dự án chính của tháng trước, giữ cả tháng, sếp sửa tay được. Người chưa xếp được hiện ở mục "Chưa có nhóm", web không tự đoán.
- Người có nhiều tài khoản Pancake chỉ nhận KPI công ty một lần.
- Lương cơ bản theo KPI xét số đang áp dụng, như hiện nay.
- Marketing giữ như cũ ở đợt này. KPI team, POS, bộ phận giữ như cũ.
- Ngày lên: mọi KPI đang có trở thành "KPI sếp đặt", KPI công ty để trống. Không con số nào đổi cho tới khi sếp nhập KPI công ty.

## 5. Chi phí và rủi ro
- Khoảng 1 buổi. Không migration, không gọi thêm Pancake, đọc thêm vài dòng cài đặt.
- Sao lưu bảng KPI và cài đặt liên quan trước khi lên.
- Quay lại bản cũ: người đang theo KPI công ty sẽ hiện KPI trống ở bản cũ, số sếp đặt còn nguyên.

## 6. Cách kiểm và tiêu chí xong
- Bài kiểm: sếp đặt đè công ty; để trống thì theo công ty; "Không tính KPI" không vào tổng; lưu một ô không đổi người khác; đổi KPI công ty tháng này không đổi tháng trước; vai trò khác gọi đường ghi đều bị từ chối.
- Ngày lên so trước và sau: KPI, % tháng, lương của mọi người không đổi một đồng.
- Bốn lệnh typecheck, test, lint, build đạt. Hình trước sau bằng số ảo.
- Lên web thật chỉ khi anh bấm thẻ ghi đúng mã bản.

## 7. Câu hỏi cho anh
1. Kiểu 1 như trên, hay Kiểu 2?
2. KPI công ty chia theo bộ phận và dự án là đủ, hay cần thêm theo cấp (ví dụ người mới, người lâu năm)? Trong bảng hiện nay, cùng một bộ phận đang có nhiều mức khác nhau.

## 8. Kết quả
- Đã lên web thật 10h17 ngày 29/12/2026 (bản ff6c8f62, anh Vũ bấm thẻ 09h57). Quay lại: 05559eec, không có migration.
- Cả bộ kiểm 1.983/1.984 đạt; bài trượt là tinh-chung-ky, trượt cả trên bản cũ 05559eec khi máy bận.
- So trước sau trên số ảo, lúc KPI công ty còn trống: KPI, lương và số báo cáo không đổi. Lúc lên web thật, bảng KPI và cài đặt lương y nguyên.
- Chỉ chủ hệ thống được đặt KPI. Mọi chỗ cần KPI của một người đọc qua `listTargets` (`lib/kpi/targets.ts`), không đọc thẳng bảng `targets`.
- Câu 2 ở mục 7 (thêm theo cấp) anh chưa trả lời; thêm sau không phải đổi dữ liệu đã lưu.
- Chưa làm: nhãn "KPI công ty / KPI sếp đặt" trên app. Chưa thử gửi báo cáo, cảnh báo thật.
