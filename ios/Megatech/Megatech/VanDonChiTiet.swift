import SwiftUI

// Bảng Vận đơn chi tiết theo người (plan docs/plans/2026-12-28-van-don-chi-tiet, anh duyệt 28/12 17h26).
// Hợp đồng: GET /api/reports/van-don/chi-tiet (Tổ web tổng, bản 1). Máy chủ cũ chưa có đường này thì ẩn cả khối.
// Tên số theo luật Vận đơn: "Đơn chuyển đi", "Doanh số chuyển đi"... không gọi là bán hàng hay doanh thu.

extension API {
    struct VdctCap: Decodable, Equatable { var don: Double?; var tien: Double? }
    struct VdctTiLe: Decodable, Equatable { var daNhan, dangGiao, hoan, daChuyen: VdctCap? }
    /// Dùng chung cho `tong` và từng dòng người (dòng người có thêm ma, ten).
    struct VdctSo: Decodable, Identifiable, Equatable {
        var ma: String?
        var ten: String?
        var chuyenDi, daNhan, dangGiao, hoan, daLen, daLenDaChuyen: VdctCap?
        var tiLe: VdctTiLe?
        var id: String { ma ?? ten ?? "tong" }
    }
    struct VdctPos: Decodable, Identifiable { var ma: String; var ten: String?; var tong: VdctSo?; var nguoi: [VdctSo]?; var id: String { ma } }
    struct VdctKhoi: Decodable, Identifiable { var ma: String; var ten: String?; var tong: VdctSo?; var nguoi: [VdctSo]?; var pos: [VdctPos]?; var id: String { ma } }
    struct VdctBao: Decodable {
        struct Ky: Decodable { var start: String?; var end: String? }
        var ky: Ky?
        var theoNgayGui: Bool?
        var guiUocTinh: Double?
        var ngoai: VdctSo?
        var khoi: [VdctKhoi]?
    }
    struct VdctDon: Decodable, Identifiable {
        var id: String
        var orderId: String?
        var pos: String?
        var nguoi: String?
        var status: String?
        var tien: Double?
        var luc: String?
    }
    struct VdctDonBao: Decodable { var tong: Double?; var don: [VdctDon]? }

    static func vdctPath(start: String, end: String, pos: String) -> String {
        "/api/reports/van-don/chi-tiet?start=\(queryValue(start))&end=\(queryValue(end))&posIds=\(queryValue(pos))"
    }
    static func vdctDonPath(start: String, end: String, pos: String, cot: String, bp: String, nguoi: String?, offset: Int) -> String {
        var s = vdctPath(start: start, end: end, pos: pos) + "&cot=\(queryValue(cot))&bp=\(queryValue(bp))"
        if let nguoi, !nguoi.isEmpty { s += "&nguoi=\(queryValue(nguoi))" }
        if offset > 0 { s += "&offset=\(offset)" }
        return s
    }
}

