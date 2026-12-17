import SwiftUI
import Charts

enum MT {
    static let gutter: CGFloat = 16, cardGap: CGFloat = 12, cardPad: CGFloat = 16, cellGap: CGFloat = 8
    static let rCard: CGFloat = 22, rCell: CGFloat = 14, rSeg: CGFloat = 11, rSheet: CGFloat = 24
    static let screenTitle: Font = .title2.bold()
    enum TextStyle { case heroNumber, cardMetric, cardHeader, body, caption }
    static let heroNumber: TextStyle = .heroNumber
    static let cardMetric: TextStyle = .cardMetric
    static let cardHeader: TextStyle = .cardHeader
    static let body: TextStyle = .body
    static let caption: TextStyle = .caption
}

/// Each size follows its semantic Dynamic Type curve on iOS 17.
private struct MTFont: ViewModifier {
    let style: MT.TextStyle
    @ScaledMetric(relativeTo: .largeTitle) private var hero: CGFloat = 30
    @ScaledMetric(relativeTo: .headline) private var metric: CGFloat = 17.5
    @ScaledMetric(relativeTo: .subheadline) private var header: CGFloat = 15
    @ScaledMetric(relativeTo: .footnote) private var bodySize: CGFloat = 13.5
    @ScaledMetric(relativeTo: .caption) private var caption: CGFloat = 11.5
    private var font: Font {
        switch style {
        case .heroNumber: return .system(size: hero, weight: .heavy, design: .rounded).monospacedDigit()
        case .cardMetric: return .system(size: metric, weight: .bold, design: .rounded).monospacedDigit()
        case .cardHeader: return .system(size: header, weight: .bold)
        case .body: return .system(size: bodySize, weight: .medium)
        case .caption: return .system(size: caption, weight: .medium)
        }
    }
    func body(content: Content) -> some View { content.font(font) }
}
extension View {
    func mtFont(_ style: MT.TextStyle) -> some View { modifier(MTFont(style: style)) }
}

struct MTMetricHeroCard: View {
    let label: String
    let value: String
    let scope: String
    var comparison: String? = nil
    var comparisonGood: Bool? = nil
    var info: InfoText? = nil
    var isPrivacyMasked = false
    var action: (() -> Void)? = nil
    private var displayed: String { isPrivacyMasked ? "••• tr ₫" : value }
    private var details: some View {
        VStack(alignment: .leading, spacing: MT.cellGap) {
            Text(label).mtFont(.cardHeader)
            Text(displayed).mtFont(.heroNumber).lineLimit(1).minimumScaleFactor(0.6)
            Text(scope).mtFont(.caption).foregroundStyle(Palette.mtTextSecondary)
            if let comparison, !isPrivacyMasked { DeltaPill(comparison, good: comparisonGood) }
        }.frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel([label, displayed, scope, isPrivacyMasked ? nil : comparison].compactMap { $0 }.joined(separator: ", "))
    }
    var body: some View {
        HStack(alignment: .top, spacing: MT.cellGap) {
            if let action { Button(action: action) { details }.buttonStyle(MTPressStyle()) }
            else { details }
            if let info { InfoButton(info) }
        }.foregroundStyle(Palette.mtTextPrimary).heroSurface()
    }
}

struct MTStatCell: View {
    let label: String
    let value: String
    var note: String? = nil
    var tone: Color? = nil
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).mtFont(.caption).foregroundStyle(Palette.mtTextSecondary)
            Text(value).mtFont(.cardMetric).foregroundStyle(tone ?? Palette.mtTextPrimary).lineLimit(1).minimumScaleFactor(0.6).rolling(value)
            if let note { Text(note).mtFont(.caption).foregroundStyle(Palette.mtTextSecondary) }
        }.frame(maxWidth: .infinity, alignment: .leading).tileSurface()
            .accessibilityElement(children: .combine)
    }
}

