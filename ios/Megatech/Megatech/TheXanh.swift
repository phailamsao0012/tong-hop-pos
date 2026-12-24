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
    @Environment(\.colorScheme) private var scheme
    func body(content: Content) -> some View {
        content
            .padding(pad)
            .frame(maxWidth: .infinity, alignment: .leading)
            .foregroundStyle(.white)
            .environment(\.colorScheme, .dark)
            .background { nen }
            .clipShape(.rect(cornerRadius: MT.rHero, style: .continuous))
            .shadow(color: Color(hex: 0x186932).opacity(scheme == .dark || !bong ? 0.0 : 0.30), radius: 14, y: 9)
    }
    private var nen: some View {
        GeometryReader { g in
            ZStack(alignment: .topTrailing) {
                LinearGradient(stops: [.init(color: Color(hex: 0x0D4D27), location: 0), .init(color: Color(hex: 0x186932), location: 0.48), .init(color: Color(hex: 0x26803B), location: 1)],
                               startPoint: UnitPoint(x: 0, y: 0.68), endPoint: UnitPoint(x: 1, y: 0.32))
                RadialGradient(colors: [Color(hex: 0x96D642).opacity(scheme == .dark ? 0.25 : 0.55), .clear], center: .topTrailing, startRadius: 0, endRadius: g.size.width * 0.62)
                HoaTietThe()
            }
        }.accessibilityIgnoresInvertColors().allowsHitTesting(false)
    }
}
/// Bản 25: hoạ tiết khắc chìm của nền (kiểu Vân ruộng). Neo mép trên, co theo bề ngang 440 pt,
/// để nền trang, đầu màn và dải che vùng giờ khớp nhau. Đổi kiểu sau này: đổi `lat` và ảnh NenKhac, TheKhac.
struct HoaTietNen: View {
    /// true: ảnh nhỏ lát đều. false: ảnh phủ cả màn (vân ruộng).
    static let lat = false
    static let dam = 0.68, damThe = 0.78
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
/// Hoạ tiết trên thẻ xanh, neo góc trên phải: thẻ cao bao nhiêu cũng không lộ mép.
struct HoaTietThe: View {
    @Environment(\.colorSchemeContrast) private var tuongPhan
    var body: some View {
        if tuongPhan != .increased {
            Group {
                if HoaTietNen.lat { Image(decorative: "TheKhac").resizable(resizingMode: .tile) }
                else { Color.clear.overlay(alignment: .topTrailing) { Image(decorative: "TheKhac") } }
            }
            .opacity(HoaTietNen.damThe).allowsHitTesting(false).accessibilityHidden(true)
        }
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
    func theXanh(pad: CGFloat = 17, bong: Bool = true) -> some View { modifier(TheXanhNen(pad: pad, bong: bong)) }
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
    @AppStorage("thp_hide_money") private var hide = false
    @ScaledMetric(relativeTo: .largeTitle) private var scale: CGFloat = 1
    var body: some View {
        Text(money && hide ? "•••••" : value)
            .font(.system(size: size * min(scale, 1.3), weight: .bold, design: .rounded)).monospacedDigit()
            .foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.6)
            .contentTransition(.numericText())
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
            ForEach(Array(items.enumerated()), id: \.element.id) { i, o in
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
        }.foregroundStyle(.white).frame(maxWidth: .infinity, minHeight: 47).contentShape(.rect)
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
    var body: some View {
        let all = nay + qua
        if nay.count >= 2, let hi = all.max(), hi > 0 {
            Canvas { ctx, size in
                func path(_ v: [Double], n: Int) -> Path {
                    var p = Path()
                    for (i, x) in v.enumerated() {
                        let pt = CGPoint(x: 7 + (size.width - 14) * CGFloat(i) / CGFloat(max(1, n - 1)), y: 7 + (size.height - 14) * (1 - CGFloat(x / hi)))
                        if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
                    }
                    return p
                }
                let n = max(nay.count, qua.count)
                if qua.count >= 2 { ctx.stroke(path(qua, n: n), with: .color(.white.opacity(0.45)), style: StrokeStyle(lineWidth: 1.5, lineCap: .round, dash: [3, 4])) }
                ctx.stroke(path(nay, n: n), with: .color(.white), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
                if let last = nay.last {
                    let pt = CGPoint(x: 7 + (size.width - 14) * CGFloat(nay.count - 1) / CGFloat(max(1, n - 1)), y: 7 + (size.height - 14) * (1 - CGFloat(last / hi)))
                    ctx.fill(Path(ellipseIn: CGRect(x: pt.x - 5, y: pt.y - 5, width: 10, height: 10)), with: .color(Color(hex: 0xC8F08F)))
                    ctx.stroke(Path(ellipseIn: CGRect(x: pt.x - 5, y: pt.y - 5, width: 10, height: 10)), with: .color(.white), lineWidth: 2)
                }
            }.accessibilityHidden(true)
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
            if let phu { Text(phuMoney && hide ? "•••" : phu).coChu(13.5, .medium).monospacedDigit().foregroundStyle(Palette.muted).lineLimit(1).minimumScaleFactor(0.8) }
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
            ForEach(Array(items.enumerated()), id: \.element.id) { i, st in
                if i > 0 { Rectangle().fill(.white.opacity(0.22)).frame(width: 1, height: 30) }
                if let r = st.route {
                    NavigationLink(value: r) { o(st) }.buttonStyle(.bam)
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
        } else {
            Text(v).foregroundStyle(.white)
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
