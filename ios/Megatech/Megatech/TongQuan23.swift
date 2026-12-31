import SwiftUI

// Tổng quan bản 23 (plan 2026-12-23-nut-icon-app, mục D1): thẻ xanh Doanh thu công ty, kỳ, tám ô hay dùng, bốn bộ phận, cần chú ý.

/// Doanh thu công ty = tổng `total.revenue` của các POS ở /api/reports/pancake-ref (cùng cách với bot Tổng quan).
/// KHÔNG lấy Sale cộng CSKH. So kỳ trước chỉ khi máy chủ báo đã cắt cùng giờ (prevCutoff).
enum DoanhThuCongTy {
    static func tong(_ rows: [API.RefPos]) -> Double { rows.reduce(0) { $0 + $1.part.total.revenue } }
    /// (số kỳ này, chênh so kỳ trước hoặc nil khi không so được cùng giờ).
    static func tinh(_ r: API.PancakeRef) -> (Double, Double?) {
        let now = tong(r.current)
        guard r.prevCutoff == true, !r.previous.isEmpty else { return (now, nil) }
        return (now, now - tong(r.previous))
    }
    /// Đơn chốt cộng dồn theo giờ (đường nhỏ ở góc thẻ).
    static func congDon(_ hourly: [API.Shift.Hour]) -> [Double] {
        var s = 0.0
        return hourly.map { s += $0.closed; return s }
    }
}

/// Số của thẻ xanh gắn với khoá bộ lọc (kỳ, POS…): đổi bộ lọc thì số cũ không đứng dưới tên bộ lọc mới.
/// Mọi thẻ xanh dùng chung: khoá khác → khung xương; tải lỗi cùng khoá → giữ số cũ; khác khoá → "—" bấm để thử lại.
struct SoKhoa<T> {
    var khoa: String
    var so: T
    func cua(_ k: String) -> T? { khoa == k ? so : nil }
}
extension Optional {
    /// Số của đúng khoá này, hoặc nil.
    func cua<T>(_ k: String) -> T? where Wrapped == SoKhoa<T> { self?.cua(k) }
}

/// Bộ nhớ tạm của thẻ Doanh thu công ty: mở lại tab trong 60 giây không tải lại; đường hôm qua tải một lần mỗi ngày mỗi POS.
@MainActor enum BoNhoTheXanh {
    static var ref: [String: (Date, API.PancakeRef)] = [:]
    static var qua: [String: [Double]] = [:]
    /// Bản 34 (31/12/2026): tài khoản (userId) máy chủ đã trả 403 cho số cả công ty: thẻ xanh và khối tham chiếu Pancake ẩn hẳn, không gọi lại.
    static var dong: Set<String> = []
    /// Đăng xuất, đổi tài khoản, thoát số ảo: bỏ hết số đã nhớ.
    static func xoa() { ref = [:]; qua = [:]; dong = []; SoThangKhoi.nho = [:]; TopKhoi.nho = [:] }  // bản 32: xoá cả số "Của tôi" và Top đã nhớ khi đổi tài khoản
}

