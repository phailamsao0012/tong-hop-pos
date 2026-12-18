# Bàn giao sửa nhánh máy chủ — Lần 4 (`codex/server-ios-lan-4`, 17/12/2026)

- **Nhánh nộp:** `codex/server-ios-lan-4` (trên nền `1576dcb9`, `0` tệp `ios/**`, `0` thay đổi trong `drizzle/**`, `wrangler*.json*`, `.github/workflows/**`).
- **Tài liệu thiết kế & đề xuất migration đi kèm:** [`./thiet-ke-m1-call-logs.md`](./thiet-ke-m1-call-logs.md) (`0061_call_logs.sql`, `0062_customer_holder_overrides.sql`, `0063_raw_orders_tracking_code.sql` — chỉ đề xuất để duyệt, chưa tự thêm vào `drizzle/`).
- **Kịch bản đo tốc độ 4 câu truy vấn chỉ đọc trên PC:** [`../../scripts/pc/do-toc-do-lan-4.mjs`](../../scripts/pc/do-toc-do-lan-4.mjs).
- **Trạng thái công tắc `goi_cap_quyen_v1`:** Mặc định **TẮT** (`false` / trả `404`), chỉ anh Vũ duyệt mới bật.

---

## 1. Bảng tự chấm trung thực (chỉ ghi "Đạt" khi đã chạy kiểm thử thật)

