# Bàn giao 3D sản phẩm đào tạo Thú y Megatech (`dao-tao/3d/`)

Ngày thực hiện: 19/12/2026 · Nhánh nộp: `codex/3d-san-pham` (tách từ `codex/dao-tao` @ `73300a06`, nối tiếp commit Bước 1 `35464166`).  
Theo đặc tả: `docs/plans/2026-12-19-ruot-dao-tao/plan-3d-san-pham.md` (Luật cứng, Bước 2, Bước 2A, Bước 3, Cách nộp và Tiêu chí kiểm `K1–K12`).  
Phạm vi: Toàn bộ tệp thêm/sửa nằm trọn trong `dao-tao/3d/`; tuyệt đối không đụng bất kỳ tệp nào ngoài `dao-tao/3d/` và không làm 17 sản phẩm Đợt 2 khi chưa duyệt mẫu Đợt 1.

---

## 1. Tổng hợp những việc đã thực hiện ở Đợt 1 (3 mẫu sản phẩm)

1. **Nguồn ảnh & Tuân thủ Luật cứng**:
   - Chỉ sử dụng **ảnh chụp thật** trong `Downloads/NÔNG NGHIỆP/Ảnh sp` (chế độ chỉ đọc, không sửa/xoá thư mục gốc).
   - **Tuyệt đối không dùng ảnh trong `mockup-san-pham/`** và loại bỏ luôn các ảnh AI ghép/làm sạch nằm lẫn trong `Ảnh sp/` (`gentadox gói.png`, `glucan.png`, `Goodkill.jpg`, `all ezyme.png`) vì chữ liều dùng, hoạt chất (`Oxyteracytine HCl`) và địa chỉ (`Forest Street`) bị AI làm sai lệch.
   - **Không dùng bất kỳ công cụ AI sinh ảnh / vẽ lại chữ nào**. Chỉ nắn phối cảnh 4 góc (`OpenCV warpPerspective` nội suy `Lanczos4`), trải phẳng biên túi mềm, cân phẳng trường sáng nền giấy và hiệu chuẩn cân bằng trắng tuyến tính thuần quang học.
   - Sao chép 13 ảnh gốc của 3 mẫu vào `dao-tao/3d/anh-goc/`, chuẩn hoá chiều xoay, xoá sạch 100% metadata EXIF/GPS cá nhân (`EXIF_remaining = 0`), không đưa lên repo ảnh có mặt người thật (`thầy thanh.jpg`, `thầy. oxy.jpg`).
2. **Bóc nhãn phẳng (`dao-tao/3d/nhan-phang/`)**:
   - Xuất 16 tệp PNG `sRGB` cạnh dài tối đa `2048 px` kèm 3 tệp `ghi-chu.md` cho `sp01-gentadox/`, `sp05-oxytetra-50/`, `sp12-bo-dam-dac/`.
   - Mặt nào chưa có ảnh chụp thật đều để **mặt trơn đúng màu nền bao bì thật** (chi tiết tại Mục 2.2); vùng chữ nhỏ chụp xiên hơi mờ giữ nguyên trung thực và đưa vào danh sách chụp lại (Mục 4).
3. **Dựng model 3D & Bề mặt PBR (`dao-tao/3d/mo-hinh/`)**:
   - Dựng trong Blender `5.3.1` đúng kích thước mm: hộp giấy bo cạnh `0,8 mm` pháp tuyến phẳng; gói màng nhôm `100g` và túi màng ghép `1KG` thân phồng tự nhiên theo trọng lượng bột, mép hàn nhiệt dẹt trên – dưới, túi `1KG` có rãnh xé hai bên.
   - Vật liệu `Principled BSDF` chuẩn Bước 2A: tách bản đồ gộp kênh `ORM` (`Non-Color`: `R=Occlusion`, `G=Roughness`, `B=Metallic`) và `Normal` (`Non-Color`). Chỉ gán `Metallic = 0,92–1,0` bằng mặt nạ cho đúng vùng nhũ vàng `GMP WHO` và tem hologram chống hàng giả QR; thêm thớ giấy mịn, rãnh nắp hộp, vân caro mép hàn gói `100g` và vân ép nhiệt ngang túi `1KG`.
   - Nén hình học Draco + nén texture WebP (`<= 2048 px`) + gắn bộ lọc mipmap `LINEAR_MIPMAP_LINEAR` cho **5 tệp `.glb`** (`0,601 – 1,617 MB`, tất cả `<= 2 MB` và `< 15.000` tam giác).