/// Thẻ xanh đầu Tổng quan.
struct TheDoanhThuCongTy: View {
    let period: Period
    let pos: String
    /// Số bộ phận của đúng bộ lọc đang xem (nil khi đang tải bộ lọc mới).
    let sections: API.Sections?
    /// Tăng mỗi lượt kéo xuống tải lại.
    var lamMoi = 0
    @Environment(AuthModel.self) private var auth
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var ref: SoKhoa<API.PancakeRef>?
    @State private var duong: SoKhoa<([Double], [Double])>?
    @State private var loiKhoa: String?
    @State private var thuLai = 0
    @State private var daLamMoi = 0
    /// Bản 25: lượt Thử lại đã chạy; chỉ lượt thử lại mới tải ép, sau đó đổi bộ lọc vẫn dùng bộ nhớ 60 giây.
    @State private var daThuLai = 0
    /// Bản 25: số đang hiện là số đã nhớ từ lúc này (tải lỗi hay đang tải lại), hiện "số lúc HH:mm".
    @State private var cu: SoKhoa<Date>?
    /// Bản 25: lượt tải lại tự động khi mở lại app / số bộ phận vừa về: chỉ một lượt gọi.
    @State private var motLuot = false
    /// Bản 34: số cả công ty không mở cho tài khoản này (giới hạn theo team, hoặc máy chủ trả 403): thẻ ẩn hẳn.
    @State private var dong = false
    @Environment(\.scenePhase) private var phase
    /// Bản 29 (A4, A5): tăng mỗi lần thẻ nhận số mới sau một lượt tải ép (kéo tải lại, thử lại, tự tải lại) lúc thẻ đang được xem:
    /// vệt sáng quét một lượt, nền chuyển nhẹ rồi đứng yên. Mở lại tab lấy số đã nhớ thì không tăng.
    @State private var nhip = 0
    /// Mục thanh dưới chứa thẻ này (nil: ngoài thanh dưới).
    @Environment(\.mainTab) private var tab
    /// Bản 25: khoá có cả ngày của kỳ: app nằm nền qua đêm, mở lại là khoá đổi, ô tự tải lại, số hôm qua không khớp khoá mới.
    private var key: String { "\(period.khoa)|\(period.range.0)|\(period.range.1)|\(pos)" }
    private var hom: Bool { period == .today }

    var body: some View {
        if dong || auth.me?.khongSoCongTy == true || BoNhoTheXanh.dong.contains(auth.me?.userId ?? "") {
            // Bản 34 (31/12/2026): Leader, Mentor không có Doanh thu công ty; không khung lỗi, không "Bấm để thử lại".
            EmptyView()
        } else {
            the
        }
    }

