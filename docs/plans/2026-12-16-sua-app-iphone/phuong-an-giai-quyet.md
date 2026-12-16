# Đề xuất phương án giải quyết (Đầu não, 16/12/2026 tối)

Anh 16/12 21h32: "dồn vào plan mới, sau đó đề xuất phương án giải quyết vào file mới cho t". Việc phải sửa nằm ở `plan-lan-2.md` (S6 tới S13). File này chỉ nói NÊN GIẢI QUYẾT THẾ NÀO. Chưa làm gì khi anh chưa chọn.

## 1. Nhìn chung: 60 lỗi nhưng chỉ có 4 gốc
| Gốc | Sinh ra những lỗi nào | Tỉ lệ ước chừng |
|---|---|---|
| G1. Số ảo viết cứng riêng từng màn | Số các màn không khớp, báo cáo tháng lệch, trang hãng cùng một bộ số, một đơn hai số tiền, KPI hai số, hai danh tính, màn "Không tải được" | khoảng một nửa |
| G2. Mỗi màn tự vẽ hàng, tự viết tiền, tự cắt tên | Kẻ hàng không đều, tên bị cắt, tiền chỗ gọn chỗ không, làm tròn sai, bảng còn cuộn ngang | khoảng một phần ba |
| G3. Phần máy chủ chưa lên web | Gõ số không ra gợi ý khách (S8), bấm cuộc gọi chưa ra danh sách, thẻ thông báo chưa có nút | ít lỗi nhưng chặn việc dùng thật |
| G4. Chưa thử trên iPhone thật, tài khoản thật | 8 dòng "không kiểm được": thông báo đẩy, hẹn gọi lại, quyền 5 cấp, tốc độ | chưa biết đạt hay không |

Sửa từng lỗi một thì lần nộp sau lại lệch chỗ khác. Em đề xuất sửa theo gốc.

## 2. Phương án cho từng gốc

### G1. Một bộ số ảo duy nhất
- Cách A (em đề xuất): app ở chế độ Demo KHÔNG tự chứa số nữa mà gọi thẳng web ở chế độ số ảo. Web đã có sẵn bộ số ảo đầy đủ (`lib/demo/`, trang /xem-thu), mọi con số tính từ cùng một danh sách đơn và người ảo nên tự khớp nhau. Lợi: sửa một lần, số ảo của app và web giống nhau, sau này thêm màn mới không phải viết số ảo. Mất: Demo cần mạng; cần một lần Tổ web tổng mở đường số ảo cho app (đọc thôi, không đụng dữ liệu thật).
- Cách B: giữ số ảo trong app nhưng viết lại thành một danh sách đơn ảo gốc, mọi màn tính từ đó. Lợi: Demo chạy không cần mạng (Apple duyệt app dễ hơn). Mất: bên ngoài phải viết lại phần tính ở app, vẫn có thể lệch với web.
- Cả hai cách đều thêm một bài kiểm tự động: tổng phải bằng cộng các phần, phần trăm cộng đủ 100, số ở thẻ bằng số dòng danh sách. Nộp bài mà bài kiểm này đỏ thì không nhận.

### G2. Bộ linh kiện dùng chung trong app
Bên ngoài làm 4 linh kiện, rồi thay vào mọi màn:
- Hàng bảng: đường kẻ xanh + hàng lẻ xanh mờ, chạy suốt hàng.
- Tên người: mã NV nhỏ + tên, không có cột số thứ tự (S14), không bao giờ cắt "…", thiếu chỗ thì xuống dòng.
- Tiền: một hàm duy nhất. Từ 1 tỷ ghi "3,59 tỷ"; từ 1 triệu ghi "1,45 tr"; dưới 1 triệu ghi "488k" (anh chốt). Làm tròn đúng, không cắt bớt.
- Thẻ thông báo: theo S6.
Sau đó cấm màn nào tự viết kiểu riêng. Lợi: 18 lỗi nhẹ kiểu "bị cắt", "chưa gọn" hết cùng lúc và không quay lại.

### G3. Tách phần máy chủ, lên web trước
- Bên ngoài tách nhánh riêng chỉ có phần máy chủ. Đầu não và Tổ web tổng kiểm, nhất là phần quyền xem đơn và tìm khách, rồi PC lên web ngoài giờ báo cáo, có đường quay lại.
- Thứ tự lên: (1) tìm khách cho app, (2) lịch sử cuộc gọi theo nhân viên, (3) ghi cuộc gọi, (4) thẻ thông báo.
- Lên xong mới thử lại S7, S8 trên iPhone anh.

### G4. Kiểm trên máy thật
- Anh bấm "Cho phép" một lần khi Mac xin quyền Phản chiếu iPhone, tổ chỉ xem.
- Tạo 5 tài khoản thử trên web, mỗi cấp một cái (nhân viên, mentor, leader, giám đốc, chủ hệ thống), gắn vào người và số ảo, để thử quyền xem đơn. Việc này ghi dữ liệu thật (bảng tài khoản) nên em sẽ hỏi anh riêng trước khi làm.
- Đo tốc độ mở app bằng bản phát hành qua TestFlight, không đo bản thử.

## 3. Thứ tự làm, chia 3 đợt
| Đợt | Mục tiêu | Gồm | Ai làm |
|---|---|---|---|
| 1 | Dùng thật được | S13 tách nhánh máy chủ và lên web; S8 gợi ý khách; S7 bấm cuộc gọi; S4 chi tiết đơn; lỗi văng ra màn đăng nhập | Bên ngoài code; Đầu não + Tổ web tổng kiểm máy chủ; PC lên |
| 2 | Số đúng | G1 một bộ số ảo; S10 hai lỗi nặng; S9.2, S9.3 Vận đơn; S11 các số lệch | Bên ngoài (và Tổ web tổng nếu chọn cách A) |
| 3 | Đẹp, gọn | G2 bốn linh kiện; S6 thẻ thông báo; S9.1, S9.5, S9.6, S9.7; S12 lỗi nhẹ | Bên ngoài |

Mỗi đợt nộp một lần. Em cho cài lên iPhone anh, đi lại sổ nghiệm thu, báo anh Đạt hay Chưa đạt kèm ảnh. Đợt nào chưa Đạt hết thì trả lại, không nhận dồn sang đợt sau.

## 4. Việc cần anh quyết
1. ĐÃ CHỐT (anh 16/12 21h41 "a đi"): cách A, app ở chế độ Demo lấy số ảo từ web. Chi tiết ở `plan-lan-2.md` mục S15.
2. ĐÃ CHỐT (anh 16/12 21h35): tiền dưới 1 triệu viết "488k".
3. ĐÃ CHỐT (anh 16/12 21h35 "có"): được tạo 5 tài khoản thử theo cấp. Làm lúc phần máy chủ đợt 1 lên web: sao lưu bảng tài khoản trước, tài khoản đánh dấu số ảo (is_demo), mật khẩu cất ở C:\thp\bi-mat, không in ra đâu.
4. KPI tháng 12 từng người chưa chia trên web, nên cột KPI ở app bản thật sẽ trống tới khi chia.
5. Thẻ Sale, CSKH, Marketing ở Tổng quan có tô màu theo bộ phận không (anh hỏi 17h23, em chưa có câu trả lời).

## 5. Việc em tự làm, không cần anh
- Giữ sổ nghiệm thu, thêm dòng mỗi khi anh nhắn sửa, chấm lại sau mỗi lần nộp.
- Kiểm nhánh máy chủ trước khi cho PC lên.
- Báo anh một dòng mỗi khi tổ dùng Mac hay PC.
