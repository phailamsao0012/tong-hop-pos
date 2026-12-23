import SwiftUI

// Bộ giao diện 2.0 anh Vũ gửi (anh bấm "ok giao diện 2.0" 12/12/2026 23h51): vòng KPI kiểu Apple Fitness, băng rôn xanh
// thương hiệu, thanh ca kiểu Flighty. Màu lấy từ Palette (không chép màu/logo app khác). Ngưỡng đỏ TL chốt Sale giữ 40%
// (anh chốt 6/12), không dùng 42 của bộ mẫu.

enum Kit20 {
    static let brand = Color(red: 0x18 / 255, green: 0x69 / 255, blue: 0x32 / 255)
    static let brandLight = Color(red: 0x26 / 255, green: 0x80 / 255, blue: 0x3B / 255)
    static let brandDeep = Color(red: 0x0D / 255, green: 0x4D / 255, blue: 0x27 / 255)
    /// Xanh bạc hà sáng trên nền băng rôn.
    static let mint = Color(red: 0x96 / 255, green: 0xD6 / 255, blue: 0x42 / 255)
    static let ringTrack = Palette.mtTextPrimary.opacity(0.09)
    /// Ngưỡng đỏ tỷ lệ chốt Sale (%): dưới 40 là đỏ.
    static let saleRedBelow: Double = 40
}

/// Vòng tiến độ: nền mờ, cung bo tròn đầu, bật lò xo khi số đổi.
struct MTActivityRing: View {
    let progress: Double
    var size: CGFloat = 56
    var lineWidth: CGFloat = 6
    var color: Color = Palette.mtSuccessInk
    var track: Color = Kit20.ringTrack
    var center: String = ""
    var caption: String?
    @Environment(\.accessibilityReduceMotion) private var reduce

    var body: some View {
        ZStack {
            Circle().stroke(track, lineWidth: lineWidth)
            Circle()
                .trim(from: 0, to: min(1, max(0, progress)))
                .stroke(color, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .shadow(color: color.opacity(0.35), radius: 4)
                .animation(reduce ? nil : .spring(duration: 0.6), value: progress)
            label
        }
        .frame(width: size, height: size)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([caption, center].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ": "))
        .accessibilityHidden(center.isEmpty && caption == nil)
    }

    private var label: some View {
        VStack(spacing: 1) {
            if !center.isEmpty {
                Text(center).font(.system(size: max(11, size * 0.24), weight: .bold, design: .rounded)).monospacedDigit()
                    .lineLimit(1).minimumScaleFactor(0.6)
            }
            if let caption {
                Text(caption).font(.system(size: max(11, size * 0.15), weight: .medium)).opacity(0.82).lineLimit(1).minimumScaleFactor(0.75)
            }
        }.padding(lineWidth + 2)
    }
}

/// Nền băng rôn xanh thương hiệu: dải chuyển xanh, quầng sáng góc trên trái, viền trắng mảnh, bóng xanh.
struct BrandBanner: ViewModifier {
    var radius: CGFloat = 26
    func body(content: Content) -> some View {
        content
            .padding(16)
            .foregroundStyle(.white)
            .environment(\.colorScheme, .dark)
            .background { background }
            .clipShape(.rect(cornerRadius: radius, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: radius, style: .continuous).strokeBorder(.white.opacity(0.2), lineWidth: 1) }
            .shadow(color: Kit20.brand.opacity(0.42), radius: 18, y: 10)
    }
    private var background: some View {
        ZStack {
            LinearGradient(colors: [Kit20.brandLight, Kit20.brand, Kit20.brandDeep], startPoint: .topLeading, endPoint: .bottomTrailing)
            RadialGradient(colors: [Kit20.mint.opacity(0.28), .clear], center: .topLeading, startRadius: 8, endRadius: 180)
        }
        .accessibilityIgnoresInvertColors()
    }
}

/// Ô kính mờ tối trên băng rôn (dải POS).
struct BannerGlass: ViewModifier {
    var radius: CGFloat = 16
    func body(content: Content) -> some View {
        content
            .background(.black.opacity(0.18), in: .rect(cornerRadius: radius, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: radius, style: .continuous).strokeBorder(.white.opacity(0.1), lineWidth: 1) }
    }
}

extension View {
    func brandBanner(radius: CGFloat = 26) -> some View { modifier(BrandBanner(radius: radius)) }
    func bannerGlass(radius: CGFloat = 16) -> some View { modifier(BannerGlass(radius: radius)) }
}

/// Thanh ca kiểu Flighty: giờ bắt đầu, thanh tỷ lệ chốt nóng, vạch mốc 40%, núm sáng ở vị trí hiện tại, giờ kết thúc.
struct ShiftTrack: View {
    let start: String
    let end: String
    /// Tỷ lệ chốt nóng 0...1.
    let rate: Double
    let tone: Color

    var body: some View {
        HStack(spacing: 10) {
            Text(start).font(.system(size: 11.5, weight: .bold, design: .rounded)).monospacedDigit().foregroundStyle(Palette.mtTextSecondary)
            GeometryReader { geo in bar(geo.size.width) }.frame(height: 16)
            Text(end).font(.system(size: 11.5, weight: .bold, design: .rounded)).monospacedDigit().foregroundStyle(Palette.mtTextSecondary)
        }
        .accessibilityHidden(true)
    }

    private func bar(_ w: CGFloat) -> some View {
        let r = min(1, max(0, rate))
        return ZStack(alignment: .leading) {
            Capsule().fill(Kit20.ringTrack).frame(height: 9)
            Capsule().fill(tone).frame(width: w * r, height: 9)
            Rectangle().fill(Palette.mtTextPrimary.opacity(0.6)).frame(width: 2, height: 15)
                .offset(x: w * Kit20.saleRedBelow / 100)
            Circle().fill(.white).frame(width: 15, height: 15)
                .overlay(Circle().stroke(tone, lineWidth: 3))
                .shadow(color: tone.opacity(0.45), radius: 4)
                .offset(x: max(0, min(w - 15, w * r - 7.5)))
        }
        .frame(height: 16)
    }
}
