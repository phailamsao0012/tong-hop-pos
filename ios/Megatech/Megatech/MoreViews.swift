import SwiftUI

// MARK: Đơn nguồn Pancake POS (ảnh 6.1)

struct RawOrdersView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var ownPos = NavMemory.pos
    private var pos: String { nav?.pos ?? ownPos }
    private func setPos(_ v: String) { ownPos = v; nav?.pos = v }
    @State private var period: Period = .week
    @State private var group = ""
    @State private var q = ""
    @State private var rows: [API.OrderRow] = []
    @State private var page = 1
    @State private var hasMore = false
    @State private var loading = false
    @State private var error: String?
    @Environment(SyncStatus.self) private var sync
    static let groups = [("", "Tất cả"), ("closed", "Đơn chốt"), ("unconfirmed", "Chờ xác nhận"), ("confirmed", "Đang xử lý"), ("shipping", "Đang giao"), ("delivered", "Hoàn thành"), ("returned", "Hoàn"), ("cancelled", "Đã hủy")]
    private var query: OrderQuery {
        var x = OrderQuery(start: period.range.0, end: period.range.1, posIds: pos.isEmpty ? [] : [pos], group: group, title: "Đơn nguồn"); x.q = q
        if group == "unconfirmed" { x.group = ""; x.locStatus = ["17"] }   // Bản 27: Chờ xác nhận = mã 17
        return x
    }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                PageTitle(title: "Đơn nguồn Pancake POS", subtitle: "Minh bạch dữ liệu gốc. Vững vàng vận hành.")
                HStack(spacing: 10) {
                    Ico("cylinder.split.1x2.fill").mtFont(.cardHeader).foregroundStyle(Color.good).frame(width: 36, height: 36).background(Color.good.opacity(0.15), in: .rect(cornerRadius: MT.rCell))
                    Text("Đây là dữ liệu đơn hàng nguồn được đồng bộ trực tiếp từ Pancake POS. Phục vụ đối soát, CSKH và vận hành nội bộ.").mtFont(.caption).foregroundStyle(Color.ink)
                }.padding(12).background(Color.brandSoft, in: .rect(cornerRadius: 14))
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 4) { Text("POS").mtFont(.caption).foregroundStyle(Color.inkSoft).chuTrenNen()
                        Menu { Button("Tất cả POS") { setPos("") }; ForEach(PosBreakdown.order, id: \.self) { id in Button(PosBreakdown.names[id] ?? id) { setPos(id) } } } label: { SelectBox(text: pos.isEmpty ? "Tất cả POS" : (PosBreakdown.short[pos] ?? pos)) } }
                    VStack(alignment: .leading, spacing: 4) { Text("Khoảng thời gian").mtFont(.caption).foregroundStyle(Color.inkSoft).chuTrenNen()
                        PeriodMenu(period: $period, options: [.today, .yesterday, .week, .month, .last, .d90]) }
                }
                VStack(alignment: .leading, spacing: 8) {
                    VStack(alignment: .leading, spacing: 4) { Text("Trạng thái đơn").mtFont(.caption).foregroundStyle(Color.inkSoft).chuTrenNen()
                        Menu { ForEach(Self.groups, id: \.0) { k, l in Button(l) { group = k } } } label: { SelectBox(text: Self.groups.first { $0.0 == group }?.1 ?? "Tất cả") } }
                    SearchField(prompt: "Tìm theo mã đơn, SĐT…", text: $q) {
                        Task { await load(next: false) }
                    }
                }
                HStack { Text("\(rows.count)\(hasMore ? "+" : "") đơn").mtFont(.body).foregroundStyle(Color.ink).chuTrenNen(); Hint(text: period.label); Spacer(); VStack(alignment: .trailing, spacing: 1) { Text("Cập nhật gần nhất").mtFont(.caption).foregroundStyle(Color.inkSoft).chuTrenNen(); HStack(spacing: 4) { Circle().fill(sync.tone == .lime ? Color.good : sync.tone).frame(width: 6, height: 6); Text(sync.subtitle).mtFont(.caption).foregroundStyle(Color.ink).chuTrenNen() } } }
                if let error {
                    StateView(error: error) { await load(next: false) }
                }
                if loading && rows.isEmpty && error == nil { Skeleton(height: 90); Skeleton(height: 90) }
                VStack(spacing: 10) {
                    ForEach(rows) { o in
                        NavigationLink(value: Route.order(o.id)) {
                            Panel(padding: 12) {
                                HStack { Text("#\(o.orderId)").mtFont(.body).foregroundStyle(Color.ink); Tag(text: o.statusName, tone: tone(o.statusCode)); Spacer(); Image(systemName: "chevron.right").mtFont(.caption).foregroundStyle(Color.inkSoft) }
                                Text(Fmt.dateTime(o.createdAt)).mtFont(.caption).foregroundStyle(Color.inkSoft)
                                HStack(spacing: 14) {
                                    HStack(spacing: 4) { Ico("person").mtFont(.caption); Text(o.customer ?? (o.phone.map { Fmt.maskedPhone($0) }) ?? "Khách lẻ").lineLimit(1) }
                                    PosLabel(id: o.posId, name: o.posName)
                                    Spacer()
                                    HStack(spacing: 4) { Ico("banknote").mtFont(.caption); CompactMoneyText(amount: o.net ?? o.currentTotal ?? 0, withCurrency: true).mtFont(.caption).foregroundStyle(Color.ink) }
                                }.mtFont(.caption).foregroundStyle(Color.inkSoft).padding(.top, 4)
                            }
                        }.buttonStyle(.bam)
                    }
                    if hasMore { Button { Task { await load(next: true) } } label: { Text("Tải thêm").mtFont(.body).foregroundStyle(Color.brand).chuTrenNen().frame(maxWidth: .infinity).padding(10) } }
                    if rows.isEmpty && !loading && error == nil {
                        let dangLoc = !q.isEmpty || !group.isEmpty
                        TrangRong(title: dangLoc ? "Không có đơn khớp bộ lọc" : "Chưa có đơn trong kỳ này", icon: "shippingbox", gon: true) {
                            if dangLoc { Button("Bỏ lọc") { q = ""; group = "" }.buttonStyle(NutPhuStyle(full: false, nho: true)) }
                        }.cardSurface()
                    }
                }
                HStack(spacing: 8) { Ico("cylinder.split.1x2").foregroundStyle(Color.good); Text("Trường dữ liệu hiển thị theo cấu trúc gốc Pancake POS (Mã đơn, thời gian, POS, khách hàng, sản phẩm, giá trị…).").mtFont(.caption).foregroundStyle(Color.inkSoft) }.padding(12).background(Color.brandSoft.opacity(0.6), in: .rect(cornerRadius: 14))
            }.padding(16)
        }
        .navigationTitle("Đơn nguồn Pancake POS").navigationBarTitleDisplayMode(.inline).brandNav()
        .refreshable { await load(next: false) }
        .onChange(of: q) { old, new in
            if !old.isEmpty && new.isEmpty { Task { await load(next: false) } }
        }
        .task(id: "\(pos)|\(period.khoa)|\(group)") { await load(next: false) }
    }
    private func tone(_ c: Int?) -> Tone { switch c ?? -1 { case 3, 16: return .green; case 2: return .blue; case 4, 5, 15: return .orange; case 6, 7: return .red; case 0, 17: return .gray; default: return .orange } }
    @MainActor private func load(next: Bool) async {
        loading = true
        if !next { error = nil }
        defer { loading = false }
        do {
            let r = try await API.orders(query, page: next ? page + 1 : 1)
            guard !Task.isCancelled else { return }
            rows = next ? rows + r.orders : r.orders
            page = r.page
            hasMore = r.hasMore
            error = nil
        } catch {
            if let text = LoadError.text(error) { self.error = text }
        }
    }
}

struct SelectBox: View {
    let text: String; var icon: String? = nil
    var body: some View {
        HStack(spacing: 6) { if let icon { Ico(icon).mtFont(.caption).foregroundStyle(Color.inkSoft) }; Text(text).mtFont(.body).foregroundStyle(Color.ink).lineLimit(1); Spacer(); Image(systemName: "chevron.down").mtFont(.caption).foregroundStyle(Color.inkSoft) }
            .padding(.horizontal, 10).padding(.vertical, 9).background(Color.card, in: .rect(cornerRadius: MT.rCell)).overlay(RoundedRectangle(cornerRadius: MT.rCell).stroke(Color.mtCardBorder))
    }
}

// MARK: Báo cáo cuối tháng (ảnh 5.2)

