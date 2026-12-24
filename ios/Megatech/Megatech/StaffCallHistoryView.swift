import SwiftUI

// MARK: - S7 (anh Vũ 16/12 20h54): Màn "Cuộc gọi của <mã NV>"
// Bấm "N cuộc gọi" / "N khách" ở danh sách nhân viên CSKH mở thẳng danh sách cuộc gọi của nhân viên đó,
// giữ nguyên kỳ & POS đang lọc; đầu màn ghi Tổng cuộc gọi và Số khách khác nhau khớp số vừa bấm;
// mỗi dòng có giờ, tên khách, SĐT che giữa, ghi chú, nhãn Sim/Zalo & kết quả; bấm dòng mở Chi tiết khách.

struct StaffCallHistoryQuery: Hashable {
    let authorId: String
    let authorName: String
    var start: String
    var end: String
    var posIds: [String]
    var expectedCalls: Int? = nil
    var expectedCustomers: Int? = nil
}

extension API {
    struct StaffCallS7Item: Decodable, Identifiable, Hashable {
        let id: String
        let source: String?
        let posId: String
        let posName: String
        let customerName: String
        let maskedPhone: String
        let phoneRef: String?
        let authorId: String?
        let authorName: String?
        let message: String
        let channel: String?
        let outcome: String?
        let createdAt: String

        init(
            id: String, source: String?, posId: String, posName: String, customerName: String,
            maskedPhone: String, phoneRef: String?, authorId: String?, authorName: String?,
            message: String, channel: String?, outcome: String?, createdAt: String
        ) {
            self.id = id; self.source = source; self.posId = posId; self.posName = posName
            self.customerName = customerName; self.maskedPhone = maskedPhone; self.phoneRef = phoneRef
            self.authorId = authorId; self.authorName = authorName; self.message = message
            self.channel = channel; self.outcome = outcome; self.createdAt = createdAt
        }

        private enum CodingKeys: String, CodingKey {
            case id, source, posId, posName, customerName, maskedPhone, phoneRef, customerRef, authorId, authorName, author, message, channel, outcome, createdAt
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            id = try c.decode(String.self, forKey: .id)
            source = try? c.decodeIfPresent(String.self, forKey: .source)
            posId = (try? c.decode(String.self, forKey: .posId)) ?? "sieu-vo-gao"
            posName = (try? c.decode(String.self, forKey: .posName)) ?? (PosBreakdown.names[posId] ?? posId)
            customerName = (try? c.decode(String.self, forKey: .customerName)) ?? "Khách hàng"
            maskedPhone = Fmt.maskedPhone((try? c.decode(String.self, forKey: .maskedPhone)) ?? "")
            phoneRef = (try? c.decodeIfPresent(String.self, forKey: .phoneRef))
                ?? (try? c.decodeIfPresent(String.self, forKey: .customerRef))
            authorId = try? c.decodeIfPresent(String.self, forKey: .authorId)
            authorName = (try? c.decodeIfPresent(String.self, forKey: .authorName))
                ?? (try? c.decodeIfPresent(String.self, forKey: .author))
            message = (try? c.decode(String.self, forKey: .message)) ?? ""
            channel = try? c.decodeIfPresent(String.self, forKey: .channel)
            outcome = try? c.decodeIfPresent(String.self, forKey: .outcome)
            createdAt = (try? c.decode(String.self, forKey: .createdAt)) ?? ""
        }
    }

    struct StaffCallsS7Summary: Decodable {
        let totalCalls: Int
        let uniqueCustomers: Int
    }

    struct StaffCallsS7Response: Decodable {
        let authorId: String
        let authorName: String?
        let summary: StaffCallsS7Summary
        let items: [StaffCallS7Item]
        /// Bản 25: mốc giờ web đã đếm tới (nguyên văn máy chủ). Thiếu hay hỏng thì không hiện.
        var duToi: CallDuToi? = nil

        init(authorId: String, authorName: String?, summary: StaffCallsS7Summary, items: [StaffCallS7Item], duToi: CallDuToi? = nil) {
            self.duToi = duToi
            self.authorId = authorId
            self.authorName = authorName
            self.summary = summary
            self.items = items
        }

