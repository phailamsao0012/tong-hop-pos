# Plan: gộp ảnh Zalo cho vừa hạn mức 3.000 tin/tháng

Anh Vũ 17/12 12h26: "chữ tối ưu lại, không cần dài dòng đâu, tối ưu ở ảnh cho t là được".
Ảnh mẫu dùng số ảo.

## Vì sao phải làm
- Zalo Bot gói miễn phí: **3.000 lần gửi mỗi tháng cho mỗi bot**. Ảnh kèm chữ chú thích, gửi cùng một lần, tính 1 tin.
- Bot Megatech bị chặn từ 12h01 17/12 (lỗi 429 "hết hạn mức tháng"). Từ giờ tới hết tháng báo cáo Zalo không tới ai.
- Ngày 16/12 bot gửi **242 ảnh**: ảnh sếp 104, ảnh gói tự chọn 62, ảnh team leader 76. Tin chữ gần như không có. Cả tháng là khoảng 7.300 lần, gấp 2,4 lần hạn mức.
- Lý do tốn: mỗi mốc, mỗi người nhận 3 đến 5 ảnh rời. Ảnh sếp tách Tổng quan, Sale, CSKH, MKT, Vận đơn; ảnh dài bị chia trang; người nhận nhiều team thì mỗi team 1 ảnh.

## Trước / sau
![Trước: 1 mốc 4 tin](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-17-gop-anh-zalo/anh/truoc-4-tin.jpg)
![Sau: 1 mốc 1 tin](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-17-gop-anh-zalo/anh/sau-1-tin.jpg)

Ảnh gộp đầy đủ (bấm vào để phóng to):

![Ảnh gộp](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-17-gop-anh-zalo/anh/sau-anh-gop-day-du.jpg)

## Làm gì
**G1. Mỗi người, mỗi mốc chỉ 1 ảnh.**
- Mọi ảnh một người nhận ở cùng một mốc (ảnh sếp các trang, ảnh gói tự chọn các trang, ảnh từng team) ghép thành **1 ảnh dài**, nối từ trên xuống, giữa các phần có vạch ngăn.
- Ảnh team rộng 720 thì xếp 2 team một hàng cho đỡ dài, như ảnh mẫu.
- Nội dung, số liệu và cách tính trong ảnh giữ nguyên, chỉ đổi cách đóng gói.

**G2. Chữ chú thích 1 dòng**: ví dụ "Báo cáo 12h · 17/12". Bỏ bản chữ dài đi kèm ảnh.

**G3. Đồng hồ hạn mức trên web** (trang Giao việc › Danh bạ Zalo):
- Đếm số lần gửi trong tháng của bot, hiện "Đã gửi 1.234 / 3.000".
- Tới 2.700: gửi anh 1 tin cảnh báo (trên app).
- Tới 2.950: chỉ còn gửi ảnh cho sếp, leader tạm dừng, để không bị chặn cả tháng.

**G4. Khi Zalo chặn (429)**: không thử gửi lại liên tục nữa (hôm nay thử lại 91 lần). Dừng tới đầu tháng sau, ghi rõ lý do trên trang.

## Ước tính sau khi làm
- Khoảng 110 lần gửi mỗi ngày (11 người có Zalo × các mốc của từng người), tức khoảng 3.300 lần mỗi tháng: vẫn **hơi vượt 3.000**.
- Để vừa, chọn 1 trong 2:
  - (a) Bớt 1 mốc phụ của leader (10h15, 10h30, 16h, 17h30 hiện có thêm, khoảng 50 ảnh mỗi ngày).
  - (b) Tạo bot thứ 2, chuyển leader sang bot 2. Mỗi bot có hạn mức riêng, đã kiểm 17/12. Leader phải nhắn mã nối mới 1 lần.
- Tháng 12 còn lại: bot chính đã hết hạn mức. Muốn sếp có báo cáo ngay thì phải dùng bot thứ 2, hoặc nhận trên app.

## Điều cần thử trước khi lên
- Zalo thu nhỏ ảnh quá dài, chữ khó đọc. Vì vậy trước đây ảnh trên 2.400 px bị chia trang.
- Trước khi lên, gửi thử 1 ảnh gộp thật **chỉ tới anh**, qua bot thứ 2 do anh tạo. Anh mở trên điện thoại xem có đọc được không.
- Đọc không rõ thì chia làm 2 ảnh mỗi mốc. Như vậy vẫn giảm hơn một nửa.

## Kiểm
1. Test tự động: 1 người nhận ảnh sếp 5 trang + 2 team cùng mốc → đúng 1 lần gửi ảnh.
2. Ảnh gộp đủ mọi phần như trước, không mất số.
3. Đồng hồ hạn mức đếm đúng; tới ngưỡng thì cảnh báo và chỉ gửi sếp.
4. Gặp lỗi 429 thì không thử lại.
5. Có ảnh trước/sau gửi anh.

## Không đổi
Số liệu, cách tính, người nhận, giờ mốc (trừ khi anh chọn (a)). Không migration. Không đụng bot Order (Bot Namdzai).
