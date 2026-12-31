import SwiftUI
import Charts

struct InfoText: Identifiable {
    let id = UUID()
    let title: String
    let body: String
}

struct InfoButton: View {
    let info: InfoText
    @State private var open = false
    init(_ info: InfoText) { self.info = info }
    var body: some View {
        Button { open = true } label: {
            Ico("info.circle").font(.system(size: 18)).foregroundStyle(Palette.muted)
                .frame(width: 44, height: 44).contentShape(.rect)
        }.buttonStyle(.bam).accessibilityLabel("Giải thích: \(info.title)")
        .sheet(isPresented: $open) { InfoSheet(info: info) }
    }
}

struct InfoSheet: View {
    let info: InfoText
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            ScrollView { Text(info.body).font(.body).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, alignment: .leading).padding(20) }
                .navigationTitle(info.title).navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Đóng") { dismiss() } } }
        }.tint(Palette.accent).presentationDetents([.medium, .large])
        .presentationCornerRadius(MT.rSheet).presentationBackground(Palette.card).presentationDragIndicator(.visible)
    }
}

struct GroupTitle: View {
    let title: String
    var subtitle: String? = nil
    var info: InfoText? = nil
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack { Text(title).mtFont(.cardHeader).chuTrenNen(); if let info { InfoButton(info).chuTrenNen() } }
            if let subtitle { Text(subtitle).font(.footnote).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true).chuTrenNen() }
        }.foregroundStyle(Palette.ink)
    }
}

/// Nhãn dùng được cho cả Menu lẫn Button; bên gọi giữ hành vi và nhãn phạm vi VoiceOver.
struct Pill: View {
    let title: String
    var icon: String? = nil
    var on = false
    var chevron = true
    var leading: AnyView? = nil
    var body: some View {
        HStack(spacing: 8) {
            if let leading { leading }
            else if let icon { Ico(icon).font(.system(size: 15)).foregroundStyle(on ? Color.white.opacity(0.85) : Palette.muted) }
            Text(title).mtFont(.body).fixedSize(horizontal: false, vertical: true)
            if chevron { Image(systemName: "chevron.down").font(.system(size: 11, weight: .bold)).foregroundStyle(on ? Color.white.opacity(0.85) : Palette.muted) }
        }.foregroundStyle(on ? Color.white : Palette.ink)
        .environment(\.soMau, on ? (Color.white, Color.white.opacity(0.7)) : nil)
        .padding(.horizontal, 14).frame(minHeight: 40)
        .background(on ? Palette.mtBrandPrimary : Palette.card, in: .rect(cornerRadius: MT.rO, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: MT.rO, style: .continuous).strokeBorder(on ? Color.clear : Palette.vienO, lineWidth: 1.5) }
        .frame(minHeight: 44)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

struct FilterBar<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        MTFlowLayout(spacing: MT.cellGap) { content }
    }
}

struct ProductPill: View {
    @Binding var selection: String
    /// Cửa hàng đang chọn ("" = Mọi POS): chỉ hiện nhóm có ở cửa hàng đó (bảng NhomDon).
    var pos: String = ""
    private var title: String { NhomDon.ten(selection) }
    var body: some View {
        Menu {
            ForEach([(NhomDon.tatCa, NhomDon.ten(NhomDon.tatCa))] + NhomDon.nhom(pos: pos).map { ($0, NhomDon.ten($0)) }, id: \.0) { key, name in
                Button { selection = key } label: { if selection == key { Label(name, so: "checkmark") } else { Text(name) } }
            }
        } label: { Pill(title: title, icon: "shippingbox", on: selection != "all") }
        .accessibilityLabel("Nhóm đơn: \(title)").sensoryFeedback(.selection, trigger: selection)
    }
}

struct ListRow<Trailing: View>: View {
    let icon: String?
    let tint: Color
    let title: String
    let subtitle: String?
    var filledIcon = false
    var chevron = true
    @ViewBuilder let trailing: Trailing
    var body: some View {
        HStack(spacing: 12) {
            if let icon { IconSquare(icon, tint: tint, size: 30, filled: filledIcon) }
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.body).foregroundStyle(Palette.ink)
                if let subtitle { Text(subtitle).font(.footnote).foregroundStyle(Palette.muted) }
            }
            Spacer(minLength: 8)
            trailing.font(.callout.weight(.semibold)).foregroundStyle(Palette.ink)
            if chevron { Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(Palette.muted).accessibilityHidden(true) }
        }.frame(minHeight: 52).padding(.trailing, 14)
        .overlay(alignment: .bottom) { Rectangle().fill(Palette.line.opacity(0.4)).frame(height: 1).padding(.leading, icon == nil ? 0 : 42) }
    }
}

struct ListGroup<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View { VStack(spacing: 0) { content }.padding(.leading, 14).cardSurface() }
}

private struct Surface: ViewModifier {
    var radius: CGFloat = MT.rCard
    var hero = false
    var tint: Color = Palette.accent
    @Environment(\.colorScheme) private var scheme
    func body(content: Content) -> some View {
        content.environment(\.trongThe, true).background(Palette.mtSurfaceCard, in: .rect(cornerRadius: radius, style: .continuous))
            // Bản 23: cắt theo góc bo để nền sọc dòng đầu, dòng cuối không lòi góc vuông ra ngoài thẻ.
            .clipShape(.rect(cornerRadius: radius, style: .continuous))
            .overlay {
                if hero {
                    RoundedRectangle(cornerRadius: radius, style: .continuous)
                        .fill(RadialGradient(colors: [Palette.heroGlow.opacity(scheme == .dark ? 1 : 0.75), .clear], center: .topTrailing, startRadius: 0, endRadius: 200))
                        .allowsHitTesting(false)
                }
            }
            .overlay {
                RoundedRectangle(cornerRadius: radius, style: .continuous)
                    .strokeBorder(hero ? Palette.accent.opacity(scheme == .dark ? 0.28 : 0.22) : Palette.mtCardBorder, lineWidth: hero ? 1.25 : 1)
                    .allowsHitTesting(false)
            }
            // Thẻ nổi khối 2.0: bóng mềm (sáng) / bóng sâu (tối).
            // Bản 23: thẻ sáng bỏ viền, bóng 0 10 24 -18 màu #0c321c 40%. compositingGroup: bóng theo viền thẻ, dòng bên trong không đổ bóng riêng.
            .compositingGroup()
            .shadow(color: scheme == .dark ? .black.opacity(0.45) : Color(red: 0x0C / 255, green: 0x32 / 255, blue: 0x1C / 255).opacity(0.13), radius: scheme == .dark ? 14 : 9, y: scheme == .dark ? 8 : 8)
    }
}
private struct CardShadow: ViewModifier {
    @Environment(\.colorScheme) private var scheme
    func body(content: Content) -> some View {
        content.compositingGroup().shadow(color: scheme == .dark ? .black.opacity(0.42) : Color(red: 0x0C / 255, green: 0x32 / 255, blue: 0x1C / 255).opacity(0.13), radius: 9, y: 8)
    }
}

extension View {
    func cardSurface(radius: CGFloat = MT.rCard) -> some View { modifier(Surface(radius: radius)) }
    /// Bản 23: thẻ đầu màn là thẻ xanh (chữ trắng, màu bên trong đọc theo nền tối).
    func heroSurface(tint: Color = Palette.accent) -> some View { theXanh() }
    func tileSurface() -> some View { padding(MT.cardPad).background(Palette.wash, in: .rect(cornerRadius: MT.rCell)) }
}

struct DeltaPill: View {
    let text: String
    var good: Bool? = nil
    var onHero = false
    init(_ text: String, good: Bool? = nil, onHero: Bool = false) { self.text = text; self.good = good; self.onHero = onHero }
    private var down: Bool { text.hasPrefix("-") || text.hasPrefix("−") }
    var body: some View {
        HStack(spacing: 4) {
            Ico(down ? "arrow.down.right" : "arrow.up.right").font(.footnote.weight(.bold))
            Text(text).font(.footnote.weight(.bold)).monospacedDigit().lineLimit(1)
        }
        .fixedSize(horizontal: true, vertical: false)
        .foregroundStyle((good ?? !down) ? Palette.good : Palette.bad)
        .padding(.vertical, 5).padding(.horizontal, 9)
        .background(onHero ? Palette.heroInk.opacity(0.08) : Palette.wash, in: .capsule)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(down ? "giảm" : "tăng") \(text.trimmingCharacters(in: CharacterSet(charactersIn: "+-−")))")
    }
}

