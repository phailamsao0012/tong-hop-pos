# Trang Cuộc gọi CSKH: dải giờ, quãng trống, nhãn ghi chú, gộp cuộc liền nhau

Anh Vũ duyệt 30/11/2026 8h11 ("ok plan cuộc gọi"). Hình mẫu đã gửi anh ở Artifact (số ảo, tên ảo).

## 1. Mục tiêu
- Anh: "phần cuộc gọi nó vẫn chưa chuẩn", "không có 1 cái thông tin ghi chép hay bằng chứng nào để chứng minh nó sai", "sao lại đứng 1 khúc đến 11h, rồi 15h".
- Nhân viên gọi bằng sim riêng và Zalo nên không có nhật ký cuộc gọi. Web chỉ có ghi chú trên Pancake. Việc làm được: ghi rõ đây là ghi chú, cho thấy từng người ghi vào giờ nào, trống giờ nào, và gắn nhãn cho ghi chú cần soi.
- Luật đếm anh chốt 30/11: "knm là không nghe máy, vẫn tính cuộc gọi, knmx2 là không nghe máy 2 lần"; "nếu gọi 2 cuộc liên tiếp không có cuộc khác xen vào thì tính là 1, còn nếu bây giờ 1 cuộc, chiều gọi lại thì là 2 cuộc".

## 2. Không được đổi
- Quyền xem, route, tham số API hiện có, các trang khác.
- Số ghi chú thô, đơn chốt, doanh thu, khách: giữ cách tính.
- Không thêm bảng, không migration, không trigger, không điền lịch sử. Mọi số mới tính lúc đọc từ `customer_notes` đã có.
- Không trừ ghi chú có nhãn khỏi tổng.

## 3. Hiện trạng
- `lib/reports/calls-report.ts`, `lib/reports/calls-history.ts`: mỗi dòng `customer_notes` là một cuộc, theo người viết và giờ viết (giờ VN), không lọc nguồn hay nội dung.
- `app/calls-view.tsx`: bảng "Theo nhân viên" và khung Lịch sử (Dialog giữa màn).
- Dữ liệu ảo: `lib/demo/`.

## 4. Thiết kế

### 4.1 `lib/reports/calls-rules.ts` (mới, hàm thuần, không SQL, không React)
Đầu vào: danh sách ghi chú của MỘT nhân viên trong MỘT ngày, đã xếp theo giờ tăng dần: `{ at: giờ VN, customerId, text, source }`.

- **Nhận dạng "không nghe máy"**: sau khi bỏ khoảng trắng, bỏ phần ngày ở đầu (dạng `27/11`, `6-31/10`), đổi về chữ thường, nội dung CHỈ còn `knm` hoặc `knm x N` (N là số). Ghi chú có knm kèm nội dung khác KHÔNG thuộc nhóm này (coi là gọi được). Trả thêm `lan` = N (mặc định 1, chặn tối đa 5) chỉ để hiện nhãn "không nghe máy N lần", không dùng để nhân số cuộc.
- **Gộp cuộc liền nhau**: hai ghi chú kề nhau trong danh sách của cùng nhân viên, cùng `customerId`, cách nhau dưới 30 phút thì thuộc cùng một cuộc. Có ghi chú của khách khác chen giữa, hoặc cách từ 30 phút trở lên, thì là cuộc mới. `knmxN` trong một ghi chú là 1 cuộc.
- **Nhãn cần soi** (chỉ để hiện, không trừ):
  - `trung`: cùng nhân viên, cùng ngày, nội dung giống hệt (sau chuẩn hoá) từ lần thứ hai, không áp cho nhóm không nghe máy.
  - `sat-nhau`: hai ghi chú của hai khách KHÁC nhau cách nhau dưới 60 giây.
  - `ngoai-gio`: trước 7h hoặc từ 18h.
- **Dải giờ**: 11 ô từ 7h đến 17h, mỗi ô là số cuộc bắt đầu trong giờ đó.
- **Giờ làm** (hằng số có tên, một chỗ): 8h00–12h00 và 13h30–17h30. `gioCoGhi` = số giờ làm có ít nhất một cuộc trên 9 (8, 9, 10, 11, 13, 14, 15, 16, 17). Ô 12h là nghỉ trưa.
- **Quãng trống dài nhất**: khoảng dài nhất trong giờ làm không có ghi chú nào, tính từ đầu ca tới ghi chú đầu, giữa hai ghi chú, và từ ghi chú cuối tới hết ca; trừ nghỉ trưa. Mốc: vàng từ 60 phút, đỏ từ 120 phút. Người không có ghi chú nào trong ngày: không tính (để trống), không tô đỏ.
- **Xem hôm nay**: hết ca tính tới "bây giờ trừ 3 giờ" (ghi chú hồ sơ khách về web chậm), không tô vàng đỏ cho phần 3 giờ gần nhất.
- Kỳ nhiều ngày: bảng hiện quãng trống dài nhất của ngày tệ nhất và số ngày có quãng đỏ; dải giờ là tổng cuộc theo giờ của cả kỳ.

