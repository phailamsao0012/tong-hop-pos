import SwiftUI

// Việc 10, 11 (plan docs/plans/2027-01-01-danh-muc-sep, anh duyệt 01/01/2027): khối "Xếp hạng MKT hôm nay" đầu tab MKT.
// Mỗi người: số điện thoại (Số về), đơn chốt (Đơn New), doanh số (DT chốt), đơn kho đã xác nhận (Kho XN): đúng các trường
// của bảng Xếp hạng marketer trên trang Marketing web (GET /api/reports/marketing, basis=created, stage=confirmed),
// là createdNewPhones, newConfirmed, newNet, newWhConfirmed. App không tự tính số nào. Leader, Mentor: máy chủ chỉ trả người trong team.

extension API {
    struct XepHangMktDong: Decodable, Identifiable, Hashable {
        let marketerId: String
        let marketerName: String?
        let marketingTeamName: String?
        /// Số về: SĐT khác nhau trên đơn tạo trong kỳ đã chia cho Sale.
        let createdNewPhones: Double?
        /// Đơn New: đơn Sale chốt, kể cả hủy hoặc hoàn sau đó.
        let newConfirmed: Double?
        /// DT chốt: tiền đơn New đã chốt.
        let newNet: Double?
        /// Kho XN: đơn New kho đã nhận đóng hàng trở đi. Số lưu cũ của máy chủ chưa có thì nil, hiện "—".
        let newWhConfirmed: Double?
        var id: String { marketerId }
        var ten: String { marketerName ?? "NV \(marketerId.prefix(8))" }
    }
    struct XepHangMktBao: Decodable {
        let byMarketer: [XepHangMktDong]
    }
    /// Cùng tham số bảng Xếp hạng marketer trên web (mặc định: mốc ngày tạo đơn, nhóm đơn đã chốt).
    static func xepHangMktPath(ngay: String, pos: String, teamId: String?) -> String {
        var p = "/api/reports/marketing?start=\(queryValue(ngay))&end=\(queryValue(ngay))&posIds=\(queryValue(pos))&basis=created&stage=confirmed"
        if let teamId, !teamId.isEmpty { p += "&marketingTeamId=\(queryValue(teamId))" }
        return p
    }
    /// Danh sách đơn (hoặc số điện thoại) của một ô, như bấm ô ở bảng web. cell: ve · new · dt · xnKho.
    static func xepHangMktDonPath(ngay: String, pos: String, cell: String, marketerId: String) -> String {
        "/api/reports/marketing/don?start=\(queryValue(ngay))&end=\(queryValue(ngay))&posIds=\(queryValue(pos))&basis=created&stage=confirmed&cell=\(queryValue(cell))&row=\(queryValue("m:" + marketerId))"
    }
}

/// Logic thuần của khối (DecodeSelfTest kiểm).
enum XepHangMktChu {
    /// Bốn ô của mỗi người, theo thứ tự hiện. ma là tên ô của /api/reports/marketing/don.
    struct Cot: Identifiable, Hashable { let ma: String; let ten: String; var id: String { ma } }
    static let cot: [Cot] = [Cot(ma: "ve", ten: "Số ĐT về"), Cot(ma: "new", ten: "Đơn chốt"), Cot(ma: "dt", ten: "Doanh số"), Cot(ma: "xnKho", ten: "Kho XN")]
    /// Hạng như web: doanh số Sale chốt, rồi số đơn New, rồi tên. Chỉ sắp xếp, không tính số.
    static func xep(_ ds: [API.XepHangMktDong]) -> [API.XepHangMktDong] {
        ds.filter { ($0.createdNewPhones ?? 0) > 0 || ($0.newConfirmed ?? 0) > 0 || ($0.newNet ?? 0) > 0 }
            .sorted { a, b in
                if (a.newNet ?? 0) != (b.newNet ?? 0) { return (a.newNet ?? 0) > (b.newNet ?? 0) }
                if (a.newConfirmed ?? 0) != (b.newConfirmed ?? 0) { return (a.newConfirmed ?? 0) > (b.newConfirmed ?? 0) }
                return a.ten.compare(b.ten, locale: Locale(identifier: "vi_VN")) == .orderedAscending
            }
    }
    /// Chữ của một ô; thiếu trường thì "—" (không đoán).
    static func chu(_ d: API.XepHangMktDong, _ ma: String, hideMoney: Bool) -> String {
        switch ma {
        case "ve": return d.createdNewPhones.map { Fmt.int($0) } ?? "—"
        case "new": return d.newConfirmed.map { Fmt.int($0) } ?? "—"
        case "dt": return d.newNet.map { hideMoney ? "•••" : Fmt.short($0) } ?? "—"
        case "xnKho": return d.newWhConfirmed.map { Fmt.int($0) } ?? "—"
        default: return "—"
        }
    }
    /// Ô bấm được khi có số (thiếu trường thì không mở danh sách).
    static func moDuoc(_ d: API.XepHangMktDong, _ ma: String) -> Bool {
        switch ma {
        case "ve": return d.createdNewPhones != nil
        case "new": return d.newConfirmed != nil
        case "dt": return d.newNet != nil
        case "xnKho": return d.newWhConfirmed != nil
        default: return false
        }
    }
    static func tieuDeDon(_ ma: String, ten: String) -> String {
        switch ma {
        case "ve": return "Số ĐT về · \(ten)"
        case "new": return "Đơn chốt · \(ten)"
        case "dt": return "Doanh số · \(ten)"
        default: return "Đơn kho đã xác nhận · \(ten)"
        }
    }
    static let giaiThich = "Hôm nay, theo ngày tạo đơn. Số ĐT về: số điện thoại khác nhau trên đơn chia cho Sale. Đơn chốt: đơn Sale chốt, kể cả hủy hoặc hoàn sau đó. Doanh số: tiền các đơn chốt đó. Kho XN: trong đó đơn kho đã nhận đóng hàng trở đi. Cùng số với bảng Xếp hạng marketer trên web."
    static let info = InfoText(title: "Xếp hạng MKT · Hôm nay", body: giaiThich)
}

