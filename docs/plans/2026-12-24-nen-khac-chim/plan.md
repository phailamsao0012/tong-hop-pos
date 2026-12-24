# Nền khắc chìm cho app iPhone (bản 25)

Anh Vũ nhắn 24/12/2026 17h58, kèm ảnh màn Tổng quan bản 24: "T muốn phần nền có dạng hoạ tiết khắc chìm ấy, có được k".
Anh đang chọn trên trang bấm thử "Nền khắc chìm" (4 kiểu, số ảo). Trong lúc chờ, làm trước theo kiểu **1. Trống đồng** (kiểu Đầu não khuyên). Anh chọn kiểu khác thì Đầu não thay ảnh trong thư mục này, code chỉ đổi một hằng số `lat`.

Phạm vi: chỉ đổi hình nền. Không đổi số, chữ, nút, thứ tự khối hay quyền xem.

## 1. Kết quả phải thấy
- Mọi trang có vệt xanh ở đầu trang đều có hoạ tiết chìm phủ hết nền, đứng yên khi cuộn. Khối trắng nằm trên và che hoạ tiết.
- Thẻ xanh dùng cùng hoạ tiết, thay cho hình ruộng trắng 15% đang có.
- Có bản cho màn sáng và màn tối.
- Chữ nằm thẳng trên nền vẫn đọc rõ.

| Màn sáng | Màn tối |
|---|---|
| ![Màn sáng](mau-sang.jpg) | ![Màn tối](mau-toi.jpg) |

Ảnh trên là ảnh dựng bằng trang web, số ảo. App làm theo đúng cỡ và độ đậm này.

## 2. Ảnh đã làm sẵn
Chép hai thư mục cạnh plan này vào `ios/Megatech/Megatech/Assets.xcassets/`:
- `NenKhac.imageset`: nền trang, 440 x 956 pt, có bản sáng và bản tối.
- `TheKhac.imageset`: lớp trên thẻ xanh.

Ảnh trong suốt, chỉ có bóng và viền sáng của nét khắc, để đậm nhất. Độ đậm chỉnh trong code: nền `0.68`, thẻ `0.78` (mức "Vừa" của trang bấm thử).

## 3. Chỗ sửa trong code (gốc 83334049)
1. `TheXanh.swift`, thêm hai lớp dùng chung:

```swift
/// Hoạ tiết khắc chìm của nền. Neo mép trên để nền trang, đầu màn và dải che vùng giờ khớp nhau.
struct HoaTietNen: View {
    /// true: ảnh nhỏ lát đều (lá lồng, logo chìm). false: ảnh phủ cả màn (trống đồng, vân ruộng).
    static let lat = false
    static let dam = 0.68, damThe = 0.78
    @Environment(\.colorSchemeContrast) private var tuongPhan
    var body: some View {
        if tuongPhan != .increased {
            Group {
                if Self.lat {
                    Image(decorative: "NenKhac").resizable(resizingMode: .tile)
                } else {
                    GeometryReader { g in
                        let k = max(1, g.size.width / 440)
                        Image(decorative: "NenKhac").resizable()
                            .frame(width: 440 * k, height: 956 * k)
                            .frame(width: g.size.width, height: g.size.height, alignment: .top)
                    }
                }
            }
            .opacity(Self.dam).allowsHitTesting(false).accessibilityHidden(true)
        }
    }
}
/// Hoạ tiết trên thẻ xanh, neo góc trên phải, thẻ cao bao nhiêu cũng không lộ mép.
struct HoaTietThe: View {
    @Environment(\.colorSchemeContrast) private var tuongPhan
    var body: some View {
        if tuongPhan != .increased {
            Group {
                if HoaTietNen.lat { Image(decorative: "TheKhac").resizable(resizingMode: .tile) }
                else { Color.clear.overlay(alignment: .topTrailing) { Image(decorative: "TheKhac") } }
            }
            .opacity(HoaTietNen.damThe).allowsHitTesting(false).accessibilityHidden(true)
        }
    }
}
```

2. `NenTren.body`: thêm `.overlay { HoaTietNen() }` ngay sau overlay vệt xanh, trước `.clipped()`.
3. `StatusBarBackdrop` (`Frame.swift`) chỉ vẽ `NenTren.vet` nên sẽ lộ một dải trơn ở vùng giờ. Đặt thêm `HoaTietNen()` đè lên `NenTren.vet`, cùng neo mép trên, trước `.clipped()`.
4. `TheXanhNen.nen`: bỏ dòng `LogoField()...`, thay bằng `HoaTietThe()`. Xoá `LogoField` nếu không còn chỗ dùng. 12 chỗ gọi `.theXanh(` không phải sửa.
5. Các trang đầy đủ còn dùng nền trơn `Palette.bg` (ví dụ `DeptsHome.swift`, `VanDonTabView.swift`, `StaffCallHistoryView.swift`, `MarketingView.swift`, `CskhOverview.swift`, `Shared.swift`): trang thì đổi sang `NenTren()`, tấm trượt lên (sheet), màn đăng nhập, màn khoá thì giữ nền trơn.
6. Chữ nằm thẳng trên nền: thêm quầng màu nền để nét khắc không cắt ngang chữ.

```swift
struct ChuTrenNen: ViewModifier {
    var mau: Color = Palette.mtBackground
    func body(content: Content) -> some View {
        content.shadow(color: mau, radius: 1).shadow(color: mau.opacity(0.9), radius: 2.5)
    }
}
```

   Dùng cho: `TabHeader` và `ChildHeader` (màu quầng theo vệt xanh đầu trang: sáng 0xDCF1C5, tối 0x102C1D), `CapNhatLuc`, `GroupTitle` và các tiêu đề nhóm, dòng chú thích, dòng "Đang tải", trang trống nằm ngoài khối trắng.

## 4. Không làm
- Không cho hoạ tiết chạy, trượt theo cuộn hay đổi theo giờ.
- Không đặt hoạ tiết vào khối trắng, tấm trượt lên, bong bóng tin nhắn.
- Không vẽ hoạ tiết bằng Path lúc chạy, chỉ dùng ảnh đã làm sẵn.

## 5. Kiểm trước khi nộp
| # | Kiểm | Đạt khi |
|---|---|---|
| 1 | Chụp Tổng quan, Sale, CSKH, MKT, Vận đơn, Tin nhắn, một phòng chat, Khác, một trang con | Có hoạ tiết, không vệt cắt ở đầu màn và vùng giờ |
| 2 | Cuộn lên xuống, kéo tải lại, mở bàn phím trong phòng chat | Hoạ tiết đứng yên, không giật, không nhảy |
| 3 | Màn sáng và màn tối, đổi ngay khi app đang mở | Đổi đúng bản ảnh |
| 4 | Bề ngang 375, 390, 402, 440 và iPad | Phủ hết nền, không hở mép dưới |
| 5 | Chữ phụ trên nền (13 đến 14 pt) | Đọc rõ, có quầng, không bị nét khắc cắt ngang |
| 6 | Bật Tăng tương phản trong máy | Hoạ tiết ẩn, còn nền trơn |
| 7 | Cuộn danh sách dài ở máy thật | Mượt như bản 24 |
| 8 | Cỡ gói app | Tăng không quá 2,5 MB |

Ảnh chụp dùng dữ liệu ảo. Lên TestFlight chỉ khi anh bấm.
