# Đề xuất thiết kế & Migration chờ duyệt — Lần 4 (17/12/2026)

> **Nguyên tắc tuân thủ mục Điều kiện bàn giao (`viec-sua-lan-4.md` dòng 76 & 85):**
> - **KHÔNG tự thêm tệp vào `drizzle/`** khi chưa được anh Vũ và Đầu não duyệt.
> - Tài liệu này nộp đầy đủ thiết kế bảng, chỉ mục, hợp đồng API, hàng chờ ghi ngược Pancake `[Web · mã NV]`, luồng đồng bộ từ app iPhone (`M1 + Q1`), cùng 2 migration đề xuất cho `N7` (`customer_holder_overrides`) và `N2` (`raw_pos_orders.tracking_code`).
> - Ngay khi được duyệt, chỉ cần chép nguyên các khối SQL dưới đây vào `drizzle/0061_*.sql` .. `0063_*.sql` và mở nhánh code `M1 + Q1`.

---

## 1. M1 + Q1 — Lưu cuộc gọi CSKH lên Web, sửa/hoàn tác & ghi ngược Pancake `[Web · mã NV]`

### 1.1 Đề xuất Migration `drizzle/0061_call_logs.sql`

Đánh số nối tiếp sau `drizzle/0060_dang_nhap_nhieu_cach.sql`:

```sql
-- 0061_call_logs.sql (CHỜ DUYỆT — chưa tự thêm vào thư mục drizzle/)
CREATE TABLE IF NOT EXISTS call_logs (
  id                  TEXT PRIMARY KEY NOT NULL,                      -- ULID sắp theo thời gian tạo trên máy chủ
  client_log_id       TEXT,                                           -- UUID từ điện thoại/trình duyệt để chống ghi trùng khi mạng chập chờn
  pos_id              TEXT NOT NULL,                                  -- Mã POS của khách (sieu-vo-gao, alpha-agro, ...)
  customer_id         TEXT,                                           -- Mã khách Pancake (pos_customers.customer_id; có thể NULL nếu chưa có)
  phone               TEXT NOT NULL,                                  -- SĐT chuẩn hoá 0xxxxxxxxx (chỉ nằm trong DB, trả ra ngoài cho app luôn che giữa)
  user_id             TEXT NOT NULL,                                  -- Tài khoản web người gọi (users.id)
  pos_user_id         TEXT,                                           -- Mã nhân viên Pancake của người gọi (ghép từ hr_pos_team / pos_users)
  employee_code       TEXT,                                           -- Mã nhân sự (vd NV160) để dựng tiền tố "[Web · NV160]" mà không cần nối lại
  kenh                TEXT NOT NULL CHECK (kenh IN ('sim', 'zalo')),  -- Kênh gọi: Sim hoặc Zalo
  nguon               TEXT NOT NULL DEFAULT 'tay'
                      CHECK (nguon IN ('tay', 'ios', 'android')),     -- Nguồn ghi: web/PWA ('tay'), app iPhone ('ios'), hoặc Android tự bắt ('android')
  thoi_luong_giay     INTEGER,                                        -- Thời lượng giây (chỉ có khi nguon='android')
  outcome             TEXT NOT NULL CHECK (outcome IN (
                        'nghe',
                        'khong_nghe',
                        'thue_bao',
                        'sai_so',
                        'hen_goi_lai',
                        'tu_choi'
                      )),
  content             TEXT,                                           -- Nội dung ghi chú (tối đa 500 ký tự, máy chủ tự xoá SĐT nếu gõ nhầm)
  next_call_at        TEXT,                                           -- Giờ hẹn gọi lại ISO-8601 UTC (khi outcome='hen_goi_lai' hoặc đặt lịch hẹn)
  order_id            TEXT,                                           -- Mã đơn Pancake phát sinh từ cuộc gọi (tuỳ chọn)
  client_recorded_at  TEXT,                                           -- Giờ bấm Lưu trên máy khi mất mạng (chỉ nhận nếu lệch <= 2 giờ)
  is_late_sync        INTEGER NOT NULL DEFAULT 0,                     -- 1 nếu gửi bù sau khi có mạng lại (lệch > 2 phút và <= 2 giờ)
  created_at          TEXT NOT NULL,                                  -- GIỜ MÁY CHỦ đóng dấu lúc nhận (không cho trình duyệt/app ghi đè giờ chuẩn)
  edited_at           TEXT,                                           -- Lần sửa cuối (chỉ cho sửa trong 10 phút đầu hoặc chủ hệ thống)
  deleted_at          TEXT,                                           -- Xoá mềm (hoàn tác trong 90 giây / xoá trong 10 phút / chủ hệ thống)
  pancake_note_status TEXT CHECK (pancake_note_status IN ('cho', 'bo_qua', 'da_ghi', 'loi')),
  pancake_note_tries  INTEGER NOT NULL DEFAULT 0,
  pancake_note_at     INTEGER,                                        -- Epoch ms lần gửi gần nhất lên Pancake
  pancake_note_error  TEXT                                            -- Lỗi cuối (nếu quá 5 lần thử -> hiện ở trang quản trị)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_call_logs_user_client
  ON call_logs(user_id, client_log_id)
  WHERE client_log_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_call_logs_user_created
  ON call_logs(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_call_logs_pos_customer_created
  ON call_logs(pos_id, customer_id, created_at DESC)
  WHERE customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_call_logs_pos_phone_created
  ON call_logs(pos_id, phone, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_call_logs_pancake_queue
  ON call_logs(pancake_note_status, created_at)
  WHERE deleted_at IS NULL AND pancake_note_status = 'cho';
```

