# Việc giao Codex: sửa 3D sản phẩm sau đợt 2

Ngày 20/12/2026. Antigravity lỗi nên anh Vũ chuyển việc này sang Codex (20/12 19h31).

Plan gốc: [plan-3d-san-pham.md](https://github.com/phailamsao0012/tong-hop-pos/blob/claude/project-thread-lu0258/docs/plans/2026-12-19-ruot-dao-tao/plan-3d-san-pham.md). Đọc trước `dao-tao/3d/TIEN-DO.md` và `dao-tao/3d/BAN-GIAO.md` trên nhánh `codex/3d-san-pham` (đang ở commit `b82a0999`) để biết cách làm và các script có sẵn trong `dao-tao/3d/scripts/`.

## Luật cứng

1. Chỉ sửa file trong `dao-tao/3d/`. Làm trên nhánh `codex/3d-san-pham`, không đụng nhánh khác, không đẩy đè.
2. Không tạo ảnh bằng AI. Không vẽ lại, không gõ lại chữ trên nhãn. Chỉ được chỉnh màu toàn ảnh của ảnh chụp thật.
3. Công cụ miễn phí (Python, Pillow, Blender). Máy chưa có Blender thì DỪNG và báo, không tự cài.
4. Xong việc nào commit và đẩy ngay việc đó.

## Việc 1. Mặt trước hộp OXYTETRA 50 ám tím

- File: `dao-tao/3d/nhan-phang/sp05-oxytetra-50/truoc.png` (lấy từ `anh-goc/sp05-oxytetra-50/hop-mat-truoc-lo-500g.jpg`, lô KLT 500g).
- Lỗi: ám tím hồng và tối dần xuống đáy, lệch màu với nắp hộp (`tren.png`) và gói (`goi-truoc.png`) vốn xanh dương.
- Sửa: cân bằng trắng và làm phẳng ánh sáng cho ảnh này.
- Đạt khi (đo bằng script, in số trước và sau):
  - vùng nền trắng của nhãn có R, G, B lệch nhau dưới 6;
  - màu xanh dải tiêu đề mặt trước lệch hue dưới 8 độ so với nắp hộp và so với gói;
  - độ sáng trung bình nửa trên và nửa dưới dải xanh lệch nhau dưới 10%.
- Sau đó xuất lại `mo-hinh/sp05-oxytetra-50-hop.glb` và `mo-hinh/sp05-oxytetra-50.glb`, kết xuất lại 6 ảnh studio có hộp (`sp05-oxytetra-50-hop-*.png`, `sp05-oxytetra-50-{truoc,nghieng,sau}.png`) bằng script có sẵn, chạy lại `check_glbs.cjs`, `check_assets.py`, `verify_xem_thu_360.mjs`.
- Mỗi file .glb vẫn dưới 2 MB, ảnh 2.000 px nền trắng.

## Việc 2. Dọn file thừa

- Gỡ khỏi git thư mục `dao-tao/3d/scripts/__pycache__/`.
- Thêm `__pycache__/` vào `dao-tao/3d/.gitignore`.

## Báo lại

Ghi vào `dao-tao/3d/TIEN-DO.md` các số đo trước và sau, rồi báo mã commit. Đầu não kiểm lại bằng cách tự đo màu và xem ảnh.
