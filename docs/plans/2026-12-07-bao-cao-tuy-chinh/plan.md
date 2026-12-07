# Gói báo cáo Zalo riêng cho từng người (7/12/2026)

## Anh nói
- 10h06: "bot zalo có thể gửi thông báo tùy chỉnh được không, cùng một khung giờ, gửi báo cáo x cho người a, báo cáo y cho người b".
- 10h12: "t muốn sâu hơn cơ, ví dụ a mentor của team x, xem được cái gì gì đó, tùy chỉnh được ... xem tùy chỉnh riêng thứ mà t chọn cơ, càng nhỏ càng chi tiết càng tốt".

Bản đơn giản (chọn trang × giờ, nhánh `claude/bao-cao-theo-nguoi`) đã dừng; phần lưu giờ và gửi theo người của nhánh đó được dùng lại ở bước 2, 3.

## Hiện trạng (đọc code bản đang chạy 2c2cc3c0)
- Người nhận: `lib/zalo/report-recipients.ts`, khoá `zalo_report_recipients_v1`, mỗi người 6 ô bật/tắt (báo cáo sáng, ca, ảnh sếp theo giờ, ảnh hôm qua, nhắc việc, nhắc họp).
- Ảnh vẽ bằng `ImageResponse` (JSX → PNG, rộng 1080) ở `app/api/zalo/anh/[id]/route.tsx`; các khối nằm trong `app/zalo-boss-image.tsx` (BigTile, Table, Note, SmallCard), chiều cao tính trước theo từng khối. Vì ảnh ghép từ khối, dựng được ảnh từ một danh sách khối tuỳ ý.
- Số ảnh sếp: `BossData` (`lib/zalo/boss-data.ts`) có sẵn theo công ty, bộ phận, POS, team, người (teams, people, byPos), tính 1 lần mỗi mốc.

## Cách làm: mỗi người một "gói"
Gói = **phạm vi** + **danh sách chỉ số** + **giờ** + **kiểu gửi**.

1. **Phạm vi** (viên bấm thẳng, không menu thả):
   - Bộ phận: Sale / CSKH / MKT / Vận đơn / Tất cả.
   - POS (dự án): từng POS hoặc tất cả.
   - Team: một hay nhiều team; hoặc **một người** (nhân viên tự xem số mình).
   - Mặc định khi chọn người nhận là leader/mentor: điền sẵn team họ phụ trách.
2. **Chỉ số**, chọn tới từng con số, xếp theo cây Bộ phận → Khối → Chỉ số. Đợt đầu có:
   - Sale: doanh thu, so hôm qua, đơn, số được chia, đã chốt, TL chốt, KPI tháng (đạt, còn thiếu, cần/ngày), hoàn, hủy, bảng theo người trong phạm vi, top N, người cần kèm.
   - CSKH: doanh thu, so hôm qua, đơn chốt, TB đơn, KPI tháng, bảng theo người, top N.
   - MKT: DT New, số new, TL chốt, chi phí QC, % chi phí/DT New, bảng theo marketer, cần kèm.
   - Vận đơn: đơn chuyển đi, doanh số chuyển đi, theo hãng, theo dự án, hoàn/hủy tháng.
   - Cảnh báo: chỉ cảnh báo thuộc phạm vi (TL chốt dưới 40%, hoàn ≥ 7%, hủy ≥ 5%).
   - Mỗi chỉ số trên ảnh ghi rõ số gì, phạm vi nào, khoảng giờ nào (luật gọi tên số).
3. **Giờ**: chọn trong các mốc đang có (8h, 10h, 12h, 15h, 17h, 22h, sáng hôm sau số hôm qua); chọn thứ trong tuần. Không thêm mốc mới.
4. **Kiểu gửi**: ảnh, chữ, hoặc cả hai.
5. **Mẫu sẵn**: Mentor team, Leader Sale, Leader CSKH, Marketing, Sếp (= bộ 5 ảnh như hiện nay). Bấm mẫu rồi sửa. Nút "Chép gói sang người khác".
6. **Xem trước**: vẽ ảnh bằng số đang có, không gửi.

## Luật giữ an toàn
- Người chưa có gói nhận y như hiện nay (6 ô cũ). Không đổi khoá cũ; gói lưu khoá mới `zalo_report_goi_v1`.
- Phạm vi không rộng hơn quyền xem của người đó trên web (theo `lib/access.ts`), trừ khi anh bấm "Mở rộng phạm vi" cho riêng người đó.
- Không tính nặng ban ngày (luật anh 7/12): số của gói lấy từ `BossData` đã tính ở mốc và sổ đêm (stats_daily, stats_hourly), lọc theo phạm vi trong bộ nhớ. Không thêm câu quét đơn gốc. Nhiều người cùng gói thì vẽ 1 lần.
- Ảnh dài quá 2.400 px thì tự tách 2 ảnh.
- Chỉ chủ hệ thống (anh) sửa được gói.

## Các bước (giao Tổ web tổng, nền bản đang chạy mới nhất)
1. **Danh mục chỉ số** `lib/zalo/goi/danh-muc.ts`: mỗi chỉ số có mã, tên, bộ phận, khối, hàm lấy số từ BossData theo phạm vi. Test: mỗi chỉ số trong phạm vi "Tất cả" ra đúng số ảnh sếp đang gửi.
   Xong khi: test so 100% chỉ số với ảnh hiện tại trên dữ liệu ảo.
2. **Lọc theo phạm vi** (POS, team, người) cho BossData. Nếu BossData thiếu chiều nào (vd người × POS) thì đọc stats_daily đã có, không câu mới trên raw_pos_orders.
   Xong khi: cộng các team bằng tổng (trừ số new MKT đếm trùng đã ghi chú); đo mỗi gói dưới 200 ms.
3. **Lưu gói + gửi**: khoá `zalo_report_goi_v1`; `zalo-tick.ts` ở mỗi mốc gom gói giống nhau, vẽ 1 lần, gửi đúng người. Người chưa có gói theo đường cũ.
   Xong khi: test "mentor team X chọn 3 chỉ số lúc 10h" nhận đúng 1 ảnh có 3 số đó, mốc khác không nhận; người cũ nhận như cũ.
4. **Vẽ ảnh từ danh sách khối** (`app/zalo-goi-image.tsx`) dùng lại BigTile/Table/Note; tự tính chiều cao, tách ảnh.
5. **Màn cài đặt** Giao việc > Cài đặt báo cáo > "Tùy chỉnh gói": như hình mẫu; viên bấm thẳng; điện thoại 412 không tràn ngang; ô tìm chỉ số; Xem trước; Chép gói.
6. **Kiểm**: 4 lệnh (lint ≤ 1165), ảnh máy tính + điện thoại vào `/mnt/project-files/bao-cao-tuy-chinh/`. Đầu não kiểm 1 lần, PC lên ngoài ±5 phút các mốc gửi ảnh.

## Rủi ro
- Danh mục dài: gom theo khối, có ô tìm, mẫu sẵn.
- Số người × POS chưa có trong BossData hôm nay: bước 2 đọc sổ ngày; phần "hôm nay tới giờ" lấy từ bản tính mốc.
- Gửi nhiều ảnh hơn: Zalo bot giới hạn tin, nên gom gói trùng và đo số tin mỗi mốc trước khi bật cho nhiều người.

## Không làm
- Không đổi cách tính, ngưỡng, tên số. Không thêm mốc giờ. Không bật gói cho ai khi anh chưa lắp.
