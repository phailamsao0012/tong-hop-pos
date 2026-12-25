import SwiftUI

/// Trung tâm Vận hành đơn V3 (Fintech 2-Layer Hub):
/// Lớp 1 chỉ hiện Tổng quan Portfolio Hero, Biểu đồ nhanh 5 bước, Ô tìm nhanh và 4 Đề mục đi sâu — tuyệt đối không xổ danh sách đơn thô lên mặt tab chính.
struct PipelineView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    var embedded = false
    /// Gốc tab Đơn hàng: kỳ và POS là kỳ, POS chung (AppNav, như Tổng quan, nhớ giữa các lần mở app).
    var followsShared = false
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var ownPeriod: Period = NavMemory.period
    private var period: Period { followsShared ? (nav?.period ?? ownPeriod) : ownPeriod }
    private var periodBinding: Binding<Period> {
        guard followsShared, let nav else { return $ownPeriod }
        return Binding(get: { nav.period }, set: { nav.period = $0 })
    }
    /// POS đang chọn ("" = tất cả POS): lọc số các bước, đề mục đi sâu và tìm tên khách.
    @State private var ownPos: String = NavMemory.pos
    private var pos: String { nav?.pos ?? ownPos }
    private var posIds: [String] { pos.isEmpty ? [] : [pos] }
    private func setPos(_ p: String) {
        ownPos = p
        nav?.pos = p
    }
    @State private var basis = "created"   // Bản 27: mặc định theo ngày tạo, như số đơn chốt ở các trang khác
    @State private var data: API.Pipeline?
    @State private var loading = false
    @State private var error: String?

    /// Ô tìm nhanh: chỉ tìm và hiện kết quả khi người dùng thực sự gõ từ khoá.
    @State private var typed = ""
    @State private var found = SearchState<API.OrderRow>()
    @State private var runner = SearchRunner()
    @Environment(AuthModel.self) private var auth: AuthModel?

    /// Gốc tab Đơn hàng: mở lại tab mà số chưa quá 60 giây thì không tải lại (kéo để làm mới thì luôn tải).
    @State private var fresh = Freshness()
    private var mainKey: String { "\(period.khoa)|\(basis)|\(pos)|\(product)" }
    private var hasSearchQuery: Bool { !typed.trimmingCharacters(in: .whitespaces).isEmpty }

    private struct StageBar: Identifiable {
        let key: String
        let group: String
        let label: String
        let color: Color
        /// Bản 27: có mã thì danh sách lọc theo mã trạng thái (bảng A), không gửi nhóm.
        var ma: [String]? = nil
        var id: String { key }
    }

    private var chartStages: [StageBar] {
        var items: [StageBar] = []
        if basis == "created" {
            // Bản 27: cột này đếm đơn trạng thái Mới (nhóm new); đơn Chờ xác nhận (17) đã nằm trong cột Chưa xuất kho.
            items.append(StageBar(key: "unconfirmed", group: "new", label: "Mới", color: MTSignalTier.fair.color))
        }
        items += [
            StageBar(key: "processing", group: "processing", label: "Chưa xuất kho", color: MTSignalTier.elite.color, ma: OrderQuery.maChuaXuat),
            StageBar(key: "shipping", group: "shipping", label: "Giao vận", color: Palette.info, ma: ["2"]),
            StageBar(key: "delivered", group: "delivered", label: "Đã giao", color: MTSignalTier.strong.color),
            StageBar(key: "returned", group: "returned", label: "Hoàn hàng", color: MTSignalTier.weak.color),
        ]
        return items
    }

    private func q(_ group: String, _ title: String, basis overrideBasis: String? = nil) -> OrderQuery {
        let effectiveBasis = overrideBasis ?? (basis == "confirmed" ? "confirmed" : "created")
        return OrderQuery(start: period.range.0, end: period.range.1, posIds: posIds, group: group, basis: effectiveBasis, title: title, product: product)
    }
    /// Bản 27 (bảng A): lọc theo mã trạng thái theo mốc đang xem: giờ chốt = vao-cho-xn, ngày tạo = hanh-trinh.
    private func theoMa(_ ma: [String], _ title: String) -> OrderQuery {
        let o = q("", title)
        return basis == "confirmed" ? o.vaoChoXn(ma) : o.hanhTrinh(ma)
    }
    private var product: String { nav?.product ?? "all" }

    private func n(_ b: [String: API.Bucket], _ k: String) -> Double { b[k]?.orders ?? 0 }
    /// Bản 26 phần 4: số `closed` theo cách xem đang chọn. Ngày tạo: dem=hanh-trinh; giờ chốt: basis=confirmed&dem=vao-cho-xn.
    /// Kèm loc mọi mã trừ 0 và 7, không gửi group.
    private var donChotVanHanh: OrderQuery {
        var o = q("", "Đơn đã chốt & Người xác nhận")
        o.dem = o.basis == "confirmed" ? "vao-cho-xn" : "hanh-trinh"
        o.locStatus = OrderQuery.maDaChot
        return o
    }

    var body: some View {
        Embed(embedded: embedded, title: "Vận đơn") {
            if !embedded {
                PageTitle(title: "Vận đơn", subtitle: "Tổng quan bước đơn, giao vận & đối soát xác nhận.")
            }

            // Điều khiển phạm vi & khung thời gian 1 chạm chuẩn Fintech V3
            MTTimeframeBar(period: periodBinding)
            ScopeFilterPill(period: periodBinding, pos: Binding(get: { pos }, set: { setPos($0) }), hidePeriod: true)

            if let error, data == nil {
                StateView(error: error) { await reloadAll() }
            } else if let error, data != nil {
                StateView(error: error, compact: true) { await reloadAll() }
            }

            if let d = data {
                portfolioHero(d.total)
                    .environment(\.thinking, loading && data != nil)
                stepsChartCard(d.total)
                    .environment(\.thinking, loading && data != nil)
                quickSearchCard
                drilldownSection(d.total)
                    .environment(\.thinking, loading && data != nil)
            } else if error == nil {
                Skeleton(height: 176)
                Skeleton(height: 156)
                quickSearchCard
                Skeleton(height: 220)
            }
        }
        .task(id: mainKey) { await load() }
        .pullToReload { await reloadAll() }
        .onChange(of: typed) { _, v in
            if v.trimmingCharacters(in: .whitespaces).isEmpty {
                runner.cancel()
                found.reset(.empty)
            } else {
                scheduleSearch(v, delay: SearchRunner.pause)
            }
        }
        .onChange(of: mainKey) { _, _ in
            guard hasSearchQuery,
                  let t = found.term,
                  t.kind == .name || (t.kind == .code && !SearchText.codesByKey) else { return }
            scheduleSearch(typed, delay: .zero, force: true)
        }
        #if DEBUG
        // Lượt tự xem MEGATECH_TOUR_SEARCH=1 "gõ" vào ô tìm của tab Đơn hàng (máy ảo không gõ được).
        .onChange(of: DebugSearch.shared.orders) { _, v in if followsShared { typed = v } }
        #endif
    }

    // MARK: - Block 1: MTPortfolioHero (Tổng quan Vận hành đơn)

    private func portfolioHero(_ T: [String: API.Bucket]) -> some View {
        let shipped = n(T, "shipped")
        let delivered = n(T, "delivered")
        let returned = n(T, "returned")
        let deliveryPct: Double? = shipped > 0 ? (delivered / shipped * 100) : nil
        let returnPct: Double? = shipped > 0 ? (returned / shipped * 100) : nil

        return MTPortfolioHero(
            kicker: "Tổng quan vận đơn",
            subtitle: basis == "confirmed" ? "Tính theo giờ xác nhận" : "Tính theo ngày tạo đơn",
            primaryValue: deliveryPct != nil ? "\(Fmt.pct(deliveryPct)) giao đạt" : "\(Fmt.int(shipped)) đơn chuyển đi",
            growthTier: MTSignalTier.deliverySuccess(deliveryPct) ?? .strong,
            growthText: "\(Fmt.int(delivered))/\(Fmt.int(shipped)) đã nhận",
            stats: [
                MTPortfolioStat(label: "Đơn chuyển đi", value: "\(Fmt.int(shipped)) đơn"),
                MTPortfolioStat(label: "DS chuyển đi", value: hideMoney ? "••• tr ₫" : Fmt.shortVnd(T["shipped"]?.net ?? 0)),
                MTPortfolioStat(label: "Tỷ lệ hoàn", value: Fmt.pct(returnPct), tier: MTSignalTier.refund(returnPct))
            ]
        )
    }

    // MARK: - Block 2: Biểu đồ nhanh 5 Bước Đơn

    private func stepsChartCard(_ T: [String: API.Bucket]) -> some View {
        let stages = chartStages
        let values: [Double] = stages.map { n(T, $0.key) }
        let maxV = max(1, values.max() ?? 1)
        let totalInChart = values.reduce(0, +)

        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .center, spacing: 8) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Biểu đồ đơn theo bước")
                        .font(.system(size: 12.5, weight: .semibold))
                        .foregroundStyle(Palette.muted)
                    Text("\(Fmt.int(totalInChart)) đơn trong phễu · chạm cột để xem chi tiết")
                        .font(.system(size: 12, weight: .medium))
                        .foregroundStyle(Palette.mtTextSecondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
                Spacer(minLength: 6)
                Menu {
                    Button { basis = "confirmed" } label: {
                        if basis == "confirmed" { Label("Theo giờ chốt", so: "checkmark") }
                        else { Text("Theo giờ chốt") }
                    }
                    Button { basis = "created" } label: {
                        if basis == "created" { Label("Theo ngày tạo", so: "checkmark") }
                        else { Text("Theo ngày tạo") }
                    }
                } label: {
                    HStack(spacing: 4) {
                        Ico("clock.arrow.circlepath")
                            .font(.system(size: 11, weight: .semibold))
                        Text(basis == "confirmed" ? "Theo giờ chốt" : "Theo ngày tạo")
                            .font(.system(size: 12, weight: .bold))
                        Image(systemName: "chevron.down")
                            .font(.system(size: 9, weight: .bold))
                    }
                    .foregroundStyle(Palette.accent)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(Palette.card, in: .rect(cornerRadius: MT.rO, style: .continuous))
                    .overlay { RoundedRectangle(cornerRadius: MT.rO, style: .continuous).strokeBorder(Palette.vienO, lineWidth: 1.5) }
                }
                .accessibilityLabel("Mốc ngày: \(basis == "confirmed" ? "theo giờ chốt" : "theo ngày tạo")")
            }

            HStack(alignment: .bottom, spacing: 10) {
                ForEach(Array(stages.enumerated()), id: \.element.id) { i, st in
                    let val = values[i]
                    let barHeight = max(6, 76 * CGFloat(val / maxV))
                    NavigationLink(value: Route.orders(st.ma.map { theoMa($0, st.label) } ?? q(st.group, st.label, basis: st.group == "new" ? "created" : nil))) {
                        VStack(spacing: 6) {
                            Text(Fmt.int(val))
                                .font(.system(size: 13, weight: .bold, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(Palette.ink)
                                .lineLimit(1)
                                .minimumScaleFactor(0.7)

                            ZStack(alignment: .bottom) {
                                RoundedRectangle(cornerRadius: 7, style: .continuous)
                                    .fill(st.color.opacity(0.10))
                                    .frame(height: 76)
                                RoundedRectangle(cornerRadius: 7, style: .continuous)
                                    .fill(
                                        LinearGradient(
                                            colors: [st.color, st.color.opacity(0.76)],
                                            startPoint: .top,
                                            endPoint: .bottom
                                        )
                                    )
                                    .frame(height: barHeight)
                            }
                            .frame(maxWidth: .infinity)

                            Text(st.label)
                                .font(.system(size: 11.5, weight: .semibold))
                                .foregroundStyle(Palette.muted)
                                .lineLimit(1)
                                .minimumScaleFactor(0.75)
                        }
                        .frame(maxWidth: .infinity)
                        .contentShape(.rect)
                        .accessibilityElement(children: .combine)
                        .accessibilityLabel("\(st.label): \(Fmt.int(val)) đơn")
                    }
                    .buttonStyle(MTPressStyle())
                }
            }
            .padding(.top, 2)
        }
        .padding(MT.cardPad)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardSurface()
    }

    // MARK: - Block 3: Ô Tìm nhanh Mã đơn / SĐT / Tên khách

    private var quickSearchCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            SearchField(prompt: "Tìm nhanh mã đơn, SĐT hoặc tên khách…", text: $typed) {
                if hasSearchQuery {
                    scheduleSearch(typed, delay: .zero)
                }
            }
            if hasSearchQuery {
                searchResults
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardSurface()
    }

    // MARK: - Block 4: Các Đề Mục Đi Sâu Xem Chi Tiết

    private func drilldownSection(_ T: [String: API.Bucket]) -> some View {
        let pending = n(T, "pending")
        let closed = n(T, "closed")
        let shipping = n(T, "shipping")
        let shipped = n(T, "shipped")
        let returned = n(T, "returned")
        let returnPct: Double? = shipped > 0 ? (returned / shipped * 100) : nil
        let activeBasis = basis == "confirmed" ? "confirmed" : "created"

        return VStack(alignment: .leading, spacing: 10) {
            Text("Đề mục tra cứu chi tiết")
                .font(.system(size: 12, weight: .bold))
                .foregroundStyle(Palette.muted).chuTrenNen()
                .padding(.horizontal, 2)
                .padding(.top, 2)

            // Bản 27: đơn chờ gọi xác nhận là mã 17: số = total["pending"], danh sách loc 17 theo ngày tạo.
            NavigationLink(value: Route.orders(q("", "Đơn chờ xác nhận", basis: "created").hanhTrinh(["17"]))) {
                MTDrilldownRow(
                    icon: "clock.badge.exclamationmark",
                    title: "Đơn mới chờ xác nhận ngay",
                    subtitle: "Kiểm tra đơn đang chờ gọi xác nhận, người lên đơn và thời điểm tạo",
                    badgeText: "\(Fmt.int(pending)) đơn",
                    tier: pending > 0 ? .fair : .strong
                )
            }
            .buttonStyle(MTPressStyle())

            NavigationLink(value: Route.orders(donChotVanHanh)) {
                MTDrilldownRow(
                    icon: "checkmark.seal.fill",
                    title: "Đơn đã chốt & Người xác nhận",
                    subtitle: "Xem từng đơn đã chốt, ai lên đơn, ai gọi xác nhận và xác nhận lúc mấy giờ",
                    badgeText: "\(Fmt.int(closed)) đơn",
                    tier: .elite
                )
            }
            .buttonStyle(MTPressStyle())

            NavigationLink(value: Route.orders(theoMa(["2"], "Đơn đang giao vận"))) {
                MTDrilldownRow(
                    icon: "truck.box.fill",
                    title: "Đơn đang giao vận",
                    subtitle: "Theo dõi tiến độ giao hàng và các đơn đang trên đường phát tới khách",
                    badgeText: "\(Fmt.int(shipping)) đang giao",
                    tier: .strong
                )
            }
            .buttonStyle(MTPressStyle())

            NavigationLink(value: Route.orders(q("returned", "Đơn hoàn / huỷ cần đối soát", basis: activeBasis))) {
                MTDrilldownRow(
                    icon: "arrow.uturn.backward.circle.fill",
                    title: "Đơn hoàn / huỷ cần đối soát",
                    subtitle: "Đối soát đơn hoàn, giá trị hoàn theo shop, người bán và người xác nhận",
                    badgeText: "\(Fmt.int(returned)) hoàn",
                    tier: MTSignalTier.refund(returnPct) ?? .weak
                )
            }
            .buttonStyle(MTPressStyle())
        }
    }

    // MARK: - Kết quả Tìm nhanh (chỉ hiện khi người dùng đang gõ từ khoá)

    @ViewBuilder private var searchResults: some View {
        switch found.input {
        case .empty:
            EmptyView()
        case .incomplete:
            Label("Gõ SĐT đủ 9–11 số, mã đơn (4–8 số hoặc #mã) hoặc tên khách từ 3 chữ cái.", so: "info.circle")
                .font(.system(size: 11.5, weight: .medium))
                .foregroundStyle(Palette.muted)
        case .term(let t):
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .firstTextBaseline, spacing: 5) {
                    Ico("scope").font(.system(size: 10, weight: .semibold))
                    Text(searchScope(t)).font(.system(size: 11, weight: .medium)).fixedSize(horizontal: false, vertical: true)
                }
                .foregroundStyle(Palette.muted)

                if found.loading {
                    StateView(loading: "Đang tìm đơn…", compact: true)
                } else if let e = found.error {
                    StateView(error: e, compact: true) { await retrySearch() }
                } else if found.done {
                    if found.rows.isEmpty {
                        Text(searchEmpty(t))
                            .font(.system(size: 12.5, weight: .medium))
                            .foregroundStyle(Palette.muted)
                            .padding(10)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Palette.wash, in: RoundedRectangle(cornerRadius: MT.rCell, style: .continuous))
                    } else {
                        HStack {
                            Text("Kết quả tìm · \(found.hasMore ? "hơn " : "")\(found.rows.count) đơn")
                                .font(.system(size: 12.5, weight: .bold))
                                .foregroundStyle(Palette.ink)
                            Spacer()
                            NavigationLink(value: Route.orders(searchQuery(t))) {
                                Text("Xem tất cả kết quả ›")
                                    .font(.system(size: 12.5, weight: .semibold))
                                    .foregroundStyle(Palette.accent)
                            }
                            .buttonStyle(.bam)
                        }

                        ForEach(found.rows.prefix(8)) { o in
                            NavigationLink(value: Route.order(o.id)) {
                                OrderRowView(o: o)
                                    .contentShape(.rect)
                                    .thaoTacDon(o)
                            }
                            .buttonStyle(.bam)
                        }

                        if found.rows.count > 8 || found.hasMore {
                            NavigationLink(value: Route.orders(searchQuery(t))) {
                                HStack(spacing: 4) {
                                    Text("Xem tất cả kết quả ›")
                                        .font(.system(size: 13, weight: .bold))
                                }
                                .foregroundStyle(Palette.accent)
                                .frame(maxWidth: .infinity, minHeight: 38)
                                .background(Palette.wash, in: RoundedRectangle(cornerRadius: MT.rCell, style: .continuous))
                            }
                            .buttonStyle(.bam)
                        }
                    }
                }

                if t.kind == .name, auth?.me?.canView("customers") == true {
                    NavigationLink(value: Route.customerSearch(t.value)) {
                        HStack(spacing: 6) {
                            Ico("person.text.rectangle").font(.system(size: 12, weight: .semibold))
                            Text("Tìm trong Hồ sơ khách").font(.system(size: 12, weight: .semibold))
                            Image(systemName: "chevron.right").font(.system(size: 9, weight: .bold))
                        }
                        .foregroundStyle(Palette.accent)
                        .padding(.vertical, 4)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.bam)
                }
            }
        }
    }

    private func searchScope(_ t: SearchTerm) -> String {
        let basisText = basis == "confirmed" ? "theo giờ chốt" : "theo ngày tạo"
        switch t.kind {
        case .phone:
            return "Tìm trong mọi đơn, mọi POS"
        case .code:
            return SearchText.codesByKey
                ? "Tìm theo mã đơn · mọi ngày, mọi POS"
                : "Tìm theo mã đơn trong kỳ đang xem · \(period.title), \(basisText) · mọi POS"
        case .name:
            let posText = pos.isEmpty ? "mọi POS" : "POS \(PosBreakdown.names[pos] ?? pos)"
            return "Tìm tên khách trong kỳ đang xem · \(period.title), \(basisText) · \(posText)"
        }
    }

    private func searchEmpty(_ t: SearchTerm) -> String {
        switch t.kind {
        case .phone:
            return "Không có đơn nào có SĐT này."
        case .code:
            return SearchText.codesByKey ? "Không có đơn nào có mã này." : "Không có đơn nào có mã này trong kỳ đang xem."
        case .name:
            return SearchText.isPlain(t.value)
                ? "Không có đơn khớp tên này trong kỳ đang xem. Máy chủ chưa tìm được tên không dấu, thử gõ có dấu."
                : "Không có đơn khớp tên này trong kỳ đang xem."
        }
    }

    private func searchQuery(_ t: SearchTerm) -> OrderQuery {
        switch t.kind {
        case .phone:
            return OrderQuery(q: t.value, title: "Tìm theo SĐT")
        case .code:
            if SearchText.codesByKey { return OrderQuery(q: t.value, title: "Tìm theo mã đơn") }
            var x = q("", "Tìm theo mã đơn")
            x.posIds = []
            x.q = t.value
            return x
        case .name:
            var x = q("", "Tìm tên khách")
            x.q = t.value
            return x
        }
    }

    private func scheduleSearch(_ text: String, delay: Duration, force: Bool = false) {
        let input = SearchText.parse(text)
        guard let t = input.term else { runner.cancel(); found.reset(input); return }
        if !force && found.covers(t) { runner.cancelPending(); return }
        runner.run(after: delay) { await runSearch(t) }
    }

    @MainActor private func retrySearch() async {
        guard hasSearchQuery else { return }
        scheduleSearch(typed, delay: .zero, force: true)
    }

    @MainActor private func runSearch(_ t: SearchTerm) async {
        found.begin(t)
        let query = searchQuery(t)
        let trace = SearchTrace("don-hang", kind: t.kind)
        do {
            let r = try await API.orders(query, page: 1)
            guard !Task.isCancelled, found.term == t else { trace.end(.cancelled); return }
            found.finish(r.orders, hasMore: r.hasMore)
            trace.end(r.orders.isEmpty ? .empty : .found)
        } catch {
            guard !Task.isCancelled, found.term == t else { trace.end(.cancelled); return }
            found.fail(SearchError.text(error) ?? "Không tải được")
            trace.end(.failed)
        }
    }

    @MainActor private func load(force: Bool = false) async {
        let k = mainKey
        if !force, data != nil, let age = fresh.age(k) {
            LoadTrace.skip("don-hang", age: age)
            #if DEBUG
            LoadTrace.skip("don-hang-danh-sach", age: age)
            #endif
            return
        }
        loading = true; defer { loading = false }
        let r = period.range, b = basis, ids = posIds, prod = product
        let trace = LoadTrace("don-hang", requests: 1)
        defer { trace.end(cancelled: Task.isCancelled) }
        do {
            data = try await trace.run { try await API.pipeline(start: r.0, end: r.1, basis: b, posIds: ids, product: prod) }
            error = nil
            if k == mainKey { fresh.stamp(k) }
            #if DEBUG
            LoadTrace.skip("don-hang-danh-sach", age: 0)
            #endif
        } catch {
            if !Task.isCancelled, let text = LoadError.text(error) { self.error = text; fresh.clear() }
        }
    }

    @MainActor private func reloadAll() async {
        await load(force: true)
        if hasSearchQuery {
            await retrySearch()
        }
    }
}

struct AttentionRow: View {
    let icon: String; let tone: Tone; let title: String; let n: Double; let route: Route
    var body: some View {
        NavigationLink(value: route) {
            HStack(spacing: 8) { MetricIcon(icon, size: 12).foregroundStyle(tone.color).frame(width: 22); Text(title).font(.system(size: 12)).foregroundStyle(Color.ink).lineLimit(1); Spacer(); Text("\(Fmt.int(n)) đơn").font(.system(size: 12, weight: .bold)).foregroundStyle(Color.ink); Image(systemName: "chevron.right").font(.system(size: 9, weight: .bold)).foregroundStyle(Color.inkSoft) }.padding(.vertical, 6).contentShape(.rect)
        }.buttonStyle(.bam)
    }
}