struct MTComparisonBarRow: View {
    let previous: Double?
    let previousText: String
    let previousLabel: String
    let current: Double
    let currentText: String
    let currentLabel: String
    var tint: Color = Palette.accent
    var difference: String? = nil
    var differenceGood: Bool? = nil
    var scope: String = ""
    var body: some View {
        if let previous {
            VStack(alignment: .leading, spacing: MT.cellGap) {
                PairBars(prev: previous, prevText: previousText, prevLabel: previousLabel,
                         cur: current, curText: currentText, curLabel: currentLabel, tint: tint)
                if let difference { DeltaPill(difference, good: differenceGood) }
                if !scope.isEmpty { Text(scope).mtFont(.caption).foregroundStyle(Palette.muted) }
            }.accessibilityElement(children: .combine)
        }
    }
}

struct MTTrendChart: View {
    let points: [(String, Double)]
    var previous: [(String, Double)]? = nil
    var tint: Color = Palette.accent
    var height: CGFloat = 180
    var value: (Double) -> String = Fmt.money
    var scope: String = ""
    var body: some View {
        LineChart(points: points, tint: tint, height: height, value: value, previous: previous)
            .accessibilityLabel((scope.isEmpty ? "" : scope + ", ") + points.map { "\($0.0): \(value($0.1))" }.joined(separator: ", "))
    }
}

/// Hero phòng ban (khung 11A CSKH, 12A Marketing): nhãn in hoa, badge so kỳ trước, số lớn, dòng phạm vi, đường theo ngày.
struct MTDeptHero: View {
    let label: String
    let value: String
    var delta: String? = nil
    var sub: String? = nil
    var points: [(String, Double)] = []
    var masked = false
    var valueText: (Double) -> String = Fmt.shortMoney
    var body: some View {
        VStack(alignment: .leading, spacing: MT.cellGap) {
            HStack(alignment: .top) {
                Text(label.uppercased()).mtFont(.caption).fontWeight(.bold).foregroundStyle(Palette.muted)
                Spacer(minLength: 6)
                if let delta, !masked { DeltaPill(delta) }
            }
            Text(masked ? "••• tr ₫" : value).mtFont(.heroNumber).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
            if let sub { Text(sub).mtFont(.caption).foregroundStyle(Palette.muted) }
            if points.count > 1, !masked { MTTrendChart(points: points, height: 120, value: valueText) }
        }
        .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
        .heroSurface()
    }
}

struct MTDonutChart: View {
    let parts: [(label: String, value: Double, valueText: String, color: Color)]
    let total: Double
    let totalText: String
    var scope: String = ""
    private var valid: Bool {
        let sum = parts.reduce(0) { $0 + $1.value }
        return total.isFinite && total > 0 && !parts.isEmpty && parts.allSatisfy { $0.value.isFinite && $0.value >= 0 }
            && abs(sum - total) <= max(1, total * 0.01)
    }
    var body: some View {
        if valid {
            SegRing(parts: parts, center: totalText, caption: scope.isEmpty ? nil : scope)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(([scope, totalText] + parts.map { "\($0.label): \($0.valueText)" }).joined(separator: ", "))
        }
    }
}

