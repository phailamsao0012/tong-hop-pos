# Ghi chú khách: thôi hỏi lại Pancake mỗi sáng cho khách hỏi rồi vẫn thiếu (26/12/2026)

## 1. Mục tiêu
Mỗi sáng web dò khách "thiếu ghi chú" (số dòng ghi chú web giữ ít hơn số Pancake báo) trong 45 ngày và xếp hết vào hàng chờ, rồi gọi
`load_customer_notes` từng khách. Đo 26/12 (chỉ đọc): phần lớn các khách này hôm nào cũng bị hỏi lại mà không bao giờ đủ, và ở POS
lớn nhất các lượt hỏi thừa này dùng gần hết trần gọi mỗi giờ, nên ghi chú mới trong ngày phải chờ.
Mục tiêu: khách đã hỏi đủ mà vẫn thiếu thì thôi hỏi lại cho tới khi khách có ghi chú mới. Trần gọi còn lại dành cho ghi chú trong ngày.

## 2. Không được đổi
- Mọi con số trên web, cách đếm ghi chú, cuộc gọi, quyền xem.
- Bảng `customer_notes`, `pos_customers`: không thêm cột, không migration, không đổi khoá.
- Không thêm lượt gọi Pancake. Web vẫn không ghi gì lên Pancake.
- Khách có ghi chú mới vẫn được lấy đủ như hiện nay (đường lấy ghi chú mới không đổi).

## 3. Hiện trạng
- `lib/pancake/notes-pending.ts`, `enqueueNotesGaps`: mỗi ngày một lần cho từng POS, xếp vào hàng chờ mọi khách có ghi chú trong 45
  ngày mà `note_count` lớn hơn số dòng `customer_notes` của khách.
- `lib/pancake/customers-sync.ts`, `drainPendingNotes`: mỗi lượt rút tối đa 40 khách, gọi `load_customer_notes`, ghi ghi chú, rồi bỏ
  khách khỏi hàng chờ dù số dòng vẫn chưa đủ. Sáng hôm sau khách đó lại được xếp vào.
- Vì sao hỏi rồi vẫn thiếu (đo 26/12 trong database web, chưa so thẳng Pancake):
  - Một phần đã rõ: `customer_notes` khoá theo mã ghi chú, mà một khách có ở hai POS thì Pancake trả cùng ghi chú ở cả hai nơi. Dòng
    đứng tên POS nạp trước, POS kia đếm thiếu mãi. Ở hai POS nhỏ gần như mọi khách thiếu là loại này.
  - Phần còn lại (đa số ở POS lớn nhất) chưa rõ: khách đã có nhiều dòng nhưng vẫn ít hơn số Pancake báo, không có dòng nào nằm ở
    khách khác cùng số điện thoại. Cần chính câu trả lời của Pancake mới biết, nên bản này ghi log đếm lý do (mục 4C).

## 4. Thiết kế
### A. Ghi nhớ khách "hỏi rồi vẫn thiếu"
- `drainPendingNotes`: sau khi ghi ghi chú của các khách vừa lấy, đếm lại số dòng của từng khách (một câu, theo chỉ mục khách).
  - Đủ rồi: xoá dấu ghi nhớ của khách nếu có.
  - Vẫn thiếu, và Pancake đã trả tới ghi chú mới nhất của khách (giờ tạo lớn nhất trong câu trả lời không cũ hơn `last_note_at`):
    ghi nhớ `note_count|last_note_at` của khách. Hỏi lại lúc này cũng nhận đúng câu trả lời cũ.
  - Vẫn thiếu mà Pancake chưa trả tới ghi chú mới nhất (Pancake trả chậm): không ghi nhớ, hôm sau hỏi lại như hiện nay.
- Nơi lưu: `app_settings`, khoá mới `notes_gap_settled_v1`, dạng `{ pos: { mã khách: "note_count|last_note_at" } }`, đọc và ghi cùng
  chỗ với hàng chờ (`loadNotesPending`, `saveNotesPending`). Giá trị hỏng thì coi như trống, không làm đồng bộ dừng.

