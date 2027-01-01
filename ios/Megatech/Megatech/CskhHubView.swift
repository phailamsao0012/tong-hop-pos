import SwiftUI
import UIKit
import Charts

// MARK: - S2 (anh Vũ chốt 16/12 17h01): Tab "CSKH" Riêng Ở Thanh Dưới
// "1 mục cskh riêng, ở đó quản lý tất tần tật mọi thứ của cskh":
// 1. Nút to "Ghi cuộc gọi" (phần A plan chung), luôn ở đầu + hoàn tác 90 giây.
// Thứ tự khối từ 01/01/2027 (việc 9, plan 2027-01-01-danh-muc-sep), dưới thẻ xanh và nút Ghi cuộc gọi:
// 2. Xếp hạng CSKH hôm nay (luôn hôm nay, S1 không dòng phụ tên team).
// 3. Cuộc gọi hôm nay (luôn hôm nay): tổng số, nghe/không nghe, Sim/Zalo, dải giờ; theo từng người đúng phạm vi quyền.
// 4. Khách đang cầm: danh sách khách được giao, lâu chưa chăm lên đầu; bấm ra chi tiết khách.
// 5. KPI tháng CSKH: KPI tháng, KPI thực tế tới hôm nay, tiến độ, dòng "Chốt đơn cũ" + bảng KPI 2 tầng S5.
// 6. Hẹn gọi lại hôm nay, rồi bảng "Mua lần đầu gì" (/api/reports/cskh-origin, theo kỳ đang chọn).
// 7. Toàn bộ trang riêng CSKH cũ từ Phòng ban hội tụ về đây; Phòng ban trỏ thẳng sang tab này.

extension API {
    struct CskhOldClosed: Decodable {
        let orders: Double
        let net: Double
    }

    struct CskhCallSummaryS2: Decodable {
        let total: Int
        let answered: Int
        let unanswered: Int
        let sim: Int
        let zalo: Int
        let hourly: [String: Int]
    }

    struct CskhCallbackItem: Decodable, Identifiable, Hashable {
        let id: String
        let customerRef: String?
        let posId: String
        let posName: String
        let customerName: String
        let maskedPhone: String
        let callbackAt: String
        let note: String?

        init(
            id: String,
            customerRef: String? = nil,
            posId: String,
            posName: String,
            customerName: String,
            maskedPhone: String,
            callbackAt: String,
            note: String?
        ) {
            self.id = id
            self.customerRef = customerRef
            self.posId = posId
            self.posName = posName
            self.customerName = customerName
            self.maskedPhone = maskedPhone
            self.callbackAt = callbackAt
            self.note = note
        }
    }

    struct CskhS2Addon: Decodable {
        let day: String
        let oldClosed: CskhOldClosed
        let callLogsAvailable: Bool
        let summary: CskhCallSummaryS2?
        let callbacks: [CskhCallbackItem]
    }

    struct CskhOriginGroup: Decodable, Identifiable, Hashable {
        let label: String
        let customers: Double
        var id: String { label }
    }

    struct CskhOriginStaff: Decodable, Identifiable, Hashable {
        let staffId: String
        let name: String
        let department: String?
        let customers: Double
        var id: String { staffId }
    }

    struct CskhOriginReport: Decodable {
        let totalCustomers: Double
        let groups: [CskhOriginGroup]
        let staff: [CskhOriginStaff]
    }

    static func cskhS2Addon(day: String, posIds: [String]) async throws -> CskhS2Addon {
        let posParam = posIds.map(encodeParam).joined(separator: ",")
        return try await request("/api/app/cskh-s2?day=\(encodeParam(day))&posIds=\(posParam)", hasFallback: true)
    }

    static func cskhOrigin(start: String, end: String, posIds: [String]) async throws -> CskhOriginReport {
        let posParam = posIds.map(encodeParam).joined(separator: ",")
        return try await request("/api/reports/cskh-origin?start=\(encodeParam(start))&end=\(encodeParam(end))&posIds=\(posParam)")
    }
}

/// Bản ghi cuộc gọi lưu bền xuống ổ máy (P1: tắt app mở lại không mất; tích hợp hoàn tác 90 giây; chờ nhánh B1–B6 mở đường đồng bộ lên web).
/// Bản 26 F1: bảng tra dòng khách CSKH. Khoá: mã dòng "care:pos:id", "pos|phoneRef", "pos|số đủ"; dòng trùng khoá giữ dòng đầu, không văng.
enum CareKhoa {
    static func chuSo(_ s: String?) -> String? {
        guard let s, !s.contains(where: { $0 == "•" || $0 == "*" || $0 == "x" || $0 == "X" }) else { return nil }
        let d = s.filter(\.isNumber)
        return d.count >= 8 ? d : nil
    }
    static func khoa(_ r: API.CareRow) -> [String] {
        var k = ["care:\(r.posId):\(r.id)"]
        if let ref = r.phoneRef?.trimmingCharacters(in: .whitespaces), !ref.isEmpty { k.append("\(r.posId)|ref:\(ref)") }
        if let so = chuSo(r.phone) { k.append("\(r.posId)|so:\(so)") }
        return k
    }
    static func bang(_ rows: [API.CareRow]) -> [String: API.CareRow] {
        Dictionary(rows.flatMap { r in khoa(r).map { ($0, r) } }, uniquingKeysWith: { a, _ in a })
    }
    static func tim(_ bang: [String: API.CareRow], customerRef: String, posId: String, phone: String?) -> API.CareRow? {
        if !customerRef.isEmpty, let r = bang[customerRef] ?? bang["\(posId)|ref:\(customerRef)"] { return r }
        if let so = chuSo(phone) { return bang["\(posId)|so:\(so)"] }
        return nil
    }
}

struct LocalLoggedCall: Codable, Identifiable, Hashable {
    let id: String
    let customerRef: String
    let posId: String
    let posName: String
    let customerName: String
    let maskedPhone: String
    let channel: String // "Sim" | "Zalo"
    let outcome: String
    let answered: Bool
    let note: String
    let callbackHHMM: String?
    let createdAt: Date
    let hourVN: Int
    var authorId: String? = nil
    var authorName: String? = nil
}

/// P1: Kho lưu bền bản nháp cuộc gọi CSKH trên thiết bị (đặt FileProtection hoàn chỉnh, chỉ giữ SĐT che giữa & customerRef).
enum CallDraftStore {
    private static var isDemoSession: Bool {
        #if DEBUG
        return DemoMode.isActive
        #else
        return false
        #endif
    }

    private static var fileURL: URL? {
        guard let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return nil }
        let folder = dir.appendingPathComponent("Megatech", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let name = isDemoSession ? "demo_local_call_logs_v1.json" : "local_call_logs_v1.json"
        return folder.appendingPathComponent(name)
    }

    static func load() -> [LocalLoggedCall] {
        guard let url = fileURL, let data = try? Data(contentsOf: url) else { return [] }
        let dec = JSONDecoder()
        dec.dateDecodingStrategy = .iso8601
        return (try? dec.decode([LocalLoggedCall].self, from: data)) ?? []
    }

    static func save(_ items: [LocalLoggedCall]) {
        guard let url = fileURL else { return }
        let enc = JSONEncoder()
        enc.dateEncodingStrategy = .iso8601
        guard let data = try? enc.encode(Array(items.prefix(200))) else { return }
        try? data.write(to: url, options: [.atomic, .completeFileProtection])
    }
}

/// Ngữ cảnh mở hộp "Ghi cuộc gọi CSKH" bằng `.sheet(item:)` để bấm nút "Ghi" từ khách hẹn gọi lại luôn điền sẵn đúng khách ngay khung hình đầu (S11.6),
/// đồng thời truyền danh sách Hẹn gọi lại hôm nay & Khách vừa gọi gần đây vào trạng thái ô tìm đang trống (S8).
struct CallLoggerLaunchContext: Identifiable {
    let id = UUID()
    let prefill: API.CustomerSearchHit?
    let posIds: [String]
    let callbacksToday: [API.CskhCallbackItem]
    let recentCustomers: [API.CustomerSearchHit]
    var initialQuery: String = ""
    var dismissKeyboardOnOpen: Bool = false
}

struct CskhHubHome: View {
    @Environment(AuthModel.self) private var auth
    @Environment(AppNav.self) private var nav
    @AppStorage("thp_hide_money") private var hideMoney = false

    private var period: Period { nav.period }
    @State private var callsToday: API.Calls?
    @State private var careData: API.Care?
    @State private var monthOverview: API.Overview?
    /// Việc 9: Xếp hạng CSKH luôn là hôm nay (cùng POS), không theo thanh kỳ.
    @State private var todayOverview: API.Overview?
    @State private var periodSections: API.Sections?
    /// Khoá bộ lọc của periodSections: thẻ xanh chỉ hiện số đúng kỳ, POS đang chọn.
    @State private var secKhoa = ""
    /// Khoá lần tải sections bị lỗi (thẻ xanh hiện "—" và "Bấm để thử lại" khi khác khoá với số đang có).
    @State private var secLoi: String?
    /// Khoá kỳ, POS của callsToday / todayOverview / periodSections đang hiện: khác loadKey thì các khối "· <kỳ>" hiện khung chờ.
    @State private var kyDaTai = ""
    /// Bản 26 F5: khối nào tải hỏng ("calls", "care", "doanh-thu") thì khối đó ghi "Chưa tải được, bấm để thử lại".
    @State private var khoiLoi: Set<String> = []
    @State private var monthSections: API.Sections?
    @State private var targets: API.Targets?
    @State private var teams: [API.HrTeamItem]?
    @State private var cskhStaffPool: [API.Employee]?
    @State private var originReport: API.CskhOriginReport?
    @State private var addon: API.CskhS2Addon?
    @State private var loading = false
    @State private var error: String?

    /// Trạng thái hộp "Ghi cuộc gọi" (mục 1, S8 + S11.6) & hoàn tác 90 giây
    @State private var callLoggerContext: CallLoggerLaunchContext? = nil
    @State private var localCalls: [LocalLoggedCall] = []
    @State private var undoCall: LocalLoggedCall? = nil
    @State private var undoSecondsLeft: Int = 0
    @State private var undoTimerTask: Task<Void, Never>? = nil

    private var posIds: [String] { nav.pos.isEmpty ? [] : [nav.pos] }
    private var loadKey: String { "\(nav.period.khoa)|\(nav.pos)" }
    private var monthYM: String { String(VNDate.string(.now).prefix(7)) }

    var body: some View {
        @Bindable var nav = nav
        NavigationStack(path: $nav.cskhPath) {
            TabPage(
                title: "CSKH",
                actions: [.bell]
            ) {
                // Bản 23 (D2): thẻ xanh Doanh thu CSKH trên cùng, nút chính "Ghi cuộc gọi" ngay dưới.
                theDoanhThuCskh
                bigRecordCallButton

                if let undo = undoCall, undoSecondsLeft > 0 {
                    undoBanner(undo)
                }

                // Thanh kỳ + POS gọn (S10.4: dùng chung 1 bộ chọn POS toàn app)
                ThanhKy(period: $nav.period, pos: $nav.pos)
                ScopeFilterPill(period: $nav.period, pos: $nav.pos, hidePeriod: true)
                NutTimNguoiTeam(dept: "cskh")

                if let error, callsToday == nil && careData == nil && monthOverview == nil && periodSections == nil {
                    // P8: Mất mạng thì chỉ hiện khung báo lỗi + nút Thử lại, TUYỆT ĐỐI không hiện các ô 0 khách / 0 cuộc gọi / 0 đ bên dưới.
                    StateView(error: error) { await load() }
                } else if loading && callsToday == nil && careData == nil && monthOverview == nil && periodSections == nil {
                    Skeleton(height: 110)
                    Skeleton(height: 180)
                    Skeleton(height: 180)
                } else {
                    if let error {
                        StateView(error: error, compact: true) { await load() }
                    }
                    // Việc 9 (plan 2027-01-01-danh-muc-sep): Xếp hạng CSKH hôm nay, Cuộc gọi hôm nay, Khách đang cầm, KPI tháng CSKH,
                    // rồi Hẹn gọi lại, Mua lần đầu, công cụ. Hai khối "hôm nay" luôn tính hôm nay, không theo thanh kỳ.
                    rankingTodaySection
                        .redacted(reason: kyDaTai == loadKey ? [] : .placeholder).environment(\.thinking, kyDaTai != loadKey)

                    // Cuộc gọi hôm nay (tổng số, nghe/không nghe, Sim/Zalo, dải giờ, theo từng người)
                    if khoiLoi.contains("calls") { KhoiChuaTai(ten: "Cuộc gọi hôm nay") { await load() }.id("cskh-calls-today") } else {
                        callsTodaySection.id("cskh-calls-today")
                            .redacted(reason: kyDaTai == loadKey ? [] : .placeholder).environment(\.thinking, kyDaTai != loadKey)
                    }

                    // Khách đang cầm (lâu chưa chăm lên đầu, bấm ra chi tiết khách)
                    if khoiLoi.contains("care") { KhoiChuaTai(ten: "Khách đang cầm") { await load() } } else { assignedCustomersSection }

                    // KPI tháng CSKH (KPI tháng, KPI thực tế, tiến độ, dòng "Chốt đơn cũ" + bảng KPI 2 tầng S5)
                    if khoiLoi.contains("doanh-thu") { KhoiChuaTai(ten: "Doanh thu CSKH và KPI") { await load() } } else {
                        revenueAndKpiSection
                            .redacted(reason: kyDaTai == loadKey ? [] : .placeholder).environment(\.thinking, kyDaTai != loadKey)
                    }

                    // Hẹn gọi lại hôm nay
                    if khoiLoi.contains("care") { KhoiChuaTai(ten: "Hẹn gọi lại hôm nay") { await load() } } else { callbacksTodaySection }

                    // Bảng "Mua lần đầu gì" (theo kỳ đang chọn)
                    firstPurchaseSection
                        .redacted(reason: kyDaTai == loadKey ? [] : .placeholder).environment(\.thinking, kyDaTai != loadKey)

                    // 7. Các công cụ chuyên sâu CSKH chuyển từ Phòng ban về đây
                    deepToolsSection
                }
            }
            .appRoutes()
            .refreshable { await load() }
            .onAppear {
                if localCalls.isEmpty {
                    localCalls = CallDraftStore.load()
                }
            }
            .task(id: loadKey) { await load() }
            .sheet(item: $callLoggerContext) { ctx in
                QuickCallLogSheet(context: ctx) { saved in
                    handleSavedCall(saved)
                }
            }
            .onChange(of: nav.callLogTrigger) { _, _ in
                if nav.callLogTrigger > 0 {
                    openCallLogger(prefill: nav.callLogPrefill, initialQuery: nav.callLogInitialQuery, dismissKeyboard: nav.callLogDismissKeyboard)
                } else if nav.callLogTrigger < 0 {
                    callLoggerContext = nil
                }
            }
            .onAppear {
                localCalls = CallDraftStore.load()
            }
            .onChange(of: nav.localCallReloadTrigger) { _, _ in
                localCalls = CallDraftStore.load()
            }
            #if DEBUG
            .onChange(of: DebugTap.shared.tick) { _, _ in
                if DebugTap.shared.target == "open-call-log" {
                    openCallLogger(prefill: nil)
                } else if DebugTap.shared.target == "close-call-log" {
                    callLoggerContext = nil
                } else if DebugTap.shared.target == "reload-cskh-drafts" {
                    localCalls = CallDraftStore.load()
                }
            }
            #endif
        }
    }

