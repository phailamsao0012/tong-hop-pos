import SwiftUI

// Ba mẫu màn dùng chung cho cả app: danh sách có lọc (OrderListView), hồ sơ chi tiết (OrderDetailView, CustomerDetailView)
// và bảng giải thích cách tính (ExplainSheet). Quy tắc: chạm chỉ số → giải thích → danh sách cấu thành → hồ sơ gốc.

/// Bộ lọc được mang theo khi đi sâu: kỳ, POS, nhóm trạng thái, nhân viên, cơ sở thời gian.
/// Codable: đường đi trong tab được lưu để mở lại (NavMemory.swift); danh sách có từ khoá tìm hoặc theo một nhân viên thì không lưu.
struct OrderQuery: Hashable, Codable {
    var start = ""; var end = ""
    var posIds: [String] = []
    /// closed · unconfirmed · new · confirmed · shipping · delivered · returned · cancelled · "" (tất cả)
    var group = ""
    var sellerId = ""
    /// created (ngày tạo) · confirmed (ngày chốt) · assigned (ngày chia)
    var basis = "created"
    /// Bản 26 phần 4 (A): cách đếm của con số vừa bấm (tong-quan, cuoc-goi, don-tao, ...), gửi `dem=`. Web cũ bỏ qua.
    /// NavMemory lưu OrderQuery nên mọi ô thêm mới phải là Optional.
    var dem: String? = nil
    var q = ""
    var hour: Int? = nil
    var title = "Đơn hàng"
    /// all · sale · cskh
    var team = "all"
    /// Khoá nhóm đơn (bảng NhomDon), "all" = tất cả
    var product = "all"
    /// Lọc theo đơn vị vận chuyển (VTP · SPX · J&T · GHN · GHTK · Khác) qua tham số ?loc= chuẩn của web (S3/S3b).
    var carrier = ""
    /// Lọc đơn có gắn Marketer cụ thể (hoặc mọi đơn từ MKT) khi mở từ bảng KPI Marketing.
    var marketerId = ""
    var mktOnly = false
    /// Bản 26 phần 4 (B3): team con đang chọn ở bảng Nhân sự, gửi `hrTeam=`.
    var hrTeam: String? = nil
    /// Bản 26 phần 4 (A): ca của Trong ca (máy chủ trả `shift`), gửi `shift=`.
    var shift: String? = nil
    /// Bản 26 phần 4 (A): lọc mã trạng thái Pancake qua `loc` (gộp chung một mảng với hãng vận chuyển).
    var locStatus: [String]? = nil
    /// Bản 27 (bảng A): cột Sale / CSKH / Khác của tab Vận đơn, gửi `vdDept=`.
    var vdDept: String? = nil

    /// Không có ngày (tìm SĐT, mã đơn trong mọi đơn, kế hoạch 1.5): không gửi khoảng ngày và mốc ngày, máy chủ không lọc ngày.
    var hasDates: Bool { !start.isEmpty || !end.isEmpty }
    var queryString: String {
        var parts = ["posIds=\(posIds.joined(separator: ","))", "withCarrier=1"]
        if hasDates || hour != nil { parts += ["start=\(start)", "end=\(end)", "basis=\(basis)"] }
        if !group.isEmpty { parts.append("group=\(group)") }
        if let dem, !dem.isEmpty { parts.append("dem=\(dem)") }
        if let hrTeam, !hrTeam.isEmpty { parts.append("hrTeam=\(API.encodeParam(hrTeam))") }
        if !sellerId.isEmpty { parts.append("sellerId=\(sellerId)") }
        if !marketerId.isEmpty { parts.append("marketerId=\(marketerId)") }
        if mktOnly { parts.append("mkt=1") }
        if let hour { parts.append("hour=\(hour)") }
        if team != "all" { parts.append("team=\(team)") }
        if product != "all" { parts.append("productSegment=\(product)") }
        if let shift, !shift.isEmpty { parts.append("shift=\(API.encodeParam(shift))") }
        if let vdDept, !vdDept.isEmpty { parts.append("vdDept=\(vdDept)") }
        var loc: [String] = []
        if let locStatus, !locStatus.isEmpty {
            loc.append("{\"f\":\"status\",\"m\":\"in\",\"v\":[" + locStatus.map { "\"\($0)\"" }.joined(separator: ",") + "]}")
        }
        if !carrier.isEmpty { loc.append("{\"f\":\"carrier\",\"m\":\"in\",\"v\":[\"\(carrier)\"]}") }
        if !loc.isEmpty { parts.append("loc=\(API.encodeParam("[" + loc.joined(separator: ",") + "]"))") }
        if !q.isEmpty { parts.append("q=\(SearchText.urlValue(q))") }
        return parts.joined(separator: "&")
    }
    var contextLine: String {
        var s: String
        if !hasDates {
            s = "Mọi ngày"
            if posIds.isEmpty { s += " · mọi POS" }
        } else {
            s = start == end ? Fmt.day(start) : "\(Fmt.day(start)) – \(Fmt.day(end))"
            s += basis == "confirmed" ? " · theo ngày chốt" : basis == "assigned" ? " · theo ngày chia" : basis == "sent" ? " · theo ngày chuyển đi" : " · theo ngày tạo"
        }
        if let hour { s += " · \(hour):00–\(hour + 1):00" }
        if team != "all" { s += " · " + (team == "sale" ? "Sale" : "CSKH") }
        if product != "all" { s += " · " + NhomDon.ten(product) }
        if !carrier.isEmpty { s += " · ĐVVC \(carrier)" }
        if !posIds.isEmpty { s += " · " + posIds.map { PosBreakdown.names[$0] ?? $0 }.joined(separator: ", ") }
        return s
    }
}

/// Bộ lọc của trang đang xem: kỳ, POS, bộ phận, nhóm đơn. Chạm một số trên trang thì danh sách đơn mở ra mang đúng bộ lọc này
/// (kế hoạch 1.6): dựng bằng OrderQuery.from, không tự ghép từng chỗ (trước đây chạm một nhân viên là mất POS, bộ phận, nhóm đơn).
struct OrderFilters: Hashable {
    var start: String
    var end: String
    /// "" = tất cả POS.
    var pos = ""
    /// all · sale · cskh
    var team = "all"
    /// Khoá nhóm đơn (bảng NhomDon), "all" = tất cả
    var product = "all"
    init(range: (String, String), pos: String = "", team: String = "all", product: String = "all") {
        start = range.0; end = range.1
        self.pos = pos; self.team = team; self.product = product
    }
    init(period: Period, pos: String = "", team: String = "all", product: String = "all") {
        self.init(range: period.range, pos: pos, team: team, product: product)
    }
}

extension OrderQuery {
    /// Danh sách đơn cấu thành một số trên trang có bộ lọc f: cùng kỳ, POS, bộ phận, nhóm đơn; thêm nhóm trạng thái, mốc ngày
    /// và người bán (số của một người).
    static func from(_ f: OrderFilters, group: String, basis: String, sellerId: String = "", title: String) -> OrderQuery {
        OrderQuery(start: f.start, end: f.end, posIds: f.pos.isEmpty ? [] : [f.pos], group: group, sellerId: sellerId, basis: basis,
                   title: title, team: f.team, product: f.product)
    }
    /// Đơn chốt của một nhân viên trong bảng xếp hạng (khối Nhân viên ở Tổng quan, So sánh nhân viên), giữ bộ lọc của trang.
    static func closedOrders(of e: API.EmployeeRow, in f: OrderFilters) -> OrderQuery {
        donChot(f, sellerId: e.sellerId, title: e.name ?? "Nhân viên")
    }
    /// Bản 26 phần 4: đơn chốt (và 6 nhóm trạng thái) ở Tổng quan, Trang chủ, Sale, CSKH, KPI, Báo cáo tháng, Chi tiết nhân viên:
    /// số đếm theo NGÀY TẠO đơn nên danh sách cũng theo ngày tạo, `dem=tong-quan` (trang Cuộc gọi: `dem=cuoc-goi`).
    static func donChot(_ f: OrderFilters, sellerId: String = "", title: String, dem: String = "tong-quan") -> OrderQuery {
        var q = from(f, group: "closed", basis: "created", sellerId: sellerId, title: title)
        q.dem = dem
        return q
    }
    /// Mã trạng thái Pancake của "đơn chốt" ở Vận hành đơn: mọi mã trừ 0 (Mới) và 7 (Đã xóa) (lib/pancake/pancake.ts ORDER_STATUS).
    static let maDaChot = ["17", "11", "12", "13", "20", "1", "8", "9", "2", "3", "16", "4", "15", "5", "6"]
    /// Một nhóm trạng thái của số tổng (đơn chốt, mới, đã xác nhận, đang giao, đã nhận, hoàn, hủy): theo ngày tạo, `dem=tong-quan`.
    func theoTongQuan(_ dem: String = "tong-quan") -> OrderQuery {
        var q = self; q.basis = "created"; q.dem = dem; return q
    }
    /// Bản 27 (bảng A): tab Vận đơn, đơn chuyển đi: `basis=sent&dem=chuyen-di`, không gửi group=shipped; cột bộ phận gửi vdDept.
    static func chuyenDi(start: String, end: String, posIds: [String], title: String, vdDept: String? = nil, team: String = "all") -> OrderQuery {
        var q = OrderQuery(start: start, end: end, posIds: posIds, basis: "sent", dem: "chuyen-di", title: title, team: team); q.vdDept = vdDept; return q
    }
    /// Bản 27 (bảng A): trang Vận đơn, đơn chuyển đi / đã nhận / hoàn / huỷ: `basis=sent&dem=chuyen-di&group=…`.
    static func vanDon(_ group: String, start: String, end: String, posIds: [String], title: String, carrier: String = "") -> OrderQuery {
        OrderQuery(start: start, end: end, posIds: posIds, group: group, basis: "sent", dem: "chuyen-di", title: title, carrier: carrier)
    }
    /// Bản 27: đơn đang Chờ xác nhận (mã 17) tạo trong kỳ. Nhóm "unconfirmed" của máy chủ là đơn thiếu mốc xác nhận, không dùng.
    static func choXacNhan(start: String, end: String, posIds: [String], title: String = "Đơn đang chờ xác nhận") -> OrderQuery {
        var q = OrderQuery(start: start, end: end, posIds: posIds, basis: "created", title: title); q.locStatus = ["17"]; return q
    }
    /// Bản 27: mã "Chưa xuất kho" (Chờ xác nhận, Đã xác nhận, đóng hàng, chờ chuyển…), theo bảng A.
    static let maChuaXuat = ["17", "1", "8", "9", "11", "12", "13", "20"]
    /// Bản 27: số đếm theo lúc đơn vào Chờ xác nhận (Vận hành đơn theo giờ chốt, Vận đơn): `basis=confirmed&dem=vao-cho-xn`,
    /// lọc theo mã trạng thái thay cho nhóm (nil = mọi trạng thái).
    func vaoChoXn(_ ma: [String]?) -> OrderQuery {
        var q = self; q.group = ""; q.basis = "confirmed"; q.dem = "vao-cho-xn"; q.locStatus = ma; return q
    }
    /// Bản 27: số theo ngày tạo lọc theo mã trạng thái (Vận hành đơn xem theo ngày tạo): `basis=created&dem=hanh-trinh`.
    func hanhTrinh(_ ma: [String]?) -> OrderQuery {
        var q = self; q.group = ""; q.basis = "created"; q.dem = "hanh-trinh"; q.locStatus = ma; return q
    }
}

// MARK: Danh sách đơn có lọc

/// Bản 27: ô bấm mở danh sách đơn chỉ bấm được khi tài khoản được xem Đơn nguồn (`raw-orders`), như Home.swift. Không có quyền
/// thì chỉ hiện số, không mũi tên (các khối có mũi tên đọc `anMuiTen`). Route khác đi như NavigationLink thường.
struct DonLink<Label: View>: View {
    let value: Route
    @ViewBuilder let label: () -> Label
    @Environment(AuthModel.self) private var auth: AuthModel?
    init(value: Route, @ViewBuilder label: @escaping () -> Label) { self.value = value; self.label = label }
    private var khoa: Bool {
        if case .orders = value { return !(auth?.me?.canView("raw-orders") ?? false) }
        return false
    }
    var body: some View {
        if khoa { label().environment(\.anMuiTen, true) } else { NavigationLink(value: value, label: label) }
    }
}
private struct AnMuiTenKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    /// Bản 27: ô không bấm được (không có quyền xem danh sách đơn): khối ẩn mũi tên.
    var anMuiTen: Bool { get { self[AnMuiTenKey.self] } set { self[AnMuiTenKey.self] = newValue } }
}

