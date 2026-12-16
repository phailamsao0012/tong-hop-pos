#if DEBUG
import Foundation
import SwiftUI

/// Chế độ trải nghiệm trực tiếp giao diện V3.0 với dữ liệu mẫu 6 POS & 5 Phòng ban (chỉ biên dịch ở bản DEBUG).
/// Không gửi bất kỳ request nào ra mạng khi đang bật; khi đăng xuất tự tắt hoàn toàn.
enum DemoMode {
    private static let lock = NSLock()
    private static var _active = ProcessInfo.processInfo.environment["MEGATECH_DEMO"] == "1"

    static var isActive: Bool {
        get { lock.lock(); defer { lock.unlock() }; return _active }
        set { lock.lock(); defer { lock.unlock() }; _active = newValue }
    }

    @MainActor static func enter(auth: AuthModel, intro: IntroState? = nil, appLock: AppLock? = nil) async {
        isActive = true
        intro?.stage = .done
        appLock?.locked = false
        SessionStore.rememberSession = false
        SessionStore.token = "demo_v3_fintech_session"
        await auth.restore(celebrate: false)
    }

    static func exit() {
        isActive = false
    }

    static func reply(for req: URLRequest) -> (data: Data, status: Int)? {
        guard isActive, let url = req.url else { return nil }
        let path = url.path
        let comps = URLComponents(url: url, resolvingAgainstBaseURL: true)
        let q: [String: String] = Dictionary(
            (comps?.queryItems ?? []).map { ($0.name, $0.value ?? "") },
            uniquingKeysWith: { _, b in b }
        )
        let jsonObject = buildPayload(path: path, method: req.httpMethod ?? "GET", q: q)
        let data = (try? JSONSerialization.data(withJSONObject: jsonObject)) ?? Data("{}".utf8)
        return (data, 200)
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

    private static func buildPayload(path: String, method: String, q: [String: String]) -> Any {
        let today = VNDate.string(.now)
        let ym = String(today.prefix(7))
        let k = scaleFactor(start: q["start"], end: q["end"])

        switch path {
        case "/api/auth/me":
            return [
                "userId": "owner-demo",
                "email": "ceo@megatech.vn",
                "displayName": "Anh Vũ (Demo V3)",
                "role": "owner",
                "title": "Chủ hệ thống · MEGATECH",
                "views": ["overview", "pipeline", "compare", "batches", "shift", "cskh-overview", "calls", "care", "repurchase", "dormant", "cskh-kpi", "sale-kpi", "mkt-roas", "van-don", "people", "recruit", "customers", "monthly", "custom", "raw-orders", "config", "audit", "security", "metrics"],
                "posIds": [],
                "mfaEnabled": true,
                "hasPassword": true
            ]

        case "/api/auth/logout":
            exit()
            return ["ok": true]

        case "/api/auth/approvals":
            return ["items": []]

        case "/api/prefs/metrics":
            return [
                "settings": ["rateBase": "created", "returnBase": "shipped", "success": "delivered"],
                "own": true
            ]

        case "/api/app/modules":
            return [
                "modules": [
                    ["id": "hr", "title": "Nhân sự MEGATECH", "subtitle": "86 nhân sự chính thức · 3 đề xuất chờ duyệt", "icon": "person.crop.rectangle.stack.fill", "status": "ok", "badge": 3]
                ]
            ]

        case "/api/sync/pos":
            if method == "POST" { return ["ok": true, "records": 142] }
            let shops = ["sieu-vo-gao", "mgt-apex", "thuy-san", "bio-nano", "megaroot", "oxytetra"]
            return shops.enumerated().map { idx, id in
                [
                    "posId": id,
                    "records": 12800 + idx * 1950,
                    "lastSyncAt": "\(today)T12:22:00+07:00",
                    "status": "ok",
                    "errors24h": 0
                ] as [String: Any]
            }

        case "/api/reports/cskh-badge":
            return ["callsToday": 348, "over20": 27]

        case "/api/reports/pancake-ref":
            let shops: [(String, Double, Double)] = [
                ("sieu-vo-gao", 48_500_000, 98),
                ("mgt-apex", 34_200_000, 71),
                ("thuy-san", 28_600_000, 58),
                ("bio-nano", 18_400_000, 39),
                ("megaroot", 11_900_000, 27),
                ("oxytetra", 7_000_000, 19)
            ]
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
            return [
                "start": q["start"] ?? today,
                "end": q["end"] ?? today,
                "prevStart": today,
                "prevEnd": today,
                "current": makePosList(1.0),
                "previous": makePosList(0.84)
            ]

        case "/api/reports/sections":
            let saleNet = (2_380_000_000 * k).rounded()
            let cskhNet = (1_280_000_000 * k).rounded()
            let mktNet = (1_120_000_000 * k).rounded()
            let sentNet = (3_410_000_000 * k).rounded()
            let saleOrd = max(12, (4860 * k).rounded())
            let cskhOrd = max(8, (2620 * k).rounded())
            let mktOrd = max(10, (2290 * k).rounded())
            let sentOrd = max(18, (6980 * k).rounded())
            let retOrd = max(1, (sentOrd * 0.076).rounded())
            return [
                "sale": ["orders": saleOrd, "net": saleNet, "created": (saleOrd / 0.442).rounded(), "closedNow": saleOrd, "rate": 44.2],
                "cskh": [
                    "orders": cskhOrd, "net": cskhNet, "aov": (cskhNet / cskhOrd).rounded(),
                    "self": ["orders": (cskhOrd * 0.71).rounded(), "net": (cskhNet * 0.72).rounded()],
                    "fromMkt": ["orders": (cskhOrd * 0.29).rounded(), "net": (cskhNet * 0.28).rounded()]
                ],
                "mkt": ["orders": mktOrd, "net": mktNet, "aov": (mktNet / mktOrd).rounded(), "cost": (156_000_000 * k).rounded(), "created": (mktOrd / 0.51).rounded(), "closedNow": mktOrd, "rate": 51.0],
                "shipping": [
                    "total": ["orders": sentOrd, "net": sentNet, "returned": retOrd, "returnedNet": (sentNet * 0.074).rounded(), "rateOrders": 7.6, "rateNet": 7.4],
                    "sale": ["orders": (sentOrd * 0.65).rounded(), "net": (sentNet * 0.65).rounded(), "returned": (retOrd * 0.74).rounded(), "returnedNet": (sentNet * 0.055).rounded(), "rateOrders": 8.4, "rateNet": 8.1],
                    "cskh": ["orders": (sentOrd * 0.35).rounded(), "net": (sentNet * 0.35).rounded(), "returned": (retOrd * 0.26).rounded(), "returnedNet": (sentNet * 0.019).rounded(), "rateOrders": 5.4, "rateNet": 5.2]
                ],
                "syncedAt": "\(today)T12:22:00+07:00",
                "productSegment": q["productSegment"] ?? "all",
                "period": ["start": q["start"] ?? today, "end": q["end"] ?? today],
                "sentBasis": "sent"
            ]

        case "/api/reports/overview":
            let team = q["team"] ?? "all"
            let teamScale = team == "sale" ? 0.65 : team == "cskh" ? 0.35 : 1.0
            let m = k * teamScale
            let totalNet = (3_660_000_000 * m).rounded()
            let closedOrd = max(14, (7480 * m).rounded())
            let allOrd = (closedOrd / 0.438).rounded()
            let rate = team == "cskh" ? 37.8 : team == "sale" ? 44.2 : 43.8
            let retRatio = team == "cskh" ? 3.4 : 4.2

            let posSpecs: [(String, Double, Double, Double, [Double])] = [
                ("sieu-vo-gao", 0.31, 52.4, 2.7, [1.00, 1.08, 1.15, 1.22, 1.30, 1.38, 1.46]),
                ("mgt-apex", 0.23, 44.6, 4.1, [0.95, 1.00, 1.04, 1.09, 1.12, 1.18, 1.24]),
                ("thuy-san", 0.19, 41.8, 4.5, [0.90, 0.94, 0.92, 1.01, 1.06, 1.11, 1.16]),
                ("bio-nano", 0.13, 37.2, 5.8, [1.05, 1.02, 0.99, 1.00, 0.97, 0.98, 0.96]),
                ("megaroot", 0.08, 46.5, 3.6, [0.85, 0.91, 0.95, 1.02, 1.08, 1.12, 1.19]),
                ("oxytetra", 0.06, 31.4, 8.2, [1.15, 1.08, 1.01, 0.95, 0.89, 0.84, 0.79])
            ]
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
                ("emp-1", "Lê Thuỳ Thảo", "Sale", 0.16, 54.2),
                ("emp-2", "Nguyễn Quốc Khánh", "Sale", 0.14, 46.8),
                ("emp-3", "Trần Minh Anh", "CSKH", 0.12, 43.1),
                ("emp-4", "Phạm Hoàng Nam", "Sale", 0.10, 38.4),
                ("emp-5", "Võ Ngọc Ánh", "Sale", 0.08, 31.8)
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
                            "new": ["orders": max(2, (cOrd * 0.05).rounded()), "net": (net * 0.05).rounded()],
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

            return [
                "current": makePeriod(mult: 1.0),
                "compare": makePeriod(mult: 0.83),
                "syncedAt": "\(today)T12:22:00+07:00"
            ]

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
                ["id": "mkt-1", "name": "Đặng Gia Huy MKT", "teamId": "tm-1", "picked": true, "prevNet": net * 0.22].merging(metrics(0.28, roasVal: 8.2)) { a, _ in a },
                ["id": "mkt-2", "name": "Hoàng Bích Ngọc MKT", "teamId": "tm-1", "picked": true, "prevNet": net * 0.19].merging(metrics(0.24, roasVal: 6.9)) { a, _ in a },
                ["id": "mkt-3", "name": "Bùi Tuấn Kiệt MKT", "teamId": "tm-2", "picked": true, "prevNet": net * 0.17].merging(metrics(0.18, roasVal: 4.8)) { a, _ in a },
                ["id": "mkt-4", "name": "Phan Thanh Tùng MKT", "teamId": "tm-2", "picked": true, "prevNet": net * 0.15].merging(metrics(0.12, roasVal: 2.7)) { a, _ in a }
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
            return [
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
            ]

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
            return [
                "total": vdLine(key: "total", label: "Toàn bộ Vận đơn", mult: 1.0, retRate: 7.6, waitCount: 19),
                "sellerDepts": [
                    vdLine(key: "sale", label: "Đơn từ Sale", mult: 0.65, retRate: 8.4, waitCount: 13),
                    vdLine(key: "cskh", label: "Đơn từ CSKH", mult: 0.35, retRate: 5.4, waitCount: 6)
                ],
                "confirmers": [
                    vdLine(key: "vd-1", label: "Nguyễn Thuỳ Linh (VĐ)", mult: 0.42, retRate: 4.8, waitCount: 4),
                    vdLine(key: "vd-2", label: "Trần Hoàng Nam (VĐ)", mult: 0.33, retRate: 6.9, waitCount: 7),
                    vdLine(key: "vd-3", label: "Lê Mỹ Duyên (VĐ)", mult: 0.25, retRate: 9.2, waitCount: 8)
                ],
                "reasons": [
                    ["reason": "Gọi 3 cuộc khách chưa nghe máy", "n": 11],
                    ["reason": "Khách hẹn chiều xác nhận lại địa chỉ", "n": 5],
                    ["reason": "Sai số điện thoại / thuê bao khoá", "n": 3]
                ],
                "sellers": [
                    ["key": "emp-1", "label": "Lê Thuỳ Thảo", "dept": "Sale", "closed": 160, "sent": 152, "sentNet": 74_500_000, "returned": 6, "returnedNet": 2_900_000, "returnRate": 3.9, "returnRateNet": 3.8],
                    ["key": "emp-5", "label": "Võ Ngọc Ánh", "dept": "Sale", "closed": 98, "sent": 91, "sentNet": 43_200_000, "returned": 9, "returnedNet": 4_400_000, "returnRate": 9.9, "returnRateNet": 10.1]
                ],
                "syncedAt": "\(today)T12:22:00+07:00",
                "period": ["start": q["start"] ?? today, "end": q["end"] ?? today],
                "sentBasis": "sent"
            ]

        case "/api/reports/pipeline":
            let base = max(40, (484 * (k < 0.2 ? 1.0 : k * 4.5)).rounded())
            func b(_ mult: Double) -> [String: Any] {
                let o = max(2, (base * mult).rounded())
                let n = (o * 485_000).rounded()
                return ["orders": o, "net": n, "gross": (n * 1.04).rounded()]
            }
            return [
                "basis": q["basis"] ?? "confirmed",
                "total": [
                    "unconfirmed": b(0.05),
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
            ]

        case "/api/reports/shift":
            let hours: [[String: Any]] = [8, 9, 10, 11, 12].enumerated().map { i, h in
                let val = Double([14_200_000, 26_800_000, 34_500_000, 41_900_000, 31_200_000][i])
                return ["hour": String(format: "%02d:00", h), "received": Double(45 + i * 12), "closed": Double(22 + i * 7), "value": val]
            }
            return [
                "date": today,
                "shift": "morning",
                "hours": ["start": 8, "end": 17],
                "isToday": true,
                "syncedAt": "\(today)T12:22:00+07:00",
                "total": ["received": 392, "closed": 186, "rate": 47.4],
                "yesterday": ["received": 360, "closed": 154, "rate": 42.8],
                "staff": [
                    ["employeeId": "emp-1", "name": "Lê Thuỳ Thảo", "department": "Sale", "received": 48, "closed": 27, "rate": 56.2, "hotValue": 14_800_000, "pending": 3, "posIds": ["sieu-vo-gao"]],
                    ["employeeId": "emp-2", "name": "Nguyễn Quốc Khánh", "department": "Sale", "received": 44, "closed": 21, "rate": 47.7, "hotValue": 11_200_000, "pending": 4, "posIds": ["mgt-apex"]],
                    ["employeeId": "emp-5", "name": "Võ Ngọc Ánh", "department": "Sale", "received": 38, "closed": 12, "rate": 31.5, "hotValue": 5_600_000, "pending": 9, "posIds": ["oxytetra"]]
                ],
                "feed": [
                    ["id": "fd-1", "orderId": "MT89412", "posName": "Siêu Vô Gạo", "customer": "Nguyễn Văn Hùng", "closer": "Thuỳ Linh", "at": "\(today)T11:42:00+07:00", "net": 1_450_000],
                    ["id": "fd-2", "orderId": "MT89408", "posName": "MGT APEX", "customer": "Trần Quốc Bảo", "closer": "Hoàng Nam", "at": "\(today)T11:35:00+07:00", "net": 890_000]
                ],
                "alerts": [],
                "hourly": hours
            ]

        case "/api/targets":
            return [
                "month": ym,
                "items": [
                    ["scope": "team", "refId": "team-sale-1", "revenue": 1_800_000_000, "closedOrders": 3600, "workingDays": 26],
                    ["scope": "team", "refId": "team-sale-2", "revenue": 1_200_000_000, "closedOrders": 2400, "workingDays": 26],
                    ["scope": "team", "refId": "team-cskh-1", "revenue": 2_000_000_000, "closedOrders": 4000, "workingDays": 26],
                    ["scope": "team", "refId": "team-mkt-1", "revenue": 1_280_000_000, "closedOrders": 2500, "workingDays": 26]
                ]
            ]

        case "/api/teams":
            return [
                "teams": [
                    ["id": "team-sale-1", "name": "Sale Nông Nghiệp 1", "office": "TP.HCM", "dept": "sale", "people": 14, "mentor": "Lê Thuỳ Thảo"],
                    ["id": "team-sale-2", "name": "Sale Thủy Sản 2", "office": "Cần Thơ", "dept": "sale", "people": 12, "mentor": "Nguyễn Quốc Khánh"],
                    ["id": "team-cskh-1", "name": "CSKH Chăm Khách Cũ", "office": "TP.HCM", "dept": "cskh", "people": 16, "mentor": "Trần Minh Anh"],
                    ["id": "team-mkt-1", "name": "Marketing Tổng Lực", "office": "TP.HCM", "dept": "mkt", "people": 12, "mentor": "Đặng Gia Huy"]
                ]
            ]

        case "/api/raw/orders":
            let orders: [[String: Any]] = [
                [
                    "id": "ord-89412", "orderId": "MT89412", "posId": "sieu-vo-gao", "posName": "Siêu Vô Gạo",
                    "phone": "0918452310", "customer": "Nguyễn Văn Hùng (Đồng Tháp)",
                    "createdAt": "\(today)T11:36:00+07:00", "firstConfirmedAt": "\(today)T11:42:00+07:00",
                    "statusCode": 1, "statusName": "Đã xác nhận",
                    "marketerName": "Đặng Gia Huy MKT", "sellerName": "Lê Thuỳ Thảo", "closerName": "Nguyễn Thuỳ Linh (VĐ)",
                    "currentTotal": 1_450_000, "net": 1_450_000
                ],
                [
                    "id": "ord-89408", "orderId": "MT89408", "posId": "mgt-apex", "posName": "MGT APEX",
                    "phone": "0987234119", "customer": "Trần Quốc Bảo (An Giang)",
                    "createdAt": "\(today)T11:24:00+07:00", "firstConfirmedAt": "\(today)T11:35:00+07:00",
                    "statusCode": 2, "statusName": "Đang giao GHTK",
                    "marketerName": "Hoàng Bích Ngọc MKT", "sellerName": "Trần Minh Anh", "closerName": "Trần Hoàng Nam (VĐ)",
                    "currentTotal": 890_000, "net": 890_000
                ],
                [
                    "id": "ord-89395", "orderId": "MT89395", "posId": "thuy-san", "posName": "Thủy Sản Megatech",
                    "phone": "0903118924", "customer": "Phạm Hoàng Sơn (Bạc Liêu)",
                    "createdAt": "\(today)T10:48:00+07:00",
                    "statusCode": 0, "statusName": "Chờ xác nhận",
                    "marketerName": "Bùi Tuấn Kiệt MKT", "sellerName": "Nguyễn Quốc Khánh",
                    "currentTotal": 2_680_000, "net": 2_680_000
                ],
                [
                    "id": "ord-89371", "orderId": "MT89371", "posId": "oxytetra", "posName": "Oxytetra",
                    "phone": "0939882710", "customer": "Lý Thanh Tâm (Sóc Trăng)",
                    "createdAt": "\(today)T08:15:00+07:00", "firstConfirmedAt": "\(today)T08:49:00+07:00",
                    "statusCode": 4, "statusName": "Đang hoàn hàng",
                    "marketerName": "Phan Thanh Tùng MKT", "sellerName": "Võ Ngọc Ánh", "closerName": "Lê Mỹ Duyên (VĐ)",
                    "currentTotal": 620_000, "net": 620_000
                ]
            ]
            return ["page": 1, "hasMore": false, "orders": orders]

        case "/api/raw/orders/detail":
            return [
                "id": q["id"] ?? "ord-89412",
                "orderId": "MT89412",
                "posId": "sieu-vo-gao",
                "posName": "Siêu Vô Gạo",
                "phone": "0918452310",
                "customer": "Nguyễn Văn Hùng",
                "createdAt": "\(today)T11:36:00+07:00",
                "updatedAt": "\(today)T11:45:00+07:00",
                "statusName": "Đã xác nhận",
                "sellerName": "Lê Thuỳ Thảo (Sale)",
                "sellerAssignedAt": "\(today)T11:36:15+07:00",
                "closerName": "Nguyễn Thuỳ Linh (Vận đơn)",
                "firstConfirmedAt": "\(today)T11:42:00+07:00",
                "marketerName": "Đặng Gia Huy MKT",
                "gross": 1_520_000,
                "discount": 70_000,
                "net": 1_450_000,
                "shippingFee": 0,
                "cod": 1_450_000,
                "quantity": 5,
                "address": "Ấp 3, Xã Mỹ Đông, Huyện Tháp Mười",
                "province": "Đồng Tháp",
                "warehouse": "Kho Miền Tây",
                "items": [
                    ["name": "Combo Siêu Vô Gạo Đậm Đặc 500ml", "quantity": 4, "price": 380_000, "discount": 70_000, "total": 1_450_000],
                    ["name": "Gói kích rễ Megaroot (Tặng kèm)", "quantity": 1, "price": 0, "total": 0, "bonus": true]
                ],
                "history": [
                    ["fromName": "Mới tạo", "toName": "Chờ xác nhận", "by": "Lê Thuỳ Thảo (Sale)", "at": "\(today)T11:36:15+07:00"],
                    ["fromName": "Chờ xác nhận", "toName": "Đã xác nhận", "by": "Nguyễn Thuỳ Linh (Vận đơn)", "at": "\(today)T11:42:00+07:00"]
                ]
            ]

        case "/api/sat/hr/overview":
            return [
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
            ]

        default:
            return [:]
        }
    }
}
#endif
