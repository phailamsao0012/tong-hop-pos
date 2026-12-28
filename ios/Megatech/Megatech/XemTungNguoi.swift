import SwiftUI

// Bản 31 (anh duyệt plan 28/12 "Đồng ý, làm luôn", docs/plans/2026-12-28-xem-tung-nguoi-ty-le-mkt):
// xem số của MỘT người, MỘT team. MKT: bấm tên marketer hoặc team mở trang riêng (trước chỉ lọc ngầm sau phiếu).
// Sale, CSKH: trang một team. Mỗi tab bộ phận có ô "Tìm nhân viên hoặc team". Không đổi quyền xem: danh sách lấy từ
// chính các đường báo cáo tài khoản đang xem được, nên chỉ hiện người và team tài khoản được xem. Không cộng Sale với CSKH.

/// Một trang "xem riêng": một marketer, một team MKT, hoặc một team Sale / CSKH.
struct XemQuery: Hashable {
    enum Loai: String, Hashable { case mktNguoi, mktTeam, team }
    let loai: Loai
    let id: String
    let ten: String
    /// "sale" | "cskh" | "mkt".
    let dept: String

    var tieuDe: String {
        switch loai {
        case .mktNguoi: ten
        case .mktTeam, .team: ten.lowercased().hasPrefix("team") ? ten : "Team \(ten)"
        }
    }
    var cha: String { dept == "mkt" ? "MKT" : dept == "cskh" ? "CSKH" : "Sale" }
}

/// Trang đích của Route.xem.
struct XemTrang: View {
    let q: XemQuery
    var body: some View {
        switch q.loai {
        case .mktNguoi:
            DeptPage(title: q.tieuDe, parent: q.cha) {
                Text("Số riêng của marketer này, theo kỳ và POS đang chọn.").coChu(13.5).foregroundStyle(Palette.muted).chuTrenNen()
                MarketingView(marketerId: q.id, khoaLoc: true)
            }
        case .mktTeam:
            DeptPage(title: q.tieuDe, parent: q.cha) {
                Text("Số gộp của cả team này, theo kỳ và POS đang chọn. Kéo xuống phần xếp hạng để xem từng người trong team.")
                    .coChu(13.5).foregroundStyle(Palette.muted).chuTrenNen().fixedSize(horizontal: false, vertical: true)
                MarketingView(teamId: q.id, khoaLoc: true)
            }
        case .team:
            DeptPage(title: q.tieuDe, parent: q.cha) {
                Text("Số gộp và bảng nhân viên của team này (người đang thuộc team bên web nhân sự), theo kỳ và POS đang chọn.")
                    .coChu(13.5).foregroundStyle(Palette.muted).chuTrenNen().fixedSize(horizontal: false, vertical: true)
                CompareView(team: q.dept, embedded: true, mode: .full, rieng: HrUnit(id: q.id, name: q.ten, dept: q.dept))
            }
        }
    }
}

// MARK: - Ô tìm

/// Một dòng kết quả tìm.
struct XemMuc: Hashable {
    enum Kieu: Hashable { case nguoi, team }
    let kieu: Kieu
    let id: String
    let ten: String
    let phu: String?
    let route: Route
    var khoa: String { (kieu == .team ? "t:" : "n:") + id }
}

enum XemTim {
    /// Lọc không dấu: mọi chữ gõ phải nằm trong tên ("ha thu" khớp "Thu Hà").
    static func khop(_ ten: String, _ q: String) -> Bool {
        let chu = SearchText.fold(q).split(whereSeparator: { $0.isWhitespace })
        guard !chu.isEmpty else { return true }
        let t = SearchText.fold(ten)
        return chu.allSatisfy { t.contains($0) }
    }
    /// Team trước, người sau; mỗi nhóm theo tên.
    static func loc(_ ds: [XemMuc], _ q: String) -> [XemMuc] {
        ds.filter { khop($0.ten, q) }.sorted {
            if $0.kieu != $1.kieu { return $0.kieu == .team }
            return $0.ten.localizedStandardCompare($1.ten) == .orderedAscending
        }
    }
}

/// Nút mở ô tìm, đặt ở đầu tab Sale, CSKH, MKT.
struct NutTimNguoiTeam: View {
    let dept: String
    @State private var mo = false
    var body: some View {
        Button { mo = true } label: {
            HStack(spacing: 10) {
                Ico("magnifyingglass", size: 17).foregroundStyle(Palette.muted)
                Text("Tìm nhân viên hoặc team").coChu(15).foregroundStyle(Palette.muted)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 14).frame(minHeight: 46)
            .background(Palette.mtSurfaceCell, in: .rect(cornerRadius: 14, style: .continuous))
            .contentShape(.rect)
        }
        .buttonStyle(MTPressStyle())
        .accessibilityLabel("Tìm nhân viên hoặc team")
        .sheet(isPresented: $mo) { TimNguoiTeamPhieu(dept: dept).presentationDetents([.large]) }
    }
}

struct TimNguoiTeamPhieu: View {
    let dept: String
    @Environment(AppNav.self) private var nav: AppNav?
    @Environment(\.dismiss) private var dismiss
    @State private var q = ""
    @State private var ds: [XemMuc]?
    @State private var loi: String?
    @FocusState private var oTim: Bool

