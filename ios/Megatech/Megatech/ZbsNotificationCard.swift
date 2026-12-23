import SwiftUI
import UIKit

// MARK: - Linh Kiện Dùng Chung G2.4 (S6 & S9.4): Thẻ Thông Báo Kiểu Tin Zalo ZBS Màu Xanh Lá MEGATECH (#186932 / tối #7dbe34)
// Trích xuất chuẩn 1:1 từ video Zalo ZBS anh Vũ đính kèm + hình s6-the-thong-bao.png:
// - Dòng mũ trên đỉnh thẻ: icon vuông bo góc xanh lá + "MEGATECH <loại tin>" + dấu mũi tên ›
// - Hàng thương hiệu trong thân thẻ: logo chữ M xanh lá + MEGATECH + nút ••• tròn góc phải
// - Tiêu đề IN HOA đậm (tối đa 2 dòng) + 1 câu giải thích phạm vi
// - Bảng tối đa 5 dòng: nhãn bên trái, giá trị đậm bên phải (kẻ mảnh xanh nhạt + hàng lẻ xanh mờ ~7%, đỏ chỉ cho số vượt ngưỡng)
// - 1 nút chính full-width nền xanh lá (mở đúng màn trong app, giữ bộ lọc) + 1 nút phụ ("Xem chi tiết" / "Ghi cuộc gọi")
// - Giờ gửi nhỏ ở góc dưới phải; ngắn gọn, nhìn thấy trọn vẹn không cần bấm bung mở.

struct ZbsCardRowItem: Codable, Hashable, Identifiable {
    var id: String { "\(label)|\(value)" }
    let label: String
    let value: String
    var alert: Bool? = nil
    var sensitive: Bool? = nil
}

struct ZbsCardData: Codable, Hashable, Identifiable {
    var id: String { "\(senderTag)|\(title)|\(timeText ?? "")" }
    let senderTag: String
    let title: String
    let intro: String
    let rows: [ZbsCardRowItem]
    let primaryTitle: String
    let primaryAction: String
    var secondaryTitle: String? = nil
    var secondaryAction: String? = nil
    var pushSummary: String? = nil
    var timeText: String? = nil
    /// Build 21 (E): thẻ báo cáo đủ mục; không có thì vẽ thẻ 5 dòng như Build 20.
    var baoCao: BaoCao? = nil
    /// Build 21 (C9): thẻ được chuyển tiếp từ bot nào.
    var chuyenTu: BaoCaoChuyenTu? = nil
}

struct MTZbsNotificationCard: View {
    let card: ZbsCardData
    var showTopTimePill: Bool = false
    var onAction: (String) -> Void

