# Giữ sẵn báo cáo vừa xem lâu hơn, tính chung một kỳ (26/12/2026)

## 1. Mục tiêu
Anh Vũ 26/12: muốn bấm vào là ra số, và hỏi tốc độ web giờ cao điểm ra sao. Sau bản sửa khối thẻ Tổng quan Sale (`9952d41e`), chỗ chờ
lâu còn lại là lượt mở sau một quãng không ai xem trang đó.
Mục tiêu: trong giờ làm, trang đã có người xem trong 3 giờ gần nhất (kỳ không quá 31 ngày) thì mở lại phần lớn là có số ngay; máy
tính ít hơn cho cùng một kết quả.

## 2. Không được đổi
- Mọi con số, cách tính, tên gọi, quyền xem, phạm vi POS / team / người bán.
- Độ mới của số: bản lưu vẫn theo phiên bản dữ liệu và vẫn tối đa 15 phút như hiện nay. Lúc mở trang web vẫn không trả bản của lượt
  đồng bộ trước.
- Không bảng mới, không migration, không đổi `wrangler*`, không đổi workflow.
- Không thêm lượt gọi Pancake: `/api/reports/pancake-ref` không được làm nóng.

## 3. Hiện trạng
Đo 26/12, chỉ đọc: sổ lượt xem 3 ngày 24 đến 26/12 trên web thật, và đếm lượt gọi của 16 trang hay mở trên máy chủ số ảo.
- Thời gian tính báo cáo trong 3 ngày: `overview` chiếm hơn một nửa, trong đó 72% là khối thẻ Tổng quan Sale (đã sửa 26/12).
- Trang mở nhiều nhất là Tổng quan CSKH: trung vị 1,5 giây, nhưng cứ 10 lượt có 1 lượt chờ hơn 13 giây (khung 8h đến 11h: 26 giây).
  Điều hành: trung vị 4,5 giây, 1 trong 10 lượt hơn 11 giây.
- Vì sao có lượt chờ lâu: bản lưu báo cáo sống 15 phút và chỉ được tính lại sẵn cho URL có người xem trong 30 phút gần nhất
  (`WARM_RECENT_MS`). Ai quay lại sau khoảng 45 phút là gặp lượt tính từ đầu. Web ít người dùng cùng lúc nên quãng nghỉ dài hơn
  30 phút xảy ra thường xuyên.
- Lúc mở trang web không dùng bản của lượt đồng bộ trước: trang ghi sổ lượt xem ngay lúc mở, mà người vừa ghi gì đó thì trong 15 giây
  sau luôn được tính thẳng (`worker.ts`, cookie `thp_w`). Nên trang chỉ ra ngay khi đã có sẵn bản của đúng phiên bản dữ liệu hiện tại.
  Phiên bản dữ liệu đổi sau mỗi lượt đồng bộ có ghi thật (đồng bộ 5 phút một lượt).
- Tính lặp: cùng một kỳ của cùng một bộ phận bị tính nhiều lần vì các khối trên trang gọi `overview` bằng URL viết khác nhau.
  - Tổng quan CSKH: 2 lượt (một có so sánh và dự báo, một không so sánh cho tiến độ KPI). Kỳ này tính 2 lần.
  - Sale theo team, CSKH theo team: 3 lượt. Kỳ này tính 3 lần, kỳ trước 1 lần.
  - Lượt làm nóng sau mỗi lần dữ liệu đổi cũng tính từng URL riêng (26/12 17h: 19 báo cáo mất 34 giây, sát ngân sách 40 giây,
    nên có URL không kịp làm nóng).

## 4. Thiết kế
### A. Giữ sẵn 3 giờ: một luật, hai ngân sách
Nhớ URL vừa xem 3 giờ thay cho 30 phút (`WARM_RECENT_MS`). Luật chọn mục cần tính ở `lib/reports/report-warm.ts` (`warmDue`,
`warmRound`), áp cho mọi mục còn trong danh sách:
- chưa có bản của phiên bản dữ liệu hiện tại thì tính, mỗi phiên bản thử một lần (như hiện nay);
- bản đang giữ đã cũ 10 phút (`WARM_REFRESH_MS`) thì tính lại, kể cả khi dữ liệu không đổi. Trước đây lúc vắng đồng bộ, bản lưu hết
  hạn 15 phút là nguội.

