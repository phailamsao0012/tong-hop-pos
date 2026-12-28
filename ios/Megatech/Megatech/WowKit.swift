import SwiftUI

// Bản 29 (plan docs/plans/2026-12-27-app-wow). Khối dùng chung cho các nhánh việc A–F.
// BẢN NHÁP CỦA ĐẦU NÃO: viết trên máy không có Xcode, CHƯA biên dịch. Tổ iOS chép vào ios/Megatech/Megatech/WowKit.swift,
// biên dịch, sửa cho chạy trên nhánh nền rồi mới chia nhánh. Giữ nguyên tên hàm để 5 nhánh gọi giống nhau.
// Không tạo formatter ở đây (chỉ nhận closure từ Fmt). Không đổi con số, cách tính, quyền xem.
// Thứ đã có sẵn thì dùng tiếp, không viết lại: Bar, .rolling, .reveal, Skeleton (Anim.swift), các kiểu nút có rung (Nut.swift).

// MARK: Nhịp

/// Nhịp chuyển động của bản 29. Hiệu ứng mới lấy từ đây để cả app một nhịp.
enum Nhip {
    /// Phản hồi tức thì (đổi màu, nháy nhẹ).
    static let nhanh = Animation.easeOut(duration: 0.18)
    /// Khối trồi lên, thẻ vào chỗ, dải ghim hiện ra.
    static let vua = Animation.spring(duration: 0.45, bounce: 0.12)
    /// Số lớn chạy lên lần đầu sau khi mở khoá hoặc đổi kỳ.
    static let soLanDau = Animation.timingCurve(0.16, 1, 0.3, 1, duration: 0.8)
    /// Số đổi khi tải lại cùng bộ lọc.
    static let so = Animation.snappy(duration: 0.45)
    /// Khối sau vào trễ hơn khối trước bấy nhiêu giây.
    static let buoc = 0.05
    /// Từ khối thứ 8 trở đi vào cùng lúc với khối thứ 8: cả màn xong trong khoảng 0,85 giây.
    static let toiDa = 7
}

// MARK: Số chạy lên

/// Chữ số đổi dần theo từng khung hình. Chỉ là hình ảnh trong lúc chạy; số cuối luôn là `so`.
private struct SoDangChay: View, Animatable {
    var x: Double
    let dang: (Double) -> String
    var animatableData: Double {
        get { x }
        set { x = newValue }
    }
    var body: some View { Text(dang(x)) }
}

/// Số chạy từ 0 lên `so` lần đầu hiện ra; lần sau `so` đổi thì chạy từ số đang hiện sang số mới.
/// Đổi `khoa` (kỳ, POS...): bản 32 thôi chạy lại từ 0, số đi thẳng từ số cũ tới số mới (xem chú thích onChange).
/// App đang khoá (AppLock.locked) thì giữ số 0 dưới màn che; vừa mở khoá mới chạy lên, lần mở khoá nào cũng vậy.
/// Lùi từ trang con về thì KHÔNG chạy lại. Giảm chuyển động: hiện thẳng số cuối.
/// Chỗ gọi tự lo ẩn tiền (thp_hide_money) và nhãn VoiceOver (đọc số cuối).
struct SoChay: View {
    let so: Double
    var khoa: String = ""
    let dang: (Double) -> String
    @State private var hien: Double = 0
    @State private var daChay = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    @Environment(AppLock.self) private var khoaApp: AppLock?
    private var dangKhoa: Bool { khoaApp?.locked == true }
    var body: some View {
        SoDangChay(x: reduce ? so : hien, dang: dang)
            .onAppear {
                if !daChay { chay(tuDau: true) } else if hien != so, !dangKhoa { hien = so }
            }
            // Bản 32 (Mac kiểm 28/12): đổi kỳ mà số đã nhớ sẵn thì `so` và `khoa` đổi cùng nhịp. Trước đây chạy hai hiệu ứng chồng nhau
            // (lên số mới, rồi về 0 và chạy lại); hiệu ứng SwiftUI cộng dồn nên số đi qua giá trị âm. Nay chỉ một hiệu ứng: từ số đang
            // hiện tới số mới. Chạy từ 0 chỉ còn lần đầu hiện ra và sau khi mở khoá app.
            .onChange(of: so) { _, _ in chay(tuDau: false) }
            .onChange(of: dangKhoa) { _, k in
                if k { hien = 0; daChay = false } else { chay(tuDau: true) }
            }
    }
    private func chay(tuDau: Bool) {
        guard !reduce else { hien = so; return }
        // Đang khoá: để sẵn số 0 (không ai thấy, màn che ở trên), mở khoá xong mới chạy.
        guard !dangKhoa else { hien = 0; daChay = false; return }
        if tuDau || !daChay {
            hien = 0
            withAnimation(Nhip.soLanDau) { hien = so }
        } else {
            withAnimation(Nhip.so) { hien = so }
        }
        daChay = true
    }
}

