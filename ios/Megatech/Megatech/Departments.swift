import SwiftUI

// Tổng quan 4 bộ phận (anh Vũ 10/10/2026: "trang chủ mở ra sẽ là tổng quan pos, 4 bộ phận của công ty sẽ hiện ra như trên web").
// Giống 4 bảng đầu trang Tổng quan POS trên web (app/overview-sections.tsx, /api/reports/sections): Sale, CSKH, MKT, Vận đơn,
// không chia theo từng POS. Chạm bảng nào mở chi tiết bộ phận đó (bộ phận không còn tab riêng ở thanh dưới).

extension API {
    struct DeptMoney: Decodable { let orders: Double; let net: Double }
    struct DeptShip: Decodable { let orders: Double; let net: Double; let returned: Double; let returnedNet: Double; let rateOrders: Double?; let rateNet: Double? }
    struct Sections: Decodable {
        struct Sale: Decodable { let orders: Double; let net: Double; let created: Double; let closedNow: Double; let rate: Double? }
        struct Cskh: Decodable {
            let orders: Double; let net: Double; let aov: Double?
            /// Tự upsell (đơn không có Marketer); trên máy chủ tên là "self".
            let own: DeptMoney
            let fromMkt: DeptMoney
            enum CodingKeys: String, CodingKey { case orders, net, aov, own = "self", fromMkt }
        }
        struct Mkt: Decodable { let orders: Double; let net: Double; let aov: Double?; let cost: Double?; let created: Double; let closedNow: Double; let rate: Double? }
        /// other: người bán ngoài Sale / CSKH (số lưu trước 09/10 chưa có).
        struct Shipping: Decodable { let total: DeptShip; let sale: DeptShip; let cskh: DeptShip; let other: DeptShip? }
        let sale: Sale; let cskh: Cskh; let mkt: Mkt; let shipping: Shipping
        let definitions: [String: String]?
        let syncedAt: String?
        /// Nhóm đơn của số này (máy chủ trả lại): ghi chú theo số đang hiện, không theo nút vừa bấm khi đang tải.
        let productSegment: String?
        /// Kỳ của số này (máy chủ trả lại) và cách tính Vận đơn ("sent" / "closed", thiếu = cách cũ), xem VdBasis.
        let period: DayRange?
        let sentBasis: String?
    }
    struct DayRange: Decodable {
        let start: String; let end: String
        /// Số ngày trong kỳ (cả hai đầu); nil khi ngày sai dạng.
        var days: Int? {
            guard let a = VNDate.date(start), let b = VNDate.date(end) else { return nil }
            return Int((b.timeIntervalSince(a) / 86400).rounded()) + 1
        }
    }
    static func sections(start: String, end: String, posIds: [String] = [], product: String = "all") async throws -> Sections {
        try await request(sectionsPath(start: start, end: end, posIds: posIds, product: product))
    }
    /// Đường dẫn của sections(); UnlockPrefetch dùng để tải trước đúng request này.
    static func sectionsPath(start: String, end: String, posIds: [String] = [], product: String = "all") -> String {
        "/api/reports/sections?start=\(start)&end=\(end)&posIds=\(posIds.joined(separator: ","))&productSegment=\(product)"
    }

    /// Một dòng của trang Vận đơn (lib/van-don.ts): theo bộ phận người lên đơn (Sale / CSKH), theo người gọi xác nhận, hoặc tổng.
    struct VdLine: Decodable, Identifiable {
        let key: String; let label: String; let team: String?; let dept: String?
        let closed: Double; let closedNet: Double; let confirmed: Double; let waiting: Double; let failed: Double; let cancelledAfter: Double
        let sent: Double; let sentNet: Double; let delivered: Double; let returned: Double; let returnedNet: Double
        let confirmRate: Double?; let failRate: Double?; let returnRate: Double?; let returnRateNet: Double?
        var id: String { key }
    }
    struct VdReason: Decodable, Identifiable { let reason: String; let n: Double; var id: String { reason } }
    struct VanDon: Decodable {
        let sellers: [VanDonSellerRow]?
        let total: VdLine; let sellerDepts: [VdLine]; let confirmers: [VdLine]; let reasons: [VdReason]; let syncedAt: String?
        let period: DayRange?
        let sentBasis: String?
    }
    static func vanDon(start: String, end: String, posIds: [String] = [], hrTeam: String? = nil) async throws -> VanDon {
        try await request(vanDonPath(start: start, end: end, posIds: posIds, hrTeam: hrTeam))
    }
    /// Đường dẫn của vanDon(); UnlockPrefetch dùng để tải trước đúng request này.
    static func vanDonPath(start: String, end: String, posIds: [String] = [], hrTeam: String? = nil) -> String {
        "/api/reports/van-don?start=\(start)&end=\(end)&posIds=\(posIds.joined(separator: ","))" + HrUnit.suffix(hrTeam)
    }
}

/// Cách tính số Vận đơn máy chủ trả về (trường sentBasis của /api/reports/van-don và /api/reports/sections).
/// Anh Vũ 10/10/2026 chọn tính doanh số chuyển đi theo ngày gửi hàng: "sent" = đơn chuyển đi, doanh số chuyển đi, đã nhận, hoàn,
/// tỷ lệ hoàn theo ngày gửi hàng; đơn vào Chờ xác nhận, đã xác nhận, còn chờ, không xác nhận được vẫn theo ngày vào Chờ xác nhận.
/// "closed" hoặc thiếu trường (web chưa có bản mới) = mọi số theo ngày vào Chờ xác nhận, xét trạng thái hiện tại.
enum VdBasis {
    case sent, closed
    init(_ raw: String?) { self = raw == "sent" ? .sent : .closed }
    /// Kỳ từ 14 ngày trở xuống, tính theo ngày gửi hàng: đơn mới gửi chưa kịp hoàn nên tỷ lệ hoàn còn thấp (QA web tổng 10/10/2026:
    /// không so tăng / giảm tỷ lệ hoàn cho kỳ ngắn; app không hiện tăng / giảm tỷ lệ hoàn ở đâu cả). Cách cũ giữ nguyên chữ cũ.
    static func short(_ p: API.DayRange?, _ basis: VdBasis) -> Bool { basis == .sent && (p?.days ?? 99) <= 14 }
    static let shortNote = "Kỳ ngắn: đơn mới gửi chưa kịp hoàn nên tỷ lệ hoàn còn thấp."
}

/// Thẻ số chạm được ở đầu trang Vận đơn (mỗi thẻ mở bảng giải thích số đó, kế hoạch 1.6).
enum VdTile { case sentNet, sent, returned, delivered, failed }

/// 4 bộ phận của công ty, theo thứ tự trên web.
enum CompanyDept: String, CaseIterable, Identifiable, Hashable {
    case sale, cskh, mkt, vandon
    var id: String { rawValue }
    var title: String {
        switch self { case .sale: return "Sale"; case .cskh: return "CSKH"; case .mkt: return "MKT"; case .vandon: return "Vận đơn" }
    }
    /// Tên trang chi tiết khi mở từ bảng.
    var pageTitle: String {
        switch self { case .sale: return "Sale"; case .cskh: return "CSKH"; case .mkt: return "Marketing"; case .vandon: return "Vận đơn" }
    }
    var caption: String {
        switch self {
        case .sale: return "Bộ phận Sale · chốt từ Chờ xác nhận"
        case .cskh: return "Khách cũ và khách MKT đưa về"
        case .mkt: return "Đơn có Marketer · chốt = đã xác nhận"
        case .vandon: return "Đơn vào Chờ xác nhận trong kỳ · trạng thái hiện tại"
        }
    }
    var icon: String {
        switch self { case .sale: return "cart.fill"; case .cskh: return "person.2.wave.2.fill"; case .mkt: return "megaphone.fill"; case .vandon: return "truck.box.fill" }
    }
    var tint: Color {
        switch self { case .sale: return Palette.sale; case .cskh: return Palette.cskh; case .mkt: return Palette.mkt; case .vandon: return Palette.vandon }
    }
    /// Khoá trong "definitions" của /api/reports/sections.
    var definitionKey: String { self == .mkt ? "MKT" : title }
    /// Cách tính Vận đơn do app ghi (web thật còn chữ "đơn chốt" đến khi bản sửa của web lên). Anh Vũ 10/10/2026: Vận đơn không bán
    /// hàng, không chốt đơn; số đơn là "đơn chuyển đi", tiền là "doanh số chuyển đi", không phải doanh thu. Cùng chữ với web:
    /// "đơn vào Chờ xác nhận" (Sale, CSKH đưa sang), "người lên đơn", "giá trị hoàn".
    static func vanDonDefinition(_ basis: VdBasis) -> String {
        switch basis {
        case .sent:
            return "Vận đơn tính riêng, không cộng vào tổng công ty. Đơn chuyển đi = đơn giao cho đơn vị vận chuyển trong kỳ, theo ngày gửi hàng lần đầu (đã gửi, đã nhận, đã thu tiền, hoàn): đơn vào Chờ xác nhận từ kỳ trước mà trong kỳ mới gửi thì tính vào kỳ này. Doanh số chuyển đi = tiền các đơn đó, sau giảm giá, không cộng phí ship, không cộng vào tổng công ty. Đã nhận, hoàn (đang hoàn, hoàn một phần, đã hoàn), giá trị hoàn, tỷ lệ hoàn theo số đơn và theo giá trị tính trên các đơn chuyển đi đó; kỳ ngắn thì tỷ lệ hoàn còn thấp vì đơn mới gửi chưa kịp hoàn. Đơn vào Chờ xác nhận, đã xác nhận, không xác nhận được vẫn theo ngày vào Chờ xác nhận lần đầu."
        case .closed:
            return "Vận đơn tính riêng, không cộng vào tổng công ty. Đơn vào Chờ xác nhận trong kỳ (Sale, CSKH đưa sang, theo ngày vào Chờ xác nhận lần đầu), xét trạng thái hiện tại. Đơn chuyển đi = đã giao cho đơn vị vận chuyển (đã gửi, đã nhận, đã thu tiền, hoàn); doanh số chuyển đi = tiền các đơn đó, sau giảm giá, không cộng phí ship, không cộng vào tổng công ty. Hoàn = đang hoàn, hoàn một phần, đã hoàn; giá trị hoàn = tiền các đơn hoàn. Tỷ lệ hoàn theo số đơn và theo giá trị."
        }
    }
    /// Xem được trang chi tiết của bộ phận (cùng điều kiện với thẻ ở tab Phòng ban).
    func canOpen(_ me: API.Me?) -> Bool {
        guard let me else { return false }
        switch self {
        // Chạm số mở trang đầu của bộ phận (trang tính ra số đó): Sale = So sánh nhân viên, CSKH = Tổng quan CSKH,
        // MKT = trang Marketing (đọc /api/marketing/analytics, cổng mkt-roas như số MKT ở Trang chủ).
        case .sale: return me.canView("compare")
        case .cskh: return me.canView("cskh-overview")
        case .mkt: return me.canView("mkt-roas")
        case .vandon: return me.canView("van-don")
        }
    }
}

