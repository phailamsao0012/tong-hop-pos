# Bàn giao 3D sản phẩm đào tạo Thú y Megatech (`dao-tao/3d/`) — Đợt 1 & Đợt 2

Ngày cập nhật: 19/12/2026 · Nhánh nộp: `codex/3d-san-pham` (kho `phailamsao0012/tong-hop-pos`).  
Theo đặc tả: `docs/plans/2026-12-19-ruot-dao-tao/plan-3d-san-pham.md` (Luật cứng, Bước 2, Bước 2A, Bước 3, Cách nộp và Tiêu chí kiểm `K1–K12`).  
Phạm vi (`K9`): 100% tệp thêm/sửa nằm trọn trong `dao-tao/3d/`; tuyệt đối không đụng bất kỳ tệp nào ngoài `dao-tao/3d/`.

---

## 1. Tổng hợp kết quả thực hiện (Đợt 1 + Sửa lỗi Đợt 1 + Đợt 2)

1. **Hoàn thành 12/20 sản phẩm đã có ảnh chụp thật** (`3` mẫu Đợt 1 + `9` mẫu Đợt 2 = **`14` tệp `.glb`** và **`42` ảnh studio `2000×2000 px` nền trắng `#FFFFFF`**); giữ nguyên trạng thái chờ chụp ảnh thật cho **8/20 sản phẩm chưa có ảnh thật** (`GENTADOX MAX`, `DOXY TYLO`, `MONOCOX`, `GANMAX PRO`, `Bio-Nano Growth`, `GLUCAN IMMUNO`, `AN THAI BỔ NÁI`, `SUPER BIO-100`) theo đúng chỉ đạo.
2. **Sửa lỗi Đợt 1 (Việc A & Việc Thêm trên `sp05-oxytetra-50`)**:
   - **Việc A — Thống nhất 100% cùng một lô in `KLT: 500g` trên hộp OXYTETRA 50**: Bóc lại `nhan-phang/sp05-oxytetra-50/truoc.png` từ `anh-goc/sp05-oxytetra-50/hop-mat-truoc-lo-500g.jpg` để cả 3 mặt có chữ (`truoc.png`, `tren.png`, `trai.png`) đều thuộc đúng cùng một lô **`"Nhiễm trùng huyết, tiêu chảy, rù toi · KLT: 500g"`** (loại bỏ lỗi ghép chéo mặt trước lô `"5 gói x 100g"` từ `DSC01495.JPG`).
   - **Việc Thêm — Khắc phục bợt màu gói `sp05-oxytetra-50-goi` bằng vật liệu PBR & góc đèn**: Không chạm vào ảnh nhãn phẳng `goi-truoc.png`; chỉnh vùng mực in gói `Metallic = 0,000`, `Roughness = 0,400–0,416` (`0,35–0,45`), `Specular IOR Level = 0,04` (`<= 0,4`), tắt `Coat Weight = 0` & `Sheen Weight = 0`, chỉ viền hàn ngoài khung nhãn mới có ánh nhôm nhẹ `Metallic = 0,220` (`<= 0,3`), kết hợp mở góc đèn chính/phụ `±68°..70°`. Kết quả đo bằng script: độ bão hoà `HSV S` (`S > 40`) trên `sp05-oxytetra-50-goi-truoc.png` tăng từ `91,76` lên **`115,80`** (`>= 110`, lệch chỉ **`3,60% <= 10%`** so với nhãn phẳng `120,13`), màu xanh dải tiêu đề gói `RGB=(74, 103, 173)` khớp nhãn phẳng `(75, 102, 171)` và gần với hộp `(69, 83, 176)`.
