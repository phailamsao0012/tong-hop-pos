import SwiftUI
import UIKit
import LocalAuthentication

// Bảo mật riêng của app: khoá bằng Face ID / Touch ID, đổi mật khẩu, mã ứng dụng (TOTP), passkey, thiết bị tin cậy.
// Không mở web; mọi thao tác gọi thẳng API và xác nhận ngay trong app.

/// Khoá app BẮT BUỘC (anh Vũ 09/10/2026: "kể cả đăng nhập rồi thì vào vẫn phải có face id hoặc pass mới vào đc chứ kh vào luôn"):
/// mở app từ đầu luôn qua màn "Chào mừng trở lại" (AuthModel.start), và mỗi lần app vào nền rồi quay lại là khoá ngay,
/// phải Face ID / mật mã iPhone / mật khẩu MEGATECH mới xem tiếp. Không có công tắc tắt, không có thời gian chờ.
/// Chỉ "inactive" thoáng qua (kéo trung tâm thông báo, hộp Face ID của chính app) thì không khoá, nhưng vẫn che số liệu (PrivacyCover).
@Observable final class AppLock {
    static let requireOnLaunchKey = "thp_require_faceid_launch"
    /// E2.2 (anh Vũ 16/12/2026): Công tắc "Yêu cầu Face ID khi mở app", mặc định BẬT (true).
    /// Muốn tắt phải xác nhận Face ID / PIN 1 lần. Tắt thì mở app vào thẳng dưới 2 giây (E2.3), không khoá lại khi vào nền,
    /// nhưng màn đa nhiệm vẫn che mờ số liệu (PrivacyCover) và các thao tác nhạy cảm (đổi SĐT/email, đăng xuất máy khác) vẫn hỏi Face ID.
    static var requireOnLaunch: Bool {
        get { UserDefaults.standard.object(forKey: requireOnLaunchKey) as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: requireOnLaunchKey) }
    }

    var locked = false
    /// Trạng thái app hiện tại (màn khoá ở cửa sổ riêng đọc từ đây để biết lúc tự hỏi Face ID).
    private(set) var phase: ScenePhase = .active
    /// Số lần app vào nền (kể cả lúc chưa đăng nhập). Lần xác thực nào bắt đầu trước một lần vào nền mà xong sau đó
    /// (mạng chậm, app bị treo giữa chừng) thì không được mở app: quay lại vẫn phải xác thực lại.
    private(set) var backgrounds = 0

    init() {
        UserDefaults.standard.removeObject(forKey: "thp_lock")
        UserDefaults.standard.removeObject(forKey: "thp_lock_grace")
    }
    static var biometryName: String { Biometric.name }
    /// Bản thử "M Test" (bundle .test, chỉ bản Debug): bỏ khoá Face ID để Mac điều khiển qua Phản chiếu iPhone.
    #if DEBUG
    static let testBuild = Bundle.main.bundleIdentifier?.hasSuffix(".test") == true
    #else
    static let testBuild = false
    #endif
    /// Vào nền khi đang đăng nhập và đang bật "Yêu cầu Face ID khi mở app" → khoá ngay.
    func phaseChanged(_ p: ScenePhase, signedIn: Bool) {
        phase = p
        guard p == .background else { return }
        backgrounds += 1
        if signedIn && !Self.testBuild && Self.requireOnLaunch { locked = true }
    }
    /// Mở khoá nếu từ lúc bắt đầu xác thực (`since` = backgrounds lúc đó) app chưa vào nền lần nào.
    @discardableResult func unlock(since: Int) -> Bool {
        guard backgrounds == since else { return false }
        locked = false
        return true
    }

    /// Xác thực bắt buộc cho thao tác nhạy cảm (tắt Face ID lúc mở app, xin đổi SĐT/email, đăng xuất thiết bị khác).
    @MainActor static func verifySensitiveAction(_ reason: String) async -> Bool {
        if Biometric.available {
            if await Biometric.verify(reason) { return true }
        }
        if Biometric.hasPasscode {
            return await Biometric.passcode(reason)
        }
        #if DEBUG
        if DemoMode.isActive { return true }
        #endif
        return false
    }
}

/// Màn khoá và màn che số liệu nằm trong một cửa sổ riêng trên cùng (trên cả sheet, màn toàn phần, hộp chia sẻ, hộp hỏi).
/// Nếu chỉ đặt trong cây giao diện chính thì sheet đang mở (giải thích số, CV, quét QR…) vẫn nổi lên trên màn khoá
/// và hiện ở màn đa nhiệm.
@MainActor final class CoverWindow {
    private var window: UIWindow?

