#if DEBUG
import Foundation

// Bản 24: API voucher giả cho chế độ số ảo (web đang làm). Mã đều là mã ảo "AO-QT-…", không phải voucher thật.
// MEGATECH_VOUCHER_KHONG_QUYEN=1: trả 403 như tài khoản không được tick trang "voucher".
enum VoucherDemo {
    static func handles(_ path: String) -> Bool {
        ["/api/voucher/kiem", "/api/voucher/phat", "/api/voucher/bo", "/api/voucher/khach", "/api/voucher/dinh", "/api/voucher/lich-su"].contains(path) || VdtDemo.handles(path)
    }

    /// Bản 28: hạn dùng 2 loại quà mẫu, đổi trong bộ nhớ. MEGATECH_VOUCHER_HAN=khac (khác hạn) | het (đã hết hạn) | khong-sua (không phải chủ hệ thống) | tat.
    nonisolated(unsafe) private static var han: [Int: String] = [:]
    static let homNayAo = "2026-12-26"
    private static func khoiHan() {
        guard han.isEmpty else { return }
        switch ProcessInfo.processInfo.environment["MEGATECH_VOUCHER_HAN"] {
        case "khac": han = [1: "2027-03-31", 2: "2027-01-15"]
        case "het": han = [1: "2026-11-30", 2: "2026-11-30"]
        default: han = [1: "2027-03-31", 2: "2027-03-31"]
        }
    }
    private static func conNgay(_ h: String) -> Int {
        guard let a = VoucherHan.tuChu(homNayAo), let b = VoucherHan.tuChu(h) else { return 0 }
        return VoucherHan.lich.dateComponents([.day], from: a, to: b).day ?? 0
    }
    private static func boReply(method: String, body: [String: Any]) -> (Any, Int) {
        let env = ProcessInfo.processInfo.environment["MEGATECH_VOUCHER_HAN"]
        if env == "tat" { return (["bat": false], 200) }
        khoiHan()
        let sua = env != "khong-sua"
        if method == "POST" {
            guard sua else { return (["ok": false, "error": "Chỉ chủ hệ thống được đổi hạn dùng."], 403) }
            guard body["action"] as? String == "doi_han", let h = body["han"] as? String, VoucherHan.ngayHopLe(h) else {
                return (["ok": false, "error": "Ngày không hợp lệ."], 400)
            }
            if let id = body["bo"] as? Int {
                guard han[id] != nil else { return (["ok": false, "error": "Không thấy loại quà này."], 404) }
                han[id] = h
                return (["ok": true, "han": h, "soBo": 1], 200)
            }
            for k in han.keys { han[k] = h }
            return (["ok": true, "han": h, "soBo": han.count], 200)
        }
        let ten = [1: "Bộ quà mẫu A", 2: "Bộ quà mẫu B"]
        let bo: [[String: Any]] = han.keys.sorted().map { ["id": $0, "ten": ten[$0] ?? "Bộ quà mẫu", "han": han[$0]!, "conNgay": conNgay(han[$0]!)] }
        return (["bat": true, "homNay": homNayAo, "sua": sua, "bo": bo], 200)
    }

    private static let lock = NSLock()
    nonisolated(unsafe) private static var daPhat: Set<String> = []

    /// 6 ký tự cuối, viết hoa (nhận cả nguyên văn QR lẫn 6 ký tự gõ tay).
    static func duoi(_ q: String) -> String {
        String(q.uppercased().filter { $0.isLetter || $0.isNumber }.suffix(6))
    }