    private var combinedCallbacksToday: [API.CskhCallbackItem] {
        let todayYMD = VNDate.string(.now)
        // Q8 #12 (17/12/2026): Khách đã được ghi cuộc gọi hôm nay mà lần ghi mới nhất KHÔNG hẹn gọi lại tiếp thì tự rời khỏi danh sách hẹn.
        var latestLocalByKey: [String: LocalLoggedCall] = [:]
        for c in localCalls where VNDate.string(c.createdAt) == todayYMD {
            let refKey = c.customerRef.trimmingCharacters(in: .whitespacesAndNewlines)
            let phoneKey = "\(c.posId)|\(Fmt.maskedPhone(c.maskedPhone))"
            if !refKey.isEmpty, latestLocalByKey[refKey] == nil {
                latestLocalByKey[refKey] = c
            }
            if latestLocalByKey[phoneKey] == nil {
                latestLocalByKey[phoneKey] = c
            }
        }
        func isCompletedCallback(ref: String?, posId: String, maskedPhone: String) -> Bool {
            let phoneKey = "\(posId)|\(Fmt.maskedPhone(maskedPhone))"
            let latest = (ref.flatMap { latestLocalByKey[$0] }) ?? latestLocalByKey[phoneKey]
            guard let latest else { return false }
            return latest.callbackHHMM == nil
        }

        let serverCallbacks = (addon?.callbacks ?? []).filter { item in
            guard nav.pos.isEmpty || item.posId == nav.pos else { return false }
            return !isCompletedCallback(ref: item.customerRef, posId: item.posId, maskedPhone: item.maskedPhone)
        }
        let localCallbacks: [API.CskhCallbackItem] = localCalls.compactMap { c in
            guard VNDate.string(c.createdAt) == todayYMD,
                  let hhmm = c.callbackHHMM,
                  (nav.pos.isEmpty || c.posId == nav.pos) else { return nil }
            let phoneKey = "\(c.posId)|\(Fmt.maskedPhone(c.maskedPhone))"
            let latest = (!c.customerRef.isEmpty ? latestLocalByKey[c.customerRef] : nil) ?? latestLocalByKey[phoneKey]
            guard latest?.id == c.id else { return nil }
            return API.CskhCallbackItem(
                id: c.id,
                customerRef: c.customerRef,
                posId: c.posId,
                posName: c.posName,
                customerName: c.customerName,
                maskedPhone: c.maskedPhone,
                callbackAt: hhmm,
                note: c.note
            )
        }
        // Bản 27: bỏ dò chữ "gọi lại" trong ghi chú cũ (ghi chú tháng trước vẫn lên "hẹn hôm nay"); chỉ lịch hẹn thật.
        var seen = Set<String>()
        var deduped: [API.CskhCallbackItem] = []
        for item in (localCallbacks + serverCallbacks) {
            let key = "\(item.posId)|\(Fmt.maskedPhone(item.maskedPhone))"
            if seen.insert(key).inserted {
                deduped.append(item)
            }
        }
        return deduped
    }

    private var recentQuickPickCustomers: [API.CustomerSearchHit] {
        var out: [API.CustomerSearchHit] = []
        var seen = Set<String>()
        // Bản 26 F1: khoá theo mã khách (phoneRef) hoặc số đủ chữ số, không theo số đã che (hai khách có thể trùng số che).
        let careLookup = CareKhoa.bang(careData?.rows ?? [])
        for c in localCalls where nav.pos.isEmpty || c.posId == nav.pos {
            let key = "\(c.posId)|\(Fmt.maskedPhone(c.maskedPhone))"
            guard seen.insert(c.customerRef.isEmpty ? key : c.customerRef).inserted else { continue }
            let matchedCare = CareKhoa.tim(careLookup, customerRef: c.customerRef, posId: c.posId, phone: c.maskedPhone)
            out.append(API.CustomerSearchHit(
                ref: c.customerRef.isEmpty ? key : c.customerRef,
                posId: c.posId,
                posName: c.posName,
                name: c.customerName,
                maskedPhone: c.maskedPhone,
                assignedName: matchedCare?.assignedName,
                orderCount: matchedCare?.orderCount ?? 1,
                totalNet: matchedCare?.purchased ?? 0,
                lastOrderId: matchedCare?.lastOrderId,
                lastOrderAt: matchedCare?.lastOrderAt ?? Fmt.hm(c.createdAt),
                lastOrderNet: matchedCare?.lastOrderNet
            ))
        }
        let mostRecentlyCalledRows = (careData?.rows ?? [])
            .filter { (nav.pos.isEmpty || $0.posId == nav.pos) && $0.lastNoteAt != nil }
            .sorted { ($0.lastNoteAt ?? "") > ($1.lastNoteAt ?? "") }
        for r in mostRecentlyCalledRows.prefix(5) {
            let masked = Fmt.maskedPhone(r.phone)
            let key = "\(r.posId)|\(masked)"
            guard seen.insert(key).inserted else { continue }
            out.append(API.CustomerSearchHit(
                ref: "care:\(r.posId):\(r.id)",
                posId: r.posId,
                posName: r.posName.isEmpty ? (PosBreakdown.names[r.posId] ?? r.posId) : r.posName,
                name: r.name ?? "Khách hàng",
                maskedPhone: masked,
                assignedName: r.assignedName,
                orderCount: r.orderCount,
                totalNet: r.purchased,
                lastOrderId: r.lastOrderId,
                lastOrderAt: r.lastOrderAt ?? r.lastNoteAt,
                lastOrderNet: r.lastOrderNet,
                fallbackPhone: r.phone
            ))
        }
        return Array(out.prefix(5))
    }

    private func openCallLogger(prefill: API.CustomerSearchHit? = nil, initialQuery: String = "", dismissKeyboard: Bool = false) {
        callLoggerContext = CallLoggerLaunchContext(
            prefill: prefill,
            posIds: posIds,
            callbacksToday: combinedCallbacksToday,
            recentCustomers: recentQuickPickCustomers,
            initialQuery: initialQuery,
            dismissKeyboardOnOpen: dismissKeyboard
        )
    }

    // MARK: - 1. Nút To "Ghi cuộc gọi" Luôn Ở Đầu

