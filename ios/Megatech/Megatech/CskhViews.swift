import SwiftUI
import Charts

/// Kỳ báo cáo dùng chung: các mốc nhanh như web + khoảng tuỳ chọn.
enum Period: Hashable, Identifiable {
    case today, yesterday, week, month, last, d30, d60, d90
    case custom(String, String)
    var id: String { key }
    static let presets: [Period] = [.today, .yesterday, .week, .month, .last, .d30, .d90]
    var key: String { switch self { case .today: return "today"; case .yesterday: return "yesterday"; case .week: return "week"; case .month: return "month"; case .last: return "last"; case .d30: return "d30"; case .d60: return "d60"; case .d90: return "d90"; case .custom(let a, let b): return "custom:\(a):\(b)" } }
    init?(key: String) {
        switch key { case "today": self = .today; case "yesterday": self = .yesterday; case "week": self = .week; case "month": self = .month; case "last": self = .last; case "d30": self = .d30; case "d60": self = .d60; case "d90": self = .d90
        default: let p = key.split(separator: ":"); if p.count == 3, p[0] == "custom" { self = .custom(String(p[1]), String(p[2])) } else { return nil } }
    }
    var rawValue: String { title }
    var title: String {
        switch self {
        case .today: return "Hôm nay"; case .yesterday: return "Hôm qua"; case .week: return "7 ngày"; case .month: return "Tháng này"; case .last: return "Tháng trước"
        case .d30: return "30 ngày"; case .d60: return "60 ngày"; case .d90: return "90 ngày"
        case .custom(let a, let b): return a == b ? Fmt.day(a) : "\(Fmt.day(a).prefix(5)) – \(Fmt.day(b).prefix(5))"
        }
    }
    var range: (String, String) {
        let today = VNDate.string(.now)
        switch self {
        case .today: return (today, today)
        case .yesterday: let y = VNDate.string(VNDate.add(-1)); return (y, y)
        case .week: return (VNDate.string(VNDate.add(-6)), today)
        case .month: return (VNDate.monthStart(), today)
        case .last: return VNDate.lastMonth()
        case .d30: return (VNDate.string(VNDate.add(-29)), today)
        case .d60: return (VNDate.string(VNDate.add(-59)), today)
        case .d90: return (VNDate.string(VNDate.add(-89)), today)
        case .custom(let a, let b): return (min(a, b), max(a, b))
        }
    }
    /// Kỳ liền trước cùng độ dài (để so sánh); riêng Tháng trước thì so với trọn tháng liền kề trước đó.
    var previous: (String, String) {
        let r = range
        if self == .last {
            let prevYm = VNDate.shiftMonth(String(r.0.prefix(7)), -1)
            return (prevYm + "-01", VNDate.monthEnd(prevYm))
        }
        guard let a = VNDate.date(r.0), let b = VNDate.date(r.1) else { return r }
        let len = Int((b.timeIntervalSince(a) / 86400).rounded()) + 1
        return (VNDate.string(VNDate.add(-len, to: a)), VNDate.string(VNDate.add(-len, to: b)))
    }
    var label: String { let r = range; return r.0 == r.1 ? Fmt.day(r.0) : "\(Fmt.day(r.0)) – \(Fmt.day(r.1))" }
}

/// Ngày VN hôm nay, đổi khi quay lại app (MegatechApp): trang mở từ hôm qua, để qua đêm rồi mở lại thì tự tải số ngày mới
/// (trước đây số hôm qua nằm dưới chữ "Hôm nay" tới khi kéo xuống).
@Observable final class NgayMoi {
    static let shared = NgayMoi()
    private(set) var ymd = VNDate.string(.now)
    #if DEBUG
    /// Thử tay "app để qua đêm" (giờ máy ảo đi theo máy Mac, không đổi riêng được): lùi ngày đã nhớ một ngày,
    /// đưa app xuống nền rồi mở lại là capNhat() thấy sang ngày mới (MEGATECH_DBG_NGAY_CU=1, xem Tabs.swift).
    func luiMotNgay() { ymd = VNDate.string(.now.addingTimeInterval(-86_400)); print("[NGAY] lui ve \(ymd)") }
    #endif
    func capNhat() {
        let n = VNDate.string(.now)
        if n != ymd {
            #if DEBUG
            print("[NGAY] sang ngay moi: \(ymd) -> \(n)")
            #endif
            ymd = n
        }
    }
}
extension Period {
    /// Khoá tải số của một trang: kỳ + ngày hôm nay. Chỉ dùng cho .task(id:) và so số đang hiện; lưu máy thì vẫn dùng key.
    var khoa: String { "\(key)|\(NgayMoi.shared.ymd)" }
}

/// Nút chọn kỳ như web: các mốc nhanh + "Khoảng tuỳ chọn…" mở bảng chọn 2 ngày.
struct PeriodMenu: View {
    @Binding var period: Period
    var options: [Period] = Period.presets
    var prefix: String = ""
    @State private var custom = false
    var body: some View {
        Menu {
            ForEach(options) { p in Button { period = p } label: { if period == p { Label(p.title, so: "checkmark") } else { Text(p.title) } } }
            Divider()
            Button { custom = true } label: { Label("Khoảng tuỳ chọn…", so: "calendar.badge.plus") }
        } label: { DatePill(text: prefix + period.title) }
        .sheet(isPresented: $custom) { CustomRangeSheet(initial: period.range) { period = .custom($0, $1) } }
    }
}

extension VNDate {
    /// Tuần (thứ Hai → hôm nay hoặc Chủ nhật) với offset tuần.
    static func week(offset: Int) -> (String, String) {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = tz; cal.firstWeekday = 2
        let now = cal.date(byAdding: .weekOfYear, value: offset, to: .now)!
        let start = cal.date(from: cal.dateComponents([.yearForWeekOfYear, .weekOfYear], from: now))!
        let end = min(Date.now, cal.date(byAdding: .day, value: 6, to: start)!)
        return (string(start), string(end))
    }
    static func lastMonth(_ d: Date = .now) -> (String, String) {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = tz
        let start = cal.date(from: cal.dateComponents([.year, .month], from: d))!
        let prev = cal.date(byAdding: .month, value: -1, to: start)!
        return (string(prev), string(start.addingTimeInterval(-1)))
    }
    static func monthEnd(_ ym: String) -> String {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = tz
        guard let d = monthDate(String(ym.prefix(7))), let next = cal.date(byAdding: .month, value: 1, to: d) else { return ym + "-28" }
        return string(next.addingTimeInterval(-1))
    }
    static func shiftMonth(_ ym: String, _ n: Int) -> String {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = tz
        guard let d = date(ym + "-01"), let s = cal.date(byAdding: .month, value: n, to: d) else { return ym }
        return String(string(s).prefix(7))
    }
}

/// Bọc nội dung: nhúng trong tab (không cuộn riêng) hoặc mở như trang con (có cuộn + thanh xanh).
struct Embed<Content: View>: View {
    let embedded: Bool; let title: String; @ViewBuilder let content: Content
    var body: some View {
        Group {
            if embedded {
                VStack(alignment: .leading, spacing: MT.cardGap) { content }
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: MT.cardGap) { content }.padding(MT.gutter)
                }
                .background(NenTren())
                .navigationTitle(title)
                .navigationBarTitleDisplayMode(.inline)
                .brandNav()
            }
        }
        .environment(\.isEmbeddedPage, embedded)
    }
}

private func cskhPhoneURL(scheme: String = "tel", _ raw: String?) -> URL? {
    guard let raw else { return nil }
    let cleaned = raw.filter { $0.isASCII && ($0.isNumber || $0 == "+") }
    guard cleaned.count >= 6 else { return nil }
    return URL(string: "\(scheme):\(cleaned)")
}

