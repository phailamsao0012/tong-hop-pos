import SwiftUI

// Khung chung của màn đăng nhập, "Chào mừng trở lại" và "App đang khoá": nền sáng EntryBackdrop (ba quầng sáng trôi chậm),
// linh vật logo đứng trên mép thẻ. Sau màn mở đầu, linh vật cùng thẻ trồi lên từ dưới.

struct LoginShell<Content: View>: View {
    var mood: MascotMood
    var gaze: CGPoint
    /// Tăng 1 để thẻ rung (sai mật khẩu / Face ID không khớp).
    var shake: Int
    let content: Content
    @Environment(IntroState.self) private var intro
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(mood: MascotMood, gaze: CGPoint = .zero, shake: Int = 0, @ViewBuilder content: () -> Content) {
        self.mood = mood; self.gaze = gaze; self.shake = shake; self.content = content()
    }

    var body: some View {
        let shown = intro.stage != .play
        ZStack {
            // Lúc màn mở đầu đang phủ kín thì chỉ để nền: không vẽ linh vật, thẻ phía sau cho đỡ tốn máy.
            EntryBackdrop()
            if shown {
                GeometryReader { g in
                    let topSpace = min(156, max(88, g.size.height * 0.19))
                    let mascotWidth = (topSpace * (230.0 / 176.0)).rounded()
                    let innerTop = (topSpace * (62.0 / 176.0)).rounded()
                    ScrollView {
                        // Linh vật đứng trên mép thẻ và rung cùng thẻ khi sai (như .den-card.is-shake của web); co giãn theo chiều cao màn hình.
                        ZStack(alignment: .top) {
                            VStack(spacing: 14) { content }
                                .frame(maxWidth: .infinity)
                                .padding(.top, innerTop).padding(.horizontal, 18).padding(.bottom, 20)
                                .background(card)
                                .frame(maxWidth: 420)
                                .padding(.top, topSpace)
                            PoppingMascot(mood: mood, gaze: gaze, width: mascotWidth)
                        }
                        .modifier(CardShake(phase: CGFloat(shake)))
                        .animation(reduceMotion ? nil : .linear(duration: 0.45), value: shake)
                        .padding(.horizontal, 16).padding(.vertical, 12)
                        .frame(maxWidth: .infinity, minHeight: g.size.height)
                    }
                    .scrollDismissesKeyboard(.interactively)
                }
                // Linh vật cùng thẻ trồi lên từ dưới, rõ dần (như .den-stage của web khi màn mở đầu phóng to xong).
                .transition(.modifier(active: RiseIn(on: false), identity: RiseIn(on: true)))
            }
        }
        .animation(reduceMotion ? nil : .timingCurve(0.16, 1, 0.3, 1, duration: 1), value: shown)
    }

    @ViewBuilder private var card: some View {
        // Build 21: thẻ gọn kiểu app ngân hàng. Nền sáng: trắng gần đặc, viền xanh rất nhạt, bóng mềm; nền tối: cùng tông thẻ của app.
        RoundedRectangle(cornerRadius: 24, style: .continuous)
            .fill(Palette.dynamic(0xFFFFFF, 0x12211B, lightAlpha: 0.9, darkAlpha: 0.97))  // tối: cùng tông mtSurfaceCard
            .overlay(RoundedRectangle(cornerRadius: 24, style: .continuous).stroke(Palette.dynamic(0x186932, 0xA7C6B3, lightAlpha: 0.12, darkAlpha: 0.2)))
            .shadow(color: Palette.dynamic(0x0A2A15, 0x020E09, lightAlpha: 0.12, darkAlpha: 0.9), radius: 24, y: 14)
    }
}

/// Linh vật nảy lên khi hiện (như .den-husky của web: den-pop 0,8 giây, từ thấp 46 điểm và nhỏ 90% bật lên quá đà rồi về chỗ).
private struct PoppingMascot: View {
    let mood: MascotMood
    let gaze: CGPoint
    var width: CGFloat = 230
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var popped = false
    var body: some View {
        // Kiểu B (anh chốt 23/12): logo "sống" và phản ứng khi gõ. Giảm chuyển động: đứng yên.
        MegatechMascot(mood: mood, gaze: gaze)
            .frame(width: width)
            .shadow(color: Palette.dynamic(0x0A2A15, 0x020E09, lightAlpha: 0.16, darkAlpha: 0.55), radius: 13, y: 12)
            .scaleEffect(popped || still ? 1 : 0.9, anchor: .bottom)
            .offset(y: popped || still ? 0 : 46)
            .opacity(popped || still ? 1 : 0)
            .allowsHitTesting(false)
            .onAppear {
                if still { popped = true }
                else { withAnimation(.timingCurve(0.2, 0.9, 0.25, 1.25, duration: 0.8)) { popped = true } }
            }
    }
}

private struct RiseIn: ViewModifier {
    let on: Bool
    func body(content: Content) -> some View {
        content.opacity(on ? 1 : 0).offset(y: on ? 0 : 90).scaleEffect(on ? 1 : 0.96).blur(radius: on ? 0 : 6)
    }
}

/// Tiêu đề chữ chuyển xanh chanh → xanh bạc hà như .den-title của web.
struct LoginTitle: View {
    let text: String
    var size: CGFloat = 34
    var body: some View {
        Text(text).font(.system(size: size, weight: .bold)).tracking(-0.5)
            .foregroundStyle(LinearGradient(colors: [Palette.dynamic(0x1D7A3A, 0xe4f99a), Palette.dynamic(0x0F4A24, 0x8bd5ab)], startPoint: .top, endPoint: .bottom))
            .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
    }
}

/// Thẻ rung sang hai bên rồi đứng lại (như .den-card.is-shake).
struct CardShake: GeometryEffect {
    var phase: CGFloat
    var animatableData: CGFloat {
        get { phase }
        set { phase = newValue }
    }
    func effectValue(size: CGSize) -> ProjectionTransform {
        let f = phase - phase.rounded(.down)
        return ProjectionTransform(CGAffineTransform(translationX: 7 * sin(f * .pi * 4) * (1 - f), y: 0))
    }
}
