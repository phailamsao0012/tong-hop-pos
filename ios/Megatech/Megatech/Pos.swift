import SwiftUI

// Biểu tượng & thẻ POS (duyệt 25/09/2026): mỗi POS một biểu tượng riêng (ảnh SVG template pos_* trong Assets),
// màu giữ đúng 6 màu POS của web. Dùng chung cho chip lọc, ô POS trên Trang chủ / Tổng quan POS và mọi dòng có tên POS.

enum PosInfo {
    /// Bản 26 (D): MỘT bảng 7 cửa hàng, đúng tên Pancake (đổi từ 07/12/2026) và đúng thứ tự trong mọi chỗ chọn cửa hàng.
    struct CuaHang { let id: String; let full: String; let short: String; let abbr: String; let light: UInt32; let dark: UInt32 }
    static let all: [CuaHang] = [
        CuaHang(id: "sieu-vo-gao", full: "MGT - GENTADOX", short: "Gentadox", abbr: "GENTA", light: 0x2a78d6, dark: 0x3F86DC),
        CuaHang(id: "oxytetra", full: "MGT - MYCOS SUIS", short: "Mycos Suis", abbr: "MYCOS", light: 0x4a3aa7, dark: 0x7F6FD2),
        CuaHang(id: "ho-hap-combo-2", full: "MGT - HÔ HẤP & COMBO 2", short: "Hô hấp 2", abbr: "HH2", light: 0x0e93ad, dark: 0x2fb3cc),
        CuaHang(id: "bio-nano", full: "MGT - DOXY TYLO", short: "Doxy Tylo", abbr: "DOXY", light: 0xeda100, dark: 0xBF8608),
        CuaHang(id: "thuy-san", full: "MGT - THUỶ SẢN", short: "Thuỷ sản", abbr: "TS", light: 0x1baf7a, dark: 0x1BAF7A),
        CuaHang(id: "megaroot", full: "MGT - MEGAROOT", short: "Megaroot", abbr: "ROOT", light: 0xe87ba4, dark: 0xD66594),
        CuaHang(id: "mgt-apex", full: "MGT - APEX", short: "Apex", abbr: "APEX", light: 0xeb6834, dark: 0xE06A3C),
    ]
    static let order: [String] = all.map(\.id)
    static var count: Int { all.count }
    static let names: [String: String] = Dictionary(uniqueKeysWithValues: all.map { ($0.id, $0.full) })
    static let short: [String: String] = Dictionary(uniqueKeysWithValues: all.map { ($0.id, $0.short) })
    static let hex: [String: UInt32] = Dictionary(uniqueKeysWithValues: all.map { ($0.id, $0.light) })
    static let darkHex: [String: UInt32] = Dictionary(uniqueKeysWithValues: all.map { ($0.id, $0.dark) })
    /// Tên ngắn trên chip khi hẹp.
    static let tiny: [String: String] = short
    /// Tên viết tắt trên chip POS khi màn hẹp; VoiceOver đọc tên đầy đủ.
    static let abbr: [String: String] = Dictionary(uniqueKeysWithValues: all.map { ($0.id, $0.abbr) })
    static func color(_ id: String) -> Color { Palette.dynamic(hex[id] ?? 0x6b7771, darkHex[id] ?? 0xA9B5AE) }
    static func asset(_ id: String) -> String { "pos_" + id.replacingOccurrences(of: "-", with: "_") }
    static func has(_ id: String) -> Bool { hex[id] != nil }
    /// Tên hiện theo mã (bảng trên); mã lạ thì tên máy chủ gửi, không có nữa thì chính mã.
    static func ten(_ id: String?, mayChu: String? = nil, ngan: Bool = false) -> String {
        if let id, let t = (ngan ? short : names)[id] { return t }
        if let mayChu, !mayChu.trimmingCharacters(in: .whitespaces).isEmpty { return mayChu }
        return id ?? ""
    }
    /// Tên cũ web đang chạy còn gửi (tab Vận đơn, lịch sử gọi…), so không phân biệt hoa thường, dấu, khoảng trắng, gạch.
    private static let tenCu: [String: String] = [
        "Siêu Vô Gạo": "sieu-vo-gao", "Oxytetra - Megatech": "oxytetra", "Oxytetra": "oxytetra",
        "HÔ HẤP - COMBO 2": "ho-hap-combo-2", "BIO NANO": "bio-nano", "TEAM GÀ": "bio-nano",
        "THỦY SẢN MEGATECH": "thuy-san", "MGT- THUỶ SẢN": "thuy-san", "MEGAROOT": "megaroot", "MGT APEX": "mgt-apex",
    ]
    static func gon(_ s: String) -> String {
        s.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
            .replacingOccurrences(of: "đ", with: "d").replacingOccurrences(of: "Đ", with: "d")
            .lowercased().filter { $0.isLetter || $0.isNumber }
    }
    private static let bangTen: [String: String] = {
        var m: [String: String] = [:]
        for (t, id) in tenCu { m[gon(t)] = id }
        for c in all { for t in [c.full, c.short, c.id] where m[gon(t)] == nil { m[gon(t)] = c.id } }
        return m
    }()
    /// Tìm posId theo tên POS (gói không có `posId`). Có `posId` thì luôn dùng `posId`.
    static func id(forName name: String) -> String? {
        let k = gon(name)
        return k.isEmpty ? nil : bangTen[k]
    }
}

