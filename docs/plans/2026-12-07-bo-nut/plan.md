# Bộ nút ấn thống nhất (7/12/2026, chờ anh ok)

Anh 10h16: "giao diện nút ấn, hệ thống nút ấn bên mình khá rối, có phương án nào đề xuất không".

## Hiện trạng (chụp 58 trang bản 2c2cc3c0, số ảo)
- 192 kiểu nút (kể cả số bấm được); 3 hệ chạy lẫn: lớp `.btn` (globals.css), `components/ui/button.tsx` (outline/ghost/plain/destructive), nút tự đặt kiểu Tailwind.
- Bộ chọn 9 kiểu (`.seg`, `.poschip`, `.pos-vien`, nút xanh đặc...), cao 20–32px. "Xuất Excel" 3 kiểu. Nút nguy hiểm không đồng nhất màu.
- Sale > Nhân viên còn chọn bộ phận bằng menu thả, trái luật (POS, bộ phận, kỳ luôn là viên bấm thẳng).

## Đề xuất (hình: Artifact 6H2fpxXwZ2YujbaXcyybaY)
- 4 loại: Chính (nền xanh chủ đạo, tối đa 1/khối), Phụ (viền), Nhẹ (chỉ chữ), Nguy hiểm (chữ đỏ, luôn hỏi lại).
- 2 cỡ: 36px thường, 28px trong bảng; màn cảm ứng tối thiểu 40px.
- 1 kiểu viên chọn cho POS, bộ phận, kỳ, cách xem; 1 kiểu tab gạch chân; số bấm được gạch chấm.
- Bộ lọc bên trái, nút việc bên phải.

## Bước
1. Linh kiện chung (gộp `.btn` và Button shadcn về một bộ, giữ tên lớp cũ trỏ vào bộ mới để không vỡ trang). Áp thử Điều hành + Sale. Ảnh trước/sau máy tính 1920 và điện thoại 412.
2. Anh ok ảnh thì thay dần các trang, mỗi đợt vài trang, có ảnh trước/sau. Không đổi số, không đổi vị trí khối.
3. Sửa menu thả bộ phận ở Sale > Nhân viên thành viên bấm thẳng.
4. Luật lint: cấm `<button>` tự đặt kiểu ngoài bộ chung (lint ≤ chuẩn hiện tại).
Kiểm: 4 lệnh; so API báo cáo giống bản cũ; không thanh kéo ngang ở 412px.

## Chốt 11/12/2026: anh Vũ chọn kiểu C
- Mẫu chuẩn là `bo-nut-c.html` trong thư mục này (thay cho mẫu cũ). Lấy đúng màu, bóng, bo góc, cỡ 40px / 32px, trạng thái hover, focus, bấm, tắt và đang chạy.
- Giữ nguyên cách chia 4 loại × 2 cỡ, cộng viên chọn và tab, như phần trên của plan.