    @ViewBuilder private var the: some View {
        let so = ref.cua(key).map(DoanhThuCongTy.tinh)
        let loi = so == nil && loiKhoa == key
        let d = duong.cua(key)
        // Bản 29 (A8): số ghim lên đầu màn khi thẻ cuộn khuất: đúng chuỗi đang hiện trên thẻ, kèm kỳ và POS đang lọc.
        // Đang tải hoặc lỗi (so == nil) thì không ghim.
        let phamVi = "\(period.title) · \(pos.isEmpty ? "Mọi POS" : (PosBreakdown.short[pos] ?? pos))"
        let ghim = so.map { SoGhim(nhan: "Doanh thu công ty", so: Fmt.shortMoney($0.0), phamVi: phamVi) }
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 8) {
                VStack(alignment: .leading, spacing: 6) {
                    TheXanhNhan(text: "Doanh thu công ty")
                    if loi {
                        Button { thuLai += 1 } label: {
                            HStack(spacing: 8) {
                                TheXanhSo(value: "—", money: false)
                                Text("Bấm để thử lại").coChu(13.5, .semibold).foregroundStyle(.white)
                            }
                        }.buttonStyle(.bam).accessibilityLabel("Chưa tải được Doanh thu công ty, bấm để thử lại")
                    } else {
                        NavigationLink(value: Route.overviewRef) {
                            TheXanhSo(value: so.map { Fmt.shortMoney($0.0) } ?? "000 tr", so: so?.0, khoa: key, dang: { Fmt.shortMoney($0) })
                                .redacted(reason: so == nil ? .placeholder : [])
                        }.buttonStyle(.theBam).disabled(so == nil)
                            .accessibilityLabel("Doanh thu công ty, \(so.map { Fmt.shortMoney($0.0) } ?? "đang tải"), mở số theo POS")
                        // Bản 25: "số lúc" chỉ hiện khi lượt tải đã lỗi (không hiện lúc đang tải, thẻ không nhảy cao thấp).
                        if so != nil, loiKhoa == key, let t = cu.cua(key) {
                            Text(TaiLaiDoanhThu.soLuc(t)).coChu(12, .medium).foregroundStyle(.white.opacity(0.85))
                        }
                    }
                }
                Spacer(minLength: 0)
                if hom, let d { TheXanhDuong(nay: d.0, qua: d.1).frame(width: 130, height: 50).padding(.top, 30) }
            }
            // Bản 32: chiều cao hàng số cố định, có hay không có đường hôm nay (đổi Hôm nay / Tháng) thẻ không đổi cao.
            .frame(minHeight: 80, alignment: .top)
            if let c = so?.1 {
                TheXanhSoSanh(delta: (c >= 0 ? "+" : "−") + Fmt.shortMoney(abs(c)), note: hom ? "so cùng giờ hôm qua" : "so cùng thời điểm kỳ trước", good: c >= 0)
                    .foregroundStyle(.white)
                    .id(key)
            } else if !loi {
                // Bản 32 (Mac kiểm 28/12): đang tải kỳ mới thì giữ chỗ dòng so sánh (khung xám), thẻ không co lại rồi xô thanh kỳ bên dưới,
                // và không để số chênh của kỳ cũ nằm dưới nhãn kỳ mới.
                TheXanhSoSanh(delta: "+0,00 tr", note: hom ? "so cùng giờ hôm qua" : "so cùng thời điểm kỳ trước")
                    .foregroundStyle(.white).redacted(reason: .placeholder)
            }
            TheXanhChan(items: chan).padding(.top, 6)
        }
        .theXanh(nhip: nhip)
        .ghimKhiCuon(ghim)
        .task(id: "\(key)|\(lamMoi)|\(thuLai)") {
            let ep = lamMoi != daLamMoi || thuLai != daThuLai
            daLamMoi = lamMoi; daThuLai = thuLai
            await load(force: ep)
        }
        // Bản 25: đang lỗi mà mở lại app, hay số bộ phận vừa về, thì tự tải lại một lượt.
        .onChange(of: phase) { _, p in
            if p == .active, TaiLaiDoanhThu.nenTaiLai(loiKhoa: loiKhoa, key: key) { motLuot = true; thuLai += 1 }
        }
        .onChange(of: sections == nil) { _, rong in
            if !rong, TaiLaiDoanhThu.nenTaiLai(loiKhoa: loiKhoa, key: key) { motLuot = true; thuLai += 1 }
        }
    }

    private var chan: [TheXanhO] {
        let s = sections
        func o(_ d: CompanyDept, _ v: Double?) -> TheXanhO {
            let text = "\(d.title) \(v.map { Fmt.shortMoney($0) } ?? "…")"
            return TheXanhO(icon: d == .sale ? "so_phone_calling_rounded" : "so_headphones_round_sound", text: text,
                            route: d.canOpen(auth.me) ? Route.dept(d, period: period, pos: pos, product: nav?.product ?? "all") : nil,
                            label: "Doanh thu \(d.title) \(v.map { Fmt.shortMoney($0) } ?? "đang tải")")
        }
        return [o(.sale, s?.sale.net), o(.cskh, s?.cskh.net)]
    }

    @MainActor private func load(force: Bool) async {
        let k = key, r = period.range, ids = pos.isEmpty ? [] : [pos], uid = auth.me?.userId ?? ""
        if !force, let (t, v) = BoNhoTheXanh.ref[k], Date.now.timeIntervalSince(t) < Freshness.window {
            ref = SoKhoa(khoa: k, so: v); cu = nil
        } else {
            // Số đã nhớ cùng bộ lọc, cùng ngày (kể cả quá hạn): giữ số kèm "số lúc", không đổi thành "—".
            if let (t, v) = BoNhoTheXanh.ref[k], TaiLaiDoanhThu.giuSoCu(luc: t) { ref = SoKhoa(khoa: k, so: v); cu = SoKhoa(khoa: k, so: t) }
            let toiDa = motLuot ? 1 : TaiLaiDoanhThu.toiDa
            motLuot = false
            if loiKhoa == k { loiKhoa = nil }
            do {
                let v = try await TaiLaiDoanhThu.chay(
                    toiDa: toiDa,
                    // Cùng bộ lọc đang có lượt chạy (kể cả lượt tải sẵn lúc mở khoá) thì chờ chung, không gọi thêm.
                    lay: { try await DoanhThuChung.ref.lay("\(uid)|\(k)") { try await API.pancakeRef(start: r.0, end: r.1, posIds: ids) } },
                    ngu: { try await Task.sleep(for: .seconds($0)) },
                    ghi: { lan, e, giay in print("[DTCT] luot \(lan) loi \(TaiLaiDoanhThu.maLoi(e)) sau \(String(format: "%.1f", giay)) giay") }
                )
                // self là bản chụp của view: kiểm lượt tải bị huỷ (đổi bộ lọc huỷ task cũ), không so k với key.
                guard !Task.isCancelled else { return }
                ref = SoKhoa(khoa: k, so: v); loiKhoa = nil; cu = nil
                BoNhoTheXanh.ref[k] = (.now, v)
                // Bản 29 (A4, A5): số mới về sau một lượt tải ép thì báo cho thẻ. Chỉ báo khi thẻ đang được xem (app đang mở,
                // đúng mục thanh dưới): không hiệu ứng nào bắt đầu lúc tab bị che hay app ở nền.
                if force, UIApplication.shared.applicationState == .active, tab == nil || nav == nil || nav?.main == tab { nhip += 1 }
                #if DEBUG
                // Lượt chụp ảnh: số đã nhớ lùi 40 phút rồi tải lại (MEGATECH_DEMO_REF_CU=1, đi cùng REF_LOI=tu2).
                if ProcessInfo.processInfo.environment["MEGATECH_DEMO_REF_CU"] == "1", thuLai == 0 {
                    BoNhoTheXanh.ref[k] = (Date.now.addingTimeInterval(-2400), v)
                    try? await Task.sleep(for: .seconds(1))
                    thuLai += 1
                }
                #endif
            } catch {
                if !Task.isCancelled, ChanQuyen.la403(error) {
                    // Bản 34: 403 là số không mở cho tài khoản này, không phải lỗi mạng: ẩn thẻ, không hiện Thử lại.
                    BoNhoTheXanh.dong.insert(uid); dong = true
                    print("[DTCT] 403, an the")
                    return
                }
                if !Task.isCancelled {
                    loiKhoa = k
                    print("[DTCT] dung, hien nut thu lai: \(TaiLaiDoanhThu.maLoi(error))")
                }
            }
        }
        guard hom, auth.me?.canView("shift") ?? false else { duong = nil; return }
        let hq = VNDate.string(Date.now.addingTimeInterval(-86_400))
        let kq = "\(hq)|\(pos)"
        async let a = try? API.shift(date: r.0, shift: "day", posIds: ids)
        let qua: [Double]
        if let c = BoNhoTheXanh.qua[kq] { qua = c } else {
            qua = (try? await API.shift(date: hq, shift: "day", posIds: ids)).map { DoanhThuCongTy.congDon($0.hourly) } ?? []
            guard !Task.isCancelled else { return }
            if !qua.isEmpty { BoNhoTheXanh.qua[kq] = qua }
        }
        guard let x = await a, !Task.isCancelled else { return }
        var nay = DoanhThuCongTy.congDon(x.hourly)
        // Hôm nay chỉ vẽ tới giờ hiện tại, theo giờ Việt Nam.
        if x.isToday {
            var cal = Calendar(identifier: .gregorian); cal.timeZone = VNDate.tz
            let h = cal.component(.hour, from: .now)
            let upto = x.hourly.firstIndex { Int($0.hour.prefix(2)) ?? 0 > h } ?? x.hourly.count
            nay = Array(nay.prefix(max(0, upto)))
        }
        duong = SoKhoa(khoa: k, so: (nay, qua))
    }
}

