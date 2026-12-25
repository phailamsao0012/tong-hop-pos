import SwiftUI

/// Điều hành trong ca (ảnh 3): tiến độ ca, hiệu suất nhân viên, cảnh báo, diễn biến theo giờ.
struct ShiftView: View {
    static let shifts: [(String, String)] = [("auto", "Ca hiện tại"), ("morning", "Ca sáng"), ("afternoon", "Ca chiều"), ("evening", "Ca tối"), ("day", "Cả ngày"), ("personal", "Ca cá nhân")]
    @State private var shift = "auto"
    @State private var date = Date.now
    @State private var draftDate = Date.now
    @State private var pickingDate = false
    @State private var data: API.Shift?
    @State private var error: String?
    @State private var showAll = false
    @AppStorage("thp_hide_money") private var hideMoney = false
    @Environment(AppNav.self) private var nav: AppNav?
    /// R-POS: POS chung đang chọn; chọn POS nào chỉ tính POS đó.
    private var posIds: [String] { let p = nav?.pos ?? ""; return p.isEmpty ? [] : [p] }
    private var day: String { VNDate.string(date) }
    private func staffQuery(_ s: API.ShiftStaff, closed: Bool) -> OrderQuery {
        trongCa(closed: closed, sellerId: s.employeeId, title: s.name)
    }
    /// Bản 26 phần 4: số của ca: `basis=created&dem=trong-ca&shift=<ca máy chủ trả>`, ngày = ngày của ca; số chốt thêm group=closed.
    private func trongCa(closed: Bool, sellerId: String = "", title: String) -> OrderQuery {
        let ngay = data?.date ?? day
        return OrderQuery(start: ngay, end: ngay, posIds: posIds, group: closed ? "closed" : "", sellerId: sellerId, basis: "created", dem: "trong-ca",
                          title: title, shift: data?.shift)
    }
    private var progress: (Double, String) {
        guard let d = data else { return (0, "Đang tải…") }
        guard d.isToday else {
            return day > VNDate.string(.now) ? (0, "Chưa bắt đầu") : (1, "Đã kết thúc")
        }
        var cal = Calendar(identifier: .gregorian); cal.timeZone = VNDate.tz
        let h = Double(cal.component(.hour, from: .now)) + Double(cal.component(.minute, from: .now)) / 60
        let s = Double(d.hours.start), e = Double(d.hours.end)
        let startLabel = String(format: "%02d:00", d.hours.start)
        let span: Double
        let elapsed: Double
        if e > s {
            if h < s { return (0, "Bắt đầu lúc \(startLabel)") }
            if h >= e { return (1, "Đã kết thúc") }
            span = e - s
            elapsed = h - s
        } else if e < s {
            // Ca qua đêm (ví dụ 22:00 - 06:00).
            span = (24 - s) + e
            if h >= s {
                elapsed = h - s
            } else if h < e {
                elapsed = (24 - s) + h
            } else {
                return (h - e) < (s - h) ? (1, "Đã kết thúc") : (0, "Bắt đầu lúc \(startLabel)")
            }
        } else {
            span = 24
            elapsed = h >= s ? (h - s) : (24 - s + h)
        }
        let left = max(0, span - elapsed)
        let mins = Int((left * 60).rounded())
        return (min(1, max(0, elapsed / max(0.01, span))), "Còn khoảng \(mins / 60) giờ \(mins % 60) phút")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: MT.cardGap) {
            PageTitle(title: "Điều hành trong ca", subtitle: "Bám sát hoạt động, tối ưu hiệu suất", trailing: AnyView(
                Menu {
                    ForEach(Self.shifts, id: \.0) { k, l in Button(l) { shift = k } }
                    Divider()
                    Button("Hôm nay") { date = .now }
                    Button("Hôm qua") { date = VNDate.add(-1) }
                    Button("Chọn ngày…") { draftDate = date; pickingDate = true }
                } label: {
                    DatePill(text: (Self.shifts.first { $0.0 == shift }?.1 ?? shift) + " · " + Fmt.day(day))
                }))
            if let error, data == nil { StateView(error: error) { await load() } }
            if let d = data {
                // Tiến độ ca
                Panel {
                    HStack(spacing: MT.cardGap) {
                        Ring(value: progress.0, size: 70, line: 8, tint: .good)
                        VStack(alignment: .leading, spacing: 3) {
                            HStack { Text("Tiến độ ca làm").mtFont(.cardHeader).foregroundStyle(Color.ink); Spacer(); Tag(text: d.isToday && progress.0 < 1 && progress.0 > 0 ? "Đang diễn ra" : progress.0 >= 1 ? "Đã xong" : "Chưa bắt đầu", tone: .green, dot: true) }
                            Text("\(Self.shifts.first { $0.0 == d.shift }?.1 ?? d.shift) (\(String(format: "%02d", d.hours.start)):00 - \(String(format: "%02d", d.hours.end)):00)").mtFont(.body).foregroundStyle(Color.inkSoft)
                            Text(progress.1).mtFont(.body).foregroundStyle(Color.inkSoft)
                        }
                    }
                }
                // 4 số của ca
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                    NavigationLink(value: Route.orders(trongCa(closed: false, title: "Số đã nhận"))) { KpiCard(icon: "phone.arrow.down.left.fill", tint: Palette.info, label: "Số đã nhận", value: Fmt.int(d.total.received), delta: Fmt.delta(d.total.received, d.yesterday.received)) }
                    NavigationLink(value: Route.orders(trongCa(closed: true, title: "Số đã chốt"))) { KpiCard(icon: "ic_m_closed", tint: .good, label: "Số đã chốt", value: Fmt.int(d.total.closed), delta: Fmt.delta(d.total.closed, d.yesterday.closed)) }
                    VStack(alignment: .leading, spacing: MT.cellGap) {
                        Text("Tỷ lệ chốt nóng").mtFont(.caption).foregroundStyle(Palette.muted)
                        MTRateBadge(rate: d.total.rate, kind: .saleClose)
                        Text("hôm qua \(Fmt.pct(d.yesterday.rate))").mtFont(.caption).foregroundStyle(Palette.muted)
                    }.frame(maxWidth: .infinity, alignment: .leading).padding(MT.cardPad).tileSurface()
                    NavigationLink(value: Route.orders(trongCa(closed: true, title: "Đơn chốt"))) { KpiCard(icon: "ic_m_revenue", tint: Palette.teal, label: "Giá trị đơn chốt", value: hideMoney ? "•••" : Fmt.shortMoney(d.staff.reduce(0) { $0 + $1.hotValue }), note: "so cùng ca hôm qua") }
                }.buttonStyle(.bam)
                // Hiệu suất nhân viên
                SectionHead(title: "Hiệu suất nhân viên", action: showAll ? "Thu gọn" : "Xem tất cả")
                    .onTapGesture { withAnimation { showAll.toggle() } }
                if d.staff.isEmpty { Panel { Text("Chưa có nhân viên nhận số trong ca.").mtFont(.body).foregroundStyle(Color.inkSoft) } }
                VStack(spacing: 0) {
                    let maxR = max(1, d.staff.map(\.received).max() ?? 1)
                    ForEach(Array((showAll ? d.staff : Array(d.staff.prefix(5))).enumerated()), id: \.element.id) { i, s in
                        NavigationLink(value: Route.orders(staffQuery(s, closed: true))) {
                            HStack(spacing: 10) {
                                Avatar(name: s.name, size: 38)
                                VStack(alignment: .leading, spacing: 3) {
                                    HStack(alignment: .firstTextBaseline) {
                                        Text(s.name).mtFont(.body).foregroundStyle(Color.ink).lineLimit(1)
                                        Spacer()
                                        Text("\(Fmt.int(s.closed)) số").mtFont(.body).foregroundStyle(Color.ink).monospacedDigit()   // Bản 27: số đếm theo SĐT
                                    }
                                    Text("\(s.department ?? "Tư vấn bán hàng") · \(s.posIds.compactMap { PosBreakdown.short[$0] }.prefix(2).joined(separator: ", "))").mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1)
                                    HStack(spacing: 8) {
                                        Bar(value: s.received / maxR, tint: rateColor(s.rate), height: 5)
                                        MTRateBadge(rate: s.assignedHidden == true ? nil : s.rate, kind: .saleClose)
                                    }
                                }
                                Image(systemName: "chevron.right").mtFont(.caption).foregroundStyle(Color.inkSoft)
                            }.padding(12).contentShape(.rect)
                        }.buttonStyle(.bam)
                        if i < min(d.staff.count, showAll ? d.staff.count : 5) - 1 { Divider().padding(.leading, 60) }
                    }
                }.background(Color.card, in: .rect(cornerRadius: MT.rCard)).cardShadow()
                // Cảnh báo
                ForEach(Array(d.alerts.enumerated()), id: \.offset) { _, a in
                    NavigationLink(value: alertRoute(a, in: d)) {
                        HStack(spacing: 12) {
                            Ico("exclamationmark.triangle.fill").mtFont(.cardHeader).foregroundStyle(.white).frame(width: 34, height: 34).background(a.level == "high" ? Color.bad : Color.warn, in: .circle)
                            VStack(alignment: .leading, spacing: 2) { Text(a.title).mtFont(.body).foregroundStyle(a.level == "high" ? Color.bad : Color.warn); Text(a.detail).mtFont(.caption).foregroundStyle(Color.inkSoft) }
                            Spacer(); Image(systemName: "chevron.right").mtFont(.caption).foregroundStyle(a.level == "high" ? Color.bad : Color.warn)
                        }.padding(12).background((a.level == "high" ? Color.bad : Color.warn).opacity(0.08), in: .rect(cornerRadius: MT.rCard)).overlay(RoundedRectangle(cornerRadius: MT.rCard).stroke((a.level == "high" ? Color.bad : Color.warn).opacity(0.25)))
                    }.buttonStyle(.bam)
                }
                // Theo giờ
                Panel {
                    HStack { Text("Diễn biến trong ca (theo giờ)").mtFont(.cardHeader); Spacer(); Hint(text: "Số chốt / số nhận") }
                    let maxV = max(1, d.hourly.map(\.received).max() ?? 1)
                    HStack(alignment: .bottom, spacing: 6) {
                        ForEach(d.hourly, id: \.hour) { h in
                            NavigationLink(value: Route.orders({ var o = trongCa(closed: false, title: "Trong ca lúc \(Int(h.hour.prefix(2)) ?? 0)h"); o.hour = Int(h.hour.prefix(2)); return o }())) {   // Bản 27: bảng A, giữ giờ
                                VStack(spacing: 3) {
                                    ZStack(alignment: .bottom) {
                                        GrowBar(height: max(3, 80 * h.received / maxV), color: Color.good.opacity(0.3))
                                        GrowBar(height: max(0, 80 * h.closed / maxV), color: Color.good)
                                    }.frame(height: 80, alignment: .bottom)
                                    Text(String(Int(h.hour.prefix(2)) ?? 0) + "h").mtFont(.caption).monospacedDigit().foregroundStyle(Color.inkSoft)
                                }.frame(maxWidth: .infinity).contentShape(.rect)
                            }.buttonStyle(.bam)
                        }
                    }
                }
                Panel {
                    HStack { Text("Xác nhận mới nhất").mtFont(.cardHeader); Spacer() }
                    if d.feed.isEmpty { Text("Chưa có đơn nào được xác nhận trong ca.").mtFont(.body).foregroundStyle(Color.inkSoft) }
                    ForEach(d.feed.prefix(8)) { f in
                        NavigationLink(value: Route.order(f.id)) {
                            HStack(spacing: 10) {
                                Circle().fill(Color.good).frame(width: 7, height: 7)
                                VStack(alignment: .leading, spacing: 1) {
                                    HStack(spacing: 4) {
                                        Text("Đơn #\(f.orderId) ·")
                                        CompactMoneyText(amount: f.net, withCurrency: true)
                                    }.mtFont(.body).foregroundStyle(Color.ink).monospacedDigit()
                                    Text("\(f.closer) · \(f.posName)\(f.customer.map { " · \($0)" } ?? "")").mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1)
                                }
                                Spacer()
                                Text(Fmt.parseISO(f.at).map(Fmt.hm) ?? String(f.at.dropFirst(11).prefix(5)))
                                    .mtFont(.caption).monospacedDigit().foregroundStyle(Color.inkSoft)
                            }.padding(.vertical, 4).contentShape(.rect)
                        }.buttonStyle(.bam)
                    }
                }
                if let s = d.syncedAt { Text("Đồng bộ Pancake lúc \(Fmt.dateTime(s))").font(.caption).foregroundStyle(Color.inkSoft).chuTrenNen() }
            } else if error == nil { Skeleton(height: 100); SkeletonGrid(tiles: 4) }
        }
        .sheet(isPresented: $pickingDate) {
            NavigationStack {
                DatePicker("Ngày xem ca", selection: $draftDate, in: ...Date.now, displayedComponents: .date)
                    .datePickerStyle(.graphical)
                    .environment(\.locale, Locale(identifier: "vi_VN"))
                    .environment(\.timeZone, VNDate.tz)
                    .padding()
                    .navigationTitle("Chọn ngày")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) { Button("Hủy") { pickingDate = false } }
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Xem") { date = draftDate; pickingDate = false }
                        }
                    }
            }.presentationDetents([.medium, .large])
        }
        .task(id: "\(day)|\(shift)|\(posIds.joined())") { await load() }
        // Kéo để làm mới trang chứa (trang Sale, trang Điều hành trong ca).
        .pullToReload { await load() }
    }
    private func rateColor(_ r: Double?) -> Color { Fmt.rateTone(r) }
    private func rateLabel(_ r: Double?) -> String { Fmt.rateWord(r) }
    private func alertRoute(_ a: API.ShiftAlert, in d: API.Shift) -> Route {
        // Bản 27 (bảng A): số của ca theo ngày tạo, dem=trong-ca; cảnh báo quá tải là đơn Mới chưa chốt (group=new).
        if let s = d.staff.first(where: { a.detail.hasPrefix($0.name) }) {
            var o = trongCa(closed: false, sellerId: s.employeeId, title: s.name)
            if a.title.contains("quá tải") { o.group = "new" }
            return .orders(o)
        }
        return .page("config")
    }
    @MainActor func load() async {
        do { data = try await API.shift(date: day, shift: shift, posIds: posIds); error = nil }
        catch { if let text = LoadError.text(error) { self.error = text } }
    }
}

/// Cột biểu đồ mọc từ đáy khi hiện ra.
struct GrowBar: View {
    let height: CGFloat; let color: Color
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    var body: some View {
        RoundedRectangle(cornerRadius: 3).fill(color).frame(height: shown || reduce ? height : 0)
            .onAppear { withAnimation(.spring(duration: 0.7, bounce: 0.2)) { shown = true } }
            .animation(reduce ? nil : .spring(duration: 0.5), value: height)
    }
}
