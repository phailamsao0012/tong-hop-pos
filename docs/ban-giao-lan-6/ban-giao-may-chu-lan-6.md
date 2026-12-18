# Bàn giao sửa nhánh máy chủ — Lần 6 (`codex/server-ios-lan-6`, 18/12/2026)

- **Nhánh nộp:** `codex/server-ios-lan-6` (tách trên nền nhánh máy chủ số ảo `claude/demo-cho-app` `2c65ad21` / `1576dcb9`, **`0` tệp `ios/**`**, **`0` thay đổi ở `drizzle/**`, `wrangler*`, `.github/**`**).
- **Công tắc `goi_cap_quyen_v1`:** Giữ nguyên **mặc định TẮT (`false`)** tại `lib/reports/call-access.ts`.

---

## 1. Chi tiết các mục đã sửa trong Lần 6 (`B3b`, `B4`)

### 1.1 `B3b` — Chặn tuyệt đối nguy cơ thu hồi / tra ngược nhầm khách khi trùng đầu & đuôi SĐT
- **Tệp sửa:** `lib/reports/call-access.ts` (`resolveCustomerForStoredGrant`), `tests/ios-lan-6-server.test.ts`.
- **Nguyên nhân ở bản lần 5:** Nhánh dự phòng `LIKE '098%4321'` trong `resolveCustomerForStoredGrant` có dòng `if (candidates.results.length === 1) return candidates.results[0]`, dẫn tới trường hợp mã HMAC (`safeCustomerGrantKeyId`) không khớp nhưng chỉ có 1 khách trùng đầu/đuôi SĐT vẫn trả nhầm khách đó.
- **Cách sửa:**
  - Bỏ hoàn toàn nhánh trả khách khi `candidates.results.length === 1`.
  - Mọi nhánh tra ngược của quyền gọi có khoá băm `cid_<hmac>` (cả nhánh giải mã `customerIdRef` lẫn nhánh dự phòng `LIKE` theo đầu/đuôi số cho bản ghi cũ) **chỉ chấp nhận khách khi mã HMAC `safeCustomerGrantKeyId(posId, cand.customer_id)` khớp tuyệt đối** với khoá đã lưu.
  - Khi có 1 hoặc 2 khách cùng đầu/đuôi số (`0981114321`, `0982224321` → cùng `098•••4321`) nhưng mã HMAC không khớp: trả `null`, không lộ `customerRef` của người khác và chặn `403` nếu trưởng nhóm team khác gọi thu hồi.

### 1.2 `B4` — 4 điểm làm gọn và đính chính tài liệu mã hoá
1. **`lib/reports/app-s2-s3.ts` (dòng 425):** Bỏ nhánh dự phòng lấy `maskedItems.length` khi tổng cuộc gọi kiểu `cuoc` bằng `0`. Nay `totalCalls` luôn lấy đúng tổng `cuoc` (`0` khi `cuoc === 0`), khớp 100% với tab CSKH.
2. **`lib/reports/call-access.ts` (`grantCustomerCallPermission`):** Bỏ việc lưu `customerRef` vào mọi bản ghi quyền gọi `StoredCallGrant` trong `app_settings`. Chỉ lưu `customerIdRef` khi `customer_id` có định dạng giống SĐT bị băm thành `cid_<hmac>` (`safeStoredCustomerId !== customerId`); mã khách UUID/chuỗi thường không lưu cả `customerRef` lẫn `customerIdRef`.
3. **`lib/reports/call-access.ts` (`listCallDelegationState`, `grantCustomerCallPermission`, `revokeCustomerCallPermission`):** Tách kiểu trả về `PublicCallGrant` qua `toPublicCallGrant()`, loại bỏ hoàn toàn trường nội bộ `customerIdRef` khỏi mọi phản hồi JSON trả ra ứng dụng.
4. **Đính chính mô tả cơ chế mật mã (đính chính bàn giao lần 5):**
   - Khoá bản ghi `safeCustomerGrantKeyId` (`cid_<24hex>`) dùng **HMAC-SHA256** một chiều (không giải ngược được, dẫn xuất từ `AUTH_SECRET`).
   - Trường nội bộ `customerIdRef` (và `phoneRef` nói chung trong `lib/auth/phone-privacy.ts`) dùng **AES-256-GCM** (mã hoá xác thực hai chiều, giải ngược được trên máy chủ bằng khoá con `"phone-ref"` dẫn xuất HKDF/SHA-256 từ `AUTH_SECRET`, không tạo khoá bí mật mới). Nhờ AES-256-GCM giải ngược được mã gốc kết hợp đối chiếu lại HMAC-SHA256, cấp trên luôn tìm lại đúng khách để liệt kê và thu hồi quyền mà không lưu SĐT thô trong `app_settings`.

---

## 2. Kết quả chạy đủ 6 cổng kiểm máy chủ

- `oxlint` trên các tệp sửa/mới: **`Found 0 warnings and 0 errors`**
- `pnpm typecheck`: **Đạt (`0` lỗi)**
- `pnpm lint`: **`Found 0 warnings and 1163 errors`** *(bằng đúng nền: `1163`, không tăng lỗi hay cảnh báo)*
- `TZ=UTC pnpm test`: **Đạt 100% toàn bộ bộ test (gồm bài test mới `tests/ios-lan-6-server.test.ts` cho `B3b` & `B4`)**
- `pnpm build` / `pnpm build:pc` / `pnpm build:chat`: **Đạt cả 3**
- Vệ sinh repo công khai: **`0`** SĐT thật, **`0`** tên khách thật, **`0`** khoá bí mật, **`0`** đường dẫn máy cá nhân.