        private enum CodingKeys: String, CodingKey {
            case authorId, authorName, summary, totalCalls, uniqueCustomers, items, duToi
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            authorId = (try? c.decode(String.self, forKey: .authorId)) ?? ""
            authorName = try? c.decodeIfPresent(String.self, forKey: .authorName)
            items = (try? c.decode([StaffCallS7Item].self, forKey: .items)) ?? []
            duToi = (try? c.decodeIfPresent(CallDuToi.self, forKey: .duToi)) ?? nil
            if let s = try? c.decode(StaffCallsS7Summary.self, forKey: .summary) {
                summary = s
            } else {
                let tc = (try? c.decode(Int.self, forKey: .totalCalls)) ?? items.count
                let uc = (try? c.decode(Int.self, forKey: .uniqueCustomers)) ?? Set(items.map { "\($0.posId)|\($0.phoneRef ?? $0.maskedPhone)" }).count
                summary = StaffCallsS7Summary(totalCalls: tc, uniqueCustomers: uc)
            }
        }
    }

    /// Bản dự phòng đọc từ `/api/reports/calls/history` khi web thật chưa lên route `/api/app/cuoc-goi-nv`,
    /// luôn ép che giữa SĐT trước khi đưa lên giao diện.
    private struct LegacyCallsHistoryResponse: Decodable {
        struct Row: Decodable {
            let id: String?
            let posId: String?
            let posName: String?
            let customerName: String?
            let name: String?
            let phone: String?
            let authorId: String?
            let authorName: String?
            let message: String?
            let note: String?
            let createdAt: String?
            let at: String?
        }
        let rows: [Row]?
        let items: [Row]?
        let total: Double?
        let uniqueCustomers: Double?
    }

    static func staffCallsS7(authorId: String, start: String, end: String, posIds: [String]) async throws -> StaffCallsS7Response {
        let posParam = posIds.map(encodeParam).joined(separator: ",")
        let path = "/api/app/cuoc-goi-nv?authorId=\(encodeParam(authorId))&start=\(encodeParam(start))&end=\(encodeParam(end))&posIds=\(posParam)"
        do {
            return try await request(path, hasFallback: true)
        } catch where isEndpointUnavailable(error) {
            let legacyPath = "/api/reports/calls/history?authorId=\(encodeParam(authorId))&start=\(encodeParam(start))&end=\(encodeParam(end))&posIds=\(posParam)&limit=200"
            let legacy: LegacyCallsHistoryResponse = try await request(legacyPath)
            let rawRows = legacy.rows ?? legacy.items ?? []
            let fallbackPosNames: [String: String] = [
                "sieu-vo-gao": "Siêu Vô Gạo",
                "mgt-apex": "MGT APEX",
                "thuy-san": "Thủy sản Megatech",
                "bio-nano": "Bio Nano",
                "megaroot": "Megaroot",
                "oxytetra": "Oxytetra"
            ]
            var seenPhones = Set<String>()
            let mapped: [StaffCallS7Item] = rawRows.enumerated().map { idx, r in
                let pId = r.posId ?? posIds.first ?? "sieu-vo-gao"
                let pName = r.posName ?? fallbackPosNames[pId] ?? pId
                let masked = Fmt.maskedPhone(r.phone)
                let customerKey = "\(pId)|\(masked.isEmpty ? (r.customerName ?? r.name ?? "\(idx)") : masked)"
                seenPhones.insert(customerKey)
                return StaffCallS7Item(
                    id: r.id ?? "legacy-\(idx)",
                    source: "pancake_note",
                    posId: pId,
                    posName: pName,
                    customerName: r.customerName ?? r.name ?? "Khách hàng",
                    maskedPhone: masked.isEmpty ? "—" : masked,
                    phoneRef: nil,
                    authorId: r.authorId ?? authorId,
                    authorName: r.authorName,
                    message: r.message ?? r.note ?? "",
                    channel: nil,
                    outcome: nil,
                    createdAt: r.createdAt ?? r.at ?? start
                )
            }
            return StaffCallsS7Response(
                authorId: authorId,
                authorName: mapped.first?.authorName,
                summary: StaffCallsS7Summary(
                    totalCalls: legacy.total.map(Int.init) ?? mapped.count,
                    uniqueCustomers: legacy.uniqueCustomers.map(Int.init) ?? seenPhones.count
                ),
                items: mapped
            )
        }
    }
}

// MARK: - D1 (17/12/2026): Nguồn gộp & đếm cuộc gọi CSKH thống nhất giữa Tab CSKH, Chi tiết Cuộc gọi và Cuộc gọi của NV

enum LocalCallLedger {
    static let localDeviceAuthorId = "__local_device_calls__"

