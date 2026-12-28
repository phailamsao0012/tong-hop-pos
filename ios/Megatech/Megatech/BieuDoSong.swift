import SwiftUI
import Charts

// Bản 29, nhánh D (plan docs/plans/2026-12-27-app-wow): biểu đồ tự vẽ một lần, kéo ngón tay xem số, vành tròn chạm được,
// dòng xếp hạng trượt, số lăn. VIẾT TRÊN MÁY KHÔNG CÓ XCODE, CHƯA BIÊN DỊCH: Tổ iOS biên dịch và chỉnh nhịp trên máy ảo.
// Không tạo formatter, không tính số mới: chuỗi số do chỗ gọi đưa vào (đã qua Fmt, đã ẩn tiền nếu cần).
// Mọi hiệu ứng chạy một lượt rồi dừng. Bật Giảm chuyển động thì hiện thẳng hình cuối. Khối chưa tới lượt vẽ vẫn hiện
// đủ như bản 28 (không có trạng thái vô hình chờ sẵn).

// MARK: Tự vẽ một lần cho mỗi bộ số (D1)

enum BieuDoSong {
    /// Đường chạy từ trái sang phải (giây).
    static let lauDuong = 0.7
    /// Cột mọc từ 0 (giây).
    static let lauCot = 0.5
    /// Vành tròn quét từ vị trí 12 giờ (giây).
    static let lauVong = 0.6
    /// Mặt nạ rộng hơn khối bấy nhiêu pt mỗi phía, để lúc đứng yên không cắt bóng hay nét tràn mép.
    static let le: CGFloat = 24
    /// Khối phải ló vào vùng cuộn ít nhất bấy nhiêu pt mới tính là đang được nhìn.
    static let loVao: CGFloat = 1

    /// Khối có đang ló trong vùng cuộn dọc chứa nó không. Không nằm trong vùng cuộn nào thì coi như đang hiện.
    static func trongMan(_ g: GeometryProxy) -> Bool {
        // Đọc khung theo toạ độ màn để phép đo chạy lại mỗi lần trang cuộn.
        let khung = g.frame(in: .global)
        guard khung.width > 0, khung.height > 0 else { return false }
        guard let vung = g.bounds(of: .scrollView(axis: .vertical)) else { return true }
        let lo = vung.intersection(CGRect(origin: .zero, size: g.size))
        return !lo.isNull && lo.height >= min(loVao, g.size.height)
    }

    /// Đặt hệ số về 0 ngay (không chuyển động), nhịp sau mới chạy lên 1.
    /// Phải tách hai nhịp: đặt 0 rồi chạy lên 1 trong cùng một nhịp thì SwiftUI gộp lại, hình đứng yên ở 1.
    static func chayTu0(lau: Double, tre: Double = 0, _ dat: @escaping (CGFloat) -> Void) {
        var khong = Transaction()
        khong.disablesAnimations = true
        withTransaction(khong) { dat(0) }
        DispatchQueue.main.async {
            withAnimation(.easeInOut(duration: lau).delay(tre)) { dat(1) }
        }
    }
}

/// Sổ các bộ số đã tự vẽ trong lượt chạy app. Khối bị dựng lại (cuộn ra rồi cuộn vào trong khung lười, mở lại trang
/// với cùng số) thấy khoá đã có thì đứng yên, không vẽ lại. Chỉ nằm trong bộ nhớ, không lưu xuống đĩa.
enum SoDaVe {
    private static var khoa: Set<String> = []
    static func co(_ k: String) -> Bool { khoa.contains(k) }
    static func ghi(_ k: String) {
        if khoa.count >= 500 { khoa.removeAll(keepingCapacity: true) }
        khoa.insert(k)
    }
}

enum KhoaVe {
    /// Khoá của một bộ số ở chỗ vẽ `ten`: đổi nhãn hoặc đổi số là khoá khác (số của bộ lọc mới). Chỉ so trong một lượt chạy app.
    static func cua(_ ten: String, nhan: [String] = [], so: [Double]) -> String {
        var h = Hasher()
        h.combine(nhan)
        h.combine(so)
        return "\(ten)#\(h.finalize())"
    }
}

