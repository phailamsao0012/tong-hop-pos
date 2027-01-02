import SwiftUI

// Bản 30: đính voucher cho khách (anh 28/12). Kho bỏ tờ ngẫu nhiên; khách gọi CSKH, CSKH kiểm mã, chưa dùng thì đính cho khách.
// Đơn về web thì máy chủ tự gắn. Không ghi lên Pancake. Mọi việc có lịch sử ("tất cả phải có lịch sử").
// Hợp đồng: POST /api/voucher/kiem, /khach, /dinh, /lich-su. Mã nằm trong thân, không nằm trong địa chỉ.
// App chỉ hiện tieuDe + dong máy chủ gửi, không tự viết câu.

private extension KeyedDecodingContainer {
    func m<T: Decodable>(_ k: Key) -> T? { (try? decodeIfPresent(T.self, forKey: k)) ?? nil }
    func chu(_ k: Key) -> [String] { ((try? decode([Lenient<String>].self, forKey: k)) ?? []).compactMap(\.value) }
}

/// Mã đang đính cho ai. Người xem không được biết thì khach, sdt, don, ai là null.
struct VoucherDinhTT: Decodable, Equatable {
    var khach: String?
    var sdt: String?
    var choDon: Bool
    var don: String?
    var ngay: String?
    var gio: String?
    var ai: String?
    private enum K: String, CodingKey { case khach, sdt, choDon, don, ngay, gio, ai }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        khach = c.m(.khach); sdt = c.m(.sdt); choDon = c.m(.choDon) ?? false
        don = c.m(.don); ngay = c.m(.ngay); gio = c.m(.gio); ai = c.m(.ai)
    }
    /// Các dòng hiện trong thẻ, bỏ phần bị che.
    var dongHien: [String] {
        var r: [String] = []
        let ten = [khach, sdt].compactMap { $0?.isEmpty == false ? $0 : nil }.joined(separator: " · ")
        if !ten.isEmpty { r.append("Khách: \(ten)") }
        if let don, !don.isEmpty { r.append("Đơn: \(don)") } else if choDon { r.append("Đang chờ đơn: đơn về web thì tự gắn") }
        let luc = [gio, ngay.map(VoucherHan.hien)].compactMap { $0 }.joined(separator: " ")
        if let ai, !ai.isEmpty { r.append(luc.isEmpty ? "Người đính: \(ai)" : "Người đính: \(ai), lúc \(luc)") }
        else if !luc.isEmpty { r.append("Đính lúc \(luc)") }
        return r
    }
}

/// Đơn khách tạo hôm nay, còn sống.
struct VoucherDon: Decodable, Equatable, Identifiable {
    let id: String
    var so: String
    var gio: String?
    var trangThai: String?
    /// Voucher điện tử (02/01/2027): tiền hàng trước giảm của đơn; chọn đơn xong thì gửi số này.
    var giaTri: Double? = nil
    private enum K: String, CodingKey { case id, so, gio, trangThai, giaTri }
    init(id: String, so: String, gio: String? = nil, trangThai: String? = nil, giaTri: Double? = nil) {
        self.id = id; self.so = so; self.gio = gio; self.trangThai = trangThai; self.giaTri = giaTri
    }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        guard let i: String = c.m(.id), !i.isEmpty else { throw DecodingError.keyNotFound(K.id, .init(codingPath: c.codingPath, debugDescription: "id")) }
        id = i; so = c.m(.so) ?? i; gio = c.m(.gio); trangThai = c.m(.trangThai); giaTri = c.m(.giaTri)
    }
    var nhan: String { ["Đơn \(so)", gio, trangThai].compactMap { $0?.isEmpty == false ? $0 : nil }.joined(separator: " · ") }
}

private struct Thu<T: Decodable>: Decodable { let v: T?; init(from d: Decoder) throws { v = try? T(from: d) } }

