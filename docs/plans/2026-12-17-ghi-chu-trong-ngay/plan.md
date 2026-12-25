# Plan: ghi chú (cuộc gọi) CSKH trong ngày về web đủ trong 30 phút

> Anh chốt 17/12: chu kỳ **30 phút** (`NOTES_BY_STAFF_EVERY_MIN=30`), trần riêng 100 lượt/giờ/POS, gặp 429 giãn 30→60 phút.

Ngày 17/12/2026. Lập: Claude (Đầu não). Làm: Tổ web tổng. Duyệt: anh Vũ.

## 1. Lỗi

- Trang Cuộc gọi, cột "1 ngày", xem ban ngày thấy thiếu khoảng 2/3 ghi chú. Ví dụ 17/12 lúc 15h50, một nhân viên CSKH có 61 ghi chú trên Pancake, web chỉ có 18.
- Ngày cũ thì khớp sau khi web lấy bù ban đêm. Ví dụ 15/12: web 81, Pancake 78. 16/12: 80 và 80.
- Gốc lỗi: ghi ghi chú vào khách thì Pancake **không đổi `updated_at` của khách**. Trong 61 khách của ví dụ trên, 51 khách có `updated_at` cũ hàng nghìn giờ. Bước "khách vừa đổi" (`syncCustomersRecent`) vì thế không thấy những ghi chú này. Bước canh khách CSKH (`syncCskhHotWatch` / `syncCskhWatch`, bản 4/12) không theo kịp. Vòng duyệt toàn bộ khách từ 9/12 chỉ chạy ban đêm.
- Cam kết 4/12 ("ghi chú về trong khoảng 1 giờ") **không còn đúng**. Không ai kiểm lại số trong ngày sau 9/12.

## 2. Cách sửa: hỏi Pancake theo từng nhân viên

Pancake cho lọc danh sách khách theo người được giao: `GET /shops/{shop}/customers?assigned_user_id=<id>&page_size=1000`. Mỗi khách trả kèm **toàn bộ ghi chú** (`shop_customer.notes`: người viết, giờ viết, đã xoá). Đầu não đã thử trên Pancake 17/12: hỏi một nhân viên CSKH tốn 2 lượt gọi, ra đủ ghi chú hôm nay của người đó.

Bước mới `syncNotesByStaff` (lib/pancake/customers-sync.ts), chạy trong cron, mỗi người **15 phút một lần**:
1. Danh sách người cần quét = mọi tài khoản POS thuộc bộ phận CSKH (`teamSubquery('cskh')`) còn làm việc, kèm POS của họ.
2. Mỗi lượt cron chọn những người đã quá 15 phút chưa quét, cũ nhất trước. Mỗi người gọi đủ các trang `assigned_user_id`.
3. Chỉ lấy ghi chú **viết hôm nay hoặc hôm qua (giờ VN)**, của bất kỳ người viết nào. Ghi đè / thêm vào `customer_notes` theo `id` ghi chú (không tạo trùng). Ghi chú có `removed_at` thì đánh dấu xoá như hiện nay.
4. Lưu mốc quét từng người trong `app_settings` (khoá `notes_by_staff_v1`), không thêm bảng, không migration.
5. Trần lượt gọi: tính chung vào trần hiện có của mỗi POS (`CUSTOMER_WALK_CALLS_PER_HOUR` 150/giờ). Hết trần thì để người đó sang lượt sau và ghi log.
6. Log mỗi lượt 1 dòng: `notes by staff <pos>: <số người> người, <số lượt gọi> lượt, <số ghi chú mới>`.

Giữ nguyên các bước cũ (watch, vòng duyệt đêm). Bước mới chỉ thêm, không thay.

**Ước lượt gọi (sửa 17/12 16h10):** ở POS đông nhất, quét đủ mọi người 15 phút/lần thì **vượt trần 150 lượt/giờ** đang đặt. Các POS khác ít khách hơn nhiều.

Vì vậy:
- Chỉ chạy trong giờ làm **7h30–18h00**. Ngoài giờ để vòng đêm như cũ.
- Riêng bước này có trần riêng **200 lượt/giờ/POS** (không cộng vào trần 150 cũ). Gặp 429 từ Pancake thì tự giãn: 15 → 30 phút trong 1 giờ rồi thử lại, ghi log.
- Người có ghi chú mới trong 60 phút gần nhất được quét trước.
- Mức gọi này chưa từng chạy ở POS đông nhất; Pancake chưa từng trả 429 cho web (PC soát 17/12). Nếu anh muốn nhẹ hơn: 30 phút/lần thì số lượt gọi giảm một nửa, ghi chú trễ tối đa 30 phút.

## 3. Kiểm (tiêu chí xong)

1. Test trong `tests/`: tách ghi chú hôm nay/hôm qua, bỏ trùng theo id, ghi chú bị xoá, chọn người quá 15 phút, dừng khi hết trần lượt gọi.
2. `pnpm typecheck`, `pnpm test`, `pnpm lint` (không thêm lỗi mới), `pnpm build`, `pnpm build:pc`.
3. Sau khi lên web thật: Đầu não đếm trực tiếp trên Pancake 5 nhân viên CSKH ở ít nhất 2 POS. Số "1 ngày" trên web phải bằng Pancake, lệch tối đa bằng số ghi chú viết trong 15 phút gần nhất. Kiểm 3 lần trong ngày (10h, 14h, 16h30), gửi anh bảng so.
4. Đầu não thêm việc kiểm này vào kiểm hằng ngày: mỗi ngày 1 lần so 3 người ngẫu nhiên. Lệch quá 15 phút là báo anh ngay.

## 4. Lên web

Lên theo luật cũ: thư mục mới, ngoài giờ báo cáo, có đường quay lại bản đang chạy.

## 5. Sửa 23/12: xếp lượt quét (đợt 1 và đợt 2)

**Triệu chứng (23/12):** so thẳng Pancake, vài nhân viên CSKH của POS đông người thiếu hơn 10 cuộc; có người hơn 3 giờ chưa được quét. Không chạm trần, không có 429.

**Nguyên nhân 1 (bản 17/12):** bước quét chỉ được 20% phần giờ còn lại của lượt đồng bộ, lại ưu tiên người vừa có ghi chú mới. Mỗi lượt 5 phút chỉ xong 0–2 người, nên một vòng của POS đông người dài hơn 2 giờ.

**Đợt 1** (`68dfa700`, lên web 15h47 23/12): bước quét có 40 giây riêng; ai trễ nhiều nhất so với chu kỳ của mình đi trước; trần giờ rải đều theo phút; tối đa 12 trang mỗi lượt mỗi POS; mỗi lượt một dòng log có số người còn chờ và người trễ nhất.

**Nguyên nhân 2 (lộ ra sau đợt 1):** người giữ khách (người ngoài CSKH đang giữ khách mà CSKH hay ghi chú, chu kỳ 60 phút) trước đó luôn đứng cuối nên bị bỏ rất lâu. Khi xếp chung một hàng theo độ trễ, họ đứng đầu. Một người giữ khách hơn 20 trang chiếm trọn 4 lượt liền, cả POS không ai được quét.

**Đợt 2** (`5362f34b`, `d4a91807`):
1. Nhân viên CSKH luôn đi trước người giữ khách. Trong mỗi nhóm, ai trễ nhiều nhất so với chu kỳ đi trước.
2. Mỗi nhân viên CSKH đọc tối đa 4 trang một lượt, lượt sau đọc tiếp trang đang dở.
3. Người giữ khách được giữ chỗ 1 trang mỗi lượt. Hết nhân viên CSKH chờ thì họ dùng phần lượt còn dư. Bản đọc dở của họ dùng tiếp được trong 4 giờ.
4. Bước quét 70 giây (trước 40) để dùng hết trần.
5. Lưu mốc **bắt đầu** của lần quét xong gần nhất (`from`) và hàm `notesFullUntil`: ghi chú trước mốc này trên khách của chính người đó chắc chắn đã về web.
6. Log tách hai độ trễ (CSKH, người giữ khách), số trang đang dở, và với người từ 5 trang thì số ghi chú theo từng trang mỗi lần quét xong.

**Số đo 23/12 (POS đông nhất):** khoảng 30 nhân viên CSKH, gần 60 trang một vòng, thêm hơn 30 trang của 3 người giữ khách; mỗi trang 4–9 giây. Ghi chú trọn một ngày của CSKH: khoảng 94% nằm trên khách của chính người viết, khoảng 5% trên khách của một người giữ khách, phần còn lại dưới 0,5%.

**Trần:** giữ 100 lượt/giờ/POS như anh chọn 17/12. Ở trần này mô phỏng cho nhân viên CSKH trễ tối đa 35–40 phút (ước ban đầu của plan là 30 phút vì tính thiếu số trang của một vòng), người giữ khách khoảng 3 giờ. Muốn CSKH đúng 30 phút thì POS đông nhất cần khoảng 130 lượt/giờ. Cho đợt 2 chạy một ngày, đo bằng log, rồi mới đưa anh chọn có nâng trần không.

**Điều phải nói rõ với người xem số:** quét theo vòng thì số hôm nay trên web luôn là số tính tới lần quét gần nhất của từng người, không trùng Pancake từng phút. Số của ngày đã qua thì đủ sau vòng đêm.

