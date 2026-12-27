# Tổng quan Sale: thẻ nhóm đơn trong một lượt gọi (26/12/2026)

## 1. Mục tiêu
Anh Vũ 26/12 17h28: "ô phần tổng quan của web tổng đâu". Lúc đó trang Tổng quan Sale đang mở, các ô số hiện trễ khoảng 8 đến 10 giây.
Mục tiêu: mở trang là có số, không phải chờ.

## 2. Không được đổi
- Số trên từng thẻ, bảng theo nhân viên, dòng "Khác gồm", khung chi tiết thẻ: giữ nguyên cách tính.
- Quyền xem, phạm vi POS / team / người bán, bộ lọc trạng thái, bộ lọc Bao gồm / Loại trừ: như lượt gọi overview hiện nay.
- Không bảng mới, không migration, không đổi `wrangler*`, không đổi workflow. Lượt gọi `?productSegment=<thẻ>` cũ vẫn chạy như cũ
  (app và khung chi tiết còn dùng).

## 3. Hiện trạng (đo trên web thật, chỉ đọc log, 26/12 17h28)
- Khối thẻ nhóm đơn (`app/sale-segment-block.tsx`) gọi riêng một lượt `/api/reports/overview?...&productSegment=<thẻ>` cho mỗi thẻ.
  Chọn mọi POS là 7 thẻ, tức 7 lượt cùng một giây.
- Mỗi lượt là bản overview đủ bộ (`lib/reports/overview-report.ts`): kỳ này và kỳ so sánh của thẻ, thêm kỳ này và kỳ so sánh của
  "mọi sản phẩm" để làm mẫu số tỷ lệ chốt (giống hệt nhau ở cả 7 lượt), thêm tóm tắt 7 thẻ, theo POS, theo ngày, nhân viên × POS, số khách.
  Khối thẻ chỉ dùng: doanh thu chốt, đơn chốt, giá trị một đơn, theo nhân viên, món bán ra của thẻ Khác, tổng của kỳ so sánh.
- Lượt có `productSegment` chạy trên 2 luồng đọc nặng của PC (đúng thiết kế 09/12, để không chiếm luồng của ô nhẹ). 7 lượt xếp hàng
  trên 2 luồng: mỗi lượt xong sau 7,5 đến 8,2 giây, cả trang báo mở xong sau 10,3 giây. Không lỗi, máy không thiếu RAM lúc đó.
- Có bộ nhớ báo cáo 15 phút và làm nóng lại các trang vừa có người xem trong 30 phút. Ai mở sau hơn 30 phút không ai xem thì gặp đúng
  đường chậm này. Lượt làm nóng cũng phải tính lại cả 7 lượt mỗi lần dữ liệu đổi.

## 4. Thiết kế
- `lib/reports/overview-report.ts`
  - `periodReport` nhận thêm `only` (phần cần tính). Không truyền thì y như cũ. Có truyền thì tổng luôn tính; theo nhân viên, theo sản phẩm
    chỉ tính khi xin; các câu còn lại thay bằng câu rỗng. Câu được tính là đúng câu của bản đủ.
  - `segmentCardsReport(options)`: với mỗi thẻ của POS đang chọn, tính kỳ này (tổng + theo nhân viên; thẻ Khác thêm theo sản phẩm) và
    kỳ so sánh (chỉ tổng). Tên nhân viên, ẩn người đã nghỉ, tên sản phẩm làm như bản đủ (tách hàm dùng chung).
- `lib/reports/segment-cards.ts`: dạng dữ liệu gọn của một thẻ (`slimSegmentCard`).
- `lib/reports/overview-api.ts`: `lensSegmentCards` cho lúc có bộ lọc team MKT hoặc Bao gồm / Loại trừ. Đường này vẫn tính từng thẻ bằng
  `lensOrders` như trước rồi rút gọn (bảng tính sẵn không có các trường đó).
- `app/api/reports/overview/route.ts`: thêm nhánh `?segmentCards=1`, đặt sau mọi bước kiểm quyền và phạm vi sẵn có. Vẫn đi luồng nặng
  (`lib/shared/heavy-route.ts`) vì kỳ so sánh cắt giờ và thẻ Khác còn đọc đơn gốc.
- Giao diện
  - `app/sale-segment-block.tsx`: một lượt gọi `?compare=previous&segmentCards=1` thay cho 7 lượt.
  - `app/segment-detail.tsx`: khung chi tiết tự tải bản đủ của thẻ lúc mở. Trong lúc chờ, các ô số và bảng nhân viên hiện bằng số gọn;
    biểu đồ theo ngày và bảng món hiện "Đang tải…" khoảng một giây.
    Tiêu điểm lúc mở đặt ở đầu khung. Để mặc định thì nó rơi vào ô bấm được đầu tiên: trước đây là biểu đồ (biểu đồ tự hiện ô chú
    thích của ngày đầu), nay biểu đồ chưa kịp có nên rơi vào tên nhân viên đầu bảng và dòng đó bị tô sáng như đang chọn.
  - Giao diện mới gặp máy chủ bản cũ (lúc đổi bản hoặc quay lại) thì coi như chưa có số, không vỡ trang.
- Chi phí D1: giảm đọc. Không ghi thêm dòng nào.

## 5. Các bước
Một bước, nhánh `claude/the-nhom-don-mot-luot-2612` (từ bản đang chạy `61a4d1e9`).
- Tiêu chí xong: một lượt `segmentCards` ra đúng số của từng lượt cũ; trang Tổng quan Sale chỉ còn một lượt gọi cho khối thẻ.
- Cách kiểm: mục 6.