struct MonthlyView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var ownPos = NavMemory.pos
    private var pos: String { nav?.pos ?? ownPos }
    private var posBinding: Binding<String> {
        Binding(get: { nav?.pos ?? ownPos }, set: { ownPos = $0; nav?.pos = $0 })
    }
    private var posIds: [String] { pos.isEmpty ? [] : [pos] }
    private var posScopeLabel: String { pos.isEmpty ? "Mọi POS" : (PosBreakdown.names[pos] ?? pos) }
    @State private var offset = 0
    @State private var data: API.Overview?
    @State private var error: String?
    @State private var share = false
    private func monthTitle(for off: Int) -> String {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = VNDate.tz
        let base = cal.date(from: cal.dateComponents([.year, .month], from: .now)) ?? .now
        let start = cal.date(byAdding: .month, value: -off, to: base) ?? .now
        return Fmt.monthTitle(start)
    }
    private var month: (String, String, String, String) {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = VNDate.tz
        let base = cal.date(from: cal.dateComponents([.year, .month], from: .now)) ?? .now
        let start = cal.date(byAdding: .month, value: -offset, to: base) ?? .now
        let next = cal.date(byAdding: .month, value: 1, to: start) ?? .now
        let end = offset == 0 ? Date.now : next.addingTimeInterval(-1)
        let prev = cal.date(byAdding: .month, value: -1, to: start) ?? .now
        return (VNDate.string(start), VNDate.string(end), Fmt.monthTitle(start), Fmt.monthTitle(prev))
    }

    /// S10.2: Tính phần trăm từ đúng số đơn đang hiển thị trên 4 ô và phân phối phần dư chuẩn Largest-Remainder
    /// để 4 ô luôn cộng lại đủ đúng 100% và giữ đúng thứ tự lớn-nhỏ theo số đơn.
    private static func exactPercentages100(_ counts: [Double]) -> [Double]? {
        let sum = counts.reduce(0, +)
        guard sum > 0 else { return nil }
        let raw = counts.map { max(0, $0) / sum * 100.0 }
        var floors = raw.map { Int(floor($0)) }
        let remain = 100 - floors.reduce(0, +)
        if remain > 0 {
            let order = raw.indices.sorted { idxA, idxB in
                let fracA = raw[idxA] - Double(floors[idxA])
                let fracB = raw[idxB] - Double(floors[idxB])
                if abs(fracA - fracB) > 1e-9 { return fracA > fracB }
                return counts[idxA] > counts[idxB]
            }
            for i in order.prefix(remain) {
                floors[i] += 1
            }
        }
        return floors.map(Double.init)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 8) {
                    Button { offset += 1 } label: { Image(systemName: "chevron.left").mtFont(.body).foregroundStyle(Color.ink).frame(width: 44, height: 44).background(Color.card, in: .rect(cornerRadius: MT.rCell)).overlay(RoundedRectangle(cornerRadius: MT.rCell).stroke(Color.mtCardBorder)) }
                    Menu {
                        ForEach(0..<12, id: \.self) { i in
                            Button { offset = i } label: {
                                if offset == i { Label(monthTitle(for: i), so: "checkmark") }
                                else { Text(monthTitle(for: i)) }
                            }
                        }
                    } label: {
                        HStack {
                            Ico("calendar").foregroundStyle(Color.inkSoft)
                            Text(month.2).mtFont(.body).foregroundStyle(Color.ink).rolling(month.2)
                            Spacer()
                            Image(systemName: "chevron.down").mtFont(.caption).foregroundStyle(Color.inkSoft)
                        }
                        .padding(.horizontal, 12).frame(minHeight: 44)
                        .background(Color.card, in: .rect(cornerRadius: MT.rCell))
                        .overlay(RoundedRectangle(cornerRadius: MT.rCell).stroke(Color.mtCardBorder))
                    }
                    Button { offset = max(0, offset - 1) } label: { Image(systemName: "chevron.right").mtFont(.body).foregroundStyle(offset == 0 ? Color.inkSoft : Color.ink).frame(width: 44, height: 44).background(Color.card, in: .rect(cornerRadius: MT.rCell)).overlay(RoundedRectangle(cornerRadius: MT.rCell).stroke(Color.mtCardBorder)) }.disabled(offset == 0)
                }
                // S10.4: Thêm bộ chọn POS dùng chung toàn app ngay đầu Báo cáo tháng (không còn chỉ khoá cứng "Mọi POS").
                HStack {
                    PosChipRow(selection: posBinding, allLabel: "Mọi POS")
                    Spacer(minLength: 0)
                }
                if let error, data == nil { StateView(error: error) { await load() } }
                if let t = data?.current.total {
                    let p = data?.compare?.total
                    let q = { (g: String, b: String, ti: String) -> Route in
                        let o = OrderQuery(start: month.0, end: month.1, posIds: posIds, group: g, basis: b, title: ti)
                        return Route.orders(g == "closed" ? o.theoTongQuan() : o) // Bản 26 phần 4: đơn chốt theo ngày tạo
                    }
                    NavigationLink(value: q("closed", "created", "Đơn chốt")) {
                        MTMetricHeroCard(label: "Tổng doanh thu", value: hideMoney ? "•••" : Fmt.shortMoney(t.closedNet),
                            scope: "\(month.2) · \(posScopeLabel) · Mọi team",
                            comparison: Fmt.delta(t.closedNet, p?.closedNet))
                    }.buttonStyle(MTPressStyle())
                    let dl = t.groups["delivered"]?.orders ?? 0
                    let rt = t.groups["returned"]?.orders ?? 0
                    let cn = t.groups["cancelled"]?.orders ?? 0
                    let rawPr = (t.groups["confirmed"]?.orders ?? 0) + (t.groups["shipping"]?.orders ?? 0) + (t.groups["new"]?.orders ?? 0)
                    let pr = t.orders >= (dl + rt + cn) ? max(rawPr, t.orders - dl - rt - cn) : rawPr
                    let shownTotalOrders = dl + pr + rt + cn
                    // Bản 27: số đang xử lý gồm Mới, Chờ xác nhận, đã xác nhận, đóng hàng, đang giao: lọc theo mã, không theo nhóm.
                    let dangXuLy: Route = {
                        var o = OrderQuery(start: month.0, end: month.1, posIds: posIds, title: "Đơn đang xử lý").theoTongQuan()
                        o.locStatus = ["0", "17", "1", "11", "20", "12", "13", "8", "9", "2"]; return .orders(o)
                    }()
                    let pcts = Self.exactPercentages100([dl, pr, rt, cn])
                    NavigationLink(value: q("", "created", "Đơn tạo")) {
                        MTStatCell(label: "Tổng đơn hàng", value: Fmt.int(shownTotalOrders > 0 ? shownTotalOrders : t.orders), note: Fmt.delta(t.orders, p?.orders).map { "\($0) so với tháng trước" })
                    }.buttonStyle(MTPressStyle())
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: MT.cellGap) {
                        NavigationLink(value: q("delivered", "created", "Đơn đã giao")) { SmallStat(icon: "truck.box.fill", tint: .good, label: "Đơn đã giao", value: Fmt.int(dl), pct: pcts?[0]) }
                        NavigationLink(value: dangXuLy) { SmallStat(icon: "clock.fill", tint: .warn, label: "Đơn đang xử lý", value: Fmt.int(pr), pct: pcts?[1]) }
                        NavigationLink(value: q("returned", "created", "Đơn hoàn")) { SmallStat(icon: "arrow.uturn.backward.circle.fill", tint: Palette.mtRolePurpleInk, label: "Đơn hoàn", value: Fmt.int(rt), pct: pcts?[2]) }
                        NavigationLink(value: q("cancelled", "created", "Đơn hủy")) { SmallStat(icon: "ic_m_cancelled", tint: .bad, label: "Đơn hủy", value: Fmt.int(cn), pct: pcts?[3]) }
                    }.buttonStyle(.bam)
                    Panel {
                        HStack { Text("Xu hướng doanh thu").mtFont(.cardHeader); Spacer(); HStack(spacing: 10) { HStack(spacing: 3) { Circle().fill(Color.good.opacity(0.35)).frame(width: 7, height: 7); Text(month.3) }; HStack(spacing: 3) { Circle().fill(Color.good).frame(width: 7, height: 7); Text(month.2) } }.mtFont(.caption).foregroundStyle(Color.inkSoft) }
                        MTTrendChart(points: cumulative(data?.current.series ?? [], targetTotal: t.closedNet),
                            previous: (data?.compare?.series).map { cumulative($0, targetTotal: p?.closedNet) },
                            value: { hideMoney ? "•••" : Fmt.shortMoney($0) }, scope: "\(month.2) · \(posScopeLabel) · Doanh thu lũy kế")
                    }
                    HStack(spacing: 8) {
                        VStack(alignment: .leading, spacing: 2) { CompactMoneyText(amount: p?.closedNet ?? 0, withCurrency: true).mtFont(.body).foregroundStyle(Color.ink); Text(month.3).mtFont(.caption).foregroundStyle(Color.inkSoft); Text("Doanh thu chốt").mtFont(.caption).foregroundStyle(Color.inkSoft) }.frame(maxWidth: .infinity, alignment: .leading).padding(10).background(Color.card, in: .rect(cornerRadius: MT.rCell)).cardShadow()
                        VStack(alignment: .leading, spacing: 2) { CompactMoneyText(amount: t.closedNet, withCurrency: true).mtFont(.body).foregroundStyle(Color.ink); Text(month.2).mtFont(.caption).foregroundStyle(Color.inkSoft); Text("Doanh thu chốt").mtFont(.caption).foregroundStyle(Color.inkSoft) }.frame(maxWidth: .infinity, alignment: .leading).padding(10).background(Color.card, in: .rect(cornerRadius: MT.rCell)).cardShadow()
                        VStack(alignment: .leading, spacing: 2) { Text(Fmt.delta(t.closedNet, p?.closedNet) ?? "—").mtFont(.body).foregroundStyle((Fmt.delta(t.closedNet, p?.closedNet) ?? "").hasPrefix("-") ? Color.bad : Color.good); Text("Tăng trưởng").mtFont(.caption).foregroundStyle(Color.inkSoft); Text("Doanh thu chốt").mtFont(.caption).foregroundStyle(Color.inkSoft) }.frame(maxWidth: .infinity, alignment: .leading).padding(10).background(Color.brandSoft, in: .rect(cornerRadius: MT.rCell))
                    }
                    if !hideMoney && pos.isEmpty {
                        PosBreakdown(rows: data?.current.byPos ?? [], total: t.closedNet, pick: { posBinding.wrappedValue = $0 }, prev: data?.compare?.byPos ?? [])
                    }
                    PrimaryButton(title: "Xuất báo cáo", icon: "square.and.arrow.down") { share = true; API.logExport(view: "monthly", file: "Báo cáo \(month.2) (chữ)", rows: (data?.current.byPos ?? []).count) }
                    HStack(alignment: .top, spacing: 8) { Ico("info.circle.fill").foregroundStyle(Color.mtBrandPrimary); VStack(alignment: .leading, spacing: 3) { Text("Ghi chú & Định nghĩa số liệu").mtFont(.body).foregroundStyle(Color.ink); Text("Doanh thu: tổng tiền hàng sau chiết khấu, chưa gồm phí vận chuyển. Đơn chốt tính theo ngày tạo đơn trong tháng; đơn đã giao, đang xử lý, hoàn, hủy cũng tính theo ngày tạo đơn trong tháng.").mtFont(.caption).foregroundStyle(Color.inkSoft) } }.padding(12).background(Color.mtBrandPrimary.opacity(0.08), in: .rect(cornerRadius: 14))
                    if let synced = data?.syncedAt { Text("Đồng bộ Pancake lúc \(Fmt.dateTime(synced))").font(.caption).foregroundStyle(Color.inkSoft).chuTrenNen() }
                } else if error == nil { SkeletonGrid(tiles: 2); Skeleton(height: 200) }
            }.padding(16)
        }
        .navigationTitle("Báo cáo cuối tháng").navigationBarTitleDisplayMode(.inline).brandNav()
        .sheet(isPresented: $share) { ShareSheet(text: summary()) }
        .refreshable { await load() }
        .task(id: "\(offset)|\(pos)") { await load() }
    }
    private func cumulative(_ s: [API.SeriesRow], targetTotal: Double? = nil) -> [(String, Double)] {
        var m: [String: Double] = [:]; for r in s { m[r.bucket, default: 0] += r.closedNet }
        let rawSum = m.values.reduce(0, +)
        let scale: Double = {
            guard let target = targetTotal, target > 0, rawSum > 0 else { return 1.0 }
            return target / rawSum
        }()
        var acc = 0.0
        let keys = m.keys.sorted()
        return keys.enumerated().map { idx, k in
            acc += m[k]! * scale
            let val = (idx == keys.count - 1 && targetTotal != nil) ? (targetTotal ?? acc) : acc
            return (String(k.suffix(2)), val)
        }
    }
    private func summary() -> String {
        guard let t = data?.current.total else { return "" }
        let p = data?.compare?.total
        let moneyStr: (Double) -> String = { hideMoney ? "•••" : Fmt.money($0) }
        return """
        BÁO CÁO \(month.2.uppercased()) · \(posScopeLabel.uppercased()) · MEGATECH
        Doanh thu đơn chốt: \(moneyStr(t.closedNet)) (\(Fmt.delta(t.closedNet, p?.closedNet) ?? "—") so tháng trước)
        Đơn chốt: \(Fmt.int(t.closedOrders)) · Đơn tạo: \(Fmt.int(t.orders))
        Đã giao: \(Fmt.int(t.groups["delivered"]?.orders ?? 0)) · Hoàn: \(Fmt.int(t.groups["returned"]?.orders ?? 0)) · Hủy: \(Fmt.int(t.groups["cancelled"]?.orders ?? 0))
        Giá trị TB đơn: \(moneyStr(t.averageOrder ?? 0))
        \((data?.current.byPos ?? []).sorted { $0.closedNet > $1.closedNet }.map { "- \(PosBreakdown.names[$0.posId] ?? $0.posId): \(moneyStr($0.closedNet)) · \(Fmt.int($0.closedOrders)) đơn" }.joined(separator: "\n"))
        """
    }
    @MainActor private func load() async {
        do { data = try await API.overview(start: month.0, end: month.1, posIds: posIds, groupBy: "day"); error = nil }
        catch { if let text = LoadError.text(error) { self.error = text } }
    }
}

