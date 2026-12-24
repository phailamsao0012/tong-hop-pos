# App bản 25: sửa lần 3 (24/12/2026)

Đầu não đã xem 27 ảnh mới của commit `a543a029`: nét khắc không còn cắt chữ, thẻ và phiếu nền trơn sạch quầng, sáng tối đều đúng mẫu anh duyệt. Còn đúng một chỗ: trang mở trong phiếu (Hồ sơ khách mở từ thẻ khách trong phòng chat) bị dải nền che mất tên trang, nút quay lại và nút tìm.

## Vì sao

`StatusBarBackdrop` lấy chiều cao vùng giờ của cửa sổ. Trang trong phiếu không có vùng giờ, nên dải đó nằm đúng lên đầu phiếu.

## Sửa

Tệp vá `ban-25-lan-3.patch`, một tệp `Frame.swift`, áp trên `a543a029`:

```bash
git fetch origin claude/project-thread-lu0258
git show origin/claude/project-thread-lu0258:docs/plans/2026-12-24-nen-khac-chim/ban-25-lan-3.patch > /tmp/ban-25-lan-3.patch
git apply --check /tmp/ban-25-lan-3.patch && git apply /tmp/ban-25-lan-3.patch
```

Chiều cao dải nay lấy theo vùng an toàn phía trên của chính trang đó, không quá vùng giờ của cửa sổ. Trang thường vẫn cao như cũ, trang trong phiếu thì cao 0. Mười một trang dùng `childChrome()` đều là khung cuộn nằm trong vùng an toàn, nên không trang nào mất dải.

## Kiểm

1. Dựng Debug và Release, chạy lại DECODE và FORMAT. Số bản giữ 25.
2. Chụp phiếu Hồ sơ khách mở từ thẻ khách, sáng và tối: thấy tên trang, nút quay lại, nút tìm. Bấm nút quay lại thì phiếu đóng.
3. Chụp một trang con thường đang cuộn dở (Thông báo hoặc Bot báo cáo), sáng và tối: vùng giờ vẫn có dải nền, chữ cuộn lên không đè lên giờ và pin.
4. Chụp trang Hồ sơ khách mở từ tab (không phải phiếu), sáng.
