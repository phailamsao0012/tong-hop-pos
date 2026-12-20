# Tiến độ slide đợt 1

## Bước 1 · Khung trình chiếu và N1

- Tạo nhánh từ `6e8c2400`, thêm trình đọc dữ liệu JSON, tiến độ, phím mũi tên, thao tác vuốt và khôi phục slide đang xem bằng bộ nhớ trình duyệt.
- N1 có 11 slide, chia bảng nguồn thành từng dấu hiệu để đọc được ở màn hình hẹp. Nội dung bản nháp N1 có nhãn vàng. Thời lượng 8 phút là ước tính.
- Tiếp theo thêm linh kiện bệnh và L01.

## Bước 2 · Linh kiện bệnh và L01

- Thêm SVG lợn, gà và đường lây, linh kiện vùng cơ thể, tình huống mở, bảng khách nói, bảng so sánh, liên kết bài và thẻ đèn đỏ.
- L01 có 15 slide nội dung theo plan mục 6.1. Mục chưa có bài mẫu vẫn giữ đường dẫn và hiện thông báo khi mở. Vùng chân chưa có dữ liệu dấu hiệu cụ thể trong bài.
- Tiếp theo thêm thư viện 3D cục bộ, linh kiện sản phẩm và SP05.

## Bước 3 · Linh kiện sản phẩm và SP05

- Dùng ba ảnh studio và GLB có sẵn. Model-viewer 4.0.0 và bộ giải mã Draco chép cục bộ. Nút Xoay 3D mới tải mô hình.
- SP05 có 9 slide nội dung. Máy tính dùng lượng bột trên 100 kg tại plan 6.2, tính gam/ngày và làm tròn lên số gói nguyên cho mỗi đầu khoảng trong 3 và 5 ngày. Slide thời lượng lệch giữ nguyên nội dung và hiện nhãn vàng.
- Tiếp theo thêm câu hỏi và lưu kết quả.

## Bước 4 · Câu hỏi và qua bài

- Bộ khung có sáu kiểu câu hỏi. Ghép cặp hỗ trợ kéo thả và chọn bằng bàn phím hoặc cảm ứng. Phản hồi từng câu có giải thích, đường quay lại slide và giữ câu hiện tại khi quay lại phần kiểm tra.
- Ngân hàng gồm N1 5 câu, L01 7 câu và SP05 5 câu. L01 đổi tập câu khi thử lại. N1 và SP05 đổi thứ tự vì nguồn chỉ có 5 câu hoặc 5 yêu cầu ra câu hỏi. Mục thời lượng đang chờ chốt không chấm điểm.
- Kết quả qua bài lưu trên trình duyệt từ 4/5. Tiếp theo nối bản đồ và trang xem thử.

## Bước 5 · Bản đồ và trang xem thử

- Thêm trang vào 3 bài, đọc tên và thời lượng từ JSON. Trang hiện số bài đã qua và nút học tiếp từ bộ nhớ trình duyệt.
- Bản đồ chọn Mycos để mở OXYTETRA 50 và chọn OXYTETRA 50 để mở Mycos. Liên kết cùng chiều xuất hiện trong nội dung hai bài.
- Tiếp theo kiểm trình duyệt ở 360 px và máy tính, đối chiếu chữ với nguồn, lập bàn giao.

## Bước 6 · Kiểm và bàn giao

- `doi-chieu.py` đối chiếu 125 mẩu chữ trên 38 slide với nguồn `de483104`, kiểm 12 slide có nhãn chờ duyệt và công thức theo bảng liều.
- Playwright đạt 76 lượt slide ở 360 và 1.280 px, không cuộn ngang, thân slide tối đa 57 từ, 5/5 ca liều và 6/6 kiểu câu hỏi. Kiểm 3/5 chưa qua, 4/5 qua, làm lại và quay về slide. Mô hình tải khi bấm, 315 request cục bộ, 0 request mạng ngoài, 0 lỗi console.
- Thư mục slide 1,8 MiB. Đã tự chấm S1–S14, ghi khuôn JSON, điểm thiếu nguồn và câu hỏi chuyên môn trong `BAN-GIAO.md`.

## Sửa lần 2 · A. Ảnh ca thật

- Thêm linh kiện ảnh lười tải, ba dòng chú thích, nhãn chờ duyệt và hộp phóng to. Ảnh bệnh tích mổ khám che mờ trước khi bấm “Xem ảnh”. Mã vùng và thể điều khiển ảnh đi cùng mô tả Mycos.
- Hồ sơ ảnh và giới hạn tệp có hướng dẫn và script kiểm. Hiện Đầu não chưa cấp ảnh. Các khung triệu chứng hiển thị “Chưa có ảnh ca thật”.

