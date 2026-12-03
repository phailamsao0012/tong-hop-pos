# Trang "Trong ngày · chốt nóng" tính theo ngày tạo đơn

Anh Vũ 03/12/2026 9h14: "toàn công ty giờ tính theo đơn tạo rồi" (sau khi thấy Số đã nhận HÔ HẤP - COMBO 2 web 16, Pancake "Hôm nay" 10).

## Vấn đề
Plan `2026-11-27-doanh-thu-ngay-tao` đã đổi doanh thu toàn web sang ngày tạo đơn nhưng giữ trang Trong ngày · chốt nóng theo giờ giao người bán (`seller_assigned_at`) và giờ chốt (`first_closed_at`). Đơn cũ được chia lại trong ngày bị đếm vào "Số đã nhận" (3/12: 6 đơn tạo 27/11–2/12), kéo tỷ lệ chốt xuống và lệch Pancake.

## Định nghĩa mới
Nhóm đơn của ngày (hoặc ca) = đơn TẠO trong ngày/ca theo giờ VN, đã có người bán, không phải đơn xoá.
- **Số đã nhận**: số SĐT không trùng trong nhóm đó, theo POS. Tính cho người bán đang gán trên đơn.
- **Số đã chốt**: trong nhóm đó, SĐT có đơn đã xác nhận trở đi (trừ hủy), tính cho người chốt.
- **Tỷ lệ chốt nóng** = Số đã chốt ÷ Số đã nhận. **Số đơn chốt nóng**, **Giá trị đơn chốt**: các đơn đã chốt trong nhóm.
- **Biểu đồ Theo giờ**: theo giờ tạo đơn. "So cùng ca hôm qua": cùng định nghĩa cho hôm qua.
- Đơn cũ chia lại trong ngày: không tính vào số nhận; nếu chốt trong ngày thì không cộng vào trang này (vẫn có trong doanh thu theo ngày tạo của ngày tạo đơn đó).
Kiểm với 03/12 HÔ HẤP - COMBO 2: số nhận 10, số chốt 5, khớp Pancake lọc "Hôm nay".

## Phạm vi code
`lib/reports/live-report.ts`, `lib/reports/shift-report.ts`, `lib/kpi/hot-close.ts` và chỗ gọi (API `reports/live`, `reports/shift`, ảnh Zalo nếu dùng). Chữ giải thích trên trang đổi thành "theo ngày tạo đơn". App iPhone/Android đọc cùng API nên tự đổi.
Không đổi: Vận đơn, lịch sử trạng thái, giờ chốt ở trang chi tiết đơn.

## Kiểm
Test mới trong `tests/`: đơn tạo hôm trước giao hôm nay không vào số nhận; đơn tạo hôm nay chốt hôm nay vào cả hai; mỗi SĐT một lần. Cloud: typecheck, lint không tăng, test, build, chụp trang với dữ liệu ảo. PC: đối chiếu số thật 03/12 HÔ HẤP - COMBO 2 và một POS lớn với Pancake lọc Hôm nay (chỉ đọc), gửi anh hình trước khi lên.

## Chi phí
Web chạy trên PC; truy vấn đổi điều kiện ngày, dùng chỉ mục sẵn có theo `pos_id` và ngày tạo; không bảng mới, không tính lại lịch sử.
