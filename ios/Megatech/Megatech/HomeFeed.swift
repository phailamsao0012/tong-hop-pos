import SwiftUI

/// Tab Trang chủ (ngoài cùng bên trái, anh Vũ 10/10/2026): như trang chủ app ngân hàng / app bán hàng lớn, chỉ "hôm nay":
/// lời chào, số chính hôm nay của cả công ty (chạm mở chi tiết), việc cần xử lý (mở trang Thông báo), lối tắt chức năng,
/// ca đang chạy. Số theo kỳ của từng bộ phận nằm ở Tổng quan (giữa), không lặp ở đây.
struct HomeFeed: View {
    @Environment(AuthModel.self) private var auth
    @Environment(SyncStatus.self) private var sync
    @Environment(AlertCenter.self) private var alerts
    @Environment(AppNav.self) private var nav
    /// Doanh thu chốt hôm nay của từng bộ phận (/api/reports/overview lọc team, so cùng giờ hôm qua) và MKT hôm nay.
    @State private var sale: API.Overview?
    @State private var cskh: API.Overview?
    @State private var mkt: API.MktAnalytics?
    /// Vận đơn hôm nay (/api/reports/van-don, cùng số trang Vận đơn): đơn chuyển đi, doanh số chuyển đi.
    @State private var vd: API.VanDon?
    /// Ô Tổng cộng trong Thống kê Pancake của từng POS hôm nay (/api/reports/pancake-ref); refLoaded: đã hỏi xong (có hay không).
    @State private var ref: API.PancakeRef?
    @State private var refLoaded = false
    /// Bản 34 (31/12/2026): máy chủ trả 403 cho số cả công ty: thẻ Doanh thu hôm nay ẩn hẳn, không báo lỗi.
    @State private var refDong = false
    @State private var error: String?
    @State private var loading = false
    @State private var loadedAt: Date?
    /// Ngày (giờ VN) của số đang hiện; bảng giải thích ghi đúng ngày này.
    @State private var loadedDay: String?
    /// Lúc bắt đầu lần tải gần nhất và ngày của nó: mở lại app sang ngày khác hoặc sau 10 phút thì tải lại.
    @State private var startedAt: Date?
    @State private var startedDay: String?
    /// Ngày|POS của số đang hiện (R-POS).
    @State private var loadedKey = ""
    /// Lần tải mới nhất; lần cũ về sau không ghi đè.
    @State private var gen = 0
    /// Mở lại tab mà số hôm nay chưa quá 60 giây thì không tải lại (kéo để làm mới thì luôn tải).
    @State private var fresh = Freshness()
    @State private var explain: MetricExplain?
    /// Bấm vào số tiền chính để xem đủ từng đồng (E2.4).
    @State private var showFullHero = false
    @Environment(\.scenePhase) private var phase
    /// Ẩn số tiền như app ngân hàng (con mắt trên thẻ), nhớ trên máy.
    @AppStorage("thp_hide_money") private var hideMoney = false

    var body: some View {
        @Bindable var nav = nav
        NavigationStack(path: $nav.homePath) {
            TabPage(title: "Hôm nay", greeting: "\(Self.hello()) \(auth.me?.displayName ?? "MEGATECH") · \(Fmt.weekday().replacingOccurrences(of: ",", with: ""))",
                    actions: [.sync, .eye, .bell]) {
                // Khung Gemini 01: dải phạm vi, thẻ doanh thu hôm nay, theo bộ phận, ca đang chạy, cần xử lý, lối tắt.
                scopePill
                hero
                // Giao diện 2.0 (V1): băng rôn xanh, lưới 2×2 bộ phận, ca đang chạy kiểu Flighty, cần xử lý.
                shiftCard
                todo.id("hom-nay-3")
                if let me = auth.me { HomeShortcuts(me: me, pos: nav.pos) }
            }
            .hrNotice(dept: "Tất cả")
            .appRoutes()
            .refreshable { await reload(force: true) }
            // POS chung (pill lọc ở Tổng quan, Đơn hàng…): đổi POS thì Hôm nay tải lại chỉ số của POS đó (R-POS).
            .task(id: nav.pos) { await load() }
            .onChange(of: hideMoney) { _, _ in Task { await pushIsland() } }
            // Quay lại app (mở khoá Face ID) sang ngày mới hoặc số đã cũ hơn 10 phút: tải lại, không để số hôm qua dưới chữ "hôm nay".
            .onChange(of: phase) { _, p in
                guard p == .active, let day = startedDay else { return }
                if day != VNDate.string(.now) || (startedAt.map { Date.now.timeIntervalSince($0) > 600 } ?? true) { Task { await load(force: true) } }
            }
            .sheet(item: $explain) { m in MTFilterSheet(title: m.title, existingNavigation: true) { ExplainSheet(m: m) { q in nav.homePath.append(.orders(q)) } } }
        }
    }

    // MARK: Lời chào

    static func hello(_ d: Date = .now) -> String {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = VNDate.tz
        let h = cal.component(.hour, from: d)
        return h < 11 ? "Chào buổi sáng," : h < 13 ? "Chào buổi trưa," : h < 18 ? "Chào buổi chiều," : "Chào buổi tối,"
    }

    // MARK: Thẻ số chính hôm nay

