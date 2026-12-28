import SwiftUI

@main
struct MegatechApp: App {
    /// Thông báo đẩy (nhắn tin trong app): nhận device token, bấm thông báo mở đúng phòng.
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @State private var auth = AuthModel()
    @State private var lock = AppLock()
    @State private var sync = SyncStatus()
    @State private var approvals = ApprovalCenter()
    @State private var satellites = SatelliteCenter()
    @State private var intro = IntroState()
    @State private var coverWindow = CoverWindow()
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    init() {
        #if DEBUG
        // Kiểm thử chuỗi Format.swift (CI ios-preview.yml): chạy trước giao diện và trước mạng, in kết quả rồi thoát app.
        if ProcessInfo.processInfo.environment["MEGATECH_FORMAT_TEST"] == "1" { FormatSelfTest.runAndExit() }
        if ProcessInfo.processInfo.environment["MEGATECH_DECODE_TEST"] == "1" { DecodeSelfTest.runAndExit() }
        if let dir = ProcessInfo.processInfo.environment["MEGATECH_CARD_DUMP"] { MainActor.assumeIsolated { BaoCaoCardDump.runAndExit(dir) } }
        if let dir = ProcessInfo.processInfo.environment["MEGATECH_CARD_DUMP_B"] { MainActor.assumeIsolated { BaoCaoDumpB.runAndExit(dir) } }
        if let dumpPath = ProcessInfo.processInfo.environment["MEGATECH_DUMP_FIXTURES"], !dumpPath.isEmpty {
            DemoMode.dumpFixturesAndExit(to: dumpPath)
        }
        // MEGATECH_NAV_RESET=1: bỏ tab, kỳ, POS, nhóm đơn và đường đi đã nhớ (như sau khi đăng xuất), để máy ảo quay video
        // đổi kỳ, POS từ trạng thái mặc định (đoạn 9-ky-pos của "iOS preview").
        if ProcessInfo.processInfo.environment["MEGATECH_NAV_RESET"] == "1" { NavMemory.reset() }
        #endif
        // Mốc thời gian lúc mở app (chỉ bản Debug ghi log "[MOC] …", kế hoạch 1.2): code của app bắt đầu chạy.
        LaunchClock.mark("bat-dau")
        Self.kieuThanhDieuHuong()
    }
    /// Bản 23 "DauMan": thanh điều hướng của máy trong suốt ở đầu trang (nền là vệt xanh), tên màn đậm, nút quay lại chỉ có mũi tên.
    private static func kieuThanhDieuHuong() {
        let back = UIBarButtonItemAppearance(style: .plain)
        back.normal.titleTextAttributes = [.foregroundColor: UIColor.clear]
        back.highlighted.titleTextAttributes = [.foregroundColor: UIColor.clear]
        let title: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: 18, weight: .bold)]
        let edge = UINavigationBarAppearance()
        edge.configureWithTransparentBackground()
        edge.titleTextAttributes = title
        edge.backButtonAppearance = back
        let std = UINavigationBarAppearance()
        std.configureWithDefaultBackground()
        std.titleTextAttributes = title
        std.backButtonAppearance = back
        UINavigationBar.appearance().standardAppearance = std
        UINavigationBar.appearance().scrollEdgeAppearance = edge
        UINavigationBar.appearance().compactAppearance = std
    }
    var body: some Scene {
        WindowGroup {
            let signedIn = auth.state == .signedIn
            // Che nội dung khi app không ở trạng thái active (màn đa nhiệm, chuyển app) và khi đang khoá.
            let hide = phase != .active && !BiometricPrompt.shared.active
            #if DEBUG
            let demoBypass = DemoMode.isActive
            #else
            let demoBypass = false
            #endif
            let cover = signedIn && (lock.locked || hide) && !demoBypass
            ZStack {
                Group {
                    switch auth.state {
                    case .checking: BrandSplash()
                    case .signedOut: LoginView()
                    case .signedIn: if auth.me?.pending == true || auth.me?.chuaCapQuyen == true { PendingApprovalView() } else { RootTabs().id(auth.me?.phamVi?.khoa ?? "") }
                    }
                }
                .blur(radius: cover ? 22 : 0)
                .allowsHitTesting(!cover)
                .accessibilityHidden(cover)
                // Bản 26 F3: kỳ dài máy chủ đang tính (202/409): dải chờ thay cho khung lỗi.
                if signedIn, KyDai.shared.dangCho > 0 && !cover {
                    KyDaiDai().frame(maxHeight: .infinity, alignment: .top).zIndex(1)
                        .transition(.opacity).allowsHitTesting(false)
                }
                // Sheet duyệt luôn nằm trong cây giao diện (kể cả khi Face ID làm app tạm "inactive") để không mất số đã chọn.
                if signedIn, let item = approvals.current {
                    ApprovalSheet(item: item).id(item.id)
                        .transition(reduceMotion ? .opacity : .move(edge: .bottom).combined(with: .opacity))
                        .zIndex(2)
                        .opacity(lock.locked ? 0 : 1).accessibilityHidden(lock.locked)
                }
                // Màn mở đầu logo khi mở app từ đầu (bỏ qua ngay khi đã vào thẳng app E2.3 hoặc có phiên kiểm thử Simulator).
                #if DEBUG || targetEnvironment(simulator)
                let skipIntroForEnvSession = ProcessInfo.processInfo.environment["MEGATECH_SESSION"]?.isEmpty == false
                #else
                let skipIntroForEnvSession = false
                #endif
                if intro.stage != .done && auth.state != .signedIn && !skipIntroForEnvSession { LogoIntroView().zIndex(10) }
                #if DEBUG
                if DemoMode.isActive, intro.stage != .done {
                    Color.clear.onAppear { intro.stage = .done }
                }
                // MEGATECH_WIDGETS=1: khung xem widget phủ toàn màn (không đăng nhập, không mạng), để máy ảo quay video.
                if WidgetGalleryView.enabled { WidgetGalleryView().zIndex(20) }
                // MEGATECH_SHOW_LOCK=1 (cùng số ảo): phủ màn "App đang khóa" để máy ảo chụp màn mở khoá Face ID.
                if ProcessInfo.processInfo.environment["MEGATECH_SHOW_LOCK"] == "1", signedIn { LockScreen().zIndex(25) }
                // MEGATECH_CLOCK=1: đồng hồ mili giây ở góc trên (từ lúc mở app) kèm các mốc, để video cho thấy thời gian mở app.
                if LaunchClockOverlay.enabled { LaunchClockOverlay().zIndex(30) }
                #endif
            }
            .onAppear { LaunchClock.mark("khung-hinh-dau") }
            .animation(reduceMotion ? nil : .easeInOut(duration: 0.25), value: cover)
            .animation(reduceMotion ? nil : .spring(duration: 0.35), value: approvals.current?.id)
            // Màn đăng nhập / khoá nền xanh đậm: thanh trạng thái chữ sáng; khi vào app để nil để tự động theo chế độ Sáng / Tối của iPhone (A5).
            .preferredColorScheme(nil)
            .environment(auth)
            .environment(lock)
            .environment(sync)
            .environment(approvals)
            .environment(satellites)
            .environment(intro)
            .task { auth.lock = lock; await auth.start() }
            .onChange(of: phase, initial: true) { _, p in
                lock.phaseChanged(p, signedIn: auth.state == .signedIn)
                if p == .active { NgayMoi.shared.capNhat() }  // sang ngày mới thì các trang tự tải lại
                // Quyền xem theo vai trò (28/12): mỗi lần quay lại app hỏi lại phạm vi; đổi thì giao diện dựng lại.
                if p == .active, auth.state == .signedIn { Task { await auth.lamMoiPhamVi() } }
                #if DEBUG
                // Cờ chụp đảo số ảo (bản Debug): Activity.request chỉ chạy khi app đang hiện, nên gọi lúc phase active.
                if p == .active, IslandCenter.demoMode != nil { Task { await IslandCenter.shared.startDemo() } }
                #endif
                BiometricPrompt.shared.sceneChanged(active: p == .active, background: p == .background)
                // Rời app: bỏ số tải trước lúc hộp Face ID đang hiện (nếu còn), quay lại phải Face ID và tải lại.
                if p == .background { UnlockPrefetch.shared.discard() }
            }
            // Màn khoá / màn che ở cửa sổ riêng trên cùng (CoverWindow), phủ cả sheet và màn toàn phần đang mở.
            .onChange(of: CoverState(visible: cover, locked: lock.locked), initial: true) { _, c in
                coverWindow.update(visible: c.visible, key: c.locked) {
                    AnyView(CoverRoot().environment(auth).environment(lock).environment(intro))
                }
            }
            .onChange(of: auth.state) { _, s in if s != .signedIn { approvals.reset(); satellites.reset(); ChatStore.shared.reset(); lock.locked = false } }
            // Chờ duyệt đăng nhập của chính mình (bước hai khi ai đó đăng nhập bằng mật khẩu): hỏi 5 giây một lần khi app đang mở.
            // Cùng vòng này cập nhật số việc chờ của web vệ tinh (tự bỏ qua nếu chưa quá 1 phút; chạy riêng để không chặn việc duyệt).
            .task(id: signedIn && phase == .active && !lock.locked && auth.me?.pending != true) {
                // Tài khoản Chờ duyệt (plan 2026-12-12): không hỏi duyệt đăng nhập hay web vệ tinh; PendingApprovalView tự hỏi /me.
                guard signedIn && phase == .active && !lock.locked && auth.me?.pending != true else { return }
                // Bản thăm dò widget: đã vào app (đã mở khoá) thì gửi probe.json sang widget. Chạy nền, lỗi bỏ qua.
                WidgetProbeBridge.appUnlocked()
                #if DEBUG
                approvals.debugOpenFromEnvironment()
                #endif
                while !Task.isCancelled {
                    async let _ = satellites.refresh()
                    await approvals.check()
                    try? await Task.sleep(for: .seconds(5))
                }
            }
        }
    }
}

