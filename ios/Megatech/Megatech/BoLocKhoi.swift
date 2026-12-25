import SwiftUI

// Bản 26 phần 3 (E1): tấm Bộ lọc kiểu Khối. Anh chọn "Kiểu 1: Khối" ngày 25/12/2026.
// Mỗi mục (Kỳ, POS, Nhóm đơn, Team) là một khối nền trắng; lựa chọn là ô chữ nhật bo 12 trên lưới 3 cột.
// Chọn gì áp dụng ngay; đóng bằng cách nào cũng giữ lựa chọn. Hoạ tiết không vẽ ở tấm và khối.

extension Palette {
    /// Nền tấm lọc (bản 26 phần 3).
    static let phieuLoc = dynamic(0xE8EFE9, 0x0B1511)
    /// Viền ô lựa chọn chưa chọn.
    static let vienO = dynamic(0xD6E1D8, 0x2A3B32)
    /// Ô cấp cha (Mọi POS, Tất cả sản phẩm).
    static let oCha = dynamic(0xEEF6E8, 0x1B2E22)
    static let vienOCha = dynamic(0xCFE3C1, 0x2E4A38)
    /// Nhãn tích trên ô đang chọn.
    static let tichNen = Color(hex: 0x8FD048)
    static let tichDau = Color(hex: 0x0C2F17)
}

extension MT {
    /// Bo góc nút chọn, nút lọc (E2).
    static let rO: CGFloat = 12
    /// Bo góc nút chính, nút phụ, nút báo động (E2).
    static let rNut: CGFloat = 16
}

/// Số cột một ô chiếm trong LuoiO.
private struct OCot: LayoutValueKey { static let defaultValue = 1 }

/// Lưới ô có thể chiếm nhiều cột (ô cấp cha chiếm 2 hoặc 3 cột). Hàng cao bằng ô cao nhất trong hàng.
struct LuoiO: Layout {
    var cot = 3
    var gap: CGFloat = 8
    private func hang(_ subviews: Subviews) -> [[Int]] {
        var rows: [[Int]] = [], cur: [Int] = [], dung = 0
        for i in subviews.indices {
            let c = min(cot, max(1, subviews[i][OCot.self]))
            if dung + c > cot { rows.append(cur); cur = []; dung = 0 }
            cur.append(i); dung += c
        }
        if !cur.isEmpty { rows.append(cur) }
        return rows
    }
    private func rong(_ c: Int, _ w: CGFloat) -> CGFloat {
        let o = (w - gap * CGFloat(cot - 1)) / CGFloat(cot)
        return o * CGFloat(c) + gap * CGFloat(c - 1)
    }
    private func cao(_ r: [Int], _ subviews: Subviews, _ w: CGFloat) -> CGFloat {
        r.map { subviews[$0].sizeThatFits(.init(width: rong(subviews[$0][OCot.self], w), height: nil)).height }.max() ?? 0
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? 330
        let rows = hang(subviews)
        let h = rows.reduce(0) { $0 + cao($1, subviews, w) } + gap * CGFloat(max(0, rows.count - 1))
        return CGSize(width: w, height: h)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = bounds.minY
        for r in hang(subviews) {
            let h = cao(r, subviews, bounds.width)
            var x = bounds.minX
            for i in r {
                let w = rong(subviews[i][OCot.self], bounds.width)
                subviews[i].place(at: CGPoint(x: x, y: y), proposal: .init(width: w, height: h))
                x += w + gap
            }
            y += h + gap
        }
    }
}

extension View {
    func chiemCot(_ n: Int) -> some View { layoutValue(key: OCot.self, value: n) }
}

/// Kiểu ô lựa chọn: chữ nhật bo 12, viền 1,5; đang chọn nền xanh đậm chữ trắng, nhãn tích ở góc trên phải. Bấm thu còn 0,975.
struct OChonStyle: ButtonStyle {
    let on: Bool
    var cha = false
    var nenKhoi: Color = Palette.card
    @Environment(\.accessibilityReduceMotion) private var reduce
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(on ? Color.white : Palette.ink)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(on ? Palette.mtBrandPrimary : (cha ? Palette.oCha : Palette.card), in: .rect(cornerRadius: MT.rO, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: MT.rO, style: .continuous)
                    .strokeBorder(on ? Palette.mtBrandPrimary : (cha ? Palette.vienOCha : Palette.vienO), lineWidth: 1.5)
            }
            .shadow(color: on ? Palette.mtBrandPrimary.opacity(0.35) : .clear, radius: 6, y: 4)
            .overlay(alignment: .topTrailing) {
                if on {
                    Image(systemName: "checkmark").font(.system(size: 10, weight: .heavy)).foregroundStyle(Palette.tichDau)
                        .frame(width: 20, height: 20)
                        .background(Palette.tichNen, in: .rect(cornerRadius: 6, style: .continuous))
                        .padding(2).background(nenKhoi, in: .rect(cornerRadius: 8, style: .continuous))
                        .offset(x: 7, y: -8)
                        .transition(reduce ? .opacity : .scale(scale: 0.2).combined(with: .opacity))
                        .accessibilityHidden(true)
                }
            }
            .animation(reduce ? nil : .spring(duration: 0.3, bounce: 0.45), value: on)
            .scaleEffect(configuration.isPressed ? 0.975 : 1)
            .animation(.easeOut(duration: 0.14), value: configuration.isPressed)
            .contentShape(.rect)
    }
}

