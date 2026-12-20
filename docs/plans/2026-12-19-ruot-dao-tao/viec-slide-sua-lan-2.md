# Slide đào tạo: việc sửa lần 2 (sau khi anh xem 3 bài mẫu)

Bản đang xét: nhánh `codex/slide-dao-tao`, commit `036fe3fa`. Kỹ thuật đạt S1–S14. Anh xem xong yêu cầu 2 điều (20/12): **hình liên quan triệu chứng phải là ảnh thật**, và **ưu tiên làm cho web**. Làm tiếp trên chính nhánh đó, vẫn chỉ sửa trong `dao-tao/slide/`, mỗi việc một commit và đẩy ngay.

Trạng thái: CHỜ ANH DUYỆT. Chưa giao.

## A. Ảnh thật cho triệu chứng

1. Mọi chỗ dạy **dấu hiệu, triệu chứng, bệnh tích** dùng ảnh chụp ca thật. Hình vẽ SVG chỉ còn dùng cho sơ đồ (đường lây, vòng đời) và để chỉ vị trí trên cơ thể.
2. Thêm linh kiện `anh-ca-that`: ảnh lớn, bấm phóng to, dưới ảnh có 3 dòng bắt buộc: **thể hiện dấu hiệu gì**, **nguồn**, **giấy phép**. Thiếu một trong ba thì không hiện ảnh.
3. Dữ liệu ảnh nằm trong JSON của bài: `anh: [{tep, dau_hieu, nguon, giay_phep, duyet}]`. `duyet: false` thì gắn nhãn vàng "Chờ duyệt chuyên môn".
4. Slide "Dấu hiệu theo vùng": bấm một vùng trên hình con vật thì hiện **ảnh thật của vùng đó** cạnh mô tả. Vùng chưa có ảnh ghi rõ "Chưa có ảnh ca thật", không thay bằng hình vẽ.
5. Ảnh do Đầu não cấp vào `dao-tao/slide/anh-that/<mã bài>/` kèm file `NGUON.md`. Codex **không tự tìm ảnh trên mạng và không tạo ảnh bằng AI**. Thứ tự ưu tiên nguồn: ảnh trại và bác sĩ của công ty, rồi ảnh giấy phép mở (Public domain, CC0, CC BY, CC BY-SA) có ghi nguồn.
6. Ảnh nén còn tối đa 1.600 px cạnh dài, dưới 300 KB mỗi ảnh, tải chậm (lazy).
7. Ảnh bệnh tích mổ khám mặc định che mờ, bấm "Xem ảnh" mới hiện.

Tiêu chí: S15 không còn slide triệu chứng nào chỉ có hình vẽ; S16 ảnh nào cũng đủ 3 dòng chú thích; S17 không ảnh AI, không ảnh thiếu giấy phép.

## B. Bản máy tính trước (anh chốt 20/12 20h29)

Anh chốt: làm phiên bản cho web đào tạo **trên máy tính trước, điện thoại để sau**. Đợt này không tối ưu và không kiểm màn điện thoại; chỉ cần đừng viết gì khiến sau này khó làm bản điện thoại.

1. Thiết kế cho màn máy tính 1.280 đến 1.920 px.
2. Màn rộng dùng bố cục 2 cột: bên trái là ảnh, sơ đồ, model 3D; bên phải là chữ và tương tác. Không để một cột hẹp giữa màn hình trống.
3. Cột mục lục bài bên trái (ẩn được), hiện slide nào đã xem; thanh tiến độ trên cùng.
4. Bảng hiện đủ cột trên màn rộng, không xuống dòng vụn. Chữ thân bài tối thiểu 18 px ở màn rộng.
5. Điều khiển bằng chuột và phím: mũi tên, phím số chọn đáp án, Enter xác nhận, Esc đóng ảnh phóng to.

Tiêu chí: S18 ở 1.440 px mỗi slide dùng ít nhất 70% bề ngang nội dung; S19 Playwright chụp đủ 38 slide ở 1.280 và 1.440 px, không tràn, không đè chữ. Tiêu chí 360 px của đợt 1 (S3) tạm gác.

## C. Đẹp và sống động hơn

1. Sửa nhãn vùng trên hình lợn đang đè nhau (Mắt, Hô hấp, Tiêu hoá): dùng chấm số trên hình, tên vùng nằm ở danh sách bên cạnh.
2. Chuyển slide có hiệu ứng trượt nhẹ; nội dung hiện lần lượt theo thứ tự đọc; tôn trọng chế độ giảm chuyển động.
3. Slide mở đầu mỗi bài có ảnh nền thật (bệnh) hoặc ảnh studio sản phẩm, tiêu đề lớn.
4. Câu hỏi: phản hồi đúng sai ngay tại chỗ có màu và hình, màn kết quả có điểm, câu sai kèm nút "Xem lại slide".
5. Mỗi nhóm bài một màu nhấn; không dùng thêm màu để trang trí.

## D. Sửa nội dung (lỗi từ bài nguồn, Đầu não cấp chữ)

1. N1, bảng Thân nhiệt: cột "Có vấn đề" đang trống. Đầu não bổ sung vào bài nguồn, Codex cập nhật JSON.
2. OXYTETRA, câu ghép cặp có "thuốc sáng, bổ máu trưa" nhưng slide chỉ ghi "lệch bữa". Đầu não chốt một cách ghi, Codex sửa cho khớp.
3. Mycos, câu bấm hình thể mạn có đáp án "mắt" nhưng bảng dấu hiệu chỉ mô tả mắt ở thể cấp. Đầu não chốt.
4. N1 và OXYTETRA mới có 5 câu. Đầu não soạn thêm để mỗi bài có ít nhất 7 câu, làm lại sẽ gặp câu khác.

## E. Gắn vào web đào tạo

Làm sau khi bản máy tính đạt: bài học chạy trong web đào tạo (đăng nhập, lưu điểm qua bài vào hồ sơ học viên). Sẽ có file việc riêng, không thuộc đợt sửa này. Đợt này giữ khung để sau gắn vào dễ: không phụ thuộc mạng ngoài, điểm qua bài đi qua một hàm lưu duy nhất.

## Nộp

Cập nhật `BAN-GIAO.md`, tự chấm S1–S19, kèm ảnh chụp 1.440 px của cả 3 bài, rồi dừng chờ kiểm.

## Phụ lục: ảnh ca thật bài Mycos (tìm 20/12)

Đã rà 76 bài báo truy cập mở về Mycoplasma suis ở lợn (Europe PMC, lọc giấy phép CC BY, CC0, CC BY-SA) và kho Wikimedia Commons.

| Dùng cho | Ảnh | Nguồn | Giấy phép |
|---|---|---|---|
| Mục "Trên nái": sảy thai, thai chết lưu, thai khô ở trại nhiễm M. suis cùng PCV3 | [Hình 1 của bài báo](https://pmc.ncbi.nlm.nih.gov/articles/PMC11736365/) | Ngo T.N.T., Nguyen N.M. và cộng sự, Veterinary World 2024, doi 10.14202/vetworld.2024.2477-2487 (trại ở Việt Nam) | CC BY 4.0 |

Chưa tìm được ảnh được phép dùng cho các dấu hiệu chính: da nhợt, vàng da, tím rìa tai, nước tiểu sẫm. Bài báo về bệnh này phần lớn chỉ có ảnh xét nghiệm, không có ảnh con vật. Các vùng đó để "Chưa có ảnh ca thật" cho tới khi có ảnh trại.
