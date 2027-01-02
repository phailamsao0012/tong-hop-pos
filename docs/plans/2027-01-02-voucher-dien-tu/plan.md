# Voucher điện tử gửi khách qua Zalo

Ngày 02/01/2027. Nền 837b6024. Dùng lại phần voucher đã có: `docs/plans/2026-12-24-voucher-giay`, `docs/plans/2026-12-28-voucher-dinh-don`.
Trạng thái: **chờ anh Vũ duyệt**. Chưa viết code.

## 1. Anh Vũ muốn gì
- 09h39: CSKH lên web hoặc app tạo voucher, chọn khách, bấm tạo thì ra mã ngẫu nhiên và gắn luôn cho khách đó. Khi khách mua, kiểm mã có đúng khách không.
- 09h40: mã không đúng khách thì **không chặn**. Web báo đỏ rõ ràng "Thông tin khách hàng không đúng", CSKH tự quyết. Mọi việc có lịch sử.

## 2. CSKH dùng thế nào
1. **Tạo.** Mở Voucher, bấm "Tạo voucher điện tử", tìm khách bằng vài số điện thoại hoặc tên, chọn loại voucher, bấm Tạo.
2. **Gửi.** Web ra ảnh hai mặt theo form của anh. Mặt trước thêm tên khách và mã, mặt sau có mã và QR. Nút "Chép ảnh", "Tải ảnh" trên web và "Chia sẻ" trên app. CSKH dán vào Zalo đang chat. Web không tự nhắn Zalo.
3. **Khách mua.** Kiểm mã, chọn khách đang mua:

| Kết quả | Màu | Dùng được không |
|---|---|---|
| Đúng khách, còn hạn, chưa dùng | Xanh: "Đúng khách, chưa dùng" | Có |
| Mã của khách khác | Đỏ: "Thông tin khách hàng không đúng" | Có, bấm thêm "Vẫn dùng" |
| Quá hạn | Đỏ: "Voucher quá hạn từ ngày …" | Có, bấm thêm "Vẫn dùng" |
| Đã dùng | Đỏ: "Đã dùng ở đơn …, ngày …" | Không, mỗi mã dùng một lần |
| Đã huỷ, không có mã này | Đỏ, ghi đúng lý do | Không |

4. **Bấm Dùng** thì mã gắn vào đơn của khách, như phần đính mã đang có. Đơn chưa về web thì chờ rồi tự gắn.

## 3. Luật
- Tạo voucher **chưa phải là đã dùng**. Khách mua đơn khác mà không đưa mã thì mã còn nguyên. Mã chỉ thành đã dùng khi CSKH bấm Dùng hoặc ghi mã vào ghi chú đơn.
- Đơn huỷ hoặc hoàn thì mã mở lại, như voucher giấy.
- Ghi chú đơn của khách khác có mã này: vẫn tính đã dùng, hiện đỏ ở mục Cần xem.
- Nhân viên CSKH chỉ tạo cho khách mình đang giữ. Leader, Mentor: khách của team mình. Chủ hệ thống, giám đốc: mọi khách.
- Mỗi khách có một voucher điện tử còn hạn cho mỗi loại. Bấm tạo lại thì web mở voucher cũ để gửi lại. Muốn mã mới thì huỷ mã cũ.
- Huỷ: người tạo huỷ được khi mã chưa dùng. Chủ hệ thống, giám đốc huỷ được mọi mã chưa dùng.
- Khi báo đỏ sai khách, người ngoài phạm vi **không thấy** tên, số điện thoại của khách thật hay tên nhân viên team khác.
- Mã ngẫu nhiên bằng bộ sinh an toàn, bỏ các ký tự dễ nhầm (0/O, 1/I/L), không trùng với mã giấy.

- Mức giảm theo **giá trị đơn**: chủ hệ thống đặt các mức (từ, đến, giảm bao nhiêu) cho từng chương trình. Khi bấm Dùng, web tự hiện mức giảm đúng với đơn. Đơn không rơi vào mức nào thì hiện "Chưa đủ mức giảm".
- Chương trình có ngày bắt đầu và ngày hết hạn. Tạo và gửi được trước ngày bắt đầu; kiểm mã trước ngày đó báo đỏ "Chưa tới ngày áp dụng", vẫn có nút "Vẫn dùng".
- Web chỉ nhắc mức giảm. Nhân viên vẫn tự ghi giảm giá vào đơn trên Pancake, vì web không ghi lên Pancake.

