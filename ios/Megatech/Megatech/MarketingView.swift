import SwiftUI
import Charts

// Trang Marketing (anh Vũ 10/10/2026: "mkt phần chi phí đâu, toàn thông số vớ vẩn gì vậy"; "phải tách doanh thu của 3 cái ra";
// "mkt là đưa số về"). Cùng nguồn với trang Marketing trên web (/api/marketing/analytics, lib/mkt-analytics.ts). Số chính: doanh thu MKT,
// chi phí quảng cáo (Google Sheet CPQC Daily + nhập tay), số về, đơn chốt, chi phí mỗi số, chi phí mỗi đơn chốt; so kỳ trước;
// biểu đồ số về và đơn chốt theo ngày; tách theo marketer, team, sản phẩm, ngày. Chạm một marketer / team / sản phẩm thì cả trang lọc theo đó.

extension API {
    /// Một ô số Marketing. ROAS, chi phí / đơn, chi phí / số chỉ tính marketer có chi phí trong phạm vi đang xem (coveredNet…).
    struct RoasMetrics: Decodable {
        let cost: Double; let net: Double; let closed: Double; let orders: Double; let phones: Double
        let coveredNet: Double?; let coveredClosed: Double?; let coveredPhones: Double?; let marketers: Double?
        let roas: Double?; let costPerClosed: Double?; let costPerLead: Double?
        let newNet: Double?; let cskhNet: Double?; let otherNet: Double?
        /// Một phần doanh thu thuộc marketer chưa có chi phí nên không vào ROAS.
        var partial: Bool { net > (coveredNet ?? net) + 0.5 }
    }
    struct RoasPerson: Decodable, Identifiable {
        let id: String; let name: String; let teamId: String; let picked: Bool; let prevNet: Double; let m: RoasMetrics
        private enum K: String, CodingKey { case id, name, teamId, picked, prevNet }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            id = try c.decode(String.self, forKey: .id); name = try c.decode(String.self, forKey: .name)
            teamId = (try? c.decode(String.self, forKey: .teamId)) ?? ""
            picked = (try? c.decode(Bool.self, forKey: .picked)) ?? true
            prevNet = (try? c.decode(Double.self, forKey: .prevNet)) ?? 0
            m = try RoasMetrics(from: d)
        }
    }
    struct RoasTeam: Decodable, Identifiable {
        let id: String; let name: String; let people: Double; let prevNet: Double; let m: RoasMetrics
        private enum K: String, CodingKey { case id, name, people, prevNet }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            id = try c.decode(String.self, forKey: .id); name = try c.decode(String.self, forKey: .name)
            people = (try? c.decode(Double.self, forKey: .people)) ?? 0
            prevNet = (try? c.decode(Double.self, forKey: .prevNet)) ?? 0
            m = try RoasMetrics(from: d)
        }
    }
    /// Sản phẩm theo cột Sản phẩm của sheet chi phí; "" = dòng chi phí chưa ghi sản phẩm.
    struct RoasProduct: Decodable, Identifiable {
        let product: String; let matched: [String]; let linked: Bool; let m: RoasMetrics
        var id: String { product }
        private enum K: String, CodingKey { case product, matched, linked }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            product = (try? c.decode(String.self, forKey: .product)) ?? ""
            matched = (try? c.decode([String].self, forKey: .matched)) ?? []
            linked = (try? c.decode(Bool.self, forKey: .linked)) ?? false
            m = try RoasMetrics(from: d)
        }
    }
    /// Một ngày / tuần / tháng của biểu đồ (key: YYYY-MM-DD, tuần = thứ Hai đầu tuần, tháng = YYYY-MM).
    struct RoasPoint: Decodable, Identifiable {
        let key: String; let m: RoasMetrics
        var id: String { key }
        private enum K: String, CodingKey { case key }
        init(from d: Decoder) throws { key = try d.container(keyedBy: K.self).decode(String.self, forKey: .key); m = try RoasMetrics(from: d) }
    }
    struct MktAnalytics: Decodable {
        struct Range: Decodable { let start: String; let end: String; let cutoff: String?; let costUntil: String? }
        struct Filters: Decodable { let marketerName: String?; let teamName: String? }
        let period: Range; let previous: Range; let bucket: String
        let filters: Filters
        let current: RoasMetrics; let prev: RoasMetrics
        let timeline: [RoasPoint]; let people: [RoasPerson]; let teams: [RoasTeam]; let products: [RoasProduct]
    }
    /// marketerId hoặc teamId (marketer được ưu tiên như web); product nil = mọi sản phẩm, "" = chi phí chưa ghi sản phẩm.
    static func mktAnalytics(start: String, end: String, posIds: [String] = [], marketerId: String?, teamId: String?, product: String?) async throws -> MktAnalytics {
        try await request(mktAnalyticsPath(start: start, end: end, posIds: posIds, marketerId: marketerId, teamId: teamId, product: product))
    }
    /// Đường dẫn của mktAnalytics(); UnlockPrefetch dùng để tải trước đúng request này.
    static func mktAnalyticsPath(start: String, end: String, posIds: [String] = [], marketerId: String?, teamId: String?, product: String?) -> String {
        var q = "start=\(start)&end=\(end)&posIds=\(posIds.joined(separator: ","))"
        if let marketerId { q += "&marketerId=\(queryValue(marketerId))" } else if let teamId { q += "&teamId=\(queryValue(teamId))" }
        if let product { q += "&product=\(queryValue(product))" }
        return "/api/marketing/analytics?\(q)"
    }
    /// Mã hoá một giá trị trên URL (tên sản phẩm, mã "sheet:Tên"…): chỉ giữ chữ số ASCII và -._~.
    static func queryValue(_ s: String) -> String {
        s.addingPercentEncoding(withAllowedCharacters: CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")) ?? s
    }
}

extension MktSort {
    func value(_ m: API.RoasMetrics) -> Double? {
        switch self {
        case .name: return nil
        case .cost: return m.cost
        case .net: return m.net
        case .roas: return m.roas
        case .closed: return m.closed
        case .phones: return m.phones
        case .cpc: return m.costPerClosed
        case .cpl: return m.costPerLead
        }
    }
}

