import SwiftUI
import Charts

// MARK: - S3 & S3b: Tab "Vận đơn" Chuẩn Báo Cáo 17h & Trang Riêng Từng Đơn Vị Vận Chuyển (ĐVVC)
// Luật ngôn từ Vận đơn (anh Vũ): không dùng chữ "bán", "chốt", "doanh thu" cho các chỉ số Vận đơn
// (trừ đúng câu chú thích cuối màn giải thích "Đây là số riêng của Vận đơn, không cộng vào doanh thu").

struct CarrierDetailQuery: Hashable, Codable {
    let carrier: String
    let start: String
    let end: String
    let posIds: [String]
}

extension API {
    struct CarrierStatRow: Decodable, Identifiable, Hashable {
        let carrier: String
        let orders: Double
        let shipping: Double
        let delivered: Double
        let returned: Double
        let cancelled: Double
        let net: Double
        let tagVtp: Double?
        let tagSpx: Double?
        var id: String { carrier }
    }

    struct VanDonCarriersResponse: Decodable {
        let rows: [CarrierStatRow]
        let total: CarrierStatRow
    }

    struct SentTodayCarrierCount: Decodable, Identifiable, Hashable {
        let carrier: String
        let today: Double
        let yesterday: Double
        var id: String { carrier }
    }

    struct SentTodayResponse: Decodable {
        let day: String
        let until: String
        let today: Double
        let yesterday: Double
        let carriers: [SentTodayCarrierCount]
    }

    struct ShipPosRow: Decodable, Identifiable, Hashable {
        let name: String
        let sale: Double
        let cskh: Double
        let other: Double
        let total: Double
        let net: Double
        /// Bản 26 F2: máy chủ mới gửi mã cửa hàng ở từng dòng; có thì mở danh sách đơn theo mã, không dò theo tên.
        var posId: String? = nil
        var id: String { posId ?? name }
        /// Mã cửa hàng: posId nếu có, không thì dò theo tên (web đang chạy còn gửi tên cũ).
        var maCuaHang: String? { posId.flatMap { $0.isEmpty ? nil : $0 } ?? PosInfo.id(forName: name) }
        /// Tên hiện theo bảng chung; mã lạ thì tên máy chủ gửi.
        var tenHien: String { PosInfo.ten(maCuaHang, mayChu: name) }
        /// Tên ngắn cho cột Dự án (máy 375 không cắt tên); VoiceOver vẫn đọc tên đầy đủ.
        var tenNgan: String { PosInfo.ten(maCuaHang, mayChu: name, ngan: true) }
    }

    struct ShipOtherPerson: Decodable, Hashable {
        let name: String
        let orders: Double
    }

    struct ShipOtherGroup: Decodable, Identifiable, Hashable {
        let label: String
        let orders: Double
        let people: [ShipOtherPerson]
        var id: String { label }
    }

    struct ShipByPos: Decodable {
        let rows: [ShipPosRow]
        let total: ShipPosRow
        let other: [ShipOtherGroup]
    }

    struct SaleMonthShipBox: Decodable {
        let packed: Double
        let returned: Double
        let cancelled: Double
    }

    struct RawOtherPartnerRow: Decodable, Identifiable, Hashable {
        let name: String
        let orders: Double
        var id: String { name }
    }

    struct ShipDayMatrixRow: Decodable, Identifiable, Hashable {
        let day: String
        let vtp: Double
        let spx: Double
        let jnt: Double
        let ghn: Double
        let ghtk: Double
        let other: Double
        let total: Double
        let net: Double
        var id: String { day }

        init(day: String, vtp: Double, spx: Double, jnt: Double, ghn: Double, ghtk: Double, other: Double, total: Double, net: Double) {
            self.day = day; self.vtp = vtp; self.spx = spx; self.jnt = jnt; self.ghn = ghn; self.ghtk = ghtk
            self.other = other; self.total = total; self.net = net
        }
        private enum CodingKeys: String, CodingKey { case day, vtp, spx, jnt, jt, ghn, ghtk, other, khac, total, net }
        /// Bản 26 F2: máy chủ đang chạy đặt cột J&T tên `jt`, bản mới tên `jnt`; thiếu cột nào thì 0, thiếu `total` thì cộng các cột.
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            func so(_ k: CodingKeys) -> Double? {
                if let d = try? c.decodeIfPresent(Double.self, forKey: k) { return d }
                if let t = try? c.decodeIfPresent(String.self, forKey: k) { return Double(t.trimmingCharacters(in: .whitespaces)) }
                return nil
            }
            day = (try? c.decodeIfPresent(String.self, forKey: .day)) ?? ""
            vtp = so(.vtp) ?? 0; spx = so(.spx) ?? 0; jnt = so(.jnt) ?? so(.jt) ?? 0
            ghn = so(.ghn) ?? 0; ghtk = so(.ghtk) ?? 0; other = so(.other) ?? so(.khac) ?? 0
            total = so(.total) ?? (vtp + spx + jnt + ghn + ghtk + other)
            net = so(.net) ?? 0
        }
        static func cong(_ rows: [ShipDayMatrixRow], day: String = "Tổng") -> ShipDayMatrixRow {
            ShipDayMatrixRow(day: day, vtp: rows.reduce(0) { $0 + $1.vtp }, spx: rows.reduce(0) { $0 + $1.spx },
                             jnt: rows.reduce(0) { $0 + $1.jnt }, ghn: rows.reduce(0) { $0 + $1.ghn },
                             ghtk: rows.reduce(0) { $0 + $1.ghtk }, other: rows.reduce(0) { $0 + $1.other },
                             total: rows.reduce(0) { $0 + $1.total }, net: rows.reduce(0) { $0 + $1.net })
        }