struct XepHangMktHomNay: View {
    let pos: String
    var teamId: String? = nil
    var refresh = 0

    @AppStorage("thp_hide_money") private var hideMoney = false
    @State private var bao: API.XepHangMktBao?
    @State private var baoKhoa = ""
    @State private var anKhoi = false
    @State private var loi: String?
    @State private var xemHet = false
    @State private var mo: MktCskhMo?

    private var ngay: String { VNDate.string(.now) }
    private var path: String { API.xepHangMktPath(ngay: ngay, pos: pos, teamId: teamId) }
    private var khoa: String { "\(path)|\(refresh)" }

    var body: some View {
        Group {
            if anKhoi {
                EmptyView()
            } else {
                Panel {
                    // 01/01/2027: đoạn giải thích chuyển vào nút "i", màn chỉ còn số và nhãn ngắn.
                    HStack(alignment: .center) {
                        Text("Xếp hạng MKT · Hôm nay").mtFont(.cardHeader).foregroundStyle(Color.ink)
                        InfoButton(XepHangMktChu.info)
                        Spacer()
                        Text(pos.isEmpty ? "Mọi POS" : (PosBreakdown.names[pos] ?? pos)).mtFont(.caption).foregroundStyle(Palette.muted)
                    }
                    if let bao, baoKhoa == path {
                        bang(XepHangMktChu.xep(bao.byMarketer))
                    } else if let loi {
                        Text(loi).mtFont(.caption).foregroundStyle(Palette.muted)
                        Button("Tải lại") { Task { await tai() } }.buttonStyle(.bordered)
                    } else {
                        ProgressView().frame(maxWidth: .infinity)
                    }
                }
            }
        }
        .task(id: khoa) { await tai() }
        .sheet(item: $mo) { m in MTFilterSheet(title: m.tieuDe) { MktCskhDonPhieu(path: m.path) } }
    }

    @ViewBuilder private func bang(_ ds: [API.XepHangMktDong]) -> some View {
        if ds.isEmpty {
            Text("Hôm nay chưa có số điện thoại hay đơn chốt nào.").mtFont(.caption).foregroundStyle(Palette.muted)
        } else {
            let hien = xemHet ? ds : Array(ds.prefix(10))
            VStack(spacing: 0) {
                ForEach(Array(hien.enumerated()), id: \.element.id) { idx, d in
                    VStack(alignment: .leading, spacing: 6) {
                        MTPersonNameCell(rawName: d.ten, rankBadge: idx < 3 ? idx + 1 : nil, subtitle: d.marketingTeamName, fontSize: 13.5)
                        HStack(spacing: 6) {
                            ForEach(XepHangMktChu.cot) { c in
                                oSo(d, c.ma, c.ten)
                            }
                        }
                    }
                    .padding(.vertical, 8)
                    if d.id != hien.last?.id { Divider() }
                }
            }
            if ds.count > 10 {
                Button(xemHet ? "Thu gọn" : "Xem hết \(ds.count) người") { xemHet.toggle() }.mtFont(.caption)
            }
        }
    }

    private func oSo(_ d: API.XepHangMktDong, _ ma: String, _ ten: String) -> some View {
        Button {
            mo = MktCskhMo(tieuDe: XepHangMktChu.tieuDeDon(ma, ten: d.ten),
                           path: API.xepHangMktDonPath(ngay: ngay, pos: pos, cell: ma, marketerId: d.marketerId))
        } label: {
            VStack(alignment: .leading, spacing: 1) {
                Text(XepHangMktChu.chu(d, ma, hideMoney: hideMoney))
                    .font(.system(size: 14, weight: ma == "dt" ? .bold : .semibold, design: .rounded))
                    .monospacedDigit().foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.7)
                Text(ten).font(.system(size: 11)).foregroundStyle(Palette.muted).lineLimit(1).minimumScaleFactor(0.8)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(!XepHangMktChu.moDuoc(d, ma))
        .accessibilityLabel("\(ten) \(XepHangMktChu.chu(d, ma, hideMoney: hideMoney)), mở danh sách")
    }

    @MainActor private func tai() async {
        let p = path
        loi = nil
        do {
            let b: API.XepHangMktBao = try await API.request(p)
            guard p == path else { return }
            bao = b
            baoKhoa = p
            anKhoi = false
        } catch {
            guard p == path, !Task.isCancelled else { return }
            // Tài khoản không có quyền xem số MKT (403) hoặc máy chủ cũ: ẩn khối.
            if MktCskhChu.an(error) { anKhoi = true; return }
            bao = nil
            loi = LoadError.text(error) ?? "Chưa tải được xếp hạng."
        }
    }
}
