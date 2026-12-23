import Foundation
import SwiftUI

// MARK: - Bản 23 mục C: bot báo cáo lấy từ web (GET /api/giao-viec/bot …)
// Tên, hình, tên mục, giờ đều do máy chủ trả. App không tự đặt màu: `mau` gửi lại nguyên giá trị cũ khi lưu.

/// Giá trị JSON bất kỳ: giữ nguyên các trường app chưa biết khi gửi lại cài đặt của bot.
enum JSONValue: Codable, Hashable {
    case s(String), n(Double), b(Bool), a([JSONValue]), o([String: JSONValue]), null

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null }
        else if let v = try? c.decode(Bool.self) { self = .b(v) }
        else if let v = try? c.decode(Double.self) { self = .n(v) }
        else if let v = try? c.decode(String.self) { self = .s(v) }
        else if let v = try? c.decode([JSONValue].self) { self = .a(v) }
        else { self = .o(try c.decode([String: JSONValue].self)) }
    }
    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .s(let v): try c.encode(v)
        case .n(let v): try c.encode(v)
        case .b(let v): try c.encode(v)
        case .a(let v): try c.encode(v)
        case .o(let v): try c.encode(v)
        case .null: try c.encodeNil()
        }
    }
    /// Dạng dùng cho JSONSerialization (thân request).
    var any: Any {
        switch self {
        case .s(let v): return v
        case .n(let v): return v.rounded() == v && abs(v) < 1e15 ? Int(v) as Any : v
        case .b(let v): return v
        case .a(let v): return v.map(\.any)
        case .o(let v): return v.mapValues(\.any)
        case .null: return NSNull()
        }
    }
    var string: String? { if case .s(let v) = self { return v }; return nil }
    var bool: Bool? { if case .b(let v) = self { return v }; return nil }
    var int: Int? { if case .n(let v) = self { return Int(v) }; return nil }
    var array: [JSONValue]? { if case .a(let v) = self { return v }; return nil }
    var object: [String: JSONValue]? { if case .o(let v) = self { return v }; return nil }
}

struct BotPhan: Hashable, Identifiable {
    let id: String
    var bat: Bool
}

/// Cài đặt của một bot (`caiDat`). Trường lạ giữ trong `raw`, gửi lại nguyên.
struct BotCaiDat: Decodable, Hashable {
    var ten: String
    var icon: String
    var mau: String
    var bat: Bool
    var phan: [BotPhan]
    /// nil = mọi giờ của khung bot.
    var gio: [String]?
    /// 0 = Chủ nhật … 6 = Thứ bảy.
    var thu: [Int]
    var kieu: String
    var raw: [String: JSONValue]

    init(from decoder: Decoder) throws {
        let r = try [String: JSONValue](from: decoder)
        raw = r
        ten = r["ten"]?.string ?? ""
        icon = r["icon"]?.string ?? ""
        mau = r["mau"]?.string ?? ""
        bat = r["bat"]?.bool ?? true
        phan = (r["phan"]?.array ?? []).compactMap { v in
            guard let o = v.object, let id = o["id"]?.string else { return nil }
            return BotPhan(id: id, bat: o["bat"]?.bool ?? true)
        }
        gio = r["gio"]?.array?.compactMap(\.string)
        thu = (r["thu"]?.array ?? []).compactMap(\.int)
        kieu = r["kieu"]?.string ?? "the"
    }

    /// Thân gửi lên: trường cũ giữ nguyên, ghi đè các trường app sửa (mau giữ đúng giá trị máy chủ đã trả).
    var json: [String: Any] {
        var o = raw.mapValues(\.any)
        o["ten"] = ten
        o["icon"] = icon
        o["mau"] = mau
        o["bat"] = bat
        o["phan"] = phan.map { ["id": $0.id, "bat": $0.bat] }
        o["gio"] = gio.map { $0 as Any } ?? NSNull()
        o["thu"] = thu
        o["kieu"] = kieu
        return o
    }
    var phanBat: [String] { phan.filter(\.bat).map(\.id) }
}

struct BotLan: Decodable, Hashable {
    let at: String
    var nguoi: Int? = nil
    var loi: Int? = nil
    var kieu: String? = nil
}

