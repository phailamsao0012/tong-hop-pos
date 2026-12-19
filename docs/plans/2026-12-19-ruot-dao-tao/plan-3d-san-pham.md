# Plan: bóc nhãn từ ảnh chụp và dựng model 3D cho 20 sản phẩm

Ngày viết: 19/12/2026. Người làm: Antigravity (Gemini) trên máy Mac. Người kiểm: Claude (Đầu não). Người duyệt: anh Vũ.

Trạng thái: **anh Vũ đã chốt 19/12/2026 11h25**, kèm yêu cầu: làm chuẩn bề mặt (texture) và ánh sáng, xem Bước 2A.

## 1. Mục tiêu

Công ty không có file thiết kế bao bì. Vì vậy phải **bóc nhãn từ ảnh chụp sản phẩm thật** để làm lại file nhãn phẳng, rồi dùng nhãn đó dán lên model 3D.

Kết quả cuối cho mỗi sản phẩm:

1. Bộ **nhãn phẳng** (mỗi mặt 1 ảnh PNG, thẳng góc, không bóng, không méo). Đây là "file thiết kế" dựng lại.
2. Một **ảnh sản phẩm kiểu chụp studio** (nền trắng, sạch, rõ chữ) để dùng trong bài học.
3. Một **model 3D** xoay được, phóng to được, đọc được chữ trên nhãn, chạy trên điện thoại.

Mọi công cụ phải **miễn phí**. Không mua phần mềm, không dùng dịch vụ tính tiền.

## 2. Luật cứng (vi phạm là trả bài)

1. **Không cho AI vẽ lại hay "làm đẹp" chữ trên nhãn.** Đây là thuốc thú y: sai một con số liều dùng là sai nghiêm trọng. Chỉ được nắn thẳng, cắt, chỉnh sáng, khử bóng, làm nét kiểu phóng ảnh. Cấm mọi công cụ sinh ảnh (generative fill, "enhance" tự vẽ thêm chi tiết) trên vùng có chữ, logo, mã vạch.
2. Chỗ nào ảnh gốc mờ, loá, bị che: **để nguyên và ghi vào danh sách chụp lại**. Không đoán, không tự gõ lại chữ đè lên.
3. Không thêm, bớt, đổi bất kỳ chữ, số, logo, màu nào so với bao bì thật.
4. Tỉ lệ rộng, cao, sâu của model phải đúng kích thước thật, lệch không quá 2%.
5. Tên file, tên thư mục không dấu, không khoảng trắng, theo mã ở mục 3.
6. Repo công khai: không đưa lên giá bán, tên khách, số điện thoại cá nhân. Ảnh bao bì sản phẩm thì được.

## 3. Danh sách 20 sản phẩm

Tên đúng theo tab SẢN PHẨM của sheet đào tạo. Cột "Dạng" Antigravity tự xác định từ ảnh thật rồi điền vào (hộp, chai, can, túi, gói, lọ).

| Mã | Sản phẩm | Ảnh trong sheet |
|---|---|---|
| sp01-gentadox | GENTADOX | có |
| sp02-gentadox-max | GENTADOX MAX | có |
| sp03-flodoxy | FLODOXY | có |
| sp04-doxy-tylo | DOXY TYLO | có |
| sp05-oxytetra-50 | OXYTETRA 50 | **thiếu** |
| sp06-monocox | MONOCOX | có |
| sp07-bogaru | BOGARU | có |
| sp08-detox-power | DETOX POWER | **thiếu** |
| sp09-ganmax-pro | GANMAX PRO | **thiếu** |
| sp10-nutrimax | NUTRIMAX | có |
| sp11-bio-nano-growth | Bio-Nano Growth (Amino S) | **thiếu** |
| sp12-bo-dam-dac | BỔ ĐẬM ĐẶC | có |
| sp13-glucan-immuno | GLUCAN IMMUNO | **thiếu** |
| sp14-gluco-k-c | GLUCO K C | có |
| sp15-canxi-khoang | CANXI KHOÁNG | có |
| sp16-an-thai-bo-nai | AN THAI BỔ NÁI | **thiếu** |
| sp17-allzyme | Men cao tỏi ALLZYME | có |
| sp18-bencid-100 | BENCID 100 | có |
| sp19-super-bio-100 | SUPER BIO-100 | có |
| sp20-good-kill | GOOD KILL | có |

