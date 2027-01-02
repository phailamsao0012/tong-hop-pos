#if DEBUG
import Foundation
import SwiftUI

/// S15 (anh Vũ 16/12): Chế độ dùng thử bằng số liệu ảo (Cách A — luồng dữ liệu thống nhất `/api/demo-app/` + 1 kho quan hệ `DemoWorld` duy nhất).
/// - Giữ cờ hoàn toàn trong RAM (`memoryOnlySession`), TUYỆT ĐỐI KHÔNG đụng `SessionStore.token` hay `SessionStore.rememberSession` trong Keychain.
/// - Không bao giờ phát `API.sessionExpired` khi gặp `401` (`S11.7`).
/// - Khi mất mạng thật (và không bật `MEGATECH_OFFLINE_DEMO=1`), báo rõ `"Demo cần có mạng"` kèm nút `"Thử lại"`.
/// - Khi `/api/demo-app/` trên web thật chưa mở hoặc chạy kiểm thử máy ảo offline (`MEGATECH_OFFLINE_DEMO=1`), toàn bộ 35+ API được tính toán trực tiếp từ **1 kho quan hệ `DemoWorld` duy nhất** (6 POS, 15 nhân sự, 24 khách hàng tỉnh khớp địa chỉ, 60 đơn đủ 11 trạng thái & 6 hãng ĐVVC, 36 cuộc gọi 8h–21h), đảm bảo `Tổng == Σ phần`, `% == 100%`, `thẻ == danh sách == chi tiết`, lọc 1 POS đổi đồng nhất toàn bộ màn hình (`S9`, `S10`, `S11`, `S12`).
enum DemoMode {
    private static let lock = NSLock()
    private static var _active = ProcessInfo.processInfo.environment["MEGATECH_DEMO"] == "1"
    /// Tài khoản ảo theo vai trò (28/12) để chụp màn Của tôi / Team / Chưa cấp quyền. Chỉ đọc biến môi trường của bản Demo.
    static var phamViDemo: [String: Any]? {
        let muc: [String: (String, [String: Any])] = [
            "nv-sale": ("NV Mẫu 1", ["vaiTro": "nhan_vien", "boPhan": "sale", "xem": "minh", "muc": ["cua-toi", "sale", "tin-nhan"], "trangThai": "ok", "team": [["id": "t1", "ten": "Team Sale Mẫu 1", "boPhan": "sale"]]]),
            "nv-cskh": ("CSKH Mẫu 1", ["vaiTro": "nhan_vien", "boPhan": "cskh", "xem": "minh", "muc": ["cua-toi", "cskh", "tin-nhan", "voucher"], "trangThai": "ok", "team": [["id": "t2", "ten": "Team CSKH Mẫu", "boPhan": "cskh"]]]),
            "nv-mkt": ("MKT Mẫu 1", ["vaiTro": "nhan_vien", "boPhan": "mkt", "xem": "minh", "muc": ["cua-toi", "mkt", "tin-nhan"], "trangThai": "ok"]),
            "lead-sale": ("Leader Mẫu", ["vaiTro": "leader", "boPhan": "sale", "xem": "team", "muc": ["team", "sale", "van-don", "tin-nhan"], "trangThai": "ok", "team": [["id": "t1", "ten": "Team Sale Mẫu 1", "boPhan": "sale"]]]),
            "chua-cap": ("NV Mẫu mới", ["vaiTro": "nhan_vien", "xem": "khong", "muc": [String](), "trangThai": "chua_cap_quyen", "ly_do": "chua_ro_bo_phan"]),
        ]
        guard let k = ProcessInfo.processInfo.environment["MEGATECH_PHAM_VI"], let v = muc[k] else { return nil }
        return ["ten": v.0, "phamVi": v.1]
    }
    private static var _avatarDataUrl: String?
    private static var _pendingPhone: String?
    private static var _pendingEmail: String?
    private static var _pendingAt: String?

    // S16 (17/12/2026): Trạng thái cấp quyền gọi tạm thời & chuyển người cầm khách trong RAM cho phiên Demo / kiểm thử tự động.
    private struct DemoGrantItem {
        let id: String
        let posId: String
        let posName: String
        let customerRef: String
        let customerName: String
        let maskedPhone: String
        let grantedByUserId: String
        let grantedByName: String
        let recipientUserId: String
        let recipientName: String
        let duration: String
        let createdAt: String
        let expiresAt: String?
        var revoked: Bool
    }
    private static var _demoGrants: [DemoGrantItem] = []
    private static var _demoTransferredHolders: [String: String] = [:] // customerRef -> staffId
    private static var _demoDelegationOverride: Bool?
    private static var _demoActorOverride: String? // "owner" | "holder" | "colleague" | "leader"
    private static var _sessionAnchorNow: Date?

    /// Lần 7 B2: Neo cố định một mốc thời gian trong suốt phiên Demo trong ngày để mọi màn hình (Danh sách cuộc gọi NV906, Hồ sơ Vĩnh Long 10, Thẻ khách, Chat Demo) luôn hiển thị cùng một giờ cuộc gọi, không bị lệch 1–2 phút khi chuyển qua lại giữa các màn.
    static func sessionAnchorDate() -> Date {
        lock.lock()
        defer { lock.unlock() }
        let realNow = Date.now
        if let cached = _sessionAnchorNow, VNDate.string(cached) == VNDate.string(realNow) {
            return cached
        }
        _sessionAnchorNow = realNow
        return realNow
    }

    static var isGoiCapQuyenEnabled: Bool {
        get {
            lock.lock(); defer { lock.unlock() }
            if let v = _demoDelegationOverride { return v }
            return ProcessInfo.processInfo.environment["MEGATECH_GOI_CAP_QUYEN"] == "1"
        }
        set {
            lock.lock(); _demoDelegationOverride = newValue; lock.unlock()
        }
    }

    static var currentDemoActor: String {
        get {
            lock.lock(); defer { lock.unlock() }
            if let a = _demoActorOverride, !a.isEmpty { return a }
            if let envA = ProcessInfo.processInfo.environment["MEGATECH_DEMO_ACTOR"], !envA.isEmpty { return envA }
            if ProcessInfo.processInfo.environment["MEGATECH_ROLE"] == "sale" { return "holder" }
            return "owner"
        }
        set {
            lock.lock(); _demoActorOverride = newValue; lock.unlock()
        }
    }

    static func resetCallDelegationForTesting() {
        lock.lock()
        _demoGrants = []
        _demoTransferredHolders = [:]
        _demoDelegationOverride = nil
        _demoActorOverride = nil
        _sessionAnchorNow = nil
        lock.unlock()
    }

    static var isActive: Bool {
        get { lock.lock(); defer { lock.unlock() }; return _active }
        set { lock.lock(); defer { lock.unlock() }; _active = newValue }
    }

    @MainActor static func enter(auth: AuthModel, intro: IntroState? = nil, appLock: AppLock? = nil) async {
        isActive = true
        intro?.stage = .done
        appLock?.locked = false
        await auth.restore(celebrate: false)
    }

    static func exit() {
        lock.lock()
        _active = false
        _avatarDataUrl = nil
        _pendingPhone = nil
        _pendingEmail = nil
        _pendingAt = nil
        _demoGrants = []
        _demoTransferredHolders = [:]
        _demoDelegationOverride = nil
        _demoActorOverride = nil
        _sessionAnchorNow = nil
        lock.unlock()
    }