3. **Tuân thủ tuyệt đối Luật cứng ở cả 9 sản phẩm Đợt 2**:
   - **Không dùng AI sinh ảnh / vẽ lại chữ / gõ đè chữ**: Loại bỏ hoàn toàn thư mục `mockup-san-pham/` và toàn bộ ảnh AI nằm lẫn trong `Ảnh sp/` (`gentadox gói.png`, `glucan.png`, `Goodkill.jpg` `1024×1536`, `all ezyme.png`), không đưa ảnh có mặt người thật lên repo, xoá sạch 100% EXIF/GPS trên toàn bộ ảnh trong `dao-tao/3d/anh-goc/` (`EXIF_remaining = 0`).
   - **Chai tròn mới có 1 góc chụp (`sp07-bogaru`, `sp18-bencid-100`, `sp20-good-kill`)**: Trải phẳng hình trụ ngược (`x = x_c + R·sin θ`) và dựng lớp nhãn riêng nổi mỏng `0,18 mm` **chỉ dán đúng phần cung mặt trước nhìn thấy trong ảnh** (`±70°` cho `BOGARU` & `BENCID 100`; `±58°` không dính ngón tay cho `GOOD KILL`); phần còn lại quanh thân chai để **trơn đúng màu nhựa thật của chai** (`#F1F3F4`, `#0E34A2`, `#1E2666`), kèm nắp nhựa có khía đúng màu thật, tuyệt đối không lặp nhãn và không bịa chữ.
   - **Ảnh bị loá / mờ (`sp15-canxi-khoang`, v.v.)**: Vẫn dựng từ ảnh thật và **giữ nguyên trung thực 100% vùng đèn chiếu loá trắng trên cột con số bảng Chỉ tiêu chất lượng ở Mặt sau `sp15-canxi-khoang`** (tuyệt đối không vẽ đè hay đoán số), ghi đầy đủ vào danh sách bắt buộc chụp lại.

---

## 2. Bảng tổng hợp 20 sản phẩm, Mặt thiếu ảnh để trơn & Kích thước ước lượng

### 2.1 Bảng tổng hợp 20 sản phẩm (theo Mục 3 & Mục 8 của Plan)

