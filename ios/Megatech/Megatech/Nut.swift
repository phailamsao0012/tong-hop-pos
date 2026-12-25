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
    /// Màu vòng quay và dấu tích: trắng trên nút chính, xanh đậm trên nút phụ.
    var mau: Color = .white
    var body: some View {
        ZStack {
            HStack(spacing: 8) {
                if let icon { Ico(icon) }
                Text(title).lineLimit(1).minimumScaleFactor(0.8)
            }.opacity(trangThai == .yen || trangThai == .loi ? 1 : 0)
            if trangThai == .dangChay { ProgressView().tint(mau) }
            if trangThai == .xong { Image(systemName: "checkmark").coChu(17, .bold).transition(.scale.combined(with: .opacity)) }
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
            .coChu(16, .bold).foregroundStyle(enabled ? Color.white : Palette.muted)
            .padding(.horizontal, 20)
            .frame(maxWidth: full ? .infinity : nil, minHeight: cao)
            // Kiểm D5: nút tắt nền vien, chữ muted, không bóng (không làm mờ cả nút để chữ vẫn đọc được).
            .background(!enabled ? Palette.vien : configuration.isPressed ? Palette.chinhAn : Palette.mtBrandPrimary, in: .rect(cornerRadius: MT.rNut, style: .continuous))
            .shadow(color: Palette.mtBrandPrimary.opacity(enabled ? 0.28 : 0), radius: 10, y: 6)
            .contentShape(.rect(cornerRadius: MT.rNut))
            .modifier(CoKhiAn(an: configuration.isPressed))
            .sensoryFeedback(.impact(weight: .light), trigger: configuration.isPressed) { _, p in p }
    }
}

/// Nút phụ: cao 50 (nhỏ 38), nền xanh nhạt, chữ xanh đậm.
struct NutPhuStyle: ButtonStyle {
    var full = true
    var nho = false
    /// Cao riêng (vd. 46 ở chân thẻ báo cáo); không đặt thì 50, nhỏ 38.
    var cao: CGFloat? = nil
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: nho ? 14 : 16, weight: .semibold)).foregroundStyle(enabled ? Palette.chuPhu : Palette.muted)
            .padding(.horizontal, nho ? 14 : 20)
            .frame(maxWidth: full ? .infinity : nil, minHeight: cao ?? (nho ? 38 : 50))
            .background(!enabled ? Palette.vien : configuration.isPressed ? Palette.phuAn : Palette.oHinh, in: .rect(cornerRadius: MT.rNut, style: .continuous))
            .frame(minHeight: 44)
            .contentShape(.rect(cornerRadius: MT.rNut))
            .modifier(CoKhiAn(an: configuration.isPressed))
    }
}

/// Nút xoá: nền trắng, viền đỏ mờ, chữ đỏ. Đứng riêng cuối trang.
struct NutXoaStyle: ButtonStyle {
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .coChu(16, .semibold).foregroundStyle(Palette.baoA)
            .padding(.horizontal, 20)
            .frame(maxWidth: .infinity, minHeight: 50)
            .background(configuration.isPressed ? Palette.oBao : Palette.mtSurfaceCard, in: .rect(cornerRadius: MT.rNut, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: MT.rNut, style: .continuous).strokeBorder(Palette.baoA.opacity(0.28), lineWidth: 1) }
            .opacity(enabled ? 1 : 0.42)
            .contentShape(.rect(cornerRadius: MT.rNut))
            .modifier(CoKhiAn(an: configuration.isPressed))
    }
}

