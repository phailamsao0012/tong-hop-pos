import SwiftUI

// Khối dùng lại bản 23 "Thẻ xanh" (plan 2026-12-23-nut-icon-app, mục A1, A3).

/// Vệt xanh nhạt ở đầu mọi màn, đứng yên khi cuộn (đặt làm nền của màn).
struct NenTren: View {
    @Environment(\.colorScheme) private var scheme
    /// Hệ số độ đậm hoạ tiết (1 = HoaTietNen.dam). Đầu trang con dùng thấp hơn để nét khắc không gạch tiêu đề của thanh máy.
    var hoaTiet: Double = 1
    var body: some View {
        // Vệt nằm trong overlay để không làm khung lớn ra (dùng được làm nền của đầu màn thấp).
        Palette.mtBackground
            .overlay(alignment: .top) { Self.vet }
            .overlay { HoaTietNen().opacity(hoaTiet) }
            .clipped()
            .ignoresSafeArea().accessibilityHidden(true)
    }
    /// Vệt xanh đầu trang (sáng 340 pt, tối 260 pt).
    static var vet: some View { VetXanh() }
    /// Màu nền trang tại toạ độ y trên màn (khớp VetXanh và mtBackground), cho quầng chữ.
    static func mauTai(_ y: CGFloat, toi: Bool) -> Color {
        let moc: [(CGFloat, UInt32)] = toi
            ? [(0, 0x123321), (260, 0x08120F)]
            : [(0, 0xCFEEB0), (110, 0xE4F5D3), (210, 0xEEF6EC), (340, 0xF2F6F3)]
        func rgb(_ h: UInt32) -> (Double, Double, Double) { (Double(h >> 16 & 0xFF) / 255, Double(h >> 8 & 0xFF) / 255, Double(h & 0xFF) / 255) }
        guard let cuoi = moc.last else { return Palette.mtBackground }
        if y >= cuoi.0 { let c = rgb(cuoi.1); return Color(red: c.0, green: c.1, blue: c.2) }
        let yy = max(0, y)
        for k in 1..<moc.count where yy <= moc[k].0 {
            let (y0, h0) = moc[k - 1], (y1, h1) = moc[k]
            let t = Double((yy - y0) / (y1 - y0)), a = rgb(h0), b = rgb(h1)
            return Color(red: a.0 + (b.0 - a.0) * t, green: a.1 + (b.1 - a.1) * t, blue: a.2 + (b.2 - a.2) * t)
        }
        return Palette.mtBackground
    }
}
private struct VetXanh: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        if scheme == .dark {
            LinearGradient(stops: [.init(color: Color(hex: 0x123321), location: 0), .init(color: Palette.mtBackground, location: 1)],
                           startPoint: .top, endPoint: .bottom).frame(height: 260)
        } else {
            LinearGradient(stops: [.init(color: Color(hex: 0xCFEEB0), location: 0), .init(color: Color(hex: 0xE4F5D3), location: 110 / 340),
                               .init(color: Color(hex: 0xEEF6EC), location: 210 / 340), .init(color: Palette.mtBackground, location: 1)],
                           startPoint: .top, endPoint: .bottom).frame(height: 340)
        }
    }
}