struct BotMuc: Decodable, Hashable, Identifiable {
    let id: String
    let ten: String
    var moTa: String? = nil
}

struct BotHinhMuc: Decodable, Hashable, Identifiable {
    let id: String
    let ten: String
}

struct BotDanhMuc: Decodable, Hashable {
    var phan: [String: [BotMuc]] = [:]
    var hinh: [BotHinhMuc] = []
    private enum K: String, CodingKey { case phan, hinh }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        phan = (try? c.decode([String: [BotMuc]].self, forKey: .phan)) ?? [:]
        hinh = (try? c.decode([BotHinhMuc].self, forKey: .hinh)) ?? []
    }
}

struct BotMot: Decodable, Hashable, Identifiable {
    let id: String
    var caiDat: BotCaiDat
    /// Khung giờ bot được gửi (web đặt). Rỗng: bot gửi theo việc, theo lịch họp, theo cảnh báo.
    var gio: [String]
    var lanGui: [BotLan]
    private enum K: String, CodingKey { case id, caiDat, gio, lanGui }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        id = try c.decode(String.self, forKey: .id)
        caiDat = try c.decode(BotCaiDat.self, forKey: .caiDat)
        gio = (try? c.decode([String].self, forKey: .gio)) ?? []
        lanGui = (try? c.decode([Lenient<BotLan>].self, forKey: .lanGui))?.compactMap(\.value) ?? []
    }
}

struct BotNguoi: Decodable, Hashable, Identifiable {
    let id: String
    let ten: String
    var nhom: String? = nil
    var phu: String? = nil
    /// "app" | "zalo" | "chua-mo-app" | "chua-tai-khoan" | "chua-noi"
    var qua: String? = nil
    var bots: [String] = []
    private enum K: String, CodingKey { case id, ten, nhom, phu, qua, bots }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        id = try c.decode(String.self, forKey: .id)
        ten = (try? c.decode(String.self, forKey: .ten)) ?? ""
        nhom = try? c.decode(String.self, forKey: .nhom)
        phu = try? c.decode(String.self, forKey: .phu)
        qua = try? c.decode(String.self, forKey: .qua)
        bots = (try? c.decode([String].self, forKey: .bots)) ?? []
    }
    /// Nhận được thật: qua app hoặc Zalo (như web).
    var nhanDuoc: Bool { qua == "app" || qua == "zalo" }
    /// Vì sao người này chưa nhận được (nil = nhận được).
    var viSaoChuaNhan: String? {
        switch qua {
        // Cùng nghĩa với QUA ở app/giao-viec-bot-view.tsx trên web.
        case "chua-mo-app": return "chưa bật nhận trong app, chưa nhận được"
        case "chua-tai-khoan": return "chưa gắn tài khoản web, chưa nhận được"
        case "app", "zalo": return nil
        default: return "chưa nối, chưa nhận được"
        }
    }
}

struct BotLich: Decodable, Hashable {
    /// Công tắc "lịch chung gửi báo cáo theo giờ" (schedule.boss.send trên máy chủ). Tắt thì 5 bot báo cáo không gửi theo giờ.
    var guiSep: Bool? = nil
    var homQua: String? = nil
    var gioViec: String? = nil
    var hopTruoc: Int? = nil
    var canhTu: String? = nil
    var canhToi: String? = nil
}

struct BotDanhSach: Decodable {
    var owner: Bool
    var bots: [BotMot]
    var nguoi: [BotNguoi]
    var lich: BotLich?
    var now: String?
    /// Máy chủ có trả `imDen` không (không có thì ẩn nút Tạm im).
    var coIm: Bool
    /// ISO, "vo-han" hoặc nil (đang không im).
    var imDen: String?
    var danhMuc: BotDanhMuc?