### B. Lượt dò mỗi sáng bỏ qua khách đã ghi nhớ
- `enqueueNotesGaps`: câu dò trả thêm `note_count`, `last_note_at`. Khách có dấu ghi nhớ trùng đúng hai giá trị này thì không xếp
  vào hàng chờ. Khách có ghi chú mới (hai giá trị đổi) thì xếp như thường.
- Dọn dấu: khách không còn trong kết quả dò (đã đủ, hoặc ra khỏi 45 ngày) thì xoá dấu. Kết quả chạm giới hạn 3.000 khách thì chưa dọn.

### C. Log đếm lý do (không in mã khách, mã ghi chú, nội dung)
Mỗi lượt rút có khách vẫn thiếu thì in một dòng cho POS: số khách vẫn thiếu, số khách được ghi nhớ, và tổng theo lý do tính từ chính
câu trả lời của Pancake: ghi chú đứng tên khách hoặc POS khác; ghi chú trùng mã trong câu trả lời; ghi chú không đọc được giờ tạo;
Pancake trả ít hơn số đã báo. Sau sáng đầu tiên chạy bản này, PC chép các dòng đó để biết phần "chưa rõ" ở mục 3 là gì.

## 5. Các bước
1. `notes-pending.ts`: thêm phần ghi nhớ vào trạng thái hàng chờ, đọc, ghi, bỏ qua và dọn ở lượt dò.
2. `customers-sync.ts`: `drainPendingNotes` đếm lại, ghi nhớ hoặc xoá dấu, in log lý do.
3. Test ở `tests/notes-pending.test.ts`.
4. Chạy đủ `typecheck`, `test`, `lint`, `build`; thử khói.
5. Xin anh Vũ cho lên. Sáng hôm sau PC đọc log: số khách bị hỏi lại, dòng lý do, số lượt chạm trần gọi so với hôm trước.

## 6. Kiểm thử
- Khách có ghi chú đứng tên POS khác: rút xong được ghi nhớ; hôm sau lượt dò không xếp lại; khách có ghi chú mới thì xếp lại.
- Pancake chưa trả tới ghi chú mới nhất: không ghi nhớ, hôm sau vẫn xếp lại.
- Khách đủ sau khi rút: không có dấu; dấu cũ bị xoá.
- Dọn dấu của khách không còn thiếu; không dọn khi kết quả dò chạm giới hạn.
- Lưu và đọc lại dấu qua `app_settings`; giá trị hỏng không làm hỏng hàng chờ.
- Các bài hiện có của hàng chờ vẫn đạt (số khách xếp, mỗi ngày một lần, giới hạn 3.000, chia thời gian).

## 7. Rủi ro và chi phí
- Bỏ sót ghi chú thật: chỉ ghi nhớ khi Pancake đã trả tới ghi chú mới nhất mà vẫn thiếu, tức hỏi lại cũng vậy. Khách có ghi chú mới
  vẫn đi đường lấy ghi chú mới như cũ. Sai thì xoá khoá `notes_gap_settled_v1` là web hỏi lại hết như trước.
- Đọc ghi D1: thêm một câu đếm theo chỉ mục cho mỗi lượt rút (tối đa 40 khách), vài câu tra theo khoá chính cho khách vẫn thiếu, và
  một dòng `app_settings` khi dấu đổi. Không đáng kể, web chạy trên PC nên không tốn tiền Cloudflare.
- Việc để sau, cần anh Vũ quyết: ghi chú của một khách có ở hai POS thì đếm cho POS nào. Hiện đếm cho POS nạp trước. Muốn đếm đủ ở
  từng POS phải đổi cách lưu (migration) và đụng số Cuộc gọi, nên làm plan riêng.
- Quay lại: đổi về bản trước; khoá mới không ai đọc nữa.