/// Chọn kỳ: Hôm nay, 7 ngày, Tháng, Khác. Bản 26 phần 3 (E3): "Khác" mở thẳng tấm Bộ lọc kiểu Khối (bỏ PhieuKhac);
/// trang có Bộ lọc thì truyền pos / product / team để tấm có đủ khối; không thì tấm chỉ có khối Kỳ.
struct ThanhKy: View {
    @Binding var period: Period
    var pos: Binding<String>? = nil
    var product: Binding<String>? = nil
    var team = false
    @Environment(AuthModel.self) private var auth: AuthModel?
    @State private var khac = false
    @State private var chonNgay = false
    private var teamAllowed: Bool {
        team && ["sale-teams", "cskh-teams", "van-don"].contains { auth?.me?.canView($0) == true }
    }
    private var chon: String {
        switch period {
        case .today: return "today"
        case .week: return "week"
        case .month: return "month"
        default: return "khac"
        }
    }
    var body: some View {
        let khacTen = chon == "khac" ? period.title : "Khác"
        MTSegmentedControl(selection: Binding(get: { chon }, set: { v in
            switch v {
            case "today": period = .today
            case "week": period = .week
            case "month": period = .month
            default: khac = true
            }
        }), options: [("today", "Hôm nay"), ("week", "7 ngày"), ("month", "Tháng"), ("khac", khacTen)])
        .sheet(isPresented: $khac) {
            ScopeFilterSheet(period: $period, periodOptions: Period.quick, pos: pos, product: product, team: teamAllowed)
        }
        #if DEBUG
        // Lượt chụp ảnh (số ảo): MEGATECH_DBG_LOC=khac mở tấm của nút Khác; =chon-ngay mở tấm Chọn ngày.
        .task {
            let m = ProcessInfo.processInfo.environment["MEGATECH_DBG_LOC"]
            guard m == "khac" || m == "chon-ngay", !DebugLoc.daMo else { return }
            try? await Task.sleep(for: .milliseconds(1500))
            guard !DebugLoc.daMo else { return }
            DebugLoc.daMo = true
            if m == "khac" { khac = true } else { chonNgay = true }
        }
        .sheet(isPresented: $chonNgay) { CustomRangeSheet(initial: period.range) { period = .custom($0, $1) } }
        #endif
    }
}

