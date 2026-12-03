# Lịch gửi báo cáo Zalo cho sếp: 6 mốc trong ngày + tổng kết hôm qua lúc 9h30

Ngày 3/12/2026, anh Vũ 16h22.

## Yêu cầu
- Doanh số Sale và MKT trọn ngày hôm qua: gửi lúc 9h30 (hiện gửi lúc 8h).
- Báo cáo trong ngày, mỗi mốc tính từ 0h tới giờ đó: 8h, 10h, 12h, 15h, 17h, 22h (hiện 8h, 12h, 17h, 22h).

## Hiện trạng
- `lib/zalo/zalo-tick.ts`: sếp nhận báo cáo theo giờ báo cáo sáng (8h: 2 lượt, tổng kết hôm qua rồi 0h–8h) và các giờ báo cáo ca (12h, 17h, 22h). Leader dùng chung các giờ này.
- `lib/zalo/report-schedule.ts`: lịch lưu ở Giao việc → Cài đặt báo cáo, mục `boss` chỉ có bật/tắt.
- Lệnh gửi ngay `zalo_boss_now_v1` chỉ nhận giờ 08|12|17|22.

## Cách làm
1. `report-schedule.ts`: mục `boss` thêm `times` (mặc định 08:00, 10:00, 12:00, 15:00, 17:00, 22:00) và `yesterdayTime` (mặc định 09:30). Lịch sếp tách khỏi lịch leader: leader giữ 8h/12h/17h/22h như cũ.
2. `zalo-tick.ts`:
   - tới giờ trong `boss.times` thì gửi sếp 5 ảnh, số từ 0h tới giờ đó, so cùng giờ hôm qua (như mốc 12h hiện nay);
   - tới `yesterdayTime` thì gửi tổng kết trọn ngày hôm qua: ảnh Sale và ảnh Marketing;
   - lúc 8h bỏ lượt tổng kết hôm qua của sếp, chỉ gửi 0h–8h;
   - ghi đã gửi theo từng giờ để không gửi trùng; hàng chờ ảnh giữ nguyên (chưa có ảnh thì chờ, không gửi chữ).
3. Trang Cài đặt báo cáo: thêm ô giờ báo cáo sếp và giờ tổng kết hôm qua.
4. Lệnh gửi ngay nhận thêm các giờ 10, 15 và 09:30.

## Kiểm
- Test: lịch mặc định ra đúng 6 mốc + 9h30; 9h30 chỉ 2 ảnh Sale, MKT của hôm qua; 8h không còn tổng kết; leader vẫn 4 mốc; không gửi trùng.
- Cloud: typecheck, lint (nền 1166), test đủ, build + build:pc; chụp 2 ảnh 9h30 và ảnh mốc 10h, 15h bằng dữ liệu ảo.

## Chi phí
Thêm 2 mốc + 1 lượt mỗi ngày, mỗi lượt vài truy vấn đọc trên PC. Không đáng kể.

## Lên web
PC dựng thư mục mới, sao lưu chay-node, lên sau 17h30 hôm nay (tránh mốc 17h, 22h). Lịch mới chạy từ 8h sáng mai.

## Thêm (anh 16h28): ảnh Marketing
5. Ô "Số new" mỗi team và ô SỐ NEW đầu ảnh thêm một dòng nhỏ chia theo POS bằng ký hiệu đã duyệt (`lib/shared/pos-short.ts`): ví dụ "SVG 60 · OXY 25 · BN 15". Chỉ ghi POS có số, nhiều trước. Cùng định nghĩa số new hiện tại, chia theo POS của đơn; một SĐT về nhiều POS thì đếm ở mỗi POS. Chân ảnh ghi nghĩa ký hiệu. Top 5 giữ nguyên.
6. Bỏ cột "DT đã nhận" khỏi bảng Marketing theo team trong ảnh.
Mẫu hình (số minh hoạ): https://claude.ai/artifact/CdAiyfBnYDXPRTe7Eeoj5C