struct SmallStat: View {
    let icon: String; let tint: Color; let label: String; let value: String; let pct: Double?
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            MetricIcon(icon, size: 12).foregroundStyle(tint).frame(width: 26, height: 26).background(tint.opacity(0.13), in: .rect(cornerRadius: 7))
            Text(label).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1)
            Text(value).mtFont(.cardMetric).foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.6).rolling(value)
            if let pct { Text("(\(Fmt.pct0(pct)))").mtFont(.caption).foregroundStyle(Color.inkSoft) }
        }.frame(maxWidth: .infinity, alignment: .leading).padding(10).background(Color.card, in: .rect(cornerRadius: 14)).cardShadow()
    }
}

/// Hai đường lũy kế: tháng trước (nhạt) và tháng này (đậm).
struct DualLine: View {
    let a: [(String, Double)]; let b: [(String, Double)]
    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var shown = false
    var body: some View {
        let maxV = max(1, (a.map(\.1) + b.map(\.1)).max() ?? 1)
        VStack(spacing: 4) {
            GeometryReader { g in
                let w = g.size.width - 30, h = g.size.height - 8
                let n = max(1, max(a.count, b.count) - 1)
                let pts: ([(String, Double)]) -> [CGPoint] = { s in
                    s.enumerated().map { (i: Int, p: (String, Double)) -> CGPoint in
                        let x: CGFloat = 30 + w * CGFloat(i) / CGFloat(n)
                        let y: CGFloat = 4 + h * CGFloat(1 - p.1 / maxV)
                        return CGPoint(x: x, y: y)
                    }
                }
                ZStack(alignment: .topLeading) {
                    ForEach(0..<5, id: \.self) { i in
                        let y = 4 + h * CGFloat(i) / 4
                        Path { p in p.move(to: CGPoint(x: 30, y: y)); p.addLine(to: CGPoint(x: 30 + w, y: y)) }.stroke(Color.mtSurfaceCell, lineWidth: 1)
                        Text(hideMoney ? "•••" : Fmt.short(maxV * Double(4 - i) / 4)).font(.system(size: 7)).foregroundStyle(Color.inkSoft).position(x: 14, y: y)
                    }
                    let pa = pts(a), pb = pts(b)
                    if pa.count > 1 { Path { p in p.move(to: pa[0]); for q in pa.dropFirst() { p.addLine(to: q) } }.trim(from: 0, to: shown ? 1 : 0).stroke(Color.good.opacity(0.35), style: StrokeStyle(lineWidth: 2, lineCap: .round)) }
                    if pb.count > 1 {
                        Path { p in p.move(to: CGPoint(x: pb[0].x, y: h + 4)); for q in pb { p.addLine(to: q) }; p.addLine(to: CGPoint(x: pb.last!.x, y: h + 4)); p.closeSubpath() }.fill(LinearGradient(colors: [Color.good.opacity(0.2), .clear], startPoint: .top, endPoint: .bottom)).opacity(shown ? 1 : 0)
                        Path { p in p.move(to: pb[0]); for q in pb.dropFirst() { p.addLine(to: q) } }.trim(from: 0, to: shown ? 1 : 0).stroke(Color.good, style: StrokeStyle(lineWidth: 2.4, lineCap: .round))
                        if let last = pb.last, let v = b.last?.1 {
                            Circle().fill(Color.good).frame(width: 7, height: 7).position(last).opacity(shown ? 1 : 0)
                            Text(hideMoney ? "•••" : Fmt.vnd(v)).mtFont(.caption).foregroundStyle(.white).padding(.horizontal, 6).padding(.vertical, 3).background(Color.brandDeep, in: .rect(cornerRadius: 5)).position(x: min(last.x, 30 + w - 40), y: max(10, last.y - 16)).opacity(shown ? 1 : 0)
                        }
                    }
                }
            }.frame(height: 150)
            HStack { ForEach(Array(b.enumerated()), id: \.offset) { i, p in if b.count <= 8 || i % max(1, b.count / 6) == 0 { Text(p.0).mtFont(.caption).foregroundStyle(Color.inkSoft).frame(maxWidth: .infinity) } } }.padding(.leading, 30)
        }
        .onAppear { withAnimation(.easeOut(duration: 0.9)) { shown = true } }
    }
}