        func count(for carrier: ShippingCarrier) -> Double {
            switch carrier {
            case .vtp: return vtp
            case .spx: return spx
            case .jt: return jnt
            case .ghn: return ghn
            case .ghtk: return ghtk
            case .other: return other
            }
        }
    }

    struct ShipByDayMatrix: Decodable {
        let rows: [ShipDayMatrixRow]
        let total: ShipDayMatrixRow

        init(rows: [ShipDayMatrixRow], total: ShipDayMatrixRow) { self.rows = rows; self.total = total }
        private enum CodingKeys: String, CodingKey { case rows, total }
        /// Bản 26 F2: nhận cả hai dạng máy chủ: MẢNG dòng ngày (máy chủ đang chạy, app tự cộng dòng tổng)
        /// và đối tượng `{rows, total}` (bản mới). Dòng có day "Tổng" lẫn trong mảng thì làm dòng tổng.
        init(from decoder: Decoder) throws {
            var all: [ShipDayMatrixRow]
            var tong: ShipDayMatrixRow? = nil
            if let arr = try? decoder.singleValueContainer().decode([ShipDayMatrixRow].self) {
                all = arr
            } else {
                let c = try decoder.container(keyedBy: CodingKeys.self)
                all = (try? c.decodeIfPresent([ShipDayMatrixRow].self, forKey: .rows)) ?? []
                tong = (try? c.decodeIfPresent(ShipDayMatrixRow.self, forKey: .total))
            }
            let laTong: (ShipDayMatrixRow) -> Bool = { $0.day.trimmingCharacters(in: .whitespaces).lowercased() == "tổng" }
            if tong == nil { tong = all.first(where: laTong) }
            all.removeAll(where: laTong)
            rows = all
            total = tong ?? ShipDayMatrixRow.cong(all)
        }
    }

    struct VanDonS3Bundle: Decodable {
        let today: String
        let monthStart: String
        let period: DayRange
        let sentToday: SentTodayResponse
        let monthByPos: ShipByPos
        let monthCarriers: VanDonCarriersResponse
        let periodCarriers: VanDonCarriersResponse
        let monthByDay: ShipByDayMatrix?
        let periodByDay: ShipByDayMatrix?
        let saleMonth: SaleMonthShipBox
        let otherPartners: [RawOtherPartnerRow]
        /// Giờ ISO (UTC) máy chủ bắt đầu tính số này (số giữ sẵn, cũ nhất 10 phút). Web cũ không có.
        var luc: String? = nil
    }

    struct CarrierDayBreakdown: Decodable, Identifiable, Hashable {
        let day: String
        let orders: Double
        let shipping: Double
        let delivered: Double
        let returned: Double
        let cancelled: Double
        let net: Double
        var id: String { day }
    }

    struct CarrierPosBreakdown: Decodable, Identifiable, Hashable {
        let posId: String
        let posName: String
        let orders: Double
        let shipping: Double
        let delivered: Double
        let returned: Double
        let cancelled: Double
        let net: Double
        var id: String { posId }
    }

    struct CarrierDetailResponse: Decodable {
        let carrier: String
        let period: DayRange
        let summary: CarrierStatRow
        let byDay: [CarrierDayBreakdown]
        let byPos: [CarrierPosBreakdown]
        let otherPartners: [RawOtherPartnerRow]
        var luc: String? = nil
    }

    static func vanDonCarriers(start: String, end: String, posIds: [String] = []) async throws -> VanDonCarriersResponse {
        try await request("/api/reports/van-don-carriers?start=\(encodeParam(start))&end=\(encodeParam(end))&posIds=\(posIds.map(encodeParam).joined(separator: ","))")
    }

    static func chuyenHomNay(posIds: [String] = []) async throws -> SentTodayResponse {
        try await request("/api/reports/chuyen-hom-nay?posIds=\(posIds.map(encodeParam).joined(separator: ","))")
    }

    /// Tải gói dữ liệu tab Vận đơn S3: ưu tiên `/api/app/van-don-s3`, tự rơi êm về 3 API có sẵn trên web thật (`/api/reports/van-don-carriers`, `/api/reports/chuyen-hom-nay`, `/api/reports/van-don`) khi nhánh máy chủ chưa lên web.
    /// `moi`: chỉ khi kéo tải lại hoặc bấm Thử lại; máy chủ chờ số mới tối đa 8 giây (hạn request 45 giây vẫn đủ).
    static func vanDonS3(start: String, end: String, posIds: [String], permittedPosIds: [String], moi: Bool = false) async throws -> VanDonS3Bundle {
        let posParam = posIds.map(encodeParam).joined(separator: ",")
        do {
            return try await request("/api/app/van-don-s3?start=\(encodeParam(start))&end=\(encodeParam(end))&posIds=\(posParam)\(moi ? "&moi=1" : "")", hasFallback: true)
        } catch where isEndpointUnavailable(error) {
            return try await vanDonS3LiveFallback(start: start, end: end, posIds: posIds, permittedPosIds: permittedPosIds)
        }
    }

    private static func vanDonS3LiveFallback(start: String, end: String, posIds: [String], permittedPosIds: [String]) async throws -> VanDonS3Bundle {
        let today = VNDate.string(.now)
        let monthStart = VNDate.monthStart()
        let activePos = posIds.isEmpty ? (permittedPosIds.isEmpty ? PosInfo.order : permittedPosIds) : posIds

        async let mCarriersReq = vanDonCarriers(start: monthStart, end: today, posIds: posIds)
        async let pCarriersReq = (start == monthStart && end == today)
            ? vanDonCarriers(start: monthStart, end: today, posIds: posIds)
            : vanDonCarriers(start: start, end: end, posIds: posIds)
        async let todayReq = chuyenHomNay(posIds: posIds)
        async let mVdReq = vanDon(start: monthStart, end: today, posIds: posIds)

        let (mCarriers, pCarriers, todayBox, mVd) = try await (mCarriersReq, pCarriersReq, todayReq, mVdReq)

        // Tải song song từng POS đang có quyền để dựng bảng THEO DỰ ÁN · TỪ 01/MM chuẩn số web
        var posRows: [ShipPosRow] = []
        await withTaskGroup(of: ShipPosRow?.self) { group in
            for pid in activePos {
                group.addTask {
                    guard let vd = try? await API.vanDon(start: monthStart, end: today, posIds: [pid]) else { return nil }
                    let saleSent = vd.sellerDepts.first(where: { $0.dept == "Sale" || $0.label == "Sale" })?.sent ?? 0
                    let cskhSent = vd.sellerDepts.first(where: { $0.dept == "CSKH" || $0.label == "CSKH" })?.sent ?? 0
                    let totalSent = vd.total.sent
                    let otherSent = max(0, totalSent - saleSent - cskhSent)
                    guard totalSent > 0 else { return nil }
                    return ShipPosRow(name: PosInfo.ten(pid), sale: saleSent, cskh: cskhSent, other: otherSent, total: totalSent, net: vd.total.sentNet, posId: pid)
                }
            }
            for await row in group {
                if let row { posRows.append(row) }
            }
        }
        posRows.sort { $0.total > $1.total }

        let totalRow: ShipPosRow
        if posRows.isEmpty {
            let s = mVd.sellerDepts.first(where: { $0.dept == "Sale" || $0.label == "Sale" })?.sent ?? 0
            let c = mVd.sellerDepts.first(where: { $0.dept == "CSKH" || $0.label == "CSKH" })?.sent ?? 0
            let tot = mCarriers.total.orders > 0 ? mCarriers.total.orders : mVd.total.sent
            let net = mCarriers.total.orders > 0 ? mCarriers.total.net : mVd.total.sentNet
            totalRow = ShipPosRow(name: "Tổng cộng", sale: s, cskh: c, other: max(0, tot - s - c), total: tot, net: net)
        } else {
            totalRow = ShipPosRow(
                name: "Tổng cộng",
                sale: posRows.reduce(0) { $0 + $1.sale },
                cskh: posRows.reduce(0) { $0 + $1.cskh },
                other: posRows.reduce(0) { $0 + $1.other },
                total: posRows.reduce(0) { $0 + $1.total },
                net: posRows.reduce(0) { $0 + $1.net }
            )
        }

        // S9.2: Dựng bảng THEO NGÀY × HÃNG cho màn chính Vận đơn trên cả web hiện hành khi chưa có /api/app/van-don-s3
        /// Bản 27: hàng Tổng lấy từ số theo hãng cả kỳ (đã tải), không cộng các dòng ngày (bảng chỉ có 14 ngày gần nhất).
        func tongTheoHang(_ c: VanDonCarriersResponse) -> ShipDayMatrixRow {
            let map = Dictionary(c.rows.map { ($0.carrier, $0.orders) }, uniquingKeysWith: { a, _ in a })
            return ShipDayMatrixRow(day: "Tổng", vtp: map["VTP"] ?? 0, spx: map["SPX"] ?? 0, jnt: map["J&T"] ?? 0, ghn: map["GHN"] ?? 0,
                                    ghtk: map["GHTK"] ?? 0, other: map["Khác"] ?? 0, total: c.total.orders, net: c.total.net)
        }
        func loadDailyMatrix(rangeStart: String, rangeEnd: String) async -> ShipByDayMatrix {
            var days: [String] = []
            if let a = VNDate.date(rangeStart), let b = VNDate.date(rangeEnd) {
                let span = max(0, min(13, Int((b.timeIntervalSince(a) / 86400).rounded())))
                for offset in 0...span {
                    days.append(VNDate.string(VNDate.add(-offset, to: b)))
                }
            } else {
                days = [rangeEnd]
            }
            var dRows: [ShipDayMatrixRow] = []
            await withTaskGroup(of: ShipDayMatrixRow?.self) { group in
                for dStr in days {
                    group.addTask {
                        guard let res = try? await API.vanDonCarriers(start: dStr, end: dStr, posIds: posIds),
                              res.total.orders > 0 else { return nil }
                        let map = Dictionary(res.rows.map { ($0.carrier, $0.orders) }, uniquingKeysWith: { a, _ in a })
                        return ShipDayMatrixRow(
                            day: dStr,
                            vtp: map["VTP"] ?? 0,
                            spx: map["SPX"] ?? 0,
                            jnt: map["J&T"] ?? 0,
                            ghn: map["GHN"] ?? 0,
                            ghtk: map["GHTK"] ?? 0,
                            other: map["Khác"] ?? 0,
                            total: res.total.orders,
                            net: res.total.net
                        )
                    }
                }
                for await item in group {
                    if let item { dRows.append(item) }
                }
            }
            dRows.sort { $0.day > $1.day }
            let tot = rangeStart == monthStart && rangeEnd == today ? tongTheoHang(mCarriers)
                : rangeStart == start && rangeEnd == end ? tongTheoHang(pCarriers) : ShipDayMatrixRow.cong(dRows)
            return ShipByDayMatrix(rows: dRows, total: tot)
        }

        let mByDay = await loadDailyMatrix(rangeStart: monthStart, rangeEnd: today)
        let pByDay = (start == monthStart && end == today) ? mByDay : await loadDailyMatrix(rangeStart: start, rangeEnd: end)

        let saleLine = mVd.sellerDepts.first(where: { $0.dept == "Sale" || $0.label == "Sale" }) ?? mVd.total
        return VanDonS3Bundle(
            today: today,
            monthStart: monthStart,
            period: DayRange(start: start, end: end),
            sentToday: todayBox,
            monthByPos: ShipByPos(rows: posRows, total: totalRow, other: []),
            monthCarriers: mCarriers,
            periodCarriers: pCarriers,
            monthByDay: mByDay,
            periodByDay: pByDay,
            saleMonth: SaleMonthShipBox(packed: max(saleLine.sent, saleLine.closed), returned: saleLine.returned, cancelled: saleLine.cancelledAfter),
            otherPartners: []
        )
    }

    /// Tải trang riêng 1 ĐVVC (S3b.1): ưu tiên `/api/app/van-don-s3?carrier=...`, rơi êm về `/api/reports/van-don-carriers` theo từng POS & từng ngày khi web chưa lên nhánh mới.
    static func carrierDetail(query q: CarrierDetailQuery, permittedPosIds: [String], moi: Bool = false) async throws -> CarrierDetailResponse {
        let posParam = q.posIds.map(encodeParam).joined(separator: ",")
        do {
            return try await request("/api/app/van-don-s3?start=\(encodeParam(q.start))&end=\(encodeParam(q.end))&posIds=\(posParam)&carrier=\(encodeParam(q.carrier))\(moi ? "&moi=1" : "")", hasFallback: true)
        } catch where isEndpointUnavailable(error) {
            let all = try await vanDonCarriers(start: q.start, end: q.end, posIds: q.posIds)
            let sum = all.rows.first(where: { $0.carrier == q.carrier })
                ?? CarrierStatRow(carrier: q.carrier, orders: 0, shipping: 0, delivered: 0, returned: 0, cancelled: 0, net: 0, tagVtp: nil, tagSpx: nil)

            let activePos = q.posIds.isEmpty ? (permittedPosIds.isEmpty ? PosInfo.order : permittedPosIds) : q.posIds
            var byPos: [CarrierPosBreakdown] = []
            await withTaskGroup(of: CarrierPosBreakdown?.self) { group in
                for pid in activePos {
                    group.addTask {
                        guard let res = try? await API.vanDonCarriers(start: q.start, end: q.end, posIds: [pid]),
                              let c = res.rows.first(where: { $0.carrier == q.carrier }), c.orders > 0 else { return nil }
                        return CarrierPosBreakdown(
                            posId: pid,
                            posName: PosInfo.ten(pid),
                            orders: c.orders, shipping: c.shipping, delivered: c.delivered,
                            returned: c.returned, cancelled: c.cancelled, net: c.net
                        )
                    }
                }
                for await item in group {
                    if let item { byPos.append(item) }
                }
            }
            byPos.sort { $0.orders > $1.orders }

            // Lấy tối đa 7 ngày gần nhất trong kỳ để vẽ bảng số theo ngày trên web hiện hành
            var days: [String] = []
            if let a = VNDate.date(q.start), let b = VNDate.date(q.end) {
                let span = max(0, min(13, Int((b.timeIntervalSince(a) / 86400).rounded())))
                for offset in 0...span {
                    days.append(VNDate.string(VNDate.add(-offset, to: b)))
                }
            }
            var byDay: [CarrierDayBreakdown] = []
            await withTaskGroup(of: CarrierDayBreakdown?.self) { group in
                for day in days {
                    group.addTask {
                        guard let res = try? await API.vanDonCarriers(start: day, end: day, posIds: q.posIds),
                              let c = res.rows.first(where: { $0.carrier == q.carrier }), c.orders > 0 else { return nil }
                        return CarrierDayBreakdown(
                            day: day, orders: c.orders, shipping: c.shipping, delivered: c.delivered,
                            returned: c.returned, cancelled: c.cancelled, net: c.net
                        )
                    }
                }
                for await item in group {
                    if let item { byDay.append(item) }
                }
            }
            byDay.sort { $0.day > $1.day }

            return CarrierDetailResponse(
                carrier: q.carrier,
                period: DayRange(start: q.start, end: q.end),
                summary: sum,
                byDay: byDay,
                byPos: byPos,
                otherPartners: []
            )
        }
    }
}

