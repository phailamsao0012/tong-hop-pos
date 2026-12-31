import SwiftUI

// Màn "Của tôi" cho tài khoản xem mình / team (plan quyền xem theo vai trò, anh duyệt 28/12; bản phác "Đúng hướng, làm tiếp").
// Số lấy từ GET /api/app/ca-nhan?so=1 (trường soThang) và GET /api/top (Top 1-2-3, anh thêm 28/12 17h09).
// Máy chủ cũ chưa có thì ẩn khối, không đoán số. Tên chỉ số xếp hạng lấy theo `ten` máy chủ trả (chủ hệ thống đổi được).

extension API {
    struct SoThangKpi: Decodable, Equatable { var mucTieu, denNay, phanTram: Double? }
    struct SoThang: Decodable, Equatable {
        var boPhan: String?
        var thang, start, end: String?
        var cach: [String: String]?
        var kpi: SoThangKpi?
        // Sale
        var doanhThu, donChot, giaTriDon, soDuocChia, tiLeChot, kpiTiLeChot, donHoan, tiLeHoan, donHuy, tiLeHuy: Double?
        // CSKH (không có tỉ lệ chốt)
        var cuocGoi, khongNgheMay, ghiChu, khachDangCam, khachChuaGhiChu, khachQua20Ngay, khachCanGoiLai: Double?
        // MKT
        var dtNew, donNew, soVe, chiPhi, roas, chiPhiMoiSo, donMkt, donCskhChot, tiLeCskhChotDon, tiLeCskhChotDoanhThu: Double?
        var kpiSoVe: SoThangKpi?
    }
    /// Chỉ đọc phần số tháng; phần hồ sơ cũ của /api/app/ca-nhan không cần ở màn này.
    struct CaNhanSo: Decodable {
        var soThang: SoThang?
        private enum K: String, CodingKey { case soThang }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            soThang = try? c.decodeIfPresent(SoThang.self, forKey: .soThang)
        }
    }
    struct TopSo: Decodable, Equatable { var doanhThu, don, giaTriDon, tiLeChot, soVe: Double? }
    struct TopDong: Decodable, Identifiable, Equatable {
        var hang: Int?
        var ten: String?
        var minh: Bool?
        var so: TopSo?
        var id_: String?
        var lyDo: String?
        var id: String { id_ ?? "\(hang ?? -1)|\(ten ?? "")" }
        private enum K: String, CodingKey { case hang, ten, minh, so, id, lyDo }
        init(hang: Int? = nil, ten: String? = nil, minh: Bool? = nil, so: TopSo? = nil, id: String? = nil, lyDo: String? = nil) {
            self.hang = hang; self.ten = ten; self.minh = minh; self.so = so; self.id_ = id; self.lyDo = lyDo
        }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            hang = (try? c.decodeIfPresent(Int.self, forKey: .hang)) ?? (try? c.decodeIfPresent(Double.self, forKey: .hang)).flatMap { $0.map(Int.init) }
            ten = try? c.decodeIfPresent(String.self, forKey: .ten)
            minh = try? c.decodeIfPresent(Bool.self, forKey: .minh)
            so = try? c.decodeIfPresent(TopSo.self, forKey: .so)
            id_ = try? c.decodeIfPresent(String.self, forKey: .id)
            lyDo = try? c.decodeIfPresent(String.self, forKey: .lyDo)
        }
    }
    struct TopBao: Decodable {
        var boPhan: String?
        var caBang: Bool?
        var chiSo, ten, donVi, cach: String?
        var toiThieu: Double?
        var start, end: String?
        var dong: [TopDong]?
        var minh: TopDong?
        var soNguoi: Double?
        /// Bản 34 (31/12/2026): máy chủ đã xếp hạng lại chỉ trong team của người xem (nhân viên, mentor, leader).
        var trongTeam: Bool?
    }

    static func caNhanSoPath(thang: String?) -> String {
        "/api/app/ca-nhan?so=1" + (thang.map { "&thang=\(queryValue($0))" } ?? "")
    }
    static func topPath(boPhan: String, start: String, end: String, pos: String) -> String {
        "/api/top?boPhan=\(queryValue(boPhan))&start=\(queryValue(start))&end=\(queryValue(end))&posIds=\(queryValue(pos))"
    }
}

