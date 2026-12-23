import SwiftUI

// Build 21 (anh Vũ chốt kiểu 2, 22/12/2026): thanh dưới 7 mục vẽ riêng, không dùng thanh của TabView (quá 5 mục thì TabView
// gom vào "More"). Một dải liền sát hai mép và đáy; mục đang mở nằm trong chấm tròn xanh nổi, mép thanh cong lên ôm chấm,
// đổi mục thì chấm trượt sang có nảy nhẹ (Giảm chuyển động: đổi ngay, không trượt).

/// Một mục của thanh dưới.
struct MainTabItem: Identifiable, Equatable {
    let tab: MainTab
    let title: String
    let icon: String
    var badge = 0
    var id: MainTab { tab }
}

enum MainBar {
    /// Phần thanh nằm trên vùng an toàn đáy (pt): mép thanh ở y = 25, chấm nổi lên tới y = 2, chữ hết ở khoảng y = 80.
    static let height: CGFloat = 82
    /// Mép trên của dải thanh tính từ đỉnh khung thanh.
    static let edge: CGFloat = 25
    /// Đỉnh chỗ mép cong ôm chấm.
    static let bump: CGFloat = 2
    static let dot: CGFloat = 46
    static let dotTop: CGFloat = 8
    static let inset: CGFloat = 6
    /// Lò xo của mẫu (v = (v + (đích − x)·0,16)·0,7 mỗi khung 60 hình/giây): độ cứng 0,16·60² ≈ 576, giảm chấn −ln(0,7)·60 ≈ 21,4.
    static let spring = Animation.interpolatingSpring(mass: 1, stiffness: 576, damping: 21.4)
    /// Màu chấm: nền sáng #186932, nền tối #7dbe34.
    static let dotColor = Palette.dynamic(0x186932, 0x26803B)
    /// Biểu tượng trong chấm: nền sáng trắng, nền tối xanh đen.
    static let onDot = Palette.dynamic(0xFFFFFF, 0xFFFFFF)
    static let badgeColor = Palette.badge
    /// Hai màu hình của mục chưa mở.
    static let offA = Palette.dynamic(0x4D7A60, 0x93B3A5)
    static let offB = Palette.dynamic(0xB9DC93, 0x3F6B4E)
}

/// Dải thanh: mép trên phẳng ở `edge`, cong lên tới `bump` quanh tâm chấm `cx` (đường cong theo mẫu kiểu 2).
struct MainBarShape: Shape {
    var cx: CGFloat
    var animatableData: CGFloat {
        get { cx }
        set { cx = newValue }
    }
    func path(in rect: CGRect) -> Path {
        let y = MainBar.edge, top = MainBar.bump
        var p = Path()
        p.move(to: CGPoint(x: -60, y: y))
        p.addLine(to: CGPoint(x: cx - 48, y: y))
        p.addCurve(to: CGPoint(x: cx, y: top), control1: CGPoint(x: cx - 26, y: y), control2: CGPoint(x: cx - 30, y: top))
        p.addCurve(to: CGPoint(x: cx + 48, y: y), control1: CGPoint(x: cx + 30, y: top), control2: CGPoint(x: cx + 26, y: y))
        p.addLine(to: CGPoint(x: rect.width + 60, y: y))
        p.addLine(to: CGPoint(x: rect.width + 60, y: rect.height + 60))
        p.addLine(to: CGPoint(x: -60, y: rect.height + 60))
        p.closeSubpath()
        return p
    }
}

/// Chỉ phần mép trên (để kẻ viền mảnh, không kẻ ra ngoài hai bên và đáy).
private struct MainBarEdge: Shape {
    var cx: CGFloat
    var animatableData: CGFloat {
        get { cx }
        set { cx = newValue }
    }
    func path(in rect: CGRect) -> Path {
        let y = MainBar.edge, top = MainBar.bump
        var p = Path()
        p.move(to: CGPoint(x: -2, y: y))
        p.addLine(to: CGPoint(x: cx - 48, y: y))
        p.addCurve(to: CGPoint(x: cx, y: top), control1: CGPoint(x: cx - 26, y: y), control2: CGPoint(x: cx - 30, y: top))
        p.addCurve(to: CGPoint(x: cx + 48, y: y), control1: CGPoint(x: cx + 30, y: top), control2: CGPoint(x: cx + 26, y: y))
        p.addLine(to: CGPoint(x: rect.width + 2, y: y))
        return p
    }
}

struct MainTabBarView: View {
    let items: [MainTabItem]
    let selected: MainTab
    let onSelect: (MainTab) -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let n = max(1, items.count)
            let slot = (w - MainBar.inset * 2) / CGFloat(n)
            let index = items.firstIndex { $0.tab == selected } ?? 0
            let cx = MainBar.inset + slot * (CGFloat(index) + 0.5)
            ZStack(alignment: .topLeading) {
                // Phần vẽ (dải thanh, viền, chấm) không phải nút: ẩn khỏi VoiceOver.
                ZStack(alignment: .topLeading) {
                    MainBarShape(cx: cx)
                        .fill(Palette.card)
                        .shadow(color: Color(hex: 0x0A2A15).opacity(0.13), radius: 4.5, x: 0, y: -3)
                    MainBarEdge(cx: cx)
                        .stroke(Palette.line, lineWidth: 1)
                    Circle()
                        .fill(MainBar.dotColor)
                        .frame(width: MainBar.dot, height: MainBar.dot)
                        .position(x: cx, y: MainBar.dotTop + MainBar.dot / 2)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityHidden(true)
                HStack(spacing: 0) {
                    ForEach(items) { item in
                        MainTabButton(item: item, isOn: item.tab == selected, count: n) { onSelect(item.tab) }
                            .frame(width: slot)
                    }
                }
                .padding(.horizontal, MainBar.inset)
            }
            .animation(reduceMotion ? nil : MainBar.spring, value: index)
            .animation(reduceMotion ? nil : MainBar.spring, value: w)
        }
        .frame(height: MainBar.height)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Thanh mục")
        // Chữ trên thanh không phóng theo cỡ chữ của máy (giữ 7 mục vừa một hàng); nhấn giữ một mục thì hiện chữ to.
        .dynamicTypeSize(.large)
    }
}

