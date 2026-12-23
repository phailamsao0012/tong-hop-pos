import SwiftUI
import UIKit

// MARK: - Build 21 phần E: Thẻ báo cáo bấm được (anh Vũ 22/12/2026)
// "báo cáo giờ t không muốn là ảnh, muốn là những thông tin có sự liên kết, có thể tương tác, ấn vào là ra thông tin chi tiết,
// có thể chuyển tiếp cho nhân sự khác". Máy chủ gửi tin kind "zbs" có thêm payload.baoCao (kiểu ở lib/chat/the-bao-cao.ts).
// App chỉ đọc, không tính lại số. Tin không có baoCao (hoặc baoCao hỏng) vẫn vẽ thẻ 5 dòng như Build 20.

/// Đọc mềm: trường hỏng thì coi như không có, không làm hỏng cả tin.
struct Lenient<T: Decodable>: Decodable {
    let value: T?
    init(from decoder: Decoder) throws { value = try? T(from: decoder) }
}

struct BaoCaoChip: Codable, Hashable { let t: String; var xau: Bool? = nil }

/// Ô số lớn đầu thẻ (`kieu: "o"`).
struct BaoCaoO: Codable, Hashable {
    let nhan: String
    let so: String
    var lech: String? = nil
    var sac: String? = nil
    var phu: String? = nil
    var `do`: Bool? = nil
    var den: String? = nil
    /// Bản 23 (C): ô thuộc mục nào của bot (app lọc theo mục đang bật).
    var phan: String? = nil
}

/// Một dòng của mục `dong` (ten, so…) hoặc `chu-y` (t).
struct BaoCaoDong: Codable, Hashable {
    var ten: String? = nil
    var t: String? = nil
    var so: String? = nil
    var phu: String? = nil
    var lech: String? = nil
    var sac: String? = nil
    var chip: BaoCaoChip? = nil
    var den: String? = nil
    var title: String { ten ?? t ?? "" }
}

struct BaoCaoMuc: Codable, Hashable, Identifiable {
    let id: String
    let kieu: String
    let ten: String
    var o: [BaoCaoO]? = nil
    var dong: [BaoCaoDong]? = nil
    var hien: Int? = nil
    var ghiChu: String? = nil

    private enum K: String, CodingKey { case id, kieu, ten, o, dong, hien, ghiChu }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        id = try c.decode(String.self, forKey: .id)
        kieu = try c.decode(String.self, forKey: .kieu)
        ten = (try? c.decode(String.self, forKey: .ten)) ?? ""
        // Dòng hỏng thì bỏ riêng dòng đó.
        o = (try? c.decode([Lenient<BaoCaoO>].self, forKey: .o))?.compactMap(\.value)
        dong = (try? c.decode([Lenient<BaoCaoDong>].self, forKey: .dong))?.compactMap(\.value)
        hien = try? c.decode(Int.self, forKey: .hien)
        ghiChu = try? c.decode(String.self, forKey: .ghiChu)
    }
    init(id: String, kieu: String, ten: String, o: [BaoCaoO]? = nil, dong: [BaoCaoDong]? = nil, hien: Int? = nil, ghiChu: String? = nil) {
        self.id = id; self.kieu = kieu; self.ten = ten; self.o = o; self.dong = dong; self.hien = hien; self.ghiChu = ghiChu
    }
    /// App biết vẽ kiểu này (kiểu lạ thì bỏ qua).
    var known: Bool {
        switch kieu {
        case "o": return !(o ?? []).isEmpty
        case "dong", "chu-y": return !(dong ?? []).isEmpty
        default: return false
        }
    }
}

struct BaoCaoNut: Codable, Hashable { let ten: String; let den: String }

struct BaoCao: Codable, Hashable {
    var v: Int? = 1
    let loai: String
    var ngay: String? = nil
    let tieuDe: String
    var phu: String? = nil
    var muc: [BaoCaoMuc]
    var ghiChu: String? = nil
    var nut: [BaoCaoNut]? = nil

