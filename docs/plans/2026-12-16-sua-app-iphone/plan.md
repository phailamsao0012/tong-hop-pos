# Plan: Sửa giao diện app iPhone (anh Vũ, 16/12/2026)

Tách khỏi kế hoạch chung theo lời anh 16h49 "plan mới để sửa nhé". Bên ngoài làm (cùng bên làm app v3), trên mã nguồn iOS hiện tại. Mỗi lần nộp có trang bàn giao ảnh TRƯỚC/SAU cạnh nhau cùng màn, số ảo, build 0 lỗi.

## S1. Bảng xếp hạng (ảnh "Xếp hạng Marketer", 16h48)

1. Dòng nhân viên **chỉ ghi tên** (mã NV + tên như hiện tại), **bỏ dòng phụ tên team** ("MKT Đăng"...) ở dưới. Áp cho mọi bảng xếp hạng trong app (Marketer, Sale, CSKH, Vận đơn). Muốn xem theo team thì đã có tab "Team".
2. **Có vạch ngăn giữa các hàng** (đường kẻ mảnh, màu viền nhạt như web), để mắt tách được từng người.
3. Cột "Chi phí QC" đang 0 đ ở mọi dòng trong ảnh: bên làm kiểm lại app có lấy đúng chi phí từ web không (web có chi phí từ sheet CPQC). Nếu là số ảo thì ghi rõ trong bàn giao.

4. **Áp cho MỌI mục trong app** (anh 16h50 "không chỉ mình mục đó, các mục khác cũng sửa theo vậy"): mọi bảng và danh sách có nhiều dòng (xếp hạng, danh sách đơn, khách, nhân sự, KPI, cuộc gọi...) đều có ngăn giữa các hàng theo **kiểu anh chốt 16h51: đường kẻ mảnh xanh lá nhạt + hàng lẻ tô xanh lá mờ trong suốt (~7%), KHÔNG dùng xám** (mẫu: Artifact 8CVhHW7sYQbVvkwontapZB, kiểu cuối; màu theo xanh logo #186932, nền tối dùng #7dbe34), và bỏ dòng phụ lặp lại thông tin đã có ở cột hoặc tab khác (như tên team dưới tên người).

## S2. Thanh công cụ dưới (anh 16/12 16h58)

- Tab **"Hôm nay" gộp vào "Tổng quan"**: Tổng quan mở ra mặc định kỳ "Hôm nay" (số trong ngày, sparkline theo giờ, 4 bộ phận trong ngày, cảnh báo khẩn), đổi kỳ bằng thanh thời gian như cũ.
- Chỗ trống thay bằng tab mới. **Chờ anh chọn** (Đầu não đề xuất "Cần làm"):
  - **Cần làm**: việc của chính người đang đăng nhập, có số đỏ trên tab. Nhân viên: khách hẹn gọi lại tới giờ, đơn của mình chờ xác nhận, đơn hoàn cần gọi. Mentor/Leader: thêm người trong team chưa ghi cuộc gọi, TL chốt đỏ. Chủ hệ thống: thêm yêu cầu chờ duyệt (đổi SĐT/email, tài khoản mới), cảnh báo hoàn/huỷ đỏ.
  - **Chat**: đưa chat lên thanh dưới, có số tin chưa đọc.
- **Tìm KHÔNG phải tab** (anh 17h00): là **1 biểu tượng kính lúp ở thanh trên cùng**, có ở mọi tab. Bấm vào mới xổ ra thanh tìm kiếm: tìm khách/đơn theo số điện thoại, tên, mã đơn, mã vận đơn; kết quả theo quyền POS và cấp bậc. Dùng chung đường tìm `/api/app/khach-tim`.

## S3. Tab "Vận hành" đổi thành "Vận đơn" (anh 16/12 16h58)

- Đổi tên tab và mọi chữ "Vận hành" thành **"Vận đơn"**. Sửa lại cấu trúc bên trong cho đúng nghĩa vận đơn. **Chờ anh nói nốt ý** ("vận đơn thì phải ..." anh gõ dở). Đề xuất của Đầu não, theo quy tắc gọi tên số của web (không gọi là bán hàng, chốt hay doanh thu):
  1. Đầu trang: **Đơn chuyển đi** và **Doanh số chuyển đi** của kỳ, so kỳ trước.
  2. Dải bước: Đơn vào Chờ xác nhận → Đã xác nhận → Đang giao → Giao thành công → Hoàn → Huỷ. Bấm bước nào ra danh sách đơn bước đó.
  3. Tỉ lệ hoàn (từ 7% đỏ), tỉ lệ huỷ (từ 5% đỏ), theo POS và theo sản phẩm.
  4. Đơn cần xử lý: chờ xác nhận quá lâu, đang giao quá hạn, hoàn chưa đối soát.
  5. Theo hãng vận chuyển: số đơn, tỉ lệ giao thành công, thời gian giao trung bình.
  6. Người lên đơn: số đơn chuyển đi, tỉ lệ hoàn/huỷ của từng người.
- Giữ luật cũ của anh (10/10): Vận đơn không dùng chữ "bán", "chốt", "doanh thu"; số chuyển đi tính theo ngày gửi hàng (đọc `sentBasis` từ API web, app không tự tính).

## Cách kiểm
- Mở Xếp hạng Marketer, Sale, CSKH, Vận đơn: mỗi dòng 1 tên, không có dòng team, có vạch giữa các hàng.
- Chọn kỳ có chi phí trên web (vd tháng này): cột Chi phí QC khớp số web cùng kỳ, cùng POS.
