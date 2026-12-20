# Tiến độ thực hiện 3D Sản phẩm Thú y (Đợt 1 & Đợt 2)

## Bước A — Thu gom kết quả phiên trước vào `dao-tao/3d/` (HOÀN THÀNH — commit `c7ff4bd2`)

- **Đã xong:**
  - Kiểm kê (`ls`, `du`) toàn bộ tài nguyên phiên trước và đặt đúng cấu trúc thư mục trong `dao-tao/3d/` (`anh-goc/`, `nhan-phang/`, `mo-hinh/`, `anh-studio/`, `scripts/`, `TIEN-DO.md`).
  - Commit và push lên `codex/3d-san-pham` (`c7ff4bd2`).

## Bước B — Kiểm định bằng script `.glb` & ảnh render `2000×2000 px`, sửa điểm chưa đạt (HOÀN THÀNH — commit `2bea3556`)

- **Đã xong:**
  - Kiểm định 5/5 tệp `.glb` bằng `dao-tao/3d/scripts/check_glbs.cjs` (`0,601 – 1,617 MB <= 2 MB`, `188 – 14.624` tam giác `< 20.000`, texture `<= 2048 px`, mipmap `LINEAR_MIPMAP_LINEAR`, sai số kích thước `<= 0,13%`).
  - Kết xuất lại 3 góc `sp12-bo-dam-dac` (`rerender_sp12_studio.py`) và ghép nền trắng toàn bộ 15 ảnh `dao-tao/3d/anh-studio/*.png` (`composite_studio_white.py`), kiểm bằng `check_assets.py` đạt 15/15 ảnh đúng `2000×2000 px`, viền trắng thuần `RGB=(255,255,255)` (`border_min=255`), vùng nhãn trắng sáng sạch (`p95=240–253`, `clip255=0,00%`).
  - Commit và push lên `codex/3d-san-pham` (`2bea3556`).

## Bước C — Trang xem thử `model-viewer` rộng `360 px` cho 3 mẫu (HOÀN THÀNH — commit `af25fe99`)

- **Đã xong:**
  - Hoàn thiện `dao-tao/3d/xem-thu/index.html` và kiểm thử tự động trên Chrome headless khung `360 px` (`dao-tao/3d/scripts/verify_xem_thu_360.mjs`): `viewport=360px`, `scrollWidth=360px`, `horizontalOverflow=false`, đủ 20 thẻ sản phẩm, nút `"Mặt trước"` / `"Mặt sau"` và 13/13 đường dẫn tài nguyên hợp lệ.
  - Commit và push lên `codex/3d-san-pham` (`af25fe99`).

## Bước D — Cập nhật `BAN-GIAO.md` & tự chấm `K1–K12` (HOÀN THÀNH)

- **Đã xong:**
  - Cập nhật đầy đủ `dao-tao/3d/BAN-GIAO.md`: tổng kết các việc đã làm ở Đợt 1, bảng 20 sản phẩm, bảng thống kê các mặt thiếu ảnh chụp thật đang để trơn, bảng thống kê kích thước ước lượng & cơ sở đo tỉ lệ, danh sách ảnh cần chụp bổ sung / chụp lại, công cụ miễn phí & phiên bản, và bảng tự chấm chi tiết `K1–K12`.
  - Xác nhận toàn bộ tệp thay đổi chỉ nằm trong `dao-tao/3d/` (`K9`).
- **Bước tiếp theo:** Đã hoàn tất 100% Đợt 1 (3 mẫu) — dừng chờ anh Vũ & Claude nghiệm thu trước khi triển khai 17 sản phẩm Đợt 2.


---

## Đợt 2 — Sửa lỗi Đợt 1 & Triển khai 9 sản phẩm có ảnh chụp thật