struct VoucherKhach: Decodable, Equatable, Identifiable {
    /// Chuỗi mờ, gửi lại nguyên, không cất lâu.
    let ref: String
    var ten: String
    var sdt: String?
    var tenPos: String?
    var don: [VoucherDon]
    var pos: String? = nil
    var id: String { ref }
    private enum K: String, CodingKey { case ref, ten, sdt, tenPos, don, pos }
    init(ref: String, ten: String, sdt: String? = nil, tenPos: String? = nil, don: [VoucherDon] = [], pos: String? = nil) {
        self.ref = ref; self.ten = ten; self.sdt = sdt; self.tenPos = tenPos; self.don = don; self.pos = pos
    }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        guard let r: String = c.m(.ref), !r.isEmpty else { throw DecodingError.keyNotFound(K.ref, .init(codingPath: c.codingPath, debugDescription: "ref")) }
        ref = r; ten = c.m(.ten) ?? "Khách"; sdt = c.m(.sdt); tenPos = c.m(.tenPos); pos = c.m(.pos)
        don = ((c.m(.don) as [Thu<VoucherDon>]?) ?? []).compactMap(\.v)
    }
}

/// Gõ đủ số mà không ra khách: đính bằng số điện thoại + cửa hàng.
struct VoucherSoMoi: Decodable, Equatable {
    var sdt: String
    var pos: [VoucherCuaHang]
    private enum K: String, CodingKey { case sdt, pos }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        sdt = c.m(.sdt) ?? ""
        pos = ((c.m(.pos) as [Thu<VoucherCuaHang>]?) ?? []).compactMap(\.v)
    }
}

struct VoucherTimKhach: Decodable, Equatable {
    var khach: [VoucherKhach]
    var soMoi: VoucherSoMoi?
    var goiY: String?
    private enum K: String, CodingKey { case khach, soMoi, goiY }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        khach = ((c.m(.khach) as [Thu<VoucherKhach>]?) ?? []).compactMap(\.v)
        soMoi = c.m(.soMoi).flatMap { (s: VoucherSoMoi) in s.sdt.isEmpty || s.pos.isEmpty ? nil : s }
        goiY = c.m(.goiY)
    }
}

/// Trả lời của đính và gỡ đính.
struct VoucherDinhKQ: Decodable, Equatable {
    var ok: Bool
    var mau: String?
    var tieuDe: String
    var dong: [String]
    var to: String?
    var canSua: String?
    var chonDon: [VoucherDon]?
    var goDuoc: Bool
    var goNhac: String?
    var dinh: VoucherDinhTT?
    /// Voucher điện tử bị từ chối vì còn cảnh báo (chưa gửi vanDung): có dienTu để hiện nút "Vẫn dùng".
    var dienTu: VdtKiem? = nil
    private enum K: String, CodingKey { case ok, mau, tieuDe, dong, to, canSua, chonDon, goDuoc, goNhac, dinh, dienTu }
    init(ok: Bool, mau: String?, tieuDe: String, dong: [String]) {
        self.ok = ok; self.mau = mau; self.tieuDe = tieuDe; self.dong = dong; goDuoc = false
    }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        ok = c.m(.ok) ?? false; mau = c.m(.mau); tieuDe = c.m(.tieuDe) ?? ""; dong = c.chu(.dong)
        to = c.m(.to); canSua = c.m(.canSua); goDuoc = c.m(.goDuoc) ?? false; goNhac = c.m(.goNhac); dinh = c.m(.dinh)
        chonDon = (c.m(.chonDon) as [Thu<VoucherDon>]?)?.compactMap(\.v)
        dienTu = c.m(.dienTu)
    }
}

