import SwiftUI

// MARK: - Thẻ Khách (Z15), Thẻ Đơn (E2.1), Bảng Chọn Tìm Khách/Đơn Thống Nhất (E3.4) & Gửi Đơn Vào Chat (E2.6)

/// Kiểm tra chuỗi ghi chú có chứa số điện thoại thô 10–11 chữ số hay không (chặn lộ SĐT trên máy chủ chat).
enum ChatCardPrivacy {
    static func containsRawPhone(_ text: String) -> Bool {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return false }
        let pattern = #"(?<![\d+])(?:\+?84|0)(?:[\s.-]?\d){8,10}(?!\d)"#
        return trimmed.range(of: pattern, options: .regularExpression) != nil
    }
}

// MARK: 1. Bong Bóng Thẻ Khách 248pt (Z15 — Kiểm Quyền Ở Máy Chủ Mỗi Lần Hiện)

struct CustomerCardBubble: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let payload: ChatCustomerCardPayload
    let onOpenDetail: (String, String, String) -> Void

    @State private var info: API.AppCustomerCard?
    @State private var loading = true

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 6) {
                // Kiểm D5: hạn chế quyền không phải báo động: ổ khoá xám, nhãn xám một dòng.
                let han = info?.authorized == false
                Ico(han ? "lock.fill" : "person.crop.rectangle.stack.fill", kieu: .haiMau)
                    .soMau(han ? Palette.muted : Palette.hinhA, han ? Palette.muted.opacity(0.45) : Palette.hinhB)
                    .font(.system(size: 14, weight: .bold))
                Text("Thẻ khách hàng")
                    .coChu(12.5, .semibold)
                    .lineLimit(1).fixedSize()
                    .foregroundStyle(Palette.chuPhu)
                Spacer(minLength: 4)
                if han {
                    TheHanChe()
                } else {
                    PosLabel(id: info?.posId ?? payload.posId, name: info?.posName ?? payload.posName, size: 13)
                        .font(.system(size: 11, weight: .semibold))
                        .lineLimit(1)
                }
            }

            Divider()

            if let info, !info.authorized {
                // Trạng thái 403 từ máy chủ: ẩn toàn bộ tên, SĐT, chi tiêu và khoá nút mở hồ sơ.
                VStack(alignment: .leading, spacing: 5) {
                    Text(info.message ?? "Bạn không có quyền xem khách POS này")
                        .font(.system(size: 13.5, weight: .bold))
                        .foregroundStyle(Color.mtTextPrimary)
                    Text("Máy chủ đã giới hạn theo phạm vi POS & cấp bậc của tài khoản.")
                        .font(.system(size: 11.5))
                        .foregroundStyle(Color.mtTextSecondary)
                }
                .padding(.vertical, 2)
            } else {
                let shownName = info?.name ?? payload.name
                let shownPhone = Fmt.maskedPhone(info?.maskedPhone ?? payload.maskedPhone)
                VStack(alignment: .leading, spacing: 5) {
                    Text(shownName)
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(Color.mtTextPrimary)
                        .lineLimit(1)

                    HStack(spacing: 5) {
                        Ico("phone.fill")
                            .font(.system(size: 10.5))
                            .foregroundStyle(Color.mtTextSecondary)
                        Text(shownPhone)
                            .font(.system(size: 12.5, weight: .semibold))
                            .monospacedDigit()
                            .foregroundStyle(Color.mtTextSecondary)
                    }

                    if let count = info?.orderCount, let net = info?.totalNet {
                        HStack(spacing: 6) {
                            Text("\(Fmt.int(count)) đơn tạo")
                                .font(.system(size: 12, weight: .bold))
                                .foregroundStyle(Palette.ink)
                            Text("·")
                                .foregroundStyle(Palette.muted)
                            Text(hideMoney ? "••• tr" : Fmt.shortMoney(net))
                                .font(.system(size: 12.5, weight: .heavy, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(Palette.mtBrandPrimary)
                            if let stamp = Fmt.recentOrderStamp(info?.lastOrderAt) {
                                Text("· \(stamp)")
                                    .font(.system(size: 11))
                                    .foregroundStyle(Color.mtTextSecondary)
                            } else if let days = info?.lastOrderDaysAgo {
                                Text(days == 0 ? "· Hôm nay" : "· \(days) ngày trước")
                                    .font(.system(size: 11))
                                    .foregroundStyle(Color.mtTextSecondary)
                            }
                        }
                        .lineLimit(1)
                    } else if let sum = payload.summary, !sum.isEmpty {
                        Text(sum)
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(Color.mtTextSecondary)
                            .lineLimit(1)
                    }

                    if let assigned = info?.assignedName, !assigned.isEmpty {
                        Text("Phụ trách: \(assigned)")
                            .font(.system(size: 11.5))
                            .foregroundStyle(Color.mtTextSecondary)
                            .lineLimit(1)
                    }

                    if let call = info?.lastCallOutcome, !call.isEmpty {
                        HStack(spacing: 4) {
                            Ico("phone.arrow.up.right")
                                .font(.system(size: 10, weight: .semibold))
                            Text(call)
                                .lineLimit(1)
                        }
                        .font(.system(size: 11))
                        .foregroundStyle(Palette.accent)
                    }
                }

                Button {
                    let ref = info?.ref ?? payload.ref
                    let pos = info?.posId ?? payload.posId
                    onOpenDetail(ref, pos, shownPhone)
                } label: {
                    HStack(spacing: 4) {
                        Text("Mở hồ sơ khách")
                        Ico("chevron.right").font(.system(size: 11, weight: .bold))
                    }
                    .font(.system(size: 13.5, weight: .bold))
                }
                .buttonStyle(NutChinhStyle(cao: 40))
                .disabled(loading && info == nil && !ChatStore.shared.demo)
            }
        }
        .padding(10)
        .frame(width: 248, alignment: .leading)
        .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .strokeBorder(Palette.mtCardBorder, lineWidth: 1)
        }
        .task(id: payload.ref) {
            loading = true
            defer { loading = false }
            if let fetched = try? await API.appCustomerCard(ref: payload.ref) {
                info = fetched
            }
        }
    }
}