**Kiểm đợt 2:**
1. Test `tests/ghi-chu-theo-nguoi.test.ts`: POS 31 nhân viên và một người giữ khách 26 trang, chạy 4 giờ: CSKH trễ nhất không quá 50 phút, người giữ khách đọc hết trong 150 phút, một lượt không dài quá 70 giây cộng một trang.
2. Sau khi lên: đọc log 5 lượt liền của POS đông nhất, dòng "CSKH trễ nhất" phải giảm dần về dưới 45 phút, không có lỗi.
3. Sáng hôm sau: so thẳng Pancake 13 nhân viên CSKH, ghi kèm mốc quét của từng người. Lệch tối đa bằng số ghi chú viết sau mốc quét.

**Việc tiếp theo (chưa làm):**
- Ghi "cập nhật tới HH:MM" cạnh số cuộc gọi hôm nay: API `/api/reports/calls` thêm `coverage.fullUntil`, trang Cuộc gọi trên web, app bản sau.
- Web tự báo chủ hệ thống khi nhân viên CSKH trễ quá 60 phút trong 3 lượt liền (thay cho việc người phải đếm lại).
- Nếu log theo trang cho thấy ghi chú dồn vào một số trang của người giữ khách nhiều trang: đọc dày các trang đó, đọc thưa phần còn lại.
- Ghi chú bị xoá trên Pancake sau khi web đã lấy: kiểm xem có làm web đếm dư không.

## 6. Đợt 3 (soạn 23/12): vòng chốt ngày và mốc "tính tới"

**Số đo (23/12, đo bằng `customer_notes.fetched_at` = lúc ghi chú lần đầu về web, 5 ngày gần nhất, POS đông nhất, chỉ ghi chú của nhân viên CSKH):**
- Khoảng 70% ghi chú về web trong 10 phút; ngày đông có 8–15% về trễ 2–4 giờ.
- Hai ngày làm việc gần nhất, khoảng 6% ghi chú của ngày về web sau 22h, hầu hết viết trước 17h30. Hai ngày cuối tuần con số này dưới 1%.
- Báo cáo 17h thiếu 5–11% ghi chú của ngày (viết trước 16h30, về sau 17h).
- Sau 18h gần như không ai ghi (dưới 1,5% ghi chú của ngày).

**Vì sao báo cáo 22h thiếu:** vòng quét theo người nghỉ lúc 18h, vòng đêm đọc cả danh sách khách bắt đầu 22h30. Ai được quét lần cuối lúc 17h20 thì ghi chú 17h20–17h30 của người đó nằm ngoài báo cáo 22h. Ghi chú trên khách của người giữ khách còn trễ hơn.

**Cách sửa:**
1. **Vòng chốt ngày.** Từ 18h00, mỗi nhân viên CSKH và mỗi người giữ khách được quét thêm đúng một lần có mốc bắt đầu sau 18h00. CSKH đi trước. Hết CSKH thì người giữ khách dùng hết phần lượt còn lại của lượt đó (không còn chỉ 1 trang). Trần vẫn 100 lượt/giờ/POS. Xong cả POS thì lưu `closed[pos]` = giờ xong và log `vòng chốt ngày <pos> xong HH:MM, N người, M lượt`. Tới 21h30 chưa xong thì dừng, log rõ còn ai. Ghi chú viết sau mốc chốt do vòng đêm lo.
   - Ước lượt gọi: POS đông nhất khoảng 90 trang, vừa một giờ ở trần 100. Các POS khác dưới 20 trang.
2. **Mốc trong API.** `/api/reports/calls`, khi kỳ xem có hôm nay:
   - `staff[].scanFrom`: mốc bắt đầu lần quét xong gần nhất của người đó hôm nay, `null` nếu chưa có.
   - `coverage.fullUntil`: mốc cũ nhất của các nhân viên CSKH trong bảng, `null` nếu có người chưa rõ.
   - `coverage.holdersFrom`: mốc cũ nhất của người giữ khách ở các POS đang xem.
   - `coverage.closedAt`: giờ chốt ngày, khi mọi POS đang xem đã chốt.
3. **Hiện trên màn hình** (web trang Cuộc gọi, app thẻ "Cuộc gọi · Hôm nay", thẻ CSKH của bot): một dòng dưới tiêu đề, ba trạng thái:
   - `Tính tới HH:MM` (chữ xám): bình thường trong ngày.
   - `N người chậm hơn 60 phút` (màu theo dõi): cần để ý, dòng của người đó ghi `tới HH:MM`.
   - `Đủ tới 18:00` (xanh): mọi người đã được đọc lại sau 18h00, số tới 18h00 đã đủ, đếm lại được. Không ghi "đã chốt ngày" vì ghi chú viết buổi tối vẫn về sau.
4. **Không đổi:** bảng dữ liệu, cách đếm cuộc, trần lượt gọi, khung quét ban ngày.
5. **Công tắc tắt nhanh:** đặt `notes_day_close_off = 1` trong `app_settings` thì vòng chốt ngày không chạy, không cần đổi bản. Plan 17/12 anh duyệt khung quét 7h30–18h00; vòng chốt thêm lượt gọi Pancake sau 18h00 (một lần mỗi tối, trong cùng trần). Đầu não báo anh khi lên; anh nhắn "bỏ vòng tối" thì bật công tắc này.

**Kiểm:**
1. Test: sau 18h00 mỗi người được quét đúng một lần; người giữ khách nhiều trang đọc hết trong một giờ ở trần 100; ngoài 18h00–21h30 và ngoài khung ngày không gọi gì; `closed[pos]` chỉ có khi mọi người đã xong.
2. Sau khi lên: đêm đầu đọc log dòng "vòng chốt ngày"; sáng hôm sau đếm lại số ghi chú của ngày hôm trước về web sau 22h, phải dưới 1,5% (chỉ còn ghi chú viết buổi tối).
3. So thẳng Pancake 13 nhân viên CSKH lúc đã chốt ngày: phải bằng nhau, trừ ghi chú viết sau mốc chốt.

Công cụ đo cho kiểm 2 và số chậm trong ngày: `do-ghi-chu.mjs` cùng thư mục này (chỉ đọc database, chỉ in số đếm, không gọi Pancake).

**Việc tiếp sau đợt 3:**
- Vòng chốt lần 2 lúc 21h cho nhân viên CSKH nếu số ghi chú buổi tối tăng.
- Mỗi sáng web tự đo lại hai con số trên của hôm qua và hiện ở thẻ "Dữ liệu ghi chú đã gom", để không phải đếm tay.

## 7. Yêu cầu bổ sung sau review độc lập (23/12): phải đủ trước khi đợt 2 và đợt 3 lên web

Bốn người review độc lập soi đợt 2 và đợt 3, mỗi phát hiện có người khác dựng lại bằng mô phỏng. Kết luận: chưa lên. Các yêu cầu dưới đây là điều kiện lên web.

**Trần lượt gọi (làm rõ nghĩa của "100 lượt/giờ/POS"):**
1. Trong 60 phút **bất kỳ**, số lượt HTTP thật mà bước quét theo người gửi tới Pancake cho một POS không quá 100. Đếm theo lúc gọi thật, kể cả lượt lỗi, không theo mốc bắt đầu lượt cron và không theo giờ đồng hồ.
2. Mỗi lượt cron tối đa 8 lượt gọi mỗi POS. Giữ chỗ số lượt và lưu bộ đếm **trước** khi gọi, để web khởi động lại giữa chừng không làm mất số đã gọi. Kết quả không phụ thuộc nhịp cron (5 phút hay 1 phút).
3. Bước này không tự thử lại khi lỗi: lượt cron sau chính là lần thử lại.

**Gặp 429:**
4. Nghỉ hẳn cho POS đó tới hết mốc giãn, ban ngày cũng như vòng chốt. Pancake trả thời gian chờ dài hơn thì theo thời gian đó.
5. Hết nghỉ thì 60 phút kế mỗi lượt cron tối đa 4 lượt gọi.

**Khung giờ:**
6. Kiểm khung giờ theo đồng hồ thật trước **từng** lượt gọi. Không lượt gọi nào bắt đầu sau 18h00 (ban ngày) hoặc sau 21h30 (vòng chốt).

**Mốc "đã đọc":**
7. Chỉ ghi mốc đã đọc của một người (`at`, `from`) sau khi ghi chú của lượt đó đã vào bảng.
8. Người bị dừng vì Pancake bỏ qua bộ lọc, hoặc vì chạm trần số trang, không được tính là đã đọc đủ.

**Vòng chốt ngày:**
9. Người đọc lỗi xếp sau mọi người chưa lỗi của cả hai nhóm, thử lại nhiều nhất 15 phút một lần.
10. Vòng chốt không xong thì luôn có một dòng cảnh báo nêu còn ai, ở mọi nhánh.

**Hệ quả chấp nhận:** nhịp tối đa khoảng 96 lượt/giờ, nên nhân viên CSKH của POS đông nhất trễ tối đa khoảng 45 phút (mục 5 ước 35–40). Người giữ khách nhiều trang ban ngày vẫn khoảng 3 giờ một vòng; vòng chốt đọc lại đủ.

