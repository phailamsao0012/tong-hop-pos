import SwiftUI
import UIKit
import Charts

// Khung chung giống thiết kế Gemini (plan 2026-11-12, R1): đầu trang có dòng nhỏ + tiêu đề lớn + nút vuông bo 12pt,
// màn con có breadcrumb xanh thay nav bar, một pill lọc rộng hết màn mở bottom sheet, dải nền che vùng giờ/pin khi cuộn.
// Chỉ đổi khung hiển thị; cách lấy số, quyền xem và bộ lọc chung (AppNav) giữ nguyên.

extension AppTab {
    /// Chữ breadcrumb của màn con mở trong tab này.
    var crumb: String {
        switch self {
        case .home: return "Tổng quan"
        case .cskh: return "CSKH"
        case .orders: return "Vận đơn"
        case .overview: return "Tổng quan"
        case .depts: return "Phòng ban"
        case .more: return "Khác"
        case .sale: return "Sale"
        case .mkt: return "MKT"
        case .chat: return "Tin nhắn"
        case .contacts: return "Danh bạ"
        }
    }
}

extension Period {
    /// Dòng nhỏ trên tiêu đề tab: "Tháng 11/2026" cho Tháng này / Tháng trước, còn lại là tên kỳ.
    var kicker: String {
        switch self {
        case .month, .last:
            let parts = range.0.split(separator: "-")
            guard parts.count == 3 else { return title }
            return "Tháng \(parts[1])/\(parts[0])"
        default: return title
        }
    }
}

/// Nút ở đầu trang: vuông bo 12pt, có nền, vùng chạm 44pt.
struct HeaderSquare: ViewModifier {
    func body(content: Content) -> some View {
        // Bản 23: nút tròn trắng 44, bóng nhẹ.
        content.font(.system(size: 19, weight: .regular)).foregroundStyle(Palette.ink)
            .frame(width: 44, height: 44)
            .background(Palette.mtSurfaceCard, in: .circle)
            .modifier(BongNhe())
            .contentShape(.circle)
    }
}

/// Nút mắt: ẩn / hiện số tiền (nhớ trên máy, cùng khoá thp_hide_money với các thẻ số).
struct EyeButton: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    var body: some View {
        Button { hideMoney.toggle() } label: {
            Ico(hideMoney ? "eye.slash" : "eye").modifier(HeaderSquare())
        }
        .buttonStyle(MTPressStyle())
        .accessibilityLabel(hideMoney ? "Hiện số tiền" : "Ẩn số tiền")
    }
}

/// Các nút bên phải tiêu đề tab.
struct HeaderActions: OptionSet {
    let rawValue: Int
    static let sync = HeaderActions(rawValue: 1)
    static let eye = HeaderActions(rawValue: 2)
    static let bell = HeaderActions(rawValue: 4)
    static let qr = HeaderActions(rawValue: 8)
}

/// Nút biểu tượng QR duy nhất ở góc trên màn Thêm (E1): bấm mở máy quét ngay, không dùng thanh công cụ cồng kềnh.
struct QRHeaderButton: View {
    @State private var scanning = false
    var body: some View {
        Button { scanning = true } label: {
            Ico("qrcode.viewfinder").modifier(HeaderSquare())
        }
        .buttonStyle(MTPressStyle())
        .accessibilityLabel("Quét mã QR đăng nhập máy tính")
        .fullScreenCover(isPresented: $scanning) { QRScanScreen() }
    }
}

/// Dải nền phủ vùng giờ, pin, Dynamic Island: nội dung cuộn lên không đè lên thanh trạng thái.
/// ScrollView tràn lên tận mép trên màn, nên phủ một dải ở mép trên, cao đúng vùng an toàn phía trên của chính trang đó
/// (không quá vùng giờ của cửa sổ). Trang mở trong phiếu không có vùng giờ thì dải cao 0: không che tên trang và nút quay lại.
struct StatusBarBackdrop: ViewModifier {
    @MainActor private var topInset: CGFloat {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let window = scenes.flatMap(\.windows).first { $0.isKeyWindow } ?? scenes.first?.windows.first
        return window?.safeAreaInsets.top ?? 0
    }
    func body(content: Content) -> some View {
        // Bản 23: dải che vùng giờ cùng màu vệt xanh đầu trang (NenTren), nền trang cũng là NenTren.
        content.background { NenTren() }.overlay {
            GeometryReader { g in
                // Đúng đoạn đầu của vệt NenTren (cắt theo chiều cao vùng giờ): không lộ mép dải.
                Color.clear.frame(height: max(0, min(topInset, g.safeAreaInsets.top)))
                    .overlay(alignment: .top) { NenTren.vet }
                    // Bản 25: cùng hoạ tiết, cùng neo mép trên màn với NenTren, để vùng giờ không lộ dải trơn.
                    .overlay(alignment: .top) { HoaTietNen() }
                    .clipped()
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                    .ignoresSafeArea(edges: .top)
            }
            .allowsHitTesting(false).accessibilityHidden(true)
        }
    }
}