    private enum K: String, CodingKey { case v, loai, ngay, tieuDe, phu, muc, ghiChu, nut }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        v = try? c.decode(Int.self, forKey: .v)
        loai = (try? c.decode(String.self, forKey: .loai)) ?? ""
        ngay = try? c.decode(String.self, forKey: .ngay)
        tieuDe = try c.decode(String.self, forKey: .tieuDe)
        phu = try? c.decode(String.self, forKey: .phu)
        muc = (try c.decode([Lenient<BaoCaoMuc>].self, forKey: .muc)).compactMap(\.value)
        ghiChu = try? c.decode(String.self, forKey: .ghiChu)
        nut = (try? c.decode([Lenient<BaoCaoNut>].self, forKey: .nut))?.compactMap(\.value)
    }
    init(loai: String, ngay: String?, tieuDe: String, phu: String?, muc: [BaoCaoMuc], ghiChu: String? = nil, nut: [BaoCaoNut]? = nil) {
        self.loai = loai; self.ngay = ngay; self.tieuDe = tieuDe; self.phu = phu; self.muc = muc; self.ghiChu = ghiChu; self.nut = nut
    }
    /// Chỉ các mục app vẽ được.
    var shownMuc: [BaoCaoMuc] { muc.filter(\.known) }

    /// Bản 23 (D4): dòng xem trước trên danh sách nói số chính, không nói tên báo cáo.
    /// Ví dụ "Doanh thu công ty 95 tr, tăng 4 tr so hôm qua". Đang ẩn số tiền thì chỉ ghi tên báo cáo.
    func xemTruoc(anSo: Bool) -> String {
        guard !anSo, let o = shownMuc.first(where: { $0.kieu == "o" })?.o?.first else { return tieuDe }
        var t = "\(o.nhan) \(o.so)"
        if let l = o.lech?.trimmingCharacters(in: .whitespaces), !l.isEmpty {
            let soHomQua = (phu ?? "").contains("hôm qua") ? " so hôm qua" : ""
            if l.hasPrefix("+") { t += ", tăng \(l.dropFirst().trimmingCharacters(in: .whitespaces))\(soHomQua)" }
            else if l.hasPrefix("−") || l.hasPrefix("-") { t += ", giảm \(l.dropFirst().trimmingCharacters(in: .whitespaces))\(soHomQua)" }
            else { t += ", \(l)" }
        }
        return t
    }
}

struct BaoCaoChuyenTu: Codable, Hashable { let ten: String; var luc: String? = nil }

// MARK: - Bot báo cáo (C1)

enum ReportBot {
    /// Phòng của một bot báo cáo (máy chủ chat trả `bot`). "he-thong" là phòng Hệ thống cũ.
    /// Bản 23 (C): tên, hình lấy từ máy chủ, app không đặt cứng nữa.
    static func isReportBot(_ id: String?) -> Bool { id.map { !$0.isEmpty && $0 != "he-thong" } ?? false }
}

/// Ô hình của bot: hình hai màu trên nền xanh nhạt; bot màu "do" trên web là ô báo động.
struct ReportBotAvatar: View {
    let room: ChatRoom
    var size: CGFloat = 52
    @State private var bots = BotStore.shared
    var body: some View {
        OHinh(bots.hinh(room), size: size, bao: bots.bao(room))
    }
}

// MARK: - Đường dẫn trong thẻ (C5, C6)

/// Một đường dẫn `app://<trang>?period=…&ngay=…` đã đọc.
struct BaoCaoLink: Hashable {
    let host: String
    let q: [String: String]

    init?(_ den: String) {
        guard let c = URLComponents(string: den.trimmingCharacters(in: .whitespacesAndNewlines)) else { return nil }
        host = (c.host ?? "").lowercased()
        q = Dictionary((c.queryItems ?? []).map { ($0.name, $0.value ?? "") }, uniquingKeysWith: { _, b in b })
    }

    /// C5: có `ngay` thì today/yesterday là đúng ngày đó, month là từ ngày 1 của tháng đó tới `ngay`.
    var period: Period { Self.period(raw: q["period"], ngay: q["ngay"]) }

    static func period(raw: String?, ngay: String?) -> Period {
        if let ngay, Self.isDay(ngay) {
            let today = VNDate.string(.now)
            if raw == "month" {
                let start = String(ngay.prefix(8)) + "01"
                return ngay == today ? .month : .custom(start, ngay)
            }
            if ngay == today && (raw == nil || raw == "today") { return .today }
            return .custom(ngay, ngay)
        }
        switch raw {
        case "yesterday": return .yesterday
        case "week", "7d": return .week
        case "month": return .month
        default: return .today
        }
    }

    static func isDay(_ s: String) -> Bool {
        s.count == 10 && s.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) != nil
    }

    var pos: String {
        let p = q["pos"] ?? ""
        return p == "all" ? "" : p
    }

    /// Tên trang mở ra (bảng thử C6).
    var pageName: String {
        switch host {
        case "tong-quan": return "Tổng quan"
        case "sale": return "Sale"
        case "sale-team": return "So sánh team Sale"
        case "cskh": return "CSKH"
        case "mkt", "marketing": return "Marketing"
        case "van-don", "ops": return "Vận đơn"
        case "nhan-vien": return "Hồ sơ nhân viên"
        case "don": return "Danh sách đơn"
        case "hang": return "Hãng vận chuyển"
        case "viec": return "Giao việc"
        default: return "Tổng quan"
        }
    }

    /// Nhóm đơn mới của thẻ báo cáo.
    static func orderTitle(group: String, fallback: String) -> String {
        switch group {
        case "di": return "Đơn đi"
        case "di-hoan": return "Đơn hoàn"
        case "di-huy": return "Đơn hủy"
        default: return fallback.isEmpty ? "Đơn hàng" : fallback
        }
    }
}

