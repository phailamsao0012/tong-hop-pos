import SwiftUI
import UIKit

// Voucher điện tử gửi khách qua Zalo (plan 2027-01-02-voucher-dien-tu, anh Vũ duyệt 02/01/2027).
// CSKH chọn khách, bấm Tạo: máy chủ sinh mã ngẫu nhiên và gắn luôn cho khách đó. Khách mua thì kiểm mã kèm khách đang mua:
// đúng khách xanh; sai khách đỏ "Thông tin khách hàng không đúng" mà vẫn có nút "Vẫn dùng" (anh 02/01: không chặn, có lịch sử).
// Hợp đồng: GET/POST /api/voucher/dien-tu, GET /api/voucher/dien-tu/anh?to=&mat=, POST /api/voucher/dien-tu/huy,
// POST /api/voucher/kiem, /dinh, /lich-su (thêm trường). Mức giảm, tên chương trình lấy từ máy chủ, không viết cứng.
// App chỉ hiện tieuDe + dong máy chủ gửi. Không lưu ảnh voucher xuống máy, không ghi mã ra log.

private extension KeyedDecodingContainer {
    func vdt<T: Decodable>(_ k: Key) -> T? { (try? decodeIfPresent(T.self, forKey: k)) ?? nil }
    func vdtChu(_ k: Key) -> [String] { ((try? decode([Lenient<String>].self, forKey: k)) ?? []).compactMap(\.value) }
}
private struct VdtThu<T: Decodable>: Decodable { let v: T?; init(from d: Decoder) throws { v = try? T(from: d) } }

/// Một mức giảm theo giá trị đơn. den nil = không có trần.
struct VdtMuc: Decodable, Equatable {
    var tu: Double
    var tuHon: Bool
    var den: Double?
    var denHet: Bool
    var giam: Double
    private enum K: String, CodingKey { case tu, tuHon, den, denHet, giam }
    init(tu: Double, tuHon: Bool = false, den: Double? = nil, denHet: Bool = false, giam: Double) {
        self.tu = tu; self.tuHon = tuHon; self.den = den; self.denHet = denHet; self.giam = giam
    }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        guard let a: Double = c.vdt(.tu), let g: Double = c.vdt(.giam) else {
            throw DecodingError.keyNotFound(K.tu, .init(codingPath: c.codingPath, debugDescription: "tu, giam"))
        }
        tu = a; giam = g; tuHon = c.vdt(.tuHon) ?? false; den = c.vdt(.den); denHet = c.vdt(.denHet) ?? false
    }
    /// "Từ 500.000đ đến dưới 1.000.000đ: giảm 20.000đ" (số lấy từ máy chủ).
    var chu: String {
        let a = (tuHon ? "Trên " : "Từ ") + VdtChu.tien(tu)
        let b = den.map { (denHet ? " đến hết " : " đến dưới ") + VdtChu.tien($0) } ?? ""
        return a + b + ": giảm " + VdtChu.tien(giam)
    }
}

/// Loại voucher (chương trình) chủ hệ thống đặt trên web.
struct VdtLoai: Decodable, Equatable, Identifiable {
    let id: Int
    var ten: String
    var dau: String?
    var tu: String?
    var han: String?
    var qua: String?
    var coForm: Bool
    var tt: String?
    var muc: [VdtMuc]
    private enum K: String, CodingKey { case id, ten, dau, tu, han, qua, coForm, tt, muc }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        let so: Int? = c.vdt(.id)
        let chu: String? = c.vdt(.id)
        guard let i = so ?? chu.flatMap({ Int($0) }) else { throw DecodingError.keyNotFound(K.id, .init(codingPath: c.codingPath, debugDescription: "id")) }
        id = i; ten = c.vdt(.ten) ?? "Loại \(i)"; dau = c.vdt(.dau); tu = c.vdt(.tu); han = c.vdt(.han)
        qua = (c.vdt(.qua) as String?).flatMap { $0.trimmingCharacters(in: .whitespaces).isEmpty ? nil : $0 }
        coForm = c.vdt(.coForm) ?? false; tt = c.vdt(.tt)
        muc = ((c.vdt(.muc) as [VdtThu<VdtMuc>]?) ?? []).compactMap(\.v)
    }
    /// Tạo được: chương trình chưa hết và đã có form ảnh. Loại "chua_toi" vẫn tạo và gửi trước được.
    var taoDuoc: Bool { tt != "het" && coForm }
    var ngay: String { [tu.map(VoucherHan.hien), han.map(VoucherHan.hien)].compactMap { $0 }.joined(separator: " – ") }
}

struct VdtTong: Decodable, Equatable {
    var tao = 0, chuaDung = 0, daDung = 0, saiKhach = 0, quaHan = 0, huy = 0
    private enum K: String, CodingKey { case tao, chuaDung, daDung, saiKhach, quaHan, huy }
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        tao = c.vdt(.tao) ?? 0; chuaDung = c.vdt(.chuaDung) ?? 0; daDung = c.vdt(.daDung) ?? 0
        saiKhach = c.vdt(.saiKhach) ?? 0; quaHan = c.vdt(.quaHan) ?? 0; huy = c.vdt(.huy) ?? 0
    }
}

