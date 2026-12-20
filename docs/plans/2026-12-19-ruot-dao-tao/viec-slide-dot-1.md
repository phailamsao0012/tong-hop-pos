# Việc giao Antigravity: slide bài học tương tác, đợt 1 (bộ khung + 3 bài mẫu)

Ngày viết: 20/12/2026. Người giao: Đầu não. Người làm: Antigravity trên Mac anh Vũ.

Plan gốc (đã chốt 19/12): [plan.md](https://github.com/phailamsao0012/tong-hop-pos/blob/claude/project-thread-lu0258/docs/plans/2026-12-19-ruot-dao-tao/plan.md), đọc kỹ mục 5 (khuôn bài), mục 7 (kiểm tra), mục 8 (yêu cầu slide).

Nội dung bài (nguồn chữ duy nhất): thư mục [bai/](https://github.com/phailamsao0012/tong-hop-pos/tree/claude/project-thread-lu0258/docs/plans/2026-12-19-ruot-dao-tao/bai).

## 1. Đợt 1 làm gì

Làm **bộ khung dùng chung** và **3 bài mẫu** để anh Vũ xem, đạt rồi mới làm 53 bài còn lại.

| Bài mẫu | Loại | Lấy chữ ở đâu |
|---|---|---|
| N1 Con vật khoẻ trông thế nào | Nền | `bai/nen-N1-N4-va-K01-K04.md`, phần N1 |
| L01 Mycos (Mycoplasma suis) | Bệnh | `plan.md` mục 6.1 |
| OXYTETRA 50 | Sản phẩm | `plan.md` mục 6.2 và `bai/san-pham.md`, phần OXYTETRA 50 |

Ba bài này liên kết nhau: L01 có link sang OXYTETRA 50 và ngược lại, đủ để thử phần "bệnh nối sản phẩm".

## 2. Luật cứng

1. **Không tự viết, không tự sửa nội dung chuyên môn.** Chữ trong slide lấy đúng từ file bài. Thấy thiếu hoặc mâu thuẫn thì ghi vào `BAN-GIAO.md`, không tự điền.
2. Chỗ nào file bài ghi "chờ sếp chốt" hoặc "chờ sếp duyệt" thì slide phải hiện **nhãn vàng "Chờ duyệt chuyên môn"** cạnh đoạn đó. Không được giấu.
3. Liều, số ngày dùng, số ngày ngưng thuốc: chép đúng từng số. Chỗ sheet và nhãn lệch nhau thì hiện cả hai như file bài đã ghi.
4. Ảnh sản phẩm: chỉ dùng ảnh studio và model 3D đã có ở nhánh `codex/3d-san-pham`, thư mục `dao-tao/3d/`. Không tạo ảnh bao bì bằng AI.
5. Ảnh triệu chứng, bệnh tích: không dùng AI vẽ làm ảnh thật. Dùng hình vẽ sơ đồ SVG tự dựng, ghi rõ "Hình minh hoạ".
6. Không dùng công cụ trả phí. Không gọi dịch vụ ngoài lúc chạy: mọi thư viện, phông chữ, ảnh nằm trong thư mục nộp.
7. Chỉ làm trong thư mục `dao-tao/slide/`. Không sửa `dao-tao/src`, `dao-tao/migrations`, `wrangler.jsonc`, không sửa gì của web tổng.
8. Repo công khai: không ghi giá bán, số thật, tên khách, số điện thoại, khoá.

## 3. Nộp ở đâu

- Nhánh mới `codex/slide-dao-tao`, tách từ `codex/3d-san-pham` (để có sẵn ảnh và model sản phẩm).
- Mọi file nằm trong `dao-tao/slide/`:

```
dao-tao/slide/
  index.html            trang xem thử: bản đồ khoá học 3 bài mẫu
  bai.html              trình chiếu một bài, đọc ?bai=L01
  khung/                mã dùng chung (JS, CSS), linh kiện
  du-lieu/N1.json       dữ liệu bài, theo khuôn mục 4
  du-lieu/L01.json
  du-lieu/SP05.json
  hinh/                 SVG tự dựng (con lợn, con gà bấm theo vùng, sơ đồ lây)
  kiem/                 script tự kiểm
  TIEN-DO.md            ghi sau mỗi bước
  BAN-GIAO.md           tự chấm tiêu chí mục 7, câu hỏi, chỗ thiếu
```

- HTML, CSS, JS thuần hoặc một thư viện nhỏ chép sẵn vào `khung/`. Không cần bước build. Mở bằng `python3 -m http.server` là chạy.

## 4. Nội dung là dữ liệu

Mỗi bài là một file JSON. Slide đọc file đó, không ghi cứng chữ vào HTML. Sửa chữ thì chỉ sửa JSON.

Khung tối thiểu:

```json
{
  "ma": "L01",
  "loai": "benh",
  "ten": "Mycos",
  "phut": 10,
  "nhom_mau": "mau",
  "slide": [
    { "kieu": "tinh-huong", "tin_khach": "...", "cau_hoi_mo": "Em nghĩ là bệnh gì?" },
    { "kieu": "ten-goi", "thuong_goi": ["..."], "chuan": "...", "quoc_te": "...", "viet_tat": "..." },
    { "kieu": "dau-hieu-theo-vung", "con": "lon", "vung": [ { "ma": "tai", "the": "cap", "mo_ta": "..." } ] },
    { "kieu": "khach-noi", "dong": [ { "noi": "...", "nghia": "..." } ] },
    { "kieu": "so-sanh", "voi": "L05", "diem_khac": ["..."] },
    { "kieu": "huong-xu-ly", "san_pham": [ { "ma": "SP05", "vai": "T", "cho_duyet": true } ] },
    { "kieu": "den-do", "dau_hieu": ["..."] },
    { "kieu": "tom-tat", "dong": ["...", "...", "...", "...", "..."] }
  ],
  "cau_hoi": [
    { "kieu": "ghep-cap", "de": "...", "cap": [["...", "..."]], "giai_thich": "...", "slide_lien_quan": 3 }
  ]
}
```

Antigravity được thêm trường khi cần, nhưng phải ghi lại toàn bộ khuôn vào `BAN-GIAO.md` để 53 bài sau làm theo. Trường `cho_duyet: true` bật nhãn vàng ở luật 2.

## 5. Linh kiện dùng chung phải có ở đợt 1

1. Trình chiếu: vuốt hoặc phím mũi tên, thanh tiến độ, mỗi slide một ý, nhớ slide đang xem khi tải lại trang.
2. Hình con lợn bấm theo vùng (tai, mắt, da, hô hấp, tiêu hoá, chân, sinh sản), bấm vùng nào hiện dấu hiệu vùng đó. Hình con gà làm khung sẵn, chưa cần dữ liệu.
3. Bảng "khách nói, nghĩa là".
4. Bảng so sánh hai bệnh, có link sang bài kia.
5. Thẻ đèn đỏ.
6. Máy tính liều: nhập số con và cân nặng, ra số gam và số gói, theo đúng liều trong file bài. Có ghi "theo nhãn".
7. Xem sản phẩm: ảnh studio 3 góc, bấm "Xoay 3D" mới tải model (model-viewer chép sẵn vào thư mục, không lấy từ mạng).
8. Bản đồ liên kết bệnh và sản phẩm (bấm bệnh ra sản phẩm, bấm sản phẩm ra bệnh).
9. Sáu kiểu câu hỏi: ghép cặp kéo thả, bấm trên hình, tình huống khách nhắn, tính liều, tìm lỗi trong câu thoại, đúng sai có giải thích.
10. Qua bài: rút 5 câu từ ngân hàng của bài, đúng 4 là qua, sai thì hiện giải thích 1 đến 2 dòng và nút "xem lại slide này", làm lại không giới hạn, lần sau rút câu khác.
11. Nhãn "Chờ duyệt chuyên môn".

Đợt 1 lưu tiến độ và kết quả qua bài bằng bộ nhớ trình duyệt, có bọc lỗi. Việc lưu lên máy chủ web đào tạo là đợt sau, có file việc riêng.

## 6. Hình thức

- Chạy tốt ở điện thoại 360 px và máy tính. Không có thanh kéo ngang.
- Màu thương hiệu xanh `#186932` và `#7dbe34`, nền sáng. Mỗi nhóm bệnh một màu phụ (máu, tiêu hoá, hô hấp, virus, da). Xanh lá và đỏ chỉ dùng cho đúng, sai, đèn đỏ.
- Chữ tối thiểu 16 px, không quá 60 chữ một slide trên điện thoại.
- Chuyển động phải có lý do: dấu hiệu hiện khi bấm vùng, sơ đồ lây chạy theo mũi tên, số liều đếm lên. Tôn trọng cài đặt "giảm chuyển động".
- Dùng được bằng bàn phím, có viền focus, hình có mô tả chữ.
- Chữ trên giao diện viết tiếng Việt.

## 7. Tiêu chí nghiệm thu (Đầu não kiểm từng dòng)

| Mã | Tiêu chí | Cách kiểm |
|---|---|---|
| S1 | Chỉ đổi file trong `dao-tao/slide/` | `git diff --name-only` |
| S2 | Mở `index.html` thấy 3 bài, vào được từng bài, không lỗi console | Playwright |
| S3 | Ở 360 px không có thanh kéo ngang trên mọi slide | đo `scrollWidth` |
| S4 | Chữ trong slide khớp file bài: liều, số ngày, ngày ngưng thuốc đúng từng số | script so JSON với file bài + soát tay |
| S5 | Mọi đoạn "chờ sếp" trong file bài có nhãn vàng trên slide | đếm đối chiếu |
| S6 | Máy tính liều ra đúng với 5 ca thử Đầu não tự tính | thử tay |
| S7 | Đủ 6 kiểu câu hỏi chạy được; mỗi bài mẫu dùng ít nhất 3 kiểu | thử tay |
| S8 | Qua bài đúng luật 4 trên 5, làm lại rút câu khác, có giải thích và nút xem lại slide | thử tay |
| S9 | L01 link sang OXYTETRA 50 và ngược lại, bản đồ liên kết bấm được | thử tay |
| S10 | Không gọi mạng ngoài khi chạy | xem danh sách request |
| S11 | Dùng được bằng bàn phím; bật "giảm chuyển động" thì hết hiệu ứng | thử tay |
| S12 | Không có ảnh AI cho bao bì và bệnh tích; hình tự dựng ghi "Hình minh hoạ" | soát thư mục `hinh/` |
| S13 | Tổng thư mục dưới 15 MB, không tính model 3D dùng lại | `du -sh` |
| S14 | `BAN-GIAO.md` có khuôn JSON đầy đủ và danh sách chỗ thiếu, câu hỏi | đọc |

## 8. Cách làm để không bị đầy bộ nhớ hội thoại

1. Không mở, không đính ảnh vào hội thoại. Kiểm bằng script, in số.
2. Lệnh dài chạy nền, log ra file, chỉ đọc 5 dòng cuối.
3. Không in nội dung file dài.
4. Xong mỗi bước ghi `dao-tao/slide/TIEN-DO.md`.
5. Xong bước nào commit và push ngay bước đó.
6. Trả lời ngắn.

Thứ tự bước: (1) khung trình chiếu + khuôn JSON + bài N1, push; (2) linh kiện bệnh + bài L01, push; (3) linh kiện sản phẩm + máy tính liều + OXYTETRA 50, push; (4) sáu kiểu câu hỏi + qua bài, push; (5) bản đồ liên kết + trang `index.html`, push; (6) script tự kiểm + `BAN-GIAO.md`, push. Xong thì dừng chờ kiểm.

## 9. Chưa làm ở đợt 1

- 53 bài còn lại.
- Ghép vào web đào tạo thật (đăng nhập, lưu tiến độ và điểm trên máy chủ, mở khoá theo ngày). Có file việc riêng sau khi mẫu đạt.
- "Ca bệnh trong ngày" và "Sổ tay của tôi".
- Ảnh ca bệnh thật.
