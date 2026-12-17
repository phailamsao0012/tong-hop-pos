# Đánh giá tài liệu đào tạo Thú y và đề xuất web đào tạo 5 ngày

Ngày 17/12/2026. Người lập: Claude (tổ kỹ thuật web Megatech), theo yêu cầu của anh Vũ.
Nguồn: Google Sheet "MEGATECH TỔNG - THÚ Y", đọc đủ 11 tab, chỉ đọc, không sửa gì.
Giá bán và combo không đưa vào file này.

---

## 1. Kết luận nhanh

1. Tài liệu đủ để dạy **Ngày 1 (sản phẩm)** và **Ngày 2 (kịch bản)**. Ngày 3 (chương trình bán hàng) có nội dung nhưng còn rời rạc. **Bài test chưa có câu hỏi nào.** Anh thêm **Ngày 4: hướng dẫn dùng Pancake** (17/12), nên khoá học thành 5 ngày, bài test là Ngày 5. Sheet chưa có phần Pancake.
2. Trước khi đưa cho nhân viên mới học, cần sửa **3 nhóm lỗi nặng**:
   - liều dùng trong kịch bản và phác đồ cao hơn nhãn sản phẩm;
   - số ngày ngưng thuốc trong phác đồ ngắn hơn nhãn;
   - một số câu tư vấn vượt vai trò nhân viên bán hàng (bảo khách tự tiêm kháng sinh, tăng liều, chích tai).
   Nếu đưa nguyên lên web đào tạo, nhân viên sẽ học thuộc và nói đúng những câu sai này với khách.
3. Làm web đào tạo riêng (không vào web tổng) là **làm được, chi phí 0 đồng** vì chạy trên Cloudflare gói miễn phí (anh chốt 17/12), không đụng máy PC. Cần sếp chốt 6 câu ở mục 6 để lên plan.

---

## 2. Tài liệu có gì, khớp với ngày nào

| Ngày | Nội dung cần | Tab trong sheet | Mức sẵn sàng |
|---|---|---|---|
| Ngày 1: Sản phẩm | Tên, quy cách, công dụng, liều, ngưng thuốc | SẢN PHẨM (20 dòng) | Khá. Thông tin nhãn đầy đủ, nhưng thiếu ảnh và một nửa thiếu link tài nguyên |
| Ngày 2: Kịch bản | Thoại bán hàng, thoại CSKH | SALE MYCOS, KỊCH BẢN (34 dòng), CSKH MYCOS | Khá. Có khung 5 bước rõ ràng. Cần sửa liều và câu thoại rủi ro |
| Ngày 3: Chương trình bán hàng | Combo, quà tặng, cách chào | GIÁ CSKH LỢN, GIÁ CSKH GÀ | Trung bình. Có bảng combo nhưng chưa có "khi nào dùng combo nào" |
| Ngày 4: Dùng Pancake | Đăng nhập, giao diện, tìm khách, ghi chú, tạo đơn, trạng thái đơn, việc riêng Sale/CSKH | (không có) | **Chưa có**, cần tab mới PANCAKE + ảnh/video |
| Ngày 5: Bài test | Câu hỏi, đáp án, điểm đậu | (không có) | **Chưa có** |
| Tham khảo thêm | Bệnh, lịch chăm, vaccine, phác đồ | BỆNH THƯỜNG GẶP (57 dòng), LỊCH CHĂM GÀ, VACINE CHO LỢN, PHÁC ĐỒ GÀ | Có ích, nhưng là nơi có nhiều lỗi nhất (mục 3) |
| Không thuộc thú y | Sản phẩm lúa | KỊCH BẢN VÔ GẠO | Nên tách ra file khác |

---

## 3. Lỗi cần sửa trước khi đào tạo (xếp theo mức nặng)

### 3.1 Liều trong phác đồ cao hơn nhãn — NẶNG

So với chính cột "Thông tin sản phẩm" ở tab SẢN PHẨM:

| Sản phẩm | Nhãn (tab SẢN PHẨM) | Tab PHÁC ĐỒ GÀ ghi | Chênh |
|---|---|---|---|
| GENTADOX | Gia cầm 1g/5kg thể trọng (= 2g/10kg) | 3g/10**g** thể trọng; chỗ khác 5–6g/10kg | 1,5–3 lần nhãn. Có chỗ ghi nhầm "10g" thay vì "10kg" |
| BOGARU | Gia cầm 1ml/10kg thể trọng | 10ml/10kg thể trọng | 10 lần nhãn |
| OXYTETRA 50 | Điều trị 3–5 ngày | Tab SALE MYCOS: trộn 7–10 ngày, nghỉ 1 tuần, trộn tiếp 7–10 ngày | Gấp 2–4 lần số ngày trên nhãn |
| Men tỏi | (không ghi tăng liều) | Tab KỊCH BẢN: "vật nuôi bị bệnh: gấp đôi liều" | Cần kiểm với nhãn |

