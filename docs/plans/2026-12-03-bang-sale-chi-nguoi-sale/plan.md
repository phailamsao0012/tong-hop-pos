# Bảng "Nhân viên trong ca" (Trong ngày · chốt nóng) chỉ hiện người Sale

Ngày 3/12/2026. Người yêu cầu: anh Vũ (chuyển lời quản lý qua Zalo).

## Yêu cầu
Bảng "Nhân viên trong ca" đang hiện cả nhân viên CSKH và tài khoản quản trị (người không mang hậu tố SALE) khi họ có đơn được chia trong ca. Quản lý muốn bỏ hai dòng đó khỏi bảng: một người CSKH và một tài khoản quản trị.

## Cách làm
1. `lib/reports/shift-report.ts`: danh sách `staff` chỉ giữ người thuộc Sale theo đúng luật xếp bộ phận đang có ở `lib/teams/team.ts` (`DEPT_OF='sale'`): hậu tố tên SALE trước, tên không hậu tố thì theo bộ phận Pancake. Người CSKH và người không xếp được vào Sale (quản trị, kho...) không có dòng.
2. Dòng "Tổng · N người" của bảng chỉ cộng người đang hiện. Dưới bảng thêm một dòng nhỏ: "Ngoài bảng: X người không thuộc Sale (CSKH, quản trị), Y số nhận, Z chốt".
3. Không đổi: ô số trên cùng, biểu đồ theo giờ, "Đơn nhận trong ca" vẫn tính mọi đơn của POS (giữ khớp Pancake "Hôm nay"). Doanh số của tài khoản quản trị ở các trang khác giữ nguyên luật cũ.
4. Bot và ảnh Zalo dùng `hotCloseByEmployee` không đổi.

## Kiểm
- Test mới trong `tests/`: dữ liệu ảo có 1 Sale, 1 CSKH, 1 quản trị cùng nhận đơn trong ca → bảng chỉ 1 dòng, tổng bảng đúng, dòng "Ngoài bảng" đúng, ô số trên cùng không đổi.
- Cloud: typecheck, lint (nền 1166), test đủ, build + build:pc, chụp trang bằng dữ liệu ảo.
- PC đọc số thật sau khi lên: bảng không còn hai người kia.

## Chi phí
Không thêm truy vấn D1, chỉ lọc trong bộ nhớ.

## Lên web
PC dựng thư mục mới, sao lưu chay-node, khởi động lại THP Web, tránh 11h30–12h30 và 16h30–17h30.