    /// visible: có che không. key: đang khoá thì nhận bàn phím (ô mật khẩu MEGATECH).
    /// content chỉ dùng lúc tạo cửa sổ; nội dung tự cập nhật theo AppLock / AuthModel (Observable).
    func update(visible: Bool, key: Bool, content: () -> AnyView) {
        guard visible else { hide(); return }
        // Cảnh (scene) của cửa sổ cũ đã bị đóng thì bỏ, tạo lại ở cảnh đang hiện.
        if let w = window, w.windowScene == nil || w.windowScene?.activationState == .unattached { w.isHidden = true; window = nil }
        if window == nil {
            let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            let shown = scenes.first { $0.activationState == .foregroundActive } ?? scenes.first { $0.activationState == .foregroundInactive }
            guard let scene = shown ?? scenes.first(where: { $0.activationState != .unattached }) ?? scenes.first else { return }
            let h = UIHostingController(rootView: content())
            h.view.backgroundColor = .clear
            let w = UIWindow(windowScene: scene)
            w.windowLevel = .alert + 1
            w.rootViewController = h
            // VoiceOver chỉ đọc màn khoá, không đọc số liệu ở cửa sổ bên dưới.
            w.accessibilityViewIsModal = true
            window = w
        }
        window?.alpha = 1
        window?.isHidden = false
        if key { window?.makeKey() }
    }
    private func hide() {
        guard let w = window else { return }
        window = nil
        w.windowScene?.windows.first { $0 !== w && $0.windowLevel == .normal }?.makeKey()
        UIView.animate(withDuration: 0.25, animations: { w.alpha = 0 }, completion: { _ in w.isHidden = true })
    }
}

/// Nội dung cửa sổ che: đang khoá → màn khoá; chỉ tạm rời app (màn đa nhiệm, trung tâm điều khiển) → màn che.
struct CoverRoot: View {
    @Environment(AppLock.self) private var lock
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        ZStack {
            if lock.locked { LockScreen().transition(.opacity) } else { PrivacyCover().transition(.opacity) }
        }
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.25), value: lock.locked)
    }
}

/// Màn khoá: nền xanh thương hiệu phủ lên nội dung đã làm mờ, "App đang khóa", mở bằng Face ID
/// (dự phòng: mật khẩu MEGATECH hoặc mật mã iPhone). Không bao giờ để lộ màn xám của hệ thống phía sau.
/// Màn khoá: cùng giao diện màn đăng nhập (nền đêm, tia chớp, linh vật logo trên thẻ) phủ kín nội dung, "App đang khóa",
/// mở bằng Face ID (dự phòng: mật khẩu MEGATECH hoặc mật mã iPhone). Tự hỏi Face ID khi quay lại app.
struct LockScreen: View {
    @Environment(AppLock.self) private var lock
    @Environment(AuthModel.self) private var auth
    @State private var feel: MascotMood?
    @State private var typing = false
    @State private var shakes = 0
    @State private var initialBg = 0

    var body: some View {
        LoginShell(mood: feel ?? (typing ? .cover : .idle), shake: shakes) {
            VStack(spacing: 6) {
                LoginTitle(text: "App đang khóa", size: 30)
                Text("Bạn vừa rời app. Mở bằng \(Biometric.name), mật mã iPhone hoặc mật khẩu MEGATECH để xem tiếp.")
                    .font(.system(size: 14)).foregroundStyle(Brand.mint).multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity).padding(.bottom, 4)
            UnlockControls(reason: "Mở khoá MEGATECH", buttonTitle: "Mở bằng \(Biometric.name)", autoStart: lock.phase == .active, unlocked: {
                // Linh vật vui trong lúc màn khóa mờ đi; mở ngay nếu app chưa vào nền kể từ lúc màn khóa hiện ra.
                guard lock.unlock(since: initialBg) else { return }
                feel = .happy
            }, expired: { lock.locked = false; auth.expired() }, onEvent: { e in
                switch e {
                case .typing(let on): typing = on
                case .failed:
                    feel = .sad; shakes += 1
                    Task { try? await Task.sleep(for: .seconds(1.6)); if feel == .sad { feel = nil } }
                }
            })
            Button("Đăng xuất") { Task { await auth.logout(); lock.locked = false } }
                .font(.system(size: 13, weight: .semibold)).foregroundStyle(Color(hex: 0xffb4a8)).frame(maxWidth: .infinity)
        }
        .onAppear { initialBg = lock.backgrounds }
        .onChange(of: lock.phase) { _, p in
            if p == .active { initialBg = lock.backgrounds }
        }
    }
}

// MARK: Màn Bảo mật (ảnh 7.3)

