# Ảnh Vận đơn gửi sếp: chỉ 17h, số cả tháng theo dự án × Sale / CSKH

Anh Vũ 06/12/2026 chuyển ý sếp (05/12): ảnh Vận đơn khó hiểu ("này là tổng đúng không"); sếp muốn biết **trong tháng**
(từ ngày 1 tới cuối tháng) bao nhiêu đơn xuất đi, **của Sale và CSKH, từng dự án**; ảnh Vận đơn **chỉ gửi 1 lần/ngày lúc 17h**.

## Hiện trạng
- `lib/zalo/boss-report.ts`: kiểu 5 ảnh gửi đủ 5 trang (tong, sale, cskh, mkt, vandon) ở mọi mốc 8h/10h/12h/15h/17h/22h.
- Ảnh Vận đơn (`app/zalo-boss-image.tsx`, trang `vandon`): 4 ô (đơn / DS chuyển đi từ 0h tới mốc, hoàn / hủy tháng),
  bảng "Theo hãng vận chuyển" (0h tới mốc), bảng "Từ ngày 1 theo hãng".
- Số lấy ở `lib/zalo/boss-data.ts` qua `vanDonCarriers` (đơn gửi lần đầu `first_sent_at` trong kỳ, bỏ đơn xoá status 7).

## Thay đổi
1. **Lịch:** trang `vandon` chỉ có trong lượt 17h. Các mốc khác gửi 4 ảnh (Tổng quan, Sale, CSKH, MKT), số thứ tự "1/4…".
   Lệnh gửi thử giữ nguyên (gửi đủ trang khi có "five").
2. **Ảnh Vận đơn mới (tiêu đề ghi rõ là số TỔNG CẢ THÁNG):** "MEGATECH · Vận đơn tháng 12 · từ 01/12 tới 17h hôm nay · tất cả dự án".
   - 4 ô: Đơn xuất đi (tháng) · Doanh số chuyển đi (tháng) · Hôm nay 0h–17h (đơn) · Hoàn / Hủy (tháng, %).
   - Bảng chính **THEO DỰ ÁN (tháng)**: Dự án | Sale | CSKH | Khác | Tổng đơn | DS chuyển đi; dòng cuối **Tổng cộng** đậm.
     Dự án = POS (Siêu Vô Gạo, Apex, Thủy sản, Bio Nano, Megaroot, Oxytetra, Hô hấp…), chỉ POS có đơn.
     Sale / CSKH theo **người lên đơn** (seller_id), cùng cách chia bộ phận của trang Vận đơn (`deptFor`, web nhân sự thắng Pancake).
     "Khác" = người lên đơn không thuộc Sale / CSKH; cột ẩn khi bằng 0, để Tổng luôn khớp.
     **Anh Vũ 06/12 8h57: "nếu có Khác phải ghi rõ ràng"** → khi Khác > 0, ngay dưới bảng có dòng "Khác gồm: …" chia theo nhóm
     (Vận đơn tự lên đơn · Sàn · Người chưa gắn bộ phận · Đơn không có người lên đơn), mỗi nhóm ghi số đơn và tên tối đa 3 người nhiều đơn nhất
     (tên lấy lúc vẽ ảnh, không ghi vào repo).
   - Bảng phụ **THEO HÃNG (tháng)** giữ như cũ (Đơn xuất đi / Đã nhận / Hoàn / Hủy), thu nhỏ.
   - Bỏ bảng "Theo hãng vận chuyển" 0h tới mốc (thay bằng ô "Hôm nay").
   - Chú thích cuối ảnh 2 dòng: "Đơn xuất đi = đơn giao cho hãng vận chuyển lần đầu trong tháng (theo ngày chuyển đi), số riêng
     của Vận đơn, không cộng vào doanh thu."
3. **Số:** hàm mới `vanDonByPos(posIds, monthStart, day, cut)` trong `lib/reports/van-don-carriers.ts`: một câu SQL
   GROUP BY pos_id, seller_id (cùng điều kiện `first_sent_at`), ghép bộ phận ở JS. Đọc D1 thêm 1 câu/ngày (chỉ lượt 17h), không đáng kể.
   Không đổi trang Vận đơn trên web, không đổi số nào khác.

## Bước và cách kiểm
| Bước | Việc | Xong khi |
|---|---|---|
| 1 | `vanDonByPos` + test (Sale/CSKH/Khác, tổng khớp `vanDonCarriers`) | test đạt |
| 2 | `BossData.ship.byPos`, lịch: trang vandon chỉ lượt 17 | test `bossImages` 17h có 5 ảnh, 10h có 4 |
| 3 | Vẽ ảnh mới trong `app/zalo-boss-image.tsx` | ảnh demo 2K + điện thoại gửi anh |
| 4 | typecheck, lint ≤ 1165, test, build | đủ 4 lệnh đạt |
| 5 | PC build thư mục mới, lên web ngoài giờ báo cáo | anh ok |

## Hỏi anh
- ~~Cột "Khác"~~: anh trả lời 06/12: giữ, ghi rõ gồm ai (xem trên).
- Bảng "Theo hãng (tháng)": giữ dưới bảng dự án (đề xuất) hay bỏ?