**Kiểm (thêm vào `tests/ghi-chu-theo-nguoi.test.ts`):**
1. Đếm lượt HTTP thật ở transport giả khi Pancake trả 503 và 429: không cửa sổ 60 phút nào quá 100.
2. Trần cửa sổ trượt với đồng hồ chạy trong lượt: bắt đầu 7h30, sau một quãng nghỉ, và ở nhịp cron 1 phút.
3. Mép khung: lượt cron bắt đầu 17h59 và 21h29 không gọi sau giờ đóng.
4. Vòng chốt: một người lỗi tới hết 21h30; ghi bảng lỗi một lượt; chuyển từ ban ngày sang.
5. Sau khi lên: PC đếm theo log 3 giờ đầu và sáng hôm sau lúc mở khung 7h30, không cửa sổ 60 phút nào quá 100; không có dòng lỗi.

## 8. Đã lên web đêm 23/12 (đợt 2, đợt 3 và yêu cầu ở mục 7)

**Bản đang chạy:** nhánh `claude/chot-ngay-ghi-chu-2312`.
- `1091880e` lên web 22h23: đợt 2, đợt 3 và các yêu cầu 1 đến 10 ở mục 7.
- `ab16d01b` lên web 23h11: giờ của từng lượt gọi được lấy ngay lúc gọi, sau các câu đọc bảng. Bản 22h23 lấy giờ trước các câu đọc đó, nên khi câu đọc phải chờ hơn 5 giây thì mốc lượt gọi bị ghi sớm; ở nhịp cron 1 phút, một giờ sau có thể thành 101 đến 102 lượt trong 60 phút. Bản 22h23 chỉ chạy ban đêm, lúc bước quét đang nghỉ, nên chưa có lượt gọi nào theo cách cũ.
- Lượt cron vắt qua 18h00 hoặc 21h30 trong lúc chờ đọc bảng thì POS bỏ lượt đó, lượt sau chạy đúng chế độ.

**Làm rõ yêu cầu 4 ở mục 7:** nghỉ ít nhất 60 phút tính từ lúc **nhận** 429 theo giờ thật. Pancake trả `Retry-After` dài hơn thì theo thời gian đó, tối đa 6 giờ.

**Kiểm trước khi lên:**
1. Đủ bộ test: 1.469 bài ở `1091880e`, 1.480 bài ở `ab16d01b`, không bài nào hỏng. Typecheck, lint của các tệp đổi, `build`, `build:pc`, `build:chat` đều đạt.
2. Review độc lập nhiều hướng cho từng bản, mỗi phát hiện có người khác dựng lại bằng mô phỏng. Ở `ab16d01b` không còn phát hiện mức chặn hay mức nặng.
3. Mô phỏng trên `ab16d01b` với số đo thật của POS đông nhất, ở nhịp cron 1 phút và 5 phút, có và không có câu đọc phải chờ (tới 290 giây):
   - 60 phút dày nhất đúng 100 lượt, mỗi lượt cron không quá 8 lượt;
   - nghỉ 429 đủ 3.600 giây tính từ lúc nhận;
   - không lượt gọi nào ngoài 7h30–21h30; công tắc tắt vòng chốt bật thì không lượt gọi nào từ 18h00;
   - vòng chốt của POS đông nhất xong sau 55 đến 71 phút với 90 lượt gọi.

**Lên web:** đổi bản ban đêm, ngoài khung quét và ngoài giờ báo cáo; web ngắt 18 giây (22h23) và 13 giây (23h11); mỗi lần đổi có tệp quay lại bản trước và bản sao sổ `notes_by_staff_v1`. Các lượt cron đầu sau mỗi lần đổi không có dòng lỗi mới.

**Luật đổi bản:** bản chạy thử trên PC không được tự đồng bộ, để không có hai tiến trình cùng gọi Pancake: tắt cron (`THP_CRON=0`), dùng tệp hẹn giờ riêng (`THP_DO_DB` trỏ tới một tệp mới, không dùng chung với web đang chạy) và chỉ mở trang đăng nhập. Chỉ tắt cron là chưa đủ, vì bộ hẹn giờ đồng bộ được lưu trong tệp hẹn giờ và tự chạy lại khi tiến trình khởi động (bổ sung 24/12). Từ bản trước 23/12 (sổ kiểu cũ) chỉ đổi sang bản mới ngoài 7h30–18h00.

**Kết quả ngày đầu, 24/12 (đọc log và bảng, chỉ đọc):** mỗi lượt đồng bộ không quá 8 lượt gọi, 60 phút dày nhất đúng 100 lượt, không gặp 429. Vòng chốt của POS đông nhất xong sau 55 phút, mọi POS chốt xong trước 19h00. So với Pancake: không thiếu ghi chú nào viết trước mốc của từng người.

**Việc của ngày 24/12 (đã xong):**
1. Sáng 24/12, lúc mở khung 7h30: PC đọc log các lượt đầu (kiểm 5 ở mục 7). Mỗi dòng phải có không quá 8 lượt gọi, 60 phút qua không quá 100, lỗi dưới 8.
2. Tối 24/12: vòng chốt chạy lần đầu; xem dòng "vòng chốt ngày ... xong" và báo cáo 22h.
3. Đợt sửa kế tiếp, mã `1f77875e` cùng nhánh: đã review độc lập xong sáng 24/12 (hai vòng, vòng nào cũng có người kiểm lại), không có phát hiện mức chặn hay mức nặng; đã lên web 8h35 ngày 25/12, nằm trong bản `94e990b6`. Nội dung:
   - một POS gặp 429 thì mọi POS của bước này cùng nghỉ vì dùng chung khoá, mốc nghỉ xét trước từng trang;
   - đọc được Pancake mà ghi bảng lỗi thì POS nghỉ tới giờ bắt đầu bước cộng 14 phút, tức chạy lại ở lượt phút 15;
   - Pancake lỗi liền nhiều lượt, kể cả lỗi chậm, thì POS bỏ các lượt chạy trong 4 phút kế;
   - ban ngày người đọc lỗi được thử lại sau 10 phút; nhân viên lỗi liên tiếp không làm người lành tới hạn hay người giữ khách mất lượt;
   - chỉ bắt đầu lượt gọi khi bước còn ít nhất 10 giây;
   - web tắt giữa chừng thì các lượt đã gọi vẫn được tính vào trần; đổi bản ban ngày từ sổ kiểu cũ không vượt trần;
   - hết 21h30 chưa chốt thì có đúng một dòng báo mỗi POS mỗi ngày;
   - ghi chú có mốc giờ hỏng hoặc phần tử lạ trong trang bị bỏ qua riêng, không làm hỏng cả POS;
   - `Retry-After` đọc được dạng số giây, dạng lặp và dạng ngày giờ.
   Kiểm trên `1f77875e`: typecheck và lint sạch, `build`, `build:pc`, `build:chat` đạt, gói chạy thử mở được trang. Đủ bộ 1.544 bài: 1.542 đạt; 2 bài còn lại là bài có sẵn của phần khác, không ghim giờ nên chỉ hỏng khi chạy trong khoảng 0h đến 5h, đổi giờ máy ra ngoài khoảng đó thì đạt. Mô phỏng nhiều ngày với số đo thật: 60 phút dày nhất vẫn đúng 100 lượt, không lượt gọi nào ngoài 7h30–21h30, vòng chốt của POS đông nhất xong sau khoảng 60 phút với 90 lượt gọi.
4. Sau đợt đó: một commit chỉ thêm bài kiểm cho các ngưỡng chưa có bài giữ (không đổi mã chạy, không cần lên web), và ghim giờ cho 2 bài nói trên.

## 9. Đợt 4 (24/12): mốc "Đã đếm tới HH:MM" ở mục Cuộc gọi

Thay cho ý 2 và ý 3 của mục 6. Mục đích: anh Vũ đếm lại số cuộc gọi trong ngày với Pancake thì biết phải so tới giờ nào. Con số trên web và app gồm mọi ghi chú viết trước mốc này trên khách của nhân viên CSKH, và có thể đã có thêm vài ghi chú viết sau mốc.

Bản đầu ghi "Đủ tới". Sau khi soi độc lập (24/12 chiều) đổi thành **"Đã đếm tới"**: bảng đếm theo người viết, mà vài ghi chú họ viết trên khách của người ngoài CSKH, khách chưa giao hoặc khách mới đổi người có thể tới đêm mới về, nên không được hứa "đủ".