/// Nền thẻ xanh: dải xanh 110°, vệt tròn xanh lá ở góc trên phải, hình ruộng của logo trắng 15%, bo 24, bóng xanh.
struct TheXanhNen: ViewModifier {
    var pad: CGFloat = 17
    /// Trong List (ô bị cắt mép) thì bỏ bóng, tránh vệt sáng hình chữ nhật.
    var bong = true
    /// Bản 29 (A4, A5): nhịp "số vừa về" của thẻ sống; nil = thẻ tĩnh, nền y như bản 28. Mỗi lần nhịp đổi: một vệt sáng quét qua
    /// nền (bị cắt theo góc bo, không cắt bóng) và nền (iOS 18 trở lên) chuyển nhẹ khoảng 6 giây rồi đứng yên. Không lặp.
    var nhip: Int? = nil
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var reduce
    /// Dáng nghỉ của lưới màu (A5): mỗi lần nhịp đổi thì trôi sang dáng kia rồi nằm lại đó.
    @State private var lech = false
    func body(content: Content) -> some View {
        content
            .padding(pad)
            .frame(maxWidth: .infinity, alignment: .leading)
            .foregroundStyle(.white)
            .environment(\.colorScheme, .dark)
            .background { if let nhip { nen.vetSangMotLuot(nhip) } else { nen } }
            .clipShape(.rect(cornerRadius: MT.rHero, style: .continuous))
            .shadow(color: Color(hex: 0x186932).opacity(scheme == .dark || !bong ? 0.0 : 0.30), radius: 14, y: 9)
            .onChange(of: nhip) { _, _ in
                // Giảm chuyển động: nền không bao giờ chuyển.
                guard !reduce else { return }
                withAnimation(.easeInOut(duration: 6)) { lech.toggle() }
            }
    }
    private var nen: some View {
        GeometryReader { g in
            ZStack(alignment: .topTrailing) {
                // Bản 29 (A5): thẻ sống trên iOS 18 trở lên dùng lưới màu dựng từ đúng dải dưới đây (lúc nghỉ gần trùng dải này).
                // iOS 17 và thẻ tĩnh giữ nguyên dải của bản 28.
                if #available(iOS 18.0, *), nhip != nil {
                    NenLuoiXanh(t: lech ? 1 : 0, tyLe: g.size.width > 0 ? Double(g.size.height / g.size.width) : 0.5)
                } else {
                LinearGradient(stops: [.init(color: Color(hex: 0x0D4D27), location: 0), .init(color: Color(hex: 0x186932), location: 0.48), .init(color: Color(hex: 0x26803B), location: 1)],
                               startPoint: UnitPoint(x: 0, y: 0.68), endPoint: UnitPoint(x: 1, y: 0.32))
                }
                RadialGradient(colors: [Color(hex: 0x96D642).opacity(scheme == .dark ? 0.25 : 0.55), .clear], center: .topTrailing, startRadius: 0, endRadius: g.size.width * 0.62)
                // Bản 26: hoạ tiết chỉ nằm ở nền trang, ô xanh chỉ còn dải xanh và vệt sáng góc.
            }
        }.accessibilityIgnoresInvertColors().allowsHitTesting(false)
    }
}
/// Bản 25: hoạ tiết khắc chìm của nền (kiểu Vân ruộng). Neo mép trên, co theo bề ngang 440 pt,
/// để nền trang, đầu màn và dải che vùng giờ khớp nhau. Đổi kiểu sau này: đổi `lat` và ảnh NenKhac.
struct HoaTietNen: View {
    /// true: ảnh nhỏ lát đều. false: ảnh phủ cả màn (vân ruộng).
    static let lat = false
    static let dam = 0.68
    @Environment(\.colorSchemeContrast) private var tuongPhan
    var body: some View {
        if tuongPhan != .increased {
            Group {
                if Self.lat {
                    Image(decorative: "NenKhac").resizable(resizingMode: .tile)
                } else {
                    GeometryReader { g in
                        let k = max(1, g.size.width / 440)
                        Image(decorative: "NenKhac").resizable()
                            .frame(width: 440 * k, height: 956 * k)
                            .frame(width: g.size.width, height: g.size.height, alignment: .top)
                    }
                }
            }
            .opacity(Self.dam).allowsHitTesting(false).accessibilityHidden(true)
        }
    }
}
/// Hoạ tiết nền cho khung không nằm sát mép trên màn (thân phòng chat, thanh ghim): lùi lên đúng bằng khoảng cách tới mép trên,
/// để nét khớp với đầu màn và vùng giờ.
struct HoaTietNenNeo: View {
    var body: some View {
        GeometryReader { g in
            let y = max(0, g.frame(in: .global).minY)
            HoaTietNen()
                .frame(width: g.size.width, height: g.size.height + y)
                .offset(y: -y)
        }
        .clipped().allowsHitTesting(false).accessibilityHidden(true)
    }
}
/// true khi đang ở trong thẻ hay phiếu nền trơn: chữ không cần quầng. Thẻ (cardSurface) bật, khung trang (brandNav, childChrome, TabPage) tắt lại.
private struct TrongTheKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues { var trongThe: Bool { get { self[TrongTheKey.self] } set { self[TrongTheKey.self] = newValue } } }
/// Chữ nằm thẳng trên nền khắc: quầng màu nền để nét khắc không cắt ngang chữ.
struct ChuTrenNen: ViewModifier {
    /// nil: lấy đúng màu nền khắc tại chỗ chữ đang đứng (vệt xanh đầu màn nhạt dần xuống mtBackground, xem NenTren.mauTai).
    var mau: Color? = nil
    @Environment(\.colorSchemeContrast) private var tuongPhan
    @Environment(\.colorScheme) private var scheme
    @Environment(\.trongThe) private var trongThe
    @ViewBuilder func body(content: Content) -> some View {
        // Bản 25: quầng đặc tô đúng màu nền rồi cắt theo hình chữ nở 2,5 pt (8 bản sao lệch quanh nét), làm mềm 1,2 pt.
        // Cách cũ (.brightness(1) rồi nhân màu) vượt mức trắng: viền trắng ở màn sáng, hào quang xanh ở màn tối.
        // Tăng tương phản thì hoạ tiết đã ẩn (HoaTietNen), nên không cần quầng.
        if tuongPhan == .increased || trongThe {
            content
        } else {
            content.background {
                GeometryReader { g in
                    // Nền trang đứng yên, vệt neo mép trên màn: màu tại toạ độ màn của chữ (đổi theo khi cuộn).
                    (mau ?? NenTren.mauTai(g.frame(in: .global).midY, toi: scheme == .dark))
                        .padding(-6)
                        .mask {
                            ZStack {
                                ForEach(0..<8, id: \.self) { i in
                                    let a = Double(i) * .pi / 4
                                    content.offset(x: 2.5 * cos(a), y: 2.5 * sin(a))
                                }
                            }
                            // Không thêm .padding ở đây: mask đã nhận đúng khung w × h của chữ, phần lệch 2,5 pt và làm mềm tràn ra ngoài không bị cắt.
                            .blur(radius: 1.2)
                        }
                }
                .allowsHitTesting(false).accessibilityHidden(true)
            }
        }
    }
}
extension View {
    /// Quầng màu nền cho chữ nằm thẳng trên nền khắc (bản 25).
    func chuTrenNen(_ mau: Color? = nil) -> some View { modifier(ChuTrenNen(mau: mau)) }
    /// Quầng theo vệt xanh đầu trang (sáng 0xDCF1C5, tối 0x102C1D), cho tiêu đề đầu màn.
    func chuTrenVet() -> some View { modifier(ChuTrenNen()) }  // Bản 25: màu tự lấy theo vệt tại chỗ chữ
}
extension View {
    /// Nền thẻ xanh (bo 24, lề 17). Chân thẻ dùng TheXanhChan đặt cuối cùng trong VStack với lề âm.
    /// Bản 29: truyền `nhip` (tăng mỗi lần thẻ nhận số mới) thì thẻ thành thẻ sống, xem TheXanhNen.nhip. Không truyền: y như bản 28.
    func theXanh(pad: CGFloat = 17, bong: Bool = true, nhip: Int? = nil) -> some View { modifier(TheXanhNen(pad: pad, bong: bong, nhip: nhip)) }
}

