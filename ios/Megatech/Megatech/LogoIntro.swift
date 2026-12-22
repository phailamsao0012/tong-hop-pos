import SwiftUI

// Màn mở đầu logo MEGATECH khi mở app (anh Vũ 09/10/2026: "lúc đăng nhập phải có hiệu ứng như tôi đã làm"), làm lại native
// theo đúng màn mở đầu trên trang đăng nhập web (app/logo-intro.tsx, cùng dòng thời gian ~6,35 giây):
// nền bản vẽ kỹ thuật, ngòi bút sáng lần lượt vẽ viền cánh đồng, bò, lợn, gà, hai cây thông kèm điểm neo; màu xanh dâng lên
// như nước, lợn trắng hiện, vệt sáng lướt qua, logo nảy nhẹ; logo thu nhỏ đi lên, chữ MEGATECH hiện từ mờ sang rõ cùng dòng mô tả;
// cuối cùng logo phóng to xuyên màn hình để lộ màn đăng nhập (linh vật cùng thẻ trồi lên).
// Chỉ chạy khi mở app từ đầu (không chạy lại khi quay lại từ nền, không chạy ngay lúc bấm đăng xuất). Chạm để bỏ qua; bật Giảm
// chuyển động thì bỏ qua. Kế hoạch 1.2a: mặc định ("Chỉ lần đầu") chỉ chạy ở lần mở app đầu trên máy này cho tới khi đăng nhập
// vào được app, và lần mở app đầu sau khi đăng xuất / đổi tài khoản; các lần mở sau vào thẳng "Chào mừng trở lại" và hỏi
// Face ID ngay. Đổi ở Thêm › Cài đặt trên máy này › Màn logo khi mở app ("Mỗi lần mở" = như bản 0.9).

/// Màn logo khi mở app (lưu trên máy, @AppStorage ở AppSettingsView).
enum IntroMode: String, CaseIterable {
    case first, always
    var title: String { self == .first ? "Chỉ lần đầu" : "Mỗi lần mở" }
    var hint: String {
        switch self {
        case .first: return "Logo chạy ở lần đăng nhập đầu trên máy này và sau khi đăng xuất hoặc đổi tài khoản. Các lần mở sau vào thẳng \"Chào mừng trở lại\" và hỏi \(Biometric.name) ngay."
        case .always: return "Logo chạy mỗi lần mở app từ đầu (khoảng 6 giây), xong mới hỏi \(Biometric.name)."
        }
    }
}

/// Lựa chọn và dấu "đã vào app" của màn logo, lưu trong UserDefaults (không phải dữ liệu cá nhân).
enum IntroPrefs {
    static let modeKey = "thp_intro_mode"
    private static let seenKey = "thp_intro_seen"
    static var mode: IntroMode { IntroMode(rawValue: UserDefaults.standard.string(forKey: modeKey) ?? "") ?? .first }
    /// Đã vào app trên máy này kể từ lần đăng xuất / đổi tài khoản gần nhất (AuthModel ghi khi vào app, xóa khi đăng xuất).
    static var seen: Bool {
        get { UserDefaults.standard.bool(forKey: seenKey) }
        set { UserDefaults.standard.set(newValue, forKey: seenKey) }
    }
    /// Lần mở app này có chạy màn logo đầy đủ không. Đã có phiên lưu và tắt hỏi Face ID lúc mở app (E2.2 + E2.3) → bỏ qua ngay để vào thẳng dưới 2 giây.
    static var playsThisLaunch: Bool {
        if SessionStore.hasSession && !AppLock.requireOnLaunch && mode != .always { return false }
        return mode == .always || !seen || !SessionStore.hasSession
    }
}

/// Trạng thái màn mở đầu của lần mở app này: đang chạy → lộ màn đăng nhập → xong.
@MainActor @Observable final class IntroState {
    enum Stage { case play, reveal, done }
    var stage: Stage
    init() {
        #if DEBUG
        let env = ProcessInfo.processInfo.environment
        // MEGATECH_INTRO_RESET=1: như lần đầu trên máy này (bỏ dấu đã vào app), để máy ảo quay lần mở có logo rồi lần mở bỏ logo.
        if env["MEGATECH_INTRO_RESET"] == "1" { IntroPrefs.seen = false }
        if env["MEGATECH_NO_INTRO"] == "1" { stage = .done; return }
        // Lượt tự xem (MEGATECH_TOUR=1) giữ nhịp các đoạn quay sẵn có của ios-preview.yml (đoạn 4, 5 chờ màn logo xong mới
        // giả lập Face ID khớp): luôn chạy màn logo như bản 0.9.
        if env["MEGATECH_TOUR"] == "1" { stage = UIAccessibility.isReduceMotionEnabled ? .done : .play; return }
        #endif
        stage = UIAccessibility.isReduceMotionEnabled || !IntroPrefs.playsThisLaunch ? .done : .play
    }
}