/// Một voucher điện tử (một dòng `ds`). to = khoá, không phải mã.
struct VdtVoucher: Decodable, Equatable, Identifiable {
    let to: String
    var bo: Int?
    var loai: String?
    var ma: String?
    var tt: String?
    var tu: String?
    var han: String?
    var khach: String?
    var sdt: String?
    var tenPos: String?
    var ai: String?
    var ngay: String?
    var gio: String?
    var saiKhach = false
    var don: String?
    var choDon = false
    var huyDuoc = false
    var goDuoc = false
    var coAnh = false
    var id: String { to }
    private enum K: String, CodingKey { case to, bo, loai, ma, tt, tu, han, khach, sdt, tenPos, ai, ngay, gio, saiKhach, don, choDon, huyDuoc, goDuoc, coAnh }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        guard let t: String = c.vdt(.to), !t.isEmpty else { throw DecodingError.keyNotFound(K.to, .init(codingPath: c.codingPath, debugDescription: "to")) }
        to = t; bo = c.vdt(.bo); loai = c.vdt(.loai); ma = c.vdt(.ma); tt = c.vdt(.tt); tu = c.vdt(.tu); han = c.vdt(.han)
        khach = c.vdt(.khach); sdt = c.vdt(.sdt); tenPos = c.vdt(.tenPos); ai = c.vdt(.ai); ngay = c.vdt(.ngay); gio = c.vdt(.gio)
        saiKhach = c.vdt(.saiKhach) ?? false
        let donSo: Int? = c.vdt(.don)
        don = c.vdt(.don) ?? donSo.map(String.init)
        choDon = c.vdt(.choDon) ?? false; huyDuoc = c.vdt(.huyDuoc) ?? false; goDuoc = c.vdt(.goDuoc) ?? false; coAnh = c.vdt(.coAnh) ?? false
    }
    var ttChu: String { VdtChu.tt(tt) }
    var ttMau: VoucherMau { VoucherMau(may: VdtChu.ttMau(tt)) }
    /// Dòng phụ: khách · cửa hàng · người tạo, lúc. Phần bị che (nil) thì bỏ.
    var phu: String {
        let kh = [khach, sdt].compactMap { $0?.isEmpty == false ? $0 : nil }.joined(separator: " ")
        let luc = [gio, ngay.map(VoucherHan.hien)].compactMap { $0 }.joined(separator: " ")
        let nguoi = [ai, luc.isEmpty ? nil : luc].compactMap { $0?.isEmpty == false ? $0 : nil }.joined(separator: ", ")
        return [kh, tenPos ?? "", nguoi].filter { !$0.isEmpty }.joined(separator: " · ")
    }
    /// Đã dùng hay đã huỷ thì không mời gửi lại ảnh.
    var guiDuoc: Bool { coAnh && tt != "da_dung" && tt != "huy" }
}

/// GET /api/voucher/dien-tu. Máy chủ đã lọc theo quyền; app không lọc thêm theo người.
struct VdtDs: Decodable, Equatable {
    var bat = true
    var homNay: String?
    var tao = false
    var sua = false
    var loai: [VdtLoai] = []
    var tong: VdtTong?
    var ds: [VdtVoucher] = []
    private enum K: String, CodingKey { case bat, homNay, tao, sua, loai, tong, ds }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        bat = c.vdt(.bat) ?? true; homNay = c.vdt(.homNay); tao = c.vdt(.tao) ?? false; sua = c.vdt(.sua) ?? false
        loai = ((c.vdt(.loai) as [VdtThu<VdtLoai>]?) ?? []).compactMap(\.v)
        tong = c.vdt(.tong)
        ds = ((c.vdt(.ds) as [VdtThu<VdtVoucher>]?) ?? []).compactMap(\.v)
    }
    var loaiTao: [VdtLoai] { loai.filter(\.taoDuoc) }
    /// Nút "Tạo voucher": máy chủ cho tạo (tao:false = tạm ngừng tạo mới) và có loại tạo được.
    var coNutTao: Bool { tao && !loaiTao.isEmpty }
}

/// Trả lời của Tạo. ok:true, moi:false = khách đã có voucher loại này (voucher cũ, mở để gửi lại).
struct VdtTaoKQ: Decodable, Equatable {
    var ok: Bool
    var moi: Bool
    var mau: String?
    var tieuDe: String
    var dong: [String]
    var voucher: VdtVoucher?
    private enum K: String, CodingKey { case ok, moi, mau, tieuDe, dong, voucher }
    init(ok: Bool, mau: String?, tieuDe: String, dong: [String]) { self.ok = ok; moi = false; self.mau = mau; self.tieuDe = tieuDe; self.dong = dong }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        ok = c.vdt(.ok) ?? false; moi = c.vdt(.moi) ?? false; mau = c.vdt(.mau); tieuDe = c.vdt(.tieuDe) ?? ""; dong = c.vdtChu(.dong); voucher = c.vdt(.voucher)
    }
    /// Có ảnh để gửi: tạo được (mới hoặc cũ) và voucher chưa dùng.
    var moAnh: Bool { ok && (voucher?.guiDuoc ?? false) }
    static func loi(_ e: Error) -> VdtTaoKQ {
        VdtTaoKQ(ok: false, mau: "xau", tieuDe: VoucherLoi.thuLai(e) ? VoucherLoi.tieuDeMang : "Chưa tạo được", dong: [VoucherLoi.cau(e)])
    }
}

/// Phần `dienTu` trong trả lời kiểm mã (và dùng khi bị từ chối). Không có = voucher giấy.
struct VdtKiem: Decodable, Equatable {
    var khachDung: Bool?
    var canhBao: [String] = []
    var dungDuoc = false
    var loai: String?
    var qua: String?
    var tu: String?
    var han: String?
    var muc: [VdtMuc] = []
    var giam: Double?
    var cauGiam: String?
    var capCho: String?
    private enum K: String, CodingKey { case khachDung, canhBao, dungDuoc, loai, qua, tu, han, muc, giam, cauGiam, capCho }
    private enum CK: String, CodingKey { case khach, ten, sdt, tenPos }
    init(khachDung: Bool?, canhBao: [String], dungDuoc: Bool, muc: [VdtMuc] = [], giam: Double? = nil, cauGiam: String? = nil) {
        self.khachDung = khachDung; self.canhBao = canhBao; self.dungDuoc = dungDuoc; self.muc = muc; self.giam = giam; self.cauGiam = cauGiam
    }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        khachDung = c.vdt(.khachDung); canhBao = c.vdtChu(.canhBao); dungDuoc = c.vdt(.dungDuoc) ?? false
        loai = c.vdt(.loai); qua = (c.vdt(.qua) as String?).flatMap { $0.isEmpty ? nil : $0 }; tu = c.vdt(.tu); han = c.vdt(.han)
        muc = ((c.vdt(.muc) as [VdtThu<VdtMuc>]?) ?? []).compactMap(\.v)
        giam = c.vdt(.giam); cauGiam = (c.vdt(.cauGiam) as String?).flatMap { $0.isEmpty ? nil : $0 }
        // capCho: khách được cấp mã, chỉ có khi người xem được xem khách đó. Nhận chữ hoặc { khach|ten, sdt }.
        if let s: String = c.vdt(.capCho), !s.isEmpty { capCho = s }
        else if let o = try? c.nestedContainer(keyedBy: CK.self, forKey: .capCho) {
            let ten: String? = o.vdt(.khach) ?? o.vdt(.ten)
            let sdt: String? = o.vdt(.sdt), pos: String? = o.vdt(.tenPos)
            let s = [ten, sdt, pos].compactMap { $0?.isEmpty == false ? $0 : nil }.joined(separator: " · ")
            capCho = s.isEmpty ? nil : s
        }
    }
}

