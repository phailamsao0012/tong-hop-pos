# Mục Lương: bảng hoa hồng theo cơ chế cho Sale và CSKH

Anh Vũ duyệt 30/11/2026 9h03 ("ok plan lương"). Hình mẫu đã gửi anh ở Artifact (số ảo, tên ảo).
**Repo công khai: file này và mọi code, test, commit KHÔNG chứa mức lương, KPI, bậc, phần trăm của cơ chế thật.** Bậc thật chỉ nằm trong cài đặt của web.

## 1. Mục tiêu
- Anh: "dựa vào các cơ chế, thêm 1 bảng tính lương cho những nhân sự trong bộ phận"; "lương riêng 1 bảng nhé, đừng dồn vào cskh và sale".
- Anh chốt 30/11:
  1. Bốn cơ chế: CSKH Gà và Mycos, CSKH Thái Nguyên, Sale Thái Nguyên, Sale. CSKH của POS khác "tạm tính theo cơ chế cskh tn".
  2. Hoa hồng "tính đúng theo doanh số như trên file": lấy phần trăm của bậc đạt được nhân với toàn bộ doanh số (không luỹ tiến).
  3. Doanh số là "đơn giao thành công".
  4. Kỳ tính từ ngày 1 "đến hết ngày cuối cùng của tháng".
  5. Khoảng doanh số file không ghi mức thì hoa hồng bằng 0.
  6. "Tính hoa hồng thôi, lương cơ bản k cần cộng vào". Thưởng doanh số theo bậc: "có, ghi rõ cộng vào luôn".
  7. Thử việc: theo file, lấy tháng thử việc thứ 1, thứ 2 theo ngày vào làm đang có trên web.

## 2. Không được đổi
- Mọi số, cách tính, quyền, route, trang đang có. Không migration, không bảng mới, không trigger, không điền lịch sử.
- Không tính lương cơ bản, phụ cấp, công, phạt.
- Bot Telegram/Zalo không nhắc tới hoa hồng.

## 3. Hiện trạng (PC xác nhận lại `file:dòng` trước khi viết, khác plan thì dừng hỏi)
- Doanh thu đơn khách đã nhận theo người bán, theo ngày: số "doanh thu đã nhận" đang có trong bảng tính sẵn theo ngày (`received_net`, xem `lib/reports/stats.ts`, `lib/reports/sections.ts`).
- Ngày vào làm: chuỗi ưu tiên đang dùng ở `lib/reports/staff-profile.ts` (sửa tay, web nhân sự, ngày tạo tài khoản Pancake, ngày có đơn đầu tiên).
- Cài đặt dạng khoá/giá trị: `app_settings`. Quyền chỉ chủ hệ thống: cách trang KPI đang kiểm.
- Bộ phận theo hậu tố tên (SALE, CSKH), POS, team và văn phòng (Hà Nội, Thái Nguyên): các hàm đang dùng ở Tổng quan và Chia team.

## 4. Thiết kế

### 4.1 `lib/luong/hoa-hong-rules.ts` (mới, hàm thuần, không SQL, không React)
- Kiểu `CoChe`: `{ id, ten, boPhan: 'sale'|'cskh', kpi, thuViec: [mốc tháng 1, mốc tháng 2], phanTramThuViec, bac: [{ tu, den|null, phanTram, thuong }] }`. Mọi số là dữ liệu truyền vào, code không có số mặc định của cơ chế thật.
- `tinhHoaHong(coChe, doanhSo, giaiDoan)` trả `{ bac, phanTram, hoaHong, thuong, tong, conThieuDeLenBac }`:
  - Chính thức: tìm bậc có `tu <= doanhSo < den` (biên dưới thuộc bậc, biên trên không; với cơ chế file ghi "trên X" thì cấu hình `tu` là X và đúng X chưa vào bậc, tức cần cờ `tuLoaiTru` cho từng bậc). Không bậc nào khớp thì hoa hồng 0, thưởng 0.
  - Thử việc tháng 1 hoặc 2: đạt mốc thử việc của tháng đó thì dùng `phanTramThuViec`, thưởng 0; nếu doanh số đủ vào bậc chính thức có phần trăm cao hơn thì theo bậc chính thức ("các mức khác như chính thức"); chưa đạt mốc thì 0.
  - `hoaHong = làm tròn đồng (phanTram × doanhSo)`; `tong = hoaHong + thuong`.
- `giaiDoanCuaThang(ngayVaoLam, thang)`: tháng lịch chứa ngày vào làm là thử việc 1, tháng kế là thử việc 2, sau đó chính thức; không rõ ngày vào làm thì chính thức và gắn cờ "chưa rõ ngày vào làm".
- `goiYCoChe(nguoi)`: Sale ở văn phòng Thái Nguyên → Sale Thái Nguyên; Sale khác → Sale; CSKH thuộc POS nhóm Gà hoặc Mycos → CSKH Gà và Mycos; CSKH còn lại → CSKH Thái Nguyên. Danh sách POS của nhóm Gà và Mycos là một trường trong cài đặt, không viết cứng.

### 4.2 Cài đặt (`app_settings`, không ghi vào repo)
- Khoá `luong_co_che_v1`: mảng `CoChe` + danh sách POS nhóm Gà và Mycos. Khoá `luong_gan_co_che_v1`: gán tay từng người (ghi đè gợi ý).
- Chưa có cài đặt thì trang hiện trạng thái trống "Chưa nhập bậc hoa hồng" kèm nút mở Cài đặt, không tính gì.
- Mỗi lần lưu ghi ai sửa, lúc nào (dùng nhật ký sửa cài đặt sẵn có nếu có).
- Dữ liệu ảo `lib/demo/`: một bộ cơ chế ẢO (số tròn tự đặt, khác file thật) để demo và test.

