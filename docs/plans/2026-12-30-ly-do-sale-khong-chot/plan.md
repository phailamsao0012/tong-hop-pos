# Lý do Sale không chốt

Nền: gói web mới nhất lúc làm (từ 2e5ebe4f trở đi, THP_TOI_GIAN=1). Người làm: Tổ web tổng. Trạng thái: CHỜ ANH DUYỆT.

## 1. Yêu cầu
- Anh Vũ 30/12/2026, kèm ảnh một báo cáo chia ghi chú thành các nhóm nguyên nhân: "ở sale không chốt được a muốn tổng hợp lý do được chứ nhỉ".

## 2. Hiện trạng
- Web chưa có mục này. Pancake không gửi trường "lý do hủy".
- Gần như mọi đơn Sale chưa chốt đều có ghi chú do Sale tự gõ (`raw_pos_orders.note`), thường viết tắt. Thẻ đơn chủ yếu ghi sản phẩm, số vật nuôi; chỉ vài thẻ nói về lý do, đa số là không gọi được.
- Đọc thử 300 ghi chú: xếp nhóm bằng tay được gần hết. Máy xếp bằng danh sách từ khoá trùng với đọc tay 86% trên chính 300 ghi chú đã dùng để chỉnh từ khoá; với ghi chú mới ước khoảng 80%, chưa đo.

## 3. Các nhóm lý do
Giá cao, thiếu tiền; Không liên hệ được; Tham khảo, chưa mua; Mua lẻ, nuôi ít; Lệch giá, ưu đãi so với quảng cáo; Hỏi người quyết định; Đã dùng loại khác, đã mua, đã khỏi; Đang hẹn; Trùng; Sai số, sai đối tượng; Khác; Chưa rõ.
- Mỗi đơn chỉ vào một nhóm. Ghi chú có hai lý do thì lấy theo thứ tự ưu tiên cố định.
- Đơn không nhận ra lý do nằm ở "Chưa rõ", luôn hiện ra, không giấu.

## 4. Cách làm
1. Hàm xếp nhóm ở `lib/`: bỏ dấu, nhận chữ viết tắt, trả một nhóm. Danh sách từ khoá lấy từ bản đã thử trên PC, soát sạch tên và số trước khi vào mã. Không gửi ghi chú cho AI bên ngoài, không tốn tiền.
2. Phạm vi đơn: đơn giao cho Sale, tạo trong kỳ đang chọn, hiện chưa chốt hoặc đã hủy khi chưa từng chốt. Đơn đã chốt rồi mới hủy không tính ở đây.
3. Trang Sale thêm tab "Lý do không chốt":
   - Thanh ngang theo nhóm, kèm số đơn và phần trăm, xếp từ nhiều xuống ít, một tông xanh của web.
   - So với kỳ trước: nhóm nào tăng, nhóm nào giảm.
   - Bảng từng Sale: số đơn không chốt, lý do nhiều nhất, số đơn từng nhóm.
   - Xem được theo Sale, theo team MKT, theo POS. Lọc POS và ngày như các trang khác.
4. Bấm một thanh hoặc một ô thì mở danh sách đơn của nhóm đó giữa màn, có ghi chú gốc để kiểm lại.
5. Xuất Excel đúng phần đang lọc.
6. Quyền xem như trang Sale hiện tại: ai xem được đơn nào thì chỉ đếm và chỉ đọc ghi chú của đơn đó.

## 5. Dữ liệu, chi phí, rủi ro
- Chỉ đọc. Không bảng mới, không ghi dữ liệu, không gọi thêm Pancake. Không đổi doanh thu, tỉ lệ chốt, KPI, lương.
- Máy xếp sai một phần. Trang ghi rõ "xếp tự động theo ghi chú". Dùng để nhìn xu hướng, chưa dùng để thưởng phạt.
- Ghi chú trống hoặc viết khó hiểu thì vào "Chưa rõ". Muốn chuẩn hơn, sau này cho Sale gắn thẻ lý do trên Pancake; việc này tách riêng.

## 6. Tiêu chí xong
- Test: từng nhóm, chữ viết tắt, có dấu và không dấu, ghi chú hai lý do, trống, quyền xem.
- Đo lại trên 200 ghi chú MỚI chưa dùng để chỉnh từ khoá: trùng với đọc tay từ 80%. Dưới mức đó thì báo Đầu não, chưa lên web.
- Tổng các nhóm bằng đúng số đơn không chốt trong cùng phạm vi.
- Trả kết quả dưới 1 giây với kỳ một tháng trên bản sao dữ liệu thật.
- Ảnh số ảo đủ bốn kỳ, khổ 1440 và 2000. Đủ typecheck, test, lint, build.

## 7. Thứ tự
1. Vẽ màn vào bản thử, gửi anh xem. 2. Dựng và đo. 3. Thẻ "PC lên <mã>".
- Quay lại: chạy bản trước, không có dữ liệu phải trả.

## 8. Kết quả
Chưa làm.