    /// Nhận diện dòng cuộc gọi của tài khoản chủ hệ thống để không tính vào "N người gọi" hay nhân sự CSKH.
    /// Build 21 S3: chỉ theo quyền của tài khoản (role "owner" của người đang xem) và đúng tài khoản đó (mã người dùng hoặc tên hiển thị),
    /// không so mã nhân viên hay mã tài khoản viết cứng trong code.
    static func isOwnerAccount(authorId: String?, name: String?, me: API.Me?) -> Bool {
        guard let me, me.role.lowercased() == "owner" else { return false }
        if let aid = authorId?.trimmingCharacters(in: .whitespacesAndNewlines), !aid.isEmpty, aid == me.userId { return true }
        if !me.displayName.isEmpty, let n = name, n.contains(me.displayName) { return true }
        return false
    }

    static func activeCallerCount(in staffRows: [API.CallStaff], me: API.Me?) -> Int {
        let meIsOwner = isOwnerAccount(authorId: me?.userId, name: me?.displayName, me: me)
        return staffRows.filter { s in
            guard s.callCount > 0 else { return false }
            if s.authorId == localDeviceAuthorId && meIsOwner { return false }
            if isOwnerAccount(authorId: s.authorId, name: s.name, me: me) { return false }
            return true
        }.count
    }

    static func canonicalRef(_ ref: String?) -> String {
        guard let raw = ref?.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty else { return "" }
        if raw == "ref_demo_svg_01" { return "ref_demo_01" }
        return raw
    }

    static func outcomeCode(for label: String) -> String {
        let low = label.lowercased()
        if low.contains("máy bận") { return "may_ban" }
        if low.contains("không nghe") { return "khong_nghe" }
        if low.contains("thuê bao") { return "thue_bao" }
        if low.contains("sai số") { return "sai_so" }
        if low.contains("hẹn gọi lại") { return "hen_goi_lai" }
        if low.contains("từ chối") { return "tu_choi" }
        if low.contains("chốt đơn") || low.contains("lên đơn") { return "chot_don" }
        return "nghe"
    }

    static func isoTimestampVN(_ d: Date) -> String {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = VNDate.tz
        let c = cal.dateComponents([.year, .month, .day, .hour, .minute, .second], from: d)
        return String(format: "%04d-%02d-%02dT%02d:%02d:%02d+07:00", c.year ?? 2026, c.month ?? 12, c.day ?? 17, c.hour ?? 9, c.minute ?? 0, c.second ?? 0)
    }