/// Bảng đang nằm trong một liên kết (hiện "Xem chi tiết …"); false khi người dùng không mở được trang chi tiết.
private struct BoardLinkedKey: EnvironmentKey { static let defaultValue = true }
extension EnvironmentValues { var boardLinked: Bool { get { self[BoardLinkedKey.self] } set { self[BoardLinkedKey.self] = newValue } } }

/// Màu theo tỷ lệ hoàn thống nhất toàn app (cùng ngưỡng RefundCountBadge & MTRateBadge): <5% tốt, 5–7% cần để ý, ≥7% cao.
func returnTone(_ rate: Double?) -> Color {
    guard let rate else { return .inkSoft }
    return rate >= 7 ? .bad : rate >= 5 ? .warn : .good
}

extension Fmt {
    /// Tên nhóm đơn (bộ lọc Nhóm đơn ở Tổng quan); "all" = rỗng.
    static func productGroup(_ p: String) -> String { p == "gentadox" ? "Gentadox" : p == "skgk" ? "SK + GK" : p == "all" ? "" : p }
}

/// Bảng hiện dần từ dưới lên, lần lượt từng bảng.
struct StaggerIn: ViewModifier {
    let index: Int
    @State private var on = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        content
            .opacity(on || reduce ? 1 : 0)
            .offset(y: on || reduce ? 0 : 18)
            .scaleEffect(on || reduce ? 1 : 0.98, anchor: .top)
            .onAppear {
                guard !on else { return }
                withAnimation(.spring(duration: 0.55, bounce: 0.18).delay(Double(index) * 0.08)) { on = true }
            }
    }
}

// MARK: 4 bảng V3.0 (Fintech Sector Watchlist theo luồng Marketing → Sale → CSKH → Vận đơn)

/// 4 thẻ bộ phận chuẩn Fintech V3.0 (MTSectorCard có viền màu tín hiệu 4 cấp + MTSignalPill + MTSparkline).
struct DeptBoards: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    static let funnelOrder: [CompanyDept] = [.mkt, .sale, .cskh, .vandon]

    let data: API.Sections?
    /// Số Marketing (doanh thu, số về, chi phí mỗi số / đơn) cùng nguồn trang Marketing; nil thì bảng MKT dùng số của data.
    var mkt: API.RoasMetrics? = nil
    var mktRatios = true
    var mktNote: String? = nil
    /// Chuỗi doanh thu theo ngày của MKT (từ mkt.timeline) và toàn công ty (từ overview.current.series) để vẽ sparkline.
    var mktTimeline: [Double] = []
    var companySeries: [Double] = []
    /// Kỳ, POS, nhóm đơn đang xem: trang chi tiết mở đúng kỳ, đúng POS, đúng nhóm đơn.
    var period: Period = .today
    var pos = ""
    var product = "all"
    /// Người dùng: bảng chỉ chạm được khi xem được trang chi tiết của bộ phận đó (như mục Phòng ban).
    var me: API.Me? = nil
    var failed = false

    var body: some View {
        if let d = data {
            VStack(spacing: 11) {
                ForEach(Array(Self.funnelOrder.enumerated()), id: \.element) { i, dept in
                    let canOpen = dept.canOpen(me)
                    VStack(alignment: .leading, spacing: 5) {
                        Group {
                            if canOpen {
                                NavigationLink(value: Route.dept(dept, period: period, pos: pos, product: product)) {
                                    sectorCard(dept, d, showChevron: true)
                                }
                                .buttonStyle(.plain)
                            } else {
                                sectorCard(dept, d, showChevron: false)
                                    .environment(\.boardLinked, false)
                            }
                        }
                        if dept == .mkt, let mktNote {
                            Text(mktNote)
                                .font(.system(size: 11.5, weight: .regular))
                                .foregroundStyle(Palette.muted)
                                .padding(.horizontal, 6)
                        } else if dept == .vandon, let vdNote = Self.vanDonCaveat(d.productSegment ?? product) {
                            Text(vdNote)
                                .font(.system(size: 11.5, weight: .regular))
                                .foregroundStyle(Palette.warn)
                                .padding(.horizontal, 6)
                        }
                    }
                    .modifier(StaggerIn(index: i))
                    .id(dept.rawValue)
                }
            }
        } else if !failed {
            VStack(spacing: 11) {
                ForEach(Self.funnelOrder) { dept in
                    MTSectorCard(
                        icon: dept.icon,
                        deptTint: dept.tint,
                        title: dept.pageTitle,
                        roleTag: "Đang tải dữ liệu bộ phận…",
                        primaryValue: "000,0 tr ₫",
                        tier: nil,
                        kpiBadgeText: "—",
                        metric1: "000 đơn",
                        metric2: "Đang tải",
                        sparkPoints: [],
                        showChevron: false
                    )
                }
            }
            .environment(\.thinking, true)
            .environment(\.boardLinked, false)
            .allowsHitTesting(false)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Đang tải số 4 bộ phận")
        }
    }

    @ViewBuilder private func sectorCard(_ dept: CompanyDept, _ d: API.Sections, showChevron: Bool) -> some View {
        switch dept {
        case .mkt:
            let mktNet = mkt?.net ?? d.mkt.net
            let mktCost = mkt?.cost ?? d.mkt.cost ?? 0
            let mktSparkPoints = mktTimeline.count >= 2 ? mktTimeline : (mktNet > 0 ? companySeries : [])
            MTSectorCard(
                icon: CompanyDept.mkt.icon,
                deptTint: CompanyDept.mkt.tint,
                title: "Marketing",
                roleTag: "Kéo số & tạo phễu",
                primaryValue: hideMoney ? "••• tr ₫" : Fmt.shortVnd(mktNet),
                tier: mktRatios ? MTSignalTier.roas(mkt?.roas) : MTSignalTier.saleClose(d.mkt.rate),
                kpiBadgeText: (mktRatios && mkt?.roas != nil) ? "ROAS \(Fmt.roas(mkt?.roas))" : (d.mkt.rate.map { "XN \(Fmt.pct0($0))" }),
                metric1: "\(Fmt.int(mkt?.phones ?? d.mkt.created)) số về",
                metric2: (mktCost > 0 && mktRatios) ? "CPQC \(hideMoney ? "•••" : Fmt.shortVnd(mktCost))" : "\(Fmt.int(mkt?.closed ?? d.mkt.orders)) đơn XN",
                sparkPoints: mktSparkPoints,
                showChevron: showChevron
            )

        case .sale:
            let saleSparkPoints = d.sale.net > 0 ? companySeries : []
            MTSectorCard(
                icon: CompanyDept.sale.icon,
                deptTint: CompanyDept.sale.tint,
                title: "Sale",
                roleTag: "Chốt đơn khách mới",
                primaryValue: hideMoney ? "••• tr ₫" : Fmt.shortVnd(d.sale.net),
                tier: MTSignalTier.saleClose(d.sale.rate),
                kpiBadgeText: d.sale.rate.map { "Chốt \(Fmt.pct($0))" },
                metric1: "\(Fmt.int(d.sale.orders)) đơn chốt",
                metric2: d.sale.orders > 0 ? "AOV \(hideMoney ? "•••" : Fmt.shortVnd(d.sale.net / d.sale.orders))" : nil,
                sparkPoints: saleSparkPoints,
                showChevron: showChevron
            )

        case .cskh:
            let ownShare: Double? = d.cskh.net > 0 ? d.cskh.own.net / d.cskh.net * 100 : nil
            let cskhSparkPoints = d.cskh.net > 0 ? companySeries : []
            MTSectorCard(
                icon: CompanyDept.cskh.icon,
                deptTint: CompanyDept.cskh.tint,
                title: "CSKH",
                roleTag: "Mua lại & Upsell khách cũ",
                primaryValue: hideMoney ? "••• tr ₫" : Fmt.shortVnd(d.cskh.net),
                tier: MTSignalTier.cskhClose(ownShare),
                kpiBadgeText: ownShare.map { "Tự chăm \(Fmt.pct0($0))" },
                metric1: "\(Fmt.int(d.cskh.orders)) đơn chốt",
                metric2: d.cskh.aov.map { "AOV \(hideMoney ? "•••" : Fmt.shortVnd($0))" },
                sparkPoints: cskhSparkPoints,
                showChevron: showChevron
            )

        case .vandon:
            let vdSparkPoints = d.shipping.total.net > 0 ? companySeries : []
            MTSectorCard(
                icon: CompanyDept.vandon.icon,
                deptTint: CompanyDept.vandon.tint,
                title: "Vận đơn",
                roleTag: "Xác nhận & giao nhận (tính riêng)",
                primaryValue: hideMoney ? "••• tr ₫" : Fmt.shortVnd(d.shipping.total.net),
                tier: MTSignalTier.refund(d.shipping.total.rateOrders),
                kpiBadgeText: d.shipping.total.rateOrders.map { "Hoàn \(Fmt.pct($0))" },
                metric1: "\(Fmt.int(d.shipping.total.orders)) đơn gửi",
                metric2: "Hoàn \(Fmt.int(d.shipping.total.returned)) đơn",
                sparkPoints: vdSparkPoints,
                showChevron: showChevron
            )
        }
    }

    static func vanDonCaveat(_ shown: String) -> String? {
        shown == "all" ? nil : "Số của nhóm \(Fmt.productGroup(shown)). Trang Vận đơn chưa lọc được theo nhóm đơn: mở ra là số của mọi sản phẩm."
    }
}