private func isSystemStaffAccount(_ name: String?) -> Bool {
    guard let name, !name.isEmpty else { return false }
    return name.range(of: #"api[_ ]?connection|^api\b|webhook|system"#, options: [.regularExpression, .caseInsensitive]) != nil
}

// MARK: Cuộc gọi CSKH (ảnh 2.1)

struct CallsView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    var team = "cskh"; var embedded = false
    /// Việc 9: mở từ khối có kỳ riêng (Cuộc gọi hôm nay): trang giữ kỳ này, đổi kỳ ở đây không đổi kỳ chung của tab.
    var ky: Period? = nil
    @Environment(AuthModel.self) private var auth
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var ownPos = NavMemory.pos
    private var posBinding: Binding<String> {
        Binding(get: { nav?.pos ?? ownPos }, set: { if let nav { nav.pos = $0 } else { ownPos = $0 } })
    }
    /// R-POS: POS chung đang chọn (pill lọc); chọn POS nào chỉ tính POS đó.
    private var posIds: [String] { let p = posBinding.wrappedValue; return p.isEmpty ? [] : [p] }
    /// D1 (17/12/2026): Đồng bộ trực tiếp với kỳ chung `AppNav.period` để mở từ Tab CSKH luôn cùng kỳ, cùng nguồn, cùng cách đếm.
    @State private var ownPeriod: Period = NavMemory.period
    @State private var kyRieng: Period?
    private var periodBinding: Binding<Period> {
        if ky != nil {
            return Binding(get: { kyRieng ?? ky ?? ownPeriod }, set: { kyRieng = $0 })
        }
        return Binding(get: { nav?.period ?? ownPeriod }, set: { ownPeriod = $0; nav?.period = $0 })
    }
    private var period: Period { periodBinding.wrappedValue }
    @State private var data: API.Calls?
    @State private var prev: API.Calls?
    @State private var care: API.Care?
    @State private var careError: String?
    @State private var careLoading = false
    @State private var filter = "all"
    @State private var staffPick = ""
    @State private var dept = ""
    @State private var countBy = "customers"
    @State private var error: String?
    private var isCskh: Bool { team == "cskh" }
    private var mergedAllStaff: [API.CallStaff] {
        let base = (data?.staff ?? []).filter {
            !isSystemStaffAccount($0.name)
                && (!isCskh || !LocalCallLedger.isOwnerAccount(authorId: $0.authorId, name: $0.name, me: auth.me))
        }
        guard isCskh else { return base }
        let local = LocalCallLedger.calls(in: period.range.0, end: period.range.1, posIds: posIds)
        return LocalCallLedger.mergedStaff(serverStaff: base, localCalls: local, me: auth.me)
    }
    private var staffRows: [API.CallStaff] {
        mergedAllStaff.filter { (dept.isEmpty || $0.department == dept) && (staffPick.isEmpty || $0.authorId == staffPick) }
    }
    var body: some View {
        Embed(embedded: embedded, title: isCskh ? "Cuộc gọi CSKH" : "Cuộc gọi & đơn chốt Sale") {
            PageTitle(title: isCskh ? "Cuộc gọi CSKH" : "Cuộc gọi Sale", subtitle: "Kết nối nhiều hơn. Khách hàng hài lòng hơn.", icon: "phone.fill")
            ScopeFilterPill(period: periodBinding, pos: posBinding)
            if let error, data == nil { StateView(error: error) { await load() } }
            // Bản 25: mốc giờ web đã đếm tới (coverage.duToi), nguyên văn.
            if let moc = data?.coverage?.moc { MocGioDem(moc: moc, trenNen: true).padding(.horizontal, 4) }
            if let d = data {
                let rows = staffRows
                let notes = rows.reduce(0) { $0 + $1.callCount }, pn = prev?.staff.filter { !isSystemStaffAccount($0.name) && (dept.isEmpty || $0.department == dept) }.reduce(0) { $0 + $1.callCount }
                let cust = rows.reduce(0) { $0 + $1.customers }, assigned = rows.reduce(0) { $0 + $1.assigned }
                let orders = rows.reduce(0) { $0 + $1.orders }, net = rows.reduce(0) { $0 + $1.net }
                let days = max(1, Double(d.period?.days.count ?? 1))
                let activePeople = isCskh
                    ? LocalCallLedger.activeCallerCount(in: rows, me: auth.me)
                    : rows.filter { $0.callCount > 0 }.count
                let nonOwnerStaffCount = isCskh
                    ? rows.filter { $0.authorId != LocalCallLedger.localDeviceAuthorId && !LocalCallLedger.isOwnerAccount(authorId: $0.authorId, name: $0.name, me: auth.me) }.count
                    : rows.count
                let totalPeople = max(1, Double(nonOwnerStaffCount))
                let depts = Array(Set(d.staff.compactMap(\.department))).sorted()
                let drillTeam = isCskh ? "cskh" : (team == "sale" ? "sale" : "all")
                HStack(spacing: 10) {
                    Panel(padding: 12) {
                        HStack(spacing: 10) {
                            Ico("phone.fill").mtFont(.cardHeader).foregroundStyle(Color.good).frame(width: 32, height: 32).background(Color.brandSoft, in: .rect(cornerRadius: 14))
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Tổng ghi chú \(period == .today ? "hôm nay" : period.rawValue.lowercased())").mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1)
                                Text(Fmt.int(notes)).mtFont(.heroNumber).lineLimit(1).minimumScaleFactor(0.6).foregroundStyle(Color.ink).rolling(Fmt.int(notes))
                                if let dl = Fmt.delta(notes, pn) { HStack(spacing: 3) { Ico(dl.hasPrefix("-") ? "arrowtriangle.down.fill" : "arrowtriangle.up.fill").font(.system(size: 7)); Text(dl).mtFont(.caption) }.foregroundStyle(dl.hasPrefix("-") ? Color.bad : Color.good) }
                                Text(period == .today ? "So với hôm qua" : "So với kỳ trước").mtFont(.caption).foregroundStyle(Color.inkSoft)
                            }
                        }
                    }
                    Panel(padding: 12) {
                        HStack(spacing: 10) {
                            Ring(value: assigned > 0 ? cust / assigned : 0, size: 56, line: 6)
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Khách được ghi chú").mtFont(.caption).foregroundStyle(Color.inkSoft)
                                Text("\(Fmt.int(cust))/\(Fmt.int(assigned)) khách").mtFont(.body).foregroundStyle(Color.ink)
                                Text("đang cầm").mtFont(.caption).foregroundStyle(Color.inkSoft)
                            }
                        }
                    }
                }
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                    KpiCard(icon: "ic_m_calls", tint: .good, label: "Cuộc gọi (ghi chú)", value: Fmt.int(notes), note: "\(activePeople) nhân viên có gọi · \(Int(days)) ngày")
                    KpiCard(icon: "ic_m_customers", tint: .good, label: period.range.0 == period.range.1 ? "Số khách đã gọi" : "Lượt khách đã gọi", value: Fmt.int(cust), note: "TB \(Fmt.int(cust / totalPeople / days)) khách/người/ngày")
                    KpiCard(icon: "ic_m_calls", tint: Palette.info, label: "Cuộc gọi / người / ngày", value: Fmt.int(notes / totalPeople / days), note: "Trung bình toàn nhóm (\(activePeople)/\(rows.count) người)")
                    DonLink(value: Route.orders(OrderQuery(start: period.range.0, end: period.range.1, posIds: posIds, group: "closed", basis: "created", dem: "cuoc-goi", title: "Đơn chốt \(isCskh ? "CSKH" : "Sale")", team: drillTeam))) {
                        let netNote = hideMoney ? "••• tr ₫ · AOV •••" : "\(Fmt.shortMoney(net)) · AOV \(Fmt.shortMoney(orders > 0 ? net / orders : 0))"
                        KpiCard(icon: "ic_m_closed", tint: .bad, label: "Đơn chốt (theo người bán)", value: Fmt.int(orders), note: netNote)
                    }.buttonStyle(.bam)
                    if let cv = d.coverage { KpiCard(icon: "cylinder.split.1x2.fill", tint: Palette.gray, label: "Dữ liệu ghi chú đã gom", value: Fmt.int(cv.notes), note: "\(Fmt.int(cv.customers)) khách · cập nhật \(cv.lastFetch.map { Fmt.dateTime($0) } ?? "—")") }
                }
                // S12: Dàn chip lọc bằng MTFlowLayout tự xuống dòng, không bao giờ cắt ở mép phải.
                MTFlowLayout(spacing: 8) {
                    FilterChip(label: "Tất cả", on: filter == "all") { filter = "all" }
                    if isCskh {
                        FilterChip(label: "Chưa liên hệ", on: filter == "todo", badge: Int(care?.summary.neverNoted ?? 0)) { filter = "todo" }
                        FilterChip(label: "Đã liên hệ", on: filter == "done") { filter = "done" }
                    }
                    Menu { Button("Tất cả nhân viên") { staffPick = "" }; ForEach(d.staff.filter { !isSystemStaffAccount($0.name) }) { s in Button(s.name) { staffPick = s.authorId } } } label: { FilterChip(label: staffPick.isEmpty ? "Nhân viên" : (d.staff.first { $0.authorId == staffPick }?.name ?? "Nhân viên"), on: !staffPick.isEmpty, chevron: true) {} }
                    if depts.count > 1 { Menu { Button("Mọi bộ phận") { dept = "" }; ForEach(depts, id: \.self) { x in Button(x) { dept = x } } } label: { FilterChip(label: dept.isEmpty ? "Mọi bộ phận" : dept, on: !dept.isEmpty, chevron: true) {} } }
                    Menu { Button("Đếm: khách đã gọi") { countBy = "customers" }; Button("Đếm: cuộc gọi") { countBy = "notes" } } label: { FilterChip(label: countBy == "customers" ? "Đếm: khách đã gọi" : "Đếm: cuộc gọi", on: false, chevron: true) {} }
                }
                if let days = d.period?.days, days.count > 0 {
                    Panel {
                        HStack { Text("Theo ngày").mtFont(.cardHeader); Spacer(); Hint(text: countBy == "customers" ? "Số khách đã gọi" : "Số cuộc gọi") }
                        let pts: [(String, Double)] = days.map { day in (String(Fmt.day(day).prefix(5)), rows.reduce(0.0) { $0 + (countBy == "customers" ? ($1.byDay?[day]?.customers ?? 0) : ($1.byDay?[day]?.callCount ?? 0)) }) }
                        BarChart(points: pts)
                    }
                }
                if filter == "all" || !isCskh {
                    HStack { Text("Theo nhân viên · \(rows.count) người").mtFont(.cardHeader).foregroundStyle(Color.ink).chuTrenNen(); Spacer(); ExportButton(view: "calls", filename: "cuoc-goi-\(isCskh ? "cskh" : "sale")-\(period.range.0)-\(period.range.1)", headers: ["Nhân viên", "Bộ phận", "Cuộc gọi", "Khách đã gọi", "Đơn chốt", "Doanh thu", "Data đang cầm", "Ngày hoạt động"]) { rows.map { [$0.name, $0.department ?? "", Fmt.int($0.callCount), Fmt.int($0.customers), Fmt.int($0.orders), Fmt.int($0.net), Fmt.int($0.assigned), Fmt.int($0.activeDays)] } } }
                    VStack(spacing: 0) {
                        let list = rows.sorted { countBy == "customers" ? $0.customers > $1.customers : $0.callCount > $1.callCount }
                        ForEach(Array(list.enumerated()), id: \.element.id) { i, s in
                            let callRoute = Route.staffCalls(StaffCallHistoryQuery(
                                authorId: s.authorId,
                                authorName: s.name,
                                start: period.range.0,
                                end: period.range.1,
                                posIds: posIds,
                                expectedCalls: Int(s.callCount),
                                expectedCustomers: period.range.0 == period.range.1 ? Int(s.customers) : nil   // Bản 27: kỳ dài là lượt khách
                            ))
                            let orderRoute = Route.orders(OrderQuery(
                                start: period.range.0,
                                end: period.range.1,
                                posIds: posIds,
                                group: "closed",
                                sellerId: s.authorId,
                                basis: "created", dem: "cuoc-goi",
                                title: s.name,
                                team: drillTeam
                            ))
                            // S7 + S7.3 + S14 + Q8 #15: Chạm 1 lần là mở ngay (Button trực tiếp qua AppNav.push kèm contentShape đầy khung).
                            VStack(alignment: .leading, spacing: 8) {
                                HStack(alignment: .top, spacing: 10) {
                                    Avatar(name: s.name, size: 38, tint: Palette.cskh)
                                    MTPersonNameCell(
                                        rawName: s.name,
                                        subtitle: ["Đang cầm \(Fmt.int(s.assigned)) data · hoạt động \(Fmt.int(s.activeDays)) ngày", s.mocNhan].compactMap { $0 }.joined(separator: "\n"),
                                        fontSize: 14.5
                                    )
                                }

                                HStack(spacing: 8) {
                                    Button {
                                        nav?.push(callRoute)
                                    } label: {
                                        HStack(spacing: 6) {
                                            Ico("phone.fill")
                                                .font(.system(size: 11.5, weight: .bold))
                                            Text("\(Fmt.int(s.callCount)) cuộc gọi · \(Fmt.int(s.customers)) khách")
                                                .font(.system(size: 12.5, weight: .bold, design: .rounded))
                                                .monospacedDigit()
                                            Spacer(minLength: 2)
                                            MuiTen()
                                                .font(.system(size: 10, weight: .bold))
                                        }
                                        .foregroundStyle(Palette.mtKpiGreen)
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 8)
                                        .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
                                        .background(Palette.mtBrandPrimary.opacity(0.10), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                                        .overlay {
                                            RoundedRectangle(cornerRadius: 14, style: .continuous)
                                                .strokeBorder(Palette.mtRowDivider, lineWidth: 1)
                                        }
                                        .contentShape(Rectangle())
                                    }
                                    .buttonStyle(.bam)

                                    DonLink(value: orderRoute) {
                                        HStack(spacing: 6) {
                                            Ico("bag.fill")
                                                .font(.system(size: 11.5, weight: .bold))
                                            Text("\(Fmt.int(s.orders)) đơn · \(hideMoney ? "•••" : Fmt.shortVnd(s.net))")
                                                .font(.system(size: 12.5, weight: .bold, design: .rounded))
                                                .monospacedDigit()
                                            Spacer(minLength: 2)
                                            MuiTen()
                                                .font(.system(size: 10, weight: .bold))
                                        }
                                        .foregroundStyle(s.orders > 0 ? Color(hex: 0x0369A1) : Palette.muted)
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 8)
                                        .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
                                        .background(Color(hex: 0x0284C7).opacity(s.orders > 0 ? 0.10 : 0.04), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                                        .overlay {
                                            RoundedRectangle(cornerRadius: 14, style: .continuous)
                                                .strokeBorder(s.orders > 0 ? Color(hex: 0x0284C7).opacity(0.25) : Palette.mtRowDivider, lineWidth: 1)
                                        }
                                        .contentShape(Rectangle())
                                    }
                                    .buttonStyle(.bam)
                                }
                            }
                            .padding(12)
                            .mtGreenRow(index: i, showTop: false, showBottom: i < list.count - 1)
                        }
                        if list.isEmpty { Text("Chưa có cuộc gọi trong kỳ.").mtFont(.body).foregroundStyle(Color.inkSoft).padding(12) }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: MT.rCard, style: .continuous))
                    .cardSurface(radius: MT.rCard)
                } else if let careError {
                    StateView(error: careError, compact: true) { await load() }
                } else if let c = care {
                    // Bản 27: "Chưa liên hệ" là khách chưa ghi chú lần nào (minDays -1); "Đã liên hệ" bỏ khách chưa ghi chú.
                    SectionHead(title: filter == "todo" ? "Khách chưa liên hệ" : "Khách vừa liên hệ",
                                action: "\(Fmt.int(filter == "todo" ? c.total : max(0, c.summary.total - c.summary.neverNoted))) khách")
                    CustomerCallList(rows: filter == "done" ? c.rows.filter { $0.lastNoteAt != nil } : c.rows, done: filter == "done")
                } else if careLoading {
                    StateView(loading: "Đang tải danh sách khách…", compact: true)
                }
                Text("Cuộc gọi = một ghi chú nhân viên viết trên hồ sơ khách ở Pancake. Đơn chốt tính theo người bán trên đơn, ngày tạo đơn.").mtFont(.caption).foregroundStyle(Color.inkSoft).chuTrenNen()
            } else if error == nil { SkeletonGrid(tiles: 2); Skeleton(height: 200) }
        }
        .task(id: "\(period.khoa)|\(filter)|\(staffPick)|\(posIds.joined())") { await load() }
        .pullToReload { await load() }
    }
    /// Kỳ này, kỳ trước và danh sách khách (khi lọc) tải cùng lúc.
    @MainActor private func load() async {
        let cur = period.range, pre = period.previous, tm = team, pickId = staffPick, ids = posIds
        let wantCare = filter != "all" && isCskh, order = filter == "todo" ? "note_old" : "note_new"
        if wantCare { careLoading = true }
        defer { if wantCare { careLoading = false } }
        let trace = LoadTrace("cuoc-goi", requests: wantCare ? 3 : 2)
        async let pReq = attempt(true, trace) { try await API.calls(start: pre.0, end: pre.1, team: tm, posIds: ids) }
        let tu = filter == "todo" ? -1 : 0
        async let cReq = attempt(wantCare, trace) { try await API.care(assigned: pickId, sort: order, minDays: tu, q: "", page: 1, posIds: ids) }
        var ok = false
        do {
            data = try await trace.run { try await API.calls(start: cur.0, end: cur.1, team: tm, posIds: ids) }
            error = nil; ok = true
        } catch {
            if let text = LoadError.text(error) { self.error = text }
        }
        let pRes = await pReq
        let cRes = await cReq
        trace.end(cancelled: Task.isCancelled)
        guard ok else { return }
        prev = try? pRes?.get()
        if wantCare {
            switch cRes {
            case .success(let v)?: care = v; careError = nil
            case .failure(let e)?: care = nil; careError = LoadError.text(e) ?? "Không tải được danh sách khách"
            case nil: break
            }
        } else {
            careError = nil
        }
    }
}

/// Danh sách khách kiểu "Danh sách cuộc gọi": avatar, tên, SĐT, giờ, chip, ghi chú, nút gọi.
struct CustomerCallList: View {
    let rows: [API.CareRow]; let done: Bool
    var body: some View {
        let shown = Array(rows.prefix(30))
        VStack(spacing: 0) {
            ForEach(Array(shown.enumerated()), id: \.element.id) { idx, r in
                NavigationLink(value: Route.customer(posId: r.posId, phone: r.phone ?? "")) {
                    HStack(alignment: .top, spacing: 10) {
                        Avatar(name: (r.name?.isEmpty == false) ? r.name! : "KH", size: 40, tint: done ? .brand : Palette.info)
                        VStack(alignment: .leading, spacing: 4) {
                            HStack { Text(r.name ?? (r.phone.map { Fmt.maskedPhone($0) }) ?? "Khách").mtFont(.body).foregroundStyle(Color.ink).lineLimit(1); Spacer(); Text(r.lastNoteAt.map { Fmt.time($0) } ?? "").mtFont(.caption).foregroundStyle(Color.inkSoft) }
                            HStack(spacing: 8) { HStack(spacing: 4) { Ico("phone").mtFont(.caption); Text(Fmt.maskedPhone(r.phone)) }.mtFont(.caption).foregroundStyle(Color.inkSoft); Tag(text: r.lastNoteAt == nil ? "Chưa liên hệ" : "Đã liên hệ", tone: r.lastNoteAt == nil ? .red : .green) }
                            if let n = r.notes.first?.message, !n.isEmpty { Text(n).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(2) }
                            else { HStack(spacing: 4) { PosLabel(id: r.posId, name: r.posName); if let a = r.assignedName { Text("· \(a)").lineLimit(1) } }.mtFont(.caption).foregroundStyle(Color.inkSoft) }
                        }
                        if let u = cskhPhoneURL(r.phone) { IconButton(icon: "phone.fill", tint: .good, url: u) }
                    }
                    .padding(12)
                    .contentShape(.rect)
                }
                .buttonStyle(.bam)
                .mtGreenRow(index: idx, showTop: false, showBottom: idx < shown.count - 1)
            }
        }
        .cardSurface(radius: MT.rCard)
    }
}

// MARK: Khách theo nhân viên (ảnh 2.2)