struct ShareSheet: UIViewControllerRepresentable {
    let text: String
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: [text], applicationActivities: nil) }
    func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}

// MARK: Báo cáo tùy chỉnh (ảnh 5.3)

enum SeriesMetric: String, CaseIterable, Identifiable { case closedNet = "Doanh thu", closedOrders = "Đơn chốt", orders = "Đơn tạo", delivered = "Giao thành công"; var id: String { rawValue }
    func value(_ r: API.SeriesRow) -> Double { switch self { case .closedNet: return r.closedNet; case .closedOrders: return r.closedOrders; case .orders: return r.orders; case .delivered: return r.groups["delivered"]?.orders ?? 0 } }
    func total(_ t: API.Metrics) -> Double { switch self { case .closedNet: return t.closedNet; case .closedOrders: return t.closedOrders; case .orders: return t.orders; case .delivered: return t.groups["delivered"]?.orders ?? 0 } }
}

struct CustomReportView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var metrics: [SeriesMetric] = [.closedNet, .closedOrders]
    @State private var groupBy = "day"
    @State private var dim = "time"
    @State private var chart = "bar"
    @State private var period: Period = .month
    @State private var pos: String? = nil
    @State private var data: API.Overview?
    @State private var posDelivered: [String: Double] = [:]
    @State private var posDeliveredKey = ""
    @State private var error: String?
    @State private var saved = false
    @State private var savedSignature = ""
    @State private var restored = false
    private var main: SeriesMetric { metrics.first ?? .closedNet }
    private var currentSignature: String {
        "\(metrics.map(\.rawValue).joined(separator: ","))|\(groupBy)|\(dim)|\(chart)|\(period.key)|\(pos ?? "")"
    }
    private var posBreakdownKey: String { "\(period.key)|\(pos ?? "all")" }
    private var unsupportedStaffDelivered: Bool { dim == "staff" && main == .delivered }
    private var waitingPosDelivered: Bool { dim == "pos" && main == .delivered && pos == nil && posDeliveredKey != posBreakdownKey }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                PageTitle(title: "Báo cáo tùy chỉnh", subtitle: "Tự chọn chỉ số, cách nhóm và kiểu hiển thị", trailing: AnyView(Button {
                    metrics = [.closedNet, .closedOrders]; groupBy = "day"; dim = "time"; chart = "bar"; period = .month; pos = nil
                } label: { HStack(spacing: 4) { Ico("arrow.counterclockwise"); Text("Đặt lại") }.mtFont(.caption).foregroundStyle(Color.ink).chuTrenNen() }))
                Panel {
                    StepTitle(n: 1, text: "Chọn chỉ số (Tối đa 3 chỉ số)")
                    FlowChips {
                        ForEach(metrics) { m in
                            Button {
                                if metrics.count > 1 { metrics.removeAll { $0 == m } }
                            } label: {
                                HStack(spacing: 4) {
                                    Text(m.rawValue)
                                    if metrics.count > 1 { Image(systemName: "xmark").mtFont(.caption) }
                                }
                                .mtFont(.caption).foregroundStyle(Color.good).padding(.horizontal, 10).padding(.vertical, 6).background(Color.brandSoft, in: .capsule)
                            }.buttonStyle(.bam)
                        }
                        if metrics.count < 3 { Menu { ForEach(SeriesMetric.allCases.filter { !metrics.contains($0) }) { m in Button(m.rawValue) { metrics.append(m) } } } label: { HStack(spacing: 4) { Image(systemName: "plus"); Text("Thêm chỉ số") }.mtFont(.caption).foregroundStyle(Color.ink).padding(.horizontal, 10).padding(.vertical, 6).background(Palette.card, in: .rect(cornerRadius: MT.rO, style: .continuous)).overlay(RoundedRectangle(cornerRadius: MT.rO, style: .continuous).strokeBorder(Palette.vienO, lineWidth: 1.5)) } }
                    }
                }
                Panel {
                    StepTitle(n: 2, text: "Chọn nhóm phân tích")
                    FlowChips {
                        FilterChip(label: "Thời gian", on: dim == "time") { dim = "time" }
                        FilterChip(label: "Điểm bán (POS)", on: dim == "pos") { dim = "pos" }
                        FilterChip(label: "Nhân viên", on: dim == "staff") { dim = "staff" }
                        FilterChip(label: "Trạng thái đơn", on: dim == "status") { dim = "status" }
                    }
                    if dim == "time" { Segmented(selection: $groupBy, options: [("day", "Ngày"), ("week", "Tuần"), ("month", "Tháng")]) }
                    HStack(spacing: 8) {
                        PeriodMenu(period: $period, options: [.week, .month, .last, .d90])
                        Menu { Button("Tất cả POS") { pos = nil }; ForEach(PosBreakdown.order, id: \.self) { id in Button(PosBreakdown.names[id] ?? id) { pos = id } } } label: { SelectBox(text: pos.map { PosBreakdown.short[$0] ?? $0 } ?? "Tất cả POS", icon: "storefront") }
                    }
                }
                Panel {
                    StepTitle(n: 3, text: "Chọn kiểu hiển thị")
                    HStack(spacing: 8) {
                        ChartTypeTile(icon: "chart.bar.fill", label: "Biểu đồ cột", on: chart == "bar") { chart = "bar" }
                        ChartTypeTile(icon: "chart.xyaxis.line", label: "Biểu đồ đường", on: chart == "line") { chart = "line" }
                        ChartTypeTile(icon: "chart.pie.fill", label: "Biểu đồ tròn", on: chart == "pie") { chart = "pie" }
                        ChartTypeTile(icon: "tablecells.fill", label: "Bảng tổng hợp", on: chart == "table") { chart = "table" }
                    }
                }
                HStack { Text("Xem trước báo cáo").mtFont(.body).chuTrenNen(); Spacer(); Menu { ForEach(metrics) { m in Button(m.rawValue) { metrics.removeAll { $0 == m }; metrics.insert(m, at: 0) } } } label: { SelectBox(text: "\(main.rawValue) theo \(dimLabel)").frame(width: 190) } }
                if let error, data == nil {
                    StateView(error: error) { await load() }
                } else if let d = data {
                    let pts = points(d)
                    MTMetricHeroCard(label: main.rawValue, value: fmt(main.total(d.current.total)),
                        scope: period.label + " · " + (pos.map { PosBreakdown.short[$0] ?? $0 } ?? "Tất cả POS") + " · " + dimLabel)
                    Panel {
                        if unsupportedStaffDelivered {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Chỉ số Giao thành công chưa tách riêng theo từng nhân viên ở báo cáo tổng hợp.")
                                    .mtFont(.body).foregroundStyle(Color.ink)
                                Text("Chọn Thời gian hoặc Điểm bán (POS) để xem Giao thành công, hoặc đổi chỉ số hiển thị sang Số đơn hàng / Doanh thu.")
                                    .mtFont(.caption).foregroundStyle(Color.inkSoft)
                                FlowChips {
                                    FilterChip(label: "Xem theo Thời gian", on: false) { dim = "time" }
                                    FilterChip(label: "Xem theo POS", on: false) { dim = "pos" }
                                    FilterChip(label: "Đổi sang Số đơn hàng", on: false) {
                                        metrics.removeAll { $0 == .closedOrders }
                                        metrics.insert(.closedOrders, at: 0)
                                        if metrics.count > 3 { metrics = Array(metrics.prefix(3)) }
                                    }
                                }
                            }
                        } else if waitingPosDelivered {
                            StateView(loading: "Đang tải số đơn giao thành công theo POS…")
                        } else if chart == "table" || pts.isEmpty {
                            ForEach(Array(pts.enumerated()), id: \.offset) { _, p in HStack { Text(p.0).mtFont(.body).foregroundStyle(Color.ink).lineLimit(1); Spacer(); Text(fmt(p.1)).mtFont(.body).monospacedDigit() }.padding(.vertical, 5); Divider() }
                            if pts.isEmpty { Text("Chưa có dữ liệu trong kỳ.").mtFont(.body).foregroundStyle(Color.inkSoft) }
                        } else if chart == "line" { LineChart(points: pts.map { (String($0.0.prefix(6)), $0.1) }, tint: .good) }
                        else if chart == "pie" { PieChart(points: pts) }
                        else { BarChart(points: pts, money: main == .closedNet) { label in route(for: label) } }
                        HStack { HStack(spacing: 4) { RoundedRectangle(cornerRadius: 2).fill(Color.good).frame(width: 10, height: 10); Text(main.rawValue).mtFont(.caption).foregroundStyle(Color.inkSoft) }; Spacer(); Hint(text: "Tổng \(fmt(main.total(d.current.total)))") }
                    }
                } else { Skeleton(height: 220) }
                PrimaryButton(title: saved ? "Đã lưu báo cáo tùy chỉnh" : "Lưu báo cáo tùy chỉnh", icon: saved ? "checkmark" : "bookmark.fill") {
                    UserDefaults.standard.set(["metrics": metrics.map(\.rawValue), "groupBy": groupBy, "dim": dim, "chart": chart, "period": period.key, "pos": pos ?? ""], forKey: "thp_custom_report")
                    savedSignature = currentSignature
                    withAnimation { saved = true }
                }
                HStack(alignment: .top, spacing: 8) { Ico("lightbulb.fill").foregroundStyle(Color.warn); Text("Báo cáo tùy chỉnh sẽ được lưu trên máy này và mở lại đúng bộ lọc lần sau. Chạm một cột để xem đơn cấu thành.").mtFont(.caption).foregroundStyle(Color.inkSoft) }.padding(12).background(Color.warn.opacity(0.1), in: .rect(cornerRadius: 14))
            }.padding(16)
        }
        .navigationTitle("Báo cáo tùy chỉnh").navigationBarTitleDisplayMode(.inline).brandNav()
        .onAppear { if !restored { restored = true; restore() } }
        .onChange(of: currentSignature) { _, sig in
            saved = !savedSignature.isEmpty && sig == savedSignature
        }
        .refreshable { await load() }
        .task(id: "\(period.khoa)|\(groupBy)|\(pos ?? "")|\(dim)|\(main == .delivered && dim == "pos")") { await load() }
    }
    private var dimLabel: String { dim == "time" ? (groupBy == "day" ? "ngày" : groupBy == "week" ? "tuần" : "tháng") : dim == "pos" ? "POS" : dim == "staff" ? "nhân viên" : "trạng thái" }
    private func fmt(_ v: Double) -> String { main == .closedNet ? (hideMoney ? "•••" : Fmt.short(v)) : Fmt.int(v) }
    private func points(_ d: API.Overview) -> [(String, Double)] {
        switch dim {
        case "pos":
            if main == .delivered {
                if let pid = pos {
                    return [(PosBreakdown.short[pid] ?? pid, d.current.total.groups["delivered"]?.orders ?? 0)]
                }
                guard posDeliveredKey == posBreakdownKey else { return [] }
                return d.current.byPos.map { (PosBreakdown.short[$0.posId] ?? $0.posId, posDelivered[$0.posId] ?? 0) }.sorted { $0.1 > $1.1 }
            }
            return d.current.byPos.map { (PosBreakdown.short[$0.posId] ?? $0.posId, main == .closedNet ? $0.closedNet : main == .closedOrders ? $0.closedOrders : $0.orders) }.sorted { $0.1 > $1.1 }
        case "staff":
            guard main != .delivered else { return [] }
            return (d.current.byEmployee ?? []).filter { !$0.sellerId.isEmpty }.map { ($0.name ?? "NV", main == .closedNet ? $0.closedNet : main == .closedOrders ? $0.closedOrders : $0.orders) }.sorted { $0.1 > $1.1 }.prefix(10).map { $0 }
        case "status":
            let items = main == .delivered ? StatusStrip.items.filter { $0.0 == "delivered" } : StatusStrip.items
            return items.map { ($0.1, main == .closedNet ? (d.current.total.groups[$0.0]?.net ?? 0) : (d.current.total.groups[$0.0]?.orders ?? 0)) }
        default:
            var m: [String: Double] = [:]; for r in d.current.series ?? [] { m[r.bucket, default: 0] += main.value(r) }
            return m.keys.sorted().map { (groupBy == "month" ? "T" + String($0.suffix(2)) : String($0.suffix(5)), m[$0]!) }
        }
    }
    private func route(for label: String) -> Route? {
        if dim == "pos", let d = data {
            guard let row = d.current.byPos.first(where: { (PosBreakdown.short[$0.posId] ?? $0.posId) == label }) else { return nil }
            return .orders(cotDon(period.range.0, period.range.1, [row.posId], "\(main.rawValue) · \(label)"))
        }
        guard dim == "time", let d = data else { return nil }
        var m: [String: Double] = [:]; for r in d.current.series ?? [] { m[r.bucket, default: 0] += 1 }
        guard let b = m.keys.sorted().first(where: { (groupBy == "month" ? "T" + String($0.suffix(2)) : String($0.suffix(5))) == label }) else { return nil }
        let start = groupBy == "month" ? b + "-01" : b
        let end = groupBy == "day" ? b : groupBy == "week" ? VNDate.string(VNDate.add(6, to: VNDate.date(b) ?? .now)) : VNDate.monthEnd(b)
        // Bản 27: cột tuần / tháng kẹp trong kỳ đang xem (kỳ bắt đầu giữa tháng thì cột đầu không mở cả tháng).
        return .orders(cotDon(max(start, period.range.0), min(end, period.range.1), pos.map { [$0] } ?? [], main.rawValue))
    }
    /// Bản 27 (bảng A): mọi chỉ số theo ngày tạo đơn. Doanh thu, Đơn chốt: nhóm closed, dem=tong-quan; Giao thành công: delivered,
    /// dem=tong-quan; Đơn tạo: dem=don-tao, bỏ đơn Đã xoá (mã 7).
    private func cotDon(_ start: String, _ end: String, _ posIds: [String], _ title: String) -> OrderQuery {
        let o = OrderQuery(start: start, end: end, posIds: posIds, group: main == .delivered ? "delivered" : main == .orders ? "" : "closed", title: title)
        guard main == .orders else { return o.theoTongQuan() }
        var t = o.theoTongQuan("don-tao"); t.locStatus = ["0"] + OrderQuery.maDaChot; return t
    }
    private func restore() {
        guard let s = UserDefaults.standard.dictionary(forKey: "thp_custom_report") else { return }
        if let ms = s["metrics"] as? [String] {
            let parsed = ms.compactMap { SeriesMetric(rawValue: $0) ?? ($0 == "Số đơn hàng" ? .closedOrders : nil) }   // tên cũ trước bản 27
            if !parsed.isEmpty { metrics = parsed }
        }
        groupBy = s["groupBy"] as? String ?? groupBy; dim = s["dim"] as? String ?? dim; chart = s["chart"] as? String ?? chart
        if let p = s["period"] as? String, let pp = Period(key: p) { period = pp }
        if let p = s["pos"] as? String, !p.isEmpty { pos = p }
        savedSignature = currentSignature
        saved = true
    }
    @MainActor private func load() async {
        let range = period.range
        let targetKey = posBreakdownKey
        do {
            let d = try await API.overview(start: range.0, end: range.1, posIds: pos.map { [$0] } ?? [], groupBy: groupBy, compare: "none")
            guard !Task.isCancelled else { return }
            data = d
            error = nil
            if dim == "pos", main == .delivered, pos == nil, posDeliveredKey != targetKey {
                let posIds = d.current.byPos.map(\.posId)
                var counts: [String: Double] = [:]
                try await withThrowingTaskGroup(of: (String, Double).self) { group in
                    for pid in posIds {
                        group.addTask {
                            let sub = try await API.overview(start: range.0, end: range.1, posIds: [pid], groupBy: "month", compare: "none")
                            return (pid, sub.current.total.groups["delivered"]?.orders ?? 0)
                        }
                    }
                    for try await (pid, cnt) in group {
                        counts[pid] = cnt
                    }
                }
                guard !Task.isCancelled else { return }
                posDelivered = counts
                posDeliveredKey = targetKey
            }
        } catch {
            if let text = LoadError.text(error) { self.error = text }
        }
    }
}

