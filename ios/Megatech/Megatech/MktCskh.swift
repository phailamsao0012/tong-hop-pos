import SwiftUI

// Bản 31 (anh duyệt plan 28/12, docs/plans/2026-12-28-xem-tung-nguoi-ty-le-mkt, mục 3): khối "Đơn MKT do CSKH chốt" ở tab MKT.
// Số lấy từ GET /api/reports/marketing/cskh (web tổng, cùng quyền trang Marketing). Máy chủ cũ trả 404, tài khoản chỉ xem
// một bên trả limited: ẩn khối. Không cộng "Người bán khác" vào Sale. Cột sản phẩm không cộng dọc (một đơn nhiều sản phẩm).

extension API {
    struct MktCskhDong: Decodable, Identifiable, Hashable {
        let row: String
        let id: String
        let name: String
        let teamName: String?
        let orders: Double
        let net: Double
        let cskhOrders: Double
        let cskhNet: Double
        let saleOrders: Double
        let saleNet: Double
        let otherOrders: Double
        let otherNet: Double
        let cskhOrderRate: Double?
        let cskhNetRate: Double?
    }
    struct MktCskhSp: Decodable, Identifiable, Hashable {
        let key: String
        let name: String
        let orders: Double
        let quantity: Double?
        let lineTotal: Double?
        let cskhOrders: Double
        let cskhQuantity: Double?
        let cskhLineTotal: Double?
        let cskhOrderRate: Double?
        var id: String { key }
    }
    struct MktCskhBao: Decodable {
        let period: DayRange?
        let basis: String?
        let limited: Bool?
        let row: String?
        let total: MktCskhDong?
        let teams: [MktCskhDong]?
        let marketers: [MktCskhDong]?
        let products: [MktCskhSp]?
        let gifts: MktCskhSp?
        let definitions: [String: String]?
    }
    struct MktDonDong: Decodable, Identifiable {
        let id: String
        let orderId: String?
        let pos: String?
        let createdAt: String?
        let closedAt: String?
        let customer: String?
        let items: [MktDonSp]?
        let seller: String?
        let status: String?
        let bad: Bool?
        let net: Double?
    }
    struct MktDonSp: Decodable { let name: String; let qty: Double? }
    /// Ô "Số về" (cell=ve): máy chủ trả kind "phones" và danh sách số điện thoại đã che giữa.
    struct MktDonSo: Decodable, Identifiable {
        let phone: String?
        let firstAt: String?
        let seller: String?
        let orders: Double?
        let closed: Bool?
        var id: String { "\(phone ?? "")|\(firstAt ?? "")" }
    }
    struct MktDonBao: Decodable {
        let kind: String?
        let phones: [MktDonSo]?
        let count: Double?
        let money: Double?
        let truncated: Bool?
        let limit: Double?
        let orders: [MktDonDong]?
    }

    /// Phần tham số chung của khối và của danh sách đơn khi bấm số.
    static func mktCskhQuery(start: String, end: String, pos: String) -> String {
        "start=\(queryValue(start))&end=\(queryValue(end))&posIds=\(queryValue(pos))&basis=created"
    }
    static func mktCskhPath(start: String, end: String, pos: String, row: String) -> String {
        "/api/reports/marketing/cskh?\(mktCskhQuery(start: start, end: end, pos: pos))&row=\(queryValue(row))"
    }
    /// cell: chot · chotCskh · chotSale · chotKhac; sp: key sản phẩm hoặc "qua".
    static func mktCskhDonPath(start: String, end: String, pos: String, cell: String, row: String, sp: String?) -> String {
        var p = "/api/reports/marketing/don?\(mktCskhQuery(start: start, end: end, pos: pos))&cell=\(cell)&row=\(queryValue(row))"
        if let sp { p += "&sp=\(queryValue(sp))" }
        return p
    }
}

/// Một danh sách đơn mở ra khi bấm số trong khối.
struct MktCskhMo: Identifiable {
    let tieuDe: String
    let path: String
    var id: String { path }
}

