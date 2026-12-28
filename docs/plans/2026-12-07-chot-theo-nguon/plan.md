# Cảnh báo Zalo: tỉ lệ chốt của từng Sale tách theo từng team MKT (07/12/2026)

## Anh Vũ yêu cầu (07/12 19h29–19h31)
"Bot zalo có thể xem tỉ lệ chốt real time, sale A tỉ lệ chốt thấp phát thông báo luôn được k" ...
"ví dụ sale a chốt cho team a tỉ lệ chốt thấp, nhưng team b team c lại cao thì báo cáo đầy đủ chi tiết ... để biết còn tắt bật số của bạn sale đấy".

## Hiện trạng
- `lib/zalo/low-rate.ts` đã có cảnh báo Sale dưới 40% (từ 07/11) nhưng CHƯA CHẠY lần nào:
  `zalo-tick.ts` chỉ chạy khi `time >= morning.time && time <= lastSlot`; cài đặt thật morning 17:30, khung cuối 16:30.
- Dữ liệu đủ: `stats_hourly` có POS × ngày × giờ × seller × marketer (cộng dồn được); team MKT của marketer lấy từ Chia team MKT.
  Đọc sổ này nhẹ, không quét `raw_pos_orders` ban ngày (luật 7/12: tính nặng chỉ ban đêm).

## Làm gì
1. Sửa khung giờ: cảnh báo chạy theo giờ làm việc trong cài đặt Zalo (idleFrom–idleTo, mặc định 08:00–22:00), không phụ thuộc giờ báo cáo sáng. (nhánh claude/canh-bao-chot)
2. Mỗi 15 phút, đơn tạo hôm nay, chỉ người bán Sale (đơn có marketer): mỗi cặp Sale × team MKT có số nhận, số đã chốt, %.
   Cách tính chốt giữ như web (đơn lên hôm nay đã chốt ÷ đơn lên hôm nay).
3. Báo một Sale khi có cặp Sale × team MKT: (a) ≥ 5 số, (b) < 40%, (c) thấp hơn mức chung của chính team MKT đó hôm nay ≥ 10 điểm.
   Cả 3 con số chờ anh chốt. Nguồn thấp với mọi Sale thì không quy cho Sale (tuỳ anh: tin "nguồn yếu" riêng cho leader MKT).
4. Tin Zalo, mỗi Sale một khối: mọi nguồn của bạn đó hôm nay (số chốt/số nhận, %, mức chung của nguồn), dòng thấp đánh dấu,
   một câu gợi ý "cân nhắc tạm tắt chia số nguồn X cho bạn này". Giữ cảnh báo cũ (tổng của Sale) trong cùng tin.
5. Người nhận: leader/mentor team Sale (như cũ). Tuỳ anh thêm anh và leader MKT. Mỗi cặp chỉ báo 1 lần mỗi khung.
6. Web: bảng "Sale × nguồn MKT" ở trang Sale (tô đỏ dưới 40%), bấm số mở danh sách đơn, giữ bộ lọc.
7. Chạy thử 1 ngày: chỉ gửi anh, rồi mới gửi leader.
8. KHÔNG làm trong plan này: tắt/bật chia số trên Pancake từ Zalo/web (ghi Pancake thật, cần plan riêng).

## Chi phí
Đọc stats_hourly hôm nay mỗi 15 phút (vài trăm dòng), không thêm bảng, không ghi thêm ngoài khoá trạng thái app_settings.

## Kiểm
- Test: lịch 17:30/16:30 vẫn chạy 10:15, không chạy 22:15; chọn cặp đúng 3 điều kiện; nguồn yếu chung không báo Sale; không báo lặp trong khung.
- typecheck, test, lint (không thêm lỗi), build, build:pc. Ảnh tin mẫu bằng số ảo.

## Chờ anh chốt
Ngưỡng 40%? tối thiểu 5 số? so với mức chung nguồn lệch 10 điểm? số hôm nay hay cộng 3 ngày? người nhận thêm anh / leader MKT? chạy thử gửi anh trước?

## Anh chốt (08/12/2026 8h07 "ok plan chốt theo nguồn")
Đơn tạo hôm nay, chỉ Sale, đơn có Marketer. Cặp Sale × team MKT (team theo Chia team MKT) đánh dấu khi ≥ 5 số, < 40% và thấp hơn
mức chung của team MKT đó hôm nay ≥ 10 điểm. Nguồn thấp với mọi Sale: tin "nguồn yếu" riêng cho leader MKT. Mỗi cặp 1 lần mỗi khung.
Chạy thử: cờ alertTrial trong zalo_settings_v1 (app_settings), MẶC ĐỊNH BẬT: mọi tin cảnh báo (cả cảnh báo cũ) chỉ gửi chủ hệ thống,
đầu tin "[Thử]"; tắt ở Giao việc → Zalo → Cài đặt thông báo thì gửi leader / mentor Sale và leader / mentor MKT.

## Chỗ khác plan khi làm (Đầu não đồng ý 08/12/2026 8h08)
- Sổ stats_hourly chỉ có tới hết HÔM QUA (dựng ban đêm, lib/reports/so-theo-gio.ts "Hôm nay KHÔNG dựng trong ngày"), nên cảnh báo
  hôm nay đọc đơn gốc chỉ của hôm nay qua chỉ mục idx_raw_orders_pos_created (pos_id, created_at): MỘT câu cho mọi POS mỗi 15 phút,
  gom seller × marketer, chỉ chạy khi có người nhận, ghi log thời gian câu ("zalo chot nguon <ms> <số dòng>").
- Bảng web: các ngày trọn đã có sổ đọc stats_hourly (created_orders, closed_orders theo giờ tạo), phần còn lại đọc đơn gốc như trên.
- "Nguồn yếu chung": ít nhất 2 Sale có ≥ 5 số của nguồn và mọi Sale đó đều < 40%. Cặp của nguồn yếu không đánh dấu cho Sale.
- Marketer không thuộc team MKT nào gộp thành nguồn "Không thuộc team MKT".
- Leader MKT nhận tin: tài khoản phụ trách team (leaderUserId / mentorUserId) hoặc mã POS người cầm team (leaderPosId / mentorPosId)
  đã gắn Zalo. Team MKT lấy từ web nhân sự chưa có trường này thì chưa có người nhận (chỉ gửi khi chạy thử, cho chủ hệ thống).
- Code: lib/reports/sale-nguon.ts, lib/zalo/alert-recipients.ts, lib/zalo/zalo-tick.ts, app/sale-nguon-block.tsx,
  app/api/reports/sale-nguon/route.ts; test tests/chot-theo-nguon.test.ts.