/// Nút tròn trắng 44: đi lại, công cụ (tìm, thêm, chuông).
struct NutTronStyle: ButtonStyle {
    var co: CGFloat = 44
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .coChu(18, .medium).foregroundStyle(Palette.ink)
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
            .background(Palette.mtSurfaceCard, in: .rect(cornerRadius: MT.rNut, style: .continuous))
            .modifier(BongNhe())
    }
}
/// Nút trong cụm: không nền riêng, ấn thì tô nhạt.
struct NutTronTrong: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .coChu(18, .medium).foregroundStyle(Palette.ink)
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
            .coChu(22)
            .frame(width: 52, height: 52)
            .background(chinh ? (an ? Palette.chinhAn : Palette.mtBrandPrimary) : bao ? Palette.oBao : (an ? Palette.phuAn : Palette.oHinh), in: .rect(cornerRadius: 18, style: .continuous))
            .scaleEffect(an && !reduce ? 0.94 : 1)
            .animation(reduce ? nil : an ? .easeOut(duration: 0.12) : .spring(duration: 0.35, bounce: 0.4), value: an)
            Text(title).coChu(12.5, .medium).foregroundStyle(Palette.ink)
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
        .background(on ? Palette.mtBrandPrimary : Palette.card, in: .rect(cornerRadius: MT.rO, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: MT.rO, style: .continuous).strokeBorder(on ? Color.clear : Palette.vienO, lineWidth: 1.5) }
        .frame(minHeight: 44).contentShape(.rect)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Phím hỏi (phòng bot): cao 50 bo 18, hình 21 và chữ 14,5.
struct PhimHoiStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .coChu(14.5, .semibold).foregroundStyle(Palette.chuPhu)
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
            .coChu(27, .regular, design: .rounded).foregroundStyle(Palette.ink)
            .frame(maxWidth: 120, minHeight: 62)
            .background(configuration.isPressed ? Palette.phuAn : Palette.vien, in: .rect(cornerRadius: 18, style: .continuous))
            .contentShape(.rect(cornerRadius: 18))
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
            } label: { NhanNut(title: title, icon: icon, trangThai: tt, mau: kieu == .chinh ? .white : Palette.chuPhu) }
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
        content.compositingGroup().shadow(color: scheme == .dark ? .clear : Color(red: 0x0C / 255, green: 0x32 / 255, blue: 0x1C / 255).opacity(0.10), radius: 8, y: 4)
    }
}

/// Ô nhập bản 23 (mục A5): cao 52, bo 18, nền trắng, viền xanh 2 px khi đang gõ.
struct ONhap: ViewModifier {
    var dangGo: Bool
    func body(content: Content) -> some View {
        content
            .coChu(16)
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


/// Chênh lệch đọc từ chữ ("+18 tr", "−3 tr", "0"): 1 tăng, -1 giảm, 0 không đổi (không vẽ mũi tên, không đọc "tăng").
func chieuChenh(_ text: String) -> Int {
    let t = text.trimmingCharacters(in: .whitespaces)
    let digits = t.filter(\.isNumber)
    if digits.isEmpty || digits.allSatisfy({ $0 == "0" }) { return 0 }
    return t.hasPrefix("-") || t.hasPrefix("−") ? -1 : 1
}

/// Cỡ chữ cứng của bản 23 nhưng vẫn lớn theo cỡ chữ của máy (chặn trên 1,3 lần).
struct CoChu: ViewModifier {
    let size: CGFloat
    var weight: Font.Weight = .regular
    var design: Font.Design = .default
    @ScaledMetric(relativeTo: .body) private var k: CGFloat = 1
    func body(content: Content) -> some View { content.font(.system(size: size * min(k, 1.3), weight: weight, design: design)) }
}
extension View {
    func coChu(_ size: CGFloat, _ weight: Font.Weight = .regular, design: Font.Design = .default) -> some View {
        modifier(CoChu(size: size, weight: weight, design: design))
    }
}

/// Dòng "Giấy phép" cuối màn Khác (bộ icon Solar, CC BY 4.0).
struct GiayPhepRow: View {
    var body: some View {
        NavigationLink { GiayPhepView() } label: {
            DongSo(icon: "doc.text.fill", title: "Giấy phép", sub: "Nguồn bộ icon và thành phần bên thứ ba", chevron: true).padding(.horizontal, 14)
        }.buttonStyle(.dongBam).cardSurface()
    }
}
struct GiayPhepView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Bộ icon").coChu(17, .bold)
                Text("Solar Icon Set của 480 Design, giấy phép CC BY 4.0, https://creativecommons.org/licenses/by/4.0/").coChu(15)
                Text("App dùng nguyên nét vẽ, chỉ đổi màu theo giao diện và tách kiểu hai màu thành hai lớp.").coChu(14).foregroundStyle(Palette.muted)
            }.foregroundStyle(Palette.ink).padding(18).frame(maxWidth: .infinity, alignment: .leading).cardSurface().padding(16)
        }
        .navigationTitle("Giấy phép").brandNav()
    }
}

