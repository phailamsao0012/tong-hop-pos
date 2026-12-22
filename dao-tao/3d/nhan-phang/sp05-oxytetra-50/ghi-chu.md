# Ghi chú nhãn phẳng — `sp05-oxytetra-50` (OXYTETRA 50 · Hộp giấy 500g và Gói màng nhôm 100g)

## 1. Kích thước vật lý (ƯỚC LƯỢNG)
- **Hộp giấy 500g (`5 gói × 100g`)**: **`118 × 168 × 113 mm` (Rộng × Cao × Sâu — KÍCH THƯỚC ƯỚC LƯỢNG)**.
  - *Cơ sở ước lượng*: Tỉ lệ `W/H = 0,701` đo trực tiếp từ ảnh chụp thẳng góc `hop-mat-truoc-dsc01495.jpg` (sai lệch `< 0,25%`); tỉ lệ chiều sâu `D/W ≈ 0,958` (`D/H = 0,673`) giải bằng hiệu chuẩn phối cảnh 3D từ 7 đỉnh hộp trên ảnh nghiêng 3/4 `hop-nghieng-34-oxytera.jpg`, đồng thời khớp tương quan kích thước đặt cạnh túi `BỔ ĐẬM ĐẶC 1KG` trong `DSC01495.JPG`.
- **Gói màng nhôm 100g**: **`114 × 150 × 16 mm` (Rộng × Cao × Độ phồng thân gói — KÍCH THƯỚC ƯỚC LƯỢNG)**.
  - *Cơ sở ước lượng*: Tỉ lệ `W/H = 0,758` đo trực tiếp từ ảnh chụp thẳng góc `goi-100g-mat-truoc.jpg` (sai lệch `< 0,35%`), kích thước lọt vừa 5 gói bên trong hộp giấy `118 × 168 × 113 mm`.

## 2. Nguồn bóc từng mặt & Độ phân giải

### 2.1 Hộp giấy 500g — Thống nhất 100% cùng một lô in `KLT: 500g`
- **Lô in sử dụng trên model 3D**: Lô **`"Nhiễm trùng huyết, tiêu chảy, rù toi · KLT: 500g"`** (cùng lô giữa `hop-mat-truoc-lo-500g.jpg` từ `combo.JPG` và `hop-nghieng-34-oxytera.jpg` từ `oxytera.JPG`).
- **Không ghép lẫn lô**: Đã loại bỏ việc ghép chéo mặt trước của lô `"Nhiễm khuẩn huyết, tiêu chảy cấp tính · Khối lượng tịnh: 5 gói x 100g"` (`hop-mat-truoc-dsc01495.jpg`); tệp `hop-mat-truoc-dsc01495.jpg` chỉ giữ làm mốc đối chiếu cân bằng trắng và tỉ lệ chiều cao với túi `1KG`.

| Tệp nhãn phẳng | Kích thước (`px`) | Nguồn ảnh chụp thật | Tình trạng chữ & bề mặt |
|---|---|---|---|
| `truoc.png` | `1438 × 2048` | `anh-goc/sp05-oxytetra-50/hop-mat-truoc-lo-500g.jpg` | **Cùng lô `KLT: 500g`** (`"Nhiễm trùng huyết, tiêu chảy, rù toi · KLT: 500g"`), khớp liền mạch vị trí tem chống hàng giả QR và nội dung với `tren.png` & `trai.png`. Đã cân lại màu và ánh sáng trên toàn mặt bằng `step2_extract_flat_labels.py --oxytetra-front-only`. Số đo trước và sau ở `TIEN-DO.md`. |
| `tren.png` | `2048 × 1961` | `anh-goc/sp05-oxytetra-50/hop-nghieng-34-oxytera.jpg` | **Cùng lô `KLT: 500g`**. Đọc rõ tiêu đề `OXYTETRA 50`, dòng công dụng và nửa trên tem chống hàng giả QR. Đã hiệu chuẩn cân bằng trắng tuyến tính khử hoàn toàn sắc ám hồng từ phông chụp. |
| `trai.png` | `1378 × 2048` | `anh-goc/sp05-oxytetra-50/hop-nghieng-34-oxytera.jpg` | **Cùng lô `KLT: 500g`**. Đọc rõ các tiêu đề `THÀNH PHẦN`, `500mg`, `CÔNG DỤNG`, `LIỀU LƯỢNG VÀ CÁCH SỬ DỤNG`, `Hotline: 0968 68 1302`. Đã khử ám hồng. **Lưu ý K10**: Nửa bên trái (phía xa ống kính trong ảnh gốc `oxytera.JPG`) của các dòng chữ nhỏ phần thành phần & liều dùng hơi mờ nhẹ do góc chụp xiên và độ sâu trường ảnh mỏng — **giữ nguyên trung thực ảnh thật, không dùng AI vẽ lại hay gõ đè chữ**. |
| `phai.png` | `1378 × 2048` | *Chưa có ảnh chụp thật* | **Để mặt trơn màu nền giấy thật (`#F5F7FA`)**, không lấy từ mockup AI `09-oxytetra-hop.png`. |
| `sau.png` | `1438 × 2048` | *Chưa có ảnh chụp thật* | **Để mặt trơn màu nền giấy thật (`#F5F7FA`)**, không bịa chữ. |
| `duoi.png` | `2048 × 1961` | *Chưa có ảnh chụp thật* | **Để mặt trơn màu nền giấy thật (`#F5F7FA`)**, không bịa chữ. |

