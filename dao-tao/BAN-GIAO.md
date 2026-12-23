# Bàn giao: Web đào tạo Thú y 5 ngày (`daotao.posmegatech.com`)

Ngày bàn giao lần 1: 17/12/2026 (`638adf4d`, `05e0d762`) · Sửa lần 2: 18/12/2026 (`6976317a`, `40ffd2e5`) · Sửa lần 3: 18/12/2026 (commit mã nguồn `0c5a0bf5`) · Nhánh: `codex/dao-tao` (tách từ gốc `ff911508`).  
Toàn bộ ảnh chụp và dữ liệu kiểm thử trong tài liệu này đều là **dữ liệu giả** (`TNV001`–`TNV011`, `THỬ ALPHA`–`THỬ DELTA`).

---

## Gắn 56 bài học và câu hỏi đợt 3

Nhánh [`codex/dao-tao-bai-hoc`](https://github.com/phailamsao0012/tong-hop-pos/tree/codex/dao-tao-bai-hoc) tách từ `73300a06` rồi hợp nhất fast-forward `bbb30843`. Câu hỏi đợt 3 ở `245c20c8`. Bước 1 đến 6 lần lượt ở `9535c2aa`, `bf2c6989`, `19933d4b`, `63a59503`, `52f8cb7f` và `534ebf98`. [Commit bàn giao Bước 7](https://github.com/phailamsao0012/tong-hop-pos/commits/codex/dao-tao-bai-hoc/dao-tao/BAN-GIAO.md) chứa bộ kiểm, kết quả và ảnh. Mọi lần dựng và migration trong đợt này dùng dữ liệu cục bộ.

### Dựng và kiểm cục bộ

1. Từ gốc repo, chạy `git fetch origin claude/project-thread-lu0258` để tải các bản nguồn cho bộ đối chiếu. Lấy fixture cũ từ `ece4163c:docs/plans/2026-12-17-dao-tao/kiem-thu/` ra một thư mục tạm ngoài repo. Dùng README của fixture để dựng web tổng ở `127.0.0.1:5199` với `DEMO_MODE=1`, SQLite cục bộ và `hr-gia.sql`.
2. Dùng các biến thử trong `.dev.vars` hoặc tham số `--var` của Wrangler. Đặt `WEB_TONG_URL=http://127.0.0.1:5199`, `CHE_DO_THU=1`, `QUAN_LY_MA_NV=TNV005`. Dùng khoá tạm cho `DAO_TAO_KEY` (khớp web tổng thử), `SHEET_KEY`, `SESSION_SECRET` và `ADMIN_MAT_KHAU`. Giữ file biến thử ngoài git.
3. Dùng hai thư mục D1 mới và hai tiến trình Worker. Worker chính ở cổng 5296 với cấu hình mặc định `BAI_BAT_BUOC=0`, `BAI_AN=""`. Worker ca công tắc ở cổng 5298 với `BAI_BAT_BUOC=1`, `BAI_AN=SP09`. Chạy `pnpm gom` một lần trước khi bật hai Worker.
4. Nếu đã build web tổng trong cùng checkout, Wrangler có thể thấy `.wrangler/deploy/config.json` do web tổng sinh ra. Khi đó gọi Wrangler từ thư mục tạm với `--config` trỏ tới đường dẫn tuyệt đối của `dao-tao/wrangler.jsonc`.

```bash
# Chạy trong dao-tao/ nếu không có xung đột cấu hình Wrangler ở bước 4.
pnpm gom
pnpm exec wrangler d1 migrations apply DB --local --persist-to "$D1_THU"
pnpm exec wrangler d1 migrations apply DB --local --persist-to "$D1_THU_CO"
pnpm exec wrangler dev --local --config wrangler.jsonc --port 5296 --persist-to "$D1_THU"
# Cửa sổ khác, dùng cùng khoá thử.
pnpm exec wrangler dev --local --config wrangler.jsonc --port 5298 --persist-to "$D1_THU_CO" \
  --var BAI_BAT_BUOC:1 --var BAI_AN:SP09
```

Chạy `pnpm typecheck`, `pnpm test` và `pnpm build` trong `dao-tao/`. Typecheck, 29 ca Vitest và Worker dry-run đã qua. Lệnh build hiện dùng Wrangler dry-run. Chạy trước khi bật trình duyệt để việc gom lại không làm gián đoạn các trang đang tải.

```bash
# Biến SHEET_GIA trỏ tới sheet-gia.json và D1_THU_SQLITE trỏ tới file SQLite
# trong v3/d1/miniflare-D1DatabaseObject của Worker 5296, bỏ qua metadata.sqlite.
# Export SHEET_KEY, ADMIN_MAT_KHAU thử và PLAYWRIGHT_PATH nếu Playwright nằm ngoài repo.
node kiem-thu/gan-web.mjs
node kiem-thu/pham-vi.mjs

export PYTHONDONTWRITEBYTECODE=1
python3 slide/kiem/cau-hoi-lan-4.py
python3 slide/kiem/anh-that.py --thu-muc-anh public/hoc/anh-that
SLIDE_URL=http://127.0.0.1:5296/hoc/ node slide/kiem/trinh-duyet.cjs
SLIDE_URL=http://127.0.0.1:5296/hoc/ node slide/kiem/anh-hien.cjs

# Chạy bộ kiểm cũ trên một Worker và D1 cục bộ riêng, còn trống.
# REPO trỏ đến gốc checkout và FIXTURE_CU trỏ tới thư mục fixture đã trích.
node kiem-thu/chay-cu.mjs "$FIXTURE_CU" --repo "$REPO" --anh \
  --web-tong http://127.0.0.1:5199 --dao-tao http://127.0.0.1:5296 \
  --key "$DAO_TAO_KEY" --sheet-key "$SHEET_KEY"
```

`anh-that.py` dùng Pillow. Các bài kiểm trình duyệt dùng Playwright và Chrome. Lượt C6 cuối dùng bundle dry-run và cùng cấu hình Assets trên Miniflare trực tiếp sau khi proxy Wrangler cục bộ làm rớt một lần gửi câu. Bản xem rời lưu và mở lại slide 3 của SP05 bằng localStorage, không gọi API. `chay-cu.mjs` mở Chrome đã cài và phân biệt dãy chữ số sau dấu thập phân với số điện thoại. Bản `chay.mjs` gốc nhận nhầm hằng số shader trong thư viện model-viewer. Không thay thư viện.

### Kết quả B1–B23

| Ca | Kết quả cục bộ |
| --- | --- |
| B1 | Đạt. Mở bài khi chưa đăng nhập trả 302 về `/dang-nhap`. |
| B2 | Đạt. JSON bài khi chưa đăng nhập trả 401. |
| B3 | Đạt. 56/56 mảng slide được phục vụ khớp dữ liệu nguồn. JSON lọc trường đáp án, cặp ghép và giải thích. Đề trả từ API bắt đầu cũng không chứa các trường này. |
| B4 | Đạt. Rời L01 ở slide 4, mở lại đúng slide trên phiên trình duyệt khác. |
| B5 | Đạt. 4/5 hiện **Đã qua bài** và có `qua_luc`. Ngắt mạng khi gửi câu vẫn giữ câu đang làm và gửi lại được. |
| B6 | Đạt. 3/5 hiện **Chưa qua bài**, tăng một lần làm. |
| B7 | Đạt. Làm lại 2/5 giữ điểm cao 4/5 và ngày qua đầu tiên. Hai lần nộp đồng thời cùng đề chỉ tính một lần. |
| B8 | Đạt. Gửi lại câu trả 409, giữ kết quả chấm đầu. |
| B9 | Đạt. Người khác nộp lần làm trả 404. |
| B10 | Đạt. Mã câu ngoài đề trả 400. |
| B11 | Đạt. N1 và SP09 chưa có bài kiểm tra, tổng chấm điểm là 54. Ôn tập không tăng điểm hay số lần làm. |
| B12 | Đạt. Cấu hình 0 giữ luật mở Ngày 2. Bộ kiểm cũ 64 đạt, 0 chưa đạt ở các ca tự động. |
| B13 | Đạt. Cấu hình 1 giữ Ngày 2 khoá dù đã xem và ôn nhanh đủ Ngày 1 nếu còn bài bắt buộc. |
| B14 | Đạt. Ẩn SP09 còn 55 bài hiển thị, 23 thẻ ở Ngày 1. Tổng chấm điểm vẫn là 54 do SP09 vốn chưa có đề. |
| B15 | Đạt. Admin mở bài ngày sau và làm lại cùng bài 4 lần. |
| B16 | Đạt. Nút xoá thử dọn cả hai bảng theo mã ADMIN và giữ nguyên các dòng của học viên giả. |
| B17 | Đạt. Cột bài đã qua khớp D1, có chi tiết từng bài, top 5 và CSV. |
| B18 | Đạt. Học viên thường gọi báo cáo JSON hoặc CSV trả 403. |
| B19 | Đạt. 56 bài ở 1.440 px, 32/32 ảnh ca thật hiện, 0 lỗi console, 0 lượt tải ngoài, 0 thanh cuộn ngang. |
| B20 | Đạt. Mở SP05, bấm **Xoay 3D**, tải được GLB và đổi góc camera. |
| B21 | Đạt trong phạm vi bàn giao. Gói tĩnh và mã tích hợp qua quét số điện thoại, khoá và số tiền. Dữ liệu đăng nhập thử lấy từ fixture giả. |
| B22 | Đạt. So với cả `73300a06` và `bbb30843`, tất cả file thay đổi nằm trong `dao-tao/`. Wrangler chỉ thêm khối Assets và hai biến bài học. Migration chỉ thêm `0003_bai_hoc.sql`. |
| B23 | Đạt. 13 lượt Worker khi học đủ slide và nộp bài G04, dưới ngưỡng 40. |

Trong các mục kiểm tay của bộ cũ, A10-503 và B3 đạt khi chạy web tổng thử thiếu khoá. B31 đạt trong Vitest với chế độ thử tắt. B30-tên cần Đầu não đối chiếu danh sách nhân sự thật trên PC. Ảnh và dữ liệu dùng để tái hiện đợt này lấy từ hồ sơ giả trong fixture.

### Kết quả C1–C6

| Ca | Kết quả cục bộ |
| --- | --- |
| C1 | Đạt. 0 trường `dap_an_chu` trong dữ liệu bài. |
| C2 | Đạt. 222 câu Phụ lục A có 4 lựa chọn và khớp ý đúng từng chữ. 22 câu Phụ lục B cũng khớp nội dung nguồn. |
| C3 | Đạt. 54 bài đủ tối thiểu 5 câu chấm điểm. |
| C4 | Đạt. Mỗi vị trí có 61 trên 244 ý đúng, bằng 25%. Riêng Phụ lục A là 56, 56, 55, 55. |
| C5 | Đạt. Làm 5 bài G04, L04, L05, G02 và SP06 bằng chuột, không có ô gõ chữ. |
| C6 | Đạt. Đối chiếu 56 bài và 548 slide, xác minh 32 ảnh ca thật. Live Worker đã gom qua 1.096 lượt slide ở 1.280 và 1.440 px, chấm 3/5 và 4/5 ở cả 54 bài đủ câu, 24 ca máy tính liều, 0 lỗi console và 0 kết nối ngoài. |

### Chỗ cần Đầu não xác nhận

- Kho có 14 GLB. JSON đang trỏ 12 GLB và 36 ảnh sản phẩm. Lệnh gom đóng gói các tài sản có tham chiếu. Hai GLB OXYTETRA riêng gói và hộp còn ở kho 3D. Bài SP05 dùng GLB kết hợp theo dữ liệu đã duyệt.
- Phụ lục B ghi mã bài và câu, không ghi số slide tham chiếu. Các câu lịch tổng quát G03, G08, G10 và G12 được gắn với slide Hướng xử lý hoặc Sản phẩm liên quan sẵn có của bài. Đầu não xác nhận mục cần trỏ khi duyệt nếu có slide nguồn phù hợp hơn. Chữ và số trong câu giữ nguyên.
- Một lựa chọn nhiễu từ Phụ lục A của L02 có cụm “Giá bán heo” trong danh sách thông tin khách. Nguồn không đưa mức giá vào lựa chọn này.
- SP05 giữ câu nhập số đã duyệt từ trước, theo kiểu `tinh-lieu` có trường số riêng. Phụ lục A đổi nhóm câu trả lời phải gõ chữ.
- Bộ kiểm phụ trưng bày lần 3 báo hai ngưỡng trên bài mẫu kế thừa là độ dài mô tả vùng da L01 và tỷ lệ slide chữ SP05. Giữ phần trình bày mẫu đã duyệt. Bộ kiểm trình duyệt theo đề gắn web và ca B19 đã qua.
- Danh sách bài hiển thị và tổng bài có chấm điểm dùng hai số vì N1 và SP09 vẫn học được. Khi ẩn SP09, số bài hiển thị giảm một.

### Giới hạn Free đã đối chiếu

- Workers Free có 100.000 lượt gọi mỗi ngày và 10 ms CPU mỗi lượt. Tài sản tĩnh có giới hạn 20.000 file một phiên bản và 25 MiB một file. Cấu hình `run_worker_first` dạng danh sách đưa HTML và JSON qua Worker, các tài sản còn lại phục vụ trực tiếp. Bản gom đo 100 file, 66,6 MiB, file lớn nhất khoảng 2,57 MiB. [Giới hạn Workers](https://developers.cloudflare.com/workers/platform/limits/) · [Định tuyến Assets](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)
- D1 Free có 5 triệu dòng đọc và 100.000 dòng ghi mỗi ngày, tối đa 500 MB một cơ sở dữ liệu và 5 GB tổng theo tài khoản. Hoàn tất lần làm chỉ giữ kết quả và các câu sai cần xem lại trong `de_json`. Dung lượng thực tế phụ thuộc số lần làm và số lần bắt đầu chưa nộp. [Giá D1](https://developers.cloudflare.com/d1/platform/pricing/) · [Giới hạn D1](https://developers.cloudflare.com/d1/platform/limits/)

### Tám ảnh 1.440 × 900 px

1. [Ngày 1 có khung Bài học](anh-ban-giao/bai-hoc/01-ngay-1.png)
2. [L01 đang học ở slide 4](anh-ban-giao/bai-hoc/02-dang-hoc.png)
3. [Kết quả đã qua 4/5](anh-ban-giao/bai-hoc/03-da-qua.png)
4. [Kết quả chưa qua 3/5](anh-ban-giao/bai-hoc/04-chua-qua.png)
5. [Trang Quản lý](anh-ban-giao/bai-hoc/05-quan-ly.png)
6. [Chi tiết một học viên giả](anh-ban-giao/bai-hoc/06-chi-tiet-hoc-vien.png)
7. [Trang chủ phiên admin](anh-ban-giao/bai-hoc/07-admin.png)
8. [Đăng nhập sau khi mở bài từ phiên khách](anh-ban-giao/bai-hoc/08-chua-dang-nhap.png)

---

## 1. Hạng mục đã hoàn thành

### Phần A — 2 API đối chiếu nhân sự trên web tổng (chỉ đọc, không thêm/sửa bảng)
- `lib/dao-tao/ky.ts`: Ký & xác thực chữ ký máy-với-máy `HMAC-SHA256` (`X-Dao-Tao-Ts`, `X-Dao-Tao-Sig`), so bằng `crypto.timingSafeEqual`, chặn lệch giờ quá 60 giây, chống gửi lại chữ ký trong 2 phút, thiếu `DAO_TAO_KEY` trả `503`.
- `lib/dao-tao/xac-minh.ts`:
  - Đối chiếu **Mã NV** (không phân biệt hoa/thường, bỏ khoảng trắng), trạng thái nghỉ việc (`status='da_nghi'` hoặc `left_on < hôm nay` theo giờ VN), **Họ tên** (qua `foldVi`), **Chức vụ** (khớp `hr_titles.name` hoặc `hr_levels.name` của vai trò đang hiệu lực), và **Bộ phận** (`sale` / `cskh` theo cây `hr_departments` tối đa 6 bậc rồi tới tên chức danh).
  - Mọi trường hợp không khớp trả cùng một thân `{"khop":false}`, ghi `lyDo` vào `console.info` mà không ghi họ tên người gõ.
  - Chống dò mã nhân viên: sai quá 5 lần trong 15 phút cho cùng mã NV trả `429`.
  - Lấy danh sách chức vụ hiệu lực gộp `hr_titles` + `hr_levels`, bỏ trùng theo `foldVi`, xếp A→Z.
- `app/api/dao-tao/xac-minh/route.ts` (`POST`) & `app/api/dao-tao/chuc-vu/route.ts` (`GET`): Route mỏng, mở qua cổng phiên máy-với-máy tại `worker.ts`.
- `tests/dao-tao-xac-minh.test.ts`: Kiểm tra toàn bộ vector HMAC, 24 ca đối chiếu `X01`–`X24`, chức vụ A→Z, chống gửi lại và chống dò `429`.

### Phần B — Web đào tạo độc lập (`dao-tao/`)
- **Kiến trúc**: Cloudflare Workers + Hono + D1 riêng (`dao-tao/wrangler.jsonc`, migration tại `dao-tao/migrations/0001_init.sql`), TypeScript strict, HTML dựng sẵn tại máy chủ, giao diện chung ở `dao-tao/slide/khung/nen.css` theo màu thương hiệu `#186932` / `#7dbe34`, cỡ chữ tối thiểu `16px`, không thanh cuộn ngang toàn trang ở màn `360px`.
- **Đồng bộ Google Sheet (`POST /api/sheet` & `dao-tao/apps-script/day-noi-dung.gs`)**:
  - Xác thực `X-Sheet-Key`, giới hạn thân `8 MB` (`413`), bắt buộc có tab `SẢN PHẨM` (`422` và giữ nguyên bản cũ nếu thiếu), nhận tên tab kể cả thừa dấu cách đầu/cuối.
  - Băm `SHA-256` chống tạo bản trùng khi nội dung không đổi, giữ tối đa 10 bản gần nhất để Quản lý quay lại bản trước, hỗ trợ ảnh nén trong ô (`≤ 200 KB`, tối đa 300 ảnh trong bảng `anh`).
  - Công tắc `HIEN_TAB_BENH=0` và `HIEN_PHAC_DO=0` ẩn hoàn toàn tab Bệnh và Phác đồ khỏi mọi API/trang.
- **Phiên học viên (`dao-tao/src/phien.ts`)**:
  - Cookie `dt_phien` (`HttpOnly; Secure; SameSite=Lax; Path=/`), thời hạn 12 giờ.
  - Mỗi nhân viên chỉ có 1 phiên còn hạn (đăng nhập nơi mới tự huỷ phiên cũ và ghi `phien_bi_thay`).
  - Tự đối chiếu lại với web tổng khi quá 12 giờ từ lần xác minh gần nhất.
- **Lộ trình 5 ngày, ôn nhanh & thi (`dao-tao/src/hoc-thi.ts`)**:
  - Mở khoá tuần tự từng ngày (`MO_KHOA_THEO_NGAY=1`): xem hết mục + ôn nhanh 5 câu đạt `≥ 3/5` mới hoàn thành ngày.
  - Ngày 1 chung (Sản phẩm: tìm kiếm, thẻ chữ cái đầu màu xanh khi chưa có ảnh, hộp chi tiết sản phẩm); Ngày 2–4 tách riêng theo lộ trình `Sale` và `CSKH` (Kịch bản, Chương trình bán hàng cuộn ngang trong khung bảng riêng, Hướng dẫn Pancake từng bước kèm phóng to ảnh & mở video tab mới).
  - Ngày 5 thi trắc nghiệm theo `SO_CAU_THI` và `TI_LE_CAU` (mặc định 30 câu: 10 Sản phẩm, 8 Kịch bản, 5 Chương trình, 7 Pancake), trộn câu và đáp án, gắn cố định với phiên bản nội dung lúc bắt đầu, tuyệt đối không lộ đáp án/giải thích xuống trình duyệt trước khi nộp, xác nhận nộp bài ngay trong trang (không dùng `confirm()`), kiểm `DIEM_DAT`, `SO_LAN_THI`, `CHO_THI_LAI_GIO`, chặn chọn đáp án sau `het_han + 30 giây`.
- **Quản lý & Nhật ký (`dao-tao/src/quan-ly.ts`)**:
  - Chỉ mã nhân viên trong `QUAN_LY_MA_NV` mới vào được `/quan-ly` và `/api/quan-ly/*`.
  - Theo dõi tiến độ học viên, lọc bộ phận/trạng thái, xuất CSV UTF-8 BOM, quản lý & khôi phục phiên bản nội dung Sheet, xem danh sách câu hỏi lỗi, tra cứu 500 dòng nhật ký mới nhất theo mã NV.

---

## 2. Lệnh kiểm tra và chạy thử cục bộ

### Kiểm tra mã nguồn
```bash
# Tại gốc repo (tong-hop-pos)
pnpm typecheck
pnpm test
pnpm lint
pnpm build
pnpm build:pc

# Tại thư mục dao-tao/
pnpm --dir dao-tao typecheck
pnpm --dir dao-tao test
pnpm --dir dao-tao build
```

### Chạy thử cục bộ (không cần tài khoản Cloudflare)
```bash
# 1. Tạo dao-tao/.dev.vars từ mẫu dao-tao/.dev.vars.example và điền khoá thử cục bộ
cp dao-tao/.dev.vars.example dao-tao/.dev.vars

# 2. Áp migration D1 cục bộ và chạy Worker tại cổng 5296
pnpm --dir dao-tao db:migrate:local
pnpm --dir dao-tao dev --port 5296
```

### Biến môi trường & Bí mật (`wrangler secret put` / `.dev.vars`)

Các khoá bí mật (**Secrets**, đặt bằng `wrangler secret put <TÊN> --config wrangler.jsonc` trên bản thật hoặc khai trong `dao-tao/.dev.vars` khi chạy cục bộ — xem mẫu `dao-tao/.dev.vars.example`):

| Tên Secret | Bắt buộc | Vai trò |
|---|---|---|
| `DAO_TAO_KEY` | Có | Khoá dùng chung để ký `HMAC-SHA256` gọi 2 API đối chiếu nhân sự sang web tổng. |
| `SHEET_KEY` | Có | Khoá xác thực header `X-Sheet-Key` khi Apps Script đẩy nội dung Google Sheet lên `POST /api/sheet`. |
| `SESSION_SECRET` | Có | Khoá ký chống giả mạo cookie phiên `dt_phien`. |
| `ADMIN_MAT_KHAU` | Tuỳ chọn (≥ 12 ký tự) | Mật khẩu đăng nhập chế độ Admin riêng tại `/quan-tri` (V2). Không có mật khẩu mặc định; chưa đặt hoặc ngắn `< 12` ký tự thì chế độ Admin tự tắt (`503 "Chưa bật chế độ admin."`). Đổi mật khẩu bằng `wrangler secret put ADMIN_MAT_KHAU --config wrangler.jsonc`. |

Các biến cấu hình thường (`vars` trong `dao-tao/wrangler.jsonc`, không thêm biến mới ở lần 3): `WEB_TONG_URL`, `SO_CAU_THI`, `TI_LE_CAU`, `DIEM_DAT`, `PHUT_THI`, `SO_LAN_THI`, `CHO_THI_LAI_GIO`, `MO_KHOA_THEO_NGAY`, `QUAN_LY_MA_NV`, `HIEN_TAB_BENH`, `HIEN_PHAC_DO`.

### Lưu ý vận hành (Web tổng trên PC)
- Bộ đếm chống dò mã nhân viên (`sai quá 5 lần / 15 phút → 429` tại `lib/dao-tao/xac-minh.ts`) và bộ nhớ chống gửi lại chữ ký `HMAC` trong 2 phút (`lib/dao-tao/ky.ts`) được lưu trong RAM của tiến trình Node web tổng trên PC (không ghi xuống SQLite để tránh tốn ghi CSDL khi bị dò).
- Vì web tổng chạy 1 tiến trình đơn trên PC nên bộ nhớ này có hiệu lực xuyên suốt các lượt gọi; khi khởi động lại tiến trình web tổng, bộ đếm tạm khoá 15 phút và danh sách chữ ký 2 phút sẽ được làm mới (chữ ký cũ quá 60 giây vẫn tự động bị từ chối bởi điều kiện lệch giờ `±60s`).

---

## 3. Ảnh chụp 12 màn giao diện (Dữ liệu giả · Máy tính 1440px & Điện thoại 390px)

### Màn 1 — Đăng nhập (`/dang-nhap`)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Đăng nhập máy tính](./anh-ban-giao/01-dang-nhap-may-tinh.png) | ![Đăng nhập điện thoại](./anh-ban-giao/01-dang-nhap-dien-thoai.png) |

### Màn 2 — Đăng nhập không khớp hồ sơ
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Không khớp máy tính](./anh-ban-giao/02-khong-khop-may-tinh.png) | ![Không khớp điện thoại](./anh-ban-giao/02-khong-khop-dien-thoai.png) |

### Màn 3 — Trang chủ học viên mới (Ngày 1 mở, Ngày 2–5 khoá)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Trang chủ máy tính](./anh-ban-giao/03-trang-chu-khoa-may-tinh.png) | ![Trang chủ điện thoại](./anh-ban-giao/03-trang-chu-khoa-dien-thoai.png) |

### Màn 4 — Ngày 1: Danh sách sản phẩm (`/ngay/1`)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Ngày 1 danh sách máy tính](./anh-ban-giao/04-ngay-1-danh-sach-may-tinh.png) | ![Ngày 1 danh sách điện thoại](./anh-ban-giao/04-ngay-1-danh-sach-dien-thoai.png) |

### Màn 5 — Ngày 1: Chi tiết sản phẩm (`/ngay/1?muc=sp-1`)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Ngày 1 chi tiết máy tính](./anh-ban-giao/05-ngay-1-chi-tiet-may-tinh.png) | ![Ngày 1 chi tiết điện thoại](./anh-ban-giao/05-ngay-1-chi-tiet-dien-thoai.png) |

### Màn 6 — Ngày 2: Kịch bản bộ phận Sale (`/ngay/2`)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Ngày 2 Sale máy tính](./anh-ban-giao/06-ngay-2-sale-may-tinh.png) | ![Ngày 2 Sale điện thoại](./anh-ban-giao/06-ngay-2-sale-dien-thoai.png) |

### Màn 7 — Ngày 2: Kịch bản bộ phận CSKH (`/ngay/2`)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Ngày 2 CSKH máy tính](./anh-ban-giao/07-ngay-2-cskh-may-tinh.png) | ![Ngày 2 CSKH điện thoại](./anh-ban-giao/07-ngay-2-cskh-dien-thoai.png) |

### Màn 8 — Ngày 4: Hướng dẫn dùng Pancake (`/ngay/4`)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Ngày 4 Pancake máy tính](./anh-ban-giao/08-ngay-4-pancake-may-tinh.png) | ![Ngày 4 Pancake điện thoại](./anh-ban-giao/08-ngay-4-pancake-dien-thoai.png) |

### Màn 9 — Ôn nhanh 5 câu cuối ngày (`/ngay/1/on-tap`)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Ôn nhanh máy tính](./anh-ban-giao/09-on-nhanh-may-tinh.png) | ![Ôn nhanh điện thoại](./anh-ban-giao/09-on-nhanh-dien-thoai.png) |

### Màn 10 — Đang làm bài kiểm tra (`/thi/:id`)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Đang thi máy tính](./anh-ban-giao/10-dang-thi-may-tinh.png) | ![Đang thi điện thoại](./anh-ban-giao/10-dang-thi-dien-thoai.png) |

### Màn 11 — Kết quả bài kiểm tra & Giải thích câu sai (`/thi/:id/ket-qua`)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Kết quả thi máy tính](./anh-ban-giao/11-ket-qua-may-tinh.png) | ![Kết quả thi điện thoại](./anh-ban-giao/11-ket-qua-dien-thoai.png) |

### Màn 12 — Trang Quản lý đào tạo (`/quan-ly`)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Quản lý máy tính](./anh-ban-giao/12-quan-ly-may-tinh.png) | ![Quản lý điện thoại](./anh-ban-giao/12-quan-ly-dien-thoai.png) |

---

## 4. Cập nhật Việc sửa lần 2 (18/12/2026 — V1: Thêm tab `KỊCH BẢN VÔ GẠO` vào Ngày 2)

- **Bản nền**: `05e0d762` · **Commit mã nguồn & kiểm thử V1**: `6976317a` (`6976317a7b845d8242924692f80c14f343246db4`).
- **Phạm vi**: Chỉ sửa trong `dao-tao/` (`dao-tao/src/noi-dung.ts`, `dao-tao/src/trang.ts`, `dao-tao/tests/dao-tao.test.ts`, ảnh bàn giao Màn 6 & Màn 7); giữ nguyên 100% phần web tổng (`lib/dao-tao`, `app/api/dao-tao`, `worker.ts`).
- **Chi tiết thay đổi**:
  - Đọc tab `KỊCH BẢN VÔ GẠO` theo tên sau `trim` + `foldVi` qua `timTab` trong `dao-tao/src/noi-dung.ts`.
  - Đưa vào **Ngày 2** cho **cả Sale và CSKH**, đặt **sau** kịch bản riêng của từng bộ phận với tiêu đề mục/nhóm **"Kịch bản Vô gạo (lúa)"** (cột bước bên trái tại `dao-tao/src/trang.ts` tự tách tiêu đề nhóm rõ ràng).
  - Hỗ trợ cả 2 định dạng: mỗi ô là 1 bước (dòng đầu ô làm tiêu đề bước, giống `SALE MYCOS`) và bảng nhiều cột `Giai đoạn / Nội dung / Thoại` (giống `KỊCH BẢN`).
  - Tính vào điều kiện **"xem hết mục"** để hoàn thành Ngày 2 khi tab có dữ liệu; khi Sheet chưa có tab này hoặc tab trống thì không hiện mục, không báo lỗi, Ngày 2 vẫn học và hoàn thành bình thường.
  - Giữ nguyên chủ đề câu hỏi `Kịch bản` trong tab `BÀI TEST` và giữ nguyên `TI_LE_CAU`.
- **Kết quả kiểm thử lại**:
  - `kiem-thu/chay.mjs --anh` (kèm tab giả `'KỊCH BẢN VÔ GẠO '` có dấu cách cuối và 3 bước chứa mã ẩn `9V4G`): **60/60 ca gốc ĐẠT (`0` chưa đạt)** + **2/2 ca V1 mới ĐẠT** (cả Sale & CSKH thấy `9V4G` ở `/api/ngay/2`, Ngày 1/3/4 không thấy; bỏ tab Vô gạo khỏi Sheet vẫn học xong Ngày 2 bình thường) + **3/3 ca kiểm tay ĐẠT** (`B31`, `B3`, `A10-503`).
  - `pnpm --dir dao-tao test`: **7/7 PASS** (thêm 2 ca `V1a`, `V1b` trong `dao-tao/tests/dao-tao.test.ts`).
  - `pnpm --dir dao-tao typecheck`, `pnpm --dir dao-tao build` (`54.43 KiB gzip`), `pnpm typecheck` ở gốc và `oxlint dao-tao` (`0` cảnh báo, `0` lỗi): **ĐẠT**.

---

## 5. Cập nhật Việc sửa lần 3 (18/12/2026 — V2: Chế độ Admin đăng nhập riêng, không cần mã NV)

- **Bản nền**: `40ffd2e5` · **Commit mã nguồn & kiểm thử V2**: `0c5a0bf5` (`0c5a0bf5de7bea58d17116a92209b1014cde2a66`).
- **Phạm vi**: Chỉ sửa trong thư mục `dao-tao/` (thêm `dao-tao/migrations/0002_admin.sql`, không sửa `0001_init.sql`, giữ nguyên 100% phần web tổng).
- **Lệnh nâng cấp trên bản đang chạy thật**:
  ```bash
  cd dao-tao
  npx wrangler d1 migrations apply dao-tao --remote --config wrangler.jsonc
  npx wrangler secret put ADMIN_MAT_KHAU --config wrangler.jsonc   # nhập mật khẩu >= 12 ký tự
  npx wrangler deploy --config wrangler.jsonc
  ```
- **Chi tiết hạng mục V2 đã làm**:
  - **V2.1 Đăng nhập Admin**: Trang mới `/quan-tri` (1 ô **Mật khẩu admin** + nút **Vào**) và dòng liên kết nhỏ `"Quản trị"` ở cuối `/dang-nhap`. API `POST /api/quan-tri/dang-nhap` băm `SHA-256` hai bên rồi so hằng thời gian với `ADMIN_MAT_KHAU`; đúng trả `200 {ok:true}` + cookie `dt_phien` (`HttpOnly; Secure; SameSite=Lax`, hạn 12 giờ) gắn cờ `la_admin=1`; sai trả `401 {"error":"Mật khẩu không đúng."}`; sai 5 lần trong 15 phút theo IP `CF-Connecting-IP` (lưu trong bảng `nhat_ky` D1, không lưu RAM) trả `429 {"error":"Nhập sai nhiều lần, thử lại sau 15 phút."}`; chưa đặt `ADMIN_MAT_KHAU` hoặc `< 12` ký tự trả `503 {"error":"Chưa bật chế độ admin."}`. Tuyệt đối không gọi web tổng khi đăng nhập Admin hay khi tải lại trang sau 12 giờ; cho phép nhiều phiên Admin đồng thời; không ghi Admin vào bảng `hoc_vien`.
  - **V2.2–V2.5 Quyền Admin, bảo vệ số liệu & nhật ký**:
    - Vào toàn bộ `/quan-ly` và `/api/quan-ly/*` kể cả khi `QUAN_LY_MA_NV` trống (người có mã trong `QUAN_LY_MA_NV` vẫn vào như cũ).
    - Thanh `"Đang xem thử với vai: Sale | CSKH"` + nút `"Thoát admin"` ở đầu mọi trang học (`POST /api/quan-tri/vai` lưu lựa chọn `vai_bo_phan` trên phiên; `/api/toi` trả `laAdmin:true` và `boPhan` theo vai đang chọn, mặc định `sale`).
    - Mở khoá toàn bộ Ngày 1–5 (`khoa:false`), thi thử Ngày 5 không giới hạn số lần và không chờ 24 giờ (luật trong 1 bài thi giữ nguyên: 30 câu, 30 phút, không lộ đáp án trước khi nộp kể cả với Admin, chặn chọn muộn).
    - Tiến độ, ôn nhanh, bài thi của Admin tách biệt hoàn toàn, không xuất hiện ở `/api/quan-ly/hoc-vien`, file CSV hay bất kỳ thống kê học viên nào.
    - Nút `"Xoá dữ liệu thử của tôi"` trên `/quan-ly` (chỉ Admin thấy) gọi `POST /api/quan-tri/xoa-thu` xoá sạch tiến độ + ôn nhanh + bài thi của Admin, giữ nguyên dữ liệu học viên.
    - Ghi đủ 4 mã `viec` nhật ký (`quan_tri_dang_nhap`, `quan_tri_sai_mat_khau`, `quan_tri_doi_vai`, `quan_tri_xoa_thu`), tuyệt đối không ghi mật khẩu (đúng lẫn sai) vào `nhat_ky` hay `console`.

### Kết quả tự kiểm 13 ca `V2a`–`V2m` (`dao-tao/tests/dao-tao.test.ts` — 20/20 PASS, `chay.mjs --anh` — 64/64 ĐẠT, 0 trượt)

| Ca | Nội dung kiểm | Kết quả |
|---|---|---|
| `V2a` | Chưa đặt `ADMIN_MAT_KHAU` (hoặc `< 12` ký tự): `POST /api/quan-tri/dang-nhap` trả `503`, không tạo phiên; `/quan-tri` hiện `"Chưa bật chế độ admin."` | **ĐẠT** |
| `V2b` | Mật khẩu sai trả `401`; sai 6 lần liên tiếp theo IP thì lần 6 trả `429`; mật khẩu đúng trong lúc đang khoá vẫn `429` | **ĐẠT** |
| `V2c` | Mật khẩu đúng: `200` + cookie đủ `HttpOnly`, `Secure`, `SameSite=Lax`; `/api/toi` có `laAdmin:true`; **0 lượt gọi sang web tổng** | **ĐẠT** |
| `V2d` | Admin gọi `/api/ngay/1`…`/api/ngay/4` và `POST /api/thi` ngay sau khi đăng nhập đều `200` (không `403`) | **ĐẠT** |
| `V2e` | Đổi vai sang `CSKH` thì `/api/ngay/2` có nội dung CSKH và không có nội dung riêng Sale; đổi lại `Sale` thì ngược lại | **ĐẠT** |
| `V2f` | Admin thi và nộp 4 lần liên tiếp (kể cả sau khi đã Đạt) không bị `409` | **ĐẠT** |
| `V2g` | Sau khi Admin học và thi: `/api/quan-ly/hoc-vien` và file CSV không có dòng nào của Admin; số học viên không đổi | **ĐẠT** |
| `V2h` | Admin vào được mọi `/api/quan-ly/*` và `/quan-ly` khi `QUAN_LY_MA_NV` để trống; học viên thường vẫn `403` | **ĐẠT** |
| `V2i` | Học viên thường gọi `/api/quan-tri/vai`, `/api/quan-tri/xoa-thu` trả `403`; chưa đăng nhập trả `401` | **ĐẠT** |
| `V2j` | `POST /api/quan-tri/xoa-thu` xoá hết dữ liệu thử của Admin (`tien_do`, `on_nhanh`, `bai_thi`, `cau_bai_thi`), dữ liệu học viên thường giữ nguyên | **ĐẠT** |
| `V2k` | Sau toàn bộ thao tác đúng/sai mật khẩu, không dòng `nhat_ky` hay `console` nào chứa chuỗi mật khẩu thử (đúng lẫn sai) | **ĐẠT** |
| `V2m` | Admin bấm Thoát: `POST /api/dang-xuat` trả `200`, sau đó `/api/toi` và `/api/quan-ly/hoc-vien` trả `401` với cookie cũ | **ĐẠT** |
| `V2l` | Các ca cũ về học viên không đổi: mở khoá theo ngày, 3 lần thi, chờ 24 giờ, 1 người 1 phiên | **ĐẠT** |

### Ảnh chụp bổ sung Chế độ Admin (Dữ liệu giả · Máy tính 1440px & Điện thoại 390px)

#### Màn 13 — Trang đăng nhập Quản trị (`/quan-tri`)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Quản trị máy tính](./anh-ban-giao/13-quan-tri-may-tinh.png) | ![Quản trị điện thoại](./anh-ban-giao/13-quan-tri-dien-thoai.png) |

#### Màn 14 — Trang chủ khi đăng nhập Admin (thanh đổi vai `Sale | CSKH` & mở khoá Ngày 1–5)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Admin trang chủ máy tính](./anh-ban-giao/14-admin-trang-chu-may-tinh.png) | ![Admin trang chủ điện thoại](./anh-ban-giao/14-admin-trang-chu-dien-thoai.png) |

#### Màn 15 — Ngày 2 khi Admin chọn xem thử vai CSKH (`/ngay/2`)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Admin Ngày 2 CSKH máy tính](./anh-ban-giao/15-admin-ngay-2-cskh-may-tinh.png) | ![Admin Ngày 2 CSKH điện thoại](./anh-ban-giao/15-admin-ngay-2-cskh-dien-thoai.png) |

#### Màn 16 — Trang Quản lý khi là Admin (có nút `"Xoá dữ liệu thử của tôi"` & `"Thoát admin"`)
| Máy tính (1440px) | Điện thoại (390px) |
|---|---|
| ![Admin Quản lý máy tính](./anh-ban-giao/16-admin-quan-ly-may-tinh.png) | ![Admin Quản lý điện thoại](./anh-ban-giao/16-admin-quan-ly-dien-thoai.png) |

## Sửa 22/12

Từ bản đang chạy `b359d552`. Không có migration, không đổi biến môi trường, không thêm khoá.

### Sửa gì

- **Học hết khoá được.** Trước đây sheet chưa có tab BÀI TEST nên "5 câu ôn nhanh" trả 409, học viên kẹt ở Ngày 1. Nay lấy câu trong 56 bài học làm ngân hàng cho ôn nhanh và bài thi cuối khoá (`src/ngan-hang-cau.ts`). Có tab BÀI TEST thì vẫn ưu tiên tab đó.
- **Ngày 4 chưa có nội dung** thì ghi "Đang soạn" và không chặn Ngày 5.
- **Câu hỏi không lộ đáp án.** Lời các lựa chọn cùng kiểu câu, vị trí đáp án đúng chia đều 4 ô, câu nào tách khỏi bài vẫn đọc hiểu (`de_rieng`). Kiểm bằng `slide/kiem/cau-hoi-lan-4.py`.
- **Ảnh sản phẩm ở Ngày 1** dùng ảnh trên web, không gọi link Google cần đăng nhập nữa (`src/anh-san-pham.ts`).
- **33 ảnh ca thật mới cho 12 bài**: L02–L09, L11, L15, G02, G05. Nguồn là bài báo mở trên PubMed Central, giấy phép CC BY, có tên tác giả và link trang gốc. Riêng G04 (ORT) chưa có ảnh đúng bệnh nên để trống. Danh sách để duyệt một lượt: [DUYET-ANH.md](slide/anh-that/DUYET-ANH.md).
- Slide có nhiều ảnh hiện một ảnh lớn và dãy ảnh nhỏ để đổi. Slide chưa có ảnh thì chữ dùng hết bề ngang.
- Chú thích tiếng Anh hoặc tên tệp ở 8 bài cũ được viết lại bằng tiếng Việt, vẫn ghi "Chờ duyệt chuyên môn".
- `pnpm typecheck` chạy được trên máy sạch.

### Đã kiểm

| Phép kiểm | Kết quả |
| --- | --- |
| `tsc --noEmit` | 0 lỗi |
| `vitest run` | 29/29 |
| `cau-hoi-lan-4.py` | 335 câu đạt |
| `anh-that.py`, `anh-hien.cjs` | 65/65 ảnh có nguồn, giấy phép và hiện đúng slide |
| `chay-cu.mjs` (bộ kiểm cũ, D1 trống, web tổng thử) | 63 đạt, 0 chưa đạt |
| Học viên thử Sale và CSKH trên trình duyệt 1.440 px | Đi hết Ngày 1, 2, 3, bỏ qua Ngày 4, thi cuối khoá đạt; 0 ảnh vỡ, 0 lỗi console, 0 lần gọi Google |

Ảnh chụp: [trang chủ](anh-ban-giao/sua-2212/1-trang-chu.jpg) · [Ngày 1](anh-ban-giao/sua-2212/2-ngay-1.jpg) · [bài sưng phù đầu](anh-ban-giao/sua-2212/3-bai-sung-phu-dau.jpg) · [bài ngoài da](anh-ban-giao/sua-2212/4-bai-ngoai-da.jpg) · [Ngày 5](anh-ban-giao/sua-2212/5-ngay-5.jpg)

XONG SUA 2212

## Sửa 22/12, lần 2

Từ bản đang chạy `bb5752db`. Không có migration, không đổi biến môi trường, không thêm khoá.

- **Bỏ GOOD KILL (SP20)** vì không còn bán. Còn 19 sản phẩm, 55 bài.
- **3D đủ mặt.** 9 sản phẩm từng có mặt trắng nay có đủ: hộp 6 mặt, gói và túi 2 mặt, chai có nhãn vòng quanh. Mặt chưa có ảnh chụp thì dựng lại theo thẻ nhãn trong sheet và ghi rõ "chờ ảnh chụp" ngay dưới mô hình. Có nút xem từng mặt.
- **Từng hoạt chất.** Slide "Thành phần" của 19 sản phẩm có thẻ mới: 45 hoạt chất, mỗi chất ghi nó là gì, tác dụng ra sao, mạnh với gì, lưu ý gì, kèm nguồn. Nội dung nằm ở `slide/kiem/hoat_chat_noi_dung.py`, sửa xong chạy `python3 slide/kiem/hoat-chat.py`.
- **Khách nói, nghĩa là.** 25 bài bệnh trước để trống cột "Nghĩa là". Nay 66 câu khách nói đều có nghĩa và câu hỏi lại (`slide/kiem/khach-noi.py`).
- **Gỡ ghi chú nội bộ** ("chờ sếp chốt", "dòng 38 tab Bệnh") khỏi bài học viên đọc, gom vào [CHO-SEP-CHOT.md](slide/CHO-SEP-CHOT.md). Chỗ chưa chốt thì bài dặn làm theo nhãn hoặc chuyển bác sĩ (`slide/kiem/bo-ghi-chu-noi-bo.py`).
- Vai trò sản phẩm ghi "Điều trị, Hỗ trợ, Môi trường" thay cho chữ tắt T, H, M.
- **Điện thoại**: mục lục đóng sẵn, bảng xếp thành từng dòng, nút Trước và Tiếp luôn ở đáy màn.
- Việc cần sếp và bác sĩ thú y xem, gom một chỗ: [GUI-SEP-DUYET.md](slide/GUI-SEP-DUYET.md).

### Đã kiểm

| Phép kiểm | Kết quả |
| --- | --- |
| `hoat-chat.py --kiem` | 19 sản phẩm, 45 hoạt chất, hàm lượng khớp thẻ nhãn |
| Bấm hết 111 thẻ hoạt chất trên trình duyệt 1.440 px | 0 lỗi, không tràn chữ |
| Mở 730 màn của 55 bài ở 1.440 px và 390 px | 0 lỗi, không tràn ngang, không ô bảng trống |
| Xoay 6 góc 9 mô hình 3D | Không còn mặt trắng |
| `cau-hoi-lan-4.py` | 330 câu đạt |
| `tsc --noEmit`, `vitest run` | 0 lỗi, 29/29 |

XONG SUA 2212 LAN 2

## Sửa 22/12, lần 3: 17 bài Pancake cho Ngày 4

Từ bản đang chạy `a2593f24`. Không có migration, không đổi biến môi trường, không thêm khoá.

**Trước**: Ngày 4 không có bài nào, chỉ có dòng chờ tài liệu.
**Sau**: 10 bài chung (PK01 đến PK10), 3 bài riêng Sale (PS01 đến PS03), 4 bài riêng CSKH (PC01 đến PC04), mỗi bài có bài kiểm tra. Cả web có 72 bài, 448 câu hỏi.

- Màn hình Pancake lúc đó là sơ đồ vẽ lại. Lần 4 bên dưới đã thay bằng ảnh chụp thật.
- Bài PK05 có khung **Thử ngay**: sửa ghi chú, thấy ngay web tổng đếm mấy cuộc gọi, theo đúng luật gộp 30 phút.
- Phần lấy từ tài liệu Pancake thì ghi nguồn. Phần là cách làm của công ty thì ghi "Chờ duyệt", gom ở [DUYET-PANCAKE.md](slide/DUYET-PANCAKE.md).
- Muốn sửa bài: sửa `slide/kiem/pancake_noi_dung.py`, rồi chạy `python3 slide/kiem/pancake.py`. Không sửa tay các tệp `P*.json`.

Ảnh: [đếm cuộc gọi](slide/anh-ban-giao/pancake-2212/4-dem-cuoc-goi.jpg)

### Đã kiểm

| Phép kiểm | Kết quả |
| --- | --- |
| `pancake.py --kiem` | 17 bài, 118 câu đạt; đáp án đúng không phải câu dài nhất ở quá nửa số câu mỗi bài |
| Làm bài kiểm tra cả 17 bài trên máy chủ thử | 17/17 bài qua, máy chủ không gửi đáp án xuống trình duyệt |
| Bấm hết các số trên 5 sơ đồ, 1.440 px và 390 px | Số nào cũng có mô tả |
| Mở 834 màn của 72 bài, 1.440 px và 390 px | 0 lỗi, không tràn ngang |
| `tsc --noEmit`, `vitest run` | 0 lỗi, 30/30 |

XONG SUA 2212 LAN 3

## Sửa 22/12, lần 4: bài Pancake dạy trên màn hình thật

Từ bản đang chạy `d57064e8`. Không có migration, không đổi biến môi trường, không thêm khoá.

**Trước**: 4 sơ đồ vẽ lại, bấm số để đọc.
**Sau**: 43 ảnh chụp Pancake thật, 199 bước từ đăng nhập trở đi. Mỗi bước khoanh đỏ đúng ô cần bấm, ghi tên nút và nút đó để làm gì, có ảnh phóng to nút. 30 câu kiểm tra là bấm đúng chỗ trên ảnh.

- Tên khách, số điện thoại, tên nhân viên và mã vận đơn trong ảnh đã đổi thành số giả, tiền đã che. Không ảnh nào có giá.
- Pancake của công ty không có trạng thái "Chờ xác nhận". Bài dạy đúng nút thật: "Xác nhận đơn hàng" → "Đã xác nhận".
- Ảnh ở `slide/hinh/pancake/`, vị trí từng ô ở `slide/kiem/pancake_man.py`, chữ ở `slide/kiem/pancake_noi_dung.py`. Sửa xong chạy `python3 slide/kiem/pancake.py`. Đổi ảnh bìa thì chạy `slide/kiem/bia_pancake.py` (cần Pillow).
- Chưa có ảnh màn trả lời tin nhắn khách. Bài PK03 và phần tin nhắn trong PS01 đang dạy bằng chữ.

Ảnh: [đăng nhập](slide/anh-ban-giao/pancake-2212/1-dang-nhap.jpg) · [tạo đơn](slide/anh-ban-giao/pancake-2212/2-tao-don.jpg) · [điện thoại](slide/anh-ban-giao/pancake-2212/3-dien-thoai.jpg) · [Ngày 4](slide/anh-ban-giao/pancake-2212/5-ngay-4.jpg)

### Đã kiểm

| Phép kiểm | Kết quả |
| --- | --- |
| `pancake.py --kiem` | 17 bài, 136 câu đạt; ô nào cũng nằm trong ảnh và khớp số đã đo |
| Đi hết 199 bước, 1.440, 1.366 và 390 px | 0 lỗi: ô khoanh luôn hiện trên màn, ảnh không hỏng, không tràn ngang |
| 30 câu bấm trên ảnh, 1.440 và 390 px | Chấm đúng, tô đúng ô |
| `tsc --noEmit`, `vitest run` | 0 lỗi, 42/42 |

XONG SUA 2212 LAN 4

## Sửa 23/12: bài Pancake chỉ dạy Pancake POS

Từ bản đang chạy `c5e84e99`. Không có migration, không đổi biến môi trường, không thêm khoá.

Anh Vũ 23/12: "bài học thì dạy cách dùng pancake pos thôi nha, pancake chat khách không cần".

| Chỗ | Trước | Sau |
| --- | --- | --- |
| PK03 Trả lời hội thoại | 5 mục về chat khách | Bỏ cả bài. Mã các bài sau giữ nguyên để khớp phần sếp đang duyệt |
| PK01 Vào Pancake | Có mục đăng nhập pancake.vn và 1 câu hỏi về nơi đọc tin nhắn | Chỉ còn pos.pancake.vn |
| PK02 Các màn hình dùng mỗi ngày | Có mục màn tin nhắn | Bỏ mục đó, thay 1 câu hỏi |
| PS01 Sale nhận khách mới | "Vừa nhắn, đang chờ trả lời" gọi trước; muốn được chia thì cần quyền trang Facebook | "Vừa để lại số" gọi trước; không được chia thì báo quản lý kiểm quyền tài khoản |
| PS02 Sale đến đơn chốt | Bắt đầu từ trả lời tin nhắn, xin số | Bắt đầu từ mở đơn "Mới" của khách trên POS |

Ngày 4 còn 16 bài. Cả web còn 80 bài.

### Đã kiểm

| Phép kiểm | Kết quả |
| --- | --- |
| `pancake.py --kiem` | 16 bài, 128 câu đạt |
| Mở hết các màn của 16 bài, 1.440 và 390 px | 0 lỗi, không tràn ngang, không còn chữ nào về chat khách |
| `tsc --noEmit`, `vitest run` | 0 lỗi, 42/42 |

XONG SUA 2312