struct CareView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    var embedded = false
    /// Bản 27: mở từ số "N khách quá 20 ngày" thì mở sẵn ô "Cần chăm sóc" (minDays 20: chưa ghi chú hoặc quá 20 ngày).
    /// 01/01/2027: ô đổi thành "Cần note" và lọc canNote=1 (kèm minDays 20: máy chủ cũ bỏ qua canNote vẫn ra đúng danh sách cũ).
    init(embedded: Bool = false, moDau: Int = 0) {
        self.embedded = embedded
        _minDays = State(initialValue: moDau); _prio = State(initialValue: moDau == 20 ? "20" : "")
    }
    /// Ô "Cần note" đang chọn thì gọi danh sách với canNote=1.
    private var canNote: Bool { prio == "20" }
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var ownPos = NavMemory.pos
    private var posBinding: Binding<String> {
        Binding(get: { nav?.pos ?? ownPos }, set: { if let nav { nav.pos = $0 } else { ownPos = $0 } })
    }
    /// R-POS: POS chung đang chọn (pill lọc); chọn POS nào chỉ tính POS đó.
    private var posIds: [String] { let p = posBinding.wrappedValue; return p.isEmpty ? [] : [p] }
    @State private var data: API.Care?
    @State private var rawRows: [API.CareRow] = []
    @State private var page = 1
    @State private var hasMore = false
    @State private var loadingMore = false
    @State private var error: String?
    @State private var assigned = ""
    @State private var sort = "note_old"
    @State private var minDays = 0
    @State private var q = ""
    @State private var prio = ""
    @State private var searchRunner = SearchRunner()

    private var displayedRows: [API.CareRow] {
        switch prio {
        case "never": return rawRows.filter { $0.lastNoteAt == nil }
        case "today": return rawRows.filter { ($0.daysSinceNote ?? 99) < 1 }
        default: return rawRows
        }
    }

    var body: some View {
        Embed(embedded: embedded, title: "Khách theo nhân viên") {
            PageTitle(title: "Khách theo nhân viên", subtitle: "Phân công rõ ràng. Chăm sóc tốt hơn.", icon: "person.2.fill")
            HStack {
                PosChipRow(selection: posBinding, allLabel: "Mọi POS")
                Spacer()
            }
            if let error, data == nil { StateView(error: error) { await load(next: false) } }
            if let d = data {
                let cleanStaff = d.staff.filter { !isSystemStaffAccount($0.name) }
                let cur = cleanStaff.first { $0.id == assigned }
                Menu {
                    Button("Tất cả nhân viên CSKH") { assigned = "" }
                    ForEach(cleanStaff) { s in Button("\(s.name) · \(Fmt.int(s.assigned))") { assigned = s.id } }
                } label: {
                    Panel(padding: 12) {
                        HStack(spacing: 10) {
                            Avatar(name: cur?.name ?? "Tất cả", size: 40)
                            VStack(alignment: .leading, spacing: 2) { Text(cur?.name ?? "Tất cả nhân viên CSKH").mtFont(.cardHeader).foregroundStyle(Color.ink); Text(cur?.department ?? "Đội CSKH · \(cleanStaff.count) người").mtFont(.caption).foregroundStyle(Color.inkSoft) }
                            Spacer(); Image(systemName: "chevron.down").mtFont(.body).foregroundStyle(Color.inkSoft)
                        }
                    }
                }.buttonStyle(.bam)
                let total = cur.map { $0.assigned } ?? d.summary.total
                Panel(padding: 12) {
                    HStack(spacing: 10) {
                        Ico("person.2.fill").mtFont(.cardHeader).foregroundStyle(Color.good).frame(width: 36, height: 36).background(Color.brandSoft, in: .rect(cornerRadius: 14))
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Khách được phân công").mtFont(.caption).foregroundStyle(Color.inkSoft)
                            HStack(alignment: .firstTextBaseline, spacing: 6) {
                                Text(Fmt.int(total)).mtFont(.heroNumber).lineLimit(1).minimumScaleFactor(0.6).foregroundStyle(Color.ink).rolling(Fmt.int(total))
                                if let cur {
                                    Text("chưa ghi chú \(Fmt.int(cur.neverNoted)) · cần note \(Fmt.int(API.CanNote.so(cur)))")
                                        .mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1).minimumScaleFactor(0.8)
                                } else {
                                    Text("đã mua \(Fmt.int(d.summary.buyers)) · \(hideMoney ? "••• tr ₫" : Fmt.shortMoney(d.summary.closedNet))")
                                        .mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1).minimumScaleFactor(0.8)
                                }
                            }
                        }
                        Spacer()
                        NavigationLink(value: Route.calls(team: "cskh")) { HStack(spacing: 3) { Text("Xem chi tiết"); MuiTen().mtFont(.caption) }.mtFont(.caption).foregroundStyle(Color.ink).padding(.horizontal, 10).padding(.vertical, 7).overlay(RoundedRectangle(cornerRadius: 14).stroke(Palette.line)) }.buttonStyle(.bam)
                    }
                }
                Text("Phân loại theo mức độ ưu tiên").mtFont(.body).foregroundStyle(Color.ink).chuTrenNen()
                // Bản 27: ô theo đúng danh sách nó mở (minDays 20 / 7 gồm cả khách chưa ghi chú); cùng một nguồn staff[].
                let never = cur?.neverNoted ?? cleanStaff.reduce(0) { $0 + $1.neverNoted }
                // 01/01/2027: "Cần note" lấy `can` của máy chủ (cùng nguồn với Tổng quan và danh sách canNote=1); thiếu thì như cũ.
                let over20 = cur.map { API.CanNote.so($0) } ?? d.summary.can ?? API.CanNote.tong(cleanStaff), over7 = (cur?.over7 ?? cleanStaff.reduce(0) { $0 + $1.over7 }) + never, today = cur?.notedToday ?? cleanStaff.reduce(0) { $0 + $1.notedToday }
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 2), spacing: MT.cellGap) {
                    PrioTile(label: API.CanNote.nhan, n: over20, tint: .bad, on: prio == "20") { prio = prio == "20" ? "" : "20"; minDays = prio.isEmpty ? 0 : 20; sort = "note_old" }
                    PrioTile(label: "Chưa ghi chú hoặc quá 7 ngày", n: over7, tint: .warn, on: prio == "7") { prio = prio == "7" ? "" : "7"; minDays = prio.isEmpty ? 0 : 7; sort = "note_old" }
                    PrioTile(label: "Chưa ghi chú", n: never, tint: Palette.info, on: prio == "never") { prio = prio == "never" ? "" : "never"; minDays = 0; sort = "note_old" }
                    PrioTile(label: "Vừa chăm sóc", n: today, tint: .good, on: prio == "today") { prio = prio == "today" ? "" : "today"; minDays = 0; sort = prio.isEmpty ? "note_old" : "note_new" }
                }
                HStack(spacing: 8) {
                    SearchField(prompt: "Tìm khách hàng (tên, SĐT)", text: $q) {
                        searchRunner.cancelPending()
                        Task { await load(next: false) }
                    }
                    Menu {
                        Button("Lâu chưa ghi chú") { sort = "note_old" }
                        Button("Ghi chú mới nhất") { sort = "note_new" }
                        Button("Mua nhiều tiền") { sort = "purchased" }
                        Button("Đặt gần đây") { sort = "last_order" }
                        Button("Tên A–Z") { sort = "name" }
                    } label: {
                        Ico("line.3.horizontal.decrease").mtFont(.cardHeader).foregroundStyle(Color.ink)
                            .frame(width: 40, height: 40).background(Color.card, in: .rect(cornerRadius: 14))
                            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Palette.line))
                    }
                }
                let shown = displayedRows
                let totalMatch: Double = q.isEmpty ? (prio == "never" ? never : prio == "today" ? today : d.total) : Double(shown.count)   // prio 20: d.total của canNote=1, bằng ô Cần note
                let sortLabel = sort == "note_new" ? "Ghi chú mới nhất" : sort == "note_old" ? "Lâu chưa ghi chú" : sort == "purchased" ? "Mua nhiều tiền" : sort == "last_order" ? "Đặt gần đây" : "Tên A–Z"
                SectionHead(title: "Danh sách khách hàng (\(Fmt.int(totalMatch)))", action: sortLabel, count: nil)
                VStack(spacing: 0) {
                    ForEach(Array(shown.enumerated()), id: \.element.id) { idx, r in
                        NavigationLink(value: Route.customer(posId: r.posId, phone: r.phone ?? "")) {
                            HStack(alignment: .top, spacing: 10) {
                                Avatar(name: (r.name?.isEmpty == false) ? r.name! : "KH", size: 40, tint: tint(r))
                                VStack(alignment: .leading, spacing: 4) {
                                    HStack(alignment: .top, spacing: 6) {
                                        Text(r.name ?? (r.phone.map { Fmt.maskedPhone($0) }) ?? "Khách")
                                            .mtFont(.body).foregroundStyle(Color.ink)
                                            .fixedSize(horizontal: false, vertical: true)
                                        Tag(text: label(r), tone: tone(r))
                                        Spacer(minLength: 0)
                                    }
                                    HStack(alignment: .top, spacing: 4) {
                                        Ico("phone").mtFont(.caption).padding(.top, 2)
                                        Text("\(Fmt.maskedPhone(r.phone)) ·")
                                        PosLabel(id: r.posId, name: r.posName, short: false, allowWrap: true)
                                    }
                                    .mtFont(.caption).foregroundStyle(Color.inkSoft)
                                    if let who = r.assignedName, !who.isEmpty {
                                        let p = Fmt.cleanPerson(who)
                                        let whoText = p.code.map { "\($0) · \(p.name)" } ?? p.name
                                        HStack(alignment: .top, spacing: 4) {
                                            Ico("person.crop.circle").mtFont(.caption).padding(.top, 1)
                                            Text(whoText).fixedSize(horizontal: false, vertical: true)
                                        }
                                        .mtFont(.caption).foregroundStyle(Color.inkSoft)
                                    }
                                    if let n = r.notes.first?.message, !n.isEmpty {
                                        Text(n).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(2)
                                    } else {
                                        Text("\(Fmt.int(r.succeedOrders)) đơn TC · \(hideMoney ? "••• tr ₫" : Fmt.shortMoney(r.purchased))")
                                            .mtFont(.caption).foregroundStyle(Color.inkSoft)
                                    }
                                }
                                VStack(alignment: .trailing, spacing: 2) {
                                    if let dn = r.daysSinceNote {
                                        if dn < 1 {
                                            Text("Đã chăm hôm nay").mtFont(.caption).fontWeight(.bold).foregroundStyle(Color.good)
                                        } else {
                                            Text("\(Fmt.int(dn)) ngày").mtFont(.body).foregroundStyle(dn > 20 ? Color.bad : dn > 7 ? Color.warn : Color.good)
                                            Text("chưa liên hệ").mtFont(.caption).foregroundStyle(Color.inkSoft)
                                        }
                                    }
                                    else { Text("chưa note").mtFont(.caption).foregroundStyle(Color.warn) }
                                    MuiTen().mtFont(.caption).foregroundStyle(Color.inkSoft).padding(.top, 2)
                                }
                            }
                            .padding(12)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.bam)
                        .mtGreenRow(index: idx, showTop: false, showBottom: idx < shown.count - 1 || hasMore)
                    }
                    if shown.isEmpty && !hasMore {
                        let dangLoc = !q.isEmpty || !prio.isEmpty || !assigned.isEmpty || minDays != 0
                        TrangRong(title: dangLoc ? "Không có khách khớp bộ lọc" : "Chưa có khách cần chăm", icon: "person.2", gon: true) {
                            if dangLoc { Button("Bỏ lọc") { q = ""; prio = ""; assigned = ""; minDays = 0 }.buttonStyle(NutPhuStyle(full: false, nho: true)) }
                        }
                    }
                    if hasMore {
                        Button { Task { await load(next: true) } } label: {
                            Text(loadingMore ? "Đang tải thêm…" : "Tải thêm")
                                .mtFont(.body).fontWeight(.semibold).foregroundStyle(Palette.accent)
                                .frame(maxWidth: .infinity, minHeight: 44)
                        }
                        .buttonStyle(.bam)
                        .disabled(loadingMore)
                    }
                }
                .cardSurface(radius: MT.rCard)
            } else if error == nil { Skeleton(height: 70); Skeleton(height: 80); SkeletonGrid(tiles: 4) }
        }
        .onChange(of: q) { _, v in
            searchRunner.run(after: v.isEmpty ? .zero : SearchRunner.pause) { await load(next: false) }
        }
        .task(id: "\(assigned)|\(sort)|\(minDays)|\(canNote)|\(posIds.joined())") { await load(next: false) }
        .pullToReload { await load(next: false) }
    }
    private func label(_ r: API.CareRow) -> String { guard let d = r.daysSinceNote else { return "Cần chăm sóc" }; return d >= 20 ? "Cần chăm sóc" : d >= 7 ? "Có nguy cơ rời" : r.succeedOrders > 0 ? "Ổn định" : "Tiềm năng" }
    private func tone(_ r: API.CareRow) -> Tone { guard let d = r.daysSinceNote else { return .red }; return d >= 20 ? .red : d >= 7 ? .orange : r.succeedOrders > 0 ? .green : .blue }
    private func tint(_ r: API.CareRow) -> Color { tone(r).color }
    @MainActor private func load(next: Bool) async {
        if next { loadingMore = true }
        defer { if next { loadingMore = false } }
        let targetPage = next ? page + 1 : 1
        let cleanQ = SearchText.clean(q)
        do {
            let d = try await API.care(assigned: assigned, sort: sort, minDays: minDays, q: cleanQ, page: targetPage, posIds: posIds, canNote: canNote)
            guard !Task.isCancelled else { return }
            if next {
                let existing = Set(rawRows.map(\.id))
                rawRows += d.rows.filter { !existing.contains($0.id) }
            } else {
                rawRows = d.rows
            }
            data = d
            page = targetPage
            hasMore = !d.rows.isEmpty && rawRows.count < Int(d.total)
            error = nil
        } catch {
            if let text = LoadError.text(error) { self.error = text }
        }
    }
}

struct PrioTile: View {
    let label: String; let n: Double; let tint: Color; let on: Bool; let tap: () -> Void
    var body: some View {
        Button(action: tap) {
            VStack(spacing: 3) { Text(label).mtFont(.caption).foregroundStyle(tint).lineLimit(1).minimumScaleFactor(0.7); Text(Fmt.int(n)).font(.system(size: 18, weight: .bold, design: .rounded)).foregroundStyle(tint).rolling(Fmt.int(n)) }
                .frame(maxWidth: .infinity).padding(.vertical, 10).background(tint.opacity(on ? 0.25 : 0.11), in: .rect(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(on ? tint : .clear, lineWidth: 1.5))
        }.buttonStyle(.bam)
    }
}

// MARK: Mua lại & Upsell (ảnh 2.3)

struct RepurchaseView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    var embedded = false
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var ownPos = NavMemory.pos
    private var posBinding: Binding<String> {
        Binding(get: { nav?.pos ?? ownPos }, set: { if let nav { nav.pos = $0 } else { ownPos = $0 } })
    }
    /// R-POS: POS chung đang chọn (pill lọc); chọn POS nào chỉ tính POS đó.
    private var posIds: [String] { let p = posBinding.wrappedValue; return p.isEmpty ? [] : [p] }
    @State private var period: Period = .d30
    @State private var data: API.Repurchase?
    @State private var prev: API.Repurchase?
    @State private var error: String?
    @State private var sellerId = ""
    var body: some View {
        Embed(embedded: embedded, title: "Mua lại & Upsell") {
            PageTitle(title: "Mua lại & Upsell", subtitle: "Khai thác giá trị thật. Đồng hành lâu dài.", icon: "chart.bar.fill")
            HStack {
                PosChipRow(selection: posBinding, allLabel: "Mọi POS")
                Spacer()
            }
            MTSegmentedControl(selection: $period, options: [(.d30, "30 ngày"), (.d60, "60 ngày"), (.d90, "90 ngày")])
            if let error, data == nil { StateView(error: error) { await load() } }
            if let d = data {
                HStack(spacing: 10) {
                    KpiCard(icon: "ic_m_upsell", tint: .good, label: "Khách mua lại", value: Fmt.int(d.summary.repurchase.customers), delta: Fmt.delta(d.summary.repurchase.customers, prev?.summary.repurchase.customers), note: "So với kỳ trước")
                    KpiCard(icon: "ic_m_revenue", tint: Palette.teal, label: "Doanh thu từ khách cũ", value: hideMoney ? "••• tr ₫" : Fmt.vnd(d.summary.repurchase.net), delta: hideMoney ? nil : Fmt.delta(d.summary.repurchase.net, prev?.summary.repurchase.net), money: d.summary.repurchase.net)
                }
                Panel {
                    HStack { Text("Phễu cơ hội mua lại").mtFont(.cardHeader); Spacer(); Hint(text: "Trọn đời") }
                    let f = d.funnel
                    FunnelLine(label: "Tổng khách đã mua", n: f.once, of: f.once, tint: .good)
                    FunnelLine(label: "Mua từ 2 lần", n: f.twice, of: f.once, tint: .good)
                    FunnelLine(label: "Mua từ 3 lần", n: f.thrice, of: f.once, tint: .good)
                    Divider().padding(.vertical, 4)
                    HStack {
                        Text("Hoạt động trong kỳ (\(period.title))").mtFont(.caption).fontWeight(.semibold).foregroundStyle(Palette.muted)
                        Spacer()
                    }
                    FunnelLine(label: "Mua lại trong kỳ", n: d.summary.repurchase.customers, of: max(1, f.once), tint: .brand)
                }
                if !d.byTag.isEmpty {
                    HStack { Text("Sản phẩm mua lại nhiều").mtFont(.cardHeader).chuTrenNen(); Spacer(); Hint(text: "Theo thẻ trên đơn") }
                    HStack(spacing: 10) {
                        ForEach(d.byTag.sorted { $0.resaleOrders > $1.resaleOrders }.prefix(2), id: \.tag) { t in
                            Panel(padding: 12) {
                                VStack(alignment: .leading, spacing: 4) {
                                    Ico("leaf.fill").mtFont(.cardHeader).foregroundStyle(Color.good).frame(width: 30, height: 30).background(Color.brandSoft, in: .rect(cornerRadius: 14))
                                    Text(t.tag).mtFont(.body).foregroundStyle(Color.ink).lineLimit(1)
                                    Text("\(Fmt.int(t.resaleOrders)) đơn mua lại / \(Fmt.int(t.orders))").mtFont(.caption).foregroundStyle(Color.inkSoft)
                                    Tag(text: "Tỷ lệ mua lại \(Fmt.pct(t.resaleRate))", tone: .green)
                                }
                            }
                        }
                    }
                }
                HStack { Text("Theo nhân viên").mtFont(.cardHeader).chuTrenNen(); Spacer(); if !sellerId.isEmpty { Button { sellerId = "" } label: { Text("Bỏ lọc").mtFont(.caption).foregroundStyle(Color.brand).chuTrenNen() } } }
                VStack(spacing: 0) {
                    let list = Array(d.byEmployee.filter { !isSystemStaffAccount($0.name) }.prefix(8))
                    ForEach(Array(list.enumerated()), id: \.element.id) { i, e in
                        Button { sellerId = sellerId == e.sellerId ? "" : e.sellerId } label: {
                            HStack(spacing: 10) {
                                Avatar(name: e.name, size: 32)
                                MTPersonNameCell(rawName: e.name, rankBadge: i < 3 ? i + 1 : nil, fontSize: 13.5)
                                Text("\(Fmt.int(e.repurchase.orders)) đơn · \(hideMoney ? "•••" : Fmt.shortMoney(e.repurchase.net))").mtFont(.caption).foregroundStyle(Color.inkSoft).monospacedDigit()
                            }.padding(10).contentShape(.rect)
                        }
                        .buttonStyle(.bam)
                        .mtGreenRow(index: i, showTop: false, showBottom: i < list.count - 1)
                    }
                }.cardSurface(radius: MT.rCard)
                HStack { Text("Khách vừa mua lại").mtFont(.cardHeader).chuTrenNen(); Spacer(); Hint(text: "\(d.recent.count) đơn") }
                VStack(spacing: 10) {
                    ForEach(Array(d.recent.prefix(15).enumerated()), id: \.offset) { _, r in
                        Panel(padding: 12) {
                            HStack(spacing: 10) {
                                Avatar(name: "KH", size: 38, tint: Palette.info)
                                VStack(alignment: .leading, spacing: 2) {
                                    HStack { Text(Fmt.maskedPhone(r.phone)).mtFont(.body).foregroundStyle(Color.ink); Spacer(); CompactMoneyText(amount: r.net, withCurrency: true).mtFont(.body).foregroundStyle(Color.good) }
                                    HStack(spacing: 4) { PosLabel(id: r.posId, name: r.posName); Text("· \(r.sellerName)").lineLimit(1) }.mtFont(.caption).foregroundStyle(Color.inkSoft)
                                    Text("Upsell lần \(r.level) · đơn thứ \(Int(r.prior) + 1) · \(Fmt.day(r.createdAt))\(r.tags.isEmpty ? "" : " · " + r.tags.prefix(2).joined(separator: ", "))").mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1)
                                }
                            }
                            HStack(spacing: 8) {
                                if let u = cskhPhoneURL(scheme: "tel", r.phone) { Link(destination: u) { ActionPill(icon: "phone.fill", text: "Gọi ngay", tint: .good) } }
                                if let u = cskhPhoneURL(scheme: "sms", r.phone) { Link(destination: u) { ActionPill(icon: "message.fill", text: "Nhắn tin", tint: Palette.accent) } }
                                NavigationLink(value: Route.customer(posId: r.posId, phone: r.phone)) { ActionPill(icon: "person.text.rectangle", text: "Hồ sơ", tint: Palette.mtRolePurpleInk) }.buttonStyle(.bam)
                            }.padding(.top, 8)
                        }
                    }
                }
            } else if error == nil { SkeletonGrid(tiles: 2); Skeleton(height: 150) }
        }
        .task(id: "\(period.khoa)|\(sellerId)|\(posIds.joined())") { await load() }
        .pullToReload { await load() }
    }
    /// Kỳ này và kỳ trước tải cùng lúc.
    @MainActor private func load() async {
        let cur = period.range, pre = period.previous, sid = sellerId, ids = posIds
        let trace = LoadTrace("mua-lai", requests: 2)
        async let pReq = attempt(true, trace) { try await API.repurchase(start: pre.0, end: pre.1, sellerId: sid, posIds: ids) }
        var ok = false
        do {
            data = try await trace.run { try await API.repurchase(start: cur.0, end: cur.1, sellerId: sid, posIds: ids) }
            error = nil; ok = true
        } catch {
            if let text = LoadError.text(error) { self.error = text }
        }
        let pRes = await pReq
        trace.end(cancelled: Task.isCancelled)
        if ok { prev = try? pRes?.get() }
    }
}