enum VdctChu {
    /// Thứ tự cột và tên hiện trên màn; dòng nhỏ là chữ trong bảng của sếp.
    struct Cot: Identifiable { let ma: String; let ten: String; let cu: String; var id: String { ma } }
    static let cot: [Cot] = [
        .init(ma: "chuyenDi", ten: "Đơn chuyển đi", cu: "Tổng đơn xuất đi"),
        .init(ma: "daNhan", ten: "Đã nhận", cu: "Đơn thành công"),
        .init(ma: "dangGiao", ten: "Đang giao", cu: "Đang xử lý + vận chuyển"),
        .init(ma: "hoan", ten: "Hoàn", cu: "Tỉ lệ hoàn"),
        .init(ma: "daLen", ten: "Đơn đã lên", cu: "Tổng đơn chốt"),
        .init(ma: "daLenDaChuyen", ten: "Trong đó đã chuyển đi", cu: "Tổng đơn chuyển"),
    ]
    static func cap(_ s: API.VdctSo, _ ma: String) -> API.VdctCap? {
        switch ma {
        case "chuyenDi": s.chuyenDi
        case "daNhan": s.daNhan
        case "dangGiao": s.dangGiao
        case "hoan": s.hoan
        case "daLen": s.daLen
        case "daLenDaChuyen": s.daLenDaChuyen
        default: nil
        }
    }
    /// Tỉ lệ đi kèm cột (phần trăm, máy chủ tính). Cột đơn đã lên không có tỉ lệ riêng.
    static func tiLe(_ s: API.VdctSo, _ ma: String) -> API.VdctCap? {
        switch ma {
        case "daNhan": s.tiLe?.daNhan
        case "dangGiao": s.tiLe?.dangGiao
        case "hoan": s.tiLe?.hoan
        case "daLenDaChuyen": s.tiLe?.daChuyen
        default: nil
        }
    }
    /// Hoàn từ 7% tô đỏ (theo đơn); đã nhận không tô màu.
    static func hoanDo(_ s: API.VdctSo) -> Bool { (s.tiLe?.hoan?.don ?? 0) >= 7 }
    static func tenKhoi(_ k: API.VdctKhoi) -> String {
        if let t = k.ten, !t.isEmpty { return t }
        switch k.ma { case "sale": return "Sale"; case "cskh": return "CSKH"; case "mkt": return "MKT"; default: return k.ma.uppercased() }
    }
    /// Bản 34 (31/12/2026): dòng tổng của khối. Leader, Mentor chỉ có đơn của team: "Cả team Sale", không để như cả bộ phận.
    static func tongNhan(_ k: API.VdctKhoi, theoTeam: Bool) -> String {
        theoTeam ? "Cả team \(tenKhoi(k))" : "Cả \(tenKhoi(k))"
    }
    static func rong(theoTeam: Bool) -> String {
        theoTeam ? "Không có đơn của người trong team trong kỳ và POS đang chọn."
            : "Không có đơn của người Sale, CSKH, MKT trong kỳ và POS đang chọn."
    }
}

struct VdctMo: Identifiable {
    let tieuDe: String
    let cot: String
    let bp: String
    let nguoi: String?
    let pos: String
    var id: String { "\(cot)|\(bp)|\(nguoi ?? "")|\(pos)" }
}

struct VanDonChiTietKhoi: View {
    let start: String
    let end: String
    let pos: String

    @AppStorage("thp_hide_money") private var hideMoney = false
    @Environment(AuthModel.self) private var auth: AuthModel?
    @State private var bao: API.VdctBao?
    @State private var anKhoi = false
    @State private var loi: String?
    @State private var khoi = ""
    @State private var moRong: String?
    @State private var xemHet = false
    @State private var mo: VdctMo?

    private var key: String { "\(start)|\(end)|\(pos)" }

    var body: some View {
        Group {
            if anKhoi {
                EmptyView()
            } else if let bao {
                noiDung(bao)
            } else if let loi {
                Panel {
                    tieuDe
                    Text(loi).mtFont(.caption).foregroundStyle(Palette.muted)
                    Button("Tải lại") { Task { await tai() } }.buttonStyle(.bordered)
                }
            } else {
                Panel { tieuDe; ProgressView().frame(maxWidth: .infinity) }
            }
        }
        .task(id: key) { await tai() }
        .sheet(item: $mo) { m in MTFilterSheet(title: m.tieuDe) { VdctDonPhieu(start: start, end: end, mo: m) } }
    }

    private var tieuDe: some View {
        Text("Vận đơn theo người").mtFont(.cardHeader).foregroundStyle(Color.ink)
    }

