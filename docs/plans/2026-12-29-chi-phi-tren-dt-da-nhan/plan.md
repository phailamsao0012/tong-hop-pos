# Plan: thêm cột "% CP / DT đã nhận" ở bảng Xếp hạng marketer

Ngày 29/12/2026. Anh Vũ giao 09h03, chọn cách "Thêm cột, giữ cột cũ" lúc 09h06. Người làm: Tổ web tổng. Nền: 05559eec.

## 1. Anh cần gì
Xem chi phí quảng cáo so với doanh số khách đã nhận hàng, không chỉ so với doanh số chốt.

## 2. Hiện trạng
Bảng Xếp hạng marketer có cột "% CP / DT chốt" = Chi phí ÷ DT chốt của người có chi phí. Cột "DT New đã nhận" đã có sẵn.

## 3. Sẽ làm
1. Thêm cột "% CP / DT đã nhận" ngay cạnh cột "% CP / DT chốt".
2. Rê chuột hiện đủ: Chi phí, DT New đã nhận của người có chi phí, kết quả. Bấm vào số mở danh sách đơn đã nhận, giữ nguyên bộ lọc.
3. Dòng tổng và dòng team tính cùng cách.
4. Dòng chú thích dưới bảng: đơn đang giao chưa tính là đã nhận, nên kỳ gần đây tỉ lệ này cao hơn thật.

## 4. Cách tính đã chọn
- % CP / DT đã nhận = Chi phí ÷ DT New đã nhận, cùng phạm vi kỳ, POS, người như cột cũ. Người không có chi phí hoặc DT đã nhận bằng 0 hiện "—".
- Cột "% CP / DT chốt", ROAS và mọi số khác giữ nguyên.
- Tô đỏ: dùng cùng ngưỡng với cột cũ.
- Đợt này chỉ làm trên web. Ảnh báo cáo và app chưa đổi.

## 5. Chi phí và rủi ro
Việc nhỏ, không migration, không gọi thêm Pancake, không tăng đọc ghi đáng kể. Bảng rộng thêm một cột: kiểm không sinh thanh kéo ngang ở màn 2K.

## 6. Cách kiểm và tiêu chí xong
- Bài kiểm: số cột mới bằng Chi phí chia DT New đã nhận ở từng dòng, dòng team, dòng tổng; chia cho 0 ra "—"; cột cũ không đổi.
- Bấm số ra đúng danh sách đơn cộng lại bằng mẫu số.
- Bốn lệnh typecheck, test, lint, build đạt. Hình trước sau bằng số ảo.
- Lên web thật khi anh bấm thẻ ghi đúng mã bản, đi cùng gói KPI hai loại nếu kịp.

## 7. Câu hỏi cho anh
Không có.

## 8. Kết quả
- Đã lên web thật 10h17 ngày 29/12/2026 (bản ff6c8f62, anh Vũ bấm thẻ 09h57). Quay lại: 05559eec, không có migration.
- Cả bộ kiểm 1.983/1.984 đạt; bài trượt là tinh-chung-ky, trượt cả trên bản cũ 05559eec khi máy bận.
- Khác plan: cột cũ không có ngưỡng đỏ trong mã, nên cột mới cũng không tô đỏ.
- Mẫu số được tính thêm từ các đơn đang đọc, không thêm câu truy vấn; chỉ gồm người có chi phí.
- Trên số ảo, bấm vào số ra danh sách đơn cộng đúng bằng mẫu số. Chưa so với số thật.
- Màn rộng 1920, kiểu xem "Tất cả": bảng vốn phải kéo ngang, nay dài thêm khoảng 120 điểm ảnh. Màn 2K không phải kéo.