    private var scopeLine: String { "\(posScope.prefix(1).uppercased() + posScope.dropFirst()) · từ 0h đến \(loadedAt.map(Fmt.hm) ?? "giờ này")" }
    /// Máy chủ tự thu hẹp về POS được cấp (lib/access.ts); chủ hệ thống và tài khoản không giới hạn POS xem mọi POS.
    private var posScope: String {
        if !nav.pos.isEmpty { return "POS \(PosBreakdown.names[nav.pos] ?? nav.pos)" }
        let n = auth.me?.role == "owner" ? 0 : (auth.me?.posIds?.count ?? 0)
        return n == 0 ? "mọi POS" : "\(n) POS được cấp"
    }
    /// POS đang chọn (R-POS: chọn POS nào chỉ tính POS đó); rỗng = mọi POS được xem.
    private var posIds: [String] { nav.pos.isEmpty ? [] : [nav.pos] }
    /// Nguồn số được hỏi theo quyền (HomeSources, dùng chung với phần tải trước lúc hộp Face ID đang hiện).
    private var sources: HomeSources { HomeSources(auth.me) }
    private var canMkt: Bool { sources.mkt }
    private var canVd: Bool { sources.vd }
    private var canRef: Bool { sources.ref }
    private var showSale: Bool { sources.sale }
    private var showCskh: Bool { sources.cskh }
    private var vdOnly: Bool { canVd && !canRef && !showSale && !showCskh && !canMkt }
    private static func refSum(_ rows: [API.RefPos]) -> (revenue: Double, orders: Double, fromWeb: Int) {
        var r = (revenue: 0.0, orders: 0.0, fromWeb: 0)
        for p in rows { r.revenue += p.part.total.revenue; r.orders += p.part.total.orders; if p.source != "pancake" { r.fromWeb += 1 } }
        return r
    }