    /// Thẻ xanh Doanh thu CSKH: đơn chốt, từ MKT, tự chăm lại ở chân thẻ (số có sẵn ở khối Doanh thu CSKH bên dưới).
    private var theDoanhThuCskh: some View {
        let c = SoKhoa(khoa: secKhoa, so: periodSections).cua(loadKey).flatMap { $0 }?.cskh
        let loi = c == nil && secLoi == loadKey
        let posText = nav.pos.isEmpty ? "Mọi POS" : (PosBreakdown.names[nav.pos] ?? nav.pos)
        return VStack(alignment: .leading, spacing: 6) {
            TheXanhNhan(text: "Doanh thu CSKH")
            Text("\(period.title) · \(posText)").coChu(13).foregroundStyle(.white.opacity(0.86))
            NavigationLink(value: Route.dept(.cskh, period: period, pos: nav.pos, product: nav.product)) {
                TheXanhSo(value: c.map { Fmt.shortMoney($0.net) } ?? (loi ? "—" : "000 tr"), size: 40,
                          so: c?.net, khoa: loadKey, dang: { Fmt.shortMoney($0) })
                    .redacted(reason: c == nil && !loi ? .placeholder : [])
            }.buttonStyle(.theBam).disabled(c == nil)
                .accessibilityLabel("Doanh thu CSKH \(c.map { Fmt.shortMoney($0.net) } ?? (loi ? "chưa tải được" : "đang tải")), mở trang CSKH")
            if loi {
                Button { Task { await load() } } label: {
                    Text("Bấm để thử lại").coChu(13, .semibold).foregroundStyle(.white).underline()
                        .frame(minHeight: 44).contentShape(.rect)
                }.buttonStyle(.bam)
            }
            TheXanhChanSo(items: [
                ChiSoChan(label: "Đơn chốt", value: c.map { "\(Fmt.int($0.orders)) đơn" } ?? "—"),
                ChiSoChan(label: "Tự chăm lại", value: c.map { hideMoney ? "•••" : Fmt.shortMoney($0.own.net) } ?? "—"),
                ChiSoChan(label: "Từ Marketing", value: c.map { hideMoney ? "•••" : Fmt.shortMoney($0.fromMkt.net) } ?? "—")
            ])
            .redacted(reason: c == nil && !loi ? .placeholder : [])
            .padding(.top, 8)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .theXanh()
        // Bản 29: thẻ cuộn khuất thì số chính ghim lên đầu màn, đúng chuỗi đang hiện trên thẻ, kèm kỳ và POS đang lọc.
        .ghimKhiCuon(c.map { SoGhim(nhan: "Doanh thu CSKH", so: Fmt.shortMoney($0.net), phamVi: "\(period.title) · \(posText)") })
    }

    /// Nút chính "Ghi cuộc gọi" (viên xanh, một nút chính mỗi màn).
    private var bigRecordCallButton: some View {
        Button {
            openCallLogger(prefill: nil)
        } label: {
            Label("Ghi cuộc gọi", so: "phone.badge.plus")
        }
        .buttonStyle(.nutChinh)
        .accessibilityLabel("Ghi cuộc gọi chăm sóc khách hàng")
        .accessibilityHint("Chọn khách, Sim hoặc Zalo, kết quả và hẹn gọi lại")
    }

    private func undoBanner(_ call: LocalLoggedCall) -> some View {
        HStack(spacing: 10) {
            Ico("checkmark.circle.fill")
                .foregroundStyle(Palette.mtKpiGreen)
            VStack(alignment: .leading, spacing: 2) {
                Text("Đã ghi cuộc gọi · \(call.customerName)")
                    .font(.system(size: 13.5, weight: .bold))
                    .foregroundStyle(Palette.ink)
                    .lineLimit(1)
                Text("\(call.channel) · \(call.outcome) · Đã lưu trên máy")
                    .font(.system(size: 12))
                    .foregroundStyle(Palette.muted)
                    .lineLimit(1)
            }
            Spacer()
            Button {
                withAnimation(.snappy(duration: 0.2)) {
                    localCalls.removeAll { $0.id == call.id }
                    CallDraftStore.save(localCalls)
                    undoCall = nil
                    undoTimerTask?.cancel()
                }
            } label: {
                Text("Hoàn tác (\(undoSecondsLeft)s)")
                    .font(.system(size: 12.5, weight: .bold))
                    .monospacedDigit()
                    .foregroundStyle(Palette.bad)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(Palette.badSoft, in: Capsule())
            }
            .buttonStyle(.bam)
        }
        .padding(12)
        .cardSurface(radius: 16)
    }

    // MARK: - 2. Hẹn Gọi Lại Hôm Nay

    private var callbacksTodaySection: some View {
        let combined = combinedCallbacksToday
        let hasFutureDay = combined.contains { $0.callbackAt.count > 8 }

        return VStack(alignment: .leading, spacing: 0) {
            HStack {
                // Tên mục chữ mực; chỉ icon mang màu cảnh báo.
                Label {
                    Text(hasFutureDay ? "Hẹn gọi lại sắp tới" : "Hẹn gọi lại hôm nay").foregroundStyle(Palette.ink)
                } icon: {
                    Ico("bell.badge.fill").foregroundStyle(combined.isEmpty ? Palette.muted : Palette.mtWarningInk)
                }
                .coChu(15, .bold)
                Spacer()
                Text("\(Fmt.int(Double(combined.count))) khách")
                    .font(.system(size: 12, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(Palette.muted)
            }
            .padding(.horizontal, 14)
            .padding(.top, 14)
            .padding(.bottom, 10)
            .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

            if combined.isEmpty {
                Text("Chưa có lịch hẹn gọi lại nào đến giờ trong hôm nay. Khi ghi cuộc gọi chọn \"Hẹn gọi lại\", khách sẽ nổi lên đây.")
                    .font(.system(size: 13))
                    .foregroundStyle(Palette.muted)
                    .padding(14)
            } else {
                ForEach(Array(combined.enumerated()), id: \.element.id) { idx, item in
                    let cbRoute: Route = {
                        if let ref = item.customerRef, !ref.isEmpty {
                            return .customerRef(ref: ref, posId: item.posId, maskedPhone: item.maskedPhone, fromChat: false)
                        }
                        return .customer(posId: item.posId, phone: item.maskedPhone)
                    }()
                    HStack(spacing: 10) {
                        NavigationLink(value: cbRoute) {
                            VStack(alignment: .leading, spacing: 3) {
                                HStack(spacing: 6) {
                                    Text(item.callbackAt.count > 8 ? Fmt.time(item.callbackAt) : item.callbackAt)
                                        .font(.system(size: 12, weight: .bold, design: .monospaced))
                                        .foregroundStyle(Palette.mtWarningInk)
                                        .padding(.horizontal, 7)
                                        .padding(.vertical, 2.5)
                                        .background(Palette.mtWarningBg, in: Capsule())
                                    Text(item.customerName)
                                        .font(.system(size: 14.5, weight: .semibold))
                                        .foregroundStyle(Palette.ink)
                                        .fixedSize(horizontal: false, vertical: true)
                                }
                                Text("\(item.maskedPhone) · \(item.posName)" + (item.note?.isEmpty == false ? " · \(item.note!)" : ""))
                                    .font(.system(size: 12))
                                    .foregroundStyle(Palette.muted)
                                    .lineLimit(2)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.bam)

                        Spacer(minLength: 6)

                        Button {
                            openCallLogger(prefill: API.CustomerSearchHit(
                                ref: item.customerRef ?? "cb:\(item.id)",
                                posId: item.posId,
                                posName: item.posName,
                                name: item.customerName,
                                maskedPhone: item.maskedPhone,
                                assignedName: nil,
                                orderCount: 1,
                                totalNet: 0,
                                lastOrderId: nil,
                                lastOrderAt: nil
                            ))
                        } label: {
                            Text("Ghi")
                        }
                        .buttonStyle(NutPhuStyle(full: false, nho: true))
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .mtGreenRow(index: idx, showTop: false, showBottom: idx < combined.count - 1)
                }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .cardSurface(radius: 18)
    }

    // MARK: - 3. Cuộc Gọi Hôm Nay (Tổng, Nghe/Không nghe, Sim/Zalo, Dải Giờ, Theo Từng Người)

    private struct StaffCallTableRowItem: Identifiable {
        let id: String
        let authorId: String?
        let rawName: String
        let customers: Double
        let calls: Int
        let orders: Double
        let isLocalDeviceRow: Bool
        /// Bản 25: duToiNhan nguyên văn dưới tên.
        var mocNhan: String? = nil
    }

    private var callsTodaySection: some View {
        // Việc 9: khối này luôn là hôm nay, không theo thanh kỳ (thanh kỳ vẫn lái thẻ xanh, Mua lần đầu).
        let period: Period = .today
        let pRange = period.range
        let baseStaffList = (callsToday?.staff ?? [])
            .filter {
                $0.name.range(of: #"api[_ ]?connection|^api\b|webhook|system"#, options: [.regularExpression, .caseInsensitive]) == nil
                    && !LocalCallLedger.isOwnerAccount(authorId: $0.authorId, name: $0.name, me: auth.me)
            }

        let s2 = (period == .today) ? addon?.summary : nil
        let filteredLocalCalls = LocalCallLedger.calls(in: pRange.0, end: pRange.1, posIds: posIds, source: localCalls)
        let mergedStaffList = LocalCallLedger.mergedStaff(serverStaff: baseStaffList, localCalls: filteredLocalCalls, me: auth.me)
            .sorted { $0.callCount > $1.callCount }

        let localAnswered = filteredLocalCalls.filter(\.answered).count
        let localUnanswered = filteredLocalCalls.count - localAnswered
        let localSim = filteredLocalCalls.filter { $0.channel == "Sim" }.count
        let localZalo = filteredLocalCalls.filter { $0.channel == "Zalo" }.count

        // Q5 + D1 (17/12/2026): Bảng "Nhân sự CSKH" dùng chung `LocalCallLedger.mergedStaff` và `s.callCount` với Màn Chi tiết cuộc gọi (CallsView) & Lịch sử cuộc gọi NV.
        let tableRows: [StaffCallTableRowItem] = mergedStaffList.map { s in
            StaffCallTableRowItem(
                id: s.id,
                authorId: s.authorId,
                rawName: s.name,
                customers: s.customers,
                calls: Int(s.callCount),
                orders: s.orders,
                isLocalDeviceRow: s.authorId == LocalCallLedger.localDeviceAuthorId,
                mocNhan: s.mocNhan
            )
        }

        let rowsCallSum = tableRows.reduce(0) { $0 + $1.calls }
        let totalCalls = !tableRows.isEmpty ? rowsCallSum : ((s2?.total ?? 0) + filteredLocalCalls.count)
        // Lần 6 #2, Build 21 S3: Không tính tài khoản chủ hệ thống (nhận theo quyền) vào số người gọi CSKH.
        let activeCallersCount: Int = {
            let fromStaff = LocalCallLedger.activeCallerCount(in: mergedStaffList, me: auth.me)
            if fromStaff > 0 { return fromStaff }
            return (!mergedStaffList.isEmpty ? 0 : (totalCalls > 0 ? 1 : 0))
        }()
        // Lần 6 #8: Luôn hiện đủ 2 số "Nghe / K.Nghe" ở mọi kỳ (Hôm nay, 7 ngày, Tháng này...) từ `goiDuoc` & `khongNgheMay` của `/api/reports/calls` + cuộc gọi ghi trên máy.
        let hasPerStaffOutcomeSplit = mergedStaffList.contains { $0.goiDuoc != nil || $0.khongNgheMay != nil || ($0.byDay?.values.contains { $0.goiDuoc != nil || $0.khongNgheMay != nil } == true) }
        let totalAnsweredCalls: Int
        let totalUnansweredCalls: Int
        if hasPerStaffOutcomeSplit {
            let ans = mergedStaffList.reduce(0) { $0 + Int($1.answeredCount) }
            totalAnsweredCalls = min(totalCalls, max(0, ans))
            totalUnansweredCalls = max(0, totalCalls - totalAnsweredCalls)
        } else {
            let serverCallsWithoutLocal = max(0, rowsCallSum - filteredLocalCalls.count)
            let serverAnsweredBase = !baseStaffList.isEmpty && (s2?.total ?? 0) != serverCallsWithoutLocal
                ? max(0, serverCallsWithoutLocal - (s2?.unanswered ?? 0))
                : (s2?.answered ?? 0)
            let serverUnansweredBase = !baseStaffList.isEmpty && (s2?.total ?? 0) != serverCallsWithoutLocal
                ? min(serverCallsWithoutLocal, s2?.unanswered ?? 0)
                : (s2?.unanswered ?? 0)
            totalAnsweredCalls = serverAnsweredBase + localAnswered
            totalUnansweredCalls = max(0, totalCalls - totalAnsweredCalls > 0 ? (serverUnansweredBase + localUnanswered) : 0)
        }
        let answeredText = "\(Fmt.int(Double(totalAnsweredCalls))) / \(Fmt.int(Double(totalUnansweredCalls)))"
        // Lần 7 B4: Tách 2 số "Sim / Zalo" ở mọi kỳ (Tháng này, 7 ngày, Hôm nay...) khi dữ liệu cuộc gọi có kênh liên hệ.
        let hasPerStaffChannelSplit = mergedStaffList.contains(where: \.hasChannelCounts)
        let channelText: String = {
            if hasPerStaffChannelSplit {
                let simTotal = mergedStaffList.reduce(0) { $0 + Int($1.simCount) }
                let zaloTotal = mergedStaffList.reduce(0) { $0 + Int($1.zaloCount) }
                return "\(Fmt.int(Double(simTotal))) / \(Fmt.int(Double(zaloTotal)))"
            }
            if (period == .today && addon?.callLogsAvailable == true) || (period == .today && !filteredLocalCalls.isEmpty) {
                return "\(Fmt.int(Double((s2?.sim ?? 0) + localSim))) / \(Fmt.int(Double((s2?.zalo ?? 0) + localZalo)))"
            }
            return "Pancake CRM"
        }()

        let hours = Array(8...21)
        let hourlyPoints: [(String, Double)] = hours.map { h in
            let fromServer = Double(s2?.hourly[String(h)] ?? 0)
            let fromLocal = Double(filteredLocalCalls.filter { $0.hourVN == h }.count)
            return ("\(h)h", fromServer + fromLocal)
        }
        let hasHourlyBars = (period == .today) && hourlyPoints.contains { $0.1 > 0 }
        let maxHourVal = max(1, hourlyPoints.map(\.1).max() ?? 1)

        return VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                // Q8 #12 (17/12/2026): Tên thẻ đi đúng theo kỳ đang lọc ("CUỘC GỌI · HÔM NAY", "CUỘC GỌI · THÁNG NÀY"...).
                VStack(alignment: .leading, spacing: 3) {
                    Text("Cuộc gọi · \(period.title)")
                        .coChu(15, .bold)
                        .foregroundStyle(Palette.ink)
                    // Bản 25: mốc giờ web đã đếm tới, nguyên văn máy chủ; thiếu thì không hiện.
                    if let moc = callsToday?.coverage?.moc { MocGioDem(moc: moc) }
                }
                Spacer()
                Button {
                    // Mở danh sách cuộc gọi đúng hôm nay, cùng POS; không đổi kỳ chung của tab.
                    nav.push(.callsKy(team: "cskh", ky: .today))
                } label: {
                    Text("Chi tiết ›")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(Palette.mtKpiGreen)
                        .padding(.vertical, 4)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.bam)
            }
            .padding(.horizontal, 14)
            .padding(.top, 14)
            .padding(.bottom, 10)

            LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                miniCallMetric(title: "Tổng cuộc gọi", value: Fmt.int(Double(totalCalls)), sub: "\(activeCallersCount) người gọi")
                miniCallMetric(title: "Nghe / K.Nghe", value: answeredText, sub: "Kết quả gọi")
                miniCallMetric(title: "Sim / Zalo", value: channelText, sub: "Kênh liên hệ")
            }
            .padding(.horizontal, 14)
            .padding(.bottom, 12)

            if hasHourlyBars {
                VStack(alignment: .leading, spacing: 6) {
                    Text("Nhịp gọi theo khung giờ (8h–21h)")
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(Palette.muted)
                    // S11.2: Dàn đủ 14 cột từ 8h tới 21h nằm trọn chiều ngang thẻ, không bị cắt ở 15h.
                    HStack(alignment: .bottom, spacing: 3) {
                        ForEach(Array(hourlyPoints.enumerated()), id: \.offset) { _, pt in
                            VStack(spacing: 3) {
                                Text(pt.1 > 0 ? Fmt.int(pt.1) : "")
                                    .font(.system(size: 9.5, weight: .bold, design: .rounded))
                                    .monospacedDigit()
                                    .foregroundStyle(Palette.ink)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.7)
                                    .frame(height: 12)
                                RoundedRectangle(cornerRadius: 3.5, style: .continuous)
                                    .fill(pt.1 > 0 ? Palette.mtKpiGreen : Palette.mtKpiTrack)
                                    .frame(height: max(4, 76 * CGFloat(pt.1 / maxHourVal)))
                                Text(pt.0)
                                    .font(.system(size: 9, weight: .semibold, design: .rounded))
                                    .foregroundStyle(Palette.muted)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.65)
                            }
                            .frame(maxWidth: .infinity)
                        }
                    }
                    .frame(height: 108, alignment: .bottom)
                }
                .padding(.horizontal, 14)
                .padding(.bottom, 12)
            }

            if !tableRows.isEmpty {
                HStack(spacing: 4) {
                    Text("Nhân sự CSKH").frame(maxWidth: .infinity, alignment: .leading)
                    // Bản 27: kỳ dài hơn 1 ngày, số này cộng khách từng ngày (một khách gọi 2 ngày tính 2): ghi "Lượt khách".
                    Text(pRange.0 == pRange.1 ? "Khách" : "Lượt KH").frame(width: 46, alignment: .trailing)
                    Text("Cuộc gọi").frame(width: 62, alignment: .trailing)
                    Text("Đơn chốt").frame(width: 58, alignment: .trailing)
                }
                .font(.system(size: 11.5, weight: .semibold))
                .foregroundStyle(Palette.muted)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .overlay(alignment: .top) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }
                .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

                ForEach(Array(tableRows.enumerated()), id: \.element.id) { idx, row in
                    if let authorId = row.authorId {
                        let callRoute = Route.staffCalls(StaffCallHistoryQuery(
                            authorId: authorId,
                            authorName: row.rawName,
                            start: pRange.0,
                            end: pRange.1,
                            posIds: posIds,
                            expectedCalls: row.calls,
                            expectedCustomers: pRange.0 == pRange.1 ? Int(row.customers) : nil
                        ))
                        let orderRoute = Route.orders(OrderQuery(
                            start: pRange.0,
                            end: pRange.1,
                            posIds: posIds,
                            group: "closed",
                            sellerId: authorId,
                            basis: "created", dem: "tong-quan",
                            title: row.rawName,
                            team: "cskh"
                        ))
                        // S7 + Q8 #15: Bấm 1 lần là mở ngay (dùng Button + nav.push trực tiếp kèm khung chạm đầy đủ minHeight 42).
                        HStack(spacing: 4) {
                            Button {
                                nav.push(callRoute)
                            } label: {
                                HStack(spacing: 4) {
                                    MTPersonNameCell(rawName: row.rawName, subtitle: row.mocNhan, fontSize: 13.5)
                                    Text(Fmt.int(row.customers))
                                        .frame(width: 46, alignment: .trailing)
                                    Text(Fmt.int(Double(row.calls)))
                                        .fontWeight(.bold)
                                        .foregroundStyle(Palette.mtKpiGreen)
                                        .frame(width: 62, alignment: .trailing)
                                }
                                .frame(maxWidth: .infinity, minHeight: 42, alignment: .leading)
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.bam)

                            if row.isLocalDeviceRow {
                                Text("—")
                                    .foregroundStyle(Palette.muted)
                                    .frame(width: 58, alignment: .trailing)
                                    .frame(minHeight: 42)
                            } else {
                                DonLink(value: orderRoute) {
                                    Text(Fmt.int(row.orders))
                                        .fontWeight(.semibold)
                                        .foregroundStyle(row.orders > 0 ? Palette.mtKpiGreen : Palette.muted)
                                        .frame(width: 58, alignment: .trailing)
                                        .frame(minHeight: 42)
                                        .contentShape(Rectangle())
                                }
                                .buttonStyle(.bam)
                            }
                        }
                        .font(.system(size: 13.5, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Palette.ink)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 5)
                        .mtGreenRow(index: idx, showTop: false, showBottom: idx < tableRows.count - 1)
                    } else {
                        Button {
                            openCallLogger(prefill: nil)
                        } label: {
                            HStack(spacing: 4) {
                                MTPersonNameCell(rawName: row.rawName, subtitle: row.mocNhan, fontSize: 13.5)
                                Text(Fmt.int(row.customers))
                                    .frame(width: 46, alignment: .trailing)
                                Text(Fmt.int(Double(row.calls)))
                                    .fontWeight(.bold)
                                    .foregroundStyle(Palette.mtKpiGreen)
                                    .frame(width: 62, alignment: .trailing)
                                Text("—")
                                    .foregroundStyle(Palette.muted)
                                    .frame(width: 58, alignment: .trailing)
                            }
                            .frame(minHeight: 34)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.bam)
                        .font(.system(size: 13.5, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Palette.ink)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 7)
                        .mtGreenRow(index: idx, showTop: false, showBottom: idx < tableRows.count - 1)
                    }
                }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .cardSurface(radius: 18)
    }

    private func miniCallMetric(title: String, value: String, sub: String) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title)
                .font(.system(size: 11, weight: .medium))
                .foregroundStyle(Palette.muted)
                .lineLimit(1)
            Text(value)
                .font(.system(size: 15, weight: .heavy, design: .rounded))
                .monospacedDigit()
                .foregroundStyle(Palette.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            Text(sub)
                .font(.system(size: 10.5))
                .foregroundStyle(Palette.muted)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(10)
        .background(Palette.mtRowStripe, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    // MARK: - 4. Khách Đang Cầm (Lâu Chưa Chăm Lên Đầu, Bấm Ra Chi Tiết Khách)

    private var assignedCustomersSection: some View {
        // Lần 6 #7: Tính "ngày chưa chăm" theo cuộc gọi gần nhất (gồm cả cuộc gọi vừa ghi trên máy), xếp lâu chưa chăm lên đầu.
        let allRowsWithEffectiveDays: [(row: API.CareRow, days: Double?)] = (careData?.rows ?? []).map { r in
            let localDays = LocalCallLedger.daysSinceLatestLocalCall(
                customerRef: r.id,
                posId: r.posId,
                maskedPhone: r.phone,
                source: localCalls
            )
            let eff: Double? = {
                switch (r.daysSinceNote, localDays) {
                case let (a?, b?): return min(a, b)
                case let (a?, nil): return a
                case let (nil, b?): return b
                case (nil, nil): return nil
                }
            }()
            return (r, eff)
        }
        .sorted { ($0.days ?? 999) > ($1.days ?? 999) }
        let rows = Array(allRowsWithEffectiveDays.prefix(10))
        let total = careData?.summary.total ?? Double(rows.count)
        // Bản 27: số của máy chủ (dòng tải về chỉ 50 khách đầu). 01/01/2027: "Cần note" = summary.can (cùng cách đếm với
        // Tổng quan cskh-badge và danh sách canNote=1); máy chủ cũ thiếu `can` thì như cũ (chưa ghi chú + quá 20 ngày).
        let over20 = careData.map { API.CanNote.so($0.summary) }
            ?? Double(allRowsWithEffectiveDays.filter { ($0.days ?? 0) >= 20 }.count)

        return VStack(alignment: .leading, spacing: 0) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Khách đang cầm (\(Fmt.int(total)))")
                        .coChu(15, .bold)
                        .foregroundStyle(Palette.ink)
                    if over20 > 0 {
                        NavigationLink(value: Route.page("care-20")) {
                            Text("Ưu tiên lâu chưa chăm lên đầu · \(API.CanNote.nhan) \(Fmt.int(over20)) khách ›")
                                .font(.system(size: 11.5)).foregroundStyle(Palette.bad).multilineTextAlignment(.leading)
                        }.buttonStyle(.bam)
                    } else {
                        Text("Xếp theo lâu chưa chăm lên đầu").font(.system(size: 11.5)).foregroundStyle(Palette.muted)
                    }
                }
                Spacer()
                NavigationLink(value: Route.page("care")) {
                    Text("Tất cả ›")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(Palette.mtKpiGreen)
                }
                .buttonStyle(.bam)
            }
            .padding(.horizontal, 14)
            .padding(.top, 14)
            .padding(.bottom, 10)
            .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

            if rows.isEmpty {
                if loading {
                    Skeleton(height: 140).padding(14)
                } else {
                    Text("Chưa có danh sách khách được phân công trong bộ lọc này.")
                        .font(.system(size: 13.5))
                        .foregroundStyle(Palette.muted)
                        .padding(14)
                }
            } else {
                ForEach(Array(rows.enumerated()), id: \.element.row.id) { idx, entry in
                    let r = entry.row
                    let effectiveDays = entry.days
                    let careRoute: Route = {
                        if let ref = r.phoneRef, !ref.isEmpty {
                            return .customerRef(ref: ref, posId: r.posId, maskedPhone: Fmt.maskedPhone(r.phone), fromChat: false)
                        }
                        return .customer(posId: r.posId, phone: r.phone ?? "")
                    }()
                    NavigationLink(value: careRoute) {
                        HStack(alignment: .top, spacing: 10) {
                            Avatar(name: r.name ?? "KH", size: 38, tint: Palette.cskh)
                            VStack(alignment: .leading, spacing: 3.5) {
                                Text(r.name ?? Fmt.maskedPhone(r.phone))
                                    .font(.system(size: 14.5, weight: .semibold))
                                    .foregroundStyle(Palette.ink)
                                    .fixedSize(horizontal: false, vertical: true)
                                HStack(alignment: .top, spacing: 5) {
                                    Text(Fmt.maskedPhone(r.phone))
                                        .monospacedDigit()
                                        .lineLimit(1)
                                        .fixedSize(horizontal: true, vertical: false)
                                    Text("·")
                                    // P3 (S7.3): Hiển thị đầy đủ tên dự án POS, tự xuống dòng, không bao giờ cắt "…".
                                    PosLabel(id: r.posId, name: r.posName, short: false, allowWrap: true)
                                }
                                .font(.system(size: 12))
                                .foregroundStyle(Palette.muted)
                                if let who = r.assignedName, !who.isEmpty {
                                    let p = Fmt.cleanPerson(who)
                                    let whoText = p.code.map { "\($0) · \(p.name)" } ?? p.name
                                    HStack(alignment: .top, spacing: 4) {
                                        Ico("person.crop.circle")
                                            .font(.system(size: 11))
                                            .padding(.top, 1.5)
                                        // P3 (S7.3): Tên nhân viên đang cầm khách hiển thị trọn vẹn, không cắt "…".
                                        Text(whoText)
                                            .fixedSize(horizontal: false, vertical: true)
                                    }
                                    .font(.system(size: 12, weight: .medium))
                                    .foregroundStyle(Palette.muted)
                                }
                            }
                            Spacer(minLength: 6)
                            VStack(alignment: .trailing, spacing: 2) {
                                if let dn = effectiveDays {
                                    // Lần 7 B1: Khách vừa được chăm hôm nay (dn == 0) ghi rõ "Đã chăm hôm nay" (xếp gọn 2 dòng bằng đúng bề rộng cột "N ngày / chưa chăm" để tên POS bên trái không bị ép gãy chữ).
                                    if dn < 1 {
                                        Text("Đã chăm")
                                            .font(.system(size: 12.5, weight: .bold, design: .rounded))
                                            .foregroundStyle(Palette.mtKpiGreen)
                                        Text("hôm nay")
                                            .font(.system(size: 11, weight: .semibold))
                                            .foregroundStyle(Palette.mtKpiGreen.opacity(0.88))
                                    } else {
                                        Text("\(Fmt.int(dn)) ngày")
                                            .font(.system(size: 13, weight: .bold, design: .rounded))
                                            .monospacedDigit()
                                            .foregroundStyle(dn > 20 ? Palette.bad : dn > 7 ? Palette.warn : Palette.mtKpiGreen)
                                        Text("chưa chăm")
                                            .font(.system(size: 11))
                                            .foregroundStyle(Palette.muted)
                                    }
                                } else {
                                    Text("Chưa note")
                                        .font(.system(size: 12, weight: .bold))
                                        .foregroundStyle(Palette.bad)
                                }
                            }
                            MuiTen()
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(Palette.muted)
                        }
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.bam)
                    .mtGreenRow(index: idx, showTop: false, showBottom: idx < rows.count - 1)
                }
            }
        }
        .cardSurface(radius: 18)
    }

    // MARK: - 5. Doanh Thu CSKH + KPI (KPI Tháng, KPI Thực Tế, Tiến Độ, Dòng "Chốt Đơn Cũ" + Bảng S5)

    @ViewBuilder private var revenueAndKpiSection: some View {
        let mTotal = monthOverview?.current.total
        // S12: Đồng nhất nguồn doanh thu CSKH với thẻ CSKH trên Tổng quan (/api/reports/sections.cskh)
        let monthNet = monthSections?.cskh.net ?? mTotal?.closedNet ?? 0

        let todayStr = VNDate.string(.now)
        let endStr = VNDate.monthEnd(monthYM)
        let totalDays = max(1, Int(endStr.suffix(2)) ?? 30)
        let elapsedDays = max(1, min(totalDays, Int(todayStr.suffix(2)) ?? 1))

        let cskhIds: Set<String> = Set((cskhStaffPool ?? []).map(\.id))
        let empGoals: [String: Double] = Dictionary(
            (targets?.items ?? [])
                .filter { $0.scope == "employee" && $0.revenue > 0 && (cskhIds.isEmpty || cskhIds.contains($0.refId)) }
                .map { ($0.refId, $0.revenue) }, uniquingKeysWith: { a, _ in a }
        )

        // S11.3: Dùng chung đúng hàm DeptKpi của Tổng quan để KPI tháng CSKH khớp 100% giữa hai màn.
        let unifiedKpi: DeptKpi? = {
            guard let tItems = targets?.items else { return nil }
            if nav.pos.isEmpty {
                if let teams, let built = DeptKpi.build(targets: tItems, teams: teams, dept: "cskh", day: elapsedDays, daysInMonth: totalDays) {
                    return built
                }
            } else if let staff = cskhStaffPool, let built = DeptKpi.people(targets: tItems, staff: staff, pos: nav.pos, day: elapsedDays, daysInMonth: totalDays) {
                return built
            }
            return nil
        }()

        let teamTarget = unifiedKpi?.goal ?? empGoals.values.reduce(0, +)
        let proRataRatio = Double(elapsedDays) / Double(totalDays)
        let proRataGoal = unifiedKpi?.pace ?? (teamTarget * proRataRatio)
        let pctMonth = teamTarget > 0 ? (monthNet / teamTarget * 100) : nil
        let isBehind = teamTarget > 0 && (monthNet + 1 < proRataGoal)

        VStack(alignment: .leading, spacing: 12) {
            // Bản 23: số doanh thu kỳ đã ở thẻ xanh trên cùng; khối này chỉ còn tiến độ KPI tháng.
            HStack(alignment: .firstTextBaseline) {
                Text("KPI tháng CSKH")
                    .coChu(15, .bold)
                    .foregroundStyle(Palette.ink)
                Spacer()
                Text("Đạt \(hideMoney ? "•••" : Fmt.short(monthNet))\(teamTarget > 0 ? " / \(hideMoney ? "•••" : Fmt.short(teamTarget))" : "") · tháng \(Fmt.monthLabel(monthYM))")
                    .coChu(12.5, .semibold)
                    .foregroundStyle(Palette.muted)
                    .lineLimit(1).minimumScaleFactor(0.8)
            }

            if teamTarget > 0 {
                VStack(alignment: .leading, spacing: 6) {
                    GeometryReader { geo in
                        let w = max(1, geo.size.width)
                        let ratio = min(1.0, max(0, monthNet / teamTarget))
                        ZStack(alignment: .leading) {
                            Capsule().fill(Palette.mtKpiTrack).frame(height: 8)
                            if ratio > 0 {
                                Capsule().fill(Palette.mtKpiGreen).frame(width: max(8, w * ratio), height: 8)
                            }
                            Rectangle()
                                .fill(Palette.ink.opacity(0.65))
                                .frame(width: 2, height: 14)
                                .offset(x: min(w - 2, max(0, w * proRataRatio)))
                        }
                    }
                    .frame(height: 14)

                    HStack {
                        Text(isBehind ? "\(Fmt.pct0(pctMonth)) · chậm hơn KPI thực tế (\(hideMoney ? "•••" : Fmt.short(proRataGoal)))" : "Đạt \(Fmt.pct0(pctMonth)) · KPI thực tế tới nay \(hideMoney ? "•••" : Fmt.short(proRataGoal))")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(isBehind ? Palette.bad : Palette.mtKpiGreen)
                        Spacer()
                        Text("KPI tháng \(hideMoney ? "•••" : Fmt.short(teamTarget))")
                            .font(.system(size: 12, weight: .medium))
                            .foregroundStyle(Palette.muted)
                    }
                }
            } else {
                Text("KPI tháng \(Fmt.monthLabel(monthYM)): chưa chia chỉ tiêu trên web.")
                    .font(.system(size: 12.5))
                    .foregroundStyle(Palette.muted)
            }

            // Dòng "Chốt đơn cũ" (lib/zalo/don-cu.ts, 15/12/2026)
            if let old = addon?.oldClosed, old.orders > 0 {
                HStack(spacing: 6) {
                    Ico("clock.arrow.circlepath")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(Palette.cskh)
                    Text("Chốt đơn cũ: \(Fmt.int(old.orders)) đơn · \(hideMoney ? "•••" : Fmt.short(old.net)) (đơn tạo trước hôm nay, chốt trong ngày)")
                        .font(.system(size: 12, weight: .medium))
                        .foregroundStyle(Palette.ink)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 8)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.mtRowStripe, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
        }
        .padding(16)
        .cardSurface(radius: 18)

        // Bảng KPI 2 tầng theo người (S5)
        let emps = (monthOverview?.current.byEmployee ?? [])
            .filter { $0.closedNet > 0 || (empGoals[$0.sellerId] ?? 0) > 0 }
            .sorted { $0.closedNet > $1.closedNet }

        if !emps.isEmpty {
            let kpiItems = emps.map { e in
                PersonKpiItem(
                    id: e.sellerId,
                    rawName: e.name ?? "NV",
                    achieved: e.closedNet,
                    goal: empGoals[e.sellerId],
                    orderQuery: OrderQuery(
                        start: VNDate.monthStart(),
                        end: VNDate.string(.now),
                        posIds: posIds,
                        group: "closed",
                        sellerId: e.sellerId,
                        basis: "created", dem: "tong-quan",
                        title: "Đơn chốt CSKH · \(e.name ?? "NV")",
                        team: "cskh"
                    )
                )
            }
            PersonKpiTableCard(
                // Bảng này luôn là cả tháng (kỳ đang chọn nằm ở "Xếp hạng CSKH" bên dưới): tiêu đề ghi rõ tháng (anh báo 28/12).
                title: "KPI tháng \(Fmt.monthLabel(monthYM)) · doanh số CSKH theo người",
                monthYM: monthYM,
                items: kpiItems
            )
        }
    }

    // MARK: - Xếp Hạng CSKH Hôm Nay (việc 9: luôn hôm nay, đứng đầu tab)

    @ViewBuilder private var rankingTodaySection: some View {
        let period: Period = .today
        let ranked = (todayOverview?.current.byEmployee ?? [])
            .filter { $0.closedOrders > 0 || $0.assignedOrders > 0 }
            .sorted { $0.closedNet > $1.closedNet }

        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text("Xếp hạng CSKH · \(period.title)")
                    .coChu(15, .bold)
                    .foregroundStyle(Palette.ink)
                Spacer()
                NavigationLink(value: Route.compare(team: "cskh")) {
                    Text("So sánh ›")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(Palette.mtKpiGreen)
                }
                .buttonStyle(.bam)
            }
            .padding(.horizontal, 14)
            .padding(.top, 14)
            .padding(.bottom, 10)

            HStack(spacing: 4) {
                Text("Nhân sự").frame(maxWidth: .infinity, alignment: .leading)
                Text("Đơn chốt").frame(width: 64, alignment: .trailing)
                Text("TL chốt").frame(width: 62, alignment: .trailing)
                Text("Doanh thu").frame(width: 82, alignment: .trailing)
            }
            .font(.system(size: 11.5, weight: .semibold))
            .foregroundStyle(Palette.muted)
            .padding(.horizontal, 14)
            .padding(.bottom, 8)
            .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

            if ranked.isEmpty {
                Text("Chưa có đơn chốt CSKH hôm nay.")
                    .font(.system(size: 13.5))
                    .foregroundStyle(Palette.muted)
                    .padding(14)
            } else {
                ForEach(Array(ranked.prefix(10).enumerated()), id: \.element.id) { idx, e in
                    // S14 + S9.5: Bỏ hoàn toàn cột số thứ tự (1, 2, 3…), Mã NV đứng đầu và tên đầy đủ không bao giờ cắt "…".
                    DonLink(value: Route.orders(OrderQuery(start: period.range.0, end: period.range.1, posIds: posIds, group: "closed", sellerId: e.sellerId, basis: "created", dem: "tong-quan", title: e.name ?? "NV", team: "cskh"))) {
                        HStack(alignment: .center, spacing: 6) {
                            MTPersonNameCell(
                                rawName: e.name ?? "NV",
                                rankBadge: idx < 3 ? idx + 1 : nil,
                                fontSize: 13.5
                            )

                            Text(Fmt.int(e.closedOrders)).frame(width: 54, alignment: .trailing)
                            Text(Fmt.pct(e.rate ?? e.closeRate)).frame(width: 58, alignment: .trailing)
                            Text(hideMoney ? "•••" : Fmt.short(e.closedNet)).fontWeight(.bold).frame(width: 74, alignment: .trailing)
                        }
                        .font(.system(size: 13.5, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Palette.ink)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 9)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.bam)
                    .mtGreenRow(index: idx, showTop: false, showBottom: idx < min(10, ranked.count) - 1)
                }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .cardSurface(radius: 18)
    }

    // MARK: - Bảng "Mua Lần Đầu Gì" (theo kỳ đang chọn)

    @ViewBuilder private var firstPurchaseSection: some View {
        // Bảng "Mua lần đầu gì" (/api/reports/cskh-origin)
        if let origin = originReport, !origin.groups.isEmpty {
            let totalCust = max(1, origin.totalCustomers)
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Khách CSKH mua lần đầu gì")
                            .coChu(15, .bold)
                            .foregroundStyle(Palette.ink)
                        Text("Đơn đầu tiên trong đời của \(Fmt.int(origin.totalCustomers)) khách mua lại · \(period.title)")
                            .font(.system(size: 11.5))
                            .foregroundStyle(Palette.muted)
                    }
                    Spacer()
                }
                .padding(.horizontal, 14)
                .padding(.top, 14)
                .padding(.bottom, 10)

                HStack(spacing: 4) {
                    Text("Nhóm sản phẩm đơn đầu").frame(maxWidth: .infinity, alignment: .leading)
                    Text("Số khách").frame(width: 68, alignment: .trailing)
                    Text("Tỷ trọng").frame(width: 66, alignment: .trailing)
                }
                .font(.system(size: 11.5, weight: .semibold))
                .foregroundStyle(Palette.muted)
                .padding(.horizontal, 14)
                .padding(.bottom, 8)
                .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

                ForEach(Array(origin.groups.enumerated()), id: \.element.id) { idx, g in
                    let pct = g.customers / totalCust * 100
                    HStack(spacing: 4) {
                        Text(g.label).fontWeight(.medium).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                        Text(Fmt.int(g.customers)).fontWeight(.bold).frame(width: 68, alignment: .trailing)
                        Text(Fmt.pct(pct)).foregroundStyle(Palette.mtKpiGreen).frame(width: 66, alignment: .trailing)
                    }
                    .font(.system(size: 13.5, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(Palette.ink)
                    .padding(.horizontal, 14)
                    .frame(minHeight: 40)
                    .mtGreenRow(index: idx, showTop: false, showBottom: idx < origin.groups.count - 1)
                }
            }
            .cardSurface(radius: 18)
        }
    }

    // MARK: - 7. Chuyên Mục Chuyên Sâu CSKH (Chuyển Từ Phòng Ban Về Đây)

    private var deepToolsSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Quản lý chuyên sâu CSKH")
                .coChu(15, .bold)
                .foregroundStyle(Palette.ink).chuTrenNen()
                .padding(.top, 4)

            NavigationLink(value: Route.page("repurchase")) {
                MTDrilldownRow(
                    icon: "arrow.triangle.2.circlepath.circle.fill",
                    tint: Palette.mtSuccessInk,
                    title: "Phễu Mua lại & Upsell 30 / 60 / 90 ngày",
                    subtitle: "Tỷ lệ quay lại lần 2, lần 3 và nhóm sản phẩm khách mua lại nhiều"
                )
            }
            .buttonStyle(.bam)

            NavigationLink(value: Route.page("dormant")) {
                MTDrilldownRow(
                    icon: "moon.zzz.fill",
                    tint: Palette.mtRolePurpleInk,
                    title: "Khách ngủ đông lâu chưa mua",
                    subtitle: "Khai thác tệp khách từng mua thành công quá 30 / 60 / 90 ngày"
                )
            }
            .buttonStyle(.bam)

            if auth.me?.canView("cskh-kpi") == true {
                NavigationLink(value: Route.page("cskh-kpi")) {
                    MTDrilldownRow(
                        icon: "target",
                        tint: Palette.cskh,
                        title: "Thiết lập & Lịch sử KPI 6 tháng CSKH",
                        subtitle: "Điều chỉnh chỉ tiêu cá nhân và theo dõi biểu đồ 6 tháng"
                    )
                }
                .buttonStyle(.bam)
            }
        }
    }

