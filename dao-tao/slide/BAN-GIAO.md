# Bàn giao slide đào tạo Thú y Megatech · Đợt 1

Nhánh `codex/slide-dao-tao` tách từ `6e8c2400`. Nguồn đề bài và nội dung là `de483104` trên nhánh `claude/project-thread-lu0258`.

| Bài | Nội dung | Slide | Ngân hàng câu |
|---|---|---:|---:|
| N1 | Con vật khoẻ trông thế nào | 12 | 5 |
| L01 | Mycos | 16 | 7 |
| SP05 | OXYTETRA 50 | 10 | 5 |

## Mở và kiểm

Tại gốc repo, chạy `python3 -m http.server 8019 --bind 127.0.0.1` rồi mở `http://127.0.0.1:8019/dao-tao/slide/`. Trình chiếu dùng HTML, CSS và JavaScript thuần. Phông hệ thống, SVG trong `hinh/`, tài nguyên sản phẩm dùng từ `../3d/`. Model-viewer 4.0.0 và trình giải mã Draco glTF đi kèm Three.js 0.169.0 nằm trong `khung/thu-vien/` cùng giấy phép. Trình duyệt chỉ tải mô hình và bộ giải mã sau khi bấm “Xoay 3D”.

- `python3 dao-tao/slide/kiem/cau-hoi-lan-4.py` kiểm câu hỏi: đủ lựa chọn, không lộ đáp án, vị trí đáp án chia đều.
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

Để thêm bài: đăng ký mã trong `khung/bai.js` (maHopLe), `src/bai-du-lieu.ts`, `src/lo-trinh.json`, `src/lo-trinh-hoc.ts` (CHUONG) và đặt ảnh bìa ở `hinh/bia/<MÃ>.webp`. Có thể dùng khung gà với cùng mã vùng khi có dữ liệu nguồn.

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

## Sửa lần 2 · Bản máy tính và ảnh ca thật

Thực hiện theo đề bài `viec-slide-sua-lan-2.md` ở `1c5f48b4`, trên nền `036fe3fa`. Ba file JSON nội dung, liều và câu hỏi giữ nguyên từng byte. Mục E tích hợp web đào tạo chờ đề bài riêng. Kết quả qua bài vẫn đi qua một đường lưu `kho.ghi(ma, { qua_bai: true })`.

Ảnh ca thật dùng mảng `slide[].anh` với `tep`, `dau_hieu`, `nguon`, `giay_phep` và `duyet`. Trường `vung` nối ảnh với chấm số, `the` nối ảnh với tab thể bệnh và `benh_tich: true` bật lớp che mờ. Tên tệp trỏ vào `anh-that/<mã bài>/`. Quy cách và file `NGUON.md` được mô tả trong [hướng dẫn nhập ảnh](anh-that/README.md). Khi có tệp, dùng `python3 dao-tao/slide/kiem/anh-that.py` để kiểm giới hạn 1.600 px và dưới 300 KB.

### Chờ Đầu não cấp

| Mục | Trạng thái |
|---|---|
| Ảnh thật cho triệu chứng và mở đầu | Chưa có tệp nào. N1 và L01 hiện “Chưa có ảnh ca thật”. SP05 dùng ảnh studio có sẵn. |
| D1 · N1, bảng Thân nhiệt | Giữ nguyên cột “Có vấn đề” đang trống, chờ chữ cho lợn và gà. |
| D2 · SP05, lịch thuốc và bổ máu | Giữ nguyên câu ghép có “thuốc sáng, bổ máu trưa” và slide có “lệch bữa”, chờ một cách ghi đã duyệt. |
| D3 · L01, mắt ở thể mạn | Giữ nguyên đáp án “mắt” ở câu bấm hình, bảng mô tả mắt vẫn chỉ có dữ liệu thể cấp. |
| D4 · N1 và SP05, ngân hàng câu | Giữ 5 câu/bài và đổi thứ tự khi làm lại. Mỗi bài còn thiếu ít nhất 2 câu từ nguồn. |

### Tự chấm S1–S19 sau sửa lần 2