Ảnh trong sheet là ảnh quảng cáo nhỏ, chỉ thấy mặt trước. **Không đủ để bóc nhãn.** Cả 20 sản phẩm đều cần ảnh chụp mới theo mục 4.

## 4. Đầu vào: ảnh anh Vũ cung cấp

Antigravity không tự đi tìm ảnh trên mạng. Chỉ dùng ảnh anh Vũ đưa.

Mỗi sản phẩm 1 thư mục `anh-goc/<mã>/`, gồm:

| Ảnh | Số lượng | Cách chụp |
|---|---|---|
| Từng mặt, thẳng góc | hộp: 6 mặt. Túi, gói: 2 mặt. Chai, can, lọ: 4 hướng cách nhau 90 độ, cộng nắp và đáy | Máy song song với mặt nhãn, nhãn chiếm gần hết khung |
| Nghiêng 3/4 | 2 đến 3 ảnh | Để thấy hình khối, nắp, quai, đường gấp |
| Cận chữ nhỏ | mỗi vùng chữ nhỏ 1 ảnh | Thành phần, liều dùng, số đăng ký, hạn dùng phải đọc được |
| Có thước | 1 ảnh | Đặt thước cạnh sản phẩm, hoặc ghi kích thước rộng × cao × sâu (mm) vào file `kich-thuoc.txt` |

Yêu cầu khi chụp: ánh sáng đều (cạnh cửa sổ, không bật đèn flash), nền trơn, không bóng đổ ngang nhãn, không loá. Chai tròn bóng thì xoay cho vệt loá nằm ngoài vùng chữ.

Antigravity nhận ảnh xong phải **kiểm đầu vào trước** và trả về 1 bảng: sản phẩm nào đủ, sản phẩm nào thiếu mặt nào, ảnh nào mờ hoặc loá cần chụp lại. Chưa đủ thì chưa làm sản phẩm đó.

## 5. Công cụ (đều miễn phí)

| Việc | Công cụ |
|---|---|
| Nắn phẳng, cắt, khử méo | Python + OpenCV, hoặc GIMP (Perspective, Cage) |
| Trải phẳng nhãn chai tròn | OpenCV (tính theo hình trụ), hoặc ghép 4 ảnh bằng Hugin |
| Phóng nét | Upscayl, chỉ chế độ phóng ảnh thường, không chế độ tự vẽ |
| Tách nền | rembg hoặc GIMP |
| Dựng 3D, dán nhãn, xuất file | Blender |
| Nén model | gltf-transform (nén Draco, ảnh WebP) |
| Xem trên web | Google model-viewer |
| Ảnh studio | Kết xuất thẳng từ model trong Blender (nền trắng, đèn mềm) |

Ảnh studio lấy từ chính model 3D, không sinh bằng AI. Như vậy chữ trên ảnh luôn đúng với nhãn thật.

## 6. Các bước

### Bước 1. Bóc nhãn phẳng

Cho từng mặt của từng sản phẩm:

1. Đánh dấu 4 góc mặt nhãn, nắn phối cảnh về hình chữ nhật đúng tỉ lệ thật.
2. Chai, can tròn: trải phần nhãn cong thành dải phẳng. Ghép 4 hướng thành 1 dải quấn trọn vòng, mối ghép không lệch chữ.
3. Túi, gói mềm: nắn các nếp nhăn vừa đủ để chữ thẳng hàng. Không cần phẳng tuyệt đối.
4. Cân sáng, khử bóng, khử ám màu. So màu với ảnh nghiêng 3/4 để không lệch màu thương hiệu.
5. Phóng nét sao cho cạnh dài của mỗi mặt chính ít nhất 2.048 px.
6. Lưu `nhan-phang/<mã>/<mặt>.png` (truoc, sau, trai, phai, tren, duoi, hoặc quan-vong cho chai).
7. Ghi `nhan-phang/<mã>/ghi-chu.md`: chỗ nào mờ, chỗ nào phải chụp lại, kích thước thật.

