import SwiftUI
import UIKit

// MARK: - Bản 23 mục B: thao tác vuốt, bấm giữ, hoàn tác

/// Thanh nhỏ "Đã … · Hoàn tác" hiện 5 giây sau một thao tác hoàn tác được (vuốt hết cỡ, tắt báo…).
@MainActor @Observable final class HoanTac {
    static let shared = HoanTac()
    struct Tin: Identifiable {
        let id = UUID()
        let chu: String
        let lai: (() -> Void)?
    }
    var tin: Tin?

    func bao(_ chu: String, lai: (() -> Void)? = nil) {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        withAnimation(.spring(duration: 0.3)) { tin = Tin(chu: chu, lai: lai) }
    }
}

private struct ThanhHoanTac: ViewModifier {
    @State private var ht = HoanTac.shared
    var day: CGFloat
    func body(content: Content) -> some View {
        content.overlay(alignment: .bottom) {
            if let t = ht.tin {
                HStack(spacing: 14) {
                    Text(t.chu).coChu(14.5, .medium).foregroundStyle(.white).lineLimit(2)
                    Spacer(minLength: 0)
                    if let lai = t.lai {
                        Button {
                            lai()
                            withAnimation { ht.tin = nil }
                        } label: {
                            Text("Hoàn tác").coChu(14.5, .bold).foregroundStyle(Palette.accent)
                                .frame(minWidth: 44, minHeight: 44).contentShape(.rect)
                        }
                        .buttonStyle(.bam)
                    }
                }
                .padding(.leading, 18).padding(.trailing, 10)
                .frame(minHeight: 52)
                .background(Color(hex: 0x16241D), in: .rect(cornerRadius: 16, style: .continuous))
                .shadow(color: .black.opacity(0.18), radius: 10, y: 4)
                .padding(.horizontal, 14).padding(.bottom, day)
                .transition(.move(edge: .bottom).combined(with: .opacity))
                .task(id: t.id) {
                    try? await Task.sleep(for: .seconds(5))
                    if ht.tin?.id == t.id { withAnimation { ht.tin = nil } }
                }
                .accessibilityElement(children: .contain)
                .accessibilityAddTraits(.isStaticText)
            }
        }
    }
}

extension View {
    /// Đặt thanh Hoàn tác ở đáy màn; `day` là khoảng cách tới đáy (chừa thanh mục).
    func thanhHoanTac(day: CGFloat = 96) -> some View { modifier(ThanhHoanTac(day: day)) }
}

// MARK: - Vuốt hàng trong ScrollView (không phải List)

/// Một nút lộ ra khi vuốt hàng.
struct NutVuot: Identifiable {
    let id = UUID()
    let ten: String
    let icon: String
    var mau: Color = Palette.mtBrandPrimary
    let lam: () -> Void
}

/// Vuốt ngang một hàng trong ScrollView để lộ nút, như swipeActions của List.
/// `phai`: nút lộ khi vuốt sang phải (nằm bên trái). `trai`: nút lộ khi vuốt sang trái (nằm bên phải).
/// Không có vuốt hết cỡ: mọi việc ở đây là bấm nút. Cần iOS 18 (kéo ngang không chặn cuộn dọc); iOS 17 chỉ còn bấm giữ.
private struct VuotHang: ViewModifier {
    let phai: [NutVuot]
    let trai: [NutVuot]
    @State private var dx: CGFloat = 0
    @State private var goc: CGFloat = 0
    /// Lần kéo này là ngang (nil: chưa rõ).
    @State private var ngang: Bool?
    private let rongNut: CGFloat = 76