| Mã | Kết quả | Bằng chứng |
|---|---|---|
| S1 | Đạt | Diff so với `036fe3fa` chỉ ở `dao-tao/slide/`. |
| S2 | Đạt | Chrome mở được từ trang thử vào cả 3 bài. |
| S3 | Tạm gác | Đợt này theo tiêu chí máy tính, hoãn kiểm 360 px. |
| S4 | Đạt | 125 mẩu chữ vẫn khớp bản nguồn, không đổi JSON. |
| S5 | Đạt | 12 slide chờ duyệt giữ nguyên nhãn. Linh kiện gắn nhãn vàng cho ảnh có `duyet: false`. |
| S6 | Đạt | 5/5 ca tính liều theo nhãn. |
| S7 | Đạt | 6/6 kiểu hỏi chạy được. Đã kiểm chọn bằng phím số và chấm bằng Enter. |
| S8 | Đạt cơ chế, chờ câu nguồn | 3/5 chưa qua, 4/5 qua. Màn kết quả có điểm và nút đi tới slide của từng câu sai. L01 đổi tập, N1 và SP05 đổi thứ tự. |
| S9 | Đạt | Bản đồ và hai liên kết L01 ↔ SP05 mở đúng bài. |
| S10 | Đạt | 340 request cục bộ, 0 request mạng ngoài và 0 lỗi console, kể cả khi tải GLB và giải mã Draco. |
| S11 | Đạt | Mục lục ẩn/hiện, lưu slide đã xem. Phím mũi tên, số, Enter và Esc qua kiểm. Tôn trọng chế độ giảm chuyển động. |
| S12 | Đạt | Không ảnh AI. SVG hiển thị ở sơ đồ đường lây và vị trí vùng cơ thể. |
| S13 | Đạt | Thư mục slide 5,7 MiB, gồm 3,9 MiB ảnh chụp 1.440 px. |
| S14 | Đạt | Cập nhật khuôn ảnh, hướng dẫn kiểm và danh sách nội dung thiếu. |
| S15 | Chờ ảnh ca thật | Các phần dạy triệu chứng có khung ảnh hoặc thông báo chưa có ảnh. Sơ đồ vị trí không thay ảnh triệu chứng. |
| S16 | Đạt linh kiện, chờ ảnh thật | Kiểm thử bằng ảnh kỹ thuật 1 px trong bộ nhớ cho đủ ba dòng. Thiếu giấy phép thì không tải ảnh. |
| S17 | Đạt hiện trạng | 0 ảnh ca thật được đưa vào vì chưa nhận nguồn. Script từ chối tệp ngoài danh sách và kiểm hồ sơ, kích thước. |
| S18 | Đạt | Kiểm tỷ lệ chiều ngang của thẻ slide/hàng học và thân slide/thẻ tại 1.440 px, thấp nhất 80,9%. |
| S19 | Đạt | Playwright chụp đủ 38 slide ở mỗi cỡ 1.280 và 1.440 px, kiểm tràn, chồng chữ và chồng chấm số. Kiểm thêm mở đầu cả 3 bài ở 1.920 px. |

Bộ 38 ảnh chụp 1.440 px nằm ở [kiem/anh-chup](kiem/anh-chup/), tách theo mã bài. Khi chạy script Playwright, đặt `SLIDE_CHUP_1280` và `SLIDE_CHUP_1440` thành đường dẫn thư mục ghi ảnh nếu cần tái tạo bộ ảnh.

## Đợt 2 · 56 bài trên khung máy tính

Nguồn chữ và bảng liên kết được ghim tại `4bf72c1f`. Cả 8 lô đã có ghi kiểm và commit riêng từng bài trong `TIEN-DO.md`. Trang khoá học dùng danh mục 5 tầng và bản đồ hai chiều có lọc bệnh lợn, bệnh gà và nhóm sản phẩm. Nhóm K giữ liên kết có trong bảng, cột vai trò để trống khi nguồn không ghi T/H/M.

