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
- Thấy thêm lúc làm (27/12): `pc/d1.ts` cho câu vào hàng sau một nhịp chờ, nên các câu bắn cùng một nhịp (một báo cáo bắn 9 câu) không
  thấy nhau lúc chọn luồng và dồn hết vào một luồng, các luồng cùng loại khác đứng không.

## 4. Thiết kế
Bản dưới đây là bản đã làm. Chỗ khác với bản plan đầu có ghi rõ.

### A. Việc không ai chờ nhường người đang xem
- `lib/shared/query-priority.ts` (mới): dấu "nhường" theo AsyncLocalStorage, dùng chung qua `globalThis` (web và D1 của PC là hai bản
  build). Dấu là một hàm trả true khi việc đang chạy không còn ai chờ. Luồng đọc hỏi lại hàm này mỗi lần chọn câu kế tiếp, nên dấu đổi
  được giữa chừng. Có `nhuong(fn)`, `nhuongKhi(test, fn)`, `khongNhuong(fn)`, `luotChung()`. Kho chỉ tạo lúc dùng lần đầu, để phần dựng
  cho trình duyệt không kéo tệp này vào.
- `pc/d1.ts`:
  - mỗi câu đọc vào hàng mang theo dấu của nơi gọi;
  - luồng rảnh thì lấy câu đầu tiên không nhường; chỉ còn câu nhường thì lấy câu đầu hàng;
  - câu nhường chờ quá `LOW_MAX_WAIT_MS` (5 giây) thì tính như câu thường và đứng đúng chỗ của nó trong hàng, để việc nền không bị bỏ
    đói và không chạm hạn 60 giây của câu nặng;
  - chọn luồng cho câu thường theo số câu nó phải đứng sau, không tính câu đang nhường;
  - luồng ghi không xét dấu;
  - câu vào hàng ngay trong nhịp gọi: các câu bắn cùng lúc thấy nhau lúc chọn luồng và chia ra các luồng cùng loại. `openD1` chờ các
    luồng đọc sẵn sàng rồi mới trả (thêm so với bản plan đầu);
  - log: câu của việc không ai chờ ghi "câu nhường", không lẫn vào "câu chậm" của người đang xem. `/__pc/health` thêm `d1.low` (số câu
    vào hàng lúc đang nhường) và `d1.jumped` (số lần câu của người đang chờ được lấy trước câu nhường vào hàng sớm hơn).
- Nơi gắn dấu:
  - `worker.ts` `warmOnce`: phần tính của từng mục làm nóng;
  - `worker.ts` `cachedReport`: lượt tính lại ở nền sau khi đã trả số gần nhất cho người xem (thêm so với bản plan đầu);
  - `pc/server.ts`: mỗi request, xem phần B.
- Phần tính nhiều nơi chờ chung (`singleFlight`, `sharedPeriod`, lượt đang tính của `cachedReport`) dùng `luotChung()`: chỉ nhường khi
  mọi nơi đang chờ nó đều nhường. Người đang xem vào chờ chung một lượt do việc nền mở thì lượt đó chạy như việc thường ngay, nên không
  ai phải chờ sau một việc đang nhường.
- Hàng chạy nối nhau (hồ sơ nhân viên, việc dài) chạy trong `khongNhuong`: người tới sau phải chờ việc trước xong.
- Không đổi: cron báo cáo, đồng bộ, luồng nền r3, luồng ghi, giới hạn 2 luồng nặng và 60 giây của câu nặng.

### B. Lượt người xem đã bỏ nhường lượt mới
- `app/inflight-share.ts`: đếm nơi đang chờ theo từng URL. Nơi cuối cùng huỷ mà 100 ms sau không ai vào chờ lại thì request chung bị
  huỷ và gỡ khỏi bảng; nơi tới sau mở request mới. Nơi gọi không đưa signal thì request đó không bao giờ bị huỷ.
- `app/api-fetch.ts`: đưa signal của request chung vào `send`.
- `pc/http.ts` `watchViewer(res)`: kết nối đóng trước khi máy chủ trả lời xong thì ghi nhận người xem đã rời. `pc/server.ts` chạy mỗi
  request trong `nhuongKhi(người xem đã rời)`: từ lúc đó các câu đọc còn lại của request là câu nhường. Request vẫn chạy tới cùng và
  vẫn lưu kết quả: không huỷ giữa chừng, không sinh lỗi mới, phần đã tính không bỏ phí.
  Bản plan đầu định huỷ signal của Request trong `toRequest`. Bỏ cách đó vì nó đổi nghĩa của `request.signal` với mọi route; cách đang
  dùng không đụng vào Request.
