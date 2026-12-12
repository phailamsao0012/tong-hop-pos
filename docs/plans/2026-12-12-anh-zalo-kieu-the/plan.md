# Ảnh báo cáo Zalo kiểu thẻ (anh Vũ chốt 12/12/2026 7h46, màu xanh lá)

## Anh chốt
- Vẽ lại MỌI ảnh báo cáo bot Zalo đang gửi theo kiểu thẻ trong `mau-the.html` (lấy từ mẫu "Zalo ZBS Studio" anh gửi), màu **xanh lá** (`.c.green`: #186932 / #11522a / nền nhạt #e9f3e1).
- **Giữ nguyên mọi thông tin đang có**: không bỏ ô số, bảng, cột, dòng so sánh, màu cảnh báo, dòng "Cần kèm", ghi chú chân ảnh. Chỉ đổi cách trình bày.

## Kiểu thẻ (lấy đúng số đo trong mau-the.html, phóng theo khổ ảnh 1080)
- Đầu thẻ: ô logo vuông "MG" xanh lá + "MEGATECH" in hoa + "Hệ thống báo cáo tự động" xám, nhãn góc phải (bộ phận / khung giờ).
- Tiêu đề in hoa đậm, 1 câu "Kính gửi <tên người nhận>, …" nêu khoảng giờ và phạm vi (thay dòng phụ cũ, giữ đủ ý: khoảng giờ, so với gì, phạm vi POS).
- Các ô số lớn cũ → các dòng nhãn–số (nhãn xám trái, số phải; số chính xanh lá đậm, tốt xanh, xấu đỏ). Dòng phụ của ô (so hôm qua, KPI tháng…) giữ nguyên, để dưới số hoặc trong ngoặc.
- Mỗi bảng cũ giữ đủ cột, đổi sang kiểu bảng nhẹ cùng thẻ: tiêu đề nhỏ in hoa xám, đường kẻ #f1f5f9, cột số canh phải, ô đỏ/xanh như cũ.
- Ghi chú cảnh báo, "Cần kèm" giữ nguyên chữ, đặt trong hộp nền nhạt.
- Cuối thẻ: nút xanh lá (chỉ là hình) "Xem chi tiết: posmegatech.com › <trang>" và nút xám "Báo cáo tiếp theo lúc <giờ>" (hoặc ghi chú chân ảnh cũ nếu không có mốc sau). Ghi chú định nghĩa số ở chân ảnh giữ nguyên.

## Phạm vi
1. `app/zalo-boss-image.tsx`: 5 ảnh sếp (Tổng quan, Sale, CSKH, Marketing có ký hiệu sản phẩm, Vận đơn + Vận đơn tháng) và Part1/Part2 nếu còn dùng.
2. `app/zalo-morning-image.tsx`, `app/zalo-slot-image.tsx`, `app/zalo-goi-image.tsx` (ảnh leader, ảnh sáng, gói báo cáo từng người).
3. Không đổi số, cách tính, lịch gửi, người nhận. Không đổi tin chữ ở đợt này.

## Kiểm
- typecheck, test, lint (≤ 1164), build, build:pc.
- Test so nội dung: với cùng BossData ảo, mọi chuỗi số/nhãn có ở ảnh cũ phải có ở ảnh mới (lấy text từ cây JSX trước/sau).
- Artifact TRƯỚC/SAU từng loại ảnh, số ảo, cùng dữ liệu, có bảng đối chiếu "thông tin cũ → nằm ở đâu trên thẻ mới".
- Chiều cao ảnh tính lại đúng (bossImageHeight), không cắt chữ khi nhiều POS / nhiều team.
