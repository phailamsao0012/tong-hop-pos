import SwiftUI

/// Thanh dưới 5 mục (anh Vũ 10/10/2026, học cách xếp của app lớn): Trang chủ ngoài cùng bên trái (việc cần xử lý hôm nay, lối tắt),
/// Đơn hàng (đơn mọi POS theo từng bước), Tổng quan ở giữa và là mặc định (4 bộ phận; chạm bộ phận nào mở chi tiết bộ phận đó),
/// Phòng ban (danh bạ các phòng), Thêm ngoài cùng bên phải (tiện ích, Cài đặt). Thông báo ở nút chuông thanh đầu, không chiếm ô.
/// Mở app vào tab cuối cùng đang xem (kế hoạch 1.4; đổi ở Thêm › Cài đặt trên máy này › Mở app vào).
enum AppTab: String, Hashable {
    case home, cskh, orders, overview, depts, more
    case chat, contacts
    /// Build 21: Sale và MKT thành mục riêng ở thanh dưới.
    case sale, mkt
    var isReport: Bool { self == .home || self == .cskh || self == .orders || self == .overview || self == .depts || self == .sale || self == .mkt }
}
/// Thanh dưới Build 21 (anh Vũ chốt kiểu 2, 22/12/2026), 7 mục theo thứ tự: Tổng quan · Sale · CSKH · MKT · Vận đơn · Tin nhắn · Khác.
/// Mục bộ phận nào tài khoản không xem được thì ẩn (quyền trang bộ phận đang có, xem RootTabs.barItems).
enum MainTab: Hashable { case home, overview, sale, cskh, mkt, ops, chat, more }

/// Tab đang mở, đường đi trong từng tab (mỗi tab giữ trang đang xem của riêng nó), kỳ, POS và nhóm đơn dùng chung (kế hoạch 1.4).
/// Tất cả nhớ giữa các lần mở app (NavMemory.swift); trang một đơn, một khách thì không.
@Observable final class AppNav {
    struct FilterNotice: Equatable {
        let summary: String
        let previousPeriod: Period
        let previousOpsPeriod: Period
        let previousPos: String
    }

    var tab: AppTab = .overview
    /// Kỳ, POS ("" = tất cả), nhóm đơn (bảng NhomDon) chung: Tổng quan mở mặc định kỳ Hôm nay (S2.1).
    var period: Period = .today
    /// Q3 (17/12/2026): Kỳ riêng của tab Vận đơn (mặc định mở Tháng này theo S3.1, nhưng khi bấm nút trên thẻ thông báo ZBS thì phải đổi đúng theo kỳ của thẻ).
    var opsPeriod: Period = .month
    /// Bản 26 F13: đổi cửa hàng mà nhóm đơn đang chọn không có ở cửa hàng mới thì về "Tất cả sản phẩm".
    var pos = "" { didSet { if pos != oldValue { let p = NhomDon.chuan(product, pos: pos); if p != product { product = p } } } }
    /// P9 (17/12/2026): Khi bấm nút trên thẻ thông báo làm đổi bộ lọc của tab đích, hiện băng báo rõ + cho hoàn tác 1 chạm.
    var filterNotice: FilterNotice?
    var hrUnit: HrUnit?
    var product = "all"
    var homePath: [Route] = []
    var cskhPath: [Route] = []
    /// Build 21: đường đi riêng của mục Sale và mục MKT (trang gốc là trang bộ phận).
    var salePath: [Route] = []
    var mktPath: [Route] = []
    var ordersPath: [Route] = []
    var overviewPath: [Route] = []
    var deptsPath: [Route] = []
    var morePath: [Route] = []
    /// Cuộn tab Tổng quan tới một bảng (id = CompanyDept.rawValue); dùng cho lượt tự xem thử của bản Debug.
    var overviewScroll: String?
    /// Mở hộp Ghi cuộc gọi CSKH qua liên kết nội bộ (`megatech://cskh?log=1` hoặc thẻ ZBS).
    var callLogTrigger = 0
    var callLogPrefill: API.CustomerSearchHit?
    var callLogInitialQuery = ""
    var callLogDismissKeyboard = false
    var localCallReloadTrigger = 0
    var chatOpenToolsOnAppear = false
    var chatPendingAction = ""
    var chatActionTrigger = 0
    /// Đã mở lại đường đi đã lưu (một lần cho mỗi lần vào app).
    @ObservationIgnored var pathsRestored = false
    /// Trang báo cáo xem gần nhất (Debug tour cũ còn dùng).
    var reportTab: AppTab = .overview
    /// Tab Vận đơn luôn mở thẳng vào báo cáo Vận đơn S3.
    var opsTab: AppTab = .orders

    func push(_ route: Route) {
        switch main {
        case .cskh: cskhPath.append(route)
        case .sale: salePath.append(route)
        case .mkt: mktPath.append(route)
        case .ops: ordersPath.append(route)
        case .more: morePath.append(route)
        default: overviewPath.append(route)
        }
    }

    /// Đường đi đang mở của một mục ở thanh dưới (Tin nhắn giữ đường đi riêng trong ChatHome).
    func path(for t: MainTab) -> [Route] {
        switch t {
        case .home, .overview: return overviewPath
        case .sale: return salePath
        case .cskh: return cskhPath
        case .mkt: return mktPath
        case .ops: return ordersPath
        case .more: return morePath
        case .chat: return []
        }
    }
    /// Bấm lại mục đang mở khi đã ở trang đầu: trang đầu của mục đó cuộn về đỉnh (TabPage, DeptPage nghe tín hiệu này).
    var scrollTopTick = 0
    var scrollTopTab: MainTab = .overview
    func scrollTop(_ t: MainTab) { scrollTopTab = t; scrollTopTick += 1 }

    func revertFilterNotice() {
        guard let n = filterNotice else { return }
        period = n.previousPeriod
        opsPeriod = n.previousOpsPeriod
        pos = n.previousPos
        filterNotice = nil
    }

    var main: MainTab {
        get {
            switch tab {
            case .cskh: return .cskh
            case .sale: return .sale
            case .mkt: return .mkt
            case .chat, .contacts: return .chat
            case .orders, .depts: return .ops
            case .more: return .more
            case .home, .overview: return .overview
            }
        }
        set {
            let normalized: MainTab = newValue == .home ? .overview : newValue
            let reselected = normalized == main
            switch normalized {
            case .home, .overview:
                tab = .overview
                if reselected { overviewPath.removeAll() }
            case .cskh:
                tab = .cskh
                if reselected { cskhPath.removeAll() }
            case .sale:
                tab = .sale
                if reselected { salePath.removeAll() }
            case .mkt:
                tab = .mkt
                if reselected { mktPath.removeAll() }
            case .chat:
                tab = .chat
            case .ops:
                tab = .orders
                if reselected { ordersPath.removeAll() }
            case .more:
                tab = .more
                if reselected { morePath.removeAll() }
            }
        }
    }
}

/// Bản 29 (E1): trang của mục vừa chọn rõ dần 0,16 giây và trồi lên 6 pt. Trang cũ tắt ngay, không có hai trang mờ chồng nhau.
/// Chỉ đổi opacity và offset của lớp bọc, trang bên trong không dựng lại. Mục mở lúc vào app (`dau`) hiện thẳng.
/// Giảm chuyển động: đổi ngay như bản 28.
private struct TabVao: ViewModifier {
    let on: Bool
    /// Đã rõ hẳn (hoặc đang rõ dần). Trang ẩn thì về `false` để lần chọn sau lại rõ dần.
    @State private var hien: Bool
    @Environment(\.accessibilityReduceMotion) private var reduce

    init(on: Bool, dau: Bool) {
        self.on = on
        _hien = State(initialValue: dau)
    }

    func body(content: Content) -> some View {
        let ro = on && (hien || reduce)
        return content
            .opacity(ro ? 1 : 0)
            // Trang đang ẩn đứng ở 0. Chỉ lệch 6 pt ở nhịp đầu, lúc vừa được chọn.
            .offset(y: on && !ro ? 6 : 0)
            // Lúc đổi mục: tắt và về chỗ ngay, kể cả khi thanh dưới ẩn hay hiện cùng lượt (hiệu ứng `shown` của RootTabs).
            .animation(nil, value: on)
            .onChange(of: on, initial: true) { _, moi in
                if !moi {
                    hien = false
                } else if !hien {
                    if reduce {
                        hien = true
                    } else {
                        withAnimation(.easeOut(duration: 0.16)) { hien = true }
                    }
                }
            }
    }
}

struct RootTabs: View {
    @Environment(\.scenePhase) private var phase
    @Environment(SatelliteCenter.self) private var satellites
    @Environment(SyncStatus.self) private var sync
    @Environment(AuthModel.self) private var auth
    /// Tab, kỳ, POS, nhóm đơn của lần mở trước (kế hoạch 1.4).
    @State private var nav = AppNav.restored()
    @State private var alerts = AlertCenter()
    @State private var searchCenter = GlobalSearchCenter.shared
    /// Đường đi trong các tab (JSON, chỉ các trang được lưu; Route.restorable).
    @SceneStorage(NavMemory.pathsKey) private var savedPaths = ""
    /// Mục đã mở ít nhất một lần trong lượt này: giữ nguyên trang, vị trí cuộn và số đã tải khi đổi qua lại (như TabView).
    @State private var visited: Set<MainTab> = []
    /// Bàn phím đang mở: ẩn thanh dưới để không che ô gõ (T9).
    @State private var keyboardUp = false
    @State private var bar = MainBarState.shared
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// Các mục của thanh dưới theo quyền đang có của tài khoản (T7, không thêm quyền mới):
    /// Sale = được mở trang Sale (CompanyDept.canOpen), CSKH = canSeeCskhTab như Build 20, MKT = được mở trang Marketing,
    /// Vận đơn = điều kiện của trang Vận đơn (van-don hoặc pipeline). Chưa tải xong tài khoản thì hiện đủ như Build 20.
    private var barItems: [MainTabItem] {
        let me = auth.me
        // Quyền xem theo vai trò (28/12): tài khoản xem mình / team thì thanh dưới đúng các mục máy chủ mở, theo thứ tự máy chủ.
        if let muc = me?.mucGioiHan {
            var out = PhamViTab.tabs(muc).map { t -> MainTabItem in
                switch t {
                case .sale: MainTabItem(tab: .sale, title: "Sale", icon: "so_phone_calling_rounded")
                case .cskh: MainTabItem(tab: .cskh, title: "CSKH", icon: "so_headphones_round_sound")
                case .mkt: MainTabItem(tab: .mkt, title: "MKT", icon: "so_megaphone")
                case .ops: MainTabItem(tab: .ops, title: "Vận đơn", icon: "so_truck")
                case .chat: MainTabItem(tab: .chat, title: "Tin nhắn", icon: "so_chat_round_dots", badge: ChatStore.shared.unreadTotal)
                default: me?.coCuaToi == true
                    ? MainTabItem(tab: .overview, title: me?.phamVi?.xem == "team" ? "Team" : "Của tôi", icon: me?.phamVi?.xem == "team" ? "so_users_group_rounded" : "so_user_check_rounded")
                    : MainTabItem(tab: .overview, title: "Tổng quan", icon: "so_chart_2")
                }
            }
            out.append(MainTabItem(tab: .more, title: "Khác", icon: "so_widget"))
            return out
        }
        var out = [MainTabItem(tab: .overview, title: "Tổng quan", icon: "so_chart_2")]
        if me == nil || CompanyDept.sale.canOpen(me) { out.append(MainTabItem(tab: .sale, title: "Sale", icon: "so_phone_calling_rounded")) }
        if me?.canSeeCskhTab ?? true { out.append(MainTabItem(tab: .cskh, title: "CSKH", icon: "so_headphones_round_sound")) }
        if me == nil || CompanyDept.mkt.canOpen(me) { out.append(MainTabItem(tab: .mkt, title: "MKT", icon: "so_megaphone")) }
        if me == nil || (me?.canView("van-don") ?? false) || (me?.canView("pipeline") ?? false) {
            out.append(MainTabItem(tab: .ops, title: "Vận đơn", icon: "so_truck"))
        }
        out.append(MainTabItem(tab: .chat, title: "Tin nhắn", icon: "so_chat_round_dots", badge: ChatStore.shared.unreadTotal))
        out.append(MainTabItem(tab: .more, title: "Khác", icon: "so_widget"))
        return out
    }

    /// Trong phòng chat (như Build 20) hoặc khi bàn phím mở thì thanh ẩn.
    private var barShown: Bool { !keyboardUp && !(nav.main == .chat && bar.chatRooms > 0) }

    @ViewBuilder private func tabContent(_ tab: MainTab, rev: Int) -> some View {
        switch tab {
        case .home, .overview:
            if auth.me?.coCuaToi == true { CuaToiHome().id(rev) } else { HomeView().id(rev) }
        case .sale: DeptTabHome(dept: .sale).id(rev)
        case .cskh: CskhHubHome().id(rev)
        case .mkt: DeptTabHome(dept: .mkt).id(rev)
        case .ops: OrdersHome().id(rev)
        case .chat: ChatHome()
        case .more: MoreHome()
        }
    }

    /// Chạm một mục: mục khác thì mở mục đó; mục đang mở thì về trang đầu của mục (đang ở trang con) hoặc cuộn về đầu trang.
    @MainActor private func select(_ next: MainTab) {
        guard next == nav.main else {
            nav.main = next
            return
        }
        switch next {
        case .chat:
            ChatStore.shared.openRoomId = "__root__"
            nav.scrollTop(.chat)
        default:
            if nav.path(for: next).isEmpty {
                nav.scrollTop(next)
            } else {
                nav.main = next
            }
        }
    }