// MARK: - Màn Chính Tab "Vận đơn" (S3 + S3b)

struct VanDonTabView: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    var embedded = false
    var followsShared = false

    @Environment(AppNav.self) private var nav: AppNav?
    @Environment(AuthModel.self) private var auth: AuthModel?

    /// Mở tab Vận đơn mặc định vào "Tháng này" đúng mẫu báo cáo 17h (`s3-tab-van-don.png`), chuyển nhanh sang Hôm nay / Hôm qua / 7 ngày.
    /// S10.4 + Q3: Luôn đồng bộ với `nav.opsPeriod` và `nav.pos` để bấm nút trên thẻ thông báo ZBS đổi ngay cả POS lẫn Kỳ.
    @State private var ownPeriod: Period = .month
    @State private var ownPos: String = NavMemory.pos
    private var period: Period { nav?.opsPeriod ?? ownPeriod }
    private func setPeriod(_ p: Period) {
        ownPeriod = p
        nav?.opsPeriod = p
    }
    private var pos: String { nav?.pos ?? ownPos }
    private var posIds: [String] { pos.isEmpty ? [] : [pos] }
    private var posBinding: Binding<String> {
        Binding(
            get: { nav?.pos ?? ownPos },
            set: { newVal in
                ownPos = newVal
                nav?.pos = newVal
            }
        )
    }

    @State private var bundle: API.VanDonS3Bundle?
    @State private var loading = false
    @State private var error: String?

    private static let s3Periods: [Period] = [.today, .yesterday, .week, .month]
    private var loadKey: String { "\(period.khoa)|\(pos)" }

    var body: some View {
        Embed(embedded: embedded, title: "Vận đơn") {
            // Khuôn "Có số chính" (bản 23): thẻ xanh Đơn chuyển đi trên cùng, rồi kỳ, rồi dự án.
            if let d = bundle { theXanh(d).environment(\.thinking, loading) } else if error == nil { TheXanhCho() }
            periodAndPosToolbar

            if let error, bundle == nil {
                StateView(error: error) { await load(moi: true) }
            } else if let error, bundle != nil {
                StateView(error: error, compact: true) { await load(moi: true) }
            }

            if let d = bundle {
                if period != .month {
                    periodCarrierTable(d)
                        .environment(\.thinking, loading)
                }

                projectMonthTable(d)
                    .environment(\.thinking, loading)

                carrierMonthTable(d)
                    .environment(\.thinking, loading)

                dailyCarrierMatrixTable(d)
                    .environment(\.thinking, loading)

                footnoteText

                carrierCardsSection(d)
                    .environment(\.thinking, loading)

                // Bảng Vận đơn chi tiết theo người (anh duyệt 28/12): nằm ở tab Vận đơn; máy chủ chưa có thì tự ẩn.
                let rNguoi = period == .month ? (d.monthStart, d.today) : period.range
                VanDonChiTietKhoi(start: rNguoi.0, end: rNguoi.1, pos: pos)

                secondaryOperationsSection(d)
            } else if error == nil {
                SkeletonGrid(tiles: 4)
                Skeleton(height: 210)
                Skeleton(height: 180)
            }
        }
        .task(id: loadKey) { await load() }
        .pullToReload { await load(moi: true) }
    }

    // MARK: 1. Thanh Kỳ: Hôm nay · Hôm qua · 7 ngày · Tháng này (S3.1 — pill xanh đậm #186932 như mẫu)

    private var periodAndPosToolbar: some View {
        // S12: Tách hàng 4 chip kỳ nằm trọn 1 hàng không bao giờ bị cắt mép phải, hàng chọn dự án POS đặt ngay bên dưới.
        VStack(alignment: .leading, spacing: 8) {
            MTSegmentedControl(selection: Binding(get: { period }, set: { p in setPeriod(p) }),
                               options: Self.s3Periods.map { ($0, $0.title) })

            HStack {
                PosChipRow(selection: posBinding, allLabel: "Mọi dự án")
                Spacer(minLength: 0)
            }
            if let luc = bundle?.luc, GioSo.ngay(luc) != nil {
                GioSoDong(luc: luc, dangTai: loading)
            }
        }
    }

    // MARK: 2. 4 Ô Đầu 2×2 (S3.2 — Đơn chuyển đi, DS chuyển đi, Hôm nay 0h–giờ hiện tại, Hoàn / Hủy tháng)

    /// Thẻ xanh Vận đơn (bản 23, D2): số chính Đơn chuyển đi; dải: Doanh số chuyển đi, Hôm nay, Hoàn / Huỷ tháng (đủ 4 số của bản 22).
    private func theXanh(_ d: API.VanDonS3Bundle) -> some View {
        let firstLabel = "từ 01/\(d.monthStart.dropFirst(5).prefix(2))"
        let untilHour = d.sentToday.until.prefix(2)
        let todayLabel = untilHour.isEmpty ? "Hôm nay" : "Hôm nay 0h–\(untilHour)h"
        let isMonth = period == .month
        let title = isMonth ? "Đơn chuyển đi (tháng)" : "Đơn chuyển đi"
        let val = isMonth ? d.monthByPos.total.total : d.periodCarriers.total.orders
        let sub = isMonth ? firstLabel : period.title.lowercased()
        let range = isMonth ? (d.monthStart, d.today) : period.range
        let ds = isMonth ? d.monthByPos.total.net : d.periodCarriers.total.net
        let shippedMonth = d.monthCarriers.total.orders > 0 ? d.monthCarriers.total.orders : d.monthByPos.total.total
        let ret = d.monthCarriers.total.returned, can = d.monthCarriers.total.cancelled
        let retPct = shippedMonth > 0 ? ret / shippedMonth * 100 : 0
        let canPct = shippedMonth > 0 ? can / shippedMonth * 100 : 0
        // Ngưỡng đỏ giữ như bản 22, tô riêng từng số: hoàn từ 7%, huỷ từ 5%.
        return VStack(alignment: .leading, spacing: 6) {
            TheXanhNhan(text: title)
            // Bản 34 (31/12/2026): Leader, Mentor chỉ có đơn của team: ghi tên team trước kỳ.
            Text("\(PhamViChu.kem(auth?.me?.phamVi, sub)) · hoàn \(Fmt.pct(retPct)), huỷ \(Fmt.pct(canPct)) trong tháng").coChu(13).foregroundStyle(.white.opacity(0.86))
            DonLink(value: Route.orders(OrderQuery.chuyenDi(start: range.0, end: range.1, posIds: posIds, title: title))) {
                TheXanhSo(value: "\(Fmt.int(val)) đơn", money: false, size: 40,
                          so: val, khoa: "\(period.khoa)|\(pos)", dang: { "\(Fmt.int($0)) đơn" }).loadingPlaceholder(loading)
            }.buttonStyle(.theBam).accessibilityLabel("\(title), \(Fmt.int(val)) đơn, mở danh sách đơn")
            TheXanhChanSo(items: [
                ChiSoChan(label: isMonth ? "Doanh số chuyển đi" : "DS chuyển đi", value: hideMoney ? "•••" : Fmt.short(ds),
                          route: .orders(OrderQuery.chuyenDi(start: range.0, end: range.1, posIds: posIds, title: "Doanh số chuyển đi"))),
                ChiSoChan(label: todayLabel, value: "\(Fmt.int(d.sentToday.today)) đơn",
                          route: .orders(OrderQuery.chuyenDi(start: d.today, end: d.today, posIds: posIds, title: "\(todayLabel) · đơn chuyển đi"))),
                // Bản 27: tách hai ô để số Huỷ cũng mở được danh sách của nó.
                ChiSoChan(label: "Hoàn (tháng)", value: Fmt.int(ret),
                          route: .orders(OrderQuery.vanDon("returned", start: d.monthStart, end: d.today, posIds: posIds, title: "Đơn hoàn trong tháng")),
                          phan: [(Fmt.int(ret), NguongVanDon.hoanDo(retPct))]),
                ChiSoChan(label: "Huỷ (tháng)", value: Fmt.int(can),
                          route: .orders(OrderQuery.vanDon("cancelled", start: d.monthStart, end: d.today, posIds: posIds, title: "Đơn huỷ trong tháng")),
                          phan: [(Fmt.int(can), NguongVanDon.huyDo(canPct))])
            ]).padding(.top, 8)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .theXanh()
        // Bản 29: thẻ cuộn khuất thì số chính ghim lên đầu màn, đúng chuỗi đang hiện trên thẻ, kèm kỳ và POS đang lọc.
        .ghimKhiCuon(loading ? nil : SoGhim(nhan: title, so: "\(Fmt.int(val)) đơn",
                                             phamVi: PhamViChu.kem(auth?.me?.phamVi, "\(isMonth ? firstLabel : period.title) · \(pos.isEmpty ? "Mọi POS" : (PosBreakdown.short[pos] ?? pos))"),
                                             tien: false))
    }


    // MARK: 3. Bảng THEO DỰ ÁN · TỪ 01/MM (S3.3 — Dự án | Sale | CSKH | (Khác) | Tổng đơn | DS chuyển đi)

    private func projectMonthTable(_ d: API.VanDonS3Bundle) -> some View {
        let first = "01/\(d.monthStart.dropFirst(5).prefix(2))"
        let hasOther = d.monthByPos.total.other > 0
        let rows = d.monthByPos.rows

        return VStack(alignment: .leading, spacing: 0) {
            Text("Theo dự án · từ \(first)")
                .coChu(15, .bold)
                .foregroundStyle(Palette.ink)
                .padding(.horizontal, 14)
                .padding(.top, 14)
                .padding(.bottom, 10)

            // Tiêu đề cột
            HStack(spacing: 4) {
                Text("Dự án").frame(maxWidth: .infinity, alignment: .leading)
                Text("Sale").frame(width: hasOther ? 42 : 48, alignment: .trailing)
                Text("CSKH").frame(width: hasOther ? 42 : 48, alignment: .trailing)
                if hasOther {
                    Text("Khác").frame(width: 38, alignment: .trailing)
                }
                Text("Tổng đơn").frame(width: 60, alignment: .trailing)
                Text("DS chuyển đi").frame(width: 80, alignment: .trailing)
            }
            .font(.system(size: 11.5, weight: .semibold))
            .foregroundStyle(Palette.muted)
            .padding(.horizontal, 14)
            .padding(.bottom, 8)
            .overlay(alignment: .bottom) {
                Rectangle().fill(Palette.mtRowDivider).frame(height: 1)
            }

            if rows.isEmpty {
                Text("Chưa có đơn xuất đi trong tháng.")
                    .mtFont(.body)
                    .foregroundStyle(Palette.muted)
                    .padding(14)
            } else {
                ForEach(Array(rows.enumerated()), id: \.element.id) { idx, row in
                    // Bản 27: dòng không biết mã cửa hàng thì không bấm được (không rơi về đơn mọi cửa hàng).
                    projectLine(row: row, posScope: row.maCuaHang.map { [$0] }, start: d.monthStart, end: d.today, hasOther: hasOther, isTotal: false)
                        .mtGreenRow(index: idx, showTop: false, showBottom: true)
                }

                projectLine(
                    row: API.ShipPosRow(
                        name: "Tổng",
                        sale: d.monthByPos.total.sale,
                        cskh: d.monthByPos.total.cskh,
                        other: d.monthByPos.total.other,
                        total: d.monthByPos.total.total,
                        net: d.monthByPos.total.net
                    ),
                    posScope: posIds,
                    start: d.monthStart,
                    end: d.today,
                    hasOther: hasOther,
                    isTotal: true
                )
            }

            if !d.monthByPos.other.isEmpty {
                let desc = d.monthByPos.other.map { g in
                    let who = g.people.map { "\($0.name) (\(Fmt.int($0.orders)))" }.joined(separator: ", ")
                    return who.isEmpty ? "\(g.label): \(Fmt.int(g.orders))" : "\(g.label) (\(Fmt.int(g.orders))): \(who)"
                }.joined(separator: " · ")
                Text("Khác gồm: \(desc)")
                    .font(.system(size: 11.5, weight: .regular))
                    .foregroundStyle(Palette.muted)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 9)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background { Rectangle().fill(Palette.mtRowStripe) }
            }
        }
        .cardSurface(radius: 18)
    }

    /// Một ô của bảng Theo dự án: posScope nil (dòng không rõ cửa hàng) thì chỉ hiện số.
    @ViewBuilder private func oDuAn<C: View>(_ posScope: [String]?, _ start: String, _ end: String, _ title: String, vd: String? = nil, team: String = "all", a11y: String, @ViewBuilder _ content: @escaping () -> C) -> some View {
        if let posScope {
            DonLink(value: Route.orders(OrderQuery.chuyenDi(start: start, end: end, posIds: posScope, title: title, vdDept: vd, team: team))) { content() }
                .buttonStyle(.bam).accessibilityLabel(a11y)
        } else {
            content().accessibilityLabel(a11y)
        }
    }

    private func projectLine(row: API.ShipPosRow, posScope: [String]?, start: String, end: String, hasOther: Bool, isTotal: Bool) -> some View {
        let weight: Font.Weight = isTotal ? .bold : .regular
        return HStack(spacing: 4) {
            oDuAn(posScope, start, end, "Đơn chuyển đi · \(row.tenHien)", a11y: "\(row.tenHien), mở đơn chuyển đi") {
                Text(row.tenNgan)
                    .font(.system(size: 13.5, weight: isTotal ? .bold : .medium))
                    .foregroundStyle(Palette.ink)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            oDuAn(posScope, start, end, "Đơn chuyển đi Sale · \(row.tenHien)", vd: "sale", team: "sale", a11y: "Sale \(Fmt.int(row.sale)) đơn") {
                Text(Fmt.int(row.sale)).frame(width: hasOther ? 42 : 48, alignment: .trailing)
            }
            oDuAn(posScope, start, end, "Đơn chuyển đi CSKH · \(row.tenHien)", vd: "cskh", team: "cskh", a11y: "CSKH \(Fmt.int(row.cskh)) đơn") {
                Text(Fmt.int(row.cskh)).frame(width: hasOther ? 42 : 48, alignment: .trailing)
            }
            if hasOther {
                // Bản 27: cột Khác gửi vdDept=khac (trước mở cả đơn Sale, CSKH của dự án).
                oDuAn(posScope, start, end, "Đơn chuyển đi Khác · \(row.tenHien)", vd: "khac", a11y: "Khác \(Fmt.int(row.other)) đơn") {
                    Text(Fmt.int(row.other)).frame(width: 38, alignment: .trailing)
                }
            }
            oDuAn(posScope, start, end, "Tổng đơn xuất đi · \(row.tenHien)", a11y: "Tổng \(Fmt.int(row.total)) đơn") {
                Text(Fmt.int(row.total))
                    .font(.system(size: 13.5, weight: .bold, design: .rounded))
                    .frame(width: 60, alignment: .trailing)
            }
            oDuAn(posScope, start, end, "DS chuyển đi · \(row.tenHien)", a11y: "DS chuyển đi \(hideMoney ? "đang ẩn" : Fmt.short(row.net))") {
                Text(hideMoney ? "•••" : Fmt.short(row.net))
                    .font(.system(size: 13.5, weight: isTotal ? .bold : .medium, design: .rounded))
                    .frame(width: 80, alignment: .trailing)
            }
        }
        .font(.system(size: 13.5, weight: weight, design: .rounded))
        .monospacedDigit()
        .foregroundStyle(Palette.ink)
        .padding(.horizontal, 14)
        .frame(minHeight: 42)
    }

    // MARK: 4. Bảng THEO HÃNG · TỪ 01/MM (S3.4 — Hãng | Đơn chuyển đi | Đã nhận | Hoàn | Hủy)

    private func carrierMonthTable(_ d: API.VanDonS3Bundle) -> some View {
        let first = "01/\(d.monthStart.dropFirst(5).prefix(2))"
        let rows = d.monthCarriers.rows

        return VStack(alignment: .leading, spacing: 0) {
            Text("Theo hãng · từ \(first)")
                .coChu(15, .bold)
                .foregroundStyle(Palette.ink)
                .padding(.horizontal, 14)
                .padding(.top, 14)
                .padding(.bottom, 10)

            HStack(spacing: 4) {
                Text("Hãng").frame(maxWidth: .infinity, alignment: .leading)
                Text("Chuyển đi").lineLimit(1).minimumScaleFactor(0.8).frame(width: 72, alignment: .trailing)
                Text("Đã nhận").frame(width: 56, alignment: .trailing)
                Text("Hoàn").frame(width: 44, alignment: .trailing)
                Text("Hủy").frame(width: 40, alignment: .trailing)
            }
            .font(.system(size: 11.5, weight: .semibold))
            .foregroundStyle(Palette.muted)
            .padding(.horizontal, 14)
            .padding(.bottom, 8)
            .overlay(alignment: .bottom) {
                Rectangle().fill(Palette.mtRowDivider).frame(height: 1)
            }

            if rows.isEmpty {
                Text("Chưa có đơn xuất đi theo hãng trong tháng.")
                    .mtFont(.body)
                    .foregroundStyle(Palette.muted)
                    .padding(14)
            } else {
                ForEach(Array(rows.enumerated()), id: \.element.id) { idx, row in
                    let sc = ShippingCarrier.from(row.carrier)
                    let retPct = row.orders > 0 ? (row.returned / row.orders * 100) : 0
                    HStack(spacing: 4) {
                        Button {
                            nav?.push(Route.carrierDetail(CarrierDetailQuery(carrier: row.carrier, start: d.monthStart, end: d.today, posIds: posIds)))
                        } label: {
                            HStack(spacing: 6) {
                                CarrierBadge(sc, compact: true)
                                Text(sc.fullName)
                                    .font(.system(size: 13, weight: .medium))
                                    .foregroundStyle(Palette.ink)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .buttonStyle(.bam)
                        .accessibilityLabel("\(sc.fullName), mở trang hãng")

                        DonLink(value: Route.orders(OrderQuery(start: d.monthStart, end: d.today, posIds: posIds, group: "shipped", basis: "sent", dem: "chuyen-di", title: "Đơn chuyển đi · \(sc.fullName)", carrier: row.carrier))) {
                            Text(Fmt.int(row.orders)).frame(width: 72, alignment: .trailing)
                        }
                        .accessibilityLabel("Chuyển đi \(Fmt.int(row.orders)) đơn")
                        .buttonStyle(.bam)

                        DonLink(value: Route.orders(OrderQuery(start: d.monthStart, end: d.today, posIds: posIds, group: "delivered", basis: "sent", dem: "chuyen-di", title: "Đã nhận · \(sc.fullName)", carrier: row.carrier))) {
                            Text(Fmt.int(row.delivered)).frame(width: 56, alignment: .trailing)
                        }
                        .buttonStyle(.bam)
                        .accessibilityLabel("Đã nhận \(Fmt.int(row.delivered)) đơn")

                        DonLink(value: Route.orders(OrderQuery(start: d.monthStart, end: d.today, posIds: posIds, group: "returned", basis: "sent", dem: "chuyen-di", title: "Đơn hoàn · \(sc.fullName)", carrier: row.carrier))) {
                            Text(Fmt.int(row.returned))
                                .foregroundStyle(NguongVanDon.hoanDo(retPct) ? Palette.bad : Palette.ink)
                                .fontWeight(NguongVanDon.hoanDo(retPct) ? .bold : .regular)
                                .frame(width: 44, alignment: .trailing)
                        }
                        .buttonStyle(.bam)
                        .accessibilityLabel("Hoàn \(Fmt.int(row.returned)) đơn")

                        DonLink(value: Route.orders(OrderQuery(start: d.monthStart, end: d.today, posIds: posIds, group: "cancelled", basis: "sent", dem: "chuyen-di", title: "Đơn hủy · \(sc.fullName)", carrier: row.carrier))) {
                            Text(Fmt.int(row.cancelled)).frame(width: 40, alignment: .trailing)
                        }
                        .buttonStyle(.bam)
                        .accessibilityLabel("Huỷ \(Fmt.int(row.cancelled)) đơn")
                    }
                    .font(.system(size: 13.5, weight: .regular, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(Palette.ink)
                    .padding(.horizontal, 14)
                    .frame(minHeight: 42)
                    .mtGreenRow(index: idx, showTop: false, showBottom: idx < rows.count - 1)
                }
            }
        }
        .cardSurface(radius: 18)
    }

    // MARK: 5. Bảng Kỳ Ngày / 7 Ngày: THEO HÃNG VẬN CHUYỂN (S3.5 — Hãng | Đơn chuyển đi | Doanh số chuyển đi | Phần đơn)

    private func periodCarrierTable(_ d: API.VanDonS3Bundle) -> some View {
        let rows = d.periodCarriers.rows
        let totalOrders = max(1, d.periodCarriers.total.orders)
        let r = period.range

        return VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text("Theo hãng vận chuyển · \(period.title)")
                    .coChu(15, .bold)
                    .foregroundStyle(Palette.ink)
                Spacer()
                Text(period.label)
                    .mtFont(.caption)
                    .foregroundStyle(Palette.muted)
            }
            .padding(.horizontal, 14)
            .padding(.top, 14)
            .padding(.bottom, 10)

            HStack(spacing: 4) {
                Text("Hãng").frame(maxWidth: .infinity, alignment: .leading)
                Text("Đơn chuyển đi").frame(width: 78, alignment: .trailing)
                Text("Doanh số chuyển đi").frame(width: 96, alignment: .trailing)
                Text("Phần đơn").frame(width: 56, alignment: .trailing)
            }
            .font(.system(size: 11.5, weight: .semibold))
            .foregroundStyle(Palette.muted)
            .padding(.horizontal, 14)
            .padding(.bottom, 8)
            .overlay(alignment: .bottom) {
                Rectangle().fill(Palette.mtRowDivider).frame(height: 1)
            }

            if rows.isEmpty {
                Text("Không có đơn chuyển đi trong \(period.title.lowercased()).")
                    .mtFont(.body)
                    .foregroundStyle(Palette.muted)
                    .padding(14)
            } else {
                ForEach(Array(rows.enumerated()), id: \.element.id) { idx, row in
                    let sc = ShippingCarrier.from(row.carrier)
                    let share = row.orders / totalOrders * 100
                    DonLink(value: Route.orders(OrderQuery(start: r.0, end: r.1, posIds: posIds, group: "shipped", basis: "sent", dem: "chuyen-di", title: "Đơn chuyển đi · \(sc.fullName)", carrier: row.carrier))) {
                        HStack(spacing: 4) {
                            HStack(spacing: 6) {
                                CarrierBadge(sc, compact: true)
                                Text(sc.fullName)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)

                            Text(Fmt.int(row.orders)).frame(width: 78, alignment: .trailing)
                            Text(hideMoney ? "•••" : Fmt.short(row.net)).frame(width: 96, alignment: .trailing)
                            Text(Fmt.pct0(share)).frame(width: 56, alignment: .trailing)
                        }
                        .font(.system(size: 13.5, weight: .regular, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Palette.ink)
                        .padding(.horizontal, 14)
                        .frame(minHeight: 42)
                    }
                    .buttonStyle(.bam)
                    .mtGreenRow(index: idx, showTop: false, showBottom: idx < rows.count - 1)
                }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .cardSurface(radius: 18)
    }

    // MARK: 5b. S9.2 — Bảng THEO NGÀY × HÃNG Trên Màn Chính Vận Đơn (Mỗi Ngày 1 Dòng, Cột Theo Hãng + Tổng)

    @ViewBuilder private func dailyCarrierMatrixTable(_ d: API.VanDonS3Bundle) -> some View {
        let matrix = period == .month ? d.monthByDay : (d.periodByDay ?? d.monthByDay)
        if let matrix, !matrix.rows.isEmpty {
            let activeCarriers: [ShippingCarrier] = {
                let withOrders = ShippingCarrier.allCases.filter { matrix.total.count(for: $0) > 0 }
                return withOrders.isEmpty ? [.vtp, .spx, .jt, .ghn, .ghtk] : withOrders
            }()
            let first = "01/\(d.monthStart.dropFirst(5).prefix(2))"
            let headerTitle = period == .month ? "Theo ngày · từ \(first)" : "Theo ngày · \(period.title)"

            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Text(headerTitle)
                        .coChu(15, .bold)
                        .foregroundStyle(Palette.ink)
                    Spacer()
                    Text("Đơn chuyển đi theo hãng")
                        .font(.system(size: 11.5, weight: .medium))
                        .foregroundStyle(Palette.muted)
                }
                .padding(.horizontal, 14)
                .padding(.top, 14)
                .padding(.bottom, 10)

                HStack(spacing: 3) {
                    Text("Ngày").frame(maxWidth: .infinity, alignment: .leading)
                    ForEach(activeCarriers) { sc in
                        Text(sc.codeLabel)
                            .font(.system(size: 11, weight: .heavy, design: .rounded))
                            .foregroundStyle(sc.fgColor)
                            .frame(width: 40, alignment: .trailing)
                    }
                    Text("Tổng")
                        .fontWeight(.bold)
                        .frame(width: 46, alignment: .trailing)
                }
                .font(.system(size: 11.5, weight: .semibold))
                .foregroundStyle(Palette.muted)
                .padding(.horizontal, 14)
                .padding(.bottom, 8)
                .overlay(alignment: .bottom) {
                    Rectangle().fill(Palette.mtRowDivider).frame(height: 1)
                }

                ForEach(Array(matrix.rows.prefix(15).enumerated()), id: \.element.id) { idx, row in
                    dailyMatrixRow(row: row, activeCarriers: activeCarriers, isTotal: false)
                        .mtGreenRow(index: idx, showTop: false, showBottom: true)
                }

                dailyMatrixRow(row: matrix.total, activeCarriers: activeCarriers, isTotal: true)
                    .mtGreenRow(index: matrix.rows.count, isTotal: true, showTop: true, showBottom: false)
            }
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            .cardSurface(radius: 18)
        }
    }

    private func dailyMatrixRow(row: API.ShipDayMatrixRow, activeCarriers: [ShippingCarrier], isTotal: Bool) -> some View {
        let dayLabel = isTotal ? "Tổng" : String(Fmt.day(row.day).prefix(5))
        let rangeStart = isTotal ? (period == .month ? (bundle?.monthStart ?? row.day) : period.range.0) : row.day
        let rangeEnd = isTotal ? (period == .month ? (bundle?.today ?? row.day) : period.range.1) : row.day

        return HStack(spacing: 3) {
            DonLink(value: Route.orders(OrderQuery(
                start: rangeStart, end: rangeEnd, posIds: posIds,
                group: "shipped", basis: "sent", dem: "chuyen-di", title: "Đơn chuyển đi · \(dayLabel)"
            ))) {
                Text(dayLabel)
                    .font(.system(size: 13, weight: isTotal ? .heavy : .semibold, design: .rounded))
                    .foregroundStyle(Palette.ink)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .buttonStyle(.bam)

            ForEach(activeCarriers, id: \.id) { sc in
                let cnt = row.count(for: sc)
                DonLink(value: Route.orders(OrderQuery(
                    start: rangeStart, end: rangeEnd, posIds: posIds,
                    group: "shipped", basis: "sent", dem: "chuyen-di", title: "\(sc.fullName) · \(dayLabel)", carrier: sc.rawValue
                ))) {
                    Text(cnt > 0 ? Fmt.int(cnt) : "—")
                        .foregroundStyle(cnt > 0 ? Palette.ink : Palette.muted.opacity(0.6))
                        .frame(width: 40, alignment: .trailing)
                }
                .buttonStyle(.bam)
            }

            DonLink(value: Route.orders(OrderQuery(
                start: rangeStart, end: rangeEnd, posIds: posIds,
                group: "shipped", basis: "sent", dem: "chuyen-di", title: "Tổng đơn chuyển đi · \(dayLabel)"
            ))) {
                Text(Fmt.int(row.total))
                    .font(.system(size: 13, weight: .bold, design: .rounded))
                    .foregroundStyle(Palette.mtKpiGreen)
                    .frame(width: 46, alignment: .trailing)
            }
            .buttonStyle(.bam)
        }
        .font(.system(size: 12.5, weight: isTotal ? .bold : .regular, design: .rounded))
        .monospacedDigit()
        .padding(.horizontal, 14)
        .frame(minHeight: 40)
    }

    // MARK: 6. Dòng Chú Thích Cuối Đúng Nguyên Văn Hình Mẫu S3.7

    private var footnoteText: some View {
        // Bản 34 (31/12/2026): tài khoản xem theo team thì nói rõ đây là số của team, không phải cả công ty.
        Text("Đơn chuyển đi là đơn giao cho hãng vận chuyển lần đầu trong tháng, tính theo ngày chuyển đi. Đây là số riêng của Vận đơn, không cộng vào doanh thu. Sale và CSKH tính theo người lên đơn. Bấm vào số nào thì ra danh sách đơn của số đó."
             + (PhamViChu.vanDonGhiChu(auth?.me?.phamVi).map { " " + $0 } ?? ""))
            .font(.system(size: 12, weight: .regular))
            .foregroundStyle(Palette.muted)
            .fixedSize(horizontal: false, vertical: true)
            .chuTrenNen()
            .padding(.horizontal, 2)
    }

    // MARK: 7. S3b — Thẻ Từng Đơn Vị Vận Chuyển (6 Nhóm + "Khác" Liệt Kê Tên Gốc Pancake)

    private func carrierCardsSection(_ d: API.VanDonS3Bundle) -> some View {
        let source = period == .month ? d.monthCarriers : d.periodCarriers
        let totalOrders = max(1, source.total.orders)
        let byKey = Dictionary(source.rows.map { ($0.carrier, $0) }, uniquingKeysWith: { a, _ in a })
        let r = period == .month ? (d.monthStart, d.today) : period.range

        let cards: [(ShippingCarrier, API.CarrierStatRow)] = ShippingCarrier.allCases.compactMap { sc in
            if let row = byKey[sc.rawValue], row.orders > 0 {
                return (sc, row)
            }
            return nil
        }

        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text("Theo từng đơn vị vận chuyển (\(period.title))")
                    .coChu(15, .bold)
                    .foregroundStyle(Palette.ink).chuTrenNen()
                Spacer()
                Text("Chạm thẻ mở trang riêng")
                    .mtFont(.caption)
                    .foregroundStyle(Palette.muted).chuTrenNen()
            }
            .padding(.top, 6)

            ForEach(cards, id: \.0.id) { sc, row in
                let retPct = row.orders > 0 ? (row.returned / row.orders * 100) : 0
                let sharePct = row.orders / totalOrders * 100
                NavigationLink(value: Route.carrierDetail(CarrierDetailQuery(carrier: sc.rawValue, start: r.0, end: r.1, posIds: posIds))) {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack(alignment: .center, spacing: 8) {
                            CarrierBadge(sc, showFullName: true)
                            Spacer()
                            Text("\(Fmt.pct(sharePct)) tổng đơn")
                                .font(.system(size: 11.5, weight: .semibold))
                                .monospacedDigit()
                                .foregroundStyle(Palette.muted)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 3.5)
                                .background(Palette.mtRowStripe, in: Capsule())
                            MuiTen()
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundStyle(Palette.muted)
                        }

                        HStack(alignment: .firstTextBaseline) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Đơn chuyển đi")
                                    .mtFont(.caption)
                                    .foregroundStyle(Palette.muted)
                                Text(Fmt.int(row.orders))
                                    .font(.system(size: 20, weight: .heavy, design: .rounded))
                                    .monospacedDigit()
                                    .foregroundStyle(Palette.ink)
                            }
                            Spacer()
                            VStack(alignment: .trailing, spacing: 2) {
                                Text("Doanh số chuyển đi")
                                    .mtFont(.caption)
                                    .foregroundStyle(Palette.muted)
                                Text(hideMoney ? "•••" : Fmt.shortMoney(row.net))
                                    .font(.system(size: 17, weight: .bold, design: .rounded))
                                    .monospacedDigit()
                                    .foregroundStyle(Palette.ink)
                            }
                        }

                        HStack(spacing: 6) {
                            carrierMiniStat("Đang giao", Fmt.int(row.shipping), isAlert: false)
                            carrierMiniStat("Đã nhận", Fmt.int(row.delivered), isAlert: false)
                            carrierMiniStat("Hoàn (\(Fmt.pct(retPct)))", Fmt.int(row.returned), isAlert: NguongVanDon.hoanDo(retPct))
                            carrierMiniStat("Huỷ", Fmt.int(row.cancelled), isAlert: false)
                        }

                        if sc == .other {
                            let rawList = d.otherPartners
                            Text(
                                rawList.isEmpty
                                    ? "Nhóm Khác: đối tác ngoài 5 hãng chính trên Pancake (bấm vào thẻ để soát từng đơn)."
                                    : "Tên gốc trên Pancake: " + rawList.map { "\($0.name) (\(Fmt.int($0.orders)))" }.joined(separator: " · ")
                            )
                            .font(.system(size: 11.5, weight: .medium))
                            .foregroundStyle(Palette.muted)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 7)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Palette.mtRowStripe, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        }
                    }
                    .padding(14)
                    .cardSurface(radius: 18)
                }
                .buttonStyle(.bam)
            }
        }
    }

    private func carrierMiniStat(_ label: String, _ val: String, isAlert: Bool) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label)
                .font(.system(size: 10.5, weight: .medium))
                .foregroundStyle(isAlert ? Palette.bad : Palette.muted)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
            Text(val)
                .font(.system(size: 13.5, weight: .bold, design: .rounded))
                .monospacedDigit()
                .foregroundStyle(isAlert ? Palette.bad : Palette.ink)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 8)
        .padding(.vertical, 6)
        .background(isAlert ? Palette.badSoft : Palette.mtRowStripe, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    // MARK: 8. Đề Mục Đối Soát & Dải Bước Đơn Xếp Phía Dưới (S3 dòng 41)

    private func secondaryOperationsSection(_ d: API.VanDonS3Bundle) -> some View {
        let r = period == .month ? (d.monthStart, d.today) : period.range
        return VStack(alignment: .leading, spacing: 10) {
            Text("Đối soát xác nhận & bước đơn")
                .coChu(15, .bold)
                .foregroundStyle(Palette.ink).chuTrenNen()
                .padding(.top, 6)

            NavigationLink(value: Route.dept(.vandon, period: period, pos: posIds.first ?? "")) {
                MTDrilldownRow(
                    icon: "person.badge.shield.checkmark.fill",
                    tint: Palette.vandon,
                    title: "Người gọi xác nhận & Lý do chưa xác nhận được",
                    subtitle: "Đối soát tỷ lệ xác nhận, hoàn theo người lên đơn và thẻ lý do trên Pancake"
                )
            }
            .buttonStyle(.bam)

            DonLink(value: Route.orders(OrderQuery.choXacNhan(start: r.0, end: r.1, posIds: posIds))) {
                MTDrilldownRow(
                    icon: "clock.badge.exclamationmark.fill",
                    tint: Palette.warn,
                    title: "Đơn đang chờ xác nhận",
                    subtitle: "Danh sách đơn chưa có người bấm xác nhận trong kỳ"
                )
            }
            .buttonStyle(.bam)
        }
    }

    /// `moi`: kéo tải lại, bấm Thử lại. Mở màn, đổi kỳ, đổi POS thì không.
    @MainActor private func load(moi: Bool = false) async {
        let r = period.range
        let permitted = auth?.me?.posIds ?? []
        loading = true
        defer { loading = false }
        do {
            bundle = try await API.vanDonS3(start: r.0, end: r.1, posIds: posIds, permittedPosIds: permitted, moi: moi)
            error = nil
        } catch {
            if let text = LoadError.text(error) { self.error = text }
        }
    }
}