    static func reply(path: String, method: String, q: [String: String], body: [String: Any]) -> (Any, Int) {
        lock.lock(); defer { lock.unlock() }
        if ProcessInfo.processInfo.environment["MEGATECH_VOUCHER_KHONG_QUYEN"] == "1" {
            return (["error": "Tài khoản chưa được mở trang voucher"], 403)
        }
        // MEGATECH_VOUCHER_MANG=1: máy chủ bận (503) như mạng chập chờn.
        if ProcessInfo.processInfo.environment["MEGATECH_VOUCHER_MANG"] == "1" { return (["error": "Service Unavailable"], 503) }
        // Voucher điện tử (02/01/2027) trả lời trước; mã hay tờ không phải điện tử thì về phần voucher giấy.
        if let r = VdtDemo.reply(path: path, method: method, body: body) { return r }
        if path == "/api/voucher/bo" { return boReply(method: method, body: body) }
        switch (method, path) {
        case ("POST", "/api/voucher/kiem"):
            // Bản 30: kiểm bằng POST, mã trong thân.
            let raw = (body["ma"] as? String ?? "").trimmingCharacters(in: .whitespaces)
            if raw.contains(where: { !$0.isASCII }) {
                return (["mau": "luu_y", "tieuDe": "Chữ đang có dấu", "dong": ["Chữ đang có dấu: tắt bộ gõ tiếng Việt rồi gõ lại."], "ketQua": "khac", "phatDuoc": false], 200)
            }
            return (kiem(duoi(raw)), 200)
        case ("POST", "/api/voucher/khach"): return (timKhach(body["q"] as? String ?? ""), 200)
        case ("POST", "/api/voucher/dinh"): return (dinhReply(body), 200)
        case ("POST", "/api/voucher/lich-su"):
            guard body["to"] as? String == toDin else { return (["error": "Không thấy tờ này."], 404) }
            return (["to": toDin, "ma": "AO-QT-•••005", "qua": "Bộ quà mẫu A", "dong": Array(suKien.reversed())], 200)
        case ("GET", "/api/voucher/kiem"):
            let raw = (q["q"] ?? "").trimmingCharacters(in: .whitespaces)
            if raw.contains(where: { !$0.isASCII }) {
                return (["mau": "luu_y", "tieuDe": "Chữ đang có dấu", "dong": ["Chữ đang có dấu: tắt bộ gõ tiếng Việt rồi gõ lại."], "ma": NSNull(), "ghiChu": NSNull(), "phatDuoc": false], 200)
            }
            return (kiem(duoi(raw)), 200)
        case ("POST", "/api/voucher/phat"):
            if body["huy"] as? Bool == true {
                guard body["to"] as? String == "to-ao-chu004" else {
                    return (["ok": false, "mau": "xau", "tieuDe": "Không gỡ được", "dong": ["Không thấy tờ này."], "chonPos": NSNull(), "to": NSNull()], 200)
                }
                // Gỡ lần hai: tờ đã chưa phát, máy chủ vẫn trả ok.
                guard daPhat.contains("AO-QT-CHU004") else {
                    return (["ok": true, "mau": "thuong", "tieuDe": "Tờ số 4 đang chưa phát", "dong": ["Không phải gỡ nữa."], "chonPos": NSNull(), "to": NSNull()], 200)
                }
                daPhat.remove("AO-QT-CHU004")
                return (["ok": true, "mau": "thuong", "tieuDe": "Đã gỡ, tờ về lại chưa phát", "dong": ["Tờ AO-QT-CHU004 không còn gắn với đơn nào (số ảo)."], "chonPos": NSNull(), "to": NSNull()], 200)
            }
            let ma = body["ma"] as? String ?? "", don = body["don"] as? String ?? ""
            guard ma == "AO-QT-CHU004" else { return (["ok": false, "mau": "xau", "tieuDe": "Không phát được", "dong": ["Tờ này không ở trạng thái chưa phát."], "chonPos": NSNull()], 200) }
            if don == "2222", body["pos"] == nil {
                return (["ok": false, "mau": "luu_y", "tieuDe": "Đơn này tạo quá 30 ngày", "dong": ["Đúng cửa hàng và khách thì bấm để ghi."],
                         "chonPos": [["pos": "pos-a", "ten": "Cửa hàng mẫu A", "khach": "Khách Mẫu 1 · 10/11"]], "to": NSNull()], 200)
            }
            if don == "9999" {
                return (["ok": false, "mau": "xau", "tieuDe": "Không thấy đơn 9999", "dong": ["Xem lại số đơn trên gói hàng."], "chonPos": NSNull(), "to": NSNull(), "canSua": "don"], 200)
            }
            if don == "8888" {
                return (["ok": false, "mau": "xau", "tieuDe": "Tờ này không dùng được", "dong": ["Lấy tờ khác bỏ vào gói."], "chonPos": NSNull(), "to": NSNull(), "canSua": "ma"], 200)
            }
            if don == "1111", body["pos"] == nil {
                return (["ok": false, "mau": "luu_y", "tieuDe": "Chọn cửa hàng", "dong": ["Số đơn này có ở hai cửa hàng."],
                         "chonPos": [["pos": "pos-a", "ten": "Cửa hàng mẫu A", "khach": "Khách Mẫu 1"], ["pos": "pos-b", "ten": "Cửa hàng mẫu B", "khach": "Khách Mẫu 2"]]], 200)
            }
            daPhat.insert(ma)
            return (["ok": true, "mau": "tot", "tieuDe": "Đã phát tờ này", "dong": ["Gắn với đơn \(don)\(body["pos"].map { " · \($0)" } ?? "").", "Hạn dùng tới 31/03/2027."], "chonPos": NSNull(), "to": "to-ao-chu004"], 200)
        default:
            return (["error": "Không có"], 404)
        }
    }

