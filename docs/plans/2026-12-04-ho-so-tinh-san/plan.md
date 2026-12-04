# Hồ sơ nhân sự: tính sẵn ban đêm, bấm vào là ra ngay

Ngày 4/12/2026, anh Vũ 8h14: "đừng chờ đến khi t ấn vào mới tính toán, có thể đêm, hoặc 2-3h sáng ... tính toán cho từng người ... tháng này, tuần, ngày, hôm qua ... dài hơn thì từ đầu đến cuối, tính sẵn các bộ lọc đơn giản".

## Hiện trạng
- `app/api/reports/staff-profile/route.ts`: mỗi lần bấm mới tính.
  - Hồ sơ chính (`lib/reports/staff-profile.ts`, 24 tháng, xếp hạng cả bộ phận, huy hiệu, thâm niên) nhớ 5 phút.
  - Khối "Theo kỳ" (`staff-profile-period.ts`) tính lúc bấm; kỳ dài hơn 62 ngày phải chờ tính nền.
- Số đọc từ bảng tính sẵn theo ngày (stats_daily*), nhưng xếp hạng và huy hiệu đọc cả bộ phận, nên người đầu tiên bấm phải chờ.

## Cách làm
0. Đo trước, chỉ đọc, sau 8h30: thời gian mở hồ sơ và từng kỳ của 3 người (Sale, CSKH, MKT) trên web thật.
1. Việc đêm 03h15, sau sao lưu 02h30. Tính cho mọi người trong danh sách Hồ sơ (Sale, CSKH, MKT), POS = tất cả:
   - hồ sơ chính;
   - các kỳ: hôm qua, 7 ngày, tuần này, tuần trước, tháng này, tháng trước, năm nay, từ đầu tới hôm qua.
   Lưu kết quả vào bảng nhớ mới `staff_profile_cache` (khoá: người, POS, kỳ; nội dung JSON; giờ tính).
2. Khi bấm:
   - có bản tính sẵn thì trả ngay, số tới hết hôm qua;
   - số riêng hôm nay tính nhanh rồi cộng vào kỳ có hôm nay (một ngày, nhẹ);
   - ghi nhỏ "tính sẵn lúc 3h15".
   Chọn POS khác hoặc kỳ tùy chọn thì tính như hiện nay.
3. Có sửa số cũ (tính lại bảng ngày, đổi team): đêm sau tự tính lại. Chủ hệ thống có nút "Tính lại hồ sơ" để chạy ngay khi cần.
4. Không đổi cách tính số nào. Bản tính sẵn và bản tính tay phải ra cùng số (có test).

## Kiểm
- Test: bản tính sẵn bằng bản tính lúc bấm cho dữ liệu ảo; cộng phần hôm nay đúng; hết hạn thì tính lại.
- Cloud: typecheck, lint (nền 1166), test đủ, build + build:pc.
- Sau khi lên: PC đo lại như bước 0; đêm đầu theo dõi thời gian chạy và RAM.

## Chi phí, rủi ro
- Chạy trên PC lúc không ai dùng, ước 150–200 người × 9 kỳ, mỗi người vài trăm mili giây, tổng khoảng 10–20 phút.
- Bảng mới cỡ vài MB. Cần migration thêm bảng (`drizzle/`), PC thêm bảng lúc chạy như cột source_customer_id.
- Không đụng giờ báo cáo 8h.

## Lên web
PC dựng thư mục mới, sao lưu chay-node, tránh 30 phút quanh 8h, 12h, 17h, 22h. Đêm đầu chạy 03h15.

## Bổ sung từ PC (đọc code + log, 4/12)
- Log có lần mở hồ sơ chậm 4s, 22s, 46s. Ba chỗ chậm: huy hiệu (`badgeBook`) và thâm niên (`staffTenure`) tính lại cho cả công ty mỗi lần mở một người; khối "Theo kỳ" có lúc đọc đơn gốc.
- Cách cất (thay cho "mỗi kỳ một dòng"): mỗi người một dòng trong `staff_profile_cache` gồm
  (a) hồ sơ chính; (b) "sổ ngày": mỗi ngày × mỗi POS có tài khoản các số cộng được (DT chốt, đơn chốt, đơn lên, đơn lên đã chốt, hủy, xoá) tới hết hôm qua; (c) sản phẩm theo tháng.
  Mọi kỳ và mọi lựa chọn POS chỉ cộng trong bộ nhớ, nên chọn POS riêng cũng ra ngay.
- Bộ lọc: Hôm nay, Hôm qua (mới), 7 ngày, Tuần này (mới), Tháng này, Tháng trước, Từ đầu đến nay (mới), Tùy chọn.
- Việc đêm: bắt đầu SAU khi sao lưu đêm 02h30 xong, dừng trước 05h00; mỗi lượt vài giây rồi nghỉ; chưa xong thì đêm sau làm tiếp. Huy hiệu, thâm niên tính một lần cho cả công ty.
- Khi bấm: trả số tính sẵn ngay ("Số lúc 03:xx · đang cập nhật"), tính lại 3 ngày gần nhất ở nền rồi thay số và ghi đè bản tính sẵn.
- Công tắc biến môi trường tắt việc đêm; tắt thì tính như cũ. Bảng trống/hỏng thì tính như cũ.
- Tiêu chí xong: mở hồ sơ bất kỳ dưới 1 giây kể cả "Từ đầu đến nay"; số khớp cách cũ (test so từng bộ lọc, 1 POS và nhiều POS, Sale/CSKH/MKT); đêm đầu xong trước 05h00; ban ngày không có dòng chậm từ việc đêm.
- Thứ tự: lên bản ghi chú f4925b81 trước, hồ sơ tính sẵn sau.