    var body: some View {
        // Đổi "Cách tính" (ở app hoặc trên web) → revision tăng → các tab báo cáo dựng lại và tải số mới.
        let rev = MetricPrefs.shared.revision
        let items = barItems
        let shown = barShown
        @Bindable var nav = nav
        @Bindable var searchCenter = searchCenter
        ZStack(alignment: .bottom) {
            ZStack {
                ForEach(items) { item in
                    let on = nav.main == item.tab
                    if on || visited.contains(item.tab) {
                        tabContent(item.tab, rev: rev)
                            .environment(\.mainTab, item.tab)
                            .modifier(TabVao(on: on, dau: visited.isEmpty))
                            .allowsHitTesting(on)
                            .accessibilityHidden(!on)
                            .zIndex(on ? 1 : 0)
                    }
                }
            }
            // T11: khung các trang kết thúc ở mép thanh (không chỉ chừa vùng an toàn: NavigationStack và thanh công cụ đáy của
            // UIKit không theo safeAreaInset của SwiftUI), nên dòng cuối và ô tìm ở đáy luôn nằm trên thanh. Chỗ cong ôm chấm
            // cao 23 pt nằm trong khoảng đệm đáy 24 pt của trang (TabPage, DeptPage).
            .padding(.bottom, shown ? MainBar.height - MainBar.edge : 0)
            // Bản 23 (B): thanh Hoàn tác chung, nằm trên thanh mục.
            .thanhHoanTac(day: shown ? MainBar.height - MainBar.edge + 12 : 24)
            if shown {
                MainTabBarView(items: items, selected: nav.main) { select($0) }
                    // Thanh nằm yên ở đáy, không bị bàn phím đẩy lên trong lúc ẩn (T9).
                    .ignoresSafeArea(.keyboard, edges: .bottom)
                    .transition(reduceMotion ? .opacity : .move(edge: .bottom).combined(with: .opacity))
                    .zIndex(2)
            }
        }
        .animation(reduceMotion ? nil : .easeOut(duration: 0.22), value: shown)
        .onChange(of: nav.main, initial: true) { _, t in visited.insert(t) }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in keyboardUp = true }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in keyboardUp = false }
        .sheet(isPresented: $searchCenter.isPresented) {
            GlobalUnifiedSearchSheet()
                .environment(nav)
        }
        .onChange(of: nav.tab, initial: true) { _, t in
            if t.isReport { nav.reportTab = t }
            if t == .orders || t == .depts { nav.opsTab = t }
        }
        .onChange(of: ChatStore.shared.openRoomId, initial: true) { _, id in
            if let id, id != "__root__" { nav.main = .chat }
        }
        .onOpenURL { url in
            handleDeepLink(url)
        }
        #if DEBUG || targetEnvironment(simulator)
        .task {
            guard let path = ProcessInfo.processInfo.environment["MEGATECH_SIM_URL_FILE"], !path.isEmpty else { return }
            let fileURL = URL(fileURLWithPath: path)
            while !Task.isCancelled {
                if let raw = try? String(contentsOf: fileURL, encoding: .utf8) {
                    try? FileManager.default.removeItem(at: fileURL)
                    let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
                    if let u = URL(string: trimmed) {
                        handleDeepLink(u)
                    }
                }
                try? await Task.sleep(for: .milliseconds(120))
            }
        }
        #endif
        .dynamicTypeSize(...DynamicTypeSize.accessibility3)
        .modifier(MTRootTabView())
        .environment(nav)
        .environment(alerts)
        .modifier(NavMemoryKeeper(nav: nav, savedPaths: $savedPaths))
        .task { await MetricPrefs.shared.load() }
        .task { await refreshBadges(maxAge: 0) }
        // Thông báo đẩy (13/12/2026): nối chat và đăng ký máy ngay sau đăng nhập, không chờ anh mở tab Tin nhắn,
        // để báo cáo từ phòng Hệ thống tới được màn khoá. Chưa đồng ý nội quy chat thì vẫn chờ tab Tin nhắn hỏi.
        .task(id: auth.me?.userId) {
            guard auth.me != nil else { return }
            await ChatStore.shared.load(me: auth.me)
            if ChatRules.accepted,
               ProcessInfo.processInfo.environment["MEGATECH_SHOT"] == nil,
               ProcessInfo.processInfo.environment["MEGATECH_SIM_URL_FILE"] == nil {
                await PushCenter.shared.requestAndRegister()
            }
        }
        .onChange(of: phase) { _, p in if p == .active { Task { await MetricPrefs.shared.load(); await refreshBadges(maxAge: 60) } } }
        .onChange(of: satellites.hrBadge, initial: true) { _, n in alerts.hrPending = n }
        // R-POS: việc cần xử lý (đơn mới, khách quá 20 ngày, ca, đồng bộ) theo POS chung đang chọn; đổi POS thì hỏi lại ngay.
        .onChange(of: nav.pos, initial: true) { _, p in
            guard alerts.pos != p else { return }
            alerts.pos = p
            if alerts.loaded { let me = auth.me; Task { await alerts.refresh(maxAge: 0, me: me) } }
        }
        // Chưa được xem Tổng quan POS / Vận hành đơn hoặc POS không nằm trong danh sách được cấp: điều hướng về nơi hợp lệ.
        // Cùng quy tắc với UnlockPrefetch.firstTabPaths (tải trước số của tab mở app lúc hộp Face ID đang hiện): đổi ở đây thì sửa cả ở đó.
        .onAppear { validateAccess() }
        .onChange(of: auth.me?.userId) { _, _ in validateAccess() }
        #if DEBUG
        .task { await DebugTour.run(nav: nav) }
        // Lượt chụp ảnh (số ảo): MEGATECH_LINK=megatech://… mở thẳng như bấm đường dẫn.
        .task {
            guard let s = ProcessInfo.processInfo.environment["MEGATECH_LINK"], let u = URL(string: s) else { return }
            try? await Task.sleep(for: .milliseconds(1200))
            handleDeepLink(u)
        }
        // Thử tay app để qua đêm: 8 giây sau khi mở, lùi ngày đã nhớ (NgayMoi.luiMotNgay).
        .task {
            guard ProcessInfo.processInfo.environment["MEGATECH_DBG_NGAY_CU"] == "1" else { return }
            try? await Task.sleep(for: .seconds(8))
            NgayMoi.shared.luiMotNgay()
        }
        // Lượt chụp ảnh (số ảo): MEGATECH_DBG_MO mở một tab / trang không có đường dẫn riêng.
        .task {
            guard let m = ProcessInfo.processInfo.environment["MEGATECH_DBG_MO"] else { return }
            try? await Task.sleep(for: .milliseconds(1200))
            switch m {
            case "sale": nav.main = .sale
            case "cskh": nav.main = .cskh
            case "mkt": nav.main = .mkt
            case "van-don": nav.main = .ops
            case "tin-nhan": nav.main = .chat
            case "khac": nav.main = .more
            case "thong-bao": nav.main = .overview; nav.overviewPath = [.alerts]
            case "don": nav.main = .overview; nav.overviewPath = [.orders(OrderQuery(start: Period.month.range.0, end: Period.month.range.1))]
            case "pipeline": nav.main = .overview; nav.overviewPath = [.page("pipeline")]
            case "care-20": nav.main = .overview; nav.overviewPath = [.page("care-20")]
            case "khach-90": nav.main = .overview; nav.overviewPath = [.page("khach:90+")]
            default: break
            }
        }
        #endif
    }
    @MainActor private func handleDeepLink(_ url: URL) {
        guard url.scheme?.lowercased() == "megatech", auth.state == .signedIn, auth.me?.pending != true else { return }
        let comps = URLComponents(url: url, resolvingAgainstBaseURL: false)
        let q = Dictionary((comps?.queryItems ?? []).map { ($0.name, $0.value ?? "") }, uniquingKeysWith: { _, b in b })
        let target = (url.host ?? url.path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))).lowercased()
        if let pRaw = q["period"] {
            switch pRaw {
            case "today": nav.period = .today
            case "yesterday": nav.period = .yesterday
            case "week", "7d": nav.period = .week
            case "month": nav.period = .month
            default: break
            }
        }
        if let posParam = q["pos"] {
            nav.pos = posParam == "all" ? "" : posParam
        }
        if q["closeSearch"] == "1" {
            GlobalSearchCenter.shared.isPresented = false
        }
        switch target {
        case "hom-nay", "tong-quan":
            if q["period"] == nil { nav.period = .today }
            nav.main = .overview
            if let deptRaw = q["dept"], let dept = CompanyDept(rawValue: deptRaw) {
                nav.overviewPath = [.dept(dept, period: nav.period, pos: nav.pos, product: nav.product, page: q["page"] ?? "")]
            } else {
                nav.overviewPath.removeAll()
            }
        case "cskh":
            guard auth.me?.canSeeCskhTab == true else { break }
            nav.main = .cskh
            if let staffId = q["staffCalls"], !staffId.isEmpty {
                let r = nav.period.range
                let ids = nav.pos.isEmpty ? [] : [nav.pos]
                nav.cskhPath = [.staffCalls(StaffCallHistoryQuery(authorId: staffId, authorName: q["name"] ?? staffId, start: r.0, end: r.1, posIds: ids))]
            } else if let page = q["page"], !page.isEmpty {
                if page == "calls" {
                    nav.cskhPath = [.calls(team: "cskh")]
                } else {
                    nav.cskhPath = [.page(page)]
                }
            } else {
                nav.cskhPath.removeAll()
            }
            if q["closeLog"] == "1" {
                nav.callLogTrigger = min(-1, nav.callLogTrigger - 1)
            } else if q["log"] == "1" {
                if let ref = q["ref"], !ref.isEmpty {
                    nav.callLogPrefill = API.CustomerSearchHit(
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
                } else {
                    nav.callLogPrefill = nil
                }
                nav.callLogInitialQuery = q["q"] ?? ""
                nav.callLogDismissKeyboard = (q["dismissKb"] == "1")
                Task { @MainActor in
                    try? await Task.sleep(for: .milliseconds(220))
                    nav.callLogTrigger = max(1, nav.callLogTrigger + 1)
                }
            }
            #if DEBUG || targetEnvironment(simulator)
            if let saveRef = q["simSaveCallRef"], !saveRef.isEmpty {
                var list = CallDraftStore.load()
                var cal = Calendar(identifier: .gregorian)
                cal.timeZone = VNDate.tz
                list.insert(LocalLoggedCall(
                    id: "sim-\(UUID().uuidString.prefix(8))",
                    customerRef: saveRef,
                    posId: q["posId"] ?? "sieu-vo-gao",
                    posName: q["posName"] ?? "Siêu Vô Gạo",
                    customerName: q["name"] ?? "Khách hàng",
                    maskedPhone: Fmt.maskedPhone(q["phone"] ?? ""),
                    channel: q["channel"] ?? "Sim",
                    outcome: q["outcome"] ?? "Nghe máy · Quan tâm",
                    answered: (q["answered"] ?? "1") != "0",
                    note: q["note"] ?? "Đã gọi lại theo lịch hẹn, tư vấn liều bón đợt 2",
                    callbackHHMM: nil,
                    createdAt: .now,
                    hourVN: cal.component(.hour, from: .now),
                    authorId: auth.me?.userId,
                    authorName: auth.me?.displayName
                ), at: 0)
                CallDraftStore.save(list)
                nav.localCallReloadTrigger += 1
            } else if q["simClearCalls"] == "1" {
                CallDraftStore.save([])
                nav.localCallReloadTrigger += 1
            }
            #endif
        case "van-don":
            if let pRaw = q["period"] {
                switch pRaw {
                case "today": nav.opsPeriod = .today
                case "yesterday": nav.opsPeriod = .yesterday
                case "week", "7d": nav.opsPeriod = .week
                case "month": nav.opsPeriod = .month
                default: break
                }
            }
            nav.main = .ops
            if let zbs = q["zbs"], !zbs.isEmpty {
                ZbsActionRouter.handle(zbs, nav: nav)
            } else if let custRef = q["customer"], !custRef.isEmpty {
                nav.ordersPath = [.customerRef(
                    ref: custRef,
                    posId: q["posId"] ?? "sieu-vo-gao",
                    maskedPhone: Fmt.maskedPhone(q["phone"] ?? ""),
                    fromChat: false,
                    initialTab: q["tab"] ?? "overview"
                )]
            } else if let ordId = q["order"], !ordId.isEmpty {
                nav.ordersPath = [.order(ordId)]
            } else {
                nav.ordersPath.removeAll()
            }
        case "tin-nhan":
            if q["acceptRules"] == "1" { ChatRules.accepted = true }
            nav.main = .chat
            if q["reload"] == "1" {
                Task { @MainActor in
                    ChatStore.shared.loaded = false
                    await ChatStore.shared.load(me: auth.me)
                    if let room = q["room"], !room.isEmpty {
                        ChatStore.shared.openRoomId = room
                    }
                }
            } else if let room = q["room"], !room.isEmpty {
                if q["drawer"] == "tools" { nav.chatOpenToolsOnAppear = true }
                ChatStore.shared.openRoomId = room
                if let act = q["action"], !act.isEmpty {
                    Task { @MainActor in
                        try? await Task.sleep(for: .milliseconds(350))
                        nav.chatPendingAction = act
                        nav.chatActionTrigger += 1
                    }
                }
            } else {
                ChatStore.shared.openRoomId = "__root__"
            }
        case "them":
            nav.morePath.removeAll()
            nav.main = .more
        case "sale", "mkt":
            // Build 21: mở mục Sale / MKT ở thanh dưới (trang gốc là trang bộ phận); tài khoản không xem được thì bỏ qua.
            let dept: CompanyDept = target == "sale" ? .sale : .mkt
            guard dept.canOpen(auth.me) else { break }
            if dept == .sale { nav.salePath.removeAll(); nav.main = .sale } else { nav.mktPath.removeAll(); nav.main = .mkt }
        case "tim-kiem":
            GlobalSearchCenter.shared.open(query: q["q"] ?? "")
        default:
            break
        }
        #if DEBUG || targetEnvironment(simulator)
        if let scrollMode = q["scroll"], !scrollMode.isEmpty {
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(650))
                Self.simScrollVisible(mode: scrollMode)
                try? await Task.sleep(for: .milliseconds(800))
                Self.simScrollVisible(mode: scrollMode)
            }
        }
        #endif
    }
    #if DEBUG || targetEnvironment(simulator)
    @MainActor private static func simScrollVisible(mode: String) {
        guard let scene = UIApplication.shared.connectedScenes
            .compactMap({ $0 as? UIWindowScene })
            .first(where: { $0.activationState == .foregroundActive || $0.activationState == .foregroundInactive }),
              let keyWin = scene.windows.first(where: { $0.isKeyWindow }) ?? scene.windows.first(where: { !$0.isHidden && $0.windowLevel == .normal })
        else { return }
        var topVC = keyWin.rootViewController
        while let presented = topVC?.presentedViewController { topVC = presented }
        let rootView: UIView = topVC?.view ?? keyWin
        var scrollViews: [UIScrollView] = []
        func collect(_ v: UIView) {
            guard !v.isHidden, v.alpha > 0.01 else { return }
            if let sv = v as? UIScrollView, sv.bounds.width > 120, sv.bounds.height > 120 {
                let maxOff = sv.contentSize.height - sv.bounds.height + sv.adjustedContentInset.bottom
                if maxOff > 16 { scrollViews.append(sv) }
            }
            for sub in v.subviews { collect(sub) }
        }
        collect(rootView)
        guard let target = scrollViews.max(by: { ($0.contentSize.height - $0.bounds.height) < ($1.contentSize.height - $1.bounds.height) }) else { return }
        let maxY = max(0, target.contentSize.height - target.bounds.height + target.adjustedContentInset.bottom)
        let minY = -target.adjustedContentInset.top
        let y: CGFloat
        if mode == "bottom" {
            y = maxY
        } else if mode == "top" {
            y = minY
        } else if mode == "mid" {
            y = min(maxY, max(minY, maxY * 0.5))
        } else if let raw = Double(mode) {
            y = min(maxY, max(minY, CGFloat(raw)))
        } else {
            return
        }
        target.setContentOffset(CGPoint(x: target.contentOffset.x, y: y), animated: false)
    }
    #endif
    @MainActor private func validateAccess() {
        guard let me = auth.me else { return }
        if me.role != "owner", let allowed = me.posIds, !allowed.isEmpty, !nav.pos.isEmpty, !allowed.contains(nav.pos) {
            nav.pos = ""
        }
        if nav.tab == .cskh && !me.canSeeCskhTab {
            nav.tab = .overview
        }
        // Build 21 (T7): mục không còn trên thanh của tài khoản này (không xem được bộ phận) thì về Tổng quan.
        let items = barItems
        // Mục đầu của thanh (tài khoản giới hạn có thể không có Tổng quan).
        let dau = items.contains(where: { $0.tab == .overview }) ? MainTab.overview : (items.first?.tab ?? .overview)
        if !items.contains(where: { $0.tab == nav.main }) {
            nav.main = dau
        }
        if nav.tab == .home {
            if dau == .overview { nav.tab = .overview } else { nav.main = dau }
        }
    }
    /// Trạng thái đồng bộ, việc cần xử lý, việc chờ của web vệ tinh: hỏi cùng lúc.
    @MainActor private func refreshBadges(maxAge: TimeInterval) async {
        let me = auth.me
        await runTogether([
            { await sync.refresh(maxAge: maxAge) },
            { await alerts.refresh(maxAge: maxAge, me: me) },
            { await satellites.refresh(maxAge: maxAge) },
        ])
    }
}

/// Việc cần xử lý ngay (trang Thông báo và số đỏ trên chuông ở thanh đầu, mục Cần xử lý ở Trang chủ): đơn chờ xác
/// nhận hôm nay, POS lỗi / chậm đồng bộ, khách CSKH quá 20 ngày chưa ghi chú, yêu cầu nhân sự chờ duyệt, cảnh báo trong ca.
@Observable final class AlertCenter {
    var unconfirmed: Double = 0
    var over20: Double = 0
    var callsToday: Double = 0
    var shift: API.Shift?
    var loaded = false
    /// Lần hỏi gần nhất không đọc được gì (mất mạng…): không báo "không có việc khẩn cấp".
    var failed = false
    /// Câu lỗi dễ hiểu của lần hỏi gần nhất không đọc được gì (LoadError).
    var failText: String?
    var updatedAt: Date?
    /// Yêu cầu nhân sự chờ người dùng duyệt (số việc chờ của web nhân sự, RootTabs gán).
    var hrPending = 0
    @ObservationIgnored private var lastAt: Date?
    @ObservationIgnored private var me: API.Me?
    /// POS chung đang chọn (RootTabs gán theo AppNav.pos; R-POS: chọn POS nào chỉ tính POS đó). "" = mọi POS được xem.
    var pos = ""
    private var posIds: [String] { pos.isEmpty ? [] : [pos] }
    /// POS của lần hỏi gần nhất: đổi POS thì hỏi lại ngay, không chờ maxAge.
    @ObservationIgnored private var askedPos = ""

    /// route nil: người dùng không mở được trang đích, dòng chỉ để biết.
    /// label / count: tên ngắn và số (hoặc tên POS) ở bên phải, cho hàng "Ưu tiên" ở trang Thông báo (khung 14).
    struct Item: Identifiable {
        let id: String; let icon: String; let tone: Tone; let title: String; let sub: String; let route: Route?
        var label = ""; var count = ""
    }
    /// Nhóm việc cho thẻ "CẦN XỬ LÝ" (khung 14): tên nhóm, số, màu.
    struct Group: Identifiable { let id: String; let title: String; let n: Int; let color: Color }
    func groups(sync: SyncStatus) -> [Group] {
        var out: [Group] = [Group(id: "don", title: "Đơn hàng", n: Int(unconfirmed), color: Palette.orange)]
        if me?.canView("care") == true { out.append(Group(id: "cham", title: "Chăm sóc", n: Int(over20), color: Palette.cskh)) }
        out.append(Group(id: "ns", title: "Nhân sự", n: hrPending, color: Palette.purple))
        out.append(Group(id: "db", title: "Đồng bộ", n: syncIssues(sync).count, color: Palette.warn))
        return out
    }
    /// POS lỗi đồng bộ hoặc chậm quá 15 phút (đã chọn POS thì chỉ POS đó).
    func syncIssues(_ sync: SyncStatus) -> [API.SyncPos] {
        sync.pos.filter { (pos.isEmpty || $0.posId == pos) && ($0.lastError != nil || sync.age($0) > 15) }
    }

    /// Bỏ qua nếu vừa hỏi chưa quá maxAge giây (0 = hỏi ngay). Quyền của người dùng quyết dòng nào hiện và dòng nào chạm được.
    @MainActor func refresh(maxAge: TimeInterval = 60, me: API.Me?) async {
        if let t = lastAt, Date.now.timeIntervalSince(t) < maxAge, askedPos == pos { return }
        lastAt = .now
        self.me = me
        let p = pos, ids = posIds
        askedPos = p
        let canCare = me?.canView("care") == true
        let today = VNDate.string(.now)
        // Ba nguồn hỏi cùng lúc.
        let trace = LoadTrace("canh-bao", requests: canCare ? 3 : 2)
        async let oReq = attempt(true, trace) { try await API.overview(start: today, end: today, posIds: ids, compare: "none") }
        async let sReq = attempt(true, trace) { try await API.shift(date: today, shift: "auto", posIds: ids) }
        async let bReq = attempt(canCare, trace) { try await API.cskhBadge(posIds: ids) }
        let (oRes, sRes, bRes) = await (oReq, sReq, bReq)
        trace.end(cancelled: Task.isCancelled)
        let o = try? oRes?.get(), s = try? sRes?.get(), b = try? bRes?.get()
        func failure<T>(_ r: Result<T, Error>?) -> Error? { if case .failure(let e)? = r { return e } else { return nil } }
        let firstError = failure(oRes) ?? failure(sRes) ?? failure(bRes)
        let got = o != nil || s != nil || b != nil
        // Bị huỷ giữa chừng (rời tab) mà chưa đọc được gì: lần sau hỏi lại ngay, không đổi trạng thái.
        if Task.isCancelled && !got { lastAt = nil; return }
        // Đã đổi POS trong lúc hỏi: bỏ số của POS cũ, lần sau hỏi lại.
        guard p == pos else { lastAt = nil; return }
        if let o { unconfirmed = o.current.total.groups["new"]?.orders ?? 0 }
        if let s { shift = s }
        if let b { over20 = b.over20; callsToday = b.callsToday } else if !canCare { over20 = 0 }
        loaded = true; failed = !got
        failText = got ? nil : (firstError.flatMap { LoadError.text($0) } ?? "Không tải được")
        if got { updatedAt = .now } else { lastAt = nil }
    }

    /// Cảnh báo trong ca mức cao (đỏ).
    var highShiftAlerts: Int { shift?.alerts.filter { $0.level == "high" }.count ?? 0 }

    func items(sync: SyncStatus) -> [Item] {
        var out: [Item] = []
        let today = VNDate.string(.now)
        // Số lấy từ nhóm "new" (trạng thái Mới trên Pancake) nên danh sách mở cùng nhóm đó cho khớp số.
        if unconfirmed > 0 {
            out.append(Item(id: "unconfirmed", icon: "clock.badge.exclamationmark", tone: .red, title: "\(Fmt.int(unconfirmed)) đơn mới chưa chốt", sub: "Tạo hôm nay · đang ở trạng thái Mới",
                            route: me?.canView("raw-orders") == true ? .orders(HomeShortcuts.newOrders(today, pos: pos)) : nil,
                            label: "Đơn mới chưa chốt", count: Fmt.int(unconfirmed)))
        }
        if me?.canView("care") == true, over20 > 0 {
            out.append(Item(id: "over20", icon: "person.crop.circle.badge.exclamationmark", tone: .orange, title: "\(API.CanNote.nhan) \(Fmt.int(over20)) khách",
                            sub: "CSKH · hôm nay đã ghi \(Fmt.int(callsToday)) cuộc gọi", route: .page("care-20"),
                            label: API.CanNote.nhan, count: Fmt.int(over20)))
        }
        if hrPending > 0 {
            out.append(Item(id: "hr", icon: "checkmark.seal.fill", tone: .purple, title: "\(hrPending) yêu cầu nhân sự chờ duyệt",
                            sub: "Phòng Nhân sự · thêm, đổi chức vụ, đổi trạng thái", route: .hr("approvals"),
                            label: "Yêu cầu nhân sự chờ duyệt", count: "\(hrPending)"))
        }
        // Các POS lỗi / chậm gom vào một hàng (khung 14); chi tiết từng POS ở khối Đồng bộ Pancake.
        let issues = syncIssues(sync)
        if !issues.isEmpty {
            let names = issues.map { PosBreakdown.short[$0.posId] ?? $0.posId }.joined(separator: ", ")
            let anyError = issues.contains { $0.lastError != nil }
            out.append(Item(id: "sync", icon: "exclamationmark.triangle.fill", tone: anyError ? .red : .orange,
                            title: "Đồng bộ \(anyError ? "lỗi" : "chậm"): \(names)",
                            sub: "Kiểm tra ở khối Đồng bộ Pancake", route: me?.canView("config") == true ? .page("config") : nil,
                            label: "Đồng bộ lỗi / chậm", count: names))
        }
        return out
    }
    /// Hàng "Ưu tiên" ở trang Thông báo (khung 14): luôn đủ các dòng theo quyền, dòng chưa có việc hiện số 0.
    func priority(sync: SyncStatus) -> [Item] {
        let today = VNDate.string(.now)
        var out: [Item] = [
            Item(id: "unconfirmed", icon: "clock.badge.exclamationmark", tone: .red, title: "\(Fmt.int(unconfirmed)) đơn mới chưa chốt",
                 sub: "Tính theo ngày tạo đơn", route: me?.canView("raw-orders") == true ? .orders(HomeShortcuts.newOrders(today, pos: pos)) : nil,
                 label: "Đơn mới chưa chốt", count: Fmt.int(unconfirmed)),
        ]
        if me?.canView("care") == true {
            out.append(Item(id: "over20", icon: "person.crop.circle.badge.exclamationmark", tone: .orange, title: "\(API.CanNote.nhan) \(Fmt.int(over20)) khách",
                            sub: "CSKH phụ trách · hôm nay đã ghi \(Fmt.int(callsToday)) cuộc gọi", route: .page("care-20"),
                            label: API.CanNote.nhan, count: Fmt.int(over20)))
        }
        out.append(Item(id: "hr", icon: "checkmark.seal.fill", tone: .purple, title: "\(hrPending) yêu cầu nhân sự chờ duyệt",
                        sub: "Đổi phòng / team, chức vụ, trạng thái", route: .hr("approvals"),
                        label: "Yêu cầu nhân sự chờ duyệt", count: "\(hrPending)"))
        let issues = syncIssues(sync)
        let names = issues.map { PosBreakdown.short[$0.posId] ?? $0.posId }.joined(separator: ", ")
        out.append(Item(id: "sync", icon: "exclamationmark.triangle.fill", tone: issues.contains { $0.lastError != nil } ? .red : .orange,
                        title: issues.isEmpty ? "Đồng bộ: không có POS lỗi / chậm" : "Đồng bộ lỗi / chậm: \(names)",
                        sub: "Kiểm tra ở khối Đồng bộ Pancake bên dưới", route: me?.canView("config") == true ? .page("config") : nil,
                        label: "Đồng bộ lỗi / chậm", count: issues.isEmpty ? "0" : names))
        return out
    }
    /// Số đỏ trên chuông: việc cần xử lý + cảnh báo đỏ trong ca.
    func count(sync: SyncStatus) -> Int { items(sync: sync).count + highShiftAlerts }
}