/// Bản 26 (F13): MỘT bảng nhóm đơn (khoá gửi máy chủ → tên hiện), và nhóm nào có ở cửa hàng nào. "SK + GK" ngừng bán, khoá cũ `skgk` đọc thành `all`.
enum NhomDon {
    static let tatCa = "all"
    static let all: [(key: String, name: String)] = [
        ("gentadox", "Gentadox"), ("oxy", "Combo Oxytetra"), ("ho-hap", "Hô hấp (Flo + Brom)"),
        ("sat-trung", "CB2 (Bencid + Glucan)"), ("flo-doxy", "Flo-Doxy"), ("doxytylo", "Doxy Tylo"), ("khac", "Khác"),
    ]
    static let theoCuaHang: [String: [String]] = [
        "sieu-vo-gao": ["gentadox", "oxy", "sat-trung", "flo-doxy", "doxytylo", "khac"],
        "bio-nano": ["doxytylo", "khac"],
        "ho-hap-combo-2": ["ho-hap", "sat-trung", "khac"],
        "oxytetra": ["oxy"],
        "thuy-san": ["khac"], "megaroot": ["khac"], "mgt-apex": ["khac"],
    ]
    /// Tên hiện; "all" là "Tất cả sản phẩm".
    static func ten(_ key: String) -> String {
        key == tatCa ? "Tất cả sản phẩm" : (all.first { $0.key == key }?.name ?? key)
    }
    /// Các nhóm của cửa hàng đang chọn ("" = Mọi POS: cả 7 nhóm), theo thứ tự bảng chung.
    static func nhom(pos: String) -> [String] {
        guard !pos.isEmpty, let ds = theoCuaHang[pos] else { return all.map(\.key) }
        return all.map(\.key).filter { ds.contains($0) }
    }
    /// Có cần hiện hàng chọn nhóm không (cửa hàng chỉ một nhóm thì không).
    static func coChon(pos: String) -> Bool { nhom(pos: pos).count > 1 }
    /// Khoá hợp lệ ở cửa hàng đang chọn; không có (hoặc khoá cũ `skgk`, khoá lạ) thì về "all".
    static func chuan(_ key: String, pos: String) -> String {
        nhom(pos: pos).contains(key) ? key : tatCa
    }
}

extension Color {
    init(hex: UInt32) { self.init(red: Double((hex >> 16) & 0xff) / 255, green: Double((hex >> 8) & 0xff) / 255, blue: Double(hex & 0xff) / 255) }
    /// Trộn với màu khác theo tỷ lệ t (0 = giữ nguyên, 1 = màu kia).
    func mixed(with other: Color, _ t: Double) -> Color {
        let a = UIColor(self), b = UIColor(other)
        var r1: CGFloat = 0, g1: CGFloat = 0, b1: CGFloat = 0, a1: CGFloat = 0, r2: CGFloat = 0, g2: CGFloat = 0, b2: CGFloat = 0, a2: CGFloat = 0
        a.getRed(&r1, green: &g1, blue: &b1, alpha: &a1); b.getRed(&r2, green: &g2, blue: &b2, alpha: &a2)
        let k = CGFloat(t)
        return Color(red: Double(r1 + (r2 - r1) * k), green: Double(g1 + (g2 - g1) * k), blue: Double(b1 + (b2 - b1) * k))
    }
}

/// Ô vuông bo góc chứa biểu tượng POS: nền màu POS nhạt, nét màu POS, viền trong mảnh.
struct PosBadge: View {
    let id: String; var size: CGFloat = 20; var muted = false
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let c = PosInfo.color(id), dark = scheme == .dark
        let r = size * 0.28
        ZStack {
            RoundedRectangle(cornerRadius: r, style: .continuous).fill(c.opacity(dark ? 0.22 : 0.14))
            RoundedRectangle(cornerRadius: r, style: .continuous).strokeBorder(c.opacity(0.28), lineWidth: 1)
            if PosInfo.has(id) {
                Image(PosInfo.asset(id)).renderingMode(.template).resizable().scaledToFit()
                    .foregroundStyle(c).frame(width: size * 0.62, height: size * 0.62)
            } else {
                Ico("storefront").font(.system(size: size * 0.45, weight: .semibold)).foregroundStyle(c)
            }
        }
        .frame(width: size, height: size)
        .grayscale(muted ? 1 : 0).opacity(muted ? 0.55 : 1)
        .accessibilityHidden(true)
    }
}