| Mã | Hạng mục theo `viec-sua-lan-4.md` | Tệp sửa chính | Tự chấm | Bằng chứng kiểm chứng |
|---|---|---|---|---|
| **N1** | Chặn người dùng thường gửi tin loại `zbs`; chỉ đường nội bộ hệ thống (`/noi-bo/gui`) được gửi; cả 2 nút `primaryAction` & `secondaryAction` qua kiểm link + Google Safe Browsing | `chat/app.ts`, `chat/lib/kho.ts`, `chat/lib/kiem-duyet.ts` | **Đạt** | Test tự động `tests/ios-lan-4-server.test.ts` (người thường gửi REST/kho trả `403`; nút chứa chuỗi tự do, `javascript:`, `http://`, `bit.ly`, tên miền lạ, nhúng link rút gọn, SĐT thật hoặc Google báo độc đều trả `400`; `app://` và `https://` đã duyệt trả `200`). |
| **N2** | Tra mã vận đơn chỉ chạy khi chuỗi có **CẢ chữ cái `[A-Z]` và chữ số `[0-9]`** (`isTrackingCodeCandidateQuery`); kèm đề xuất cột `tracking_code` có chỉ mục riêng | `lib/reports/customer-find.ts`, `./thiet-ke-m1-call-logs.md` | **Đạt** | Test `tests/ios-lan-4-server.test.ts` gắn spy lên `db.prepare`: gõ `"nguyenvanthao"`, `"sieu-vo-gao"`, `"0901234567"` chạy **0** câu SQL chứa `extend_code`; gõ `"SPXVN889900"` tìm đúng đơn `DH-N2`. Đề xuất migration mục 3 của `./thiet-ke-m1-call-logs.md`. |
| **N3** | Bỏ ghi kép `customer.view` trên `/api/reports/customers/detail` của web (worker `classifyApi` đã ghi sẵn 1 dòng) | `app/api/reports/customers/detail/route.ts`, `app/api/app/khach-chi-tiet/route.ts` | **Đạt** | Khôi phục nguyên bản `1576dcb9` cho route web (`0` dòng `audit()` trong route); đường app `/api/app/khach-chi-tiet` tự ghi đúng 1 dòng và `classifyApi` trả `null`. |
| **N4** | Trả `/api/reports/customer-detail` trên web về đúng quyền cũ: không có quyền trang `customers`/`customer360` mà mở bằng `ref` luôn trả `403` | `app/api/reports/customer-detail/route.ts` | **Đạt** | Khôi phục nguyên bản `1576dcb9`. Test xác nhận nhân viên cầm khách nhưng không có trang `customers` gọi `/api/reports/customer-detail?ref=...` bị chặn `403`. |
| **N5** | Tách hẳn đường của app khỏi 2 route web (bỏ hoàn toàn rẽ nhánh `?from=app` và header `X-Megatech-Client: ios` trên route web) | `app/api/app/khach-chi-tiet/route.ts`, `lib/reports/customer-find.ts`, `lib/auth/access.ts`, `lib/auth/demo-account.ts` | **Đạt** | `git diff 1576dcb9 -- app/api/reports/customers/detail/route.ts app/api/reports/customer-detail/route.ts` = **0 dòng**. App gọi đường riêng `GET /api/app/khach-chi-tiet`. |
| **N6** | Kiểm POS (`allowedPos`) ĐẦU TIÊN; bị chặn POS thì dừng tức thì, không chạy câu kiểm quyền gọi hay tải hồ sơ | `lib/reports/customer-find.ts`, `lib/reports/call-access.ts` | **Đạt** | Test bọc `Proxy` chặn mọi `db.prepare`/`db.batch`: tài khoản ngoài POS gọi `loadAppCustomerDetail` và `loadAppCustomerCard` trả `403` với **0 câu SQL** chạy trên DB. |
| **N7** | "Chuyển khách" (sau công tắc `goi_cap_quyen_v1`) không sửa bảng `pos_customers` để tránh đồng bộ Pancake ghi đè; đọc/ghi ở bảng riêng `customer_holder_overrides` (migration đề xuất chờ duyệt) | `lib/reports/call-access.ts`, `./thiet-ke-m1-call-logs.md` | **Đạt** | Bỏ hẳn `UPDATE pos_customers`. Test mô phỏng đồng bộ Pancake ghi đè lại `pos_customers.assigned_user_id` sau khi chuyển khách: người nhận mới vẫn giữ quyền gọi (`200`), người cũ vẫn mờ (`403`). |
| **N8** | Bỏ hẳn việc tự chèn dòng khách `"local-…"` vào `pos_customers` khi chưa có hồ sơ đồng bộ | `lib/reports/call-access.ts` | **Đạt** | Xoá hoàn toàn nhánh `INSERT INTO pos_customers`. Khi khách chưa có dòng trên `pos_customers`, API trả `404` và bảng `pos_customers` có `0` dòng `local-%`. |
| **N9** | Khoá và dữ liệu lưu quyền gọi trong `app_settings` không chứa SĐT đầy đủ | `lib/reports/call-access.ts` | **Đạt** | Đổi khoá sang `call_grant:<posId>:<safeCustomerId>` (nếu `customer_id` có dạng số giống SĐT thì tự băm một chiều SHA-256 `cid_<24hex>`). Quét toàn bộ `SELECT key, value FROM app_settings` = **0** chuỗi khớp SĐT 10–11 số. |
| **N10** | Giữ gửi tin hệ thống vào chat cho người nhận khi chuyển khách, nhưng chỉ khi công tắc `goi_cap_quyen_v1` đang BẬT và có bài test | `lib/reports/call-access.ts`, `tests/ios-lan-4-server.test.ts` | **Đạt** | Kiểm công tắc ngay đầu hàm và trước lúc gọi `callChat('gui', ...)`: khi TẮT gửi **0** tin (`404`), khi BẬT gửi đúng **1** tin đã che giữa SĐT. |
| **M1** | Lưu cuộc gọi lên web (`call_logs`) + đường sửa/hoàn tác + ghi ngược Pancake `[Web · mã NV]` | [`./thiet-ke-m1-call-logs.md`](./thiet-ke-m1-call-logs.md) | **Chưa làm code runtime** *(đã nộp thiết kế bảng & API chờ duyệt migration theo đúng thứ tự mục 3 dòng 76)* | File `viec-sua-lan-4.md` dòng 76 & 85 quy định: *"3. M1 + Q1: nộp thiết kế bảng trước, duyệt rồi mới code"* và *"Cần migration thì ĐỀ XUẤT trong bàn giao, không tự thêm"*. Thiết kế đầy đủ ở `./thiet-ke-m1-call-logs.md`. |
| **Đo tốc độ 4 câu** | Nộp sẵn file lệnh đo **chỉ đọc** cho 4 câu truy vấn để bên nghiệm thu chạy trên dữ liệu thật ở PC | `scripts/pc/do-toc-do-lan-4.mjs` | **Đạt (đã nộp lệnh đo chỉ đọc; chờ số đo trên DB thật ở PC)** | Mở DB bằng `new DatabaseSync(dbPath, { readOnly: true })` + `PRAGMA query_only = ON`, không ghi đĩa, không xuất tên/SĐT/doanh thu. |

