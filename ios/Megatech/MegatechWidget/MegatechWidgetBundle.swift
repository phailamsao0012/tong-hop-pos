import WidgetKit
import SwiftUI

// Widget MEGATECH: Dynamic Island và màn khoá (Live Activity, giao diện 2.0 đợt 5, anh duyệt 12/12/2026).
// Widget thăm dò đã bỏ (12/12/2026, gửi Apple duyệt). Widget không dùng mạng, không dùng phiên đăng nhập của app:
// app (hoặc máy chủ qua push liveactivity) gửi sẵn chữ đã định dạng, đã tôn trọng "Ẩn số tiền".
@main
struct MegatechWidgetBundle: WidgetBundle {
    var body: some Widget {
        MegatechLiveActivity()
    }
}