// MARK: - S3b.1: Trang Riêng Từng Đơn Vị Vận Chuyển (Số Theo Ngày, Theo Dự Án, Danh Sách Đơn)

struct CarrierDetailView: View {
    let query: CarrierDetailQuery
    @AppStorage("thp_hide_money") private var hideMoney = false
    @Environment(AuthModel.self) private var auth: AuthModel?

    @State private var detail: API.CarrierDetailResponse?
    @State private var recentOrders: [API.OrderRow] = []
    @State private var loading = false
    @State private var error: String?

    private var carrier: ShippingCarrier { ShippingCarrier.from(query.carrier) }
    private var allOrdersQuery: OrderQuery {
        OrderQuery(
            start: query.start,
            end: query.end,
            posIds: query.posIds,
            group: "shipped",
            basis: "sent", dem: "chuyen-di",
            title: "Đơn \(carrier.fullName)",
            carrier: query.carrier
        )
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: MT.cardGap) {
                // S9.3: Thanh tiêu đề rõ ràng kèm nút quay lại "< Vận đơn" ở trang riêng từng hãng ĐVVC.
                ChildHeader(title: carrier.fullName, parent: "Vận đơn")
                headerBanner

                if let error, detail == nil {
                    StateView(error: error) { await load(moi: true) }
                }
                if let luc = detail?.luc, GioSo.ngay(luc) != nil {
                    GioSoDong(luc: luc, dangTai: loading)
                }

                if let d = detail {
                    summaryCard(d.summary)

                    if carrier == .other, !d.otherPartners.isEmpty {
                        rawPartnersCard(d.otherPartners)
                    }

                    byPosCard(d.byPos)
                    byDayCard(d.byDay)
                    recentOrdersCard
                } else if error == nil {
                    Skeleton(height: 150)
                    Skeleton(height: 180)
                    Skeleton(height: 220)
                }
            }
            .padding(MT.gutter)
        }
        .background(NenTren())
        .navigationTitle(carrier.fullName)
        .navigationBarTitleDisplayMode(.inline)
        .brandNav()
        .childChrome()
        .task(id: query) { await load() }
        .refreshable { await load(moi: true) }
    }

    private var headerBanner: some View {
        HStack(spacing: 10) {
            CarrierBadge(carrier)
            VStack(alignment: .leading, spacing: 2) {
                Text(carrier.fullName)
                    .font(.system(size: 17, weight: .bold))
                    .foregroundStyle(Palette.ink)
                Text(PhamViChu.kem(auth?.me?.phamVi, query.start == query.end ? Fmt.day(query.start) : "\(Fmt.day(query.start)) – \(Fmt.day(query.end))"))
                    .mtFont(.caption)
                    .foregroundStyle(Palette.muted)
            }
            Spacer()
            DonLink(value: Route.orders(allOrdersQuery)) {
                Text("Danh sách đơn")
                    .font(.system(size: 12.5, weight: .semibold))
                    .foregroundStyle(Color.white)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 7)
                    .background(Palette.mtKpiGreen, in: Capsule())
            }
            .buttonStyle(.bam)
        }
        .padding(14)
        .cardSurface(radius: 18)
    }

    private func summaryCard(_ s: API.CarrierStatRow) -> some View {
        let retPct = s.orders > 0 ? (s.returned / s.orders * 100) : 0
        return LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
            MTStatCell(label: "Đơn chuyển đi", value: Fmt.int(s.orders), note: "Đang giao \(Fmt.int(s.shipping))")
            MTStatCell(label: "Doanh số chuyển đi", value: hideMoney ? "•••" : Fmt.shortMoney(s.net), note: "Đã nhận \(Fmt.int(s.delivered))")
            MTStatCell(
                label: "Đơn hoàn",
                value: "\(Fmt.int(s.returned)) (\(Fmt.pct(retPct)))",
                note: NguongVanDon.hoanDo(retPct) ? "Vượt ngưỡng 7%" : "Trong ngưỡng an toàn",
                tone: NguongVanDon.hoanDo(retPct) ? Palette.bad : Palette.ink
            )
            MTStatCell(label: "Đơn huỷ", value: Fmt.int(s.cancelled), note: "Sau khi chuyển đi")
        }
    }

    private func rawPartnersCard(_ rows: [API.RawOtherPartnerRow]) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Tên đối tác gốc trên Pancake")
                .coChu(15, .bold)
                .foregroundStyle(Palette.ink)
                .padding(14)
                .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

            ForEach(Array(rows.enumerated()), id: \.element.id) { idx, r in
                HStack {
                    Text(r.name).font(.system(size: 14, weight: .medium)).foregroundStyle(Palette.ink)
                    Spacer()
                    Text("\(Fmt.int(r.orders)) đơn").font(.system(size: 14, weight: .bold, design: .rounded)).monospacedDigit().foregroundStyle(Palette.ink)
                }
                .padding(.horizontal, 14)
                .frame(minHeight: 40)
                .mtGreenRow(index: idx, showTop: false, showBottom: idx < rows.count - 1)
            }
        }
        .cardSurface(radius: 18)
    }

    private func byPosCard(_ rows: [API.CarrierPosBreakdown]) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Theo dự án")
                .coChu(15, .bold)
                .foregroundStyle(Palette.ink)
                .padding(.horizontal, 14)
                .padding(.top, 14)
                .padding(.bottom, 10)

            HStack(spacing: 4) {
                Text("Dự án").frame(maxWidth: .infinity, alignment: .leading)
                Text("Đơn chuyển đi").frame(width: 78, alignment: .trailing)
                Text("Đã nhận").frame(width: 54, alignment: .trailing)
                Text("Hoàn").frame(width: 44, alignment: .trailing)
                Text("DS chuyển đi").frame(width: 78, alignment: .trailing)
            }
            .font(.system(size: 11.5, weight: .semibold))
            .foregroundStyle(Palette.muted)
            .padding(.horizontal, 14)
            .padding(.bottom, 8)
            .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

            if rows.isEmpty {
                Text("Chưa có dữ liệu theo dự án trong kỳ.").mtFont(.body).foregroundStyle(Palette.muted).padding(14)
            } else {
                ForEach(Array(rows.enumerated()), id: \.element.id) { idx, r in
                    let retPct = r.orders > 0 ? (r.returned / r.orders * 100) : 0
                    DonLink(value: Route.orders(OrderQuery(start: query.start, end: query.end, posIds: [r.posId], group: "shipped", basis: "sent", dem: "chuyen-di", title: "\(carrier.fullName) · \(PosInfo.ten(r.posId, mayChu: r.posName))", carrier: query.carrier))) {
                        HStack(spacing: 4) {
                            Text(PosInfo.ten(r.posId, mayChu: r.posName)).fontWeight(.medium).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                            Text(Fmt.int(r.orders)).frame(width: 78, alignment: .trailing)
                            Text(Fmt.int(r.delivered)).frame(width: 54, alignment: .trailing)
                            Text(Fmt.int(r.returned))
                                .foregroundStyle(NguongVanDon.hoanDo(retPct) ? Palette.bad : Palette.ink)
                                .frame(width: 44, alignment: .trailing)
                            Text(hideMoney ? "•••" : Fmt.short(r.net)).frame(width: 78, alignment: .trailing)
                        }
                        .font(.system(size: 13.5, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Palette.ink)
                        .padding(.horizontal, 14)
                        .frame(minHeight: 42)
                    }
                    .buttonStyle(.bam)
                    .mtGreenRow(index: idx, showTop: false, showBottom: idx < rows.count - 1)
                }
            }
        }
        .cardSurface(radius: 18)
    }

    private func byDayCard(_ rows: [API.CarrierDayBreakdown]) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Theo ngày")
                .coChu(15, .bold)
                .foregroundStyle(Palette.ink)
                .padding(.horizontal, 14)
                .padding(.top, 14)
                .padding(.bottom, 10)

            if rows.count > 1 {
                let pts = rows.reversed().map { (String(Fmt.day($0.day).prefix(5)), $0.orders) }
                BarChart(points: pts)
                    .padding(.horizontal, 14)
                    .padding(.bottom, 10)
            }

            HStack(spacing: 4) {
                Text("Ngày").frame(maxWidth: .infinity, alignment: .leading)
                Text("Đơn chuyển đi").frame(width: 78, alignment: .trailing)
                Text("Đã nhận").frame(width: 54, alignment: .trailing)
                Text("Hoàn").frame(width: 44, alignment: .trailing)
                Text("DS chuyển đi").frame(width: 78, alignment: .trailing)
            }
            .font(.system(size: 11.5, weight: .semibold))
            .foregroundStyle(Palette.muted)
            .padding(.horizontal, 14)
            .padding(.bottom, 8)
            .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

            if rows.isEmpty {
                Text("Chưa có dữ liệu theo ngày trong kỳ.").mtFont(.body).foregroundStyle(Palette.muted).padding(14)
            } else {
                ForEach(Array(rows.enumerated()), id: \.element.id) { idx, r in
                    DonLink(value: Route.orders(OrderQuery(start: r.day, end: r.day, posIds: query.posIds, group: "shipped", basis: "sent", dem: "chuyen-di", title: "\(carrier.fullName) · \(Fmt.day(r.day))", carrier: query.carrier))) {
                        HStack(spacing: 4) {
                            Text(Fmt.day(r.day)).fontWeight(.medium).frame(maxWidth: .infinity, alignment: .leading)
                            Text(Fmt.int(r.orders)).frame(width: 78, alignment: .trailing)
                            Text(Fmt.int(r.delivered)).frame(width: 54, alignment: .trailing)
                            Text(Fmt.int(r.returned)).frame(width: 44, alignment: .trailing)
                            Text(hideMoney ? "•••" : Fmt.short(r.net)).frame(width: 78, alignment: .trailing)
                        }
                        .font(.system(size: 13.5, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Palette.ink)
                        .padding(.horizontal, 14)
                        .frame(minHeight: 42)
                    }
                    .buttonStyle(.bam)
                    .mtGreenRow(index: idx, showTop: false, showBottom: idx < rows.count - 1)
                }
            }
        }
        .cardSurface(radius: 18)
    }

    private var recentOrdersCard: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text("Danh sách đơn \(carrier.codeLabel)")
                    .coChu(15, .bold)
                    .foregroundStyle(Palette.ink)
                Spacer()
                DonLink(value: Route.orders(allOrdersQuery)) {
                    Text("Xem tất cả ›")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(Palette.mtKpiGreen)
                }
                .buttonStyle(.bam)
            }
            .padding(14)
            .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

            if recentOrders.isEmpty && !loading {
                Text("Bấm \"Xem tất cả\" để duyệt toàn bộ đơn của \(carrier.fullName).")
                    .mtFont(.body)
                    .foregroundStyle(Palette.muted)
                    .padding(14)
            } else {
                ForEach(Array(recentOrders.prefix(8).enumerated()), id: \.element.id) { idx, o in
                    let withCarrier = o.carrierName != nil ? o : API.OrderRow(
                        id: o.id, orderId: o.orderId, posId: o.posId, posName: o.posName,
                        phone: o.phone, customer: o.customer, createdAt: o.createdAt,
                        statusCode: o.statusCode, statusName: o.statusName,
                        marketerName: o.marketerName, sellerName: o.sellerName, closerName: o.closerName,
                        currentTotal: o.currentTotal, net: o.net, firstConfirmedAt: o.firstConfirmedAt, deliveredAt: o.deliveredAt,
                        carrierName: query.carrier, trackingCode: o.trackingCode
                    )
                    NavigationLink(value: Route.order(o.id)) {
                        OrderRowView(o: withCarrier)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 8)
                            .contentShape(.rect)
                            .thaoTacDon(withCarrier)
                    }
                    .buttonStyle(.bam)
                    .mtGreenRow(index: idx, showTop: false, showBottom: idx < min(8, recentOrders.count) - 1)
                }
            }
        }
        .cardSurface(radius: 18)
    }

    @MainActor private func load(moi: Bool = false) async {
        let permitted = auth?.me?.posIds ?? []
        loading = true
        defer { loading = false }
        async let dReq = API.carrierDetail(query: query, permittedPosIds: permitted, moi: moi)
        async let oReq = try? API.orders(allOrdersQuery, page: 1)
        do {
            detail = try await dReq
            recentOrders = await oReq?.orders ?? []
            error = nil
        } catch {
            if let text = LoadError.text(error) { self.error = text }
        }
    }
}

