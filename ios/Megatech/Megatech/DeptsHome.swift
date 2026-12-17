import SwiftUI

/// Danh bạ 5 phòng ban theo chuỗi giá trị (Marketing → Sale → CSKH → Vận đơn → Nhân sự),
/// chuẩn Service Hub của các ứng dụng Ngân hàng / Fintech lớn. Phòng CSKH chuyển sang tab CSKH riêng (S2.7).
struct DeptsHome: View {
    @Environment(AuthModel.self) private var auth
    @Environment(SatelliteCenter.self) private var satellites
    @Environment(AppNav.self) private var nav

    var body: some View {
        @Bindable var nav = nav
        NavigationStack(path: $nav.deptsPath) {
            DeptsListBody()
                .appRoutes()
                .refreshable { await satellites.refresh(maxAge: 0) }
        }
    }
}

/// Bản mở từ tab Thêm / Tổng quan (nằm trong NavigationStack sẵn có).
struct DeptsPushedView: View {
    @Environment(SatelliteCenter.self) private var satellites
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: MT.cardGap) {
                ChildHeader(title: "Phòng ban")
                DeptsCardsContent()
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 24)
        }
        .background(Palette.bg)
        .childChrome()
        .refreshable { await satellites.refresh(maxAge: 0) }
    }
}

private struct DeptsListBody: View {
    var body: some View {
        TabPage(
            title: "Phòng ban",
            greeting: "TRUNG TÂM ĐIỀU HÀNH BỘ PHẬN",
            subtitle: "Chọn phòng ban để theo dõi tiến độ KPI tháng, xếp hạng nhân sự và nghiệp vụ chuyên sâu.",
            actions: []
        ) {
            DeptsCardsContent()
        }
    }
}

private struct DeptsCardsContent: View {
    @Environment(AuthModel.self) private var auth
    @Environment(SatelliteCenter.self) private var satellites

    var body: some View {
        let list = auth.me.map { DeptEntry.all(for: $0, hrBadge: satellites.hrBadge, hrDown: satellites.hrDown) } ?? []
        if list.isEmpty {
            ContentUnavailableView(
                "Chưa được cấp quyền",
                systemImage: "lock.fill",
                description: Text("Tài khoản này chưa được cấp quyền xem phòng ban nào.")
            )
        } else {
            ForEach(Array(list.enumerated()), id: \.element.id) { i, entry in
                DeptCard(entry: entry)
                    .modifier(StaggerIn(index: i))
            }
        }
    }
}

/// Một phòng ban trong tab Phòng ban (thứ tự chuỗi giá trị: Marketing → Sale → CSKH → Vận đơn → Nhân sự).
struct DeptEntry: Identifiable {
    let id: String
    let title: String
    let caption: String
    let icon: String
    let tint: Color
    let route: Route
    var badge = 0
    var down = false

    static func all(for me: API.Me, hrBadge: Int, hrDown: Bool = false) -> [DeptEntry] {
        var r: [DeptEntry] = []

        // 1. Marketing — Tạo nguồn số & CPQC / ROAS
        if me.canView("mkt-roas") {
            r.append(DeptEntry(
                id: "mkt",
                title: "Marketing",
                caption: "Chi phí quảng cáo, tỷ suất ROAS, số điện thoại về, tiến độ KPI tháng & xếp hạng Marketer",
                icon: CompanyDept.mkt.icon,
                tint: CompanyDept.mkt.tint,
                route: .dept(.mkt)
            ))
        }

        // 2. Sale — Chuyển đổi số mới thành đơn chốt
        let sale = SALE_PAGES.filter { me.canView($0.id) }
        if !sale.isEmpty {
            r.append(DeptEntry(
                id: "sale",
                title: "Sale",
                caption: "Tiến độ KPI tháng, xếp hạng tỷ lệ chốt 4 cấp màu, độ phủ data được chia & nhịp chốt trong ca",
                icon: CompanyDept.sale.icon,
                tint: CompanyDept.sale.tint,
                route: .dept(.sale)
            ))
        }

        // 3. CSKH — Chuyển về tab CSKH riêng ở thanh dưới (S2.7), Phòng ban giữ đường dẫn mở thẳng sang tab CSKH
        let cskh = CSKH_PAGES.filter { me.canView($0.id) }
        if !cskh.isEmpty || me.canSeeCskhTab {
            r.append(DeptEntry(
                id: "cskh",
                title: "CSKH",
                caption: "Chuyển thẳng sang tab CSKH: Ghi cuộc gọi, hẹn gọi lại, khách đang cầm, KPI & bảng mua lần đầu",
                icon: CompanyDept.cskh.icon,
                tint: CompanyDept.cskh.tint,
                route: .dept(.cskh)
            ))
        }

        // 4. Vận đơn — Xác nhận, gửi hàng & kiểm soát hoàn
        if me.canView("van-don") {
            r.append(DeptEntry(
                id: "vandon",
                title: "Vận đơn",
                caption: "Tỷ lệ hoàn 4 cấp màu, năng suất người gọi xác nhận đơn, lý do chưa xác nhận được & đối soát hoàn",
                icon: CompanyDept.vandon.icon,
                tint: CompanyDept.vandon.tint,
                route: .dept(.vandon)
            ))
        }

        // 5. Nhân sự — Đội ngũ, cơ cấu tổ chức & phê duyệt
        if me.canView("people") {
            r.append(DeptEntry(
                id: "hr",
                title: "Nhân sự",
                caption: "Tổng quan quân số, danh bạ hồ sơ, sơ đồ tổ chức, phễu tuyển dụng & duyệt thay đổi",
                icon: "person.crop.rectangle.stack.fill",
                tint: Palette.mtRolePurpleInk,
                route: .hr(""),
                badge: hrBadge,
                down: hrDown
            ))
        }

        return r
    }
}