/// Trang Thông báo (chuông ở thanh đầu, "Xem tất cả" ở Trang chủ): việc cần xử lý ngay, cảnh báo trong ca, đồng bộ Pancake từng POS.
/// Mở ngay trong tab đang xem, không nhảy tab.
struct AlertsPage: View {
    @Environment(SyncStatus.self) private var sync
    @Environment(AlertCenter.self) private var alerts
    @Environment(AuthModel.self) private var auth
    @Environment(AppNav.self) private var nav
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// Mở từ ô trạng thái đồng bộ ở thanh đầu (Route.alertsSync): cuộn tới khối "Đồng bộ Pancake".
    var focusSync = false
    @State private var scrolled = false
    private static let syncAnchor = "dong-bo-pancake"
    private func syncTone(_ pos: API.SyncPos?) -> Color {
        guard let pos else { return .inkSoft }
        if pos.lastError != nil { return .bad }
        if sync.age(pos) > 15 { return .warn }
        return .good
    }
    private func syncAge(_ pos: API.SyncPos?) -> String {
        guard let pos else { return "—" }
        let age: Int = sync.age(pos)
        return age < 60 ? "\(age) phút" : "\(age / 60) giờ"
    }
    private func syncSymbol(_ pos: API.SyncPos?) -> String {
        guard let pos else { return "questionmark.circle" }
        if pos.lastError != nil { return "exclamationmark.triangle.fill" }
        return sync.age(pos) > 15 ? "clock.badge.exclamationmark" : "checkmark.circle.fill"
    }
    /// Trạng thái gọn một POS (khung 14): dấu, chữ, màu, dòng phụ. "pending" là POS chưa xong lần đồng bộ (đang đồng bộ).
    private func syncLine(_ id: String) -> (title: String, detail: String, tone: Color, error: Bool) {
        let name = PosBreakdown.short[id] ?? id
        guard let pos = sync.pos.first(where: { $0.posId == id }) else {
            return ("? \(name) · Chưa có số", "Máy chủ chưa trả trạng thái POS này", Color.inkSoft, false)
        }
        // Bản 34: bản nhẹ (?lite=1, tài khoản giới hạn) không có số bản ghi, số lỗi: bỏ phần đó, không ghi "0 bản ghi".
        let records = pos.records.map { " · \(Fmt.int($0)) bản ghi" } ?? ""
        let at = pos.lastSyncAt.flatMap(Fmt.parseISO).map(Fmt.hm) ?? "—"
        let errors = (pos.errors24h ?? 0) > 0 ? " · \(Fmt.int(pos.errors24h ?? 0)) lỗi trong ngày" : ""
        if let err = pos.lastError { return ("! \(name) · Lỗi đồng bộ", err, Color.bad, true) }
        if pos.status == "pending" { return ("↻ \(name) · Đang đồng bộ", "Đang cập nhật bản ghi mới\(records)", Palette.info, false) }
        let age = sync.age(pos)
        if age > 15 {
            let late = age < 60 ? "\(age) phút" : "\(age / 60) giờ"
            return ("! \(name) · Chậm", "\(at) · chậm \(late)\(errors)", Color.warn, false)
        }
        return ("✓ \(name) · Đã cập nhật", "\(at)\(records)\(errors)", Color.good, false)
    }
    /// Cảnh báo trong ca về đồng bộ đã có ở khối Đồng bộ Pancake (từng POS), không lặp ở Trong ca.
    private func isSyncAlert(_ title: String) -> Bool { title.lowercased().contains("đồng bộ") }

    /// Hero "CẦN XỬ LÝ" (khung 14): vòng "N nhóm", "N việc", 4 dòng đếm theo nhóm.
    private var heroCard: some View {
        let groups = alerts.groups(sync: sync)
        let total = groups.reduce(0) { $0 + $1.n }
        let active = groups.filter { $0.n > 0 }.count
        return VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Cần xử lý").mtFont(.caption).fontWeight(.bold).foregroundStyle(.white.opacity(0.86))
                Spacer()
                Text(alerts.updatedAt.map { "Cập nhật \(Fmt.hm($0))" } ?? "Đang kiểm tra…").mtFont(.caption).foregroundStyle(.white.opacity(0.86))
            }
            if !alerts.loaded { Skeleton(height: 72) }
            else {
                HStack(alignment: .center, spacing: 14) {
                    ShareRing(parts: groups.map { (value: Double($0.n), color: $0.color) }, center: "\(active) nhóm", size: 72)
                    VStack(alignment: .leading, spacing: 6) {
                        Text("\(total) việc").mtFont(.heroNumber).foregroundStyle(.white)
                        groupGrid(groups)
                    }
                }
            }
        }
        .heroSurface()
        .accessibilityElement(children: .combine)
    }
    private func groupGrid(_ groups: [AlertCenter.Group]) -> some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 6, alignment: .leading), GridItem(.flexible(), spacing: 6, alignment: .leading)], alignment: .leading, spacing: 4) {
            ForEach(groups) { g in
                HStack(spacing: 4) {
                    Circle().fill(g.color).frame(width: 6, height: 6)
                    Text("\(g.title): ").foregroundStyle(Palette.muted) + Text("\(g.n)").fontWeight(.bold).foregroundStyle(Palette.ink)
                }.mtFont(.caption).lineLimit(1).minimumScaleFactor(0.8)
            }
        }
    }

    /// "Ưu tiên": mỗi việc một hàng (tên, dòng phụ, số ›); các POS lỗi / chậm gom vào một hàng.
    private var priorityCard: some View {
        let items = alerts.priority(sync: sync)
        return VStack(alignment: .leading, spacing: MT.cellGap) {
            Text("Ưu tiên").mtFont(.cardHeader).foregroundStyle(Palette.ink)
            if !alerts.loaded { StateView(loading: "Đang kiểm tra…", compact: true) }
            else {
                if alerts.failed { AlertsEmpty(failed: true, text: alerts.failText) { await alerts.refresh(maxAge: 0, me: auth.me) } }
                // Khung 14: luôn đủ các dòng, dòng chưa có việc hiện số 0.
                ForEach(items) { PriorityLink(item: $0) }
            }
        }
        .padding(MT.cardPad).frame(maxWidth: .infinity, alignment: .leading).cardSurface()
    }

    /// "Trong ca": % chốt nóng, số đã nhận / đã chốt, cảnh báo trong ca, nút "Điều hành trong ca ›".
    private var shiftCard: some View {
        let canShift = auth.me.map { $0.canView("shift") || $0.canView("center") } ?? false
        return VStack(alignment: .leading, spacing: MT.cellGap) {
            Text("Trong ca").mtFont(.cardHeader).foregroundStyle(Palette.ink)
            if let s = alerts.shift {
                let shiftAlerts = s.alerts.filter { !isSyncAlert($0.title) }
                Text("\(Fmt.pct(s.total.rate)) chốt nóng").mtFont(.cardMetric).foregroundStyle(Palette.ink)
                Text("Số đã nhận: \(Fmt.int(s.total.received)) · Đã chốt: \(Fmt.int(s.total.closed))").mtFont(.caption).foregroundStyle(Palette.muted)
                ForEach(Array(shiftAlerts.enumerated()), id: \.offset) { _, a in
                    ShiftAlertRow(title: a.title, detail: a.detail, high: a.level == "high")
                }
            } else if alerts.loaded {
                Text("Chưa đọc được số trong ca.").mtFont(.caption).foregroundStyle(Color.inkSoft)
            } else { Skeleton(height: 60) }
            if canShift {
                NavigationLink(value: Route.page("shift")) {
                    HStack(spacing: 4) { Text("Điều hành trong ca"); Image(systemName: "chevron.right").font(.system(size: 10, weight: .bold)) }
                        .mtFont(.body).fontWeight(.semibold).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(Palette.wash, in: .rect(cornerRadius: MT.rCell))
                        .overlay { RoundedRectangle(cornerRadius: MT.rCell).strokeBorder(Palette.line, lineWidth: 1) }
                }.buttonStyle(.bam)
            }
        }
        .padding(MT.cardPad).frame(maxWidth: .infinity, alignment: .leading).cardSurface()
    }

    /// "Đồng bộ Pancake": mỗi POS một hàng ✓ / ! / ?, nút "Tải lại".
    private var syncCard: some View {
        VStack(alignment: .leading, spacing: MT.cellGap) {
            Text("Đồng bộ Pancake").mtFont(.cardHeader).foregroundStyle(Palette.ink)
            ForEach(PosBreakdown.order, id: \.self) { id in
                let line = syncLine(id)
                PancakeSyncRow(title: line.title, detail: line.detail, hasError: line.error, tone: line.tone)
            }
            Button { Task { await sync.refresh() } } label: {
                Text("Tải lại").mtFont(.body).fontWeight(.bold).foregroundStyle(Color.white)
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .background(Palette.mtBrandPrimary, in: .rect(cornerRadius: MT.rCell))
            }.buttonStyle(MTPressStyle())
        }
        .padding(MT.cardPad).frame(maxWidth: .infinity, alignment: .leading).cardSurface()
        .id(Self.syncAnchor)
    }

    /// S6: Danh sách thẻ thông báo chuẩn ZBS xanh lá trong màn Thông báo (báo cáo theo giờ, hẹn gọi lại, cảnh báo ngưỡng).
    private var zbsNotificationCardsSection: some View {
        let nowHm = Fmt.hm(.now)
        let shiftRate = alerts.shift?.total.rate
        let shiftReceived = alerts.shift?.total.received ?? 52
        let shiftClosed = alerts.shift?.total.closed ?? 19
        let zbsFromChat: [ZbsCardData] = ChatStore.shared.rooms
            .first(where: { $0.id == "bot" })?
            .messages
            .compactMap { m in
                if case .zbs(var z) = m.card {
                    if z.timeText == nil { z.timeText = Fmt.hm(min(m.at, .now)) }
                    return z
                }
                return nil
            }
            .reversed() ?? []

        let cardsToRender: [ZbsCardData] = {
            if !zbsFromChat.isEmpty { return zbsFromChat }
            var list: [ZbsCardData] = []
            if let r = shiftRate {
                let low = r < 40
                list.append(ZbsCardData(
                    senderTag: low ? "Bot Cảnh báo" : "Bot Báo cáo ca",
                    title: low ? "Tỉ lệ chốt trong ca dưới 40%" : "Báo cáo điều hành trong ca",
                    intro: low ? "Tỉ lệ chốt trong ca đang thấp hơn ngưỡng chuẩn 40%." : "Tổng hợp nhịp chốt đơn từ đầu ca hôm nay.",
                    rows: [
                        ZbsCardRowItem(label: "Tỉ lệ chốt", value: Fmt.pct(r), alert: low),
                        ZbsCardRowItem(label: "Số đã nhận", value: "\(Fmt.int(shiftReceived)) số"),
                        ZbsCardRowItem(label: "Đơn chốt", value: "\(Fmt.int(shiftClosed)) đơn"),
                    ],
                    // Bản 27: số của thẻ là số Trong ca (ca hiện tại, cả Sale và CSKH): mở đúng trang Điều hành trong ca.
                    primaryTitle: "Xem điều hành trong ca",
                    primaryAction: "app://trong-ca",
                    secondaryTitle: "Xem chi tiết",
                    secondaryAction: "app://overview?period=today",
                    timeText: nowHm
                ))
            }
            return list
        }()

        return VStack(alignment: .leading, spacing: 12) {
            Text("Thẻ thông báo & báo cáo").mtFont(.caption).fontWeight(.bold).foregroundStyle(Palette.muted).chuTrenNen()
            ForEach(cardsToRender) { card in
                MTZbsNotificationCard(card: card, trenNen: true) { act in
                    ZbsActionRouter.handle(act, nav: nav)
                }
            }
        }
    }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: MT.cardGap) {
                    ChildHeader(title: "Thông báo", eye: false, refresh: { await refreshBoth() })
                    zbsNotificationCardsSection
                    heroCard
                    priorityCard
                    shiftCard.id("thong-bao-2")
                    syncCard
                }.padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 24)
            }
            .task {
                guard focusSync, !scrolled else { return }
                await scrollToSync(proxy)
            }
            #if DEBUG
            .onChange(of: DebugTap.shared.tick) { _, _ in
                let target = DebugTap.shared.target
                guard ProcessInfo.processInfo.environment["MEGATECH_TOUR"] == "giaodien", target.hasPrefix("cuon:") else { return }
                withAnimation { proxy.scrollTo(String(target.dropFirst(5)), anchor: .top) }
            }
            #endif
        }
        .navigationTitle("Thông báo").navigationBarTitleDisplayMode(.inline).brandNav()
        .childChrome()
        .refreshable { await refreshBoth() }
        .task { await alerts.refresh(maxAge: 30, me: auth.me) }
    }
    /// Cuộn tới khối "Đồng bộ Pancake" một lần mỗi lần mở trang, sau khi trang đẩy vào xong.
    @MainActor private func scrollToSync(_ proxy: ScrollViewProxy) async {
        try? await Task.sleep(for: .milliseconds(450))
        guard !Task.isCancelled else { return }
        scrolled = true
        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.5)) { proxy.scrollTo(Self.syncAnchor, anchor: .top) }
    }
    /// Kéo để làm mới: trạng thái đồng bộ và việc cần xử lý hỏi lại cùng lúc.
    @MainActor private func refreshBoth() async {
        let me = auth.me
        await runTogether([{ await sync.refresh() }, { await alerts.refresh(maxAge: 0, me: me) }])
    }
}

private struct ShiftAlertRow: View {
    let title: String
    let detail: String
    let high: Bool

    var body: some View {
        let tint: Color = high ? .bad : .warn
        let soft: Color = high ? Palette.badSoft : Palette.warnSoft
        HStack(alignment: .top, spacing: MT.cellGap) {
            Ico("exclamationmark.triangle.fill")
                .foregroundStyle(tint)
                .frame(width: 44, height: 44)
                .background(soft, in: Circle())
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Text(title).mtFont(.cardHeader).foregroundStyle(Color.ink)
                Text(detail).mtFont(.caption).foregroundStyle(Color.inkSoft)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
        .padding(MT.cellGap).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.mtSurfaceCell, in: .rect(cornerRadius: MT.rCell))
        .accessibilityElement(children: .combine)
    }
}

/// Một POS trong khối Đồng bộ Pancake (khung 14): dòng trạng thái màu, dòng phụ giờ đồng bộ hoặc lỗi.
private struct PancakeSyncRow: View {
    let title: String
    let detail: String
    let hasError: Bool
    let tone: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).mtFont(.body).fontWeight(.bold).foregroundStyle(tone)
            Text(detail).mtFont(.caption).foregroundStyle(hasError ? Color.bad : Color.inkSoft)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.wash, in: .rect(cornerRadius: MT.rCell))
        .accessibilityElement(children: .combine)
    }
}

