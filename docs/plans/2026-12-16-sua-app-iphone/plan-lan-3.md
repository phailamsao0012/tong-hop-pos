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

### S16.2 Cấp quyền gọi (LÀM NHƯNG ẨN, TẮT SẴN)

> Anh Vũ 17/12 8h01: "cứ cho plan làm, nhưng tính năng đấy ẩn đi và chưa hoạt động, nào t ok mới cho hoạt động". Bên làm app LÀM ĐỦ mục này nhưng đặt sau công tắc `goi_cap_quyen_v1` ở máy chủ, mặc định TẮT. Khi tắt: app không hiện nút nào của mục này, đường máy chủ của mục này trả 404. Chỉ anh Vũ bảo bật mới bật.

- Người cầm khách, hoặc cấp trên của người đó, bấm "Cho người khác gọi" trên chi tiết khách hoặc chi tiết đơn, chọn người nhận và thời hạn (hôm nay, 7 ngày, tới khi thu lại).
- Người được cấp: nút Gọi sáng lên với đúng khách đó, thấy số đầy đủ trong thời hạn. Hết hạn tự mất.
- Có nút "Thu lại quyền". Có danh sách "Tôi đã cho ai gọi" và "Tôi được cho gọi khách nào".

### S16.3 Chuyển số (LÀM NHƯNG ẨN, TẮT SẴN)

> Anh Vũ 17/12 8h01: "cứ cho plan làm, nhưng tính năng đấy ẩn đi và chưa hoạt động, nào t ok mới cho hoạt động". Bên làm app LÀM ĐỦ mục này nhưng đặt sau công tắc `goi_cap_quyen_v1` ở máy chủ, mặc định TẮT. Khi tắt: app không hiện nút nào của mục này, đường máy chủ của mục này trả 404. Chỉ anh Vũ bảo bật mới bật.

- Người cầm khách hoặc cấp trên bấm "Chuyển khách cho người khác". Người nhận thành người cầm, người cũ mất quyền gọi.
- Phải gõ lý do. Người nhận có thông báo trong app.

### S16.4 Nhật ký

Mỗi lần gọi, cấp quyền, thu lại, chuyển số đều ghi: ai, lúc nào, khách nào (số che), cho ai, lý do. Chủ hệ thống xem được trên web.

## S17. Ghi nhật ký mọi hoạt động chạm tới số khách, đơn hàng (anh Vũ 17/12/2026 8h02)

Lời anh: "tất cả mọi hoạt động liên quan tới số của khách hàng, đơn hàng, ... đều phải ghi nhật kí".

Áp cho cả app và các đường máy chủ app gọi. Máy chủ ghi (bảng nhật ký sẵn có của web), app không tự ghi.

| Hoạt động | Phải ghi |
|---|---|
| Mở chi tiết đơn, mở thẻ đơn trong chat | ai, lúc nào, đơn nào, mở từ đâu (app / chat) |
| Bị chặn khi mở đơn hoặc khách | ai, đơn / khách nào, lý do chặn |
| Mở hồ sơ khách, mở thẻ khách | ai, khách nào (số che) |
| Bấm Gọi (lấy số đầy đủ) | ai, khách nào, từ đơn nào |
| Tìm khách, tìm đơn | ai, lúc nào, số kết quả. KHÔNG ghi nguyên chuỗi đã gõ nếu là số điện thoại, chỉ ghi dạng che |
| Xem lịch sử cuộc gọi của một nhân viên | ai xem, xem của ai, khoảng ngày |
| Ghi cuộc gọi, sửa, hoàn tác | ai, khách nào, kết quả |
| Gửi thẻ khách / thẻ đơn vào chat | ai gửi, phòng nào, khách / đơn nào |
| Xuất, chép, chia sẻ danh sách có khách hoặc đơn | ai, loại danh sách, số dòng |
| Cấp quyền gọi, thu lại, chuyển số (S16.2, S16.3) | như S16.4 |

Quy định chung:

- Trong nhật ký ghi MÃ KHÁCH và MÃ ĐƠN đầy đủ (tra ngược ra đúng khách, đúng đơn khi cần kiểm), còn số điện thoại chỉ ở dạng che giữa. Số đầy đủ chỉ nằm một chỗ là bảng khách (anh Vũ ok 17/12 8h05).
- Ghi nhật ký hỏng thì hoạt động lấy số đầy đủ (bấm Gọi) phải bị từ chối, không được cho qua im lặng.
- Chủ hệ thống xem và lọc được trên web theo người, theo khách, theo đơn, theo ngày.

**Hiện trạng bản lần 2:** đã ghi mở đơn, bị chặn, bấm Gọi, mở hồ sơ khách. CHƯA ghi: tìm khách / đơn, mở thẻ đơn và thẻ khách, xem lịch sử cuộc gọi, Vận đơn theo hãng (có danh sách đơn).

**Cách kiểm:** làm lần lượt từng dòng trong bảng bằng một tài khoản thử, rồi mở nhật ký trên web: mỗi thao tác phải có đúng một dòng, không dòng nào chứa số điện thoại đầy đủ.

### Cách kiểm

1. Tài khoản A cầm khách, B cùng team không cầm. B mở đơn: nút Gọi mờ, số che. Gọi thẳng đường lấy số bằng tài khoản B: 403.
2. Công tắc tắt (mặc định): không có nút "Cho người khác gọi", "Chuyển khách" ở đâu cả; gọi thẳng đường máy chủ của 2 mục này trả 404.
2b. Bật công tắc trên bản thử số ảo: A cấp quyền cho B "hôm nay" thì B gọi được, sang ngày sau B lại mờ; A chuyển khách cho B thì B gọi được, A mờ. Tắt lại: mọi nút biến mất.
3. Leader của A mở đơn: gọi được.
4. Nhật ký có đủ các dòng tương ứng.
5. Ảnh trước và sau cho từng bước.

### Còn chờ anh Vũ

- Chuyển số có đổi luôn người cầm khách bên Pancake không: để lúc anh bảo mở S16.3 mới chốt.
