import SwiftUI
import WidgetKit
import ActivityKit

// Dynamic Island (thu gọn, tối giản, mở rộng) và thẻ màn khoá / StandBy, theo bộ Antigravity "MEGATECH iOS 2.0" anh gửi 12/12/2026.
// Bản 23 (D7): một màu xanh lá #8fd046 cho vòng và số; đỏ chỉ cho báo động; bộ phận phân biệt bằng hình Solar (chép riêng vào
// gói tiện ích), không bằng màu. Nền màn khoá là dải thẻ xanh #0d4d27 → #186932, chữ trắng.
// Mọi chữ do app / máy chủ gửi sẵn (đã ẩn tiền nếu anh bật).
struct MegatechLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: MegatechActivityAttributes.self) { context in
            IslandLockScreen(s: context.state, scope: context.attributes.posScope)
                .activityBackgroundTint(IslandColor.lockTint)
                .activitySystemActionForegroundColor(.white)
                .widgetURL(URL(string: context.state.mode == .chat ? "megatech://tin-nhan" : "megatech://hom-nay"))
        } dynamicIsland: { context in
            let s = context.state
            let ring = IslandColor.ring(s)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    // Tin khẩn: biểu tượng tin nhắn, không số doanh thu. Cảnh báo: vòng là tỷ lệ chốt Sale (đỏ).
                    if s.mode == .chat {
                        Image("so_chat_round_unread_dac").resizable().scaledToFit().frame(width: 26, height: 26).foregroundStyle(IslandColor.red)
                            .frame(width: 46, height: 46).padding(.leading, 4)
                    } else {
                        VStack(spacing: 2) {
                            let ringSize: CGFloat = s.primaryLabel.isEmpty ? 46 : 40
                            IslandRing(progress: s.mode == .alert ? s.secondaryProgress : s.primaryProgress, color: ring, lineWidth: 4.5, showText: true)
                                .frame(width: ringSize, height: ringSize)
                            if !s.primaryLabel.isEmpty {
                                Text(s.primaryLabel)
                                    .font(.system(size: 8.5, weight: .semibold))
                                    .foregroundStyle(.white.opacity(0.72))
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.75)
                            }
                        }
                        .padding(.leading, 4)
                    }
                }
                DynamicIslandExpandedRegion(.center) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(IslandText.kicker(s)).font(.system(size: 9.5, weight: .bold)).foregroundStyle(ring)
                        Text(s.mode == .chat || s.mode == .alert ? (s.alertTitle ?? "Tin nhắn mới") : s.headlineValue)
                            .font(.system(size: 20, weight: .heavy, design: .rounded)).monospacedDigit()
                            .foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if !s.deltaText.isEmpty && s.mode != .chat && s.mode != .alert {
                        Text(s.deltaText).font(.system(size: 11, weight: .bold, design: .rounded))
                            .lineLimit(1).fixedSize()
                            .padding(.horizontal, 8).padding(.vertical, 4)
                            .background(IslandColor.delta(s).opacity(0.22), in: Capsule())
                            .foregroundStyle(IslandColor.delta(s))
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    if s.mode == .chat || s.mode == .alert {
                        Text(s.alertDetail ?? "").font(.system(size: 12)).foregroundStyle(.white.opacity(0.85))
                            .lineLimit(2).frame(maxWidth: .infinity, alignment: .leading)
                    } else {
                        IslandPills(s: s)
                    }
                }
            } compactLeading: {
                HStack(spacing: 5) {
                    if s.mode == .chat {
                        Image("so_chat_round_unread_dac").resizable().scaledToFit().frame(width: 13, height: 13).foregroundStyle(IslandColor.red)
                    } else {
                        IslandRing(progress: s.mode == .alert ? s.secondaryProgress : s.primaryProgress, color: ring, lineWidth: 2.5, showText: false).frame(width: 16, height: 16)
                    }
                    Text(s.mode == .chat ? "@Sếp" : s.mode == .alert ? "Sale \(s.saleText)" : s.compactValue)
                        .font(.system(size: 12, weight: .bold, design: .rounded)).monospacedDigit()
                        .foregroundStyle(s.mode == .alert ? IslandColor.red : .white)
                }
            } compactTrailing: {
                Group {
                    switch s.mode {
                    case .chat: Text("Khẩn").foregroundStyle(IslandColor.red)
                    case .alert: Image("so_danger_triangle_dac").resizable().scaledToFit().frame(width: 13, height: 13).foregroundStyle(IslandColor.red)
                    default: Text(s.deltaText.isEmpty ? IslandText.pct(s.primaryProgress) : s.deltaText).foregroundStyle(IslandColor.delta(s))
                    }
                }
                .font(.system(size: 11, weight: .bold, design: .rounded))
            } minimal: {
                if s.mode == .chat {
                    Image("so_chat_round_unread_dac").resizable().scaledToFit().frame(width: 12, height: 12).foregroundStyle(IslandColor.red)
                } else {
                    IslandRing(progress: s.mode == .alert ? s.secondaryProgress : s.primaryProgress, color: ring, lineWidth: 2.5, showText: false).frame(width: 18, height: 18)
                }
            }
            .widgetURL(URL(string: s.mode == .chat ? "megatech://tin-nhan" : "megatech://hom-nay"))
            .keylineTint(ring)
        }
    }
}