// MARK: Khối vào theo tầng

/// Khối trồi 14 pt và rõ dần; khối thứ `i` trễ `i × Nhip.buoc` giây. Chạy mỗi lần `khi` từ false thành true
/// (ví dụ `!lock.locked`: vừa mở khoá, lần nào mở khoá cũng vào lại). `khi` mặc định true: chạy đúng một lần lúc hiện ra.
/// Lúc `khi` là false khối ẩn sẵn, nên CHỈ gắn `khi` vào trạng thái mà lúc false màn đã bị che (app đang khoá).
/// Giảm chuyển động: luôn hiện, không chạy.
struct VaoTheoTang: ViewModifier {
    let i: Int
    let khi: Bool
    /// Lúc chờ vào, khối KHÔNG vô hình: mờ còn 30% và thấp hơn 14 pt. Nếu máy bận ngay lúc mới dựng trang
    /// (lần chạy thử đêm 27/12: khối vô hình đứng chờ gần 4 giây, trang trống) thì người xem vẫn thấy khung trang.
    /// Lúc đang khoá, cả trang đã nằm dưới màn khoá nên độ mờ này không lộ ra.
    @State private var hien = false
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        content
            .opacity(hien || reduce ? 1 : 0.3)
            .offset(y: hien || reduce ? 0 : 14)
            .onChange(of: khi, initial: true) { _, on in
                if !on {
                    if hien {
                        var dung = Transaction()
                        dung.disablesAnimations = true
                        withTransaction(dung) { hien = false }
                    }
                    return
                }
                guard !hien else { return }
                if reduce { hien = true; return }
                withAnimation(Nhip.vua.delay(Double(min(i, Nhip.toiDa)) * Nhip.buoc)) { hien = true }
            }
    }
}
extension View {
    func vaoTheoTang(_ i: Int, khi: Bool = true) -> some View { modifier(VaoTheoTang(i: i, khi: khi)) }
}

// MARK: Thẻ nở thành trang (iOS 18 trở lên; iOS 17 vẫn đẩy trang như cũ)

/// Trạm nở: nguồn (thẻ, ô) ghi mã của mình ngay lúc chạm; trang đích hỏi trạm lúc dựng.
/// Mã nguồn phải khác nhau giữa mọi nguồn đang cùng có mặt (kể cả ở tab khác đang giữ sẵn): đặt theo chỗ, ví dụ "tq-bo-phan-sale".
@MainActor enum TramNo {
    private static var cho: (ma: String, route: Route, luc: Date)?
    static func ghi(_ ma: String, _ route: Route) { cho = (ma, route, .now) }
    /// Mã của nguồn vừa chạm cho đúng route này trong 1 giây qua. Không xoá khi đọc (trang đích có thể được dựng hai lần).
    static func lay(_ route: Route) -> String? {
        guard let c = cho, c.route == route, Date.now.timeIntervalSince(c.luc) < 1 else { return nil }
        return c.ma
    }
}
private struct NoNamespaceKey: EnvironmentKey { static let defaultValue: Namespace.ID? = nil }
extension EnvironmentValues {
    /// Không gian tên của "thẻ nở thành trang", do appRoutes() đặt cho cả ngăn xếp.
    var noNamespace: Namespace.ID? {
        get { self[NoNamespaceKey.self] }
        set { self[NoNamespaceKey.self] = newValue }
    }
}
/// Gắn vào chính NavigationLink (sau buttonStyle), không gắn vào nhãn bên trong.
struct NguonNo: ViewModifier {
    let ma: String
    let route: Route
    @Environment(\.noNamespace) private var ns
    @ViewBuilder func body(content: Content) -> some View {
        if #available(iOS 18.0, *), let ns {
            content
                .matchedTransitionSource(id: ma, in: ns)
                .simultaneousGesture(TapGesture().onEnded { TramNo.ghi(ma, route) })
        } else {
            content
        }
    }
}
/// Gắn vào trang đích trong appRoutes(). Trang không do thẻ nào mở (dòng danh sách, đường dẫn, thông báo) thì đẩy trang như cũ.
struct DichNo: ViewModifier {
    @State private var ma: String?
    @Environment(\.noNamespace) private var ns
    @MainActor init(route: Route) { _ma = State(initialValue: TramNo.lay(route)) }
    @ViewBuilder func body(content: Content) -> some View {
        if #available(iOS 18.0, *), let ns, let ma {
            content.navigationTransition(.zoom(sourceID: ma, in: ns))
        } else {
            content
        }
    }
}
extension View {
    func nguonNo(_ ma: String, _ route: Route) -> some View { modifier(NguonNo(ma: ma, route: route)) }
    func dichNo(_ route: Route) -> some View { modifier(DichNo(route: route)) }
}
// Cách nối trong Shared.swift (nhánh B làm): đổi appRoutes() thành ViewModifier có @Namespace riêng cho mỗi ngăn xếp:
//   struct AppRoutes: ViewModifier {
//       @Namespace private var no
//       func body(content: Content) -> some View {
//           content.environment(\.noNamespace, no)
//               .navigationDestination(for: Route.self) { r in
//                   dich(r).dichNo(r).environment(\.noNamespace, no)   // trang đã đẩy không thừa hưởng environment của trang gốc
//               }
//       }
//   }