4. **Kết xuất 15 ảnh Studio `2000 × 2000 px` (`dao-tao/3d/anh-studio/`)**:
   - Kết xuất bằng **Blender Cycles** với 3 đèn mềm chữ nhật (Key lệch `+52°`, Fill đối diện `-54°` yếu hơn, Rim sau lưng `+158°` — nằm ngoài nón phản xạ gương ở góc `0°`/`180°` nên không gây vệt loá che chữ), quản lý màu chế độ **`Standard`** (không dùng Filmic/AgX).
   - Đủ 3 góc (`-truoc.png`, `-sau.png`, `-nghieng.png`) cho cả 5 tệp model (`15` ảnh PNG `2000×2000 px` RGB), nền trắng sạch liền mạch `#FFFFFF` (`border_min = (255, 255, 255)` trên cả 15/15 ảnh), vùng nhãn trắng sáng sạch (`p95 = 240–253`, `clip255 = 0,00%`), bóng đổ mềm tự nhiên dưới chân.
5. **Trang xem thử tĩnh `360 px` (`dao-tao/3d/xem-thu/index.html`)**:
   - Dùng Google `<model-viewer>` `4.0.0`, hiển thị đầy đủ lưới 20 sản phẩm (3 mẫu Đợt 1 tương tác 3D + 17 sản phẩm Đợt 2 ghi rõ trạng thái chờ), riêng `sp05-oxytetra-50` có thanh chuyển nhanh `Bộ Hộp + Gói` / `Riêng Hộp 500g` / `Riêng Gói 100g`.
   - Hỗ trợ kéo xoay 360°, chụm 2 ngón phóng to đọc liều dùng, nút `"Mặt trước"` và `"Mặt sau"` quay chuẩn về góc đọc nhãn, hiện ảnh studio làm `poster` khi tải, ánh sáng & `tone-mapping="neutral"`, màu chủ đạo `#186932` & `#7dbe34`, kiểm thử Chrome headless khung `360 px` đạt `scrollWidth = 360 px` (không có thanh kéo ngang).
   - Chưa làm điểm chạm `"Thành phần"`, `"Liều dùng"` và chưa gắn vào web đào tạo theo đúng yêu cầu Đợt 1.

---

## 2. Bảng tổng hợp 20 sản phẩm, Mặt thiếu ảnh để trơn & Kích thước ước lượng

### 2.1 Bảng tổng hợp 20 sản phẩm (theo Mục 3 & Mục 8 của Plan)

