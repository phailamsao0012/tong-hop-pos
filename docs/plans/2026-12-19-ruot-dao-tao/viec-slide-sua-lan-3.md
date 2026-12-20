# Slide đào tạo: việc sửa lần 3 (trình bày 53 bài mới cho bằng bài mẫu)

Bản đang xét: `codex/slide-dao-tao` `3a5e94ff`. Nội dung và con số đã khớp nguồn. Đợt này **chỉ sửa cách trình bày**, không đổi một chữ chuyên môn hay con số nào. Giới hạn như cũ: chỉ sửa trong `dao-tao/slide/`, chỉ push nhánh đó. Trạng thái: CHỜ ANH DUYỆT.

## V1. Gỡ ghi chú nội bộ khỏi màn hình

Các ghi chú trong ngoặc vuông của bài nguồn như `[Kiến thức chung]`, `[Sheet Bệnh, dòng 8]`, `[Sheet SP]`, `[dòng 50]` không hiện trong tiêu đề, mục lục, thân slide, câu hỏi. Chuyển vào trường `nguon` của slide trong JSON (giữ để tra), giao diện không hiển thị. Nội dung nào có ghi chú `[Kiến thức chung]` thì vẫn bật nhãn vàng "Chờ duyệt chuyên môn" như hiện nay.

## V2. Gộp slide theo khuôn bài mẫu

Mỗi bài bệnh dựng lại theo đúng thứ tự và kiểu slide của L01, mỗi bài sản phẩm theo SP05:

| Phần trong bài nguồn | Kiểu slide dùng |
|---|---|
| Tên thường gọi, tên quốc tế, viết tắt, tác nhân | một slide `ten-goi` |
| Lứa tuổi, đường lây | `duong-lay` hoặc `cac-phan` |
| Dấu hiệu khách hay mô tả (lời khách) | `khach-noi` (khách nói, nghĩa là) |
| Triệu chứng theo thể | `cac-phan` chia theo thể, kèm ảnh ca thật |
| Dễ nhầm với | `so-sanh`, có liên kết sang bài kia |
| Hướng xử lý, sản phẩm liên quan | `huong-xu-ly`, có liên kết sản phẩm |
| Khi nào chuyển bác sĩ | `den-do` |
| Tóm tắt | `tom-tat` |

- Không còn slide chữ trơn dưới 12 chữ: gộp vào slide liền kề cùng chủ đề.
- Bài bệnh 10 đến 14 slide, bài sản phẩm 7 đến 10 slide. Slide chữ trơn (`noi-dung`) không quá 1/3 số slide của bài.
- Mỗi bài bệnh mở đầu bằng slide `tinh-huong` nếu bài nguồn có lời khách mô tả; lấy nguyên lời khách đó làm tình huống.

## V3. Hình bấm vùng cơ thể

Chỉ dùng `dau-hieu-theo-vung` khi tách được dấu hiệu theo từng vùng từ chính câu chữ của bài nguồn (tai, mắt, da, hô hấp, tiêu hoá, chân, sinh sản), mỗi vùng một ý ngắn, ít nhất 3 vùng. Không tách được thì dùng `cac-phan`. Không dồn cả đoạn vào một vùng, không để slide vùng trống.

## V4. Trang khoá học

Mỗi thẻ bài có hình đại diện: bài sản phẩm dùng ảnh studio, bài bệnh có ảnh ca thật không phải mổ khám thì dùng ảnh đó, còn lại dùng hình lợn hoặc gà theo màu nhóm. Thêm ô tìm bài theo tên và lọc theo nhóm.

## V5. Câu hỏi

Đầu não sẽ cấp file câu hỏi bổ sung riêng cho các bài chưa đủ 7 câu. Đợt này Codex chỉ cần: bài chưa đủ 5 câu chấm điểm thì hiện rõ "Bài này chưa có bài kiểm tra" thay cho nút Bắt đầu.

## V6. Ảnh ca thật không hiện (lỗi chặn)

31/32 ảnh ca thật đang **không hiện trên màn hình**: ảnh nằm ở slide kiểu `noi-dung` (Triệu chứng, Bệnh tích) nhưng `khung/bai.js` chỉ gọi `anhCaThat` cho vài kiểu slide (`clinicalViews`). Sửa: slide nào có mảng `anh` thì luôn dựng hai cột có ảnh, không phụ thuộc kiểu. Bộ kiểm Playwright phải thêm phép thử: mọi phần tử `anh[]` trong JSON đều có thẻ ảnh hiện thật trên slide tương ứng (ảnh mổ khám tính cả lớp che mờ).

## Tiêu chí

- U1. Diff chỉ trong `dao-tao/slide/`; `doi-chieu.py` vẫn qua cho 56 bài (chữ và số không đổi).
- U2. 0 chuỗi `[Kiến thức chung]`, `[Sheet`, `[dòng` hiện trên màn hình (Playwright quét chữ hiển thị của cả 56 bài).
- U3. Không slide `noi-dung` nào dưới 12 chữ; tỉ lệ `noi-dung` mỗi bài không quá 1/3.
- U4. Mọi slide vùng có ít nhất 3 vùng, mỗi vùng dưới 30 chữ.
- U5. Trang khoá học: 56 thẻ đều có hình, tìm và lọc chạy được.
- U6. Playwright 1.280 và 1.440 px không tràn, không đè chữ; 0 request ngoài; 0 lỗi console.
- U8. 32/32 ảnh ca thật hiện trên slide, có phép thử tự động.
- U7. `BAN-GIAO.md` cập nhật bảng 56 bài (số slide trước và sau, số slide từng kiểu), tự chấm U1 đến U8, kèm ảnh chụp 1.440 px của 6 bài: L05, L12, G08, SP01, N3, K02.

Làm theo 8 lô như đợt 2, mỗi bài một commit, hết lô thì kiểm, push, ghi `TIEN-DO.md`.