/// Hàng "Ưu tiên" ở trang Thông báo (khung 14): tên việc, dòng phụ, số (hoặc tên POS) và "›".
private struct PriorityLink: View {
    let item: AlertCenter.Item
    private var row: some View {
        HStack(spacing: 8) {
            VStack(alignment: .leading, spacing: 2) {
                Text(item.label.isEmpty ? item.title : item.label).mtFont(.body).fontWeight(.semibold).foregroundStyle(Palette.ink)
                Text(item.sub).mtFont(.caption).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 6)
            if !item.count.isEmpty {
                Text(item.count).mtFont(.body).fontWeight(.bold)
                    .foregroundStyle(item.id == "sync" && item.count != "0" ? item.tone.color : Palette.ink)
                    .lineLimit(1).minimumScaleFactor(0.7)
            }
            if item.route != nil { Image(systemName: "chevron.right").font(.system(size: 11, weight: .bold)).foregroundStyle(Palette.muted) }
        }
        .padding(12).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
        .background(Palette.wash, in: .rect(cornerRadius: MT.rCell))
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
    var body: some View {
        if let r = item.route { NavigationLink(value: r) { row }.buttonStyle(.bam) }
        else { row }
    }
}

/// Tab Vận đơn (S3 & S3b — đổi từ "Vận hành" thành "Vận đơn", khớp báo cáo 17h gửi Zalo & trang riêng từng ĐVVC).
struct OrdersHome: View {
    @Environment(AuthModel.self) private var auth
    @Environment(AppNav.self) private var nav
    var body: some View {
        @Bindable var nav = nav
        NavigationStack(path: $nav.ordersPath) {
            TabPage(title: "Vận đơn", actions: [.sync, .bell]) {
                if (auth.me?.canView("van-don") ?? false) || (auth.me?.canView("pipeline") ?? false) {
                    VanDonTabView(embedded: true, followsShared: true)
                } else {
                    TrangRong("Chưa được cấp quyền", icon: "lock.fill", mota: "Tài khoản này chưa được xem Vận đơn.")
                }
            }
            .hrNotice(dept: "Tất cả")
            .appRoutes()
        }
    }
}

struct WebPage: Identifiable, Hashable { let id: String; let title: String; let icon: String; let path: String }

let CSKH_PAGES = [
    WebPage(id: "cskh-overview", title: "Tổng quan", icon: "chart.line.uptrend.xyaxis", path: "/?view=cskh-overview"),
    WebPage(id: "calls", title: "Cuộc gọi CSKH", icon: "phone.fill", path: "/?view=calls"),
    WebPage(id: "care", title: "Khách theo nhân viên", icon: "person.2.fill", path: "/?view=care"),
    WebPage(id: "repurchase", title: "Mua lại & Upsell", icon: "arrow.triangle.2.circlepath", path: "/?view=repurchase"),
    WebPage(id: "dormant", title: "Khách lâu chưa mua", icon: "moon.zzz.fill", path: "/?view=dormant"),
    WebPage(id: "cskh-kpi", title: "KPI CSKH", icon: "target", path: "/?view=cskh-kpi"),
]
// Trang Sale (mở từ bảng Sale ở Tổng quan hoặc thẻ Sale ở Phòng ban): Nhân viên trước; Trong ca cũng là lối tắt ở Trang chủ.
// Đơn hàng (Vận hành đơn) là cả công ty nên thành ô riêng ở thanh dưới, không lặp ở đây.
let SALE_PAGES = [
    WebPage(id: "compare", title: "Nhân viên", icon: "person.3.fill", path: "/?view=compare"),
    WebPage(id: "batches", title: "Data", icon: "tray.full.fill", path: "/?view=batches"),
    WebPage(id: "shift", title: "Trong ca", icon: "clock.fill", path: "/?view=shift"),
]
// Tab Thêm (ngoài cùng bên phải): tiện ích dùng chung và Cài đặt.
let MORE_GROUPS: [(String, [WebPage])] = [
    ("Tiện ích", [
        WebPage(id: "customers", title: "Hồ sơ khách hàng", icon: "person.text.rectangle.fill", path: "/?view=customers"),
        WebPage(id: "monthly", title: "Báo cáo cuối tháng", icon: "calendar", path: "/?view=monthly"),
        WebPage(id: "custom", title: "Báo cáo tùy chỉnh", icon: "slider.horizontal.3", path: "/?view=custom"),
        WebPage(id: "raw-orders", title: "Đơn nguồn Pancake POS", icon: "cylinder.split.1x2.fill", path: "/?view=raw-orders"),
    ]),
    ("Cài đặt", [
        WebPage(id: "security", title: "Bảo mật tài khoản", icon: "lock.shield.fill", path: "/?view=security"),
        WebPage(id: "metrics", title: "Cách tính", icon: "ic_m_rate", path: "/?view=metrics"),
        WebPage(id: "config", title: "Cấu hình & kết nối", icon: "gearshape.2.fill", path: "/?view=config"),
        WebPage(id: "audit", title: "Nhật ký hoạt động", icon: "list.bullet.clipboard.fill", path: "/?view=audit"),
    ]),
]
let ALL_PAGES: [WebPage] = CSKH_PAGES + SALE_PAGES + MORE_GROUPS.flatMap(\.1)
    + [WebPage(id: "pipeline", title: "Vận đơn", icon: "shippingbox.fill", path: "/?view=pipeline")]

/// Mọi trang đều là bản riêng trong app (không mở web); trang chưa có bản riêng thì báo rõ.
struct PageDestination: View {
    let p: WebPage
    private var department: String {
        if SALE_PAGES.contains(where: { $0.id == p.id }) { return "Sale" }
        if CSKH_PAGES.contains(where: { $0.id == p.id }) { return "CSKH" }
        return "Tất cả"
    }
    var body: some View {
        Group {
            switch p.id {
            case "cskh-overview": CskhOverviewView()
            case "pipeline": PipelineView()
            case "recruit": RecruitView()
            case "care": CareView()
            case "care-20": CareView(moDau: 20)
            case "calls": CallsView()
            case "repurchase": RepurchaseView()
            case "dormant": DormantView()
            case "dormant-60": DormantView(days: 60)
            case "dormant-90": DormantView(days: 90)
            case let id where id.hasPrefix("khach:"): DormantView(nhom: NhomKhach.theo(String(id.dropFirst(6))))
            case "compare": CompareView()
            case "batches": BatchesView()
            case "raw-orders": RawOrdersView()
            case "monthly": MonthlyView()
            case "custom": CustomReportView()
            case "cskh-kpi": KpiView()
            case "cskh-kpi-team": KpiView(mode: "team")
            case "sale-kpi": SaleKpiReadView()
            case "audit": AuditView()
            case "security": SecurityView()
            case "metrics": MetricSettingsView()
            case "config": ConfigView()
            case "customers": CustomerSearchView()
            case "app-settings": AppSettingsView()
            case "shift": DeptPage(title: "Điều hành trong ca") { ShiftView() }
            case "bot-bao-cao": BotDanhSachView()
            case "voucher": VoucherView()
            case "voucher-dien-tu": VoucherDienTuView()
            default: MissingPage(title: p.title)
            }
        }
        .hrNotice(dept: department,
                  enabled: HrUnit.notice(for: p.id))
        .brandNav()
    }
}

/// Dải chip chuyển trang con trong một tab (như thanh dưới của từng bộ ảnh); badges: số đỏ trên chip theo id trang.
struct SubNav: View {
    @Binding var selection: String; let pages: [WebPage]; var badges: [String: Int] = [:]
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        if pages.count <= 3 {
            HStack(spacing: 3) {
                ForEach(pages) { p in
                    Button { withAnimation(reduceMotion ? nil : .snappy(duration: 0.25)) { selection = p.id } } label: {
                        HStack(spacing: 4) {
                            Text(p.title).font(.subheadline.weight(.bold))
                            if let n = badges[p.id], n > 0 {
                                Text("\(n)").font(.caption2.weight(.bold)).foregroundStyle(.white)
                                    .padding(3).background(Palette.badge, in: .capsule)
                            }
                        }.frame(maxWidth: .infinity, minHeight: 38)
                        .foregroundStyle(selection == p.id ? (scheme == .dark ? Color.white : Palette.ink) : Palette.muted)
                        .background {
                            if selection == p.id {
                                RoundedRectangle(cornerRadius: MT.rSeg - 3).fill(scheme == .dark ? Palette.mtBrandPrimary : Palette.mtSurfaceCard)
                                    .shadow(color: .black.opacity(scheme == .dark ? 0 : 0.08), radius: 3, y: 1)
                            }
                        }
                    }.buttonStyle(.bam).accessibilityAddTraits(selection == p.id ? .isSelected : []).id(p.id)
                }
            }.padding(3).background(Palette.wash, in: .rect(cornerRadius: MT.rSeg))
            .overlay { RoundedRectangle(cornerRadius: MT.rSeg).strokeBorder(Palette.line, lineWidth: 1) }
            .sensoryFeedback(.selection, trigger: selection)
        } else {
            // Mở sẵn trang con ở cuối dải (từ Phòng ban): cuộn cho chip đang chọn hiện ra.
            ScrollViewReader { proxy in
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(pages) { p in
                            Button { withAnimation(reduceMotion ? nil : .snappy(duration: 0.25)) { selection = p.id } } label: {
                                HStack(spacing: 4) {
                                    Pill(title: p.title, on: selection == p.id, chevron: false)
                                    if let n = badges[p.id], n > 0 {
                                        Text("\(n)").font(.caption2.weight(.bold)).foregroundStyle(.white)
                                            .padding(3).background(Palette.badge, in: .capsule)
                                    }
                                }
                            }.buttonStyle(.bam).id(p.id)
                        }
                    }
                }
                .onAppear { proxy.scrollTo(selection, anchor: .center) }
                .onChange(of: selection) { _, s in withAnimation(reduceMotion ? nil : .snappy(duration: 0.25)) { proxy.scrollTo(s, anchor: .center) } }
            }
        }
    }
}

/// Trang chưa có bản riêng trong app: báo rõ thay vì mở web.
struct MissingPage: View {
    let title: String; var message = "Xem trang này trên web posmegatech.com bằng máy tính."
    var body: some View {
        TrangRong("Trang này chưa có trong app", icon: "iphone.slash", mota: message)
            .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
    }
}

// MARK: Thêm (V3.0 — Chuẩn Revolut / iOS Grouped Settings, 0% trùng lặp với các tab khác)

struct MoreHome: View {
    @Environment(AuthModel.self) private var auth
    @Environment(SatelliteCenter.self) private var satellites
    @Environment(AppNav.self) private var nav
    @State private var bots = BotStore.shared

    private struct MenuEntry: Identifiable {
        enum Action {
            case route(Route)
            case saleKpi
        }
        let id: String
        let icon: String
        let tint: Color
        let title: String
        let subtitle: String
        let action: Action
    }

    private func roleTitle(_ role: String) -> String {
        switch role {
        case "owner": return "Chủ hệ thống"
        case "director": return "Giám đốc"
        case "lead": return "Trưởng nhóm"
        default: return "Nhân viên"
        }
    }

    private var versionLabel: String {
        let version: String = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "—"
        let build: String = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "—"
        return "Phiên bản \(version) (Build \(build)) · MEGATECH POS Operations"
    }

    private func reportEntries(for me: API.Me) -> [MenuEntry] {
        var items: [MenuEntry] = []
        if me.canView("monthly") {
            items.append(MenuEntry(
                id: "monthly",
                icon: "calendar.badge.clock",
                tint: Palette.mtSuccessInk,
                title: "Báo cáo chốt cuối tháng",
                subtitle: "Tổng hợp doanh thu, đơn chốt và tỷ lệ hoàn theo từng tháng",
                action: .route(.page("monthly"))
            ))
        }
        if me.canView("custom") {
            items.append(MenuEntry(
                id: "custom",
                icon: "slider.horizontal.3",
                tint: Color(hex: 0x0284C7),
                title: "Báo cáo tuỳ chỉnh",
                subtitle: "Phân tích và đối chiếu số liệu theo khoảng ngày bất kỳ",
                action: .route(.page("custom"))
            ))
        }
        if me.canView("sale-kpi") {
            items.append(MenuEntry(
                id: "sale-kpi",
                icon: "target",
                tint: Color(hex: 0xD97706),
                title: "Chỉ tiêu KPI Sale & Chia Team",
                subtitle: "Đối chiếu chỉ tiêu doanh số tháng trên web với thực đạt từng người",
                action: .saleKpi
            ))
        }
        if me.canView("customers") {
            items.append(MenuEntry(
                id: "customers",
                icon: "person.text.rectangle.fill",
                tint: Palette.info,
                title: "Tra cứu Hồ sơ khách hàng",
                subtitle: "Tìm theo SĐT hoặc tên, xem lịch sử đơn và tổng chi tiêu trọn đời",
                action: .route(.page("customers"))
            ))
        }
        if me.canView("raw-orders") {
            items.append(MenuEntry(
                id: "raw-orders",
                icon: "cylinder.split.1x2.fill",
                tint: Palette.mtRolePurpleInk,
                title: "Đối soát Đơn nguồn Pancake",
                subtitle: "Kiểm tra danh sách đơn gốc đồng bộ trực tiếp từ \(PosInfo.count) cửa hàng",
                action: .route(.page("raw-orders"))
            ))
        }
        items.insert(MenuEntry(
            id: "depts-hub",
            icon: "building.2.crop.circle.fill",
            tint: Palette.mtBrandPrimary,
            title: "Danh bạ 5 Phòng ban",
            subtitle: "Marketing, Sale, CSKH, Vận đơn và Nhân sự",
            action: .route(.deptsList)
        ), at: 0)
        return items
    }

    private func systemEntries(for me: API.Me) -> [MenuEntry] {
        var items: [MenuEntry] = []
        // Bản 23 (C1): máy chủ trả 403 thì ẩn lối vào.
        // Quyền xem theo vai trò (28/12): bot giao việc đang đóng với nhân viên, leader, mentor.
        if !bots.khongQuyen && me.mucGioiHan == nil {
            items.append(MenuEntry(
                id: "bot-bao-cao",
                icon: "chart.bar.fill",
                tint: Palette.mtBrandPrimary,
                title: "Bot báo cáo",
                subtitle: "Báo cáo tự động gửi vào Tin nhắn: mục, giờ, người nhận",
                action: .route(.page("bot-bao-cao"))
            ))
        }
        if me.canView("config") {
            items.append(MenuEntry(
                id: "config",
                icon: "gearshape.2.fill",
                tint: Palette.mtSuccessInk,
                title: "Cấu hình \(PosInfo.count) POS & Cảnh báo Telegram",
                subtitle: "Quản lý kết nối shop Pancake, lịch đồng bộ, phân quyền & bot",
                action: .route(.page("config"))
            ))
        }
        if me.canView("metrics") {
            items.append(MenuEntry(
                id: "metrics",
                icon: "ic_m_rate",
                tint: Color(hex: 0xD97706),
                title: "Quy tắc cách tính số liệu",
                subtitle: "Thiết lập công thức tỷ lệ chốt, mốc tính hoàn và đơn thành công",
                action: .route(.page("metrics"))
            ))
        }
        if me.canView("security") {
            items.append(MenuEntry(
                id: "security",
                icon: "lock.shield.fill",
                tint: Palette.info,
                title: "Bảo mật & Xác thực 2 lớp",
                subtitle: "Đổi mật khẩu, mã 2FA, passkey và quản lý thiết bị đăng nhập",
                action: .route(.page("security"))
            ))
        }
        if me.canView("audit") {
            items.append(MenuEntry(
                id: "audit",
                icon: "list.bullet.clipboard.fill",
                tint: Palette.mtRolePurpleInk,
                title: "Nhật ký hoạt động hệ thống",
                subtitle: "Tra cứu lịch sử đăng nhập, thao tác và xuất file của nhân sự",
                action: .route(.page("audit"))
            ))
        }
        items.append(MenuEntry(
            id: "app-settings",
            icon: "iphone",
            tint: Palette.mtBrandPrimary,
            title: "Cài đặt hiển thị trên máy này",
            subtitle: "Ẩn số tiền, khoá Face ID / PIN, giao diện Sáng / Tối",
            action: .route(.page("app-settings"))
        ))
        return items
    }

    #if DEBUG
    @State private var tourPage: WebPage?
    #endif

    var body: some View {
        @Bindable var nav = nav
        NavigationStack(path: $nav.morePath) {
            TabPage(
                title: "Khác",
                greeting: "Báo cáo chuyên sâu và hệ thống",
                actions: [.qr]
            ) {
                if let me = auth.me {
                    profileHero(me)

                    let reports = reportEntries(for: me)
                    if !reports.isEmpty {
                        groupedSection(title: "Kho Báo cáo & Tra cứu chuyên sâu", items: reports)
                    }

                    groupedSection(title: "Hệ thống, Cách tính & Bảo mật", items: systemEntries(for: me))

                    SatelliteSection(me: me)

                    accountSection
                }

                PrivacyRow()
                GiayPhepRow()

                Text(versionLabel)
                    .mtFont(.caption)
                    .foregroundStyle(Color.inkSoft)
                    .chuTrenNen()
                    .frame(maxWidth: .infinity)
                    .padding(.top, 4)
            }
            .appRoutes()
            #if DEBUG
            .navigationDestination(item: $tourPage) { PageDestination(p: $0) }
            .onChange(of: DebugTap.shared.tick) { _, _ in
                let target = DebugTap.shared.target
                if target == "team-them-dong" { tourPage = nil }
                else if target == "team-them-monthly" || target == "team-them-metrics" {
                    let id = target == "team-them-monthly" ? "monthly" : "metrics"
                    if auth.me?.canView(id) == true { tourPage = MORE_GROUPS.flatMap(\.1).first { $0.id == id } }
                }
            }
            #endif
            .refreshable { await satellites.refresh(maxAge: 0) }
            .task { await satellites.refresh(maxAge: 10) }
            .task { await bots.tai() }
        }
    }

    /// Thẻ tài khoản (thẻ xanh duy nhất của màn Khác): chữ trắng, ảnh chữ cái nền trắng 18%, tên một dòng, mã NV và chức vụ ở dòng dưới.
    private func profileHero(_ me: API.Me) -> some View {
        let parts = me.displayName.components(separatedBy: " · ")
        let ten = parts.first ?? me.displayName
        let ma = parts.count > 1 ? parts.dropFirst().joined(separator: " · ") : nil
        let chuc = me.title?.isEmpty == false ? me.title! : roleTitle(me.role)
        return NavigationLink(value: Route.profile) {
            HStack(alignment: .center, spacing: 14) {
                Text(Fmt.initials(ten).isEmpty ? "?" : Fmt.initials(ten))
                    .coChu(19, .bold, design: .rounded).foregroundStyle(.white)
                    .frame(width: 54, height: 54).background(.white.opacity(0.18), in: .circle)
                VStack(alignment: .leading, spacing: 3) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(ten).coChu(18, .bold).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.75)
                        #if DEBUG
                        if DemoMode.isActive { TheXanhTag(text: "Demo") }
                        #endif
                    }
                    Text([ma, chuc].compactMap { $0 }.joined(separator: " · ")).coChu(14).foregroundStyle(.white.opacity(0.86)).lineLimit(2)
                    Text("Trang cá nhân, hồ sơ công việc, bảo mật").coChu(13, .medium).foregroundStyle(.white.opacity(0.86)).lineLimit(1).minimumScaleFactor(0.85)
                }
                Spacer(minLength: 4)
                Image(systemName: "chevron.right").coChu(15, .semibold).foregroundStyle(.white.opacity(0.86))
            }
            .frame(maxWidth: .infinity, minHeight: 92, alignment: .leading)
            .theXanh()
            .contentShape(.rect)
        }
        .buttonStyle(.theBam)
        .accessibilityLabel("Mở Trang Cá nhân của \(me.displayName)")
    }

    private func groupedSection(title: String, items: [MenuEntry]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(.system(size: 13.5, weight: .bold))
                .foregroundStyle(Palette.muted)
                .chuTrenNen()
                .padding(.horizontal, 4)
                .padding(.top, 2)

            VStack(spacing: 0) {
                ForEach(Array(items.enumerated()), id: \.element.id) { idx, item in
                    Group {
                        switch item.action {
                        case .route(let route):
                            NavigationLink(value: route) {
                                MoreSettingsRowLabel(icon: item.icon, tint: item.tint, title: item.title, subtitle: item.subtitle)
                            }
                            .buttonStyle(.bam)
                        case .saleKpi:
                            NavigationLink {
                                SaleKpiReadView()
                            } label: {
                                MoreSettingsRowLabel(icon: item.icon, tint: item.tint, title: item.title, subtitle: item.subtitle)
                            }
                            .buttonStyle(.bam)
                        }
                    }
                    .mtGreenRow(index: idx, showTop: false, showBottom: idx < items.count - 1)
                }
            }
            .clipShape(.rect(cornerRadius: MT.rCard, style: .continuous))
            .cardSurface()
        }
    }

    private var accountSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Phiên đăng nhập & Tài khoản")
                .font(.system(size: 13.5, weight: .bold))
                .foregroundStyle(Palette.muted).chuTrenNen()
                .padding(.horizontal, 4)
                .padding(.top, 2)

            VStack(spacing: 0) {
                if WidgetProbeBridge.installed {
                    WidgetDiagnosticsRow()
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                    Divider().padding(.leading, 62)
                }

                Button {
                    Task { await auth.logout() }
                } label: {
                    MoreSettingsRowLabel(
                        icon: "rectangle.portrait.and.arrow.right",
                        tint: Palette.bad,
                        title: "Đăng xuất",
                        subtitle: "Kết thúc phiên làm việc hiện tại trên thiết bị này",
                        danger: true
                    )
                }
                .buttonStyle(.bam)

                Divider().padding(.leading, 62)

                NavigationLink {
                    DeleteAccountView()
                } label: {
                    MoreSettingsRowLabel(
                        icon: "person.crop.circle.badge.minus",
                        tint: Palette.bad,
                        title: "Xoá tài khoản",
                        subtitle: "Yêu cầu đóng và xoá vĩnh viễn tài khoản khỏi hệ thống",
                        danger: true
                    )
                }
                .buttonStyle(.bam)
            }
            .cardSurface()
        }
    }
}

/// Một dòng mục cài đặt / báo cáo chuẩn Revolut / iOS Settings: IconSquare 36pt, tiêu đề đậm, phụ đề giải thích rõ chức năng, chevron.
private struct MoreSettingsRowLabel: View {
    let icon: String
    let tint: Color
    let title: String
    let subtitle: String
    var danger = false

    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            IconSquare(icon, tint: tint, size: 36)

            VStack(alignment: .leading, spacing: 2.5) {
                Text(title)
                    .font(.system(size: 14.5, weight: .bold))
                    .foregroundStyle(danger ? Palette.bad : Palette.ink)
                    .fixedSize(horizontal: false, vertical: true)
                Text(subtitle)
                    .font(.system(size: 12, weight: .regular))
                    .foregroundStyle(Palette.muted)
                    .lineLimit(2)
                    .fixedSize(horizontal: false, vertical: true)
            }

            Spacer(minLength: 6)

            Image(systemName: "chevron.right")
                .font(.system(size: 11, weight: .bold))
                .foregroundStyle(Palette.muted)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}

/// Nút dạng viên tương thích cho màn đăng nhập / khôi phục phụ (LoginMore).
struct MoreButtonLabel: View {
    let title: String
    var accent = false
    var danger = false
    var body: some View {
        HStack(spacing: 4) {
            Text(title).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.8)
            Image(systemName: "chevron.right").font(.system(size: 9, weight: .bold))
        }
        .mtFont(.caption).fontWeight(.semibold)
        .foregroundStyle(danger ? Color.bad : accent ? Palette.accent : Color.mtTextPrimary)
        .frame(maxWidth: .infinity, minHeight: 40).padding(.horizontal, 8)
        .background(Palette.wash, in: .rect(cornerRadius: MT.rCell))
        .overlay { RoundedRectangle(cornerRadius: MT.rCell).strokeBorder(Palette.line, lineWidth: 1) }
        .contentShape(.rect)
    }
}

/// Dòng "Chính sách bảo mật" ở tab Thêm: mở trang /privacy của web bằng Safari.
struct PrivacyRow: View {
    var body: some View {
        Link(destination: API.privacyURL) {
            HStack(alignment: .center, spacing: 12) {
                IconSquare("hand.raised.shield.fill", tint: Palette.mtBrandPrimary, size: 36)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Chính sách bảo mật & Quyền riêng tư")
                        .font(.system(size: 14.5, weight: .bold))
                        .foregroundStyle(Palette.ink)
                    Text("Xem cam kết bảo vệ dữ liệu trên posmegatech.com")
                        .font(.system(size: 12, weight: .regular))
                        .foregroundStyle(Palette.muted)
                }
                Spacer(minLength: 6)
                Ico("arrow.up.right")
                    .font(.system(size: 11, weight: .bold))
                    .foregroundStyle(Palette.muted)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .contentShape(.rect)
        }
        .buttonStyle(.bam)
        .cardSurface()
    }
}

