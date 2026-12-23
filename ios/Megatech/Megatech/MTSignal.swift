import SwiftUI

// MARK: - Hệ Màu Tín Hiệu 4 Cấp Chuẩn Fintech / Chứng Khoán / Ngân Hàng (V3.0)

/// 4 cấp độ sức khoẻ chỉ số xuyên suốt toàn bộ ứng dụng MEGATECH:
/// Nhìn màu viền + huy hiệu + đường sparkline trong 0,5 giây là nhận diện ngay bộ phận / POS / nhân sự nào đang Yếu, Trung bình, Mạnh hay Rất tốt.
enum MTSignalTier: Int, CaseIterable, Comparable {
    case weak = 0      // Đỏ Crimson: Báo động / Thủng ngưỡng an toàn
    case fair = 1      // Cam Hổ Phách: Trung bình / Cần theo dõi nhắc nhở
    case strong = 2    // Xanh Lục Bảo: Mạnh / Đạt chuẩn vận hành tốt
    case elite = 3     // Xanh Ngọc Điện Tử: Rất tốt / Bứt phá vượt đỉnh

    static func < (lhs: MTSignalTier, rhs: MTSignalTier) -> Bool { lhs.rawValue < rhs.rawValue }

    var title: String {
        switch self {
        case .weak: return "Yếu"
        case .fair: return "Trung bình"
        case .strong: return "Mạnh"
        case .elite: return "Rất tốt"
        }
    }

    var symbol: String {
        switch self {
        case .weak: return "▼"
        case .fair: return "●"
        case .strong: return "▲"
        case .elite: return "★"
        }
    }

    var sfSymbol: String {
        switch self {
        case .weak: return "arrowtriangle.down.fill"
        case .fair: return "circle.fill"
        case .strong: return "arrowtriangle.up.fill"
        case .elite: return "sparkles"
        }
    }

    /// Màu thích ứng tự động theo giao diện Sáng / Tối, độ bão hoà cao chuẩn app chứng khoán / fintech.
    var color: Color {
        switch self {
        case .weak: return Palette.dynamic(0xE11D48, 0xFB7185)
        case .fair: return Palette.dynamic(0xD97706, 0xFBBF24)
        case .strong: return Palette.dynamic(0x059669, 0x10B981)
        case .elite: return Palette.dynamic(0x0284C7, 0x22D3EE)
        }
    }

    /// Màu rực chuyên dùng trên nền thẻ Hero tối (luôn nổi bật cả khi máy ở Light Mode).
    var heroColor: Color {
        switch self {
        case .weak: return Color(hex: 0xFB7185)
        case .fair: return Color(hex: 0xFBBF24)
        case .strong: return Color(hex: 0x34D399)
        case .elite: return Color(hex: 0x22D3EE)
        }
    }

    func softFill(dark: Bool) -> Color {
        (dark ? heroColor : color).opacity(dark ? 0.20 : 0.13)
    }

    func borderStroke(dark: Bool) -> Color {
        (dark ? heroColor : color).opacity(dark ? 0.48 : 0.35)
    }

    // MARK: Bảng ngưỡng chấm điểm chuẩn nghiệp vụ MEGATECH

    /// Tỷ lệ chốt Sale (%): <35% Yếu, 35–<40% Trung bình, 40–<50% Mạnh, ≥50% Rất tốt.
    static func saleClose(_ rate: Double?) -> MTSignalTier? {
        guard let r = rate, r.isFinite else { return nil }
        if r < 35 { return .weak }
        if r < 40 { return .fair }
        if r < 50 { return .strong }
        return .elite
    }

    /// Hiệu quả quảng cáo ROAS (lần): <3.0x Yếu, 3.0–<4.5x Trung bình, 4.5–<6.5x Mạnh, ≥6.5x Rất tốt.
    static func roas(_ value: Double?) -> MTSignalTier? {
        guard let v = value, v.isFinite, v > 0 else { return nil }
        if v < 3.0 { return .weak }
        if v < 4.5 { return .fair }
        if v < 6.5 { return .strong }
        return .elite
    }

