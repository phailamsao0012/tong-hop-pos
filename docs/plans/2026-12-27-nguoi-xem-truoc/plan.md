# Người đang xem được chạy trước, tab đang mở tự nhận bản mới (27/12/2026)

## 1. Mục tiêu
Anh Vũ 26/12 17h28: "ô phần tổng quan của web tổng đâu". Bản `9952d41e` đã gộp 7 lượt gọi của khối thẻ nhóm đơn thành 1.
Số đo sáng 27/12 cho thấy còn hai chỗ làm người xem phải chờ:

- Tab mở từ trước lúc lên bản vẫn chạy mã trang cũ cho tới khi người dùng tự tải lại. Lượt mở 31 giây tối 26/12 là một tab như vậy.
- Trên 2 luồng đọc nặng của PC, câu của người đang chờ số xếp hàng chung với lượt làm nóng và với các lượt người xem đã bỏ
  (đổi bộ lọc khi lượt trước chưa xong).

Mục tiêu: lên bản xong thì tab đang mở tự chuyển sang mã mới ở lúc an toàn; người đang chờ số được chạy trước việc không ai chờ.

## 2. Không được đổi
- Con số, cách tính, quyền xem, phạm vi, tên nghiệp vụ, nội dung JSON của mọi API.
- Không bảng mới, không migration, không đổi `wrangler*`, không đổi workflow, không gọi thêm Pancake.
- Câu ghi (luồng ghi) giữ nguyên thứ tự. Câu đọc chỉ đổi thứ tự chờ, không đổi nội dung, không bỏ câu nào.
- Không thêm chữ hay nút trên màn hình. Khoá màn hình, đăng nhập, trình chiếu: như cũ.
- Web chạy trên PC nên không tăng đọc ghi D1 trên Cloudflare, không tốn tiền.

## 3. Hiện trạng
Đo trên web thật ngày 27/12, chỉ đọc sổ lượt xem và log, cho cụm chậm 21h43 ngày 26/12 (bản `9952d41e`):

- Một người đổi chọn POS 5 lần trong 5 giây: 34 lượt `/api/reports/overview` trong 27 giây. Các lượt đầu xong sau 0,9 tới 3,4 giây,
  21 lượt sau cùng xong sau 21,6 tới 25,6 giây, trang báo mở xong sau 31,3 giây.
- 300 dòng câu chậm, tất cả trên 2 luồng nặng r1 và r2. Chờ luồng: ở giữa khoảng 6 giây, lâu nhất 18,3 giây. Chạy: ở giữa 12 tới
  32 ms, lâu nhất 2,4 giây. Vậy chậm vì xếp hàng, không vì câu SQL.
- Cùng lúc trên 2 luồng đó: một lượt làm nóng 20 báo cáo mất 36,6 giây, và 18 câu của cron báo cáo.
- Mỗi lần đổi POS có 7 tới 8 lượt overview cùng kỳ, bắt đầu trong cùng một giây: đúng mẫu của mã trang trước `9952d41e` (mỗi thẻ một
  lượt). Mã mới chỉ có 2. Tab đó không có lượt mở trang nào từ 16h20, tức đã mở từ trước lúc lên bản 19h49 và không tải lại.

Code liên quan:

- `app/use-api.ts`: đổi URL thì huỷ lượt cũ của chính ô đó (AbortController).
- `app/inflight-share.ts`, `app/api-fetch.ts` (chỗ gọi `shareInflight`): GET báo cáo đi qua một request chung theo URL. Request chung không
  gắn signal của ai nên không bao giờ bị huỷ, kể cả khi không còn ô nào chờ.
- `pc/http.ts` `toRequest`: signal của Request chỉ huỷ khi thân request chưa nhận xong. Với GET thì không bao giờ huỷ.
- `worker.ts` `cachedReport`: không biết người xem đã rời.
- `pc/d1.ts` `workerLane`: hàng chờ mỗi luồng là vào trước ra trước. `worker.ts` `warmOnce` cho mọi mục làm nóng chạy trên luồng nặng,
  cùng hàng với người đang xem.
- Không có chỗ nào để tab biết máy chủ đã đổi bản build.

## 4. Thiết kế