/// Vòng tỷ trọng gọn (không chú giải): chữ giữa vòng, dòng nhỏ dưới.
struct ShareRing: View {
    let parts: [(value: Double, color: Color)]
    let center: String
    var caption: String? = nil
    var size: CGFloat = 76
    private var shown: [(value: Double, color: Color)] { parts.filter { $0.value.isFinite && $0.value > 0 } }
    var body: some View {
        ZStack {
            if shown.isEmpty {
                Circle().stroke(Palette.wash, lineWidth: size * 0.13).padding(size * 0.065)
            } else {
                Chart(Array(shown.enumerated()), id: \.offset) { _, p in
                    SectorMark(angle: .value("Phần", p.value), innerRadius: .ratio(0.74), angularInset: 1.5)
                        .cornerRadius(3).foregroundStyle(p.color)
                }
            }
            VStack(spacing: 1) {
                Text(center).font(.system(size: max(12, size * 0.17), weight: .heavy, design: .rounded)).monospacedDigit()
                    .lineLimit(1).minimumScaleFactor(0.6)
                if let caption {
                    Text(caption).font(.system(size: max(11, size * 0.14), weight: .medium)).foregroundStyle(Palette.muted)
                        .lineLimit(1).minimumScaleFactor(0.65)
                }
            }.padding(size * 0.18)
        }
        .frame(width: size, height: size).foregroundStyle(Palette.ink)
        .accessibilityHidden(true)
    }
}

/// Nút "›" vuông ở góc thẻ (mở trang chi tiết).
struct ChevronSquare: View {
    var body: some View {
        Image(systemName: "chevron.right").modifier(HeaderSquare()).accessibilityHidden(true)
    }
}

/// Đầu màn con: breadcrumb xanh "‹ Phòng ban" (bấm để quay lại), tiêu đề lớn, nút mắt (và nút i nếu có).
struct ChildHeader: View {
    let title: String
    /// nil: theo tab đang mở (Trang chủ, Tổng quan, Phòng ban…).
    var parent: String? = nil
    var info: InfoText? = nil
    var eye = true
    /// false: trang gốc của một mục ở thanh dưới, không có nút quay lại.
    var back = true
    /// Nút vuông làm mới bên phải (Thông báo).
    var refresh: (() async -> Void)? = nil
    @State private var refreshing = false
    @Environment(\.dismiss) private var dismiss
    @Environment(AppNav.self) private var nav: AppNav?
    private var crumb: String { parent ?? nav?.tab.crumb ?? "Quay lại" }
    var body: some View {
        // Bản 23 "DauMan" trang con: mũi tên trần, tên màn 22 đậm lệch trái, nút tròn trắng bên phải.
        HStack(alignment: .center, spacing: 6) {
            if back {
                Button { dismiss() } label: {
                    Image(systemName: "chevron.left").coChu(20, .semibold).foregroundStyle(Palette.ink)
                        .frame(width: 44, height: 44).contentShape(.rect)
                }
                .buttonStyle(.bam).accessibilityLabel("Quay lại \(crumb)").padding(.leading, -12)
            }
            // Trang gốc của một mục ở thanh dưới: cùng cỡ 30 với TabHeader (bốn trang bộ phận một kiểu đầu).
            Text(title).coChu(back ? 22 : 30, .bold).foregroundStyle(Palette.ink).lineLimit(back ? 2 : 1).minimumScaleFactor(0.7)
                .chuTrenVet()
                .accessibilityAddTraits(.isHeader)
                .frame(maxWidth: .infinity, alignment: .leading)
            if let info { InfoButton(info).modifier(HeaderSquare()) }
            GlobalSearchHeaderButton()
            if let refresh {
                Button {
                    guard !refreshing else { return }
                    refreshing = true
                    Task { await refresh(); refreshing = false }
                } label: {
                    Ico("arrow.clockwise", kieu: .net).modifier(HeaderSquare()).opacity(refreshing ? 0.5 : 1)
                }
                .buttonStyle(MTPressStyle()).accessibilityLabel("Làm mới")
            }
            if eye && back { EyeButton() }
            if !back { BellButton() }
        }
    }
}