    @ViewBuilder private func noiDung(_ b: API.VdctBao) -> some View {
        let cacKhoi = b.khoi ?? []
        Panel {
            tieuDe
            Text("Đơn chuyển đi, đã nhận, đang giao, hoàn tính theo ngày gửi hàng. Đơn đã lên tính theo ngày vào Chờ xác nhận, kể cả đơn hủy sau đó.")
                .mtFont(.caption).foregroundStyle(Palette.muted)
            if cacKhoi.isEmpty {
                Text(VdctChu.rong(theoTeam: auth?.me?.xemTheoTeam == true)).mtFont(.body).foregroundStyle(Palette.muted)
            } else {
                if cacKhoi.count > 1 {
                    Picker("Bộ phận", selection: $khoi) {
                        ForEach(cacKhoi) { k in Text(VdctChu.tenKhoi(k)).tag(k.ma) }
                    }
                    .pickerStyle(.segmented)
                }
                let k = cacKhoi.first(where: { $0.ma == khoi }) ?? cacKhoi[0]
                if let t = k.tong { dongTong(t, k) }
                let ds = k.nguoi ?? []
                ForEach(xemHet ? ds : Array(ds.prefix(8))) { n in theNguoi(n, k) }
                if ds.count > 8 {
                    Button(xemHet ? "Thu gọn" : "Xem hết \(ds.count) người") { withAnimation { xemHet.toggle() } }
                        .mtFont(.caption).frame(maxWidth: .infinity)
                }
            }
            if let ng = b.ngoai, (ng.chuyenDi?.don ?? 0) + (ng.daLen?.don ?? 0) > 0 {
                Text("Ngoài bảng: \(Fmt.int(ng.chuyenDi?.don ?? 0)) đơn chuyển đi, \(Fmt.int(ng.daLen?.don ?? 0)) đơn đã lên của người không có hậu tố SALE, CSKH, MKT.")
                    .mtFont(.caption).foregroundStyle(Palette.muted)
            }
        }
        .onChange(of: khoi) { _, _ in xemHet = false; moRong = nil }
    }

    private func dongTong(_ t: API.VdctSo, _ k: API.VdctKhoi) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(VdctChu.tongNhan(k, theoTeam: auth?.me?.xemTheoTeam == true)).mtFont(.body).bold()
            Spacer()
            Text(tomTat(t)).mtFont(.caption).monospacedDigit().foregroundStyle(VdctChu.hoanDo(t) ? Palette.bad : Color.inkSoft)
        }
    }

    private func tomTat(_ s: API.VdctSo) -> String {
        let don = "\(Fmt.int(s.chuyenDi?.don ?? 0)) đơn chuyển đi"
        let tien = hideMoney ? "•••" : Fmt.shortVnd(s.chuyenDi?.tien ?? 0)
        return "\(don) · \(tien) · hoàn \(MktCskhChu.tiLe(s.tiLe?.hoan?.don))"
    }

    @ViewBuilder private func theNguoi(_ n: API.VdctSo, _ k: API.VdctKhoi) -> some View {
        let dangMo = moRong == n.id
        VStack(alignment: .leading, spacing: 6) {
            Button { withAnimation { moRong = dangMo ? nil : n.id } } label: {
                HStack(alignment: .firstTextBaseline) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(n.ten ?? n.ma ?? "–").mtFont(.body).foregroundStyle(Color.ink).lineLimit(1)
                        Text(tomTat(n)).mtFont(.caption).monospacedDigit()
                            .foregroundStyle(VdctChu.hoanDo(n) ? Palette.bad : Palette.muted).lineLimit(1)
                    }
                    Spacer()
                    Image(systemName: dangMo ? "chevron.up" : "chevron.down").foregroundStyle(Palette.muted)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint(dangMo ? "Thu gọn" : "Mở đủ cột")
            if dangMo {
                ForEach(VdctChu.cot) { c in oSo(n, k, c) }
            }
            Divider()
        }
    }

    private func oSo(_ n: API.VdctSo, _ k: API.VdctKhoi, _ c: VdctChu.Cot) -> some View {
        let v = VdctChu.cap(n, c.ma)
        let tl = VdctChu.tiLe(n, c.ma)
        let do_ = c.ma == "hoan" && VdctChu.hoanDo(n)
        return Button {
            mo = VdctMo(tieuDe: "\(c.ten) · \(n.ten ?? "")", cot: c.ma, bp: k.ma, nguoi: n.ma, pos: pos)
        } label: {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(c.ten).mtFont(.body).foregroundStyle(Color.ink)
                    Text(c.cu).font(.caption2).foregroundStyle(Palette.muted)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 1) {
                    Text("\(Fmt.int(v?.don ?? 0)) đơn").mtFont(.body).monospacedDigit().foregroundStyle(do_ ? Palette.bad : Color.ink)
                    Text([c.ma == "chuyenDi" ? "Doanh số chuyển đi" : nil,
                          hideMoney ? "•••" : Fmt.shortVnd(v?.tien ?? 0),
                          tl.map { MktCskhChu.tiLe($0.don) }].compactMap { $0 }.joined(separator: " · "))
                        .mtFont(.caption).monospacedDigit().foregroundStyle(do_ ? Palette.bad : Palette.muted)
                }
            }
            .padding(.leading, 8)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    @MainActor private func tai() async {
        loi = nil
        do {
            let b: API.VdctBao = try await API.request(API.vdctPath(start: start, end: end, pos: pos))
            bao = b
            anKhoi = false
            if !(b.khoi ?? []).contains(where: { $0.ma == khoi }) { khoi = b.khoi?.first?.ma ?? "" }
        } catch {
            if MktCskhChu.an(error) || error is DecodingError { anKhoi = true; return }
            loi = LoadError.text(error) ?? "Chưa tải được bảng Vận đơn theo người."
        }
    }
}

