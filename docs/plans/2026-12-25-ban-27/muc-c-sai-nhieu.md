## C. Bản 27: từng chỗ một
Chỗ nào ghi `basis=closed`, `counted=1`, `codes`, `group=assigned`, `group=live` hay "máy chủ thêm…" thì KHÔNG làm theo chữ đó, dùng bảng A. Việc nào cần đổi con số, đổi quyền hay thêm số mới ở máy chủ thì để lại, ghi vào danh sách gửi Đầu não.
### Tổng quan, Trang chủ (45 chỗ; mới soi một lượt, đọc lại mã trước khi sửa)
1. **Đơn chốt (Tỷ lệ chốt), thẻ Số liệu & KH** [sai nhiều] ở Home.swift:637
   - Lệch khi: Đơn tạo hôm nay còn Chờ xác nhận có trong số, không có trong danh sách. Đơn tạo hôm qua, hôm nay mới xác nhận thì ngược lại. Thử số ảo kỳ Hôm nay: số 110, danh sách 123 (thiếu 25 đơn Chờ xác nhận, thừa 35 đơn tạo ngày trước).
   - Sửa: Đổi thành q("closed", "created", "Đơn chốt"). Bỏ ghi chú cũ ở Shared.swift:97-99, 123, 145-149.
2. **Vận đơn: Đơn chốt** [sai nhiều] ở Home.swift:524
   - Lệch khi: Đơn đang Chờ xác nhận và đơn đã hủy sau khi chốt có trong số, không có trong danh sách. Thử số ảo 3 ngày: số 432, danh sách 391.
   - Sửa: basis=closed, trạng thái bỏ 0 và 7 (loc [{"f":"status","m":"out","v":["0","7"]}]), đổi tên thành "Đơn vào Chờ xác nhận".
3. **Vận đơn: Chưa xuất** [sai nhiều] ở Home.swift:711
   - Lệch khi: Mọi đơn Chờ xác nhận có trong số, không có trong danh sách. Thử số ảo: số 154, danh sách 127, thiếu đúng 27 đơn Chờ xác nhận.
   - Sửa: basis=closed và loc status in [17,1,8,9,11,12,13,20].
4. **Vận đơn: Đang giao** [sai nhiều] ở Home.swift:708
   - Lệch khi: Đơn đang đóng hàng (8), chờ chuyển (9) có trong danh sách, không có trong số. Thử số ảo: số 248, danh sách 312.
   - Sửa: basis=closed và loc status in [2].
5. **Vận đơn: Hủy** [sai nhiều] ở Home.swift:710
   - Lệch khi: Đơn vào Chờ xác nhận rồi bị hủy (chưa từng xác nhận) có trong số, không có trong danh sách; đơn Đã xóa thì ngược lại. Thử số ảo: số 30, danh sách 11.
   - Sửa: basis=closed và loc status in [6].
7. **Tra cứu Danh sách Vận đơn & Giờ xác nhận (N đơn)** [sai nhiều] ở Departments.swift:1232-1238, bộ lọc ở 977-981
   - Lệch khi: Đơn đang Chờ xác nhận (việc chính của Vận đơn) và đơn không xác nhận được có trong số, không có trong danh sách. Thử số ảo: nhãn 432, danh sách 391.
   - Sửa: basis=closed, loc bỏ 0 và 7, gửi hrTeam. Các bước con (sent, returned, waiting, failed...) có thể lấy /api/reports/van-don?card=..., điều kiện đã trùng số.
8. **Doanh thu công ty (thẻ xanh)** [sai nhiều] ở TongQuan23.swift:83; đích Shared.swift:461, Home.swift:216
   - Lệch khi: Đang xem Tháng này, chạm vào số thì trang mở ra là số hôm nay.
   - Sửa: Cho route overviewRef mang kỳ: OverviewView(refFirst: true, initialPeriod: nav.period). Trang chủ cá nhân (HomeFeed.swift:279, 295) truyền .today vì số ở đó là số hôm nay.
9. **MKT, DT New và số new khi đang chọn nhóm đơn** [sai nhiều] ở TongQuan23.swift:403, 416-419, 485-489; nguồn Home.swift:147
   - Lệch khi: Chọn Gentadox: thẻ Sale, CSKH đổi theo, thẻ MKT đứng nguyên và không ghi gì (bảng cũ có ghi, Home.swift:78). Thử số ảo: đúng ra 4,06 triệu, thẻ hiện 141,4 triệu.
   - Sửa: SoMkt.chon(product == "all" ? mkt : nil, data?.mkt), ẩn dòng "số new" khi lọc nhóm đơn. Trang MKT mở ra phải ghi "mọi sản phẩm".
10. **Mục tiêu tháng POS (Đã đạt / Mục tiêu)** [sai nhiều] ở Home.swift:656-687
   - Lệch khi: Ở Hôm nay hoặc 7 ngày: doanh thu một ngày chia mục tiêu cả tháng, ra vài phần trăm. Chỉ đúng khi kỳ là Tháng này hoặc Tháng trước. Chạm vào ra số của bộ phận khác.
   - Sửa: Lấy overview riêng từ ngày 1 tới hôm nay, hoặc hiện "—" khi không xem tháng như DeptProgressCard đã làm (OverviewParts.swift:104-127). Đổi đích sang trang Theo POS kỳ Tháng.
11. **Khách hàng: Tổng khách, Hoạt động 30 ngày, Thân thiết, Tổng chi tiêu** [sai nhiều] ở Home.swift:579-581, 584
   - Lệch khi: Chạm "Thân thiết 1.200" mở ra ô tìm trống, không biết 1.200 khách nào.
   - Sửa: Mở danh sách khách gọi /api/reports/customers: Tổng khách segment rỗng, Hoạt động group=active (khớp <30 ngày, segment=active là <=30), Thân thiết segment=loyal, Tổng chi tiêu sort=spend.
12. **Khách hàng: Nguy cơ rời bỏ, Lâu chưa mua (>90)** [sai nhiều] ở Home.swift:582-583
   - Lệch khi: Khách mua 3 lần, 80 ngày chưa mua có trong số Nguy cơ rời bỏ, không có trong danh sách mở ra.
   - Sửa: Mở DormantView(days: 60) cho Nguy cơ rời bỏ, DormantView(days: 90) cho Lâu chưa mua.
13. **Khách lâu chưa mua: 30-45, 46-60, 61-90, trên 90 ngày** [sai nhiều] ở Home.swift:594-602
   - Lệch khi: Chạm "Trên 90 ngày" ra danh sách khách 31-90 ngày.
   - Sửa: Truyền nhóm sang DormantView và gửi group=30-45 | 46-60 | 61-90 | 90+ (API.customers chưa có tham số group).
14. **Khối Khách hàng và Khách lâu chưa mua sau khi đổi POS** [sai nhiều] ở Home.swift:730, 754
   - Lệch khi: Mở app ở Mọi POS rồi chọn Thủy sản: khối vẫn hiện số mọi POS. Kéo để làm mới cũng không đổi.
   - Sửa: Tải lại khi POS đổi hoặc force = true; xoá customers khi POS của số khác POS đang chọn.
15. **Mọi số bấm ra danh sách đơn khi đang chọn một team** [sai nhiều] ở Home.swift:437, 749; Departments.swift:1232
   - Lệch khi: Thử số ảo, team Sale 5 người: số 71 đơn chốt, danh sách 385 đơn (397 với bộ lọc app đang dùng).
   - Sửa: Thêm OrderQuery.hrTeam vào queryString (Shared.swift:31-47), điền từ applied?.id. Bỏ dòng ghi chú khi đã lọc.
