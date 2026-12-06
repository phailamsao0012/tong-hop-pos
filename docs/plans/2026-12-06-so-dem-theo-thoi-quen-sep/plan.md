# Sổ đêm: tính sẵn ban đêm theo thói quen xem của sếp

Anh Vũ 06/12/2026 9h38 ("cực kì quan trọng"): theo dõi sếp hay xem báo cáo tổng hợp nào, thông số nào; nghiên cứu, tính toán, lập kế hoạch để
máy **hằng đêm tính trước các con số sơ bộ, bất di bất dịch**; ban ngày xem thì chỉ tính dựa trên số sơ bộ đó, giảm tính cùng lúc, giảm tải PC.

## Hiện trạng (đọc code 06/12)
- Đã ghi ai mở trang nào: `audit_log` action `view` (mỗi lần đổi trang một dòng: người, mã trang, giờ). CHƯA ghi bộ lọc (kỳ, POS, team) và CHƯA ghi báo cáo mất bao lâu.
- Đã có tính sẵn: bảng ngày `stats_daily` / segment / mkt / seller_product (theo epoch), `staff_profile_cache` (đêm 03h15), làm nóng 3 báo cáo vừa có người xem.
- Vẫn tính lúc bấm, nặng (log PC): Xu hướng, Phân tích Marketing, Cố vấn, thẻ xu hướng, số nhanh CSKH, Tổng quan.
- Việc đêm đang có: điền lịch sử sau 22h30, sao lưu 02h30, hồ sơ 03h15.

## Giai đoạn 1 · Đo (không đổi số nào)
1. **Ngay hôm nay, không cần code:** PC đếm từ `audit_log` 30 ngày: sếp mở trang nào, mấy lần, giờ nào, trang mở đầu phiên; so với mọi người. Ra bảng "Top trang của sếp".
2. **Thêm sổ lượt xem báo cáo** (bảng mới `report_view_log`, chỉ số đếm, không nội dung): mỗi lần web gọi một báo cáo ghi người, đường dẫn báo cáo, kỳ (hôm nay / tháng này / tự chọn bao nhiêu ngày), POS, bộ phận, team, mất bao nhiêu mili giây, lấy từ bộ nhớ hay tính mới. Gom ghi 1 lần / phút. Giữ 90 ngày.
3. **Thông số sếp nhìn:** ghi thêm khi sếp bấm vào một con số / thẻ / cột (đã có đường "bấm số ra chi tiết"), và thẻ nào đang hiện trên màn lúc dừng quá 5 giây. Chỉ ghi mã thẻ.
4. Trang mới cho chủ hệ thống: **Cài đặt › Thói quen xem** (top trang, top bộ lọc, top thông số, báo cáo chậm nhất, theo từng người).

## Giai đoạn 2 · Nghiên cứu: số nào đóng băng được
Chia mọi con số trên các trang sếp hay xem thành 3 loại, lập bảng từng số một:
| Loại | Ví dụ | Cách tính sẵn |
|---|---|---|
| A. Cộng được theo ngày | doanh thu, đơn chốt, đơn xuất đi, chi phí, số được chia | Sổ ngày × POS × người. Kỳ nào cũng chỉ là phép cộng |
| B. Tỉ lệ / trung bình | TL chốt, hoàn %, ROAS, TB đơn | Lưu tử số và mẫu số theo ngày, chia lúc xem |
| C. Không cộng được | số khách không trùng, SĐT new, xếp hạng, top sản phẩm | Tính sẵn theo từng KỲ CỐ ĐỊNH (hôm qua, 7 ngày, tuần, tháng này, tháng trước, quý, năm) × bộ lọc sếp hay dùng |
Kết quả: bảng "số nào, loại nào, lấy từ sổ nào" + ước dung lượng và thời gian tính đêm (đo trên bản chép DB, chỉ đọc).