struct VoucherSuKien: Decodable, Equatable, Identifiable {
    let id: String
    var ngay: String?
    var gio: String?
    var viec: String?
    var nhan: String
    var ai: String?
    var khach: String?
    var sdt: String?
    var don: String?
    var chiTiet: String?
    var mau: String?
    private enum K: String, CodingKey { case id, luc, ngay, gio, viec, nhan, ai, khach, sdt, don, chiTiet, mau }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        let so: Int? = c.m(.id)
        let luc: String? = c.m(.luc)
        id = so.map(String.init) ?? c.m(.id) ?? luc ?? UUID().uuidString
        ngay = c.m(.ngay); gio = c.m(.gio); viec = c.m(.viec)
        // Việc lạ vẫn hiện nhãn máy chủ gửi.
        nhan = c.m(.nhan) ?? viec ?? "Việc khác"
        ai = c.m(.ai); khach = c.m(.khach); sdt = c.m(.sdt); don = c.m(.don); chiTiet = c.m(.chiTiet); mau = c.m(.mau)
    }
    var luc: String { [gio, ngay.map(VoucherHan.hien)].compactMap { $0 }.joined(separator: " ") }
    var phu: [String] {
        let kh = [khach, sdt].compactMap { $0?.isEmpty == false ? $0 : nil }.joined(separator: " · ")
        return [ai.map { $0 == "Web" ? "Web tự làm" : $0 }, kh.isEmpty ? nil : "Khách: \(kh)", don.map { "Đơn: \($0)" }, chiTiet]
            .compactMap { $0?.isEmpty == false ? $0 : nil }
    }
}

struct VoucherLichSu: Decodable, Equatable {
    var ma: String?
    var qua: String?
    var dong: [VoucherSuKien]
    private enum K: String, CodingKey { case ma, qua, dong }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        ma = c.m(.ma); qua = c.m(.qua)
        dong = ((c.m(.dong) as [Thu<VoucherSuKien>]?) ?? []).compactMap(\.v)
    }
}

/// Thân gửi đính (dùng lại cho Dùng voucher điện tử). Tách riêng để bài kiểm xem được.
enum VoucherDinhThan {
    static func dinh(ma: String, ref: String?, sdt: String?, pos: String?, don: String?) -> [String: Any] {
        var b: [String: Any] = ["ma": ma, "don": don.map { $0 as Any } ?? NSNull()]
        if let ref { b["ref"] = ref } else { b["sdt"] = sdt ?? ""; b["pos"] = pos ?? "" }
        return b
    }
}

/// Khách chọn trong ô tìm khách: khách có sẵn (ref), hoặc số mới + cửa hàng.
enum VoucherChon: Equatable {
    case khach(VoucherKhach)
    case moi(sdt: String, pos: VoucherCuaHang)
    var ten: String {
        switch self {
        case .khach(let k): [k.ten, k.sdt, k.tenPos].compactMap { $0?.isEmpty == false ? $0 : nil }.joined(separator: " · ")
        case .moi(let s, let p): "Số \(s) · \(p.ten)"
        }
    }
    var ref: String? {
        switch self { case .khach(let k): return k.ref; case .moi: return nil }
    }
    var sdt: String? {
        switch self { case .khach: return nil; case .moi(let s, _): return s }
    }
    var pos: String? {
        switch self { case .khach: return nil; case .moi(_, let p): return p.pos }
    }
    var don: [VoucherDon] {
        switch self { case .khach(let k): return k.don; case .moi: return [] }
    }
}

enum VoucherTim {
    /// Từ 3 chữ số điện thoại, hoặc từ 2 chữ của tên.
    static func du(_ q: String) -> Bool {
        let s = q.trimmingCharacters(in: .whitespacesAndNewlines)
        if !s.isEmpty, s.allSatisfy({ $0.isNumber || " .+-".contains($0) }) { return s.filter(\.isNumber).count >= 3 }
        return s.filter(\.isLetter).count >= 2
    }
    static let cho: Duration = .milliseconds(400)
}

extension VoucherStore {
    /// 403 kèm loai403: "trang" = tài khoản không có trang (khoá màn); "nut" hay thiếu = chỉ việc này (giữ màn, hiện câu).
    nonisolated static func loai403(_ e: API.APIError) -> String? {
        guard let b = e.body, let o = try? JSONSerialization.jsonObject(with: b) as? [String: Any] else { return nil }
        return o["loai403"] as? String
    }

    func goiPost<T: Decodable>(_ path: String, _ body: [String: Any], as: T.Type) async throws -> T {
        do { return try await API.request(path, method: "POST", body: body, as: T.self) }
        catch let e as API.APIError where e.status == 403 {
            if Self.loai403(e) == "trang" { khoa(e) }
            throw e
        }
    }