struct IconSquare: View {
    let icon: String
    var tint: Color
    var size: CGFloat = 32
    var filled = false
    init(_ icon: String, tint: Color, size: CGFloat = 32, filled: Bool = false) { self.icon = icon; self.tint = tint; self.size = size; self.filled = filled }
    var body: some View {
        // Bản 23: ô bo 31%, hình hai màu 62%; tint chỉ còn để phân biệt ô báo động (đỏ).
        let bao = tint == Palette.bad || tint == Palette.badge || tint == Palette.mtDangerInk
        if filled {
            Ico(icon, kieu: .dac, size: size * 0.62).foregroundStyle(.white)
                .frame(width: size, height: size).background(bao ? Palette.baoA : Palette.mtBrandPrimary, in: .rect(cornerRadius: size * 0.31, style: .continuous))
                .accessibilityHidden(true)
        } else {
            OHinh(icon, size: size, bao: bao)
        }
    }
}

struct StatTile: View {
    let label: String
    let value: String
    var unit: String? = nil
    var money: Double? = nil
    var progress: Double? = nil
    var tint: Color = Palette.accent
    var delta: String? = nil
    var deltaGood: Bool? = nil
    var note: String? = nil
    @Environment(\.thinking) private var thinking
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).mtFont(.caption).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true)
            MoneyNumber(value: value, unit: unit, money: money).loadingPlaceholder(thinking)
            if let delta { DeltaPill(delta, good: deltaGood).loadingPlaceholder(thinking) }
            if let note { Text(note).font(.caption).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true).loadingPlaceholder(thinking) }
            if let progress { Bar(value: progress, tint: tint, height: 4) }
        }.frame(maxWidth: .infinity, alignment: .leading).tileSurface()
    }
}

private struct MoneyNumber: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var showFull = false
    let value: String
    var unit: String? = nil
    var money: Double? = nil
    var size: CGFloat = 26
    var body: some View {
        let pair = money.map(Fmt.compactMoney)
        HStack(alignment: .firstTextBaseline, spacing: 3) {
            if hideMoney && money != nil {
                Text("•••").mtFont(.cardMetric)
                Text("tr ₫").mtFont(.caption).foregroundStyle(Palette.muted)
            } else if showFull, let m = money {
                Text(Fmt.money(m)).mtFont(.cardMetric).lineLimit(1).minimumScaleFactor(0.48)
            } else {
                Text(pair?.value ?? value).mtFont(.cardMetric).lineLimit(1).minimumScaleFactor(0.6).soLan(pair?.value ?? value)
                if let u = pair?.unit ?? unit { Text(u).mtFont(.caption).foregroundStyle(Palette.muted).lineLimit(1) }
            }
        }
        .foregroundStyle(Palette.ink)
        .contentShape(.rect)
        .onTapGesture {
            guard money != nil, !hideMoney else { return }
            withAnimation(.snappy(duration: 0.18)) { showFull.toggle() }
        }
        .accessibilityElement(children: .ignore).accessibilityLabel(money.map(Fmt.money) ?? [value, unit].compactMap { $0 }.joined(separator: " "))
    }
}

/// Ô tiền gọn dùng cho bảng KPI và mọi bảng tiền (E2.4): hiện "15,0 tr" / "1,25 tỷ", bấm vào số mới hiện đủ từng đồng.
struct CompactMoneyText: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var showFull = false
    let amount: Double
    var withCurrency = false
    var body: some View {
        Text(displayText)
            .monospacedDigit()
            .lineLimit(1)
            .minimumScaleFactor(0.65)
            .contentShape(.rect)
            .onTapGesture {
                guard !hideMoney else { return }
                withAnimation(.snappy(duration: 0.18)) { showFull.toggle() }
            }
            .popover(isPresented: $showFull, arrowEdge: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Số tiền đầy đủ").font(.caption2.weight(.semibold)).foregroundStyle(Palette.muted)
                    Text(Fmt.money(amount)).font(.system(size: 16, weight: .bold, design: .rounded)).monospacedDigit().foregroundStyle(Palette.ink)
                }
                .padding(.horizontal, 14).padding(.vertical, 10)
                .presentationCompactAdaptation(.popover)
            }
            .accessibilityLabel(hideMoney ? "Đã ẩn số tiền" : Fmt.money(amount))
    }
    private var displayText: String {
        if hideMoney { return "•••" }
        return withCurrency ? Fmt.shortMoney(amount) : Fmt.short(amount)
    }
}

struct StatCell: View {
    let label: String
    let value: String
    var unit: String? = nil
    var note: String? = nil
    var tone: Color? = nil
    var body: some View {
        MTStatCell(label: label, value: [value, unit].compactMap { $0 }.joined(separator: " "), note: note, tone: tone)
    }
}
struct PairBars: View {
    let prev: Double; let prevText: String; let prevLabel: String
    let cur: Double; let curText: String; let curLabel: String; let tint: Color
    var body: some View {
        VStack(spacing: 12) {
            row(prevLabel, prevText, prev, Palette.muted.opacity(0.6))
            row(curLabel, curText, cur, tint)
        }
    }
    private func row(_ label: String, _ text: String, _ value: Double, _ color: Color) -> some View {
        VStack(spacing: 6) {
            HStack { Text(label).font(.footnote.weight(.semibold)); Spacer(); Text(text).font(.footnote.weight(.bold)).monospacedDigit() }
            GeometryReader { g in
                Capsule().fill(tint.opacity(0.15)).overlay(alignment: .leading) {
                    Capsule().fill(color).frame(width: g.size.width * min(1, max(0, value / (max(prev, cur) > 0 ? max(prev, cur) : 1))))
                }
            }.frame(height: 7)
        }.foregroundStyle(Palette.ink).accessibilityElement(children: .combine)
    }
}

struct OrbitArc<Center: View>: View {
    let today: Double
    let yesterday: Double?
    var tint: Color = Palette.accent
    @ViewBuilder let center: Center
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    var body: some View {
        GeometryReader { g in
            let side = min(260, g.size.width)
            let radius = (side - 24) / 2
            let scale = max(today, yesterday ?? 0) > 0 ? max(today, yesterday ?? 0) : 1
            let fraction = min(1, max(0, today / scale)) * (shown || reduce ? 1 : 0)
            ZStack {
                arc(1).stroke(tint.opacity(0.12), style: StrokeStyle(lineWidth: 10, lineCap: .round))
                if let yesterday {
                    arc(min(1, max(0, yesterday / scale))).stroke(Palette.muted.opacity(0.7), style: StrokeStyle(lineWidth: 3, lineCap: .round)).padding(16)
                }
                arc(fraction).stroke(tint, style: StrokeStyle(lineWidth: 10, lineCap: .round)).shadow(color: tint.opacity(0.6), radius: 8)
                OrbitDot(fraction: fraction, radius: radius, tint: tint)
                center.font(.system(size: 56, weight: .heavy, design: .rounded)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.5).frame(maxWidth: (side - 56) * 0.72)
            }.padding(12).frame(width: side, height: side).frame(maxWidth: .infinity)
        }.frame(minWidth: 220, maxWidth: 260).aspectRatio(1, contentMode: .fit)
        .onAppear { withAnimation(reduce ? nil : .easeOut(duration: 0.9)) { shown = true } }
    }
    private func arc(_ fraction: Double) -> some Shape {
        Circle().trim(from: 0, to: 0.75 * fraction).rotation(.degrees(135))
    }
}

private struct OrbitDot: View, Animatable {
    var fraction: Double
    let radius: CGFloat
    let tint: Color
    var animatableData: Double { get { fraction } set { fraction = newValue } }
    var body: some View {
        let angle = (135 + 270 * fraction) * Double.pi / 180
        Circle().fill(tint).frame(width: 12, height: 12).shadow(color: tint, radius: 10)
            .offset(x: radius * cos(angle), y: radius * sin(angle))
            .accessibilityHidden(true)
    }
}