### 1.2 Hợp đồng các đường API máy chủ (`app/api/calls/log*` — route mỏng, 0 SQL trong route)

| Đường | Quyền & Kiểm soát | Hành vi chi tiết |
|---|---|---|
| `POST /api/calls/log` | Đăng nhập + `canView(user, 'calls')` hoặc thuộc bộ phận `cskh` + `allowedPos(user).includes(posId)` + chống bấm liên tục `3 giây/lần` + chống trùng cùng `(user_id, pos_id, phone)` dưới `60 giây` (trừ khi trùng `client_log_id` thì trả bản cũ idempotent `200`). | Nhận `{ clientLogId, customerRef \| (posId, phone), kenh, outcome, content, nextCallAt?, orderId?, clientRecordedAt?, nguon? }`. Máy chủ tự giải mã `customerRef`, điền `customer_id`, `pos_user_id`, `employee_code`, đóng dấu `created_at = new Date().toISOString()`. Nếu `customer_id` có sẵn và POS đang bật công tắc ghi ngược thì đặt `pancake_note_status = 'cho'`, ngược lại `'bo_qua'`. Ghi nhật ký `audit({ action: 'call.log.create', target: 'customer:<pos>:<cid>', detail: '... sdt=090•••xxxx outcome=...' })`. |
| `PATCH /api/calls/log/:id` | Chỉ chính người tạo (`row.user_id === user.userId`) trong **10 phút đầu** kể từ `created_at`, hoặc **Chủ hệ thống (`owner`)**. Không sửa được `created_at`, `user_id`, `phone`, `pos_id`. | Cập nhật `outcome`, `kenh`, `content`, `next_call_at`, `order_id`, đóng dấu `edited_at`. Nếu bản ghi còn nằm trong cửa sổ chờ **90 giây** (`pancake_note_status = 'cho'`) thì nội dung mới sẽ được dùng khi đẩy lên Pancake. Ghi `audit({ action: 'call.log.update', ... })`. |
| `DELETE /api/calls/log/:id` | **Hoàn tác nhanh (90 giây)** hoặc xoá mềm trong **10 phút đầu** bởi chính người tạo, hoặc bất kỳ lúc nào bởi **Chủ hệ thống (`owner`)**. | Đặt `deleted_at = nowIso`. Nếu `pancake_note_status = 'cho'` (chưa qua 90 giây nên chưa đẩy sang Pancake) thì chuyển `pancake_note_status = 'bo_qua'` để **không gửi ghi chú lên Pancake** (không bao giờ sửa/xoá ghi chú đã có trên Pancake). Ghi `audit({ action: 'call.log.undo' \| 'call.log.delete', ... })`. |
| `GET /api/calls/log` | Kiểm `allowedPos` + quyền trang `calls` (hoặc `canAccessCustomer` khi xem dòng thời gian 1 khách trên app qua `customerRef`). | Trả danh sách cuộc gọi của 1 khách hoặc 1 nhân viên theo khoảng ngày; với app/vai trò không xem đủ số thì `phone` luôn ở dạng che giữa `090•••1234`. |

