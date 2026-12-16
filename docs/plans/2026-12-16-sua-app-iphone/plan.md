# Plan: Sửa giao diện app iPhone (anh Vũ, 16/12/2026)

Tách khỏi kế hoạch chung theo lời anh 16h49 "plan mới để sửa nhé". Bên ngoài làm (cùng bên làm app v3), trên mã nguồn iOS hiện tại. Mỗi lần nộp có trang bàn giao ảnh TRƯỚC/SAU cạnh nhau cùng màn, số ảo, build 0 lỗi.

## S1. Bảng xếp hạng (ảnh "Xếp hạng Marketer", 16h48)

1. Dòng nhân viên **chỉ ghi tên** (mã NV + tên như hiện tại), **bỏ dòng phụ tên team** ("MKT Đăng"...) ở dưới. Áp cho mọi bảng xếp hạng trong app (Marketer, Sale, CSKH, Vận đơn). Muốn xem theo team thì đã có tab "Team".
2. **Có vạch ngăn giữa các hàng** (đường kẻ mảnh, màu viền nhạt như web), để mắt tách được từng người.
3. Cột "Chi phí QC" đang 0 đ ở mọi dòng trong ảnh: bên làm kiểm lại app có lấy đúng chi phí từ web không (web có chi phí từ sheet CPQC). Nếu là số ảo thì ghi rõ trong bàn giao.