## 4. Lịch sử
Dùng sổ `voucher_su` đang có (chỉ thêm, không sửa, không xoá). Ghi: ai tạo, cho khách nào, lúc nào; mỗi lần mở lại ảnh; mỗi lần kiểm mã; **mỗi lần kiểm hoặc dùng sai khách, ghi cả khách được cấp và khách đang mua**; dùng ở đơn nào; quá hạn vẫn dùng; huỷ; mở lại.
Trang Voucher thêm lọc "Giấy / Điện tử" và "Dùng sai khách".

## 5. Chia việc
**Tổ web tổng**
- [ ] Máy chủ: loại voucher điện tử, tạo, huỷ, kiểm mã kèm khách, dùng kèm xác nhận. Logic ở `lib/voucher/`, route mỏng.
- [ ] Ảnh voucher dựng ở máy chủ thành PNG, cùng cách dựng ảnh báo cáo đang có, nên web và app ra cùng một ảnh.
- [ ] Giao diện web: nút tạo, màn kết quả có ảnh, kiểm mã đổi màu, lịch sử. Thêm nút tạo ở hồ sơ khách.
- [ ] Chủ hệ thống đặt loại voucher (tên, quà hoặc mức giảm, số ngày hạn) trên web, không viết cứng trong code.
- [ ] Số ảo và bài kiểm cho từng dòng ở mục 2, 3, gồm hai người bấm Dùng cùng lúc.

**Tổ app iOS** (iPhone và Android): tạo, xem ảnh, chia sẻ, kiểm mã báo đỏ, lịch sử. Làm sau khi có đường API.

**Tài khoản nhân viên CSKH:** hiện chưa có. Cần anh gửi danh sách ai được mở, làm riêng sau khi bản này chạy.

**Hạn:** đơn đặt hàng ghi cần nhận ngày 04/01/2027. Web làm trước, app làm sau.

## 6. Khai báo
- Dữ liệu: thêm bảng nhỏ `voucher_dien_tu` và dòng mới trong các bảng voucher, web tự tạo khi ghi lần đầu. **Không migration.** Không sửa, không xoá mã giấy đang có.
- Không ghi lên Pancake, không thêm lượt gọi Pancake. Không đổi số liệu, cách tính, lương, KPI.
- Quyền: không mở thêm quyền xem khách.
- Chi phí: không có. Gửi bằng tay qua Zalo.
- File form, tên quà và mức giảm để trên máy chủ, không đưa vào repo công khai. Không ghi mã vào log hay ảnh minh hoạ.
- Tắt nhanh: một công tắc riêng cho voucher điện tử. Tắt thì không tạo mới, mã đã gửi vẫn kiểm và dùng được.
- Quay lại 837b6024: dữ liệu còn nguyên, nhưng bản cũ không nhận ra mã điện tử. Vì vậy có lỗi thì ưu tiên tắt công tắc.

## 7. Tiêu chí xong
- [ ] Tạo, gửi ảnh, kiểm đúng khách, kiểm sai khách báo đỏ mà vẫn dùng được, dùng, huỷ đơn mở lại: chạy đủ bằng số ảo.
- [ ] Quét QR trên ảnh đã qua Zalo (Zalo nén ảnh) vẫn đọc được.
- [ ] Nhân viên, Mentor, Leader không thấy khách hay người của team khác.
- [ ] Toàn bộ mã giấy giữ nguyên trạng thái trước và sau khi lên bản.
- [ ] `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build` đạt. Anh xem ảnh mẫu rồi mới lên web.

## 8. Kết quả
- Web thật chạy bản 656edde1 từ 12h17 ngày 02/01/2027. Bộ kiểm 2.124/2.124 đạt, theo dõi 27 phút không có lỗi 5xx.
- Đã nạp mẫu voucher của anh. Toàn bộ mã giấy giữ nguyên (so hash trước và sau).
- Đã mở trang Voucher cho mentor CSKH. Tài khoản nhân viên CSKH chờ danh sách.
- Có tài liệu PDF hướng dẫn CSKH (để nơi riêng).
- App iPhone và Android đã dựng, chưa phát.
- Chưa thử: gửi ảnh qua Zalo thật rồi quét QR.