## Giai đoạn 3 · Sổ đêm
- **Sổ đêm** = số tới hết hôm qua, tính 1 lần mỗi đêm (xếp sau sao lưu và hồ sơ, xong trước 06h), ghi giờ tính. Ban ngày KHÔNG tính lại phần này.
- **Ban ngày** mỗi báo cáo = sổ đêm + phần hôm nay (nhỏ, tính nhanh). Trang ghi rõ "Số tới hết hôm qua chốt lúc 03h40 · hôm nay tính lúc xem".
- **Thứ tự tính theo thói quen:** trang và bộ lọc sếp xem nhiều nhất tính trước; tổ hợp ít ai xem thì tính lúc bấm như cũ rồi nhớ lại.
- **Xếp hàng:** việc nặng chỉ chạy 1 cái một lúc (nối `profile-lane`), 2 người bấm cùng báo cáo chỉ tính 1 lần.
- **An toàn số:** 7 đêm đầu chạy song song, so sổ đêm với cách tính cũ từng ô; lệch thì không bật. Nút "Tính lại" cho chủ hệ thống. Công tắc tắt từng báo cáo.
- Làm lần lượt theo top của sếp: mỗi đợt 1–2 trang, đo trước / sau (thời gian mở, CPU, RAM PC).

## Cần anh quyết (1 câu)
Đơn của các ngày trước vẫn đổi trạng thái trong ngày (chốt muộn, hoàn, hủy). "Bất di bất dịch" theo cách nào:
- **(a) Đề xuất:** đóng băng mọi ngày trước hôm qua 3 ngày; 3 ngày gần nhất + hôm nay tính lúc xem (như Hồ sơ đang làm). Số luôn khớp Pancake, vẫn nhẹ.
- (b) Đóng băng hết tới hôm qua: nhẹ nhất, nhưng đơn hôm qua chốt muộn / hoàn hôm nay phải tới đêm mới vào số.

## Chi phí, rủi ro
- Không dùng Cloudflare. DB PC thêm ước < 300 MB; đêm thêm ước 20–40 phút (đo ở giai đoạn 2).
- Ghi lượt xem: thêm vài trăm dòng / ngày, gom ghi, không làm chậm trang.
- Dữ liệu lượt xem chỉ chủ hệ thống xem; chỉ mã trang và số đếm.

## Bước và tiêu chí xong
| Bước | Việc | Xong khi |
|---|---|---|
| 1 | PC đếm audit_log 30 ngày | Có bảng top trang của sếp gửi anh |
| 2 | Code sổ lượt xem + trang Thói quen xem, test | 4 lệnh đạt, lên web, sau 3–7 ngày có số bộ lọc |
| 3 | Bảng phân loại số A/B/C cho top trang, đo dung lượng / thời gian | Gửi anh bảng + đề xuất đợt 1 |
| 4 | Sổ đêm đợt 1 (1–2 trang top), chạy song song 7 đêm | Từng ô khớp, thời gian mở giảm, anh ok bật |
| 5 | Các đợt sau theo top | như bước 4 |

## Bản 2 (anh góp ý 6/12 10h54, chờ anh "ok plan sổ đêm bản 2")
Thay câu hỏi cách A/B ở trên. Hướng anh chốt:
- **Mọi con số tính toán trên web đều tính sẵn**, không chỉ trang sếp hay xem. Thứ tự làm vẫn theo trang xem nhiều và chậm nhất.
- Hạt nhỏ nhất: **ngày × người × POS × vai trò (Sale / CSKH / MKT)**, thêm chiều nào trang đang lọc (dự án, nguồn, nhóm sản phẩm). Team, tháng, quý, năm là phép cộng.
- **Chỉ cất tổng và số đếm**, không cất tỉ lệ. Tỉ lệ chốt, % hoàn, % hủy, AOV, ROAS chia lúc xem từ tổng đã cộng.
- **Số đếm không trùng** (số khách, khách new, xếp hạng, top sản phẩm): tính sẵn riêng cho tuần, tháng, quý, năm.
- **Hai mốc ngày**: trang nào tính theo ngày tạo đơn, trang nào theo ngày chuyển đi / đã nhận thì cất theo đúng mốc trang đó đang dùng. Không đổi cách tính.
- **Cửa sổ tính lại** (anh: "1 tuần hoặc hơn", "mỗi tuần tính lại 1 lần"): tạm 10 ngày gần nhất tính lại mỗi đêm, mỗi tuần tính lại 90 ngày, mỗi tháng tính lại cả năm. Số chính thức chọn sau khi PC đo đơn còn đổi trạng thái tới ngày thứ mấy (chỉ đọc).
- **Sổ lệch**: mỗi lần tính lại ghi ngày, người, số cũ, số mới.
- **Nguồn về trễ / sửa sau** (chi phí MKT, ghi chú, cuộc gọi, KPI, chuyển team): đánh dấu ngày bị ảnh hưởng, đêm tính lại đúng các ngày đó.
- **Đổi công thức**: tăng số phiên bản, tính lại toàn bộ ban đêm. Mở rộng cơ chế epoch đang có của các bảng tính sẵn, không dựng hệ thứ hai.
- **Đối chiếu tự động mỗi đêm**: so tổng sổ đêm với tổng từ đơn gốc cho vài tháng ngẫu nhiên, lệch thì báo chủ hệ thống.
- **Hôm nay** = sổ tới hôm qua + tính lúc xem riêng phần hôm nay.
- **Giờ chạy**: 04h15–06h00 (sau sao lưu) hoặc 22h30–02h30 cho lần tính lại lớn. Dời việc hồ sơ 03h15 ra sau 04h15.