struct StepTitle: View { let n: Int; let text: String; var body: some View { HStack(spacing: 8) { Text("\(n)").mtFont(.caption).foregroundStyle(.white).frame(width: 18, height: 18).background(Color.brandDeep, in: .circle); Text(text).mtFont(.body).foregroundStyle(Color.ink) } } }
struct ChartTypeTile: View {
    let icon: String; let label: String; let on: Bool; let tap: () -> Void
    var body: some View { Button(action: tap) { VStack(spacing: 4) { Ico(icon).mtFont(.cardHeader); Text(label).mtFont(.caption).lineLimit(1).minimumScaleFactor(0.7) }.foregroundStyle(on ? .white : Color.ink).frame(maxWidth: .infinity).padding(.vertical, 10).background(on ? Color.brandDeep : Color.card, in: .rect(cornerRadius: MT.rCell)).overlay(RoundedRectangle(cornerRadius: MT.rCell).stroke(on ? .clear : Color.mtCardBorder)) }.buttonStyle(.bam) }
}
/// Xếp chip xuống dòng.
struct FlowChips<Content: View>: View { @ViewBuilder let content: Content; var body: some View { ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: 8) { content } } } }

struct BarChart: View {
    let points: [(String, Double)]; var money = false; var route: (String) -> Route? = { _ in nil }
    @AppStorage("thp_hide_money") private var hideMoney = false
    var body: some View {
        let maxV = max(1, points.map(\.1).max() ?? 1)
        if points.count <= 15 {
            // S11.2: Tới 15 cột (ví dụ khung giờ 8h–21h = 14 cột) dàn đều hết chiều ngang thẻ, không bị cắt mất phần sau 15h.
            HStack(alignment: .bottom, spacing: points.count > 10 ? 3 : 6) {
                ForEach(Array(points.enumerated()), id: \.offset) { _, p in
                    let bar = VStack(spacing: 3) {
                        Text(p.1 > 0 ? (money ? (hideMoney ? "•••" : Fmt.short(p.1)) : Fmt.int(p.1)) : "")
                            .font(.system(size: points.count > 10 ? 9.5 : 11, weight: .semibold, design: .rounded))
                            .monospacedDigit()
                            .foregroundStyle(Color.ink)
                            .lineLimit(1)
                            .minimumScaleFactor(0.65)
                            .frame(height: 13)
                        GrowBar(height: max(3, 108 * p.1 / maxV), color: .good)
                            .frame(maxWidth: 26)
                        Text(p.0)
                            .font(.system(size: points.count > 10 ? 9.5 : 11, weight: .medium, design: .rounded))
                            .foregroundStyle(Color.inkSoft)
                            .lineLimit(1)
                            .minimumScaleFactor(0.65)
                    }
                    .frame(maxWidth: .infinity, minHeight: 142, alignment: .bottom)
                    if let r = route(p.0) { NavigationLink(value: r) { bar }.buttonStyle(.bam) } else { bar }
                }
            }
        } else {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .bottom, spacing: 6) {
                    ForEach(Array(points.enumerated()), id: \.offset) { _, p in
                        let bar = VStack(spacing: 3) {
                            Text(money ? (hideMoney ? "•••" : Fmt.short(p.1)) : Fmt.int(p.1)).mtFont(.caption).foregroundStyle(Color.ink).lineLimit(1)
                            GrowBar(height: max(3, 120 * p.1 / maxV), color: .good).frame(width: 24)
                            Text(p.0).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1).frame(width: 38)
                        }.frame(height: 160, alignment: .bottom)
                        if let r = route(p.0) { NavigationLink(value: r) { bar }.buttonStyle(.bam) } else { bar }
                    }
                }
            }
        }
    }
}
struct PieChart: View {
    let points: [(String, Double)]
    static let colors: [Color] = [.good, Palette.info, .warn, Palette.mtRolePurpleInk, Palette.teal, .bad, Palette.gray]
    private var slices: [(String, Double)] {
        let positive = points.filter { $0.1 > 0 }
        guard positive.count > 7 else { return positive }
        let top = Array(positive.prefix(6))
        let rest = positive.dropFirst(6).reduce(0) { $0 + $1.1 }
        return rest > 0 ? top + [("Khác", rest)] : top
    }
    var body: some View {
        let items = slices
        let total = max(1, items.reduce(0) { $0 + $1.1 })
        HStack(spacing: 16) {
            ZStack {
                ForEach(Array(items.enumerated()), id: \.offset) { i, p in
                    let start = items.prefix(i).reduce(0) { $0 + $1.1 } / total
                    Circle().trim(from: start, to: start + p.1 / total).stroke(Self.colors[i % Self.colors.count], lineWidth: 22).rotationEffect(.degrees(-90))
                }
            }.frame(width: 120, height: 120)
            VStack(alignment: .leading, spacing: 5) {
                ForEach(Array(items.enumerated()), id: \.offset) { i, p in
                    HStack(spacing: 6) {
                        Circle().fill(Self.colors[i % Self.colors.count]).frame(width: 8, height: 8)
                        Text(p.0).mtFont(.caption).lineLimit(1)
                        Spacer()
                        Text(Fmt.pct0(p.1 / total * 100)).mtFont(.caption).monospacedDigit()
                    }
                }
            }
        }.padding(.vertical, 8)
    }
}

