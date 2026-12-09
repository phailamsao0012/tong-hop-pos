# Nhanh như Pancake (kỹ thuật)

Anh Vũ duyệt 09/12/2026: "ok plan nhanh như pancake, build và lên web thật" và "nạp khách cũ chạy đêm".
Plan cho anh: Artifact DWQ8HGEiDu188JAKvgxSHe. Nền: 4ee3fca7 (claude/toc-do-buoc-1). Không đổi con số hay cách tính.

## Đợt A (nhánh `claude/nhanh-a`, lên trong ngày, ngoài mốc ảnh Zalo)

| Việc | Làm gì | Xong khi | Kiểm |
|---|---|---|---|
| A1 | Số "lần cuối" trong trình duyệt (`app/use-api.ts`, đã có từ trước): hạn còn 24 giờ (trước 7 ngày); không lưu API nhân sự / lương / tài khoản; khoá theo URL + mã người dùng; xoá khi đăng xuất (đã có). | Mở lại trang hiện số cũ kèm "Đang hiện số lúc HH:MM · đang lấy số mới nhất…", rồi thay số mới | `tests/nhanh-a.test.ts` (luật lưu) |
| A2 | Làm nóng sau đồng bộ cho Tổng quan, Điều hành, Marketing, Khách hàng, Tổng quan Sale / CSKH: chạy đúng route với phiên người vừa xem (trong bộ nhớ tiến trình, 30 phút), trên làn nặng, ngân sách thời gian; khoá cache gồm `cacheScopeFor`. | Người mở sau lượt đồng bộ trúng cache | `tests/report-warm.test.ts` |
| A4 | Tự làm mới chỉ khi tab đang hiện; hiện lại sau khi ẩn thì tải một lần. Gộp lượt `/api/reports/overview` trùng URL trong trình duyệt. | Tab ẩn 0 lượt gọi | test luật gộp |
| A5 | Nạp khách cũ (vòng duyệt / nạp lịch sử khách) chỉ chạy 22h30–05h30 giờ VN; đồng bộ đơn mới chạy cả ngày. Giờ cấu hình ở một hằng số. | Ban ngày 0 lượt nạp khách cũ | test theo giờ |
| A6 | PC ghi log câu D1 từ 1 giây (chờ + chạy): nguồn (đường dẫn / cron / alarm), luồng, ms, 200 ký tự SQL; không ghi giá trị bind. | Log có đủ trường | `tests/nhanh-a.test.ts` |

## Đợt B (nhánh `claude/nhanh-b` trên A, chạy đêm, báo Đầu não trước khi chạy trên DB thật)

Nhánh `claude/nhanh-b` nằm trên `claude/nhanh-a5` (A + A5). Không đổi số liệu hay cách tính: chỉ đổi chỗ cất JSON gốc đơn.

### Mã
- Bảng mới `raw_pos_order_json (id PK, raw_json)`: `drizzle/0058_raw_order_json.sql`, PC tạo lúc khởi động (`pc/server.ts`, `RAW_JSON_TABLE_SQL`).
- Đọc: `lib/pancake/raw-json.ts` lấy bảng mới trước, cột cũ sau (`rawJsonOf`, `rawJsonJoin`, `hasRawJsonOf`). Nhờ vậy bản mới chạy đúng cả trước, trong và sau đêm chuyển. Các chỗ đọc đã sửa:
  - `lib/bot/advisor.ts` (ghi chú đơn);
  - `lib/reports/return-reasons.ts`;
  - `lib/reports/van-don-carriers.ts`;
  - `lib/reports/customer-report.ts`;
  - `lib/pancake/raw-order-detail.ts` + `app/api/raw/orders/detail/route.ts`;
  - `lib/pancake/raw-orders.ts` (nhóm "thiếu dữ liệu", cột có JSON).
- Ghi (`lib/pancake/sync.ts`):
  - Đơn mới: cột cũ để NULL, JSON vào bảng mới.
  - Đơn có sẵn: đổi JSON vẫn tính là đơn đổi (cập nhật `fetched_at` như trước) và ghi bảng mới. Nếu cột cũ còn JSON thì làm rỗng luôn trong cùng câu UPDATE.
  - JSON không đổi thì không ghi gì. Ban ngày không có lượt ghi chuyển dữ liệu nào.
