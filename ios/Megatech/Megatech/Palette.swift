import SwiftUI
import UIKit

/// Màu Gemini, tự đổi theo giao diện máy.
enum Palette {
    static func dynamic(_ light: UInt32, _ dark: UInt32, lightAlpha: CGFloat = 1, darkAlpha: CGFloat = 1) -> Color {
        Color(uiColor: UIColor { traits in
            let isDark = traits.userInterfaceStyle == .dark
            let high = traits.accessibilityContrast == .high
            let baseAlpha = isDark ? darkAlpha : lightAlpha
            let alpha = baseAlpha < 1 && high ? min(1, baseAlpha * 1.85) : baseAlpha
            return UIColor(rgb: isDark ? dark : light, alpha: alpha)
        })
    }
    static let mtBrandPrimary = dynamic(0x186932, 0x26803B)
    // S1 (anh Vũ chốt 16/12 16h51): ranh giới giữa các hàng trong MỌI bảng/danh sách dùng xanh logo #186932 (nền tối #7dbe34),
    // hàng lẻ tô xanh lá mờ trong suốt (~7%), đường kẻ mảnh xanh lá nhạt, TUYỆT ĐỐI KHÔNG dùng xám.
    static let mtRowStripe = dynamic(0x186932, 0x7DBE34, lightAlpha: 0.07, darkAlpha: 0.09)
    static let mtRowDivider = dynamic(0x186932, 0x7DBE34, lightAlpha: 0.16, darkAlpha: 0.22)
    static let mtKpiGreen = dynamic(0x186932, 0x7DBE34)
    static let mtKpiTrack = dynamic(0x186932, 0x7DBE34, lightAlpha: 0.11, darkAlpha: 0.18)
    // Bản 2.0 "Tactile" (gói giao diện anh Vũ 12/12/2026): nền sáng dịu / tối ánh ngọc, thẻ nổi khối, chữ xanh rêu.
    static let mtBackground = dynamic(0xF2F6F3, 0x08120F)
    static let mtSurfaceCard = dynamic(0xFFFFFF, 0x12211B)
    static let mtCardBorder = dynamic(0x0C2A1E, 0x6EE7B7, lightAlpha: 0, darkAlpha: 0.18)
    static let mtSurfaceCell = dynamic(0xF4F7F5, 0x18291F)
    static let mtTextPrimary = dynamic(0x0C2219, 0xF2FAF6)
    static let mtTextSecondary = dynamic(0x4E685D, 0x93B3A5)
    static let mtSuccessInk = dynamic(0x0E8258, 0x34D399)
    static let mtSuccessBg = dynamic(0xD1FAE5, 0x10B981, darkAlpha: 0.20)
    static let mtWarningInk = dynamic(0x78350F, 0xFDE68A)
    static let mtWarningBg = dynamic(0xFEF3C7, 0xF59E0B, darkAlpha: 0.16)
    static let mtDangerInk = dynamic(0xD42246, 0xFB7185)
    static let mtDangerBg = dynamic(0xFFE4E6, 0xF43F5E, darkAlpha: 0.20)
    static let mtRolePurpleInk = dynamic(0x4C1D95, 0xDDD6FE)
    static let mtRolePurpleBg = dynamic(0xF3E8FF, 0x8B5CF6, darkAlpha: 0.25)