/// Bản 26 phần 4 (B5): bấm "Doanh thu công ty" mở trang số theo POS đúng kỳ đang xem (trước đây luôn mở Hôm nay).
struct OverviewTheoKy: View {
    @Environment(AppNav.self) private var nav: AppNav?
    var body: some View { OverviewView(refFirst: true, initialPeriod: nav?.period) }
}

/// Bản 26 phần 4 (B4): tài khoản không được xem danh sách đơn (`raw-orders`) thì không mở, không gọi máy chủ. Không tự nới quyền.
struct DanhSachDonCoQuyen: View {
    let query: OrderQuery
    @Environment(AuthModel.self) private var auth: AuthModel?
    var body: some View {
        if auth?.me?.canView("raw-orders") == true {
            OrderListView(query: query)
        } else {
            ScrollView {
                StateView(empty: "Tài khoản chưa được xem danh sách đơn.").padding(16)
            }
            .navigationTitle(query.title).navigationBarTitleDisplayMode(.inline)
        }
    }
}

struct OrderListView: View {
    @Environment(AppNav.self) private var nav: AppNav?
    let query: OrderQuery
    var filterable = false
    @State private var edited: OrderQuery? = nil
    @State private var showFilter = false
    private var active: OrderQuery { edited ?? query }
    @State private var rows: [API.OrderRow] = []
    @State private var hydratedShipMeta: [String: (carrier: String?, tracking: String?)] = [:]
    @State private var page = 1
    @State private var hasMore = false
    @State private var loading = false
    @State private var error: String?
    /// Chữ trong ô tìm của danh sách. Mở sẵn từ khóa của trang gọi tới ("Xem tất cả" ở ô tìm tab Đơn hàng): giữ từ khóa đó,
    /// không ghi đè bằng ô trống (kế hoạch 1.5).
    @State private var search: String
    /// Danh sách không lọc ngày mà chữ trong ô không phải SĐT hay mã đơn: không gửi (không lọc ngày là máy chủ đọc cả bảng đơn).
    @State private var searchNote: String?
    /// Bản 26 phần 4 (A): dòng tổng "N đơn · M số · tiền" khi trang đầu chưa phải là tất cả.
    @State private var tong: API.OrderTotal.T?
    @AppStorage("thp_hide_money") private var anTien = false
    private func dongTong(_ n: Double, _ t: API.OrderTotal.T) -> String {
        var s = "\(Fmt.int(n)) đơn"
        if let p = t.phones { s += " · \(Fmt.int(p)) số" }
        if let v = t.net { s += " · " + (anTien ? "••• tr ₫" : Fmt.shortMoney(v)) }
        return s
    }

    init(query: OrderQuery, filterable: Bool = false) {
        self.query = query
        self.filterable = filterable
        // Mã đơn ngắn từ ô tìm ("#123" gửi "123"): giữ dấu # để ô của danh sách vẫn hiểu là mã đơn.
        let shortCode = SearchText.code("#" + query.q) == query.q && SearchText.parse(query.q).term == nil
        _search = State(initialValue: shortCode ? "#" + query.q : query.q)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(active.contextLine)
                        .font(.caption.weight(.medium))
                        .foregroundStyle(Palette.muted)
                    if let tong, let n = tong.orders {
                        Text(dongTong(n, tong))
                            .font(.caption.weight(.bold))
                            .foregroundStyle(Palette.ink)
                            .accessibilityLabel("Cả danh sách: \(Fmt.int(n)) đơn")
                    }
                    if let searchNote {
                        Label(searchNote, so: "info.circle")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(Palette.warn)
                    }
                }
                .chuTrenNen()
                .padding(.horizontal, 4)

                if let error, rows.isEmpty {
                    StateView(error: error) { await load(next: false) }
                } else if rows.isEmpty && !loading && searchNote == nil {
                    // Bản 23 (D6): rỗng do bộ lọc thì nút "Bỏ lọc".
                    let dangLoc = edited != nil || !search.isEmpty
                    TrangRong(title: "Không có đơn", icon: "shippingbox", mota: dangLoc ? "Không có đơn nào khớp bộ lọc này." : "Chưa có đơn nào trong phạm vi này.") {
                        if dangLoc {
                            Button("Bỏ lọc") { edited = nil; search = "" }.buttonStyle(NutPhuStyle(full: false))
                        }
                    }
                    .padding(.vertical, 24)
                } else if !rows.isEmpty {
                    LazyVStack(spacing: 0) {
                        ForEach(Array(rows.enumerated()), id: \.element.id) { idx, o in
                            let meta = hydratedShipMeta[o.id]
                            let shownRow = (o.carrierName != nil || (meta == nil && active.carrier.isEmpty))
                                ? o
                                : API.OrderRow(
                                    id: o.id, orderId: o.orderId, posId: o.posId, posName: o.posName,
                                    phone: o.phone, customer: o.customer, createdAt: o.createdAt,
                                    statusCode: o.statusCode, statusName: o.statusName,
                                    marketerName: o.marketerName, sellerName: o.sellerName, closerName: o.closerName,
                                    currentTotal: o.currentTotal, net: o.net, firstConfirmedAt: o.firstConfirmedAt, deliveredAt: o.deliveredAt,
                                    carrierName: o.carrierName ?? meta?.carrier ?? (active.carrier.isEmpty ? nil : active.carrier),
                                    trackingCode: o.trackingCode ?? meta?.tracking
                                )
                            NavigationLink(value: Route.order(o.id)) {
                                HStack(spacing: 8) {
                                    OrderRowView(o: shownRow)
                                    Image(systemName: "chevron.right")
                                        .font(.system(size: 11, weight: .bold))
                                        .foregroundStyle(Palette.muted)
                                }
                                .padding(.horizontal, 14)
                                .padding(.vertical, 8)
                                .contentShape(.rect)
                                .thaoTacDon(shownRow)
                            }
                            .buttonStyle(.bam)
                            .mtGreenRow(index: idx, showTop: false, showBottom: idx < rows.count - 1 || hasMore)
                        }

                        if hasMore {
                            Button { Task { await load(next: true) } } label: {
                                HStack {
                                    Spacer()
                                    if loading {
                                        HStack(spacing: 6) { ProgressView().controlSize(.small); Text("Đang tải thêm…") }
                                            .padding(.horizontal, 14)
                                            .padding(.vertical, 6)
                                    } else {
                                        Text("Tải thêm")
                                            .font(.subheadline.weight(.semibold))
                                            .foregroundStyle(Palette.mtKpiGreen)
                                    }
                                    Spacer()
                                }
                                .frame(minHeight: 44)
                            }
                            .buttonStyle(.bam)
                        }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: MT.rCard, style: .continuous))
                    .cardSurface(radius: MT.rCard)
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 24)
        }
        .overlay(alignment: .top) { if loading && rows.isEmpty && error == nil { Skeleton(height: 320).padding(.horizontal, 16).padding(.top, 120) } }
        .navigationTitle(active.title)
        .navigationBarTitleDisplayMode(.inline).brandNav()
        .toolbar { if filterable { ToolbarItem(placement: .primaryAction) { Button { showFilter = true } label: { Label("Lọc", so: "line.3.horizontal.decrease.circle") } } } }
        #if DEBUG
        // Lượt chụp ảnh (số ảo): MEGATECH_DBG_LOC=don mở tấm Lọc đơn.
        .task {
            guard ProcessInfo.processInfo.environment["MEGATECH_DBG_LOC"] == "don", !DebugLoc.daMo else { return }
            try? await Task.sleep(for: .milliseconds(1500))
            if !DebugLoc.daMo { DebugLoc.daMo = true; showFilter = true }
        }
        #endif
        .sheet(isPresented: $showFilter) { OrderFilterSheet(query: active) { edited = $0 } }
        .searchable(text: $search, prompt: "Mã đơn, SĐT, tên khách")
        .onSubmit(of: .search) { Task { await load(next: false) } }
        .onChange(of: search) { _, v in if v.isEmpty { Task { await load(next: false) } } }
        .refreshable { await load(next: false) }
        .task(id: active) { await load(next: false) }
        #if DEBUG
        .onAppear { DebugTour.listOpened(query, note: false) }
        #endif
    }

    @MainActor private func load(next: Bool) async {
        var q = active
        let input = SearchText.parse(search)
        // Danh sách không lọc ngày (mở từ ô tìm SĐT, mã đơn): chỉ gửi khi ô có SĐT, hoặc mã đơn khi máy chủ đã tra mã theo khóa chính
        // (SearchText.codesByKey). Ô trống, tên khách hay mã đơn (máy chủ chưa tra theo khóa chính) mà không lọc ngày là máy chủ đọc
        // cả bảng đơn (kế hoạch 1.5), nên không gửi.
        let datelessOK = input.term.map({ $0.kind == .phone || ($0.kind == .code && SearchText.codesByKey) }) ?? false
        if !q.hasDates, !datelessOK {
            rows = []; hasMore = false; error = nil
            searchNote = SearchText.codesByKey
                ? "Danh sách này không lọc ngày: chỉ tìm được SĐT đủ 9–11 số hoặc mã đơn."
                : "Danh sách này không lọc ngày: chỉ tìm được SĐT đủ 9–11 số."
            return
        }
        searchNote = nil
        // SĐT chuẩn hóa về 0…, mã đơn bỏ "#", chữ khác bỏ "%" và "_".
        q.q = input.term?.value ?? SearchText.clean(search)
        // Bản 26 phần 4 (B3): đang chọn team con ở bảng Nhân sự thì danh sách lọc theo team đó.
        if q.hrTeam == nil, let u = HrUnit.applies(nav?.hrUnit, to: q.team) { q.hrTeam = u.id }
        loading = true; defer { loading = false }
        let p = next ? page + 1 : 1
        let trace: SearchTrace? = q.q.isEmpty ? nil : SearchTrace("danh-sach", kind: input.term?.kind)
        do {
            let r = try await API.orders(q, page: p)
            rows = next ? rows + r.orders : r.orders
            page = r.page; hasMore = r.hasMore; error = nil
            if !next {
                tong = nil
                if q.dem != nil && r.hasMore { tong = await API.orderTotal(q) }
            }
            trace?.end(r.orders.isEmpty ? .empty : .found)
            Task { await hydrateMissingShipMeta(for: r.orders) }
        } catch {
            // Bị hủy (đổi bộ lọc, rời trang): không báo lỗi.
            if let text = q.q.isEmpty ? LoadError.text(error) : SearchError.text(error) { self.error = text; trace?.end(.failed) }
            else { trace?.end(.cancelled) }
        }
    }

    /// Khi kết nối web hiện tại chưa trả sẵn `carrier`/`trackingCode` ở danh sách đơn, tự đọc nhẹ từ chi tiết đơn cho các đơn đã gửi để luôn hiện ĐVVC + mã vận đơn (S3b.2).
    @MainActor private func hydrateMissingShipMeta(for batch: [API.OrderRow]) async {
        let candidates = batch.filter { o in
            o.carrierName == nil && o.trackingCode == nil && hydratedShipMeta[o.id] == nil && [2, 3, 16, 4, 15, 5].contains(o.statusCode ?? -1)
        }.prefix(10)
        for o in candidates {
            guard !Task.isCancelled else { return }
            if let d = try? await API.orderDetail(id: o.id) {
                hydratedShipMeta[o.id] = (d.carrierName, d.trackingCode)
            }
        }
    }
}

private func sanitizedPhoneURL(scheme: String, _ raw: String) -> URL? {
    let cleaned = raw.filter { $0.isASCII && ($0.isNumber || $0 == "+") }
    guard cleaned.count >= 6 else { return nil }
    return URL(string: "\(scheme):\(cleaned)")
}

private enum OrderAuditTime {
    static func parse(_ raw: String?) -> Date? {
        guard let raw = raw?.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty else { return nil }
        return Fmt.parseISO(raw)
    }

    static func time(_ raw: String?) -> String {
        let base = Fmt.time(raw)
        if !base.isEmpty { return base }
        guard let d = parse(raw) else { return "" }
        return "\(Fmt.hm(d)) \(Fmt.dm(VNDate.string(d)))"
    }