/// Thẻ phòng ban chuẩn Banking / Fintech Hub (V3.0):
/// Thanh dọc 4pt màu nhận diện bộ phận, IconSquare 42pt, tiêu đề đậm + huy hiệu trạng thái, mô tả 2 dòng rõ ràng và mũi tên điều hướng.
struct DeptCard: View {
    let entry: DeptEntry
    @Environment(AppNav.self) private var nav: AppNav?
    @Environment(AuthModel.self) private var auth: AuthModel?

    var body: some View {
        Group {
            if entry.id == "cskh", auth?.me?.canSeeCskhTab == true, let nav {
                Button {
                    nav.main = .cskh
                } label: {
                    cardBody
                }
                .buttonStyle(MTPressStyle())
            } else {
                NavigationLink(value: entry.route) {
                    cardBody
                }
                .buttonStyle(MTPressStyle())
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(entry.title). \(entry.caption)")
    }

    private var cardBody: some View {
            HStack(alignment: .center, spacing: 0) {
                RoundedRectangle(cornerRadius: 2, style: .continuous)
                    .fill(entry.tint)
                    .frame(width: 4)
                    .padding(.vertical, 12)
                    .padding(.leading, 2)

                HStack(alignment: .center, spacing: 13) {
                    IconSquare(entry.icon, tint: entry.tint, size: 42)

                    VStack(alignment: .leading, spacing: 4) {
                        HStack(alignment: .center, spacing: 8) {
                            Text(entry.title)
                                .font(.system(size: 16, weight: .bold))
                                .foregroundStyle(Palette.ink)
                                .lineLimit(1)

                            if entry.down {
                                HStack(spacing: 3.5) {
                                    Image(systemName: "exclamationmark.triangle.fill")
                                        .font(.system(size: 9.5, weight: .bold))
                                    Text("Mất kết nối")
                                        .font(.system(size: 11, weight: .bold, design: .rounded))
                                }
                                .foregroundStyle(Palette.mtWarningInk)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 3)
                                .background(Palette.warnSoft, in: Capsule())
                            } else if entry.badge > 0 {
                                Text("\(entry.badge) chờ duyệt")
                                    .font(.system(size: 11, weight: .bold, design: .rounded))
                                    .monospacedDigit()
                                    .foregroundStyle(Palette.bad)
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 3)
                                    .background(Palette.badSoft, in: Capsule())
                            }

                            Spacer(minLength: 0)
                        }

                        Text(entry.caption)
                            .font(.system(size: 12.5, weight: .regular))
                            .foregroundStyle(Palette.muted)
                            .lineLimit(3)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    Image(systemName: "chevron.right")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundStyle(Palette.muted)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 14)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .cardSurface()
            .contentShape(.rect(cornerRadius: MT.rCard))
    }
}

extension SatelliteCenter {
    /// Việc chờ của phần Nhân sự (yêu cầu thay đổi chờ duyệt); 0 khi mất kết nối web nhân sự.
    var hrBadge: Int { modules.first { $0.id == "hr" && !$0.down }.map { max(0, $0.badge ?? 0) } ?? 0 }
    /// Trạng thái mất kết nối của web vệ tinh Nhân sự.
    var hrDown: Bool { modules.first { $0.id == "hr" }?.down == true }
}