struct LogoIntroView: View {
    @Environment(IntroState.self) private var intro
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorScheme) private var scheme
    @State private var clock = IntroClock()

    /// Dòng thời gian (giây). Build 21 (anh Vũ 22/12/2026, màn vào nền sáng): rút từ 6,35 xuống 3,3 giây. Bút vẽ nét 0,08–0,98;
    /// màu xanh dâng 0,85–1,4; logo nảy 1,3–1,65; logo thu nhỏ đi lên + chữ MEGATECH 1,75–2,4; dòng mô tả 2,15–2,55;
    /// 2,75–3,3 logo thu nhỏ tiếp, trượt lên chỗ logo của màn đăng nhập và mờ đi, thẻ đăng nhập trượt lên từ dưới (từ 2,8).
    private enum T {
        static let grid = (0.0, 0.25), liquid = (0.85, 1.4), pig = (0.95, 1.35), guidesOut = (1.15, 1.45), shine = (1.35, 1.8), pop = (1.3, 1.65)
        static let lift = (1.75, 2.3), word = (1.85, 2.4), tag = (2.15, 2.55), wordOut = (2.75, 3.05), zoom = (2.75, 3.25), fade = (2.85, 3.3)
        static let reveal = 2.8, end = 3.3
    }
    private static let word = Array("MEGATECH")

    var body: some View {
        timelineCanvas
            .ignoresSafeArea()
            .accessibilityIgnoresInvertColors()
            .contentShape(Rectangle())
            .onTapGesture { intro.stage = .done }
            .onChange(of: reduceMotion) { _, on in if on { intro.stage = .done } }
            .allowsHitTesting(intro.stage == .play)
            .task { await run() }
            .accessibilityElement()
            .accessibilityLabel("MEGATECH")
            .accessibilityHint("Chạm để bỏ qua")
            .accessibilityAddTraits(.isButton)
    }

    private var timelineCanvas: some View {
        TimelineView(.animation(minimumInterval: FrameCap.interval, paused: reduceMotion || phase != .active)) { tl in
            let t = clock.tick(tl.date, running: phase == .active && !reduceMotion)
            GeometryReader { g in
                sceneFrame(t: t, size: g.size, bottomInset: g.safeAreaInsets.bottom)
            }
        }
    }

    private func sceneFrame(t: Double, size: CGSize, bottomInset: CGFloat) -> some View {
        let L = Layout(size: size)
        let fade: Double = Motion.easeInOut(Motion.span(t, T.fade))
        let gridIn: Double = Motion.easeOut(Motion.span(t, T.grid))
        let guidesFactor: Double = 1.0 - Motion.span(t, T.guidesOut) * 0.75
        let fadeFactor: Double = 1.0 - Motion.span(t, T.fade)
        let gridOpacity: Double = gridIn * guidesFactor * fadeFactor
        let pillY: CGFloat = size.height - max(28, bottomInset) - 26
        let dark = scheme == .dark
        return ZStack(alignment: .topLeading) {
            EntryBackdrop().opacity(1.0 - fade)
            IntroGrid(dark: dark).opacity(gridOpacity)
            Canvas { ctx, canvasSize in Self.drawScene(&ctx, size: canvasSize, t: t, layout: L, dark: dark) }
            if t >= T.word.0 && t < T.wordOut.1 {
                lockup(t, L).frame(width: size.width).offset(y: L.lockupTop)
            }
            skipPill(fade: fade)
                .frame(minHeight: 44)
                .frame(width: size.width)
                .offset(y: pillY)
        }
    }

    private func skipPill(fade: Double) -> some View {
        Text("Chạm để bỏ qua")
            .font(.system(size: 12.5, weight: .semibold))
            .foregroundStyle(Brand.mint)
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .background(Brand.ink.opacity(0.06), in: Capsule())
            .opacity(1.0 - fade)
    }

    @MainActor private func run() async {
        while !Task.isCancelled && intro.stage != .done {
            let t = clock.t
            if t >= T.reveal, intro.stage == .play { intro.stage = .reveal }
            if t >= T.end { intro.stage = .done; return }
            try? await Task.sleep(for: .milliseconds(30))
        }
    }

    /// Đồng hồ của màn mở đầu: cộng dồn thời gian giữa các khung hình, mỗi bước tối đa 1/20 giây. Lúc máy đang bận
    /// (vừa mở app, khung hình đầu ra trễ) hiệu ứng chỉ chậm lại chứ không nhảy cóc qua đoạn vẽ nét; máy chạy đủ 30–120
    /// khung hình/giây thì đúng giờ như web. Chỉ chạy khi app đang mở trên màn hình (chưa xong hiệu ứng mở app của iOS,
    /// hay kéo Trung tâm điều khiển xuống thì đứng chờ). Bỏ qua: nhảy tới đoạn chữ mờ đi rồi phóng to.
    private final class IntroClock {
        private var last: Date?
        private(set) var t: Double = 0
        func tick(_ now: Date, running: Bool) -> Double {
            if running, let last { t += min(max(0, now.timeIntervalSince(last)), 0.05) }
            last = now
            return t
        }
        func skip(to s: Double) { t = max(t, s) }
    }

    /// Kích thước như CSS của web: logo clamp(170px, min(56vw, 38vh), 340px), chữ clamp(30px, min(8.5vw, 5.6vh), 54px),
    /// cả cụm (logo + chữ kéo lên 38px) nằm giữa màn hình.
    private struct Layout {
        let side: CGFloat, wordSize: CGFloat, tagSize: CGFloat, markCenter: CGPoint, lockupTop: CGFloat
        init(size: CGSize) {
            side = min(340, max(170, min(size.width * 0.56, size.height * 0.38)))
            wordSize = min(54, max(30, min(size.width * 0.085, size.height * 0.056)))
            tagSize = min(15, max(13, size.height * 0.017))
            let stack = side - 38 + wordSize + 14 + 12 + tagSize * 1.5
            let top = (size.height - stack) / 2
            markCenter = CGPoint(x: size.width / 2, y: top + side / 2)
            lockupTop = top + side - 38
        }
    }

    // MARK: Chữ MEGATECH, vạch nhỏ, dòng mô tả

    private func lockup(_ t: Double, _ L: Layout) -> some View {
        let lift = Motion.easeInOut(Motion.span(t, T.lift))
        let wo = Motion.easeOut(Motion.span(t, T.wordOut))
        let tg = Motion.easeOut(Motion.span(t, T.tag))
        let rule = Motion.easeOut(Motion.span(t, T.word.1 - 0.25, T.word.1 + 0.2))
        return VStack(spacing: 0) {
            HStack(spacing: L.wordSize * 0.04) {
                ForEach(0..<Self.word.count, id: \.self) { i in
                    let a = T.word.0 + Double(i) * 0.05
                    let k = Motion.easeOut(Motion.span(t, a, a + 0.4))
                    Text(String(Self.word[i]))
                        .font(.system(size: L.wordSize, weight: .heavy, design: .rounded))
                        .foregroundStyle(LinearGradient(colors: i < 4 ? [Palette.dynamic(0x2A8A45, 0xd4f58f), Palette.dynamic(0x186932, 0x8cc957)] : [Palette.dynamic(0x5F9642, 0xb3e06e), Palette.dynamic(0x2E6A37, 0x6fae47)],
                                                        startPoint: .top, endPoint: .bottom))
                        .opacity(k * (1 - wo))
                        .blur(radius: max(0, (1 - k) * 10 + wo * 8 - 0.05))
                        .offset(y: (1 - k) * 10)
                }
            }
            .frame(height: L.wordSize)
            Capsule()
                .fill(LinearGradient(colors: [.clear, Color(hex: 0xb3e06e), Color(hex: 0x5f9642), .clear], startPoint: .leading, endPoint: .trailing))
                .frame(width: 44, height: 2)
                .scaleEffect(x: rule, y: 1)
                .opacity(1 - wo)
                .padding(.top, 12)
            Text("Nông nghiệp Megatech Việt Nam")
                .font(.system(size: L.tagSize)).kerning(L.tagSize * 0.02).foregroundStyle(Brand.mint)
                .opacity(tg * (1 - wo))
                .offset(y: (1 - tg) * 6)
                .padding(.top, 12)
        }
        .offset(y: (1 - lift) * 40)
    }

    // MARK: Nền bản vẽ + logo

    /// Các nét vẽ lần lượt: nét, đoạn thời gian vẽ, màu nét, 22 điểm neo rải đều trên nét.
    private struct Stroke { let trace: TracePath; let win: (Double, Double); let color: Color; let anchors: [(CGFloat, CGPoint)] }
    private static let strokes: [Stroke] = {
        let defs: [(String, Double, Double, UInt32)] = [
            (LogoArt.fieldD, 0.08, 0.58, 0xd9f0b0),
            (LogoArt.cowBodyD + LogoArt.cowHeadD, 0.23, 0.78, 0xe8f5ec),
            (LogoArt.pigD, 0.43, 0.88, 0xffffff),
            (LogoArt.chickBodyD + LogoArt.chickHeadD, 0.58, 0.955, 0xc9ec7a),
            (LogoArt.tree1D + LogoArt.tree2D, 0.73, 0.98, 0xc9ec7a),
        ]
        return defs.map { def -> Stroke in
            let trace = TracePath(def.0)
            let anchors: [(CGFloat, CGPoint)] = (0..<22).map { i -> (CGFloat, CGPoint) in
                let at = (CGFloat(i) + 0.5) / 22
                return (at, trace.point(at: at))
            }
            return Stroke(trace: trace, win: (def.1, def.2), color: Color(hex: def.3), anchors: anchors)
        }
    }()
    /// Mặt nước xanh dâng lên (sóng chạy ngang), như path .li-wave của web.
    private static let wave: Path = {
        var p = Path()
        p.move(to: CGPoint(x: 0, y: 60))
        for i in 0..<8 {
            let x = CGFloat(i) * 175
            p.addQuadCurve(to: CGPoint(x: x + 175, y: 60), control: CGPoint(x: x + 87.5, y: i % 2 == 0 ? 0 : 120))
        }
        p.addLine(to: CGPoint(x: 1400, y: 1000)); p.addLine(to: CGPoint(x: 0, y: 1000)); p.closeSubpath()
        return p
    }()
    private static let guideLines: Path = {
        var p = Path()
        for x in [16.0, 120, 335, 548, 650] { p.move(to: CGPoint(x: x, y: -70)); p.addLine(to: CGPoint(x: x, y: 710)) }
        for y in [20.0, 160, 330, 630] { p.move(to: CGPoint(x: -60, y: y)); p.addLine(to: CGPoint(x: 730, y: y)) }
        return p
    }()
    private static let guideDashed: Path = {
        var p = Path()
        p.addEllipse(in: CGRect(x: 35, y: 30, width: 600, height: 600))
        p.addEllipse(in: CGRect(x: 135, y: 130, width: 400, height: 400))
        p.addEllipse(in: CGRect(x: 562, y: 52, width: 80, height: 80))
        p.move(to: CGPoint(x: 0, y: 300)); p.addQuadCurve(to: CGPoint(x: 670, y: 320), control: CGPoint(x: 300, y: 360))
        return p
    }()

    /// Màu nét bút trên nền sáng (cùng thứ tự với strokes).
    private static let lightInk: [Color] = [0x5F9642, 0x186932, 0x2E6A37, 0x6FA03C, 0x6FA03C].map { Color(hex: $0) }

    private static func drawScene(_ ctx: inout GraphicsContext, size: CGSize, t: Double, layout L: Layout, dark: Bool) {
        // Logo: thu nhỏ + đi lên khi chữ hiện, cuối cùng phóng to xuyên màn hình và mờ đi.
        let lift = Motion.easeInOut(Motion.span(t, T.lift)), zoom = Motion.easeIn(Motion.span(t, T.zoom))
        let markAlpha = 1 - Motion.span(t, T.zoom.0 + 0.15, T.zoom.1)
        guard markAlpha > 0.001 else { return }
        var m = ctx
        m.opacity *= markAlpha
        // Build 21: không phóng to xuyên màn hình nữa; thu nhỏ tiếp và trượt lên chỗ logo của màn đăng nhập.
        let restY = L.markCenter.y - 30 * lift
        m.translateBy(x: L.markCenter.x, y: restY - (restY - size.height * 0.17) * zoom)
        let ms = (1 - 0.36 * lift) * (1 - 0.3 * zoom)
        m.scaleBy(x: ms, y: ms)

        // Quầng sáng sau logo khi đã tô màu.
        let glow = 0.8 * Motion.easeOut(Motion.span(t, T.liquid.1 - 0.3, T.shine.1)) * (1 - Motion.span(t, T.zoom))
        if glow > 0.001 {
            var g = m
            g.opacity *= glow
            let inner: CGFloat = L.side * 0.72
            let c0: CGPoint = glowCenter(side: L.side, inner: inner)
            let r = inner * 0.6 + 30
            g.fill(Path(ellipseIn: CGRect(x: c0.x - r, y: c0.y - r, width: 2 * r, height: 2 * r)), with: .radialGradient(Gradient(stops: [
                .init(color: Color(red: 147 / 255, green: 194 / 255, blue: 76 / 255).opacity(0.5), location: 0),
                .init(color: Color(red: 31 / 255, green: 106 / 255, blue: 81 / 255).opacity(0.4), location: 0.5),
                .init(color: Color(red: 31 / 255, green: 106 / 255, blue: 81 / 255).opacity(0), location: 1),
            ]), center: c0, startRadius: 0, endRadius: r))
        }

        // Toạ độ logo: viewBox -60 -70 790 780 vừa khung vuông của logo.
        let s = L.side / 790
        m.translateBy(x: -L.side / 2, y: -L.side / 2 + (L.side - 780 * s) / 2)
        m.scaleBy(x: s, y: s)
        m.translateBy(x: 60, y: 70)

        // Đường dựng hình mờ như bản vẽ: trục canh, vòng tròn, đường mặt đất.
        let guide = 0.9 * Motion.easeOut(Motion.span(t, T.grid)) * (1 - Motion.easeOut(Motion.span(t, T.guidesOut)))
        if guide > 0.001 {
            var g = m
            g.opacity *= guide
            let col = dark ? Color(red: 205 / 255, green: 227 / 255, blue: 212 / 255).opacity(0.14) : Color(hex: 0x186932).opacity(0.12)
            g.stroke(guideLines, with: .color(col), lineWidth: 2)
            g.stroke(guideDashed, with: .color(col), style: StrokeStyle(lineWidth: 2, dash: [9, 12]))
        }

        // Cả logo nảy nhẹ khi vừa tô màu xong.
        let pop = 1 + 0.05 * sin(Double.pi * Motion.span(t, T.pop))
        let art = Motion.around(m, 335, 330, scaleX: pop, scaleY: pop)

        // Màu xanh dâng lên như nước trong các phần xanh của logo; vệt sáng lướt chéo qua.
        let lq = Motion.easeInOut(Motion.span(t, T.liquid))
        if lq > 0 {
            var liq = art
            liq.clipToLayer { mask in
                for p in LogoArt.greenParts { mask.fill(p, with: .color(.black), style: FillStyle(eoFill: true)) }
            }
            let tx = -700 + (t * 760).truncatingRemainder(dividingBy: 700)
            let ty = Double(LogoArt.height) + 60 - (Double(LogoArt.height) + 140) * lq
            liq.fill(wave.applying(CGAffineTransform(translationX: tx, y: ty)), with: LogoArt.shading)
            let sh = Motion.easeInOut(Motion.span(t, T.shine))
            if sh > 0 && sh < 1 {
                var shine = liq
                shine.blendMode = .softLight
                shine.concatenate(CGAffineTransform(a: 1, b: 0, c: tan(-22 * Double.pi / 180), d: 1, tx: 0, ty: 0))
                let x = -500 + 1400 * sh
                shine.fill(Path(CGRect(x: x, y: -80, width: 260, height: 820)), with: .linearGradient(Gradient(stops: [
                    .init(color: .white.opacity(0), location: 0), .init(color: .white.opacity(0.5), location: 0.5), .init(color: .white.opacity(0), location: 1),
                ]), startPoint: CGPoint(x: x, y: 0), endPoint: CGPoint(x: x + 260, y: 0)))
            }
        }
        // Lợn trắng hiện dần.
        let pigA = Motion.easeOut(Motion.span(t, T.pig))
        if pigA > 0 {
            var p = art
            p.opacity *= pigA
            p.fill(LogoArt.pig, with: .color(LogoArt.pigWhite), style: FillStyle(eoFill: true))
            p.fill(LogoArt.pigTail, with: .color(LogoArt.pigWhite))
        }

        // Nét viền đang vẽ + điểm neo + ngòi bút sáng (mờ đi khi đã tô màu).
        let outline = 1 - Motion.easeOut(Motion.span(t, T.guidesOut))
        guard outline > 0.001 else { return }
        var o = art
        o.opacity *= outline
        for (si, st0) in strokes.enumerated() {
            let st = dark ? st0 : Stroke(trace: st0.trace, win: st0.win, color: lightInk[si], anchors: st0.anchors)
            let p = Motion.easeInOut(Motion.span(t, st.win))
            guard p > 0 else { continue }
            o.stroke(st.trace.partial(CGFloat(p)), with: .color(st.color), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
            for (at, pt) in st.anchors {
                let k = Motion.clamp((p - Double(at)) / 0.05)
                guard k > 0 else { continue }
                let sc = CGFloat(0.3 + 0.7 * Motion.backOut(k))
                let r = CGRect(x: pt.x - 4 * sc, y: pt.y - 4 * sc, width: 8 * sc, height: 8 * sc)
                var a = o
                a.opacity *= k
                a.fill(Path(r), with: .color(dark ? Color(hex: 0x06100c) : .white))
                a.stroke(Path(r), with: .color(st.color), lineWidth: 2.5 * sc)
            }
            if p < 1 {
                let pt = st.trace.point(at: CGFloat(p))
                o.fill(Path(ellipseIn: CGRect(x: pt.x - 56, y: pt.y - 56, width: 112, height: 112)), with: .radialGradient(Gradient(stops: [
                    .init(color: st.color.opacity(0.8), location: 0), .init(color: st.color.opacity(0.45), location: 0.45), .init(color: st.color.opacity(0), location: 1),
                ]), center: pt, startRadius: 0, endRadius: 56))
                o.fill(Path(ellipseIn: CGRect(x: pt.x - 8, y: pt.y - 8, width: 16, height: 16)), with: .color(.white))
            }
        }
    }

    private static func glowCenter(side: CGFloat, inner: CGFloat) -> CGPoint {
        let origin: CGFloat = -side / 2 + side * 0.14
        let center: CGFloat = origin + inner * 0.45
        return CGPoint(x: center, y: center)
    }
}

