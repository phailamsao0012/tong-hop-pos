# Giao diện tối giản theo Bản A (29/12/2026)

Người viết: Đầu não. Người làm: Tổ web tổng (web), Tổ app iOS (app, đợt sau). Trạng thái: chờ anh Vũ duyệt.

## 1. Mục tiêu

Lời anh tối 29/12, khi gửi các video và ảnh mẫu:

- "Web app nhìn đây mà học nè, trông tối giản đẹp".
- "Nhìn các nút bấm này, rất đơn giản gọn gàng, không hề rối như web của mình ấy".
- "Rất là basix mà siêu đẹp".
- "t chưa nói đến vấn đề màu á, t chỉ nói đến vấn đề giao diện thôi á".

Anh đã chọn **Bản A** (bố cục theo video CRM) trên hình mẫu. Việc của plan này: đưa web thật về đúng bố cục, cỡ chữ, kiểu nút và khoảng trống của Bản A. **Màu giữ nguyên như web đang có.**

Hình mẫu đã chốt là thước đo: mỗi trang làm xong phải đặt ảnh chụp cạnh hình mẫu, giống thì mới nộp.

Kết quả anh sẽ thấy:

1. Trang Tổng quan một màn 1440x900 không cuộn: ô doanh thu tháng so KPI có đường xu hướng, bốn ô số nhỏ có biểu đồ mini, cột phải "Cần xem hôm nay", hàng dưới gồm doanh thu theo ngày, khối theo bộ phận, top nhân viên.
2. Cả web chỉ còn bốn kiểu nút, cùng một chiều cao. Mỗi trang chỉ một nút chính có màu.
3. Thanh công cụ mỗi trang gọn về một dòng: chọn kỳ, chọn bộ phận, Xuất, một nút chính. Hàng chọn cửa hàng một dòng.
4. Menu trái thu thành cột biểu tượng hẹp, rê chuột hiện tên.
5. Các trang Sale, CSKH, Marketing, Vận đơn, Lương theo cùng khung đó.

## 2. Không được đổi

- Mọi con số, cách tính, tên nghiệp vụ, quyền xem. Plan này chỉ đổi cách bày.
- Màu chủ đạo: xanh `#186932`, `#7dbe34`, nền sáng. Không thêm màu nhấn mới.
- Không cộng Sale với CSKH. Luật gọi tên Vận đơn giữ nguyên.
- Chọn cửa hàng vẫn là các viên bấm thẳng, không giấu vào ô xổ.
- Bấm vào con số vẫn mở trang chi tiết và giữ bộ lọc.
- Không kéo ngang. Chữ trên web là tiếng Việt.
- Không migration, không route API mới, không khoá cài đặt mới, không gọi Pancake thêm.
- Hai nút "Giao cho leader" và "Đồng bộ lại nhiều cửa hàng" trong hình mẫu lần một KHÔNG nằm trong plan này (cần máy chủ, sẽ có plan riêng nếu anh muốn).
- App iPhone và Android chưa đổi trong plan này, xem mục 5 bước 7.

## 3. Hiện trạng

Tổ web tổng đếm trên bản chạy thử cùng mã với web thật (29/12): 13 kiểu nút, 10 chiều cao, 7 độ bo góc trên sáu trang; mỗi trang 9 đến 10 kiểu. Thanh công cụ nhiều trang rớt thành hai, ba dòng.

Vị trí mã trên bản 6cb4d2ae (Tổ web tổng điền 29/12):

- Khung và menu trái: `app/dashboard.tsx` 480–511 (nhóm menu), 727–811 (SidebarNav), 1597–1607 (lọc menu theo quyền), 1658–1689 (Sidebar), 1691–1735 (thanh trên), 1776–1811 (hàng tab, thanh bộ lọc).
- Nút: `components/ui/button.tsx` (lớp `bn*`); kiểu nút cũ `.btn` ở `app/globals.css` 325–342 và 855–934; công tắc `.seg` 279–289.
- Bộ lọc và viên POS: `app/dang-xem-bar.tsx` 137–209, `app/pos-vien.tsx`, `app/globals.css` 500–515, 605–638.
- Đầu trang, ô số, thẻ biểu đồ dùng chung: `app/ui-kit.tsx` 103 (KpiCard), 206 (ChartCard), 258 (PageHeader).
- Tổng quan: `app/center-view.tsx` 185–215 (nguồn số), 293 (việc cần xem), 335 (ô số), 497–644 (cách vẽ); `app/exec-blocks.tsx`.

## 4. Thiết kế

Chỉ tầng giao diện. Không đụng `lib/` và `app/api/`.

**Bộ đo chung** (một chỗ, mọi trang dùng lại):

- Chữ thân 13px, nhãn 12px, tiêu đề trang 20 đến 22px, số lớn trong ô 22 đến 28px.
- Nút cao 34 đến 36px, bo tròn hết cỡ. Bốn kiểu: chính (nền xanh đậm), thường (nền trắng, viền mảnh), chỉ chữ, công tắc viên thuốc.
- Thẻ trắng bo 16 đến 20px, viền rất nhạt, không bóng đậm. Khoảng cách giữa thẻ 12 đến 16px.
- Nhãn tăng giảm và trạng thái là viên nhỏ nền nhạt.

