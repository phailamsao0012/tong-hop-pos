# Việc web còn dở, gom một gói (29/12/2026)

Anh Vũ giao 17h21: "làm tiếp đi những việc chưa xong". Người làm: Tổ web tổng. Nền: ef8cd133.

## 1. Việc trong gói
1. Trang Lương: khung "Cần gán" ở đầu bảng, liệt kê người có đơn trong tháng mà chưa rõ văn phòng hoặc chưa có nhóm. Chủ hệ thống chọn ngay tại chỗ, lưu và hoàn tác như các ô khác.
2. Cài đặt > Cấu hình > Team & tài khoản > Sơ đồ quyền: dòng đầu gom các tài khoản có dấu nhắc (leader, mentor chưa gán team; chưa cấp POS; lệch bộ phận).
3. Sau khi web khởi động lại, trong phút đầu web tự tính sẵn báo cáo Marketing cho kỳ mặc định (tháng này, mọi POS) và tối đa hai kỳ chủ hệ thống hoặc giám đốc vừa xem trong 3 giờ. Đi qua lượt làm nóng đang có, cùng ngân sách và luồng.
4. Lúc đổi bản: nhật ký ghi giờ từng chặng; web vẫn trả lời trang trong lúc chờ việc nền xong.

Không migration, không ghi dữ liệu, không đổi số, cách tính hay quyền xem.

## 2. Vì sao lượt đổi bản 15h53 ngắt khoảng 70 giây
Các chặng nối tiếp nhau, mức tối đa đọc từ mã:

| Chặng | Tối đa | Trước đây người dùng có bị ngắt không |
|---|---|---|
| Web thấy tệp báo khởi động lại | 5 giây | Không |
| Chờ việc nền xong | 10 giây | Có |
| Đóng dữ liệu: luồng đọc 10 giây, luồng ghi 30 giây (chạy cùng lúc) | 30 giây | Có |
| Vòng lặp chạy lại chờ | 5 giây | Có |
| Mở dữ liệu, kiểm bảng, nạp mã | Không có mức trần, bảng đang bị khoá thì chờ | Có |

Cộng lại đủ giải thích 70 giây khi có câu ghi hoặc đồng bộ dài đang chạy lúc dừng. Đây là suy ra từ mã; nhật ký lượt 15h53 không ghi giờ từng chặng nên chưa xác nhận được chặng nào chậm.

### Số PC đọc từ nhật ký (thêm sau khi nộp gói)
- 15:52:58 dừng; 15:53:25 tiến trình mới bắt đầu; 15:54:07 trang đăng nhập trả lời. Tức khoảng 20 giây chờ bản cũ và 42 giây khởi động. Lần 15h37 cả quá trình chỉ 26 giây.
- Phần 20 giây: việc nền "đọc sẵn tên hãng" chạy 800 giây kể từ lúc web mở, kết thúc lúc 15:53:19. Nó bắt đầu sau lần đổi bản 15h37, nên lần đổi 15h53 rơi đúng lúc nó còn chạy.
- Phần 42 giây chưa rõ vì sao. Hai khả năng cần đo:
  - Nhật ký ghi của SQLite (tệp `-wal`) phình to vì có câu đọc dài và bị cắt luồng lúc dừng, bản mới phải đọc lại tệp này khi mở.
  - Nạp mã từ thư mục mới lần đầu chậm (ổ đĩa, phần mềm quét tệp).
- Gói này ghi giờ riêng cho "mở dữ liệu", "kiểm bảng", "nạp mã web", nên lần khởi động tới phân biệt được. Nhờ PC ghi thêm cỡ tệp `-wal` ngay trước khi đổi.

## 3. Đề xuất cho các lượt đổi bản sau
- A, đã làm trong gói này: ghi giờ từng chặng, vẫn trả lời trang trong lúc chờ việc nền (bớt tối đa 10 giây ngắt). Có tác dụng từ lượt đổi bản kế tiếp, vì lượt này còn dừng bằng mã cũ.
- B, cần sửa tệp chạy trên PC: vòng lặp chờ 1 giây thay vì 5 giây.
- C, cần đổi cách chạy trên PC: mở bản mới sẵn ở chế độ chờ, bản cũ nhả cổng là nhận ngay. Phải chặn hai bản cùng đồng bộ, nên chỉ làm khi số đo từ A cho thấy chặng mở máy chậm.
- D, chỉ sửa mã: việc nền đọc tên hãng tự dừng khi web bắt đầu tắt (lần sau đọc tiếp hoặc đọc lại), không giữ chân lượt đổi bản.
- Không cần sửa gì: đừng đổi bản khi web mới mở chưa tới 15 phút.
- Nên làm: A trước, đọc số đo ở lượt đổi bản sau, rồi mới chọn B, C hoặc D.

