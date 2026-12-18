# Plan: Web đào tạo Thú y 5 ngày (daotao.posmegatech.com)

Ngày 17/12/2026. Người lập: Claude (Đầu não). Người làm: bên ngoài. Người kiểm: Claude, theo bộ kiểm thử ở mục 9.
Đọc kèm: [danh-gia.md](danh-gia.md) (đánh giá tài liệu, lỗi nội dung cần sửa trước khi lên).

> Repo này **công khai**. Không đưa vào code, commit, ảnh hay file mẫu: tên thật, mã nhân viên thật, số điện thoại, giá bán thật, khoá bí mật. Dữ liệu thử dùng bộ giả ở `kiem-thu/`.

---

## 0. Tóm tắt 1 phút

- Một web **riêng**, chạy trên **Cloudflare Workers + D1 gói miễn phí** (anh chốt 17/12 15h32: chạy cloud cho khoẻ PC), tên miền `daotao.posmegatech.com`. Không chạy trên PC, không dùng chung CSDL với web tổng.
- Nhân viên **Sale** và **CSKH** vào học 5 ngày: Ngày 1 sản phẩm (chung), Ngày 2 kịch bản, Ngày 3 chương trình bán hàng, **Ngày 4 dùng Pancake** (anh thêm 17/12), Ngày 5 bài test. Ngày 2–5 mỗi bộ phận một bài riêng.
- Vào web bằng **Họ tên + Mã NV + Chức vụ**. Web đào tạo hỏi web tổng "có khớp hồ sơ nhân sự không". Web tổng chỉ trả lời khớp/không + bộ phận.
- Nội dung lấy từ Google Sheet "MEGATECH TỔNG - THÚ Y" qua **Apps Script đẩy sang** (giống cách sheet chi phí MKT đang đẩy vào web tổng). Không cần chia sẻ sheet, không công khai sheet.
- Bài test chấm tự động ở máy chủ. Mọi lần vào web, học, thi đều ghi nhật ký.
- Chi phí: 0 đồng nếu ở trong mức miễn phí (ước ở mục 7.1, dư hơn 50 lần).

Bên ngoài làm **Phần A** (thêm 2 API vào web tổng) và **Phần B** (web đào tạo). **Phần C** (đưa lên Cloudflare, tên miền, khoá) do Claude làm sau khi kiểm đạt.

---

## 1. Tài nguyên đang có (dùng lại, không mua thêm)