/// Nhãn 14 kèm con mắt (che số tiền bằng khoá thp_hide_money).
struct TheXanhNhan: View {
    let text: String
    var eye = true
    @AppStorage("thp_hide_money") private var hide = false
    var body: some View {
        HStack(spacing: 6) {
            Text(text).coChu(14, .medium).foregroundStyle(.white.opacity(0.86)).lineLimit(1)
            if eye {
                Button { hide.toggle() } label: {
                    Ico(hide ? "eye.slash" : "eye", kieu: .net).coChu(15).foregroundStyle(.white.opacity(0.86))
                        .frame(width: 44, height: 32).contentShape(.rect)
                }.buttonStyle(.bam).padding(.leading, -12).padding(.vertical, -6)
                    .accessibilityLabel(hide ? "Hiện số tiền" : "Ẩn số tiền")
            }
        }
    }
}

/// Số lớn của thẻ xanh: 46 đậm, co còn 60% khi dài.
struct TheXanhSo: View {
    let value: String
    var money = true
    var size: CGFloat = 46
    /// Bản 29 (A1): số gốc, khoá bộ lọc và hàm Fmt tạo chuỗi. Có đủ `so` và `dang` thì số chạy lên (từ 0 lần đầu và khi đổi `khoa`,
    /// từ số cũ khi cùng `khoa`); thiếu thì vẽ `value` như cũ. `value` vẫn là chuỗi cuối (VoiceOver đọc chuỗi này).
    var so: Double? = nil
    var khoa: String = ""
    var dang: ((Double) -> String)? = nil
    @AppStorage("thp_hide_money") private var hide = false
    @ScaledMetric(relativeTo: .largeTitle) private var scale: CGFloat = 1
    @Environment(\.accessibilityReduceMotion) private var reduce
    @Environment(\.redactionReasons) private var redaction
    var body: some View {
        let an = money && hide
        // Đang ẩn tiền thì số chạy cũng chỉ là chấm: đổi hàm tạo chuỗi chứ không dựng lại, nên mở mắt ra số không chạy lại từ 0.
        let cham: (Double) -> String = { _ in "•••••" }
        Group {
            if let so, let dang {
                SoChayThe(so: so, khoa: khoa, dang: an ? cham : dang)
                    .accessibilityLabel(an ? "•••••" : value)
            } else {
                Text(an ? "•••••" : value)
            }
        }
            .font(.system(size: size * min(scale, 1.3), weight: .bold, design: .rounded)).monospacedDigit()
            .foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.6)
            .contentTransition(.numericText())
            // Bản 29 (A6): bấm nút mắt thì số nhoè thành chấm trong 0,2 giây, không nhảy. Đang là khung xám thì như cũ.
            .animation(reduce || redaction.contains(.placeholder) ? nil : .easeOut(duration: 0.2), value: an)
    }
}

