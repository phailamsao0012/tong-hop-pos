import Foundation

#if DEBUG
// Bản 23 (C): máy chủ bot ảo cho chế độ demo (docs/plans/2026-12-23-nut-icon-app/mau-api-bot.json, số ảo).
// Chỉ sống trong bộ nhớ của app thử: không gọi web, không đổi lịch báo cáo thật.
// Biến thử: MEGATECH_BOT_LUU_LOI=1 (lưu hỏng), MEGATECH_BOT_SO_CU=1 (máy chủ chat cũ, chuyển tiếp số trả 400),
// MEGATECH_BOT_CHO_MS (hỏi số chờ bao lâu, mặc định 1500), MEGATECH_BOT_KHONG_QUYEN=1 (GET trả 403),
// MEGATECH_BOT_LICH_TAT=1 (lịch chung gửi báo cáo đang tắt).
enum BotDemo {
    static let ids = ["tong", "sale", "cskh", "mkt", "vandon", "viec", "hop", "canh-bao"]
    static let baoCao: Set<String> = ["tong", "sale", "cskh", "mkt", "vandon"]
    private static let lock = NSLock()
    private static var state: [String: Any] = {
        (try? JSONSerialization.jsonObject(with: Data(mauGet.utf8))) as? [String: Any] ?? [:]
    }()
    private static var imDen: Any = NSNull()

    private static var env: [String: String] { ProcessInfo.processInfo.environment }

    /// Tên bot ảo (để dựng phòng chat demo, như máy chủ chat trả `name`).
    static func ten(_ id: String) -> String {
        lock.lock(); defer { lock.unlock() }
        let bots = state["bots"] as? [[String: Any]] ?? []
        let c = bots.first { $0["id"] as? String == id }?["caiDat"] as? [String: Any]
        return c?["ten"] as? String ?? "Bot"
    }
    static func hinh(_ id: String) -> (String?, String?) {
        lock.lock(); defer { lock.unlock() }
        let bots = state["bots"] as? [[String: Any]] ?? []
        let c = bots.first { $0["id"] as? String == id }?["caiDat"] as? [String: Any]
        return (c?["icon"] as? String, c?["mau"] as? String)
    }

    static func handles(_ path: String) -> Bool { path == "/api/giao-viec/bot" || path.hasPrefix("/api/giao-viec/bot/") }

    /// Chờ như máy chủ thật khi hỏi số (để thấy khung xương).
    static func cho(_ path: String, method: String) async {
        guard path == "/api/giao-viec/bot/so", method == "GET" else { return }
        let ms = env["MEGATECH_BOT_CHO_MS"].flatMap(Int.init) ?? 1500
        if ms > 0 { try? await Task.sleep(for: .milliseconds(ms)) }
    }

