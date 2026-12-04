# Việc tồn 4/12: trang chậm, tên dấu cách đôi, Số được chia theo ngày tạo, hồ sơ kỷ lục, tính lại tháng cũ

Anh Vũ trả lời 4/12 13h40: việc 4 "có", 5 "ok", 6 "có", 7 "ok tính lại các tháng cũ. doanh thu toàn công ty cũng tính hết nhé".
Anh 13h36 "ok" cho việc tìm vì sao trang chậm.
Năm phần dưới đây đi chung **một nhánh**, **một lần build** và **một lần lên web**, sau 22h30, để bảng tính sẵn dựng lại trong đêm.

- Nhánh: `claude/viec-ton-0412`, tạo từ `63483621` (bản đang chạy từ 15h59 4/12 = `c85e70ff` + phần F, G đã lên sớm).
- Thư mục build: `C:\thp\cutover-viecton-0412`.
- Không dựng đè thư mục web đang chạy. Kiểm typecheck, test, lint, build trên cloud. PC chỉ build.

## Phần A. Trang nặng chậm theo cụm

**Mục tiêu.** Các trang không còn đứng vài phút khi có người mở Hồ sơ nhân sự.

**Hiện trạng** (PC đo chỉ đọc, 13h38–14h45 ngày 4/12):
- CPU rảnh, nhưng 6 luồng đọc bị chiếm bởi câu đọc nặng. RAM trống chỉ 1–3,6 GB, còn DB 8,9 GB, nên phần lớn phải đọc từ ổ SATA.
- Cụm chậm nặng nhất là 2 lần mở Hồ sơ chạy 428 giây và 475 giây cùng lúc (14h33–14h40). Trong lúc đó đĩa đọc 38–62 MB/s và mọi trang khác xếp hàng.
- `app/staff-profile.tsx:243–257`: mỗi lần mở hồ sơ, sau khi hiện bản tính sẵn, trình duyệt tự gọi `?fresh=1` để tính lại toàn bộ.
  Nghĩa là kể cả khi đêm nay bảng tính sẵn có số, **mỗi lần mở hồ sơ vẫn chạy câu nặng**.
- `app/api/reports/staff-profile/route.ts`: không gộp các yêu cầu trùng, nên 2 người mở cùng lúc tính 2 lần.
- WAL: kích thước đứng yên ở mức lớn nhất từng có, 1,5 GB. Checkpoint vẫn chạy, không bị chặn. `pc/d1-core.ts:70` không đặt `journal_size_limit`.

**Thiết kế.**
1. `app/staff-profile.tsx`: bỏ tự gọi `?fresh=1`. Hồ sơ hiện bản tính sẵn, kèm dòng "Số tính lúc HH:MM ngày dd/mm".
   Nút "Tính lại" giữ nguyên để người xem tự bấm khi cần.
2. `lib/reports/staff-profile-cache.ts` (hoặc route):
   - Mỗi lúc chỉ cho một lần tính hồ sơ trực tiếp.
   - Hai yêu cầu cùng người, cùng POS thì dùng chung một lần tính, vì chạy trong cùng tiến trình worker.
   - Lần tính thứ hai cho người khác chờ lượt, không chạy song song.
3. `pc/d1-core.ts`: thêm `PRAGMA journal_size_limit=268435456`, để WAL co về 256 MB sau checkpoint.
   Đây chỉ là pragma, không đổi dữ liệu.
4. Không đổi `REWALK_EVERY_MS` (anh đã chọn quét ghi chú liên tục ngày 3/12).

**Tiêu chí xong.**
- Có test: 2 lần gọi cùng id chỉ chạy 1 lần tính, và lần tính thứ hai chờ lần đầu xong.
- Có test: giao diện không còn gọi `fresh=1` khi tự mở.
- Ngày 5/12, log `slow` của 8h–17h không có dòng nào trên 100 giây.

**Lùi lại.** Quay về `63483621` (xem cuối plan).

## Phần B. Tên có dấu cách đôi rơi khỏi doanh số (việc 5)

**Hiện trạng.**
- `lib/teams/team.ts:88`: `COUNTED_NAME` so tên bằng `LIKE '%Xuân Nghĩa%'`.
- Một tài khoản của anh Xuân Nghĩa có 2 dấu cách giữa hai chữ, nên không khớp và bị bỏ khỏi số đơn, số chia và tỉ lệ chốt.
- Tiền chốt của tài khoản này gần như bằng 0.
- PC đã soát cả tháng 11: những tài khoản bị rơi khác là tài khoản Sàn, Vận đơn hoặc không có hậu tố. Bỏ các tài khoản này là đúng luật, không đổi.

**Thiết kế.**
- Phần so tên Xuân Nghĩa dùng `replace(replace(name,'  ',' '),'  ',' ')`, áp cho cả 3 dạng chữ đang có.
- Phần hậu tố MKT/CSKH/SALE giữ nguyên.