/// Gọi `ve` đúng một lần cho mỗi `khoa`, lúc khối thật sự đang được nhìn: ló trong vùng cuộn, app đang mở, đúng tab đang chọn.
/// Giảm chuyển động: chỉ ghi sổ, không gọi `ve`. `khoa` rỗng: không làm gì.
private struct KhiCanVe: ViewModifier {
    let khoa: String
    let ve: (String) -> Void
    @State private var thay = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    @Environment(\.scenePhase) private var phase
    @Environment(\.mainTab) private var tab
    @Environment(AppNav.self) private var nav: AppNav?
    private var dangXem: Bool { phase == .active && (tab == nil || nav == nil || nav?.main == tab) }
    func body(content: Content) -> some View {
        content
            .background {
                GeometryReader { g in
                    Color.clear.onChange(of: BieuDoSong.trongMan(g), initial: true) { _, v in
                        thay = v
                        thu(khoa, thay: v, xem: dangXem)
                    }
                }
            }
            .onChange(of: khoa) { _, k in thu(k, thay: thay, xem: dangXem) }
            .onChange(of: dangXem) { _, x in thu(khoa, thay: thay, xem: x) }
    }
    private func thu(_ k: String, thay: Bool, xem: Bool) {
        guard thay, xem, !k.isEmpty, !SoDaVe.co(k) else { return }
        SoDaVe.ghi(k)
        if !reduce { ve(k) }
    }
}

/// Mặt nạ hình chữ nhật mở dần từ mép trái. p = 1: phủ cả khối và lề.
private struct QuetTrai: Shape {
    var p: CGFloat
    var animatableData: CGFloat {
        get { p }
        set { p = newValue }
    }
    func path(in r: CGRect) -> Path {
        let le = BieuDoSong.le
        return Path(CGRect(x: r.minX - le, y: r.minY - le, width: max(0, (r.width + 2 * le) * p), height: r.height + 2 * le))
    }
}

/// Mặt nạ hình quạt mở dần theo chiều kim đồng hồ từ vị trí 12 giờ. p = 1: phủ cả khối và lề.
private struct QuetVongHinh: Shape {
    var p: CGFloat
    var animatableData: CGFloat {
        get { p }
        set { p = newValue }
    }
    func path(in r: CGRect) -> Path {
        if p >= 1 { return Path(r.insetBy(dx: -BieuDoSong.le, dy: -BieuDoSong.le)) }
        var hinh = Path()
        guard p > 0 else { return hinh }
        let tam = CGPoint(x: r.midX, y: r.midY)
        hinh.move(to: tam)
        // Trục y của SwiftUI hướng xuống nên clockwise: false là quay theo chiều kim đồng hồ trên màn.
        hinh.addArc(center: tam, radius: max(r.width, r.height), startAngle: .degrees(-90), endAngle: .degrees(-90 + 360 * Double(p)), clockwise: false)
        hinh.closeSubpath()
        return hinh
    }
}

/// Đường (và cả khung biểu đồ) hiện dần từ trái sang phải trong 0,7 giây, một lần cho mỗi `khoa`.
struct VeTuTrai: ViewModifier {
    let khoa: String
    @State private var p: CGFloat = 1
    func body(content: Content) -> some View {
        content
            .mask { QuetTrai(p: p) }
            .modifier(KhiCanVe(khoa: khoa) { _ in BieuDoSong.chayTu0(lau: BieuDoSong.lauDuong) { p = $0 } })
    }
}

/// Vành tròn quét từ vị trí 12 giờ theo chiều kim đồng hồ, một lần cho mỗi `khoa`. Gắn vào riêng phần vành, không gắn vào chữ ở giữa.
struct QuetVong: ViewModifier {
    let khoa: String
    @State private var p: CGFloat = 1
    func body(content: Content) -> some View {
        content
            .mask { QuetVongHinh(p: p) }
            .modifier(KhiCanVe(khoa: khoa) { _ in BieuDoSong.chayTu0(lau: BieuDoSong.lauVong) { p = $0 } })
    }
}

