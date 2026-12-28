import SwiftUI

extension API {
    /// Only the aggregate fields are decoded; customer orders and filter options are ignored.
    struct MarketingRankRow: Decodable, Identifiable {
        let marketerId: String?
        let marketerName: String?
        let marketingTeamId: String?
        let marketingTeamName: String?
        let marketerCount: Double
        let values: [String: Double]
        var id: String { marketerId ?? marketingTeamId ?? "" }
        var name: String { marketerName ?? marketingTeamName ?? "—" }
        struct Key: CodingKey {
            let stringValue: String
            var intValue: Int? { nil }
            init?(stringValue: String) { self.stringValue = stringValue }
            init?(intValue: Int) { return nil }
        }
        static let fields = ["orders", "phones", "net", "createdOrders", "createdPhones", "confirmedOrders", "confirmationRate", "shippedOrders", "deliveredOrders", "deliveryRate", "returnedOrders", "cancelledOrders", "refundNet", "netAfterRefund", "newOrders", "newNet", "newAfterRefund", "cskhOrders", "cskhNet", "cskhAfterRefund", "averageOrder", "revenuePerPhone"]
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: Key.self)
            func text(_ key: String) throws -> String? { try c.decodeIfPresent(String.self, forKey: Key(stringValue: key)!) }
            marketerId = try text("marketerId"); marketerName = try text("marketerName")
            marketingTeamId = try text("marketingTeamId"); marketingTeamName = try text("marketingTeamName")
            marketerCount = try c.decodeIfPresent(Double.self, forKey: Key(stringValue: "marketerCount")!) ?? 0
            var numbers: [String: Double] = [:]
            for field in Self.fields {
                let value = try c.decodeIfPresent(Double.self, forKey: Key(stringValue: field)!)
                if let value { numbers[field] = value }
                else if !["confirmationRate", "deliveryRate", "averageOrder", "revenuePerPhone"].contains(field) { numbers[field] = 0 }
            }
            values = numbers
        }
        func n(_ field: String) -> Double { values[field] ?? 0 }
    }
    struct MarketingRankReport: Decodable {
        let summary: MarketingRankRow
        let byMarketer: [MarketingRankRow]
        let byTeam: [MarketingRankRow]
        let definitions: [String: String]
    }
    static func marketingRankPath(start: String, end: String, pos: String, team: String?) -> String {
        "/api/reports/marketing?start=\(queryValue(start))&end=\(queryValue(end))&posIds=\(queryValue(pos))&basis=confirmed&stage=confirmed&marketingTeamId=\(queryValue(team ?? "__all"))"
    }
}

enum MarketingRankSort: String, CaseIterable {
    case name, team, created, phones, confirmed, rate, orders, net, newNet, cskhNet, refund, afterRefund, perPhone, aov, shipped, delivered, delivery, returned
    var title: String { MarketingRankTerms.sorts[Self.allCases.firstIndex(of: self)!] }
    var field: String {
        switch self {
        case .name, .team: return ""
        case .created: return "createdOrders"
        case .phones: return "createdPhones"
        case .confirmed: return "confirmedOrders"
        case .rate: return "confirmationRate"
        case .orders: return "orders"
        case .net: return "net"
        case .newNet: return "newNet"
        case .cskhNet: return "cskhNet"
        case .refund: return "refundNet"
        case .afterRefund: return "netAfterRefund"
        case .perPhone: return "revenuePerPhone"
        case .aov: return "averageOrder"
        case .shipped: return "shippedOrders"
        case .delivered: return "deliveredOrders"
        case .delivery: return "deliveryRate"
        case .returned: return ""
        }
    }
    var money: Bool { [.net, .newNet, .cskhNet, .refund, .afterRefund, .perPhone, .aov].contains(self) }
    func value(_ row: API.MarketingRankRow) -> Double? {
        self == .returned ? row.n("returnedOrders") + row.n("cancelledOrders") : row.values[field]
    }
    func display(_ row: API.MarketingRankRow, full: Bool = false, hideMoney: Bool = false) -> String {
        if self == .returned { return "\(Fmt.int(row.n("returnedOrders"))) / \(Fmt.int(row.n("cancelledOrders")))" }
        if self == .name { return row.name }
        if self == .team { return row.marketingTeamName ?? "—" }
        if self == .rate || self == .delivery { return Fmt.pct(value(row)) }
        guard let v = value(row) else { return "—" }
        if money && hideMoney { return full ? "••••••" : "•••" }
        return money ? (full ? Fmt.money(v) : Fmt.short(v)) : Fmt.int(v)
    }
}