    private enum K: String, CodingKey { case owner, bots, nguoi, lich, now, imDen, danhMuc }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        owner = (try? c.decode(Bool.self, forKey: .owner)) ?? false
        bots = (try c.decode([Lenient<BotMot>].self, forKey: .bots)).compactMap(\.value)
        nguoi = (try? c.decode([Lenient<BotNguoi>].self, forKey: .nguoi))?.compactMap(\.value) ?? []
        lich = try? c.decode(BotLich.self, forKey: .lich)
        now = try? c.decode(String.self, forKey: .now)
        coIm = c.contains(.imDen)
        imDen = try? c.decode(String.self, forKey: .imDen)
        danhMuc = try? c.decode(BotDanhMuc.self, forKey: .danhMuc)
    }

    func nguoiNhan(_ bot: String) -> [BotNguoi] { nguoi.filter { $0.bots.contains(bot) } }
    /// Số người nhận: đúng những người trong `nguoi` có bot này (chủ hệ thống cũng có một dòng như mọi người).
    func soNguoi(_ bot: String) -> Int { nguoiNhan(bot).count }
    /// Số người nhận được thật (qua app hoặc Zalo).
    func soNhanDuoc(_ bot: String) -> Int { nguoiNhan(bot).filter(\.nhanDuoc).count }
    /// Bot báo cáo mà lịch chung đang tắt. Máy chủ cũ không gửi `guiSep` thì không báo.
    func lichChungTat(_ bot: String) -> Bool { Self.botBaoCao.contains(bot) && lich?.guiSep == false }
    /// 5 bot báo cáo theo lịch chung (BOT_BAO_CAO ở lib/chat/bot-cai-dat.ts).
    static let botBaoCao: Set<String> = ["tong", "sale", "cskh", "mkt", "vandon"]
    /// Trạng thái như web (giao-viec-bot-view): bot tắt → tạm im → lịch chung tắt → chưa ai nhận → đang chạy.
    /// Trả nil khi đang chạy (dòng giờ gửi kế tiếp lo phần đó).
    func trangThai(_ b: BotMot) -> (chu: String, cam: Bool)? {
        if !b.caiDat.bat { return ("Đang tắt", false) }
        if let im = BotGio.im(imDen) { return (im, true) }
        if lichChungTat(b.id) { return ("Lịch chung đang tắt", true) }
        if soNhanDuoc(b.id) == 0 { return ("Chưa ai nhận", true) }
        return nil
    }
    func muc(_ bot: String) -> [BotMuc] { danhMuc?.phan[bot] ?? [] }
    func tenMuc(_ bot: String, _ id: String) -> String { muc(bot).first { $0.id == id }?.ten ?? id }
}

struct BotTin: Decodable, Hashable {
    var phan: String? = nil
    let tin: String
}

/// `GET /bot/xem`: thẻ của lượt gần nhất, hoặc tin chữ.
struct BotXem: Decodable {
    var the: BaoCao?
    var anh: String?
    var tin: [BotTin]
    var luc: String?
    private enum K: String, CodingKey { case the, anh, tin, luc }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        the = (try? c.decode(Lenient<BaoCao>.self, forKey: .the))?.value
        anh = try? c.decode(String.self, forKey: .anh)
        tin = (try? c.decode([Lenient<BotTin>].self, forKey: .tin))?.compactMap(\.value) ?? []
        luc = try? c.decode(String.self, forKey: .luc)
    }
}

/// `GET /bot/so`: thẻ tính tới lúc bấm.
struct BotSo: Decodable {
    var the: BaoCao?
    var luc: String?
    private enum K: String, CodingKey { case the, luc }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        the = (try? c.decode(Lenient<BaoCao>.self, forKey: .the))?.value
        luc = try? c.decode(String.self, forKey: .luc)
    }
}

struct BotSoGui: Decodable { let roomId: String; let msgId: String }

// MARK: - Hình của bot

enum BotHinh {
    /// Mã hình trên web → tên hình trong app (bảng Solar).
    static func ten(_ id: String?) -> String? {
        switch id {
        case "bieu-do": return "chart.bar"
        case "dien-thoai": return "phone"
        case "tai-nghe": return "headphones"
        case "loa": return "megaphone"
        case "xe-tai": return "truck.box"
        case "viec": return "checklist"
        case "lich": return "calendar"
        case "coi": return "bell.badge"
        case "cup": return "trophy.fill"
        case "tien": return "banknote"
        default: return nil
        }
    }
    /// Hình mặc định theo mã bot khi máy chủ chat cũ chưa trả `botIcon`.
    static func macDinh(_ bot: String?) -> String {
        switch bot {
        case "tong": return "chart.bar"
        case "sale": return "phone"
        case "cskh": return "headphones"
        case "mkt": return "megaphone"
        case "vandon": return "truck.box"
        case "viec": return "checklist"
        case "hop": return "calendar"
        case "canh-bao": return "bell.badge"
        default: return "bell.badge"
        }
    }
    static func hinh(icon: String?, bot: String?) -> String { ten(icon) ?? macDinh(bot) }
    /// `mau` = "do" là ô báo động; mọi màu khác vẽ bằng hai màu xanh của app.
    static func bao(_ mau: String?) -> Bool { mau == "do" }
}