| Tài nguyên | Ở đâu | Dùng để |
|---|---|---|
| Repo `phailamsao0012/tong-hop-pos` (công khai) | GitHub | Chứa cả Phần A và Phần B (thư mục mới `dao-tao/`) |
| Web tổng | PC Windows văn phòng, Node 22, cổng `8787`, ra Internet qua đường hầm Cloudflare `thp-pc` tại `https://posmegatech.com` | Web đào tạo gọi sang để đối chiếu hồ sơ nhân sự |
| Cơ sở dữ liệu web tổng | SQLite qua `node:sqlite` (lớp giả D1 ở `pc/d1*.ts`) | Bảng nhân sự đã chép sẵn từ web nhân sự mỗi đêm |
| Hồ sơ nhân sự (chỉ đọc) | Bảng `hr_employees`, `hr_assignments`, `hr_departments`, `hr_titles`, `hr_levels` (cấu trúc ở `drizzle/0033_hr_copy.sql`) | 355 hồ sơ, tất cả có mã NV. `status='da_nghi'` là đã nghỉ |
| Hàm bỏ dấu tiếng Việt | `foldVi` (mẫu ở `lib/zalo/goi-y-nguoi.ts` nhánh `claude/them-nguoi-zalo`) | So tên không phân biệt dấu/hoa thường |
| Mẫu API nhận Google Sheet bằng khoá | `app/api/marketing/sheet-webhook/route.ts` + `lib/ops/sheet-costs.ts` + `lib/sheet-cost-script.ts` | Chép cách làm cho web đào tạo nhận nội dung sheet |
| Kiểm quyền route web tổng | `lib/auth/access.ts` | Không dùng cho 2 API mới (API mới xác thực bằng khoá máy-với-máy) |
| Google Sheet nội dung | "MEGATECH TỔNG - THÚ Y" (chủ sheet giữ) | 11 tab, xem mục 4 |
| Tài khoản Cloudflare | Gói Free, đang giữ tên miền `posmegatech.com` | Worker `dao-tao` + D1 `dao-tao` + tên miền tuỳ chỉnh `daotao.posmegatech.com` |
| Màu thương hiệu | Xanh logo `#186932` (đậm), `#7dbe34` (sáng), nền sáng | Giao diện web đào tạo |
| Nơi cất khoá | `C:\thp\bi-mat\` trên PC + bản mã hoá trên Google Drive | Cất 3 khoá mới (mục 7). Khoá đặt lên Cloudflare bằng `wrangler secret put` không đọc lại được, nên phải cất bản sao ngay lúc tạo |

**Không dùng:** gói trả phí Cloudflare, CSDL D1 của web tổng, Durable Objects, Queues, R2 trả phí, dịch vụ đăng nhập ngoài, CDN ngoài, Firebase, Supabase, API Pancake, khoá Pancake.

---

## 2. Nhánh và cách nộp

- Lấy gốc từ commit web đang chạy: `ff911508` (nhánh `claude/ten-khong-cat`).
- Nhánh nộp: `codex/dao-tao` (một nhánh cho cả Phần A và B).
- Không sửa: `.github/workflows/*`, `wrangler*.json*`, `migrations/**`, `drizzle/**`, mọi file web tổng ngoài danh sách ở Phần A.
- Trước khi nộp chạy đủ: ở gốc repo `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build`, `pnpm build:pc`; trong `dao-tao/` chạy `pnpm typecheck`, `pnpm test`, `pnpm build`. Không thêm lỗi lint mới.
- Kèm file bàn giao `dao-tao/BAN-GIAO.md`: đã làm gì, lệnh chạy, ảnh chụp 10 màn ở mục 6 (dữ liệu giả).

---

## 3. Phần A: 2 API mới trong web tổng (chỉ đọc, không thêm bảng)

### A1. File mới

| File | Nội dung |
|---|---|
| `lib/dao-tao/xac-minh.ts` | Logic đối chiếu. Không import React |
| `app/api/dao-tao/xac-minh/route.ts` | `POST`, route mỏng gọi lib |
| `app/api/dao-tao/chuc-vu/route.ts` | `GET`, danh sách chức vụ để web đào tạo hiện ô chọn |
| `tests/dao-tao-xac-minh.test.ts` | Test, phải qua đủ bảng ca ở `kiem-thu/ca-xac-minh.json` |

### A2. Xác thực máy-với-máy (web đào tạo trên Cloudflare gọi sang web tổng qua Internet)

- Khoá chung `DAO_TAO_KEY` (32 byte ngẫu nhiên). Web tổng đọc ở biến môi trường; Worker đọc ở secret.
- Mỗi yêu cầu có 2 header:
  - `X-Dao-Tao-Ts`: giờ gửi (giây Unix);
  - `X-Dao-Tao-Sig`: hex của `HMAC-SHA256(DAO_TAO_KEY, ts + "\n" + phương_thức + "\n" + đường_dẫn + "\n" + thân)`.
- Web tổng tính lại và so bằng `crypto.timingSafeEqual`. Lệch giờ quá 60 giây → 401. Cùng chữ ký dùng lần 2 trong 2 phút → 401 (chống gửi lại, nhớ trong bộ nhớ là đủ).
- Thiếu/sai chữ ký → `401 {"error":"Sai chữ ký"}`. Biến `DAO_TAO_KEY` chưa đặt → `503`, không bao giờ cho qua.
- Hàm ký/kiểm đặt ở `lib/dao-tao/ky.ts` (web tổng) và `dao-tao/src/ky.ts` (Worker), cùng test chung bộ vector ở `kiem-thu/ky-vector.json`.

### A3. `POST /api/dao-tao/xac-minh`

Vào:
```json
{ "hoTen": "Nguyễn Văn An", "maNv": "nv001", "chucVu": "Nhân viên Sale" }
```

Ra khi khớp:
```json
{ "khop": true, "maNv": "NV001", "hoTen": "Nguyễn Văn An", "chucVu": "Nhân viên Sale", "boPhan": "sale", "trangThai": "chinh_thuc" }
```

Ra khi không khớp (mọi lý do đều trả **cùng một câu**, để người ngoài không dò được mã nào có thật):
```json
{ "khop": false }
```
Kèm `lyDo` **chỉ ghi vào nhật ký web tổng**, không trả ra: `khong_co_ma`, `sai_ten`, `sai_chuc_vu`, `da_nghi`, `khong_thuoc_sale_cskh`.

Cách đối chiếu (đúng thứ tự):
1. Bỏ khoảng trắng 2 đầu, gộp khoảng trắng giữa. Thiếu 1 trong 3 trường → `400`.
2. **Mã NV**: so không phân biệt hoa thường (`nv001` = `NV001`), bỏ khoảng trắng. Tìm 1 dòng `hr_employees.code`. Không có → không khớp.
3. **Đã nghỉ**: `status='da_nghi'` hoặc `left_on` < hôm nay (giờ VN) → không khớp.
4. **Họ tên**: `foldVi` cả 2 bên rồi so bằng nhau (`nguyen van an` = `Nguyễn Văn An` = `NGUYỄN  VĂN AN`). Không nhận khớp một phần.
5. **Chức vụ**: lấy vai trò đang hiệu lực của người đó trong `hr_assignments` (`start_on` ≤ hôm nay hoặc trống, `end_on` ≥ hôm nay hoặc trống; có nhiều thì ưu tiên `is_primary=1`). Khớp nếu `foldVi(chucVu)` bằng `foldVi` của **tên chức danh** (`hr_titles.name`) **hoặc** **tên cấp** (`hr_levels.name`) của bất kỳ vai trò đang hiệu lực nào.
6. **Bộ phận**: từ `department_id` của vai trò chính, đi ngược lên `parent_id` (tối đa 6 bậc). Gặp tên đơn vị chứa chữ `cskh` (sau `foldVi`, không phân biệt hoa thường) → `cskh`; chứa `sale` → `sale`. Không gặp → xét tên chức danh theo cùng luật. Vẫn không có → không khớp (`khong_thuoc_sale_cskh`).
7. Trả `trangThai`: giá trị `status` thật (vd `chinh_thuc`, `thu_viec`).

Chống dò:
- Sai quá **5 lần trong 15 phút** cho cùng một mã NV → trả `429` trong 15 phút cho mã đó (lưu trong bộ nhớ là đủ).
- Không có API nào liệt kê nhân viên.

Ghi nhật ký (yêu cầu của anh: mọi thao tác liên quan dữ liệu nhân sự đều ghi): mỗi lần gọi ghi 1 dòng `console.info` dạng `[dao-tao] xac-minh ma=NV001 khop=0 lyDo=sai_ten`. Không ghi họ tên người gõ.

### A4. `GET /api/dao-tao/chuc-vu`

Cùng xác thực A2. Ra:
```json
{ "chucVu": ["Leader", "Mentor", "Nhân viên", "Nhân viên CSKH", "Nhân viên Sale"] }
```
= tên mọi `hr_titles` + `hr_levels` đang được ít nhất 1 vai trò hiệu lực dùng, bỏ trùng (theo `foldVi`), xếp A→Z. Không kèm số người.

### A5. Tiêu chí xong Phần A

- Đủ 4 lệnh kiểm ở gốc repo xanh.
- `tests/dao-tao-xac-minh.test.ts` qua **toàn bộ** ca trong `kiem-thu/ca-xac-minh.json` (dữ liệu giả `kiem-thu/hr-gia.sql`).
- Không đổi bất kỳ hành vi nào khác của web tổng (test cũ giữ nguyên số đạt).

---

## 4. Nội dung: lấy từ Google Sheet

### 4.1 Cách lấy: Apps Script đẩy sang

- File mẫu `dao-tao/apps-script/day-noi-dung.gs`. Chủ sheet dán vào Tiện ích → Apps Script, đặt 2 thuộc tính `DAO_TAO_URL` và `DAO_TAO_SHEET_KEY`, bấm chạy 1 lần để cấp quyền.
- Tự chạy: mỗi 1 giờ (trigger theo giờ) + có menu "Đào tạo → Đẩy lên web ngay".
- Mỗi lần gửi **toàn bộ** các tab ở bảng 4.2 dạng:
```json
{ "file": { "id": "<id sheet>", "ten": "MEGATECH TỔNG - THÚ Y" }, "guiLuc": "2026-12-17T15:00:00+07:00",
  "tabs": [ { "ten": "SẢN PHẨM", "gid": 1727344161, "hang": [["STT","TÊN SẢN PHẨM", "..."], ["1","GENTADOX", "..."]] } ] }
```
  `hang` = `getDisplayValues()` của vùng có dữ liệu. Ảnh trong ô: gửi thêm `anh: [{ "hang": 3, "cot": 4, "url": "..." }]` nếu lấy được (`CellImage.getContentUrl()`); không lấy được thì bỏ qua.
- Web đào tạo nhận ở `POST /api/sheet` (header `X-Sheet-Key`), kiểm khoá như mục A2, lưu bản mới vào bảng `noi_dung`, **giữ 10 bản gần nhất** để quay lại được. Gửi lại cùng nội dung thì không tạo bản mới (so SHA-256).
- Thân > 8 MB → `413`. Thiếu tab bắt buộc (SẢN PHẨM) → `422` và **giữ nguyên bản cũ**.

### 4.2 Tab nào vào ngày nào

| Tab (tên đúng trong sheet) | gid | Ngày | Bộ phận | Cách hiện |
|---|---|---|---|---|
| SẢN PHẨM | 1727344161 | 1 | Chung | Thẻ sản phẩm: tên, quy cách, ảnh, thông tin (tách đoạn theo dòng), link tài nguyên. Cột: STT, TÊN SẢN PHẨM, QUY CÁCH, HÌNH ẢNH, THÔNG TIN SẢN PHẨM, LINK TÀI NGUYÊN, GHI CHÚ |
| SALE MYCOS | 1514127411 | 2 | Sale | Kịch bản theo bước: mỗi ô là 1 bước, dòng đầu ô (vd "1. MỞ ĐẦU TẠO THÂN THIỆN") là tiêu đề bước |
| KỊCH BẢN | 1248775350 | 2 | CSKH | Bảng 3 cột: Giai đoạn / Nội dung / Thoại. Giai đoạn để trống = cùng giai đoạn dòng trên |
| CSKH MYCOS | 1017384748 | 2 | CSKH | Như SALE MYCOS |
| GIÁ CSKH LỢN | 1706471123 | 3 | CSKH | Bảng combo, giữ nguyên hàng/cột |
| GIÁ CSKH GÀ | 1362491486 | 3 | CSKH | Như trên |
| BỆNH THƯỜNG GẶP SAU KHI CHĂM SÓC | 1375552233 | Tham khảo | Chung | **Chưa hiện** cho tới khi sếp duyệt lại (xem danh-gia.md mục 3.3). Có công tắc `HIEN_TAB_BENH=0` |
| VACINE CHO LỢN | 1709928574 | Tham khảo | Chung | Bảng mốc ngày tuổi → việc |
| LỊCH CHĂM GÀ | 297953729 | Tham khảo | Chung | Bảng |
| PHÁC ĐỒ GÀ | 1432612457 | Tham khảo | Chung | **Chưa hiện**, cùng lý do, công tắc `HIEN_PHAC_DO=0` |
| KỊCH BẢN VÔ GẠO | 798038742 | 2 | Chung | Anh chốt 18/12 "cứ thêm đi đã": hiện ở Ngày 2 cho cả Sale và CSKH, mục riêng "Kịch bản Vô gạo (lúa)", cách hiện như SALE MYCOS |
| **PANCAKE** (tab mới) | (mới) | 4 | Theo cột | Hướng dẫn dùng Pancake từng bước, xem 4.5 |
| **BÀI TEST** (tab mới) | (mới) | 5 | Theo cột | Ngân hàng câu hỏi, xem 4.3 |
| **CHƯƠNG TRÌNH SALE** (tab mới, nếu có) | (mới) | 3 | Sale | Như GIÁ CSKH. Chưa có tab thì Ngày 3 của Sale hiện "Đang soạn" |

Đọc tab theo **tên**, không theo vị trí. Tên tab có dấu cách thừa đầu/cuối (vd " BỆNH THƯỜNG GẶP…") vẫn phải nhận (so sau khi `trim`).

### 4.3 Tab mới "BÀI TEST" (người phụ trách đào tạo soạn, Claude soạn nháp)

| Cột | Ý nghĩa | Ví dụ |
|---|---|---|
| MÃ | Mã câu, không trùng | SP-001 |
| BỘ PHẬN | `Chung`, `Sale` hoặc `CSKH` | Chung |
| CHỦ ĐỀ | `Sản phẩm`, `Kịch bản`, `Chương trình`, `Pancake` | Sản phẩm |
| CÂU HỎI | | Gentadox cho gia cầm, liều theo nhãn là bao nhiêu? |
| A / B / C / D | 2–4 đáp án (C, D có thể trống) | |
| ĐÁP ÁN | Một chữ A–D | B |
| GIẢI THÍCH | Hiện sau khi nộp bài | Nhãn: 1g/5kg thể trọng |
| BẬT | `x` = dùng, trống = tạm tắt | x |

Câu sai định dạng (thiếu đáp án, đáp án trỏ vào ô trống, trùng mã) → bỏ qua và liệt kê ở trang Quản lý → "Câu hỏi lỗi".

### 4.4 Tab mới "PANCAKE" (Ngày 4: dùng Pancake)

Vì sao Ngày 4: học xong sản phẩm, kịch bản và combo thì mới biết **nhắn gì, ghi gì, lên đơn gì** trên Pancake. Học Pancake trước thì nhân viên chỉ biết bấm nút mà chưa biết bán gì.

Cột tab: `BÀI` (mã, vd PK-01) · `BỘ PHẬN` (Chung/Sale/CSKH) · `TÊN BÀI` · `BƯỚC` (1, 2, 3…) · `LÀM GÌ` (1 câu) · `ẢNH` (ảnh trong ô hoặc link ảnh Drive) · `VIDEO` (link video quay màn hình trên Drive/YouTube không công khai, có thể trống) · `LƯU Ý` (lỗi hay gặp). Mỗi dòng là 1 bước. Web hiện video bằng nút "Xem video" mở tab mới (không nhúng khung).

Web đào tạo **không nối API Pancake, không dùng khoá Pancake**. Thực hành bấm thật chỉ làm trên shop thử của Pancake nếu sếp đồng ý; web chỉ dạy bằng chữ, ảnh, video và câu hỏi.

Dàn bài (anh 17/12: "tất cả thứ mà 1 người CSKH hoặc Sale cần làm"). Người phụ trách đào tạo kiểm lại tên nút theo Pancake bản đang dùng, chụp ảnh/quay video; Claude viết sẵn chữ từng bước.

**Phần chung (Sale + CSKH)**

| Bài | Nội dung |
|---|---|
| PK-01 | Đăng nhập Pancake: tài khoản được cấp, đăng nhập trên máy tính và điện thoại, bật bảo mật 2 lớp, **không chia sẻ tài khoản**, đăng xuất khi dùng máy chung |
| PK-02 | Làm quen giao diện: chọn đúng trang/cửa hàng (POS) mình phụ trách, thanh bên trái, khu hội thoại, khung thông tin khách bên phải, nút tạo đơn, chuông thông báo |
| PK-03 | Hội thoại: lọc chưa đọc / chưa trả lời / được giao cho mình, đánh dấu đã xử lý, chuyển hội thoại cho người khác, trả lời nhanh bằng tin nhắn mẫu, gửi ảnh/video sản phẩm |
| PK-04 | Thông tin khách: tìm khách theo số điện thoại/tên, kiểm trùng khách trước khi tạo mới, cập nhật số điện thoại, địa chỉ đủ xã/huyện/tỉnh, xem lịch sử đơn và hội thoại cũ |
| PK-05 | Thẻ (tag) và ghi chú: gắn thẻ đúng loại (nguồn, tình trạng, loại vật nuôi…), ghi chú khách đúng mẫu công ty sau **mỗi** cuộc gọi/tin nhắn quan trọng |
| PK-06 | Tạo đơn trong hội thoại: chọn sản phẩm, số lượng, combo, quà tặng, phí ship, tiền cọc/chuyển khoản, ghi chú giao hàng, kiểm tra lại tổng tiền và địa chỉ, lưu đơn |
| PK-07 | Trạng thái đơn: ý nghĩa từng trạng thái (mới, chờ xác nhận, đã xác nhận, đang giao, đã nhận, hoàn, huỷ), ai được đổi trạng thái nào, sửa đơn khi khách đổi ý, huỷ đơn đúng lý do |
| PK-08 | Theo dõi giao hàng: tra mã vận đơn, xem đơn đang giao/giao chậm, xử lý khách báo chưa nhận hàng, đơn hoàn |
| PK-09 | **Những việc làm sai làm lệch số trên web tổng**: không ghi chú sau cuộc gọi (web đếm cuộc gọi theo ghi chú), lên đơn dưới tên người khác, tạo trùng khách/trùng đơn, đổi trạng thái sai, quên gắn thẻ nguồn |
| PK-10 | Bảo mật dữ liệu khách: không chụp/gửi số điện thoại khách ra ngoài, không tải danh sách khách, không dùng Zalo cá nhân lưu khách |

**Phần riêng Sale**

| Bài | Nội dung |
|---|---|
| PK-S1 | Nhận khách mới được chia: xem danh sách được giao, thứ tự ưu tiên (khách mới nhắn trước), thời gian phản hồi |
| PK-S2 | Từ tin nhắn đến chốt đơn: hỏi đúng kịch bản Ngày 2, xin số điện thoại, gọi lại, chào combo Ngày 3, lên đơn ngay trong hội thoại |
| PK-S3 | Khách chưa chốt: gắn thẻ lý do, hẹn gọi lại, chuyển sang CSKH đúng cách khi khách đã mua |

**Phần riêng CSKH**

| Bài | Nội dung |
|---|---|
| PK-C1 | Tìm khách cần chăm sóc: lọc khách đã nhận hàng theo ngày, khách đến hạn dùng hết sản phẩm, khách được giao cho mình |
| PK-C2 | Gọi chăm sóc theo kịch bản 5 bước (Ngày 2): hướng dẫn sau mua, theo dõi hiệu quả 3–5 ngày, chăm sóc định kỳ 7–10 ngày; ghi chú từng cuộc gọi |
| PK-C3 | Đơn mua lại và bán thêm: lên đơn cho khách cũ, áp combo CSKH (Ngày 3), kiểm địa chỉ cũ còn đúng không |
| PK-C4 | Xử lý vấn đề: khách phản ánh không hiệu quả, hàng lỗi, giao chậm, muốn đổi trả; ghi chú và chuyển đúng người |

### 4.5 Cấu hình (biến môi trường, đổi không cần sửa code)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `SO_CAU_THI` | 30 | Số câu mỗi đề |
| `TI_LE_CAU` | `Sản phẩm:10,Kịch bản:8,Chương trình:5,Pancake:7` | Số câu theo chủ đề; trong mỗi chủ đề chỉ lấy câu `Chung` + câu của bộ phận mình |
| `DIEM_DAT` | 80 | % đúng để đạt (chờ sếp chốt) |
| `PHUT_THI` | 30 | Thời gian làm bài |
| `SO_LAN_THI` | 3 | Số lần thi tối đa (chờ sếp chốt) |
| `CHO_THI_LAI_GIO` | 24 | Giờ phải chờ giữa 2 lần thi (chờ sếp chốt) |
| `MO_KHOA_THEO_NGAY` | 1 | 1 = học xong ngày trước mới mở ngày sau |
| `QUAN_LY_MA_NV` | (trống) | Danh sách mã NV được vào trang Quản lý, cách nhau dấu phẩy |

---

## 5. Phần B: web đào tạo (thư mục `dao-tao/`)

### 5.1 Công nghệ (cố định, không đổi)

- Chạy trên **Cloudflare Workers** (gói Free), CSDL **D1 riêng** tên `dao-tao`. Cấu hình ở `dao-tao/wrangler.jsonc` (file mới trong thư mục `dao-tao/`, không đụng `wrangler.jsonc` gốc).
- TypeScript strict, gói riêng `dao-tao/package.json` (pnpm). Không thêm phụ thuộc vào `package.json` gốc.
- Máy chủ: **Hono**. Trang dựng sẵn ở máy chủ (HTML), JS phía trình duyệt viết tay, nhỏ (đếm giờ thi, chọn đáp án). Không React, không thư viện giao diện.
- CSS viết tay 1 file, theo màu ở mục 1, cỡ chữ tối thiểu 16px trên điện thoại. Font hệ thống, không CDN ngoài.
- Bảng tạo bằng migration D1 trong `dao-tao/migrations/` (`wrangler d1 migrations apply`).
- Ảnh trong sheet: không lưu ảnh vào D1. Lưu **link** ảnh (Google Drive/ảnh trong ô); ảnh trong ô không có link thì Apps Script chuyển thành ảnh nén ≤ 200 KB, base64 trong JSON, Worker lưu vào D1 bảng `anh` (giới hạn 300 ảnh).
- Không dùng Cron của Worker (không cần). Không gọi ra Internet ngoài 2 API của web tổng.
- Chạy thử ở máy: `pnpm --dir dao-tao dev` (= `wrangler dev --local`, D1 giả cục bộ), không cần tài khoản Cloudflare.
- Test: `vitest` + `@cloudflare/vitest-pool-workers` (chạy trong môi trường Workers thật cục bộ).

### 5.2 Biến môi trường

- Biến thường (`vars` trong `dao-tao/wrangler.jsonc`): `WEB_TONG_URL=https://posmegatech.com` và các biến ở 4.5.
- Secret (`wrangler secret put`, chạy thử thì để trong `dao-tao/.dev.vars`, không commit; có `dao-tao/.dev.vars.example`): `DAO_TAO_KEY`, `SHEET_KEY`, `SESSION_SECRET`.

### 5.3 Bảng dữ liệu

| Bảng | Cột chính |
|---|---|
| `hoc_vien` | `ma_nv` (khoá), `ho_ten`, `chuc_vu`, `bo_phan` (`sale`/`cskh`), `trang_thai`, `lan_dau`, `lan_cuoi` |
| `phien` | `id` (ngẫu nhiên 32 byte), `ma_nv`, `tao_luc`, `het_luc`, `ip`, `trinh_duyet` |
| `tien_do` | `ma_nv`, `ngay` (1–4), `muc` (mã sản phẩm/bước đã xem), `xem_luc` — khoá (`ma_nv`,`ngay`,`muc`) |
| `on_nhanh` | `ma_nv`, `ngay`, `lan`, `dung`, `tong`, `luc` (5 câu cuối mỗi ngày 1–4) |
| `bai_thi` | `id`, `ma_nv`, `bo_phan`, `bat_dau`, `het_han`, `nop_luc`, `so_dung`, `tong`, `dat` (0/1), `ban_noi_dung` |
| `cau_bai_thi` | `bai_thi_id`, `thu_tu`, `ma_cau`, `thu_tu_dap_an` (đáp án đã trộn), `chon`, `dung` |
| `noi_dung` | `id`, `nhan_luc`, `sha256`, `json`, `dang_dung` (0/1) |
| `nhat_ky` | `luc`, `ma_nv` (có thể trống), `viec`, `chi_tiet` (JSON ngắn), `ip` |

### 5.4 Đăng nhập (`/dang-nhap`)

1. Form 3 ô: **Họ và tên**, **Mã nhân viên**, **Chức vụ** (ô chọn, danh sách lấy từ A4, lưu tạm 1 giờ).
2. Gửi → máy chủ gọi A3. Web tổng không trả lời trong 5 giây → báo "Chưa kiểm tra được hồ sơ, thử lại sau ít phút", ghi nhật ký `xac_minh_loi`.
3. `khop:false` → câu duy nhất: **"Thông tin chưa khớp hồ sơ nhân sự. Kiểm tra lại hoặc liên hệ HR."** Không nói sai ô nào.
4. `429` → "Nhập sai nhiều lần, thử lại sau 15 phút."
5. `khop:true` → tạo/cập nhật `hoc_vien` (lấy họ tên, chức vụ, bộ phận **theo web tổng trả về**, không theo chữ người gõ), tạo `phien` 12 giờ, cookie `dt_phien` HttpOnly, Secure, SameSite=Lax, Path=/.
6. Mỗi người **chỉ 1 phiên** còn hạn: đăng nhập mới thì phiên cũ hết hạn (ghi nhật ký `phien_bi_thay`). Lý do: hạn chế học/thi hộ.
7. Mỗi lần tải trang có phiên: nếu lần xác minh gần nhất > 12 giờ thì gọi lại A3 (người vừa nghỉ việc sẽ bị đẩy ra).

### 5.5 Các màn

| # | Đường dẫn | Nội dung | Ai thấy |
|---|---|---|---|
| 1 | `/dang-nhap` | Form 5.4 | Mọi người |
| 2 | `/` | Lời chào (họ tên, bộ phận). 5 thẻ Ngày 1–5: đã xong ✓ / đang học (thanh % mục đã xem) / khoá 🔒 (ghi "Học xong Ngày N để mở") | Học viên |
| 3 | `/ngay/1` | Danh sách sản phẩm dạng thẻ (ảnh nếu có, nếu không thì ô chữ cái đầu màu xanh). Bấm thẻ mở chi tiết. Mở chi tiết = đánh dấu đã xem. Thanh tìm kiếm theo tên | Cả 2 bộ phận |
| 4 | `/ngay/2` | Kịch bản của bộ phận mình: thanh bước bên trái (điện thoại: trên cùng), nội dung bước bên phải, nút "Bước tiếp" | Theo bộ phận |
| 5 | `/ngay/3` | Chương trình bán hàng của bộ phận mình, bảng cuộn ngang trong khung riêng | Theo bộ phận |
| 5b | `/ngay/4` | Hướng dẫn Pancake của bộ phận mình: danh sách bài (mục 4.4), mỗi bài là các bước đánh số, mỗi bước 1 câu + 1 ảnh chụp màn hình (ảnh trong tab PANCAKE). Bấm ảnh để phóng to. Nút "Bài tiếp" | Theo bộ phận |
| 6 | `/ngay/N/on-tap` | 5 câu ôn nhanh ngẫu nhiên từ chủ đề của ngày đó (BÀI TEST). **Xem hết mục + ôn nhanh đúng ≥ 3/5 = xong ngày**. Ôn lại không giới hạn | Học viên |
| 7 | `/ngay/5` | Giải thích luật thi (số câu, thời gian, điểm đạt, số lần còn lại, giờ được thi lại). Nút "Bắt đầu thi" | Xong Ngày 1–4 |
| 8 | `/thi/:id` | Mỗi lần 1 câu, nút Trước/Sau, ô số câu (đã làm tô xanh), đồng hồ đếm ngược. Chọn đáp án lưu ngay lên máy chủ. Nút "Nộp bài" có bước xác nhận **trong trang** (không dùng `confirm()`). Hết giờ tự nộp | Người làm bài |
| 9 | `/thi/:id/ket-qua` | Điểm, Đạt/Chưa đạt (xanh/đỏ), danh sách câu sai kèm đáp án đúng + giải thích | Người làm bài + Quản lý |
| 10 | `/quan-ly` | Bảng học viên: mã NV, họ tên, bộ phận, ngày đang học, lần thi, điểm cao nhất, Đạt/Chưa. Lọc bộ phận/trạng thái. Tab "Nội dung" (bản sheet đang dùng, giờ nhận, nút "Dùng bản trước"), tab "Câu hỏi lỗi", tab "Nhật ký" (500 dòng mới nhất, lọc theo mã NV). Nút tải CSV bảng học viên | `QUAN_LY_MA_NV` |

Giao diện: nền sáng, chữ đen, nút chính xanh `#186932`, chỉ dùng xanh lá cho Đạt/đã xong và đỏ cho Chưa đạt/lỗi. Không thanh cuộn ngang toàn trang ở màn 360px. Mỗi màn có đủ trạng thái: đang tải, rỗng ("Nội dung đang được cập nhật"), lỗi (nút Thử lại).

### 5.6 Luật thi (máy chủ quyết định hết)

- Đề tạo khi bấm "Bắt đầu thi": chọn ngẫu nhiên theo `TI_LE_CAU` từ câu `BẬT`, đúng bộ phận; thiếu câu thì lấy tối đa có thể và ghi cảnh báo ở Quản lý. Trộn thứ tự câu và thứ tự đáp án.
- **Đáp án đúng không bao giờ gửi xuống trình duyệt trước khi nộp.** HTML/JSON trang thi chỉ có chữ câu hỏi và đáp án.
- Một người chỉ có 1 bài đang làm. Mở lại trang thi → tiếp tục bài đó, đồng hồ tính theo giờ máy chủ.
- Nộp sau `het_han` + 30 giây → không nhận câu trả lời mới, chấm theo những gì đã lưu.
- Đếm lần thi, kiểm `SO_LAN_THI` và `CHO_THI_LAI_GIO` ở máy chủ. Đã Đạt thì không thi lại.
- Bài thi gắn với bản nội dung lúc bắt đầu (`ban_noi_dung`): sheet đổi giữa chừng không làm hỏng bài.

### 5.7 Nhật ký (bắt buộc, theo yêu cầu anh 17/12)

Ghi 1 dòng `nhat_ky` cho: đăng nhập thành công/không khớp/lỗi, phiên bị thay, đăng xuất, mở sản phẩm, xong ngày, ôn nhanh, bắt đầu thi, mỗi lần chọn đáp án, nộp bài (tự/hết giờ), nhận nội dung sheet (bản mới/bị từ chối), quản lý xem/tải CSV/đổi bản nội dung. Không xoá nhật ký từ giao diện.

### 5.8 API nội bộ của web đào tạo (bộ kiểm thử gọi đúng các đường này, đúng dạng này)

Mọi API trả JSON. Lỗi trả `{ "error": "<câu tiếng Việt>" }` với mã 4xx/5xx. `chon` / `traLoi` dùng **số thứ tự đáp án trong mảng `dapAn` đã trộn, đếm từ 0**.

| Phương thức | Đường dẫn | Vào | Ra |
|---|---|---|---|
| POST | `/api/dang-nhap` | `{hoTen, maNv, chucVu}` | `200 {ok:true}` + cookie `dt_phien`; `401` không khớp (câu ở 5.4.3); `429`; `503` web tổng lỗi |
| POST | `/api/dang-xuat` | | `200` |
| GET | `/api/toi` | | `{maNv, hoTen, boPhan, ngay:[{ngay:1..5, xong, phanTram, khoa}]}` |
| GET | `/api/ngay/:n` (n=1–4) | | `{ngay, muc:[{id, tieuDe, noiDung, anh?, video?}]}` chỉ nội dung của bộ phận mình; `403` nếu ngày khoá |
| POST | `/api/ngay/:n/xem` | `{muc:"<id>"}` | `{phanTram}` |
| POST | `/api/ngay/:n/on-tap` | | `{id, cau:[{thuTu, cauHoi, dapAn:[...]}]}` 5 câu đúng chủ đề ngày (1 Sản phẩm, 2 Kịch bản, 3 Chương trình, 4 Pancake) |
| POST | `/api/on-tap/:id/nop` | `{traLoi:[{thuTu, chon}]}` | `{dung, tong, xongNgay}` |
| POST | `/api/thi` | | Tạo hoặc tiếp tục bài: `{id, hetHan, cau:[{thuTu, cauHoi, dapAn:[...], chon?}]}`. Không có đáp án đúng, không có giải thích. `409 {error, thiLaiLuc?}` khi chưa được thi |
| POST | `/api/thi/:id/chon` | `{thuTu, chon}` | `200`; `409` hết giờ; `404` bài không phải của mình |
| POST | `/api/thi/:id/nop` | | `{soDung, tong, dat, sai:[{cauHoi, dapAnDung, giaiThich}]}` |
| GET | `/api/thi/:id/ket-qua` | | Như trên (người làm bài + quản lý) |
| POST | `/api/sheet` | Thân mục 4.1, header `X-Sheet-Key` | `{ok, ban, moi:true/false}`; `401`; `413`; `422` |
| GET | `/api/quan-ly/hoc-vien` | | `{hocVien:[{maNv, hoTen, boPhan, ngayDangHoc, soLanThi, diemCaoNhat, dat}]}` |
| GET | `/api/quan-ly/cau-loi` | | `{cauLoi:[{ma, lyDo}]}` |
| GET | `/api/quan-ly/nhat-ky?maNv=` | | `{dong:[{luc, maNv, viec, chiTiet}]}` 500 dòng mới nhất |
| GET | `/suc-khoe` | | `{ok, ban, nhanLuc}` — không cần đăng nhập |

Mã `viec` trong nhật ký (cố định): `dang_nhap`, `dang_nhap_khong_khop`, `dang_nhap_loi`, `phien_bi_thay`, `dang_xuat`, `xem_muc`, `xong_ngay`, `on_tap`, `bat_dau_thi`, `chon_dap_an`, `nop_bai`, `nhan_sheet`, `tu_choi_sheet`, `quan_ly_xem`, `quan_ly_tai_csv`, `quan_ly_doi_ban`.

**Chế độ thử (chỉ để chạy bộ kiểm thử):** khi biến `CHE_DO_THU=1`, máy chủ nhận header `X-Gio-Thu` (giờ ISO, vd `2026-12-18T09:00:00+07:00`) và dùng giờ đó thay cho giờ thật ở mọi chỗ của web đào tạo (hết giờ thi, chờ thi lại, phiên 12 giờ). Chữ ký gửi web tổng luôn dùng giờ thật. Bản thật **không** đặt `CHE_DO_THU`, header này bị bỏ qua (ca B31).

---

## 6. Ảnh phải nộp trong BAN-GIAO.md (dữ liệu giả, máy tính 1440px + điện thoại 390px)

1 Đăng nhập · 2 Không khớp · 3 Trang chủ (Ngày 2–5 khoá) · 4 Ngày 1 danh sách · 5 Ngày 1 chi tiết sản phẩm · 6 Ngày 2 Sale · 7 Ngày 2 CSKH · 8 Ngày 4 Pancake · 9 Ôn nhanh · 10 Đang thi · 11 Kết quả · 12 Quản lý.

---

## 7. Phần C: đưa lên (Claude làm sau khi kiểm đạt, không phải việc của bên ngoài)

1. Kiểm tài khoản Cloudflare còn tạo Worker/D1 được (tài khoản đang gói Free, có khoản nợ cũ chưa xử lý). Bị chặn thì báo anh ngay và chờ anh chọn đường khác (vd chạy trên PC); không tự đổi.
2. Tạo 3 khoá `DAO_TAO_KEY`, `SHEET_KEY`, `SESSION_SECRET`; cất ngay vào `C:\thp\bi-mat\` + bản mã hoá Drive; ghi tên vào sổ khoá (không ghi giá trị). Đặt lên Worker bằng `wrangler secret put`.
3. Đặt `DAO_TAO_KEY` vào biến web tổng, lên bản web tổng có Phần A (ngoài giờ báo cáo, có đường quay lại).
4. Tạo D1 `dao-tao`, chạy migration, deploy Worker, gắn tên miền tuỳ chỉnh `daotao.posmegatech.com`.
5. Sao lưu D1 `dao-tao` mỗi đêm (`wrangler d1 export`) về PC cùng chỗ sao lưu web tổng.
6. Đưa chủ sheet file Apps Script + 2 thuộc tính; tạo tab BÀI TEST, PANCAKE.
7. Thử thật bằng tài khoản của anh, báo anh.

### 7.1 Ước chi phí Cloudflare (gói Free, mỗi ngày)

| Mục | Mức miễn phí/ngày | Ước dùng (50 người học cùng lúc, mỗi người 200 lần bấm/ngày) |
|---|---|---|
| Lượt gọi Worker | 100.000 | ~10.000 + 24 lần Apps Script |
| D1 đọc dòng | 5.000.000 | ~200.000 |
| D1 ghi dòng | 100.000 | ~15.000 (nhật ký + tiến độ + câu trả lời) |
| D1 dung lượng | 5 GB | < 100 MB (cả ảnh nén) |

Vượt mức miễn phí thì Worker báo lỗi chứ **không tự tính tiền** (gói Free không có trả theo mức dùng). Mọi câu SQL phải có chỉ mục theo `ma_nv`; bảng `nhat_ky` có chỉ mục theo `luc`. Không có câu nào quét toàn bảng ở trang học viên.

## 8. Việc ngoài code (chờ người)

- Sếp/người chuyên môn sửa nội dung theo danh-gia.md mục 3 (liều, ngưng thuốc, tab Bệnh). Chưa sửa thì 2 tab Bệnh, Phác đồ để tắt.
- Sếp chốt: điểm đạt, số lần thi lại, ai là quản lý, kết quả báo cho ai (danh-gia.md mục 6).
- Claude soạn nháp ~80 câu cho tab BÀI TEST (cả phần Pancake) sau khi nội dung đã sửa.
- Người phụ trách đào tạo chụp ảnh Pancake cho tab PANCAKE theo dàn bài 4.4 (che tên, số điện thoại khách trước khi chụp).

---

## 9. Bộ kiểm thử của Claude (dùng để nghiệm thu bản nộp)

Nằm ở `kiem-thu/` cạnh file này. Bên ngoài **được xem và nên tự chạy trước khi nộp**.

| File | Dùng để |
|---|---|
| `kiem-thu/ky-vector.json` | Bộ vector chữ ký HMAC (mục A2), cả 2 phía phải ra đúng |
| `kiem-thu/hr-gia.sql` | 11 nhân viên giả (mã TNV001–TNV011) + phòng ban, chức danh, cấp giả, nạp vào CSDL thử của web tổng |
| `kiem-thu/ca-xac-minh.json` | 24 ca đối chiếu (vào → khớp/bộ phận mong đợi). Phần A phải qua 100% |
| `kiem-thu/tao-sheet-gia.mjs` → `sheet-gia.json` | Nội dung sheet giả: 4 sản phẩm, kịch bản Sale/CSKH, chương trình, 4 bài Pancake, 52 câu hỏi dùng được + 2 câu tắt + 3 câu lỗi; tên tab "SẢN PHẨM " có dấu cách thừa cuối |
| `kiem-thu/chay.mjs` | Chạy toàn bộ ca A và B qua HTTP, in Đạt / Chưa đạt / Kiểm tay từng ca |
| `kiem-thu/README.md` | Cách dựng web tổng thử + web đào tạo thử và chạy |

Lệnh: `node docs/plans/2026-12-17-dao-tao/kiem-thu/chay.mjs --web-tong http://127.0.0.1:5199 --dao-tao http://127.0.0.1:5296 --key <khoá thử> --sheet-key <khoá thử>`.

### 9.1 Danh sách ca nghiệm thu

**Phần A — web tổng (A1–A12)**
- A1 Khớp đủ 3 trường → `khop:true`, đúng `boPhan`.
- A2 Mã NV chữ thường, có khoảng trắng → vẫn khớp.
- A3 Họ tên không dấu / viết hoa / thừa dấu cách → vẫn khớp.
- A4 Họ tên thiếu 1 chữ → không khớp.
- A5 Sai chức vụ → không khớp.
- A6 Chức vụ = tên cấp (vd "Leader") thay vì tên chức danh → khớp.
- A7 Người đã nghỉ (`da_nghi`) → không khớp. Người có `left_on` hôm qua → không khớp.
- A8 Người phòng Kế toán → không khớp. Người team con thuộc phòng CSKH → `cskh`.
- A9 Mã không tồn tại và tên sai → **cùng một** thân trả lời `{"khop":false}` (so từng byte).
- A10 Thiếu chữ ký / sai chữ ký → 401. Không đặt `DAO_TAO_KEY` → 503.
- A11 Giờ ký lệch 61 giây → 401. Gửi lại đúng yêu cầu cũ lần 2 → 401.
- A12 Sai 6 lần liên tiếp cùng mã → lần thứ 6 nhận 429.

**Phần B — web đào tạo (B1–B30)**
- B1 Đăng nhập khớp → có cookie HttpOnly + Secure, `/api/toi` đúng bộ phận.
- B2 Không khớp → 401 với đúng câu ở 5.4.3.
- B3 Web tổng tắt → 503, câu "Chưa kiểm tra được hồ sơ…".
- B4 Đăng nhập lần 2 ở trình duyệt khác → phiên cũ bị từ chối (401).
- B5 Không có phiên → mọi `/api/*` (trừ đăng nhập, sheet, sức khoẻ) trả 401; trang chuyển về `/dang-nhap`.
- B6 Học viên mới: Ngày 1 mở, Ngày 2–5 khoá; `GET /api/ngay/2` → 403.
- B7 Xem hết sản phẩm + ôn nhanh 3/5 → Ngày 1 xong, Ngày 2 mở.
- B8 Ôn nhanh 2/5 → chưa xong ngày.
- B9 Sale thấy kịch bản SALE MYCOS, không thấy KỊCH BẢN CSKH; CSKH ngược lại.
- B10b Sale chỉ thấy bài Pancake `Chung` + `Sale`; CSKH chỉ thấy `Chung` + `CSKH`; ảnh bước hiện được.
- B10 Tab Bệnh, Phác đồ không xuất hiện ở bất kỳ API/trang nào khi công tắc = 0.
- B11 Tạo bài thi: đúng 30 câu (10 Sản phẩm, 8 Kịch bản, 5 Chương trình, 7 Pancake; chỉ câu Chung + của bộ phận mình), không trùng câu, không có câu `BẬT` trống, không có câu lỗi.
- B12 Thân JSON và HTML trang thi **không chứa** chuỗi đáp án đúng/giải thích của bất kỳ câu nào.
- B13 Hai lần tạo đề cho 2 người khác nhau → thứ tự câu hoặc đáp án khác nhau.
- B14 Gọi `/api/thi` lần 2 khi đang làm → trả lại đúng bài cũ, `hetHan` không đổi.
- B15 Chọn đáp án sau hết giờ + 30 giây → bị từ chối; nộp → chấm theo câu đã lưu.
- B16 Làm đúng 24/30 (80%) → Đạt; 23/30 → Chưa đạt.
- B17 Thi lại trước 24 giờ → bị từ chối, báo giờ được thi lại.
- B18 Hết 3 lần → không cho thi, báo liên hệ quản lý.
- B19 Đã Đạt → không cho thi lại.
- B20 Kết quả liệt kê đúng các câu sai + đáp án đúng + giải thích.
- B21 Học viên gọi API bài thi của người khác → 403/404.
- B22 `/api/sheet` sai khoá → 401; đúng khoá → bản mới; gửi lại y hệt → không tạo bản mới.
- B23 Gửi sheet thiếu tab SẢN PHẨM → 422, bản đang dùng giữ nguyên.
- B24 Tên tab có dấu cách đầu/cuối vẫn nhận.
- B25 3 câu lỗi trong sheet giả bị bỏ qua và hiện ở "Câu hỏi lỗi".
- B26 Đổi nội dung sheet khi đang thi → bài đang thi không đổi câu.
- B27 Người không trong `QUAN_LY_MA_NV` → `/quan-ly` và `/api/quan-ly/*` trả 403.
- B28 Mọi việc ở 5.7 đều có dòng nhật ký tương ứng sau khi chạy hết kịch bản.
- B29 Màn điện thoại 360px: không thanh cuộn ngang toàn trang ở 12 màn mục 6.
- B31 Không đặt `CHE_DO_THU` → header `X-Gio-Thu` không có tác dụng.
- B30 Tìm chuỗi thô trong mã nguồn và các file đã commit: không có khoá, không có số điện thoại, không có giá thật, không có tên/mã nhân viên thật.

Bản nộp **Đạt** khi: 44/44 ca Đạt + đủ lệnh kiểm xanh + đủ 12 ảnh. Thiếu ca nào, Claude ghi lại vào file việc sửa (một file .md, như các lần sửa app) gửi lại.