/// Bản 23 (D6): mẫu chung cho trang rỗng, lỗi: hình hai màu 66 trên ô bo 22 (rỗng nền xanh nhạt; lỗi, mất mạng nền cam nhạt),
/// một câu 16 đậm, một dòng phụ nói làm gì tiếp, một nút. Gọn (`gon`): hình 40, chữ và nút cùng hàng.
struct TrangRong<Nut: View>: View {
    let title: String
    var icon: String = "doc.text.magnifyingglass"
    var mota: String? = nil
    /// Lỗi, mất mạng: ô hình màu cam nhạt (đỏ chỉ dành cho báo động).
    var bao = false
    var gon = false
    @ViewBuilder var nut: Nut
    private var hinh: some View {
        Ico(icon, kieu: .haiMau).soMau(bao ? Palette.loiA : Palette.hinhA, bao ? Palette.loiB : Palette.hinhB)
            .font(.system(size: gon ? 18 : 30))
            .frame(width: gon ? 40 : 66, height: gon ? 40 : 66)
            .background(bao ? Palette.warnSoft : Palette.oHinh, in: .rect(cornerRadius: gon ? 13 : 22, style: .continuous))
            .accessibilityHidden(true)
    }
    var body: some View {
        if gon {
            HStack(spacing: 12) {
                hinh
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).coChu(14.5, .semibold).foregroundStyle(Palette.ink).chuTrenNen()
                    if let mota, !mota.isEmpty { Text(mota).coChu(12.5).foregroundStyle(Palette.muted).chuTrenNen() }
                }
                .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 6)
                nut
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 6)
        } else {
            VStack(spacing: 14) {
                hinh
                VStack(spacing: 5) {
                    Text(title).coChu(16, .bold).foregroundStyle(Palette.ink).chuTrenNen()
                    if let mota, !mota.isEmpty { Text(mota).coChu(14).foregroundStyle(Palette.muted).chuTrenNen() }
                }
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                nut
            }
            .frame(maxWidth: .infinity)
            .padding(.horizontal, 24)
            .padding(.vertical, 20)
        }
    }
}
extension TrangRong where Nut == EmptyView {
    init(_ title: String, icon: String = "doc.text.magnifyingglass", mota: String? = nil, bao: Bool = false, gon: Bool = false) {
        self.init(title: title, icon: icon, mota: mota, bao: bao, gon: gon) { EmptyView() }
    }
}

// MARK: Bản 23 (D5): nhập mã PIN 6 số bằng bàn phím khoá app (mau/nut-3)