    static func dateTime(_ raw: String?) -> String {
        let base = Fmt.dateTime(raw)
        if base != "—" { return base }
        guard let d = parse(raw) else { return "—" }
        return "\(Fmt.hm(d)) \(Fmt.day(VNDate.string(d)))"
    }

    static func confirmLag(createdAt: String?, confirmedAt: String?) -> String? {
        guard let c1 = parse(createdAt), let c2 = parse(confirmedAt) else { return nil }
        let diff = c2.timeIntervalSince(c1)
        guard diff > 0, diff < 86400 * 3 else { return nil }
        let mins = max(1, Int(diff / 60))
        return mins < 60 ? "\(mins)p" : "\(mins / 60)h\(mins % 60)p"
    }
}

struct OrderRowView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let o: API.OrderRow

    private var customerLine: String {
        let masked = o.phone.map { Fmt.maskedPhone($0) }
        let joined = [o.customer, masked]
            .compactMap { $0?.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
            .joined(separator: " · ")
        return joined.isEmpty ? "Khách lẻ" : joined
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack(alignment: .firstTextBaseline) {
                Text("#\(o.orderId)").font(.subheadline.weight(.semibold)).monospacedDigit()
                StatusChip(name: o.statusName, code: o.statusCode)
                Spacer()
                Text(hideMoney ? "••• tr ₫" : Fmt.shortMoney(o.net ?? o.currentTotal ?? 0))
                    .mtFont(.cardMetric).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
            }
            Text(customerLine).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            if (o.carrierName != nil && !(o.carrierName ?? "").isEmpty) || (o.trackingCode != nil && !(o.trackingCode ?? "").isEmpty) {
                HStack(spacing: 6) {
                    CarrierBadge(rawName: o.carrierName, showFullName: true, compact: true)
                    if let code = o.trackingCode, !code.isEmpty {
                        TrackingCopyBadge(code: code, compact: true)
                    }
                    Spacer(minLength: 0)
                }
            }
            HStack(spacing: 6) {
                PosLabel(id: o.posId, name: o.posName, size: 14)
                if let s = o.sellerName { Text("·"); Text(s).lineLimit(1) }
                Spacer()
                Text(Fmt.time(o.firstConfirmedAt ?? o.createdAt)).monospacedDigit()
            }.font(.caption2).foregroundStyle(.tertiary)
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }
}

struct StatusChip: View {
    let name: String; let code: Int?
    static func tint(code: Int?) -> Color {
        switch code ?? -1 {
        case 3, 16: return Palette.stDel
        case 2: return Palette.stShip
        case 4, 5, 15: return Palette.stRet
        case 6, 7: return Palette.stCan
        case 0, 17: return Palette.stNew
        default: return Palette.stConf
        }
    }
    static func bg(code: Int?) -> Color {
        switch code ?? -1 {
        case 3, 16: return Palette.stDelBg
        case 2: return Palette.stShipBg
        case 4, 5, 15: return Palette.stRetBg
        case 6, 7: return Palette.stCanBg
        case 0, 17: return Palette.stNewBg
        default: return Palette.stConfBg
        }
    }
    var body: some View { StatusPill(name: name, code: code) }
}

struct StatusPill: View {
    let name: String
    let code: Int?
    var body: some View {
        Text(name).font(.caption.weight(.bold)).foregroundStyle(StatusChip.tint(code: code))
            .padding(.horizontal, 8).padding(.vertical, 4)
            .background(StatusChip.tint(code: code).opacity(0.16), in: .capsule)
    }
}
/// Đích điều hướng dùng chung: một đơn, một khách, một danh sách đơn. Lưu được để mở lại (Codable, NavMemory.swift), trừ trang
/// một đơn, một khách, một nhân sự (Route.restorable).
enum Route: Hashable {
    case order(String)
    case customer(posId: String, phone: String)
    case customerRef(ref: String, posId: String, maskedPhone: String, fromChat: Bool, initialTab: String = "overview")
    /// Hồ sơ khách mở sẵn một từ khóa tìm (tên khách, từ "Tìm trong Hồ sơ khách" ở ô tìm tab Đơn hàng). Không lưu để mở lại.
    case customerSearch(String)
    case orders(OrderQuery)
    case staffOrders(StaffOrderQuery)
    case staffDetail(StaffDetailQuery)
    /// S7: Danh sách cuộc gọi của 1 nhân viên CSKH ("Cuộc gọi của <mã NV>").
    case staffCalls(StaffCallHistoryQuery)
    case web(WebPage)
    case calls(team: String)
    /// Việc 9 (01/01/2027): danh sách cuộc gọi mở từ khối "Cuộc gọi hôm nay": đúng kỳ của khối, không đổi kỳ chung của tab. Không lưu để mở lại.
    case callsKy(team: String, ky: Period)
    case compare(team: String)
    case overview
    /// Tổng quan POS với khối "Số tham chiếu Pancake" lên đầu (chạm số Doanh thu hôm nay ở Trang chủ).
    case overviewRef
    case overviewPos(String)
    case alerts
    /// Trang Thông báo cuộn tới khối "Đồng bộ Pancake" (chạm ô trạng thái đồng bộ ở thanh đầu).
    case alertsSync
    case page(String)
    /// Web vệ tinh (id theo /api/app/modules, ví dụ "hr") và hồ sơ một nhân sự trong phần Nhân sự.
    case satellite(String)
    case hrPerson(String)
    /// Chi tiết một bộ phận.
    case dept(CompanyDept, period: Period? = nil, pos: String = "", product: String = "all", page: String = "")
    /// Phòng Nhân sự mở sẵn một trang con (overview, list, org, approvals, recruit).
    case hr(String)
    /// Trang Cá nhân Pha 1 (E1 / E3.5).
    case profile
    /// Trang riêng 1 đơn vị vận chuyển (S3b.1).
    case carrierDetail(CarrierDetailQuery)
    /// Danh bạ 5 phòng ban.
    case deptsList
    /// Build 21 (C6): trang mở từ một ô, một dòng của thẻ báo cáo (đường dẫn app://… có ngày và POS riêng). Không lưu để mở lại.
    case baoCao(den: String, title: String)
    /// Bản 31: trang riêng một marketer, một team MKT, một team Sale / CSKH. Không lưu để mở lại.
    case xem(XemQuery)
}

extension View {
    /// Gắn vào NavigationStack để mọi màn con mở được đơn / khách / danh sách.
    func appRoutes() -> some View {
        navigationDestination(for: Route.self) { r in
            switch r {
            case .order(let id): OrderDetailView(id: id)
            case .customer(let posId, let phone): CustomerDetailView(posId: posId, phone: phone)
            case .customerRef(let ref, let posId, let maskedPhone, let fromChat, let initialTab):
                CustomerDetailView(posId: posId, phone: maskedPhone, ref: ref, fromChat: fromChat, initialTab: initialTab)
            case .customerSearch(let term): CustomerSearchView(initial: term)
            case .orders(let q): DanhSachDonCoQuyen(query: q)
            case .staffOrders(let q): StaffOrdersView(query: q)
            case .staffDetail(let q): StaffDetailView(query: q)
            case .staffCalls(let q): StaffCallHistoryView(query: q)
            case .web(let p): PageDestination(p: p)
            case .overview: OverviewView().hrNotice(dept: "Tất cả")
            case .overviewRef: OverviewTheoKy().hrNotice(dept: "Tất cả")
            case .overviewPos(let id): OverviewView(initialPos: id).hrNotice(dept: "Tất cả")
            case .alerts: AlertsPage().hrNotice(dept: "Tất cả")
            case .alertsSync: AlertsPage(focusSync: true).hrNotice(dept: "Tất cả")
            case .page(let id):
                if id == "profile" { ProfileView() }
                else { PageDestination(p: ALL_PAGES.first { $0.id == id } ?? WebPage(id: id, title: id, icon: "square", path: "/?view=\(id)")) }
            case .calls(let t): CallsView(team: t).hrNotice(dept: t == "sale" ? "Sale" : t == "cskh" ? "CSKH" : "Tất cả")
            case .callsKy(let t, let ky): CallsView(team: t, ky: ky).hrNotice(dept: t == "sale" ? "Sale" : t == "cskh" ? "CSKH" : "Tất cả")
            case .compare(let t): CompareView(team: t)
            case .satellite(let id): SatelliteDestination(id: id)
            case .hrPerson(let id): PersonView(id: id)
            case .dept(let d, let period, let pos, let product, let page): DeptDestination(dept: d, period: period, pos: pos, product: product, page: page)
            case .hr(let page): HRHome(initial: page)
            case .profile: ProfileView()
            case .carrierDetail(let q): CarrierDetailView(query: q)
            case .deptsList: DeptsPushedView()
            case .baoCao(let den, let title): BaoCaoDestination(den: den, title: title)
            case .xem(let q): XemTrang(q: q)
            }
        }
    }
}

// MARK: Hồ sơ đơn (E1 + C3 + E2.6)

