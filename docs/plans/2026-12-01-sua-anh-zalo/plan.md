# Sửa ảnh báo cáo Zalo cho sếp: chữ bị đè, Vận đơn thêm hãng

Anh Vũ duyệt 01/12/2026 13h38 ("ok plan sửa ảnh Zalo, ok PC build và lên web thật").

## Vấn đề
1. Ảnh Marketing, bảng "TOP 5 MARKETING": cột Marketer chỉ rộng 30% nên tên dài (mã + họ tên + hậu tố) tràn đè lên cột Team.
2. Ảnh Vận đơn: bảng "THEO HÃNG VẬN CHUYỂN" chỉ có hãng có đơn đi trong khoảng giờ báo cáo, nhìn thiếu. Anh muốn thấy thêm các hãng khác nếu có.

## Cách làm
Nhánh `claude/sua-anh-zalo` từ `claude/them-2-pos` (bản đang chạy).

### Bước 1: không đè chữ (`app/zalo-boss-image.tsx`)
- Linh kiện `Table`: mọi ô chữ một dòng, `overflow: hidden`, `textOverflow: ellipsis`, `whiteSpace: nowrap` (ô số giữ nguyên). Sửa ở linh kiện chung nên cả 5 ảnh đều hết đè.
- Bảng Top 5 Marketing: nới cột Marketer (khoảng 40%), thu cột Team và các cột số cho vừa 100%.
- Soát 4 ảnh còn lại bằng tên dài trong dữ liệu ảo.
- Xong khi: tên 40 ký tự không đè cột bên cạnh ở cả 5 ảnh. Kiểm: chụp `/api/zalo/xem-bao-cao-sep?trang=...&sang=1` bằng dữ liệu ảo.

### Bước 2: bảng "TỪ NGÀY 1 THEO HÃNG" ở ảnh Vận đơn
- `lib/zalo/boss-data.ts`: gọi thêm `vanDonCarriers(posIds, ngày 1, day, cut)` (hàm có sẵn), đưa vào `ship.month`: mỗi hãng `{ name, orders, delivered, returned, cancelled }`. Số lưu cũ không có trường này thì ảnh bỏ bảng.
- `app/zalo-boss-image.tsx`: thêm bảng dưới bảng theo hãng, cột: Hãng, Đơn chuyển đi, Đã nhận, Hoàn, Hủy. Chỉ hiện hãng có đơn trong tháng. Tên gọi theo quy tắc Vận đơn (không gọi là bán hàng, doanh thu).
- Chú thích chân ảnh thêm một câu: bảng tháng tính đơn chuyển đi từ ngày 1 tới mốc báo cáo, mọi người lên đơn.
- Test trong `tests/` cho phần ghép `ship.month` (logic mới trong `lib/`).
- Xong khi: dữ liệu ảo có từ 3 hãng trong tháng thì bảng ra đủ 3 dòng, tổng Đơn chuyển đi khớp `vanDonCarriers`.

## Chi phí
Thêm một câu đọc `raw_pos_orders` theo `first_sent_at` cho khoảng từ ngày 1, mỗi mốc báo cáo một lần (4 lần/ngày). Web chạy trên PC, không tốn Cloudflare.

## Không làm
Không đổi cách tính số nào đang có. Không sửa migrations, workflows.

## Kiểm và lên
Cloud: typecheck, lint không tăng, test, build, chụp 5 ảnh. Gửi anh hình thật, rồi PC build thư mục mới và lên (tránh 16h30–17h30).
