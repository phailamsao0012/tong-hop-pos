# Sửa app iPhone, lần 3

Việc mới sau khi `plan-lan-2.md` đã gửi bên làm app. File lần 1 và lần 2 không sửa nữa.

## S16. Nút Gọi: chỉ người cầm khách mới gọi được (anh Vũ 17/12/2026 7h56)

Lời anh: "chỉ người nào cầm data đó mới gọi được, người khác không ấn gọi được, và thêm chức năng như thêm quyền cho gọi hoặc chuyển số thì người kia mới gọi hoặc thấy số đầy đủ được".

**Hiện trạng bản lần 2:** ai xem được đơn thì bấm Gọi đều nhận số đầy đủ của khách. Sai với ý anh.

### S16.1 Ai gọi được

- Người **đang cầm khách** (người được giao khách đó trên POS) bấm Gọi thì máy quay số. Chỉ lúc bấm, máy chủ mới trả số đầy đủ.
- Cấp trên của người cầm khách (chủ hệ thống, giám đốc, leader, mentor của team đó) cũng gọi thẳng được, không cần cấp quyền (anh Vũ 17/12 8h00).
- Người khác xem được đơn nhưng **không bấm Gọi được**: nút mờ, dưới nút ghi "Khách do <mã NV> đang cầm". Số điện thoại luôn che giữa.
- Máy chủ là nơi quyết định. App chỉ ẩn nút là chưa đủ: gọi thẳng đường lấy số mà không có quyền thì trả 403.

### S16.2 Cấp quyền gọi (CHỈ LÊN PLAN, CHƯA LÀM, ẨN)

> Anh Vũ 17/12 8h00: "lên plan thôi, chưa triển khai phần này, phần này ẩn... nào t bảo mở thì m hãy mở". Bên làm app KHÔNG làm mục này, không hiện nút nào của mục này, cho tới khi anh Vũ bảo mở.

- Người cầm khách, hoặc cấp trên của người đó, bấm "Cho người khác gọi" trên chi tiết khách hoặc chi tiết đơn, chọn người nhận và thời hạn (hôm nay, 7 ngày, tới khi thu lại).
- Người được cấp: nút Gọi sáng lên với đúng khách đó, thấy số đầy đủ trong thời hạn. Hết hạn tự mất.
- Có nút "Thu lại quyền". Có danh sách "Tôi đã cho ai gọi" và "Tôi được cho gọi khách nào".

### S16.3 Chuyển số (CHỈ LÊN PLAN, CHƯA LÀM, ẨN)

> Anh Vũ 17/12 8h00: "lên plan thôi, chưa triển khai phần này, phần này ẩn... nào t bảo mở thì m hãy mở". Bên làm app KHÔNG làm mục này, không hiện nút nào của mục này, cho tới khi anh Vũ bảo mở.

- Người cầm khách hoặc cấp trên bấm "Chuyển khách cho người khác". Người nhận thành người cầm, người cũ mất quyền gọi.
- Phải gõ lý do. Người nhận có thông báo trong app.

### S16.4 Nhật ký

Mỗi lần gọi, cấp quyền, thu lại, chuyển số đều ghi: ai, lúc nào, khách nào (số che), cho ai, lý do. Chủ hệ thống xem được trên web.

### Cách kiểm

1. Tài khoản A cầm khách, B cùng team không cầm. B mở đơn: nút Gọi mờ, số che. Gọi thẳng đường lấy số bằng tài khoản B: 403.
2. Không có nút "Cho người khác gọi" ở đâu cả (S16.2 đang ẩn).
3. Leader của A mở đơn: gọi được. Không có nút "Chuyển khách" ở đâu cả (S16.3 đang ẩn).
4. Nhật ký có đủ các dòng tương ứng.
5. Ảnh trước và sau cho từng bước.

### Còn chờ anh Vũ

- Chuyển số có đổi luôn người cầm khách bên Pancake không: để lúc anh bảo mở S16.3 mới chốt.
