# Web đào tạo: đã gắn 56 bài học (21/12)

Bản kiểm: nhánh `codex/dao-tao-bai-hoc`, commit `b359d552`. Ảnh dưới đây chụp trên bản dựng thử, số liệu ảo, màn 1.440 px.

## Trước và sau

| | Trước (bản b4fcd7f2) | Sau (bản b359d552) |
|---|---|---|
| Nội dung học | Chỉ có bảng chữ lấy từ sheet | 56 bài dạng slide: 4 bài nền, 20 sản phẩm, 16 bệnh lợn, 12 bệnh gà, 4 bài kỹ năng |
| Ảnh ca bệnh | Không có | 32 ảnh ca thật ở 15 bài, có ghi nguồn và giấy phép |
| Sản phẩm | Ảnh trong sheet, phần lớn vỡ | Ảnh studio 3 góc, 12 sản phẩm xoay được 3D |
| Câu hỏi sau bài | Không có | 54 bài có 5 câu chọn đáp án, đúng 4 trên 5 là qua, làm lại không giới hạn |
| Chấm điểm | Không có | Chấm ở máy chủ, đáp án không gửi về máy học viên |
| Tiến độ | Theo ngày | Thêm theo từng bài, mở lại đúng slide đang xem |
| Quản lý | Tiến độ theo ngày, điểm thi | Thêm cột "Bài đã qua", danh sách bài nhiều người chưa qua, tải CSV |

## Hình

Trang Ngày 1 có khung "Bài học":

![Ngày 1](anh-gan-web-2112/01-ngay-1.png)

Bài bệnh lợn, có ảnh ca thật:

![Tai xanh](anh-gan-web-2112/07-bai-benh.png)

Bài bệnh gà:

![Bệnh gà](anh-gan-web-2112/08-bai-ga.png)

Bài sản phẩm, đang ở chế độ xoay 3D:

![Sản phẩm 3D](anh-gan-web-2112/06-3d.png)

Câu hỏi sau bài:

![Câu hỏi](anh-gan-web-2112/03-cau-hoi.png)

Phản hồi sau mỗi câu:

![Phản hồi](anh-gan-web-2112/04-phan-hoi.png)

Kết quả, kèm nút xem lại đúng slide của câu sai:

![Kết quả](anh-gan-web-2112/05-ket-qua.png)

Bảng Quản lý:

![Quản lý](anh-gan-web-2112/09-quan-ly.png)

## Đã kiểm gì

| Hạng mục | Kết quả |
|---|---|
| Kiểm tự động của bản (vitest) | 20 trên 20 đạt |
| 25 phép thử máy chủ (đăng nhập, khoá theo ngày, chấm điểm, làm lại, quản lý, xoá dữ liệu thử) | 25 đạt |
| 244 câu hỏi sửa và thêm so với file giao | Khớp từng chữ, vị trí đáp án đúng chia đều 4 ô |
| 54 bộ đáp án | Chọn đúng hết thì máy chủ chấm 5 trên 5 ở cả 54 bài |
| 32 ảnh ca thật | Hiện đủ 32 |
| Thi bằng chuột tới màn kết quả | Đạt |
| Xoay 3D | Tải được mô hình |
| Lỗi trang, tràn ngang, gọi ra ngoài | Không có |

## Còn yếu, chưa sửa trong đợt này

1. Mọi nội dung chuyên môn còn nhãn "Chờ duyệt chuyên môn" cho tới khi sếp duyệt. Vì vậy chưa bắt buộc qua bài mới mở ngày sau.
2. Bài "Con vật khoẻ trông thế nào" và bài GENTADOX MAX chưa có bài kiểm tra (nội dung chưa chốt).
3. 8 sản phẩm chưa có ảnh thật nên thẻ bài dùng hình minh hoạ chung. Slide mở đầu bài Mycos còn ô "Chưa có ảnh ca thật", chờ ảnh trại.
4. Chưa có bản cho điện thoại.
5. Việc nhỏ cho bên làm: lệnh `pnpm typecheck` báo thiếu kiểu `vite/client` trên máy cài sạch.