/// C6/C7: trang mở ra khi bấm một ô, một dòng trong thẻ. Đẩy thêm một trang trong tab Tin nhắn; bộ lọc chung của app không đổi
/// vì trang dùng một AppNav riêng mang ngày và POS của dòng vừa bấm.
struct BaoCaoDestination: View {
    let den: String
    let title: String
    @Environment(AppNav.self) private var appNav: AppNav?
    @State private var local: AppNav

    init(den: String, title: String) {
        self.den = den
        self.title = title
        let link = BaoCaoLink(den)
        let n = AppNav()
        let p = link?.period ?? .today
        n.period = p
        n.opsPeriod = p
        n.pos = link?.pos ?? ""
        _local = State(initialValue: n)
    }

    var body: some View {
        content
            .environment(local)
            .onAppear {
                if let appNav {
                    // Chữ Quay lại ghi đúng mục đang đứng ("Tin nhắn"), không phải "Tổng quan".
                    local.tab = appNav.tab
                    local.product = appNav.product
                    local.hrUnit = appNav.hrUnit
                }
            }
    }

    @ViewBuilder private var content: some View {
        let link = BaoCaoLink(den)
        let host = link?.host ?? ""
        let q = link?.q ?? [:]
        let p = link?.period ?? .today
        let pos = link?.pos ?? ""
        let r = p.range
        switch host {
        case "sale":
            DeptDestination(dept: .sale, period: p, pos: pos)
        case "sale-team":
            // C6 (chốt 22/12): bảng từng nhân viên của bộ phận `dept`, lọc đúng team (`hrTeam = team`, kể cả mã wt_…).
            let dept = q["dept"] == "cskh" ? "cskh" : "sale"
            let team = q["team"] ?? ""
            ScrollView {
                StaffTableBlock(team: dept, by: dept == "cskh" ? "care" : "seller", period: p, pos: pos, product: "all",
                                hrTeam: team.isEmpty ? nil : HrUnit(id: team, name: Self.personName(title), dept: dept))
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
            }
            .background(Color.mtBackground)
            .navigationTitle(team.isEmpty ? "Bảng nhân viên" : Self.personName(title))
            .navigationBarTitleDisplayMode(.inline)
        case "viec":
            // C6 (chốt 22/12): app chưa có trang Giao việc. Mở phòng Bot Nhắc việc; chưa có phòng thì hiện một câu.
            if let room = ChatStore.shared.rooms.first(where: { $0.bot == "viec" }) {
                ChatRoomView(roomId: room.id)
            } else {
                TrangRong("Xem việc quá hạn ở mục Giao việc trên web", icon: "checklist")
                    .navigationTitle("Giao việc")
                    .navigationBarTitleDisplayMode(.inline)
            }
        case "cskh":
            DeptDestination(dept: .cskh, period: p, pos: pos)
        case "mkt", "marketing":
            DeptDestination(dept: .mkt, period: p, pos: pos)
        case "van-don", "ops":
            DeptDestination(dept: .vandon, period: p, pos: pos)
        case "nhan-vien":
            let dept = q["dept"] ?? ""
            StaffDetailView(query: StaffDetailQuery(period: p, pos: pos, team: ["sale", "cskh"].contains(dept) ? dept : "all", product: "all",
                                                    hrTeam: nil, sellerId: q["id"] ?? "", name: Self.personName(title), department: dept))
        case "don":
            let group = q["group"] ?? ""
            OrderListView(query: OrderQuery(start: r.0, end: r.1, posIds: pos.isEmpty ? [] : [pos], group: group,
                                            basis: q["basis"] ?? "created", title: BaoCaoLink.orderTitle(group: group, fallback: title),
                                            team: ["sale", "cskh"].contains(q["team"] ?? "") ? (q["team"] ?? "all") : "all"))
        case "hang":
            CarrierDetailView(query: CarrierDetailQuery(carrier: q["ma"] ?? "", start: r.0, end: r.1, posIds: pos.isEmpty ? [] : [pos]))
        default:
            // tong-quan và đường dẫn lạ: Tổng quan.
            OverviewView(initialPos: pos.isEmpty ? nil : pos, initialPeriod: p).hrNotice(dept: "Tất cả")
        }
    }

    /// "Tên NV SALE · Ngoài team" → tên người (bỏ hậu tố bộ phận không cần).
    static func personName(_ s: String) -> String {
        let first = s.components(separatedBy: ":").first ?? s
        return first.trimmingCharacters(in: .whitespaces)
    }
}