struct ColumnBar: View {
    let height: CGFloat
    let tint: Color
    var width: CGFloat = 14
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    var body: some View {
        UnevenRoundedRectangle(topLeadingRadius: 7, topTrailingRadius: 7)
            .fill(LinearGradient(colors: [tint, tint.opacity(0.35)], startPoint: .top, endPoint: .bottom))
            .frame(width: width, height: max(0, height)).scaleEffect(y: shown || reduce ? 1 : 0, anchor: .bottom)
            .onAppear { withAnimation(reduce ? nil : .easeOut(duration: 0.7)) { shown = true } }
    }
}

struct SegRing: View {
    let parts: [(label: String, value: Double, valueText: String, color: Color)]
    let center: String
    var caption: String? = nil
    var size: CGFloat = 88
    var body: some View {
        HStack(spacing: 14) {
            VStack(spacing: 4) {
                Chart(Array(parts.enumerated()), id: \.offset) { _, p in
                    SectorMark(angle: .value("Phần", max(0, p.value)), innerRadius: .ratio(0.74), angularInset: 1.5).cornerRadius(3).foregroundStyle(p.color)
                }.frame(width: size, height: size)
                .overlay { Text(center).font(.system(.title3, design: .rounded, weight: .heavy)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.5) }
                .accessibilityHidden(true)
                if let caption { Text(caption).font(.caption).foregroundStyle(Palette.muted) }
            }
            VStack(spacing: 7) {
                ForEach(Array(parts.enumerated()), id: \.offset) { _, p in
                    HStack { Circle().fill(p.color).frame(width: 7, height: 7); Text(p.label).font(.footnote); Spacer(); Text(p.valueText).font(.footnote.weight(.bold)).monospacedDigit() }.accessibilityElement(children: .combine)
                }
            }
        }.foregroundStyle(Palette.ink).accessibilityLabel(center)
    }
}

struct SplitBar: View {
    let parts: [(label: String, value: Double, valueText: String, color: Color)]
    private var total: Double { max(1, parts.reduce(0) { $0 + max(0, $1.value) }) }
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            WeightedRow(weights: parts.filter { $0.value > 0 }.map { $0.value / total }) {
                    ForEach(Array(parts.enumerated()).filter { $0.element.value > 0 }, id: \.offset) { _, p in
                            VStack(alignment: .leading, spacing: 6) {
                                Capsule().fill(p.color).frame(height: 8)
                                if p.value / total >= 0.12 { Text(p.valueText.isEmpty ? p.label : "\(p.label) · \(p.valueText)").font(.caption).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true) }
                            }
                    }
            }
            ForEach(Array(parts.enumerated()), id: \.offset) { _, p in
                if p.value / total < 0.12 { Label { Text(p.valueText.isEmpty ? p.label : "\(p.label) · \(p.valueText)") } icon: { Circle().fill(p.color).frame(width: 7, height: 7) }.font(.caption).foregroundStyle(Palette.muted) }
            }
        }
    }
}

/// Cột tỷ trọng đo chiều cao nhãn theo cỡ chữ máy, không cắt nhãn dài.
private struct WeightedRow: Layout {
    let weights: [Double]
    private func widths(_ width: CGFloat) -> [CGFloat] {
        let available = max(0, width - CGFloat(max(0, weights.count - 1)) * 3)
        let sum = max(1e-9, weights.reduce(0, +))
        return weights.map { available * $0 / sum }
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? 260
        let sizes = widths(width)
        let height = subviews.enumerated().map { i, view in view.sizeThatFits(ProposedViewSize(width: sizes[i], height: nil)).height }.max() ?? 0
        return CGSize(width: width, height: height)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let sizes = widths(bounds.width)
        var x = bounds.minX
        for (i, view) in subviews.enumerated() {
            view.place(at: CGPoint(x: x, y: bounds.minY), anchor: .topLeading, proposal: ProposedViewSize(width: sizes[i], height: nil))
            x += sizes[i] + 3
        }
    }
}

struct RankRow<Trailing: View>: View {
    let rank: Int?
    let name: String
    let valueText: String
    let fraction: Double
    let tint: Color
    var highlight = false
    var sub: String? = nil
    var markers: [(Double, Color)] = []
    @ViewBuilder var trailing: Trailing
    var body: some View {
        let parsed = Fmt.cleanPerson(name)
        let displayTitle: String = {
            if let code = parsed.code {
                return "\(code) \(parsed.name)"
            }
            if let rank {
                return "\(rank) · \(parsed.name)"
            }
            return parsed.name
        }()
        HStack(spacing: 10) {
            Avatar(name: name, size: 36, tint: tint)
                .overlay { Circle().stroke(highlight ? tint : .clear, lineWidth: 2).shadow(color: highlight ? tint.opacity(0.5) : .clear, radius: 6) }
            VStack(alignment: .leading, spacing: 6) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(displayTitle)
                        .font(.subheadline.weight(.semibold))
                        .fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 6)
                    Text(valueText).font(.subheadline.weight(.bold)).monospacedDigit().soLan(valueText)
                    trailing
                }
                if let sub { Text(sub).font(.caption).foregroundStyle(Palette.muted) }
                Bar(value: fraction, tint: tint).overlay {
                    GeometryReader { g in
                        ForEach(Array(markers.enumerated()), id: \.offset) { _, marker in Rectangle().fill(marker.1).frame(width: 2, height: 10).position(x: g.size.width * min(1, max(0, marker.0)), y: 3) }
                    }
                }
            }
        }.foregroundStyle(Palette.ink)
    }
}

extension RankRow where Trailing == EmptyView {
    init(rank: Int?, name: String, valueText: String, fraction: Double, tint: Color, highlight: Bool = false, sub: String? = nil, markers: [(Double, Color)] = []) {
        self.rank = rank; self.name = name; self.valueText = valueText; self.fraction = fraction; self.tint = tint; self.highlight = highlight; self.sub = sub; self.markers = markers; self.trailing = EmptyView()
    }
}

// Bộ thành phần giao diện theo bộ ảnh thiết kế MEGATECH. Mọi màn dùng chung để đồng bộ.

