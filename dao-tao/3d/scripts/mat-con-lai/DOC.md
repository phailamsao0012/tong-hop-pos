# Dựng mặt còn thiếu cho model 3D

Dùng khi một mặt của sản phẩm chưa có ảnh chụp. Chữ trên mặt lấy đúng từ sheet, dàn bằng phông chữ, không dùng AI vẽ.

1. `node nhan.mjs` dàn chữ ra ảnh phẳng. Nội dung từng mặt nằm ngay trong file này.
2. `python vong.py` ghép nhãn tròn 360° cho 2 chai (BOGARU, BENCID).
3. Chép ảnh vào `nhan-phang/<sản phẩm>/`, rồi `node ghep.mjs [tên]` gắn vào `.glb`.
4. `node tho.mjs` tạo bản không nén cho Blender, `python chup.py <sản phẩm> <góc>` chụp ảnh studio, sau đó chạy `composite_studio_white.py`.

Có ảnh chụp thật thì thay file trong `nhan-phang/` và chạy lại từ bước 3.

Biến môi trường: `GOC_3D` (thư mục 3d), `GLTF` (nơi cài @gltf-transform, sharp, phông chữ).
