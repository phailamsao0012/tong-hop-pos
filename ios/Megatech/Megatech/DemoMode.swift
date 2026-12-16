#if DEBUG
import Foundation
import SwiftUI

/// Chế độ dùng thử bằng số liệu ảo (chỉ biên dịch ở bản DEBUG).
/// - Sửa lỗi C4: giữ cờ hoàn toàn trong RAM, TUYỆT ĐỐI KHÔNG ghi đè `SessionStore.token` hay `SessionStore.rememberSession` trong Keychain.
/// - Sửa lỗi C2: `/api/raw/orders` lọc chuẩn theo `group` (`new`/`unconfirmed`, `closed`, `confirmed`, `shipping`, `delivered`, `returned`, `cancelled`), `posIds` và `q`.
/// - Toàn bộ dữ liệu là giả lập (Khách Mẫu 01..05, SĐT ảo 090•••11xx), không chứa bất kỳ tên khách hay SĐT thật nào.
enum DemoMode {
    private static let lock = NSLock()
    private static var _active = ProcessInfo.processInfo.environment["MEGATECH_DEMO"] == "1"
    private static var _avatarDataUrl: String?
    private static var _pendingPhone: String?
    private static var _pendingEmail: String?
    private static var _pendingAt: String?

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
        lock.unlock()
    }

    static func reply(for req: URLRequest) -> (data: Data, status: Int)? {
        guard isActive, let url = req.url else { return nil }
        let path = url.path
        let comps = URLComponents(url: url, resolvingAgainstBaseURL: true)
        let q: [String: String] = Dictionary(
            (comps?.queryItems ?? []).map { ($0.name, $0.value ?? "") },
            uniquingKeysWith: { _, b in b }
        )
        let bodyDict: [String: Any] = {
            guard let b = req.httpBody, let obj = try? JSONSerialization.jsonObject(with: b) as? [String: Any] else { return [:] }
            return obj
        }()
        let (jsonObject, status) = buildPayload(path: path, method: req.httpMethod ?? "GET", q: q, body: bodyDict)
        let data = (try? JSONSerialization.data(withJSONObject: jsonObject)) ?? Data("{}".utf8)
        return (data, status)
    }

    private static func scaleFactor(start: String?, end: String?) -> Double {
        guard let s = start, let e = end, !s.isEmpty, !e.isEmpty else { return 1.0 }
        if s == e {
            let today = VNDate.string(.now)
            return s == today ? 0.085 : 0.095
        }
        if let a = VNDate.date(s), let b = VNDate.date(e) {
            let days = max(1, Int((b.timeIntervalSince(a) / 86400).rounded()) + 1)
            if days <= 8 { return 0.34 }
            if days <= 20 { return 1.0 }
            return 1.85
        }
        return 1.0
    }

    private static func demoOrders(today: String) -> [[String: Any]] {
        [
            [
                "id": "sieu-vo-gao:MT90101", "orderId": "MT90101", "posId": "sieu-vo-gao", "posName": "Siêu Vô Gạo",
                "phone": "090•••1101", "maskedPhone": "090•••1101", "dial": "0900001101", "ref": "ref_demo_svg_01",
                "customer": "Khách Mẫu Đồng Tháp 01",
                "createdAt": "\(today)T11:36:00+07:00", "firstConfirmedAt": "\(today)T11:42:00+07:00",
                "statusCode": 1, "statusName": "Đã xác nhận",
                "marketerName": "NV Mẫu Huy MKT", "sellerName": "NV Mẫu Thảo SALE", "closerName": "NV Mẫu Linh VĐ",
                "primaryProduct": "Combo Siêu Vô Gạo Đậm Đặc 500ml",
                "currentTotal": 1_520_000, "discount": 70_000, "shippingFee": 0, "net": 1_450_000,
                "responseMinutes": 6, "source": "Facebook Ads", "trackingCode": "GHTK-8829101", "carrierName": "GHTK"
            ],
            [
                "id": "mgt-apex:MT90102", "orderId": "MT90102", "posId": "mgt-apex", "posName": "MGT APEX",
                "phone": "090•••1102", "maskedPhone": "090•••1102", "dial": "0900001102", "ref": "ref_demo_apex_02",
                "customer": "Khách Mẫu An Giang 02",
                "createdAt": "\(today)T11:24:00+07:00", "firstConfirmedAt": "\(today)T11:31:00+07:00",
                "firstSentAt": "\(today)T13:10:00+07:00",
                "statusCode": 2, "statusName": "Đang giao",
                "marketerName": "NV Mẫu Ngọc MKT", "sellerName": "NV Mẫu Minh CSKH", "closerName": "NV Mẫu Nam VĐ",
                "primaryProduct": "Dinh Dưỡng MGT APEX Tăng Trưởng 1L",
                "currentTotal": 890_000, "discount": 0, "shippingFee": 25_000, "net": 890_000,
                "responseMinutes": 7, "source": "Khách cũ tái mua", "trackingCode": "VT-9910245", "carrierName": "Viettel Post"
            ],
            [
                "id": "thuy-san:MT90103", "orderId": "MT90103", "posId": "thuy-san", "posName": "Thủy sản Megatech",
                "phone": "090•••1103", "maskedPhone": "090•••1103", "dial": "0900001103", "ref": "ref_demo_ts_03",
                "customer": "Khách Mẫu Bạc Liêu 03",
                "createdAt": "\(today)T10:48:00+07:00",
                "statusCode": 0, "statusName": "Mới / chờ XN",
                "marketerName": "NV Mẫu Kiệt MKT", "sellerName": "NV Mẫu Khánh SALE",
                "primaryProduct": "Gentadox Thủy Sản Đặc Trị 500g",
                "currentTotal": 2_680_000, "discount": 0, "shippingFee": 0, "net": 2_680_000,
                "source": "Zalo OA"
            ],
            [
                "id": "sieu-vo-gao:MT90104", "orderId": "MT90104", "posId": "sieu-vo-gao", "posName": "Siêu Vô Gạo",
                "phone": "090•••1104", "maskedPhone": "090•••1104", "dial": "0900001104", "ref": "ref_demo_svg_04",
                "customer": "Khách Mẫu Cần Thơ 04",
                "createdAt": "\(today)T11:50:00+07:00",
                "statusCode": 0, "statusName": "Mới / chờ XN",
                "marketerName": "NV Mẫu Huy MKT", "sellerName": "NV Mẫu Thảo SALE",
                "primaryProduct": "Bộ Đôi Siêu Vô Gạo & Megaroot",
                "currentTotal": 1_180_000, "discount": 0, "shippingFee": 0, "net": 1_180_000,
                "source": "TikTok Lead"
            ],
            [
                "id": "bio-nano:MT90105", "orderId": "MT90105", "posId": "bio-nano", "posName": "Bio Nano",
                "phone": "090•••1105", "maskedPhone": "090•••1105", "dial": "0900001105", "ref": "ref_demo_bio_05",
                "customer": "Khách Mẫu Tiền Giang 05",
                "createdAt": "\(today)T09:10:00+07:00", "firstConfirmedAt": "\(today)T09:18:00+07:00",
                "deliveredAt": "\(today)T14:20:00+07:00",
                "statusCode": 3, "statusName": "Đã giao",
                "marketerName": "NV Mẫu Ngọc MKT", "sellerName": "NV Mẫu Thảo SALE", "closerName": "NV Mẫu Linh VĐ",
                "primaryProduct": "Chế Phẩm Sinh Học Bio Nano X2",
                "currentTotal": 1_950_000, "discount": 100_000, "shippingFee": 0, "net": 1_850_000,
                "responseMinutes": 8, "source": "Facebook Ads", "trackingCode": "GHN-5541209", "carrierName": "GHN"
            ],
            [
                "id": "oxytetra:MT90106", "orderId": "MT90106", "posId": "oxytetra", "posName": "Oxytetra",
                "phone": "090•••1106", "maskedPhone": "090•••1106", "dial": "0900001106", "ref": "ref_demo_oxy_06",
                "customer": "Khách Mẫu Sóc Trăng 06",
                "createdAt": "\(today)T08:15:00+07:00", "firstConfirmedAt": "\(today)T08:49:00+07:00",
                "returnedAt": "\(today)T13:45:00+07:00",
                "statusCode": 4, "statusName": "Đang hoàn",
                "marketerName": "NV Mẫu Tùng MKT", "sellerName": "NV Mẫu Ánh SALE", "closerName": "NV Mẫu Duyên VĐ",
                "primaryProduct": "Oxytetra Phòng Trị Khuẩn 250g",
                "currentTotal": 620_000, "discount": 0, "shippingFee": 30_000, "net": 620_000,
                "responseMinutes": 34, "source": "Landing Page", "trackingCode": "GHTK-8820041", "carrierName": "GHTK",
                "returnedReason": "Gọi 3 cuộc khách chưa nghe máy khi bưu tá phát",
                "subStatus": 2
            ],
            [
                "id": "sieu-vo-gao:MT90107", "orderId": "MT90107", "posId": "sieu-vo-gao", "posName": "Siêu Vô Gạo",
                "phone": "090•••1107", "maskedPhone": "090•••1107", "dial": "0900001107", "ref": "ref_demo_svg_07",
                "customer": "Khách Mẫu Long An 07",
                "createdAt": "\(today)T08:40:00+07:00", "firstConfirmedAt": "\(today)T08:52:00+07:00",
                "firstSentAt": "\(today)T10:15:00+07:00",
                "statusCode": 2, "statusName": "Đang giao", "subStatus": 1,
                "marketerName": "NV Mẫu Huy MKT", "sellerName": "NV Mẫu Thảo SALE", "closerName": "NV Mẫu Nam VĐ",
                "primaryProduct": "Siêu Vô Gạo Can 2L Chuyên Đại Lý",
                "currentTotal": 3_200_000, "discount": 200_000, "shippingFee": 0, "net": 3_000_000,
                "responseMinutes": 12, "source": 14, "trackingCode": "JT-84019283", "carrierName": "J&T Express"
            ],
            [
                "id": "mgt-apex:MT90108", "orderId": "MT90108", "posId": "mgt-apex", "posName": "MGT APEX",
                "phone": "090•••1108", "maskedPhone": "090•••1108", "dial": "0900001108", "ref": "ref_demo_apex_08",
                "customer": "Khách Mẫu Kiên Giang 08",
                "createdAt": "\(today)T09:05:00+07:00", "firstConfirmedAt": "\(today)T09:12:00+07:00",
                "firstSentAt": "\(today)T11:00:00+07:00", "deliveredAt": "\(today)T15:10:00+07:00",
                "statusCode": 3, "statusName": "Đã nhận", "subStatus": 3,
                "marketerName": "NV Mẫu Kiệt MKT", "sellerName": "NV Mẫu Minh CSKH", "closerName": "NV Mẫu Linh VĐ",
                "primaryProduct": "Bộ MGT APEX Dưỡng Bông Cao Cấp",
                "currentTotal": 2_150_000, "discount": 50_000, "shippingFee": 0, "net": 2_100_000,
                "responseMinutes": 7, "source": "Facebook Ads", "trackingCode": "SPXVN04819201", "carrierName": "SPX Express"
            ],
            [
                "id": "thuy-san:MT90109", "orderId": "MT90109", "posId": "thuy-san", "posName": "Thủy sản Megatech",
                "phone": "090•••1109", "maskedPhone": "090•••1109", "dial": "0900001109", "ref": "ref_demo_ts_09",
                "customer": "Khách Mẫu Cà Mau 09",
                "createdAt": "\(today)T07:55:00+07:00", "cancelledAt": "\(today)T08:30:00+07:00",
                "statusCode": 6, "statusName": "Đã huỷ", "subStatus": 4,
                "marketerName": "NV Mẫu Tùng MKT", "sellerName": "NV Mẫu Khánh SALE",
                "primaryProduct": "Khoáng Tạt Ao Tôm Megatech 5kg",
                "currentTotal": 980_000, "discount": 0, "shippingFee": 0, "net": 980_000,
                "source": "Zalo OA"
            ],
            [
                "id": "bio-nano:MT90110", "orderId": "MT90110", "posId": "bio-nano", "posName": "Bio Nano",
                "phone": "090•••1110", "maskedPhone": "090•••1110", "dial": "0900001110", "ref": "ref_demo_bio_10",
                "customer": "Khách Mẫu Vĩnh Long 10",
                "createdAt": "\(today)T08:20:00+07:00", "firstConfirmedAt": "\(today)T08:27:00+07:00",
                "firstSentAt": "\(today)T10:30:00+07:00", "returnedAt": "\(today)T16:00:00+07:00",
                "statusCode": 5, "statusName": "Đã hoàn", "subStatus": 5,
                "marketerName": "NV Mẫu Ngọc MKT", "sellerName": "NV Mẫu Ánh SALE", "closerName": "NV Mẫu Duyên VĐ",
                "primaryProduct": "Bio Nano Phục Hồi Đất Phèn 1L",
                "currentTotal": 1_250_000, "discount": 0, "shippingFee": 30_000, "net": 1_250_000,
                "responseMinutes": 7, "source": "Khách cũ tái mua", "trackingCode": "VNPOST-771029", "carrierName": "VNPost Bưu điện",
                "returnedReason": "Khách đi vắng dài ngày hẹn đợt sau"
            ],
        ]
    }

    private static func buildPayload(path: String, method: String, q: [String: String], body: [String: Any]) -> (Any, Int) {
        let today = VNDate.string(.now)
        let ym = String(today.prefix(7))
        let k = scaleFactor(start: q["start"], end: q["end"])

        switch path {
        case "/api/auth/me":
            if ProcessInfo.processInfo.environment["MEGATECH_ROLE"] == "sale" {
                return ([
                    "userId": "sale-demo",
                    "email": "sale.mau@megatech.test",
                    "displayName": "NV901 - Lê Thị Mẫu",
                    "role": "staff",
                    "team": "sale",
                    "title": "Nhân viên Sale · Số liệu ảo",
                    "views": ["overview", "pipeline", "compare", "batches", "shift", "van-don", "security", "metrics"],
                    "posIds": ["sieu-vo-gao", "mgt-apex"],
                    "mfaEnabled": true,
                    "hasPassword": true
                ], 200)
            }
            return ([
                "userId": "owner-demo",
                "email": "demo@megatech.test",
                "displayName": "Tài khoản Demo · NV100",
                "role": "owner",
                "title": "Chủ hệ thống · Số liệu ảo",
                "views": ["overview", "pipeline", "compare", "batches", "shift", "cskh-overview", "calls", "care", "repurchase", "dormant", "cskh-kpi", "sale-kpi", "mkt-roas", "van-don", "people", "recruit", "customers", "monthly", "custom", "raw-orders", "config", "audit", "security", "metrics"],
                "posIds": [],
                "mfaEnabled": true,
                "hasPassword": true
            ], 200)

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
                    ["id": "dev-1", "created_at": "\(today)T08:00:00+07:00", "last_used_at": "\(today)T12:20:00+07:00", "user_agent": "MEGATECH-iOS/1.0", "expires_at": "2027-06-01", "current": true]
                ],
                "mfaRequired": true,
                "mfaEnabled": true
            ], 200)

        case "/api/auth/sessions":
            return ([
                "sessions": [
                    ["id": "ses-1", "userId": "owner-demo", "name": "Tài khoản Demo", "email": "demo@megatech.test", "client": "ios", "device": "iPhone · App MEGATECH", "method": "biometric", "methodLabel": "Face ID", "ip": "10.0.0.1", "place": "Máy thử nội bộ", "createdAt": "\(today)T08:00:00+07:00", "lastSeenAt": "\(today)T12:22:00+07:00", "expiresAt": "2027-01-16", "current": true],
                    ["id": "ses-2", "userId": "owner-demo", "name": "Tài khoản Demo", "email": "demo@megatech.test", "client": "web", "device": "MacBook · Chrome", "method": "qr", "methodLabel": "Quét QR", "ip": "10.0.0.2", "place": "Văn phòng", "createdAt": "\(today)T09:10:00+07:00", "lastSeenAt": "\(today)T11:50:00+07:00", "expiresAt": "2027-01-16", "current": false]
                ]
            ], 200)

        case "/api/app/ca-nhan":
            lock.lock()
            if method == "POST" {
                let action = body["action"] as? String ?? ""
                if action == "avatar" {
                    _avatarDataUrl = body["avatarDataUrl"] as? String
                } else if action == "request_contact_change" {
                    let p = (body["phone"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
                    let e = (body["email"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
                    if let p, !p.isEmpty { _pendingPhone = p }
                    if let e, !e.isEmpty { _pendingEmail = e }
                    _pendingAt = "\(today)T12:30:00+07:00"
                }
            }
            let av = _avatarDataUrl
            let pPhone = _pendingPhone
            let pEmail = _pendingEmail
            let pAt = _pendingAt
            lock.unlock()

            var profile: [String: Any] = [
                "userId": "owner-demo",
                "immutableName": "Nguyễn Minh Mẫu · NV160",
                "displayName": "Nguyễn Minh Mẫu",
                "employeeCode": "NV160",
                "role": "lead",
                "roleLabel": "Trưởng nhóm",
                "department": "Kinh doanh (Sale)",
                "teamName": "Team Sale Nông Nghiệp 1",
                "mentorName": "NV Mẫu Thảo SALE",
                "leaderName": "NV Mẫu Nghĩa GĐ",
                "posNames": ["Siêu Vô Gạo", "MGT APEX", "Thủy sản Megatech", "Bio Nano"],
                "email": "nv160.mau@megatech.test",
                "phone": "090•••8160",
                "avatarDataUrl": av as Any? ?? NSNull()
            ]
            if pPhone != nil || pEmail != nil {
                profile["pendingRequest"] = [
                    "phone": pPhone as Any? ?? NSNull(),
                    "email": pEmail as Any? ?? NSNull(),
                    "requestedAt": pAt ?? "\(today)T12:30:00+07:00",
                    "status": "cho_duyet"
                ]
            } else {
                profile["pendingRequest"] = NSNull()
            }
            if method == "POST" {
                return (["ok": true, "message": "Đã lưu cập nhật hồ sơ.", "profile": profile], 200)
            }
            return (profile, 200)

        case "/api/app/khach-tim":
            let term = (q["q"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            let allOrders = demoOrders(today: today)
            let filteredOrders = allOrders.filter { o in
                guard !term.isEmpty else { return true }
                let hay = [
                    o["orderId"] as? String ?? "",
                    o["customer"] as? String ?? "",
                    o["maskedPhone"] as? String ?? "",
                    o["dial"] as? String ?? "",
                    o["primaryProduct"] as? String ?? "",
                    o["trackingCode"] as? String ?? "",
                    o["posName"] as? String ?? ""
                ].joined(separator: " ").lowercased()
                return hay.contains(term)
            }
            let customers: [[String: Any]] = filteredOrders.map { o in
                [
                    "ref": o["ref"] as? String ?? "ref_demo_svg_01",
                    "posId": o["posId"] as? String ?? "sieu-vo-gao",
                    "posName": o["posName"] as? String ?? "Siêu Vô Gạo",
                    "name": o["customer"] as? String ?? "Khách Mẫu",
                    "maskedPhone": o["maskedPhone"] as? String ?? "090•••1101",
                    "assignedName": o["sellerName"] as? String ?? "NV Mẫu Thảo SALE",
                    "orderCount": 3,
                    "totalNet": (o["net"] as? Double ?? 1_450_000) * 2.4,
                    "lastOrderId": o["orderId"] as? String ?? "MT90101",
                    "lastOrderAt": o["createdAt"] as? String ?? "\(today)T11:36:00+07:00"
                ]
            }
            let orderHits: [[String: Any]] = filteredOrders.map { o -> [String: Any] in
                let carrierVal: Any = (o["carrier"] as? String) ?? NSNull()
                let trackingVal: Any = (o["trackingCode"] as? String) ?? NSNull()
                return [
                    "id": o["id"] as? String ?? "sieu-vo-gao:MT90101",
                    "orderId": o["orderId"] as? String ?? "MT90101",
                    "posId": o["posId"] as? String ?? "sieu-vo-gao",
                    "posName": o["posName"] as? String ?? "Siêu Vô Gạo",
                    "statusCode": o["statusCode"] as? Int ?? 1,
                    "statusName": o["statusName"] as? String ?? "Đã xác nhận",
                    "net": o["net"] as? Double ?? 1_450_000,
                    "primaryProduct": o["primaryProduct"] as? String ?? "Combo Siêu Vô Gạo",
                    "sellerName": o["sellerName"] as? String ?? "NV Mẫu Thảo SALE",
                    "createdAt": o["createdAt"] as? String ?? "\(today)T11:36:00+07:00",
                    "customerName": o["customer"] as? String ?? "Khách Mẫu",
                    "maskedPhone": o["maskedPhone"] as? String ?? "090•••1101",
                    "carrierName": carrierVal,
                    "trackingCode": trackingVal
                ]
            }
            return (["customers": customers, "orders": orderHits], 200)

        case "/api/app/cskh-s2":
            return ([
                "day": today,
                "oldClosed": ["orders": 6, "net": 6_600_000],
                "callLogsAvailable": true,
                "summary": [
                    "total": 84,
                    "answered": 66,
                    "unanswered": 18,
                    "sim": 54,
                    "zalo": 30,
                    "hourly": ["8": 6, "9": 12, "10": 15, "11": 14, "14": 13, "15": 14, "16": 10]
                ],
                "callbacks": [
                    ["id": "cb-1", "posId": "sieu-vo-gao", "posName": "Siêu Vô Gạo", "customerName": "Khách Mẫu Đồng Tháp 01", "maskedPhone": "090•••1101", "callbackAt": "14:30", "note": "Khách hẹn đầu giờ chiều báo số lượng vụ Đông Xuân"],
                    ["id": "cb-2", "posId": "mgt-apex", "posName": "MGT APEX", "customerName": "Khách Mẫu An Giang 02", "maskedPhone": "091•••2202", "callbackAt": "15:15", "note": "Tư vấn thêm combo mua lại lần 3"],
                    ["id": "cb-3", "posId": "thuy-san", "posName": "Thủy sản Megatech", "customerName": "Khách Mẫu Bạc Liêu 03", "maskedPhone": "093•••3303", "callbackAt": "16:00", "note": "Kiểm tra kết quả sử dụng sau 10 ngày"]
                ]
            ], 200)

        case "/api/reports/cskh-origin":
            return ([
                "totalCustomers": 312,
                "groups": [
                    ["label": "Combo SK + GK", "customers": 128],
                    ["label": "Kháng sinh Gentadox", "customers": 94],
                    ["label": "Bio Nano Shield", "customers": 56],
                    ["label": "Oxy + Bổ huyết", "customers": 34]
                ],
                "staff": [
                    ["staffId": "emp-3", "name": "NV903 - Đỗ Minh Mẫu CSKH", "department": "CSKH", "customers": 116],
                    ["staffId": "emp-4", "name": "NV904 - Phạm Thị Mẫu CSKH", "department": "CSKH", "customers": 104]
                ]
            ], 200)

        case "/api/reports/marketing":
            let mkRow: (String, String, Double, Double, Double) -> [String: Any] = { id, name, net, orders, phones in
                [
                    "id": id,
                    "name": name,
                    "marketingTeamName": "Marketing Tổng Lực",
                    "net": net,
                    "newNet": (net * 0.72).rounded(),
                    "cskhNet": (net * 0.28).rounded(),
                    "orders": orders,
                    "createdOrders": (orders * 1.9).rounded(),
                    "createdPhones": phones,
                    "confirmed": orders,
                    "confirmationRate": phones > 0 ? (orders / phones * 100) : 0,
                    "shipped": (orders * 0.92).rounded(),
                    "delivered": (orders * 0.80).rounded(),
                    "deliveryRate": 86.9,
                    "returned": (orders * 0.05).rounded(),
                    "refund": (net * 0.05).rounded(),
                    "afterRefund": (net * 0.95).rounded(),
                    "averageOrder": orders > 0 ? (net / orders).rounded() : 0,
                    "revenuePerPhone": phones > 0 ? (net / phones).rounded() : 0
                ]
            }
            return ([
                "summary": mkRow("sum", "Tổng", 1_120_000_000, 2290, 4380),
                "byMarketer": [
                    mkRow("mkt-1", "NV014 - Lê Văn Mẫu LEADER MKT", 313_600_000, 641, 1180),
                    mkRow("mkt-2", "NV011 - Phạm Văn Mẫu MKT", 268_800_000, 550, 1020),
                    mkRow("mkt-3", "NV121 - Trần Thị Mẫu MKT", 201_600_000, 412, 830),
                    mkRow("mkt-4", "NV177 - Nguyễn Văn Mẫu MKT", 184_400_000, 376, 750)
                ],
                "byTeam": [
                    mkRow("team-mkt-1", "Marketing Tổng Lực", 1_120_000_000, 2290, 4380)
                ],
                "definitions": [:]
            ], 200)

        case "/api/reports/van-don-carriers":
            let rows: [[String: Any]] = [
                ["carrier": "VTP", "orders": (642 * k).rounded(), "shipping": (84 * k).rounded(), "delivered": (498 * k).rounded(), "returned": (38 * k).rounded(), "cancelled": (22 * k).rounded(), "net": (1_490_000_000 * k).rounded(), "tagVtp": (630 * k).rounded(), "tagSpx": 0],
                ["carrier": "SPX", "orders": (396 * k).rounded(), "shipping": (52 * k).rounded(), "delivered": (311 * k).rounded(), "returned": (24 * k).rounded(), "cancelled": (9 * k).rounded(), "net": (918_000_000 * k).rounded(), "tagVtp": 0, "tagSpx": (390 * k).rounded()],
                ["carrier": "J&T", "orders": (234 * k).rounded(), "shipping": (30 * k).rounded(), "delivered": (179 * k).rounded(), "returned": (19 * k).rounded(), "cancelled": (6 * k).rounded(), "net": (542_000_000 * k).rounded(), "tagVtp": 0, "tagSpx": 0],
                ["carrier": "GHN", "orders": (152 * k).rounded(), "shipping": (19 * k).rounded(), "delivered": (121 * k).rounded(), "returned": (8 * k).rounded(), "cancelled": (4 * k).rounded(), "net": (358_000_000 * k).rounded(), "tagVtp": 0, "tagSpx": 0],
                ["carrier": "GHTK", "orders": (92 * k).rounded(), "shipping": (11 * k).rounded(), "delivered": (75 * k).rounded(), "returned": (4 * k).rounded(), "cancelled": (2 * k).rounded(), "net": (214_000_000 * k).rounded(), "tagVtp": 0, "tagSpx": 0],
                ["carrier": "Khác", "orders": max(4, (28 * k).rounded()), "shipping": max(1, (4 * k).rounded()), "delivered": max(2, (21 * k).rounded()), "returned": max(1, (2 * k).rounded()), "cancelled": 1, "net": (68_000_000 * k).rounded(), "tagVtp": 0, "tagSpx": 0]
            ]
            return ([
                "rows": rows,
                "total": ["carrier": "Khác", "orders": (1544 * k).rounded(), "shipping": (200 * k).rounded(), "delivered": (1205 * k).rounded(), "returned": (95 * k).rounded(), "cancelled": (44 * k).rounded(), "net": (3_590_000_000 * k).rounded(), "tagVtp": (630 * k).rounded(), "tagSpx": (390 * k).rounded()]
            ], 200)

        case "/api/reports/chuyen-hom-nay":
            return ([
                "day": today,
                "until": "17:00",
                "today": 102,
                "yesterday": 94,
                "carriers": [
                    ["carrier": "VTP", "today": 44, "yesterday": 40],
                    ["carrier": "SPX", "today": 27, "yesterday": 25],
                    ["carrier": "J&T", "today": 15, "yesterday": 14],
                    ["carrier": "GHN", "today": 9, "yesterday": 8],
                    ["carrier": "GHTK", "today": 5, "yesterday": 5],
                    ["carrier": "Khác", "today": 2, "yesterday": 2]
                ]
            ], 200)

        case "/api/app/van-don-s3":
            let monthStart = "\(ym)-01"
            if let carrier = q["carrier"], !carrier.isEmpty {
                return ([
                    "carrier": carrier,
                    "period": ["start": q["start"] ?? monthStart, "end": q["end"] ?? today],
                    "summary": ["carrier": carrier, "orders": 642, "shipping": 84, "delivered": 498, "returned": 38, "cancelled": 22, "net": 1_490_000_000],
                    "byPos": [
                        ["posId": "sieu-vo-gao", "posName": "Siêu Vô Gạo", "orders": 248, "shipping": 31, "delivered": 195, "returned": 14, "cancelled": 8, "net": 592_000_000],
                        ["posId": "mgt-apex", "posName": "MGT APEX", "orders": 176, "shipping": 24, "delivered": 136, "returned": 10, "cancelled": 6, "net": 412_000_000],
                        ["posId": "thuy-san", "posName": "Thủy sản Megatech", "orders": 134, "shipping": 18, "delivered": 104, "returned": 8, "cancelled": 4, "net": 304_000_000],
                        ["posId": "bio-nano", "posName": "Bio Nano", "orders": 84, "shipping": 11, "delivered": 63, "returned": 6, "cancelled": 4, "net": 182_000_000]
                    ],
                    "byDay": (0..<6).map { off -> [String: Any] in
                        let d = VNDate.string(VNDate.add(-off))
                        let ord = Double(48 - off * 3)
                        return ["day": d, "orders": ord, "shipping": 8, "delivered": ord - 12, "returned": 3, "cancelled": 1, "net": ord * 2_320_000]
                    },
                    "otherPartners": carrier == "Khác" ? [["name": "VNPost Bưu điện", "orders": 18], ["name": "EMS Quốc tế", "orders": 7], ["name": "Chưa ghi tên hãng trên Pancake", "orders": 3]] : []
                ], 200)
            }
            let monthCarriers: [String: Any] = [
                "rows": [
                    ["carrier": "VTP", "orders": 642, "shipping": 84, "delivered": 498, "returned": 38, "cancelled": 22, "net": 1_490_000_000],
                    ["carrier": "SPX", "orders": 396, "shipping": 52, "delivered": 311, "returned": 24, "cancelled": 9, "net": 918_000_000],
                    ["carrier": "J&T", "orders": 234, "shipping": 30, "delivered": 179, "returned": 19, "cancelled": 6, "net": 542_000_000],
                    ["carrier": "GHN", "orders": 152, "shipping": 19, "delivered": 121, "returned": 8, "cancelled": 4, "net": 358_000_000],
                    ["carrier": "GHTK", "orders": 92, "shipping": 11, "delivered": 75, "returned": 4, "cancelled": 2, "net": 214_000_000],
                    ["carrier": "Khác", "orders": 28, "shipping": 4, "delivered": 21, "returned": 2, "cancelled": 1, "net": 68_000_000]
                ],
                "total": ["carrier": "Khác", "orders": 1544, "shipping": 200, "delivered": 1205, "returned": 95, "cancelled": 44, "net": 3_590_000_000]
            ]
            return ([
                "today": today,
                "monthStart": monthStart,
                "period": ["start": q["start"] ?? monthStart, "end": q["end"] ?? today],
                "sentToday": [
                    "day": today,
                    "until": "17:00",
                    "today": 102,
                    "yesterday": 94,
                    "carriers": [
                        ["carrier": "VTP", "today": 44, "yesterday": 40],
                        ["carrier": "SPX", "today": 27, "yesterday": 25],
                        ["carrier": "J&T", "today": 15, "yesterday": 14]
                    ]
                ],
                "monthByPos": [
                    "rows": [
                        ["name": "Siêu Vô Gạo", "sale": 412, "cskh": 188, "other": 0, "total": 600, "net": 1_420_000_000],
                        ["name": "MGT APEX", "sale": 305, "cskh": 96, "other": 0, "total": 401, "net": 960_500_000],
                        ["name": "Thủy sản Megatech", "sale": 221, "cskh": 140, "other": 0, "total": 361, "net": 812_000_000],
                        ["name": "Bio Nano", "sale": 118, "cskh": 64, "other": 0, "total": 182, "net": 402_300_000]
                    ],
                    "total": ["name": "Tổng", "sale": 1056, "cskh": 488, "other": 0, "total": 1544, "net": 3_594_800_000],
                    "other": []
                ],
                "monthCarriers": monthCarriers,
                "periodCarriers": monthCarriers,
                "saleMonth": ["packed": 1000, "returned": 72, "cancelled": 37],
                "otherPartners": [
                    ["name": "VNPost Bưu điện", "orders": 18],
                    ["name": "EMS Quốc tế", "orders": 7],
                    ["name": "Chưa ghi tên hãng trên Pancake", "orders": 3]
                ]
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
            let match = demoOrders(today: today).first { ($0["ref"] as? String) == ref } ?? demoOrders(today: today)[0]
            return ([
                "authorized": true,
                "ref": ref.isEmpty ? "ref_demo_svg_01" : ref,
                "posId": match["posId"] as? String ?? "sieu-vo-gao",
                "posName": match["posName"] as? String ?? "Siêu Vô Gạo",
                "name": match["customer"] as? String ?? "Khách Mẫu Đồng Tháp 01",
                "maskedPhone": match["maskedPhone"] as? String ?? "090•••1101",
                "orderCount": 4,
                "totalNet": 5_420_000,
                "lastOrderAt": match["createdAt"] as? String ?? "\(today)T11:36:00+07:00",
                "lastOrderDaysAgo": 2,
                "assignedName": match["sellerName"] as? String ?? "NV Mẫu Thảo SALE",
                "lastCallOutcome": "Nghe máy · Hẹn lấy thêm vụ sau",
                "lastCallAt": "\(today)T10:15:00+07:00"
            ], 200)

        case "/api/app/don-the":
            let idParam = q["id"] ?? ""
            let orderCode = q["orderId"] ?? idParam.split(separator: ":").last.map(String.init) ?? "MT90101"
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
            let all = demoOrders(today: today)
            let match = all.first { ($0["id"] as? String) == idParam || ($0["orderId"] as? String) == orderCode } ?? all[0]
            return ([
                "authorized": true,
                "id": match["id"] as? String ?? "sieu-vo-gao:MT90101",
                "orderId": match["orderId"] as? String ?? "MT90101",
                "posId": match["posId"] as? String ?? "sieu-vo-gao",
                "posName": match["posName"] as? String ?? "Siêu Vô Gạo",
                "statusCode": match["statusCode"] as? Int ?? 1,
                "statusName": match["statusName"] as? String ?? "Đã xác nhận",
                "net": match["net"] as? Double ?? 1_450_000,
                "primaryProduct": match["primaryProduct"] as? String ?? "Combo Siêu Vô Gạo Đậm Đặc 500ml",
                "itemCount": 5,
                "sellerName": match["sellerName"] as? String ?? "NV Mẫu Thảo SALE",
                "closerName": match["closerName"] as Any? ?? NSNull(),
                "createdAt": match["createdAt"] as? String ?? "\(today)T11:36:00+07:00",
                "firstConfirmedAt": match["firstConfirmedAt"] as Any? ?? NSNull()
            ], 200)

        case "/api/prefs/metrics":
            return ([
                "settings": ["rateBase": "created", "returnBase": "shipped", "success": "delivered"],
                "own": true
            ], 200)

        case "/api/app/modules":
            return ([
                "modules": [
                    ["id": "hr", "title": "Nhân sự MEGATECH", "subtitle": "86 nhân sự chính thức · 3 đề xuất chờ duyệt", "icon": "person.crop.rectangle.stack.fill", "status": "ok", "badge": 3]
                ]
            ], 200)

        case "/api/sync/pos":
            if method == "POST" { return (["ok": true, "records": 142], 200) }
            let shops = ["sieu-vo-gao", "mgt-apex", "thuy-san", "bio-nano", "megaroot", "oxytetra"]
            let rows = shops.enumerated().map { idx, id in
                [
                    "posId": id,
                    "records": 12800 + idx * 1950,
                    "lastSyncAt": "\(today)T12:22:00+07:00",
                    "status": "ok",
                    "errors24h": 0
                ] as [String: Any]
            }
            return (rows, 200)

        case "/api/reports/cskh-badge":
            return (["callsToday": 348, "over20": 27], 200)

        case "/api/reports/pancake-ref":
            let allShops: [(String, Double, Double)] = [
                ("sieu-vo-gao", 48_500_000, 98),
                ("mgt-apex", 34_200_000, 71),
                ("thuy-san", 28_600_000, 58),
                ("bio-nano", 18_400_000, 39),
                ("megaroot", 11_900_000, 27),
                ("oxytetra", 7_000_000, 19)
            ]
            let filterPos = (q["posIds"] ?? "").split(separator: ",").map(String.init).filter { !$0.isEmpty }
            let shops = filterPos.isEmpty ? allShops : allShops.filter { filterPos.contains($0.0) }
            func makePosList(_ mult: Double) -> [[String: Any]] {
                shops.map { id, rev, ord in
                    let r = (rev * mult).rounded()
                    let o = max(1, (ord * mult).rounded())
                    let block: [String: Any] = ["orders": o, "sales": r * 1.05, "revenue": r, "profit": r * 0.34, "quantity": o * 2]
                    let zero: [String: Any] = ["orders": 0, "sales": 0, "revenue": 0, "profit": 0, "quantity": 0]
                    let ret: [String: Any] = ["orders": max(1, (o * 0.03).rounded()), "revenue": (r * 0.03).rounded(), "quantity": 2]
                    let part: [String: Any] = ["total": block, "online": block, "counter": zero, "returned": ret]
                    return ["posId": id, "source": "pancake", "web": part, "pancake": part]
                }
            }
            return ([
                "start": q["start"] ?? today,
                "end": q["end"] ?? today,
                "prevStart": today,
                "prevEnd": today,
                "current": makePosList(1.0),
                "previous": makePosList(0.84)
            ], 200)

        case "/api/reports/sections":
            let filterPos = (q["posIds"] ?? "").split(separator: ",").map(String.init).filter { !$0.isEmpty }
            let posScale = filterPos.isEmpty ? 1.0 : 0.31
            let mk = k * posScale
            let saleNet = (2_380_000_000 * mk).rounded()
            let cskhNet = (1_280_000_000 * mk).rounded()
            let mktNet = (1_120_000_000 * mk).rounded()
            let sentNet = (3_410_000_000 * mk).rounded()
            let saleOrd = max(6, (4860 * mk).rounded())
            let cskhOrd = max(4, (2620 * mk).rounded())
            let mktOrd = max(5, (2290 * mk).rounded())
            let sentOrd = max(9, (6980 * mk).rounded())
            let retOrd = max(1, (sentOrd * 0.076).rounded())
            return ([
                "sale": ["orders": saleOrd, "net": saleNet, "created": (saleOrd / 0.442).rounded(), "closedNow": saleOrd, "rate": 44.2],
                "cskh": [
                    "orders": cskhOrd, "net": cskhNet, "aov": (cskhNet / cskhOrd).rounded(),
                    "self": ["orders": (cskhOrd * 0.71).rounded(), "net": (cskhNet * 0.72).rounded()],
                    "fromMkt": ["orders": (cskhOrd * 0.29).rounded(), "net": (cskhNet * 0.28).rounded()]
                ],
                "mkt": ["orders": mktOrd, "net": mktNet, "aov": (mktNet / mktOrd).rounded(), "cost": (156_000_000 * mk).rounded(), "created": (mktOrd / 0.51).rounded(), "closedNow": mktOrd, "rate": 51.0],
                "shipping": [
                    "total": ["orders": sentOrd, "net": sentNet, "returned": retOrd, "returnedNet": (sentNet * 0.074).rounded(), "rateOrders": 7.6, "rateNet": 7.4],
                    "sale": ["orders": (sentOrd * 0.65).rounded(), "net": (sentNet * 0.65).rounded(), "returned": (retOrd * 0.74).rounded(), "returnedNet": (sentNet * 0.055).rounded(), "rateOrders": 8.4, "rateNet": 8.1],
                    "cskh": ["orders": (sentOrd * 0.35).rounded(), "net": (sentNet * 0.35).rounded(), "returned": (retOrd * 0.26).rounded(), "returnedNet": (sentNet * 0.019).rounded(), "rateOrders": 5.4, "rateNet": 5.2]
                ],
                "syncedAt": "\(today)T12:22:00+07:00",
                "productSegment": q["productSegment"] ?? "all",
                "period": ["start": q["start"] ?? today, "end": q["end"] ?? today],
                "sentBasis": "sent"
            ], 200)

        case "/api/reports/overview":
            let team = q["team"] ?? "all"
            let filterPos = (q["posIds"] ?? "").split(separator: ",").map(String.init).filter { !$0.isEmpty }
            let posScale = filterPos.isEmpty ? 1.0 : 0.31
            let teamScale = team == "sale" ? 0.65 : team == "cskh" ? 0.35 : 1.0
            let m = k * teamScale * posScale
            let totalNet = (3_660_000_000 * m).rounded()
            let closedOrd = max(6, (7480 * m).rounded())
            let allOrd = (closedOrd / 0.438).rounded()
            let rate = team == "cskh" ? 37.8 : team == "sale" ? 44.2 : 43.8
            let retRatio = team == "cskh" ? 3.4 : 4.2

            let allPosSpecs: [(String, Double, Double, Double, [Double])] = [
                ("sieu-vo-gao", 0.31, 52.4, 2.7, [1.00, 1.08, 1.15, 1.22, 1.30, 1.38, 1.46]),
                ("mgt-apex", 0.23, 44.6, 4.1, [0.95, 1.00, 1.04, 1.09, 1.12, 1.18, 1.24]),
                ("thuy-san", 0.19, 41.8, 4.5, [0.90, 0.94, 0.92, 1.01, 1.06, 1.11, 1.16]),
                ("bio-nano", 0.13, 37.2, 5.8, [1.05, 1.02, 0.99, 1.00, 0.97, 0.98, 0.96]),
                ("megaroot", 0.08, 46.5, 3.6, [0.85, 0.91, 0.95, 1.02, 1.08, 1.12, 1.19]),
                ("oxytetra", 0.06, 31.4, 8.2, [1.15, 1.08, 1.01, 0.95, 0.89, 0.84, 0.79])
            ]
            let posSpecs = filterPos.isEmpty ? allPosSpecs : allPosSpecs.filter { filterPos.contains($0.0) }.map { ($0.0, 1.0 / Double(max(1, filterPos.count)), $0.2, $0.3, $0.4) }
            let byPos: [[String: Any]] = posSpecs.map { id, share, r, ret, _ in
                let pNet = (totalNet * share).rounded()
                let pClosed = max(3, (closedOrd * share).rounded())
                let pAll = max(pClosed, (pClosed / (r / 100)).rounded())
                return [
                    "posId": id,
                    "closedOrders": pClosed,
                    "closedNet": pNet,
                    "orders": pAll,
                    "assignedOrders": pAll,
                    "rate": r,
                    "returnRatio": ret,
                    "cancelRatio": 2.4
                ]
            }

            var series: [[String: Any]] = []
            for dayIdx in 0..<7 {
                let bucket = String(format: "%@-%02d", ym, max(1, 10 + dayIdx))
                for (id, share, r, _, trend) in posSpecs {
                    let dayNet = (totalNet / 7.0 * share * trend[dayIdx]).rounded()
                    let dayClosed = max(1, (closedOrd / 7.0 * share * trend[dayIdx]).rounded())
                    series.append([
                        "bucket": bucket,
                        "posId": id,
                        "orders": (dayClosed * 2.1).rounded(),
                        "closedOrders": dayClosed,
                        "closedNet": dayNet,
                        "rate": r,
                        "groups": [
                            "delivered": ["orders": (dayClosed * 0.76).rounded(), "net": (dayNet * 0.76).rounded()],
                            "shipping": ["orders": (dayClosed * 0.18).rounded(), "net": (dayNet * 0.18).rounded()],
                            "returned": ["orders": max(1, (dayClosed * 0.04).rounded()), "net": (dayNet * 0.04).rounded()]
                        ]
                    ])
                }
            }

            let staffSpecs: [(String, String, String, Double, Double)] = [
                ("emp-1", "NV901 - Lê Thị Mẫu SALE", "Sale", 0.16, 54.2),
                ("emp-2", "NV902 - Trần Thu Mẫu SALE", "Sale", 0.12, 46.8),
                ("emp-3", "NV905 - Nguyễn Minh Mẫu CSKH", "CSKH", 0.115, 43.1),
                ("emp-4", "NV903 - Đỗ Minh Mẫu SALE", "Sale", 0.118, 38.4),
                ("emp-5", "NV904 - Phạm Thị Thu Mẫu SALE", "Sale", 0.10, 31.8)
            ]
            let byEmp: [[String: Any]] = staffSpecs.map { id, name, dept, share, r in
                let eNet = (totalNet * share).rounded()
                let eClosed = max(4, (closedOrd * share).rounded())
                let eAss = max(eClosed, (eClosed / (r / 100)).rounded())
                return [
                    "sellerId": id,
                    "name": name,
                    "department": dept,
                    "orders": eAss,
                    "closedOrders": eClosed,
                    "closedNet": eNet,
                    "assignedOrders": eAss,
                    "closeRate": r,
                    "assignedCloseRate": r,
                    "averageOrder": (eNet / eClosed).rounded(),
                    "rateTop": eClosed,
                    "rateDen": eAss,
                    "rate": r,
                    "returnRatio": r < 35 ? 7.9 : 3.8
                ]
            }

            func makePeriod(mult: Double) -> [String: Any] {
                let net = (totalNet * mult).rounded()
                let cOrd = max(5, (closedOrd * mult).rounded())
                let aOrd = max(cOrd, (allOrd * mult).rounded())
                return [
                    "total": [
                        "orders": aOrd,
                        "closedOrders": cOrd,
                        "closedNet": net,
                        "closedDiscount": (net * 0.04).rounded(),
                        "closedGross": (net * 1.04).rounded(),
                        "averageOrder": (net / cOrd).rounded(),
                        "customers": (cOrd * 0.91).rounded(),
                        "closedCustomers": (cOrd * 0.88).rounded(),
                        "closeRate": rate,
                        "rateTop": cOrd,
                        "rateDen": aOrd,
                        "rate": rate,
                        "assignedOrders": aOrd,
                        "returnRatio": retRatio,
                        "cancelRatio": 2.6,
                        "groups": [
                            "new": ["orders": 2.0, "net": 3_860_000],
                            "confirmed": ["orders": (cOrd * 0.16).rounded(), "net": (net * 0.16).rounded()],
                            "shipping": ["orders": (cOrd * 0.24).rounded(), "net": (net * 0.24).rounded()],
                            "delivered": ["orders": (cOrd * 0.56).rounded(), "net": (net * 0.56).rounded()],
                            "returned": ["orders": max(1, (cOrd * 0.042).rounded()), "net": (net * 0.042).rounded()],
                            "cancelled": ["orders": max(1, (cOrd * 0.026).rounded()), "net": (net * 0.026).rounded()]
                        ]
                    ],
                    "byPos": byPos,
                    "byEmployee": byEmp,
                    "series": series
                ]
            }

            return ([
                "current": makePeriod(mult: 1.0),
                "compare": makePeriod(mult: 0.83),
                "syncedAt": "\(today)T12:22:00+07:00"
            ], 200)

        case "/api/marketing/analytics":
            let net = (1_120_000_000 * k).rounded()
            let cost = (157_500_000 * k).rounded()
            let phones = max(18, (4380 * k).rounded())
            let closed = max(10, (2290 * k).rounded())
            func metrics(_ mult: Double, roasVal: Double) -> [String: Any] {
                let n = (net * mult).rounded()
                let c = max(100_000, (n / roasVal).rounded())
                let ph = max(5, (phones * mult).rounded())
                let cl = max(3, (closed * mult).rounded())
                return [
                    "cost": c, "net": n, "closed": cl, "orders": (cl * 1.25).rounded(), "phones": ph,
                    "coveredNet": n, "coveredClosed": cl, "coveredPhones": ph, "marketers": 12,
                    "roas": roasVal, "costPerClosed": (c / cl).rounded(), "costPerLead": (c / ph).rounded(),
                    "newNet": (n * 0.74).rounded(), "cskhNet": (n * 0.26).rounded(), "otherNet": 0
                ]
            }
            let timeline: [[String: Any]] = (0..<7).map { idx in
                var item = metrics(0.11 + Double(idx) * 0.016, roasVal: 5.8 + Double(idx) * 0.25)
                item["key"] = String(format: "%@-%02d", ym, 10 + idx)
                return item
            }
            let people: [[String: Any]] = [
                ["id": "mkt-1", "name": "NV014 - Lê Văn Mẫu LEADER MKT", "teamId": "tm-1", "picked": true, "prevNet": net * 0.22].merging(metrics(0.28, roasVal: 8.2)) { a, _ in a },
                ["id": "mkt-2", "name": "NV011 - Phạm Văn Mẫu MKT", "teamId": "tm-1", "picked": true, "prevNet": net * 0.19].merging(metrics(0.24, roasVal: 6.9)) { a, _ in a },
                ["id": "mkt-3", "name": "NV121 - Trần Thị Mẫu MKT", "teamId": "tm-2", "picked": true, "prevNet": net * 0.17].merging(metrics(0.18, roasVal: 4.8)) { a, _ in a },
                ["id": "mkt-4", "name": "NV177 - Nguyễn Văn Mẫu MKT", "teamId": "tm-2", "picked": true, "prevNet": net * 0.15].merging(metrics(0.12, roasVal: 2.7)) { a, _ in a }
            ]
            let teams: [[String: Any]] = [
                ["id": "tm-1", "name": "Team MKT Nông nghiệp 1", "people": 6, "prevNet": net * 0.45].merging(metrics(0.56, roasVal: 7.6)) { a, _ in a },
                ["id": "tm-2", "name": "Team MKT Thủy sản 2", "people": 6, "prevNet": net * 0.36].merging(metrics(0.44, roasVal: 5.2)) { a, _ in a }
            ]
            let products: [[String: Any]] = [
                ["product": "Siêu Vô Gạo & Megaroot", "matched": ["sieu-vo-gao", "megaroot"], "linked": true].merging(metrics(0.46, roasVal: 7.9)) { a, _ in a },
                ["product": "Gentadox Thủy sản", "matched": ["thuy-san"], "linked": true].merging(metrics(0.32, roasVal: 6.1)) { a, _ in a },
                ["product": "Oxytetra & Bio Nano", "matched": ["oxytetra", "bio-nano"], "linked": true].merging(metrics(0.22, roasVal: 3.8)) { a, _ in a }
            ]
            return ([
                "period": ["start": q["start"] ?? today, "end": q["end"] ?? today],
                "previous": ["start": today, "end": today],
                "bucket": "day",
                "filters": [:],
                "current": [
                    "cost": cost, "net": net, "closed": closed, "orders": (closed * 1.28).rounded(), "phones": phones,
                    "coveredNet": net, "coveredClosed": closed, "coveredPhones": phones, "marketers": 12,
                    "roas": 7.11, "costPerClosed": (cost / closed).rounded(), "costPerLead": (cost / phones).rounded(),
                    "newNet": (net * 0.73).rounded(), "cskhNet": (net * 0.27).rounded(), "otherNet": 0
                ],
                "prev": metrics(0.82, roasVal: 6.1),
                "timeline": timeline,
                "people": people,
                "teams": teams,
                "products": products
            ], 200)

        case "/api/reports/van-don":
            let sent = max(24, (6980 * k).rounded())
            let sentNet = (3_410_000_000 * k).rounded()
            func vdLine(key: String, label: String, mult: Double, retRate: Double, waitCount: Double) -> [String: Any] {
                let s = max(6, (sent * mult).rounded())
                let sn = (sentNet * mult).rounded()
                let r = max(1, (s * retRate / 100).rounded())
                return [
                    "key": key, "label": label, "closed": (s * 1.06).rounded(), "closedNet": (sn * 1.06).rounded(),
                    "confirmed": s, "waiting": waitCount, "failed": max(1, (waitCount * 0.4).rounded()), "cancelledAfter": max(1, (s * 0.02).rounded()),
                    "sent": s, "sentNet": sn, "delivered": (s - r).rounded(), "returned": r, "returnedNet": (sn * retRate / 100).rounded(),
                    "confirmRate": 93.4, "failRate": 3.8, "returnRate": retRate, "returnRateNet": retRate - 0.2
                ]
            }
            return ([
                "total": vdLine(key: "total", label: "Toàn bộ Vận đơn", mult: 1.0, retRate: 7.6, waitCount: 19),
                "sellerDepts": [
                    vdLine(key: "sale", label: "Đơn từ Sale", mult: 0.65, retRate: 8.4, waitCount: 13),
                    vdLine(key: "cskh", label: "Đơn từ CSKH", mult: 0.35, retRate: 5.4, waitCount: 6)
                ],
                "confirmers": [
                    vdLine(key: "vd-1", label: "NV Mẫu Linh (VĐ)", mult: 0.42, retRate: 4.8, waitCount: 4),
                    vdLine(key: "vd-2", label: "NV Mẫu Nam (VĐ)", mult: 0.33, retRate: 6.9, waitCount: 7),
                    vdLine(key: "vd-3", label: "NV Mẫu Duyên (VĐ)", mult: 0.25, retRate: 9.2, waitCount: 8)
                ],
                "reasons": [
                    ["reason": "Gọi 3 cuộc khách chưa nghe máy", "n": 11],
                    ["reason": "Khách hẹn chiều xác nhận lại địa chỉ", "n": 5],
                    ["reason": "Sai số điện thoại / thuê bao khoá", "n": 3]
                ],
                "sellers": [
                    ["key": "emp-1", "label": "NV Mẫu Thảo SALE", "dept": "Sale", "closed": 160, "sent": 152, "sentNet": 74_500_000, "returned": 6, "returnedNet": 2_900_000, "returnRate": 3.9, "returnRateNet": 3.8],
                    ["key": "emp-5", "label": "NV Mẫu Ánh SALE", "dept": "Sale", "closed": 98, "sent": 91, "sentNet": 43_200_000, "returned": 9, "returnedNet": 4_400_000, "returnRate": 9.9, "returnRateNet": 10.1]
                ],
                "syncedAt": "\(today)T12:22:00+07:00",
                "period": ["start": q["start"] ?? today, "end": q["end"] ?? today],
                "sentBasis": "sent"
            ], 200)

        case "/api/reports/pipeline":
            let base = max(40, (484 * (k < 0.2 ? 1.0 : k * 4.5)).rounded())
            func b(_ mult: Double) -> [String: Any] {
                let o = max(2, (base * mult).rounded())
                let n = (o * 485_000).rounded()
                return ["orders": o, "net": n, "gross": (n * 1.04).rounded()]
            }
            return ([
                "basis": q["basis"] ?? "confirmed",
                "total": [
                    "unconfirmed": ["orders": 2.0, "net": 3_860_000, "gross": 3_860_000],
                    "processing": b(0.18),
                    "shipping": b(0.29),
                    "delivered": b(0.45),
                    "returned": b(0.044),
                    "cancelled": b(0.025),
                    "shipped": b(0.78),
                    "closed": b(0.95)
                ],
                "byEmployee": [],
                "byPos": []
            ], 200)

        case "/api/reports/shift":
            let hours: [[String: Any]] = [8, 9, 10, 11, 12].enumerated().map { i, h in
                let val = Double([14_200_000, 26_800_000, 34_500_000, 41_900_000, 31_200_000][i])
                return ["hour": String(format: "%02d:00", h), "received": Double(45 + i * 12), "closed": Double(22 + i * 7), "value": val]
            }
            return ([
                "date": today,
                "shift": "morning",
                "hours": ["start": 8, "end": 17],
                "isToday": true,
                "syncedAt": "\(today)T12:22:00+07:00",
                "total": ["received": 392, "closed": 186, "rate": 47.4],
                "yesterday": ["received": 360, "closed": 154, "rate": 42.8],
                "staff": [
                    ["employeeId": "emp-1", "name": "NV Mẫu Thảo SALE", "department": "Sale", "received": 48, "closed": 27, "rate": 56.2, "hotValue": 14_800_000, "pending": 3, "posIds": ["sieu-vo-gao"]],
                    ["employeeId": "emp-2", "name": "NV Mẫu Khánh SALE", "department": "Sale", "received": 44, "closed": 21, "rate": 47.7, "hotValue": 11_200_000, "pending": 4, "posIds": ["mgt-apex"]],
                    ["employeeId": "emp-5", "name": "NV Mẫu Ánh SALE", "department": "Sale", "received": 38, "closed": 12, "rate": 31.5, "hotValue": 5_600_000, "pending": 9, "posIds": ["oxytetra"]]
                ],
                "feed": [
                    ["id": "fd-1", "orderId": "MT90101", "posName": "Siêu Vô Gạo", "customer": "Khách Mẫu 01", "closer": "NV Mẫu Linh", "at": "\(today)T11:42:00+07:00", "net": 1_450_000],
                    ["id": "fd-2", "orderId": "MT90102", "posName": "MGT APEX", "customer": "Khách Mẫu 02", "closer": "NV Mẫu Nam", "at": "\(today)T11:31:00+07:00", "net": 890_000]
                ],
                "alerts": [],
                "hourly": hours
            ], 200)

        case "/api/targets":
            return ([
                "month": ym,
                "items": [
                    ["scope": "team", "refId": "team-sale-1", "revenue": 1_800_000_000, "closedOrders": 3600, "workingDays": 26],
                    ["scope": "team", "refId": "team-sale-2", "revenue": 1_200_000_000, "closedOrders": 2400, "workingDays": 26],
                    ["scope": "team", "refId": "team-cskh-1", "revenue": 2_000_000_000, "closedOrders": 4000, "workingDays": 26],
                    ["scope": "team", "refId": "team-mkt-1", "revenue": 1_280_000_000, "closedOrders": 2500, "workingDays": 26],
                    ["scope": "employee", "refId": "emp-1", "revenue": 300_000_000, "closedOrders": 600, "workingDays": 26],
                    ["scope": "employee", "refId": "emp-2", "revenue": 300_000_000, "closedOrders": 600, "workingDays": 26],
                    ["scope": "employee", "refId": "emp-3", "revenue": 280_000_000, "closedOrders": 560, "workingDays": 26],
                    ["scope": "employee", "refId": "emp-4", "revenue": 400_000_000, "closedOrders": 800, "workingDays": 26],
                    ["scope": "employee", "refId": "mkt-1", "revenue": 350_000_000, "closedOrders": 700, "workingDays": 26],
                    ["scope": "employee", "refId": "mkt-2", "revenue": 320_000_000, "closedOrders": 640, "workingDays": 26],
                    ["scope": "employee", "refId": "mkt-3", "revenue": 420_000_000, "closedOrders": 840, "workingDays": 26],
                    ["scope": "pos", "refId": "sieu-vo-gao", "revenue": 1_400_000_000, "closedOrders": 2800, "workingDays": 26]
                ]
            ], 200)

        case "/api/teams":
            return ([
                "teams": [
                    ["id": "team-sale-1", "name": "Sale Nông Nghiệp 1", "office": "TP.HCM", "dept": "sale", "people": 14, "mentor": "NV Mẫu Thảo"],
                    ["id": "team-sale-2", "name": "Sale Thủy Sản 2", "office": "Cần Thơ", "dept": "sale", "people": 12, "mentor": "NV Mẫu Khánh"],
                    ["id": "team-cskh-1", "name": "CSKH Chăm Khách Cũ", "office": "TP.HCM", "dept": "cskh", "people": 16, "mentor": "NV Mẫu Minh"],
                    ["id": "team-mkt-1", "name": "Marketing Tổng Lực", "office": "TP.HCM", "dept": "mkt", "people": 12, "mentor": "NV Mẫu Huy"]
                ]
            ], 200)

        case "/api/raw/orders":
            // Sửa lỗi C2: lọc chuẩn theo group (new / unconfirmed chỉ trả đúng đơn Mới chờ xác nhận, không lẫn đơn đã xác nhận/đang giao/hoàn), posIds và q!
            let groupFilter = (q["group"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let posFilter = (q["posIds"] ?? "").split(separator: ",").map(String.init).filter { !$0.isEmpty }
            let search = (q["q"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()

            let filtered = demoOrders(today: today).filter { o in
                let code = o["statusCode"] as? Int ?? -1
                let confirmed = o["firstConfirmedAt"] != nil
                if !posFilter.isEmpty, let pid = o["posId"] as? String, !posFilter.contains(pid) {
                    return false
                }
                switch groupFilter {
                case "", "all":
                    break
                case "new", "unconfirmed":
                    if code != 0 || confirmed { return false }
                case "closed":
                    if !confirmed || code == 6 { return false }
                case "confirmed", "processing":
                    if code != 1 { return false }
                case "shipping":
                    if code != 2 { return false }
                case "shipped":
                    if ![2, 3, 4, 5].contains(code) { return false }
                case "delivered":
                    if code != 3 { return false }
                case "returned":
                    if ![4, 5].contains(code) { return false }
                case "cancelled":
                    if code != 6 { return false }
                default:
                    break
                }
                if let locRaw = q["loc"], !locRaw.isEmpty {
                    let rowCarrier = ShippingCarrier.from(o["carrier"] as? String).rawValue
                    if !locRaw.contains("\"\(rowCarrier)\"") { return false }
                }
                if !search.isEmpty {
                    let hay = [
                        o["orderId"] as? String ?? "",
                        o["customer"] as? String ?? "",
                        o["phone"] as? String ?? "",
                        o["dial"] as? String ?? "",
                        o["trackingCode"] as? String ?? "",
                        o["carrier"] as? String ?? "",
                        o["posName"] as? String ?? ""
                    ].joined(separator: " ").lowercased()
                    if !hay.contains(search) { return false }
                }
                return true
            }
            return (["page": 1, "hasMore": false, "orders": filtered], 200)

        case "/api/app/don-chi-tiet", "/api/raw/orders/detail":
            let idParam = q["id"] ?? "sieu-vo-gao:MT90101"
            if idParam == "oxytetra:MT90999" {
                return (["error": "Bạn không có quyền xem chi tiết đơn hàng này."], 403)
            }
            let all = demoOrders(today: today)
            let m = all.first { ($0["id"] as? String) == idParam || ($0["orderId"] as? String) == idParam } ?? all[0]
            let wantDial = q["dial"] == "1"
            let gross = m["currentTotal"] as? Double ?? 1_520_000
            let discount = m["discount"] as? Double ?? 70_000
            let net = m["net"] as? Double ?? 1_450_000
            let ship = m["shippingFee"] as? Double ?? 0
            var detail: [String: Any] = [
                "id": m["id"] as? String ?? "sieu-vo-gao:MT90101",
                "orderId": m["orderId"] as? String ?? "MT90101",
                "posId": m["posId"] as? String ?? "sieu-vo-gao",
                "posName": m["posName"] as? String ?? "Siêu Vô Gạo",
                "phone": m["maskedPhone"] as? String ?? "090•••1101",
                "maskedPhone": m["maskedPhone"] as? String ?? "090•••1101",
                "phoneRef": m["ref"] as? String ?? "ref_demo_svg_01",
                "customer": m["customer"] as? String ?? "Khách Mẫu Đồng Tháp 01",
                "createdAt": m["createdAt"] as? String ?? "\(today)T11:36:00+07:00",
                "updatedAt": "\(today)T11:45:00+07:00",
                "statusCode": m["statusCode"] as? Int ?? 1,
                "statusName": m["statusName"] as? String ?? "Đã xác nhận",
                "subStatus": m["subStatus"] as Any? ?? 1,
                "sellerName": m["sellerName"] as? String ?? "NV Mẫu Thảo SALE",
                "creatorName": m["sellerName"] as? String ?? "NV Mẫu Thảo SALE",
                "sellerAssignedAt": "\(today)T11:36:15+07:00",
                "closerName": m["closerName"] as Any? ?? NSNull(),
                "firstConfirmedAt": m["firstConfirmedAt"] as Any? ?? NSNull(),
                "responseMinutes": m["responseMinutes"] as Any? ?? NSNull(),
                "firstSentAt": m["firstSentAt"] as Any? ?? NSNull(),
                "deliveredAt": m["deliveredAt"] as Any? ?? NSNull(),
                "returnedAt": m["returnedAt"] as Any? ?? NSNull(),
                "returnedReason": m["returnedReason"] as Any? ?? NSNull(),
                "marketerName": m["marketerName"] as? String ?? "NV Mẫu Huy MKT",
                "source": m["source"] as? String ?? "Facebook Ads",
                "trackingCode": m["trackingCode"] as Any? ?? NSNull(),
                "carrierName": m["carrierName"] as Any? ?? NSNull(),
                "gross": gross,
                "discount": discount,
                "net": net,
                "shippingFee": ship,
                "cod": net + ship,
                "quantity": 5,
                "address": "Ấp 3, Xã Mỹ Đông, Huyện Tháp Mười",
                "province": "Đồng Tháp",
                "warehouse": "Kho Trung Tâm Miền Tây",
                "note": "Khách dặn giao giờ hành chính, gọi trước 15 phút.",
                "items": [
                    ["name": m["primaryProduct"] as? String ?? "Combo Siêu Vô Gạo Đậm Đặc 500ml", "quantity": 4, "price": (gross / 4).rounded(), "discount": discount, "total": net],
                    ["name": "Gói kích rễ Megaroot (Quà tặng)", "quantity": 1, "price": 0, "total": 0, "bonus": true]
                ],
                "history": [
                    ["fromName": "Mới tạo", "toName": "Chờ xác nhận", "by": m["sellerName"] as? String ?? "NV Mẫu Thảo SALE", "at": "\(today)T11:36:15+07:00"],
                    ["fromName": "Chờ xác nhận", "toName": m["statusName"] as? String ?? "Đã xác nhận", "by": m["closerName"] as? String ?? "Hệ thống POS", "at": (m["firstConfirmedAt"] as? String) ?? "\(today)T11:42:00+07:00"]
                ],
                "calls": [
                    ["id": "cl-1", "user_id": "nv-cskh", "outcome": "nghe", "kenh": "sim", "content": "Đã xác nhận đúng địa chỉ & hướng dẫn liều pha", "created_at": "\(today)T11:40:00+07:00"],
                    ["id": "cl-2", "user_id": "nv-cskh", "outcome": "hen_goi_lai", "kenh": "zalo", "content": "Khách hẹn 10 ngày sau gọi tư vấn đợt 2", "created_at": "\(today)T12:05:00+07:00"]
                ]
            ]
            if wantDial {
                detail["dialPhone"] = m["dial"] as? String ?? "0900001101"
            }
            return (detail, 200)

        case "/api/reports/customers/detail", "/api/reports/customer-detail":
            let ref = q["ref"] ?? ""
            if ref == "ref_demo_locked_pos" {
                return (["error": "Bạn không có quyền xem khách POS này."], 403)
            }
            let all = demoOrders(today: today)
            let m = all.first { ($0["ref"] as? String) == ref || ($0["posId"] as? String) == q["posId"] } ?? all[0]
            let posId = m["posId"] as? String ?? "sieu-vo-gao"
            let posName = m["posName"] as? String ?? "Siêu Vô Gạo"
            let custName = m["customer"] as? String ?? "Khách Mẫu Đồng Tháp 01"
            let masked = m["maskedPhone"] as? String ?? "090•••1101"
            return ([
                "phone": masked,
                "posId": posId,
                "posName": posName,
                "callLogsAvailable": true,
                "stats": [
                    "name": custName,
                    "sellerName": m["sellerName"] as? String ?? "NV Mẫu Thảo SALE",
                    "orders": 4,
                    "closedOrders": 4,
                    "successOrders": 3,
                    "successNet": 5_420_000,
                    "averageOrder": 1_806_000,
                    "returnedOrders": 0,
                    "cancelledOrders": 0,
                    "firstOrderAt": "2026-09-12",
                    "lastOrderAt": today,
                    "lastSuccessAt": today
                ],
                "profile": [
                    "address": "Ấp 3, Xã Mỹ Đông, Huyện Tháp Mười",
                    "province": "Đồng Tháp",
                    "customerSince": "2026-09-12",
                    "tags": ["Khách thân thiết", "Ruộng 3 mẫu"],
                    "notes": [
                        "[Web · NV160] Nghe máy (Sim): Khách hài lòng vụ trước, lấy thêm 4 chai Siêu Vô Gạo",
                        "Ghi chú Pancake: Giao buổi sáng trước 11h"
                    ],
                    "sources": ["Facebook Ads", "Khách cũ tái mua"],
                    "marketers": ["NV Mẫu Huy MKT"]
                ],
                "orders": [
                    [
                        "id": m["id"] as? String ?? "sieu-vo-gao:MT90101",
                        "sourceOrderId": m["orderId"] as? String ?? "MT90101",
                        "createdAt": m["createdAt"] as? String ?? "\(today)T11:36:00+07:00",
                        "statusCode": m["statusCode"] as? Int ?? 1,
                        "statusName": m["statusName"] as? String ?? "Đã xác nhận",
                        "sellerName": m["sellerName"] as? String ?? "NV Mẫu Thảo SALE",
                        "closerName": m["closerName"] as? String ?? "NV Mẫu Linh VĐ",
                        "confirmedAt": m["firstConfirmedAt"] as? String ?? "\(today)T11:42:00+07:00",
                        "gross": 1_520_000,
                        "net": m["net"] as? Double ?? 1_450_000,
                        "note": "Giao giờ hành chính",
                        "successRank": 3,
                        "items": [
                            ["name": m["primaryProduct"] as? String ?? "Combo Siêu Vô Gạo Đậm Đặc 500ml", "quantity": 4, "price": 380_000, "discount": 70_000, "total": 1_450_000]
                        ]
                    ]
                ],
                "calls": [
                    ["id": "cl-c1", "user_id": "nv-cskh-1", "outcome": "nghe", "kenh": "sim", "content": "Khách nghe máy, chốt đơn tái mua vụ Đông Xuân", "created_at": "\(today)T10:15:00+07:00"],
                    ["id": "cl-c2", "user_id": "nv-cskh-1", "outcome": "hen_goi_lai", "kenh": "zalo", "content": "Hẹn tuần sau kiểm tra tình trạng trổ bông", "created_at": "\(today)T10:22:00+07:00"]
                ]
            ], 200)

        case "/api/reports/customers":
            return ([
                "page": 1, "hasMore": false, "total": 3,
                "segments": ["active": 1240, "loyal": 680, "risk": 190, "dormant": 310, "ltvTotal": 4_850_000_000],
                "groups": ["total": 2420, "never": 180, "30-45": 410, "46-60": 260, "61-90": 190, "90+": 310],
                "groupNets": ["30-45": 820_000_000, "46-60": 510_000_000, "61-90": 340_000_000, "90+": 490_000_000],
                "customers": [
                    ["posId": "sieu-vo-gao", "posName": "Siêu Vô Gạo", "phone": "090•••1101", "name": "Khách Mẫu Đồng Tháp 01", "sellerName": "NV Mẫu Thảo SALE", "lastOrderAt": today, "successOrders": 3, "successNet": 5_420_000, "lastSuccessAt": today, "daysSinceSuccess": 1],
                    ["posId": "mgt-apex", "posName": "MGT APEX", "phone": "090•••1102", "name": "Khách Mẫu An Giang 02", "sellerName": "NV Mẫu Minh CSKH", "lastOrderAt": today, "successOrders": 2, "successNet": 3_180_000, "lastSuccessAt": today, "daysSinceSuccess": 4],
                    ["posId": "thuy-san", "posName": "Thủy sản Megatech", "phone": "090•••1103", "name": "Khách Mẫu Bạc Liêu 03", "sellerName": "NV Mẫu Khánh SALE", "lastOrderAt": today, "successOrders": 1, "successNet": 2_680_000, "lastSuccessAt": today, "daysSinceSuccess": 9]
                ]
            ], 200)

        case "/api/reports/repurchase":
            return ([
                "summary": [
                    "levels": [
                        ["level": 1, "label": "Mua lần 1", "customers": 1420, "orders": 1420, "net": 1_890_000_000],
                        ["level": 2, "label": "Mua lần 2", "customers": 580, "orders": 580, "net": 840_000_000],
                        ["level": 3, "label": "Mua từ lần 3+", "customers": 310, "orders": 620, "net": 930_000_000]
                    ],
                    "repurchase": ["customers": 890, "orders": 1200, "net": 1_770_000_000],
                    "successOrders": 2620
                ],
                "funnel": ["once": 1420, "twice": 580, "thrice": 310],
                "byEmployee": [],
                "byTag": [],
                "recent": []
            ], 200)

        case "/api/reports/batches":
            return ([
                "batches": [
                    ["posId": "sieu-vo-gao", "posName": "Siêu Vô Gạo", "month": ym, "sellerId": "emp-1", "sellerName": "NV Mẫu Thảo SALE", "received": 420, "buyers": 198, "repeatBuyers": 64, "buyRate": 47.1, "orders": 240, "net": 312_000_000],
                    ["posId": "mgt-apex", "posName": "MGT APEX", "month": ym, "sellerId": "emp-2", "sellerName": "NV Mẫu Khánh SALE", "received": 380, "buyers": 162, "repeatBuyers": 49, "buyRate": 42.6, "orders": 195, "net": 248_000_000]
                ]
            ], 200)

        case "/api/sat/hr/overview":
            return ([
                "from": ym + "-01",
                "to": today,
                "total": ["start": 83, "end": 86, "joined": 5, "left": 2, "turnover": 2.3],
                "probation": 9,
                "unplaced": 0,
                "pending": 3,
                "offices": [
                    ["id": "hcm", "name": "Trụ sở TP.HCM", "headcount": 58, "joined": 3, "left": 1, "probation": 6],
                    ["id": "ct", "name": "Chi nhánh Cần Thơ", "headcount": 28, "joined": 2, "left": 1, "probation": 3]
                ],
                "departments": [
                    ["id": "d-sale", "name": "Khối Sale", "kind": "board", "headcount": 30, "joined": 2, "left": 1, "turnover": 3.3],
                    ["id": "d-cskh", "name": "Khối CSKH", "kind": "board", "headcount": 20, "joined": 1, "left": 0, "turnover": 0.0],
                    ["id": "d-mkt", "name": "Khối Marketing", "kind": "board", "headcount": 16, "joined": 1, "left": 1, "turnover": 6.2],
                    ["id": "d-vd", "name": "Khối Vận đơn & Kho", "kind": "board", "headcount": 20, "joined": 1, "left": 0, "turnover": 0.0]
                ],
                "series": [
                    ["month": "2026-09", "headcount": 78, "joined": 4, "left": 1],
                    ["month": "2026-10", "headcount": 81, "joined": 5, "left": 2],
                    ["month": "2026-11", "headcount": 83, "joined": 3, "left": 1],
                    ["month": ym, "headcount": 86, "joined": 5, "left": 2]
                ],
                "joined": [],
                "left": []
            ], 200)

        default:
            return ([:], 200)
        }
    }
}
#endif