/// Q8 #6 (17/12/2026): Một nguồn nhãn kết quả cuộc gọi duy nhất toàn app; nếu nội dung ghi chú là máy bận / không nghe thì không bao giờ gắn nhầm "Nghe máy".
func resolvedCallOutcomeBadge(outcome: String?, content: String? = nil) -> (text: String, tone: Tone) {
    let raw = (outcome ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    let noteLow = (content ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    if raw == "may_ban" || ((raw.isEmpty || raw == "nghe") && (noteLow.hasPrefix("máy bận") || noteLow.contains("máy bận,"))) {
        return ("Máy bận", .orange)
    }
    if (raw.isEmpty || raw == "nghe") && (noteLow == "knm" || noteLow.hasPrefix("không nghe máy")) {
        return ("Không nghe", .orange)
    }
    switch raw {
    case "nghe": return ("Nghe máy", .green)
    case "chot_don": return ("Nghe máy · Chốt đơn", .green)
    case "khong_nghe":
        return noteLow.hasPrefix("máy bận") ? ("Máy bận", .orange) : ("Không nghe", .orange)
    case "thue_bao": return ("Thuê bao", .red)
    case "sai_so": return ("Sai số", .red)
    case "hen_goi_lai": return ("Hẹn gọi lại", .blue)
    case "tu_choi": return ("Từ chối", .red)
    default: return (raw.isEmpty ? "Ghi chú" : (outcome ?? raw), .gray)
    }
}

struct OrderDetailView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let id: String
    @State private var d: API.OrderDetail?
    @State private var error: String?
    @State private var forbidden = false
    @State private var dialing = false
    @State private var dialError: String?
    @State private var showSendToChat = false
    @State private var copiedTracking = false

    private func money(_ v: Double) -> String { hideMoney ? "•••" : Fmt.shortVnd(v) }

    private static func friendlySubStatus(_ raw: String?) -> String? {
        guard let s = raw?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty, s != "0" else { return nil }
        switch s {
        case "1": return "Đã gọi khách"
        case "2": return "Hẹn gọi lại xác nhận"
        case "3": return "Đã đóng gói"
        case "4": return "Chờ hãng lấy hàng"
        case "5": return "Đang phát lại"
        default:
            if Int(s) != nil { return nil }
            if s.lowercased().hasPrefix("tt phụ") { return nil }
            return s
        }
    }

    private func responseLagText(_ d: API.OrderDetail) -> String? {
        if let mins = d.responseMinutes, mins >= 0 {
            return mins < 60 ? "\(mins) phút" : "\(mins / 60) giờ \(mins % 60) phút"
        }
        return OrderAuditTime.confirmLag(createdAt: d.createdAt, confirmedAt: d.firstConfirmedAt)
    }

    @ViewBuilder private func confirmationAuditSection(_ d: API.OrderDetail) -> some View {
        let closer = d.closerName?.trimmingCharacters(in: .whitespacesAndNewlines)
        let hasCloser = (closer?.isEmpty == false)
        let confAt = d.firstConfirmedAt?.trimmingCharacters(in: .whitespacesAndNewlines)
        let hasConfAt = (confAt?.isEmpty == false)
        let isConfirmed = hasCloser || hasConfAt
        let lag = responseLagText(d)
        let creator = [d.creatorName, d.sellerName]
            .compactMap { $0?.trimmingCharacters(in: .whitespacesAndNewlines) }
            .first { !$0.isEmpty } ?? "Chưa gắn NV"

        Section {
            if isConfirmed {
                HStack(spacing: 10) {
                    IconSquare("checkmark.seal.fill", tint: MTSignalTier.strong.color, size: 36)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Người gọi xác nhận")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        Text(hasCloser ? closer! : "Đã xác nhận")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(Palette.ink)
                    }
                    Spacer(minLength: 6)
                    MTSignalPill(tier: .strong, text: lag.map { "Phản hồi \($0)" } ?? "Đã XN", showTierName: false)
                }
                row("Thời gian phản hồi", lag ?? "—", bold: true)
            } else {
                HStack(spacing: 10) {
                    IconSquare("clock.badge.exclamationmark", tint: MTSignalTier.fair.color, size: 36)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Trạng thái xác nhận")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        Text("Đang chờ gọi xác nhận")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(MTSignalTier.fair.color)
                    }
                    Spacer(minLength: 6)
                    MTSignalPill(tier: .fair, text: "Chờ XN", showTierName: false)
                }
            }
            row("Người lên đơn", creator)
            if let s = d.sellerName?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty, s != creator {
                row("Người bán", s)
            }
            if let mk = d.marketerName?.trimmingCharacters(in: .whitespacesAndNewlines), !mk.isEmpty {
                row("Marketer", mk)
            }
            if let care = d.careName?.trimmingCharacters(in: .whitespacesAndNewlines), !care.isEmpty {
                row("CSKH phụ trách", care)
            }
            row("POS", d.posName)
            if let src = d.source?.trimmingCharacters(in: .whitespacesAndNewlines), !src.isEmpty {
                row("Nguồn đơn", src)
            }
        } header: { MucDau("Phản hồi & phụ trách đơn") }
    }

    var body: some View {
        List {
            if forbidden {
                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 10) {
                            Ico("lock.shield.fill")
                                .font(.system(size: 24, weight: .bold))
                                .foregroundStyle(Color.warn)
                            Text("Không có quyền xem đơn hàng này")
                                .font(.headline)
                                .foregroundStyle(Palette.ink)
                        }
                        Text(error ?? "Máy chủ đã chặn truy cập theo bảng phân quyền 5 cấp (POS · bộ phận · team · người phụ trách).")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 8)
                }
            } else if let error {
                Label(error, so: "wifi.exclamationmark").foregroundStyle(Color.bad)
            }
            if let d {
                let shownPhone = d.maskedPhone ?? Fmt.maskedPhone(d.phone)
                Section {
                    HStack {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("#\(d.orderId)").font(MT.screenTitle).monospacedDigit()
                            PosLabel(id: d.posId, name: d.posName, size: 18, short: false).font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        VStack(alignment: .trailing, spacing: 4) {
                            StatusPill(name: d.statusName, code: d.statusCode)
                            if let subLabel = Self.friendlySubStatus(d.subStatus) {
                                Text(subLabel).font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    }

                    if d.carrierName != nil || (d.trackingCode?.isEmpty == false) {
                        HStack(spacing: 8) {
                            CarrierBadge(rawName: d.carrierName, showFullName: true, compact: false)
                            Spacer(minLength: 4)
                            if let code = d.trackingCode, !code.isEmpty {
                                TrackingCopyBadge(code: code, compact: false)
                            }
                        }
                    }

                    if let ref = d.phoneRef, !ref.isEmpty {
                        NavigationLink(value: Route.customerRef(ref: ref, posId: d.posId, maskedPhone: shownPhone, fromChat: false)) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(d.customer ?? "Khách hàng").font(.subheadline.weight(.semibold))
                                Text("\(shownPhone) · xem hồ sơ khách").font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    } else if let rawPhone = d.phone, !rawPhone.isEmpty {
                        NavigationLink(value: Route.customer(posId: d.posId, phone: rawPhone)) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(d.customer ?? "Khách hàng").font(.subheadline.weight(.semibold))
                                Text("\(shownPhone) · xem hồ sơ khách").font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    } else {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(d.customer ?? "Khách lẻ").font(.subheadline.weight(.semibold))
                            if !shownPhone.isEmpty { Text(shownPhone).font(.caption).foregroundStyle(.secondary) }
                        }
                    }

                    let canDial = d.canDial ?? true
                    let holderLabel = d.holderCode ?? d.holderName ?? "NV khác"
                    VStack(alignment: .leading, spacing: 6) {
                        HStack(spacing: 10) {
                            if !shownPhone.isEmpty {
                                Button {
                                    guard canDial else { return }
                                    Task { await dialCustomer(d) }
                                } label: {
                                    HStack(spacing: 6) {
                                        Ico(canDial ? "phone.fill" : "phone.down.fill")
                                        Text(dialing ? "Đang gọi…" : "Gọi \(shownPhone)")
                                            .lineLimit(1)
                                            .minimumScaleFactor(0.8)
                                    }
                                    .font(.subheadline.weight(.bold))
                                    .foregroundStyle(canDial ? Color.white : Palette.muted)
                                    .frame(maxWidth: .infinity, minHeight: 40)
                                    .background(
                                        canDial ? Palette.good : Palette.mtRowStripe,
                                        in: .rect(cornerRadius: 14)
                                    )
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 14)
                                            .strokeBorder(canDial ? Color.clear : Palette.line, lineWidth: 1)
                                    )
                                    .opacity(canDial ? 1.0 : 0.62)
                                }
                                .buttonStyle(.bam)
                                .disabled(dialing || !canDial)
                            }
                            Button {
                                showSendToChat = true
                            } label: {
                                HStack(spacing: 6) {
                                    Ico("paperplane.fill")
                                    Text("Gửi vào chat")
                                        .lineLimit(1)
                                }
                                .font(.subheadline.weight(.bold))
                                .foregroundStyle(Palette.accent)
                                .frame(maxWidth: .infinity, minHeight: 40)
                                .background(Color.brandSoft, in: .rect(cornerRadius: 14))
                            }
                            .buttonStyle(.bam)
                        }

                        if !shownPhone.isEmpty && !canDial {
                            Label("Khách do \(holderLabel) đang cầm", so: "lock.fill")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(Palette.muted)
                        } else if canDial, d.grantedUntil != nil {
                            Label("Đang được cấp quyền gọi tạm thời", so: "checkmark.shield.fill")
                                .font(.caption.weight(.medium))
                                .foregroundStyle(Palette.good)
                        }

                        if d.goiCapQuyenEnabled == true {
                            CallDelegationActionBar(
                                posId: d.posId,
                                customerRef: d.phoneRef,
                                orderPk: d.id,
                                customerName: d.customer ?? "Khách hàng",
                                maskedPhone: shownPhone,
                                canManage: d.canManageCallGrant == true,
                                onChanged: { await loadDetail() }
                            )
                        }
                    }
                    .padding(.vertical, 2)

                    if let dialError {
                        Text(dialError).font(.caption).foregroundStyle(Color.bad)
                    }
                }

                if !d.items.isEmpty {
                    Section {
                        ForEach(Array(d.items.enumerated()), id: \.offset) { _, i in
                            HStack(alignment: .firstTextBaseline) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(i.name ?? "—").font(.subheadline.weight(.medium))
                                    HStack(spacing: 4) {
                                        Text("SL \(Fmt.int(i.quantity ?? 0)) × \(money(i.price ?? 0))")
                                        if let disc = i.discount, disc > 0 {
                                            Text("· giảm \(money(disc))").foregroundStyle(Color.warn)
                                        }
                                        if i.bonus == true {
                                            Text("· quà tặng").foregroundStyle(Palette.good)
                                        }
                                    }
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                }
                                Spacer()
                                Text(money(i.total ?? 0)).font(.subheadline.weight(.semibold)).monospacedDigit()
                            }
                        }
                    } header: { MucDau("Sản phẩm · \(d.items.count) món") }
                }

                Section {
                    HStack {
                        Text("Tổng thanh toán (sau giảm)")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.secondary)
                        Spacer()
                        CompactMoneyText(amount: d.net ?? 0, withCurrency: true)
                            .font(.headline.weight(.heavy))
                            .foregroundStyle(Palette.ink)
                    }
                    row("Tiền hàng (trước giảm)", money(d.gross ?? 0))
                    row("Giảm giá / chiết khấu", hideMoney ? "−•••" : ((d.discount ?? 0) > 0 ? "−" + Fmt.shortVnd(d.discount ?? 0) : "0 đ"))
                    row("Phí vận chuyển (ship)", money(d.shippingFee ?? 0))
                    row("Tổng thực thu (Doanh thu)", money(d.net ?? 0), bold: true)
                    if let c = d.cod, c > 0 { row("Tiền thu hộ (COD)", money(c)) }
                } header: { MucDau("Chi tiết tiền đơn hàng") }

                confirmationAuditSection(d)

                Section {
                    row("1. Tạo đơn", OrderAuditTime.dateTime(d.createdAt))
                    if let a = d.sellerAssignedAt { row("   Chia người bán", OrderAuditTime.dateTime(a)) }
                    row("2. Xác nhận đơn", d.firstConfirmedAt != nil ? OrderAuditTime.dateTime(d.firstConfirmedAt) : "Chưa xác nhận", bold: d.firstConfirmedAt != nil)
                    if let sent = d.firstSentAt { row("3. Giao ĐVVC", OrderAuditTime.dateTime(sent)) }
                    row("4. Giao thành công", d.deliveredAt != nil ? OrderAuditTime.dateTime(d.deliveredAt) : "—")
                    if let a = d.returnedAt { row("Hoàn hàng", OrderAuditTime.dateTime(a), bold: true) }
                    if let a = d.cancelledAt { row("Huỷ đơn", OrderAuditTime.dateTime(a), bold: true) }
                } header: { MucDau("Mốc thời gian từng bước") }

                Section {
                    HStack {
                        Text("Đơn vị vận chuyển").foregroundStyle(.secondary)
                        Spacer()
                        if let carrier = d.carrierName, !carrier.isEmpty {
                            HStack(spacing: 6) {
                                CarrierBadge(rawName: carrier, showFullName: false, compact: false)
                                Text(ShippingCarrier.from(carrier) == .other ? carrier : ShippingCarrier.from(carrier).fullName)
                                    .fontWeight(.semibold)
                                    .foregroundStyle(Palette.ink)
                            }
                        } else {
                            Text("Chưa giao ĐVVC")
                                .foregroundStyle(.secondary)
                        }
                    }
                    .font(.subheadline)

                    if let code = d.trackingCode, !code.isEmpty {
                        HStack {
                            Text("Mã vận đơn").foregroundStyle(.secondary)
                            Spacer()
                            TrackingCopyBadge(code: code, compact: false)
                        }
                        .font(.subheadline)
                    } else {
                        row("Mã vận đơn", "Chưa cấp mã vận đơn")
                    }
                    if let link = d.trackingLink.flatMap(URL.init) {
                        Link(destination: link) { Label("Tra cứu hành trình vận đơn", so: "shippingbox.and.arrow.backward") }
                    }
                    if let w = d.warehouse, !w.isEmpty { row("Kho xuất", w) }
                    // Bản 26 F14: thiếu địa chỉ vẫn hiện người nhận và tỉnh.
                    let diaChi = [d.receiver, d.address, d.province].compactMap { $0 }.filter { !$0.isEmpty }
                    if !diaChi.isEmpty { row((d.address ?? "").isEmpty ? "Nơi nhận" : "Địa chỉ nhận", diaChi.joined(separator: " · ")) }
                    if let r = d.returnedReason, !r.isEmpty { row("Lý do hoàn", r, bold: true) }
                    if let n = d.note, !n.isEmpty {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Ghi chú đơn").font(.caption).foregroundStyle(.secondary)
                            Text(n).font(.subheadline).foregroundStyle(Palette.ink)
                        }
                    } else {
                        row("Ghi chú đơn", "Không có ghi chú")
                    }
                } header: { MucDau("Vận đơn & ghi chú") }

                Section {
                    let calls = LocalCallLedger.mergedCustomerCallLogs(
                        serverCalls: d.calls,
                        customerRef: d.phoneRef,
                        posId: d.posId,
                        maskedPhone: d.maskedPhone ?? d.phone
                    )
                    if calls.isEmpty {
                        Text("Chưa có nhật ký cuộc gọi CSKH gắn với đơn này.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(calls) { c in
                            let badge = resolvedCallOutcomeBadge(outcome: c.outcome, content: c.content)
                            VStack(alignment: .leading, spacing: 4) {
                                HStack(spacing: 6) {
                                    Tag(text: badge.text, tone: badge.tone)
                                    Tag(text: (c.kenh == "zalo") ? "Zalo" : "Sim", tone: .gray)
                                    Spacer()
                                    Text(OrderAuditTime.dateTime(c.created_at))
                                        .font(.caption)
                                        .monospacedDigit()
                                        .foregroundStyle(.secondary)
                                }
                                if let content = c.content, !content.isEmpty {
                                    Text(content).font(.subheadline).foregroundStyle(Palette.ink)
                                }
                            }
                            .padding(.vertical, 2)
                        }
                    }
                } header: { MucDau("Cuộc gọi liên quan (CSKH)") }

                if !d.history.isEmpty {
                    Section {
                        ForEach(Array(d.history.enumerated()), id: \.offset) { _, h in
                            VStack(alignment: .leading, spacing: 2) {
                                Text("\(h.fromName ?? "—") → \(h.toName ?? "—")").font(.subheadline)
                                Text("\(h.by ?? "Hệ thống") · \(OrderAuditTime.dateTime(h.at))").font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    } header: { MucDau("Lịch sử chuyển trạng thái") }
                }
                if let u = d.pancakeUrl.flatMap(URL.init) { Section { Link(destination: u) { Label("Mở trên Pancake POS", so: "arrow.up.right.square") } } }
            } else if error == nil && !forbidden { Skeleton(height: 260).listRowBackground(Color.clear) }
        }
        .navigationTitle("Chi tiết đơn hàng")
        .scrollContentBackground(.hidden)
        .listRowBackground(Palette.mtSurfaceCard)
        .navigationBarTitleDisplayMode(.inline).brandNav()
        .toolbar {
            if d != nil {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showSendToChat = true
                    } label: {
                        Ico("paperplane.fill")
                    }
                    .accessibilityLabel("Gửi đơn vào chat")
                }
            }
        }
        .sheet(isPresented: $showSendToChat) {
            if let d {
                SendOrderToChatSheet(orderDetail: d)
            }
        }
        .task { await loadDetail() }
    }

    @MainActor private func loadDetail() async {
        do {
            d = try await API.orderDetail(id: id)
            error = nil
            forbidden = false
        } catch let e as API.APIError where e.status == 403 {
            forbidden = true
            error = e.message
        } catch {
            self.error = LoadError.text(error) ?? error.localizedDescription
        }
    }

    @MainActor private func dialCustomer(_ detail: API.OrderDetail) async {
        dialing = true
        dialError = nil
        defer { dialing = false }
        do {
            let full = try await API.appOrderDetail(id: id, dial: true)
            let target = full.dialPhone ?? detail.dialPhone ?? detail.phone ?? ""
            guard !target.contains("•"), let url = sanitizedPhoneURL(scheme: "tel", target) else {
                dialError = "Không lấy được số điện thoại đầy đủ để quay số."
                return
            }
            await UIApplication.shared.open(url)
        } catch {
            dialError = error.localizedDescription
        }
    }

    private func row(_ k: String, _ v: String, bold: Bool = false) -> some View {
        HStack(alignment: .firstTextBaseline) { Text(k).foregroundStyle(.secondary); Spacer(); Text(v).multilineTextAlignment(.trailing).fontWeight(bold ? .semibold : .regular).monospacedDigit() }.font(.subheadline)
    }
}