    /// Tỷ lệ chốt / mua lại CSKH (%): <30% Yếu, 30–<40% Trung bình, 40–<50% Mạnh, ≥50% Rất tốt.
    static func cskhClose(_ rate: Double?) -> MTSignalTier? {
        guard let r = rate, r.isFinite else { return nil }
        if r < 30 { return .weak }
        if r < 40 { return .fair }
        if r < 50 { return .strong }
        return .elite
    }

    /// Tỷ lệ hoàn / huỷ (% — càng thấp càng tốt): ≥7% Yếu, 5–<7% Trung bình, 3–<5% Mạnh, <3% Rất tốt.
    static func refund(_ rate: Double?) -> MTSignalTier? {
        guard let r = rate, r.isFinite else { return nil }
        if r >= 7.0 { return .weak }
        if r >= 5.0 { return .fair }
        if r >= 3.0 { return .strong }
        return .elite
    }

    /// Tăng trưởng doanh thu so với kỳ trước (%): <-5% Yếu, -5–<+2% Trung bình, +2–<+15% Mạnh, ≥+15% Rất tốt.
    static func growth(_ pct: Double?) -> MTSignalTier? {
        guard let p = pct, p.isFinite else { return nil }
        if p < -5.0 { return .weak }
        if p < 2.0 { return .fair }
        if p < 15.0 { return .strong }
        return .elite
    }

    /// Tính phần trăm tăng/giảm từ số kỳ này và kỳ trước, trả kèm chuỗi định dạng và cấp màu.
    static func growthInfo(current: Double?, previous: Double?) -> (pct: Double, text: String, tier: MTSignalTier)? {
        guard let cur = current, let prev = previous, cur.isFinite, prev.isFinite, prev > 0 else { return nil }
        let pct = (cur - prev) / prev * 100.0
        guard pct.isFinite, let tier = growth(pct) else { return nil }
        let absVal = abs(pct)
        let num = absVal >= 100 ? Fmt.pct0(absVal) : Fmt.pct(absVal)
        let sign = pct > 0.05 ? "+" : pct < -0.05 ? "-" : ""
        return (pct, sign + num, tier)
    }

    /// Tiến độ KPI tháng so với mốc ngày công hôm nay: <80% mốc Yếu, 80–<95% Trung bình, 95–<110% Mạnh, ≥110% Rất tốt.
    static func kpiPace(done: Double, pace: Double) -> MTSignalTier? {
        guard done.isFinite, pace.isFinite, pace > 0 else { return nil }
        let ratio = done / pace
        if ratio < 0.80 { return .weak }
        if ratio < 0.95 { return .fair }
        if ratio < 1.10 { return .strong }
        return .elite
    }

    /// Tỷ lệ giao hàng thành công (%): <85% Yếu, 85–<90% Trung bình, 90–<95% Mạnh, ≥95% Rất tốt.
    static func deliverySuccess(_ rate: Double?) -> MTSignalTier? {
        guard let r = rate, r.isFinite else { return nil }
        if r < 85.0 { return .weak }
        if r < 90.0 { return .fair }
        if r < 95.0 { return .strong }
        return .elite
    }
}

// MARK: - Huy Hiệu Tín Hiệu 4 Cấp (Fintech Signal Pill)

struct MTSignalPill: View {
    let tier: MTSignalTier
    var text: String? = nil
    var showTierName = true
    var onDarkHero = false
    @Environment(\.colorScheme) private var scheme

    private var dark: Bool { onDarkHero || scheme == .dark }
    private var ink: Color { onDarkHero ? tier.heroColor : tier.color }
    private var labelText: String {
        switch (text, showTierName) {
        case (let t?, true) where !t.isEmpty: return "\(tier.symbol) \(t) · \(tier.title)"
        case (let t?, false) where !t.isEmpty: return "\(tier.symbol) \(t)"
        default: return "\(tier.symbol) \(tier.title)"
        }
    }