### A. Lượt làm nóng nhường người đang xem
- `lib/shared/query-priority.ts` (mới): dấu "nhường" theo AsyncLocalStorage, dùng chung qua `globalThis` như `heavy-query.ts` (web và
  D1 của PC là hai bản build). `nhuong(fn)`: mọi câu bên trong là câu nhường. `nhuongKhi(test, fn)`: nhường khi `test()` trả true (cho
  phần C). `dauNhuong()`: hàm test của ngữ cảnh hiện tại, không có thì `undefined`.
- `pc/d1.ts`:
  - mỗi câu vào hàng chờ mang theo hàm test đó;
  - lúc luồng rảnh, lấy câu đầu tiên trong hàng không phải câu nhường; nếu chỉ còn câu nhường thì lấy câu đầu hàng;
  - câu nhường đã chờ quá `LOW_MAX_WAIT_MS` (5 giây) thì tính như câu thường, để lượt làm nóng không bị bỏ đói và không chạm hạn
    60 giây của câu nặng;
  - chọn luồng cho câu thường: đếm câu thường đang chờ cộng câu đang chạy, không đếm câu nhường.
- `worker.ts` `warmOnce`: phần tính của từng mục chạy trong `nhuong`.
- Không đổi: cron báo cáo, đồng bộ, luồng nền r3, luồng ghi.

### B. Lượt người xem đã bỏ nhường lượt mới
- `app/inflight-share.ts`: đếm ô đang chờ theo từng URL. Ô cuối cùng huỷ thì huỷ luôn request chung (AbortController riêng của request
  đó) và gỡ khỏi bảng ngay, để ô tới sau mở request mới. Người gọi không đưa signal thì request đó không bao giờ bị huỷ.
- `app/api-fetch.ts`: đưa signal của request chung vào `send`.
- `pc/http.ts` `toRequest`: nhận thêm `res`; kết nối đóng khi chưa trả xong thì huỷ signal của Request.
- `worker.ts` `cachedReport`: mỗi lượt tính có bộ đếm người chờ (người mở và những người tới sau cùng khoá). Signal của ai huỷ thì trừ
  người đó. Lượt tính chạy trong `nhuongKhi(không còn ai chờ)`: các câu còn trong hàng thành câu nhường ngay lúc người cuối cùng rời.
  Lượt tính vẫn chạy tới cùng và vẫn lưu kết quả: không huỷ giữa chừng, không sinh lỗi mới, phần đã tính không bỏ phí.
- `/__pc/health` (chỉ gọi được từ chính PC) thêm `gone`: số lượt bị người xem bỏ từ lúc khởi động. Dùng để biết tín hiệu ngắt có đi qua
  đường hầm Cloudflare tới PC hay không. Không đi qua thì phần B không có tác dụng và cũng không gây hại.

### C. Tab đang mở tự nhận bản mới
- `pc/server.ts`: lúc khởi động đọc mã bản build (tên thư mục chứa `_buildManifest.js` trong `dist/client/_next/static`). Mọi trả lời
  của `/api/reports/*` kèm header `x-thp-ban`. Chỉ máy chủ web gắn; không có header thì trình duyệt không làm gì.
- `app/ban-moi.ts` (mới, không import React hay DOM ở phần logic): nhớ mã đầu tiên thấy sau khi trang tải; thấy mã khác thì đánh dấu
  "có bản mới". Mỗi mã bản chỉ tự tải lại một lần (ghi vào `sessionStorage`), để không lặp vô hạn.
- `app/api-fetch.ts`: sau mỗi trả lời GET báo cáo, đưa giá trị header cho `ban-moi`.
- `app/dashboard.tsx`:
  - lúc đổi trang (chỗ đang `pushState`), nếu có bản mới thì đi tới đường dẫn đích bằng một lượt tải trang đầy đủ. Kỳ, POS, bộ lọc nằm
    trong `localStorage` và đường dẫn nên giữ nguyên;
  - màn hình treo cả ngày: có bản mới, tài khoản không dùng tự khoá màn hình, 10 phút không ai chạm vào tab, không ô nhập nào đang được
    chọn, không khung nổi nào đang mở thì tải lại tại chỗ;
  - đang trình chiếu thì không tự tải lại ở cả hai trường hợp (chế độ trình chiếu không sống qua lượt tải lại);
  - tài khoản có tự khoá màn hình thì chỉ tải lại lúc đổi trang (tải lại tại chỗ sẽ làm mới mốc "vừa dùng" của khoá).