    func timKhach(_ q: String) async throws -> VoucherTimKhach {
        try await goiPost("/api/voucher/khach", ["q": q], as: VoucherTimKhach.self)
    }

    /// don: id đơn hôm nay để gắn luôn; nil = để chờ đơn (gửi null, máy chủ không hỏi lại).
    func dinh(ma: String, ref: String?, sdt: String?, pos: String?, don: String?) async throws -> VoucherDinhKQ {
        try await goiPost("/api/voucher/dinh", VoucherDinhThan.dinh(ma: ma, ref: ref, sdt: sdt, pos: pos, don: don), as: VoucherDinhKQ.self)
    }

    func goDinh(to: String) async throws -> VoucherDinhKQ {
        try await goiPost("/api/voucher/dinh", ["to": to, "huy": true], as: VoucherDinhKQ.self)
    }

    func lichSu(to: String) async throws -> VoucherLichSu {
        try await goiPost("/api/voucher/lich-su", ["to": to], as: VoucherLichSu.self)
    }
}

// MARK: - Khối đính cho khách

/// Sau khi kiểm ra "chưa dùng": tìm khách, chọn, chọn đơn hôm nay hoặc chờ đơn. Một chạm là gửi.
struct VoucherKhoiDinh: View {
    let ma: String
    @Binding var dangDinh: Bool
    /// Máy chủ đã ghi (ok) hoặc bảo gõ lại mã: thẻ cha hiện câu trả lời, khối này đóng lại.
    let xong: (VoucherDinhKQ) -> Void

    @State private var chon: VoucherChon?
    @State private var don: [VoucherDon] = []
    @State private var tuChoi: VoucherDinhKQ?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Đính cho khách").coChu(16, .bold)
            if let chon { daChon(chon) } else {
                VoucherTimKhachO(khoa: dangDinh) { c, d in tuChoi = nil; don = d; chon = c }
            }
            if let tuChoi {
                VoucherHopTraLoi(mau: tuChoi.mau, tieuDe: tuChoi.tieuDe, dong: tuChoi.dong)
            }
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.mtSurfaceCell.opacity(0.6), in: .rect(cornerRadius: 14, style: .continuous))
    }

    private func daChon(_ c: VoucherChon) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(c.ten).coChu(15.5, .semibold).fixedSize(horizontal: false, vertical: true)
            if dangDinh {
                HStack(spacing: 8) { ProgressView(); Text("Đang đính…").coChu(14).foregroundStyle(Palette.muted) }
            } else {
                ForEach(don) { d in
                    Button { Task { await gui(c, don: d.id) } } label: { Text("Đính và gắn \(d.nhan)") }
                        .buttonStyle(NutChinhStyle())
                }
                Button { Task { await gui(c, don: nil) } } label: { Text(don.isEmpty ? "Đính cho khách này" : "Đính, chờ đơn khác") }
                    .buttonStyle(don.isEmpty ? AnyButtonStyle(NutChinhStyle()) : AnyButtonStyle(NutPhuStyle(full: true)))
                Text(don.isEmpty ? "Đơn của khách về web thì tự gắn." : "Chờ đơn: đơn sau của khách về web thì tự gắn.")
                    .coChu(12.5).foregroundStyle(Palette.muted)
                Button("Chọn khách khác") { chon = nil; tuChoi = nil }.coChu(14, .semibold)
            }
        }
    }

    private func gui(_ c: VoucherChon, don d: String?) async {
        guard !dangDinh else { return }
        dangDinh = true
        defer { dangDinh = false }
        let r: VoucherDinhKQ
        do {
            r = try await VoucherStore.shared.dinh(ma: ma, ref: c.ref, sdt: c.sdt, pos: c.pos, don: d)
        } catch {
            // Rớt mạng: gửi lại cùng mã cùng khách là an toàn, nên giữ nguyên lựa chọn để bấm lại.
            tuChoi = VoucherDinhKQ(ok: false, mau: "xau", tieuDe: VoucherLoi.thuLai(error) ? VoucherLoi.tieuDeMang : "Chưa đính được", dong: [VoucherLoi.cau(error)])
            return
        }
        if r.ok || r.canSua == "ma" { xong(r); return }
        tuChoi = r
        switch r.canSua {
        case "khach": chon = nil
        case "don": if let ds = r.chonDon { don = ds }
        default: break
        }
    }
}