    private func handleSavedCall(_ saved: LocalLoggedCall) {
        var enriched = saved
        if enriched.authorId == nil {
            let serverStaff = callsToday?.staff ?? []
            let sid = LocalCallLedger.resolvedStaffId(for: saved, staff: serverStaff, me: auth.me)
            if sid != LocalCallLedger.localDeviceAuthorId {
                enriched.authorId = sid
                enriched.authorName = serverStaff.first(where: { $0.authorId == sid })?.name ?? auth.me?.displayName
            }
        }
        withAnimation(.snappy(duration: 0.22)) {
            localCalls.insert(enriched, at: 0)
            CallDraftStore.save(localCalls)
            undoCall = enriched
            undoSecondsLeft = 90
        }
        undoTimerTask?.cancel()
        undoTimerTask = Task { @MainActor in
            while undoSecondsLeft > 0 && !Task.isCancelled {
                try? await Task.sleep(for: .seconds(1))
                guard !Task.isCancelled else { return }
                undoSecondsLeft -= 1
            }
            if !Task.isCancelled {
                withAnimation { undoCall = nil }
            }
        }
    }

    @MainActor private func load() async {
        let khoa = loadKey
        let today = VNDate.string(.now)
        let mStart = VNDate.monthStart()
        let pRange = period.range
        let ids = posIds
        loading = true
        defer { loading = false }

        var firstLoadErr: Error?
        // Việc 9: Cuộc gọi và Xếp hạng CSKH luôn là hôm nay.
        async let callsReq: Result<API.Calls, Error> = { do { return .success(try await API.calls(start: today, end: today, team: "cskh", posIds: ids)) } catch { return .failure(error) } }()
        async let careReq: Result<API.Care, Error> = { do { return .success(try await API.care(assigned: "", sort: "note_old", minDays: 0, q: "", page: 1, posIds: ids)) } catch { return .failure(error) } }()
        async let mOvReq: Result<API.Overview, Error> = { do { return .success(try await API.overview(start: mStart, end: today, posIds: ids, team: "cskh", compare: "none")) } catch { return .failure(error) } }()
        async let pOvReq = try? API.overview(start: today, end: today, posIds: ids, team: "cskh", compare: "none")
        async let pSecReq: Result<API.Sections, Error> = { do { return .success(try await API.sections(start: pRange.0, end: pRange.1, posIds: ids)) } catch { return .failure(error) } }()
        async let mSecReq = try? API.sections(start: mStart, end: today, posIds: ids)
        async let tReq = try? API.targets(month: monthYM)
        async let teamsReq = try? HrTeamCache.list()
        async let staffReq = try? API.employees(team: "cskh")
        // Anh 28/12 "chọn kỳ nào ra kỳ đó": bảng "Khách CSKH mua lần đầu gì" theo đúng kỳ và POS đang chọn.
        async let origReq = try? API.cskhOrigin(start: pRange.0, end: pRange.1, posIds: ids)
        async let addonReq = try? API.cskhS2Addon(day: today, posIds: ids)

        // Thẻ xanh hiện trước: gán sections ngay khi về, không chờ 10 lượt gọi kia.
        let pSecR = await pSecReq
        guard !Task.isCancelled else { return }
        switch pSecR {
        case .success(let v): periodSections = v; secKhoa = khoa; secLoi = nil
        case .failure: secLoi = khoa
        }
        let (cResR, careResR, mOvR, pOv, mSec, tRes, tmRes, stRes, oRes, aRes) = await (
            callsReq, careReq, mOvReq, pOvReq, mSecReq, tReq, teamsReq, staffReq, origReq, addonReq
        )
        guard !Task.isCancelled else { return }
        let cRes = try? cResR.get(); if case .failure(let e) = cResR { firstLoadErr = firstLoadErr ?? e }
        let careRes = try? careResR.get(); if case .failure(let e) = careResR { firstLoadErr = firstLoadErr ?? e }
        let mOv = try? mOvR.get(); if case .failure(let e) = mOvR { firstLoadErr = firstLoadErr ?? e }
        let pSec = try? pSecR.get(); if case .failure(let e) = pSecR { firstLoadErr = firstLoadErr ?? e }
        // Đổi kỳ / POS mà lượt này lỗi: bỏ số kỳ cũ (khối tự hiện trống), không để số cũ dưới tên kỳ mới.
        let doiKy = kyDaTai != khoa
        if let cRes { callsToday = cRes } else if doiKy { callsToday = nil }
        if pOv == nil && doiKy { todayOverview = nil }
        if pSec == nil && doiKy { periodSections = nil }
        if let careRes { careData = careRes }
        if let mOv { monthOverview = mOv }
        if let pOv { todayOverview = pOv }
        kyDaTai = khoa
        if let mSec { monthSections = mSec }
        if let tRes { targets = tRes }
        if let tmRes { teams = tmRes }
        if let stRes { cskhStaffPool = stRes }
        if let oRes { originReport = oRes }
        if let aRes { addon = aRes }
        if cRes == nil && careRes == nil && mOv == nil && pSec == nil {
            error = firstLoadErr.flatMap { LoadError.text($0) } ?? "Mất mạng, kiểm tra kết nối."
            khoiLoi = []
        } else {
            error = nil
            var loi: Set<String> = []
            if cRes == nil { loi.insert("calls") }
            if careRes == nil { loi.insert("care") }
            if mOv == nil && pSec == nil { loi.insert("doanh-thu") }
            khoiLoi = loi
        }
    }
}