struct SecurityView: View {
    @Environment(AuthModel.self) private var auth
    @AppStorage(AppLock.requireOnLaunchKey) private var requireFaceIDOnLaunch = true
    @State private var d: API.Security?
    @State private var error: String?
    @State private var sheet: Sheet?
    @State private var notice: String?
    @State private var togglingFaceID = false
    @State private var pinVerifyForToggle = false
    enum Sheet: String, Identifiable { case password, pin, totpSetup, totpDisable; var id: String { rawValue } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                PageTitle(title: "Bảo mật tài khoản", subtitle: "Tài khoản an toàn – Công việc luôn thông suốt")
                if let error { Label(error, systemImage: "wifi.exclamationmark").foregroundStyle(Color.bad) }
                if let notice { Label(notice, systemImage: "checkmark.circle.fill").foregroundStyle(Color.good).mtFont(.body).padding(10).background(Color.brandSoft, in: .rect(cornerRadius: 10)) }
                if let d {
                    let ok = d.mfaEnabled
                    HStack(alignment: .top, spacing: 10) {
                        Image(systemName: ok ? "checkmark.shield.fill" : "exclamationmark.shield.fill").font(.system(size: 18, weight: .bold)).foregroundStyle(.white).frame(width: 40, height: 40).background(ok ? Color.good : Color.warn, in: .circle)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(ok ? "Tài khoản của bạn đang được bảo vệ tốt" : d.mfaRequired ? "Vai trò của bạn bắt buộc bật xác thực 2 bước" : "Tài khoản chưa bật xác thực 2 bước").mtFont(.body).foregroundStyle(Color.ink)
                            Text(ok ? "Tiếp tục duy trì các cài đặt bảo mật để giữ an toàn dữ liệu của doanh nghiệp." : "Bật mã ứng dụng bên dưới; mỗi lần đăng nhập máy mới cần thêm mã 6 số.").mtFont(.caption).foregroundStyle(Color.inkSoft)
                        }
                    }.padding(12).background((ok ? Color.good : Color.warn).opacity(0.1), in: .rect(cornerRadius: 12)).overlay(RoundedRectangle(cornerRadius: 12).stroke((ok ? Color.good : Color.warn).opacity(0.25)))

                    Text("Bảo vệ trên máy này").mtFont(.body).foregroundStyle(Color.ink)
                    Panel(padding: 12) {
                        Toggle(isOn: Binding(
                            get: { requireFaceIDOnLaunch },
                            set: { wantOn in
                                if wantOn {
                                    requireFaceIDOnLaunch = true
                                    notice = "Đã bật yêu cầu \(AppLock.biometryName) khi mở app."
                                } else {
                                    guard !togglingFaceID else { return }
                                    Task { await confirmTurnOffFaceID() }
                                }
                            }
                        )) {
                            HStack(spacing: 10) {
                                Image(systemName: Biometric.icon).font(.system(size: 15, weight: .semibold)).foregroundStyle(Palette.info).frame(width: 44, height: 44).background(Palette.info.opacity(0.12), in: .rect(cornerRadius: MT.rCell))
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Yêu cầu \(AppLock.biometryName) khi mở app").mtFont(.body).foregroundStyle(Color.ink)
                                    Text(requireFaceIDOnLaunch
                                         ? "Đang bật: mở app và quay lại từ nền đều hỏi \(AppLock.biometryName). Tắt để mở app vào thẳng dưới 2 giây."
                                         : "Đang tắt: mở app vào thẳng ngay lập tức. Đổi SĐT/email hoặc đăng xuất máy khác vẫn hỏi \(AppLock.biometryName).")
                                        .mtFont(.caption).foregroundStyle(Color.inkSoft)
                                }
                            }
                        }
                        .tint(Color.good)
                    }