/// Đầu tab gốc (bản 23 "DauMan"): tiêu đề lớn lệch trái, bên phải cụm nút tròn trắng (tìm, đồng bộ, mắt, chuông, QR).
/// chao (lời chào, tên): kiểu Tổng quan, ảnh đại diện + lời chào + viên "Tìm" + chuông.
struct TabHeader: View {
    let title: String
    var greeting: String? = nil
    var subtitle: String? = nil
    var actions: HeaderActions = [.eye]
    var chao: (String, String)? = nil
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .center, spacing: 10) {
                if let chao {
                    Avatar(name: chao.1, size: 44)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(chao.0).coChu(14).foregroundStyle(Palette.muted).lineLimit(1).chuTrenVet()
                        Text(chao.1).coChu(17, .bold).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8).chuTrenVet()
                            .accessibilityAddTraits(.isHeader)
                    }.frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityElement(children: .combine)
                    GlobalSearchHeaderButton(pill: true)
                } else {
                    VStack(alignment: .leading, spacing: 2) {
                        if let greeting {
                            Text(greeting).coChu(14, .medium).foregroundStyle(Palette.muted)
                                .lineLimit(2).minimumScaleFactor(0.85).fixedSize(horizontal: false, vertical: true).chuTrenVet()
                        }
                        Text(title).coChu(30, .bold).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7).chuTrenVet()
                            .accessibilityAddTraits(.isHeader)
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
                HStack(spacing: 8) {
                    if chao == nil { GlobalSearchHeaderButton() }
                    if actions.contains(.sync) { SyncButton() }
                    if actions.contains(.eye) { EyeButton() }
                    if actions.contains(.bell) { BellButton() }
                    if actions.contains(.qr) { QRHeaderButton() }
                }
            }
            if let subtitle { Text(subtitle).font(.subheadline).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true).chuTrenVet() }
        }
    }
}
/// Nền của đầu màn đứng yên: cùng vệt xanh với nền trang, mờ dần 14 pt ở mép dưới để nội dung cuộn qua không bị cắt cứng.
/// Nền đầu màn con (thanh điều hướng của máy): cao đúng vùng giờ + thanh, cùng NenTren nên không có mép.
struct DauConNen: View {
    var body: some View {
        GeometryReader { g in
            DauManNen(hoaTiet: 0.3 / HoaTietNen.dam).frame(height: max(0, g.safeAreaInsets.top - 14)).frame(maxHeight: .infinity, alignment: .top)
                .ignoresSafeArea(edges: .top)
        }
        .allowsHitTesting(false).accessibilityHidden(true)
    }
}
struct DauManNen: View {
    var hoaTiet: Double = 1
    var body: some View {
        NenTren(hoaTiet: hoaTiet)
            .mask {
                VStack(spacing: 0) {
                    Rectangle()
                    LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom).frame(height: 14)
                }.ignoresSafeArea(edges: .top)
            }
            .padding(.bottom, -14)
            .allowsHitTesting(false)
    }
}
/// Ô đồng bộ ở đầu trang: mở Thông báo ngay trong tab đang xem và cuộn tới Đồng bộ Pancake.
struct SyncButton: View {
    @Environment(SyncStatus.self) private var sync
    private var icon: some View {
        Ico("arrow.triangle.2.circlepath").modifier(HeaderSquare())
            .overlay(alignment: .topTrailing) {
                Circle().fill(sync.tone).frame(width: 9, height: 9)
                    .overlay { Circle().strokeBorder(Palette.bg, lineWidth: 2) }
                    .offset(x: 2, y: -2)
            }
    }
    var body: some View {
        NavigationLink(value: Route.alertsSync) { icon }
            .buttonStyle(.bam).accessibilityLabel("\(sync.title), \(sync.subtitle)")
            .accessibilityHint("Mở Thông báo, phần Đồng bộ Pancake từng POS")
            .task { await sync.refresh(maxAge: Freshness.window) }
    }
}
/// Chuông: mở Thông báo ngay trong tab đang xem, không nhảy tab và không xoá lịch sử điều hướng.
struct BellButton: View {
    @Environment(SyncStatus.self) private var sync
    @Environment(AlertCenter.self) private var alerts: AlertCenter?
    private func icon(_ n: Int) -> some View {
        Ico("bell").modifier(HeaderSquare())
            .overlay(alignment: .topTrailing) {
                if n > 0 { Text("\(n)").coChu(11, .bold).monospacedDigit().foregroundStyle(.white).padding(.horizontal, 5).padding(.vertical, 2).background(Palette.badge, in: .capsule).offset(x: 4, y: -4) }
            }
    }
    var body: some View {
        let n = alerts?.count(sync: sync) ?? sync.alertCount
        NavigationLink(value: Route.alerts) { icon(n) }
            .buttonStyle(.bam).accessibilityLabel("Thông báo").accessibilityValue("\(n) việc cần xử lý")
    }
}
/// Trạng thái đồng bộ dùng cho thanh đầu và trang chủ.
@Observable final class SyncStatus {
    var pos: [API.SyncPos] = []
    var alertCount = 0
    var tone: Color { pos.isEmpty ? Palette.gray : pos.contains { $0.lastError != nil } ? Palette.bad : maxAge > 15 ? Palette.warn : Palette.good }
    var title: String { pos.isEmpty ? "Đang kiểm tra" : pos.contains { $0.lastError != nil } ? "Lỗi đồng bộ" : maxAge > 15 ? "Đồng bộ chậm" : "Đồng bộ OK" }
    var subtitle: String { pos.isEmpty ? "…" : maxAge <= 1 ? "Cập nhật vừa xong" : maxAge < 60 ? "\(maxAge) phút trước" : maxAge < 1440 ? "\(maxAge / 60) giờ trước" : "\(maxAge / 1440) ngày trước" }
    var short: String {
        if pos.isEmpty { return "Đang kiểm tra" }
        if pos.contains(where: { $0.lastError != nil }) { return "Lỗi đồng bộ" }
        if maxAge > 15 { return "Đồng bộ chậm" }
        if maxAge <= 1 { return "Vừa đồng bộ" }
        if maxAge < 60 { return "Đồng bộ \(maxAge) phút" }
        if maxAge < 1440 { return "Đồng bộ \(maxAge / 60) giờ" }
        return "Đồng bộ \(maxAge / 1440) ngày"
    }
    var maxAge: Int { pos.compactMap { p in p.lastSyncAt.flatMap(Fmt.parseISO).map { Int(Date.now.timeIntervalSince($0) / 60) } }.max() ?? 99999 }
    func age(_ p: API.SyncPos) -> Int { p.lastSyncAt.flatMap(Fmt.parseISO).map { Int(Date.now.timeIntervalSince($0) / 60) } ?? 99999 }
    /// Lần hỏi được gần nhất và lần hỏi đang chạy (nhiều chỗ cùng hỏi một lúc thì chờ chung một request).
    @ObservationIgnored private var lastAt: Date?
    @ObservationIgnored private var running: Task<Void, Never>?
    /// maxAge: bỏ qua nếu lần hỏi được gần nhất chưa quá chừng này giây (0 = hỏi ngay, như kéo để làm mới).
    /// me: tài khoản đang dùng (thiếu thì lấy bản nhớ của phiên). Tài khoản giới hạn hỏi bản nhẹ ?lite=1 (bản 34).
    @MainActor func refresh(maxAge: TimeInterval = 0, me: API.Me? = nil) async {
        if let t = lastAt, Date.now.timeIntervalSince(t) < maxAge { return }
        if let running { await running.value; return }
        let lite = (me ?? SessionStore.cachedMe)?.khongSoCongTy == true
        let task = Task { @MainActor in
            guard let s = try? await API.syncStatus(lite: lite) else { return }
            self.pos = s
            self.alertCount = s.filter { $0.lastError != nil || self.age($0) > 15 }.count
            self.lastAt = .now
        }
        running = task
        await task.value
        running = nil
    }
}

private struct EmbeddedPageKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    var isEmbeddedPage: Bool {
        get { self[EmbeddedPageKey.self] }
        set { self[EmbeddedPageKey.self] = newValue }
    }
}

/// Tiêu đề trang + phụ đề + nhãn bên phải (khi nhúng trong tab con không có nav bar thì hiện cả icon + title).
struct PageTitle: View {
    let title: String; var subtitle: String? = nil; var icon: String? = nil
    var trailing: AnyView? = nil
    @Environment(\.isEmbeddedPage) private var embedded
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if embedded && !title.isEmpty {
                HStack(spacing: 8) {
                    if let icon { MetricIcon(icon, size: 16).foregroundStyle(Palette.accent) }
                    Text(title).mtFont(.cardHeader).foregroundStyle(Palette.ink).chuTrenNen()
                    Spacer(minLength: 8)
                    if subtitle == nil, let trailing { trailing }
                }
            }
            if subtitle != nil || (trailing != nil && !(embedded && subtitle == nil)) {
                HStack(alignment: .top) {
                    if let subtitle { Text(subtitle).font(.subheadline).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true).chuTrenNen() }
                    Spacer(minLength: 8)
                    if let trailing { trailing }
                }
            }
        }
    }
}
/// Ô ngày kiểu "📅 Hôm nay, 24 Thg 9, 2026 ⌄".
struct DatePill: View {
    let text: String; var chevron = true
    var body: some View {
        HStack(spacing: 6) {
            Ico("calendar").font(.footnote.weight(.semibold))
            Text(text).font(.footnote.weight(.semibold))
            if chevron { Image(systemName: "chevron.down").font(.caption2.weight(.bold)) }
        }
        .foregroundStyle(Color.ink).padding(.horizontal, 10).padding(.vertical, 7)
        .background(Color.card, in: .rect(cornerRadius: 14)).overlay(RoundedRectangle(cornerRadius: 14).stroke(Palette.line))
    }
}

/// Thẻ trắng bo góc có bóng nhẹ.
struct Panel<Content: View>: View {
    var padding: CGFloat = 16
    @ViewBuilder let content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 12) { content }.padding(padding).frame(maxWidth: .infinity, alignment: .leading)
            .cardSurface()
    }
}

/// Tiêu đề mục + "Xem tất cả ›".
struct SectionHead: View {
    let title: String; var action: String? = nil; var route: Route? = nil; var count: Int? = nil
    var subtitle: String? = nil
    var info: InfoText? = nil
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
        HStack {
            Text(title).mtFont(.cardHeader).foregroundStyle(Color.ink).chuTrenNen()
            if let info { InfoButton(info).chuTrenNen() }
            if let count { Text("\(count)").font(.caption2.weight(.bold)).monospacedDigit().foregroundStyle(.white).padding(.horizontal, 6).padding(.vertical, 2).background(Palette.badge, in: .capsule) }
            Spacer()
            if let action {
                if let route { NavigationLink(value: route) { HStack(spacing: 2) { Text(action); Image(systemName: "chevron.right").font(.caption2.weight(.bold)) }.font(.subheadline.weight(.semibold)).foregroundStyle(Palette.accent).chuTrenNen() } }
                else { Text(action).font(.subheadline.weight(.semibold)).foregroundStyle(Palette.accent).chuTrenNen() }
            }
        }
        if let subtitle { Text(subtitle).font(.footnote).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true).chuTrenNen() }
        }
    }
}