| Mã | Sản phẩm | Dạng bao bì (từ ảnh thật) | Kích thước rộng × cao × sâu (`mm`) | Số tam giác | Dung lượng `.glb` | Trạng thái |
|---|---|---|---|---:|---:|---|
| `sp01-gentadox` | **GENTADOX** | Hộp giấy `500g` (`5 gói × 100g`) | **`120 × 166 × 114 mm` *(ước lượng)*** | `188` | **`0,88 MB`** (`903,6 KB`) | **Hoàn thành Đợt 1** *(4/6 mặt ảnh thật; 2 mặt trơn `#F6F8F5`)* |
| `sp02-gentadox-max` | **GENTADOX MAX** | Chưa xác định *(chưa có ảnh thật)* | Chưa đo *(thiếu ảnh & thước)* | — | — | Đợt 2 — Chờ chụp mới toàn bộ ảnh thật + thước đo |
| `sp03-flodoxy` | **FLODOXY** | Hộp giấy `500g` + Gói nhôm `100g` | Chưa đo *(thiếu thước)* | — | — | Đợt 2 — Chờ chụp bổ sung các mặt thiếu + thước đo |
| `sp04-doxy-tylo` | **DOXY TYLO** | Hộp giấy + Gói nhôm | Chưa đo *(chưa có ảnh thật)* | — | — | Đợt 2 — Mới có mockup AI, chờ cấp ảnh chụp thật gốc |
| `sp05-oxytetra-50` | **OXYTETRA 50** | **Hộp giấy `500g` + Gói màng nhôm `100g`** | **Hộp: `118 × 168 × 113 mm` *(ước lượng)***<br>**Gói: `114 × 150 × 16 mm` *(ước lượng)*** | Bộ hộp+gói: `11.652`<br>*(Hộp: `188` · Gói: `11.464`)* | Bộ hộp+gói: **`1,62 MB`** (`1.655,8 KB`)<br>*(Hộp: **`0,94 MB`** / `963,3 KB` · Gói: **`0,68 MB`** / `692,8 KB`)* | **Hoàn thành Đợt 1** *(Hộp 3/6 mặt thật + 3 mặt trơn `#F5F7FA`; Gói 1/2 mặt thật + 1 mặt trơn `#F4F6F9`)* |
| `sp06-monocox` | **MONOCOX** | Hộp giấy `500g` + Gói nhôm `100g` | Chưa đo *(chưa có ảnh thật)* | — | — | Đợt 2 — Mới có mockup AI, chờ cấp ảnh chụp thật gốc |
| `sp07-bogaru` | **BOGARU** | Chai nhựa HDPE tròn `1000ml` | Chưa đo *(thiếu 3 góc xoay & thước)* | — | — | Đợt 2 — Mới có 1 góc `0°`, chờ chụp thêm `90°`, `180°`, `270°` |
| `sp08-detox-power` | **DETOX POWER** | Túi màng ghép hàn phẳng `1Kg` | Chưa đo *(thiếu mặt sau & thước)* | — | — | Đợt 2 — Đã có Mặt trước thật, chờ chụp Mặt sau + thước |
| `sp09-ganmax-pro` | **GANMAX PRO** | Chưa chốt mẫu bao bì | Chưa đo | — | — | Đợt 2 — Chờ chốt mẫu sản phẩm thật |
| `sp10-nutrimax` | **NUTRIMAX** | Túi đáy đứng khóa zip `500g` | Chưa đo *(thiếu mặt sau & thước)* | — | — | Đợt 2 — Đã có Mặt trước thật `500g`, chờ Mặt sau + thước |
| `sp11-bio-nano-growth` | **Bio-Nano Growth (Amino S)** | Chai nhựa tròn trắng | Chưa đo *(ảnh hiện tại `320×320 px`)* | — | — | Đợt 2 — Chờ chụp mới toàn bộ 4 hướng quanh chai + thước |
| `sp12-bo-dam-dac` | **BỔ ĐẬM ĐẶC** | Túi màng ghép in tràn `1KG` | **`200 × 278 × 58 mm` *(ước lượng)*** | `14.624` | **`0,60 MB`** (`615,3 KB`) | **Hoàn thành Đợt 1** *(Đủ 2/2 mặt ảnh chụp thật sắc nét; chờ ảnh thước đo)* |
| `sp13-glucan-immuno` | **GLUCAN IMMUNO** | Túi màng ghép `1Kg` | Chưa đo *(chưa có ảnh thật)* | — | — | Đợt 2 — Mới có bản ghép AI, chờ cấp ảnh chụp thật gốc |
| `sp14-gluco-k-c` | **GLUCO K C** | Túi màng ghép `1.000g` | Chưa đo *(thiếu mặt sau & thước)* | — | — | Đợt 2 — Đã có Mặt trước thật, chờ Mặt sau + thước |
| `sp15-canxi-khoang` | **CANXI KHOÁNG** | Túi màng ghép `1Kg` | Chưa đo *(ảnh bị loá cột chỉ tiêu)* | — | — | Đợt 2 — Chờ chụp lại 2 mặt không bị đèn chiếu loá + thước |
| `sp16-an-thai-bo-nai` | **AN THAI BỔ NÁI** | Chưa về sản phẩm | Chưa đo | — | — | Đợt 2 — Chờ có sản phẩm thật |
| `sp17-allzyme` | **Men cao tỏi ALLZYME** | Túi màng ghép `1KG` | Chưa đo *(cần chốt mẫu nhãn)* | — | — | Đợt 2 — Chờ chốt bản `NEW` / `CAO TỎI` & chụp đủ 2 mặt + thước |
| `sp18-bencid-100` | **BENCID 100** | Chai nhựa HDPE xanh `1000ml` | Chưa đo *(thiếu 3 góc xoay & thước)* | — | — | Đợt 2 — Mới có 1 góc `0°`, chờ chụp thêm `90°`, `180°`, `270°` |
| `sp19-super-bio-100` | **SUPER BIO-100** | Chưa xác định *(chưa có ảnh thật)* | Chưa đo | — | — | Đợt 2 — Chờ chụp mới toàn bộ bao bì thật + thước đo |
| `sp20-good-kill` | **GOOD KILL** | Chai nhựa xanh `800ml` / `430ml` | Chưa đo *(cần chốt quy cách)* | — | — | Đợt 2 — Chờ chốt quy cách & chụp đủ 4 hướng quanh chai + thước |