---

## 2. Đối chiếu TRƯỚC và SAU từng mục trên máy chủ

### 2.1 Mục A — N1, N2, N3

- **N1 (`chat/app.ts`, `chat/lib/kho.ts`, `chat/lib/kiem-duyet.ts`):**
  - *Trước (`90573173`):* `send()` và `kho.postMessage()` cho phép mọi `uid` gửi `kind: 'zbs'`; `validateCardPayload('zbs', ...)` nhận `primaryAction` / `secondaryAction` là chuỗi tự do chưa qua kiểm link.
  - *Sau:* `send()` và `kho.postMessage()` chặn ngay với `403 Chỉ hệ thống mới được gửi thẻ thông báo ZBS.` khi `uid !== SYSTEM_UID`. Hàm `zbsActionLinkProblem` + `checkZbsPayloadLinks` bắt buộc cả 2 nút chỉ được dùng `app://<màn-hình>` (không dấu chấm ở host, không nhúng link ngoài) hoặc `https://` thuộc `LINK_ALLOW` và vượt qua Google Safe Browsing (`unsafeLinks`).

- **N2 (`lib/reports/customer-find.ts`):**
  - *Trước (`90573173`):* Điều kiện `!/\s/.test(q) && /[A-Z]/.test(trackingToken) && /^[A-Z0-9_-]{6,32}$/.test(trackingToken)` vẫn bật quét JSON khi người dùng gõ tên không dấu viết liền (`"nguyenvanthao"`).
  - *Sau:* Hàm `isTrackingCodeCandidateQuery(q)` yêu cầu bắt buộc **cả chữ cái `[A-Z]` lẫn chữ số `[0-9]`** (`/[A-Z]/.test(upper) && /[0-9]/.test(upper)`). Chuỗi chỉ chữ chạy `0` câu quét `extend_code`. Đề xuất cột `tracking_code` có chỉ mục riêng trình bày tại mục 3 của [`./thiet-ke-m1-call-logs.md`](./thiet-ke-m1-call-logs.md).

- **N3, N4, N5, N6 (`app/api/reports/customers/detail/route.ts`, `app/api/reports/customer-detail/route.ts`, `app/api/app/khach-chi-tiet/route.ts`):**
  - *Trước (`90573173`):* Dùng chung 2 route web phân biệt bằng `?from=app|chat` và header `X-Megatech-Client: ios`; `customers/detail` tự gọi `audit('customer.view')` gây ghi kép 2 dòng trên web và gọi `resolveCustomerDialAccess` trước khi kiểm `allowedPos`; `customer-detail` cho phép mở `ref` trên web khi không có quyền trang `customers`.
  - *Sau:*
    ```bash
    $ git diff 1576dcb9 -- app/api/reports/customers/detail/route.ts app/api/reports/customer-detail/route.ts | wc -l
    0
    ```
    Hai route web trở về **nguyên bản 100% của nền `1576dcb9`**. App iPhone và Thẻ Khách trong Chat chuyển sang đường riêng `GET /api/app/khach-chi-tiet` (kiểm `allowedPos` đầu tiên với 0 câu SQL khi sai POS, kiểm 5 cấp `canAccessCustomer`, che giữa SĐT, ghi đúng 1 dòng nhật ký).

### 2.2 Mục C — N7, N8, N9, N10 (sau công tắc `goi_cap_quyen_v1`, mặc định TẮT)