### 9.1. Luật tính mốc (máy chủ)
- Nhân viên xét: đúng câu mà bước quét đang dùng (`teamSubquery('cskh', false)`, `COALESCE(is_active,1)=1`), chỉ ở POS đang xem **và** đang được đồng bộ (`pos_shops.enabled=1`, `shop_id` là số). Tách câu này trong `lib/pancake/sync.ts` (`notesStaff`) thành hàm dùng chung ở `lib/pancake/customers-sync.ts`; không chép lại lần hai.
- Mốc của một người ở một POS: `from["<pos>:<mã>"]` trong sổ `notes_by_staff_v1`, chỉ nhận mốc của hôm nay (giờ VN). Người ở nhiều POS: mốc cũ nhất.
- Mốc của cả thẻ: mốc **cũ nhất của mọi nhân viên CSKH** ở các POS đang xem, kể cả người không nằm trong bảng vì bộ lọc team. Lý do: một người có thể ghi chú trên khách của người khác, phần đó chỉ đủ khi khách của người kia đã được đọc lại.
- Người giữ khách ngoài CSKH (`holders`) được đọc mỗi 60 phút, nên không đưa vào mốc của thẻ; câu giải thích nói chung là phần này có thể về muộn.
- Mốc không bao giờ muộn hơn giờ đang xem và không quá 18:00. Mốc muộn hơn giờ hiện tại quá 5 phút là do đồng hồ máy từng chạy nhanh: coi như chưa đọc.
- Người CSKH bị khoá tài khoản giữa ngày: web thôi đọc khách của họ và mốc không xét họ, nhưng dòng của họ còn trong bảng nên dưới tên ghi `web ngừng lấy từ HH:MM`.
- **Đọc sổ trước, đọc ghi chú sau.** Trong `callsReport` hiện mọi câu nằm chung một `Promise.all`; phải `await loadNotesByStaff(...)` xong rồi mới chạy các câu còn lại. Đọc ngược thứ tự thì mốc có thể mới hơn số.
- `now` là tham số của `callsReport` (mặc định giờ hiện tại) để bài kiểm ghim được giờ.

### 9.2. Trường trả về
`/api/reports/calls`: `coverage.duToi` và `staff[].duToi`, `staff[].cham`, `staff[].duToiNhan`. `/api/reports/calls/history` và đường chi tiết cuộc gọi của app (`lib/reports/app-s2-s3.ts`): `duToi` ở gốc, cùng cách tính. Chỉ thêm trường, không đổi hay bỏ trường nào.

```ts
type DuToi = {
  chu: string;                          // câu hiện nguyên văn trên web và app
  muc: 'thuong' | 'chu-y' | 'tot';      // xám, màu theo dõi, xanh
  luc: string | null;                   // mốc trong câu (ISO UTC)
  giai: string;                         // một hai câu giải thích khi rê chuột hoặc chạm
  nguoi: number;                        // số nhân viên CSKH đang xét
  cham: number;                         // số người chậm hơn 60 phút
};
// staff[].duToi: mốc của riêng người đó (ISO) | null;  staff[].cham: true khi người đó chậm hơn 60 phút
// staff[].duToiNhan: chữ nhỏ hiện nguyên văn dưới tên khi số của người đó còn thiếu | null (không hiện gì)
```
Máy chủ soạn sẵn câu chữ để web và app luôn giống nhau, sau này sửa chữ không phải ra bản app mới.

`coverage.duToi = null` (không hiện gì) khi: kỳ xem không có hôm nay; bộ lọc `team=sale`; không có nhân viên CSKH nào ở POS đang xem; sổ chưa có mốc nào của hôm nay mà chưa tới 7h30; bản demo.

### 9.3. Các trạng thái

| Lúc | Điều kiện | `chu` | `muc` |
|---|---|---|---|
| trước 9h00 | còn người chưa được đọc hôm nay | `Số còn thiếu · web mới lấy xong 19/57 người` | thuong |
| từ 9h00 | chưa đọc được ai | `Web chưa lấy đủ số hôm nay` | chu-y |
| 9h00–18h00 | còn 3 người chưa được đọc hôm nay | `Đã đếm tới 13:35, trừ 3 người web chưa lấy được` (mốc của những người còn lại) | chu-y |
| 7h30–18h00 | đủ mốc, không ai quá 60 phút | `Đã đếm tới 14:05` | thuong |
| 7h30–18h00 | đủ mốc, có người quá 60 phút | `Đã đếm tới 13:02 · web đang lấy trễ` | chu-y |
| 18h00–21h30 | còn POS chưa chốt | `Đã đếm tới 17:25 · web đang lấy nốt` | thuong |
| từ 18h00 | mọi POS đang xem đã chốt **và** mọi người trong danh sách lúc này đều được đọc lại sau 18h00 | `Đã đếm xong tới 18:00` | tot |
| từ 21h30 | còn POS chưa chốt | `Đã đếm tới 17:25 · tối nay web chưa lấy xong` | chu-y |
| từ 18h00 | công tắc `notes_day_close_off` đang bật | `Đã đếm tới 17:25` | thuong |

- Buổi tối còn người cả ngày chưa đọc được thì câu nào cũng thêm `, trừ n người web chưa lấy được`, màu `chu-y`, không bao giờ xanh.
- Chữ dưới tên (`duToiNhan`): `web mới lấy tới 13:05` khi người đó chậm hơn 60 phút; `web chưa lấy đủ số` từ 9h00 khi chưa đọc được (câu nào cũng có chữ "web" để không hiểu nhầm là nhân viên gọi thiếu; không ghi "chưa lấy được", vì vài ghi chú vẫn về qua bước khách mới và đơn nên số bên cạnh thường lớn hơn 0); `web ngừng lấy từ 12:05` khi bị khoá tài khoản giữa ngày.
- Giờ ghi theo giờ VN, dạng `HH:MM`, làm tròn **xuống** phút.
- Kỳ nhiều ngày có hôm nay: thêm chữ đầu câu, `Hôm nay đã đếm tới 14:05`. Bộ lọc `team=all`: `CSKH: đã đếm tới 14:05`, vì Sale không được đọc theo cách này.
- `giai`: "Muốn đếm lại trên Pancake thì chỉ đếm ghi chú viết trước 14:05. Số trên web có thể nhiều hơn, vì web đã lấy thêm ghi chú viết sau giờ đó. Một số ghi chú viết trên khách của người ngoài CSKH, người đã nghỉ, khách chưa giao hoặc khách mới đổi người hôm nay có thể tới đêm mới về." Có người chưa đọc được, người chậm hoặc còn người phải đọc lại buổi tối thì thêm số người.

### 9.4. Hiện trên màn hình
- **Web, trang Cuộc gọi** (`app/calls-view.tsx`): một `StatusChip` cạnh tiêu đề, chữ là `chu`, màu theo `muc`, có dấu ⓘ; rê chuột, bấm hoặc chạm thì hiện `giai`. Dưới tên từng người hiện `duToiNhan`. Khung Lịch sử của một nhân viên có cùng dấu này. Kỳ có hôm nay thì trang tự tải lại 10 phút một lần khi đang mở.
- **Khung chú thích dùng chung** (`app/ui/tooltip.tsx`): ở chỗ có nút riêng để mở khung (mốc giờ, dấu [i], nút Đồng bộ), trên màn cảm ứng chạm để mở và giữ; chạm lại, chạm ra ngoài, chạm vào khung hoặc cuộn khuất thì tắt; chạm vào khung không bấm nhầm nút nằm dưới. Viên POS và thẻ số giữ như cũ: khung không chặn cú chạm kế tiếp.
- **Web, Tổng quan CSKH** (`app/team-overview-view.tsx`): nối `chu` vào dòng ghi chú của ô Cuộc gọi.
- **App** (Tổ app iOS, bản 25, làm sau khi máy chủ có trường; bản 24 chưa có dòng này, vẫn chạy bình thường với máy chủ mới): một dòng dưới tên thẻ "Cuộc gọi · Hôm nay", ở màn Chi tiết và màn lịch sử của từng người; chạm vào dòng thì hiện `giai`; dưới tên từng người hiện `duToiNhan`. Hiện nguyên văn chữ máy chủ trả, không tự ghép câu. Không có trường thì không hiện gì.
- Không thêm hiệu ứng, không thêm màu mới.

### 9.5. Bài kiểm bắt buộc (`tests/`)
1. Mỗi dòng trong bảng 9.3 và mỗi chữ dưới tên một ca, giờ ghim, đúng nguyên văn `chu` và `muc`; thêm ca đúng 60 phút (chưa chậm) và 60 phút 1 giây (chậm); ca đúng 7h30:00, 9h00:00, 18h00:00, 21h30:00.
2. Người ở 2 POS lấy mốc cũ nhất; chỉ xem 1 POS thì chỉ xét POS đó; mốc của hôm qua không được nhận; POS tắt đồng bộ không làm thẻ đứng mãi ở "chưa đọc được".
3. Bộ lọc theo team con: bảng chỉ có người của team nhưng mốc vẫn tính trên mọi nhân viên CSKH của POS.
4. Đọc sổ trước ghi chú: dựng D1 giả ghi lại thứ tự câu, câu đọc `notes_by_staff_v1` phải xong trước câu đọc `customer_notes` đầu tiên.
5. Sổ hỏng JSON hoặc câu đọc sổ lỗi: báo cáo vẫn ra đủ số, `duToi = null`.
6. Kỳ không có hôm nay: không đọc sổ (không thêm câu nào), kết quả giống hệt trước.
7. POS đã chốt mà có người vào CSKH sau giờ chốt, hoặc có người cả ngày chưa đọc được: không được xanh.
8. Mấy câu đọc để tính mốc không xếp hàng ở luồng của báo cáo nặng.
9. Hai lượt gọi liên tiếp ra cùng kết quả khi `now` như nhau (`tests/giam-tai-2`, `tests/so-dem-cuoc-goi` giữ nguyên, vẫn đạt).

### 9.6. Không đổi
Bước quét, trần lượt gọi, cách đếm cuộc, bảng dữ liệu, dạng sổ `notes_by_staff_v1`, quyền xem, thẻ báo cáo của bot.