// MARK: - Giờ gửi

enum BotGio {
    static let tz = TimeZone(identifier: "Asia/Ho_Chi_Minh")!
    static var cal: Calendar { var c = Calendar(identifier: .gregorian); c.timeZone = tz; return c }
    static let thuTen = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"]
    /// Thứ tự viên thứ: T2 … CN.
    static let thuThuTu = [1, 2, 3, 4, 5, 6, 0]

    /// "08:00" → "8h", "09:30" → "9h30".
    static func gon(_ hhmm: String) -> String {
        let p = hhmm.split(separator: ":")
        guard let h = p.first.flatMap({ Int($0) }) else { return hhmm }
        let m = p.count > 1 ? Int(p[1]) ?? 0 : 0
        return m == 0 ? "\(h)h" : "\(h)h\(String(format: "%02d", m))"
    }

    /// Giờ bot sẽ gửi: giờ đã chọn, không chọn thì mọi giờ của khung; bot Nhắc việc gửi theo giờ việc của web.
    static func gioGui(_ b: BotMot, lich: BotLich?) -> [String] {
        if !b.gio.isEmpty { return (b.caiDat.gio ?? b.gio).sorted() }
        if b.id == "viec", let g = lich?.gioViec { return [g] }
        return []
    }

    /// Lượt gửi kế tiếp của bot (nil: bot tắt, không có giờ, không có ngày).
    static func keTiep(_ b: BotMot, lich: BotLich?, now: Date = .now) -> Date? {
        guard b.caiDat.bat else { return nil }
        let gio = gioGui(b, lich: lich)
        guard !gio.isEmpty, !b.caiDat.thu.isEmpty else { return nil }
        let c = cal
        let dau = c.startOfDay(for: now)
        for d in 0..<8 {
            guard let ngay = c.date(byAdding: .day, value: d, to: dau) else { continue }
            let thu = c.component(.weekday, from: ngay) - 1
            guard b.caiDat.thu.contains(thu) else { continue }
            for g in gio {
                let p = g.split(separator: ":").compactMap { Int($0) }
                guard p.count >= 1, let t = c.date(bySettingHour: p[0], minute: p.count > 1 ? p[1] : 0, second: 0, of: ngay) else { continue }
                if t > now { return t }
            }
        }
        return nil
    }

    /// "12h hôm nay", "8h mai", "8h T2".
    static func nhan(_ d: Date, now: Date = .now) -> String {
        let c = cal
        let h = c.component(.hour, from: d), m = c.component(.minute, from: d)
        let gio = m == 0 ? "\(h)h" : "\(h)h\(String(format: "%02d", m))"
        let dn = c.startOfDay(for: now), dd = c.startOfDay(for: d)
        let cach = c.dateComponents([.day], from: dn, to: dd).day ?? 0
        if cach == 0 { return "\(gio) hôm nay" }
        if cach == 1 { return "\(gio) mai" }
        return "\(gio) \(thuTen[c.component(.weekday, from: d) - 1])"
    }

    /// Dòng xanh dưới tên bot: "Gửi 12h hôm nay", "Đang tắt", "Nhắc trước giờ họp 60 phút".
    static func moTa(_ b: BotMot, lich: BotLich?, now: Date = .now) -> String {
        if !b.caiDat.bat { return "Đang tắt" }
        if let t = keTiep(b, lich: lich, now: now) { return "Gửi \(nhan(t, now: now))" }
        if b.id == "hop" { return lich?.hopTruoc.map { "Nhắc trước giờ họp \($0) phút" } ?? "Nhắc trước giờ họp" }
        if b.id == "canh-bao" {
            if let tu = lich?.canhTu, let toi = lich?.canhToi { return "Báo ngay khi có, \(gon(tu))–\(gon(toi))" }
            return "Báo ngay khi có"
        }
        return "Chưa có giờ gửi"
    }