16. **4 ô bộ phận ở Trang chủ cá nhân (số Hôm nay) và nút "Xem bộ phận Sale" trên thẻ thông báo** [sai nhiều] ở HomeFeed.swift:351-357; ZbsNotificationCard.swift:369-374; đích Departments.swift:839-841
   - Lệch khi: Lần trước để kỳ Tháng: ô ghi số hôm nay, trang mở ra là số cả tháng.
   - Sửa: DeptDestination ưu tiên kỳ, POS, nhóm đơn của lượt mở khi có truyền và chuyển tiếp xuống trang con; hoặc đặt nav.period = .today trước khi mở.
17. **Đơn chuyển đi (thẻ, bảng) và khối Vận đơn "Xem chi tiết" khi đang chọn nhóm đơn** [sai nhiều] ở TongQuan23.swift:403, 420; Departments.swift:851; Home.swift:521; PipelineView.swift:498
   - Lệch khi: Thử số ảo, chọn Gentadox: thẻ 9 đơn, trang Vận đơn 248 đơn.
   - Sửa: Truyền product vào API.pipeline ở PipelineView.swift:498 (máy chủ đã nhận). Thêm ghi chú trên thẻ Vận đơn cho tới khi máy chủ lọc được.
18. **Khách quá 20 ngày chưa ghi chú (Cần chú ý, Cần xử lý, Thông báo)** [sai nhiều] ở Tabs.swift:667-671, 697-701; hiện ở TongQuan23.swift:441, HomeFeed.swift:414
   - Lệch khi: Khách mới phân công, chưa ghi chú lần nào có trong số cảnh báo, không có trong ô Cần chăm sóc; mở trang không thấy con số vừa bấm.
   - Sửa: Mở CareView với minDays=20 (danh sách này đúng điều kiện của số).
19. **Báo cáo tháng: Tổng doanh thu** [sai nhiều] ở MoreViews.swift:195
   - Lệch khi: Đơn tạo 30/11, xác nhận 1/12: tiền tính cho tháng 11, danh sách nằm ở tháng 12. Đơn Chờ xác nhận không có trong danh sách.
   - Sửa: basis=created. Sửa chú thích "tính theo giờ xác nhận lần đầu" ở MoreViews.swift:231 thành theo ngày tạo đơn.
20. **Báo cáo tháng: Đơn đang xử lý** [sai nhiều] ở MoreViews.swift:212, tính ở 203-204
   - Lệch khi: Đơn Mới, đang đóng hàng, đang giao có trong số, không có trong danh sách. Thử số ảo: số 789, danh sách 103.
   - Sửa: group rỗng, basis=created, loc status in [0,17,1,11,20,12,13,8,9,2].
21. **Báo cáo tùy chỉnh: cột Doanh thu, Số đơn hàng, Đơn tạo** [sai nhiều] ở MoreViews.swift:485-496, tên ở 337-339
   - Lệch khi: Kỳ 90 ngày bắt đầu giữa tháng 9, nhóm theo tháng: chạm cột T09 mở cả tháng 9, có đơn đầu tháng không thuộc cột. Cột ngày lệch như Đơn chốt.
   - Sửa: basis=created cho mọi chỉ số; đổi tên "Số đơn hàng" thành "Đơn chốt"; Đơn tạo thêm loc bỏ mã 7; kẹp start, end của cột vào period.range.
22. **KPI Sale (chỉ xem): Doanh thu Sale và từng người** [sai nhiều] ở MoreViews.swift:899, 904-920, 984-987; PersonKpiCard.swift:145
   - Lệch khi: Đơn tạo cuối tháng, đầu tháng sau mới xác nhận: có tiền ở KPI tháng này, không có trong danh sách. Thử số ảo team Sale 3 ngày: số 178, danh sách 188; đổi sang created thì đúng 178.
   - Sửa: Đổi basis thành created ở dòng 915 và 986.
23. **Bộ lọc "Chờ xác nhận" ở Đơn nguồn và ở phiếu Lọc đơn** [sai nhiều] ở MoreViews.swift:20, 38; Shared.swift:1608, 1624
   - Lệch khi: Thử số ảo: có 27 đơn Chờ xác nhận, chọn bộ lọc này ra 0 đơn.
   - Sửa: group rỗng, loc [{"f":"status","m":"in","v":["17"]}] (đã thử ra đúng 27).
24. **Nhân viên TOP 5 / Cần hỗ trợ: trang nhân viên, "Xem đơn chốt (N)" và "Số được chia"** [sai nhiều] ở Home.swift:803; StaffDetail.swift:19, 359, 369; Shared.swift:94-96
   - Lệch khi: Đơn tạo hôm qua, hôm nay mới chia: danh sách hôm nay có, số hôm nay không có.
   - Sửa: closedOrders dùng basis=created (Shared.swift:95 và StaffDetail.swift:19, sửa một lần cho mọi bảng xếp hạng).
### Vận đơn (32 chỗ; mới soi một lượt, đọc lại mã trước khi sửa)
2. **2. Bảng Theo dự án: mọi ô của từng dự án (tên, Sale, CSKH, Khác, Tổng đơn, DS)** [sai nhiều] ở VanDonTabView.swift:565, 607-648; Pos.swift:17-20; DashboardView.swift:96-98
   - Lệch khi: Khi số lấy từ /api/app/van-don-s3 và đang chọn Mọi dự án: 6/7 dự án mở ra đơn của cả 7 POS dưới tiêu đề một dự án. Đường dự phòng tự đặt tên nên khớp, trừ ho-hap-combo-2.
   - Sửa: Thêm posId vào ShipPosRow và dùng nó; không có posId thì không cho bấm (không rơi về mọi POS). Trước mắt bổ sung tên mới và ho-hap-combo-2 vào bảng tên ở DashboardView.swift:96-98.
3. **3. Cột Khác của bảng Theo dự án** [sai nhiều] ở VanDonTabView.swift:632
   - Lệch khi: Lần nào bấm cũng lệch: dự án có 10 đơn Sale, 2 đơn Khác thì bấm số 2 ra 12 đơn.
   - Sửa: Gửi vdDept=khac khi máy chủ có; chưa có thì ô Khác không bấm được.
5. **5. Ô Hoàn / Huỷ (tháng)** [sai nhiều] ở VanDonTabView.swift:514-516
   - Lệch khi: Ô ghi 'hoàn / huỷ' nhưng bấm chỉ ra đơn hoàn; số Huỷ không có đường nào mở danh sách.
   - Sửa: Tách hai chỗ bấm: returned và cancelled, đều basis:'sent'.
6. **6. Đơn đang chờ xác nhận (cuối tab Vận đơn) và link app://unconfirmed** [sai nhiều] ở VanDonTabView.swift:1082; ZbsNotificationCard.swift:401-408
   - Lệch khi: Mọi đơn đang Chờ xác nhận đều không hiện; thay vào đó là đơn đã đi tiếp mà thiếu mốc xác nhận. Thử ảo: 2 đơn status 17 không hiện, hiện 1 đơn khác.
   - Sửa: OrderQuery thêm trường trạng thái và gửi loc=[{"f":"status","m":"in","v":["17"]}], bỏ group unconfirmed. Đã thử: ra đúng 2 đơn.
7. **7. Người gọi xác nhận & Lý do chưa xác nhận được (tab Vận đơn mở trang Vận đơn của Phòng ban)** [sai nhiều] ở VanDonTabView.swift:1072; Departments.swift:839, 948; Tabs.swift:30-32; Shared.swift:472
   - Lệch khi: Tab đang Tháng này, bấm vào thì trang ra số Hôm nay; đổi tab sang Hôm qua cũng không theo.
   - Sửa: Route.dept(.vandon, period: period, pos: pos) và cho DeptDestination / VanDonView ưu tiên kỳ được truyền vào hơn nav.period.
