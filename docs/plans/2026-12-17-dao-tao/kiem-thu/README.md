# Bộ kiểm thử nghiệm thu web đào tạo

Dùng để kiểm bản nộp theo [plan.md](../plan.md) mục 9. Toàn bộ dữ liệu ở đây là **giả**.

| File | Dùng để |
|---|---|
| `hr-gia.sql` | 11 nhân viên giả (mã `TNV001`–`TNV011`) + phòng ban, chức danh, cấp giả |
| `ca-xac-minh.json` | 24 ca đối chiếu cho API `POST /api/dao-tao/xac-minh` + danh sách chức vụ mong đợi |
| `ky-vector.json` | 3 vector chữ ký HMAC; hàm ký 2 phía phải ra đúng `chuKy` |
| `tao-sheet-gia.mjs` → `sheet-gia.json` | Nội dung sheet giả (52 câu hỏi dùng được, 2 câu tắt, 3 câu lỗi) |
| `chay.mjs` | Chạy ca A (web tổng) và ca B (web đào tạo), in Đạt / Chưa đạt / Kiểm tay |

## Chạy

1. **Web tổng thử** (gốc repo, nhánh `codex/dao-tao`):
   ```
   pnpm build && pnpm build:pc
   node <mkdb> drizzle ./thu.sqlite          # tạo CSDL trống từ drizzle/*.sql
   sqlite3 ./thu.sqlite < docs/plans/2026-12-17-dao-tao/kiem-thu/hr-gia.sql
   cd dist/pc && THP_DB=../../thu.sqlite THP_VARS=<file có DEMO_MODE=1, AUTH_SECRET, DAO_TAO_KEY> PORT=5199 node server.js
   ```
2. **Web đào tạo thử**: `cd dao-tao && pnpm dev --port 5296`, file `.dev.vars` có `CHE_DO_THU=1`, `WEB_TONG_URL=http://127.0.0.1:5199`, `DAO_TAO_KEY` (cùng khoá trên), `SHEET_KEY`, `SESSION_SECRET`, `QUAN_LY_MA_NV=TNV005` và các biến mặc định ở plan mục 4.5. CSDL D1 cục bộ phải **trống** trước mỗi lần chạy (`rm -rf .wrangler/state`).
3. **Chạy bộ kiểm thử**:
   ```
   node docs/plans/2026-12-17-dao-tao/kiem-thu/chay.mjs --web-tong http://127.0.0.1:5199 --dao-tao http://127.0.0.1:5296 --key <DAO_TAO_KEY> --sheet-key <SHEET_KEY> [--anh]
   ```
   `--chi a` chỉ chạy phần web tổng, `--chi b` chỉ phần web đào tạo. `--anh` đo màn 360px (cần Playwright).
   Ca A12 khoá mã `TNV011` 15 phút: chạy lại phần A thì chờ hết 15 phút hoặc khởi động lại web tổng thử.

Kết quả **Đạt** khi dòng cuối ghi `0 chưa đạt`. Các dòng "KIỂM TAY" (A10-503, B3, B30-ten, B31) Claude kiểm bằng tay khi nghiệm thu.