## Sửa lần 2 · B. Khung máy tính

- Thêm mục lục có thể ẩn và đánh dấu slide đã xem, thanh tiến độ trên đầu bài, bố cục ảnh/sơ đồ/mô hình bên trái và chữ/tương tác bên phải. Khung chữ chính dùng cỡ 18 px trên màn rộng.
- Hỗ trợ mũi tên chuyển slide, phím số chọn đáp án, Enter xác nhận và Esc đóng ảnh. Điểm qua bài tiếp tục lưu qua luồng hiện có.

## Sửa lần 2 · C. Trình bày và chuyển động

- Thay chữ đặt trên hình bằng 7 chấm số và bảng vùng tương ứng. Cả chấm và tên vùng cùng chọn được, kể cả khi làm câu bấm hình.
- Bài mở đầu dùng tiêu đề lớn và ảnh studio SP05. N1 và L01 có khung chờ ảnh thật. Mỗi nhóm dùng một màu nhấn.
- Chuyển slide nhẹ và hiện nội dung theo thứ tự đọc, tôn trọng giảm chuyển động. Phản hồi giữ đáp án tại chỗ, hiện màu và ký hiệu. Kết quả có điểm và từng câu sai dẫn về slide liên quan.

## Sửa lần 2 · D. Chờ nguồn và nộp bản kiểm

- Chưa có chữ bổ sung cho 4 mục D và chưa có ảnh ca thật. Git xác nhận 3 file JSON không đổi so với `036fe3fa`. Danh sách chờ đã ghi vào `BAN-GIAO.md`.
- Playwright chụp đủ 38 slide ở 1.280 px và 38 slide ở 1.440 px, không tràn, không đè chữ hoặc chồng chấm vùng. Tỷ lệ chiều ngang thấp nhất 80,9% tại 1.440 px. Kiểm thêm trang mở đầu cả 3 bài ở 1.920 px.
- Đạt 5/5 ca liều, 6/6 kiểu câu hỏi, kiểm phím mũi tên, số, Enter và Esc, hộp ảnh thật và chế độ giảm chuyển động. 340 request cục bộ, 0 request mạng ngoài và 0 lỗi console.
- Lưu 38 PNG 1.440 px ở `kiem/anh-chup/`. Thư mục slide 5,7 MiB. Đã tự chấm S1–S19 trong `BAN-GIAO.md`.

## Đợt 2 · Việc 0

- Chép nội dung D1–D4 được cung cấp cho N1, L01, SP05. D4 có thêm câu cho N1 và SP05, L01 có 7 câu vì nguồn không cấp câu thứ tám.
- Gắn Hình 1 được cấp cho mục Trên nái, nén dưới 300 KB và giữ nhãn chờ duyệt.
- Tách ôn tập khỏi điểm qua bài. Câu có đáp án chữ dùng chính đáp án nguồn để đối chiếu.

## Đợt 2 · Lô 1

- Đã cập nhật N2 N3 N4.
- PASS 3 bài, 50 lượt slide 1280/1440 px, 2 bài đủ 5 câu kiểm 3/5 và 4/5, 0 ca liều, 0 lỗi console/mạng ngoài

## Đợt 2 · Lô 2

- Đã cập nhật L02 L03 L04 L05 L06 L07 L08 L09.
- PASS 8 bài, 262 lượt slide 1280/1440 px, 8 bài đủ 5 câu kiểm 3/5 và 4/5, 0 ca liều, 0 lỗi console/mạng ngoài

## Đợt 2 · Lô 3

- Đã cập nhật L10 L11 L12 L13 L14 L15 L16.
- PASS 7 bài, 200 lượt slide 1280/1440 px, 7 bài đủ 5 câu kiểm 3/5 và 4/5, 0 ca liều, 0 lỗi console/mạng ngoài

## Đợt 2 · Lô 4

- Đã cập nhật G01 G02 G03 G04 G05 G06.
- PASS 6 bài, 178 lượt slide 1280/1440 px, 3 bài đủ 5 câu kiểm 3/5 và 4/5, 0 ca liều, 0 lỗi console/mạng ngoài

## Đợt 2 · Lô 5