### 1.3 Hàng chờ ghi ngược Pancake (`[Web · mã NV]`) & chống đếm trùng 100%

1. **Định dạng ghi chú đẩy sang Pancake (`POST /shops/{SHOP_ID}/customers/{CUSTOMER_ID}/create_note`):**
   ```text
   [Web · <mã NV>] <Nhãn kết quả> (<Sim|Zalo>): <nội dung đã lọc SĐT>
   ```
   Ví dụ:
   - `[Web · NV160] Hẹn gọi lại (Sim): Khách hẹn 15h chiều tư vấn thêm phân bón lá`
   - `[Web · NV160] Không nghe máy (Zalo)` (khi không gõ thêm nội dung)
   - Tuyệt đối không đưa số điện thoại vào `message`.

2. **Độ trễ an toàn 90 giây & thử lại tối đa 5 lần:**
   - Bộ lập lịch trên PC quét các dòng `deleted_at IS NULL AND pancake_note_status = 'cho' AND created_at <= now - 90s` và `customer_id IS NOT NULL`.
   - Kiểm công tắc theo từng POS trong `app_settings`: `pancake_call_writeback:<posId>` (mặc định **TẮT** `'0'`; chủ hệ thống bật thử từng POS một).
   - Thành công: `pancake_note_status = 'da_ghi'`, `pancake_note_at = Date.now()`.
   - Lỗi mạng / Pancake trả 5xx: tăng `pancake_note_tries` (backoff theo mũ: 1p, 3p, 10p, 30p, 60p); chạm `5` lần thì `pancake_note_status = 'loi'` để hiện cảnh báo trên trang quản trị, không treo luồng đồng bộ chính.

3. **Chống đếm trùng trong `lib/reports/calls-rules.ts` (thay đổi duy nhất được phép ở luật cũ):**
   - Khi đọc `customer_notes` từ Pancake vào `calls-report.ts` / `calls-history.ts`, bỏ qua mọi ghi chú có `message.trimStart().startsWith('[Web')`:
     ```ts
     export const laGhiChuTuWeb = (text: string | null | undefined): boolean =>
       /^\s*\[Web\b/i.test(text ?? '');
     ```
   - Kết quả: ghi chú Pancake gõ tay cũ **giữ nguyên 100% con số lịch sử**, còn cuộc gọi ghi từ Web/App chỉ tính 1 lần ở nguồn `call_logs`, không bao giờ cộng nhầm cho tài khoản giữ API key Pancake.

### 1.4 Đồng bộ từ App iPhone (`Q1` — nối với `LocalLoggedCall` đã lưu bền trên máy)

- Trên iPhone (`CskhHubView.swift`), mỗi `LocalLoggedCall` đã có `id` cố định (`clientLogId`), `customerRef`, `posId`, `channel` (`sim`/`zalo`), `outcome`, `note`, `callbackAt`, `createdAt`, thêm trạng thái `syncState: .pending | .synced(serverId) | .failed(reason)`.
- Khi bấm **Lưu**:
  1. Ghi bền vào kho máy ngay lập tức (0 mất dữ liệu khi tắt app hay rớt mạng).
  2. Gửi `POST /api/calls/log` kèm `clientLogId` và `nguon: "ios"`. Nhận `200` -> đánh dấu `.synced(serverId)`, thanh "Hoàn tác (10 giây)" gọi `DELETE /api/calls/log/:serverId`.
  3. Nếu đang mất mạng -> giữ `.pending`, tự đẩy bù tuần tự ngay khi `NWPathMonitor` báo có mạng lại (nếu quá 2 giờ thì báo rõ trên dòng để nhân viên kiểm lại, không âm thầm bỏ rơi).