// MARK: - Hộp "Ghi Cuộc Gọi" Nhanh (S8 + S11.6 — Gợi ý khách & đơn 4 trạng thái, không bao giờ trống im lặng)

struct QuickCallLogSheet: View {
    private struct SuggestionItem: Identifiable, Hashable {
        let id: String
        let customer: API.CustomerSearchHit
        let matchedOrderCode: String?
        let orderSummaryLine: String?
    }

    let context: CallLoggerLaunchContext
    let onSave: (LocalLoggedCall) -> Void
    @Environment(\.dismiss) private var dismiss

    @State private var searchText = ""
    @State private var suggestions: [SuggestionItem] = []
    @State private var searching = false
    @State private var hasSearched = false
    @State private var searchError: String? = nil
    @State private var selectedCustomer: API.CustomerSearchHit?
    @State private var channel = "Sim"
    /// S11.6: Không chọn sẵn kết quả cuộc gọi để tránh lưu nhầm — để trống tới khi người dùng chạm chọn.
    @State private var outcome: String? = nil
    @State private var note = ""
    @State private var hasCallback = false
    @State private var callbackTime = Date.now.addingTimeInterval(3600)
    @State private var searchTask: Task<Void, Never>?
    /// Q2 (17/12/2026): Mặc định mở bàn phím SỐ trước để nhân viên gõ nhanh 3–4 số SĐT, có nút đổi tức thì sang bàn phím CHỮ.
    @State private var useNumericKeyboard = true
    @State private var customerFieldFocused = false

