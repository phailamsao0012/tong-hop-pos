# Cuộc gọi CSKH: luật đếm cuộc từ ghi chú — kết quả bước làm (30/11/2026)

Plan anh duyệt 30/11/2026 ("ok plan cuộc gọi"). Tài liệu này không chứa số thật, tên thật.

## Luật (một chỗ: `lib/reports/calls-rules.ts`)
- Web không có nhật ký cuộc gọi; mọi số **đếm theo ghi chú Pancake**.
- **Một cuộc** = các ghi chú liền nhau của cùng nhân viên, cùng khách (mã khách, thiếu thì SĐT), cách ghi chú trước **dưới 30 phút**, cùng ngày giờ VN. Khách khác chen giữa, hoặc cách từ 30 phút trở lên (sáng gọi, chiều gọi lại) là cuộc mới. Ghi chú không rõ người viết: mỗi ghi chú một cuộc.
- **Không nghe máy** = nội dung chỉ là `knm` / `knm x N` / `knmxN` (có thể có ngày ở đầu như `31/10 `, `6-31/10 `). knm kèm nội dung khác là gọi được. `knmxN` vẫn là 1 cuộc; N chỉ để hiện nhãn (chặn 5). Một cuộc là "không nghe máy" khi mọi ghi chú trong cuộc đều chỉ là knm.
- knm vẫn tính là cuộc. Chỉ tiêu "N cuộc/ngày" và lọc "dưới N/ngày" dùng tổng cuộc (gồm knm).
- **Nhãn cần soi** (chỉ hiện, không trừ): trùng nội dung trong ngày (từ lần hai, không áp cho knm); hai khách khác nhau cách dưới 1 phút; ngoài giờ (trước 7h, từ 18h).
- **Dải giờ** 11 ô 7h–17h (cuộc bắt đầu trong giờ), **Giờ có ghi** x/9 (8–11h, 13–17h), **Quãng trống dài nhất** trong giờ làm 8h–12h, 13h30–17h30, trừ nghỉ trưa; vàng từ 60 phút, đỏ từ 120 phút; xem hôm nay chỉ tính tới "bây giờ trừ 3 giờ".
- Test số ảo: `tests/calls-rules.test.ts`.

## Đã làm
- `lib/reports/calls-rules.ts` + test.
- `lib/reports/calls-history.ts` (khung Lịch sử): chạy luật trên chính các dòng ghi chú khung này vốn đã đọc (không thêm câu đọc). Mỗi dòng thêm `nhan`, `khongNgheMayLan`, `gopVao`, `gopVaoLuc`, `gio`; mỗi ngày thêm `cuoc`, `khongNgheMay`, `goiDuoc`, `theoGio`, `gioCoGhi`, `quangTrongPhut`, `canSoi`. Trường cũ giữ nguyên giá trị (`calls` vẫn là số ghi chú).
- `app/calls-view.tsx`: dòng phạm vi "Đếm theo ghi chú Pancake, không phải nhật ký cuộc gọi" dưới tên trang và trong khung Lịch sử; khung Lịch sử có dải giờ bấm lọc, tóm tắt ngày "X cuộc · Y khách · Z không nghe máy", nhãn xám không nghe máy, nhãn đỏ cần soi, dòng gộp ghi "cùng cuộc với HH:MM"; Excel lịch sử thêm cột.

## Đang dừng chờ duyệt: bảng "Theo nhân viên" và các nơi đọc cùng số
Bảng chính (`lib/reports/calls-report.ts`) hôm nay đọc số đếm SQL gộp theo người × ngày (`COUNT(*) … GROUP BY`). Luật mới cần từng dòng ghi chú (thứ tự theo giờ, nội dung để nhận knm và trùng).

Ước số dòng mỗi lần mở trang (công thức, không số thật):
- SQLite duyệt **như nhau** ở hai cách: cùng khoảng chỉ mục `(pos_id, created_at)`, chỉ mục không phủ nên hôm nay đã đọc từng dòng bảng.
- **Số dòng trả về** (cũng là `rows_read` mà `pc/d1-core.ts` ghi trên PC): hôm nay ≈ số người × số ngày có ghi; cách mới ≈ tổng ghi chú trong kỳ = số người × số ngày × số ghi chú/người/ngày. Tức tăng khoảng bằng số ghi chú bình quân mỗi người mỗi ngày (ngưỡng lọc trên trang là 50–150/ngày, nên cỡ vài chục tới trên trăm lần). Kỳ 90 ngày là nặng nhất.
- Thêm: lượt làm nóng cache (`report-warm`) chạy lại cùng câu; huy hiệu menu `cskh-badge` (2 phút/lần mỗi màn đang mở) từ 1 dòng đếm thành mọi ghi chú CSKH hôm nay.

Hai cách để anh/Đầu não chọn:
- **A. Đọc từng dòng, cột gọn** (chỉ `author_id, created_at, pos_id, customer_id, phone` và nội dung cắt ngắn): một luật TS duy nhất, số khớp tuyệt đối với khung Lịch sử; đổi lại số dòng trả về tăng như trên.
- **B. Tính trong SQL** (LAG/ROW_NUMBER theo người viết, nhận knm bằng mẫu GLOB sau khi đổi chữ số), trả về theo người × ngày × giờ (≤ 11 lần hôm nay). Nhẹ hơn nhiều nhưng luật knm có hai bản (TS và SQL), cần test so hai bản trên dữ liệu ảo.

Các nơi sẽ đổi theo cùng số khi được duyệt: `calls-report.ts` (bảng, KPI, biểu đồ theo ngày, Excel bảng, cột Gọi được / Không nghe máy / % nghe máy / Theo giờ / Giờ có ghi / Quãng trống / Cần soi), `app/compare-view.tsx` (cột Cuộc gọi khi xem CSKH), `app/team-overview-view.tsx` (ô và khối Cuộc gọi), `lib/reports/cskh-badge.ts` (số cuộc hôm nay trên menu).

## Cố ý giữ nguyên
- `lib/bot/*` (Telegram/Zalo, gồm "Sức chứa CSKH" note/ngày/người và `/dongbo`): Đầu não dặn giữ số cũ cho tin gửi ra ngoài.
- `calls-coverage.ts`, `callsCoverage` và bảng `calls_coverage_pos` (trigger 0052): số ghi chú đã gom, để biết dữ liệu tới đâu, không phải số cuộc. Không đổi bảng/migration.
- `care-report.ts`, `care-notes.ts`, `staff-detail-report.ts`, `customer-report.ts`, `customer-timeline.ts`, `teams/join-date.ts`, `teams/staff-scope.ts`: ngày note cuối, nội dung ghi chú, ngày ghi đầu tiên — không phải số cuộc.
- `scripts/pc/do-cuoc-goi.ts`: script đo, không hiện cho người dùng.

## Chưa làm, lý do
- Nút mở khách/đơn trên Pancake mỗi dòng: code chưa có hàm dựng đường dẫn dùng chung (các trang khác viết thẳng chuỗi), plan dặn không tự đoán → bỏ qua.
- Dữ liệu ảo `lib/demo/`: đổi nội dung ghi chú ảo làm đổi mã băm ảnh chụp API (`tests/snapshots/api/tong.json`), PC không chạy test để chụp lại → làm cùng bước cloud.