### Việc A — Thống nhất hộp `sp05-oxytetra-50` cùng một lô in `KLT: 500g` (HOÀN THÀNH)
- **Đã xong:**
  - Bóc lại `nhan-phang/sp05-oxytetra-50/truoc.png` (`1438×2048 px`) từ `anh-goc/sp05-oxytetra-50/hop-mat-truoc-lo-500g.jpg` (lô `"Nhiễm trùng huyết, tiêu chảy, rù toi · KLT: 500g"`), khớp 100% cùng lô in và vị trí tem QR với `tren.png` và `trai.png` (`hop-nghieng-34-oxytera.jpg`).
  - Ghi rõ lô in sử dụng trong `nhan-phang/sp05-oxytetra-50/ghi-chu.md`.
  - Xuất & nén lại `mo-hinh/sp05-oxytetra-50-hop.glb` (`0,816 MB`, `188` tam giác) và `mo-hinh/sp05-oxytetra-50.glb` (`1,492 MB`, `11.652` tam giác) — đạt `check_glbs.cjs`.
  - Kết xuất & ghép nền trắng `#FFFFFF` lại 6 ảnh studio `2000×2000 px` (`sp05-oxytetra-50-hop-{truoc,sau,nghieng}.png` và `sp05-oxytetra-50-{truoc,sau,nghieng}.png`) — đạt `check_assets.py` (`bg_min=(255,255,255)`, `clip255=0,00%`).

### Việc Thêm — Sửa bợt màu gói `sp05-oxytetra-50-goi` bằng vật liệu PBR & góc đèn (HOÀN THÀNH)
- **Đã xong:**
  - Giữ nguyên 100% ảnh nhãn phẳng `nhan-phang/sp05-oxytetra-50/goi-truoc.png` và `goi-sau.png` (không sửa ảnh nhãn, không vẽ lại, không gõ lại chữ).
  - Vật liệu PBR gói `100g` (`oxy_goi_orm.png` & `create_oxytetra_sachet`): vùng mực in `Metallic = 0,000`, `Roughness = 0,400–0,416` (`0,35–0,45`), `Specular IOR Level = 0,04` (`<= 0,4`), tắt hoàn toàn `Coat Weight = 0` và `Sheen Weight = 0`; chỉ viền hàn ngoài khung nhãn có ánh nhôm nhẹ `Metallic = 0,220` (`<= 0,3`).
  - Ánh sáng studio gói & bộ hộp + gói (`anti_glare_pouch=True`): mở góc đèn chính `+68°`, đèn phụ `-70°`, giảm hệ số phản xạ gương của đèn và môi trường để loại bỏ vệt phản xạ trắng phủ lên mặt in.
  - Kiểm định bằng script in số độ bão hoà `HSV S` (điểm `S > 40`): nhãn phẳng `goi-truoc.png` đạt `120,13`; ảnh render mới `sp05-oxytetra-50-goi-truoc.png` đạt **`115,80`** (`>= 110`, lệch chỉ **`3,60% <= 10%`** so với nhãn phẳng, tăng mạnh từ `91,76`); màu xanh dải tiêu đề gói `RGB=(74, 103, 173)` khớp nhãn phẳng `(75, 102, 171)` và gần với hộp OXYTETRA `(69, 83, 176)`.
  - Xuất & nén lại `sp05-oxytetra-50-goi.glb` (`0,676 MB`, `11.464` tam giác) và `sp05-oxytetra-50.glb` (`1,491 MB`, `11.652` tam giác); kết xuất lại 3 ảnh gói và 3 ảnh bộ hộp + gói nền trắng `#FFFFFF` đạt 100% `check_glbs.cjs` và `check_assets.py`.