/// Đầu khối: ô hình 30×30 bo 9 nền oHinh + hình hai màu, tên mục 16,5 đậm, chữ phải (tuỳ chọn).
struct DauKhoi: View {
    let icon: String; let title: String; var phai: String? = nil
    var body: some View {
        HStack(spacing: 9) {
            Ico(icon, kieu: .haiMau, size: 19).frame(width: 30, height: 30)
                .background(Palette.oHinh, in: .rect(cornerRadius: 9, style: .continuous)).accessibilityHidden(true)
            Text(title).coChu(16.5, .bold).foregroundStyle(Palette.ink)
            Spacer(minLength: 6)
            if let phai { Text(phai).coChu(14, .semibold).foregroundStyle(Palette.accent).lineLimit(1).minimumScaleFactor(0.8) }
        }
        .padding(.horizontal, 2)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}

/// Khối: nền card, bo 20, lề trong 12, bóng nhẹ.
struct Khoi<C: View>: View {
    @ViewBuilder let content: C
    var body: some View {
        VStack(alignment: .leading, spacing: 10) { content }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Palette.card, in: .rect(cornerRadius: 20, style: .continuous))
            .shadow(color: Color.black.opacity(0.07), radius: 10, y: 6)
    }
}

/// Chữ trên ô cấp cha: tên trái, "gộp N …" phải; không đủ chỗ (chữ lớn, máy hẹp) thì "gộp" xuống dòng dưới, không cắt.
struct ChuCha: View {
    let ten: String; let phu: String; let on: Bool
    var body: some View {
        let phuView = Text(phu).coChu(12.5, .medium).foregroundStyle(on ? Color.white.opacity(0.82) : Palette.muted)
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 6) {
                Text(ten).coChu(15, .semibold).lineLimit(1)
                Spacer(minLength: 4)
                phuView.lineLimit(1)
            }
            VStack(alignment: .leading, spacing: 0) {
                Text(ten).coChu(15, .semibold).fixedSize(horizontal: false, vertical: true)
                phuView.fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, 10).padding(.vertical, 4).frame(minHeight: 46)
    }
}

/// Ô lựa chọn dùng chung (tấm Bộ lọc, Lọc đơn, Khoảng ngày).
@MainActor func oChon<L: View>(_ on: Bool, cha: Bool = false, cot: Int = 1, a11y: String, tap: @escaping () -> Void, @ViewBuilder label: () -> L) -> some View {
    Button(action: tap) { label() }
        .buttonStyle(OChonStyle(on: on, cha: cha))
        .chiemCot(cot)
        .accessibilityLabel(a11y)
        .accessibilityAddTraits(on ? .isSelected : [])
}

/// Khối POS: ô "Mọi POS" cấp cha chiếm 2 cột, rồi các cửa hàng tài khoản được xem (bảng chung PosInfo).
struct KhoiPOS: View {
    @Binding var sel: String
    let cuaHang: [String]
    var rong: CGFloat = 402
    var body: some View {
        let hep = rong < 401
        let b = $sel
        Khoi {
            DauKhoi(icon: "storefront", title: "POS")
            LuoiO {
                oChon(b.wrappedValue.isEmpty, cha: true, cot: 2, a11y: "Mọi POS, gộp \(cuaHang.count) cửa hàng", tap: { b.wrappedValue = "" }) {
                    ChuCha(ten: "Mọi POS", phu: "gộp \(cuaHang.count) cửa hàng", on: b.wrappedValue.isEmpty)
                }
                ForEach(cuaHang, id: \.self) { id in
                    let on = b.wrappedValue == id
                    oChon(on, a11y: PosInfo.ten(id), tap: { b.wrappedValue = id }) {
                        HStack(spacing: hep ? 4 : 6) {
                            Image(PosInfo.asset(id)).renderingMode(.template).resizable().scaledToFit()
                                .frame(width: 16, height: 16)
                                .foregroundStyle(hep && on ? Color.white : PosInfo.color(id))
                                .frame(width: hep ? 18 : 23, height: hep ? 20 : 23)
                                .background(hep ? Color.clear : (on ? Color.white.opacity(0.94) : PosInfo.color(id).opacity(0.15)),
                                            in: .rect(cornerRadius: 7, style: .continuous))
                                .accessibilityHidden(true)
                            Text(PosInfo.ten(id, ngan: true)).coChu(hep ? 12.6 : 14, .medium).lineLimit(2).minimumScaleFactor(0.8)
                                .multilineTextAlignment(.leading)
                            Spacer(minLength: 0)
                        }
                        .padding(.horizontal, hep ? 5 : 7).padding(.vertical, 4).frame(minHeight: 46)
                    }
                }
            }
        }
    }

}

/// Chữ khoảng ngày trên ô kỳ: "25/12", "19 đến 25/12" (gọn, cùng tháng), "01/11 đến 30/11".
enum KhoangNgay {
    static func chu(_ r: (String, String), gon: Bool) -> String {
        let a = String(Fmt.day(r.0).prefix(5)), b = String(Fmt.day(r.1).prefix(5))
        if r.0 == r.1 { return b }
        if gon, a.suffix(2) == b.suffix(2) { return "\(a.prefix(2)) đến \(b)" }
        return "\(a) đến \(b)"
    }
}

