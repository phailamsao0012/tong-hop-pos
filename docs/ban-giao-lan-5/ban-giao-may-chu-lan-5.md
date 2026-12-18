# Bàn giao sửa nhánh máy chủ — Lần 5 (`codex/server-ios-lan-5`, 17/12/2026)

- **Nhánh nộp:** `codex/server-ios-lan-5` (trên nền `1576dcb9`, kế thừa nguyên vẹn `codex/server-ios-lan-4` `646a5935`, `0` tệp `ios/**`, `0` thay đổi trong `drizzle/**`, `wrangler*.json*`, `.github/workflows/**`).
- **Tài liệu thiết kế & đề xuất migration (`M1`, `N7`, `N2`):** Giữ tại [`../ban-giao-lan-4/thiet-ke-m1-call-logs.md`](../ban-giao-lan-4/thiet-ke-m1-call-logs.md) (đang chờ anh Vũ duyệt theo mục `C1` của `viec-sua-lan-5.md`, chưa tự thêm migration và chưa code runtime `M1`).
- **Trạng thái công tắc `goi_cap_quyen_v1`:** Mặc định **TẮT** (`false` / trả `404`).

---

## 1. Bảng tự chấm trung thực (Mục B — Máy chủ Lần 5)

| Mã | Hạng mục theo `viec-sua-lan-5.md` | Tệp sửa chính | Tự chấm | Bằng chứng kiểm chứng |
|---|---|---|---|---|
| **B1** | Ô `"lý do"` chuyển khách (`transferCustomerHolder`) chưa chặn số điện thoại | `lib/reports/call-access.ts` (`containsRawPhoneInText`, `maskPhonesIn`) | **Đạt** | Chặn `400` ngay khi lý do chứa SĐT (viết liền `090...`, tách dấu cách `090 000 ...`, dấu chấm `+84.900...`, dấu ngoặc `(098) ...`) và bọc thêm `maskPhonesIn` hai lớp trước khi lưu/gửi. Bài test `tests/ios-lan-5-server.test.ts` kiểm đủ cả bị chặn (`400`, `0` dòng ghi DB, `0` tin chat) và được phép (`200`). |
| **B2** | Băm mã khách (`safeCustomerGrantKeyId`) không có khoá bí mật | `lib/auth/phone-privacy.ts` (`hmacCustomerKey`), `lib/reports/call-access.ts` | **Đạt** | Đổi từ SHA-256 chuỗi cố định sang **HMAC-SHA256** dẫn xuất trực tiếp từ `AUTH_SECRET` (cùng hàm dẫn xuất khoá với `phoneRef`, `0` khoá bí mật mới). Bài test chứng minh đổi `AUTH_SECRET` cho ra mã `cid_<24hex>` hoàn toàn khác. |
| **B3.1** | `customer-find.ts` (~dòng 422): `canAccessCustomer` chạy trong vòng lặp kết quả tìm khách, mỗi dòng đọc lại công tắc | `lib/reports/customer-find.ts` | **Đạt** | Đọc `isCallDelegationEnabled(db)` và phạm vi nhân viên đúng **1 lần** ngoài vòng lặp rồi truyền `flagOn` + `scopedIds` vào `canAccessCustomer`. Bài test gắn spy `Proxy` xác nhận 6 kết quả tìm khách chỉ đọc công tắc `goi_cap_quyen_v1` đúng **1 lần**. |
| **B3.2** | `listCallDelegationState` và `revoke` tra khách bằng mã đã băm thì không ra khách: cấp trên không thu lại được quyền | `lib/reports/call-access.ts` (`resolveCustomerForStoredGrant`) | **Đạt** | Lưu kèm `customerRef` / `customerIdRef` mã hoá AES-GCM (`phoneRef` với `AUTH_SECRET`, `0` SĐT thô trong `app_settings`) + nhánh dự phòng khớp đầu/đuôi SĐT che & kiểm HMAC cho bản ghi cũ. Bài test xác nhận Leader thu hồi quyền gọi trên khách có `customer_id` giống SĐT trả `200` (cả bản ghi mới lẫn bản ghi cũ), người lạ bị chặn `403`, và `listCallDelegationState` luôn trả `customerRef` hợp lệ. |
| **D1 (phía máy chủ)** | Đồng bộ cách đếm tổng cuộc gọi trên `/api/app/cuoc-goi-nv` với `/api/reports/calls` | `lib/reports/app-s2-s3.ts` | **Đạt** | `loadScopedStaffCallsS7` trả `summary.totalCalls` theo đúng số cuộc sau gộp 30 phút (`cuoc` của `calls-rules.ts`), khớp 100% với bảng CSKH cùng người, cùng kỳ. |
| **Q8 #8, #9, #13 & D2 (phía máy chủ app)** | Đồng bộ số đơn tạo, giờ đơn gần nhất, số tiền đơn gần nhất & tổng chi tiêu đã giao trên `/api/app/khach-tim`, `/api/app/khach-the` | `lib/reports/customer-find.ts` | **Đạt** | Chỉ sửa trên 2 đường riêng của app (`khach-tim`, `khach-the`, không đụng route web): đếm đơn tạo từ `raw_pos_orders` (`status_code <> 7`), `totalNet` chỉ cộng đơn đã giao `[3, 16]`, ưu tiên `created_at` mới nhất và trả kèm `lastOrderNet`. |
| **C1 (`M1`)** | Lưu cuộc gọi lên web (`call_logs`) + ghi ngược Pancake | `../ban-giao-lan-4/thiet-ke-m1-call-logs.md` | **Chờ duyệt thiết kế (chưa code)** | Đúng chỉ dẫn mục `C1` dòng 46 `viec-sua-lan-5.md`: *"Chưa có duyệt thì chưa code."* |