// MARK: Số chính ghim lên đầu khi cuộn

/// Số chính của trang gốc, hiện ở dải ghim khi thẻ xanh đã cuộn khuất dưới đầu màn.
/// Luôn ghi đủ: số gì (`nhan`) và tính trong phạm vi nào (`phamVi`: kỳ và POS đang lọc).
struct SoGhim: Equatable {
    let nhan: String
    let so: String
    let phamVi: String
    var tien = true
}
struct SoGhimKey: PreferenceKey {
    static var defaultValue: SoGhim? = nil
    static func reduce(value: inout SoGhim?, nextValue: () -> SoGhim?) { value = value ?? nextValue() }
}
private struct NguongGhimKey: EnvironmentKey { static let defaultValue: CGFloat = 110 }
extension EnvironmentValues {
    /// Toạ độ y (tính từ đỉnh màn) của mép dưới đầu màn. Khung trang (TabPage, DeptPage...) đo rồi đặt.
    var nguongGhim: CGFloat {
        get { self[NguongGhimKey.self] }
        set { self[NguongGhimKey.self] = newValue }
    }
}
private struct GhimKhiCuon: ViewModifier {
    let s: SoGhim?
    @Environment(\.nguongGhim) private var nguong
    func body(content: Content) -> some View {
        content.background {
            GeometryReader { g in
                // Chỉ đổi giá trị lúc mép dưới thẻ đi qua ngưỡng, nên khung trang không vẽ lại theo từng khung hình cuộn.
                Color.clear.preference(key: SoGhimKey.self, value: g.frame(in: .global).maxY < nguong ? s : nil)
            }
        }
    }
}
extension View {
    /// Gắn vào thẻ xanh của trang gốc. `s` = nil khi chưa có số (đang tải, lỗi): không ghim gì.
    func ghimKhiCuon(_ s: SoGhim?) -> some View { modifier(GhimKhiCuon(s: s)) }
}
/// Dải ghim: một dòng nổi ngay dưới đầu màn. Khung trang đặt bằng overlay (không dùng safeAreaInset: đổi lề sẽ làm trang giật).
struct DaiSoGhim: View {
    let s: SoGhim
    var veDau: () -> Void = {}
    @AppStorage("thp_hide_money") private var hide = false
    var body: some View {
        Button(action: veDau) {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(s.nhan).coChu(13, .semibold).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(s.phamVi).coChu(11.5).foregroundStyle(Palette.muted).lineLimit(1)
                }
                Spacer(minLength: 8)
                Text(s.tien && hide ? "•••••" : s.so)
                    .coChu(20, .bold, design: .rounded).monospacedDigit()
                    .foregroundStyle(Palette.mtBrandPrimary).lineLimit(1).minimumScaleFactor(0.7)
            }
            .padding(.horizontal, 14).frame(height: 46)
            .background(.ultraThinMaterial, in: .rect(cornerRadius: 16, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(.white.opacity(0.45), lineWidth: 0.5) }
            .shadow(color: Color(hex: 0x0A2A15).opacity(0.10), radius: 10, y: 4)
        }
        .buttonStyle(.bam)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(s.nhan), \(s.phamVi), \(s.tien && hide ? "ẩn số" : s.so)")
        .accessibilityHint("Chạm để về đầu trang")
    }
}

// MARK: Vệt sáng báo số vừa cập nhật

/// Một vệt sáng quét qua thẻ đúng một lượt mỗi khi `nhip` đổi (số vừa về). Không lặp, không chạy nền.
/// Đặt trong phần nền của thẻ, trước clipShape, để vệt bị cắt theo góc bo. Giảm chuyển động: không quét.
struct VetSangMotLuot: ViewModifier {
    let nhip: Int
    @State private var x: CGFloat = -0.7
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        content.overlay {
            GeometryReader { g in
                LinearGradient(colors: [.clear, .white.opacity(0.20), .clear], startPoint: .leading, endPoint: .trailing)
                    .frame(width: g.size.width * 0.42, height: g.size.height * 1.6)
                    .rotationEffect(.degrees(16))
                    .offset(x: x * g.size.width, y: -g.size.height * 0.3)
            }
            .allowsHitTesting(false).accessibilityHidden(true)
        }
        .onChange(of: nhip) { _, _ in
            guard !reduce else { return }
            x = -0.7
            withAnimation(.easeInOut(duration: 0.9)) { x = 1.4 }
        }
    }
}
extension View {
    func vetSangMotLuot(_ nhip: Int) -> some View { modifier(VetSangMotLuot(nhip: nhip)) }
}