**Khung chung**: cột biểu tượng trái rộng khoảng 60px, có tên khi rê chuột và khi dùng bàn phím; thanh trên gồm lời chào hoặc tên trang kèm một câu, ô tìm, tên người dùng.

**Linh kiện dùng lại**: thanh công cụ một dòng, ô số có biểu đồ mini, thẻ danh sách "Cần xem", bảng thưa. Dùng lại linh kiện shadcn sẵn có, không chép bản mới.

**Màn hẹp**: dưới 1100px lưới xếp lại hai cột, dưới 700px một cột; không chỗ nào kéo ngang.

**Công tắc an toàn**: bố cục mới bật bằng một cờ cấu hình lúc dựng. Tắt cờ thì web y như cũ. Nhờ đó mỗi bước lên web được mà chưa ai thấy đổi, tới khi anh xem bản thử và đồng ý bật.

## 5. Các bước

Mỗi bước một nhánh `claude/toi-gian-<n>`, kiểm đủ bốn lệnh, ảnh trước và sau đặt cạnh hình mẫu. Các bước 1 đến 5 gom thành tối đa hai gói lên web để ít lần khởi động lại.

1. **Bộ đo và bốn kiểu nút.** Sửa linh kiện nút và biến kiểu chung. Xong khi: trang mẫu linh kiện hiện đúng bốn kiểu, một chiều cao; đếm lại sáu trang còn tối đa bốn kiểu nút khi bật cờ. Kiểm: bài kiểm đếm kiểu nút, ảnh chụp.
2. **Khung chung và menu biểu tượng.** Xong khi: mọi trang mở được, menu rê chuột hiện tên, dùng được bằng phím Tab, quyền xem từng mục y như cũ. Kiểm: bài kiểm quyền hiện mục menu không đổi, ảnh 1440 và 400.
3. **Thanh công cụ một dòng và hàng chọn cửa hàng.** Xong khi: ở 1440 không trang nào rớt dòng; bộ lọc đang chọn giữ nguyên khi đổi trang. Kiểm: máy quét xuống dòng trên sáu trang.
4. **Trang Tổng quan theo Bản A.** Xong khi: ảnh 1440x900 đặt cạnh hình mẫu khớp bố cục; mọi số trên trang bằng đúng số trang cũ cùng bộ lọc. Kiểm: so số cũ và mới trên dữ liệu ảo, bấm từng số mở đúng trang chi tiết.
5. **Sale, CSKH, Marketing, Vận đơn, Lương.** Mỗi trang giữ đủ bảng và số đang có, chỉ đổi khung, ô số, thanh công cụ, kiểu bảng. Trước khi làm mỗi trang, tổ vẽ hình mẫu của trang đó trong cùng Artifact để anh xem. Xong khi: như bước 4 cho từng trang.
6. **Bản thử cho anh.** Dựng bản bật cờ, chạy số ảo, gửi anh ảnh và đường xem. Anh đồng ý thì gửi thẻ bật cờ trên web thật.
7. **App.** Sau khi web xong, Tổ app iOS nhận bộ đo ở mục 4 cho iPhone và Android. Có plan riêng, anh duyệt riêng.

## 6. Kiểm thử

- Bài kiểm mới: đếm kiểu nút; máy quét xuống dòng ở 1440; quyền hiện mục menu; số trang mới bằng số trang cũ.
- Ảnh: mỗi trang chụp 1440x900 và 400, đặt cạnh hình mẫu và ảnh trang cũ.
- Tắt cờ: chạy lại bộ kiểm, ảnh trang cũ không đổi một điểm nào.
- Chưa kiểm được ở máy chủ: cảm giác trên màn 2K của sếp và trên điện thoại thật. Phần này cần anh xem bản thử.

## 7. Rủi ro

- **Chữ 13px có thể nhỏ với sếp trên màn 27 inch.** Cách xử: bộ đo đặt ở một chỗ, đổi một số là cả web theo; anh xem bản thử rồi chốt.
- **Trang nhiều bảng (CSKH, Marketing) khó gọn về một màn.** Cách xử: không bỏ số nào; phần ít dùng đưa vào mục xổ hoặc khung bên phải, ghi rõ gom gì trong hình mẫu của trang đó.
- **Menu chỉ còn biểu tượng làm người mới khó tìm.** Cách xử: có tên khi rê chuột, và nút mở rộng menu ra dạng có chữ.
- **Đổi khung chung chạm mọi trang.** Cách xử: cờ bật tắt; lùi lại chỉ cần tắt cờ, không cần quay bản.
- **Chi phí:** không tăng đọc ghi D1, không thêm lượt gọi Pancake.

## 8. Kết quả

**Bước 1 đến 4 (nhánh `claude/toi-gian-1`, 29/12/2026).** Cờ `THP_TOI_GIAN=1` lúc dựng; không đặt thì web như cũ. Mã mới ở `app/tg/`, không chạm `lib/` và `app/api/`, không gọi thêm API.