    private var period: Period { nav?.period ?? NavMemory.period }
    private var pos: String { nav?.pos ?? NavMemory.pos }
    private var tenBoPhan: String { dept == "mkt" ? "MKT" : dept == "cskh" ? "CSKH" : "Sale" }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    TextField("Gõ vài chữ của tên", text: $q)
                        .autocorrectionDisabled().textInputAutocapitalization(.words)
                        .focused($oTim).submitLabel(.search)
                } footer: {
                    Text("Người và team bộ phận \(tenBoPhan) có trong kỳ \(period.title)\(pos.isEmpty ? ", mọi POS" : ", POS đang chọn"). Chỉ hiện người, team tài khoản được xem.")
                }
                if let ds {
                    let kq = XemTim.loc(ds, q)
                    if kq.isEmpty {
                        Text(ds.isEmpty ? "Chưa có ai trong kỳ này." : "Không thấy tên nào khớp.").coChu(14.5).foregroundStyle(Palette.muted)
                    }
                    let teams = kq.filter { $0.kieu == .team }, nguoi = kq.filter { $0.kieu == .nguoi }
                    if !teams.isEmpty { Section("Team") { ForEach(teams, id: \.khoa) { dong($0) } } }
                    if !nguoi.isEmpty { Section("Nhân viên") { ForEach(nguoi, id: \.khoa) { dong($0) } } }
                } else if let loi {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(loi).coChu(14.5).foregroundStyle(Palette.mtDangerInk).fixedSize(horizontal: false, vertical: true)
                        Button { Task { await tai() } } label: { Label("Tải lại", so: "arrow.clockwise") }.buttonStyle(NutPhuStyle(full: false))
                    }
                } else {
                    HStack { Spacer(); ProgressView(); Spacer() }
                }
            }
            .navigationTitle("Tìm trong \(tenBoPhan)").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Đóng") { dismiss() } } }
        }
        .task { await tai(); oTim = true }
    }

    private func dong(_ m: XemMuc) -> some View {
        Button { mo(m) } label: {
            HStack(spacing: 10) {
                Ico(m.kieu == .team ? "person.2.fill" : "person.fill", size: 16).foregroundStyle(Palette.mtBrandPrimary)
                VStack(alignment: .leading, spacing: 1) {
                    Text(m.ten).coChu(15.5, .semibold).foregroundStyle(Palette.ink)
                    if let p = m.phu, !p.isEmpty { Text(p).coChu(12.5).foregroundStyle(Palette.muted) }
                }
                Spacer(minLength: 4)
                MuiTen()
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }

    private func mo(_ m: XemMuc) {
        dismiss()
        // Đợi phiếu đóng rồi mới mở trang, để trang mở trong tab chứ không dưới phiếu.
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(300))
            nav?.push(m.route)
        }
    }

    private func tai() async {
        loi = nil
        do { ds = try await XemNguon.ds(dept: dept, period: period, pos: pos) }
        catch is CancellationError {}
        catch { if ds == nil { loi = VoucherLoi.cau(error) } }
    }
}

/// Lấy danh sách người và team từ các đường báo cáo sẵn có (không thêm quyền, không thêm máy chủ).
enum XemNguon {
    @MainActor static func ds(dept: String, period: Period, pos: String) async throws -> [XemMuc] {
        let r = period.range
        let ids = pos.isEmpty ? [String]() : [pos]
        if dept == "mkt" {
            let d = try await API.mktAnalytics(start: r.0, end: r.1, posIds: ids, marketerId: nil, teamId: nil, product: nil)
            let tenTeam = Dictionary(d.teams.map { ($0.id, $0.name) }, uniquingKeysWith: { a, _ in a })
            let teams = d.teams.filter { !$0.id.isEmpty }.map { t in
                XemMuc(kieu: .team, id: t.id, ten: t.name, phu: "\(Fmt.int(t.people)) người",
                       route: .xem(XemQuery(loai: .mktTeam, id: t.id, ten: t.name, dept: "mkt")))
            }
            let nguoi = d.people.filter { !$0.id.isEmpty }.map { p in
                XemMuc(kieu: .nguoi, id: p.id, ten: p.name, phu: tenTeam[p.teamId],
                       route: .xem(XemQuery(loai: .mktNguoi, id: p.id, ten: p.name, dept: "mkt")))
            }
            return teams + nguoi
        }
        // Sale / CSKH: người từ bảng nhân viên của bộ phận (đúng kỳ, POS), team từ danh sách team bên web nhân sự.
        async let ovReq = API.overview(start: r.0, end: r.1, posIds: ids, team: dept, compare: "none")
        async let tmReq = try? HrTeamCache.list()
        let ov = try await ovReq
        let tm = await tmReq ?? []
        let f = OrderFilters(period: period, pos: pos, team: dept, product: "all")
        let nguoi = (ov.current.byEmployee ?? []).filter { !$0.sellerId.isEmpty }.map { e in
            XemMuc(kieu: .nguoi, id: e.sellerId, ten: e.name ?? StaffDetailTerms.employee, phu: e.department,
                   route: .staffDetail(.of(e, in: f, period: period, hrTeam: nil)))
        }
        let teams = tm.filter { HrUnit.applies(HrUnit(id: $0.id, name: $0.name, dept: $0.dept), to: dept) != nil && !$0.id.isEmpty }.map { t in
            XemMuc(kieu: .team, id: t.id, ten: HrUnit(id: t.id, name: t.name, dept: t.dept).shortName, phu: "\(t.people) người",
                   route: .xem(XemQuery(loai: .team, id: t.id, ten: HrUnit(id: t.id, name: t.name, dept: t.dept).shortName, dept: dept)))
        }
        return teams + nguoi
    }
}