    func body(content: Content) -> some View {
        if #available(iOS 18.0, *) {
            content
                // Đang mở nút: bấm vào hàng thì đóng lại, không mở trang.
                .overlay { if dx != 0 { Color.clear.contentShape(.rect).onTapGesture { dong() } } }
                .offset(x: dx)
                .background(alignment: .leading) { if dx > 0 { hangNut(phai, ben: .leading) } }
                .background(alignment: .trailing) { if dx < 0 { hangNut(trai, ben: .trailing) } }
                .clipped()
                .simultaneousGesture(
                    DragGesture(minimumDistance: 14)
                        .onChanged { g in
                            if ngang == nil { ngang = abs(g.translation.width) > abs(g.translation.height) * 1.3 }
                            if ngang == true { doi(g.translation.width) }
                        }
                        .onEnded { g in
                            if ngang == true { xong(g.velocity.width) }
                            ngang = nil
                        }
                )
                .accessibilityActions {
                    ForEach(phai + trai) { n in Button(n.ten) { n.lam() } }
                }
        } else {
            content.accessibilityActions {
                ForEach(phai + trai) { n in Button(n.ten) { n.lam() } }
            }
        }
    }

    private func hangNut(_ nut: [NutVuot], ben: HorizontalAlignment) -> some View {
        HStack(spacing: 0) {
            ForEach(nut) { n in
                Button {
                    dong()
                    n.lam()
                } label: {
                    VStack(spacing: 5) {
                        Ico(n.icon, kieu: .net).coChu(19)
                        Text(n.ten).coChu(12, .semibold).lineLimit(1).minimumScaleFactor(0.7)
                    }
                    .foregroundStyle(.white)
                    .frame(width: rongNut).frame(maxHeight: .infinity)
                    .background(n.mau)
                    .contentShape(.rect)
                }
                .buttonStyle(.bam)
            }
        }
        .frame(width: CGFloat(nut.count) * rongNut)
    }

    private func doi(_ t: CGFloat) {
        var x = goc + t
        let maxP = CGFloat(phai.count) * rongNut, maxT = CGFloat(trai.count) * rongNut
        if x > 0 { x = phai.isEmpty ? 0 : (x > maxP ? maxP + (x - maxP) * 0.25 : x) }
        if x < 0 { x = trai.isEmpty ? 0 : (x < -maxT ? -maxT + (x + maxT) * 0.25 : x) }
        dx = x
    }

    private func xong(_ vx: CGFloat) {
        let maxP = CGFloat(phai.count) * rongNut, maxT = CGFloat(trai.count) * rongNut
        let dich: CGFloat
        if dx > 0 { dich = (dx > maxP * 0.45 || vx > 600) && vx > -300 ? maxP : 0 }
        else if dx < 0 { dich = (-dx > maxT * 0.45 || vx < -600) && vx < 300 ? -maxT : 0 }
        else { dich = 0 }
        if dich != 0 && goc == 0 { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
        withAnimation(.spring(duration: 0.3, bounce: 0.12)) { dx = dich }
        goc = dich
    }

    private func dong() {
        withAnimation(.spring(duration: 0.28)) { dx = 0 }
        goc = 0
    }
}

extension View {
    /// Bản 23 (B): vuốt hàng trong ScrollView.
    /// Đặt bên trong nhãn của NavigationLink/Button: đặt bên ngoài thì nút nuốt mất cử chỉ kéo. `phai` lộ khi vuốt sang phải, `trai` lộ khi vuốt sang trái.
    func vuotHang(phai: [NutVuot] = [], trai: [NutVuot] = []) -> some View {
        modifier(VuotHang(phai: phai, trai: trai))
    }
}

// MARK: - Hé hàng đầu một lần

/// Lần đầu mở danh sách tin nhắn trên máy này: hàng đầu hé sang trái một lần để thấy có thể vuốt.
enum HeVuot {
    private static let khoa = "b23_da_he_vuot_tin_nhan"
    static var daHe: Bool {
        get {
            #if DEBUG
            if ProcessInfo.processInfo.environment["MEGATECH_HE_VUOT"] == "1" { return false }
            #endif
            return UserDefaults.standard.bool(forKey: khoa)
        }
        set { UserDefaults.standard.set(newValue, forKey: khoa) }
    }
}

// MARK: - Hàng đơn: vuốt trái chép mã; bấm giữ chép mã, mở khách, chuyển tiếp

private struct ThaoTacDon: ViewModifier {
    let o: API.OrderRow
    @Environment(AppNav.self) private var nav: AppNav?
    @State private var chuyen = false

    func body(content: Content) -> some View {
        content
            .vuotHang(trai: [NutVuot(ten: "Chép mã", icon: "doc.on.doc", lam: chepMa)])
            .contextMenu {
                Button { chepMa() } label: { Label("Chép mã đơn", so: "doc.on.doc") }
                if let nav, let p = o.phone, !p.isEmpty {
                    Button { nav.push(.customer(posId: o.posId, phone: p)) } label: { Label("Mở khách", so: "person.crop.circle") }
                }
                Button { chuyen = true } label: { Label("Chuyển tiếp vào chat", so: "arrowshape.turn.up.right") }
            }
            .sheet(isPresented: $chuyen) { ChuyenDonSheet(orderId: o.id) }
    }

    private func chepMa() {
        UIPasteboard.general.string = o.orderId
        HoanTac.shared.bao("Đã chép mã đơn #\(o.orderId)")
    }
}

/// Tải chi tiết đơn rồi mở bảng gửi đơn vào chat sẵn có.
private struct ChuyenDonSheet: View {
    let orderId: String
    @State private var d: API.OrderDetail?
    @State private var loi: String?
    var body: some View {
        Group {
            if let d {
                SendOrderToChatSheet(orderDetail: d)
            } else if let loi {
                StateView(error: loi) { await tai() }.padding(MT.gutter)
            } else {
                VStack(spacing: 12) { Skeleton(height: 60); Skeleton(height: 220) }.padding(MT.gutter)
            }
        }
        .task { await tai() }
    }
    private func tai() async {
        loi = nil
        do { d = try await API.orderDetail(id: orderId) } catch { loi = LoadError.text(error) ?? "Chưa tải được đơn" }
    }
}

extension View {
    /// Bản 23 (B): thao tác trên một hàng đơn.
    func thaoTacDon(_ o: API.OrderRow) -> some View { modifier(ThaoTacDon(o: o)) }
}
