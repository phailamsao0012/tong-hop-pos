# Web đào tạo: việc sửa lần 3 (18/12/2026)

Nền: nhánh `codex/dao-tao`, commit `40ffd2e5` (đã kiểm đạt lần 2, đang chạy thật).
Nộp: đẩy tiếp lên `codex/dao-tao`. Chỉ sửa trong thư mục `dao-tao/`. **Không sửa file nào của web tổng.**

## Vì sao phải sửa

Chủ hệ thống (anh Vũ) cần vào web để thử và quản lý, nhưng hiện không vào được:

- Muốn vào trang Quản lý vẫn phải đăng nhập bằng Họ tên + Mã NV + Chức vụ khớp hồ sơ nhân sự.
- Web tổng chỉ trả "khớp" cho người thuộc Sale hoặc CSKH (`lib/dao-tao/xac-minh.ts`, đoạn loại `khong_thuoc_sale_cskh`). Chủ hệ thống, giám đốc, HR không thuộc 2 bộ phận này nên bị từ chối, dù có mã trong `QUAN_LY_MA_NV`.

## V2. Chế độ admin (đăng nhập riêng, không cần mã NV)

### V2.1 Đăng nhập admin

- Trang mới `/quan-tri` : 1 ô **Mật khẩu admin** + nút Vào. Trang `/dang-nhap` có 1 dòng chữ nhỏ ở cuối "Quản trị" dẫn tới `/quan-tri`.
- API mới `POST /api/quan-tri/dang-nhap` thân `{matKhau}`:
  - so với secret mới `ADMIN_MAT_KHAU` bằng so sánh hằng thời gian (băm SHA-256 hai bên rồi so, không so chuỗi trực tiếp);
  - đúng: `200 {ok:true}` + cookie `dt_phien` (cùng cờ `HttpOnly; Secure; SameSite=Lax`, hạn 12 giờ), phiên mang cờ admin;
  - sai: `401 {"error":"Mật khẩu không đúng."}`;
  - sai 5 lần trong 15 phút (tính theo IP `CF-Connecting-IP`, lưu trong D1 hoặc bảng `nhat_ky`, **không** lưu RAM): `429 {"error":"Nhập sai nhiều lần, thử lại sau 15 phút."}`;
  - chưa đặt `ADMIN_MAT_KHAU` hoặc ngắn hơn 12 ký tự: `503 {"error":"Chưa bật chế độ admin."}`, trang `/quan-tri` hiện đúng câu này. Không có mật khẩu mặc định.
- **Không gọi web tổng** khi đăng nhập admin và khi xác minh lại sau 12 giờ.
- Admin không nằm trong bảng `hoc_vien` kiểu học viên thường: không hiện trong danh sách học viên, không vào file CSV, không tính vào thống kê. Cách lưu do bên làm chọn (vd cột `la_admin` ở bảng `phien`, hoặc mã cố định `ADMIN` bị lọc khỏi mọi truy vấn quản lý), miễn đạt các ca kiểm ở dưới. Nếu cần đổi bảng thì thêm file `migrations/0002_*.sql`, không sửa `0001`.
- Nhiều phiên admin cùng lúc được phép (không áp luật "1 người 1 phiên" cho admin).

### V2.2 Admin làm được gì

1. **Mọi thứ của trang Quản lý** (`/quan-ly` và mọi `/api/quan-ly/*`): admin luôn được vào, không cần có mã trong `QUAN_LY_MA_NV`. Người có mã trong `QUAN_LY_MA_NV` vẫn vào như cũ.
2. **Xem thử như học viên**: ở đầu mọi trang học có thanh "Đang xem thử với vai: **Sale | CSKH**" để bấm đổi. Lưu lựa chọn trong phiên (API `POST /api/quan-tri/vai` thân `{boPhan:"sale"|"cskh"}`). `/api/toi` trả thêm `laAdmin:true` và `boPhan` theo vai đang chọn (mặc định `sale`).
3. **Mở khoá hết**: với admin, Ngày 1–5 luôn mở (`khoa:false`), không cần xem hết mục hay ôn nhanh. Admin vẫn bấm xem mục, làm ôn nhanh được để thử giao diện.
4. **Thi thử không giới hạn**: admin vào Ngày 5 thi bao nhiêu lần cũng được, không phải chờ 24 giờ, không bị trần 3 lần. Luật trong 1 bài thi giữ nguyên (30 câu, 30 phút, không lộ đáp án trước khi nộp, chặn chọn muộn).
5. **Không làm bẩn số liệu**: tiến độ, ôn nhanh, bài thi của admin không xuất hiện ở `/api/quan-ly/hoc-vien`, CSV, và không tính vào bất kỳ con số nào của học viên thật.
6. **Nút "Xoá dữ liệu thử của tôi"** ở trang Quản lý, chỉ admin thấy: xoá tiến độ + ôn nhanh + bài thi của chính admin (API `POST /api/quan-tri/xoa-thu`). Không đụng dữ liệu học viên.

