# Mẫu Ctrl K "Command palette" của UI Stacks (@nazmijavier)

Anh Vũ gửi ngày 04/12/2026: muốn làm tính năng tìm (Ctrl K) **giống cách chạy và giao diện** trong video này. Nguồn: bài Threads của @nazmijavier (Design Threads), video thứ 3 trong 4 video, thư viện uistacks.dev. Claude xem video trên Chrome của anh, chỉ xem, ghi lại bằng chữ. Không chép mã của họ.

Tài liệu này **bổ sung cho G6 trong `plan.md`**, không thay G6. Phần chức năng, quyền, che SĐT, `/api/search` vẫn theo G6. Ở đây chỉ ghi phần giao diện và cách chạy lấy theo video.

## 1. Video có gì (theo thứ tự)

1. Bảng tìm nổi giữa màn, nền tối (than ~#2a2a2a), bo góc lớn ~16px, viền mảnh sáng hơn nền 1 tông, bóng mềm.
2. Ô nhập trên cùng: icon kính lúp bên trái, chữ ~15px, bên phải là phím `esc` trong ô nhỏ bo góc.
3. **Đang gõ / đang tải:** kính lúp đổi thành **vòng xoay** (spinner). Dòng "Ask Stacks AI "invoice"" hiện ngay (không chờ). Bên dưới là **khung xương** (skeleton): 1 thanh tiêu đề ngắn + 4 dòng, mỗi dòng 1 chấm tròn + 1 thanh xám dài ngắn khác nhau.
4. **Có kết quả:** spinner trở lại kính lúp. Khung xương thay bằng kết quả thật, chia nhóm:
   - Dòng đầu luôn là **"✦ Ask Stacks AI "từ khoá""**: icon ✦ trong ô vuông nền tím nhạt, chữ đậm, từ khoá trong ngoặc kép màu xám; bên phải phím `Tab`. Có đường kẻ mảnh tách với phần dưới.
   - Nhóm **Suggested** (tiêu đề nhỏ xám): lệnh liên quan tới từ khoá, ví dụ "Go to invoices" (icon trang) và "Create invoice" (icon trang có dấu +). Bên phải mỗi lệnh là **phím tắt 2 chữ** trong 2 ô nhỏ: `G` `I`, `C` `I`.
   - Nhóm **Records**: bản ghi thật, mỗi dòng có **logo nhỏ của đối tượng** + "Mã · Tên · Số tiền", ví dụ "INV-2040 · Figma · $4,820.00".
5. Rê chuột / phím lên xuống: dòng đang chọn có **nền xám sáng hơn 1 tông, bo ~8px**, trượt theo con trỏ. Không có viền, không có màu nhấn.
6. **Chân bảng** cố định: `↑` `↓` Navigate · `↵` Open · `Tab` Ask Stacks AI … bên phải "Open anywhere `⌘` `K`". Mỗi phím là ô nhỏ bo góc nền xám, chữ mô tả xám.
7. Đóng: bảng mờ dần (fade) rồi mở lại với từ khoá mới ("figma"), lặp lại vòng spinner → khung xương → kết quả.

Tiêu đề video: "Search, suggestions and Ask AI in one panel" (tìm, gợi ý lệnh và hỏi AI trong một bảng).

## 2. So với G6 hiện tại: cái mới cần thêm

| Video | G6 đang ghi | Đề xuất |
|---|---|---|
| Dòng "Ask AI" luôn ở đầu, phím `Tab` | Không có. `Tab` đang dùng để đổi chip | Thêm dòng "✦ Hỏi AI "từ khoá"" ở đầu (chỉ hiện với người dùng được trang Hỏi AI, hiện là chủ hệ thống). `Tab` = hỏi AI. **Cần anh chốt** (câu hỏi 1, 2). |
| Spinner thay kính lúp khi đang tải | Không ghi | Thêm. |
| Khung xương 4 dòng khi chờ `/api/search` | Không ghi | Thêm; nhóm Trang/Lệnh (không gọi API) vẫn hiện ngay. |
| Nhóm "Suggested" lệnh theo từ khoá + phím tắt 2 chữ | Có nhóm "Lệnh" nhưng không có phím 2 chữ | Thêm phím tắt 2 chữ cho trang/lệnh. **Cần anh chốt** (câu hỏi 3). |
| Nhóm "Records" dòng "Mã · Tên · Tiền" có logo | Có nhóm Khách/Đơn | Giữ dữ liệu như G6 (SĐT chỉ 3 số cuối). Logo: đơn dùng logo POS/nguồn đơn nếu đã có trong web, khách dùng ô chữ viết tắt. |
| Chân bảng 4 cụm phím, có "Open anywhere ⌘K" | "↑↓ chọn · ↵ mở · Ctrl K đóng/mở" | Đổi thành: "↑ ↓ Chọn · ↵ Mở · Tab Hỏi AI" … phải: "Mở ở mọi trang Ctrl K" (Mac hiện ⌘ K). |
| Chip lọc (Tất cả · Trang · Khách…) | G6 có | Video **không có** chip. **Cần anh chốt** (câu hỏi 4). |
| Bảng nền tối kể cả khi web đang sáng | G6: theo giao diện sáng/tối của web | Giữ theo giao diện web (bản tối giống video). **Cần anh chốt** (câu hỏi 5). |

## 3. Giao diện chi tiết (để Codex làm)

- Kích thước: rộng 640px như G6; ô nhập cao ~52px; mỗi dòng cao ~40px; tiêu đề nhóm 11–12px xám, **không in hoa** (video viết "Suggested", "Records" chữ thường).
- Dòng Hỏi AI: ô icon 24px nền tím nhạt (bản sáng) / tím đậm mờ (bản tối), ✦ tím; "Hỏi AI" đậm; từ khoá xám trong ngoặc kép; phím `Tab` bên phải.
- Phím (`esc`, `Tab`, `G`, `↵`, `⌘`…): ô cao 20px, bo 5px, nền xám nhạt hơn nền bảng 1 tông, chữ 11px xám.
- Dòng chọn: nền đổi ~120ms, bo 8px, cách mép bảng 8px.
- Spinner: vòng 16px nét mảnh, cùng chỗ và cùng cỡ kính lúp để chữ không xê dịch.
- Khung xương: thanh xám bo tròn, nhấp nháy nhẹ (tắt khi `prefers-reduced-motion`).
- Mở/đóng: fade + phóng 0.96→1, 150–200ms ease-out (đúng G7).
- Dùng `components/ui/command.tsx` (cmdk) như G6, không thêm thư viện.

## 4. Câu hỏi cần anh Vũ chốt trước khi viết plan

1. Dòng **Hỏi AI** có làm không? Trang Hỏi AI hiện chỉ chủ hệ thống dùng được và **mỗi câu tốn tiền API**.
2. Nếu làm: bấm Tab/Enter ở dòng Hỏi AI thì (a) mở trang Hỏi AI, điền sẵn câu, anh tự bấm gửi; hay (b) gửi luôn và hiện câu trả lời ngay trong bảng?
3. Có làm **phím tắt 2 chữ** (ví dụ `G` `D` mở Vận đơn) không? Nếu có, anh muốn những trang/lệnh nào có phím.
4. Bỏ hàng chip lọc cho giống video, hay giữ chip như G6?
5. Bảng tìm luôn nền tối như video, hay đổi theo giao diện sáng/tối của web?