// MARK: Hồ sơ khách (ảnh 5.1 + kết nối Phần A call_logs & Z15)

struct CustomerDetailView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    @Environment(AppNav.self) private var nav: AppNav?
    let posId: String; let phone: String
    var ref: String? = nil
    var fromChat: Bool = false
    /// Mục mở sẵn: "orders" (Đơn hàng), "calls" (Cuộc gọi), "notes" (Ghi chú); tên cũ history/care/overview vẫn nhận.
    var initialTab: String = "orders"
    @State private var d: API.CustomerDetail?
    @State private var error: String?
    @State private var forbidden = false
    @State private var serverOutdated = false
    @State private var dialing = false
    @State private var dialError: String?
    @State private var tab = "orders"
    @State private var localCallTick = 0
    /// Đã cuộn qua hàng nút nhanh: hiện thanh "Nhắn, Gọi khách" ở đáy.
    @State private var quaNut = false
    @State private var guiThe = false
    @State private var ghiChu: CallLoggerLaunchContext?
    @State private var baoGui: String?
    /// Voucher điện tử (02/01/2027): nút "Tạo voucher" khi máy chủ có và cho tạo.
    @State private var vdt = VdtStore.shared
    @State private var taoVdt = false

    private static func tabMoi(_ t: String) -> String {
        switch t { case "care", "calls": return "calls"; case "notes": return "notes"; default: return "orders" }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                ChildHeader(title: "Hồ sơ khách", parent: "Khách hàng", eye: false)
                if serverOutdated {
                    Panel {
                        VStack(alignment: .leading, spacing: 10) {
                            HStack(spacing: 10) {
                                Ico("arrow.triangle.2.circlepath.icloud.fill")
                                    .font(.title3)
                                    .foregroundStyle(Palette.accent)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text("Máy chủ chưa cập nhật").mtFont(.cardHeader).foregroundStyle(Color.ink)
                                    Text("Đường mở hồ sơ khách trên ứng dụng chưa được cập nhật trên máy chủ web hiện tại. Vui lòng thử lại sau khi máy chủ cập nhật.")
                                        .mtFont(.caption)
                                        .foregroundStyle(Color.inkSoft)
                                        .fixedSize(horizontal: false, vertical: true)
                                }
                            }
                            Button {
                                Task { await reloadCustomer() }
                            } label: {
                                Label("Thử lại", so: "arrow.clockwise")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 14)
                                    .padding(.vertical, 8)
                                    .background(Palette.mtKpiGreen, in: Capsule())
                            }
                            .buttonStyle(.bam)
                        }
                    }
                } else if forbidden {
                    Panel {
                        HStack(spacing: 10) {
                            Ico("lock.shield.fill").font(.title3).foregroundStyle(Color.warn)
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Không có quyền xem hồ sơ khách này").mtFont(.cardHeader).foregroundStyle(Color.ink)
                                Text(error ?? "Bạn không có quyền xem khách ngoài phạm vi POS hoặc team được giao.").mtFont(.caption).foregroundStyle(Color.inkSoft)
                            }
                        }
                    }
                } else if let error {
                    StateView(error: error) { await reloadCustomer() }
                }
                if let d {
                    let name = d.stats?.name ?? d.orders.first.map { _ in "Khách hàng" } ?? "Khách hàng"
                    let shownPhone = Fmt.maskedPhone(d.maskedPhone ?? d.phone ?? phone)
                    let canDial = d.canDial ?? true
                    let holderLabel = d.holderCode ?? d.holderName ?? "NV khác"
                    let deliveredOrders = d.orders.filter { [3, 16].contains($0.statusCode ?? -1) }
                    let deliveredCount: Double = !d.orders.isEmpty ? Double(deliveredOrders.count) : (d.stats?.successOrders ?? 0)
                    let deliveredNet: Double = !d.orders.isEmpty
                        ? deliveredOrders.reduce(0.0) { $0 + $1.net }
                        : ((d.stats?.successOrders ?? 0) > 0 ? (d.stats?.successNet ?? 0) : 0)
                    let deliveredAvg: Double = deliveredCount > 0 ? (deliveredNet / deliveredCount) : 0
                    let tag = deliveredCount >= 3 ? "Thân thiết" : deliveredCount > 0 ? "Đã mua hàng" : "Chưa mua"

                    // 1. Thẻ xanh: tên, số che, nhãn, Tổng chi tiêu; dải: số lần mua, trung bình mỗi lần.
                    VStack(alignment: .leading, spacing: 10) {
                        HStack(alignment: .top, spacing: 12) {
                            Text(Fmt.initials(name)).coChu(20, .bold).foregroundStyle(.white)
                                .frame(width: 56, height: 56).background(.white.opacity(0.18), in: .circle)
                                .accessibilityHidden(true)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(name).coChu(20, .bold).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.8)
                                if !shownPhone.isEmpty {
                                    Text(shownPhone).coChu(14).monospacedDigit().foregroundStyle(.white.opacity(0.86))
                                }
                            }
                            Spacer(minLength: 4)
                            TheXanhTag(text: tag)
                        }
                        TheXanhNhan(text: "Tổng chi tiêu").padding(.top, 4)
                        TheXanhSo(value: Fmt.shortMoney(deliveredNet), size: 40)
                        TheXanhChan(items: [
                            TheXanhO(icon: "cart", text: "\(Fmt.int(deliveredCount)) lần mua"),
                            TheXanhO(icon: "wallet.pass.fill", text: "Trung bình \(hideMoney ? "•••" : Fmt.shortMoney(deliveredAvg))",
                                     label: "Trung bình mỗi lần mua \(hideMoney ? "ẩn" : Fmt.shortMoney(deliveredAvg))")
                        ])
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .theXanh()

                    // 2. Hàng nút nhanh. Gọi là nút chính (khoá khi khách do người khác cầm).
                    VStack(alignment: .leading, spacing: 10) {
                        HStack(spacing: 4) {
                            if !shownPhone.isEmpty {
                                NutNhanh(title: dialing ? "Đang gọi…" : "Gọi", icon: canDial ? "phone.fill" : "phone.down.fill", chinh: canDial) {
                                    guard canDial, !dialing else { return }
                                    Task { await dialCustomer(d) }
                                }
                                .disabled(dialing || !canDial).opacity(canDial ? 1 : 0.55)
                            }
                            NutNhanh(title: "Gửi vào chat", icon: "arrowshape.turn.up.right.fill") { guiThe = true }
                                .accessibilityHint("Gửi thẻ khách vào tin nhắn nội bộ, không nhắn tới khách")
                            NutNhanh(title: "Ghi cuộc gọi", icon: "phone.badge.plus") { moGhiChu(d, name: name, phone: shownPhone) }
                                .accessibilityHint("Mở hộp ghi cuộc gọi cho khách này")
                        }
                        if !vdt.an, vdt.ds?.coNutTao == true {
                            Button { taoVdt = true } label: { Label(VdtChu.tao, so: "plus.circle.fill") }
                                .buttonStyle(NutPhuStyle(full: true))
                        }
                        if !canDial {
                            Label("Khách do \(holderLabel) đang cầm", so: "lock.fill")
                                .coChu(12.5, .semibold).foregroundStyle(Palette.muted)
                        } else if d.grantedUntil != nil {
                            Label("Đang được cấp quyền gọi tạm thời", so: "checkmark.shield.fill")
                                .coChu(12.5, .medium).foregroundStyle(Palette.good)
                        }
                        if let dialError { Text(dialError).coChu(12.5).foregroundStyle(Color.bad) }
                        if let baoGui { Text(baoGui).coChu(12.5, .medium).foregroundStyle(Palette.good) }
                        if d.goiCapQuyenEnabled == true, !shownPhone.isEmpty {
                            CallDelegationActionBar(
                                posId: d.posId ?? posId,
                                customerRef: d.phoneRef ?? ref,
                                orderPk: d.orders.first?.id,
                                customerName: name,
                                maskedPhone: shownPhone,
                                canManage: d.canManageCallGrant == true,
                                onChanged: { await reloadCustomer() }
                            )
                        }
                    }
                    .padding(14).frame(maxWidth: .infinity, alignment: .leading).cardSurface()
                    .onGeometryChange(for: Bool.self) { g in g.frame(in: .global).maxY < 120 } action: { v in
                        withAnimation(.easeOut(duration: 0.2)) { quaNut = v }
                    }

                    // 3. Bốn ô số.
                    if let s = d.stats {
                        LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                            OSoKhach(icon: "ic_m_orders", label: "Đơn tạo / chốt", value: "\(Fmt.int(s.orders)) / \(Fmt.int(s.closedOrders))")
                            OSoKhach(icon: "checkmark.seal.fill", label: "Giao xong", value: Fmt.int(deliveredCount))
                            OSoKhach(icon: "calendar", label: "Mua gần nhất", value: Self.ngayTu(s.lastSuccessAt ?? s.lastOrderAt))
                            OSoKhach(icon: "ic_m_returned", label: "Hoàn / huỷ", value: "\(Fmt.int(s.returnedOrders)) / \(Fmt.int(s.cancelledOrders))")
                        }
                        .padding(12).cardSurface()
                    }

                    // 4. Thông tin khách: địa chỉ, khách từ, POS, người chăm sóc, Marketing, nguồn, nhãn.
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Thông tin khách").coChu(15, .bold).foregroundStyle(Palette.ink)
                        if let p = d.profile, let fullAddr = Fmt.dedupAddress(p.address, province: p.province) {
                            Label(fullAddr, so: "mappin").lineLimit(2)
                        }
                        HStack(alignment: .center, spacing: 8) {
                            Label("Khách từ \(Fmt.day(Self.ngayVN(d.stats?.firstOrderAt ?? d.profile?.customerSince)))", so: "calendar")
                            PosLabel(id: d.posId ?? posId, name: d.posName, short: false)
                        }
                        Label(d.stats?.sellerName.map { "Người chăm sóc: \($0)" } ?? "Chưa gán người phụ trách", so: "person")
                        if let p = d.profile, !p.marketers.isEmpty { Label("Marketing: \(p.marketers.joined(separator: ", "))", so: "megaphone") }
                        if let p = d.profile, !p.sources.isEmpty { Label("Nguồn: \(p.sources.joined(separator: ", "))", so: "link") }
                        if let p = d.profile, !p.tags.isEmpty { MTFlowLayout(spacing: 6) { ForEach(p.tags.prefix(5), id: \.self) { Tag(text: $0, tone: .blue) } } }
                    }
                    .coChu(13).foregroundStyle(Palette.muted)
                    .padding(14).frame(maxWidth: .infinity, alignment: .leading).cardSurface()

                    let _ = localCallTick
                    let mergedCalls = LocalCallLedger.mergedCustomerCallLogs(
                        serverCalls: d.calls,
                        customerRef: d.phoneRef ?? d.customerId ?? ref,
                        posId: d.posId ?? posId,
                        maskedPhone: shownPhone
                    )
                    let extraLocalNotes = LocalCallLedger.localCallNotes(
                        customerRef: d.phoneRef ?? d.customerId ?? ref,
                        posId: d.posId ?? posId,
                        maskedPhone: shownPhone
                    )
                    // 5. ThanhChon: Đơn hàng / Cuộc gọi / Ghi chú.
                    MTSegmentedControl(selection: $tab, options: [("orders", "Đơn hàng"), ("calls", "Cuộc gọi"), ("notes", "Ghi chú")])
                    switch tab {
                    case "calls":
                        customerCallsPanel(d, calls: mergedCalls)
                    case "notes":
                        Panel {
                            Text("Ghi chú").mtFont(.cardHeader)
                            let notes = extraLocalNotes + (d.profile?.notes ?? []) + d.orders.compactMap { o in o.note.flatMap { $0.isEmpty ? nil : "Đơn #\(o.sourceOrderId): \($0)" } }
                            if notes.isEmpty { Text("Chưa có ghi chú.").mtFont(.body).foregroundStyle(Color.inkSoft) }
                            ForEach(Array(notes.enumerated()), id: \.offset) { _, n in
                                HStack(alignment: .top, spacing: 8) {
                                    Ico("quote.opening").font(.caption).foregroundStyle(Color.good)
                                    Text(n).mtFont(.body).foregroundStyle(Color.ink)
                                }
                                .padding(.vertical, 3)
                            }
                        }
                    default:
                        Panel { OrderTimeline(orders: d.orders) }
                    }
                } else if error == nil && !forbidden && !serverOutdated { Skeleton(height: 190); Skeleton(height: 110); SkeletonGrid(tiles: 4) }
            }.padding(16).padding(.bottom, 84)
        }
        .background { NenTren() }
        .childChrome()
        .safeAreaInset(edge: .bottom) {
            if quaNut, let d { thanhDay(d) }
        }
        .task { if vdt.ds == nil { await vdt.tai() } }
        .sheet(isPresented: $taoVdt) {
            VdtTaoPhieu(ref: d?.phoneRef ?? ref, ten: d?.stats?.name, sdt: phone, pos: d?.posId ?? posId).presentationDetents([.large])
        }
        .sheet(isPresented: $guiThe) {
            if let d {
                ForwardSheet(count: 1) { ids in
                    let card = ChatAttachedCard.khach(ChatCustomerCardPayload(
                        ref: d.phoneRef ?? d.customerId ?? ref ?? "", posId: d.posId ?? posId, posName: d.posName,
                        name: d.stats?.name ?? "Khách hàng", maskedPhone: Fmt.maskedPhone(d.maskedPhone ?? d.phone ?? phone), summary: nil))
                    for id in ids { ChatStore.shared.send(id, text: "", replyTo: nil, attachment: nil, card: card) }
                    baoGui = "Đã gửi thẻ khách tới \(ids.count) cuộc trò chuyện."
                }
            }
        }
        .sheet(item: $ghiChu) { ctx in
            QuickCallLogSheet(context: ctx) { saved in
                var list = CallDraftStore.load()
                list.insert(saved, at: 0)
                CallDraftStore.save(list)
                localCallTick += 1
                nav?.localCallReloadTrigger += 1
                // Người ghi muốn thấy cuộc vừa ghi.
                tab = "calls"
            }
        }
        .onAppear {
            tab = Self.tabMoi(initialTab)
            localCallTick += 1
        }
        .onChange(of: nav?.localCallReloadTrigger) { _, _ in
            localCallTick += 1
        }
        .task { await reloadCustomer() }
        #if DEBUG
        .onChange(of: DebugTap.shared.tick) { _, _ in
            if DebugTap.shared.target == "cust-history-tab" {
                tab = "orders"
            }
        }
        #endif
    }

    /// Thanh đáy khi đã cuộn qua hàng nút: Ghi cuộc gọi (nút phụ) + Gọi khách (nút chính); không có quyền gọi thì nút mờ, ghi ai đang cầm.
    @ViewBuilder private func thanhDay(_ d: API.CustomerDetail) -> some View {
        let canDial = d.canDial ?? true
        let shownPhone = Fmt.maskedPhone(d.maskedPhone ?? d.phone ?? phone)
        VStack(spacing: 4) {
            HStack(spacing: 10) {
                Button { moGhiChu(d, name: d.stats?.name ?? "Khách hàng", phone: shownPhone) } label: { Label("Ghi cuộc gọi", so: "phone.badge.plus") }
                    .buttonStyle(NutPhuStyle(full: false))
                if !shownPhone.isEmpty {
                    Button { Task { await dialCustomer(d) } } label: { Label(dialing ? "Đang gọi…" : "Gọi khách", so: canDial ? "phone.fill" : "phone.down.fill") }
                        .buttonStyle(.nutChinh).disabled(dialing || !canDial)
                }
            }
            if !canDial, !shownPhone.isEmpty {
                Label("Khách do \(d.holderCode ?? d.holderName ?? "NV khác") đang cầm", so: "lock.fill")
                    .coChu(12, .semibold).foregroundStyle(Palette.muted)
            }
        }
        // Chừa chỗ cho nút giữa nhô lên của thanh tab.
        .padding(.horizontal, 16).padding(.top, 18).padding(.bottom, 30)
        // Nền trang mờ dần lên trên, không có mép xám cứng.
        .background {
            LinearGradient(stops: [.init(color: Palette.mtBackground.opacity(0), location: 0),
                                   .init(color: Palette.mtBackground.opacity(0.94), location: 0.35),
                                   .init(color: Palette.mtBackground, location: 1)],
                           startPoint: .top, endPoint: .bottom)
        }
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }

    private func moGhiChu(_ d: API.CustomerDetail, name: String, phone shown: String) {
        let hit = API.CustomerSearchHit(
            ref: d.phoneRef ?? d.customerId ?? ref ?? "", posId: d.posId ?? posId,
            posName: d.posName ?? PosBreakdown.names[d.posId ?? posId] ?? (d.posId ?? posId),
            name: name, maskedPhone: shown, assignedName: d.stats?.sellerName,
            orderCount: d.stats?.orders ?? Double(d.orders.count), totalNet: d.stats?.successNet ?? 0,
            lastOrderId: d.orders.first?.sourceOrderId, lastOrderAt: d.stats?.lastOrderAt
        )
        ghiChu = CallLoggerLaunchContext(prefill: hit, posIds: [d.posId ?? posId], callbacksToday: [], recentCustomers: [])
    }

    /// Ngày "yyyy-MM-dd" theo giờ Việt Nam. Máy chủ trả giờ UTC (…T18:30:00Z là ngày hôm sau ở Việt Nam);
    /// chuỗi chỉ có ngày thì giữ nguyên.
    static func ngayVN(_ s: String?) -> String? {
        guard let s, s.count >= 10 else { return nil }
        if s.count > 10 {
            let f = ISO8601DateFormatter()
            f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            let g = ISO8601DateFormatter()
            if let d = f.date(from: s) ?? g.date(from: s) { return VNDate.string(d) }
        }
        let day = String(s.prefix(10))
        return VNDate.date(day) == nil ? nil : day
    }

    /// "Hôm nay", "N ngày" từ ngày mua gần nhất (giờ Việt Nam); thiếu ngày thì "—".
    static func ngayTu(_ s: String?, now: Date = .now) -> String {
        guard let v = ngayVN(s), let day = VNDate.date(v), let today = VNDate.date(VNDate.string(now)) else { return "—" }
        let n = Int((today.timeIntervalSince(day) / 86400).rounded())
        return n <= 0 ? "Hôm nay" : "\(n) ngày"
    }

    @MainActor private func reloadCustomer() async {
        do {
            d = try await API.customer(posId: posId, phone: phone, ref: ref, fromChat: fromChat)
            error = nil
            forbidden = false
            serverOutdated = false
        } catch is API.ServerEndpointOutdatedError {
            serverOutdated = true
            forbidden = false
            error = nil
        } catch let e as API.APIError where e.status == 403 {
            forbidden = true
            serverOutdated = false
            error = e.message
        } catch {
            serverOutdated = false
            self.error = LoadError.text(error) ?? error.localizedDescription
        }
    }

    @MainActor private func dialCustomer(_ detail: API.CustomerDetail) async {
        dialing = true
        dialError = nil
        defer { dialing = false }
        do {
            var target = ""
            if let effectiveRef = detail.phoneRef ?? ref, !effectiveRef.isEmpty {
                do {
                    let res = try await API.dialCustomerByRef(ref: effectiveRef, fromChat: fromChat)
                    target = res.dialPhone ?? ""
                } catch where API.isEndpointUnavailable(error) {
                    if let raw = detail.phone, !raw.isEmpty, !raw.contains("•"), !raw.contains("*") {
                        target = raw
                    } else if let firstOrder = detail.orders.first {
                        let res = try await API.appOrderDetail(id: firstOrder.id, dial: true)
                        target = res.dialPhone ?? res.phone ?? ""
                    }
                }
            } else if let firstOrder = detail.orders.first {
                let res = try await API.appOrderDetail(id: firstOrder.id, dial: true)
                target = res.dialPhone ?? ""
            }
            guard !target.isEmpty, !target.contains("•"), let url = sanitizedPhoneURL(scheme: "tel", target) else {
                dialError = "Không lấy được số điện thoại đầy đủ để quay số."
                return
            }
            await UIApplication.shared.open(url)
        } catch {
            dialError = error.localizedDescription
        }
    }

    @ViewBuilder private func customerCallsPanel(_ d: API.CustomerDetail, calls: [API.OrderCallLog]) -> some View {
        Panel {
            HStack {
                Text("Nhật ký cuộc gọi CSKH").mtFont(.cardHeader)
                Spacer()
                Hint(text: "\(calls.count) cuộc")
            }
            if calls.isEmpty {
                Text(d.callLogsAvailable == true ? "Chưa có cuộc gọi nào được ghi nhận." : "Chưa có cuộc gọi nào. Bấm Ghi cuộc gọi để thêm.")
                    .mtFont(.caption).foregroundStyle(Color.inkSoft)
            } else {
                ForEach(calls) { c in
                    let badge = resolvedCallOutcomeBadge(outcome: c.outcome, content: c.content)
                    VStack(alignment: .leading, spacing: 4) {
                        HStack(spacing: 6) {
                            Tag(text: badge.text, tone: badge.tone)
                            Tag(text: c.kenh == "zalo" ? "Zalo" : "Sim", tone: .gray)
                            Spacer()
                            Text(OrderAuditTime.dateTime(c.created_at)).mtFont(.caption).foregroundStyle(Color.inkSoft)
                        }
                        if let content = c.content, !content.isEmpty {
                            Text(content).mtFont(.body).foregroundStyle(Color.ink)
                        }
                    }
                    .padding(.vertical, 3)
                }
            }
        }
    }
}