    var body: some View {
        Text(labelText)
            .font(.system(size: 11.5, weight: .bold, design: .rounded))
            .monospacedDigit()
            .foregroundStyle(ink)
            .lineLimit(1)
            .minimumScaleFactor(0.75)
            .padding(.horizontal, 8.5)
            .padding(.vertical, 4)
            .background(tier.softFill(dark: dark), in: Capsule())
            .overlay { Capsule().strokeBorder(tier.borderStroke(dark: dark), lineWidth: 1) }
            .accessibilityLabel("\(text ?? "") \(tier.title)")
    }
}

// MARK: - Biểu Đồ Xu Hướng Mini (Fintech Area Sparkline)

struct MTSparkline: View {
    let points: [Double]
    var color: Color = Palette.mtBrandPrimary
    var showArea = true
    var lineWidth: CGFloat = 2.2
    var showEndDot = true

    private var sanitized: [Double] {
        let valid = points.filter(\.isFinite)
        if valid.count >= 2 { return valid }
        if let single = valid.first { return [single * 0.92, single] }
        return []
    }

    private func coordinates(in size: CGSize, values: [Double]) -> [CGPoint] {
        guard values.count >= 2, size.width > 4, size.height > 4 else { return [] }
        let minV = values.min() ?? 0
        let maxV = values.max() ?? 1
        let span = max(maxV - minV, max(abs(maxV) * 0.08, 1))
        let padX: CGFloat = showEndDot ? 4 : 1.5
        let padY: CGFloat = 4
        let usableW = max(1, size.width - padX * 2)
        let usableH = max(1, size.height - padY * 2)
        return values.enumerated().map { idx, val in
            let x = padX + usableW * CGFloat(idx) / CGFloat(values.count - 1)
            let norm = (val - minV) / span
            let y = padY + usableH * CGFloat(1.0 - min(1.0, max(0.0, norm)))
            return CGPoint(x: x, y: y)
        }
    }

    var body: some View {
        let vals = sanitized
        GeometryReader { geo in
            let pts = coordinates(in: geo.size, values: vals)
            if pts.count >= 2, let first = pts.first, let last = pts.last {
                ZStack {
                    if showArea {
                        Path { path in
                            path.move(to: CGPoint(x: first.x, y: geo.size.height))
                            for pt in pts { path.addLine(to: pt) }
                            path.addLine(to: CGPoint(x: last.x, y: geo.size.height))
                            path.closeSubpath()
                        }
                        .fill(
                            LinearGradient(
                                colors: [color.opacity(0.32), color.opacity(0.06), .clear],
                                startPoint: .top,
                                endPoint: .bottom
                            )
                        )
                    }
                    Path { path in
                        path.move(to: first)
                        for pt in pts.dropFirst() { path.addLine(to: pt) }
                    }
                    .stroke(color, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round, lineJoin: .round))

                    if showEndDot {
                        Circle()
                            .fill(color.opacity(0.28))
                            .frame(width: 10, height: 10)
                            .position(last)
                        Circle()
                            .fill(color)
                            .frame(width: 5, height: 5)
                            .position(last)
                    }
                }
            }
        }
        .accessibilityHidden(true)
    }
}

// MARK: - Thanh Chọn Khung Thời Gian 1 Chạm Kiểu App Chứng Khoán / Coin

/// Bản 23: thanh kỳ dùng chung ThanhKy (Hôm nay, 7 ngày, Tháng, Khác: Hôm qua, Tháng trước, chọn ngày); bỏ mã 1N, HQ, 7N, 1T, TT.
struct MTTimeframeBar: View {
    @Binding var period: Period
    var body: some View { ThanhKy(period: $period) }
}

// MARK: - Thẻ Portfolio Hero Toàn Công Ty (Chuẩn Revolut / Binance / SSI)