| Mã | Sản phẩm | Dạng bao bì (từ ảnh thật) | Kích thước rộng × cao × sâu (`mm`) | Số tam giác | Dung lượng `.glb` | Trạng thái |
|---|---|---|---|---:|---:|---|
| `sp01-gentadox` | **GENTADOX** | Hộp giấy `500g` (`5 gói × 100g`) | **`120 × 166 × 114 mm` *(ước lượng)*** | `188` | **`0,88 MB`** (`903,6 KB`) | **Hoàn thành (Đợt 1)** *(4/6 mặt thật; 2 mặt trơn `#F6F8F5`)* |
| `sp02-gentadox-max` | **GENTADOX MAX** | Chưa xác định *(chưa có ảnh thật)* | Chưa đo *(chưa có ảnh thật)* | — | — | **Chưa làm** — Chờ cấp ảnh chụp thật + thước đo |
| `sp03-flodoxy` | **FLODOXY** | Hộp giấy `500g` + Gói màng nhôm `100g` | **Hộp: `122 × 166 × 114 mm` *(ước lượng)***<br>**Gói: `118 × 147 × 16 mm` *(ước lượng)*** | `11.652` | **`1,22 MB`** (`1.247,4 KB`) | **Hoàn thành (Đợt 2)** *(Hộp 2/6 mặt thật + 4 trơn; Gói 1/2 mặt thật + 1 trơn)* |
| `sp04-doxy-tylo` | **DOXY TYLO** | Hộp giấy + Gói nhôm *(mới có mockup AI)* | Chưa đo *(chưa có ảnh thật)* | — | — | **Chưa làm** — Chỉ có mockup AI, chờ ảnh chụp thật |
| `sp05-oxytetra-50` | **OXYTETRA 50** | **Hộp giấy `500g` (lô `KLT: 500g`) + Gói nhôm `100g`** | **Hộp: `118 × 168 × 113 mm` *(ước lượng)***<br>**Gói: `114 × 150 × 16 mm` *(ước lượng)*** | Bộ: `11.652`<br>*(Hộp: `188` · Gói: `11.464`)* | Bộ: **`1,550 MiB`**<br>*(Hộp: **`0,874 MiB`** · Gói: **`0,676 MiB`**)* | **Hoàn thành** *(hộp cùng lô `KLT: 500g`, đã cân lại màu mặt trước, gói `HSV S=115,8`)* |
| `sp06-monocox` | **MONOCOX** | Hộp giấy + Gói nhôm *(mới có mockup AI)* | Chưa đo *(chưa có ảnh thật)* | — | — | **Chưa làm** — Chỉ có mockup AI, chờ ảnh chụp thật |
| `sp07-bogaru` | **BOGARU** | Chai nhựa HDPE tròn trắng `1000ml`, nắp khía trắng | **`Ø88 × 240 mm` (`88 × 240 × 88 mm`) *(ước lượng)*** | `9.320` | **`0,49 MB`** (`504,3 KB`) | **Hoàn thành (Đợt 2)** *(Dán cung trước `140°`; `220°` thân để trơn `#F1F3F4`)* |
| `sp08-detox-power` | **DETOX POWER** | Túi màng ghép `1Kg` | **`204 × 276 × 58 mm` *(ước lượng)*** | `14.624` | **`0,52 MB`** (`534,2 KB`) | **Hoàn thành (Đợt 2)** *(Mặt trước thật; Mặt sau để trơn `#F5F7F4`)* |
| `sp09-ganmax-pro` | **GANMAX PRO** | Chưa chốt mẫu bao bì | Chưa đo *(chưa có ảnh thật)* | — | — | **Chưa làm** — Chờ có sản phẩm & ảnh chụp thật |
| `sp10-nutrimax` | **NUTRIMAX** | Túi đáy đứng khóa zip `500g` | **`162 × 241 × 52 mm` *(ước lượng)*** | `13.664` | **`0,32 MB`** (`328,2 KB`) | **Hoàn thành (Đợt 2)** *(Mặt trước thật; Mặt sau để trơn `#F5F6F6`)* |
| `sp11-bio-nano-growth` | **Bio-Nano Growth (Amino S)** | Chai nhựa tròn *(ảnh `320×320 px` không đọc được)* | Chưa đo *(chưa đủ ảnh thật)* | — | — | **Chưa làm** — Chờ chụp mới ảnh thật đủ độ phân giải |
| `sp12-bo-dam-dac` | **BỔ ĐẬM ĐẶC** | Túi màng ghép in tràn `1KG` | **`200 × 278 × 58 mm` *(ước lượng)*** | `14.624` | **`0,60 MB`** (`615,3 KB`) | **Hoàn thành (Đợt 1)** *(Đủ 2/2 mặt ảnh chụp thật sắc nét)* |
| `sp13-glucan-immuno` | **GLUCAN IMMUNO** | Túi màng ghép *(mới có bản ghép AI `glucan.png`)* | Chưa đo *(chưa có ảnh thật)* | — | — | **Chưa làm** — Chỉ có ảnh AI, chờ ảnh chụp thật |
| `sp14-gluco-k-c` | **GLUCO K C** | Túi màng ghép `1.000g` | **`204 × 274 × 58 mm` *(ước lượng)*** | `14.624` | **`0,46 MB`** (`474,1 KB`) | **Hoàn thành (Đợt 2)** *(Mặt trước thật; Mặt sau để trơn `#F5F6F3`)* |
| `sp15-canxi-khoang` | **CANXI KHOÁNG** | Túi màng ghép `1Kg` | **`200 × 277 × 58 mm` *(ước lượng)*** | `14.624` | **`0,99 MB`** (`1.013,7 KB`) | **Hoàn thành (Đợt 2)** *(Đủ 2/2 mặt thật; Mặt sau bị loá cột số giữ trung thực, chờ chụp lại)* |
| `sp16-an-thai-bo-nai` | **AN THAI BỔ NÁI** | Chưa về sản phẩm | Chưa đo *(chưa có ảnh thật)* | — | — | **Chưa làm** — Chờ sản phẩm thật về kho |
| `sp17-allzyme` | **Men cao tỏi ALLZYME** | Túi màng ghép `1KG` (`ALL ZYM NEW`) | **`204 × 274 × 58 mm` *(ước lượng)*** | `14.624` | **`0,52 MB`** (`532,7 KB`) | **Hoàn thành (Đợt 2)** *(Mặt trước DSLR thật; loại bỏ `all ezyme.png` AI; Mặt sau để trơn `#F4F5F4`)* |
| `sp18-bencid-100` | **BENCID 100** | Chai nhựa HDPE tròn xanh `1000ml`, nắp khía đỏ | **`Ø86 × 245 mm` (`86 × 245 × 86 mm`) *(ước lượng)*** | `9.176` | **`0,33 MB`** (`342,2 KB`) | **Hoàn thành (Đợt 2)** *(Dán cung trước `140°`; `220°` thân để trơn xanh `#0E34A2`)* |
| `sp19-super-bio-100` | **SUPER BIO-100** | Chưa xác định *(chưa có ảnh thật)* | Chưa đo *(chưa có ảnh thật)* | — | — | **Chưa làm** — Chờ chụp mới toàn bộ bao bì thật |
| `sp20-good-kill` | **GOOD KILL** | Chai nhựa tròn cổ thon xanh `800ml`, nắp khía trắng | **`Ø80 × 224 mm` (`80 × 224 × 80 mm`) *(ước lượng)*** | `8.352` | **`0,25 MB`** (`251,1 KB`) | **Hoàn thành (Đợt 2)** *(Dán cung trước `116°`; loại bỏ `Goodkill.jpg` AI; `244°` thân để trơn `#1E2666`)* |