7. **Nút "Thoát admin"** ở thanh đổi vai và trang Quản lý: gọi `POST /api/dang-xuat` như học viên, huỷ phiên admin ngay.

### V2.3 Admin KHÔNG được

- Không sửa, không xoá tiến độ hay bài thi của học viên.
- Không xem đáp án đúng của bài đang thi (kể cả bài của admin) trước khi nộp.
- Không có đường nào đổi mật khẩu admin trên web (đổi bằng `wrangler secret put`).

### V2.4 Nhật ký (thêm mã `viec`)

`quan_tri_dang_nhap`, `quan_tri_sai_mat_khau`, `quan_tri_doi_vai`, `quan_tri_xoa_thu`. Không bao giờ ghi mật khẩu (kể cả mật khẩu sai) vào nhật ký hay `console`.

### V2.5 Cấu hình

- Secret mới: `ADMIN_MAT_KHAU`. Thêm vào `.dev.vars.example` (giá trị mẫu rõ là giả) và mục biến môi trường trong `BAN-GIAO.md`.
- Không thêm biến thường nào.

## Bên làm phải tự kiểm và ghi vào BAN-GIAO.md

Thêm test vào `dao-tao/tests/dao-tao.test.ts` (tên ca như dưới) và chạy lại toàn bộ test cũ, 0 trượt:

| Ca | Phải đúng |
|---|---|
| V2a | Chưa đặt `ADMIN_MAT_KHAU`: `POST /api/quan-tri/dang-nhap` trả 503, không tạo phiên |
| V2b | Mật khẩu sai trả 401; sai 6 lần liên tiếp thì lần 6 trả 429; mật khẩu đúng trong lúc đang khoá vẫn 429 |
| V2c | Mật khẩu đúng: 200 + cookie đủ `HttpOnly`, `Secure`; `/api/toi` có `laAdmin:true`; **không có lượt gọi nào sang web tổng** |
| V2d | Admin gọi `/api/ngay/1`…`/api/ngay/4` và `POST /api/thi` ngay sau khi đăng nhập đều 200 (không 403) |
| V2e | Đổi vai sang CSKH thì `/api/ngay/2` có nội dung CSKH và không có nội dung riêng Sale; đổi lại Sale thì ngược lại |
| V2f | Admin thi và nộp 4 lần liên tiếp không bị 409 |
| V2g | Sau khi admin học và thi: `/api/quan-ly/hoc-vien` và file CSV không có dòng nào của admin; số học viên không đổi |
| V2h | Admin vào được mọi `/api/quan-ly/*` khi `QUAN_LY_MA_NV` để trống; học viên thường vẫn 403 |
| V2i | Học viên thường gọi `/api/quan-tri/vai`, `/api/quan-tri/xoa-thu` trả 403; chưa đăng nhập trả 401 |
| V2j | `POST /api/quan-tri/xoa-thu` xoá hết dữ liệu thử của admin, dữ liệu 1 học viên thường có sẵn giữ nguyên |
| V2k | Sau cả bộ test, không dòng `nhat_ky` nào chứa chuỗi mật khẩu thử (đúng lẫn sai) |
| V2m | Admin bấm Thoát: `POST /api/dang-xuat` trả 200, sau đó `/api/toi` và `/api/quan-ly/hoc-vien` trả 401 với cookie cũ |
| V2l | Các ca cũ về học viên không đổi: mở khoá theo ngày, 3 lần thi, chờ 24 giờ, 1 người 1 phiên |

Ảnh nộp thêm (dữ liệu giả, máy tính 1440px + điện thoại 390px): trang `/quan-tri`, trang chủ khi là admin (có thanh đổi vai), Ngày 2 vai CSKH, trang Quản lý có nút "Xoá dữ liệu thử của tôi".

## Không làm trong lần này

- Không đổi luật đối chiếu hồ sơ của học viên, không sửa web tổng.
- Không thêm tính năng sửa nội dung bài học trên web (nội dung vẫn lấy từ Google Sheet).