/// Dòng so sánh: viên trắng 18% cao 25 kèm chữ 13,5.
struct TheXanhSoSanh: View {
    let delta: String
    var note: String? = nil
    var good: Bool? = nil
    @AppStorage("thp_hide_money") private var hide = false
    private var chieu: Int { chieuChenh(delta) }
    private var down: Bool { chieu < 0 }
    var body: some View {
        HStack(spacing: 10) {
            HStack(spacing: 4) {
                if chieu != 0 { Ico(down ? "arrow.down.right" : "arrow.up.right", kieu: .net).coChu(12, .bold) }
                Text(hide ? "•••" : delta).coChu(13.5, .bold).monospacedDigit()
            }
            .padding(.horizontal, 10).frame(height: 25)
            .background(.white.opacity(0.18), in: .capsule)
            .lanSo(hide ? "•••" : delta)
            if let note { Text(note).coChu(13.5).foregroundStyle(.white.opacity(0.86)).lineLimit(1).minimumScaleFactor(0.8) }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(chieu == 0 ? "không đổi" : down ? "giảm" : "tăng") \(hide ? "ẩn" : delta.trimmingCharacters(in: CharacterSet(charactersIn: "+-−")))\(note.map { ", " + $0 } ?? "")")
    }
}

/// Nhãn nhỏ trên góc sáng của thẻ xanh (ví dụ "Thân thiết").
struct TheXanhTag: View {
    let text: String
    var body: some View {
        Text(text).coChu(12.5, .semibold).foregroundStyle(.white)
            .padding(.horizontal, 10).padding(.vertical, 5)
            .background(Palette.nhanThe, in: .capsule)
    }
}

/// Một ô ở chân thẻ xanh.
struct TheXanhO: Identifiable {
    let id = UUID()
    let icon: String
    let text: String
    var action: (() -> Void)? = nil
    var route: Route? = nil
    var label: String? = nil
}

/// Chân thẻ: dải cao 47, nền xanh rất đậm 30%, hai ô bằng nhau có vạch ngăn. Đặt cuối thẻ, lề -17 để tràn mép.
struct TheXanhChan: View {
    let items: [TheXanhO]
    var pad: CGFloat = 17
    var body: some View {
        HStack(spacing: 0) {
            // Bản 29 (A2): ô theo vị trí (id của TheXanhO là UUID mới mỗi lượt vẽ, ô bị dựng lại nên chữ không lăn được).
            ForEach(Array(items.enumerated()), id: \.offset) { i, o in
                if i > 0 { Rectangle().fill(.white.opacity(0.22)).frame(width: 1, height: 22) }
                o_(o)
            }
        }
        .frame(height: 47)
        .background(Color(hex: 0x042813).opacity(0.30))
        .padding(.horizontal, -pad).padding(.bottom, -pad)
    }
    @ViewBuilder private func o_(_ o: TheXanhO) -> some View {
        let nhan = HStack(spacing: 8) {
            Ico(o.icon, kieu: .net).coChu(17)
            Text(o.text).coChu(15, .semibold).lineLimit(1).minimumScaleFactor(0.75)
        }.foregroundStyle(.white).frame(maxWidth: .infinity, minHeight: 47).contentShape(.rect).lanSo(o.text)
        if let r = o.route {
            NavigationLink(value: r) { nhan }.buttonStyle(.bam).accessibilityLabel(o.label ?? o.text)
        } else if let a = o.action {
            Button(action: a) { nhan }.buttonStyle(.bam).accessibilityLabel(o.label ?? o.text)
        } else {
            nhan.accessibilityElement(children: .combine)
        }
    }
}

/// Cụm hình ở góc phải thẻ xanh (ví dụ các bot sẽ gửi lượt kế tiếp).
struct TheXanhCumHinh: View {
    let icons: [String]
    var body: some View {
        HStack(spacing: -12) {
            ForEach(Array(icons.prefix(4).enumerated()), id: \.offset) { _, i in
                Ico(i, kieu: .haiMau).coChu(22).frame(width: 48, height: 48)
                    .background(.white, in: .rect(cornerRadius: 15, style: .continuous))
                    .overlay { RoundedRectangle(cornerRadius: 15, style: .continuous).strokeBorder(Color(hex: 0x186932), lineWidth: 2) }
                    .environment(\.colorScheme, .light)
            }
        }.accessibilityHidden(true)
    }
}

/// Đường nhỏ ở góc thẻ xanh: hôm nay nét liền, hôm qua nét đứt. Thiếu số thì không vẽ.
struct TheXanhDuong: View {
    let nay: [Double]
    var qua: [Double] = []
    /// Bản 29 (A3): tiến độ vẽ 0...1. Lần đầu có số thì nét chạy từ trái sang phải trong 0,7 giây, chấm cuối hiện sau cùng.
    /// Quay lại từ trang con (onAppear gọi lại) không vẽ lại. Giảm chuyển động: vẽ đủ ngay.
    @State private var tien: Double = 0
    @Environment(\.accessibilityReduceMotion) private var reduce
    var body: some View {
        let all = nay + qua
        if nay.count >= 2, let hi = all.max(), hi > 0 {
            TheXanhDuongVe(nay: nay, qua: qua, hi: hi, tien: reduce ? 1 : tien)
                .accessibilityHidden(true)
                .onAppear {
                    guard tien < 1 else { return }
                    if reduce { tien = 1 } else { withAnimation(.easeInOut(duration: 0.7)) { tien = 1 } }
                }
        }
    }
}
/// Phần vẽ của TheXanhDuong. `tien` 0...1: 85% đầu hai nét chạy từ trái sang phải, 15% cuối chấm cuối hiện ra.
/// tien = 1 vẽ đúng như bản 28.
private struct TheXanhDuongVe: View, Animatable {
    let nay: [Double]
    let qua: [Double]
    let hi: Double
    var tien: Double
    var animatableData: Double {
        get { tien }
        set { tien = newValue }
    }
    var body: some View {
        let net = CGFloat(min(1, max(0, tien / 0.85)))
        let cham = min(1, max(0, (tien - 0.85) / 0.15))
        Canvas { ctx, size in
            func path(_ v: [Double], n: Int) -> Path {
                var p = Path()
                for (i, x) in v.enumerated() {
                    let pt = CGPoint(x: 7 + (size.width - 14) * CGFloat(i) / CGFloat(max(1, n - 1)), y: 7 + (size.height - 14) * (1 - CGFloat(x / hi)))
                    if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
                }
                return net < 1 ? p.trimmedPath(from: 0, to: net) : p
            }
            let n = max(nay.count, qua.count)
            if net > 0 {
                if qua.count >= 2 { ctx.stroke(path(qua, n: n), with: .color(.white.opacity(0.45)), style: StrokeStyle(lineWidth: 1.5, lineCap: .round, dash: [3, 4])) }
                ctx.stroke(path(nay, n: n), with: .color(.white), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
            }
            if cham > 0, let last = nay.last {
                let pt = CGPoint(x: 7 + (size.width - 14) * CGFloat(nay.count - 1) / CGFloat(max(1, n - 1)), y: 7 + (size.height - 14) * (1 - CGFloat(last / hi)))
                // Chấm lớn dần từ 40% lên đủ cỡ (bán kính 5) và rõ dần.
                let r = 5 * CGFloat(0.4 + 0.6 * cham)
                let o = CGRect(x: pt.x - r, y: pt.y - r, width: r * 2, height: r * 2)
                ctx.opacity = cham
                ctx.fill(Path(ellipseIn: o), with: .color(Color(hex: 0xC8F08F)))
                ctx.stroke(Path(ellipseIn: o), with: .color(.white), lineWidth: 2)
            }
        }
    }
}

/// Ô chứa hình: bo 31% cạnh, hình hai màu chiếm 62%. Cỡ 40, 44, 50, 66. bao = ô báo động đỏ.
struct OHinh: View {
    let icon: String
    var size: CGFloat = 44
    var bao = false
    init(_ icon: String, size: CGFloat = 44, bao: Bool = false) { self.icon = icon; self.size = size; self.bao = bao }
    var body: some View {
        Ico(icon, kieu: .haiMau, size: size * 0.62)
            .soMau(bao ? Palette.baoA : Palette.hinhA, bao ? Palette.baoB : Palette.hinhB)
            // Hình chưa có trong bộ Solar (vd. faceid) thì vẽ bằng SF cùng màu, cùng cỡ.
            .font(.system(size: size * 0.46, weight: .semibold))
            .foregroundStyle(bao ? Palette.baoA : Palette.hinhA)
            .frame(width: size, height: size)
            .background(bao ? Palette.oBao : Palette.oHinh, in: .rect(cornerRadius: size * 0.31, style: .continuous))
            .accessibilityHidden(true)
    }
}

/// Một ô của lưới chức năng: hình 50 bo 17, chữ 12,5 tối đa hai dòng.
struct OChucNang: View {
    let title: String
    let icon: String
    var badge: Int = 0
    @Environment(\.nutDangAn) private var an
    @Environment(\.accessibilityReduceMotion) private var reduce
    var body: some View {
        VStack(spacing: 7) {
            Ico(icon, kieu: .haiMau, size: 31)
                .frame(width: 50, height: 50)
                .background(an ? Palette.phuAn : Palette.oHinh, in: .rect(cornerRadius: 18, style: .continuous))
                .overlay(alignment: .topTrailing) {
                    if badge > 0 {
                        Text("\(badge)").font(.caption2.weight(.bold)).monospacedDigit().foregroundStyle(.white)
                            .padding(.horizontal, 5).padding(.vertical, 1.5).background(Palette.badge, in: .capsule).offset(x: 6, y: -4)
                    }
                }
                .scaleEffect(an && !reduce ? 0.94 : 1)
                .animation(reduce ? nil : an ? .easeOut(duration: 0.12) : .spring(duration: 0.35, bounce: 0.4), value: an)
            Text(title).coChu(12.5, .medium).foregroundStyle(Palette.ink)
                .multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.85).fixedSize(horizontal: false, vertical: true)
        }.frame(maxWidth: .infinity, alignment: .top).contentShape(.rect)
            .accessibilityElement(children: .ignore).accessibilityLabel(title)
    }
}

/// Thẻ bộ phận: hai cột, cao 112: tên, số 25 đậm, chênh lệch; hình 72 cắt ở góc dưới phải.
struct TheBoPhan: View {
    let title: String
    let value: String
    var delta: String? = nil
    var deltaGood: Bool? = nil
    let icon: String
    var money = true
    var bao = false
    /// Dòng phụ dưới số lớn ("8 đơn chốt", "26 tr chuyển đi"); nil thì bỏ dòng. phuMoney: dòng phụ là tiền (ẩn khi ẩn số).
    var phu: String? = nil
    var phuMoney = false
    @AppStorage("thp_hide_money") private var hide = false
    @Environment(\.redactionReasons) private var redaction
    private var down: Bool { delta.map { chieuChenh($0) < 0 } ?? false }
    private var phang: Bool { delta.map { chieuChenh($0) == 0 } ?? true }
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).coChu(14, .medium).foregroundStyle(Palette.muted).lineLimit(1)
            Text(money && hide ? "•••••" : value).coChu(25, .bold, design: .rounded).monospacedDigit()
                .foregroundStyle(bao ? Palette.baoA : Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
                .lanSo(money && hide ? "•••••" : value)
            if let phu { Text(phuMoney && hide ? "•••" : phu).coChu(13.5, .medium).monospacedDigit().foregroundStyle(Palette.muted).lineLimit(1).minimumScaleFactor(0.8)
                .lanSo(phuMoney && hide ? "•••" : phu) }
            if let delta, !(money && hide) {
                Text(delta).coChu(13.5, .bold).monospacedDigit()
                    .foregroundStyle(phang ? Palette.muted : (deltaGood ?? !down) ? Palette.accent : Palette.baoA)
            }
            Spacer(minLength: 0)
        }
        .padding(14).frame(maxWidth: .infinity, minHeight: 112, alignment: .topLeading)
        .background(alignment: .bottomTrailing) {
            // Lúc tải (khung xám) ẩn hình góc: hình bị che thành mảng xanh vuông.
            if !redaction.contains(.placeholder) {
                Ico(icon, kieu: .haiMau, size: 72).offset(x: 14, y: 14).opacity(0.95).accessibilityHidden(true)
            }
        }
        .clipShape(.rect(cornerRadius: MT.rCard, style: .continuous))
        .background(Palette.mtSurfaceCard, in: .rect(cornerRadius: MT.rCard, style: .continuous))
        .modifier(BongNhe())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([title, money && hide ? "ẩn số" : value, phu.map { phuMoney && hide ? "ẩn" : $0 }, delta.map { "so với kỳ trước \($0)" }].compactMap { $0 }.joined(separator: ", "))
    }
}