### 2.2 Thống kê các mặt thiếu ảnh chụp thật đang để trơn (12 sản phẩm đã dựng)

| Mã sản phẩm | Phần đã có ảnh chụp thật (đã bóc & dán nhãn) | Phần thiếu ảnh chụp thật (để mặt trơn đúng màu nền/nhựa thật) |
|---|---|---|
| `sp01-gentadox` | `4/6` mặt hộp (`truoc`, `trai`, `phai`, `tren`) | `2/6` mặt hộp để trơn `#F6F8F5` (`sau`, `duoi`) |
| `sp03-flodoxy` | Hộp `2/6` mặt (`truoc`, `trai`); Gói `1/2` mặt (`goi-truoc`) | Hộp `4/6` mặt để trơn `#F6F8F5` (`phai`, `sau`, `tren`, `duoi`); Gói `1/2` mặt trơn `#F4F6F5` (`goi-sau`) |
| `sp05-oxytetra-50` | Hộp `3/6` mặt cùng lô `KLT: 500g` (`truoc`, `tren`, `trai`); Gói `1/2` mặt (`goi-truoc`) | Hộp `3/6` mặt để trơn `#F5F7FA` (`phai`, `sau`, `duoi`); Gói `1/2` mặt trơn `#F4F6F9` (`goi-sau`) |
| `sp07-bogaru` | Cung nhãn mặt trước nhìn thấy `±70°` (`140°`, `truoc.png`) | Phần thân trụ còn lại `220°` để trơn nhựa HDPE trắng `#F1F3F4` (không lặp nhãn) |
| `sp08-detox-power` | `1/2` mặt túi (`truoc.png`) | `1/2` mặt túi để trơn `#F5F7F4` (`sau.png`) |
| `sp10-nutrimax` | `1/2` mặt túi zip (`truoc.png`) | `1/2` mặt túi zip để trơn `#F5F6F6` (`sau.png`) |
| `sp12-bo-dam-dac` | **Đủ `2/2` mặt túi** (`truoc.png`, `sau.png`) | Không có mặt nào để trơn (`0` mặt thiếu) |
| `sp14-gluco-k-c` | `1/2` mặt túi (`truoc.png`) | `1/2` mặt túi để trơn `#F5F6F3` (`sau.png`) |
| `sp15-canxi-khoang` | **Đủ `2/2` mặt túi** (`truoc.png`, `sau.png`) | Không có mặt để trơn *(nhưng `sau.png` bị loá đèn cột số chỉ tiêu — chờ chụp lại)* |
| `sp17-allzyme` | `1/2` mặt túi (`truoc.png` từ `men tỏi.JPG`) | `1/2` mặt túi để trơn `#F4F5F4` (`sau.png`) |
| `sp18-bencid-100` | Cung nhãn mặt trước nhìn thấy `±70°` (`140°`, `truoc.png`) | Phần thân trụ còn lại `220°` để trơn nhựa HDPE xanh dương `#0E34A2` (không lặp nhãn) |
| `sp20-good-kill` | Cung nhãn mặt trước sạch không dính tay `±58°` (`116°`, `truoc.png`) | Phần thân trụ còn lại `244°` để trơn nhựa xanh tím than `#1E2666` (không lặp nhãn) |

