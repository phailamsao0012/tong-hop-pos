# Ai nhận báo cáo nào (04/12/2026)

Anh Vũ 16:45: "có, làm đi, chọn người nào nhận được báo cáo nào nhé". Nhánh `claude/nguoi-nhan-bao-cao` tạo từ 22582666.

## Làm gì
- Khoá mới `app_settings.zalo_report_recipients_v1`: `{ "<id danh bạ Zalo>": { morning, slots, bossTimes, bossYesterday, overdue, meeting } }`, mỗi ô là true/false.
  Thiếu người hoặc thiếu ô = mặc định như hiện nay:
  - Báo cáo sáng, báo cáo ca: leader nhận; sếp nhận bản từng team chỉ khi tài khoản có vai trò Giám đốc.
  - Ảnh sếp theo giờ, ảnh hôm qua: người loại "sếp".
  - Nhắc việc quá hạn, nhắc họp: mọi người.
- `lib/zalo/report-recipients.ts`: đọc / kiểm / tính "người này có nhận loại này không".
- `lib/zalo/zalo-tick.ts`: lọc ở mọi chỗ gửi (báo cáo sáng, báo cáo ca, bản từng team cho sếp, ảnh sếp theo giờ, ảnh hôm qua,
  gửi thử báo cáo sáng, nhắc quá hạn, nhắc họp) và `sendBossReportNow` (trừ khi gửi thử cho một người bằng "to").
  Tắt nhắc họp cho một người: vẫn đánh dấu đã nhắc để lượt sau không đọc lại mãi.
  Số của team vẫn được chụp ở giờ báo cáo dù không ai trong team nhận (để ca sau so sánh đúng).
- `lib/zalo/team-link.ts`: `loadReportTargets` nhận thêm hàm chọn sếp (mặc định vẫn là chỉ Giám đốc).
- API `app/api/giao-viec/nguoi-nhan/route.ts`: GET cho người được giao việc; PUT chỉ chủ hệ thống, mọi id phải có trong `zalo_contacts`.
- Giao diện: bảng tick trong Giao việc → Cài đặt báo cáo. Hàng = sếp và leader đã nối Zalo (ghi loại), cột = 6 loại.
  Màn 2K không có thanh kéo ngang; điện thoại cho bảng cuộn trong khung. Người không phải chủ hệ thống chỉ xem.
- Test `tests/zalo-recipients.test.ts` với người nhận giả.

## Tiêu chí xong
- Chưa lưu khoá: mọi lượt gửi y như trước (test cũ không đổi).
- Bỏ tick một ô: người đó không nhận đúng loại đó, các loại khác giữ nguyên.
- Tick ô mặc định tắt (vd leader nhận ảnh sếp): người đó nhận.
- PUT với id lạ hoặc giá trị không phải true/false: báo lỗi, không ghi.

## Rủi ro và cách quay lại
- Chỉ thêm một khoá app_settings, không đổi bảng. Quay lại: xoá khoá `zalo_report_recipients_v1` (về mặc định) hoặc quay về bản trước.
- Không ghi tên thật, số thật vào code, test, plan.