// MARK: Nhật ký hoạt động (ảnh 7.2)

struct AuditView: View {
    @State private var data: API.Audit?
    @State private var items: [API.AuditItem] = []
    @State private var q = ""
    @State private var group = ""
    @State private var day: Period = .today
    @State private var error: String?
    @State private var selectedItem: API.AuditItem?
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                PageTitle(title: "Nhật ký hoạt động", subtitle: "Minh bạch – An toàn – Trách nhiệm")
                if let d = data {
                    MTMetricHeroCard(label: "Nhật ký hoạt động", value: Fmt.int(d.total) + " sự kiện",
                        scope: day.label + " · " + (group.isEmpty ? "Tất cả" : ((data?.groups ?? []).first { $0.id == group }?.label ?? group)))
                }
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        FilterChip(label: "Tất cả", on: group.isEmpty) { group = "" }
                        ForEach(data?.groups ?? []) { g in FilterChip(label: g.label, on: group == g.id) { group = g.id } }
                    }
                }
                PeriodMenu(period: $day, options: [.today, .yesterday, .week, .month, .d90])
                SearchField(prompt: "Tìm theo nội dung, người dùng…", text: $q) {
                    Task { await load(next: false) }
                }
                if let error, items.isEmpty { StateView(error: error) { await load(next: false) } }
                if error == nil || !items.isEmpty {
                    Panel(padding: 12) {
                        if items.isEmpty { Text(data == nil ? "Đang tải…" : "Không có sự kiện.").mtFont(.body).foregroundStyle(Color.inkSoft) }
                        ForEach(Array(items.enumerated()), id: \.element.id) { i, a in
                            Button { selectedItem = a } label: {
                                HStack(alignment: .top, spacing: 10) {
                                    VStack(spacing: 0) {
                                        Ico(icon(a.action)).mtFont(.caption).foregroundStyle(.white).frame(width: 26, height: 26).background(tint(a.action, a.status), in: .circle)
                                        if i < items.count - 1 { Rectangle().fill(Color.mtCardBorder).frame(width: 2).frame(maxHeight: .infinity) }
                                    }
                                    Text(String(Fmt.dateTime(a.at).prefix(5))).mtFont(.caption).foregroundStyle(Color.ink).frame(width: 40, alignment: .leading).padding(.top, 5)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(a.name ?? a.email ?? "Hệ thống").mtFont(.body).foregroundStyle(Color.ink)
                                        Text(data?.labels?[a.action] ?? a.action).mtFont(.caption).foregroundStyle(Color.ink)
                                        let detailLine = [a.detail, a.target].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")
                                        if !detailLine.isEmpty {
                                            Text(detailLine).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(2)
                                        }
                                        Text("\(a.ip.map { "IP: \($0)" } ?? "")\(a.device.map { " · \($0)" } ?? "") · \(Fmt.day(a.at))").mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1)
                                        if let s = a.status, s >= 400 { Tag(text: "Lỗi \(s)", tone: .red) }
                                    }.padding(.top, 4)
                                    Spacer()
                                    Ico("info.circle").mtFont(.caption).foregroundStyle(Color.inkSoft).padding(.top, 8)
                                }
                                .padding(.bottom, 10)
                                .contentShape(.rect)
                            }.buttonStyle(.bam)
                        }
                        if let d = data, Double(items.count) < d.total { Button { Task { await load(next: true) } } label: { Text("Tải thêm").mtFont(.body).foregroundStyle(Color.brand).frame(maxWidth: .infinity) } }
                    }
                }
                if let d = data { Text("\(Fmt.int(d.total)) sự kiện").font(.caption).foregroundStyle(Color.inkSoft).chuTrenNen() }
            }.padding(16)
        }
        .navigationTitle("Nhật ký hoạt động").navigationBarTitleDisplayMode(.inline).brandNav()
        .refreshable { await load(next: false) }
        .onChange(of: q) { old, new in
            if !old.isEmpty && new.isEmpty { Task { await load(next: false) } }
        }
        .sheet(item: $selectedItem) { item in
            NavigationStack {
                ScrollView {
                    Panel {
                        InfoRow(k: "Người thực hiện", v: item.name ?? item.email ?? "Hệ thống")
                        if let email = item.email, !email.isEmpty, email != item.name { InfoRow(k: "Email", v: email) }
                        InfoRow(k: "Thao tác", v: data?.labels?[item.action] ?? item.action)
                        InfoRow(k: "Thời gian", v: Fmt.dateTime(item.at))
                        if let target = item.target, !target.isEmpty { InfoRow(k: "Đối tượng", v: target) }
                        if let detail = item.detail, !detail.isEmpty { InfoRow(k: "Chi tiết", v: detail) }
                        if let ip = item.ip, !ip.isEmpty { InfoRow(k: "Địa chỉ IP", v: ip) }
                        if let dev = item.device, !dev.isEmpty { InfoRow(k: "Thiết bị", v: dev) }
                        if let st = item.status { InfoRow(k: "Mã phản hồi", v: "\(st)") }
                    }.padding(16)
                }
                .navigationTitle("Chi tiết sự kiện").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Đóng") { selectedItem = nil } } }
            }.presentationDetents([.medium, .large])
        }
        .task(id: "\(group)|\(day.key)") { await load(next: false) }
    }
    private func icon(_ a: String) -> String { a.hasPrefix("login") ? "arrow.right.square.fill" : a == "logout" ? "arrow.left.square.fill" : a == "export" ? "doc.fill" : a.hasPrefix("password") || a.hasPrefix("totp") || a.hasPrefix("passkey") || a.hasPrefix("device") ? "lock.fill" : a == "view" ? "eye.fill" : "pencil" }
    private func tint(_ a: String, _ s: Int?) -> Color { if let s, s >= 400 { return .bad }; return a.hasPrefix("login") ? .good : a == "logout" ? .inkSoft : a == "export" ? Palette.info : a.hasPrefix("password") || a.hasPrefix("totp") || a.hasPrefix("passkey") || a.hasPrefix("device") ? Palette.mtRolePurpleInk : a == "view" ? Palette.gray : .warn }
    @MainActor private func load(next: Bool) async {
        do {
            let r = try await API.audit(q: q, page: next ? (data?.page ?? 0) + 1 : 1, group: group, from: day.range.0, to: day.range.1)
            guard !Task.isCancelled else { return }
            items = next ? items + r.items : r.items
            data = r
            error = nil
        } catch {
            if let text = LoadError.text(error) { self.error = text }
        }
    }
}