/// Nút sau khi kiểm (api.md mục 4, xét theo thứ tự).
enum VdtNut: Equatable { case giay, khongDung, chonKhach, dung, vanDung }

enum VdtLuong {
    static func nut(_ d: VdtKiem?) -> VdtNut {
        guard let d else { return .giay }
        if !d.dungDuoc { return .khongDung }
        if d.khachDung == nil { return .chonKhach }
        return d.canhBao.isEmpty ? .dung : .vanDung
    }
    /// Đỏ sai khách: có cảnh báo sai_khach, hoặc máy chủ báo khachDung false.
    static func saiKhach(_ d: VdtKiem?) -> Bool { guard let d else { return false }; return d.khachDung == false || d.canhBao.contains("sai_khach") }
    /// Dùng bị từ chối vì còn cảnh báo (chưa gửi vanDung): hiện câu đỏ và nút "Vẫn dùng", gửi lại kèm vanDung.
    static func phaiVanDung(_ r: VoucherDinhKQ) -> Bool {
        guard !r.ok, let d = r.dienTu else { return false }
        return d.dungDuoc && !d.canhBao.isEmpty
    }
    static func nhanDung(van: Bool, don: VoucherDon?) -> String { (van ? "Vẫn dùng" : "Dùng") + (don.map { " cho \($0.nhan)" } ?? "") }
}

/// Lọc danh sách (viên lọc trên trang Voucher điện tử).
enum VdtLoc: String, CaseIterable, Identifiable {
    case tatCa = "Tất cả", chuaDung = "Chưa dùng", daDung = "Đã dùng", saiKhach = "Dùng sai khách", quaHan = "Quá hạn", huy = "Đã huỷ"
    var id: String { rawValue }
    func hop(_ v: VdtVoucher) -> Bool {
        switch self {
        case .tatCa: return true
        case .chuaDung: return v.tt == "chua_dung" || v.tt == "chua_toi"
        case .daDung: return v.tt == "da_dung"
        case .saiKhach: return v.saiKhach
        case .quaHan: return v.tt == "qua_han"
        case .huy: return v.tt == "huy"
        }
    }
    /// Số trên viên lọc: lấy từ tong của máy chủ (chưa có thì đếm trong danh sách).
    func dem(_ d: VdtDs) -> Int {
        guard let t = d.tong else { return d.ds.filter(hop).count }
        switch self {
        case .tatCa: return t.tao
        case .chuaDung: return t.chuaDung
        case .daDung: return t.daDung
        case .saiKhach: return t.saiKhach
        case .quaHan: return t.quaHan
        case .huy: return t.huy
        }
    }
    /// Tìm theo mã, tên khách, số che, loại (không dấu).
    static func tim(_ ds: [VdtVoucher], _ loc: VdtLoc, _ q: String) -> [VdtVoucher] {
        let s = SearchText.fold(q.trimmingCharacters(in: .whitespacesAndNewlines))
        return ds.filter { v in
            loc.hop(v) && (s.isEmpty || [v.ma, v.khach, v.sdt, v.loai].compactMap { $0 }.contains { SearchText.fold($0).contains(s) })
        }
    }
}

enum VdtChu {
    static let tao = "Tạo voucher"
    static let tieuDe = "Voucher điện tử"
    static let hoiHuy = "Huỷ xong khách không dùng mã này được nữa."
    static let chuaDuMuc = "Chưa đủ mức giảm"
    static func tt(_ t: String?) -> String {
        switch t {
        case "chua_toi": return "Chưa tới ngày"
        case "chua_dung": return "Chưa dùng"
        case "da_dung": return "Đã dùng"
        case "qua_han": return "Quá hạn"
        case "huy": return "Đã huỷ"
        default: return t ?? "—"
        }
    }
    static func ttMau(_ t: String?) -> String {
        switch t {
        case "chua_dung": return "tot"
        case "chua_toi": return "luu_y"
        case "qua_han", "huy": return "xau"
        default: return "thuong"
        }
    }
    static func tien(_ v: Double) -> String { Fmt.int(v) + "đ" }
    /// Ô giá trị đơn: chỉ giữ chữ số; rỗng hoặc 0 = không gửi.
    static func giaTri(_ s: String) -> Int? {
        guard let n = Int(chuSo(s)), n > 0 else { return nil }
        return n
    }
    /// Hiện lại ô giá trị đơn có dấu chấm: "1300000" → "1.300.000".
    static func giaTriHien(_ s: String) -> String { giaTri(s).map { Fmt.int(Double($0)) } ?? "" }
    /// Chỉ giữ chữ số (bỏ số 0 đầu, tối đa 12). Ô giá lưu bản này; dấu chấm chỉ thêm lúc hiện,
    /// nên gõ nhanh không mất số (2/1/2027: onChange viết lại ô làm "1300000" thành "1.300").
    static func chuSo(_ s: String) -> String { String(s.filter { $0.isASCII && $0.isNumber }.drop(while: { $0 == "0" }).prefix(12)) }
    /// Câu mức giảm: cauGiam máy chủ; có mức mà không có cauGiam thì "Chưa đủ mức giảm"; không có mức thì nil.
    static func cauGiam(_ d: VdtKiem?) -> String? {
        guard let d else { return nil }
        if let c = d.cauGiam { return c }
        return d.giam == nil && !d.muc.isEmpty ? chuaDuMuc : nil
    }
}

enum VdtPaths {
    static let ds = "/api/voucher/dien-tu"
    static let huy = "/api/voucher/dien-tu/huy"
    static let anh = "/api/voucher/dien-tu/anh"
    static let mat = ["truoc", "sau"]
    static func anh(to: String, mat: String) -> String { "\(anh)?to=\(API.encodeParam(to))&mat=\(API.encodeParam(mat))" }
    private static func khach(_ b: inout [String: Any], _ c: VoucherChon) {
        switch c {
        case .khach(let k): b["ref"] = k.ref
        case .moi(let s, let p): b["sdt"] = s; b["pos"] = p.pos
        }
    }
    /// bo bỏ được khi chỉ có một loại; ref lấy từ tìm khách hoặc hồ sơ khách. Chủ hệ thống có thể gửi sdt + pos.
    static func tao(bo: Int?, chon: VoucherChon) -> [String: Any] {
        var b: [String: Any] = [:]
        if let bo { b["bo"] = bo }
        khach(&b, chon)
        return b
    }
    static func huy(to: String) -> [String: Any] { ["to": to] }
    /// Kiểm kèm khách đang mua và giá trị đơn (tiền hàng trước giảm; không có thì bỏ).
    static func kiem(ma: String, chon: VoucherChon?, giaTri: Int?) -> [String: Any] {
        var b: [String: Any] = ["ma": ma]
        if let chon { khach(&b, chon) }
        if let giaTri { b["giaTri"] = giaTri }
        return b
    }
    /// Dùng: như đính, thêm vanDung khi bấm "Vẫn dùng" và giaTri nếu có. don nil = chờ đơn.
    static func dung(ma: String, chon: VoucherChon, don: String?, vanDung: Bool, giaTri: Int?) -> [String: Any] {
        var b = VoucherDinhThan.dinh(ma: ma, ref: chon.ref, sdt: chon.sdt, pos: chon.pos, don: don)
        if vanDung { b["vanDung"] = true }
        if let giaTri { b["giaTri"] = giaTri }
        return b
    }
}