// MARK: 2. Bong Bóng Thẻ Đơn Hàng 248pt (E2.1 — Kiểm Quyền 5 Cấp Ở Máy Chủ Mỗi Lần Hiện)

struct OrderCardBubble: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    let payload: ChatOrderCardPayload
    let onOpenOrder: (String) -> Void

    @State private var info: API.AppOrderCard?
    @State private var loading = true

    var body: some View {
        let code = info?.orderId ?? payload.orderId
        let status = info?.statusName ?? payload.statusName ?? "Đơn hàng"
        let statusCode = info?.statusCode

        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 6) {
                let han = info?.authorized == false
                Ico(han ? "lock.fill" : "shippingbox.fill", kieu: .haiMau)
                    .soMau(han ? Palette.muted : Palette.hinhA, han ? Palette.muted.opacity(0.45) : Palette.hinhB)
                    .font(.system(size: 14, weight: .bold))
                Text("Thẻ đơn hàng")
                    .coChu(12.5, .semibold)
                    .lineLimit(1).fixedSize()
                    .foregroundStyle(Palette.chuPhu)
                Spacer(minLength: 4)
                if han { TheHanChe() } else { StatusPill(name: status, code: statusCode).lineLimit(1) }
            }

            Divider()

            if let info, !info.authorized {
                // Trạng thái rút gọn 403 theo đúng mục E2.1: không có quyền chỉ thấy Mã đơn + Trạng thái.
                VStack(alignment: .leading, spacing: 5) {
                    Text("#\(code)")
                        .font(.system(size: 16, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Color.mtTextPrimary)
                    // Bản 26 F7: thẻ rút gọn vẫn hiện cửa hàng và trạng thái thật máy chủ gửi kèm.
                    if !info.statusName.isEmpty || !info.posName.isEmpty {
                        HStack(spacing: 6) {
                            if !info.statusName.isEmpty {
                                Text(info.statusName).font(.system(size: 12.5, weight: .semibold)).foregroundStyle(Palette.mtBrandPrimary)
                            }
                            if !info.posName.isEmpty {
                                Text("· " + PosInfo.ten(info.posId, mayChu: info.posName, ngan: true)).font(.system(size: 12.5)).foregroundStyle(Color.mtTextSecondary)
                            }
                        }
                    }
                    Text("Thẻ rút gọn · Tài khoản không có quyền xem chi tiết đơn này.")
                        .font(.system(size: 11.5))
                        .foregroundStyle(Color.mtTextSecondary)
                }
                .padding(.vertical, 2)
            } else {
                VStack(alignment: .leading, spacing: 5) {
                    HStack(alignment: .firstTextBaseline) {
                        Text("#\(code)")
                            .font(.system(size: 16, weight: .heavy, design: .rounded))
                            .monospacedDigit()
                            .foregroundStyle(Color.mtTextPrimary)
                        Spacer(minLength: 4)
                        if let net = info?.net {
                            Text(hideMoney ? "••• tr" : Fmt.shortMoney(net))
                                .font(.system(size: 14.5, weight: .heavy, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(Palette.mtBrandPrimary)
                        }
                    }

                    PosLabel(id: info?.posId ?? payload.posId, name: info?.posName ?? payload.posName, size: 14, short: false)
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(Color.mtTextSecondary)

                    if let prod = info?.primaryProduct, !prod.isEmpty {
                        let extraCount = max(0, Int((info?.itemCount ?? 1) - 1))
                        Text(extraCount > 0 ? "\(prod) (+\(extraCount) SP)" : prod)
                            .font(.system(size: 12.5, weight: .medium))
                            .foregroundStyle(Color.mtTextPrimary)
                            .lineLimit(1)
                    }

                    HStack(spacing: 4) {
                        if let seller = info?.sellerName, !seller.isEmpty {
                            Text(seller).lineLimit(1)
                        }
                        if let created = info?.createdAt, !created.isEmpty {
                            if (info?.sellerName?.isEmpty == false) { Text("·") }
                            Text(Fmt.time(created)).monospacedDigit()
                        }
                    }
                    .font(.system(size: 11))
                    .foregroundStyle(Color.mtTextSecondary)
                }

                Button {
                    let targetId = info?.id ?? payload.id ?? "\(payload.posId):\(payload.orderId)"
                    onOpenOrder(targetId)
                } label: {
                    HStack(spacing: 4) {
                        Text("Mở chi tiết đơn")
                        Ico("chevron.right").font(.system(size: 11, weight: .bold))
                    }
                    .font(.system(size: 13.5, weight: .bold))
                }
                .buttonStyle(NutChinhStyle(cao: 40))
            }
        }
        .padding(10)
        .frame(width: 248, alignment: .leading)
        .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .strokeBorder(Palette.mtCardBorder, lineWidth: 1)
        }
        .task(id: "\(payload.posId):\(payload.orderId)") {
            loading = true
            defer { loading = false }
            if let fetched = try? await API.appOrderCard(id: payload.id, posId: payload.posId, orderId: payload.orderId) {
                info = fetched
                // Bản 26 F7: thẻ rút gọn (không có quyền) không ghi đè trạng thái các thẻ khác của đơn.
                if fetched.authorized && !fetched.statusName.isEmpty {
                    ChatStore.shared.syncOrderCardStatus(orderId: fetched.orderId, posId: fetched.posId, statusName: fetched.statusName)
                }
            }
        }
    }
}

