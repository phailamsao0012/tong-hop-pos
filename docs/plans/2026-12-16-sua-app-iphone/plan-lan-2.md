# Plan sửa app iPhone, LẦN 2 (anh Vũ, 16/12/2026 tối)

File này chỉ gồm các việc MỚI, anh giao sau khi đã gửi plan lần 1 (`plan.md` cùng thư mục, mục S1 tới S5) cho bên làm app. Không lặp lại lần 1. Bên ngoài làm, trên cùng mã nguồn iOS. Mỗi lần nộp có trang bàn giao ảnh TRƯỚC/SAU cạnh nhau cùng màn, số ảo, build 0 lỗi; không đưa số thật, tên khách, khoá bí mật vào mã nguồn hay ảnh.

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
- Máy chủ: dùng một route tìm `/api/app/khach-tim` (plan chung E3), chỉ trả khách trong POS người gọi được xem, số điện thoại che giữa. Route chưa có trên web thì app phải báo lỗi rõ, không im lặng. Cần kiểm xem lỗi hiện tại là do app chưa gọi tìm hay do web chưa có route.
- Kiểm: gõ 3 số đầu, 4 số cuối, một phần tên, một mã đơn: mỗi kiểu ra gợi ý trong 1 giây (số ảo); tắt mạng thì hiện lỗi và nút thử lại.

## Cách kiểm lần 2
- S6: mỗi loại thẻ 1 ảnh nền sáng + 1 ảnh nền tối, so với hình thử; bấm nút ra đúng màn; thông báo đẩy không lộ số điện thoại, tên khách.
- S7: 3 nhân viên, bấm "cuộc gọi" ra đúng N dòng, bấm "đơn chốt" ra đúng N đơn; danh sách đơn đã che giữa số điện thoại.
- S8: gõ số, tên, mã đơn đều ra gợi ý; đủ 4 trạng thái tìm.
- Đầu não nghiệm thu theo `so-nghiem-thu.md`.