/// Mục "Web vệ tinh" ở tab Thêm: mỗi web vệ tinh một dòng có chấm trạng thái (xanh: kết nối được, đỏ: mất kết nối),
/// số việc chờ và mô tả; chạm mở màn riêng trong app. Module app chưa có màn riêng thì báo cần cập nhật app.
struct SatelliteSection: View {
    let me: API.Me
    @Environment(SatelliteCenter.self) private var center
    /// Nhân sự đã nằm ở tab Phòng ban (10/10/2026) nên không lặp ở đây; mục này chỉ hiện các web vệ tinh khác.
    private var rows: [API.SatModule] { center.modules.filter { $0.id != "hr" } }
    var body: some View {
        let list = rows
        if !list.isEmpty {
            Text("Web vệ tinh").mtFont(.body).foregroundStyle(Color.inkSoft).chuTrenNen().padding(.top, 4)
            VStack(spacing: 0) {
                ForEach(Array(list.enumerated()), id: \.element.id) { i, m in
                    if SatelliteCenter.known.contains(m.id) {
                        NavigationLink(value: Route.satellite(m.id)) { row(m, known: true) }.buttonStyle(.bam)
                    } else {
                        row(m, known: false)
                    }
                    if i < list.count - 1 { Divider().padding(.leading, 58) }
                }
            }.background(Color.mtSurfaceCard, in: .rect(cornerRadius: MT.rCard)).overlay(RoundedRectangle(cornerRadius: MT.rCard).stroke(Color.mtCardBorder)).cardShadow()
        }
    }
    private func row(_ m: API.SatModule, known: Bool) -> some View {
        let dot: Color = moduleTone(m)
        let sub: String = moduleSubtitle(m, known: known)
        return HStack(spacing: 12) {
            MetricIcon(m.icon ?? "square.grid.2x2.fill", size: 14).foregroundStyle(Color.brand).frame(width: 44, height: 44).background(Color.brandSoft, in: .rect(cornerRadius: MT.rCell))
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(m.title).mtFont(.body).foregroundStyle(Color.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Circle().fill(dot).frame(width: 7, height: 7)
                }
                if !sub.isEmpty {
                    Text(sub).mtFont(.caption).foregroundStyle(known && m.down ? Color.bad : Color.inkSoft)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            Spacer()
            if known, let b = m.badge, b > 0 { Text("\(b)").mtFont(.caption).fontWeight(.bold).foregroundStyle(.white).padding(.horizontal, 6).padding(.vertical, 2).background(Palette.badge, in: .capsule) }
            if known { Image(systemName: "chevron.right").mtFont(.caption).foregroundStyle(Color.inkSoft) }
        }
        .padding(12).contentShape(.rect).opacity(known ? 1 : 0.55)
        .accessibilityElement(children: .combine)
    }
    private func moduleTone(_ module: API.SatModule) -> Color {
        if module.status == nil { return .gray }
        return module.down ? .bad : .good
    }
    private func moduleSubtitle(_ module: API.SatModule, known: Bool) -> String {
        if !known { return "Cần cập nhật app để dùng" }
        if module.down { return "Mất kết nối web vệ tinh, thử lại sau" }
        return module.subtitle ?? ""
    }
}

/// Màn riêng của từng web vệ tinh (id theo /api/app/modules).
struct SatelliteDestination: View {
    let id: String
    var body: some View {
        switch id {
        case "hr": HRHome()
        default: MissingPage(title: "Web vệ tinh", message: "Cần cập nhật app để dùng phần này.").brandNav()
        }
    }
}

#if DEBUG
/// Bản Debug: MEGATECH_TOUR=1 tự đi qua tab Tổng quan (cuộn các bảng, mở trang bộ phận) rồi các tab khác, để workflow
/// "iOS preview" quay video trên máy ảo (máy ảo không chạm được). MEGATECH_TOUR=reload: lượt xem tải lại (xem reload).
/// MEGATECH_TOUR=kypos / kypos-mo-lai: đổi kỳ, POS rồi tắt app, mở lại vẫn giữ (xem periodPos).
/// MEGATECH_TOUR=chamso: chạm số mở đúng trang, giữ bộ lọc (xem tapNumbers).
/// MEGATECH_TOUR_SEARCH=1: ô tìm tab Đơn hàng và Hồ sơ khách (xem search).
enum DebugTour {
    @MainActor static func run(nav: AppNav) async {
        // Bản 24: lượt chụp Quét voucher (số ảo) mở thẳng màn quét.
        if ProcessInfo.processInfo.environment["MEGATECH_VOUCHER_MO"] == "1" {
            try? await Task.sleep(for: .milliseconds(600))
            nav.main = .overview; nav.overviewPath = [.page("voucher")]
            return
        }
        if let shot = ProcessInfo.processInfo.environment["MEGATECH_SHOT"], !shot.isEmpty {
            if shot == "lan3-sequence" {
                let flagURL = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("shot_ready.txt")
                try? FileManager.default.removeItem(at: flagURL)
                ChatRules.accepted = true
                await ChatStore.shared.load(me: nil)
                let today = VNDate.string(.now)
                let monthStart = VNDate.monthStart()
                let l3Plan: [(String, @MainActor () async -> Void)] = [
                    // P10 + P2 (ROAS đồng nhất): Tổng quan 4 bộ phận — chip % và ROAS nguyên vẹn không cắt
                    ("l3-01-p10-tong-quan-chip", {
                        GlobalSearchCenter.shared.isPresented = false
                        DemoMode.resetCallDelegationForTesting()
                        nav.filterNotice = nil
                        nav.pos = ""; nav.product = "all"; nav.hrUnit = nil
                        nav.period = .today; nav.overviewPath = []; nav.main = .overview
                        try? await Task.sleep(for: .milliseconds(550))
                        nav.overviewScroll = "sale"
                    }),
                    // P2 (1): Thẻ ZBS cảnh báo hoàn Oxytetra trong Chat ghi đúng 5 đơn · 40,0%
                    ("l3-02-p2-chat-zbs-oxytetra", {
                        nav.main = .chat
                        try? await Task.sleep(for: .milliseconds(300))
                        ChatStore.shared.openRoomId = "bot"
                    }),
                    // P9 + P2 (1 & 2): Bấm nút trên thẻ ZBS Oxytetra -> hiện băng báo "Đang lọc từ thẻ thông báo: OXY · Tháng này" + tab Vận đơn 5 đơn, hoàn 2/5 = 40,0%
                    ("l3-03-p9-p2-vandon-oxytetra", {
                        ChatStore.shared.openRoomId = "__root__"
                        try? await Task.sleep(for: .milliseconds(180))
                        nav.pos = ""; nav.period = .today
                        ZbsActionRouter.handle("app://van-don?period=month&pos=oxytetra", nav: nav)
                    }),
                    // P2 (3 & 4): Xếp hạng Marketer & Tổng quan MKT (Tháng này) — Số ĐT cộng đúng, ROAS khớp 100%
                    ("l3-04-p2-mkt-phones-roas", {
                        nav.filterNotice = nil
                        nav.pos = ""; nav.period = .month
                        nav.main = .overview
                        nav.overviewPath = [.dept(.mkt, period: .month)]
                        try? await Task.sleep(for: .milliseconds(650))
                        DebugTap.shared.tap("open-mkt-rank")
                    }),
                    // P4: Lọc 1 POS (Siêu Vô Gạo) — Chi phí QC ghi "—" / chưa tách theo POS, không ghi "của mọi POS"
                    ("l3-05-p4-loc-1pos-mkt", {
                        DebugTap.shared.tap("close-mkt-rank")
                        try? await Task.sleep(for: .milliseconds(300))
                        nav.overviewPath = []
                        nav.pos = "sieu-vo-gao"; nav.period = .month
                        nav.main = .overview
                        try? await Task.sleep(for: .milliseconds(600))
                        nav.overviewScroll = "mkt"
                    }),
                    // P1 + P3: Tab CSKH — Cuộc gọi đã lưu bền trên ổ đĩa + "Khách đang cầm" hiện đủ tên POS và tên nhân viên không bị cắt
                    ("l3-06-p1-p3-cskh-khach-cam", {
                        nav.pos = ""; nav.period = .today
                        if CallDraftStore.load().isEmpty {
                            var sample = CallDraftStore.load()
                            sample.append(LocalLoggedCall(
                                id: "persist-demo-1",
                                customerRef: "ref_demo_svg_01",
                                posId: "sieu-vo-gao",
                                posName: "Siêu Vô Gạo",
                                customerName: "Khách Mẫu Đồng Tháp 01",
                                maskedPhone: "090•••1101",
                                channel: "Sim",
                                outcome: "Nghe máy",
                                answered: true,
                                note: "Khách xác nhận lấy thêm 2 thùng vụ Đông Xuân (đã lưu bền trên máy)",
                                callbackHHMM: nil,
                                createdAt: Date.now,
                                hourVN: 10
                            ))
                            CallDraftStore.save(sample)
                        }
                        nav.cskhPath = []; nav.main = .cskh
                        try? await Task.sleep(for: .milliseconds(450))
                        nav.cskhPath = [.page("care")]
                    }),
                    // P6: Ghi cuộc gọi khi đang lọc 1 POS (oxytetra) vẫn tìm khách trên mọi POS + tự bung bàn phím ngay lần chạm đầu
                    ("l3-07-p6-ghi-cuoc-goi-moi-pos", {
                        nav.pos = "oxytetra"
                        nav.main = .cskh; nav.cskhPath = []
                        try? await Task.sleep(for: .milliseconds(250))
                        DebugTap.shared.tap("open-call-log")
                        try? await Task.sleep(for: .milliseconds(550))
                        DebugTap.shared.tap("type-call-q")
                    }),
                    // P7: Màn danh sách cuộc gọi của nhân viên (S7) có nút "< CSKH" quay lại rõ ràng
                    ("l3-08-p7-cuoc-goi-nv-back", {
                        DebugTap.shared.tap("close-call-log")
                        try? await Task.sleep(for: .milliseconds(350))
                        nav.pos = ""
                        nav.main = .cskh
                        nav.cskhPath = [.staffCalls(StaffCallHistoryQuery(authorId: "cskh-1", authorName: "NV905 - Nguyễn Minh Tâm", start: monthStart, end: today, posIds: []))]
                    }),
                    // S16.1 + S16.2/3 OFF (mặc định): Tài khoản B không cầm khách -> nút Gọi mờ, ghi "Khách do NV901 đang cầm", KHÔNG hiện nút cấp quyền/chuyển khách
                    ("l3-09-s16-b-khong-cam-nut-mo", {
                        nav.cskhPath = []
                        DemoMode.resetCallDelegationForTesting()
                        DemoMode.isGoiCapQuyenEnabled = false
                        DemoMode.currentDemoActor = "colleague"
                        nav.main = .ops
                        nav.ordersPath = [.order("sieu-vo-gao:MT90101")]
                    }),
                    // S16.1 (Leader mở đơn): gọi thẳng được, nút Gọi sáng, công tắc vẫn tắt nên không có nút cấp quyền
                    ("l3-10-s16-leader-goi-duoc", {
                        DemoMode.isGoiCapQuyenEnabled = false
                        DemoMode.currentDemoActor = "leader"
                        nav.ordersPath = []
                        try? await Task.sleep(for: .milliseconds(180))
                        nav.ordersPath = [.order("sieu-vo-gao:MT90101")]
                    }),
                    // S16.2 & S16.3 (Khi bật thử công tắc goi_cap_quyen_v1): hiện nút "Cho người khác gọi", "Chuyển khách", danh sách quyền gọi
                    ("l3-11-s16-bat-cong-tac-thu", {
                        DemoMode.isGoiCapQuyenEnabled = true
                        DemoMode.currentDemoActor = "holder"
                        nav.ordersPath = []
                        try? await Task.sleep(for: .milliseconds(180))
                        nav.ordersPath = [.order("sieu-vo-gao:MT90101")]
                    }),
                    // S16.2 (A cấp quyền cho B "hôm nay" -> B mở đơn nút Gọi sáng + ghi "Đang được cấp quyền gọi tạm thời")
                    ("l3-12-s16-b-duoc-cap-quyen", {
                        DemoMode.isGoiCapQuyenEnabled = true
                        DemoMode.currentDemoActor = "holder"
                        _ = try? await API.grantCallPermission(customerRef: nil, orderPk: "sieu-vo-gao:MT90101", recipientUserId: "cskh-2", duration: "today")
                        DemoMode.currentDemoActor = "colleague"
                        nav.ordersPath = []
                        try? await Task.sleep(for: .milliseconds(180))
                        nav.ordersPath = [.order("sieu-vo-gao:MT90101")]
                    }),
                ]
                try? await Task.sleep(for: .milliseconds(900))
                for (name, action) in l3Plan {
                    await action()
                    try? await Task.sleep(for: .milliseconds(1600))
                    try? Data(name.utf8).write(to: flagURL, options: .atomic)
                    for _ in 0..<120 {
                        if !FileManager.default.fileExists(atPath: flagURL.path) { break }
                        try? await Task.sleep(for: .milliseconds(80))
                    }
                }
                DemoMode.resetCallDelegationForTesting()
                nav.filterNotice = nil
                nav.pos = ""; nav.period = .today; nav.main = .overview; nav.overviewPath = []
                return
            }
            if shot == "lan4-sequence" {
                let flagURL = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("shot_ready.txt")
                try? FileManager.default.removeItem(at: flagURL)
                ChatRules.accepted = true
                await ChatStore.shared.load(me: nil)
                let today = VNDate.string(.now)
                let monthStart = VNDate.monthStart()
                let l4Plan: [(String, @MainActor () async -> Void)] = [
                    // Q2 (P6): Mở hộp Ghi cuộc gọi -> bàn phím tự lên (TRƯỚC: bàn phím chữ; SAU: bàn phím số + nút đổi sang chữ)
                    ("l4-01-q2-ghi-cuoc-goi-ban-phim", {
                        GlobalSearchCenter.shared.isPresented = false
                        DemoMode.resetCallDelegationForTesting()
                        CallDraftStore.save([])
                        nav.filterNotice = nil
                        nav.pos = ""; nav.period = .today
                        nav.main = .cskh; nav.cskhPath = []
                        try? await Task.sleep(for: .milliseconds(350))
                        DebugTap.shared.tap("open-call-log")
                        try? await Task.sleep(for: .milliseconds(550))
                    }),
                    // Q3 (P9): Đang ở Vận đơn kỳ Tháng này, bấm nút trên thẻ thông báo ZBS `app://van-don?period=today&pos=sieu-vo-gao` -> phải đổi CẢ POS lẫn Kỳ
                    ("l4-02-q3-zbs-doi-ca-pos-va-ky", {
                        DebugTap.shared.tap("close-call-log")
                        try? await Task.sleep(for: .milliseconds(350))
                        nav.filterNotice = nil
                        nav.pos = ""; nav.period = .month; nav.opsPeriod = .month
                        nav.ordersPath = []; nav.main = .ops
                        try? await Task.sleep(for: .milliseconds(450))
                        ZbsActionRouter.handle("app://van-don?period=today&pos=sieu-vo-gao", nav: nav)
                    }),
                    // Q4 (P7): Màn danh sách cuộc gọi nhân viên -> có nút quay lại và KHÔNG có cuộc gọi nào ở giờ tương lai
                    ("l4-03-q4-cuoc-goi-khong-gio-tuong-lai", {
                        nav.filterNotice = nil
                        nav.pos = ""; nav.period = .today
                        nav.main = .cskh
                        nav.cskhPath = [.staffCalls(StaffCallHistoryQuery(authorId: "cskh-1", authorName: "NV905 - Nguyễn Minh Tâm", start: monthStart, end: today, posIds: []))]
                    }),
                    // Q5: Bảng nhân sự CSKH (khi lọc Siêu Vô Gạo + có 1 cuộc gọi vừa ghi trên máy) -> tổng các dòng khớp tuyệt đối với ô Tổng cuộc gọi (4 == 4, không còn 3 vs 4)
                    ("l4-04-q5-bang-nhan-su-cskh-khop-tong", {
                        nav.cskhPath = []
                        CallDraftStore.save([
                            LocalLoggedCall(
                                id: "l4-q5-local-1",
                                customerRef: "ref_demo_svg_01",
                                posId: "sieu-vo-gao",
                                posName: "Siêu Vô Gạo",
                                customerName: "Khách Mẫu Đồng Tháp 01",
                                maskedPhone: "090•••1101",
                                channel: "Sim",
                                outcome: "Nghe máy · Quan tâm",
                                answered: true,
                                note: "Khách hẹn lấy thêm 2 thùng vụ Đông Xuân",
                                callbackHHMM: nil,
                                createdAt: Date.now.addingTimeInterval(-300),
                                hourVN: 9
                            )
                        ])
                        nav.pos = "sieu-vo-gao"; nav.period = .today
                        nav.main = .cskh
                        try? await Task.sleep(for: .milliseconds(350))
                        DebugTap.shared.tap("reload-cskh-drafts")
                        try? await Task.sleep(for: .milliseconds(450))
                        DebugTap.shared.tap("cuon:cskh-calls-today")
                    }),
                    // Q6: Hồ sơ khách › Lịch sử mua -> đơn giao cũ nhất gắn "Lần đầu", đơn mới hơn gắn "Mua lại 1", "Mua lại 2" đúng thứ tự thời gian
                    ("l4-05-q6-lich-su-mua-lan-dau-mua-lai", {
                        CallDraftStore.save([])
                        DebugTap.shared.tap("reload-cskh-drafts")
                        nav.pos = ""; nav.period = .today
                        DemoMode.currentDemoActor = "leader"
                        nav.main = .ops
                        nav.ordersPath = [.customerRef(ref: "ref_demo_03", posId: "thuy-san", maskedPhone: "093•••3303", fromChat: false)]
                        try? await Task.sleep(for: .milliseconds(750))
                        DebugTap.shared.tap("cust-history-tab")
                    }),
                    // Q7: Máy chủ Chat trả 404 ngoài chế độ Demo -> tuyệt đối KHÔNG hiện phòng chat mẫu hay số viết sẵn
                    ("l4-06-q7-chat-404-khong-hien-mau", {
                        nav.ordersPath = []
                        ChatStore.shared.simulate404ForTesting = true
                        ChatStore.shared.loaded = false
                        ChatStore.shared.rooms = []
                        ChatStore.shared.people = []
                        await ChatStore.shared.load(me: nil)
                        nav.main = .chat
                    }),
                ]
                try? await Task.sleep(for: .milliseconds(900))
                for (name, action) in l4Plan {
                    await action()
                    try? await Task.sleep(for: .milliseconds(1500))
                    try? Data(name.utf8).write(to: flagURL, options: .atomic)
                    for _ in 0..<120 {
                        if !FileManager.default.fileExists(atPath: flagURL.path) { break }
                        try? await Task.sleep(for: .milliseconds(80))
                    }
                }
                ChatStore.shared.simulate404ForTesting = false
                ChatStore.shared.loaded = false
                await ChatStore.shared.load(me: nil)
                CallDraftStore.save([])
                DemoMode.resetCallDelegationForTesting()
                nav.filterNotice = nil
                nav.pos = ""; nav.period = .today; nav.main = .overview; nav.overviewPath = []
                return
            }
            if shot == "lan2-sequence" {
                let flagURL = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("shot_ready.txt")
                try? FileManager.default.removeItem(at: flagURL)
                ChatRules.accepted = true
                await ChatStore.shared.load(me: nil)
                let today = VNDate.string(.now)
                let monthStart = VNDate.monthStart()
                let l2Plan: [(String, @MainActor () async -> Void)] = [
                    ("l2-01-tong-quan-2a", {
                        GlobalSearchCenter.shared.isPresented = false
                        nav.pos = ""; nav.product = "all"; nav.hrUnit = nil
                        nav.period = .today; nav.overviewPath = []; nav.main = .overview
                    }),
                    ("l2-01b-4-bo-phan-2a", {
                        nav.main = .overview
                        nav.overviewScroll = "sale"
                    }),
                    ("l2-02-s6-chat-zbs", {
                        nav.main = .chat
                        try? await Task.sleep(for: .milliseconds(350))
                        ChatStore.shared.openRoomId = "bot"
                    }),
                    ("l2-03-s6-chat-don", {
                        nav.main = .chat
                        try? await Task.sleep(for: .milliseconds(250))
                        ChatStore.shared.openRoomId = "g-vandon"
                    }),
                    ("l2-04-s6-thong-bao", {
                        ChatStore.shared.openRoomId = "__root__"
                        nav.morePath = []; nav.main = .more
                        try? await Task.sleep(for: .milliseconds(250))
                        nav.morePath = [.alerts]
                    }),
                    ("l2-05-cskh-tab", {
                        nav.morePath = []
                        nav.pos = ""; nav.period = .today
                        nav.cskhPath = []; nav.main = .cskh
                        try? await Task.sleep(for: .milliseconds(450))
                        nav.cskhPath = [.page("care")]
                    }),
                    ("l2-06-s8-ghi-cuoc-goi", {
                        nav.main = .cskh; nav.cskhPath = []
                        DebugTap.shared.tap("open-call-log")
                        try? await Task.sleep(for: .milliseconds(500))
                        DebugTap.shared.tap("type-call-q")
                    }),
                    ("l2-07-s7-cuoc-goi-nv", {
                        DebugTap.shared.tap("close-call-log")
                        try? await Task.sleep(for: .milliseconds(350))
                        nav.main = .cskh
                        nav.cskhPath = [.staffCalls(StaffCallHistoryQuery(authorId: "cskh-1", authorName: "NV905 - Nguyễn Minh Tâm", start: monthStart, end: today, posIds: []))]
                    }),
                    ("l2-08-van-don-ngay-hang", {
                        nav.cskhPath = []
                        nav.pos = ""; nav.period = .month
                        nav.ordersPath = []; nav.main = .ops
                    }),
                    ("l2-09-trang-dvvc-spx", {
                        nav.main = .ops
                        nav.ordersPath = [.carrierDetail(CarrierDetailQuery(carrier: "SPX", start: monthStart, end: today, posIds: []))]
                    }),
                    ("l2-10-don-cho-xac-nhan", {
                        nav.main = .ops
                        nav.ordersPath = [.orders(OrderQuery(start: monthStart, end: today, group: "unconfirmed", basis: "created", title: "Đơn chờ xác nhận"))]
                    }),
                    ("l2-11-chi-tiet-don", {
                        nav.main = .ops
                        nav.ordersPath = [.order("mgt-apex:MT90102")]
                    }),
                    ("l2-12-xep-hang-mkt", {
                        nav.ordersPath = []
                        nav.pos = ""; nav.period = .month
                        nav.main = .overview
                        nav.overviewPath = [.dept(.mkt, period: .month)]
                        try? await Task.sleep(for: .milliseconds(700))
                        DebugTap.shared.tap("open-mkt-rank")
                    }),
                    ("l2-13-kpi-theo-nguoi", {
                        DebugTap.shared.tap("close-mkt-rank")
                        try? await Task.sleep(for: .milliseconds(300))
                        nav.overviewPath = []
                        nav.period = .month; nav.main = .more
                        nav.morePath = [.page("sale-kpi")]
                    }),
                    ("l2-14-loc-1-pos", {
                        nav.morePath = []
                        nav.pos = "sieu-vo-gao"; nav.period = .month
                        nav.overviewPath = []; nav.main = .overview
                    }),
                    ("l2-15-bao-cao-thang", {
                        nav.pos = ""; nav.period = .month
                        nav.main = .more
                        nav.morePath = [.page("monthly")]
                    }),
                    ("l2-16-them-ca-nhan", {
                        nav.pos = ""
                        nav.main = .more
                        nav.morePath = [.profile]
                    }),
                ]
                try? await Task.sleep(for: .milliseconds(900))
                for (name, action) in l2Plan {
                    await action()
                    try? await Task.sleep(for: .milliseconds(1600))
                    try? Data(name.utf8).write(to: flagURL, options: .atomic)
                    for _ in 0..<120 {
                        if !FileManager.default.fileExists(atPath: flagURL.path) { break }
                        try? await Task.sleep(for: .milliseconds(80))
                    }
                }
                nav.pos = ""; nav.period = .today; nav.main = .overview; nav.overviewPath = []
                return
            }
            if shot == "s1-s5-sequence" {
                let flagURL = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("shot_ready.txt")
                try? FileManager.default.removeItem(at: flagURL)
                let sPlan: [(String, @MainActor () async -> Void)] = [
                    ("s2-tong-quan-hom-nay", {
                        GlobalSearchCenter.shared.isPresented = false
                        nav.pos = ""; nav.product = "all"; nav.hrUnit = nil
                        nav.period = .today; nav.overviewPath = []; nav.main = .overview
                    }),
                    ("s2-cskh-tab", {
                        GlobalSearchCenter.shared.isPresented = false
                        nav.cskhPath = []; nav.main = .cskh
                        try? await Task.sleep(for: .milliseconds(450))
                        nav.cskhPath = [.page("care")]
                    }),
                    ("s2-tim-kiem-kinh-lup", {
                        nav.main = .overview
                        GlobalSearchCenter.shared.open(query: "MT901")
                    }),
                    ("s3-van-don-thang", {
                        GlobalSearchCenter.shared.isPresented = false
                        nav.ordersPath = []; nav.main = .ops
                    }),
                    ("s3b-trang-dvvc-vtp", {
                        GlobalSearchCenter.shared.isPresented = false
                        nav.main = .ops
                        nav.ordersPath = [.carrierDetail(CarrierDetailQuery(carrier: "VTP", start: VNDate.monthStart(), end: VNDate.string(.now), posIds: []))]
                    }),
                    ("s3b-danh-sach-don-dvvc", {
                        nav.main = .ops
                        nav.ordersPath = [.orders(OrderQuery(start: VNDate.monthStart(), end: VNDate.string(.now), group: "shipped", basis: "sent", dem: "chuyen-di", title: "Đơn xuất đi trong tháng"))]
                    }),
                    ("s4-chi-tiet-don-substatus", {
                        nav.main = .ops
                        nav.ordersPath = [
                            .orders(OrderQuery(start: VNDate.monthStart(), end: VNDate.string(.now), group: "shipped", basis: "sent", dem: "chuyen-di", title: "Đơn xuất đi")),
                            .order("mgt-apex:MT90102")
                        ]
                    }),
                    ("s1-xep-hang-marketer", {
                        nav.ordersPath = []
                        nav.period = .month
                        nav.main = .overview
                        nav.overviewPath = [.dept(.mkt, period: .month)]
                        try? await Task.sleep(for: .milliseconds(700))
                        DebugTap.shared.tap("open-mkt-rank")
                    }),
                    ("s5-kpi-theo-nguoi-sale", {
                        DebugTap.shared.tap("close-mkt-rank")
                        try? await Task.sleep(for: .milliseconds(300))
                        nav.period = .month
                        nav.main = .more
                        nav.morePath = [.page("sale-kpi")]
                    }),
                ]
                try? await Task.sleep(for: .milliseconds(900))
                for (name, action) in sPlan {
                    await action()
                    try? await Task.sleep(for: .milliseconds(1600))
                    try? Data(name.utf8).write(to: flagURL, options: .atomic)
                    for _ in 0..<100 {
                        if !FileManager.default.fileExists(atPath: flagURL.path) { break }
                        try? await Task.sleep(for: .milliseconds(80))
                    }
                }
                GlobalSearchCenter.shared.isPresented = false
                nav.period = .today; nav.main = .overview; nav.overviewPath = []
                return
            }
            if shot == "sequence" {
                let flagURL = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("shot_ready.txt")
                try? FileManager.default.removeItem(at: flagURL)
                let plan: [(String, @MainActor () async -> Void)] = [
                    ("tong-quan", {
                        nav.pos = ""; nav.product = "all"; nav.hrUnit = nil
                        nav.period = .month; nav.overviewPath = []; nav.tab = .overview
                    }),
                    ("hom-nay", {
                        nav.homePath = []; nav.tab = .home
                    }),
                    ("don-hang", {
                        nav.period = .month; nav.ordersPath = []; nav.tab = .orders
                    }),
                    ("doi-soat-don", {
                        nav.period = .month; nav.tab = .orders
                        nav.ordersPath = [.orders(OrderQuery(start: VNDate.monthStart(), end: VNDate.string(.now), group: "closed", basis: "confirmed", title: "Đơn đã chốt & Người xác nhận"))]
                    }),
                    ("chi-tiet-don", {
                        nav.period = .month; nav.tab = .orders
                        nav.ordersPath = [
                            .orders(OrderQuery(start: VNDate.monthStart(), end: VNDate.string(.now), group: "closed", basis: "confirmed", title: "Đơn đã chốt")),
                            .order("sieu-vo-gao:MT90101")
                        ]
                    }),
                    ("phong-ban", {
                        nav.ordersPath = []; nav.deptsPath = []; nav.tab = .depts
                    }),
                    ("phong-sale", {
                        nav.period = .month; nav.tab = .depts
                        nav.deptsPath = [.dept(.sale, period: .month, page: "compare")]
                    }),
                    ("them", {
                        nav.deptsPath = []; nav.morePath = []; nav.tab = .more
                    }),
                    ("ca-nhan", {
                        nav.tab = .more
                        nav.morePath = [.profile]
                    }),
                ]
                try? await Task.sleep(for: .milliseconds(900))
                for (name, action) in plan {
                    await action()
                    try? await Task.sleep(for: .milliseconds(1600))
                    try? Data(name.utf8).write(to: flagURL, options: .atomic)
                    for _ in 0..<100 {
                        if !FileManager.default.fileExists(atPath: flagURL.path) { break }
                        try? await Task.sleep(for: .milliseconds(80))
                    }
                }
                nav.period = .month; nav.tab = .overview; nav.overviewPath = []
                return
            }
            if shot == "chat-sequence" {
                let flagURL = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("shot_ready.txt")
                try? FileManager.default.removeItem(at: flagURL)
                ChatRules.accepted = true
                await ChatStore.shared.load(me: nil)
                let chatPlan: [(String, @MainActor () async -> Void)] = [
                    ("chat-01-danh-sach", {
                        ChatStore.shared.openRoomId = nil
                        nav.tab = .chat
                    }),
                    ("chat-02-phong-chat", {
                        nav.tab = .chat
                        ChatStore.shared.openRoomId = "g-sale1"
                    }),
                    ("chat-03-khay-tien-ich", {
                        DebugTap.shared.tap("chat-tools")
                    }),
                    ("chat-04-tuy-chon-zalo", {
                        DebugTap.shared.tap("chat-info")
                    }),
                    ("chat-05-khung-bo-1-1", {
                        DebugTap.shared.tap("chat-close-sheets")
                        try? await Task.sleep(for: .milliseconds(350))
                        ChatStore.shared.openRoomId = "d-p5"
                    }),
                ]
                try? await Task.sleep(for: .milliseconds(900))
                for (name, action) in chatPlan {
                    await action()
                    try? await Task.sleep(for: .milliseconds(1500))
                    try? Data(name.utf8).write(to: flagURL, options: .atomic)
                    for _ in 0..<100 {
                        if !FileManager.default.fileExists(atPath: flagURL.path) { break }
                        try? await Task.sleep(for: .milliseconds(80))
                    }
                }
                DebugTap.shared.tap("chat-close-sheets")
                return
            }
            nav.pos = ""; nav.product = "all"; nav.hrUnit = nil
            switch shot {
            case "tong-quan":
                nav.period = .month; nav.tab = .overview; nav.overviewPath = []
            case "hom-nay":
                nav.tab = .home; nav.homePath = []
            case "don-hang":
                nav.period = .month; nav.tab = .orders; nav.ordersPath = []
            case "phong-ban":
                nav.tab = .depts; nav.deptsPath = []
            case "them":
                nav.tab = .more
            case "phong-sale":
                nav.period = .month; nav.tab = .depts; nav.deptsPath = []
                try? await Task.sleep(for: .milliseconds(250))
                nav.deptsPath = [.dept(.sale, period: .month, page: "compare")]
            case "doi-soat-don":
                nav.period = .month; nav.tab = .orders; nav.ordersPath = []
                try? await Task.sleep(for: .milliseconds(250))
                nav.ordersPath = [.orders(OrderQuery(start: VNDate.monthStart(), end: VNDate.string(.now), group: "closed", basis: "confirmed", title: "Đơn đã chốt & Người xác nhận"))]
            default:
                break
            }
            return
        }
        if ProcessInfo.processInfo.environment["MEGATECH_TOUR_SEARCH"] == "1" { await search(nav: nav); return }
        let mode = ProcessInfo.processInfo.environment["MEGATECH_TOUR"]
        if mode == "giaodien" { await interfaceTour(nav: nav); return }
        if mode == "reload" { await reload(nav: nav); return }
        if mode == "kypos" { await periodPos(nav: nav); return }
        if mode == "kypos-mo-lai" { await periodPosReopened(nav: nav); return }
        if mode == "chamso" { await tapNumbers(nav: nav); return }
        if mode == "team" { await team(nav: nav); return }
        if mode == "mktnv" { await marketingStaff(nav: nav); return }
        if mode == "xnkho" { await warehouse(nav: nav); return }
        guard mode == "1" else { return }
        let steps: [(Double, () -> Void)] = [
            (6, { nav.overviewScroll = CompanyDept.mkt.rawValue }),
            (4, { nav.overviewPath = [.dept(.mkt, period: .month)] }),
            (8, { nav.overviewPath = [] }),
            (3, { nav.overviewScroll = CompanyDept.vandon.rawValue }),
            (4, { nav.overviewPath = [.dept(.vandon, period: .month)] }),
            (8, { nav.overviewPath = [] }),
            (2, { nav.tab = .home }),
            (8, { nav.homePath = [.dept(.vandon, period: .today)] }),
            (6, { nav.homePath = [] }),
            (2, { nav.tab = .orders }),
            (6, { nav.tab = .depts }),
            (6, { nav.tab = .more }),
            (6, { nav.tab = .overview; nav.overviewScroll = CompanyDept.sale.rawValue }),
        ]
        await play(steps)
    }

