# Đính voucher cho khách, phát ngẫu nhiên, lịch sử từng tờ

Ngày 28/12/2026. Nhánh `claude/voucher-dinh-don-2812`, nền 6aee8ba8. Tiếp plan `docs/plans/2026-12-24-voucher-giay`.

## Anh Vũ muốn gì
- 10h03: bỏ voucher ngẫu nhiên vào đơn CSKH, không định danh đơn nào. Khách muốn mua tiếp thì gọi CSKH, nhân viên chỉ kiểm mã đã dùng hay chưa.
- 10h05: CSKH đính mã cho khách ngay trên app hoặc web, tìm khách bằng vài số hoặc chữ đầu.
- 10h07: đính cho khách và số điện thoại trước, đơn lên thì gắn vào luôn, không ghi ngược vào Pancake.
- 10h09: "tất cả phải có lịch sử".

## Cách làm
1. **Phát ngẫu nhiên theo bộ.** Tờ chưa ghi phát là "chưa dùng". Đơn có mã trong ghi chú (có hay không chữ ĐỔI) là đã dùng ở đơn đó. Riêng "KÈM + mã" vẫn là tờ bỏ kèm gói. Cài ở `app_settings.voucher_ngau_nhien_v1`: không có dòng này = mọi bộ bật; `{"bo":[]}` = tắt, về luật 24/12.
2. **Đính.** Kiểm mã ra "Chưa dùng" thì tìm khách, chọn, bấm Đính. Mã thành đã dùng ngay. Khách có đơn hôm nay thì chọn đơn; không thì chờ đơn.
3. **Tự gắn đơn.** Sau mỗi lượt kéo đơn, tờ đang chờ được gắn vào đơn đầu tiên của đúng số điện thoại, cùng cửa hàng. Nhận cả đơn lên tối đa 30 phút trước lúc đính vì đơn về web trễ vài phút; đơn người đính đã thấy mà không chọn thì không gắn.
4. **Cần xem** thêm hai việc: "Đã đính mã mà chưa thấy đơn" (quá 3 ngày) và "Mã đã đính cho khách khác" (ghi chú đơn của khách khác có mã đó).
5. **Gỡ đính.** Người đính gỡ trong ngày; chủ hệ thống, giám đốc lúc nào cũng được. Đơn gắn bị huỷ hoặc hoàn thì mã tự mở lại như luật cũ.
6. **Lịch sử.** Mỗi việc trên một tờ là một dòng chỉ thêm, có ai, lúc nào, khách, đơn. Trigger trong database chặn sửa và xoá.
7. **Giao diện.** Ẩn "Phát cho khách" và "Nên gọi", thêm "Đã đính", bấm một tờ ra dòng thời gian.

## Dữ liệu và chi phí
- Ba bảng nhỏ `voucher_dinh`, `voucher_su`, `voucher_nho` (`BANG_DINH` ở `lib/voucher/bang.ts`). Web tự tạo ở lần ghi đầu tiên, cùng kiểu các bảng voucher cũ, **không có migration**. Lần đó chép các việc cũ thành dòng lịch sử đầu tiên.
- Dưới 1.000 dòng đính; lịch sử vài nghìn dòng mỗi đợt voucher. Đọc theo khoá và chỉ mục sẵn có, không thêm chỉ mục trên bảng đơn.
- Không ghi lên Pancake, không thêm lượt gọi Pancake.

## Quyền
- Không mở thêm quyền xem. Tìm khách đi đúng đường tìm khách sẵn có. Gõ đủ số điện thoại thì đính được cho khách mới, web không nói thêm gì về số đó.
- Người đính thấy khách mình vừa đính. Người khác theo quyền xem đơn như trước.

## Tiêu chí xong
- [x] Luật ở `lib/voucher/dinh.ts`, việc làm ở `lib/voucher/thao-tac-dinh.ts`, lịch sử ở `lib/voucher/lich-su.ts`
- [x] Bài kiểm `tests/voucher-dinh.test.ts`; các bài voucher cũ vẫn đạt
- [x] Số ảo trong `lib/demo/voucher.ts` có đủ: đã gắn đơn, chờ đơn, chờ quá 3 ngày, trùng khách
- [ ] Anh xem hình và bấm thẻ lên web

## Quay lại
- Tắt riêng phần phát ngẫu nhiên: đặt `voucher_ngau_nhien_v1` = `{"bo":[]}`. Mã đã đính vẫn giữ.
- Về bản cũ: chạy lại bản 6aee8ba8. Bản cũ không biết bảng đính, nên mã đã đính mà đơn chưa ghi mã sẽ hiện là chưa đổi quà. Dữ liệu đính còn nguyên, lên lại bản mới là thấy.