/// Khung một bảng (khung Gemini 02): tên bảng (và dòng phụ), số lớn bên trái, ghi chú bên phải, các ô chi tiết bên dưới.
/// compactHero: số đặt ở góc phải dòng tên (bảng Vận đơn), không có dòng số lớn.
struct DeptBoard<Tiles: View>: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let dept: CompanyDept
    let heroLabel: String; let hero: String; let heroNote: String
    /// Dòng phụ dưới tên bảng (vd Vận đơn: tính riêng, theo ngày gửi hàng).
    var caption: String? = nil
    var heroMoney: Double? = nil
    var definition: String? = nil
    /// Tên bảng; nil = tên bộ phận.
    var title: String? = nil
    var compactHero = false
    @ViewBuilder let tiles: Tiles
    @Environment(\.thinking) private var thinking
    @Environment(\.boardLinked) private var linked
    private var heroText: some View {
        Group {
            if hideMoney, heroMoney != nil { Text("••• tr ₫") }
            else if let heroMoney { Text(Fmt.shortVnd(heroMoney)) }
            else { Text(hero) }
        }
        .monospacedDigit().foregroundStyle(Palette.ink)
        .lineLimit(1).minimumScaleFactor(0.6).rolling(hero)
        .loadingPlaceholder(thinking)
    }
    private var header: some View {
        HStack(alignment: .top, spacing: 8) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title ?? dept.pageTitle).mtFont(.cardHeader).foregroundStyle(Palette.ink)
                if let caption { Text(caption).mtFont(.caption).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true) }
            }
            Spacer(minLength: 6)
            if compactHero { heroText.mtFont(.cardMetric) }
            if let definition { InfoButton(InfoText(title: dept.title, body: definition)) }
        }
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            header
            if !compactHero {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    heroText.mtFont(.heroNumber)
                    Spacer(minLength: 6)
                    Text(heroNote).mtFont(.caption).fontWeight(.semibold).foregroundStyle(Palette.ink)
                        .multilineTextAlignment(.trailing).lineLimit(2).minimumScaleFactor(0.8)
                        .loadingPlaceholder(thinking)
                }
                .layoutPriority(1)
            }
            tiles
        }
        .padding(MT.cardPad)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardSurface()
        .contentShape(.rect(cornerRadius: MT.rCard))
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(title ?? dept.pageTitle), \(heroLabel) \(hideMoney ? "đã ẩn" : hero), \(heroNote)")
        .accessibilityHint(linked ? "Chạm để xem chi tiết \(dept.pageTitle)" : "")
    }
}

/// Ô gọn trong bảng bộ phận (khung 02): nhãn nhỏ, số, dòng phụ; nền ô xám nhạt.
struct BoardCell<Extra: View>: View {
    let label: String
    var value: String? = nil
    var note: String? = nil
    @ViewBuilder var extra: Extra
    @Environment(\.thinking) private var thinking
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(label).mtFont(.caption).foregroundStyle(Palette.muted).lineLimit(1).minimumScaleFactor(0.75)
            if let value {
                Text(value).mtFont(.body).fontWeight(.bold).foregroundStyle(Palette.ink)
                    .lineLimit(1).minimumScaleFactor(0.6).loadingPlaceholder(thinking)
            }
            extra
            if let note { Text(note).mtFont(.caption).foregroundStyle(Palette.muted).lineLimit(2).minimumScaleFactor(0.8) }
        }
        .padding(10).frame(maxWidth: .infinity, alignment: .topLeading)
        .background(Palette.wash, in: .rect(cornerRadius: MT.rCell))
    }
}
extension BoardCell where Extra == EmptyView {
    init(label: String, value: String?, note: String? = nil) {
        self.label = label; self.value = value; self.note = note; self.extra = EmptyView()
    }
}

/// Ô chi tiết trong bảng: icon + nhãn, số, ghi chú, thanh tỷ lệ (0–100).
struct DeptTile: View {
    let icon: String; let label: String; let value: String
    var note: String? = nil
    var bar: Double? = nil
    var tint: Color = .brand
    @Environment(\.thinking) private var thinking
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 3) {
                MetricIcon(icon, size: 9)
                Text(label).lineLimit(1).minimumScaleFactor(0.75)
            }
            .font(.footnote.weight(.medium)).foregroundStyle(Color.inkSoft)
            Text(value).mtFont(.cardMetric).monospacedDigit().foregroundStyle(Color.ink)
                .lineLimit(1).minimumScaleFactor(0.55).rolling(value)
                .loadingPlaceholder(thinking)
            if let note { Text(note).font(.caption).foregroundStyle(Color.inkSoft).lineLimit(1).minimumScaleFactor(0.75).loadingPlaceholder(thinking) }
            if let bar { Bar(value: bar / 100, tint: tint, height: 4).padding(.top, 3) }
        }
        .frame(maxWidth: .infinity, alignment: .topLeading)
        .tileSurface()
    }
}

struct SaleBoard: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let s: API.Sections.Sale
    var definition: String? = nil
    var body: some View {
        // Khung 02 "Doanh thu · Sale": số lớn, 3 ô Đơn chốt · Tỷ lệ chốt · AOV. AOV = doanh thu ÷ đơn chốt, tính trên app từ số của
        // bảng (máy chủ chưa trả AOV Sale). Badge so kỳ trước: /api/reports/sections chưa trả kỳ trước nên chưa có.
        DeptBoard(dept: .sale, heroLabel: "Doanh thu", hero: Fmt.vnd(s.net), heroNote: "", heroMoney: s.net, definition: definition, title: "Doanh thu · Sale") {
            HStack(alignment: .top, spacing: MT.cellGap) {
                BoardCell(label: "Đơn chốt", value: "\(Fmt.int(s.orders)) đơn", note: "chờ XN + đã XN")
                BoardCell(label: "Tỷ lệ chốt", note: "\(Fmt.int(s.closedNow)) ÷ \(Fmt.int(s.created))") {
                    MTRateBadge(rate: s.rate, kind: .saleClose)
                }
                BoardCell(label: "AOV", value: s.orders > 0 ? (hideMoney ? "•••" : Fmt.shortVnd(s.net / s.orders)) : "—", note: "doanh thu ÷ đơn chốt")
            }
        }
    }
}