/// Ngưỡng đỏ của Vận đơn (giữ như bản 22): hoàn từ 7%, huỷ từ 5%.
enum NguongVanDon {
    static func hoanDo(_ pct: Double) -> Bool { pct >= 7.0 }
    static func huyDo(_ pct: Double) -> Bool { pct >= 5.0 }
}

/// Giờ của số Vận đơn (`luc` từ máy chủ, ISO UTC).
enum GioSo {
    static func ngay(_ iso: String?) -> Date? {
        guard let iso, !iso.isEmpty else { return nil }
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: iso) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: iso)
    }
    /// Số giữ sẵn cũ hơn 10 phút.
    static func cu(_ iso: String?, now: Date = .now) -> Bool {
        guard let d = ngay(iso) else { return false }
        return now.timeIntervalSince(d) > 600
    }
}

/// Dòng "Cập nhật HH:MM" (giờ Việt Nam) theo giờ máy chủ tính số; cũ quá 10 phút thì màu cảnh báo.
struct GioSoDong: View {
    let luc: String
    var dangTai = false
    var body: some View {
        let cu = GioSo.cu(luc)
        HStack(spacing: 6) {
            if dangTai {
                ProgressView().controlSize(.mini).tint(Palette.mtBrandPrimary).frame(width: 12, height: 12)
            } else {
                Circle().fill(cu ? Palette.warn : Palette.mtBrandPrimary).frame(width: 7, height: 7)
            }
            Text("Cập nhật \(GioSo.ngay(luc).map { Fmt.hm($0) } ?? "")").coChu(13, .medium).foregroundStyle(cu ? Palette.warn : Palette.muted).chuTrenNen()
            Text("· kéo xuống để tải lại").coChu(13).foregroundStyle(Palette.muted).chuTrenNen()
        }
        .padding(.horizontal, 6)
        .accessibilityElement(children: .combine)
    }
}