---

## 2. Đối chiếu kết quả lệnh TRƯỚC và SAU trên máy chủ

- **B1 (`transferCustomerHolder` với lý do chứa SĐT):**
  - *Trước (`646a5935`):* `reason: "Gọi số 0900008181 giúp mình"` được chấp nhận `200` và ghi thẳng chuỗi chứa SĐT vào bảng override / `app_settings` / thông báo.
  - *Sau:* Trả ngay `400 {"error":"Lý do chuyển khách không được chứa số điện thoại."}`, `0` bản ghi override được tạo, `0` tin chat gửi đi.
- **B2 (`safeCustomerGrantKeyId`):**
  - *Trước (`646a5935`):* `SHA-256("megatech-cid:pos:0900008383")` cố định không khoá.
  - *Sau:* `HMAC-SHA256(key = SHA256(AUTH_SECRET + ":customer-grant-id"), data = "pos:0900008383")` — dùng chung `AUTH_SECRET` với `phoneRef`, không thể dò ngược dải số điện thoại Việt Nam khi không có khoá bí mật.
- **B3 (`findCustomersAndOrders` + `listCallDelegationState` / `revokeCustomerCallPermission`):**
  - *Trước (`646a5935`):* Tìm ra `N` khách thì đọc `app_settings` ít nhất `N..2N` lần; khi `customer_id` bị băm `cid_...` thì `lookupRawCustomerRow` trả `null` khiến Leader bấm thu hồi bị chặn `403`.
  - *Sau:* `findCustomersAndOrders` đọc công tắc đúng `1` lần cho cả danh sách; `listCallDelegationState` trả đầy đủ `customerRef` và Leader thu hồi trả `200` trong khi toàn bảng `app_settings` vẫn có `0` SĐT thô.

---

## 3. Kết quả chạy đủ 6 lệnh kiểm tra máy chủ (`typecheck`, `test`, `lint`, `build`, `build:pc`, `build:chat`)

```text
# 1. Kiểm oxlint trên toàn bộ tệp sửa & tệp mới của Lần 5:
$ pnpm exec oxlint lib/auth/phone-privacy.ts lib/reports/call-access.ts lib/reports/customer-find.ts lib/reports/app-s2-s3.ts tests/ios-lan-5-server.test.ts
Found 0 warnings and 0 errors.

# 2. pnpm typecheck:
$ pnpm typecheck
$ tsc --noEmit
(exit code 0 — 0 lỗi kiểu dữ liệu)

# 3. pnpm lint (không tăng so với nền 1576dcb9 = 1163 errors):
$ pnpm lint
Found 0 warnings and 1163 errors.

# 4. pnpm build:
$ pnpm build
Build complete. Run `vinext start` to start the production server.

# 5. pnpm build:pc:
$ pnpm build:pc
dist/pc/server.js  29.32 kB │ gzip: 10.96 kB
✓ built in 353ms

# 6. pnpm build:chat:
$ pnpm build:chat
dist/chat/server.js  114.43 kB │ gzip: 34.38 kB
✓ built in 118ms

# 7. TZ=UTC pnpm test:
$ TZ=UTC pnpm test
$ tsx --import ./tests/support/register.mjs --test tests/*.test.ts tests/arch/*.test.ts
ℹ tests 1354
ℹ suites 0
ℹ pass 1354
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1870753.872375
```
