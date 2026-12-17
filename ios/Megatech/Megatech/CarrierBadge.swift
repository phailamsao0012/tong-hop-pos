import SwiftUI
import UIKit

// MARK: - Nhận Diện 6 Đơn Vị Vận Chuyển Chuẩn Web (S3b.1 & S3b.4)
// Mặc định dùng huy hiệu chữ viết tắt tô theo màu nhận diện của hãng (không vẽ lại logo, không tải logo từ mạng).
// Đã để sẵn bảng `approvedLogoAssets` để khi anh Vũ có file logo + email đồng ý của hãng nào thì bật ngay hãng đó.

enum ShippingCarrier: String, CaseIterable, Identifiable, Codable, Hashable {
    case vtp = "VTP"
    case spx = "SPX"
    case jt = "J&T"
    case ghn = "GHN"
    case ghtk = "GHTK"
    case other = "Khác"

    var id: String { rawValue }

    /// Chữ viết tắt hiển thị trên huy hiệu.
    var codeLabel: String {
        switch self {
        case .vtp: return "VTP"
        case .spx: return "SPX"
        case .jt: return "J&T"
        case .ghn: return "GHN"
        case .ghtk: return "GHTK"
        case .other: return "KHÁC"
        }
    }

    /// Tên đầy đủ của đơn vị vận chuyển.
    var fullName: String {
        switch self {
        case .vtp: return "Viettel Post"
        case .spx: return "Shopee Express"
        case .jt: return "J&T Express"
        case .ghn: return "Giao Hàng Nhanh"
        case .ghtk: return "Giao Hàng Tiết Kiệm"
        case .other: return "Khác"
        }
    }

    /// Bảng bật logo chính thức khi đã có file asset trong app + email chấp thuận của hãng (mặc định rỗng).
    static let approvedLogoAssets: [ShippingCarrier: String] = [:]

    var approvedLogoAsset: String? {
        Self.approvedLogoAssets[self]
    }

    /// Mã màu chữ nhận diện hãng (S3b.4):
    /// - J&T: Đỏ (#D70018 sáng / #FF6B78 tối)
    /// - Viettel Post (VTP): Đỏ đậm (#EE0033 sáng / #FF7A93 tối)
    /// - Shopee Express (SPX): Cam đỏ (#EE4D2D sáng / #FF8B73 tối)
    /// - GHN: Cam tươi (#F26522 sáng / #FFA366 tối)
    /// - GHTK: Xanh lá (#008C45 sáng / #4ADE80 tối)
    /// - Khác: Xám đá (#52606D sáng / #A3B1BD tối)
    var fgColor: Color {
        switch self {
        case .jt: return Palette.dynamic(0xD70018, 0xFF6B78)
        case .vtp: return Palette.dynamic(0xEE0033, 0xFF7A93)
        case .spx: return Palette.dynamic(0xEE4D2D, 0xFF8B73)
        case .ghn: return Palette.dynamic(0xF26522, 0xFFA366)
        case .ghtk: return Palette.dynamic(0x008C45, 0x4ADE80)
        case .other: return Palette.dynamic(0x52606D, 0xA3B1BD)
        }
    }

    var bgColor: Color {
        switch self {
        case .jt: return Palette.dynamic(0xD70018, 0xFF6B78, lightAlpha: 0.11, darkAlpha: 0.20)
        case .vtp: return Palette.dynamic(0xEE0033, 0xFF7A93, lightAlpha: 0.11, darkAlpha: 0.20)
        case .spx: return Palette.dynamic(0xEE4D2D, 0xFF8B73, lightAlpha: 0.12, darkAlpha: 0.20)
        case .ghn: return Palette.dynamic(0xF26522, 0xFFA366, lightAlpha: 0.13, darkAlpha: 0.20)
        case .ghtk: return Palette.dynamic(0x008C45, 0x4ADE80, lightAlpha: 0.12, darkAlpha: 0.20)
        case .other: return Palette.dynamic(0x52606D, 0xA3B1BD, lightAlpha: 0.11, darkAlpha: 0.20)
        }
    }

    var borderColor: Color {
        switch self {
        case .jt: return Palette.dynamic(0xD70018, 0xFF6B78, lightAlpha: 0.28, darkAlpha: 0.36)
        case .vtp: return Palette.dynamic(0xEE0033, 0xFF7A93, lightAlpha: 0.28, darkAlpha: 0.36)
        case .spx: return Palette.dynamic(0xEE4D2D, 0xFF8B73, lightAlpha: 0.28, darkAlpha: 0.36)
        case .ghn: return Palette.dynamic(0xF26522, 0xFFA366, lightAlpha: 0.30, darkAlpha: 0.36)
        case .ghtk: return Palette.dynamic(0x008C45, 0x4ADE80, lightAlpha: 0.28, darkAlpha: 0.36)
        case .other: return Palette.dynamic(0x52606D, 0xA3B1BD, lightAlpha: 0.25, darkAlpha: 0.34)
        }
    }