### 9.7. Lên web
Nhánh `claude/len-toi-2412`, lên web 8h35 ngày 25/12 trong bản `94e990b6` (nhánh `claude/dot-sau-2512`, có thêm đợt 6 ở mục 11), web ngắt 12 giây. Bản này gồm cả đợt 5 ở mục 10. Voucher giấy đã lên trước đó, 15h16 ngày 24/12.

### 9.8. Đối chiếu trên dữ liệu thật (chỉ đọc)
Hai lệnh trong thư mục `do/`, chạy trên máy đặt web, mở database chế độ chỉ đọc, chỉ in câu chữ và số đếm:
- `xem-moc-that.ts`: chạy đúng mã tính mốc trên database thật để xem trước web sẽ ghi gì. Gói bằng esbuild trước khi đưa sang máy đặt web.
- `kiem-moc.mjs`: chụp danh sách ghi chú trong ngày và mốc của từng người, vài giờ sau so lại. Ghi chú viết trước mốc của một người, trên khách của chính người đó, mà lúc chụp chưa có thì mốc đã hứa sai: phải bằng 0.

Chiều 24/12 chạy thử: mọi POS ra mốc, trễ 20 đến 50 phút so với giờ xem, không ai chậm hơn 60 phút, tính hết dưới 10 mili giây. Trong sổ có vài người đã thôi là người giữ khách, mốc cũ từ sáng; mã tính mốc bỏ qua họ đúng như luật.

## 10. Đợt 5 (24/12): ghi chú trên khách của người ngoài CSKH, và cột "Note hôm nay"

**Hiện trạng đo được.** Phần lớn ghi chú về web trong 10 đến 30 phút. Riêng ghi chú mà CSKH viết trên khách đứng tên một người ngoài CSKH (khoảng 3% số ghi chú) thì chậm: người đó giữ rất nhiều khách, bước quét chỉ dành cho mọi người giữ khách một trang mỗi lượt 5 phút, đọc xong lại nghỉ 60 phút, nên một vòng mất hơn 3 giờ.

**Không làm.** Không tăng trần 100 lượt gọi mỗi giờ mỗi POS, không bớt lượt của nhân viên CSKH.

### 10.1. Lượt xoay vòng ban ngày đổi sang khách của người giữ khách
Mỗi lượt đồng bộ, web vẫn dành 5 lượt gọi (mỗi lượt 100 khách, `customer_ids`) để xoay vòng khách của nhân viên CSKH. Từ khi có bước quét theo người, ban ngày phần xoay vòng này gần như làm trùng việc. Vậy từ 7h30 đến 18h00, ở POS có người ngoài CSKH giữ hơn 12 trang khách, 5 lượt gọi đó đổi sang hỏi khách có ghi chú trong 90 ngày của **mọi** người giữ khách ở POS đó (cả người giữ ít, vì họ cùng chờ một trang mỗi lượt; cả nhân viên CSKH đã khoá tài khoản mà CSKH khác vẫn gọi khách của họ). Số lượt gọi không đổi.
- `holdersToWatch` (`lib/pancake/customers-sync.ts`) quyết định có đổi hay không, danh sách xếp theo mã để con trỏ không trỏ sang người khác khi danh sách lập lại mỗi giờ. Ngoài khung giờ, bước quét đang nghỉ vì 429, sổ thiếu danh sách, hoặc danh sách quá một ngày không lập lại thì xoay vòng như cũ.
- `syncCskhWatch` thêm tham số `noteSince`; con trỏ riêng `giu:<pos>` nên vòng của CSKH không bị lệch. Hết một vòng trong lượt thì dừng lượt đó, không hỏi lại đúng nhóm vừa hỏi. Lô cuối của một người mà không khách nào còn trên Pancake (đã xoá hoặc gộp) thì lượt sau đi tiếp, trước đây kẹt mãi ở đó.
- Log mỗi lượt: `giu khach <pos>: hỏi N khách, Pancake trả M, K có ghi chú mới`.

### 10.2. Cột "Note hôm nay", "Cần note" ở mục CSKH
Hai cột này (và số trên menu, app) đọc `last_note_at`, `note_count` ở dòng khách. Trước đợt này chỉ các lượt hỏi `customer_ids` ghi hai cột đó, nên ban ngày cột chậm hơn số cuộc gọi vài giờ; bỏ lượt xoay vòng mà không sửa chỗ này thì cột còn thiếu nặng hơn. Vậy bước quét theo người ghi luôn hai cột (`writeLastNotes`): khách nào Pancake có ghi chú mới hơn bản đang lưu thì ghi lần note cuối, số ghi chú và mọi ghi chú có trong danh sách. Số ghi chú web giữ khác số Pancake vừa báo thì xếp vào hàng chờ lấy đủ như trước. Bước này lỗi thì chỉ ghi log, số cuộc gọi và mốc giờ vẫn đúng.

### 10.3. Kết quả chạy giả lập cả ngày (Pancake giả, số ảo, chạy đúng mã đồng bộ)

| | Bản đang chạy | Bản mới |
|---|---|---|
| "Note hôm nay" lúc 17h so với Pancake giả | 68% | 97% |
| Ghi chú trên khách của người giữ, khách có ghi chú trong 90 ngày: trung bình, 90% dưới | 73 phút, 163 phút | 30 phút, 64 phút |
| Ghi chú trên khách của nhân viên CSKH: trung bình | 18 phút | 18 phút |
| Lượt gọi Pancake 7h30–18h ở POS lớn | 3.601 | 2.890 |
| 60 phút dày nhất ở POS lớn | 409 | 289 |

Chạy thêm bốn tình huống (Pancake trả chậm, Pancake lỗi 429, 500 và 503, ghi chú bị xoá, POS không có người giữ khách): không tình huống nào có 60 phút dày nhất nhiều lượt gọi hơn bản đang chạy.

Hai người soi độc lập chạy thêm (24/12 chiều), chỗ bản mới gọi nhiều hơn:
- POS không có người giữ nhiều khách, Pancake cứ lỗi 500 với 3 trong 12 nhân viên: nhiều hơn khoảng 2%, vì người vừa lỗi được thử lại sau 10 phút thay vì 30 phút. Ngày thường và khi gặp 429 thì ít hơn ở mọi POS.
- Nếu danh sách khách chỉ kèm một ghi chú gần nhất (thực tế không phải vậy, xem 10.5): cả ngày bằng nhau, nhưng lượt lấy đủ dồn từ tối sang ban ngày.
- Trần 100 lượt mỗi 60 phút của bước quét theo người giữ nguyên trong mọi tình huống.

**Phần còn chậm.** Khách của người giữ mà quá 90 ngày chưa ai ghi chú, khách chưa giao, khách của nhân viên đã nghỉ mà ít người gọi: vẫn đi theo bước quét từng trang hoặc vòng đêm, thường vài giờ tới đêm mới về. Riêng cửa hàng trên 10.000 khách, vòng đêm chỉ đọc lại khách có sửa trong 60 ngày: khách nằm ngoài khoảng đó mà Pancake không đổi `updated_at` khi có ghi chú mới thì ghi chú chưa về được (xem cuối mục 11.10).

**Không đổi.** Trần lượt gọi, vòng chốt ngày, cách đếm cuộc, mốc "Đã đếm tới" (mốc của người giữ khách vẫn tính theo bước quét từng trang, nên vẫn là lời hứa chắc chắn), quyền xem.

### 10.4. Bài kiểm
- `tests/cskh-watch.test.ts`: khung giờ, ngưỡng số trang, nghỉ 429, danh sách cũ, sổ hỏng; chỉ hỏi khách trong 90 ngày, hết vòng thì dừng lượt, lô trống cuối đi tiếp, lô trống đủ 100 khách giữ nguyên con trỏ, hết quỹ giờ thì dừng; chạy cả lượt đồng bộ nền ban ngày và buổi tối, đếm số lượt gọi.
- `tests/lan-note-cuoi.test.ts`: hai cột theo kịp ngay ở bước quét theo người, danh sách chỉ kèm vài ghi chú, ghi chú bị xoá, không ghi lùi, ghi lỗi không chặn bước quét; "Note hôm nay" đủ ngay sau một lượt đồng bộ ban ngày.
- Cố tình làm hỏng 20 chỗ trong phần mới: bài kiểm phát hiện cả 20.

### 10.5. Đo trên máy thật
Trước khi lên (24/12 lúc 17h16, chỉ đọc, bằng `do/note-hom-nay.ts`), so cột "Note hôm nay" với số khách có ghi chú mà web đã giữ:
- POS lớn nhất cột mới đếm được 88%, các POS khác 99% đến 100%. Thực tế nhẹ hơn bản giả lập (68%), nhưng cùng một chỗ hụt.
- Danh sách khách của Pancake kèm đủ ghi chú, không cắt còn vài ghi chú gần nhất, nên số ghi chú ghi theo danh sách là đúng.
- Khách của nhân viên CSKH đã khoá tài khoản: cả tuần không có ghi chú mới nào, không cần làm gì thêm.
- POS lớn nhất hỏi hết khách của người giữ khách (có ghi chú trong 90 ngày) mất khoảng 65 phút một vòng.