    // Bản 23 "Thẻ xanh" (plan 2026-12-23-nut-icon-app, mục A1).
    /// Nền ô chứa hình, nền nút phụ.
    static let oHinh = dynamic(0xE4F5D5, 0x1F3327)
    /// Hai màu của icon: a là lớp chính, b là lớp phụ.
    static let hinhA = dynamic(0x186932, 0xA9DD6A)
    static let hinhB = dynamic(0x8FD048, 0x4F8F3D)
    /// Hình hai màu cho lỗi, mất mạng (cam, không nâu đục).
    static let loiA = dynamic(0xB45309, 0xFCD34D)
    static let loiB = dynamic(0xF6B04D, 0x8A5A1E)
    /// Chữ trên nút phụ.
    static let chuPhu = dynamic(0x125028, 0xCDEFA0)
    /// Ô báo động: nền, hình chính, hình phụ.
    static let oBao = dynamic(0xFFECED, 0x3A1A20)
    static let baoA = dynamic(0xC2253F, 0xFF9AA8)
    static let baoB = dynamic(0xF58D9D, 0xA3465A)
    /// Nút chính lúc ấn, nút phụ lúc ấn, nền viên, nền phím hỏi, nền dòng lúc ấn.
    static let chinhAn = dynamic(0x11502A, 0x1E6B31)
    static let phuAn = dynamic(0xCFEAB8, 0x2A4634)
    static let vien = dynamic(0xF1F6F2, 0x1A2B22)
    static let phimHoi = dynamic(0xE9F6DD, 0x1F3327)
    static let dongAn = dynamic(0xEEF4F0, 0x1A2B22)
    /// Nền phiếu trượt.
    static let phieu = dynamic(0xF5F9F5, 0x0E1A15)
    /// Nhãn trên góc sáng của thẻ xanh.
    static let nhanThe = Color(red: 0x04 / 255, green: 0x28 / 255, blue: 0x13 / 255).opacity(0.45)
    static let bg = mtBackground
    static let card = mtSurfaceCard
    static let cardEnd = mtSurfaceCard
    static let wash = mtSurfaceCell
    static let line = mtCardBorder
    static let nav = mtSurfaceCard
    static let ink = mtTextPrimary
    static let muted = mtTextSecondary
    static let hero = mtSurfaceCard
    static let heroStart = mtSurfaceCard
    static let heroEnd = mtSurfaceCard
    static let heroGlow = dynamic(0x186932, 0x26803B, lightAlpha: 0.12, darkAlpha: 0.12)
    static let heroInk = mtTextPrimary
    static let heroMuted = mtTextSecondary
    static let accent = dynamic(0x186932, 0x8FD048)
    static let brand = mtBrandPrimary
    static let brandTop = dynamic(0x186932, 0x26803B)
    static let good = mtSuccessInk
    static let bad = mtDangerInk
    static let sale = mtSuccessInk
    static let cskh = dynamic(0x00637A, 0x7CDDF2)
    static let mkt = mtWarningInk
    static let vandon = mtRolePurpleInk
    static let hr = dynamic(0x7044A0, 0xD1B5FF)
    static let badge = dynamic(0xC92A37, 0xDC2626)
    static let goodSoft = mtSuccessBg
    static let badSoft = mtDangerBg
    static let warn = mtWarningInk
    static let warnSoft = mtWarningBg
    static let info = dynamic(0x2A5FC4, 0x8FB4F2)
    static let infoSoft = dynamic(0xEBF1FD, 0x182842)
    static let purple = mtRolePurpleInk
    static let purpleSoft = mtRolePurpleBg
    static let orange = dynamic(0xBB4F16, 0xF2A07A)
    static let orangeSoft = dynamic(0xFDEDE4, 0x3A2216)
    static let teal = dynamic(0x0F7A68, 0x5CC9B3)
    static let tealSoft = dynamic(0xE1F3EF, 0x12302A)
    static let gray = dynamic(0x5D6A62, 0xA9B5AE)
    static let graySoft = dynamic(0xEEF1EE, 0x1F2823)
    static let stNew = gray, stNewBg = graySoft
    static let stConf = info, stConfBg = infoSoft
    static let stShip = dynamic(0x9C600A, 0xE9B25A), stShipBg = warnSoft
    static let stDel = dynamic(0x18763F, 0x6FD59A), stDelBg = goodSoft
    static let stRet = orange, stRetBg = orangeSoft
    static let stCan = dynamic(0xB83227, 0xF39389), stCanBg = badSoft
    static let gold = dynamic(0xF2C14E, 0xEAB308), goldInk = dynamic(0x5A3E00, 0x1F1500)
    static let silver = dynamic(0xC9CED4, 0x94A3B8), silverInk = dynamic(0x272D33, 0x0F172A)
    static let bronze = dynamic(0xD9935F, 0xD97736), bronzeInk = dynamic(0x4A2408, 0x1E0D02)
    static let cell = wash, fill = wash, ink2 = muted, ink3 = muted, ink4 = line
    static let accentSoft = wash, accentFill = brand, onFill = Color.white
    static let segSel = card, grid = wash, bar2 = line
}

private extension UIColor {
    convenience init(rgb: UInt32, alpha: CGFloat = 1) {
        self.init(red: CGFloat((rgb >> 16) & 0xFF) / 255, green: CGFloat((rgb >> 8) & 0xFF) / 255, blue: CGFloat(rgb & 0xFF) / 255, alpha: alpha)
    }
}

extension Color {
    static let mtBrandPrimary = Palette.mtBrandPrimary
    static let mtRowStripe = Palette.mtRowStripe
    static let mtRowDivider = Palette.mtRowDivider
    static let mtKpiGreen = Palette.mtKpiGreen
    static let mtKpiTrack = Palette.mtKpiTrack
    static let mtBackground = Palette.mtBackground
    static let mtSurfaceCard = Palette.mtSurfaceCard
    static let mtCardBorder = Palette.mtCardBorder
    static let mtSurfaceCell = Palette.mtSurfaceCell
    static let mtTextPrimary = Palette.mtTextPrimary
    static let mtTextSecondary = Palette.mtTextSecondary
    static let mtSuccessInk = Palette.mtSuccessInk
    static let mtSuccessBg = Palette.mtSuccessBg
    static let mtWarningInk = Palette.mtWarningInk
    static let mtWarningBg = Palette.mtWarningBg
    static let mtDangerInk = Palette.mtDangerInk
    static let mtDangerBg = Palette.mtDangerBg
    static let mtRolePurpleInk = Palette.mtRolePurpleInk
    static let mtRolePurpleBg = Palette.mtRolePurpleBg
}
