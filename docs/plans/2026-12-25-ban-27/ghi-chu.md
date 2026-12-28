# Bản 27 ghi việc
## Tổng quan
1 Home 637 đơn chốt: đã sửa ở bản 26
2-5 Home Vận đơn: Đơn vào Chờ xác nhận (maDaChot), Chưa xuất, Đang giao [2], Hủy [6]: basis=confirmed dem=vao-cho-xn loc (bảng A dòng 6)
7 Departments Danh sách Vận đơn: đã sửa ở bản 26 (vao-cho-xn); hrTeam do OrderListView gắn
8 Doanh thu công ty: đã sửa ở bản 26
10 Mục tiêu tháng: kỳ khác Tháng này/Tháng trước hiện "—"; đích sang trang Theo POS (cùng kỳ đang xem)
11-13 Khách hàng: ô mở đúng nhóm (khach:tong/active/loyal/spend, dormant-60, dormant-90, khach:30-45…90+), API.customers thêm group (mã hoá)
14 Khối Khách hàng tải lại khi đổi POS / kéo làm mới
15 hrTeam: đã sửa ở bản 26
24 closedOrders: đã sửa ở bản 26
9 thẻ MKT khi chọn nhóm đơn: dùng số bảng chung (đã lọc nhóm), ẩn "số new"
16 DeptDestination ưu tiên kỳ/POS/nhóm đơn được truyền (ô Hôm nay ở Trang chủ, thẻ thông báo)
17 PipelineView gửi product cho API.pipeline (+ danh sách gửi product). Ghi chú trên thẻ Đơn chuyển đi khi lọc nhóm: chưa làm, chờ máy chủ
18 Khách quá 20 ngày: mở CareView ô Cần chăm sóc (minDays 20) – route page care-20
19 Báo cáo tháng Tổng doanh thu: đã sửa ở bản 26; câu ghi chú đổi thành ngày tạo đơn
20 Đơn đang xử lý: theo ngày tạo, loc [0,17,1,11,20,12,13,8,9,2]
21 Báo cáo tuỳ chỉnh: mọi chỉ số basis created (bảng A), "Số đơn hàng" → "Đơn chốt", Đơn tạo dem don-tao loc trừ mã 7, cột kẹp trong kỳ
22 KPI Sale: đã sửa ở bản 26
23 Bộ lọc Chờ xác nhận (Lọc đơn, Đơn nguồn): loc [17], không gửi group
## Vận đơn
2 Bảng Theo dự án: dòng không rõ mã cửa hàng thì không bấm được (posId đã có từ bản 26)
3 Cột Khác: vdDept=khac (cột Sale/CSKH gửi vdDept=sale/cskh), mọi ô tab gửi basis=sent&dem=chuyen-di, không group=shipped
5 Ô Hoàn / Huỷ tách hai ô: returned và cancelled (dem chuyen-di)
6 Đơn đang chờ xác nhận + app://unconfirmed: loc [17] (OrderQuery.choXacNhan)
7 Người gọi xác nhận: Route.dept(.vandon, period, pos) + DeptDestination ưu tiên kỳ truyền vào
8 Nhãn N đơn Danh sách Vận đơn: đã sửa ở bản 26
9 Thẻ MKT nhan-vien dept=mkt: mở MarketingView lọc marketer
10 Thẻ MKT dòng team / marketer / sản phẩm: đọc q team, marketer, sp
11 Thẻ team CSKH: by=seller
12 BaoCaoDestination không mang nhóm đơn / team con của app
13 app://sale, sale-team: DeptDestination ưu tiên kỳ/POS của thẻ, nhóm đơn "all"
14 Link có ngày mà không ghi pos: mọi POS
15 Ngoài team: đề ghi "Sửa: không", không làm
16 Chốt đơn cũ: host don đọc dem (chot-don-cu); link thẻ hiện là app://cskh nên cần máy chủ đổi link
19 Hàng Tổng bảng Theo ngày (đường dự phòng): lấy từ số theo hãng cả kỳ; bảng ngày của trang hãng chưa làm
29 Khách quá 20 ngày: CareView mở sẵn Cần chăm sóc (minDays 20)
30 Thẻ Báo cáo trong ca: nút mở trang Điều hành trong ca (app://trong-ca), tên "Tỉ lệ chốt trong ca dưới 40%"
## Sale, Vận hành đơn, Trong ca
1 Vận hành đơn: hàng "Đơn mới chờ xác nhận ngay" số = pending, danh sách loc [17] theo ngày tạo; cột "Chờ XN" đổi thành "Mới" (group new)
2 Đơn đã chốt & Người xác nhận: đã sửa ở bản 26 (loc trừ 0, 7); mặc định đổi sang Theo ngày tạo
3 Cột "Đã XN" đổi tên "Chưa xuất kho", loc [17,1,8,9,11,12,13,20] theo mốc đang xem
4 Cột Giao vận và hàng giao vận: loc [2], bỏ chữ "& Đã giao"
6 Trong ca Số đã nhận: đã sửa ở bản 26 (dem trong-ca, shift)
7 Trong ca Số đã chốt / dòng nhân viên: đã sửa ở bản 26; dòng nhân viên đổi "đơn" thành "số"
8 Diễn biến theo giờ: dem trong-ca + giữ hour, theo ngày tạo
9 Cảnh báo quá tải: group new, dem trong-ca (vẫn dò tên bằng hasPrefix tới khi máy chủ trả employeeId)
11 Đơn chốt theo người: đã sửa ở bản 26
12 KPI doanh số theo người: kỳ khác tháng / lọc POS, nhóm đơn thì không so KPI tháng, ghi phạm vi (cách nhẹ)
13 hrTeam: đã sửa ở bản 26
18 Data được cấp thẻ tháng: kẹp trong kỳ, dem data-cap, tiêu đề "Đơn chia trong tháng"
19 Data được cấp dòng nhân viên: dem data-cap, Chưa gán gửi sellerId=__none
## CSKH
1-9 Đơn chốt CSKH (bảng Cuộc gọi, KPI, Xếp hạng, Top 3, Cuộc gọi, So sánh, Chi tiết NV): đã sửa ở bản 26
10 Cột Khách: kỳ dài hơn 1 ngày ghi "Lượt KH" / "Lượt khách đã gọi", không truyền expectedCustomers
13 N khách quá 20 ngày (Khách đang cầm): over20 + neverNoted của máy chủ, bấm mở Cần chăm sóc (minDays 20)
14 Huy hiệu trang CSKH: mở care-20, câu "chưa ghi chú hoặc quá 20 ngày"
15 Ô Cần chăm sóc = over20 + chưa ghi chú (cùng nguồn staff[]), nhãn dòng >= 20 / >= 7
16 Ô "Có nguy cơ rời" đổi thành "Chưa ghi chú hoặc quá 7 ngày" = over7 + chưa ghi chú
20 Trang Cuộc gọi: Chưa liên hệ minDays -1, Đã liên hệ bỏ khách chưa ghi chú, số đúng theo danh sách (chưa thêm nút tải thêm)
21 Huy hiệu "N cuộc hôm nay" (chưa mở trang Cuộc gọi kỳ Hôm nay)
23 hrTeam: đã sửa ở bản 26
24 Bảng cả đội by=seller, câu Terms "(người bán trên đơn)"
27 Banner KPI tháng đội: mở KPI CSKH chế độ Đội nhóm (chưa đổi cách tính mục tiêu ở chế độ này)
31 Ô nhóm khách: xem Tổng quan 11-13
32 Hẹn gọi lại hôm nay: bỏ dò chữ "gọi lại" trong ghi chú cũ
33 + yêu cầu 2: DonLink: mọi ô mở danh sách đơn không bấm được và ẩn mũi tên khi tài khoản không có quyền raw-orders
37 Data được cấp: xem Sale 18-19
## Marketing
1 KPI DT New theo người: basis created đã sửa ở bản 26; nhóm mktclosed cần máy chủ
2 Data được cấp dòng nhân viên: posId của dòng (có sẵn), dem data-cap, kẹp kỳ; basis first_assigned cần máy chủ
3 Data được cấp thẻ tháng: kẹp kỳ, tiêu đề "Đơn chia trong tháng"; first_assigned cần máy chủ
4 Chưa gán: sellerId=__none (máy chủ phải hiểu __none)
5 Nút (i) DT New: số và kỳ trước theo DT New, sửa chữ (ngày tạo đơn, gồm huỷ/hoàn sau xác nhận, ROAS); danh sách "Đơn DT New" chờ nhóm mktclosed của máy chủ
6 Quyền: DonLink (xem CSKH 33)