Cần một người có chuyên môn thú y duyệt lại và thống nhất **một con số duy nhất** cho mỗi sản phẩm. Web đào tạo sẽ lấy liều từ tab SẢN PHẨM, nên kịch bản và phác đồ phải khớp tab đó.

### 3.2 Số ngày ngưng thuốc trước khi bán thịt — NẶNG

- Tab PHÁC ĐỒ GÀ ghi **"Ngưng thuốc 5 ngày trước khi khai thác thịt"** (ghi ở 2 chỗ).
- Nhãn trong tab SẢN PHẨM: GENTADOX gia cầm **7 ngày**, DOXY TYLO gia cầm 7 ngày, GENTADOX MAX gia cầm 7 ngày, OXYTETRA 50 **21 ngày**.
- Ngưng thiếu ngày là rủi ro tồn dư kháng sinh trong thịt. Nên sửa thành "ngưng theo nhãn của thuốc dùng lâu nhất" và ghi số ngày cụ thể từng thuốc.

### 3.3 Câu tư vấn vượt vai trò nhân viên bán hàng — NẶNG

Tab "BỆNH THƯỜNG GẶP SAU KHI CHĂM SÓC" có các câu dạy nhân viên:
- bảo khách mua thuốc tiêm kháng sinh về tự tiêm (Enrofloxacine + Sultrim, Ceftiofur, Gentamox), toàn là thuốc **không có** trong danh mục sản phẩm của mình;
- "dùng liều gấp 3 lần";
- tiêm kháng sinh cho nái vừa đẻ;
- "cắt tĩnh mạch tai".

Đây là việc của bác sĩ thú y, không phải nhân viên bán hàng qua điện thoại. Đề xuất: giữ tab này làm tài liệu **cho người có chuyên môn**, còn bản đào tạo nhân viên chỉ dạy "nhận biết dấu hiệu → khuyên khách gọi thú y địa phương / chuyển cho người phụ trách kỹ thuật".

### 3.4 Câu thoại dễ bị khách bắt lỗi — TRUNG BÌNH

Tab KỊCH BẢN có:
- "được Bộ Nông nghiệp giới thiệu lên VTV3", "Bộ Nông nghiệp đang chạy chương trình hỗ trợ" → cần giấy tờ chứng minh, không có thì bỏ;
- nhắc "hàng giả, hàng nhái" khi so với sản phẩm khách đang dùng → dễ thành chê đối thủ;
- "Men tỏi là kháng sinh tự nhiên", "hoàn toàn từ thảo dược, an toàn tuyệt đối" → cần khớp thành phần trên nhãn (BOGARU nhãn có Lysine và các chất khác, không chỉ thảo dược);
- "gấp 3 lần công dụng sản phẩm cô đang dùng", "thành phần dinh dưỡng gấp 3–5 lần" → không có số đo thì nên nói mềm hơn.

### 3.5 Lỗi trình bày — NHẸ

- Tab SẢN PHẨM: hai dòng cùng số thứ tự 19 (SUPER BIO-100 và GENTADOX MAX).
- Cột HÌNH ẢNH: chỉ 2/20 sản phẩm có ảnh (GANMAX PRO, AN THAI BỔ NÁI). Ngày 1 học sản phẩm rất cần ảnh bao bì.
- Cột LINK TÀI NGUYÊN: 9/20 sản phẩm chưa có link.
- Cột QUY CÁCH trống ở GANMAX PRO và AN THAI BỔ NÁI.
- Tab GIÁ CSKH GÀ có HEPAPLUS nhưng tab SẢN PHẨM chưa có dòng HEPAPLUS. Không có sản phẩm nào tên "Mycos" (Mycos là tên bệnh/dự án, bộ bán thật là OXYTETRA 50 + gói bổ huyết), nên ghi rõ trong tài liệu để nhân viên mới khỏi nhầm.
- Lỗi chính tả rải rác ("Gió 1 kg", "sức đè kháng", "rội loạn", "Genadox").
- Một ô ghi đường link Google Sheet thay cho tiêu đề (đầu tab KỊCH BẢN).

---

## 4. Còn thiếu để đủ 5 ngày

1. **Bài test Ngày 5**: chưa có câu nào. Đề xuất 30 câu trắc nghiệm, trộn thứ tự mỗi lần thi:
   - 12 câu sản phẩm (liều, ngưng thuốc, công dụng, quy cách);
   - 10 câu kịch bản (chọn câu trả lời đúng khi khách nói X);
   - 8 câu chương trình bán hàng (combo nào hợp khách nào).
   Em có thể soạn nháp từ chính sheet (sau khi sửa mục 3), người phụ trách đào tạo duyệt.
2. **Ảnh bao bì** cho 18 sản phẩm còn thiếu.
3. **Ngày 3**: một bảng "tình huống → combo nên chào → câu thoại", thay vì chỉ có bảng giá.
4. **Mục tiêu từng ngày**: học xong ngày đó phải làm được gì (ví dụ Ngày 1: nói đúng liều và ngưng thuốc của 10 sản phẩm chính).

---

## 5. Đề xuất web đào tạo riêng