/// Chỉ tiêu đã giao trên web. Không suy ra tỷ lệ hay số thực đạt từ chỉ tiêu.
struct SaleKpiReadView: View {
    @Environment(AuthModel.self) private var auth
    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var month = String(VNDate.string(.now).prefix(7))
    @State private var data: API.Kpi2Report?
    @State private var overview: API.Overview?
    @State private var targets: API.Targets?
    @State private var teamNames: [String: String] = [:]
    @State private var hrPeopleNames: [String: String] = [:]
    @State private var actualError: String?
    @State private var error: String?
    @State private var missing = false
    @State private var actualSort: ActualColumn? = .net
    @State private var actualDesc = true
    @State private var goalSort: Column? = .closed
    @State private var goalDesc = true

    private struct Row: Identifiable { let id: String; let displayName: String; let goal: API.Kpi2Goal }
    private enum Column: String, CaseIterable, Identifiable {
        case assigned = "Số nhận", closed = "Số chốt", orders = "Số đơn", upsell = "Tỷ lệ tự upsell"
        var id: String { rawValue }
    }
    private enum ActualColumn: String, CaseIterable, Identifiable {
        case net = "Đã đạt (₫)", goal = "KPI doanh số (₫)", rate = "Tỷ lệ chốt Sale"
        var id: String { rawValue }
    }

    private var permitted: Bool { auth.me?.canView("sale-kpi") == true || auth.me?.role == "owner" }
    private var currentYM: String { String(VNDate.string(.now).prefix(7)) }
    private var maxYM: String { VNDate.shiftMonth(currentYM, 1) }
    private var monthChoices: [String] {
        let base = currentYM
        return ([1, 0] + Array((-10...(-1)).reversed())).map { VNDate.shiftMonth(base, $0) }
    }

    private var empNames: [String: String] {
        var map = hrPeopleNames
        for e in overview?.current.byEmployee ?? [] {
            if let n = e.name, !n.isEmpty { map[e.sellerId] = n }
        }
        return map
    }

    private func resolveName(_ raw: String) -> String {
        let lookup = empNames
        if let n = PosBreakdown.names[raw] ?? teamNames[raw] ?? lookup[raw], !n.isEmpty { return n }
        let parts = raw.split(separator: ":", maxSplits: 1).map(String.init)
        if parts.count == 2 {
            let prefix = parts[0], rest = parts[1]
            switch prefix.lowercased() {
            case "team", "hrteam":
                if let n = teamNames[rest], !n.isEmpty { return n }
                return "Team \(rest)"
            case "pos", "shop":
                if let n = PosBreakdown.names[rest] ?? PosBreakdown.short[rest], !n.isEmpty { return n }
            case "employee", "user", "seller", "staff", "nv":
                if let n = lookup[rest], !n.isEmpty { return n }
            default:
                if let posName = PosBreakdown.short[prefix] ?? PosBreakdown.names[prefix] {
                    let who = lookup[rest] ?? teamNames[rest] ?? rest
                    return "\(who) · \(posName)"
                }
                if let n = lookup[rest] ?? teamNames[rest] ?? PosBreakdown.names[rest], !n.isEmpty { return n }
            }
        }
        return raw
    }

    private func goalRevenue(for sellerId: String) -> Double? {
        targets?.items.first { $0.scope == "employee" && $0.refId == sellerId }?.revenue
    }

    private func sortedActualRows(_ list: [API.EmployeeRow]) -> [API.EmployeeRow] {
        list.sorted { a, b in
            if let col = actualSort {
                let x: Double?
                let y: Double?
                switch col {
                case .net: x = a.closedNet; y = b.closedNet
                case .goal: x = goalRevenue(for: a.sellerId); y = goalRevenue(for: b.sellerId)
                case .rate: x = a.shownRate; y = b.shownRate
                }
                if x == nil && y != nil { return false }
                if x != nil && y == nil { return true }
                if let x, let y, x != y { return actualDesc ? x > y : x < y }
            }
            let na = a.name ?? resolveName(a.sellerId)
            let nb = b.name ?? resolveName(b.sellerId)
            let cmp = na.localizedStandardCompare(nb)
            if cmp != .orderedSame { return actualSort == nil && actualDesc ? cmp == .orderedDescending : cmp == .orderedAscending }
            return a.sellerId < b.sellerId
        }
    }

    private func sortedGoalRows(_ items: [String: API.Kpi2Goal]) -> [Row] {
        let rawRows = items.map { Row(id: $0.key, displayName: resolveName($0.key), goal: $0.value) }
        return rawRows.sorted { a, b in
            if let col = goalSort {
                let x = numericValue(a.goal, col)
                let y = numericValue(b.goal, col)
                if x == nil && y != nil { return false }
                if x != nil && y == nil { return true }
                if let x, let y, x != y { return goalDesc ? x > y : x < y }
            }
            let cmp = a.displayName.localizedStandardCompare(b.displayName)
            if cmp != .orderedSame { return goalSort == nil && goalDesc ? cmp == .orderedDescending : cmp == .orderedAscending }
            return a.id < b.id
        }
    }