// MARK: 3. Bảng Chọn Gắn Khách / Gắn Đơn Dùng Chung 1 Ô Tìm (/api/app/khach-tim, Debounce 250ms — Z15 + E2.1 + E3.4)

struct ZaloUnifiedCardPickerSheet: View {
    enum TabMode: String {
        case customer, order
    }

    let initialMode: TabMode
    let onSend: (ChatAttachedCard, String) -> Void
    @Environment(\.dismiss) private var dismiss
    @AppStorage("thp_hide_money") private var hideMoney = false

    @State private var mode: TabMode
    @State private var query = ""
    @State private var customers: [API.CustomerSearchHit] = []
    @State private var orders: [API.OrderSearchHit] = []
    @State private var loading = false
    @State private var error: String?

    @State private var pickedCustomer: API.CustomerSearchHit?
    @State private var pickedOrder: API.OrderSearchHit?
    @State private var note = ""
    @State private var debounceTask: Task<Void, Never>?

    init(initialMode: TabMode, onSend: @escaping (ChatAttachedCard, String) -> Void) {
        self.initialMode = initialMode
        self.onSend = onSend
        _mode = State(initialValue: initialMode)
    }

    private var noteHasRawPhone: Bool { ChatCardPrivacy.containsRawPhone(note) }

    var body: some View {
        NavigationStack {
            VStack(spacing: 12) {
                // Một ô tìm duy nhất cho cả Khách & Đơn (E2.1 + E3.4)
                HStack(spacing: 8) {
                    Ico("magnifyingglass")
                        .foregroundStyle(Palette.muted)
                    TextField("Tìm SĐT (đủ/vài số cuối), tên khách, mã đơn, vận đơn, SP…", text: $query)
                        .font(.system(size: 14.5))
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    if !query.isEmpty {
                        Button { query = "" } label: {
                            Ico("xmark.circle.fill").foregroundStyle(Palette.muted)
                        }
                        .buttonStyle(.bam)
                    }
                }
                .padding(.horizontal, 12)
                .frame(height: 42)
                .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay { RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Palette.mtCardBorder, lineWidth: 1) }
                .padding(.horizontal, 16)
                .padding(.top, 8)

                MTSegmentedControl(
                    selection: $mode,
                    options: [
                        (.customer, "Khách hàng (\(customers.count))"),
                        (.order, "Đơn hàng (\(orders.count))")
                    ]
                )
                .padding(.horizontal, 16)

                if let selectedCard = activeCard {
                    selectedPreviewSection(selectedCard)
                }

                if loading {
                    ProgressView("Đang tra cứu theo quyền POS…")
                        .font(.caption)
                        .padding(.top, 20)
                    Spacer()
                } else if let error {
                    StateView(error: error, compact: true) { await runSearch(query) }
                        .padding(.horizontal, 16)
                    Spacer()
                } else {
                    resultsList
                }
            }
            .background(Palette.bg)
            .navigationTitle(mode == .customer ? "Gắn Thẻ Khách vào chat" : "Gắn Thẻ Đơn vào chat")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Đóng") { dismiss() }
                }
                if let card = activeCard {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Gửi thẻ") {
                            onSend(card, note.trimmingCharacters(in: .whitespacesAndNewlines))
                            dismiss()
                        }
                        .fontWeight(.bold)
                        .disabled(noteHasRawPhone)
                    }
                }
            }
            .onChange(of: query) { _, next in
                debounceTask?.cancel()
                debounceTask = Task {
                    try? await Task.sleep(for: .milliseconds(250))
                    guard !Task.isCancelled else { return }
                    await runSearch(next)
                }
            }
            .onChange(of: mode) { _, m in
                if m == .customer { pickedOrder = nil } else { pickedCustomer = nil }
            }
            .task { await runSearch("") }
        }
        .presentationDetents([.large])
    }

    private var activeCard: ChatAttachedCard? {
        if mode == .customer, let c = pickedCustomer {
            return .khach(ChatCustomerCardPayload(
                ref: c.ref,
                posId: c.posId,
                posName: c.posName,
                name: c.name,
                maskedPhone: c.maskedPhone,
                summary: "\(Fmt.int(c.orderCount)) đơn tạo · \(Fmt.shortMoney(c.totalNet))"
            ))
        }
        if mode == .order, let o = pickedOrder {
            return .don(ChatOrderCardPayload(
                id: o.id,
                orderId: o.orderId,
                posId: o.posId,
                posName: o.posName,
                statusName: o.statusName
            ))
        }
        return nil
    }

    @ViewBuilder private func selectedPreviewSection(_ card: ChatAttachedCard) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("Xem trước thẻ sẽ gửi").font(.caption.weight(.bold)).foregroundStyle(Palette.muted)
                Spacer()
                Button("Chọn lại") {
                    pickedCustomer = nil
                    pickedOrder = nil
                }
                .font(.caption.weight(.semibold))
                .foregroundStyle(Palette.accent)
            }
            HStack {
                Spacer()
                switch card {
                case .khach(let p):
                    CustomerCardBubble(payload: p) { _, _, _ in }
                        .allowsHitTesting(false)
                case .don(let p):
                    OrderCardBubble(payload: p) { _ in }
                        .allowsHitTesting(false)
                case .zbs(let p):
                    MTZbsNotificationCard(card: p, onAction: { _ in })
                        .allowsHitTesting(false)
                }
                Spacer()
            }
            TextField("Ghi chú kèm thẻ (tuỳ chọn, không gõ SĐT đầy đủ)…", text: $note)
                .font(.system(size: 13.5))
                .padding(.horizontal, 10)
                .frame(height: 36)
                .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14))
                .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(Palette.mtCardBorder, lineWidth: 1) }

            if noteHasRawPhone {
                Text("Không được gõ số điện thoại đầy đủ vào ghi chú thẻ.")
                    .font(.caption)
                    .foregroundStyle(Color.bad)
            }
        }
        .padding(12)
        .background(Palette.wash, in: RoundedRectangle(cornerRadius: 14))
        .padding(.horizontal, 16)
    }

    @ViewBuilder private var resultsList: some View {
        ScrollView {
            LazyVStack(spacing: 8) {
                if mode == .customer {
                    if customers.isEmpty {
                        Text("Không có khách khớp từ khoá trong phạm vi POS được cấp.")
                            .font(.subheadline)
                            .foregroundStyle(Palette.muted)
                            .padding(.top, 24)
                    }
                    ForEach(customers) { c in
                        let selected = pickedCustomer?.ref == c.ref
                        Button {
                            pickedCustomer = c
                        } label: {
                            HStack(spacing: 10) {
                                Avatar(name: c.name, size: 38)
                                VStack(alignment: .leading, spacing: 3) {
                                    HStack {
                                        Text(c.name).font(.system(size: 14.5, weight: .bold)).foregroundStyle(Palette.ink).lineLimit(1)
                                        Spacer()
                                        PosLabel(id: c.posId, name: c.posName, size: 13)
                                    }
                                    Text("\(c.maskedPhone) · \(Fmt.int(c.orderCount)) đơn tạo · \(hideMoney ? "•••" : Fmt.shortMoney(c.totalNet))")
                                        .font(.system(size: 12))
                                        .foregroundStyle(Palette.muted)
                                        .lineLimit(1)
                                }
                                Ico(selected ? "checkmark.circle.fill" : "circle")
                                    .font(.system(size: 18))
                                    .foregroundStyle(selected ? Palette.good : Palette.muted)
                            }
                            .padding(11)
                            .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14))
                            .overlay {
                                RoundedRectangle(cornerRadius: 14)
                                    .strokeBorder(selected ? Palette.good : Palette.mtCardBorder, lineWidth: selected ? 1.5 : 1)
                            }
                        }
                        .buttonStyle(.bam)
                    }
                } else {
                    if orders.isEmpty {
                        Text("Không có đơn khớp từ khoá trong phạm vi quyền của bạn.")
                            .font(.subheadline)
                            .foregroundStyle(Palette.muted)
                            .padding(.top, 24)
                    }
                    ForEach(orders) { o in
                        let selected = pickedOrder?.id == o.id
                        Button {
                            pickedOrder = o
                        } label: {
                            HStack(spacing: 10) {
                                VStack(alignment: .leading, spacing: 4) {
                                    HStack(spacing: 6) {
                                        Text("#\(o.orderId)").font(.system(size: 14.5, weight: .bold, design: .rounded)).monospacedDigit().foregroundStyle(Palette.ink)
                                        StatusPill(name: o.statusName, code: o.statusCode)
                                        Spacer()
                                        Text(hideMoney ? "•••" : Fmt.shortMoney(o.net))
                                            .font(.system(size: 13.5, weight: .heavy, design: .rounded))
                                            .monospacedDigit()
                                            .foregroundStyle(Palette.mtBrandPrimary)
                                    }
                                    HStack(spacing: 5) {
                                        PosLabel(id: o.posId, name: o.posName, size: 13)
                                        if let prod = o.primaryProduct, !prod.isEmpty {
                                            Text("· \(prod)").lineLimit(1)
                                        }
                                    }
                                    .font(.system(size: 12))
                                    .foregroundStyle(Palette.muted)
                                    Text("\(o.customerName ?? "Khách") · \(o.maskedPhone)\(o.sellerName.map { " · \($0)" } ?? "")")
                                        .font(.system(size: 11.5))
                                        .foregroundStyle(Palette.muted)
                                        .lineLimit(1)
                                }
                                Ico(selected ? "checkmark.circle.fill" : "circle")
                                    .font(.system(size: 18))
                                    .foregroundStyle(selected ? Palette.mtBrandPrimary : Palette.muted)
                            }
                            .padding(11)
                            .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14))
                            .overlay {
                                RoundedRectangle(cornerRadius: 14)
                                    .strokeBorder(selected ? Palette.mtBrandPrimary : Palette.mtCardBorder, lineWidth: selected ? 1.5 : 1)
                            }
                        }
                        .buttonStyle(.bam)
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 20)
        }
    }

    @MainActor private func runSearch(_ term: String) async {
        loading = true
        defer { loading = false }
        do {
            let res = try await API.findCustomerAndOrder(q: term.trimmingCharacters(in: .whitespacesAndNewlines))
            guard !Task.isCancelled else { return }
            customers = res.customers
            orders = res.orders
            error = nil
        } catch {
            guard !Task.isCancelled else { return }
            self.error = LoadError.text(error) ?? error.localizedDescription
        }
    }
}