enum MktCskhChu {
    /// Tỉ lệ 0–100 chưa làm tròn; null là chưa có đơn, hiện "–" chứ không hiện 0%.
    static func tiLe(_ v: Double?) -> String { v == nil ? "–" : Fmt.pct(v) }
    /// Dòng đang xem theo trang: trang marketer thì m:id, trang team MKT thì t:id, còn lại cả bộ phận.
    static func dongXem(marketerId: String?, teamId: String?) -> String {
        if let marketerId, !marketerId.isEmpty { return "m:\(marketerId)" }
        if let teamId, !teamId.isEmpty { return "t:\(teamId)" }
        return "all"
    }
    /// Ẩn khối: máy chủ cũ (404/405), không có quyền (403), hoặc tài khoản chỉ xem được một bên.
    static func an(_ e: Error) -> Bool {
        if API.isEndpointUnavailable(e, allowMethodNotAllowed: true) { return true }
        if let a = e as? API.APIError, a.status == 403 || a.status == 404 { return true }
        return false
    }
    static func an(_ b: API.MktCskhBao) -> Bool { b.limited == true || b.total == nil }
}

struct MktCskhKhoi: View {
    let start: String
    let end: String
    let pos: String
    let marketerId: String?
    let teamId: String?
    /// Trang team MKT: mã marketer trong team (lấy từ bảng MKT đang hiện) để chỉ liệt kê người của team.
    var nguoiTrongTeam: Set<String>? = nil
    /// Trang MKT đang lọc một sản phẩm: khối này không lọc theo sản phẩm, ghi rõ.
    var dangLocSanPham = false

    enum Muc: String, CaseIterable, Identifiable { case team = "Team", nguoi = "Marketer", sp = "Sản phẩm"; var id: String { rawValue } }

    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var bao: API.MktCskhBao?
    @State private var anKhoi = false
    @State private var loi: String?
    @State private var muc: Muc = .team
    @State private var xemHet = false
    @State private var mo: MktCskhMo?
    @State private var giaiThich = false

    private var row: String { MktCskhChu.dongXem(marketerId: marketerId, teamId: teamId) }
    private var key: String { "\(start)|\(end)|\(pos)|\(row)" }
    private var cacMuc: [Muc] {
        switch row {
        case "all": [.team, .nguoi, .sp]
        case let r where r.hasPrefix("t:"): [.nguoi, .sp]
        default: [.sp]
        }
    }

    var body: some View {
        Group {
            if anKhoi {
                EmptyView()
            } else if let bao, let dong = dongDangXem(bao) {
                noiDung(bao, dong)
            } else if let loi {
                Panel {
                    tieuDe
                    Text(loi).mtFont(.caption).foregroundStyle(Palette.muted)
                    Button("Tải lại") { Task { await tai() } }.buttonStyle(.bordered)
                }
            } else {
                Panel {
                    tieuDe
                    ProgressView().frame(maxWidth: .infinity)
                }
            }
        }
        .task(id: key) { await tai() }
        .sheet(item: $mo) { m in MTFilterSheet(title: m.tieuDe) { MktCskhDonPhieu(path: m.path) } }
        .sheet(isPresented: $giaiThich) {
            MTFilterSheet(title: "Đơn MKT do CSKH chốt") { MktCskhGiaiThich(dinhNghia: bao?.definitions ?? [:]) }
        }
    }

    private var tieuDe: some View {
        HStack {
            Text("Đơn MKT do CSKH chốt").mtFont(.cardHeader).foregroundStyle(Color.ink)
            Spacer()
            Button { giaiThich = true } label: { Image(systemName: "info.circle") }
                .foregroundStyle(Palette.muted)
                .accessibilityLabel("Giải thích số")
        }
    }

    private func dongDangXem(_ b: API.MktCskhBao) -> API.MktCskhDong? {
        if row.hasPrefix("m:") { return b.marketers?.first { $0.row == row } ?? b.total.map { _ in rong(row, marketerId ?? "") } }
        if row.hasPrefix("t:") { return b.teams?.first { $0.row == row } ?? b.total.map { _ in rong(row, teamId ?? "") } }
        return b.total
    }
    /// Người hoặc team chưa có đơn chốt trong kỳ: máy chủ không trả dòng, hiện 0 đơn với tỉ lệ "–".
    private func rong(_ r: String, _ id: String) -> API.MktCskhDong {
        API.MktCskhDong(row: r, id: id, name: "", teamName: nil, orders: 0, net: 0, cskhOrders: 0, cskhNet: 0, saleOrders: 0,
                        saleNet: 0, otherOrders: 0, otherNet: 0, cskhOrderRate: nil, cskhNetRate: nil)
    }

