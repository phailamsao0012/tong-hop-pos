import SwiftUI

// Quyền xem theo vai trò (plan docs/plans/2026-12-28-quyen-xem-theo-vai-tro, anh duyệt 28/12 "Đồng ý, làm luôn";
// hướng giao diện riêng từng bộ phận anh chọn "Đúng hướng, làm tiếp"). Hợp đồng: `phamVi` trong /api/auth/me (Tổ web tổng).
// App KHÔNG tự suy quyền từ `pages`: máy chủ nói tài khoản xem mình, team hay tất cả, và mục nào được mở.

extension API {
    struct PhamVi: Codable, Equatable {
        struct Nguoi: Codable, Equatable { var id: String; var ten: String? }
        struct Team: Codable, Equatable { var id: String; var ten: String?; var boPhan: String? }
        /// nhan_vien · mentor · leader · giam_doc · chu
        var vaiTro: String?
        /// sale · cskh · mkt · tat_ca · nil (chưa rõ)
        var boPhan: String?
        /// minh · team · tat_ca · khong
        var xem: String?
        var nguoi: [Nguoi]
        var team: [Team]
        /// Mục app được mở, đúng thứ tự: cua-toi, team, tong-quan, sale, cskh, mkt, van-don, tin-nhan.
        var muc: [String]?
        /// ok · chua_cap_quyen
        var trangThai: String?
        var lyDo: String?
        var loiNhac: String?

        private enum K: String, CodingKey { case vaiTro, boPhan, xem, nguoi, team, muc, trangThai, ly_do, loiNhac }

        init(vaiTro: String? = nil, boPhan: String? = nil, xem: String? = nil, nguoi: [Nguoi] = [], team: [Team] = [],
             muc: [String]? = nil, trangThai: String? = nil, lyDo: String? = nil, loiNhac: String? = nil) {
            self.vaiTro = vaiTro; self.boPhan = boPhan; self.xem = xem; self.nguoi = nguoi; self.team = team
            self.muc = muc; self.trangThai = trangThai; self.lyDo = lyDo; self.loiNhac = loiNhac
        }
        /// Đọc dễ dãi: một ô sai kiểu thì bỏ ô đó, không làm hỏng cả /api/auth/me (hỏng là không đăng nhập được).
        init(from decoder: Decoder) throws {
            self.init()
            guard let c = try? decoder.container(keyedBy: K.self) else { return }
            vaiTro = try? c.decodeIfPresent(String.self, forKey: .vaiTro)
            boPhan = try? c.decodeIfPresent(String.self, forKey: .boPhan)
            xem = try? c.decodeIfPresent(String.self, forKey: .xem)
            nguoi = (try? c.decodeIfPresent([Nguoi].self, forKey: .nguoi)) ?? []
            team = (try? c.decodeIfPresent([Team].self, forKey: .team)) ?? []
            muc = try? c.decodeIfPresent([String].self, forKey: .muc)
            trangThai = try? c.decodeIfPresent(String.self, forKey: .trangThai)
            lyDo = try? c.decodeIfPresent(String.self, forKey: .ly_do)
            loiNhac = try? c.decodeIfPresent(String.self, forKey: .loiNhac)
        }
        func encode(to encoder: Encoder) throws {
            var c = encoder.container(keyedBy: K.self)
            try c.encodeIfPresent(vaiTro, forKey: .vaiTro); try c.encodeIfPresent(boPhan, forKey: .boPhan)
            try c.encodeIfPresent(xem, forKey: .xem); try c.encode(nguoi, forKey: .nguoi); try c.encode(team, forKey: .team)
            try c.encodeIfPresent(muc, forKey: .muc); try c.encodeIfPresent(trangThai, forKey: .trangThai)
            try c.encodeIfPresent(lyDo, forKey: .ly_do); try c.encodeIfPresent(loiNhac, forKey: .loiNhac)
        }

        var chuaCapQuyen: Bool { trangThai == "chua_cap_quyen" || xem == "khong" }
        /// Tài khoản bị giới hạn (xem mình hoặc team): thanh dưới theo `muc` của máy chủ.
        var gioiHan: Bool { xem == "minh" || xem == "team" }
        /// Đổi phạm vi thì dựng lại giao diện, bỏ trang và số đang xem.
        var khoa: String { [vaiTro ?? "", boPhan ?? "", xem ?? "", (muc ?? []).joined(separator: ","), team.map(\.id).joined(separator: ","), trangThai ?? ""].joined(separator: "|") }
        var tenBoPhan: String {
            switch boPhan { case "sale": "Sale"; case "cskh": "CSKH"; case "mkt": "MKT"; default: "" }
        }
    }
}

extension API.Me {
    var chuaCapQuyen: Bool { phamVi?.chuaCapQuyen == true }
    /// Câu nhắc của máy chủ; thiếu thì câu chung theo lý do.
    var loiNhacQuyen: String {
        if let s = phamVi?.loiNhac?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty { return s }
        switch phamVi?.lyDo {
        case "chua_noi_ho_so": return "Tài khoản chưa nối với hồ sơ nhân viên trên POS. Nhờ chủ hệ thống nối hồ sơ rồi bấm Kiểm tra ngay."
        case "chua_ro_bo_phan": return "Tài khoản chưa rõ thuộc bộ phận nào. Nhờ chủ hệ thống gán bộ phận rồi bấm Kiểm tra ngay."
        case "chua_gan_team": return "Tài khoản leader, mentor chưa được gán team. Nhờ chủ hệ thống gán team rồi bấm Kiểm tra ngay."
        default: return "Tài khoản chưa được cấp quyền xem số. Nhờ chủ hệ thống cấp quyền rồi bấm Kiểm tra ngay."
        }
    }
    /// Mục máy chủ mở cho tài khoản giới hạn; nil = theo quyền cũ (máy chủ cũ, giám đốc, chủ hệ thống).
    /// Chỗ đầu thanh là màn Của tôi / Team (thay Tổng quan) với tài khoản giới hạn.
    var coCuaToi: Bool { mucGioiHan.map { $0.contains("cua-toi") || $0.contains("team") } ?? false }
    var mucGioiHan: [String]? {
        guard let p = phamVi, p.gioiHan, let m = p.muc else { return nil }
        return m
    }
}

enum PhamViTab {
    /// Đổi tên mục của máy chủ sang tab có sẵn trong app. "cua-toi", "team" dùng chỗ đầu thanh (màn Của tôi / Team).
    static func tab(_ muc: String) -> MainTab? {
        switch muc {
        case "cua-toi", "team", "tong-quan": .overview
        case "sale": .sale
        case "cskh": .cskh
        case "mkt": .mkt
        case "van-don": .ops
        case "tin-nhan": .chat
        default: nil
        }
    }
    static func tabs(_ muc: [String]) -> [MainTab] {
        var out: [MainTab] = []
        for m in muc { if let t = tab(m), !out.contains(t) { out.append(t) } }
        return out
    }
}