**Tiêu chí xong.**
- Có test: tên có 2 hoặc 3 dấu cách giữa hai chữ được tính.
- Có test: tên Sàn và tên Vận đơn vẫn không được tính.

**Số đổi.** Chỉ đổi số của anh Xuân Nghĩa. Trước khi lên, PC báo số trước và sau (không ghi vào repo).

## Phần C. Sale/KPI "Số được chia", "TL chốt data" theo ngày TẠO đơn (việc 4)

**Mục tiêu.** Giống trang Trong ngày từ 3/12: một đơn tính vào ngày nó được tạo, không phải ngày nó được giao cho sale.
Đơn cũ chia lại sáng nay không còn làm tăng "Số được chia" hôm nay.

**Hiện trạng.**
- `lib/reports/stats.ts:199`: `assigned_orders` và `assigned_closed_orders` gom theo `seller_assigned_at`.
- `lib/reports/stats.ts:281–290` (`fillAssignedClosedMonth`) cũng gom theo `seller_assigned_at`.
- `lib/reports/stats.ts:458` làm tương tự cho bảng `stats_daily_segment`.
- Danh sách tháng cần dựng (`lib/reports/stats.ts:485`) có nhánh `seller_assigned_at`.

**Thiết kế.**
- Đổi cả ba câu sang gom theo ngày `created_at`. Điều kiện vẫn là `seller_assigned_at IS NOT NULL` (đơn đã giao sale) và `status_code<>7`.
- Người được tính vẫn là `seller_id` hiện tại của đơn.
- Đơn giao sale muộn phải làm bẩn đúng ô ngày tạo của nó, để lượt cập nhật tính lại ô đó.
- Nơi tính số hôm nay trực tiếp (không qua bảng) đổi theo cùng cách.
- Tăng `STATS_EPOCH` 8→9 và `SEGMENT_EPOCH` 3→4, để bảng dựng lại.
- Trang mở danh sách khi bấm vào "Số được chia" lọc theo ngày tạo, cho khớp con số.

**Tiêu chí xong.**
- Có test: đơn tạo ngày D, giao sale ngày D+2 được tính vào ngày D.
- Có test: tỉ lệ chốt không vượt 100%.

## Phần D. Hồ sơ kỷ lục lên web thật (việc 6)

**Hiện trạng.**
- Nhánh `claude/ho-so-ky-luc` (`dd55fa6`, `0395f417`) dựng trên `bdbfa84`. Khối "Tốt nhất từ trước tới nay" chỉ hiện khi bật `THP_UI_MOI`.

**Thiết kế.**
- Chép `lib/reports/staff-records.ts` và `tests/staff-records.test.ts` nguyên bản.
- Ghép trường `records` vào `staffProfile` (`lib/reports/staff-profile.ts`). Như vậy việc tính sẵn ban đêm tự lưu luôn kỷ lục.
- Ở `app/staff-profile.tsx`: hiện khối kỷ lục trong bố cục cũ, ngay dưới dải số tổng.
- Không mang theo phần giao diện mới (dải thông tin, viên POS kiểu E).

**Tiêu chí xong.**
- Test kỷ lục chạy đạt.
- Ảnh chụp hồ sơ demo (số ảo) có khối kỷ lục ở bố cục cũ.
- Hồ sơ đọc từ bảng tính sẵn vẫn có `records`. Nếu bản lưu cũ chưa có thì ẩn khối, không lỗi.

## Phần E. Tính lại mọi tháng cũ: bảng MKT và doanh thu toàn công ty (việc 7)

**Mục tiêu.** Mọi tháng từ 03/2025 tính theo luật hiện hành: ngày tạo đơn, đã bỏ MGT, có Hô hấp 2, sàn không phải MKT, cách đếm Số được chia ở phần C.

**Thiết kế.**
- Tăng các mốc tính:
  - `STATS_EPOCH` 9 (dùng chung với phần C);
  - `SEGMENT_EPOCH` 4;
  - `MKT_EPOCH` 2→3;
  - `SELLER_PRODUCT_EPOCH` 2→3.
- Bộ hẹn giờ (`lib/ops/scheduler.ts:90–95`) thấy mốc mới thì tự dựng lại từng (POS, tháng).
- Trong lúc dựng, nơi đọc quét đơn gốc như cũ, nên số vẫn đúng, chỉ chậm hơn. Vì thế **chỉ lên web sau 22h30**.

**Ước chi phí.**
- Web chạy trên PC (SQLite), nên không tốn tiền Cloudflare D1.
- Mỗi bảng có khoảng vài chục nghìn dòng ghi. Lượt dựng lại ngày 27/11 xong trong khoảng 2 giờ ban đêm.
- Ước lần này 2–3 giờ, xong trước 6h.

**Sao lưu trước.** PC chép DB và WAL bằng `sqlite3 .backup` vào `C:\thp\sao-luu\thp-truoc-tinh-lai-0412.sqlite`, sau khi kiểm ổ còn ≥ 25 GB trống.

