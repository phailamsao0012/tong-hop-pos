# Bảng Vận đơn chi tiết: tính giống bảng của sếp

Ngày 28/12/2026. Nối tiếp plan `2026-12-28-van-don-chi-tiet`. Trạng thái: chờ anh duyệt.

## 1. Sếp cần gì
Bảng "Chi tiết theo người" ở tab Vận đơn phải ra cùng con số với bảng tính sếp đang tự làm.

## 2. Hiện trạng
Bảng đã lên web thật tối 28/12. PC đối chiếu chỉ đọc một dự án trong 25 ngày: số của web đúng, nhưng sếp tính theo cách khác ở 4 chỗ.
- Sếp cộng một người qua mọi POS rồi đặt dưới dự án chính của người đó. Web tính theo POS đang chọn.
- Người đổi bộ phận giữa tháng, sếp tách hai dòng theo ngày đổi. Web gom một dòng theo đuôi tên.
- Người không có đuôi MKT, CSKH, SALE, sếp vẫn để trong bảng Sale. Web để ngoài bảng.
- Cột "đơn chuyển" ở khối phải, sếp đã trừ đơn hoàn. Web chưa trừ.

Ngoài ra ở mục Thời gian chờ, POS lớn nhất có một nhóm đơn do máy tự chuyển, không ai bấm xác nhận, nên không đo được thời gian chờ.

## 3. Sẽ làm
1. Thêm cột "Đã chuyển đi, trừ hoàn" cạnh cột "Đơn chuyển đi". Cột cũ giữ nguyên nghĩa.
2. Thêm nút "Theo POS | Theo dự án chính" trên bảng. "Theo POS" là mặc định, như hiện nay. "Theo dự án chính": mỗi người hiện một lần dưới dự án của mình, cộng đơn ở các POS đang chọn. Đầu bảng ghi rõ đang cộng những POS nào.
3. Thêm bảng "Đổi bộ phận, dự án" ở Cài đặt, Team & tài khoản, chỉ chủ hệ thống sửa. Mỗi dòng: người, từ ngày, bộ phận, dự án chính. Đơn xếp theo ngày lên đơn. Người không có dòng nào thì theo đuôi tên như cũ. Có lịch sử và hoàn tác.
4. Thêm dòng cuối bảng "Không có đuôi MKT, CSKH, SALE": bấm ra tên và đơn, không cộng vào bộ phận nào.
5. Ở mục Thời gian chờ, tách nhóm "Không ghi người bấm" thành "Máy tự chuyển" và "Không rõ người". Cả hai chỉ hiện số đơn, không tính vào thời gian chờ.

Không làm: không đổi doanh số, KPI, lương, Top 1-2-3. Bảng ở bước 3 chỉ áp cho bảng Chi tiết theo người.

## 4. Cách tính đã chọn
- Bỏ chọn POS nào thì số của POS đó ra khỏi bảng, kể cả ở chế độ "Theo dự án chính". Luật "POS là lớp tính đầu tiên" vẫn giữ.
- Ngày đổi bộ phận chỉ đổi cách xếp dòng trong bảng này. Số các trang khác vẫn theo đuôi tên.
- Người không đuôi chỉ vào bảng Sale khi anh đồng ý ngoại lệ ở mục 7.

## 5. Chi phí và rủi ro
- Không migration, không thêm lượt gọi Pancake. Cài đặt mới lưu trong `app_settings`, sao lưu trước khi lên.
- D1: bảng đọc cùng những đơn như hiện nay; chế độ mới chỉ gom lại trong bộ nhớ. Không điền lịch sử.
- Rủi ro: hai chế độ cho hai con số khác nhau cho cùng một người. Chặn bằng dòng chú thích dưới nút chọn.
- Quay lại: bản đang chạy trước đó.

## 6. Cách kiểm và tiêu chí xong
- Test `lib/` cho: trừ hoàn, gom theo dự án chính, tách theo ngày đổi, dòng không đuôi, tách nhóm máy tự chuyển.
- Bốn lệnh `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build` đạt.
- PC chạy lại lệnh đối chiếu chỉ đọc với bảng của sếp. Chỉ nói "khớp" khi từng dòng trùng; lệch thì ghi rõ lệch bao nhiêu và vì sao.
- Hình trước và sau bằng số ảo gửi anh trước khi lên web thật. Lên web thật cần anh bấm thẻ riêng.

## 7. Câu hỏi cho anh
1. Người không có đuôi SALE có được nằm trong bảng Sale của bảng này không, khi chủ hệ thống ghi họ vào?
2. Ngày đổi bộ phận có áp sang doanh số, KPI, lương không? Em đề nghị không, vì số các tháng cũ sẽ đổi.

Công sức: khoảng một buổi rưỡi, một gói, làm sau gói quyền xem.

## 8. Kết quả
- Đã lên web thật 08h17 ngày 29/12/2026 (bản 05559eec, anh Vũ bấm thẻ 07h43). Không migration.
- Hai câu ở mục 7 đang làm theo phương án tạm: người không có đuôi chỉ vào một bộ phận khi chủ hệ thống ghi; đổi bộ phận theo ngày chỉ áp cho bảng này.
- Chưa so lại với bảng thật của sếp trên bản đang chạy.