    /// Dải mảnh "Mọi POS · từ 0h đến HH:MM · ● Đồng bộ OK" (khung 01).
    private var scopePill: some View {
        HStack(spacing: 6) {
            Text(scopeLine).mtFont(.caption).fontWeight(.semibold).foregroundStyle(Palette.ink)
                .lineLimit(1).minimumScaleFactor(0.8)
            Spacer(minLength: 8)
            Circle().fill(sync.tone).frame(width: 7, height: 7)
            Text(sync.title).mtFont(.caption).fontWeight(.semibold).foregroundStyle(sync.tone).lineLimit(1)
        }
        .padding(.horizontal, 12).padding(.vertical, 7)
        .background(Palette.card, in: .rect(cornerRadius: 14))
        .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(Palette.line, lineWidth: 1) }
        .accessibilityElement(children: .combine)
    }

    private var hero: some View {
        VStack(alignment: .leading, spacing: MT.cardGap) {
            if canRef && !refDong { revenueHero }
            if !vdOnly { deptCard }
            else if let error { StateView(error: error, compact: true) { await reload(force: true) } }
        }.environment(\.thinking, loading && (sale != nil || cskh != nil))
    }

    /// Giải thích chung của thẻ Theo bộ phận: cách tính từng bộ phận đang có số.
    private var deptInfo: InfoText {
        var parts: [String] = ["Xem riêng, không cộng lại · so cùng giờ hôm qua."]
        if let t = sale?.current.total { parts.append("Sale\n" + revenueExplain(.sale, t, sale?.compare?.total, nil).definition) }
        if let t = cskh?.current.total { parts.append("CSKH\n" + revenueExplain(.cskh, t, cskh?.compare?.total, nil).definition) }
        if let a = mkt { parts.append("Marketing\n" + mktExplain(a).definition) }
        return InfoText(title: "Theo bộ phận", body: parts.joined(separator: "\n\n"))
    }

    /// Lưới 2×2 "Theo bộ phận" (giao diện V1): mỗi bộ phận một thẻ nổi khối; Sale, CSKH có vòng tỷ lệ chốt (Sale dưới 40% đỏ).
    private var deptCard: some View {
        VStack(alignment: .leading, spacing: MT.cellGap) {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Theo bộ phận").mtFont(.cardHeader).foregroundStyle(Palette.ink).chuTrenNen()
                    Text("Xem riêng, không cộng lại · So cùng giờ hôm qua").mtFont(.caption).foregroundStyle(Palette.muted).chuTrenNen()
                }
                Spacer(minLength: 8)
                InfoButton(deptInfo).modifier(HeaderSquare())
            }
            if let error { StateView(error: error, compact: true) { await reload(force: true) } }
            deptGrid
            if !showSale && !showCskh && !canMkt {
                Text("Tài khoản chưa được cấp xem doanh thu bộ phận.").font(.footnote).foregroundStyle(Palette.muted).chuTrenNen()
            }
        }.id("hom-nay-2")
    }
    private var deptGrid: some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
            if showSale { teamTile(.sale, sale) }
            if showCskh { teamTile(.cskh, cskh) }
            if canMkt { mktTile }
            if canVd { vdTile }
        }
    }
    private struct TileRing { let progress: Double; let text: String; let color: Color }
    private func teamTile(_ dept: CompanyDept, _ o: API.Overview?) -> some View {
        let t = o?.current.total
        let rate = t.flatMap { $0.rate ?? $0.closeRate }
        let ring = TileRing(progress: (rate ?? 0) / 100, text: Fmt.pct0(rate),
                            color: dept == .sale && (rate ?? 100) < Kit20.saleRedBelow ? Palette.bad : dept.tint)
        return deptTile(dept, amount: t?.closedNet, prev: o?.compare?.total.closedNet,
                        sub: t.map { "\(Fmt.int($0.closedOrders)) đơn chốt" }, ring: ring)
    }
    private var mktTile: some View {
        let c = mkt?.current
        let roas = c.flatMap { m in !posLimited ? m.roas : nil }  // ROAS đúng số máy chủ trả, không tự chia
        return deptTile(.mkt, amount: c?.net, prev: mkt?.prev.net,
                        sub: c.map { "\(Fmt.int($0.phones)) số về · \(Fmt.int($0.closed)) đơn XN" },
                        ring: TileRing(progress: (roas ?? 0) / 8, text: roas == nil ? "—" : Fmt.roas(roas), color: CompanyDept.mkt.tint))
    }
    private var vdTile: some View {
        let t = vd?.total
        let part = t.map { $0.closed > 0 ? $0.sent / $0.closed : 0 } ?? 0
        return deptTile(.vandon, amount: t?.sentNet, prev: nil, sub: t.map { "\(Fmt.int($0.sent)) đơn chuyển đi" },
                        ring: TileRing(progress: part, text: t.map { Fmt.int($0.sent) } ?? "—", color: CompanyDept.vandon.tint),
                        badge: "Tính riêng")
    }
    private func deptTile(_ dept: CompanyDept, amount: Double?, prev: Double?, sub: String?, ring: TileRing?, badge: String? = nil) -> some View {
        opener(dept) {
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .top, spacing: 4) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(dept.title).font(.system(size: 13, weight: .bold)).foregroundStyle(Palette.ink).lineLimit(1)
                        tileBadge(amount: amount, prev: prev, badge: badge)
                    }
                    Spacer(minLength: 2)
                    tileRing(dept, ring)
                }
                tileAmount(amount)
                Text(sub ?? " ").font(.system(size: 11)).foregroundStyle(Palette.muted).lineLimit(1).minimumScaleFactor(0.8)
            }
            .padding(14).frame(maxWidth: .infinity, alignment: .leading).cardSurface()
        }
    }
    @ViewBuilder private func tileRing(_ dept: CompanyDept, _ ring: TileRing?) -> some View {
        if let ring {
            MTActivityRing(progress: ring.progress, size: 40, lineWidth: 4.8, color: ring.color, center: ring.text)
                .foregroundStyle(Palette.ink)
        } else {
            Ico(dept.icon).font(.system(size: 14, weight: .semibold)).foregroundStyle(dept.tint)
                .frame(width: 32, height: 32).background(dept.tint.opacity(0.12), in: .circle)
        }
    }
    @ViewBuilder private func tileBadge(amount: Double?, prev: Double?, badge: String?) -> some View {
        if let badge {
            Text(badge).font(.system(size: 11, weight: .bold)).foregroundStyle(Palette.muted)
        } else if let amount, let d = Fmt.delta(amount, prev), !hideMoney {
            let down = d.hasPrefix("-")
            Text((down ? "↘ " : "↗ ") + d).font(.system(size: 11, weight: .bold, design: .rounded))
                .foregroundStyle(down ? Palette.bad : Palette.good)
        } else {
            Text(" ").font(.system(size: 11))
        }
    }
    @ViewBuilder private func tileAmount(_ amount: Double?) -> some View {
        if let amount {
            Text(money(amount)).font(.system(size: 20, weight: .heavy, design: .rounded)).monospacedDigit()
                .foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6).contentTransition(.numericText())
        } else if error == nil {
            Skeleton(height: 24)
        } else {
            Text("—").font(.system(size: 20, weight: .heavy, design: .rounded)).foregroundStyle(Palette.muted)
        }
    }

    private typealias RefTotals = (revenue: Double, orders: Double, fromWeb: Int)

    private func heroSource(_ n: Int, _ w: Int) -> String {
        let posTitle = nav.pos.isEmpty ? "\(n) POS" : (PosBreakdown.names[nav.pos] ?? nav.pos)
        return w == 0 ? "Tổng thống kê Pancake · \(posTitle)" : w == n ? "Web tự tính · \(posTitle)" : "Pancake \(n - w) POS + web tự tính \(w) POS"
    }

    /// Thẻ hero "DOANH THU HÔM NAY": vòng tỷ trọng theo POS, số lớn, đơn chốt, hôm qua cả ngày, ô từng POS, nút (i).
    private var revenueHero: some View {
        let cur = ref.map { Self.refSum($0.current) }, prev = ref.map { Self.refSum($0.previous) }
        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 6) {
                        Circle().fill(Kit20.mint).frame(width: 6, height: 6)
                        Text("Doanh thu hôm nay").font(.system(size: 12.5, weight: .semibold)).foregroundStyle(.white.opacity(0.82))
                    }
                    if let cur, let ref { Text(heroSource(ref.current.count, cur.fromWeb)).mtFont(.caption).foregroundStyle(.white.opacity(0.78)) }
                }
                Spacer(minLength: 8)
                if let cur, let ref {
                    metricInfo("Cách tính doanh thu hôm nay") { totalExplain(cur, prev, posCount: ref.current.count, day: ref.start) }
                }
            }
            if let cur, let ref {
                heroMain(cur, prev, ref)
                posTiles(ref.current)
                if cur.fromWeb > 0 {
                    let n = ref.current.count, w = cur.fromWeb
                    Label(w == n ? "Chưa đọc được thống kê Pancake; số web tính có thể cao hơn Pancake" : "\(w) POS chưa đọc được Pancake; phần web tính có thể cao hơn", so: "exclamationmark.triangle.fill")
                        .font(.footnote).foregroundStyle(Palette.warn)
                }
            } else if refLoaded {
                Label("Chưa đọc được số Tổng cộng của Pancake. Doanh thu từng bộ phận ở dưới.", so: "exclamationmark.triangle.fill")
                    .font(.footnote).foregroundStyle(Palette.warn)
                    .fixedSize(horizontal: false, vertical: true)
            } else { Skeleton(height: 180) }
        }.brandBanner()
    }

    @ViewBuilder private func heroMain(_ cur: RefTotals, _ prev: RefTotals?, _ ref: API.PancakeRef) -> some View {
        let n = ref.current.count
        let ring = ShareRing(parts: ref.current.map { (value: $0.part.total.revenue, color: PosInfo.color($0.posId)) },
                             center: "\(n) POS", caption: "\(Fmt.int(cur.orders)) đơn")
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                compactAmount(cur.revenue, onHero: true)
                Button {
                    if auth.me?.canView("overview") ?? false { nav.homePath.append(.overviewRef) }
                } label: {
                    VStack(alignment: .leading, spacing: 3) {
                        Text("\(Fmt.int(cur.orders)) đơn chốt · \(n) POS ›").mtFont(.caption).fontWeight(.semibold)
                        if let prev {
                            HStack {
                                Text("Hôm qua cả ngày:")
                                Spacer(minLength: 4)
                                Text(hideMoney ? "••• tr ₫" : Fmt.shortMoney(prev.revenue)).fontWeight(.semibold)
                            }.mtFont(.caption).foregroundStyle(.white.opacity(0.82))
                        }
                    }
                    .contentShape(.rect)
                }.buttonStyle(.bam)
            }.frame(maxWidth: .infinity, alignment: .leading)
            if auth.me?.canView("overview") ?? false {
                Button { nav.homePath.append(.overviewRef) } label: { ring }.buttonStyle(.bam)
            } else { ring }
        }
    }

    /// Dải kính mờ các POS (giao diện 2.0): tên, doanh thu, thanh tỷ trọng; 4 POS một hàng để băng rôn không cao quá.
    private func posTiles(_ rows: [API.RefPos]) -> some View {
        let top = max(1, rows.map { $0.part.total.revenue }.max() ?? 1)
        return LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: min(4, max(1, rows.count))), spacing: 10) {
            ForEach(rows, id: \.posId) { p in posTile(p, ratio: p.part.total.revenue / top) }
        }
        .padding(10).bannerGlass()
    }
    private func posTile(_ p: API.RefPos, ratio: Double) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(PosBreakdown.short[p.posId] ?? p.posId).font(.system(size: 10.5, weight: .medium))
                .foregroundStyle(.white.opacity(0.75)).lineLimit(1)
            Text(hideMoney ? "•••" : Fmt.short(p.part.total.revenue)).font(.system(size: 13.5, weight: .bold, design: .rounded))
                .monospacedDigit().foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.6)
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(.white.opacity(0.16))
                    Capsule().fill(PosInfo.color(p.posId)).frame(width: g.size.width * min(1, max(0.08, ratio)))
                }
            }.frame(height: 4)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(PosBreakdown.short[p.posId] ?? p.posId) \(money(p.part.total.revenue)), \(Fmt.int(p.part.total.orders)) đơn chốt")
    }

    private func metricInfo(_ title: String, make: @escaping () -> MetricExplain) -> some View {
        Button { explain = make() } label: {
            Ico("info.circle").modifier(HeaderSquare())
        }.buttonStyle(.bam).accessibilityLabel(title)
    }

    private func compactAmount(_ value: Double, size: CGFloat = 40, onHero: Bool = false) -> some View {
        let shown = hideMoney ? "••• tr ₫" : (showFullHero ? Fmt.money(value) : Fmt.shortMoney(value))
        return Text(shown).mtFont(.heroNumber)
            .lineLimit(1).minimumScaleFactor(0.52).contentTransition(.numericText())
            .foregroundStyle(onHero ? Color.white : Palette.ink)
            .contentShape(.rect)
            .onTapGesture {
                guard !hideMoney else { return }
                withAnimation(.snappy(duration: 0.18)) { showFullHero.toggle() }
            }
            .accessibilityElement(children: .ignore).accessibilityLabel(hideMoney ? "Đã ẩn số tiền" : Fmt.money(value))
    }

    /// Tiền gọn trong ô nhỏ, theo nút con mắt.
    private func money(_ n: Double) -> String { hideMoney ? "••• tr ₫" : Fmt.shortVnd(n) }
    /// Tiền đủ số trong bảng giải thích, cũng che khi bật con mắt.
    private func full(_ n: Double) -> String { hideMoney ? "••••••" : Fmt.money(n) }
    private var posLimited: Bool { !nav.pos.isEmpty || (auth.me?.role != "owner" && !(auth.me?.posIds ?? []).isEmpty) }
    /// Chạm mở trang bộ phận với kỳ Hôm nay + đúng POS đang lọc.
    @ViewBuilder private func opener<Content: View>(_ dept: CompanyDept, @ViewBuilder _ content: () -> Content) -> some View {
        if dept.canOpen(auth.me) {
            Button { nav.homePath.append(.dept(dept, period: .today, pos: nav.pos)) } label: { content().contentShape(.rect) }.buttonStyle(.bam)
        } else {
            content()
        }
    }

    // MARK: Giải thích cách tính

    private func totalExplain(_ cur: (revenue: Double, orders: Double, fromWeb: Int), _ prev: (revenue: Double, orders: Double, fromWeb: Int)?, posCount: Int, day: String) -> MetricExplain {
        let w = cur.fromWeb
        let source = w == 0 ? ". Cùng số anh thấy khi mở Thống kê Pancake từng POS."
            : "; \(w == posCount ? "cả \(w)" : "\(w)") POS chưa đọc được Pancake nên web tự tính từ đơn đã đồng bộ (tính cả đơn Chờ xác nhận nên phần đó có thể cao hơn Pancake)."
        return MetricExplain(
            title: "Doanh thu hôm nay", value: full(cur.revenue),
            definition: "Ô \"Tổng cộng · Doanh thu\" trong Thống kê của Pancake, lấy ngày hôm nay ở từng POS rồi cộng lại (\(posCount) POS)\(source) Đơn chốt: \(Fmt.int(cur.orders)).\nDoanh thu Sale, CSKH, MKT bên dưới là số riêng từng bộ phận, xem riêng, không cộng lại thành số này.",
            period: "Hôm nay \(Fmt.day(day)) · \(scopeLine)",
            previous: prev.map { ("Hôm qua cả ngày", full($0.revenue)) })
    }
    private func revenueExplain(_ dept: CompanyDept, _ t: API.Metrics, _ prev: API.Metrics?, _ r: API.Reconcile?) -> MetricExplain {
        let d = loadedDay ?? VNDate.string(.now)
        var rec: (ok: Bool, text: String)? = nil
        if let r {
            let ok = Int(t.closedOrders - r.orders) == 0 && abs(t.closedNet - r.net) < 1000
            rec = ok ? (true, "Khớp với đơn gốc: \(Fmt.int(r.orders)) đơn · \(full(r.net)).")
                : (false, "Lệch: bảng số liệu \(Fmt.int(t.closedOrders)) / \(full(t.closedNet)); đơn gốc \(Fmt.int(r.orders)) / \(full(r.net)). Kéo để làm mới.")
        }
        return MetricExplain(
            title: "Doanh thu \(dept.title) hôm nay", value: full(t.closedNet),
            definition: "Tiền các đơn có người bán thuộc bộ phận \(dept.title) (theo web nhân sự, người có hậu tố \(dept == .sale ? "SALE" : "CSKH")) chốt hôm nay: đơn vào Chờ xác nhận lần đầu trong khoảng từ 0h đến lúc tải số, trên \(posScope). Đơn đang huỷ không tính; đơn hoàn vẫn tính.\nTiền sau giảm giá và quà tặng, không cộng phí ship.\nCùng số với bảng \(dept.title) ở Tổng quan và trang \(dept.title) khi chọn Hôm nay. Hôm nay \(Fmt.int(t.closedOrders)) đơn chốt.",
            period: "Hôm nay \(Fmt.day(d)) · \(scopeLine)",
            previous: prev.map { ("Cùng giờ hôm qua", full($0.closedNet)) },
            reconcile: rec)
    }
    private func mktExplain(_ a: API.MktAnalytics) -> MetricExplain {
        let c = a.current
        return MetricExplain(
            title: "Doanh thu MKT hôm nay", value: full(c.net),
            definition: "Tiền các đơn có Marketer được xác nhận lần đầu hôm nay (từ 0h đến lúc tải số), trên \(posScope). MKT tính chốt là đã xác nhận trên Pancake: không tính đơn mới, chờ xác nhận, huỷ, xoá. Tiền sau giảm giá và quà tặng, không cộng phí ship.\nĐơn MKT do Sale hoặc CSKH gọi chốt nên cũng có trong doanh thu của bộ phận đó; ba số xem riêng.\nHôm nay: \(Fmt.int(c.closed)) đơn chốt, \(Fmt.int(c.phones)) số về, chi phí quảng cáo \(posLimited ? "chưa tách riêng từng POS" : (c.cost > 0 ? full(c.cost) : "chưa có")). Cùng số với trang Marketing khi chọn Hôm nay.",
            period: "Hôm nay \(Fmt.day(a.period.start)) · \(scopeLine)",
            previous: (a.previous.cutoff != nil ? "Cùng giờ hôm qua" : "Hôm qua", full(a.prev.net)))
    }

    // MARK: Việc cần xử lý

    private func cornerLink(_ title: String, _ route: Route) -> some View {
        NavigationLink(value: route) {
            HStack(spacing: 2) { Text(title); Image(systemName: "chevron.right").font(.system(size: 9, weight: .bold)) }
                .mtFont(.caption).fontWeight(.semibold).foregroundStyle(Palette.accent).frame(minHeight: 32)
        }.buttonStyle(.bam)
    }

    private var todo: some View {
        let items = alerts.items(sync: sync)
        return VStack(alignment: .leading, spacing: MT.cellGap) {
            HStack {
                Text("Cần xử lý · \(items.count)").mtFont(.cardHeader).foregroundStyle(Palette.ink)
                Spacer()
                cornerLink("Xem tất cả", .alerts)
            }
            if !alerts.loaded && items.isEmpty { Skeleton(height: 44) }
            else if items.isEmpty { AlertsEmpty(failed: alerts.failed, text: alerts.failText) { await alerts.refresh(maxAge: 0, me: auth.me) } }
            ForEach(items.prefix(3)) { AlertCompactLink(item: $0) }
        }
        .padding(MT.cardPad).frame(maxWidth: .infinity, alignment: .leading).cardSurface()
    }

    // MARK: Ca đang chạy

    @ViewBuilder private var shiftCard: some View {
        if auth.me?.canView("shift") ?? false {
            VStack(alignment: .leading, spacing: MT.cellGap) {
                HStack {
                    Text("Ca đang chạy").mtFont(.cardHeader).foregroundStyle(Palette.ink)
                    Spacer()
                    cornerLink("Xem ca", .page("shift"))
                }
                if let s = alerts.shift { shiftBody(s) }
                else if alerts.loaded { Text("Chưa đọc được số trong ca.").font(.footnote).foregroundStyle(Color.inkSoft) }
                else { Skeleton(height: 90) }
            }
            .padding(MT.cardPad).frame(maxWidth: .infinity, alignment: .leading).cardSurface()
        }
    }
    /// Ca đang chạy kiểu Flighty (giao diện 2.0): chấm trạng thái, Top 1, thanh ca có vạch mốc 40%, 3 ô số.
    private func shiftBody(_ s: API.Shift) -> some View {
        let rate = s.total.rate
        let low = (rate ?? 0) < Kit20.saleRedBelow
        let tone = rate == nil ? Palette.muted : low ? Palette.bad : Palette.good
        let top = s.staff.max { $0.closed < $1.closed }
        return NavigationLink(value: Route.page("shift")) {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 8) {
                    Circle().fill(tone).frame(width: 9, height: 9)
                    Text(top.map { "Top 1: \($0.name) · \(Fmt.int($0.closed)) chốt" } ?? "Chưa có ai chốt trong ca")
                        .font(.system(size: 12)).foregroundStyle(Palette.muted).lineLimit(1)
                }
                ShiftTrack(start: "\(s.hours.start)h", end: "\(s.hours.end)h", rate: (rate ?? 0) / 100, tone: tone)
                HStack(spacing: 8) {
                    shiftStat("Số nhận", Fmt.int(s.total.received), Palette.ink)
                    shiftStat("Đã chốt", Fmt.int(s.total.closed), Palette.ink)
                    shiftStat("Chốt nóng", rate == nil ? "—" : (low ? "▼ " : "✓ ") + Fmt.pct0(rate), tone)
                }
            }.contentShape(.rect)
        }.buttonStyle(MTPressStyle())
    }
    private func shiftStat(_ label: String, _ value: String, _ color: Color) -> some View {
        VStack(spacing: 2) {
            Text(label).font(.system(size: 10.5)).foregroundStyle(Palette.muted).lineLimit(1)
            Text(value).font(.system(size: 16, weight: .heavy, design: .rounded)).monospacedDigit().foregroundStyle(color)
                .lineLimit(1).minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 8)
        .background(Palette.wash, in: .rect(cornerRadius: MT.rCell, style: .continuous))
    }
    // MARK: Tải số

    @MainActor private func load(force: Bool = false) async {
        let d = VNDate.string(.now), ids = posIds, k = d + "|" + ids.joined(separator: ",")
        if !force, loadedAt != nil, loadedKey == k, let age = fresh.age(k) { LoadTrace.skip("trang-chu", age: age); return }
        if loadedKey != k { ref = nil; refLoaded = false; sale = nil; cskh = nil; mkt = nil; vd = nil; loadedAt = nil }
        loadedKey = k
        gen += 1; let g = gen
        loading = true; defer { if g == gen { loading = false } }
        let started = Date.now
        startedAt = started; startedDay = d
        let wantRef = canRef, wantSale = showSale, wantCskh = showCskh, wantMkt = canMkt, wantVd = canVd
        let trace = LoadTrace("trang-chu", requests: [wantRef, wantSale, wantCskh, wantMkt, wantVd].filter { $0 }.count)
        enum Part: @unchecked Sendable {
            case ref(Result<API.PancakeRef, Error>?), sale(Result<API.Overview, Error>?), cskh(Result<API.Overview, Error>?), mkt(Result<API.MktAnalytics, Error>?)
            case vd(Result<API.VanDon, Error>?)
        }
        let outcome = await withTaskGroup(of: Part.self, returning: (done: Bool, ok: Bool, failed: Error?).self) { group in
            var failed: Error? = nil
            var ok = false
            group.addTask { .ref(await attempt(wantRef, trace) { try await API.pancakeRef(start: d, end: d, posIds: ids) }) }
            group.addTask { .sale(await attempt(wantSale, trace) { try await API.overview(start: d, end: d, posIds: ids, team: "sale") }) }
            group.addTask { .cskh(await attempt(wantCskh, trace) { try await API.overview(start: d, end: d, posIds: ids, team: "cskh") }) }
            group.addTask { .mkt(await attempt(wantMkt, trace) { try await API.mktAnalytics(start: d, end: d, posIds: ids, marketerId: nil, teamId: nil, product: nil) }) }
            group.addTask { .vd(await attempt(wantVd, trace) { try await API.vanDon(start: d, end: d, posIds: ids) }) }
            for await part in group {
                let current = await MainActor.run { g == gen }
                guard !Task.isCancelled, current else { group.cancelAll(); return (false, ok, failed) }
                switch part {
                case .ref(let r):
                    switch r {
                    case .success(let v)?: await MainActor.run { ref = v; refLoaded = true }; ok = true; LaunchClock.mark("so-dau-tien")
                    case .failure(let e)?: await MainActor.run { ref = nil; refLoaded = true; if ChanQuyen.la403(e) { refDong = true } }
                    case nil: await MainActor.run { ref = nil; refLoaded = true }
                    }
                case .sale(let r):
                    switch r {
                    case .success(let v)?: await MainActor.run { sale = v }; ok = true; LaunchClock.mark("so-dau-tien")
                    case .failure(let e)?: await MainActor.run { sale = nil }; failed = failed ?? e
                    case nil: await MainActor.run { sale = nil }
                    }
                case .cskh(let r):
                    switch r {
                    case .success(let v)?: await MainActor.run { cskh = v }; ok = true; LaunchClock.mark("so-dau-tien")
                    case .failure(let e)?: await MainActor.run { cskh = nil }; failed = failed ?? e
                    case nil: await MainActor.run { cskh = nil }
                    }
                case .mkt(let r):
                    switch r {
                    case .success(let v)?: await MainActor.run { mkt = v }; ok = true; LaunchClock.mark("so-dau-tien")
                    case .failure(let e)?: await MainActor.run { mkt = nil }; failed = failed ?? e
                    case nil: await MainActor.run { mkt = nil }
                    }
                case .vd(let r):
                    switch r {
                    case .success(let v)?: await MainActor.run { vd = v }; ok = true; LaunchClock.mark("so-dau-tien")
                    case .failure(let e)?: await MainActor.run { vd = nil }; failed = failed ?? e
                    case nil: await MainActor.run { vd = nil }
                    }
                }
                if let failed, let text = LoadError.text(failed) { await MainActor.run { self.error = text } }
            }
            return (true, ok, failed)
        }
        trace.end(cancelled: !outcome.done)
        guard outcome.done else { return }
        if outcome.ok { loadedAt = started }
        loadedDay = d
        self.error = outcome.failed.flatMap { LoadError.text($0) }
        if outcome.failed == nil { fresh.stamp(k) } else { fresh.clear() }
        await pushIsland()
    }
    @MainActor private func pushIsland() async {
        // Build 21 S1/S2: doanh thu trên đảo là số Tổng cộng Pancake (không cộng Sale với CSKH); "so hôm qua" chỉ khi
        // hôm qua cùng nguồn (pancake-ref) và máy chủ đã cắt cùng giờ (prevCutoff), không thì bỏ.
        let cur = ref.map { Self.refSum($0.current).revenue }
        let prevCut = ref.flatMap { $0.prevCutoff == true ? Self.refSum($0.previous).revenue : nil }
        let st = sale?.current.total, ct = cskh?.current.total
        let m = mkt?.current
        let n = IslandCenter.Numbers(revenue: cur,
                                     nowSame: prevCut == nil ? nil : cur,
                                     prevSame: prevCut,
                                     saleRate: st.flatMap { $0.rate ?? $0.closeRate }, cskhRate: ct.flatMap { $0.rate ?? $0.closeRate },
                                     roas: m.flatMap { !posLimited ? $0.roas : nil },
                                     scope: nav.pos.isEmpty ? "Mọi POS" : (PosBreakdown.short[nav.pos] ?? nav.pos))
        await IslandCenter.shared.update(n, hideMoney: hideMoney)
    }
    @MainActor private func reload(force: Bool) async {
        let me = auth.me
        await runTogether([
            { await load(force: true) },
            { await sync.refresh(me: me) },
            { await alerts.refresh(maxAge: force ? 0 : 60, me: me) },
        ])
    }
}