struct MTPortfolioStat: Identifiable {
    let id = UUID()
    let label: String
    let value: String
    var tier: MTSignalTier? = nil
}

struct MTPortfolioHero: View {
    let kicker: String
    var subtitle: String? = nil
    let primaryValue: String
    var growthTier: MTSignalTier? = nil
    var growthText: String? = nil
    var sparkPoints: [Double] = []
    var stats: [MTPortfolioStat] = []
    var onInfo: (() -> Void)? = nil
    @Environment(\.thinking) private var thinking

    /// Bản 23: thẻ xanh (mọi chữ trắng). Nhãn có mắt ẩn số, số lớn, viên tăng/giảm, đường nhỏ, dải chỉ số ở chân thẻ.
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 8) {
                VStack(alignment: .leading, spacing: 4) {
                    TheXanhNhan(text: Self.tenThuong(kicker))
                    if let subtitle, !subtitle.isEmpty {
                        Text(subtitle).coChu(13).foregroundStyle(.white.opacity(0.86)).lineLimit(2).minimumScaleFactor(0.85)
                    }
                }
                Spacer(minLength: 6)
                if let onInfo {
                    Button(action: onInfo) {
                        Ico("info.circle", kieu: .net).coChu(17, .semibold).foregroundStyle(.white)
                            .frame(width: 44, height: 44).contentShape(.circle)
                    }
                    .buttonStyle(.bam).padding(.trailing, -10).padding(.top, -10)
                    .accessibilityLabel("Giải thích cách tính")
                }
            }
            HStack(alignment: .bottom, spacing: 8) {
                TheXanhSo(value: primaryValue, money: false, size: 40)
                    .loadingPlaceholder(thinking)
                Spacer(minLength: 0)
                if sparkPoints.count >= 2 { TheXanhDuong(nay: sparkPoints).frame(width: 120, height: 40).padding(.bottom, 6) }
            }
            if let growthText, !growthText.isEmpty { vien(growthText) }
            if !stats.isEmpty { chan.padding(.top, 6) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .theXanh()
    }

    /// Viên tăng/giảm: trắng trên nền trắng mờ; yếu (dưới ngưỡng) thì nền oBao chữ baoA.
    private func vien(_ t: String) -> some View {
        let yeu = growthTier == .weak
        return Text(t).coChu(13, .bold).monospacedDigit()
            .foregroundStyle(yeu ? Palette.baoA : .white)
            .padding(.horizontal, 10).frame(height: 25)
            .background(yeu ? AnyShapeStyle(Palette.oBao) : AnyShapeStyle(.white.opacity(0.18)), in: .capsule)
            .environment(\.colorScheme, .light)
    }

    private var chan: some View {
        HStack(spacing: 0) {
            ForEach(Array(stats.enumerated()), id: \.element.id) { i, st in
                if i > 0 { Rectangle().fill(.white.opacity(0.22)).frame(width: 1, height: 30) }
                VStack(spacing: 2) {
                    Text(st.label).coChu(12).foregroundStyle(.white.opacity(0.86)).lineLimit(1).minimumScaleFactor(0.75)
                    Group {
                        if st.tier == .weak {
                            Text(st.value).foregroundStyle(Palette.baoA).padding(.horizontal, 7).padding(.vertical, 1)
                                .background(Palette.oBao, in: .capsule).environment(\.colorScheme, .light)
                        } else {
                            Text(st.value).foregroundStyle(.white)
                        }
                    }
                    .coChu(15, .bold, design: .rounded).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
                    .loadingPlaceholder(thinking)
                }
                .frame(maxWidth: .infinity).padding(.horizontal, 4)
                .accessibilityElement(children: .combine)
            }
        }
        .frame(minHeight: 58)
        .background(Color(hex: 0x042813).opacity(0.30))
        .padding(.horizontal, -17).padding(.bottom, -17)
    }

    /// "TỔNG QUAN MARKETING" → "Tổng quan Marketing": nhãn trên thẻ xanh viết thường, giữ chữ viết tắt.
    static func tenThuong(_ s: String) -> String {
        guard s == s.uppercased() else { return s }
        let giu: Set<String> = ["CSKH", "MKT", "POS", "KPI", "SALE", "MEGATECH", "DT", "VĐ"]
        let words = s.split(separator: " ").map(String.init)
        return words.enumerated().map { i, w in
            if giu.contains(w) { return w == "SALE" ? "Sale" : w }
            let l = w.lowercased()
            if i == 0 { return l.prefix(1).uppercased() + l.dropFirst() }
            return w == "MARKETING" ? "Marketing" : l
        }.joined(separator: " ")
    }
}