/// Ô tìm khách dùng chung (đính voucher giấy, tạo và kiểm voucher điện tử): gõ vài số hoặc vài chữ, chọn một khách
/// hoặc số mới + cửa hàng. Gõ dừng 400 ms rồi mới hỏi máy chủ. qDau (hồ sơ khách) thì tìm luôn.
struct VoucherTimKhachO: View {
    var khoa = false
    var qDau = ""
    var nhanMoi = "Đính theo số này"
    let chon: (VoucherChon, [VoucherDon]) -> Void

    @State private var q = ""
    @State private var daDat = false
    @State private var kq: VoucherTimKhach?
    @State private var dangTim = false
    @State private var loiTim: String?
    @FocusState private var oTim: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Gõ vài số điện thoại hoặc vài chữ đầu tên khách.").coChu(13.5).foregroundStyle(Palette.muted)
            HStack(spacing: 8) {
                TextField("Số điện thoại hoặc tên", text: $q)
                    .autocorrectionDisabled().textInputAutocapitalization(.words)
                    .focused($oTim).submitLabel(.search)
                    .coChu(17, .semibold)
                    .padding(.horizontal, 14).frame(height: 48)
                    .background(Palette.mtSurfaceCell, in: .rect(cornerRadius: 14, style: .continuous))
                    .disabled(khoa)
                    .onChange(of: q) { _, v in if v.count > 40 { q = String(v.prefix(40)) } }
                if dangTim { ProgressView() }
            }
            if let loiTim { Text(loiTim).coChu(13.5).foregroundStyle(Palette.mtDangerInk).fixedSize(horizontal: false, vertical: true) }
            if let kq {
                ForEach(kq.khach) { k in
                    Button { chonKhach(.khach(k), don: k.don) } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(k.ten).coChu(15.5, .semibold).foregroundStyle(Palette.ink)
                            let phu = [k.sdt, k.tenPos, k.don.isEmpty ? nil : "\(k.don.count) đơn hôm nay"].compactMap { $0?.isEmpty == false ? $0 : nil }
                            if !phu.isEmpty { Text(phu.joined(separator: " · ")).coChu(13).foregroundStyle(Palette.muted) }
                        }
                        .padding(.horizontal, 12).padding(.vertical, 10).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.mtSurfaceCell, in: .rect(cornerRadius: 12, style: .continuous))
                    }
                    .buttonStyle(.plain).disabled(khoa)
                }
                if let s = kq.soMoi {
                    Text("Chưa có khách số \(s.sdt). Chọn cửa hàng để \(nhanThuong).").coChu(13.5).foregroundStyle(Palette.muted)
                        .fixedSize(horizontal: false, vertical: true)
                    ForEach(s.pos) { p in
                        Button { chonKhach(.moi(sdt: s.sdt, pos: p), don: []) } label: { Text("\(nhanMoi) · \(p.ten)") }
                            .buttonStyle(NutPhuStyle(full: true)).disabled(khoa)
                    }
                }
                if kq.khach.isEmpty && kq.soMoi == nil {
                    Text(kq.goiY ?? "Không thấy khách nào. Gõ thêm số hoặc chữ.").coChu(13.5).foregroundStyle(Palette.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
        .onAppear { if !daDat { daDat = true; if !qDau.isEmpty { q = qDau } } }
        // Gõ dừng 400 ms rồi mới hỏi máy chủ; gõ tiếp thì huỷ lần hỏi cũ.
        .task(id: q) {
            let s = q.trimmingCharacters(in: .whitespacesAndNewlines)
            guard VoucherTim.du(s) else { kq = nil; loiTim = nil; dangTim = false; return }
            try? await Task.sleep(for: VoucherTim.cho)
            guard !Task.isCancelled else { return }
            dangTim = true
            defer { if !Task.isCancelled { dangTim = false } }
            do {
                let r = try await VoucherStore.shared.timKhach(s)
                guard !Task.isCancelled else { return }
                kq = r; loiTim = nil
            } catch is CancellationError {
            } catch {
                guard !Task.isCancelled else { return }
                kq = nil; loiTim = VoucherLoi.cau(error)
            }
        }
    }

    private func chonKhach(_ c: VoucherChon, don d: [VoucherDon]) {
        oTim = false
        chon(c, d)
    }
    /// "Đính theo số này" → "đính theo số này" (giữa câu).
    private var nhanThuong: String { String(nhanMoi.prefix(1)).lowercased() + String(nhanMoi.dropFirst()) }
}