/// Dòng thời gian đơn hàng như ảnh: chấm xanh, ngày giờ, mã đơn, tiền, trạng thái.
/// Ô số trong thẻ trắng của hồ sơ khách: nền xanh nhạt, icon hai màu, tên nhỏ, số đậm.
struct OSoKhach: View {
    let icon: String; let label: String; let value: String
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 7) {
                Ico(icon, kieu: .haiMau).soMau(Palette.hinhA, Palette.hinhB).coChu(16)
                Text(label).coChu(13).foregroundStyle(Palette.muted).lineLimit(1).minimumScaleFactor(0.8)
            }
            Text(value).coChu(22, .bold, design: .rounded).monospacedDigit().foregroundStyle(Palette.ink)
                .lineLimit(1).minimumScaleFactor(0.6)
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.oHinh.opacity(0.45), in: .rect(cornerRadius: 18, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

struct OrderTimeline: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let orders: [API.CustomerOrder]
    private var sortedOrders: [API.CustomerOrder] {
        // Q6 (17/12/2026): Luôn xếp đơn mới nhất ở trên cùng và đơn cũ nhất ở dưới cùng;
        // `successRank == 1` ("Lần đầu") gắn ở đơn thành công cũ nhất, còn đơn mới hơn gắn "Mua lại 1", "Mua lại 2"…
        orders.sorted { ($0.createdAt ?? "") > ($1.createdAt ?? "") }
    }
    var body: some View {
        let list = sortedOrders
        VStack(spacing: 0) {
            if list.isEmpty { Text("Chưa có đơn.").mtFont(.body).foregroundStyle(Color.inkSoft) }
            ForEach(Array(list.enumerated()), id: \.element.id) { i, o in
                NavigationLink(value: Route.order(o.id)) {
                    HStack(alignment: .top, spacing: 10) {
                        VStack(spacing: 0) {
                            Circle().fill(Color.good).frame(width: 9, height: 9).padding(.top, 5)
                            if i < list.count - 1 { Rectangle().fill(Color.good.opacity(0.25)).frame(width: 2).frame(maxHeight: .infinity) }
                        }
                        VStack(alignment: .leading, spacing: 2) {
                            // Ngày theo giờ Việt Nam; dòng dưới chỉ để giờ (không lặp ngày).
                            Text(Fmt.day(CustomerDetailView.ngayVN(o.createdAt))).mtFont(.caption).fontWeight(.semibold).foregroundStyle(Color.ink)
                            Text(Fmt.parseISO(o.createdAt ?? "").map { Fmt.hm($0) } ?? "").mtFont(.caption).foregroundStyle(Color.inkSoft)
                        }
                        .frame(minWidth: 78, alignment: .leading)
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Đơn #\(o.sourceOrderId)").mtFont(.body).fontWeight(.medium).foregroundStyle(Color.ink)
                            if let r = o.successRank {
                                Text(r == 1 ? "Lần đầu" : "Mua lại \(r - 1)").mtFont(.caption).fontWeight(.semibold).foregroundStyle(Color.good)
                            } else if !o.items.isEmpty {
                                Text(o.items.compactMap(\.name).joined(separator: ", ")).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1)
                            }
                        }
                        Spacer()
                        VStack(alignment: .trailing, spacing: 3) {
                            CompactMoneyText(amount: o.net, withCurrency: true).mtFont(.body).fontWeight(.bold).foregroundStyle(Color.ink)
                            Tag(text: o.statusName, tint: StatusChip.tint(code: o.statusCode))
                        }
                    }.padding(.vertical, 6).contentShape(.rect)
                }.buttonStyle(.bam)
            }
        }
    }
}

