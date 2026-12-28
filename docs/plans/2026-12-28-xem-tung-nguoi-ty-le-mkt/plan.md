# Plan: xem số từng nhân viên, từng team trên app; tỉ lệ đơn CSKH từ MKT trên web và app

Ngày viết: 28/12/2026. Người viết: Đầu não. Trạng thái: chờ anh Vũ duyệt.

## 1. Anh cần gì
- Trên app, muốn xem số của một nhân viên hoặc một team thì hiện không có cách xem.
- Muốn xem tỉ lệ MKT trong CSKH: doanh thu, số đơn, sản phẩm; theo từng cá nhân, từng team, cả bộ phận; có ở cả web và app.

## 2. Hiện trạng (đọc mã nguồn, chưa đo số)
- Web đã có trang CSKH, tab "Tự ups & từ MKT": từng nhân viên có số đơn và doanh thu hai nguồn, bấm ra từng đơn. Thiếu: gộp theo team,
  phần trăm doanh thu từ MKT của từng người, tỉ lệ theo sản phẩm.
- App: Sale và CSKH bấm tên người thì mở được trang chi tiết, nhưng team chỉ lọc được qua bộ lọc. Ở MKT, bấm tên người hoặc team chỉ
  lọc ngầm phía sau phiếu đang mở nên nhìn như không ra gì. Vận đơn không có trang riêng một người. Không có ô tìm tên. App chưa có
  phần "từ MKT".

## 3. Sẽ làm
### Web (Tổ web tổng)
1. Trang "Tự ups & từ MKT" thêm nút chọn Người / Team / Cả bộ phận.
2. Thêm cột "% từ MKT" theo số đơn và theo doanh thu cho từng dòng.
3. Thêm bảng sản phẩm: mỗi sản phẩm bán bao nhiêu từ MKT, bao nhiêu tự ups. Quà tặng tách riêng, không tính vào doanh thu.
4. Bấm vào con số nào cũng ra danh sách đơn tính ra số đó, giữ nguyên bộ lọc.
5. Thêm đường API cho app, dùng chung hàm tính với web để hai nơi ra cùng một số.
6. Nếu thiếu, thêm đường API số của một người lên đơn ở Vận đơn.

### App (Tổ app iOS, bản 31)
1. MKT: bấm tên marketer mở trang số riêng của người đó; bấm team mở trang team.
2. Sale, CSKH: bấm tên team mở trang team (bảng nhân viên của team đó và số gộp).
3. Vận đơn: bấm tên người lên đơn mở trang riêng của người đó.
4. Mỗi tab bộ phận có ô "Tìm nhân viên hoặc team": gõ vài chữ ra danh sách, bấm vào mở đúng trang.
5. CSKH thêm khối "Từ MKT": phần trăm theo đơn, theo doanh thu, theo sản phẩm; xem theo người, team, cả bộ phận.

## 4. Hai chỗ đổi cách tính (cần anh đồng ý, vì con số đang hiện có thể đổi)
- a) Ngày: trang "Tự ups & từ MKT" đang mặc định theo ngày chốt, còn Tổng quan theo ngày tạo đơn (luật 27/11). Đề xuất: đổi mặc định
  của trang này sang ngày tạo đơn để hai nơi ra cùng tỉ lệ. Vẫn giữ nút chọn ngày chốt.
- b) Ô Marketer: trang đang tính mọi đơn có ghi Marketer, kể cả khi người trong ô đó không thuộc MKT. Đề xuất: chỉ tính "từ MKT" khi
  người đó có hậu tố MKT; còn lại tách thành dòng "Marketer không thuộc MKT". Tỉ lệ từ MKT đang hiện có thể giảm.

## 5. Không làm
- Không đổi quyền xem: ai đang thấy trang nào thì vẫn vậy. App chỉ hiện người và team mà tài khoản được xem.
- Không bảng mới, không migration, không gọi thêm Pancake, không cộng Sale với CSKH.
- Chưa làm chiều ngược (số về của MKT trùng khách đã mua trước đó). Cần thì làm đợt sau, tính ban đêm.

## 6. Chi phí và rủi ro
- D1: người và team dùng lại câu đang chạy, gần như không tăng. Bảng sản phẩm đọc thêm dòng hàng của các đơn trong kỳ; kỳ dài sẽ
  dùng số tính sẵn ban đêm. Không vượt phần có sẵn của gói.
- Rủi ro chính: mục 4 làm số đổi so với hôm qua. Sẽ ghi rõ dưới con số là tính theo ngày nào và phạm vi nào.
- App bản 31 cần Mac của anh để build và anh bấm thẻ mới lên TestFlight.

## 7. Cách kiểm và tiêu chí xong
- Web: so tỉ lệ ở trang này với khối CSKH ở Tổng quan cùng kỳ, phải bằng nhau. So số trong ngày của 2 nhân viên với Pancake.
- App: cùng kỳ, cùng người, số trên app bằng số trên web.
- Gửi anh hình bản thử bằng số ảo (web và app) trước khi lên web thật. Lên web thật và TestFlight đều chờ anh bấm thẻ.
- Đủ bốn lệnh typecheck, test, lint, build; có bài kiểm cho hàm tính mới và bản giả trong bộ số ảo.

## 8. Kết quả
(chưa làm)
