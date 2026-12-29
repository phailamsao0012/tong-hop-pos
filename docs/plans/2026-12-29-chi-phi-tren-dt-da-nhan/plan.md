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
(chưa làm)