- `worker.ts` `cachedReport`: danh sách làm nóng chỉ nhớ lượt xem đã có người nhận trả lời (trước đó nhớ ngay lúc request tới), nên
  lượt bị bỏ giữa chừng không được làm nóng lại suốt 3 giờ sau.
- `/__pc/health` (chỉ gọi được từ chính PC) thêm `gone`: số request bị người xem bỏ từ lúc khởi động. Dùng để biết tín hiệu ngắt có đi
  qua đường hầm Cloudflare tới PC hay không. Không đi qua thì phần phía máy chủ không có tác dụng và không gây hại; phần phía trình
  duyệt vẫn bớt lượt gửi lên.

### C. Tab đang mở tự nhận bản mới
- `pc/server.ts`: lúc khởi động đọc mã bản build (`buildIdOf`: tên thư mục chứa `_buildManifest.js` trong `dist/client/_next/static`).
  Mọi trả lời `/api/` của máy chủ web kèm header `x-thp-ban` (bản plan đầu chỉ gắn ở `/api/reports/*`). `/__pc/health` thêm `ban`.
  Không có header (Cloudflare, máy thử, máy chủ chat) thì trình duyệt không làm gì.
- `app/ban-moi.ts` (mới, không import React hay DOM): nhớ mã đầu tiên thấy sau khi trang tải; thấy mã khác là có bản mới. Ba quyết
  định: tải đầy đủ lúc đổi trang, tự tải lại lúc để yên, tải lại khi thiếu tệp mã. Mỗi tab tự tải lại nhiều nhất một lần trong 5 phút
  (mốc ghi trong `sessionStorage`), để có gì sai cũng không tải lại liên tục.
- `app/ban-moi-tab.ts` (mới): phần chạm trình duyệt của ba quyết định trên.
- `app/api-fetch.ts`: sau mỗi trả lời, đưa giá trị header cho `ban-moi`.
- `app/dashboard.tsx`:
  - lúc đổi trang (chỗ đang `pushState`), nếu có bản mới thì đi tới đường dẫn đích bằng một lượt tải trang đầy đủ. POS và kỳ nằm trong
    `localStorage` nên giữ nguyên;
  - màn hình treo cả ngày: có bản mới, tài khoản không dùng tự khoá màn hình, 10 phút không ai chạm vào tab, không ô nhập nào đang được
    chọn, không khung nổi nào đang mở thì tải lại tại chỗ;
  - tệp mã của một trang con không tải được thì tải lại trang một lần (thêm so với bản plan đầu). Mỗi lần lên bản khoảng 90 trên 209
    tệp mã đổi tên, nên tab cũ bấm sang trang chưa mở lần nào sẽ gặp lỗi này. Trình duyệt không cho ghi mốc vào `sessionStorage` thì
    đường này không tự tải lại, để tệp thiếu hoài không thành tải lại liên tục;
  - đang trình chiếu thì không tự tải ở hai trường hợp đầu (chế độ trình chiếu không sống qua lượt tải lại);
  - tài khoản có tự khoá màn hình chỉ nhận bản mới lúc đổi trang (tải lại tại chỗ sẽ làm mới mốc "vừa dùng" của khoá).

## 5. Các bước
Đầu não tự code (anh Vũ 12/11 và 22/12). Nhánh `claude/nguoi-xem-truoc-2712` từ bản đang chạy `6aee8ba8`, một commit: ba phần dùng chung
`worker.ts`, `pc/server.ts`, `pc/http.ts`, `app/api-fetch.ts` và một tệp bài kiểm nên không tách thành ba commit như dự định.

