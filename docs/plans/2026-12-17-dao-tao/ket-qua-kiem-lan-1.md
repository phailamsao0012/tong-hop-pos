# Kết quả kiểm web đào tạo lần 1 (18/12/2026)

Bản kiểm: nhánh `codex/dao-tao`, commit `638adf4d` (nền `ff911508`), 52 tệp.
Cách kiểm: dựng web tổng thử + web đào tạo thử (`wrangler dev`, `CHE_DO_THU=1`) bằng dữ liệu giả TNV001–TNV011, chạy bộ kiểm thử `kiem-thu/chay.mjs` theo [plan.md](plan.md) mục 9.

## Kết luận: ĐẠT

- Bộ kiểm thử: **60 dòng đạt, 0 chưa đạt** (đủ 44 ca A1–A12, B1–B31; một số ca có nhiều dòng).
- 4 ca kiểm tay đều đạt:
  - A10-503: web tổng thiếu `DAO_TAO_KEY` thì cả `/xac-minh` và `/chuc-vu` trả 503 "Chưa cấu hình khoá đào tạo".
  - B3: tắt web tổng rồi đăng nhập web đào tạo thì trả 503 "Chưa kiểm tra được hồ sơ, thử lại sau ít phút."
  - B31: `X-Gio-Thu` chỉ được nhận khi `CHE_DO_THU=1` (`dao-tao/src/types.ts` dòng 152–155); bản thật bỏ qua.
  - B30: không có SĐT, email, khoá, giá tiền, tên người thật trong mã; ảnh và dữ liệu chỉ dùng TNV/THỬ.
- B29: 8 trang ở màn 360px không tràn ngang.
- Web tổng: typecheck đạt, test 1326/1326, lint 1163 (bằng nền, không có lỗi mới ở tệp đào tạo), build và build:pc đạt. Web đào tạo: typecheck đạt, test riêng 2/2 đạt.

## Phần chạm web tổng
- 2 route `app/api/dao-tao/xac-minh`, `chuc-vu`; `lib/dao-tao/xac-minh.ts`, `lib/dao-tao/ky.ts`; 1 test.
- `worker.ts` thêm 1 dòng: `/api/dao-tao/*` đi đường máy-với-máy (cùng kiểu `/api/hr/*`), không qua cổng phiên đăng nhập. Đã kiểm: không ký hoặc ký sai thì 401, thiếu khoá thì 503, lệch giờ quá 60 giây thì 401, gửi lại cùng chữ ký thì 401. Chỉ đọc bảng `hr_*`, trả về không có SĐT hay email.

## Nên sửa (nhỏ, không chặn)
1. Web đào tạo chỉ có 2 test riêng (`dao-tao/tests/dao-tao.test.ts`). Nên thêm test cho chấm thi, khoá thi lại 24 giờ, mở khoá theo ngày.
2. Chống dò mã (5 lần sai / 15 phút) và chống gửi lại chữ ký đang nhớ trong bộ nhớ máy chủ: khởi động lại web tổng là mất. Chấp nhận được vì web tổng chạy 1 tiến trình trên PC; ghi rõ trong tài liệu vận hành.

## Trước khi lên thật (việc của bên em, không phải bên làm)
- Sửa nội dung sheet theo [danh-gia.md](danh-gia.md) mục 3 (liều thuốc, ngưng thuốc, tab Bệnh). Web đọc thẳng sheet, nên sheet sai là nhân viên học sai.
- Thêm tab BÀI TEST, PANCAKE theo plan mục 4.3–4.4.
- Tạo D1 thật `dao-tao` (wrangler đang để id giả `0000…`), đặt `DAO_TAO_KEY`, `SHEET_KEY`, `SESSION_SECRET`, `QUAN_LY_MA_NV`; cất bản sao khoá ở `C:\thp\bi-mat\` + Drive.
- Chờ sếp trả lời 5 câu ở danh-gia.md mục 6: ai học, điểm đậu / thi lại, ai duyệt chuyên môn, kết quả báo ai, tab Vô gạo.

## Ghi chú bộ kiểm thử
Ca A11 của bộ kiểm thử bản đầu gửi cùng thân và cùng giây với ca X01, nên máy chủ coi là gửi lại (đúng). Đây là lỗi của bộ kiểm thử, đã sửa: chờ 1,1 giây trước khi gửi.

## Bổ sung 18/12 11h40: bản `05e0d762`
- Bên làm đã sửa 2 góp ý nhỏ: test riêng web đào tạo tăng từ 2 lên 5 (mở khoá theo ngày, chấm thi và quá giờ, khoá thi lại 24 giờ và trần 3 lượt), và ghi cơ chế chống dò / chống gửi lại vào `dao-tao/BAN-GIAO.md`.
- Bản này chỉ đổi 2 tệp đó, không đổi mã chạy, nên kết quả 60/60 ở trên vẫn đúng. Em chạy lại: test riêng 5/5 đạt, typecheck đạt.
- Kết luận cuối: **ĐẠT, không còn việc cho bên làm.** Còn lại là việc của mình trước khi lên thật (mục trên).