                    Text("Phương thức đăng nhập").mtFont(.body).foregroundStyle(Color.ink)
                    VStack(spacing: 0) {
                        MethodRow(icon: "faceid", tint: Palette.info, title: "Passkey (Face ID)", sub: d.passkeys.isEmpty ? "Chưa có passkey nào" : "\(d.passkeys.count) passkey · gỡ ở mục dưới", on: !d.passkeys.isEmpty)
                        Divider().padding(.leading, 56)
                        Button { sheet = d.totpEnabled ? .totpDisable : .totpSetup } label: { MethodRow(icon: "lock.fill", tint: .good, title: "Xác thực 2 bước (2FA)", sub: d.totpEnabled ? "Mã ứng dụng đang bật · chạm để tắt" : "Bảo vệ tài khoản bằng mã xác thực · chạm để bật", on: d.totpEnabled) }.buttonStyle(.plain)
                    }.background(Color.mtSurfaceCard, in: .rect(cornerRadius: MT.rCard)).overlay(RoundedRectangle(cornerRadius: MT.rCard).stroke(Color.mtCardBorder)).cardShadow()
                    if !d.passkeys.isEmpty {
                        Panel(padding: 12) {
                            Text("Passkey đã đăng ký").mtFont(.body).foregroundStyle(Color.ink)
                            ForEach(d.passkeys) { k in HStack { VStack(alignment: .leading, spacing: 1) { Text(k.name ?? "Passkey").mtFont(.body); Text("Tạo \(Fmt.dateTime(k.created_at))").mtFont(.caption).foregroundStyle(Color.inkSoft) }; Spacer(); Button(role: .destructive) { Task { try? await API.removePasskey(id: k.id); await load() } } label: { Image(systemName: "trash").mtFont(.body).foregroundStyle(Color.bad) } }.padding(.vertical, 4) }
                            Text("Tạo passkey mới trong app cần tài khoản Apple Developer (liên kết tên miền).").mtFont(.caption).foregroundStyle(Color.inkSoft)
                        }
                    }

                    SessionsSection(isOwner: auth.me?.role == "owner", notice: $notice)
                    if !d.devices.isEmpty {
                        SectionHead(title: "Máy tin cậy", action: "\(d.devices.count) máy")
                        Text("Máy đã qua bước hai: đăng nhập lại trên các máy này không hỏi mã email. Gỡ để bắt xác minh lại.").mtFont(.caption).foregroundStyle(Color.inkSoft).padding(.top, -6)
                        VStack(spacing: 0) {
                            ForEach(Array(d.devices.prefix(8).enumerated()), id: \.element.id) { i, dev in
                                HStack(spacing: 10) {
                                    Image(systemName: devIcon(dev.user_agent)).mtFont(.body).foregroundStyle(Color.ink).frame(width: 32, height: 32).background(Color.mtSurfaceCell, in: .rect(cornerRadius: MT.rCell))
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(short(dev.user_agent) + (dev.current ? " (máy này)" : "")).font(.system(size: 12, weight: dev.current ? .bold : .semibold)).foregroundStyle(Color.ink).lineLimit(1)
                                        Text("Dùng gần nhất \(Fmt.ago(dev.last_used_at)) · hết hạn \(Fmt.day(dev.expires_at))").mtFont(.caption).foregroundStyle(Color.inkSoft)
                                    }
                                    Spacer()
                                    Button { Task { try? await API.removeDevice(id: dev.id); await load() } } label: { Image(systemName: "xmark.circle.fill").font(.system(size: 16)).foregroundStyle(Color.inkSoft) }.buttonStyle(.plain)
                                }.padding(10)
                                if i < min(8, d.devices.count) - 1 { Divider().padding(.leading, 52) }
                            }
                        }.background(Color.mtSurfaceCard, in: .rect(cornerRadius: MT.rCard)).overlay(RoundedRectangle(cornerRadius: MT.rCard).stroke(Color.mtCardBorder)).cardShadow()
                    }
                    VStack(spacing: 0) {
                        Button { sheet = .password } label: { HStack(spacing: 10) { Image(systemName: "key.fill").mtFont(.body).foregroundStyle(Color.ink).frame(width: 26); Text("Đổi mật khẩu").mtFont(.body).foregroundStyle(Color.ink); Spacer(); Image(systemName: "chevron.right").mtFont(.caption).foregroundStyle(Color.inkSoft) }.padding(12).contentShape(.rect) }.buttonStyle(.plain)
                        Divider().padding(.leading, 48)
                        Button { sheet = .pin } label: { HStack(spacing: 10) { Image(systemName: "number.square.fill").mtFont(.body).foregroundStyle(Palette.info).frame(width: 26); Text(AppPinStore.hasPin ? "Đổi mã PIN ứng dụng (6 số)" : "Thiết lập mã PIN ứng dụng (6 số)").mtFont(.body).foregroundStyle(Color.ink); Spacer(); Tag(text: AppPinStore.hasPin ? "Đã cài" : "Chưa cài", tone: AppPinStore.hasPin ? .green : .gray); Image(systemName: "chevron.right").mtFont(.caption).foregroundStyle(Color.inkSoft) }.padding(12).contentShape(.rect) }.buttonStyle(.plain)
                    }.background(Color.mtSurfaceCard, in: .rect(cornerRadius: MT.rCard)).overlay(RoundedRectangle(cornerRadius: MT.rCard).stroke(Color.mtCardBorder)).cardShadow()
                    HStack(alignment: .top, spacing: 10) { Image(systemName: "checkmark.shield.fill").font(.system(size: 16)).foregroundStyle(Color.good); VStack(alignment: .leading, spacing: 2) { Text("Dữ liệu của bạn được mã hóa và bảo vệ theo tiêu chuẩn quốc tế.").mtFont(.caption).foregroundStyle(Color.ink); Text("MEGATECH – An tâm để phát triển bền vững.").mtFont(.caption).foregroundStyle(Color.inkSoft) } }.padding(12).background(Color.brandSoft, in: .rect(cornerRadius: 12))
                } else if error == nil { Skeleton(height: 70); Skeleton(height: 120); Skeleton(height: 200) }
            }.padding(16)
        }
        .navigationTitle("Bảo mật tài khoản").navigationBarTitleDisplayMode(.inline).brandNav()
        .sheet(item: $sheet) { s in
            switch s {
            case .password: PasswordSheet { msg in notice = msg; Task { await relogin() } }
            case .pin: PinSetupSheet { msg in notice = msg }
            case .totpSetup: TotpSetupSheet { notice = "Đã bật mã ứng dụng. Đăng nhập lại để tiếp tục."; Task { await relogin() } }
            case .totpDisable: TotpDisableSheet { notice = "Đã tắt mã ứng dụng. Đăng nhập lại để tiếp tục."; Task { await relogin() } }
            }
        }
        .sheet(isPresented: $pinVerifyForToggle) {
            PinVerifySheet(title: "Xác nhận tắt \(AppLock.biometryName)") {
                requireFaceIDOnLaunch = false
                notice = "Đã tắt yêu cầu \(AppLock.biometryName) khi mở app."
            }
        }
        .refreshable { await load() }
        .task { await load() }
    }
    @MainActor private func confirmTurnOffFaceID() async {
        togglingFaceID = true
        defer { togglingFaceID = false }
        let ok = await AppLock.verifySensitiveAction("Xác nhận tắt yêu cầu \(AppLock.biometryName) khi mở app")
        if ok {
            requireFaceIDOnLaunch = false
            notice = "Đã tắt yêu cầu \(AppLock.biometryName) khi mở app."
        } else if AppPinStore.hasPin {
            pinVerifyForToggle = true
        }
    }
    @MainActor private func relogin() async { try? await Task.sleep(for: .seconds(1.2)); await auth.logout() }
    private func devIcon(_ ua: String?) -> String { guard let ua else { return "desktopcomputer" }; return ua.contains("iPhone") || ua.contains("MEGATECH-iOS") ? "iphone" : ua.contains("Macintosh") ? "laptopcomputer" : ua.contains("Android") ? "smartphone" : "desktopcomputer" }
    private func short(_ ua: String?) -> String {
        guard let ua else { return "Thiết bị" }
        if ua.contains("MEGATECH-iOS") { return "iPhone · App MEGATECH" }
        if ua.contains("iPhone") { return "iPhone · Safari" }
        if ua.contains("Macintosh") { return "MacBook · " + (ua.contains("Chrome") ? "Chrome" : "Safari") }
        if ua.contains("Windows") { return (ua.contains("Edg") ? "Edge" : ua.contains("Chrome") ? "Chrome" : "Trình duyệt") + " – Windows" }
        if ua.contains("Android") { return "Android" }
        return String(ua.prefix(40))
    }
    @MainActor private func load() async { do { d = try await API.security(); error = nil } catch { self.error = error.localizedDescription } }
}