- Nút: bốn kiểu, một chiều cao chung. Trên sáu trang đo bằng máy, mọi nút cao 35 đến 36 px, mỗi trang không quá một nút có màu ở thanh công cụ.
- Menu: cột biểu tượng 60 px, rê chuột hoặc Tab thì hiện tên, nút trên cùng mở lại menu có chữ. So chín loại tài khoản: mục hiện ra trùng menu cũ.
- Thanh công cụ một dòng ở 1440. Văn phòng, team, trạng thái đơn gom vào nút "Lọc"; viên POS vẫn bấm thẳng.
- Tổng quan: vừa một màn 1440x900 và 1920x950, không cuộn. Khối cũ còn đủ, nằm sau nút "Thêm số liệu".
- Phông Inter lưu ngay trên web (giấy phép OFL kèm trong `public/fonts/`).
- Số: so trang cũ với trang mới trên cùng dữ liệu ảo ở bốn bộ lọc, các ô số chính trùng nhau.
- Tắt cờ: ảnh tám trang ở 1440 và 400 trùng bản cũ, chỉ khác chỗ in giờ hiện tại và dự đoán theo giờ.

**Khác hình mẫu, chờ quyết.** "Theo bộ phận" so với cùng kỳ tháng trước thay cho % KPI (trang này chưa có KPI từng bộ phận); nút "Xem" thay "Đồng bộ"; tên cửa hàng giữ đủ như Pancake; không có tab "Dự báo" (nằm trong "Thêm số liệu").

**Bước 5 (ruột năm trang, Theo POS và Sản phẩm).** Mỗi trang: một màn đầu gồm ô số nhỏ, bảng gom vào một thẻ có tab, giải thích nằm trong dấu "i". Số chữ trên mặt trang (dữ liệu ảo, web cũ còn bản mới):

| Trang | Cũ | Mới |
|---|---|---|
| Tổng thể | 501 | 242 |
| Theo POS | 2.629 | 259 |
| Sản phẩm | 464 | 289 |
| Sale | 1.773 | 334 |
| CSKH | 1.244 | 311 |
| Marketing | 1.087 | 240 |
| Vận đơn | 4.626 | 554 |
| Lương | 629 | 314 |

Đã xem ở 1920, 1440, 820 và 390: không cuộn ngang, không lỗi trang. Tab Nhân viên của Theo POS đã rút gọn: số tiền theo tr, tỷ; phần trăm đã nhận nằm ở chỗ rê chuột; xếp bằng cách bấm tên cột.

**Vá lúc soát tắt cờ.** 350 quy tắc `.tg-...` chưa có lớp `tg` phía trước nên lọt sang giao diện cũ (mất dòng "chưa dùng AI" ở Điều hành). Nay mọi quy tắc đều nằm dưới `:where(.tg)`, có bài kiểm giữ.

**Gộp gói một tên một số (30/12/2026).** Nhánh này nay đứng trên `claude/mot-ten-mot-so-3012` (plan `docs/plans/2026-12-30-mot-ten-mot-so/`): Từ Marketing và Số về ra một số ở mọi trang.

**Bước 6, góp ý sau khi xem bản thử (30/12/2026).** Số ví dụ là số ảo.

- Vận đơn: bảng đủ 19 cột theo mẫu, có ở trang Vận đơn và Tổng thể, tab Vận hành.
- Khối "New và CSKH" ở Marketing, "Từ Marketing và Tự upsell" ở CSKH: Số, Đơn chốt, Doanh thu, kèm phần trăm. Hai trang lệch nhau đúng phần hủy sau chốt, có ghi trong dấu "i". Dòng Số chỉ chủ hệ thống và giám đốc thấy, máy chủ chặn.
- Top 1 2 3: ba dòng cùng khung, viền 1px màu xanh, đậm dần theo bậc, cỡ số 17, 15, 14; cùng một kiểu ở mọi trang; tab Nhân viên có cả Marketing.
- Chữ Tốt, Ổn, Cần xem ở hàng ô đầu trang Tổng thể. Mốc gom ở `app/tg/so-tong-quan.ts`, mốc tỷ lệ chốt lấy ở trang Cảnh báo.
- Cần xem: viên xám như các dòng khác, số nằm trong nhãn đỏ nhạt. Cả web không còn ô nền cam hay vạch màu ở mép trái; bấm một Sale chốt thấp mở khung giữa màn, tách theo ca, team Marketing, cửa hàng.
- Máy chủ thêm một đường chỉ đọc: `/api/reports/sale-nguon?tach=1&sellerId=`, cùng quyền với đường cũ, chỉ gọi khi mở khung. Khối New và CSKH gọi hai đường đã có ở gói một tên một số.

**Quay về giao diện cũ.** Cờ gắn lúc dựng nên không tắt được khi web đang chạy. Muốn quay về thì chạy lại gói `b7402e9a`: cùng số, cùng cách tính, giao diện cũ. Không có migration và không ghi dữ liệu nên không phải trả gì lại.