struct CskhBoard: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let c: API.Sections.Cskh
    var definition: String? = nil
    var body: some View {
        // Khung 02 "CSKH": số lớn, "N đơn chốt · AOV" bên phải, dòng Tự upsell / Từ MKT.
        let aovText = hideMoney ? "•••" : Fmt.shortVnd(c.aov)
        DeptBoard(dept: .cskh, heroLabel: "Doanh thu", hero: Fmt.vnd(c.net), heroNote: "\(Fmt.int(c.orders)) đơn chốt · AOV \(aovText)", heroMoney: c.net, definition: definition) {
            HStack(alignment: .top, spacing: MT.cellGap) {
                BoardCell(label: "Tự upsell", value: "\(Fmt.int(c.own.orders)) đơn · \(hideMoney ? "•••" : Fmt.shortVnd(c.own.net))")
                BoardCell(label: "Từ MKT", value: "\(Fmt.int(c.fromMkt.orders)) đơn · \(hideMoney ? "•••" : Fmt.shortVnd(c.fromMkt.net))")
            }
        }
    }
}

/// Doanh thu MKT riêng (anh Vũ 10/10/2026: "phải tách doanh thu của 3 cái ra") cùng số về, chi phí quảng cáo, chi phí mỗi số / đơn.
/// a: số cùng nguồn trang Marketing (/api/marketing/analytics); nil khi lọc nhóm đơn (nguồn đó không lọc được) hoặc không tải được,
/// lúc đó bảng dùng số của /api/reports/sections.
struct MktBoard: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let m: API.Sections.Mkt
    var a: API.RoasMetrics? = nil
    /// false khi đang xem một số POS: chi phí quảng cáo là của mọi POS nên không chia cho số về / đơn, không tính ROAS.
    var ratios = true
    /// Ghi chú phạm vi (ví dụ MKT chưa lọc theo nhóm đơn).
    var caveat: String? = nil
    var definition: String? = nil
    private func maskVnd(_ v: Double?) -> String {
        guard let v else { return "—" }
        return hideMoney ? "•••" : Fmt.shortVnd(v)
    }
    var body: some View {
        // Khung 02 "Marketing": số lớn, "N đơn đã xác nhận" bên phải, lưới 2×2, dòng số về.
        if let a {
            DeptBoard(dept: .mkt, heroLabel: "Doanh thu", hero: Fmt.vnd(a.net), heroNote: "\(Fmt.int(a.closed)) đơn đã xác nhận", heroMoney: a.net, definition: definition) {
                Grid(horizontalSpacing: MT.cellGap, verticalSpacing: MT.cellGap) {
                    GridRow {
                        BoardCell(label: "ROAS", value: ratios ? Fmt.roas(a.roas) : "—", note: ratios ? nil : "chi phí không chia POS")
                        BoardCell(label: "Chi phí QC", value: a.cost > 0 ? maskVnd(a.cost) : "—", note: a.cost > 0 ? (ratios ? nil : "của mọi POS") : "chưa có số liệu")
                    }
                    GridRow {
                        BoardCell(label: "Chi phí / số", value: ratios ? maskVnd(a.costPerLead) : "—", note: ratios ? nil : "chi phí không chia POS")
                        BoardCell(label: "Chi phí / đơn chốt", value: ratios ? maskVnd(a.costPerClosed) : "—", note: ratios ? nil : "chi phí không chia POS")
                    }
                }
                HStack {
                    Text("Số về MKT:").foregroundStyle(Palette.muted)
                    Spacer(minLength: 6)
                    Text("\(Fmt.int(a.phones)) số · \(Fmt.int(a.orders)) đơn lên").fontWeight(.semibold).foregroundStyle(Palette.ink)
                }
                .mtFont(.caption).padding(10).background(Palette.wash, in: .rect(cornerRadius: MT.rCell))
                if let caveat { Text(caveat).font(.caption).foregroundStyle(Color.inkSoft).fixedSize(horizontal: false, vertical: true) }
            }
        } else {
            DeptBoard(dept: .mkt, heroLabel: "Doanh thu", hero: Fmt.vnd(m.net), heroNote: "\(Fmt.int(m.orders)) đơn đã xác nhận", heroMoney: m.net, definition: definition) {
                Grid(horizontalSpacing: MT.cellGap, verticalSpacing: MT.cellGap) {
                    GridRow {
                        BoardCell(label: "Đơn lên", value: Fmt.int(m.created), note: "đơn MKT tạo trong kỳ")
                        BoardCell(label: "Tỷ lệ chốt", value: Fmt.pct(m.rate), note: "\(Fmt.int(m.closedNow)) ÷ \(Fmt.int(m.created)) đơn lên")
                    }
                    GridRow {
                        BoardCell(label: "Chi phí QC", value: maskVnd(m.cost), note: m.cost == nil ? "chưa có số liệu" : ratios ? "mọi nhóm đơn" : "mọi POS, mọi nhóm đơn")
                        // Không tự chia chi phí cho đơn trong app (chi phí mọi sản phẩm, đơn đã lọc nhóm): giữ AOV của máy chủ.
                        BoardCell(label: "AOV", value: maskVnd(m.aov), note: "doanh thu ÷ đơn XN")
                    }
                }
            }
        }
    }
}

struct VanDonBoard: View {
    let s: API.Sections.Shipping
    var basis: VdBasis = .closed
    /// Kỳ ≤ 14 ngày: ghi tỷ lệ hoàn còn thấp.
    var short = false
    var caveat: String? = nil
    var body: some View {
        let total = s.total
        // Vận đơn không bán hàng, không chốt đơn (anh Vũ 10/10/2026): "đơn chuyển đi", "doanh số chuyển đi", không phải doanh thu.
        // Mọi số trên bảng (chuyển đi, hoàn) theo ngày gửi hàng khi máy chủ báo sentBasis "sent".
        // Khung 02 "Vận đơn": tên, "Tính riêng…", doanh số chuyển đi ở góc phải, bảng có cột đầu cố định.
        DeptBoard(dept: .vandon, heroLabel: "Doanh số chuyển đi", hero: Fmt.vnd(total.net),
                  heroNote: "\(Fmt.int(total.orders)) đơn chuyển đi · hoàn \(Fmt.pct(total.rateOrders))",
                  caption: "Tính riêng, không cộng vào tổng công ty" + (basis == .sent ? " · theo ngày gửi hàng" : ""),
                  heroMoney: total.net, definition: CompanyDept.vanDonDefinition(basis), compactHero: true) {
            ShipTable(rows: shipRows)
            if short { Text(VdBasis.shortNote).font(.footnote).foregroundStyle(Color.inkSoft).fixedSize(horizontal: false, vertical: true) }
            if let caveat { Text(caveat).font(.footnote).foregroundStyle(Color.warn).fixedSize(horizontal: false, vertical: true) }
        }
    }
    private var shipRows: [(String, API.DeptShip)] {
        var r: [(String, API.DeptShip)] = [("Sale", s.sale), ("CSKH", s.cskh)]
        if let o = s.other, o.orders > 0 { r.append(("Khác", o)) }
        r.append(("Tổng", s.total))
        return r
    }
}

/// Bảng đơn chuyển đi / hoàn theo bộ phận người lên đơn: số đơn kèm tiền bên dưới, % hoàn theo đơn và theo giá trị.
struct ShipTable: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let rows: [(String, API.DeptShip)]
    var firstHeader = "Bộ phận"
    var firstWidth: CGFloat = 84
    @State private var moreColumns = false
    private struct EndKey: PreferenceKey {
        static var defaultValue: CGFloat = 0
        static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            grid
            Text("Số lớn: số đơn · số nhỏ: doanh số chuyển đi, giá trị hoàn").font(.caption).foregroundStyle(Color.inkSoft).lineLimit(1).minimumScaleFactor(0.8)
        }
    }
    private var grid: some View {
        HStack(alignment: .top, spacing: 0) {
            VStack(alignment: .leading, spacing: 0) {
                Text(firstHeader).font(.caption2.weight(.bold)).frame(height: 44)
                ForEach(Array(rows.enumerated()), id: \.offset) { _, item in
                    let label = item.0
                    Text(label)
                        .font(.footnote.weight(label == "Tổng" ? .bold : .semibold))
                        .lineLimit(2)
                        .minimumScaleFactor(0.8)
                        .frame(height: 56, alignment: .leading)
                }
            }.frame(width: firstWidth, alignment: .leading).background(Palette.card)
            GeometryReader { viewport in
                ScrollView(.horizontal, showsIndicators: true) {
                    Grid(alignment: .trailing, horizontalSpacing: 16, verticalSpacing: 0) {
                        GridRow {
                            Text("Chuyển đi")
                            Text("Hoàn")
                            Text("% hoàn đơn · giá trị")
                        }.frame(height: 44)
                        .font(.caption2.weight(.bold)).foregroundStyle(Palette.muted)
                        ForEach(Array(rows.enumerated()), id: \.offset) { _, item in
                            let label = item.0
                            let r = item.1
                            let bold = label == "Tổng"
                            GridRow {
                                VStack(alignment: .trailing, spacing: 0) {
                                    Text(Fmt.int(r.orders)).font(.footnote.weight(bold ? .bold : .semibold)).monospacedDigit().foregroundStyle(Color.ink)
                                    Text(hideMoney ? "•••" : Fmt.shortVnd(r.net)).font(.caption2).foregroundStyle(Color.inkSoft)
                                }
                                VStack(alignment: .trailing, spacing: 0) {
                                    Text(Fmt.int(r.returned)).font(.footnote.weight(bold ? .bold : .semibold)).monospacedDigit().foregroundStyle(Color.ink)
                                    Text(hideMoney ? "•••" : Fmt.shortVnd(r.returnedNet)).font(.caption2).foregroundStyle(Color.inkSoft)
                                }
                                HStack(spacing: 4) {
                                    MTRateBadge(rate: r.rateOrders, kind: .refund)
                                    Text("·").foregroundStyle(Color.inkSoft)
                                    MTRateBadge(rate: r.rateNet, kind: .refund)
                                }
                                .font(.footnote.weight(.semibold)).monospacedDigit()
                            }.frame(height: 56)
                        }
                    }
                    .padding(.trailing, 24)
                    .background {
                        GeometryReader { content in Color.clear.preference(key: EndKey.self, value: content.frame(in: .named("ship-table")).maxX) }
                    }
                }.coordinateSpace(name: "ship-table")
                .onPreferenceChange(EndKey.self) { moreColumns = $0 > viewport.size.width + 1 }
                .overlay(alignment: .trailing) {
                    if moreColumns {
                        LinearGradient(colors: [.clear, Palette.card], startPoint: .leading, endPoint: .trailing)
                        .frame(width: 24).allowsHitTesting(false)
                    }
                }
            }.frame(height: CGFloat(rows.count * 56 + 44))
        }
    }
}