    private func tien(_ v: Double) -> String { hideMoney ? "•••" : Fmt.shortVnd(v) }

    private func moDon(_ tieuDe: String, cell: String, row r: String, sp: String? = nil) {
        mo = MktCskhMo(tieuDe: tieuDe, path: API.mktCskhDonPath(start: start, end: end, pos: pos, cell: cell, row: r, sp: sp))
    }

    @ViewBuilder private func noiDung(_ b: API.MktCskhBao, _ d: API.MktCskhDong) -> some View {
        Panel {
            tieuDe
            Text(phamVi).mtFont(.caption).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true)

            HStack(alignment: .firstTextBaseline, spacing: 18) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(MktCskhChu.tiLe(d.cskhOrderRate)).coChu(28, .bold).monospacedDigit().foregroundStyle(Color.ink)
                    Text("theo số đơn").mtFont(.caption).foregroundStyle(Palette.muted)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(MktCskhChu.tiLe(d.cskhNetRate)).coChu(22, .semibold).monospacedDigit().foregroundStyle(Color.ink)
                    Text("theo doanh thu").mtFont(.caption).foregroundStyle(Palette.muted)
                }
            }

            VStack(spacing: 6) {
                oSo("Đơn MKT đã chốt", d.orders, d.net) { moDon("Đơn MKT đã chốt", cell: "chot", row: d.row) }
                oSo("CSKH chốt", d.cskhOrders, d.cskhNet) { moDon("Đơn MKT do CSKH chốt", cell: "chotCskh", row: d.row) }
                oSo("Sale chốt", d.saleOrders, d.saleNet) { moDon("Đơn MKT do Sale chốt", cell: "chotSale", row: d.row) }
                if d.otherOrders > 0 {
                    oSo("Người bán khác (không tính vào Sale)", d.otherOrders, d.otherNet, nho: true) {
                        moDon("Đơn MKT do người bán khác chốt", cell: "chotKhac", row: d.row)
                    }
                }
            }

            if cacMuc.count > 1 {
                Picker("Xem theo", selection: $muc) { ForEach(cacMuc) { Text($0.rawValue).tag($0) } }.pickerStyle(.segmented)
            }
            bang(b)
        }
        .onAppear { if !cacMuc.contains(muc) { muc = cacMuc[0] } }
        .onChange(of: row) { _, _ in if !cacMuc.contains(muc) { muc = cacMuc[0] }; xemHet = false }
    }

    private var phamVi: String {
        var s = "Đơn có Marketer, đã chốt (xác nhận lần đầu, kể cả hủy hay hoàn sau đó), theo ngày tạo đơn, \(Fmt.dayRange(start, end)), \(pos.isEmpty ? "mọi POS được xem" : "POS đang chọn")."
        s += " Tỉ lệ = phần CSKH chốt trên tổng đơn MKT đã chốt."
        if dangLocSanPham { s += " Khối này không lọc theo sản phẩm đang chọn." }
        return s
    }

    private func oSo(_ nhan: String, _ don: Double, _ tienV: Double, nho: Bool = false, mo: @escaping () -> Void) -> some View {
        Button(action: mo) {
            HStack {
                Text(nhan).mtFont(nho ? .caption : .body).foregroundStyle(nho ? Palette.muted : Color.ink).lineLimit(2)
                Spacer(minLength: 8)
                Text("\(Fmt.int(don)) đơn").mtFont(nho ? .caption : .body).monospacedDigit().foregroundStyle(Color.ink)
                Text(tien(tienV)).mtFont(.caption).monospacedDigit().foregroundStyle(Palette.muted).frame(minWidth: 56, alignment: .trailing)
                Image(systemName: "chevron.right").font(.caption2).foregroundStyle(Palette.muted)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder private func bang(_ b: API.MktCskhBao) -> some View {
        let m = cacMuc.contains(muc) ? muc : cacMuc[0]
        switch m {
        case .team:
            danhSach((b.teams ?? []).map { dongNguoi($0) })
        case .nguoi:
            let ds = (b.marketers ?? []).filter { nguoiTrongTeam == nil || nguoiTrongTeam!.contains($0.id) }
            danhSach(ds.map { dongNguoi($0) })
        case .sp:
            let ds = (b.products ?? []).map { dongSp($0) } + (b.gifts.map { [dongSp($0, qua: true)] } ?? [])
            danhSach(ds)
            Text("Một đơn nhiều sản phẩm được đếm ở từng sản phẩm, nên cộng cột đơn ở đây lớn hơn tổng đơn MKT.")
                .mtFont(.caption).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true)
        }
    }

    private struct Dong: Identifiable {
        let id: String
        let ten: String
        let phu: String
        let tiLe: String
        let mo: () -> Void
    }

    private func dongNguoi(_ x: API.MktCskhDong) -> Dong {
        var phu = "CSKH chốt \(Fmt.int(x.cskhOrders))/\(Fmt.int(x.orders)) đơn · \(tien(x.cskhNet))"
        if let t = x.teamName, !t.isEmpty, muc == .nguoi, row == "all" { phu = "\(t) · " + phu }
        if x.otherOrders > 0 { phu += " · người bán khác \(Fmt.int(x.otherOrders))" }
        return Dong(id: x.row, ten: x.name, phu: phu, tiLe: MktCskhChu.tiLe(x.cskhOrderRate)) {
            moDon("CSKH chốt · \(x.name)", cell: "chotCskh", row: x.row)
        }
    }

    private func dongSp(_ p: API.MktCskhSp, qua: Bool = false) -> Dong {
        var phu = "CSKH chốt \(Fmt.int(p.cskhOrders))/\(Fmt.int(p.orders)) đơn"
        if let q = p.cskhQuantity { phu += " · SL \(Fmt.int(q))" }
        if !qua, let t = p.cskhLineTotal { phu += " · \(tien(t))" }
        let r = row
        return Dong(id: "sp:\(p.key)", ten: qua ? "\(p.name) (để riêng, không tính tiền)" : p.name, phu: phu, tiLe: MktCskhChu.tiLe(p.cskhOrderRate)) {
            moDon("CSKH chốt · \(p.name)", cell: "chotCskh", row: r, sp: qua ? "qua" : p.key)
        }
    }

    @ViewBuilder private func danhSach(_ ds: [Dong]) -> some View {
        if ds.isEmpty {
            Text("Chưa có đơn chốt trong kỳ.").mtFont(.caption).foregroundStyle(Palette.muted)
        } else {
            let hien = xemHet ? ds : Array(ds.prefix(8))
            VStack(spacing: 0) {
                ForEach(hien) { d in
                    Button(action: d.mo) {
                        HStack(spacing: 10) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(d.ten).mtFont(.body).foregroundStyle(Color.ink).lineLimit(1)
                                Text(d.phu).mtFont(.caption).monospacedDigit().foregroundStyle(Palette.muted).lineLimit(2)
                            }
                            Spacer(minLength: 6)
                            Text(d.tiLe).mtFont(.body).monospacedDigit().foregroundStyle(Color.ink)
                        }
                        .padding(.vertical, 8)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    if d.id != hien.last?.id { Divider() }
                }
            }
            if ds.count > 8 {
                Button(xemHet ? "Thu gọn" : "Xem hết \(ds.count)") { xemHet.toggle() }.mtFont(.caption)
            }
        }
    }

    @MainActor private func tai() async {
        let k = key
        loi = nil
        do {
            let b: API.MktCskhBao = try await API.request(API.mktCskhPath(start: start, end: end, pos: pos, row: row))
            guard k == key else { return }
            bao = b
            anKhoi = MktCskhChu.an(b)
        } catch {
            guard k == key, !Task.isCancelled else { return }
            if MktCskhChu.an(error) { anKhoi = true; return }
            bao = nil
            loi = LoadError.text(error) ?? "Chưa tải được khối này."
        }
    }
}