enum VdtMayChu {
    /// Nhận ra máy chủ mới: GET /api/voucher/dien-tu trả 200 JSON. 404, 405, chuyển hướng, không phải JSON hay 403 thì ẩn hết phần điện tử.
    /// Lỗi mạng, 5xx thì không ẩn hẳn (tải lại được).
    static func an(_ e: Error) -> Bool {
        if API.isEndpointUnavailable(e, allowMethodNotAllowed: true) { return true }
        if let a = e as? API.APIError, a.status == 403 { return true }
        return false
    }
    /// Khách của hồ sơ tìm lại bằng số điện thoại: chọn đúng một khách cùng cửa hàng, không đoán khi có nhiều.
    static func khachHoSo(_ kq: VoucherTimKhach, pos: String?) -> VoucherKhach? {
        let cung = (pos ?? "").isEmpty ? kq.khach : kq.khach.filter { $0.pos == pos }
        if cung.count == 1 { return cung[0] }
        return kq.khach.count == 1 ? kq.khach[0] : nil
    }
}

// MARK: - Kho dùng chung

@MainActor @Observable
final class VdtStore {
    static let shared = VdtStore()
    var ds: VdtDs?
    /// Máy chủ cũ hoặc tài khoản không xem được: ẩn hết phần điện tử.
    var an = false
    var loi: String?
    var dangTai = false

    func tai() async {
        dangTai = true
        defer { dangTai = false }
        do { ds = try await API.request(VdtPaths.ds, as: VdtDs.self); an = false; loi = nil }
        catch is CancellationError {}
        catch { if VdtMayChu.an(error) { an = true; ds = nil } else { loi = VoucherLoi.cau(error) } }
    }
    func tao(bo: Int?, chon: VoucherChon) async throws -> VdtTaoKQ {
        try await VoucherStore.shared.goiPost(VdtPaths.ds, VdtPaths.tao(bo: bo, chon: chon), as: VdtTaoKQ.self)
    }
    func huy(to: String) async throws -> VoucherDinhKQ {
        try await VoucherStore.shared.goiPost(VdtPaths.huy, VdtPaths.huy(to: to), as: VoucherDinhKQ.self)
    }
    func kiem(ma: String, chon: VoucherChon?, giaTri: Int?) async throws -> VoucherKiem {
        try await VoucherStore.shared.goiPost("/api/voucher/kiem", VdtPaths.kiem(ma: ma, chon: chon, giaTri: giaTri), as: VoucherKiem.self)
    }
    func dung(ma: String, chon: VoucherChon, don: String?, vanDung: Bool, giaTri: Int?) async throws -> VoucherDinhKQ {
        try await VoucherStore.shared.goiPost("/api/voucher/dinh", VdtPaths.dung(ma: ma, chon: chon, don: don, vanDung: vanDung, giaTri: giaTri), as: VoucherDinhKQ.self)
    }
    /// Một mặt ảnh PNG 1080 x 1720. Không lưu đệm. Bản thử: app tự vẽ ảnh mẫu.
    func anh(to: String, mat: String) async throws -> UIImage {
        #if DEBUG
        if DemoMode.isActive {
            guard let (ten, ma) = VdtDemo.anh(to: to) else { throw API.APIError(message: "Không mở được ảnh voucher này.", status: 404) }
            return VdtAnhMau.ve(mat: mat, ten: ten, ma: ma)
        }
        #endif
        let data = try await API.anhVoucher(VdtPaths.anh(to: to, mat: mat))
        guard let img = UIImage(data: data) else { throw API.APIError(message: "Ảnh voucher hỏng, thử lại.", status: 0) }
        return img
    }
}

extension API {
    /// Tải ảnh voucher bằng phiên của app, không qua bộ nhớ đệm. 404 = không có hoặc không được xem.
    static func anhVoucher(_ path: String) async throws -> Data {
        let sent = SessionStore.token
        var req = try makeRequest(path)
        req.setValue("image/png", forHTTPHeaderField: "Accept")
        req.cachePolicy = .reloadIgnoringLocalCacheData
        req.timeoutInterval = 30
        let (data, resp) = try await session.data(for: req)
        SessionStore.absorb(resp, sent: sent)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code) else {
            if code == 401 { notifySessionExpiredIfCurrent(sent: sent, inDemo: false, isAuthCheck: false) }
            throw APIError(message: code == 404 ? "Không mở được ảnh voucher này." : (loiMayChu(data) ?? "Máy chủ trả lỗi \(code)."), status: code)
        }
        return data
    }
}

// MARK: - Lối vào ở màn Quét voucher

/// Khối "Voucher điện tử" đầu màn Quét voucher: nút Tạo voucher và Danh sách. Máy chủ cũ thì không hiện gì.
struct VdtLoiVao: View {
    @State private var store = VdtStore.shared
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var tao = false
    var body: some View {
        Group {
            if let d = store.ds, !store.an {
                VStack(alignment: .leading, spacing: 12) {
                    HStack(alignment: .center, spacing: 10) {
                        Image(systemName: "ticket.fill").foregroundStyle(Palette.mtBrandPrimary).accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(VdtChu.tieuDe).coChu(16, .bold).foregroundStyle(Palette.ink)
                            if let t = d.tong {
                                Text("Chưa dùng \(Fmt.int(Double(t.chuaDung))) · Đã dùng \(Fmt.int(Double(t.daDung)))").coChu(13).foregroundStyle(Palette.muted)
                            }
                        }
                        Spacer(minLength: 6)
                        Button("Danh sách ›") { nav?.push(.page("voucher-dien-tu")) }.coChu(14, .semibold)
                    }
                    if d.coNutTao {
                        Button { tao = true } label: { Label(VdtChu.tao, so: "plus.circle.fill") }.buttonStyle(NutChinhStyle())
                    }
                }
                .padding(16).frame(maxWidth: .infinity, alignment: .leading).cardSurface()
            } else if !store.an {
                // Group rỗng thì .task không chạy: giữ một khung cao 0 để tải lần đầu.
                Color.clear.frame(height: 0).accessibilityHidden(true)
            }
        }
        .task { await store.tai() }
        .sheet(isPresented: $tao) { VdtTaoPhieu().presentationDetents([.large]) }
    }
}

