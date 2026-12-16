# Plan: Sửa giao diện app iPhone (anh Vũ, 16/12/2026)

Tách khỏi kế hoạch chung theo lời anh 16h49 "plan mới để sửa nhé". Bên ngoài làm (cùng bên làm app v3), trên mã nguồn iOS hiện tại. Mỗi lần nộp có trang bàn giao ảnh TRƯỚC/SAU cạnh nhau cùng màn, số ảo, build 0 lỗi.

## S1. Bảng xếp hạng (ảnh "Xếp hạng Marketer", 16h48)

1. Dòng nhân viên **chỉ ghi tên** (mã NV + tên như hiện tại), **bỏ dòng phụ tên team** ("MKT Đăng"...) ở dưới. Áp cho mọi bảng xếp hạng trong app (Marketer, Sale, CSKH, Vận đơn). Muốn xem theo team thì đã có tab "Team".
2. **Có vạch ngăn giữa các hàng** (đường kẻ mảnh, màu viền nhạt như web), để mắt tách được từng người.
3. Cột "Chi phí QC" đang 0 đ ở mọi dòng trong ảnh: bên làm kiểm lại app có lấy đúng chi phí từ web không (web có chi phí từ sheet CPQC). Nếu là số ảo thì ghi rõ trong bàn giao.

4. **Áp cho MỌI mục trong app** (anh 16h50 "không chỉ mình mục đó, các mục khác cũng sửa theo vậy"): mọi bảng và danh sách có nhiều dòng (xếp hạng, danh sách đơn, khách, nhân sự, KPI, cuộc gọi...) đều có ngăn giữa các hàng theo **kiểu anh chốt 16h51: đường kẻ mảnh xanh lá nhạt + hàng lẻ tô xanh lá mờ trong suốt (~7%), KHÔNG dùng xám** (mẫu: Artifact 8CVhHW7sYQbVvkwontapZB, kiểu cuối; màu theo xanh logo #186932, nền tối dùng #7dbe34), và bỏ dòng phụ lặp lại thông tin đã có ở cột hoặc tab khác (như tên team dưới tên người).

## Cách kiểm
- Mở Xếp hạng Marketer, Sale, CSKH, Vận đơn: mỗi dòng 1 tên, không có dòng team, có vạch giữa các hàng.
- Chọn kỳ có chi phí trên web (vd tháng này): cột Chi phí QC khớp số web cùng kỳ, cùng POS.