struct MarketingView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    @Environment(AuthModel.self) private var auth
    @Environment(AppNav.self) private var nav: AppNav?
    enum Tab: String, Hashable, Identifiable {
        case people, teams, products, time
        var id: String { rawValue }
    }
    @State private var ownPeriod: Period
    /// S10.4: POS dùng chung toàn app (`nav.pos`), đổi ở Marketing thì mọi màn đổi theo và ngược lại.
    @State private var ownPos: String
    /// Bản 27: mở từ một dòng thẻ báo cáo Marketing (marketer, team, sản phẩm) thì đặt sẵn bộ lọc đó.
    /// Bản 31: trang riêng một marketer / một team (Route.xem): giữ cố định người hoặc team đó, không bỏ lọc được.
    private let khoaLoc: Bool
    init(period: Period? = nil, pos: String = "", initialPage: String? = nil, marketerId: String? = nil, teamId: String? = nil, product: String? = nil, khoaLoc: Bool = false) {
        self.khoaLoc = khoaLoc
        _ownPeriod = State(initialValue: period ?? NavMemory.period)
        _ownPos = State(initialValue: pos)
        _marketerId = State(initialValue: marketerId); _teamId = State(initialValue: teamId); _product = State(initialValue: product)
        if initialPage == "rank" || initialPage == "people" {
            _detailTab = State(initialValue: .people)
        }
    }
    private var period: Period { nav?.period ?? ownPeriod }
    private var periodBinding: Binding<Period> {
        Binding(get: { nav?.period ?? ownPeriod }, set: { ownPeriod = $0; nav?.period = $0 })
    }
    private var pos: String { nav?.pos ?? ownPos }
    private var posBinding: Binding<String> {
        Binding(get: { nav?.pos ?? ownPos }, set: { ownPos = $0; nav?.pos = $0 })
    }
    @State private var marketerId: String?
    @State private var teamId: String?
    /// nil = mọi sản phẩm; "" = chi phí chưa ghi sản phẩm.
    @State private var product: String?
    @State private var tab: Tab = .people
    @State private var detailTab: Tab?
    @AppStorage("thp_mkt_sort") private var savedSort = MktSort.phones.rawValue
    private var effectiveSort: MktSort {
        let sort = MktSort(rawValue: savedSort) ?? .phones
        return posLimited && sort.needsAllPos ? .phones : sort
    }
    @State private var showAll = false
    @State private var data: API.MktAnalytics?
    @State private var monthPeopleData: API.MktAnalytics?
    @State private var targets: API.Targets?
    /// Bộ lọc của số đang hiện: tải bộ lọc mới lỗi thì bỏ số cũ (không để số cũ nằm dưới bộ lọc mới).
    @State private var dataKey = ""
    /// POS của số đang hiện (trong lúc tải bộ lọc mới, số cũ vẫn là của POS cũ).
    @State private var dataPos = ""
    @State private var error: String?
    /// Bản 34 (31/12/2026): máy chủ trả 403 (tài khoản không có số MKT): hiện "Không có số cho tài khoản này", không nút Thử lại.
    @State private var chan = false
    @State private var loading = false
    /// Lần tải mới nhất: lần cũ xong sau không tắt cờ đang tải của lần mới.
    @State private var gen = 0
    @State private var explain: MetricExplain?
    @State private var rankRefresh = 0
    #if DEBUG
    @State private var tourSortMenu = false
    private var isMktNvTour: Bool { ProcessInfo.processInfo.environment["MEGATECH_TOUR"] == "mktnv" }
    #endif

    private var key: String { [period.khoa, pos, marketerId ?? "-", teamId ?? "-", product.map { "p:" + $0 } ?? "-"].joined(separator: "|") }
    private var filtered: Bool { marketerId != nil || teamId != nil || product != nil || !pos.isEmpty }
    private var posName: String { PosBreakdown.names[pos] ?? pos }
    /// Tài khoản bị giới hạn POS: máy chủ tự thu hẹp số đơn về các POS được cấp (lib/access.ts).
    private var grantedPos: Int { auth.me?.role == "owner" ? 0 : (auth.me?.posIds?.count ?? 0) }
    /// Phạm vi đơn: một POS đang lọc, các POS được cấp, hoặc mọi POS.
    private var posScope: String { !pos.isEmpty ? "POS \(posName)" : grantedPos > 0 ? "\(grantedPos) POS được cấp" : "mọi POS" }
    /// Phạm vi đơn ghi trong phần giải thích.
    private var scopeText: String { pos.isEmpty && grantedPos == 0 ? "Cộng mọi POS" : "Chỉ đơn của \(posScope)" }
    /// Đơn, số về chỉ của một số POS nhưng chi phí quảng cáo là của mọi POS (sheet không chia theo POS): không chia chi phí
    /// cho số về / đơn và không tính ROAS được, kẻo ra số sai.
    /// Trước đây lọc POS thì ẩn chi phí, ROAS. Máy chủ đã chia chi phí quảng cáo theo POS đang chọn từ 12/11
    /// (lib/reports/mkt-analytics.ts, quy tắc POS A1), nên từ 28/12 app hiện chi phí và ROAS theo POS như web.
    private var posLimited: Bool { false }

    var body: some View {
        VStack(alignment: .leading, spacing: MT.cardGap) {
            // Khuôn "Có số chính" (bản 23): thẻ xanh trên cùng, rồi kỳ, rồi bộ lọc.
            if let d = data { hero(d).environment(\.thinking, loading) } else if error == nil { TheXanhCho() }
            MTTimeframeBar(period: periodBinding)
            ScopeFilterPill(period: periodBinding, pos: posBinding, hidePeriod: true)

            // Việc 10, 11 (01/01/2027): Xếp hạng MKT hôm nay lên đầu các khối; luôn hôm nay, cùng POS (và team khi ở trang một team).
            // Trang riêng một marketer không hiện bảng xếp hạng.
            if marketerId == nil {
                XepHangMktHomNay(pos: pos, teamId: teamId, refresh: rankRefresh)
            }

            if let d = data {
                if let error { StateView(error: error, compact: true) { await load() } }
                filterLine(d)

                let todayYMD = VNDate.string(.now)
                let kpiYM = String(todayYMD.prefix(7))
                let kpiStart = kpiYM + "-01"
                let kpiEnd = todayYMD
                let isUnfilteredCurrentMonth = (d.period.start == kpiStart && d.period.end == kpiEnd && marketerId == nil && teamId == nil && product == nil)
                let monthSource = isUnfilteredCurrentMonth ? d : (monthPeopleData ?? d)

                MTDeptKpiBanner(
                    deptKey: "mkt",
                    deptTitle: "Marketing",
                    pos: pos,
                    // KPI MKT tính bằng DT New (newNet) như web; thiếu newNet thì để khối tự lấy số.
                    sharedMonthNet: (isUnfilteredCurrentMonth ? d.current : monthPeopleData?.current).flatMap { $0.newNet }
                )

                // Anh báo 28/12: chọn Hôm nay mà danh sách từng người ra số cả tháng. Danh sách theo người đi theo KỲ ĐANG CHỌN
                // (cùng POS, cùng bộ lọc); bảng KPI tháng tách riêng ngay dưới, tiêu đề ghi rõ tháng. Kỳ là cả tháng này, không lọc: chỉ một bảng.
                let goalMap = Dictionary((targets?.items ?? []).filter { $0.scope == "employee" }.map { ($0.refId, $0.revenue) }, uniquingKeysWith: { a, _ in a })
                if !d.people.isEmpty && !isUnfilteredCurrentMonth {
                    let coNewKy = d.people.allSatisfy { $0.m.newNet != nil }
                    PersonKpiTableCard(
                        title: coNewKy ? "DT New theo người" : "Doanh thu MKT theo người",
                        monthYM: kpiYM,
                        phamVi: periodLabel(d),
                        items: mktItems(d.people, source: d, coNew: coNewKy, goals: [:])
                    )
                }
                if !monthSource.people.isEmpty {
                    // KPI từng marketer theo DT New (newNet) cho khớp thẻ xanh; đơn mở ra chỉ gồm đơn New (người bán thuộc Sale).
                    // Máy chủ thiếu newNet: ghi Doanh thu MKT (cả khách cũ), không tính phần trăm KPI.
                    let coNew = monthSource.people.allSatisfy { $0.m.newNet != nil }
                    PersonKpiTableCard(
                        title: "KPI tháng \(Fmt.monthLabel(kpiYM)) · " + (coNew ? "DT New theo người" : "Doanh thu MKT theo người"),
                        monthYM: kpiYM,
                        items: mktItems(monthSource.people, source: monthSource, coNew: coNew, goals: coNew ? goalMap : [:])
                    )
                }

                MktChart(points: d.timeline, bucket: d.bucket, blocked: posLimited)
                revenueSplit(d.current, scope: periodLabel(d))
                // Bản 31: khối "Đơn MKT do CSKH chốt" (cả bộ phận, team, marketer, sản phẩm). Máy chủ cũ: khối tự ẩn.
                MktCskhKhoi(start: d.period.start, end: d.period.end, pos: pos, marketerId: marketerId, teamId: teamId,
                            nguoiTrongTeam: teamId.map { t in Set(d.people.filter { $0.teamId == t }.map(\.id)) },
                            dangLocSanPham: product != nil)
                drilldownMenu(d)

                #if DEBUG
                if isMktNvTour {
                    breakdown(d)
                }
                #endif

                Text(source(d)).mtFont(.caption).foregroundStyle(Color.inkSoft).fixedSize(horizontal: false, vertical: true).chuTrenNen()
            } else if let error, chan {
                StateView(empty: error)
            } else if let error {
                StateView(error: error) { await load() }
            } else {
                StateView(loading: "Đang tải số liệu Marketing…", compact: true)
            }
        }
        .task(id: key) { await load() }
        // Kéo để làm mới trang chứa (trang MKT).
        .pullToReload { rankRefresh += 1; await load() }
        .sheet(item: $explain) { m in MTFilterSheet(title: m.title, existingNavigation: true) { ExplainSheet(m: m) { _ in } } }
        .sheet(item: $detailTab) { initialTab in
            detailSheet(initialTab: initialTab)
        }
        #if DEBUG
        .onChange(of: DebugTap.shared.tick) { _, _ in tourTap(DebugTap.shared.target) }
        #endif
    }

    // MARK: Đang xem

    @ViewBuilder private func filterLine(_ d: API.MktAnalytics) -> some View {
        if filtered {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    Text("Đang xem").mtFont(.body).foregroundStyle(Color.inkSoft).chuTrenNen()
                    if !pos.isEmpty { chip("storefront", posName) { posBinding.wrappedValue = "" } }
                    if let id = marketerId { chip("person.fill", d.filters.marketerName ?? d.people.first { $0.id == id }?.name ?? "Marketer") { if !khoaLoc { marketerId = nil } } }
                    else if let id = teamId { chip("person.2.fill", d.filters.teamName ?? d.teams.first { $0.id == id }?.name ?? "Team") { if !khoaLoc { teamId = nil } } }
                    if let p = product { chip("shippingbox.fill", Self.productName(p)) { product = nil } }
                    Button { if !khoaLoc { marketerId = nil; teamId = nil }; product = nil; posBinding.wrappedValue = "" } label: { Text("Bỏ lọc").mtFont(.body).foregroundStyle(Color.inkSoft).underline().chuTrenNen() }.buttonStyle(.bam)
                }
            }
        }
    }
    private func chip(_ icon: String, _ text: String, clear: @escaping () -> Void) -> some View {
        Button(action: clear) {
            HStack(spacing: 4) { Ico(icon).mtFont(.caption); Text(text).lineLimit(1); Image(systemName: "xmark").mtFont(.caption) }
                .mtFont(.body).foregroundStyle(Color.brand)
                .padding(.horizontal, 10).padding(.vertical, 6).background(Color.brandSoft, in: .capsule)
        }.buttonStyle(.bam).accessibilityHint("Bỏ lọc")
    }

    // MARK: Số chính

    private func fullMoney(_ v: Double) -> String { hideMoney ? "••••••" : Fmt.money(v) }
    private func shortVndMasked(_ v: Double?) -> String {
        guard let v else { return "—" }
        return hideMoney ? "•••" : Fmt.shortVnd(v)
    }

    /// Portfolio Hero chuẩn V3.0 cho Phòng Marketing: Doanh thu MKT, huy hiệu ROAS 4 cấp màu, sparkline và 3 chỉ số cốt lõi.
    private func hero(_ d: API.MktAnalytics) -> some View {
        let c = d.current, p = d.prev
        let roasTier = !posLimited ? MTSignalTier.roas(c.roas) : nil
        let roasBadge = !posLimited ? c.roas.map { "ROAS \(Fmt.roas($0))" } : nil
        let cplText = !posLimited ? (c.costPerLead.map { hideMoney ? "•••" : Fmt.shortVnd($0) } ?? "—") : "—"
        let costText = !posLimited ? (c.cost > 0 ? (hideMoney ? "•••" : Fmt.shortVnd(c.cost)) : "—") : "—"

        // Số chính là DT New (newNet, số KPI MKT như web và bot); dòng dưới giữ Doanh thu MKT (net, cả khách cũ) của bản 22.
        let k = SoMkt.chon(c, nil)
        let netText = "Doanh thu MKT \(hideMoney ? "•••" : Fmt.shortVnd(c.net)), cả khách cũ"
        return MTPortfolioHero(
            kicker: k.nhan,
            subtitle: (k.laNew ? netText + " · " : "") + "\(Fmt.int(c.closed)) đơn đã xác nhận · \(pos.isEmpty ? "Mọi POS" : posName)",
            primaryValue: hideMoney ? "••• tr" : Fmt.shortVnd(k.so ?? c.net),
            growthTier: roasTier,
            growthText: roasBadge,
            // DT New: có ngày thiếu newNet thì bỏ đường (không rơi về 0).
            sparkPoints: k.laNew
                ? (d.timeline.contains { $0.m.newNet == nil } ? [] : d.timeline.compactMap { $0.m.newNet })
                : d.timeline.map { $0.m.net },
            stats: [
                MTPortfolioStat(label: "Chi phí quảng cáo", value: costText),
                MTPortfolioStat(label: "Số ĐT về", value: "\(Fmt.int(c.phones)) số"),
                MTPortfolioStat(label: "Chi phí / số ĐT", value: cplText)
            ],
            onInfo: {
                explain = MetricExplain(
                    title: k.nhan,
                    value: fullMoney(k.so ?? c.net),   // Bản 27: cùng số lớn trên thẻ (DT New khi có)
                    definition: (k.laNew ? "Số lớn trên thẻ là DT New: doanh thu MKT từ khách mới, \(fullMoney(c.newNet ?? 0)) (kỳ trước \(fullMoney(p.newNet ?? 0))), là số tính KPI Marketing như web và bot. Doanh thu MKT dưới đây gồm cả khách cũ.\n" : "") + "Tiền các đơn có Marketer đã xác nhận trên Pancake trong kỳ (theo ngày tạo đơn), sau giảm giá và quà tặng, không cộng phí ship. Gồm cả đơn huỷ hoặc hoàn sau khi đã xác nhận; không tính đơn mới, chờ xác nhận, xoá. \(scopeText).\nĐơn MKT do Sale hoặc CSKH gọi chốt nên cũng có trong doanh thu bộ phận đó; doanh thu Sale, CSKH, MKT xem riêng, không cộng lại.\n" + (posLimited ? "Không tính ROAS khi đang lọc 1 POS vì chi phí quảng cáo chưa tách riêng từng POS." : "ROAS = doanh thu của marketer có chi phí ÷ chi phí quảng cáo\(c.partial ? " (kỳ này \(fullMoney(c.coveredNet ?? 0)) trên \(fullMoney(c.net)))" : ""): kỳ này \(Fmt.roas(c.roas)), kỳ trước \(Fmt.roas(p.roas))."),
                    period: periodLabel(d),
                    previous: ("Kỳ trước", fullMoney(k.laNew ? (p.newNet ?? 0) : p.net))
                )
            }
        )
    }

    // MARK: Tỷ trọng doanh thu & Progressive Disclosure

    @ViewBuilder private func revenueSplit(_ m: API.RoasMetrics, scope: String) -> some View {
        let cpcText = !posLimited ? shortVndMasked(m.costPerClosed) : "—"
        Panel {
            HStack(alignment: .firstTextBaseline) {
                Text("Cơ cấu doanh thu & Chuyển đổi").mtFont(.cardHeader)
                Spacer(minLength: 6)
                Text("CP/đơn chốt: \(cpcText)")
                    .font(.system(size: 12, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(Palette.mtTextSecondary)
            }
            Text(scope).mtFont(.caption).foregroundStyle(Palette.muted)

            LazyVGrid(columns: [GridItem(.flexible(), spacing: MT.cellGap), GridItem(.flexible(), spacing: MT.cellGap)], spacing: MT.cellGap) {
                BoardCell(
                    label: "Doanh thu khách mới",
                    value: m.newNet.map { hideMoney ? "•••" : Fmt.shortMoney($0) } ?? "—",
                    note: (!hideMoney && m.net > 0 && m.newNet != nil) ? "\(Fmt.pct0((m.newNet ?? 0) / m.net * 100)) tổng doanh thu MKT" : nil,
                    tone: .emerald
                )
                BoardCell(
                    label: "Doanh thu khách cũ",
                    value: m.cskhNet.map { hideMoney ? "•••" : Fmt.shortMoney($0) } ?? "—",
                    note: (!hideMoney && m.net > 0 && m.cskhNet != nil) ? "\(Fmt.pct0((m.cskhNet ?? 0) / m.net * 100)) tổng doanh thu MKT" : nil,
                    tone: .teal
                )
            }

            if !hideMoney, let new = m.newNet, let care = m.cskhNet, m.net > 0 {
                let other = m.otherNet ?? 0
                SplitBar(parts: [
                    (label: "Sale mới", value: new, valueText: Fmt.shortMoney(new), color: Palette.good),
                    (label: "CSKH", value: care, valueText: Fmt.shortMoney(care), color: Palette.cskh)
                ] + (other > 0 ? [(label: "Khác", value: other, valueText: Fmt.shortMoney(other), color: Palette.mtRolePurpleInk)] : []))
            }
        }
    }

    private func drilldownMenu(_ d: API.MktAnalytics) -> some View {
        let timeWord = d.bucket == "week" ? "Tuần" : d.bucket == "month" ? "Tháng" : "Ngày"
        return VStack(alignment: .leading, spacing: 10) {
            Text("Phân tích & Bảng xếp hạng chuyên sâu")
                .mtFont(.cardHeader)
                .foregroundStyle(Palette.ink).chuTrenNen()
                .padding(.top, 2)

            Button {
                tab = .people
                detailTab = .people
            } label: {
                MTDrilldownRow(
                    icon: "person.2.crop.square.stack.fill",
                    tint: Color(hex: 0xD97706),
                    title: "Xếp hạng & Hiệu suất từng Marketer",
                    subtitle: "So sánh chi phí quảng cáo, tỷ suất ROAS, số điện thoại về, đơn xác nhận và chạm lọc từng người",
                    badgeText: "\(d.people.count) nhân sự"
                )
            }
            .buttonStyle(MTPressStyle())

            Button {
                tab = .teams
                detailTab = .teams
            } label: {
                MTDrilldownRow(
                    icon: "rectangle.3.group.fill",
                    tint: Palette.mtBrandPrimary,
                    title: "Phân tích theo Team Marketing",
                    subtitle: "Đối chiếu tổng chi phí quảng cáo, doanh thu và hiệu suất giữa các team",
                    badgeText: "\(d.teams.count) team"
                )
            }
            .buttonStyle(MTPressStyle())

            Button {
                tab = .products
                detailTab = .products
            } label: {
                MTDrilldownRow(
                    icon: "shippingbox.fill",
                    tint: Palette.cskh,
                    title: "Hiệu quả quảng cáo theo Sản phẩm",
                    subtitle: "Đối chiếu chi phí quảng cáo với doanh thu đơn Pancake khớp theo dòng sản phẩm",
                    badgeText: "\(d.products.count) nhóm"
                )
            }
            .buttonStyle(MTPressStyle())

            Button {
                tab = .time
                detailTab = .time
            } label: {
                MTDrilldownRow(
                    icon: "calendar.day.timeline.left",
                    tint: Palette.mtRolePurpleInk,
                    title: "Bảng đối chiếu chi tiết theo \(timeWord)",
                    subtitle: "Tra cứu biến động chi phí quảng cáo, số điện thoại về, chi phí mỗi số và ROAS qua từng mốc",
                    badgeText: "\(d.timeline.count) mốc"
                )
            }
            .buttonStyle(MTPressStyle())
        }
    }

    private func sheetTitle(for t: Tab, bucket: String) -> String {
        switch t {
        case .people: return "Xếp hạng Marketer"
        case .teams: return "Phân tích Team MKT"
        case .products: return "Hiệu quả theo Sản phẩm"
        case .time:
            let unit = bucket == "week" ? "Tuần" : bucket == "month" ? "Tháng" : "Ngày"
            return "Đối chiếu theo \(unit)"
        }
    }

    @ViewBuilder private func detailSheet(initialTab: Tab) -> some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: MT.cardGap) {
                    if let d = data {
                        filterLine(d)
                        breakdown(d)
                    } else {
                        Skeleton(height: 240)
                    }
                }
                .padding(MT.gutter)
            }
            .background(Palette.bg)
            .navigationTitle(sheetTitle(for: tab, bucket: data?.bucket ?? "day"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Đóng") { detailTab = nil }
                        .fontWeight(.semibold)
                }
            }
            .onAppear { tab = initialTab }
        }
        .tint(Palette.accent)
        .presentationDetents([.large])
        .presentationCornerRadius(MT.rSheet)
        .presentationBackground(Palette.bg).environment(\.trongThe, true)  // phiếu nền trơn: chữ không cần quầng
        .presentationDragIndicator(.visible)
    }

    private struct Row: Identifiable {
        let id: String; let name: String; var sub: String? = nil; let m: API.RoasMetrics
        var active = false; var dim = false
    }
    private enum Column: String, CaseIterable, Identifiable {
        case cost = "Chi phí quảng cáo", net = "Doanh thu MKT", new = "Doanh thu mới", care = "Doanh thu CSKH", other = "Khác", phones = "Số ĐT về", closed = "Đơn chốt", roas = "ROAS", cpl = "Chi phí / số ĐT", cpc = "Chi phí / đơn"
        var id: String { rawValue }
        var sort: MktSort? {
            switch self {
            case .cost: return .cost
            case .net: return .net
            case .phones: return .phones
            case .closed: return .closed
            case .roas: return .roas
            case .cpl: return .cpl
            case .cpc: return .cpc
            default: return nil
            }
        }
        func text(_ m: API.RoasMetrics, blocked: Bool, hideMoney: Bool = false) -> String {
            switch self {
            case .cost: return blocked ? "—" : (hideMoney ? "•••" : Fmt.shortMoney(m.cost))
            case .net: return hideMoney ? "•••" : Fmt.shortMoney(m.net)
            case .new: return m.newNet.map { hideMoney ? "•••" : Fmt.shortMoney($0) } ?? "—"
            case .care: return m.cskhNet.map { hideMoney ? "•••" : Fmt.shortMoney($0) } ?? "—"
            case .other: return m.otherNet.map { hideMoney ? "•••" : Fmt.shortMoney($0) } ?? "—"
            case .phones: return Fmt.int(m.phones)
            case .closed: return Fmt.int(m.closed)
            case .roas: return blocked ? "—" : Fmt.roas(m.roas)
            case .cpl:
                if blocked || m.costPerLead == nil { return "—" }
                return hideMoney ? "•••" : Fmt.shortVnd(m.costPerLead)
            case .cpc:
                if blocked || m.costPerClosed == nil { return "—" }
                return hideMoney ? "•••" : Fmt.shortVnd(m.costPerClosed)
            }
        }
    }

    @ViewBuilder private func breakdown(_ d: API.MktAnalytics) -> some View {
        let unit = d.bucket == "week" ? "Tuần" : d.bucket == "month" ? "Tháng" : "Ngày"
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Tách theo").mtFont(.cardHeader).foregroundStyle(Color.ink)
                Spacer()
                if tab == .people || tab == .teams {
                    Menu {
                        ForEach(MktSort.allCases, id: \.self) { sort in
                            Button { savedSort = sort.rawValue } label: {
                                if sort == effectiveSort { Label(sort.label, so: "checkmark") }
                                else { Text(sort.label) }
                            }.disabled(posLimited && sort.needsAllPos)
                        }
                        if posLimited { Text(MktSort.posHint) }
                    } label: {
                        Text("Xếp theo: \(effectiveSort.label) ▾").mtFont(.body).foregroundStyle(Color.brand)
                    }
                }
            }
            #if DEBUG
            .sheet(isPresented: $tourSortMenu) {
                NavigationStack {
                    List {
                        if posLimited { Text(MktSort.posHint).font(.caption) }
                        ForEach(MktSort.allCases, id: \.self) { s in
                            Button(s.label) { savedSort = s.rawValue; tourSortMenu = false }
                                .disabled(posLimited && s.needsAllPos)
                        }
                    }.navigationTitle("Xếp theo")
                }
            }
            #endif
            MTSegmentedControl(selection: $tab, options: [(.people, "Marketer"), (.teams, "Team"), (.products, "Sản phẩm"), (.time, unit)])
            let rows = rowsFor(d)
            if tab == .products { Text("Sản phẩm theo cột Sản phẩm của sheet chi phí; số về, đơn, doanh thu lấy từ đơn Pancake có nhãn hoặc tên sản phẩm khớp. Một đơn nhiều sản phẩm được tính ở mỗi sản phẩm.").mtFont(.caption).foregroundStyle(Color.inkSoft).fixedSize(horizontal: false, vertical: true) }
            if d.current.cost <= 0 && period == .today {
                Text("Sheet CPQC hôm nay chưa cập nhật chi phí · chọn Hôm qua, 7 ngày hoặc Tháng này để đối chiếu chi phí đã về từ web.")
                    .mtFont(.caption)
                    .foregroundStyle(Palette.mtKpiGreen)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if tab != .time && !rows.isEmpty { Text("Chạm một dòng để xem riêng, chạm lại để bỏ.").mtFont(.caption).foregroundStyle(Color.inkSoft) }
            if rows.isEmpty {
                Panel { Text("Không có chi phí hoặc đơn Marketing trong phạm vi đang chọn.").mtFont(.body).foregroundStyle(Color.inkSoft) }
            } else if tab == .people || tab == .teams {
                // S9.1 + S9.7 + S14: Bảng Xếp hạng Marketer & Team 2 tầng không cuộn ngang, bỏ cột số thứ tự,
                // dùng chung kiểu hàng phẳng .mtGreenRow (kẻ mảnh xanh + hàng lẻ xanh mờ ~7%, dòng Tổng phẳng suốt chiều ngang).
                let shown = showAll ? rows : Array(rows.prefix(12))
                let maxMetric = max(1, rows.compactMap { effectiveSort.value($0.m) ?? $0.m.net }.max() ?? 1)

                VStack(alignment: .leading, spacing: 0) {
                    ForEach(Array(shown.enumerated()), id: \.element.id) { idx, row in
                        let val = effectiveSort.value(row.m) ?? row.m.net
                        let ratio = min(1.0, max(0.04, val / maxMetric))
                        Button { pick(row.id) } label: {
                            VStack(alignment: .leading, spacing: 7) {
                                HStack(alignment: .top, spacing: 8) {
                                    MTPersonNameCell(
                                        rawName: row.name,
                                        rankBadge: idx < 3 ? idx + 1 : nil,
                                        subtitle: row.sub,
                                        fontSize: 14.5
                                    )
                                    VStack(alignment: .trailing, spacing: 2) {
                                        Text(hideMoney ? "•••" : Fmt.shortMoney(row.m.net))
                                            .font(.system(size: 15, weight: .bold, design: .rounded))
                                            .monospacedDigit()
                                            .foregroundStyle(row.active ? Palette.mtKpiGreen : Palette.ink)
                                        if !posLimited, let r = row.m.roas, r.isFinite {
                                            Text("ROAS \(Fmt.roas(r))")
                                                .font(.system(size: 11.5, weight: .bold, design: .rounded))
                                                .foregroundStyle(Palette.mtKpiGreen)
                                        }
                                    }
                                }

                                GeometryReader { geo in
                                    ZStack(alignment: .leading) {
                                        Capsule().fill(Palette.mtKpiTrack).frame(height: 6)
                                        Capsule().fill(Palette.mtKpiGreen).frame(width: max(6, geo.size.width * ratio), height: 6)
                                    }
                                }
                                .frame(height: 6)

                                HStack(spacing: 6) {
                                    Text(posLimited ? "Chi phí quảng cáo: — (chưa tách theo POS)" : "Chi phí quảng cáo: \(row.m.cost > 0 ? (hideMoney ? "•••" : Fmt.shortVnd(row.m.cost)) : "—")")
                                    Spacer(minLength: 4)
                                    Text("\(Fmt.int(row.m.phones)) số ĐT · \(Fmt.int(row.m.closed)) đơn chốt")
                                }
                                .font(.system(size: 12, weight: .medium, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(Palette.muted)
                            }
                            .padding(.horizontal, 14)
                            .padding(.vertical, 11)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.bam)
                        .opacity(row.dim ? 0.55 : 1)
                        .mtGreenRow(index: idx, showTop: false, showBottom: true)
                    }

                    // Dòng Tổng phẳng suốt chiều ngang bảng (S9.1: không tách từng ô xanh bo tròn rời nhau)
                    let tot = d.current
                    HStack(alignment: .center, spacing: 8) {
                        Text("Tổng cộng")
                            .font(.system(size: 14, weight: .heavy))
                            .foregroundStyle(Palette.ink)
                        Spacer(minLength: 6)
                        VStack(alignment: .trailing, spacing: 2) {
                            Text(hideMoney ? "•••" : Fmt.shortMoney(tot.net))
                                .font(.system(size: 14.5, weight: .heavy, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(Palette.mtKpiGreen)
                            Text(posLimited ? "\(Fmt.int(tot.phones)) số ĐT · \(Fmt.int(tot.closed)) đơn (CPQC chưa tách theo POS)" : "Chi phí quảng cáo \(tot.cost > 0 ? (hideMoney ? "•••" : Fmt.shortVnd(tot.cost)) : "—") · \(Fmt.int(tot.phones)) số ĐT · \(Fmt.int(tot.closed)) đơn")
                                .font(.system(size: 11.5, weight: .semibold, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(Palette.muted)
                        }
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 11)
                    .mtGreenRow(index: shown.count, isTotal: true, showTop: true, showBottom: false)

                    if rows.count > 12 {
                        Button { withAnimation(.snappy) { showAll.toggle() } } label: {
                            Text(showAll ? "Thu gọn" : "Xem tất cả \(rows.count) dòng")
                                .font(.system(size: 13.5, weight: .semibold))
                                .foregroundStyle(Palette.mtKpiGreen)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 11)
                        }
                        .buttonStyle(.bam)
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: MT.rCard, style: .continuous))
                .cardSurface(radius: MT.rCard)
            } else {
                let shown = showAll ? rows : Array(rows.prefix(12))
                MTStickyColumnTable(rows: shown, total: tab == .products ? nil : Row(id: "__total", name: "Tổng", m: d.current),
                                    columns: Column.allCases, title: { $0.rawValue },
                                    sort: { column in
                                        if tab == .people || tab == .teams, let sort = column.sort,
                                           !(posLimited && sort.needsAllPos) { savedSort = sort.rawValue }
                                    },
                                    firstTitle: tab == .products ? "Sản phẩm" : unit,
                                    scope: periodLabel(d),
                                    nameWidth: 148,
                                    rowHeight: 54) { row in
                    if row.id == "__total" { Text(row.name).mtFont(.cardHeader) }
                    else if tab == .time { Text(row.name).mtFont(.body) }
                    else {
                        Button { pick(row.id) } label: {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(row.name).mtFont(.body).fixedSize(horizontal: false, vertical: true)
                                if let sub = row.sub { Text(sub).mtFont(.caption).foregroundStyle(Palette.muted) }
                            }.foregroundStyle(row.active ? Palette.brand : Palette.ink)
                        }.buttonStyle(.bam)
                    }
                } cell: { row, column in Text(column.text(row.m, blocked: posLimited, hideMoney: hideMoney)) }
                .clipShape(.rect(cornerRadius: MT.rCard))
                .cardSurface(radius: MT.rCard)
                if rows.count > 12 {
                    Button { withAnimation(.snappy) { showAll.toggle() } } label: {
                        Text(showAll ? "Thu gọn" : "Xem tất cả \(rows.count) dòng").mtFont(.body).foregroundStyle(Color.brand).frame(maxWidth: .infinity)
                    }.buttonStyle(.bam)
                }
            }
        }
        .padding(.top, 4)
        #if DEBUG
        .id("mkt-tach")
        #endif
        .onChange(of: tab) { showAll = false }
    }

    private func rowsFor(_ d: API.MktAnalytics) -> [Row] {
        var teamName: [String: String] = [:]
        for t in d.teams where teamName[t.id] == nil { teamName[t.id] = t.name }
        var r: [Row] = []
        switch tab {
        case .people:
            // S1.1: Dòng nhân viên chỉ ghi tên (mã NV + tên), bỏ dòng phụ tên team bên dưới.
            for x in d.people where teamId == nil || marketerId != nil || x.picked {
                r.append(Row(id: x.id, name: x.name, sub: nil, m: x.m, active: x.id == marketerId, dim: marketerId != nil && x.id != marketerId))
            }
        case .teams:
            for x in d.teams { r.append(Row(id: x.id, name: x.name, sub: "\(Fmt.int(x.people)) marketer", m: x.m, active: x.id == teamId && marketerId == nil)) }
        case .products:
            for x in d.products {
                var sub: String? = nil
                if x.linked { sub = "Khớp đơn: " + x.matched.prefix(3).joined(separator: ", ") }
                else if !x.product.isEmpty { sub = "Chưa khớp nhãn / sản phẩm nào trên đơn Pancake" }
                r.append(Row(id: x.product, name: Self.productName(x.product), sub: sub, m: x.m, active: x.product == product))
            }
        case .time:
            for x in d.timeline.reversed() { r.append(Row(id: x.key, name: Fmt.bucketLabel(x.key, d.bucket), m: x.m)) }
        }
        if tab == .people || tab == .teams {
            r.sort { a, b in
                let names = a.name.compare(b.name, locale: Locale(identifier: "vi_VN"))
                if effectiveSort == .name {
                    if names != .orderedSame { return names == .orderedAscending }
                } else {
                    let av = effectiveSort.value(a.m), bv = effectiveSort.value(b.m)
                    switch (av, bv) {
                    case let (x?, y?) where x != y: return effectiveSort.ascending ? x < y : x > y
                    case (_?, nil): return true
                    case (nil, _?): return false
                    default: break
                    }
                }
                if a.m.phones != b.m.phones { return a.m.phones > b.m.phones }
                if names != .orderedSame { return names == .orderedAscending }
                return a.id < b.id
            }
        }
        return r
    }
    private func pick(_ id: String) {
        switch tab {
        // Bản 31: bấm tên marketer / team mở trang riêng (trước chỉ lọc ngầm phía sau phiếu, nhìn như bấm không ra gì).
        case .people:
            if moTrang(id, team: false) { return }
            teamId = nil; marketerId = id == marketerId ? nil : id
        case .teams:
            if moTrang(id, team: true) { return }
            marketerId = nil; teamId = id == teamId ? nil : id
        case .products: product = id == product ? nil : id
        case .time: break
        }
    }

    /// Đóng phiếu rồi mở trang riêng của marketer / team. false: không mở được (không có đường đi, hoặc đang ở đúng trang đó).
    private func moTrang(_ id: String, team: Bool) -> Bool {
        guard let nav, !id.isEmpty else { return false }
        if khoaLoc, (team ? teamId : marketerId) == id { detailTab = nil; return true }
        let ten = team ? (data?.teams.first { $0.id == id }?.name ?? "Team") : (data?.people.first { $0.id == id }?.name ?? "Marketer")
        let q = XemQuery(loai: team ? .mktTeam : .mktNguoi, id: id, ten: ten, dept: "mkt")
        detailTab = nil
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(300))
            nav.push(.xem(q))
        }
        return true
    }

    // MARK: Chữ phụ

    static func productName(_ p: String) -> String { p.isEmpty ? "Chưa ghi sản phẩm" : p }
    /// Dòng bảng theo người (kỳ đang chọn hoặc cả tháng); bấm một người mở đơn đúng phạm vi của bảng đó.
    private func mktItems(_ people: [API.RoasPerson], source: API.MktAnalytics, coNew: Bool, goals: [String: Double]) -> [PersonKpiItem] {
        let so: (API.RoasPerson) -> Double = { coNew ? ($0.m.newNet ?? 0) : $0.m.net }
        return people.sorted { so($0) > so($1) }.map { p in
            PersonKpiItem(
                id: p.id,
                rawName: p.name,
                achieved: so(p),
                goal: goals[p.id],
                orderQuery: OrderQuery(
                    start: source.period.start,
                    end: source.period.end,
                    posIds: pos.isEmpty ? [] : [pos],
                    group: "closed",
                    basis: "created",
                    title: coNew ? "Đơn DT New · \(p.name)" : "Đơn MKT · \(p.name)",
                    team: coNew ? "sale" : "all",
                    marketerId: p.id,
                    mktOnly: true
                )
            )
        }
    }
    private func periodLabel(_ d: API.MktAnalytics) -> String {
        "\(period.title) · \(Fmt.dayRange(d.period.start, d.period.end))" + (filtered ? " · đang lọc" : "")
    }
    private func source(_ d: API.MktAnalytics) -> String {
        var s = "Chi phí quảng cáo từ Google Sheet CPQC Daily (và chi phí nhập tay trên web), chia theo \(posScope). Số về, đơn lên từ đơn Pancake có Marketer tạo trong kỳ; đơn chốt và doanh thu MKT là đơn có Marketer tạo trong kỳ và đã xác nhận, tính theo ngày tạo đơn, sau giảm giá, gồm cả đơn hủy hoặc hoàn sau đó; \(posScope). Chi phí mỗi số, mỗi đơn chỉ tính marketer có chi phí\(posLimited ? ", và chỉ tính khi xem mọi POS" : ""). So với kỳ trước \(Fmt.dayRange(d.previous.start, d.previous.end))"
        if let c = d.previous.cutoff { s += " tới \(c)" }
        if let u = d.previous.costUntil, u < d.previous.end { s += "; hôm nay chưa có chi phí nên chi phí kỳ trước tính tới hết \(Fmt.day(u))" }
        return s + "."
    }

    // MARK: Tải số

    @MainActor private func load() async {
        let k = key, r = period.range, p = pos, ids = pos.isEmpty ? [] : [pos], mid = marketerId, tid = teamId, prod = product
        gen += 1; let g = gen
        loading = true; defer { if g == gen { loading = false } }
        let trace = LoadTrace("marketing", requests: 1)
        defer { trace.end(cancelled: Task.isCancelled || k != key) }
        do {
            let todayYMD = VNDate.string(.now)
            let kpiYM = String(todayYMD.prefix(7))
            let mStart = kpiYM + "-01"
            let mEnd = todayYMD
            let needMonthPeople = (r.0 != mStart || r.1 != mEnd || mid != nil || tid != nil || prod != nil)
            async let tReq: API.Targets? = try? API.targets(month: kpiYM)
            async let mPeopleReq: API.MktAnalytics? = needMonthPeople
                ? (try? API.mktAnalytics(start: mStart, end: mEnd, posIds: ids, marketerId: nil, teamId: nil, product: nil))
                : nil
            let d = try await trace.run { try await API.mktAnalytics(start: r.0, end: r.1, posIds: ids, marketerId: mid, teamId: tid, product: prod) }
            let loadedTargets = await tReq
            let loadedMonthPeople = await mPeopleReq
            guard k == key else { return }
            data = d
            monthPeopleData = needMonthPeople ? loadedMonthPeople : d
            targets = loadedTargets; dataKey = k; dataPos = p; error = nil; chan = false
            #if DEBUG
            if MktNvTour.active {
                print("[MKTQ] path=\(API.mktAnalyticsPath(start: r.0, end: r.1, posIds: ids, marketerId: mid, teamId: tid, product: prod))")
                MktNvTour.marketing = true; MktNvTour.done = true; tourNumbers()
                // R-POS: tổng doanh thu MKT của POS đang xem, để so chọn một POS với Mọi POS.
                print("[UIPOS] mkt pos=\(p.isEmpty ? "tat-ca" : p) dt=\(Fmt.int(d.current.net)) don=\(Fmt.int(d.current.closed))")
            }
            #endif
        } catch {
            guard k == key, !Task.isCancelled, let text = ChanQuyen.cauMkt(error) else { return }
            self.error = text
            chan = ChanQuyen.la403(error)
            // 403: không giữ số cũ của bộ lọc khác dưới câu "Không có số".
            if dataKey != k || chan { data = nil; dataPos = "" }
            #if DEBUG
            if MktNvTour.active { MktNvTour.failed = true; print("[MKT] moc=loi-tai") }
            #endif
        }
    }
    #if DEBUG
    private func tourNumbers() {
        guard let data else { return }
        let values = rowsFor(data).prefix(3).map { MktNvTour.number(effectiveSort.value($0.m)) }.joined(separator: ",")
        print("[MKT] tach sort=\(effectiveSort.rawValue) pos=\(pos.isEmpty ? "all" : pos) dau=\(values)")
        fflush(stdout)
    }
    private func tourTap(_ stage: String) {
        if stage == "open-mkt-rank" { detailTab = .people; return }
        if stage == "close-mkt-rank" { detailTab = nil; return }
        guard MktNvTour.active else { return }
        switch stage {
        case "mkt-pos": posBinding.wrappedValue = PosBreakdown.order.first ?? ""; return
        case "mkt-tat-ca-pos": tourSortMenu = false; posBinding.wrappedValue = ""; return
        case "mkt-xep-doanh-thu":
            tab = .people; savedSort = MktSort.net.rawValue
            DebugTap.shared.tap("cuon:mkt-tach")
            MktNvTour.done = true
        case "mkt-xep-khoa":
            tourSortMenu = true
            Task { @MainActor in
                try? await Task.sleep(for: .seconds(2))
                MktNvTour.done = true
            }
            return
        case "mkt-xep-cp-so": tab = .people; savedSort = MktSort.cpl.rawValue; MktNvTour.done = true
        default: return
        }
        Task { @MainActor in await Task.yield(); tourNumbers() }
    }
    #endif
}