enum CuaToiChu {
    /// Giá trị của dòng xếp hạng theo chỉ số máy chủ đặt.
    static func giaTri(_ d: API.TopDong, chiSo: String?) -> Double? {
        guard let s = d.so else { return nil }
        switch chiSo {
        case "doanhThu": return s.doanhThu
        case "don": return s.don
        case "giaTriDon": return s.giaTriDon
        case "tiLeChot": return s.tiLeChot
        case "soVe": return s.soVe
        default: return s.doanhThu ?? s.don ?? s.soVe
        }
    }
    static func chu(_ v: Double?, donVi: String?, hideMoney: Bool) -> String {
        guard let v else { return "–" }
        switch donVi {
        case "tien": return hideMoney ? "•••" : Fmt.shortVnd(v)
        case "phan_tram": return Fmt.pct(v)
        default: return Fmt.int(v)
        }
    }
    static func lyDo(_ s: String?) -> String? {
        switch s {
        case "chua_co_so": "chưa có số"
        case "chua_du_mau": "chưa đủ mẫu"
        default: nil
        }
    }
    /// "yyyy-MM" của tháng này hoặc tháng trước theo giờ Việt Nam.
    static func thang(truoc: Bool, now: Date = .now) -> String {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZone(identifier: "Asia/Ho_Chi_Minh")!
        let d = truoc ? (cal.date(byAdding: .month, value: -1, to: now) ?? now) : now
        let c = cal.dateComponents([.year, .month], from: d)
        return String(format: "%04d-%02d", c.year ?? 2026, c.month ?? 1)
    }
    /// Ô số theo bộ phận: (nhãn, giá trị chữ, dòng nhỏ, tô đỏ). Nhãn ghi rõ là số gì.
    static func o(_ s: API.SoThang, hideMoney: Bool) -> [(String, String, String, Bool)] {
        func t(_ v: Double?) -> String { hideMoney ? "•••" : Fmt.shortVnd(v) }
        func n(_ v: Double?) -> String { v.map(Fmt.int) ?? "–" }
        func p(_ v: Double?) -> String { MktCskhChu.tiLe(v) }
        switch s.boPhan {
        case "sale":
            return [("Số được chia", n(s.soDuocChia), "số khách chia cho tôi", false),
                    ("Đơn chốt", n(s.donChot), "giá trị đơn \(t(s.giaTriDon))", false),
                    ("Tỉ lệ chốt", p(s.tiLeChot), s.kpiTiLeChot.map { "KPI \(Fmt.pct($0))" } ?? "đơn chốt ÷ số được chia", (s.tiLeChot ?? 100) < 40),
                    ("Hoàn · hủy", "\(n(s.donHoan)) · \(n(s.donHuy))", "\(p(s.tiLeHoan)) · \(p(s.tiLeHuy)) đơn chốt", (s.tiLeHoan ?? 0) >= 7 || (s.tiLeHuy ?? 0) >= 5)]
        case "cskh":
            return [("Cuộc gọi (theo ghi chú Pancake)", n(s.cuocGoi), "\(n(s.khongNgheMay)) không nghe máy · \(n(s.ghiChu)) ghi chú", false),
                    ("Đơn chốt", n(s.donChot), "giá trị đơn \(t(s.giaTriDon))", false),
                    ("Khách cần gọi lại", n(s.khachCanGoiLai), "\(n(s.khachChuaGhiChu)) chưa ghi chú · \(n(s.khachQua20Ngay)) quá 20 ngày", false),
                    ("Hoàn · hủy", "\(n(s.donHoan)) · \(n(s.donHuy))", "\(p(s.tiLeHoan)) · \(p(s.tiLeHuy)) đơn chốt", (s.tiLeHoan ?? 0) >= 7 || (s.tiLeHuy ?? 0) >= 5)]
        case "mkt":
            return [("Chi phí quảng cáo", t(s.chiPhi), "ROAS \(s.roas.map { String(format: "%.1f", $0).replacingOccurrences(of: ".", with: ",") } ?? "–")", false),
                    ("Số về", n(s.soVe), "số chia cho Sale · \(t(s.chiPhiMoiSo))/số", false),
                    ("Đơn New", n(s.donNew), "\(n(s.donMkt)) đơn MKT", false),
                    ("CSKH chốt đơn của tôi", p(s.tiLeCskhChotDon), "\(n(s.donCskhChot)) đơn · \(p(s.tiLeCskhChotDoanhThu)) doanh thu", false)]
        default: return []
        }
    }
    /// Bản 34 (31/12/2026): tiêu đề khối Top. Máy chủ xếp trong team thì ghi "trong team", không để như số cả bộ phận.
    static func topTieuDe(caBang: Bool, trongTeam: Bool, tenBoPhan: String) -> String {
        if caBang { return trongTeam ? "Xếp hạng trong team" : "Xếp hạng" }
        return trongTeam ? "Top \(tenBoPhan) trong team" : "Top \(tenBoPhan)"
    }
    /// Dòng phạm vi dưới tiêu đề Top: tháng, team (khi xếp trong team), POS.
    static func topPhamVi(truoc: Bool, trongTeam: Bool, tenTeam: String, posLoc: String) -> String {
        let phan: [String?] = [truoc ? "Tháng trước" : "Tháng này", trongTeam ? "chỉ người trong \(tenTeam)" : nil, posLoc.isEmpty ? "mọi POS" : "POS đang chọn"]
        return phan.compactMap { $0 }.joined(separator: " · ")
    }
    /// Số lớn trên thẻ xanh.
    static func chinh(_ s: API.SoThang) -> (String, Double?) {
        switch s.boPhan {
        case "mkt": ("Doanh thu MKT của tôi (DT New)", s.dtNew)
        case "cskh": ("Doanh thu CSKH của tôi", s.doanhThu)
        default: ("Doanh thu chốt của tôi", s.doanhThu)
        }
    }
}

