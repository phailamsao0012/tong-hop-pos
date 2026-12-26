# App bản 28: sửa Quét voucher, thêm Đổi hạn dùng

Nền: nhánh `codex/ios-app-lan-12`, commit `41ef910f` (bản 27 + ghi chú). Làm tiếp trên nhánh đó, số bản 28.
Web đi kèm: plan `docs/plans/2026-12-24-voucher-giay/plan.md`, mục "Sửa 26/12/2026" (nhánh `claude/voucher-nhap-ma-2612`).

## 1. Sửa quét QR (việc gấp)

**Hiện tượng (26/12/2026, bản 27 trên máy thật).** Mở Quét voucher, đưa tờ vào khung, quét mãi không ra. Hình trong khung rõ: ảnh chụp màn hình
đưa qua bộ đọc QR khác thì đọc được ngay, chữ trong QR qua được `VoucherMa.laQrVoucher`. Máy chủ không nhận lượt `/api/voucher/kiem` nào.
Vậy camera không trả mã nào về cho app.

**Nguyên nhân nhiều khả năng nhất.** `VoucherCameraView.VC.viewDidLayoutSubviews` đặt
`out.rectOfInterest = preview.metadataOutputRectConverted(fromLayerRect:)` ngay lần bố cục đầu, lúc camera chưa chạy. Phép đổi toạ độ này cần
khổ hình của camera, chưa chạy thì chưa có, nên vùng đọc ra sai (thường là vùng rỗng) và máy không đọc mã nào. Bố cục không chạy lại nên vùng
sai giữ mãi. Máy ảo không có camera nên bản 24–27 chưa lần nào thử được chỗ này.

**Cách sửa: tệp vá `quet.patch` cùng thư mục** (áp từ gốc kho: `git apply docs/plans/2026-12-26-voucher-quet-doi-han/quet.patch`,
lấy tệp từ nhánh `claude/project-thread-lu0258`). Tệp vá chưa được biên dịch, tổ biên dịch và sửa lỗi cú pháp nếu có, giữ nguyên cách làm:

1. Bỏ hẳn `rectOfInterest`. Camera đọc cả khung hình.
2. Thêm `VoucherNgam` (phần thuần, có bài tự kiểm `V28_*`): mỗi QR có tâm tính theo tỉ lệ khung xem (0…1), lấy từ
   `preview.transformedMetadataObject(for:)` lúc đã có hình. Chỉ nhận voucher có tâm trong 64% giữa khung, gần tâm nhất.
   Voucher nằm ngoài vùng giữa thì không nhận, màn hiện "Thấy ô QR rồi, đưa vào giữa khung". QR của thứ khác chỉ nhắc khi nằm ở giữa.
3. Bốn góc khung ngắm vẽ đúng mép vùng nhận (nhỏ hơn trước). Câu nhắc chuyển xuống dưới khung hình, không đè lên hình camera.
4. Gọi lại `chinh(dev)` (zoom 2x, lấy nét gần) sau `startRunning()`.

Ba câu nhắc trên màn cũng là cách dò lỗi nếu máy thật còn trục trặc: câu không đổi = camera không thấy QR; "Thấy ô QR rồi…" = thấy nhưng
lệch khung; "QR này không phải voucher" = đọc được chữ nhưng luật nhận mã từ chối.

**Tiêu chí xong**
- Build Debug và Release không lỗi, không thêm cảnh báo.
- Tự kiểm: các ca `V28_*` đạt, các ca cũ vẫn đạt.
- Ảnh máy ảo (số ảo, `MEGATECH_VOUCHER_CAMERA=duoc`): khung ngắm nhỏ nằm giữa, câu nhắc nằm dưới khung hình, cỡ chữ lớn không tràn.
- Báo cáo ghi rõ: phần camera không thử được trên máy ảo, chờ anh Vũ thử máy thật.