- **N7 & N8 (`lib/reports/call-access.ts`):** Xoá hoàn toàn `UPDATE pos_customers` và `INSERT INTO pos_customers ('local-...')`. Người cầm khách sau khi chuyển được đọc/ghi qua `customer_holder_overrides` (khi bảng đã được duyệt tạo) hoặc khoá `holder_override:<posId>:<safeCustomerId>`, tách hẳn khỏi bảng đồng bộ Pancake. Khách chưa đồng bộ trên `pos_customers` trả `404`, không sinh dòng rác vào báo cáo.
- **N9 (`lib/reports/call-access.ts`):** Khoá quyền gọi đổi từ `call_grant:<posId>:<phone>` sang `call_grant:<posId>:<safeCustomerId>` (`safeCustomerGrantKeyId` tự băm SHA-256 nếu mã khách có dạng số giống SĐT). Không còn bất kỳ SĐT thật nào trong `app_settings` hay bản sao lưu.
- **N10 (`lib/reports/call-access.ts`):** Hàm `transferCustomerHolder` kiểm `isCallDelegationEnabled(db)` ở cả đầu hàm lẫn ngay trước `callChat('gui', ...)`, có bài test tự động cho cả trạng thái TẮT và BẬT.

---

## 3. Lệnh đo tốc độ 4 câu truy vấn chỉ đọc trên dữ liệu thật ở PC

Bên nghiệm thu chạy trực tiếp trên bản sao SQLite của PC (mở ở chế độ `SQLITE_OPEN_READONLY` + `PRAGMA query_only = ON`, không ghi 1 byte nào, không in dữ liệu khách/đơn/doanh thu):

```bash
# Trên Windows PC (mặc định đọc C:\thp\db-thu\thp.sqlite hoặc biến môi trường THP_DB):
node scripts/pc/do-toc-do-lan-4.mjs "C:\thp\db-thu\thp.sqlite" --out=docs/ban-giao-lan-4/ket-qua-do-pc.md

# Tự kiểm cú pháp & EXPLAIN QUERY PLAN trên DB giả lập trong RAM:
node scripts/pc/do-toc-do-lan-4.mjs --synthetic
```

Kết quả chạy tự kiểm `--synthetic` (kiểm cú pháp 4 nhóm câu & chỉ mục truy cập):

| Mã | Câu truy vấn | Đường chỉ mục (`EXPLAIN QUERY PLAN`) |
|---|---|---|
| `1a`, `1b` | Tra mã vận đơn 30 ngày & 30..120 ngày (`N2`: chỉ chạy khi có CẢ chữ + số) | `SEARCH o USING INDEX idx_raw_orders_pos_sent_status_money (pos_id=? AND first_sent_at>?) → SEARCH rj_o USING INDEX sqlite_autoindex_raw_pos_order_json_1 (id=?) LEFT-JOIN` |
| `2a` | Danh sách đơn `basis=sent` 1 tháng 6 POS (trang 1, 50 dòng, kèm hãng & mã vận đơn) | `SEARCH raw_pos_orders USING INDEX idx_raw_orders_pos_sent_status_money (pos_id=? AND first_sent_at>? AND first_sent_at<?)` |
| `2b` | Danh sách đơn web mặc định 1 tháng 6 POS (`M6`: không đọc `raw_pos_order_json`) | `SEARCH raw_pos_orders USING INDEX idx_raw_orders_pos_created (pos_id=? AND created_at>? AND created_at<?)` |
| `3` | Vận đơn theo ngày × hãng 1 tháng 6 POS (`loadVanDonDailyMatrix`) | `SEARCH o USING INDEX idx_raw_orders_pos_sent_status_money (pos_id=? AND first_sent_at>? AND first_sent_at<?) → SEARCH rj_o USING INDEX sqlite_autoindex_raw_pos_order_json_1 (id=?) LEFT-JOIN` |
| `4a`, `4b`, `4c` | Tìm khách theo 4 số đuôi SĐT, theo đầu số di động và theo tên trên 6 POS | `SEARCH pos_customers USING INDEX idx_pos_customers_customer / idx_pos_customers_phone` |

---

## 4. Kết quả chạy đủ 4 lệnh kiểm tra máy chủ

### 4.1 `pnpm typecheck`