// MARK: - Tạo

/// Phiếu Tạo voucher: chọn khách (hồ sơ khách đặt sẵn ref, hoặc số để tìm luôn), chọn loại nếu có nhiều, bấm Tạo.
/// Máy chủ sinh mã và gắn cho khách. Xong thì hiện ngay ảnh hai mặt để chia sẻ.
struct VdtTaoPhieu: View {
    /// Hồ sơ khách: ref và tên có sẵn thì chọn luôn; chỉ có số thì tìm lại khách bằng số.
    var ref: String? = nil
    var ten: String? = nil
    var sdt: String? = nil
    var pos: String? = nil
    @State private var store = VdtStore.shared
    @State private var bo: Int?
    @State private var chon: VoucherChon?
    @State private var dangTao = false
    @State private var dangTimHoSo = false
    @State private var kq: VdtTaoKQ?
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) { noiDung }.padding(16)
            }
            .navigationTitle(VdtChu.tao).navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Đóng") { dismiss() } } }
        }
        .task { await batDau() }
    }

    @ViewBuilder private var noiDung: some View {
        let loai = store.ds?.loaiTao ?? []
        if let r = kq {
            VoucherHopTraLoi(mau: r.mau, tieuDe: r.tieuDe, dong: r.dong)
            if let v = r.voucher {
                if r.moAnh { VdtAnhKhoi(v: v) { Task { await store.tai() } } } else { VdtDongVoucher(v: v) }
            }
            if !r.ok { Button("Thử lại") { kq = nil }.coChu(15, .semibold) }
        } else if !(store.ds?.coNutTao ?? false) {
            if store.dangTai { ProgressView() } else { Text("Đang tạm ngừng tạo voucher mới.").coChu(15).foregroundStyle(Palette.muted) }
        } else {
            if loai.count > 1 {
                Text("Loại voucher").coChu(13.5, .semibold).foregroundStyle(Palette.muted)
                ForEach(loai) { l in
                    Button { bo = l.id } label: {
                        HStack(spacing: 10) {
                            Image(systemName: bo == l.id ? "largecircle.fill.circle" : "circle").foregroundStyle(Palette.mtBrandPrimary)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(l.ten).coChu(15, .semibold).foregroundStyle(Palette.ink)
                                if !l.ngay.isEmpty { Text(l.ngay).coChu(12.5).foregroundStyle(Palette.muted) }
                            }
                        }
                    }.buttonStyle(.plain)
                }
            } else if let l = loai.first {
                Text([l.ten, l.ngay].filter { !$0.isEmpty }.joined(separator: " · ")).coChu(15, .semibold)
            }
            if let c = chon {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Khách").coChu(12.5).foregroundStyle(Palette.muted)
                    Text(c.ten).coChu(16, .semibold).fixedSize(horizontal: false, vertical: true)
                }
                .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.mtSurfaceCell, in: .rect(cornerRadius: 14, style: .continuous))
                Button { Task { await tao(c, loai: loai) } } label: {
                    if dangTao { ProgressView().tint(.white) } else { Text("Tạo mã") }
                }
                .buttonStyle(NutChinhStyle()).disabled(dangTao)
                Button("Chọn khách khác") { chon = nil }.coChu(14, .semibold).disabled(dangTao)
            } else if dangTimHoSo {
                HStack(spacing: 8) { ProgressView(); Text("Đang tìm khách…").coChu(14).foregroundStyle(Palette.muted) }
            } else {
                VoucherTimKhachO(khoa: dangTao, qDau: sdt ?? "", nhanMoi: "Tạo theo số này") { c, _ in chon = c }
            }
        }
    }

    private func batDau() async {
        if store.ds == nil { await store.tai() }
        if bo == nil { bo = store.ds?.loaiTao.first?.id }
        if let ref, !ref.isEmpty, chon == nil {
            chon = .khach(VoucherKhach(ref: ref, ten: ten ?? "Khách", sdt: nil, pos: pos))
            return
        }
        // Chỉ có số (chưa che): tìm lại khách để lấy ref. Không ra đúng một khách thì người dùng tự chọn.
        if let sdt, VoucherTim.du(sdt), chon == nil {
            dangTimHoSo = true
            defer { dangTimHoSo = false }
            if let r = try? await VoucherStore.shared.timKhach(sdt), let k = VdtMayChu.khachHoSo(r, pos: pos) { chon = .khach(k) }
        }
    }

    private func tao(_ c: VoucherChon, loai: [VdtLoai]) async {
        guard !dangTao else { return }
        dangTao = true
        defer { dangTao = false }
        let r: VdtTaoKQ
        do { r = try await store.tao(bo: bo ?? loai.first?.id, chon: c) }
        catch { r = VdtTaoKQ.loi(error) }
        kq = r
        if r.ok { Task { await store.tai() } }
    }
}

// MARK: - Ảnh hai mặt, chia sẻ, chép mã, huỷ, gỡ, lịch sử

/// Dòng chữ của một voucher: mã, trạng thái, loại, khách.
struct VdtDongVoucher: View {
    let v: VdtVoucher
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text(v.ma ?? "—").coChu(16.5, .bold).monospaced().foregroundStyle(Palette.ink)
                Spacer(minLength: 6)
                Text(v.ttChu).coChu(12.5, .semibold).foregroundStyle(v.ttMau.chu)
                    .padding(.horizontal, 9).padding(.vertical, 4).background(v.ttMau.nen, in: .capsule)
            }
            ForEach([v.loai, v.phu.isEmpty ? nil : v.phu].compactMap { $0 }, id: \.self) { s in
                Text(s).coChu(13.5).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true)
            }
            if v.saiKhach { Text("Dùng sai khách").coChu(13.5, .semibold).foregroundStyle(Palette.mtDangerInk) }
            if let d = v.don, !d.isEmpty { Text("Đơn \(d)").coChu(13.5).foregroundStyle(Palette.muted) }
        }
        .accessibilityElement(children: .combine)
    }
}

