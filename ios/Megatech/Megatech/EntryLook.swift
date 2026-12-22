import SwiftUI

// Màn vào app nền sáng (Build 21, anh Vũ 22/12/2026: màn vào cũ nền đêm có tia chớp "ghê", đổi sang tươi sáng, thân thiện với
// nông nghiệp, có chuyển động). Dùng chung cho màn logo khi mở app, đăng nhập, "Chào mừng trở lại" và "App đang khóa".
// Nền trắng xanh rất nhạt có vệt nắng loang chậm; bản tối giữ xanh đêm dịu, không có tia chớp. Bật Giảm chuyển động: nền đứng yên.

/// Hai phương án anh chọn: A = logo tĩnh ở màn đăng nhập; B = logo "sống" (bò gật đầu, gà mổ, heo vẫy đuôi, gõ mật khẩu thì nhắm mắt).
enum EntryStyle: String {
    case a, b
    static var current: EntryStyle {
        #if DEBUG
        if let v = ProcessInfo.processInfo.environment["MEGATECH_ENTRY"]?.lowercased(), let s = EntryStyle(rawValue: v) { return s }
        #endif
        return .b
    }
}

/// Nền màn vào: sáng (trắng xanh rất nhạt, quầng nắng vàng nhạt và quầng xanh lá trôi chậm) hoặc tối (xanh đêm dịu).
struct EntryBackdrop: View {
    @Environment(\.accessibilityReduceMotion) private var still
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.colorScheme) private var scheme
    @State private var born = Date.now

    var body: some View {
        let dark = scheme == .dark
        TimelineView(.animation(minimumInterval: 1.0 / 30, paused: still || scenePhase != .active)) { tl in
            let t = still ? 0 : tl.date.timeIntervalSince(born)
            Canvas { ctx, size in Self.draw(&ctx, size: size, t: t, dark: dark) }
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    static func draw(_ ctx: inout GraphicsContext, size: CGSize, t: Double, dark: Bool) {
        let top = Color(hex: dark ? 0x10241A : 0xF8FCF4), bottom = Color(hex: dark ? 0x08130D : 0xE6F2DD)
        ctx.fill(Path(CGRect(origin: .zero, size: size)), with: .linearGradient(Gradient(colors: [top, bottom]),
                                                                              startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)))
        // Ba quầng sáng trôi rất chậm (chu kỳ 16–23 giây), như nắng sớm loang trên đồng.
        let w = Double(size.width), h = Double(size.height)
        let blooms: [(UInt32, UInt32, Double, Double, Double, Double, Double, Double)] = [
            // màu sáng, màu tối, độ đậm sáng, độ đậm tối, tâm x, tâm y, bán kính (theo chiều rộng), chu kỳ
            (0xFFF1C2, 0x2A4A1C, 0.75, 0.45, 0.82, 0.08, 0.95, 19),
            (0xCDEBB0, 0x1D4B30, 0.70, 0.55, 0.12, 0.55, 0.85, 23),
            (0xE3F5D2, 0x173D28, 0.65, 0.40, 0.70, 0.95, 0.90, 16),
        ]
        for (i, b) in blooms.enumerated() {
            let ph = t / b.7 * 2 * .pi + Double(i) * 1.7
            let c = CGPoint(x: w * (b.4 + 0.07 * sin(ph)), y: h * (b.5 + 0.04 * cos(ph * 0.8)))
            let r = w * b.6 * (1 + 0.06 * sin(ph * 1.3))
            let col = Color(hex: dark ? b.1 : b.0).opacity(dark ? b.3 : b.2)
            ctx.fill(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: 2 * r, height: 2 * r)),
                     with: .radialGradient(Gradient(colors: [col, col.opacity(0)]), center: c, startRadius: 0, endRadius: r))
        }
    }
}