/// Ô chỉ số: icon trong ô màu, nhãn, giá trị, mũi tên tăng giảm (như ảnh).
struct KpiCard: View {
    @Environment(\.thinking) private var thinking
    let icon: String; var tint: Color = .brand
    let label: String; let value: String
    var delta: String? = nil; var deltaGood: Bool? = nil
    var note: String? = nil
    var unit: String? = nil
    var money: Double? = nil
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                IconSquare(icon, tint: tint, size: 28)
                Text(label).mtFont(.caption).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true)
            }
            MoneyNumber(value: value, unit: unit, money: money).loadingPlaceholder(thinking)
            if let delta { DeltaPill(delta, good: deltaGood).soLan(delta).loadingPlaceholder(thinking) }
            if let note { Text(note).font(.caption).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true).loadingPlaceholder(thinking) }
        }
        .frame(maxWidth: .infinity, alignment: .leading).tileSurface()
    }
}

/// Ô chỉ số lớn không icon (Tổng ứng viên 128 · Dữ liệu…).
struct StatCard: View {
    let icon: String; var tint: Color = .brand; let label: String; let value: String; var sub: String? = nil
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                MetricIcon(icon, size: 13).foregroundStyle(tint).frame(width: 28, height: 28).background(tint.opacity(0.13), in: .rect(cornerRadius: 14))
                Text(label).font(.footnote).foregroundStyle(Color.inkSoft).lineLimit(1)
            }
            Text(value).mtFont(.heroNumber).foregroundStyle(Color.ink).minimumScaleFactor(0.6).lineLimit(1).soLan(value)
            if let sub { Text(sub).font(.caption).foregroundStyle(Color.inkSoft).lineLimit(1) }
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .cardSurface()
    }
}

/// Avatar tròn chữ cái đầu (NA, TL…).
struct Avatar: View {
    let name: String; var size: CGFloat = 36; var tint: Color = .brand
    var initials: String { Fmt.initials(name) }
    var body: some View {
        Text(initials.isEmpty ? "?" : initials).font(.system(size: size * 0.36, weight: .bold, design: .rounded)).foregroundStyle(tint)
            .frame(width: size, height: size).background(Palette.wash, in: .circle)
    }
}

enum Tone { case green, red, orange, blue, gray, purple
    var color: Color { switch self { case .green: return Palette.good; case .red: return Palette.bad; case .orange: return Palette.orange; case .blue: return Palette.info; case .gray: return Palette.ink3; case .purple: return Palette.purple } }
}
/// Chip trạng thái nhỏ: "Đã liên hệ", "Chưa liên hệ", "Ưu tiên cao"…
struct Tag: View {
    let text: String; var tone: Tone = .green; var dot = false
    var tint: Color? = nil
    private var color: Color { tint ?? tone.color }
    var body: some View {
        HStack(spacing: 4) { if dot { Circle().fill(color).frame(width: 6, height: 6) }; Text(text) }
            .font(.caption.weight(.bold)).foregroundStyle(color)
            .padding(.horizontal, 7).padding(.vertical, 3).background(color.opacity(0.16), in: .capsule)
    }
}

