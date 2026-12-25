import SwiftUI

// MARK: Tổng quan Phòng CSKH (V3.0 — Progressive Disclosure + Tiến độ KPI 4 cấp màu)

struct CskhOverviewView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    var embedded = false
    @Environment(AuthModel.self) private var auth
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var teamError: String?
    @State private var generation = UUID()
    private var applied: HrUnit? { HrUnit.applies(nav?.hrUnit, to: "cskh") }
    private var activePos: String { nav?.pos ?? ownPos }
    private var posBinding: Binding<String> {
        Binding(get: { nav?.pos ?? ownPos }, set: { ownPos = $0; nav?.pos = $0 })
    }
    private var activePeriod: Period { nav?.period ?? ownPeriod }
    private var periodBinding: Binding<Period> {
        Binding(get: { nav?.period ?? ownPeriod }, set: { ownPeriod = $0; nav?.period = $0 })
    }
    private var loadKey: String { "\(activePeriod.khoa)|\(activePos)|\(applied?.id ?? "")" }
    @State private var ownPeriod: Period
    @State private var ownPos: String
    private let product: String

    init(embedded: Bool = false, period: Period? = nil, pos: String = "", product: String = "all") {
        self.embedded = embedded
        _ownPeriod = State(initialValue: period ?? NavMemory.period)
        _ownPos = State(initialValue: pos)
        self.product = product
    }

    @State private var data: API.Overview?
    @State private var dataKey = ""
    @State private var badge: API.CskhBadge?
    @State private var error: String?
    @State private var loading = false
    @State private var showFullStaffSheet = false

    #if DEBUG
    private var isTableTour: Bool {
        ["team", "xnkho"].contains(ProcessInfo.processInfo.environment["MEGATECH_TOUR"] ?? "")
    }
    #endif

    private var range: (String, String) { activePeriod.range }
    private var pos: String { activePos }
    private var period: Period { activePeriod }
    private var showKpi: Bool { auth.me?.canView("cskh-kpi") ?? false }
    /// Trang đang xem đúng phạm vi thẻ KPI cần (từ đầu tháng tới hôm nay, cùng POS, mọi nhóm đơn, không lọc team).
    private var sharesMonth: Bool {
        let r = range, today = VNDate.string(.now)
        return r.0 == String(today.prefix(7)) + "-01" && r.1 == today && product == "all" && applied == nil
    }

    private func isSystemAccount(_ name: String?) -> Bool {
        guard let name, !name.isEmpty else { return false }
        return name.range(of: #"api[_ ]?connection|^api\b|webhook|system"#, options: [.regularExpression, .caseInsensitive]) != nil
    }

    @ViewBuilder private func heroCard(_ t: API.Metrics, _ p: API.Metrics?) -> some View {
        let scope = "\(period.title) · \(pos.isEmpty ? "Mọi POS" : (PosBreakdown.names[pos] ?? pos))"
            + (product == "all" ? "" : " · nhóm \(Fmt.productGroup(product))")
        let growth = !hideMoney ? MTSignalTier.growthInfo(current: t.closedNet, previous: p?.closedNet) : nil
        let spark = ((data?.current.series).map(byDay) ?? []).map(\.1)

        MTPortfolioHero(
            kicker: "Doanh thu CSKH",
            subtitle: scope,
            primaryValue: hideMoney ? "••• tr ₫" : Fmt.shortMoney(t.closedNet),
            growthTier: growth?.tier,
            growthText: growth?.text,
            sparkPoints: spark,
            stats: [
                MTPortfolioStat(label: "Đơn chốt", value: "\(Fmt.int(t.closedOrders)) đơn"),
                MTPortfolioStat(label: "Tỷ lệ chốt", value: Fmt.pct(t.shownRate), tier: MTSignalTier.cskhClose(t.shownRate)),
                MTPortfolioStat(label: "Đã gọi hôm nay", value: badge.map { "\(Fmt.int($0.callsToday)) cuộc" } ?? "—")
            ]
        )
        .environment(\.thinking, loading && data != nil)
    }

    var body: some View {
        Embed(embedded: embedded, title: "Tổng quan CSKH") {
            if !embedded {
                PageTitle(
                    title: "Tổng quan CSKH",
                    subtitle: "Doanh thu tái mua, tiến độ KPI tháng và chất lượng chăm sóc khách cũ.",
                    icon: "chart.line.uptrend.xyaxis"
                )
            }

            // Khuôn "Có số chính" (bản 23): thẻ xanh trên cùng, rồi kỳ, rồi bộ lọc.
            if teamError == nil, let t = data?.current.total { heroCard(t, data?.compare?.total) } else if teamError == nil, data == nil, error == nil { TheXanhCho() }
            MTTimeframeBar(period: periodBinding)
            ScopeFilterPill(period: periodBinding, pos: posBinding, team: true, hidePeriod: true, fixedProduct: product)
            HrTeamNotice(applies: applied != nil, deptLabel: "CSKH")

            if let teamError {
                HrTeamErrorView(message: teamError) { nav?.hrUnit = nil }
            } else if let error, data == nil {
                StateView(error: error) { await load() }
            } else if let error, data != nil {
                StateView(error: error, compact: true) { await load() }
            }

            if let t = data?.current.total {
                let closed = OrderQuery(
                    start: range.0,
                    end: range.1,
                    posIds: pos.isEmpty ? [] : [pos],
                    group: "closed",
                    basis: "created", dem: "tong-quan",
                    title: "Đơn chốt CSKH",
                    team: "cskh",
                    product: product
                )

                kpiBannerSection

                let staff = (data?.current.byEmployee ?? [])
                    .filter { !$0.sellerId.isEmpty && !isSystemAccount($0.name) && ($0.closedNet > 0 || $0.closedOrders > 0) }
                    .sorted { $0.closedNet > $1.closedNet }

                if !staff.isEmpty {
                    topPodiumSection(staff: staff, totalNet: t.closedNet)
                }

                drilldownSection(closed: closed, closedOrders: t.closedOrders, staffCount: staff.count)

                #if DEBUG
                if isTableTour, auth.me?.canView("cskh-overview") == true {
                    StaffTableBlock(team: "cskh", by: "seller", period: period, pos: pos, product: product, hrTeam: applied)
                }
                #endif
            } else if error == nil {
                Skeleton(height: 190)
                Skeleton(height: 86)
                Skeleton(height: 180)
            }
        }
        .sheet(isPresented: $showFullStaffSheet) {
            fullStaffSheet
        }
        .task(id: loadKey) { await load() }
        .pageReload(embedded: embedded) { await load() }
    }

    @ViewBuilder private var kpiBannerSection: some View {
        let banner = MTDeptKpiBanner(
            deptKey: "cskh",
            deptTitle: "CSKH",
            pos: pos,
            sharedMonthNet: sharesMonth ? data?.current.total.closedNet : nil
        )
        VStack(alignment: .leading, spacing: 6) {
            if showKpi {
                NavigationLink(value: Route.page("cskh-kpi-team")) {
                    banner
                }
                .buttonStyle(MTPressStyle())
            } else {
                banner
            }
            if applied != nil {
                Text("Khối tiến độ KPI tháng tính trên toàn bộ phận CSKH.")
                    .font(.caption)
                    .foregroundStyle(Color.inkSoft).chuTrenNen()
            }
        }
        .id("team-cskh-kpi")
    }

    private func topPodiumSection(staff: [API.EmployeeRow], totalNet: Double) -> some View {
        let top3 = Array(staff.prefix(3))
        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text("Top 3 Nhân sự CSKH Dẫn đầu")
                    .mtFont(.cardHeader)
                    .foregroundStyle(Palette.ink).chuTrenNen()
                Spacer(minLength: 8)
                Button {
                    showFullStaffSheet = true
                } label: {
                    HStack(spacing: 3) {
                        Text("Xem cả đội (\(staff.count))")
                        MuiTen().font(.system(size: 10, weight: .bold))
                    }
                    .font(.system(size: 12.5, weight: .bold))
                    .foregroundStyle(Palette.accent).chuTrenNen()
                }
                .buttonStyle(.bam)
            }

            VStack(spacing: 0) {
                ForEach(Array(top3.enumerated()), id: \.element.id) { i, r in
                    let empOrders = OrderQuery(
                        start: range.0,
                        end: range.1,
                        posIds: pos.isEmpty ? [] : [pos],
                        group: "closed",
                        sellerId: r.sellerId,
                        basis: "created", dem: "tong-quan",
                        title: r.name ?? "Đơn chốt CSKH",
                        team: "cskh",
                        product: product
                    )
                    // S14 + S9.5: Bỏ cột số thứ tự Medal(1, 2, 3), Mã NV đứng đầu + tên đầy đủ không bao giờ cắt "…".
                    DonLink(value: Route.orders(empOrders)) {
                        HStack(alignment: .center, spacing: 10) {
                            MTPersonNameCell(
                                rawName: r.name ?? "Nhân viên CSKH",
                                rankBadge: i + 1,
                                subtitle: "\(Fmt.int(r.closedOrders)) đơn · \(Fmt.pct0(totalNet > 0 ? r.closedNet / totalNet * 100 : nil)) tỷ trọng đội",
                                fontSize: 14
                            )

                            Text(hideMoney ? "•••" : Fmt.shortMoney(r.closedNet))
                                .font(.system(size: 13.5, weight: .bold, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(Palette.ink)
                                .lineLimit(1)

                            if let tier = MTSignalTier.cskhClose(r.shownRate), let rate = r.shownRate, rate.isFinite {
                                MTSignalPill(tier: tier, text: Fmt.pct(rate), showTierName: false)
                            }

                            MuiTen()
                                .font(.system(size: 10, weight: .bold))
                                .foregroundStyle(Palette.muted)
                        }
                        .padding(.horizontal, 13)
                        .padding(.vertical, 11)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.bam)
                    .mtGreenRow(index: i, showTop: i == 0, showBottom: i < top3.count - 1)
                }
            }
            .clipShape(.rect(cornerRadius: MT.rCard))
            .cardSurface()
        }
    }

    private func drilldownSection(closed: OrderQuery, closedOrders: Double, staffCount: Int) -> some View {
        let me = auth.me
        let over20 = badge?.over20 ?? 0
        let overTier: MTSignalTier? = over20 >= 40 ? .weak : (over20 > 0 ? .fair : nil)

        return VStack(alignment: .leading, spacing: 10) {
            Text("Nghiệp vụ & Phân tích chuyên sâu")
                .mtFont(.cardHeader)
                .foregroundStyle(Palette.ink).chuTrenNen()
                .padding(.top, 2)

            if me?.canView("repurchase") != false {
                NavigationLink(value: Route.page("repurchase")) {
                    MTDrilldownRow(
                        icon: "arrow.triangle.2.circlepath",
                        tint: Palette.mtSuccessInk,
                        title: "Phân tích Mua lại & Tự Upsell",
                        subtitle: "Tách doanh thu khách cũ mua lần 2, lần 3+ và tỷ lệ tái mua theo sản phẩm"
                    )
                }
                .buttonStyle(MTPressStyle())
            }

            if me?.canView("calls") != false {
                NavigationLink(value: Route.page("calls")) {
                    MTDrilldownRow(
                        icon: "phone.arrow.up.right.fill",
                        tint: Palette.cskh,
                        title: "Nhật ký & Hiệu suất Cuộc gọi",
                        subtitle: "Theo dõi số cuộc gọi, độ phủ ghi chú chăm sóc của từng nhân viên",
                        badgeText: badge.map { "\(Fmt.int($0.callsToday)) cuộc hôm nay" }
                    )
                }
                .buttonStyle(MTPressStyle())
                .id("team-cskh-calls")
            }

            if me?.canView("care") != false {
                NavigationLink(value: Route.page("care-20")) {   // Bản 27: mở sẵn ô Cần chăm sóc (minDays 20), khớp huy hiệu
                    MTDrilldownRow(
                        icon: "person.crop.circle.badge.exclamationmark",
                        tint: Palette.mtWarningInk,
                        title: "Khách theo nhân viên & Quá hạn chăm",
                        subtitle: "Danh sách khách cần gọi hôm nay và \(badge.map { Fmt.int($0.over20) } ?? "các") khách chưa ghi chú hoặc quá 20 ngày",
                        badgeText: over20 > 0 ? "\(Fmt.int(over20)) quá hạn" : nil,
                        tier: overTier
                    )
                }
                .buttonStyle(MTPressStyle())
            }

            if me?.canView("dormant") != false {
                NavigationLink(value: Route.page("dormant")) {
                    MTDrilldownRow(
                        icon: "moon.zzz.fill",
                        tint: Palette.mtRolePurpleInk,
                        title: "Khách ngủ đông lâu chưa mua",
                        subtitle: "Khai thác tệp khách cũ từng mua thành công nhưng lâu chưa quay lại"
                    )
                }
                .buttonStyle(MTPressStyle())
            }

            Button {
                showFullStaffSheet = true
            } label: {
                MTDrilldownRow(
                    icon: "list.number",
                    tint: Palette.mtBrandPrimary,
                    title: "Bảng xếp hạng & KPI toàn đội CSKH",
                    subtitle: "Xem bảng chi tiết 10 chỉ số của toàn bộ nhân sự CSKH",
                    badgeText: staffCount > 0 ? "\(staffCount) nhân sự" : nil
                )
            }
            .buttonStyle(MTPressStyle())

            DonLink(value: Route.orders(closed)) {
                MTDrilldownRow(
                    icon: "doc.text.magnifyingglass",
                    tint: Palette.info,
                    title: "Đơn chốt CSKH & Người xác nhận",
                    subtitle: "Tra cứu từng đơn mua lại, ai lên đơn, ai xác nhận và giờ chốt",
                    badgeText: "\(Fmt.int(closedOrders)) đơn"
                )
            }
            .buttonStyle(MTPressStyle())

            if applied != nil, badge != nil {
                Text("Số cuộc gọi hôm nay và khách quá 20 ngày tính trên toàn đội CSKH.")
                    .font(.caption)
                    .foregroundStyle(Color.inkSoft).chuTrenNen()
            }
        }
    }

    private var fullStaffSheet: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: MT.cardGap) {
                    if showKpi {
                        NavigationLink(value: Route.page("cskh-kpi")) {
                            MTDrilldownRow(
                                icon: "target",
                                tint: Palette.mtSuccessInk,
                                title: "Quản lý Chỉ tiêu KPI từng nhân sự CSKH",
                                subtitle: "Đối chiếu tiến độ tháng, lịch sử 6 tháng và điều chỉnh mục tiêu cá nhân"
                            )
                        }
                        .buttonStyle(MTPressStyle())
                    }

                    NavigationLink(value: Route.compare(team: "cskh")) {
                        MTDrilldownRow(
                            icon: "chart.bar.xaxis",
                            tint: Palette.cskh,
                            title: "Phân tích Tỷ lệ chốt & Cân bằng Data CSKH",
                            subtitle: "So sánh tỷ lệ chốt và phân bổ lượng khách giữa các nhân viên"
                        )
                    }
                    .buttonStyle(MTPressStyle())

                    if auth.me?.canView("cskh-overview") == true {
                        StaffTableBlock(team: "cskh", by: "seller", period: period, pos: pos, product: product, hrTeam: applied)
                    }
                }
                .padding(MT.gutter)
            }
            .background(Palette.bg)
            .navigationTitle("Xếp hạng & KPI Đội CSKH")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Đóng") { showFullStaffSheet = false }
                        .fontWeight(.semibold)
                }
            }
            .appRoutes()
        }
        .tint(Palette.accent)
        .presentationDetents([.large])
        .presentationCornerRadius(MT.rSheet)
        .presentationBackground(Palette.bg).environment(\.trongThe, true)  // phiếu nền trơn: chữ không cần quầng
        .presentationDragIndicator(.visible)
    }

    private func byDay(_ s: [API.SeriesRow]) -> [(String, Double)] {
        var m: [String: Double] = [:]
        for r in s { m[r.bucket, default: 0] += r.closedNet }
        return m.keys.sorted().map { (String($0.suffix(2)), m[$0]!) }
    }

    @MainActor private func load() async {
        let k = loadKey, ticket = UUID(), unit = applied
        generation = ticket; teamError = nil; error = nil
        loading = true; defer { if generation == ticket { loading = false } }
        let r = range, ids = pos.isEmpty ? [] : [pos], prod = product
        let trace = LoadTrace("tong-quan-cskh", requests: 2)
        defer { trace.end(cancelled: Task.isCancelled || generation != ticket) }
        // Số cuộc gọi hôm nay tải cùng lúc với số chính.
        async let bReq = attempt(true, trace) { try await API.cskhBadge(posIds: ids) }
        do {
            let result = try await trace.run { try await API.overview(start: r.0, end: r.1, posIds: ids, team: "cskh", product: prod, hrTeam: unit?.id) }
            try Task.checkCancellation()
            guard generation == ticket, loadKey == k else { return }
            data = result
            dataKey = k
            error = nil
        } catch {
            guard generation == ticket, loadKey == k, !Task.isCancelled else { return }
            teamError = HrUnit.serverMessage(error, applied: unit)
            if let text = LoadError.text(error) { self.error = text }
            if dataKey != k { data = nil }
        }
        let bRes = await bReq
        guard generation == ticket, loadKey == k, !Task.isCancelled else { return }
        if let b = try? bRes?.get() { badge = b }
        #if DEBUG
        if MktNvTour.active, let t = data?.current.total {
            print("[UIPOS] cskh pos=\(pos.isEmpty ? "tat-ca" : pos) dt=\(Fmt.int(t.closedNet)) don=\(Fmt.int(t.closedOrders))")
            fflush(stdout)
        }
        if TeamTourStatus.enabled, data != nil {
            TeamTourStatus.cskhReady = true
            print("[TEAM] dept=cskh ap=\(unit == nil ? "khong" : "co") trang=tong-quan")
            fflush(stdout)
        }
        #endif
    }
}