## 8. Kết quả
Code xong 29/12/2026, bản 44cd2821, lên web thật 19h25 cùng ngày (anh bấm thẻ). Quay lại ef8cd133.
- Cả bộ kiểm 2.007/2.007 bài đạt.
- Web số ảo, mở Marketing lần đầu sau khi khởi động lại: báo cáo chính từ 837 ms còn 7 đến 21 ms, thử 4 lần khởi động ở các giây khác nhau đều dùng được bản tính sẵn.
- Lúc thử phát hiện bản tính sẵn có khi nằm dưới khoá không ai dùng, vì nguồn team chưa được đọc khi chưa ai gọi API. Đã sửa, có bài kiểm.
- Khối chi phí và biểu đồ trên trang Marketing chưa nằm trong lượt làm nóng nên vẫn tính lúc mở.
- Khung "Cần gán": thử chọn văn phòng cho một người, người đó rời danh sách, hai người còn lại giữ nguyên.
- Hình: https://claude.ai/artifact/BKaRy61mLDDfmS1cRhYnUs

Chưa kiểm: thời gian trên số thật; giờ từng chặng khi đổi bản trên PC (có số từ nhật ký lượt mở của bản này, và lượt dừng ở lần đổi bản sau).

### Số PC đo ở lượt đổi 19h25
- Ngắt 18 giây (19:25:35 đến 19:25:53), lượt trước khoảng 70 giây. Tệp `-wal` trước khi đổi 18 MB.
- Mở dữ liệu 0,4 giây, kiểm bảng 0,4, nạp mã web 0,9. Các chặng này đều nhanh, nên 42 giây ở lượt 15h53 không lặp lại; nguyên nhân lần đó vẫn chưa rõ.
- Bản cũ còn mở thêm một vòng đồng bộ trong lúc dừng rồi bị cắt. Cách dừng chỉ tắt nhịp cron, chưa tắt hẹn giờ đồng bộ. Không mất đơn: mốc đọc chỉ lưu sau khi đơn đã ghi, vòng sau đọc tiếp từ mốc cũ.
- Đã sửa trên nhánh, có bài kiểm, chờ gói sau: hẹn giờ đồng bộ tắt ngay khi bắt đầu dừng.
- Chưa cần C (mở sẵn bản chờ). B và D để sau, xem thêm số đo của lượt đổi kế tiếp.

## Hai vòng đồng bộ chạy song song từ 19h05 29/12 (bản sửa 6cb4d2ae)
- Dấu hiệu: mỗi 5 phút có hai lần bắt đầu đồng bộ, lệch nhau khoảng 18 giây. Bắt đầu từ 19h05, tức trước khi đổi bản, nên không phải do đổi bản.
- Nguyên nhân: vòng chính hẹn 5 phút một lần, lượt gác (cron) coi vòng chính là hỏng sau 4 phút. Khi một vòng xong nhanh, lượt gác chạy thêm một vòng, rồi hai nhịp cứ thế giữ nhau.
- Sửa: lượt gác chỉ chen vào khi vòng chính trễ quá 7 phút. Kèm theo: web bắt đầu dừng thì tắt luôn hẹn giờ đồng bộ.
- Kiểm: tests/nhip-dong-bo.test.ts dựng lại đúng chuỗi vòng chậm rồi vòng nhanh. Ngưỡng cũ cho 23 đến 24 vòng một giờ, ngưỡng mới 12 đến 13.
- Không đổi số liệu, quyền xem, bảng dữ liệu. Quay lại: 44cd2821.
- Sau khi lên: một giờ phải có 12 lần bắt đầu đồng bộ, tính từ 10 phút sau lúc khởi động.