/// Dòng số: hình 40, tên và dòng phụ, số thẳng cột bên phải (chữ số đều nhau), chênh lệch dưới số.
struct DongSo: View {
    var icon: String? = nil
    var bao = false
    let title: String
    var sub: String? = nil
    var value: String? = nil
    var delta: String? = nil
    var deltaGood: Bool? = nil
    var chevron = false
    private var down: Bool { delta.map { chieuChenh($0) < 0 } ?? false }
    private var phang: Bool { delta.map { chieuChenh($0) == 0 } ?? true }
    var body: some View {
        HStack(spacing: 12) {
            if let icon { OHinh(icon, size: 40, bao: bao) }
            VStack(alignment: .leading, spacing: 2) {
                Text(title).coChu(16, .semibold).foregroundStyle(Palette.ink).lineLimit(2)
                if let sub { Text(sub).coChu(13.5).foregroundStyle(Palette.muted).lineLimit(2) }
            }
            Spacer(minLength: 8)
            if value != nil || delta != nil {
                VStack(alignment: .trailing, spacing: 2) {
                    if let value { Text(value).coChu(16, .semibold).monospacedDigit().foregroundStyle(Palette.ink) }
                    if let delta { Text(delta).coChu(13.5, .semibold).monospacedDigit().foregroundStyle(phang ? Palette.muted : (deltaGood ?? !down) ? Palette.accent : Palette.baoA) }
                }
            }
            if chevron { Image(systemName: "chevron.right").coChu(13, .semibold).foregroundStyle(Palette.muted).accessibilityHidden(true) }
        }
        .padding(.vertical, 8).frame(minHeight: 56)
        .accessibilityElement(children: .combine)
    }
}