---

## 2. N7 — Đề xuất Migration `drizzle/0062_customer_holder_overrides.sql` (Chuyển người cầm khách tách khỏi bảng Pancake)

Trong bản sửa lần 4, `lib/reports/call-access.ts` đã **bỏ hoàn toàn** mọi lệnh `UPDATE pos_customers` và `INSERT INTO pos_customers ('local-...')`, đồng thời viết sẵn nhánh đọc/ghi trực tiếp vào bảng `customer_holder_overrides` ngay khi bảng này tồn tại trong SQLite:

```sql
-- 0062_customer_holder_overrides.sql (CHỜ DUYỆT — chưa tự thêm vào thư mục drizzle/)
CREATE TABLE IF NOT EXISTS customer_holder_overrides (
  pos_id                 TEXT NOT NULL,
  customer_id            TEXT NOT NULL,
  holder_pos_user_id     TEXT NOT NULL,
  holder_user_id         TEXT NOT NULL,
  previous_pos_user_id   TEXT,
  transferred_by_user_id TEXT NOT NULL,
  reason                 TEXT NOT NULL,
  updated_at             TEXT NOT NULL,
  PRIMARY KEY (pos_id, customer_id)
);

CREATE INDEX IF NOT EXISTS idx_customer_holder_overrides_holder
  ON customer_holder_overrides(holder_pos_user_id);
```

- **Lợi ích:** Khi luồng đồng bộ Pancake chạy `INSERT INTO pos_customers ... ON CONFLICT(id) DO UPDATE SET assigned_user_id=excluded.assigned_user_id`, bảng `customer_holder_overrides` không bị đụng tới nên quyết định chuyển khách trên hệ thống **không bao giờ bị Pancake ghi đè mất**, và không tạo thêm bất kỳ dòng khách giả nào làm lệch báo cáo.

---

## 3. N2 — Đề xuất Migration `drizzle/0063_raw_orders_tracking_code.sql` (Cột riêng & chỉ mục cho mã vận đơn)

Hiện tại trong lần 4, `lib/reports/customer-find.ts` đã khoá chặt chỉ cho tra mã vận đơn khi chuỗi có **cả chữ cái `[A-Z]` lẫn chữ số `[0-9]`** (`isTrackingCodeCandidateQuery`), loại bỏ hoàn toàn trường hợp gõ tên không dấu viết liền (`nguyenvanthao`) hoặc gõ số điện thoại làm quét JSON.

Để tra mã vận đơn thật (`SPXVN...`, `VTP...`, `GHN...`) đạt tốc độ `< 2 ms` bằng B-tree thay vì đọc `raw_pos_order_json`, đề xuất duyệt thêm cột `tracking_code` có chỉ mục riêng (partial index chỉ đánh trên đơn có mã vận đơn nên rất nhẹ RAM/đĩa):

```sql
-- 0063_raw_orders_tracking_code.sql (CHỜ DUYỆT — chưa tự thêm vào thư mục drizzle/)
ALTER TABLE raw_pos_orders ADD COLUMN tracking_code TEXT;

CREATE INDEX IF NOT EXISTS idx_raw_orders_pos_tracking
  ON raw_pos_orders(pos_id, tracking_code)
  WHERE tracking_code IS NOT NULL;
```

- **Kế hoạch điền nền (backfill) không khoá DB trên PC:**
  1. Ở luồng đồng bộ đơn Pancake (`lib/pancake/orders-sync.ts`), trích sẵn `UPPER(TRIM(order.partner?.extend_code)) || null` ghi vào cột `tracking_code`.
  2. Chạy script nền trên PC điền lùi theo từng lô `2.000` đơn (`WHERE first_sent_at IS NOT NULL AND tracking_code IS NULL LIMIT 2000`) ngoài giờ cao điểm cho các đơn 120 ngày gần nhất.
  3. Sau khi điền xong, bước 3b trong `lib/reports/customer-find.ts` đổi sang `WHERE o.pos_id IN (...) AND o.tracking_code LIKE 'SPXVN...'` đi thẳng vào `idx_raw_orders_pos_tracking`, không cần nối `raw_pos_order_json`.
