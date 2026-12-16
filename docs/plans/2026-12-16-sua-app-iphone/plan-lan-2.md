# Plan sửa app iPhone, LẦN 2 (anh Vũ, 16/12/2026 tối)

File này chỉ gồm các việc MỚI, anh giao sau khi đã gửi plan lần 1 (`plan.md` cùng thư mục, mục S1 tới S5) cho bên làm app. Không lặp lại lần 1. Bên ngoài làm, trên cùng mã nguồn iOS. Mỗi lần nộp có trang bàn giao ảnh TRƯỚC/SAU cạnh nhau cùng màn, số ảo, build 0 lỗi; không đưa số thật, tên khách, khoá bí mật vào mã nguồn hay ảnh.

## Thứ tự làm và cách sửa (đọc trước)
Khoảng 60 lỗi nhưng chỉ có 4 gốc. Sửa theo gốc, không vá từng lỗi.
- Gốc 1, số ảo gõ tay riêng từng màn: bỏ, Demo lấy số ảo từ web (S15).
- Gốc 2, mỗi màn tự vẽ hàng, tự viết tiền, tự cắt tên: làm 4 linh kiện dùng chung rồi thay vào mọi màn: Hàng bảng (S1 lần 1, S9.1), Tên người (S9.5, S14), Tiền (S9.6: "3,59 tỷ", "1,45 tr", "488k"), Thẻ thông báo (S6).
- Gốc 3, phần máy chủ chưa lên web: tách nhánh riêng (S13) để kiểm và lên trước.
- Gốc 4, chưa thử trên iPhone thật: ghi cách thử cho các mục cần máy thật.

| Đợt | Mục tiêu | Gồm |
|---|---|---|
| 1 | Dùng thật được | S13 tách nhánh máy chủ; S8 gợi ý khách; S7 bấm cuộc gọi; S9.8, S9.9; S11 mục 6, 7 |
| 2 | Số đúng | S15 Demo lấy số từ web; S10 cả 4 mục (gồm lọc 1 POS); S9.2, S9.3; S11 mục 1 tới 5 |
| 3 | Đẹp, gọn | 4 linh kiện dùng chung; S6; S9.1, S9.4 tới S9.7; S14; S12 |

Mỗi đợt nộp một lần, kèm bảng tự chấm từng mục có ảnh trước/sau số ảo. Đợt nào chưa đạt hết thì trả lại.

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

## S8. Ghi cuộc gọi CSKH: gõ số phải ra gợi ý khách và đơn (anh 16/12 21h30)
- Chỗ: màn "Ghi cuộc gọi CSKH", ô "1. Khách hàng".
- Hiện tại: gõ 3 số đầu, không hiện gì; nút dưới chỉ ghi "Chọn khách hàng để lưu", người dùng không biết đang tìm, không có kết quả hay lỗi.
- Sửa:
  - Gõ từ 3 ký tự là tự tìm (chờ khoảng 0,3 giây sau phím cuối), không cần bấm Enter. Gõ được: số điện thoại (đủ số, vài số đầu hoặc vài số cuối), tên khách, mã đơn, mã vận đơn.
  - Danh sách gợi ý hiện ngay dưới ô, tối đa 8 dòng, đè lên phần dưới của màn. Mỗi dòng: tên khách, số điện thoại che giữa, đơn gần nhất (mã, ngày, tiền viết gọn), POS. Tìm theo mã đơn thì dòng ghi rõ mã đơn khớp.
  - Bấm một dòng là chọn khách: ô đổi thành thẻ khách đã chọn có nút "x" để chọn lại; nút dưới đổi thành "Lưu cuộc gọi".
  - Đủ 4 trạng thái: đang tìm (vòng quay nhỏ trong ô), có kết quả, "Không thấy khách nào khớp" kèm gợi ý gõ thêm số, lỗi mạng kèm nút "Thử lại". Không bao giờ để trống im lặng.
  - Khi ô đang trống: hiện "Khách vừa gọi gần đây" và "Hẹn gọi lại hôm nay" để chọn nhanh.
