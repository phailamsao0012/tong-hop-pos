import SwiftUI

// MARK: - S1 & S5: Ranh Giới Hàng Kẻ Mảnh + Xanh Lá Mờ (~7%, Không Dùng Xám) & Bảng KPI 2 Tầng Theo Người

extension View {
    /// Kiểu ranh giới giữa các hàng anh Vũ chốt 16/12 16h51 (S1.4):
    /// Đường kẻ mảnh xanh lá nhạt (#186932 sáng / #7dbe34 tối) + hàng lẻ tô xanh lá mờ trong suốt (~7%), KHÔNG dùng xám.
    func mtGreenRow(index: Int, showTop: Bool = false, showBottom: Bool = true) -> some View {
        self
            .background(index % 2 == 1 ? Palette.mtRowStripe : Color.clear)
            .overlay(alignment: .top) {
                if showTop {
                    Rectangle().fill(Palette.mtRowDivider).frame(height: 0.8)
                }
            }
            .overlay(alignment: .bottom) {
                if showBottom {
                    Rectangle().fill(Palette.mtRowDivider).frame(height: 0.8)
                }
            }
    }
}

/// Dữ liệu 1 nhân sự cho Bảng KPI 2 tầng theo người (S5 — dùng chung cho Sale, CSKH, Marketing).
struct PersonKpiItem: Identifiable, Hashable {
    let id: String
    let rawName: String
    let achieved: Double
    let goal: Double?
    let orderQuery: OrderQuery?

    /// Tách mã nhân viên ("NV901") và họ tên hiển thị gọn 1 dòng ("Lê Thị Mai") giống mẫu s5-bang-kpi.png.
    var parsedName: (code: String?, cleanName: String) {
        let trimmed = rawName.trimmingCharacters(in: .whitespacesAndNewlines)
        var code: String? = nil
        var rest = trimmed

        if let dashRange = rest.range(of: #"^(NV\d+)\s*[-·:]\s*"#, options: [.regularExpression, .caseInsensitive]) {
            let prefix = String(rest[dashRange])
            if let codeMatch = prefix.range(of: #"NV\d+"#, options: [.regularExpression, .caseInsensitive]) {
                code = String(prefix[codeMatch]).uppercased()
            }
            rest = String(rest[dashRange.upperBound...]).trimmingCharacters(in: .whitespaces)
        } else if let trailRange = rest.range(of: #"\s*[-·]\s*(NV\d+)$"#, options: [.regularExpression, .caseInsensitive]) {
            let suffix = String(rest[trailRange])
            if let codeMatch = suffix.range(of: #"NV\d+"#, options: [.regularExpression, .caseInsensitive]) {
                code = String(suffix[codeMatch]).uppercased()
            }
            rest = String(rest[..<trailRange.lowerBound]).trimmingCharacters(in: .whitespaces)
        }

        // Bỏ hậu tố bộ phận lặp lại ở cuối tên ("SALE", "CSKH", "MKT") để tên 1 dòng thoáng sạch như mẫu S5.
        rest = rest.replacingOccurrences(
            of: #"\s+(LEADER\s+)?(SALE|CSKH|MKT|VĐ)$"#,
            with: "",
            options: [.regularExpression, .caseInsensitive]
        ).trimmingCharacters(in: .whitespaces)

        return (code, rest.isEmpty ? trimmed : rest)
    }
}

/// Bảng KPI 2 tầng theo người (S5 — Artifact DaA79X7gm1doV45w6oFKfW / s5-bang-kpi.png):
/// - Không kéo ngang.
/// - Tầng trên: STT, Mã NV, Tên (1 dòng, dài cắt "…"), Số đã đạt bên phải.
/// - Tầng dưới: Thanh xanh lá đã đạt so với KPI tháng, vạch đứng "KPI thực tế" tới hôm nay, "% KPI tháng" và "KPI … tr".
/// - Chỉ đỏ chữ khi chậm hơn KPI thực tế. Chưa chia KPI thì ghi "Chưa chia KPI", thanh để trống.
/// - Hàng lẻ nền xanh mờ ~7% và đường kẻ xanh mảnh như S1. Bấm hàng ra danh sách đơn.
struct PersonKpiTableCard: View {
    let title: String
    let monthYM: String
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
                Text("Tháng \(Fmt.monthLabel(monthYM))")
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
                        NavigationLink(value: Route.orders(q)) {
                            kpiRow(item: item, index: idx)
                        }
                        .buttonStyle(.plain)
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
                    .buttonStyle(.plain)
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
        .cardSurface(radius: MT.rCard)
    }

    private func kpiRow(item: PersonKpiItem, index: Int) -> some View {
        let parsed = item.parsedName
        let goal = item.goal ?? 0
        let hasGoal = goal > 0
        let ratio = hasGoal ? min(1.0, max(0, item.achieved / goal)) : 0
        let pct = hasGoal ? (item.achieved / goal * 100) : 0
        let proRata = proRataRatio
        let isBehind = hasGoal && proRata > 0 && (item.achieved + 1 < goal * proRata)

        return VStack(alignment: .leading, spacing: 7) {
            // Tầng 1: STT + Mã NV + Tên (1 dòng, cắt "…") + Số đã đạt bên phải
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text("\(index + 1)")
                    .font(.system(size: 12.5, weight: .medium, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(Palette.muted)
                    .frame(width: 20, alignment: .leading)

                if let code = parsed.code {
                    Text(code)
                        .font(.system(size: 13.5, weight: .regular, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Palette.muted)
                }

                Text(parsed.cleanName)
                    .font(.system(size: 15, weight: .medium))
                    .foregroundStyle(Palette.ink)
                    .lineLimit(1)
                    .truncationMode(.tail)

                Spacer(minLength: 8)

                Text(hideMoney ? "•••" : Fmt.short(item.achieved))
                    .font(.system(size: 15, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(Palette.ink)
            }

            // Tầng 2: Thanh tiến độ xanh lá + Vạch đứng KPI thực tế + Nhãn % KPI tháng / KPI ... tr
            VStack(alignment: .leading, spacing: 5) {
                GeometryReader { geo in
                    let w = max(1, geo.size.width)
                    ZStack(alignment: .leading) {
                        Capsule()
                            .fill(Palette.mtKpiTrack)
                            .frame(height: 6)

                        if hasGoal && ratio > 0 {
                            Capsule()
                                .fill(Palette.mtKpiGreen)
                                .frame(width: max(6, w * ratio), height: 6)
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
            .padding(.leading, 26)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 11)
        .contentShape(.rect)
        .mtGreenRow(index: index, showTop: false, showBottom: true)
    }
}