- Việc 0 đã cập nhật N1, L01, SP05 và Hình 1 của L01. D4 chỉ cấp câu bổ sung cho N1 và SP05 nên L01 có 7 câu.
- Câu có đáp án chữ được đối chiếu bằng chính đáp án nguồn. Khi nguồn chỉ cho yêu cầu mà không có đáp án để chấm, câu vẫn xuất hiện ở chế độ ôn tập. Câu chờ duyệt cũng chỉ vào chế độ ôn tập. Chỉ ghi qua bài khi đủ 5 câu được chấm và đúng ít nhất 4 câu.
- Máy tính mới hiển thị lượng theo đúng tỷ lệ trên nhãn, theo khối lượng đàn. SP01 và SP13 chưa bật máy tính khi nguồn còn nêu chênh lệch liên quan liều hoặc phác đồ. SP04 chỉ có tỷ lệ theo thể trọng cho bê và cừu. Các công thức pha theo nước, thức ăn, số con hoặc diện tích giữ dạng chữ hoặc bảng theo nguồn.
- 32 tệp tư liệu gồm 31 tệp Commons trong mục 11 và Hình 1 bài L01. Các tệp bệnh tích hoặc mẫu mổ khám che mờ. Ảnh hiển vi, sơ đồ, tờ thông tin và ảnh thao tác thử nghiệm được ghi là tư liệu tham khảo. Một số chú thích dự kiến trong plan khác với trang tệp, nên chú thích sử dụng tên hoặc mô tả xác nhận trên Commons. Không suy ra dấu hiệu mới từ các tệp này. Nếu Commons không ghi tác giả, hồ sơ giữ đường dẫn trang và ghi rõ thiếu tên tác giả. Tất cả ảnh có `duyet: false`.
- Script đối chiếu nguồn cũ đã bỏ từ 22/12 vì câu hỏi và ảnh không còn trùng từng chữ với bản nháp. `kiem/anh-that.py` kiểm chú thích, giấy phép, danh sách cho phép, kích thước và dung lượng. `kiem/trinh-duyet-dot-2.cjs` nhận mã bài ở dòng lệnh nếu kiểm theo lô, bỏ mã để chạy cả bộ.
- Các mục chuyên môn chưa có trong nguồn vẫn để trống. Khung ảnh bệnh ở bài chưa có tư liệu vẫn báo “Chưa có ảnh ca thật”. Khung sản phẩm chưa có ảnh hiện “Chưa có ảnh sản phẩm”.

### Bảng bàn giao từng bài

| Bài | Slide | Câu nguồn | Câu tính điểm | Ảnh ca/tư liệu | Chỗ thiếu hoặc chờ |
|---|---:|---:|---:|---:|---|
| N1 | 12 | 8 | 0 | 0 | Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| N2 | 7 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt |
| N3 | 10 | 5 | 4 | 0 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| N4 | 8 | 5 | 4 | 0 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| L01 | 16 | 7 | 6 | 1 | — |
| L02 | 20 | 7 | 7 | 0 | Có nội dung chờ duyệt, Chưa có ảnh ca thật |
| L03 | 16 | 7 | 5 | 0 | Có nội dung chờ duyệt, Chưa có ảnh ca thật |
| L04 | 15 | 7 | 7 | 0 | Có nội dung chờ duyệt, Chưa có ảnh ca thật |
| L05 | 19 | 7 | 5 | 0 | Có nội dung chờ duyệt, Chưa có ảnh ca thật |
| L06 | 15 | 7 | 7 | 0 | Có nội dung chờ duyệt, Chưa có ảnh ca thật |
| L07 | 14 | 7 | 6 | 0 | Có nội dung chờ duyệt, Chưa có ảnh ca thật |
| L08 | 17 | 7 | 6 | 0 | Có nội dung chờ duyệt, Chưa có ảnh ca thật |
| L09 | 15 | 7 | 6 | 0 | Có nội dung chờ duyệt, Chưa có ảnh ca thật |
| L10 | 14 | 7 | 6 | 2 | Có nội dung chờ duyệt |
| L11 | 16 | 7 | 4 | 0 | Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt, Chưa có ảnh ca thật |
| L12 | 16 | 7 | 6 | 4 | Có nội dung chờ duyệt |
| L13 | 13 | 7 | 6 | 3 | Có nội dung chờ duyệt |
| L14 | 13 | 7 | 6 | 2 | Có nội dung chờ duyệt |
| L15 | 12 | 7 | 7 | 0 | Có nội dung chờ duyệt, Chưa có ảnh ca thật |
| L16 | 16 | 7 | 5 | 2 | Có nội dung chờ duyệt |
| G01 | 15 | 5 | 4 | 2 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| G02 | 15 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt, Chưa có ảnh ca thật |
| G03 | 15 | 5 | 4 | 2 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| G04 | 15 | 5 | 4 | 0 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt, Chưa có ảnh ca thật |
| G05 | 15 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt, Chưa có ảnh ca thật |
| G06 | 14 | 5 | 2 | 1 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| G07 | 15 | 5 | 4 | 2 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| G08 | 15 | 5 | 3 | 3 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| G09 | 12 | 5 | 5 | 1 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt |
| G10 | 12 | 5 | 4 | 1 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| G11 | 14 | 5 | 5 | 3 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt |
| G12 | 13 | 5 | 4 | 3 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| K01 | 12 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt |
| K02 | 10 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt |
| K03 | 10 | 5 | 3 | 0 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| K04 | 13 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt |
| SP01 | 10 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt, Chờ chốt trước khi bật máy tính |
| SP02 | 10 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt, Chưa có ảnh sản phẩm |
| SP03 | 10 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt |
| SP04 | 11 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt, Chưa có ảnh sản phẩm |
| SP05 | 10 | 8 | 4 | 0 | Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| SP06 | 10 | 5 | 4 | 0 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt, Chưa có ảnh sản phẩm |
| SP07 | 10 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt |
| SP08 | 8 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt |
| SP09 | 5 | 0 | 0 | 0 | Chưa có câu hỏi nguồn, Chưa đủ 5 câu tính điểm, Chưa có ảnh sản phẩm, Nguồn mới có thông tin tạm |
| SP10 | 9 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn |
| SP11 | 9 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt, Chưa có ảnh sản phẩm |
| SP12 | 9 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt |
| SP13 | 8 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt, Chưa có ảnh sản phẩm, Chờ chốt trước khi bật máy tính |
| SP14 | 11 | 5 | 4 | 0 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| SP15 | 8 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt |
| SP16 | 7 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt, Chưa có ảnh sản phẩm |
| SP17 | 9 | 5 | 4 | 0 | Chưa đủ 7 câu nguồn, Chưa đủ 5 câu tính điểm, Có nội dung chờ duyệt |
| SP18 | 12 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt |
| SP19 | 8 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt, Chưa có ảnh sản phẩm |
| SP20 | 9 | 5 | 5 | 0 | Chưa đủ 7 câu nguồn, Có nội dung chờ duyệt |
| **Tổng** | 682 | 313 | 266 | 32 | |