/// Callers supply their existing sorted rows, total, column IDs and sorting action.
/// No table values or totals are calculated here.
struct MTStickyColumnTable<Row: Identifiable, Column: Identifiable, Name: View, Cell: View>: View where Column.ID: Hashable {
    let rows: [Row]
    let total: Row?
    let columns: [Column]
    let title: (Column) -> String
    let sort: (Column) -> Void
    var sortFirst: (() -> Void)? = nil
    var firstTitle = "Tên"
    var scope = ""
    var nameWidth: CGFloat = 124
    var columnWidth: CGFloat = 112
    var columnWidthFor: ((Column) -> CGFloat)? = nil
    var rowHeight: CGFloat = 64
    var selectedColumn: Column.ID? = nil
    var descending = true
    @ViewBuilder let name: (Row) -> Name
    @ViewBuilder let cell: (Row, Column) -> Cell
    @State private var offset: CGFloat = 0
    @ScaledMetric(relativeTo: .footnote) private var scale: CGFloat = 1
    private var clampedScale: CGFloat { max(1, min(1.35, scale)) }
    private var scaledNameWidth: CGFloat { min(176, nameWidth * clampedScale) }
    private func width(for column: Column) -> CGFloat { (columnWidthFor?(column) ?? columnWidth) * clampedScale }
    private var totalColumnsWidth: CGFloat { columns.reduce(0) { $0 + width(for: $1) } }
    private var height: CGFloat { rowHeight * clampedScale }
    private func rowName(_ row: Row, index: Int) -> some View {
        name(row)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.leading, 10)
            .padding(.trailing, 6)
            .frame(width: scaledNameWidth, height: height, alignment: .leading)
            .background(index % 2 == 1 ? Palette.mtRowStripe : Color.clear)
            .overlay(alignment: .bottom) {
                Rectangle().fill(Palette.mtRowDivider).frame(height: 0.8)
            }
    }
    var body: some View {
        HStack(alignment: .top, spacing: 0) {
            VStack(alignment: .leading, spacing: 0) {
                if let sortFirst {
                    Button(action: sortFirst) {
                        Text(firstTitle).mtFont(.cardHeader)
                            .padding(.leading, 10).padding(.trailing, 6)
                            .frame(width: scaledNameWidth, height: max(44, height * 0.78), alignment: .leading)
                    }
                    .buttonStyle(MTPressStyle())
                    .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }
                } else {
                    Text(firstTitle).mtFont(.cardHeader)
                        .padding(.leading, 10).padding(.trailing, 6)
                        .frame(width: scaledNameWidth, height: max(44, height * 0.78), alignment: .leading)
                        .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }
                }
                ForEach(Array(rows.enumerated()), id: \.element.id) { idx, row in
                    rowName(row, index: idx)
                }
                if let total {
                    name(total)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.leading, 10).padding(.trailing, 6)
                        .frame(width: scaledNameWidth, height: height, alignment: .leading)
                        .background(Palette.mtRowStripe)
                }
            }
            GeometryReader { viewport in
                ScrollViewReader { reader in
                    ScrollView(.horizontal) {
                        HStack(spacing: 0) {
                            ForEach(Array(columns.enumerated()), id: \.element.id) { colIdx, column in
                                let isLastCol = colIdx == columns.count - 1
                                let colW = width(for: column)
                                VStack(spacing: 0) {
                                    Button { sort(column) } label: {
                                        Text(title(column) + (selectedColumn == column.id ? (descending ? " ▼" : " ▲") : ""))
                                            .mtFont(.cardHeader).lineLimit(2).minimumScaleFactor(0.8).multilineTextAlignment(.trailing)
                                            .padding(.trailing, isLastCol ? 10 : 6)
                                            .frame(width: colW, height: max(44, height * 0.78), alignment: .trailing)
                                    }
                                    .buttonStyle(MTPressStyle())
                                    .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

                                    ForEach(Array(rows.enumerated()), id: \.element.id) { rowIdx, row in
                                        cell(row, column)
                                            .mtFont(.body).monospacedDigit().lineLimit(1).minimumScaleFactor(0.65)
                                            .padding(.trailing, isLastCol ? 10 : 6)
                                            .frame(width: colW, height: height, alignment: .trailing)
                                            .background(rowIdx % 2 == 1 ? Palette.mtRowStripe : Color.clear)
                                            .overlay(alignment: .bottom) {
                                                Rectangle().fill(Palette.mtRowDivider).frame(height: 0.8)
                                            }
                                            .accessibilityElement(children: .combine).accessibilityHint(title(column) + (scope.isEmpty ? "" : ", " + scope))
                                    }
                                    if let total {
                                        cell(total, column)
                                            .mtFont(.body).monospacedDigit().lineLimit(1).minimumScaleFactor(0.65)
                                            .padding(.trailing, isLastCol ? 10 : 6)
                                            .frame(width: colW, height: height, alignment: .trailing)
                                            .background(Palette.mtRowStripe)
                                            .accessibilityElement(children: .combine).accessibilityHint("Tổng, " + title(column) + (scope.isEmpty ? "" : ", " + scope))
                                    }
                                }.id(column.id)
                            }
                        }.background {
                            GeometryReader { geometry in
                                Color.clear.preference(key: MTTableOffset.self, value: geometry.frame(in: .named("mt-table")).minX)
                            }
                        }
                    }.coordinateSpace(name: "mt-table")
                        .onPreferenceChange(MTTableOffset.self) { offset = $0 }
                        .overlay(alignment: .trailing) {
                            if totalColumnsWidth + offset > viewport.size.width + 1 {
                                LinearGradient(colors: [.clear, Palette.mtSurfaceCard], startPoint: .leading, endPoint: .trailing)
                                    .frame(width: 24).allowsHitTesting(false).accessibilityHidden(true)
                            }
                        }
                        .overlay(alignment: .topTrailing) {
                            if totalColumnsWidth + offset > viewport.size.width + 1 {
                                Text("⇄").foregroundStyle(Palette.muted).accessibilityLabel("Cuộn ngang để xem thêm cột").allowsHitTesting(false)
                            }
                        }
                        .onChange(of: selectedColumn) { _, id in if let id { reader.scrollTo(id, anchor: .trailing) } }
                }
            }.frame(height: max(44, height * 0.78) + height * CGFloat(rows.count + (total == nil ? 0 : 1)))
        }.foregroundStyle(Palette.ink)
    }
}
private struct MTTableOffset: PreferenceKey {
    static var defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}