/// Một dòng việc cần xử lý, chạm được khi người dùng mở được trang đích.
struct AlertLink: View {
    let item: AlertCenter.Item
    var body: some View {
        if let r = item.route { NavigationLink(value: r) { AlertRow(item: item) }.buttonStyle(.bam) }
        else { AlertRow(item: item) }
    }
}

/// Hàng gọn một dòng trong thẻ Cần xử lý ở Trang chủ (khung 01): chữ và "›".
struct AlertCompactLink: View {
    let item: AlertCenter.Item
    private var row: some View {
        HStack(spacing: 8) {
            Text(item.title).mtFont(.body).fontWeight(.semibold).foregroundStyle(Palette.ink).lineLimit(2)
            Spacer(minLength: 4)
            if item.route != nil { Image(systemName: "chevron.right").font(.system(size: 11, weight: .bold)).foregroundStyle(Palette.muted) }
        }
        .padding(.horizontal, 12).frame(minHeight: 44).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.wash, in: .rect(cornerRadius: MT.rCell))
        .contentShape(.rect)
        .accessibilityElement(children: .combine).accessibilityHint(item.sub)
    }
    var body: some View {
        if let r = item.route { NavigationLink(value: r) { row }.buttonStyle(.bam) }
        else { row }
    }
}

/// Không có dòng nào: báo không có việc khẩn cấp, hoặc báo chưa tải được kèm nút Thử lại (không báo yên khi mất mạng).
struct AlertsEmpty: View {
    let failed: Bool
    var text: String? = nil
    var retry: (() async -> Void)? = nil
    var body: some View {
        if failed {
            StateView(error: "Chưa tải được việc cần xử lý · \(text ?? "Không tải được")", retry: retry)
        } else {
            StateView(empty: "Không có việc khẩn cấp lúc này.", compact: true)
        }
    }
}