/// Bảng Chia sẻ của máy với cả hai ảnh (Zalo nhận cùng lúc). Ảnh nằm trong bộ nhớ, không ghi tệp.
struct VdtChiaSe: UIViewControllerRepresentable {
    let anh: [UIImage]
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: anh, applicationActivities: nil) }
    func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}

/// Ảnh hai mặt + Chia sẻ 2 ảnh + Chép mã + Lịch sử + Huỷ / Gỡ dùng nhầm. onDoi: sau khi huỷ, gỡ (tải lại danh sách).
struct VdtAnhKhoi: View {
    let v: VdtVoucher
    var onDoi: () -> Void = {}
    @State private var anh: [UIImage]?
    @State private var loiAnh: String?
    @State private var daChep = false
    @State private var chiaSe = false
    @State private var xemLs = false
    @State private var hoi: String?
    @State private var dangGhi = false
    @State private var bao: VoucherDinhKQ?

    private var guiDuoc: Bool { v.guiDuoc && bao?.ok != true }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VdtDongVoucher(v: v)
            if guiDuoc {
                if let anh {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 10) {
                            ForEach(Array(anh.enumerated()), id: \.offset) { i, a in
                                Image(uiImage: a).resizable().aspectRatio(1080.0 / 1720.0, contentMode: .fit).frame(width: 190)
                                    .clipShape(.rect(cornerRadius: 12, style: .continuous))
                                    .overlay { RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(Palette.vien, lineWidth: 1) }
                                    .accessibilityLabel(i == 0 ? "Mặt trước" : "Mặt sau")
                            }
                        }
                    }
                    Button { chiaSe = true } label: { Label("Chia sẻ 2 ảnh", so: "square.and.arrow.up") }.buttonStyle(NutChinhStyle())
                } else if let loiAnh {
                    Text(loiAnh).coChu(13.5).foregroundStyle(Palette.mtDangerInk).fixedSize(horizontal: false, vertical: true)
                    Button { Task { await taiAnh() } } label: { Label("Tải lại ảnh", so: "arrow.clockwise") }.buttonStyle(NutPhuStyle(full: false))
                } else {
                    HStack(spacing: 8) { ProgressView(); Text("Đang mở ảnh…").coChu(14).foregroundStyle(Palette.muted) }
                }
            }
            HStack(spacing: 8) {
                if let ma = v.ma, !ma.isEmpty {
                    Button { UIPasteboard.general.string = ma; daChep = true } label: { Label(daChep ? "Đã chép mã" : "Chép mã", so: daChep ? "checkmark" : "doc.on.doc") }
                        .buttonStyle(NutPhuStyle(full: true))
                }
                Button { xemLs = true } label: { Label("Lịch sử", so: "clock.arrow.circlepath") }.buttonStyle(NutPhuStyle(full: true))
            }
            if let bao { VoucherHopTraLoi(mau: bao.mau, tieuDe: bao.tieuDe, dong: bao.dong) }
            if bao == nil {
                if v.huyDuoc { Button("Huỷ voucher") { hoi = "huy" }.coChu(15, .semibold).foregroundStyle(Palette.mtDangerInk) }
                if v.goDuoc { Button("Gỡ, dùng nhầm") { hoi = "go" }.coChu(15, .semibold).foregroundStyle(Palette.mtDangerInk) }
            }
        }
        .task(id: v.to) { if guiDuoc { await taiAnh() } }
        .sheet(isPresented: $chiaSe) { if let anh { VdtChiaSe(anh: anh) } }
        .sheet(isPresented: $xemLs) { VoucherLichSuPhieu(to: v.to).presentationDetents([.large]) }
        .alert(hoi == "huy" ? "Huỷ voucher này?" : "Gỡ, dùng nhầm?", isPresented: Binding(get: { hoi != nil }, set: { if !$0 { hoi = nil } })) {
            Button(hoi == "huy" ? "Huỷ voucher" : "Gỡ", role: .destructive) { let viec = hoi; Task { await ghi(viec) } }
            Button("Thôi", role: .cancel) { hoi = nil }
        } message: {
            Text(hoi == "huy" ? VdtChu.hoiHuy : "Mã về lại chưa dùng.")
        }
    }

    private func taiAnh() async {
        anh = nil; loiAnh = nil
        do {
            var ds: [UIImage] = []
            for m in VdtPaths.mat { ds.append(try await VdtStore.shared.anh(to: v.to, mat: m)) }
            anh = ds
        } catch is CancellationError {
        } catch { loiAnh = VoucherLoi.cau(error) }
    }

    private func ghi(_ viec: String?) async {
        guard let viec, !dangGhi else { return }
        dangGhi = true
        defer { dangGhi = false }
        let r: VoucherDinhKQ
        do { r = viec == "huy" ? try await VdtStore.shared.huy(to: v.to) : try await VoucherStore.shared.goDinh(to: v.to) }
        catch { r = VoucherDinhKQ(ok: false, mau: "xau", tieuDe: VoucherLoi.thuLai(error) ? VoucherLoi.tieuDeMang : "Chưa gửi được", dong: [VoucherLoi.cau(error)]) }
        hoi = nil
        bao = r
        if r.ok { onDoi() }
    }
}

struct VdtAnhPhieu: View {
    let v: VdtVoucher
    var onDoi: () -> Void = {}
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            ScrollView { VdtAnhKhoi(v: v, onDoi: onDoi).padding(16) }
                .navigationTitle(VdtChu.tieuDe).navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Đóng") { dismiss() } } }
        }
    }
}

// MARK: - Trang Voucher điện tử