/// Tám ô hay dùng (Tổng quan): chỉ hiện trang tài khoản được xem; ô cuối "Xem tất cả" cố định; tuỳ chỉnh lưu theo tài khoản trên máy.
struct LuoiChucNang: View {
    let me: API.Me
    var pos = ""
    var period: Period = .today
    @State private var tatCa = false
    @Environment(AppNav.self) private var nav
    @AppStorage("thp_o_hay_dung") private var luu = ""

    struct O: Identifiable, Equatable {
        let id: String; let title: String; let icon: String; let route: Route
        static func == (a: O, b: O) -> Bool { a.id == b.id }
    }
    /// Mọi ô tài khoản này được mở, theo thứ tự mặc định.
    static func tatCa(_ me: API.Me, pos: String, period: Period, coBot: Bool = true, coVoucher: Bool = false) -> [O] {
        let r = period.range
        var out: [O] = []
        // Bản 24: Quét voucher đứng đầu để có sẵn ở Trang chủ; ẩn khi không được tick trang "voucher" hoặc máy chủ trả 403.
        if coVoucher { out.append(O(id: "voucher", title: "Quét voucher", icon: "qrcode.viewfinder", route: .page("voucher"))) }
        if me.canView("customers") { out.append(O(id: "khach", title: "Khách hàng", icon: "person.2.fill", route: .page("customers"))) }
        if me.canView("raw-orders") { out.append(O(id: "don", title: "Đơn hàng", icon: "shippingbox.fill", route: .orders(OrderQuery(start: r.0, end: r.1, posIds: pos.isEmpty ? [] : [pos])))) }
        if me.canView("calls") { out.append(O(id: "goi", title: "Cuộc gọi", icon: "phone.badge.waveform.fill", route: .dept(.cskh, page: "calls"))) }
        if me.canView("compare") { out.append(O(id: "nv", title: "Nhân viên", icon: "person.text.rectangle.fill", route: .page("compare"))) }
        if me.canView("shift") { out.append(O(id: "ca", title: "Trong ca", icon: "clock.fill", route: .page("shift"))) }
        if me.canView("monthly") { out.append(O(id: "thang", title: "Cuối tháng", icon: "calendar", route: .page("monthly"))) }
        // Bản 23 (C1): ô Bot báo cáo ẩn khi máy chủ trả 403.
        if coBot { out.append(O(id: "bot", title: "Bot báo cáo", icon: "chart.bar.fill", route: .page("bot-bao-cao"))) }
        if me.canView("batches") { out.append(O(id: "data", title: "Data Sale", icon: "tray.full.fill", route: .dept(.sale, page: "batches"))) }
        if me.canView("people") { out.append(O(id: "duyet", title: "Duyệt nhân sự", icon: "checkmark.seal.fill", route: .hr("approvals"))) }
        if me.canView("custom") { out.append(O(id: "tuy", title: "Báo cáo tuỳ chỉnh", icon: "slider.horizontal.3", route: .page("custom"))) }
        if me.canView("repurchase") { out.append(O(id: "mua", title: "Mua lại", icon: "arrow.triangle.2.circlepath", route: .page("repurchase"))) }
        if me.canView("dormant") { out.append(O(id: "lau", title: "Khách lâu chưa mua", icon: "hourglass", route: .page("dormant"))) }
        return out
    }
    /// Thứ tự đang dùng: theo bản đã lưu (bỏ ô không còn quyền), chưa lưu thì 7 ô đầu.
    static func dangDung(_ all: [O], luu: String) -> [O] {
        guard !luu.isEmpty else { return Array(all.prefix(7)) }
        let ids = luu.split(separator: ",").map(String.init)
        return ids.compactMap { id in all.first { $0.id == id } }
    }
    private var khoa: String { me.userId }
    private var daLuu: String {
        // Lưu dạng "tài khoản|id,id,…" để máy dùng chung nhiều tài khoản không lẫn.
        let p = luu.split(separator: "|", maxSplits: 1).map(String.init)
        return p.count == 2 && p[0] == khoa ? p[1] : ""
    }
    var body: some View {
        let all = Self.tatCa(me, pos: pos, period: period, coBot: !BotStore.shared.khongQuyen && me.mucGioiHan == nil, coVoucher: VoucherStore.coLoiVao(me))
        let o = Self.dangDung(all, luu: daLuu)
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6, alignment: .top), count: 4), spacing: 14) {
            ForEach(o) { x in
                NavigationLink(value: x.route) { OChucNang(title: x.title, icon: x.icon) }.buttonStyle(NutNhanhStyle())
            }
            Button { tatCa = true } label: { OChucNang(title: "Xem tất cả", icon: "square.grid.2x2.fill") }.buttonStyle(NutNhanhStyle())
        }
        .padding(.horizontal, 10).padding(.vertical, 16)
        .cardSurface()
        .sheet(isPresented: $tatCa) {
            TatCaChucNang(all: all, chon: o.map(\.id), save: { ids in luu = "\(khoa)|" + ids.joined(separator: ",") }, mo: { nav.push($0) })
        }
    }
}