/// Badge nhỏ + tên POS dùng trong các dòng danh sách, bảng, hồ sơ đơn/khách.
struct PosLabel: View {
    let id: String?; var name: String? = nil; var size: CGFloat = 16; var short = true; var allowWrap = false
    var body: some View {
        let pid = id ?? name.flatMap(PosInfo.id(forName:)) ?? ""
        let label = short ? (PosBreakdown.short[pid] ?? name ?? pid) : (PosBreakdown.names[pid] ?? name ?? pid)
        HStack(alignment: allowWrap ? .top : .center, spacing: 5) {
            PosBadge(id: pid, size: size)
            if allowWrap {
                Text(label).fixedSize(horizontal: false, vertical: true)
            } else {
                Text(label).lineLimit(1)
            }
        }
    }
}

/// Chip chọn POS: đang chọn = nền màu POS nhạt, viền màu POS, chấm tích; không chọn = nền xám, badge xám.
struct PosChip: View {
    let id: String; let on: Bool; var compact = false
    /// "history" (vàng: đang tải lịch sử) / "error" (đỏ: lỗi đồng bộ) nếu có.
    var state: String? = nil
    let tap: () -> Void
    var body: some View {
        Button(action: tap) {
            HStack(spacing: 6) {
                PosBadge(id: id, size: 24, muted: !on).background(on ? Color.white.opacity(0.94) : .clear, in: .rect(cornerRadius: 7, style: .continuous))
                Text(compact ? (PosInfo.tiny[id] ?? id) : (PosBreakdown.short[id] ?? id)).font(.system(size: 12, weight: .semibold)).lineLimit(1)
                    .foregroundStyle(on ? Color.white : Color.inkSoft)
                if let state { Circle().fill(state == "error" ? Color.bad : Color.warn).frame(width: 6, height: 6) }
                if on { Image(systemName: "checkmark").font(.system(size: 8, weight: .heavy)).foregroundStyle(Palette.tichDau).frame(width: 16, height: 16).background(Palette.tichNen, in: .rect(cornerRadius: 5, style: .continuous)) }
            }
            .padding(.leading, 5).padding(.trailing, on ? 6 : 11).padding(.vertical, 4)
            .frame(minHeight: 38)
            .background(on ? Palette.mtBrandPrimary : Palette.card, in: .rect(cornerRadius: MT.rO, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: MT.rO, style: .continuous).strokeBorder(on ? Color.clear : Palette.vienO, lineWidth: 1.5))
            .animation(.snappy(duration: 0.25), value: on)
        }.buttonStyle(.bam)
    }
}