Hai mức chỉ khác nhau ở phần chặn tải:
- **Vừa xem (30 phút, đúng mức cũ):** làm trước, mỗi lượt tối đa 24 URL trong 40 giây, kỳ nào cũng làm.
- **Xem đã lâu (30 phút đến 3 giờ):** chỉ được làm trong 15 giây đầu của mỗi lượt (`WARM_OLD_BUDGET_MS`), tức phần thêm không chiếm
  quá một phần tư thời gian của một luồng. Chưa kịp thì lượt phút sau làm tiếp, mục mới xem hơn được trước.
- Mục xem đã lâu chỉ giữ khi kỳ không quá 31 ngày (`warmOldOk`). Kỳ dài tính nặng, quá 62 ngày còn chạy thành việc nền riêng. Mục
  qua 30 phút mà kỳ dài thì bỏ hẳn khỏi danh sách cùng cookie phiên đang nhớ (`warmExpired`).
- Mục không lưu được (đang tính nền, lỗi, quá lớn) được ghi dấu lần thử: mỗi phiên bản dữ liệu thử một lần, sau đó 10 phút mới thử lại.
- Mỗi lúc chỉ một lượt làm nóng: lượt trước chưa xong (máy đang đứng) thì nhịp phút này bỏ qua, không chồng việc.

Kèm theo:
- `worker.ts`, `warmByRoute`: trước khi tính, kiểm phiên dùng để tính còn đúng vai trò và phạm vi của mục đang nhớ. Khác thì bỏ mục
  đó, không lưu.
- `lib/shared/warm-run.ts` (mới) và `lib/auth/auth.ts`: lượt làm nóng chạy bằng phiên của người vừa xem không được ghi thành "Lần
  cuối dùng" của phiên ở danh sách thiết bị. Lượt của chính người dùng vẫn ghi như cũ (tối đa 5 phút một lần).
- Ban đêm không ai xem thì sau 3 giờ danh sách tự trống, máy không tính gì thêm.

### B. Tính chung một kỳ
- `lib/reports/period-share.ts` (mới), hàm `sharedPeriod(db, key, compute)`:
  - Cùng khoá đang tính thì chờ chung một kết quả. Tách theo loại luồng (nặng, thường, nền) để lượt của người xem không phải chờ
    một việc nền.
  - Request nào được worker gắn phiên bản dữ liệu (`withPeriodVersion`) thì kết quả được giữ theo đúng phiên bản đó, tối đa 5 phút,
    tối đa 24 mục, hết hạn là dọn. Không có phiên bản (gọi thẳng hàm, cron, test) thì chỉ gộp lượt đang chạy, không giữ lại gì.
  - Người vừa ghi gì đó vẫn dùng chung: worker đọc lại phiên bản dữ liệu cho lượt đó, mà lượt đang tính và số đang giữ đều khoá theo
    đúng phiên bản, nên thứ dùng chung chỉ có thể được tính sau lượt ghi. (Lượt mở trang nào cũng mang dấu "vừa ghi"; loại các lượt
    đó ra thì phần tính chung mất tác dụng.)
  - Mỗi nơi gọi nhận một bản sao riêng, vì các bước sau còn ghi thêm vào kết quả (mẫu số tỷ lệ chốt, che số theo vai trò).
  - Khoá gồm mọi tham số của `periodReport` và `khoaPhamVi()` (phạm vi Mentor / Leader, bộ phận đang soi, nguồn team).
  - Lượt tính lỗi không được giữ.