| Phần | File | Tiêu chí xong | Cách kiểm |
|---|---|---|---|
| A | `lib/shared/query-priority.ts`, `pc/d1.ts`, `lib/shared/heavy-query.ts`, `lib/reports/period-share.ts`, `lib/reports/profile-lane.ts`, `lib/ops/long-job.ts`, `lib/shared/query-origin.ts`, `worker.ts` | Câu của người xem vào sau vẫn chạy trước câu nhường đang chờ; câu nhường chờ quá 5 giây thì tới lượt; người xem vào chờ chung thì lượt chung hết nhường | `tests/nguoi-xem-truoc.test.ts`, đo trên máy chủ số ảo |
| B | `app/inflight-share.ts`, `app/api-fetch.ts`, `pc/http.ts`, `pc/server.ts`, `worker.ts` | Nơi cuối cùng huỷ thì request chung bị huỷ; máy chủ thấy ngắt thì câu còn chờ của request đó thành câu nhường; kết quả vẫn được lưu | `tests/nguoi-xem-truoc.test.ts`, đo trên máy chủ số ảo và trình duyệt thật |
| C | `pc/http.ts`, `pc/server.ts`, `app/ban-moi.ts`, `app/ban-moi-tab.ts`, `app/api-fetch.ts`, `app/dashboard.tsx` | Máy chủ đổi bản thì tab đổi trang bằng lượt tải đầy đủ, giữ nguyên trang, kỳ, POS; tab để yên 10 phút tự tải lại; thiếu tệp mã thì tải lại một lần | `tests/nguoi-xem-truoc.test.ts`, trình duyệt thật trên hai bản build số ảo |

## 6. Kiểm thử
- Bốn lệnh: `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build`. Không thêm lỗi lint.
- Bài kiểm mới (số ảo, `node:test`), cùng trong `tests/nguoi-xem-truoc.test.ts`:
  - dấu nhường và lượt chung: mặc định là việc thường; dấu đi theo phần chạy sau `await`; lượt chung chỉ nhường khi mọi nơi chờ đều
    nhường; gộp lượt trùng và tính chung một kỳ theo đúng luật đó; hàng chạy nối nhau không nhường;
  - hàng chờ: thứ tự lấy câu khi có câu nhường; câu nhường quá hạn chờ; câu nhường thành câu thường khi có người vào chờ; chọn luồng;
    thứ tự vào trước ra trước của câu thường không đổi; nhãn dòng log;
  - request chung ở trình duyệt: hai nơi cùng URL, một nơi huỷ thì request còn; cả hai huỷ thì request bị huỷ sau nhịp chờ; nơi tới sau
    mở request mới; nơi không đưa signal giữ request sống; signal đã huỷ sẵn thì không gửi gì;
  - máy chủ: kết nối đóng trước khi trả xong thì người xem được ghi là đã rời, trả xong rồi mới đóng thì không; đọc mã bản build; header
    đặt sẵn còn nguyên sau khi ghi trả lời;
  - `ban-moi`: mã đầu là mã của mình; mã khác là có bản mới; không header thì bỏ qua; các điều kiện của ba quyết định tải lại.
- Máy chủ số ảo (cổng riêng, tắt đồng hồ phút): bắn một loạt lượt nặng rồi ngắt, sau đó gọi một lượt mới; so thời gian lượt mới ở bản
  đang chạy và bản mới. Ghi số vào mục 8.
- Mở 10 trang trên máy chủ số ảo ở bản đang chạy và bản mới: chữ trên trang phải trùng nhau.
- Phần C: chạy hai bản build số ảo lần lượt trên cùng cổng, một tab mở sẵn: đổi trang thì tab tải lại đúng trang đích, giữ kỳ và POS.

## 7. Rủi ro
- Thứ tự câu đọc thay đổi: mỗi câu đọc độc lập (SQLite WAL), không câu nào dựa vào thứ tự của câu khác. Câu ghi không đổi.
- Việc nền chậm hơn lúc đông người xem: đúng ý. Mỗi câu nhường chờ thêm tối đa 5 giây, lượt làm nóng vẫn bị ngân sách thời gian hiện
  có chặn.
- Request ghi (POST, webhook) mà bên gọi ngắt kết nối sớm: câu đọc còn lại của nó cũng thành câu nhường, mỗi câu chờ thêm tối đa
  5 giây và chỉ khi có người đang chờ số. Câu ghi không đổi.
- Các câu bắn cùng nhịp nay chia ra các luồng cùng loại: một báo cáo có thể dùng cả 2 luồng nặng cùng lúc (trước đó dồn vào một luồng).
  Tổng việc không đổi, giới hạn 2 luồng nặng và 60 giây giữ nguyên.
- Mã bản của tab là mã đầu tiên tab thấy: tab tải đúng vài giây quanh lúc đổi bản có thể nhận nhầm mã mới làm mã của mình trong khi còn
  chạy mã cũ. Lúc đó tab chỉ nhận bản mới khi gặp tệp mã bị thiếu (tự tải lại) hoặc khi người dùng tải lại.
