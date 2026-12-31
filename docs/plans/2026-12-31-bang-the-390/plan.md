# Bảng dạng thẻ trên điện thoại (390)

Nền: 4323cf9d. Chỉ đổi giao diện dưới 1024px, không đổi số, cách tính, quyền. Không migration.

## Nguyên nhân
Ô của thẻ bị khoá cao 42px và cho phép xuống hàng theo cột, nên số nhảy sang cạnh nhãn và đè chữ bên cạnh. Hàng tiêu đề vẫn dính như bảng máy tính nên chồng lên nhau khi cuộn.

## Việc
1. `app/globals.css`: nhãn nằm trên số, ô tự cao, không dính, không cắt tên; ẩn tiêu đề không có nút vì ô nào cũng có nhãn.
2. `app/ui-kit.tsx`: bảng xếp hạng đánh dấu `data-hang`, số hạng và tên cùng dòng đầu thẻ.
3. `app/van-don-chi-tiet-card.tsx`: tên dài xuống dòng, không đè "Hoàn".
4. `app/center-view.tsx`: tên cửa hàng hiện đủ, nhãn mục tiêu xuống dòng khi thiếu chỗ.
5. `app/tg/tg.css`: dòng nhỏ trong ô số không tràn khỏi ô; nhãn chú thích xuống dòng.

## Kiểm
Mở mọi trang và tab ở 390, dò chữ đè nhau và chữ tràn khung: phải bằng 0. Máy tính 1440 giữ nguyên.

## Quay lại
Đổi về bản 4323cf9d.