- Kiểm lại trên bản 20h56, số ảo (16/12 21h41): gõ 3 số ra khách, gõ 4 số cuối ra khách; gõ mã đơn KHÔNG ra; chạm ô khách lần đầu không lên bàn phím; tìm bị lỗi thì danh sách trống mà không báo gì. Web thật chưa có đường `/api/app/khach-tim`, nhiều khả năng vì vậy trên máy anh gõ không ra gì.
- Máy chủ: dùng một route tìm `/api/app/khach-tim` (plan chung E3), chỉ trả khách trong POS người gọi được xem, số điện thoại che giữa. Route chưa có trên web thì app phải báo lỗi rõ, không im lặng. Cần kiểm xem lỗi hiện tại là do app chưa gọi tìm hay do web chưa có route.
- Kiểm: gõ 3 số đầu, 4 số cuối, một phần tên, một mã đơn: mỗi kiểu ra gợi ý trong 1 giây (số ảo); tắt mạng thì hiện lỗi và nút thử lại.

## S9. Các mục CHƯA ĐẠT ở lần kiểm 1 (bản 20h56 16/12, mã 49793f01)
Nguồn: tổ app iOS dùng thử trên máy ảo bằng số ảo, đi theo `so-nghiem-thu.md`. Kết quả 38 dòng: 20 Đạt, 10 Chưa đạt, 8 Không kiểm được. Các mục dưới đây phải sửa xong trong lần nộp tới.

- S9.1 (S1.2, S1.3) Kẻ hàng chưa đều. Xếp hạng Marketer đang tô xanh thành từng ô bo tròn rời nhau, cả dòng Tổng. Cột Bộ phận ở bảng Vận đơn trên Tổng quan thành một khối màu riêng. Danh sách Đơn chờ xác nhận tô xanh tràn cả khung bo góc, nhìn như ô đang chọn. Sửa: mọi bảng và danh sách dùng CHUNG một kiểu hàng (đường kẻ mảnh xanh + hàng lẻ nền xanh mờ 7% chạy suốt chiều ngang hàng).
- S9.2 (S3.2) Màn chính Vận đơn thiếu bảng theo ngày (mỗi ngày một dòng, cột theo hãng). Hiện chỉ có trong trang từng hãng.
- S9.3 (S3.3) Trang riêng từng hãng hiện cùng một bộ số của một hãng khác; "Danh sách đơn" của hãng trống dù thẻ ghi có đơn. Sửa: số trang hãng và danh sách đơn lọc đúng theo hãng được chọn; số ở thẻ, ở trang và số dòng danh sách phải khớp. Trang hãng thêm thanh tiêu đề và nút quay lại.
- S9.4 (S6.1, S6.2) Thông báo chưa đúng kiểu thẻ: cảnh báo hoàn đơn còn là bong bóng chữ thường; không tin nào có nút, cảnh báo dùng một đường link web dài. Sửa theo S6 ở trên.
- S9.5 (S7.3) Tên còn bị cắt "…" ở Xếp hạng CSKH và Top 3 CSKH. Sửa: tên không bao giờ bị cắt; không đủ chỗ thì xuống dòng thứ hai hoặc thu cột số.
- S9.6 (E2.4) Tiền chưa gọn hết: còn số viết đủ ở AOV, chi phí trên số, và chi tiết đơn trộn hai kiểu viết. Có chỗ làm tròn sai (1,45 tr thành 1,4 tr). Sửa: một hàm viết tiền dùng chung cho cả app, làm tròn đúng, giữ 2 số lẻ khi cần để không mất nghĩa. Quy ước anh chốt 16/12 21h35: từ 1 tỷ ghi "3,59 tỷ"; từ 1 triệu ghi "1,45 tr"; dưới 1 triệu ghi "488k".
- S9.7 Bảng Xếp hạng Marketer vẫn phải cuộn ngang. Sửa theo kiểu hàng 2 tầng của S5.
- S9.8 (S4) Chi tiết đơn: mới mở được 2 đơn vì số ảo ít. Bổ sung số ảo đủ đơn ở mọi trạng thái (mới, đã xác nhận, đang giao, đã nhận, hoàn, hủy) để kiểm đủ 10 đơn.
- S9.9 (S7.1) Màn Cuộc gọi CSKH và bảng Từng nhân viên CSKH báo "Không tải được" ở số ảo, nên chưa kiểm được việc bấm "N cuộc gọi". Bổ sung số ảo cho hai màn này.

