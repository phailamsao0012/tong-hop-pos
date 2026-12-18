# App iPhone: việc sửa lần 8 (18/12/2026)

Nền: nhánh `codex/ios-app-lan-7`, commit `1233a22d` (Build 19). Lần 7 đã kiểm đạt trên máy ảo và chế độ Demo, nhưng khi anh Vũ cài Build 19 từ TestFlight và dùng **số thật** thì lộ 2 lỗi dưới đây.
Nộp: nhánh mới `codex/ios-app-lan-8`, chỉ sửa trong `ios/`. Build số **20 trở lên**.

## G1. Mọi màn gọi `/api/app/*` hỏng khi máy chủ chưa có đường đó (nặng)

**Thấy gì:** tab Vận đơn hiện thẻ "Không tải được" ở mọi kỳ (Hôm nay, Tháng này…).

**Gốc:**
- App gọi `/api/app/van-don-s3` (`VanDonTabView.swift:173-180`) và chỉ lùi về 3 đường cũ khi lỗi là **404** (`VanDonTabView.swift:177`, `catch … where err.status == 404`).
- Máy chủ web không trả 404 cho đường lạ: nó trả **307 về `/login`** hoặc **trang HTML mã 200**. `URLSession` tự đi theo, app nhận HTML, `JSONDecoder` hỏng (`API.swift:136`), lỗi giải mã không phải 404 nên **đường dự phòng không bao giờ chạy**, chữ rơi về "Không tải được" (`Kit.swift:1020`).
- Cùng kiểu "chỉ lùi khi 404" còn ở khoảng 20 chỗ: `API.swift:646, 694, 772`, `StaffCallHistoryView.swift:134`, `ChatModels.swift:702`, `CskhViews.swift:1878`… Ví dụ hồ sơ khách `/api/app/khach-chi-tiet` (`API.swift:694`) sẽ hỏng y hệt.
- Kiểm lần 5–7 không bắt được vì chế độ Demo tự trả gói giả (`DemoMode.swift:224-225`), không bao giờ đi qua máy chủ.

**Phải sửa:**
1. Viết **một** hàm dùng chung quyết định "đường mới chưa có" và dùng nó ở **mọi** chỗ đang `where err.status == 404`. Coi là "chưa có" khi gặp bất kỳ điều nào:
   - mã 404;
   - mã 3xx, hoặc URL cuối cùng sau chuyển hướng khác đường đã gọi (bị đẩy về `/login`);
   - `Content-Type` trả về không phải `application/json`;
   - giải mã JSON hỏng trên một đường `/api/app/*` có khai đường dự phòng.
2. Không tự đi theo chuyển hướng cho các request API (đặt delegate chặn redirect), để phân biệt được 3xx.
3. Phân biệt rõ với **hết phiên**: nếu đường cũ cũng bị đẩy về `/login` hoặc trả 401 thì đưa người dùng về màn đăng nhập, không hiện "Không tải được".
4. Thẻ lỗi phải nói được lý do thật (chậm / không có quyền / hết phiên / máy chủ chưa hỗ trợ), không gom hết vào "Không tải được".

**Tự kiểm bắt buộc (ghi kết quả vào bàn giao):** dựng một máy chủ giả cục bộ và chạy app (không Demo) với 4 kiểu trả lời cho `/api/app/van-don-s3` và `/api/app/khach-chi-tiet`: (a) 404, (b) 307 về `/login`, (c) HTML mã 200, (d) JSON đúng. Ở (a)(b)(c) app phải gọi tiếp đường cũ và hiện được dữ liệu; ở (d) dùng dữ liệu mới. Nộp kèm ảnh 4 trường hợp cho tab Vận đơn và danh sách mọi chỗ đã đổi sang hàm dùng chung (file:dòng).

## G2. Chat 1-1 luôn hiện "Vừa mới truy cập" và chấm xanh (sai sự thật)

**Thấy gì:** mở chat với bất kỳ ai cũng thấy chấm xanh + "Vừa mới truy cập", kể cả người không hề mở app.

**Gốc:** chữ và chấm ghi cứng ở `ChatRoom.swift:596-603` (`headerSubtitle`, nhánh `else` cho mọi phòng 1-1), màu `0x34D399` cố định. Không đọc trường nào từ máy chủ. Máy chủ chat hiện cũng chưa trả trạng thái hoạt động.

**Phải sửa:**
1. Bỏ hẳn chữ và chấm ghi cứng. Khi không có dữ liệu trạng thái thật thì **ẩn** dòng phụ dưới tên (không hiện gì).
2. Chuẩn bị sẵn chỗ đọc dữ liệu thật: nếu thông tin phòng có trường `lastSeenAt` (ISO 8601) hoặc `online` (true/false) của người đối diện thì hiện:
   - `online == true` hoặc `lastSeenAt` trong 5 phút: chấm xanh + "Đang hoạt động";
   - còn lại: không chấm, "Truy cập X phút trước" / "X giờ trước" / "hôm qua" / ngày tháng;
   - thiếu cả 2 trường: ẩn.
3. Soát toàn app các chữ trạng thái ghi cứng tương tự (đang gõ, đã xem, đang hoạt động ở danh sách chat, nhóm) và liệt kê trong bàn giao: chỗ nào là dữ liệu thật, chỗ nào đã bỏ.

Phần máy chủ chat trả `lastSeenAt` do bên Megatech làm sau, không thuộc lần này.

## G3. 4 lỗi nhẹ ở số ảo còn lại từ lần kiểm 7

1. 2 giờ hẹn gọi lại trong Demo đã qua giờ máy: giờ hẹn phải luôn ở tương lai so với giờ máy.
2. Một khách Demo có hẹn mới trong hồ sơ nhưng không nằm trong danh sách Hẹn gọi lại.
3. Tin CSKH Demo đếm cả cuộc gọi của tài khoản chủ vào số cuộc của nhân viên.
4. Tổng MKT Demo lệch giữa 2 màn (hai con số khác nhau cho cùng một kỳ).

## Giữ nguyên

- Mọi mục đã đạt ở lần 7 (A1–A5, B1–B8, D1, D2, E, #1–#11, Q8) không được hỏng lại.
- C1 (Q1) và C2 (S15) vẫn chưa làm, chờ duyệt.
- Ảnh bàn giao: bản Release thật, nguyên màn, ghi rõ Debug/Release.