/// Mục đầu thanh dưới của tài khoản giới hạn ("cua-toi" / "team").
struct CuaToiHome: View {
    @Environment(AppNav.self) private var nav
    var body: some View {
        @Bindable var nav = nav
        NavigationStack(path: $nav.overviewPath) {
            CuaToiTrang().appRoutes()
        }
    }
}

struct CuaToiTrang: View {
    @Environment(AuthModel.self) private var auth
    @Environment(AppNav.self) private var nav
    enum Muc: String, CaseIterable, Identifiable { case team = "Team", toi = "Của tôi", hang = "Xếp hạng"; var id: String { rawValue } }
    @State private var muc: Muc = .team
    @State private var truoc = false

    @Environment(\.accessibilityReduceMotion) private var reduce
    @State private var daXemTeam = false
    private var pv: API.PhamVi? { auth.me?.phamVi }
    private var laTeam: Bool { pv?.xem == "team" }
    private var boPhan: String { pv?.boPhan ?? "" }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: MT.cardGap) {
                dau
                if laTeam {
                    Picker("Xem", selection: $muc) { ForEach(Muc.allCases) { Text($0.rawValue).tag($0) } }
                        .pickerStyle(.segmented)
                }
                Picker("Tháng", selection: $truoc) { Text("Tháng này").tag(false); Text("Tháng trước").tag(true) }
                    .pickerStyle(.segmented)
                switch laTeam ? muc : .toi {
                case .team: EmptyView()
                case .toi:
                    SoThangKhoi(thang: CuaToiChu.thang(truoc: truoc))
                    if ["sale", "cskh", "mkt"].contains(boPhan) { TopKhoi(boPhan: boPhan, truoc: truoc, caBang: false) }
                    if pv?.muc?.contains("voucher") == true {
                        Button { nav.push(.page("voucher")) } label: {
                            Panel {
                                HStack {
                                    Image(systemName: "qrcode.viewfinder").foregroundStyle(Palette.mtBrandPrimary)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text("Kiểm mã voucher").mtFont(.cardHeader).foregroundStyle(Color.ink)
                                        Text("Gõ hoặc quét mã trên tờ quà").mtFont(.caption).foregroundStyle(Palette.muted)
                                    }
                                    Spacer()
                                    Image(systemName: "chevron.right").foregroundStyle(Palette.muted)
                                }
                            }
                        }.buttonStyle(.plain)
                    }
                case .hang: TopKhoi(boPhan: boPhan, truoc: truoc, caBang: true)
                }
                // Bản 32 (Mac kiểm 28/12): khối Team dựng một lần rồi giữ, sang Của tôi / Xếp hạng chỉ ẩn đi; quay lại Team
                // không tải lại bảng, không nháy khung xám.
                if laTeam && daXemTeam {
                    let on = muc == .team
                    teamKhoi
                        .frame(height: on ? nil : 0, alignment: .top).clipped()
                        .opacity(on ? 1 : 0).allowsHitTesting(on).accessibilityHidden(!on)
                }
            }
            .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 24)
            // Bản 32: đổi Team / Của tôi / Xếp hạng thì thay khối ngay, không mờ chồng (Mac kiểm 28/12: mờ chồng làm khối Team
            // lấp ló và chữ hai lớp). Số trong từng khối vẫn chạy mượt.
            .onChange(of: muc, initial: true) { _, m in if m == .team { daXemTeam = true } }
        }
        .background { NenTren() }
        .navigationTitle(laTeam ? "Team" : "Của tôi").navigationBarTitleDisplayMode(.inline).brandNav()
    }

    private var dau: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("Xin chào").mtFont(.caption).foregroundStyle(Color.inkSoft)
            Text(auth.me?.displayName ?? "").coChu(20, .bold).foregroundStyle(Color.ink)
            Text([pv?.tenBoPhan, pv?.team.compactMap(\.ten).first].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
                .mtFont(.caption).foregroundStyle(Color.inkSoft)
        }.chuTrenNen()
    }

    @ViewBuilder private var teamKhoi: some View {
        switch boPhan {
        case "sale", "cskh":
            // Máy chủ đã thu staff-compare về team của leader / mentor.
            CompareView(team: boPhan, embedded: true, mode: .table)
        case "mkt":
            Panel {
                Text("Người trong team MKT").mtFont(.cardHeader)
                Text("Số của từng marketer trong team nằm ở mục MKT.").mtFont(.caption).foregroundStyle(Palette.muted)
                Button("Mở mục MKT") { nav.main = .mkt }.buttonStyle(.bordered)
            }
        default:
            Panel { Text("Tài khoản chưa rõ bộ phận.").foregroundStyle(Palette.muted) }
        }
    }
}