/// Chip lọc: chọn = xanh thương hiệu chữ trắng; không chọn = nền ô viền mảnh, vùng chạm >= 40pt.
struct FilterChip: View {
    let label: String; let on: Bool; var badge: Int? = nil; var chevron = false; let tap: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduce
    var body: some View {
        Button(action: tap) {
            HStack(spacing: 5) {
                Text(label).font(.subheadline.weight(.semibold))
                if let badge, badge > 0 { Text("\(badge)").font(.caption2.weight(.bold)).monospacedDigit().foregroundStyle(.white).padding(.horizontal, 5).padding(.vertical, 2).background(Palette.badge, in: .capsule) }
                if chevron { Image(systemName: "chevron.down").font(.caption2.weight(.bold)) }
            }
            .foregroundStyle(on ? Color.white : Palette.ink).padding(.horizontal, 15)
            .frame(minHeight: 40)
            .background(on ? Palette.mtBrandPrimary : Palette.card, in: .rect(cornerRadius: MT.rO, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: MT.rO, style: .continuous).strokeBorder(on ? Color.clear : Palette.vienO, lineWidth: 1.5) }
            .frame(minHeight: 44)
            .contentShape(.rect)
            .animation(reduce ? nil : .snappy(duration: 0.25), value: on)
        }.buttonStyle(TheBamStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Bộ chọn phân đoạn kiểu ảnh: nền xám nhạt, mục chọn xanh đậm.
struct Segmented<T: Hashable>: View {
    @Binding var selection: T; let options: [(T, String)]
    var body: some View { MTSegmentedControl(selection: $selection, options: options) }
}
/// Vòng tròn tiến độ (72%, 78%).
struct Ring: View {
    let value: Double; var size: CGFloat = 64; var line: CGFloat = 7; var tint: Color = .good; var label: String? = nil
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    var body: some View {
        ZStack {
            Circle().stroke(tint.opacity(0.15), lineWidth: line)
            Circle().trim(from: 0, to: shown || reduce ? min(1, max(0, value)) : 0).stroke(tint, style: StrokeStyle(lineWidth: line, lineCap: .round)).rotationEffect(.degrees(-90))
            Text(label ?? Fmt.pct0(value * 100)).font(.system(size: size * 0.24, weight: .heavy, design: .rounded)).foregroundStyle(Color.ink).monospacedDigit().lineLimit(1).minimumScaleFactor(0.5)
        }
        .frame(width: size, height: size)
        .onAppear { withAnimation(reduce ? nil : .spring(duration: 0.8, bounce: 0.1)) { shown = true } }
        .animation(reduce ? nil : .spring(duration: 0.6), value: value)
        .accessibilityElement(children: .ignore).accessibilityLabel(label ?? Fmt.pct0(value * 100))
    }
}

/// Dòng phễu: nhãn · thanh · số (Tổng khách đủ điều kiện 320…).
struct FunnelLine: View {
    let label: String; let n: Double; let of: Double; var tint: Color = .good
    var body: some View {
        VStack(spacing: 6) {
            HStack { Text(label).font(.footnote.weight(.semibold)); Spacer(); Text(Fmt.int(n)).font(.footnote.weight(.bold)).monospacedDigit().soLan(Fmt.int(n)) }
            Bar(value: of > 0 ? n / of : 0, tint: tint, height: 7)
        }.foregroundStyle(Palette.ink).accessibilityElement(children: .combine)
    }
}

/// Thanh trạng thái nhiều màu + chú giải.
struct StackedBar: View {
    let parts: [(String, Double, Color)]
    var body: some View {
        SplitBar(parts: parts.map { (label: $0.0, value: $0.1, valueText: "", color: $0.2) })
    }
}

/// Huy chương hạng 1-2-3.
struct Medal: View {
    let rank: Int
    var body: some View {
        let c = rank == 1 ? Palette.gold : rank == 2 ? Palette.silver : rank == 3 ? Palette.bronze : Palette.fill
        let ink = rank == 1 ? Palette.goldInk : rank == 2 ? Palette.silverInk : rank == 3 ? Palette.bronzeInk : Palette.muted
        Text("\(rank)").font(.caption.weight(.bold)).foregroundStyle(ink).frame(width: 22, height: 22).background(c, in: .circle)
    }
}

/// Đường gấp khúc đơn giản có tô nền (xu hướng doanh thu).
struct LineChart: View {
    let points: [(String, Double)]
    var tint: Color = .brand
    var height: CGFloat = 140
    var highlightMax = true
    var value: (Double) -> String = Fmt.short
    var previous: [(String, Double)]? = nil
    @State private var chon: Int?
    @Environment(\.colorScheme) private var scheme
    private var ticks: [Int] { Array(Set([0, points.count / 3, 2 * points.count / 3, max(0, points.count - 1)])).sorted() }
    var body: some View {
        Chart {
            ForEach(points.indices, id: \.self) { i in
                AreaMark(x: .value("Mốc", i), y: .value("Số", points[i].1))
                    .interpolationMethod(.monotone)
                    .foregroundStyle(LinearGradient(colors: [tint.opacity(scheme == .dark ? 0.35 : 0.25), .clear], startPoint: .top, endPoint: .bottom))
                LineMark(x: .value("Mốc", i), y: .value("Số", points[i].1), series: .value("Kỳ", "Hiện tại"))
                    .interpolationMethod(.monotone).lineStyle(StrokeStyle(lineWidth: 2.5))
                    .foregroundStyle(tint)
                if i == points.count - 1 {
                    PointMark(x: .value("Mốc", i), y: .value("Số", points[i].1)).symbolSize(50).foregroundStyle(tint)
                        .annotation(position: .top, overflowResolution: .init(x: .fit(to: .chart), y: .fit(to: .chart))) {
                            Text(value(points[i].1)).font(.caption.weight(.bold)).monospacedDigit().foregroundStyle(Palette.ink)
                        }
                }
            }
            if let previous {
                ForEach(previous.indices, id: \.self) { i in
                    LineMark(x: .value("Mốc", i), y: .value("Số", previous[i].1), series: .value("Kỳ", "Trước"))
                        .interpolationMethod(.monotone).lineStyle(StrokeStyle(lineWidth: 1.5, dash: [4, 4])).foregroundStyle(Palette.muted.opacity(0.5))
                }
            }
            if let chon, points.indices.contains(chon) {
                RuleMark(x: .value("Mốc", chon)).foregroundStyle(Palette.muted).lineStyle(StrokeStyle(lineWidth: 1))
                PointMark(x: .value("Mốc", chon), y: .value("Số", points[chon].1)).foregroundStyle(tint).symbolSize(50)
                    .annotation(position: .top, overflowResolution: .init(x: .fit(to: .chart), y: .fit(to: .chart))) {
                        OSoChon(nhan: points[chon].0, so: value(points[chon].1))
                    }
            }
        }
        .chartXAxis {
            AxisMarks(values: ticks) { axis in
                AxisValueLabel {
                    if let i = axis.as(Int.self), points.indices.contains(i) { Text(points[i].0).font(.caption2.weight(.semibold)).foregroundStyle(Palette.muted) }
                }
            }
        }
        .chartPlotStyle { $0.shadow(color: tint.opacity(0.5), radius: 6) }
        .chartYAxis(.hidden).chartXSelection(value: $chon)
        .sensoryFeedback(.selection, trigger: chon).frame(height: height)
        // Bản 29 (D1): đường chạy từ trái sang phải một lần cho mỗi bộ số.
        .veTuTrai(khoa: KhoaVe.cua("duong", nhan: points.map(\.0), so: points.map(\.1)))
        .accessibilityLabel(points.map { "\($0.0): \(value($0.1))" }.joined(separator: ", "))
    }
}
/// Nút hành động tròn nhỏ (gọi, nhắn).
struct IconButton: View {
    let icon: String; var tint: Color = .brand; var url: URL? = nil
    var body: some View {
        Group {
            if let url { Link(destination: url) { body0 } } else { body0 }
        }
    }
    private var body0: some View { Ico(icon).font(.system(size: 17, weight: .medium)).foregroundStyle(Palette.accent).frame(width: 44, height: 44).background(Palette.oHinh, in: .circle).contentShape(.circle) }
}

/// Nút chính xanh đậm full chiều ngang.
struct PrimaryButton: View {
    let title: String; var icon: String? = nil; var tint: Color = .brandDeep
    var role: ButtonRole? = nil
    let action: () -> Void
    var body: some View {
        // Bản 23: nút chính viên thuốc xanh logo; nút xoá viền đỏ.
        let nhan = HStack(spacing: 8) { if let icon { Ico(icon) }; Text(title) }
        if role == .destructive {
            Button(role: role, action: action) { nhan }.buttonStyle(.nutXoa)
        } else {
            Button(role: role, action: action) { nhan }.buttonStyle(.nutChinh)
        }
    }
}

private struct PressButtonStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduce
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.scaleEffect(configuration.isPressed && !reduce ? 0.97 : 1)
            .animation(reduce ? nil : .easeOut(duration: 0.15), value: configuration.isPressed)
            .sensoryFeedback(.selection, trigger: configuration.isPressed) { _, pressed in pressed }
    }
}

/// Khung tab gốc: tiêu đề lớn và nội dung cùng cuộn trên nền app.
/// Kéo để làm mới: việc .refreshable đặt ngoài TabPage chạy cùng lúc với việc tải lại của các khối bên trong (pullToReload).
struct TabPage<Content: View>: View {
    let title: String
    var greeting: String? = nil
    var subtitle: String? = nil
    var actions: HeaderActions = [.eye]
    var chao: (String, String)? = nil
    @ViewBuilder let content: Content
    @Environment(\.refresh) private var outer
    /// Bản 29: số chính của trang (thẻ xanh gắn `ghimKhiCuon`) lúc thẻ đã cuộn khuất dưới đầu màn; nil thì không hiện dải ghim.
    @State private var ghim: SoGhim? = nil
    /// Bản 29: toạ độ y (tính từ đỉnh màn) của mép dưới đầu màn, đo một lần lúc dựng trang.
    @State private var dayDau: CGFloat = 110
    @Environment(\.accessibilityReduceMotion) private var reduce
    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: MT.cardGap) {
                    Color.clear.frame(height: 0).id("tab-dau")
                    NotificationFilterNoticeBanner()
                    content
                }.padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 24)
            }
            .scrollDismissesKeyboard(.interactively)
            // Bản 29: thẻ xanh báo số chính lên khi mép dưới của nó đi qua mép dưới đầu màn (chỉ đổi lúc đi qua, không theo từng khung hình).
            .environment(\.nguongGhim, dayDau)
            .onPreferenceChange(SoGhimKey.self) { s in
                guard s != ghim else { return }
                if reduce { ghim = s } else { withAnimation(Nhip.nhanh) { ghim = s } }
            }
            // Bản 23: đầu màn đứng yên khi cuộn, nền là vệt xanh của trang, mờ dần 14 pt ở dưới.
            .safeAreaInset(edge: .top, spacing: 0) {
                TabHeader(title: title, greeting: greeting, subtitle: subtitle, actions: actions, chao: chao)
                    .padding(.horizontal, 16).padding(.top, 6).padding(.bottom, 10)
                    .background { DauManNen() }
                    .background {
                        GeometryReader { g in
                            Color.clear.onChange(of: g.frame(in: .global).maxY, initial: true) { _, y in
                                if abs(y - dayDau) > 0.5 { dayDau = y }
                            }
                        }
                    }
                    // Bản 29: dải số ghim nổi ngay dưới đầu màn. Là lớp phủ của đầu màn nên không đổi lề trang, trang không giật.
                    // Dải cao đúng 46 pt (DaiSoGhim): đặt đáy dải trùng đáy đầu màn rồi dời xuống 46 + 4 pt.
                    .overlay(alignment: .bottom) {
                        if let s = ghim {
                            DaiSoGhim(s: s) { withAnimation { proxy.scrollTo("tab-dau", anchor: .top) } }
                                .padding(.horizontal, 16)
                                .offset(y: 50)
                                .transition(.opacity.combined(with: .offset(y: -10)))
                        }
                    }
            }
            #if DEBUG
            // Lượt chụp giao diện (MEGATECH_TOUR=giaodien hoặc MEGATECH_SHOT) "cuộn" tới một khối có id (máy ảo không vuốt được).
            .onChange(of: DebugTap.shared.tick) { _, _ in
                let target = DebugTap.shared.target
                let allowScroll = ProcessInfo.processInfo.environment["MEGATECH_TOUR"] == "giaodien"
                    || ProcessInfo.processInfo.environment["MEGATECH_SHOT"] != nil
                guard allowScroll, target.hasPrefix("cuon:") else { return }
                withAnimation { proxy.scrollTo(String(target.dropFirst(5)), anchor: .top) }
            }
            #endif
            .scrollsToTopOnReselect(proxy, anchor: "tab-dau")
        }.refreshHost(outer: outer).background { NenTren() }.environment(\.trongThe, false)
        .navigationTitle(title).toolbar(.hidden, for: .navigationBar)
    }
}
extension View {
    /// Màn con dùng thanh điều hướng của máy: ở đầu trang trong suốt trên vệt xanh, cuộn xuống thì có nền mờ; nút quay lại chỉ có mũi tên.
    func brandNav() -> some View {
        // Bản 25: bỏ nền mờ có viền của thanh máy; thay bằng đúng phần đầu NenTren (có hoạ tiết, neo mép trên màn)
        // phủ vùng giờ + thanh, mờ dần 14 pt ở dưới như đầu tab. Nét hoạ tiết vì thế liền với nền trang khi cuộn.
        self.navigationBarTitleDisplayMode(.inline).toolbarBackground(.hidden, for: .navigationBar)
            .overlay(alignment: .top) { DauConNen() }
            .background { NenTren() }.scrollContentBackground(.hidden).tint(Palette.accent)
            .environment(\.trongThe, false)  // trang mở từ trong thẻ (phiếu) thì bật quầng lại
            .scrollDismissesKeyboard(.interactively)
    }
    func cardShadow() -> some View { modifier(CardShadow()) }
}