// MARK: Thẻ số

/// Ô số lớn (doanh thu MKT, chi phí quảng cáo) có dải màu trên đầu như web; chạm xem cách tính.
private struct MktBig: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    @Environment(\.thinking) private var thinking
    let icon: String; let tint: Color; let label: String; let value: String
    var delta: String? = nil; var upIsGood = true; let sub: String
    let tap: () -> Void
    var body: some View {
        Button(action: tap) {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 6) {
                    MetricIcon(icon, size: 12).foregroundStyle(tint)
                        .frame(width: 26, height: 26).background(tint.opacity(0.14), in: .rect(cornerRadius: 14))
                    Text(label).mtFont(.body).foregroundStyle(.white.opacity(0.86)).lineLimit(1).minimumScaleFactor(0.8)
                }
                Text(hideMoney ? "••• tr ₫" : value).mtFont(.heroNumber).foregroundStyle(Color.ink).monospacedDigit()
                    .lineLimit(1).minimumScaleFactor(0.6).rolling(hideMoney ? "••• tr ₫" : value)
                    .loadingPlaceholder(thinking)
                if let delta, !hideMoney { MktDelta(text: delta, good: delta.hasPrefix("-") ? !upIsGood : upIsGood).loadingPlaceholder(thinking) }
                if !hideMoney { Text(sub).mtFont(.caption).foregroundStyle(.white.opacity(0.86)).fixedSize(horizontal: false, vertical: true) }
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, alignment: .topLeading)
            .heroSurface()
            .contentShape(.rect)
        }.buttonStyle(.bam)
    }
}