struct SoThangKhoi: View {
    let thang: String
    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var so: API.SoThang?
    @State private var an = false
    @State private var loi: String?
    @State private var giaiThich = false

    /// Bản 32 (Mac kiểm 28/12): số đã tải lần trước theo tháng. Quay lại "Của tôi" hiện ngay số cũ rồi tải lại ngầm, không nháy khung xám.
    nonisolated(unsafe) static var nho: [String: API.SoThang] = [:]
    init(thang: String) {
        self.thang = thang
        _so = State(initialValue: Self.nho[thang])
    }

    var body: some View {
        Group {
            if an {
                Panel { Text("Chưa có số tháng của bạn. Máy chủ chưa trả số này, hoặc tài khoản chưa nối với người trên POS.").mtFont(.caption).foregroundStyle(Palette.muted) }
            } else if let so { noiDung(so) }
            else if let loi {
                Panel {
                    Text(loi).mtFont(.caption).foregroundStyle(Palette.muted)
                    Button("Tải lại") { Task { await tai() } }.buttonStyle(.bordered)
                }
            } else { TheXanhCho() }
        }
        .task(id: thang) { await tai() }
        .sheet(isPresented: $giaiThich) {
            MTFilterSheet(title: "Cách tính") { MktCskhGiaiThich(dinhNghia: so?.cach ?? [:]) }
        }
    }