    static func reply(path: String, method: String, q: [String: String], body: [String: Any]) -> (Any, Int) {
        lock.lock(); defer { lock.unlock() }
        if env["MEGATECH_BOT_KHONG_QUYEN"] == "1" { return (["error": "Chỉ chủ hệ thống xem được bot báo cáo"], 403) }
        switch (method, path) {
        case ("GET", "/api/giao-viec/bot"):
            var s = state
            s["now"] = ISO8601DateFormatter().string(from: .now)
            s["imDen"] = imDen
            if env["MEGATECH_BOT_LICH_TAT"] == "1", var l = s["lich"] as? [String: Any] { l["guiSep"] = false; s["lich"] = l }
            return (s, 200)
        case ("PUT", "/api/giao-viec/bot"):
            if env["MEGATECH_BOT_LUU_LOI"] == "1" { return (["error": "Máy chủ đang bận, chưa lưu được cài đặt (số ảo)"], 400) }
            guard let id = body["id"] as? String, let c = body["caiDat"] as? [String: Any] else { return (["error": "Thiếu bot"], 400) }
            let phan = c["phan"] as? [[String: Any]] ?? []
            if !phan.contains(where: { $0["bat"] as? Bool == true }) { return (["error": "Giữ ít nhất một mục"], 400) }
            if (c["thu"] as? [Any] ?? []).isEmpty { return (["error": "Chọn ít nhất một ngày"], 400) }
            if let g = c["gio"] as? [Any], g.isEmpty { return (["error": "Chọn ít nhất một giờ"], 400) }
            var bots = state["bots"] as? [[String: Any]] ?? []
            guard let i = bots.firstIndex(where: { $0["id"] as? String == id }) else { return (["error": "Không có bot này"], 404) }
            bots[i]["caiDat"] = c
            state["bots"] = bots
            return (["ok": true], 200)
        case ("POST", "/api/giao-viec/bot/nguoi"):
            guard let bot = body["bot"] as? String, let nguoi = body["nguoi"] as? String else { return (["error": "Thiếu người"], 400) }
            let nhan = body["nhan"] as? Bool ?? true
            var ds = state["nguoi"] as? [[String: Any]] ?? []
            guard let i = ds.firstIndex(where: { $0["id"] as? String == nguoi }) else { return (["error": "Không có người này"], 404) }
            var b = ds[i]["bots"] as? [String] ?? []
            if nhan { if !b.contains(bot) { b.append(bot) } } else { b.removeAll { $0 == bot } }
            ds[i]["bots"] = b
            state["nguoi"] = ds
            return (["ok": true], 200)
        case ("POST", "/api/giao-viec/bot/im"):
            imDen = body["den"] ?? NSNull()
            return (["ok": true, "imDen": imDen], 200)
        case ("POST", "/api/giao-viec/bot/thu"):
            return (["ok": true], 200)
        case ("GET", "/api/giao-viec/bot/xem"):
            let id = q["id"] ?? ""
            if let t = the(id, luc: nil) {
                return (["the": t, "anh": NSNull(), "tin": [], "luc": lanTruoc()], 200)
            }
            return (["the": NSNull(), "anh": NSNull(), "tin": tin(id), "luc": NSNull()], 200)
        case ("GET", "/api/giao-viec/bot/so"):
            let id = q["id"] ?? ""
            guard baoCao.contains(id) else { return (["error": "Bot này không hỏi số được"], 404) }
            let now = Date.now
            return (["the": (the(id, luc: now) as Any?) ?? NSNull(), "luc": ISO8601DateFormatter().string(from: now)], 200)
        case ("POST", "/api/giao-viec/bot/so"):
            if env["MEGATECH_BOT_SO_CU"] == "1" { return (["error": "Máy chủ chat chưa nhận thẻ số, chưa chuyển tiếp được (số ảo)"], 400) }
            guard let id = body["id"] as? String, baoCao.contains(id) else { return (["error": "Thiếu bot"], 400) }
            return (["roomId": "bot-\(id)", "msgId": "so-\(id)-\(Int(Date.now.timeIntervalSince1970))"], 200)
        default:
            return (["error": "Máy chủ chưa hỗ trợ"], 404)
        }
    }