Sau khi lên:
- Sáng 26/12: độ trễ của ghi chú trên khách của người giữ (dòng log `giu khach`, trần lượt gọi vẫn dưới 100 mỗi giờ mỗi POS).
- Chiều 25/12: chạy lại `do/note-hom-nay.ts`; cột phải đạt từ 99% ở mọi POS. Đo xong mới coi là xong.

### 10.6. Để đợt sau (không chặn lần lên này)
1. Ghi hai cột mà bảng bận giữa chừng: các khách đã ghi xong chưa được xét vào hàng chờ. Danh sách kèm đủ ghi chú nên lượt sau tự đủ; vẫn nên xét ngay cả khi ghi dở.
2. Khách của nhân viên CSKH đã khoá tài khoản mà không nằm trong danh sách người giữ khách: ban ngày không còn lượt xoay vòng nào hỏi tới. Số đo 24/12: cả tuần không có ghi chú mới nào; đo lại mỗi khi có nhân viên nghỉ. Cần thì để 1 trong 5 lượt gọi ban ngày cho nhóm này.
3. Người phụ trách khách đổi trong ngày: ở POS lớn cột "Data cầm" chỉ theo kịp khi Pancake đổi `updated_at` hoặc tới vòng tối. Bước quét theo người đã đọc sẵn người phụ trách, có thể ghi luôn mà không gọi thêm.
4. Khách có ghi chú mới nhất đã bị xoá: lần nào hỏi tới cũng xếp lại hàng chờ, tốn một lượt gọi. Làm cùng lúc với việc bỏ ghi chú đã xoá khỏi số cuộc gọi (đổi số, cần plan riêng).
5. (Đã làm tối 24/12, xem 10.7.) Bước lấp thiếu mỗi ngày chỉ đếm ghi chú nguồn `customer`; ghi chú vào web qua đơn hàng thì ngày nào cũng bị xếp lại.
6. Đọc ghi chú trong danh sách khách ở một chỗ duy nhất (`listedNotes`).

### 10.7. Bổ sung trước khi lên web (24/12 tối): hàng chờ ghi chú và vòng duyệt khách ban đêm

Đo trên máy thật (chỉ đọc) rồi mới sửa. Ở đây chỉ ghi tỉ lệ.

**Bước dò thiếu mỗi sáng (mục 10.6 ý 5): đã làm.** Khoảng 92% số khách bị xếp hàng chờ mỗi sáng thật ra đã đủ ghi chú, vì web chỉ đếm ghi chú lấy theo khách mà bỏ qua ghi chú vào qua đơn hàng và qua bước quét theo người. Nay đếm mọi nguồn. Khách thiếu thật được lấy ngay trong buổi sáng.

**Hàng chờ ghi chú.** Mỗi lượt lấy 40 khách ở cuối hàng, nên vài khách lấy không được là chặn cả hàng.
- Pancake báo lỗi với một khách, hoặc khách chưa có mã Pancake: khách đó về đầu hàng để khách khác tới lượt.
- Pancake báo khách có ghi chú mà trả về rỗng: nghỉ 3 giờ mới hỏi lại, vẫn giữ trong hàng.
- Pancake báo không có khách này (404): cũng nghỉ 3 giờ.
- Hết quỹ thời gian của lượt: lần đầu giữ nguyên chỗ; cùng một khách làm hết quỹ hai lượt liền thì về đầu hàng.

**Vòng duyệt khách ban đêm (22h30–5h30).** Ở POS đông nhất, từ 18/12 đêm nào vòng này cũng dừng sau khi đọc được khoảng 7 ngày.
- Nguyên nhân: Pancake trả giờ UTC mà không ghi chữ Z. Máy đặt web chạy giờ Việt Nam nên đọc lệch 7 tiếng; một nhóm khách được sửa đúng lúc nửa đêm bị coi là ngoài khoảng đang hỏi, web tưởng Pancake bỏ qua bộ lọc và dừng cả vòng.
- Sửa: đọc giờ theo UTC như mọi chỗ khác. Mỗi đêm hỏi lại tổng số khách của cửa hàng (trước đây giữ số của lần nạp đầu, cửa hàng có thêm khách là vòng dừng sớm). Sau lần nạp đầu, cửa hàng trên 10.000 khách mỗi đêm chỉ đọc lại khách có sửa trong 60 ngày, cửa hàng nhỏ hơn vẫn đọc hết danh sách. Vòng dừng vì Pancake bỏ qua bộ lọc thời gian không được tính là đã nạp xong lần đầu.
- Một trang Pancake báo lỗi: các trang đã đọc vẫn được lưu, lượt gọi lại cũng tính vào trần, lượt sau đọc tiếp đúng trang đó. Lỗi ba lượt đồng bộ liền mà Pancake vẫn trả lời được một lời gọi nhẹ thì bỏ qua trang đó, đêm sau hỏi lại. Cả Pancake hay mạng đang hỏng thì giữ nguyên trang để không bỏ nhầm trang tốt.
- Trần 150 lượt gọi mỗi giờ mỗi POS giữ nguyên. Chạy giả lập hai đêm liền bằng số khách ảo: POS đông nhất xong trước 5h30 ở cả hai đêm, không giờ nào quá 150 lượt.

**Thẻ của bot.** Người chỉ xem một team hỏi bot thì câu trả lời ghi rõ là số của team đó.

**Bài học.** Giờ của Pancake luôn phải ghép chữ Z trước khi đọc; bài kiểm chạy ở máy giờ UTC không thấy lỗi này, nên bài kiểm mới chạy ở giờ Việt Nam.

**Biết trước.** Từ sáng hôm sau ngày lên web, số cuộc gọi của vài ngày cũ có thể tăng nhẹ vì web lấy thêm được ghi chú còn thiếu. Vài khách sẽ luôn hiện là thiếu (ghi chú nằm ở mã khách khác, ghi chú không có giờ tạo), mỗi khách tốn khoảng một lượt gọi mỗi ngày.

## 11. Đợt 6 (25/12): ghi chú đã xoá trên Pancake, và khách đổi người phụ trách trong ngày

**Vì sao.** Nhân viên ghi nhầm rồi xoá ghi chú trên Pancake: trang khách của Pancake không còn hiện ghi chú đó, nhưng web đã lưu trước khi xoá thì vẫn đếm. Đo ngày 17/12 trên khách của một nhân viên: khoảng 0,2% số ghi chú đã bị xoá. Ít, nhưng ai đếm tay trên Pancake rồi so với web thì lệch đúng chỗ này. Cùng nguyên tắc với đơn bị xoá trên Pancake (22/12): thôi đếm, không xoá dòng nào.

**Cách nhận biết.** Pancake vẫn trả ghi chú đã xoá, kèm giờ xoá (`removed_at`). Đo sáng 25/12 trên dữ liệu web lấy qua khoá API (ghi chú khách đi kèm 5.000 đơn mới nhất): ghi chú nào cũng có trường này, 0,34% đã bị xoá. Danh sách khách qua khoá API thì đo sau đêm đầu, ở mục 11.4. Không gọi Pancake thêm lượt nào.

### 11.1. Cách làm
- Thêm cột `removed_at` vào bảng `customer_notes` (`drizzle/0064_ghi_chu_da_xoa.sql`). Máy PC không tự chạy migration, nên web tự thêm cột lúc khởi động và trước lượt đồng bộ đầu tiên (`ensureNoteRemovedAt`, `lib/pancake/note-removed.ts`). Thêm cột không đọc, không ghi lại dòng nào.
- Thấy ghi chú có giờ xoá mà web đang đếm: ghi giờ xoá vào cột. Chưa từng lưu thì bỏ qua như trước.
- Ban ngày bước quét theo người xét ghi chú viết hôm nay và hôm qua. Vòng chốt ngày (18h00–21h30) và vòng duyệt khách ban đêm lùi 62 ngày, đủ tháng này và tháng trước.
- Pancake trả lại ghi chú như còn thì đếm lại. Chỉ danh sách khách được bỏ dấu này; ghi chú kèm đơn và `load_customer_notes` chỉ được đánh dấu, vì hai chỗ đó chưa chắc kèm giờ xoá.
- Mọi câu đếm hoặc liệt kê ghi chú thêm điều kiện "chưa bị xoá": số cuộc gọi, khung Lịch sử, khung ghi chú của khách, ghi chú mới nhất ở mục CSKH, hồ sơ nhân viên, dòng thời gian của khách, bot. Có một bài kiểm đọc mã nguồn: câu mới nào đọc bảng này mà quên điều kiện thì bài kiểm báo đỏ; câu cố ý không lọc phải nằm trong danh sách kèm lý do.
- Hai cột "Lần note cuối" và "Số note" trên dòng khách tính theo ghi chú còn sống. Khách có ghi chú mới nhất bị xoá cũng hết bị xếp lại hàng chờ ở mỗi lượt (mục 10.6 ý 4).
- Sổ đêm: ngày có ghi chú vừa bị đánh dấu được đêm đó tính lại, trong ngày thì đọc thẳng ghi chú gốc như đã làm.

### 11.2. Số nào đổi
Số ghi chú và số cuộc gọi giảm rất nhẹ, khoảng 0,2%, ở những ngày có ghi chú bị xoá. Không đổi luật gộp cuộc, không đổi quyền xem, không đổi trần lượt gọi. Mục Cuộc gọi ghi thêm câu "Ghi chú đã bị xoá trên Pancake thì không tính." ở phần cách tính.