/// Tấm Bộ lọc kiểu Khối. pos / product nil: trang không lọc phần đó (fixedPos, fixedProduct chỉ ghi ở dòng tóm tắt).
struct ScopeFilterSheet: View {
    @Binding var period: Period
    let periodOptions: [Period]
    var pos: Binding<String>?
    var product: Binding<String>?
    var team: Bool
    var fixedPos: String? = nil
    var fixedProduct: String? = nil
    @Environment(AuthModel.self) private var auth: AuthModel?
    @Environment(AppNav.self) private var nav: AppNav?
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduce
    @State private var custom = false
    @State private var teamMo = false
    @State private var rong: CGFloat = 402
    @State private var caoDau: CGFloat = 70
    @State private var caoThan: CGFloat = 400
    @State private var caoCuoi: CGFloat = 80

    // MARK: Phạm vi

    /// Cửa hàng tài khoản được xem (không phải chủ hệ thống thì theo me.posIds).
    private var cuaHang: [String] { Self.cuaHangDuocXem(role: auth?.me?.role, posIds: auth?.me?.posIds) }
    /// Chủ hệ thống, hay tài khoản không ghi cửa hàng: cả 7. Còn lại: các cửa hàng được cấp, theo thứ tự bảng chung.
    static func cuaHangDuocXem(role: String?, posIds: [String]?) -> [String] {
        guard let role, role != "owner", let ids = posIds, !ids.isEmpty else { return PosInfo.order }
        let c = PosInfo.order.filter { ids.contains($0) }
        return c.isEmpty ? PosInfo.order : c
    }
    /// Khối POS chỉ hiện khi có hơn một cửa hàng để chọn.
    static func hienKhoiPos(role: String?, posIds: [String]?) -> Bool { cuaHangDuocXem(role: role, posIds: posIds).count > 1 }
    private var posHienTai: String { pos?.wrappedValue ?? fixedPos ?? "" }
    private var kyMacDinh: Period { periodOptions.contains(.today) ? .today : (periodOptions.first ?? .today) }
    private var khacMacDinh: Bool {
        period != kyMacDinh || !(pos?.wrappedValue.isEmpty ?? true) || (product.map { $0.wrappedValue != NhomDon.tatCa } ?? false)
            || (team && nav?.hrUnit != nil)
    }
    private var tomTat: String {
        var p = [tenKy(period)]
        if pos != nil || fixedPos != nil { p.append(posHienTai.isEmpty ? "Mọi POS" : PosInfo.ten(posHienTai, ngan: true)) }
        if let n = product?.wrappedValue ?? fixedProduct, n != NhomDon.tatCa { p.append(NhomDon.ten(n)) }
        if team, let u = nav?.hrUnit { p.append(u.shortName) }
        return p.joined(separator: " · ")
    }
    private func tenKy(_ p: Period) -> String {
        if case .custom = p { return KhoangNgay.chu(p.range, gon: true) }
        return p.title
    }
    /// Kỳ chuẩn của trang Tổng quan: hàng lớn Hôm nay, 7 ngày, Tháng này; hàng nhỏ Hôm qua, Tháng trước, Chọn ngày.
    private var kyChuan: Bool { Set(periodOptions) == Set(Period.quick) }
    private var kyLon: [Period] { kyChuan ? [.today, .week, .month] : periodOptions }
    private var kyNho: [Period] { kyChuan ? [.yesterday, .last] : [] }

    // MARK: Ô

    private func o<L: View>(_ on: Bool, cha: Bool = false, cot: Int = 1, a11y: String, tap: @escaping () -> Void, @ViewBuilder label: () -> L) -> some View {
        oChon(on, cha: cha, cot: cot, a11y: a11y, tap: tap, label: label)
    }

