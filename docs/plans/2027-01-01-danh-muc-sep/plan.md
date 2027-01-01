# Danh mục sếp muốn sửa: 8 việc web, 3 việc app

Ngày 01/01/2027. Nền web: `c0a039e9`, build `THP_TOI_GIAN=1`. Nền app: iPhone `f7569585`, Android `8217aec8`.
Ví dụ trong plan là số ảo. Tổ web tổng làm việc 1 đến 8, Tổ app iOS làm việc 9 đến 11.

## 1. Mục tiêu

| # | Sếp muốn | Sau khi sửa |
|---|---|---|
| 1 | Đủ lương cơ bản tính theo doanh số đã nhận | Mốc lương xét bằng tiền đơn giao thành công, không dùng doanh số chốt |
| 2 | Thêm chi phí team QA vào MKT | Chi phí trong sheet "BC MKT Team QA" vào đúng từng người |
| 3 | Vận đơn không có MKT | Bỏ nhóm MKT ở bảng Người lên đơn |
| 4 | Vào Sale, CSKH, MKT là thấy Top 1, 2, 3 | Top 1, 2, 3 nằm hàng đầu trang |
| 5 | KPI thấy cả hai số, xếp theo dự án | Hai cột KPI công ty và Sếp đặt, chia theo dự án, doanh số cao xuống thấp |
| 6 | Cần note chọn được kháng sinh, sản phẩm | Bấm Cần note ra chọn nhóm và sản phẩm, bỏ khách chỉ mua sát khuẩn |
| 7 | So cùng kỳ chưa chuẩn | Cột ghi rõ đang so với ngày nào, mặc định là kỳ liền trước |
| 8 | Báo Sale chốt dưới 38% | Ngưỡng báo riêng 38%, gửi về app |
| 9 | App CSKH xếp lại | Xếp hạng, Cuộc gọi, Khách đang cầm, KPI tháng, rồi phần còn lại |
| 10 | App MKT xếp lại | Xếp hạng MKT lên đầu |
| 11 | Xếp hạng MKT thêm số | Thêm doanh số và số đơn kho đã xác nhận |

## 2. Hiện trạng trong code

- Việc 1: `lib/luong/hoa-hong-report.ts` xét mốc tiền bằng `closed_net`. Doanh số đã nhận (`received_net`) đã có sẵn trong cùng câu đọc và đang dùng tính hoa hồng.
- Việc 2: chi phí vào web qua `/api/marketing/sheet-webhook`, sheet này chưa gắn script.
- Việc 3: `app/van-don-chi-tiet-card.tsx` vẽ mọi khối máy chủ trả, trong đó có MKT.
- Việc 4: Top đã có ở Tổng quan ba bộ phận nhưng là thẻ nhỏ bên cạnh, dễ bỏ sót.
- Việc 5: bảng chỉ hiện một số KPI đang áp dụng, xếp theo phần trăm. KPI công ty và mốc lương cơ bản đang đặt ở hai nơi.
- Việc 6: bộ lọc hàng đã mua (`lib/reports/care-basket.ts`) chỉ nhận Gentadox, Detox là kháng sinh, chưa có Doxy Tylo, Flo-Doxy, Oxytetra. Số Cần note không trừ khách chỉ mua sát khuẩn.
- Việc 7: kiểu so được nhớ trên từng máy (`thp_cmp_mode`). Đã chọn "Năm trước" một lần thì lần sau vẫn so năm trước, mà cột không ghi đang so với ngày nào. Đã kiểm trên dữ liệu thật: ảnh của sếp đúng là đang so với cùng ngày năm trước, nên ai vào dưới 12 tháng đều hiện "trước 0".
- Việc 8: cảnh báo chốt Sale đã có, nhưng dùng chung ngưỡng với màu đỏ trên web. Đổi thẳng xuống 38 thì màu đỏ cũng đổi.

## 3. Cách làm

**Việc 1. Lương.** Mốc loại "tiền" xét bằng `received_net`, cộng mọi cửa hàng. Trong tháng đang chạy vẫn so theo phần mốc tới hôm nay, ghi "tạm tính". Đơn giao xong sau ngày cuối tháng vẫn tính vào tháng tạo đơn. Mốc loại phần trăm KPI giữ cách cũ. Hoa hồng, mức tối thiểu và thứ tự riêng người, team, văn phòng, nhóm không đổi. Cột Mốc đạt ghi "đã nhận / mốc". Người chưa có mốc ghi "Chưa đặt mốc" thay dấu gạch. Cách xét mới áp từ tháng anh chọn trên thẻ duyệt, tháng trước đó giữ nguyên. Đơn cần khoảng 7 đến 10 ngày mới giao xong, nên lương tháng nên chốt từ ngày 10 tháng sau; trước ngày đó trang Lương ghi "còn đơn đang giao".

**Việc 2. Chi phí QA.** Thêm script của web vào sheet QA, cùng cách với CPQC Daily. Mỗi nguồn sheet giữ riêng dòng của mình: lần gửi của sheet này không được xoá hay đè dòng của sheet kia. Một người có chi phí cùng ngày, cùng sản phẩm ở cả hai sheet thì báo để kiểm, không tự cộng.

**Việc 3. Vận đơn.** Bỏ khối MKT khỏi bảng, file Excel và tổng. Đơn do người MKT lên chuyển vào dòng gập "Không thuộc Sale, CSKH" để tổng vẫn khớp.

**Việc 4. Top 1, 2, 3.** Hàng đầu trang Tổng quan Sale, CSKH, MKT là ba ô: hạng, tên, doanh thu, số đơn. Có nút "Xem cả bảng". Bỏ thẻ Top nhỏ cũ để không lặp. Trang Xếp hạng MKT cũng có hàng này. Leader và mentor vẫn chỉ thấy người trong team mình.