    @MainActor private static func interfaceTour(nav: AppNav) async {
        nav.period = .month; nav.pos = ""; nav.product = "all"; nav.hrUnit = nil
        func mark(_ stage: String) { print("[UI] moc=\(stage)"); fflush(stdout) }
        func pause(_ stage: String, seconds: Double = 8) async {
            await play([(seconds, {})]); mark(stage); await play([(4, {})])
        }
        func ready(_ check: () -> Bool) async -> Bool {
            for _ in 0..<240 {
                if check() { return true }
                if MktNvTour.failed { break }
                try? await Task.sleep(for: .milliseconds(250))
            }
            mark("loi-tai"); return false
        }
        /// Chờ số của màn về xong (LoadBoard) rồi mới in mốc: không chụp lúc còn khung xương, và màn sau không phải xếp hàng sau
        /// request của màn trước trên web ảo. Lỗi tải thì in loi-tai.
        func loaded(_ names: [String], since t: Date) async -> Bool {
            if await LoadBoard.settle(names, since: t) { return true }
            // Lỗi tải (web ảo nghẽn): tải lại màn đang hiện một lần như kéo để làm mới, và bấm mọi nút Thử lại đang hiện;
            // chờ xong lượt mới rồi mới in mốc. Lần hai vẫn lỗi mới in loi-tai.
            print("[UI] tai-lai \(names.joined(separator: ","))"); fflush(stdout)
            let again = Date()
            DebugReload.shared.tick += 1
            DebugRetry.shared.tick += 1
            if await LoadBoard.settle(names, since: again, fresh: true) { return true }
            mark("loi-tai"); return false
        }
        var t = Date()
        await play([(0.35, { nav.tab = .home; nav.homePath = [] })])
        guard await loaded(["trang-chu", "canh-bao"], since: t) else { return }
        await pause("hom-nay", seconds: 2)
        // Phần dưới Hôm nay: MKT + Vận đơn, rồi Cần xử lý + Lối tắt + Ca đang chạy; rồi về đầu trang.
        DebugTap.shared.tap("cuon:hom-nay-2"); await pause("hom-nay-2", seconds: 2)
        DebugTap.shared.tap("cuon:hom-nay-3"); await pause("hom-nay-3", seconds: 2)
        DebugTap.shared.tap("cuon:tab-dau")
        // Tổng quan chụp ở đầu trang (tiêu đề, pill lọc, segmented, khối đầu), không cuộn xuống.
        t = Date()
        await play([(0.35, { nav.tab = .overview; nav.overviewPath = []; nav.overviewScroll = "dau:departments" })])
        guard await loaded(["tong-quan", "tien-do-thang"], since: t) else { return }
        await pause("tong-quan", seconds: 2)
        t = Date()
        nav.overviewScroll = "dau:metrics"
        guard await loaded(["trung-tam"], since: t) else { return }
        await pause("tong-quan-so-lieu", seconds: 2)
        // Khung 04: phần "Theo POS" của Tổng quan (cùng số trung-tam đã tải), chụp ở đầu trang.
        t = Date()
        nav.overviewScroll = "dau:pos"
        guard await loaded(["trung-tam"], since: t) else { return }
        await pause("tong-quan-pos", seconds: 2)
        nav.overviewScroll = "dau:departments"
        t = Date()
        await play([(0.35, { nav.tab = .orders; nav.ordersPath = [] })])
        guard await loaded(["don-hang", "don-hang-danh-sach"], since: t) else { return }
        await pause("don-hang", seconds: 2)
        await play([(0.35, { nav.tab = .depts; nav.deptsPath = [] })])
        await pause("phong-ban", seconds: 4)
        // Sale (khung 08A), rồi "Từng nhân viên" (khung 09A1) mở từ nút So sánh nhân viên.
        MktNvTour.compare = false; MktNvTour.failed = false
        t = Date()
        nav.deptsPath = [.dept(.sale, period: .month, page: "compare")]
        guard await ready({ MktNvTour.compare }) else { return }
        guard await loaded(["nhan-vien"], since: t) else { return }
        await pause("sale", seconds: 2)
        MktNvTour.compare = false
        t = Date()
        nav.deptsPath = [.dept(.sale, period: .month, page: "compare"), .dept(.sale, period: .month, page: "staff")]
        guard await ready({ MktNvTour.compare }) else { return }
        guard await loaded(["nhan-vien"], since: t) else { return }
        await pause("nhan-vien", seconds: 2)
        MktNvTour.staff = false; DebugTap.shared.tap("nv-mo")
        t = Date()
        guard await ready({ MktNvTour.staff }) else { return }
        guard await loaded(["nhan-vien-chi-tiet"], since: t) else { return }
        await pause("nhan-vien-mot", seconds: 2)
        // Từ ngăn sâu 3 lớp (Sale › Từng nhân viên › một người) đổi thẳng sang CSKH làm SwiftUI dựng lại trang Sale rồi huỷ mọi lượt tải
        // của CSKH (lượt chụp 3f941b4, 13/11). Về gốc Phòng ban trước rồi mới mở CSKH.
        await play([(0.3, { nav.deptsPath = [] }), (1.5, {})])
        t = Date()
        nav.deptsPath = [.dept(.cskh, period: .month)]
        guard await loaded(["tong-quan-cskh"], since: t) else { return }
        await pause("cskh", seconds: 2)
        MktNvTour.marketing = false
        t = Date()
        nav.deptsPath = [.dept(.mkt, period: .month)]
        guard await ready({ MktNvTour.marketing }) else { return }
        guard await loaded(["marketing"], since: t) else { return }
        await pause("mkt", seconds: 2)
        // R-POS: chọn một POS (POS đầu danh sách) ở CSKH và MKT; dòng [UIPOS] ghi tổng để so với Mọi POS.
        let onePos = PosBreakdown.order.first ?? ""
        t = Date()
        nav.deptsPath = [.dept(.cskh, period: .month, pos: onePos)]
        guard await loaded(["tong-quan-cskh"], since: t) else { return }
        await pause("cskh-mot-pos", seconds: 2)
        MktNvTour.marketing = false
        t = Date()
        nav.deptsPath = [.dept(.mkt, period: .month, pos: onePos)]
        guard await ready({ MktNvTour.marketing }) else { return }
        guard await loaded(["marketing"], since: t) else { return }
        await pause("mkt-mot-pos", seconds: 2)
        t = Date()
        nav.deptsPath = [.dept(.vandon, period: .month)]
        guard await loaded(["van-don"], since: t) else { return }
        await pause("van-don", seconds: 2)
        // Thông báo thuộc tab Trang chủ (khung Gemini: tab Trang chủ sáng), như khi bấm chuông.
        t = Date()
        nav.tab = .home; nav.homePath = [.alerts]
        guard await loaded(["canh-bao"], since: t) else { return }
        await pause("thong-bao", seconds: 2)
        DebugTap.shared.tap("cuon:thong-bao-2"); await pause("thong-bao-2", seconds: 2)
        await play([(0.35, { nav.tab = .more })])
        await pause("them", seconds: 4)
        nav.tab = .depts; nav.deptsPath = [.hr("overview")]; await pause("nhan-su")
        mark("xong")
    }