/// Một dòng việc cần xử lý (Trang chủ và trang Thông báo).
struct AlertRow: View {
    let item: AlertCenter.Item
    var body: some View {
        HStack(spacing: 12) {
            MetricIcon(item.icon, size: 18).foregroundStyle(item.tone.color).frame(width: 44, height: 44).background(item.tone.color.opacity(0.12), in: .circle)
            VStack(alignment: .leading, spacing: 2) {
                Text(item.title).mtFont(.cardHeader).foregroundStyle(Color.ink)
                Text(item.sub).mtFont(.caption).foregroundStyle(Color.inkSoft).fixedSize(horizontal: false, vertical: true)
            }
            Spacer()
            if item.route != nil { Image(systemName: "chevron.right").font(.system(size: 11, weight: .bold)).foregroundStyle(Color.inkSoft) }
        }
        .padding(MT.cardPad).cardSurface(radius: MT.rCard).accessibilityElement(children: .combine)
    }
}

/// Lối tắt chức năng kiểu app ngân hàng: lưới 4 cột, icon trong ô màu, theo quyền của người dùng.
struct HomeShortcuts: View {
    let me: API.Me
    var pos = ""
    struct Item: Identifiable { let id: String; let title: String; let icon: String; let tint: Color; let route: Route }
    static func newOrders(_ day: String, pos: String = "") -> OrderQuery { OrderQuery(start: day, end: day, posIds: pos.isEmpty ? [] : [pos], group: "new", basis: "created", title: "Đơn mới chưa chốt") }
    private var items: [Item] {
        let d = VNDate.string(.now)
        var r: [Item] = []
        if me.canView("shift") { r.append(Item(id: "shift", title: "Trong ca", icon: "clock.fill", tint: Palette.good, route: .page("shift"))) }
        if me.canView("raw-orders") { r.append(Item(id: "new", title: "Đơn mới chưa chốt", icon: "hourglass", tint: Palette.orange, route: .orders(Self.newOrders(d, pos: pos)))) }
        if me.canView("customers") { r.append(Item(id: "customers", title: "Tra khách", icon: "person.text.rectangle.fill", tint: Palette.info, route: .page("customers"))) }
        if me.canView("overview") { r.append(Item(id: "pos", title: "Theo từng POS", icon: "building.2.fill", tint: Palette.accent, route: .overview)) }
        if me.canView("calls") { r.append(Item(id: "calls", title: "Cuộc gọi CSKH", icon: "phone.fill", tint: Palette.teal, route: .dept(.cskh, page: "calls"))) }
        if me.canView("batches") { r.append(Item(id: "batches", title: "Data Sale", icon: "tray.full.fill", tint: Palette.good, route: .dept(.sale, page: "batches"))) }
        if me.canView("monthly") { r.append(Item(id: "monthly", title: "Báo cáo tháng", icon: "calendar", tint: Palette.purple, route: .page("monthly"))) }
        if me.canView("people") { r.append(Item(id: "approvals", title: "Duyệt nhân sự", icon: "checkmark.seal.fill", tint: Palette.orange, route: .hr("approvals"))) }
        return Array(r.prefix(8))
    }
    private func tile(_ x: Item) -> some View {
        NavigationLink(value: x.route) {
            VStack(spacing: 5) {
                MetricIcon(x.icon, size: 18).foregroundStyle(x.tint)
                Text(x.title).mtFont(.caption).fontWeight(.semibold).foregroundStyle(Palette.ink)
                    .multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.8)
            }
            .padding(.vertical, 10).padding(.horizontal, 4)
            .frame(maxWidth: .infinity, minHeight: 64)
            .background(Palette.wash, in: .rect(cornerRadius: MT.rCell))
            .overlay { RoundedRectangle(cornerRadius: MT.rCell).strokeBorder(Palette.line, lineWidth: 1) }
            .contentShape(.rect)
        }.buttonStyle(.bam)
    }
    var body: some View {
        let list = items
        if !list.isEmpty {
            VStack(alignment: .leading, spacing: MT.cellGap) {
                Text("Lối tắt").mtFont(.cardHeader).foregroundStyle(Palette.ink)
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: MT.cellGap), count: 4), spacing: MT.cellGap) {
                    ForEach(list) { x in tile(x) }
                }
            }
            .padding(MT.cardPad).frame(maxWidth: .infinity, alignment: .leading).cardSurface()
        }
    }
}