### 2.2 Thống kê chi tiết các mặt thiếu ảnh chụp thật đang để trơn

| Mẫu sản phẩm | Các mặt đã có ảnh chụp thật (đã bóc & dán nhãn) | Các mặt thiếu ảnh chụp thật (đang để mặt trơn đúng màu nền thật) | Lý do & Cam kết Luật cứng |
|---|---|---|---|
| `sp01-gentadox` (Hộp giấy 500g) | **4/6 mặt**: Mặt trước (`truoc.png`), Hông trái (`trai.png`), Hông phải (`phai.png`), Nắp trên (`tren.png`) | **2/6 mặt để trơn (`#F6F8F5`)**: Mặt sau (`sau.png`), Mặt đáy (`duoi.png`) | Kho ảnh thật chưa có góc chụp Mặt sau và Mặt đáy hộp GENTADOX; không lấy từ `07-gentadox-hop.png` (mockup AI). |
| `sp05-oxytetra-50` — Hộp giấy 500g | **3/6 mặt**: Mặt trước (`truoc.png`), Nắp trên (`tren.png`), Hông trái (`trai.png`) | **3/6 mặt để trơn (`#F5F7FA`)**: Hông phải (`phai.png`), Mặt sau (`sau.png`), Mặt đáy (`duoi.png`) | Kho ảnh thật chỉ có góc chính diện và góc nghiêng 3/4 nhìn thấy Mặt trước + Nắp trên + Hông trái; để trơn 3 mặt khuất. |
| `sp05-oxytetra-50` — Gói màng nhôm 100g | **1/2 mặt**: Mặt trước gói (`goi-truoc.png`) | **1/2 mặt để trơn (`#F4F6F9`)**: Mặt sau gói (`goi-sau.png`) | Kho ảnh thật chỉ có ảnh chụp Mặt trước gói `100g`; tuyệt đối không lấy mặt sau từ `10-oxytetra-goi.png` (AI sai tên chất `Oxyteracytine HCl`). |
| `sp12-bo-dam-dac` (Túi màng ghép 1KG) | **2/2 mặt (đủ 100%)**: Mặt trước (`truoc.png`), Mặt sau (`sau.png`) | **Không có mặt nào để trơn** (`0` mặt thiếu) | Bản túi in tràn mới có đủ cả 2 ảnh chụp thật thẳng góc sắc nét Mặt trước và Mặt sau. |

### 2.3 Thống kê chi tiết các kích thước ước lượng

Do bộ ảnh đầu vào chưa có ảnh đặt thước đo (`mm`) và chưa có tệp `kich-thuoc.txt`, **toàn bộ 4 bộ kích thước vật lý dùng dựng 3D ở Đợt 1 đều là kích thước ước lượng**:

| Thành phần model | Kích thước ước lượng (`Rộng × Cao × Sâu mm`) | Cơ sở đo tỉ lệ từ ảnh chụp thật | Sai lệch tỉ lệ khung / bounding box `.glb` |
|---|---|---|---|
| `sp01-gentadox` (Hộp giấy 500g) | **`120 × 166 × 114 mm`** *(ước lượng)* | Đo trực tiếp tỉ lệ `W/H = 0,720` từ `mat-truoc-1.jpg` và `D/H = 0,684` trung bình từ `mat-trai-3.jpg` & `mat-phai-2.jpg`, kết hợp thể tích chứa 5 gói nhôm `100g` đặt cạnh hộp trong `nghieng-34-hop-va-goi.jpg`. | Tỉ lệ cạnh model lệch `< 0,5%` so với ảnh thẳng góc; bounding box `.glb` đạt đúng `120,0 × 166,0 × 114,0 mm` (`err = 0,00%`). |
| `sp05-oxytetra-50` — Hộp giấy 500g | **`118 × 168 × 113 mm`** *(ước lượng)* | Đo trực tiếp `W/H = 0,701` từ `hop-mat-truoc-dsc01495.jpg`; giải hiệu chuẩn phối cảnh 3D (`solvePnP`) từ 7 đỉnh hộp trên ảnh nghiêng 3/4 `hop-nghieng-34-oxytera.jpg` cho `D/W ≈ 0,958`, khớp tương quan đặt cạnh túi 1KG trong `DSC01495.JPG`. | Tỉ lệ `W/H` lệch `< 0,25%` so với ảnh thẳng góc; bounding box `.glb` đạt đúng `118,0 × 168,0 × 113,0 mm` (`err = 0,00%`). |
| `sp05-oxytetra-50` — Gói màng nhôm 100g | **`114 × 150 × 16 mm`** *(ước lượng)* | Đo trực tiếp `W/H = 0,758` từ `goi-100g-mat-truoc.jpg`, bề rộng `114 mm` và độ phồng `16 mm` khớp quy cách xếp vừa 5 gói `100g` trong lòng hộp `118 × 168 × 113 mm`. | Tỉ lệ `W/H` lệch `< 0,35%` so với ảnh thẳng góc; bounding box `.glb` đạt `114,0 × 150,0 × 16,0 mm` (`err = 0,13%`). |
| `sp12-bo-dam-dac` — Túi màng ghép 1KG | **`200 × 278 × 58 mm`** *(ước lượng)* | Tỉ lệ phẳng `W/H = 0,7200` đo trùng khớp trên cả ảnh Mặt trước (`0,7209`) và Mặt sau (`0,7191`), đối chiếu chiều cao đứng trực tiếp cạnh hộp `OXYTETRA 50` trong ảnh chụp chung `DSC01495.JPG`. | Tỉ lệ `W/H` lệch `< 0,15%` so với ảnh thẳng góc; bounding box `.glb` đạt `200,0 × 278,0 × 58,0 mm` (`err = 0,01%`). |

---

## 3. Danh sách ảnh cần chụp bổ sung / chụp lại

### 3.1 Cần chụp bổ sung / chụp lại cho 3 mẫu Đợt 1
1. **`sp01-gentadox` (GENTADOX — Hộp giấy 500g)**:
   - Chụp mới thẳng góc **Mặt sau** và **Mặt đáy** hộp thật (đang thiếu ảnh, để trơn `#F6F8F5`).
   - Chụp lại thẳng góc từ trên xuống **Mặt nắp trên** (hiện nắn từ góc nhìn xiên trong `1.JPG` nên chữ phụ trên nắp hơi mềm nét theo phương dọc).
   - Chụp 1 ảnh đặt thước đo (`mm`) cạnh hộp (Rộng, Cao, Sâu) để chốt kích thước thật thay cho số ước lượng.