struct MethodRow: View {
    let icon: String; let tint: Color; let title: String; let sub: String; let on: Bool
    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: icon).font(.system(size: 15, weight: .semibold)).foregroundStyle(tint).frame(width: 44, height: 44).background(tint.opacity(0.12), in: .rect(cornerRadius: MT.rCell))
            VStack(alignment: .leading, spacing: 2) { Text(title).mtFont(.body).foregroundStyle(Color.ink); Text(sub).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1) }
            Spacer(); Tag(text: on ? "Đã bật" : "Chưa bật", tone: on ? .green : .gray); Image(systemName: "chevron.right").mtFont(.caption).foregroundStyle(Color.inkSoft)
        }.padding(12).contentShape(.rect)
    }
}

struct PasswordSheet: View {
    let done: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var current = ""; @State private var next = ""; @State private var again = ""
    @State private var error: String?; @State private var busy = false
    var body: some View {
        NavigationStack {
            Form {
                Section { SecureField("Mật khẩu hiện tại", text: $current).textContentType(.password) }
                Section { SecureField("Mật khẩu mới (từ 10 ký tự)", text: $next).textContentType(.newPassword); SecureField("Nhập lại mật khẩu mới", text: $again).textContentType(.newPassword) }
                if !next.isEmpty && next.count < 10 { Text("Mật khẩu mới cần ít nhất 10 ký tự.").font(.caption).foregroundStyle(Color.warn) }
                if let error { Text(error).font(.caption).foregroundStyle(Color.bad) }
                Section { Text("Không dùng mật khẩu đã từng bị lộ trên mạng; máy chủ sẽ từ chối nếu phát hiện. Sau khi đổi, mọi thiết bị kể cả máy này phải đăng nhập lại.").font(.caption).foregroundStyle(.secondary) }
            }
            .navigationTitle("Đổi mật khẩu").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Hủy") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button(busy ? "Đang lưu…" : "Đổi") { Task { await save() } }.disabled(busy || next.count < 10 || next != again || current.isEmpty) }
            }
        }.presentationDetents([.medium])
    }
    @MainActor private func save() async {
        busy = true; defer { busy = false }
        do { _ = try await API.changePassword(current: current, next: next); dismiss(); done("Đã đổi mật khẩu. Đăng nhập lại để tiếp tục.") } catch { self.error = error.localizedDescription }
    }
}

