import SwiftUI

// Bộ nút bản 23 (plan 2026-12-23-nut-icon-app, mục A4). Ấn xuống 0,12 giây, nhả bật lò xo 0,35 giây.
// Bật "Giảm chuyển động" thì chỉ đổi màu, không co. Rung nhẹ ở nút chính, nút tròn; rung "xong"/"lỗi" do chỗ gọi báo bằng NutTrangThai.

/// Cách co khi ấn, dùng chung cho mọi kiểu nút.
private struct CoKhiAn: ViewModifier {
    let an: Bool
    var co: CGFloat = 0.96
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View {
        content.scaleEffect(an && !reduce ? co : 1)
            .animation(reduce ? nil : an ? .easeOut(duration: 0.12) : .spring(duration: 0.35, bounce: 0.4), value: an)
    }
}

/// Trạng thái nút đang chạy: giữ bề rộng, chữ đổi thành vòng quay rồi dấu tích 0,9 giây; không bấm được hai lần.
enum NutTrangThai: Equatable { case yen, dangChay, xong, loi }

private struct NhanNut: View {
    let title: String
    var icon: String?
    var trangThai: NutTrangThai
    var body: some View {
        ZStack {
            HStack(spacing: 8) {
                if let icon { Ico(icon) }
                Text(title).lineLimit(1).minimumScaleFactor(0.8)
            }.opacity(trangThai == .yen || trangThai == .loi ? 1 : 0)
            if trangThai == .dangChay { ProgressView().tint(.white) }
            if trangThai == .xong { Image(systemName: "checkmark").font(.system(size: 17, weight: .bold)).transition(.scale.combined(with: .opacity)) }
        }
        .animation(.easeOut(duration: 0.2), value: trangThai)
    }
}

/// Nút chính: viên thuốc cao 50, xanh logo, chữ trắng 16 đậm, bóng xanh nhẹ. Mỗi màn tối đa một nút.
struct NutChinhStyle: ButtonStyle {
    var full = true
    var cao: CGFloat = 50
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 16, weight: .bold)).foregroundStyle(.white)
            .padding(.horizontal, 20)
            .frame(maxWidth: full ? .infinity : nil, minHeight: cao)
            .background(configuration.isPressed ? Palette.chinhAn : Palette.mtBrandPrimary, in: .capsule)
            .shadow(color: Palette.mtBrandPrimary.opacity(enabled ? 0.28 : 0), radius: 10, y: 6)
            .opacity(enabled ? 1 : 0.42)
            .contentShape(.capsule)
            .modifier(CoKhiAn(an: configuration.isPressed))
            .sensoryFeedback(.impact(weight: .light), trigger: configuration.isPressed) { _, p in p }
    }
}

/// Nút phụ: cao 50 (nhỏ 38), nền xanh nhạt, chữ xanh đậm.
struct NutPhuStyle: ButtonStyle {
    var full = true
    var nho = false
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: nho ? 14 : 16, weight: .semibold)).foregroundStyle(Palette.chuPhu)
            .padding(.horizontal, nho ? 14 : 20)
            .frame(maxWidth: full ? .infinity : nil, minHeight: nho ? 38 : 50)
            .background(configuration.isPressed ? Palette.phuAn : Palette.oHinh, in: .capsule)
            .opacity(enabled ? 1 : 0.42)
            .frame(minHeight: 44)
            .contentShape(.capsule)
            .modifier(CoKhiAn(an: configuration.isPressed))
    }
}

/// Nút xoá: nền trắng, viền đỏ mờ, chữ đỏ. Đứng riêng cuối trang.
struct NutXoaStyle: ButtonStyle {
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 16, weight: .semibold)).foregroundStyle(Palette.baoA)
            .padding(.horizontal, 20)
            .frame(maxWidth: .infinity, minHeight: 50)
            .background(configuration.isPressed ? Palette.oBao : Palette.mtSurfaceCard, in: .capsule)
            .overlay { Capsule().strokeBorder(Palette.baoA.opacity(0.28), lineWidth: 1) }
            .opacity(enabled ? 1 : 0.42)
            .contentShape(.capsule)
            .modifier(CoKhiAn(an: configuration.isPressed))
    }
}

/// Nút tròn trắng 44: đi lại, công cụ (tìm, thêm, chuông).
struct NutTronStyle: ButtonStyle {
    var co: CGFloat = 44
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 18, weight: .medium)).foregroundStyle(Palette.ink)
            .frame(width: co, height: co)
            .background(configuration.isPressed ? Palette.dongAn : Palette.mtSurfaceCard, in: .circle)
            .modifier(BongNhe())
            .opacity(enabled ? 1 : 0.42)
            .contentShape(.circle)
            .modifier(CoKhiAn(an: configuration.isPressed))
            .sensoryFeedback(.impact(weight: .light), trigger: configuration.isPressed) { _, p in p }
    }
}