- Tab mở từ trước bản này chưa có phần C, phải tải lại bằng tay một lần.
- Tự tải lại trang: chỉ lúc người dùng đang đổi trang, lúc tab đã để yên 10 phút, hoặc lúc trang con không tải được; không lúc đang gõ
  hay đang mở khung nổi; mỗi tab nhiều nhất một lần trong 5 phút.
- Lùi lại: chạy tệp quay lại của bản `6aee8ba8`. Không có dữ liệu nào phải hoàn. Tab đã nhận bản mới chạy tiếp được với máy chủ bản cũ
  (API không đổi); bấm sang trang chưa mở thì gặp tệp mã thiếu và tự tải lại về mã cũ.

## 8. Kết quả
Làm ngày 27/12/2026. Mã: nhánh `claude/nguoi-xem-truoc-2712`, commit `95f4ee7b` (từ `6aee8ba8`). Chưa lên web thật lúc ghi mục này.

### Bốn lệnh
- `pnpm typecheck`: 0 lỗi ngoài thư mục `dao-tao/`. Thư mục đó có 38 lỗi từ trước, bản đang chạy cũng vậy.
- `pnpm lint`: 1.207 dòng, bằng bản đang chạy. Đếm theo từng tệp và từng luật không lệch dòng nào; các tệp mới không có dòng nào.
- `pnpm test`: 1.900 trên 1.900 bài đạt (335 tệp, chia 3 phần chạy cùng lúc). Sau lượt đó có thêm một chốt ở `app/ban-moi-tab.ts` (không
  ghi được mốc thì không tự tải lại); đã chạy lại các bài cấu trúc và tệp bài mới: 18 trên 18.
- `pnpm build` và `pnpm build:pc`: đạt. Mã bản dựng cuối `68d36385-5bc5-400d-8811-fe2516467240`.
- Gói cho PC: `dist-95f4ee7b.tgz` trên nhánh `claude/dist-nhieu-bot`, 933 tệp. Gói giải nén ra chạy được: `/login` 200, các đường `/api`
  không cookie trả 401 kèm `x-thp-ban`, `/__pc/health` có `ban`, `gone`.

### Hai bài kiểm có sẵn phải chỉnh, và vì sao
- `tests/khach-hang-cham.test.ts`, bài "câu nặng chỉ trên 2 luồng": bài bắn 3 câu chậm cùng một nhịp rồi chờ đúng 6 giây và gọi một câu nặng nữa.
  Trước đây cả 3 câu dồn vào một luồng nặng nên luồng kia luôn rảnh. Nay chúng chia ra cả 2 luồng, nên câu gọi sau phải chờ tới khi
  một luồng xong câu dở. Bài nay thử lại câu đó tới khi được, tối đa 40 giây. Điều bài kiểm canh (câu nặng không chiếm luồng nhẹ, câu
  quá hạn bị dừng) giữ nguyên.
- `tests/tinh-chung-ky.test.ts`, bài "gọi cùng lúc": độ trễ giả của một lượt tính là 3 ms, lúc máy quá tải lượt đầu xong trước khi các
  lượt sau kịp vào chờ chung. Trượt 1 lần khi chạy cùng lúc 3 phần bộ kiểm, kiểm kiểu và lint; chạy riêng ở cả hai bản đều đạt. Đổi độ
  trễ giả thành 40 ms.
- `pc/d1.ts` thêm tuỳ chọn `slowMs` chỉ để bài kiểm hạ ngưỡng ghi log câu chậm, cho bài không phụ thuộc tốc độ máy. Máy chủ thật không
  đặt tuỳ chọn này.

### Đo trên máy chủ số ảo
Các số đo ở mục này và mục trình duyệt làm trên bản dựng ngay trước khi thêm chốt nói trên (mã giống hệt trừ chốt đó). Sau khi thêm
chốt, ba đường tab tự nhận bản mới đã thử lại trên bản dựng cuối.

Bản build thật của hai bản, 90 ngày đơn ảo, tắt đồng hồ phút, 5 vòng mỗi bản. Mỗi vòng: 60 lần đổi bộ lọc cách nhau 5 ms, mỗi lần 2
lượt `/api/reports/overview`, ngắt kết nối ngay (120 lượt bị bỏ); rồi một lượt xem mới gồm 2 lượt gọi.