/// Tên mục giữa các thẻ ("4 bộ phận", "Cần chú ý" + "Tất cả").
struct TenMuc: View {
    let title: String
    var trailing: String? = nil
    var route: Route? = nil
    var action: (() -> Void)? = nil
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).coChu(15, .semibold).foregroundStyle(Palette.muted).chuTrenNen().accessibilityAddTraits(.isHeader)
            Spacer(minLength: 8)
            if let trailing {
                Group {
                    if let route { NavigationLink(value: route) { tLabel(trailing) } }
                    else if let action { Button(action: action) { tLabel(trailing) } }
                    else { Text(trailing).coChu(15, .semibold).foregroundStyle(Palette.muted).chuTrenNen() }
                }.buttonStyle(.bam)
            }
        }.padding(.horizontal, 4).padding(.top, 6)
    }
    private func tLabel(_ t: String) -> some View {
        Text(t).coChu(15, .semibold).foregroundStyle(Palette.accent).chuTrenNen()
            .frame(minWidth: 44, minHeight: 44, alignment: .trailing).contentShape(.rect)
    }
}

/// Một ô số ở chân thẻ xanh: tên nhỏ trên, số đậm dưới; bao = dưới ngưỡng (viên oBao chữ baoA); route = bấm mở trang tính ra số.
struct ChiSoChan: Identifiable {
    let id = UUID()
    let label: String
    let value: String
    var bao = false
    var route: Route? = nil
    /// Nhiều số nối bằng " / ", mỗi số tự mang cờ dưới ngưỡng (ví dụ Hoàn / Huỷ: chỉ số vượt ngưỡng nằm trong viên đỏ).
    var phan: [(so: String, bao: Bool)]? = nil
}
/// Dải chỉ số ở chân thẻ xanh (2–3 ô), mọi chữ trắng.
struct TheXanhChanSo: View {
    let items: [ChiSoChan]
    var pad: CGFloat = 17
    @Environment(\.thinking) private var thinking
    var body: some View {
        HStack(spacing: 0) {
            // Bản 29 (A2): ô theo vị trí (id của ChiSoChan là UUID mới mỗi lượt vẽ, ô bị dựng lại nên số không lăn được).
            ForEach(Array(items.enumerated()), id: \.offset) { i, st in
                if i > 0 { Rectangle().fill(.white.opacity(0.22)).frame(width: 1, height: 30) }
                if let r = st.route {
                    DonLink(value: r) { o(st) }.buttonStyle(.bam)
                } else { o(st) }
            }
        }
        .frame(minHeight: 58)
        .background(Color(hex: 0x042813).opacity(0.30))
        .padding(.horizontal, -pad).padding(.bottom, -pad)
    }
    private func o(_ st: ChiSoChan) -> some View {
        VStack(spacing: 2) {
            Text(st.label).coChu(12).foregroundStyle(.white.opacity(0.86)).lineLimit(1).minimumScaleFactor(0.75)
            Group {
                if let phan = st.phan {
                    HStack(spacing: 3) {
                        ForEach(Array(phan.enumerated()), id: \.offset) { i, p in
                            if i > 0 { Text("/").foregroundStyle(.white) }
                            so(p.so, bao: p.bao)
                        }
                    }
                } else {
                    so(st.value, bao: st.bao)
                }
            }
            .coChu(15, .bold, design: .rounded).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
            .loadingPlaceholder(thinking)
        }
        .frame(maxWidth: .infinity, minHeight: 58).padding(.horizontal, 4).contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
    @ViewBuilder private func so(_ v: String, bao: Bool) -> some View {
        if bao {
            Text(v).foregroundStyle(Palette.baoA).padding(.horizontal, 7).padding(.vertical, 1)
                .background(Palette.oBao, in: .capsule).environment(\.colorScheme, .light)
                .accessibilityLabel("\(v), vượt ngưỡng")
                .lanSo(v)
        } else {
            Text(v).foregroundStyle(.white).lanSo(v)
        }
    }
}

/// Khung chờ của thẻ xanh khi trang chưa có số lần đầu: giữ chỗ để thanh kỳ, bộ lọc không nhảy lên rồi tụt xuống.
struct TheXanhCho: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            RoundedRectangle(cornerRadius: 6).fill(.white.opacity(0.22)).frame(width: 130, height: 14)
            RoundedRectangle(cornerRadius: 6).fill(.white.opacity(0.16)).frame(width: 200, height: 12)
            RoundedRectangle(cornerRadius: 10).fill(.white.opacity(0.22)).frame(width: 180, height: 40).padding(.top, 6)
            Spacer(minLength: 0).frame(height: 70)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .theXanh()
        .accessibilityLabel("Đang tải số")
    }
}

