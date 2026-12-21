# Plan: gắn 56 bài học vào web đào tạo (đăng nhập, lưu điểm qua bài)

Ngày viết: 21/12/2026. Người viết: Đầu não. Người làm: Codex. Người kiểm: Đầu não.
Trạng thái: **chờ anh Vũ duyệt**. Chưa duyệt thì chưa ai làm gì.

## 1. Tóm tắt cho anh

Hiện có hai thứ đang rời nhau:

| Thứ | Đang ở đâu | Thiếu gì |
| --- | --- | --- |
| Web đào tạo 5 ngày (cái vỏ) | Đang chạy thật, có đăng nhập bằng họ tên + mã NV + chức vụ, có thi cuối khoá, có trang Quản lý | Chưa có bài học |
| 56 bài học dạng slide (cái ruột) | Nhánh `codex/slide-dao-tao`, mới xem thử được | Chưa có đăng nhập. Điểm chỉ lưu trong trình duyệt của người học, đổi máy là mất, quản lý không thấy |

Việc này ghép hai thứ lại. Làm xong anh sẽ thấy:

1. Nhân viên đăng nhập như cũ. Trong từng ngày có thêm khung **Bài học**, mỗi bài một thẻ có ảnh, số phút, trạng thái (chưa học, đang học, đã qua).
2. Bấm vào thẻ thì mở bài slide như bản anh đã xem. Học tới đâu web nhớ tới đó, đổi máy vẫn còn.
3. Cuối bài làm 5 câu, đúng 4 câu là qua. Làm lại không giới hạn. Kết quả lưu theo từng người.
4. Trang Quản lý có thêm cột "Bài đã qua", bấm vào một người thấy từng bài, tải được file CSV.
5. Vào bằng chế độ admin thì mở hết bài để anh thử, dữ liệu thử không lẫn với dữ liệu thật.

Chi phí: 0 đồng. Vẫn nằm trong gói Free của Cloudflare (ước tính ở mục 8).

## 2. Ba chỗ em tự chọn, anh muốn khác thì nói

| Chỗ | Em chọn | Lý do |
| --- | --- | --- |
| Bài nào vào ngày nào | Ngày 1: 4 bài nền + 20 bài sản phẩm. Ngày 2: 16 bài bệnh lợn + 4 bài "không phải bệnh". Ngày 3: 12 bài bệnh gà. Ngày 4 và 5 giữ nguyên | Đúng thứ tự plan ruột anh đã chốt. Xếp ngày nằm trong một file cấu hình, đổi không cần sửa code |
| Sale và CSKH | Cả hai học chung 56 bài | Plan ruột chưa tách bài theo bộ phận. File cấu hình có sẵn cột bộ phận để sau này tách |
| Có bắt qua bài mới mở ngày sau không | Lúc đầu **không bắt** (công tắc `BAI_BAT_BUOC` = 0). Bài vẫn chấm, vẫn lưu, quản lý vẫn thấy | Nội dung chuyên môn còn chờ sếp duyệt. Sếp duyệt xong anh bảo bật thì bật, không cần làm lại |

## 3. Phạm vi

Làm:

- Đưa thư mục bài học vào Worker `dao-tao` dưới đường dẫn `/hoc/`.
- Đưa 14 model 3D (.glb, tổng 10,2 MB) và ảnh sản phẩm dùng trong bài vào `/3d/`.
- Bảng mới trong D1 để lưu tiến độ và kết quả từng bài.
- Chấm bài ở máy chủ (đáp án không gửi xuống máy người học).
- Khung Bài học trong trang từng ngày, cột mới ở trang Quản lý.

Không làm trong đợt này:

- Bản cho điện thoại (anh bảo để sau). Bài vẫn mở được trên điện thoại nhưng chưa chau chuốt.
- Giá, combo, quà. Không đưa vào bài và không đưa vào repo.
- Không đổi đăng nhập, không đổi bài thi cuối khoá, không đổi nội dung lấy từ sheet.
- Không đụng web tổng. Không sửa gì ngoài thư mục `dao-tao/`.
- Không lên web thật. Việc lên web do bên mình làm sau khi kiểm đạt (mục 9).