## 6. Kiểm thử
- `tests/the-nhom-don-mot-luot.test.ts`: đối chiếu từng thẻ với bản đủ ở 9 tình huống (hôm nay có kỳ so sánh cắt giờ, 7 ngày, kỳ đã qua,
  một POS, POS chỉ có một thẻ, một người bán, lọc trạng thái, mọi bộ phận, bộ lọc Loại trừ), chạy hai lần: đọc đơn gốc và đọc bảng tính sẵn.
  Đếm câu SQL của trang mọi POS, hôm nay: 7 lượt cũ 371 câu (168 câu đọc đơn gốc); 1 lượt mới 39 câu (8 câu đọc đơn gốc).
- Quyền: chưa đăng nhập 401, kỳ sai và POS lạ 400.
- Đo trên bộ số ảo 30 ngày: tổng thời gian tính của khối thẻ giảm khoảng 11 đến 14 lần.
- Mở trang thật trên máy chủ PC chạy bộ số ảo, bản đang chạy `61a4d1e9` và bản mới cạnh nhau, 4 kỳ (Tháng này, Hôm qua, 7 ngày qua,
  Hôm nay): chữ và số của khối thẻ trùng từng ký tự; lượt gọi cho khối thẻ từ 7 còn 1; khung chi tiết của hai thẻ mở liên tiếp trùng
  hết, trừ ô chú thích biểu đồ tự hiện lúc mở (đã bỏ có chủ ý, xem mục 4). Không lỗi console, không tràn ngang.
- Sau khi lên: PC đọc sổ lượt xem, so thời gian mở trang Tổng quan Sale trước và sau trên máy thật.

## 7. Rủi ro
- Khung chi tiết thẻ giờ tải bản đủ lúc mở, nên biểu đồ và bảng món hiện sau khoảng một giây thay vì hiện ngay.
- Lùi lại: chạy tệp quay lại của bản trước (`61a4d1e9`). Không có dữ liệu nào phải hoàn.

## 8. Kết quả
- Bản `9952d41e` (nhánh `claude/the-nhom-don-mot-luot-2612`): đủ 1.874 bài kiểm đạt, thử khói gói đạt.
- Anh Vũ bấm thẻ "PC lên 9952d41e tối nay" lúc 19h45 ngày 26/12. Đã lên web thật lúc 19h49 ngày 26/12, web ngắt 19 giây.
  Sau khi đổi: trang đăng nhập 200, các đường API khi chưa đăng nhập trả 401, ba lượt đồng bộ kế tiếp sạch, không lỗi mới,
  không báo cáo nào gửi lặp. Lùi lại khi cần: tệp quay lại của bản `61a4d1e9`.
- Số đo trên máy thật: 60 phút đầu sau khi đổi chưa ai mở trang Tổng quan Sale nên chưa có số. Đo lại sáng 27/12 từ sổ lượt xem,
  ghi tiếp vào đây.
- Số đo 9h05 ngày 27/12 (Chủ nhật), PC đọc sổ lượt xem và log web, chỉ đọc. Mẫu còn quá ít, chưa kết luận được:
  - Trước khi sửa (24/12 tới 19h49 ngày 26/12): 5 lượt mở trang, thời gian mở ở giữa 12,5 giây, chậm nhất 41,6 giây. Lượt gọi
    overview của bộ phận Sale: 131 dòng, khoảng 18,7 dòng mỗi lượt mở, ở giữa 8,1 giây, chậm nhất 38,6 giây.
  - Sau khi sửa, trên `9952d41e` (19h49 tới 0h20): 1 lượt mở lúc 21h44, 31,3 giây. Đây không phải lượt mở bình thường: một người
    đổi chọn POS liên tục, 34 lượt gọi trong 27 giây. 5 lượt gọi đầu xong sau 1 tới 3,4 giây; các lượt sau dồn hàng chờ nên lên
    6 tới 25,6 giây. Log web: 29 dòng chậm của overview, 0 lỗi 5xx.
  - Trên `6aee8ba8` (từ 0h20 ngày 27/12, thêm phần giữ sẵn số): sáng Chủ nhật chưa ai mở trang. 1 lượt gọi overview của Sale lúc
    8h10 xong sau 1,2 giây. 0 dòng chậm, 0 lỗi 5xx.
  - Sửa lại sau khi PC đọc kỹ log (9h30 ngày 27/12): lượt 31,3 giây đó KHÔNG đo bản sửa. Tab đó mở từ chiều, trước lúc lên bản
    19h49, không tải lại, nên vẫn chạy mã trang cũ: mỗi lần đổi POS có 7 tới 8 lượt gọi cùng kỳ (mã mới chỉ 2). Phần chậm là chờ
    luồng (ở giữa khoảng 6 giây, lâu nhất 18,3 giây), không phải câu SQL (ở giữa 12 tới 32 ms); cùng lúc có một lượt làm nóng
    20 báo cáo mất 36,6 giây và các câu của cron trên cùng 2 luồng đọc nặng.
  - Việc tiếp theo có plan riêng: `docs/plans/2026-12-27-nguoi-xem-truoc/plan.md` (tab tự nhận bản mới, người đang xem chạy trước).
  - Đo lại bằng số của ngày làm việc: 16h30 ngày 28/12.