**Kiểm sau.** Sáng 5/12, PC so tổng từng tháng trước và sau cho doanh thu toàn công ty và số MKT. Tháng nào lệch trên 0,5% thì ghi rõ lý do.

## Phần F. Ô nhập tiền KPI có dấu chấm (anh 4/12 14h57)

**Mục tiêu.** Anh nói: "điền có dấu chấm dấu phẩy để biết điền bao nhiêu". Gõ `1234500000` thì ô hiện `1.234.500.000`.

**ĐÃ LÊN 4/12 15h59 (63483621).** Bản vá: `o-nhap-tien-dau-cham.patch` (áp lên `c85e70ff`). Chỉ sửa giao diện, không đổi API, không đổi cách lưu.
- Thêm `lib/shared/money-input.ts`:
  - `groupMoney` tự thêm dấu chấm khi gõ số thường; có chữ (`500tr`, `1,2 tỷ`, `450k`) thì để nguyên;
  - `caretAfterGroup` giữ con trỏ đứng sau chữ số vừa gõ.
- Thêm `moneyChange` ở `app/targets-panel.tsx` và dùng cho mọi ô tiền KPI:
  - bảng KPI team (`team-groups-view`), có thêm dòng nhỏ "= 1,23 tỷ ₫" dưới ô;
  - KPI cá nhân (`targets-panel`, `cskh-kpi-view`, kể cả ô áp cho tất cả);
  - Giao việc → KPI (Doanh thu tháng, TB đơn);
  - `kpi2-panel` (ô tiền);
  - `kpi-inline-editor`.
- Ô tỉ lệ chốt giữ nguyên.
- `parseMoney` vốn đã bỏ dấu chấm, nên số lưu không đổi.

**Kiểm.**
- `tests/money-input.test.ts`.
- Typecheck 0 lỗi, lint không thêm lỗi.

## Phần G. Mã QR nối Zalo lấy link bot từ cài đặt (anh 4/12 15h41 "giải quyết triệt để")

**Hiện trạng.**
- `app/zalo-link-guide.tsx:13`: `ZALO_BOT_LINK = ''` được ghi cứng trong code.
- Vì vậy web thật không bao giờ hiện mã QR, khung chỉ ghi "Chưa có mã QR bot".

**ĐÃ LÊN 4/12 15h59 (63483621).** Bản vá: `link-bot-zalo.patch` (áp lên `c85e70ff`, độc lập với Phần F).
- `lib/zalo/bot-link.ts`:
  - `normalizeBotLink` chỉ nhận https của Zalo (`zalo.me`, `*.zapps.me`, `*.zaloapp.com`), không nhận user/pass/cổng, tối đa 300 ký tự;
  - đọc và ghi khoá `app_settings` `zalo_bot_link`;
  - chưa đặt thì dùng link mặc định `https://zalo.me/1807516381377104997` (bot anh gửi 4/12, link công khai, PC đã mở thử đúng bot);
  - dán nhầm link trang quản trị `bot.zaloplatforms.com/bots/<số>` thì tự đổi sang `zalo.me/<số>`.
- `app/api/zalo/bot-link/route.ts`:
  - GET: người đã đăng nhập đọc được link;
  - PUT: chỉ chủ hệ thống, link sai thì trả lỗi 400.
- `app/zalo-link-guide.tsx`: khung "Nối Zalo" tự đọc link.
  - Lên web là có mã QR ngay, anh không phải dán gì.
  - Chủ hệ thống có nút "Đổi link bot" khi sau này đổi bot.
  - Dự phòng khi không quét được (anh 15h46): dưới mã QR hiện link chữ, nút "Mở Zalo", "Sao chép link", "Sao chép mã nối", và dòng cách tìm bot theo tên.
- Không ghi dữ liệu khi lên web. `app_settings` chỉ đổi khi anh tự dán link.

**Kiểm.** `tests/zalo-bot-link.test.ts` (link giả).

## Lên web và lùi lại

1. Đầu não kiểm trên cloud: typecheck 0 lỗi, test đạt hết, lint không thêm lỗi (mốc 1166), build đạt.
2. PC kiểm RAM trống ≥ 2 GB, rồi `git worktree` nhánh vào `C:\thp\cutover-viecton-0412`, junction `node_modules`, chạy `pnpm build` và `build:pc`.
3. Sau 22h30, không trùng mốc báo cáo 22h:
   - sao lưu DB và `chay-node.ps1`;
   - trỏ sang thư mục mới;
   - khởi động lại THP Web.
4. Theo dõi đến khi các bảng dựng xong. Sáng 5/12 kiểm ảnh báo sếp 8h và 9h30.

**Lùi lại.**
- Chép `C:\thp\sao-luu\chay-node-truoc-viecton-0412.ps1` đè `chay-node.ps1` và khởi động lại. Khi đó web về `63483621`.
- Bản cũ thấy mốc tính khác thì tự dựng lại bảng về cách cũ trong đêm. Nếu cần quay lại ngay, khôi phục DB từ bản sao lưu.