### Bước 2. Dựng model 3D

1. Dựng hình khối trong Blender đúng kích thước mm.
   - Hộp: khối chữ nhật, bo cạnh nhẹ.
   - Chai, can, lọ: dựng theo biên dạng nhìn ngang, có nắp, vai chai, quai nếu có.
   - Túi, gói: thân phồng nhẹ, mép hàn dẹt ở trên và dưới, đáy đứng nếu là túi đáy đứng.
2. Dán nhãn phẳng lên đúng mặt. Vật liệu: giấy bìa hơi nhám cho hộp, nhựa bóng cho chai, màng mờ hoặc bóng cho túi theo đúng hàng thật.
3. Giới hạn: dưới 20.000 tam giác mỗi model. Ảnh bề mặt tối đa 2.048 px.
4. Xuất `mo-hinh/<mã>.glb`, nén xong **không quá 2 MB**.
5. Kết xuất `anh-studio/<mã>-truoc.png`, `<mã>-sau.png`, `<mã>-nghieng.png`: nền trắng, 2.000 × 2.000 px, bóng đổ mềm.

### Bước 2A. Chuẩn bề mặt và ánh sáng (anh Vũ yêu cầu 19/12)

Model phải trông như hàng thật đặt trong studio, không như khối nhựa dán ảnh.

**Bề mặt (vật liệu PBR, dùng Principled BSDF của Blender):**

| Chất liệu | Độ nhám (roughness) | Ghi chú |
|---|---|---|
| Hộp giấy cán mờ | 0,55 đến 0,7 | Thêm bản đồ gồ ghề (normal) rất nhẹ cho thớ giấy, cạnh gấp hơi sáng hơn |
| Hộp giấy cán bóng | 0,25 đến 0,35 | Có lớp phủ bóng (clearcoat) nhẹ |
| Chai, can nhựa HDPE | 0,35 đến 0,5 | Thân nhựa hơi trong mờ nếu hàng thật như vậy, đường gân khuôn nếu có |
| Nhãn dán trên chai | 0,3 đến 0,45 | Nhãn là lớp riêng nổi rất mỏng trên thân, thấy mép nhãn |
| Túi màng ghép | 0,2 đến 0,4 | Nếp nhăn nhẹ bằng normal, mép hàn có vân ép |
| Phần ép kim, nhũ | metallic 1, roughness 0,2 đến 0,3 | Chỉ vùng thật sự là nhũ, tách bằng mặt nạ |
| Nắp nhựa | 0,4 | Có khía nắp, đúng màu thật |

1. Ảnh màu nhãn (base color) phải **phẳng sáng**: đã khử bóng đổ và vệt loá của ảnh chụp, vì ánh sáng do model tự tính. Để nguyên bóng trong ảnh thì xoay model sẽ thấy bóng giả đứng yên.
2. Màu lưu sRGB. Bản đồ nhám, kim loại, gồ ghề lưu dạng không màu (non-color), gộp kênh ORM để nhẹ file.
3. Dùng bản đồ thu nhỏ dần (mipmap) và lọc dị hướng để chữ không răng cưa khi nghiêng.
4. Cạnh hộp bo 0,5 đến 1 mm, không sắc như dao. Hộp thật có khe nắp và tai gài thì thể hiện bằng normal, không cần dựng hình.
5. Màu thương hiệu so với ảnh nghiêng 3/4 chụp thật, lệch nhìn thấy được là chưa đạt.

**Ánh sáng:**

1. Trên trang xem: dùng model-viewer với môi trường trung tính (`environment-image="neutral"`), `tone-mapping="neutral"` để màu nhãn không bị ngả, `exposure` chỉnh sao cho nền trắng của nhãn ra trắng chứ không xám, không cháy.
2. Bóng đổ mềm dưới chân (`shadow-intensity` khoảng 0,8 đến 1, `shadow-softness` khoảng 0,8).
3. Không có vệt loá che chữ ở góc Mặt trước và Mặt sau.
4. Ảnh studio kết xuất bằng Cycles: 3 đèn mềm (đèn chính 45 độ, đèn phụ đối diện yếu hơn, đèn viền phía sau), nền trắng liền, quản lý màu ở chế độ Standard (không dùng Filmic hay AgX vì làm bạc màu nhãn).
5. Ảnh studio và model trên web phải cùng tông màu.

