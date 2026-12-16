# Plan: Sửa giao diện app iPhone (anh Vũ, 16/12/2026)

Tách khỏi kế hoạch chung theo lời anh 16h49 "plan mới để sửa nhé". Bên ngoài làm (cùng bên làm app v3), trên mã nguồn iOS hiện tại. Mỗi lần nộp có trang bàn giao ảnh TRƯỚC/SAU cạnh nhau cùng màn, số ảo, build 0 lỗi.

## S1. Bảng xếp hạng (ảnh "Xếp hạng Marketer", 16h48)

1. Dòng nhân viên **chỉ ghi tên** (mã NV + tên như hiện tại), **bỏ dòng phụ tên team** ("MKT Đăng"...) ở dưới. Áp cho mọi bảng xếp hạng trong app (Marketer, Sale, CSKH, Vận đơn). Muốn xem theo team thì đã có tab "Team".
2. **Có vạch ngăn giữa các hàng** (đường kẻ mảnh, màu viền nhạt như web), để mắt tách được từng người.
3. Cột "Chi phí QC" đang 0 đ ở mọi dòng trong ảnh: bên làm kiểm lại app có lấy đúng chi phí từ web không (web có chi phí từ sheet CPQC). Nếu là số ảo thì ghi rõ trong bàn giao.