2. **`sp05-oxytetra-50` (OXYTETRA 50 — Hộp giấy 500g & Gói màng nhôm 100g)**:
   - **Hộp 500g — Chỗ mờ cần chụp lại (K10)**: Chụp lại thẳng góc trên phông trắng **Mặt hông trái** (ảnh gốc `oxytera.JPG` chụp góc xiên có độ sâu trường ảnh mỏng trên phông hồng nên nửa bên trái xa ống kính của dòng chữ nhỏ Thành phần & Liều dùng hơi mờ nhẹ — hiện giữ nguyên trung thực không vẽ đè).
   - **Hộp 500g — Mặt thiếu**: Chụp mới thẳng góc **Mặt hông phải**, **Mặt sau** và **Mặt đáy** (đang để trơn `#F5F7FA`).
   - **Gói 100g — Mặt thiếu**: Chụp mới thẳng góc **Mặt sau gói** đặt trên bàn phẳng, không cầm tay che mép hàn (đang để trơn `#F4F6F9`).
   - Chụp ảnh đặt thước đo (`mm`) cạnh cả Hộp 500g và Gói 100g.
3. **`sp12-bo-dam-dac` (BỔ ĐẬM ĐẶC — Túi màng ghép 1KG)**:
   - Nhãn 2 mặt đã đủ 100% ảnh thật sắc nét; chỉ cần chụp bổ sung **1 ảnh đặt thước đo (`mm`)** cạnh túi để đối chiếu kích thước thật thay cho số ước lượng.

### 3.2 Cần chụp mới / bổ sung cho 17 sản phẩm Đợt 2 (chỉ làm sau khi duyệt mẫu Đợt 1)
- **Nhóm chưa có ảnh thật (7 mã)**: `sp02-gentadox-max`, `sp04-doxy-tylo` *(mới có mockup AI)*, `sp06-monocox` *(mới có mockup AI)*, `sp09-ganmax-pro`, `sp13-glucan-immuno` *(mới có bản ghép AI)*, `sp16-an-thai-bo-nai`, `sp19-super-bio-100` → chụp mới toàn bộ các mặt thẳng góc, nghiêng 3/4, cận chữ nhỏ và thước đo (`mm`).
- **Nhóm chai tròn mới có 1 góc hoặc ảnh quá nhỏ (4 mã)**: `sp07-bogaru`, `sp11-bio-nano-growth` *(ảnh `320×320` không đọc được)*, `sp18-bencid-100`, `sp20-good-kill` *(chốt quy cách `800ml`/`430ml`)* → chụp đủ 4 góc xoay `0°`, `90°`, `180°`, `270°` không vệt loá đè chữ, nắp, đáy và thước đo.
- **Nhóm hộp/túi thiếu mặt sau hoặc bị loá đèn (6 mã)**: `sp03-flodoxy`, `sp08-detox-power`, `sp10-nutrimax`, `sp14-gluco-k-c`, `sp15-canxi-khoang` *(chụp lại tránh loá đèn cột chỉ tiêu)*, `sp17-allzyme` *(chốt mẫu `NEW`/`CAO TỎI`)*, kèm thước đo (`mm`).

---

## 4. Công cụ miễn phí và phiên bản đã sử dụng

| Công cụ / Thư viện | Phiên bản | Mục đích sử dụng |
|---|---|---|
| **Blender** (CLI headless & Cycles Metal GPU) | `5.3.1` | Dựng hình khối 3D đúng đơn vị mét/mm, gán vật liệu PBR (`Principled BSDF` + `ORM` + `Normal`), xuất glTF 2.0 và kết xuất 15 ảnh studio Cycles `2000×2000 px` chế độ màu `Standard`. |
| **Python** + **OpenCV** (`opencv-python-headless`) | Python `3.9` · OpenCV `5.1.0.95` | Nắn phối cảnh 4 góc (`warpPerspective` Lanczos4), trải phẳng biên túi mềm, cân phẳng trường sáng nền giấy, khử ám màu phông chụp và kiểm định ảnh tự động (`check_assets.py`). |
| **Pillow** + **NumPy** + **SciPy** | Pillow `11.3.0` · NumPy `2.0.2` · SciPy `1.13.1` | Xoá EXIF/GPS cá nhân, hiệu chuẩn tỉ lệ phối cảnh 3D (`solvePnP`), sinh bản đồ `ORM` / `Normal` (`Non-Color`) và ghép nền trắng thuần `#FFFFFF` (`composite_studio_white.py`). |
| **`@gltf-transform/core`** + **`draco3dgltf`** + **`sharp`** | glTF-Transform `4.5.1` · Draco `1.5.9` · Sharp `0.35.6` | Nén hình học Draco, nén texture sang WebP (`<= 2048 px`), bật bộ lọc mipmap `LINEAR_MIPMAP_LINEAR` và kiểm định thông số `.glb` (`check_glbs.cjs`). |
| **Google `<model-viewer>`** + **Chrome Headless** | `model-viewer` `4.0.0` · Node `24.21.0` | Trang xem thử tương tác 3D xoay/phóng ở khung màn hình `360 px` và kiểm thử DOM tự động (`verify_xem_thu_360.mjs`). |