/// Nguồn số của Trang chủ được hỏi, cùng cổng quyền với máy chủ (VIEW_GATES trong lib/access.ts).
struct HomeSources {
    var ref = false, sale = false, cskh = false, mkt = false, vd = false
    init(_ me: API.Me?) {
        guard let me else { return }
        func canAny(_ v: [String]) -> Bool { v.contains { me.canView($0) } }
        let team = me.team ?? "all"
        let overviewApi = canAny(["overview", "center", "monthly", "compare", "custom", "batches", "cskh-overview", "sale-overview"])
        // Bản 34 (31/12/2026): pancake-ref là số cả công ty, đóng với tài khoản giới hạn (Leader, Mentor): không hỏi.
        ref = canAny(["overview", "center", "cskh-overview", "sale-overview"]) && !me.khongSoCongTy
        sale = team != "cskh" && overviewApi
        cskh = team != "sale" && overviewApi
        mkt = me.canView("mkt-roas")
        vd = me.canView("van-don")
    }
    func paths(day d: String, pos: String = "") -> [String] {
        let ids = pos.isEmpty ? [] : [pos]
        var out: [String] = []
        if ref { out.append(API.pancakeRefPath(start: d, end: d, posIds: ids)) }
        if sale { out.append(API.overviewPath(start: d, end: d, posIds: ids, team: "sale")) }
        if cskh { out.append(API.overviewPath(start: d, end: d, posIds: ids, team: "cskh")) }
        if mkt { out.append(API.mktAnalyticsPath(start: d, end: d, posIds: ids, marketerId: nil, teamId: nil, product: nil)) }
        if vd { out.append(API.vanDonPath(start: d, end: d, posIds: ids)) }
        return out
    }
}

/// Chạy một lần gọi API nếu được phép; trả kết quả hoặc lỗi (nil = không hỏi). Dùng để tải nhiều nguồn cùng lúc.
func attempt<T>(_ on: Bool, _ f: () async throws -> T) async -> Result<T, Error>? {
    guard on else { return nil }
    do { return .success(try await f()) } catch { return .failure(error) }
}