4. **Áp cho MỌI mục trong app** (anh 16h50 "không chỉ mình mục đó, các mục khác cũng sửa theo vậy"): mọi bảng và danh sách có nhiều dòng (xếp hạng, danh sách đơn, khách, nhân sự, KPI, cuộc gọi...) đều có ngăn giữa các hàng theo **kiểu anh chốt 16h51: đường kẻ mảnh xanh lá nhạt + hàng lẻ tô xanh lá mờ trong suốt (~7%), KHÔNG dùng xám** (mẫu: Artifact 8CVhHW7sYQbVvkwontapZB, kiểu cuối; màu theo xanh logo #186932, nền tối dùng #7dbe34), và bỏ dòng phụ lặp lại thông tin đã có ở cột hoặc tab khác (như tên team dưới tên người).

## S2. Thanh công cụ dưới (anh 16/12 16h58)

- Tab **"Hôm nay" gộp vào "Tổng quan"**: Tổng quan mở ra mặc định kỳ "Hôm nay" (số trong ngày, sparkline theo giờ, 4 bộ phận trong ngày, cảnh báo khẩn), đổi kỳ bằng thanh thời gian như cũ.
- Chỗ trống thay bằng **tab "CSKH"** (anh chốt 17h01: "1 mục cskh riêng, ở đó quản lý tất tần tật mọi thứ của cskh"). Đã bỏ các ý "Cần làm", "Chat" (đã có tab Tin nhắn), "Xếp hạng". Trong tab CSKH (đề xuất của Đầu não, chờ anh xem):
  1. Nút to **"Ghi cuộc gọi"** (phần A plan chung), luôn ở đầu.
  2. **Hẹn gọi lại hôm nay**: khách tới giờ gọi, bấm là gọi hoặc ghi.
  3. **Cuộc gọi hôm nay**: tổng số, nghe/không nghe, Sim/Zalo, dải giờ; theo từng người (Mentor thấy team, Leader thấy bộ phận, anh thấy tất cả).
  4. **Khách đang cầm**: danh sách khách của mình, lâu chưa chăm lên đầu; bấm ra chi tiết khách.
  5. **Doanh thu CSKH + KPI**: KPI tháng, KPI thực tế, tiến độ; dòng "Chốt đơn cũ".
  6. **Xếp hạng CSKH** và bảng "mua lần đầu gì".
  7. Trang riêng bộ phận CSKH cũ trong tab Phòng ban chuyển về đây, Phòng ban chỉ còn đường dẫn sang.
  - Ai thấy tab: người thuộc CSKH và cấp quản lý (Mentor/Leader CSKH, Giám đốc, Chủ hệ thống). Người Sale/MKT không có quyền CSKH thì không hiện tab này (thanh dưới còn 4 tab).
- **Tìm KHÔNG phải tab** (anh 17h00): là **1 biểu tượng kính lúp ở thanh trên cùng**, có ở mọi tab. Bấm vào mới xổ ra thanh tìm kiếm: tìm khách/đơn theo số điện thoại, tên, mã đơn, mã vận đơn; kết quả theo quyền POS và cấp bậc. Dùng chung đường tìm `/api/app/khach-tim`.

## S3. Tab "Vận hành" đổi thành "Vận đơn" (anh 16/12 16h58, 17h06)

Đổi tên tab và mọi chữ "Vận hành" thành **"Vận đơn"**. Nội dung làm **đúng như ảnh báo cáo Vận đơn 17h gửi Zalo và trang Vận đơn trên web** (anh 17h06). Hình mẫu (số ảo): Artifact JqXaHcJddg6AMoYWwx41Uw. Nguồn: `app/zalo-boss-image.tsx` (ShipMonthPage, ShipPage), `app/van-don-view.tsx`; số lấy từ API web `/api/reports/van-don` và `/api/reports/chuyen-hom-nay`, app không tự tính.

1. Thanh kỳ: Hôm nay · Hôm qua · 7 ngày · Tháng này.
2. 4 ô đầu: **Đơn xuất đi (tháng)**, **DS chuyển đi (tháng)**, **Hôm nay 0h–giờ hiện tại** (đơn xuất đi), **Hoàn / Hủy (tháng)** kèm % (hoàn từ 7% đỏ, huỷ từ 5% đỏ).
3. Bảng **THEO DỰ ÁN · từ ngày 1**: Dự án | Sale | CSKH | (Khác nếu có) | Tổng đơn | DS chuyển đi; dòng Tổng đậm. Sale/CSKH theo người lên đơn.
4. Bảng **THEO HÃNG · từ ngày 1**: Hãng | Đơn xuất đi | Đã nhận | Hoàn | Hủy (trạng thái hiện tại).
5. Khi xem kỳ ngày: bảng THEO HÃNG VẬN CHUYỂN: Hãng | Đơn chuyển đi | Doanh số chuyển đi | Phần đơn.
6. Bấm vào số nào ra danh sách đơn của số đó (giữ kỳ, POS), mở Chi tiết đơn theo bảng quyền E1.
7. Dòng chú thích cuối như ảnh: đơn xuất đi = đơn giao cho hãng lần đầu trong tháng (theo ngày chuyển đi), số riêng của Vận đơn, không cộng vào doanh thu.
- Luật gọi tên: không dùng chữ "bán", "chốt", "doanh thu" cho Vận đơn.
- Các mục đề xuất thêm trước đó (dải bước đơn, đơn đang kẹt, theo loại đơn) xếp xuống dưới 2 bảng trên, làm sau nếu anh muốn.

### S3b. Vận đơn làm đàng hoàng theo từng đơn vị vận chuyển (anh 16/12 17h13)

Sheet tham khảo anh gửi trước đây chưa tìm lại được; tạm làm theo báo cáo Vận đơn hiện giờ (mục trên), có sheet thì sửa sau.

1. **Rõ đơn từ đơn vị vận chuyển (ĐVVC) nào.** Web đang nhận ra 6 nhóm từ đơn Pancake: Viettel Post (VTP), Shopee Express (SPX), J&T, GHN, GHTK, Khác (`lib/reports/van-don-carriers.ts`). Mỗi ĐVVC là 1 thẻ: tên + dấu nhận diện, đơn chuyển đi, doanh số chuyển đi, đang giao, đã nhận, hoàn, huỷ, tỉ lệ hoàn (từ 7% đỏ), phần trăm trên tổng đơn. Bấm thẻ ra trang riêng ĐVVC đó: số theo ngày, theo dự án, danh sách đơn.
2. Trong danh sách đơn và Chi tiết đơn: luôn hiện ĐVVC (dấu nhận diện + tên) và mã vận đơn; bấm mã vận đơn thì chép mã.
3. Nhóm "Khác" liệt kê tên gốc trên Pancake để soát, không gộp mù.
4. **Logo ĐVVC** (Đầu não trả lời, không phải tư vấn luật sư):
   - Logo là nhãn hiệu đã đăng ký của từng hãng. **Không mất phí** để dùng, nhưng **cần hãng cho phép** nếu dùng chính thức; hãng thường chỉ cấp bộ nhận diện cho đối tác có hợp đồng.
   - Dùng logo chỉ để chỉ "đơn này đi hãng nào" trong app nội bộ thì rủi ro thấp, nhưng khi đưa app lên App Store, Apple có thể đòi giấy cho phép dùng nhãn hiệu bên thứ ba (mục 5.2 quy định duyệt app).
   - **Cách làm trong plan:** mặc định dùng **huy hiệu chữ viết tắt tô theo màu nhận diện của hãng** (anh chốt 17h17: "chữ J&T thì dùng màu đỏ của họ"): J&T đỏ, Viettel Post đỏ, Shopee Express cam, GHN cam, GHTK xanh lá, Khác xám. Chữ dùng phông của app, không vẽ lại hình logo. Hai hãng trùng tông (J&T và VTP cùng đỏ, SPX và GHN cùng cam) vẫn phân biệt được nhờ chữ viết tắt. Bên làm lấy mã màu gần với màu hãng, ghi bảng màu trong bàn giao; nền tối chỉnh độ sáng cho dễ đọc. Mã app để sẵn chỗ thay bằng logo thật: khi anh xin được file logo + lời đồng ý (email) của hãng nào thì bật logo hãng đó, lưu email làm bằng chứng.
   - Không tải logo từ mạng về dùng.

## S4. Bỏ viền màu trên thẻ (anh 16/12 17h18, ảnh "Theo bộ phận")

- Các thẻ Marketing / Sale / CSKH / Vận đơn ở Tổng quan đang có **dải viền màu trên đầu thẻ** (nâu, cam, xanh dương...). **Bỏ hết** (anh đã nhắc một lần: "bỏ bớt cái viền đỏ cho đỡ vibe code"). Thẻ chỉ còn nền trắng, bo góc, bóng rất nhẹ.
- Áp cho **mọi thẻ trong app**: không viền màu trên đầu, không vạch màu bên trái, không viền màu quanh thẻ. Màu chỉ dùng cho trạng thái (đỏ khi dưới ngưỡng, xanh khi đạt) ở huy hiệu nhỏ hoặc con số, và 1 màu nhấn xanh lá logo.
- Biểu tượng bộ phận dùng 1 màu (xanh lá logo hoặc xám đậm), không mỗi bộ phận một màu.
- Trước khi nộp, bên làm soát lại toàn app, liệt kê trong bàn giao mọi chỗ đã gỡ viền.

## S5. Tin nhắn: nút soạn phải nhắn riêng được (anh 16/12 17h18)

- Hiện tại (`ios/.../Chat/ChatList.swift`): nút bút góc phải chỉ mở "Nhóm mới"; muốn nhắn riêng phải bấm biểu tượng 2 người góc trái (Danh bạ) rồi chọn người. Anh không nhận ra đường này.
- Sửa: bấm nút bút mở màn **"Tin nhắn mới"**: ô tìm người (tên, mã NV) + danh sách danh bạ; chạm 1 người là mở chat riêng với người đó. Dòng đầu danh sách là **"Tạo nhóm mới"**.
- Biểu tượng 2 người góc trái giữ là Danh bạ, thêm chữ "Danh bạ" khi giữ lâu (accessibility label đã có).
- Danh sách trống thì hiện câu hướng dẫn: "Bấm nút bút để nhắn cho một người hoặc tạo nhóm."

## S6. Thanh soạn tin trong phòng chat phải như bản mẫu Zalo (anh 16/12 17h20)

- Bản đang cài: thanh dưới chỉ có mặt cười, ô "Tin nhắn", nút ảnh; bấm thêm chỉ ra 1 ô nổi "Gửi file". Thanh công cụ kiểu Zalo trong ảnh bàn giao **không thấy đâu** trên máy thật. Bên làm trả lời rõ: đã làm chưa, ở nhánh/bản build nào, vì sao bản cài lên iPhone không có.
- Yêu cầu: thanh soạn tin đúng bản mẫu Z1–Z14 anh gửi 15/12 (`/mnt/project-files/app-ios/mau-chat-zalo/mau-z1-z14-anh-gui-1512.html`): nút sticker, ô nhập, nút "…" mở **khay đính kèm dạng lưới**, nút ghi âm, nút ảnh; gõ chữ thì hiện nút gửi.
- Khay đính kèm có ít nhất: Ảnh, File, **Khách** (Z15), **Đơn** (E2.1), Vị trí, Danh thiếp. Không dùng ô nổi 1 dòng "Gửi file".
- Bàn giao phải là **ảnh chụp từ đúng bản cài trên iPhone anh** (ghi số build), không phải ảnh dựng.

## Cách kiểm
- Mở Xếp hạng Marketer, Sale, CSKH, Vận đơn: mỗi dòng 1 tên, không có dòng team, có vạch giữa các hàng.
- Chọn kỳ có chi phí trên web (vd tháng này): cột Chi phí QC khớp số web cùng kỳ, cùng POS.