    @MainActor private static func marketingStaff(nav: AppNav) async {
        nav.period = .month; nav.pos = ""; nav.product = "all"; nav.hrUnit = nil
        nav.tab = .depts; nav.deptsPath = [.dept(.mkt, period: .month)]
        guard await mktWait("MKT", { MktNvTour.marketing }) else { return }
        mktMark("mkt-mo"); await play([(3, {})])
        for stage in ["mkt-pos", "mkt-xep-doanh-thu", "mkt-xep-khoa", "mkt-tat-ca-pos", "mkt-xep-cp-so", "mkt-hang", "mkt-hang-tl", "mkt-hang-team", "mkt-hang-chi-tiet", "mkt-hang-xem-rieng"] {
            if stage == "mkt-hang", !(await mktWait("MKT", { MktNvTour.rank })) { return }
            MktNvTour.done = false
            DebugTap.shared.tap(stage)
            guard await mktWait("MKT", { MktNvTour.done }) else { return }
            await play([(2, {})]); mktMark(stage)
            await play([(2, {})])
        }
        if ProcessInfo.processInfo.environment["MEGATECH_NV"] == "0" {
            print("[NV] moc=bo-qua"); mktMark("xong"); return
        }
        nav.deptsPath = [.dept(.sale, period: .month, page: "compare")]
        guard await mktWait("NV", { MktNvTour.compare }) else { return }
        mktMark("nv-ss")
        await play([(3, {})])
        DebugTap.shared.tap("nv-mo")
        guard await mktWait("NV", { MktNvTour.staff }) else { return }
        mktMark("nv-mo"); await play([(3, {})]); mktMark("nv-tom-tat"); await play([(3, {})])
        for stage in ["nv-trang-thai", "nv-ly-do", "nv-loc", "nv-don"] {
            MktNvTour.done = false; DebugTap.shared.tap(stage)
            guard await mktWait("NV", { MktNvTour.done }) else { return }
            await play([(2, {})]); mktMark(stage); await play([(2, {})])
        }
        nav.tab = .overview; nav.overviewPath = []; nav.overviewScroll = "nhan-vien"
        MktNvTour.staff = false
        // Home's existing TOP 5 hook opens the same destination as the row.
        for _ in 0..<120 {
            if !nav.overviewPath.isEmpty { break }
            DebugTap.shared.tap("nhan-vien")
            await play([(1.0, {})])
        }
        guard await mktWait("NV", { MktNvTour.staff }) else { return }
        print("[NV] tong-quan mo=1"); mktMark("nv-tong-quan")
        await play([(3, {})]); mktMark("xong")
    }
    @MainActor private static func mktWait(_ prefix: String, _ ready: () -> Bool) async -> Bool {
        for _ in 0..<240 {
            if MktNvTour.failed { break }
            if ready() { return true }
            try? await Task.sleep(for: .milliseconds(250))
        }
        print("[\(prefix)] moc=loi-tai"); fflush(stdout); return false
    }
    private static func mktMark(_ stage: String) {
        print("[\(stage.hasPrefix("nv-") ? "NV" : "MKT")] moc=\(stage)"); fflush(stdout)
    }

    /// I5a: dùng cùng hành động của chip, danh sách và nút bỏ chọn.
    @MainActor private static func team(nav: AppNav) async {
        print("[TEAM] dept=all ap=\(nav.hrUnit == nil ? "khong" : "co") trang=mo-app")
        fflush(stdout)
        if ProcessInfo.processInfo.environment["MEGATECH_TEAM_CASE"] == "reopen" {
            teamMark("mo-lai"); return
        }
        nav.period = .last; nav.pos = ""; nav.product = "all"
        nav.tab = .overview; nav.overviewPath = []
        TeamTourStatus.listReady = false; TeamTourStatus.chosen = false
        TeamTourStatus.tableReady = false; TeamTourStatus.overviewReady = false
        TeamTourStatus.cskhReady = false; TeamTourStatus.vanDonReady = false
        await play([(3, { DebugTap.shared.tap("team-mo") })])
        guard await waitTeam({ TeamTourStatus.listReady }) else { return }
        teamMark("danh-sach")
        await play([(3, { DebugTap.shared.tap("team-chon") })])
        guard await waitTeam({ TeamTourStatus.chosen }) else { return }
        // Đợi thẻ Tổng quan theo đúng team trước khi mở trang Sale.
        guard await waitTeam({ TeamTourStatus.overviewReady }) else { return }
        nav.overviewPath = [.dept(.sale, period: .last, page: "compare")]
        guard await waitTeam({ TeamTourStatus.tableReady }) else { return }
        await play([(2, { DebugTap.shared.tap("cuon:bang-nhan-vien") })])
        teamMark("sale")
        await play([(3, { nav.overviewPath = [] })])
        await play([(2, { nav.overviewScroll = "center" })])
        teamMark("tong-quan")
        await play([(4, { nav.overviewScroll = "muc-tieu-team" })])
        teamMark("muc-tieu")
        // Đủ thời gian quay các thẻ nguồn khác, kèm câu chưa lọc.
        await play([(4, { nav.overviewScroll = "van-hanh-team" })])
        teamMark("van-hanh")
        await play([(4, { nav.overviewScroll = "mua-lai-team" })])
        teamMark("mua-lai")
        await play([(4, { nav.overviewScroll = "khach-hang-team" })])
        teamMark("khach-hang")
        await play([(4, { nav.overviewPath = [.dept(.cskh, period: .last)] })])
        guard await waitTeam({ TeamTourStatus.cskhReady }) else { return }
        teamMark("cskh")
        if TeamTourStatus.hasCskh {
            TeamTourStatus.chosen = false; TeamTourStatus.listReady = false; TeamTourStatus.cskhReady = false
            await play([(4, { DebugTap.shared.tap("team-mo") })])
            guard await waitTeam({ TeamTourStatus.listReady }) else { return }
            DebugTap.shared.tap("team-chon-cskh")
            guard await waitTeam({ TeamTourStatus.chosen && TeamTourStatus.cskhReady }) else { return }
            await play([(2, { DebugTap.shared.tap("cuon:team-cskh-kpi") })])
            teamMark("cskh-team")
            await play([(4, { DebugTap.shared.tap("cuon:team-cskh-calls") })])
            teamMark("cskh-calls")
            // Quay lại team Sale cho Vận đơn và ca tắt app.
            TeamTourStatus.listReady = false; TeamTourStatus.chosen = false
            await play([(4, { DebugTap.shared.tap("team-mo") })])
            guard await waitTeam({ TeamTourStatus.listReady }) else { return }
            DebugTap.shared.tap("team-chon")
            guard await waitTeam({ TeamTourStatus.chosen }) else { return }
        } else { print("[TEAM] cskh-team=khong"); teamMark("cskh-team"); teamMark("cskh-calls") }
        await play([(4, { nav.overviewPath = [.dept(.vandon, period: .last)] })])
        guard await waitTeam({ TeamTourStatus.vanDonReady }) else { return }
        teamMark("van-don")
        // I5b: câu chưa lọc ở từng lối vào; các trang loại trừ giữ nguyên giao diện.
        await teamNoticePages(nav: nav)
        // Bỏ chọn qua đúng nút trên trang; chọn lại trước ca 6.3.7.
        nav.tab = .overview; nav.overviewPath = [.dept(.vandon, period: .last)]
        await play([(4, { DebugTap.shared.tap("team-bo") })])
        teamMark("bo")
        await play([(4, { nav.homePath = []; nav.tab = .home })])
        await play([(2, {})]); teamMark("trang-chu-khong-team")
        await play([(4, { nav.ordersPath = []; nav.tab = .orders })])
        await play([(2, {})]); teamMark("don-hang-khong-team")
        await play([(4, { nav.tab = .overview; nav.overviewPath = [.page("monthly")] })])
        await play([(2, {})]); teamMark("thang-khong-team")
        await play([(4, { nav.overviewPath = [.dept(.vandon, period: .last)] })])
        await play([(4, {})])
        // Chọn lại để ca tắt hẳn thật sự bắt đầu khi đang có team.
        TeamTourStatus.chosen = false; TeamTourStatus.listReady = false
        DebugTap.shared.tap("team-mo")
        guard await waitTeam({ TeamTourStatus.listReady }) else { return }
        DebugTap.shared.tap("team-chon")
        guard await waitTeam({ TeamTourStatus.chosen }) else { return }
        teamMark("tat-khi-con-team")
    }
    @MainActor private static func teamNoticePages(nav: AppNav) async {
        await play([(4, { nav.homePath = []; nav.tab = .home })])
        await play([(2, {})]); teamMark("trang-chu")
        await play([(4, { nav.ordersPath = []; nav.tab = .orders })])
        await play([(2, {})]); teamMark("don-hang")
        await play([(4, { nav.tab = .depts; nav.deptsPath = [] })])
        await play([(2, {})]); teamMark("phong-ban-khong-cau")
        await play([(4, { nav.tab = .more })])
        await play([(2, {})]); teamMark("them-khong-cau")
        await play([(4, { DebugTap.shared.tap("team-them-monthly") })])
        await play([(2, {})]); teamMark("bao-cao-thang")
        await play([(4, { DebugTap.shared.tap("team-them-dong") })])
        await play([(2, { DebugTap.shared.tap("team-them-metrics") })])
        await play([(2, {})]); teamMark("cach-tinh-khong-cau")
        await play([(4, { DebugTap.shared.tap("team-them-dong") })])
        let pages: [(String, Route)] = [
            ("bao-mat-khong-cau", .page("security")),
            ("cau-hinh-khong-cau", .page("config")),
            ("nhat-ky-khong-cau", .page("audit")),
            ("cai-dat-may-khong-cau", .page("app-settings")),
            ("thong-bao", .alerts), ("dong-bo", .alertsSync),
            ("mkt", .dept(.mkt, period: .last)),
            ("sale-data", .dept(.sale, period: .last, page: "batches")),
            ("sale-trong-ca", .dept(.sale, period: .last, page: "shift")),
            ("cskh-cuoc-goi", .dept(.cskh, period: .last, page: "calls")),
            ("trang-theo-id", .page("calls")),
            ("route-cuoc-goi", .calls(team: "cskh")),
            ("route-tong-quan", .overview), ("route-tham-chieu", .overviewRef),
            ("route-pos", .overviewPos("thuy-san")),
            ("danh-sach-don", .orders(HomeShortcuts.newOrders(VNDate.string(.now)))),
            ("sale-khong-cau-chung", .page("compare")),
            ("cskh-cau-rieng", .page("cskh-overview")),
        ]
        for (stage, route) in pages {
            await play([(4, { nav.tab = .overview; nav.overviewPath = [route] })])
            await play([(2, {})]); teamMark(stage)
        }
    }
    @MainActor private static func waitTeam(_ ready: () -> Bool) async -> Bool {
        // 2 phút: máy ảo CI chậm, lượt c9edf22 tải số CSKH quá 40 giây dù web ảo không lỗi.
        for _ in 0..<480 {
            if Task.isCancelled { return false }
            if ready() { return true }
            try? await Task.sleep(for: .milliseconds(250))
        }
        teamMark("loi-tai"); return false
    }
    private static func teamMark(_ code: String) {
        print("[TEAM] moc=\(code)"); fflush(stdout)
    }

    /// Đoạn 12-xn-kho: cùng đích chạm với bảng, kỳ Tháng trước, không ghi tên hay mã người.
    @MainActor private static func warehouse(nav: AppNav) async {
        if let test = ProcessInfo.processInfo.environment["MEGATECH_XNK_CASE"] {
            nav.tab = .overview; nav.overviewPath = [.dept(.sale, period: .last, page: "compare")]
            await playCompare([
                (8, { DebugTap.shared.tap("cuon:bang-nhan-vien") }),
                (2, { if test == "remember-set" { DebugTap.shared.tap("xnk-weekday") } }),
                (6, { if test == "remember-set" { DebugTap.shared.tap("xnk-diff") } }),
                (2, { DebugTap.shared.tap("xnk-cmp-log") }),
                (2, { warehouseMark(test) }),
            ], nav: nav, readyTimeout: .seconds(90))
            return
        }
        let steps: [(Double, () -> Void)] = [
            (2, { nav.tab = .overview; nav.overviewPath = [.dept(.sale, period: .last, page: "compare")] }),
            (7, { DebugTap.shared.tap("cuon:bang-nhan-vien") }),
            (4, { DebugTap.shared.tap("xnk-cot"); warehouseMark("cot") }),
            (3, { DebugTap.shared.tap("xnk-o"); warehouseMark("giai-thich") }),
            (5, { DebugTap.shared.tap("xnk-dong") }),
            (2, { DebugTap.shared.tap("xnk-ds"); warehouseMark("ds") }),
            (7, { nav.overviewPath = [.dept(.sale, period: .last, page: "compare")] }),
            (4, { DebugTap.shared.tap("cuon:bang-nhan-vien") }),
            (2, { DebugTap.shared.tap("xnk-chot") }),
            (7, { nav.overviewPath = [.dept(.sale, period: .last, page: "compare")] }),
            (2, { nav.overviewPath = [.dept(.cskh, period: .last)] }),
            (7, { DebugTap.shared.tap("cuon:bang-nhan-vien"); warehouseMark("cskh") }),
            (6, { DebugTap.shared.tap("cuon:hang-nhan-vien") }),
            (1, { DebugTap.shared.tap("xnk-cuon-kho"); warehouseMark("chu-lon") }),
            (4, { nav.overviewPath = [.dept(.sale, period: .last, page: "compare")] }),
            (7, { DebugTap.shared.tap("xnk-cmp-default") }),
            (5, { DebugTap.shared.tap("cuon:bang-nhan-vien") }),
            (2, { warehouseMark("controls") }),
            (2, { DebugTap.shared.tap("xnk-wave") }),
            (2, { DebugTap.shared.tap("cuon:hang-nhan-vien") }),
            (2, { warehouseMark("wave") }),
            (3, { DebugTap.shared.tap("xnk-diff") }),
            (2, { warehouseMark("diff") }),
            (3, { DebugTap.shared.tap("xnk-cum") }),
            (2, { warehouseMark("cum") }),
            (3, { DebugTap.shared.tap("xnk-weekday") }),
            (7, { DebugTap.shared.tap("cuon:bang-nhan-vien") }),
            (2, { warehouseMark("weekday") }),
            (3, { DebugTap.shared.tap("xnk-rate") }),
            (2, { DebugTap.shared.tap("cuon:hang-nhan-vien") }),
            (2, { warehouseMark("rate") }),
            (3, { DebugTap.shared.tap("xnk-custom") }),
            (8, { DebugTap.shared.tap("cuon:bang-nhan-vien") }),
            (2, { warehouseMark("custom") }),
            (2, { DebugTap.shared.tap("xnk-chart-closed") }),
            (2, { DebugTap.shared.tap("xnk-wave") }),
            (2, { DebugTap.shared.tap("cuon:bieu-do-so-cung-ky") }),
            (2, { warehouseMark("chart-closed-wave") }),
            (2, { DebugTap.shared.tap("xnk-chart-first") }),
            (2, { warehouseMark("chart-tip-first") }),
            (2, { DebugTap.shared.tap("xnk-chart-middle") }),
            (2, { warehouseMark("chart-tip-middle") }),
            (2, { DebugTap.shared.tap("xnk-chart-last") }),
            (2, { warehouseMark("chart-tip-last") }),
            (2, { DebugTap.shared.tap("xnk-chart-clear") }),
            (2, { DebugTap.shared.tap("xnk-diff") }),
            (2, { DebugTap.shared.tap("cuon:bieu-do-so-cung-ky") }),
            (2, { warehouseMark("chart-closed-diff") }),
            (2, { DebugTap.shared.tap("xnk-cum") }),
            (2, { DebugTap.shared.tap("cuon:bieu-do-so-cung-ky") }),
            (2, { warehouseMark("chart-closed-cum") }),
            (2, { DebugTap.shared.tap("xnk-chart-net") }),
            (2, { DebugTap.shared.tap("xnk-wave") }),
            (2, { DebugTap.shared.tap("cuon:bieu-do-so-cung-ky") }),
            (2, { warehouseMark("chart-net-wave") }),
            (2, { DebugTap.shared.tap("xnk-diff") }),
            (2, { DebugTap.shared.tap("cuon:bieu-do-so-cung-ky") }),
            (2, { warehouseMark("chart-net-diff") }),
            (2, { DebugTap.shared.tap("xnk-cum") }),
            (2, { DebugTap.shared.tap("cuon:bieu-do-so-cung-ky") }),
            (2, { warehouseMark("chart-net-cum") }),
            (2, { DebugTap.shared.tap("xnk-chart-rate") }),
            (2, { DebugTap.shared.tap("xnk-wave") }),
            (2, { DebugTap.shared.tap("cuon:bieu-do-so-cung-ky") }),
            (2, { warehouseMark("chart-rate-wave") }),
            (2, { DebugTap.shared.tap("xnk-diff") }),
            (2, { DebugTap.shared.tap("cuon:bieu-do-so-cung-ky") }),
            (2, { warehouseMark("chart-rate-diff") }),
            (2, { DebugTap.shared.tap("xnk-cum") }),
            (2, { DebugTap.shared.tap("cuon:bieu-do-so-cung-ky") }),
            (2, { warehouseMark("chart-rate-cum") }),
            (2, { DebugTap.shared.tap("xnk-chart-closed") }),
            (2, { DebugTap.shared.tap("xnk-wave") }),
            (2, { CompareTourStatus.ready = false; DebugTap.shared.tap("xnk-chart-year") }),
            (2, { DebugTap.shared.tap("cuon:bieu-do-so-cung-ky") }),
            (2, { warehouseMark("chart-year") }),
            (2, { CompareTourStatus.ready = false; DebugTap.shared.tap("xnk-chart-unequal") }),
            (2, { DebugTap.shared.tap("cuon:bieu-do-so-cung-ky") }),
            (2, { warehouseMark("chart-unequal") }),
            // I7: trở lại Tháng trước, cùng lần gọi staff-compare; chạm mini dùng đúng handler của ô.
            (7, { DebugTap.shared.tap("xnk-cmp-default") }),
            (2, { DebugTap.shared.tap("cuon:hang-nhan-vien") }),
            (2, { warehouseMark("rieng-before") }),
            (2, { DebugTap.shared.tap("xnk-rieng") }),
            (2, { warehouseMark("rieng") }),
            (2, { DebugTap.shared.tap("xnk-chart-first") }),
            (2, { warehouseMark("rieng-tip-first") }),
            (2, { DebugTap.shared.tap("xnk-chart-middle") }),
            (2, { warehouseMark("rieng-tip-middle") }),
            (2, { DebugTap.shared.tap("xnk-chart-last") }),
            (2, { warehouseMark("rieng-tip-last") }),
            (2, { DebugTap.shared.tap("xnk-chart-clear") }),
            (2, { DebugTap.shared.tap("cuon:hang-nhan-vien") }),
            (2, { warehouseMark("rieng-o") }),
            (2, { DebugTap.shared.tap("cuon:so-cung-ky") }),
            (2, { DebugTap.shared.tap("xnk-diff") }),
            (2, { warehouseMark("rieng-diff") }),
            (2, { DebugTap.shared.tap("xnk-cum") }),
            (2, { warehouseMark("rieng-cum") }),
            (2, { DebugTap.shared.tap("xnk-chart-net") }),
            (2, { warehouseMark("rieng-net") }),
            (2, { DebugTap.shared.tap("xnk-chart-rate") }),
            (2, { warehouseMark("rieng-rate") }),
            (2, { DebugTap.shared.tap("xnk-weekday") }),
            (2, { warehouseMark("rieng-mode") }),
            (7, { DebugTap.shared.tap("xnk-cmp-default") }),
            (2, { DebugTap.shared.tap("xnk-ca-doi") }),
            (2, { warehouseMark("rieng-ca-doi") }),
            (2, { DebugTap.shared.tap("xnk-rieng") }),
            (2, { warehouseMark("rieng-toggle-in") }),
            (2, { DebugTap.shared.tap("xnk-rieng") }),
            (2, { warehouseMark("rieng-toggle-out") }),
            (2, { DebugTap.shared.tap("xnk-expand") }),
            (2, { DebugTap.shared.tap("cuon:cuoi-bang-nhan-vien") }),
            (2, { warehouseMark("rieng-last-before") }),
            (2, { DebugTap.shared.tap("xnk-rieng-last") }),
            (2, { warehouseMark("rieng-last") }),
            (2, { DebugTap.shared.tap("xnk-ca-doi") }),
            (2, { warehouseMark("rieng-end") }),
            // Giữ ca mở lại Tự chọn ngày của I4 ở cuối đoạn.
            (2, { DebugTap.shared.tap("xnk-custom") }),
            (2, { nav.overviewPath = [] }),
            (3, { nav.overviewPath = [.dept(.sale, period: .month, page: "compare")] }),
            (8, { DebugTap.shared.tap("cuon:bang-nhan-vien") }),
            (2, { DebugTap.shared.tap("cuon:bieu-do-so-cung-ky") }),
            (2, { warehouseMark("chart-through-today") }),
            (2, { DebugTap.shared.tap("cuon:bang-nhan-vien") }),
            (3, { DebugTap.shared.tap("xnk-cot"); warehouseMark("dh-thang-nay") }),
            (3, { DebugTap.shared.tap("xnk-o"); warehouseMark("dh-thang-nay-giai-thich") }),
            (5, { DebugTap.shared.tap("xnk-dong") }),
            (2, { DebugTap.shared.tap("xnk-ds"); warehouseMark("dh-thang-nay-ds") }),
            (2, { nav.overviewPath = [] }),
            (3, { nav.overviewPath = [.dept(.sale, period: .today, page: "compare")] }),
            (8, { DebugTap.shared.tap("cuon:bang-nhan-vien") }),
            (2, { warehouseMark("today") }),
            (2, { DebugTap.shared.tap("xnk-wave") }),
            (2, { DebugTap.shared.tap("xnk-closed") }),
            (2, { DebugTap.shared.tap("cuon:bieu-do-so-cung-ky") }),
            (2, { warehouseMark("chart-today") }),
            (2, { DebugTap.shared.tap("xnk-chart-last") }),
            (2, { warehouseMark("chart-today-tip") }),
            (2, { DebugTap.shared.tap("xnk-chart-clear") }),
            (2, { DebugTap.shared.tap("cuon:hang-nhan-vien") }),
            (2, { warehouseMark("today-mini") }),
        ]
        await playCompare(steps, nav: nav)
    }