- Test: `tests/nhanh-b.test.ts`, `tests/sync-g2.test.ts` (so JSON theo cách web đọc), `tests/tach-raw-json.test.ts` (chạy đủ các bước script trên DB file ảo).

### Script đêm `scripts/pc/tach-raw-json.ts`
Chạy theo thứ tự. Mỗi bước có giới hạn riêng; quá giờ thì dừng an toàn, chạy lại sẽ đi tiếp. Mặc định script từ chối DB thật, phải thêm `--db-that`.

| Bước | Web | Giới hạn | Ước thời gian (DB 8,7 GB, SATA) | Việc |
|---|---|---|---|---|
| sao lưu (làm TRƯỚC `chep`, một lần) | dừng ~1–3 phút | | chép file 8,7 GB | Dừng web, chép `thp.sqlite` (kèm -wal) sang `C:\thp\sao-luu\thp-truoc-tach-json-<ngày>.sqlite`, rồi bật lại web. Sau `chep` DB phình thêm cỡ bảng JSON (lần thật 09/12: 12,4 GB) nên không sao lưu lại. |
| `chep` | chạy | 90 phút | 15–30 phút | Ghi cỡ DB lúc bắt đầu vào file trạng thái. Chép JSON cột cũ sang bảng mới theo lô 2.000 dòng (`INSERT OR IGNORE`: bản sync vừa ghi luôn mới hơn). `--do-login` đo web, chậm thì dừng. Web giữ khoá ghi thì chờ tới 60 s, lô vẫn khoá thì thử lại tối đa 5 lần. |
| `doi-chieu` | chạy | 30 phút | 5–15 phút | Đếm số đơn còn JSON cột cũ mà thiếu ở bảng mới (phải 0). So từng dòng: cột cũ = bảng mới (phải 0). Băm sha256 200 mẫu. |
| `lam-rong` | chạy | 60 phút | 15–30 phút | Cần đối chiếu đạt trong 6 giờ và `--sao-luu <file>` (trong 12 giờ, cỡ ≥ 90% DB lúc bắt đầu `chep`; bản làm trước `chep` là đủ). Chỉ làm rỗng dòng mà bảng mới giữ đúng JSON đó. |
| `vacuum` | **dừng** | 40 phút + kiểm 15 phút | 15–20 phút (lần 8/12: 800 s) | Cần cột cũ rỗng hết. VACUUM chạy ở tiến trình con; quá giờ thì giết tiến trình con, DB giữ nguyên. Sau đó `quick_check` riêng bảng đơn (không kiểm cả DB, bài học 8/12) và so số dòng trước/sau. |

- Ổ đĩa: trước VACUUM, file DB to thêm khoảng 4 GB (bảng mới). VACUUM cần thêm chỗ bằng cỡ DB. Ổ C trống ~39 GB, đủ.
- Ước web dừng: 1–3 phút lúc sao lưu (một lần, trước `chep`), cộng 15–20 phút lúc VACUUM (tối đa 40 phút giới hạn). Nên làm sau 23h.
- Lần chạy thật 09/12/2026: DB 8,67 → 7,23 GB, đối chiếu đạt. Hai chỗ đã sửa sau lần này: `lam-rong` đòi sao lưu lần 2 (web dừng thêm 8 phút), `chep` gặp "database is locked" vì chờ khoá chỉ 10 s.
- Quay lại:
  - Trước bước `lam-rong`: chỉ cần chạy lại bản web cũ. Cột cũ vẫn đủ JSON, bảng mới để đó vô hại.
  - Sau bước `lam-rong`, nếu cần chạy bản web trước đợt B: chạy `--buoc tra-lai` (chép JSON về cột cũ, web vẫn chạy). Hoặc dừng web và chép đè bản sao lưu.
  - Bản web đợt B chạy đúng ở mọi trạng thái của DB, nên không bắt buộc quay lại mã.
- Thứ tự lên: lên bản web đợt B trước (đọc được cả 2 chỗ), rồi mới chạy script.

Ví dụ: `npx tsx scripts/pc/tach-raw-json.ts C:\thp\db\thp.sqlite --buoc chep --db-that --do-login http://127.0.0.1:8787/login`

Lệnh kiểm: `pnpm typecheck`, `pnpm test`, `pnpm lint` (≤ 1165), `pnpm build` + `pnpm build:pc`.