enum IslandColor {
    /// Xanh lá sáng của thẻ xanh (#8fd046).
    static let green = Color(red: 0x8f / 255, green: 0xd0 / 255, blue: 0x46 / 255)
    /// Đỏ: chỉ cho báo động (tin khẩn, cảnh báo, Sale dưới ngưỡng, số giảm).
    static let red = Color(red: 0.98, green: 0.44, blue: 0.52)
    static let lockTint = Color(red: 0x0d / 255, green: 0x4d / 255, blue: 0x27 / 255)
    /// Dải nền thẻ màn khoá như thẻ xanh trong app.
    static let lockGradient = LinearGradient(colors: [lockTint, Color(red: 0x18 / 255, green: 0x69 / 255, blue: 0x32 / 255)],
                                             startPoint: .topLeading, endPoint: .bottomTrailing)
    static func ring(_ s: MegatechActivityAttributes.ContentState) -> Color { s.isWarning || s.mode == .alert ? red : green }
    static func delta(_ s: MegatechActivityAttributes.ContentState) -> Color {
        s.deltaText.contains("↘") || s.deltaText.contains("-") || s.deltaText.contains("−") ? red : green
    }
}

enum IslandText {
    static func kicker(_ s: MegatechActivityAttributes.ContentState) -> String {
        switch s.mode {
        case .shift: "Ca đang chạy"
        case .chat: "@Sếp · Tin khẩn"
        case .alert: "Cảnh báo"
        case .revenue: "Doanh thu công ty · Hôm nay"
        }
    }
    static func pct(_ p: Double) -> String { "\(Int((min(1, max(0, p)) * 100).rounded()))%" }
}

struct IslandRing: View {
    let progress: Double
    let color: Color
    let lineWidth: CGFloat
    let showText: Bool
    var body: some View {
        ZStack {
            Circle().stroke(.white.opacity(0.16), lineWidth: lineWidth)
            Circle().trim(from: 0, to: min(1, max(0, progress)))
                .stroke(color, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
            if showText {
                Text(IslandText.pct(progress)).font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(.white)
            }
        }
    }
}

struct IslandPills: View {
    let s: MegatechActivityAttributes.ContentState
    var body: some View {
        HStack(spacing: 8) {
            pill("Chốt Sale", "so_phone_dac", s.saleText, s.isWarning ? IslandColor.red : .white)
            pill("Chốt CSKH", "so_headphones_round_sound_dac", s.cskhText, .white)
            pill("ROAS", "so_megaphone_dac", s.mktText, .white)
        }
    }
    private func pill(_ label: String, _ hinh: String, _ value: String, _ color: Color) -> some View {
        VStack(spacing: 2) {
            HStack(spacing: 3) {
                Image(hinh).resizable().scaledToFit().frame(width: 10, height: 10).foregroundStyle(IslandColor.green)
                Text(label).font(.system(size: 9.5, weight: .semibold)).foregroundStyle(.white.opacity(0.72)).lineLimit(1).minimumScaleFactor(0.8)
            }
            Text(value).font(.system(size: 12, weight: .bold, design: .rounded)).monospacedDigit().foregroundStyle(color)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 6)
        .background(.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

struct IslandLockScreen: View {
    let s: MegatechActivityAttributes.ContentState
    let scope: String
    var body: some View {
        let ring = IslandColor.ring(s)
        VStack(spacing: 10) {
            HStack(spacing: 12) {
                if s.mode == .chat {
                    Image("so_chat_round_unread_dac").resizable().scaledToFit().frame(width: 28, height: 28).foregroundStyle(IslandColor.red).frame(width: 46, height: 46)
                } else {
                    VStack(spacing: 3) {
                        IslandRing(progress: s.mode == .alert ? s.secondaryProgress : s.primaryProgress, color: ring, lineWidth: 5, showText: true)
                            .frame(width: 46, height: 46)
                            .privacySensitive()
                        if !s.primaryLabel.isEmpty {
                            Text(s.primaryLabel)
                                .font(.system(size: 9, weight: .semibold))
                                .foregroundStyle(.white.opacity(0.72))
                                .lineLimit(1)
                                .minimumScaleFactor(0.75)
                        }
                    }
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text("MEGATECH · \(scope)").font(.system(size: 10, weight: .bold)).foregroundStyle(.white.opacity(0.75))
                    Text(s.mode == .chat || s.mode == .alert ? (s.alertTitle ?? "Tin nhắn mới") : s.headlineValue)
                        .font(.system(size: 24, weight: .heavy, design: .rounded)).monospacedDigit().foregroundStyle(.white)
                        .lineLimit(1).minimumScaleFactor(0.7)
                        .privacySensitive()
                }
                Spacer(minLength: 4)
                if !s.deltaText.isEmpty && s.mode != .chat && s.mode != .alert {
                    Text(s.deltaText).font(.system(size: 12, weight: .bold, design: .rounded))
                        .lineLimit(1).fixedSize()
                        .padding(.horizontal, 10).padding(.vertical, 5)
                        .background(IslandColor.delta(s).opacity(0.24), in: Capsule())
                        .foregroundStyle(IslandColor.delta(s))
                        .privacySensitive()
                }
            }
            if s.mode == .chat || s.mode == .alert {
                Text(s.alertDetail ?? "").font(.system(size: 13)).foregroundStyle(.white.opacity(0.85))
                    .lineLimit(2).frame(maxWidth: .infinity, alignment: .leading)
                    .privacySensitive()
            } else {
                IslandPills(s: s)
                    .privacySensitive()
            }
            HStack {
                Text(IslandText.kicker(s)).font(.system(size: 9.5, weight: .bold)).foregroundStyle(ring)
                Spacer()
                Text("Cập nhật \(Fmt.hm(s.updatedAt))").font(.system(size: 9.5)).foregroundStyle(.white.opacity(0.55))
            }
        }
        .padding(14)
        .background(IslandColor.lockGradient)
    }
}
