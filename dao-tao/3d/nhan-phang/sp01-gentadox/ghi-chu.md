# Ghi chú nhãn phẳng — `sp01-gentadox` (GENTADOX · Hộp giấy 500g)

## 1. Kích thước vật lý (ƯỚC LƯỢNG)
- **Dạng bao bì**: Hộp giấy Ivory in offset cán màng bóng nhẹ, quy cách `500g (5 gói × 100g)`.
- **Kích thước dùng dựng 3D**: **`120 × 166 × 114 mm` (Rộng × Cao × Sâu — KÍCH THƯỚC ƯỚC LƯỢNG)**.
- **Cơ sở ước lượng**: Bộ ảnh đầu vào chưa có ảnh đặt thước đo (mm) và chưa có `kich-thuoc.txt`. Tỉ lệ các cạnh được đo trực tiếp từ 3 ảnh chụp thẳng góc (`W/H = 0,720` từ `mat-truoc-1.jpg`; `D/H = 0,684` trung bình từ `mat-phai-2.jpg` và `mat-trai-3.jpg`, sai lệch so với model `< 0,5%`) kết hợp kích thước thực tế chứa vừa 5 gói màng nhôm `100g` đặt cạnh hộp trong `nghieng-34-hop-va-goi.jpg`.

## 2. Nguồn bóc từng mặt & Độ phân giải
| Tệp nhãn phẳng | Kích thước (`px`) | Nguồn ảnh chụp thật | Tình trạng chữ & bề mặt |
|---|---|---|---|
| `truoc.png` | `1480 × 2048` | `anh-goc/sp01-gentadox/mat-truoc-1.jpg` | Đọc rõ 100%, đã nắn phối cảnh và cân phẳng ánh sáng nền giấy, giữ nguyên nửa dưới tem chống hàng giả QR ở mép trên. |
| `trai.png` | `1406 × 2048` | `anh-goc/sp01-gentadox/mat-trai-3.jpg` | Đọc rõ 100% toàn bộ Thành phần (`Gentamicin sulphate 20mg`, `Doxycycline hyclate 50mg`), Công dụng, Liều lượng & cách dùng, Hotline `0968 68 1302`. Đã khử bóng sáng nhẹ đầu hộp. |
| `phai.png` | `1406 × 2048` | `anh-goc/sp01-gentadox/mat-phai-2.jpg` | Đọc rõ 100% toàn bộ Chống chỉ định, Thời gian ngưng sử dụng thuốc (`14 ngày` / `7 ngày`), Bảo quản, `SĐK: NNX - 06`, Số lô `015`, NSX `16/04/2026`, thông tin Megatech & nhà máy GMP-WHO. |
| `tren.png` | `2048 × 1946` | `anh-goc/sp01-gentadox/mat-truoc-1.jpg` | Nắn phối cảnh trực tiếp từ mặt nắp nhìn xiên trong `mat-truoc-1.jpg` (không dùng AI vẽ lại). Nửa trên tem QR khớp liền mạch với mép trên `truoc.png`; chữ nhỏ hơi mềm nét theo phương dọc do góc chụp xiên. |
| `sau.png` | `1480 × 2048` | *Chưa có ảnh chụp thật* | **Để mặt trơn màu nền giấy thật (`#F6F8F5`)**, tuyệt đối không lấy từ mockup AI và không bịa chữ. |
| `duoi.png` | `2048 × 1946` | *Chưa có ảnh chụp thật* | **Để mặt trơn màu nền giấy thật (`#F6F8F5`)**, tuyệt đối không bịa chữ. |

## 3. Danh sách cần chụp bổ sung / chụp lại
1. **Mặt sau (`sau.png`)**: Cần chụp mới thẳng góc 100% từ hộp thật (hiện hoàn toàn chưa có ảnh chụp thật).
2. **Mặt nắp trên (`tren.png`)**: Cần chụp thêm 1 ảnh thẳng góc từ trên xuống để chữ phụ trên nắp đạt độ nét tương đương mặt trước (hiện nắn từ góc nhìn xiên ở `1.JPG`).
3. **Mặt đáy (`duoi.png`)**: Cần chụp thẳng góc mặt đáy hộp để xác nhận đáy trơn gài khóa hay có in thêm ký hiệu.
4. **Ảnh có thước đo (mm)**: Cần 1 ảnh đặt thước thẳng cạnh hộp (Rộng, Cao, Sâu) để xác nhận kích thước tuyệt đối thay cho số ước lượng.

## Cập nhật 22/12: dựng lại các mặt chưa có ảnh chụp
- `sau.png` dùng lại mặt trước. `duoi.png` dựng lại.
- Chữ lấy nguyên từ thẻ nhãn trong sheet công ty, dàn bằng phông chữ (`3d/scripts/mat-con-lai/`), không dùng AI vẽ.
- Phần này thay cho ghi chú "để mặt trơn" ở trên. Có ảnh chụp thật thì thay file cùng tên.