// MARK: - Thẻ Bộ Phận Chuẩn Fintech Sector Watchlist (Có Viền Màu 4 Cấp + Sparkline)

struct MTSectorCard: View {
    let icon: String
    let deptTint: Color
    let title: String
    var roleTag: String? = nil
    let primaryValue: String
    var tier: MTSignalTier? = nil
    var kpiBadgeText: String? = nil
    var metric1: String
    var metric2: String? = nil
    var sparkPoints: [Double] = []
    var showChevron = true
    @Environment(\.thinking) private var thinking

    private var activeColor: Color { tier?.color ?? deptTint }

    var body: some View {
        HStack(spacing: 0) {
            RoundedRectangle(cornerRadius: 2, style: .continuous)
                .fill(activeColor)
                .frame(width: 4.5)
                .padding(.vertical, 10)
                .padding(.leading, 1.5)

            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .center, spacing: 8) {
                    IconSquare(icon, tint: activeColor, size: 32)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(title)
                            .font(.system(size: 15.5, weight: .bold))
                            .foregroundStyle(Palette.ink)
                            .lineLimit(1)
                        if let roleTag, !roleTag.isEmpty {
                            Text(roleTag)
                                .font(.system(size: 11.5, weight: .medium))
                                .foregroundStyle(Palette.muted)
                                .lineLimit(1)
                        }
                    }
                    Spacer(minLength: 4)
                    if let tier {
                        MTSignalPill(tier: tier, text: kpiBadgeText, showTierName: true)
                    } else if let kpiBadgeText, !kpiBadgeText.isEmpty {
                        Text(kpiBadgeText)
                            .font(.system(size: 11.5, weight: .bold, design: .rounded))
                            .foregroundStyle(Palette.muted)
                            .padding(.horizontal, 8).padding(.vertical, 4)
                            .background(Palette.wash, in: Capsule())
                    }
                    if showChevron {
                        Image(systemName: "chevron.right")
                            .font(.system(size: 11, weight: .bold))
                            .foregroundStyle(Palette.muted)
                    }
                }

                HStack(alignment: .bottom, spacing: 12) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(primaryValue)
                            .font(.system(size: 23, weight: .heavy, design: .rounded))
                            .monospacedDigit()
                            .foregroundStyle(Palette.ink)
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                            .contentTransition(.numericText())
                            .loadingPlaceholder(thinking)

                        HStack(spacing: 6) {
                            Text(metric1)
                                .font(.system(size: 12.5, weight: .semibold))
                                .foregroundStyle(Palette.mtTextSecondary)
                            if let metric2, !metric2.isEmpty {
                                Text("·")
                                    .foregroundStyle(Palette.muted)
                                Text(metric2)
                                    .font(.system(size: 12.5, weight: .medium))
                                    .foregroundStyle(Palette.muted)
                            }
                        }
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                    }
                    Spacer(minLength: 6)
                    if sparkPoints.count >= 2 {
                        MTSparkline(points: sparkPoints, color: activeColor, showArea: true, lineWidth: 2.0, showEndDot: true)
                            .frame(width: 86, height: 32)
                    }
                }
            }
            .padding(.horizontal, 13)
            .padding(.vertical, 13)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardSurface()
        .contentShape(.rect(cornerRadius: MT.rCard))
    }
}