// MARK: Trang chi tiết bộ phận

/// Nút trong trang xin cuộn tới một khối có .id (ví dụ "Xếp hạng marketer / team ›" ở Marketing, khung 12A).
@Observable final class PageScroll {
    static let shared = PageScroll()
    var target = ""
    var tick = 0
    func go(_ id: String) { target = id; tick += 1 }
}

/// Khung trang chi tiết mở từ bảng: thanh điều hướng xanh, nội dung cuộn trên nền kem (như trang gốc của tab cũ).
/// Kéo để làm mới: mọi khối bên trong có pullToReload tải lại cùng lúc (không chạy việc kéo làm mới của trang bên dưới).
struct DeptPage<Content: View>: View {
    let title: String
    /// Chữ breadcrumb; nil = theo tab đang mở.
    var parent: String? = nil
    @ViewBuilder let content: Content
    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: MT.cardGap) {
                    ChildHeader(title: title, parent: parent)
                    content
                }.padding(.horizontal, MT.gutter).padding(.top, 8).padding(.bottom, 24)
            }
                .refreshHost(outer: nil)
                .background(Color.cream)
                .navigationTitle(title).navigationBarTitleDisplayMode(.inline).brandNav()
                .childChrome()
                .onChange(of: PageScroll.shared.tick) { _, _ in
                    withAnimation { proxy.scrollTo(PageScroll.shared.target, anchor: .top) }
                }
                #if DEBUG
                .onChange(of: DebugTap.shared.tick) { _, _ in
                    let target = DebugTap.shared.target
                    guard target.hasPrefix("cuon:") else { return }
                    withAnimation { proxy.scrollTo(String(target.dropFirst(5)), anchor: .top) }
                }
                #endif
        }
    }
}

struct DeptDestination: View {
    let dept: CompanyDept
    var period: Period? = nil
    var pos = ""
    var product = "all"
    var page = ""
    var body: some View {
        // Mở từ Phòng ban, lối tắt (không mang kỳ): theo kỳ, POS, nhóm đơn chung (AppNav, nhớ giữa các lần mở app; kế hoạch 1.4).
        // Mở từ một bảng (Tổng quan, Trang chủ): đúng kỳ, POS, nhóm đơn của bảng đó.
        let p = period ?? NavMemory.period
        let ps = period == nil ? NavMemory.pos : pos
        let pr = period == nil ? NavMemory.product : product
        switch dept {
        // Khung 09A1 "Từng nhân viên": bảng đầy đủ, breadcrumb "‹ Sale".
        case .sale where page == "staff":
            DeptPage(title: "Từng nhân viên", parent: "Sale") { CompareView(team: "sale", embedded: true, period: p, pos: ps, product: pr, mode: .table) }
        case .sale: DeptPage(title: dept.pageTitle) { SaleContent(initial: page, period: p, pos: ps, product: pr) }
        case .cskh: DeptPage(title: dept.pageTitle) { CskhContent(initial: page, period: p, pos: ps, product: pr) }
        case .mkt: DeptPage(title: dept.pageTitle) {
            HrTeamNotice(applies: false, deptLabel: "Tất cả")
            MarketingView(period: p, pos: ps)
        }
        case .vandon: VanDonView(period: p, pos: ps)
        }
    }
}

/// Sale: Nhân viên, Data, Đơn hàng, Trong ca (trước là tab Sale).
struct SaleContent: View {
    @Environment(AuthModel.self) private var auth
    @State private var page: String
    /// Kỳ, POS, nhóm đơn của bảng Sale vừa bấm (trang Nhân viên mở đúng kỳ, đúng POS, đúng nhóm đơn).
    private let period: Period?
    private let pos: String
    private let product: String
    init(initial: String = "", period: Period? = nil, pos: String = "", product: String = "all") {
        _page = State(initialValue: initial.isEmpty ? "compare" : initial)
        self.period = period; self.pos = pos; self.product = product
    }
    private var pages: [WebPage] { SALE_PAGES.filter { auth.me?.canView($0.id) ?? false } }
    var body: some View {
        let switcher = MTSegmentedControl(selection: $page, options: pages.map { ($0.id, $0.title) })
        Group {
            switch page {
            case "shift", "batches", "pipeline":
                switcher
                if HrUnit.notice(for: page) { HrTeamNotice(applies: false, deptLabel: "Sale") }
                if page == "shift" { ShiftView() }
                else if page == "batches" { BatchesView(embedded: true) }
                else { PipelineView(embedded: true) }
            default:
                // Khung 08A: pill lọc rồi segmented ngay dưới (CompareView chèn qua header).
                CompareView(team: "sale", embedded: true, period: period, pos: pos, product: product, mode: .summary, header: AnyView(switcher))
            }
        }
        .onAppear { if !pages.contains(where: { $0.id == page }), let f = pages.first { page = f.id } }
    }
}

/// CSKH: vào là thấy doanh thu và tiến độ KPI trước (03/10/2026); cuộc gọi, khách… là trang con kế bên (trước là tab CSKH).
struct CskhContent: View {
    @Environment(AuthModel.self) private var auth
    @State private var page: String
    /// Kỳ, POS, nhóm đơn của bảng CSKH vừa bấm (Tổng quan CSKH mở đúng kỳ, đúng POS, đúng nhóm đơn).
    private let period: Period?
    private let pos: String
    private let product: String
    init(initial: String = "", period: Period? = nil, pos: String = "", product: String = "all") {
        _page = State(initialValue: initial.isEmpty ? "cskh-overview" : initial)
        self.period = period; self.pos = pos; self.product = product
    }
    private var pages: [WebPage] { CSKH_PAGES.filter { auth.me?.canView($0.id) ?? false } }
    var body: some View {
        Group {
            SubNav(selection: $page, pages: pages)
            if HrUnit.notice(for: page) { HrTeamNotice(applies: false, deptLabel: "CSKH") }
            switch page {
            case "care": CareView(embedded: true)
            case "repurchase": RepurchaseView(embedded: true)
            case "dormant": DormantView(embedded: true)
            case "cskh-kpi": KpiView(embedded: true)
            case "calls": CallsView(embedded: true)
            default: CskhOverviewView(embedded: true, period: period, pos: pos, product: product)
            }
        }
        .onAppear { if !pages.contains(where: { $0.id == page }), let f = pages.first { page = f.id } }
    }
}

// MARK: Vận đơn