## S10. Lỗi nặng cũ của bản v3 còn lại
- S10.1 Số giữa các màn không khớp: ô tổng ở Tổng quan nhỏ hơn riêng phần Sale ngay bên dưới; số cuộc gọi ở tab CSKH và ở Bộ phận CSKH khác nhau nhiều lần. Yêu cầu: tổng luôn bằng cộng các phần; cùng một chỉ số, cùng kỳ, cùng POS thì mọi màn ra một số.
- S10.2 Báo cáo tháng: các ô phần trăm cộng lại không đủ 100%; đỉnh biểu đồ lớn hơn tổng ghi bên cạnh; thứ hạng phần trăm hủy và hoàn ngược với số đơn. Yêu cầu: phần trăm tính từ đúng số đơn đang hiện, biểu đồ và tổng cùng một nguồn.
- S10.3 Còn một phần: vài màn con hỏng ở số ảo (Cuộc gọi CSKH, Từng nhân viên CSKH, danh sách đơn theo hãng).
- S10.4 Lọc 1 POS (kiểm lại 16/12 21h41): CÒN LỖI. Nhãn "Toàn công ty", "6 POS" đã hết, nhưng số chưa lọc theo POS:
  - Marketing và Vận đơn ghi tên POS đang chọn mà số vẫn là cả công ty.
  - Tab CSKH: hẹn gọi lại còn hiện khách của POS khác; tổng cuộc gọi không đổi khi đổi POS.
  - Đổi POS ở Tổng quan thì ô lớn đổi, phần Sale vẫn giữ số POS trước. Đổi POS ở trang Sale thì Tổng quan không đổi theo.
  - Báo cáo tháng chỉ có "Mọi POS", không có chỗ chọn POS.
  - Yêu cầu (luật của anh: POS là lớp tính đầu tiên): chọn POS ở đâu thì MỌI màn, MỌI con số theo POS đó, một lựa chọn dùng chung toàn app; báo cáo tháng thêm chọn POS.

## S11. Lỗi mới mức vừa (ngoài sổ)
1. Một đơn hai số tiền: danh sách ghi một số, mở chi tiết ra số khác; hai đơn khác mã mở ra cùng các dòng sản phẩm. Chi tiết phải đi theo mã đơn, tổng khớp danh sách.
2. Tab CSKH: tổng cuộc gọi có số mà dòng phụ ghi "0 người gọi". Biểu đồ ghi khung 8h–21h nhưng chỉ vẽ tới 15h.
3. KPI tháng CSKH hai số khác nhau giữa tab CSKH và dòng KPI ở Tổng quan; dòng đó còn bị cắt chữ.
4. Xếp hạng Marketer: "Tổng đơn duy nhất" trong ngày lớn gấp gần 10 lần số đơn ở thẻ Marketing cùng kỳ. Nếu khác phạm vi thì ghi rõ phạm vi.
5. Trang Thêm và trang Cá nhân hiện hai danh tính khác nhau cho cùng một tài khoản (tên, vai trò, bộ phận).
6. Ghi cuộc gọi: bấm "Ghi" từ một khách hẹn gọi lại mà form không điền sẵn khách đó. Kết quả cuộc gọi đang chọn sẵn một ô, dễ lưu nhầm: để trống tới khi người dùng chọn. Hàng ghi chú nhanh bị cắt ở mép phải.
7. Bấm kính lúp lần đầu ngay sau khi vào Demo thì app văng về màn Đăng nhập (gặp 1 lần). Ở chế độ Demo không coi lỗi 401 là hết phiên; kiểm các đường API màn tìm gọi lúc mở.
8. Tin nhắn có cả ô Tìm kiếm lẫn nút kính lúp, trùng nhau: giữ một.
9. Xem thêm S9.3 (trang hãng) và S8 (gợi ý khách).