- `lib/reports/overview-report.ts`: `periodReport` đi qua `sharedPeriod`. Thân hàm và câu SQL không đổi.
- `worker.ts`: `cachedReport` và lượt làm nóng bọc lượt tính trong `withPeriodVersion(version, ...)`. Phiên bản là đúng chuỗi đang làm
  khoá bản lưu báo cáo, nên số được giữ không cũ hơn bản lưu hiện nay.

### C. Chưa làm trong bản này
- Cho trang hiện ngay số gần nhất rồi tự cập nhật sau vài giây. Việc này đổi độ mới của con số đầu tiên trên màn hình, nên phải có
  hình mẫu và anh Vũ chọn trước.

## 5. Các bước
1. Viết `period-share.ts` và test riêng.
2. Nối vào `periodReport`, `cachedReport`, lượt làm nóng; test so số có và không có phần tính chung.
3. Luật làm nóng (`warmDue`, `warmRound`, `warmOldOk`, `warmExpired`), bước kiểm phiên ở `warmByRoute`, dấu lượt làm nóng; test
   từng phần.
4. Chạy đủ `typecheck`, `test`, `lint`, `build`; thử khói; mở trang thật trên máy chủ số ảo, so chữ trang trước và sau; cho lượt làm
   nóng chạy thật trên máy chủ số ảo.
5. Xin anh Vũ cho lên, PC đổi ngoài giờ gửi báo cáo, đo lại bằng sổ lượt xem.

## 6. Kiểm thử
- Số: với từng tình huống (mọi bộ phận, có và không so sánh, lọc người bán, lọc trạng thái, lọc nhóm đơn, kỳ có hôm nay), thân JSON
  của `overview` khi có phần tính chung phải bằng từng trường với khi không có.
- Tính lặp: 3 lượt của trang Theo team gọi cùng lúc chỉ chạy câu SQL của kỳ này một lần.
- Tách bạch: hai lượt cùng khoá, một lượt bị che số theo vai trò, lượt kia không bị ảnh hưởng. Khác phạm vi Mentor / Leader, khác
  bộ phận đang soi thì không dùng chung.
- Phiên bản dữ liệu đổi thì tính lại; lượt của phiên bản mới không chờ chung lượt đang tính dở của phiên bản cũ. Lượt lỗi không
  được giữ.
- Làm nóng, bằng đồng hồ giả:
  - mục vừa xem và mục xem đã lâu: dữ liệu đổi là tới lượt; có bản của phiên bản này rồi thì thôi; bản cũ 10 phút thì tới lượt;
  - quá 3 giờ thì bỏ; qua 30 phút mà kỳ quá 31 ngày thì bỏ;
  - ngân sách: mục xem đã lâu dừng sau 15 giây, mục vừa xem chạy tới 40 giây;
  - mục thử hỏng không bị thử lại mỗi phút; phiên đã đổi vai trò hoặc phạm vi thì không lưu.
- Phiên: lượt làm nóng không đổi "Lần cuối dùng"; lượt của người dùng ngay sau đó vẫn ghi.

## 7. Rủi ro
- Giữ số sai phạm vi: khoá có đủ tham số và `khoaPhamVi()`; có test tách bạch.
- Số cũ: số kỳ chỉ giữ theo phiên bản dữ liệu, tối đa 5 phút. Bản lưu báo cáo vẫn tối đa 15 phút như hiện nay.
- Tốn thêm việc nền: phần thêm là mục xem đã lâu, tính lại sau mỗi lượt đồng bộ có đổi dữ liệu, mỗi phút không quá 15 giây, kỳ dài
  không tính. Phần tính chung làm mỗi lượt nhẹ đi. Web chạy trên PC nên không tăng đọc ghi D1 trên Cloudflare, không tốn tiền.
  Sau khi lên, PC đo lại thời gian mở trang và mức bận của máy; nặng hơn thì quay lại.
- Tốn bộ nhớ: tối đa 24 kết quả kỳ (đo thử một kết quả lớn 1,2 MB: 24 bản khoảng 22 MB), tự dọn sau 5 phút.
- Danh sách thiết bị: không còn bị lượt làm nóng đẩy giờ "Lần cuối dùng" trễ đi.
- Quay lại: đổi về bản `9952d41e`.