/// Phiếu "Xem tất cả": lưới mọi chức năng; "Tuỳ chỉnh" để kéo đổi chỗ, bớt, thêm (tối đa 7 ô + Xem tất cả).
private struct TatCaChucNang: View {
    let all: [LuoiChucNang.O]
    @State var chon: [String]
    let save: ([String]) -> Void
    let mo: (Route) -> Void
    @State private var sua = false
    @Environment(\.dismiss) private var dismiss
    init(all: [LuoiChucNang.O], chon: [String], save: @escaping ([String]) -> Void, mo: @escaping (Route) -> Void) {
        self.all = all; _chon = State(initialValue: chon); self.save = save; self.mo = mo
    }
    var body: some View {
        NavigationStack {
            Group {
                if sua {
                    List {
                        Section {
                            ForEach(chon, id: \.self) { id in
                                if let x = all.first(where: { $0.id == id }) {
                                    HStack(spacing: 12) {
                                        OHinh(x.icon, size: 40)
                                        Text(x.title).coChu(16, .medium)
                                        Spacer()
                                        Button { chon.removeAll { $0 == id } } label: {
                                            Ico("minus.circle.fill").coChu(22).foregroundStyle(Palette.baoA).frame(width: 44, height: 44)
                                        }.buttonStyle(.bam).accessibilityLabel("Bỏ \(x.title)")
                                    }
                                }
                            }
                            .onMove { chon.move(fromOffsets: $0, toOffset: $1) }
                            .listRowBackground(Palette.mtSurfaceCard)
                        } header: { Text("Ở Tổng quan (\(chon.count) trên 7), giữ và kéo để đổi chỗ") }
                        Section("Thêm") {
                            ForEach(all.filter { !chon.contains($0.id) }) { x in
                                HStack(spacing: 12) {
                                    OHinh(x.icon, size: 40)
                                    Text(x.title).coChu(16, .medium)
                                    Spacer()
                                    Button { if chon.count < 7 { chon.append(x.id) } } label: {
                                        Ico("plus.circle.fill").coChu(22).foregroundStyle(Palette.accent).frame(width: 44, height: 44)
                                    }.buttonStyle(.bam).disabled(chon.count >= 7).accessibilityLabel("Thêm \(x.title)")
                                }
                                .listRowBackground(Palette.mtSurfaceCard)
                            }
                        }
                    }
                    .environment(\.editMode, .constant(.active))
                    .scrollContentBackground(.hidden)
                } else {
                    ScrollView {
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6, alignment: .top), count: 4), spacing: 18) {
                            ForEach(all) { x in
                                Button { dismiss(); Task { try? await Task.sleep(for: .milliseconds(300)); mo(x.route) } } label: {
                                    OChucNang(title: x.title, icon: x.icon)
                                }.buttonStyle(NutNhanhStyle())
                            }
                        }.padding(16)
                    }
                }
            }
            .background(Palette.phieu)
            .navigationTitle(sua ? "Tuỳ chỉnh ô hay dùng" : "Tất cả chức năng").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { Button(sua ? "Huỷ" : "Đóng") { if sua { sua = false } else { dismiss() } } }
                ToolbarItem(placement: .topBarTrailing) {
                    if sua { Button("Lưu") { save(chon); sua = false }.fontWeight(.semibold) }
                    else { Button("Tuỳ chỉnh") { sua = true } }
                }
            }
        }
        .presentationDetents([.medium, .large]).presentationCornerRadius(MT.rSheet).presentationDragIndicator(.visible)
    }
}