8. **8. Nhãn 'N đơn' của dòng Tra cứu Danh sách Vận đơn & Giờ xác nhận** [sai nhiều] ở Departments.swift:977-981, 1232-1238
   - Lệch khi: Đơn vào chờ mà chưa xác nhận, đơn hủy: có trong số, không có trong danh sách. Đơn vào chờ hôm trước, xác nhận hôm nay: ngược lại. Thử ảo: số 19, danh sách 14.
   - Sửa: Đổi sang basis:'closed' với nhóm mới của máy chủ và gửi hrTeam khi đang chọn team.
9. **9. Thẻ báo cáo Marketing: Từng marketer, Cần kèm, Top 5 marketer** [sai nhiều] ở Chat/BaoCaoCard.swift:484-487 (StaffDetailView, không có phần marketer)
   - Lệch khi: Marketer không bán hàng: thẻ có doanh thu và số new, trang mở ra toàn 0.
   - Sửa: host nhan-vien mà dept=mkt thì mở MarketingView đặt sẵn marketerId = id (thêm tham số vào init, MarketingView.swift:113, 128).
10. **10. Thẻ Marketing: theo team, theo sản phẩm, cảnh báo team chi mà chưa ra DT New** [sai nhiều] ở Chat/BaoCaoCard.swift:480-481; MarketingView.swift:113-131
   - Lệch khi: Bấm dòng Team A ra số cả bộ phận.
   - Sửa: Đọc q['team'], q['marketer'], q['sp'] và đặt sẵn teamId / marketerId / product của MarketingView.
11. **11. CSKH theo team và mọi ô của thẻ team CSKH (Doanh số, Đơn chốt, Người có đơn, TB đơn, KPI tháng, 7 ngày)** [sai nhiều] ở Chat/BaoCaoCard.swift:458-463 (by: 'care' khi dept=cskh); StaffTable.swift:449; StaffAPI.swift:270-271
   - Lệch khi: Đơn Sale bán giao CSKH chăm có trong bảng mở ra, không có trong số; đơn CSKH bán do người ngoài team chăm thì ngược lại. Thử ảo: by=seller 1 đơn / 200, by=care 2 đơn / 300.
   - Sửa: BaoCaoCard.swift:461 truyền by:'seller' cho cả hai bộ phận; câu mô tả ở Terms.swift:139 đổi theo khi mở từ thẻ.
12. **12. Trang Sale, CSKH, Vận đơn mở từ thẻ báo cáo trong tab Tin nhắn** [sai nhiều] ở Chat/BaoCaoCard.swift:440-441; Departments.swift:841, 943; CskhViews.swift:1173, 1182; CskhOverview.swift:12
   - Lệch khi: App đang chọn nhóm Gentadox hoặc một team Sale rồi bấm thẻ: trang chỉ ra phần đó. Không ảnh hưởng tong-quan, mkt, nhan-vien, sale-team, don, hang.
   - Sửa: Trong BaoCaoDestination đặt local.product = 'all', local.hrUnit = nil, bỏ hai dòng 440-441.
13. **13. app://sale và app://sale-team không mã team, mở qua ZbsActionRouter** [sai nhiều] ở ZbsNotificationCard.swift:369-374, 379-383; Tabs.swift:896, 908-910; Chat/ChatRoom.swift:1080, 1500, 1533; Departments.swift:839-841
   - Lệch khi: Tổng quan đang Tháng này, bấm 'Xem bộ phận Sale' của thẻ hôm nay ở trang Thông báo: ra số tháng. Cũng xảy ra với thẻ thường trong phòng chat và thẻ báo cáo mở ngoài tab Tin nhắn.
   - Sửa: Hai nhánh này đẩy .baoCao(den: trimmed, title:) như tong-quan, nhan-vien; hoặc DeptDestination ưu tiên period/pos truyền vào.
14. **14. Link thẻ không ghi pos (nghĩa là mọi POS) đi qua ZbsActionRouter: van-don, cskh, mkt, sale, unconfirmed** [sai nhiều] ở ZbsNotificationCard.swift:305, 334-337, 372, 381, 405
   - Lệch khi: App đang chọn Thủy sản, bấm thẻ Vận đơn cả công ty: tab chỉ ra Thủy sản. Mở trong tab Tin nhắn thì đúng (BaoCaoCard.swift:380-383, 429).
   - Sửa: Link có ngay mà không có pos thì requestedPos = '' (mọi POS).
15. **15. Dòng 'Ngoài team' (và team chưa có mã) trong bảng theo team** [sai nhiều] ở Chat/BaoCaoCard.swift:454-455, 478-479
   - Lệch khi: Bấm 'Ngoài team' ra toàn bộ Sale hoặc CSKH.
   - Sửa: không
16. **16. Chốt đơn cũ (thẻ CSKH và thẻ team CSKH)** [sai nhiều] ở Chat/BaoCaoCard.swift:456-467, 478-479
   - Lệch khi: Luôn lệch: đơn cũ không bao giờ nằm trong trang mở ra (thử ảo: 0 đơn).
   - Sửa: OrderQuery thêm basis 'closed' và mốc 'tạo trước ngày'; host don đọc hai tham số này.
19. **19. Hàng Tổng của bảng Theo ngày (đường dự phòng)** [sai nhiều] ở VanDonTabView.swift:252, 284-294, 889-917; bảng ngày của trang hãng 348-372
   - Lệch khi: Từ ngày 15 của tháng trở đi, hàng Tổng thiếu các ngày đầu tháng còn danh sách đủ cả tháng. /api/app/van-don-s3 không bị.
   - Sửa: Hàng Tổng lấy từ mCarriers / pCarriers (đã tải sẵn), không cộng từ các dòng ngày.
29. **29. Khách quá 20 ngày chưa ghi chú (trang Thông báo và mục Cần xử lý)** [sai nhiều] ở Tabs.swift:669, 699 mở .page('care'), vào Tabs.swift:1101 CareView() không lọc; ô trên trang ở CskhViews.swift:553-557
   - Lệch khi: Thử ảo: số 3; trang ra 5 khách, ô Cần chăm sóc 1, ô Chưa ghi chú 2. Gọi minDays=20 thì ra đúng 3.
   - Sửa: Route mang minDays=20 và CareView mở sẵn bộ lọc 'Cần chăm sóc'; ô đó hiện over20 + neverNoted cho khớp danh sách của nó.
30. **30. Thẻ 'Báo cáo điều hành trong ca' / 'Tỉ lệ chốt Sale dưới 40%' ở trang Thông báo (Tỉ lệ chốt, Số đã nhận, Đơn chốt), nút Xem bộ phận Sale và Xem chi tiết** [sai nhiều] ở Tabs.swift:635, 884-899, 908-910
   - Lệch khi: 15h bấm thẻ của ca chiều ra số từ 0h. Tên ghi 'Sale' nhưng số có cả CSKH.
   - Sửa: Nút mở Route.page('shift') (cùng API.shift, hôm nay, ca hiện tại). Muốn giữ chữ Sale thì gọi API.shift với team:'sale'.
