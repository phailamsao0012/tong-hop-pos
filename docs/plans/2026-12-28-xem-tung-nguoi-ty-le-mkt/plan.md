# Plan: xem số từng nhân viên, từng team trên app; tỉ lệ đơn MKT do CSKH chốt trên web và app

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
Anh chốt 13h46 ngày 28/12: phần tỉ lệ đặt ở mục MKT (không đặt ở mục CSKH).

### Web (Tổ web tổng)
1. Trang Marketing thêm khối "Đơn MKT do CSKH chốt": trong đơn có nguồn từ một marketer, bao nhiêu phần trăm do CSKH bán, còn lại
   do Sale bán. Tính theo số đơn, theo doanh thu và theo sản phẩm.
2. Xem theo ba mức: từng marketer, từng team MKT, cả bộ phận MKT. Theo đúng POS và kỳ đang chọn của trang Marketing.
3. Bảng sản phẩm: mỗi sản phẩm của đơn nguồn MKT, bao nhiêu do CSKH bán. Quà tặng tách riêng, không tính vào doanh thu.
4. Bấm vào con số nào cũng ra danh sách đơn tính ra số đó, giữ nguyên bộ lọc.
5. Thêm đường API cho app, dùng chung hàm tính với web để hai nơi ra cùng một số.
6. Nếu thiếu, thêm đường API số của một người lên đơn ở Vận đơn.
7. Trang CSKH, tab "Tự ups & từ MKT" giữ nguyên, không đổi số.

### App (Tổ app iOS, bản 31)
1. MKT: bấm tên marketer mở trang số riêng của người đó; bấm team mở trang team.
2. Sale, CSKH: bấm tên team mở trang team (bảng nhân viên của team đó và số gộp).
3. Vận đơn: bấm tên người lên đơn mở trang riêng của người đó.
4. Mỗi tab bộ phận có ô "Tìm nhân viên hoặc team": gõ vài chữ ra danh sách, bấm vào mở đúng trang.
5. Tab MKT thêm khối "Đơn MKT do CSKH chốt" như web: theo marketer, team MKT, cả bộ phận; theo đơn, doanh thu, sản phẩm.

## 4. Cách tính (ghi rõ để anh soát)
- Đơn nguồn MKT: đơn có ghi Marketer và người đó thuộc MKT, đúng cách trang Marketing đang tính. Không đổi số nào đang có.
- "Do CSKH chốt": người bán của đơn là nhân viên CSKH (theo hồ sơ Pancake). Còn lại là do Sale chốt.
- Ngày: theo ngày tạo đơn như trang Marketing và Tổng quan.

## 5. Không làm
- Không đổi quyền xem: ai đang thấy trang nào thì vẫn vậy. App chỉ hiện người và team mà tài khoản được xem.
- Không bảng mới, không migration, không gọi thêm Pancake, không cộng Sale với CSKH.
- Chưa làm chiều ngược (số về của MKT trùng khách đã mua trước đó). Cần thì làm đợt sau, tính ban đêm.

## 6. Chi phí và rủi ro
- D1: người và team dùng lại câu đang chạy, gần như không tăng. Bảng sản phẩm đọc thêm dòng hàng của các đơn trong kỳ; kỳ dài sẽ
  dùng số tính sẵn ban đêm. Không vượt phần có sẵn của gói.
- Không đổi con số nào đang có; chỉ thêm khối mới. Dưới mỗi con số ghi rõ tính theo ngày nào và phạm vi nào.
- App bản 31 cần Mac của anh để build và anh bấm thẻ mới lên TestFlight.

## 7. Cách kiểm và tiêu chí xong
- Web: tổng đơn nguồn MKT của khối mới phải bằng số đơn của trang Marketing cùng kỳ. So số trong ngày của 2 marketer với Pancake.
- App: cùng kỳ, cùng người, số trên app bằng số trên web.
- Gửi anh hình bản thử bằng số ảo (web và app) trước khi lên web thật. Lên web thật và TestFlight đều chờ anh bấm thẻ.
- Đủ bốn lệnh typecheck, test, lint, build; có bài kiểm cho hàm tính mới và bản giả trong bộ số ảo.

## 8. Kết quả
(chưa làm)

## Kết quả phần Web (Tổ web tổng, 28/12/2026)
- Khối "Đơn MKT do CSKH chốt" ở trang Marketing, dưới Xếp hạng marketer: Từng marketer, Từng team, Sản phẩm. Bấm tên ra sản phẩm của người / team đó, bấm số ra từng đơn.
- Hàm tính `lib/reports/mkt-cskh-chot.ts`, đường `/api/reports/marketing/cskh` (web và app dùng chung). Danh sách đơn dùng lại `/api/reports/marketing/don` với bốn ô mới `chot`, `chotCskh`, `chotSale`, `chotKhac` và lọc `sp`.
- Khác plan một chỗ: người bán không thuộc Sale lẫn CSKH để riêng thành "người bán khác", không cộng vào Sale, để tổng bằng đúng số đơn chốt của trang Marketing.
- Khối không theo nút Sale / CSKH đầu trang (tỉ lệ cần đủ hai bên). Tài khoản chỉ được xem một bộ phận thì không thấy khối.
- Vận đơn: `/api/reports/van-don` đã trả sẵn từng người lên đơn (`sellers`), không thêm đường mới.
- Không migration, không đổi quyền, không gọi Pancake. Kỳ dài đọc bảng gọn như các báo cáo Marketing khác. Quay lại: bản ea717b5f.
