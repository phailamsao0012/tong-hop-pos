import SwiftUI
import UIKit
import UserNotifications

// Thông báo trên màn khoá + số đỏ trên biểu tượng (plan nhắn tin đợt 1). Máy chủ gửi qua APNs; app chỉ xin quyền,
// gửi device token lên máy chủ, đặt badge và mở đúng phòng khi bấm thông báo (userInfo["room"]).
// Nội dung thông báo do máy chủ quyết; app không hiện số kinh doanh trên màn khoá trừ khi máy chủ gửi (cảnh báo đỏ đợt 2).

@MainActor final class PushCenter {
    static let shared = PushCenter()
    private(set) var token: String?

    /// Xin quyền thông báo (lần đầu vào tab Tin nhắn sau khi đồng ý nội quy), rồi đăng ký APNs.
    func requestAndRegister() async {
        #if DEBUG || targetEnvironment(simulator)
        if ProcessInfo.processInfo.environment["MEGATECH_SHOT"] != nil || ProcessInfo.processInfo.environment["MEGATECH_SIM_URL_FILE"] != nil { return }
        #endif
        #if DEBUG
        if DemoMode.isActive { return }
        #endif
        let c = UNUserNotificationCenter.current()
        let s = await c.notificationSettings()
        if s.authorizationStatus == .notDetermined {
            _ = try? await c.requestAuthorization(options: [.alert, .sound, .badge])
        }
        let now = await c.notificationSettings()
        pushLog("quyen thong bao: \(now.authorizationStatus.rawValue)")
        if now.authorizationStatus == .authorized || now.authorizationStatus == .provisional {
            UIApplication.shared.registerForRemoteNotifications()
        }
    }

    func didRegister(_ deviceToken: Data) {
        let hex = deviceToken.map { b in let h = String(b, radix: 16); return h.count == 1 ? "0" + h : h }.joined()
        token = hex
        pushLog("nhan token \(hex.prefix(8))…")
        Task { await upload(hex) }
    }

    /// Phân biệt APNs sandbox / prod từ embedded.mobileprovision (bản Release ký bằng profile dev vẫn dùng sandbox token);
    /// không đọc được profile (TestFlight / App Store) thì fallback theo cấu hình biên dịch.
    private static let apnsEnv: String = {
        #if targetEnvironment(simulator)
        return "sandbox"
        #else
        if let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
           let data = try? Data(contentsOf: url),
           let text = String(data: data, encoding: .isoLatin1),
           let r = text.range(of: "<key>aps-environment</key>") {
            let tail = text[r.upperBound...].prefix(120)
            if tail.contains("<string>development</string>") { return "sandbox" }
            if tail.contains("<string>production</string>") { return "prod" }
        }
        #if DEBUG
        return "sandbox"
        #else
        return "prod"
        #endif
        #endif
    }()

    /// Gửi lại token sau khi vào được máy chủ chat (token có thể về trước lúc chat nối xong).
    func uploadAgain() async { if let token { await upload(token) } }
    /// Gửi token lên máy chủ chat. Máy chủ chưa có route (404) thì bỏ qua, lần mở app sau gửi lại.
    private func upload(_ hex: String) async {
        let env = Self.apnsEnv
        guard !ChatStore.shared.demo else { pushLog("bo qua: chat dang du lieu ao (chua noi may chu)"); return }
        guard IslandCenter.demoMode == nil else { pushLog("bo qua: dang chup dao so ao"); return }
        pushLog("gui token env=\(env) bundle=\(Bundle.main.bundleIdentifier ?? "")")
        do {
            _ = try await ChatStore.shared.live.call("POST", "/api/thiet-bi", body: ["apnsToken": hex, "env": env, "bundle": Bundle.main.bundleIdentifier ?? "vn.megatech.tonghoppos"], as: AnyDecodable.self)
            pushLog("may chu nhan token")
        } catch {
            pushLog("gui token loi: \(error)")
        }
    }

    /// Token Live Activity (Dynamic Island): route riêng để máy chủ không gửi tin thường vào token này. Máy chủ chưa có route
    /// (404) thì bỏ qua: đảo vẫn cập nhật khi app mở.
    func uploadActivityToken(_ hex: String, scope: String, hide: Bool) async {
        let env = Self.apnsEnv
        guard !ChatStore.shared.demo else { return }
        do {
            _ = try await ChatStore.shared.live.call("POST", "/api/live-activity", body: ["token": hex, "env": env, "bundle": Bundle.main.bundleIdentifier ?? "vn.megatech.tonghoppos", "scope": scope, "hide": hide] as [String: Any], as: AnyDecodable.self)
            pushLog("may chu nhan token dao \(hex.prefix(8))…")
        } catch {
            pushLog("gui token dao loi: \(error)")
        }
    }

    func setBadge(_ n: Int) {
        UNUserNotificationCenter.current().setBadgeCount(max(0, n)) { _ in }
    }

    /// Bấm thông báo: mở tab Tin nhắn ở đúng phòng.
    func open(_ info: [AnyHashable: Any]) {
        guard let room = (info["roomId"] ?? info["room"]) as? String, !room.isEmpty else { return }
        ChatStore.shared.openRoomId = room
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        Task { @MainActor in PushCenter.shared.didRegister(deviceToken) }
    }
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        pushLog("dang ky loi: \(error.localizedDescription)")
    }

    /// App đang mở: vẫn hiện thông báo, trừ khi đang ở đúng phòng đó.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        let info = notification.request.content.userInfo
        let room = (info["roomId"] ?? info["room"]) as? String
        let current = await MainActor.run { ChatStore.shared.visibleRoomId }
        if let room, room == current { return [] }
        return [.banner, .sound, .list]
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let info = response.notification.request.content.userInfo
        await MainActor.run { PushCenter.shared.open(info) }
    }
}

/// Nhật ký thông báo: NSLog để hiện trong `log stream` của máy ảo (print chỉ ra console Xcode). Không in token đủ.
func pushLog(_ s: String) { NSLog("[PUSH] %@", s) }