## 4. Nhánh và nền

- Tạo nhánh `codex/dao-tao-bai-hoc` từ `codex/dao-tao` (73300a06), rồi `git merge origin/codex/slide-dao-tao` (bbb30843). Đầu não đã thử ghép: không xung đột.
- Chỉ sửa trong `dao-tao/`. Không force push. Mỗi bước một commit.
- Nếu plan và code thật khác nhau thì dừng, ghi câu hỏi vào `dao-tao/BAN-GIAO.md`, không tự đoán.

## 5. Các bước cho Codex

### Bước 1. Phục vụ bài học từ Worker

- Thêm khối `assets` vào `dao-tao/wrangler.jsonc`, thư mục `public/`, binding `ASSETS`. (Plan cho phép sửa file này, chỉ thêm khối `assets`.)
- Viết lệnh `pnpm gom` chép:
  - `slide/index.html`, `slide/bai.html`, `slide/khung/`, `slide/hinh/`, `slide/anh-that/` vào `public/hoc/`;
  - các file .glb và ảnh mà `slide/du-lieu/*.json` thật sự trỏ tới vào `public/3d/`, giữ nguyên đường dẫn tương đối.
- **Không** chép `slide/kiem/`, `slide/du-lieu/`, các file .md, file nguồn Blender, ảnh gốc trong `3d/`.
- `public/` không đưa vào git (thêm vào `.gitignore`), tạo lại bằng `pnpm gom` trước khi `wrangler dev` và `wrangler deploy`.
- `slide/du-lieu/*.json` được nhúng vào Worker lúc build (import JSON), **không** nằm trong `public/`.
- Đường vào:
  - `GET /hoc/` và `GET /hoc/bai.html`: qua Worker trước (`run_worker_first`), chưa đăng nhập thì chuyển về `/dang-nhap`.
  - `GET /hoc/du-lieu/<mã>.json`, `danh-muc.json`, `lien-ket.json`: Worker trả, phải đăng nhập, **đã bỏ** các trường `dap_an`, `dap_an_chu`, `cap` (phần đáp án), `giai_thich` trong `cau_hoi`.
  - Còn lại (js, css, ảnh, .glb): phục vụ thẳng từ assets, không qua Worker, để không tốn lượt gọi.
- Trước khi làm, đọc tài liệu Cloudflare Workers Static Assets hiện hành để xác nhận giới hạn gói Free (số file, cỡ một file) và cú pháp `run_worker_first`. Ghi số đọc được vào BAN-GIAO.

Xong khi: `wrangler dev --local`, chưa đăng nhập mở `/hoc/bai.html?bai=L01` bị chuyển về đăng nhập; đăng nhập rồi mở được, ảnh thật và "Xoay 3D" của SP05 chạy; `curl` JSON bài không thấy chữ `dap_an`.

### Bước 2. Bảng lưu (migration `0003_bai_hoc.sql`, chỉ THÊM bảng)

```sql
CREATE TABLE IF NOT EXISTS bai_hoc (
  ma_nv TEXT NOT NULL,
  ma_bai TEXT NOT NULL,
  slide INTEGER NOT NULL DEFAULT 0,
  da_xem TEXT NOT NULL DEFAULT '[]',
  qua_bai INTEGER NOT NULL DEFAULT 0,
  diem_cao INTEGER NOT NULL DEFAULT 0,
  so_lan INTEGER NOT NULL DEFAULT 0,
  qua_luc TEXT,
  cap_nhat TEXT NOT NULL,
  PRIMARY KEY (ma_nv, ma_bai)
);
CREATE TABLE IF NOT EXISTS bai_hoc_lan (
  id TEXT PRIMARY KEY NOT NULL,
  ma_nv TEXT NOT NULL,
  ma_bai TEXT NOT NULL,
  bat_dau TEXT NOT NULL,
  nop_luc TEXT,
  de_json TEXT NOT NULL,
  dung INTEGER,
  tong INTEGER NOT NULL,
  dat INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_bai_hoc_lan_nv ON bai_hoc_lan (ma_nv, ma_bai, bat_dau DESC);
```

