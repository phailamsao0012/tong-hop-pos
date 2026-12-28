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

## Bảng "Theo nhân viên", Tổng quan đội, So sánh, huy hiệu menu (Đầu não duyệt cách A, 30/11/2026)
- Hàm dùng chung `lib/reports/calls-count.ts` (`demCuocTheoNgay`): bảng Cuộc gọi (kể cả lượt làm nóng cache `report-warm`, cùng hàm) và huy hiệu menu đều đi qua đây.
- Cách đọc: giao diện D1 và bản PC (`pc/d1-core.ts`) chỉ trả cả mảng kết quả, không có đọc dần. Nên đọc **từng ngày VN**, mỗi ngày phân trang theo khoá `(created_at, id)` mỗi trang 5000 dòng, trên đúng chỉ mục `idx_customer_notes_pos_created` như câu đếm cũ. Chỉ lấy cột cần (`id, pos_id, customer_id, phone, author_id, author_name, created_at, source`, nội dung tối đa 200 ký tự thô) và rút nội dung còn 80 ký tự chuẩn hoá ngay lúc đọc.
- Hết một ngày thì chạy luật cho từng người, giữ số đã gộp, bỏ dòng. Không giữ mọi ghi chú của kỳ. Trần bộ nhớ ≈ 4 ngày đọc song song × số ghi chú một ngày × (vài trường ngắn + 80 ký tự).
- Mỗi ngày một khoảng chỉ mục riêng nên không quét lại ngày khác; ngày quá một trang chỉ đọc lại các dòng cùng giây ở mép trang. Số dòng trả về bằng số ghi chú trong kỳ (không còn là số người × ngày).
- Kỳ dài (Năm nay, Từ đầu) chạy được: số lượt hỏi DB = số ngày ÷ 4 đợt (cộng trang thêm của ngày đông). Thời gian mở trang cần đo ở cloud.
- `calls-report.ts`: mỗi nhân viên thêm `cuoc`, `khongNgheMay`, `goiDuoc`, `canSoi`, `theoGio` (tổng cả kỳ), `gioCoGhiTB` (trung bình các ngày có ghi chú), `quangTrongPhut` + `quangTrongNgay` (ngày tệ nhất), `ngayDo`; `byDay` thêm `cuoc`, `khongNgheMay`, `goiDuoc`. Trường cũ (`notes`, `customers`, đơn, doanh thu) giữ cách tính. Xếp theo số cuộc.
- `cskh-badge.ts`: số cuộc CSKH hôm nay cùng hàm, nhớ chung 2 phút theo (bộ POS, ngày), gộp các lượt hỏi cùng lúc. Nhớ trong tiến trình (PC một tiến trình Node; trên Cloudflare là từng isolate).
- `app/calls-view.tsx`: KPI, biểu đồ theo ngày, lọc dưới N/ngày, Excel bảng theo cuộc; cột Gọi được, % nghe máy, "Không nghe máy · Cần soi" (một cột hai dòng), Theo giờ 7h–17h (bấm ô mở lịch sử lọc giờ đó), Giờ có ghi, Quãng trống dài nhất. Dưới 1536px ẩn Bộ phận, Mức và cột từng ngày để không kéo ngang ở 1366 (cần chụp kiểm ở cloud).
- `app/compare-view.tsx` (cột Cuộc gọi khi xem CSKH), `app/team-overview-view.tsx` (ô và khối Cuộc gọi): lấy `cuoc`.
- Dữ liệu ảo `lib/demo/world.ts`: cách ngày một lần thêm một chuỗi ghi chú ảo đủ trường hợp (luồng số ngẫu nhiên riêng). Ảnh chụp API `tests/snapshots/api/tong.json` sẽ lệch, Đầu não chụp lại ở cloud.
- Test: `tests/calls-rules.test.ts`, `tests/calls-count.test.ts` (gộp, phân trang cùng giây, trường cũ của bảng, nhớ 2 phút của huy hiệu).

## Cố ý giữ nguyên
- `lib/bot/*` (Telegram/Zalo, gồm "Sức chứa CSKH" note/ngày/người và `/dongbo`): giữ số cũ cho tin gửi ra ngoài.
- `calls-coverage.ts`, `callsCoverage` và bảng `calls_coverage_pos` (trigger 0052): số ghi chú đã gom, để biết dữ liệu tới đâu, không phải số cuộc. Không đổi bảng/migration.
- `care-report.ts`, `care-notes.ts`, `staff-detail-report.ts`, `customer-report.ts`, `customer-timeline.ts`, `teams/*`: ngày note cuối, nội dung ghi chú, ngày ghi đầu tiên, không phải số cuộc.
- `scripts/pc/do-cuoc-goi.ts`: script đo, không hiện cho người dùng (bản giả DB trong script chưa có `.all()` cho câu mới).

## Bỏ qua đợt này
- Nút mở khách/đơn trên Pancake mỗi dòng.