### Sale, Vận hành đơn, Trong ca (26 chỗ)
1. **Vận hành đơn: hàng "Đơn mới chờ xác nhận ngay" và cột "Chờ XN"** [sai nhiều] ở PipelineView.swift:280 (hàng); :52 và :198 (cột, chỉ hiện khi Theo ngày tạo)
   - Lệch khi: Không bao giờ trùng một đơn nào. Thử dữ liệu ảo có 4 đơn Mới và 3 đơn Chờ XN: Theo ngày tạo số 4, danh sách 0; Theo giờ chốt số 0 dù còn 7 đơn chờ.
   - Sửa: Chỉ sửa app, KHÔNG đổi web:lib/pancake/raw-orders.ts:45 vì web đang dùng. (1) Shared.swift:31-47: OrderQuery thêm trường mã trạng thái gồm / loại, để optional vì OrderQuery được lưu lại (NavMemory.swift:224-227), gộp với hãng vận chuyển thành MỘT tham số loc=[{"f":"status","m":"in","v":["17"]}]. (2) Hàng ở PipelineView.swift:280-286 nói về đơn chờ gọi xác nhận: số = total["pending"], danh sách basis=created, loc status in ["17"] (thử 3 = 3). (3) Cột ở PipelineView.swift:52: đổi nhãn thành "Mới", group=new, basis=created (thử 5 = 5), để không đếm trùng với cột đã có mã 17. Các chỗ khác ghi "Chờ xác nhận" cũng dùng loc status in ["17"]: VanDonTabView.swift:1082, ZbsNotificationCard.swift:408, bộ lọc Shared.swift:1608 và MoreViews.swift:20. Tabs.swift:2007 chỉ là đường chụp màn hình thử trong #if DEBUG.
2. **Vận hành đơn: "Đơn đã chốt & Người xác nhận"** [sai nhiều] ở PipelineView.swift:291
   - Lệch khi: Đơn Chờ XN và đơn đã hủy có trong số, không có trong danh sách. Đơn tạo và chốt tối qua, kho xác nhận sáng nay thì ngược lại. Thử: 12 so với 9 (giờ chốt), 13 so với 9 (ngày tạo).
   - Sửa: PipelineView.swift:25 mặc định basis="created"; :291 group=closed, basis=created; :266 và :296 số = closed − cancelled (thử 21 − 2 = 19, danh sách 19). Muốn giữ mốc Theo giờ chốt thì máy chủ phải thêm basis=closed → first_closed_at ở web:lib/pancake/raw-orders.ts:34.
3. **Vận hành đơn: cột "Đã XN"** [sai nhiều] ở PipelineView.swift:55 (bấm ở :198)
   - Lệch khi: Mọi đơn Chờ xác nhận có trong số nhưng không có trong danh sách. Thử: 8 so với 5 (ngày tạo), 8 so với 6 (giờ chốt). Tên cột cũng sai phạm vi: gồm cả đơn CHƯA xác nhận; web gọi cột này là "Chưa xuất kho" (web:app/pipeline-view.tsx:35).
   - Sửa: PipelineView.swift:55 và :198: basis=created, group rỗng, loc status in ["17","1","11","20","12","13","8","9"] (thử 15 = 15); đổi nhãn thành "Chưa xuất kho". Chỉ thêm 17 vào EXTRA.processing là chưa đủ: ở mốc giờ chốt vẫn 16 và 14 vì khác cột ngày.
4. **Vận hành đơn: cột "Giao vận" và hàng "Đơn đang giao vận & Đã giao"** [sai nhiều] ở PipelineView.swift:56 (bấm ở :198), :302
   - Lệch khi: Đơn đang đóng hàng và chờ chuyển thừa trong danh sách, dù đã được đếm ở cột bên cạnh. Thử: 1 so với 3. Tiêu đề hàng ghi "& Đã giao" nhưng cả số lẫn danh sách đều không có đơn đã giao (3, 16).
   - Sửa: PipelineView.swift:56 (bấm ở :198) và :302: basis=created, group rỗng, loc status in ["2"] (thử 1 = 1), bỏ chữ "& Đã giao". Nếu giữ chữ đó thì số = shipping + delivered, loc status in ["2","3","16"] (thử 2 = 2). Nếu thêm nhóm ở máy chủ thì đặt khoá MỚI trong EXTRA (web:lib/pancake/raw-orders.ts:39), không đặt tên shipping vì EXTRA được xét trước STATUS_GROUPS (:44, :47) và sẽ đổi danh sách trên web. Home.swift:708 cùng lỗi.
6. **Trong ca: "Số đã nhận" và cảnh báo "Tỷ lệ chốt thấp"** [sai nhiều] ở ShiftView.swift:83; :122 → :196
   - Lệch khi: Đơn cũ hôm nay mới chia lại, đơn đã xoá, đơn của ca khác đều thừa trong danh sách. Thử: ca sáng 8 số, danh sách 17 đơn; cả ngày 14 số, 17 đơn.
   - Sửa: ShiftView.swift:83 và :196: basis=created, loc status out ["7"], gửi khung giờ d.hours.start và d.hours.end. Máy chủ: cạnh web:lib/pancake/raw-orders.ts:50-51 thêm hourFrom, hourTo và hasSeller=1 (seller_id IS NOT NULL; thiếu điều kiện này thì cả ngày ra 26 đơn thay vì 23). Tiêu đề ghi tên ca và "đếm theo đơn", vì số trên thẻ đếm SĐT. Ca cá nhân: d.hours là 0-24 nên khung giờ này không đúng ca từng người, phải mở từ orderStates.orders và máy chủ trả thêm đơn hủy (web:lib/reports/shift-report.ts:74 đang bỏ mã 6).
7. **Trong ca: "Số đã chốt", "Giá trị đơn chốt", dòng từng nhân viên** [sai nhiều] ở ShiftView.swift:84, :90, :99 (bộ lọc dòng nhân viên ở :18-19)
   - Lệch khi: Đơn Chờ XN thiếu, đơn tạo hôm qua xác nhận hôm nay thừa, đơn ca chiều lẫn vào ca sáng. Thử ca sáng: 4 số (5 đơn) so với 9 đơn; dòng một nhân viên 4 so với 8. Dòng nhân viên ghi "đơn" (ShiftView.swift:106) nhưng thật ra là số SĐT.
   - Sửa: ShiftView.swift:18-19, :84, :90, :99 mở từ orderStates.orders (web:lib/reports/shift-report.ts:124-129; app thêm trường ở API.swift:1496), lọc state=closed. Máy chủ thêm vào mỗi đơn creditId (người được tính, web:lib/kpi/hot-close.ts:52) và cờ có SĐT; dòng nhân viên lọc theo creditId. ShiftView.swift:106 đổi chữ "đơn" thành "số". Cách nhẹ hơn: raw/orders group=closed, basis=created, hourFrom, hourTo, hasSeller=1, và ghi rõ đếm theo đơn.
8. **Trong ca: từng cột "Diễn biến trong ca (theo giờ)"** [sai nhiều] ở ShiftView.swift:136
   - Lệch khi: Đơn tạo 8h50, chia 9h05: số ở cột 8h, danh sách nằm ở cột 9h. Đơn cũ chia lại lúc 9h cũng thừa. Thử cột 9h: 3 so với 6.
   - Sửa: ShiftView.swift:136: basis=created, giữ hour, loc status out ["7"], thêm hasSeller=1 khi máy chủ có. Thử ra 7 đơn, gồm đơn của đúng 4 SĐT đó và 1 đơn thiếu SĐT. Tiêu đề "Đơn tạo lúc 9h".
9. **Trong ca: cảnh báo "Nhân viên quá tải" (N đơn mới chưa chốt)** [sai nhiều] ở ShiftView.swift:196 (từ :122)
   - Lệch khi: Không bao giờ trùng: cảnh báo 20 đơn mới, bấm vào trống hoặc ra đơn khác. Thử: 2 so với 0. App dò người bằng tên đứng đầu câu (hasPrefix) nên tên này là phần đầu của tên khác thì mở nhầm người.
   - Sửa: ShiftView.swift:196: group=new, basis=created, giữ sellerId và ngày (thử 2 = 2). Máy chủ trả thêm employeeId trong alerts (web:lib/reports/shift-report.ts:106-107) để app bỏ cách dò tên bằng hasPrefix.