/// Nhãn nhỏ "Dữ liệu minh họa" kiểu ảnh — dùng cho chỗ chưa có dữ liệu thật.
struct Hint: View { let text: String; var body: some View { Text(text).font(.caption2.weight(.medium)).foregroundStyle(Palette.ink3).padding(.horizontal, 6).padding(.vertical, 3).background(Palette.fill, in: .capsule) } }

/// Thẻ có tiêu đề (tương thích màn cũ).
struct Card<Content: View>: View {
    let title: String; @ViewBuilder let content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: MT.cellGap) { Text(title).mtFont(.cardHeader).foregroundStyle(Color.ink); content }
            .padding(MT.cardPad).frame(maxWidth: .infinity, alignment: .leading)
            .cardSurface()
    }
}
struct MiniStat: View {
    let title: String; let value: String; var tint: Color = .ink
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(value).mtFont(.cardMetric).foregroundStyle(tint).minimumScaleFactor(0.6).lineLimit(1).rolling(value)
            Text(title).font(.caption).foregroundStyle(Color.inkSoft).lineLimit(1)
        }.frame(maxWidth: .infinity, alignment: .leading).padding(12).cardSurface()
    }
}
struct PeriodPicker: View {
    @Binding var period: Period; var options: [Period] = [.today, .week, .month, .last]
    var body: some View { Segmented(selection: $period, options: options.map { ($0, $0.title) }) }
}

/// Xuất bảng ra file Excel (CSV có BOM, Excel mở đúng tiếng Việt) rồi mở bảng chia sẻ / lưu vào Tệp.
/// Mỗi lần xuất báo máy chủ (nhật ký truy cập) theo mã trang `view` trên web (calls, compare…).
struct ExportButton: View {
    let view: String
    let filename: String
    let headers: [String]
    let rows: () -> [[String]]
    @State private var url: URL?
    var body: some View {
        Button {
            let data = rows()
            let csv = "\u{FEFF}" + ([headers] + data).map { $0.map { "\"" + $0.replacingOccurrences(of: "\"", with: "\"\"") + "\"" }.joined(separator: ",") }.joined(separator: "\r\n")
            let f = FileManager.default.temporaryDirectory.appendingPathComponent(filename + ".csv")
            try? csv.data(using: .utf8)?.write(to: f); url = f
            API.logExport(view: view, file: f.lastPathComponent, rows: data.count)
        } label: { HStack(spacing: 5) { Ico("square.and.arrow.down"); Text("Xuất Excel") }.font(.footnote.weight(.semibold)).foregroundStyle(Color.ink).padding(.horizontal, 10).padding(.vertical, 7).background(Color.card, in: .rect(cornerRadius: 14)).overlay(RoundedRectangle(cornerRadius: 14).stroke(Palette.line)) }
        .buttonStyle(.bam)
        .sheet(item: $url) { u in ShareFile(url: u) }
    }
}
extension URL: @retroactive Identifiable { public var id: String { absoluteString } }
struct ShareFile: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: [url], applicationActivities: nil) }
    func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}

// MARK: Tải số (kế hoạch 1.3): câu lỗi dễ hiểu, khung đang tải / trống / lỗi có nút "Thử lại", kéo để làm mới cả trang,
// không tải lại số còn mới.

/// Câu báo lỗi tải số cho người dùng, thay cho nguyên văn lỗi hệ thống. nil = lần tải bị hủy (rời trang, đổi bộ lọc): không báo gì.
enum LoadError {
    private static var isDemoActive: Bool {
        #if DEBUG
        return DemoMode.isActive
        #else
        return false
        #endif
    }

    static func text(_ error: Error) -> String? {
        if error is CancellationError { return nil }
        let inDemo = isDemoActive
        if error is API.ServerEndpointOutdatedError || API.isEndpointUnavailable(error, allowMethodNotAllowed: true) {
            return "Máy chủ chưa hỗ trợ tính năng này"
        }
        if let u = error as? URLError {
            switch u.code {
            case .cancelled: return nil
            case .notConnectedToInternet, .networkConnectionLost, .dataNotAllowed, .internationalRoamingOff, .callIsActive,
                 .cannotFindHost, .cannotConnectToHost, .dnsLookupFailed:
                return inDemo ? "Demo cần có mạng" : "Mất mạng, kiểm tra kết nối"
            case .timedOut:
                return "Máy chủ chậm, thử lại sau ít giây"
            case .secureConnectionFailed, .serverCertificateUntrusted, .serverCertificateHasBadDate, .serverCertificateNotYetValid:
                return "Kết nối bảo mật tới máy chủ gặp sự cố"
            default:
                return "Kết nối máy chủ bị gián đoạn, thử lại sau ít giây"
            }
        }
        if let a = error as? API.APIError {
            if let reason = a.reason {
                switch reason {
                case .unauthorized:
                    return inDemo ? "Chưa tải được dữ liệu mẫu" : "Phiên đã hết, đăng nhập lại"
                case .forbidden:
                    // Bản 26 F5: Mentor chưa được gán team thì hiện đúng câu máy chủ.
                    if a.message.localizedCaseInsensitiveContains("chưa được gán team") { return API.cauMentor }
                    return "Tài khoản chưa được xem phần này"
                case .notFound, .methodNotAllowed, .redirected, .pathMismatch, .nonJSONContentType:
                    return "Máy chủ chưa hỗ trợ tính năng này"
                case .invalidJSON:
                    return "Dữ liệu máy chủ trả về chưa đúng định dạng"
                case .rateLimited:
                    return "Thao tác quá nhanh, thử lại sau ít giây"
                case .serverError:
                    return "Máy chủ chậm, thử lại sau ít giây"
                case .httpStatus:
                    break
                }
            }
            if a.status == 0, !a.message.isEmpty { return a.message }
            switch a.status {
            case 401: return inDemo ? "Chưa tải được dữ liệu mẫu" : "Phiên đã hết, đăng nhập lại"
            case 403: return "Tài khoản chưa được xem phần này"
            case 404, 405, 300...399: return "Máy chủ chưa hỗ trợ tính năng này"
            case 408, 500...599: return "Máy chủ chậm, thử lại sau ít giây"
            case 429: return "Thao tác quá nhanh, thử lại sau ít giây"
            default:
                return a.message.isEmpty ? "Máy chủ đang lỗi, thử lại sau ít giây" : a.message
            }
        }
        if error is DecodingError {
            return "Dữ liệu máy chủ trả về chưa đúng định dạng"
        }
        return "Máy chủ chưa phản hồi, thử lại sau ít giây"
    }
}

/// Khung trạng thái tải dùng chung: đang tải, không có dữ liệu, hoặc lỗi kèm nút "Thử lại" (thay cho dòng lỗi nguyên văn
/// và vòng chờ không bao giờ dừng). compact: gọn trong một thẻ; onDark: trên nền xanh đậm (thẻ số chính ở Trang chủ).
struct StateView: View {
    enum Kind { case loading, empty, failed }
    let kind: Kind
    let text: String
    var compact = false
    var onDark = false
    var retry: (() async -> Void)? = nil
    @State private var retrying = false

