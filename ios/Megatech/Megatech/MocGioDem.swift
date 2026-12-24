import SwiftUI

// Bản 25: mốc giờ mục Cuộc gọi. Máy chủ (/api/reports/calls coverage.duToi, /api/app/cuoc-goi-nv duToi) gửi câu sẵn;
// app hiện NGUYÊN VĂN chu, không cắt, không tự ghép. Chạm thì hiện giai. Thiếu chu thì không hiện gì.

extension API {
    struct CallDuToi: Decodable, Equatable {
        enum Muc: String { case thuong, chuY = "chu-y", tot }
        var chu: String?
        var muc: String?
        var luc: String?
        var giai: String?
        var nguoi: Double?
        var cham: Double?
        private enum K: String, CodingKey { case chu, muc, luc, giai, nguoi, cham }
        init(chu: String?, muc: String? = nil, luc: String? = nil, giai: String? = nil, nguoi: Double? = nil, cham: Double? = nil) {
            self.chu = chu; self.muc = muc; self.luc = luc; self.giai = giai; self.nguoi = nguoi; self.cham = cham
        }
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: K.self)
            chu = try? c.decode(String.self, forKey: .chu)
            muc = try? c.decode(String.self, forKey: .muc)
            luc = try? c.decode(String.self, forKey: .luc)
            giai = try? c.decode(String.self, forKey: .giai)
            nguoi = try? c.decode(Double.self, forKey: .nguoi)
            cham = try? c.decode(Double.self, forKey: .cham)
        }
        /// Mức lạ hay thiếu coi như "thuong".
        var kieu: Muc { Muc(rawValue: muc ?? "") ?? .thuong }
        var chuHien: String? { CallDuToi.gon(chu) }
        var giaiHien: String? { CallDuToi.gon(giai) }
        var coChu: Bool { chuHien != nil }
        /// Bỏ khoảng trắng đầu cuối; rỗng coi như không có. Không sửa chữ bên trong.
        static func gon(_ s: String?) -> String? {
            guard let t = s?.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty else { return nil }
            return t
        }
    }
}
typealias CallDuToi = API.CallDuToi

/// Dòng nhỏ dưới tên thẻ / tên màn: thuong xám, chu-y màu theo dõi, tot xanh. Dài thì xuống dòng. Có giai thì chạm để mở.
struct MocGioDem: View {
    let moc: CallDuToi
    /// true: dòng nằm thẳng trên nền khắc (trang Cuộc gọi CSKH), chữ cần quầng. Trong thẻ thì để false.
    var trenNen = false
    @State private var mo = false

    private var mau: Color {
        switch moc.kieu { case .thuong: Palette.muted; case .chuY: Palette.mtWarningInk; case .tot: Palette.mtSuccessInk }
    }
    private var hinh: String {
        switch moc.kieu { case .thuong: "clock"; case .chuY: "exclamationmark.circle"; case .tot: "checkmark.circle" }
    }

    var body: some View {
        if let chu = moc.chuHien {
            let giai = moc.giaiHien
            Button {
                guard giai != nil else { return }
                withAnimation(.snappy(duration: 0.2)) { mo.toggle() }
            } label: {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(alignment: .firstTextBaseline, spacing: 5) {
                        Ico(hinh, size: 12).foregroundStyle(mau).accessibilityHidden(true)
                        Group {
                            if trenNen { Text(chu).coChu(12.5, .semibold).foregroundStyle(mau).chuTrenNen() }
                            else { Text(chu).coChu(12.5, .semibold).foregroundStyle(mau) }
                        }
                            .multilineTextAlignment(.leading)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if mo, let giai {
                        Text(giai).coChu(12).foregroundStyle(Palette.ink)
                            .multilineTextAlignment(.leading)
                            .fixedSize(horizontal: false, vertical: true)
                            .padding(8)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Palette.mtSurfaceCell, in: .rect(cornerRadius: 10, style: .continuous))
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .disabled(giai == nil)
            .accessibilityHint(giai == nil ? "" : (mo ? "Chạm để ẩn giải thích" : "Chạm để xem giải thích"))
            #if DEBUG
            .task { if ProcessInfo.processInfo.environment["MEGATECH_DEMO_MOC_MO"] == "1" { mo = true } }
            #endif
        }
    }
}