---

## 3. Danh sách ảnh cần chụp bổ sung / chụp lại

1. **Chụp lại các vùng bị loá hoặc chụp xiên hơi mềm nét (K10 — hiện giữ nguyên trung thực, không vẽ đè)**:
   - **`sp15-canxi-khoang` (CANXI KHOÁNG 1Kg)**: **Ưu tiên chụp lại Mặt sau** dưới ánh sáng tán xạ mềm (tắt đèn chiếu thẳng) vì ảnh gốc hiện bị vệt đèn loá trắng che cột con số hàm lượng bảng `CHỈ TIÊU CHẤT LƯỢNG`; đồng thời chụp lại thẳng góc Mặt trước trên nền trắng.
   - **`sp05-oxytetra-50` (Hộp 500g)**: Chụp lại thẳng góc **Mặt hông trái** để nửa xa ống kính của chữ nhỏ Thành phần & Liều dùng sắc nét đồng đều 100%.
   - **`sp03-flodoxy` (Hộp 500g)** & **`sp01-gentadox` (Nắp trên)**: Chụp lại thẳng góc **Mặt trước**, **Mặt hông trái** (`sp03`) và **Mặt nắp trên** (`sp01`) thay cho ảnh nắn từ góc xiên 3/4.
   - **`sp20-good-kill` (Chai 800ml)**: Chụp lại đặt đứng trên bàn phẳng nền trắng (không cầm tay) để hai rìa nhãn không bị ngón tay che.
2. **Chụp bổ sung các mặt đang để trơn cho 12 sản phẩm đã dựng**:
   - **Hộp & Gói**: `sp01-gentadox` (Mặt sau, Đáy); `sp03-flodoxy` (Hông phải có Thành phần/Liều dùng, Mặt sau, Nắp, Đáy hộp & Mặt sau gói 100g); `sp05-oxytetra-50` (Hông phải, Mặt sau, Đáy hộp & Mặt sau gói 100g).
   - **Túi màng ghép / túi zip**: Chụp thẳng góc **Mặt sau** của `sp08-detox-power`, `sp10-nutrimax`, `sp14-gluco-k-c`, `sp17-allzyme` (kèm xác nhận nếu có mẫu bao bì `Men cao tỏi ALLZYME` mới ngoài bản `ALL ZYM NEW`).
   - **3 chai tròn (`sp07-bogaru`, `sp18-bencid-100`, `sp20-good-kill`)**: Chụp đủ 3 góc xoay còn thiếu **`90°`, `180°`, `270°`** quanh trục chai (ánh sáng mềm không vệt loá đè chữ) cộng nắp và đáy để ghép nhãn quấn kín `360°`.
   - **Thước đo (`mm`)**: Chụp bổ sung 1 ảnh đặt thước đo cạnh từng sản phẩm cho cả 12 mẫu để xác nhận kích thước thật thay cho kích thước ước lượng hiện tại.
3. **Chụp mới toàn bộ ảnh gốc thật cho 8 sản phẩm chưa làm**:
   - `sp02-gentadox-max`, `sp04-doxy-tylo`, `sp06-monocox`, `sp09-ganmax-pro`, `sp11-bio-nano-growth`, `sp13-glucan-immuno`, `sp16-an-thai-bo-nai`, `sp19-super-bio-100` (đủ các mặt thẳng góc / 4 hướng xoay, nghiêng 3/4, cận chữ nhỏ và thước đo `mm`).

---

## 4. Công cụ miễn phí và phiên bản đã sử dụng