### Bước 3. Trang xem thử

Làm 1 trang HTML tĩnh `xem-thu/index.html` dùng model-viewer:

1. Lưới 20 sản phẩm, bấm vào mở model.
2. Xoay bằng ngón tay, chụm để phóng to, nút "Mặt trước" và "Mặt sau" quay về góc đọc nhãn.
3. Trong lúc tải hiện ảnh studio làm ảnh chờ.
4. Chạy tốt ở màn hình rộng 360 px, không thanh kéo ngang.
5. Màu chủ đạo #186932 và #7dbe34.

Phần điểm chạm hiện "Thành phần", "Liều dùng" và phần gắn vào web đào tạo **chưa làm ở đợt này**. Chữ đó phải lấy từ sheet và chờ sếp duyệt nội dung trước.

## 7. Làm theo 2 đợt

**Đợt 1, làm mẫu 3 sản phẩm**, mỗi dạng một cái: 1 hộp, 1 chai, 1 túi. Chọn trong các sản phẩm đã đủ ảnh, ưu tiên GENTADOX, BOGARU, NUTRIMAX. Nộp xong thì dừng, chờ kiểm và chờ anh Vũ xoay thử.

**Đợt 2, 17 sản phẩm còn lại**, chỉ làm sau khi anh Vũ ok mẫu.

## 8. Cách nộp

- Nhánh `codex/3d-san-pham`, tạo từ nhánh `codex/dao-tao`.
- Mọi thứ nằm trong `dao-tao/3d/`: `anh-goc/`, `nhan-phang/`, `mo-hinh/`, `anh-studio/`, `xem-thu/`, `BAN-GIAO.md`.
- Không sửa file nào ngoài `dao-tao/3d/`.
- `BAN-GIAO.md` ghi: bảng 20 sản phẩm (dạng, kích thước, số tam giác, dung lượng .glb, trạng thái), danh sách ảnh cần chụp lại, công cụ và phiên bản đã dùng.

## 9. Tiêu chí kiểm (Claude kiểm từng dòng)

| Mã | Kiểm gì | Đạt khi |
|---|---|---|
| K1 | Chữ trên nhãn phẳng so với ảnh gốc | Không sai, thiếu, thừa ký tự nào. So từng dòng ở vùng thành phần, liều dùng, số đăng ký |
| K2 | Dấu vết AI vẽ lại | Không có chữ méo, chữ vô nghĩa, logo biến dạng |
| K3 | Tỉ lệ model | Lệch kích thước thật không quá 2% |
| K4 | Dung lượng | Mỗi .glb không quá 2 MB, dưới 20.000 tam giác |
| K5 | Đọc được | Phóng to trên điện thoại vẫn đọc được dòng liều dùng |
| K6 | Mối ghép nhãn chai | Không lệch chữ, không hở, không lặp |
| K7 | Trang xem thử | Mở được ở 360 px, xoay và phóng mượt, nút Mặt trước, Mặt sau đúng |
| K8 | Ảnh studio | Nền trắng sạch, đúng màu thật, đủ 3 góc |
| K9 | Phạm vi | Không có file nào ngoài `dao-tao/3d/` bị đổi |
| K11 | Bề mặt | Đúng chất liệu thật theo bảng ở Bước 2A, không có bóng đổ hay vệt loá dính trong ảnh nhãn |
| K12 | Ánh sáng | Nền trắng ra trắng, màu thương hiệu đúng với ảnh thật, bóng đổ mềm, chữ không bị loá ở 2 góc đọc nhãn |
| K10 | Chỗ mờ | Mọi chỗ không đọc được đều có trong danh sách chụp lại, không bị vẽ đè |

## 10. Việc cần anh Vũ

1. Gom ảnh theo mục 4 vào 1 thư mục, mỗi sản phẩm 1 thư mục con. Ít nhất 3 sản phẩm mẫu trước (1 hộp, 1 chai, 1 túi).
2. Nói "chốt plan 3D" để giao Antigravity.