11. **Đơn chốt: "Đơn chốt & Lịch sử người xác nhận" (tab Sale), dòng KPI theo người, "Xem đơn chốt (N)" ở Chi tiết nhân viên; cùng lỗi ở trang KPI Sale và thẻ, dòng Đơn chốt trang Cuộc gọi** [sai nhiều] ở CskhViews.swift:1514; Shared.swift:94-95 (dùng ở CskhViews.swift:1339); StaffDetail.swift:19 (bấm ở :109, :359); MoreViews.swift:899, :910, :984-986; CskhViews.swift:279, :317
   - Lệch khi: Đơn tạo hôm nay còn Chờ XN có trong số mà không có trong danh sách; đơn tạo hôm qua, xác nhận hôm nay thì ngược lại. Thử: Sale 9 so với 8 (khác cả đơn), CSKH 1 so với 0. Đổi sang ngày tạo thì đúng từng đơn: 9 và 9, 1 và 1. Kỳ càng ngắn lệch càng nhiều.
   - Sửa: basis=created ở CskhViews.swift:1514, :279, :323; Shared.swift:95; StaffDetail.swift:19; MoreViews.swift:915, :986. Gỡ listsFewerThanClosedCount và câu nhắc ở Shared.swift:99, :145-146. Máy chủ không phải đổi.
12. **"KPI doanh số theo người": số đạt và % KPI tháng** [sai nhiều] ở CskhViews.swift:1331-1346; PersonKpiCard.swift:126, :188-190, :247
   - Lệch khi: Đang xem Hôm nay: thẻ ghi "Tháng 12/2026 · x% KPI tháng" và báo chậm hơn tiến độ, nhưng số đạt chỉ là một ngày, bấm vào ra đơn một ngày. Thanh KPI phòng ngay phía trên (MTSignal.swift:510) lại tính cả tháng nên hai thẻ trái nhau.
   - Sửa: CskhViews.swift:1331-1346 và :1927-1942: riêng thẻ này gọi API.overview từ ngày 1 tới hôm nay (tháng cũ thì tới cuối tháng), posIds rỗng, product "all", cùng team và hrTeam; orderQuery dùng đúng khoảng ngày đó, basis=created. Cách nhẹ hơn: khi kỳ khác Tháng này hoặc đang chọn POS, nhóm đơn thì goal = nil và bỏ chữ Tháng (PersonKpiCard.swift:126, :188-190, :247).
13. **"Đơn chốt & Lịch sử người xác nhận" khi đang chọn một team** [sai nhiều] ở CskhViews.swift:1514 (bộ lọc :1217; OrderFilters ở Shared.swift:68 và queryString :31-47 không có hrTeam)
   - Lệch khi: Chọn team A: số là đơn của team A, danh sách có cả đơn team B, C.
   - Sửa: App: OrderFilters và OrderQuery (Shared.swift:68-84, :31-47) thêm hrTeam optional, gửi &hrTeam= bằng HrUnit.suffix; CskhViews.swift:1217 truyền applied?.id; bỏ câu nhắc Shared.swift:137-138 ở danh sách đã lọc team. Máy chủ: route.ts gọi resolveBranchUnit (web:lib/shared/scope-filter.ts:65), truyền unit vào rawOrdersPage rồi teamFilter('seller_id', team, true, unit) ở web:lib/pancake/raw-orders.ts:52.
18. **Data được cấp: thẻ từng tháng (điện thoại, mua x%, tiền)** [sai nhiều] ở CskhViews.swift:2079-2082
   - Lệch khi: Kỳ 90 ngày bắt đầu giữa tháng: số chỉ đếm từ giữa tháng, danh sách lấy từ ngày 1. Khách giao lần đầu tháng 11, mua lại tháng 12: có trong danh sách tháng 12, không có trong số. Thử: Sale 12 số so với 16 đơn; mọi team 16 so với 18.
   - Sửa: CskhViews.swift:2079-2080: start = ngày lớn hơn giữa ngày 1 và đầu kỳ, end = ngày nhỏ hơn giữa cuối tháng và cuối kỳ, loc status out ["7"]. Vẫn còn 24 đơn cho 19 số vì một bên đếm đơn, một bên đếm SĐT, nên tiêu đề ghi "Đơn được chia trong tháng". Muốn khớp hẳn thì máy chủ thêm danh sách đọc customer_stats.first_assigned_at, cùng điều kiện batches-report.ts:20-23.
19. **Data được cấp: dòng từng nhân viên trong tháng** [sai nhiều] ở CskhViews.swift:2105-2107; dò cửa hàng ở Pos.swift:17-20 và DashboardView.swift:96, :98
   - Lệch khi: Người bán ở hai cửa hàng: bấm dòng GENTADOX ra đơn cả hai cửa hàng (thử 11 so với 16). Bấm "Chưa gán" 2 số ra 18 đơn của mọi người.
   - Sửa: CskhViews.swift:2105 dùng posIds=[row.posId] (API.swift:1695 đã có trường này); khoảng ngày và loc như thẻ tháng (thử hết đơn của POS khác). Dòng sellerId rỗng: bỏ lối bấm, hoặc máy chủ nhận sellerId=__none → seller_id IS NULL ở web:lib/pancake/raw-orders.ts:48.
### CSKH (38 chỗ)
1. **Đơn chốt từng người ở bảng 'Cuộc gọi · kỳ' (tab CSKH)** [sai nhiều] ở CskhHubView.swift:794-803 (basis ở 800), bấm ở 829-832
   - Lệch khi: Đơn tạo hôm nay đang Chờ xác nhận (hoặc hôm sau mới xác nhận) có trong số, không có trong danh sách. Đơn tạo hôm trước, xác nhận hôm nay thì ngược lại. Chạy thử số ảo: số là 3 đơn (1, 2, 4), danh sách ra 2 đơn (3, 4); đổi sang basis=created thì ra đúng 1, 2, 4
   - Sửa: CskhHubView.swift:800: basis "confirmed" đổi thành "created". Máy chủ không phải sửa.
2. **KPI doanh số CSKH theo người (tab CSKH)** [sai nhiều] ở CskhHubView.swift:1165-1176 (basis ở 1173)
   - Lệch khi: Đơn tạo trong tháng còn Chờ xác nhận thiếu trong danh sách; đơn tạo cuối tháng trước, xác nhận đầu tháng này lại có
   - Sửa: CskhHubView.swift:1173: basis "created".
3. **Xếp hạng CSKH: đơn chốt, doanh thu từng người (tab CSKH)** [sai nhiều] ở CskhHubView.swift:1231, số ở 1239 và 1241
   - Lệch khi: Như mục đầu: đơn Chờ xác nhận của kỳ bị thiếu, đơn kỳ trước xác nhận trong kỳ thì thừa
   - Sửa: CskhHubView.swift:1231: basis "created".
4. **'Đơn chốt CSKH & Người xác nhận · N đơn' (trang CSKH)** [sai nhiều] ở CskhOverview.swift:108-117 (basis ở 113), bấm ở 321, số ở 327
   - Lệch khi: Chạy thử: số 4 đơn, danh sách ra 3 đơn (3, 4, 7) trong đó đơn 3 không thuộc số; basis=created ra đúng 1, 2, 4, 7
   - Sửa: CskhOverview.swift:113: basis "created".
5. **Top 3 nhân sự CSKH: đơn, doanh thu (trang CSKH)** [sai nhiều] ở CskhOverview.swift:197-209 (basis ở 203), số ở 214 và 218
   - Lệch khi: Như mục trên, theo từng người
   - Sửa: CskhOverview.swift:203: basis "created".
6. **Thẻ 'Đơn chốt (theo người bán)' ở trang Cuộc gọi** [sai nhiều] ở CskhViews.swift:279-281; số tính ở 227-229 và 241
   - Lệch khi: Chọn 1 nhân viên: số là của 1 người, danh sách mở ra cả đội. Cộng thêm lệch ngày như mục đầu
   - Sửa: CskhViews.swift:279: basis "created" và thêm sellerId: staffPick. Khi dept khác rỗng thì hiện thẻ không bấm được.