/// Ô câu trả lời của máy chủ (tiêu đề + dòng, màu theo mau).
struct VoucherHopTraLoi: View {
    let mau: String?
    let tieuDe: String
    let dong: [String]
    var body: some View {
        let m = VoucherMau(may: mau)
        VStack(alignment: .leading, spacing: 6) {
            Text(tieuDe).coChu(16, .bold).foregroundStyle(m.chu).fixedSize(horizontal: false, vertical: true)
            ForEach(Array(dong.enumerated()), id: \.offset) { _, d in Text(d).coChu(14.5).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .background(m.nen, in: .rect(cornerRadius: 14, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

struct AnyButtonStyle: ButtonStyle {
    private let mk: (Configuration) -> AnyView
    init<S: ButtonStyle>(_ s: S) { mk = { AnyView(s.makeBody(configuration: $0)) } }
    func makeBody(configuration: Configuration) -> some View { mk(configuration) }
}

// MARK: - Lịch sử tờ này

struct VoucherLichSuPhieu: View {
    let to: String
    @State private var ls: VoucherLichSu?
    @State private var loi: String?
    @State private var dangTai = true
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                if let ls {
                    if ls.ma != nil || ls.qua != nil {
                        Section {
                            if let ma = ls.ma { Text(ma).coChu(15, .semibold).monospaced() }
                            if let qua = ls.qua { Text(qua).coChu(14).foregroundStyle(Palette.muted) }
                        }
                    }
                    Section("Mới nhất ở trên") {
                        if ls.dong.isEmpty { Text("Chưa có dòng nào.").coChu(14).foregroundStyle(Palette.muted) }
                        ForEach(ls.dong) { e in dong(e) }
                    }
                } else if let loi {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(loi).coChu(14.5).foregroundStyle(Palette.mtDangerInk).fixedSize(horizontal: false, vertical: true)
                        Button { Task { await tai() } } label: { Label("Tải lại", so: "arrow.clockwise") }.buttonStyle(NutPhuStyle(full: false))
                    }
                } else if dangTai {
                    HStack { Spacer(); ProgressView(); Spacer() }
                }
            }
            .navigationTitle("Lịch sử tờ này").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Đóng") { dismiss() } } }
            .refreshable { await tai() }
        }
        .task { await tai() }
    }

    private func dong(_ e: VoucherSuKien) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Circle().fill(VoucherMau(may: e.mau).chu).frame(width: 9, height: 9).padding(.top, 6).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 3) {
                HStack(alignment: .firstTextBaseline) {
                    Text(e.nhan).coChu(15, .semibold).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 6)
                    Text(e.luc).coChu(12.5).foregroundStyle(Palette.muted).monospacedDigit()
                }
                ForEach(Array(e.phu.enumerated()), id: \.offset) { _, s in
                    Text(s).coChu(13.5).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true)
                }
            }
        }
        .accessibilityElement(children: .combine)
    }

    private func tai() async {
        dangTai = true
        defer { dangTai = false }
        do { ls = try await VoucherStore.shared.lichSu(to: to); loi = nil }
        catch is CancellationError {}
        catch { if ls == nil { loi = VoucherLoi.cau(error) } }
    }
}