    private static let outcomes: [(label: String, answered: Bool)] = [
        ("Nghe máy · Quan tâm", true),
        ("Nghe máy · Đã lên đơn", true),
        ("Hẹn gọi lại", true),
        ("Không nghe máy", false),
        ("Máy bận", false),
        ("Từ chối / Chưa cần", true),
    ]

    private static let quickTemplates = [
        "Khách dùng hợp, hẹn gần hết gọi lại",
        "Đã tư vấn combo mua lại, khách suy nghĩ",
        "Khách đang bận, hẹn chiều gọi lại",
        "Chăm sóc sau nhận hàng, khách hài lòng",
    ]

    private var canSave: Bool {
        selectedCustomer != nil && outcome != nil
    }

    private var bottomButtonTitle: String {
        guard let c = selectedCustomer else { return "Chọn khách hàng để lưu" }
        guard outcome != nil else { return "Chọn kết quả cuộc gọi" }
        return "Lưu cuộc gọi · \(c.name)"
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    customerPickerBlock
                    channelPickerBlock
                    outcomePickerBlock
                    if outcome == "Hẹn gọi lại" || hasCallback {
                        callbackPickerBlock
                    }
                    noteBlock
                }
                .padding(16)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Palette.bg)
            .navigationTitle("Ghi cuộc gọi CSKH")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Huỷ") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Lưu") { save() }
                        .fontWeight(.bold)
                        .disabled(!canSave)
                }
            }
            .safeAreaInset(edge: .bottom) {
                Button { save() } label: {
                    HStack(spacing: 8) {
                        Ico(canSave ? "checkmark.circle.fill" : "hand.tap.fill")
                        Text(bottomButtonTitle)
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(Color.white)
                    .frame(maxWidth: .infinity, minHeight: 50)
                    .background(canSave ? Palette.mtKpiGreen : Palette.muted.opacity(0.45), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
                .buttonStyle(.bam)
                .disabled(!canSave)
                .padding(16)
                .background(Palette.mtSurfaceCard)
            }
        }
        .tint(Palette.mtKpiGreen)
        .presentationDetents([.large])
        .presentationCornerRadius(24)
        .onAppear {
            if let prefill = context.prefill {
                selectedCustomer = prefill
            } else if !context.initialQuery.isEmpty {
                searchText = context.initialQuery
                triggerSearch(immediate: true)
            }
        }
        .task {
            // P6 + Q2: Mở hộp "Ghi cuộc gọi" lần đầu phải tự bật bàn phím SỐ ngay vào ô tìm khách.
            guard context.prefill == nil, selectedCustomer == nil, context.initialQuery.isEmpty, !context.dismissKeyboardOnOpen else { return }
            useNumericKeyboard = true
            try? await Task.sleep(for: .milliseconds(160))
            if selectedCustomer == nil { customerFieldFocused = true }
            try? await Task.sleep(for: .milliseconds(260))
            if selectedCustomer == nil && !customerFieldFocused { customerFieldFocused = true }
        }
        #if DEBUG
        .onChange(of: DebugTap.shared.tick) { _, _ in
            if DebugTap.shared.target == "type-call-q" {
                customerFieldFocused = false
                searchText = "090"
                triggerSearch(immediate: true)
            } else if DebugTap.shared.target == "toggle-call-kb" {
                useNumericKeyboard.toggle()
                customerFieldFocused = true
            }
        }
        #endif
    }

    private var customerPickerBlock: some View {
        let trimmed = searchText.trimmingCharacters(in: .whitespacesAndNewlines)

        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("1. KHÁCH HÀNG")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundStyle(Palette.muted)
                Spacer()
                Text("Tìm trên mọi POS được cấp")
                    .font(.system(size: 11, weight: .medium))
                    .foregroundStyle(Palette.mtKpiGreen)
            }

            if let c = selectedCustomer {
                HStack(spacing: 10) {
                    Avatar(name: c.name, size: 42, tint: Palette.cskh)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(c.name)
                            .font(.system(size: 15, weight: .bold))
                            .foregroundStyle(Palette.ink)
                            .fixedSize(horizontal: false, vertical: true)
                        Text("\(c.maskedPhone) · \(c.posName)" + (c.lastOrderId.map { " · đơn #\($0)" } ?? ""))
                            .font(.system(size: 12.5))
                            .foregroundStyle(Palette.muted)
                    }
                    Spacer(minLength: 6)
                    Button {
                        selectedCustomer = nil
                        customerFieldFocused = true
                    } label: {
                        Ico("xmark.circle.fill")
                            .font(.system(size: 22))
                            .foregroundStyle(Palette.muted)
                            .accessibilityLabel("Chọn lại khách hàng")
                    }
                    .buttonStyle(.bam)
                }
                .padding(12)
                .cardSurface(radius: 14)
            } else {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 8) {
                        Ico("magnifyingglass")
                            .foregroundStyle(customerFieldFocused ? Palette.mtKpiGreen : Palette.muted)
                        DualKeyboardCustomerSearchField(
                            text: $searchText,
                            isNumeric: $useNumericKeyboard,
                            isFocused: $customerFieldFocused,
                            placeholder: useNumericKeyboard ? "Gõ 3–4 số SĐT khách…" : "Gõ tên khách, mã đơn, mã vận đơn…",
                            onSubmit: { triggerSearch(immediate: true) }
                        )
                        .frame(minHeight: 24)
                        if searching {
                            ProgressView().controlSize(.small)
                        } else if !searchText.isEmpty {
                            Button {
                                searchText = ""
                                suggestions = []
                                hasSearched = false
                                searchError = nil
                            } label: {
                                Ico("xmark.circle.fill")
                                    .foregroundStyle(Palette.muted)
                            }
                            .buttonStyle(.bam)
                        }
                        // Q2 + Lần 6 #3: Nút đổi nhanh Bàn phím Số <-> Bàn phím Chữ, chỉ để một nhãn gọn (không ghép icon "Abc" với chữ "ABC").
                        Button {
                            useNumericKeyboard.toggle()
                            customerFieldFocused = true
                        } label: {
                            HStack(spacing: 4) {
                                Ico("keyboard")
                                    .font(.system(size: 11, weight: .semibold))
                                Text(useNumericKeyboard ? "Gõ chữ" : "Gõ số")
                                    .font(.system(size: 11.5, weight: .bold))
                            }
                            .foregroundStyle(Palette.mtKpiGreen)
                            .padding(.horizontal, 9)
                            .padding(.vertical, 5)
                            .background(Palette.mtRowStripe, in: Capsule())
                            .overlay {
                                Capsule().strokeBorder(Palette.mtKpiGreen.opacity(0.35), lineWidth: 1)
                            }
                        }
                        .buttonStyle(.bam)
                        .accessibilityLabel(useNumericKeyboard ? "Đổi sang bàn phím chữ" : "Đổi sang bàn phím số")
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 10)
                    .contentShape(.rect)
                    .onTapGesture { customerFieldFocused = true }

                    // 4 trạng thái rõ ràng của S8 + gợi ý chọn nhanh khi ô trống
                    if trimmed.isEmpty {
                        emptyFieldQuickPickList
                    } else if trimmed.count < 3 {
                        HStack(spacing: 6) {
                            Ico("keyboard")
                                .font(.system(size: 12))
                            Text("Gõ từ 3 ký tự (3 số đầu, 4 số cuối, tên khách hoặc mã đơn) để hiện gợi ý ngay.")
                                .font(.system(size: 12))
                        }
                        .foregroundStyle(Palette.muted)
                        .padding(.horizontal, 12)
                        .padding(.bottom, 11)
                    } else if let err = searchError {
                        VStack(alignment: .leading, spacing: 8) {
                            HStack(spacing: 8) {
                                Ico("wifi.exclamationmark")
                                    .foregroundStyle(Palette.bad)
                                Text(err)
                                    .font(.system(size: 13, weight: .medium))
                                    .foregroundStyle(Palette.ink)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                            Button {
                                triggerSearch(immediate: true)
                            } label: {
                                Label("Thử lại", so: "arrow.clockwise")
                                    .font(.system(size: 12.5, weight: .bold))
                                    .foregroundStyle(Color.white)
                                    .padding(.horizontal, 12)
                                    .padding(.vertical, 6)
                                    .background(Palette.mtKpiGreen, in: Capsule())
                            }
                            .buttonStyle(.bam)
                        }
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .overlay(alignment: .top) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }
                    } else if !suggestions.isEmpty {
                        ForEach(Array(suggestions.prefix(8).enumerated()), id: \.element.id) { idx, item in
                            suggestionRow(item, index: idx)
                        }
                    } else if hasSearched && !searching {
                        VStack(alignment: .leading, spacing: 4) {
                            HStack(spacing: 6) {
                                Ico("magnifyingglass.circle")
                                    .foregroundStyle(Palette.warn)
                                Text("Không thấy khách nào khớp")
                                    .font(.system(size: 13.5, weight: .bold))
                                    .foregroundStyle(Palette.ink)
                            }
                            Text("Thử gõ thêm số điện thoại (3 số đầu / 4 số cuối), tên khách có dấu hoặc mã đơn hàng.")
                                .font(.system(size: 12))
                                .foregroundStyle(Palette.muted)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .overlay(alignment: .top) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                .cardSurface(radius: 14)
                .onChange(of: searchText) { _, _ in
                    triggerSearch(immediate: false)
                }
            }
        }
    }

    @ViewBuilder private var emptyFieldQuickPickList: some View {
        let callbacks = Array(context.callbacksToday.prefix(3))
        let recents = Array(context.recentCustomers.prefix(3))
        if !callbacks.isEmpty || !recents.isEmpty {
            VStack(alignment: .leading, spacing: 0) {
                if !callbacks.isEmpty {
                    Text("Hẹn gọi lại hôm nay")
                        .coChu(15, .bold)
                        .foregroundStyle(Palette.ink)
                        .padding(.horizontal, 12)
                        .padding(.top, 9)
                        .padding(.bottom, 5)
                        .overlay(alignment: .top) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

                    ForEach(Array(callbacks.enumerated()), id: \.element.id) { idx, cb in
                        Button {
                            selectCustomer(API.CustomerSearchHit(
                                ref: cb.customerRef ?? "cb:\(cb.id)",
                                posId: cb.posId,
                                posName: cb.posName,
                                name: cb.customerName,
                                maskedPhone: cb.maskedPhone,
                                assignedName: nil,
                                orderCount: 1,
                                totalNet: 0,
                                lastOrderId: nil,
                                lastOrderAt: nil
                            ))
                        } label: {
                            HStack(spacing: 8) {
                                Text(cb.callbackAt.count > 8 ? Fmt.time(cb.callbackAt) : cb.callbackAt)
                                    .font(.system(size: 11, weight: .bold, design: .monospaced))
                                    .foregroundStyle(Palette.mtWarningInk)
                                    .padding(.horizontal, 6)
                                    .padding(.vertical, 2)
                                    .background(Palette.mtWarningBg, in: Capsule())
                                VStack(alignment: .leading, spacing: 1.5) {
                                    Text(cb.customerName)
                                        .font(.system(size: 13.5, weight: .semibold))
                                        .foregroundStyle(Palette.ink)
                                    Text("\(cb.maskedPhone) · \(cb.posName)")
                                        .font(.system(size: 11.5))
                                        .foregroundStyle(Palette.muted)
                                }
                                Spacer()
                                Ico("plus.circle.fill")
                                    .foregroundStyle(Palette.mtKpiGreen)
                            }
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.bam)
                        .mtGreenRow(index: idx, showTop: true, showBottom: false)
                    }
                }

                if !recents.isEmpty {
                    Text("Khách vừa gọi gần đây")
                        .coChu(15, .bold)
                        .foregroundStyle(Palette.ink)
                        .padding(.horizontal, 12)
                        .padding(.top, 9)
                        .padding(.bottom, 5)
                        .overlay(alignment: .top) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

                    ForEach(Array(recents.enumerated()), id: \.element.id) { idx, c in
                        Button {
                            selectCustomer(c)
                        } label: {
                            HStack(spacing: 8) {
                                VStack(alignment: .leading, spacing: 1.5) {
                                    Text(c.name)
                                        .font(.system(size: 13.5, weight: .semibold))
                                        .foregroundStyle(Palette.ink)
                                    let recentOrderText: String = {
                                        if let lastNet = c.lastOrderNet, lastNet > 0 {
                                            if let lid = c.lastOrderId, !lid.isEmpty {
                                                return " · Đơn gần nhất #\(lid) (\(Fmt.shortVnd(lastNet)))"
                                            }
                                            return " · Đơn gần nhất \(Fmt.shortVnd(lastNet))"
                                        }
                                        if c.totalNet > 0 {
                                            return " · Đã mua \(Fmt.shortVnd(c.totalNet))"
                                        }
                                        return ""
                                    }()
                                    Text("\(c.maskedPhone) · \(c.posName)" + recentOrderText)
                                        .font(.system(size: 11.5))
                                        .foregroundStyle(Palette.muted)
                                }
                                Spacer()
                                Ico("plus.circle.fill")
                                    .foregroundStyle(Palette.mtKpiGreen)
                            }
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.bam)
                        .mtGreenRow(index: idx, showTop: true, showBottom: false)
                    }
                }
            }
        }
    }

    private func suggestionRow(_ item: SuggestionItem, index: Int) -> some View {
        let c = item.customer
        return Button {
            selectCustomer(c)
        } label: {
            HStack(alignment: .center, spacing: 10) {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 6) {
                        Text(c.name)
                            .font(.system(size: 14, weight: .bold))
                            .foregroundStyle(Palette.ink)
                            .fixedSize(horizontal: false, vertical: true)
                        if let matchedCode = item.matchedOrderCode {
                            Text("Khớp đơn #\(matchedCode)")
                                .font(.system(size: 10.5, weight: .bold, design: .rounded))
                                .foregroundStyle(Palette.mtKpiGreen)
                                .padding(.horizontal, 6)
                                .padding(.vertical, 2)
                                .background(Palette.mtBrandPrimary.opacity(0.12), in: Capsule())
                        }
                    }

                    Text("\(c.maskedPhone) · \(c.posName)")
                        .font(.system(size: 12, weight: .medium))
                        .monospacedDigit()
                        .foregroundStyle(Palette.muted)

                    if let orderLine = item.orderSummaryLine {
                        Text(orderLine)
                            .font(.system(size: 11.5))
                            .foregroundStyle(Palette.muted)
                            .lineLimit(1)
                    }
                }
                Spacer(minLength: 6)
                Ico("plus.circle.fill")
                    .font(.system(size: 18))
                    .foregroundStyle(Palette.mtKpiGreen)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 9)
            .contentShape(.rect)
        }
        .buttonStyle(.bam)
        .mtGreenRow(index: index, showTop: true, showBottom: false)
    }

    private func selectCustomer(_ customer: API.CustomerSearchHit) {
        selectedCustomer = customer
        customerFieldFocused = false
    }

    private func triggerSearch(immediate: Bool) {
        searchTask?.cancel()
        let trimmed = searchText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count >= 3 else {
            suggestions = []
            searching = false
            hasSearched = false
            searchError = nil
            return
        }
        searchError = nil
        searchTask = Task { @MainActor in
            if !immediate {
                try? await Task.sleep(for: .milliseconds(300))
            }
            guard !Task.isCancelled else { return }
            searching = true
            defer { if !Task.isCancelled { searching = false } }
            do {
                // P6: Tìm khách trên toàn bộ các POS tài khoản có quyền (không bó hẹp theo POS đang lọc trên tab CSKH).
                let res = try await API.findCustomerAndOrder(q: trimmed, posIds: [])
                guard !Task.isCancelled else { return }
                suggestions = Self.mergeSuggestions(res: res, query: trimmed)
                hasSearched = true
                searchError = nil
            } catch {
                guard !Task.isCancelled else { return }
                suggestions = []
                hasSearched = true
                searchError = LoadError.text(error) ?? "Không kết nối được máy chủ tìm khách. Vui lòng thử lại."
            }
        }
    }

    private static func mergeSuggestions(res: API.UnifiedFindResult, query: String) -> [SuggestionItem] {
        let qLower = query.trimmingCharacters(in: CharacterSet(charactersIn: "# ")).lowercased()
        var out: [SuggestionItem] = []
        var seen = Set<String>()

        // 1. Ưu tiên các dòng khớp theo mã đơn / mã vận đơn để nổi nhãn "Khớp đơn #..." ngay đầu danh sách
        for o in res.orders {
            let codeMatch = o.orderId.lowercased().contains(qLower)
                || (o.trackingCode?.lowercased().contains(qLower) == true)
            let custKey = "\(o.posId)|\(o.maskedPhone)|\(o.customerName ?? "")"
            if codeMatch, seen.insert(custKey).inserted {
                let matchedCust = res.customers.first {
                    $0.posId == o.posId && ($0.maskedPhone == o.maskedPhone || $0.lastOrderId == o.orderId)
                } ?? API.CustomerSearchHit(
                    ref: "order:\(o.id)",
                    posId: o.posId,
                    posName: o.posName,
                    name: o.customerName ?? "Khách đơn #\(o.orderId)",
                    maskedPhone: o.maskedPhone,
                    assignedName: o.sellerName,
                    orderCount: 1,
                    totalNet: o.net,
                    lastOrderId: o.orderId,
                    lastOrderAt: o.createdAt
                )
                let dayStr = o.createdAt.map { Fmt.day($0) } ?? "Gần đây"
                let line = "Đơn #\(o.orderId) · \(dayStr) · \(Fmt.shortVnd(o.net))"
                    + (o.trackingCode.map { " · MVĐ \($0)" } ?? "")
                out.append(SuggestionItem(
                    id: "ord-\(o.id)",
                    customer: matchedCust,
                    matchedOrderCode: o.orderId,
                    orderSummaryLine: line
                ))
            }
        }

        // 2. Nối tiếp danh sách khách khớp SĐT (3 số đầu, 4 số cuối) hoặc tên khách
        for c in res.customers {
            let custKey = "\(c.posId)|\(c.maskedPhone)|\(c.name)"
            guard seen.insert(custKey).inserted else { continue }
            let relatedOrder = res.orders.first {
                $0.posId == c.posId && ($0.orderId == c.lastOrderId || $0.maskedPhone == c.maskedPhone)
            }
            let orderLine: String? = {
                if let ro = relatedOrder {
                    let d = ro.createdAt.map { Fmt.day($0) } ?? ""
                    return "Đơn gần nhất: #\(ro.orderId)" + (d.isEmpty ? "" : " · \(d)") + " · \(Fmt.shortVnd(ro.net))"
                }
                if let lastId = c.lastOrderId, !lastId.isEmpty {
                    let d = c.lastOrderAt.map { Fmt.day($0) } ?? ""
                    let singleOrderNet = c.lastOrderNet ?? (c.orderCount <= 1 ? c.totalNet : 0)
                    return "Đơn gần nhất: #\(lastId)" + (d.isEmpty ? "" : " · \(d)") + (singleOrderNet > 0 ? " · \(Fmt.shortVnd(singleOrderNet))" : "")
                }
                if c.orderCount > 0 {
                    return "\(Fmt.int(c.orderCount)) đơn tạo" + (c.totalNet > 0 ? " · đã mua \(Fmt.shortVnd(c.totalNet))" : "")
                }
                return nil
            }()
            let matchedCode: String? = (c.lastOrderId?.lowercased().contains(qLower) == true) ? c.lastOrderId : nil
            out.append(SuggestionItem(
                id: "cust-\(c.ref)-\(c.posId)",
                customer: c,
                matchedOrderCode: matchedCode,
                orderSummaryLine: orderLine
            ))
        }

        // 3. Nếu API chỉ trả đơn mà chưa có dòng khách riêng
        for o in res.orders {
            let custKey = "\(o.posId)|\(o.maskedPhone)|\(o.customerName ?? "")"
            guard seen.insert(custKey).inserted else { continue }
            let synth = API.CustomerSearchHit(
                ref: "order:\(o.id)",
                posId: o.posId,
                posName: o.posName,
                name: o.customerName ?? "Khách đơn #\(o.orderId)",
                maskedPhone: o.maskedPhone,
                assignedName: o.sellerName,
                orderCount: 1,
                totalNet: o.net,
                lastOrderId: o.orderId,
                lastOrderAt: o.createdAt
            )
            let dayStr = o.createdAt.map { Fmt.day($0) } ?? ""
            out.append(SuggestionItem(
                id: "ord-rest-\(o.id)",
                customer: synth,
                matchedOrderCode: o.orderId,
                orderSummaryLine: "Đơn #\(o.orderId)" + (dayStr.isEmpty ? "" : " · \(dayStr)") + " · \(Fmt.shortVnd(o.net))"
            ))
        }

        return Array(out.prefix(8))
    }

    private var channelPickerBlock: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("2. KÊNH GỌI")
                .font(.system(size: 12, weight: .bold))
                .foregroundStyle(Palette.muted)
            MTSegmentedControl(selection: $channel, options: [("Sim", "Gọi Sim"), ("Zalo", "Gọi Zalo")])
        }
    }

    private var outcomePickerBlock: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("3. KẾT QUẢ CUỘC GỌI")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundStyle(Palette.muted)
                Spacer()
                if outcome == nil {
                    Text("Chạm chọn 1 kết quả")
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(Palette.mtWarningInk)
                }
            }

            LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                ForEach(Self.outcomes, id: \.label) { item in
                    let on = outcome == item.label
                    Button {
                        outcome = item.label
                        if item.label == "Hẹn gọi lại" { hasCallback = true }
                    } label: {
                        Text(item.label)
                            .font(.system(size: 13, weight: on ? .bold : .medium))
                            .foregroundStyle(on ? Color.white : Palette.ink)
                            .multilineTextAlignment(.center)
                            .frame(maxWidth: .infinity, minHeight: 42)
                            .padding(.horizontal, 8)
                            .background(on ? Palette.mtKpiGreen : Palette.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            .overlay {
                                if !on {
                                    RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Palette.mtRowDivider, lineWidth: 1)
                                }
                            }
                    }
                    .buttonStyle(.bam)
                }
            }
        }
    }

    private var callbackPickerBlock: some View {
        HStack {
            Label("Giờ hẹn gọi lại hôm nay", so: "clock.fill")
                .font(.system(size: 13.5, weight: .semibold))
                .foregroundStyle(Palette.ink)
            Spacer()
            DatePicker("", selection: $callbackTime, displayedComponents: .hourAndMinute)
                .labelsHidden()
        }
        .padding(12)
        .cardSurface(radius: 14)
    }

    private var noteBlock: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("4. GHI CHÚ NHANH")
                .font(.system(size: 12, weight: .bold))
                .foregroundStyle(Palette.muted)

            // S11.6: Xếp chip ghi chú nhanh bằng MTFlowLayout tự xuống dòng, không bao giờ bị cắt ở mép phải.
            MTFlowLayout(spacing: 8) {
                ForEach(Self.quickTemplates, id: \.self) { tpl in
                    let selected = note == tpl
                    Button {
                        note = tpl
                    } label: {
                        Text(tpl)
                            .font(.system(size: 12, weight: selected ? .bold : .medium))
                            .foregroundStyle(selected ? Color.white : Palette.ink)
                            .padding(.horizontal, 11)
                            .padding(.vertical, 7)
                            .background(selected ? Palette.mtBrandPrimary : Palette.card, in: .rect(cornerRadius: MT.rO, style: .continuous))
                            .overlay {
                                if !selected {
                                    RoundedRectangle(cornerRadius: MT.rO, style: .continuous).strokeBorder(Palette.vienO, lineWidth: 1.5)
                                }
                            }
                    }
                    .buttonStyle(.bam)
                }
            }

            TextField("Nhập nội dung trao đổi với khách…", text: $note, axis: .vertical)
                .lineLimit(2...4)
                .padding(12)
                .cardSurface(radius: 14)
        }
    }

    private func save() {
        guard let c = selectedCustomer, let selectedOutcome = outcome else { return }
        let isAns = Self.outcomes.first(where: { $0.label == selectedOutcome })?.answered ?? true
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = VNDate.tz
        let nowHour = cal.component(.hour, from: .now)
        let cbHHMM = (selectedOutcome == "Hẹn gọi lại" || hasCallback) ? Fmt.hm(callbackTime) : nil

        let entry = LocalLoggedCall(
            id: UUID().uuidString,
            customerRef: c.ref,
            posId: c.posId,
            posName: c.posName,
            customerName: c.name,
            maskedPhone: c.maskedPhone,
            channel: channel,
            outcome: selectedOutcome,
            answered: isAns,
            note: note.trimmingCharacters(in: .whitespacesAndNewlines),
            callbackHHMM: cbHHMM,
            createdAt: .now,
            hourVN: nowHour
        )
        onSave(entry)
        dismiss()
    }
}