7. **Đơn, doanh thu từng nhân viên ở trang Cuộc gọi** [sai nhiều] ở CskhViews.swift:317-326 (basis ở 323), số ở 371
   - Lệch khi: Như mục đầu. Câu chú thích ở dòng 407 còn ghi 'ngày xác nhận lần đầu', không đúng với số
   - Sửa: CskhViews.swift:323: basis "created"; dòng 407 đổi 'ngày xác nhận lần đầu' thành 'ngày tạo đơn'.
8. **KPI doanh số theo người ở trang KPI CSKH (Đội nhóm)** [sai nhiều] ở CskhViews.swift:1050-1061 (basis ở 1058)
   - Lệch khi: Đơn tạo cuối tháng, xác nhận đầu tháng sau: tính vào tháng tạo nhưng danh sách tháng đó không có
   - Sửa: CskhViews.swift:1058: basis "created".
9. **So sánh nhân viên CSKH: 'Đơn chốt & Lịch sử người xác nhận · N đơn', dòng KPI theo người; Chi tiết nhân viên: 'Xem đơn chốt (N)'** [sai nhiều] ở CskhViews.swift:1514 và 1339; Shared.swift:94-96; StaffDetail.swift:19, 359-360
   - Lệch khi: Chạy thử Chi tiết nhân viên: số 2 đơn (1, 14), danh sách ra 3, 14. Dòng cảnh báo trên danh sách (Shared.swift:145-149) nói số đếm theo ngày vào Chờ xác nhận, cũng không còn đúng
   - Sửa: Đổi "confirmed" thành "created" ở Shared.swift:95, StaffDetail.swift:19 và CskhViews.swift:1514. Xoá Shared.swift:97-99, 122-123, 145-149 và tham số note ở dòng 240 (chỉ bản DEBUG). Sửa câu CskhViews.swift:1545 thành 'đơn chốt theo ngày tạo đơn'.
10. **Cột 'Khách' của từng nhân viên (tab CSKH và trang Cuộc gọi)** [sai nhiều] ở CskhHubView.swift:811 (bấm ở 807); CskhViews.swift:345 (bấm ở 340); màn mở ra: StaffCallHistoryView.swift:585, 622
   - Lệch khi: Khách được gọi 2 ngày: cột ghi 2, màn mở ra ghi 1 (đã chạy thử). Kỳ Hôm nay thì khớp; 7 ngày, tháng thì lệch. Thẻ 'Số khách đã gọi' (CskhViews.swift:277) cũng dùng số này
   - Sửa: Sửa ngay ở app: kỳ dài hơn 1 ngày thì ghi 'lượt khách' ở CskhHubView.swift:772 và CskhViews.swift:277, 345; không truyền expectedCustomers (CskhHubView.swift:792, CskhViews.swift:315) để số không nhảy. Muốn đúng 'khách khác nhau' thì máy chủ thêm staff[].uniqueCustomers ở calls-report.ts:111; việc này thêm một lượt đọc ghi chú nên phải ước chi phí D1 trước.
13. **'N khách quá 20 ngày' ở khối Khách đang cầm (tab CSKH)** [sai nhiều] ở CskhHubView.swift:928-938, bấm 'Tất cả ›' ở 943
   - Lệch khi: Có từ 50 khách chưa ghi chú trở lên thì app ra 0. Chạy thử: app 0, thật là 5 khách đã ghi chú quá 20 ngày, 65 nếu tính cả chưa ghi chú
   - Sửa: CskhHubView.swift:928-930: dùng careData.summary.over20 + careData.summary.neverNoted; câu 938 ghi 'N khách chưa ghi chú hoặc quá 20 ngày' (web cũng cộng hai số này ở ô 'Cần note', web:app/care-view.tsx:200-202). Bấm câu này mở CareView với prio "20", minDays 20: thêm Route.care(prio:) ở Shared.swift:409-472, CareView nhận giá trị mở đầu cho CskhViews.swift:495-497. Nút 'Tất cả ›' (943) giữ minDays 0.
14. **Huy hiệu 'N quá hạn' và 'N khách quá 20 ngày' (trang CSKH)** [sai nhiều] ở CskhOverview.swift:283-290
   - Lệch khi: Chạy thử: huy hiệu 65, trang mở ra ghi 72 khách, ô 'Cần chăm sóc' ghi 5; không chỗ nào ra 65
   - Sửa: CskhOverview.swift:283: mở bằng cùng Route.care(prio: "20") (minDays 20) thay cho Route.page("care"). Câu 288 ghi 'khách chưa ghi chú hoặc quá 20 ngày'.
15. **Ô 'Cần chăm sóc' (Khách theo nhân viên)** [sai nhiều] ở CskhViews.swift:553, 555; tiêu đề ở 578-580
   - Lệch khi: Chạy thử: ô ghi 5, bấm vào 'Danh sách khách hàng (65)'
   - Sửa: CskhViews.swift:553, 555: n = over20 + never, cả hai lấy từ staff[] (cur, hoặc tổng cleanStaff), không lấy d.summary. Dòng 660-661 và 621: đổi d > 20 thành d >= 20, d > 7 thành d >= 7.
16. **Ô 'Có nguy cơ rời' (Khách theo nhân viên)** [sai nhiều] ở CskhViews.swift:553, 556; nhãn dòng ở 660
   - Lệch khi: Chạy thử: ô ghi 9, danh sách 69 khách, phần lớn mang nhãn 'Cần chăm sóc'
   - Sửa: Chỉ sửa app: CskhViews.swift:553, 556: n = over7 + never và đổi tên ô thành 'Chưa ghi chú hoặc quá 7 ngày'. Muốn giữ nghĩa 7–20 ngày: n = over7 - over20, và máy chủ thêm tham số maxDays ở care-report.ts:71 (hiện chưa có) để bỏ khách chưa ghi chú và khách quá 20 ngày.
20. **Chip 'Chưa liên hệ N', 'Đã liên hệ' và '· N khách' ở trang Cuộc gọi** [sai nhiều] ở CskhViews.swift:289-290, 402-403, 416-421, 450
   - Lệch khi: Chạy thử: chip 60, tiêu đề ghi 72 khách, danh sách có lẫn khách đã liên hệ; 'Đã liên hệ' cũng ghi 72 thay vì 12
   - Sửa: CskhViews.swift:421: minDays = -1 khi filter == "todo", còn lại 0. Dòng 402: 'todo' ghi c.total, 'done' ghi summary.total - summary.neverNoted. Dòng 403, 450: 'done' bỏ khách có lastNoteAt == nil, thêm nút tải thêm. Tải care một lần lúc mở trang để chip có số (với minDays=-1 máy chủ vẫn trả neverNoted = 60).
21. **Huy hiệu 'N cuộc' ở 'Nhật ký & Hiệu suất Cuộc gọi' (trang CSKH)** [sai nhiều] ở CskhOverview.swift:269-275
   - Lệch khi: Đang xem Tháng này: huy hiệu là số hôm nay, bấm vào ra số cả tháng; huy hiệu không ghi 'hôm nay'
   - Sửa: CskhOverview.swift:275: ghi 'N cuộc hôm nay'. Dòng 269: mở trang Cuộc gọi với kỳ Hôm nay (thêm kỳ mở đầu cho Route.calls ở Shared.swift:468). Cách khác: lấy số theo kỳ từ /api/reports/calls.