/// Chi phí mỗi số (to, màu chanh) và chi phí mỗi đơn chốt trên nền xanh đậm như thẻ ở Trang chủ; giảm là tốt.
private struct CostCard: View {
    @Environment(\.thinking) private var thinking
    let now: API.RoasMetrics; let prev: API.RoasMetrics
    /// Đang xem một số POS: chi phí là của mọi POS nên không chia được.
    var blocked = false
    let lead: () -> Void; let closed: () -> Void
    var body: some View {
        let cpl = blocked ? nil : now.costPerLead, cpc = blocked ? nil : now.costPerClosed
        HStack(alignment: .top, spacing: 0) {
            Button(action: lead) {
                VStack(alignment: .leading, spacing: 4) {
                    head("Chi phí mỗi số")
                    Text(Fmt.shortVnd(cpl)).mtFont(.cardMetric).foregroundStyle(Palette.ink)
                        .monospacedDigit().lineLimit(1).minimumScaleFactor(0.6).rolling(Fmt.shortVnd(cpl))
                        .loadingPlaceholder(thinking)
                    if let d = cpl.flatMap({ Fmt.delta($0, prev.costPerLead) }) { MktDelta(text: d, good: d.hasPrefix("-"), onDark: false) }
                    Text(blocked ? "Chưa tách chi phí riêng từng POS (chọn Tất cả POS để xem)" : cpl.map { "Mỗi số về tốn \(Fmt.money($0)) quảng cáo" } ?? "Cần chi phí trong kỳ để tính")
                        .mtFont(.caption).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
            }.buttonStyle(.bam)
            Rectangle().fill(Palette.line).frame(width: 1).padding(.horizontal, 12)
            Button(action: closed) {
                VStack(alignment: .leading, spacing: 4) {
                    head("Chi phí mỗi đơn chốt")
                    Text(Fmt.shortVnd(cpc)).mtFont(.cardMetric).foregroundStyle(Palette.ink)
                        .monospacedDigit().lineLimit(1).minimumScaleFactor(0.6).rolling(Fmt.shortVnd(cpc))
                        .loadingPlaceholder(thinking)
                    if let d = cpc.flatMap({ Fmt.delta($0, prev.costPerClosed) }) { MktDelta(text: d, good: d.hasPrefix("-"), onDark: false) }
                    Text("\(Fmt.int(now.closed)) đơn chốt").mtFont(.caption).foregroundStyle(Palette.muted)
                }
                .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
            }.buttonStyle(.bam)
        }
        .padding(MT.cardPad).cardSurface()
    }
    private func head(_ t: String) -> some View {
        HStack(spacing: 4) {
            Text(t).mtFont(.body).lineLimit(1).minimumScaleFactor(0.8)
            Ico("info.circle").mtFont(.caption)
        }.foregroundStyle(Palette.muted)
    }
}

/// Viên tăng / giảm so kỳ trước; good quyết định màu (chi phí tăng là đỏ như web).
private struct MktDelta: View {
    let text: String; let good: Bool; var onDark = false
    var body: some View {
        let up = !text.hasPrefix("-")
        let color: Color = onDark ? (good ? Color.lime : Color.mtDangerInk) : (good ? .good : .bad)
        HStack(spacing: 3) {
            Ico(up ? "arrowtriangle.up.fill" : "arrowtriangle.down.fill").font(.system(size: 8))
            Text(text).mtFont(.caption)
        }
        .foregroundStyle(color).padding(.horizontal, 7).padding(.vertical, 3)
        .background(onDark ? Color.mtSurfaceCell : color.opacity(0.1), in: .capsule)
    }
}

/// Một dòng ở bảng Tách theo: tên, số về, đơn chốt và doanh thu; thanh chi phí (cam) cạnh số về (xanh ngọc); chi phí, chi phí mỗi số, mỗi đơn.
private struct MktRowView: View {
    let row: String; let sub: String?; let m: API.RoasMetrics; let maxCost: Double; let maxPhones: Double
    let active: Bool; let dim: Bool; let rank: Int?
    /// false khi đang xem một số POS: chi phí là của mọi POS nên không chia cho số về / đơn.
    var ratios = true
    var sort: MktSort = .phones
    private var primary: String {
        switch sort {
        case .name, .phones: return "\(Fmt.int(m.phones)) số"
        case .closed: return "\(Fmt.int(m.closed)) đơn"
        case .roas: return Fmt.roas(m.roas)
        default: return sort.value(m).map { Fmt.short($0) } ?? "—"
        }
    }
    private var secondary: String {
        var parts: [String] = []
        if sort != .phones && sort != .name { parts.append("\(Fmt.int(m.phones)) số") }
        if sort != .closed { parts.append("\(Fmt.int(m.closed)) đơn") }
        if sort != .net { parts.append(Fmt.short(m.net)) }
        return parts.joined(separator: " · ")
    }
    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            if let rank { Medal(rank: rank) }
            VStack(alignment: .leading, spacing: 5) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    if active { Ico("checkmark.circle.fill").mtFont(.body).foregroundStyle(Color.brand) }
                    VStack(alignment: .leading, spacing: 1) {
                        Text(row).mtFont(.body).foregroundStyle(Color.ink).lineLimit(1)
                        if let sub { Text(sub).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1) }
                    }
                    Spacer(minLength: 4)
                    VStack(alignment: .trailing, spacing: 1) {
                        Text(primary).mtFont(.body).foregroundStyle(Color.ink).monospacedDigit()
                        Text(secondary).mtFont(.caption).foregroundStyle(Color.good).monospacedDigit()
                    }
                }
                VStack(spacing: 3) {
                    Bar(value: m.cost / maxCost, tint: Palette.mtWarningInk, height: 5)
                    Bar(value: m.phones / maxPhones, tint: Palette.teal, height: 5)
                }
                Text(ratios ? "Chi phí \(Fmt.short(m.cost)) · CP/số \(m.costPerLead.map { Fmt.short($0) } ?? "—") · CP/đơn \(m.costPerClosed.map { Fmt.short($0) } ?? "—")" : "CPQC chưa tách riêng theo POS")
                    .mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1).minimumScaleFactor(0.85).monospacedDigit()
            }
        }
        .padding(12)
        .background(active ? Color.brandSoft : Color.clear)
        .opacity(dim ? 0.55 : 1)
        .contentShape(.rect)
    }
}