## S12. Lỗi nhẹ (18 mục)
- Tổng quan: lời chào bị cắt; dòng phụ ô lớn xuống 2 dòng; "Cảnh báo khẩn hôm nay · 4" mà chỉ có 3 dòng; tiêu đề "4 bộ phận…" nằm cuối trang, sau các thẻ; bấm lại tab Tổng quan khi đang ở trang con không quay về đầu; doanh thu CSKH hôm nay lệch nhẹ giữa Tổng quan và tab CSKH.
- Marketing: còn chữ tiếng Anh và viết tắt (AOV, DT New, CPQC, CPL) phải đổi sang tiếng Việt dễ hiểu; mô tả thẻ bị cắt; lần tải đầu hiện khung xám lâu.
- Vận đơn: tên dự án và tên hãng bị cắt; chip kỳ cuối bị cắt mép; tiêu đề xuống 2 dòng; tỉ lệ hủy dưới ngưỡng 5% vẫn tô đỏ (đỏ chỉ khi hoàn từ 7%, hủy từ 5%).
- Đơn chờ xác nhận: khoảng trống lớn phía trên danh sách.
- Chi tiết đơn: còn mã kỹ thuật kiểu "TT phụ #1"; tên khách và địa chỉ số ảo không khớp tỉnh.
- Tìm kiếm: chữ tắt ảnh đại diện lấy sai phần của tên.
- Tin nhắn: tin ghim ghi "Tin nhắn của Người dùng"; giờ tin "Hôm nay" muộn hơn giờ máy; thẻ đơn trong nhóm màu xanh dương, phải là xanh lá của app; câu dẫn nằm dưới thẻ; số đơn chờ trong tin không khớp danh sách.
- Thêm: tên bị cắt; chữ tắt ảnh đại diện sai.
- Bảo mật: email hiện đầy đủ trong khi số điện thoại đã che (che cả hai); bỏ chữ kỹ thuật "PBKDF2".
- Bộ phận CSKH: chip lọc bị cắt mép phải. Tab CSKH: "Khách đang cầm (0)" trống ở số ảo, bổ sung số ảo.

## S13. Bàn giao lần tới
- Phần máy chủ (app/api, lib, chat, đặc biệt `lib/auth/access.ts` về quyền) đang nằm chung nhánh `codex/ios-e1-e2-z15` với phần iOS. Tách thành nhánh riêng chỉ có máy chủ, đủ test, để Đầu não và Tổ web tổng kiểm trước khi PC lên web. Phần iOS không được phụ thuộc vào thay đổi quyền chưa kiểm.
- Kèm bảng tự chấm theo `so-nghiem-thu.md`: từng dòng Đạt / Chưa đạt, có ảnh.
- Các mục chỉ kiểm được trên iPhone thật (thông báo đẩy, hẹn gọi lại, tốc độ mở app bản phát hành, quyền xem đơn 5 cấp): bên làm ghi cách thử; Đầu não kiểm trên máy anh.

## S14. Bảng đã có mã nhân viên thì bỏ cột số thứ tự (anh 16/12 21h33)
- Chỗ anh chỉ: "Xếp hạng CSKH · Hôm nay" đang có cột 1, 2, 3… đứng trước mã NV, làm chật, tên bị cắt.
- Sửa: mọi bảng và danh sách có mã nhân viên (xếp hạng Sale, CSKH, Marketer, Top 3, KPI theo người, cuộc gọi theo người…) BỎ cột số thứ tự. Mã NV là cột đầu, chỗ dư trả cho tên để tên không bị cắt.
- Kiểm lại bản 20h56: còn cột số thứ tự ở 6 bảng: 4 bảng KPI theo người (tab CSKH, bộ phận Sale, Marketing, KPI Sale; chung file `PersonKpiCard.swift`), Xếp hạng CSKH, Top 3 CSKH.
- Thứ hạng vẫn thấy được qua thứ tự sắp xếp; Top 3 nếu cần nhấn thì dùng huy hiệu nhỏ, không thêm cột.
- Mục này THAY phần "số thứ tự" trong S5 của plan lần 1 (hàng KPI theo người không còn số thứ tự).
- Kiểm: không bảng nào vừa có cột STT vừa có mã NV; tên đủ, không "…".