// MARK: Bản 29: thẻ xanh sống (plan docs/plans/2026-12-27-app-wow, nhánh A)

/// A2, A6. Số đổi thì lăn (`.rolling`); bấm nút mắt (thp_hide_money) thì số nhoè thành chấm trong 0,2 giây.
/// Đang là khung xám thì đứng yên. Lúc khung xám đổi thành số thật cũng không lăn (đổi `id`), để chữ giữ chỗ "000 tr" không lăn ra mặt.
private struct LanSo: ViewModifier {
    let key: String
    @AppStorage("thp_hide_money") private var hide = false
    @Environment(\.redactionReasons) private var redaction
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        let khung = redaction.contains(.placeholder)
        return content
            // Nhịp nút mắt đặt sát chữ nên thắng nhịp lăn 0,45 giây khi cả hai cùng đổi trong một lượt vẽ.
            .animation(reduce || khung ? nil : .easeOut(duration: 0.2), value: hide)
            .rolling(khung ? "" : key)
            .id(khung)
    }
}
private extension View {
    func lanSo(_ key: String) -> some View { modifier(LanSo(key: key)) }
}

/// Chữ số đổi dần theo từng khung hình trong lúc số chạy (như SoDangChay của WowKit, vốn là private ở tệp đó).
private struct SoTheDangChay: View, Animatable {
    var x: Double
    let dang: (Double) -> String
    var animatableData: Double {
        get { x }
        set { x = newValue }
    }
    var body: some View { Text(dang(x)) }
}

/// A1. Số lớn của thẻ xanh chạy lên. Cùng cách với `SoChay` (WowKit): lần đầu chạy từ 0, đổi `khoa` chạy lại từ 0,
/// cùng khoá thì chạy từ số đang hiện sang số mới; Giảm chuyển động thì hiện thẳng số cuối.
/// Khác `SoChay` một chỗ: `onAppear` chỉ chạy số lần đầu. `SoChay` chạy lại từ 0 ở mọi lượt `onAppear`, mà lùi từ trang con về
/// trang gốc là `onAppear` gọi lại, nên thẻ xanh (cửa vào nhiều trang) sẽ chạy số mỗi lần lùi về.
private struct SoChayThe: View {
    let so: Double
    var khoa: String = ""
    let dang: (Double) -> String
    @State private var hien: Double = 0
    @State private var daChay = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    var body: some View {
        SoTheDangChay(x: reduce ? so : hien, dang: dang)
            .onAppear { if !daChay { chay(tuDau: true) } }
            .onChange(of: so) { _, _ in chay(tuDau: false) }
            .onChange(of: khoa) { _, _ in chay(tuDau: true) }
    }
    private func chay(tuDau: Bool) {
        daChay = true
        guard !reduce else { hien = so; return }
        if tuDau {
            hien = 0
            withAnimation(Nhip.soLanDau) { hien = so }
        } else {
            withAnimation(Nhip.so) { hien = so }
        }
    }
}