Không sửa, không xoá bảng cũ. Không thêm chỉ mục nào khác.

### Bước 3. API (đều phải đăng nhập, kiểm quyền như các API sẵn có)

| Đường | Việc |
| --- | --- |
| `GET /api/bai` | Trạng thái 56 bài của người đang đăng nhập: slide đang dừng, đã qua chưa, điểm cao nhất, số lần |
| `POST /api/bai/:ma/tien-do` | Ghi slide đang xem và danh sách slide đã xem. Gộp, mỗi lần chuyển slide không ghi quá 1 lần trong 5 giây (dồn ở phía trình duyệt) |
| `POST /api/bai/:ma/bat-dau` | Máy chủ rút 5 câu chấm điểm (không lấy câu `cho_duyet`, `on_tap`), trộn đáp án, lưu đề vào `de_json`, trả câu hỏi **không kèm đáp án** |
| `POST /api/bai/lan/:id/chon` | Nhận câu trả lời của 1 câu, trả đúng/sai + giải thích + slide liên quan. Mỗi câu chỉ nhận 1 lần |
| `POST /api/bai/lan/:id/nop` | Tính điểm. Đúng từ 4/5 thì `qua_bai = 1`, ghi `qua_luc`. Cập nhật `diem_cao`, `so_lan` |
| `GET /api/quan-ly/bai-hoc` và `.csv` | Cho quản lý và admin: mỗi người một dòng, số bài đã qua, lần học cuối; chi tiết từng bài |

- Bài có dưới 5 câu chấm điểm: `bat-dau` trả mã "chưa có bài kiểm tra", bài vẫn học được, không tính vào tổng số bài phải qua.
- Câu ôn tập (`cho_duyet`, `on_tap`) vẫn hiện ở chế độ "Ôn tập không tính điểm", đáp án lấy qua `chon` như câu thường nhưng không lưu điểm.
- Mọi việc ghi nhật ký vào bảng `nhat_ky` với mã mới: `bai_bat_dau`, `bai_nop`, `bai_qua`.
- Phiên admin: mở hết bài, dữ liệu ghi dưới mã `ADMIN`, nút "Xoá dữ liệu thử" sẵn có phải xoá luôn hai bảng mới của mã `ADMIN`.

### Bước 4. Sửa khung slide để nói chuyện với máy chủ

- `khung/ui.js`: `kho` có hai chế độ. Chạy trong web đào tạo (có `/api/toi`) thì đọc ghi qua API ở Bước 3. Mở file rời (bản xem thử) thì vẫn dùng `localStorage` như cũ.
- `khung/cau-hoi.js`: khi chạy trong web, lấy đề từ `bat-dau`, chấm từng câu qua `chon`, kết thúc gọi `nop`. Giao diện giữ nguyên.
- `khung/khoa-hoc.js` (trang danh sách bài): trạng thái lấy từ `GET /api/bai`.
- Mất mạng giữa chừng: hiện một dòng "Chưa lưu được, bấm để thử lại", không mất câu đang làm.
- Không đổi nội dung bài, không đổi kiểu slide.

### Bước 5. Khung Bài học trong trang ngày