/// Thẻ tiến độ KPI tháng hiện tại của cả đội CSKH (kèm hàm tiện ích kiểm tra nhân sự theo POS dùng chung với KpiView).
struct CskhKpiProgress: View {
    var pos = ""
    var shared: API.Overview? = nil
    var sharesMonth = false
    var sharedFailed = false
    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var targets: API.Targets?
    @State private var month: API.Overview?
    @State private var today: API.Overview?
    @State private var staff: [API.Employee]?
    @State private var failText: String?
    private let ym = String(VNDate.string(.now).prefix(7))

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            NavigationLink(value: Route.page("cskh-kpi")) {
                Panel {
                    HStack {
                        Ico("target").mtFont(.cardHeader).foregroundStyle(Color.good)
                        Text("KPI CSKH tháng \(Int(ym.suffix(2)) ?? 0)/\(ym.prefix(4))").mtFont(.cardHeader).foregroundStyle(Color.ink)
                        Spacer()
                        HStack(spacing: 2) { Text("Từng người"); MuiTen().mtFont(.caption) }.mtFont(.body).foregroundStyle(Color.brand)
                    }
                    if let s = summary { content(s) }
                    else if failText != nil || sharedFailed { Text("Chưa tính được tiến độ KPI tháng này.").mtFont(.body).foregroundStyle(Color.inkSoft) }
                    else { Skeleton(height: 120) }
                }
            }
            .buttonStyle(.bam)
            if let failText, summary == nil { StateView(error: failText, compact: true) { await load() } }
        }
        .task(id: "\(sharesMonth)|\(pos)") { await load() }
        .pullToReload { await load() }
    }

    /// Nhân viên thuộc POS đang chọn (theo posIds của nhân viên). Máy chủ chưa trả posIds thì không loại.
    static func inPos(_ e: API.Employee, _ pos: String) -> Bool {
        guard !pos.isEmpty, let ids = e.posIds else { return true }
        return ids.contains(pos)
    }

    private struct Summary { let goal, goalOrders, should, done, doneOrders, todayNet, daily: Double; let withGoal, onTrack, day, dim: Int }
    private var summary: Summary? {
        guard let targets, let staff, let month = sharesMonth ? shared : month else { return nil }
        let goals: [String: API.Target] = Dictionary(targets.items.filter { $0.scope == "employee" }.map { ($0.refId, $0) }, uniquingKeysWith: { a, _ in a })
        let isSystem: (String) -> Bool = { n in n.range(of: #"api[_ ]?connection|^api\b|webhook|system"#, options: [.regularExpression, .caseInsensitive]) != nil }
        let list: [API.Employee] = staff.filter { !isSystem($0.name) && ($0.active != false || goals[$0.id] != nil) && Self.inPos($0, pos) }
        let by: [String: API.EmployeeRow] = Dictionary((month.current.byEmployee ?? []).map { ($0.sellerId, $0) }, uniquingKeysWith: { a, _ in a })
        let byToday: [String: API.EmployeeRow] = Dictionary((today?.current.byEmployee ?? []).map { ($0.sellerId, $0) }, uniquingKeysWith: { a, _ in a })
        let day: Int = Int(VNDate.string(.now).suffix(2)) ?? 1
        let dim: Int = Int(VNDate.monthEnd(ym).suffix(2)) ?? 30
        func targetPace(_ g: API.Target) -> Double {
            let wDays = max(1, (g.workingDays ?? 0) > 0 ? g.workingDays! : Double(dim))
            return g.revenue / wDays * min(Double(day), wDays)
        }
        let withGoal: [API.Employee] = list.filter { (goals[$0.id]?.revenue ?? 0) > 0 }
        func isOnTrack(_ employee: API.Employee) -> Bool {
            guard let g = goals[employee.id], g.revenue > 0 else { return false }
            let done: Double = by[employee.id]?.closedNet ?? 0
            return done >= targetPace(g)
        }
        let onTrack: Int = withGoal.filter(isOnTrack).count
        let goal: Double = list.reduce(0) { $0 + (goals[$1.id]?.revenue ?? 0) }
        let goalOrders: Double = list.reduce(0) { $0 + (goals[$1.id]?.closedOrders ?? 0) }
        let should: Double = list.reduce(0) { acc, e in
            guard let g = goals[e.id], g.revenue > 0 else { return acc }
            return acc + targetPace(g)
        }
        let done: Double = list.reduce(0) { $0 + (by[$1.id]?.closedNet ?? 0) }
        let doneOrders: Double = list.reduce(0) { $0 + (by[$1.id]?.closedOrders ?? 0) }
        let todayNet: Double = list.reduce(0) { $0 + (byToday[$1.id]?.closedNet ?? 0) }
        let daily: Double = list.reduce(0) { a, e in
            guard let g = goals[e.id], g.revenue > 0 else { return a }
            let wDays = max(1, (g.workingDays ?? 0) > 0 ? g.workingDays! : Double(dim))
            return a + g.revenue / wDays
        }
        return Summary(goal: goal, goalOrders: goalOrders, should: should, done: done, doneOrders: doneOrders, todayNet: todayNet, daily: daily,
            withGoal: withGoal.count, onTrack: onTrack, day: day, dim: dim)
    }

    private func money(_ v: Double) -> String { hideMoney ? "••• tr ₫" : Fmt.shortMoney(v) }

    @ViewBuilder private func content(_ s: Summary) -> some View {
        if s.goal <= 0 {
            Text("Tháng này chưa đặt KPI CSKH. Đã chốt \(money(s.done)) · \(Fmt.int(s.doneOrders)) đơn từ đầu tháng. Chạm để đặt KPI.").mtFont(.body).foregroundStyle(Color.inkSoft)
        } else {
            let p = s.done / s.goal
            let expected = min(1, s.should / s.goal)
            let tier = MTSignalTier.kpiPace(done: s.done, pace: s.should) ?? .strong
            let tint: Color = tier.color
            let should = s.should, gap = s.done - should
            let daysLeft = Double(max(1, s.dim - s.day + 1)), need = max(0, s.goal - s.done) / daysLeft
            HStack(alignment: .center, spacing: 14) {
                Ring(value: p, size: 72, line: 8, tint: tint, label: Fmt.pct0(p * 100))
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 6) {
                        Text("Đã đạt").mtFont(.caption).foregroundStyle(Color.inkSoft)
                        MTSignalPill(tier: tier, showTierName: true)
                    }
                    Text(money(s.done)).mtFont(.heroNumber).lineLimit(1).minimumScaleFactor(0.6).foregroundStyle(Color.ink).monospacedDigit().rolling(hideMoney ? "••• tr ₫" : Fmt.short(s.done))
                    Text("trên KPI \(money(s.goal)) · ngày \(s.day)/\(s.dim)").mtFont(.caption).foregroundStyle(Color.inkSoft)
                }
                Spacer(minLength: 0)
            }
            VStack(alignment: .leading, spacing: 4) {
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Bar(value: p, tint: tint, height: 10)
                        Rectangle().fill(Palette.ink).frame(width: 2, height: 16).offset(x: max(0, min(g.size.width - 2, g.size.width * expected - 1)))
                    }.frame(height: 16)
                }.frame(height: 16)
                Text("Vạch mốc = mức cần đạt tới hôm nay (\(Fmt.pct0(expected * 100)) KPI)").mtFont(.caption).foregroundStyle(Color.inkSoft)
            }
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                MiniKpi(label: "So với tiến độ",
                        value: hideMoney ? (gap >= 0 ? "Vượt •••" : "Thiếu •••") : "\(gap >= 0 ? "Vượt" : "Thiếu") \(Fmt.shortMoney(abs(gap)))",
                        tint: gap >= 0 ? .good : .bad,
                        sub: "Cần \(money(should)) tới hôm nay")
                MiniKpi(label: "Cần mỗi ngày còn lại",
                        value: s.goal > s.done ? money(need) : "Đã đạt KPI",
                        tint: s.goal > s.done ? .ink : .good,
                        sub: s.goal > s.done ? "Còn \(Int(daysLeft)) ngày, tính cả hôm nay" : "Vượt \(money(s.done - s.goal))")
                MiniKpi(label: "Hôm nay",
                        value: money(s.todayNet),
                        tint: s.daily > 0 && s.todayNet >= s.daily ? .good : .ink,
                        sub: s.daily > 0 ? "\(Fmt.pct0(s.todayNet / s.daily * 100)) KPI ngày (\(money(s.daily)))" : "—")
                MiniKpi(label: "Đúng tiến độ",
                        value: "\(s.onTrack)/\(s.withGoal) người",
                        tint: s.withGoal > 0 && Double(s.onTrack) / Double(s.withGoal) >= 0.5 ? .good : .warn,
                        sub: s.goalOrders > 0 ? "Đơn \(Fmt.int(s.doneOrders))/\(Fmt.int(s.goalOrders)) KPI" : "\(Fmt.int(s.doneOrders)) đơn chốt")
            }
        }
    }

    @MainActor private func load() async {
        let d = VNDate.string(.now), m = ym, needStaff = staff == nil, needMonth = !sharesMonth, ids = pos.isEmpty ? [] : [pos]
        let trace = LoadTrace("kpi-cskh", requests: (needStaff ? 1 : 0) + (needMonth ? 1 : 0) + 2)
        async let sReq = attempt(needStaff, trace) { try await API.employees(team: "cskh") }
        async let tReq = attempt(true, trace) { try await API.targets(month: m) }
        async let mReq = attempt(needMonth, trace) { try await API.overview(start: m + "-01", end: d, posIds: ids, team: "cskh", compare: "none") }
        async let dReq = attempt(true, trace) { try await API.overview(start: d, end: d, posIds: ids, team: "cskh", compare: "none") }
        let (sRes, tRes, mRes, dRes) = await (sReq, tReq, mReq, dReq)
        trace.end(cancelled: Task.isCancelled)
        guard !Task.isCancelled else { return }
        var errors: [Error] = []
        func take<T>(_ r: Result<T, Error>?, _ set: (T) -> Void) {
            switch r {
            case .success(let v)?: set(v)
            case .failure(let e)?: errors.append(e)
            case nil: break
            }
        }
        take(sRes) { staff = $0 }
        take(tRes) { targets = $0 }
        take(mRes) { month = $0 }
        take(dRes) { today = $0 }
        failText = summary == nil ? errors.compactMap { LoadError.text($0) }.first : nil
    }
}

private struct MiniKpi: View {
    let label: String; let value: String; let tint: Color; let sub: String
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1)
            Text(value).font(.system(size: 15, weight: .bold, design: .rounded)).foregroundStyle(tint).monospacedDigit().minimumScaleFactor(0.7).lineLimit(1)
            Text(sub).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1).minimumScaleFactor(0.8)
        }
        .padding(10).frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.mtSurfaceCell, in: .rect(cornerRadius: 14))
    }
}