### Câu còn mở (hỏi anh khi tới bước đó)
- Người đổi team giữa kỳ: số cũ tính cho team lúc đó hay team hiện tại. Mặc định giữ đúng cách trang đang tính hôm nay.

### Bước thêm
| Bước | Việc | Xong khi |
|---|---|---|
| 2b | PC đo độ trễ đổi trạng thái đơn (chỉ đọc) | Có số ngày chốt sổ đề xuất gửi anh |
| 3b | Kiểm kê mọi con số trên web: nguồn, hạt, cộng được hay không | Bảng đủ 100% trang, không sót số nào |

## Phân việc (anh 6/12 11h00)
Đầu não chỉ viết plan và kiểm. Tổ web tổng viết code và sửa. PC chỉ build, lên web, đo.
Nền code: commit đang chạy web thật `7bfd7832` (nhánh `claude/anh-van-don-17h`). Không chạy `pnpm format` cả repo. Lint không vượt 1165.

## Giao Tổ web tổng · bước 2: sổ lượt xem + trang "Thói quen xem"
Hiện trạng đã đọc trong code:
- `app/dashboard.tsx` (effect gọi `/api/activity`) chỉ gửi `{ view }` mỗi lần đổi trang.
- `app/api/activity/route.ts` ghi `audit_log` action `view`, target = mã trang. Body đã khai `posIds`, `team` nhưng chưa dùng.
- `worker.ts` đo thời gian mỗi request, chỉ `console.warn` khi quá 3 giây, không kèm giờ và người.
- `stats_daily` (POS × ngày × người bán, ba mốc ngày, có epoch) là bảng tính sẵn theo ngày đã có; `staff_profile_cache` là mẫu tạo bảng lúc chạy (`CREATE TABLE IF NOT EXISTS`, PC không chạy migration).

Việc:
1. `lib/ops/view-log.ts`: bảng `view_log` tạo lúc chạy theo mẫu `ensureProfileCacheTable`. Cột: id, at, user_id, kind (`open` / `filter` / `metric` / `api`), view, period (mã kỳ có sẵn hoặc `from..to`), pos (danh sách mã POS, rỗng = tất cả), team, dept, metric (mã thẻ / con số), ms. Chỉ mã và số đếm, không tên khách, không SĐT, không từ khoá tìm. Hàm ghi không bao giờ làm hỏng request chính. Giữ 180 ngày, việc đêm xoá dòng cũ.
2. `/api/activity`: nhận thêm `filters { period, posIds, team, dept }`, `metric`, `ms`; kiểm chặt kiểu và độ dài như phần `view` đang làm; vẫn ghi `audit_log` như cũ.
3. `app/dashboard.tsx`: gửi `open` kèm bộ lọc đang chọn khi đổi trang; gửi `filter` khi đổi kỳ / POS / team (gom 2 giây, không gửi liên tục); gửi `ms` = thời gian từ lúc mở trang tới lúc các báo cáo của trang trả về.
4. Thẻ số và con số bấm được: thêm thuộc tính `data-metric="<mã>"` ở linh kiện thẻ dùng chung; một bộ nghe chung ghi `metric` khi bấm, và khi thẻ nằm trong màn quá 5 giây (IntersectionObserver, mỗi thẻ một lần mỗi lượt mở trang).
5. `worker.ts`: với GET `/api/reports/*`, `/api/marketing/*`, `/api/calls*` ghi `view_log` kind `api` (đường dẫn, kỳ, POS, ms, user) qua `ctx.waitUntil`; dòng `slow` thêm giờ ISO.
6. Trang mới `thoi-quen-xem` trong Cài đặt, chỉ chủ hệ thống (`OWNER_VIEWS`): chọn người + 7 / 30 / 90 ngày; bảng top trang, top bộ lọc, top thông số, API chậm nhất (số lần, trung vị, p90), giờ xem trong ngày. Có trạng thái rỗng / đang tải / lỗi; thêm vào danh sách trang của Ctrl K và đường dẫn trang.
7. `lib/demo/`: dữ liệu ảo cho trang này. Test `tests/view-log.test.ts`: kiểm lọc đầu vào, gom nhóm, xoá dòng cũ.

