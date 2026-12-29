# Plan: nút "Xuất theo ngày", file Excel mỗi dòng một người một ngày

Ngày 29/12/2026. Anh Vũ hỏi 13h39, chọn "Làm cho cả ba bộ phận" lúc 13h41. Người làm: Tổ web tổng. Nền: f89bbe7f.

## 1. Anh cần gì
Nhân viên hỏi mỗi ngày mình có bao nhiêu số New, bao nhiêu số CSKH, tỉ lệ chốt bao nhiêu. Anh muốn lấy một file Excel trả lời câu đó, không phải chọn từng ngày rồi xuất từng file.

## 2. Hiện trạng
- Sale > Nhân viên và Marketing > Tổng quan đã có nút Xuất Excel, mỗi người một dòng, là tổng cả kỳ, không có cột ngày.
- CSKH chưa có file tương ứng. Web đang ẩn "Đơn chia" với CSKH.
- "Báo cáo tùy chỉnh" chỉ chọn theo người hoặc theo ngày, không ghép được hai chiều.

## 3. Sẽ làm
Thêm nút "Xuất theo ngày" cạnh nút Xuất Excel. File mỗi dòng là một người trong một ngày, theo đúng kỳ, POS, team và người đang lọc trên trang.
1. Đợt 1, Sale: Ngày, Nhân viên, POS, Đơn chia, Đơn chốt, Tỷ lệ chốt, Doanh thu đơn chốt.
2. Đợt 2, Marketing: Ngày, Marketer, SĐT trên đơn, Đơn New, Đơn CSKH, TL chốt New, DT chốt, DT CSKH.
3. Đợt 3, CSKH: Ngày, Nhân viên, Đơn chốt, Doanh thu. Chưa có cột số được chia, xem mục 7.
Mỗi file có thêm dòng tổng của từng người để so với file tổng kỳ đang có.

## 4. Cách tính đã chọn
- Dùng đúng các hàm đang tính số trên trang. Không viết cách tính mới, không đổi số nào đang hiện.
- Ngày theo đúng kiểu ngày trang đó đang dùng. Tên cột ghi rõ là số đơn hay số điện thoại.
- Sale và CSKH không cộng vào nhau.
- Quyền xem như trang gốc: ai thấy được người nào trên trang thì file có người đó, máy chủ kiểm.
- Kỳ tối đa 92 ngày một lần xuất.

## 5. Chi phí và rủi ro
Không migration, không gọi Pancake, không ghi dữ liệu thật. Đọc D1 chỉ khi bấm nút, ngang một lần mở trang cùng kỳ. Phần Marketing phải tính thêm theo từng ngày cho mọi marketer nên nặng hơn: đo thời gian trên số ảo kỳ một tháng trước khi nộp.

## 6. Cách kiểm và tiêu chí xong
- Bài kiểm: cộng các ngày của một người trong file bằng dòng của người đó ở file tổng kỳ, với đơn và doanh thu. Tỉ lệ chốt của kỳ tính lại từ tổng, không cộng tỉ lệ.
- Tài khoản bị giới hạn team không lấy được người ngoài phạm vi.
- Mở file bằng Excel đọc được tiếng Việt, ngày đúng định dạng.
- Bốn lệnh typecheck, test, lint, build đạt. Hình và file mẫu bằng số ảo.

## 7. Câu hỏi cho anh
"Số CSKH" của nhân viên CSKH là gì: số khách được chia cho bạn đó chăm trong ngày, hay số đơn bạn đó chốt? Web đang ẩn số chia của CSKH, nên đợt 3 mới có đơn chốt và doanh thu.

## 8. Kết quả
Đợt 1 (Sale) và đợt 2 (Marketing) đã lên web thật 14h16 ngày 29/12/2026: bản e750ed08, quay lại f89bbe7f. Không migration, không đổi số đang hiện, không đổi quyền xem.

Khác với plan ban đầu:
- Sale có thêm cột "Đơn lên". Đầu file ghi rõ tỉ lệ chốt = đơn chốt ÷ đơn lên.
- Marketing có đủ cột của sheet "Hiệu suất marketer", thêm "Số về (chia Sale)" và "Chi phí QC". Chạy được cả khi trang đang xem một người hoặc một team.
- Tổng từng người nằm ở trang riêng trong file, không xen vào các dòng ngày.
- File "Xuất Excel" cũ của hai trang này có dòng đầu ghi kỳ, POS, người đang lọc, giờ xuất; cột rộng theo chữ, tiêu đề đứng yên. Các file Excel khác trên web được nới độ rộng cột.

Đã kiểm trên số ảo:
- Cả bộ 1.994/1.994 bài đạt.
- Cộng các ngày bằng đúng cả kỳ với đơn, tiền và chi phí. Số điện thoại không cộng được, đầu file có ghi.
- Kỳ 29 ngày xuất mất khoảng nửa giây.
- Hình: https://claude.ai/artifact/PqTkLUz1aKQtMJX19uDnKo