/// Q2 (17/12/2026): Ô tìm khách trong "Ghi cuộc gọi" mở BÀN PHÍM SỐ (`.numberPad`) trước tiên ngay khi bung hộp,
/// kèm cả nút trên thanh phím (`inputAccessoryView`) lẫn nút cạnh ô tìm để đổi tức thì sang BÀN PHÍM CHỮ (`reloadInputViews()`) mà không rớt tiêu điểm.
private struct DualKeyboardCustomerSearchField: UIViewRepresentable {
    @Binding var text: String
    @Binding var isNumeric: Bool
    @Binding var isFocused: Bool
    let placeholder: String
    let onSubmit: () -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(parent: self)
    }

    func makeUIView(context: Context) -> UITextField {
        let tf = UITextField()
        tf.delegate = context.coordinator
        tf.font = UIFont.systemFont(ofSize: 15, weight: .medium)
        tf.textColor = UIColor(Palette.ink)
        tf.tintColor = UIColor(Palette.mtKpiGreen)
        tf.autocorrectionType = .no
        tf.autocapitalizationType = .none
        tf.spellCheckingType = .no
        tf.returnKeyType = .search
        tf.keyboardType = isNumeric ? .numberPad : .default
        tf.placeholder = placeholder
        tf.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        tf.addTarget(context.coordinator, action: #selector(Coordinator.textChanged(_:)), for: .editingChanged)
        tf.inputAccessoryView = context.coordinator.makeAccessoryBar()
        context.coordinator.textField = tf
        return tf
    }

    func updateUIView(_ uiView: UITextField, context: Context) {
        context.coordinator.parent = self
        if uiView.text != text {
            uiView.text = text
        }
        if uiView.placeholder != placeholder {
            uiView.placeholder = placeholder
        }
        let desiredType: UIKeyboardType = isNumeric ? .numberPad : .default
        if uiView.keyboardType != desiredType {
            uiView.keyboardType = desiredType
            context.coordinator.refreshToggleTitle(isNumeric: isNumeric)
            uiView.reloadInputViews()
        } else {
            context.coordinator.refreshToggleTitle(isNumeric: isNumeric)
        }
        if isFocused && !uiView.isFirstResponder && uiView.window != nil {
            DispatchQueue.main.async {
                if self.isFocused && !uiView.isFirstResponder {
                    uiView.becomeFirstResponder()
                }
            }
        } else if !isFocused && uiView.isFirstResponder {
            DispatchQueue.main.async {
                if !self.isFocused && uiView.isFirstResponder {
                    uiView.resignFirstResponder()
                }
            }
        }
    }

    final class Coordinator: NSObject, UITextFieldDelegate {
        var parent: DualKeyboardCustomerSearchField
        weak var textField: UITextField?
        private weak var toggleButton: UIButton?

        init(parent: DualKeyboardCustomerSearchField) {
            self.parent = parent
        }

        func makeAccessoryBar() -> UIView {
            let bar = UIView(frame: CGRect(x: 0, y: 0, width: 320, height: 44))
            bar.backgroundColor = UIColor.secondarySystemBackground

            let sep = UIView()
            sep.translatesAutoresizingMaskIntoConstraints = false
            sep.backgroundColor = UIColor.separator.withAlphaComponent(0.35)
            bar.addSubview(sep)

            var cfg = UIButton.Configuration.tinted()
            cfg.cornerStyle = .capsule
            cfg.baseForegroundColor = UIColor(Palette.mtKpiGreen)
            cfg.baseBackgroundColor = UIColor(Palette.mtKpiGreen)
            cfg.imagePadding = 6
            cfg.contentInsets = NSDirectionalEdgeInsets(top: 6, leading: 12, bottom: 6, trailing: 12)
            let toggle = UIButton(configuration: cfg)
            toggle.translatesAutoresizingMaskIntoConstraints = false
            toggle.addTarget(self, action: #selector(toggleKeyboardTapped), for: .touchUpInside)
            bar.addSubview(toggle)
            self.toggleButton = toggle
            refreshToggleTitle(isNumeric: parent.isNumeric)

            let done = UIButton(type: .system)
            done.translatesAutoresizingMaskIntoConstraints = false
            done.setTitle("Ẩn phím", for: .normal)
            done.titleLabel?.font = UIFont.systemFont(ofSize: 14, weight: .semibold)
            done.setTitleColor(UIColor(Palette.ink), for: .normal)
            done.addTarget(self, action: #selector(dismissKeyboardTapped), for: .touchUpInside)
            bar.addSubview(done)

            NSLayoutConstraint.activate([
                sep.topAnchor.constraint(equalTo: bar.topAnchor),
                sep.leadingAnchor.constraint(equalTo: bar.leadingAnchor),
                sep.trailingAnchor.constraint(equalTo: bar.trailingAnchor),
                sep.heightAnchor.constraint(equalToConstant: 0.5),
                toggle.leadingAnchor.constraint(equalTo: bar.leadingAnchor, constant: 12),
                toggle.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
                done.trailingAnchor.constraint(equalTo: bar.trailingAnchor, constant: -14),
                done.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            ])
            return bar
        }

        func refreshToggleTitle(isNumeric: Bool) {
            guard let btn = toggleButton else { return }
            var cfg = btn.configuration ?? .tinted()
            let title = isNumeric ? "Đổi sang gõ chữ / tên khách" : "Đổi sang bàn phím số"
            cfg.attributedTitle = AttributedString(
                title,
                attributes: AttributeContainer([.font: UIFont.systemFont(ofSize: 13, weight: .bold)])
            )
            cfg.image = UIImage(named: "so_keyboard")?.withRenderingMode(.alwaysTemplate)
            btn.configuration = cfg
        }

        @objc func textChanged(_ sender: UITextField) {
            let newVal = sender.text ?? ""
            if parent.text != newVal {
                parent.text = newVal
            }
        }

        @objc func toggleKeyboardTapped() {
            let nextNumeric = !parent.isNumeric
            parent.isNumeric = nextNumeric
            parent.isFocused = true
            if let tf = textField {
                tf.keyboardType = nextNumeric ? .numberPad : .default
                refreshToggleTitle(isNumeric: nextNumeric)
                tf.reloadInputViews()
            }
        }

        @objc func dismissKeyboardTapped() {
            parent.isFocused = false
            textField?.resignFirstResponder()
        }

        func textFieldDidBeginEditing(_ textField: UITextField) {
            if !parent.isFocused {
                DispatchQueue.main.async { self.parent.isFocused = true }
            }
        }

        func textFieldDidEndEditing(_ textField: UITextField) {
            if parent.isFocused {
                DispatchQueue.main.async { self.parent.isFocused = false }
            }
        }

        func textFieldShouldReturn(_ textField: UITextField) -> Bool {
            parent.onSubmit()
            return true
        }
    }
}

/// Bản 26 F5: một khối tải hỏng thì ghi rõ, không để số 0 hay trống như thật; bấm để tải lại.
struct KhoiChuaTai: View {
    let ten: String
    let thuLai: () async -> Void
    @State private var dang = false
    var body: some View {
        Button { Task { dang = true; await thuLai(); dang = false } } label: {
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(ten).mtFont(.cardHeader).foregroundStyle(Palette.ink)
                    Text("Chưa tải được, bấm để thử lại").mtFont(.body).foregroundStyle(Palette.muted)
                }
                Spacer(minLength: 6)
                if dang { ProgressView() } else { Ico("arrow.clockwise").foregroundStyle(Palette.accent) }
            }
            .padding(16).frame(maxWidth: .infinity, alignment: .leading)
            .background(Palette.card, in: .rect(cornerRadius: MT.rCard, style: .continuous))
            .contentShape(.rect)
        }
        .buttonStyle(MTPressStyle())
        .accessibilityLabel("\(ten): chưa tải được")
        .accessibilityHint("Bấm để thử lại")
    }
}