    private var khoiKy: some View {
        let khac = !periodOptions.contains(period)
        return Khoi {
            DauKhoi(icon: "calendar", title: "Kỳ", phai: KhoangNgay.chu(period.range, gon: false))
            LuoiO {
                ForEach(kyLon) { p in
                    o(period == p, a11y: "\(p.title), \(KhoangNgay.chu(p.range, gon: false))", tap: { period = p }) {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(p.title).coChu(15.5, .semibold).lineLimit(1).minimumScaleFactor(0.8)
                            Text(KhoangNgay.chu(p.range, gon: true)).coChu(12.5, .medium).lineLimit(1).minimumScaleFactor(0.8)
                                .foregroundStyle(period == p ? Color.white.opacity(0.82) : Palette.muted)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 11).padding(.vertical, 6).frame(minHeight: 57)
                    }
                }
            }
            LuoiO(cot: kyChuan ? 3 : max(1, min(3, periodOptions.count))) {
                ForEach(kyNho) { p in
                    o(period == p, a11y: p.title, tap: { period = p }) {
                        Text(p.title).coChu(14, .medium).lineLimit(1).minimumScaleFactor(0.8)
                            .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 9).frame(minHeight: 44)
                    }
                }
                o(khac, a11y: khac ? "Khoảng đã chọn: \(tenKy(period)). Chọn ngày khác" : "Chọn ngày", tap: { custom = true }) {
                    HStack(spacing: 6) {
                        if !khac && rong >= 412 { Ico("calendar", size: 18).foregroundStyle(Palette.muted) }
                        Text(khac ? tenKy(period) : "Chọn ngày").coChu(14, khac ? .semibold : .medium).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 9).frame(minHeight: 44)
                }
            }
        }
    }

    private func khoiPos(_ b: Binding<String>) -> some View { KhoiPOS(sel: b, cuaHang: cuaHang, rong: rong) }

    private func oNhom(_ b: Binding<String>, _ key: String) -> some View {
        let on = b.wrappedValue == key, ten = NhomDon.ten(key)
        // "Hô hấp (Flo + Brom)" thành hai dòng: "Hô hấp" và "Flo + Brom" nhỏ.
        let (tren, duoi): (String, String?) = {
            guard let i = ten.firstIndex(of: "("), ten.hasSuffix(")") else { return (ten, nil) }
            return (String(ten[..<i]).trimmingCharacters(in: .whitespaces), String(ten[ten.index(after: i)..<ten.index(before: ten.endIndex)]))
        }()
        return o(on, a11y: ten, tap: { b.wrappedValue = key }) {
            VStack(alignment: .leading, spacing: 0) {
                Text(tren).coChu(14, .semibold).fixedSize(horizontal: false, vertical: true).minimumScaleFactor(0.85)
                if let duoi {
                    Text(duoi).coChu(11.5, .medium).lineLimit(1).minimumScaleFactor(0.75)
                        .foregroundStyle(on ? Color.white.opacity(0.82) : Palette.muted)
                }
            }
            .multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 8).padding(.vertical, 5).frame(minHeight: 46)
        }
    }

    private func khoiNhom(_ b: Binding<String>) -> some View {
        let ds = NhomDon.nhom(pos: posHienTai), it = ds.count <= 3
        return Khoi {
            DauKhoi(icon: "shippingbox", title: "Nhóm đơn")
            LuoiO {
                o(b.wrappedValue == NhomDon.tatCa, cha: true, cot: it ? 3 : 2, a11y: "Tất cả sản phẩm, gộp \(ds.count) nhóm", tap: { b.wrappedValue = NhomDon.tatCa }) {
                    ChuCha(ten: "Tất cả sản phẩm", phu: "gộp \(ds.count) nhóm", on: b.wrappedValue == NhomDon.tatCa)
                }
                if !it { ForEach(ds, id: \.self) { oNhom(b, $0) } }
            }
            if it {
                LuoiO(cot: ds.count) { ForEach(ds, id: \.self) { oNhom(b, $0) } }
            }
        }
    }

    private var khoiTeam: some View {
        Khoi {
            Button { withAnimation(reduce ? nil : .snappy(duration: 0.34)) { teamMo = true } } label: {
                HStack(spacing: 9) {
                    Ico("person.2", kieu: .haiMau, size: 19).frame(width: 30, height: 30)
                        .background(Palette.oHinh, in: .rect(cornerRadius: 9, style: .continuous))
                    Text("Team").coChu(16.5, .bold).foregroundStyle(Palette.ink)
                    Spacer(minLength: 6)
                    Text(nav?.hrUnit?.shortName ?? "Mọi team").coChu(14, .semibold).foregroundStyle(Palette.accent).lineLimit(1)
                    Image(systemName: "chevron.right").font(.system(size: 13, weight: .bold)).foregroundStyle(Palette.muted)
                }
                .padding(.horizontal, 2).frame(minHeight: 32).contentShape(.rect)
            }
            .buttonStyle(MTPressStyle())
            .accessibilityLabel("Team: \(nav?.hrUnit?.shortName ?? "Mọi team")")
            .accessibilityHint("Mở danh sách team")
        }
    }

    // MARK: Khung tấm

    private var dau: some View {
        HStack(alignment: .center, spacing: 8) {
            VStack(alignment: .leading, spacing: 1) {
                Text("Bộ lọc").coChu(22, .bold).foregroundStyle(Palette.ink).accessibilityAddTraits(.isHeader)
                Text(tomTat).coChu(13.5).foregroundStyle(Palette.muted).lineLimit(1).truncationMode(.middle)
            }
            Spacer(minLength: 4)
            if khacMacDinh {
                Button("Đặt lại") { datLai() }
                    .coChu(15, .semibold).foregroundStyle(Palette.accent)
                    .padding(.horizontal, 6).frame(minHeight: 44).contentShape(.rect)
                    .transition(.opacity)
            }
            NutVuong(icon: "xmark", a11y: "Đóng") { dismiss() }
        }
        .padding(.leading, 18).padding(.trailing, 14).padding(.top, 14).padding(.bottom, 8)
        .animation(reduce ? nil : .easeOut(duration: 0.2), value: khacMacDinh)
    }

    private var cuoi: some View {
        Button { dismiss() } label: {
            Text("Xem số").coChu(17, .semibold).foregroundStyle(.white)
                .frame(maxWidth: .infinity, minHeight: 52)
                .background(Palette.mtBrandPrimary, in: .rect(cornerRadius: MT.rNut, style: .continuous))
                .shadow(color: Palette.mtBrandPrimary.opacity(0.4), radius: 8, y: 5)
        }
        .buttonStyle(MTPressStyle())
        .padding(.horizontal, 14).padding(.top, 8).padding(.bottom, 12)
    }

    private var than: some View {
        VStack(spacing: 10) {
            khoiKy
            if let pos, cuaHang.count > 1 { khoiPos(pos) }
            if let product, NhomDon.coChon(pos: posHienTai) { khoiNhom(product) }
            if team { khoiTeam }
        }
        .padding(.horizontal, 14).padding(.top, 2).padding(.bottom, 6)
    }

    private func datLai() {
        period = kyMacDinh
        pos?.wrappedValue = ""
        product?.wrappedValue = NhomDon.tatCa
        if team { nav?.hrUnit = nil }
    }

    private var tongCao: CGFloat { caoDau + caoThan + caoCuoi + 8 }

    var body: some View {
        ZStack {
            VStack(spacing: 0) {
                dau.onGeometryChange(for: CGFloat.self) { $0.size.height } action: { caoDau = $0 }
                ScrollView {
                    than.onGeometryChange(for: CGFloat.self) { $0.size.height } action: { caoThan = $0 }
                }
                .scrollBounceBehavior(.basedOnSize)
                cuoi.onGeometryChange(for: CGFloat.self) { $0.size.height } action: { caoCuoi = $0 }
            }
            .offset(x: teamMo ? -40 : 0).opacity(teamMo ? 0 : 1)
            .accessibilityHidden(teamMo)
            if teamMo {
                DanhSachTeam(lui: { withAnimation(reduce ? nil : .snappy(duration: 0.34)) { teamMo = false } })
                    .transition(reduce ? .opacity : .move(edge: .trailing))
                    .zIndex(1)
            }
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { rong = $0 }
        .background(Palette.phieuLoc)
        .sensoryFeedback(.selection, trigger: tomTat)
        .onChange(of: pos?.wrappedValue ?? "") { _, p in
            // Bản 26 F13: cửa hàng mới không có nhóm đang chọn thì về "Tất cả sản phẩm".
            if let product { let c = NhomDon.chuan(product.wrappedValue, pos: p); if c != product.wrappedValue { product.wrappedValue = c } }
        }
        #if DEBUG
        // MEGATECH_DBG_LOC_TEAM=1: mở luôn danh sách team trong tấm (lượt chụp ảnh số ảo).
        .task { if team, ProcessInfo.processInfo.environment["MEGATECH_DBG_LOC_TEAM"] == "1" { try? await Task.sleep(for: .milliseconds(700)); teamMo = true } }
        #endif
        .sheet(isPresented: $custom) {
            CustomRangeSheet(initial: period.range) { period = .custom($0, $1) }
        }
        .presentationDetents([teamMo ? .large : .height(tongCao)])
        .presentationCornerRadius(MT.rSheet)
        .presentationBackground(Palette.phieuLoc)
        .presentationDragIndicator(.visible)
        .presentationContentInteraction(.scrolls)
        .environment(\.trongThe, true)
        .tint(Palette.accent)
    }
}