### 11.3. Bài kiểm
- `tests/ghi-chu-da-xoa.test.ts`: đánh dấu, khôi phục, chưa từng lưu, xoá ghi chú mới nhất và ghi chú duy nhất của khách, ngày cũ, sổ đêm, hai khung lịch sử, dữ liệu cũ chưa có cột, bài kiểm đọc mã nguồn.
- `tests/demo-world.test.ts`: dữ liệu ảo có mỗi POS mỗi ngày một ghi chú gõ nhầm đã xoá.
- Cố tình làm hỏng 10 chỗ trong phần mới: bài kiểm phát hiện cả 10.

### 11.4. Lên web và đo lại
- Đã lên web 8h35 ngày 25/12, mã `94e990b6`, web ngắt 12 giây. Vòng duyệt đêm đầu tiên đánh dấu một lần cho 62 ngày, sổ đêm tính lại ngay trong đêm.
- Sáng hôm sau, chỉ đọc: đếm số ghi chú đã đánh dấu trên tổng số ghi chú 62 ngày, dự kiến từ 0,1% đến 0,5%. Trên 2% là bất thường, quay lại bản trước rồi tìm nguyên nhân. Bằng 0 thì danh sách khách qua khoá API không kèm giờ xoá, số giữ như cũ, tìm cách khác.
- Chọn 5 ghi chú vừa bị đánh dấu, xem trên trang khách của Pancake: cả 5 phải không còn hiện.
- Quay lại: bản trước bỏ qua cột mới, chạy bình thường. Sau khi quay lui, hôm nay đếm theo cách cũ; các ngày trước đã dựng lại sổ thì giữ số mới. Muốn các ngày đó cũng về cách cũ thì đánh dấu lại chúng trong `calls_daily_dirty` để đêm sau bản cũ tự dựng lại.

**Biết trước.** Bản chạy thử ở cổng 8799 dùng chung cơ sở dữ liệu cũng thêm cột này; bản đang chạy không đọc cột nên không ảnh hưởng.

### 11.5. Khách đổi người phụ trách trong ngày (mục 10.6 ý 3)
**Vì sao.** Phần sửa ở mục 10.1, lên web cùng bản này, làm cho POS đông nhất ban ngày không còn xoay vòng hỏi lại từng khách của CSKH. Không sửa thêm thì khách đổi người phụ trách trên Pancake mà `updated_at` không đổi phải tới tối cột "Data cầm" và "Cần note" mới theo kịp.

**Cách làm.** Bước quét theo người đã đọc sẵn danh sách khách của từng nhân viên CSKH mỗi 30 phút. Khách nào trong danh sách mà web còn ghi là của người khác hoặc chưa giao ai thì đổi sang người này. Không gọi Pancake thêm lượt nào. Web đọc trước rồi chỉ ghi đúng những khách lệch, trang nào không ai đổi thì không ghi gì, người đang bấm lưu trên web không phải chờ. Log mỗi lượt ghi thêm "N khách đổi người phụ trách".

**Phần chưa làm.** Khách bị lấy khỏi nhân viên CSKH để giao cho người ngoài CSKH, hoặc bỏ trống người phụ trách: web biết khi Pancake đổi `updated_at` hoặc ở vòng xoay buổi tối cùng ngày, như trước.

**Bài kiểm.** `tests/lan-note-cuoi.test.ts`: khách của người khác, khách chưa giao, khách trùng mã ở POS khác, khách lạ lẫn trong danh sách, khách chưa có trên web, chạy lại lần hai không ghi gì. Cố tình làm hỏng 4 chỗ, bài kiểm phát hiện cả 4.

**Đo lại.** Vòng chốt ngày (18h00–21h30) đọc đủ danh sách của từng người, nên log mỗi lượt ghi luôn "khách đang giữ của N người: Pancake X, chênh ròng từng người lúc vừa đọc: web thiếu A, thừa B", lấy từ tổng Pancake trả kèm danh sách, không gọi thêm lượt nào. Một người vừa thiếu 2 vừa thừa 1 thì tính là thiếu 1. Tối 26/12 cộng các dòng này theo POS: thiếu phải dưới 1%. "Thừa" là khách đã xoá hoặc gộp trên Pancake mà web còn giữ, ghi lại để xét sau.

### 11.6. Hai chỗ ghi rõ là số của ai
- **Phím "Số bây giờ" trong phòng bot.** Leader đã gán team nhận số Sale, CSKH, MKT của team mình, còn doanh thu công ty, doanh thu theo POS, chi phí QC và đơn chuyển đi là số cả công ty. Thẻ nay ghi rõ phần nào của team, phần nào của cả công ty; ô chi phí QC bỏ tỉ lệ trên doanh thu với người hỏi là Leader, vì hai số khác phạm vi.
- **Khối "Dự đoán & khuyến nghị".** Khối này tính trên cả bộ phận, kể cả khi người xem chỉ quản một team. Nay có thêm câu "số của cả bộ phận, không riêng team của bạn".

Không đổi quyền xem. Ở mục này chỉ đổi chữ; KPI trong thẻ của Leader đổi cách tính, xem 11.8. Bài kiểm: `tests/bot-cai-dat.test.ts`, `tests/advisor-dem.test.ts`.

### 11.7. Đơn Pancake từ chối cho xem (phần chốt ngày 24/12 của plan 2026-12-22-kiem-so)
**Vì sao.** Có một ít đơn (đều trạng thái Mới, 0 đ) mà danh sách ngày của Pancake không có, hỏi thẳng thì Pancake trả "không có quyền xem". Đêm nào các đơn này cũng nằm trong mục "chưa rõ" và chiếm chỗ của đơn đã xoá thật.

**Cách làm** (`lib/pancake/doi-chieu-don.ts`).
- Ngày nào có đơn bị từ chối thì hỏi thêm một đơn khác của ngày đó. Đơn kia xem được thì tính một đêm; đơn kia cũng bị từ chối là khoá thiếu quyền, không tính.
- Đủ 3 đêm thì tách khỏi "chưa rõ", 7 đêm mới hỏi lại một lần. Log ghi "N đơn Pancake từ chối cho xem".
- Đơn hiện lại trong danh sách, xem được lại hoặc đã xoá thì tự ra khỏi sổ. Không đơn nào đổi trạng thái, đơn vẫn được đếm như cũ.

**Bài kiểm.** `tests/doi-chieu-don.test.ts` thêm 4 bài; cố tình làm hỏng 12 chỗ, bài kiểm phát hiện cả 12. Quay lại bản trước thì phần sổ này không ai đọc, không ảnh hưởng.

### 11.8. Sửa sau lượt soi đầu (25/12)
Bốn người soi độc lập đều nói lên được, và chỉ ra 12 chỗ nhỏ. Mười một chỗ đã sửa, một chỗ xử bằng bước ghi trong lệnh.

**Một mã ghi chú nằm ở hai khách.** Khi Pancake gộp hoặc chép khách, một ghi chú có thể nằm ở hai khách, một bên đã xoá, một bên còn. Trước khi sửa, hai bên thay nhau đánh dấu rồi bỏ dấu nên số cuộc gọi lật 0/1 ở mỗi lượt quét. Nay chỉ khách đang đứng tên dòng ghi chú mới đánh dấu được, bên còn thì nhận dòng về mình. Giả lập hai ngày: trước 62 lần lật, nay 2 lần rồi đứng yên.

**Ghi chú được khôi phục.** Vòng chốt ngày và vòng duyệt đêm tra thêm các ghi chú Pancake trả như còn mà web đang mang dấu xoá, rồi bỏ dấu. Trước đây chỉ bỏ dấu khi khách có thay đổi khác. Tra 10.000 mã trên bảng 1,2 triệu ghi chú ảo mất 0,04 đến 0,8 giây, ở luồng đọc của việc nền. Tra lỗi thì bỏ qua trang đó, ghi chú vừa đọc vẫn được ghi.

**Gõ nhầm rồi xoá ngay.** Danh sách khách báo ghi chú đã xoá mà `load_customer_notes` trả như còn, không kèm giờ xoá: không ghi vào nữa.

**Dòng khách theo kịp.** "Số note" và "Lần note cuối" được sửa ở lượt sau nếu lượt trước ghi lỗi, hoặc đơn hàng đã đánh dấu trước. Xoá ghi chú ở giữa thì chỉ giảm số note. Dòng đã đúng thì không ghi.

**Dò khách thiếu ghi chú.** Câu dò mỗi sáng chỉ đếm ghi chú còn trên Pancake. Trước đó khách thiếu một ghi chú mà có một ghi chú đã xoá trông như đủ.

**"Số bây giờ" của Leader đã gán team.** KPI chỉ cộng KPI của từng người trong team; không ai có KPI thì ghi "Chưa có KPI riêng của team", không so với KPI của cả bộ phận. Không còn báo "chi mà chưa ra doanh thu New" từ chi phí của cả công ty. Việc quá hạn ghi rõ "cả công ty". Báo cáo gửi theo giờ và thẻ của người xem cả công ty giữ nguyên từng chữ, có bài kiểm so.

