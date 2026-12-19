# Tiến độ thực hiện 3D Sản phẩm Thú y (Đợt 1 — 3 mẫu)

## Bước A — Thu gom kết quả phiên trước vào `dao-tao/3d/` (HOÀN THÀNH — commit `c7ff4bd2`)

- **Đã xong:**
  - Kiểm kê (`ls`, `du`) toàn bộ tài nguyên phiên trước và đặt đúng cấu trúc thư mục trong `dao-tao/3d/` (`anh-goc/`, `nhan-phang/`, `mo-hinh/`, `anh-studio/`, `scripts/`, `TIEN-DO.md`).
  - Commit và push lên `codex/3d-san-pham` (`c7ff4bd2`).

## Bước B — Kiểm định bằng script `.glb` & ảnh render `2000×2000 px`, sửa điểm chưa đạt (HOÀN THÀNH)

- **Đã xong:**
  - Viết và chạy script kiểm định `dao-tao/3d/scripts/check_glbs.cjs` và `dao-tao/3d/scripts/check_assets.py`:
    - **5 tệp `.glb` trong `dao-tao/3d/mo-hinh/`**: Tất cả đạt 100% ngay từ đầu (`0,601 – 1,617 MB <= 2 MB`; `188 – 14.624` tam giác `< 20.000`; ảnh bề mặt WebP `<= 2048 px`; bật mipmap `LINEAR_MIPMAP_LINEAR`; sai lệch kích thước `0,00% – 0,13% <= 2%`).
    - **Phát hiện & khắc phục trên 15 ảnh `dao-tao/3d/anh-studio/*.png`**:
      1. Kết xuất lại nền Blender (`dao-tao/3d/scripts/rerender_sp12_studio.py`) cho 3 góc `sp12-bo-dam-dac-{truoc,sau,nghieng}.png` theo đúng dàn đèn chuẩn Cycles của `blender_render_studio.py`, nâng độ sáng vùng trắng nhãn từ `p95 ≈ 203` (hơi xám) lên `p95 = 251–253` (`clip255 = 0,00%`), đồng bộ hoàn toàn với `sp01` và `sp05`.
      2. Tinh chỉnh `dao-tao/3d/scripts/composite_studio_white.py` xử lý biên mờ bầu dục cho mặt phẳng hứng bóng đổ (`ShadowCatcherGround`), đảm bảo viền ngoài của cả 15 ảnh `2000×2000 px` đạt trắng thuần tuyệt đối `RGB = (255, 255, 255)` (`border_min = 255`) mà vẫn giữ nguyên bóng đổ mềm tự nhiên dưới chân sản phẩm.
    - Chạy lại `check_assets.py` và `check_glbs.cjs`: `ALL IMAGE CHECKS PASSED!` và 5/5 `.glb` `PASS`.
- **Bước tiếp theo:** **Bước C** — Hoàn thiện & kiểm thử tự động trang xem thử `dao-tao/3d/xem-thu/index.html` ở màn hình rộng `360 px` cho 3 mẫu Đợt 1 (trong lưới 20 sản phẩm), commit và push.