    @ViewBuilder private func noiDung(_ s: API.SoThang) -> some View {
        let (nhan, v) = CuaToiChu.chinh(s)
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("\(nhan) · tháng \(s.thang.map { String($0.suffix(2)) } ?? "")").font(.footnote).opacity(0.85)
                Spacer()
                Button { giaiThich = true } label: { Image(systemName: "info.circle") }.accessibilityLabel("Cách tính")
            }
            Text(hideMoney ? "•••" : Fmt.shortVnd(v)).coChu(34, .bold).monospacedDigit().rolling(hideMoney ? "" : Fmt.shortVnd(v))
            if let k = s.kpi, let muc = k.mucTieu {
                ProgressView(value: min(max((k.phanTram ?? 0) / 100, 0), 1)).tint(Color(red: 0.73, green: 0.89, blue: 0.48))
                Text("KPI tháng \(hideMoney ? "•••" : Fmt.shortVnd(muc)) · đạt \(MktCskhChu.tiLe(k.phanTram))" + (k.denNay.map { " · đến hôm nay cần \(hideMoney ? "•••" : Fmt.shortVnd($0))" } ?? ""))
                    .font(.caption).opacity(0.9)
            } else {
                Text("Chưa đặt KPI tháng.").font(.caption).opacity(0.9)
            }
        }
        .foregroundStyle(.white)
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 22).fill(Palette.mtBrandPrimary))
        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
            ForEach(Array(CuaToiChu.o(s, hideMoney: hideMoney).enumerated()), id: \.offset) { _, o in
                VStack(alignment: .leading, spacing: 2) {
                    Text(o.0).mtFont(.caption).foregroundStyle(Palette.muted).lineLimit(2)
                    Text(o.1).coChu(22, .bold).monospacedDigit().foregroundStyle(o.3 ? Palette.bad : Color.ink)
                    Text(o.2).font(.caption2).foregroundStyle(Palette.muted).lineLimit(2)
                }
                .padding(12).frame(maxWidth: .infinity, minHeight: 92, alignment: .topLeading).cardSurface()
            }
        }
        if let st = s.start, let en = s.end {
            Text("Số của chính bạn, từ \(Fmt.day(st)) đến \(Fmt.day(en)).").mtFont(.caption).foregroundStyle(Color.inkSoft).chuTrenNen()
        }
    }

    @MainActor private func tai() async {
        loi = nil
        do {
            let b: API.CaNhanSo = try await API.request(API.caNhanSoPath(thang: thang))
            so = b.soThang; an = b.soThang == nil
            if let v = b.soThang { Self.nho[thang] = v }
        } catch {
            if MktCskhChu.an(error) { an = true; return }
            loi = LoadError.text(error) ?? "Chưa tải được số tháng của bạn."
        }
    }
}

/// Top 1-2-3 của bộ phận (nhân viên) hoặc cả bảng (leader, mentor). 403/404 thì ẩn.
struct TopKhoi: View {
    let boPhan: String
    let truoc: Bool
    let caBang: Bool
    @Environment(AppNav.self) private var nav
    @Environment(AuthModel.self) private var auth: AuthModel?
    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var bao: API.TopBao?
    @State private var an = false
    @State private var loi: String?

    /// Bản 32: Top đã tải lần trước (màn nhân viên: mọi POS nên khoá không phụ thuộc POS). Bảng của leader lọc POS nên không lấy sẵn.
    nonisolated(unsafe) static var nho: [String: API.TopBao] = [:]
    init(boPhan: String, truoc: Bool, caBang: Bool) {
        self.boPhan = boPhan; self.truoc = truoc; self.caBang = caBang
        _bao = State(initialValue: caBang ? nil : Self.nho["\(boPhan)|\(truoc)"])
    }

    private var ky: (String, String) { (truoc ? Period.last : Period.month).range }
    /// Màn nhân viên: Top cùng phạm vi với số "Của tôi" (mọi POS). Bảng đầy đủ của leader, mentor theo POS đang chọn.
    private var posLoc: String { caBang ? nav.pos : "" }
    private var key: String { "\(boPhan)|\(truoc)|\(posLoc)" }

    var body: some View {
        Group {
            if an { EmptyView() }
            else if let bao { noiDung(bao) }
            else if let loi {
                Panel {
                    Text(loi).mtFont(.caption).foregroundStyle(Palette.muted)
                    Button("Tải lại") { Task { await tai() } }.buttonStyle(.bordered)
                }
            } else { Skeleton(height: 120) }
        }
        .task(id: key) { await tai() }
    }