extension View {
    /// Màn con: ẩn nav bar (đầu trang là ChildHeader), giữ vuốt từ mép trái để quay lại, che vùng thanh trạng thái.
    func childChrome() -> some View {
        self.toolbar(.hidden, for: .navigationBar).modifier(StatusBarBackdrop()).environment(\.trongThe, false)
    }
}

/// Nav bar ẩn thì UIKit tắt vuốt quay lại; bật lại khi còn trang để lùi và không đang chạy animation push/pop dở (tránh đơ UI).
extension UINavigationController: @retroactive UIGestureRecognizerDelegate {
    override open func viewDidLoad() {
        super.viewDidLoad()
        interactivePopGestureRecognizer?.delegate = self
    }
    public func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        viewControllers.count > 1 && transitionCoordinator == nil && !ChanVuotLui.khoa
    }
}

/// Bản 23 (C2): màn đang có thay đổi chưa lưu thì tắt vuốt quay lại, để nút quay lại hỏi trước.
enum ChanVuotLui {
    @MainActor static var khoa = false
}

// MARK: Lọc: một pill rộng hết màn, bấm mở bottom sheet

/// "⫶ Tháng này · Mọi POS · Tất cả · Team A ⌄". Bấm mở bảng chọn kỳ, POS, nhóm đơn, team.
/// pos / product nil: trang không lọc theo phần đó. team: hiện mục Team (khi tài khoản xem được team).
struct ScopeFilterPill: View {
    @Binding var period: Period
    var periodOptions: [Period] = Period.quick
    var pos: Binding<String>? = nil
    var product: Binding<String>? = nil
    var team = false
    /// Bỏ tên kỳ khỏi viên (khi thanh chọn kỳ nằm ngay trên).
    var hidePeriod = false
    /// POS, nhóm đơn cố định của trang (theo bảng vừa bấm): chỉ ghi trong pill, không đổi ở đây.
    var fixedPos: String? = nil
    var fixedProduct: String? = nil
    @Environment(AppNav.self) private var nav: AppNav?
    @Environment(AuthModel.self) private var auth: AuthModel?
    @State private var open = false
    @State private var teamOpen = false
    private var teamAllowed: Bool {
        team && ["sale-teams", "cskh-teams", "van-don"].contains { auth?.me?.canView($0) == true }
    }
    private var summary: String {
        var parts: [String] = hidePeriod ? [] : [period.title]
        if let id = pos?.wrappedValue ?? fixedPos {
            parts.append(id.isEmpty ? "Mọi POS" : (PosBreakdown.short[id] ?? id))
        }
        if let p = product?.wrappedValue ?? fixedProduct {
            parts.append(p == "all" ? "Tất cả" : Fmt.productGroup(p))
        }
        if teamAllowed, let unit = nav?.hrUnit { parts.append(unit.shortName) }
        return parts.joined(separator: " · ")
    }
    private var pillLabel: some View {
        HStack(spacing: 8) {
            Ico("line.3.horizontal.decrease").font(.system(size: 14, weight: .semibold)).foregroundStyle(Palette.muted)
            Text(summary).coChu(16, .semibold).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                .lineLimit(1).minimumScaleFactor(0.75)
                .frame(maxWidth: .infinity, alignment: .leading)
            Image(systemName: "chevron.down").font(.system(size: 11, weight: .bold)).foregroundStyle(Palette.muted)
        }
        .padding(.horizontal, 14).frame(minHeight: 44)
        .background(Palette.card, in: .rect(cornerRadius: 14))
        .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(Palette.line, lineWidth: 1) }
        .contentShape(.rect)
    }
    var body: some View {
        Button { open = true } label: { pillLabel }
            .buttonStyle(MTPressStyle())
            .accessibilityLabel("Bộ lọc: \(summary)")
            .accessibilityHint("Mở bảng chọn kỳ, POS, nhóm đơn, team")
            .sheet(isPresented: $open) {
                ScopeFilterSheet(period: $period, periodOptions: periodOptions, pos: pos, product: product, team: teamAllowed,
                                 fixedPos: fixedPos, fixedProduct: fixedProduct)
            }
            .background { Color.clear.sheet(isPresented: $teamOpen) { HrTeamSheet() } }
            #if DEBUG
            // Lượt tự xem MEGATECH_TOUR=team "chạm" nút Team (trước là chip Team, nay nằm trong bảng lọc).
            .onChange(of: DebugTap.shared.tick) { _, _ in
                if DebugTap.shared.target == "team-mo" && teamAllowed { teamOpen = true }
            }
            #endif
    }
}