struct MTRateBadge: View {
    enum Kind { case saleClose, refund }
    let rate: Double?
    let kind: Kind
    var showTierName = false
    @Environment(\.colorScheme) private var scheme

    private var tier: MTSignalTier? {
        kind == .saleClose ? MTSignalTier.saleClose(rate) : MTSignalTier.refund(rate)
    }

    var body: some View {
        if let tier, let rate, rate.isFinite {
            MTSignalPill(tier: tier, text: Fmt.pct(rate), showTierName: showTierName)
                .accessibilityLabel((kind == .saleClose ? "Tỷ lệ chốt Sale: " : "Tỷ lệ hoàn/hủy: ") + "\(Fmt.pct(rate)), \(tier.title)")
        } else {
            Text("—")
                .mtFont(.caption)
                .fontWeight(.bold)
                .foregroundStyle(Palette.muted)
                .padding(.horizontal, 8)
                .padding(.vertical, 4)
                .background(Palette.wash, in: .capsule)
        }
    }
}

struct MTFilterBarPill: View {
    let title: String
    var icon: String? = nil
    var selected = false
    let action: () -> Void
    var body: some View {
        Button(action: action) { Pill(title: title, icon: icon, on: selected) }.buttonStyle(MTPressStyle())
    }
}

struct MTFilterSheet<Content: View>: View {
    let title: String
    // Existing sheets keep their navigation, toolbar and apply/dismiss actions.
    var existingNavigation = false
    @ViewBuilder let content: Content
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        Group {
            if existingNavigation {
                content.scrollContentBackground(.hidden).background(Palette.bg)
            } else {
                NavigationStack {
                    ScrollView { content.padding(MT.cardPad) }.background(Palette.bg)
                        .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
                        .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Đóng") { dismiss() }.frame(minWidth: 44, minHeight: 44) } }
                }
            }
        }.tint(Palette.accent).presentationDetents([.medium, .large])
            .presentationCornerRadius(MT.rSheet).presentationBackground(Palette.card).presentationDragIndicator(.visible)
            .presentationContentInteraction(.scrolls)
    }
}