struct TotpSetupSheet: View {
    let done: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var setup: API.TotpSetup?
    @State private var code = ""; @State private var error: String?; @State private var busy = false
    var body: some View {
        NavigationStack {
            Form {
                if let s = setup {
                    Section {
                        Text("1. Mở ứng dụng xác thực (Google Authenticator, Microsoft Authenticator, 1Password…) và thêm tài khoản bằng nút bên dưới hoặc nhập khoá thủ công.").font(.subheadline)
                        if let u = URL(string: s.uri) { Link(destination: u) { Label("Thêm vào ứng dụng xác thực", systemImage: "plus.app.fill") } }
                        HStack {
                            Text(s.secret).font(.system(.footnote, design: .monospaced)).textSelection(.enabled)
                            Spacer()
                            Button {
                                UIPasteboard.general.setItems(
                                    [[UIPasteboard.typeAutomatic: s.secret]],
                                    options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(120)]
                                )
                            } label: {
                                Image(systemName: "doc.on.doc")
                            }
                        }
                    } header: { Text("Khoá bí mật") }
                    Section {
                        TextField("Mã 6 số", text: $code).keyboardType(.numberPad).textContentType(.oneTimeCode).font(.title2.monospacedDigit())
                    } header: { Text("2. Nhập mã đang hiện trong ứng dụng") }
                    if let error { Text(error).font(.caption).foregroundStyle(Color.bad) }
                } else if let error { Text(error).foregroundStyle(Color.bad) } else { ThinkingLoader(captions: ["Đang tạo khoá bí mật…"]) }
            }
            .navigationTitle("Bật mã ứng dụng").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Hủy") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button(busy ? "Đang bật…" : "Bật") { Task { await enable() } }.disabled(busy || code.filter(\.isNumber).count != 6) }
            }
            .task { do { setup = try await API.totpSetup() } catch { self.error = error.localizedDescription } }
        }
    }
    @MainActor private func enable() async {
        busy = true; defer { busy = false }
        do { _ = try await API.totp(action: "enable", code: code.filter(\.isNumber)); dismiss(); done() } catch { self.error = error.localizedDescription }
    }
}

struct TotpDisableSheet: View {
    let done: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var code = ""; @State private var error: String?; @State private var busy = false
    var body: some View {
        NavigationStack {
            Form {
                Section { TextField("Mã 6 số từ ứng dụng xác thực", text: $code).keyboardType(.numberPad).textContentType(.oneTimeCode).font(.title2.monospacedDigit()) } footer: { Text("Tắt xong, đăng nhập trên máy mới sẽ chỉ cần mật khẩu và mã gửi email. Vai trò bắt buộc 2 lớp sẽ bị chặn cho đến khi bật lại.") }
                if let error { Text(error).font(.caption).foregroundStyle(Color.bad) }
            }
            .navigationTitle("Tắt mã ứng dụng").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Hủy") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button(busy ? "Đang tắt…" : "Tắt", role: .destructive) { Task { await disable() } }.disabled(busy || code.filter(\.isNumber).count != 6) }
            }
        }.presentationDetents([.medium])
    }
    @MainActor private func disable() async {
        busy = true; defer { busy = false }
        do { _ = try await API.totp(action: "disable", code: code.filter(\.isNumber)); dismiss(); done() } catch { self.error = error.localizedDescription }
    }
}

// MARK: Thiết bị đang đăng nhập (phiên web / app iPhone / app Android)