4. **Áp cho MỌI mục trong app** (anh 16h50 "không chỉ mình mục đó, các mục khác cũng sửa theo vậy"): mọi bảng và danh sách có nhiều dòng (xếp hạng, danh sách đơn, khách, nhân sự, KPI, cuộc gọi...) đều có ngăn giữa các hàng theo **kiểu anh chốt 16h51: đường kẻ mảnh xanh lá nhạt + hàng lẻ tô xanh lá mờ trong suốt (~7%), KHÔNG dùng xám** (mẫu: Artifact 8CVhHW7sYQbVvkwontapZB, kiểu cuối; màu theo xanh logo #186932, nền tối dùng #7dbe34), và bỏ dòng phụ lặp lại thông tin đã có ở cột hoặc tab khác (như tên team dưới tên người).

![Hình thử ranh giới giữa các hàng (số ảo)](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-sua-app-iphone/anh/s1-ranh-gioi-hang.png)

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

![Hình thử tab Vận đơn (số ảo)](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-sua-app-iphone/anh/s3-tab-van-don.png)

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

## S4. Lỗi mở "Chi tiết đơn hàng" (anh 16/12 17h24)
- Hiện tượng: bấm vào một đơn, màn hiện "Không thể đọc dữ liệu vì dữ liệu có định dạng không đúng". Máy chủ không báo lỗi, tức app đọc sai kiểu dữ liệu.
- Nguyên nhân tìm được khi so mã nguồn (chưa chạy thử lại trên máy): web trả `subStatus` là SỐ (cột `sub_status` kiểu integer), app khai `subStatus: String?` trong `OrderDetail` (`ios/Megatech/Megatech/API.swift`). Đơn nào có trạng thái phụ là hỏng.
- Sửa ở app: đọc `subStatus` được cả số lẫn chữ. Soát luôn `source`, `returnedReason`, `trackingLink` (lấy từ dữ liệu gốc Pancake, có thể không phải chữ): trường nào sai kiểu thì bỏ qua trường đó, không làm hỏng cả màn.
- Không đổi API web.
- Kiểm: mở 10 đơn ở đủ trạng thái (mới, đã xác nhận, đang giao, hoàn, huỷ), đơn nào cũng ra chi tiết.

## S5. Bảng KPI theo người (anh ok 16/12 17h27)
- Hình thử: Artifact DaA79X7gm1doV45w6oFKfW.
- Mỗi người một hàng 2 tầng: tầng trên là số thứ tự, mã NV, tên (1 dòng, dài thì cắt "…"), số đã đạt bên phải; tầng dưới là thanh xanh đã đạt so với KPI tháng, có vạch đứng "KPI thực tế" tới hôm nay, chữ nhỏ "% KPI tháng" và "KPI … tr".
- Không còn kéo ngang. Chỉ đỏ chữ khi chậm hơn KPI thực tế. Chưa chia KPI thì ghi "Chưa chia KPI", thanh để trống.
- Hàng lẻ nền xanh mờ và đường kẻ như S1. Bấm hàng ra danh sách đơn.
- Áp dụng cho mọi bảng "theo người" có KPI (Sale, CSKH, Marketing).
- Ghi chú dữ liệu: cột KPI đang "—" vì KPI từng người tháng 12 chưa có trên web (PC xem, chỉ đọc); cần chia KPI tháng 12 trên web.

![Hình thử bảng KPI theo người (số ảo)](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-sua-app-iphone/anh/s5-bang-kpi.png)

## S6. Thông báo trong app kiểu thẻ tin Zalo (anh 16/12 20h35, theo video mẫu anh gửi 11/12)
- Mẫu gốc: video quảng cáo mẫu tin Zalo ZBS anh gửi 11/12 (thẻ "Nhắc lịch tái khám": dòng người gửi, logo, tiêu đề in hoa, câu chào, các dòng nhãn và giá trị, nút chính, "Xem chi tiết"). Bên làm xin anh video gốc để so.
- Mọi thông báo và báo cáo hệ thống gửi vào app (tab Tin nhắn, kênh báo cáo, màn danh sách thông báo) hiện thành THẺ theo khuôn đó, không phải chữ trơn hay ảnh dài.
- Khuôn một thẻ:
  - dòng trên: "MEGATECH gửi <loại tin>";
  - logo MEGATECH + tiêu đề in hoa, tối đa 2 dòng;
  - 1 câu giải thích (số gì, phạm vi nào);
  - tối đa 5 dòng nhãn bên trái, giá trị đậm bên phải; nhiều hơn thì bấm "Xem chi tiết";
  - 1 nút chính nền xanh (mở đúng màn trong app, giữ bộ lọc) và 1 dòng chữ "Xem chi tiết";
  - giờ gửi ở dưới.
- Màu: xanh lá #186932 (nền tối #7dbe34), KHÔNG dùng xanh dương Zalo. Đỏ chỉ cho số vượt ngưỡng.
- Thẻ phải ngắn, thấy hết không cần bấm mở (bài học 12/12: ảnh Zalo kiểu thẻ quá dài bị thu gọn).
- Các loại thẻ đợt đầu: báo cáo theo giờ từng bộ phận (Tổng quan, Sale, Marketing, CSKH, Vận đơn); nhắc hẹn gọi lại (nút "Gọi khách", "Ghi cuộc gọi"); cảnh báo tỉ lệ chốt, hoàn, hủy; tin @Sếp khẩn.
- Thông báo đẩy ngoài màn khoá: tiêu đề = tiêu đề thẻ, nội dung = 1–2 dòng số chính, KHÔNG có số điện thoại hay tên khách. Bấm vào mở đúng thẻ.
- Quyền: thẻ chỉ chứa số người nhận được xem; số điện thoại che giữa như web.
- Tên số theo luật: Vận đơn dùng "Đơn chuyển đi", "Doanh số chuyển đi".
- Kiểm: mỗi loại thẻ 1 ảnh nền sáng + 1 ảnh nền tối, cỡ chữ lớn không vỡ; bấm nút ra đúng màn.

![Hình thử thẻ thông báo trong app (số ảo)](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-sua-app-iphone/anh/s6-the-thong-bao.png)

## S7. Bấm "cuộc gọi" phải ra danh sách cuộc gọi (sếp báo, anh 16/12 20h54)
- Chỗ: Phòng ban → CSKH → danh sách nhân viên. Mỗi hàng có "N cuộc gọi", "N khách", "N đơn chốt", "Doanh thu".
- Hiện tại: bấm vào hàng nào cũng chỉ mở danh sách ĐƠN của người đó. Không có chỗ nào xem cuộc gọi.
- Sửa: mỗi con số bấm ra đúng danh sách của nó, giữ ngày và POS đang lọc.
  - "N cuộc gọi" (và "N khách"): mở màn "Cuộc gọi của <mã NV>": mỗi dòng có giờ, tên khách, số điện thoại che giữa, nội dung ghi chú cuộc gọi, kết quả nếu có. Đầu màn ghi tổng cuộc gọi và số khách khác nhau; hai số này phải khớp số ở hàng vừa bấm.
  - "N đơn chốt" và "Doanh thu": mở danh sách đơn như hiện nay.
  - Bấm vào dòng cuộc gọi: mở Chi tiết khách (các đơn, các ghi chú trước đó).
- Nguồn số: hiện là ghi chú khách trên Pancake đếm theo người ghi, đúng cách trang "Cuộc gọi CSKH" trên web đang tính (app gọi cùng API lịch sử cuộc gọi của web, không tự tính lại). Khi mục A plan chung (ghi cuộc gọi trên điện thoại) lên thì màn này hiện thêm cuộc gọi ghi từ app, có nhãn kênh Sim/Zalo.
- Quyền như web: nhân viên xem của mình, mentor xem team, leader xem bộ phận, giám đốc theo POS, chủ hệ thống xem hết; máy chủ kiểm.
- Sửa kèm trên cùng hai màn này:
  - Danh sách đơn đang hiện ĐỦ số điện thoại khách: phải che giữa như web.
  - "Doanh thu 2.700.000 đ" viết gọn "2,7 tr"; tên nhân viên không bị cắt "…" (theo S1, S5).
  - Dòng "Danh sách đơn chưa lọc theo team" và "Lọc theo ngày xác nhận, có thể ít hơn số trên thẻ": số trên hàng và số trong danh sách phải cùng một cách tính; nếu khác thì ghi rõ khác vì sao, không để người xem tự đoán.
- Kiểm: chọn 3 nhân viên, bấm "cuộc gọi" ra đúng N dòng; bấm "đơn chốt" ra đúng N đơn; ảnh trước/sau số ảo.

## Cách kiểm
- Mở Xếp hạng Marketer, Sale, CSKH, Vận đơn: mỗi dòng 1 tên, không có dòng team, có vạch giữa các hàng.
- Chọn kỳ có chi phí trên web (vd tháng này): cột Chi phí QC khớp số web cùng kỳ, cùng POS.
