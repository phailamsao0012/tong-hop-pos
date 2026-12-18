import Foundation
import ActivityKit

// Dữ liệu dùng chung giữa app và widget cho Dynamic Island / màn khoá (giao diện 2.0, theo bộ Antigravity anh gửi 12/12/2026).
// Chỉ chứa chữ đã định dạng sẵn: không phiên đăng nhập, không tên khách; "Ẩn số tiền" bật thì app gửi "••• tr ₫".
// Máy chủ gửi push liveactivity phải đúng tên trường dưới đây (JSON content-state).
struct MegatechActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        enum Mode: String, Codable, Hashable {
            case revenue   // MEGATECH · HÔM NAY
            case shift     // CA ĐANG CHẠY
            case alert     // cảnh báo đỏ
            case chat      // @SẾP · TIN KHẨN
        }

        var mode: Mode
        var headlineValue: String       // "126 tr ₫" hoặc "••• tr ₫"
        var compactValue: String        // "126tr" hoặc "•••"
        var deltaText: String           // "↗ +18%" so cùng giờ hôm qua; trống nếu chưa có
        var primaryProgress: Double     // 0…1: % mục tiêu ngày (chưa có mục tiêu thì tỷ lệ chốt Sale)
        var primaryLabel: String        // chữ dưới vòng: "mục tiêu" / "chốt Sale"
        var secondaryProgress: Double   // 0…1: tỷ lệ chốt Sale
        var isWarning: Bool             // Sale dưới 40% (luật anh, không phải 42% như bộ mẫu)
        var saleText: String
        var cskhText: String
        var mktText: String
        var alertTitle: String?
        var alertDetail: String?
        var updatedAt: Date
    }

    var posScope: String // "Mọi POS" hoặc tên POS đang chọn
}

#if DEBUG
extension MegatechActivityAttributes.ContentState {
    /// Số ảo cho bản xem thử và ảnh trước/sau (chỉ bản Debug, không đưa vào nhị phân Release).
    static let sample = Self(mode: .revenue, headlineValue: "126 tr\u{00A0}₫", compactValue: "126tr", deltaText: "↗ +18%",
                             primaryProgress: 0.68, primaryLabel: "mục tiêu", secondaryProgress: 0.46, isWarning: false,
                             saleText: "46%", cskhText: "38%", mktText: "3,2×", alertTitle: nil, alertDetail: nil, updatedAt: .now)
}
#endif