/// Nút ô vuông 40×40 bo 12 nền card (đóng, lùi), vùng chạm 44.
struct NutVuong: View {
    let icon: String; let a11y: String; let tap: () -> Void
    var body: some View {
        Button(action: tap) {
            Image(systemName: icon).font(.system(size: 15, weight: .bold)).foregroundStyle(Palette.ink)
                .frame(width: 40, height: 40)
                .background(Palette.card, in: .rect(cornerRadius: 12, style: .continuous))
                .shadow(color: .black.opacity(0.08), radius: 1.5, y: 1)
                .frame(width: 44, height: 44).contentShape(.rect)
        }
        .buttonStyle(MTPressStyle())
        .accessibilityLabel(a11y)
    }
}

/// Danh sách team (E1, E3): "Mọi team" trên cùng, rồi nhóm Sale, CSKH, MKT; mỗi dòng tên team, số người, mentor.
/// Trong tấm Bộ lọc thì trượt vào và có nút lùi; mở riêng (HrTeamSheet) thì có nút đóng.
struct DanhSachTeam: View {
    /// nil: mở riêng thành tấm; có: nằm trong tấm Bộ lọc, chọn xong tự lùi về.
    var lui: (() -> Void)? = nil
    var dong: (() -> Void)? = nil
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var teams: [API.HrTeamItem] = []
    @State private var error: String?
    @State private var loading = true