    // Web ảo trên máy Mac chậm (13/11): số so kỳ có lúc trả sau hơn 40 giây, nên chờ tới 120 giây rồi thử lại thêm 120 giây.
    @MainActor private static func playCompare(_ steps: [(Double, () -> Void)], nav: AppNav, readyTimeout: Duration = .seconds(120)) async {
        var retried = false
        for step in steps {
            await play([step])
            guard !Task.isCancelled else { return }
            if ["xnk-cmp-default", "xnk-weekday", "xnk-custom", "xnk-cmp-log", "xnk-chart-year", "xnk-chart-unequal", "cuon:bang-nhan-vien", "cuon:hang-nhan-vien"].contains(DebugTap.shared.target) {
                let deadline = ContinuousClock.now.advanced(by: readyTimeout)
                while ContinuousClock.now < deadline {
                    if CompareTourStatus.ready || Task.isCancelled { break }
                    try? await Task.sleep(for: .milliseconds(250))
                }
                guard !Task.isCancelled else { return }
                if !CompareTourStatus.ready, !retried, let reason = CompareTourStatus.retryReason {
                    retried = true
                    // Giữ chẩn đoán nếu giới hạn chờ của runner kết thúc trong lượt thử lại.
                    CompareTourStatus.report(nav: nav)
                    print("[XNK] thu-lai=1 ly-do=\(reason)")
                    fflush(stdout)
                    DebugTap.shared.tap("xnk-thu-lai")
                    let retryDeadline = ContinuousClock.now.advanced(by: .seconds(120))
                    while ContinuousClock.now < retryDeadline {
                        if CompareTourStatus.ready || Task.isCancelled { break }
                        try? await Task.sleep(for: .milliseconds(250))
                    }
                }
                guard !Task.isCancelled else { return }
                if !CompareTourStatus.ready {
                    CompareTourStatus.report(nav: nav)
                    warehouseMark("loi-tai-so"); return
                }
            }
        }
    }

    private static func warehouseMark(_ code: String) {
        print("[XNK] moc=\(code)")
        fflush(stdout)
    }

    /// MEGATECH_TOUR=reload (đoạn 8-tai-lai của "iOS preview", chạy cùng MEGATECH_FAIL_NET=once: request đầu tiên của mỗi đường dẫn
    /// báo mất mạng). Tổng quan hiện khung lỗi có nút Thử lại → cuộn xuống khối Số liệu theo kỳ (khung lỗi, số phần chưa tải được) →
    /// "bấm" Thử lại (DebugRetry) → số về → lên đầu trang → qua Trang chủ (nguồn chưa hỏi lần nào báo lỗi) → "bấm" Thử lại →
    /// quay lại Tổng quan trong 60 giây: không tải lại (log "[MOC] tai ... bo-qua").
    @MainActor private static func reload(nav: AppNav) async {
        let steps: [(Double, () -> Void)] = [
            (5, { nav.overviewScroll = "center" }),
            (4, { DebugRetry.shared.tick += 1 }),
            (6, { nav.overviewScroll = CompanyDept.sale.rawValue }),
            (3, { nav.tab = .home }),
            (5, { DebugRetry.shared.tick += 1 }),
            (6, { nav.tab = .overview }),
        ]
        await play(steps)
    }

    /// MEGATECH_TOUR=kypos (đoạn 9-ky-pos của "iOS preview", lần mở thứ nhất, chạy cùng MEGATECH_NAV_RESET=1 để bắt đầu từ
    /// Tổng quan, Hôm nay, tất cả POS): "chạm" chip Tháng này → chip POS Thủy sản → nhóm Gentadox → mở trang Vận đơn (ghi
    /// "Đang xem: Tháng này · … · POS Thủy sản Megatech"). Workflow rồi rời app, tắt hẳn app và mở lại.
    @MainActor private static func periodPos(nav: AppNav) async {
        let steps: [(Double, () -> Void)] = [
            (3, { nav.period = .month }),
            (2, { nav.pos = "thuy-san" }),
            (2, { nav.product = "gentadox" }),
            (3, { nav.overviewPath = [.dept(.vandon, period: nav.period, pos: nav.pos, product: nav.product)] }),
        ]
        await play(steps)
    }

    /// MEGATECH_TOUR=kypos-mo-lai (đoạn 9-ky-pos, lần mở lại sau khi tắt hẳn app): app mở lại đúng trang Vận đơn, đúng kỳ và
    /// POS (đường đi khôi phục từ @SceneStorage; kỳ, POS từ @AppStorage) → quay về Tổng quan: chip vẫn Tháng này, Thủy sản,
    /// Gentadox → qua tab Đơn hàng: cũng Tháng này, Thủy sản (kỳ và POS chung).
    @MainActor private static func periodPosReopened(nav: AppNav) async {
        let steps: [(Double, () -> Void)] = [
            (4, { nav.overviewPath = [] }),
            (3, { nav.tab = .orders }),
        ]
        await play(steps)
    }

    /// MEGATECH_TOUR=chamso (đoạn 10-cham-so của "iOS preview", kế hoạch 1.6; chạy cùng MEGATECH_NAV_RESET=1 để bắt đầu từ Tổng
    /// quan, Hôm nay, tất cả POS): "chạm" chip Tháng trước (đủ người từ 10 đơn chia) → POS Thủy sản → nhóm Gentadox → cuộn tới khối
    /// Nhân viên → "chạm" người đầu bảng TOP 5: danh sách đơn chốt của người đó giữ kỳ, POS, nhóm đơn, đầu danh sách ghi "Lọc theo
    /// ngày xác nhận…" → quay lại → trang Vận đơn → "chạm" thẻ Đơn chuyển đi: bảng giải thích → đóng → về Tổng quan → "chạm" ô
    /// Đồng bộ ở thanh đầu (đẩy đúng Route.alertsSync của ô đó): Thông báo cuộn tới Đồng bộ Pancake.
    @MainActor private static func tapNumbers(nav: AppNav) async {
        let steps: [(Double, () -> Void)] = [
            (2, { nav.period = .last }),
            (2, { nav.pos = "thuy-san" }),
            (2, { nav.product = "gentadox" }),
            (5, { nav.overviewScroll = "nhan-vien" }),
            (3, { DebugTap.shared.tap("nhan-vien") }),
            (5, { nav.overviewPath = [] }),
            (2, { nav.overviewPath = [.dept(.vandon, period: nav.period, pos: nav.pos, product: nav.product)] }),
            (5, { DebugTap.shared.tap("van-don") }),
            (5, { DebugTap.shared.tap("dong") }),
            (2, { nav.overviewPath = [] }),
            (2, { nav.overviewPath = [.alertsSync] }),
        ]
        await play(steps)
    }

    /// MEGATECH_TOUR_SEARCH=1 (đoạn 11-tim của "iOS preview", kế hoạch 1.5; chạy cùng MEGATECH_NAV_RESET=1). Lấy mẫu từ site demo
    /// lúc chạy (chỉ bản Debug, không in ra log): SĐT của một đơn tạo tháng trước, SĐT của một đơn đang ở trạng thái Mới, mã của một
    /// đơn tháng trước (máy chủ chưa tra mã theo khóa chính, SearchText.codesByKey: mã một đơn chốt tháng này, vì mã đơn chỉ tìm trong
    /// kỳ đang xem), một tên khách 3 chữ cái. Rồi qua tab Đơn hàng, kỳ Tháng này, "gõ" lần lượt vào ô tìm: SĐT đơn tháng trước
    /// (dạng 09xx.xxx.xxx) → SĐT đơn Mới (dạng +84 9xx xxx xxx) → mã đơn (#…) → tên 3 chữ cái (tìm trong kỳ, có "Tìm trong Hồ sơ
    /// khách") → mở Hồ sơ khách với tên đó (như chạm "Tìm trong Hồ sơ khách"). Log chỉ có dòng "[MOC] tim …" (loại từ khóa, mili giây)
    /// và dòng có / không lấy được từng mẫu.
    @MainActor private static func search(nav: AppNav) async {
        let m = await searchSamples()
        print("[MOC] tim mau sdt-thang-truoc=\(m.oldPhone == nil ? "khong" : "co") sdt-don-moi=\(m.newPhone == nil ? "khong" : "co") ma-don=\(m.code == nil ? "khong" : "co") ten=\(m.name == nil ? "mac-dinh" : "co")")
        fflush(stdout)
        var steps: [(Double, () -> Void)] = [(1, { nav.period = .month; nav.ordersPath = []; nav.tab = .orders })]
        var pause = 2.0
        if let p = m.oldPhone { steps += typing(Self.dotted(p), after: pause); pause = 4.5 }
        if let p = m.newPhone { steps += typing(Self.plus84(p), after: pause); pause = 4.5 }
        if let c = m.code { steps += typing("#" + c, after: pause); pause = 4 }
        let name = m.name ?? "Anh"
        steps += typing(name, after: pause)
        steps.append((3.5, { nav.ordersPath = [.customerSearch(name)] }))
        await play(steps)
    }
    /// Xóa ô tìm tab Đơn hàng (sau `wait` giây) rồi gõ từng ký tự.
    private static func typing(_ text: String, after wait: Double) -> [(Double, () -> Void)] {
        var out: [(Double, () -> Void)] = [(wait, { DebugSearch.shared.orders = "" })]
        var typed = ""
        for c in text {
            typed.append(c)
            let now = typed
            out.append((0.09, { DebugSearch.shared.orders = now }))
        }
        return out
    }

    /// Mẫu cho lượt tìm (chỉ giữ trong bộ nhớ, không in, không lưu).
    private struct SearchSamples { var oldPhone: String?; var newPhone: String?; var code: String?; var name: String? }
    @MainActor private static func searchSamples() async -> SearchSamples {
        var m = SearchSamples()
        let last = Period.last.range, recent = Period.d30.range
        // Đơn tạo tháng trước; đơn đang ở trạng thái Mới (nhóm "new"), tạo trong 30 ngày.
        let lastMonth = (try? await API.orders(OrderQuery(start: last.0, end: last.1, basis: "created", title: "Mẫu"), page: 1))?.orders ?? []
        let newOnes = (try? await API.orders(OrderQuery(start: recent.0, end: recent.1, group: "new", basis: "created", title: "Mẫu"), page: 1))?.orders ?? []
        let oldPhones: [String] = lastMonth.compactMap { o in o.phone.flatMap { p in SearchText.phone(p) } }
        let newPhones: [String] = newOnes.compactMap { o in o.phone.flatMap { p in SearchText.phone(p) } }
        let firstOld = oldPhones.first
        m.oldPhone = firstOld
        m.newPhone = newPhones.first(where: { p in p != firstOld })
        // Mã đơn: máy chủ chưa tra mã theo khóa chính thì ô tìm chỉ tìm mã trong kỳ đang xem (Tháng này, theo giờ chốt).
        var codeSource = lastMonth
        if !SearchText.codesByKey {
            let month = Period.month.range
            codeSource = (try? await API.orders(OrderQuery(start: month.0, end: month.1, basis: "confirmed", title: "Mẫu"), page: 1))?.orders ?? []
        }
        m.code = codeSource.map { o in o.orderId }.first(where: { id in SearchText.code(id) == id })
        // Tên 3 chữ cái: một chữ trong tên khách (thường là tên gọi ở cuối, ví dụ "Lan").
        let names: [String] = (lastMonth + newOnes).compactMap { o in o.customer }
        let words: [String] = names.flatMap { n in n.split(separator: " ").reversed().map { part in String(part) } }
        m.name = words.first(where: { word in word.count == 3 && word.allSatisfy({ c in c.isLetter }) })
        return m
    }
    /// "09xxxxxxxx" → "09xx.xxx.xxx" (ô tìm bỏ dấu chấm).
    private static func dotted(_ p: String) -> String {
        guard p.count == 10 else { return p }
        let a = Array(p)
        return String(a[0..<4]) + "." + String(a[4..<7]) + "." + String(a[7..<10])
    }
    /// "09xxxxxxxx" → "+84 9xx xxx xxx" (ô tìm đổi +84 thành 0).
    private static func plus84(_ p: String) -> String {
        guard p.count == 10, p.hasPrefix("0") else { return p }
        let a = Array(p.dropFirst())
        return "+84 " + String(a[0..<3]) + " " + String(a[3..<6]) + " " + String(a[6..<9])
    }

    /// Dòng "[CHAM]" (đoạn 10-cham-so): bộ lọc của khối Nhân viên lúc "chạm" một người. Chỉ mã kỳ, mã POS, nhóm đơn, bộ phận;
    /// không có tên, SĐT hay mã người.
    static func employeeTapped(_ f: OrderFilters) {
        guard ProcessInfo.processInfo.environment["MEGATECH_TOUR"] == "chamso" else { return }
        print("[CHAM] cham-nhan-vien tu=\(f.start) den=\(f.end) pos=\(f.pos.isEmpty ? "tat-ca" : f.pos) nhom=\(f.product) bo-phan=\(f.team)")
        fflush(stdout)
    }

    /// Dòng "[CHAM]" (đoạn 10-cham-so): bộ lọc của danh sách đơn vừa mở, để so với dòng cham-nhan-vien. Chỉ ngày, mã POS, nhóm,
    /// mốc ngày và có lọc theo người bán hay không; không có tên, SĐT hay mã người.
    static func listOpened(_ q: OrderQuery, note: Bool) {
        guard ProcessInfo.processInfo.environment["MEGATECH_TOUR"] == "chamso" else { return }
        let pos = q.posIds.isEmpty ? "tat-ca" : q.posIds.joined(separator: ",")
        print("[CHAM] danh-sach tu=\(q.start) den=\(q.end) pos=\(pos) nhom=\(q.product) bo-phan=\(q.team) trang-thai=\(q.group) moc=\(q.basis) nguoi-ban=\(q.sellerId.isEmpty ? "khong" : "co") dong-ngay-xac-nhan=\(note ? "co" : "khong")")
        fflush(stdout)
    }

    @MainActor private static func play(_ steps: [(Double, () -> Void)]) async {
        for (wait, act) in steps {
            try? await Task.sleep(for: .seconds(wait))
            if Task.isCancelled { return }
            withAnimation(.snappy(duration: 0.35)) { act() }
        }
    }
}

/// Bản Debug: lượt tự xem (MEGATECH_TOUR=chamso) "chạm" một chỗ trên màn (máy ảo không chạm được). target: tên chỗ chạm
/// ("nhan-vien": dòng đầu bảng TOP 5 ở Tổng quan; "van-don": thẻ Đơn chuyển đi; "dong": đóng bảng giải thích); tick tăng mỗi lần.
enum MktNvTour {
    static var active: Bool { ["mktnv", "giaodien"].contains(ProcessInfo.processInfo.environment["MEGATECH_TOUR"] ?? "") }
    static var marketing = false, rank = false, compare = false, staff = false, done = false, failed = false
    static func number(_ value: Double?) -> String { value.map { String($0) } ?? "-" }
    static func path(_ path: String) -> String {
        path.hasPrefix("/api/reports/") ? path + "&" + MetricPrefs.queryString : path
    }
}

struct MktNvScroll: ViewModifier {
    func body(content: Content) -> some View {
        ScrollViewReader { proxy in
            content.onChange(of: DebugTap.shared.tick) { _, _ in
                let target = DebugTap.shared.target
                if MktNvTour.active && target.hasPrefix("cuon:") {
                    withAnimation { proxy.scrollTo(String(target.dropFirst(5)), anchor: .top) }
                }
            }
        }
    }
}

@Observable final class DebugTap {
    static let shared = DebugTap()
    var target = ""
    var tick = 0
    func tap(_ t: String) { target = t; tick += 1 }
}
#endif

/// Ô "Vận hành" (giao diện 2.0): Phòng ban | Đơn hàng chọn bằng thanh trên (ẩn khi đã đi sâu vào một trang). Vận đơn thêm ở đợt 4.
struct OpsHost: View {
    let rev: Int
    @Environment(AppNav.self) private var nav
    private static let items: [(AppTab, String)] = [(.depts, "Phòng ban"), (.orders, "Đơn hàng")]
    private var current: AppTab { nav.tab == .orders || nav.tab == .depts ? nav.tab : nav.opsTab }
    private var deep: Bool { current == .orders ? !nav.ordersPath.isEmpty : !nav.deptsPath.isEmpty }
    var body: some View {
        Group {
            if current == .orders { OrdersHome().id(rev) } else { DeptsHome() }
        }
        .safeAreaInset(edge: .top, spacing: 0) {
            if !deep {
                MTSegmentedControl(selection: Binding(get: { current }, set: { nav.tab = $0 }), options: Self.items)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 8)
                    .background(Palette.mtSurfaceCard)
                    .overlay(alignment: .bottom) { Rectangle().fill(Palette.mtCardBorder).frame(height: 1) }
            }
        }
    }
}