struct ActionPill: View {
    let icon: String; let text: String; let tint: Color
    var body: some View {
        HStack(spacing: 5) { Ico(icon).mtFont(.caption); Text(text).mtFont(.caption) }
            .foregroundStyle(tint).frame(maxWidth: .infinity).padding(.vertical, 8).overlay(RoundedRectangle(cornerRadius: 14).stroke(tint.opacity(0.5)))
    }
}

// MARK: Khách lâu chưa mua (ảnh 3.1)

/// Bản 27: nhóm khách cố định mở từ một ô ở Tổng quan (segment / group / sort của /api/reports/customers), để danh sách
/// đúng con số vừa bấm. Mã gọn để đi trong `Route.page("khach:<ma>")` (lưu được để mở lại).
struct NhomKhach: Hashable {
    let ma: String; let ten: String; let segment: String; let group: String?; let sort: String; let days: Int?
    static let tatCa: [NhomKhach] = [
        NhomKhach(ma: "tong", ten: "Tổng khách", segment: "", group: nil, sort: "recent", days: nil),
        NhomKhach(ma: "active", ten: "Khách hoạt động 30 ngày", segment: "", group: "active", sort: "recent", days: nil),
        NhomKhach(ma: "loyal", ten: "Khách thân thiết", segment: "loyal", group: nil, sort: "spend", days: nil),
        NhomKhach(ma: "spend", ten: "Khách theo tổng chi tiêu", segment: "", group: nil, sort: "spend", days: nil),
        NhomKhach(ma: "30-45", ten: "Khách 30–45 ngày chưa mua", segment: "", group: "30-45", sort: "dormant", days: nil),
        NhomKhach(ma: "46-60", ten: "Khách 46–60 ngày chưa mua", segment: "", group: "46-60", sort: "dormant", days: nil),
        NhomKhach(ma: "61-90", ten: "Khách 61–90 ngày chưa mua", segment: "", group: "61-90", sort: "dormant", days: nil),
        NhomKhach(ma: "90+", ten: "Khách trên 90 ngày chưa mua", segment: "", group: "90+", sort: "dormant", days: nil),
    ]
    static func theo(_ ma: String) -> NhomKhach? { tatCa.first { $0.ma == ma } }
}

struct DormantView: View {
    var embedded = false
    /// Bản 27: mở từ ô Tổng quan: nhóm cố định (không hiện chọn 30/60/90).
    var nhom: NhomKhach? = nil
    init(embedded: Bool = false, days: Int = 30, nhom: NhomKhach? = nil) {
        self.embedded = embedded; self.nhom = nhom
        _days = State(initialValue: days); _sort = State(initialValue: nhom?.sort ?? "dormant")
    }
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var ownPos = NavMemory.pos
    private var posBinding: Binding<String> {
        Binding(get: { nav?.pos ?? ownPos }, set: { if let nav { nav.pos = $0 } else { ownPos = $0 } })
    }
    /// R-POS: POS chung đang chọn (pill lọc); chọn POS nào chỉ tính POS đó.
    private var posIds: [String] { let p = posBinding.wrappedValue; return p.isEmpty ? [] : [p] }
    @State private var days = 30
    @State private var sort = "dormant"
    @State private var q = ""
    @State private var data: API.CustomerPage?
    @State private var rows: [API.CustomerRow] = []
    @State private var loadingMore = false
    @State private var error: String?
    @State private var searchRunner = SearchRunner()
    private var segment: String { nhom?.segment ?? (days == 30 ? "potential" : days == 60 ? "risk" : "dormant") }
    var body: some View {
        Embed(embedded: embedded, title: nhom?.ten ?? "Khách lâu chưa mua") {
            PageTitle(
                title: nhom?.ten ?? "Khách lâu chưa mua",
                subtitle: "Gọi lại đúng lúc, giữ khách ở lại.",
                icon: "moon.zzz.fill",
                trailing: AnyView(
                    Menu {
                        Button { sort = "dormant" } label: {
                            if sort == "dormant" { Label("Lâu chưa mua nhất", so: "checkmark") } else { Text("Lâu chưa mua nhất") }
                        }
                        Button { sort = "spend" } label: {
                            if sort == "spend" { Label("Mua nhiều tiền", so: "checkmark") } else { Text("Mua nhiều tiền") }
                        }
                    } label: {
                        HStack(spacing: 4) {
                            Ico("arrow.up.arrow.down")
                            Text(sort == "spend" ? "Chi tiêu" : "Lâu nhất")
                        }
                        .mtFont(.caption).fontWeight(.semibold).foregroundStyle(Palette.ink)
                        .padding(.horizontal, 10).padding(.vertical, 7)
                        .background(Palette.card, in: .rect(cornerRadius: MT.rO, style: .continuous))
                        .overlay { RoundedRectangle(cornerRadius: MT.rO, style: .continuous).strokeBorder(Palette.vienO, lineWidth: 1.5) }
                    }
                )
            )
            HStack {
                PosChipRow(selection: posBinding, allLabel: "Mọi POS")
                Spacer()
            }
            if nhom == nil { MTSegmentedControl(selection: $days, options: [(30, "30 ngày"), (60, "60 ngày"), (90, "90 ngày")]) }
            if let error, rows.isEmpty { StateView(error: error) { await load(next: false) } }
            if let d = data {
                HStack(spacing: 12) {
                    Ico("bell.fill").font(.system(size: 18, weight: .bold)).foregroundStyle(.white).frame(width: 44, height: 44).background(Color.bad, in: .circle)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(nhom.map { "\($0.ten), toàn bộ lịch sử" } ?? (days == 30 ? "Mua 1 lần, 31–90 ngày chưa quay lại" : days == 60 ? "Từng mua ≥2 lần, quá 60 ngày chưa mua" : "Ngủ đông: quá 90 ngày chưa mua")).mtFont(.caption).foregroundStyle(Color.inkSoft)
                        HStack(alignment: .firstTextBaseline, spacing: 4) { Text(Fmt.int(d.total)).mtFont(.heroNumber).lineLimit(1).minimumScaleFactor(0.6).foregroundStyle(Color.ink).rolling(Fmt.int(d.total)); Text("khách hàng").mtFont(.body).foregroundStyle(Color.ink) }
                        Text("cần liên hệ lại").mtFont(.caption).foregroundStyle(Color.inkSoft)
                    }
                    Spacer()
                }.padding(12).background(Color.bad.opacity(0.08), in: .rect(cornerRadius: MT.rCard)).overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.bad.opacity(0.2)))
                SearchField(prompt: "Tìm theo tên hoặc SĐT", text: $q) {
                    searchRunner.cancelPending()
                    Task { await load(next: false) }
                }
                SectionHead(title: nhom?.ten ?? "Khách hàng ưu tiên liên hệ (\(days) ngày)", action: "\(Fmt.int(d.total)) khách")
                VStack(spacing: 0) {
                    ForEach(Array(rows.enumerated()), id: \.element.id) { idx, r in
                        NavigationLink(value: Route.customer(posId: r.posId, phone: r.phone)) {
                            HStack(spacing: 10) {
                                Avatar(name: (r.name?.isEmpty == false) ? r.name! : "KH", size: 40, tint: Palette.info)
                                VStack(alignment: .leading, spacing: 3) {
                                    HStack(spacing: 6) { Text(r.name ?? Fmt.maskedPhone(r.phone)).mtFont(.body).foregroundStyle(Color.ink).lineLimit(1); Tag(text: r.successNet >= 2_000_000 ? "Ưu tiên cao" : r.successNet >= 700_000 ? "Ưu tiên trung bình" : "Ưu tiên thấp", tone: r.successNet >= 2_000_000 ? .red : r.successNet >= 700_000 ? .orange : .green) }
                                    Text("\(Fmt.int(r.daysSinceSuccess ?? 0)) ngày chưa mua").mtFont(.caption).foregroundStyle(Color.bad)
                                    HStack(spacing: 4) { Text("\(Fmt.maskedPhone(r.phone)) ·"); PosLabel(id: r.posId, name: r.posName); if let s = r.sellerName { Text("· \(s)").lineLimit(1) } }.mtFont(.caption).foregroundStyle(Color.inkSoft)
                                }
                                Spacer()
                                if let u = cskhPhoneURL(r.phone) { IconButton(icon: "phone.fill", tint: .good, url: u) }
                            }
                            .padding(12)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.bam)
                        .mtGreenRow(index: idx, showTop: false, showBottom: idx < rows.count - 1 || d.hasMore)
                    }
                    if rows.isEmpty {
                        TrangRong(title: q.isEmpty ? "Không có khách ngủ đông" : "Không có khách khớp bộ lọc", icon: "person.2", gon: true) {
                            if !q.isEmpty { Button("Bỏ lọc") { q = "" }.buttonStyle(NutPhuStyle(full: false, nho: true)) }
                        }
                    }
                    if d.hasMore {
                        Button { Task { await load(next: true) } } label: {
                            Text(loadingMore ? "Đang tải thêm…" : "Tải thêm")
                                .mtFont(.body).fontWeight(.semibold).foregroundStyle(Palette.accent)
                                .frame(maxWidth: .infinity, minHeight: 44)
                        }
                        .buttonStyle(.bam)
                        .disabled(loadingMore)
                    }
                }
                .cardSurface(radius: MT.rCard)
            } else if error == nil { Skeleton(height: 80); Skeleton(height: 200) }
        }
        .onChange(of: q) { _, v in
            searchRunner.run(after: v.isEmpty ? .zero : SearchRunner.pause) { await load(next: false) }
        }
        .task(id: "\(days)|\(sort)|\(posIds.joined())") { await load(next: false) }
        .pullToReload { await load(next: false) }
    }
    @MainActor private func load(next: Bool) async {
        if next { loadingMore = true }
        defer { if next { loadingMore = false } }
        let targetPage = next ? (data?.page ?? 1) + 1 : 1
        do {
            let p = try await API.customers(segment: segment, sort: sort, q: SearchText.clean(q), page: targetPage, posIds: posIds, group: nhom?.group)
            guard !Task.isCancelled else { return }
            if next {
                let existing = Set(rows.map(\.id))
                rows += p.customers.filter { !existing.contains($0.id) }
            } else {
                rows = p.customers
            }
            data = p; error = nil
        } catch { if let text = LoadError.text(error) { self.error = text } }
    }
}

// MARK: KPI CSKH (ảnh 3.2)