// MARK: - Hàng Đề Mục Đi Sâu Chuẩn Ngân Hàng / Revolut (Progressive Disclosure Row)

struct MTDrilldownRow: View {
    let icon: String
    var tint: Color = Palette.mtBrandPrimary
    let title: String
    let subtitle: String
    var badgeText: String? = nil
    var tier: MTSignalTier? = nil
    var alertCount: Int = 0

    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            IconSquare(icon, tint: tier?.color ?? tint, size: 38)

            VStack(alignment: .leading, spacing: 2.5) {
                Text(title)
                    .font(.system(size: 14.5, weight: .bold))
                    .foregroundStyle(Palette.ink)
                    .fixedSize(horizontal: false, vertical: true)
                Text(subtitle)
                    .font(.system(size: 12, weight: .regular))
                    .foregroundStyle(Palette.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }

            Spacer(minLength: 6)

            if alertCount > 0 {
                Text("\(alertCount)")
                    .font(.system(size: 11.5, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(Color.white)
                    .padding(.horizontal, 7)
                    .padding(.vertical, 3)
                    .background(Palette.badge, in: Capsule())
            } else if let tier {
                MTSignalPill(tier: tier, text: badgeText, showTierName: badgeText == nil)
            } else if let badgeText, !badgeText.isEmpty {
                Text(badgeText)
                    .font(.system(size: 12, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(Palette.mtTextSecondary)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(Palette.wash, in: Capsule())
            }

            Image(systemName: "chevron.right")
                .font(.system(size: 11, weight: .bold))
                .foregroundStyle(Palette.muted)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
        .cardSurface()
        .contentShape(.rect(cornerRadius: MT.rCard))
    }
}

// MARK: - Khối Tiến Độ KPI Tháng Riêng Của Từng Bộ Phận (Đặt Trong Trang Bộ Phận, Không Làm Rối Tổng Quan)

struct MTDeptKpiBanner: View {
    /// "sale" | "cskh" | "mkt"
    let deptKey: String
    let deptTitle: String
    var pos: String = ""
    /// Truyền doanh thu tháng này nếu trang cha đang ở kỳ Tháng này để khỏi tải lại.
    var sharedMonthNet: Double? = nil

    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var targets: [API.Target]?
    @State private var teams: [API.HrTeamItem]?
    @State private var staff: [API.Employee]?
    @State private var fetchedMonthNet: Double?
    @State private var loaded = false

    private var today: String { VNDate.string(.now) }
    private var ym: String { String(today.prefix(7)) }
    private var day: Int { Int(today.suffix(2)) ?? 1 }
    private var daysInMonth: Int { Int(VNDate.monthEnd(ym).suffix(2)) ?? 30 }

    private var effectiveMonthNet: Double? {
        sharedMonthNet ?? fetchedMonthNet
    }

    private var computedKpi: DeptKpi? {
        guard let targets else { return nil }
        if pos.isEmpty {
            guard let teams else { return nil }
            return DeptKpi.build(targets: targets, teams: teams, dept: deptKey, day: day, daysInMonth: daysInMonth)
        }
        guard let staff else { return nil }
        return DeptKpi.people(targets: targets, staff: staff, pos: pos, day: day, daysInMonth: daysInMonth)
    }

    private func fmtMoney(_ v: Double) -> String {
        hideMoney ? "••• tr ₫" : Fmt.shortVnd(v)
    }

    var body: some View {
        Group {
            if let kpi = computedKpi, kpi.goal > 0 {
                let net = effectiveMonthNet ?? 0
                let pct = min(999, max(0, net / kpi.goal * 100))
                let paceRatio = min(1.0, max(0.0, kpi.pace / kpi.goal))
                let tier = MTSignalTier.kpiPace(done: net, pace: kpi.pace) ?? .strong
                let barColor = tier.color

                VStack(alignment: .leading, spacing: 9) {
                    HStack(alignment: .center, spacing: 8) {
                        Ico("target")
                            .font(.system(size: 14, weight: .bold))
                            .foregroundStyle(barColor)
                        Text("Tiến độ KPI tháng \(Fmt.monthLabel(ym)) · \(deptTitle)")
                            .font(.system(size: 13.5, weight: .bold))
                            .foregroundStyle(Palette.ink)
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                        Spacer(minLength: 4)
                        MTSignalPill(tier: tier, text: Fmt.pct0(pct), showTierName: true)
                    }

                    GeometryReader { geo in
                        let w = geo.size.width
                        ZStack(alignment: .leading) {
                            Capsule()
                                .fill(Palette.wash)
                                .frame(height: 9)
                            Capsule()
                                .fill(barColor)
                                .frame(width: max(8, w * CGFloat(min(1.0, net / kpi.goal))), height: 9)
                            if paceRatio > 0.03 && paceRatio < 0.98 {
                                RoundedRectangle(cornerRadius: 1)
                                    .fill(Palette.ink.opacity(0.75))
                                    .frame(width: 2.5, height: 15)
                                    .offset(x: w * CGFloat(paceRatio) - 1.25)
                            }
                        }
                    }
                    .frame(height: 15)

                    HStack {
                        Text("Thực đạt: \(fmtMoney(net)) / \(fmtMoney(kpi.goal))")
                            .font(.system(size: 12, weight: .semibold))
                            .monospacedDigit()
                            .foregroundStyle(Palette.ink)
                        Spacer(minLength: 6)
                        Text("Mốc hôm nay: \(fmtMoney(kpi.pace))")
                            .font(.system(size: 12, weight: .regular))
                            .monospacedDigit()
                            .foregroundStyle(Palette.muted)
                    }
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .cardSurface()
            } else if loaded {
                HStack(spacing: 8) {
                    Ico("target")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(Palette.muted)
                    Text("KPI tháng \(Fmt.monthLabel(ym)) · \(deptTitle): chưa thiết lập chỉ tiêu trên web")
                        .font(.system(size: 12.5, weight: .medium))
                        .foregroundStyle(Palette.muted)
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .cardSurface()
            }
        }
        .task(id: "\(deptKey)|\(ym)|\(pos)|\(sharedMonthNet == nil)") {
            await loadKpi()
        }
    }

    @MainActor private func loadKpi() async {
        let mStart = ym + "-01"
        let endDay = today
        let posIds = pos.isEmpty ? [] : [pos]
        async let tReq: API.Targets? = try? await API.targets(month: ym)
        async let lReq: [API.HrTeamItem]? = try? await HrTeamCache.list()
        let (tRes, lRes) = await (tReq, lReq)
        guard !Task.isCancelled else { return }
        targets = tRes?.items
        teams = lRes

        if !pos.isEmpty {
            if deptKey == "sale" || deptKey == "cskh" {
                staff = try? await API.employees(team: deptKey)
            } else if let all = try? await API.employees(), let lRes {
                let ids = Set(lRes.filter { $0.dept == "mkt" }.flatMap { $0.memberRefs ?? [] }.map(\.id).filter { !$0.isEmpty })
                staff = all.filter { ids.contains($0.id) || DeptProgressCard.mktSuffix($0.name) }
            }
        }

        if sharedMonthNet == nil {
            if deptKey == "mkt" {
                let r = try? await API.mktAnalytics(start: mStart, end: endDay, posIds: posIds, marketerId: nil, teamId: nil, product: nil)
                if !Task.isCancelled { fetchedMonthNet = r?.current.net }
            } else {
                let o = try? await API.overview(start: mStart, end: endDay, posIds: posIds, team: deptKey, compare: "none")
                if !Task.isCancelled { fetchedMonthNet = o?.current.total.closedNet }
            }
        }
        loaded = true
    }
}