    static func matchesCustomer(
        _ call: LocalLoggedCall,
        customerRef: String?,
        posId: String?,
        maskedPhone: String?
    ) -> Bool {
        let cRef = canonicalRef(call.customerRef)
        let targetRef = canonicalRef(customerRef)
        if !cRef.isEmpty && !targetRef.isEmpty && cRef == targetRef {
            return true
        }
        let targetPos = (posId ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if !targetPos.isEmpty && !call.posId.isEmpty && call.posId != targetPos {
            return false
        }
        let cPhone = Fmt.maskedPhone(call.maskedPhone)
        let tPhone = Fmt.maskedPhone(maskedPhone)
        if !cPhone.isEmpty && !tPhone.isEmpty && cPhone != "—" && cPhone == tPhone {
            return true
        }
        return false
    }

    /// Lần 6 #1: Gộp ngay các cuộc gọi vừa ghi trên máy (`LocalLoggedCall`) vào đầu danh sách Nhật ký cuộc gọi ở Hồ sơ khách và Chi tiết đơn.
    static func mergedCustomerCallLogs(
        serverCalls: [API.OrderCallLog]?,
        customerRef: String?,
        posId: String?,
        maskedPhone: String?,
        source: [LocalLoggedCall]? = nil
    ) -> [API.OrderCallLog] {
        let matched = (source ?? CallDraftStore.load())
            .filter { matchesCustomer($0, customerRef: customerRef, posId: posId, maskedPhone: maskedPhone) }
            .sorted { $0.createdAt > $1.createdAt }
        let base = serverCalls ?? []
        guard !matched.isEmpty else { return base }
        var seenIds = Set<String>()
        var combined: [API.OrderCallLog] = []
        for c in matched where seenIds.insert(c.id).inserted {
            let cleanNote = c.note.trimmingCharacters(in: .whitespacesAndNewlines)
            combined.append(API.OrderCallLog(
                id: c.id,
                user_id: c.authorName,
                outcome: outcomeCode(for: c.outcome),
                kenh: c.channel.lowercased() == "zalo" ? "zalo" : "sim",
                content: cleanNote.isEmpty ? c.outcome : cleanNote,
                created_at: isoTimestampVN(c.createdAt)
            ))
        }
        for b in base where seenIds.insert(b.id).inserted {
            combined.append(b)
        }
        return combined.sorted { $0.created_at > $1.created_at }
    }

    static func localCallNotes(
        customerRef: String?,
        posId: String?,
        maskedPhone: String?,
        source: [LocalLoggedCall]? = nil
    ) -> [String] {
        let matched = (source ?? CallDraftStore.load())
            .filter { matchesCustomer($0, customerRef: customerRef, posId: posId, maskedPhone: maskedPhone) }
            .sorted { $0.createdAt > $1.createdAt }
        return matched.map { c in
            let cleanNote = c.note.trimmingCharacters(in: .whitespacesAndNewlines)
            let body = cleanNote.isEmpty ? c.outcome : "\(c.outcome) — \(cleanNote)"
            return "[\(c.channel)] \(body)"
        }
    }

    /// Lần 6 #7: Tính số ngày chưa chăm từ cuộc gọi vừa ghi trên máy (nếu có cuộc hôm nay -> 0 ngày).
    static func daysSinceLatestLocalCall(
        customerRef: String?,
        posId: String?,
        maskedPhone: String?,
        source: [LocalLoggedCall]? = nil
    ) -> Double? {
        let matched = (source ?? CallDraftStore.load())
            .filter { matchesCustomer($0, customerRef: customerRef, posId: posId, maskedPhone: maskedPhone) }
            .sorted { $0.createdAt > $1.createdAt }
        guard let latest = matched.first else { return nil }
        let latestDay = VNDate.string(latest.createdAt)
        let today = VNDate.string(.now)
        guard let d1 = VNDate.date(latestDay), let d2 = VNDate.date(today) else { return 0 }
        return Double(max(0, Int((d2.timeIntervalSince(d1) / 86400).rounded())))
    }

    static func calls(in start: String, end: String, posIds: [String], source: [LocalLoggedCall]? = nil) -> [LocalLoggedCall] {
        let list = source ?? CallDraftStore.load()
        return list.filter { c in
            if !posIds.isEmpty && !posIds.contains(c.posId) { return false }
            let day = VNDate.string(c.createdAt)
            if !start.isEmpty && day < start { return false }
            if !end.isEmpty && day > end { return false }
            return true
        }
    }

    static func resolvedStaffId(for call: LocalLoggedCall, staff: [API.CallStaff], me: API.Me?) -> String {
        if let aid = call.authorId, staff.contains(where: { $0.authorId == aid }) {
            return aid
        }
        if let me {
            if staff.contains(where: { $0.authorId == me.userId }) {
                return me.userId
            }
            let myCode = Fmt.cleanPerson(me.displayName).code?.uppercased()
            if let myCode, !myCode.isEmpty,
               let hit = staff.first(where: { Fmt.cleanPerson($0.name).code?.uppercased() == myCode }) {
                return hit.authorId
            }
        }
        return localDeviceAuthorId
    }

    /// Gộp các cuộc gọi vừa ghi trên máy vào đúng dòng nhân viên (hoặc dòng ghi trên máy) để Tab CSKH và Màn Chi tiết cuộc gọi luôn khớp 100%, đồng thời loại bỏ tài khoản chủ hệ thống (theo quyền, S3) khỏi danh sách người gọi CSKH (#2) và giữ đủ 2 số Nghe / K.Nghe (#8).
    static func mergedStaff(serverStaff: [API.CallStaff], localCalls: [LocalLoggedCall], me: API.Me?) -> [API.CallStaff] {
        let filteredServer = serverStaff.filter { !isOwnerAccount(authorId: $0.authorId, name: $0.name, me: me) }
        guard !localCalls.isEmpty else { return filteredServer }
        var grouped: [String: [LocalLoggedCall]] = [:]
        for c in localCalls {
            let sid = resolvedStaffId(for: c, staff: filteredServer, me: me)
            grouped[sid, default: []].append(c)
        }
        let serverHasChannels = filteredServer.contains(where: \.hasChannelCounts)
        var out: [API.CallStaff] = filteredServer.map { s in
            guard let mine = grouped.removeValue(forKey: s.authorId), !mine.isEmpty else { return s }
            let addCalls = Double(mine.count)
            let addAns = Double(mine.filter(\.answered).count)
            let addUnans = addCalls - addAns
            let addZalo = Double(mine.filter { $0.channel.lowercased() == "zalo" }.count)
            let addSim = addCalls - addZalo
            let addCusts = Double(Set(mine.map { "\($0.posId)|\($0.customerRef.isEmpty ? $0.maskedPhone : $0.customerRef)" }).count)
            var updatedByDay = s.byDay ?? [:]
            for c in mine {
                let d = VNDate.string(c.createdAt)
                let prev = updatedByDay[d]
                let prevCalls = prev?.callCount ?? 0
                let prevAns = prev?.goiDuoc ?? max(0, prevCalls - (prev?.khongNgheMay ?? 0))
                let prevUnans = prev?.khongNgheMay ?? max(0, prevCalls - prevAns)
                let isZalo = c.channel.lowercased() == "zalo"
                let nextSim: Double? = s.hasChannelCounts ? ((prev?.sim ?? 0) + (isZalo ? 0 : 1)) : nil
                let nextZalo: Double? = s.hasChannelCounts ? ((prev?.zalo ?? 0) + (isZalo ? 1 : 0)) : nil
                updatedByDay[d] = API.CallDay(
                    notes: (prev?.notes ?? 0) + 1,
                    customers: (prev?.customers ?? 0) + 1,
                    orders: prev?.orders ?? 0,
                    net: prev?.net ?? 0,
                    cuoc: prevCalls + 1,
                    goiDuoc: prevAns + (c.answered ? 1 : 0),
                    khongNgheMay: prevUnans + (c.answered ? 0 : 1),
                    sim: nextSim,
                    zalo: nextZalo
                )
            }
            var gop = API.CallStaff(
                authorId: s.authorId,
                name: s.name,
                department: s.department,
                assigned: s.assigned,
                notes: s.notes + addCalls,
                customers: s.customers + addCusts,
                orders: s.orders,
                net: s.net,
                activeDays: max(1, s.activeDays),
                byDay: updatedByDay,
                cuoc: s.callCount + addCalls,
                goiDuoc: s.answeredCount + addAns,
                khongNgheMay: s.unansweredCount + addUnans,
                sim: s.hasChannelCounts ? (s.simCount + addSim) : nil,
                zalo: s.hasChannelCounts ? (s.zaloCount + addZalo) : nil
            )
            gop.duToiNhan = s.duToiNhan
            return gop
        }
        if let deviceOnly = grouped[localDeviceAuthorId], !deviceOnly.isEmpty {
            let uniqueCusts = Double(Set(deviceOnly.map { "\($0.posId)|\($0.customerRef.isEmpty ? $0.maskedPhone : $0.customerRef)" }).count)
            let devAns = Double(deviceOnly.filter(\.answered).count)
            let devUnans = Double(deviceOnly.count) - devAns
            let devZalo = Double(deviceOnly.filter { $0.channel.lowercased() == "zalo" }.count)
            let devSim = Double(deviceOnly.count) - devZalo
            let includeDeviceChannels = filteredServer.isEmpty || serverHasChannels
            let days = Set(deviceOnly.map { VNDate.string($0.createdAt) })
            var byDay: [String: API.CallDay] = [:]
            for d in days {
                let dc = deviceOnly.filter { VNDate.string($0.createdAt) == d }
                let dcAns = Double(dc.filter(\.answered).count)
                let dcZalo = Double(dc.filter { $0.channel.lowercased() == "zalo" }.count)
                let dcSim = Double(dc.count) - dcZalo
                let dcCust = Double(Set(dc.map { "\($0.posId)|\($0.customerRef.isEmpty ? $0.maskedPhone : $0.customerRef)" }).count)
                byDay[d] = API.CallDay(
                    notes: Double(dc.count),
                    customers: dcCust,
                    orders: 0,
                    net: 0,
                    cuoc: Double(dc.count),
                    goiDuoc: dcAns,
                    khongNgheMay: Double(dc.count) - dcAns,
                    sim: includeDeviceChannels ? dcSim : nil,
                    zalo: includeDeviceChannels ? dcZalo : nil
                )
            }
            let meIsOwner = isOwnerAccount(authorId: me?.userId, name: me?.displayName, me: me)
            let deviceLabel: String
            if meIsOwner {
                deviceLabel = "Ghi bổ sung trên máy"
            } else if let dn = me?.displayName, !dn.isEmpty {
                deviceLabel = "\(dn) (ghi trên máy)"
            } else {
                deviceLabel = "Ghi bổ sung trên máy"
            }
            out.append(API.CallStaff(
                authorId: localDeviceAuthorId,
                name: deviceLabel,
                department: meIsOwner ? nil : "CSKH",
                assigned: 0,
                notes: Double(deviceOnly.count),
                customers: uniqueCusts,
                orders: 0,
                net: 0,
                activeDays: Double(max(1, days.count)),
                byDay: byDay,
                cuoc: Double(deviceOnly.count),
                goiDuoc: devAns,
                khongNgheMay: devUnans,
                sim: includeDeviceChannels ? devSim : nil,
                zalo: includeDeviceChannels ? devZalo : nil
            ))
        }
        return out
    }

    static func s7Items(from calls: [LocalLoggedCall], authorId: String, authorName: String?) -> [API.StaffCallS7Item] {
        return calls.sorted { $0.createdAt > $1.createdAt }.map { c in
            let code = outcomeCode(for: c.outcome)
            return API.StaffCallS7Item(
                id: c.id,
                source: "device_local",
                posId: c.posId,
                posName: c.posName,
                customerName: c.customerName,
                maskedPhone: c.maskedPhone,
                phoneRef: c.customerRef.isEmpty ? nil : c.customerRef,
                authorId: authorId,
                authorName: authorName,
                message: c.note.isEmpty ? c.outcome : c.note,
                channel: c.channel.lowercased(),
                outcome: code,
                createdAt: Fmt.isoString(c.createdAt)
            )
        }
    }
}

struct StaffCallHistoryView: View {
    @Environment(AuthModel.self) private var auth
    @Environment(AppNav.self) private var nav: AppNav?
    let query: StaffCallHistoryQuery