    @ViewBuilder private func noiDung(_ b: API.TopBao) -> some View {
        let ten = b.ten ?? "chỉ số đang đặt"
        let ds = b.dong ?? []
        // Bản 34: máy chủ cũ chưa gửi trongTeam thì theo phạm vi tài khoản (Leader, Mentor xem theo team).
        let trongTeam = b.trongTeam ?? (auth?.me?.xemTheoTeam == true)
        let tenTeam = trongTeam && auth?.me?.xemTheoTeam == true ? PhamViChu.tenTeam(auth?.me?.phamVi) : "team"
        Panel {
            HStack(alignment: .firstTextBaseline) {
                Text(CuaToiChu.topTieuDe(caBang: b.caBang == true, trongTeam: trongTeam, tenBoPhan: tenBoPhan)).mtFont(.cardHeader)
                Spacer()
                Text("theo \(ten.lowercased())").mtFont(.caption).foregroundStyle(Palette.muted)
            }
            Text(CuaToiChu.topPhamVi(truoc: truoc, trongTeam: trongTeam, tenTeam: tenTeam, posLoc: posLoc))
                .font(.caption2).foregroundStyle(Palette.muted)
            if b.caBang == true {
                ForEach(ds) { d in dongBang(d, b) }
            } else {
                HStack(alignment: .top, spacing: 6) {
                    ForEach(ds.filter { ($0.hang ?? 9) <= 3 }.prefix(3)) { d in
                        VStack(spacing: 2) {
                            Text("\(d.hang ?? 0)").font(.caption.bold()).foregroundStyle(.white)
                                .frame(width: 24, height: 24).background(Circle().fill(mau(d.hang)))
                            Text(d.ten ?? "–").mtFont(.caption).bold().lineLimit(1)
                            Text(CuaToiChu.chu(CuaToiChu.giaTri(d, chiSo: b.chiSo), donVi: b.donVi, hideMoney: hideMoney))
                                .font(.caption).monospacedDigit().foregroundStyle(Palette.muted)
                        }.frame(maxWidth: .infinity)
                    }
                }
            }
            hangCuaToi(b)
            if let c = b.cach, !c.isEmpty { Text(c).font(.caption2).foregroundStyle(Palette.muted) }
        }
        // Bản 32: đổi tháng hoặc POS thì dòng xếp hạng trượt về chỗ mới thay vì nhảy.
        .animation(.snappy(duration: 0.3), value: ds.map(\.id))
    }

    private var tenBoPhan: String { switch boPhan { case "sale": "Sale"; case "cskh": "CSKH"; case "mkt": "MKT"; default: "" } }
    private func mau(_ h: Int?) -> Color {
        switch h { case 1: Color(red: 0.79, green: 0.64, blue: 0.15); case 2: Color(red: 0.60, green: 0.65, blue: 0.63); default: Color(red: 0.73, green: 0.47, blue: 0.24) }
    }

    @ViewBuilder private func hangCuaToi(_ b: API.TopBao) -> some View {
        if let m = b.minh ?? b.dong?.first(where: { $0.minh == true }) {
            HStack {
                Text("Hạng của tôi").mtFont(.body).bold().foregroundStyle(Palette.mtBrandPrimary)
                Spacer()
                Text([m.hang.map { "\($0)" + (b.soNguoi.map { "/\(Fmt.int($0))" } ?? "") } ?? CuaToiChu.lyDo(m.lyDo) ?? "–",
                      CuaToiChu.chu(CuaToiChu.giaTri(m, chiSo: b.chiSo), donVi: b.donVi, hideMoney: hideMoney)].joined(separator: " · "))
                    .mtFont(.body).monospacedDigit()
            }
            .padding(.horizontal, 10).padding(.vertical, 7)
            .background(RoundedRectangle(cornerRadius: 10).fill(Palette.mtBrandPrimary.opacity(0.08)))
        }
    }

    private func dongBang(_ d: API.TopDong, _ b: API.TopBao) -> some View {
        HStack {
            Text(d.hang.map { "\($0)." } ?? "–").monospacedDigit().frame(width: 32, alignment: .leading).foregroundStyle(Palette.muted)
            Text(d.ten ?? "–").mtFont(.body).bold(d.minh == true).lineLimit(1)
            Spacer()
            Text(d.hang == nil ? (CuaToiChu.lyDo(d.lyDo) ?? "–") : CuaToiChu.chu(CuaToiChu.giaTri(d, chiSo: b.chiSo), donVi: b.donVi, hideMoney: hideMoney))
                .mtFont(.body).monospacedDigit()
        }
        .padding(.vertical, 4)
    }

    @MainActor private func tai() async {
        loi = nil
        let (s, e) = ky
        do {
            bao = try await API.request(API.topPath(boPhan: boPhan, start: s, end: e, pos: posLoc))
            if !caBang, let b = bao { Self.nho["\(boPhan)|\(truoc)"] = b }
            an = false
        } catch {
            if MktCskhChu.an(error) || error is DecodingError { an = true; return }
            loi = LoadError.text(error) ?? "Chưa tải được bảng xếp hạng."
        }
    }
}