- File cấu hình `dao-tao/src/lo-trinh.json`: mỗi dòng `{ "ma": "L01", "ngay": 2, "bo_phan": "chung", "bat_buoc": true }`. Xếp theo mục 2.
- Trang `/ngay/:n`: trên phần nội dung từ sheet thêm khung **Bài học** gồm các thẻ (ảnh đại diện, tên, số phút, trạng thái, nút "Học" hoặc "Học tiếp"). Có ô tìm theo tên bài.
- Trang chủ: mỗi ngày thêm dòng "Bài học: đã qua x trên y".
- Biến `BAI_BAT_BUOC` (mặc định "0"). Bằng "1" thì ngày chỉ tính xong khi đã qua mọi bài `bat_buoc` của ngày đó; bằng "0" thì luật mở khoá ngày giữ nguyên như hiện tại.
- Biến `BAI_AN` (mặc định rỗng): danh sách mã bài cần ẩn nhanh, cách nhau dấu phẩy. Bài bị ẩn không hiện, không tính.
- Nhãn "Chờ duyệt chuyên môn" trong bài giữ nguyên.

### Bước 6. Trang Quản lý

- Bảng học viên thêm cột "Bài đã qua" (x trên y) và "Học bài lần cuối".
- Bấm một người: danh sách từng bài, số lần làm, điểm cao nhất, ngày qua.
- Khung "Bài nhiều người chưa qua" (5 bài đứng đầu).
- File CSV thêm các cột trên.

### Bước 7. Kiểm thử và bàn giao

- `pnpm typecheck`, `pnpm test` (vitest), bộ `kiem-thu/chay.mjs` cũ vẫn phải đạt 64/64.
- Thêm ca mới vào `kiem-thu/` theo bảng mục 6.
- Chạy lại ba bộ kiểm của slide (`doi-chieu.py`, `anh-that.py`, `trinh-duyet.cjs`) trên bản đã gom, đều phải đạt.
- Cập nhật `dao-tao/BAN-GIAO.md`: commit, cách dựng thử, kết quả từng ca, 8 ảnh chụp màn hình máy tính 1.440 px (trang ngày có khung Bài học, một bài đang học, kết quả qua bài, kết quả chưa qua, trang Quản lý, chi tiết một người, admin, chưa đăng nhập).

## 6. Ca nghiệm thu (Đầu não sẽ tự chạy lại)

| Mã | Ca | Phải thấy |
| --- | --- | --- |
| B1 | Chưa đăng nhập mở `/hoc/bai.html?bai=L01` | Chuyển về trang đăng nhập |
| B2 | Chưa đăng nhập gọi `/hoc/du-lieu/L01.json` | 401 |
| B3 | Đã đăng nhập tải JSON của cả 56 bài | Không bài nào có `dap_an`, `dap_an_chu`, `giai_thich` trong `cau_hoi` |
| B4 | Học tới slide 4 bài L01, đăng xuất, đăng nhập bằng trình duyệt khác | Mở lại đúng slide 4 |
| B5 | Làm đúng 4/5 | "Đã qua bài", `qua_bai = 1`, có `qua_luc` |
| B6 | Làm đúng 3/5 | "Chưa qua bài", `qua_bai = 0`, `so_lan` tăng 1 |
| B7 | Đã qua rồi làm lại được 2/5 | Vẫn giữ đã qua, `diem_cao` không tụt |
| B8 | Gửi `chon` hai lần cho cùng một câu | Lần hai bị từ chối, điểm không đổi |
| B9 | Gửi `nop` cho lần làm của người khác | 403 hoặc 404 |
| B10 | Gửi `chon` kèm mã câu không có trong đề | 400 |
| B11 | Bài dưới 5 câu chấm điểm | Hiện "Bài này chưa có bài kiểm tra", không tính vào tổng |
| B12 | `BAI_BAT_BUOC=0` | Luật mở khoá ngày y như bản đang chạy (64 ca cũ đạt) |
| B13 | `BAI_BAT_BUOC=1`, chưa qua hết bài ngày 1 | Ngày 1 chưa tính xong |
| B14 | `BAI_AN=SP09` | SP09 không hiện, tổng số bài giảm 1 |
| B15 | Admin vào | Mở được mọi bài, làm thử không giới hạn |
| B16 | Admin bấm "Xoá dữ liệu thử" | Hai bảng mới sạch dòng của `ADMIN`, dòng của học viên thật không đổi |
| B17 | Quản lý xem bảng | Cột "Bài đã qua" khớp số dòng `qua_bai = 1` trong D1 |
| B18 | Người không phải quản lý gọi `/api/quan-ly/bai-hoc` | 403 |
| B19 | Mở lần lượt 56 bài ở 1.440 px | Không lỗi console, không gọi máy chủ ngoài, 32 trên 32 ảnh ca thật hiện, 0 thanh kéo ngang |
| B20 | SP05 bấm "Xoay 3D" | Model hiện và xoay được |
| B21 | Tìm trong repo và trong `public/` | Không có giá, combo, quà, khoá bí mật, tên người thật |
| B22 | `git diff --name-only` so với 73300a06 và bbb30843 | Chỉ có file trong `dao-tao/` |
| B23 | Đếm lượt gọi Worker khi học trọn 1 bài | Không quá 40 lượt (js, css, ảnh không qua Worker) |