    /// Lượt gửi gần nhất (giờ tròn trước giờ hiện tại).
    private static func lanTruoc() -> String {
        var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "Asia/Ho_Chi_Minh")!
        let h = c.component(.hour, from: .now)
        let d = c.date(bySettingHour: max(8, min(h, 22)), minute: 0, second: 0, of: .now) ?? .now
        return ISO8601DateFormatter().string(from: d > .now ? d.addingTimeInterval(-86400) : d)
    }

    private static func the(_ id: String, luc: Date?) -> [String: Any]? {
        var t: [String: Any]?
        if id == "sale" {
            t = (try? JSONSerialization.jsonObject(with: Data(mauSale.utf8))) as? [String: Any]
        } else if baoCao.contains(id), let b = DemoReportBots.cards().first(where: { $0.baoCao?.loai == id })?.baoCao,
                  let d = try? JSONEncoder().encode(b) {
            t = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
        }
        guard var t else { return nil }
        if let luc {
            var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "Asia/Ho_Chi_Minh")!
            let hm = String(format: "%dh%02d", c.component(.hour, from: luc), c.component(.minute, from: luc))
            t["tieuDe"] = "Số \(ten(idKhongKhoa: id)) tới \(hm)"
            t["phu"] = "Số từ 0h tới lúc bấm, so cùng giờ hôm qua (số ảo)"
        }
        return t
    }
    private static func ten(idKhongKhoa id: String) -> String {
        let bots = state["bots"] as? [[String: Any]] ?? []
        let c = bots.first { $0["id"] as? String == id }?["caiDat"] as? [String: Any]
        return (c?["ten"] as? String ?? "Bot").replacingOccurrences(of: "Bot ", with: "")
    }

    private static func tin(_ id: String) -> [[String: Any]] {
        switch id {
        case "viec": return (try? JSONSerialization.jsonObject(with: Data(mauViec.utf8))) as? [[String: Any]] ?? []
        case "hop": return [["phan": "nhac", "tin": "Họp giao ban lúc 9:30 · Phòng họp mẫu (số ảo)"]]
        case "canh-bao": return [
            ["phan": "chot-thap", "tin": "NV Mẫu 05 SALE chốt 18% trên 22 số (số ảo)"],
            ["phan": "nguon", "tin": "Nguồn mẫu A chốt 21% trên 40 số (số ảo)"],
            ["phan": "lau", "tin": "NV Mẫu 07 SALE 45 phút chưa nhận số (số ảo)"],
        ]
        default: return []
        }
    }

    static let mauGet = ##"""
{"owner":true,"bots":[{"id":"tong","caiDat":{"ten":"Bot Tổng quan","icon":"bieu-do","mau":"xanh","bat":true,"phan":[{"id":"cong-ty","bat":true},{"id":"bo-phan","bat":true},{"id":"chu-y","bat":true},{"id":"pos","bat":true}],"gio":null,"thu":[0,1,2,3,4,5,6],"kieu":"the"},"gio":["08:00","10:00","12:00","15:00","17:00","22:00"],"lanGui":[{"at":"2026-12-23T03:33:28.643Z","nguoi":2,"loi":0,"kieu":"the"},{"at":"2026-12-23T01:33:28.643Z","nguoi":2,"loi":0,"kieu":"the"}],"team":0},{"id":"sale","caiDat":{"ten":"Bot Sale","icon":"dien-thoai","mau":"la","bat":true,"phan":[{"id":"doanh-thu","bat":true},{"id":"chot","bat":true},{"id":"di-hoan-huy","bat":true},{"id":"chu-y","bat":true},{"id":"pos","bat":true},{"id":"team","bat":true},{"id":"nguoi","bat":true}],"gio":null,"thu":[0,1,2,3,4,5,6],"kieu":"the"},"gio":["08:00","09:30","10:00","12:00","15:00","17:00","22:00"],"lanGui":[],"team":0},{"id":"cskh","caiDat":{"ten":"Bot CSKH","icon":"tai-nghe","mau":"lam","bat":true,"phan":[{"id":"doanh-thu","bat":true},{"id":"don-chot","bat":true},{"id":"don-cu","bat":true},{"id":"pos","bat":true},{"id":"team","bat":true},{"id":"nguoi","bat":true}],"gio":null,"thu":[0,1,2,3,4,5,6],"kieu":"the"},"gio":["08:00","10:00","12:00","15:00","17:00","22:00"],"lanGui":[],"team":0},{"id":"mkt","caiDat":{"ten":"Bot Marketing","icon":"loa","mau":"cam","bat":true,"phan":[{"id":"dt-new","bat":true},{"id":"so-new","bat":true},{"id":"chot","bat":true},{"id":"chi-phi","bat":true},{"id":"chu-y","bat":true},{"id":"team","bat":true},{"id":"san-pham","bat":true},{"id":"nguoi","bat":true}],"gio":null,"thu":[0,1,2,3,4,5,6],"kieu":"the"},"gio":["08:00","09:30","10:00","12:00","15:00","17:00","22:00"],"lanGui":[{"at":"2026-12-23T03:33:28.643Z","nguoi":1,"loi":1,"kieu":"the"}],"team":0},{"id":"vandon","caiDat":{"ten":"Bot Vận đơn","icon":"xe-tai","mau":"tim","bat":true,"phan":[{"id":"chuyen-di","bat":true},{"id":"hoan-huy","bat":true},{"id":"du-an","bat":true},{"id":"hang","bat":true},{"id":"hang-thang","bat":true}],"gio":["17:00"],"thu":[0,1,2,3,4,5,6],"kieu":"the"},"gio":["08:00","10:00","12:00","15:00","17:00","22:00"],"lanGui":[],"team":0},{"id":"viec","caiDat":{"ten":"Bot Nhắc việc","icon":"viec","mau":"duong","bat":true,"phan":[{"id":"cua-minh","bat":true},{"id":"cua-team","bat":true}],"gio":null,"thu":[0,1,2,3,4,5,6],"kieu":"the"},"gio":[],"lanGui":[],"team":0},{"id":"hop","caiDat":{"ten":"Bot Nhắc họp","icon":"lich","mau":"ngoc","bat":true,"phan":[{"id":"nhac","bat":true}],"gio":null,"thu":[0,1,2,3,4,5,6],"kieu":"the"},"gio":[],"lanGui":[],"team":0},{"id":"canh-bao","caiDat":{"ten":"Bot Cảnh báo","icon":"coi","mau":"do","bat":true,"phan":[{"id":"chot-thap","bat":true},{"id":"nguon","bat":true},{"id":"lau","bat":true}],"gio":null,"thu":[0,1,2,3,4,5,6],"kieu":"the"},"gio":[],"lanGui":[],"team":0}],"nguoi":[{"id":"c-gd","ten":"Giám đốc Mẫu","nhom":"boss","phu":"","qua":"app","bots":["tong","sale","cskh","mkt","vandon","hop"]},{"id":"c-l1","ten":"Leader Mẫu 1","nhom":"leader","phu":"Team sale 1","qua":"app","bots":["viec","canh-bao"]},{"id":"c-l2","ten":"Leader Mẫu 2","nhom":"leader","phu":"Team cskh 1","qua":"chua-mo-app","bots":["viec","hop"]},{"id":"c-l3","ten":"Leader Mẫu 3","nhom":"leader","phu":"Team sale 1","qua":"chua-tai-khoan","bots":[]},{"id":"c-ad","ten":"Quản trị mẫu","nhom":"boss","phu":"","qua":"app","bots":["tong","sale","cskh","mkt","vandon","viec","hop"]}],"lich":{"guiSep":true,"homQua":"09:30","gioViec":"08:00","hopTruoc":60,"canhTu":"08:30","canhToi":"21:30"},"tatZalo":true,"the":true,"danhMuc":{"phan":{"tong":[{"id":"cong-ty","ten":"Doanh thu công ty","moTa":"cộng các POS"},{"id":"bo-phan","ten":"Sale, CSKH, Marketing","moTa":"doanh thu và KPI tháng từng bộ phận"},{"id":"chu-y","ten":"Cần chú ý","moTa":"POS và người đang tụt, việc quá hạn"},{"id":"pos","ten":"Doanh thu theo POS","moTa":"từng POS"}],"sale":[{"id":"doanh-thu","ten":"Doanh thu Sale","moTa":"kèm KPI tháng"},{"id":"chot","ten":"Tỉ lệ chốt","moTa":"đơn chốt ÷ số được chia"},{"id":"di-hoan-huy","ten":"Đơn đi, hoàn, hủy","moTa":"từ đầu tháng"},{"id":"chu-y","ten":"Cần kèm","moTa":"người chốt thấp"},{"id":"pos","ten":"Sale theo POS","moTa":"từng POS"},{"id":"team","ten":"Sale theo team","moTa":"từng team"},{"id":"nguoi","ten":"Từng nhân viên Sale","moTa":"doanh thu cao xuống thấp"}],"cskh":[{"id":"doanh-thu","ten":"Doanh thu CSKH","moTa":"kèm KPI tháng"},{"id":"don-chot","ten":"Đơn chốt","moTa":"và trung bình mỗi đơn"},{"id":"don-cu","ten":"Chốt đơn cũ","moTa":"đơn tạo ngày trước, chốt hôm nay"},{"id":"pos","ten":"CSKH theo POS","moTa":"từng POS"},{"id":"team","ten":"CSKH theo team","moTa":"từng team"},{"id":"nguoi","ten":"Từng nhân viên CSKH","moTa":"doanh thu cao xuống thấp"}],"mkt":[{"id":"dt-new","ten":"DT New","moTa":"doanh thu đơn New, kèm KPI tháng"},{"id":"so-new","ten":"Số new","moTa":"số điện thoại mới chia cho Sale"},{"id":"chot","ten":"Tỉ lệ chốt","moTa":"đơn New chốt ÷ số new"},{"id":"chi-phi","ten":"Chi phí quảng cáo","moTa":"và phần trăm trên DT New"},{"id":"chu-y","ten":"Cần kèm","moTa":"marketer có số chốt thấp"},{"id":"team","ten":"Marketing theo team","moTa":"từng team"},{"id":"san-pham","ten":"Tỉ lệ chốt theo sản phẩm","moTa":"từng sản phẩm"},{"id":"nguoi","ten":"Từng marketer","moTa":"DT New cao xuống thấp"}],"vandon":[{"id":"chuyen-di","ten":"Đơn chuyển đi","moTa":"và doanh số chuyển đi"},{"id":"hoan-huy","ten":"Hoàn, hủy","moTa":"đỏ khi hoàn từ 7%, hủy từ 5%"},{"id":"du-an","ten":"Theo dự án","moTa":"từ đầu tháng"},{"id":"hang","ten":"Theo hãng","moTa":"trong khoảng giờ báo cáo"},{"id":"hang-thang","ten":"Theo hãng, từ đầu tháng","moTa":"đã nhận, hoàn, hủy"}],"viec":[{"id":"cua-minh","ten":"Việc của mình","moTa":"tới hạn hôm nay và quá hạn"},{"id":"cua-team","ten":"Việc đã giao bị trễ","moTa":"ai, trễ mấy ngày"}],"hop":[{"id":"nhac","ten":"Nhắc trước giờ họp","moTa":"giờ, nơi họp"}],"canh-bao":[{"id":"chot-thap","ten":"Nhân viên chốt thấp","moTa":"tỉ lệ chốt dưới 40%"},{"id":"nguon","ten":"Nguồn Marketing chốt thấp","moTa":"theo từng nguồn số"},{"id":"lau","ten":"Nhân viên lâu không nhận số","moTa":"báo leader Sale"}]},"hinh":[{"id":"bieu-do","ten":"Biểu đồ"},{"id":"dien-thoai","ten":"Điện thoại"},{"id":"tai-nghe","ten":"Tai nghe"},{"id":"loa","ten":"Loa"},{"id":"xe-tai","ten":"Xe tải"},{"id":"viec","ten":"Bảng việc"},{"id":"lich","ten":"Lịch"},{"id":"coi","ten":"Còi báo"},{"id":"cup","ten":"Cúp"},{"id":"tien","ten":"Tiền"}],"mau":[{"id":"xanh","ten":"Xanh Megatech","hex":["#3a9a55","#155c2b"]},{"id":"la","ten":"Xanh lá","hex":["#95c83f","#4d8a1b"]},{"id":"lam","ten":"Xanh lam","hex":["#2aa3c4","#005a70"]},{"id":"cam","ten":"Cam","hex":["#f4ac3c","#bd6309"]},{"id":"tim","ten":"Tím","hex":["#9a7cf0","#5030ab"]},{"id":"duong","ten":"Xanh dương","hex":["#4f8bf0","#234ead"]},{"id":"ngoc","ten":"Xanh ngọc","hex":["#2db5a5","#0a6a62"]},{"id":"do","ten":"Đỏ","hex":["#f4647b","#bf1f3c"]}]}}
"""##
    static let mauSale = ##"""
{"v":1,"loai":"sale","ngay":"2026-12-23","tieuDe":"Báo cáo Sale 10h mẫu","phu":"Số từ 0h tới 10h, so cùng giờ hôm qua","muc":[{"id":"so","kieu":"o","ten":"Số chính","o":[{"nhan":"Doanh thu Sale","so":"52 tr","phan":"doanh-thu","lech":"+5 tr","sac":"tot","phu":"KPI tháng 67% · 1,21 tỷ/1,8 tỷ","den":"app://sale?period=today&ngay=2026-12-23"},{"nhan":"Tỉ lệ chốt","so":"46,6%","phan":"chot","lech":"+2,7%","sac":"tot","phu":"69/148 số đã chốt","den":"app://sale?period=today&ngay=2026-12-23"},{"nhan":"Đơn đi (tháng)","so":"210","phan":"di-hoan-huy","phu":"từ ngày 1 tới giờ này","den":"app://don?period=month&ngay=2026-12-23&group=di&basis=confirmed&team=sale"},{"nhan":"Hoàn (tháng)","so":"11","phan":"di-hoan-huy","phu":"5,2% đơn đi của Sale","den":"app://don?period=month&ngay=2026-12-23&group=di-hoan&basis=confirmed&team=sale"},{"nhan":"Hủy (tháng)","so":"7","phan":"di-hoan-huy","phu":"3,3% đơn đi của Sale","den":"app://don?period=month&ngay=2026-12-23&group=di-huy&basis=confirmed&team=sale"}]},{"id":"chu-y","kieu":"chu-y","ten":"Cần kèm","dong":[{"t":"NV Mẫu 5 SALE (Team Mẫu 3): chốt 33% trên 21 số","den":"app://nhan-vien?period=today&ngay=2026-12-23&id=m5&dept=sale"}]},{"id":"pos","kieu":"dong","ten":"Sale theo POS","dong":[{"ten":"Gà mẫu","so":"28 tr","lech":"+3 tr","sac":"tot","phu":"35 đơn · 78 số chia","chip":{"t":"Chốt 47,4%"},"den":"app://sale?period=today&ngay=2026-12-23"},{"ten":"Lợn mẫu","so":"24 tr","lech":"+2 tr","sac":"tot","phu":"30 đơn · 70 số chia","chip":{"t":"Chốt 45,7%"},"den":"app://sale?period=today&ngay=2026-12-23"}]},{"id":"team","kieu":"dong","ten":"Sale theo team","dong":[{"ten":"Team Mẫu 1","so":"22 tr","phu":"26 đơn · 58 số chia · KPI tháng 69%","chip":{"t":"Chốt 50,0%"},"den":"app://sale?period=today&ngay=2026-12-23"},{"ten":"Team Mẫu 2","so":"18 tr","phu":"22 đơn · 49 số chia · KPI tháng 68%","chip":{"t":"Chốt 46,9%"},"den":"app://sale?period=today&ngay=2026-12-23"},{"ten":"Team Mẫu 3","so":"12 tr","phu":"17 đơn · 41 số chia · KPI tháng 64%","chip":{"t":"Chốt 41,5%"},"den":"app://sale?period=today&ngay=2026-12-23"}]},{"id":"nguoi","kieu":"dong","ten":"Từng nhân viên Sale","dong":[{"ten":"NV Mẫu 1 SALE","so":"11 tr","phu":"Team Mẫu 1 · 13 đơn · 24 số chia","chip":{"t":"Chốt 58,3%"},"den":"app://nhan-vien?period=today&ngay=2026-12-23&id=m1&dept=sale"},{"ten":"NV Mẫu 3 SALE","so":"10 tr","phu":"Team Mẫu 2 · 12 đơn · 25 số chia","chip":{"t":"Chốt 52,0%"},"den":"app://nhan-vien?period=today&ngay=2026-12-23&id=m3&dept=sale"},{"ten":"NV Mẫu 2 SALE","so":"9 tr","phu":"Team Mẫu 1 · 11 đơn · 26 số chia","chip":{"t":"Chốt 46,2%"},"den":"app://nhan-vien?period=today&ngay=2026-12-23&id=m2&dept=sale"},{"ten":"NV Mẫu 4 SALE","so":"8 tr","phu":"Team Mẫu 2 · 10 đơn · 24 số chia","chip":{"t":"Chốt 41,7%"},"den":"app://nhan-vien?period=today&ngay=2026-12-23&id=m4&dept=sale"},{"ten":"NV Mẫu 5 SALE","so":"7 tr","phu":"Team Mẫu 3 · 9 đơn · 21 số chia","chip":{"t":"Chốt 33,3%","xau":true},"den":"app://nhan-vien?period=today&ngay=2026-12-23&id=m5&dept=sale"},{"ten":"NV Mẫu 6 SALE","so":"5 tr","phu":"Team Mẫu 3 · 8 đơn · 20 số chia","chip":{"t":"Chốt 50,0%"},"den":"app://nhan-vien?period=today&ngay=2026-12-23&id=m6&dept=sale"}],"hien":5}],"ghiChu":"Tỉ lệ chốt: đơn lên trong khoảng giờ đã chốt ÷ đơn lên (số chia). Đỏ: chốt dưới 40% (từ 20 số).","nut":[{"ten":"Mở trang Sale","den":"app://sale?period=today&ngay=2026-12-23"}]}
"""##
    static let mauViec = ##"""
[{"phan":"cua-minh","tin":"⚠️ Việc tới hạn hôm nay / quá hạn\nViệc số 12: Gọi lại khách mẫu · Đang triển khai · Hạn: 23/12"},{"phan":"cua-team","tin":"Chậm tiến độ team\n⚠️ Việc quá hạn\nViệc số 9: Nhân viên mẫu: Gửi báo giá · Đang triển khai · Hạn: 21/12"}]
"""##
}
#endif
