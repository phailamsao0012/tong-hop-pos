# App bản 25: danh sách sửa sau khi kiểm (24/12/2026)

Bản đã kiểm: nhánh `codex/ios-app-lan-11`, commit `75b52c75`. Nền Vân ruộng khớp ảnh mẫu, mốc "Đã đếm tới", nút voucher và ghi chú dưới bảng đều đạt. Còn các chỗ dưới đây, sửa một lượt rồi nộp lại.

## Phải sửa trước khi lên TestFlight

1. **Dải đầu trang con đè 14 pt lên nội dung.** `DauConNen` (Kit.swift) đục tới `safeAreaInsets.top + 14`, còn đầu trang Sale, MKT, Thông báo, Danh sách đơn bắt đầu ở +8. Nút tròn bị xén đầu, số đỏ trên chuông mất gần hết.
   - Kit.swift, `DauConNen`: `.frame(height: max(0, g.safeAreaInsets.top - 14))`.
   - Kit.swift, `DauManNen`: bỏ `.padding(.bottom, -14)` bên trong `.mask` (đang cộng hai lần nên đoạn mờ không chạy, thẻ cuộn lên bị cắt thẳng). Giữ `.padding(.bottom, -14)` bên ngoài.
2. **Danh sách đơn, Chi tiết đơn, Cài đặt bot vẫn nền trơn**, nên lộ dải xanh cắt cứng ở đầu.
   - Shared.swift (Danh sách đơn, Chi tiết đơn): bỏ `.background(Palette.mtBackground)` để thấy `NenTren()` của `brandNav()`.
   - Chat/BotViews.swift (Cài đặt bot): dùng `NenTren()` khi không mở trong phiếu; trong phiếu giữ nền trơn.
3. **Nét khắc gạch ngang chữ.** Chữ nào nằm thẳng trên nền khắc thì phải có quầng. Làm ở khuôn chung trước:
   - `PageTitle`, `SectionHead`, `GioSoDong`, `TrangRong`, `groupedSection` (tab Khác): `chuTrenNen()`.
   - Đầu phòng chat (tên phòng và dòng "Gửi 22h hôm nay", "… thành viên", trạng thái), chữ "Tin nhắn" đầu tab: `chuTrenVet()`.
   - Dòng "Theo nhân viên…" ở Cuộc gọi CSKH, dòng mô tả đầu Danh sách đơn, tên mục trong Chi tiết đơn, nguồn số MKT, chú thích Vận đơn, dòng phiên bản cuối tab Khác, nút ⓘ cạnh "4 bộ phận".
   - Tiêu đề do thanh của máy vẽ thì không gắn quầng được: trong `DauConNen` giảm độ đậm hoạ tiết còn khoảng 0,3.
   - Không gắn quầng vào từng hàng danh sách hay từng tin nhắn.
4. **Phòng chat đã ghim**: nền chỉ có sọc xanh trong suốt nên nét khắc chạy xuyên tên và tin nhắn. Chat/ChatList.swift: `.listRowBackground(Color.mtSurfaceCard.overlay(r.pinnedRoom ? Palette.mtRowStripe : .clear))`.
5. **Màu quầng sai** (viền trắng ở màn sáng, hào quang xanh ở màn tối) vì `.brightness(1)` vượt mức trắng. Đổi sang tô đúng màu rồi cắt theo hình chữ:
   ```swift
   content.background {
       mau.padding(-6).mask {
           ZStack { ForEach(0..<8, id: \.self) { i in
               let g = Double(i) * .pi / 4
               content.offset(x: 2.5 * cos(g), y: 2.5 * sin(g))
           } }.blur(radius: 1.2)   // không thêm .padding ở đây: quầng sẽ nhỏ hơn chữ (sửa ở lần 2)
       }
       .allowsHitTesting(false).accessibilityHidden(true)
   }
   ```
   Bật Tăng tương phản (`colorSchemeContrast == .increased`) thì hoạ tiết đã ẩn, nên bỏ luôn quầng.

## Sửa cùng lượt, ô Doanh thu công ty

6. **Qua đêm vẫn để số hôm qua dưới chữ "Hôm nay".** TongQuan23.swift: cho ngày vào khoá, `key = "\(period.key)|\(period.range.0)|\(period.range.1)|\(pos)"`. Sang ngày mới, mở lại app là khoá đổi, ô tự tải lại, số cũ không còn khớp khoá. Cả `HomeView` cũng tải lại khi mở app sang ngày mới, như `HomeFeed` đang làm.
7. **Thử lại một lần là từ đó luôn tải ép**, bỏ qua bộ nhớ 60 giây: `ep = lamMoi != daLamMoi || thuLai > 0`. Thêm `daThuLai` giống `daLamMoi`.
8. **Tải sẵn sai kỳ** khi chọn "Mở app vào: Tổng quan (kỳ Hôm nay)": UnlockPrefetch.swift dùng `NavMemory.open == .home ? Period.today : NavMemory.period`.
9. **Lượt gọi dùng chung chưa gắn tài khoản**: `DoanhThuChung.ref.lay("\(auth.me?.userId ?? "")|\(k)")`.
10. **Dòng "số lúc HH:mm" làm thẻ nhảy cao thấp mỗi lần kéo tải lại**: chỉ hiện khi lượt tải đã lỗi, không hiện lúc đang tải.

## Khi đóng gói

- Số bản trong dự án vẫn là 24, đổi cả 4 chỗ `CURRENT_PROJECT_VERSION` thành 25.
- Chụp lại bằng máy ảo iPhone 17 Pro Max, số ảo, cả sáng và tối: tab Sale, MKT, Vận đơn, Tin nhắn (có một phòng ghim), Khác; trang Thông báo, Danh sách đơn, Chi tiết đơn, Cài đặt bot, một trang con đang cuộn dở, phòng chat. Phòng chat nền tối phải thấy nét khắc ở thân phòng (ảnh 53 chưa có).
- Chưa đưa nút tải lên TestFlight. Đầu não xem ảnh xong sẽ báo.