/// Bốn thẻ bộ phận (hai cột): Sale, CSKH, MKT (DT New), Vận đơn (Đơn chuyển đi).
struct BonTheBoPhan: View {
    let data: API.Sections?
    var mkt: API.RoasMetrics? = nil
    var period: Period = .today
    var pos = ""
    var product = "all"
    var me: API.Me?
    /// Bản 34: bộ phận được hiện (Leader, Mentor: bộ phận của mình và Vận đơn).
    var chi: [CompanyDept] = Array(CompanyDept.allCases)
    var body: some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
            ForEach(chi) { d in
                let the = the(d)
                Group {
                    if d.canOpen(me) {
                        NavigationLink(value: Route.dept(d, period: period, pos: pos, product: product)) { the }.buttonStyle(.theBam)
                    } else { the }
                }
            }
        }
        .redacted(reason: data == nil ? .placeholder : [])
    }
    private func the(_ d: CompanyDept) -> TheBoPhan {
        switch d {
        case .sale: return TheBoPhan(title: "Sale", value: data.map { Fmt.shortMoney($0.sale.net) } ?? "000 tr", icon: "so_phone_calling_rounded",
                                     phu: data.flatMap { $0.sale.orders > 0 ? "\(Fmt.int($0.sale.orders)) đơn chốt" : nil })
        case .cskh: return TheBoPhan(title: "CSKH", value: data.map { Fmt.shortMoney($0.cskh.net) } ?? "000 tr", icon: "so_headphones_round_sound",
                                     phu: data.flatMap { $0.cskh.orders > 0 ? "\(Fmt.int($0.cskh.orders)) đơn chốt" : nil })
        case .mkt:
            // Bản 27: số mkt-analytics là mọi sản phẩm; đang chọn nhóm đơn thì dùng số của bảng chung (đã lọc nhóm), bỏ dòng "số new".
            let k = SoMkt.chon(product == "all" ? mkt : nil, data?.mkt)
            return TheBoPhan(title: "MKT, \(k.nhan)", value: k.so.map { Fmt.shortMoney($0) } ?? "000 tr", icon: "so_megaphone",
                                    phu: product == "all" ? mkt.flatMap { $0.phones > 0 ? "\(Fmt.int($0.phones)) số new" : nil } : nil)
        case .vandon: return TheBoPhan(title: "Đơn chuyển đi", value: data.map { Fmt.int($0.shipping.total.orders) } ?? "00", icon: "so_truck", money: false,
                                       phu: data.flatMap { $0.shipping.total.net > 0 ? "\(Fmt.shortMoney($0.shipping.total.net)) chuyển đi" : nil }, phuMoney: true)
        }
    }
}