**Việc 5. KPI.** Cột: Nhân viên, KPI công ty, Sếp đặt, Đã đạt, % công ty, % sếp đặt, Hôm nay, Cần mỗi ngày. KPI công ty lấy thẳng mốc đủ 100% lương cơ bản của người đó ở trang Lương, nên chỉ đặt một chỗ. Người chưa có mốc lương thì lấy KPI công ty đang đặt. Chia khối theo dự án (Mycos, Gà, Lợn, Thủy sản, Chưa xếp), mỗi khối có dòng cộng, trong khối xếp Đã đạt cao xuống thấp. Áp cho cả KPI Sale và KPI CSKH.

**Việc 6. Cần note.** Bấm Cần note mở hàng chọn: Kháng sinh (mặc định), Tất cả, từng sản phẩm. Kháng sinh gồm Gentadox, Doxy Tylo, Flo-Doxy, Combo Oxytetra, Oxy + Bổ huyết, Bio Nano Shield. Bencid, Bio Nano Clean, Godkill (trên đơn còn ghi Good Kill, Goodkill), SK, GK là sát khuẩn. Men tỏi, bổ, điện giải và món tặng kèm không quyết định nhóm. Khách từng mua cả hai vẫn cần note. Khách không có món kháng sinh nào thì không tính vào Cần note. Khách chưa có đơn thành công thì ở mục Tất cả. Số trên ô, số từng nhân viên và danh sách cùng một cách đếm. Danh sách xếp người lâu chưa note lên đầu.

**Việc 7. So cùng kỳ.** Tên cột thành "So 30/12" theo đúng ngày đang so. Mỗi lần mở trang về kỳ liền trước, không nhớ kiểu so cũ. Hôm nay so hôm qua tới cùng giờ. Kỳ trước bằng 0 thì ghi "Chưa có", không ghi mũi tên tăng. So bằng doanh thu cho khớp cột xếp hạng của bảng, rê chuột hiện số đơn.

**Việc 8. Cảnh báo 38%.** Cảnh báo chốt có ngưỡng riêng, đặt 38%. Màu đỏ trên web giữ 40%. Gửi 10h, 15h, 17h khi người đó có từ 10 số trở lên. Sếp nhận tất cả, leader và mentor chỉ nhận người team mình. Nhân viên Sale chưa có tài khoản app nên chưa nhận. Hiện mọi cảnh báo soạn sẵn đang tắt, chỉ bật đúng cái này.

**Việc 9, 10, 11. App iPhone và Android.** CSKH: Xếp hạng CSKH hôm nay, Cuộc gọi hôm nay, Khách đang cầm, KPI tháng CSKH, rồi Hẹn gọi lại, Mua lần đầu, công cụ. MKT: Xếp hạng MKT hôm nay lên đầu, mỗi người có số điện thoại, đơn chốt, doanh số, đơn kho đã xác nhận, lấy đúng các cột cùng tên ở trang Marketing trên web. Số đơn kho đã xác nhận: dùng trường web đang có, không tự tính trên app.

## 4. Dữ liệu và chi phí

Không migration, không gọi thêm Pancake, không tốn tiền. Việc 1 đổi cách tính lương cơ bản. Việc 8 ghi một khoá cài đặt, sao lưu trước. Việc 2 chỉ ghi chi phí của sheet mới.

## 5. Kiểm

- Việc 1: so lương tháng 11 và 12 trước và sau trên dữ liệu thật; hoa hồng không đổi một đồng.
- Việc 2: tổng chi phí QA trên web bằng tổng trong sheet; chi phí CPQC Daily không đổi.
- Việc 3: Sale + CSKH + dòng gập bằng tổng đơn chuyển đi.
- Việc 5: KPI công ty từng người bằng mốc 100% ở trang Lương.
- Việc 6: số trên ô bằng số dòng danh sách, ở mọi cửa hàng và từng nhân viên.
- Việc 7: bốn kỳ hôm nay, hôm qua, tuần, tháng; so tay một người với trang ngày trước đó.
- Việc 8: gửi thử chỉ tới anh, đúng người dưới 38%.
- Ảnh ở 390, 1440, 2000 px. Đủ `typecheck`, `test`, `lint`, `build`. Tài khoản leader, mentor không thấy người ngoài team.

## 6. Thứ tự

Tổ web làm việc 1, 3, 4, 5, 6, 7, 8 thành một gói, một thẻ lên web. Việc 2 nối ngay khi có quyền mở sheet, không giữ gói lại. Tổ app làm song song, nối vào bản iPhone 34 và Android 1.0.5 đang chờ dựng.

## 7. Quay lại

Web: chạy lại bản `c0a039e9`, không phải trả dữ liệu lương vì chỉ đổi cách tính. Cảnh báo: trả khoá cài đặt đã sao lưu. Chi phí QA: xoá riêng dòng của nguồn sheet QA (hỏi anh trước).

## 8. Kết quả

- Web: bản 837b6024 chạy từ 12h16 ngày 01/01/2027, 15 phút đầu không có lỗi 5xx. Việc 1, 3, 4, 5, 6, 7 đã lên.
- Việc 8: cảnh báo Sale chốt dưới 38% bật lúc 12h31, tin đầu tiên lúc 15h đã gửi đúng người.
- Việc 2: chờ quyền mở sheet.
- Việc 9, 10, 11 (app): Android 1.0.5 lên trang tải lúc 13h40; iPhone bản 34 tải lên TestFlight nội bộ lúc 18h37, chờ Apple xử lý.
- Còn tồn: trang Khách theo nhân viên ở mọi POS mở 3 đến 4 giây.