    static func bo(_ dept: String) -> String {
        switch dept.lowercased() {
        case "sale": return "Sale"
        case "cskh": return "CSKH"
        case "mkt", "marketing": return "MKT"
        case "van-don", "vandon", "delivery": return "Vận đơn"
        case "kho", "warehouse": return "Kho"
        case "hr": return "Nhân sự"
        default: return dept.isEmpty ? "Khác" : dept.uppercased()
        }
    }
    private var nhom: [(String, [API.HrTeamItem])] {
        let truoc = ["sale", "cskh", "mkt"]
        let co = Set(teams.map { $0.dept.lowercased() })
        let thu = truoc.filter { co.contains($0) } + co.subtracting(truoc).sorted()
        return thu.map { d in
            (Self.bo(d), teams.filter { $0.dept.lowercased() == d }.sorted { $0.name.compare($1.name, locale: Locale(identifier: "vi")) == .orderedAscending })
        }
    }
    private func chi(_ t: API.HrTeamItem) -> String {
        "\(Fmt.int(Double(t.people))) người" + (t.mentor.map { " · Mentor \($0)" } ?? "")
    }
    private func dong(_ ten: String, _ phu: String?, on: Bool, tap: @escaping () -> Void) -> some View {
        Button(action: tap) {
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(ten).coChu(15.5, on ? .semibold : .medium).foregroundStyle(on ? Palette.accent : Palette.ink)
                    if let phu { Text(phu).coChu(13).foregroundStyle(Palette.muted) }
                }
                Spacer(minLength: 6)
                if on {
                    Image(systemName: "checkmark").font(.system(size: 10, weight: .heavy)).foregroundStyle(Palette.tichDau)
                        .frame(width: 20, height: 20).background(Palette.tichNen, in: .rect(cornerRadius: 6, style: .continuous))
                }
            }
            .padding(.horizontal, 12).frame(minHeight: 50)
            .background(on ? Palette.oHinh : Color.clear, in: .rect(cornerRadius: MT.rO, style: .continuous))
            .contentShape(.rect)
        }
        .buttonStyle(MTPressStyle())
        .accessibilityAddTraits(on ? .isSelected : [])
    }
    private func chon(_ t: API.HrTeamItem?) {
        nav?.hrUnit = t.map { HrUnit(id: $0.id, name: $0.name, dept: $0.dept) }
        #if DEBUG
        TeamTourStatus.chosen = t != nil
        #endif
        if let lui { Task { try? await Task.sleep(for: .milliseconds(260)); lui() } } else { dong?() }
    }
    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                if let lui { NutVuong(icon: "chevron.left", a11y: "Quay lại", tap: lui) }
                VStack(alignment: .leading, spacing: 1) {
                    Text("Team").coChu(22, .bold).foregroundStyle(Palette.ink).accessibilityAddTraits(.isHeader)
                    Text("Chọn một team để chỉ xem số của team đó").coChu(13.5).foregroundStyle(Palette.muted).lineLimit(1).minimumScaleFactor(0.8)
                }
                Spacer(minLength: 4)
                if lui == nil, let dong { NutVuong(icon: "xmark", a11y: "Đóng", tap: dong) }
            }
            .padding(.leading, lui == nil ? 18 : 10).padding(.trailing, 14).padding(.top, 14).padding(.bottom, 8)
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    VStack(spacing: 0) {
                        dong("Mọi team", nil, on: nav?.hrUnit == nil) { chon(nil) }
                    }
                    .padding(6).background(Palette.card, in: .rect(cornerRadius: 20, style: .continuous))
                    if loading && teams.isEmpty { StateView(loading: "Đang tải team…") }
                    if let error { StateView(error: error) { await tai(force: true) } }
                    ForEach(nhom, id: \.0) { ten, ds in
                        VStack(alignment: .leading, spacing: 0) {
                            Text(ten).coChu(13, .semibold).foregroundStyle(Palette.muted).padding(.horizontal, 12).padding(.top, 8).padding(.bottom, 2)
                                .accessibilityAddTraits(.isHeader)
                            ForEach(ds) { t in dong(t.name, chi(t), on: nav?.hrUnit?.id == t.id) { chon(t) } }
                        }
                        .padding(6).background(Palette.card, in: .rect(cornerRadius: 20, style: .continuous))
                    }
                }
                .padding(.horizontal, 14).padding(.bottom, 16)
            }
            .refreshable { await tai(force: true) }
        }
        .background(Palette.phieuLoc)
        .task { await tai() }
        #if DEBUG
        .onChange(of: DebugTap.shared.tick) { _, _ in
            let target = DebugTap.shared.target
            if target == "team-chon" || target == "team-chon-cskh" {
                if let t = teams.first(where: { $0.dept == (target == "team-chon" ? "sale" : "cskh") }) { chon(t) }
            }
        }
        #endif
    }
    @MainActor private func tai(force: Bool = false) async {
        loading = true; error = nil
        defer { loading = false }
        do {
            let r = try await HrTeamCache.list(force: force)
            try Task.checkCancellation()
            teams = r
            if let id = nav?.hrUnit?.id, let t = r.first(where: { $0.id == id }) { nav?.hrUnit = HrUnit(id: t.id, name: t.name, dept: t.dept) }
            #if DEBUG
            if TeamTourStatus.enabled {
                TeamTourStatus.hasCskh = r.contains { $0.dept == "cskh" }
                TeamTourStatus.listReady = true
            }
            #endif
        } catch { if let text = LoadError.text(error) { self.error = text } }
    }
}

// MARK: - E3: các tấm lọc khác cùng kiểu

