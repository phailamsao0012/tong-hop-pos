# Bảng lương (hoa hồng) theo dự án

Sếp 5/12, anh Vũ chuyển 6/12 8h16: bảng tính lương chỉnh "thành theo dự án": Sale Mycos, CSKH Mycos, Sale gà, CSKH gà, Sale lợn, CSKH lợn, Sale thủy sản, CSKH thủy sản.
Anh trả lời 6/12 11h01: lợn = POS siêu vỗ gạo; thủy sản = POS thủy sản (anh chưa chắc tên, PC đọc tên POS đúng trong danh sách); áp từ tháng 11. Gà = BIO NANO, Mycos = Oxytetra (anh chốt 30/11).

Trạng thái: chờ anh "ok plan lương theo dự án". Người code: Tổ web tổng. Đầu não kiểm. PC build và lên.

## Hiện nay
4 cơ chế cố định trong `lib/luong/hoa-hong-rules.ts` (`MA_CO_CHE`): CSKH Gà và Mycos, CSKH Thái Nguyên, Sale Thái Nguyên, Sale. Sale xếp theo văn phòng, CSKH xếp theo team hoặc POS chính (`goiYCoCheLyDo`). Bậc lưu ở `app_settings.luong_co_che_v1`, gán tay ở `luong_gan_co_che_v1`.

## Sau khi sửa
1. **8 cơ chế = 4 dự án × 2 bộ phận.** Mã: `sale-mycos`, `cskh-mycos`, `sale-ga`, `cskh-ga`, `sale-lon`, `cskh-lon`, `sale-thuy-san`, `cskh-thuy-san`. Thứ tự hiện đúng như sếp ghi. Bỏ 3 cơ chế theo vùng và cơ chế gộp Gà + Mycos.
2. **Dự án gắn với POS** trong Cài đặt lương: mỗi dự án một hàng nút chọn POS (một POS chỉ thuộc một dự án). Không ghi tên POS thật vào code; lưu trong cài đặt.
3. **Xếp người:** bộ phận (Sale / CSKH) như hiện nay + dự án = dự án có doanh số giao thành công lớn nhất của người đó trong tháng. Toàn bộ doanh số của người đó tính theo bậc của dự án ấy (giống cách "POS chính" hiện nay). Gán tay vẫn ghi đè. Bỏ luật theo văn phòng và theo team.
4. **Người có POS chính ngoài 4 dự án:** nhóm "Chưa xếp dự án", hoa hồng ghi "chưa tính", có nút gán tay. Không tự đoán.
5. **Bậc ban đầu** (để bảng không trắng, sếp sửa lại từng dự án sau): CSKH Mycos và CSKH Gà chép từ "CSKH Gà và Mycos"; CSKH Lợn và CSKH Thủy sản chép từ "CSKH Thái Nguyên"; 4 cơ chế Sale chép từ "Sale". Mỗi cơ chế vừa chép có nhãn "chép từ … , chưa sửa" cho tới lần lưu đầu.
6. **Áp từ tháng 11/2026:** mọi tháng từ 11/2026 tính theo 8 cơ chế. Bảng lương có từ tháng 11 nên không còn tháng nào theo cách cũ.
7. **Bảng lương:** hàng nút lọc Dự án (Tất cả, Mycos, Gà, Lợn, Thủy sản) và Bộ phận (Tất cả, Sale, CSKH); cột "Cơ chế" ghi "Sale Mycos"…; dòng tổng theo từng cơ chế; Excel theo đúng cột. Khung chi tiết ghi lý do xếp ("dự án có doanh số lớn nhất tháng" hoặc "gán tay").
8. Không đổi công thức: hoa hồng = % bậc đạt × toàn bộ doanh số giao thành công, cộng thưởng doanh số, thử việc như cũ.

## Dữ liệu thật
- Trước khi lên: PC sao lưu 2 khoá `luong_co_che_v1`, `luong_gan_co_che_v1` ra `C:\thp\sao-luu\`.
- Chuyển cài đặt chạy một lần lúc đọc (bản lưu cũ 4 cơ chế → 8 cơ chế theo mục 5, POS dự án Gà / Mycos lấy từ `posNhomGaMycos`), chỉ ghi lại khi chủ hệ thống bấm Lưu. Gán tay cũ: mã cũ không còn thì bỏ qua, người đó quay về gợi ý tự động.
- PC chọn POS cho Lợn và Thủy sản trong Cài đặt theo lời anh, báo lại tên POS đã chọn để anh xác nhận.

## Việc cho Tổ web tổng
| Bước | File | Việc | Xong khi |
|---|---|---|---|
| 1 | `lib/luong/hoa-hong-rules.ts` | `DU_AN` (4 mã), `MA_CO_CHE` 8 mã, tên, bộ phận; `goiYCoCheLyDo` nhận doanh số theo dự án của người | test luật mới đạt |
| 2 | `lib/luong/cai-dat.ts` | kiểu `posDuAn: Record<DuAn, string[]>`; đọc bản cũ và chuyển như mục 5; kiểm một POS một dự án | test đọc bản cũ, bản mới |
| 3 | `lib/luong/hoa-hong-report.ts` | doanh số giao thành công theo POS của từng người → dự án chính; nhóm "Chưa xếp dự án"; tổng theo cơ chế | test báo cáo |
| 4 | `app/luong-settings-panel.tsx`, `app/luong-view.tsx` | 8 khối bậc gom theo dự án (mở / gập), hàng nút POS theo dự án, nút lọc Dự án + Bộ phận, nhãn "chép từ…" | ảnh 2K và điện thoại, không kéo ngang |
| 5 | `lib/demo/luong-ao.ts`, `tests/hoa-hong-*.test.ts` | dữ liệu ảo 4 dự án; sửa test cũ theo luật mới, thêm test chuyển cài đặt | 4 lệnh đạt, lint ≤ 1165 |

Nền code: bản đang chạy web thật lúc bắt đầu. Không số thật, không tên POS thật trong repo.