struct KpiView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    var embedded = false
    /// Bản 27: mở từ banner KPI tháng của đội thì mở sẵn chế độ "team" (banner là số cả đội).
    init(embedded: Bool = false, mode: String = "person") { self.embedded = embedded; _mode = State(initialValue: mode) }
    @Environment(AuthModel.self) private var auth
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var ownPos = NavMemory.pos
    private var posBinding: Binding<String> {
        Binding(get: { nav?.pos ?? ownPos }, set: { if let nav { nav.pos = $0 } else { ownPos = $0 } })
    }
    /// R-POS: POS chung đang chọn (pill lọc); chọn POS nào chỉ tính POS đó.
    private var posIds: [String] { let p = posBinding.wrappedValue; return p.isEmpty ? [] : [p] }
    @State private var mode = "person"
    @State private var month = String(VNDate.string(.now).prefix(7))
    @State private var targets: API.Targets?
    @State private var actual: API.Overview?
    @State private var care: API.Care?
    @State private var staff: [API.Employee] = []
    @State private var pick = ""
    @State private var history: [(String, Double)] = []
    /// Đã hỏi số 6 tháng (có hay không), để không chờ mãi khi không có số.
    @State private var historyLoaded = false
    /// Chưa có mục tiêu hoặc doanh thu thực tế tháng vì tải lỗi: câu lỗi dễ hiểu (LoadError).
    @State private var failText: String?
    @State private var editing: API.Employee?
    private var isOwner: Bool { auth.me?.role == "owner" }
    var body: some View {
        Embed(embedded: embedded, title: "KPI CSKH") {
            PageTitle(title: "KPI CSKH", subtitle: "Mục tiêu rõ, tiến độ rõ.", icon: "target", trailing: AnyView(Menu { Button("Tháng này") { month = String(VNDate.string(.now).prefix(7)) }; Button("Tháng trước") { month = VNDate.shiftMonth(String(VNDate.string(.now).prefix(7)), -1) } } label: { DatePill(text: "Tháng \(Int(month.suffix(2)) ?? 0)/\(month.prefix(4))") }))
            HStack {
                PosChipRow(selection: posBinding, allLabel: "Mọi POS")
                Spacer()
            }
            MTSegmentedControl(selection: $mode, options: [("person", "Cá nhân"), ("team", "Đội nhóm")])
            // R-POS: chỉ người thuộc POS đang chọn (người làm 2 POS hiện ở cả hai), loại tài khoản hệ thống.
            let list = staff.filter { !isSystemStaffAccount($0.name) && $0.active != false && CskhKpiProgress.inPos($0, posBinding.wrappedValue) }
            let cur = list.first { $0.id == pick }
            if mode == "person", !list.isEmpty {
                Menu { ForEach(list) { e in Button(e.name) { pick = e.id } } } label: {
                    Panel(padding: 12) {
                        HStack(spacing: 10) {
                            Avatar(name: cur?.name ?? "?", size: 40)
                            VStack(alignment: .leading, spacing: 2) { Text(cur?.name ?? "Chọn nhân viên").mtFont(.cardHeader).foregroundStyle(Color.ink); Text(cur?.department ?? "Nhân viên CSKH").mtFont(.caption).foregroundStyle(Color.inkSoft) }
                            Spacer(); Text("Đổi nhân viên").mtFont(.caption).foregroundStyle(Color.ink).padding(.horizontal, 10).padding(.vertical, 7).overlay(RoundedRectangle(cornerRadius: 14).stroke(Palette.line))
                        }
                    }
                }.buttonStyle(.bam)
            }
            if let t = targets, let actual, !staff.isEmpty {
                if let failText { StateView(error: failText, compact: true) { await load() } }
                let goals = Dictionary(t.items.filter { $0.scope == "employee" }.map { ($0.refId, $0) }, uniquingKeysWith: { a, _ in a })
                let ids = mode == "person" ? [pick] : list.map(\.id)
                let goalRev = ids.reduce(0.0) { $0 + (goals[$1]?.revenue ?? 0) }, goalOrders = ids.reduce(0.0) { $0 + (goals[$1]?.closedOrders ?? 0) }
                let by = Dictionary((actual.current.byEmployee ?? []).map { ($0.sellerId, $0) }, uniquingKeysWith: { a, _ in a })
                let actRev = ids.reduce(0.0) { $0 + (by[$1]?.closedNet ?? 0) }, actOrders = ids.reduce(0.0) { $0 + (by[$1]?.closedOrders ?? 0) }
                let cs = mode == "person" ? care?.staff.first { $0.id == pick } : nil
                let assigned = cs?.assigned ?? care?.summary.total ?? 0, noted = assigned - (cs?.neverNoted ?? care?.summary.neverNoted ?? 0)
                Panel {
                    MTMetricHeroCard(label: "Tiến độ KPI doanh số tháng", value: "\(Fmt.shortMoney(actRev)) / \(goalRev > 0 ? Fmt.shortMoney(goalRev) : "—")",
                                     scope: "\(Fmt.monthLabel(month)) · CSKH · \(mode == "person" ? (cur?.name ?? "Chưa chọn nhân viên") : "Cả đội")", isPrivacyMasked: hideMoney)
                    Text(Fmt.pct0(goalRev > 0 ? actRev / goalRev * 100 : nil)).mtFont(.cardMetric)
                    if goalRev > 0 { Bar(value: actRev / goalRev, tint: Palette.cskh, height: 8) }
                }
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                    KpiRing(label: "Khách cần chăm sóc", value: Fmt.int(assigned), sub: "đang được phân công", ring: nil, icon: "person.2.fill")
                    KpiRing(label: "Đã chăm sóc", value: Fmt.int(noted), sub: Fmt.pct0(assigned > 0 ? noted / assigned * 100 : nil) + " đã ghi chú", ring: assigned > 0 ? noted / assigned : 0, icon: nil)
                    KpiRing(label: "Đơn chốt", value: Fmt.int(actOrders), sub: goalOrders > 0 ? Fmt.pct0(actOrders / goalOrders * 100) + " đạt mục tiêu" : "chưa đặt mục tiêu", ring: goalOrders > 0 ? actOrders / goalOrders : 0, icon: nil)
                    KpiRing(label: "Doanh thu từ KH CSKH", value: hideMoney ? "••• tr ₫" : Fmt.shortMoney(actRev), sub: goalRev > 0 ? Fmt.pct0(actRev / goalRev * 100) + " đạt mục tiêu" : "chưa đặt mục tiêu", ring: goalRev > 0 ? actRev / goalRev : 0, icon: nil)
                }
                Panel {
                    HStack { Text("Mục tiêu tháng").mtFont(.cardHeader); Hint(text: mode == "person" ? "Cá nhân" : "Cả đội"); Spacer(); if isOwner && mode == "person", let cur { Button { editing = cur } label: { HStack(spacing: 4) { Ico("pencil"); Text("Sửa") }.mtFont(.caption).foregroundStyle(Color.ink).padding(.horizontal, 10).padding(.vertical, 6).overlay(RoundedRectangle(cornerRadius: 14).stroke(Palette.line)) } } }
                    GoalRow(label: "Số khách cần chăm sóc", value: Fmt.int(assigned))
                    GoalRow(label: "Số đơn chốt", value: goalOrders > 0 ? Fmt.int(goalOrders) : "—")
                    GoalRow(label: "Doanh thu (triệu đồng)", value: goalRev > 0 ? (hideMoney ? "•••" : Fmt.int(goalRev / 1e6)) : "—")
                }
                Panel {
                    HStack { Text("Hiệu suất 6 tháng gần đây").mtFont(.cardHeader); Spacer(); Hint(text: "Doanh thu đơn chốt") }
                    if hideMoney {
                        Text("Đã ẩn biểu đồ doanh thu.").mtFont(.caption).foregroundStyle(Color.inkSoft)
                    } else if !history.isEmpty {
                        Chart(Array(history.enumerated()), id: \.offset) { _, point in
                            BarMark(x: .value("Tháng", point.0), y: .value("Doanh thu", point.1))
                                .foregroundStyle(Palette.cskh).cornerRadius(4)
                        }
                        .chartYAxis { AxisMarks(position: .leading) { value in
                            AxisGridLine().foregroundStyle(Palette.line)
                            AxisValueLabel { if let amount = value.as(Double.self) { Text(Fmt.shortMoney(amount)) } }
                        } }
                        .frame(height: 150)
                    }
                    else if historyLoaded { Text("Chưa có số 6 tháng gần đây.").mtFont(.body).foregroundStyle(Color.inkSoft) }
                    else { Skeleton(height: 120) }
                }
                if mode == "team" {
                    let kpiItems = list.sorted { (by[$0.id]?.closedNet ?? 0) > (by[$1.id]?.closedNet ?? 0) }.map { e in
                        PersonKpiItem(
                            id: e.id,
                            rawName: e.name,
                            achieved: by[e.id]?.closedNet ?? 0,
                            goal: goals[e.id]?.revenue,
                            orderQuery: OrderQuery(
                                start: month + "-01",
                                end: min(VNDate.monthEnd(month), VNDate.string(.now)),
                                posIds: posIds,
                                group: "closed",
                                sellerId: e.id,
                                basis: "created", dem: "tong-quan",
                                title: "Đơn chốt CSKH · \(e.name)",
                                team: "cskh"
                            )
                        )
                    }
                    PersonKpiTableCard(
                        title: "KPI doanh số theo người",
                        monthYM: month,
                        items: kpiItems
                    )
                }
            } else if let failText { StateView(error: failText) { await load() } }
            else { SkeletonGrid(tiles: 4) }
        }
        .sheet(item: $editing) { e in TargetEditor(employee: e, current: targets?.items.first { $0.scope == "employee" && $0.refId == e.id }, month: month) { Task { await load() } } }
        .task(id: "\(month)|\(pick)|\(mode)|\(posIds.joined())") { await load() }
        .pullToReload { await load() }
    }
    /// Danh sách nhân viên (một lần) rồi mục tiêu, số tháng, khách, số 6 tháng tải cùng lúc.
    @MainActor private func load() async {
        var errors: [Error] = []
        if staff.isEmpty {
            do { staff = try await API.employees(team: "cskh") }
            catch { errors.append(error) }
        }
        let posId = posBinding.wrappedValue
        // Người đang chọn không thuộc POS vừa chọn: chuyển sang người đầu tiên của POS đó.
        let inPos = staff.filter { !isSystemStaffAccount($0.name) && $0.active != false && CskhKpiProgress.inPos($0, posId) }
        if pick.isEmpty || !inPos.contains(where: { $0.id == pick }) { pick = inPos.first?.id ?? "" }
        let m = month, person = mode == "person", pk = pick, pids = posIds
        let end = min(VNDate.monthEnd(m), VNDate.string(.now)), start = VNDate.shiftMonth(m, -5) + "-01"
        let ids = (person ? [pk] : []).filter { !$0.isEmpty }
        let trace = LoadTrace("kpi", requests: 4)
        async let tReq = attempt(true, trace) { try await API.targets(month: m) }
        async let aReq = attempt(true, trace) { try await API.overview(start: m + "-01", end: end, posIds: pids, team: "cskh", compare: "none") }
        async let cReq = attempt(true, trace) { try await API.care(assigned: person ? pk : "", sort: "note_old", minDays: 0, q: "", page: 1, posIds: pids) }
        async let hReq = attempt(true, trace) { try await API.overview(start: start, end: end, posIds: pids, groupBy: "month", team: "cskh", compare: "none", employeeIds: ids) }
        let (tRes, aRes, cRes, hRes) = await (tReq, aReq, cReq, hReq)
        trace.end(cancelled: Task.isCancelled)
        guard !Task.isCancelled else { return }
        func value<T>(_ r: Result<T, Error>?) -> T? {
            switch r {
            case .success(let v)?: return v
            case .failure(let e)?: errors.append(e); return nil
            case nil: return nil
            }
        }
        if let t = value(tRes) { targets = t } else if targets == nil { targets = nil }
        if let a = value(aRes) { actual = a } else { actual = nil }
        if let c = value(cRes) { care = c }
        if let h = value(hRes) {
            var sums: [String: Double] = [:]
            for r in h.current.series ?? [] {
                let ymKey = String(r.bucket.prefix(7))
                sums[ymKey, default: 0] += r.closedNet
            }
            let months6 = (-5...0).map { VNDate.shiftMonth(m, $0) }
            history = months6.map { ymKey in
                ("Th\(Int(ymKey.suffix(2)) ?? 0)", sums[ymKey] ?? 0)
            }
        }
        historyLoaded = true
        let firstErr = errors.compactMap { LoadError.text($0) }.first
        if targets == nil || actual == nil || staff.isEmpty {
            failText = firstErr ?? "Không tải được số liệu KPI"
        } else {
            failText = firstErr
        }
    }
}

struct KpiRing: View {
    let label: String; let value: String; let sub: String; let ring: Double?; let icon: String?
    var body: some View {
        Panel(padding: 12) {
            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    Text(label).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1)
                    Text(value).mtFont(.heroNumber).lineLimit(1).minimumScaleFactor(0.6).foregroundStyle(Color.ink).rolling(value)
                    Text(sub).mtFont(.caption).foregroundStyle(Color.good).lineLimit(1)
                }
                Spacer()
                if let ring { Ring(value: ring, size: 44, line: 5, tint: ring >= 1 ? .good : ring >= 0.7 ? .good : .warn, label: "") }
                else if let icon { Ico(icon).font(.system(size: 18)).foregroundStyle(Color.good) }
            }
        }
    }
}
struct GoalRow: View {
    let label: String; let value: String
    var body: some View {
        HStack { Text(label).mtFont(.body).foregroundStyle(Color.ink); Spacer(); Text(value).mtFont(.body).monospacedDigit().padding(.horizontal, 12).padding(.vertical, 6).frame(minWidth: 80).background(Color.card, in: .rect(cornerRadius: 14)).overlay(RoundedRectangle(cornerRadius: 14).stroke(Palette.line)) }
    }
}

// MARK: Trang Phòng Sale & So sánh nhân viên (V3.0 — Progressive Disclosure + Tiến độ KPI 4 cấp màu)