private struct MainTabButton: View {
    let item: MainTabItem
    let isOn: Bool
    let count: Int
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            ZStack(alignment: .top) {
                Color.clear
                // Bản 23: hình hai màu Solar; mục đang mở trắng trong chấm xanh.
                Ico(item.icon, kieu: .haiMau, size: 24)
                    .soMau(isOn ? MainBar.onDot : MainBar.offA, isOn ? MainBar.onDot.opacity(0.62) : MainBar.offB)
                    .frame(width: 26, height: 24)
                    .overlay(alignment: .topTrailing) {
                        if item.badge > 0 {
                            Text(item.badge > 99 ? "99+" : "\(item.badge)")
                                .font(.system(size: 10, weight: .bold))
                                .monospacedDigit()
                                .foregroundStyle(.white)
                                .padding(.horizontal, 4.5)
                                .frame(minWidth: 17, minHeight: 17)
                                .background(MainBar.badgeColor, in: Capsule())
                                .overlay(Capsule().stroke(Palette.card, lineWidth: 1.5))
                                .fixedSize()
                                .offset(x: 9, y: -6)
                        }
                    }
                    .offset(y: isOn ? -18.5 : 0)
                    .padding(.top, 38)
                Text(item.title)
                    .font(.system(size: count > 5 ? 10 : 11, weight: isOn ? .bold : .medium))
                    .tracking(-0.2)
                    .foregroundStyle(isOn ? MainBar.dotColor : Palette.muted)
                    .lineLimit(1)
                    .fixedSize()
                    .padding(.top, 66)
            }
            // Vùng chạm: cả bề ngang của mục, từ mép thanh (mục đang mở: từ đỉnh chấm) xuống đáy, cao hơn 44 pt.
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .contentShape(Rectangle().offset(y: isOn ? MainBar.dotTop : MainBar.edge))
        }
        .buttonStyle(.bam)
        .frame(height: MainBar.height)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(item.title)
        .accessibilityValue(item.badge > 0 ? "\(item.badge) tin chưa đọc" : "")
        .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
        .accessibilityHint(isOn ? "Đang mở. Chạm lại để về đầu trang." : "")
        .accessibilityShowsLargeContentViewer {
            Label(item.title, so: item.icon)
        }
    }
}

/// Trạng thái dùng chung của thanh dưới: số phòng chat đang mở (trong phòng chat thanh ẩn như Build 20).
@Observable final class MainBarState {
    static let shared = MainBarState()
    var chatRooms = 0
}

extension View {
    /// Màn này ẩn thanh dưới khi đang hiện (phòng chat), hiện lại khi rời màn.
    func hidesMainBar() -> some View {
        onAppear { MainBarState.shared.chatRooms += 1 }
            .onDisappear { MainBarState.shared.chatRooms = max(0, MainBarState.shared.chatRooms - 1) }
    }
    /// Trang đầu của một mục: bấm lại mục đang mở thì cuộn về `anchor` (id của khối đầu trang).
    func scrollsToTopOnReselect(_ proxy: ScrollViewProxy, anchor: String) -> some View {
        modifier(ReselectScrollTop(proxy: proxy, anchor: anchor))
    }
}

private struct ReselectScrollTop: ViewModifier {
    let proxy: ScrollViewProxy
    let anchor: String
    @Environment(AppNav.self) private var nav: AppNav?
    @Environment(\.mainTab) private var tab
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    func body(content: Content) -> some View {
        content.onChange(of: nav?.scrollTopTick ?? 0) { _, _ in
            guard let nav, let tab, nav.scrollTopTab == tab, nav.path(for: tab).isEmpty else { return }
            withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.35)) { proxy.scrollTo(anchor, anchor: .top) }
        }
    }
}

private struct MainTabKey: EnvironmentKey { static let defaultValue: MainTab? = nil }
extension EnvironmentValues {
    /// Mục thanh dưới chứa màn này (nil: ngoài thanh dưới, ví dụ trang mở trong hộp).
    var mainTab: MainTab? {
        get { self[MainTabKey.self] }
        set { self[MainTabKey.self] = newValue }
    }
}

/// Mục Sale / MKT: trang gốc là trang bộ phận đã có (Route.dept), có đường đi riêng (AppNav.salePath / mktPath).
struct DeptTabHome: View {
    let dept: CompanyDept
    @Environment(AppNav.self) private var nav
    var body: some View {
        @Bindable var nav = nav
        NavigationStack(path: dept == .mkt ? $nav.mktPath : $nav.salePath) {
            DeptDestination(dept: dept, root: true)
                .appRoutes()
        }
    }
}