### Việc B.1 — `sp03-flodoxy` (FLODOXY · Hộp giấy 500g + Gói màng nhôm 100g) (HOÀN THÀNH)
- **Đã xong:**
  - Chuẩn hoá ảnh gốc không EXIF (`anh-goc/sp03-flodoxy/`), bóc nhãn phẳng `truoc.png`, `trai.png` (hộp 500g) và `goi-truoc.png` (gói 100g); các mặt thiếu ảnh thật (`phai.png`, `sau.png`, `tren.png`, `duoi.png`, `goi-sau.png`) để trơn đúng màu nền `#F6F8F5` / `#F4F6F5`, ghi đầy đủ vào `nhan-phang/sp03-flodoxy/ghi-chu.md`.
  - Dựng & nén `mo-hinh/sp03-flodoxy.glb` (`1,218 MB <= 2 MB`, `11.652` tam giác, kích thước ước lượng Hộp `122×166×114 mm` + Gói `118×147×16 mm`).
  - Kết xuất 3 ảnh studio `2000×2000 px` nền trắng `#FFFFFF` (`sp03-flodoxy-{truoc,sau,nghieng}.png`), bật sản phẩm trên `xem-thu/index.html`, đạt `check_glbs.cjs`, `check_assets.py` và `verify_xem_thu_360.mjs`.

### Việc B.2 — `sp08-detox-power` (DETOX POWER · Túi màng ghép 1Kg) (HOÀN THÀNH)
- **Đã xong:**
  - Chuẩn hoá ảnh gốc không EXIF (`anh-goc/sp08-detox-power/tui-1kg-mat-truoc.jpg`), bóc nhãn phẳng `truoc.png` (`1514×2048 px`); mặt sau thiếu ảnh thật để trơn màu nền thật `#F5F7F4` (`sau.png`), ghi rõ trong `nhan-phang/sp08-detox-power/ghi-chu.md`.
  - Dựng & nén `mo-hinh/sp08-detox-power.glb` (`0,522 MB <= 2 MB`, `14.624` tam giác, kích thước ước lượng `204×276×58 mm`, sai số `0,00%`).
  - Kết xuất 3 ảnh studio `2000×2000 px` nền trắng `#FFFFFF` (`sp08-detox-power-{truoc,sau,nghieng}.png`), bật sản phẩm trên `xem-thu/index.html`, đạt `check_glbs.cjs`, `check_assets.py` và `verify_xem_thu_360.mjs`.

### Việc B.3 — `sp10-nutrimax` (NUTRIMAX · Túi đáy đứng khóa zip 500g) (HOÀN THÀNH)
- **Đã xong:**
  - Chuẩn hoá ảnh gốc không EXIF (`anh-goc/sp10-nutrimax/tui-zip-500g-mat-truoc.jpg`), bóc nhãn phẳng `truoc.png` (`1378×2048 px`); mặt sau thiếu ảnh thật để trơn màu nền thật `#F5F6F6` (`sau.png`), ghi rõ trong `nhan-phang/sp10-nutrimax/ghi-chu.md`.
  - Dựng & nén `mo-hinh/sp10-nutrimax.glb` (`0,321 MB <= 2 MB`, `13.664` tam giác, kích thước ước lượng `162×241×52 mm`, sai số `0,00%`).
  - Kết xuất 3 ảnh studio `2000×2000 px` nền trắng `#FFFFFF` (`sp10-nutrimax-{truoc,sau,nghieng}.png`), bật sản phẩm trên `xem-thu/index.html`, đạt `check_glbs.cjs`, `check_assets.py` và `verify_xem_thu_360.mjs`.

### Việc B.4 — `sp14-gluco-k-c` (GLUCO K C · Túi màng ghép 1.000g) (HOÀN THÀNH)
- **Đã xong:**
  - Chuẩn hoá ảnh gốc không EXIF (`anh-goc/sp14-gluco-k-c/tui-1kg-mat-truoc.jpg`), bóc nhãn phẳng `truoc.png` (`1525×2048 px`); mặt sau thiếu ảnh thật để trơn màu nền thật `#F5F6F3` (`sau.png`), ghi rõ trong `nhan-phang/sp14-gluco-k-c/ghi-chu.md`.
  - Dựng & nén `mo-hinh/sp14-gluco-k-c.glb` (`0,463 MB <= 2 MB`, `14.624` tam giác, kích thước ước lượng `204×274×58 mm`, sai số `0,00%`).
  - Kết xuất 3 ảnh studio `2000×2000 px` nền trắng `#FFFFFF` (`sp14-gluco-k-c-{truoc,sau,nghieng}.png`), bật sản phẩm trên `xem-thu/index.html`, đạt `check_glbs.cjs`, `check_assets.py` và `verify_xem_thu_360.mjs`.