- Đã cập nhật G07 G08 G09 G10 G11 G12.
- PASS 6 bài, 162 lượt slide 1280/1440 px, 5 bài đủ 5 câu kiểm 3/5 và 4/5, 0 ca liều, 0 lỗi console/mạng ngoài

## Đợt 2 · Lô 6

- Đã cập nhật K01 K02 K03 K04.
- PASS 4 bài, 90 lượt slide 1280/1440 px, 4 bài đủ 5 câu kiểm 3/5 và 4/5, 0 ca liều, 0 lỗi console/mạng ngoài

## Đợt 2 · Lô 7

- Đã cập nhật SP01 SP02 SP03 SP04 SP06 SP07 SP08 SP09 SP10.
- PASS 9 bài, 166 lượt slide 1280/1440 px, 8 bài đủ 5 câu kiểm 3/5 và 4/5, 15 ca liều, 0 lỗi console/mạng ngoài

## Đợt 2 · Lô 8

- Đã cập nhật SP11 SP12 SP13 SP14 SP15 SP16 SP17 SP18 SP19 SP20.
- PASS 10 bài, 180 lượt slide 1280/1440 px, 9 bài đủ 5 câu kiểm 3/5 và 4/5, 6 ca liều, 0 lỗi console/mạng ngoài

## Đợt 2 · Tổng kiểm

- Đã kiểm và đẩy hết 8 lô, 53 bài có commit nội dung riêng. Việc 0 hoàn tất trên ba bài mẫu.
- Đối chiếu 56 bài, 682 slide, 313 câu nguồn và 32 tệp ảnh/tư liệu. Phân loại thêm câu có đáp án chỉ xuất hiện trong đoạn chờ duyệt sang chế độ ôn tập.
- Playwright đạt 1.364 lượt slide, kiểm 3/5 và 4/5 trên 38 bài đủ câu chấm, 24/24 ca máy tính liều, 0 lỗi console, 0 request ngoài.
- Bàn giao có bảng 56 bài và tự chấm T1–T12.

## Sửa lần 3 · Lô 1

- Đã chỉnh trình bày các bài N2 N3 N4.
- PASS 3 bài, 40 lượt slide 1280/1440 px, 0 ghi chú hiện, 0 tràn/đè chữ, 0 lỗi console/mạng ngoài

## Sửa lần 3 · Lô 2

- Đã chỉnh trình bày các bài L02 L03 L04 L05 L06 L07 L08 L09.
- PASS 8 bài, 192 lượt slide 1280/1440 px, 0 ghi chú hiện, 0 tràn/đè chữ, 0 lỗi console/mạng ngoài

## Sửa lần 3 · Lô 3

- Đã chỉnh trình bày các bài L10 L11 L12 L13 L14 L15 L16.
- PASS 7 bài, 150 lượt slide 1280/1440 px, 0 ghi chú hiện, 0 tràn/đè chữ, 0 lỗi console/mạng ngoài

## Sửa lần 3 · Lô 4

- Đã chỉnh trình bày các bài G01 G02 G03 G04 G05 G06.
- PASS 6 bài, 144 lượt slide 1280/1440 px, 0 ghi chú hiện, 0 tràn/đè chữ, 0 lỗi console/mạng ngoài

## Sửa lần 3 · Lô 5

- Đã chỉnh trình bày các bài G07 G08 G09 G10 G11 G12.
- PASS 6 bài, 138 lượt slide 1280/1440 px, 0 ghi chú hiện, 0 tràn/đè chữ, 0 lỗi console/mạng ngoài

## Sửa lần 3 · Lô 6

- Đã chỉnh trình bày các bài K01 K02 K03 K04.
- PASS 4 bài, 78 lượt slide 1280/1440 px, 0 ghi chú hiện, 0 tràn/đè chữ, 0 lỗi console/mạng ngoài

## Sửa lần 3 · Lô 7

- Đã chỉnh trình bày các bài SP01 SP02 SP03 SP04 SP06 SP07 SP08 SP09 SP10.
- PASS 9 bài, 128 lượt slide 1280/1440 px, 0 ghi chú hiện, 0 tràn/đè chữ, 0 lỗi console/mạng ngoài

## Sửa lần 3 · Lô 8

- Đã chỉnh trình bày các bài SP11 SP12 SP13 SP14 SP15 SP16 SP17 SP18 SP19 SP20.
- PASS 10 bài, 150 lượt slide 1280/1440 px, 0 ghi chú hiện, 0 tràn/đè chữ, 0 lỗi console/mạng ngoài