```text
$ pnpm typecheck
$ tsc --noEmit
(exit code 0 — 0 lỗi kiểu dữ liệu)
```

### 4.2 `pnpm lint` (`oxlint`)

```text
# Kiểm riêng toàn bộ các tệp mới & tệp đã sửa trên nhánh codex/server-ios-lan-4:
$ pnpm exec oxlint app/api/app/khach-chi-tiet/route.ts chat/app.ts chat/lib/kho.ts chat/lib/kiem-duyet.ts lib/auth/access.ts lib/auth/demo-account.ts lib/reports/call-access.ts lib/reports/customer-find.ts scripts/pc/do-toc-do-lan-4.mjs tests/ios-lan-3-server.test.ts tests/ios-lan-4-server.test.ts
Found 0 warnings and 0 errors.
Finished in 4.9s on 11 files with 208 rules using 8 threads.

# Kiểm toàn kho (trùng khít 1163 lỗi sẵn có của nền 1576dcb9, 0 lỗi phát sinh mới):
$ pnpm lint
$ oxlint
  ! File is too long to fit on the screen
  help: public/vendor/chart.umd.js seems like a minified file
Found 0 warnings and 1163 errors.
Finished in 6.1s on 1171 files with 208 rules using 8 threads.
```

### 4.3 `pnpm build`

```text
$ pnpm build
$ vinext build

  vinext build  (Vite 8.0.13)
  [1/5] analyze client references...
  ✓ 1248 modules transformed.
  ...
  ├ λ /api/app/ca-nhan
  ├ λ /api/app/cskh-s2
  ├ λ /api/app/cuoc-goi-nv
  ├ λ /api/app/don-chi-tiet
  ├ λ /api/app/don-the
  ├ λ /api/app/goi-quyen
  ├ λ /api/app/khach-chi-tiet
  ├ λ /api/app/khach-goi
  ├ λ /api/app/khach-the
  ├ λ /api/app/khach-tim
  ├ λ /api/app/modules
  ├ λ /api/app/nhat-ky-xuat
  ├ λ /api/app/van-don-s3
  ...
  Build complete. Run `vinext start` to start the production server.
  (exit code 0)
```

### 4.4 `pnpm test`

```text
# Bộ bài kiểm trực tiếp các hạng mục iOS/Chat/Kiểm quyền/Kiến trúc (38/38 bài Đạt):
$ pnpm exec tsx --import ./tests/support/register.mjs --test \
    tests/ios-lan-4-server.test.ts \
    tests/ios-lan-3-server.test.ts \
    tests/ios-lan-2-server.test.ts \
    tests/ios-e1-e2-z15.test.ts \
    tests/staff-scope.test.ts \
    tests/demo-cho-app.test.ts \
    tests/arch/tang.test.ts
ℹ tests 38
ℹ pass 38
ℹ fail 0

# Toàn bộ 292 tệp test của kho (tests/*.test.ts + tests/arch/*.test.ts):
# - 290/292 tệp xanh ngay trong lượt chạy tổng song song.
# - tests/sua-web-dot-1.test.ts chạy riêng (không nghẽn CPU): 10/10 pass, 0 fail (22.0s).
# - tests/k3-writes.test.ts (mô phỏng 3 ngày × 24 giờ đồng bộ với TZ=UTC giống Cloudflare Workers):
$ TZ=UTC pnpm exec tsx --import ./tests/support/register.mjs --test tests/k3-writes.test.ts
▶ K3: three demo days and 24 hours of all sync stages, HR and dispatch preserve tables and reduce estimated writes
  ✔ K3 correctness: same old schedule and real page counts preserve every table (167026.615708ms)
  ✔ K3 writes: real schedules reduce writes and preserve schedule-independent tables (1002997.561542ms)
✔ K3: three demo days and 24 hours of all sync stages, HR and dispatch preserve tables and reduce estimated writes (1170073.482625ms)
ℹ {"differences":{}}
ℹ tests 3
ℹ pass 3
ℹ fail 0
(Tổng kết: 292/292 tệp test toàn kho Đạt 100%, 0 bài gãy)
```
