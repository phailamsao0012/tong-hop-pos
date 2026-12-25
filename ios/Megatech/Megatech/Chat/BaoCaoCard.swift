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

/// Bản 23 (G0): mức máy chủ gán. App không tự tính; giá trị lạ coi như không có.
enum BaoCaoMuc3: String { case tot, theoDoi = "theo-doi", xau
    static func doc(_ s: String?) -> String? { s.flatMap { BaoCaoMuc3(rawValue: $0) != nil ? $0 : nil } }
}

/// Bản 23 (G0): tiến độ KPI tháng của ô số. Trường nào thiếu hay hỏng thì bỏ riêng trường đó.
struct BaoCaoKpi: Codable, Hashable {
    var dat: Double? = nil
    var can: Double? = nil
    var cham: Bool? = nil
    var t: String? = nil
    private enum K: String, CodingKey { case dat, can, cham, t }
    init(dat: Double? = nil, can: Double? = nil, cham: Bool? = nil, t: String? = nil) { self.dat = dat; self.can = can; self.cham = cham; self.t = t }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        dat = try? c.decode(Double.self, forKey: .dat)
        can = try? c.decode(Double.self, forKey: .can)
        cham = try? c.decode(Bool.self, forKey: .cham)
        t = try? c.decode(String.self, forKey: .t)
    }
    /// Phần thanh được tô, 0…1 (đạt trên 100% thì thanh đầy, không tràn).
    static func phan(_ v: Double?) -> Double { min(max((v ?? 0) / 100, 0), 1) }
}

/// Bản 23 (G0): một ô của dòng bảng (theo `cot` của mục).
struct BaoCaoCell: Codable, Hashable {
    var t: String
    var sac: String? = nil
    var nen: Bool? = nil
    private enum K: String, CodingKey { case t, sac, nen }
    init(t: String, sac: String? = nil, nen: Bool? = nil) { self.t = t; self.sac = sac; self.nen = nen }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        t = (try? c.decode(String.self, forKey: .t)) ?? ""
        sac = BaoCaoMuc3.doc(try? c.decode(String.self, forKey: .sac))
        nen = try? c.decode(Bool.self, forKey: .nen)
    }
}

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
    /// Bản 23 (G0): mức, lý do mức xấu, tiến độ KPI.
    var tt: String? = nil
    var ly: String? = nil
    var kpi: BaoCaoKpi? = nil
    /// Ô xấu: máy chủ gán `tt` = `xau`, hoặc thẻ khuôn cũ có `do` mà không có `tt`.
    var xau: Bool { tt == "xau" || (tt == nil && self.do == true) }
}

extension BaoCaoO {
    private enum K: String, CodingKey { case nhan, so, lech, sac, phu, `do`, den, phan, tt, ly, kpi }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        nhan = try c.decode(String.self, forKey: .nhan)
        so = try c.decode(String.self, forKey: .so)
        lech = try c.decodeIfPresent(String.self, forKey: .lech)
        sac = try c.decodeIfPresent(String.self, forKey: .sac)
        phu = try c.decodeIfPresent(String.self, forKey: .phu)
        self.do = try c.decodeIfPresent(Bool.self, forKey: .`do`)
        den = try c.decodeIfPresent(String.self, forKey: .den)
        phan = try c.decodeIfPresent(String.self, forKey: .phan)
        tt = BaoCaoMuc3.doc(try? c.decode(String.self, forKey: .tt))
        ly = try? c.decode(String.self, forKey: .ly)
        kpi = try? c.decode(BaoCaoKpi.self, forKey: .kpi)
    }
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
    /// Bản 23 (G0): mức của dòng, tên team, các ô theo `cot`.
    var tt: String? = nil
    var nhom: String? = nil
    var c: [BaoCaoCell]? = nil
    /// Sửa 15h 23/12: tên ngắn cho cột tên của bảng theo cột ("Gentadox" thay tên POS đủ). VoiceOver vẫn đọc `ten`.
    var ngan: String? = nil
    var title: String { ten ?? t ?? "" }
    /// Tên hiện ở cột tên của bảng theo cột.
    var tenCot: String { (ngan?.isEmpty == false ? ngan : nil) ?? title }
}

extension BaoCaoDong {
    // Trường cũ đọc chặt như trước (sai kiểu thì bỏ cả dòng); trường mới của bản 23 đọc mềm.
    private enum K: String, CodingKey { case ten, t, so, phu, lech, sac, chip, den, tt, nhom, c, ngan }
    init(from decoder: Decoder) throws {
        let k = try decoder.container(keyedBy: K.self)
        ten = try k.decodeIfPresent(String.self, forKey: .ten)
        t = try k.decodeIfPresent(String.self, forKey: .t)
        so = try k.decodeIfPresent(String.self, forKey: .so)
        phu = try k.decodeIfPresent(String.self, forKey: .phu)
        lech = try k.decodeIfPresent(String.self, forKey: .lech)
        sac = try k.decodeIfPresent(String.self, forKey: .sac)
        chip = try k.decodeIfPresent(BaoCaoChip.self, forKey: .chip)
        den = try k.decodeIfPresent(String.self, forKey: .den)
        tt = BaoCaoMuc3.doc(try? k.decode(String.self, forKey: .tt))
        nhom = try? k.decode(String.self, forKey: .nhom)
        ngan = try? k.decode(String.self, forKey: .ngan)
        c = (try? k.decode([Lenient<BaoCaoCell>].self, forKey: .c))?.compactMap(\.value)
    }
}

struct BaoCaoMuc: Codable, Hashable, Identifiable {
    let id: String
    let kieu: String
    let ten: String
    var o: [BaoCaoO]? = nil
    var dong: [BaoCaoDong]? = nil
    var hien: Int? = nil
    var ghiChu: String? = nil
    /// Bản 23 (G0): tiêu đề cột (cột đầu là cột tên), nhãn tab ngắn.
    var cot: [String]? = nil
    var tab: String? = nil

