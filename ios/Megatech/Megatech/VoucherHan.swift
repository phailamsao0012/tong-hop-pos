import SwiftUI

// Bản 28: hạn dùng voucher theo loại quà (GET/POST /api/voucher/bo). Chủ hệ thống (sua) đổi được hạn; chữ in trên tờ không đổi theo.

struct VoucherBo: Decodable, Equatable, Identifiable {
    let id: Int
    let ten: String
    let han: String
    let conNgay: Int
    private enum K: String, CodingKey { case id, ten, han, conNgay }
    init(id: Int, ten: String, han: String, conNgay: Int) { self.id = id; self.ten = ten; self.han = han; self.conNgay = conNgay }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        if let i = try? c.decode(Int.self, forKey: .id) { id = i }
        else if let s = try? c.decode(String.self, forKey: .id), let i = Int(s) { id = i }
        else { throw DecodingError.keyNotFound(K.id, .init(codingPath: c.codingPath, debugDescription: "id")) }
        let h = (try? c.decode(String.self, forKey: .han)) ?? ""
        guard VoucherHan.ngayHopLe(h) else { throw DecodingError.dataCorruptedError(forKey: .han, in: c, debugDescription: "han") }
        han = h
        ten = (try? c.decode(String.self, forKey: .ten)) ?? "Loại quà \(id)"
        conNgay = (try? c.decode(Int.self, forKey: .conNgay)) ?? Int((try? c.decode(Double.self, forKey: .conNgay)) ?? 0)
    }
}

struct VoucherBoDs: Decodable, Equatable {
    var bat: Bool
    var homNay: String?
    var sua: Bool
    var bo: [VoucherBo]
    private enum K: String, CodingKey { case bat, homNay, sua, bo }
    private struct Thu: Decodable { let v: VoucherBo?; init(from d: Decoder) throws { v = try? VoucherBo(from: d) } }
    init(bat: Bool, homNay: String? = nil, sua: Bool = false, bo: [VoucherBo] = []) { self.bat = bat; self.homNay = homNay; self.sua = sua; self.bo = bo }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        bat = (try? c.decode(Bool.self, forKey: .bat)) ?? false
        homNay = try? c.decode(String.self, forKey: .homNay)
        sua = (try? c.decode(Bool.self, forKey: .sua)) ?? false
        // Một loại quà sai kiểu thì bỏ loại đó, không vỡ cả thẻ.
        bo = ((try? c.decode([Thu].self, forKey: .bo)) ?? []).compactMap(\.v)
    }
    /// Có hiện thẻ không: máy chủ bật và có ít nhất một loại quà.
    var hien: Bool { bat && !bo.isEmpty }
}

enum VoucherHan {
    static let tz = TimeZone(identifier: "Asia/Ho_Chi_Minh")!
    static var lich: Calendar { var c = Calendar(identifier: .gregorian); c.timeZone = tz; return c }

