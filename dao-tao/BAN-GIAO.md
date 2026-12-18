# Bàn giao: Web đào tạo Thú y 5 ngày (`daotao.posmegatech.com`)

Ngày bàn giao lần 1: 17/12/2026 (`638adf4d`, `05e0d762`) · Sửa lần 2: 18/12/2026 (`6976317a`, `40ffd2e5`) · Sửa lần 3: 18/12/2026 (commit mã nguồn `0c5a0bf5`) · Nhánh: `codex/dao-tao` (tách từ gốc `ff911508`).  
Toàn bộ ảnh chụp và dữ liệu kiểm thử trong tài liệu này đều là **dữ liệu giả** (`TNV001`–`TNV011`, `THỬ ALPHA`–`THỬ DELTA`).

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
- **Kiến trúc**: Cloudflare Workers + Hono + D1 riêng (`dao-tao/wrangler.jsonc`, migration tại `dao-tao/migrations/0001_init.sql`), TypeScript strict, HTML dựng sẵn tại máy chủ, 1 file CSS viết tay (`dao-tao/src/css.ts`) theo màu thương hiệu `#186932` / `#7dbe34`, cỡ chữ tối thiểu `16px`, không thanh cuộn ngang toàn trang ở màn `360px`.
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