// MARK: - Đẩy trang trong tab Tin nhắn

private struct ChatPushRouteKey: EnvironmentKey {
    static let defaultValue: ((Route) -> Void)? = nil
}

extension EnvironmentValues {
    /// Tab Tin nhắn đẩy thêm một trang (C7: Quay lại về đúng chỗ đang xem trong thẻ).
    var chatPushRoute: ((Route) -> Void)? {
        get { self[ChatPushRouteKey.self] }
        set { self[ChatPushRouteKey.self] = newValue }
    }
}

// MARK: - Che số tiền (C10)

enum BaoCaoMask {
    private static let money = try? NSRegularExpression(pattern: #"[+−\-]?\d[\d.,]*\s?(?:tr|tỷ|k)(?![\p{L}])"#)
    /// "Ẩn số tiền": che số tiền (… tr, … k, … tỷ); tỉ lệ và số đơn vẫn hiện.
    static func apply(_ s: String, hide: Bool) -> String {
        guard hide, let money else { return s }
        let ns = s as NSString
        return money.stringByReplacingMatches(in: s, range: NSRange(location: 0, length: ns.length), withTemplate: "•••")
    }
}

/// Mục đã mở "Xem hết" (giữ khi ô tin được vẽ lại lúc cuộn).
@MainActor @Observable final class BaoCaoUIState {
    static let shared = BaoCaoUIState()
    var expanded: Set<String> = []
}

// MARK: - Thẻ (C2–C4, C9–C11)

struct BaoCaoCardView: View {
    let card: ZbsCardData
    let report: BaoCao
    let messageId: String
    var timeText: String? = nil
    var onOpen: (String, String) -> Void
    var onForward: (() -> Void)? = nil
    /// Bản 23 (B): bấm giữ thẻ, chuyển tiếp riêng một mục.
    var onForwardMuc: ((String) -> Void)? = nil
    /// Bản 23 (B): bấm giữ thẻ, mở cài đặt bot gửi thẻ này.
    var onCaiDat: (() -> Void)? = nil

    @AppStorage("thp_hide_money") private var hideMoney = false
    /// C11: cỡ chữ máy rất lớn thì ô số xếp một cột, dòng xếp số xuống dưới tên, không cắt chữ.
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var ui = BaoCaoUIState.shared