    /// "Đang im tới 7h mai", "Đang im tới khi bật lại".
    static func im(_ den: String?, now: Date = .now) -> String? {
        guard let den, !den.isEmpty else { return nil }
        if den == "vo-han" { return "Đang im tới khi bật lại" }
        guard let d = GioSo.ngay(den), d > now else { return nil }
        return "Đang im tới \(nhan(d, now: now))"
    }

    /// 7h sáng mai giờ Việt Nam.
    static func sangMai(now: Date = .now) -> Date {
        let c = cal
        let mai = c.date(byAdding: .day, value: 1, to: c.startOfDay(for: now)) ?? now
        return c.date(bySettingHour: 7, minute: 0, second: 0, of: mai) ?? mai
    }

    static func iso(_ d: Date) -> String { ISO8601DateFormatter().string(from: d) }

    /// Câu tóm tắt: Bot Sale gửi 5 mục lúc 8h, 10h, mỗi ngày, cho 1 người.
    static func tomTat(_ b: BotMot, ten: String, lich: BotLich?, soNguoi: Int) -> AttributedString {
        let soMuc = b.caiDat.phan.filter(\.bat).count
        let gio = gioGui(b, lich: lich).map(gon).joined(separator: ", ")
        let thu = b.caiDat.thu.count == 7 ? "mỗi ngày" : thuThuTu.filter { b.caiDat.thu.contains($0) }.map { thuTen[$0] }.joined(separator: ", ")
        func dam(_ s: String) -> AttributedString { var a = AttributedString(s); a.font = .system(size: 15.5, weight: .bold); return a }
        var a = dam(ten)
        a += AttributedString(" gửi ")
        a += dam("\(soMuc) mục")
        if !gio.isEmpty { a += AttributedString(" lúc "); a += dam("\(gio), \(thu)") }
        else { a += AttributedString(", "); a += dam(thu) }
        a += AttributedString(", cho ")
        a += dam(soNguoi == 0 ? "chưa ai" : "\(soNguoi) người")
        a += AttributedString(".")
        return a
    }
}

// MARK: - Lọc thẻ theo mục đang bật

enum BotLoc {
    /// Giữ các mục đang bật, theo thứ tự đã đặt. Ô số (`kieu: "o"`) lọc từng ô theo `phan`. Mục lạ (không có trong danh mục) giữ nguyên.
    static func the(_ b: BaoCao, bat: [String], danhMuc: [String]) -> BaoCao {
        var out = b
        let biet = Set(danhMuc)
        var muc: [BaoCaoMuc] = []
        for m in b.muc {
            if m.kieu == "o" {
                var c = m
                c.o = (m.o ?? []).filter { o in o.phan.map { !biet.contains($0) || bat.contains($0) } ?? true }
                if !(c.o ?? []).isEmpty { muc.append(c) }
            } else if !biet.contains(m.id) || bat.contains(m.id) {
                muc.append(m)
            }
        }
        // Ô số giữ đầu thẻ; các mục còn lại theo thứ tự mục đang bật.
        func hang(_ m: BaoCaoMuc) -> Int { m.kieu == "o" ? -1 : (bat.firstIndex(of: m.id) ?? 999) }
        out.muc = muc.enumerated().sorted { (hang($0.element), $0.offset) < (hang($1.element), $1.offset) }.map(\.element)
        return out
    }

    /// Thẻ chỉ còn một mục (phím hỏi số).
    static func motMuc(_ b: BaoCao, _ id: String) -> BaoCao {
        var out = b
        out.muc = b.muc.compactMap { m in
            if m.kieu == "o" {
                var c = m
                c.o = (m.o ?? []).filter { $0.phan == id }
                return (c.o ?? []).isEmpty ? nil : c
            }
            return m.id == id ? m : nil
        }
        return out
    }

    static func tin(_ t: [BotTin], bat: [String]) -> [BotTin] {
        t.filter { $0.phan.map { bat.contains($0) } ?? true }
    }
}

