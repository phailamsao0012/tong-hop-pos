# Hoa hồng: xếp CSKH vào cơ chế Gà và Mycos theo team

## 1. Mục tiêu
Anh Vũ 01/12/2026 chọn "Theo team": chỉ người thuộc team CSKH Gà và team CSKH Mycos (team chia trên web tổng) tính cơ chế "CSKH Gà và Mycos". CSKH còn lại tính cơ chế "CSKH Thái Nguyên". Hiện web xếp theo POS chính trong tháng nên kéo cả người ngoài hai team vào cơ chế này.

## 2. Không được đổi
- Bậc, phần trăm, thưởng của 4 cơ chế (đang lưu ở cài đặt, không nằm trong repo).
- Cách tính doanh số (đơn giao thành công, tháng lịch), cách tính thử việc, cách xếp Sale theo văn phòng.
- Gán tay vẫn thắng gợi ý. Quyền xem: chỉ chủ hệ thống.
- Không migration, không bảng mới, không đọc thêm bảng (web_teams_v1 đã đọc sẵn để lấy văn phòng).

## 3. Hiện trạng (nhánh claude/len-trua-3011)
- `lib/luong/hoa-hong-rules.ts:112` `goiYCoChe(nguoi, posNhomGaMycos)`: CSKH có POS chính thuộc danh sách thì vào Gà và Mycos.
- `lib/luong/cai-dat.ts`: cài đặt `luong_co_che_v1` có `posNhomGaMycos`.
- `lib/luong/hoa-hong-report.ts:133-173`: đã đọc `web_teams_v1` (parseWebTeams) để lấy văn phòng, rồi gọi `goiYCoChe`.
- `app/luong-settings-panel.tsx:61-81`: hàng nút chọn POS nhóm Gà và Mycos.

## 4. Thiết kế
- **lib**: cài đặt thêm `teamNhomGaMycos: string[]` (mã team web tổng), mặc định rỗng. `NguoiGoiY` thêm `teams: string[]` (mã các team web người đó thuộc). `goiYCoChe`:
  - Sale: như cũ.
  - CSKH, khi `teamNhomGaMycos` có ít nhất một team: thuộc một trong các team đó thì Gà và Mycos, không thì CSKH Thái Nguyên. Không xét POS.
  - CSKH, khi `teamNhomGaMycos` rỗng: giữ luật POS chính như cũ (để bản cũ không đổi số khi chưa chọn team).
  - Trả thêm lý do gợi ý: `theo-team` (kèm tên team), `theo-pos`, `theo-van-phong`, `mac-dinh`.
- **api**: `/api/luong/cai-dat` nhận và trả `teamNhomGaMycos` (kiemCaiDat bỏ mã team không còn tồn tại); `/api/luong/hoa-hong` trả lý do gợi ý từng dòng.
- **giao diện**: Cài đặt → Cơ chế hoa hồng có hàng nút "Team nhóm Gà và Mycos" (chỉ liệt kê team CSKH, hàng nút một dòng, không ô thả xuống). Hàng nút POS giữ lại, ghi "chỉ dùng khi chưa chọn team". Khung từng bước tính của mỗi người ghi một dòng "Cơ chế: … (theo team …)" hoặc "(gán tay)".
- **demo**: `lib/demo/luong-ao.ts` thêm 1 team ảo thuộc nhóm để ảnh chụp có đủ hai trường hợp.
- **test**: `tests/luong-*.test.ts` thêm ca: thuộc team và POS chính khác; ngoài team nhưng POS chính trong nhóm; `teamNhomGaMycos` rỗng giữ kết quả cũ; gán tay thắng; mã team đã xoá bị bỏ.

## 5. Các bước
1. Nhánh `claude/hoa-hong-theo-team` từ đầu `claude/len-trua-3011`. Sửa các file ở mục 3 và test, demo. Tiêu chí: 4 lệnh đạt, lint không tăng so với nền, không thanh kéo ngang 1366–2560.
2. Cloud kiểm độc lập (typecheck, lint, test đầy đủ, build, chụp Cài đặt và khung từng bước bằng số ảo).
3. Khi anh đã gõ câu cho phép: PC build ở thư mục mới, trỏ `chay-node.ps1`, khởi động lại web thật (tránh 30 phút quanh 8h, 12h, 17h, 22h).
4. PC sao lưu khoá `luong_co_che_v1`, rồi ghi `teamNhomGaMycos` = team CSKH Gà và team CSKH Mycos qua đúng hàm lưu cài đặt. Đọc lại, đếm số người đổi cơ chế (chỉ báo số lượng cho anh, không ghi vào repo).

## 6. Kiểm thử
- Test mới ở mục 4. Ảnh: Cài đặt (hàng nút team), khung từng bước (dòng lý do).
- So trước và sau trên web thật tháng 11: số CSKH ở cơ chế Gà và Mycos giảm còn đúng người trong hai team; tổng doanh số không đổi.

## 7. Rủi ro
- Người thuộc team nhưng bán chủ yếu POS khác vẫn vào Gà và Mycos: đúng ý "theo team"; sai người nào thì gán tay.
- Team bị đổi tên hay xoá ở Chia team: lưu theo mã team; mã không còn thì bỏ qua và Cài đặt báo "team đã xoá".
- Lùi lại: xoá `teamNhomGaMycos` (về luật POS) hoặc trỏ `chay-node.ps1` về thư mục bản trước.