struct MktCskhGiaiThich: View {
    let dinhNghia: [String: String]
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Tỉ lệ đơn MKT do CSKH chốt = số đơn có Marketer do người bán thuộc CSKH chốt, chia cho mọi đơn có Marketer đã chốt trong kỳ. Đơn do người bán không thuộc Sale lẫn CSKH ghi riêng là \"Người bán khác\", không cộng vào Sale.")
                .fixedSize(horizontal: false, vertical: true)
            ForEach(dinhNghia.keys.sorted(), id: \.self) { k in
                Text(dinhNghia[k] ?? "").mtFont(.caption).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding()
    }
}

/// Danh sách đơn của một số vừa bấm (GET /api/reports/marketing/don).
struct MktCskhDonPhieu: View {
    let path: String
    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var bao: API.MktDonBao?
    @State private var loi: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let bao, bao.kind == "phones" {
                let n = bao.count ?? Double(bao.phones?.count ?? 0)
                Text("\(Fmt.int(n)) số điện thoại").mtFont(.cardHeader)
                if bao.truncated == true {
                    Text("Hiện \(Fmt.int(Double(bao.phones?.count ?? 0))) số đầu.").mtFont(.caption).foregroundStyle(Palette.muted)
                }
                ForEach(bao.phones ?? []) { so in
                    VStack(alignment: .leading, spacing: 2) {
                        HStack {
                            Text(so.phone ?? "—").mtFont(.body).monospacedDigit().foregroundStyle(Color.ink)
                            Spacer()
                            Text(so.closed == true ? "Đã chốt" : "Chưa chốt").mtFont(.caption).foregroundStyle(so.closed == true ? Palette.good : Palette.muted)
                        }
                        Text([so.seller.map { "Sale \($0)" }, so.orders.map { "\(Fmt.int($0)) đơn" }, so.firstAt.map { Fmt.day(String($0.prefix(10))) }].compactMap { $0 }.joined(separator: " · "))
                            .mtFont(.caption).foregroundStyle(Palette.muted).lineLimit(1)
                    }
                    .padding(.vertical, 6)
                    Divider()
                }
            } else if let bao {
                let n = bao.count ?? Double(bao.orders?.count ?? 0)
                Text("\(Fmt.int(n)) đơn · \(hideMoney ? "•••" : Fmt.money(bao.money ?? 0))").mtFont(.cardHeader)
                if bao.truncated == true {
                    Text("Hiện \(Fmt.int(Double(bao.orders?.count ?? 0))) đơn đầu.").mtFont(.caption).foregroundStyle(Palette.muted)
                }
                ForEach(bao.orders ?? []) { o in
                    VStack(alignment: .leading, spacing: 2) {
                        HStack {
                            Text([o.orderId, o.pos].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")).mtFont(.body).foregroundStyle(Color.ink)
                            Spacer()
                            Text(hideMoney ? "•••" : Fmt.shortVnd(o.net)).mtFont(.body).monospacedDigit()
                        }
                        Text((o.items ?? []).map { "\($0.name) ×\(Fmt.int($0.qty ?? 1))" }.joined(separator: ", "))
                            .mtFont(.caption).foregroundStyle(Palette.muted).lineLimit(2)
                        Text([o.seller.map { "Người bán \($0)" }, o.status, o.createdAt.map { Fmt.day(String($0.prefix(10))) }].compactMap { $0 }.joined(separator: " · "))
                            .mtFont(.caption).foregroundStyle(o.bad == true ? Palette.bad : Palette.muted).lineLimit(1)
                    }
                    .padding(.vertical, 6)
                    Divider()
                }
            } else if let loi {
                Text(loi).foregroundStyle(Palette.muted)
                Button("Tải lại") { Task { await tai() } }.buttonStyle(.bordered)
            } else {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .padding()
        .task { await tai() }
    }

    @MainActor private func tai() async {
        loi = nil
        do { bao = try await API.request(path) } catch { loi = LoadError.text(error) ?? "Chưa tải được danh sách đơn." }
    }
}