**Không làm:** không đổi `laQrVoucher`, không đổi ô gõ tay, không đổi các bước sau khi nhận mã.

## 2. Đổi hạn dùng voucher (chủ hệ thống)

Anh Vũ 26/12 13h55: muốn đổi được hạn dùng của voucher trên app hoặc web, tệp in giữ nguyên.

**Máy chủ (web làm, có từ bản web kế tiếp)**

`GET /api/voucher/bo` (ai có trang voucher đều gọi được):

```json
{ "bat": true, "homNay": "2026-12-26", "sua": true,
  "bo": [ { "id": 1, "ten": "Bộ quà mẫu A", "han": "2027-03-31", "conNgay": 95 },
          { "id": 2, "ten": "Bộ quà mẫu B", "han": "2027-03-31", "conNgay": 95 } ] }
```

- `bat: false` (không kèm gì khác) = chưa nạp mã hoặc đang tắt: ẩn thẻ.
- `sua` = tài khoản là chủ hệ thống, được đổi hạn. `conNgay` âm = đã hết hạn. `han` là ngày theo giờ Việt Nam, dạng `yyyy-MM-dd`.
- 403 = tài khoản chưa được mở trang voucher (xử lý như các đường voucher khác). 404 hoặc 405 = máy chủ bản cũ: ẩn thẻ, không báo lỗi.

`POST /api/voucher/bo` thân `{ "action": "doi_han", "han": "2027-03-31" }` đổi mọi loại quà; thêm `"bo": 2` thì chỉ đổi loại quà đó.

- 200 `{ "ok": true, "han": "2027-03-31", "soBo": 2 }`.
- 400, 403, 404: `{ "ok": false, "error": "<câu tiếng Việt>" }`. Hiện nguyên câu `error`.

**App**
- Màn Quét voucher, dưới thẻ gõ tay: thẻ "Hạn dùng voucher". Các loại quà cùng hạn: một dòng "Đến hết 31/03/2027 · còn 95 ngày".
  Khác hạn: mỗi loại quà một dòng. Hết hạn thì ghi "đã hết hạn" bằng màu cảnh báo.
- `sua == true`: nút "Đổi hạn" mở phiếu: chọn ngày kiểu lịch (tiếng Việt, múi giờ Việt Nam), dòng "Hạn mới: đến hết dd/MM/yyyy",
  có từ 2 loại quà thì chọn phạm vi "Cả N loại quà" (mặc định) hoặc một loại quà, ghi chú "Chữ in trên tờ không đổi theo.", nút "Lưu hạn mới".
- Cảnh báo ngay trong phiếu, không chặn: ngày đã qua ("Ngày này đã qua: tờ chưa đổi quà thành hết hạn ngay.");
  sớm hơn hạn đang dùng ("Sớm hơn hạn đang dùng: tờ khách đang giữ ghi hạn muộn hơn sẽ bị báo hết hạn.").
- Lưu xong: đóng phiếu, tải lại thẻ, báo "Đã đổi hạn dùng". Lỗi: hiện câu của máy chủ, giữ phiếu. Đang gửi thì khoá nút.
- Số ảo (`VoucherDemo`): 2 loại quà mẫu, `sua` true, POST đổi hạn trong bộ nhớ.

**Tiêu chí xong**
- Tự kiểm: giải mã GET thiếu trường hoặc sai kiểu không vỡ; chữ "còn N ngày", "đã hết hạn"; thân POST đúng dạng trên;
  ngày gửi đi đúng `yyyy-MM-dd` theo giờ Việt Nam khi máy đặt múi giờ khác.
- Ảnh máy ảo: thẻ hạn dùng (cùng hạn, khác hạn, hết hạn), phiếu đổi hạn, tài khoản không phải chủ hệ thống không có nút.

## 3. Việc để bản sau
Cột "Kho XN / Số về" ở Marketing và các mục còn lại của bản 27 không làm trong bản 28.