/// Dải chip POS: "Tất cả" + các POS, đổi POS bằng 1 chạm. Trạng thái đồng bộ lấy từ SyncStatus.
/// Đủ chỗ thì chip tên như cũ; màn iPhone hẹp hơn thì chip viết tắt (PosInfo.abbr) để cả các POS vừa một hàng (kế hoạch 1.4);
/// vẫn không vừa (chữ hệ thống rất to) thì vuốt ngang như cũ.
struct PosChipRow: View {
    @Binding var selection: String
    var label: String? = "POS"; var allLabel = "Tất cả"
    @Environment(SyncStatus.self) private var sync
    @Environment(AuthModel.self) private var auth: AuthModel?
    private var allowedOrder: [String] {
        guard let me = auth?.me, me.role != "owner", let ids = me.posIds, !ids.isEmpty else {
            return PosBreakdown.order
        }
        return PosBreakdown.order.filter { ids.contains($0) }
    }
    var body: some View {
        Menu {
            Button { selection = "" } label: {
                if selection.isEmpty { Label(allLabel, so: "checkmark") } else { Text(allLabel) }
            }
            Divider()
            ForEach(allowedOrder, id: \.self) { id in
                let name = (PosBreakdown.names[id] ?? id) + (sync.pos.first { $0.posId == id }?.lastError != nil ? " · lỗi đồng bộ" : "")
                Button { selection = id } label: {
                    if selection == id { Label(name, so: "checkmark") } else { Text(name) }
                }
            }
        } label: {
            Pill(title: selection.isEmpty ? allLabel : (PosBreakdown.short[selection] ?? selection),
                 on: !selection.isEmpty, leading: AnyView(Group {
                if selection.isEmpty {
                    HStack(spacing: -2) {
                        ForEach(allowedOrder, id: \.self) { id in Circle().fill(PosInfo.color(id)).frame(width: 7, height: 7) }
                    }
                } else { PosBadge(id: selection, size: 18) }
            }))
        }.accessibilityLabel("POS: \(selection.isEmpty ? allLabel : (PosBreakdown.names[selection] ?? selection))")
        .accessibilityAddTraits(selection.isEmpty ? [] : .isSelected)
        .sensoryFeedback(.selection, trigger: selection)
    }
}
/// Chip POS viết tắt (badge nhỏ + 2–4 chữ) cho dải POS một hàng; VoiceOver đọc tên POS đầy đủ.
struct PosMiniChip: View {
    let id: String; let on: Bool; var tight = false
    /// "error" (đỏ: lỗi đồng bộ) nếu có.
    var state: String? = nil
    let tap: () -> Void
    var body: some View {
        Button(action: tap) {
            HStack(spacing: 3) {
                PosBadge(id: id, size: tight ? 14 : 16, muted: !on).background(on ? Color.white.opacity(0.94) : .clear, in: .rect(cornerRadius: 5, style: .continuous))
                Text(PosInfo.abbr[id] ?? id).font(.system(size: 11, weight: .semibold)).lineLimit(1)
                    .foregroundStyle(on ? Color.white : Color.inkSoft)
                if let state { Circle().fill(state == "error" ? Color.bad : Color.warn).frame(width: 5, height: 5) }
            }
            .padding(.leading, tight ? 2 : 3).padding(.trailing, tight ? 5 : 7).padding(.vertical, 5)
            .frame(minHeight: 36)
            .background(on ? Palette.mtBrandPrimary : Palette.card, in: .rect(cornerRadius: MT.rO, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: MT.rO, style: .continuous).strokeBorder(on ? Color.clear : Palette.vienO, lineWidth: 1.5))
            .animation(.snappy(duration: 0.25), value: on)
        }
        .buttonStyle(.bam)
        .accessibilityLabel(PosBreakdown.names[id] ?? id)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Thẻ một POS: dải màu nhạt mép trên, badge + tên + % so kỳ trước, doanh thu to, 3 ô nhỏ, thanh tỷ trọng, sparkline 7 ngày.
struct PosTile: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    @Environment(\.thinking) private var thinking
    let id: String
    let row: API.PosRow?
    var prev: API.PosRow? = nil
    /// Tổng doanh thu các POS (để vẽ thanh tỷ trọng).
    var total: Double = 0
    /// Doanh thu theo ngày (7 ngày gần nhất) nếu có.
    var spark: [Double] = []
    var status: (Color, String)? = nil
    var body: some View {
        let c = PosInfo.color(id)
        VStack(alignment: .leading, spacing: 7) {
            HStack(spacing: 7) {
                PosBadge(id: id, size: 28)
                VStack(alignment: .leading, spacing: 1) {
                    Text(PosBreakdown.short[id] ?? id).font(.footnote.weight(.bold)).foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.8)
                    if let status { Text(status.1).font(.caption.weight(.semibold)).foregroundStyle(status.0).lineLimit(1) }
                }
                Spacer(minLength: 0)
                if !hideMoney, let row, let d = Fmt.delta(row.closedNet, prev?.closedNet) {
                    DeltaPill(d)
                }
            }
            if let row {
                Group {
                    if hideMoney { Text("••• tr ₫").mtFont(.heroNumber) }
                    else { OverviewMoney(money: row.closedNet, size: 30) }
                }.loadingPlaceholder(thinking)
                if !hideMoney, spark.count > 1 { PosSpark(points: spark, tint: c).frame(height: 48) }
                HStack(spacing: 4) {
                    mini("Đơn chốt", Fmt.int(row.closedOrders))
                    mini("GTTB", row.closedOrders > 0 ? (hideMoney ? "•••" : Fmt.short(row.closedNet / row.closedOrders)) : "—")
                    mini("Tỷ lệ chốt", Fmt.pct0(row.shownRate))
                }
                .loadingPlaceholder(thinking)
                if total > 0 {
                    VStack(alignment: .leading, spacing: 2) {
                        Bar(value: row.closedNet / total, tint: c, height: 4)
                        Text("Tỷ trọng \(Fmt.pct0(row.closedNet / total * 100))").font(.caption).foregroundStyle(Color.inkSoft)
                    }
                }
            } else { Skeleton(height: 58) }
        }
        .padding(16).cardSurface()
    }
    private func mini(_ label: String, _ value: String) -> some View {
        StatCell(label: label, value: value)
    }
}

/// Sparkline nhỏ màu POS.
struct PosSpark: View {
    let points: [Double]; let tint: Color
    var body: some View {
        MTTrendChart(points: points.enumerated().map { (Fmt.int(Double($0.offset + 1)), $0.element) }, tint: tint, height: 48, scope: "Doanh thu đơn chốt theo POS trong kỳ")
    }
}