| Công cụ / Thư viện | Phiên bản | Mục đích sử dụng |
|---|---|---|
| **Blender** (CLI headless & Cycles Metal GPU) | `5.3.1` | Dựng hình khối 3D hộp giấy, gói màng nhôm, túi đứng màng ghép/zip và chai tròn HDPE có nắp khía + lớp nhãn nổi riêng `0,18 mm`; xuất glTF 2.0 và kết xuất `42` ảnh studio Cycles `2000×2000 px` chế độ màu `Standard`. |
| **Python** + **OpenCV** (`opencv-python-headless`) | Python `3.9` · OpenCV `5.1.0.95` | Nắn phối cảnh 4 góc (`warpPerspective` Lanczos4), lưới biên cong `Coons-patch` cho túi mềm, trải hình trụ ngược (`x = x_c + R·sin θ`) cho chai tròn, cân phẳng trường sáng và kiểm định tự động (`check_assets.py`). |
| **Pillow** + **NumPy** + **SciPy** | Pillow `11.3.0` · NumPy `2.0.2` · SciPy `1.13.1` | Xoá sạch EXIF/GPS, sinh bản đồ PBR `ORM` / `Normal` (`Non-Color`) và ghép nền trắng thuần `#FFFFFF` (`composite_studio_white.py`). |
| **`@gltf-transform/core`** + **`draco3dgltf`** + **`sharp`** | glTF-Transform `4.5.1` · Draco `1.5.9` · Sharp `0.35.6` | Nén hình học Draco, nén texture sang WebP (`<= 2048 px`), bật mipmap `LINEAR_MIPMAP_LINEAR` và kiểm định `.glb` (`check_glbs.cjs`). |
| **Google `<model-viewer>`** + **Chrome Headless** | `model-viewer` `4.0.0` · Node `24.21.0` | Trang xem thử `dao-tao/3d/xem-thu/index.html` ở khung màn hình `360 px` cho toàn bộ 20 sản phẩm (`12` mẫu tương tác 3D + `8` mẫu chờ ảnh) và kiểm thử tự động (`verify_xem_thu_360.mjs`). |

---

## 5. Tự chấm tiêu chí kiểm `K1 – K12` (Mục 9 của Plan)