/// Hai nút tròn cạnh nhau gộp thành một viên trắng.
struct CumNutTron<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        HStack(spacing: 0) { content.buttonStyle(NutTronTrong()) }
            .padding(.horizontal, 2)
            .background(Palette.mtSurfaceCard, in: .capsule)
            .modifier(BongNhe())
    }
}
/// Nút trong cụm: không nền riêng, ấn thì tô nhạt.
struct NutTronTrong: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 18, weight: .medium)).foregroundStyle(Palette.ink)
            .frame(width: 44, height: 44)
            .background(configuration.isPressed ? Palette.dongAn : .clear, in: .circle)
            .contentShape(.circle)
            .modifier(CoKhiAn(an: configuration.isPressed))
            .sensoryFeedback(.impact(weight: .light), trigger: configuration.isPressed) { _, p in p }
    }
}

/// Nút nhanh: hình 52 bo 18 nền xanh nhạt, chữ 12,5 dưới. chinh = việc chính hoặc đang bật: nền xanh, hình trắng.
struct NutNhanh: View {
    let title: String
    let icon: String
    var chinh = false
    var bao = false
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            NutNhanhNhan(title: title, icon: icon, chinh: chinh, bao: bao)
        }.buttonStyle(NutNhanhStyle())
            .accessibilityLabel(title)
    }
}
struct NutNhanhNhan: View {
    let title: String
    let icon: String
    var chinh = false
    var bao = false
    @Environment(\.nutDangAn) private var an
    @Environment(\.accessibilityReduceMotion) private var reduce
    var body: some View {
        VStack(spacing: 7) {
            Group {
                if chinh { Ico(icon, kieu: .dac).foregroundStyle(.white) }
                else { Ico(icon, kieu: .haiMau).soMau(bao ? Palette.baoA : Palette.hinhA, bao ? Palette.baoB : Palette.hinhB) }
            }
            .font(.system(size: 22))
            .frame(width: 52, height: 52)
            .background(chinh ? Palette.mtBrandPrimary : bao ? Palette.oBao : (an ? Palette.phuAn : Palette.oHinh), in: .rect(cornerRadius: 18, style: .continuous))
            .scaleEffect(an && !reduce ? 0.94 : 1)
            .animation(reduce ? nil : an ? .easeOut(duration: 0.12) : .spring(duration: 0.35, bounce: 0.4), value: an)
            Text(title).font(.system(size: 12.5, weight: .medium)).foregroundStyle(Palette.ink)
                .lineLimit(2).multilineTextAlignment(.center).minimumScaleFactor(0.85)
        }.frame(maxWidth: .infinity).contentShape(.rect)
    }
}
private struct NutDangAnKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues { var nutDangAn: Bool { get { self[NutDangAnKey.self] } set { self[NutDangAnKey.self] = newValue } } }
/// Kiểu cho nút nhanh và ô lưới: hình co 0,94, chữ đứng yên (nhãn tự đọc nutDangAn).
struct NutNhanhStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.environment(\.nutDangAn, configuration.isPressed)
            .sensoryFeedback(.impact(weight: .light), trigger: configuration.isPressed) { _, p in p }
    }
}

/// Viên lọc cao 40: nền nhạt; đang chọn xanh đậm chữ trắng.
struct Vien: View {
    let title: String
    var on = false
    var icon: String? = nil
    var body: some View {
        HStack(spacing: 6) {
            if let icon { Ico(icon) }
            Text(title).lineLimit(1)
        }
        .font(.system(size: 14.5, weight: on ? .semibold : .medium))
        .foregroundStyle(on ? Color.white : Palette.ink)
        .padding(.horizontal, 16).frame(minHeight: 40)
        .background(on ? Palette.mtBrandPrimary : Palette.vien, in: .capsule)
        .frame(minHeight: 44).contentShape(.capsule)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Phím hỏi (phòng bot): cao 50 bo 18, hình 21 và chữ 14,5.
struct PhimHoiStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 14.5, weight: .semibold)).foregroundStyle(Palette.chuPhu)
            .padding(.horizontal, 14)
            .frame(maxWidth: .infinity, minHeight: 50)
            .background(configuration.isPressed ? Palette.phuAn : Palette.phimHoi, in: .rect(cornerRadius: 18, style: .continuous))
            .contentShape(.rect(cornerRadius: 18))
    }
}

/// Phím số (khoá app): cao 62, viên thuốc, số 27.
struct PhimSoStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 27, weight: .regular, design: .rounded)).foregroundStyle(Palette.ink)
            .frame(maxWidth: .infinity, minHeight: 62)
            .background(configuration.isPressed ? Palette.phuAn : Palette.vien, in: .capsule)
            .contentShape(.capsule)
            .sensoryFeedback(.impact(weight: .light), trigger: configuration.isPressed) { _, p in p }
    }
}