23. **'N đơn' chốt khi đang chọn team con** [sai nhiều] ở CskhOverview.swift:321-327 (số tải ở 406 có hrTeam); CskhViews.swift:1514; Shared.swift:31-47, 137-141
   - Lệch khi: Chọn một team con thì số là của team đó, danh sách ra đơn cả CSKH (chạy thử: có hrTeam hay không, danh sách như nhau)
   - Sửa: Máy chủ trước: web:lib/pancake/raw-orders.ts:52 lấy unit bằng resolveBranchUnit như web:app/api/reports/overview/route.ts:59, rồi teamFilter('seller_id', team, true, unit). App sau: OrderQuery thêm hrTeam và gửi &hrTeam= (Shared.swift:8-47, 89-92), điền ở CskhOverview.swift:108, 197, CskhViews.swift:1514 và StaffDetail.swift:16-19; bỏ câu Shared.swift:137-141.
24. **Bảng cả đội: 'Xem cả đội (N)', 'N nhân sự' và các số trong bảng** [sai nhiều] ở CskhOverview.swift:186, 316, 367; CskhViews.swift:1595; Terms.swift:139
   - Lệch khi: Đơn B lên, A chăm: bảng tính cho A, Top 3 tính cho B. Đơn Sale lên, CSKH chăm: có trong bảng, không có trong tổng. Chạy thử: bảng 5 đơn, tổng 4; bảng 1 người, huy hiệu 2 người. Web đã đổi sang by=seller từ 27/11/2026, app chưa
   - Sửa: Đổi by "care" thành "seller" ở CskhOverview.swift:367 (và 133, chỉ bản DEBUG) và CskhViews.swift:1595. Terms.swift:139 sửa '(NV chăm sóc trên đơn, trống thì người bán)' thành '(người bán trên đơn)'. Số N còn lệch, xem mục mới 'Xem cả đội (N)'.
27. **Banner KPI tháng của đội CSKH (trang CSKH)** [sai nhiều] ở CskhOverview.swift:150-160 → CskhViews.swift:964, 1002-1006, 1087; MTSignal.swift:534-542, 653-654; OverviewParts.swift:43-48
   - Lệch khi: Luôn lệch khi mở: banner là cả đội, trang là 1 người. Chuyển sang 'Đội nhóm' vẫn lệch khi KPI team khác tổng KPI người, hoặc có người đã nghỉ còn doanh thu trong tháng
   - Sửa: CskhOverview.swift:158: mở KpiView ở mode "team" (cho KpiView nhận mode mở đầu, CskhViews.swift:964, Tabs.swift:1110). Ở mode này: mục tiêu dùng DeptKpi.build / DeptKpi.people như banner, đạt được dùng actual.current.total.closedNet (CskhViews.swift:1002-1006).
31. **Các ô nhóm khách ở Tổng quan mở trang Khách lâu chưa mua, Hồ sơ khách** [sai nhiều] ở Home.swift:579-584, 594-602 → CskhViews.swift:834, 842; Shared.swift:1425-1480
   - Lệch khi: Bấm 'Trên 90 ngày' ra khách 31–90 ngày: không khách nào thuộc số vừa bấm. (Ô nằm ở Tổng quan, ghi vì trang mở ra thuộc nhóm này)
   - Sửa: Home.swift:582 mở DormantView với days = 60; 583 và dòng '90+' với days = 90 (chỉ cần DormantView nhận days mở đầu, CskhViews.swift:834). Ba dòng 30-45, 46-60, 61-90 (596): API.customers (API.swift:1685) gửi thêm group, luôn qua encodeParam ('90+' không mã hoá thì máy chủ bỏ bộ lọc, trả cả 11 khách). Home.swift:579-581, 584: trang khách cần chế độ danh sách; 'Hoạt động 30 ngày' dùng group=active, không dùng segment=active; 'Thân thiết' dùng segment=loyal.
32. **'Hẹn gọi lại hôm nay · N khách' (tab CSKH)** [sai nhiều] ở CskhHubView.swift:337-359, 520-526
   - Lệch khi: Ghi chú từ tháng trước có chữ 'gọi lại' vẫn lên 'hẹn hôm nay'; khách hẹn thật hôm nay mà không nằm trong 50 dòng đầu thì không lên
   - Sửa: CskhHubView.swift:337-356 và 359: bỏ noteCallbacks, chỉ giữ localCallbacks + serverCallbacks. Muốn giữ thì tách mục riêng 'Ghi chú có nhắc gọi lại' và hiện ngày của ghi chú thay cho giờ (353).
33. **Mọi số đơn CSKH với tài khoản Leader, Mentor CSKH** [sai nhiều] ở CskhHubView.swift:829, 1167, 1231; CskhOverview.swift:209, 321; CskhViews.swift:279, 317, 1052, 1514; StaffDetail.swift:359-373
   - Lệch khi: Leader hoặc Mentor CSKH thấy số, bấm vào thì bị báo không có quyền (đã chạy thử). Home.swift:253, HomeFeed.swift:634, Tabs.swift:664 có kiểm quyền, các chỗ này thì không
   - Sửa: App: khi auth.me?.canView("raw-orders") khác true thì bỏ mũi tên và không cho bấm, như Home.swift:253, tại CskhHubView.swift:829, 1167, 1231; CskhOverview.swift:209, 321; CskhViews.swift:279, 365, 1052, 1339, 1514; StaffDetail.swift:359, 369, 373. Có cho họ đọc danh sách đơn trong phạm vi team hay không là việc của chủ dự án; không tự đổi quyền.
37. **Data được cấp theo tháng, theo người (màn thuộc nhóm Sale, ghi thêm)** [sai nhiều] ở CskhViews.swift:2078-2082, 2106-2107
   - Lệch khi: Khách cũ mua lại trong tháng: có trong danh sách, không có trong số. Tháng đầu của kỳ 90 ngày chỉ tính từ giữa tháng nhưng danh sách mở cả tháng
   - Sửa: CskhViews.swift:2079: monthStart = ngày muộn hơn giữa đầu tháng và period.range.0, monthEnd = ngày sớm hơn giữa cuối tháng và period.range.1. Tiêu đề 2080 ghi 'Đơn chia trong tháng' vì là đơn, không phải số điện thoại. Muốn đúng hẳn: web:lib/pancake/raw-orders.ts thêm lọc theo customer_stats.first_assigned_at của SĐT.
### Marketing (15 chỗ)
1. **KPI DT New theo người: số của từng marketer, bấm ra danh sách đơn** [sai nhiều] ở MarketingView.swift:209-219 (bộ lọc), bấm ở PersonKpiCard.swift:145
   - Lệch khi: Thử số ảo, coi như máy chủ đã lọc đúng marketer: số 430 (3 đơn), danh sách 730 (4 đơn). Có trong số mà không có trong danh sách: đơn tạo 06/12, xác nhận rồi huỷ. Có trong danh sách mà không có trong số: đơn tạo 28/11 xác nhận 02/12; đơn đã xác nhận rồi bị đưa về Chờ xác nhận (17). Marketer tên không có hậu tố MKT và chưa xếp team: số 0 nhưng danh sách vẫn có đơn. Đơn cũ chưa có net_total: danh sách ghi tiền chưa trừ giảm giá (web:lib/pancake/raw-orders.ts:92). Dòng chú thích vàng (Shared.swift:146) cũng sai với số này, vì số đếm theo ngày tạo. Thử 1.500 đơn ngẫu nhiên: số 29.115 / 53 đơn, danh sách 31.075 / 60 đơn.
   - Sửa: App: MarketingView.swift:213-214 đổi thành group:"mktclosed", basis:"created"; giữ team:"sale", marketerId, mktOnly:true, posIds, start, end. NavMemory.swift:206 thêm "mktclosed": "Đơn MKT đã chốt"; DemoMode.swift:1667-1690 thêm case "mktclosed". Dòng vàng Shared.swift:146 tự mất. Máy chủ phải lên trước, vì nhóm lạ hiện bị bỏ qua (raw-orders.ts:42-47) nên sẽ ra mọi trạng thái: raw-orders.ts:42 thêm group=mktclosed = mktClosedSql(''); khi mkt=1 thêm NULLIF(TRIM(marketer_id),'')=marketerId (nếu có), marketer_id IN MKT_STAFF, notSan('marketer_id'). Dòng 75 đọc thêm total_discount, dòng 92 tính net như NET. Muốn bản app đang dùng đúng ngay: mkt=1 kèm group=closed thì dùng cùng điều kiện và created_at (trong app chỉ MarketingView.swift:218 gửi mkt=1).