/// Khối đã có sẵn hiệu ứng mọc lúc hiện ra (Bar, GrowBar, Ring): dựng lại đúng một lần lúc thật sự được nhìn thấy,
/// để người xem thấy nó mọc. Chỉ gắn vào phần vẽ không giữ trạng thái riêng (dựng lại là mất @State bên trong).
struct MocLaiKhiThay: ViewModifier {
    let khoa: String
    @State private var lan = ""
    func body(content: Content) -> some View {
        content.id(lan).modifier(KhiCanVe(khoa: khoa) { lan = $0 })
    }
}

extension View {
    func veTuTrai(khoa: String) -> some View { modifier(VeTuTrai(khoa: khoa)) }
    func quetVong(khoa: String) -> some View { modifier(QuetVong(khoa: khoa)) }
    func mocLaiKhiThay(khoa: String) -> some View { modifier(MocLaiKhiThay(khoa: khoa)) }
}

/// Cho phần vẽ bên trong một hệ số 0 → 1, một lần cho mỗi `khoa`: cột mọc từ 0, cung tiến độ quét từ 12 giờ.
/// Hệ số chỉ nhân vào HÌNH lúc đang chạy (chiều cao cột, độ dài cung). Đứng yên luôn là 1, nên số, nhãn và trục không đổi.
struct TuVe<Content: View>: View {
    let khoa: String
    var lau: Double = BieuDoSong.lauCot
    var tre: Double = 0
    @ViewBuilder let content: (Double) -> Content
    @State private var t: CGFloat = 1
    var body: some View {
        content(Double(t))
            .modifier(KhiCanVe(khoa: khoa) { _ in BieuDoSong.chayTu0(lau: lau, tre: tre) { t = $0 } })
    }
}

// MARK: Kéo ngón tay xem số (D2)

/// Ô nhỏ hiện tại điểm đang chọn: "ngày hoặc giờ · số". Chuỗi số do biểu đồ đưa vào, đúng hàm Fmt của trục hoặc nhãn
/// biểu đồ đó, đã ẩn tiền nếu cần. Cùng dáng với ô của LineChart từ bản 28.
struct OSoChon: View {
    let nhan: String
    let so: String
    var body: some View {
        Text("\(nhan) · \(so)").font(.caption.weight(.bold)).monospacedDigit().foregroundStyle(Palette.ink)
            .padding(8).background(Palette.card, in: .rect(cornerRadius: 14))
    }
}

// MARK: Vành tròn chạm được (D3)

enum VanhChon {
    /// Độ nhô của phần đang chọn (pt).
    static let nho: CGFloat = 6
    /// Phần chứa giá trị cộng dồn `x` (toạ độ góc mà chartAngleSelection trả về). Phần âm hoặc bằng 0 không chiếm góc nào.
    static func phan(_ x: Double, trong giaTri: [Double]) -> Int? {
        guard x.isFinite, x >= 0 else { return nil }
        var tong = 0.0
        var cuoi: Int?
        for (i, v) in giaTri.enumerated() where v.isFinite && v > 0 {
            if x < tong + v { return i }
            tong += v
            cuoi = i
        }
        return cuoi
    }
    /// Phần đang chọn sau một lần chạm vào phần `i`: chạm lại chính phần đó, hoặc chạm ra ngoài mọi phần (nil), thì về tổng (nil).
    static func sauCham(_ chon: Int?, _ i: Int?) -> Int? {
        guard let i else { return nil }
        return chon == i ? nil : i
    }
    /// Độ dời của phần thứ `i` khi nhô ra `nho` pt theo hướng chính giữa phần đó (vành bắt đầu từ 12 giờ, theo chiều kim đồng hồ).
    /// Chỉ là hình: không đổi số nào của vành.
    static func doi(_ i: Int, trong giaTri: [Double]) -> CGSize {
        let duong = giaTri.map { $0.isFinite ? max(0, $0) : 0 }
        let tong = duong.reduce(0, +)
        guard tong > 0, duong.indices.contains(i) else { return .zero }
        let giua = (duong.prefix(i).reduce(0, +) + duong[i] / 2) / tong * 2 * Double.pi
        return CGSize(width: nho * CGFloat(sin(giua)), height: -nho * CGFloat(cos(giua)))
    }
    /// Phần chứa điểm chạm `diem` trong khung vuông cạnh `canh` của vành vẽ tay (bắt đầu từ 12 giờ, theo chiều kim đồng hồ).
    /// `giaTri` là số của từng phần theo đúng thứ tự vẽ. Chạm vào lỗ giữa hoặc ngoài vành: nil.
    static func phan(tai diem: CGPoint, canh: CGFloat, trong: CGFloat, ngoai: CGFloat, giaTri: [Double]) -> Int? {
        let dx = Double(diem.x - canh / 2), dy = Double(diem.y - canh / 2)
        let xa = (dx * dx + dy * dy).squareRoot()
        guard xa >= Double(trong), xa <= Double(ngoai) else { return nil }
        let tong = giaTri.reduce(0) { $0 + max(0, $1) }
        guard tong > 0 else { return nil }
        // Góc tính từ 12 giờ theo chiều kim đồng hồ, đổi ra phần của một vòng (0…1).
        var goc = atan2(dx, -dy) / (2 * Double.pi)
        if goc < 0 { goc += 1 }
        return phan(goc * tong, trong: giaTri)
    }
}

