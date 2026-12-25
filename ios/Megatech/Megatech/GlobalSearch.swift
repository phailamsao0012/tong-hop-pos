import SwiftUI

// MARK: - S2 (anh Vũ 16/12 17h00): Biểu Tượng Kính Lúp Tìm Kiếm Ở Thanh Trên Cùng (Mọi Tab)
// Tìm KHÔNG phải là tab dưới: là 1 biểu tượng kính lúp ở thanh trên cùng, có ở mọi tab.
// Bấm vào xổ thanh tìm kiếm thống nhất `/api/app/khach-tim`: tìm khách / đơn theo SĐT, tên, mã đơn, mã vận đơn theo đúng quyền POS & cấp bậc.

@Observable final class GlobalSearchCenter {
    static let shared = GlobalSearchCenter()
    var isPresented = false
    var initialQuery = ""

    func open(query: String = "") {
        initialQuery = query
        isPresented = true
    }
}

/// Nút kính lúp ở thanh trên cùng của mọi tab (S2).
struct GlobalSearchHeaderButton: View {
    var onDarkBar = false
    /// Viên trắng "Tìm" (đầu Tổng quan).
    var pill = false

    var body: some View {
        Button {
            GlobalSearchCenter.shared.open()
        } label: {
            if onDarkBar {
                Ico("magnifyingglass")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Color.white)
                    .frame(width: 36, height: 36)
                    .background(Color.white.opacity(0.16), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .contentShape(.rect)
            } else if pill {
                HStack(spacing: 7) {
                    Ico("magnifyingglass", kieu: .net).coChu(18)
                    Text("Tìm").coChu(16, .medium)
                }
                .foregroundStyle(Palette.ink).padding(.horizontal, 16).frame(height: 44)
                .background(Palette.mtSurfaceCard, in: .rect(cornerRadius: 14, style: .continuous)).modifier(BongNhe()).contentShape(.rect(cornerRadius: 14))
            } else {
                Ico("magnifyingglass", kieu: .net)
                    .modifier(HeaderSquare())
            }
        }
        .buttonStyle(MTPressStyle())
        .accessibilityLabel("Tìm khách hàng và đơn hàng")
    }
}

