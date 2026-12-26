# Giữ sẵn báo cáo vừa xem lâu hơn, tính chung một kỳ (26/12/2026)

## 1. Mục tiêu
Anh Vũ 26/12: muốn bấm vào là ra số, và hỏi tốc độ web giờ cao điểm ra sao. Sau bản sửa khối thẻ Tổng quan Sale (`9952d41e`), chỗ chờ
lâu còn lại là lượt mở sau một quãng không ai xem trang đó.
Mục tiêu: trong giờ làm, trang đã có người xem trong 3 giờ gần nhất thì mở lại là có số ngay; máy tính ít hơn cho cùng một kết quả.

## 2. Không được đổi
- Mọi con số, cách tính, tên gọi, quyền xem, phạm vi POS / team / người bán.
- Độ mới của số: bản lưu vẫn theo phiên bản dữ liệu và vẫn tối đa 15 phút như hiện nay.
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
- Tính lặp: cùng một kỳ của cùng một bộ phận bị tính nhiều lần vì các khối trên trang gọi `overview` bằng URL viết khác nhau.
  - Tổng quan CSKH: 2 lượt (một có so sánh và dự báo, một không so sánh cho tiến độ KPI). Kỳ này tính 2 lần.
  - Sale theo team, CSKH theo team: 3 lượt. Kỳ này tính 3 lần, kỳ trước 1 lần.
  - Lượt làm nóng sau mỗi lần dữ liệu đổi cũng tính từng URL riêng (26/12 17h: 19 báo cáo mất 34 giây, sát ngân sách 40 giây,
    nên có URL không kịp làm nóng).

## 4. Thiết kế
### A. Giữ nóng 3 giờ
- `lib/reports/report-warm.ts`: `WARM_RECENT_MS` từ 30 phút lên 180 phút. Số URL mỗi lượt (24) và ngân sách 40 giây giữ nguyên.
- `worker.ts`, `warmByRoute`: trước khi lưu kết quả, kiểm phiên dùng để tính còn đúng vai trò và phạm vi của mục đang nhớ. Khác thì
  bỏ mục đó, không lưu.
- Ban đêm không ai xem thì sau 3 giờ danh sách tự trống, máy không tính gì thêm.

### B. Tính chung một kỳ
- `lib/reports/period-share.ts` (mới), hàm `sharedPeriod(key, compute)`:
  - Cùng khoá đang tính thì chờ chung một kết quả. Tách theo loại luồng (nặng, thường, nền) để lượt của người xem không phải chờ
    một việc nền.
  - Request nào được worker gắn phiên bản dữ liệu (`withPeriodVersion`) thì kết quả được giữ theo đúng phiên bản đó, tối đa 5 phút,
    tối đa 24 mục. Không có phiên bản (gọi thẳng hàm, test) thì chỉ gộp lượt đang chạy, không giữ lại gì.
  - Mỗi nơi gọi nhận một bản sao riêng, vì các bước sau còn ghi thêm vào kết quả (mẫu số tỷ lệ chốt, che số theo vai trò).
  - Khoá gồm mọi tham số của `periodReport` và `khoaPhamVi()` (phạm vi Mentor / Leader, bộ phận đang soi, nguồn team).
  - Lượt tính lỗi không được giữ.
- `lib/reports/overview-report.ts`: `periodReport` đi qua `sharedPeriod`. Thân hàm và câu SQL không đổi.
- `worker.ts`: `cachedReport` và `warmRecentReports` bọc lượt tính trong `withPeriodVersion(version, ...)`. Phiên bản là đúng chuỗi
  đang làm khoá bản lưu báo cáo, nên số được giữ không cũ hơn bản lưu hiện nay.

## 5. Các bước
1. Viết `period-share.ts` và test riêng.
2. Nối vào `periodReport`, `cachedReport`, `warmRecentReports`; test so số có và không có phần tính chung.
3. Đổi `WARM_RECENT_MS`, thêm bước kiểm vai trò ở `warmByRoute`; sửa test làm nóng.
4. Chạy đủ `typecheck`, `test`, `lint`, `build`; thử khói; mở trang thật trên máy chủ số ảo, so chữ trang trước và sau.
5. Xin anh Vũ cho lên, PC đổi ngoài giờ gửi báo cáo, đo lại bằng sổ lượt xem.

## 6. Kiểm thử
- Số: với từng tình huống (mọi bộ phận, có và không so sánh, lọc người bán, lọc trạng thái, lọc nhóm đơn, kỳ có hôm nay), thân JSON
  của `overview` khi có phần tính chung phải bằng từng trường với khi không có.
- Tính lặp: 3 lượt của trang Theo team gọi cùng lúc chỉ chạy câu SQL của kỳ này một lần.
- Tách bạch: hai lượt cùng khoá, một lượt bị che số theo vai trò, lượt kia không bị ảnh hưởng. Khác phạm vi Mentor / Leader, khác
  bộ phận đang soi thì không dùng chung.
- Phiên bản dữ liệu đổi thì tính lại. Lượt lỗi không được giữ.
- Làm nóng: mục xem cách 2 giờ vẫn được chọn, cách hơn 3 giờ thì bỏ; phiên đã đổi vai trò thì không lưu.

## 7. Rủi ro
- Giữ số sai phạm vi: khoá có đủ tham số và `khoaPhamVi()`; có test tách bạch.
- Số cũ: chỉ giữ theo phiên bản dữ liệu, tối đa 5 phút (ngắn hơn bản lưu báo cáo 15 phút đang có).
- Tốn thêm việc nền lúc vắng: mỗi lượt vẫn tối đa 24 URL trong 40 giây, chỉ chạy khi dữ liệu đổi; phần tính chung làm mỗi lượt nhẹ
  đi. Không tăng đọc ghi D1 trên Cloudflare (web chạy trên PC).
- Tốn bộ nhớ: tối đa 24 kết quả kỳ, ước vài chục MB lúc cao nhất, tự bỏ sau 5 phút.
- Quay lại: đổi về bản `9952d41e`.