    @Environment(\.colorScheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicType
    @AppStorage("thp_hide_money") private var hideMoney = false

    private var brandGreen: Color {
        scheme == .dark ? Color(hex: 0x7DBE34) : Color(hex: 0x186932)
    }

    private var primaryBtnBg: Color {
        scheme == .dark ? Color(hex: 0x237B3F) : Color(hex: 0x186932)
    }

    private var capBg: Color {
        scheme == .dark ? Color(hex: 0x1A2921) : Color(hex: 0xF6FAF7)
    }

    private var secondaryBtnBg: Color {
        scheme == .dark ? Color(hex: 0x1F2F26) : Color(hex: 0xF1F6F3)
    }

    private var cardBorder: Color {
        scheme == .dark ? Color(hex: 0x7DBE34).opacity(0.28) : Color(hex: 0x186932).opacity(0.16)
    }

    var body: some View {
        let shownRows = Array(card.rows.prefix(5))
        VStack(alignment: .trailing, spacing: 6) {
            if showTopTimePill, let t = card.timeText, !t.isEmpty {
                Text("\(t) Hôm nay")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(scheme == .dark ? Color.white.opacity(0.85) : Color.white)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 3.5)
                    .background(ZaloTheme.statusPillFill(scheme), in: Capsule())
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.bottom, 2)
            }

            VStack(alignment: .leading, spacing: 0) {
                // 1. Dòng mũ trên: "MEGATECH gửi <loại tin>" + dấu mũi tên ›
                Button {
                    onAction(card.primaryAction)
                } label: {
                    HStack(spacing: 9) {
                        RoundedRectangle(cornerRadius: 6, style: .continuous)
                            .fill(brandGreen)
                            .frame(width: 24, height: 24)
                            .overlay {
                                Image(systemName: "text.justify.left")
                                    .font(.system(size: 11, weight: .bold))
                                    .foregroundStyle(.white)
                            }
                        (Text("MEGATECH ").fontWeight(.bold) + Text(card.senderTag).fontWeight(.medium))
                            .font(.system(size: 13))
                            .foregroundStyle(Palette.ink)
                            .fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: 6)
                        Image(systemName: "chevron.right")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(Palette.muted)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(capBg)
                }
                .buttonStyle(.plain)

                Rectangle()
                    .fill(cardBorder)
                    .frame(height: 0.9)

                // 2. Thân thẻ chính
                VStack(alignment: .leading, spacing: 10) {
                    // Logo M MEGATECH + nút •••
                    HStack(spacing: 8) {
                        RoundedRectangle(cornerRadius: 7, style: .continuous)
                            .fill(brandGreen)
                            .frame(width: 26, height: 26)
                            .overlay {
                                Text("M")
                                    .font(.system(size: 14, weight: .heavy, design: .rounded))
                                    .foregroundStyle(.white)
                            }
                        Text("MEGATECH")
                            .font(.system(size: 14, weight: .heavy, design: .rounded))
                            .foregroundStyle(brandGreen)
                        Spacer(minLength: 6)
                        Menu {
                            Button {
                                onAction(card.primaryAction)
                            } label: {
                                Label(card.primaryTitle, systemImage: "arrow.up.right.square")
                            }
                            if let secTitle = card.secondaryTitle, !secTitle.isEmpty {
                                Button {
                                    onAction(card.secondaryAction ?? card.primaryAction)
                                } label: {
                                    Label(secTitle, systemImage: "list.bullet.rectangle")
                                }
                            }
                        } label: {
                            Circle()
                                .fill(secondaryBtnBg)
                                .frame(width: 28, height: 28)
                                .overlay {
                                    Image(systemName: "ellipsis")
                                        .font(.system(size: 12, weight: .bold))
                                        .foregroundStyle(Palette.muted)
                                }
                        }
                    }

                    // Tiêu đề IN HOA, tối đa 2 dòng
                    Text(card.title.uppercased())
                        .font(.subheadline.weight(.heavy))
                        .foregroundStyle(Palette.ink)
                        .lineLimit(2)
                        .fixedSize(horizontal: false, vertical: true)

                    // 1 câu giải thích phạm vi
                    if !card.intro.isEmpty {
                        Text(card.intro)
                            .font(.footnote)
                            .foregroundStyle(Palette.muted)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    // Bảng tối đa 5 dòng nhãn & giá trị (tự chuyển dọc khi cỡ chữ trợ năng rất lớn để không vỡ)
                    VStack(spacing: 0) {
                        ForEach(Array(shownRows.enumerated()), id: \.offset) { idx, row in
                            let valText = maskedValueIfNeeded(row)
                            Group {
                                if dynamicType.isAccessibilitySize {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(row.label)
                                            .font(.footnote)
                                            .foregroundStyle(Palette.muted)
                                        Text(valText)
                                            .font(.footnote.weight(.bold))
                                            .foregroundStyle(row.alert == true ? Palette.bad : Palette.ink)
                                    }
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                } else {
                                    HStack(alignment: .top, spacing: 10) {
                                        Text(row.label)
                                            .font(.footnote)
                                            .foregroundStyle(Palette.muted)
                                            .fixedSize(horizontal: true, vertical: false)
                                        Text(valText)
                                            .font(.system(.footnote, design: .rounded).weight(.bold))
                                            .monospacedDigit()
                                            .foregroundStyle(row.alert == true ? Palette.bad : Palette.ink)
                                            .frame(maxWidth: .infinity, alignment: .trailing)
                                            .multilineTextAlignment(.trailing)
                                            .fixedSize(horizontal: false, vertical: true)
                                    }
                                }
                            }
                            .padding(.horizontal, 8)
                            .padding(.vertical, 7.5)
                            .mtGreenRow(index: idx, showTop: idx == 0, showBottom: idx == shownRows.count - 1)
                        }
                    }

                    // 1 nút chính nền xanh lá + 1 dòng nút phụ "Xem chi tiết" / "Ghi cuộc gọi"
                    VStack(spacing: 6) {
                        Button {
                            onAction(card.primaryAction)
                        } label: {
                            Text(card.primaryTitle)
                                .font(.subheadline.weight(.bold))
                                .foregroundStyle(.white)
                                .frame(maxWidth: .infinity, minHeight: 40)
                                .background(primaryBtnBg, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        }
                        .buttonStyle(.plain)

                        let secLabel = (card.secondaryTitle?.isEmpty == false) ? card.secondaryTitle! : "Xem chi tiết"
                        Button {
                            onAction(card.secondaryAction ?? card.primaryAction)
                        } label: {
                            Text(secLabel)
                                .font(.footnote.weight(.semibold))
                                .foregroundStyle(Palette.ink)
                                .frame(maxWidth: .infinity, minHeight: 33)
                                .background(secondaryBtnBg, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(.top, 2)
                }
                .padding(14)
                .background(Palette.card)
            }
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .strokeBorder(cardBorder, lineWidth: 1)
            }

            if let t = card.timeText, !t.isEmpty {
                Text(t)
                    .font(.caption2.weight(.medium))
                    .monospacedDigit()
                    .foregroundStyle(Palette.muted)
                    .padding(.trailing, 4)
            }
        }
        .accessibilityElement(children: .contain)
    }

    private func maskedValueIfNeeded(_ row: ZbsCardRowItem) -> String {
        let lower = row.label.lowercased()
        if lower.contains("điện thoại") || lower.contains("sđt") {
            return Fmt.maskedPhone(row.value)
        }
        if hideMoney && (lower.contains("doanh thu") || lower.contains("doanh số") || lower.contains("ds ") || row.value.contains(" tr") || row.value.contains(" tỷ")) {
            return "••• tr"
        }
        return row.value
    }
}

/// P9 (17/12/2026): Băng báo rõ khi thẻ thông báo vừa chuyển bộ lọc POS / Kỳ của tab, có nút "Về bộ lọc cũ" 1 chạm.
struct NotificationFilterNoticeBanner: View {
    @Environment(AppNav.self) private var nav: AppNav?

    var body: some View {
        if let nav, let notice = nav.filterNotice {
            HStack(spacing: 8) {
                Image(systemName: "line.3.horizontal.decrease.circle.fill")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(Palette.mtKpiGreen)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Đang lọc từ thẻ thông báo: \(notice.summary)")
                        .font(.system(size: 12.5, weight: .bold))
                        .foregroundStyle(Palette.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Text("Bộ lọc cũ vẫn được nhớ để quay về ngay.")
                        .font(.system(size: 11))
                        .foregroundStyle(Palette.muted)
                }
                Spacer(minLength: 4)
                Button {
                    withAnimation(.snappy(duration: 0.2)) { nav.revertFilterNotice() }
                } label: {
                    Text("Về bộ lọc cũ")
                        .font(.system(size: 11.5, weight: .bold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(Palette.mtKpiGreen, in: Capsule())
                }
                .buttonStyle(.plain)
                Button {
                    withAnimation(.snappy(duration: 0.18)) { nav.filterNotice = nil }
                } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundStyle(Palette.muted)
                        .frame(width: 26, height: 26)
                }
                .buttonStyle(.plain)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 9)
            .background(Palette.mtRowStripe, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .strokeBorder(Palette.mtKpiGreen.opacity(0.35), lineWidth: 1)
            }
        }
    }
}

// MARK: - Bộ Định Tuyến Khi Bấm Nút Trên Thẻ Thông Báo ZBS (P9: Không Âm Thầm Đổi Bộ Lọc Toàn App)

enum ZbsActionRouter {
    private static func parsePeriod(_ raw: String?) -> Period? {
        guard let raw else { return nil }
        switch raw {
        case "today": return .today
        case "yesterday": return .yesterday
        case "week", "7d": return .week
        case "month": return .month
        default: return nil
        }
    }

    @MainActor private static func applyRootTabFilterIfNeeded(targetPeriod: Period?, targetPos: String?, isOpsTab: Bool = false, nav: AppNav) {
        let oldPeriod = nav.period
        let oldOpsPeriod = nav.opsPeriod
        let oldPos = nav.pos
        let activeOldPeriod = isOpsTab ? oldOpsPeriod : oldPeriod
        let nextPeriod = targetPeriod ?? activeOldPeriod
        let nextPos = targetPos ?? oldPos
        guard nextPeriod != activeOldPeriod || nextPos != oldPos else { return }
        nav.period = nextPeriod
        if isOpsTab || targetPeriod != nil {
            nav.opsPeriod = nextPeriod
        }
        nav.pos = nextPos
        let posLabel = nextPos.isEmpty ? "Mọi POS" : (PosBreakdown.short[nextPos] ?? PosBreakdown.names[nextPos] ?? nextPos)
        nav.filterNotice = AppNav.FilterNotice(
            summary: "\(posLabel) · \(nextPeriod.title)",
            previousPeriod: oldPeriod,
            previousOpsPeriod: oldOpsPeriod,
            previousPos: oldPos
        )
    }

    @MainActor static func handle(_ action: String, nav: AppNav, openCallLogger: ((API.CustomerSearchHit?) -> Void)? = nil) {
        let trimmed = action.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let comps = URLComponents(string: trimmed) else {
            nav.main = .overview
            return
        }
        let host = (comps.host ?? "").lowercased()
        let q: [String: String] = Dictionary(
            (comps.queryItems ?? []).map { ($0.name, $0.value ?? "") },
            uniquingKeysWith: { _, b in b }
        )
        // C5 (Build 21): có `ngay` thì kỳ là đúng ngày đó (tháng: từ ngày 1 tới `ngay`).
        let requestedPeriod: Period? = q["ngay"].map { BaoCaoLink.period(raw: q["period"], ngay: $0) } ?? parsePeriod(q["period"])
        let requestedPos: String? = {
            guard let pos = q["pos"], !pos.isEmpty else { return nil }
            return pos == "all" ? "" : pos
        }()

        switch host {
        case "van-don", "ops":
            applyRootTabFilterIfNeeded(targetPeriod: requestedPeriod, targetPos: requestedPos, isOpsTab: true, nav: nav)
            nav.ordersPath = []
            nav.main = .ops
        case "cskh":
            // Ghi cuộc gọi mở hộp riêng, không cần đổi bộ lọc toàn app; chỉ đổi nếu mở thẳng tab CSKH có lọc riêng.
            if q["log"] != "1" {
                applyRootTabFilterIfNeeded(targetPeriod: requestedPeriod, targetPos: requestedPos, nav: nav)
            }
            nav.cskhPath = []
            nav.main = .cskh
            if q["log"] == "1" {
                let prefill: API.CustomerSearchHit? = {
                    guard let ref = q["ref"], !ref.isEmpty else { return nil }
                    return API.CustomerSearchHit(
                        ref: ref,
                        posId: q["posId"] ?? "sieu-vo-gao",
                        posName: q["posName"] ?? "Siêu Vô Gạo",
                        name: q["name"] ?? "Khách hàng",
                        maskedPhone: Fmt.maskedPhone(q["phone"] ?? ""),
                        assignedName: nil,
                        orderCount: 1,
                        totalNet: 0,
                        lastOrderId: nil,
                        lastOrderAt: nil
                    )
                }()
                openCallLogger?(prefill)
            }
        case "sale":
            // P9: Đẩy màn con với kỳ/POS riêng của thẻ, KHÔNG ghi đè nav.period / nav.pos toàn app.
            let p = requestedPeriod ?? nav.period
            let pos = requestedPos ?? nav.pos
            nav.main = .overview
            nav.overviewPath = [.dept(.sale, period: p, pos: pos, product: nav.product)]
        case "sale-team" where !(q["team"] ?? "").isEmpty:
            // C6 (chốt 22/12): có mã team thì mở bảng nhân viên lọc đúng team.
            nav.main = .overview
            nav.overviewPath = [.baoCao(den: trimmed, title: q["title"] ?? "Bảng nhân viên")]
        case "sale-team":
            let p = requestedPeriod ?? nav.period
            let pos = requestedPos ?? nav.pos
            nav.main = .overview
            nav.overviewPath = [.dept(.sale, period: p, pos: pos, product: nav.product, page: "compare")]
        case "mkt", "marketing":
            applyRootTabFilterIfNeeded(targetPeriod: requestedPeriod, targetPos: requestedPos, nav: nav)
            nav.main = .overview
            nav.overviewPath = [.dept(.mkt, period: nav.period, pos: nav.pos, product: nav.product)]
        case "viec":
            // C6: mở phòng Bot Nhắc việc trong tab Tin nhắn; chưa có phòng thì trang báo một câu.
            if let room = ChatStore.shared.rooms.first(where: { $0.bot == "viec" }) {
                nav.main = .chat
                ChatStore.shared.openRoomId = room.id
            } else {
                nav.main = .overview
                nav.overviewPath = [.baoCao(den: trimmed, title: "")]
            }
        case "tong-quan", "nhan-vien", "don", "hang":
            // C6 (Build 21): trang chi tiết mang ngày và POS của thẻ, không đổi bộ lọc chung.
            nav.main = .overview
            nav.overviewPath = [.baoCao(den: trimmed, title: q["title"] ?? "")]
        case "unconfirmed":
            // P9: Mở thẳng danh sách đơn chờ xác nhận theo phạm vi của thẻ, giữ nguyên bộ lọc chung của app.
            let p = requestedPeriod ?? .month
            let r = p.range
            let scopedPos = requestedPos ?? nav.pos
            let ids = scopedPos.isEmpty ? [] : [scopedPos]
            nav.main = .ops
            nav.ordersPath = [.orders(OrderQuery(start: r.0, end: r.1, posIds: ids, group: "unconfirmed", basis: "created", title: "Đơn mới chờ xác nhận"))]
        default:
            applyRootTabFilterIfNeeded(targetPeriod: requestedPeriod, targetPos: requestedPos, nav: nav)
            nav.overviewPath = []
            nav.main = .overview
        }
    }
}