**Địa chỉ:** `daotao.posmegatech.com` (tên miền con, tách hẳn khỏi web tổng, không đụng số liệu bán hàng).

**Chạy ở đâu:** Cloudflare gói miễn phí (anh chốt 17/12, cho khoẻ PC). Không thuê máy chủ, chi phí 0 đồng; mức dùng ước tính thấp hơn mức miễn phí hơn 50 lần.

**Lấy nội dung:** đọc thẳng Google Sheet này mỗi đêm (hoặc khi bấm "Cập nhật"). Người phụ trách sửa sheet là web đổi theo, không cần nhờ kỹ thuật.

**Màn hình chính:**

| Màn | Nội dung |
|---|---|
| Trang chủ học viên | 5 ô Ngày 1–5, ô nào học xong có dấu ✓, ngày sau chỉ mở khi xong ngày trước |
| Ngày 1 | Thẻ sản phẩm: ảnh, quy cách, công dụng, liều, ngưng thuốc. Cuối ngày 5 câu hỏi nhanh |
| Ngày 2 | Kịch bản theo bước (mở đầu → khai thác → nỗi đau → giới thiệu → chốt), có ô "khách nói gì thì trả lời gì" |
| Ngày 3 | Chương trình bán hàng theo tình huống |
| Ngày 4 | Hướng dẫn Pancake từng bước có ảnh/video, phần chung + phần riêng Sale/CSKH |
| Ngày 5 | Bài test 30 câu, chấm tự động, hiện điểm và câu sai kèm giải thích |
| Trang quản lý | Ai đang học tới đâu, điểm thi, ai trượt; tải danh sách |

**Chia 2 bộ phận (đã chốt 17/12):** **Sale** và **CSKH** học 2 lộ trình riêng.
- Ngày 1 (sản phẩm): chung cho cả 2 bộ phận.
- Ngày 2 (kịch bản): Sale học tab SALE MYCOS (gọi khách mới, chốt đơn). CSKH học tab KỊCH BẢN + CSKH MYCOS (hướng dẫn sau mua, chăm sóc, bán thêm).
- Ngày 3 (chương trình bán hàng): Sale học combo chào khách mới. CSKH học bảng GIÁ CSKH LỢN / GÀ.
- Ngày 4 (Pancake): phần chung (đăng nhập, giao diện, tìm khách, ghi chú, tạo đơn, trạng thái đơn) + phần riêng (Sale: nhận khách mới, chốt đơn; CSKH: tìm khách cần chăm sóc, gọi, đơn mua lại).
- Ngày 5 (bài test): 2 đề riêng, mỗi đề 30 câu, phần sản phẩm dùng chung ngân hàng câu hỏi.

**Vào web (đã chốt 17/12):** học viên nhập **Họ tên + Mã nhân viên + Chức vụ**. Web đào tạo hỏi web tổng xem 3 thông tin này có khớp **hồ sơ nhân sự** không:
- Khớp và người đó đang làm việc → vào được, tự xếp vào lộ trình Sale hoặc CSKH theo bộ phận trong hồ sơ.
- Không khớp → báo "Thông tin chưa khớp hồ sơ nhân sự, liên hệ HR", không cho vào.
- Người đã nghỉ việc → không vào được.
- Web tổng chỉ trả lời "khớp / không khớp + bộ phận", không gửi hồ sơ, số điện thoại hay lương sang web đào tạo.
- Nhân viên mới phải được HR tạo hồ sơ trên web trước thì mới học được.
- Họ tên so khớp không phân biệt hoa thường, có dấu hay không dấu, thừa dấu cách.

**Bảo mật:** chỉ người khớp hồ sơ mới vào được; nội dung không cho tải xuống hàng loạt; mỗi lần vào và mỗi bài thi đều ghi nhật ký.

**Thời gian làm (ước):** khoảng 4–5 ngày làm việc (bên ngoài làm, chi tiết kỹ thuật ở plan.md cùng thư mục) sau khi sếp chốt mục 6 và tài liệu đã sửa mục 3.

---

## 6. Đã chốt và còn chờ sếp

**Đã chốt (17/12):**
- Chia 2 bộ phận Sale và CSKH, mỗi bộ phận một lộ trình.
- Vào web bằng Họ tên + Mã NV + Chức vụ, phải khớp hồ sơ nhân sự trên web tổng.

**Còn chờ sếp:**
1. **Ai học?** Chỉ nhân viên mới, hay cả nhân viên cũ học lại?
2. **Thi trượt thì sao?** Điểm đậu bao nhiêu (đề xuất 80%)? Được thi lại mấy lần, cách nhau bao lâu?
3. **Ai duyệt chuyên môn?** Người nào sửa và ký duyệt liều, ngưng thuốc, câu tư vấn ở mục 3 trước khi đưa lên?
4. **Kết quả thi báo cho ai?** Chỉ học viên xem, hay báo leader / quản lý / HR? Có tính vào thử việc không?
5. **Tab KỊCH BẢN VÔ GẠO** (sản phẩm lúa) có đưa vào đào tạo này không, hay là khoá riêng?