struct CompareView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    /// full / summary: Trang đích chuẩn V3 của Phòng Sale (hoặc CSKH); table: bảng gọn "Từng nhân viên".
    enum Mode { case full, summary, table }
    private enum DrillSheet: String, Identifiable {
        case ranking, productGroups
        var id: String { rawValue }
    }

    var team = "all"; var embedded = false
    var mode: Mode = .full
    /// Nội dung chèn ngay dưới thanh chọn khung thời gian (trang Sale: segmented Nhân viên / Data / Trong ca).
    var header: AnyView? = nil
    @Environment(AuthModel.self) private var auth
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var teamError: String?
    @State private var generation = UUID()
    private var applied: HrUnit? { HrUnit.applies(rieng ?? nav?.hrUnit, to: effTeam) }
    private var pos: String { nav?.pos ?? ownPos }
    private var posBinding: Binding<String> {
        Binding(get: { nav?.pos ?? ownPos }, set: { ownPos = $0; nav?.pos = $0 })
    }
    private var period: Period { nav?.period ?? ownPeriod }
    private var periodBinding: Binding<Period> {
        Binding(get: { nav?.period ?? ownPeriod }, set: { ownPeriod = $0; nav?.period = $0 })
    }
    private var loadKey: String { "\(period.khoa)|\(effTeam)|\(pos)|\(product)|\(applied?.id ?? "")" }
    @State private var teamPick = "sale"
    @State private var ownPeriod: Period
    @State private var sort = "closedNet"
    @State private var dept = ""
    @State private var ownPos = ""
    @State private var q = ""
    @State private var data: API.Overview?
    @State private var targets: API.Targets?
    @State private var dataKey = ""
    @State private var loading = false
    @State private var error: String?
    @State private var drillSheet: DrillSheet?

    #if DEBUG
    private var isTableTour: Bool {
        ["team", "xnkho"].contains(ProcessInfo.processInfo.environment["MEGATECH_TOUR"] ?? "")
    }
    #endif

    /// Nhóm đơn của bảng Sale vừa bấm ở Tổng quan ("all" = mọi nhóm).
    private let product: String
    /// period, pos, product: kỳ, POS, nhóm đơn mở sẵn (khi mở từ bảng Sale ở Tổng quan); period nil = kỳ chung (AppNav, kế hoạch 1.4).
    /// Bản 31: trang riêng một team (Route.xem): khoá team này, không theo bộ lọc Team dùng chung.
    var rieng: HrUnit? = nil
    init(team: String = "all", embedded: Bool = false, period: Period? = nil, pos: String = "", product: String = "all", mode: Mode = .full, header: AnyView? = nil, rieng: HrUnit? = nil) {
        self.rieng = rieng
        self.team = team; self.embedded = embedded
        _ownPeriod = State(initialValue: period ?? NavMemory.period)
        _ownPos = State(initialValue: pos)
        self.product = product
        self.mode = mode; self.header = header
    }

    /// Tài khoản chỉ xem một bộ phận: máy chủ ép team về bộ phận đó (lib/access.ts), nên hỏi và ghi nhãn theo bộ phận đó.
    private var myTeam: String { auth.me?.team ?? "all" }
    private var effTeam: String { myTeam != "all" ? myTeam : team == "all" ? teamPick : team }
    /// Kỳ, POS, bộ phận, nhóm đơn của trang (cùng bộ lọc với số đang hiện): chạm một số hay một người mở danh sách đơn đúng bộ lọc này.
    private var filters: OrderFilters { OrderFilters(period: period, pos: pos, team: effTeam, product: product) }
    private var baseStaff: [API.EmployeeRow] {
        (data?.current.byEmployee ?? []).filter {
            !$0.sellerId.isEmpty
            && !isSystemStaffAccount($0.name)
            && !isSystemStaffAccount($0.sellerId)
        }
    }
    private var all: [API.EmployeeRow] {
        baseStaff.filter {
            (dept.isEmpty || $0.department == dept)
            && (q.isEmpty || ($0.name ?? "").lowercased().contains(q.lowercased()))
        }
    }
    private var prevBy: [String: API.EmployeeRow] { Dictionary((data?.compare?.byEmployee ?? []).map { ($0.sellerId, $0) }, uniquingKeysWith: { a, _ in a }) }
    private var rows: [API.EmployeeRow] { sort == "closedOrders" ? all.sorted { $0.closedOrders > $1.closedOrders } : sort == "rate" ? all.sorted { ($0.shownRate ?? -1) > ($1.shownRate ?? -1) } : all.sorted { $0.closedNet > $1.closedNet } }
    private func rankedStaff(high: Bool) -> [API.EmployeeRow] {
        let qualified = baseStaff.filter { $0.assignedOrders >= 10 }
        return qualified.sorted {
            high ? ($0.shownRate ?? -1) > ($1.shownRate ?? -1) : ($0.shownRate ?? 999) < ($1.shownRate ?? 999)
        }
    }
    private var depts: [String] { Array(Set(baseStaff.compactMap(\.department))).sorted() }
    private func median(_ xs: [Double]) -> Double? { let s = xs.sorted(); guard !s.isEmpty else { return nil }; return s.count % 2 == 1 ? s[s.count / 2] : (s[s.count / 2 - 1] + s[s.count / 2]) / 2 }
    private var deptLabel: String { effTeam == "sale" ? "Sale" : effTeam == "cskh" ? "CSKH" : "Tất cả" }

    private func dailySparkPoints(_ series: [API.SeriesRow]?) -> [Double] {
        guard let series, !series.isEmpty else { return [] }
        var byDay: [String: Double] = [:]
        for r in series {
            byDay[r.bucket, default: 0] += r.closedNet
        }
        return byDay.keys.sorted().compactMap { byDay[$0] }
    }

    var body: some View {
        Embed(embedded: embedded, title: effTeam == "sale" ? "Phòng Sale" : "So sánh nhân viên") {
            if mode == .full && !embedded {
                PageTitle(
                    title: effTeam == "sale" ? "Phòng Sale" : effTeam == "cskh" ? "Hiệu suất CSKH" : "So sánh nhân viên",
                    subtitle: "Tỷ lệ chốt = \(MetricPrefs.shared.rateShort) · chấm màu 4 cấp chuẩn Fintech"
                )
            }
            // Khuôn "Có số chính" (bản 23): thẻ xanh trên cùng, rồi kỳ, rồi bộ lọc.
            if mode != .table, teamError == nil, let d = data {
                portfolioHero(d).environment(\.thinking, loading && data != nil)
            } else if mode != .table, teamError == nil, data == nil, error == nil {
                TheXanhCho()
            }
            MTTimeframeBar(period: periodBinding)
            ScopeFilterPill(period: periodBinding, pos: posBinding, team: true, hidePeriod: true, fixedProduct: product)
            if let header { header }
            if mode == .full, team == "all" && myTeam == "all" {
                Segmented(selection: $teamPick, options: [("sale", "Sale"), ("cskh", "CSKH"), ("all", "Tất cả")])
            }

            if mode == .table {
                tableModeContent
            } else {
                landingContent
            }
        }
        .sheet(item: $drillSheet) { sheet in
            switch sheet {
            case .ranking:
                rankingDrillSheet
            case .productGroups:
                productGroupsDrillSheet
            }
        }
        .task(id: loadKey) { await load() }
        .pageReload(embedded: embedded) { await load() }
        #if DEBUG
        .onChange(of: DebugTap.shared.tick) { _, _ in
            guard MktNvTour.active, DebugTap.shared.target == "nv-mo" else { return }
            // Trang Sale nằm dưới trang "Từng nhân viên": chỉ trang trên cùng mở hồ sơ.
            if mode != .table, case .dept(_, _, _, _, let pg)? = nav?.deptsPath.last, pg == "staff" { return }
            let low = rankedStaff(high: false).first
            let top = rankedStaff(high: true).first
            guard let e = low ?? top else { MktNvTour.failed = true; return }
            nav?.deptsPath.append(.staffDetail(.of(e, in: filters, period: period, hrTeam: applied?.id)))
        }
        #endif
    }

    // MARK: Trang Đích Bộ Phận Chuẩn V3 (Hero + KPI Tháng + Top 3 Podium + Drilldown Rows)

    @ViewBuilder private var landingContent: some View {
        HrTeamNotice(applies: applied != nil, deptLabel: deptLabel)
        if let teamError {
            HrTeamErrorView(message: teamError) { nav?.hrUnit = nil }
        } else if let error, data == nil {
            StateView(error: error) { await load() }
        } else if let error, data != nil {
            StateView(error: error, compact: true) { await load() }
        }

        if let d = data {
            let t = d.current.total

            if effTeam == "sale" {
                MTDeptKpiBanner(
                    deptKey: "sale",
                    deptTitle: "Phòng Sale",
                    pos: pos,
                    sharedMonthNet: (period == .month && product == "all" && applied == nil) ? t.closedNet : nil
                )
            }

            let leaders = baseStaff
                .filter { $0.closedNet > 0 || $0.closedOrders > 0 }
                .sorted { $0.closedNet > $1.closedNet }

            if !leaders.isEmpty {
                let ym = String(period.range.1.prefix(7))
                let goalMap = Dictionary((targets?.items ?? []).filter { $0.scope == "employee" }.map { ($0.refId, $0.revenue) }, uniquingKeysWith: { a, _ in a })
                // Bản 27: chỉ so với KPI tháng khi số là số cả tháng (Tháng này / Tháng trước, mọi POS, mọi nhóm đơn).
                let caThang = (period == .month || period == .last) && pos.isEmpty && product == "all"
                let kpiItems = leaders.map { e in
                    PersonKpiItem(
                        id: e.sellerId,
                        rawName: e.name ?? "NV",
                        achieved: e.closedNet,
                        goal: caThang ? goalMap[e.sellerId] : nil,
                        orderQuery: OrderQuery.closedOrders(of: e, in: filters)
                    )
                }
                PersonKpiTableCard(
                    title: "KPI doanh số theo người",
                    monthYM: ym,
                    phamVi: caThang ? nil : "\(period.title) · chưa so KPI tháng",
                    items: kpiItems
                )
                .environment(\.thinking, loading && data != nil)

                topPodiumCard(leaders)
                    .environment(\.thinking, loading && data != nil)
            }

            drilldownSection(totalOrders: t.closedOrders, staffCount: baseStaff.count)

            #if DEBUG
            if isTableTour, effTeam == "sale", auth.me?.canView("sale-overview") == true {
                StaffTableBlock(team: "sale", by: "seller", period: period, pos: pos, product: product, hrTeam: applied)
            }
            #endif
        } else if error == nil {
            Skeleton(height: 190)
            Skeleton(height: 86)
            Skeleton(height: 200)
        }
    }

    private func portfolioHero(_ d: API.Overview) -> some View {
        let t = d.current.total
        let closeTier = effTeam == "cskh" ? MTSignalTier.cskhClose(t.shownRate) : MTSignalTier.saleClose(t.shownRate)
        let kickerText = effTeam == "cskh" ? "Doanh thu CSKH" : effTeam == "sale" ? "Doanh thu Sale" : "Doanh thu đội ngũ"
        let scopeText = "\(period.title) · \(pos.isEmpty ? "Mọi POS" : (PosBreakdown.names[pos] ?? pos))"
            + (product == "all" ? "" : " · nhóm \(Fmt.productGroup(product))")

        return MTPortfolioHero(
            kicker: kickerText,
            subtitle: scopeText,
            primaryValue: hideMoney ? "••• tr ₫" : Fmt.shortVnd(t.closedNet),
            growthTier: closeTier,
            growthText: t.shownRate.map { "Chốt \(Fmt.pct($0))" },
            sparkPoints: dailySparkPoints(d.current.series),
            stats: [
                MTPortfolioStat(label: "Đơn chốt", value: "\(Fmt.int(t.closedOrders)) đơn"),
                MTPortfolioStat(label: "Giá trị TB", value: hideMoney ? "•••" : (t.averageOrder.map(Fmt.shortVnd) ?? "—")),
                MTPortfolioStat(label: "Tỷ lệ hoàn", value: Fmt.pct(t.returnRatio), tier: MTSignalTier.refund(t.returnRatio))
            ]
        )
    }

    private func topPodiumCard(_ leaders: [API.EmployeeRow]) -> some View {
        let top3 = Array(leaders.prefix(3))
        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text("Top 3 Nhân sự Dẫn đầu")
                    .mtFont(.cardHeader)
                    .foregroundStyle(Palette.ink).chuTrenNen()
                Spacer(minLength: 8)
                Button {
                    drillSheet = .ranking
                } label: {
                    HStack(spacing: 3) {
                        Text("Xem cả đội (\(baseStaff.count))")
                        MuiTen().font(.system(size: 10, weight: .bold))
                    }
                    .font(.system(size: 12.5, weight: .bold))
                    .foregroundStyle(Palette.accent).chuTrenNen()
                }
                .buttonStyle(.bam)
            }

            VStack(spacing: 0) {
                ForEach(Array(top3.enumerated()), id: \.element.id) { idx, e in
                    // S14 + S9.5: Bỏ cột STT Medal(1, 2, 3), Mã NV đứng đầu và tên không cắt "…".
                    NavigationLink(value: Route.staffDetail(.of(e, in: filters, period: period, hrTeam: applied?.id))) {
                        HStack(alignment: .center, spacing: 10) {
                            MTPersonNameCell(
                                rawName: e.name ?? "Nhân viên",
                                rankBadge: idx + 1,
                                subtitle: "\(Fmt.int(e.closedOrders))/\(Fmt.int(e.assignedOrders)) đơn chốt / chia",
                                fontSize: 14
                            )

                            Text(hideMoney ? "•••" : Fmt.shortVnd(e.closedNet))
                                .font(.system(size: 13.5, weight: .bold, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(Palette.ink)
                                .lineLimit(1)

                            if effTeam == "cskh" {
                                if let tier = MTSignalTier.cskhClose(e.shownRate), let r = e.shownRate, r.isFinite {
                                    MTSignalPill(tier: tier, text: Fmt.pct(r), showTierName: false)
                                }
                            } else {
                                MTRateBadge(rate: e.shownRate, kind: .saleClose)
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
                    .mtGreenRow(index: idx, showTop: idx == 0, showBottom: idx < top3.count - 1)
                }
            }
            .clipShape(.rect(cornerRadius: MT.rCard))
            .cardSurface()
        }
    }

    private func drilldownSection(totalOrders: Double, staffCount: Int) -> some View {
        let me = auth.me
        let closedTitle = "Đơn chốt \(effTeam == "cskh" ? "CSKH" : "Sale")"

        return VStack(alignment: .leading, spacing: 10) {
            Text("Nghiệp vụ & Phân tích chuyên sâu")
                .mtFont(.cardHeader)
                .foregroundStyle(Palette.ink).chuTrenNen()
                .padding(.top, 2)

            Button {
                drillSheet = .ranking
            } label: {
                MTDrilldownRow(
                    icon: "person.3.sequence.fill",
                    tint: Palette.mtBrandPrimary,
                    title: "Bảng xếp hạng & So sánh toàn bộ nhân viên",
                    subtitle: "Xem bảng 10 chỉ số đóng hàng, biểu đồ phân tán & xếp hạng tỷ lệ chốt 4 cấp màu",
                    badgeText: staffCount > 0 ? "\(staffCount) nhân sự" : nil
                )
            }
            .buttonStyle(MTPressStyle())

            if effTeam == "sale" && me?.canView("batches") != false {
                NavigationLink(value: Route.page("batches")) {
                    MTDrilldownRow(
                        icon: "tray.full.fill",
                        tint: Palette.cskh,
                        title: "Độ phủ Data được chia trong kỳ",
                        subtitle: "Kiểm tra lượng số được chia, tỷ lệ mua và doanh thu trên từng tệp data"
                    )
                }
                .buttonStyle(MTPressStyle())
            }

            if effTeam == "sale" && me?.canView("shift") != false {
                NavigationLink(value: Route.page("shift")) {
                    MTDrilldownRow(
                        icon: "chart.line.uptrend.xyaxis",
                        tint: Color(hex: 0xD97706),
                        title: "Điều hành nhịp chốt trong ca",
                        subtitle: "Theo dõi tốc độ nhận số và chốt đơn trực tiếp theo từng khung giờ ca"
                    )
                }
                .buttonStyle(MTPressStyle())
            }

            if effTeam == "sale" {
                Button {
                    drillSheet = .productGroups
                } label: {
                    MTDrilldownRow(
                        icon: "shippingbox.fill",
                        tint: Palette.mtSuccessInk,
                        title: "Hiệu quả theo Nhóm sản phẩm",
                        subtitle: "So sánh doanh thu và tỷ lệ chốt giữa các dòng sản phẩm chủ lực"
                    )
                }
                .buttonStyle(MTPressStyle())
            }

            DonLink(value: Route.orders(OrderQuery.donChot(filters, title: closedTitle))) {
                MTDrilldownRow(
                    icon: "doc.text.magnifyingglass",
                    tint: Palette.info,
                    title: "Đơn chốt & Lịch sử người xác nhận",
                    subtitle: "Xem chi tiết từng đơn chốt, ai lên đơn, ai gọi xác nhận và thời điểm chốt",
                    badgeText: "\(Fmt.int(totalOrders)) đơn"
                )
            }
            .buttonStyle(MTPressStyle())
        }
    }

    // MARK: Trang con "Từng nhân viên" (mode == .table) & Sheets Chuyên sâu

    @ViewBuilder private var tableModeContent: some View {
        HrTeamNotice(applies: applied != nil, deptLabel: deptLabel)
        staffFilterControls
        if let teamError {
            HrTeamErrorView(message: teamError) { nav?.hrUnit = nil }
        } else if let error, data == nil {
            StateView(error: error) { await load() }
        } else if let error, data != nil {
            StateView(error: error, compact: true) { await load() }
        }

        if let d = data {
            if effTeam != "all" {
                portfolioHero(d)
            }
            compactTable(rows)
            Text("Cách tính: đơn chia = đơn có người bán được gán trong kỳ; đơn chốt theo ngày tạo đơn; tỷ lệ chốt = \(MetricPrefs.shared.rateShort).")
                .mtFont(.caption)
                .foregroundStyle(Color.inkSoft).chuTrenNen()
        } else if error == nil {
            Skeleton(height: 180)
            Skeleton(height: 240)
        }
    }

    private var staffFilterControls: some View {
        HStack(spacing: 8) {
            if depts.count > 1 {
                Menu {
                    Button("Tất cả bộ phận") { dept = "" }
                    ForEach(depts, id: \.self) { d in Button(d) { dept = d } }
                } label: {
                    SelectBox(text: dept.isEmpty ? "Tất cả bộ phận" : dept, icon: "person.2")
                }
            }
            HStack(spacing: 6) {
                Ico("magnifyingglass").mtFont(.caption).foregroundStyle(Color.inkSoft)
                TextField("Tìm tên nhân viên", text: $q).mtFont(.body)
                if !q.isEmpty {
                    Button { q = "" } label: {
                        Ico("xmark.circle.fill").foregroundStyle(Color.inkSoft)
                    }
                    .buttonStyle(.bam)
                }
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 9)
            .background(Color.card, in: .rect(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Palette.mtCardBorder))
        }
    }

    private var rankingDrillSheet: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: MT.cardGap) {
                    staffFilterControls

                    if data != nil {
                        let list = rows
                        let qualified = list.filter { $0.assignedOrders >= 10 }
                        let med = median(qualified.compactMap(\.shownRate))

                        if effTeam == "sale", auth.me?.canView("sale-overview") == true {
                            StaffTableBlock(team: "sale", by: "seller", period: period, pos: pos, product: product, hrTeam: applied)
                        } else if effTeam == "cskh", auth.me?.canView("cskh-overview") == true {
                            StaffTableBlock(team: "cskh", by: "seller", period: period, pos: pos, product: product, hrTeam: applied)
                        }

                        if list.count >= 2 {
                            Panel {
                                HStack {
                                    Text("Phân tán Đơn chia vs. Tỷ lệ chốt").mtFont(.cardHeader)
                                    Spacer()
                                    Hint(text: "Cỡ chấm theo doanh thu")
                                }
                                Scatter(points: list.map { (x: $0.assignedOrders, y: $0.shownRate ?? 0, w: $0.closedNet, name: $0.name ?? "") })
                                HStack { Text("Chốt tốt, cần thêm data").mtFont(.caption); Spacer(); Text("Hiệu suất cao").mtFont(.caption) }.foregroundStyle(Color.inkSoft)
                                HStack { Text("Cần hỗ trợ, ưu tiên coaching").mtFont(.caption); Spacer(); Text("Cân bằng data").mtFont(.caption) }.foregroundStyle(Color.inkSoft)
                            }
                        }

                        let top = Array(rankedStaff(high: true).prefix(3))
                        let low = Array(rankedStaff(high: false).prefix(3))
                        let medAssigned = median(list.map(\.assignedOrders)) ?? 0
                        let balance = Array(qualified.filter { ($0.shownRate ?? 0) >= (med ?? 0) && $0.assignedOrders <= medAssigned }.sorted { ($0.shownRate ?? 0) > ($1.shownRate ?? 0) }.prefix(3))

                        if !top.isEmpty {
                            RankBlock(title: "Nhân viên nổi bật", sub: "Tỷ lệ cao nhất, ≥ 10 đơn chia", icon: "crown.fill", tone: .good, rows: top, prev: prevBy, filters: filters, period: period, hrTeam: applied?.id)
                        }
                        if !low.isEmpty {
                            RankBlock(title: "Cần hỗ trợ coaching", sub: "Tỷ lệ thấp nhất, ≥ 10 đơn chia", icon: "person.2.fill", tone: .bad, rows: low, prev: prevBy, filters: filters, period: period, hrTeam: applied?.id)
                        }
                        if !balance.isEmpty {
                            RankBlock(title: "Cân bằng data", sub: "Chốt tốt nhưng ít data, nên cấp thêm số", icon: "arrow.left.arrow.right", tone: .warn, rows: balance, prev: prevBy, filters: filters, period: period, hrTeam: applied?.id)
                        }

                        HStack {
                            Text("Bảng so sánh chi tiết (\(list.count) người)").mtFont(.cardHeader)
                            Spacer()
                            ExportButton(
                                view: "compare",
                                filename: "so-sanh-nhan-vien-\(period.range.0)-\(period.range.1)",
                                headers: ["Nhân viên", "Bộ phận", "Đơn chia", "Đơn chốt", "Tỷ lệ chốt", "Doanh thu", "AOV", "Tỷ lệ kỳ trước", "Doanh thu kỳ trước"]
                            ) {
                                list.map { [
                                    $0.name ?? "", $0.department ?? "",
                                    Fmt.int($0.assignedOrders), Fmt.int($0.closedOrders),
                                    Fmt.pct($0.shownRate), Fmt.int($0.closedNet),
                                    Fmt.int($0.averageOrder ?? 0),
                                    Fmt.pct(prevBy[$0.sellerId]?.shownRate),
                                    Fmt.int(prevBy[$0.sellerId]?.closedNet ?? 0)
                                ] }
                            }
                            Menu {
                                Button("Theo doanh thu") { sort = "closedNet" }
                                Button("Theo đơn chốt") { sort = "closedOrders" }
                                Button("Theo tỷ lệ chốt") { sort = "rate" }
                            } label: {
                                HStack(spacing: 3) {
                                    Text(sort == "closedNet" ? "Doanh thu" : sort == "closedOrders" ? "Đơn chốt" : "Tỷ lệ chốt")
                                    Image(systemName: "chevron.down").mtFont(.caption)
                                }
                                .mtFont(.caption)
                                .foregroundStyle(Color.ink)
                            }
                        }

                        MTStickyColumnTable(
                            rows: Array(list.prefix(60)), total: nil, columns: ScoreColumn.allCases,
                            title: { $0.title }, sort: { column in if let key = column.sortKey { sort = key } },
                            firstTitle: "Nhân viên", nameWidth: 148, columnWidth: 140, rowHeight: 62,
                            selectedColumn: ScoreColumn.allCases.first { $0.sortKey == sort }
                        ) { employee in
                            NavigationLink(value: Route.staffDetail(.of(employee, in: filters, period: period, hrTeam: applied?.id))) {
                                Text(employee.name ?? "NV")
                                    .mtFont(.body)
                                    .lineLimit(2)
                                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                            }.buttonStyle(.bam)
                        } cell: { employee, column in
                            NavigationLink(value: Route.staffDetail(.of(employee, in: filters, period: period, hrTeam: applied?.id))) {
                                scoreCell(employee, column: column)
                            }.buttonStyle(.bam)
                        }
                        .clipShape(.rect(cornerRadius: MT.rCard))
                        .cardSurface()
                    } else {
                        Skeleton(height: 240)
                    }
                }
                .padding(MT.gutter)
            }
            .background(Palette.bg)
            .navigationTitle("Xếp hạng & So sánh Nhân sự")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Đóng") { drillSheet = nil }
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

    private var productGroupsDrillSheet: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: MT.cardGap) {
                    ProductGroupsBlock(period: period, pos: pos, product: product, hrTeam: applied?.id)
                }
                .padding(MT.gutter)
            }
            .background(Palette.bg)
            .navigationTitle("Hiệu quả theo Nhóm sản phẩm")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Đóng") { drillSheet = nil }
                        .fontWeight(.semibold)
                }
            }
        }
        .tint(Palette.accent)
        .presentationDetents([.medium, .large])
        .presentationCornerRadius(MT.rSheet)
        .presentationBackground(Palette.bg).environment(\.trongThe, true)  // phiếu nền trơn: chữ không cần quầng
        .presentationDragIndicator(.visible)
    }

    /// Khung 09A1: Nhân viên | Số chia | Đơn chốt | Tỷ lệ chốt, dòng Tổng cuối; chạm tiêu đề cột để xếp, chạm một dòng mở trang nhân viên.
    @ViewBuilder private func compactTable(_ list: [API.EmployeeRow]) -> some View {
        let assigned = list.reduce(0) { $0 + $1.assignedOrders }, closed = list.reduce(0) { $0 + $1.closedOrders }, den = list.reduce(0) { $0 + $1.legacyRateDen }
        VStack(spacing: 0) {
            HStack(spacing: MT.cellGap) {
                headerCell("Nhân viên", key: "closedNet").frame(maxWidth: .infinity, alignment: .leading)
                Text("Số chia").frame(width: 56, alignment: .trailing)
                headerCell("Đơn chốt", key: "closedOrders").frame(width: 64, alignment: .trailing)
                headerCell("Tỷ lệ chốt", key: "rate").frame(width: 84, alignment: .trailing)
            }
            .mtFont(.caption).fontWeight(.bold).foregroundStyle(Palette.muted)
            .padding(.horizontal, 10).frame(minHeight: 40)
            ForEach(Array(list.prefix(60).enumerated()), id: \.element.id) { idx, e in
                NavigationLink(value: Route.staffDetail(.of(e, in: filters, period: period, hrTeam: applied?.id))) {
                    compactRow(e.name ?? "NV", assigned: e.assignedOrders, closed: e.closedOrders, rate: e.shownRate)
                }
                .buttonStyle(.bam)
                .mtGreenRow(index: idx, showTop: idx == 0, showBottom: true)
            }
            compactRow("Tổng (\(list.count) người)", assigned: assigned, closed: closed, rate: den > 0 ? closed / den * 100 : nil, total: true)
                .background { Rectangle().fill(Palette.mtRowStripe) }
        }
        .clipShape(.rect(cornerRadius: MT.rCell))
        .background(Palette.card, in: .rect(cornerRadius: MT.rCell))
        .overlay { RoundedRectangle(cornerRadius: MT.rCell).strokeBorder(Palette.mtRowDivider, lineWidth: 1) }
    }
    private func headerCell(_ title: String, key: String) -> some View {
        Button { sort = key } label: {
            HStack(spacing: 2) { Text(title); if sort == key { Ico("arrow.down").font(.system(size: 9, weight: .bold)) } }
        }.buttonStyle(.bam)
    }
    private func compactRow(_ name: String, assigned: Double, closed: Double, rate: Double?, total: Bool = false) -> some View {
        HStack(spacing: MT.cellGap) {
            Text(name).lineLimit(1).truncationMode(.tail).frame(maxWidth: .infinity, alignment: .leading)
            Text(Fmt.int(assigned)).frame(width: 56, alignment: .trailing)
            Text(Fmt.int(closed)).frame(width: 64, alignment: .trailing)
            Group {
                if effTeam == "sale" { MTRateBadge(rate: rate, kind: .saleClose) } else { Text(Fmt.pct(rate)) }
            }.frame(width: 84, alignment: .trailing)
        }
        .mtFont(.body).fontWeight(total ? .bold : .regular).foregroundStyle(Palette.ink).monospacedDigit()
        .padding(.horizontal, 10).frame(minHeight: 44)
        .contentShape(.rect)
    }
    private enum ScoreColumn: CaseIterable, Identifiable {
        case revenue, rate, assigned, closed, average, previous
        var id: Self { self }
        var title: String {
            switch self {
            case .revenue: return "Doanh thu"
            case .rate: return "Tỷ lệ chốt"
            case .assigned: return "Đơn chia"
            case .closed: return "Đơn chốt"
            case .average: return "Giá trị TB đơn"
            case .previous: return "Kỳ trước"
            }
        }
        var sortKey: String? {
            switch self {
            case .revenue: return "closedNet"
            case .rate: return "rate"
            case .closed: return "closedOrders"
            default: return nil
            }
        }
    }
    @ViewBuilder private func scoreCell(_ employee: API.EmployeeRow, column: ScoreColumn) -> some View {
        switch column {
        case .revenue: Text(hideMoney ? "•••" : Fmt.shortMoney(employee.closedNet))
        case .rate:
            VStack(alignment: .trailing, spacing: MT.cellGap) {
                if effTeam == "sale" { MTRateBadge(rate: employee.shownRate, kind: .saleClose) }
                else { Text(Fmt.pct(employee.shownRate)) }
                Text(employee.rateFrac).mtFont(.caption).foregroundStyle(Palette.muted)
            }
        case .assigned: Text(Fmt.int(employee.assignedOrders))
        case .closed: Text(Fmt.int(employee.closedOrders))
        case .average: Text(hideMoney ? "•••" : Fmt.shortVnd(employee.averageOrder))
        case .previous:
            VStack(alignment: .trailing, spacing: MT.cellGap) {
                Text(Fmt.pct(prevBy[employee.sellerId]?.shownRate))
                Text(hideMoney ? "•••" : Fmt.shortVnd(prevBy[employee.sellerId]?.closedNet))
            }
        }
    }
    private struct ProductGroupsBlock: View {
        @AppStorage("thp_hide_money") private var hideMoney = false
        let period: Period
        let pos: String
        let product: String
        let hrTeam: String?
        @State private var report: API.ProductGroupsReport?
        @State private var dataKey = ""
        @State private var loading = false
        @State private var error: String?
        @State private var missing = false
        @State private var explanation: InfoText?
        @State private var expandedGroups: Set<String> = []
        private var key: String { period.khoa + "|" + pos + "|" + (hrTeam ?? "") }
        var body: some View {
            VStack(alignment: .leading, spacing: MT.cardGap) {
                if let report {
                    if let error { StateView(error: error, compact: true) { await loadGroups() } }
                    // Khung 08A: mỗi nhóm sản phẩm một bảng Nhân viên | Đơn chốt | Doanh thu, thu gọn Top 5 kèm Xem tất cả, có dòng Tổng.
                    ForEach(report.groups) { group in
                        let matched = report.staff.filter { !isSystemStaffAccount($0.name) && $0.groups[group.label] != nil }
                        let isExpanded = expandedGroups.contains(group.label)
                        let shown = isExpanded ? matched : Array(matched.prefix(5))
                        Panel {
                            HStack(alignment: .top) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(group.label).mtFont(.cardHeader)
                                    Text(Fmt.int(group.closed) + " đơn chốt").mtFont(.caption).foregroundStyle(Palette.muted)
                                }
                                Spacer()
                                Button {
                                    explain(group.label, closed: group.closed, net: group.closedNet, report: report)
                                } label: {
                                    Text(hideMoney ? "••• tr ₫" : Fmt.shortVnd(group.closedNet)).mtFont(.cardMetric).lineLimit(1).minimumScaleFactor(0.6).frame(minHeight: 44)
                                }.buttonStyle(.bam)
                            }
                            VStack(spacing: 0) {
                                tableRow("Nhân viên", "Đơn chốt", "Doanh thu", header: true)
                                ForEach(shown) { person in
                                    if let value = person.groups[group.label] {
                                        Button { explain(person.name + " · " + group.label, closed: value.closed, net: value.closedNet, report: report) } label: {
                                            tableRow(person.name, Fmt.int(value.closed), hideMoney ? "•••" : Fmt.shortVnd(value.closedNet))
                                        }.buttonStyle(.bam)
                                    }
                                }
                                if matched.count > 5 {
                                    Button {
                                        if isExpanded { expandedGroups.remove(group.label) }
                                        else { expandedGroups.insert(group.label) }
                                    } label: {
                                        Text(isExpanded ? "Thu gọn" : "Xem tất cả \(matched.count) nhân viên")
                                            .mtFont(.caption).fontWeight(.semibold).foregroundStyle(Palette.accent)
                                            .frame(maxWidth: .infinity, minHeight: 36)
                                            .overlay(alignment: .top) { Rectangle().fill(Palette.line).frame(height: 1) }
                                            .contentShape(.rect)
                                    }
                                    .buttonStyle(.bam)
                                }
                                tableRow("Tổng", Fmt.int(group.closed), hideMoney ? "•••" : Fmt.shortVnd(group.closedNet), total: true)
                            }
                            .background(Palette.wash, in: .rect(cornerRadius: MT.rCell))
                            .overlay { RoundedRectangle(cornerRadius: MT.rCell).strokeBorder(Palette.line, lineWidth: 1) }
                        }
                        .environment(\.thinking, loading)
                    }
                    if let definition = report.definitions["groups"] {
                        Text(definition).mtFont(.caption).foregroundStyle(Palette.muted)
                    }
                    if product != "all" { Text(StaffTerms.productUnfiltered).mtFont(.caption).foregroundStyle(Palette.warn) }
                } else if missing { StateView(empty: "Chưa có trên máy chủ") }
                else if let error { StateView(error: error) { await loadGroups() } }
                else { StateView(loading: "Đang tải nhóm sản phẩm…") }
            }
            .task(id: key) { await loadGroups() }
            .pullToReload { await loadGroups() }
            .sheet(item: $explanation) { InfoSheet(info: $0) }
        }
        /// Một dòng bảng nhóm sản phẩm: tên (cột cố định trái), đơn chốt, doanh thu.
        private func tableRow(_ name: String, _ closed: String, _ net: String, header: Bool = false, total: Bool = false) -> some View {
            HStack(spacing: MT.cellGap) {
                Text(name).frame(maxWidth: .infinity, alignment: .leading).lineLimit(1).minimumScaleFactor(0.8)
                Text(closed).frame(width: 64, alignment: .trailing)
                Text(net).frame(width: 92, alignment: .trailing).lineLimit(1).minimumScaleFactor(0.7)
            }
            .mtFont(header ? .caption : .body).fontWeight(header || total ? .bold : .regular)
            .foregroundStyle(header ? Palette.muted : Palette.ink).monospacedDigit()
            .padding(.horizontal, 10).frame(minHeight: header ? 36 : 40)
            .overlay(alignment: .top) { if !header { Rectangle().fill(Palette.line).frame(height: 1) } }
            .contentShape(.rect)
            .accessibilityElement(children: .combine)
        }
        private func explain(_ title: String, closed: Double, net: Double, report: API.ProductGroupsReport) {
            let scope = Fmt.day(period.range.0) + " – " + Fmt.day(period.range.1) + " · " + (pos.isEmpty ? "Mọi POS" : PosBreakdown.short[pos] ?? pos) + " · " + (hrTeam == nil ? "Mọi team" : "Team đang chọn")
            let netText = hideMoney ? "••• tr ₫" : Fmt.shortMoney(net)
            explanation = InfoText(title: title, body: scope + "\n" + Fmt.int(closed) + " đơn chốt · " + netText + "\n\n" + (report.definitions["closed"] ?? "") + "\n\n" + (report.definitions["groups"] ?? ""))
        }
        @MainActor private func loadGroups() async {
            let k = key
            loading = true; defer { loading = false }
            error = nil; missing = false
            do {
                let result = try await API.saleProductGroups(start: period.range.0, end: period.range.1, pos: pos, hrTeam: hrTeam)
                try Task.checkCancellation()
                guard k == key else { return }
                report = result
                dataKey = k
            } catch {
                guard !Task.isCancelled, k == key else { return }
                missing = API.isEndpointUnavailable(error)
                if missing { report = nil }
                else {
                    self.error = LoadError.text(error)
                    if dataKey != k { report = nil }
                }
            }
        }
    }
    @MainActor private func load() async {
        let k = loadKey, ticket = UUID(), unit = applied
        generation = ticket; error = nil; teamError = nil
        loading = true; defer { if generation == ticket { loading = false } }
        let r = period.range, ids = pos.isEmpty ? [] : [pos], tm = effTeam, prod = product
        let trace = LoadTrace("nhan-vien", requests: 1)
        defer { trace.end(cancelled: Task.isCancelled || generation != ticket) }
        do {
            let ym = String(r.1.prefix(7))
            async let tReq: API.Targets? = try? API.targets(month: ym)
            let result = try await trace.run { try await API.overview(start: r.0, end: r.1, posIds: ids, team: tm, product: prod, hrTeam: unit?.id) }
            let loadedTargets = await tReq
            try Task.checkCancellation()
            guard generation == ticket, loadKey == k else { return }
            data = result
            targets = loadedTargets
            dataKey = k
            #if DEBUG
            if MktNvTour.active { MktNvTour.compare = true }
            #endif
        } catch {
            guard generation == ticket, loadKey == k, !Task.isCancelled else { return }
            teamError = HrUnit.serverMessage(error, applied: unit)
            self.error = LoadError.text(error)
            if dataKey != k { data = nil }
        }
    }
}

