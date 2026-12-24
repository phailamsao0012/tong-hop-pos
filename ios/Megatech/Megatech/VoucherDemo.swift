#if DEBUG
import Foundation

// Bản 24: API voucher giả cho chế độ số ảo (web đang làm). Mã đều là mã ảo "AO-QT-…", không phải voucher thật.
// MEGATECH_VOUCHER_KHONG_QUYEN=1: trả 403 như tài khoản không được tick trang "voucher".
enum VoucherDemo {
    static func handles(_ path: String) -> Bool { path == "/api/voucher/kiem" || path == "/api/voucher/phat" }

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
        switch (method, path) {
        case ("GET", "/api/voucher/kiem"):
            return (kiem(duoi(q["q"] ?? "")), 200)
        case ("POST", "/api/voucher/phat"):
            if body["huy"] as? Bool == true {
                guard body["to"] as? String == "to-ao-chu004", daPhat.contains("AO-QT-CHU004") else {
                    return (["ok": false, "mau": "xau", "tieuDe": "Không gỡ được", "dong": ["Tờ này không còn gắn với đơn nào."], "chonPos": NSNull(), "to": NSNull()], 200)
                }
                daPhat.remove("AO-QT-CHU004")
                return (["ok": true, "mau": "thuong", "tieuDe": "Đã gỡ, tờ về lại chưa phát", "dong": ["Tờ AO-QT-CHU004 không còn gắn với đơn nào (số ảo)."], "chonPos": NSNull(), "to": NSNull()], 200)
            }
            let ma = body["ma"] as? String ?? "", don = body["don"] as? String ?? ""
            guard ma == "AO-QT-CHU004" else { return (["ok": false, "mau": "xau", "tieuDe": "Không phát được", "dong": ["Tờ này không ở trạng thái chưa phát."], "chonPos": NSNull()], 200) }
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

    private static func kiem(_ d: String) -> [String: Any] {
        switch d {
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