Chưa kiểm:
- Bấm xuất trên số thật và thời gian chạy trên số thật.
- Mở file bằng Microsoft Excel thật (đã mở bằng LibreOffice, đã soát theo khung chuẩn, xem mục 11).
- Trang Marketing bằng tài khoản leader.

Chuẩn trình bày (mục 9) đã lên 15h16: bản 39c4dfa8, 1.998/1.998 bài đạt, quay lại e750ed08.
Đợt 3 (CSKH, mục 10) đã lên 15h54: bản ef8cd133, 2.003/2.003 bài đạt, quay lại 24da4930.

## 9. Chuẩn đầu ra của mọi file Excel (anh yêu cầu 29/12/2026)
Áp dụng cho mọi nút xuất Excel trên web. File mới sau này cũng phải theo.

Nội dung:
- File theo đúng thứ đang xem trên màn: kỳ, POS, bộ phận, team, người.
- Đang xem một người thì file chỉ có người đó: không trang team, không dòng tổng cả team.
- Đang xem một team thì file chỉ có team đó.
- Phạm vi người dùng được xem do máy chủ quyết định, file không lấy thêm nguồn nào khác.
- Số trong file bằng số trên màn. Trình bày không được làm đổi số.

Trình bày:
- Dòng 1: tên báo cáo. Dòng 2: kỳ, phạm vi, giờ xuất. Các dòng sau: ghi chú, nếu có.
- Tiêu đề cột nền xanh, chữ trắng, đứng yên khi cuộn; cột đầu cũng đứng yên.
- Viền mảnh, dòng xen kẽ, dòng tổng in đậm.
- Số căn phải, có dấu phân cách. Tỉ lệ một số lẻ, có dấu %. Ngày dd/mm/yyyy. Ô vẫn là số và ngày thật để lọc, cộng được.
- Cột rộng theo chữ. In khổ ngang, vừa bề rộng trang giấy; bảng rất nhiều cột thì chia hai trang.
- Ngoại lệ: file mẫu nhập chi phí giữ dạng trơn vì sẽ nạp lại vào web.

Code dùng chung nằm ở `lib/shared/trang-excel.ts` và `app/save-xlsx.ts`. Hình mẫu số ảo: https://claude.ai/artifact/QfWZWhpy8uLsDS9AK32rW5

## 10. Đợt 3: file CSKH theo ngày (anh chọn "Đếm theo đơn được giao" 29/12/2026)
- Nút "Xuất theo ngày" nằm ở CSKH > Tổng quan (bộ phận CSKH không có trang Nhân viên), theo đúng kỳ, POS, team, nhân viên đang chọn. Trang So sánh nhân viên khi chọn CSKH cũng có nút này.
- Mỗi dòng một người một ngày: đơn được giao, đơn tự tạo, đơn chốt, doanh thu đơn chốt. Không có tỉ lệ chốt. Có trang tổng từng người và trang cách tính.
- Đơn được giao: đơn tạo trong ngày đứng tên nhân viên, do người khác tạo hoặc không ghi người tạo. Đơn tự tạo: chính nhân viên đó tạo. Hai cột cộng lại bằng số đơn lên trên trang.
- Đơn chốt và doanh thu lấy cùng hàm với bảng trên trang. Không đổi số nào trên màn.
- Khách được chia mà chưa có đơn thì chưa đếm được; đầu file ghi rõ.
- Quyền xem số chia của CSKH giữ như cũ: chủ hệ thống và giám đốc. Người khác xuất file thì hai cột đơn được giao, đơn tự tạo để trống.
- Đơn chuyển sang người khác thì tính cho người đang đứng tên lúc xuất.
- Hình mẫu số ảo: https://claude.ai/artifact/XsWJywZNFyLm6FhNuaQrpY
- Cách kiểm: cộng các ngày bằng cả kỳ trên trang, với từng kiểu lọc; đếm lại thẳng từ đơn gốc; thử tài khoản leader.

## 11. Soát lại file bằng thư viện khác (29/12/2026)
Soát 27 file xuất từ web số ảo và file mẫu CSKH, không dùng thư viện đã ghi file. Cả 27 file đạt, không phải sửa gì.
- Khung XML đúng chuẩn ISO/IEC 29500 (khung mà Excel dùng): từng trang, bảng kiểu, bảng chữ, sổ. Bỏ qua thuộc tính `xml:space`, Excel cũng tự ghi thuộc tính này.
- Liên kết giữa các phần trong file đủ, không có vùng gộp chồng nhau, mã kiểu và mã chữ đều có thật.
- Đọc bằng openpyxl: số là số, ngày là ngày. Chỉ cột số điện thoại để dạng chữ, để không mất số 0 đầu.
- Mọi file có tiêu đề đứng yên, A4 ngang, lặp tiêu đề khi in; bảng có dữ liệu thì có lọc. Riêng file mẫu nhập chi phí để trơn theo ngoại lệ ở mục 9.
- Chưa mở bằng Microsoft Excel thật.