/// Màn tìm kiếm thống nhất xổ ra từ biểu tượng kính lúp trên thanh đầu.
struct GlobalUnifiedSearchSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(AppNav.self) private var nav: AppNav?
    @AppStorage("thp_hide_money") private var hideMoney = false

    @State private var query: String = GlobalSearchCenter.shared.initialQuery
    @State private var customers: [API.CustomerSearchHit] = []
    @State private var orders: [API.OrderSearchHit] = []
    @State private var loading = false
    @State private var error: String?
    @State private var path: [Route] = []
    @State private var searchTask: Task<Void, Never>?
    @FocusState private var focused: Bool

    private var posIds: [String] {
        guard let p = nav?.pos, !p.isEmpty else { return [] }
        return [p]
    }

    var body: some View {
        NavigationStack(path: $path) {
            VStack(spacing: 0) {
                searchTopBar
                resultsContent
            }
            .background(Palette.bg)
            .toolbar(.hidden, for: .navigationBar)
            .appRoutes()
        }
        .tint(Palette.accent)
        .onAppear {
            if !GlobalSearchCenter.shared.initialQuery.isEmpty {
                query = GlobalSearchCenter.shared.initialQuery
                GlobalSearchCenter.shared.initialQuery = ""
                scheduleSearch(immediate: true)
            }
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(120))
                focused = true
            }
        }
        .onDisappear {
            searchTask?.cancel()
        }
    }

    private var searchTopBar: some View {
        VStack(spacing: 10) {
            HStack(spacing: 10) {
                HStack(spacing: 8) {
                    Ico("magnifyingglass")
                        .font(.system(size: 15.5, weight: .semibold))
                        .foregroundStyle(Palette.mtKpiGreen)

                    TextField("SĐT, tên khách, mã đơn, mã vận đơn…", text: $query)
                        .font(.system(size: 15.5))
                        .foregroundStyle(Palette.ink)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .focused($focused)
                        .submitLabel(.search)
                        .onSubmit { scheduleSearch(immediate: true) }

                    if loading {
                        ProgressView()
                            .controlSize(.small)
                    } else if !query.isEmpty {
                        Button {
                            query = ""
                            customers = []
                            orders = []
                            error = nil
                        } label: {
                            Ico("xmark.circle.fill")
                                .font(.system(size: 16))
                                .foregroundStyle(Palette.muted)
                        }
                        .buttonStyle(.bam)
                    }
                }
                .padding(.horizontal, 12)
                .frame(height: 44)
                .background(Palette.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .strokeBorder(Palette.mtKpiGreen.opacity(0.45), lineWidth: 1.2)
                }

                Button("Đóng") {
                    dismiss()
                }
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(Palette.mtKpiGreen)
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 14)
        .padding(.bottom, 10)
        .background(Palette.mtSurfaceCard)
        .overlay(alignment: .bottom) {
            Rectangle().fill(Palette.mtRowDivider).frame(height: 1)
        }
        .onChange(of: query) { _, _ in
            scheduleSearch(immediate: false)
        }
    }

    @ViewBuilder private var resultsContent: some View {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if trimmed.count < 2 {
                    VStack(alignment: .leading, spacing: 10) {
                        Label("Tìm nhanh toàn hệ thống theo quyền tài khoản", so: "sparkle.magnifyingglass")
                            .font(.system(size: 14.5, weight: .bold))
                            .foregroundStyle(Palette.ink)
                        Text("• Gõ 3–10 số điện thoại để tìm hồ sơ khách & đơn gần nhất\n• Gõ họ tên khách hàng (có dấu hoặc không dấu)\n• Gõ mã đơn hàng hoặc mã vận đơn (VTP, SPX, J&T, GHN, GHTK)")
                            .font(.system(size: 13))
                            .foregroundStyle(Palette.muted)
                            .lineSpacing(3)
                    }
                    .padding(16)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .cardSurface(radius: 18)
                } else if let error {
                    StateView(error: error, compact: true) { await performSearch(trimmed) }
                } else if !loading && customers.isEmpty && orders.isEmpty {
                    VStack(spacing: 8) {
                        Ico("magnifyingglass")
                            .font(.system(size: 28, weight: .medium))
                            .foregroundStyle(Palette.muted)
                        Text("Không tìm thấy khách hoặc đơn hàng khớp \"\(trimmed)\"")
                            .font(.system(size: 14.5, weight: .semibold))
                            .foregroundStyle(Palette.ink)
                            .multilineTextAlignment(.center)
                        Text("Kết quả chỉ hiển thị trong phạm vi POS và cấp bậc của bạn.")
                            .font(.system(size: 12.5))
                            .foregroundStyle(Palette.muted)
                    }
                    .padding(24)
                    .frame(maxWidth: .infinity)
                    .cardSurface(radius: 18)
                } else {
                    if !customers.isEmpty {
                        customersCard
                    }
                    if !orders.isEmpty {
                        ordersCard
                    }
                }
            }
            .padding(16)
        }
    }

    private var customersCard: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("KHÁCH HÀNG (\(Fmt.int(Double(customers.count))))")
                .font(.system(size: 12, weight: .bold))
                .tracking(0.4)
                .foregroundStyle(Palette.muted)
                .padding(.horizontal, 14)
                .padding(.top, 13)
                .padding(.bottom, 9)
                .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

            ForEach(Array(customers.enumerated()), id: \.element.id) { idx, c in
                let targetRoute: Route = {
                    if let rawPhone = c.fallbackPhone, !rawPhone.isEmpty {
                        return .customer(posId: c.posId, phone: rawPhone)
                    }
                    return .customerRef(ref: c.ref, posId: c.posId, maskedPhone: c.maskedPhone, fromChat: false)
                }()
                NavigationLink(value: targetRoute) {
                    HStack(spacing: 10) {
                        Avatar(name: c.name, size: 38, tint: Palette.cskh)
                        VStack(alignment: .leading, spacing: 3) {
                            HStack(spacing: 6) {
                                Text(c.name)
                                    .font(.system(size: 14.5, weight: .semibold))
                                    .foregroundStyle(Palette.ink)
                                    .lineLimit(1)
                                Spacer()
                                Text("\(Fmt.int(c.orderCount)) đơn tạo")
                                    .font(.system(size: 12.5, weight: .bold, design: .rounded))
                                    .monospacedDigit()
                                    .foregroundStyle(Palette.mtKpiGreen)
                            }
                            HStack(spacing: 6) {
                                Text(Fmt.maskedPhone(c.maskedPhone))
                                    .font(.system(size: 12.5, weight: .medium))
                                    .monospacedDigit()
                                    .lineLimit(1)
                                    .fixedSize(horizontal: true, vertical: false)
                                Text("·")
                                Text(c.posName)
                                if let who = c.assignedName, !who.isEmpty {
                                    Text("· \(who)").lineLimit(1)
                                }
                            }
                            .font(.system(size: 12))
                            .foregroundStyle(Palette.muted)
                        }
                        Image(systemName: "chevron.right")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(Palette.muted)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .contentShape(.rect)
                }
                .buttonStyle(.bam)
                .mtGreenRow(index: idx, showTop: false, showBottom: idx < customers.count - 1)
            }
        }
        .cardSurface(radius: 18)
    }

    private var ordersCard: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("ĐƠN HÀNG (\(Fmt.int(Double(orders.count))))")
                .font(.system(size: 12, weight: .bold))
                .tracking(0.4)
                .foregroundStyle(Palette.muted)
                .padding(.horizontal, 14)
                .padding(.top, 13)
                .padding(.bottom, 9)
                .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtRowDivider).frame(height: 1) }

            ForEach(Array(orders.enumerated()), id: \.element.id) { idx, o in
                NavigationLink(value: Route.order(o.id)) {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack(spacing: 6) {
                            Text("#\(o.orderId)")
                                .font(.system(size: 14.5, weight: .bold, design: .monospaced))
                                .foregroundStyle(Palette.ink)
                            StatusChip(name: o.statusName, code: o.statusCode)
                            Spacer()
                            Text(hideMoney ? "•••" : Fmt.shortMoney(o.net))
                                .font(.system(size: 14.5, weight: .bold, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(Palette.ink)
                        }

                        HStack(spacing: 6) {
                            Text(o.customerName ?? "Khách hàng")
                                .fontWeight(.medium)
                                .foregroundStyle(Palette.ink)
                                .lineLimit(1)
                            Text("· \(Fmt.maskedPhone(o.maskedPhone))")
                                .monospacedDigit()
                                .lineLimit(1)
                                .fixedSize(horizontal: true, vertical: false)
                            Text("· \(o.posName)")
                        }
                        .font(.system(size: 12.5))
                        .foregroundStyle(Palette.muted)

                        if o.carrierName != nil || (o.trackingCode?.isEmpty == false) {
                            HStack(spacing: 6) {
                                CarrierBadge(rawName: o.carrierName, showFullName: true, compact: true)
                                if let code = o.trackingCode, !code.isEmpty {
                                    TrackingCopyBadge(code: code, compact: true)
                                }
                            }
                        }
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .contentShape(.rect)
                }
                .buttonStyle(.bam)
                .mtGreenRow(index: idx, showTop: false, showBottom: idx < orders.count - 1)
            }
        }
        .cardSurface(radius: 18)
    }

    private func scheduleSearch(immediate: Bool) {
        searchTask?.cancel()
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count >= 2 else {
            loading = false
            customers = []
            orders = []
            error = nil
            return
        }
        searchTask = Task { @MainActor in
            if !immediate {
                try? await Task.sleep(for: .milliseconds(250))
            }
            guard !Task.isCancelled else { return }
            await performSearch(trimmed)
        }
    }

    @MainActor private func performSearch(_ q: String) async {
        loading = true
        defer { loading = false }
        do {
            let res = try await API.findCustomerAndOrder(q: q, posIds: posIds)
            guard !Task.isCancelled else { return }
            customers = res.customers
            orders = res.orders
            error = nil
        } catch {
            if let text = LoadError.text(error) { self.error = text }
        }
    }
}