/// Danh sách đơn sau một con số: 50 đơn một trang. `tong` luôn bằng con số vừa bấm.
struct VdctDonPhieu: View {
    let start: String
    let end: String
    let mo: VdctMo
    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var tong: Double?
    @State private var don: [API.VdctDon] = []
    @State private var loi: String?
    @State private var dangTai = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let tong {
                Text("\(Fmt.int(tong)) đơn").mtFont(.cardHeader)
                ForEach(don) { o in
                    VStack(alignment: .leading, spacing: 2) {
                        HStack {
                            Text([o.orderId, o.pos].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")).mtFont(.body).foregroundStyle(Color.ink)
                            Spacer()
                            Text(hideMoney ? "•••" : Fmt.shortVnd(o.tien ?? 0)).mtFont(.body).monospacedDigit()
                        }
                        Text([o.nguoi, o.status, o.luc.map { Fmt.dateTime($0) }].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
                            .mtFont(.caption).foregroundStyle(Palette.muted).lineLimit(1)
                    }
                    .padding(.vertical, 6)
                    Divider()
                }
                if Double(don.count) < tong {
                    Button(dangTai ? "Đang tải…" : "Tải thêm") { Task { await tai(them: true) } }
                        .buttonStyle(.bordered).disabled(dangTai).frame(maxWidth: .infinity)
                }
            } else if let loi {
                Text(loi).foregroundStyle(Palette.muted)
                Button("Tải lại") { Task { await tai(them: false) } }.buttonStyle(.bordered)
            } else {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .padding()
        .task { await tai(them: false) }
    }

    @MainActor private func tai(them: Bool) async {
        loi = nil; dangTai = true
        defer { dangTai = false }
        let off = them ? don.count : 0
        do {
            let b: API.VdctDonBao = try await API.request(API.vdctDonPath(start: start, end: end, pos: mo.pos, cot: mo.cot, bp: mo.bp, nguoi: mo.nguoi, offset: off))
            if them { don += b.don ?? [] } else { don = b.don ?? [] }
            tong = b.tong ?? Double(don.count)
        } catch {
            loi = LoadError.text(error) ?? "Chưa tải được danh sách đơn."
        }
    }
}