    @State private var data: API.StaffCallsS7Response?
    @State private var loading = false
    @State private var error: String?
    @State private var forbidden = false

    private var activePosIds: [String] {
        if let p = nav?.pos {
            return p.isEmpty ? [] : [p]
        }
        return query.posIds
    }

    private var parsedPerson: (code: String?, name: String) {
        Fmt.cleanPerson(data?.authorName ?? query.authorName)
    }

    private var screenTitle: String {
        if let code = parsedPerson.code {
            return "Cuộc gọi của \(code)"
        }
        return "Cuộc gọi của \(parsedPerson.name)"
    }

    private var scopeSubtitle: String {
        let dateText = query.start == query.end
            ? Fmt.day(query.start)
            : "\(Fmt.day(query.start)) – \(Fmt.day(query.end))"
        let posText = activePosIds.isEmpty
            ? "Mọi POS"
            : activePosIds.map { PosBreakdown.names[$0] ?? $0 }.joined(separator: ", ")
        return "\(dateText) · \(posText)"
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: MT.cardGap) {
                ChildHeader(title: screenTitle, parent: "CSKH", eye: false)
                summaryHeaderCard

                if forbidden {
                    Panel {
                        HStack(spacing: 10) {
                            Ico("lock.shield.fill")
                                .font(.title3)
                                .foregroundStyle(Palette.warn)
                            VStack(alignment: .leading, spacing: 4) {
                                // Bản 25: máy chủ gửi kèm error thì hiện nguyên văn câu đó, không thêm câu nào khác.
                                Text(error ?? "Không có quyền xem lịch sử cuộc gọi này")
                                    .mtFont(.cardHeader)
                                    .foregroundStyle(Palette.ink)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    }
                } else if let error, data == nil {
                    StateView(error: error) { await load() }
                } else if loading && data == nil {
                    Skeleton(height: 90)
                    Skeleton(height: 220)
                } else if let d = data {
                    if d.items.isEmpty {
                        StateView(empty: "Chưa có cuộc gọi / ghi chú khách nào của nhân viên này trong kỳ & POS đang lọc.", compact: true)
                    } else {
                        callListCard(d.items)
                    }
                    Text("Nguồn số: ghi chú chăm sóc trên hồ sơ khách Pancake + nhật ký cuộc gọi ghi từ điện thoại (có nhãn Sim / Zalo). Chạm một dòng để mở Chi tiết khách.")
                        .mtFont(.caption)
                        .foregroundStyle(Palette.muted)
                        .fixedSize(horizontal: false, vertical: true)
                        .chuTrenNen()
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 10)
            .padding(.bottom, 24)
        }
        .background(NenTren())
        .navigationTitle(screenTitle)
        .navigationBarTitleDisplayMode(.inline)
        .brandNav()
        .childChrome()
        .refreshable { await load() }
        .task(id: "\(query.authorId)|\(query.start)|\(query.end)|\(activePosIds.joined(separator: ","))") {
            await load()
        }
    }

    private var summaryHeaderCard: some View {
        let totalCalls = data?.summary.totalCalls ?? query.expectedCalls ?? 0
        let uniqueCust = data?.summary.uniqueCustomers ?? query.expectedCustomers ?? 0

        return VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                Avatar(name: query.authorName, size: 42, tint: Palette.cskh)
                VStack(alignment: .leading, spacing: 2) {
                    MTPersonNameCell(rawName: data?.authorName ?? query.authorName, fontSize: 15.5)
                    Text(scopeSubtitle)
                        .font(.system(size: 12, weight: .medium))
                        .foregroundStyle(Palette.muted)
                        .fixedSize(horizontal: false, vertical: true)
                    if let moc = data?.duToi { MocGioDem(moc: moc) }
                }
            }

            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 3) {
                    Text("Tổng cuộc gọi")
                        .font(.system(size: 12.5, weight: .semibold))
                        .foregroundStyle(Color(hex: 0x166534))
                    Text("\(Fmt.int(Double(totalCalls))) cuộc gọi")
                        .font(.system(size: 20, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Palette.mtKpiGreen)
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.mtBrandPrimary.opacity(0.10), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .strokeBorder(Palette.mtRowDivider, lineWidth: 1)
                }

                VStack(alignment: .leading, spacing: 3) {
                    Text("Khách khác nhau")
                        .font(.system(size: 12.5, weight: .semibold))
                        .foregroundStyle(Color(hex: 0x075985))
                    Text("\(Fmt.int(Double(uniqueCust))) khách")
                        .font(.system(size: 20, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Color(hex: 0x0369A1))
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color(hex: 0x0284C7).opacity(0.10), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .strokeBorder(Color(hex: 0x0284C7).opacity(0.24), lineWidth: 1)
                }
            }
        }
        .padding(14)
        .cardSurface(radius: MT.rCard)
    }

