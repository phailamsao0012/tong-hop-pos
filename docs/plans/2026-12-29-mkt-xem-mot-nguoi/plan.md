# Plan: trang Marketing xem theo một marketer, đưa khối "Đơn MKT do CSKH chốt" lên đầu

Ngày 29/12/2026. Anh Vũ hỏi 10h59 đến 11h04, chọn "Làm cả hai" lúc 11h07. Người làm: Tổ web tổng. Nền: ff6c8f62.

## 1. Anh cần gì
- Xem các số Marketing của riêng một người, không chỉ tới team.
- Thấy ngay phần đơn MKT do CSKH chốt, không phải kéo xuống cuối trang tìm.

## 2. Hiện trạng
- Bộ lọc ở Marketing > Tổng quan chỉ chọn tới team. Tên người trong danh sách chỉ để xem.
- Khối "Đơn MKT do CSKH chốt" (lên web 28/12) nằm gần cuối trang, dưới bảng Xếp hạng marketer.
- Trong khối: theo người, team, bộ phận đã có % theo đơn và theo doanh thu. Phần sản phẩm mới có % theo đơn.
- Khi đang lọc team, dòng tổng của khối vẫn ghi "Cả bộ phận MKT".

## 3. Sẽ làm
1. Bấm tên một marketer trong bộ lọc thì cả trang chỉ tính người đó. Lựa chọn nằm trên đường dẫn để gửi link được. Có viên "Đang xem: tên" và nút bỏ lọc.
2. Đưa khối "Đơn MKT do CSKH chốt" lên ngay dưới "Số chính Marketing".
3. Phần sản phẩm thêm % theo số lượng và % theo tiền.
4. Sửa chữ dòng tổng cho đúng phạm vi đang xem: một người, một team hay cả bộ phận.

## 4. Cách tính đã chọn
- Không đổi cách tính số nào. Xem một người là cùng phép tính của team, thu hẹp về đơn có Marketer là người đó.
- Leader, mentor chỉ chọn được người trong phạm vi của mình. Máy chủ kiểm, không chỉ ẩn trên giao diện.
- Sale và CSKH không cộng vào nhau. "Người bán khác" vẫn đứng riêng.
- Đợt này chỉ làm trên web.

## 5. Chi phí và rủi ro
Không migration, không gọi thêm Pancake. Lọc một người đọc ít dòng hơn lọc team nên không tăng đọc D1 đáng kể. Trang dài thêm ở phần đầu: kiểm không sinh thanh kéo ngang.

## 6. Cách kiểm và tiêu chí xong
- Bài kiểm: số của một người bằng đúng dòng của người đó trong bảng Xếp hạng marketer và trong khối; cộng mọi người của một team bằng số team.
- Tài khoản bị giới hạn team chọn người ngoài phạm vi thì bị chặn.
- % số lượng và % tiền của sản phẩm cộng đúng từ danh sách đơn khi bấm vào số.
- Bốn lệnh typecheck, test, lint, build đạt. Hình trước sau bằng số ảo.
- Lên web thật khi anh bấm thẻ ghi đúng mã bản.

## 7. Câu hỏi cho anh
Chữ "là số" anh dặn 28/12 có phải số điện thoại (số về) do CSKH nhận không? Chưa rõ nên đợt này chưa làm.

## 8. Kết quả
Lên web thật 12h16 ngày 29/12/2026, bản f89bbe7f (nền ff6c8f62). PC kiểm 15 phút đạt. Quay lại ff6c8f62.

- **Đã làm:** đủ bốn việc ở mục 3. Bấm tên trong ô Team là xem riêng người đó, giữ trên đường dẫn. Có nút "Xem cả team" và "Xem mọi người".
- **Hình trước sau (số ảo):** https://claude.ai/artifact/XjfPW91u7wwjPyEeaUJNNa
- **Khai báo gói:** không migration, không ghi hay xoá dữ liệu thật, không đổi cách tính, không đổi quyền xem.
- **Một chỗ hiện số khác trước:** khi lọc một marketer, dòng tổng phần Chi phí của bảng Xếp hạng marketer trước đây vẫn cộng cả team, nay chỉ tính người đó.

Kiểm:
- Cả bộ 1.988/1.988 đạt, thêm 3 bài mới (`tests/mkt-xem-mot-nguoi.test.ts`). Typecheck và build đạt.
- Số ảo: số đơn, doanh thu, phần CSKH chốt và chi phí khi xem một người bằng đúng dòng của người đó.
- Leader, mentor, nhân viên MKT gửi mã người ngoài phạm vi thì bị máy chủ từ chối.

Chưa kiểm đủ so với mục 6:
- % số lượng và % tiền của sản phẩm chưa so với danh sách đơn, vì hai cột này không bấm ra danh sách. Bài kiểm mới so được số đơn của từng sản phẩm.
- Chưa có bài riêng cộng mọi người của một team để so với số team. Đã có bài cộng mọi người và mọi team để so với tổng.
- Chưa mở thử màn hình bằng tài khoản leader. Chưa đo lượng đọc dữ liệu trên máy thật.

Khác plan hoặc cần nhớ:
- Khi xem một người, các chỗ chỉ có số cả bộ phận tạm ẩn: Top 1-2-3, Dự đoán & khuyến nghị, bảng Sale × MKT, mục "Team" ở phần Tách theo.
- Chi phí & ROAS và Tăng trưởng chưa lọc theo một người. Sang trang khác thì tự bỏ chọn.
- Người có hai tài khoản POS hiện hai nút, mỗi nút một tài khoản, như bảng Xếp hạng marketer.
- Câu hỏi ở mục 7 vẫn chờ anh.