| Số đo | Bản đang chạy `6aee8ba8` | Bản mới |
|---|---|---|
| Lượt xem mới sau loạt bị bỏ, ở giữa | 2.808 ms (2.731 tới 3.002) | 116 ms (96 tới 256) |
| Cùng lượt đó lúc máy rảnh, ở giữa | 78 ms | 59 ms |
| Dòng log "câu chậm" trong 5 vòng | 3.800 | 0 |
| Dòng log "câu nhường" trong 5 vòng | không có | 3.916 |
| `gone` ở `/__pc/health` sau 5 vòng | không có | 600 (đủ 120 lượt mỗi vòng) |
| `d1.low` và `d1.jumped` sau 5 vòng | không có | 5.812 và 155 |

- Phần việc của các lượt bị bỏ vẫn chạy xong sau đó 3,0 tới 3,5 giây và kết quả vẫn được lưu.
- Trường hợp nhẹ (17 lần đổi cách nhau 60 ms) ở bản đang chạy: 144 ms so với 69 ms lúc rảnh. Dữ liệu ảo nhỏ nên không tạo được hàng
  chờ dài như web thật; số trên chỉ nói cơ chế có chạy, không nói web thật sẽ nhanh hơn bao nhiêu lần.
- Các câu bắn cùng một nhịp (đo riêng `pc/d1.ts`): 6 câu nhẹ 841 ms xuống 318 ms, 6 câu nặng 923 ms xuống 418 ms.
- Lượt làm nóng trong bản build thật, bật đồng hồ phút: trước nhịp phút `d1.low` = 0, sau nhịp phút = 73; log "warmed 4 report(s) in
  326ms"; 4 báo cáo đó trả từ bản lưu ở lượt gọi kế tiếp. Vậy dấu nhường đi được qua hai bản build.
- Mọi trả lời `/api/` có header `x-thp-ban`, `/__pc/health` có `ban`.

### Trình duyệt thật (Chromium, dữ liệu ảo)
- Chữ trên 10 trang (Sale, CSKH, Marketing, Vận đơn, Khách hàng) ở hai bản: 0 trang lệch, 51.978 ký tự, không lỗi trang.
- Bấm đổi POS 14 lần liền ở trang Sale tổng quan, mỗi lượt chạy 91 request báo cáo. Máy chủ ghim vào một nhân CPU để trả lời chậm hơn
  nhịp bấm, 2 vòng:

| Số đo | Bản đang chạy | Bản mới |
|---|---|---|
| Request bị trình duyệt huỷ | 0 và 0 | 41 và 23 |
| Lượt máy chủ ghi nhận người xem đã rời | không có | 20 và 16 |
| Số của bộ lọc cuối về sau lần bấm cuối | 1.055 ms và 815 ms | 446 ms và 359 ms |

  Không có báo cáo nào của bộ lọc cuối bị lỗi, không lỗi trang. Máy chủ chạy đủ nhân CPU thì bản mới huỷ 5 trên 91, máy chủ không thấy
  lượt nào bị bỏ (các lượt bị huỷ còn nằm trong hàng của trình duyệt).
- Tab tự nhận bản mới, tab mở trên bản build cũ của mã mới rồi đổi máy chủ sang bản build khác:
  - bấm "Tải lại" số liệu: tab không tải lại trang. Bấm sang "Theo team": đúng 1 lượt tải trang đầy đủ tới trang đó, POS đang tắt và
    kỳ "Hôm qua" giữ nguyên. Lần đổi trang kế tiếp chạy tại chỗ, 0 lượt tải;
  - cùng một bản build, tệp mã của trang Vận đơn trả 404 một lần: đúng 1 lượt tải lại, vào đúng trang Vận đơn, có nội dung, không lỗi;
  - đồng hồ giả, tab của tài khoản không tự khoá để yên: tự tải lại sau 10 phút, vẫn ở trang cũ, 12 phút kế không tải lại thêm.
  - giả lập trình duyệt không cho ghi mốc, tệp mã của trang Vận đơn trả 404: 0 lượt tải lại, trang hiện màn báo lỗi sẵn có của khung
    (đúng như mọi tab cũ gặp trước bản này).

### Còn phải đo sau khi lên web thật
- Tín hiệu ngắt kết nối có đi qua đường hầm Cloudflare tới PC hay không: PC đọc `gone`, `d1.low`, `d1.jumped`, `ban` ở `/__pc/health`
  sau một giờ có người dùng. `gone` = 0 trong khi có người đổi bộ lọc nhanh nghĩa là tín hiệu không tới; khi đó phần phía máy chủ của B
  không có tác dụng, phần còn lại vẫn chạy.
- Số dòng "câu chậm" và thời gian chờ luồng trong giờ làm việc so với ngày 24 tới 26/12.