    static func ngayHopLe(_ s: String) -> Bool { tuChu(s) != nil }
    /// "yyyy-MM-dd" → 12h trưa ngày đó giờ Việt Nam (tránh lệch ngày khi đổi múi giờ).
    static func tuChu(_ s: String) -> Date? {
        let p = s.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3, s.count == 10, (1...12).contains(p[1]), (1...31).contains(p[2]) else { return nil }
        guard let d = lich.date(from: DateComponents(year: p[0], month: p[1], day: p[2], hour: 12)),
              lich.component(.day, from: d) == p[2] else { return nil }
        return d
    }
    /// Ngày gửi máy chủ: "yyyy-MM-dd" theo giờ Việt Nam, máy đặt múi giờ nào cũng vậy.
    static func chu(_ d: Date) -> String {
        let c = lich.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
    /// "2027-03-31" → "31/03/2027".
    static func hien(_ s: String) -> String {
        let p = s.split(separator: "-")
        guard p.count == 3 else { return s }
        return "\(p[2])/\(p[1])/\(p[0])"
    }
    static func conLai(_ n: Int) -> String {
        n < 0 ? "đã hết hạn" : n == 0 ? "hôm nay là ngày cuối" : "còn \(Fmt.int(Double(n))) ngày"
    }
    static func dong(_ b: VoucherBo) -> String { "Đến hết \(hien(b.han)) · \(conLai(b.conNgay))" }
    /// Mọi loại quà cùng hạn: một dòng chung.
    static func cungHan(_ ds: [VoucherBo]) -> Bool { Set(ds.map(\.han)).count <= 1 }

    static func than(han: String, bo: Int?) -> [String: Any] {
        var b: [String: Any] = ["action": "doi_han", "han": han]
        if let bo { b["bo"] = bo }
        return b
    }
    enum CanhBao: Equatable { case daQua, somHon }
    /// Cảnh báo ngay trong phiếu, không chặn lưu.
    static func canhBao(moi: String, homNay: String, dangDung: [String]) -> [CanhBao] {
        var c: [CanhBao] = []
        if moi < homNay { c.append(.daQua) }
        if dangDung.contains(where: { moi < $0 }) { c.append(.somHon) }
        return c
    }
    static func cau(_ c: CanhBao) -> String {
        switch c {
        case .daQua: "Ngày này đã qua: tờ chưa đổi quà thành hết hạn ngay."
        case .somHon: "Sớm hơn hạn đang dùng: tờ khách đang giữ ghi hạn muộn hơn sẽ bị báo hết hạn."
        }
    }
}

struct VoucherDoiHanKQ: Decodable { let ok: Bool; let han: String?; let soBo: Int?; let error: String? }

extension VoucherStore {
    /// nil = ẩn thẻ (máy chủ bản cũ 404/405, hoặc lỗi mạng).
    func boQua() async -> VoucherBoDs? {
        do {
            let r = try await API.request("/api/voucher/bo", as: VoucherBoDs.self)
            moKhoa()
            return r.hien ? r : nil
        } catch let e as API.APIError where e.status == 403 {
            khoa(e)
            return nil
        } catch {
            #if DEBUG
            print("[VOUCHER_BO] \(type(of: error)) \((error as? API.APIError)?.status ?? -1)")
            #endif
            return nil
        }
    }
    func doiHan(_ han: String, bo: Int?) async throws -> VoucherDoiHanKQ {
        do {
            let r = try await API.request("/api/voucher/bo", method: "POST", body: VoucherHan.than(han: han, bo: bo), as: VoucherDoiHanKQ.self)
            if !r.ok { throw API.APIError(message: r.error ?? "Chưa đổi được hạn dùng.", status: 400) }
            return r
        } catch let e as API.APIError where e.status == 403 {
            throw e
        }
    }
}

// MARK: - Thẻ "Hạn dùng voucher"

struct VoucherHanThe: View {
    @State private var ds: VoucherBoDs?
    @State private var moPhieu = false
    @State private var bao: String?
    private let store = VoucherStore.shared

    var body: some View {
        // VStack, không dùng Group: Group rỗng (lúc chưa tải) không chạy .task nên thẻ không bao giờ hiện.
        VStack(spacing: 0) {
            if let ds, ds.hien {
                VStack(alignment: .leading, spacing: 8) {
                    HStack(alignment: .firstTextBaseline) {
                        Text("Hạn dùng voucher").coChu(15, .semibold)
                        Spacer(minLength: 8)
                        if ds.sua {
                            Button { moPhieu = true } label: { Text("Đổi hạn") }
                                .buttonStyle(NutPhuStyle(full: false))
                        }
                    }
                    if VoucherHan.cungHan(ds.bo), let b = ds.bo.first {
                        dong(VoucherHan.dong(b), het: b.conNgay < 0)
                        Text("Áp dụng cho cả \(ds.bo.count) loại quà.").coChu(12.5).foregroundStyle(Palette.muted)
                    } else {
                        ForEach(ds.bo) { b in
                            VStack(alignment: .leading, spacing: 1) {
                                Text(b.ten).coChu(13.5, .semibold)
                                dong(VoucherHan.dong(b), het: b.conNgay < 0)
                            }
                        }
                    }
                    if let bao {
                        Label(bao, systemImage: "checkmark.circle.fill").coChu(13.5, .semibold).foregroundStyle(Palette.mtKpiGreen)
                    }
                }
                .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                .cardSurface()
                .sheet(isPresented: $moPhieu) {
                    VoucherDoiHanPhieu(ds: ds) { han in
                        moPhieu = false
                        bao = "Đã đổi hạn dùng"
                        Task {
                            await tai()
                            try? await Task.sleep(for: .seconds(4))
                            bao = nil
                        }
                    }
                    .presentationDetents([.large])
                }
            }
        }
        .task {
            await tai()
            #if DEBUG
            if ProcessInfo.processInfo.environment["MEGATECH_VOUCHER_DOI_HAN"] == "1", ds?.sua == true {
                try? await Task.sleep(for: .milliseconds(600))
                moPhieu = true
            }
            #endif
        }
    }