---

## 5. Tự chấm tiêu chí kiểm `K1 – K12` (Mục 9 của Plan)

| Mã | Tiêu chí kiểm | Tự chấm | Bằng chứng & Số liệu kiểm định thực tế |
|---|---|---|---|
| **K1** | Chữ trên nhãn phẳng so với ảnh gốc (không sai, thiếu, thừa ký tự ở thành phần, liều dùng, SĐK) | **ĐẠT** | 100% nhãn phẳng được cắt & nắn phối cảnh quang học trực tiếp từ ảnh chụp thật trong `dao-tao/3d/anh-goc/`: đọc nguyên vẹn từng con số thành phần, liều dùng, `SĐK: NNX - 06` (`sp01`), `Oxytetracycline HCl 500mg` (`sp05`), bảng chỉ tiêu & `TCCS 04:2024/KEY` (`sp12`). |
| **K2** | Dấu vết AI vẽ lại (không chữ méo, chữ vô nghĩa, logo biến dạng) | **ĐẠT** | Không dùng bất kỳ mô hình AI sinh ảnh / phóng nét AI nào; đã loại bỏ hoàn toàn toàn bộ ảnh `mockup-san-pham/` và 4 ảnh AI nằm lẫn trong `Ảnh sp/`. |
| **K3** | Tỉ lệ model (lệch kích thước thật không quá 2%) | **ĐẠT *(tỉ lệ khung ảnh <= 0,5%; chờ thước đo mm xác nhận tuyệt đối)*** | Tỉ lệ `W : H : D` đo trực tiếp từ ảnh chụp thẳng góc & hiệu chuẩn phối cảnh 3D lệch `< 0,5%`; `check_glbs.cjs` đo bounding box `.glb` lệch `0,00% – 0,13%` (`<= 2%`). Kích thước `mm` tuyệt đối đã ghi rõ là **ước lượng** ở Mục 2.3 và chờ ảnh đặt thước đo thực tế để xác nhận. |
| **K4** | Dung lượng (mỗi `.glb` không quá `2 MB`, dưới `20.000` tam giác) | **ĐẠT** | `check_glbs.cjs` kiểm cả 5/5 tệp `.glb`: `sp01-gentadox.glb` (`0,882 MB`, `188` tris), `sp05-oxytetra-50.glb` (`1,617 MB`, `11.652` tris), `sp05-oxytetra-50-hop.glb` (`0,941 MB`, `188` tris), `sp05-oxytetra-50-goi.glb` (`0,677 MB`, `11.464` tris), `sp12-bo-dam-dac.glb` (`0,601 MB`, `14.624` tris); tất cả texture `<= 2048 px`. |
| **K5** | Đọc được (phóng to trên điện thoại vẫn đọc được dòng liều dùng) | **ĐẠT** | Nhãn gốc cạnh dài `2048 px` nén WebP chất lượng cao (`q=88`) kèm lọc mipmap tam tuyến tính `LINEAR_MIPMAP_LINEAR`, trang xem thử cho phép chụm phóng cận cảnh (`min-camera-orbit="auto auto 32%"`, `min-field-of-view="10deg"`) đọc rõ dòng liều dùng trên `sp01` (hông trái), `sp05` (gói `100g` & hông trái hộp) và `sp12` (mặt sau). |
| **K6** | Mối ghép nhãn chai (không lệch chữ, không hở, không lặp) | **ĐẠT *(N/A ở Đợt 1 — áp dụng cho 4 mẫu chai Đợt 2)*** | 3 mẫu Đợt 1 đều là hộp giấy chữ nhật và gói/túi màng ghép phẳng (tem QR nối từ mặt trước qua nắp hộp `sp01` và `sp05` đã khớp liền mạch). 4 mẫu chai tròn (`sp07`, `sp11`, `sp18`, `sp20`) thuộc Đợt 2 đang chờ chụp đủ 4 hướng xoay `0°/90°/180°/270°`. |
| **K7** | Trang xem thử (mở được ở `360 px`, xoay và phóng mượt, nút Mặt trước, Mặt sau đúng) | **ĐẠT** | `verify_xem_thu_360.mjs` chạy Chrome headless khung `360 px`: `viewport=360px`, `scrollWidth=360px`, `horizontalOverflow=false`; đủ lưới 20 sản phẩm; nút `"Mặt trước"` (`0deg 86deg 105%`) và `"Mặt sau"` (`180deg 86deg 105%`) quay đúng mặt đọc nhãn; màu `#186932` & `#7dbe34`; có `poster` ảnh studio. |
| **K8** | Ảnh studio (nền trắng sạch, đúng màu thật, đủ 3 góc) | **ĐẠT** | `check_assets.py` kiểm 15/15 ảnh `dao-tao/3d/anh-studio/*.png`: đúng `2000×2000 px RGB`, đủ 3 góc `truoc`, `sau`, `nghieng` cho cả 5 model, viền ngoài trắng thuần tuyệt đối `bg_min = (255, 255, 255)` trên cả 15/15 ảnh, quản lý màu Cycles `Standard` giữ đúng màu thương hiệu. |
| **K9** | Phạm vi (không có file nào ngoài `dao-tao/3d/` bị đổi) | **ĐẠT** | Kiểm bằng `git diff --name-only 35464166..HEAD` và `git status`: 100% tệp thêm/sửa nằm trong `dao-tao/3d/`, không có bất kỳ tệp nào ngoài `dao-tao/3d/` bị chạm tới. |
| **K10** | Chỗ mờ (mọi chỗ không đọc được đều có trong danh sách chụp lại, không bị vẽ đè) | **ĐẠT** | Mọi vùng chụp xiên hơi mềm/mờ (nửa xa hông trái hộp `sp05-oxytetra-50` do DOF mỏng, chữ phụ trên nắp xiên `sp01-gentadox`) và các mặt khuất chưa có ảnh thật đều giữ nguyên trung thực / để mặt trơn và liệt kê đầy đủ tại Mục 2.2 & Mục 3.1, tuyệt đối không vẽ đè. |
| **K11** | Bề mặt (đúng chất liệu thật theo bảng Bước 2A, không bóng đổ hay vệt loá dính trong ảnh nhãn) | **ĐẠT** | Base color đã cân phẳng trường sáng nền giấy và khử ám màu phông chụp; bản đồ PBR `ORM` + `Normal` (`Non-Color`) đúng độ nhám hộp giấy cán bóng nhẹ (`~0,32` + clearcoat `0,14–0,15`), màng ghép túi/gói (`0,26–0,39` + vân mép hàn), mặt nạ `Metallic` chỉ phủ đúng nhũ vàng `GMP WHO` và tem QR. |
| **K12** | Ánh sáng (nền trắng ra trắng, màu thương hiệu đúng ảnh thật, bóng đổ mềm, chữ không loá ở 2 góc đọc nhãn) | **ĐẠT** | Trên 15 ảnh studio: vùng trắng nhãn đạt `p95 = 240–253` (trắng sáng, không xám, không cháy `clip255 = 0,00%`), bóng đổ mềm dưới chân (`shadow_px = 207k–431k`), 3 đèn lệch góc `+52°/-54°/+158°` không tạo vệt loá ở góc trước & sau; trên web đồng bộ `environment-image="neutral"`, `tone-mapping="neutral"`, `exposure="1.18"`, `shadow-intensity="0.88"`, `shadow-softness="0.82"`. |