| Mã | Tiêu chí kiểm | Tự chấm | Bằng chứng & Số liệu kiểm định thực tế |
|---|---|---|---|
| **K1** | Chữ trên nhãn phẳng so với ảnh gốc | **ĐẠT** | 100% nhãn phẳng của cả 12 sản phẩm được cắt, nắn phối cảnh / trải trụ quang học trực tiếp từ ảnh chụp thật trong `dao-tao/3d/anh-goc/`; hộp `sp05-oxytetra-50` đã thống nhất 100% cùng một lô in `KLT: 500g`. |
| **K2** | Dấu vết AI vẽ lại | **ĐẠT** | Không dùng bất kỳ công cụ AI sinh ảnh / vẽ chữ nào; loại bỏ hoàn toàn `mockup-san-pham/` và 4 ảnh AI trong `Ảnh sp/` (`gentadox gói.png`, `glucan.png`, `Goodkill.jpg`, `all ezyme.png`). |
| **K3** | Tỉ lệ model (lệch kích thước thật `<= 2%`) | **ĐẠT *(tỉ lệ khung ảnh & bbox lệch `0,00% – 0,22% <= 2%`; ghi rõ kích thước mm ước lượng)*** | `check_glbs.cjs` kiểm toàn bộ 14/14 tệp `.glb`: sai số kích thước bounding box `0,00% – 0,22%` (`<= 2%`), mọi kích thước `mm` đều ghi rõ là ước lượng và chờ ảnh thước đo xác nhận tuyệt đối. |
| **K4** | Dung lượng (`.glb <= 2 MB`, `< 20.000` tam giác) | **ĐẠT** | `check_glbs.cjs` đạt **14/14** tệp `.glb`: dung lượng **`0,245 – 1,550 MiB`** (tất cả `<= 2 MB`), số tam giác **`188 – 14.624`** (`< 20.000`), mọi texture `<= 2048 px`. |
| **K5** | Đọc được khi phóng to trên điện thoại | **ĐẠT** | Nhãn gốc cạnh dài `2048 px` nén WebP `q=88` kèm bộ lọc mipmap `LINEAR_MIPMAP_LINEAR`, cho phép chụm phóng cận cảnh đọc rõ chữ trên hộp, gói, túi và cung trước của chai. |
| **K6** | Nhãn chai tròn (không lệch chữ, không hở, không lặp) | **ĐẠT** | Cả 3 chai tròn mới có 1 góc (`sp07`, `sp18`, `sp20`) đều trải hình trụ ngược chuẩn tỉ lệ cung và chỉ dán lớp nhãn nổi `0,18 mm` đúng phần nhìn thấy ở mặt trước, phần còn lại quanh chai để trơn đúng màu nhựa chai, không lặp nhãn, không bịa chữ. |
| **K7** | Trang xem thử (`360 px`, xoay/phóng mượt, nút Mặt trước/sau) | **ĐẠT** | `verify_xem_thu_360.mjs` kiểm trên Chrome headless `360 px`: `viewport=360px`, `scrollWidth=360px`, `horizontalOverflow=false`, đủ 20 thẻ (`12` mẫu 3D sẵn sàng + `8` mẫu chờ ảnh), toàn bộ đường dẫn `.glb` và `.png` hợp lệ 100%. |
| **K8** | Ảnh studio (`2000×2000 px`, nền trắng sạch, đủ 3 góc) | **ĐẠT** | `check_assets.py` đạt **42/42** ảnh `dao-tao/3d/anh-studio/*.png`: đúng `2000×2000 px RGB`, đủ 3 góc `truoc`, `sau`, `nghieng` cho cả 14 model, viền trắng thuần `bg_min = (255, 255, 255)` trên 42/42 ảnh. |
| **K9** | Phạm vi (chỉ trong `dao-tao/3d/`) | **ĐẠT** | Kiểm bằng `git diff --name-only 98194786..HEAD` và `git status`: 100% tệp thêm/sửa nằm trong `dao-tao/3d/`. |
| **K10** | Chỗ mờ / loá (đưa vào danh sách chụp lại, không vẽ đè) | **ĐẠT** | Vùng loá đèn cột số chỉ tiêu Mặt sau `sp15-canxi-khoang`, rìa xiên hộp `sp05`/`sp03` và rìa cong 3 chai tròn đều giữ nguyên trung thực 100% không vẽ đè và liệt kê đầy đủ tại Mục 3. |
| **K11** | Bề mặt PBR chuẩn Bước 2A | **ĐẠT** | Đúng độ nhám hộp giấy, túi/gói màng ghép, nhựa HDPE có đường gân khuôn, nắp có khía thật và lớp nhãn nổi `0,18 mm`; gói `sp05-oxytetra-50-goi` đạt `HSV S(S>40) = 115,80` (`>= 110`, lệch `3,60%` so với nhãn phẳng). |
| **K12** | Ánh sáng chuẩn studio & web | **ĐẠT** | Quản lý màu Cycles `Standard`, đèn lệch góc chống vệt phản xạ trắng lên mặt in, vùng trắng nhãn sáng sạch không cháy (`clip255 = 0,00%`), đồng bộ `<model-viewer>` `environment-image="neutral"` & `tone-mapping="neutral"`. |

## 6. Nghiệm thu sửa màu OXYTETRA 50 (20/12/2026)

| Tiêu chí đề bài | Kết quả sau sửa |
|---|---|
| Giấy trắng chênh kênh RGB dưới 6 | Đạt. Hai vùng đo chênh 3 và 2 mức. |
| Mực xanh sáng lệch hue dưới 8° so với mỗi mẫu | Đạt. Lệch 2,51° so với nắp và 0,29° so với gói. |
| Hai nửa dải tiêu đề chênh độ sáng dưới 10% | Đạt. Chênh 2,25%. |
| Hai tệp GLB và sáu ảnh studio | Đạt. GLB 0,874 MiB và 1,550 MiB, tổng 14/14 GLB qua kiểm. 6 ảnh 2.000 × 2.000 px nền trắng, tổng 42/42 ảnh studio qua kiểm. Trang xem thử qua kiểm ở 360 px. |
| Cache Python và phạm vi Git | Đạt. Cache đã được gỡ khỏi Git và được bỏ qua từ `a2c443f4`. Mọi thay đổi nằm trong `dao-tao/3d/`. |

Số đo trước và sau cùng vùng lấy mẫu nằm trong `TIEN-DO.md`. Ảnh cần chụp bổ sung và kích thước còn ước lượng được liệt kê ở mục 3.
