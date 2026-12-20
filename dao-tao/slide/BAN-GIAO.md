# Bàn giao slide đào tạo Thú y Megatech · Đợt 1

Nhánh `codex/slide-dao-tao` tách từ `6e8c2400`. Nguồn đề bài và nội dung là `de483104` trên nhánh `claude/project-thread-lu0258`.

| Bài | Nội dung | Slide | Ngân hàng câu |
|---|---|---:|---:|
| N1 | Con vật khoẻ trông thế nào | 12 | 5 |
| L01 | Mycos | 16 | 7 |
| SP05 | OXYTETRA 50 | 10 | 5 |

## Mở và kiểm

Tại gốc repo, chạy `python3 -m http.server 8019 --bind 127.0.0.1` rồi mở `http://127.0.0.1:8019/dao-tao/slide/`. Trình chiếu dùng HTML, CSS và JavaScript thuần. Phông hệ thống, SVG trong `hinh/`, tài nguyên sản phẩm dùng từ `../3d/`. Model-viewer 4.0.0 và trình giải mã Draco glTF đi kèm Three.js 0.169.0 nằm trong `khung/thu-vien/` cùng giấy phép. Trình duyệt chỉ tải mô hình và bộ giải mã sau khi bấm “Xoay 3D”.

- `python3 dao-tao/slide/kiem/doi-chieu.py` kiểm nội dung và công thức so với bản nguồn Git. Checkout cần có commit nguồn `de483104` từ nhánh bàn giao.
- `node dao-tao/slide/kiem/trinh-duyet.cjs` chạy Playwright với Chrome đã có. Khi cài Playwright ngoài repo, đặt `PLAYWRIGHT_PATH` thành đường dẫn thư mục gói `playwright`. Có thể đổi URL kiểm bằng `SLIDE_URL`, giữ dấu gạch chéo cuối đường dẫn.
- Tiến độ và trạng thái qua bài lưu theo mã bài trong localStorage. Khung vẫn đọc được khi trình duyệt chặn lưu. Chrome kiểm ở 360 và 1.280 px, gồm tương tác cảm ứng mô phỏng và phím.

## Khuôn JSON

Mỗi file `du-lieu/<ma>.json` là một bài. Chữ chuyên môn, lựa chọn và phản hồi lấy từ nguồn được giao. `phut` là thời lượng ước tính. Trường số dùng tính toán và chấm điểm phải đối chiếu với chữ nguồn khi sửa.

| Trường gốc | Kiểu và ý nghĩa |
|---|---|
| `ma`, `ten` | Chuỗi mã bài và tiêu đề hiển thị. |
| `loai` | `nen`, `benh` hoặc `san-pham`. |
| `phut`, `nhom_mau` | Số phút và màu nhóm. Màu bệnh có các giá trị `mau`, `tieu-hoa`, `ho-hap`, `virus`, `da`. |
| `slide`, `cau_hoi` | Hai mảng đối tượng theo bảng bên dưới. Bài có kiểm tra thì kết thúc bằng slide `kiem-tra`. |
| `lien_ket` | Tuỳ chọn, mảng `{ma, vai}` cho bản đồ. Vai trò nguồn gồm `T` thuốc theo nhãn, `H` hỗ trợ hồi phục, `M` xử lý môi trường. Đợt 1 hiện liên kết `L01` ↔ `SP05` có vai `T`. |
| `media` | Bài có hình sản phẩm dùng `{mo_hinh, anh: [{ten, tep, orbit}]}`. `orbit` là góc camera tương ứng mỗi ảnh. Dùng đường dẫn tương đối cùng máy chủ. |
| `tinh_lieu` | Bài có máy tính dùng `{moc_kg, goi_g, ngay: [số], nhom: [{ten, gam: [thấp, cao]}]}`. `gam` theo mốc kg, `goi_g` là khối lượng một gói. |