    // MARK: Bản 30: đính cho khách (số ảo). DIN005 = chưa dùng, đính được.
    private static let toDin = "1-5"
    nonisolated(unsafe) private static var dinhAo: [String: Any]?
    nonisolated(unsafe) private static var suKien: [[String: Any]] = [
        ["id": 1, "ngay": "2026-12-20", "gio": "08:10", "viec": "mo_to", "nhan": "In và nhập kho", "ai": "Web", "mau": "thuong"],
    ]
    private static let khachAo: [[String: Any]] = [
        ["ref": "ref-ao-1", "ten": "Khách Mẫu 1", "sdt": "090•••111", "pos": "pos-a", "tenPos": "Cửa hàng mẫu A",
         "don": [["id": "pos-a:5001", "so": "5001", "gio": "09:15", "trangThai": "Mới"]]],
        ["ref": "ref-ao-2", "ten": "Khách Mẫu 2", "sdt": "090•••222", "pos": "pos-b", "tenPos": "Cửa hàng mẫu B", "don": []],
    ]
    private static func them(_ viec: String, _ nhan: String, _ chiTiet: String?, mau: String) {
        var e: [String: Any] = ["id": suKien.count + 1, "ngay": homNayAo, "gio": "10:\(String(format: "%02d", 10 + suKien.count))",
                                "viec": viec, "nhan": nhan, "ai": "NV Mẫu", "mau": mau]
        if let d = dinhAo { e["khach"] = d["khach"]; e["sdt"] = d["sdt"]; e["don"] = d["don"] }
        if let chiTiet { e["chiTiet"] = chiTiet }
        suKien.append(e)
    }
    private static func timKhach(_ q: String) -> [String: Any] {
        let s = q.lowercased(), so = q.filter(\.isNumber)
        let ds = khachAo.filter { k in
            (so.count >= 3 && (k["sdt"] as? String ?? "").contains(String(so.suffix(3))))
                || (!s.isEmpty && (k["ten"] as? String ?? "").lowercased().contains(s))
        }
        if ds.isEmpty, so.count >= 10 {
            return ["khach": [], "soMoi": ["sdt": so, "pos": [["pos": "pos-a", "ten": "Cửa hàng mẫu A"], ["pos": "pos-b", "ten": "Cửa hàng mẫu B"]]], "goiY": NSNull()]
        }
        return ["khach": ds, "soMoi": NSNull(), "goiY": ds.isEmpty ? "Không thấy khách nào (số ảo). Thử \"mẫu\" hoặc \"111\"." : NSNull()]
    }
    private static func dinhTT() -> Any { dinhAo ?? NSNull() }
    private static func dinhReply(_ b: [String: Any]) -> [String: Any] {
        if b["huy"] as? Bool == true {
            guard b["to"] as? String == toDin, dinhAo != nil else {
                return ["ok": false, "mau": "thuong", "tieuDe": "Tờ này đang không đính cho ai", "dong": [], "goDuoc": false]
            }
            them("go", "Gỡ đính", nil, mau: "luu_y")
            dinhAo = nil
            return ["ok": true, "mau": "thuong", "tieuDe": "Đã gỡ đính", "dong": ["Mã về lại chưa dùng (số ảo)."], "to": toDin, "goDuoc": false, "dinh": NSNull()]
        }
        guard (b["ma"] as? String).map(duoi) == "DIN005" else {
            return ["ok": false, "mau": "xau", "tieuDe": "Mã này không đính được", "dong": ["Kiểm lại mã."], "canSua": "ma", "goDuoc": false]
        }
        let ref = b["ref"] as? String
        let k = khachAo.first { $0["ref"] as? String == ref }
        let ten = k?["ten"] as? String ?? "Khách mới", sdt = k?["sdt"] as? String ?? (b["sdt"] as? String).map { "\($0.prefix(3))•••\($0.suffix(3))" } ?? ""
        if let d = dinhAo {
            if d["khach"] as? String == ten {
                return ["ok": true, "mau": "tot", "tieuDe": "Đã đính cho \(ten) rồi", "dong": ["Không cần làm gì nữa."], "to": toDin, "goDuoc": true, "dinh": d]
            }
            return ["ok": false, "mau": "xau", "tieuDe": "Mã đã đính cho khách khác", "dong": ["Mỗi mã chỉ dùng một lần."], "canSua": "ma", "goDuoc": false]
        }
        guard b.keys.contains("don") else {
            return ["ok": false, "mau": "luu_y", "tieuDe": "Chọn đơn để gắn", "dong": ["Khách có đơn hôm nay."], "canSua": "don",
                    "chonDon": k?["don"] ?? [Any](), "goDuoc": false]
        }
        let don = b["don"] as? String
        dinhAo = ["khach": ten, "sdt": sdt, "choDon": don == nil, "don": don.map { $0.split(separator: ":").last.map(String.init) ?? $0 } ?? NSNull(),
                  "ngay": homNayAo, "gio": "10:32", "ai": "NV Mẫu"]
        them("dinh", "Đính cho khách", don == nil ? "Chờ đơn" : nil, mau: "tot")
        return ["ok": true, "mau": "tot", "tieuDe": "Đã đính cho \(ten)", "dong": ["Tặng Bộ quà mẫu A", don == nil ? "Đang chờ đơn: đơn về web thì tự gắn" : "Đã gắn đơn"],
                "to": toDin, "canSua": NSNull(), "goDuoc": true, "goNhac": NSNull(), "dinh": dinhAo!]
    }

