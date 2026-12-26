import SwiftUI

// MARK: - Linh Kiện Dùng Chung G2.1 & G2.2: Hàng Bảng Chuẩn (S1, S9.1) · Tên Nhân Sự Không Cột STT & Không Cắt "…" (S9.5, S14) · Bảng KPI 2 Tầng (S5 + S14)

extension View {
    /// G2.1 — Hàng bảng chuẩn duy nhất toàn app (S1 & S9.1):
    /// Đường kẻ mảnh xanh lá nhạt (#186932 sáng / #7dbe34 tối) + hàng lẻ tô xanh lá mờ ~7% chạy phẳng suốt chiều ngang hàng,
    /// dòng Tổng nền xanh đặc nhẹ tách biệt, KHÔNG dùng xám, KHÔNG bo góc từng ô rời nhau.
    func mtGreenRow(index: Int, isTotal: Bool = false, showTop: Bool = false, showBottom: Bool = true) -> some View {
        let fill: Color = isTotal
            ? Palette.mtBrandPrimary.opacity(0.11)
            : (index % 2 == 1 ? Palette.mtRowStripe : Color.clear)
        return self
            .background { Rectangle().fill(fill) }
            .overlay(alignment: .top) {
                if showTop || isTotal {
                    Rectangle().fill(Palette.mtRowDivider).frame(height: isTotal ? 1.1 : 0.8)
                }
            }
            .overlay(alignment: .bottom) {
                if showBottom && !isTotal {
                    Rectangle().fill(Palette.mtRowDivider).frame(height: 0.8)
                }
            }
    }
}

/// G2.2 — Linh kiện hiển thị Tên nhân sự dùng chung toàn app (S9.5 + S14):
/// - Tuyệt đối KHÔNG có cột Số thứ tự (1, 2, 3…) ở bất kỳ bảng nào đã có mã nhân viên (S14).
/// - Mã NV nhỏ gọn đứng đầu + Tên đầy đủ KHÔNG BAO GIỜ CẮT "…" (thiếu chỗ tự xuống dòng 2).
/// - Top 3 nếu cần nhấn chỉ gắn huy hiệu nhỏ cạnh mã NV, không chiếm thêm cột.
struct MTPersonNameCell: View {
    let rawName: String
    var rankBadge: Int? = nil
    var subtitle: String? = nil
    var fontSize: CGFloat = 14.5