/// Dòng bấm được: cao tối thiểu 56, ấn thì tô nền nhạt, không co.
struct DongBamStyle: ButtonStyle {
    var cao: CGFloat = 56
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .frame(minHeight: cao)
            .background(configuration.isPressed ? Palette.dongAn : .clear)
            .contentShape(.rect)
    }
}

/// Thẻ bấm được (thẻ số, thẻ bộ phận): co 0,97.
struct TheBamStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.contentShape(.rect)
            .modifier(CoKhiAn(an: configuration.isPressed, co: 0.97))
    }
}

/// Chỗ bấm trơn (chữ, ảnh trong thẻ…): chỉ mờ nhẹ khi ấn. Thay cho .plain.
struct BamStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.opacity(configuration.isPressed ? 0.6 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

extension ButtonStyle where Self == NutChinhStyle { static var nutChinh: NutChinhStyle { NutChinhStyle() } }
extension ButtonStyle where Self == NutPhuStyle { static var nutPhu: NutPhuStyle { NutPhuStyle() } }
extension ButtonStyle where Self == NutXoaStyle { static var nutXoa: NutXoaStyle { NutXoaStyle() } }
extension ButtonStyle where Self == NutTronStyle { static var nutTron: NutTronStyle { NutTronStyle() } }
extension ButtonStyle where Self == DongBamStyle { static var dongBam: DongBamStyle { DongBamStyle() } }
extension ButtonStyle where Self == TheBamStyle { static var theBam: TheBamStyle { TheBamStyle() } }
extension ButtonStyle where Self == BamStyle { static var bam: BamStyle { BamStyle() } }

/// Nút chính có trạng thái chạy: gọi việc async, quay vòng, xong thì dấu tích 0,9 giây và rung "xong"; lỗi rung "lỗi".
struct NutChay: View {
    let title: String
    var icon: String? = nil
    var kieu: Kieu = .chinh
    var lyDoTat: String? = nil
    let action: () async -> Bool
    enum Kieu { case chinh, phu }
    @State private var tt: NutTrangThai = .yen
    var body: some View {
        VStack(spacing: 6) {
            Button {
                guard tt == .yen || tt == .loi else { return }
                tt = .dangChay
                Task {
                    let ok = await action()
                    tt = ok ? .xong : .loi
                    if ok { try? await Task.sleep(for: .milliseconds(900)); tt = .yen }
                }
            } label: { NhanNut(title: title, icon: icon, trangThai: tt) }
            .modifier(KieuNutChay(kieu: kieu))
            .disabled(lyDoTat != nil)
            .sensoryFeedback(trigger: tt) { _, moi in moi == .xong ? .success : moi == .loi ? .error : nil }
            .accessibilityValue(tt == .dangChay ? "Đang chạy" : "")
            if let lyDoTat { Text(lyDoTat).font(.footnote).foregroundStyle(Palette.muted).multilineTextAlignment(.center) }
        }
    }
}
private struct KieuNutChay: ViewModifier {
    let kieu: NutChay.Kieu
    func body(content: Content) -> some View {
        switch kieu {
        case .chinh: content.buttonStyle(.nutChinh)
        case .phu: content.buttonStyle(.nutPhu)
        }
    }
}

/// Bóng nhẹ của thẻ trắng và nút tròn (nền sáng), nền tối không bóng.
struct BongNhe: ViewModifier {
    @Environment(\.colorScheme) private var scheme
    func body(content: Content) -> some View {
        content.shadow(color: scheme == .dark ? .clear : Color(red: 0x0C / 255, green: 0x32 / 255, blue: 0x1C / 255).opacity(0.10), radius: 8, y: 4)
    }
}

/// Ô nhập bản 23 (mục A5): cao 52, bo 18, nền trắng, viền xanh 2 px khi đang gõ.
struct ONhap: ViewModifier {
    var dangGo: Bool
    func body(content: Content) -> some View {
        content
            .font(.system(size: 16))
            .padding(.horizontal, 16).frame(minHeight: 52)
            .background(Palette.mtSurfaceCard, in: .rect(cornerRadius: 18, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(dangGo ? Palette.mtBrandPrimary : Palette.mtRowDivider, lineWidth: dangGo ? 2 : 1) }
            .animation(.easeOut(duration: 0.15), value: dangGo)
    }
}
extension View {
    func oNhap(_ dangGo: Bool = false) -> some View { modifier(ONhap(dangGo: dangGo)) }
    /// Phím số có thanh "Xong" phía trên.
    func phimSoCoXong() -> some View {
        toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Xong") { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) }
                    .fontWeight(.semibold)
            }
        }
    }
}