### Việc B.5 — `sp15-canxi-khoang` (CANXI KHOÁNG · Túi màng ghép 1Kg) (HOÀN THÀNH)
- **Đã xong:**
  - Chuẩn hoá 2 ảnh gốc không EXIF (`anh-goc/sp15-canxi-khoang/tui-1kg-mat-{truoc,sau}.jpg`), bóc đủ cả 2 mặt nhãn phẳng `truoc.png` và `sau.png` (`1479×2048 px`). Giữ nguyên trung thực 100% vùng bị đèn chiếu loá trắng trên cột số bảng Chỉ tiêu chất lượng ở `sau.png` (không vẽ đè, không gõ lại số) và ghi rõ vào danh sách chụp lại trong `nhan-phang/sp15-canxi-khoang/ghi-chu.md`.
  - Dựng & nén `mo-hinh/sp15-canxi-khoang.glb` (`0,990 MB <= 2 MB`, `14.624` tam giác, kích thước ước lượng `200×277×58 mm`, sai số `0,01%`).
  - Kết xuất 3 ảnh studio `2000×2000 px` nền trắng `#FFFFFF` (`sp15-canxi-khoang-{truoc,sau,nghieng}.png`), bật sản phẩm trên `xem-thu/index.html`, đạt `check_glbs.cjs`, `check_assets.py` và `verify_xem_thu_360.mjs`.

### Việc B.6 — `sp17-allzyme` (Men cao tỏi ALLZYME / ALL ZYM NEW · Túi màng ghép 1KG) (HOÀN THÀNH)
- **Đã xong:**
  - Chuẩn hoá ảnh gốc không EXIF (`anh-goc/sp17-allzyme/tui-1kg-mat-truoc.jpg` từ `men tỏi.JPG`, loại bỏ hoàn toàn ảnh AI `all ezyme.png`), bóc nhãn phẳng `truoc.png` (`1525×2048 px`); mặt sau thiếu ảnh thật để trơn màu nền thật `#F4F5F4` (`sau.png`), ghi rõ trong `nhan-phang/sp17-allzyme/ghi-chu.md`.
  - Dựng & nén `mo-hinh/sp17-allzyme.glb` (`0,520 MB <= 2 MB`, `14.624` tam giác, kích thước ước lượng `204×274×58 mm`, sai số `0,00%`).
  - Kết xuất 3 ảnh studio `2000×2000 px` nền trắng `#FFFFFF` (`sp17-allzyme-{truoc,sau,nghieng}.png`), bật sản phẩm trên `xem-thu/index.html`, đạt `check_glbs.cjs`, `check_assets.py` và `verify_xem_thu_360.mjs`.

### Việc B.7 — `sp07-bogaru` (BOGARU NANO · Chai nhựa HDPE tròn 1000ml) (HOÀN THÀNH)
- **Đã xong:**
  - Chuẩn hoá ảnh gốc không EXIF (`anh-goc/sp07-bogaru/chai-1000ml-goc-0.jpg`), trải phẳng hình trụ ngược cung nhãn mặt trước nhìn thấy (`±70°` = `140°`) ra `nhan-phang/sp07-bogaru/truoc.png` (`1566×2048 px`); phần còn lại quanh thân chai (`220°`) để trơn đúng màu nhựa HDPE trắng thật (`#F1F3F4`), không lặp nhãn, không bịa chữ, ghi rõ trong `ghi-chu.md`.
  - Dựng chai tròn xoay HDPE kèm nắp khía + lớp nhãn nổi riêng `0,18 mm` & nén `mo-hinh/sp07-bogaru.glb` (`0,492 MB <= 2 MB`, `9.320` tam giác, kích thước ước lượng `Ø88×240 mm`, sai số `0,01%`).
  - Kết xuất 3 ảnh studio `2000×2000 px` nền trắng `#FFFFFF` (`sp07-bogaru-{truoc,sau,nghieng}.png`), bật sản phẩm trên `xem-thu/index.html`, đạt `check_glbs.cjs`, `check_assets.py` và `verify_xem_thu_360.mjs`.

