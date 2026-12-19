# Tiến độ thực hiện 3D Sản phẩm Thú y (Đợt 1 — 3 mẫu)

## Bước A — Thu gom kết quả phiên trước vào `dao-tao/3d/` (HOÀN THÀNH — commit `c7ff4bd2`)

- **Đã xong:**
  - Kiểm kê (`ls`, `du`) toàn bộ tài nguyên phiên trước và đặt đúng cấu trúc thư mục trong `dao-tao/3d/` (`anh-goc/`, `nhan-phang/`, `mo-hinh/`, `anh-studio/`, `scripts/`, `TIEN-DO.md`).
  - Commit và push lên `codex/3d-san-pham` (`c7ff4bd2`).

## Bước B — Kiểm định bằng script `.glb` & ảnh render `2000×2000 px`, sửa điểm chưa đạt (HOÀN THÀNH — commit `2bea3556`)

- **Đã xong:**
  - Kiểm định 5/5 tệp `.glb` bằng `dao-tao/3d/scripts/check_glbs.cjs` (`0,601 – 1,617 MB <= 2 MB`, `188 – 14.624` tam giác `< 20.000`, texture `<= 2048 px`, mipmap `LINEAR_MIPMAP_LINEAR`, sai số kích thước `<= 0,13%`).
  - Kết xuất lại 3 góc `sp12-bo-dam-dac` (`rerender_sp12_studio.py`) và ghép nền trắng toàn bộ 15 ảnh `dao-tao/3d/anh-studio/*.png` (`composite_studio_white.py`), kiểm bằng `check_assets.py` đạt 15/15 ảnh đúng `2000×2000 px`, viền trắng thuần `RGB=(255,255,255)` (`border_min=255`), vùng nhãn trắng sáng sạch (`p95=240–253`, `clip255=0,00%`).
  - Commit và push lên `codex/3d-san-pham` (`2bea3556`).

## Bước C — Trang xem thử `model-viewer` rộng `360 px` cho 3 mẫu (HOÀN THÀNH)

- **Đã xong:**
  - Hoàn thiện `dao-tao/3d/xem-thu/index.html` dùng Google `<model-viewer>` `4.0.0`:
    - Lưới đủ 20 sản phẩm (3 mẫu Đợt 1 mở xoay 360° & chụm phóng to; riêng `sp05-oxytetra-50` chuyển được 3 chế độ `Bộ Hộp + Gói`, `Riêng Hộp 500g`, `Riêng Gói 100g`; 17 sản phẩm Đợt 2 hiện trạng thái chờ duyệt/bổ sung ảnh thật).
    - Nút `"Mặt trước"` (`0deg 86deg 105%`) và `"Mặt sau"` (`180deg 86deg 105%`) đồng bộ cả thuộc tính HTML lẫn thuộc tính DOM để hoạt động ngay cả trước khi custom element tải xong.
    - Hiện ảnh `anh-studio/*-truoc.png` làm `poster` trong lúc tải; ánh sáng `environment-image="neutral"`, `tone-mapping="neutral"`, `exposure="1.18"`, `shadow-intensity="0.88"`, `shadow-softness="0.82"`; màu chủ đạo `#186932` và `#7dbe34`.
  - Kiểm thử tự động bằng Chrome headless trong khung `360 px` (`dao-tao/3d/scripts/verify_xem_thu_360.mjs`): `viewport=360px`, `scrollWidth=360px`, `horizontalOverflow=false`, đủ 20 thẻ sản phẩm và 13/13 đường dẫn tài nguyên hợp lệ.
- **Bước tiếp theo:** **Bước D** — Cập nhật `dao-tao/3d/BAN-GIAO.md` (đã làm gì, mặt nào thiếu ảnh để trơn, kích thước nào ước lượng, tự chấm K1–K12), cập nhật `TIEN-DO.md`, commit, push lên `codex/3d-san-pham`, báo mã commit và dừng.