    private func numericValue(_ goal: API.Kpi2Goal, _ col: Column) -> Double? {
        switch col {
        case .assigned: return goal.assigned
        case .closed: return goal.closed
        case .orders: return goal.orders
        case .upsell: return goal.upsellRate
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: MT.cardGap) {
                PageTitle(title: "KPI Sale & Team", subtitle: "Chỉ tiêu tháng · Chỉ xem")
                HStack(spacing: 8) {
                    Button { month = VNDate.shiftMonth(month, -1) } label: {
                        Image(systemName: "chevron.left").mtFont(.body).foregroundStyle(Color.ink)
                            .frame(width: 44, height: 44)
                            .background(Color.card, in: .rect(cornerRadius: MT.rCell))
                            .overlay(RoundedRectangle(cornerRadius: MT.rCell).stroke(Color.mtCardBorder))
                    }
                    Menu {
                        ForEach(monthChoices, id: \.self) { ym in
                            Button { month = ym } label: {
                                let label = "Tháng " + Fmt.monthLabel(ym)
                                if month == ym { Label(label, so: "checkmark") } else { Text(label) }
                            }
                        }
                    } label: {
                        HStack {
                            Ico("calendar").foregroundStyle(Color.inkSoft)
                            Text("Tháng " + Fmt.monthLabel(month)).mtFont(.body).foregroundStyle(Color.ink)
                            Spacer()
                            Image(systemName: "chevron.down").mtFont(.caption).foregroundStyle(Color.inkSoft)
                        }
                        .padding(.horizontal, 12).frame(minHeight: 44)
                        .background(Color.card, in: .rect(cornerRadius: MT.rCell))
                        .overlay(RoundedRectangle(cornerRadius: MT.rCell).stroke(Color.mtCardBorder))
                    }
                    Button { if month < maxYM { month = VNDate.shiftMonth(month, 1) } } label: {
                        Image(systemName: "chevron.right").mtFont(.body)
                            .foregroundStyle(month >= maxYM ? Color.inkSoft : Color.ink)
                            .frame(width: 44, height: 44)
                            .background(Color.card, in: .rect(cornerRadius: MT.rCell))
                            .overlay(RoundedRectangle(cornerRadius: MT.rCell).stroke(Color.mtCardBorder))
                    }.disabled(month >= maxYM)
                }
                if !permitted {
                    StateView(empty: "Tài khoản chưa được cấp quyền xem KPI Sale & Team.")
                } else {
                    Panel {
                        Text("Ngưỡng tỷ lệ chốt Sale toàn phòng: ≥ 40%").mtFont(.cardHeader)
                        Text("Tỷ lệ chốt thực đạt").mtFont(.caption)
                        MTRateBadge(rate: overview?.current.total.shownRate, kind: .saleClose)
                        Text("Chỉ tiêu không phải số thực đạt. Chia và sửa KPI trên web.").mtFont(.caption).foregroundStyle(Color.mtTextSecondary)
                    }
                    if let overview {
                        NavigationLink(value: orderRoute()) {
                            MTMetricHeroCard(label: "Doanh thu Sale", value: hideMoney ? "•••" : Fmt.shortMoney(overview.current.total.closedNet),
                                scope: "Tháng " + Fmt.monthLabel(month) + " · Mọi POS · Sale")
                        }.buttonStyle(MTPressStyle())
                        let rows = sortedActualRows(overview.current.byEmployee ?? [])
                        let kpiItems = rows.map { row in
                            PersonKpiItem(
                                id: row.sellerId,
                                rawName: row.name ?? resolveName(row.sellerId),
                                achieved: row.closedNet,
                                goal: goalRevenue(for: row.sellerId),
                                orderQuery: OrderQuery(
                                    start: month + "-01",
                                    end: VNDate.monthEnd(month),
                                    group: "closed",
                                    sellerId: row.sellerId,
                                    basis: "created", dem: "tong-quan",
                                    title: "Đơn chốt · \(row.name ?? resolveName(row.sellerId))",
                                    team: "sale"
                                )
                            )
                        }
                        PersonKpiTableCard(
                            title: "KPI doanh số theo người",
                            monthYM: month,
                            items: kpiItems
                        )
                    }
                    if let actualError { StateView(error: actualError) { await loadActual() } }
                    if missing { StateView(empty: "Chưa có trên máy chủ") }
                    else if let error { StateView(error: error) { await load() } }
                    else if let data {
                        if data.items.isEmpty { StateView(empty: "Chưa có chỉ tiêu trong tháng này") }
                        else {
                            let rows = sortedGoalRows(data.items)
                            Panel {
                                Text("Chỉ tiêu team / tài khoản POS").mtFont(.cardHeader)
                                Text("Tháng \(Fmt.monthLabel(data.month)) · Phạm vi được cấp").mtFont(.caption).foregroundStyle(Color.mtTextSecondary)
                                MTStickyColumnTable(
                                    rows: rows, total: nil, columns: Column.allCases,
                                    title: { $0.rawValue },
                                    sort: { col in
                                        if goalSort == col { goalDesc.toggle() } else { goalSort = col; goalDesc = true }
                                    },
                                    sortFirst: {
                                        if goalSort == nil { goalDesc.toggle() } else { goalSort = nil; goalDesc = false }
                                    },
                                    firstTitle: "Đối tượng", scope: "Tháng " + Fmt.monthLabel(data.month),
                                    selectedColumn: goalSort?.id, descending: goalDesc,
                                    name: { row in Text(row.displayName).mtFont(.body) },
                                    cell: { row, col in
                                        Text(value(row.goal, col)).monospacedDigit()
                                    }
                                )
                                ForEach(rows.filter { !($0.goal.products ?? [:]).isEmpty }) { row in
                                    VStack(alignment: .leading, spacing: MT.cellGap) {
                                        Text(row.displayName).mtFont(.cardHeader)
                                        ForEach((row.goal.products ?? [:]).keys.sorted(), id: \.self) { key in
                                            HStack { Text(resolveName(key)); Spacer(); Text((row.goal.products?[key]).map(Fmt.int) ?? "—") }
                                                .mtFont(.body).accessibilityElement(children: .combine)
                                        }
                                    }.padding(MT.cellGap).tileSurface()
                                }
                            }
                        }
                    } else { StateView(loading: "Đang tải chỉ tiêu…") }
                }
            }.padding(MT.gutter)
        }
        .navigationTitle("KPI Sale & Team").navigationBarTitleDisplayMode(.inline).brandNav()
        .task(id: "\(month)|\(permitted)") {
            guard permitted else { return }
            async let a: Void = loadActual()
            async let b: Void = load()
            async let c: Void = loadNameLookups()
            _ = await (a, b, c)
        }
        .refreshable {
            guard permitted else { return }
            async let a: Void = loadActual()
            async let b: Void = load()
            async let c: Void = loadNameLookups()
            _ = await (a, b, c)
        }
    }
    private func orderRoute(_ seller: String = "") -> Route {
        .orders(OrderQuery(start: month + "-01", end: VNDate.monthEnd(month), group: "closed", sellerId: seller,
            basis: "created", dem: "tong-quan", title: "Đơn chốt Sale", team: "sale"))
    }
    @MainActor private func loadNameLookups() async {
        if teamNames.isEmpty, let list = try? await HrTeamCache.list() {
            teamNames = Dictionary(list.map { ($0.id, $0.name) }, uniquingKeysWith: { a, _ in a })
        }
        if hrPeopleNames.isEmpty, let ppl = try? await API.hrPeople() {
            var map: [String: String] = [:]
            for p in ppl.people {
                map[p.id] = p.name
                if let code = p.code, !code.isEmpty { map[code] = p.name }
            }
            hrPeopleNames = map
        }
    }
    @MainActor private func loadActual() async {
        guard permitted else { return }
        overview = nil; targets = nil; actualError = nil
        let selected = month
        do {
            async let report = API.overview(start: selected + "-01", end: VNDate.monthEnd(selected), team: "sale")
            async let goals = API.targets(month: selected)
            let result = try await (report, goals)
            guard selected == month, !Task.isCancelled else { return }
            overview = result.0; targets = result.1
        } catch { if !Task.isCancelled && selected == month { actualError = LoadError.text(error) } }
    }
    private func value(_ goal: API.Kpi2Goal, _ column: Column) -> String {
        switch column {
        case .assigned: return goal.assigned.map(Fmt.int) ?? "—"
        case .closed: return goal.closed.map(Fmt.int) ?? "—"
        case .orders: return goal.orders.map(Fmt.int) ?? "—"
        case .upsell: return goal.upsellRate.map { Fmt.pct($0) } ?? "—"
        }
    }
    @MainActor private func load() async {
        guard permitted else { return }
        data = nil; error = nil; missing = false
        let selected = month
        do {
            let result = try await API.kpi2(month: selected)
            guard selected == month, !Task.isCancelled else { return }
            data = result
        }
        catch {
            guard !Task.isCancelled, selected == month else { return }
            missing = API.isEndpointUnavailable(error)
            if !missing { self.error = LoadError.text(error) }
        }
    }
}

// MARK: Sửa mục tiêu KPI

struct TargetEditor: View {
    let employee: API.Employee; let current: API.Target?; let month: String; let done: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var revenue = ""
    @State private var orders = ""
    @State private var saving = false
    @State private var error: String?
    var body: some View {
        NavigationStack {
            Form {
                Section(employee.name) {
                    LabeledContent("Doanh thu (₫)") { TextField("0", text: $revenue).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
                    LabeledContent("Đơn chốt") { TextField("0", text: $orders).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
                }
                if let error { Text(error).foregroundStyle(Color.bad).font(.caption) }
            }
            .navigationTitle("Mục tiêu tháng \(month.suffix(2))").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Hủy") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button(saving ? "Đang lưu…" : "Lưu") { Task { await save() } }.disabled(saving) }
            }
            .onAppear { revenue = current.map { Fmt.int($0.revenue).filter(\.isNumber) } ?? ""; orders = current.map { Fmt.int($0.closedOrders) } ?? "" }
        }
        .presentationDetents([.medium])
    }
    @MainActor private func save() async {
        saving = true; defer { saving = false }
        do {
            try await API.saveTargets(month: month, only: ["employee:\(employee.id)"], items: [["scope": "employee", "refId": employee.id, "revenue": Double(revenue.filter(\.isNumber)) ?? 0, "closedOrders": Double(orders.filter(\.isNumber)) ?? 0]])
            done(); dismiss()
        } catch { self.error = error.localizedDescription }
    }
}