**Lệnh /dongbo** đọc theo chỉ mục của từng POS thay vì quét cả bảng ghi chú, và ghi thêm câu "Không tính ghi chú đã bị xoá trên Pancake". Khung ghi chú khách và khung khách của Mentor luôn đi theo chỉ mục khách.

**Thêm cột lúc khởi động.** Database đang bận thì thử lại khoảng một phút rồi mới báo lỗi.

**Quay lại bản cũ qua đêm rồi lên lại.** Bản cũ dựng sổ đêm có tính ghi chú đã xoá. Trước khi lên lại phải đánh dấu tính lại những ngày bản cũ đã dựng (một câu ghi vào `calls_daily_dirty`, sao lưu trước, Đầu não ra lệnh). Bỏ bước này thì vài ngày lệch khoảng 0,2% cho tới khi ngày đó được tính lại.

**Bài kiểm.** `tests/ghi-chu-da-xoa-2.test.ts` (10 bài), `tests/ghi-chu-da-xoa-bao-cao.test.ts` (thêm ghi chú đã xoá vào mọi khách thì 12 chỗ hiện số đều giữ nguyên, bỏ dấu xoá thì chỗ nào cũng đổi), `tests/bot-leader-team.test.ts` (đủ 5 bot).

### 11.9. Sửa sau lượt soi thứ hai (25/12)
Ba người soi và một người phản biện đều nói lên được, không lỗi chặn, còn 13 chỗ nhỏ: 7 chỗ đã sửa, 3 chỗ là thiếu bài kiểm thì đã thêm, 3 chỗ để đợt sau (cuối mục 11.10).

**Một mã ghi chú ở hai khách của hai nhân viên, đọc ở hai lượt khác nhau.** Trước khi sửa: đọc bên còn trước, lượt sau đọc bên đã xoá thì ngày đó thiếu một cuộc từ khoảng 18h tới hết vòng duyệt đêm. Nay vòng chốt và vòng duyệt đêm cùng nhớ, theo từng POS và tối đa 12 tiếng, những ghi chú vừa thấy còn ở một khách mà web đang ghi ở khách khác. Tới bên kia mà Pancake báo đã xoá thì chuyển dòng sang khách còn giữ, vẫn đếm. Đọc bên đã xoá trước thì thiếu đúng một lượt quét rồi có lại. Ghi chú còn ở cả hai khách thì để yên một chỗ, không ghi gì.

Dòng log "vòng chốt ngày ... xong" và "dừng vòng" ghi thêm "K ghi chú web đang ghi ở khách khác", chuyển xong thì thôi đếm. Số này cho biết cửa hàng có nhiều khách đã bị gộp trên Pancake hay không.

**Hai ghi chú của một khách cùng bị xoá, một hôm nay, một ngày cũ.** Ban ngày bước quét rà luôn ghi chú cũ hơn (62 ngày) của đúng khách vừa có ghi chú bị xoá. Trước khi sửa, ngày cũ đếm thừa một cuộc tới vòng chốt 18h.

**Sổ đơn Pancake từ chối** dùng chung cho mọi POS, nới từ 500 lên 3.000 đơn. Tràn sổ thì đơn cũ bị đẩy ra trước khi đủ 3 đêm và không đơn nào được gắn nhãn.

**Leader có người đứng chung hai team.** Trong thẻ "Số bây giờ" có thêm dòng của team kia, chỉ gồm phần của người đứng chung. Dòng đó nay ghi "(phần của người đứng chung)" và không so KPI. Dòng của team mình giống hệt dòng người xem cả công ty thấy.

**Chú thích trang Cuộc gọi** nói rõ: số ghi chú đã gom tính cả ghi chú đã bị xoá trên Pancake, còn số cuộc thì không.

**Bài kiểm.** `tests/ghi-chu-da-xoa-3.test.ts` (10 bài), thêm vào `tests/bot-leader-team.test.ts`, `tests/doi-chieu-don.test.ts`, `tests/lan-note-cuoi.test.ts`. Bài đọc mã nguồn nay tìm cả câu JOIN, cả thư mục `app`, `chat`, `pc` và tệp `.tsx`. Cố tình làm hỏng 28 chỗ, bài kiểm phát hiện 27; chỗ còn lại là lớp chặn thứ hai, bỏ đi cũng không sai số.

### 11.10. Sửa sau lượt soi thứ ba và thứ tư (25/12)
Lượt ba soi phần vừa sửa ở 11.9: hai người soi, một người phản biện, không lỗi chặn. Lượt bốn: một người mới soi riêng phần sửa của lượt ba, cũng không lỗi chặn.

**Số điện thoại đi theo khách.** Khi chuyển dòng ghi chú sang khách còn giữ nó, web đổi mã khách mà quên đổi số điện thoại, nên khung Lịch sử hiện tên khách này với số và đơn của khách kia. Nay đổi cả hai. Khách không có số thì để trống.

**Chỗ nhớ đã cũ thì không dùng.** Chỗ nhớ "ghi chú còn ở khách khác" có thể cũ vài tiếng. Nay chỉ chuyển dòng khi web còn ghi ghi chú ở đúng khách vừa báo xoá, và khách đó xoá trước lúc web thấy bên kia còn. Xoá sau lúc đó thì có thể cả hai bên cùng bị xoá, nên web đánh dấu như trước; đọc lại bên kia mà còn thì có lại. Chuyển xong và ghi xong thì quên. Lần ghi hỏng, hoặc dừng sau bất kỳ câu nào, thì lượt sau vẫn làm lại đúng. Chỗ nhớ đầy 2.000 mục thì mục đang có vẫn được cập nhật giờ vừa thấy.

**Khôi phục ghi chú cũ trong ngày.** Nhân viên xoá nhầm rồi khôi phục ghi chú của ngày cũ thì ngày đó có lại ở lượt quét kế tiếp, không chờ vòng chốt 18h.

**Bấm vào dòng team đứng chung** trên thẻ "Số bây giờ" của Leader mở đúng bảng nhân viên của team đó. Ở 11.9 câu "(phần của người đứng chung)" nằm trong tên team nên bấm vào mở cả trang bộ phận.

**Bài kiểm.** `tests/ghi-chu-da-xoa-4.test.ts` (12 bài, 46 trường hợp, có ba múi giờ), thêm kiểm đường bấm vào `tests/bot-leader-team.test.ts`. Cố tình làm hỏng 54 chỗ, bài kiểm phát hiện 53; chỗ còn lại vẫn là lớp chặn thứ hai nói ở 11.9.

**Giả lập.** 393 chuỗi hai đến ba ngày sinh ngẫu nhiên, số ảo, chạy đúng mã đồng bộ, ghi chú nằm ở hai khách nhiều hơn thực tế rất nhiều, có chuỗi cho Pancake trả lỗi, ghi hỏng hoặc web khởi động lại giữa chừng. Sau vòng duyệt đêm, so với bản ở 11.8 thì đúng thêm 84 chỗ và sai thêm 4 chỗ (bản ở 11.9 sai thêm 66 chỗ). Dòng ghi chú kèm nhầm số điện thoại của khách khác: bản ở 11.9 có 1.091 chỗ, nay 0. Số lượt gọi Pancake như cũ, chênh dưới 0,01%.

**Để đợt sau.**
1. Cửa hàng trên 10.000 khách: khách không thuộc nhân viên CSKH nào và quá 60 ngày không có thay đổi trên Pancake thì không bước nào đọc lại. Ghi chú mới viết trên khách đó về web khi Pancake đổi `updated_at`; Pancake không đổi thì không về, ghi chú bị xoá cũng vẫn được đếm. Ý làm: duyệt xong phần 60 ngày thì vòng đêm đi tiếp phần khách cũ hơn, mỗi đêm một đoạn, trong đúng trần 150 lượt mỗi giờ mỗi POS. Ước vài đêm một vòng ở POS đông nhất; đo số lượt gọi của vài đêm đầu rồi mới làm.
2. Khách bị gỡ người phụ trách trên Pancake vẫn nằm trong "Data cầm" của người cũ tới khi có bước khác hỏi tới khách đó.
3. "Số bây giờ" của Leader chỉ cộng KPI từng người, chưa dùng KPI đặt cho cả team. Đếm xem có team nào đặt KPI kiểu đó không rồi mới quyết.
4. Trước khi chuyển dòng thì hỏi lại Pancake đúng khách đang nhớ: đúng nhất, tốn thêm một lượt gọi khi gặp. Đếm xem mỗi tối có bao nhiêu ghi chú như vậy (câu log ở 11.9) rồi mới quyết.
5. Khách không có số điện thoại nào, nhận về một ghi chú của hôm nay đang mang dấu đã xoá ở khách khác: dòng vẫn giữ số của khách kia. Có từ trước, hiếm, số cuộc gọi không sai. Sửa ở câu ghi ghi chú dùng chung, kèm bài kiểm riêng.
6. Vòng duyệt khách đang dở lúc chuyển bản mà đã lùi quá 60 ngày thì đêm đó chỉ đọc một đoạn rồi dừng, đêm sau mới duyệt đủ. Ý làm: con trỏ dở đã quá 60 ngày thì bắt đầu vòng mới.
7. Khi chuyển một ghi chú sang khách khác, log ghi thêm mã ghi chú và hai mã khách, để tra lại được nếu có số nào bị hỏi.