    init(loading text: String = "Đang tải số liệu…", compact: Bool = false, onDark: Bool = false) {
        kind = .loading; self.text = text; self.compact = compact; self.onDark = onDark
    }
    init(empty text: String, compact: Bool = false, onDark: Bool = false) {
        kind = .empty; self.text = text; self.compact = compact; self.onDark = onDark
    }
    init(error text: String, compact: Bool = false, onDark: Bool = false, retry: (() async -> Void)? = nil) {
        kind = .failed; self.text = text; self.compact = compact; self.onDark = onDark; self.retry = retry
    }

    var body: some View {
        MTStateContainerView(state: kind == .loading ? .loading : kind == .empty ? .empty : text == "Mất mạng, kiểm tra kết nối" ? .offline : .failed,
                             text: text, compact: compact || onDark, mota: mota) {
            retryButton
        }
        #if DEBUG
        // Lượt tự xem MEGATECH_TOUR=reload "bấm" mọi nút Thử lại đang hiện (máy ảo không chạm được).
        .onChange(of: DebugRetry.shared.tick) { _, _ in
            if kind == .failed, let retry, !retrying { start(retry) }
        }
        #endif
    }

    /// Bản 23 (D6): một dòng phụ nói làm gì tiếp; không nhắc tên bảng, API hay mã lỗi.
    private var mota: String? {
        guard kind == .failed, retry != nil, !(compact || onDark) else { return nil }
        return text == "Mất mạng, kiểm tra kết nối" ? "Bật Wi-Fi hoặc dữ liệu di động rồi bấm Thử lại." : "Bấm Thử lại sau ít giây."
    }

    @ViewBuilder private var retryButton: some View {
        if kind == .failed, let retry {
            // Bản 23 (D6): một nút chính dạng viên.
            Button { start(retry) } label: {
                HStack(spacing: 6) {
                    if retrying { ProgressView().controlSize(.small) } else { Ico("arrow.clockwise") }
                    Text("Thử lại")
                }
            }
            .buttonStyle(NutPhuStyle(full: false, nho: compact || onDark))
            .disabled(retrying)
        }
    }
    private func start(_ retry: @escaping () async -> Void) {
        retrying = true
        Task { await retry(); retrying = false }
    }
}

#if DEBUG
/// Bản Debug: DebugTour (MEGATECH_TOUR=reload) tăng tick để mọi khung lỗi đang hiện tự bấm "Thử lại".
@Observable final class DebugRetry {
    static let shared = DebugRetry()
    var tick = 0
}
/// Bản Debug: lượt chụp giao diện tăng tick để trang đang hiện (RefreshHost) tải lại như kéo để làm mới.
@Observable final class DebugReload {
    static let shared = DebugReload()
    var tick = 0
}
#endif

/// Tuổi số của một tab gốc: mở lại tab mà số vừa tải chưa quá 60 giây thì không tải lại (kéo để làm mới thì luôn tải lại).
/// Chỉ nhớ bộ lọc của số đang hiện (đổi kỳ / POS / nhóm đơn là tải).
struct Freshness {
    static let window: TimeInterval = 60
    private var key: String?
    private var at: Date?
    init() {}
    /// Số của bộ lọc k còn mới: trả tuổi (giây); nil nếu chưa có, khác bộ lọc hoặc đã quá 60 giây.
    func age(_ k: String) -> TimeInterval? {
        guard key == k, let at else { return nil }
        let a = Date.now.timeIntervalSince(at)
        return a >= 0 && a < Self.window ? a : nil
    }
    /// Vừa tải xong (thành công) số của bộ lọc k.
    mutating func stamp(_ k: String) { key = k; at = .now }
    mutating func clear() { key = nil; at = nil }
}

/// Việc tải lại của một khối, giữ bản mới nhất mỗi lần khối được dựng lại (đọc bộ lọc đang chọn).
final class ReloadBox {
    var action: (() async -> Void)?
}

/// Các khối bên trong một trang cuộn đăng ký việc tải lại của mình (pullToReload); kéo để làm mới trang thì chạy tất cả cùng lúc.
final class RefreshRelay {
    private var boxes: [UUID: ReloadBox] = [:]
    func set(_ id: UUID, _ box: ReloadBox?) { boxes[id] = box }
    var jobs: [() async -> Void] { boxes.values.compactMap { $0.action } }
}

/// Chạy các việc cùng lúc (mỗi việc chờ mạng riêng, cùng trên luồng chính), chờ việc lâu nhất xong.
@MainActor func runTogether(_ jobs: [() async -> Void]) async {
    let tasks = jobs.map { job in Task { await job() } }
    for t in tasks { await t.value }
}

private struct RefreshRelayKey: EnvironmentKey { static var defaultValue: RefreshRelay? { nil } }
extension EnvironmentValues {
    var refreshRelay: RefreshRelay? {
        get { self[RefreshRelayKey.self] }
        set { self[RefreshRelayKey.self] = newValue }
    }
}

/// Đặt trên ScrollView của một trang: kéo để làm mới chạy cùng lúc việc của trang (outer / action) và của mọi khối đã đăng ký.
struct RefreshHost: ViewModifier {
    var outer: RefreshAction?
    var action: (() async -> Void)?
    @State private var relay = RefreshRelay()
    /// Bản 29 (E2): tăng 1 mỗi lần người dùng kéo để làm mới và việc tải chạy xong, để rung nhẹ một nhịp.
    @State private var keoXong = 0
    @Environment(AppNav.self) private var nav: AppNav?
    @Environment(\.mainTab) private var tab
    #if DEBUG
    @State private var visible = false
    #endif
    func body(content: Content) -> some View {
        content
            .environment(\.refreshRelay, relay)
            .refreshable { await keo() }
            // Bản 29 (E2): các việc tải lại không trả kết quả, ở đây không biết được hay lỗi,
            // nên chỉ rung nhẹ một nhịp lúc xong, không rung kiểu "thành công".
            .sensoryFeedback(.impact(weight: .light), trigger: keoXong)
            #if DEBUG
            // Lượt chụp giao diện: màn đang hiện báo lỗi tải thì "kéo để làm mới" một lần (chỉ trang đang hiện).
            .onAppear { visible = true }
            .onDisappear { visible = false }
            .onChange(of: DebugReload.shared.tick) { _, _ in
                if visible { Task { await pull() } }
            }
            #endif
    }
    /// Người dùng kéo để làm mới: chạy xong thì rung nhẹ, trừ khi lúc đó đã sang mục khác của thanh dưới.
    @MainActor private func keo() async {
        await pull()
        if let nav, let tab, nav.main != tab { return }
        keoXong += 1
    }
    @MainActor private func pull() async {
        var jobs = relay.jobs
        if let outer { jobs.append({ await outer() }) }
        if let action { jobs.append(action) }
        // Vòng kéo để làm mới tắt khi việc lâu nhất xong.
        await runTogether(jobs)
    }
}

/// Đặt trên một khối có việc tải riêng: nằm trong trang có RefreshHost thì đăng ký với trang (kéo trang là tải lại cùng lúc);
/// khối tự có ScrollView (mở thành trang riêng) thì kéo chính nó cũng tải lại.
struct PullToReload: ViewModifier {
    let action: () async -> Void
    @Environment(\.refreshRelay) private var relay
    @State private var box = ReloadBox()
    @State private var id = UUID()
    /// Bản 29 (E2): như RefreshHost, tăng 1 khi kéo chính khối này để làm mới và việc tải chạy xong.
    @State private var keoXong = 0
    @Environment(AppNav.self) private var nav: AppNav?
    @Environment(\.mainTab) private var tab
    func body(content: Content) -> some View {
        box.action = action
        return content
            .refreshable { await reloadNow() }
            .sensoryFeedback(.impact(weight: .light), trigger: keoXong)
            .onAppear { relay?.set(id, box) }
            .onDisappear { relay?.set(id, nil) }
    }
    @MainActor private func reloadNow() async {
        if let a = box.action { await a() }
        // Chỉ chạy khi kéo chính khối này (kéo cả trang thì RefreshHost gọi thẳng `box.action` và tự rung).
        if let nav, let tab, nav.main != tab { return }
        keoXong += 1
    }
}

extension View {
    func refreshHost(outer: RefreshAction?) -> some View { modifier(RefreshHost(outer: outer)) }
    func refreshHost(_ action: @escaping () async -> Void) -> some View { modifier(RefreshHost(action: action)) }
    func pullToReload(_ action: @escaping () async -> Void) -> some View { modifier(PullToReload(action: action)) }
}
