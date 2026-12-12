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
        let c = UNUserNotificationCenter.current()
        let s = await c.notificationSettings()
        if s.authorizationStatus == .notDetermined {
            _ = try? await c.requestAuthorization(options: [.alert, .sound, .badge])
        }
        let now = await c.notificationSettings()
        if now.authorizationStatus == .authorized || now.authorizationStatus == .provisional {
            UIApplication.shared.registerForRemoteNotifications()
        }
    }

    func didRegister(_ deviceToken: Data) {
        let hex = deviceToken.map { b in let h = String(b, radix: 16); return h.count == 1 ? "0" + h : h }.joined()
        token = hex
        Task { await upload(hex) }
    }

    /// Gửi token lên máy chủ chat. Máy chủ chưa có route (404) thì bỏ qua, lần mở app sau gửi lại.
    private func upload(_ hex: String) async {
        #if DEBUG
        let env = "development"
        #else
        let env = "production"
        #endif
        _ = try? await API.request("/api/chat/devices", method: "POST", body: ["token": hex, "platform": "ios", "env": env]) as AnyDecodable
    }

    func setBadge(_ n: Int) {
        UNUserNotificationCenter.current().setBadgeCount(max(0, n)) { _ in }
    }

    /// Bấm thông báo: mở tab Tin nhắn ở đúng phòng.
    func open(_ info: [AnyHashable: Any]) {
        guard let room = info["room"] as? String, !room.isEmpty else { return }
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
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {}

    /// App đang mở: vẫn hiện thông báo, trừ khi đang ở đúng phòng đó.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        let room = notification.request.content.userInfo["room"] as? String
        let current = await MainActor.run { ChatStore.shared.visibleRoomId }
        if let room, room == current { return [] }
        return [.banner, .sound, .list]
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let info = response.notification.request.content.userInfo
        await MainActor.run { PushCenter.shared.open(info) }
    }
}