Xong khi: `pnpm typecheck`, `pnpm test`, `pnpm lint` (≤ 1165), `pnpm build` đạt; ảnh trang "Thói quen xem" số ảo ở màn 2K và điện thoại; báo Đầu não nhánh + commit để kiểm một lần rồi giao PC build và lên.

## Kết quả bước 2b (PC đo 6/12, chỉ đọc) và số chốt
- Đơn đã qua xác nhận: 94% yên sau 7 ngày, 98% sau 10 ngày, 99,5% sau 14 ngày, 99,9% sau 21 ngày.
- Phần doanh thu còn đổi trạng thái: sau 7 ngày 7,6%; 10 ngày 2,3%; 14 ngày 0,8%; 30 ngày 0,1%; 60 ngày 0.
- Hoàn chậm nhất (mốc 99% khoảng 18 ngày), hủy khoảng 11 ngày, đã nhận khoảng 9 ngày.
- **Chốt:** mỗi đêm tính lại 14 ngày gần nhất; mỗi tuần tính lại 60 ngày; mỗi tháng tính lại cả năm. Sổ lệch ghi mọi thay đổi ngoài 14 ngày.
- Chưa đo được: sửa tiền hoặc đổi người phụ trách không kèm đổi trạng thái. Lần tính lại tuần / tháng và đối chiếu đêm là lưới chặn cho loại này.
- Bảng theo ngày đã có: `stats_daily` (POS × ngày × người bán), `stats_daily_segment` (thêm phân khúc × marketer), `stats_daily_mkt`, `stats_daily_seller_product`, `stats_daily_product`, `customer_stats`, `customer_seller_stats`, bảng gọn Marketing, `staff_profile_cache`. Mỗi bảng có epoch riêng.
- Chưa có: chiều người CSKH (care) theo ngày, cuộc gọi / ghi chú theo ngày × người, chi phí quảng cáo gộp theo ngày × marketer, team tại thời điểm.

## Kiểm kê sơ bộ (máy quét import của từng API, 6/12)
Gần như mọi API báo cáo còn đọc thẳng bảng đơn gốc ở ít nhất một nhánh, dù bảng theo ngày đã có. Việc chính của sổ đêm vì vậy là **chuyển từng báo cáo sang đọc bảng theo ngày**, chỉ thêm bảng mới ở chỗ thiếu chiều.
Thứ tự (theo lượt xem của sếp × độ chậm):
1. `reports/cskh-badge` (số nhanh CSKH: đọc ghi chú và khách, không qua bảng ngày) → cần bảng ngày × người CSKH cho ghi chú / cuộc gọi.
2. `reports/overview`, `reports/advisor`, `reports/trend-cards`, `reports/trends` (Điều hành, Tổng quan Sale / CSKH).
3. `marketing/analytics`, `reports/marketing`, `marketing/trend`.
4. `reports/calls`, `reports/care`, `reports/shift`, `reports/staff-compare`, `reports/kpi-*`, `targets`.
5. Các trang còn lại: sản phẩm, nguồn, vận đơn, hoàn, mua lại, khách hàng.
Mỗi mục, trước khi code, Tổ web tổng ghi vào plan này: báo cáo đang quét gì, số nào cộng được từ bảng ngày, số nào là đếm không trùng (cần bảng theo kỳ), thiếu chiều gì.