/// Trang Vận đơn V3.0 (Progressive Disclosure chuẩn Revolut / Ngân hàng):
/// Tầng 1 chỉ hiển thị: ScopeFilterPill + MTTimeframeBar, MTPortfolioHero Vận đơn, thẻ so sánh nhanh Sale vs CSKH (4 cấp màu),
/// và danh mục 4 đề mục MTDrilldownRow gọn sạch mở bảng chuyên sâu / tra cứu danh sách vận đơn.
struct VanDonView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    private enum Column: String, CaseIterable, Identifiable {
        case dept = "Bộ phận", waiting = "Vào chờ XN", sent = "Đơn chuyển đi", net = "Doanh số chuyển đi", returned = "Hoàn", returnedNet = "Giá trị hoàn", rate = "% hoàn đơn", rateNet = "% hoàn giá trị"
        var id: String { rawValue }
    }
    private enum VdSection: String, Identifiable {
        case confirmers, sellers, reasons
        var id: String { rawValue }
        var sheetTitle: String {
            switch self {
            case .confirmers: return "Người gọi xác nhận đơn"
            case .sellers: return "Đối soát hoàn Bộ phận & NV"
            case .reasons: return "Lý do chưa xác nhận được"
            }
        }
    }
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var teamError: String?
    @State private var generation = UUID()
    private var applied: HrUnit? { HrUnit.applies(nav?.hrUnit, to: "all") }
    private var loadKey: String { "\(period.key)|\(pos)|\(applied?.id ?? "")" }
    @State private var period: Period
    @State private var pos: String
    @State private var data: API.VanDon?
    @State private var error: String?
    @State private var loading = false
    /// Kỳ|POS của số đang hiện: tải kỳ mới lỗi thì bỏ số cũ, không để số kỳ trước nằm dưới tên kỳ mới.
    @State private var dataKey = ""
    /// Phạm vi (kỳ, ngày, POS) của số đang hiện, ghi trong bảng giải thích một thẻ số.
    @State private var dataScope = ""
    /// Bảng giải thích thẻ số vừa chạm.
    @State private var explain: MetricExplain?
    /// Đề mục chuyên sâu đang mở (Progressive Disclosure sheet).
    @State private var activeSection: VdSection?
    @Environment(AuthModel.self) private var auth: AuthModel?
    /// Tài khoản chỉ được xem một số POS: phạm vi ghi "N POS được cấp" thay cho "Tất cả POS" (như ScopeLine).
    private var granted: Int {
        guard let me = auth?.me, me.role != "owner" else { return 0 }
        return me.posIds?.count ?? 0
    }
    init(period: Period = .today, pos: String = "") {
        _period = State(initialValue: period)
        _pos = State(initialValue: pos)
    }

    private var vdOrdersQuery: OrderQuery {
        let r = period.range
        let ids = pos.isEmpty ? [] : [pos]
        return OrderQuery(start: r.0, end: r.1, posIds: ids, group: "closed", basis: "confirmed", title: "Danh sách Vận đơn")
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: MT.cardGap) {
                ChildHeader(title: "Vận đơn")
                VStack(alignment: .leading, spacing: 8) {
                    ScopeFilterPill(period: $period, pos: $pos, team: true)
                    MTTimeframeBar(period: $period)
                }
                HrTeamNotice(applies: applied != nil, deptLabel: "Tất cả")
                if let teamError { HrTeamErrorView(message: teamError) { nav?.hrUnit = nil } }
                else if let error, data == nil { StateView(error: error) { await load() } }
                else if let error, data != nil { StateView(error: error, compact: true) { await load() } }
                if let d = data {
                    let basis = VdBasis(d.sentBasis)
                    let short = VdBasis.short(d.period, basis)

                    vdHero(d, basis, short: short)
                    deptReturnComparisonCard(d, basis, short: short)
                    drilldownMenu(d)

                    if let at = d.syncedAt {
                        Text("Số Pancake · đồng bộ \(Fmt.dateTime(at))")
                            .mtFont(.caption)
                            .foregroundStyle(Color.inkSoft)
                    }
                } else if error == nil {
                    SkeletonGrid(tiles: 4)
                }
            }
            .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 24)
        }
        .background(Color.cream)
        .environment(\.thinking, loading && data != nil)
        .navigationTitle("Vận đơn").navigationBarTitleDisplayMode(.inline).brandNav()
        .childChrome()
        .refreshable { await load() }
        .task(id: loadKey) { await load() }
        .sheet(item: $explain) { m in
            MTFilterSheet(title: m.title, existingNavigation: true) { ExplainSheet(m: m) { _ in } }
        }
        .sheet(item: $activeSection) { section in
            MTFilterSheet(title: section.sheetTitle) {
                if let d = data {
                    let basis = VdBasis(d.sentBasis)
                    VStack(alignment: .leading, spacing: MT.cardGap) {
                        switch section {
                        case .confirmers:
                            confirmersSheetContent(d, basis)
                        case .sellers:
                            byDept(d, basis)
                            sellers(d)
                        case .reasons:
                            reasonsSheetContent(d, basis)
                        }
                    }
                }
            }
        }
        #if DEBUG
        .onChange(of: DebugTap.shared.tick) { _, _ in
            // Lượt tự xem MEGATECH_TOUR=chamso "chạm" thẻ Đơn chuyển đi (máy ảo không chạm được), rồi đóng bảng giải thích.
            switch DebugTap.shared.target {
            case "van-don":
                if let d = data {
                    let b = VdBasis(d.sentBasis)
                    explain = Self.vdExplain(.sent, d.total, b, short: VdBasis.short(d.period, b), scope: dataScope, hideMoney: hideMoney)
                }
            case "dong":
                explain = nil
                activeSection = nil
            default: break
            }
        }
        #endif
    }

    // MARK: Tầng 1 — Hero Tổng Quan Vận Đơn

    private func vdHero(_ d: API.VanDon, _ basis: VdBasis, short: Bool) -> some View {
        let t = d.total
        let refundTier = MTSignalTier.refund(t.returnRate)
        let deliveryRate: Double? = t.sent > 0 ? t.delivered / t.sent * 100 : nil
        let stats: [MTPortfolioStat] = [
            MTPortfolioStat(label: "Đơn đã gửi", value: Fmt.int(t.sent)),
            MTPortfolioStat(label: "Đã giao nhận", value: Fmt.int(t.delivered), tier: MTSignalTier.deliverySuccess(deliveryRate)),
            MTPortfolioStat(label: "Chờ xác nhận", value: Fmt.int(t.waiting)),
        ]
        return MTPortfolioHero(
            kicker: "TỔNG QUAN VẬN ĐƠN · TÍNH RIÊNG",
            subtitle: dataScope + (basis == .sent ? " · Theo ngày gửi hàng" : ""),
            primaryValue: hideMoney ? "••• tr ₫" : Fmt.shortVnd(t.sentNet),
            growthTier: refundTier,
            growthText: t.returnRate.map { "Hoàn \(Fmt.pct($0))" },
            sparkPoints: [],
            stats: stats,
            onInfo: {
                explain = Self.vdExplain(.sentNet, t, basis, short: short, scope: dataScope, hideMoney: hideMoney)
            }
        )
    }

    // MARK: Tầng 1 — Thẻ So Sánh Hoàn Sale vs CSKH (2 Thanh Gọn + Huy Hiệu 4 Cấp)

    @ViewBuilder private func deptReturnComparisonCard(_ d: API.VanDon, _ basis: VdBasis, short: Bool) -> some View {
        let rows = d.sellerDepts.filter { $0.label == "Sale" || $0.label == "CSKH" || $0.sent > 0 }
        if !rows.isEmpty {
            let maxSent = max(1, rows.map(\.sentNet).max() ?? 1)
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .center) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Đối soát hoàn Sale & CSKH")
                            .font(.system(size: 15, weight: .bold))
                            .foregroundStyle(Palette.ink)
                        Text(basis == .sent ? "Đơn gửi & tỷ lệ hoàn theo ngày gửi hàng" : "Theo ngày vào Chờ xác nhận")
                            .font(.system(size: 12, weight: .regular))
                            .foregroundStyle(Palette.muted)
                    }
                    Spacer(minLength: 6)
                    Button {
                        explain = Self.vdExplain(.returned, d.total, basis, short: short, scope: dataScope, hideMoney: hideMoney)
                    } label: {
                        Image(systemName: "info.circle")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(Palette.muted)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Giải thích tỷ lệ hoàn")
                }

                VStack(spacing: 11) {
                    ForEach(rows) { row in
                        let tier = MTSignalTier.refund(row.returnRate) ?? .strong
                        let deptTint: Color = row.label == "Sale" ? Palette.sale : row.label == "CSKH" ? Palette.cskh : Palette.mtRolePurpleInk
                        let ratio = min(1.0, max(0.06, row.sentNet / maxSent))

                        VStack(alignment: .leading, spacing: 6) {
                            HStack(alignment: .center, spacing: 6) {
                                Circle()
                                    .fill(deptTint)
                                    .frame(width: 8, height: 8)
                                Text(row.label)
                                    .font(.system(size: 14, weight: .bold))
                                    .foregroundStyle(Palette.ink)
                                Text("· \(Fmt.int(row.sent)) gửi · hoàn \(Fmt.int(row.returned))")
                                    .font(.system(size: 12, weight: .medium))
                                    .foregroundStyle(Palette.muted)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.75)
                                Spacer(minLength: 4)
                                if let r = row.returnRate, r.isFinite {
                                    MTSignalPill(tier: tier, text: "Hoàn \(Fmt.pct(r))", showTierName: true)
                                } else {
                                    Text("—")
                                        .font(.system(size: 11.5, weight: .bold))
                                        .foregroundStyle(Palette.muted)
                                }
                            }

                            GeometryReader { geo in
                                ZStack(alignment: .leading) {
                                    Capsule()
                                        .fill(Palette.wash)
                                        .frame(height: 8)
                                    Capsule()
                                        .fill(tier.color)
                                        .frame(width: geo.size.width * CGFloat(ratio), height: 8)
                                }
                            }
                            .frame(height: 8)

                            HStack {
                                Text("Gửi đi: \(hideMoney ? "•••" : Fmt.shortVnd(row.sentNet))")
                                    .monospacedDigit()
                                Spacer(minLength: 6)
                                Text("Giá trị hoàn: \(hideMoney ? "•••" : Fmt.shortVnd(row.returnedNet)) (\(Fmt.pct(row.returnRateNet)))")
                                    .monospacedDigit()
                            }
                            .font(.system(size: 11.5, weight: .medium))
                            .foregroundStyle(Palette.muted)
                            .lineLimit(1)
                            .minimumScaleFactor(0.75)
                        }
                        .padding(11)
                        .background(Palette.wash.opacity(0.65), in: RoundedRectangle(cornerRadius: MT.rCell, style: .continuous))
                    }
                }

                if short {
                    Label(VdBasis.shortNote, systemImage: "info.circle")
                        .font(.system(size: 12, weight: .regular))
                        .foregroundStyle(Palette.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(MT.cardPad)
            .frame(maxWidth: .infinity, alignment: .leading)
            .cardSurface()
        }
    }

    // MARK: Tầng 1 — Danh Mục Đi Sâu 4 Đề Mục (MTDrilldownRow)

    private func drilldownMenu(_ d: API.VanDon) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("PHÂN TÍCH & TRA CỨU CHUYÊN SÂU")
                .font(.system(size: 12, weight: .heavy))
                .tracking(0.5)
                .foregroundStyle(Palette.muted)
                .padding(.top, 2)

            Button { activeSection = .confirmers } label: {
                MTDrilldownRow(
                    icon: "headphones",
                    tint: CompanyDept.vandon.tint,
                    title: "Năng suất Người gọi xác nhận đơn",
                    subtitle: "So sánh số đơn đã gọi, tốc độ xác nhận và tỷ lệ hoàn của \(d.confirmers.count) nhân sự Vận đơn",
                    badgeText: d.total.confirmRate.map { "XN \(Fmt.pct0($0))" } ?? "\(d.confirmers.count) NV"
                )
            }
            .buttonStyle(.plain)

            Button { activeSection = .sellers } label: {
                MTDrilldownRow(
                    icon: "person.2.badge.gearshape.fill",
                    tint: Palette.sale,
                    title: "Đối soát hoàn theo Bộ phận & Người lên đơn",
                    subtitle: "Chi tiết đơn chuyển đi và tỷ lệ hoàn theo từng nhân viên Sale / CSKH",
                    badgeText: d.total.returnRate.map { "Hoàn \(Fmt.pct($0))" },
                    tier: MTSignalTier.refund(d.total.returnRate)
                )
            }
            .buttonStyle(.plain)

            Button { activeSection = .reasons } label: {
                MTDrilldownRow(
                    icon: "phone.down.waves.left.and.right",
                    tint: Palette.bad,
                    title: "Lý do chưa xác nhận được đơn",
                    subtitle: "Phân tích \(Fmt.int(d.total.failed)) đơn không xác nhận được (không nghe máy, hẹn gọi lại, sai số…)",
                    badgeText: d.total.failRate.map { Fmt.pct($0) } ?? "\(Fmt.int(d.total.failed)) đơn",
                    alertCount: Int(d.total.failed)
                )
            }
            .buttonStyle(.plain)

            NavigationLink(value: Route.orders(vdOrdersQuery)) {
                MTDrilldownRow(
                    icon: "doc.text.magnifyingglass",
                    tint: Palette.info,
                    title: "Tra cứu Danh sách Vận đơn & Giờ xác nhận",
                    subtitle: "Xem từng đơn hàng, ai lên đơn, ai gọi xác nhận và thời điểm chốt",
                    badgeText: "\(Fmt.int(d.total.closed)) đơn"
                )
            }
            .buttonStyle(.plain)
        }
    }

    // MARK: Tầng 2 — Nội Dung Các Bảng Chuyên Sâu Trong Sheet

    @ViewBuilder private func confirmersSheetContent(_ d: API.VanDon, _ basis: VdBasis) -> some View {
        let team = d.confirmers.filter { $0.dept == "Vận đơn" }
        let list = team.isEmpty ? d.confirmers : team
        if list.isEmpty {
            StateView(empty: "Chưa có dữ liệu người gọi xác nhận trong kỳ này.", compact: true)
        } else {
            let shipRows: [(String, API.DeptShip)] = list.map { r in
                (
                    r.label,
                    API.DeptShip(
                        orders: r.sent,
                        net: r.sentNet,
                        returned: r.returned,
                        returnedNet: r.returnedNet,
                        rateOrders: r.returnRate,
                        rateNet: r.returnRateNet
                    )
                )
            } + [(
                "Tổng",
                API.DeptShip(
                    orders: d.total.sent,
                    net: d.total.sentNet,
                    returned: d.total.returned,
                    returnedNet: d.total.returnedNet,
                    rateOrders: d.total.returnRate,
                    rateNet: d.total.returnRateNet
                )
            )]

            Panel {
                Text("Đối soát chuyển đi & hoàn theo nhân sự VĐ").mtFont(.cardHeader)
                ShipTable(rows: shipRows, firstHeader: "Nhân sự VĐ", firstWidth: 116)
            }

            confirmers(d, basis)
        }
    }

    @ViewBuilder private func reasonsSheetContent(_ d: API.VanDon, _ basis: VdBasis) -> some View {
        let t = d.total
        Panel {
            Text("Phễu xác nhận đơn trong kỳ").mtFont(.cardHeader)
            funnel(t, basis)
        }
        if d.reasons.isEmpty {
            StateView(empty: "Chưa có thẻ lý do không xác nhận được trong kỳ này.", compact: true)
        } else {
            reasons(d)
        }
    }

    /// Bảng giải thích một thẻ số Vận đơn: số đó đếm gì, theo mốc ngày nào (trường sentBasis máy chủ trả về), phạm vi kỳ và POS.
    static func vdExplain(_ tile: VdTile, _ t: API.VdLine, _ basis: VdBasis, short: Bool, scope: String, hideMoney: Bool = false) -> MetricExplain {
        let sentDate = basis == .sent
            ? "Mốc ngày: ngày gửi hàng lần đầu (cách tính máy chủ báo kèm số này). Đơn vào Chờ xác nhận từ kỳ trước mà trong kỳ này mới gửi thì tính vào kỳ này."
            : "Mốc ngày: ngày vào Chờ xác nhận lần đầu, xét trạng thái hiện tại lúc đồng bộ (máy chủ chưa tính theo ngày gửi hàng)."
        let noList = "Chưa mở được danh sách đơn của số này: web chưa lọc đơn theo "
        let sentList = noList + (basis == .sent ? "ngày gửi hàng." : "ngày vào Chờ xác nhận.")
        let title: String, value: String, what: String, date: String, list: String
        switch tile {
        case .sentNet:
            title = "Doanh số chuyển đi"; value = hideMoney ? "••• tr ₫" : Fmt.vnd(t.sentNet)
            what = "Tiền của \(Fmt.int(t.sent)) đơn chuyển đi (thẻ Đơn chuyển đi), sau giảm giá, không cộng phí ship. Tính riêng cho Vận đơn, không cộng vào tổng tiền công ty."
            date = sentDate; list = sentList
        case .sent:
            title = "Đơn chuyển đi"; value = Fmt.int(t.sent)
            what = "Số đơn đã giao cho đơn vị vận chuyển: đã gửi, đã nhận, đã thu tiền, đang hoàn, hoàn một phần, đã hoàn. Gồm đơn do Sale và CSKH đưa sang Chờ xác nhận."
            date = sentDate; list = sentList
        case .returned:
            title = "Hoàn"; value = Fmt.int(t.returned)
            what = "Số đơn hoàn (đang hoàn, hoàn một phần, đã hoàn) trong \(Fmt.int(t.sent)) đơn chuyển đi. Giá trị hoàn: \(hideMoney ? "••• tr ₫" : Fmt.vnd(t.returnedNet)). Tỷ lệ hoàn theo số đơn = đơn hoàn ÷ đơn chuyển đi = \(Fmt.pct(t.returnRate)); theo giá trị = giá trị hoàn ÷ doanh số chuyển đi = \(Fmt.pct(t.returnRateNet))." + (short ? " " + VdBasis.shortNote : "")
            date = sentDate; list = sentList
        case .delivered:
            title = "Đã nhận"; value = Fmt.int(t.delivered)
            what = "Số đơn khách đã nhận hàng (đã nhận, đã thu tiền) trong \(Fmt.int(t.sent)) đơn chuyển đi."
            date = sentDate; list = sentList
        case .failed:
            title = "Không xác nhận được"; value = Fmt.int(t.failed)
            what = "Số đơn Vận đơn gọi khách mà không xác nhận được (đơn bị hủy khi còn Chờ xác nhận). Tỷ lệ = số này ÷ (đã xác nhận + không xác nhận được) = \(Fmt.pct(t.failRate)); đơn còn chờ chưa tính."
            date = "Mốc ngày: ngày vào Chờ xác nhận lần đầu" + (basis == .sent ? ", khác với số chuyển đi (theo ngày gửi hàng)." : ".")
            list = noList + "ngày vào Chờ xác nhận."
        }
        return MetricExplain(title: title, value: value, definition: "\(what)\n\n\(date)\n\n\(list)", period: scope)
    }

    @ViewBuilder private func funnel(_ t: API.VdLine, _ basis: VdBasis) -> some View {
        switch basis {
        case .closed:
            FunnelLine(label: "Đơn vào Chờ xác nhận", n: t.closed, of: t.closed, tint: Palette.info)
            FunnelLine(label: "Đã xác nhận", n: t.confirmed, of: t.closed, tint: Palette.info)
            FunnelLine(label: "Đơn chuyển đi", n: t.sent, of: t.closed, tint: .good)
            FunnelLine(label: "Đã nhận", n: t.delivered, of: t.closed, tint: .good)
            FunnelLine(label: "Không xác nhận được", n: t.failed, of: t.closed, tint: .bad)
            funnelTags(t)
        case .sent:
            Text("Theo ngày vào Chờ xác nhận").mtFont(.caption).foregroundStyle(Palette.muted)
            FunnelLine(label: "Đơn vào Chờ xác nhận", n: t.closed, of: t.closed, tint: Palette.info)
            FunnelLine(label: "Đã xác nhận", n: t.confirmed, of: t.closed, tint: Palette.info)
            FunnelLine(label: "Không xác nhận được", n: t.failed, of: t.closed, tint: .bad)
            funnelTags(t)
            Text("Theo ngày gửi hàng").mtFont(.caption).foregroundStyle(Palette.muted)
            FunnelLine(label: "Đơn chuyển đi", n: t.sent, of: t.sent, tint: .good)
            FunnelLine(label: "Đã nhận", n: t.delivered, of: t.sent, tint: .good)
            FunnelLine(label: "Hoàn", n: t.returned, of: t.sent, tint: .bad)
        }
    }
    private func funnelTags(_ t: API.VdLine) -> some View {
        MTFlowLayout(spacing: 6) {
            Tag(text: "Chờ xác nhận \(Fmt.int(t.waiting))", tone: .gray)
            Tag(text: "Không XN được \(Fmt.int(t.failed))", tone: .red)
            Tag(text: "Hủy sau XN \(Fmt.int(t.cancelledAfter))", tone: .orange)
        }
    }

    private func byDept(_ d: API.VanDon, _ basis: VdBasis) -> some View {
        Panel {
            Text("Theo bộ phận người lên đơn").mtFont(.cardHeader)
            MTStickyColumnTable(rows: d.sellerDepts, total: d.total, columns: Column.allCases.filter { $0 != .dept },
                                title: { $0.rawValue }, sort: { _ in }, firstTitle: "Bộ phận", scope: dataScope) { row in
                Text(row.label).mtFont(.body)
            } cell: { row, column in
                switch column {
                case .dept: Text(row.dept ?? "—")
                case .waiting: Text(Fmt.int(row.closed))
                case .sent: Text(Fmt.int(row.sent))
                case .net: Text(hideMoney ? "•••" : Fmt.shortMoney(row.sentNet))
                case .returned: Text(Fmt.int(row.returned))
                case .returnedNet: Text(hideMoney ? "•••" : Fmt.shortMoney(row.returnedNet))
                case .rate: MTRateBadge(rate: row.returnRate, kind: .refund)
                case .rateNet: MTRateBadge(rate: row.returnRateNet, kind: .refund)
                }
            }
            if basis == .sent {
                Text("Vào chờ XN theo ngày vào Chờ xác nhận; chuyển đi, hoàn theo ngày gửi hàng.").mtFont(.caption).foregroundStyle(Palette.muted)
            }
        }
    }

    @ViewBuilder private func sellers(_ d: API.VanDon) -> some View {
        if let rows = d.sellers, !rows.isEmpty {
            let t = d.total
            let total = API.VanDonSellerRow(key: t.key, label: t.label, dept: nil, closed: t.closed, sent: t.sent, sentNet: t.sentNet,
                                           returned: t.returned, returnedNet: t.returnedNet, returnRate: t.returnRate, returnRateNet: t.returnRateNet)
            Panel {
                Text("Người lên đơn").mtFont(.cardHeader)
                MTStickyColumnTable(rows: rows, total: total, columns: Column.allCases,
                                    title: { $0.rawValue }, sort: { _ in }, firstTitle: "Người lên đơn", scope: dataScope) { row in
                    Text(row.label).mtFont(.body)
                } cell: { row, column in
                    switch column {
                    case .dept: Text(row.dept ?? "—")
                    case .waiting: Text(Fmt.int(row.closed))
                    case .sent: Text(Fmt.int(row.sent))
                    case .net: Text(hideMoney ? "•••" : Fmt.shortMoney(row.sentNet))
                    case .returned: Text(Fmt.int(row.returned))
                    case .returnedNet: Text(hideMoney ? "•••" : Fmt.shortMoney(row.returnedNet))
                    case .rate: MTRateBadge(rate: row.returnRate, kind: .refund)
                    case .rateNet: MTRateBadge(rate: row.returnRateNet, kind: .refund)
                    }
                }
                Text("Tính riêng, không cộng vào tổng công ty").mtFont(.caption).foregroundStyle(Palette.muted)
            }
        }
    }

    @ViewBuilder private func confirmers(_ d: API.VanDon, _ basis: VdBasis) -> some View {
        let team = d.confirmers.filter { $0.dept == "Vận đơn" }
        let rows = team.isEmpty ? d.confirmers : team
        if !rows.isEmpty {
            Panel {
                HStack { Text("Chi tiết xác nhận cuộc gọi").mtFont(.cardHeader).foregroundStyle(Color.ink); Spacer(); Hint(text: "Tỷ lệ XN · tỷ lệ hoàn") }
                ForEach(rows) { r in
                    HStack(spacing: 10) {
                        Avatar(name: r.label, size: 30)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(r.label).mtFont(.body).foregroundStyle(Color.ink).lineLimit(1)
                            Text("đã XN \(Fmt.int(r.confirmed)) · không XN \(Fmt.int(r.failed)) · chuyển đi \(Fmt.int(r.sent))").mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1).minimumScaleFactor(0.75)
                        }
                        Spacer(minLength: 6)
                        VStack(alignment: .trailing, spacing: 1) {
                            Text("XN \(Fmt.pct(r.confirmRate))").mtFont(.caption).monospacedDigit().foregroundStyle(Color.ink)
                            MTRateBadge(rate: r.returnRate, kind: .refund)
                        }
                    }
                    .padding(.vertical, 2)
                }
                if basis == .sent {
                    Text("Đã XN, không XN, tỷ lệ XN theo ngày vào Chờ xác nhận; chuyển đi, tỷ lệ hoàn theo ngày gửi hàng.").mtFont(.caption).foregroundStyle(Color.inkSoft).fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }

    @ViewBuilder private func reasons(_ d: API.VanDon) -> some View {
        let top = d.reasons
        if !top.isEmpty {
            let maxN = max(1, top.map(\.n).max() ?? 1)
            Panel {
                HStack { Text("Lý do không xác nhận được").mtFont(.cardHeader).foregroundStyle(Color.ink); Spacer(); Hint(text: "Thẻ \"VĐ: lý do\"") }
                ForEach(top) { r in
                    VStack(alignment: .leading, spacing: 3) {
                        HStack {
                            Text(r.reason).mtFont(.body).foregroundStyle(Color.ink).lineLimit(1)
                            Spacer()
                            Text(Fmt.int(r.n)).mtFont(.body).monospacedDigit().foregroundStyle(Color.ink)
                        }
                        Bar(value: r.n / maxN, tint: .bad, height: 5)
                    }
                }
            }
        }
    }

    @MainActor private func load() async {
        let key = loadKey, ticket = UUID(), unit = applied
        generation = ticket; error = nil; teamError = nil; explain = nil
        loading = true; defer { if generation == ticket { loading = false } }
        let r = period.range, ids = pos.isEmpty ? [] : [pos]
        let scope = ScopeText.text(period: period, pos: pos, granted: granted)
        let trace = LoadTrace("van-don", requests: 1)
        defer { trace.end(cancelled: Task.isCancelled) }
        do {
            let result = try await trace.run { try await API.vanDon(start: r.0, end: r.1, posIds: ids, hrTeam: unit?.id) }
            try Task.checkCancellation()
            guard generation == ticket, loadKey == key else { return }
            data = result; dataKey = key; dataScope = scope; error = nil
            #if DEBUG
            if TeamTourStatus.enabled {
                print("[TEAM] dept=all ap=\(unit == nil ? "khong" : "co") trang=van-don")
                print("[TEAM] van-don don-di=\(Fmt.int(result.total.sent))")
                print("[TEAMQ] path=\(API.vanDonPath(start: r.0, end: r.1, posIds: ids, hrTeam: unit?.id))")
                TeamTourStatus.vanDonReady = true; fflush(stdout)
            }
            #endif
        }
        catch {
            guard generation == ticket, loadKey == key, !Task.isCancelled, let text = LoadError.text(error) else { return }
            teamError = HrUnit.serverMessage(error, applied: unit)
            self.error = text
            if dataKey != key { data = nil }
        }
    }
}