### Việc B.8 — `sp18-bencid-100` (BENCID 100 · BIO-NANO CLEAN · Chai nhựa HDPE xanh 1000ml) (HOÀN THÀNH)
- **Đã xong:**
  - Chuẩn hoá ảnh gốc không EXIF (`anh-goc/sp18-bencid-100/chai-1000ml-goc-0.jpg`), trải phẳng hình trụ ngược cung nhãn mặt trước nhìn thấy (`±70°` = `140°`) ra `nhan-phang/sp18-bencid-100/truoc.png` (`1508×2048 px`); phần còn lại quanh thân chai (`220°`) để trơn đúng màu nhựa HDPE xanh dương thật (`#0E34A2`) kèm nắp khía đỏ thật (`#DA1A26`), không lặp nhãn, không bịa chữ, ghi rõ trong `ghi-chu.md`.
  - Dựng chai tròn xoay HDPE + nắp khía đỏ + lớp nhãn nổi riêng `0,18 mm` & nén `mo-hinh/sp18-bencid-100.glb` (`0,334 MB <= 2 MB`, `9.176` tam giác, kích thước ước lượng `Ø86×245 mm`, sai số `0,01%`).
  - Kết xuất 3 ảnh studio `2000×2000 px` nền trắng `#FFFFFF` (`sp18-bencid-100-{truoc,sau,nghieng}.png`), bật sản phẩm trên `xem-thu/index.html`, đạt `check_glbs.cjs`, `check_assets.py` và `verify_xem_thu_360.mjs`.

### Việc B.9 — `sp20-good-kill` (GOOD KILL · Diệt ruồi vi sinh · Chai nhựa xanh 800ml) (HOÀN THÀNH)
- **Đã xong:**
  - Chuẩn hoá 2 ảnh gốc thật không EXIF (`anh-goc/sp20-good-kill/`, loại bỏ hoàn toàn ảnh AI `Goodkill.jpg` `1024×1536`), trải phẳng hình trụ ngược cung nhãn mặt trước sạch không dính tay (`±58°` = `116°`) ra `nhan-phang/sp20-good-kill/truoc.png` (`1255×2048 px`); phần còn lại quanh thân chai (`244°`) để trơn đúng màu nhựa xanh tím than thật (`#1E2666`) kèm nắp khía trắng (`#F0F1EC`), không lặp nhãn, không bịa chữ, ghi rõ trong `ghi-chu.md`.
  - Dựng chai tròn xoay cổ thon + nắp khía trắng + lớp nhãn nổi riêng `0,18 mm` & nén `mo-hinh/sp20-good-kill.glb` (`0,245 MB <= 2 MB`, `8.352` tam giác, kích thước ước lượng `Ø80×224 mm`, sai số `0,22%`).
  - Kết xuất 3 ảnh studio `2000×2000 px` nền trắng `#FFFFFF` (`sp20-good-kill-{truoc,sau,nghieng}.png`), bật sản phẩm trên `xem-thu/index.html` (đủ `12/20` sản phẩm có 3D, giữ nguyên `8/20` sản phẩm chưa có ảnh thật), đạt `check_glbs.cjs`, `check_assets.py` và `verify_xem_thu_360.mjs`.

### Bước cuối — Cập nhật `BAN-GIAO.md` & kiểm định tổng thể toàn bộ 14 model `.glb` + 42 ảnh studio (HOÀN THÀNH)
- **Đã xong:**
  - Cập nhật đầy đủ `dao-tao/3d/BAN-GIAO.md`: tổng kết Việc A, Việc Thêm và toàn bộ 9 sản phẩm Đợt 2 (nâng tổng số sản phẩm hoàn thành lên `12/20` sản phẩm có ảnh thật = `14` tệp `.glb` + `42` ảnh studio `2000×2000 px`; giữ nguyên `8/20` sản phẩm chưa có ảnh thật), bảng mặt để trơn, kích thước ước lượng, danh sách ảnh cần chụp bổ sung / chụp lại và tự chấm `K1–K12`.
  - Chạy trọn bộ `check_glbs.cjs` (14/14 PASS), `check_assets.py` (42/42 PASS, `EXIF_remaining=0`), `verify_xem_thu_360.mjs` (`scrollWidth=360px`, `ready 3D=12`) và xác nhận phạm vi 100% trong `dao-tao/3d/`.