// MARK: 4. Sheet "Gửi vào chat" Từ Màn Chi Tiết Đơn (E2.6)

struct SendOrderToChatSheet: View {
    let orderDetail: API.OrderDetail
    @Environment(\.dismiss) private var dismiss
    @Environment(AuthModel.self) private var auth: AuthModel?
    @State private var store = ChatStore.shared
    @State private var roomFilter = ""
    @State private var note = ""
    @State private var selectedRoomId: String?

    private var payload: ChatOrderCardPayload {
        ChatOrderCardPayload(
            id: orderDetail.id,
            orderId: orderDetail.orderId,
            posId: orderDetail.posId,
            posName: orderDetail.posName,
            statusName: orderDetail.statusName
        )
    }

    private var availableRooms: [ChatRoom] {
        let base = store.rooms.filter { $0.kind != .bot && !store.hiddenRooms.contains($0.id) }
        let k = roomFilter.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !k.isEmpty else { return base }
        let folded = k.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
        return base.filter {
            $0.name.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN")).contains(folded)
        }
    }

    private var noteHasRawPhone: Bool { ChatCardPrivacy.containsRawPhone(note) }

    var body: some View {
        NavigationStack {
            VStack(spacing: 12) {
                HStack {
                    Spacer()
                    OrderCardBubble(payload: payload) { _ in }
                        .allowsHitTesting(false)
                    Spacer()
                }
                .padding(.top, 8)

                VStack(alignment: .leading, spacing: 6) {
                    TextField("Ghi chú kèm đơn (tuỳ chọn, không gõ SĐT đầy đủ)…", text: $note)
                        .font(.system(size: 14))
                        .padding(.horizontal, 12)
                        .frame(height: 38)
                        .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14))
                        .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(Palette.mtCardBorder, lineWidth: 1) }

                    if noteHasRawPhone {
                        Text("Không được gõ số điện thoại đầy đủ vào ghi chú thẻ đơn.")
                            .font(.caption)
                            .foregroundStyle(Color.bad)
                    }
                }
                .padding(.horizontal, 16)

