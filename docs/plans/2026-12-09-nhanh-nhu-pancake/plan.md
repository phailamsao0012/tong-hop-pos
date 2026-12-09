# Nhanh như Pancake (kỹ thuật)

Anh Vũ duyệt 09/12/2026: "ok plan nhanh như pancake, build và lên web thật" và "nạp khách cũ chạy đêm".
Plan cho anh: Artifact DWQ8HGEiDu188JAKvgxSHe. Nền: 4ee3fca7 (claude/toc-do-buoc-1). Không đổi con số hay cách tính.

## Đợt A (nhánh `claude/nhanh-a`, lên trong ngày, ngoài mốc ảnh Zalo)

| Việc | Làm gì | Xong khi | Kiểm |
|---|---|---|---|
| A1 | Số "lần cuối" trong trình duyệt (`app/use-api.ts`, đã có từ trước): hạn còn 24 giờ (trước 7 ngày); không lưu API nhân sự / lương / tài khoản; khoá theo URL + mã người dùng; xoá khi đăng xuất (đã có). | Mở lại trang hiện số cũ kèm "Đang hiện số lúc HH:MM · đang lấy số mới nhất…", rồi thay số mới | `tests/nhanh-a.test.ts` (luật lưu) |
| A2 | Làm nóng sau đồng bộ cho Tổng quan, Điều hành, Marketing, Khách hàng, Tổng quan Sale / CSKH: chạy đúng route với phiên người vừa xem (trong bộ nhớ tiến trình, 30 phút), trên làn nặng, ngân sách thời gian; khoá cache gồm `cacheScopeFor`. | Người mở sau lượt đồng bộ trúng cache | `tests/report-warm.test.ts` |
| A4 | Tự làm mới chỉ khi tab đang hiện; hiện lại sau khi ẩn thì tải một lần. Gộp lượt `/api/reports/overview` trùng URL trong trình duyệt. | Tab ẩn 0 lượt gọi | test luật gộp |
| A5 | Nạp khách cũ (vòng duyệt / nạp lịch sử khách) chỉ chạy 22h30–05h30 giờ VN; đồng bộ đơn mới chạy cả ngày. Giờ cấu hình ở một hằng số. | Ban ngày 0 lượt nạp khách cũ | test theo giờ |
| A6 | PC ghi log câu D1 từ 1 giây (chờ + chạy): nguồn (đường dẫn / cron / alarm), luồng, ms, 200 ký tự SQL; không ghi giá trị bind. | Log có đủ trường | `tests/nhanh-a.test.ts` |

## Đợt B (nhánh `claude/nhanh-b` trên A, chạy đêm, báo Đầu não trước khi chạy trên DB thật)

Tách `raw_pos_orders.raw_json` (~4,3 GB) sang bảng riêng; sửa mọi chỗ đọc / ghi; script đêm: sao lưu, chép theo lô, đối chiếu số dòng + mẫu băm, làm rỗng cột cũ, VACUUM; giới hạn thời gian từng bước, ước thời gian web dừng, đường quay lại. Chi tiết viết thêm khi làm.

Lệnh kiểm: `pnpm typecheck`, `pnpm test`, `pnpm lint` (≤ 1165), `pnpm build` + `pnpm build:pc`.