// MARK: - Kho bot

@MainActor @Observable final class BotStore {
    static let shared = BotStore()

    var ds: BotDanhSach?
    var loi: String?
    /// Máy chủ trả 403: ẩn lối vào.
    var khongQuyen = false
    var dangTai = false
    /// Bot không có phím hỏi số (máy chủ trả 403, 404).
    var khongHoiSo: Set<String> = []
    private var luc: Date?

    func bot(_ id: String?) -> BotMot? { id.flatMap { i in ds?.bots.first { $0.id == i } } }
    var laChu: Bool { ds?.owner == true }

    func tai(force: Bool = false) async {
        if !force, let luc, Date.now.timeIntervalSince(luc) < 60, ds != nil { return }
        dangTai = true
        defer { dangTai = false }
        do {
            ds = try await API.request("/api/giao-viec/bot", as: BotDanhSach.self, hasFallback: true)
            luc = .now
            loi = nil
            khongQuyen = false
        } catch let e as API.APIError where e.status == 403 {
            khongQuyen = true
            loi = e.message
        } catch {
            if let t = LoadError.text(error) { loi = t }
        }
    }

    /// Lưu một bot (chỉ chủ hệ thống). Hỏng thì ném lỗi, câu lỗi là câu của máy chủ.
    func luu(_ id: String, _ c: BotCaiDat) async throws {
        let _: JSONValue = try await API.request("/api/giao-viec/bot", method: "PUT", body: ["id": id, "caiDat": c.json])
        if let i = ds?.bots.firstIndex(where: { $0.id == id }) { ds?.bots[i].caiDat = c }
    }

    func datNguoi(bot: String, nguoi: String, nhan: Bool) async throws {
        let _: JSONValue = try await API.request("/api/giao-viec/bot/nguoi", method: "POST", body: ["bot": bot, "nguoi": nguoi, "nhan": nhan])
        if let i = ds?.nguoi.firstIndex(where: { $0.id == nguoi }) {
            var b = ds!.nguoi[i].bots
            if nhan { if !b.contains(bot) { b.append(bot) } } else { b.removeAll { $0 == bot } }
            ds?.nguoi[i].bots = b
        }
    }

    /// `den`: ISO, "vo-han", hoặc nil để bật lại ngay.
    func im(_ den: String?) async throws {
        let _: JSONValue = try await API.request("/api/giao-viec/bot/im", method: "POST", body: ["den": den.map { $0 as Any } ?? NSNull()])
        ds?.imDen = den
    }

    func xem(_ id: String) async throws -> BotXem {
        try await API.request("/api/giao-viec/bot/xem?id=\(API.encodeParam(id))", as: BotXem.self)
    }

    func thu(_ id: String, _ c: BotCaiDat) async throws {
        let _: JSONValue = try await API.request("/api/giao-viec/bot/thu", method: "POST", body: ["id": id, "caiDat": c.json])
    }

    func so(_ id: String) async throws -> BotSo {
        do {
            return try await API.request("/api/giao-viec/bot/so?id=\(API.encodeParam(id))", as: BotSo.self, timeout: 90)
        } catch let e as API.APIError where e.status == 403 || e.status == 404 {
            khongHoiSo.insert(id)
            throw e
        }
    }

    func guiSo(_ id: String) async throws -> BotSoGui {
        try await API.request("/api/giao-viec/bot/so", method: "POST", body: ["id": id], as: BotSoGui.self)
    }

    /// Tên, hình của bot theo phòng chat: ưu tiên số của web, rồi số phòng chat trả, rồi hình mặc định.
    func hinh(_ room: ChatRoom) -> String {
        if let b = bot(room.bot) { return BotHinh.hinh(icon: b.caiDat.icon, bot: b.id) }
        return BotHinh.hinh(icon: room.botIcon, bot: room.bot)
    }
    func bao(_ room: ChatRoom) -> Bool { BotHinh.bao(bot(room.bot)?.caiDat.mau ?? room.botMau) }

    #if DEBUG
    func xoaChoThu() { ds = nil; luc = nil; khongQuyen = false; khongHoiSo = []; loi = nil }
    #endif
}