                HStack(spacing: 8) {
                    Ico("magnifyingglass").foregroundStyle(Palette.muted)
                    TextField("Tìm cuộc trò chuyện để gửi…", text: $roomFilter)
                        .font(.system(size: 14))
                }
                .padding(.horizontal, 12)
                .frame(height: 38)
                .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14))
                .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(Palette.mtCardBorder, lineWidth: 1) }
                .padding(.horizontal, 16)

                List(availableRooms) { r in
                    Button {
                        selectedRoomId = r.id
                    } label: {
                        HStack(spacing: 12) {
                            Avatar(name: r.name, size: 38)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(r.name)
                                    .font(.system(size: 14.5, weight: .semibold))
                                    .foregroundStyle(Palette.ink)
                                    .lineLimit(1)
                                Text(r.kind == .group ? "Nhóm · \(r.memberIds.count) thành viên" : "Trò chuyện riêng")
                                    .font(.system(size: 12))
                                    .foregroundStyle(Palette.muted)
                            }
                            Spacer()
                            Ico(selectedRoomId == r.id ? "checkmark.circle.fill" : "circle")
                                .font(.system(size: 19))
                                .foregroundStyle(selectedRoomId == r.id ? Palette.good : Palette.muted)
                        }
                    }
                    .buttonStyle(.bam)
                }
                .listStyle(.plain)
            }
            .background(Palette.bg)
            .navigationTitle("Gửi đơn #\(orderDetail.orderId) vào chat")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Huỷ") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Gửi") {
                        guard let rid = selectedRoomId else { return }
                        store.send(
                            rid,
                            text: note.trimmingCharacters(in: .whitespacesAndNewlines),
                            replyTo: nil,
                            attachment: nil,
                            card: .don(payload)
                        )
                        store.openRoomId = rid
                        dismiss()
                    }
                    .fontWeight(.bold)
                    .disabled(selectedRoomId == nil || noteHasRawPhone)
                }
            }
            .task {
                if !store.loaded {
                    await store.load(me: auth?.me)
                }
                if selectedRoomId == nil {
                    selectedRoomId = availableRooms.first?.id
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}

/// Nhãn xám một dòng cho thẻ bị hạn chế quyền xem (không phải báo động).
private struct TheHanChe: View {
    var body: some View {
        Text("Hạn chế xem")
            .coChu(11.5, .semibold).foregroundStyle(Palette.muted)
            .lineLimit(1).fixedSize()
            .padding(.horizontal, 8).padding(.vertical, 3)
            .background(Palette.vien, in: .capsule)
    }
}
