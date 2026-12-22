# Gộp ảnh Zalo: kết quả 22/12

Đã lên posmegatech.com lúc 10h33 22/12: `5ec2a0ad` (nhánh `claude/gop-anh-zalo`), thay bản `70eb8bcf`. Bot Zalo **vẫn tắt**, bật lại khi anh Vũ bảo. Ảnh dưới đây dùng số ảo.

## Trước / sau

![Trước 7 tin, sau 1 tin](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-17-gop-anh-zalo/anh/2212-truoc-sau.jpg)

- [Ảnh của sếp, đúng cỡ sẽ gửi](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-17-gop-anh-zalo/anh/2212-sep-1-anh.png) (1.080 × 9.410 điểm ảnh, 600 KB)
- [Ảnh của leader 3 team](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-17-gop-anh-zalo/anh/2212-leader-1-anh.png)

| Chỗ sửa | Trước | Sau |
| --- | --- | --- |
| Số tin mỗi người mỗi mốc | 3 đến 7 ảnh rời | 1 ảnh ghép, trang sếp ở trên, team ở dưới |
| Chữ kèm ảnh | Bản chữ dài | Đúng 1 dòng: "Báo cáo 17h · 16/10" |
| Danh bạ Zalo | Không biết đã gửi bao nhiêu tin | Thêm ô "Tin Zalo tháng này" và hạn mức 3.000 |
| Tới 2.700 tin | Không báo | Báo anh Vũ 1 tin trên app |
| Tới 2.950 tin | Gửi tiếp tới khi bị chặn | Chỉ còn gửi sếp, leader tạm dừng |
| Zalo báo hết hạn mức | Thử gửi lại liên tục (17/12: 91 lần) | Dừng hẳn, đầu tháng sau tự gửi lại |
| Ô số ở ảnh Vận đơn | Nhãn "(tháng)" xuống dòng, đè lên con số | Nhãn nằm 1 dòng |

Ô mới ở Giao việc › Danh bạ Zalo:

![Ô Tin Zalo tháng này](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-17-gop-anh-zalo/anh/2212-o-tin-zalo.jpg)

Số liệu, cách tính, người nhận và giờ gửi giữ nguyên. Không có migration.

## Lỗi tự tìm ra và đã sửa

Cách vẽ ban đầu dựng cả ảnh dài trong một lần, ảnh của sếp mất hơn 50 giây, trong lúc đó web đứng. Đã đổi sang vẽ từng phần rồi ghép điểm ảnh: còn 3,6 giây trên bản dựng thật, bằng thời gian vẽ các ảnh rời trước đây. Phần nào nhiều người cùng nhận thì chỉ vẽ một lần.

## Đã kiểm

| Phép kiểm | Kết quả |
| --- | --- |
| Bộ test của web tổng, 298 tệp | Đạt. Một ca đo giờ hỏng lúc máy chạy quá tải, chạy lại riêng thì đạt |
| Một người nhận 5 trang sếp + 2 team cùng mốc | Đúng 1 lần gửi, đủ 7 phần |
| Hết hạn mức | Không gọi Zalo nữa, sang tháng tự gửi lại |
| Bản dựng thật chạy trên cloud, số ảo | Ảnh ra đủ phần, tải lần hai 0,005 giây |
| Sau khi lên web thật | Trang đăng nhập 200, 5 phút đầu không lỗi mới, không gửi tin nào |

## Còn phải thử khi có hạn mức mới (từ 1/1)

1. Gửi thử 1 ảnh **chỉ tới anh Vũ**, xem trên điện thoại chữ có đọc được không.
2. Khó đọc thì đổi cài đặt `moiAnh` để chia 2 ảnh mỗi mốc, không phải sửa code.
3. Ước tính sau khi gộp vẫn khoảng 3.300 tin mỗi tháng, hơi quá 3.000. Khi tới 2.950 thì leader tạm dừng, sếp vẫn nhận đủ. Muốn leader nhận cả tháng thì bớt 1 mốc phụ của leader hoặc thêm bot thứ hai, lúc bật lại anh Vũ chọn.