## 5. Các bước
Đầu não tự code (anh Vũ 12/11 và 22/12). Một nhánh `claude/nguoi-xem-truoc-2712` từ bản đang chạy `6aee8ba8`, ba commit theo thứ tự A, B, C.

| Bước | File | Tiêu chí xong | Cách kiểm |
|---|---|---|---|
| A | `lib/shared/query-priority.ts`, `pc/d1.ts`, `worker.ts` | Câu của người xem vào sau vẫn chạy trước câu làm nóng đang chờ; câu làm nóng chờ quá 5 giây thì tới lượt | bài kiểm mới trong `tests/pc-d1.test.ts`, `tests/query-priority.test.ts` |
| B | `app/inflight-share.ts`, `app/api-fetch.ts`, `pc/http.ts`, `pc/server.ts`, `worker.ts` | Ô cuối cùng huỷ thì request chung bị huỷ; máy chủ thấy ngắt thì câu còn chờ của lượt đó thành câu nhường; kết quả vẫn được lưu | `tests/inflight-share.test.ts`, bài kiểm `toRequest`, đo trên máy chủ số ảo |
| C | `pc/server.ts`, `app/ban-moi.ts`, `app/api-fetch.ts`, `app/dashboard.tsx` | Máy chủ đổi bản thì tab đổi trang bằng lượt tải đầy đủ, giữ nguyên trang, kỳ, POS; tab để yên 10 phút tự tải lại | `tests/ban-moi.test.ts`, mở trang thật trên hai bản build số ảo |

## 6. Kiểm thử
- Bốn lệnh: `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build`. Không thêm lỗi lint.
- Bài kiểm mới (số ảo, `node:test`):
  - hàng chờ: thứ tự lấy câu khi có câu nhường; câu nhường quá hạn chờ; chọn luồng; câu nhường đổi thành câu thường khi có người chờ;
    thứ tự vào trước ra trước của câu thường không đổi;
  - request chung: hai ô cùng URL, một ô huỷ thì request còn; cả hai huỷ thì request bị huỷ; ô tới sau lượt huỷ mở request mới; ô không
    đưa signal giữ request sống;
  - `toRequest`: kết nối đóng trước khi trả xong thì signal huỷ; trả xong rồi mới đóng thì không;
  - `ban-moi`: mã đầu là mã của mình; mã khác là có bản mới; không header thì bỏ qua; mỗi mã chỉ tải lại một lần.
- Máy chủ số ảo (cổng riêng, `THP_CRON=0`): bắn một loạt lượt nặng rồi ngắt, sau đó gọi một lượt mới; so thời gian lượt mới ở bản đang
  chạy và bản mới. Ghi số vào mục 8.
- Mở 10 trang trên máy chủ số ảo ở bản đang chạy và bản mới: chữ trên trang phải trùng nhau.
- Phần C: chạy hai bản build số ảo lần lượt trên cùng cổng, một tab mở sẵn: đổi trang thì tab tải lại đúng trang đích, giữ kỳ và POS.

## 7. Rủi ro
- Thứ tự câu đọc thay đổi: mỗi câu đọc độc lập (SQLite WAL), không câu nào dựa vào thứ tự của câu khác. Câu ghi không đổi.
- Lượt làm nóng chậm hơn lúc đông người xem: đúng ý. Mỗi câu nhường chờ thêm tối đa 5 giây, lượt làm nóng vẫn bị ngân sách thời gian
  hiện có chặn.
- Phần tính dùng chung bên trong báo cáo (tính chung một kỳ, gộp lượt trùng) chạy theo dấu của người gọi đầu tiên. Người đó rời mà người
  khác còn chờ thì phần đó chạy chậm hơn (mỗi câu tối đa 5 giây), không sai số.
- Tự tải lại trang: chỉ lúc người dùng đang đổi trang hoặc đã để yên 10 phút, không lúc đang gõ hay đang mở khung nổi; mỗi mã bản một lần.
- Lùi lại: chạy tệp quay lại của bản `6aee8ba8`. Không có dữ liệu nào phải hoàn. Tab đã nhận bản mới sẽ tự nhận lại bản cũ theo đúng
  cơ chế phần C.

## 8. Kết quả
Ghi sau khi làm.
