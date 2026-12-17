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

        init(authorId: String, authorName: String?, summary: StaffCallsS7Summary, items: [StaffCallS7Item]) {
            self.authorId = authorId
            self.authorName = authorName
            self.summary = summary
            self.items = items
        }

        private enum CodingKeys: String, CodingKey {
            case authorId, authorName, summary, totalCalls, uniqueCustomers, items
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            authorId = (try? c.decode(String.self, forKey: .authorId)) ?? ""
            authorName = try? c.decodeIfPresent(String.self, forKey: .authorName)
            items = (try? c.decode([StaffCallS7Item].self, forKey: .items)) ?? []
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
            return try await request(path)
        } catch let err as APIError where err.status == 404 {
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
                    maskedPhone: masked.isEmpty ? "090•••0000" : masked,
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

    /// Gộp các cuộc gọi vừa ghi trên máy vào đúng dòng nhân viên (hoặc dòng ghi trên máy) để Tab CSKH và Màn Chi tiết cuộc gọi luôn khớp 100%.
    static func mergedStaff(serverStaff: [API.CallStaff], localCalls: [LocalLoggedCall], me: API.Me?) -> [API.CallStaff] {
        guard !localCalls.isEmpty else { return serverStaff }
        var grouped: [String: [LocalLoggedCall]] = [:]
        for c in localCalls {
            let sid = resolvedStaffId(for: c, staff: serverStaff, me: me)
            grouped[sid, default: []].append(c)
        }
        var out: [API.CallStaff] = serverStaff.map { s in
            guard let mine = grouped.removeValue(forKey: s.authorId), !mine.isEmpty else { return s }
            let addCalls = Double(mine.count)
            let addCusts = Double(Set(mine.map { "\($0.posId)|\($0.customerRef.isEmpty ? $0.maskedPhone : $0.customerRef)" }).count)
            var updatedByDay = s.byDay ?? [:]
            for c in mine {
                let d = VNDate.string(c.createdAt)
                let prev = updatedByDay[d]
                updatedByDay[d] = API.CallDay(
                    notes: (prev?.notes ?? 0) + 1,
                    customers: (prev?.customers ?? 0) + 1,
                    orders: prev?.orders ?? 0,
                    net: prev?.net ?? 0,
                    cuoc: (prev?.callCount ?? 0) + 1
                )
            }
            return API.CallStaff(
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
                cuoc: s.callCount + addCalls
            )
        }
        if let deviceOnly = grouped[localDeviceAuthorId], !deviceOnly.isEmpty {
            let uniqueCusts = Double(Set(deviceOnly.map { "\($0.posId)|\($0.customerRef.isEmpty ? $0.maskedPhone : $0.customerRef)" }).count)
            let days = Set(deviceOnly.map { VNDate.string($0.createdAt) })
            var byDay: [String: API.CallDay] = [:]
            for d in days {
                let dc = deviceOnly.filter { VNDate.string($0.createdAt) == d }
                let dcCust = Double(Set(dc.map { "\($0.posId)|\($0.customerRef.isEmpty ? $0.maskedPhone : $0.customerRef)" }).count)
                byDay[d] = API.CallDay(notes: Double(dc.count), customers: dcCust, orders: 0, net: 0, cuoc: Double(dc.count))
            }
            let meLabel = (me?.displayName.isEmpty == false)
                ? "\(me!.displayName) (ghi trên máy)"
                : "NV000 - Ghi trên máy này"
            out.append(API.CallStaff(
                authorId: localDeviceAuthorId,
                name: meLabel,
                department: "CSKH",
                assigned: 0,
                notes: Double(deviceOnly.count),
                customers: uniqueCusts,
                orders: 0,
                net: 0,
                activeDays: Double(max(1, days.count)),
                byDay: byDay,
                cuoc: Double(deviceOnly.count)
            ))
        }
        return out
    }

    static func s7Items(from calls: [LocalLoggedCall], authorId: String, authorName: String?) -> [API.StaffCallS7Item] {
        return calls.sorted { $0.createdAt > $1.createdAt }.map { c in
            let code: String = {
                let low = c.outcome.lowercased()
                if low.contains("máy bận") { return "may_ban" }
                if low.contains("không nghe") { return "khong_nghe" }
                if low.contains("thuê bao") { return "thue_bao" }
                if low.contains("sai số") { return "sai_so" }
                if low.contains("hẹn gọi lại") { return "hen_goi_lai" }
                if low.contains("từ chối") { return "tu_choi" }
                return "nghe"
            }()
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
                            Image(systemName: "lock.shield.fill")
                                .font(.title3)
                                .foregroundStyle(Palette.warn)
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Không có quyền xem lịch sử cuộc gọi này")
                                    .mtFont(.cardHeader)
                                    .foregroundStyle(Palette.ink)
                                Text(error ?? "Máy chủ giới hạn phạm vi xem theo cấp bậc (nhân viên xem của mình, mentor xem team, leader xem bộ phận, giám đốc theo POS).")
                                    .mtFont(.caption)
                                    .foregroundStyle(Palette.muted)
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
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 10)
            .padding(.bottom, 24)
        }
        .background(Palette.bg)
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
                }
            }

            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 3) {
                    Text("TỔNG CUỘC GỌI")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundStyle(Color(hex: 0x166534))
                    Text("\(Fmt.int(Double(totalCalls))) cuộc gọi")
                        .font(.system(size: 20, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Palette.mtKpiGreen)
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.mtBrandPrimary.opacity(0.10), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(Palette.mtRowDivider, lineWidth: 1)
                }

                VStack(alignment: .leading, spacing: 3) {
                    Text("KHÁCH KHÁC NHAU")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundStyle(Color(hex: 0x075985))
                    Text("\(Fmt.int(Double(uniqueCust))) khách")
                        .font(.system(size: 20, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Color(hex: 0x0369A1))
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color(hex: 0x0284C7).opacity(0.10), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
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

                        HStack(spacing: 6) {
                            Label(Fmt.maskedPhone(item.maskedPhone), systemImage: "phone.fill")
                                .font(.system(size: 12, weight: .semibold, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(Palette.muted)
                            Text("·").foregroundStyle(Palette.muted)
                            PosLabel(id: item.posId, name: item.posName)

                            Spacer(minLength: 4)

                            if let ch = item.channel, !ch.isEmpty {
                                Tag(text: ch.lowercased() == "zalo" ? "Zalo" : "Sim", tone: ch.lowercased() == "zalo" ? .blue : .green)
                            } else {
                                Tag(text: "Pancake", tone: .gray)
                            }
                            if let out = item.outcome, !out.isEmpty {
                                let mapped = resolvedCallOutcomeBadge(outcome: out, content: item.message)
                                Tag(text: mapped.text, tone: mapped.tone)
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
                .buttonStyle(.plain)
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
                    items: combinedItems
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
