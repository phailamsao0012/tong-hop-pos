package vn.megatech.tonghoppos

/**
 * Móc đăng ký máy nhận thông báo tin nhắn. CHƯA BẬT: app chưa có Firebase (FCM), repo công khai nên không để cấu hình Firebase ở đây.
 * TODO(FCM): khi có google-services và FirebaseMessaging:
 *  - lấy token, gọi [register] sau khi đăng nhập và trong onNewToken;
 *  - tạo kênh thông báo id [PushRegistration.CHANNEL_ID] ("tin-nhan"), dữ liệu {roomId, msgId} mở thẳng phòng chat;
 *  - gửi qua máy chủ chat bằng vé chat (POST /api/chat/ve → chatUrl), giống iPhone (Push.swift).
 */
object Push {
    private var token: String? = null
    /** Dạng gọi: POST {chatUrl}/api/thiet-bi {"loai":"android","token":…,"bundle":…}. */
    suspend fun register(fcmToken: String) {
        if (!PushRegistration.ENABLED || Demo.role != null) return
        token = fcmToken
        ChatTransport.post(PushRegistration.PATH, PushRegistration.body(fcmToken, BuildConfig.DEBUG))
    }
    /** Đăng xuất: DELETE {chatUrl}/api/thiet-bi/<token>. Lỗi thì bỏ qua, không chặn đăng xuất. */
    suspend fun unregister() {
        val t = token ?: return
        token = null
        if (!PushRegistration.ENABLED || Demo.role != null) return
        try { ChatTransport.delete(PushRegistration.deletePath(t)) } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (_: Exception) {}
    }
}