    /// S15: Gọi `/api/demo-app/<rest>` trên phiên RAM riêng (không gắn cookie thật, không ghi Keychain).
    /// Mất mạng thật -> ném `"Demo cần có mạng"`. Nếu máy chủ chưa mở `/api/demo-app/` (401/404/5xx) hoặc `MEGATECH_OFFLINE_DEMO=1` -> tính từ `DemoWorld`.
    static func fetch(_ req: URLRequest) async throws -> (data: Data, status: Int) {
        if DebugNet.shouldFail(req) {
            throw API.APIError(message: "Demo cần có mạng", status: 0)
        }
        // Bản 25: thử ô Doanh thu công ty tự tải lại. MEGATECH_DEMO_REF_LOI = N (N lượt đầu lỗi 503), "tu2" (từ lượt 2 lỗi), "mai" (luôn lỗi), "403".
        if req.url?.path == "/api/reports/pancake-ref", let ma = DemoRefLoi.ma() {
            try await Task.sleep(for: .milliseconds(600))
            return (Data(#"{"error":"Máy chủ bận (số ảo)"}"#.utf8), ma)
        }
        guard let url = req.url else {
            throw API.APIError(message: "Đường dẫn không hợp lệ.", status: 0)
        }
        let path = url.path
        let method = req.httpMethod ?? "GET"
        // Bản 26 F3: MEGATECH_DEMO_KY_DAI=N: N lượt đầu của /api/reports/pancake-ref trả 202 {longJob} (máy chủ đang tính kỳ dài).
        if path == "/api/reports/pancake-ref", DemoKyDai.conCho() {
            return (Data(#"{"longJob":{"id":"demo"}}"#.utf8), 202)
        }

        // Bản 23 (C): bot báo cáo ảo chỉ trong bộ nhớ app, không gọi web (không đổi lịch báo cáo thật).
        if BotDemo.handles(path) || VoucherDemo.handles(path) {
            await BotDemo.cho(path, method: method)
            return offlineSeedReply(for: req)
        }
        // Các thao tác cục bộ trong RAM của phiên Demo (đăng xuất Demo, đổi ảnh đại diện tạm trong RAM).
        if path == "/api/auth/logout" || (path == "/api/app/ca-nhan" && method == "POST") {
            return offlineSeedReply(for: req)
        }
        if ProcessInfo.processInfo.environment["MEGATECH_OFFLINE_DEMO"] == "1" {
            return offlineSeedReply(for: req)
        }

        if path.hasPrefix("/api/"), !path.hasPrefix("/api/demo-app/") {
            let suffix = String(path.dropFirst("/api/".count))
            var comps = URLComponents(url: url, resolvingAgainstBaseURL: true)
            comps?.path = "/api/demo-app/" + suffix
            if let demoURL = comps?.url {
                var demoReq = req
                demoReq.url = demoURL
                demoReq.setValue(nil, forHTTPHeaderField: "Cookie")
                demoReq.timeoutInterval = 8
                do {
                    let (data, resp) = try await API.memoryOnlySession.data(for: demoReq)
                    if let http = resp as? HTTPURLResponse {
                        let isDemoHeader = http.value(forHTTPHeaderField: "x-thp-so-ao") == "1"
                        if isDemoHeader,
                           (200..<300).contains(http.statusCode),
                           API.isJSONContentType(http.value(forHTTPHeaderField: "Content-Type")) {
                            return (data, http.statusCode)
                        }
                    }
                } catch let u as URLError {
                    switch u.code {
                    case .cancelled:
                        throw u
                    case .notConnectedToInternet, .networkConnectionLost, .dataNotAllowed,
                         .internationalRoamingOff, .callIsActive, .cannotFindHost, .cannotConnectToHost, .dnsLookupFailed:
                        throw API.APIError(message: "Demo cần có mạng", status: 0)
                    default:
                        break
                    }
                } catch {
                    if error is CancellationError { throw error }
                }
            }
        }
        return offlineSeedReply(for: req)
    }

    /// Trả lời đồng bộ từ `DemoWorld` (dùng cho `DecodeSelfTest` kiểm đối chiếu chéo không cần mạng và dự phòng khi `/api/demo-app/` chưa lên web thật).
    static func reply(for req: URLRequest) -> (data: Data, status: Int)? {
        guard isActive else { return nil }
        return offlineSeedReply(for: req)
    }

    static func dumpFixturesAndExit(to outPath: String) -> Never {
        isActive = true
        CallDraftStore.save([])
        let anchor = sessionAnchorDate()
        let today = VNDate.string(anchor)
        let yesterday = VNDate.string(VNDate.add(-1, to: anchor))
        let monthStart = String(today.prefix(7)) + "-01"
        let ym = String(today.prefix(7))
        let urls: [String] = [
            "/api/auth/me",
            "/api/pos",
            "/api/employees",
            "/api/sync/pos",
            "/api/auth/approvals",
            "/api/hr/teams",
            "/api/reports/targets?month=\(ym)",
            "/api/reports/cskh-badge?posIds=",
            "/api/app/cskh-s2?day=\(today)&posIds=",
            "/api/reports/overview?posIds=&start=\(today)&end=\(today)&compare=previous&groupBy=day&team=all&employeeIds=&productSegment=all",
            "/api/reports/overview?posIds=&start=\(monthStart)&end=\(today)&compare=previous&groupBy=day&team=all&employeeIds=&productSegment=all",
            "/api/reports/overview?posIds=&start=\(today)&end=\(today)&compare=previous&groupBy=day&team=cskh&employeeIds=&productSegment=all",
            "/api/reports/overview?posIds=&start=\(monthStart)&end=\(today)&compare=previous&groupBy=day&team=cskh&employeeIds=&productSegment=all",
            "/api/reports/sections?posIds=&start=\(today)&end=\(today)&productSegment=all",
            "/api/reports/sections?posIds=&start=\(monthStart)&end=\(today)&productSegment=all",
            "/api/reports/calls?posIds=&start=\(today)&end=\(today)&team=cskh",
            "/api/reports/calls?posIds=&start=\(yesterday)&end=\(yesterday)&team=cskh",
            "/api/reports/calls?posIds=&start=\(monthStart)&end=\(today)&team=cskh",
            "/api/reports/care?posIds=&assigned=all&sort=note_old&minDays=0&q=&page=1&size=50",
            "/api/reports/cskh-origin?posIds=&start=\(today)&end=\(today)",
            "/api/reports/cskh-origin?posIds=&start=\(monthStart)&end=\(today)",
            "/api/reports/repurchase?posIds=&start=\(monthStart)&end=\(today)&sellerId=&team=all&productSegment=all",
            "/api/app/cuoc-goi-nv?authorId=cskh-1&start=\(today)&end=\(today)&posIds=",
            "/api/app/cuoc-goi-nv?authorId=cskh-2&start=\(today)&end=\(today)&posIds=",
            "/api/app/cuoc-goi-nv?authorId=cskh-1&start=\(monthStart)&end=\(today)&posIds=",
            "/api/app/cuoc-goi-nv?authorId=cskh-2&start=\(monthStart)&end=\(today)&posIds=",
            "/api/app/khach-tim?q=090",
            "/api/app/khach-tim?q=Dong%20Thap%2001",
            "/api/app/khach-tim?q=Tra%20Vinh%2012",
            "/api/app/khach-tim?q=Vinh%20Long%2010",
            "/api/app/khach-the?ref=ref_demo_01",
            "/api/app/khach-the?ref=ref_demo_svg_01",
            "/api/app/khach-the?ref=ref_demo_12",
            "/api/app/khach-chi-tiet?ref=ref_demo_01",
            "/api/app/khach-chi-tiet?ref=ref_demo_10",
            "/api/app/khach-chi-tiet?ref=ref_demo_12",
            "/api/app/don-the?id=sieu-vo-gao%3AMT90101",
            "/api/app/don-chi-tiet?id=sieu-vo-gao%3AMT90101",
            "/api/app/don-chi-tiet?id=oxytetra%3AMT90131",
            "/api/app/ca-nhan",
            "/api/app/van-don-s3?posIds=&start=\(today)&end=\(today)",
            "/api/app/van-don-s3?posIds=&start=\(monthStart)&end=\(today)"
        ]
        var dict: [String: Any] = [:]
        for u in urls {
            if let full = URL(string: "https://posmegatech.com" + u) {
                let rep = offlineSeedReply(for: URLRequest(url: full))
                if let obj = try? JSONSerialization.jsonObject(with: rep.data) {
                    dict[u] = ["status": rep.status, "body": obj]
                }
            }
        }
        if let outData = try? JSONSerialization.data(withJSONObject: dict, options: [.prettyPrinted]) {
            try? outData.write(to: URL(fileURLWithPath: outPath), options: .atomic)
        }
        Darwin.exit(0)
    }

    static func offlineSeedReply(for req: URLRequest) -> (data: Data, status: Int) {
        guard let url = req.url else { return (Data("{}".utf8), 400) }
        let rawPath = url.path
        let path: String = {
            if rawPath.hasPrefix("/api/demo-app/") {
                return "/api/" + String(rawPath.dropFirst("/api/demo-app/".count))
            }
            return rawPath
        }()
        let comps = URLComponents(url: url, resolvingAgainstBaseURL: true)
        let q: [String: String] = Dictionary(
            (comps?.queryItems ?? []).map { ($0.name, $0.value ?? "") },
            uniquingKeysWith: { _, b in b }
        )
        let bodyDict: [String: Any] = {
            guard let b = req.httpBody, let obj = try? JSONSerialization.jsonObject(with: b) as? [String: Any] else { return [:] }
            return obj
        }()
        let (jsonObject, status) = BotDemo.handles(path)
            ? BotDemo.reply(path: path, method: req.httpMethod ?? "GET", q: q, body: bodyDict)
            : VoucherDemo.handles(path)
            ? VoucherDemo.reply(path: path, method: req.httpMethod ?? "GET", q: q, body: bodyDict)
            : buildPayload(path: path, method: req.httpMethod ?? "GET", q: q, body: bodyDict)
        let data = (try? JSONSerialization.data(withJSONObject: jsonObject)) ?? Data("{}".utf8)
        return (data, status)
    }

    // MARK: - Kho Quan Hệ Duy Nhất (DemoWorld)

    private struct PosSpec {
        let id: String
        let name: String
        let records: Int
    }

    private struct StaffSpec {
        let id: String
        let code: String
        let name: String // "NV901 - NV Mẫu 1"
        let dept: String // "Sale" | "CSKH" | "MKT" | "Vận đơn"
        let teamKey: String // "sale" | "cskh" | "mkt" | "vandon"
        let hrTeamId: String
        let hrTeamName: String
        let targetRevenue: Double
        let targetOrders: Double
        let adCostMonth: Double
        let joined: String
        let tenureMonths: Int
        let posIds: [String]
    }

    private struct CustomerSpec {
        let ref: String
        let posId: String
        let posName: String
        let name: String
        let province: String
        let address: String
        let dialPhone: String
        let maskedPhone: String
        let assignedSellerId: String
        let assignedName: String
        let customerSince: String
        let daysSinceNote: Int
        let tags: [String]
    }

    private struct ItemSpec {
        let name: String
        let quantity: Int
        let price: Double
        let discount: Double
        let bonus: Bool
        var total: Double { bonus ? 0 : max(0, Double(quantity) * price - discount) }
    }

    private struct OrderSpec {
        let id: String
        let orderId: String
        let posId: String
        let posName: String
        let customerRef: String
        let customerName: String
        let province: String
        let address: String
        let dialPhone: String
        let maskedPhone: String
        let day: String // YYYY-MM-DD
        let createdAt: String
        let firstConfirmedAt: String?
        let firstSentAt: String?
        let deliveredAt: String?
        let returnedAt: String?
        let cancelledAt: String?
        let statusCode: Int
        let statusName: String
        let subStatus: String?
        let sellerId: String
        let sellerName: String
        let team: String // "sale" | "cskh"
        let marketerId: String?
        let marketerName: String?
        let mktTeamName: String?
        let closerId: String?
        let closerName: String?
        let source: String
        let isFromMkt: Bool
        let carrierKey: String? // "VTP" | "SPX" | "J&T" | "GHN" | "GHTK" | "Khác"
        let carrierName: String?
        let trackingCode: String?
        let returnedReason: String?
        let responseMinutes: Int?
        let shippingFee: Double
        let productGroup: String
        let items: [ItemSpec]

        var gross: Double { items.reduce(0) { $0 + ($1.bonus ? 0 : Double($1.quantity) * $1.price) } }
        var discount: Double { items.reduce(0) { $0 + $1.discount } }
        var net: Double { items.reduce(0) { $0 + $1.total } }
        var primaryProduct: String { items.first?.name ?? "Sản phẩm mẫu" }
        var totalQuantity: Int { items.reduce(0) { $0 + $1.quantity } }
        var isConfirmed: Bool { firstConfirmedAt != nil && statusCode != 6 }
        var isPacked: Bool { [8, 2, 3, 16, 4, 15, 5].contains(statusCode) }
        var isShipped: Bool { [2, 3, 16, 4, 15, 5].contains(statusCode) }
        var isDelivered: Bool { [3, 16].contains(statusCode) }
        var isReturned: Bool { [4, 15, 5].contains(statusCode) }
        var isCancelled: Bool { statusCode == 6 }

        var overviewGroupKey: String {
            if isCancelled { return "cancelled" }
            if !isConfirmed { return "new" }
            if isDelivered { return "delivered" }
            if isReturned { return "returned" }
            if statusCode == 2 { return "shipping" }
            return "confirmed"
        }
    }

    private struct CallSpec {
        let id: String
        let authorId: String
        let authorName: String
        let customerRef: String
        let customerName: String
        let posId: String
        let posName: String
        let maskedPhone: String
        let day: String
        let hour: Int
        let createdAt: String
        let channel: String // "sim" | "zalo"
        let outcome: String // "nghe" | "khong_nghe" | "hen_goi_lai" | "chot_don"
        let answered: Bool
        let message: String
        let callbackHHMM: String?
    }

    private struct World {
        let anchorNow: Date
        let today: String
        let yesterday: String
        let ym: String
        let monthStart: String
        let syncedAt: String
        let earlierSeenAt: String
        let morningLoginAt: String
        let untilHHMM: String
        let posList: [PosSpec]
        let staffList: [StaffSpec]
        let customers: [CustomerSpec]
        let orders: [OrderSpec]
        let calls: [CallSpec]
    }

    /// Bản 26 (D): 7 cửa hàng, tên mới như máy chủ gửi từ 07/12 (riêng gói Vận đơn còn tên cũ, xem tenCuVanDon).
    private static let posCatalog: [PosSpec] = [
        // Thứ tự sinh số ảo giữ như cũ (số ảo các bản kiểm không đổi); app tự xếp theo PosInfo.order.
        PosSpec(id: "sieu-vo-gao", name: "MGT - GENTADOX", records: 14_820),
        PosSpec(id: "mgt-apex", name: "MGT - APEX", records: 11_940),
        PosSpec(id: "thuy-san", name: "MGT - THUỶ SẢN", records: 10_360),
        PosSpec(id: "bio-nano", name: "MGT - DOXY TYLO", records: 8_450),
        PosSpec(id: "megaroot", name: "MGT - MEGAROOT", records: 6_710),
        PosSpec(id: "oxytetra", name: "MGT - MYCOS SUIS", records: 5_290),
        PosSpec(id: "ho-hap-combo-2", name: "MGT - HÔ HẤP & COMBO 2", records: 4_180)
    ]
    /// Web đang chạy còn gửi tên cũ ở gói Vận đơn (van-don-s3, monthByPos.rows không có posId).
    static let tenCuVanDon: [String: String] = [
        "sieu-vo-gao": "Siêu Vô Gạo", "oxytetra": "Oxytetra - Megatech", "ho-hap-combo-2": "HÔ HẤP - COMBO 2",
        "bio-nano": "BIO NANO", "thuy-san": "THỦY SẢN MEGATECH", "megaroot": "MEGAROOT", "mgt-apex": "MGT APEX",
    ]

    private static let staffCatalog: [StaffSpec] = [
        // 4 Sale (Tổng mục tiêu: 60 tr, 40 đơn; team-sale-1 = 33 tr, team-sale-2 = 27 tr)
        StaffSpec(id: "emp-1", code: "NV901", name: "NV901 - NV Mẫu 1", dept: "Sale", teamKey: "sale", hrTeamId: "team-sale-1", hrTeamName: "Sale Nông Nghiệp 1", targetRevenue: 18_000_000, targetOrders: 12, adCostMonth: 0, joined: "2025-04-10", tenureMonths: 20, posIds: ["sieu-vo-gao", "mgt-apex", "megaroot"]),
        StaffSpec(id: "emp-2", code: "NV902", name: "NV902 - Trần Thu Khánh", dept: "Sale", teamKey: "sale", hrTeamId: "team-sale-1", hrTeamName: "Sale Nông Nghiệp 1", targetRevenue: 15_000_000, targetOrders: 10, adCostMonth: 0, joined: "2025-07-15", tenureMonths: 17, posIds: ["sieu-vo-gao", "bio-nano"]),
        StaffSpec(id: "emp-3", code: "NV903", name: "NV903 - Đỗ Minh Quân", dept: "Sale", teamKey: "sale", hrTeamId: "team-sale-2", hrTeamName: "Sale Thủy Sản 2", targetRevenue: 14_000_000, targetOrders: 9, adCostMonth: 0, joined: "2025-09-01", tenureMonths: 15, posIds: ["thuy-san", "oxytetra"]),
        StaffSpec(id: "emp-4", code: "NV904", name: "NV904 - Phạm Thu Ánh", dept: "Sale", teamKey: "sale", hrTeamId: "team-sale-2", hrTeamName: "Sale Thủy Sản 2", targetRevenue: 13_000_000, targetOrders: 9, adCostMonth: 0, joined: "2026-01-12", tenureMonths: 11, posIds: ["thuy-san", "mgt-apex", "oxytetra"]),
        // 4 CSKH (Tổng mục tiêu: 40 tr, 27 đơn; team-cskh-1 = 40 tr)
        StaffSpec(id: "cskh-1", code: "NV905", name: "NV905 - Nguyễn Minh Tâm", dept: "CSKH", teamKey: "cskh", hrTeamId: "team-cskh-1", hrTeamName: "CSKH Chăm Khách Cũ", targetRevenue: 12_000_000, targetOrders: 8, adCostMonth: 0, joined: "2025-03-05", tenureMonths: 21, posIds: ["sieu-vo-gao", "mgt-apex"]),
        StaffSpec(id: "cskh-2", code: "NV906", name: "NV906 - Phạm Thị Mai", dept: "CSKH", teamKey: "cskh", hrTeamId: "team-cskh-1", hrTeamName: "CSKH Chăm Khách Cũ", targetRevenue: 10_000_000, targetOrders: 7, adCostMonth: 0, joined: "2025-06-20", tenureMonths: 18, posIds: ["thuy-san", "bio-nano"]),
        StaffSpec(id: "cskh-3", code: "NV907", name: "NV907 - Hoàng Văn Phúc", dept: "CSKH", teamKey: "cskh", hrTeamId: "team-cskh-1", hrTeamName: "CSKH Chăm Khách Cũ", targetRevenue: 9_000_000, targetOrders: 6, adCostMonth: 0, joined: "2025-10-08", tenureMonths: 14, posIds: ["sieu-vo-gao", "megaroot"]),
        StaffSpec(id: "cskh-4", code: "NV908", name: "NV908 - Vũ Ngọc Lan", dept: "CSKH", teamKey: "cskh", hrTeamId: "team-cskh-1", hrTeamName: "CSKH Chăm Khách Cũ", targetRevenue: 9_000_000, targetOrders: 6, adCostMonth: 0, joined: "2026-02-14", tenureMonths: 10, posIds: ["mgt-apex", "oxytetra"]),
        // 4 MKT (Tổng mục tiêu: 50 tr, 32 đơn)
        StaffSpec(id: "mkt-1", code: "NV014", name: "NV014 - Lê Văn Huy", dept: "Marketing", teamKey: "mkt", hrTeamId: "tm-1", hrTeamName: "Team MKT Nông nghiệp 1", targetRevenue: 16_000_000, targetOrders: 10, adCostMonth: 22_500_000, joined: "2025-02-01", tenureMonths: 22, posIds: ["sieu-vo-gao", "mgt-apex", "megaroot"]),
        StaffSpec(id: "mkt-2", code: "NV011", name: "NV011 - Phạm Văn Kiệt", dept: "Marketing", teamKey: "mkt", hrTeamId: "tm-1", hrTeamName: "Team MKT Nông nghiệp 1", targetRevenue: 14_000_000, targetOrders: 9, adCostMonth: 19_500_000, joined: "2025-05-18", tenureMonths: 19, posIds: ["sieu-vo-gao", "bio-nano"]),
        StaffSpec(id: "mkt-3", code: "NV121", name: "NV121 - Trần Thị Ngọc", dept: "Marketing", teamKey: "mkt", hrTeamId: "tm-2", hrTeamName: "Team MKT Thủy sản 2", targetRevenue: 11_000_000, targetOrders: 7, adCostMonth: 16_500_000, joined: "2025-08-22", tenureMonths: 16, posIds: ["thuy-san", "mgt-apex"]),
        StaffSpec(id: "mkt-4", code: "NV177", name: "NV177 - Nguyễn Văn Tùng", dept: "Marketing", teamKey: "mkt", hrTeamId: "tm-2", hrTeamName: "Team MKT Thủy sản 2", targetRevenue: 9_000_000, targetOrders: 6, adCostMonth: 15_000_000, joined: "2026-03-01", tenureMonths: 9, posIds: ["thuy-san", "oxytetra"]),
        // 3 Vận đơn
        StaffSpec(id: "vd-1", code: "NV921", name: "NV921 - Lê Mỹ Linh", dept: "Vận đơn", teamKey: "vandon", hrTeamId: "team-vd-1", hrTeamName: "Vận đơn Miền Nam", targetRevenue: 0, targetOrders: 0, adCostMonth: 0, joined: "2025-04-01", tenureMonths: 20, posIds: []),
        StaffSpec(id: "vd-2", code: "NV922", name: "NV922 - Trần Hoài Nam", dept: "Vận đơn", teamKey: "vandon", hrTeamId: "team-vd-1", hrTeamName: "Vận đơn Miền Nam", targetRevenue: 0, targetOrders: 0, adCostMonth: 0, joined: "2025-07-01", tenureMonths: 17, posIds: []),
        StaffSpec(id: "vd-3", code: "NV923", name: "NV923 - Ngô Bảo Duyên", dept: "Vận đơn", teamKey: "vandon", hrTeamId: "team-vd-1", hrTeamName: "Vận đơn Miền Nam", targetRevenue: 0, targetOrders: 0, adCostMonth: 0, joined: "2025-11-01", tenureMonths: 13, posIds: [])
    ]

    private static func buildWorld() -> World {
        let now = sessionAnchorDate()
        let today = VNDate.string(now)
        let yesterday = VNDate.string(VNDate.add(-1, to: now))
        let ym = String(today.prefix(7))
        let monthStart = "\(ym)-01"

        let locationCatalog: [(prov: String, addr: String, prefix: String, tail: String)] = [
            ("Đồng Tháp", "Ấp 3, Xã Mỹ Hiệp, Huyện Cao Lãnh, Đồng Tháp", "090", "1101"),
            ("An Giang", "Ấp Bình Hòa, Xã Bình Thủy, Huyện Châu Phú, An Giang", "091", "2202"),
            ("Bạc Liêu", "Ấp Vĩnh An, Xã Vĩnh Mỹ B, Huyện Hòa Bình, Bạc Liêu", "093", "3303"),
            ("Cần Thơ", "Khu vực Thới Hòa, Phường Thới An, Quận Ô Môn, Cần Thơ", "097", "4404"),
            ("Tiền Giang", "Ấp Mỹ Thạnh, Xã Hòa Định, Huyện Chợ Gạo, Tiền Giang", "098", "5505"),
            ("Sóc Trăng", "Ấp Phú Hữu, Xã Phú Tâm, Huyện Châu Thành, Sóc Trăng", "090", "1106"),
            ("Long An", "Ấp 2, Xã Tân Thành, Huyện Thủ Thừa, Long An", "091", "2207"),
            ("Kiên Giang", "Ấp Tân Điền, Xã Giục Tượng, Huyện Châu Thành, Kiên Giang", "093", "3308"),
            ("Cà Mau", "Ấp Kinh Hòn, Xã Khánh Bình Tây, Huyện Trần Văn Thời, Cà Mau", "097", "4409"),
            ("Vĩnh Long", "Ấp Phước Ngươn, Xã Phước Hậu, Huyện Long Hồ, Vĩnh Long", "098", "5510"),
            ("Hậu Giang", "Ấp 5, Xã Vị Tân, TP. Vị Thanh, Hậu Giang", "090", "1111"),
            ("Trà Vinh", "Ấp Chợ, Xã Phương Thạnh, Huyện Càng Long, Trà Vinh", "091", "2212"),
            ("Bến Tre", "Ấp Phú Khương, Xã Phú Túc, Huyện Châu Thành, Bến Tre", "093", "3313"),
            ("Tây Ninh", "Ấp Thanh Thuận, Xã Thanh Điền, Huyện Châu Thành, Tây Ninh", "097", "4414"),
            ("Đồng Nai", "Ấp Gia Yên, Xã Gia Tân 3, Huyện Thống Nhất, Đồng Nai", "098", "5515"),
            ("Bình Dương", "Khu phố 4, Phường Mỹ Phước, TP. Bến Cát, Bình Dương", "090", "1116"),
            ("Đắk Lắk", "Thôn 6, Xã Hòa Thuận, TP. Buôn Ma Thuột, Đắk Lắk", "091", "2217"),
            ("Lâm Đồng", "Thôn Phú Thạnh, Xã Hiệp Thạnh, Huyện Đức Trọng, Lâm Đồng", "093", "3318"),
            ("Gia Lai", "Thôn 3, Xã Ia Tiêm, Huyện Chư Sê, Gia Lai", "097", "4419"),
            ("Bình Thuận", "Thôn Phú Lập, Xã Hàm Phú, Huyện Hàm Thuận Bắc, Bình Thuận", "098", "5520"),
            ("Ninh Thuận", "Thôn Tuấn Tú, Xã An Hải, Huyện Ninh Phước, Ninh Thuận", "090", "1121"),
            ("Khánh Hòa", "Thôn Phú Ân Nam, Xã Diên An, Huyện Diên Khánh, Khánh Hòa", "091", "2222"),
            ("Phú Yên", "Thôn Ngọc Lâm, Xã Hòa Mỹ Đông, Huyện Tây Hòa, Phú Yên", "093", "3323"),
            ("Bình Định", "Thôn An Hòa, Xã Nhơn Khánh, Thị xã An Nhơn, Bình Định", "097", "4424")
        ]

        let assignees = ["cskh-1", "cskh-2", "cskh-3", "cskh-4", "emp-1", "emp-2", "emp-3", "emp-4"]
        let customers: [CustomerSpec] = locationCatalog.enumerated().map { idx, loc in
            // Bản 26: giữ cách chia 6 cửa hàng cũ (số ảo các ca kiểm không đổi); mỗi khách thứ 7 (idx % 7 == 6) về cửa hàng mới Hô hấp 2.
            let pos = (idx % 7 == 6 && idx >= 13) ? posCatalog[6] : posCatalog[idx % 6]
            let staffId = assignees[idx % assignees.count]
            let staffName = staffCatalog.first { $0.id == staffId }?.name ?? "NV905 - Nguyễn Minh Tâm"
            let numStr = String(format: "%02d", idx + 1)
            let dial = "\(loc.prefix)000\(loc.tail)"
            let masked = "\(loc.prefix)•••\(loc.tail)"
            let daysNote = [0, 1, 3, 8, 22, 0, 5, 25, 2, 11, 27, 0][idx % 12]
            let tagGroup = idx % 3 == 0 ? ["CB2 (Bencid + Glucan)", "Khách thân thiết"] : (idx % 3 == 1 ? ["Gentadox", "Ao nuôi lớn"] : ["Bio Nano Shield", "Tái mua"])
            return CustomerSpec(
                ref: "ref_demo_\(numStr)",
                posId: pos.id,
                posName: pos.name,
                name: "Khách Mẫu \(loc.prov) \(numStr)",
                province: loc.prov,
                address: loc.addr,
                dialPhone: dial,
                maskedPhone: masked,
                assignedSellerId: staffId,
                assignedName: staffName,
                customerSince: "2026-06-\(String(format: "%02d", (idx % 25) + 1))",
                daysSinceNote: daysNote,
                tags: tagGroup
            )
        }

        let productsByPos: [String: [(name: String, price: Double, group: String)]] = [
            "sieu-vo-gao": [
                ("Combo Siêu Vô Gạo Đậm Đặc 500ml", 380_000, "CB2 (Bencid + Glucan)"),
                ("Siêu Vô Gạo Can 2L Chuyên Đại Lý", 820_000, "CB2 (Bencid + Glucan)")
            ],
            "mgt-apex": [
                ("Dinh Dưỡng MGT APEX Tăng Trưởng 1L", 460_000, "CB2 (Bencid + Glucan)"),
                ("Bộ MGT APEX Dưỡng Bông Cao Cấp", 540_000, "CB2 (Bencid + Glucan)")
            ],
            "thuy-san": [
                ("Gentadox Thủy Sản Đặc Trị 500g", 670_000, "Gentadox"),
                ("Khoáng Tạt Ao Tôm Megatech 5kg", 490_000, "Gentadox")
            ],
            "bio-nano": [
                ("Chế Phẩm Sinh Học Bio Nano X2", 480_000, "Bio Nano Shield"),
                ("Bio Nano Phục Hồi Đất Phèn 1L", 620_000, "Bio Nano Shield")
            ],
            "megaroot": [
                ("Kích Rễ Megaroot Hữu Cơ Sinh Học 1L", 410_000, "CB2 (Bencid + Glucan)"),
                ("Bộ Đôi Megaroot & Vi Lượng Chelate", 590_000, "CB2 (Bencid + Glucan)")
            ],
            "ho-hap-combo-2": [
                ("Combo Hô Hấp Flo + Brom 1L", 520_000, "Hô hấp (Flo + Brom)"),
                ("Combo 2 Bencid + Glucan 500ml", 450_000, "CB2 (Bencid + Glucan)")
            ],
            "oxytetra": [
                ("Oxytetra Phòng Trị Khuẩn Thủy Sản 250g", 340_000, "Gentadox"),
                ("Oxytetra Đặc Hiệu Đậm Đặc 500g", 610_000, "Gentadox")
            ]
        ]

        // Phân bổ hãng ĐVVC khác nhau rõ rệt (VTP > SPX > J&T > GHN > GHTK > Khác) để S9.2 & S9.3 không bao giờ trùng số.
        let carrierPool: [(key: String, full: String, prefix: String)] = [
            ("VTP", "Viettel Post", "VT984"),
            ("VTP", "Viettel Post", "VT985"),
            ("VTP", "Viettel Post", "VT986"),
            ("VTP", "Viettel Post", "VT987"),
            ("SPX", "SPX Express", "SPXVN048"),
            ("SPX", "SPX Express", "SPXVN049"),
            ("SPX", "SPX Express", "SPXVN050"),
            ("J&T", "J&T Express", "JT8401"),
            ("J&T", "J&T Express", "JT8402"),
            ("GHN", "Giao Hàng Nhanh", "GHN554"),
            ("GHN", "Giao Hàng Nhanh", "GHN555"),
            ("GHTK", "Giao Hàng Tiết Kiệm", "GHTK882"),
            ("Khác", "VNPost Bưu điện", "EW928"),
            ("Khác", "EMS Bưu chính", "EM719")
        ]

        // Đủ 11 mã trạng thái đơn Pancake (0, 17, 1, 8, 2, 3, 16, 4, 15, 5, 6)
        let statusCycle: [(code: Int, name: String, sub: String?)] = [
            (3, "Đã nhận", "Giao thành công"),
            (16, "Đã thu tiền", "Đã đối soát COD"),
            (2, "Đang giao", "Bưu tá đang phát"),
            (3, "Đã nhận", "Khách đã nhận hàng"),
            (1, "Đã xác nhận", "Chờ đóng gói"),
            (8, "Đang đóng hàng", "Đã in phiếu kho"),
            (3, "Đã nhận", "Giao thành công"),
            (2, "Đang giao", "Đang trung chuyển"),
            (0, "Mới", nil),
            (4, "Đang hoàn", "Hoàn về kho"),
            (16, "Đã thu tiền", "Đã đối soát COD"),
            (6, "Đã huỷ", "Khách đổi lịch lấy"),
            (15, "Hoàn một phần", "Nhận 1 phần đơn"),
            (5, "Đã hoàn", "Đã nhập kho hoàn"),
            (17, "Chờ xác nhận", nil),
            (3, "Đã nhận", "Giao thành công")
        ]

        let saleIds = ["emp-1", "emp-2", "emp-3", "emp-4"]
        let cskhIds = ["cskh-1", "cskh-2", "cskh-3", "cskh-4"]
        let mktIds = ["mkt-1", "mkt-2", "mkt-3", "mkt-4"]
        let vdIds = ["vd-1", "vd-2", "vd-3"]

        var vnCal = Calendar(identifier: .gregorian)
        vnCal.timeZone = VNDate.tz
        let nowComps = vnCal.dateComponents([.day, .hour, .minute], from: now)
        let curDayOfMonth = nowComps.day ?? 18
        let curHourVN = nowComps.hour ?? 10
        let curMinVN = nowComps.minute ?? 30
        let curTotalMin = curHourVN * 60 + curMinVN
        // Q4 (17/12/2026): Trần phút trong ngày cho mọi đơn và cuộc gọi của HÔM NAY — tuyệt đối không sinh giờ tương lai vượt quá giờ hiện tại!
        let maxTodayTotalMin = Swift.max(5, curTotalMin - 3)
        let fmtHHMM = { (totalMin: Int) -> String in
            let clamped = Swift.max(0, Swift.min(23 * 60 + 59, totalMin))
            return String(format: "%02d:%02d:00+07:00", clamped / 60, clamped % 60)
        }
        // Lần 7 B5: Giờ đồng bộ Pancake của số ảo luôn <= giờ máy hiện tại (trước giờ phiên 2 phút), tuyệt đối không rơi vào giờ tương lai như 12:22 khi máy mới 10:50.
        let syncMin = Swift.max(1, curTotalMin - 2)
        let syncedAtIso = "\(today)T\(fmtHHMM(syncMin))"
        let earlierSeenIso = "\(today)T\(fmtHHMM(Swift.max(1, syncMin - 12)))"
        let morningLoginIso = "\(today)T\(fmtHHMM(Swift.min(8 * 60, Swift.max(1, syncMin - 35))))"
        let untilHHMM = String(format: "%02d:%02d", syncMin / 60, syncMin % 60)
        let todayCallCount = 12
        let earliestCallMin = Swift.min(8 * 60 + 5, Swift.max(1, maxTodayTotalMin - 18))

        // 60 đơn hàng: 17 hôm nay (gồm đơn tái mua #MT90126 của Vĩnh Long 10 khớp cuộc gọi chốt đơn hôm nay — B3), 9 hôm qua, 22 đơn rải 2..12 ngày trước, 12 đơn kỳ liền trước ở cuối tháng trước (#4).
        // Bản 34 (01/01/2027): số "Tháng này" (start = ngày 01, end = hôm nay) phải giữ nguyên mọi ngày trong tháng.
        // Trước đây đơn 2..11 ngày trước và cuộc gọi 2..9 ngày trước rơi sang tháng trước khi hôm nay là ngày 1–10, nên tổng tháng tụt.
        // Từ ngày 2: dồn các ngày đó về ngày 01 của tháng (không bao giờ dồn vào hôm nay, để số hôm nay không đổi).
        // Ngày 01: tháng chỉ có hôm nay, không thể vừa giữ số hôm nay vừa giữ số tháng; giữ nguyên như cũ.
        let oldestInMonthOffset = -(curDayOfMonth - 1)
        let foldIntoMonth = { (offset: Int) -> Int in
            curDayOfMonth >= 2 ? Swift.max(offset, oldestInMonthOffset) : offset
        }
        // Đơn kỳ trước bắt đầu từ ngày cuối tháng trước (ngày 01 giữ -13 như cũ).
        let prevMonthEndOffset = curDayOfMonth >= 2 ? -curDayOfMonth : -13
        // Bản 35 (02/01/2027): kỳ liền trước của "Tháng này" chỉ dài bằng số ngày đã qua của tháng (ngày 2 = 2 ngày cuối tháng trước).
        // 12 đơn kỳ trước rải 12 ngày thì ngày 2–11 phần lớn rơi ra ngoài kỳ đó (L6_4_MONTH_PREV_NOT_TINY trượt).
        // Từ ngày 2: dồn 12 đơn vào đúng curDayOfMonth ngày cuối tháng trước; từ ngày 12 trở đi giống hệt cũ. Vẫn nằm trọn trong tháng trước.
        let prevWindow = curDayOfMonth >= 2 ? Swift.min(12, curDayOfMonth) : 12
        var orders: [OrderSpec] = []
        for idx in 0..<60 {
            let dayOffset: Int = {
                if idx < 16 || idx == 25 { return 0 }
                if idx < 26 { return -1 }
                if idx < 48 { return foldIntoMonth(-2 - ((idx - 26) % 10)) }
                return prevMonthEndOffset - ((idx - 48) % prevWindow)
            }()
            let orderDate = VNDate.add(dayOffset, to: now)
            let dayStr = VNDate.string(orderDate)
            let cust = customers[(idx * 5 + idx / 6) % customers.count]
            // Lần 7 B3: Khớp lịch sử mua của Khách Mẫu Vĩnh Long 10 (idx = 53, 39, 25) với cuộc gọi hôm nay "khách chốt đơn tái mua" của NV906 (2 đơn trước đã giao thành công + 1 đơn tái mua chốt hôm nay -> "Đã mua hàng · 2 lần mua", Đơn tạo / chốt 3 / 3, Mua thành công 2). Đồng thời Long An 07 (idx = 57) có 1 đơn đã giao khớp ghi chú hài lòng.
            let st: (code: Int, name: String, sub: String?) = {
                switch idx {
                case 53: return (16, "Đã thu tiền", "Đã đối soát COD")
                case 39, 57: return (3, "Đã nhận", "Giao thành công")
                case 25: return (1, "Đã xác nhận", "Chờ đóng gói")
                default: return statusCycle[idx % statusCycle.count]
                }
            }()

            let isCskhOrder = (idx == 25) ? true : (idx % 3 == 1)
            let sellerId = (idx == 25) ? "cskh-2" : (isCskhOrder ? cskhIds[(idx / 3) % cskhIds.count] : saleIds[idx % saleIds.count])
            let sellerSpec = staffCatalog.first { $0.id == sellerId }!

            let isFromMkt = (idx == 25) ? false : (!isCskhOrder || (idx % 6 == 1))
            let mktSpec: StaffSpec? = isFromMkt ? staffCatalog.first { $0.id == mktIds[idx % mktIds.count] } : nil
            let closerSpec: StaffSpec? = ([0, 17, 6].contains(st.code)) ? nil : staffCatalog.first { $0.id == vdIds[idx % vdIds.count] }

            let prods = productsByPos[cust.posId] ?? [("Combo Siêu Vô Gạo Đậm Đặc 500ml", 380_000, "CB2 (Bencid + Glucan)")]
            let pMain = prods[idx % prods.count]
            // Lần 6 #4: 12 đơn đại lý kỳ tháng trước (idx >= 48) có quy mô lô hàng tương xứng tháng này (~55 tr vs ~65 tr -> ~+18%, không lệch +2440%).
            let qty = (idx >= 48) ? (10 + (idx % 5)) : (2 + (idx % 4))
            let disc = (idx % 2 == 0) ? 50_000.0 : 0.0
            let items: [ItemSpec] = [
                ItemSpec(name: pMain.name, quantity: qty, price: pMain.price, discount: disc, bonus: false),
                ItemSpec(name: "Gói vi lượng Megatech (Quà tặng)", quantity: 1, price: 0, discount: 0, bonus: true)
            ]

            let createdAt: String
            let firstConfirmedAt: String?
            let firstSentAt: String?
            let deliveredAt: String?
            let returnedAt: String?
            let cancelledAt: String?
            let confirmed = ![0, 17, 6].contains(st.code)
            let respMin = confirmed ? (5 + (idx % 14)) : nil
            let shipped = [2, 3, 16, 4, 15, 5].contains(st.code)

            if dayOffset == 0 {
                let earliestOrdMin = Swift.min(7 * 60 + 20, Swift.max(2, maxTodayTotalMin - 28))
                let latestOrdCreated = Swift.max(earliestOrdMin, maxTodayTotalMin - 22)
                let span = Swift.max(1, latestOrdCreated - earliestOrdMin)
                // Lần 6 #6: Mọi đơn hôm nay của Khách Mẫu Đồng Tháp 01 (idx == 0 và idx == 14) luôn nằm đầu sáng (08:00 / 08:10, trước mọi tin gắn thẻ khách/đơn trong DemoChat).
                let createdMin: Int
                if cust.ref == "ref_demo_01" {
                    let targetMorning = (idx == 0) ? (8 * 60) : (8 * 60 + 10)
                    let safeBeforeCards = Swift.max(2, curTotalMin - ((idx == 0) ? 36 : 28))
                    createdMin = Swift.min(targetMorning, safeBeforeCards)
                } else if idx == 25 {
                    // B3: Đơn tái mua #MT90126 của Vĩnh Long 10 tạo ngay sau cuộc gọi chốt đơn hôm nay (idx == 9) của NV906 và luôn <= maxTodayTotalMin.
                    let callSpan = Swift.max(0, maxTodayTotalMin - earliestCallMin)
                    let call9Min = earliestCallMin + ((callSpan * 9) / Swift.max(1, todayCallCount - 1))
                    createdMin = Swift.min(maxTodayTotalMin, call9Min + 1)
                } else {
                    createdMin = earliestOrdMin + ((idx * span) / 15)
                }
                createdAt = "\(dayStr)T\(fmtHHMM(createdMin))"
                let confirmCap = (idx == 25) ? maxTodayTotalMin : Swift.max(createdMin, maxTodayTotalMin - 14)
                firstConfirmedAt = confirmed ? "\(dayStr)T\(fmtHHMM(Swift.min(confirmCap, createdMin + (idx == 25 ? 1 : 5))))" : nil
                firstSentAt = shipped ? "\(dayStr)T\(fmtHHMM(Swift.min(maxTodayTotalMin - 7, createdMin + 12)))" : nil
                deliveredAt = [3, 16].contains(st.code) ? "\(dayStr)T\(fmtHHMM(Swift.min(maxTodayTotalMin - 1, createdMin + 19)))" : nil
                returnedAt = [4, 15, 5].contains(st.code) ? "\(dayStr)T\(fmtHHMM(Swift.min(maxTodayTotalMin - 1, createdMin + 20)))" : nil
                cancelledAt = st.code == 6 ? "\(dayStr)T\(fmtHHMM(Swift.min(maxTodayTotalMin - 1, createdMin + 10)))" : nil
            } else {
                let hour = 8 + (idx % 11)
                let minute = 10 + ((idx * 7) % 42)
                createdAt = String(format: "%@T%02d:%02d:00+07:00", dayStr, hour, minute)
                firstConfirmedAt = confirmed ? String(format: "%@T%02d:%02d:00+07:00", dayStr, hour, minute + 6) : nil
                firstSentAt = shipped ? String(format: "%@T%02d:15:00+07:00", dayStr, Swift.min(20, hour + 1)) : nil
                deliveredAt = [3, 16].contains(st.code) ? String(format: "%@T%02d:30:00+07:00", dayStr, Swift.min(21, hour + 2)) : nil
                returnedAt = [4, 15, 5].contains(st.code) ? String(format: "%@T%02d:40:00+07:00", dayStr, Swift.min(21, hour + 2)) : nil
                cancelledAt = st.code == 6 ? String(format: "%@T%02d:50:00+07:00", dayStr, hour) : nil
            }

            let carrierInfo = shipped ? carrierPool[idx % carrierPool.count] : nil
            let orderCode = String(format: "MT%05d", 90101 + idx)
            let tracking = carrierInfo.map { "\($0.prefix)\(1020 + idx)" }
            let retReason: String? = [4, 15, 5].contains(st.code)
                ? ["Gọi 3 cuộc khách chưa nghe máy khi bưu tá phát", "Khách đi công tác hẹn giao lại đợt sau", "Khách nhận 1 nửa đơn do đổi diện tích canh tác"][idx % 3]
                : nil

            orders.append(OrderSpec(
                id: "\(cust.posId):\(orderCode)",
                orderId: orderCode,
                posId: cust.posId,
                posName: cust.posName,
                customerRef: cust.ref,
                customerName: cust.name,
                province: cust.province,
                address: cust.address,
                dialPhone: cust.dialPhone,
                maskedPhone: cust.maskedPhone,
                day: dayStr,
                createdAt: createdAt,
                firstConfirmedAt: firstConfirmedAt,
                firstSentAt: firstSentAt,
                deliveredAt: deliveredAt,
                returnedAt: returnedAt,
                cancelledAt: cancelledAt,
                statusCode: st.code,
                statusName: st.name,
                subStatus: st.sub,
                sellerId: sellerSpec.id,
                sellerName: sellerSpec.name,
                team: isCskhOrder ? "cskh" : "sale",
                marketerId: mktSpec?.id,
                marketerName: mktSpec?.name,
                mktTeamName: mktSpec?.hrTeamName,
                closerId: closerSpec?.id,
                closerName: closerSpec?.name,
                source: isFromMkt ? ["Facebook Ads", "Zalo OA", "TikTok Lead"][idx % 3] : "Khách cũ tái mua",
                isFromMkt: isFromMkt,
                carrierKey: carrierInfo?.key,
                carrierName: carrierInfo?.full,
                trackingCode: tracking,
                returnedReason: retReason,
                responseMinutes: respMin,
                shippingFee: (idx % 4 == 0) ? 25_000 : 0,
                productGroup: pMain.group,
                items: items
            ))
        }

        // Q4 + Q8 #6 (17/12/2026): 36 cuộc gọi CSKH — HÔM NAY (12 cuộc) chỉ nằm từ đầu ca tới `<= giờ hiện tại - 3 phút` (0 cuộc giờ tương lai!),
        // và mỗi mẫu cuộc gọi gắn cố định `(outcome, answered, note)` cùng 1 phần tử để thẻ kết quả ("Nghe máy" / "Máy bận" / "Hẹn gọi lại") luôn khớp 100% nội dung ghi chú!
        let callHoursYesterday = [8, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 20, 21]
        let callTemplates: [(outcome: String, answered: Bool, note: String)] = [
            ("nghe", true, "Đã hướng dẫn liều pha vụ Đông Xuân, khách hài lòng kết quả"),
            ("hen_goi_lai", true, "Khách hẹn chiều báo số lượng lấy thêm 4 chai"),
            ("nghe", true, "Kiểm tra sau 10 ngày sử dụng, cây ra rễ khỏe"),
            ("chot_don", true, "Gọi nhắc lịch bón thúc đợt 2, khách chốt đơn tái mua"),
            ("may_ban", false, "Máy bận, đã nhắn Zalo gửi bảng hướng dẫn kỹ thuật"),
            ("hen_goi_lai", true, "Tư vấn kết hợp thêm vi lượng dưỡng bông, hẹn gọi lại")
        ]
        // Lần 7 B7 + Lần 8 G3.1 & G3.2:
        // - G3.1: 4 giờ hẹn gọi lại trong Demo luôn nằm ở TƯƠNG LAI so với đồng hồ thực của máy (`Date.now`), rải 4 khung giờ khác nhau tăng dần.
        // - G3.2: Chỉ các cuộc gọi hôm nay nằm trong danh sách Hẹn gọi lại mới mang trạng thái chờ `hen_goi_lai`; các cuộc từ hôm qua trở về trước đã hoàn tất chăm lại (`nghe`) để không có khách nào hiện thẻ "Hẹn gọi lại" mới trong hồ sơ mà vắng mặt khỏi danh sách Hẹn gọi lại.
        let futureSlots = futureCallbackSlots(today: today, now: .now)
        var cbTodaySlot = 0
        var calls: [CallSpec] = []
        for idx in 0..<36 {
            let dayStr: String
            let hour: Int
            let minute: Int
            if idx < todayCallCount {
                dayStr = today
                let span = Swift.max(0, maxTodayTotalMin - earliestCallMin)
                let totalMin = earliestCallMin + ((span * idx) / Swift.max(1, todayCallCount - 1))
                hour = totalMin / 60
                minute = totalMin % 60
            } else if idx < todayCallCount + callHoursYesterday.count {
                dayStr = yesterday
                hour = callHoursYesterday[idx - todayCallCount]
                minute = 5 + ((idx * 11) % 48)
            } else {
                let olderIdx = idx - (todayCallCount + callHoursYesterday.count)
                dayStr = VNDate.string(VNDate.add(foldIntoMonth(-2 - olderIdx), to: now))
                hour = 9 + ((olderIdx * 2) % 11)
                minute = 8 + ((idx * 11) % 45)
            }
            let staffId = cskhIds[idx % cskhIds.count]
            let staffName = staffCatalog.first { $0.id == staffId }!.name
            let cust = customers[idx % 16]
            let channel = (idx % 3 == 2) ? "zalo" : "sim"
            let rawTpl = callTemplates[idx % callTemplates.count]
            let tpl: (outcome: String, answered: Bool, note: String) = (dayStr != today && rawTpl.outcome == "hen_goi_lai")
                ? ("nghe", true, "Đã gọi lại theo lịch hẹn, hướng dẫn liều pha bổ sung vụ mới")
                : rawTpl
            let outcome = tpl.outcome
            let answered = tpl.answered
            let createdAt = String(format: "%@T%02d:%02d:00+07:00", dayStr, hour, minute)
            let cbTime: String? = {
                guard dayStr == today && outcome == "hen_goi_lai" else { return nil }
                let slotIdx = cbTodaySlot
                cbTodaySlot += 1
                return futureSlots[slotIdx % futureSlots.count]
            }()
            calls.append(CallSpec(
                id: "call-demo-\(idx + 1)",
                authorId: staffId,
                authorName: staffName,
                customerRef: cust.ref,
                customerName: cust.name,
                posId: cust.posId,
                posName: cust.posName,
                maskedPhone: cust.maskedPhone,
                day: dayStr,
                hour: hour,
                createdAt: createdAt,
                channel: channel,
                outcome: outcome,
                answered: answered,
                message: tpl.note,
                callbackHHMM: cbTime
            ))
        }

        // Lần 6 #7: Tính "ngày chưa chăm" (`daysSinceNote`) của từng khách trực tiếp từ ngày cuộc gọi gần nhất trong `calls` (gồm cả cuộc vừa ghi trên máy), không giữ số tĩnh lệch thực tế (ví dụ Vĩnh Long 10 có cuộc gọi hôm nay -> 0 ngày).
        let localDeviceCalls = CallDraftStore.load()
        let todayStartDate = VNDate.date(today) ?? now
        let syncedCustomers: [CustomerSpec] = customers.map { c in
            let worldLatestDay = calls.filter { $0.customerRef == c.ref }.map(\.day).max()
            let localLatestDay = localDeviceCalls
                .filter { LocalCallLedger.matchesCustomer($0, customerRef: c.ref, posId: c.posId, maskedPhone: c.maskedPhone) }
                .map { VNDate.string($0.createdAt) }
                .max()
            let latestCallDay: String? = {
                switch (worldLatestDay, localLatestDay) {
                case let (a?, b?): return max(a, b)
                case let (a?, nil): return a
                case let (nil, b?): return b
                case (nil, nil): return nil
                }
            }()
            let computedDays: Int
            if let latestCallDay, let callDate = VNDate.date(latestCallDay) {
                computedDays = Swift.max(0, Int((todayStartDate.timeIntervalSince(callDate) / 86400).rounded()))
            } else {
                computedDays = c.daysSinceNote
            }
            return CustomerSpec(
                ref: c.ref,
                posId: c.posId,
                posName: c.posName,
                name: c.name,
                province: c.province,
                address: c.address,
                dialPhone: c.dialPhone,
                maskedPhone: c.maskedPhone,
                assignedSellerId: c.assignedSellerId,
                assignedName: c.assignedName,
                customerSince: c.customerSince,
                daysSinceNote: computedDays,
                tags: c.tags
            )
        }

        return World(
            anchorNow: now,
            today: today,
            yesterday: yesterday,
            ym: ym,
            monthStart: monthStart,
            syncedAt: syncedAtIso,
            earlierSeenAt: earlierSeenIso,
            morningLoginAt: morningLoginIso,
            untilHHMM: untilHHMM,
            posList: posCatalog,
            staffList: staffCatalog,
            customers: syncedCustomers,
            orders: orders,
            calls: calls
        )
    }

    // MARK: - Helpers lọc & chuẩn hoá chuỗi

    /// "Cần note" ảo (như web lib/reports/can-note.ts, 01/01/2027): chưa note hoặc quá 20 ngày, và từng mua kháng sinh
    /// (thẻ ảo Gentadox / Bio Nano Shield). Huy hiệu, summary.can, can từng người và canNote=1 cùng dùng hàm này.
    static func demoCanNote(daysSinceNote: Int, tags: [String]) -> Bool {
        daysSinceNote >= 20 && tags.contains { $0 == "Gentadox" || $0 == "Bio Nano Shield" }
    }
    private static func demoCanNote(_ c: CustomerSpec) -> Bool { demoCanNote(daysSinceNote: c.daysSinceNote, tags: c.tags) }

    private static func fold(_ s: String) -> String {
        s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "vi_VN"))
            .replacingOccurrences(of: "đ", with: "d")
            .replacingOccurrences(of: "Đ", with: "d")
            .lowercased()
    }

    /// `luc` ảo của Vận đơn: có `moi=1` thì là bây giờ; MEGATECH_LUC_CU=1 thì cũ 15 phút (thử màu cảnh báo); còn lại cũ 3 phút.
    private static func demoLuc(_ q: [String: String]) -> String {
        let f = ISO8601DateFormatter()
        if q["moi"] == "1" { return f.string(from: .now) }
        let cu = ProcessInfo.processInfo.environment["MEGATECH_LUC_CU"] == "1"
        return f.string(from: Date.now.addingTimeInterval(cu ? -900 : -180))
    }

    private static func parsePosIds(_ q: [String: String]) -> [String] {
        (q["posIds"] ?? "").split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    }

    private static func filterOrders(_ orders: [OrderSpec], posIds: [String], start: String?, end: String?, team: String = "all") -> [OrderSpec] {
        let s = (start ?? "").trimmingCharacters(in: .whitespaces)
        let e = (end ?? "").trimmingCharacters(in: .whitespaces)
        return orders.filter { o in
            if !posIds.isEmpty && !posIds.contains(o.posId) { return false }
            if !s.isEmpty && o.day < s { return false }
            if !e.isEmpty && o.day > e { return false }
            if team == "sale" && o.team != "sale" { return false }
            if team == "cskh" && o.team != "cskh" { return false }
            return true
        }
    }

    private static func filterCalls(_ calls: [CallSpec], posIds: [String], start: String?, end: String?) -> [CallSpec] {
        let s = (start ?? "").trimmingCharacters(in: .whitespaces)
        let e = (end ?? "").trimmingCharacters(in: .whitespaces)
        return calls.filter { c in
            if !posIds.isEmpty && !posIds.contains(c.posId) { return false }
            if !s.isEmpty && c.day < s { return false }
            if !e.isEmpty && c.day > e { return false }
            return true
        }
    }

    private static func previousRange(start: String, end: String) -> (String, String) {
        guard let sDate = VNDate.date(start), let eDate = VNDate.date(end) else { return (start, end) }
        let days = max(1, Int((eDate.timeIntervalSince(sDate) / 86400).rounded()) + 1)
        let prevEnd = VNDate.add(-1, to: sDate)
        let prevStart = VNDate.add(-(days - 1), to: prevEnd)
        return (VNDate.string(prevStart), VNDate.string(prevEnd))
    }

    /// G3.1 (Lần 8 — 18/12/2026): Sinh 4 khung giờ hẹn gọi lại khác nhau, xếp tăng dần và LUÔN ở tương lai so với đồng hồ máy `now`.
    /// - Trước ~22:50: trả 4 mốc `"HH:mm"` còn lại trong ngày hôm nay (cách `now` ít nhất 15 phút).
    /// - Khuya muộn sau ~22:50 (không đủ 4 mốc trước 23:59): chuyển các mốc vượt nửa đêm sang sáng hôm sau dạng ISO-8601 (`yyyy-MM-ddTHH:mm:00+07:00`) để `Fmt.time` hiển thị kèm ngày.
    static func futureCallbackSlots(today: String, now: Date) -> [String] {
        let parts = Fmt.hm(now).split(separator: ":").compactMap { Int($0) }
        let nowMin = (parts.count == 2) ? (parts[0] * 60 + parts[1]) : (14 * 60)
        let firstMin = ((nowMin + 19) / 5) * 5
        if firstMin + 135 <= 23 * 60 + 50 {
            return [0, 45, 90, 135].map { off in
                let m = firstMin + off
                return String(format: "%02d:%02d", m / 60, m % 60)
            }
        }
        if firstMin + 45 <= 23 * 60 + 55 {
            let step = Swift.max(15, ((23 * 60 + 55 - firstMin) / 3 / 5) * 5)
            return (0..<4).map { idx in
                let m = Swift.min(23 * 60 + 55 - (3 - idx) * 5, firstMin + idx * step)
                return String(format: "%02d:%02d", m / 60, m % 60)
            }
        }
        let tomorrow = VNDate.string(VNDate.add(1, to: VNDate.date(today) ?? now))
        return [8 * 60 + 30, 9 * 60 + 15, 10 * 60, 10 * 60 + 45].map { m in
            String(format: "%@T%02d:%02d:00+07:00", tomorrow, m / 60, m % 60)
        }
    }

    /// Đổi chuỗi `callbackAt` (`"HH:mm"` trong ngày `today` hoặc ISO-8601 đầy đủ) sang `Date` thật để so sánh & sắp xếp.
    static func resolveCallbackDate(_ callbackAt: String, today: String) -> Date? {
        let trimmed = callbackAt.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.count == 5, trimmed.contains(":") {
            return Fmt.parseISOFlex("\(today)T\(trimmed):00+07:00")
        }
        return Fmt.parseISOFlex(trimmed)
    }

    private static func daysBetween(start: String, end: String) -> [String] {
        guard let sDate = VNDate.date(start), let eDate = VNDate.date(end), sDate <= eDate else { return [end] }
        let count = min(400, max(1, Int((eDate.timeIntervalSince(sDate) / 86400).rounded()) + 1))
        return (0..<count).map { VNDate.string(VNDate.add($0, to: sDate)) }
    }

    private static func orderRowJSON(_ o: OrderSpec) -> [String: Any] {
        var row: [String: Any] = [
            "id": o.id,
            "orderId": o.orderId,
            "posId": o.posId,
            "posName": o.posName,
            "phone": o.maskedPhone,
            "maskedPhone": o.maskedPhone,
            "customer": o.customerName,
            "createdAt": o.createdAt,
            "statusCode": o.statusCode,
            "statusName": o.statusName,
            "sellerName": o.sellerName,
            "primaryProduct": o.primaryProduct,
            "currentTotal": o.gross,
            "discount": o.discount,
            "shippingFee": o.shippingFee,
            "net": o.net,
            "source": o.source
        ]
        if let m = o.marketerName { row["marketerName"] = m }
        if let c = o.closerName { row["closerName"] = c }
        if let fc = o.firstConfirmedAt { row["firstConfirmedAt"] = fc }
        if let fs = o.firstSentAt { row["firstSentAt"] = fs }
        if let dl = o.deliveredAt { row["deliveredAt"] = dl }
        if let rt = o.returnedAt { row["returnedAt"] = rt }
        if let rr = o.returnedReason { row["returnedReason"] = rr }
        if let rm = o.responseMinutes { row["responseMinutes"] = rm }
        if let cn = o.carrierName { row["carrierName"] = cn; row["carrier"] = cn }
        if let tc = o.trackingCode { row["trackingCode"] = tc }
        return row
    }

    // MARK: - Bộ dựng phản hồi thống nhất từ DemoWorld

    private static func buildPayload(path: String, method: String, q: [String: String], body: [String: Any]) -> (Any, Int) {
        let w = buildWorld()
        let posIds = parsePosIds(q)
        let activePosList = posIds.isEmpty ? w.posList : w.posList.filter { posIds.contains($0.id) }
        let start = (q["start"]?.isEmpty == false) ? q["start"]! : w.today
        let end = (q["end"]?.isEmpty == false) ? q["end"]! : w.today

        switch path {
        // 1. S11.5: Đồng nhất tuyệt đối 1 danh tính tài khoản Demo giữa `/api/auth/me` và `/api/app/ca-nhan`
        case "/api/auth/me":
            // Quyền xem theo vai trò (28/12): MEGATECH_PHAM_VI=nv-sale|nv-cskh|nv-mkt|lead-sale|chua-cap để chụp màn từng vai trò (số ảo).
            if let pv = phamViDemo {
                return (["userId": "pv-demo", "email": "pv-demo@megatech.test", "displayName": pv["ten"] as? String ?? "NV Mẫu",
                         "role": "staff", "views": [String](), "posIds": [String](), "mfaEnabled": true, "hasPassword": true,
                         "phamVi": pv["phamVi"] ?? NSNull()] as [String: Any], 200)
            }
            // Build 21 (T7): tài khoản ảo CSKH / MKT / Vận đơn để chụp thanh dưới theo quyền từng bộ phận (chỉ bản Demo).
            let demoRoles: [String: (String, String, String, String, [String])] = [
                "cskh": ("cskh-1", "NV905 - Nguyễn Minh Tâm", "cskh", "Nhân viên CSKH", ["cskh-overview", "calls", "care", "repurchase", "dormant", "customers", "security", "metrics"]),
                "mkt": ("mkt-demo-1", "NV177 - Nhân viên MKT Mẫu", "mkt", "Nhân viên Marketing", ["mkt-roas", "marketing", "security", "metrics"]),
                "vandon": ("vandon-demo-1", "NV930 - Nhân viên Vận đơn Mẫu", "vandon", "Nhân viên Vận đơn", ["van-don", "pipeline", "security", "metrics"]),
            ]
            if let role = ProcessInfo.processInfo.environment["MEGATECH_ROLE"], let d = demoRoles[role] {
                return ([
                    "userId": d.0, "email": "\(d.0)@megatech.test", "displayName": d.1, "role": "staff", "team": d.2, "title": d.3,
                    "views": d.4, "posIds": [], "mfaEnabled": true, "hasPassword": true
                ], 200)
            }
            if ProcessInfo.processInfo.environment["MEGATECH_ROLE"] == "sale" {
                return ([
                    "userId": "emp-1",
                    "email": "thao.nv901@megatech.test",
                    "displayName": "NV901 - NV Mẫu 1",
                    "role": "staff",
                    "team": "sale",
                    "title": "Nhân viên Kinh doanh (Sale)",
                    "views": ["overview", "pipeline", "compare", "batches", "shift", "van-don", "security", "metrics"],
                    "posIds": ["sieu-vo-gao", "mgt-apex"],
                    "mfaEnabled": true,
                    "hasPassword": true
                ], 200)
            }
            return ([
                "userId": "owner-demo",
                "email": "demo@megatech.test",
                "displayName": "Nguyễn Minh Mẫu · NV100",
                "role": "owner",
                "title": "Chủ hệ thống · Điều hành",
                "views": ["overview", "pipeline", "compare", "batches", "shift", "cskh-overview", "calls", "care", "repurchase", "dormant", "cskh-kpi", "sale-kpi", "mkt-roas", "van-don", "people", "recruit", "customers", "monthly", "custom", "raw-orders", "config", "audit", "security", "metrics"],
                "posIds": [],
                "mfaEnabled": true,
                "hasPassword": true
            ], 200)

        // Quyền xem theo vai trò (28/12, số ảo): khối số tháng của tôi và Top 1-2-3.
        case "/api/app/ca-nhan" where method == "GET" && q["so"] == "1":
            let th = q["thang"] ?? String(w.today.prefix(7))
            let bpDemo = ((phamViDemo?["phamVi"] as? [String: Any])?["boPhan"] as? String) ?? "sale"
            if bpDemo == "cskh" {
                return (["userId": "demo", "soThang": ["boPhan": "cskh", "thang": th, "start": th + "-01", "end": w.today,
                    "kpi": ["mucTieu": 15_000_000, "denNay": 13_500_000, "phanTram": 65], "doanhThu": 9_800_000, "donChot": 27, "giaTriDon": 363_000,
                    "donHoan": 1, "tiLeHoan": 3.7, "donHuy": 0, "tiLeHuy": 0, "cuocGoi": 46, "khongNgheMay": 8, "ghiChu": 38,
                    "khachDangCam": 120, "khachChuaGhiChu": 7, "khachQua20Ngay": 2, "khachCanGoiLai": 9] as [String: Any]] as [String: Any], 200)
            }
            if bpDemo == "mkt" {
                return (["userId": "demo", "soThang": ["boPhan": "mkt", "thang": th, "start": th + "-01", "end": w.today,
                    "kpi": ["mucTieu": 30_000_000, "denNay": 27_000_000, "phanTram": 72], "dtNew": 21_500_000, "donNew": 74, "soVe": 212,
                    "chiPhi": 6_200_000, "roas": 3.5, "chiPhiMoiSo": 29_000, "donMkt": 74, "donCskhChot": 21,
                    "tiLeCskhChotDon": 28.4, "tiLeCskhChotDoanhThu": 30.1] as [String: Any]] as [String: Any], 200)
            }
            guard th.count == 7, th.dropFirst(4).hasPrefix("-") else { return (["error": "Tháng không hợp lệ."], 400) }
            return (["userId": "demo", "soThang": [
                "boPhan": "sale", "thang": th, "start": th + "-01", "end": w.today,
                "cach": ["doanhThu": "Doanh thu đơn chốt theo ngày tạo đơn, chỉ đơn của bạn.", "tiLeChot": "Đơn chốt chia số được chia."],
                "kpi": ["mucTieu": 18_000_000, "denNay": 16_200_000, "phanTram": 69],
                "doanhThu": 12_400_000, "donChot": 31, "giaTriDon": 400_000, "soDuocChia": 84, "tiLeChot": 36.9, "kpiTiLeChot": 40,
                "donHoan": 2, "tiLeHoan": 6.5, "donHuy": 1, "tiLeHuy": 3.2
            ] as [String: Any]] as [String: Any], 200)
        case "/api/top":
            let bp = q["boPhan"] ?? ""
            guard ["sale", "cskh", "mkt"].contains(bp) else { return (["error": "Bộ phận không hợp lệ."], 400) }
            // Số ảo theo bộ phận, khớp thẻ xanh "Của tôi" của bản Demo (Sale 12,4 tr hạng 5; CSKH 9,8 tr hạng 5; MKT 21,5 tr hạng 3).
            let (ten, so, toi, tong): ([String], [Double], Int, Int) = switch bp {
            case "mkt": (["MKT Mẫu 2", "MKT Mẫu 5", "MKT Mẫu 1", "MKT Mẫu 4", "MKT Mẫu 3"], [34_000_000, 27_300_000, 21_500_000, 18_900_000, 15_200_000], 2, 9)
            case "cskh": (["CSKH Mẫu 4", "CSKH Mẫu 8", "CSKH Mẫu 2", "CSKH Mẫu 6", "CSKH Mẫu 1"], [14_600_000, 12_900_000, 11_000_000, 10_200_000, 9_800_000], 4, 14)
            default: (["NV Mẫu 7", "NV Mẫu 3", "NV Mẫu 9", "NV Mẫu 2", "NV Mẫu 1"], [19_200_000, 17_800_000, 16_100_000, 14_000_000, 12_400_000], 4, 18)
            }
            let dong: [[String: Any]] = zip(ten, so).enumerated().map { i, p in
                ["hang": i + 1, "ten": p.0, "minh": i == toi, "so": ["doanhThu": p.1, "don": Double(40 - i * 3)]]
            }
            if ((phamViDemo?["phamVi"] as? [String: Any])?["xem"] as? String) == "team" {
                return (["boPhan": bp, "caBang": true, "chiSo": "doanhThu", "ten": "Doanh thu", "donVi": "tien", "start": start, "end": end,
                         "dong": dong, "minh": dong[toi], "soNguoi": 5] as [String: Any], 200)
            }
            return (["boPhan": bp, "caBang": false, "chiSo": "doanhThu", "ten": bp == "mkt" ? "DT New" : "Doanh thu", "donVi": "tien",
                     "cach": bp == "mkt" ? "Xếp theo DT New trong kỳ (số ảo)." : "Xếp theo doanh thu đơn chốt trong kỳ (số ảo).", "toiThieu": 0,
                     "start": start, "end": end, "dong": Array(dong.prefix(3)), "minh": dong[toi], "soNguoi": tong] as [String: Any], 200)

        case "/api/app/ca-nhan":
            lock.lock()
            if method == "POST" {
                let action = body["action"] as? String ?? ""
                if action == "avatar" {
                    _avatarDataUrl = body["avatarDataUrl"] as? String
                } else if action == "request_contact_change" {
                    let p = (body["phone"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
                    let e = (body["email"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
                    if let p, !p.isEmpty { _pendingPhone = Fmt.maskedPhone(p) }
                    if let e, !e.isEmpty { _pendingEmail = Fmt.maskedEmail(e) }
                    _pendingAt = w.syncedAt
                }
            }
            let av = _avatarDataUrl
            let pPhone = _pendingPhone
            let pEmail = _pendingEmail
            let pAt = _pendingAt
            lock.unlock()

            let isSaleRole = ProcessInfo.processInfo.environment["MEGATECH_ROLE"] == "sale"
            var profile: [String: Any] = isSaleRole ? [
                "userId": "emp-1",
                "immutableName": "NV901 - NV Mẫu 1",
                "displayName": "NV901 - NV Mẫu 1",
                "employeeCode": "NV901",
                "role": "staff",
                "roleLabel": "Nhân viên",
                "department": "Kinh doanh (Sale)",
                "teamName": "Sale Nông Nghiệp 1",
                "mentorName": "NV902 - Trần Thu Khánh",
                "leaderName": "Nguyễn Minh Mẫu · NV100",
                "posNames": ["Siêu Vô Gạo", "MGT APEX"],
                "email": "thao.nv901@megatech.test",
                "phone": "090•••8901",
                "avatarDataUrl": av as Any? ?? NSNull()
            ] : [
                "userId": "owner-demo",
                "immutableName": "Nguyễn Minh Mẫu · NV100",
                "displayName": "Nguyễn Minh Mẫu · NV100",
                "employeeCode": "NV100",
                "role": "owner",
                "roleLabel": "Chủ hệ thống",
                "department": "Ban Giám đốc",
                "teamName": "Điều hành Toàn hệ thống",
                "mentorName": NSNull(),
                "leaderName": NSNull(),
                "posNames": w.posList.map(\.name),
                "email": "demo@megatech.test",
                "phone": "090•••8100",
                "avatarDataUrl": av as Any? ?? NSNull()
            ]
            if pPhone != nil || pEmail != nil {
                profile["pendingRequest"] = [
                    "phone": pPhone as Any? ?? NSNull(),
                    "email": pEmail as Any? ?? NSNull(),
                    "requestedAt": pAt ?? w.syncedAt,
                    "status": "cho_duyet"
                ]
            } else {
                profile["pendingRequest"] = NSNull()
            }
            if method == "POST" {
                return (["ok": true, "message": "Đã lưu cập nhật hồ sơ.", "profile": profile], 200)
            }
            return (profile, 200)

        case "/api/auth/logout":
            exit()
            return (["ok": true], 200)

        case "/api/auth/approvals":
            return (["items": []], 200)

        case "/api/auth/security":
            return ([
                "totpEnabled": true,
                "passkeys": [],
                "devices": [
                    ["id": "dev-1", "created_at": w.morningLoginAt, "last_used_at": w.syncedAt, "user_agent": "MEGATECH-iOS/1.0", "expires_at": "2027-06-01", "current": true]
                ],
                "mfaRequired": true,
                "mfaEnabled": true
            ], 200)

        case "/api/auth/sessions":
            return ([
                "sessions": [
                    ["id": "ses-1", "userId": "owner-demo", "name": "Nguyễn Minh Mẫu · NV100", "email": "demo@megatech.test", "client": "ios", "device": "iPhone · App MEGATECH", "method": "biometric", "methodLabel": "Face ID", "ip": "10.0.0.1", "place": "Máy thử nội bộ", "createdAt": w.morningLoginAt, "lastSeenAt": w.syncedAt, "expiresAt": "2027-01-16", "current": true],
                    ["id": "ses-2", "userId": "owner-demo", "name": "Nguyễn Minh Mẫu · NV100", "email": "demo@megatech.test", "client": "web", "device": "MacBook · Chrome", "method": "qr", "methodLabel": "Quét QR", "ip": "10.0.0.2", "place": "Văn phòng", "createdAt": w.morningLoginAt, "lastSeenAt": w.earlierSeenAt, "expiresAt": "2027-01-16", "current": false]
                ]
            ], 200)

        // 2. S8: Tìm kiếm thống nhất Khách & Đơn (khớp 3 số đầu, 4 số cuối, SĐT che, họ tên không dấu, mã đơn, mã vận đơn, lọc theo posIds)
        case "/api/app/khach-tim":
            let term = fold((q["q"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines))
            let digitsOnly = term.filter(\.isNumber)
            let scopedCustomers = w.customers.filter { posIds.isEmpty || posIds.contains($0.posId) }
            let scopedOrders = w.orders.filter { posIds.isEmpty || posIds.contains($0.posId) }

            let matchedCustomers = scopedCustomers.filter { c in
                guard !term.isEmpty else { return true }
                if !digitsOnly.isEmpty && (c.dialPhone.contains(digitsOnly) || c.maskedPhone.contains(digitsOnly)) {
                    return true
                }
                let hay = fold("\(c.name) \(c.maskedPhone) \(c.dialPhone) \(c.posName) \(c.province)")
                return hay.contains(term)
            }

            let matchedOrders = scopedOrders.filter { o in
                guard !term.isEmpty else { return true }
                if !digitsOnly.isEmpty && (o.dialPhone.contains(digitsOnly) || o.orderId.lowercased().contains(digitsOnly) || (o.trackingCode?.lowercased().contains(digitsOnly) == true)) {
                    return true
                }
                let hay = fold("\(o.orderId) \(o.customerName) \(o.maskedPhone) \(o.dialPhone) \(o.primaryProduct) \(o.trackingCode ?? "") \(o.carrierName ?? "") \(o.posName)")
                return hay.contains(term)
            }

            // Đảm bảo khách của đơn khớp cũng xuất hiện trong danh sách gợi ý khách (để QuickCallLogSheet bấm chọn được ngay)
            var seenRefs = Set<String>()
            var customerJSONs: [[String: Any]] = []
            let combinedCustomers = matchedCustomers + matchedOrders.compactMap { ord in scopedCustomers.first { $0.ref == ord.customerRef } }
            for c in combinedCustomers where seenRefs.insert(c.ref).inserted {
                let m = customerMetrics(for: c.ref, in: w)
                customerJSONs.append([
                    "ref": c.ref,
                    "posId": c.posId,
                    "posName": c.posName,
                    "name": c.name,
                    "maskedPhone": c.maskedPhone,
                    "assignedName": c.assignedName,
                    "orderCount": m.createdCount,
                    "totalNet": m.deliveredNet,
                    "lastOrderId": m.lastOrder?.orderId as Any? ?? NSNull(),
                    "lastOrderAt": m.lastOrder?.createdAt as Any? ?? NSNull(),
                    "lastOrderNet": m.lastOrder?.net as Any? ?? NSNull()
                ])
            }

            let orderJSONs: [[String: Any]] = matchedOrders.prefix(15).map { o in
                [
                    "id": o.id,
                    "orderId": o.orderId,
                    "posId": o.posId,
                    "posName": o.posName,
                    "statusCode": o.statusCode,
                    "statusName": o.statusName,
                    "net": o.net,
                    "primaryProduct": o.primaryProduct,
                    "sellerName": o.sellerName,
                    "createdAt": o.createdAt,
                    "customerName": o.customerName,
                    "maskedPhone": o.maskedPhone,
                    "carrierName": o.carrierName as Any? ?? NSNull(),
                    "trackingCode": o.trackingCode as Any? ?? NSNull()
                ]
            }
            return (["customers": Array(customerJSONs.prefix(12)), "orders": orderJSONs], 200)

        // 3. Tổng quan & Sections & Pancake-Ref (S10.1, S10.2, S10.4: khớp 100% Tổng == Sale + CSKH == Σ POS == Σ Series, Groups == 100%)
        case "/api/reports/sections":
            let cur = filterOrders(w.orders, posIds: posIds, start: start, end: end)
            let saleAll = cur.filter { $0.team == "sale" }
            let saleClosed = saleAll.filter(\.isConfirmed)
            let cskhAll = cur.filter { $0.team == "cskh" }
            let cskhClosed = cskhAll.filter(\.isConfirmed)
            let cskhFromMkt = cskhClosed.filter(\.isFromMkt)
            let cskhSelf = cskhClosed.filter { !$0.isFromMkt }
            let mktAll = cur.filter(\.isFromMkt)
            let mktClosed = mktAll.filter(\.isConfirmed)

            let shippedAll = cur.filter(\.isShipped)
            let shippedSale = shippedAll.filter { $0.team == "sale" }
            let shippedCskh = shippedAll.filter { $0.team == "cskh" }

            func shipDict(_ arr: [OrderSpec]) -> [String: Any] {
                let ord = Double(arr.count)
                let net = arr.reduce(0.0) { $0 + $1.net }
                let retArr = arr.filter(\.isReturned)
                let retOrd = Double(retArr.count)
                let retNet = retArr.reduce(0.0) { $0 + $1.net }
                return [
                    "orders": ord,
                    "net": net,
                    "returned": retOrd,
                    "returnedNet": retNet,
                    "rateOrders": ord > 0 ? (retOrd / ord * 100) : 0,
                    "rateNet": net > 0 ? (retNet / net * 100) : 0
                ]
            }

            let saleNet = saleClosed.reduce(0.0) { $0 + $1.net }
            let cskhNet = cskhClosed.reduce(0.0) { $0 + $1.net }
            let mktNet = mktClosed.reduce(0.0) { $0 + $1.net }
            let secDays = daysBetween(start: start, end: end)
            let totalAdCost = w.staffList.filter { $0.teamKey == "mkt" }.reduce(0.0) {
                $0 + marketerPeriodCost(staff: $1, dayCount: secDays.count, activePosCount: activePosList.count, totalPosCount: w.posList.count)
            }

            let saleDict: [String: Any] = [
                "orders": Double(saleClosed.count),
                "net": saleNet,
                "created": Double(saleAll.count),
                "closedNow": Double(saleClosed.count),
                "rate": saleAll.isEmpty ? 0.0 : (Double(saleClosed.count) / Double(saleAll.count) * 100.0)
            ]
            let cskhDict: [String: Any] = [
                "orders": Double(cskhClosed.count),
                "net": cskhNet,
                "aov": cskhClosed.isEmpty ? 0.0 : (cskhNet / Double(cskhClosed.count)).rounded(),
                "self": [
                    "orders": Double(cskhSelf.count),
                    "net": cskhSelf.reduce(0.0) { $0 + $1.net }
                ] as [String: Any],
                "fromMkt": [
                    "orders": Double(cskhFromMkt.count),
                    "net": cskhFromMkt.reduce(0.0) { $0 + $1.net }
                ] as [String: Any]
            ]
            let mktDict: [String: Any] = [
                "orders": Double(mktClosed.count),
                "net": mktNet,
                "newNet": mktClosed.filter { $0.team == "sale" }.reduce(0.0) { $0 + $1.net },
                "aov": mktClosed.isEmpty ? 0.0 : (mktNet / Double(mktClosed.count)).rounded(),
                "cost": totalAdCost,
                "created": Double(mktAll.count),
                "closedNow": Double(mktClosed.count),
                "rate": mktAll.isEmpty ? 0.0 : (Double(mktClosed.count) / Double(mktAll.count) * 100.0)
            ]
            let sectionsPayload: [String: Any] = [
                "sale": saleDict,
                "cskh": cskhDict,
                "mkt": mktDict,
                "shipping": [
                    "total": shipDict(shippedAll),
                    "sale": shipDict(shippedSale),
                    "cskh": shipDict(shippedCskh)
                ] as [String: Any],
                "syncedAt": w.syncedAt,
                "productSegment": q["productSegment"] ?? "all",
                "period": ["start": start, "end": end],
                "sentBasis": "sent"
            ]
            return (sectionsPayload, 200)

        case "/api/reports/overview":
            let team = q["team"] ?? "all"
            let prev = previousRange(start: start, end: end)

            func makeOverviewPeriod(pStart: String, pEnd: String) -> [String: Any] {
                let arr = filterOrders(w.orders, posIds: posIds, start: pStart, end: pEnd, team: team)
                let closed = arr.filter(\.isConfirmed)
                let net = closed.reduce(0.0) { $0 + $1.net }
                let disc = closed.reduce(0.0) { $0 + $1.discount }
                let gross = closed.reduce(0.0) { $0 + $1.gross }
                let allCount = Double(arr.count)
                let closedCount = Double(closed.count)
                let rate = allCount > 0 ? (closedCount / allCount * 100) : 0
                let retCount = Double(arr.filter(\.isReturned).count)
                let canCount = Double(arr.filter(\.isCancelled).count)
                let retRatio = closedCount > 0 ? (retCount / closedCount * 100) : 0
                let canRatio = allCount > 0 ? (canCount / allCount * 100) : 0

                func groupBucket(_ key: String) -> [String: Any] {
                    let g = arr.filter { $0.overviewGroupKey == key }
                    return ["orders": Double(g.count), "net": g.reduce(0.0) { $0 + $1.net }]
                }

                let byPos: [[String: Any]] = activePosList.map { p in
                    let pArr = arr.filter { $0.posId == p.id }
                    let pClosed = pArr.filter(\.isConfirmed)
                    let pAllCount = Double(pArr.count)
                    let pClosedCount = Double(pClosed.count)
                    let pRet = Double(pArr.filter(\.isReturned).count)
                    let pCan = Double(pArr.filter(\.isCancelled).count)
                    return [
                        "posId": p.id,
                        "closedOrders": pClosedCount,
                        "closedNet": pClosed.reduce(0.0) { $0 + $1.net },
                        "orders": pAllCount,
                        "assignedOrders": pAllCount,
                        "rate": pAllCount > 0 ? (pClosedCount / pAllCount * 100) : 0,
                        "returnRatio": pClosedCount > 0 ? (pRet / pClosedCount * 100) : 0,
                        "cancelRatio": pAllCount > 0 ? (pCan / pAllCount * 100) : 0
                    ]
                }

                let relevantStaff = w.staffList.filter { s in
                    if team == "sale" { return s.teamKey == "sale" }
                    if team == "cskh" { return s.teamKey == "cskh" }
                    return s.teamKey == "sale" || s.teamKey == "cskh"
                }
                let byEmployee: [[String: Any]] = relevantStaff.compactMap { s in
                    let eArr = arr.filter { $0.sellerId == s.id }
                    guard !eArr.isEmpty else { return nil }
                    let eClosed = eArr.filter(\.isConfirmed)
                    let eAll = Double(eArr.count)
                    let eCl = Double(eClosed.count)
                    let eNet = eClosed.reduce(0.0) { $0 + $1.net }
                    let eR = eAll > 0 ? (eCl / eAll * 100) : 0
                    let eRet = Double(eArr.filter(\.isReturned).count)
                    return [
                        "sellerId": s.id,
                        "name": s.name,
                        "department": s.dept,
                        "orders": eAll,
                        "closedOrders": eCl,
                        "closedNet": eNet,
                        "assignedOrders": eAll,
                        "closeRate": eR,
                        "assignedCloseRate": eR,
                        "averageOrder": eCl > 0 ? (eNet / eCl).rounded() : 0,
                        "rateTop": eCl,
                        "rateDen": eAll,
                        "rate": eR,
                        "returnRatio": eCl > 0 ? (eRet / eCl * 100) : 0
                    ]
                }.sorted { ($0["closedNet"] as? Double ?? 0) > ($1["closedNet"] as? Double ?? 0) }

                let days = daysBetween(start: pStart, end: pEnd)
                var series: [[String: Any]] = []
                for d in days {
                    for p in activePosList {
                        let cell = arr.filter { $0.day == d && $0.posId == p.id }
                        guard !cell.isEmpty else { continue }
                        let cClosed = cell.filter(\.isConfirmed)
                        let cDel = cell.filter(\.isDelivered)
                        let cShip = cell.filter { $0.statusCode == 2 }
                        let cRet = cell.filter(\.isReturned)
                        series.append([
                            "bucket": d,
                            "posId": p.id,
                            "orders": Double(cell.count),
                            "closedOrders": Double(cClosed.count),
                            "closedNet": cClosed.reduce(0.0) { $0 + $1.net },
                            "rate": Double(cClosed.count) / Double(cell.count) * 100,
                            "groups": [
                                "delivered": ["orders": Double(cDel.count), "net": cDel.reduce(0.0) { $0 + $1.net }],
                                "shipping": ["orders": Double(cShip.count), "net": cShip.reduce(0.0) { $0 + $1.net }],
                                "returned": ["orders": Double(cRet.count), "net": cRet.reduce(0.0) { $0 + $1.net }]
                            ]
                        ])
                    }
                }

                let uniqueCusts = Set(arr.map(\.customerRef)).count
                let closedCusts = Set(closed.map(\.customerRef)).count
                return [
                    "total": [
                        "orders": allCount,
                        "closedOrders": closedCount,
                        "closedNet": net,
                        "closedDiscount": disc,
                        "closedGross": gross,
                        "averageOrder": closedCount > 0 ? (net / closedCount).rounded() : 0,
                        "customers": Double(uniqueCusts),
                        "closedCustomers": Double(closedCusts),
                        "closeRate": rate,
                        "rateTop": closedCount,
                        "rateDen": allCount,
                        "rate": rate,
                        "assignedOrders": allCount,
                        "returnRatio": retRatio,
                        "cancelRatio": canRatio,
                        "groups": [
                            "new": groupBucket("new"),
                            "confirmed": groupBucket("confirmed"),
                            "shipping": groupBucket("shipping"),
                            "delivered": groupBucket("delivered"),
                            "returned": groupBucket("returned"),
                            "cancelled": groupBucket("cancelled")
                        ]
                    ],
                    "byPos": byPos,
                    "byEmployee": byEmployee,
                    "series": series
                ]
            }

            return ([
                "current": makeOverviewPeriod(pStart: start, pEnd: end),
                "compare": makeOverviewPeriod(pStart: prev.0, pEnd: prev.1),
                "syncedAt": w.syncedAt
            ], 200)

        case "/api/reports/pancake-ref":
            let prev = previousRange(start: start, end: end)
            func makePosList(pStart: String, pEnd: String) -> [[String: Any]] {
                let arr = filterOrders(w.orders, posIds: posIds, start: pStart, end: pEnd)
                return activePosList.map { p in
                    let pClosed = arr.filter { $0.posId == p.id && $0.isConfirmed }
                    let pRet = arr.filter { $0.posId == p.id && $0.isReturned }
                    let rev = pClosed.reduce(0.0) { $0 + $1.net }
                    let ord = Double(pClosed.count)
                    let qty = Double(pClosed.reduce(0) { $0 + $1.totalQuantity })
                    let block: [String: Any] = ["orders": ord, "sales": pClosed.reduce(0.0) { $0 + $1.gross }, "revenue": rev, "profit": (rev * 0.34).rounded(), "quantity": qty]
                    // Bán tại quầy (không qua Sale/CSKH): Doanh thu công ty của số ảo khác tổng Sale cộng CSKH, như số thật.
                    let quay = ((rev * 0.08) / 1000).rounded() * 1000
                    let counter: [String: Any] = ["orders": quay > 0 ? 1 : 0, "sales": quay, "revenue": quay, "profit": (quay * 0.34).rounded(), "quantity": quay > 0 ? 1 : 0]
                    let total: [String: Any] = ["orders": ord + (quay > 0 ? 1 : 0), "sales": pClosed.reduce(0.0) { $0 + $1.gross } + quay, "revenue": rev + quay, "profit": ((rev + quay) * 0.34).rounded(), "quantity": qty + (quay > 0 ? 1 : 0)]
                    let ret: [String: Any] = ["orders": Double(pRet.count), "revenue": pRet.reduce(0.0) { $0 + $1.net }, "quantity": Double(pRet.reduce(0) { $0 + $1.totalQuantity })]
                    let part: [String: Any] = ["total": total, "online": block, "counter": counter, "returned": ret]
                    return ["posId": p.id, "source": "pancake", "web": part, "pancake": part]
                }
            }
            return ([
                "start": start,
                "end": end,
                "prevStart": prev.0,
                "prevEnd": prev.1,
                // Kỳ có hôm nay: máy chủ thật cắt kỳ trước cùng giờ (prevCutoff); số ảo coi như đã cắt để chụp được dòng so sánh.
                "prevCutoff": end >= w.today,
                // Bản 26: dạng máy chủ mới, giờ cắt "HH:mm" đi kèm cờ true/false.
                "prevCutoffTime": end >= w.today ? { let f = DateFormatter(); f.timeZone = VNDate.tz; f.dateFormat = "HH:mm"; return f.string(from: .now) }() as Any : NSNull(),
                "current": makePosList(pStart: start, pEnd: end),
                "previous": makePosList(pStart: prev.0, pEnd: prev.1)
            ], 200)

        // 4. Vận đơn S3 & Trang riêng ĐVVC (S9.2 bảng Ngày × Hãng + S9.3 khớp 100% số thẻ ĐVVC == chi tiết == danh sách đơn)
        case "/api/reports/van-don-carriers":
            let shipped = filterOrders(w.orders, posIds: posIds, start: start, end: end).filter(\.isShipped)
            return (buildCarriersPayload(shipped), 200)

        case "/api/reports/chuyen-hom-nay":
            return (buildSentTodayPayload(w: w, posIds: posIds), 200)

        case "/api/app/van-don-s3":
            if let carrierParam = q["carrier"], !carrierParam.isEmpty {
                let cKey = ShippingCarrier.from(carrierParam).rawValue
                let pStart = (q["start"]?.isEmpty == false) ? q["start"]! : w.monthStart
                let pEnd = (q["end"]?.isEmpty == false) ? q["end"]! : w.today
                let shipped = filterOrders(w.orders, posIds: posIds, start: pStart, end: pEnd)
                    .filter { $0.isShipped && ($0.carrierKey ?? "Khác") == cKey }

                let summary = makeCarrierStatRow(carrier: cKey, orders: shipped)
                let byPos: [[String: Any]] = activePosList.compactMap { p in
                    let sub = shipped.filter { $0.posId == p.id }
                    guard !sub.isEmpty else { return nil }
                    return [
                        "posId": p.id,
                        "posName": p.name,
                        "orders": Double(sub.count),
                        "shipping": Double(sub.filter { $0.statusCode == 2 }.count),
                        "delivered": Double(sub.filter(\.isDelivered).count),
                        "returned": Double(sub.filter(\.isReturned).count),
                        "cancelled": 0.0,
                        "net": sub.reduce(0.0) { $0 + $1.net }
                    ]
                }
                let days = Array(Set(shipped.map(\.day))).sorted(by: >)
                let byDay: [[String: Any]] = days.map { d in
                    let sub = shipped.filter { $0.day == d }
                    return [
                        "day": d,
                        "orders": Double(sub.count),
                        "shipping": Double(sub.filter { $0.statusCode == 2 }.count),
                        "delivered": Double(sub.filter(\.isDelivered).count),
                        "returned": Double(sub.filter(\.isReturned).count),
                        "cancelled": 0.0,
                        "net": sub.reduce(0.0) { $0 + $1.net }
                    ]
                }
                let otherPartners: [[String: Any]] = cKey == "Khác" ? makeOtherPartners(shipped) : []
                return ([
                    "luc": demoLuc(q),
                    "carrier": cKey,
                    "period": ["start": pStart, "end": pEnd],
                    "summary": summary,
                    "byPos": byPos,
                    "byDay": byDay,
                    "otherPartners": otherPartners
                ], 200)
            }

            let pStart = (q["start"]?.isEmpty == false) ? q["start"]! : w.monthStart
            let pEnd = (q["end"]?.isEmpty == false) ? q["end"]! : w.today
            let monthShipped = filterOrders(w.orders, posIds: posIds, start: w.monthStart, end: w.today).filter(\.isShipped)
            let periodShipped = filterOrders(w.orders, posIds: posIds, start: pStart, end: pEnd).filter(\.isShipped)

            let posRows: [[String: Any]] = activePosList.map { p in
                let sub = monthShipped.filter { $0.posId == p.id }
                let saleCount = Double(sub.filter { $0.team == "sale" }.count)
                let cskhCount = Double(sub.filter { $0.team == "cskh" }.count)
                return [
                    "name": tenCuVanDon[p.id] ?? p.name,
                    "sale": saleCount,
                    "cskh": cskhCount,
                    "other": 0.0,
                    "total": Double(sub.count),
                    "net": sub.reduce(0.0) { $0 + $1.net }
                ]
            }
            let totalPosRow: [String: Any] = [
                "name": "Tổng",
                "sale": Double(monthShipped.filter { $0.team == "sale" }.count),
                "cskh": Double(monthShipped.filter { $0.team == "cskh" }.count),
                "other": 0.0,
                "total": Double(monthShipped.count),
                "net": monthShipped.reduce(0.0) { $0 + $1.net }
            ]
            let saleMonthOrders = filterOrders(w.orders, posIds: posIds, start: w.monthStart, end: w.today, team: "sale")
            return ([
                "luc": demoLuc(q),
                "today": w.today,
                "monthStart": w.monthStart,
                "period": ["start": pStart, "end": pEnd],
                "sentToday": buildSentTodayPayload(w: w, posIds: posIds),
                "monthByPos": ["rows": posRows, "total": totalPosRow, "other": []],
                "monthCarriers": buildCarriersPayload(monthShipped),
                "periodCarriers": buildCarriersPayload(periodShipped),
                "monthByDay": buildDayCarrierMatrix(monthShipped),
                "periodByDay": buildDayCarrierMatrix(periodShipped),
                "saleMonth": [
                    "packed": Double(saleMonthOrders.filter(\.isPacked).count),
                    "returned": Double(saleMonthOrders.filter(\.isReturned).count),
                    "cancelled": Double(saleMonthOrders.filter(\.isCancelled).count)
                ],
                "otherPartners": makeOtherPartners(periodShipped.filter { ($0.carrierKey ?? "Khác") == "Khác" })
            ], 200)

        case "/api/reports/van-don":
            let cur = filterOrders(w.orders, posIds: posIds, start: start, end: end)
            func vdLine(key: String, label: String, arr: [OrderSpec]) -> [String: Any] {
                let closed = arr.filter(\.isConfirmed)
                let sent = arr.filter(\.isShipped)
                let waiting = arr.filter { !$0.isConfirmed && !$0.isCancelled }
                let ret = sent.filter(\.isReturned)
                let del = sent.filter(\.isDelivered)
                let can = arr.filter(\.isCancelled)
                let sentCount = Double(sent.count)
                let sentNet = sent.reduce(0.0) { $0 + $1.net }
                let retCount = Double(ret.count)
                let retNet = ret.reduce(0.0) { $0 + $1.net }
                let totalNonNew = Double(closed.count + can.count)
                return [
                    "key": key,
                    "label": label,
                    "closed": Double(closed.count),
                    "closedNet": closed.reduce(0.0) { $0 + $1.net },
                    "confirmed": Double(closed.count),
                    "waiting": Double(waiting.count),
                    "failed": Double(can.count),
                    "cancelledAfter": Double(can.count),
                    "sent": sentCount,
                    "sentNet": sentNet,
                    "delivered": Double(del.count),
                    "returned": retCount,
                    "returnedNet": retNet,
                    "confirmRate": totalNonNew > 0 ? (Double(closed.count) / totalNonNew * 100) : 95.0,
                    "failRate": totalNonNew > 0 ? (Double(can.count) / totalNonNew * 100) : 5.0,
                    "returnRate": sentCount > 0 ? (retCount / sentCount * 100) : 0,
                    "returnRateNet": sentNet > 0 ? (retNet / sentNet * 100) : 0
                ]
            }
            let vdStaff = w.staffList.filter { $0.teamKey == "vandon" }
            let confirmers = vdStaff.map { s in vdLine(key: s.id, label: s.name, arr: cur.filter { $0.closerId == s.id }) }
            let sellers: [[String: Any]] = w.staffList.filter { $0.teamKey == "sale" || $0.teamKey == "cskh" }.compactMap { s in
                let sub = cur.filter { $0.sellerId == s.id }
                let sent = sub.filter(\.isShipped)
                guard !sent.isEmpty else { return nil }
                let ret = sent.filter(\.isReturned)
                let sNet = sent.reduce(0.0) { $0 + $1.net }
                let rNet = ret.reduce(0.0) { $0 + $1.net }
                return [
                    "key": s.id,
                    "label": s.name,
                    "dept": s.dept,
                    "team": s.hrTeamName,
                    "delivered": Double(sent.filter(\.isDelivered).count),
                    "closed": Double(sub.filter(\.isConfirmed).count),
                    "sent": Double(sent.count),
                    "sentNet": sNet,
                    "returned": Double(ret.count),
                    "returnedNet": rNet,
                    "returnRate": Double(ret.count) / Double(sent.count) * 100,
                    "returnRateNet": sNet > 0 ? (rNet / sNet * 100) : 0
                ]
            }
            return ([
                "total": vdLine(key: "total", label: "Toàn bộ Vận đơn", arr: cur),
                "sellerDepts": [
                    vdLine(key: "sale", label: "Đơn từ Sale", arr: cur.filter { $0.team == "sale" }),
                    vdLine(key: "cskh", label: "Đơn từ CSKH", arr: cur.filter { $0.team == "cskh" })
                ],
                "confirmers": confirmers,
                "reasons": [
                    ["reason": "Gọi 3 cuộc khách chưa nghe máy", "n": 4],
                    ["reason": "Khách hẹn chiều xác nhận lại địa chỉ", "n": 2],
                    ["reason": "Khách đổi lịch canh tác sang tuần sau", "n": 1]
                ],
                "sellers": sellers,
                "syncedAt": w.syncedAt,
                "period": ["start": start, "end": end],
                "sentBasis": "sent"
            ], 200)

        // 5. Danh sách đơn `/api/raw/orders` & Chi tiết đơn (S9.3, S9.8, S11.1, S12: khớp từng đơn, tỉnh khớp địa chỉ, không TT phụ #1)
        case "/api/raw/orders":
            let groupFilter = (q["group"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let sellerFilter = (q["sellerId"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let marketerFilter = (q["marketerId"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let mktOnly = (q["mkt"] == "1")
            let teamFilter = (q["team"] ?? "all").trimmingCharacters(in: .whitespacesAndNewlines)
            let search = fold((q["q"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines))
            let reqStart = q["start"]
            let reqEnd = q["end"]

            let base = filterOrders(w.orders, posIds: posIds, start: reqStart, end: reqEnd, team: teamFilter)
            let filtered = base.filter { o in
                if !sellerFilter.isEmpty && o.sellerId != sellerFilter { return false }
                if !marketerFilter.isEmpty && (o.marketerId ?? "") != marketerFilter { return false }
                if mktOnly && !o.isFromMkt { return false }
                switch groupFilter {
                case "", "all":
                    break
                case "new", "unconfirmed":
                    if o.isConfirmed || o.isCancelled { return false }
                case "closed":
                    if !o.isConfirmed { return false }
                case "confirmed", "processing":
                    if ![1, 8].contains(o.statusCode) { return false }
                case "shipping":
                    if o.statusCode != 2 { return false }
                case "shipped":
                    if !o.isShipped { return false }
                case "delivered":
                    if !o.isDelivered { return false }
                case "returned":
                    if !o.isReturned { return false }
                case "cancelled":
                    if !o.isCancelled { return false }
                default:
                    break
                }
                // Bản 26 phần 4: loc là một mảng gộp (status, carrier); đọc từng điều kiện.
                if let locRaw = q["loc"], !locRaw.isEmpty,
                   let dk = (try? JSONSerialization.jsonObject(with: Data(locRaw.utf8))) as? [[String: Any]] {
                    for c in dk {
                        let v = (c["v"] as? [Any])?.map { "\($0)" } ?? []
                        if c["f"] as? String == "carrier" {
                            let cKey = o.carrierKey ?? ShippingCarrier.from(o.carrierName).rawValue
                            if !v.contains(cKey) { return false }
                        } else if c["f"] as? String == "status" {
                            if !v.contains("\(o.statusCode)") { return false }
                        }
                    }
                }
                if !search.isEmpty {
                    let hay = fold("\(o.orderId) \(o.customerName) \(o.maskedPhone) \(o.dialPhone) \(o.trackingCode ?? "") \(o.carrierName ?? "") \(o.posName) \(o.primaryProduct)")
                    if !hay.contains(search) { return false }
                }
                return true
            }
            // Bản 26 phần 4 (A): `only=total` trả tổng cả danh sách; có `dem` thì chia trang 50 đơn như máy chủ để thử dòng tổng.
            if q["only"] == "total" {
                let phones = Set(filtered.map(\.customerRef)).count
                return (["total": ["orders": filtered.count, "phones": phones, "net": filtered.reduce(0) { $0 + $1.net }]], 200)
            }
            if let dem = q["dem"], !dem.isEmpty {
                let pg = max(1, Int(q["page"] ?? "1") ?? 1), size = 50
                let lat = Array(filtered.dropFirst((pg - 1) * size).prefix(size))
                return (["page": pg, "hasMore": filtered.count > pg * size, "orders": lat.map(orderRowJSON)], 200)
            }
            return (["page": 1, "hasMore": false, "orders": filtered.map(orderRowJSON)], 200)

        case "/api/app/don-chi-tiet", "/api/raw/orders/detail":
            let idParam = q["id"] ?? ""
            if idParam == "oxytetra:MT90999" {
                return (["error": "Bạn không có quyền xem chi tiết đơn hàng này."], 403)
            }
            let o = w.orders.first { $0.id == idParam || $0.orderId == idParam } ?? w.orders[0]
            let wantDial = q["dial"] == "1"
            let dialAccess = evaluateDemoDialAccess(w: w, customerRef: o.customerRef, fallbackSellerId: o.sellerId)
            if wantDial && !dialAccess.canDial {
                return ([
                    "error": "Chỉ người đang cầm khách hoặc cấp trên mới gọi được. Khách do \(dialAccess.holderCode) đang cầm.",
                    "holderCode": dialAccess.holderCode,
                    "holderName": dialAccess.holderName
                ], 403)
            }
            let itemJSONs: [[String: Any]] = o.items.map { it in
                [
                    "name": it.name,
                    "quantity": it.quantity,
                    "price": it.price,
                    "discount": it.discount,
                    "total": it.total,
                    "bonus": it.bonus
                ]
            }
            var history: [[String: Any]] = [
                ["fromName": "Mới tạo", "toName": "Chờ xác nhận", "by": o.sellerName, "at": o.createdAt]
            ]
            if let fc = o.firstConfirmedAt {
                history.append(["fromName": "Chờ xác nhận", "toName": "Đã xác nhận", "by": o.closerName ?? o.sellerName, "at": fc])
            }
            if let fs = o.firstSentAt {
                history.append(["fromName": "Đã xác nhận", "toName": o.statusName, "by": o.carrierName ?? "Kho vận", "at": fs])
            }
            let custCalls = w.calls.filter { $0.customerRef == o.customerRef }.prefix(3).map { c in
                [
                    "id": c.id,
                    "user_id": c.authorName,
                    "outcome": c.outcome,
                    "kenh": c.channel,
                    "content": c.message,
                    "created_at": c.createdAt
                ]
            }
            var detail: [String: Any] = [
                "id": o.id,
                "orderId": o.orderId,
                "posId": o.posId,
                "posName": o.posName,
                "phone": o.maskedPhone,
                "maskedPhone": o.maskedPhone,
                "phoneRef": o.customerRef,
                "customer": o.customerName,
                "receiver": o.customerName,
                "createdAt": o.createdAt,
                "updatedAt": o.deliveredAt ?? o.firstSentAt ?? o.firstConfirmedAt ?? o.createdAt,
                "statusCode": o.statusCode,
                "statusName": o.statusName,
                "subStatus": o.subStatus as Any? ?? NSNull(),
                "sellerName": o.sellerName,
                "creatorName": o.sellerName,
                "sellerAssignedAt": o.createdAt,
                "closerName": o.closerName as Any? ?? NSNull(),
                "firstConfirmedAt": o.firstConfirmedAt as Any? ?? NSNull(),
                "responseMinutes": o.responseMinutes as Any? ?? NSNull(),
                "firstSentAt": o.firstSentAt as Any? ?? NSNull(),
                "deliveredAt": o.deliveredAt as Any? ?? NSNull(),
                "returnedAt": o.returnedAt as Any? ?? NSNull(),
                "cancelledAt": o.cancelledAt as Any? ?? NSNull(),
                "returnedReason": o.returnedReason as Any? ?? NSNull(),
                "marketerName": o.marketerName as Any? ?? NSNull(),
                "source": o.source,
                "trackingCode": o.trackingCode as Any? ?? NSNull(),
                "carrierName": o.carrierName as Any? ?? NSNull(),
                "gross": o.gross,
                "discount": o.discount,
                "net": o.net,
                "shippingFee": o.shippingFee,
                "cod": o.net + o.shippingFee,
                "quantity": o.totalQuantity,
                "address": o.address,
                "province": o.province,
                "warehouse": "Kho Trung Tâm MEGATECH",
                "note": "Giao giờ hành chính, gọi khách trước 15 phút.",
                "items": itemJSONs,
                "history": history,
                "calls": custCalls,
                "canDial": dialAccess.canDial,
                "holderCode": dialAccess.holderCode,
                "holderName": dialAccess.holderName,
                "goiCapQuyenEnabled": dialAccess.flagEnabled,
                "canManageCallGrant": dialAccess.canManage,
                "grantedUntil": dialAccess.grantedUntil as Any? ?? NSNull()
            ]
            if wantDial && dialAccess.canDial {
                detail["dialPhone"] = o.dialPhone
            }
            // Bản 26 F14: hai gói tách nhau. /api/raw/orders/detail (máy chủ cũ) không có các khoá mới;
            // /api/app/don-chi-tiet mang đúng khoá máy chủ sắp lên trả (subStatus số, sellerAssignedAt, warehouse, receiver,
            // address, returnedReason, pancakeUrl). Đơn có mã tận cùng 7 thiếu địa chỉ để thử dòng "Nơi nhận" chỉ có tỉnh.
            if path == "/api/raw/orders/detail" {
                for k in ["subStatus", "sellerAssignedAt", "warehouse", "receiver", "returnedReason", "pancakeUrl"] { detail.removeValue(forKey: k) }
            } else {
                detail["pancakeUrl"] = NSNull()
                if o.orderId.hasSuffix("7") { detail["address"] = NSNull() }
            }
            return (detail, 200)

        case "/api/app/don-the":
            let idParam = q["id"] ?? ""
            let orderCode = q["orderId"] ?? idParam.split(separator: ":").last.map(String.init) ?? ""
            if idParam == "oxytetra:MT90999" || orderCode == "MT90999" {
                return ([
                    "authorized": false,
                    "id": "oxytetra:MT90999",
                    "orderId": "MT90999",
                    "posId": "oxytetra",
                    "posName": "Oxytetra",
                    "statusCode": 2,
                    "statusName": "Đang giao"
                ], 403)
            }
            let o = w.orders.first { $0.id == idParam || $0.orderId == orderCode } ?? w.orders[0]
            return ([
                "authorized": true,
                "id": o.id,
                "orderId": o.orderId,
                "posId": o.posId,
                "posName": o.posName,
                "statusCode": o.statusCode,
                "statusName": o.statusName,
                "net": o.net,
                "primaryProduct": o.primaryProduct,
                "itemCount": o.totalQuantity,
                "sellerName": o.sellerName,
                "closerName": o.closerName as Any? ?? NSNull(),
                "createdAt": o.createdAt,
                "firstConfirmedAt": o.firstConfirmedAt as Any? ?? NSNull()
            ], 200)

        case "/api/app/khach-the":
            let ref = q["ref"] ?? ""
            if ref == "ref_demo_locked_pos" {
                return ([
                    "authorized": false,
                    "posId": "oxytetra",
                    "posName": "Oxytetra",
                    "message": "Bạn không có quyền xem khách POS này"
                ], 403)
            }
            let canonicalRef = canonicalCustomerRef(ref)
            let c = w.customers.first { $0.ref == canonicalRef } ?? w.customers[0]
            let m = customerMetrics(for: c.ref, in: w)
            let mergedCardCalls = LocalCallLedger.mergedCustomerCallLogs(
                serverCalls: w.calls
                    .filter { $0.customerRef == c.ref }
                    .sorted { $0.createdAt > $1.createdAt }
                    .map { API.OrderCallLog(id: $0.id, user_id: $0.authorName, outcome: $0.outcome, kenh: $0.channel, content: $0.message, created_at: $0.createdAt) },
                customerRef: c.ref,
                posId: c.posId,
                maskedPhone: c.maskedPhone
            )
            let lastCall = mergedCardCalls.first
            let daysAgo: Any = {
                guard let lastAt = m.lastOrder?.createdAt, let d = Fmt.parseISOFlex(lastAt) else { return NSNull() }
                let cal = Calendar(identifier: .gregorian)
                let diff = cal.dateComponents([.day], from: cal.startOfDay(for: d), to: cal.startOfDay(for: w.anchorNow)).day ?? 0
                return Swift.max(0, diff)
            }()
            return ([
                "authorized": true,
                "ref": ref.isEmpty ? c.ref : ref,
                "posId": c.posId,
                "posName": c.posName,
                "name": c.name,
                "maskedPhone": c.maskedPhone,
                "orderCount": m.createdCount,
                "totalNet": m.deliveredNet,
                "lastOrderAt": m.lastOrder?.createdAt as Any? ?? NSNull(),
                "lastOrderDaysAgo": daysAgo,
                "assignedName": c.assignedName,
                "lastCallOutcome": lastCall?.content ?? "Chưa có ghi chú cuộc gọi",
                "lastCallAt": lastCall?.created_at as Any? ?? NSNull()
            ], 200)

        // 6. CSKH S2, Calls, S7 Cuộc gọi nhân viên, Care (Khách đang cầm), Origin, Repurchase (S7, S9.9, S10.1, S11.2, S12)
        case "/api/reports/cskh-badge":
            let todayCalls = filterCalls(w.calls, posIds: posIds, start: w.today, end: w.today)
            // Lần 7 B6: Thống nhất 1 cách đếm duy nhất với `/api/reports/care` (tab CSKH) — chỉ đếm khách do đội CSKH phụ trách quá 20 ngày chưa chăm, để Tổng quan và CSKH luôn hiện cùng một số (2 khách).
            let cskhIds = Set(w.staffList.filter { $0.teamKey == "cskh" }.map(\.id))
            // 01/01/2027: over20 của huy hiệu = "Cần note" (như web 837b6024), cùng biểu thức với summary.can và canNote=1 của care.
            let over20 = w.customers.filter {
                (posIds.isEmpty || posIds.contains($0.posId)) && cskhIds.contains($0.assignedSellerId) && demoCanNote($0)
            }.count
            return (["callsToday": Double(todayCalls.count), "over20": Double(over20)], 200)

        case "/api/app/cskh-s2":
            let day = (q["day"]?.isEmpty == false) ? q["day"]! : w.today
            let dayCalls = filterCalls(w.calls, posIds: posIds, start: day, end: day)
            let oldClosed = filterOrders(w.orders, posIds: posIds, start: day, end: day, team: "cskh").filter(\.isConfirmed)
            var hourly: [String: Int] = [:]
            for h in 8...21 {
                hourly["\(h)"] = dayCalls.filter { $0.hour == h }.count
            }
            // G3.2: Hợp nhất cả lịch hẹn vừa ghi cục bộ trong ngày (`CallDraftStore`) để mọi khách có hẹn gọi lại mới trong hồ sơ luôn xuất hiện trong `/api/app/cskh-s2`.
            let localDayCalls = LocalCallLedger.calls(in: day, end: day, posIds: posIds)
                .sorted { $0.createdAt > $1.createdAt }
            var latestLocalByRef: [String: LocalLoggedCall] = [:]
            for lc in localDayCalls {
                let cRef = LocalCallLedger.canonicalRef(lc.customerRef)
                let key = cRef.isEmpty ? "\(lc.posId)|\(Fmt.maskedPhone(lc.maskedPhone))" : cRef
                if latestLocalByRef[key] == nil {
                    latestLocalByRef[key] = lc
                }
            }
            var callbackEntries: [(sortDate: Date, hhmm: String, key: String, row: [String: Any])] = []
            var seenCallbackKeys = Set<String>()
            for (_, lc) in latestLocalByRef {
                let cRef = LocalCallLedger.canonicalRef(lc.customerRef)
                let key = cRef.isEmpty ? "\(lc.posId)|\(Fmt.maskedPhone(lc.maskedPhone))" : cRef
                guard let hhmm = lc.callbackHHMM, !hhmm.isEmpty else { continue }
                seenCallbackKeys.insert(key)
                let d = resolveCallbackDate(hhmm, today: day) ?? .distantFuture
                callbackEntries.append((d, hhmm, key, [
                    "id": lc.id,
                    "customerRef": cRef.isEmpty ? lc.customerRef : cRef,
                    "posId": lc.posId,
                    "posName": lc.posName,
                    "customerName": lc.customerName,
                    "maskedPhone": lc.maskedPhone,
                    "callbackAt": hhmm,
                    "note": lc.note
                ]))
            }
            for c in dayCalls {
                guard let hhmm = c.callbackHHMM else { continue }
                let key = LocalCallLedger.canonicalRef(c.customerRef)
                // Nếu khách này đã được ghi cuộc gọi mới hơn trong ngày mà không hẹn lại thì bỏ khỏi danh sách chờ hẹn; nếu hẹn giờ mới thì đã lấy bản mới ở trên.
                if latestLocalByRef[key] != nil || latestLocalByRef["\(c.posId)|\(Fmt.maskedPhone(c.maskedPhone))"] != nil {
                    continue
                }
                guard seenCallbackKeys.insert(key).inserted else { continue }
                let d = resolveCallbackDate(hhmm, today: day) ?? .distantFuture
                callbackEntries.append((d, hhmm, key, [
                    "id": "cb-\(c.id)",
                    "customerRef": c.customerRef,
                    "posId": c.posId,
                    "posName": c.posName,
                    "customerName": c.customerName,
                    "maskedPhone": c.maskedPhone,
                    "callbackAt": hhmm,
                    "note": c.message
                ]))
            }
            let callbacks: [[String: Any]] = callbackEntries
                .sorted { a, b in
                    if a.sortDate != b.sortDate { return a.sortDate < b.sortDate }
                    return a.hhmm < b.hhmm
                }
                .map(\.row)
            let summaryDict: [String: Any] = [
                "total": Double(dayCalls.count),
                "answered": Double(dayCalls.filter(\.answered).count),
                "unanswered": Double(dayCalls.filter { !$0.answered }.count),
                "sim": Double(dayCalls.filter { $0.channel == "sim" }.count),
                "zalo": Double(dayCalls.filter { $0.channel == "zalo" }.count),
                "hourly": hourly
            ]
            let s2Payload: [String: Any] = [
                "day": day,
                "oldClosed": [
                    "orders": Double(oldClosed.count),
                    "net": oldClosed.reduce(0.0) { $0 + $1.net }
                ] as [String: Any],
                "callLogsAvailable": true,
                "summary": summaryDict,
                "callbacks": callbacks
            ]
            return (s2Payload, 200)

        case "/api/reports/calls":
            let pCalls = filterCalls(w.calls, posIds: posIds, start: start, end: end)
            let pOrders = filterOrders(w.orders, posIds: posIds, start: start, end: end, team: "cskh").filter(\.isConfirmed)
            let cskhStaff = w.staffList.filter { $0.teamKey == "cskh" }
            let days = daysBetween(start: start, end: end)

            let staffRows: [[String: Any]] = cskhStaff.map { s in
                let myCalls = pCalls.filter { $0.authorId == s.id }
                let myOrders = pOrders.filter { $0.sellerId == s.id }
                let assignedCount = w.customers.filter { (posIds.isEmpty || posIds.contains($0.posId)) && $0.assignedSellerId == s.id }.count
                let uniqueCusts = Set(myCalls.map(\.customerRef)).count
                let activeDaySet = Set(myCalls.map(\.day))
                var byDay: [String: [String: Any]] = [:]
                for d in activeDaySet {
                    let dCalls = myCalls.filter { $0.day == d }
                    let dAns = dCalls.filter(\.answered).count
                    let dSim = dCalls.filter { $0.channel == "sim" }.count
                    let dOrders = myOrders.filter { $0.day == d }
                    byDay[d] = [
                        "notes": Double(dCalls.count),
                        "cuoc": Double(dCalls.count),
                        "goiDuoc": Double(dAns),
                        "khongNgheMay": Double(dCalls.count - dAns),
                        "sim": Double(dSim),
                        "zalo": Double(dCalls.count - dSim),
                        "customers": Double(Set(dCalls.map(\.customerRef)).count),
                        "orders": Double(dOrders.count),
                        "net": dOrders.reduce(0.0) { $0 + $1.net }
                    ]
                }
                let myAns = myCalls.filter(\.answered).count
                let mySim = myCalls.filter { $0.channel == "sim" }.count
                return [
                    "authorId": s.id,
                    "name": s.name,
                    "department": "CSKH",
                    "assigned": Double(assignedCount),
                    "notes": Double(myCalls.count),
                    "cuoc": Double(myCalls.count),
                    "goiDuoc": Double(myAns),
                    "khongNgheMay": Double(myCalls.count - myAns),
                    "sim": Double(mySim),
                    "zalo": Double(myCalls.count - mySim),
                    "customers": Double(uniqueCusts),
                    "orders": Double(myOrders.count),
                    "net": myOrders.reduce(0.0) { $0 + $1.net },
                    "activeDays": Double(activeDaySet.count),
                    "byDay": byDay
                ]
            }
            // Bản 25: mốc giờ web đã đếm tới (câu mẫu ảo). Tên người thứ hai và ba có chữ nhỏ dưới tên.
            var staffMoc = staffRows
            if DemoMoc.coMoc {
                for (i, t) in DemoMoc.duoiTen.enumerated() where i + 1 < staffMoc.count { staffMoc[i + 1]["duToiNhan"] = t }
            }
            var coverage: [String: Any] = [
                "customers": Double(Set(pCalls.map(\.customerRef)).count),
                "notes": Double(pCalls.count),
                "cuoc": Double(pCalls.count),
                "firstNote": days.first ?? start,
                "lastFetch": w.syncedAt
            ]
            if let moc = DemoMoc.duToi { coverage["duToi"] = moc }
            return ([
                "staff": staffMoc,
                "coverage": coverage,
                "period": ["days": days]
            ], 200)

        case "/api/app/cuoc-goi-nv", "/api/reports/calls/history":
            if path == "/api/app/cuoc-goi-nv", ProcessInfo.processInfo.environment["MEGATECH_DEMO_GOI_403"] == "1" {
                return (["error": "Bạn chỉ xem được cuộc gọi của mình và team mình."], 403)
            }
            let authorId = q["authorId"] ?? "cskh-1"
            let staffSpec = w.staffList.first { $0.id == authorId || $0.name == authorId } ?? w.staffList.first { $0.teamKey == "cskh" }!
            let myCalls = filterCalls(w.calls, posIds: posIds, start: start, end: end)
                .filter { $0.authorId == staffSpec.id }
                .sorted { $0.createdAt > $1.createdAt }
            let uniqueCustomers = Set(myCalls.map(\.customerRef)).count
            let items: [[String: Any]] = myCalls.map { c in
                [
                    "id": c.id,
                    "source": "call_log",
                    "posId": c.posId,
                    "posName": c.posName,
                    "customerName": c.customerName,
                    "maskedPhone": c.maskedPhone,
                    "phoneRef": c.customerRef,
                    "authorId": c.authorId,
                    "authorName": c.authorName,
                    "message": c.message,
                    "channel": c.channel,
                    "outcome": c.outcome,
                    "createdAt": c.createdAt
                ]
            }
            return ([
                "authorId": staffSpec.id,
                "authorName": staffSpec.name,
                "summary": [
                    "totalCalls": items.count,
                    "uniqueCustomers": uniqueCustomers
                ],
                "items": items,
                "rows": items,
                "total": items.count,
                "uniqueCustomers": uniqueCustomers,
                "duToi": (DemoMoc.duToi as Any?) ?? NSNull()
            ], 200)

        case "/api/reports/care":
            let assigned = q["assigned"] ?? "all"
            let minDays = Int(q["minDays"] ?? "0") ?? 0
            let canNote = q["canNote"] == "1"
            let term = fold((q["q"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines))
            let digits = term.filter(\.isNumber)
            let cskhStaff = w.staffList.filter { $0.teamKey == "cskh" }
            let cskhIds = Set(cskhStaff.map(\.id))

            let baseCusts = w.customers.filter { c in
                (posIds.isEmpty || posIds.contains(c.posId)) && cskhIds.contains(c.assignedSellerId)
            }
            let filtered = baseCusts.filter { c in
                if assigned != "all" && !assigned.isEmpty && c.assignedSellerId != assigned && c.assignedName != assigned {
                    return false
                }
                if minDays > 0 && c.daysSinceNote < minDays { return false }
                if canNote && !demoCanNote(c) { return false }
                if !term.isEmpty {
                    if !digits.isEmpty && (c.dialPhone.contains(digits) || c.maskedPhone.contains(digits)) { return true }
                    let hay = fold("\(c.name) \(c.maskedPhone) \(c.posName) \(c.assignedName) \(c.province)")
                    if !hay.contains(term) { return false }
                }
                return true
            }

            let staffSummary: [[String: Any]] = cskhStaff.map { s in
                let mine = baseCusts.filter { $0.assignedSellerId == s.id }
                return [
                    "id": s.id,
                    "name": s.name,
                    "department": "CSKH",
                    "assigned": Double(mine.count),
                    "neverNoted": 0.0,
                    "over7": Double(mine.filter { $0.daysSinceNote >= 7 }.count),
                    "over20": Double(mine.filter { $0.daysSinceNote >= 20 }.count),
                    "notedToday": Double(mine.filter { $0.daysSinceNote == 0 }.count),
                    "can": Double(mine.filter { demoCanNote($0) }.count)
                ]
            }
            let sortParam = (q["sort"] ?? "note_old").lowercased()
            let sortedFiltered = filtered.sorted { a, b in
                if sortParam == "note_new" {
                    return a.daysSinceNote != b.daysSinceNote ? (a.daysSinceNote < b.daysSinceNote) : (a.ref < b.ref)
                }
                return a.daysSinceNote != b.daysSinceNote ? (a.daysSinceNote > b.daysSinceNote) : (a.ref < b.ref)
            }
            let rows: [[String: Any]] = sortedFiltered.map { c in
                let m = customerMetrics(for: c.ref, in: w)
                let cCalls = LocalCallLedger.mergedCustomerCallLogs(
                    serverCalls: w.calls
                        .filter { $0.customerRef == c.ref }
                        .sorted { $0.createdAt > $1.createdAt }
                        .map { API.OrderCallLog(id: $0.id, user_id: $0.authorName, outcome: $0.outcome, kenh: $0.channel, content: $0.message, created_at: $0.createdAt) },
                    customerRef: c.ref,
                    posId: c.posId,
                    maskedPhone: c.maskedPhone
                )
                let noteDate = VNDate.string(VNDate.add(-c.daysSinceNote, to: w.anchorNow))
                return [
                    "id": c.ref,
                    "posId": c.posId,
                    "posName": c.posName,
                    "name": c.name,
                    "phone": c.maskedPhone,
                    "assignedName": c.assignedName,
                    "orderCount": Double(m.createdCount),
                    "succeedOrders": Double(m.deliveredCount),
                    "purchased": m.deliveredNet,
                    "lastOrderAt": m.lastOrder?.createdAt ?? c.customerSince,
                    "lastOrderId": m.lastOrder?.orderId as Any? ?? NSNull(),
                    "lastOrderNet": m.lastOrder?.net as Any? ?? NSNull(),
                    "noteCount": Double(max(1, cCalls.count)),
                    "lastNoteAt": cCalls.first?.created_at ?? "\(noteDate)T10:15:00+07:00",
                    "daysSinceNote": Double(c.daysSinceNote),
                    "notes": [
                        [
                            "id": "cn-\(c.ref)",
                            "author": cCalls.first?.user_id ?? c.assignedName,
                            "message": cCalls.first?.content ?? "Đã gọi thăm hỏi định kỳ, hướng dẫn chăm sóc vụ mới",
                            "createdAt": cCalls.first?.created_at ?? "\(noteDate)T10:15:00+07:00"
                        ]
                    ]
                ]
            }
            let allDelivered = w.orders.filter { ord in baseCusts.contains(where: { $0.ref == ord.customerRef }) && [3, 16].contains(ord.statusCode) }
            let totalPurchased = allDelivered.reduce(0.0) { $0 + $1.net }
            let over20Count = Double(baseCusts.filter { $0.daysSinceNote >= 20 }.count)
            let buyersCount = Double(baseCusts.filter { customerMetrics(for: $0.ref, in: w).deliveredCount > 0 }.count)
            let careSummary: [String: Any] = [
                "total": Double(baseCusts.count),
                "neverNoted": 0.0,
                "over20": over20Count,
                "can": Double(baseCusts.filter { demoCanNote($0) }.count),
                "buyers": buyersCount,
                "purchased": totalPurchased,
                "closedOrders": Double(allDelivered.count),
                "closedNet": totalPurchased
            ]
            let carePayload: [String: Any] = [
                "total": Double(rows.count),
                "summary": careSummary,
                "staff": staffSummary,
                "rows": rows
            ]
            return (carePayload, 200)

        case "/api/reports/cskh-origin":
            let cskhStaff = w.staffList.filter { $0.teamKey == "cskh" }
            // Bản 32: số ảo theo kỳ đang chọn, chỉ khách có đơn CSKH đã xác nhận trong kỳ (như máy chủ), không cố định 24 khách.
            let cskhIds = Set(cskhStaff.map(\.id))
            let refsKy = Set(filterOrders(w.orders, posIds: posIds, start: start, end: end).filter { $0.isConfirmed && cskhIds.contains($0.sellerId) }.map(\.customerRef))
            let baseCusts = w.customers.filter { (posIds.isEmpty || posIds.contains($0.posId)) && refsKy.contains($0.ref) }
            let groups = ["CB2 (Bencid + Glucan)", "Gentadox", "Bio Nano Shield"].map { g -> [String: Any] in
                let cnt = baseCusts.filter { $0.tags.contains(g) }.count
                return ["label": g, "customers": Double(cnt)]
            }
            let staffRows = cskhStaff.map { s -> [String: Any] in
                let cnt = baseCusts.filter { $0.assignedSellerId == s.id }.count
                return ["staffId": s.id, "name": s.name, "department": "CSKH", "customers": Double(cnt)]
            }
            return ([
                "totalCustomers": Double(baseCusts.count),
                "groups": groups,
                "staff": staffRows
            ], 200)

        case "/api/reports/repurchase":
            let cur = filterOrders(w.orders, posIds: posIds, start: start, end: end).filter(\.isConfirmed)
            var byRef: [String: [OrderSpec]] = [:]
            for o in cur { byRef[o.customerRef, default: []].append(o) }
            let lv1 = byRef.values.filter { $0.count == 1 }
            let lv2 = byRef.values.filter { $0.count == 2 }
            let lv3 = byRef.values.filter { $0.count >= 3 }
            let repOrders = lv2.flatMap { $0 } + lv3.flatMap { $0 }

            let byEmp: [[String: Any]] = w.staffList.filter { $0.teamKey == "cskh" || $0.teamKey == "sale" }.compactMap { s in
                let mine = cur.filter { $0.sellerId == s.id }
                guard !mine.isEmpty else { return nil }
                let net = mine.reduce(0.0) { $0 + $1.net }
                let custCount = Double(Set(mine.map(\.customerRef)).count)
                return [
                    "sellerId": s.id,
                    "name": s.name,
                    "levels": [
                        ["level": 1, "label": "Mua lần 1", "customers": max(1, custCount - 1), "orders": max(1, Double(mine.count) - 1), "net": (net * 0.6).rounded()],
                        ["level": 2, "label": "Mua lại", "customers": 1.0, "orders": 1.0, "net": net - (net * 0.6).rounded()]
                    ],
                    "repurchase": ["customers": 1.0, "orders": 1.0, "net": net - (net * 0.6).rounded()]
                ]
            }
            let lv1Net = lv1.flatMap { $0 }.reduce(0.0) { $0 + $1.net }
            let lv2Net = lv2.flatMap { $0 }.reduce(0.0) { $0 + $1.net }
            let lv3Net = lv3.flatMap { $0 }.reduce(0.0) { $0 + $1.net }
            let levelsArr: [[String: Any]] = [
                ["level": 1, "label": "Mua lần 1", "customers": Double(lv1.count), "orders": Double(lv1.count), "net": lv1Net],
                ["level": 2, "label": "Mua lần 2", "customers": Double(lv2.count), "orders": Double(lv2.flatMap { $0 }.count), "net": lv2Net],
                ["level": 3, "label": "Mua từ lần 3+", "customers": Double(lv3.count), "orders": Double(lv3.flatMap { $0 }.count), "net": lv3Net]
            ]
            let repSummary: [String: Any] = [
                "levels": levelsArr,
                "repurchase": [
                    "customers": Double(lv2.count + lv3.count),
                    "orders": Double(repOrders.count),
                    "net": repOrders.reduce(0.0) { $0 + $1.net }
                ] as [String: Any],
                "successOrders": Double(cur.count)
            ]
            let repPayload: [String: Any] = [
                "summary": repSummary,
                "funnel": ["once": Double(lv1.count), "twice": Double(lv2.count), "thrice": Double(lv3.count)],
                "byEmployee": byEmp,
                "byTag": [] as [[String: Any]],
                "recent": [] as [[String: Any]]
            ]
            return (repPayload, 200)

        // 7. S9.9: Bảng "Từng nhân viên" Sale & CSKH (`/api/reports/product-groups`), So cùng kỳ (`/api/reports/staff-compare`), Chi tiết NV (`/api/reports/staff-detail`)
        case "/api/reports/product-groups":
            let team = (q["team"] ?? "sale").lowercased()
            let dim = q["dim"] ?? "tag"
            let cur = filterOrders(w.orders, posIds: posIds, start: start, end: end, team: team)
            let staffPool = w.staffList.filter { $0.teamKey == team }

            if dim == "main" {
                let groupNames = ["CB2 (Bencid + Glucan)", "Gentadox", "Bio Nano Shield"]
                let groups: [[String: Any]] = groupNames.map { g in
                    let sub = cur.filter { $0.isConfirmed && $0.productGroup == g }
                    return ["label": g, "closed": Double(sub.count), "closedNet": sub.reduce(0.0) { $0 + $1.net }]
                }
                let staffGroupRows: [[String: Any]] = staffPool.map { s in
                    var byGroup: [String: [String: Any]] = [:]
                    for g in groupNames {
                        let sub = cur.filter { $0.sellerId == s.id && $0.isConfirmed && $0.productGroup == g }
                        if !sub.isEmpty {
                            byGroup[g] = ["closed": Double(sub.count), "closedNet": sub.reduce(0.0) { $0 + $1.net }]
                        }
                    }
                    return ["sellerId": s.id, "name": s.name, "byGroup": byGroup]
                }
                return ([
                    "groups": groups,
                    "staff": staffGroupRows,
                    "definitions": ["closed": "Đơn đã xác nhận trong kỳ.", "rate": "Tỷ lệ chốt = Đơn chốt / Đơn được chia."]
                ], 200)
            }

            func makeStaffMetrics(_ arr: [OrderSpec]) -> [String: Any] {
                let closed = arr.filter(\.isConfirmed)
                let del = arr.filter(\.isDelivered)
                let paid = arr.filter { $0.statusCode == 16 }
                let packed = closed.filter(\.isPacked)
                let notPacked = closed.filter { !$0.isPacked }
                let waiting = arr.filter { !$0.isConfirmed && !$0.isCancelled }
                let cancelled = arr.filter(\.isCancelled)
                let createdCount = Double(arr.count)
                let closedCount = Double(closed.count)
                let net = closed.reduce(0.0) { $0 + $1.net }
                return [
                    "delivered": Double(del.count),
                    "deliveredNet": del.reduce(0.0) { $0 + $1.net },
                    "paidNet": paid.reduce(0.0) { $0 + $1.net },
                    "created": createdCount,
                    "createdClosed": closedCount,
                    "closed": closedCount,
                    "closedNet": net,
                    "closeRate": createdCount > 0 ? (closedCount / createdCount * 100) : 0,
                    "aov": closedCount > 0 ? (net / closedCount).rounded() : 0,
                    "packed": Double(packed.count),
                    "packedRate": closedCount > 0 ? (Double(packed.count) / closedCount * 100) : 0,
                    "confirmedNotPacked": Double(notPacked.count),
                    "cancelledBeforePack": Double(cancelled.count),
                    "waiting": Double(waiting.count),
                    "closedFromCreated": closedCount,
                    "closedFromEarlier": 0.0,
                    "createdOpen": Double(waiting.count)
                ]
            }

            let staffRows: [[String: Any]] = staffPool.map { s in
                var d = makeStaffMetrics(cur.filter { $0.sellerId == s.id })
                d["sellerId"] = s.id
                d["name"] = s.name
                d["department"] = s.dept
                return d
            }
            var sumRow = makeStaffMetrics(cur)
            sumRow["people"] = Double(staffPool.count)

            var response: [String: Any] = [
                "period": ["start": start, "end": end],
                "team": team,
                "staff": staffRows,
                "staffTotal": sumRow,
                "definitions": [
                    "packed": "Tỷ lệ đơn đã đóng hàng / đã gửi trên tổng đơn chốt.",
                    "closed": "Đơn đã bấm xác nhận trong kỳ (không tính đơn huỷ).",
                    "rate": "Tỷ lệ chốt = Đơn chốt / Tổng đơn tạo trong kỳ."
                ]
            ]
            if let staffId = q["staffId"], !staffId.isEmpty {
                let wantPacked = q["packed"] == "1"
                let sOrders = cur.filter { $0.sellerId == staffId && (wantPacked ? $0.isPacked : $0.isConfirmed) }
                response["orders"] = sOrders.map { o in
                    [
                        "id": o.id,
                        "source_order_id": o.orderId,
                        "pos_id": o.posId,
                        "posName": o.posName,
                        "created_at": o.createdAt,
                        "first_confirmed_at": o.firstConfirmedAt ?? o.createdAt,
                        "net": o.net,
                        "products": [o.primaryProduct]
                    ]
                }
            }
            return (response, 200)

        case "/api/reports/staff-compare":
            let team = (q["team"] ?? "sale").lowercased()
            let mode = q["mode"] ?? "previous"
            let step = Int(q["step"] ?? "1") ?? 1
            let prev = (mode == "custom" && q["cstart"]?.isEmpty == false && q["cend"]?.isEmpty == false)
                ? (q["cstart"]!, q["cend"]!)
                : previousRange(start: start, end: end)
            let curArr = filterOrders(w.orders, posIds: posIds, start: start, end: end, team: team)
            let prevArr = filterOrders(w.orders, posIds: posIds, start: prev.0, end: prev.1, team: team)
            let staffPool = w.staffList.filter { $0.teamKey == team }

            func cmpCell(_ arr: [OrderSpec]) -> [String: Any] {
                let cl = arr.filter(\.isConfirmed)
                let crCount = Double(arr.count)
                let clCount = Double(cl.count)
                return [
                    "closed": clCount,
                    "closedNet": cl.reduce(0.0) { $0 + $1.net },
                    "created": crCount,
                    "createdClosed": clCount,
                    "closeRate": crCount > 0 ? (clCount / crCount * 100) : 0
                ]
            }

            let days = daysBetween(start: start, end: end)
            let prevDays = daysBetween(start: prev.0, end: prev.1)
            let len = max(1, min(7, days.count))

            func buildChart(cSource: [OrderSpec], pSource: [OrderSpec]) -> [String: Any] {
                var cumC = 0.0, cumCN = 0.0, cumP = 0.0, cumPN = 0.0
                var cPts: [[String: Any]] = []
                var pPts: [[String: Any]] = []
                for i in 0..<len {
                    let cd = days[min(i, days.count - 1)]
                    let pd = prevDays[min(i, prevDays.count - 1)]
                    let cSub = cSource.filter { $0.day == cd }
                    let cCl = cSub.filter(\.isConfirmed)
                    let pSub = pSource.filter { $0.day == pd }
                    let pCl = pSub.filter(\.isConfirmed)
                    let cNet = cCl.reduce(0.0) { $0 + $1.net }
                    let pNet = pCl.reduce(0.0) { $0 + $1.net }
                    cumC += Double(cCl.count); cumCN += cNet
                    cumP += Double(pCl.count); cumPN += pNet
                    cPts.append(["closed": Double(cCl.count), "closedNet": cNet, "closeRate": cSub.isEmpty ? 0 : (Double(cCl.count) / Double(cSub.count) * 100), "cumClosed": cumC, "cumClosedNet": cumCN])
                    pPts.append(["closed": Double(pCl.count), "closedNet": pNet, "closeRate": pSub.isEmpty ? 0 : (Double(pCl.count) / Double(pSub.count) * 100), "cumClosed": cumP, "cumClosedNet": cumPN])
                }
                return ["len": len, "current": cPts, "previous": pPts]
            }

            let staffCmp: [[String: Any]] = staffPool.map { s in
                let cMine = curArr.filter { $0.sellerId == s.id }
                let pMine = prevArr.filter { $0.sellerId == s.id }
                let cNet = cMine.filter(\.isConfirmed).reduce(0.0) { $0 + $1.net }
                let pNet = pMine.filter(\.isConfirmed).reduce(0.0) { $0 + $1.net }
                return [
                    "sellerId": s.id,
                    "current": cmpCell(cMine),
                    "previous": cmpCell(pMine),
                    "series": [
                        "current": [[Double(cMine.filter(\.isConfirmed).count), cNet]],
                        "previous": [[Double(pMine.filter(\.isConfirmed).count), pNet]]
                    ],
                    "seriesRate": ["current": [50.0], "previous": [45.0]],
                    "chart": buildChart(cSource: cMine, pSource: pMine)
                ]
            }
            let totalCurCell = cmpCell(curArr)
            let totalPrevCell = cmpCell(prevArr)
            return ([
                "mode": mode,
                "step": step,
                "bucket": "day",
                "group": 1,
                "period": ["start": start, "end": end],
                "compare": ["start": prev.0, "end": prev.1],
                "current": ["total": totalCurCell],
                "previous": ["total": totalPrevCell],
                "staff": staffCmp,
                "rowsTotal": [
                    "current": totalCurCell,
                    "previous": totalPrevCell,
                    "series": [
                        "current": [[totalCurCell["closed"] as? Double ?? 0, totalCurCell["closedNet"] as? Double ?? 0]],
                        "previous": [[totalPrevCell["closed"] as? Double ?? 0, totalPrevCell["closedNet"] as? Double ?? 0]]
                    ]
                ],
                "chart": buildChart(cSource: curArr, pSource: prevArr)
            ], 200)

        case "/api/reports/staff-detail":
            let sellerId = q["sellerId"] ?? "emp-1"
            let s = w.staffList.first { $0.id == sellerId } ?? w.staffList[0]
            let prev = previousRange(start: start, end: end)
            let mine = filterOrders(w.orders, posIds: posIds, start: start, end: end).filter { $0.sellerId == s.id }
            let prevMine = filterOrders(w.orders, posIds: posIds, start: prev.0, end: prev.1).filter { $0.sellerId == s.id }
            let closed = mine.filter(\.isConfirmed)
            let prevClosed = prevMine.filter(\.isConfirmed)
            let net = closed.reduce(0.0) { $0 + $1.net }
            let prevNet = prevClosed.reduce(0.0) { $0 + $1.net }
            let allCnt = Double(mine.count)
            let clCnt = Double(closed.count)
            let pAllCnt = Double(prevMine.count)
            let pClCnt = Double(prevClosed.count)
            let rate = allCnt > 0 ? (clCnt / allCnt * 100) : 0
            let pRate = pAllCnt > 0 ? (pClCnt / pAllCnt * 100) : 0

            let openCnt = Double(mine.filter { !$0.isConfirmed && !$0.isCancelled }.count)
            let canCnt = Double(mine.filter(\.isCancelled).count)
            let curPhones = Double(Set(mine.map(\.customerRef)).count)
            let curSumDict: [String: Any] = [
                "orders": allCnt, "closedOrders": clCnt, "closedNet": net,
                "averageOrder": clCnt > 0 ? (net / clCnt).rounded() : 0.0,
                "assignedOrders": allCnt, "assignedHidden": false,
                "rate": rate, "rateTop": clCnt, "rateDen": allCnt,
                "createdPhones": curPhones,
                "assignedPhones": curPhones
            ]
            let prevSumDict: [String: Any] = [
                "orders": pAllCnt, "closedOrders": pClCnt, "closedNet": prevNet,
                "averageOrder": pClCnt > 0 ? (prevNet / pClCnt).rounded() : 0.0,
                "assignedOrders": pAllCnt, "assignedHidden": false,
                "rate": pRate, "rateTop": pClCnt, "rateDen": pAllCnt
            ]
            let detailOrdersArr: [[String: Any]] = mine.map { o in
                [
                    "id": o.id, "orderId": o.orderId, "posId": o.posId, "posName": o.posName,
                    "phone": o.maskedPhone, "at": o.createdAt, "statusCode": o.statusCode, "statusName": o.statusName,
                    "group": o.overviewGroupKey, "reason": o.returnedReason ?? "", "reasonKind": "", "tags": [o.productGroup],
                    "note": "Giao giờ hành chính", "marketerName": o.marketerName as Any? ?? NSNull(), "net": o.net
                ]
            }
            let staffDetailPayload: [String: Any] = [
                "person": ["sellerId": s.id, "name": s.name, "department": s.dept],
                "rateBase": "created",
                "assignedVisible": true,
                "summary": curSumDict,
                "previousSummary": prevSumDict,
                "base": ["kind": "created", "total": allCnt, "closed": clCnt, "open": openCnt] as [String: Any],
                "statuses": [
                    ["key": "closed", "label": "Đã chốt", "n": clCnt, "closed": true],
                    ["key": "new", "label": "Chờ xác nhận", "n": openCnt, "closed": false],
                    ["key": "cancelled", "label": "Đã huỷ", "n": canCnt, "closed": false]
                ] as [[String: Any]],
                "reasons": [] as [[String: Any]],
                "reasonsPartial": false,
                "otherTags": [] as [[String: Any]],
                "orders": detailOrdersArr,
                "hasMore": false,
                "definitions": [:] as [String: String]
            ]
            return (staffDetailPayload, 200)

        case "/api/staff-tenure":
            var people: [String: [String: Any]] = [:]
            for s in w.staffList {
                people[s.id] = ["joined": s.joined, "source": "hr", "t": s.tenureMonths]
            }
            return (["today": w.today, "people": people], 200)

        case "/api/reports/staff-profile":
            let id = q["id"] ?? "emp-1"
            let s = w.staffList.first { $0.id == id } ?? w.staffList[0]
            let mine = w.orders.filter { $0.sellerId == s.id && $0.day >= w.monthStart && $0.isConfirmed }
            let mRow: [String: Any] = [
                "month": w.ym,
                "net": mine.reduce(0.0) { $0 + $1.net },
                "closedOrders": Double(mine.count),
                "rate": 68.5,
                "rank": 1,
                "of": 4
            ]
            return ([
                "tenure": ["joined": s.joined, "source": "hr", "t": s.tenureMonths],
                "posCreated": s.joined,
                "firstOrderDay": s.joined,
                "months": [mRow],
                "badges": [["key": "top1", "tier": "gold", "label": "Dẫn đầu năng suất", "note": "Đạt hiệu suất cao trong kỳ", "month": w.ym]],
                "definitions": [:],
                "best": ["month": mRow, "rateMonth": mRow],
                "topMonths": [mRow]
            ], 200)

        // 8. Marketing Analytics & Reports (S11.4, S9.7, S10.4, P2, G3.4: lọc chuẩn posIds / marketerId / teamId / product, đồng nhất Tổng MKT trên mọi màn)
        case "/api/marketing/analytics":
            let prev = previousRange(start: start, end: end)
            let allCurMkt = filterOrders(w.orders, posIds: posIds, start: start, end: end).filter(\.isFromMkt)
            let allPrevMkt = filterOrders(w.orders, posIds: posIds, start: prev.0, end: prev.1).filter(\.isFromMkt)
            let mktStaff = w.staffList.filter { $0.teamKey == "mkt" }
            let days = daysBetween(start: start, end: end)
            let prevDays = daysBetween(start: prev.0, end: prev.1)
            let reqMarketerId = (q["marketerId"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let reqTeamId = (q["teamId"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let hasProductFilter = q.keys.contains("product")
            let reqProduct = (q["product"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)

            let productDefs: [(String, [String])] = [
                ("Siêu Vô Gạo & Megaroot", ["sieu-vo-gao", "megaroot", "mgt-apex"]),
                ("Gentadox Thủy sản", ["thuy-san"]),
                ("Mycos Suis, Doxy Tylo & Hô hấp 2", ["oxytetra", "bio-nano", "ho-hap-combo-2"])
            ]
            let matchedProductPosIds: Set<String>? = {
                guard hasProductFilter else { return nil }
                if let def = productDefs.first(where: { $0.0 == reqProduct }) {
                    return Set(def.1.filter { posIds.isEmpty || posIds.contains($0) })
                }
                return []
            }()

            let scopedStaff: [StaffSpec] = mktStaff.filter { s in
                if !reqMarketerId.isEmpty { return s.id == reqMarketerId }
                if !reqTeamId.isEmpty { return s.hrTeamId == reqTeamId }
                return true
            }
            let scopedStaffIds = Set(scopedStaff.map(\.id))
            func matchesMktScope(_ o: OrderSpec) -> Bool {
                if (!reqMarketerId.isEmpty || !reqTeamId.isEmpty), !scopedStaffIds.contains(o.marketerId ?? "") {
                    return false
                }
                if let pSet = matchedProductPosIds, !pSet.contains(o.posId) {
                    return false
                }
                return true
            }
            let curMkt = allCurMkt.filter(matchesMktScope)
            let prevMkt = allPrevMkt.filter(matchesMktScope)

            func mktMetrics(orders arr: [OrderSpec], cost: Double, marketersCount: Int) -> [String: Any] {
                let closed = arr.filter(\.isConfirmed)
                let net = closed.reduce(0.0) { $0 + $1.net }
                let newNet = closed.filter { $0.team == "sale" }.reduce(0.0) { $0 + $1.net }
                let cskhNet = closed.filter { $0.team == "cskh" }.reduce(0.0) { $0 + $1.net }
                let phones = Double(arr.count)
                let clCount = Double(closed.count)
                let c = max(0.0, cost.rounded())
                return [
                    "cost": c,
                    "net": net,
                    "closed": clCount,
                    "orders": Double(arr.count),
                    "phones": phones,
                    "coveredNet": net,
                    "coveredClosed": clCount,
                    "coveredPhones": phones,
                    "marketers": marketersCount,
                    "roas": c > 0 ? (net / c) : 0,
                    "costPerClosed": clCount > 0 ? (c / clCount).rounded() : 0,
                    "costPerLead": phones > 0 ? (c / phones).rounded() : 0,
                    "newNet": newNet,
                    "cskhNet": cskhNet,
                    "otherNet": 0.0
                ]
            }

            let people: [[String: Any]] = mktStaff.map { s in
                let myOrders = allCurMkt.filter { o in
                    o.marketerId == s.id && (matchedProductPosIds.map { $0.contains(o.posId) } ?? true)
                }
                let myPrev = allPrevMkt.filter { o in
                    o.marketerId == s.id && o.isConfirmed && (matchedProductPosIds.map { $0.contains(o.posId) } ?? true)
                }
                let prodPosCount = matchedProductPosIds?.count ?? activePosList.count
                let myCost = marketerPeriodCost(staff: s, dayCount: days.count, activePosCount: prodPosCount, totalPosCount: w.posList.count)
                var m = mktMetrics(orders: myOrders, cost: myCost, marketersCount: 1)
                m["id"] = s.id
                m["name"] = s.name
                m["teamId"] = s.hrTeamId
                m["picked"] = scopedStaffIds.contains(s.id)
                m["prevNet"] = myPrev.reduce(0.0) { $0 + $1.net }
                return m
            }
            let teamDefs = [("tm-1", "Team MKT Nông nghiệp 1"), ("tm-2", "Team MKT Thủy sản 2")]
            let teams: [[String: Any]] = teamDefs.map { tId, tName in
                let members = mktStaff.filter { $0.hrTeamId == tId }
                let memberIds = Set(members.map(\.id))
                let tOrders = allCurMkt.filter { o in
                    memberIds.contains(o.marketerId ?? "") && (matchedProductPosIds.map { $0.contains(o.posId) } ?? true)
                }
                let tPrev = allPrevMkt.filter { o in
                    memberIds.contains(o.marketerId ?? "") && o.isConfirmed && (matchedProductPosIds.map { $0.contains(o.posId) } ?? true)
                }
                let prodPosCount = matchedProductPosIds?.count ?? activePosList.count
                let tCost = members.reduce(0.0) {
                    $0 + marketerPeriodCost(staff: $1, dayCount: days.count, activePosCount: prodPosCount, totalPosCount: w.posList.count)
                }
                var m = mktMetrics(orders: tOrders, cost: tCost, marketersCount: members.count)
                m["id"] = tId
                m["name"] = tName
                m["people"] = members.count
                m["prevNet"] = tPrev.reduce(0.0) { $0 + $1.net }
                return m
            }
            let effectivePosCount = matchedProductPosIds?.count ?? activePosList.count
            let totalCost = scopedStaff.reduce(0.0) {
                $0 + marketerPeriodCost(staff: $1, dayCount: days.count, activePosCount: effectivePosCount, totalPosCount: w.posList.count)
            }
            let prevTotalCost = scopedStaff.reduce(0.0) {
                $0 + marketerPeriodCost(staff: $1, dayCount: prevDays.count, activePosCount: effectivePosCount, totalPosCount: w.posList.count)
            }
            let activeDays = days.filter { d in curMkt.contains { $0.day == d } }
            var timeline: [[String: Any]] = []
            if !activeDays.isEmpty {
                let perDayBase = (totalCost / Double(activeDays.count)).rounded()
                var usedCost = 0.0
                for (idx, d) in activeDays.enumerated() {
                    let sub = curMkt.filter { $0.day == d }
                    let dayCost = (idx == activeDays.count - 1) ? max(0.0, totalCost - usedCost) : perDayBase
                    usedCost += dayCost
                    var m = mktMetrics(orders: sub, cost: dayCost, marketersCount: scopedStaff.count)
                    m["key"] = d
                    timeline.append(m)
                }
            }
            let allStaffBaseCost = scopedStaff.reduce(0.0) {
                $0 + marketerPeriodCost(staff: $1, dayCount: days.count, activePosCount: activePosList.count, totalPosCount: w.posList.count)
            }
            var products: [[String: Any]] = []
            let activeDefs = productDefs.compactMap { pName, pIds -> (String, [String])? in
                let matched = pIds.filter { posIds.isEmpty || posIds.contains($0) }
                return matched.isEmpty ? nil : (pName, matched)
            }
            var usedProdCost = 0.0
            for (idx, entry) in activeDefs.enumerated() {
                let sub = allCurMkt.filter { entry.1.contains($0.posId) && scopedStaffIds.contains($0.marketerId ?? "") }
                let pCost = (idx == activeDefs.count - 1)
                    ? max(0.0, allStaffBaseCost - usedProdCost)
                    : (allStaffBaseCost * (Double(entry.1.count) / Double(max(1, activePosList.count)))).rounded()
                usedProdCost += pCost
                var m = mktMetrics(orders: sub, cost: pCost, marketersCount: scopedStaff.count)
                m["product"] = entry.0
                m["matched"] = entry.1
                m["linked"] = true
                products.append(m)
            }

            return ([
                "period": ["start": start, "end": end],
                "previous": ["start": prev.0, "end": prev.1],
                "bucket": "day",
                "filters": [:],
                "current": mktMetrics(orders: curMkt, cost: totalCost, marketersCount: scopedStaff.count),
                "prev": mktMetrics(orders: prevMkt, cost: prevTotalCost, marketersCount: scopedStaff.count),
                "timeline": timeline,
                "people": people,
                "teams": teams,
                "products": products
            ], 200)

        // Bản 31: khối "Đơn MKT do CSKH chốt" và danh sách đơn khi bấm số (số ảo, cùng thế giới Demo).
        // Bảng Vận đơn chi tiết theo người (28/12, số ảo). Demo đơn giản: mọi cột lọc theo ngày tạo của thế giới Demo.
        case "/api/reports/van-don/chi-tiet":
            let ds = filterOrders(w.orders, posIds: posIds, start: start, end: end)
            func cap(_ a: [OrderSpec]) -> [String: Any] { ["don": Double(a.count), "tien": a.reduce(0.0) { $0 + $1.net }] }
            func pct(_ a: Int, _ b: Int) -> Any { b == 0 ? NSNull() : (Double(a) / Double(b) * 100) as Any }
            func cot(_ a: [OrderSpec], _ c: String) -> [OrderSpec] {
                switch c {
                case "chuyenDi": return a.filter(\.isShipped)
                case "daNhan": return a.filter(\.isDelivered)
                case "dangGiao": return a.filter { $0.isShipped && !$0.isDelivered && !$0.isReturned }
                case "hoan": return a.filter(\.isReturned)
                case "daLen": return a.filter { $0.firstConfirmedAt != nil }
                case "daLenDaChuyen": return a.filter { $0.firstConfirmedAt != nil && $0.isShipped }
                default: return []
                }
            }
            if let c = q["cot"], !c.isEmpty {
                guard ["chuyenDi", "daNhan", "dangGiao", "hoan", "daLen", "daLenDaChuyen"].contains(c) else { return (["error": "Cột không hợp lệ."], 400) }
                var a = ds.filter { $0.team == (q["bp"] ?? "") }
                if let n = q["nguoi"], !n.isEmpty { a = a.filter { $0.sellerId == n } }
                let r = cot(a, c), off = Int(q["offset"] ?? "") ?? 0
                return (["tong": Double(r.count), "don": r.dropFirst(off).prefix(50).map { o -> [String: Any] in
                    ["id": o.id, "orderId": o.orderId, "pos": o.posName, "nguoi": o.sellerName, "status": o.statusName, "tien": o.net, "luc": o.firstSentAt ?? o.createdAt]
                }] as [String: Any], 200)
            }
            func so(_ a: [OrderSpec]) -> [String: Any] {
                let di = cot(a, "chuyenDi"), len = cot(a, "daLen"), lenDi = cot(a, "daLenDaChuyen")
                let nhan = cot(a, "daNhan"), giao = cot(a, "dangGiao"), hoan = cot(a, "hoan")
                return ["chuyenDi": cap(di), "daNhan": cap(nhan), "dangGiao": cap(giao), "hoan": cap(hoan), "daLen": cap(len), "daLenDaChuyen": cap(lenDi),
                        "tiLe": ["daNhan": ["don": pct(nhan.count, di.count)], "dangGiao": ["don": pct(giao.count, di.count)],
                                 "hoan": ["don": pct(hoan.count, di.count)], "daChuyen": ["don": pct(lenDi.count, len.count)]] as [String: Any]]
            }
            func nguoi(_ a: [OrderSpec]) -> [[String: Any]] {
                Dictionary(grouping: a, by: \.sellerId).map { (id, arr) -> (Int, [String: Any]) in
                    var d = so(arr); d["ma"] = id; d["ten"] = arr.first?.sellerName ?? id
                    return (cot(arr, "chuyenDi").count, d)
                }.sorted { $0.0 > $1.0 }.map(\.1)
            }
            let khoi: [[String: Any]] = [("sale", "Sale"), ("cskh", "CSKH")].compactMap { (ma, ten) in
                let a = ds.filter { $0.team == ma }
                guard !a.isEmpty else { return nil }
                return ["ma": ma, "ten": ten, "tong": so(a), "nguoi": nguoi(a),
                        "pos": Dictionary(grouping: a, by: \.posId).map { (pid, arr) -> [String: Any] in
                            ["ma": pid, "ten": arr.first?.posName ?? pid, "tong": so(arr), "nguoi": nguoi(arr)]
                        }]
            }
            return (["ky": ["start": start, "end": end], "theoNgayGui": true, "guiUocTinh": 0,
                     "ngoai": ["chuyenDi": ["don": 0, "tien": 0], "daLen": ["don": 0, "tien": 0]] as [String: Any],
                     "khoi": khoi] as [String: Any], 200)

        case "/api/reports/marketing/cskh", "/api/reports/marketing/don":
            let chot = filterOrders(w.orders, posIds: posIds, start: start, end: end).filter { $0.isFromMkt && $0.isConfirmed }
            let mkt = w.staffList.filter { $0.teamKey == "mkt" }
            let teamOf = Dictionary(mkt.map { ($0.id, $0.hrTeamId) }, uniquingKeysWith: { a, _ in a })
            let row = q["row"] ?? "all"
            func trongDong(_ o: OrderSpec, _ r: String) -> Bool {
                if r.hasPrefix("m:") { return o.marketerId == String(r.dropFirst(2)) }
                if r.hasPrefix("t:") { return teamOf[o.marketerId ?? ""] == String(r.dropFirst(2)) }
                return true
            }
            if path == "/api/reports/marketing/don" {
                let cell = q["cell"] ?? "chot"
                guard ["chot", "chotCskh", "chotSale", "chotKhac", "ve", "new", "dt", "xnKho"].contains(cell) else { return (["error": "Ô không hợp lệ."], 400) }
                if cell == "ve" {
                    // Việc 11: ô Số về ra danh sách số điện thoại (số ảo, đã che).
                    let tao = filterOrders(w.orders, posIds: posIds, start: start, end: end).filter { $0.isFromMkt && $0.team == "sale" && trongDong($0, row) }
                    var so: [String: [OrderSpec]] = [:]
                    for o in tao { so[o.maskedPhone, default: []].append(o) }
                    let phones = so.keys.sorted().map { k -> [String: Any] in
                        let arr = so[k] ?? []
                        return ["phone": k, "firstAt": arr.map(\.createdAt).min() ?? "", "assignedAt": NSNull(), "seller": arr.first?.sellerName ?? "",
                                "orders": Double(arr.count), "closed": arr.contains(where: \.isConfirmed), "customer": ""]
                    }
                    return (["cell": cell, "kind": "phones", "count": Double(phones.count), "money": 0, "sent": 0, "bad": 0,
                             "truncated": false, "limit": 200, "orders": [Any](), "phones": phones] as [String: Any], 200)
                }
                var ds = chot.filter { trongDong($0, row) }
                if ["new", "dt", "xnKho"].contains(cell) { ds = ds.filter { $0.team == "sale" } }
                if cell == "xnKho" { ds = ds.filter(\.isPacked) }
                if cell == "chotCskh" { ds = ds.filter { $0.team == "cskh" } }
                if cell == "chotSale" { ds = ds.filter { $0.team == "sale" } }
                if cell == "chotKhac" { ds = ds.filter { $0.team != "sale" && $0.team != "cskh" } }
                if let sp = q["sp"], !sp.isEmpty {
                    ds = ds.filter { o in o.items.contains { sp == "qua" ? $0.bonus : (!$0.bonus && $0.name == sp) } }
                }
                return ([
                    "cell": cell, "kind": "orders", "count": Double(ds.count), "money": ds.reduce(0.0) { $0 + $1.net },
                    "sent": Double(ds.filter(\.isShipped).count), "bad": Double(ds.filter(\.isReturned).count),
                    "truncated": false, "limit": 200,
                    "orders": ds.prefix(200).map { o -> [String: Any] in
                        ["id": o.id, "orderId": o.orderId, "pos": o.posName, "closedAt": o.firstConfirmedAt.map { $0 as Any } ?? NSNull(), "createdAt": o.createdAt,
                         "customer": o.customerName, "phone": o.maskedPhone, "items": o.items.map { ["name": $0.name, "qty": $0.quantity] as [String: Any] },
                         "seller": o.sellerName, "status": o.statusName, "statusCode": o.statusCode, "bad": o.isReturned, "net": o.net]
                    },
                    "phones": [Any]()
                ] as [String: Any], 200)
            }
            func dong(_ r: String, id: String, name: String, teamName: Any, _ arr: [OrderSpec]) -> [String: Any] {
                let c = arr.filter { $0.team == "cskh" }, sa = arr.filter { $0.team == "sale" }
                let kh = arr.filter { $0.team != "sale" && $0.team != "cskh" }
                let net = arr.reduce(0.0) { $0 + $1.net }, cNet = c.reduce(0.0) { $0 + $1.net }
                return ["row": r, "id": id, "name": name, "teamName": teamName,
                        "orders": Double(arr.count), "net": net,
                        "cskhOrders": Double(c.count), "cskhNet": cNet,
                        "saleOrders": Double(sa.count), "saleNet": sa.reduce(0.0) { $0 + $1.net },
                        "otherOrders": Double(kh.count), "otherNet": kh.reduce(0.0) { $0 + $1.net },
                        "cskhOrderRate": arr.isEmpty ? NSNull() as Any : Double(c.count) / Double(arr.count) * 100 as Any,
                        "cskhNetRate": net > 0 ? cNet / net * 100 as Any : NSNull() as Any]
            }
            var teamDefs: [(String, String)] = []
            for s in mkt where !teamDefs.contains(where: { $0.0 == s.hrTeamId }) { teamDefs.append((s.hrTeamId, s.hrTeamName)) }
            let teams = teamDefs.map { t in dong("t:\(t.0)", id: t.0, name: t.1, teamName: NSNull(), chot.filter { teamOf[$0.marketerId ?? ""] == t.0 }) }
                .filter { ($0["orders"] as? Double ?? 0) > 0 }.sorted { ($0["orders"] as? Double ?? 0) > ($1["orders"] as? Double ?? 0) }
            let marketers = mkt.map { s in dong("m:\(s.id)", id: s.id, name: s.name, teamName: s.hrTeamName, chot.filter { $0.marketerId == s.id }) }
                .filter { ($0["orders"] as? Double ?? 0) > 0 }.sorted { ($0["orders"] as? Double ?? 0) > ($1["orders"] as? Double ?? 0) }
            let rieng = chot.filter { trongDong($0, row) }
            var spTen: [String] = []
            for o in rieng { for i in o.items where !i.bonus && !spTen.contains(i.name) { spTen.append(i.name) } }
            let products: [[String: Any]] = spTen.map { ten in
                let co = rieng.filter { $0.items.contains { !$0.bonus && $0.name == ten } }
                let c = co.filter { $0.team == "cskh" }
                let sl: ([OrderSpec]) -> Double = { a in Double(a.flatMap(\.items).filter { !$0.bonus && $0.name == ten }.reduce(0) { $0 + $1.quantity }) }
                let tien: ([OrderSpec]) -> Double = { a in a.flatMap(\.items).filter { !$0.bonus && $0.name == ten }.reduce(0.0) { $0 + $1.total } }
                return ["key": ten, "name": ten, "orders": Double(co.count), "quantity": sl(co), "lineTotal": tien(co),
                        "cskhOrders": Double(c.count), "cskhQuantity": sl(c), "cskhLineTotal": tien(c),
                        "cskhOrderRate": co.isEmpty ? NSNull() as Any : Double(c.count) / Double(co.count) * 100 as Any]
            }.sorted { ($0["orders"] as? Double ?? 0) > ($1["orders"] as? Double ?? 0) }
            let coQua = rieng.filter { $0.items.contains(where: \.bonus) }
            let quaC = coQua.filter { $0.team == "cskh" }
            let slQua: ([OrderSpec]) -> Double = { a in Double(a.flatMap(\.items).filter(\.bonus).reduce(0) { $0 + $1.quantity }) }
            let gifts: Any = coQua.isEmpty ? NSNull() as Any : ["key": "qua", "name": "Quà tặng, phụ kiện", "orders": Double(coQua.count), "quantity": slQua(coQua),
                                                          "cskhOrders": Double(quaC.count), "cskhQuantity": slQua(quaC),
                                                          "cskhOrderRate": Double(quaC.count) / Double(coQua.count) * 100] as [String: Any]
            return ([
                "period": ["start": start, "end": end], "basis": "created", "limited": false, "row": row,
                "total": dong("all", id: "all", name: "Cả bộ phận MKT", teamName: NSNull(), chot),
                "teams": teams, "marketers": marketers, "products": products, "gifts": gifts,
                "definitions": ["rate": "Số ảo Demo: tỉ lệ = đơn MKT do CSKH chốt chia đơn MKT đã chốt."]
            ] as [String: Any], 200)

        case "/api/reports/marketing":
            let allCurMkt = filterOrders(w.orders, posIds: posIds, start: start, end: end).filter(\.isFromMkt)
            let mktStaff = w.staffList.filter { $0.teamKey == "mkt" }
            let reqTeam = (q["marketingTeamId"] ?? "__all").trimmingCharacters(in: .whitespacesAndNewlines)
            let scopedStaff = (!reqTeam.isEmpty && reqTeam != "__all")
                ? mktStaff.filter { $0.hrTeamId == reqTeam }
                : mktStaff
            let scopedIds = Set(scopedStaff.map(\.id))
            let curMkt = (!reqTeam.isEmpty && reqTeam != "__all")
                ? allCurMkt.filter { scopedIds.contains($0.marketerId ?? "") }
                : allCurMkt
            func mkRow(id: String, name: String, teamId: String?, teamName: String, marketerCount: Int, arr: [OrderSpec]) -> [String: Any] {
                let closed = arr.filter(\.isConfirmed)
                let shipped = closed.filter(\.isShipped)
                let del = closed.filter(\.isDelivered)
                let ret = closed.filter(\.isReturned)
                let can = arr.filter(\.isCancelled)
                let net = closed.reduce(0.0) { $0 + $1.net }
                let retNet = ret.reduce(0.0) { $0 + $1.net }
                let newClosed = closed.filter { $0.team == "sale" }
                let cskhClosed = closed.filter { $0.team == "cskh" }
                let newNet = newClosed.reduce(0.0) { $0 + $1.net }
                let cskhNet = cskhClosed.reduce(0.0) { $0 + $1.net }
                let newRetNet = newClosed.filter(\.isReturned).reduce(0.0) { $0 + $1.net }
                let cskhRetNet = cskhClosed.filter(\.isReturned).reduce(0.0) { $0 + $1.net }
                let phones = Double(arr.count)
                let clCount = Double(closed.count)
                var row: [String: Any] = [
                    "id": id, "marketerId": id,
                    "name": name, "marketerName": name,
                    "marketingTeamName": teamName,
                    "marketerCount": Double(marketerCount),
                    "net": net,
                    "newOrders": Double(newClosed.count),
                    "newNet": newNet,
                    // Việc 11: bốn trường của bảng Xếp hạng marketer web (số ảo): Số về, Đơn New, Kho XN.
                    "createdNewPhones": Double(Set(arr.filter { $0.team == "sale" }.map(\.maskedPhone)).count),
                    "newConfirmed": Double(newClosed.count),
                    "newWhConfirmed": Double(newClosed.filter(\.isPacked).count),
                    "newAfterRefund": newNet - newRetNet,
                    "cskhOrders": Double(cskhClosed.count),
                    "cskhNet": cskhNet,
                    "cskhAfterRefund": cskhNet - cskhRetNet,
                    "orders": clCount,
                    "phones": phones,
                    "createdOrders": Double(arr.count),
                    "createdPhones": phones,
                    "confirmed": clCount,
                    "confirmedOrders": clCount,
                    "confirmationRate": phones > 0 ? (clCount / phones * 100) : 0,
                    "shipped": Double(shipped.count),
                    "shippedOrders": Double(shipped.count),
                    "delivered": Double(del.count),
                    "deliveredOrders": Double(del.count),
                    "deliveryRate": shipped.isEmpty ? 0 : (Double(del.count) / Double(shipped.count) * 100),
                    "returned": Double(ret.count),
                    "returnedOrders": Double(ret.count),
                    "cancelledOrders": Double(can.count),
                    "refund": retNet,
                    "refundNet": retNet,
                    "afterRefund": net - retNet,
                    "netAfterRefund": net - retNet,
                    "averageOrder": clCount > 0 ? (net / clCount).rounded() : 0,
                    "revenuePerPhone": phones > 0 ? (net / phones).rounded() : 0
                ]
                if let teamId { row["marketingTeamId"] = teamId }
                return row
            }
            let byMarketer = scopedStaff.map { s in
                mkRow(id: s.id, name: s.name, teamId: s.hrTeamId, teamName: s.hrTeamName, marketerCount: 1, arr: curMkt.filter { $0.marketerId == s.id })
            }
            return ([
                "summary": mkRow(id: "sum", name: "Tổng", teamId: nil, teamName: "Toàn khối Marketing", marketerCount: scopedStaff.count, arr: curMkt),
                "byMarketer": byMarketer,
                "byTeam": [
                    mkRow(id: "tm-1", name: "Team MKT Nông nghiệp 1", teamId: "tm-1", teamName: "Team MKT Nông nghiệp 1", marketerCount: 2, arr: allCurMkt.filter { ["mkt-1", "mkt-2"].contains($0.marketerId ?? "") }),
                    mkRow(id: "tm-2", name: "Team MKT Thủy sản 2", teamId: "tm-2", teamName: "Team MKT Thủy sản 2", marketerCount: 2, arr: allCurMkt.filter { ["mkt-3", "mkt-4"].contains($0.marketerId ?? "") })
                ],
                "definitions": [:]
            ], 200)

        // 9. Targets, KPI2, Teams, Employees (S11.3: tổng mục tiêu nhân viên == tổng mục tiêu team!)
        case "/api/targets":
            var items: [[String: Any]] = [
                ["scope": "team", "refId": "team-sale-1", "revenue": 33_000_000.0, "closedOrders": 22.0, "workingDays": 26],
                ["scope": "team", "refId": "team-sale-2", "revenue": 27_000_000.0, "closedOrders": 18.0, "workingDays": 26],
                ["scope": "team", "refId": "team-cskh-1", "revenue": 40_000_000.0, "closedOrders": 27.0, "workingDays": 26],
                ["scope": "team", "refId": "tm-1", "revenue": 30_000_000.0, "closedOrders": 19.0, "workingDays": 26],
                ["scope": "team", "refId": "tm-2", "revenue": 20_000_000.0, "closedOrders": 13.0, "workingDays": 26]
            ]
            for s in w.staffList where s.targetRevenue > 0 {
                items.append([
                    "scope": "employee",
                    "refId": s.id,
                    "revenue": s.targetRevenue,
                    "closedOrders": s.targetOrders,
                    "workingDays": 26
                ])
            }
            for p in w.posList {
                items.append(["scope": "pos", "refId": p.id, "revenue": 18_000_000.0, "closedOrders": 12.0, "workingDays": 26])
            }
            return (["month": q["month"] ?? w.ym, "items": items], 200)

        case "/api/kpi2":
            var kpiItems: [String: [String: Any]] = [:]
            for s in w.staffList where s.targetOrders > 0 {
                kpiItems["employee:\(s.id)"] = [
                    "assigned": s.targetOrders * 1.5,
                    "closed": s.targetOrders,
                    "orders": s.targetOrders,
                    "upsellRate": 28.0
                ]
            }
            return (["month": q["month"] ?? w.ym, "items": kpiItems], 200)

        case "/api/teams":
            let teamSpecs: [(id: String, name: String, office: String, dept: String, mentor: String)] = [
                ("team-sale-1", "Sale Nông Nghiệp 1", "TP.HCM", "sale", "NV901 - NV Mẫu 1"),
                ("team-sale-2", "Sale Thủy Sản 2", "Cần Thơ", "sale", "NV903 - Đỗ Minh Quân"),
                ("team-cskh-1", "CSKH Chăm Khách Cũ", "TP.HCM", "cskh", "NV905 - Nguyễn Minh Tâm"),
                ("tm-1", "Team MKT Nông nghiệp 1", "TP.HCM", "mkt", "NV014 - Lê Văn Huy"),
                ("tm-2", "Team MKT Thủy sản 2", "Cần Thơ", "mkt", "NV121 - Trần Thị Ngọc")
            ]
            let teamsJSON: [[String: Any]] = teamSpecs.map { t in
                let members = w.staffList.filter { $0.hrTeamId == t.id }
                return [
                    "id": t.id,
                    "name": t.name,
                    "office": t.office,
                    "dept": t.dept,
                    "people": members.count,
                    "mentor": t.mentor,
                    "memberRefs": members.map { ["id": $0.id, "name": $0.name] }
                ]
            }
            return (["teams": teamsJSON], 200)

        case "/api/employees":
            let team = (q["team"] ?? "").lowercased()
            let pool = w.staffList.filter { s in
                if team.isEmpty || team == "all" { return s.teamKey != "vandon" }
                return s.teamKey == team
            }
            let list: [[String: Any]] = pool.map { s in
                [
                    "id": s.id,
                    "name": s.name,
                    "department": s.dept,
                    "posIds": s.posIds.isEmpty ? w.posList.map(\.id) : s.posIds,
                    "active": true
                ]
            }
            return (list, 200)

        // 10. Pipeline, Shift, Customers, Customer Detail, Sync, Batches, HR
        case "/api/reports/pipeline":
            let team = q["team"] ?? "all"
            let cur = filterOrders(w.orders, posIds: posIds, start: start, end: end, team: team)
            func bucket(_ pred: (OrderSpec) -> Bool) -> [String: Any] {
                let sub = cur.filter(pred)
                return ["orders": Double(sub.count), "net": sub.reduce(0.0) { $0 + $1.net }, "gross": sub.reduce(0.0) { $0 + $1.gross }]
            }
            func allBuckets(_ arr: [OrderSpec]) -> [String: [String: Any]] {
                func b(_ p: (OrderSpec) -> Bool) -> [String: Any] {
                    let sub = arr.filter(p)
                    return ["orders": Double(sub.count), "net": sub.reduce(0.0) { $0 + $1.net }, "gross": sub.reduce(0.0) { $0 + $1.gross }]
                }
                return [
                    "unconfirmed": b { !$0.isConfirmed && !$0.isCancelled },
                    "processing": b { [1, 8].contains($0.statusCode) },
                    "shipping": b { $0.statusCode == 2 },
                    "delivered": b(\.isDelivered),
                    "returned": b(\.isReturned),
                    "cancelled": b(\.isCancelled),
                    "shipped": b(\.isShipped),
                    "closed": b(\.isConfirmed)
                ]
            }
            let byPos: [[String: Any]] = activePosList.map { p in
                ["posId": p.id, "posName": p.name, "buckets": allBuckets(cur.filter { $0.posId == p.id })]
            }
            let byEmp: [[String: Any]] = w.staffList.filter { $0.teamKey == "sale" || $0.teamKey == "cskh" }.compactMap { s in
                let sub = cur.filter { $0.sellerId == s.id }
                guard !sub.isEmpty else { return nil }
                return ["sellerId": s.id, "name": s.name, "department": s.dept, "posIds": s.posIds, "buckets": allBuckets(sub)]
            }
            return ([
                "basis": q["basis"] ?? "confirmed",
                "total": allBuckets(cur),
                "byEmployee": byEmp,
                "byPos": byPos
            ], 200)

        case "/api/reports/shift":
            let day = (q["date"]?.isEmpty == false) ? q["date"]! : w.today
            let team = q["team"] ?? "all"
            let todayArr = filterOrders(w.orders, posIds: posIds, start: day, end: day, team: team)
            let yestArr = filterOrders(w.orders, posIds: posIds, start: w.yesterday, end: w.yesterday, team: team)
            let tClosed = todayArr.filter(\.isConfirmed)
            let yClosed = yestArr.filter(\.isConfirmed)

            let staffRows: [[String: Any]] = w.staffList.filter { $0.teamKey == "sale" || $0.teamKey == "cskh" }.compactMap { s in
                let sub = todayArr.filter { $0.sellerId == s.id }
                guard !sub.isEmpty else { return nil }
                let cl = sub.filter(\.isConfirmed)
                let pend = sub.filter { !$0.isConfirmed && !$0.isCancelled }
                return [
                    "employeeId": s.id,
                    "name": s.name,
                    "department": s.dept,
                    "received": Double(sub.count),
                    "closed": Double(cl.count),
                    "rate": Double(cl.count) / Double(sub.count) * 100,
                    "hotValue": cl.reduce(0.0) { $0 + $1.net },
                    "pending": Double(pend.count),
                    "posIds": s.posIds
                ]
            }
            let feed: [[String: Any]] = tClosed.prefix(6).map { o in
                [
                    "id": "fd-\(o.orderId)",
                    "orderId": o.orderId,
                    "posName": o.posName,
                    "customer": o.customerName,
                    "closer": o.closerName ?? o.sellerName,
                    "at": o.firstConfirmedAt ?? o.createdAt,
                    "net": o.net
                ]
            }
            let hours: [[String: Any]] = (8...18).map { h in
                let hPrefix = String(format: "%@T%02d:", day, h)
                let sub = todayArr.filter { $0.createdAt.hasPrefix(hPrefix) }
                let cl = sub.filter(\.isConfirmed)
                return [
                    "hour": String(format: "%02d:00", h),
                    "received": Double(sub.count),
                    "closed": Double(cl.count),
                    "value": cl.reduce(0.0) { $0 + $1.net }
                ]
            }
            let shiftTotalDict: [String: Any] = [
                "received": Double(todayArr.count),
                "closed": Double(tClosed.count),
                "rate": todayArr.isEmpty ? 0.0 : (Double(tClosed.count) / Double(todayArr.count) * 100.0)
            ]
            let shiftYestDict: [String: Any] = [
                "received": Double(yestArr.count),
                "closed": Double(yClosed.count),
                "rate": yestArr.isEmpty ? 0.0 : (Double(yClosed.count) / Double(yestArr.count) * 100.0)
            ]
            let shiftPayload: [String: Any] = [
                "date": day,
                "shift": q["shift"] ?? "all",
                "hours": ["start": 8, "end": 18],
                "isToday": day == w.today,
                "syncedAt": w.syncedAt,
                "total": shiftTotalDict,
                "yesterday": shiftYestDict,
                "staff": staffRows,
                "feed": feed,
                "alerts": [] as [[String: Any]],
                "hourly": hours
            ]
            return (shiftPayload, 200)

        case "/api/reports/customers", "/api/reports/dormant":
            let term = fold((q["q"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines))
            let digits = term.filter(\.isNumber)
            let scoped = w.customers.filter { c in
                guard posIds.isEmpty || posIds.contains(c.posId) else { return false }
                guard !term.isEmpty else { return true }
                if !digits.isEmpty && (c.dialPhone.contains(digits) || c.maskedPhone.contains(digits)) { return true }
                let hay = fold("\(c.name) \(c.maskedPhone) \(c.posName) \(c.province)")
                return hay.contains(term)
            }
            let rows: [[String: Any]] = scoped.map { c in
                let m = customerMetrics(for: c.ref, in: w)
                let lastDay = m.lastOrder?.day ?? c.customerSince
                let lastSuccessDay = m.deliveredOrders.first?.day ?? lastDay
                return [
                    "posId": c.posId,
                    "posName": c.posName,
                    "phone": c.maskedPhone,
                    "name": c.name,
                    "sellerName": c.assignedName,
                    "lastOrderAt": lastDay,
                    "successOrders": Double(m.deliveredCount),
                    "successNet": m.deliveredNet,
                    "lastSuccessAt": lastSuccessDay,
                    "daysSinceSuccess": Double(c.daysSinceNote)
                ]
            }
            let totalNet = w.orders.filter { (posIds.isEmpty || posIds.contains($0.posId)) && [3, 16].contains($0.statusCode) }.reduce(0.0) { $0 + $1.net }
            return ([
                "page": 1,
                "hasMore": false,
                "total": Double(rows.count),
                "segments": ["active": Double(rows.count), "loyal": Double(max(1, rows.count / 2)), "risk": 3.0, "dormant": 4.0, "ltvTotal": totalNet],
                "groups": ["total": Double(rows.count), "never": 1.0, "30-45": 4.0, "46-60": 3.0, "61-90": 2.0, "90+": 2.0],
                "groupNets": ["30-45": (totalNet * 0.25).rounded(), "46-60": (totalNet * 0.18).rounded(), "61-90": (totalNet * 0.12).rounded(), "90+": (totalNet * 0.10).rounded()],
                "customers": rows
            ], 200)

        case "/api/app/khach-chi-tiet", "/api/reports/customers/detail", "/api/reports/customer-detail":
            let ref = q["ref"] ?? ""
            if ref == "ref_demo_locked_pos" {
                return (["error": "Bạn không có quyền xem khách POS này."], 403)
            }
            let canonicalRef = canonicalCustomerRef(ref)
            let phoneParam = q["phone"] ?? ""
            let posParam = q["posId"] ?? ""
            let c = w.customers.first {
                $0.ref == canonicalRef || ("live:\($0.posId):\($0.maskedPhone)" == canonicalRef) || ($0.maskedPhone == phoneParam && (posParam.isEmpty || $0.posId == posParam)) || ($0.dialPhone == phoneParam)
            } ?? w.customers.first { posParam.isEmpty || $0.posId == posParam } ?? w.customers[0]

            // Q6 + D2 (17/12/2026): Sắp đơn mới nhất ở đầu danh sách (createdAt giảm dần), `successRank` và `successNet` ("Tổng chi tiêu")
            // CHỈ tính trên các đơn đã giao thành công ([3, 16]), cùng quy tắc 100% với số lần mua (`0 lần mua` -> `0 đ`).
            let cOrders = w.orders
                .filter { $0.customerRef == c.ref }
                .sorted { $0.createdAt > $1.createdAt }
            let closed = cOrders.filter(\.isConfirmed)
            let deliveredChronological = cOrders
                .filter { [3, 16].contains($0.statusCode) }
                .sorted { $0.createdAt < $1.createdAt }
            let successRankById: [String: Int] = Dictionary(
                uniqueKeysWithValues: deliveredChronological.enumerated().map { ($0.element.id, $0.offset + 1) }
            )
            let deliveredNet = deliveredChronological.reduce(0.0) { $0 + $1.net }
            let baseCallLogs = w.calls
                .filter { $0.customerRef == c.ref }
                .sorted { $0.createdAt > $1.createdAt }
                .map { cl in
                    API.OrderCallLog(
                        id: cl.id,
                        user_id: cl.authorName,
                        outcome: cl.outcome,
                        kenh: cl.channel,
                        content: cl.message,
                        created_at: cl.createdAt
                    )
                }
            // Lần 6 #1: Gộp ngay cuộc gọi vừa ghi trên máy (`CallDraftStore`) vào kết quả chi tiết khách của DemoWorld.
            let mergedCallLogs = LocalCallLedger.mergedCustomerCallLogs(
                serverCalls: baseCallLogs,
                customerRef: c.ref,
                posId: c.posId,
                maskedPhone: c.maskedPhone
            )

            let custStatsDict: [String: Any] = [
                "name": c.name,
                "sellerName": c.assignedName,
                "orders": Double(cOrders.count),
                "closedOrders": Double(closed.count),
                "successOrders": Double(deliveredChronological.count),
                "successNet": deliveredNet,
                "averageOrder": deliveredChronological.isEmpty ? 0.0 : (deliveredNet / Double(deliveredChronological.count)).rounded(),
                "returnedOrders": Double(cOrders.filter(\.isReturned).count),
                "cancelledOrders": Double(cOrders.filter(\.isCancelled).count),
                "firstOrderAt": cOrders.last?.day ?? c.customerSince,
                "lastOrderAt": cOrders.first?.day ?? w.today,
                "lastSuccessAt": deliveredChronological.last?.day ?? closed.first?.day ?? w.today
            ]
            let custNotes: [String] = Array(mergedCallLogs.prefix(3)).map { "[\($0.user_id ?? c.assignedName)] \($0.content ?? "")" }
            let custProfileDict: [String: Any] = [
                "address": c.address,
                "province": c.province,
                "customerSince": c.customerSince,
                "tags": c.tags,
                "notes": custNotes,
                "sources": Array(Set(cOrders.map(\.source))),
                "marketers": Array(Set(cOrders.compactMap(\.marketerName)))
            ]
            let custOrdersArr: [[String: Any]] = cOrders.map { o in
                let itemsArr: [[String: Any]] = o.items.map { it in
                    ["name": it.name, "quantity": it.quantity, "price": it.price, "discount": it.discount, "total": it.total, "bonus": it.bonus]
                }
                let rankVal: Any = successRankById[o.id] ?? NSNull()
                return [
                    "id": o.id,
                    "sourceOrderId": o.orderId,
                    "createdAt": o.createdAt,
                    "statusCode": o.statusCode,
                    "statusName": o.statusName,
                    "sellerName": o.sellerName,
                    "closerName": o.closerName as Any? ?? NSNull(),
                    "confirmedAt": o.firstConfirmedAt as Any? ?? NSNull(),
                    "deliveredAt": o.deliveredAt as Any? ?? NSNull(),
                    "gross": o.gross,
                    "net": o.net,
                    "note": "Giao giờ hành chính",
                    "successRank": rankVal,
                    "items": itemsArr
                ]
            }
            let custCallsArr: [[String: Any]] = mergedCallLogs.map { cl in
                ["id": cl.id, "user_id": cl.user_id ?? c.assignedName, "outcome": cl.outcome, "kenh": cl.kenh ?? "sim", "content": cl.content ?? "", "created_at": cl.created_at]
            }
            let custDial = evaluateDemoDialAccess(w: w, customerRef: c.ref, fallbackSellerId: c.assignedSellerId)
            var custStatsWithHolder = custStatsDict
            custStatsWithHolder["sellerName"] = custDial.holderName
            let custDetailPayload: [String: Any] = [
                "phone": c.maskedPhone,
                "maskedPhone": c.maskedPhone,
                "phoneRef": c.ref,
                "customerId": c.ref,
                "posId": c.posId,
                "posName": c.posName,
                "callLogsAvailable": true,
                "stats": custStatsWithHolder,
                "profile": custProfileDict,
                "orders": custOrdersArr,
                "calls": custCallsArr,
                "canDial": custDial.canDial,
                "holderCode": custDial.holderCode,
                "holderName": custDial.holderName,
                "goiCapQuyenEnabled": custDial.flagEnabled,
                "canManageCallGrant": custDial.canManage,
                "grantedUntil": custDial.grantedUntil as Any? ?? NSNull()
            ]
            return (custDetailPayload, 200)

        case "/api/reports/batches":
            let cur = filterOrders(w.orders, posIds: posIds, start: start, end: end)
            let batches: [[String: Any]] = activePosList.flatMap { p in
                w.staffList.filter { $0.teamKey == "sale" || $0.teamKey == "cskh" }.compactMap { s in
                    let sub = cur.filter { $0.posId == p.id && $0.sellerId == s.id }
                    guard !sub.isEmpty else { return nil }
                    let cl = sub.filter(\.isConfirmed)
                    let buyers = Double(Set(cl.map(\.customerRef)).count)
                    let rec = Double(max(sub.count, Int(buyers) + 2))
                    return [
                        "posId": p.id,
                        "posName": p.name,
                        "month": w.ym,
                        "sellerId": s.id,
                        "sellerName": s.name,
                        "received": rec,
                        "buyers": buyers,
                        "repeatBuyers": max(0, buyers - 1),
                        "buyRate": rec > 0 ? (buyers / rec * 100) : 0,
                        "orders": Double(cl.count),
                        "net": cl.reduce(0.0) { $0 + $1.net }
                    ]
                }
            }
            return (["batches": batches], 200)

        case "/api/prefs/metrics":
            return ([
                "settings": ["rateBase": "created", "returnBase": "shipped", "success": "delivered"],
                "own": true
            ], 200)

        case "/api/app/modules":
            return ([
                "modules": [
                    ["id": "hr", "title": "Nhân sự MEGATECH", "subtitle": "15 nhân sự mẫu · 0 đề xuất trễ hạn", "icon": "person.crop.rectangle.stack.fill", "status": "ok", "badge": 0]
                ]
            ], 200)

        case "/api/sync/pos":
            if method == "POST" { return (["ok": true, "records": 142], 200) }
            let rows = w.posList.map { p -> [String: Any] in
                [
                    "posId": p.id,
                    "records": p.records,
                    "lastSyncAt": w.syncedAt,
                    "status": "ok",
                    "errors24h": 0
                ]
            }
            return (rows, 200)

        case "/api/config":
            return ([
                "alert": ["enabled": true, "threshold": 30, "minReceived": 10, "cooldownMinutes": 60, "shiftStart": "08:00", "shiftEnd": "21:00", "repeat": false, "chatId": "", "employeeIds": []],
                "shops": w.posList.map { ["id": $0.id, "name": $0.name, "shopId": $0.id, "status": "ok", "lastSyncAt": w.syncedAt] }
            ], 200)

        case "/api/marketing-teams":
            let mktStaff = w.staffList.filter { $0.teamKey == "mkt" }
            return ([
                "teams": [
                    ["id": "tm-1", "name": "Team MKT Nông nghiệp 1", "memberIds": ["mkt-1", "mkt-2"]],
                    ["id": "tm-2", "name": "Team MKT Thủy sản 2", "memberIds": ["mkt-3", "mkt-4"]]
                ],
                "people": mktStaff.map { ["id": $0.id, "name": $0.name, "department": "Marketing", "active": true, "marketer": true] }
            ], 200)

        case "/api/staff-settings":
            return (["items": w.staffList.map { ["userId": $0.id, "shiftStart": 8, "shiftEnd": 17] }], 200)

        case "/api/users":
            return ([
                ["id": "owner-demo", "email": "demo@megatech.test", "name": "Nguyễn Minh Mẫu · NV100", "role": "owner", "disabled": false, "lastLoginAt": w.morningLoginAt, "title": "Chủ hệ thống", "views": [], "posIds": [], "team": "all"]
            ], 200)

        case "/api/audit":
            return (["items": [], "total": 0, "page": 1, "labels": [:], "groups": []], 200)

        case "/api/recruit/candidates":
            return (["candidates": [], "statusLabels": [:], "sources": []], 200)

        case "/api/sat/hr/overview":
            return ([
                "from": w.monthStart,
                "to": w.today,
                "total": ["start": 14, "end": 15, "joined": 1, "left": 0, "turnover": 0.0],
                "probation": 1,
                "unplaced": 0,
                "pending": 0,
                "offices": [
                    ["id": "hcm", "name": "Trụ sở TP.HCM", "headcount": 10, "joined": 1, "left": 0, "probation": 1],
                    ["id": "ct", "name": "Chi nhánh Cần Thơ", "headcount": 5, "joined": 0, "left": 0, "probation": 0]
                ],
                "departments": [
                    ["id": "d-sale", "name": "Khối Sale", "kind": "board", "headcount": 4, "joined": 0, "left": 0, "turnover": 0.0],
                    ["id": "d-cskh", "name": "Khối CSKH", "kind": "board", "headcount": 4, "joined": 0, "left": 0, "turnover": 0.0],
                    ["id": "d-mkt", "name": "Khối Marketing", "kind": "board", "headcount": 4, "joined": 1, "left": 0, "turnover": 0.0],
                    ["id": "d-vd", "name": "Khối Vận đơn & Kho", "kind": "board", "headcount": 3, "joined": 0, "left": 0, "turnover": 0.0]
                ],
                "series": [
                    ["month": w.ym, "headcount": 15, "joined": 1, "left": 0]
                ],
                // 29/12: danh sách khớp số trên thẻ (1 người vào trong kỳ, đang thử việc), để ô Tuyển mới mở ra đúng 1 dòng.
                "joined": [["employee_id": "hr-demo-12", "name": "Nhân sự Mẫu 12", "day": w.today, "department": "Khối Marketing", "office": "Trụ sở TP.HCM"]],
                "left": []
            ], 200)

        case "/api/sat/hr/people":
            // Số ảo: 15 người đang làm, khớp Tổng quan (chi nhánh 10 + 5, khối 4/4/4/3, 1 người thử việc vào trong kỳ).
            let khoi = ["d-sale", "d-sale", "d-sale", "d-sale", "d-cskh", "d-cskh", "d-cskh", "d-cskh", "d-mkt", "d-mkt", "d-mkt", "d-mkt", "d-vd", "d-vd", "d-vd"]
            let tenKhoi = ["d-sale": "Nhân viên Sale", "d-cskh": "Nhân viên CSKH", "d-mkt": "Nhân viên Marketing", "d-vd": "Nhân viên Vận đơn"]
            let nguoi: [[String: Any]] = khoi.enumerated().map { i, d in
                let so = i + 1
                let moi = so == 12
                return [
                    "id": String(format: "hr-demo-%02d", so), "code": "NV\(200 + so)", "full_name": String(format: "Nhân sự Mẫu %02d", so),
                    "office_id": [1, 2, 6, 7, 11].contains(so) ? "ct" : "hcm",
                    "status": moi ? "thu_viec" : "chinh_thuc", "status_label": moi ? "Thử việc" : "Chính thức",
                    "joined_on": moi ? w.today : "2025-03-01", "department_id": d, "role_label": tenKhoi[d] ?? "", "placed": true
                ]
            }
            return ([
                "offices": [["id": "hcm", "name": "Trụ sở TP.HCM"], ["id": "ct", "name": "Chi nhánh Cần Thơ"]],
                "departments": [
                    ["id": "d-sale", "name": "Khối Sale", "kind": "board"], ["id": "d-cskh", "name": "Khối CSKH", "kind": "board"],
                    ["id": "d-mkt", "name": "Khối Marketing", "kind": "board"], ["id": "d-vd", "name": "Khối Vận đơn & Kho", "kind": "board"]
                ],
                "people": nguoi
            ], 200)

        case "/api/app/khach-goi":
            let ref = q["ref"] ?? ""
            guard let c = w.customers.first(where: { $0.ref == ref || "live:\($0.posId):\($0.maskedPhone)" == ref }) else {
                return (["error": "Mã tham chiếu khách không hợp lệ."], 400)
            }
            let access = evaluateDemoDialAccess(w: w, customerRef: c.ref, fallbackSellerId: c.assignedSellerId)
            guard access.canDial else {
                return ([
                    "error": "Chỉ người đang cầm khách hoặc cấp trên mới gọi được. Khách do \(access.holderCode) đang cầm.",
                    "holderCode": access.holderCode,
                    "holderName": access.holderName
                ], 403)
            }
            return ([
                "dialPhone": c.dialPhone,
                "maskedPhone": c.maskedPhone,
                "holderCode": access.holderCode,
                "holderName": access.holderName
            ], 200)

        case "/api/app/goi-quyen":
            guard isGoiCapQuyenEnabled else {
                return (["error": "Tính năng chưa mở."], 404)
            }
            return handleDemoCallDelegation(w: w, method: method, q: q, body: body)

        case "/api/app/nhat-ky-xuat":
            return (["ok": true], 200)

        default:
            return (["ok": true], 200)
        }
    }

    // MARK: - Vận đơn Aggregation Helpers

    private static let allCarrierKeys = ["VTP", "SPX", "J&T", "GHN", "GHTK", "Khác"]

    private static func makeCarrierStatRow(carrier: String, orders: [OrderSpec]) -> [String: Any] {
        let count = Double(orders.count)
        let shipping = Double(orders.filter { $0.statusCode == 2 }.count)
        let delivered = Double(orders.filter(\.isDelivered).count)
        let returned = Double(orders.filter(\.isReturned).count)
        return [
            "carrier": carrier,
            "orders": count,
            "shipping": shipping,
            "delivered": delivered,
            "returned": returned,
            "cancelled": 0.0,
            "net": orders.reduce(0.0) { $0 + $1.net },
            "tagVtp": carrier == "VTP" ? count : 0.0,
            "tagSpx": carrier == "SPX" ? count : 0.0
        ]
    }

    private static func buildCarriersPayload(_ shipped: [OrderSpec]) -> [String: Any] {
        let rows: [[String: Any]] = allCarrierKeys.map { cKey in
            makeCarrierStatRow(carrier: cKey, orders: shipped.filter { ($0.carrierKey ?? "Khác") == cKey })
        }
        var total = makeCarrierStatRow(carrier: "Tổng", orders: shipped)
        total["tagVtp"] = Double(shipped.filter { $0.carrierKey == "VTP" }.count)
        total["tagSpx"] = Double(shipped.filter { $0.carrierKey == "SPX" }.count)
        return ["rows": rows, "total": total]
    }

    private static func buildSentTodayPayload(w: World, posIds: [String]) -> [String: Any] {
        let tShipped = filterOrders(w.orders, posIds: posIds, start: w.today, end: w.today).filter(\.isShipped)
        let yShipped = filterOrders(w.orders, posIds: posIds, start: w.yesterday, end: w.yesterday).filter(\.isShipped)
        let carriers: [[String: Any]] = allCarrierKeys.map { cKey in
            [
                "carrier": cKey,
                "today": Double(tShipped.filter { ($0.carrierKey ?? "Khác") == cKey }.count),
                "yesterday": Double(yShipped.filter { ($0.carrierKey ?? "Khác") == cKey }.count)
            ]
        }
        return [
            "day": w.today,
            "until": w.untilHHMM,
            "today": Double(tShipped.count),
            "yesterday": Double(yShipped.count),
            "carriers": carriers
        ]
    }

    /// Bản 26 F2: đúng dạng máy chủ đang chạy: monthByDay, periodByDay là MẢNG dòng ngày, cột J&T tên `jt`, không có dòng tổng.
    private static func buildDayCarrierMatrix(_ shipped: [OrderSpec]) -> [[String: Any]] {
        let days = Array(Set(shipped.map(\.day))).sorted(by: >)
        func row(day: String, sub: [OrderSpec]) -> [String: Any] {
            [
                "day": day,
                "vtp": Double(sub.filter { $0.carrierKey == "VTP" }.count),
                "spx": Double(sub.filter { $0.carrierKey == "SPX" }.count),
                "jt": Double(sub.filter { $0.carrierKey == "J&T" }.count),
                "ghn": Double(sub.filter { $0.carrierKey == "GHN" }.count),
                "ghtk": Double(sub.filter { $0.carrierKey == "GHTK" }.count),
                "other": Double(sub.filter { ($0.carrierKey ?? "Khác") == "Khác" }.count),
                "total": Double(sub.count),
                "net": sub.reduce(0.0) { $0 + $1.net }
            ]
        }
        return days.map { d in row(day: d, sub: shipped.filter { $0.day == d }) }
    }

    private static func makeOtherPartners(_ otherOrders: [OrderSpec]) -> [[String: Any]] {
        var counts: [String: Int] = [:]
        for o in otherOrders {
            let name = o.carrierName ?? "Chưa ghi tên hãng trên Pancake"
            counts[name, default: 0] += 1
        }
        return counts.sorted { $0.value > $1.value }.map { ["name": $0.key, "orders": Double($0.value)] }
    }

    // MARK: - P2 Marketing Cost / ZBS Alert Alignment & S16 Call Permission Helpers

    private static func marketerPeriodCost(staff: StaffSpec, dayCount: Int, activePosCount: Int, totalPosCount: Int) -> Double {
        let posRatio = Double(activePosCount) / Double(max(1, totalPosCount))
        let daily = max(10_000.0, (((staff.adCostMonth / 30.0) * posRatio) / 1_000.0).rounded() * 1_000.0)
        let clampedDays = max(1, min(31, dayCount))
        return daily * Double(clampedDays)
    }

    struct ZbsAlertSnapshot {
        let todayShippedCount: Int
        let todayShippedNetText: String
        let todayReturnedCount: Int
        let todayCancelledCount: Int
        let monthShippedCount: Int
        let monthShippedNetText: String
        let oxyMonthShippedCount: Int
        let oxyMonthShippedNetText: String
        let oxyMonthReturnedCount: Int
        let oxyMonthReturnRateText: String
        let oxyMonthUnconfirmedCount: Int
        let todayRoasText: String
        let todayUnconfirmedCount: Int
        let todayCskhCallCount: Int
        let todayCskhClosedCount: Int
        let todayCskhClosedNetText: String
        let customer01LastOrderText: String
    }

    private struct CustomerMetricsSnapshot {
        let allOrders: [OrderSpec]
        let deliveredOrders: [OrderSpec]
        var createdCount: Int { allOrders.count }
        var deliveredCount: Int { deliveredOrders.count }
        var deliveredNet: Double { deliveredOrders.reduce(0.0) { $0 + $1.net } }
        var lastOrder: OrderSpec? { allOrders.first }
    }

    private static func canonicalCustomerRef(_ ref: String) -> String {
        if ref == "ref_demo_svg_01" { return "ref_demo_01" }
        return ref
    }

    private static func customerMetrics(for ref: String, in w: World) -> CustomerMetricsSnapshot {
        let canonical = canonicalCustomerRef(ref)
        let allOrders = w.orders
            .filter { $0.customerRef == canonical }
            .sorted { $0.createdAt > $1.createdAt }
        let delivered = allOrders.filter { [3, 16].contains($0.statusCode) }
        return CustomerMetricsSnapshot(allOrders: allOrders, deliveredOrders: delivered)
    }

    static func orderStatusName(pk: String) -> String? {
        let w = buildWorld()
        return w.orders.first { $0.id == pk || $0.orderId == pk }?.statusName
    }

    static func customerCardSummary(ref: String) -> String {
        let w = buildWorld()
        let m = customerMetrics(for: ref, in: w)
        return "\(Fmt.int(Double(m.createdCount))) đơn tạo · \(Fmt.shortMoney(m.deliveredNet))"
    }

    static func todayPosSnapshot() -> (title: String, revenue: String, orders: String, delta: String) {
        let w = buildWorld()
        let todayClosed = filterOrders(w.orders, posIds: [], start: w.today, end: w.today).filter(\.isConfirmed)
        let yestClosed = filterOrders(w.orders, posIds: [], start: w.yesterday, end: w.yesterday).filter(\.isConfirmed)
        let curNet = todayClosed.reduce(0.0) { $0 + $1.net }
        let prevNet = yestClosed.reduce(0.0) { $0 + $1.net }
        let todayAll = filterOrders(w.orders, posIds: [], start: w.today, end: w.today).filter { !$0.isCancelled }
        let closeRate = todayAll.isEmpty ? 0.0 : (Double(todayClosed.count) / Double(todayAll.count) * 100.0)
        let deltaText = Fmt.reasonableDelta(curNet, prevNet).map { "\($0) so với hôm qua" } ?? "Tỷ lệ chốt \(Fmt.pct(closeRate))"
        return (
            title: "Tất cả POS · Hôm nay",
            revenue: Fmt.money(curNet),
            orders: "\(Fmt.int(Double(todayClosed.count))) đơn chốt",
            delta: deltaText
        )
    }

    static func zbsAlertSnapshot() -> ZbsAlertSnapshot {
        let w = buildWorld()
        let todayOrders = filterOrders(w.orders, posIds: [], start: w.today, end: w.today)
        let todayShipped = todayOrders.filter(\.isShipped)
        let todayShippedNet = todayShipped.reduce(0.0) { $0 + $1.net }
        let todayReturned = todayShipped.filter(\.isReturned).count
        let todayCancelled = todayOrders.filter(\.isCancelled).count

        let monthShipped = filterOrders(w.orders, posIds: [], start: w.monthStart, end: w.today).filter(\.isShipped)
        let monthShippedNet = monthShipped.reduce(0.0) { $0 + $1.net }

        let oxyMonthOrders = filterOrders(w.orders, posIds: ["oxytetra"], start: w.monthStart, end: w.today)
        let oxyMonthShipped = oxyMonthOrders.filter(\.isShipped)
        let oxyMonthShippedNet = oxyMonthShipped.reduce(0.0) { $0 + $1.net }
        let oxyMonthReturned = oxyMonthShipped.filter(\.isReturned).count
        let oxyReturnPct = oxyMonthShipped.isEmpty ? 0.0 : (Double(oxyMonthReturned) / Double(oxyMonthShipped.count) * 100.0)
        let oxyMonthUnconfirmed = oxyMonthOrders.filter { !$0.isConfirmed && !$0.isCancelled }.count

        let todayMktNet = todayOrders.filter { $0.isFromMkt && $0.isConfirmed }.reduce(0.0) { $0 + $1.net }
        let todayMktCost = w.staffList.filter { $0.teamKey == "mkt" }.reduce(0.0) {
            $0 + marketerPeriodCost(staff: $1, dayCount: 1, activePosCount: w.posList.count, totalPosCount: w.posList.count)
        }
        let todayRoas = todayMktCost > 0 ? Fmt.roas(todayMktNet / todayMktCost) : "—"
        let todayUnconfirmed = todayOrders.filter { !$0.isConfirmed && !$0.isCancelled }.count
        // G3.3 (Lần 8 — 18/12/2026): Tin nhắn báo cáo đội CSKH chỉ đếm cuộc gọi của nhân viên CSKH, tuyệt đối KHÔNG cộng cuộc gọi do tài khoản chủ (`owner-demo` / `NV100`) tự ghi.
        let cskhStaffIds = Set(w.staffList.filter { $0.teamKey == "cskh" }.map(\.id))
        let cskhStaffCodes = Set(w.staffList.filter { $0.teamKey == "cskh" }.map { $0.code.uppercased() })
        let localCskhStaffCalls = LocalCallLedger.calls(in: w.today, end: w.today, posIds: []).filter { c in
            if LocalCallLedger.isOwnerAccount(authorId: c.authorId, name: c.authorName, me: nil) { return false }
            if let aid = c.authorId, cskhStaffIds.contains(aid) { return true }
            if let code = Fmt.cleanPerson(c.authorName ?? "").code?.uppercased(), cskhStaffCodes.contains(code) { return true }
            return false
        }
        let todayCskhCalls = filterCalls(w.calls, posIds: [], start: w.today, end: w.today).count
            + localCskhStaffCalls.count
        let todayCskhClosed = todayOrders.filter { $0.team == "cskh" && $0.isConfirmed }
        let todayCskhClosedNet = todayCskhClosed.reduce(0.0) { $0 + $1.net }
        let cust01Metrics = customerMetrics(for: "ref_demo_01", in: w)
        let cust01LastOrderText: String = {
            if let last = cust01Metrics.lastOrder {
                let stamp = Fmt.recentOrderStamp(last.createdAt) ?? Fmt.day(last.day)
                return "\(stamp) · \(Fmt.shortMoney(last.net))"
            }
            return "—"
        }()

        return ZbsAlertSnapshot(
            todayShippedCount: todayShipped.count,
            todayShippedNetText: Fmt.short(todayShippedNet),
            todayReturnedCount: todayReturned,
            todayCancelledCount: todayCancelled,
            monthShippedCount: monthShipped.count,
            monthShippedNetText: Fmt.short(monthShippedNet),
            oxyMonthShippedCount: oxyMonthShipped.count,
            oxyMonthShippedNetText: Fmt.short(oxyMonthShippedNet),
            oxyMonthReturnedCount: oxyMonthReturned,
            oxyMonthReturnRateText: Fmt.pct(oxyReturnPct),
            oxyMonthUnconfirmedCount: oxyMonthUnconfirmed,
            todayRoasText: todayRoas,
            todayUnconfirmedCount: todayUnconfirmed,
            todayCskhCallCount: todayCskhCalls,
            todayCskhClosedCount: todayCskhClosed.count,
            todayCskhClosedNetText: Fmt.short(todayCskhClosedNet),
            customer01LastOrderText: cust01LastOrderText
        )
    }

    private struct DemoDialEvaluation {
        let canDial: Bool
        let canManage: Bool
        let flagEnabled: Bool
        let holderId: String
        let holderCode: String
        let holderName: String
        let grantedUntil: String?
    }

    private static func currentActorUserIdAndName(w: World) -> (userId: String, name: String, isSuperior: Bool) {
        switch currentDemoActor {
        case "holder":
            let s = w.staffList.first { $0.id == "cskh-1" }
            return ("cskh-1", s?.name ?? "NV905 - Nguyễn Minh Tâm", false)
        case "colleague":
            let s = w.staffList.first { $0.id == "cskh-2" }
            return ("cskh-2", s?.name ?? "NV906 - Phạm Thị Mai", false)
        case "leader":
            return ("leader-cskh-1", "NV915 - Trưởng nhóm CSKH", true)
        default:
            return ("owner-demo", "Nguyễn Minh Mẫu · NV100", true)
        }
    }

    private static func evaluateDemoDialAccess(w: World, customerRef: String, fallbackSellerId: String) -> DemoDialEvaluation {
        let flag = isGoiCapQuyenEnabled
        let actor = currentActorUserIdAndName(w: w)
        lock.lock()
        let transferredId = _demoTransferredHolders[customerRef]
        let nowIso = w.syncedAt
        let activeGrant = flag ? _demoGrants.first(where: { g in
            !g.revoked && g.customerRef == customerRef && g.recipientUserId == actor.userId && (g.expiresAt == nil || g.expiresAt! >= nowIso)
        }) : nil
        lock.unlock()

        let custAssigned = w.customers.first { $0.ref == customerRef }?.assignedSellerId ?? fallbackSellerId
        let holderId = transferredId ?? custAssigned
        let holderStaff = w.staffList.first { $0.id == holderId }
        let holderCode = holderStaff?.code ?? "NV901"
        let holderName = holderStaff?.name ?? "NV901 - NV Mẫu 1"

        let isHolder = (actor.userId == holderId)
        let isHolderOrSuperior = isHolder || actor.isSuperior
        let canDial = isHolderOrSuperior || (activeGrant != nil)
        return DemoDialEvaluation(
            canDial: canDial,
            canManage: isHolderOrSuperior,
            flagEnabled: flag,
            holderId: holderId,
            holderCode: holderCode,
            holderName: holderName,
            grantedUntil: activeGrant?.expiresAt ?? (activeGrant != nil ? "until_revoked" : nil)
        )
    }

    private static func handleDemoCallDelegation(w: World, method: String, q: [String: String], body: [String: Any]) -> ([String: Any], Int) {
        let actor = currentActorUserIdAndName(w: w)
        let nowIso = w.syncedAt
        let eligibleStaff: [[String: Any]] = w.staffList
            .filter { ($0.teamKey == "sale" || $0.teamKey == "cskh") && $0.id != actor.userId }
            .map { s in
                [
                    "userId": s.id,
                    "name": s.name,
                    "code": s.code,
                    "role": "staff",
                    "hasPosAccount": true
                ]
            }

        func grantDict(_ g: DemoGrantItem) -> [String: Any] {
            [
                "id": g.id,
                "posId": g.posId,
                "posName": g.posName,
                "customerRef": g.customerRef,
                "customerId": g.customerRef,
                "customerName": g.customerName,
                "maskedPhone": g.maskedPhone,
                "grantedByUserId": g.grantedByUserId,
                "grantedByName": g.grantedByName,
                "recipientUserId": g.recipientUserId,
                "recipientName": g.recipientName,
                "duration": g.duration,
                "createdAt": g.createdAt,
                "expiresAt": g.expiresAt as Any? ?? NSNull()
            ]
        }

        if method == "GET" {
            lock.lock()
            let active = _demoGrants.filter { !$0.revoked && ($0.expiresAt == nil || $0.expiresAt! >= nowIso) }
            lock.unlock()
            let byMe = active.filter { $0.grantedByUserId == actor.userId }.map(grantDict)
            let toMe = active.filter { $0.recipientUserId == actor.userId }.map(grantDict)
            return ([
                "enabled": true,
                "grantedByMe": byMe,
                "grantedToMe": toMe,
                "eligibleStaff": eligibleStaff,
                "notifications": []
            ], 200)
        }

        let action = (body["action"] as? String) ?? ""
        let cRefInput = (body["customerRef"] as? String) ?? ""
        let orderPk = (body["orderId"] as? String) ?? ""
        let resolvedCust: CustomerSpec? = {
            if !cRefInput.isEmpty, let found = w.customers.first(where: { $0.ref == cRefInput }) { return found }
            if !orderPk.isEmpty, let ord = w.orders.first(where: { $0.id == orderPk || $0.orderId == orderPk }) {
                return w.customers.first(where: { $0.ref == ord.customerRef })
            }
            return w.customers.first
        }()

        if action == "grant" {
            guard let cust = resolvedCust else { return (["error": "Không tìm thấy khách."], 400) }
            let eval = evaluateDemoDialAccess(w: w, customerRef: cust.ref, fallbackSellerId: cust.assignedSellerId)
            guard eval.canManage else { return (["error": "Chỉ người đang cầm khách hoặc cấp trên mới cấp quyền gọi được."], 403) }
            let recId = (body["recipientUserId"] as? String) ?? ""
            guard let rec = w.staffList.first(where: { $0.id == recId }) else { return (["error": "Thiếu người nhận."], 400) }
            let duration = (body["duration"] as? String) ?? "today"
            let expiresAt: String? = {
                switch duration {
                case "today": return "\(w.today)T23:59:59+07:00"
                case "7d": return "\(VNDate.string(VNDate.add(7, to: w.anchorNow)))T23:59:59+07:00"
                default: return nil
                }
            }()
            let newItem = DemoGrantItem(
                id: "grant-\(UUID().uuidString.prefix(8))",
                posId: cust.posId,
                posName: cust.posName,
                customerRef: cust.ref,
                customerName: cust.name,
                maskedPhone: cust.maskedPhone,
                grantedByUserId: actor.userId,
                grantedByName: actor.name,
                recipientUserId: rec.id,
                recipientName: rec.name,
                duration: duration,
                createdAt: nowIso,
                expiresAt: expiresAt,
                revoked: false
            )
            lock.lock()
            _demoGrants.insert(newItem, at: 0)
            lock.unlock()
            return (["ok": true, "grant": grantDict(newItem)], 200)
        }

        if action == "revoke" {
            let grantId = (body["grantId"] as? String) ?? ""
            lock.lock()
            defer { lock.unlock() }
            guard let idx = _demoGrants.firstIndex(where: { $0.id == grantId }) else {
                return (["error": "Không tìm thấy quyền gọi."], 404)
            }
            _demoGrants[idx].revoked = true
            return (["ok": true, "grant": grantDict(_demoGrants[idx])], 200)
        }

        if action == "transfer" {
            guard let cust = resolvedCust else { return (["error": "Không tìm thấy khách."], 400) }
            let eval = evaluateDemoDialAccess(w: w, customerRef: cust.ref, fallbackSellerId: cust.assignedSellerId)
            guard eval.canManage else { return (["error": "Chỉ người đang cầm khách hoặc cấp trên mới chuyển khách được."], 403) }
            let recId = (body["recipientUserId"] as? String) ?? ""
            let reason = ((body["reason"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !reason.isEmpty else { return (["error": "Phải nhập lý do chuyển khách."], 400) }
            guard let rec = w.staffList.first(where: { $0.id == recId }) else { return (["error": "Thiếu người nhận."], 400) }
            lock.lock()
            _demoTransferredHolders[cust.ref] = rec.id
            lock.unlock()
            return ([
                "ok": true,
                "posId": cust.posId,
                "newHolderCode": rec.code,
                "newHolderName": rec.name
            ], 200)
        }

        return (["error": "Thao tác không hợp lệ."], 400)
    }
}
#endif
#if DEBUG  // Bản 25: mẫu số ảo và lỗi giả chỉ có trong bản Debug (Release không có DemoMode).

/// Bản 25: câu mẫu mốc giờ Cuộc gọi cho demo (số ảo). MEGATECH_DEMO_MOC = 0 (không có), 1…6 (câu mẫu), mặc định 1.
enum DemoMoc {
    static let mau: [[String: Any]] = [
        ["chu": "Đã đếm tới 14:05", "muc": "thuong", "luc": "14:05", "giai": "Số cuộc gọi tính tới lúc web lấy lần gần nhất."],
        ["chu": "Đã đếm tới 13:02 · web đang lấy trễ", "muc": "chu-y", "luc": "13:02", "giai": "Web lấy số trễ hơn thường lệ. Số sẽ tự cập nhật khi web lấy xong."],
        ["chu": "Đã đếm tới 13:35, trừ 3 người web chưa lấy được", "muc": "chu-y", "luc": "13:35", "nguoi": 3, "giai": "Ba người này chưa có số mới. Tên của họ có chữ nhỏ ở dưới."],
        ["chu": "Số còn thiếu · web mới lấy xong 19/57 người", "muc": "chu-y", "nguoi": 38, "giai": "Web đang lấy số từng người. Số trên thẻ còn thấp hơn thật."],
        ["chu": "Web chưa lấy đủ số hôm nay", "muc": "la-moi", "giai": "Mức lạ: app coi như mức thường."],
        ["chu": "Đã đếm xong tới 18:00", "muc": "tot", "luc": "18:00", "giai": "Đã lấy đủ số của mọi người tới 18:00."]
    ]
    static let duoiTen = ["web mới lấy tới 13:05", "web chưa lấy đủ số"]
    static var so: Int { Int(ProcessInfo.processInfo.environment["MEGATECH_DEMO_MOC"] ?? "1") ?? 1 }
    static var coMoc: Bool { (1...mau.count).contains(so) }
    static var duToi: [String: Any]? { coMoc ? mau[so - 1] : nil }
}

/// Bản 25: lỗi giả cho /api/reports/pancake-ref trong demo.
enum DemoRefLoi {
    nonisolated(unsafe) static var lan = 0
    private static let khoa = NSLock()
    static func ma() -> Int? {
        guard let v = ProcessInfo.processInfo.environment["MEGATECH_DEMO_REF_LOI"] else { return nil }
        khoa.lock(); lan += 1; let n = lan; khoa.unlock()
        print("[DTCT] demo pancake-ref luot \(n)")
        switch v {
        case "mai": return 503
        case "403": return 403
        case "tu2": return n >= 2 ? 503 : nil
        default: return n <= (Int(v) ?? 0) ? 503 : nil
        }
    }
}
#endif

#if DEBUG
/// Bản 26 F3: đếm lượt giả "kỳ dài đang tính" (chỉ bản Debug, số ảo).
enum DemoKyDai {
    nonisolated(unsafe) private static var da = 0
    private static let khoa = NSLock()
    static func conCho() -> Bool {
        guard let n = ProcessInfo.processInfo.environment["MEGATECH_DEMO_KY_DAI"].flatMap(Int.init), n > 0 else { return false }
        khoa.lock(); defer { khoa.unlock() }
        da += 1
        return da <= n
    }
}
#endif
#if DEBUG
import Foundation

// Voucher điện tử số ảo (02/01/2027). Repo công khai: mã "AO27-…", tên "Khách Mẫu", số đã che. Mức giảm ảo, không phải chương trình thật.
// Ảnh hai mặt app tự vẽ (VdtAnhMau). Giữ trạng thái trong bộ nhớ của lần chạy. Gọi từ VoucherDemo.reply.
// MEGATECH_PHAM_VI không có mục "voucher" (vd. nv-sale): 403 như tài khoản không được mở trang voucher, phần điện tử ẩn.
enum VdtDemo {
    static let homNay = "2027-01-02"
    static let dau = "AO27-"
    private static let lock = NSLock()
    private struct Kh { let ref, ten, sdt, pos, tenPos: String }
    private static let kh = [Kh(ref: "ref-ao-1", ten: "Khách Mẫu 1", sdt: "090•••111", pos: "pos-a", tenPos: "Cửa hàng mẫu A"),
                             Kh(ref: "ref-ao-2", ten: "Khách Mẫu 2", sdt: "090•••222", pos: "pos-b", tenPos: "Cửa hàng mẫu B")]
    private struct V {
        let to, ma: String; let khRef: String?; let khach, sdt, tenPos: String; var tt: String; let ngay, gio: String
        var saiKhach = false; var don: String? = nil; var ai = "CSKH Mẫu 1"; var ngoaiTeam = false
    }
    private static let muc: [[String: Any]] = [["tu": 500_000, "tuHon": false, "den": 1_000_000, "denHet": false, "giam": 20_000],
                                               ["tu": 1_000_000, "tuHon": false, "den": NSNull(), "denHet": false, "giam": 60_000]]
    private static let maMoi = ["M5V3KQ", "P8W2RN", "T6Y4HX", "C9D3FG", "W7X2KP", "Q4R8ZN"]
    nonisolated(unsafe) private static var ds: [V] = []
    nonisolated(unsafe) private static var su: [String: [[String: Any]]] = [:]

    static func reset() {
        lock.lock(); defer { lock.unlock() }
        khoi(lai: true)
    }
    private static func khoi(lai: Bool = false) {
        guard lai || ds.isEmpty else { return }
        su = [:]
        ds = [V(to: "1-1", ma: dau + "Q3M8VT", khRef: "ref-ao-1", khach: "Khách Mẫu 1", sdt: "090•••111", tenPos: "Cửa hàng mẫu A", tt: "chua_dung", ngay: homNay, gio: "09:05"),
              V(to: "1-2", ma: dau + "H3N8WX", khRef: nil, khach: "Khách Mẫu 3", sdt: "090•••333", tenPos: "Cửa hàng mẫu A", tt: "da_dung", ngay: "2027-01-01", gio: "15:20", saiKhach: true, don: "5002"),
              V(to: "1-3", ma: dau + "R4T9YZ", khRef: nil, khach: "Khách Mẫu 4", sdt: "090•••444", tenPos: "Cửa hàng mẫu B", tt: "huy", ngay: "2027-01-01", gio: "11:40"),
              V(to: "1-4", ma: dau + "B6C5DE", khRef: nil, khach: "Khách Mẫu 5", sdt: "090•••555", tenPos: "Cửa hàng mẫu B", tt: "qua_han", ngay: "2026-12-20", gio: "08:30", ai: "CSKH Mẫu 2", ngoaiTeam: true)]
        for v in ds { ghi(v, "tao", "Tạo voucher điện tử", "tot", nil) }
        ghi(ds[1], "kiem", "Kiểm mã sai khách", "xau", "Cấp cho Khách Mẫu 3, khách đang mua Khách Mẫu 2")
        ghi(ds[1], "dung", "Vẫn dùng khi sai khách", "xau", "Đơn 5002")
        ghi(ds[2], "huy", "Huỷ voucher", "xau", nil)
    }

    private static var laChu: Bool { DemoMode.phamViDemo == nil }
    private static var coQuyen: Bool {
        guard let pv = DemoMode.phamViDemo?["phamVi"] as? [String: Any] else { return true }
        return (pv["muc"] as? [String] ?? []).contains("voucher")
    }
    private static func ghi(_ v: V, _ viec: String, _ nhan: String, _ mau: String, _ chiTiet: String?) {
        var l = su[v.to] ?? []
        l.append(["id": l.count + 1, "ngay": homNay, "gio": String(format: "10:%02d", 10 + l.count), "viec": viec, "nhan": nhan, "ai": "CSKH Mẫu 1",
                  "khach": v.khach, "sdt": v.sdt, "don": v.don ?? NSNull(), "chiTiet": chiTiet ?? NSNull(), "mau": mau])
        su[v.to] = l
    }
    private static func che(_ v: V) -> Bool { v.ngoaiTeam && !laChu }
    private static func conDung(_ tt: String) -> Bool { tt == "chua_dung" || tt == "chua_toi" }
    private static func dong(_ v: V) -> [String: Any] {
        let c = che(v)
        return ["to": v.to, "bo": 1, "loai": "Cảm ơn khách (mẫu)", "ma": v.ma, "tt": v.tt, "tu": homNay, "han": "2027-01-31",
                "khach": c ? NSNull() : v.khach, "sdt": c ? NSNull() : v.sdt, "tenPos": v.tenPos, "ai": c ? NSNull() : v.ai, "ngay": v.ngay, "gio": v.gio,
                "saiKhach": v.saiKhach, "don": v.don ?? NSNull(), "choDon": false, "huyDuoc": conDung(v.tt), "goDuoc": v.tt == "da_dung", "coAnh": v.tt != "huy"]
    }
    private static func tong() -> [String: Any] {
        ["tao": ds.count, "chuaDung": ds.filter { conDung($0.tt) }.count, "daDung": ds.filter { $0.tt == "da_dung" }.count,
         "saiKhach": ds.filter(\.saiKhach).count, "quaHan": ds.filter { $0.tt == "qua_han" }.count, "huy": ds.filter { $0.tt == "huy" }.count]
    }
    private static func loai() -> [String: Any] {
        ["id": 1, "ten": "Cảm ơn khách (mẫu)", "dau": dau, "tu": homNay, "han": "2027-01-31", "qua": "", "coForm": true, "tt": "dang", "muc": muc]
    }
    /// Mã điện tử ảo: chữ từ QR, gõ tay 6 ký tự, có hoặc không có đầu "AO27-".
    private static func tim(_ raw: String) -> Int? {
        let d = VoucherDemo.duoi(raw)
        guard d.count == 6 else { return nil }
        return ds.firstIndex { $0.ma.hasSuffix(d) }
    }
    static func laMa(_ raw: String) -> Bool { lock.lock(); defer { lock.unlock() }; khoi(); return tim(raw) != nil }
    /// Chữ in trên ảnh số ảo (tên khách, mã).
    static func anh(to: String) -> (String, String)? {
        lock.lock(); defer { lock.unlock() }; khoi()
        return ds.first { $0.to == to }.map { ($0.khach, $0.ma) }
    }
    static func handles(_ path: String) -> Bool { [VdtPaths.ds, VdtPaths.huy, VdtPaths.anh].contains(path) }

    /// Trả lời cho phần điện tử; nil = để voucher giấy trả lời.
    static func reply(path: String, method: String, body: [String: Any]) -> (Any, Int)? {
        lock.lock(); defer { lock.unlock() }
        khoi()
        if handles(path), !coQuyen { return (["error": "Tài khoản chưa được mở trang voucher", "loai403": "nut"], 403) }
        switch (method, path) {
        case ("GET", VdtPaths.ds):
            return (["bat": true, "homNay": homNay, "tao": true, "sua": laChu, "loai": [loai()], "tong": tong(),
                     "ds": ds.sorted { $0.ngay + $0.gio > $1.ngay + $1.gio }.map(dong)], 200)
        case ("POST", VdtPaths.ds): return (tao(body), 200)
        case ("POST", VdtPaths.huy): return (huy(body["to"] as? String ?? ""), 200)
        // Ảnh số ảo app tự vẽ; đường này chỉ để bài kiểm thấy 404.
        case (_, VdtPaths.anh): return (["error": "Bản thử tự vẽ ảnh trên máy."], 404)
        case ("POST", "/api/voucher/kiem"): return kiem(body).map { ($0, 200) }
        case ("POST", "/api/voucher/dinh"): return dinh(body).map { ($0, 200) }
        case ("POST", "/api/voucher/lich-su"): return lichSu(body["to"] as? String ?? "").map { ($0, 200) }
        default: return handles(path) ? (["error": "Không có"], 404) : nil
        }
    }

    private static func tao(_ b: [String: Any]) -> [String: Any] {
        guard let k = kh.first(where: { $0.ref == b["ref"] as? String }) else {
            return ["ok": false, "mau": "xau", "tieuDe": "Chưa chọn khách", "dong": ["Chọn khách từ ô tìm khách (số ảo)."], "voucher": NSNull()]
        }
        if let cu = ds.first(where: { $0.khRef == k.ref && $0.tt != "huy" && $0.tt != "qua_han" }) {
            ghi(cu, "mo_lai", "Mở lại voucher để gửi lại", "thuong", nil)
            return ["ok": true, "moi": false, "mau": "luu_y", "tieuDe": "\(k.ten) đã có voucher này",
                    "dong": [cu.tt == "da_dung" ? "Voucher đã dùng, không gửi lại." : "Mở ảnh để gửi lại. Muốn mã mới thì huỷ mã cũ."], "voucher": dong(cu)]
        }
        let n = ds.count + 1
        let v = V(to: "dt-\(n)", ma: dau + maMoi[(n - 1) % maMoi.count], khRef: k.ref, khach: k.ten, sdt: k.sdt, tenPos: k.tenPos, tt: "chua_dung", ngay: homNay, gio: "10:32")
        ds.append(v)
        ghi(v, "tao", "Tạo voucher điện tử", "tot", nil)
        return ["ok": true, "moi": true, "mau": "tot", "tieuDe": "Đã tạo cho \(k.ten)", "dong": [String](), "voucher": dong(v)]
    }

    private static func huy(_ to: String) -> [String: Any] {
        guard let i = ds.firstIndex(where: { $0.to == to }) else { return ["ok": false, "mau": "xau", "tieuDe": "Không thấy voucher này", "dong": [String]()] }
        guard conDung(ds[i].tt) else {
            return ["ok": false, "mau": "xau", "tieuDe": "Không huỷ được", "dong": ["Voucher \(VdtChu.tt(ds[i].tt).lowercased())."]]
        }
        ds[i].tt = "huy"; ghi(ds[i], "huy", "Huỷ voucher", "xau", nil)
        return ["ok": true, "mau": "thuong", "tieuDe": "Đã huỷ voucher", "dong": ["Khách không dùng mã này được nữa (số ảo)."]]
    }

    private static func giam(_ giaTri: Int?) -> (Int?, String?) {
        guard let giaTri else { return (nil, nil) }
        let m: Int? = giaTri >= 1_000_000 ? 60_000 : giaTri >= 500_000 ? 20_000 : nil
        return (m, m.map { "Giảm " + VdtChu.tien(Double($0)) })
    }
    private static func so(_ x: Any?) -> Int? { (x as? Int) ?? (x as? NSNumber)?.intValue }

    private static func kiem(_ b: [String: Any]) -> [String: Any]? {
        guard let i = tim(b["ma"] as? String ?? "") else { return nil }
        let v = ds[i]
        let ref = (b["ref"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        let giaTri = so(b["giaTri"])
        let (g, cau) = giam(giaTri)
        let dung = conDung(v.tt) || v.tt == "qua_han"
        let khachDung: Bool? = ref.map { $0 == v.khRef }
        var canhBao: [String] = []
        if khachDung == false { canhBao.append("sai_khach") }
        if v.tt == "qua_han" { canhBao.append("qua_han") }
        let cap: Any = khachDung == false && (laChu || !v.ngoaiTeam) ? "\(v.khach) · \(v.sdt)" : NSNull()
        if khachDung == false { ghi(v, "kiem", "Kiểm mã sai khách", "xau", "Khách đang mua: \(kh.first { $0.ref == ref }?.ten ?? "khách khác")") }
        else { ghi(v, "kiem", "Kiểm mã", "thuong", nil) }
        let mau: String, tieuDe: String, dongChu: [String]
        if v.tt == "da_dung" { mau = "xau"; tieuDe = "Đã dùng ở đơn \(v.don ?? "chờ đơn"), ngày \(VoucherHan.hien(v.ngay))"; dongChu = ["Mỗi mã dùng một lần."] }
        else if v.tt == "huy" { mau = "xau"; tieuDe = "Voucher đã huỷ"; dongChu = ["Mã này không dùng được nữa."] }
        else if khachDung == nil { mau = "luu_y"; tieuDe = "Voucher điện tử: chọn khách đang mua"; dongChu = ["Cảm ơn khách (mẫu) · hạn đến hết 31/01/2027"] }
        else if khachDung == false { mau = "xau"; tieuDe = "Thông tin khách hàng không đúng"; dongChu = ["Mã này cấp cho khách khác."] + (v.tt == "qua_han" ? ["Voucher quá hạn từ ngày 01/01/2027"] : []) }
        else if v.tt == "qua_han" { mau = "xau"; tieuDe = "Voucher quá hạn từ ngày 01/01/2027"; dongChu = ["Vẫn dùng được nếu anh chị đồng ý."] }
        else { mau = "tot"; tieuDe = "Đúng khách, chưa dùng"; dongChu = cau.map { [$0] } ?? (giaTri != nil ? [VdtChu.chuaDuMuc] : []) }
        let ketQua = v.tt == "da_dung" ? "da_dung" : v.tt == "huy" ? "da_bo" : "chua_dung"
        let dt: [String: Any] = ["khachDung": khachDung.map { $0 as Any } ?? NSNull(), "canhBao": canhBao, "dungDuoc": dung, "loai": "Cảm ơn khách (mẫu)", "qua": "",
                                 "tu": homNay, "han": "2027-01-31", "muc": muc, "giam": g.map { $0 as Any } ?? NSNull(), "cauGiam": cau ?? NSNull(), "capCho": cap]
        return ["mau": mau, "tieuDe": tieuDe, "dong": dongChu, "ma": v.ma, "ghiChu": NSNull(), "phatDuoc": false, "ketQua": ketQua,
                "to": v.to, "dinhDuoc": false, "goDuoc": v.tt == "da_dung", "goNhac": NSNull(), "dinh": NSNull(), "dienTu": dt]
    }

    /// Dùng (POST /api/voucher/dinh có mã điện tử) và gỡ dùng nhầm ({ to, huy }). Không phải của phần điện tử thì nil.
    private static func dinh(_ b: [String: Any]) -> [String: Any]? {
        if b["huy"] as? Bool == true {
            guard let i = ds.firstIndex(where: { $0.to == b["to"] as? String }) else { return nil }
            guard ds[i].tt == "da_dung" else { return ["ok": false, "mau": "thuong", "tieuDe": "Voucher đang chưa dùng", "dong": [String](), "goDuoc": false] }
            ds[i].tt = "chua_dung"; ds[i].don = nil; ds[i].saiKhach = false
            ghi(ds[i], "go", "Gỡ dùng nhầm", "luu_y", nil)
            return ["ok": true, "mau": "thuong", "tieuDe": "Đã gỡ, mã về lại chưa dùng", "dong": ["Số ảo."], "to": ds[i].to, "goDuoc": false, "dinh": NSNull()]
        }
        guard let i = tim(b["ma"] as? String ?? "") else { return nil }
        guard let k = kh.first(where: { $0.ref == b["ref"] as? String }) else {
            return ["ok": false, "mau": "xau", "tieuDe": "Chọn khách đang mua", "dong": [String](), "canSua": "khach", "goDuoc": false]
        }
        let v = ds[i]
        if v.tt == "da_dung" || v.tt == "huy" {
            return ["ok": false, "mau": "xau", "tieuDe": v.tt == "huy" ? "Voucher đã huỷ" : "Đã dùng ở đơn \(v.don ?? "chờ đơn")",
                    "dong": ["Mỗi mã dùng một lần."], "canSua": "ma", "goDuoc": false]
        }
        var canhBao: [String] = []
        if k.ref != v.khRef { canhBao.append("sai_khach") }
        if v.tt == "qua_han" { canhBao.append("qua_han") }
        if !canhBao.isEmpty, b["vanDung"] as? Bool != true {
            return ["ok": false, "mau": "xau", "tieuDe": canhBao.contains("sai_khach") ? "Thông tin khách hàng không đúng" : "Voucher quá hạn từ ngày 01/01/2027",
                    "dong": ["Bấm Vẫn dùng nếu anh chị đồng ý."], "goDuoc": false,
                    "dienTu": ["khachDung": k.ref == v.khRef, "canhBao": canhBao, "dungDuoc": true, "muc": muc, "giam": NSNull(), "cauGiam": NSNull(), "capCho": NSNull()]]
        }
        if b["don"] == nil, k.ref == "ref-ao-1" {
            return ["ok": false, "mau": "luu_y", "tieuDe": "Chọn đơn để dùng", "dong": ["Khách có đơn hôm nay."], "canSua": "don",
                    "chonDon": [["id": "pos-a:5001", "so": "5001", "gio": "09:15", "trangThai": "Mới", "giaTri": 1_250_000]], "goDuoc": false]
        }
        let don = (b["don"] as? String).map { $0.split(separator: ":").last.map(String.init) ?? $0 }
        ds[i].tt = "da_dung"; ds[i].don = don; ds[i].saiKhach = canhBao.contains("sai_khach")
        let sai = ds[i].saiKhach
        ghi(ds[i], "dung", sai ? "Vẫn dùng khi sai khách" : "Dùng voucher", sai ? "xau" : "tot",
            sai ? "Cấp cho \(v.khach), khách đang mua \(k.ten)" : (don.map { "Đơn \($0)" } ?? "Chờ đơn"))
        let (_, cau) = giam(so(b["giaTri"]))
        return ["ok": true, "mau": "tot", "tieuDe": "Đã dùng cho \(k.ten)", "dong": (cau.map { [$0] } ?? []) + ["Nhớ nhập tiền giảm vào đơn trên Pancake."],
                "to": v.to, "canSua": NSNull(), "goDuoc": true, "goNhac": NSNull(),
                "dinh": ["khach": k.ten, "sdt": k.sdt, "choDon": don == nil, "don": don ?? NSNull(), "ngay": homNay, "gio": "10:40", "ai": "CSKH Mẫu 1"]]
    }

    /// Lịch sử một voucher điện tử; không phải của phần điện tử thì nil.
    private static func lichSu(_ to: String) -> [String: Any]? {
        guard let v = ds.first(where: { $0.to == to }) else { return nil }
        let c = che(v)
        let dong: [[String: Any]] = (su[v.to] ?? []).reversed().map { e in
            var x = e
            if c { x["khach"] = NSNull(); x["sdt"] = NSNull(); x["ai"] = NSNull() }
            return x
        }
        return ["to": v.to, "ma": String(v.ma.dropLast(3)) + "•••", "qua": "Cảm ơn khách (mẫu)", "dong": dong]
    }
}
#endif