struct RankBlock: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let title: String; let sub: String; let icon: String; let tone: Color; let rows: [API.EmployeeRow]; let prev: [String: API.EmployeeRow]
    /// Bộ lọc của trang So sánh nhân viên (kỳ, POS, bộ phận, nhóm đơn): chạm một người mở trang chi tiết của người đó với đúng bộ lọc này.
    let filters: OrderFilters
    let period: Period; let hrTeam: String?
    var body: some View {
        Panel {
            HStack(spacing: 6) { Ico(icon).foregroundStyle(tone); Text(title).mtFont(.cardHeader).foregroundStyle(Color.ink); Spacer() }
            Text(sub).mtFont(.caption).foregroundStyle(Color.inkSoft)
            if rows.isEmpty { Text("Chưa đủ dữ liệu.").mtFont(.caption).foregroundStyle(Color.inkSoft) }
            ForEach(Array(rows.enumerated()), id: \.element.id) { i, e in
                NavigationLink(value: Route.staffDetail(.of(e, in: filters, period: period, hrTeam: hrTeam))) {
                    HStack(spacing: 8) {
                        MTPersonNameCell(
                            rawName: e.name ?? "NV",
                            subtitle: "Kỳ trước \(Fmt.pct(prev[e.sellerId]?.shownRate)) · \(hideMoney ? "•••" : Fmt.shortMoney(e.closedNet))",
                            fontSize: 14
                        )
                        if filters.team == "sale" { MTRateBadge(rate: e.shownRate, kind: .saleClose) }
                        else { Text(Fmt.pct(e.shownRate)).mtFont(.body).foregroundStyle(tone) }
                        Text(e.rateFrac).mtFont(.caption).foregroundStyle(Color.inkSoft).monospacedDigit()
                    }
                    .frame(minHeight: 44)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .contentShape(.rect)
                }
                .buttonStyle(.bam)
                .mtGreenRow(index: i, showTop: i == 0, showBottom: true)
            }
        }
    }
}

