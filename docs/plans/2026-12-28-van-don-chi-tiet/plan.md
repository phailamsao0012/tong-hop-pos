# Plan: bảng Vận đơn chi tiết theo từng người

Ngày viết: 28/12/2026. Người viết: Đầu não. Trạng thái: chờ anh Vũ duyệt.

## 1. Sếp cần gì
Tab Vận đơn trên web và app chi tiết như bảng tính sếp đang tự làm: theo khoảng ngày, chia theo bộ phận (Sale, CSKH) và từng POS,
mỗi dòng một nhân viên, có dòng tổng.

## 2. Hiện trạng
Web có đủ dữ liệu để ra mọi cột trong bảng của sếp. Không cần bảng mới, không thêm lượt gọi Pancake.

## 3. Sẽ làm
### Web (Tổ web tổng)
1. Bảng "Chi tiết theo người" ở trang Vận đơn, theo bộ lọc ngày và POS đang chọn, tách khối Sale và khối CSKH, có dòng tổng.
2. Ba nhóm cột, gập mở được để không phải kéo ngang:
   - Theo đơn: đơn chuyển đi, đã nhận, phần trăm đã nhận, đang giao, phần trăm đang xử lý và đang vận chuyển, hoàn, tỉ lệ hoàn.
   - Theo tiền: cùng bộ cột trên tính bằng giá trị đơn.
   - Từ lên đơn tới chuyển đi: đơn đã lên, giá trị đã lên, đơn đã chuyển đi, tỉ lệ chuyển đi theo đơn và theo giá trị.
3. Bấm số nào ra danh sách đơn của số đó, giữ nguyên bộ lọc. Xuất được ra tệp bảng tính.
### App (Tổ app iOS, sau khi web có đường API)
4. Cùng số, hiện dạng thẻ từng người, bấm vào mở đủ cột.

## 4. Cách tính đã chọn
- Tên cột theo quy tắc gọi tên Vận đơn của web; dưới mỗi tên có dòng nhỏ ghi tên trong bảng của sếp để sếp dễ đối chiếu.
- Tỉ lệ chuyển đi theo giá trị tính trên cùng một nhóm đơn với tỉ lệ theo đơn, nên không vượt 100%.
- Đơn đã lên rồi hủy vẫn tính vào số đã lên; hoàn và hủy xem ở cột riêng.
- Tô đỏ: tỉ lệ hoàn theo mốc web đang dùng. Phần trăm đã nhận chưa tô đỏ cho tới khi sếp cho mốc.
- Chỉ tính người có hậu tố MKT, CSKH, SALE. Không cộng Sale với CSKH.

## 5. Chi phí và rủi ro
- Không migration, Cloudflare 0 đồng, công sức web khoảng một buổi.
- Rủi ro: số trên web có thể lệch bảng của sếp ở vài cột do cách tính khác (mục 4). Trước khi lên, PC so một POS trong một khoảng
  ngày với bảng của sếp (chỉ đọc) và ghi rõ cột nào lệch, vì sao. Chưa so thì không nói "khớp".

## 6. Cách kiểm và tiêu chí xong
- Bài kiểm cho hàm tính từng cột và dòng tổng. Không kéo ngang ở 1280 và 2560. Đủ bốn lệnh typecheck, test, lint, build.
- Hình bản thử số ảo gửi anh. Lên web thật chờ anh bấm thẻ.

## 7. Thứ tự
Web trước, app sau. Xếp sau bản thử Lương và thời gian chờ xác nhận.

## 8. Kết quả
- Phần web đã lên web thật tối 28/12/2026 (bản d7fed113).
- Phần làm tiếp nằm ở plan 2026-12-28-van-don-theo-cach-sep. Phần app do Tổ app iOS ghi.