### 4.2 Báo cáo và API
- `calls-report.ts`: mỗi nhân viên thêm `cuoc` (số cuộc sau gộp), `khongNgheMay`, `goiDuoc` (= cuoc − khongNgheMay, tính theo cuộc), `theoGio[11]`, `gioCoGhi`, `quangTrongPhut`, `canSoi`. Giữ nguyên trường số ghi chú cũ.
- Cột "Cuộc gọi" và mọi chỉ tiêu "N cuộc/ngày", lọc "dưới mức" dùng `cuoc` (gồm cả không nghe máy).
- `calls-history.ts`: mỗi dòng thêm `nhan[]`, `khongNgheMayLan`, `gopVao` (id dòng đầu của cuộc nếu bị gộp). Tóm tắt ngày thêm dải giờ, quãng trống, số không nghe máy, số cần soi.
- Route API giữ nguyên đường dẫn và quyền, chỉ thêm trường.

### 4.3 Giao diện `app/calls-view.tsx`
- Dòng phạm vi dưới tên trang và trong khung Lịch sử: "đếm theo ghi chú Pancake, không phải nhật ký cuộc gọi".
- Bảng "Theo nhân viên" thêm cột: "Theo giờ 7h–17h" (11 ô, đậm theo số cuộc, ô trắng là trống, ô 12h gạch chéo), "Giờ có ghi" (x/9), "Quãng trống dài nhất" (nhãn vàng/đỏ theo mốc), "Không nghe máy", "Cần soi". Bấm tiêu đề để xếp. Không tạo thanh kéo ngang ở màn 1366 trở lên: nếu chật thì gộp "Không nghe máy" và "Cần soi" vào một cột hai dòng.
- Khung Lịch sử: dải 11 ô giờ có số, bấm một ô để lọc dòng của giờ đó (bấm lại để bỏ lọc); dòng tóm tắt; mỗi dòng có nhãn xám "không nghe máy" / "không nghe máy N lần", nhãn đỏ "trùng nội dung", "sát nhau dưới 1 phút", "ngoài giờ"; dòng bị gộp ghi "cùng cuộc với dòng trên".
- Nút mở đúng khách hoặc đơn trên Pancake cho mỗi dòng: CHỈ làm nếu code đã có sẵn hàm dựng đường dẫn Pancake đang dùng ở trang khác; không có thì bỏ qua và báo lại, không tự đoán đường dẫn.
- Chữ tiếng Việt. Màu theo token sẵn có (đỏ `--bad`, vàng `--warn`), không thêm màu mới.

### 4.4 Dữ liệu ảo và test
- `lib/demo/`: thêm vài ghi chú ảo đủ các trường hợp (knm, knmx2, hai ghi chú liền cùng khách, sáng chiều cùng khách, trùng nội dung, sát nhau, ngoài giờ, người chỉ ghi buổi sáng).
- `tests/calls-rules.test.ts`: test từng luật ở 4.1 bằng dữ liệu ảo, gồm các biên: đúng 30 phút (không gộp), 29 phút 59 giây (gộp), khách khác chen giữa, "27/11 knmx2", "gọi knm" (không thuộc nhóm không nghe máy), "knmx22" (chặn 5), quãng trống qua nghỉ trưa, ngày không có ghi chú, xem hôm nay.

## 5. Các bước
Một nhánh `claude/cuoc-goi-dai-gio` tách từ bản đang chạy web thật (nhánh `claude/len-toi-2711`). PC viết code, không chạy typecheck/test/build trên PC; cloud kiểm.
1. `calls-rules.ts` + test. Xong khi test đạt ở cloud.
2. Nối vào `calls-report.ts`, `calls-history.ts`, dữ liệu ảo. Xong khi test cũ của hai file vẫn đạt và trường cũ không đổi giá trị.
3. Giao diện. Xong khi hình chụp số ảo ở 1366, 1920, 2560 và điện thoại khớp hình mẫu, không tràn ngang.
4. Bảng so số cũ mới trên web thật (chỉ đọc, sau khi cloud đạt): script đọc `customer_notes` 30 ngày, ra số ghi chú và số cuộc sau gộp theo từng nhân viên. Kết quả chỉ gửi anh qua Artifact, KHÔNG ghi vào repo.

## 6. Kiểm thử
- `pnpm typecheck`, `pnpm test`, `pnpm lint` (không thêm lỗi), `pnpm build` ở cloud.
- Số ghi chú thô từng người trước và sau phải bằng nhau; số cuộc chỉ lệch đúng phần gộp.
- Ước chi phí đọc: không thêm truy vấn mới cho bảng (dùng lại các dòng ghi chú báo cáo đang đọc); nếu báo cáo hiện chỉ đọc số đếm gộp sẵn mà phải đọc từng dòng thì dừng, báo Đầu não số dòng ước tính trước khi làm.

## 7. Rủi ro
- Số cuộc giảm nhẹ so với hiện nay do gộp: báo anh bảng so trước khi lên.
- Đọc từng dòng ghi chú cho kỳ dài có thể chậm: đo thời gian mở trang kỳ 90 ngày ở cloud.
- Lùi lại: trỏ `chay-node.ps1` về thư mục bản đang chạy.
- Lên web thật chỉ khi anh nhắn đồng ý, ngoài 30 phút quanh 8h, 12h, 17h, 22h.