/// Tìm khách theo SĐT / tên trên mọi POS → hồ sơ (mục Thêm; "Tìm trong Hồ sơ khách" ở ô tìm tab Đơn hàng). Tìm trong bảng khách
/// (/api/reports/customers, cần quyền xem khách), không quét bảng đơn như bản 0.9 (kế hoạch 1.5). SĐT chỉ gửi khi đủ 9–11 số, tên
/// từ 3 chữ cái; chờ ngừng gõ khoảng 0,55 giây mới gửi, gõ tiếp thì hủy lượt cũ; "không thấy" chỉ hiện sau khi đã tìm xong thật.
struct CustomerSearchView: View {
    @Environment(AuthModel.self) private var auth: AuthModel?
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var q: String
    @State private var ownPos = NavMemory.pos
    private var pos: String { nav?.pos ?? ownPos }
    private func setPos(_ v: String) { ownPos = v; nav?.pos = v }
    @State private var found = SearchState<API.CustomerRow>()
    @State private var runner = SearchRunner()
    @State private var started = false
    /// initial: từ khóa mở sẵn (tìm ngay khi mở trang).
    init(initial: String = "") { _q = State(initialValue: initial) }
    private var allowedPosOrder: [String] {
        guard let me = auth?.me, me.role != "owner", let ids = me.posIds, !ids.isEmpty else {
            return PosBreakdown.order
        }
        return PosBreakdown.order.filter { ids.contains($0) }
    }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                PageTitle(title: "Hồ sơ khách hàng", subtitle: "Tìm theo số điện thoại hoặc tên", icon: "person.text.rectangle.fill")
                HStack(spacing: 8) {
                    SearchField(prompt: "Tìm theo số điện thoại hoặc tên khách hàng", text: $q) { scheduleSearch(delay: .zero) }
                    Menu {
                        Button("Tất cả POS") { setPos("") }
                        ForEach(allowedPosOrder, id: \.self) { id in
                            Button(PosBreakdown.names[id] ?? id) { setPos(id) }
                        }
                    } label: {
                        Ico("line.3.horizontal.decrease")
                            .font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink)
                            .frame(width: 40, height: 40)
                            .background(Color.card, in: .rect(cornerRadius: 14))
                            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.mtCardBorder))
                    }
                }
                if !pos.isEmpty { Tag(text: "Chỉ tìm trong \(PosBreakdown.names[pos] ?? pos)", tone: .blue) }
                results
            }.padding(16)
        }
        .navigationTitle("Hồ sơ khách hàng").navigationBarTitleDisplayMode(.inline).brandNav()
        .onChange(of: q) { _, _ in scheduleSearch(delay: SearchRunner.pause) }
        .onChange(of: pos) { _, _ in scheduleSearch(delay: .zero, force: true) }
        .onAppear {
            guard !started else { return }
            started = true
            if !q.isEmpty { scheduleSearch(delay: .zero) }
        }
    }

    @ViewBuilder private var results: some View {
        switch found.input {
        case .empty:
            EmptyView()
        case .incomplete:
            Label("Gõ SĐT đủ 9–11 số hoặc tên khách từ 3 chữ cái.", so: "info.circle")
                .mtFont(.caption).fontWeight(.medium).foregroundStyle(Color.inkSoft).chuTrenNen()
        case .term(let t):
            if found.loading { Skeleton(height: 180) }
            else if let e = found.error { StateView(error: e, compact: true) { await retry() } }
            else if found.done {
                if found.rows.isEmpty {
                    Panel {
                        Text(t.kind == .name && SearchText.isPlain(t.value)
                             ? "Không thấy khách khớp. Máy chủ chưa tìm được tên không dấu, thử gõ có dấu (ví dụ Hòa)."
                             : "Không thấy khách khớp.")
                            .mtFont(.body).foregroundStyle(Color.inkSoft)
                    }
                } else {
                    Text(countLine).mtFont(.caption).fontWeight(.medium).foregroundStyle(Color.inkSoft).chuTrenNen()
                    VStack(spacing: 10) {
                        ForEach(found.rows) { r in
                            NavigationLink(value: Route.customer(posId: r.posId, phone: r.phone)) {
                                HStack(spacing: 10) {
                                    Avatar(name: (r.name?.isEmpty == false) ? r.name! : "KH", size: 40)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(r.name ?? "Khách").mtFont(.body).fontWeight(.semibold).foregroundStyle(Color.ink)
                                        Text("\(Fmt.maskedPhone(r.phone)) · \(r.posName)").mtFont(.caption).foregroundStyle(Color.inkSoft)
                                    }
                                    Spacer()
                                    Image(systemName: "chevron.right").font(.caption.weight(.bold)).foregroundStyle(Color.inkSoft)
                                }
                                .padding(12).background(Color.card, in: .rect(cornerRadius: 14)).cardShadow()
                            }.buttonStyle(.bam)
                        }
                    }
                }
            }
        }
    }
    /// "3 khách khớp · tất cả POS" / "Hiện 20 / 57 khách khớp · POS …".
    private var countLine: String {
        let n = found.rows.count
        let scope = pos.isEmpty ? "tất cả POS" : "POS \(PosBreakdown.names[pos] ?? pos)"
        if let total = found.total, Int(total) > n { return "Hiện \(n) / \(Fmt.int(total)) khách khớp · \(scope)" }
        return "\(n) khách khớp · \(scope)"
    }

    /// Chữ trong ô đổi: đủ dạng thì chờ ngừng gõ rồi tìm; chưa đủ thì hủy lượt đang chờ và chỉ hiện gợi ý.
    /// force: đổi POS / Thử lại (tìm lại dù từ khóa không đổi).
    private func scheduleSearch(delay: Duration, force: Bool = false) {
        let input = SearchText.parse(q, codes: false)
        guard let t = input.term else { runner.cancel(); found.reset(input); return }
        if !force && found.covers(t) { runner.cancelPending(); return }
        runner.run(after: delay) { await runSearch(t) }
    }
    @MainActor private func retry() async { scheduleSearch(delay: .zero, force: true) }
    @MainActor private func runSearch(_ t: SearchTerm) async {
        found.begin(t)
        let trace = SearchTrace("ho-so-khach", kind: t.kind)
        do {
            let r = try await API.customerSearch(t.value, posIds: pos.isEmpty ? [] : [pos])
            guard !Task.isCancelled, found.term == t else { trace.end(.cancelled); return }
            found.finish(r.customers, hasMore: r.hasMore, total: r.total)
            trace.end(r.customers.isEmpty ? .empty : .found)
        } catch {
            guard !Task.isCancelled, found.term == t else { trace.end(.cancelled); return }
            found.fail(SearchError.text(error, forbidden: "Tài khoản chưa có quyền xem khách") ?? "Không tải được")
            trace.end(.failed)
        }
    }
}

// MARK: Bảng giải thích cách tính

/// Mô tả một con số: định nghĩa, kỳ, so kỳ trước, dòng đối chiếu, và danh sách đơn cấu thành (nếu có).
struct MetricExplain: Identifiable {
    let id = UUID()
    let title: String
    let value: String
    let definition: String
    var period = ""
    var previous: (label: String, value: String)? = nil
    var reconcile: (ok: Bool, text: String)? = nil
    var count: Int? = nil
    var query: OrderQuery? = nil
}

struct ExplainSheet: View {
    let m: MetricExplain
    let open: (OrderQuery) -> Void
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            List {
                Section {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(m.value).font(.system(.largeTitle, design: .rounded).weight(.bold)).monospacedDigit()
                        if !m.period.isEmpty { Text(m.period).font(.caption).foregroundStyle(.secondary) }
                    }
                    if let p = m.previous { LabeledContent(p.label, value: p.value) }
                }
                Section("Cách tính") { Text(m.definition).font(.subheadline) }
                if let r = m.reconcile {
                    Section("Đối chiếu") {
                        Label(r.text, so: r.ok ? "checkmark.seal.fill" : "exclamationmark.triangle.fill").foregroundStyle(r.ok ? Color.good : Palette.mtWarningInk).font(.subheadline)
                    }
                }
                if let q = m.query {
                    Section {
                        Button { dismiss(); open(q) } label: {
                            Label(m.count.map { "Xem \(Fmt.int(Double($0))) đơn cấu thành" } ?? "Xem đơn cấu thành", so: "list.bullet.rectangle")
                        }
                    }
                }
            }
            .navigationTitle(m.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Đóng") { dismiss() } } }
        }
        .environment(\.timeZone, VNDate.tz)
        .presentationDetents([.medium, .large])
    }
}

/// Bộ lọc đơn nguồn: POS, khoảng ngày, cơ sở thời gian, nhóm trạng thái.
// MARK: S16.2 & S16.3 — Cấp quyền gọi & Chuyển khách (chỉ hiển thị khi máy chủ bật `goi_cap_quyen_v1`)