Bài có dưới 7 câu nguồn (38 bài) · N2, N3, N4, G01, G02, G03, G04, G05, G06, G07, G08, G09, G10, G11, G12, K01, K02, K03, K04, SP01, SP02, SP03, SP04, SP06, SP07, SP08, SP09, SP10, SP11, SP12, SP13, SP14, SP15, SP16, SP17, SP18, SP19, SP20.

Bài chưa đủ 5 câu đủ điều kiện tính điểm (18 bài) · N1, N3, N4, L11, G01, G03, G04, G06, G07, G08, G10, G12, K03, SP05, SP06, SP09, SP14, SP17.

### Tự chấm T1–T12

| Mã | Kết quả | Số đo hoặc điểm còn thiếu |
|---|---|---|
| T1 | Đạt | Diff từ `31ddb292` chỉ trong `dao-tao/slide/`. |
| T2 | Đạt | 56 bài đăng ký và mở được, 0 lỗi console. |
| T3 | Đạt | Đối chiếu 56 bài, 682 slide với nguồn `4bf72c1f`. Nội dung bổ sung và ảnh mẫu đối chiếu theo Việc 0. |
| T4 | Đạt | Không có nội dung giá bán, combo hoặc quà tặng trong dữ liệu bài. |
| T5 | Đạt | Các đoạn chờ chốt, chờ duyệt, số liệu lệch và phác đồ cần chuyển bác sĩ có nhãn vàng. Câu hỏi thuộc phần đang chờ chỉ dùng để ôn. |
| T6 | Đạt | 1.364 lượt slide ở 1.280 và 1.440 px, kiểm tràn, chồng chữ và chồng chấm vùng. |
| T7 | Đạt với 38 bài đủ điều kiện | Playwright xác nhận 3/5 chưa qua và 4/5 qua. 18 bài còn thiếu số câu được phép tính điểm, xem danh sách ở trên. |
| T8 | Đạt | 8 máy tính (gồm SP05), 3 ca mỗi máy, tổng 24 ca đạt. |
| T9 | Đạt | Bản đồ hiển thị hai chiều theo bảng mục 4, có lọc theo lợn, gà và nhóm sản phẩm. |
| T10 | Đạt | 32 tệp có đủ mô tả, nguồn và giấy phép, qua kiểm kích thước và danh sách cho phép. Chưa duyệt chuyên môn ảnh. |
| T11 | Đạt | 0 request ra mạng ngoài. |
| T12 | Đạt | Bảng 56 bài ghi số slide, số câu, số ảnh và phần thiếu. |

Để kiểm toàn bộ đợt 2, dùng `trinh-duyet-dot-2.cjs`. Bộ ảnh màn hình ở `kiem/anh-chup/` được giữ từ lần sửa bản máy tính của ba bài mẫu.