// MARK: Biểu đồ

/// Số về (cột xanh dương CSKH) và đơn chốt (đường xanh lá, tỷ lệ trục phải) theo ngày / tuần / tháng; chạm hoặc kéo để xem chi phí từng ngày.
private struct MktChart: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let points: [API.RoasPoint]; let bucket: String
    /// Chỉ xem một số POS: chi phí là của mọi POS nên không chia cho số về.
    var blocked = false
    @State private var picked: Date?
    private struct P: Identifiable { let id: String; let date: Date; let phones: Double; let closed: Double; let p: API.RoasPoint }
    private var unit: Calendar.Component { bucket == "month" ? .month : bucket == "week" ? .weekOfYear : .day }
    private var word: String { bucket == "week" ? "tuần" : bucket == "month" ? "tháng" : "ngày" }
    private static func date(_ key: String) -> Date? {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = VNDate.tz
        let p = key.split(separator: "-").compactMap { Int($0) }
        guard p.count >= 2 else { return nil }
        return cal.date(from: DateComponents(year: p[0], month: p[1], day: p.count > 2 ? p[2] : 1, hour: 12))
    }
    private var rows: [P] { points.compactMap { x in Self.date(x.key).map { P(id: x.key, date: $0, phones: x.m.phones, closed: x.m.closed, p: x) } } }
    private var selected: P? {
        guard let picked else { return nil }
        return rows.min { abs($0.date.timeIntervalSince(picked)) < abs($1.date.timeIntervalSince(picked)) }
    }
    var body: some View {
        let list = rows
        if list.count > 1 {
            let maxPhones = max(1, list.map(\.phones).max() ?? 1)
            let maxClosed = list.map(\.closed).max() ?? 0
            let closedScale: Double = (maxClosed > 0 && maxPhones > maxClosed * 1.8) ? (maxPhones * 0.78 / maxClosed) : 1.0
            let totalPhones = list.reduce(0) { $0 + $1.phones }
            let totalClosed = list.reduce(0) { $0 + $1.closed }
            // Bản 29 (D1): đỉnh cao nhất đang vẽ (cột số về, đường đơn chốt đã đổi tỷ lệ), để giữ thang trục dọc lúc cột mọc.
            let dinh = max(list.map(\.phones).max() ?? 0, maxClosed * closedScale)
            Panel {
                HStack {
                    Text("Số về và đơn chốt theo \(word)").mtFont(.cardHeader).foregroundStyle(Color.ink)
                    Spacer()
                    Text(closedScale > 1.01 ? "trái: số · phải: đơn" : "số / đơn").mtFont(.caption).foregroundStyle(Color.inkSoft)
                }
                HStack(spacing: 12) {
                    legend(Palette.cskh, "Số về (\(Fmt.int(totalPhones)))")
                    legend(.good, "Đơn chốt (\(Fmt.int(totalClosed)))")
                    Spacer()
                }
                if let s = selected {
                    let m = s.p.m
                    let costText = hideMoney ? "•••" : Fmt.short(m.cost)
                    let cplText = hideMoney ? "•••" : (m.costPerLead.map { Fmt.short($0) } ?? "—")
                    Text("\(Fmt.bucketLabel(s.id, bucket)): \(Fmt.int(m.phones)) số · \(Fmt.int(m.closed)) đơn chốt" + (blocked ? "" : " · chi phí \(costText) · CP/số \(cplText)"))
                        .mtFont(.caption).foregroundStyle(Color.ink).monospacedDigit().lineLimit(2)
                } else {
                    Text("Chạm hoặc kéo trên biểu đồ để xem chi tiết từng \(word).").mtFont(.caption).foregroundStyle(Color.inkSoft)
                }
                // Bản 29 (D1): cột và đường mọc từ 0 một lần cho mỗi bộ số. `t` chỉ nhân vào hình lúc đang chạy; đứng yên là 1.
                TuVe(khoa: KhoaVe.cua("mkt-so-ve", nhan: list.map(\.id), so: list.map(\.phones) + list.map(\.closed))) { t in
                Chart {
                    ForEach(list) { r in
                        BarMark(x: .value("Ngày", r.date, unit: unit), y: .value("Số về", r.phones * t))
                            .foregroundStyle(Palette.cskh.opacity(0.75)).cornerRadius(3)
                    }
                    ForEach(list) { r in
                        let scaledClosed = r.closed * closedScale * t
                        LineMark(x: .value("Ngày", r.date, unit: unit), y: .value("Đơn chốt", scaledClosed))
                            .foregroundStyle(Color.good).lineStyle(StrokeStyle(lineWidth: 2.4, lineCap: .round))
                            .interpolationMethod(.monotone)
                        PointMark(x: .value("Ngày", r.date, unit: unit), y: .value("Đơn chốt", scaledClosed))
                            .foregroundStyle(Color.good).symbolSize(selected?.id == r.id ? 42 : 18)
                    }
                    if let s = selected {
                        RuleMark(x: .value("Ngày", s.date, unit: unit)).foregroundStyle(Color.ink.opacity(0.25)).lineStyle(StrokeStyle(lineWidth: 1, dash: [3, 3]))
                    }
                    // Vạch vô hình ở đỉnh: thang trục dọc đứng yên trong lúc cột mọc.
                    RuleMark(y: .value("Đỉnh", dinh)).foregroundStyle(.clear).accessibilityHidden(true)
                }
                .chartXSelection(value: $picked)
                .chartXAxis {
                    AxisMarks(values: .automatic(desiredCount: 5)) { value in
                        AxisGridLine().foregroundStyle(Palette.line)
                        AxisValueLabel { if let date = value.as(Date.self) { Text(Fmt.bucketLabel(VNDate.string(date), bucket)) } }
                    }
                }
                .chartYAxis {
                    AxisMarks(position: .leading) { value in
                        AxisGridLine().foregroundStyle(Palette.line)
                        AxisValueLabel { if let amount = value.as(Double.self) { Text(Fmt.int(amount)) } }
                    }
                    if closedScale > 1.01 {
                        AxisMarks(position: .trailing) { value in
                            AxisValueLabel {
                                if let amount = value.as(Double.self) {
                                    Text(Fmt.int(amount / closedScale)).foregroundStyle(Color.good)
                                }
                            }
                        }
                    }
                }
                .frame(height: 195)
                }
                // Bản 29 (D2): sang điểm mới rung một lần.
                .sensoryFeedback(.selection, trigger: selected?.id)
            }
        }
    }
    private func legend(_ c: Color, _ t: String) -> some View {
        HStack(spacing: 4) { RoundedRectangle(cornerRadius: 2).fill(c).frame(width: 10, height: 10); Text(t).mtFont(.caption).foregroundStyle(Color.inkSoft) }
    }
}