// MARK: Bảng xếp hạng và thanh tiến độ (D4)

private struct TreDongKey: EnvironmentKey { static let defaultValue: Double = 0 }
extension EnvironmentValues {
    /// Thanh của dòng này mọc trễ thêm bấy nhiêu giây (Bar và MocKhiHien đọc). Mặc định 0.
    var treDong: Double {
        get { self[TreDongKey.self] }
        set { self[TreDongKey.self] = newValue }
    }
}

private struct DongTruot<ID: Hashable>: ViewModifier {
    let ids: [ID]
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        content.animation(reduce ? nil : .easeInOut(duration: 0.35), value: ids)
    }
}

extension View {
    /// Dòng thứ `i` (từ 0) của bảng xếp hạng: thanh mọc trễ 0,03 giây mỗi dòng; từ dòng thứ 10 trở đi mọc cùng lúc với dòng thứ 10.
    func dongThu(_ i: Int) -> some View { environment(\.treDong, Double(min(max(0, i), 9)) * 0.03) }
    /// Gắn vào khung chứa các dòng (ForEach phải dùng mã dòng, không dùng số thứ tự). `ids` là mã các dòng theo đúng thứ tự
    /// đang hiện: thứ tự đổi (đổi tiêu chí, đổi kỳ) thì dòng trượt tới chỗ mới trong 0,35 giây thay vì nhảy. Không đổi thứ tự.
    func dongTruot<ID: Hashable>(_ ids: [ID]) -> some View { modifier(DongTruot(ids: ids)) }
}

/// Thanh tự vẽ (không dùng Bar) mọc từ 0 lúc dòng hiện ra, cùng nhịp với Bar, trễ theo `\.treDong`.
/// Hệ số chỉ nhân vào bề rộng lúc đang chạy; đứng yên là 1.
struct MocKhiHien<Content: View>: View {
    @ViewBuilder let content: (CGFloat) -> Content
    @State private var t: CGFloat = 0
    @Environment(\.treDong) private var tre
    @Environment(\.accessibilityReduceMotion) private var reduce
    var body: some View {
        content(reduce ? 1 : t)
            .onAppear {
                guard t < 1 else { return }
                if reduce { t = 1 } else { withAnimation(.spring(duration: 0.7, bounce: 0.15).delay(0.05 + tre)) { t = 1 } }
            }
    }
}

// MARK: Số lăn (D4, D5)

/// Như `.rolling` (Anim.swift) nhưng đứng yên lúc đang là khung xám (redacted): số chỉ lăn khi người xem đọc được nó.
struct SoLan: ViewModifier {
    let khoa: String
    @Environment(\.accessibilityReduceMotion) private var reduce
    @Environment(\.redactionReasons) private var xam
    func body(content: Content) -> some View {
        let tat = reduce || xam.contains(.placeholder)
        return content.contentTransition(tat ? .identity : .numericText()).animation(tat ? nil : Nhip.so, value: khoa)
    }
}
extension View {
    func soLan(_ khoa: String) -> some View { modifier(SoLan(khoa: khoa)) }
}