## 20/12/2026 — Sửa màu mặt trước hộp OXYTETRA 50

- Đã xác nhận nhánh `codex/3d-san-pham` ở `b82a0999`. Git theo dõi 0 tệp trong `scripts/__pycache__/` và `dao-tao/3d/.gitignore` đã có `__pycache__/` từ `a2c443f4`.
- Đã cân bằng trắng và độ sáng trên toàn mặt trước lô `KLT: 500g` từ `hop-mat-truoc-lo-500g.jpg`, dùng lại phép nắn và tọa độ cắt cũ. Chạy lại riêng mặt này bằng `step2_extract_flat_labels.py --oxytetra-front-only`.

| Phép đo trên nhãn phẳng | Trước | Sau | Ngưỡng |
|---|---:|---:|---:|
| RGB trung vị vùng giấy trắng trên và dưới | (247, 250, 253) / (211, 177, 180) | (245, 246, 248) / (246, 245, 244) | Chênh kênh < 6 |
| Chênh kênh RGB lớn nhất ở mỗi vùng | 6 / 34 | 3 / 2 | < 6 |
| Hue dải xanh tiêu đề | 235,75° | 223,93° | Đối chiếu nắp và gói |
| Lệch hue so với nắp (221,42°) / gói (223,64°) | 14,34° / 12,12° | 2,51° / 0,29° | < 8° cho mỗi ảnh |
| Độ sáng Y′ trung bình nửa trên / dưới dải tiêu đề | 73,24 / 81,11 | 89,12 / 91,15 | Chênh < 10% |
| Chênh sáng so với trung bình hai nửa | 10,20% | 2,25% | < 10% |

- Vùng đo theo tỷ lệ ảnh. Giấy trắng trên: x 3,5–17%, y 43,5–49,5%. Giấy trắng dưới: x 1,2–5,5%, y 56,5–69,5%. Dải xanh: x 4–96%, y 25,5–39,5% cho mặt hộp, y 10–85% cho nắp và y 28–39,5% cho gói. Lấy hue HSV trung vị trên các pixel mực xanh sáng tương đương (H 190–280°, S ≥ 0,38, V 145–235 trên thang 255). Đo độ sáng Y′ BT.601 ở hai nửa của dải mặt hộp, tách tại y 32,5%, dùng cùng tập pixel xanh trước và sau (V 55–235).

- Đã xuất và nén lại 2 GLB bằng Blender 5.3.1 và `compress_glbs.js`. Hộp riêng từ 0,816 lên 0,874 MiB (188 tam giác). Bộ hộp + gói từ 1,491 lên 1,550 MiB (11.652 tam giác). Đối chiếu texture trong hai GLB cho thấy chỉ ảnh màu mặt trước hộp đổi. `check_glbs.cjs` đạt 14/14.
- Đã kết xuất 6 ảnh bằng Cycles Metal ở chế độ nền, giữ thiết lập giảm loá của bộ hộp + gói. Ghép nền bằng `composite_studio_white.py`. Cả 6 ảnh RGB đúng 2.000 × 2.000 px, viền RGB (255, 255, 255). Log Blender và các phép đo lưu trong thư mục làm việc của phiên.
- Đã chạy `check_assets.py` đạt 42/42 ảnh studio, 25 ảnh gốc có `EXIF_remaining=0`. `verify_xem_thu_360.mjs` đạt ở 360 px, `scrollWidth=360`, 12 mẫu 3D, đủ 3 lựa chọn OXYTETRA và hai nút xoay đúng. Đã kiểm toàn bộ thay đổi thuộc `dao-tao/3d/`.
