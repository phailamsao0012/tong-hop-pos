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