struct MarketingRank: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let period: Period
    let pos: String
    let teamId: String?
    let marketerId: String?
    let productFiltered: Bool
    let refresh: Int
    let pick: (String, Bool) -> Void
    @State private var team = false
    @State private var sort: MarketingRankSort = .net
    @State private var showAll = false
    @State private var data: API.MarketingRankReport?
    @State private var dataKey = ""
    @State private var error: String?
    @State private var gen = 0
    @State private var selected: API.MarketingRankRow?
    @State private var loading = false
    private var path: String { let r = period.range; return API.marketingRankPath(start: r.0, end: r.1, pos: pos, team: teamId) }
    private var key: String { path + "|\(refresh)" }
    private var effectiveSort: MarketingRankSort { team && sort == .team ? .name : sort }
    private var sortTitle: String { team && effectiveSort == .name ? MarketingRankTerms.teamName : effectiveSort.title }
    private var rows: [API.MarketingRankRow] {
        let input = team ? data?.byTeam : data?.byMarketer
        return (input ?? []).sorted { a, b in
            let s = effectiveSort
            if s == .name || s == .team {
                let an = s == .team ? a.marketingTeamName ?? "" : a.name
                let bn = s == .team ? b.marketingTeamName ?? "" : b.name
                let comparison = an.compare(bn, locale: Locale(identifier: "vi_VN"))
                if comparison != .orderedSame { return comparison == .orderedAscending }
            } else {
                switch (s.value(a), s.value(b)) {
                case let (x?, y?) where x != y: return x > y
                case (_?, nil): return true
                case (nil, _?): return false
                default: break
                }
            }
            if a.n("net") != b.n("net") { return a.n("net") > b.n("net") }
            return a.id < b.id
        }
    }
    var body: some View {
        Panel {
            Text(team ? MarketingRankTerms.teamTitle : MarketingRankTerms.title).font(.headline)
            Text(MarketingRankTerms.subtitle).font(.caption).foregroundStyle(Color.inkSoft)
            if productFiltered { Text(MarketingRankTerms.productNote).font(.caption).foregroundStyle(Color.inkSoft) }
            Segmented(selection: $team, options: [(true, MarketingRankTerms.byTeam), (false, MarketingRankTerms.byPerson)])
            Menu {
                ForEach(MarketingRankSort.allCases.filter { !team || $0 != .team }, id: \.self) { s in
                    Button(team && s == .name ? MarketingRankTerms.teamName : s.title) { sort = s }
                }
            } label: { Text("Xếp theo: \(sortTitle) ▾").font(.subheadline) }
            if let error { StateView(error: error, compact: true) { await load() } }
            if let d = data {
                // S11.4: Ghi rõ phạm vi "Tổng đơn duy nhất" (đơn có gắn Marketer đã xác nhận theo ngày chốt trong kỳ & POS đang chọn).
                MTMetricHeroCard(
                    label: "Tổng đơn duy nhất (đã xác nhận)",
                    value: Fmt.int(d.summary.n("orders")),
                    scope: "Đơn có gắn Marketer đã xác nhận theo ngày chốt · \(period.title) · \(pos.isEmpty ? "Mọi POS" : (PosBreakdown.names[pos] ?? pos))"
                )
                if rows.isEmpty { Text(team ? MarketingRankTerms.emptyTeam : MarketingRankTerms.emptyPerson).font(.caption).foregroundStyle(Color.inkSoft) }
                else {
                    let maxVal = max(1, rows.compactMap { effectiveSort.value($0) ?? $0.n("net") }.max() ?? 1)
                    VStack(spacing: 0) {
                        ForEach(Array(rows.prefix(showAll ? rows.count : 12).enumerated()), id: \.element.id) { i, row in
                            Button { selected = row } label: { rankRow(row, index: i, maxVal: maxVal) }
                                .buttonStyle(.bam)
                                .mtGreenRow(index: i, showTop: i == 0, showBottom: true)
                                .dongThu(i)
                        }
                    }
                    .clipShape(.rect(cornerRadius: 14))
                    .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(Palette.mtRowDivider, lineWidth: 0.8))
                    .dongTruot(rows.prefix(showAll ? rows.count : 12).map(\.id))
                }
                if rows.count > 12 { Button(showAll ? "Thu gọn" : "Xem tất cả \(Fmt.int(Double(rows.count))) dòng") { showAll.toggle() } }
                if effectiveSort != .name && effectiveSort != .team {
                    let sumTitle = effectiveSort == .net ? "Tổng doanh số" : "Tổng \(effectiveSort.title.lowercased())"
                    Text("\(sumTitle): \(display(effectiveSort, d.summary))").font(.caption).foregroundStyle(Color.inkSoft)
                }
                DisclosureGroup(MarketingRankTerms.definitions) {
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(Self.orderedDefinitions(d.definitions), id: \.key) { item in
                            (Text(item.label + ": ").fontWeight(.semibold).foregroundStyle(Palette.ink)
                             + Text(item.text).foregroundStyle(Palette.muted))
                                .mtFont(.caption)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                    .padding(.top, 6)
                }
            } else if error == nil { Skeleton(height: 160) }
        }
        .environment(\.thinking, loading)
        .task(id: key) { await load() }
        .onChange(of: team) { showAll = false; if team && sort == .team { sort = .net } }
        .sheet(item: $selected) { row in detail(row) }
        #if DEBUG
        .id("mkt-hang")
        .onChange(of: DebugTap.shared.tick) { _, _ in
            guard MktNvTour.active else { return }
            switch DebugTap.shared.target {
            case "mkt-hang":
                guard data != nil, !loading else { return }
                sort = .net; DebugTap.shared.tap("cuon:mkt-hang")
            case "mkt-hang-tl": sort = .rate
            case "mkt-hang-team": team = true
            case "mkt-hang-chi-tiet":
                team = false
                guard let row = data?.byMarketer.sorted(by: { a, b in
                    let av = a.values["confirmationRate"], bv = b.values["confirmationRate"]
                    if av != bv { return (av ?? -.infinity) > (bv ?? -.infinity) }
                    if a.n("net") != b.n("net") { return a.n("net") > b.n("net") }
                    return a.id < b.id
                }).first else { MktNvTour.failed = true; return }
                selected = row
            case "mkt-hang-xem-rieng":
                guard let row = selected else { MktNvTour.failed = true; return }
                selected = nil
                Task { @MainActor in await Task.yield(); pick(row.id, false) }
                return
            default: return
            }
            Task { @MainActor in await Task.yield(); tourNumbers(); MktNvTour.done = true }
        }
        #endif
    }
    private func rankRow(_ row: API.MarketingRankRow, index: Int, maxVal: Double) -> some View {
        // S9.7 + S14 + S9.5: Khuôn hàng 2 tầng không cuộn ngang, BỎ cột số thứ tự Medal, tên không bao giờ cắt "…".
        let val = effectiveSort.value(row) ?? row.n("net")
        let ratio = min(1.0, max(0.04, val / max(1, maxVal)))
        return VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .top, spacing: 8) {
                MTPersonNameCell(
                    rawName: row.name,
                    rankBadge: index < 3 ? index + 1 : nil,
                    subtitle: team ? "\(Fmt.int(row.marketerCount)) marketer" : nil,
                    fontSize: 14.5
                )
                Text(display(effectiveSort, row))
                    .font(.system(size: 14.5, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(Palette.ink)
                    .soLan(display(effectiveSort, row))
            }
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(Palette.mtKpiTrack).frame(height: 5.5)
                    MocKhiHien { t in Capsule().fill(Palette.mtKpiGreen).frame(width: max(6, geo.size.width * ratio) * t, height: 5.5) }
                }
            }
            .frame(height: 5.5)
            HStack {
                Text(secondary(row))
                    .font(.system(size: 12, weight: .medium, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(Color.inkSoft)
                Spacer(minLength: 0)
            }
        }
        .foregroundStyle(Color.ink)
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .contentShape(.rect)
        .background(!team && row.marketerId == marketerId ? Color.brandSoft : Color.clear)
    }
    private func secondary(_ row: API.MarketingRankRow) -> String {
        let phones = "SĐT \(Fmt.int(row.n("createdPhones")))"
        return (effectiveSort == .net ? phones : "Doanh thu \(display(.net, row))") + " · " + (effectiveSort == .rate ? phones : "Tỷ lệ XN \(Fmt.pct(row.values["confirmationRate"]))")
    }
    private static let definitionOrder: [(key: String, label: String)] = [
        ("orders", "Đơn duy nhất (đã XN)"),
        ("phones", "SĐT đã xác nhận"),
        ("createdOrders", "Đơn tạo"),
        ("createdPhones", "SĐT tạo"),
        ("confirmedOrders", "Đơn xác nhận"),
        ("confirmationRate", "Tỷ lệ xác nhận"),
        ("net", "Doanh thu MKT"),
        ("newOrders", "Đơn New"),
        ("newNet", "Doanh thu New"),
        ("newAfterRefund", "DT New sau hoàn hủy"),
        ("cskhOrders", "Đơn CSKH"),
        ("cskhNet", "Doanh thu CSKH"),
        ("cskhAfterRefund", "DT CSKH sau hoàn hủy"),
        ("refundNet", "Giá trị hoàn hủy"),
        ("netAfterRefund", "DT sau hoàn hủy"),
        ("averageOrder", "Giá trị TB đơn"),
        ("revenuePerPhone", "Doanh thu / SĐT"),
        ("shippedOrders", "Đơn đã gửi"),
        ("deliveredOrders", "Đơn giao thành công"),
        ("deliveryRate", "Tỷ lệ giao thành công"),
        ("returnedOrders", "Đơn hoàn"),
        ("cancelledOrders", "Đơn hủy"),
        ("otherOrders", "Đơn khác"),
        ("otherNet", "Doanh thu khác"),
        ("marketerCount", "Số marketer"),
        ("basis", "Mốc ngày"),
        ("stage", "Bước tính"),
    ]
    private static func orderedDefinitions(_ dict: [String: String]) -> [(key: String, label: String, text: String)] {
        var seen = Set<String>()
        var out: [(key: String, label: String, text: String)] = []
        for item in definitionOrder {
            if let text = dict[item.key], !text.isEmpty {
                out.append((item.key, item.label, text))
                seen.insert(item.key)
            }
        }
        for key in dict.keys.sorted() where !seen.contains(key) {
            if let text = dict[key], !text.isEmpty {
                out.append((key, key, text))
            }
        }
        return out
    }
    private func display(_ sort: MarketingRankSort, _ row: API.MarketingRankRow, full: Bool = false) -> String {
        sort.display(row, full: full, hideMoney: hideMoney)
    }
    private func detail(_ row: API.MarketingRankRow) -> some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    MTMetricHeroCard(label: row.name, value: Fmt.shortMoney(row.n("net")),
                                     scope: "\(period.title) · \(pos.isEmpty ? "Mọi POS" : (PosBreakdown.names[pos] ?? pos)) · Marketing", isPrivacyMasked: hideMoney)
                    if !hideMoney && row.n("net") > 0 && abs(row.n("newNet") + row.n("cskhNet") - row.n("net")) <= max(1, row.n("net") * 0.01) {
                        Text("Tỷ trọng doanh thu").mtFont(.cardHeader)
                        MTDonutChart(parts: [(label: "Khách mới", value: row.n("newNet"), valueText: Fmt.shortMoney(row.n("newNet")), color: Palette.good),
                                         (label: "Khách cũ CSKH", value: row.n("cskhNet"), valueText: Fmt.shortMoney(row.n("cskhNet")), color: Palette.cskh)],
                                 total: row.n("net"), totalText: Fmt.shortMoney(row.n("net")), scope: period.title)
                    }
                    ForEach(Array(MarketingRankTerms.detailSorts.enumerated()), id: \.offset) { i, s in
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(MarketingRankTerms.detailLabels[i]); Spacer()
                                Text(s == .refund && row.n("refundNet") > 0 ? (hideMoney ? "−••••••" : "−" + Fmt.money(row.n("refundNet"))) : display(s, row, full: true))
                                    .foregroundStyle(s == .refund ? Color.bad : Color.ink)
                            }
                            if s == .newNet || s == .cskhNet {
                                let prefix = s == .newNet ? "new" : "cskh"
                                let afterRefund = hideMoney ? "••••••" : Fmt.money(row.n(prefix + "AfterRefund"))
                                Text("\(Fmt.int(row.n(prefix + "Orders"))) đơn · sau hoàn hủy \(afterRefund)").font(.caption).foregroundStyle(Color.inkSoft)
                            }
                        }
                    }
                    Button(team ? MarketingRankTerms.pickTeam : MarketingRankTerms.pickPerson) {
                        let isTeam = team
                        selected = nil
                        Task { @MainActor in
                            await Task.yield()
                            pick(row.id, isTeam)
                        }
                    }.buttonStyle(.borderedProminent)
                }.padding()
            }.navigationTitle(row.name).navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button(MarketingRankTerms.close) { selected = nil } } }
        }
    }
    @MainActor private func load() async {
        let k = key, requestPath = path
        #if DEBUG
        if MktNvTour.active { MktNvTour.rank = false }
        #endif
        gen += 1; let g = gen
        loading = true
        defer { if gen == g { loading = false } }
        let trace = LoadTrace("marketing-xep-hang", requests: 1)
        defer { trace.end(cancelled: Task.isCancelled || key != k || gen != g) }
        do {
            let report: API.MarketingRankReport = try await trace.run { try await API.request(requestPath) }
            guard key == k, gen == g, !Task.isCancelled else { return }
            data = report; dataKey = k; error = nil
            #if DEBUG
            if MktNvTour.active { print("[MKTRQ] path=\(MktNvTour.path(requestPath))"); MktNvTour.rank = true; tourNumbers() }
            #endif
        } catch {
            guard key == k, gen == g, !Task.isCancelled, let text = LoadError.text(error) else { return }
            self.error = text
            if dataKey != k { data = nil }
            #if DEBUG
            if MktNvTour.active { MktNvTour.failed = true; print("[MKT] moc=loi-tai") }
            #endif
        }
    }
    #if DEBUG
    private func tourNumbers() {
        let values = rows.prefix(3).map { MktNvTour.number(effectiveSort.value($0)) }.joined(separator: ",")
        print("[MKT] hang mode=\(team ? "team" : "marketer") sort=\(effectiveSort.rawValue) n=\(rows.count) dau=\(values)")
        fflush(stdout)
    }
    #endif
}