/// Khung tấm lọc dùng chung: đầu (tên, dòng tóm tắt, Đặt lại, X), phần giữa cuộn, nút cuối cao 52. Cao vừa nội dung.
struct TamLoc<C: View>: View {
    let title: String
    var tomTat: String? = nil
    var datLai: (() -> Void)? = nil
    var nutCuoi = "Xem số"
    var lonNhat = false
    let xong: () -> Void
    @ViewBuilder let content: C
    @Environment(\.dismiss) private var dismiss
    @State private var caoDau: CGFloat = 70
    @State private var caoThan: CGFloat = 300
    @State private var caoCuoi: CGFloat = 80
    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).coChu(22, .bold).foregroundStyle(Palette.ink).accessibilityAddTraits(.isHeader)
                    if let tomTat { Text(tomTat).coChu(13.5).foregroundStyle(Palette.muted).lineLimit(1).truncationMode(.middle) }
                }
                Spacer(minLength: 4)
                if let datLai {
                    Button("Đặt lại", action: datLai).coChu(15, .semibold).foregroundStyle(Palette.accent)
                        .padding(.horizontal, 6).frame(minHeight: 44).contentShape(.rect)
                }
                NutVuong(icon: "xmark", a11y: "Đóng") { dismiss() }
            }
            .padding(.leading, 18).padding(.trailing, 14).padding(.top, 14).padding(.bottom, 8)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { caoDau = $0 }
            ScrollView {
                VStack(spacing: 10) { content }
                    .padding(.horizontal, 14).padding(.top, 2).padding(.bottom, 6)
                    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { caoThan = $0 }
            }
            .scrollBounceBehavior(.basedOnSize)
            Button { xong(); dismiss() } label: {
                Text(nutCuoi).coChu(17, .semibold).foregroundStyle(.white)
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .background(Palette.mtBrandPrimary, in: .rect(cornerRadius: MT.rNut, style: .continuous))
                    .shadow(color: Palette.mtBrandPrimary.opacity(0.4), radius: 8, y: 5)
            }
            .buttonStyle(MTPressStyle())
            .padding(.horizontal, 14).padding(.top, 8).padding(.bottom, 12)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { caoCuoi = $0 }
        }
        .background(Palette.phieuLoc)
        .presentationDetents([lonNhat ? .large : .height(caoDau + caoThan + caoCuoi + 8)])
        .presentationCornerRadius(MT.rSheet)
        .presentationBackground(Palette.phieuLoc)
        .presentationDragIndicator(.visible)
        .presentationContentInteraction(.scrolls)
        .environment(\.trongThe, true)
        .tint(Palette.accent)
        .environment(\.locale, Locale(identifier: "vi_VN")).environment(\.timeZone, VNDate.tz)
    }
}

/// Khối Từ ngày / Đến ngày: hai ô, chạm ô nào thì lịch của ô đó mở ngay bên dưới.
struct KhoiTuDen: View {
    @Binding var start: Date
    @Binding var end: Date
    var tieuDe = "Khoảng ngày"
    @State private var mo: Int? = nil
    @Environment(\.accessibilityReduceMotion) private var reduce
    private func oNgay(_ i: Int, _ ten: String, _ d: Date) -> some View {
        oChon(mo == i, a11y: "\(ten) \(Fmt.day(VNDate.string(d)))", tap: { withAnimation(reduce ? nil : .snappy(duration: 0.3)) { mo = mo == i ? nil : i } }) {
            VStack(alignment: .leading, spacing: 1) {
                Text(ten).coChu(12.5, .medium).foregroundStyle(mo == i ? Color.white.opacity(0.82) : Palette.muted)
                Text(Fmt.day(VNDate.string(d))).coChu(15.5, .semibold).lineLimit(1).minimumScaleFactor(0.8)
            }
            .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 11).padding(.vertical, 6).frame(minHeight: 57)
        }
    }
    var body: some View {
        Khoi {
            DauKhoi(icon: "calendar", title: tieuDe, phai: KhoangNgay.chu((VNDate.string(min(start, end)), VNDate.string(max(start, end))), gon: false))
            LuoiO(cot: 2) {
                oNgay(0, "Từ ngày", start)
                oNgay(1, "Đến ngày", end)
            }
            if let mo {
                DatePicker(mo == 0 ? "Từ ngày" : "Đến ngày", selection: mo == 0 ? $start : $end, in: ...Date.now, displayedComponents: .date)
                    .datePickerStyle(.graphical).labelsHidden()
                    .transition(.opacity)
            }
        }
    }
}