### 2.2 Gói màng nhôm 100g
| Tệp nhãn phẳng | Kích thước (`px`) | Nguồn ảnh chụp thật | Tình trạng chữ & bề mặt |
|---|---|---|---|
| `goi-truoc.png` | `1556 × 2048` | `anh-goc/sp05-oxytetra-50/goi-100g-mat-truoc.jpg` | Đọc rất rõ 100% toàn bộ chữ và hình trên nhãn trước. Cắt đối xứng vào ~2 mm trong viền hàn trắng để loại bỏ phần ngón tay cầm ở rìa ngoài cùng bên trái mà vẫn giữ trọn ~9 mm viền màng nhôm ép nhám thật quanh cả 4 cạnh, không chỉnh sửa bất kỳ pixel nào trong khung nhãn in. |
| `goi-sau.png` | `1556 × 2048` | *Chưa có ảnh chụp thật* | **Để mặt màng nhôm trắng trơn (`#F4F6F9`)** đúng chất liệu bao bì thật. Tuyệt đối không dùng mặt sau từ `mockup-san-pham/10-oxytetra-goi.png` (do AI viết sai hoạt chất thành `Oxyteracytine HCl` và sai địa chỉ `Forest Street`). |

## 3. Danh sách cần chụp bổ sung / chụp lại
1. **Hộp 500g — Mặt hông trái (`trai.png`)**: Cần chụp lại thẳng góc trên phông trắng để toàn bộ chữ nhỏ phần Thành phần & Liều lượng sắc nét đồng đều 100%.
2. **Hộp 500g — Mặt hông phải (`phai.png`), Mặt sau (`sau.png`), Mặt đáy (`duoi.png`)**: Cần chụp mới thẳng góc trên nền trắng.
3. **Gói 100g — Mặt sau (`goi-sau.png`)**: Cần chụp mới thẳng góc mặt sau gói thật đặt trên mặt bàn phẳng (không cầm tay che mép hàn).
4. **Ảnh có thước đo (mm)**: Cần ảnh đặt thước đo cạnh cả Hộp 500g và Gói 100g.

## Cập nhật 22/12: dựng lại các mặt chưa có ảnh chụp
- Hộp: `phai.png`, `duoi.png` dựng lại; `sau.png` dùng lại mặt trước.
- `trai.png` dựng lại cho đọc được. Ảnh chụp thật (mờ chữ nhỏ) giữ ở `trai-chup.png`. Liều dùng lấy theo sheet, cần đối chiếu với hộp thật.
- Gói: `goi-sau.png` dựng lại.
- Chữ lấy nguyên từ thẻ nhãn trong sheet công ty, dàn bằng phông chữ (`3d/scripts/mat-con-lai/`), không dùng AI vẽ.
- Phần này thay cho ghi chú "để mặt trơn" ở trên. Có ảnh chụp thật thì thay file cùng tên.
