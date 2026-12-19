# Tiến độ thực hiện 3D Sản phẩm Thú y (Đợt 1 — 3 mẫu)

## Bước A — Thu gom kết quả phiên trước vào `dao-tao/3d/` (HOÀN THÀNH)

- **Đã xong:**
  - Kiểm kê (`ls`, `du`) toàn bộ tài nguyên phiên trước tạo tại `scratch` (`7bb6d3bc-8c1c-4e67-9fce-0cc613200160/scratch`) và thư mục làm việc `dao-tao/3d/`.
  - Đặt đúng cấu trúc thư mục theo Plan trong `dao-tao/3d/`:
    - `dao-tao/3d/anh-goc/`: 13 ảnh chụp thật đã làm sạch EXIF (`sp01-gentadox/` 5 ảnh, `sp05-oxytetra-50/` 4 ảnh, `sp12-bo-dam-dac/` 4 ảnh).
    - `dao-tao/3d/nhan-phang/`: 16 tệp nhãn phẳng `.png` và 3 tệp `ghi-chu.md` (`sp01-gentadox/`, `sp05-oxytetra-50/`, `sp12-bo-dam-dac/`).
    - `dao-tao/3d/mo-hinh/`: 5 tệp `.glb` đã nén Draco + WebP (`sp01-gentadox.glb`, `sp05-oxytetra-50.glb`, `sp05-oxytetra-50-hop.glb`, `sp05-oxytetra-50-goi.glb`, `sp12-bo-dam-dac.glb`).
    - `dao-tao/3d/anh-studio/`: 15 ảnh studio `.png` (`truoc`, `sau`, `nghieng` × 5 tệp model), đã ghép nền trắng từ bản `raw_renders` mới nhất (bao gồm 3 ảnh `sp12-bo-dam-dac-*.png` vừa kết xuất cuối phiên trước).
    - `dao-tao/3d/scripts/`: 11 script Python/Node phục vụ bóc nhãn, tạo PBR `ORM`/`Normal`, dựng Blender, nén `.glb` và ghép nền trắng studio.
- **Bước tiếp theo:** **Bước B** — Viết và chạy script kiểm định tự động: mỗi `.glb` không quá `2 MB` (dưới `20.000` tam giác, texture `<= 2048 px`), mỗi ảnh `anh-studio/*.png` đúng `2000×2000 px` nền trắng `#FFFFFF`, kiểm độ nét; sửa tệp nào chưa đạt.