/// Bảng lọc: dòng phạm vi đầy đủ (kỳ, ngày, POS) rồi từng mục chọn bằng 1 chạm.
struct ScopeFilterSheet: View {
    @Binding var period: Period
    let periodOptions: [Period]
    var pos: Binding<String>?
    var product: Binding<String>?
    var team: Bool
    var fixedPos: String? = nil
    var fixedProduct: String? = nil
    @Environment(AuthModel.self) private var auth: AuthModel?
    @State private var custom = false
    private var granted: Int {
        guard let me = auth?.me, me.role != "owner" else { return 0 }
        return me.posIds?.count ?? 0
    }
    private var scope: String {
        ScopeText.text(period: period, pos: pos?.wrappedValue ?? fixedPos, product: product?.wrappedValue ?? fixedProduct ?? "all", granted: granted)
    }
    private func section<C: View>(_ title: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: MT.cellGap) {
            Text(title).mtFont(.cardHeader).foregroundStyle(Palette.ink)
            content()
        }
    }
    private var periodChips: some View {
        let other = !periodOptions.contains(period)
        return MTFlowLayout(spacing: MT.cellGap) {
            ForEach(periodOptions) { p in QuickChip(label: p.title, on: period == p) { period = p } }
            QuickChip(label: other ? period.title : "Khác…", on: other) { custom = true }
        }
    }
    private func posChips(_ binding: Binding<String>) -> some View {
        MTFlowLayout(spacing: MT.cellGap) {
            QuickChip(label: "Mọi POS", on: binding.wrappedValue.isEmpty) { binding.wrappedValue = "" }
            ForEach(PosBreakdown.order, id: \.self) { id in
                QuickChip(label: PosBreakdown.short[id] ?? id, on: binding.wrappedValue == id) { binding.wrappedValue = id }
                    .accessibilityLabel(PosBreakdown.names[id] ?? id)
            }
        }
    }
    private func productChips(_ binding: Binding<String>) -> some View {
        MTFlowLayout(spacing: MT.cellGap) {
            ForEach([(NhomDon.tatCa, NhomDon.ten(NhomDon.tatCa))] + NhomDon.nhom(pos: pos?.wrappedValue ?? fixedPos ?? "").map { ($0, NhomDon.ten($0)) }, id: \.0) { key, name in
                QuickChip(label: name, on: binding.wrappedValue == key) { binding.wrappedValue = key }
            }
        }
    }
    var body: some View {
        MTFilterSheet(title: "Bộ lọc") {
            VStack(alignment: .leading, spacing: MT.cardGap + 4) {
                ScopeStrip(text: "Đang xem: " + scope)
                section("Kỳ") { periodChips }
                if let pos { section("POS") { posChips(pos) } }
                if let product, NhomDon.coChon(pos: pos?.wrappedValue ?? fixedPos ?? "") { section("Nhóm đơn") { productChips(product) } }
                if team { section("Team") { HStack { HrTeamChip(); Spacer() } } }
            }
            .sensoryFeedback(.selection, trigger: scope)
            .onChange(of: pos?.wrappedValue ?? "") { _, p in
                // Bản 26 F13: cửa hàng mới không có nhóm đang chọn thì về "Tất cả sản phẩm".
                if let product { let c = NhomDon.chuan(product.wrappedValue, pos: p); if c != product.wrappedValue { product.wrappedValue = c } }
            }
        }
        .sheet(isPresented: $custom) {
            MTFilterSheet(title: "Khoảng tuỳ chọn", existingNavigation: true) {
                CustomRangeSheet(initial: period.range) { period = .custom($0, $1) }
            }
        }
    }
}