/// Những gì quyết định cửa sổ che: có che không, đang khoá hay chỉ che tạm.
private struct CoverState: Equatable { let visible: Bool; let locked: Bool }

@Observable final class AuthModel {
    enum State { case checking, signedOut, signedIn }
    var state: State = .checking
    var me: API.Me?
    /// Dòng báo trên màn đăng nhập (ví dụ "Phiên đã hết hạn, nhập mật khẩu một lần").
    var notice: String?
    /// Vừa xác thực xong: linh vật vui trong lúc chờ phiên; phiên về là vào app ngay, không chờ linh vật (kế hoạch 1.2c).
    var celebrating = false
    /// Có phiên lưu trong Keychain đang chờ mở bằng Face ID.
    var hasSaved: Bool { SessionStore.hasSession }
    /// Khoá app (để đăng nhập xong khi app đã vào nền thì vào app ở trạng thái khoá).
    @ObservationIgnored weak var lock: AppLock?
    /// Tăng mỗi lần đăng xuất / đổi tài khoản / phiên hết hạn: lần mở phiên đang chờ dở thì bỏ, không vào app.
    @ObservationIgnored private var epoch = 0
    private var observer: NSObjectProtocol?

    init() {
        observer = NotificationCenter.default.addObserver(forName: API.sessionExpired, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.expired() }
        }
    }

    /// Mở app (E2.2 + E2.3):
    /// - Đã tắt "Yêu cầu Face ID khi mở app" (hoặc bản thử M Test) và còn phiên trong Keychain → nạp ngay hồ sơ đệm vào thẳng màn chính dưới 2 giây, đồng thời kiểm tra lại /api/auth/me ở nền.
    /// - Đang bật "Yêu cầu Face ID khi mở app" và có phiên → màn "Chào mừng trở lại" hỏi Face ID.
    /// - Không có phiên → đăng nhập bằng email + mật khẩu.
    @MainActor func start() async {
        #if DEBUG
        if WidgetGalleryView.enabled { return }
        #endif
        SessionStore.migrate()
        #if DEBUG
        if DemoMode.isActive {
            await DemoMode.enter(auth: self, appLock: lock)
            return
        }
        #endif
        #if DEBUG || targetEnvironment(simulator)
        let envSession = ProcessInfo.processInfo.environment["MEGATECH_SESSION"] ?? ""
        let hasEnvSession = !envSession.isEmpty
        if hasEnvSession, SessionStore.token != envSession {
            SessionStore.cachedMe = nil
            SessionStore.token = envSession
        }
        #else
        let hasEnvSession = false
        #endif
        if SessionStore.hasSession && (!AppLock.requireOnLaunch || AppLock.testBuild || hasEnvSession) {
            if let cached = SessionStore.cachedMe {
                me = cached
                notice = nil
                IntroPrefs.seen = true
                lock?.locked = false
                state = .signedIn
                LaunchClock.mark("vao-app")
                Task { await revalidateCachedSession() }
                return
            }
            await restore()
            return
        }
        state = .signedOut
    }

    /// Hỏi lại /api/auth/me khi app quay lại (phạm vi xem có thể vừa đổi). Lỗi mạng thì giữ hồ sơ đang có.
    @MainActor func lamMoiPhamVi() async {
        #if DEBUG
        if DemoMode.isActive { return }
        #endif
        await revalidateCachedSession()
    }

    @MainActor private func revalidateCachedSession() async {
        let started = epoch
        guard SessionStore.hasSession else { return }
        do {
            let fresh = try await API.me()
            guard started == epoch, SessionStore.hasSession else { return }
            me = fresh
            SessionStore.cachedMe = fresh
            if SessionStore.rememberSession { SessionStore.lastEmail = fresh.email }
        } catch let e as API.APIError where e.status == 401 {
            if started == epoch { expired() }
        } catch {
            // Mất mạng tạm thời: giữ hồ sơ đệm để người dùng vẫn xem / chờ mạng lại mà không bị đá ra màn đen.
        }
    }

    /// celebrate: linh vật vui ngay khi xác thực xong, trong lúc chờ phiên (thường đã tải sẵn lúc hộp Face ID đang hiện);
    /// không chờ thêm nhịp nào: phiên về là vào app ngay (kế hoạch 1.2c, linh vật không chặn việc vào app).
    /// since: số lần app vào nền lúc bắt đầu xác thực (mặc định: lúc gọi hàm này).
    @MainActor func restore(celebrate: Bool = false, since: Int? = nil) async {
        let since = since ?? lock?.backgrounds
        let started = epoch
        #if DEBUG
        let demoActive = DemoMode.isActive
        #else
        let demoActive = false
        #endif
        var current: Bool { started == epoch && (SessionStore.hasSession || demoActive) }
        if celebrate && !UIAccessibility.isReduceMotionEnabled { celebrating = true }
        defer { celebrating = false }
        do {
            let m = try await API.me()
            guard current else { return }
            if me?.userId != m.userId { BoNhoTheXanh.xoa() }
            me = m
            if !demoActive {
                SessionStore.cachedMe = m
                if SessionStore.rememberSession { SessionStore.lastEmail = m.email }
            }
            notice = nil
            #if DEBUG
            if DemoMode.isActive || ProcessInfo.processInfo.environment["MEGATECH_SESSION"]?.isEmpty == false { lock?.locked = false }
            else if let lock, AppLock.requireOnLaunch, UIApplication.shared.applicationState == .background || since != lock.backgrounds { lock.locked = true }
            #elseif targetEnvironment(simulator)
            if ProcessInfo.processInfo.environment["MEGATECH_SESSION"]?.isEmpty == false { lock?.locked = false }
            else if let lock, AppLock.requireOnLaunch, UIApplication.shared.applicationState == .background || since != lock.backgrounds { lock.locked = true }
            #else
            if let lock, AppLock.requireOnLaunch, UIApplication.shared.applicationState == .background || since != lock.backgrounds { lock.locked = true }
            #endif
            if !demoActive { IntroPrefs.seen = true }
            state = .signedIn
            LaunchClock.mark("vao-app")
        } catch let e as API.APIError where e.status == 401 {
            if started == epoch { expired() }
        } catch {
            guard started == epoch else { return }
            notice = error.localizedDescription; state = .signedOut
        }
    }
    @MainActor func expired() {
        #if DEBUG
        // S11.7: Đang ở chế độ Demo tuyệt đối không đăng xuất hay xoá phiên Keychain thật khi gặp 401.
        if DemoMode.isActive { return }
        #endif
        epoch += 1
        let had = SessionStore.hasSession || state == .signedIn
        SessionStore.clear(); API.purgeLocal(); BoNhoTheXanh.xoa(); me = nil
        Task { await IslandCenter.shared.endAll() }
        if had { notice = "Phiên đã hết hạn, nhập mật khẩu một lần." }
        state = .signedOut
    }
    @MainActor func signedIn(since: Int? = nil) async { notice = nil; await restore(celebrate: true, since: since) }
    /// Đăng xuất / đổi tài khoản.
    /// Sửa lỗi C4: nếu đang ở chế độ Demo (số ảo) thì chỉ thoát Demo trong bộ nhớ, TUYỆT ĐỐI KHÔNG xoá phiên Keychain thật của anh!
    @MainActor func logout() async {
        #if DEBUG
        if DemoMode.isActive {
            DemoMode.exit()
            epoch += 1
            await IslandCenter.shared.endAll()
            ChatStore.shared.reset()
            BoNhoTheXanh.xoa()
            me = nil; notice = nil; state = .signedOut
            return
        }
        #endif
        epoch += 1
        IntroPrefs.seen = false
        NavMemory.reset()
        await IslandCenter.shared.endAll()
        await ChatStore.shared.signOut()
        await API.logout()
        BoNhoTheXanh.xoa()
        me = nil; notice = nil; state = .signedOut
    }
    /// "Đổi tài khoản": bỏ phiên và email đã nhớ trên máy này.
    @MainActor func forgetAccount() async {
        epoch += 1
        IntroPrefs.seen = false
        NavMemory.reset()
        await IslandCenter.shared.endAll()
        await ChatStore.shared.signOut()
        if SessionStore.hasSession { await API.logout() } else { API.purgeLocal() }
        BoNhoTheXanh.xoa()
        SessionStore.lastEmail = nil; notice = nil; state = .signedOut
    }
}

/// Bản 26 F3: dải nhỏ ở đầu màn khi máy chủ đang tính kỳ dài.
struct KyDaiDai: View {
    var body: some View {
        HStack(spacing: 8) {
            ProgressView().controlSize(.small)
            Text(KyDai.cauCho).coChu(14, .semibold).foregroundStyle(Palette.ink)
        }
        .padding(.horizontal, 14).padding(.vertical, 9)
        .background(Palette.card, in: .capsule)
        .overlay { Capsule().strokeBorder(Palette.line, lineWidth: 1) }
        .shadow(color: .black.opacity(0.12), radius: 8, y: 3)
        .padding(.top, 6)
        .accessibilityElement(children: .combine)
    }
}