/// Sáu chấm tròn, bàn phím 3 cột (1–9, trống, 0, xoá). Đủ 6 số thì tự gọi `kiem`:
/// trả về nil là đúng (chấm đầy xanh rồi mới gọi `tiep`), trả về câu báo là sai (chấm rung, rung máy, xoá, câu đỏ).
/// Giữ phím xoá thì xoá hết. VoiceOver chỉ đọc số lượng đã nhập, không đọc mã. Không ghi mã ra log.
struct NhapPin: View {
    var cau: String
    var phu: String? = nil
    let kiem: (String) -> String?
    let tiep: (String) -> Void
    private let dai = 6
    @State private var ma = ""
    @State private var loi: String?
    @State private var dung = false
    @State private var sai = 0
    @State private var ban = false
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        VStack(spacing: 18) {
            VStack(spacing: 6) {
                Text(cau).coChu(17, .semibold).foregroundStyle(Palette.ink)
                if let phu { Text(phu).coChu(13.5).foregroundStyle(Palette.muted).multilineTextAlignment(.center) }
            }
            .padding(.horizontal, 8)
            // Mẫu nut-3: chấm và bàn phím nằm trên một thẻ trắng.
            VStack(spacing: 16) {
            HStack(spacing: 16) {
                ForEach(0..<dai, id: \.self) { i in
                    let day = i < ma.count || dung
                    Circle()
                        .fill(day ? (dung ? Palette.mtBrandPrimary : Palette.ink) : .clear)
                        .overlay(Circle().strokeBorder(loi != nil && !day ? Palette.baoA : dung ? Palette.mtBrandPrimary : Palette.chuPhu.opacity(0.55), lineWidth: 1.6))
                        .frame(width: 15, height: 15)
                        .scaleEffect(i == ma.count - 1 && !still ? 1.12 : 1)
                        .animation(.snappy(duration: 0.15), value: ma.count)
                }
            }
            .modifier(CardShake(phase: CGFloat(sai)))
            .animation(still ? nil : .linear(duration: 0.45), value: sai)
            .sensoryFeedback(.error, trigger: sai)
            .sensoryFeedback(.success, trigger: dung) { _, v in v }
            .accessibilityElement()
            .accessibilityLabel("Mã PIN")
            .accessibilityValue("Đã nhập \(ma.count) trên \(dai) số")
            Text(loi ?? " ")
                .coChu(13.5, .semibold).foregroundStyle(Palette.baoA)
                .multilineTextAlignment(.center)
                .frame(minHeight: 18)
                .accessibilityHidden(loi == nil)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 14), count: 3), spacing: 12) {
                ForEach(1...9, id: \.self) { n in phim("\(n)") }
                Color.clear.frame(height: 62).accessibilityHidden(true)
                phim("0")
                Button { xoa() } label: {
                    Ico("delete.left").font(.system(size: 22, weight: .medium)).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 62).contentShape(.rect)
                }
                    .buttonStyle(.bam)
                    .simultaneousGesture(LongPressGesture(minimumDuration: 0.5).onEnded { _ in xoaHet() })
                    .disabled(ma.isEmpty || ban)
                    .accessibilityLabel("Xoá")
                    .accessibilityHint("Giữ để xoá hết")
            }
            .padding(.horizontal, 4)
            }
            .padding(.vertical, 22).padding(.horizontal, 18)
            .background {
                RoundedRectangle(cornerRadius: 28, style: .continuous).fill(Palette.mtSurfaceCard)
                    .shadow(color: .black.opacity(0.05), radius: 14, y: 6)
            }
        }
    }

    private func phim(_ so: String) -> some View {
        Button { go(so) } label: { Text(so) }
            .buttonStyle(PhimSoStyle())
            .disabled(ban)
    }
    private func go(_ so: String) {
        guard ma.count < dai, !ban else { return }
        loi = nil
        ma += so
        AccessibilityNotification.Announcement("Đã nhập \(ma.count) trên \(dai) số").post()
        if ma.count == dai { du() }
    }
    private func xoa() { if !ma.isEmpty { ma.removeLast() } }
    private func xoaHet() { ma = "" }
    private func du() {
        ban = true
        let nhap = ma
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(120))
            if let l = kiem(nhap) {
                loi = l; sai += 1
                try? await Task.sleep(for: .milliseconds(260))
                ma = ""; ban = false
            } else {
                withAnimation(.snappy(duration: 0.2)) { dung = true }
                try? await Task.sleep(for: .milliseconds(380))
                tiep(nhap)
                ma = ""; dung = false; ban = false
            }
        }
    }
}

/// Phiếu cao vừa nội dung (kiểm D5): phím nằm gần đáy cho ngón cái. Cỡ chữ lớn thì mở hết cỡ.
struct PhieuVuaNoiDung: ViewModifier {
    @State private var cao: CGFloat = 560
    @Environment(\.dynamicTypeSize) private var co
    func body(content: Content) -> some View {
        content
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { cao = $0 }
            .presentationDetents(co.isAccessibilitySize ? [.large] : [.height(cao + 70)])
    }
}