/// Bản 26 phần 3 (E3): "Lọc đơn" kiểu Khối: POS, Khoảng ngày, Tính theo, Trạng thái; nút "Áp dụng" ở cuối.
struct OrderFilterSheet: View {
    @State var query: OrderQuery
    let apply: (OrderQuery) -> Void
    /// Query lúc mở tấm, để biết người dùng đổi gì.
    private let goc: OrderQuery
    init(query: OrderQuery, apply: @escaping (OrderQuery) -> Void) {
        _query = State(initialValue: query); self.apply = apply; goc = query
    }
    /// Bỏ phần "con số vừa bấm" không còn đúng sau khi lọc lại:
    /// đổi Tính theo thì bỏ dem, shift, locStatus (máy chủ lấy cột ngày theo dem); đổi Trạng thái thì bỏ locStatus.
    /// Chỉ đổi ngày hay POS thì giữ dem (dem trong-ca giữ cả shift). hrTeam, POS, ngày, sellerId luôn giữ.
    static func sauLoc(goc: OrderQuery, moi: OrderQuery) -> OrderQuery {
        var q = moi
        if q.basis != goc.basis { q.dem = nil; q.shift = nil; q.locStatus = nil }
        if q.group != goc.group, q.locStatus != nil, q.locStatus == goc.locStatus { q.locStatus = nil }
        return q
    }
    @Environment(AuthModel.self) private var auth: AuthModel?
    @State private var start = Date.now
    @State private var end = Date.now
    @State private var rong: CGFloat = 402
    static let groups = [("", "Tất cả"), ("closed", "Đơn chốt"), ("unconfirmed", "Chờ xác nhận"), ("new", "Mới"), ("confirmed", "Đã XN / đang xử lý"), ("shipping", "Đang giao"), ("delivered", "Đã nhận"), ("returned", "Hoàn"), ("cancelled", "Hủy")]
    static let bases = [("created", "Ngày tạo"), ("confirmed", "Ngày chốt"), ("assigned", "Ngày chia")]
    private var cuaHang: [String] { ScopeFilterSheet.cuaHangDuocXem(role: auth?.me?.role, posIds: auth?.me?.posIds) }
    private var posSel: Binding<String> {
        Binding(get: { query.posIds.first ?? "" }, set: { query.posIds = $0.isEmpty ? [] : [$0] })
    }
    private var tomTat: String {
        var p = [KhoangNgay.chu((VNDate.string(min(start, end)), VNDate.string(max(start, end))), gon: true)]
        p.append(query.posIds.first.map { PosInfo.ten($0, ngan: true) } ?? "Mọi POS")
        p.append(Self.bases.first { $0.0 == query.basis }?.1 ?? "Ngày tạo")
        if query.group.isEmpty, query.locStatus == ["17"] { p.append("Chờ xác nhận") }
        else if let g = Self.groups.first(where: { $0.0 == query.group }), !g.0.isEmpty { p.append(g.1) }
        return p.joined(separator: " · ")
    }
    var body: some View {
        TamLoc(title: "Lọc đơn", tomTat: tomTat, nutCuoi: "Áp dụng", xong: {
            var q = query; q.start = VNDate.string(min(start, end)); q.end = VNDate.string(max(start, end)); apply(Self.sauLoc(goc: goc, moi: q))
        }) {
            if cuaHang.count > 1 { KhoiPOS(sel: posSel, cuaHang: cuaHang, rong: rong) }
            KhoiTuDen(start: $start, end: $end)
            Khoi {
                DauKhoi(icon: "slider.horizontal.3", title: "Tính theo")
                LuoiO {
                    ForEach(Self.bases, id: \.0) { k, t in
                        oChon(query.basis == k, a11y: "Tính theo \(t)", tap: { query.basis = k }) {
                            Text(t).coChu(14.5, .semibold).lineLimit(1).minimumScaleFactor(0.8)
                                .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 10).frame(minHeight: 46)
                        }
                    }
                }
            }
            Khoi {
                DauKhoi(icon: "shippingbox", title: "Trạng thái")
                LuoiO(cot: 2) {
                    ForEach(Self.groups, id: \.0) { k, t in
                        // Bản 27: "Chờ xác nhận" là mã trạng thái 17 (loc), không phải nhóm "unconfirmed" của máy chủ.
                        let choXn = query.group.isEmpty && query.locStatus == ["17"]
                        oChon(k == "unconfirmed" ? choXn : (query.group == k && !(k.isEmpty && choXn)), a11y: t, tap: {
                            if k == "unconfirmed" { query.group = ""; query.locStatus = ["17"] }
                            else { query.group = k; if choXn { query.locStatus = nil } }
                        }) {
                            Text(t).coChu(14.5, .semibold).fixedSize(horizontal: false, vertical: true).minimumScaleFactor(0.85)
                                .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 10).padding(.vertical, 4).frame(minHeight: 46)
                        }
                    }
                }
            }
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { rong = $0 }
        .onAppear { start = VNDate.date(query.start) ?? .now; end = VNDate.date(query.end) ?? .now }
    }
}

/// Bản 26 phần 3 (E3): khoảng tuỳ chọn kiểu Khối: Từ, Đến, và hai ô "Tuần này", "Tuần trước".
struct CustomRangeSheet: View {
    let initial: (String, String); let apply: (String, String) -> Void
    @State private var start = Date.now
    @State private var end = Date.now
    private func tuan(_ w: Int) -> (String, String) { VNDate.week(offset: -w) }
    var body: some View {
        TamLoc(title: "Chọn ngày", tomTat: KhoangNgay.chu((VNDate.string(min(start, end)), VNDate.string(max(start, end))), gon: false), nutCuoi: "Áp dụng", xong: {
            apply(VNDate.string(min(start, end)), VNDate.string(max(start, end)))
        }) {
            KhoiTuDen(start: $start, end: $end)
            Khoi {
                DauKhoi(icon: "calendar", title: "Chọn nhanh")
                LuoiO(cot: 2) {
                    ForEach([("Tuần này", 0), ("Tuần trước", 1)], id: \.0) { t, w in
                        let r = tuan(w), on = VNDate.string(min(start, end)) == r.0 && VNDate.string(max(start, end)) == r.1
                        oChon(on, a11y: "\(t), \(KhoangNgay.chu(r, gon: false))", tap: { start = VNDate.date(r.0) ?? .now; end = VNDate.date(r.1) ?? .now }) {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(t).coChu(15.5, .semibold)
                                Text(KhoangNgay.chu(r, gon: true)).coChu(12.5, .medium).foregroundStyle(on ? Color.white.opacity(0.82) : Palette.muted)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 11).padding(.vertical, 6).frame(minHeight: 57)
                        }
                    }
                }
            }
        }
        .onAppear { start = VNDate.date(initial.0) ?? .now; end = VNDate.date(initial.1) ?? .now }
    }
}

/// Bản 26 phần 3 (E3): bảng Team mở riêng ở nơi khác: cùng kiểu danh sách team trong tấm Bộ lọc.
struct HrTeamSheet: View {
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        DanhSachTeam(dong: { dismiss() })
            .presentationDetents([.medium, .large])
            .presentationCornerRadius(MT.rSheet)
            .presentationBackground(Palette.phieuLoc)
            .presentationDragIndicator(.visible)
            .tint(Palette.accent)
    }
}