struct VoucherDienTuView: View {
    @State private var store = VdtStore.shared
    @State private var loc: VdtLoc = .tatCa
    @State private var q = ""
    @State private var mo: VdtVoucher?
    @State private var tao = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: MT.cardGap) {
                ChildHeader(title: VdtChu.tieuDe, eye: false)
                if store.an {
                    TrangRong("Máy chủ chưa có voucher điện tử", icon: "ticket").padding(.bottom, 16).cardSurface()
                } else if let d = store.ds {
                    the(d)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(VdtLoc.allCases) { l in FilterChip(label: l.rawValue, on: loc == l, badge: l.dem(d)) { loc = l } }
                        }
                    }
                    TextField("Tìm mã, tên khách, số", text: $q)
                        .autocorrectionDisabled().coChu(16)
                        .padding(.horizontal, 14).frame(height: 46)
                        .background(Palette.card, in: .rect(cornerRadius: 14, style: .continuous))
                    let hien = VdtLoc.tim(d.ds, loc, q)
                    if hien.isEmpty { Text("Chưa có voucher nào ở mục này.").coChu(14).foregroundStyle(Palette.muted).chuTrenNen() }
                    ForEach(hien) { v in
                        Button { mo = v } label: { VdtDongVoucher(v: v).padding(14).frame(maxWidth: .infinity, alignment: .leading).cardSurface() }
                            .buttonStyle(.plain)
                    }
                } else if let loi = store.loi {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(loi).coChu(14.5).foregroundStyle(Palette.mtDangerInk)
                        Button { Task { await store.tai() } } label: { Label("Tải lại", so: "arrow.clockwise") }.buttonStyle(NutPhuStyle(full: false))
                    }.padding(16).cardSurface()
                } else {
                    HStack { Spacer(); ProgressView(); Spacer() }.padding(24)
                }
            }
            .padding(MT.gutter)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(NenTren())
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await store.tai() }
        .task { await store.tai() }
        .sheet(item: $mo) { v in VdtAnhPhieu(v: v) { Task { await store.tai() } }.presentationDetents([.large]) }
        .sheet(isPresented: $tao) { VdtTaoPhieu().presentationDetents([.large]) }
    }

    private func the(_ d: VdtDs) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            TheXanhNhan(text: "Chưa dùng", eye: false)
            Text(Fmt.int(Double(d.tong?.chuaDung ?? VdtLoc.chuaDung.dem(d)))).coChu(40, .bold).foregroundStyle(.white).monospacedDigit()
            if let t = d.tong {
                Text("Đã tạo \(Fmt.int(Double(t.tao))) · Đã dùng \(Fmt.int(Double(t.daDung))) · Sai khách \(Fmt.int(Double(t.saiKhach)))")
                    .coChu(13.5).foregroundStyle(.white.opacity(0.86))
            }
            if d.coNutTao {
                Button { tao = true } label: {
                    Label(VdtChu.tao, so: "plus.circle.fill").coChu(16, .bold).foregroundStyle(Palette.mtBrandPrimary)
                        .frame(maxWidth: .infinity, minHeight: 48).background(.white, in: .rect(cornerRadius: MT.rNut, style: .continuous))
                }.buttonStyle(.plain).padding(.top, 4)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .theXanh()
    }
}

// MARK: - Kiểm với khách đang mua, Dùng / Vẫn dùng

/// Phần voucher điện tử trong thẻ kết quả kiểm mã. Chọn khách đang mua (và giá trị đơn) rồi kiểm lại: đúng khách xanh,
/// sai khách đỏ "Thông tin khách hàng không đúng" mà vẫn có nút "Vẫn dùng" (anh 02/01/2027: không chặn). Mức giảm theo máy chủ.
/// thay: kiểm lại xong thì thẻ cha thay kết quả. xong: dùng xong, thẻ cha giữ câu trả lời (gỡ, lịch sử như đính).
struct VdtKiemPhan: View {
    let k: VoucherKiem
    @Binding var dangDung: Bool
    let thay: (VoucherKiem) -> Void
    let xong: (VoucherDinhKQ) -> Void
    @State private var chon: VoucherChon?
    @State private var don: [VoucherDon] = []
    @State private var gia = ""  // chỉ chữ số; ô hiện qua giaBinding
    /// Ô giá: đọc ra có dấu chấm, ghi vào chỉ giữ chữ số. Một chiều, không onChange viết ngược lại ô.
    private var giaBinding: Binding<String> {
        Binding(get: { VdtChu.giaTriHien(gia) }, set: { gia = VdtChu.chuSo($0) })
    }
    @State private var dangKiem = false
    @State private var tuChoi: VoucherDinhKQ?

    var body: some View {
        if let d = k.dienTu, let ma = k.ma, !ma.isEmpty {
            let nut = VdtLuong.nut(d)
            VStack(alignment: .leading, spacing: 10) {
                let kyHan = [d.tu.map(VoucherHan.hien), d.han.map(VoucherHan.hien)].compactMap { $0 }.joined(separator: " – ")
                let dau = [d.loai, kyHan.isEmpty ? nil : kyHan].compactMap { $0 }.joined(separator: " · ")
                if !dau.isEmpty { Text(dau).coChu(13.5).foregroundStyle(Palette.muted) }
                if let cap = d.capCho { Text("Mã cấp cho: \(cap)").coChu(14.5, .semibold).foregroundStyle(Palette.mtDangerInk).fixedSize(horizontal: false, vertical: true) }
                if let g = VdtChu.cauGiam(d) { Text(g).coChu(17, .bold).foregroundStyle(d.giam != nil ? Palette.mtSuccessInk : Palette.mtWarningInk) }
                if !d.muc.isEmpty {
                    VStack(alignment: .leading, spacing: 2) {
                        ForEach(Array(d.muc.enumerated()), id: \.offset) { _, m in Text(m.chu).coChu(12.5).foregroundStyle(Palette.muted) }
                    }
                }
                if nut != .khongDung { khachVaNut(ma: ma, nut: nut) }
                if let tuChoi { VoucherHopTraLoi(mau: tuChoi.mau, tieuDe: tuChoi.tieuDe, dong: tuChoi.dong) }
            }
        }
    }

