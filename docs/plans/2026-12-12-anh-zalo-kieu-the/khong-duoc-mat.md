# Danh sách KHÔNG ĐƯỢC MẤT (đọc từ bản đang chạy 63618260, 12/12/2026)

Bảng đối chiếu cũ → mới phải đi qua đủ từng dòng dưới đây.

## 0. Chung
- Gói từng người (zalo_report_goi_v1): teams, morning, slots, boss, bossYesterday, overdue, meeting, idle, alerts, custom. Không đổi.
- Giờ: sáng 8h; ca 12h/17h/22h; sếp 8,10,12,15,17,22h; hôm qua 9h30; nhắc việc 8h. Không đổi.
- Sếp: ảnh lỗi thì thử lại tới 60 phút (không gửi bản chữ thay). Leader/nhân viên: lỗi thì gửi chữ. Không đổi.

## 1. Ảnh sếp theo giờ (bộ 5 ảnh khi zalo_boss_5_anh_v1=1; Vận đơn chỉ 17h; còn bộ 2 ảnh cũ)
- Đầu: tiêu đề · khoảng giờ · "so với 0h tới Xh hôm qua" · tất cả POS. Chân "Ảnh n/5" + ghi chú cách tính.
- Chữ kèm ảnh 1: Sale DT + so + TL chốt (chênh); CSKH DT + so; MKT DT New + so + Số new (chênh); ≤4 dòng ⚠️.
- Ngưỡng: TL chốt <40% (từ 20 số) đỏ; hoàn ≥7%; hủy ≥5%. So hôm qua: xanh tăng, đỏ giảm, xám –.
- 1/5 Tổng quan: ô DOANH THU CÔNG TY (so, số đơn); 3 ô SALE/CSKH/MKT (DT, so, "KPI tháng X% · đạt/KPI"); bảng POS (DT, So, Đơn, TB đơn); CẦN CHÚ Ý ≤8 dòng.
- 2/5 Sale: ô DT (KPI), TỈ LỆ CHỐT (chênh, x/y số), ĐƠN ĐI THÁNG (hoàn, hủy); bảng POS (DT, so, Đơn, TLC, TLC so); bảng team ≤12 + "Ngoài team" cuối (DT, Đơn, Số chia, TLC, KPI%); Top 5 (Team, DT, Đơn, TLC); Cần kèm.
- 3/5 CSKH: ô DT (KPI), ĐƠN CHỐT (so), TB ĐƠN; bảng POS (DT, so, Đơn, TB); team (DT, Đơn, TB, KPI); Top 5.
- 4/5 Marketing: ô DT NEW (KPI), SỐ NEW (so, TLC, theo POS "OXY 60 · SVG 30"), CHI PHÍ QC (% DT New); bảng team MKT ≤7 (CP, DT New, so, Số new chênh + theo POS, TLC); TL CHỐT THEO SẢN PHẨM ≤8 + "N sản phẩm khác" + "Chưa rõ sản phẩm" (mã 3 chữ + ảnh SP, CP, Số new, Đơn chốt, TLC, dấu *); Top 5 marketer; Cần kèm MKT; chú giải mã POS.
- 5/5 Vận đơn: ô Đơn xuất đi tháng, DS chuyển đi tháng, Hôm nay 0h–17h, Hoàn/Hủy tháng %; theo dự án từ 01 (Sale, CSKH, [Khác], Tổng, DS, dòng tổng, "Khác gồm…"); theo hãng (Đơn xuất, Đã nhận, Hoàn, Hủy).
- Bộ 2 ảnh cũ: ảnh 1 (3 ô, Sale POS, CSKH POS, MKT team); ảnh 2 (CẦN CHÚ Ý, Top 3 mỗi bộ phận + cần kèm, đơn đi & vận đơn theo hãng).

## 2. Ảnh hôm qua 9h30: 2 ảnh Sale + MKT trọn ngày, "Tổng kết {thứ} dd/mm", "so dd/mm".

## 3. Báo cáo sáng team 8h (720px + chữ)
- DS hôm qua, so ngày trước %, so cùng thứ tuần trước % (▲▼); biểu đồ 7 ngày + nét đứt tuần trước.
- 3 ô có chênh: Đơn chốt; Sale TL chốt (điểm) / CSKH Người có đơn x/y; TB đơn %.
- KPI tháng: đạt/KPI %, thanh + vạch "đáng lẽ tới hôm nay", Vượt/Chậm, "Cần X/ngày" hoặc "chưa đặt".
- KPI2: Sale số nhận/chốt/đơn; CSKH tỷ lệ tự upsell; số lượng theo dòng SP xanh/cam (✓/✗).
- Tốt nhất top 3; Cần kèm (0 đơn; "Ai cũng có đơn"); Việc x quá hạn · y tới hạn. Họp hôm nay (chỉ chữ). Chân: cách tính.
- Các mục bật/tắt được; danh sách "Không báo cáo" bị bỏ khỏi phần theo người.

## 4. Ca 12h/17h/22h: như ảnh sáng; "Doanh số tới 12h", so cùng giờ hôm qua và cùng giờ {thứ} tuần trước ("chưa có số"); biểu đồ ẩn khi <3 ngày; KPI = tháng tới hôm qua + hôm nay.

## 5. Ảnh tự chọn (custom, 1080px, >2400px chia trang, in phạm vi lên ảnh)
- Sale: DT, so, đơn, số chia, TLC (x/y, chênh), KPI, hoàn%, hủy%; bảng người ≤15; Top 5; Cần kèm; team (+KPI); POS.
- CSKH: DT, so, đơn, TB, KPI; người, Top 5, team, POS.
- MKT: DT New, Số new (theo POS), TLC MKT, CP, %CP/DT; team MKT; Top 5; Cần kèm MKT.
- Vận đơn: đơn và DS chuyển đi; theo hãng; theo dự án.
- Cảnh báo ≤8 dòng. Mẫu nhanh: Mentor team, Leader Sale, Leader CSKH, Marketing. Chân: cách tính.

## 6–9. Tin chữ (đợt này GIỮ NGUYÊN): cảnh báo TL chốt, theo nguồn MKT, nguồn số yếu, lâu không nhận số; việc và họp; sổ nhắc việc sếp; KPI qua bot.

## Lỗi có sẵn, sửa luôn (commit riêng, ghi trong báo cáo)
- CSKH ô "Đơn chốt so hôm qua" luôn "–" vì prevOrders = 0 (lib/zalo/boss-data.ts ~dòng 260).
- Tin nối Zalo còn chữ lịch cũ "8h (2 báo cáo), 12h, 17h, 22h" (lib/zalo/zalo-chat.ts ~dòng 309): sửa theo lịch thật.