Mọi slide có `kieu`, `tieu_de`. `cho_duyet: true` bật nhãn vàng ngay trên slide. `dong` là mảng chuỗi với nội dung thông thường, trừ các hàng bảng được ghi rõ.

| `slide[].kieu` | Trường theo linh kiện |
|---|---|
| `noi-dung` | `dong` |
| `bang-quan-sat` | `cot: [chuỗi]`, `dong: [[chuỗi]]`. |
| `tinh-huong` | `tin_khach`, `cau_hoi_mo`, `lua_chon: [chuỗi]`. Dùng để mở bài. |
| `ten-goi` | `thuong_goi: [chuỗi]`, `quoc_te`, `viet_tat`, `tac_nhan`. |
| `cac-phan`, `duong-lay` | `phan: [{ten, dong, cau_hoi?}]`. Giá trị `ten` dùng trên nút phần. |
| `dau-hieu-theo-vung` | `con: lon hoặc ga`, `vung: [{ma, the, mo_ta}]`, `the: [{ten, mo_ta}]`. Mã vùng gồm `tai`, `mat`, `da`, `ho-hap`, `tieu-hoa`, `chan`, `sinh-san`. |
| `khach-noi` | `dong: [{noi, nghia}]`. |
| `so-sanh` | `benh: [{ten, giong, khac, voi?: [{ma, ten}]}]`. |
| `huong-xu-ly` | `dong`, `san_pham?: [{ma, ten, vai?, cho_duyet?}]`. Cùng kiểu này có thể liên kết ngược sang bài bệnh. |
| `den-do` | `dau_hieu: [chuỗi]`. |
| `tom-tat`, `xem-san-pham`, `tinh-lieu` | `dong`. Hai kiểu cuối dùng thêm `media` hoặc `tinh_lieu` ở cấp bài. |
| `bang-lieu` | `phan: [{ten, cot?, dong}]`. Có `cot` thì `dong` là hàng bảng, nếu không là mảng đoạn văn. |
| `kiem-tra` | Dùng mảng `cau_hoi` ở cấp bài. |

Mọi câu hỏi có `kieu`, `de`, `giai_thich`, `slide_lien_quan` (đánh số từ 1), có thể dùng `ngu_canh` và `cho_duyet: true`. Ở mỗi lượt rút 5 câu, ưu tiên câu chưa gặp khi làm lại. Kết quả qua bài ghi khi đúng từ 4 câu.

| `cau_hoi[].kieu` | Trường theo kiểu câu |
|---|---|
| `ghep-cap` | `cap: [[vế trái, vế phải]]`. Dùng được cho ghép nghĩa, lý do hoặc vị trí theo thứ tự có sẵn trong nguồn. |
| `bam-hinh` | `con: lon hoặc ga`, `dap_an: [mã vùng]`. |
| `tinh-huong`, `tim-loi` | `lua_chon: [chuỗi]`, `dap_an: [chỉ số từ 0]`, `nhieu?: true` để chọn nhiều. |
| `tinh-lieu` | `truong: [nhãn ô nhập]`, `dap_an: [số]` theo thứ tự các ô. |
| `dung-sai` | `dap_an: [0]` cho Đúng hoặc `[1]` cho Sai. |

Để thêm bài, đăng ký mã trong bộ đọc `khung/bai.js` và trang xem thử `khung/khoa-hoc.js`. Có thể dùng khung gà với cùng mã vùng khi có dữ liệu nguồn.

## Tự chấm S1–S14