struct SessionsSection: View {
    let isOwner: Bool
    @Binding var notice: String?
    @Environment(AuthModel.self) private var auth
    @State private var all = false
    @State private var rows: [API.LoginSession]?
    @State private var error: String?
    @State private var confirmOthers = false
    @State private var revoking: API.LoginSession?
    var body: some View {
        HStack {
            Text("Thiết bị đang đăng nhập").font(.system(size: 15, weight: .bold)).foregroundStyle(Color.ink)
            if let rows { Text("\(rows.count)").mtFont(.caption).foregroundStyle(Color.inkSoft).padding(.horizontal, 6).padding(.vertical, 2).background(Color.mtSurfaceCell, in: .capsule) }
            Spacer()
            if isOwner { Toggle(isOn: $all) { Text("Mọi tài khoản").mtFont(.caption).foregroundStyle(Color.inkSoft) }.toggleStyle(.switch).tint(.good).fixedSize() }
        }
        if let error { Label(error, systemImage: "wifi.exclamationmark").mtFont(.body).foregroundStyle(Color.bad) }
        if let rows {
            if all {
                let groups = Dictionary(grouping: rows, by: \.userId).map { ($0.key, $0.value) }.sorted { ($0.1.first?.name ?? "") < ($1.1.first?.name ?? "") }
                ForEach(groups, id: \.0) { _, list in
                    HStack(spacing: 8) {
                        Avatar(name: list.first?.name ?? "?", size: 24)
                        Text(list.first?.name ?? Fmt.maskedEmail(list.first?.email)).mtFont(.body).foregroundStyle(Color.ink)
                        Text(Fmt.maskedEmail(list.first?.email)).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(1)
                        Spacer(); Text("\(list.count) máy").mtFont(.caption).foregroundStyle(Color.inkSoft)
                    }.padding(.top, 4)
                    card(list)
                }
            } else {
                card(rows)
                if rows.contains(where: { !$0.current }) {
                    Button { confirmOthers = true } label: {
                        HStack(spacing: 8) { Image(systemName: "rectangle.portrait.and.arrow.right"); Text("Đăng xuất mọi máy khác") }
                            .mtFont(.body).foregroundStyle(Color.bad).frame(maxWidth: .infinity).padding(.vertical, 11)
                            .background(Color.card, in: .rect(cornerRadius: 12)).overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.bad.opacity(0.35)))
                    }.buttonStyle(.plain)
                }
            }
        } else if error == nil { Skeleton(height: 150) }
        Color.clear.frame(height: 0)
            .task(id: all) { await load() }
            .confirmationDialog("Đăng xuất mọi máy khác? Các máy đó phải đăng nhập lại.", isPresented: $confirmOthers, titleVisibility: .visible) {
                Button("Đăng xuất mọi máy khác", role: .destructive) {
                    Task {
                        guard await AppLock.verifySensitiveAction("Xác nhận đăng xuất mọi thiết bị khác") else { return }
                        do { try await API.revokeOtherSessions(); notice = "Đã đăng xuất mọi máy khác." } catch { self.error = error.localizedDescription }
                        await load()
                    }
                }
            }
            .confirmationDialog(revoking.map { "Đăng xuất \($0.device)?" } ?? "", isPresented: Binding(get: { revoking != nil }, set: { if !$0 { revoking = nil } }), titleVisibility: .visible) {
                Button("Đăng xuất máy đó", role: .destructive) { if let r = revoking { Task { await revoke(r) } } }
            }
    }
    private func card(_ list: [API.LoginSession]) -> some View {
        VStack(spacing: 0) {
            ForEach(Array(list.enumerated()), id: \.element.id) { i, s in
                HStack(alignment: .top, spacing: 10) {
                    Image(systemName: icon(s)).font(.system(size: 15, weight: .semibold)).foregroundStyle(s.current ? Color.good : Color.ink).frame(width: 36, height: 36)
                        .background(s.current ? Color.mtSuccessBg : Color.mtSurfaceCell, in: .rect(cornerRadius: 10))
                    VStack(alignment: .leading, spacing: 3) {
                        HStack(spacing: 6) {
                            Text(s.device).mtFont(.body).foregroundStyle(Color.ink).lineLimit(1)
                            if s.current { Tag(text: "Máy này", tone: .green) }
                        }
                        if let m = s.methodLabel { Tag(text: m, tone: .gray) }
                        Text([s.place, s.ip, "lần cuối " + (Ago.text(s.lastSeenAt) ?? "—")].compactMap { $0 }.joined(separator: " · ")).mtFont(.caption).foregroundStyle(Color.inkSoft).lineLimit(2)
                    }
                    Spacer(minLength: 4)
                    if !s.current {
                        Button { revoking = s } label: { Text("Đăng xuất").mtFont(.caption).foregroundStyle(Color.bad).padding(.horizontal, 9).padding(.vertical, 6).background(Color.bad.opacity(0.08), in: .capsule) }.buttonStyle(.plain)
                    }
                }.padding(12)
                if i < list.count - 1 { Divider().padding(.leading, 58) }
            }
            if list.isEmpty { Text("Không có phiên nào.").mtFont(.body).foregroundStyle(Color.inkSoft).padding(12) }
        }.background(Color.mtSurfaceCard, in: .rect(cornerRadius: MT.rCard)).overlay(RoundedRectangle(cornerRadius: MT.rCard).stroke(Color.mtCardBorder)).cardShadow()
    }
    private func icon(_ s: API.LoginSession) -> String {
        switch s.client {
        case "ios": return "iphone"
        case "android": return "smartphone"
        default: let d = s.device.lowercased(); return d.contains("iphone") || d.contains("android") ? "iphone" : d.contains("mac") ? "laptopcomputer" : "desktopcomputer"
        }
    }
    @MainActor private func revoke(_ s: API.LoginSession) async {
        revoking = nil
        guard await AppLock.verifySensitiveAction("Xác nhận đăng xuất thiết bị \(s.device)") else { return }
        do { try await API.revokeSession(id: s.id); notice = "Đã đăng xuất \(s.device)." } catch { self.error = error.localizedDescription }
        await load()
    }
    @MainActor private func load() async {
        do { rows = try await API.sessions(all: all && isOwner); error = nil } catch { self.error = error.localizedDescription }
    }
}