## S15. Chế độ Demo của app lấy số ảo từ web (anh chốt cách A, 16/12 21h41)
- Lý do: số ảo trong app đang gõ tay riêng từng màn nên lệch nhau (S9.3, S10.1, S10.2, S10.3, S11 mục 1 tới 5). Web đã có một bộ số ảo đầy đủ (`lib/demo/`, trang /xem-thu): mọi con số tính từ cùng một danh sách đơn và người ảo nên tự khớp.
- Phần web (Tổ web tổng làm, nhánh riêng, Đầu não kiểm, PC lên):
  - Mở một đường để app gọi các API sẵn có ở chế độ số ảo, dùng đúng cơ chế /xem-thu đang chạy; chỉ đọc; không bao giờ trả số thật, tên thật, số điện thoại thật; không ghi gì vào dữ liệu thật.
  - Tài khoản Demo của app (và 5 tài khoản thử theo cấp, đánh dấu `is_demo`) chỉ nhận số ảo, kể cả khi gọi nhầm đường thật.
  - Bổ sung số ảo cho những đường app cần mà web chưa có bản giả: Vận đơn theo hãng và theo ngày, cuộc gọi theo nhân viên, khách đang cầm, hẹn gọi lại, tìm khách, kênh báo cáo trong chat.
  - Test tự động: tổng bằng cộng các phần; phần trăm cộng đủ 100; số ở thẻ bằng số dòng danh sách; chi tiết đơn khớp danh sách; cùng chỉ số cùng kỳ cùng POS thì mọi API ra một số.
- Phần app (bên ngoài làm):
  - Bỏ toàn bộ số gõ cứng trong `DemoMode.swift`. Bấm Demo thì app gọi web ở chế độ số ảo, dùng đúng các model và màn như bản thật.
  - Demo không được đụng phiên đăng nhập thật; mất mạng thì báo rõ "Demo cần có mạng" kèm nút thử lại; lỗi 401 ở Demo không đẩy ra màn đăng nhập.
  - Giữ một bộ số ảo tối thiểu trong app chỉ để Apple duyệt khi không có mạng nếu cần; bộ này cũng phải sinh từ cùng nguồn, không gõ tay.
- Thứ tự: web lên trước (kèm đợt 1 phần máy chủ), app sửa sau.
- Kiểm: bấm Demo, cộng tay tổng và các phần ở Tổng quan, từng bộ phận, CSKH, Vận đơn, báo cáo tháng trên 3 kỳ; mở 10 đơn so danh sách với chi tiết; so vài số với trang /xem-thu của web cùng kỳ.

## Cách kiểm lần 2
- S6: mỗi loại thẻ 1 ảnh nền sáng + 1 ảnh nền tối, so với hình thử; bấm nút ra đúng màn; thông báo đẩy không lộ số điện thoại, tên khách.
- S7: 3 nhân viên, bấm "cuộc gọi" ra đúng N dòng, bấm "đơn chốt" ra đúng N đơn; danh sách đơn đã che giữa số điện thoại.
- S8: gõ số, tên, mã đơn đều ra gợi ý; đủ 4 trạng thái tìm.
- S9 tới S12: đi lại từng mục, ảnh trước/sau; S10 kiểm bằng cách cộng tay các phần so với tổng trên 3 kỳ (hôm nay, 7 ngày, tháng).
- Đầu não nghiệm thu theo `so-nghiem-thu.md`.