    private func dong(_ s: String, het: Bool) -> some View {
        Text(s).coChu(14.5, het ? .semibold : .regular).foregroundStyle(het ? Palette.bad : Palette.ink)
    }

    private func tai() async { ds = await store.boQua() }
}

// MARK: - Phiếu đổi hạn

struct VoucherDoiHanPhieu: View {
    let ds: VoucherBoDs
    let xong: (String) -> Void
    @State private var ngay: Date
    /// nil = cả các loại quà.
    @State private var chon: Int? = nil
    @State private var dangGui = false
    @State private var loi: String?
    @Environment(\.dismiss) private var dismiss

    init(ds: VoucherBoDs, xong: @escaping (String) -> Void) {
        self.ds = ds
        self.xong = xong
        let goc = ds.bo.map(\.han).max().flatMap(VoucherHan.tuChu) ?? .now
        _ngay = State(initialValue: goc)
        #if DEBUG
        if let s = ProcessInfo.processInfo.environment["MEGATECH_VOUCHER_HAN_MOI"], let d = VoucherHan.tuChu(s) { _ngay = State(initialValue: d) }
        #endif
    }

    private var moi: String { VoucherHan.chu(ngay) }
    private var homNay: String { ds.homNay.flatMap { VoucherHan.ngayHopLe($0) ? $0 : nil } ?? VoucherHan.chu(.now) }
    private var dangDung: [String] { chon.map { id in ds.bo.filter { $0.id == id }.map(\.han) } ?? ds.bo.map(\.han) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    DatePicker("Hạn mới", selection: $ngay, displayedComponents: .date)
                        .datePickerStyle(.graphical)
                        .environment(\.timeZone, VoucherHan.tz)
                        .environment(\.locale, Locale(identifier: "vi_VN"))
                        .environment(\.calendar, VoucherHan.lich)
                    Text("Hạn mới: đến hết \(VoucherHan.hien(moi))").coChu(15, .semibold)
                }
                if ds.bo.count >= 2 {
                    Section("Phạm vi") {
                        Picker("Phạm vi", selection: $chon) {
                            Text("Cả \(ds.bo.count) loại quà").tag(Int?.none)
                            ForEach(ds.bo) { b in Text(b.ten).tag(Int?.some(b.id)) }
                        }
                        .pickerStyle(.inline).labelsHidden()
                    }
                }
                Section {
                    ForEach(VoucherHan.canhBao(moi: moi, homNay: homNay, dangDung: dangDung), id: \.self) { c in
                        Label(VoucherHan.cau(c), systemImage: "exclamationmark.triangle.fill")
                            .coChu(13.5).foregroundStyle(Palette.mtWarningInk)
                    }
                    Text("Chữ in trên tờ không đổi theo.").coChu(13.5).foregroundStyle(Palette.muted)
                    if let loi {
                        Text(loi).coChu(13.5, .semibold).foregroundStyle(Palette.bad)
                    }
                }
                Section {
                    Button { Task { await luu() } } label: {
                        HStack { Spacer(); if dangGui { ProgressView() } else { Text("Lưu hạn mới").coChu(16, .semibold) }; Spacer() }
                    }
                    .disabled(dangGui)
                }
            }
            .navigationTitle("Đổi hạn dùng")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Đóng") { dismiss() }.disabled(dangGui) }
            }
            .interactiveDismissDisabled(dangGui)
        }
    }

    private func luu() async {
        guard !dangGui else { return }
        dangGui = true
        loi = nil
        defer { dangGui = false }
        do {
            let r = try await VoucherStore.shared.doiHan(moi, bo: chon)
            xong(r.han ?? moi)
        } catch {
            loi = VoucherLoi.cau(error)
        }
    }
}
