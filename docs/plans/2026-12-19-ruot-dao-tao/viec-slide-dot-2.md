# Slide đào tạo đợt 2: làm 53 bài còn lại theo kiểu đã chốt

Anh chốt kiểu slide bản máy tính ngày 20/12 (nhánh `codex/slide-dao-tao`, commit `31ddb292`). Đợt này giữ nguyên khung, chỉ thêm bài. Trạng thái: CHỜ ANH DUYỆT. Chưa giao.

## Phạm vi và giới hạn

- Làm tiếp trên nhánh `codex/slide-dao-tao`, chỉ sửa trong `dao-tao/slide/`, chỉ push nhánh đó, không force push, không deploy.
- Bản máy tính 1.280 đến 1.920 px. Điện thoại để sau.
- **Không sửa, không thêm, không bớt chữ chuyên môn và con số.** Chép từ bài nguồn. Nguồn thiếu thì để trống và ghi vào `BAN-GIAO.md`, không tự viết.
- Dòng nào bài nguồn ghi "chờ sếp chốt", "chờ duyệt", hoặc ghi hai số lệch nhau: giữ cả hai, bật `cho_duyet: true`.
- **Không đưa giá, combo, quà tặng vào mã nguồn** (kho công khai).
- Không ảnh AI. Không gọi mạng ngoài khi chạy.

## Việc 0. Cập nhật 3 bài mẫu

Chép nguyên văn nội dung trong `bo-sung-noi-dung-3-bai-mau.md` (D1 đến D4) vào N1, L01, SP05. Đưa ảnh ở phụ lục `viec-slide-sua-lan-2.md` vào `anh-that/L01/` cho mục "Trên nái", ghi `NGUON.md`, `benh_tich: true`, `duyet: false`.

## Việc 1. Dựng 53 bài

Nguồn chữ, đọc bằng `git show` từ nhánh `claude/project-thread-lu0258`, thư mục `docs/plans/2026-12-19-ruot-dao-tao/bai/`:

| Lô | Bài | File nguồn | Số bài |
|---|---|---|---:|
| 1 | N2, N3, N4 | `nen-N1-N4-va-K01-K04.md` | 3 |
| 2 | L02 đến L09 | `benh-lon-L02-L09.md` | 8 |
| 3 | L10 đến L16 | `benh-lon-L10-L16.md` | 7 |
| 4 | G01 đến G06 | `benh-ga-G01-G12.md` | 6 |
| 5 | G07 đến G12 | `benh-ga-G01-G12.md` | 6 |
| 6 | K01 đến K04 | `nen-N1-N4-va-K01-K04.md` | 4 |
| 7 | SP01 đến SP04, SP06 đến SP10 | `san-pham.md` | 9 |
| 8 | SP11 đến SP20 | `san-pham.md` | 10 |

Cách chia slide theo khuôn ở `plan.md` mục 5.1 (bài bệnh) và 5.2 (bài sản phẩm), giống cách đã chia L01 và SP05. Mỗi bài một file `du-lieu/<mã>.json`, **mỗi bài một commit**, hết một lô thì push và cập nhật `TIEN-DO.md`.

Riêng từng loại:

- **Bài bệnh gà** dùng hình vị trí con gà. Bài bệnh lợn dùng hình con lợn.
- **Phác đồ tiêm, thủ thuật** trong bài nguồn: vẫn đưa vào, bật `cho_duyet: true`, kèm dòng "Chuyển bác sĩ thú y của công ty".
- **Bài sản phẩm**: 12 sản phẩm đã có 3D và ảnh studio thì dùng từ `../3d/`. 8 sản phẩm chưa có ảnh thật (GENTADOX MAX, DOXY TYLO, MONOCOX, GANMAX PRO, Bio-Nano Growth, GLUCAN IMMUNO, AN THAI BỔ NÁI, SUPER BIO-100) hiện khung "Chưa có ảnh sản phẩm", không dùng mockup.
- **Máy tính liều** chỉ làm cho sản phẩm mà bài nguồn có bảng liều theo cân nặng rõ ràng trên nhãn. Liều chỉ có ở phác đồ hoặc đang lệch thì không làm máy tính.
- **Liên kết bệnh và sản phẩm** lấy đúng bảng ở `plan.md` mục 4 (vai T, H, M). Bản đồ ở trang khoá học hiện đủ, lọc được theo lợn, gà, nhóm sản phẩm.
- **Trang khoá học** xếp bài theo tầng ở `plan.md` mục 3: Nền tảng, Bệnh lợn, Bệnh gà, Vấn đề không do mầm bệnh, Sản phẩm.

## Việc 2. Câu hỏi

- Lấy câu hỏi có sẵn trong bài nguồn, chọn kiểu tương tác hợp với câu (6 kiểu đã có).
- Bài có dưới 7 câu: **không tự soạn thêm**. Vẫn chạy với số câu đang có và liệt kê mã bài trong `BAN-GIAO.md` để Đầu não soạn.
- Câu thuộc nội dung chờ duyệt thì không tính vào điểm qua bài.

## Việc 3. Ảnh ca thật

- Chỉ được tải các ảnh đã liệt kê ở `plan.md` mục 11 (kho Wikimedia Commons, giấy phép mở). Không tìm thêm nguồn khác.
- Mỗi ảnh: mở trang ảnh, chép tên tác giả và giấy phép vào `anh-that/<mã>/NGUON.md`, nén còn tối đa 1.600 px và dưới 300 KB, đặt `duyet: false`.
- Ảnh mổ khám đặt `benh_tich: true` để che mờ.
- Bài chưa có ảnh trong danh sách thì giữ "Chưa có ảnh ca thật".

## Tiêu chí nghiệm thu

- T1. Diff chỉ trong `dao-tao/slide/`.
- T2. Đủ 56 bài mở được từ trang khoá học, console không lỗi.
- T3. `doi-chieu.py` mở rộng cho cả 56 bài: mọi mẩu chữ chuyên môn và con số khớp bài nguồn.
- T4. Không có giá, combo, quà trong `du-lieu/`.
- T5. Mọi chỗ nguồn ghi chờ chốt đều có nhãn vàng.
- T6. Playwright qua toàn bộ slide ở 1.280 và 1.440 px: không tràn, không đè chữ.
- T7. Mỗi bài: 3/5 chưa qua, 4/5 qua (bài chưa đủ 5 câu thì ghi rõ).
- T8. Máy tính liều: mỗi sản phẩm có máy tính kiểm 3 ca so với bảng nhãn.
- T9. Liên kết bệnh và sản phẩm đúng bảng mục 4, bấm được cả hai chiều.
- T10. Ảnh ca thật: đủ 3 dòng chú thích, `anh-that.py` qua, không ảnh AI, không ảnh ngoài danh sách.
- T11. 0 request mạng ngoài.
- T12. `BAN-GIAO.md` có bảng 56 bài (số slide, số câu, số ảnh, chỗ thiếu) và tự chấm T1 đến T12.

## Cách làm để không đầy bộ nhớ

Làm từng lô theo bảng. Mỗi bài commit ngay. Hết lô thì chạy kiểm, push, ghi `TIEN-DO.md`, rồi mới sang lô sau. Hội thoại đầy thì mở hội thoại mới và đọc `TIEN-DO.md` để làm tiếp. Không in log dài, không mở ảnh lớn.