    var body: some View {
        let parsed = Fmt.cleanPerson(rawName)
        VStack(alignment: .leading, spacing: 2.5) {
            HStack(alignment: .firstTextBaseline, spacing: 5) {
                // S14: Bảng đã có mã nhân viên thì bỏ hoàn toàn số thứ tự / Top badge để mã NV đứng đầu rõ thoáng.
                if parsed.code == nil, let rank = rankBadge, (1...3).contains(rank) {
                    Text("Top \(Fmt.int(Double(rank)))")
                        .font(.system(size: 10, weight: .heavy, design: .rounded))
                        .foregroundStyle(rank == 1 ? Palette.mtKpiGreen : Palette.ink)
                        .padding(.horizontal, 5)
                        .padding(.vertical, 1.5)
                        .background(Palette.mtBrandPrimary.opacity(rank == 1 ? 0.16 : 0.09), in: Capsule())
                }
                if let code = parsed.code {
                    Text(code)
                        .font(.system(size: 12, weight: .semibold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Palette.muted)
                }
                Text(parsed.name)
                    .font(.system(size: fontSize, weight: .semibold))
                    .foregroundStyle(Palette.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let subtitle, !subtitle.isEmpty {
                Text(subtitle)
                    .font(.system(size: 11.5, weight: .medium))
                    .foregroundStyle(Palette.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Dữ liệu 1 nhân sự cho Bảng KPI 2 tầng theo người (S5 + S14 — dùng chung cho Sale, CSKH, Marketing).
struct PersonKpiItem: Identifiable, Hashable {
    let id: String
    let rawName: String
    let achieved: Double
    let goal: Double?
    var extraTrailingNote: String? = nil
    let orderQuery: OrderQuery?

    var parsedName: (code: String?, cleanName: String) {
        let p = Fmt.cleanPerson(rawName)
        return (p.code, p.name)
    }
}

/// Bảng KPI 2 tầng theo người (S5 + S14):
/// - Không kéo ngang, BỎ cột số thứ tự (S14 thay phần STT của S5 lần 1).
/// - Tầng trên: Mã NV + Tên đầy đủ (không cắt "…") + Số đã đạt bên phải.
/// - Tầng dưới: Thanh xanh lá đã đạt so với KPI tháng, vạch đứng "KPI thực tế" tới hôm nay, "% KPI tháng" và "KPI …".
/// - Chỉ đỏ chữ khi chậm hơn KPI thực tế. Chưa chia KPI thì ghi "Chưa chia KPI", thanh để trống.
/// - Hàng lẻ nền xanh mờ ~7% và đường kẻ xanh mảnh như S1. Bấm hàng ra danh sách đơn.
struct PersonKpiTableCard: View {
    let title: String
    let monthYM: String
    /// Bản 27: số đạt không phải số cả tháng (kỳ khác Tháng này, đang lọc POS / nhóm đơn): ghi phạm vi này thay chữ "Tháng".
    var phamVi: String? = nil
    let items: [PersonKpiItem]
    var footnote: String? = nil
    var initialLimit: Int = 12

    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var showAll = false

    /// Tỷ lệ ngày đã trôi qua trong tháng `monthYM` ("KPI thực tế" tới hôm nay).
    private var proRataRatio: Double {
        let todayStr = VNDate.string(.now)
        let currentYM = String(todayStr.prefix(7))
        if monthYM < currentYM { return 1.0 }
        if monthYM > currentYM { return 0.0 }
        let endStr = VNDate.monthEnd(monthYM)
        let totalDays = max(1, Int(endStr.suffix(2)) ?? 30)
        let elapsedDays = max(1, min(totalDays, Int(todayStr.suffix(2)) ?? 1))
        return Double(elapsedDays) / Double(totalDays)
    }

    var body: some View {
        let shown = showAll ? items : Array(items.prefix(initialLimit))
        let hasUnassigned = items.contains { ($0.goal ?? 0) <= 0 }

        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                Text(title)
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(Palette.ink)
                Spacer(minLength: 8)
                Text(phamVi ?? "Tháng \(Fmt.monthLabel(monthYM))")
                    .mtFont(.caption)
                    .foregroundStyle(Palette.muted)
            }
            .padding(.horizontal, 16)
            .padding(.top, 15)
            .padding(.bottom, 12)
            .overlay(alignment: .bottom) {
                Rectangle().fill(Palette.mtRowDivider).frame(height: 1)
            }

            if items.isEmpty {
                Text("Chưa có dữ liệu nhân sự trong kỳ này.")
                    .mtFont(.body)
                    .foregroundStyle(Palette.muted)
                    .padding(16)
            } else {
                ForEach(Array(shown.enumerated()), id: \.element.id) { idx, item in
                    if let q = item.orderQuery {
                        DonLink(value: Route.orders(q)) {
                            kpiRow(item: item, index: idx)
                        }
                        .buttonStyle(.bam)
                    } else {
                        kpiRow(item: item, index: idx)
                    }
                }

                if items.count > initialLimit {
                    Button {
                        withAnimation(.snappy(duration: 0.22)) { showAll.toggle() }
                    } label: {
                        Text(showAll ? "Thu gọn" : "Xem tất cả \(Fmt.int(Double(items.count))) người")
                            .font(.system(size: 13.5, weight: .semibold))
                            .foregroundStyle(Palette.mtKpiGreen)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 11)
                    }
                    .buttonStyle(.bam)
                    .overlay(alignment: .bottom) {
                        if hasUnassigned || footnote != nil {
                            Rectangle().fill(Palette.mtRowDivider).frame(height: 0.8)
                        }
                    }
                }

                let note = footnote ?? (hasUnassigned ? "Người chưa có chỉ tiêu cần chia KPI tháng trên web · Vạch đứng là mốc KPI thực tế tới hôm nay." : "Vạch đứng trên thanh là mốc KPI thực tế tới hôm nay.")
                Text(note)
                    .font(.system(size: 11.5, weight: .regular))
                    .foregroundStyle(Palette.muted)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 10)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: MT.rCard, style: .continuous))
        .cardSurface(radius: MT.rCard)
        .dongTruot(shown.map(\.id))
    }

    private func kpiRow(item: PersonKpiItem, index: Int) -> some View {
        let goal = item.goal ?? 0
        let hasGoal = goal > 0
        let ratio = hasGoal ? min(1.0, max(0, item.achieved / goal)) : 0
        let pct = hasGoal ? (item.achieved / goal * 100) : 0
        let proRata = proRataRatio
        let isBehind = hasGoal && proRata > 0 && (item.achieved + 1 < goal * proRata)

        return VStack(alignment: .leading, spacing: 7) {
            // Tầng 1: Mã NV + Tên đầy đủ (không có cột STT, không cắt "…") + Số đã đạt bên phải
            HStack(alignment: .top, spacing: 8) {
                MTPersonNameCell(
                    rawName: item.rawName,
                    rankBadge: index < 3 ? index + 1 : nil,
                    fontSize: 15
                )

                VStack(alignment: .trailing, spacing: 2) {
                    Text(hideMoney ? "•••" : Fmt.short(item.achieved))
                        .font(.system(size: 15, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Palette.ink)
                        .soLan(hideMoney ? "•••" : Fmt.short(item.achieved))
                    if let extra = item.extraTrailingNote, !extra.isEmpty {
                        Text(extra)
                            .font(.system(size: 11, weight: .medium))
                            .foregroundStyle(Palette.muted)
                    }
                }
            }

            // Tầng 2: Thanh tiến độ xanh lá + Vạch đứng KPI thực tế + Nhãn % KPI tháng / KPI ...
            VStack(alignment: .leading, spacing: 5) {
                GeometryReader { geo in
                    let w = max(1, geo.size.width)
                    ZStack(alignment: .leading) {
                        Capsule()
                            .fill(Palette.mtKpiTrack)
                            .frame(height: 6)

                        if hasGoal && ratio > 0 {
                            MocKhiHien { t in
                                Capsule()
                                    .fill(Palette.mtKpiGreen)
                                    .frame(width: max(6, w * ratio) * t, height: 6)
                            }
                        }

                        if hasGoal && proRata > 0 && proRata < 1 {
                            Rectangle()
                                .fill(Palette.ink.opacity(0.62))
                                .frame(width: 1.8, height: 12)
                                .offset(x: min(w - 2, max(0, w * proRata)))
                        }
                    }
                    .frame(height: 12)
                }
                .frame(height: 12)

                HStack(alignment: .firstTextBaseline) {
                    if hasGoal {
                        if isBehind {
                            Text("\(Fmt.pct0(pct)) · chậm hơn KPI thực tế")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundStyle(Palette.bad)
                        } else {
                            Text("\(Fmt.pct0(pct)) KPI tháng")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundStyle(Palette.mtKpiGreen)
                        }
                        Spacer(minLength: 8)
                        Text("KPI \(hideMoney ? "•••" : Fmt.short(goal))")
                            .font(.system(size: 12, weight: .medium))
                            .monospacedDigit()
                            .foregroundStyle(Palette.muted)
                    } else {
                        Text("Chưa chia KPI")
                            .font(.system(size: 12, weight: .regular))
                            .foregroundStyle(Palette.muted)
                        Spacer(minLength: 0)
                    }
                }
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 11)
        .contentShape(.rect)
        .mtGreenRow(index: index, showTop: false, showBottom: true)
        .dongThu(index)
    }
}