    @ViewBuilder private func khachVaNut(ma: String, nut: VdtNut) -> some View {
        if let c = chon {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Khách đang mua").coChu(12.5).foregroundStyle(Palette.muted)
                    Text(c.ten).coChu(15.5, .semibold).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 6)
                Button("Đổi") { chon = nil; don = []; tuChoi = nil }.coChu(14, .semibold).disabled(dangDung)
            }
            HStack(spacing: 8) {
                TextField("Tiền hàng trước giảm", text: giaBinding)
                    .keyboardType(.numberPad).coChu(17, .semibold).monospacedDigit()
                    .padding(.horizontal, 14).frame(height: 48)
                    .background(Palette.mtSurfaceCell, in: .rect(cornerRadius: 14, style: .continuous))
                    .disabled(dangDung)
                Button { Task { await kiemLai(ma: ma, c) } } label: { Text(dangKiem ? "Đang kiểm…" : "Kiểm lại") }
                    .buttonStyle(NutPhuStyle(full: false)).disabled(dangKiem || dangDung)
            }
            let van = nut == .vanDung || (tuChoi.map(VdtLuong.phaiVanDung) ?? false)
            if nut != .chonKhach, !dangKiem {
                VStack(alignment: .leading, spacing: 8) {
                    if dangDung {
                        HStack(spacing: 8) { ProgressView(); Text("Đang ghi…").coChu(14).foregroundStyle(Palette.muted) }
                    } else {
                        ForEach(don) { dn in
                            Button { Task { await dung(ma: ma, c, dn, van: van) } } label: { Text(VdtLuong.nhanDung(van: van, don: dn)) }
                                .buttonStyle(NutChinhStyle())
                        }
                        Button { Task { await dung(ma: ma, c, nil, van: van) } } label: {
                            Text(VdtLuong.nhanDung(van: van, don: nil) + (don.isEmpty ? "" : ", chờ đơn khác"))
                        }
                        .buttonStyle(don.isEmpty ? AnyButtonStyle(NutChinhStyle()) : AnyButtonStyle(NutPhuStyle(full: true)))
                    }
                }
                .padding(van ? 10 : 0)
                .background(van ? Palette.mtDangerBg : Color.clear, in: .rect(cornerRadius: 14, style: .continuous))
            }
        } else {
            Text("Khách đang mua").coChu(15, .bold)
            VoucherTimKhachO(khoa: dangKiem || dangDung, nhanMoi: "Dùng số này") { c, ds in
                chon = c; don = ds
                Task { await kiemLai(ma: ma, c) }
            }
        }
    }

    private func kiemLai(ma: String, _ c: VoucherChon?) async {
        guard !dangKiem else { return }
        dangKiem = true; tuChoi = nil
        defer { dangKiem = false }
        do {
            let m = try await VdtStore.shared.kiem(ma: ma, chon: c, giaTri: VdtChu.giaTri(gia))
            thay(m)
        } catch is CancellationError {
        } catch {
            tuChoi = VoucherDinhKQ(ok: false, mau: "xau", tieuDe: VoucherLoi.thuLai(error) ? VoucherLoi.tieuDeMang : "Chưa kiểm được mã", dong: [VoucherLoi.cau(error)])
        }
    }

    private func dung(ma: String, _ c: VoucherChon, _ dn: VoucherDon?, van: Bool) async {
        guard !dangDung else { return }
        dangDung = true
        defer { dangDung = false }
        let gt = dn?.giaTri.map { Int($0) } ?? VdtChu.giaTri(gia)
        let r: VoucherDinhKQ
        do { r = try await VdtStore.shared.dung(ma: ma, chon: c, don: dn?.id, vanDung: van, giaTri: gt) }
        catch { r = VoucherDinhKQ(ok: false, mau: "xau", tieuDe: VoucherLoi.thuLai(error) ? VoucherLoi.tieuDeMang : "Chưa dùng được", dong: [VoucherLoi.cau(error)]) }
        if r.ok || r.canSua == "ma" { xong(r); return }
        tuChoi = r
        switch r.canSua {
        case "khach": chon = nil
        case "don": if let ds = r.chonDon { don = ds }
        default: break
        }
    }
}

#if DEBUG
// MARK: - Ảnh số ảo (bản thử)

/// Vẽ ảnh hai mặt mẫu 1080 x 1720 cho bản thử: nền dải xanh, tên khách và mã; mặt sau có QR chứa mã (CoreImage). Không phải form thật.
enum VdtAnhMau {
    static func ve(mat: String, ten: String, ma: String) -> UIImage {
        let size = CGSize(width: 1080, height: 1720)
        let fmt = UIGraphicsImageRendererFormat.default(); fmt.scale = 1
        return UIGraphicsImageRenderer(size: size, format: fmt).image { ctx in
            let cg = ctx.cgContext
            let mau = [UIColor(red: 0.05, green: 0.30, blue: 0.15, alpha: 1).cgColor, UIColor(red: 0.15, green: 0.50, blue: 0.23, alpha: 1).cgColor] as CFArray
            if let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: mau, locations: [0, 1]) {
                cg.drawLinearGradient(g, start: .zero, end: CGPoint(x: size.width, y: size.height), options: [])
            }
            func chu(_ s: String, _ y: CGFloat, _ co: CGFloat, _ w: UIFont.Weight, _ mauChu: UIColor = .white, x: CGFloat? = nil, canh: NSTextAlignment = .center, rong: CGFloat = 1080) {
                let p = NSMutableParagraphStyle(); p.alignment = canh; p.lineBreakMode = .byTruncatingTail
                let a: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: co, weight: w), .foregroundColor: mauChu, .paragraphStyle: p]
                (s as NSString).draw(in: CGRect(x: x ?? 0, y: y, width: rong, height: co * 1.3), withAttributes: a)
            }
            chu(mat == "truoc" ? "VOUCHER MẪU" : "MẶT SAU MẪU", 220, 84, .heavy)
            chu("Bản thử, không phải form thật", 330, 44, .regular)
            UIColor.white.setFill()
            UIBezierPath(roundedRect: CGRect(x: 60, y: 1380, width: 960, height: 280), cornerRadius: 36).fill()
            let xanh = UIColor(red: 0.05, green: 0.30, blue: 0.15, alpha: 1)
            if mat == "truoc" {
                chu(String(ten.prefix(18)), 1490, 56, .bold, xanh, x: 100, canh: .left, rong: 460)
                chu(ma, 1490, 56, .bold, xanh, x: 560, canh: .right, rong: 420)
            } else {
                if let qr = qrAnh(ma) { qr.draw(in: CGRect(x: 90, y: 1410, width: 220, height: 220)) }
                chu(ma, 1490, 56, .bold, xanh, x: 340, canh: .left, rong: 660)
            }
        }
    }
    /// QR chỉ chứa mã (như form thật), không chứa tên hay số điện thoại.
    private static func qrAnh(_ ma: String) -> UIImage? {
        guard let f = CIFilter(name: "CIQRCodeGenerator") else { return nil }
        f.setValue(Data(ma.utf8), forKey: "inputMessage")
        f.setValue("M", forKey: "inputCorrectionLevel")
        guard let o = f.outputImage?.transformed(by: CGAffineTransform(scaleX: 10, y: 10)),
              let cg = CIContext().createCGImage(o, from: o.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}
#endif