### 4.3 Báo cáo và API
- `lib/luong/hoa-hong-report.ts`: đầu vào tháng (`yyyy-mm`) và bộ POS đang chọn (POS là lớp tính đầu tiên). Đọc doanh thu đã nhận theo người bán của tháng từ bảng tính sẵn theo ngày (một câu gộp theo người, theo chỉ mục có sẵn), ghép cơ chế, giai đoạn, tính bằng 4.1. Chỉ người có hậu tố SALE hoặc CSKH. Trả từng người + tổng + `tinhDenLuc`.
- `app/api/luong/hoa-hong/route.ts` (GET) và `app/api/luong/cai-dat/route.ts` (GET, PUT): chỉ chủ hệ thống, kiểm bằng hàm quyền sẵn có. Người khác nhận 403 và không thấy mục trên menu.
- Chi tiết một người: danh sách đơn đã nhận của người đó trong tháng, dùng lại trang hoặc hàm danh sách đơn đang có với bộ lọc sẵn (bấm số thì mở trang tính ra số đó, giữ bộ lọc).

### 4.4 Giao diện
- Mục **Lương** riêng trên menu, ngang hàng Sale, CSKH, Marketing; view `luong`; chỉ chủ hệ thống thấy.
- `app/luong-view.tsx`: chọn tháng (mặc định tháng này), hàng nút lọc "Tất cả" và từng cơ chế (nút bấm, không ô thả xuống), một bảng chung: Nhân viên, Cơ chế, Giai đoạn, Doanh số giao thành công, KPI, % đạt, Bậc đạt, % hoa hồng, Hoa hồng, Thưởng doanh số, Tổng, Còn thiếu để lên bậc. Dòng tổng. Xếp theo cột khi bấm tiêu đề. Xuất Excel.
- Bấm một dòng: khung giữa màn ghi từng bước (doanh số, bậc, phần trăm × doanh số, thưởng, tổng) và nút mở danh sách đơn.
- Dòng phạm vi: "Tạm tính từ đơn khách đã nhận trên POS, tính đến HH:MM dd/mm. Đơn tạo trong tháng chưa giao xong thì chưa tính. Số cuối cùng do kế toán chốt."
- Cài đặt: khối "Cơ chế hoa hồng" sửa bậc từng cơ chế và gán cơ chế từng người.
- Không thanh kéo ngang ở 1366 trở lên. Chữ tiếng Việt. Màu theo token sẵn có.

### 4.5 Test
- `tests/hoa-hong-rules.test.ts` bằng cơ chế ảo: biên từng bậc (đúng mốc, dưới mốc 1 đồng), bậc "trên X" với đúng X, khoảng không có mức ra 0, thử việc đạt và chưa đạt mốc, thử việc vượt lên bậc chính thức, thưởng cộng vào tổng, còn thiếu để lên bậc, bậc cao nhất không còn thiếu, gợi ý cơ chế 4 trường hợp.
- `tests/hoa-hong-report.test.ts`: lọc POS, người không hậu tố bị loại, quyền 403, chưa có cài đặt.

## 5. Các bước
Một nhánh `claude/bang-hoa-hong` tách từ bản đang chạy web thật (`claude/len-toi-2711`, b8ed541). PC viết code, không chạy typecheck/test/build trên PC; cloud kiểm.
1. `hoa-hong-rules.ts` + test. Xong khi test đạt ở cloud.
2. Cài đặt + báo cáo + API + dữ liệu ảo. Xong khi test đạt, người không phải chủ hệ thống nhận 403.
3. Giao diện + mục menu. Xong khi hình chụp số ảo ở 1366, 1920, 2560 và điện thoại khớp hình mẫu, không tràn ngang.
4. Nhập bậc thật vào cài đặt web thật: CHỈ khi anh tự gõ câu cho phép; sao lưu `app_settings` trước; nhập qua API cài đặt; không in bậc ra log, commit.

## 6. Kiểm thử
- `pnpm typecheck`, `pnpm test`, `pnpm lint` (không thêm lỗi so với nền), `pnpm build` ở cloud.
- Tổng doanh số giao thành công của bảng phải bằng tổng "doanh thu đã nhận" của nhóm Sale + CSKH cùng tháng, cùng POS ở trang đang có.
- Chi phí đọc: một câu gộp theo người trên bảng tính sẵn theo ngày cho một tháng; PC ước số dòng đọc và ghi vào kết quả. Nếu phải đọc bảng đơn thô thì dừng, báo Đầu não.

## 7. Rủi ro
- Hiểu sai biên bậc ("dưới X", "trên X"): test biên, hình chi tiết từng bước để anh soát.
- Người thuộc nhiều POS: doanh số cộng các POS đang chọn; cơ chế theo gán tay nếu gợi ý sai.
- Tháng đang chạy và đơn giao muộn làm số tăng dần: ghi rõ "tính đến lúc".
- Lộ số lương: quyền chỉ chủ hệ thống ở cả API và menu; không ghi bậc vào repo.
- Lùi lại: trỏ `chay-node.ps1` về thư mục bản đang chạy. Lên web thật chỉ khi anh nhắn đồng ý, ngoài 30 phút quanh 8h, 12h, 17h, 22h.