## 8. Kết quả
- Code: nhánh `claude/giu-nong-tinh-chung-ky-2612`, bản cuối `6aee8ba8` (chồng lên `9952d41e`). Bản này gồm cả phần sửa ghi chú
  ở plan `2026-12-26-ghi-chu-thoi-hoi-lai`, hai phần đi chung một gói.
- Bộ kiểm trên bản cuối: 1.886 bài, 1.885 đạt. `typecheck` và `lint` sạch, build đạt.
  - Bài còn lại là bài đo thời gian có sẵn của hàng chờ ghi chú ("hết hạn trong lúc Pancake treo hoặc trả 429", hạn 60 ms), lúc
    đạt lúc trượt. Lý do: hẹn giờ ngủ tới đúng hạn đôi khi thức sớm 1 ms nên `pancakeGet` gọi thêm một lượt. Đo riêng bằng Node
    thuần, không dùng code của web: hẹn giờ kiểu đó thức sớm 2 tới 8 lần trong 120 lần khi có việc chạy ngay trước đó.
  - Đoạn code gọi lại và bài kiểm này không đổi giữa `9952d41e` và `6aee8ba8`. Chạy riêng bài này 30 lượt: bản mới trượt 2/18,
    bản đang chạy 0/12. Ở lượt chạy đủ bộ của bản `4483c262` (chỉ phần tốc độ) bài này đạt, cả bộ 1.884/1.884.
  - Việc để sau, cần plan riêng: trong `pancakeGet`, lượt nghỉ bị hạn cắt ngắn thì báo hết quỹ luôn, không gọi thêm.
- Thử khói gói `dist-6aee8ba8.tgz` (932 tệp): đạt.
- Mở 10 trang trên máy chủ số ảo ở bản đang chạy và bản mới, mỗi trang 2 lượt: chữ trên trang trùng nhau từng ký tự ở cả 20
  lượt, không lỗi trang.
- Cho lượt làm nóng chạy thật trên máy chủ số ảo (cron từng phút, đồng hồ giả nhảy 35 phút):
  - dữ liệu đổi phiên bản xong, một lượt làm nóng tính lại 9 báo cáo trong 0,1 tới 0,2 giây (dữ liệu ảo nhỏ), mở lại hai trang
    thì mọi báo cáo lấy từ bản giữ sẵn;
  - trang 35 phút không mở lại, dữ liệu lại đổi phiên bản: vẫn lấy đủ 6/6 báo cáo từ bản giữ sẵn.
- Lên web thật 00:20 ngày 27/12/2026 (anh Vũ bấm thẻ 00:08), bản 6aee8ba8, cùng bản sửa ghi chú. Web ngắt khoảng 6 giây.
  Sau khi đổi: trang đăng nhập 200 ở máy và ở tên miền, bốn đường API không có phiên đều 401, máy chủ chat 200,
  ba lượt đồng bộ kế tiếp chạy đủ, không dòng lỗi mới. Quay lại được về 9952d41e.
- Số đo trên máy thật (thời gian mở trang, mức bận của máy) ghi tiếp vào đây: 9h05 và 16h30 ngày 27/12, 16h30 ngày 28/12.
- Số đo 9h05 ngày 27/12 (Chủ nhật, ít người xem; PC chỉ đọc log), tính từ 0h20:
  - 11 dòng làm nóng, mỗi lượt nhiều nhất 4 báo cáo, lâu nhất 1,6 giây.
  - 105 lượt đồng bộ, lượt dài nhất 47 ms (bản trước: 60 lượt, dài nhất 49 ms).
  - 0 dòng chậm của overview, 0 lỗi 5xx. Chưa chạm điều kiện tự quay lại nào.
  - Lượt dò ghi chú theo nhân viên của một POS lớn chạm đúng trần 100 lượt gọi trong 60 phút, không vượt. Số lần chạm trần đếm ở
    mốc 16h30.
  - Thời gian mở trang: xem mục 8 của plan `2026-12-26-the-nhom-don-mot-luot` (chưa có lượt mở trang nào trên bản này).
