import SwiftUI
import Charts

/// Số tiền trong các khối Tổng quan (E2.4): mặc định gọn ("15,0 tr", "1,25 tỷ"), bấm vào số để hiện đủ từng đồng.
struct OverviewMoney: View {
    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var showFull = false
    let money: Double
    var size: CGFloat = 56
    var onHero = false
    var body: some View {
        let pair = Fmt.compactMoney(money)
        VStack(alignment: .leading, spacing: 3) {
            HStack(alignment: .firstTextBaseline, spacing: pair.unit == "k" ? 1 : 4) {
                if hideMoney {
                    Text("•••").font(.system(size: size, weight: .heavy, design: .rounded))
                        .monospacedDigit().lineLimit(1).minimumScaleFactor(0.5)
                    Text("tr").font(.system(size: size == 56 ? 22 : 17, weight: .bold, design: .rounded))
                        .foregroundStyle(onHero ? Palette.heroMuted : Palette.muted)
                } else if showFull {
                    Text(Fmt.money(money)).font(.system(size: max(22, size * 0.56), weight: .heavy, design: .rounded))
                        .monospacedDigit().lineLimit(1).minimumScaleFactor(0.45)
                } else {
                    Text(pair.value).font(.system(size: size, weight: .heavy, design: .rounded))
                        .monospacedDigit().lineLimit(1).minimumScaleFactor(0.5).rolling(pair.value)
                    Text(pair.unit).font(.system(size: size == 56 ? 22 : 17, weight: .bold, design: .rounded))
                        .foregroundStyle(onHero ? Palette.heroMuted : Palette.muted)
                }
            }
            if !hideMoney && showFull {
                Text("Gọn: \(Fmt.shortMoney(money)) · chạm để thu gọn")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(onHero ? Palette.heroMuted : Palette.muted)
            }
        }
        .foregroundStyle(onHero ? Palette.heroInk : Palette.ink)
        .contentShape(.rect)
        .onTapGesture {
            guard !hideMoney else { return }
            withAnimation(.snappy(duration: 0.2)) { showFull.toggle() }
        }
        .accessibilityElement(children: .ignore).accessibilityLabel(hideMoney ? "Đã ẩn số tiền" : Fmt.money(money))
    }
}

/// Chú giải chạm được do trang chứa vẽ bên cạnh vòng.
struct OverviewStatusRing: View {
    let parts: [(String, Double, Color)]
    let center: String
    var body: some View {
        Chart(Array(parts.enumerated()), id: \.offset) { _, part in
            SectorMark(angle: .value("Số đơn", max(0, part.1)), innerRadius: .ratio(0.74), angularInset: 1.5)
                .cornerRadius(3).foregroundStyle(part.2)
        }.frame(width: 110, height: 110)
            .overlay {
                VStack {
                    Text(center).font(.system(.title3, design: .rounded, weight: .heavy)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.5)
                    Text("đơn tạo").font(.caption).foregroundStyle(Palette.muted)
                }
            }.accessibilityElement(children: .ignore).accessibilityLabel("\(center) đơn tạo")
    }
}