## 7. Việc về câu hỏi (làm song song, file riêng)

Khi đọc mã để viết plan này Đầu não thấy một lỗi của chính phần câu hỏi, lần kiểm trước chưa bắt được:

- 222 trên 313 câu đang là kiểu "gõ câu trả lời, phải trùng từng chữ với đáp án". Người học thật gần như không thể qua.
- 18 bài chưa đủ 5 câu chấm điểm, riêng SP09 chưa có câu nào.

Gốc là bản nháp bài của Đầu não chỉ ghi câu hỏi và đáp án, chưa ghi các lựa chọn. Đầu não soạn bổ sung ở file `bo-sung-cau-hoi-dot-3.md` cùng thư mục. Việc gắn web ở trên không phải chờ file đó, nhưng **chưa cho nhân viên học thật khi câu hỏi chưa sửa xong**.

## 8. Chi phí Cloudflare (gói Free, tài khoản đang chạy web đào tạo)

Giả định rộng tay: 30 người học một ngày, mỗi người 10 bài.

| Khoản | Ước tính mỗi ngày | Phần có sẵn gói Free |
| --- | --- | --- |
| Lượt gọi Worker | 30 × 10 × 40 = 12.000 | 100.000 mỗi ngày |
| Ghi D1 | 30 × 10 × 25 = 7.500 dòng | 100.000 dòng mỗi ngày |
| Đọc D1 | dưới 200.000 dòng | 5 triệu dòng mỗi ngày |
| Dung lượng D1 | thêm dưới 5 MB mỗi năm | 5 GB |
| File tĩnh | khoảng 150 file, 20 MB | miễn phí, không tính lượt |

Không có khoản nào tới 15% phần có sẵn. Không tốn tiền. Con số giới hạn gói Free Codex phải đối chiếu lại với tài liệu Cloudflare ở Bước 1.

## 9. Lên web thật (bên mình làm, không giao Codex)

1. Đầu não kiểm đủ 23 ca + 64 ca cũ. Chưa đạt thì trả về sửa.
2. PC xuất sao lưu D1 `dao-tao` ra file trước khi làm gì.
3. PC chạy migration 0003 (chỉ thêm 2 bảng, không đụng dữ liệu cũ), rồi deploy Worker. `BAI_BAT_BUOC=0`.
4. Đầu não thử trên web thật bằng chế độ admin: 1 bài bệnh, 1 bài sản phẩm có 3D, trang Quản lý. Xong bấm "Xoá dữ liệu thử".
5. Có lỗi thì quay lại bản Worker đang chạy (b4fcd7f2) bằng `wrangler rollback`. Hai bảng mới để nguyên, không ảnh hưởng bản cũ.
6. Báo anh kèm ảnh trước và sau.

Không cần khoá bí mật mới. Không đổi khoá đang có.

## 10. Việc còn lại sau đợt này

- Sếp duyệt chuyên môn, rồi bật `BAI_BAT_BUOC`.
- Ảnh ca thật cho các bài chưa có (Mycos chờ ảnh trại anh xin).
- 8 sản phẩm chưa có ảnh thật và model 3D.
- Bản cho điện thoại.
