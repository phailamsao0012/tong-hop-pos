# Bàn giao: Web đào tạo Thú y 5 ngày (`daotao.posmegatech.com`)

Ngày bàn giao lần 1: 17/12/2026 (`638adf4d`, `05e0d762`) · Cập nhật sửa lần 2: 18/12/2026 (commit mã nguồn `6976317a`) · Nhánh: `codex/dao-tao` (tách từ gốc `ff911508`).  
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