    private func callListCard(_ items: [API.StaffCallS7Item]) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text("DANH SÁCH CUỘC GỌI (\(Fmt.int(Double(items.count))))")
                    .font(.system(size: 12, weight: .bold))
                    .tracking(0.4)
                    .foregroundStyle(Palette.muted)
                Spacer()
                Text("Chạm mở hồ sơ khách")
                    .font(.system(size: 11.5, weight: .medium))
                    .foregroundStyle(Palette.muted)
            }
            .padding(.horizontal, 14)
            .padding(.top, 13)
            .padding(.bottom, 10)
            .overlay(alignment: .bottom) {
                Rectangle().fill(Palette.mtRowDivider).frame(height: 1)
            }

            ForEach(Array(items.enumerated()), id: \.element.id) { idx, item in
                let dest: Route = {
                    if let ref = item.phoneRef, !ref.isEmpty {
                        return .customerRef(ref: ref, posId: item.posId, maskedPhone: item.maskedPhone, fromChat: false)
                    }
                    return .customer(posId: item.posId, phone: item.maskedPhone)
                }()

                NavigationLink(value: dest) {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(item.customerName)
                                .font(.system(size: 14.5, weight: .bold))
                                .foregroundStyle(Palette.ink)
                                .fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: 6)
                            Text(Fmt.dateTime(item.createdAt) != "—" ? Fmt.dateTime(item.createdAt) : Fmt.time(item.createdAt))
                                .font(.system(size: 11.5, weight: .semibold, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(Palette.muted)
                        }

                        let phoneLabel = Label(Fmt.maskedPhone(item.maskedPhone), so: "phone.fill")
                            .font(.system(size: 12, weight: .semibold, design: .rounded))
                            .monospacedDigit()
                            .lineLimit(1)
                            .fixedSize(horizontal: true, vertical: false)
                            .foregroundStyle(Palette.muted)
                        let channelTag: Tag = {
                            if let ch = item.channel, !ch.isEmpty {
                                return Tag(text: ch.lowercased() == "zalo" ? "Zalo" : "Sim", tone: ch.lowercased() == "zalo" ? .blue : .green)
                            }
                            return Tag(text: "Pancake", tone: .gray)
                        }()
                        let outcomeBadge = item.outcome.flatMap { out -> (text: String, tone: Tone)? in
                            guard !out.isEmpty else { return nil }
                            return resolvedCallOutcomeBadge(outcome: out, content: item.message)
                        }

                        // Lần 6 #9: Không bao giờ cho SĐT bị bẻ xuống dòng giữa số ("098•••551\n0"); nếu nhãn kết quả dài thì tự tách hàng thẻ gọn gàng.
                        ViewThatFits(in: .horizontal) {
                            HStack(spacing: 6) {
                                phoneLabel
                                Text("·").foregroundStyle(Palette.muted)
                                PosLabel(id: item.posId, name: item.posName)
                                Spacer(minLength: 4)
                                channelTag
                                if let outcomeBadge {
                                    Tag(text: outcomeBadge.text, tone: outcomeBadge.tone)
                                }
                            }
                            VStack(alignment: .leading, spacing: 5) {
                                HStack(spacing: 6) {
                                    phoneLabel
                                    Text("·").foregroundStyle(Palette.muted)
                                    PosLabel(id: item.posId, name: item.posName, allowWrap: true)
                                    Spacer(minLength: 0)
                                }
                                HStack(spacing: 6) {
                                    channelTag
                                    if let outcomeBadge {
                                        Tag(text: outcomeBadge.text, tone: outcomeBadge.tone)
                                    }
                                    Spacer(minLength: 0)
                                }
                            }
                        }

                        if !item.message.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                            Text(item.message)
                                .font(.system(size: 13, weight: .regular))
                                .foregroundStyle(Palette.ink)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 11)
                    .contentShape(.rect)
                }
                .buttonStyle(.bam)
                .mtGreenRow(index: idx, showTop: false, showBottom: idx < items.count - 1)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: MT.rCard, style: .continuous))
        .cardSurface(radius: MT.rCard)
    }

    @MainActor private func load() async {
        loading = true
        defer { loading = false }
        let localPeriodCalls = LocalCallLedger.calls(in: query.start, end: query.end, posIds: activePosIds)
        if query.authorId == LocalCallLedger.localDeviceAuthorId {
            let items = LocalCallLedger.s7Items(from: localPeriodCalls, authorId: query.authorId, authorName: query.authorName)
            let uc = Set(items.map { "\($0.posId)|\($0.phoneRef ?? $0.maskedPhone)" }).count
            data = API.StaffCallsS7Response(
                authorId: query.authorId,
                authorName: query.authorName,
                summary: API.StaffCallsS7Summary(totalCalls: items.count, uniqueCustomers: uc),
                items: items
            )
            error = nil
            forbidden = false
            return
        }
        do {
            let fetched = try await API.staffCallsS7(
                authorId: query.authorId,
                start: query.start,
                end: query.end,
                posIds: activePosIds
            )
            // D1: Gộp thêm các cuộc gọi trên máy thuộc chính nhân viên này trong kỳ để màn chi tiết luôn khớp 100% với Tab CSKH.
            let myCode = Fmt.cleanPerson(auth.me?.displayName ?? "").code?.uppercased()
            let targetCode = Fmt.cleanPerson(fetched.authorName ?? query.authorName).code?.uppercased()
            let mineLocal = localPeriodCalls.filter { c in
                if let aid = c.authorId, aid == query.authorId { return true }
                if auth.me?.userId == query.authorId { return true }
                if let myCode, !myCode.isEmpty, myCode == targetCode { return true }
                return false
            }
            if mineLocal.isEmpty {
                data = fetched
            } else {
                let extra = LocalCallLedger.s7Items(from: mineLocal, authorId: query.authorId, authorName: fetched.authorName ?? query.authorName)
                let combinedItems = extra + fetched.items
                let uc = Set(combinedItems.map { "\($0.posId)|\($0.phoneRef ?? $0.maskedPhone)" }).count
                data = API.StaffCallsS7Response(
                    authorId: fetched.authorId,
                    authorName: fetched.authorName ?? query.authorName,
                    summary: API.StaffCallsS7Summary(
                        totalCalls: fetched.summary.totalCalls + extra.count,
                        uniqueCustomers: max(fetched.summary.uniqueCustomers, uc)
                    ),
                    items: combinedItems,
                    duToi: fetched.duToi
                )
            }
            error = nil
            forbidden = false
        } catch let e as API.APIError where e.status == 403 {
            forbidden = true
            error = e.message
        } catch {
            self.error = LoadError.text(error) ?? "Không tải được danh sách cuộc gọi"
        }
    }
}