    /// Chuẩn hoá tên hãng từ Pancake giống hệt `carrierKey()` trong `lib/reports/van-don-carriers.ts`.
    static func from(_ rawName: String?) -> ShippingCarrier {
        guard let raw = rawName?.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty else {
            return .other
        }
        let n = raw.lowercased()
        if n == "vtp" || n.contains("viettel") || n.range(of: #"\bvtp\b"#, options: .regularExpression) != nil {
            return .vtp
        }
        if n == "spx" || n.contains("spx") || n.contains("shopee") {
            return .spx
        }
        if n == "j&t" || n.contains("j&t") || n.range(of: #"j\s*&\s*t|\bjt\b"#, options: .regularExpression) != nil {
            return .jt
        }
        if n == "ghn" || n.contains("ghn") || n.contains("giao hàng nhanh") || n.contains("giao hang nhanh") {
            return .ghn
        }
        if n == "ghtk" || n.contains("ghtk") || n.contains("tiết kiệm") || n.contains("tiet kiem") {
            return .ghtk
        }
        return .other
    }
}

/// Huy hiệu chữ viết tắt theo màu nhận diện của hãng ĐVVC (có chỗ gắn logo thật khi được cấp phép).
struct CarrierBadge: View {
    let carrier: ShippingCarrier
    var showFullName = false
    var compact = false

    init(_ carrier: ShippingCarrier, showFullName: Bool = false, compact: Bool = false) {
        self.carrier = carrier
        self.showFullName = showFullName
        self.compact = compact
    }

    init(rawName: String?, showFullName: Bool = false, compact: Bool = false) {
        self.carrier = ShippingCarrier.from(rawName)
        self.showFullName = showFullName
        self.compact = compact
    }

    var body: some View {
        HStack(spacing: 6) {
            if let asset = carrier.approvedLogoAsset, UIImage(named: asset) != nil {
                Image(asset)
                    .resizable()
                    .scaledToFit()
                    .frame(height: compact ? 16 : 20)
            } else {
                Text(carrier.codeLabel)
                    .font(.system(size: compact ? 10.5 : 11.5, weight: .heavy, design: .rounded))
                    .foregroundStyle(carrier.fgColor)
                    .padding(.horizontal, compact ? 6 : 8)
                    .padding(.vertical, compact ? 2 : 3.5)
                    .background(carrier.bgColor, in: RoundedRectangle(cornerRadius: compact ? 5 : 6, style: .continuous))
                    .overlay {
                        RoundedRectangle(cornerRadius: compact ? 5 : 6, style: .continuous)
                            .strokeBorder(carrier.borderColor, lineWidth: 0.8)
                    }
            }

            if showFullName {
                Text(carrier.fullName)
                    .font(.system(size: compact ? 12 : 13.5, weight: .semibold))
                    .foregroundStyle(Palette.ink)
                    .lineLimit(1)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Đơn vị vận chuyển \(carrier.fullName)")
    }
}

/// Dòng hiển thị ĐVVC + Mã vận đơn bấm để sao chép ngay (S3b.2).
struct TrackingCopyBadge: View {
    let code: String
    var compact = false
    @State private var copied = false

    var body: some View {
        Button {
            UIPasteboard.general.string = code
            API.auditListShare(listType: "copy_tracking", rowCount: 1, target: "tracking:\(code)")
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(.easeOut(duration: 0.15)) { copied = true }
            Task { @MainActor in
                try? await Task.sleep(for: .seconds(1.6))
                withAnimation(.easeOut(duration: 0.2)) { copied = false }
            }
        } label: {
            HStack(spacing: 3.5) {
                Text(code)
                    .font(.system(size: compact ? 11 : 12.5, weight: .semibold, design: .monospaced))
                    .lineLimit(1)
                Image(systemName: copied ? "checkmark.circle.fill" : "doc.on.doc")
                    .font(.system(size: compact ? 10 : 11, weight: .semibold))
            }
            .foregroundStyle(copied ? Palette.good : Palette.accent)
            .padding(.horizontal, compact ? 6 : 8)
            .padding(.vertical, compact ? 2 : 3.5)
            .background(Palette.mtRowStripe, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Mã vận đơn \(code), chạm để sao chép")
    }
}
