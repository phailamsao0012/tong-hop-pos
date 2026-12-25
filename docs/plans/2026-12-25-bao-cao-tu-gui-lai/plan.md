# Báo cáo theo giờ tự gửi lại khi hụt (25/12/2026)

## Vì sao
Mỗi mốc báo cáo chỉ có đúng một phút để gửi. Phút đó đọc số lỗi, web đang khởi động lại hay máy chủ tin nhắn không nhận thì báo cáo của mốc ấy mất luôn.

## Làm gì
- `lib/zalo/so-moc.ts`: sổ mốc của ngày, một dòng `app_settings` khoá `bao_cao_moc_v1`, không thêm bảng. Mỗi mốc ghi phần nào còn thiếu, ai đã nhận gì.
- Lỗi thì làm lại ở phút 1, 4, 14, 29, 54 sau giờ hẹn. Số vẫn cắt tại giờ hẹn. Quá 60 phút thì thôi, mỗi người nhận một tin ngắn không kèm số.
- Web tắt đúng phút hẹn thì bật lại trong 60 phút vẫn gửi.
- Ai nhận rồi thì không nhận lại, kể cả khi web chết giữa lúc gửi.
- Máy chủ tin nhắn hỏng thì thẻ vào hàng chờ ảnh đang có (`photo-wait.ts`), sống lại thì gửi thẻ trước, không được mới gửi ảnh.
- Không gửi bù: đang tạm im, giờ vừa thêm trong cài đặt, mốc bản web trước đã gửi, mốc của hôm trước.
- Báo cáo team dùng số lúc chạy; gửi trễ từ 2 phút thì ghi đúng giờ chạy, trễ quá 10 phút thì không lưu làm số so cùng giờ.

## Không đổi
Con số, cách tính, lịch gửi, người nhận, lượt gọi Pancake. Phút không có việc vẫn chỉ một câu đọc.

## Kiểm
`tests/so-moc.test.ts` (13 bài) và các bài báo cáo cũ. Quay lại bản cũ: bản cũ không đọc khoá mới, `zalo_tick_v1` vẫn ghi như trước.

## KPI của Leader ở "Số bây giờ"
- Trước: chỉ cộng KPI từng người trong team, dù team đã được đặt KPI riêng.
- Sau: team nào đặt KPI cho cả team thì dùng số đó, chưa đặt thì cộng từng người, cùng luật với Tổng quan khi xem một team.
- Người xem cả công ty và báo cáo gửi theo giờ: giữ nguyên cách tính.
- Kiểm: `tests/bot-leader-team.test.ts` so với số của Tổng quan.