    private static func kiem(_ d: String) -> [String: Any] {
        switch d {
        case "DIN005":
            if let a = dinhAo {
                return ["mau": "xau", "tieuDe": "Đã dùng: đính cho \(a["khach"] ?? "khách")", "dong": ["Tặng Bộ quà mẫu A"], "ma": "AO-QT-DIN005",
                        "ghiChu": NSNull(), "phatDuoc": false, "ketQua": "da_dung", "to": toDin, "dinhDuoc": false, "goDuoc": true, "dinh": a]
            }
            return ["mau": "tot", "tieuDe": "Chưa dùng, đính được cho khách", "dong": ["Tặng Bộ quà mẫu A", "Hạn đến hết 31/03/2027"], "ma": "AO-QT-DIN005",
                    "ghiChu": "ĐỔI AO-QT-DIN005, tặng Bộ quà mẫu A", "phatDuoc": false, "ketQua": "chua_dung", "to": toDin, "dinhDuoc": true, "goDuoc": false, "dinh": NSNull()]
        case "TOT001":
            return ["mau": "tot", "tieuDe": "Dùng được", "dong": ["Quà: Bộ quà mẫu A", "Phát cho đơn 10001 · Khách Mẫu 1", "Hạn dùng tới 31/03/2027"],
                    "ma": "AO-QT-TOT001", "ghiChu": "Voucher AO-QT-TOT001 · đổi Bộ quà mẫu A", "phatDuoc": false]
        case "DOI002":
            return ["mau": "xau", "tieuDe": "Đã đổi quà", "dong": ["Đã đổi lúc 10:15 ngày 20/12/2026", "Người đổi: NV Mẫu 2"],
                    "ma": "AO-QT-DOI002", "ghiChu": NSNull(), "phatDuoc": false]
        case "HET003":
            return ["mau": "xau", "tieuDe": "Hết hạn", "dong": ["Hạn dùng tới 30/11/2026", "Phát cho đơn 10003 · Khách Mẫu 3"],
                    "ma": "AO-QT-HET003", "ghiChu": NSNull(), "phatDuoc": false]
        case "CHU004":
            if daPhat.contains("AO-QT-CHU004") {
                return ["mau": "tot", "tieuDe": "Dùng được", "dong": ["Vừa phát trong phiên này (số ảo)"], "ma": "AO-QT-CHU004", "ghiChu": NSNull(), "phatDuoc": false]
            }
            return ["mau": "luu_y", "tieuDe": "Chưa phát", "dong": ["Tờ này chưa gắn với đơn nào.", "Nhập số đơn của gói hàng để phát."],
                    "ma": "AO-QT-CHU004", "ghiChu": NSNull(), "phatDuoc": true]
        default:
            return ["mau": "thuong", "tieuDe": "Không có mã này", "dong": ["Mã không nằm trong 300 voucher đã in. Xem lại chữ in dưới QR."],
                    "ma": NSNull(), "ghiChu": NSNull(), "phatDuoc": false]
        }
    }
}
#endif