struct MTSegmentedControl<Value: Hashable>: View {
    @Binding var selection: Value
    let options: [(Value, String)]
    @Environment(\.accessibilityReduceMotion) private var reduce
    @Environment(\.colorScheme) private var scheme
    /// Khung Gemini: phần đang chọn tô đặc, xanh ở nền tối, trắng ở nền sáng; các phần rộng bằng nhau.
    private var selectedFill: Color { scheme == .dark ? Palette.mtBrandPrimary : Palette.mtSurfaceCard }
    private var selectedInk: Color { scheme == .dark ? Color.white : Palette.ink }
    private func segment(_ value: Value, _ title: String) -> some View {
        let on = selection == value
        return Button { withAnimation(reduce ? nil : .easeOut(duration: 0.2)) { selection = value } } label: {
            Text(title).mtFont(.body).fontWeight(.semibold).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, minHeight: 38).padding(.horizontal, 4)
                .foregroundStyle(on ? selectedInk : Palette.muted)
                .background {
                    if on {
                        RoundedRectangle(cornerRadius: MT.rSeg - 3).fill(selectedFill)
                            .shadow(color: .black.opacity(scheme == .dark ? 0 : 0.08), radius: 3, y: 1)
                    }
                }
                .contentShape(.rect)
        }.buttonStyle(MTPressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
    var body: some View {
        HStack(spacing: 3) {
            ForEach(options, id: \.0) { value, title in segment(value, title) }
        }.padding(3).background(Palette.wash, in: .rect(cornerRadius: MT.rSeg))
            .overlay { RoundedRectangle(cornerRadius: MT.rSeg).strokeBorder(Palette.line, lineWidth: 1) }
            .sensoryFeedback(.selection, trigger: selection)
    }
}

struct MTStateContainerView<Content: View>: View {
    enum State { case loading, failed, empty, offline, content }
    let state: State
    let text: String
    var compact = false
    @ViewBuilder let content: Content
    var body: some View {
        VStack(spacing: MT.cardGap) {
            switch state {
            case .content: content
            case .loading:
                VStack(alignment: .leading, spacing: MT.cellGap) {
                    Skeleton(height: 12).frame(maxWidth: 120)
                    Skeleton(height: compact ? 44 : 72)
                    if !compact {
                        HStack(spacing: MT.cellGap) { Skeleton(height: 44); Skeleton(height: 44) }
                    }
                }.redacted(reason: .placeholder)
                    .accessibilityElement(children: .ignore).accessibilityLabel(text)
            case .failed, .empty, .offline:
                let symbol: String = state == .empty ? "tray" : state == .offline ? "wifi.slash" : "exclamationmark.triangle"
                let tint: Color = state == .empty ? Palette.muted : Palette.warn
                let soft: Color = state == .empty ? Palette.mtSurfaceCell : Palette.warnSoft
                Image(systemName: symbol)
                    .font(.title2).foregroundStyle(tint)
                    .frame(width: 44, height: 44)
                    .background(soft, in: Circle())
                    .accessibilityHidden(true)
                Text(text).mtFont(.body).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                content
            }
        }.foregroundStyle(Palette.ink).frame(maxWidth: .infinity).padding(MT.cardPad).cardSurface()
    }
}

/// Native TabView remains in RootTabs, including tags and navigation state.
struct MTRootTabView: ViewModifier {
    @Environment(\.colorScheme) private var scheme
    func body(content: Content) -> some View {
        content.tint(scheme == .dark ? Palette.mtSuccessInk : Palette.mtBrandPrimary)
            .toolbarBackground(Palette.mtSurfaceCard, for: .tabBar).toolbarBackground(.visible, for: .tabBar)
    }
}

struct MTPressStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduce
    func makeBody(configuration: Configuration) -> some View {
        // Giao diện 2.0: lún 0.972 + rung nhẹ khi chạm, nhả ra bật lò xo.
        configuration.label.scaleEffect(configuration.isPressed && !reduce ? 0.972 : 1)
            .animation(reduce ? nil : configuration.isPressed ? .easeOut(duration: 0.12) : .spring(duration: 0.35, bounce: 0.4), value: configuration.isPressed)
            .sensoryFeedback(.impact(weight: .light), trigger: configuration.isPressed) { _, pressed in pressed }
    }
}

/// Wrap filter controls at their intrinsic size without duplicating their CI hooks.
struct MTFlowLayout: Layout {
    var spacing: CGFloat = MT.cellGap
    private func positions(_ subviews: Subviews, width: CGFloat) -> (points: [CGPoint], size: CGSize) {
        var points: [CGPoint] = []
        var x: CGFloat = 0, y: CGFloat = 0, rowHeight: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(ProposedViewSize(width: width, height: nil))
            if x > 0 && x + size.width > width { x = 0; y += rowHeight + spacing; rowHeight = 0 }
            points.append(CGPoint(x: x, y: y))
            x += size.width + spacing; rowHeight = max(rowHeight, size.height)
        }
        return (points, CGSize(width: width, height: y + rowHeight))
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        positions(subviews, width: proposal.width ?? 320).size
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let layout = positions(subviews, width: bounds.width)
        for (index, view) in subviews.enumerated() {
            view.place(at: CGPoint(x: bounds.minX + layout.points[index].x, y: bounds.minY + layout.points[index].y), anchor: .topLeading,
                       proposal: ProposedViewSize(width: min(bounds.width, view.sizeThatFits(ProposedViewSize(width: bounds.width, height: nil)).width), height: nil))
        }
    }
}
