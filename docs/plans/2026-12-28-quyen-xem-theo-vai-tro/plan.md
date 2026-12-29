# Plan: quyền xem theo vai trò (nhân viên chỉ thấy mình, leader và mentor thấy team)

Ngày viết: 28/12/2026. Người viết: Đầu não. Trạng thái: chờ anh Vũ duyệt.

## 1. Anh cần gì
App (và web) dùng theo phân quyền. Nhân viên chỉ xem được số của chính mình và chỉ có mục của bộ phận mình (CSKH, Sale hoặc MKT),
dữ liệu cũng chỉ vậy. Mentor, leader xem thêm người trong team. Đây là bước bắt buộc trước khi phát app cho nhân viên.

## 2. Luật mới
| Vai trò | Thấy mục nào | Thấy số của ai |
|---|---|---|
| Nhân viên | Một mục của bộ phận mình | Chỉ chính mình |
| Leader, Mentor | Mục của bộ phận mình | Mình và người trong team được gán |
| Giám đốc | Các trang được tick, như hiện nay | Như hiện nay |
| Chủ hệ thống | Tất cả | Tất cả |

- Tài khoản chưa nối với hồ sơ nhân sự, hoặc leader, mentor chưa được gán team: không thấy số nào, hiện dòng nhắc nhờ chủ hệ thống gán.
- Thêm bộ phận MKT cho tài khoản (hiện chỉ có Tất cả, Sale, CSKH).
- Đơn và khách: nhân viên chỉ thấy đơn, khách của mình; leader, mentor chỉ thấy của team mình (thay luật 16/12 cho leader xem cả bộ phận).
- Số điện thoại khách: nhân viên thấy dạng che, bấm Gọi mới lấy số.
- Máy chủ là nơi ép luật, cho mọi đường mà web và app gọi. App và web chỉ ẩn mục theo câu trả lời của máy chủ.
- Đường mới về sau mặc định đóng với nhân viên, phải ghi rõ mới mở.

## 3. Sẽ làm
### Web và máy chủ (Tổ web tổng)
1. Một hàm phạm vi dùng chung trong `lib/access.ts`: trả về "chính mình", "team" hoặc "tất cả" và bộ phận của tài khoản.
2. Mọi đường báo cáo, đơn, khách, nhân viên, KPI, Vận đơn, voucher, thông báo đi qua hàm này; tham số người hoặc team gửi lên
   ngoài phạm vi thì bị từ chối.
3. Bài kiểm tự động: với mỗi vai trò, gọi từng đường bằng số ảo và kiểm không lấy được số ngoài phạm vi. Thêm đường mới mà chưa
   khai phạm vi thì bài kiểm báo đỏ.
4. Trang Team & tài khoản: thêm lựa chọn bộ phận MKT, hiện rõ mỗi tài khoản đang thấy phạm vi nào.
5. Web cho nhân viên: chỉ còn mục của mình, mở ra là số của mình.

### App (Tổ app iOS, sau khi máy chủ xong)
1. Hỏi máy chủ phạm vi lúc đăng nhập và mỗi lần mở app; chỉ hiện tab, ô tìm, bảng xếp hạng trong phạm vi.
2. Nhân viên mở app là vào thẳng trang số của mình.

## 4. Không làm trong plan này
- Không đổi quyền của giám đốc và chủ hệ thống. Không đổi con số, cách tính.
- Chưa phát app cho nhân viên, chưa làm bản Android: có plan riêng sau khi phần này lên và kiểm xong.

## 5. Chi phí và rủi ro
- Không bảng mới, không migration, D1 không tăng. Công sức khoảng 3 đến 4 buổi cho máy chủ và web, thêm một buổi cho app.
- Rủi ro: leader, mentor đang quen thấy cả bộ phận sẽ thấy ít đi sau khi lên. Trước khi lên, PC đếm (chỉ đọc) các tài khoản
  đang có và phạm vi mới của từng tài khoản, gửi anh xem.

## 6. Cách kiểm và tiêu chí xong
- Bài kiểm ở mục 3.3 đạt cho mọi vai trò. Đủ bốn lệnh typecheck, test, lint, build.
- Gửi anh hình bản thử số ảo: cùng một trang nhìn bằng tài khoản nhân viên, leader, chủ hệ thống.
- Lên web thật và TestFlight đều chờ anh bấm thẻ.

## 7. Thứ tự
1. Đợt 1 (khoảng nửa buổi): đóng các đường chưa khai phạm vi với nhân viên.
2. Đợt 2: hàm phạm vi và toàn bộ đường báo cáo, đơn, khách. 3. Đợt 3: giao diện web và app.

## 8. Kết quả
- Đợt 1 đã lên web thật 17h16 ngày 28/12/2026 (bản 8583c66d, anh Vũ bấm thẻ 16h58). Mọi bước kiểm đạt, 0 lỗi 5xx trong 30 phút,
  không phải quay lại. Lúc lên chưa có tài khoản vai trò Nhân viên nào nên chưa ai bị đổi gì.
- Đợt 2, 3 và Top 1-2-3 đã lên web thật 08h17 ngày 29/12/2026 (bản 05559eec, anh Vũ bấm thẻ 07h43). PC kiểm 15 phút, 0 lỗi 5xx.
- Khác plan: leader, mentor giữ các trang đang được tick; số liệu trong trang vẫn theo phạm vi của tài khoản.