- Số đo 16h30 ngày 27/12 (Chủ nhật, 4 người dùng, 212 dòng sổ lượt xem; PC chỉ đọc):
  - Mở trang, ở giữa và p90: Tổng quan CSKH 0,9 và 1,6 giây (8 lượt); Cuộc gọi 0,7 và 1,7 giây (4 lượt); trang Mentor 1,2 và
    2,2 giây (3 lượt).
  - `/api/reports/overview`: 38 lượt, ở giữa 0,37 giây, p90 4,2 giây, một dòng chậm 5,1 giây lúc 12h48.
  - Lượt làm nóng theo giờ, ở giữa và lâu nhất: 8h tới 11h khoảng 1,4 tới 1,6 giây, lâu nhất 2,1 giây (mỗi lượt nhiều nhất 4 tới 6
    báo cáo); 12h tới 15h khoảng 9 tới 11 giây, lâu nhất 11,6 giây (nhiều nhất 16 báo cáo); 16h 2,5 giây. Cùng giờ ngày 26/12 (bản
    trước): ở giữa 6,5 tới 16,9 giây, lâu nhất 19 tới 27 giây. Hai ngày khác lượng người dùng nên chưa so được; số của ngày làm việc
    đo 16h30 ngày 28/12.
  - 194 lượt đồng bộ, lượt dài nhất 47 ms; 0 lỗi 5xx; không chạm điều kiện tự quay lại nào.
- Mốc đo 10h50 ngày 28/12 (ngày làm việc, bản 6aee8ba8, PC chỉ đọc):
  - Lượt làm nóng theo giờ (số dòng, ở giữa, lâu nhất): 8h 15 dòng, 13,1 giây, 15,4 giây; 9h 27 dòng, 11,5 giây, 23,0 giây;
    10h 23 dòng, 15,5 giây, 31,1 giây. Đều xa ngưỡng tự quay lại 90 giây.
  - Đồng bộ đơn 8h tới 10h45: 33 lượt, bằng ngày 26/12; khoảng cách giữa hai lượt ở giữa 300 giây, dài nhất 325 giây. Lượt nào
    cũng chạy tới cuối. Trang đăng nhập trả 200.
  - Không chạm điều kiện tự quay lại nào. Số cả ngày đo lúc 16h30 (từ khoảng 11h web chạy bản ea717b5f = bản này cộng phần voucher).
- Mốc đo 16h30 ngày 28/12 (ngày làm việc, 6 người dùng, PC chỉ đọc; trong ngày web đổi bản hai lần để thêm phần voucher và khối
  Marketing, phần giữ nóng không đổi):
  - Lượt làm nóng theo giờ: ở giữa 5 tới 8 giây vào 11h tới 14h, 11 tới 15 giây vào 8h tới 10h và 15h tới 16h; lâu nhất cả ngày
    31,1 giây. Không dòng nào quá 60 giây.
  - `/api/reports/overview`: 102 lượt, ở giữa 0,74 giây, p90 5,1 giây.
  - Mở trang (ở giữa): Tổng quan CSKH 1,4 giây (24 tới 26/12: 1,1 tới 3,8 giây), Tổng quan Sale 3,1 giây (26/12: 18 giây),
    Mentor 3,0 giây, Cuộc gọi 0,8 giây.
  - Đồng bộ đơn 9h tới 16h: 84 lượt, bằng ngày 26/12, cách nhau ở giữa 300 giây, dài nhất 325 giây. 0 lỗi 5xx.
  - Không chạm điều kiện tự quay lại nào. RAM máy lúc đo còn trống dưới 1 GB vì các ứng dụng khác trên máy, không phải do web.
  - Còn lại: lượt làm nóng vẫn dài 11 tới 15 giây ở giờ đông và p90 của overview 5,1 giây; đây là phần plan
    `docs/plans/2026-12-27-nguoi-xem-truoc/plan.md` xử lý, bản đó chưa lên.
