# Plan: trang Cảnh báo đặt tay

Ngày viết: 28/12/2026. Người viết: Đầu não. Trạng thái: chờ anh Vũ duyệt.

## 1. Anh cần gì
Sau này nhân viên dùng app sẽ nhận cảnh báo (ví dụ tỉ lệ chốt chưa tốt). Anh muốn các cảnh báo này đặt tay được, không nằm cứng.

## 2. Hiện trạng
- Các ngưỡng chính (tỉ lệ chốt, hoàn, hủy) đang nằm trong mã, muốn đổi phải lên bản mới. Có chỗ dùng ngưỡng lệch nhau.
- Chưa có đường gửi cảnh báo cho chính nhân viên; người nhận hiện chỉ là leader, mentor, sếp.

## 3. Sẽ làm (Tổ web tổng, sau phần quyền xem)
1. Trang "Cảnh báo", chỉ chủ hệ thống vào. Mỗi cảnh báo đặt được: chỉ số, ngưỡng, số tối thiểu mới xét, team, POS, gửi cho ai
   (chính nhân viên, leader và mentor của team, sếp), giờ gửi, bật tắt.
2. Xem trước tin sẽ gửi, nút "Gửi thử cho tôi" (chỉ gửi cho người đang bấm), danh sách "ai đang bị báo với ngưỡng vừa gõ".
3. Bộ xét và gửi theo giờ qua app, mỗi người mỗi khung giờ chỉ một tin cho một cảnh báo.
4. Một ngưỡng cho mọi chỗ: đổi ngưỡng ở trang này thì màu đỏ trên web và báo cáo sếp đổi theo.
5. Lịch sử sửa và hoàn tác. Gửi cho nhân viên mặc định TẮT; khi lên, ngưỡng giữ đúng số đang dùng nên không gì đổi cho tới khi
   anh sửa.

## 4. Không làm
- Không gửi Zalo (bot đang khoá). Hai luật Telegram cũ giữ nguyên, đang tắt. Không đổi cách tính các chỉ số.
- Bản đầu không bắt buộc đổi app: báo đẩy và phòng Bot Cảnh báo đã có. Bấm tin mở đúng số của người đó làm ở bản app sau.

## 5. Điều kiện trước
Phần quyền xem theo vai trò (`docs/plans/2026-12-28-quyen-xem-theo-vai-tro/plan.md`) phải lên xong rồi mới bật gửi cho nhân viên.

## 6. Chi phí và rủi ro
- Không bảng mới, không migration; cấu hình và dấu đã gửi lưu trong cài đặt. Đọc số tính sẵn trên PC, không thêm lượt gọi Pancake,
  Cloudflare 0 đồng.
- Rủi ro gửi nhầm, gửi dồn: mặc định tắt, chống gửi trùng, có giờ yên, tin thử chỉ tới người bấm.

## 7. Cách kiểm và tiêu chí xong
- Bài kiểm cho bộ xét: ngưỡng, số tối thiểu, phạm vi team và POS, không gửi trùng, tắt thì không gửi.
- Đủ bốn lệnh typecheck, test, lint, build. Hình bản thử số ảo gửi anh. Công sức khoảng một buổi rưỡi. Lên web thật chờ anh bấm thẻ.

## 8. Kết quả
- Phần web đã lên web thật 08h17 ngày 29/12/2026 (bản 05559eec, anh Vũ bấm thẻ 07h43).
- Mặc định mọi cảnh báo đang tắt, chủ hệ thống tự bật.
- Chưa thử gửi tin thật. Màu trong app chưa đổi theo ngưỡng mới.