/// Đồ thị điểm: x = đơn chia, y = tỷ lệ chốt, cỡ chấm theo doanh thu; có đường trung vị chia 4 góc phần tư.
struct Scatter: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let points: [(x: Double, y: Double, w: Double, name: String)]
    private func median(_ xs: [Double]) -> Double? {
        let s = xs.sorted()
        guard !s.isEmpty else { return nil }
        return s.count % 2 == 1 ? s[s.count / 2] : (s[s.count / 2 - 1] + s[s.count / 2]) / 2
    }
    var body: some View {
        let medX = median(points.map(\.x))
        let medY = median(points.map(\.y))
        Chart {
            if let medX {
                RuleMark(x: .value("Trung vị đơn chia", medX))
                    .foregroundStyle(Palette.muted.opacity(0.45))
                    .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4]))
            }
            if let medY {
                RuleMark(y: .value("Trung vị tỷ lệ chốt", medY))
                    .foregroundStyle(Palette.muted.opacity(0.45))
                    .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4]))
            }
            ForEach(Array(points.enumerated()), id: \.offset) { _, point in
                PointMark(x: .value("Đơn chia", point.x), y: .value("Tỷ lệ chốt", point.y))
                    .symbolSize(by: .value("Doanh thu", max(1, point.w)))
                    .foregroundStyle(Palette.good)
                    .accessibilityLabel(point.name)
                    .accessibilityValue(Fmt.int(point.x) + " đơn chia, " + Fmt.pct(point.y) + (hideMoney ? "" : ", " + Fmt.shortMoney(point.w)))
            }
        }
        .chartXAxis { AxisMarks { axis in AxisGridLine(); AxisValueLabel { if let value = axis.as(Double.self) { Text(Fmt.int(value)) } } } }
        .chartYAxis { AxisMarks { axis in AxisGridLine(); AxisValueLabel { if let value = axis.as(Double.self) { Text(Fmt.pct0(value)) } } } }
        .chartYAxisLabel("Tỷ lệ chốt")
        .chartXAxisLabel("Đơn chia")
        .frame(height: 180)
    }
}

// MARK: Data được cấp (ảnh 4.2)

struct BatchesView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    var embedded = false
    var team = "sale"
    /// Kỳ chung nếu là Tháng này hoặc Tháng trước (kế hoạch 1.4), không thì 90 ngày như trước.
    @State private var period: Period = NavMemory.period(in: [.month, .last, .d90], else: .d90)
    @Environment(AuthModel.self) private var auth: AuthModel?
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var ownPos = NavMemory.pos
    private var posBinding: Binding<String> {
        Binding(get: { nav?.pos ?? ownPos }, set: { if let nav { nav.pos = $0 } else { ownPos = $0 } })
    }
    /// R-POS: POS chung đang chọn (pill lọc); chọn POS nào chỉ tính POS đó.
    private var posIds: [String] { let p = posBinding.wrappedValue; return p.isEmpty ? [] : [p] }
    private var effTeam: String {
        if let myTeam = auth?.me?.team, myTeam != "all" { return myTeam }
        return embedded ? team : "all"
    }
    @State private var filter = "all"
    @State private var data: API.Batches?
    @State private var error: String?
    private var thisMonth: String { String(VNDate.string(.now).prefix(7)) }
    var body: some View {
        Embed(embedded: embedded, title: "Data được cấp") {
            PageTitle(title: "Data được cấp", subtitle: "Mỗi đợt số được giao, kết quả rõ ràng.")
            MTFlowLayout(spacing: 8) {
                ScopeFilterPill(period: $period, periodOptions: [.month, .last, .d90])
                PosChipRow(selection: posBinding, allLabel: "Mọi POS")
            }
            if let error, data == nil { StateView(error: error) { await load() } }
            if let d = data {
                let all = d.batches.filter { !isSystemStaffAccount($0.sellerName) }
                let recv = all.reduce(0) { $0 + $1.received }, buy = all.reduce(0) { $0 + $1.buyers }
                MTMetricHeroCard(label: "Tổng số điện thoại đã nhận", value: Fmt.int(recv), scope: "\(all.count) đợt")
                MTStatCell(label: "Tỷ lệ mua (toàn bộ)", value: Fmt.pct(recv > 0 ? buy / recv * 100 : nil), note: "\(Fmt.int(buy)) SĐT đã mua")
                let months = Array(Set(all.map(\.month))).sorted(by: >)
                let list = months.filter { filter == "all" || (filter == "active" ? $0 == thisMonth : $0 != thisMonth) }
                MTFlowLayout(spacing: MT.cellGap) {
                        FilterChip(label: "Tất cả (\(months.count))", on: filter == "all") { filter = "all" }
                        FilterChip(label: "Đang triển khai (\(months.filter { $0 == thisMonth }.count))", on: filter == "active") { filter = "active" }
                        FilterChip(label: "Đã hoàn thành (\(months.filter { $0 != thisMonth }.count))", on: filter == "done") { filter = "done" }
                }
                SectionHead(title: "Danh sách đợt", action: "Mới nhất")
                VStack(spacing: 10) {
                    ForEach(list, id: \.self) { m in
                        let rows = all.filter { $0.month == m }
                        let r = rows.reduce(0) { $0 + $1.received }, b = rows.reduce(0) { $0 + $1.buyers }, net = rows.reduce(0) { $0 + $1.net }
                        // Bản 27 (bảng A): basis=assigned&dem=data-cap; khoảng ngày kẹp trong kỳ đang xem (tháng đầu của 90 ngày không mở cả tháng).
                        let monthStart = max(m + "-01", period.range.0), monthEnd = min(VNDate.monthEnd(m), period.range.1)
                        let batchQuery = OrderQuery(start: monthStart, end: monthEnd, posIds: posIds, basis: "assigned", dem: "data-cap", title: "Đơn chia trong tháng \(m.suffix(2))/\(m.prefix(4))", team: effTeam)
                        Panel(padding: 12) {
                            DonLink(value: Route.orders(batchQuery)) {
                                VStack(alignment: .leading, spacing: 0) {
                                    HStack {
                                        Text("#BT\(m.replacingOccurrences(of: "-", with: ""))").mtFont(.body).fontWeight(.semibold).foregroundStyle(Color.ink)
                                        Spacer()
                                        Tag(text: m == thisMonth ? "Đang triển khai" : "Đã hoàn thành", tone: m == thisMonth ? .green : .blue)
                                        MuiTen().font(.system(size: 11, weight: .bold)).foregroundStyle(Palette.muted)
                                    }
                                    HStack(spacing: MT.cardGap) {
                                        HStack(spacing: 5) { Ico("iphone").mtFont(.caption); VStack(alignment: .leading, spacing: 0) { Text(Fmt.int(r)).mtFont(.body); Text("điện thoại").mtFont(.caption) } }
                                        HStack(spacing: 5) { Ico("person.2").mtFont(.caption); VStack(alignment: .leading, spacing: 0) { Text("\(rows.count) nhân viên").mtFont(.body); Text("được giao").mtFont(.caption) } }
                                        HStack(spacing: 5) { Ico("calendar").mtFont(.caption); VStack(alignment: .leading, spacing: 0) { Text("\(m.suffix(2))/\(m.prefix(4))").mtFont(.body); Text("tháng giao").mtFont(.caption) } }
                                    }.foregroundStyle(Color.inkSoft).padding(.top, 6)
                                    HStack {
                                        HStack(spacing: -6) { ForEach(rows.prefix(3)) { x in Avatar(name: x.sellerName, size: 24).overlay(Circle().stroke(Color.card, lineWidth: 2)) }; if rows.count > 3 { Text("+\(rows.count - 3)").mtFont(.caption).foregroundStyle(Color.inkSoft).frame(width: 24, height: 24).background(Palette.mtCardBorder, in: .circle).overlay(Circle().stroke(Color.card, lineWidth: 2)) } }
                                        Spacer()
                                        Text("mua \(Fmt.pct(r > 0 ? b / r * 100 : nil)) · \(hideMoney ? "••• tr ₫" : Fmt.shortMoney(net))").mtFont(.caption).foregroundStyle(Color.good)
                                    }.padding(.top, 8)
                                }
                                .contentShape(.rect)
                            }.buttonStyle(.bam)

                            ForEach(rows) { row in
                                // Bản 26 F6: gói đợt Data có sẵn posId, mở đơn theo mã cửa hàng; mã rỗng mới dò theo tên.
                                let rowPosIds = (row.posId.isEmpty ? PosInfo.id(forName: row.posName) : row.posId).map { [$0] } ?? posIds
                                // Bản 27: dòng "Chưa gán" gửi sellerId=__none (bảng A), không mở đơn của mọi người.
                                let rowQuery = OrderQuery(start: monthStart, end: monthEnd, posIds: rowPosIds, sellerId: row.sellerId.isEmpty ? "__none" : row.sellerId, basis: "assigned", dem: "data-cap", title: row.sellerName, team: effTeam)
                                DonLink(value: Route.orders(rowQuery)) {
                                    HStack(alignment: .center, spacing: MT.cellGap) {
                                        VStack(alignment: .leading, spacing: 3) {
                                            Text(row.sellerName).mtFont(.body).fontWeight(.medium).foregroundStyle(Palette.ink)
                                            Text(PosInfo.ten(row.posId, mayChu: row.posName)).mtFont(.caption).foregroundStyle(Palette.muted)
                                            Text(Fmt.int(row.received) + " số · " + Fmt.int(row.buyers) + " đã mua").mtFont(.caption).foregroundStyle(Palette.muted)
                                        }
                                        Spacer()
                                        VStack(alignment: .trailing, spacing: 3) {
                                            Text(Fmt.pct(row.buyRate)).mtFont(.body).fontWeight(.semibold).foregroundStyle(Palette.ink)
                                            Text(hideMoney ? "••• tr ₫" : Fmt.shortMoney(row.net)).mtFont(.caption).foregroundStyle(Palette.muted)
                                        }
                                        MuiTen().font(.system(size: 10, weight: .bold)).foregroundStyle(Palette.muted)
                                    }
                                    .frame(minHeight: 44).padding(MT.cellGap).tileSurface()
                                    .contentShape(.rect)
                                    .accessibilityElement(children: .combine)
                                }.buttonStyle(.bam)
                            }
                        }
                    }
                    if list.isEmpty { Panel { Text("Không có đợt nào trong kỳ.").mtFont(.body).foregroundStyle(Color.inkSoft) } }
                }
            } else if error == nil { SkeletonGrid(tiles: 2); Skeleton(height: 120) }
        }
        .task(id: "\(period.khoa)|\(effTeam)|\(posIds.joined())") { await load() }
        .pullToReload { await load() }
    }
    @MainActor private func load() async {
        do { data = try await API.batches(start: period.range.0, end: period.range.1, posIds: posIds, team: effTeam); error = nil }
        catch { if let text = LoadError.text(error) { self.error = text } }
    }
}