/// Lưới bản vẽ mờ (ô 96 và 24), đậm dần về giữa màn hình (vẽ một lần; hiện / mờ bằng độ mờ của cả lớp).
private struct IntroGrid: View {
    var dark = true
    var body: some View {
        Canvas { ctx, size in
            guard size.width > 0, size.height > 0 else { return }
            ctx.drawLayer { g in
                for (step, a) in [(CGFloat(24), 0.025), (CGFloat(96), 0.055)] {
                    var lines = Path()
                    var x = (size.width / 2 - step / 2).truncatingRemainder(dividingBy: step)
                    while x < size.width { lines.addRect(CGRect(x: x, y: 0, width: 1, height: size.height)); x += step }
                    var y = (size.height / 2 - step / 2).truncatingRemainder(dividingBy: step)
                    while y < size.height { lines.addRect(CGRect(x: 0, y: y, width: size.width, height: 1)); y += step }
                    g.fill(lines, with: .color(dark ? Color(red: 217 / 255, green: 243 / 255, blue: 109 / 255).opacity(a) : Color(hex: 0x186932).opacity(a * 0.8)))
                }
                // Mặt nạ: rõ ở giữa (50% 45%), nhạt dần ra mép.
                var mask = g
                mask.blendMode = .destinationIn
                let rx = size.width / 2, ry = size.height * 0.45
                mask.translateBy(x: rx, y: ry)
                mask.scaleBy(x: 1, y: ry / rx)
                mask.fill(Path(CGRect(x: -size.width * 2, y: -size.height * 4, width: size.width * 4, height: size.height * 8)), with: .radialGradient(Gradient(stops: [
                    .init(color: .black, location: 0), .init(color: .black.opacity(0.5), location: 0.55), .init(color: .black.opacity(0), location: 1),
                ]), center: .zero, startRadius: 0, endRadius: rx))
            }
        }
    }
}