## 8. Kết quả
- Code: nhánh `claude/giu-nong-tinh-chung-ky-2612`, commit `e71fecb4` (phần sửa) và `6aee8ba8` (ghi câu đếm lý do vào danh sách
  ngoại lệ có lý do của bài kiểm "ghi chú đã xoá": câu này phải thấy cả dòng đã đánh dấu xoá và không tạo ra con số nào trên web).
  Đi chung một gói với bản tốc độ ở plan `2026-12-26-giu-nong-tinh-chung-ky`.
- Bài kiểm của hàng chờ (13 bài, có 2 bài mới của phần này) cùng bài kiểm "ghi chú đã xoá": 22/22 đạt. `typecheck`, `lint` sạch.
- Bộ kiểm trên bản cuối: 1.886 bài, 1.885 đạt. Bài còn lại là bài đo thời gian có sẵn, lúc đạt lúc trượt, không thuộc phần sửa
  (xem mục 8 của plan tốc độ).
- Thử khói gói đạt. Mở 10 trang trên máy chủ số ảo: không đổi chữ nào so với bản đang chạy.
- Lên web thật 00:20 ngày 27/12/2026 trong bản 6aee8ba8 (xem mục 8 của plan tốc độ). Sáng đầu tiên web hỏi cả tập khách thiếu một lần cuối và ghi dấu, từ sáng kế tiếp mới bớt lượt
  gọi. PC chép dòng log lý do và số lượt chạm trần gọi, ghi tiếp vào đây (chỉ con số kỹ thuật).
- Số đo 16h30 ngày 27/12 (sáng đầu tiên trên bản 6aee8ba8, Chủ nhật; PC chỉ đọc log và đếm khoá):
  - Ở cả 5 POS, mọi khách "hỏi đủ vẫn thiếu" trong log đều được ghi nhớ (hai số bằng nhau). Hàng chờ còn 2 khách ở một POS lớn,
    các POS khác 0.
  - Lý do thiếu chỉ thuộc bốn loại: ghi chú thuộc POS khác, thuộc khách khác cùng POS, đã xoá trên web, trùng mã (nhiều nhất). Bốn
    loại còn lại (Pancake chưa trả ghi chú mới nhất, không có mã, không đọc được giờ tạo, Pancake trả thiếu) đều 0.
  - Chưa có dòng "notes gap": đúng thiết kế. Dòng này chỉ in khi lượt dò bỏ qua được khách đã ghi nhớ, mà lượt dò sáng nay chạy
    trước khi có dấu nào. Dòng đầu tiên phải có ở lượt dò sáng 28/12.
  - Lượt gọi của một POS lớn từ 7h tới 16h30: 95 trên 108 lượt chạy ở đúng trần 100 lượt trong 60 phút, không lượt nào vượt, mỗi
    lượt chạy nhiều nhất 8 lượt gọi (cùng khung ngày 26/12: 86 trên 108). Các POS khác cao nhất 42. Hôm nay chưa bớt được vì là lượt
    hỏi cả tập lần cuối; có bớt hay không đo ở sáng 28/12.
- Mốc đo 10h50 ngày 28/12 (bản 6aee8ba8, PC chỉ đọc):
  - Dòng "notes gap" đã có ở lượt dò 7h sáng, mỗi POS đang dò một dòng (5 dòng); gần như toàn bộ khách đã ghi nhớ được bỏ qua,
    không hỏi lại. Một POS không có dòng vì không có khách nào đang chờ ghi chú.
  - Lượt gọi của POS lớn, khung 7h tới 10h50: 17 trên 40 lượt chạy ở trần 100 lượt trong 60 phút (cùng khung ngày 27/12: 27 trên 40,
    ngày 26/12: 23 trên 40), không lượt nào vượt, mỗi lượt nhiều nhất 8 lượt gọi. Tức là đã bớt.
  - Khách còn chờ ghi chú lúc đo: POS lớn còn rất ít, các POS khác bằng 0.
  - Không chạm điều kiện tự quay lại nào.