    private enum K: String, CodingKey { case id, kieu, ten, o, dong, hien, ghiChu, cot, tab }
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
        cot = try? c.decode([String].self, forKey: .cot)
        tab = try? c.decode(String.self, forKey: .tab)
    }
    init(id: String, kieu: String, ten: String, o: [BaoCaoO]? = nil, dong: [BaoCaoDong]? = nil, hien: Int? = nil, ghiChu: String? = nil, cot: [String]? = nil, tab: String? = nil) {
        self.id = id; self.kieu = kieu; self.ten = ten; self.o = o; self.dong = dong; self.hien = hien; self.ghiChu = ghiChu; self.cot = cot; self.tab = tab
    }
    /// App biết vẽ kiểu này (kiểu lạ thì bỏ qua).
    var known: Bool {
        switch kieu {
        case "o": return !(o ?? []).isEmpty
        case "dong", "chu-y": return !(dong ?? []).isEmpty
        default: return false
        }
    }
    /// Bản 23 (G4): nhãn tab. `chu-y` lấy `ten`; `dong` lấy `tab`, không có thì theo `id`, còn lại lấy `ten`.
    var nhanTab: String {
        if kieu == "chu-y" { return ten }
        if let tab, !tab.isEmpty { return tab }
        switch id {
        case "pos": return "POS"
        case "team": return "Team"
        case "nguoi": return "Nhân viên"
        case "san-pham": return "Sản phẩm"
        case "du-an": return "Dự án"
        case "hang": return "Hãng"
        case "hang-thang": return "Hãng tháng"
        default: return ten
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

extension BaoCaoMuc {
    /// Tiêu đề cột khi mục này vẽ bảng theo cột (G6). Xét theo TỪNG MỤC: thẻ quá cỡ thì web bỏ `cot` và `c`
    /// của bảng nhiều dòng nhất, mục đó vẽ khuôn cũ (G7) còn các mục khác vẫn vẽ cột.
    var cotBang: [String]? {
        guard kieu == "dong", let cot, cot.count > 1, (dong ?? []).contains(where: { $0.c != nil }) else { return nil }
        return cot
    }
}

/// Bản 23 (G): các phép đọc dữ liệu để vẽ kiểu B. Chỉ đếm và xếp theo dữ liệu máy chủ gửi, không tự tính mức.
extension BaoCao {
    /// Ô đầu của mục `o` (số chính trong khối xanh) và các ô còn lại.
    var oDau: BaoCaoO? { shownMuc.first(where: { $0.kieu == "o" })?.o?.first }
    /// Plan G3: thẻ có từ hai mục `o` trở lên thì mọi ô còn lại của mục đầu và mọi ô của các mục `o` sau
    /// vào chung một lưới, giữ thứ tự máy chủ. Không bỏ ô nào; tên mục `o` thứ hai trở đi không hiện.
    var oPhu: [BaoCaoO] { Array(shownMuc.filter { $0.kieu == "o" }.flatMap { $0.o ?? [] }.dropFirst()) }
    /// Các tab: mục `chu-y` trước, rồi các mục `dong` theo thứ tự máy chủ.
    var tabs: [BaoCaoMuc] {
        let ds = shownMuc.filter { $0.kieu != "o" }
        return ds.filter { $0.kieu == "chu-y" } + ds.filter { $0.kieu != "chu-y" }
    }
    /// Đếm theo `tt` trên mọi ô số (cả ô đầu) và mọi dòng của mục `dong`.
    func dem(_ tt: String) -> Int {
        var n = 0
        for m in shownMuc {
            if m.kieu == "o" { n += (m.o ?? []).filter { $0.tt == tt }.count }
            if m.kieu == "dong" { n += (m.dong ?? []).filter { $0.tt == tt }.count }
        }
        return n
    }
    /// Viên đỏ: số dòng của mục `chu-y` và tên viết thường, ví dụ "4 cần kèm".
    var vienDo: (muc: String, chu: String)? {
        guard let m = shownMuc.first(where: { $0.kieu == "chu-y" }), let n = m.dong?.count, n > 0 else { return nil }
        return (m.id, "\(n) \(m.ten.lowercased())")
    }
    /// Các viên đếm ở khối xanh, theo thứ tự tốt, theo dõi, cần kèm. Số 0 thì không có viên.
    var vienDem: [String] {
        var out: [String] = []
        let tot = dem("tot"), td = dem("theo-doi")
        if tot > 0 { out.append("\(tot) tốt") }
        if td > 0 { out.append("\(td) theo dõi") }
        if let d = vienDo { out.append(d.chu) }
        return out
    }
    /// Chữ bắt đầu bằng + hay − đổi thành ▲ hay ▼ ("+8 tr" → "▲ 8 tr").
    static func muiTen(_ s: String) -> String {
        let t = s.trimmingCharacters(in: .whitespaces)
        guard let f = t.first else { return t }
        let bo = t.dropFirst().trimmingCharacters(in: .whitespaces)
        switch f {
        case "+": return "▲ " + bo
        case "−", "-": return "▼ " + bo
        default: return t
        }
    }
    /// Quá 10 dòng thì hiện 8 dòng và nút "Xem hết"; từ 10 dòng trở xuống hiện đủ.
    /// Ô rộng cả hàng (G3, sửa 15h): ô không có `kpi` mà `phu` dài hơn 36 ký tự.
    static func oRong(_ o: BaoCaoO) -> Bool { o.kpi == nil && (o.phu?.count ?? 0) > 36 }

    /// Xếp các ô số thành hàng, giữ thứ tự máy chủ gửi. Ô rộng nằm một hàng riêng. Số cột tính theo số ô thường:
    /// đúng 3 ô thường thì 3 cột, còn lại 2 cột, chữ rất lớn 1 cột. Hàng chỉ còn một ô ở lưới nhiều cột thì ô đó rộng cả hàng.
    static func hangO(_ ds: [BaoCaoO], chuLon: Bool) -> [[BaoCaoO]] {
        let thuong = ds.filter { !oRong($0) }.count
        let per = chuLon ? 1 : (thuong == 3 ? 3 : 2)
        var out: [[BaoCaoO]] = [], cho: [BaoCaoO] = []
        for o in ds {
            if oRong(o) {
                if !cho.isEmpty { out.append(cho); cho = [] }
                out.append([o])
            } else {
                cho.append(o)
                if cho.count == per { out.append(cho); cho = [] }
            }
        }
        if !cho.isEmpty { out.append(cho) }
        return out
    }

    /// Bản 25: ghi chú của mục (nguyên văn, bỏ khoảng trắng đầu cuối); rỗng thì không hiện.
    static func ghiChuMuc(_ m: BaoCaoMuc) -> String? {
        guard let t = m.ghiChu?.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty else { return nil }
        return t
    }
    /// Số dòng hiện của ghi chú mục: chưa mở thì 2, mở rồi thì hết.
    static let ghiChuSoDong = 2
    static func ghiChuGioiHan(mo: Bool) -> Int? { mo ? nil : ghiChuSoDong }
    static func soDongHien(_ n: Int, moHet: Bool) -> Int { n > 10 && !moHet ? 8 : n }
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
                    // Bản 27: số của thẻ là mọi nhóm đơn, mọi team: không mang nhóm đơn / team con đang chọn của app vào trang.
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
                StaffTableBlock(team: dept, by: "seller", period: p, pos: pos, product: "all",
                                hrTeam: team.isEmpty ? nil : HrUnit(id: team, name: Self.personName(title), dept: dept))
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
            }
            .navigationTitle(team.isEmpty ? "Bảng nhân viên" : Self.personName(title))
            .navigationBarTitleDisplayMode(.inline).brandNav()
        case "viec":
            // C6 (chốt 22/12): app chưa có trang Giao việc. Mở phòng Bot Nhắc việc; chưa có phòng thì hiện một câu.
            if let room = ChatStore.shared.rooms.first(where: { $0.bot == "viec" }) {
                ChatRoomView(roomId: room.id)
            } else {
                TrangRong("Xem việc quá hạn ở mục Giao việc trên web", icon: "checklist")
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .navigationTitle("Giao việc")
                    .navigationBarTitleDisplayMode(.inline).brandNav()
            }
        case "cskh":
            DeptDestination(dept: .cskh, period: p, pos: pos)
        case let h where (h == "mkt" || h == "marketing") && (!(q["team"] ?? "").isEmpty || !(q["marketer"] ?? "").isEmpty || q["sp"] != nil):
            // Bản 27: dòng team / marketer / sản phẩm của thẻ Marketing mở trang đặt sẵn đúng bộ lọc đó.
            DeptPage(title: "Marketing") {
                MarketingView(period: p, pos: pos, marketerId: q["marketer"].flatMap { $0.isEmpty ? nil : $0 },
                              teamId: q["team"].flatMap { $0.isEmpty ? nil : $0 }, product: q["sp"])
            }
        case "mkt", "marketing":
            DeptDestination(dept: .mkt, period: p, pos: pos)
        case "van-don", "ops":
            DeptDestination(dept: .vandon, period: p, pos: pos)
        case "nhan-vien" where q["dept"] == "mkt":
            // Bản 27: marketer không bán hàng: mở Marketing lọc đúng marketer (trang nhân viên chỉ có số bán hàng).
            DeptPage(title: Self.personName(title).isEmpty ? "Marketing" : Self.personName(title)) {
                MarketingView(period: p, pos: pos, initialPage: "people", marketerId: q["id"])
            }
        case "nhan-vien":
            let dept = q["dept"] ?? ""
            StaffDetailView(query: StaffDetailQuery(period: p, pos: pos, team: ["sale", "cskh"].contains(dept) ? dept : "all", product: "all",
                                                    hrTeam: nil, sellerId: q["id"] ?? "", name: Self.personName(title), department: dept))
        case "don":
            let group = q["group"] ?? ""
            // Bản 27: link có `dem` (vd. chot-don-cu) thì gửi kèm, như bảng A.
            OrderListView(query: OrderQuery(start: r.0, end: r.1, posIds: pos.isEmpty ? [] : [pos], group: group,
                                            basis: q["basis"] ?? "created", dem: q["dem"].flatMap { $0.isEmpty ? nil : $0 },
                                            title: BaoCaoLink.orderTitle(group: group, fallback: title),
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

/// Mục đã mở "Xem hết", tab đang chọn, chú thích đang mở (giữ khi ô tin được vẽ lại lúc cuộn).
@MainActor @Observable final class BaoCaoUIState {
    static let shared = BaoCaoUIState()
    var expanded: Set<String> = []
    /// Bản 23 (G4): khoá "messageId|tab" → id mục đang chọn.
    var tab: [String: String] = [:]
    var chuThich: Set<String> = []
    /// Bản 25: "messageId|mục" đã bấm Xem thêm ghi chú mục.
    var ghiChuMo: Set<String> = []
}

// MARK: - Thẻ kiểu B: khay và khối có tab (Bản 23, mục G)

/// Màu riêng của thẻ kiểu B, đủ cặp sáng tối.
enum BaoCaoMau {
    static let khay = Palette.dynamic(0xE3ECE5, 0x1B2620)
    static let thanhTab = Palette.dynamic(0xD3E0D6, 0x26352B)
    static let dauCot = Palette.dynamic(0xF1F6F2, 0x1A2B22)
    static let nenXau = Palette.dynamic(0xFFF6F5, 0x2A1519)
    static let vienXau = Palette.dynamic(0xF4B9BE, 0x6B2A33)
    static let bong = Color(hex: 0x14321E)
    static let chamTot = Color(hex: 0x34C38F)
    static let chamTheoDoi = Color(hex: 0xF5A524)
    static let chamXau = Color(hex: 0xF0475C)
    static let chamKpi = Color(hex: 0xE8890C)
    static func chu(_ sac: String?) -> Color {
        switch sac {
        case "tot": return Color.mtSuccessInk
        case "theo-doi": return Color.mtWarningInk
        case "xau": return Color.mtDangerInk
        default: return Color.mtTextPrimary
        }
    }
    static func cham(_ tt: String?) -> Color {
        switch tt {
        case "tot": return chamTot
        case "theo-doi": return chamTheoDoi
        case "xau": return chamXau
        default: return .clear
        }
    }
    static func doc(_ tt: String?) -> String? {
        switch tt {
        case "tot": return "mức tốt"
        case "theo-doi": return "mức theo dõi"
        case "xau": return "mức xấu"
        default: return nil
        }
    }
}

/// Khối trắng nổi trong khay: bo 16, không viền, bóng hai lớp.
private struct KhoiNoi: ViewModifier {
    var nen: Color = Color.mtSurfaceCard
    var bo: CGFloat = 16
    @Environment(\.colorScheme) private var scheme
    func body(content: Content) -> some View {
        content
            .background(nen, in: RoundedRectangle(cornerRadius: bo, style: .continuous))
            .shadow(color: BaoCaoMau.bong.opacity(scheme == .dark ? 0 : 0.08), radius: 2, y: 1)
            .shadow(color: BaoCaoMau.bong.opacity(scheme == .dark ? 0 : 0.10), radius: 18, y: 8)
    }
}

private extension View {
    func khoiNoi(nen: Color = Color.mtSurfaceCard, bo: CGFloat = 16) -> some View { modifier(KhoiNoi(nen: nen, bo: bo)) }
}

/// Bề rộng lớn nhất của từng cột số trong một bảng (đo chữ thật, rồi mọi dòng dùng chung).
private struct CotRongKey: PreferenceKey {
    static let defaultValue: [Int: CGFloat] = [:]
    static func reduce(value: inout [Int: CGFloat], nextValue: () -> [Int: CGFloat]) {
        value.merge(nextValue()) { max($0, $1) }
    }
}

private extension View {
    func doCot(_ i: Int) -> some View {
        background(GeometryReader { g in Color.clear.preference(key: CotRongKey.self, value: [i: g.size.width]) })
    }
}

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
    /// C11: cỡ chữ máy rất lớn thì ô số xếp một cột.
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var ui = BaoCaoUIState.shared
    @State private var cotRong: [String: [Int: CGFloat]] = [:]

    private var tabs: [BaoCaoMuc] { report.tabs }
    private var tabKey: String { "\(messageId)|tab" }
    private var tabChon: BaoCaoMuc? {
        let id = ui.tab[tabKey]
        return tabs.first(where: { $0.id == id }) ?? tabs.first
    }
    private func an(_ s: String) -> String { BaoCaoMask.apply(s, hide: hideMoney) }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            dauKhay
            khoiXanh
            if !report.oPhu.isEmpty { luoiO }
            if tabs.count > 1 { thanhTab }
            if let m = tabChon { khoiTab(m) }
            // Bản 25: ghi chú của mục hiện ngay dưới bảng, 2 dòng rồi "Xem thêm"; không chỉ nằm sau dấu ⓘ.
            if let m = tabChon, let g = BaoCao.ghiChuMuc(m) {
                GhiChuMuc(text: an(g), mo: Binding(
                    get: { ui.ghiChuMo.contains("\(messageId)|\(m.id)") },
                    set: { v in if v { ui.ghiChuMo.insert("\(messageId)|\(m.id)") } else { ui.ghiChuMo.remove("\(messageId)|\(m.id)") } }
                ))
                .padding(.horizontal, 6)
            }
            if ui.chuThich.contains(messageId), let ct = chuThich { khoiChuThich(ct) }
            chanThe
            if let timeText {
                Text(timeText).coChu(11.5).foregroundStyle(Color.mtTextSecondary)
                    .frame(maxWidth: .infinity, alignment: .trailing)
                    .padding(.horizontal, 6)
            }
        }
        .padding(8)
        .background(BaoCaoMau.khay, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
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

    // MARK: Đầu khay

    private var hinhBot: String { BotHinh.macDinh(report.loai) }

    @ViewBuilder private var dauKhay: some View {
        let ten = card.senderTag.hasPrefix("gửi ") ? "" : card.senderTag
        if !ten.isEmpty {
            HStack(spacing: 10) {
                OHinh(hinhBot, size: 30)
                Text(ten).coChu(15, .semibold).foregroundStyle(Color.mtTextPrimary).lineLimit(1)
            }
            .padding(.horizontal, 6)
            .padding(.top, 4)
            .accessibilityElement(children: .combine)
        }
    }

    // MARK: G2. Khối xanh

    private var khoiXanh: some View {
        let o = report.oDau
        return VStack(alignment: .leading, spacing: 12) {
            tappable(o?.den, title: o?.nhan ?? report.tieuDe) {
                VStack(alignment: .leading, spacing: 12) {
                    if let from = card.chuyenTu {
                        Text("Chuyển tiếp từ \(from.ten)").coChu(12, .bold).foregroundStyle(.white.opacity(0.85))
                    }
                    HStack(spacing: 10) {
                        Ico(hinhBot, size: 20).foregroundStyle(.white)
                            .frame(width: 36, height: 36)
                            .background(.white.opacity(0.16), in: .rect(cornerRadius: 12, style: .continuous))
                            .accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 2) {
                            // Tiêu đề dài xuống 2 dòng, không cắt, không co chữ; dòng phụ tối đa 3 dòng.
                            Text(report.tieuDe).coChu(16, .bold).foregroundStyle(.white)
                                .lineLimit(typeSize.isAccessibilitySize ? 3 : 2).fixedSize(horizontal: false, vertical: true)
                            if let phu = report.phu, !phu.isEmpty {
                                Text(phu).coChu(12).foregroundStyle(.white.opacity(0.8)).lineLimit(3).fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityAddTraits(.isHeader)
                    if let o { soChinh(o) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(.rect)
            }
            if !report.vienDem.isEmpty { vienDemXanh }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background { TheXanhNenKhoi() }
        .clipShape(.rect(cornerRadius: 20, style: .continuous))
        .environment(\.colorScheme, .dark)
    }

    private func soChinh(_ o: BaoCaoO) -> some View {
        let so = an(o.so)
        let lech = o.lech.map { an(BaoCao.muiTen($0)) }
        let phu = o.phu.map(an)
        return VStack(alignment: .leading, spacing: 8) {
            VStack(alignment: .leading, spacing: 0) {
                Text(o.nhan).coChu(12).foregroundStyle(.white.opacity(0.9))
                ViewThatFits(in: .horizontal) {
                    HStack(alignment: .center, spacing: 10) {
                        Text(so).coChu(38, .heavy).monospacedDigit().foregroundStyle(.white).lineLimit(1).fixedSize()
                        if let lech { vienLechTrang(lech, sac: o.sac).fixedSize() }
                        if o.kpi == nil, let phu, !phu.isEmpty { Text(phu).coChu(12.5).foregroundStyle(.white.opacity(0.85)).lineLimit(1).fixedSize() }
                    }
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(alignment: .center, spacing: 10) {
                            Text(so).coChu(38, .heavy).monospacedDigit().foregroundStyle(.white).lineLimit(1).fixedSize()
                            if let lech { vienLechTrang(lech, sac: o.sac).fixedSize() }
                        }
                        if o.kpi == nil, let phu, !phu.isEmpty { Text(phu).coChu(12.5).foregroundStyle(.white.opacity(0.92)).fixedSize(horizontal: false, vertical: true) }
                    }
                    VStack(alignment: .leading, spacing: 4) {
                        Text(so).coChu(38, .heavy).monospacedDigit().foregroundStyle(.white).minimumScaleFactor(0.6).lineLimit(1)
                        if let lech { vienLechTrang(lech, sac: o.sac) }
                        if o.kpi == nil, let phu, !phu.isEmpty { Text(phu).coChu(12.5).foregroundStyle(.white.opacity(0.85)).fixedSize(horizontal: false, vertical: true) }
                    }
                }
            }
            if let k = o.kpi { kpiLon(k) }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(nhanDoc(o))
    }

    private func vienLechTrang(_ s: String, sac: String?) -> some View {
        Text(s).coChu(13, .bold).monospacedDigit()
            .foregroundStyle(sac == "tot" ? Color(hex: 0x0E8258) : Color(hex: 0xA14A00))
            .padding(.horizontal, 9).padding(.vertical, 3)
            .background(.white, in: Capsule())
            .environment(\.colorScheme, .light)
    }

    private func kpiLon(_ k: BaoCaoKpi) -> some View {
        let cham = k.cham == true
        let dat = k.dat.map { "\(Int($0.rounded()))%" } ?? "—"
        let phai: String? = k.can.map { (cham ? "Chậm, phải đạt " : "Kịp, phải đạt ") + "\(Int($0.rounded()))%" } ?? (cham ? "Chậm" : nil)
        return VStack(alignment: .leading, spacing: 6) {
            ThanhKpi(dat: k.dat, can: k.can, cao: 7, nen: .white.opacity(0.22), to: cham ? Color(hex: 0xFFC04D) : .white, vach: .white)
            ViewThatFits(in: .horizontal) {
                HStack {
                    Text("KPI tháng \(dat)\(k.t.map { " · " + an($0) } ?? "")").coChu(12).foregroundStyle(.white.opacity(0.92)).lineLimit(1).fixedSize()
                    Spacer(minLength: 8)
                    if let phai { Text(phai).coChu(12, .semibold).foregroundStyle(cham ? Color(hex: 0xFFD88A) : .white).lineLimit(1).fixedSize() }
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text("KPI tháng \(dat)\(k.t.map { " · " + an($0) } ?? "")").coChu(12).foregroundStyle(.white.opacity(0.92))
                    if let phai { Text(phai).coChu(12, .semibold).foregroundStyle(cham ? Color(hex: 0xFFD88A) : .white) }
                }
            }
        }
    }

    private var vienDemXanh: some View {
        let tot = report.dem("tot"), td = report.dem("theo-doi")
        return FlowHang(spacing: 8) {
            if tot > 0 { vienDem("\(tot) tốt", cham: BaoCaoMau.chamTot) }
            if td > 0 { vienDem("\(td) theo dõi", cham: BaoCaoMau.chamTheoDoi) }
            if let d = report.vienDo {
                Button { withAnimation(.snappy(duration: 0.2)) { ui.tab[tabKey] = d.muc } } label: {
                    vienDem(d.chu, cham: BaoCaoMau.chamXau)
                }
                .buttonStyle(.bam)
                .accessibilityHint("Mở tab \(tabs.first(where: { $0.id == d.muc })?.nhanTab ?? "")")
            }
        }
    }

    private func vienDem(_ t: String, cham: Color) -> some View {
        HStack(spacing: 6) {
            Circle().fill(cham).frame(width: 8, height: 8).accessibilityHidden(true)
            Text(t).coChu(13, .semibold).foregroundStyle(.white)
        }
        .padding(.horizontal, 11).frame(minHeight: 32)
        .background(.white.opacity(0.15), in: Capsule())
        .frame(minHeight: 44)
        .contentShape(.rect)
    }

    // MARK: G3. Ô số

    private var luoiO: some View {
        let hang = BaoCao.hangO(report.oPhu, chuLon: typeSize.isAccessibilitySize)
        let per = hang.map(\.count).max() ?? 1
        return VStack(spacing: 10) {
            ForEach(Array(hang.enumerated()), id: \.offset) { _, row in
                if row.count == 1 && (per > 1 || BaoCao.oRong(row[0])) {
                    oRong(row[0])
                } else {
                    HStack(alignment: .top, spacing: 10) {
                        ForEach(Array(row.enumerated()), id: \.offset) { _, o in oSo(o, hep: per == 3) }
                        if row.count < per { ForEach(0..<(per - row.count), id: \.self) { _ in Color.clear.frame(maxWidth: .infinity, maxHeight: 1) } }
                    }
                    .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }

    /// Ô rộng cả hàng (G3): trái `nhan`, `so`, các viên; phải `phu` canh phải (tối đa 3 dòng) hoặc thanh KPI.
    private func oRong(_ o: BaoCaoO) -> some View {
        let so = an(o.so)
        let lech = o.lech.map { an(BaoCao.muiTen($0)) }
        let xau = o.xau
        let tt = o.tt ?? (xau ? "xau" : nil)
        return tappable(o.den, title: o.nhan) {
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 5) {
                    HStack(spacing: 5) {
                        if tt != nil { Circle().fill(BaoCaoMau.cham(tt)).frame(width: 7, height: 7) }
                        Text(o.nhan).coChu(12).foregroundStyle(Color.mtTextSecondary).lineLimit(1)
                    }
                    Text(so).coChu(22, .bold).monospacedDigit()
                        .foregroundStyle(xau ? Color.mtDangerInk : Color.mtTextPrimary)
                        .lineLimit(1).minimumScaleFactor(0.7)
                    if lech != nil || o.ly != nil {
                        FlowHang(spacing: 5) {
                            if let lech { vienLech(lech, sac: o.sac) }
                            if let ly = o.ly, !ly.isEmpty {
                                Text(ly).coChu(11.5, .semibold).foregroundStyle(Color.mtDangerInk)
                                    .padding(.horizontal, 7).padding(.vertical, 2)
                                    .background(Color.mtDangerBg, in: Capsule())
                            }
                        }
                    }
                }
                .fixedSize(horizontal: true, vertical: false)
                Spacer(minLength: 0)
                if let k = o.kpi {
                    kpiNho(k, hep: false).frame(maxWidth: 200)
                } else if let phu = o.phu, !phu.isEmpty {
                    Text(an(phu)).coChu(11.5).foregroundStyle(Color.mtTextSecondary)
                        .multilineTextAlignment(.trailing).lineLimit(3)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 11)
            .frame(maxWidth: .infinity, alignment: .leading)
            .khoiNoi(nen: xau ? BaoCaoMau.nenXau : Color.mtSurfaceCard)
            .overlay {
                if xau { RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(BaoCaoMau.vienXau, lineWidth: 1.5) }
            }
            .contentShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(nhanDoc(o))
        .accessibilityAddTraits(o.den != nil ? .isButton : [])
    }

    private func kpiNho(_ k: BaoCaoKpi, hep: Bool) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            ThanhKpi(dat: k.dat, can: k.can, cao: 5, nen: Palette.vien, to: k.cham == true ? BaoCaoMau.chamKpi : Color.mtSuccessInk, vach: Color.mtTextPrimary)
            HStack(spacing: 3) {
                Text("KPI \(k.dat.map { "\(Int($0.rounded()))%" } ?? "—")").coChu(hep ? 11 : 11.5).foregroundStyle(Color.mtTextSecondary)
                    .lineLimit(1).minimumScaleFactor(0.8).layoutPriority(1)
                Spacer(minLength: 1)
                if k.cham == true {
                    Text("Chậm").coChu(hep ? 11 : 11.5, .bold).foregroundStyle(Color.mtWarningInk).lineLimit(1).minimumScaleFactor(0.8).layoutPriority(1)
                } else if k.can != nil {
                    Text("Kịp").coChu(hep ? 11 : 11.5, .bold).foregroundStyle(Color.mtSuccessInk).lineLimit(1).minimumScaleFactor(0.8).layoutPriority(1)
                }
            }
        }
    }

    private func oSo(_ o: BaoCaoO, hep: Bool) -> some View {
        let so = an(o.so)
        let lech = o.lech.map { an(BaoCao.muiTen($0)) }
        let xau = o.xau
        let tt = o.tt ?? (xau ? "xau" : nil)
        return tappable(o.den, title: o.nhan) {
            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 5) {
                    if tt != nil { Circle().fill(BaoCaoMau.cham(tt)).frame(width: 7, height: 7) }
                    Text(o.nhan).coChu(12).foregroundStyle(Color.mtTextSecondary).lineLimit(1).minimumScaleFactor(0.8)
                }
                Text(so).coChu(22, .bold).monospacedDigit()
                    .foregroundStyle(xau ? Color.mtDangerInk : Color.mtTextPrimary)
                    .lineLimit(1).minimumScaleFactor(0.7)
                if lech != nil || o.ly != nil {
                    FlowHang(spacing: 5) {
                        if let lech { vienLech(lech, sac: o.sac) }
                        if let ly = o.ly, !ly.isEmpty {
                            Text(ly).coChu(11.5, .semibold).foregroundStyle(Color.mtDangerInk)
                                .padding(.horizontal, 7).padding(.vertical, 2)
                                .background(Color.mtDangerBg, in: Capsule())
                        }
                    }
                }
                Spacer(minLength: 0)
                if let k = o.kpi {
                    kpiNho(k, hep: hep)
                } else if let phu = o.phu, !phu.isEmpty {
                    Text(an(phu)).coChu(11.5).foregroundStyle(Color.mtTextSecondary).lineLimit(3).fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.horizontal, hep ? 10 : 12).padding(.vertical, 11)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .khoiNoi(nen: xau ? BaoCaoMau.nenXau : Color.mtSurfaceCard)
            .overlay {
                if xau { RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(BaoCaoMau.vienXau, lineWidth: 1.5) }
            }
            .contentShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .frame(maxHeight: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(nhanDoc(o))
        .accessibilityAddTraits(o.den != nil ? .isButton : [])
    }

    private func vienLech(_ s: String, sac: String?) -> some View {
        Text(s).coChu(12, .bold).monospacedDigit()
            .foregroundStyle(sac == "tot" ? Color.mtSuccessInk : sac == nil ? Color.mtTextSecondary : Color.mtWarningInk)
            .padding(.horizontal, 7).padding(.vertical, 2)
            .background(sac == "tot" ? Color.mtSuccessBg : sac == nil ? Palette.vien : Color.mtWarningBg, in: Capsule())
    }

    /// G9: "{nhan} {so}, tăng hoặc giảm {lech}, mức …, {ly}".
    private func nhanDoc(_ o: BaoCaoO) -> String {
        var p = ["\(o.nhan) \(an(o.so))"]
        if let l = o.lech?.trimmingCharacters(in: .whitespaces), let f = l.first {
            let bo = an(String(l.dropFirst()).trimmingCharacters(in: .whitespaces))
            p.append(f == "+" ? "tăng \(bo)" : (f == "−" || f == "-") ? "giảm \(bo)" : an(l))
        }
        if let m = BaoCaoMau.doc(o.tt ?? (o.xau ? "xau" : nil)) { p.append(m) }
        if let ly = o.ly { p.append(ly) }
        if let k = o.kpi {
            if let d = k.dat { p.append("KPI tháng \(Int(d.rounded())) phần trăm") }
            if k.cham == true { p.append("chậm") } else if k.can != nil { p.append("kịp") }
            if let c = k.can { p.append("phải đạt \(Int(c.rounded())) phần trăm") }
        } else if let phu = o.phu { p.append(an(phu)) }
        return p.joined(separator: ", ")
    }

    // MARK: G4. Thanh tab

    private var thanhTab: some View {
        let chon = tabChon?.id
        func hang(_ dem: CGFloat) -> some View { HStack(spacing: 2) {
            ForEach(tabs) { m in
                let on = m.id == chon
                Button { withAnimation(.snappy(duration: 0.2)) { ui.tab[tabKey] = m.id } } label: {
                    HStack(spacing: 5) {
                        Text(m.nhanTab).coChu(13, on ? .bold : .semibold).lineLimit(1).fixedSize()
                        if m.kieu == "chu-y", let n = m.dong?.count, n > 0 { huyHieu(n) }
                    }
                    .foregroundStyle(on ? Palette.mtBrandPrimary : Color.mtTextSecondary)
                    .padding(.horizontal, dem)
                    .frame(maxWidth: .infinity, minHeight: 40)
                    .background {
                        if on {
                            RoundedRectangle(cornerRadius: 11, style: .continuous).fill(Color.mtSurfaceCard)
                                .shadow(color: BaoCaoMau.bong.opacity(0.12), radius: 4, y: 2)
                        }
                    }
                    .contentShape(.rect)
                }
                .buttonStyle(.bam)
                .accessibilityLabel(m.kieu == "chu-y" ? "\(m.nhanTab), \(m.dong?.count ?? 0) dòng" : m.nhanTab)
                .accessibilityAddTraits(on ? [.isSelected] : [])
            }
        }
        .padding(3) }
        // Thử đệm 12, rồi 8, rồi 5; vẫn không vừa mới cuộn ngang.
        return ViewThatFits(in: .horizontal) {
            hang(12)
            hang(8)
            hang(5)
            ScrollView(.horizontal, showsIndicators: false) { hang(10).fixedSize() }
        }
        .background(BaoCaoMau.thanhTab, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private func huyHieu(_ n: Int) -> some View {
        Text("\(n)").coChu(11.5, .bold).foregroundStyle(.white).monospacedDigit()
            .padding(.horizontal, 6).frame(minWidth: 20, minHeight: 20)
            .background(Color(hex: 0xE5374C), in: Capsule())
            .accessibilityHidden(true)
    }

    // MARK: Khối của tab đang chọn

    @ViewBuilder private func khoiTab(_ m: BaoCaoMuc) -> some View {
        if m.kieu == "chu-y" { khoiCanhBao(m) }
        else if let cot = m.cotBang { khoiBang(m, cot: cot) }
        else { khoiBangCu(m) }
    }

    private func dongHien(_ m: BaoCaoMuc) -> (ds: [BaoCaoDong], het: Int?) {
        let rows = m.dong ?? []
        let n = BaoCao.soDongHien(rows.count, moHet: ui.expanded.contains("\(messageId)|\(m.id)"))
        return (Array(rows.prefix(n)), n < rows.count ? rows.count : nil)
    }

    private func nutXemHet(_ m: BaoCaoMuc, _ n: Int) -> some View {
        Button { withAnimation(.snappy(duration: 0.2)) { _ = ui.expanded.insert("\(messageId)|\(m.id)") } } label: {
            Text("Xem hết \(n) dòng").coChu(14, .semibold).foregroundStyle(Palette.mtBrandPrimary)
                .frame(maxWidth: .infinity, minHeight: 44)
                .contentShape(.rect)
        }
        .buttonStyle(.bam)
        .overlay(alignment: .top) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }
    }

    // MARK: G5. Khối cảnh báo

    private func khoiCanhBao(_ m: BaoCaoMuc) -> some View {
        let (ds, het) = dongHien(m)
        // Thử một hàng (tên rồi team) cho cả khối; có dòng nào không vừa thì cả khối xếp chồng.
        func cacDong(_ motHang: Bool) -> some View {
            VStack(spacing: 0) {
                ForEach(Array(ds.enumerated()), id: \.offset) { _, d in
                    Rectangle().fill(Palette.mtRowDivider).frame(height: 1)
                    dongCanhBao(d, motHang: motHang)
                }
            }
        }
        return VStack(spacing: 0) {
            HStack(spacing: 10) {
                Ico("exclamationmark.triangle", size: 17).foregroundStyle(.white)
                    .frame(width: 30, height: 30)
                    .background(Color(hex: 0xE5374C), in: .rect(cornerRadius: 9, style: .continuous))
                    .accessibilityHidden(true)
                Text(m.ten).coChu(15, .bold).foregroundStyle(Color.mtDangerInk)
                if let n = m.dong?.count { huyHieu(n) }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 12).padding(.vertical, 11)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.mtDangerBg)
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            ViewThatFits(in: .horizontal) {
                cacDong(true)
                cacDong(false)
            }
            if let het { nutXemHet(m, het) }
        }
        .overlay(alignment: .leading) { Rectangle().fill(Color(hex: 0xE5374C)).frame(width: 4) }
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .khoiNoi()
    }

    private func dongCanhBao(_ d: BaoCaoDong, motHang: Bool) -> some View {
        let so = d.so.map { an($0) }
        let coTen = (d.ten ?? "").isEmpty == false
        let soDuoi = !motHang && typeSize.isAccessibilitySize
        let doc = coTen ? [d.ten, d.nhom, so].compactMap { $0 }.joined(separator: ", ") : an(d.t ?? "")
        return tappable(d.den, title: d.title) {
            HStack(spacing: 8) {
                if coTen {
                    Group {
                        if motHang {
                            HStack(alignment: .firstTextBaseline, spacing: 6) {
                                Text(d.ten ?? "").coChu(14, .semibold).foregroundStyle(Color.mtTextPrimary).lineLimit(1).fixedSize()
                                if let nhom = d.nhom { Text(nhom).coChu(12).foregroundStyle(Color.mtTextSecondary).lineLimit(1).fixedSize() }
                            }
                        } else {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(d.ten ?? "").coChu(14, .semibold).foregroundStyle(Color.mtTextPrimary).lineLimit(2)
                                    .fixedSize(horizontal: false, vertical: true)
                                if let nhom = d.nhom { Text(nhom).coChu(12).foregroundStyle(Color.mtTextSecondary).lineLimit(1) }
                                // Cỡ chữ trợ năng: số xuống hàng dưới tên để tên có cả bề ngang, không bị cắt.
                                if soDuoi, let so { Text(BaoCao.muiTen(so)).coChu(13.5, .bold).monospacedDigit().foregroundStyle(Color.mtDangerInk).lineLimit(1) }
                            }
                            .frame(minWidth: 0, idealWidth: 0)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    if !soDuoi, let so { Text(BaoCao.muiTen(so)).coChu(13.5, .bold).monospacedDigit().foregroundStyle(Color.mtDangerInk).lineLimit(1).fixedSize() }
                } else {
                    Text(an(d.t ?? "")).coChu(14).foregroundStyle(Color.mtTextPrimary)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(minWidth: 0, idealWidth: 0, maxWidth: .infinity, alignment: .leading)
                }
                if d.den != nil { muiPhai }
            }
            .padding(.leading, 16).padding(.trailing, 12).padding(.vertical, 8)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .contentShape(.rect)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Cần chú ý: \(doc)")
        .accessibilityAddTraits(d.den != nil ? .isButton : [])
    }

    // MARK: G6. Khối bảng

    private func dauBang(_ m: BaoCaoMuc) -> some View {
        let ds = m.dong ?? []
        let xau = ds.filter { $0.tt == "xau" }.count, td = ds.filter { $0.tt == "theo-doi" }.count, tot = ds.filter { $0.tt == "tot" }.count
        let hinh: String = switch m.id {
        case "pos": "storefront"
        case "team": "person.3"
        case "nguoi": "person"
        default: "list.bullet"
        }
        return ViewThatFits(in: .horizontal) {
            HStack(spacing: 10) {
                OHinh(hinh, size: 30)
                Text(m.ten).coChu(15, .bold).foregroundStyle(Color.mtTextPrimary).lineLimit(1).fixedSize()
                Spacer(minLength: 6)
                vienMuc(xau: xau, td: td, tot: tot)
            }
            VStack(alignment: .trailing, spacing: 6) {
                HStack(spacing: 10) {
                    OHinh(hinh, size: 30)
                    Text(m.ten).coChu(15, .bold).foregroundStyle(Color.mtTextPrimary).lineLimit(1).minimumScaleFactor(0.85)
                    Spacer(minLength: 0)
                }
                vienMuc(xau: xau, td: td, tot: tot)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 12).padding(.vertical, 11)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

    private func vienMuc(xau: Int, td: Int, tot: Int) -> some View {
        HStack(spacing: 5) {
            if xau > 0 { vienNho("\(xau) xấu", chu: Color.mtDangerInk, nen: Color.mtDangerBg) }
            if td > 0 { vienNho("\(td) theo dõi", chu: Color.mtWarningInk, nen: Color.mtWarningBg) }
            if tot > 0 { vienNho("\(tot) tốt", chu: Color.mtSuccessInk, nen: Color.mtSuccessBg) }
        }
    }

    private func vienNho(_ t: String, chu: Color, nen: Color) -> some View {
        Text(t).coChu(11.5, .semibold).foregroundStyle(chu).lineLimit(1).fixedSize()
            .padding(.horizontal, 7).padding(.vertical, 3)
            .background(nen, in: Capsule())
    }

    private func khoiBang(_ m: BaoCaoMuc, cot: [String]) -> some View {
        let (ds, het) = dongHien(m)
        let r = cotRong[m.id] ?? [:]
        let soCot = cot.count - 1
        let xepHang = m.id == "nguoi"
        // Bề rộng cột: tính cả chữ tiêu đề (dauDu); hoặc chỉ chữ dài nhất của tiêu đề, tiêu đề xuống dòng giữa hai chữ.
        func rong(_ dau: Bool) -> [Int: CGFloat] {
            var o: [Int: CGFloat] = [:]
            for i in 0..<soCot { o[i] = dau ? max(r[i] ?? 0, r[100 + i] ?? 0) : max(r[i] ?? 0, r[200 + i] ?? 0) }
            return o
        }
        func dauCot(_ w: [Int: CGFloat], gian: CGFloat, dauDu: Bool, le: CGFloat, lui: CGFloat) -> some View {
            HStack(alignment: .bottom, spacing: gian) {
                Text(cot[0]).coChu(10.5, .medium).foregroundStyle(Color.mtTextSecondary).lineLimit(1)
                    .padding(.leading, lui)
                    .frame(minWidth: 0, idealWidth: 0, maxWidth: .infinity, alignment: .leading)
                ForEach(1..<cot.count, id: \.self) { i in
                    Text(cot[i]).coChu(10.5, .medium).foregroundStyle(Color.mtTextSecondary)
                        .multilineTextAlignment(.trailing).lineLimit(dauDu ? 1 : 3)
                        .fixedSize(horizontal: dauDu, vertical: true)
                        .frame(width: w[i - 1], alignment: .trailing)
                }
            }
            .padding(.horizontal, le).padding(.vertical, 7)
            .background(BaoCaoMau.dauCot)
            .accessibilityHidden(true)
        }
        // Bảng một hàng: tên không cắt (fixedSize), không vừa thì ViewThatFits bỏ qua bản này.
        func motHang(_ gian: CGFloat, le: CGFloat = 10) -> some View {
            let w = rong(true)
            return VStack(spacing: 0) {
                dauCot(w, gian: gian, dauDu: true, le: le, lui: xepHang ? 28 : 0)
                ForEach(Array(ds.enumerated()), id: \.offset) { i, d in
                    if i > 0 { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }
                    dongBang(d, hang: i + 1, xepHang: xepHang, cot: cot, soCot: soCot, rong: w, gian: gian, le: le)
                }
            }
        }
        // Bảng hai hàng (sửa 15h): cả mục cùng kiểu. Trên: thứ hạng và tên hết bề ngang; dưới: team ở cột đầu, rồi các ô số.
        func haiHang(_ gian: CGFloat, dauDu: Bool) -> some View {
            let w = rong(dauDu)
            return VStack(spacing: 0) {
                dauCot(w, gian: gian, dauDu: dauDu, le: 10, lui: 0)
                ForEach(Array(ds.enumerated()), id: \.offset) { i, d in
                    if i > 0 { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }
                    dongHaiHang(d, hang: i + 1, xepHang: xepHang, cot: cot, soCot: soCot, rong: w, gian: gian)
                }
            }
        }
        return VStack(spacing: 0) {
            dauBang(m)
            ViewThatFits(in: .horizontal) {
                // Plan G6: thu khoảng cột từ 6 xuống 4 pt; vẫn thiếu thì sang hai hàng. Không thu thêm, không thu chữ.
                motHang(6)
                motHang(4)
                haiHang(10, dauDu: true)
                haiHang(6, dauDu: true)
                haiHang(4, dauDu: false)
            }
            // Đo chữ tiêu đề cột ở một lớp ẩn, luôn có, để bề rộng không nhảy qua lại giữa các kiểu.
            .background {
                HStack(spacing: 0) {
                    ForEach(1..<cot.count, id: \.self) { i in
                        Text(cot[i]).coChu(10.5, .medium).lineLimit(1).fixedSize().doCot(100 + i - 1)
                        // Chữ dài nhất của tiêu đề: tiêu đề chỉ xuống dòng giữa hai chữ, không cắt giữa chữ.
                        ForEach(cot[i].split(separator: " ").map(String.init), id: \.self) { w in
                            Text(w).coChu(10.5, .medium).lineLimit(1).fixedSize().doCot(200 + i - 1)
                        }
                    }
                    // Bề rộng ô số đo riêng, không phụ thuộc kiểu bảng đang hiện.
                    ForEach(Array(ds.enumerated()), id: \.offset) { _, d in
                        ForEach(0..<min(soCot, d.c?.count ?? 0), id: \.self) { i in oBang(d.c![i], dau: i == 0).doCot(i) }
                    }
                }
                .hidden()
            }
            .onPreferenceChange(CotRongKey.self) { v in if cotRong[m.id] != v { cotRong[m.id] = v } }
            if let het { nutXemHet(m, het) }
        }
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .khoiNoi()
    }

    private func docDong(_ d: BaoCaoDong, cot: [String], soCot: Int) -> String {
        let o = d.c ?? []
        return ([d.title, d.nhom].compactMap { $0 } + (0..<soCot).compactMap { i in
            i < o.count ? "\(cot[i + 1]) \(an(BaoCao.muiTen(o[i].t)))" : nil
        } + [BaoCaoMau.doc(d.tt)].compactMap { $0 }).joined(separator: ", ")
    }

    private func soHang(_ hang: Int) -> some View {
        Text("\(hang)").coChu(11.5, .bold).monospacedDigit()
            .foregroundStyle(hang <= 3 ? .white : Color.mtTextSecondary)
            .frame(width: 22, height: 22)
            .background(hang <= 3 ? Palette.mtBrandPrimary : Palette.vien, in: Circle())
    }

    private func oCacCot(_ d: BaoCaoDong, soCot: Int, rong: [Int: CGFloat]) -> some View {
        let o = d.c ?? []
        return ForEach(0..<soCot, id: \.self) { i in
            Group {
                if i < o.count { oBang(o[i], dau: i == 0) } else { Text(" ") }
            }
            .frame(width: rong[i], alignment: .trailing)
        }
    }

    private func nenDong<V: View>(_ d: BaoCaoDong, @ViewBuilder _ v: () -> V) -> some View {
        v()
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(d.tt == "xau" ? BaoCaoMau.nenXau : Color.clear)
            .overlay(alignment: .leading) {
                if d.tt != nil { Rectangle().fill(BaoCaoMau.cham(d.tt)).frame(width: 4) }
            }
            .contentShape(.rect)
    }

    private func dongBang(_ d: BaoCaoDong, hang: Int, xepHang: Bool, cot: [String], soCot: Int, rong: [Int: CGFloat], gian: CGFloat, le: CGFloat) -> some View {
        tappable(d.den, title: d.title) {
            nenDong(d) {
                HStack(spacing: gian) {
                    HStack(spacing: 6) {
                        if xepHang { soHang(hang) }
                        VStack(alignment: .leading, spacing: 1) {
                            Text(d.tenCot).coChu(14, .semibold).foregroundStyle(Color.mtTextPrimary).lineLimit(1).fixedSize()
                            if let nhom = d.nhom { Text(nhom).coChu(11).foregroundStyle(Color.mtTextSecondary).lineLimit(1).fixedSize() }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    oCacCot(d, soCot: soCot, rong: rong)
                }
                .padding(.horizontal, le).padding(.vertical, 7)
                .frame(minHeight: 44)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(docDong(d, cot: cot, soCot: soCot))
        .accessibilityAddTraits(d.den != nil ? .isButton : [])
    }

    private func dongHaiHang(_ d: BaoCaoDong, hang: Int, xepHang: Bool, cot: [String], soCot: Int, rong: [Int: CGFloat], gian: CGFloat) -> some View {
        tappable(d.den, title: d.title) {
            nenDong(d) {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 8) {
                        if xepHang { soHang(hang) }
                        // Tên chỉ cắt khi dài hơn cả bề ngang khối.
                        Text(d.tenCot).coChu(14, .semibold).foregroundStyle(Color.mtTextPrimary).lineLimit(1)
                    }
                    .frame(minWidth: 0, idealWidth: 0, maxWidth: .infinity, alignment: .leading)
                    HStack(alignment: .firstTextBaseline, spacing: gian) {
                        Text(d.nhom ?? " ").coChu(11.5).foregroundStyle(Color.mtTextSecondary).lineLimit(1)
                            .frame(minWidth: 0, idealWidth: 0, maxWidth: .infinity, alignment: .leading)
                        oCacCot(d, soCot: soCot, rong: rong)
                    }
                }
                .padding(.horizontal, 10).padding(.vertical, 7)
                .frame(minHeight: 56)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(docDong(d, cot: cot, soCot: soCot))
        .accessibilityAddTraits(d.den != nil ? .isButton : [])
    }

    @ViewBuilder private func oBang(_ c: BaoCaoCell, dau: Bool) -> some View {
        let t = an(c.sac != nil ? BaoCao.muiTen(c.t) : c.t)
        if c.nen == true {
            Text(t).coChu(12.5, .bold).monospacedDigit().foregroundStyle(.white).lineLimit(1).fixedSize()
                .padding(.horizontal, 5).padding(.vertical, 2)
                .background(Color(hex: 0xE5374C), in: Capsule())
        } else {
            Text(t).coChu(13.5, dau || c.sac != nil ? .bold : .regular).monospacedDigit()
                .foregroundStyle(BaoCaoMau.chu(c.sac)).lineLimit(1).fixedSize()
        }
    }

    // MARK: G7. Khối bảng khuôn cũ

    private func khoiBangCu(_ m: BaoCaoMuc) -> some View {
        let (ds, het) = dongHien(m)
        return VStack(spacing: 0) {
            dauBang(m)
            ForEach(Array(ds.enumerated()), id: \.offset) { _, d in
                Rectangle().fill(Palette.mtRowDivider).frame(height: 1)
                dongCu(d)
            }
            if let het { nutXemHet(m, het) }
        }
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .khoiNoi()
    }

    private func dongCu(_ d: BaoCaoDong) -> some View {
        let so = d.so.map(an)
        let lech = d.lech.map { an(BaoCao.muiTen($0)) }
        let phu = d.phu.map(an)
        let doc = [d.title, so, lech, d.chip?.t, phu].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
        let trai = VStack(alignment: .leading, spacing: 2) {
            Text(d.title).coChu(14, .semibold).foregroundStyle(Color.mtTextPrimary).fixedSize(horizontal: false, vertical: true)
            if let phu, !phu.isEmpty { Text(phu).coChu(12).foregroundStyle(Color.mtTextSecondary).fixedSize(horizontal: false, vertical: true) }
        }
        let phai = VStack(alignment: typeSize.isAccessibilitySize ? .leading : .trailing, spacing: 3) {
            if let so { Text(so).coChu(14, .bold).monospacedDigit().foregroundStyle(Color.mtTextPrimary) }
            HStack(spacing: 6) {
                if let lech { Text(lech).coChu(12.5, .semibold).monospacedDigit().foregroundStyle(BaoCaoMau.chu(d.sac == nil ? nil : d.sac == "tot" ? "tot" : "theo-doi")) }
                if let chip = d.chip {
                    if chip.xau == true {
                        Text(chip.t).coChu(12.5, .bold).foregroundStyle(.white)
                            .padding(.horizontal, 7).padding(.vertical, 2)
                            .background(Color(hex: 0xE5374C), in: Capsule())
                    } else {
                        Text(chip.t).coChu(12.5, .medium).foregroundStyle(Color.mtTextPrimary)
                    }
                }
            }
        }
        return tappable(d.den, title: d.title) {
            Group {
                if typeSize.isAccessibilitySize {
                    VStack(alignment: .leading, spacing: 4) { trai; phai }
                } else {
                    HStack(alignment: .center, spacing: 10) { trai.frame(maxWidth: .infinity, alignment: .leading); phai.layoutPriority(1) }
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 8)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .contentShape(.rect)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(doc)
        .accessibilityAddTraits(d.den != nil ? .isButton : [])
    }

    // MARK: G8. Chú thích và chân thẻ

    private var chuThich: String? {
        // Ghi chú của mục đã hiện dưới bảng (bản 25), ⓘ chỉ còn ghi chú chung của thẻ.
        let t = [report.ghiChu].compactMap { $0 }.filter { !$0.isEmpty }
        return t.isEmpty ? nil : t.joined(separator: "\n")
    }

    private func khoiChuThich(_ t: String) -> some View {
        Text(an(t)).coChu(12).foregroundStyle(Color.mtTextSecondary)
            .fixedSize(horizontal: false, vertical: true)
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .khoiNoi()
    }

    /// Chân thẻ (G8). Vừa một hàng thì một hàng; cỡ chữ thường được co nút chính tới 0,8.
    /// Cỡ chữ trợ năng mà chữ nút chính không vừa nguyên cỡ thì Chuyển tiếp xuống hàng dưới, không cắt nút chính.
    private var chanThe: some View {
        ViewThatFits(in: .horizontal) {
            chanMotHang(coDinh: true)
            if !typeSize.isAccessibilitySize { chanMotHang(coDinh: false) }
            chanHaiHang
        }
    }

    private var nutCachTinh: some View {
        let mo = ui.chuThich.contains(messageId)
        return Button {
            withAnimation(.snappy(duration: 0.2)) {
                if mo { ui.chuThich.remove(messageId) } else { ui.chuThich.insert(messageId) }
            }
        } label: {
            Ico(mo ? "info.circle.fill" : "info.circle", size: 20)
                .foregroundStyle(mo ? Palette.mtBrandPrimary : Color.mtTextSecondary)
                .frame(width: 44, height: 46)
                .khoiNoi(bo: 14)
                .contentShape(.rect)
        }
        .buttonStyle(.bam)
        .accessibilityLabel(mo ? "Ẩn cách tính" : "Xem cách tính")
    }

    private func chanMotHang(coDinh: Bool) -> some View {
        let dau = report.nut?.first
        // Chữ nút chính dài ("Mở trang Marketing"): nút Chuyển tiếp gọn theo chữ, nút chính lấy phần còn lại.
        let dai = (dau?.ten.count ?? 0) > 14 && onForward != nil
        return HStack(spacing: 8) {
            if chuThich != nil { nutCachTinh }
            if let dau {
                Button { onOpen(dau.den, dau.ten) } label: {
                    Group {
                        if coDinh { Text(dau.ten).lineLimit(1).fixedSize() }
                        else { Text(dau.ten).lineLimit(1).minimumScaleFactor(0.8).frame(minWidth: 0, idealWidth: 0, maxWidth: .infinity) }
                    }
                    .padding(.horizontal, dai ? -12 : -8)
                }
                .buttonStyle(NutChinhStyle(cao: 46))
                .layoutPriority(dai ? 1 : 0)
            }
            if dai, let onForward {
                Button(action: onForward) { Text("Chuyển tiếp").lineLimit(1).fixedSize().padding(.horizontal, -6) }
                    .buttonStyle(NutPhuStyle(full: false, cao: 46))
                    .fixedSize()
                    .accessibilityLabel("Chuyển tiếp")
            } else if let onForward {
                Button(action: onForward) {
                    Group {
                        if coDinh { Text("Chuyển tiếp").lineLimit(1).fixedSize() }
                        else {
                            ViewThatFits(in: .horizontal) {
                                Label("Chuyển tiếp", so: "arrowshape.turn.up.right").lineLimit(1)
                                Text("Chuyển tiếp").lineLimit(1)
                                Text("Chuyển tiếp").lineLimit(1).minimumScaleFactor(0.7)
                            }
                        }
                    }
                    .padding(.horizontal, -8)
                }
                .buttonStyle(NutPhuStyle(cao: 46))
                .accessibilityLabel("Chuyển tiếp")
            }
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    private var chanHaiHang: some View {
        let dau = report.nut?.first
        return VStack(spacing: 8) {
            HStack(spacing: 8) {
                if chuThich != nil { nutCachTinh }
                if let dau {
                    Button { onOpen(dau.den, dau.ten) } label: {
                        Text(dau.ten).lineLimit(2).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).padding(.horizontal, -8)
                    }
                    .buttonStyle(NutChinhStyle(cao: 46))
                }
            }
            if let onForward {
                Button(action: onForward) { Text("Chuyển tiếp").lineLimit(1) }
                    .buttonStyle(NutPhuStyle(cao: 46))
                    .accessibilityLabel("Chuyển tiếp")
            }
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    // MARK: Phụ

    private var muiPhai: some View {
        // Cỡ cố định: chữ lớn không làm mũi tên to ra, chừa chỗ cho tên.
        Image(systemName: "chevron.right")
            .font(.system(size: 13, weight: .semibold))
            .foregroundStyle(Color.mtTextSecondary)
            .accessibilityHidden(true)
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

/// Thanh tiến độ KPI: tô tới `dat`, vạch ở `can`. Đạt trên 100% thì đầy, không tràn.
private struct ThanhKpi: View {
    let dat: Double?
    let can: Double?
    let cao: CGFloat
    let nen: Color
    let to: Color
    let vach: Color
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(nen)
                Capsule().fill(to).frame(width: g.size.width * BaoCaoKpi.phan(dat))
                if let can {
                    Rectangle().fill(vach).frame(width: 2, height: cao + 6)
                        .offset(x: g.size.width * BaoCaoKpi.phan(can) - 1)
                }
            }
        }
        .frame(height: cao)
        .padding(.vertical, 3)
        .accessibilityHidden(true)
    }
}

/// Nền khối xanh: như thẻ xanh mục A, bo 20.
private struct TheXanhNenKhoi: View {
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .topTrailing) {
                LinearGradient(stops: [.init(color: Color(hex: 0x0D4D27), location: 0), .init(color: Color(hex: 0x186932), location: 0.48), .init(color: Color(hex: 0x26803B), location: 1)],
                               startPoint: UnitPoint(x: 0, y: 0.68), endPoint: UnitPoint(x: 1, y: 0.32))
                RadialGradient(colors: [Color(hex: 0x96D642).opacity(0.45), .clear], center: .topTrailing, startRadius: 0, endRadius: g.size.width * 0.62)
            }
        }
        .accessibilityIgnoresInvertColors()
        .allowsHitTesting(false)
    }
}

/// Xếp các viên theo hàng, hết chỗ thì xuống hàng.
struct FlowHang: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, hang: CGFloat = 0, rong: CGFloat = 0
        for s in subviews {
            let z = s.sizeThatFits(.unspecified)
            if x > 0 && x + z.width > w { y += hang + spacing; x = 0; hang = 0 }
            x += z.width + spacing; hang = max(hang, z.height); rong = max(rong, x - spacing)
        }
        return CGSize(width: proposal.width ?? rong, height: y + hang)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, hang: CGFloat = 0
        for s in subviews {
            let z = s.sizeThatFits(.unspecified)
            if x > bounds.minX && x + z.width > bounds.maxX { y += hang + spacing; x = bounds.minX; hang = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(z))
            x += z.width + spacing; hang = max(hang, z.height)
        }
    }
}

private struct BaoCaoPressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .opacity(configuration.isPressed ? 0.75 : 1)
    }
}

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
                .background(Palette.card)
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

/// Bản 25: ghi chú của mục dưới bảng. Tối đa 2 dòng; chữ dài hơn thì có "Xem thêm", bấm mở hết.
struct GhiChuMuc: View {
    let text: String
    @Binding var mo: Bool
    @State private var caoHet: CGFloat = 0
    @State private var caoGon: CGFloat = 0
    private var dai: Bool { caoHet > caoGon + 1 }

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(text).coChu(12).foregroundStyle(Color.mtTextSecondary)
                .lineLimit(BaoCao.ghiChuGioiHan(mo: mo))
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { if !mo { caoGon = $0 } }
                .background(alignment: .topLeading) {
                    // Bản đo: cao khi không giới hạn dòng, để biết có cần "Xem thêm".
                    Text(text).coChu(12).fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .hidden()
                        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { caoHet = $0 }
                        .accessibilityHidden(true)
                }
            if dai || mo {
                Button { withAnimation(.snappy(duration: 0.2)) { mo.toggle() } } label: {
                    Text(mo ? "Thu gọn" : "Xem thêm").coChu(12.5, .semibold).foregroundStyle(Palette.mtBrandPrimary)
                        .frame(minHeight: 32).contentShape(.rect)
                }
                .buttonStyle(.bam)
            }
        }
        #if DEBUG
        .task { if ProcessInfo.processInfo.environment["MEGATECH_DEMO_GHICHU_MO"] == "1" { mo = true } }
        #endif
    }
}