/// A5. Dải màu của thẻ xanh bản 28 (xem TheXanhNen.nen) tính bằng số, để lưới màu iOS 18 dựng đúng dải đó:
/// ba mốc 0x0D4D27 (tại 0), 0x186932 (tại 0,48), 0x26803B (tại 1); dải chạy từ (0; 0,68) tới (1; 0,32) của khung thẻ.
/// Đổi dải ở TheXanhNen.nen thì đổi cả ở đây.
private enum DaiXanh {
    static let mocGiua = 0.48
    static let yDau = 0.68
    static let yCuoi = 0.32
    /// Vị trí trên dải (0 = mốc đầu, 1 = mốc cuối, chưa chặn) của điểm (u, v) trong khung thẻ; r2 = (cao / rộng)².
    static func viTri(_ u: Double, _ v: Double, r2: Double) -> Double {
        let dy = yCuoi - yDau
        return (u + (v - yDau) * dy * r2) / (1 + dy * dy * r2)
    }
    /// Hoành độ (phần của bề rộng) của mốc giữa trên hàng v. Lúc nghỉ, cột giữa của lưới nằm trên đường này.
    static func xGiua(_ v: Double, r2: Double) -> Double {
        let dy = yCuoi - yDau
        return min(0.8, max(0.2, mocGiua * (1 + dy * dy * r2) - (v - yDau) * dy * r2))
    }
    /// Màu của dải tại vị trí t: nội suy thẳng giữa ba mốc, như LinearGradient.
    static func mau(_ t: Double) -> Color {
        let x = min(1, max(0, t))
        let nuaDau = x <= mocGiua
        let a: UInt32 = nuaDau ? 0x0D4D27 : 0x186932
        let b: UInt32 = nuaDau ? 0x186932 : 0x26803B
        let k = nuaDau ? x / mocGiua : (x - mocGiua) / (1 - mocGiua)
        func kenh(_ dich: UInt32) -> Double {
            let ka = Double((a >> dich) & 0xFF), kb = Double((b >> dich) & 0xFF)
            return (ka + (kb - ka) * k) / 255
        }
        return Color(red: kenh(16), green: kenh(8), blue: kenh(0))
    }
    /// Lưới 3×3 (theo hàng, từ trên xuống): 9 điểm và 9 màu. `lech` = 0 là dáng nghỉ, gần trùng dải bản 28.
    /// `lech` khác 0: ba điểm cột giữa và hai điểm giữa mép trái, phải trượt đi; bốn góc đứng yên, màu giữ nguyên.
    static func luoi(tyLe: Double, lech: Double) -> (diem: [SIMD2<Float>], mau: [Color]) {
        let r2 = tyLe * tyLe
        let hang: [Double] = [0, 0.5, 1]
        // Độ lệch của từng điểm khi lech = 1, tính theo phần của bề rộng (x) và bề cao (y) thẻ.
        let xCotGiua: [Double] = [0.14, -0.16, 0.12]
        let yCotGiua: [Double] = [0, 0.10, 0]
        let yMep: [Double] = [0, 0.08, 0]
        var diem: [SIMD2<Float>] = []
        var mauLuoi: [Color] = []
        for i in 0..<3 {
            let v = hang[i]
            let xg = xGiua(v, r2: r2)
            diem.append(SIMD2<Float>(0, Float(v + yMep[i] * lech)))
            diem.append(SIMD2<Float>(Float(xg + xCotGiua[i] * lech), Float(v + yCotGiua[i] * lech)))
            diem.append(SIMD2<Float>(1, Float(v - yMep[i] * lech)))
            mauLuoi.append(mau(viTri(0, v, r2: r2)))
            mauLuoi.append(mau(viTri(xg, v, r2: r2)))
            mauLuoi.append(mau(viTri(1, v, r2: r2)))
        }
        return (diem, mauLuoi)
    }
}

/// A5. Nền thẻ xanh sống trên iOS 18 trở lên: lưới màu 3×3 dựng từ dải bản 28 (DaiXanh).
/// `t` chạy 0 → 1 (lần sau 1 → 0) trong khoảng 6 giây mỗi lần thẻ nhận số mới: giữa đường các điểm giữa trôi xa nhất,
/// tới nơi chỉ còn lệch nhẹ so với dáng đầu, nên ảnh thẻ lúc đứng yên ở cả hai dáng đều gần trùng bản 28.
/// Mỗi lần một lượt, không lặp, không TimelineView.
@available(iOS 18.0, *)
private struct NenLuoiXanh: View, Animatable {
    var t: Double
    /// Cao chia rộng của thẻ.
    let tyLe: Double
    var animatableData: Double {
        get { t }
        set { t = newValue }
    }
    var body: some View {
        // Hệ số lệch: 0 ở dáng đầu, lớn nhất khoảng 1,13 (lúc t gần 0,53), 0,25 ở dáng thứ hai.
        let l = DaiXanh.luoi(tyLe: tyLe, lech: 0.25 * t + sin(.pi * t))
        MeshGradient(width: 3, height: 3, points: l.diem, colors: l.mau, background: Color(hex: 0x186932))
    }
}