/// Sheet cài đặt / đổi mã PIN 6 số riêng của app (lưu băm PBKDF2-HMAC-SHA256 trong Keychain).
struct PinSetupSheet: View {
    let done: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var current = ""
    @State private var next = ""
    @State private var again = ""
    @State private var error: String?
    private let hadPin = AppPinStore.hasPin

    var body: some View {
        NavigationStack {
            Form {
                if hadPin {
                    Section("Mã PIN hiện tại") {
                        SecureField("Nhập 6 chữ số hiện tại", text: $current)
                            .keyboardType(.numberPad)
                            .onChange(of: current) { _, v in current = String(v.filter(\.isNumber).prefix(6)) }
                    }
                }
                Section(hadPin ? "Mã PIN mới (6 chữ số)" : "Tạo mã PIN mới (6 chữ số)") {
                    SecureField("Mã PIN 6 số", text: $next)
                        .keyboardType(.numberPad)
                        .onChange(of: next) { _, v in next = String(v.filter(\.isNumber).prefix(6)) }
                    SecureField("Nhập lại mã PIN 6 số", text: $again)
                        .keyboardType(.numberPad)
                        .onChange(of: again) { _, v in again = String(v.filter(\.isNumber).prefix(6)) }
                }
                if let error {
                    Text(error).font(.caption).foregroundStyle(Color.bad)
                }
                Section {
                    Text("Mã PIN dùng để xác nhận nhanh khi tắt yêu cầu \(AppLock.biometryName) hoặc gửi yêu cầu đổi SĐT / Email. Mã PIN được mã hoá an toàn trong Keychain trên thiết bị này.")
                        .font(.caption).foregroundStyle(.secondary)
                }
            }
            .navigationTitle(hadPin ? "Đổi mã PIN" : "Thiết lập mã PIN")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Hủy") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Lưu") { save() }
                        .disabled(next.count != 6 || next != again || (hadPin && current.count != 6))
                }
            }
        }
        .presentationDetents([.medium])
    }

    private func save() {
        if hadPin && !AppPinStore.verify(pin: current) {
            error = "Mã PIN hiện tại chưa đúng."
            return
        }
        guard AppPinStore.save(pin: next) else {
            error = "Không lưu được mã PIN. Thử lại."
            return
        }
        dismiss()
        done(hadPin ? "Đã đổi mã PIN ứng dụng." : "Đã thiết lập mã PIN ứng dụng.")
    }
}

struct PinVerifySheet: View {
    let title: String
    let verified: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var pin = ""
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                Section("Nhập mã PIN ứng dụng (6 số)") {
                    SecureField("6 chữ số", text: $pin)
                        .keyboardType(.numberPad)
                        .onChange(of: pin) { _, v in
                            pin = String(v.filter(\.isNumber).prefix(6))
                            error = nil
                        }
                }
                if let error {
                    Text(error).font(.caption).foregroundStyle(Color.bad)
                }
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Hủy") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Xác nhận") {
                        if AppPinStore.verify(pin: pin) {
                            dismiss()
                            verified()
                        } else {
                            error = "Mã PIN chưa đúng."
                        }
                    }
                    .disabled(pin.count != 6)
                }
            }
        }
        .presentationDetents([.height(260)])
    }
}