/// Cần chú ý (Tổng quan): mỗi việc một dòng có ô hình (đỏ khi khẩn).
struct CanChuY: View {
    @Environment(AuthModel.self) private var auth
    @Environment(AlertCenter.self) private var alerts
    @Environment(SyncStatus.self) private var sync
    var body: some View {
        let items = alerts.items(sync: sync)
        let shown = Array(items.prefix(5))
        VStack(alignment: .leading, spacing: 8) {
            if !shown.isEmpty {
                TenMuc(title: "Cần chú ý", trailing: items.count > shown.count ? "Tất cả (\(items.count))" : "Tất cả", route: .alerts)
                VStack(spacing: 0) {
                    ForEach(Array(shown.enumerated()), id: \.element.id) { i, it in
                        let dong = DongSo(icon: it.icon, bao: it.tone == .red, title: it.title, sub: it.sub, chevron: it.route != nil).padding(.horizontal, 14)
                        Group {
                            if let r = it.route { NavigationLink(value: r) { dong }.buttonStyle(.dongBam) } else { dong }
                        }.mtGreenRow(index: i, showBottom: i < shown.count - 1)
                    }
                }.clipShape(.rect(cornerRadius: MT.rCard)).cardSurface()
            }
        }
        .task { await alerts.refresh(maxAge: 30, me: auth.me) }
    }
}

/// Dòng "Cập nhật 10:12" cạnh bộ lọc (thay nút đồng bộ ở đầu màn): chấm màu trạng thái đồng bộ, bấm mở Thông báo phần Đồng bộ.
struct CapNhatLuc: View {
    let syncedAt: String?
    /// Bản 23 (D6): đang tải lại mà vẫn giữ số cũ thì hiện vòng quay nhỏ thay chấm trạng thái.
    var dangTai = false
    @Environment(SyncStatus.self) private var sync
    /// Tải lần đầu (chưa có giờ số): chỉ ghi "Đang tải số".
    private var dauTai: Bool { syncedAt == nil && (dangTai || sync.subtitle == "…") }
    var body: some View {
        NavigationLink(value: Route.alertsSync) {
            HStack(spacing: 6) {
                if dangTai {
                    ProgressView().controlSize(.mini).tint(Palette.mtBrandPrimary).frame(width: 12, height: 12)
                } else {
                    Circle().fill(sync.tone).frame(width: 7, height: 7)
                }
                Text(syncedAt.map { "Cập nhật \(Fmt.time($0))" } ?? (dauTai ? "Đang tải số" : sync.subtitle)).coChu(13, .medium).foregroundStyle(Palette.muted)
                    .chuTrenNen()
                if !dauTai {
                    Text("· kéo xuống để tải lại").coChu(13).foregroundStyle(Palette.muted).chuTrenNen()
                }
            }
            .padding(.horizontal, 6).frame(minHeight: 44, alignment: .leading).contentShape(.rect)
        }.buttonStyle(.bam)
            .accessibilityLabel("\(sync.title), \(syncedAt.map { "cập nhật " + Fmt.time($0) } ?? sync.subtitle)")
            .accessibilityHint("Mở Thông báo, phần Đồng bộ Pancake từng POS")
            .task { await sync.refresh(maxAge: Freshness.window) }
    }
}

/// Số MKT trên app (plan "Chốt: số MKT trên app là DT New"): DT New = newNet, lấy từ mktAnalytics rồi tới sections.
/// Không có newNet thì hiện net với nhãn "Doanh thu MKT", không bao giờ để nhãn "DT New" trên số net.
enum SoMkt {
    struct Ket: Equatable { let nhan: String; let so: Double?; let laNew: Bool }
    static func chon(_ a: API.RoasMetrics?, _ s: API.Sections.Mkt?) -> Ket {
        if let v = a?.newNet { return Ket(nhan: "DT New", so: v, laNew: true) }
        if let v = s?.newNet { return Ket(nhan: "DT New", so: v, laNew: true) }
        return Ket(nhan: "Doanh thu MKT", so: a?.net ?? s?.net, laNew: false)
    }
}