    private var green: Color { Palette.mtKpiGreen }
    private var line: Color { Palette.mtCardBorder }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let from = card.chuyenTu {
                Text("Chuyển tiếp từ \(from.ten)")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(green)
                    .padding(.horizontal, 14)
                    .padding(.top, 12)
            }
            VStack(alignment: .leading, spacing: 3) {
                Text(report.tieuDe)
                    .font(.headline)
                    .foregroundStyle(Color.mtTextPrimary)
                    .fixedSize(horizontal: false, vertical: true)
                if let phu = report.phu, !phu.isEmpty {
                    Text(phu)
                        .font(.footnote)
                        .foregroundStyle(Color.mtTextSecondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, card.chuyenTu == nil ? 14 : 4)
            .padding(.bottom, 10)
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)

            ForEach(report.shownMuc) { m in
                mucView(m)
            }

            if let g = report.ghiChu, !g.isEmpty {
                Text(g)
                    .font(.footnote)
                    .foregroundStyle(Color.mtTextSecondary)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .overlay(alignment: .top) { Rectangle().fill(line).frame(height: 1) }
            }

            footer
        }
        .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(line, lineWidth: 1) }
        .contentShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .contextMenu {
            // Bản 23 (B): chuyển tiếp cả thẻ hoặc từng mục, chép số, cài đặt bot.
            if let onForward {
                Button { onForward() } label: { Label("Chuyển tiếp cả thẻ", so: "arrowshape.turn.up.right") }
            }
            if let onForwardMuc, report.shownMuc.count > 1 {
                Menu {
                    ForEach(report.shownMuc) { m in
                        Button(m.ten.isEmpty ? "Số chính" : m.ten) { onForwardMuc(m.id) }
                    }
                } label: { Label("Chuyển tiếp một mục", so: "square.and.arrow.up") }
            }
            if !hideMoney, let chu = report.vanBanSo {
                Button { UIPasteboard.general.string = chu } label: { Label("Chép số", so: "doc.on.doc") }
            }
            if let onCaiDat {
                Button { onCaiDat() } label: { Label("Cài đặt bot", so: "gearshape") }
            }
        }
    }

    // MARK: Mục

    @ViewBuilder private func mucView(_ m: BaoCaoMuc) -> some View {
        switch m.kieu {
        case "o": oGrid(m.o ?? [])
        default: dongList(m)
        }
    }

    private func oGrid(_ items: [BaoCaoO]) -> some View {
        // Hai ô một hàng, hai ô cùng chiều cao; chữ rất lớn thì một ô một hàng.
        let rest = Array(items.dropFirst())
        let per = typeSize.isAccessibilitySize ? 1 : 2
        let rows = stride(from: 0, to: rest.count, by: per).map { Array(rest[$0..<min($0 + per, rest.count)]) }
        return VStack(spacing: 8) {
            if let first = items.first { oCell(first, big: true) }
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                HStack(alignment: .top, spacing: 8) {
                    ForEach(Array(row.enumerated()), id: \.offset) { _, o in oCell(o, big: false, fill: true) }
                    if row.count < per { Color.clear.frame(maxWidth: .infinity, maxHeight: 1) }
                }
                .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.horizontal, 14)
        .padding(.bottom, 12)
    }

    private func oCell(_ o: BaoCaoO, big: Bool, fill: Bool = false) -> some View {
        let so = BaoCaoMask.apply(o.so, hide: hideMoney)
        let lech = o.lech.map { BaoCaoMask.apply($0, hide: hideMoney) }
        let phu = o.phu.map { BaoCaoMask.apply($0, hide: hideMoney) }
        let label = [o.nhan, so, lech.map { "chênh lệch \($0)" }, phu].compactMap { $0 }.joined(separator: ", ")
        return tappable(o.den, title: o.nhan) {
            HStack(alignment: .top, spacing: 6) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(o.nhan).font(.footnote).foregroundStyle(Color.mtTextSecondary)
                    let value = Text(so)
                        .font(big ? .largeTitle.weight(.bold) : .title3.weight(.bold))
                        .monospacedDigit()
                        .foregroundStyle(o.do == true ? Color.mtDangerInk : Color.mtTextPrimary)
                    let delta = lech.map { Text($0).font(.footnote.weight(.semibold)).foregroundStyle(sacColor(o.sac)) }
                    ViewThatFits(in: .horizontal) {
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            value.lineLimit(1).fixedSize()
                            if let delta { delta.lineLimit(1).fixedSize() }
                        }
                        VStack(alignment: .leading, spacing: 2) {
                            value.fixedSize(horizontal: false, vertical: true)
                            if let delta { delta.fixedSize(horizontal: false, vertical: true) }
                        }
                    }
                    if let phu, !phu.isEmpty {
                        Text(phu).font(.footnote).foregroundStyle(Color.mtTextSecondary).fixedSize(horizontal: false, vertical: true)
                    }
                }
                Spacer(minLength: 0)
                if o.den != nil { chevron }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 10)
            .frame(maxWidth: .infinity, minHeight: 44, maxHeight: fill ? .infinity : nil, alignment: .topLeading)
            .background(Palette.mtRowStripe, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .frame(maxHeight: fill ? .infinity : nil)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityAddTraits(o.den != nil ? .isButton : [])
    }

    private func dongList(_ m: BaoCaoMuc) -> some View {
        let rows = m.dong ?? []
        let key = "\(messageId)|\(m.id)"
        let open = ui.expanded.contains(key)
        let limit = (m.hien ?? 0) > 0 && !open ? min(m.hien ?? rows.count, rows.count) : rows.count
        return VStack(alignment: .leading, spacing: 0) {
            Text(m.ten)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Color.mtTextSecondary)
                .padding(.horizontal, 14)
                .padding(.bottom, 4)
                .accessibilityAddTraits(.isHeader)
            ForEach(Array(rows.prefix(limit).enumerated()), id: \.offset) { _, d in
                if m.kieu == "chu-y" { chuYRow(d) } else { dongRow(d) }
            }
            if limit < rows.count {
                Button {
                    ui.expanded.insert(key)
                } label: {
                    Text("Xem hết \(rows.count) dòng")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(green)
                        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                        .padding(.horizontal, 14)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.bam)
            }
            if let g = m.ghiChu, !g.isEmpty {
                Text(g).font(.footnote).foregroundStyle(Color.mtTextSecondary)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 14).padding(.bottom, 8)
            }
        }
        .padding(.top, 12)
        .padding(.bottom, 4)
        .overlay(alignment: .top) { Rectangle().fill(line).frame(height: 1) }
    }

    private func chuYRow(_ d: BaoCaoDong) -> some View {
        let t = BaoCaoMask.apply(d.title, hide: hideMoney)
        return tappable(d.den, title: d.title) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Ico("exclamationmark.triangle")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Color.mtDangerInk)
                Text(t).font(.subheadline).foregroundStyle(Color.mtTextPrimary)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if d.den != nil { chevron }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 9)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .contentShape(Rectangle())
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Cần chú ý: \(t)")
        .accessibilityAddTraits(d.den != nil ? .isButton : [])
    }

    private func dongRow(_ d: BaoCaoDong) -> some View {
        let so = d.so.map { BaoCaoMask.apply($0, hide: hideMoney) }
        let lech = d.lech.map { BaoCaoMask.apply($0, hide: hideMoney) }
        let phu = d.phu.map { BaoCaoMask.apply($0, hide: hideMoney) }
        let label = [d.title, so, lech.map { "chênh lệch \($0)" }, d.chip?.t, phu].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
        return tappable(d.den, title: d.title) {
            HStack(alignment: .center, spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(d.title).font(.subheadline.weight(.semibold)).foregroundStyle(Color.mtTextPrimary)
                        .fixedSize(horizontal: false, vertical: true)
                    if typeSize.isAccessibilitySize, so != nil || lech != nil {
                        Text([so, lech].compactMap { $0 }.joined(separator: "  "))
                            .font(.subheadline.weight(.bold)).monospacedDigit()
                            .foregroundStyle(lech != nil && so == nil ? sacColor(d.sac) : Color.mtTextPrimary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if let phu, !phu.isEmpty {
                        Text(phu).font(.footnote).foregroundStyle(Color.mtTextSecondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if let chip = d.chip {
                        Text(chip.t)
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(chip.xau == true ? Color.mtDangerInk : Color.mtTextSecondary)
                            .padding(.horizontal, 7).padding(.vertical, 1)
                            .background(chip.xau == true ? Color.mtDangerBg : Palette.mtRowStripe,
                                        in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if !typeSize.isAccessibilitySize {
                    VStack(alignment: .trailing, spacing: 2) {
                        if let so { Text(so).font(.subheadline.weight(.bold)).monospacedDigit().foregroundStyle(Color.mtTextPrimary) }
                        if let lech { Text(lech).font(.footnote.weight(.semibold)).foregroundStyle(sacColor(d.sac)) }
                    }
                    .layoutPriority(1)
                }
                if d.den != nil { chevron }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 9)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .contentShape(Rectangle())
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityAddTraits(d.den != nil ? .isButton : [])
    }

    // MARK: Chân thẻ

    private var footer: some View {
        let first = report.nut?.first
        return VStack(spacing: 0) {
            HStack(spacing: 0) {
                if let first {
                    Button { onOpen(first.den, first.ten) } label: {
                        Text(first.ten).font(.subheadline.weight(.semibold)).foregroundStyle(green)
                            .multilineTextAlignment(.center)
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.bam)
                }
                if let onForward {
                    if first != nil { Rectangle().fill(line).frame(width: 1) }
                    Button(action: onForward) {
                        Label("Chuyển tiếp", so: "arrowshape.turn.up.right")
                            .font(.subheadline.weight(.semibold)).foregroundStyle(green)
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.bam)
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .overlay(alignment: .top) { Rectangle().fill(line).frame(height: 1) }
            if let timeText {
                Text(timeText)
                    .font(.caption2)
                    .foregroundStyle(Color.mtTextSecondary)
                    .frame(maxWidth: .infinity, alignment: .trailing)
                    .padding(.horizontal, 14)
                    .padding(.bottom, 8)
            }
        }
    }

    // MARK: Phụ

    private var chevron: some View {
        Image(systemName: "chevron.right")
            .font(.footnote.weight(.semibold))
            .foregroundStyle(Color.mtTextSecondary)
            .accessibilityHidden(true)
    }

    private func sacColor(_ sac: String?) -> Color {
        switch sac {
        case "tot": return Color.mtSuccessInk
        case "xau": return Color.mtDangerInk
        default: return Color.mtTextSecondary
        }
    }

    /// C6 (23/12): thẻ team ("Team mẫu: báo cáo …") mở bảng team từ ô số hoặc dòng ngày thì tên team là phần trước dấu hai chấm của `tieuDe`.
    static func linkTitle(_ den: String, title: String, tieuDe: String) -> String {
        guard BaoCaoLink(den)?.host == "sale-team", let c = tieuDe.firstIndex(of: ":") else { return title }
        let team = tieuDe[..<c].trimmingCharacters(in: .whitespaces)
        return team.isEmpty ? title : team
    }

    /// C4: có `den` thì bấm được, không có thì là chữ thường.
    @ViewBuilder private func tappable<V: View>(_ den: String?, title: String, @ViewBuilder _ content: () -> V) -> some View {
        if let den, !den.isEmpty {
            Button { onOpen(den, Self.linkTitle(den, title: title, tieuDe: report.tieuDe)) } label: { content() }
                .buttonStyle(BaoCaoPressStyle())
        } else {
            content()
        }
    }
}

private struct BaoCaoPressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(configuration.isPressed ? Palette.mtRowStripe : Color.clear)
    }
}

// MARK: - Chuyển tiếp (C8)

struct BaoCaoForwardTarget: Identifiable, Hashable {
    let id: String          // "p:<uid>" hoặc "r:<roomId>"
    let name: String
    let sub: String
    let person: ChatPerson?
    let roomId: String?
}

/// C8: kết quả chuyển tiếp. Chỉ đếm nơi gửi được. Gửi được hết thì đóng bảng và báo số nơi đã gửi;
/// hỏng hết thì giữ nguyên lựa chọn và báo "Chưa chuyển tiếp được, thử lại sau"; hỏng một phần thì báo đã gửi mấy, chưa gửi ai,
/// chỉ giữ chọn những nơi chưa gửi.
struct BaoCaoForwardOutcome: Equatable {
    let close: Bool
    let notice: String
    let keep: Set<String>

    init(picks: [(id: String, name: String)], ok: Set<String>) {
        let failed = picks.filter { !ok.contains($0.id) }
        let sent = picks.count - failed.count
        if failed.isEmpty {
            close = true
            notice = "Đã chuyển tiếp cho \(sent) người hoặc nhóm"
            keep = []
        } else if sent == 0 {
            close = false
            notice = "Chưa chuyển tiếp được, thử lại sau"
            keep = Set(picks.map(\.id))
        } else {
            close = false
            notice = "Đã gửi cho \(sent) người hoặc nhóm. Chưa gửi được cho: \(failed.map(\.name).joined(separator: ", ")). Bấm Gửi để thử lại những nơi này."
            keep = Set(failed.map(\.id))
        }
    }
}

struct BaoCaoForwardSheet: View {
    let roomId: String
    let message: ChatMessage
    let report: BaoCao
    var onDone: (String?) -> Void

    @State private var store = ChatStore.shared
    @State private var chosenMuc: Set<String>
    @State private var chosen: Set<String> = []
    @State private var search = ""
    @State private var note = ""
    @State private var sending = false
    /// Câu báo khi chưa chuyển tiếp được hết (bảng vẫn mở).
    @State private var failure: String?
    @Environment(\.dismiss) private var dismiss

    init(roomId: String, message: ChatMessage, report: BaoCao, chiMuc: String? = nil, onDone: @escaping (String?) -> Void) {
        self.roomId = roomId
        self.message = message
        self.report = report
        self.onDone = onDone
        // Bản 23 (B): "Chuyển tiếp một mục" chọn sẵn đúng mục đó.
        let tatCa = Set(report.shownMuc.map(\.id))
        _chosenMuc = State(initialValue: chiMuc.map { tatCa.contains($0) ? [$0] : tatCa } ?? tatCa)
    }

    /// Đủ người và nhóm có thể nhận (không theo ô tìm): người đã chọn ở lần tìm trước vẫn còn khi đổi chữ tìm.
    private var allTargets: [BaoCaoForwardTarget] {
        let groups = store.rooms
            .filter { $0.kind == .group }
            .map { BaoCaoForwardTarget(id: "r:\($0.id)", name: $0.name, sub: "Nhóm · \($0.memberIds.count) thành viên", person: nil, roomId: $0.id) }
        let people = store.people
            .filter { $0.id != store.me.id && !ChatRoom.systemIds.contains($0.id) && !$0.id.hasPrefix("bot-") }
            .map { BaoCaoForwardTarget(id: "p:\($0.id)", name: $0.name, sub: $0.title ?? $0.team, person: $0, roomId: nil) }
        return people + groups
    }

    private var searching: Bool { !search.trimmingCharacters(in: .whitespaces).isEmpty }

    /// Danh sách đang hiện, lọc theo ô tìm.
    private var targets: [BaoCaoForwardTarget] { Self.visible(allTargets, search: search) }

    static func visible(_ all: [BaoCaoForwardTarget], search: String) -> [BaoCaoForwardTarget] {
        let k = SearchText.fold(search.trimmingCharacters(in: .whitespaces))
        guard !k.isEmpty else { return all }
        return all.filter { SearchText.fold($0.name).contains(k) || SearchText.fold($0.sub).contains(k) }
    }

    /// Nơi sẽ gửi: lấy từ danh sách đủ, không từ danh sách đang lọc.
    static func picks(_ all: [BaoCaoForwardTarget], chosen: Set<String>) -> [BaoCaoForwardTarget] {
        all.filter { chosen.contains($0.id) }
    }

    private var canSend: Bool { !chosen.isEmpty && !chosenMuc.isEmpty && !sending }

    var body: some View {
        NavigationStack {
            List {
                // Đang tìm: chỉ hiện người/nhóm khớp ngay dưới ô tìm (mục và lời nhắn ẩn tạm, lựa chọn giữ nguyên).
                if !searching {
                    Section("Gửi những mục nào") {
                        ForEach(report.shownMuc) { m in
                            checkRow(m.ten, on: chosenMuc.contains(m.id)) {
                                if chosenMuc.contains(m.id) { chosenMuc.remove(m.id) } else { chosenMuc.insert(m.id) }
                            }
                        }
                    }
                }
                Section(searching ? "Kết quả tìm" : "Gửi cho ai") {
                    if searching && targets.isEmpty {
                        Text("Không tìm thấy ai").foregroundStyle(Color.mtTextSecondary)
                    }
                    ForEach(targets) { t in
                        checkRow(t.name, sub: t.sub, on: chosen.contains(t.id), round: true) {
                            if chosen.contains(t.id) { chosen.remove(t.id) } else { chosen.insert(t.id) }
                        }
                    }
                }
                if !searching {
                    Section("Lời nhắn") {
                        TextField("Lời nhắn (không bắt buộc)", text: $note, axis: .vertical)
                            .lineLimit(1...4)
                    }
                }
            }
            .scrollDismissesKeyboard(.immediately)
            .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Tìm tên người hoặc nhóm")
            .navigationTitle("Chuyển tiếp báo cáo")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
            }
            .safeAreaInset(edge: .bottom) {
                VStack(spacing: 8) {
                if let failure {
                    // Câu báo chưa gửi được nằm ngay trên nút Gửi, luôn thấy dù danh sách đã cuộn; VoiceOver đọc ngay khi hiện.
                    Label(failure, so: "exclamationmark.triangle.fill")
                        .font(.subheadline)
                        .foregroundStyle(Palette.baoA)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 16)
                        .padding(.top, 10)
                        .accessibilityElement(children: .combine)
                        .onAppear { UIAccessibility.post(notification: .announcement, argument: failure) }
                        .onChange(of: failure) { _, v in UIAccessibility.post(notification: .announcement, argument: v) }
                }
                Button {
                    send()
                } label: {
                    Text(chosenMuc.isEmpty ? "Chọn ít nhất một mục" : "Gửi \(chosenMuc.count) mục\(chosen.isEmpty ? "" : " cho \(chosen.count)")")
                        .font(.headline)
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity, minHeight: 50)
                        .background(Palette.mtKpiGreen, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                .buttonStyle(.bam)
                .disabled(!canSend)
                .opacity(canSend ? 1 : 0.4)
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                }
                .background(.bar)
            }
        }
    }

    private func checkRow(_ title: String, sub: String? = nil, on: Bool, round: Bool = false, toggle: @escaping () -> Void) -> some View {
        Button(action: toggle) {
            HStack(spacing: 12) {
                Ico(on ? (round ? "checkmark.circle.fill" : "checkmark.square.fill") : (round ? "circle" : "square"))
                    .font(.title3)
                    .foregroundStyle(on ? Palette.mtKpiGreen : Color.mtTextSecondary)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).foregroundStyle(Color.mtTextPrimary)
                    if let sub, !sub.isEmpty { Text(sub).font(.footnote).foregroundStyle(Color.mtTextSecondary) }
                }
                Spacer(minLength: 0)
            }
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.bam)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func send() {
        guard canSend else { return }
        sending = true
        failure = nil
        let picks = Self.picks(allTargets, chosen: chosen)
        let all = Set(report.shownMuc.map(\.id))
        let muc: [String]? = chosenMuc == all ? nil : report.shownMuc.map(\.id).filter { chosenMuc.contains($0) }
        let text = note.trimmingCharacters(in: .whitespacesAndNewlines)
        Task { @MainActor in
            var ok: Set<String> = []
            for t in picks {
                var rid = t.roomId
                if rid == nil, let p = t.person { rid = await store.directRoom(with: p) }
                guard let rid, let r = store.rooms.first(where: { $0.id == rid }), r.kind != .bot else { continue }
                if await store.forwardReport(from: roomId, message: message, to: rid, muc: muc, text: text) { ok.insert(t.id) }
            }
            sending = false
            let res = BaoCaoForwardOutcome(picks: picks.map { ($0.id, $0.name) }, ok: ok)
            if res.close {
                onDone(res.notice)
                dismiss()
            } else {
                // Hỏng hết hoặc hỏng một phần: giữ bảng mở, giữ mục; chỉ giữ chọn những nơi chưa gửi để bấm lại không gửi trùng.
                chosen = res.keep
                failure = res.notice
            }
        }
    }
}

extension BaoCao {
    /// Bản 23 (B) "Chép số": tiêu đề và các ô số chính, mỗi ô một dòng. Không có ô số thì nil.
    var vanBanSo: String? {
        let o = shownMuc.filter { $0.kieu == "o" }.flatMap { $0.o ?? [] }
        guard !o.isEmpty else { return nil }
        return ([tieuDe] + o.map { x in "\(x.nhan): \(x.so)" + (x.lech.map { " (\($0))" } ?? "") }).joined(separator: "\n")
    }
}