enum CallDelegationSheetMode: String, Identifiable {
    case grant
    case transfer
    case lists
    var id: String { rawValue }
}

struct CallDelegationActionBar: View {
    let posId: String
    let customerRef: String?
    let orderPk: String?
    let customerName: String
    let maskedPhone: String
    let canManage: Bool
    let onChanged: () async -> Void
    @State private var activeSheet: CallDelegationSheetMode?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if canManage {
                HStack(spacing: 8) {
                    Button {
                        activeSheet = .grant
                    } label: {
                        Label("Cho người khác gọi", so: "person.badge.key.fill")
                            .font(.caption.weight(.bold))
                            .lineLimit(1)
                            .minimumScaleFactor(0.82)
                            .foregroundStyle(Palette.accent)
                            .frame(maxWidth: .infinity, minHeight: 34)
                            .background(Color.brandSoft, in: .rect(cornerRadius: 14))
                    }
                    .buttonStyle(.bam)

                    Button {
                        activeSheet = .transfer
                    } label: {
                        Label("Chuyển khách", so: "arrow.triangle.swap")
                            .font(.caption.weight(.bold))
                            .lineLimit(1)
                            .minimumScaleFactor(0.82)
                            .foregroundStyle(Palette.mtWarningInk)
                            .frame(maxWidth: .infinity, minHeight: 34)
                            .background(Palette.warn.opacity(0.14), in: .rect(cornerRadius: 14))
                    }
                    .buttonStyle(.bam)
                }
            }

            Button {
                activeSheet = .lists
            } label: {
                HStack(spacing: 5) {
                    Ico("list.bullet.clipboard")
                    Text("Tôi đã cho ai gọi · Tôi được cho gọi khách nào")
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                    Spacer(minLength: 4)
                    Image(systemName: "chevron.right")
                        .font(.caption2.weight(.bold))
                }
                .font(.caption.weight(.semibold))
                .foregroundStyle(Color.inkSoft)
                .padding(.horizontal, 10)
                .padding(.vertical, 7)
                .background(Palette.mtRowStripe, in: .rect(cornerRadius: 14))
            }
            .buttonStyle(.bam)
        }
        .sheet(item: $activeSheet) { mode in
            CallDelegationSheet(
                initialMode: mode,
                posId: posId,
                customerRef: customerRef,
                orderPk: orderPk,
                customerName: customerName,
                maskedPhone: maskedPhone,
                canManage: canManage,
                onChanged: onChanged
            )
        }
    }
}

struct CallDelegationSheet: View {
    let initialMode: CallDelegationSheetMode
    let posId: String
    let customerRef: String?
    let orderPk: String?
    let customerName: String
    let maskedPhone: String
    let canManage: Bool
    let onChanged: () async -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var mode: CallDelegationSheetMode
    @State private var state: API.CallDelegationState?
    @State private var loading = false
    @State private var submitting = false
    @State private var errorText: String?
    @State private var statusBanner: String?
    @State private var selectedRecipientId = ""
    @State private var duration = "today"
    @State private var transferReason = ""

    init(
        initialMode: CallDelegationSheetMode,
        posId: String,
        customerRef: String?,
        orderPk: String?,
        customerName: String,
        maskedPhone: String,
        canManage: Bool,
        onChanged: @escaping () async -> Void
    ) {
        self.initialMode = initialMode
        self.posId = posId
        self.customerRef = customerRef
        self.orderPk = orderPk
        self.customerName = customerName
        self.maskedPhone = maskedPhone
        self.canManage = canManage
        self.onChanged = onChanged
        _mode = State(initialValue: initialMode)
    }

    private static let durationOptions: [(String, String)] = [
        ("today", "Hôm nay"),
        ("7d", "7 ngày"),
        ("until_revoked", "Tới khi thu lại"),
    ]

    private func durationLabel(_ raw: String) -> String {
        switch raw {
        case "today": return "Hôm nay"
        case "7d": return "7 ngày"
        case "until_revoked": return "Tới khi thu lại"
        default: return raw
        }
    }

    var body: some View {
        NavigationStack {
            Form {
                if canManage {
                    Section {
                        Picker("Chức năng", selection: $mode) {
                            Text("Cho gọi").tag(CallDelegationSheetMode.grant)
                            Text("Chuyển khách").tag(CallDelegationSheetMode.transfer)
                            Text("Danh sách").tag(CallDelegationSheetMode.lists)
                        }
                        .pickerStyle(.segmented)
                    }
                }

                if let statusBanner {
                    Section {
                        Label(statusBanner, so: "checkmark.circle.fill")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(Palette.good)
                    }
                }

                if let errorText {
                    Section {
                        Label(errorText, so: "exclamationmark.triangle.fill")
                            .font(.subheadline)
                            .foregroundStyle(Color.bad)
                    }
                }

                switch mode {
                case .grant:
                    Section("Khách cấp quyền gọi") {
                        HStack {
                            Text(customerName).fontWeight(.semibold)
                            Spacer()
                            Text(maskedPhone).font(.subheadline.monospacedDigit()).foregroundStyle(.secondary)
                        }
                    }
                    Section("Người nhận & thời hạn") {
                        let staff = state?.eligibleStaff ?? []
                        if staff.isEmpty && !loading {
                            Text("Chưa có nhân sự cùng phạm vi POS để chọn.")
                                .font(.caption).foregroundStyle(.secondary)
                        } else {
                            Picker("Người nhận", selection: $selectedRecipientId) {
                                Text("Chọn nhân sự…").tag("")
                                ForEach(staff) { person in
                                    let badge = person.code.map { " (\($0))" } ?? ""
                                    Text("\(person.name)\(badge)").tag(person.userId)
                                }
                            }
                        }
                        Picker("Thời hạn", selection: $duration) {
                            ForEach(Self.durationOptions, id: \.0) { item in
                                Text(item.1).tag(item.0)
                            }
                        }
                        Button {
                            Task { await submitGrant() }
                        } label: {
                            HStack {
                                Spacer()
                                Text(submitting ? "Đang cấp quyền…" : "Cho người khác gọi")
                                    .fontWeight(.bold)
                                Spacer()
                            }
                        }
                        .disabled(submitting || selectedRecipientId.isEmpty)
                    }

                case .transfer:
                    Section("Chuyển khách cho người khác") {
                        HStack {
                            Text(customerName).fontWeight(.semibold)
                            Spacer()
                            Text(maskedPhone).font(.subheadline.monospacedDigit()).foregroundStyle(.secondary)
                        }
                        let posHolders = (state?.eligibleStaff ?? []).filter(\.hasPosAccount)
                        if posHolders.isEmpty && !loading {
                            Text("Chưa có nhân sự đã gắn tài khoản POS để nhận chuyển khách.")
                                .font(.caption).foregroundStyle(.secondary)
                        } else {
                            Picker("Người nhận mới", selection: $selectedRecipientId) {
                                Text("Chọn nhân sự nhận khách…").tag("")
                                ForEach(posHolders) { person in
                                    let badge = person.code.map { " (\($0))" } ?? ""
                                    Text("\(person.name)\(badge)").tag(person.userId)
                                }
                            }
                        }
                        TextField("Lý do chuyển khách (bắt buộc)…", text: $transferReason, axis: .vertical)
                            .lineLimit(2...4)
                        Text("Sau khi chuyển, người nhận thành người cầm khách và bạn mất quyền gọi trực tiếp khách này.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        Button(role: .destructive) {
                            Task { await submitTransfer() }
                        } label: {
                            HStack {
                                Spacer()
                                Text(submitting ? "Đang chuyển khách…" : "Chuyển khách cho người khác")
                                    .fontWeight(.bold)
                                Spacer()
                            }
                        }
                        .disabled(submitting || selectedRecipientId.isEmpty || transferReason.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }

                case .lists:
                    Section("Tôi đã cho ai gọi") {
                        let given = state?.grantedByMe ?? []
                        if given.isEmpty {
                            Text("Chưa cấp quyền gọi khách nào đang còn hạn.")
                                .font(.caption).foregroundStyle(.secondary)
                        } else {
                            ForEach(given) { item in
                                VStack(alignment: .leading, spacing: 6) {
                                    HStack {
                                        Text("\(item.customerName) · \(item.maskedPhone)")
                                            .font(.subheadline.weight(.semibold))
                                        Spacer()
                                        Tag(text: durationLabel(item.duration), tone: .blue)
                                    }
                                    Text("Cho \(item.recipientName) · \(item.expiresAt.map { "Hết hạn \(OrderAuditTime.dateTime($0))" } ?? "Tới khi thu lại")")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                    Button(role: .destructive) {
                                        Task { await submitRevoke(item.id) }
                                    } label: {
                                        Label("Thu lại quyền", so: "xmark.shield.fill")
                                            .font(.caption.weight(.bold))
                                    }
                                    .disabled(submitting)
                                }
                                .padding(.vertical, 3)
                            }
                        }
                    }

                    Section("Tôi được cho gọi khách nào") {
                        let received = state?.grantedToMe ?? []
                        if received.isEmpty {
                            Text("Hiện chưa có khách nào được cấp quyền gọi cho bạn.")
                                .font(.caption).foregroundStyle(.secondary)
                        } else {
                            ForEach(received) { item in
                                VStack(alignment: .leading, spacing: 4) {
                                    HStack {
                                        Text("\(item.customerName) · \(item.maskedPhone)")
                                            .font(.subheadline.weight(.semibold))
                                        Spacer()
                                        Tag(text: durationLabel(item.duration), tone: .green)
                                    }
                                    Text("Do \(item.grantedByName) cấp · \(item.expiresAt.map { "Hết hạn \(OrderAuditTime.dateTime($0))" } ?? "Tới khi thu lại")")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                                .padding(.vertical, 3)
                            }
                        }
                    }
                }
            }
            .navigationTitle(mode == .grant ? "Cho người khác gọi" : mode == .transfer ? "Chuyển khách" : "Quyền gọi khách")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Đóng") { dismiss() }
                }
            }
            .task { await loadState() }
        }
        .presentationDetents([.medium, .large])
    }

    @MainActor private func loadState() async {
        loading = true
        defer { loading = false }
        do {
            let s = try await API.callDelegationState(posId: posId)
            state = s
            if selectedRecipientId.isEmpty, let first = s.eligibleStaff.first {
                selectedRecipientId = first.userId
            }
            errorText = nil
        } catch {
            errorText = error.localizedDescription
        }
    }

    @MainActor private func submitGrant() async {
        submitting = true
        errorText = nil
        statusBanner = nil
        defer { submitting = false }
        do {
            _ = try await API.grantCallPermission(
                customerRef: customerRef,
                orderPk: orderPk,
                recipientUserId: selectedRecipientId,
                duration: duration
            )
            statusBanner = "Đã cấp quyền gọi thành công."
            await loadState()
            await onChanged()
            mode = .lists
        } catch {
            errorText = error.localizedDescription
        }
    }

    @MainActor private func submitRevoke(_ grantId: String) async {
        submitting = true
        errorText = nil
        statusBanner = nil
        defer { submitting = false }
        do {
            _ = try await API.revokeCallPermission(grantId: grantId)
            statusBanner = "Đã thu lại quyền gọi."
            await loadState()
            await onChanged()
        } catch {
            errorText = error.localizedDescription
        }
    }

    @MainActor private func submitTransfer() async {
        submitting = true
        errorText = nil
        statusBanner = nil
        defer { submitting = false }
        do {
            let res = try await API.transferCustomer(
                customerRef: customerRef,
                orderPk: orderPk,
                recipientUserId: selectedRecipientId,
                reason: transferReason
            )
            let who = res.newHolderCode ?? res.newHolderName ?? "nhân sự mới"
            statusBanner = "Đã chuyển khách sang \(who)."
            await onChanged()
            dismiss()
        } catch {
            errorText = error.localizedDescription
        }
    }
}

/// Bản 25: tên mục của List nằm thẳng trên nền khắc, có quầng để nét khắc không gạch chữ.
struct MucDau: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View { Text(text).chuTrenNen() }
}

/// Bản 27: mũi tên "›" của ô bấm; ẩn khi ô nằm trong DonLink bị khoá (không có quyền xem danh sách đơn).
struct MuiTen: View {
    @Environment(\.anMuiTen) private var an
    var body: some View { if !an { Image(systemName: "chevron.right") } }
}