| Mã | Kết quả | Bằng chứng |
|---|---|---|
| S1 | Đạt | Mọi tệp diff từ `6e8c2400` nằm dưới `dao-tao/slide/`. |
| S2 | Đạt | Playwright vào đủ 3 bài qua index, console không lỗi. |
| S3 | Đạt | 38/38 slide ở 360 px có `scrollWidth=360`. Đạt thêm ở 1.280 px. Thân slide tại 360 px tối đa 57 từ, khi không tính nhãn và nút giao diện. |
| S4 | Đạt | Script so 125 mẩu chữ với nguồn và kiểm số dùng trong công thức SP05. Soát phần an toàn, nồng độ, liều, ngày dùng và ngày ngưng. |
| S5 | Đạt | 11 slide và 5 câu hỏi nội dung N1 mang nhãn bản nháp. Slide thời lượng lệch ở SP05 có nhãn vàng và cả hai nội dung nguồn. |
| S6 | Đạt | Kiểm 5 ca ở hai nhóm đối tượng. Ví dụ 20 con × 50 kg cho khoảng 40–120 g/ngày, 2–4 gói cho 3 ngày và 2–6 gói cho 5 ngày. |
| S7 | Đạt | Playwright thao tác đủ 6 kiểu. N1 dùng 3 kiểu, L01 dùng 5 kiểu và SP05 dùng 4 kiểu. |
| S8 | Đạt cơ chế, thiếu câu nguồn ở 2 bài | 3/5 hiện chưa qua, 4/5 hiện đã qua, có giải thích và nút xem lại. L01 đổi tập câu. N1 và SP05 hiện đổi thứ tự vì chỉ có 5 câu. |
| S9 | Đạt | Link L01 ↔ SP05 trong bài và trên bản đồ bấm được. |
| S10 | Đạt | 315 request cục bộ, 0 request mạng ngoài, kể cả khi tải GLB và giải mã Draco. |
| S11 | Đạt | Kiểm phím mũi tên, focus, Enter trên vùng cơ thể, thao tác vuốt, khôi phục slide và chế độ giảm chuyển động. |
| S12 | Đạt | 3 SVG tự dựng có mô tả, 3 ảnh studio có sẵn và GLB của nhánh 3D. SVG hiển thị kèm “Hình minh hoạ”. |
| S13 | Đạt | `du -sh` là 1,8 MiB cho thư mục slide, dùng lại GLB bên ngoài thư mục. |
| S14 | Đạt | Khuôn JSON, câu hỏi và thiếu sót có trong file này. |

## Chỗ thiếu và câu hỏi để Đầu não chốt

1. N1 có 5 câu nguồn. SP05 ghi 5 yêu cầu làm câu hỏi, với câu tính liều dùng ca 20 lợn × 50 kg đã có ở L01 trong cùng plan. Các câu còn lại ghép từ chữ, số và đáp án có sẵn trong hai mục bài mẫu. N1 đổi câu thân nhiệt từ chọn một sang đúng/sai bằng nguyên câu trong bảng để đủ ba kiểu tương tác. Cần nguồn duyệt thêm ít nhất 2 câu cho mỗi bài để đạt ngân hàng 7–10 và đổi được tập câu khi làm lại.
2. `bai/san-pham.md` ghi trên nhãn điều trị **3–5 ngày**, còn kịch bản Sale Mycos ghi **7–10 ngày, nghỉ 1 tuần, trộn thêm 7–10 ngày**. Slide giữ nguyên cả hai với nhãn vàng. Máy tính dùng 3 và 5 ngày theo plan 6.2. Nội dung chờ chốt nằm ngoài câu hỏi chấm điểm.
3. Plan 6.2 đặt “chia 2 lần” trong hàng bê, lợn. Tóm tắt SP05 trong file bài đặt cụm này sau các nhóm loài. Cần chốt cụm đó có áp dụng cho gia cầm hay không. Slide liều giữ nguyên hai cách ghi ở hai mục nguồn, máy tính chỉ hiện tổng mỗi ngày.
4. Câu bấm hình L01 có niêm mạc mắt trong đáp án thể mạn, còn bảng dấu hiệu chỉ mô tả niêm mạc mắt ở thể cấp. Giữ đáp án nguồn và đoạn mô tả gốc. Cần thêm mô tả thể mạn ở mắt và dấu hiệu riêng ở chân nếu có.
5. Các liên kết so sánh sang L10, L11 và L12 có trang báo bài chưa có trong đợt 1. Ba bài này nằm ngoài phạm vi đợt mẫu.