2. **Data được cấp: dòng nhân viên trong thẻ tháng (N số, N đã mua, tỉ lệ, tiền)** [sai nhiều] ở CskhViews.swift:2105-2107; tra tên POS ở Pos.swift:17 và DashboardView.swift:96-98
   - Lệch khi: Thử số ảo: dòng "MGT - THUỶ SẢN" 1 số, bấm ra 10 đơn của cả 3 POS; dòng "MGT - GENTADOX" cùng người 6 số, bấm cũng ra đúng 10 đơn đó. Cho đúng POS rồi vẫn lệch 47/47 dòng: khách cũ có đơn mới được chia lại, một SĐT nhiều đơn, SĐT đã chuyển người (số tính cho người mới, danh sách vẫn giữ đơn của người cũ).
   - Sửa: App CskhViews.swift:2105-2106: posIds:[row.posId] (API.swift:1694 có sẵn; bỏ PosInfo.id(forName:)), basis:"first_assigned", start = max(monthStart, period.range.0), end = min(monthEnd, period.range.1), giữ sellerId và team:effTeam. Riêng posIds sửa được ngay, không cần máy chủ. Shared.swift:57 thêm chữ cho first_assigned ("theo lần chia đầu"), nếu không dòng phạm vi ghi "theo ngày tạo". Máy chủ lên trước (basis lạ hiện rơi về created_at): raw-orders.ts:34 thêm first_assigned = cột seller_assigned_at, kèm EXISTS customer_stats c (c.id=pos_id||':'||phone, c.first_assigned_at=seller_assigned_at) và NOT EXISTS đơn cùng pos_id, phone, seller_assigned_at có id nhỏ hơn; với basis này dòng 48 (sellerId) và 52 (team) lọc trên c.seller_id. Dùng chỉ mục có sẵn idx_raw_orders_pos_assignment và idx_raw_orders_phone. "N đã mua" và tiền là trọn đời, nên danh sách chỉ khớp số SĐT; cần ghi rõ trên trang. DashboardView.swift:96-98 cập nhật tên POS và thêm ho-hap-combo-2.
3. **Data được cấp: thẻ tháng #BT (N điện thoại, mua %, tiền)** [sai nhiều] ở CskhViews.swift:2080-2082, số ở dòng 2091 và 2098
   - Lệch khi: Thử số ảo: thẻ 12/2026 ghi 12 điện thoại, bấm ra 15 đơn. Có trong danh sách mà không có trong số: khách giao lần đầu 10/11 mua lại 03/12; SĐT có hai đơn; ở Data của Sale thì có cả SĐT đã chuyển sang CSKH. Kỳ mặc định 90 ngày bắt đầu 27/09: thẻ 09/2026 ghi 1 số nhưng mở cả tháng 9 ra 2 đơn; khoảng tự chọn cũng bị như vậy. Thử 1.500 đơn: cộng số 634, cộng đơn mở ra 2.467.
   - Sửa: CskhViews.swift:2079-2080: start và end kẹp trong period.range như mục dòng nhân viên, basis:"first_assigned", giữ posIds và team:effTeam, title "Data giao lần đầu tháng MM/YYYY". Máy chủ dùng chung basis=first_assigned ở mục trên. Còn một chỗ lệch nhỏ: app bỏ tài khoản hệ thống khỏi số (dòng 2063) nhưng danh sách không bỏ; web cũng không bỏ (web:app/cskh-view.tsx:816). Nên bỏ bộ lọc ở dòng 2063, hoặc ghi rõ số chưa gồm tài khoản hệ thống.
4. **Data được cấp: dòng "Chưa gán"** [sai nhiều] ở CskhViews.swift:2106 (sellerId rỗng); Shared.swift:35 không gửi tham số khi rỗng
   - Lệch khi: Thử số ảo: "Chưa gán · MGT - GENTADOX" 2 số, bấm ra 15 đơn của mọi nhân viên.
   - Sửa: CskhViews.swift:2106: sellerId: row.sellerId.isEmpty ? "__none" : row.sellerId, cùng posIds:[row.posId] và basis:"first_assigned". raw-orders.ts:48: sellerId=__none nghĩa là NULLIF(seller_id,'') IS NULL; với first_assigned thì NULLIF(c.seller_id,'') IS NULL. route.ts không chặn giá trị này. Máy chủ cũ gặp __none sẽ ra 0 đơn, nên vẫn cần máy chủ lên trước.
5. **Thẻ xanh DT New: nút (i) Giải thích cách tính** [sai nhiều] ở MarketingView.swift:317-323, phiếu mở ở dòng 249
   - Lệch khi: Thử số ảo: thẻ ghi 500, phiếu "DT New" ghi 550 (50 là đơn CSKH chốt). Chữ giải thích cũng sai ba chỗ: "theo ngày xác nhận lần đầu" (nay là ngày tạo); "không tính huỷ" (nay đơn huỷ sau xác nhận vẫn tính); ROAS "chỉ tính marketer có chi phí (X trên Y)" đem DT New so với Doanh thu MKT nên phần chênh có cả đơn CSKH.
   - Sửa: MarketingView.swift:319 value: fullMoney(k.so ?? c.net); dòng 322 previous: fullMoney(k.laNew ? (p.newNet ?? 0) : p.net); dòng 320 sửa chữ: theo ngày tạo đơn, gồm cả đơn huỷ hoặc hoàn sau khi xác nhận, ROAS = DT New của marketer có chi phí chia chi phí. Thêm query: OrderQuery(start: d.period.start, end: d.period.end, posIds: pos.isEmpty ? [] : [pos], group: "mktclosed", basis: "created", title: "Đơn DT New", team: k.laNew ? "sale" : "all", marketerId: marketerId ?? "", mktOnly: true); khi teamId hoặc product khác nil thì query = nil. Dòng 249 đổi { _ in } thành { nav?.push(.orders($0)) }. Không dùng /api/marketing/orders cho thẻ này: thiếu marketerId và teamId thì nó trả rỗng (web:app/api/marketing/orders/route.ts:24).
6. **Mọi số mở danh sách đơn ở Marketing và Data, với tài khoản không có quyền Đơn nguồn** [sai nhiều] ở PersonKpiCard.swift:145; CskhViews.swift:2082 và 2107
   - Lệch khi: Leader theo bộ quyền gợi ý (có marketing, batches, không có raw-orders): thấy đủ số, bấm dòng nào cũng ra "Tài khoản của bạn không được cấp quyền xem phần này". Đã thử hàm kiểm quyền; chưa biết có bao nhiêu tài khoản thật như vậy. Chủ hệ thống không bị.
   - Sửa: App thêm canList = auth.me?.canView("raw-orders") ?? false (mẫu Home.swift:253). Khi false: MarketingView.swift:209 truyền orderQuery: nil (PersonKpiCard.swift:145-151 tự thành dòng không bấm), query của phiếu (i) = nil, CskhViews.swift:2082 và 2107 không bọc NavigationLink. Muốn Leader vẫn mở được đơn của từng marketer thì đọc /api/marketing/orders?kind=new&marketerId=&posIds=&start=&end= (tối đa 500 đơn, JSON khác raw/orders). Mở thêm quyền ở access.ts:150 phải có plan được duyệt.