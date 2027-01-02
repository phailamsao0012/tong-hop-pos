import SwiftUI
import AVFoundation
import UIKit

// Bản 24: quét voucher giấy tặng quà bằng camera (QR chứa đúng chữ của mã, dạng XX-YY-6 ký tự).
// App chỉ hiện tieuDe + dong theo mau máy chủ gửi, không tự suy luận. Không lưu mã xuống máy, không ghi mã ra log.

/// Màu thẻ kết quả, theo `mau` của máy chủ. Giá trị lạ coi như "thuong" (xám).
enum VoucherMau: String {
    case tot, luuY = "luu_y", xau, thuong
    init(may: String?) { self = VoucherMau(rawValue: may ?? "") ?? .thuong }
    var chu: Color {
        switch self { case .tot: Palette.mtSuccessInk; case .luuY: Palette.mtWarningInk; case .xau: Palette.mtDangerInk; case .thuong: Palette.gray }
    }
    var nen: Color {
        switch self { case .tot: Palette.mtSuccessBg; case .luuY: Palette.mtWarningBg; case .xau: Palette.mtDangerBg; case .thuong: Palette.graySoft }
    }
    var hinh: String {
        switch self { case .tot: "checkmark.seal.fill"; case .luuY: "exclamationmark.triangle.fill"; case .xau: "xmark.octagon.fill"; case .thuong: "questionmark.circle.fill" }
    }
}

struct VoucherKiem: Decodable, Equatable {
    var mau: String?
    var tieuDe: String
    var dong: [String]
    var ma: String?
    var ghiChu: String?
    var phatDuoc: Bool
    /// Bản 30 (đính cho khách): chua_dung · da_dung · het_han · da_bo · khong_co · cho · chua_ro · khac. Máy chủ cũ không gửi.
    var ketQua: String? = nil
    /// Khoá tờ (không phải mã): dùng cho gỡ đính và lịch sử. nil khi không ra đúng một tờ.
    var to: String? = nil
    var dinhDuoc = false
    var goDuoc = false
    /// Không gỡ được: câu thay cho nút ("Nhờ chủ hệ thống hoặc giám đốc").
    var goNhac: String? = nil
    var dinh: VoucherDinhTT? = nil
    /// Voucher điện tử (02/01/2027): có thì theo VdtLuong.nut; không có là voucher giấy như cũ.
    var dienTu: VdtKiem? = nil
    private enum K: String, CodingKey { case mau, tieuDe, dong, ma, ghiChu, phatDuoc, ketQua, to, dinhDuoc, goDuoc, goNhac, dinh, dienTu }
    init(mau: String?, tieuDe: String, dong: [String] = [], ma: String? = nil, ghiChu: String? = nil, phatDuoc: Bool = false) {
        self.mau = mau; self.tieuDe = tieuDe; self.dong = dong; self.ma = ma; self.ghiChu = ghiChu; self.phatDuoc = phatDuoc
    }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        mau = try? c.decode(String.self, forKey: .mau)
        tieuDe = (try? c.decode(String.self, forKey: .tieuDe)) ?? ""
        dong = ((try? c.decode([Lenient<String>].self, forKey: .dong)) ?? []).compactMap(\.value)
        ma = try? c.decode(String.self, forKey: .ma)
        ghiChu = try? c.decode(String.self, forKey: .ghiChu)
        phatDuoc = (try? c.decode(Bool.self, forKey: .phatDuoc)) ?? false
        ketQua = try? c.decode(String.self, forKey: .ketQua)
        to = try? c.decode(String.self, forKey: .to)
        dinhDuoc = (try? c.decode(Bool.self, forKey: .dinhDuoc)) ?? false
        goDuoc = (try? c.decode(Bool.self, forKey: .goDuoc)) ?? false
        goNhac = try? c.decode(String.self, forKey: .goNhac)
        dinh = try? c.decode(VoucherDinhTT.self, forKey: .dinh)
        dienTu = try? c.decode(VdtKiem.self, forKey: .dienTu)
    }
    var kieu: VoucherMau { VoucherMau(may: mau) }
    /// Nút "Chép ghi chú đơn" chỉ hiện khi máy chủ gửi ghi chú và tờ không ở bước phát (như web quet-ma.tsx).
    var coGhiChu: Bool { !phatDuoc && !(ghiChu ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    /// Ô "Số đơn của gói hàng" + nút "Phát tờ này" chỉ khi máy chủ cho phát và có mã.
    var choPhat: Bool { phatDuoc && !(ma ?? "").isEmpty }
    /// Nút "Đính cho khách": máy chủ cho đính và có mã.
    var choDinh: Bool { dinhDuoc && !(ma ?? "").isEmpty && dienTu == nil }
}

struct VoucherCuaHang: Decodable, Equatable, Identifiable {
    var pos: String
    var ten: String
    var khach: String?
    var id: String { pos }
}

struct VoucherPhat: Decodable, Equatable {
    var ok: Bool
    var mau: String?
    var tieuDe: String
    var dong: [String]
    var chonPos: [VoucherCuaHang]?
    /// Khoá của tờ vừa phát: gỡ tờ phát nhầm thì gửi lại { to, huy: true }.
    var to: String?
    /// Máy chủ báo chỗ phải sửa: "ma" = lấy tờ khác; "don" = sửa số đơn (bôi đen ô). Thiếu hay lạ thì bỏ qua.
    var canSua: String?
    private enum K: String, CodingKey { case ok, mau, tieuDe, dong, chonPos, to, canSua }
    init(ok: Bool, mau: String?, tieuDe: String, dong: [String], chonPos: [VoucherCuaHang]? = nil, to: String? = nil, canSua: String? = nil) {
        self.ok = ok; self.mau = mau; self.tieuDe = tieuDe; self.dong = dong; self.chonPos = chonPos; self.to = to; self.canSua = canSua
    }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        ok = (try? c.decode(Bool.self, forKey: .ok)) ?? false
        mau = try? c.decode(String.self, forKey: .mau)
        tieuDe = (try? c.decode(String.self, forKey: .tieuDe)) ?? ""
        dong = ((try? c.decode([Lenient<String>].self, forKey: .dong)) ?? []).compactMap(\.value)
        chonPos = (try? c.decode([Lenient<VoucherCuaHang>].self, forKey: .chonPos))?.compactMap(\.value)
        to = try? c.decode(String.self, forKey: .to)
        canSua = try? c.decode(String.self, forKey: .canSua)
    }
    /// Phải lấy tờ khác: ẩn ô số đơn, chỉ còn "Quét tờ khác".
    var layToKhac: Bool { !ok && canSua == "ma" }
    /// Số đơn sai: bôi đen ô số đơn để gõ lại.
    var suaDon: Bool { !ok && canSua == "don" }
    /// Phát xong và có khoá tờ: hiện nút gỡ.
    var goDuoc: Bool { ok && !(to ?? "").isEmpty }
    /// Phải chọn một cửa hàng rồi gửi lại. Một cửa hàng cũng hỏi (đơn cũ quá 30 ngày hoặc đã giao): không tự chọn.
    var phaiChonPos: Bool { !(chonPos ?? []).isEmpty }
}

enum VoucherMa {
    static let daiMa = 6
    /// Phần đầu của một bộ mã: "XX-YY-".
    private static let dau = try! NSRegularExpression(pattern: "^[A-Z0-9]{2}-[A-Z0-9]{2}-")
    /// Voucher điện tử (02/01/2027): đầu mã dài bao nhiêu cũng được (đợt đầu 4 ký tự), có thể nhiều đoạn, rồi đúng 6 ký tự ngẫu nhiên. Phải có ít nhất một chữ cái để không nhận nhầm SĐT.
    private static let dauDienTu = try! NSRegularExpression(pattern: "^[A-Z0-9]{1,12}(?:-[A-Z0-9]{1,12})*-[A-Z0-9]{6}$")
    /// Như laQrVoucher (lib/voucher/vung-quet.ts): QR của tờ là "XX-YY-" rồi đúng 6 ký tự, hoặc chỉ 6 ký tự;
    /// 6 ký tự đó chỉ gồm chữ, số và có cả chữ lẫn số. Mã vận đơn, số điện thoại, link là QR của thứ khác.
    static func laQrVoucher(_ chu: String) -> Bool {
        let s = chu.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        let r = NSRange(s.startIndex..., in: s)
        if dau.firstMatch(in: s, range: r) == nil, dauDienTu.firstMatch(in: s, range: r) != nil, s.contains(where: { $0.isASCII && $0.isLetter }) { return true }
        let ma = dau.firstMatch(in: s, range: r).map { String(s.dropFirst($0.range.length)) } ?? s
        return ma.count == daiMa && ma.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber) }
            && ma.contains(where: \.isNumber) && ma.contains(where: \.isLetter)
    }
    /// Chữ đọc từ QR: là voucher thì gửi nguyên văn (bỏ khoảng trắng đầu cuối), không phải thì nil (không gọi máy chủ, quét tiếp).
    static func tuQR(_ s: String) -> String? {
        laQrVoucher(s) ? s.trimmingCharacters(in: .whitespacesAndNewlines) : nil
    }
    /// Như mucGo (web): ô gõ tay đủ chữ để hỏi máy chủ chưa. 2 = đủ (6 ký tự cuối, hoặc đủ số điện thoại);
    /// 1 = có chữ mang dấu từ 3 ký tự (bộ gõ tiếng Việt gộp phím), để máy chủ nhắc tắt bộ gõ; 0 = chưa đủ.
    static func mucGo(_ q: String) -> Int {
        let s = q.precomposedStringWithCanonicalMapping.trimmingCharacters(in: .whitespacesAndNewlines)
        if !s.isEmpty, s.allSatisfy({ $0.isNumber || $0 == " " || $0 == "." || $0 == "+" || $0 == "-" }) {
            return s.filter(\.isNumber).count >= 9 ? 2 : 0
        }
        let gon: (Substring) -> String = { String($0.filter { $0.isLetter || $0.isNumber }).uppercased() }
        let ma: String = {
            let hoa = s.uppercased()
            if let m = dau.firstMatch(in: hoa, range: NSRange(hoa.startIndex..., in: hoa)) { return gon(Substring(hoa).dropFirst(m.range.length)) }
            return gon(s.split(separator: "-", omittingEmptySubsequences: false).last ?? "")
        }()
        if ma.count >= daiMa { return 2 }
        return ma.count >= 3 && ma.contains(where: { !($0.isASCII && ($0.isLetter || $0.isNumber)) }) ? 1 : 0
    }
    static func duGo(_ q: String) -> Bool { mucGo(q) > 0 }
    /// Số đơn của gói hàng: chỉ giữ chữ số.
    static func locDon(_ s: String) -> String { String(s.filter { $0.isASCII && $0.isNumber }.prefix(20)) }
}

/// Lỗi gọi máy chủ thành câu trả lời hiện trong thẻ (như cauLoi, chuaGui ở app/voucher-chung.tsx).
enum VoucherLoi {
    static let tieuDeMang = "Chưa nhận được trả lời"
    static let cauMang = "Mạng chập chờn. Bấm lại sau vài giây."
    /// Rớt mạng, chờ quá lâu, máy chủ bận (5xx): bấm lại được. Máy chủ đã trả lời "không" (4xx) thì câu của máy chủ.
    static func thuLai(_ e: Error) -> Bool {
        if e is URLError { return true }
        if let a = e as? API.APIError { return a.status >= 500 || a.status == 0 }
        return false
    }
    static func cau(_ e: Error) -> String {
        if thuLai(e) { return cauMang }
        if let a = e as? API.APIError, !a.message.isEmpty { return a.message }
        return "Không gửi được, thử lại."
    }
    static func kiem(_ e: Error) -> VoucherKiem {
        VoucherKiem(mau: "xau", tieuDe: thuLai(e) ? tieuDeMang : "Chưa kiểm được mã", dong: [cau(e)])
    }
    static func phat(_ e: Error) -> VoucherPhat {
        VoucherPhat(ok: false, mau: "xau", tieuDe: thuLai(e) ? tieuDeMang : "Chưa gửi được", dong: [cau(e)])
    }
}

/// Bản 25: khi nào được bấm. Đang ghi (phát, gỡ) thì khoá cả "Quét tờ khác", nút "Kiểm" và phím Tìm ở ô gõ tay.
enum VoucherDieuKhien {
    static func kiemDuoc(_ q: String, dangHoi: Bool, dangGhi: Bool) -> Bool {
        VoucherMa.duGo(q.trimmingCharacters(in: .whitespacesAndNewlines)) && !dangHoi && !dangGhi
    }
    static func quetLaiDuoc(dangGhi: Bool) -> Bool { !dangGhi }
}

/// Bản 28: camera đọc cả khung hình, phần này quyết định nhận mã nào. Thử được không cần camera.
enum VoucherNgam {
    /// Một QR camera thấy: chữ và tâm ô QR theo tỉ lệ của khung xem (0…1, gốc ở góc trên trái; ngoài khung thì nhỏ hơn 0 hoặc lớn hơn 1).
    struct Ma: Equatable { let chu: String; let x: CGFloat; let y: CGFloat }
    /// Không thấy gì / thấy voucher nhưng nằm ngoài vùng giữa / QR của thứ khác nằm ở giữa / voucher nằm ở giữa.
    enum Thay: Equatable { case khong, ngoai, la(String), voucher(String) }
    /// Nửa cạnh của vùng nhận quanh tâm khung xem. 0,32 = ô QR phải nằm trong 64% giữa khung, đúng chỗ bốn góc khung ngắm.
    static let vung: CGFloat = 0.32
    static func trong(_ m: Ma) -> Bool { abs(m.x - 0.5) <= vung && abs(m.y - 0.5) <= vung }
    private static func xa(_ m: Ma) -> CGFloat { hypot(m.x - 0.5, m.y - 0.5) }
    /// Nhiều tờ nằm cạnh nhau: chỉ nhận tờ có ô QR trong vùng giữa, gần tâm nhất. Voucher nằm ngoài vùng giữa thì nhắc đưa vào, không nhận.
    static func xet(_ ds: [Ma]) -> Thay {
        let voucher = ds.filter { VoucherMa.tuQR($0.chu) != nil }
        if let m = voucher.filter(trong).min(by: { xa($0) < xa($1) }) { return .voucher(m.chu) }
        if !voucher.isEmpty { return .ngoai }
        if let m = ds.filter(trong).min(by: { xa($0) < xa($1) }) { return .la(m.chu) }
        return .khong
    }
}

/// Khoá lượt: mỗi lần kiểm hay quét tờ khác là một lượt mới; câu trả lời về muộn của lượt cũ bị bỏ, không hiện đè lên tờ sau.
struct VoucherLuot {
    private(set) var so = 0
    mutating func moi() -> Int { so += 1; return so }
    func conLa(_ lan: Int) -> Bool { lan == so }
}

@MainActor @Observable
final class VoucherStore {
    static let shared = VoucherStore()
    /// Máy chủ trả 403 ở đường GET của voucher (kiểm mã, hạn dùng): tài khoản không có trang "voucher".
    /// Bản 30: chỉ GET mới khoá màn (403 ở POST có thể chỉ là nút đó). Mỗi lần mở màn hỏi lại, mở quyền rồi không cần tắt app.
    var khongQuyen = false
    /// Câu máy chủ gửi kèm 403 (chưa mở trang, chưa bật xác thực 2 lớp, đang chờ duyệt). Rỗng thì dùng câu mặc định.
    var lyDoKhoa: String?

    /// Lối vào chỉ theo quyền trên /me: không ẩn theo lần 403 cũ, để mở màn còn hỏi lại được.
    static func coLoiVao(_ me: API.Me) -> Bool { me.canView("voucher") }

    /// 403 ở đường GET: khoá màn, giữ câu máy chủ.
    func khoa(_ e: API.APIError) { khongQuyen = true; lyDoKhoa = e.message.isEmpty ? nil : e.message }
    func moKhoa() { khongQuyen = false; lyDoKhoa = nil }

    /// Mở màn: hỏi lại quyền bằng GET /api/voucher/bo (nhẹ). 403 thì khoá; trả lời được, 404 (máy chủ cũ) hay rớt mạng thì mở.
    func hoiQuyen() async {
        do { _ = try await API.request("/api/voucher/bo", as: VoucherBoDs.self); moKhoa() }
        catch let e as API.APIError where e.status == 403 { if Self.loai403(e) != "nut" { khoa(e) } }
        catch { moKhoa() }
    }

    /// Bản 30: kiểm bằng POST, mã nằm trong thân (không vào log địa chỉ). Máy chủ cũ chưa có POST (404/405) thì dùng GET cũ.
    func kiem(_ q: String) async throws -> VoucherKiem {
        do {
            let r = try await API.request("/api/voucher/kiem", method: "POST", body: ["ma": q], as: VoucherKiem.self)
            moKhoa()
            return r
        } catch let e as API.APIError where e.status == 403 {
            // Có loai403 thì theo đó; POST không có loai403 là web cũ: giữ màn, hiện câu.
            if Self.loai403(e) == "trang" { khoa(e) }
            throw e
        } catch let e where API.isEndpointUnavailable(e, allowMethodNotAllowed: true) {
            do {
                let r = try await API.request("/api/voucher/kiem?q=\(API.encodeParam(q))", as: VoucherKiem.self)
                moKhoa()
                return r
            } catch let e as API.APIError where e.status == 403 {
                if Self.loai403(e) != "nut" { khoa(e) }
                throw e
            }
        }
    }

    /// POST: 403 không khoá màn, câu máy chủ hiện ngay trong thẻ (máy chủ hiện trả 200 + ok:false khi từ chối).
    func phat(ma: String, don: String, pos: String?) async throws -> VoucherPhat {
        var body: [String: Any] = ["ma": ma, "don": don]
        if let pos { body["pos"] = pos }
        return try await API.request("/api/voucher/phat", method: "POST", body: body, as: VoucherPhat.self)
    }

    /// Gỡ tờ phát nhầm: tờ về lại chưa phát.
    func go(to: String) async throws -> VoucherPhat {
        try await API.request("/api/voucher/phat", method: "POST", body: ["to": to, "huy": true], as: VoucherPhat.self)
    }
}

// MARK: - Màn quét

struct VoucherView: View {
    enum Camera { case chuaHoi, duoc, tuChoi, khongCo }
    @State private var store = VoucherStore.shared
    @State private var camera: Camera = .chuaHoi
    @State private var dangQuet = true
    @State private var dangHoi = false
    @State private var ketQua: VoucherKiem?
    @State private var goTay = ""
    @State private var soDon = ""
    @State private var dangPhat = false
    @State private var phat: VoucherPhat?
    @State private var chonPos: [VoucherCuaHang]?
    @State private var daChep = false
    @State private var rung = 0
    /// QR vừa thấy không phải voucher: nhắc trong khung, vẫn quét tiếp.
    @State private var lac = false
    /// Bản 28: camera thấy ô QR của voucher nhưng nằm ngoài vùng giữa khung.
    @State private var ngoai = false
    @State private var lanLac = 0
    @State private var hoiGo = false
    @State private var dangGo = false
    @State private var daGo: VoucherPhat?
    @State private var loiGo: String?
    /// Chữ vừa kiểm mà mạng hỏng: nút "Kiểm lại".
    @State private var hong: String?
    @State private var luot = VoucherLuot()
    /// Bản 30: đính cho khách.
    @State private var dinhKQ: VoucherDinhKQ?
    @State private var dangDinh = false
    @State private var hoiGoDinh = false
    @State private var dangGoDinh = false
    @State private var loiGoDinh: String?
    @State private var xemLichSu: String?
    @FocusState private var oGo: Bool
    @FocusState private var oDon: Bool
    @Environment(\.scenePhase) private var phase
    /// Voucher điện tử: đang ghi Dùng / Vẫn dùng.
    @State private var dangDung = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: MT.cardGap) {
                ChildHeader(title: "Quét voucher", eye: false)
                if store.khongQuyen {
                    VStack(spacing: 12) {
                        TrangRong("Chưa dùng được Quét voucher", icon: "lock.fill", mota: store.lyDoKhoa ?? "Tài khoản này chưa được mở trang voucher.")
                        Button { Task { await store.hoiQuyen() } } label: { Label("Kiểm lại quyền", so: "arrow.clockwise") }
                            .buttonStyle(NutPhuStyle(full: false))
                    }.padding(.bottom, 16).cardSurface()
                } else {
                    // 02/01/2027: voucher điện tử (nút Tạo voucher, Danh sách). Máy chủ cũ thì khối này không hiện.
                    VdtLoiVao()
                    khungQuet
                    if dangHoi { HStack(spacing: 10) { ProgressView(); Text("Đang kiểm mã…").coChu(15).foregroundStyle(Palette.muted).chuTrenNen() }.padding(.horizontal, 6) }
                    if let ketQua, !dangHoi { theKetQua(ketQua) }
                    if !dangQuet {
                        // Đang ghi (phát, gỡ) thì khoá: bấm quét tờ khác giữa chừng là mất câu trả lời của tờ này.
                        Button { quetLai() } label: { Label(dangGhi ? "Đang ghi…" : "Quét tờ khác", so: "qrcode.viewfinder") }
                            .buttonStyle(NutChinhStyle()).disabled(!VoucherDieuKhien.quetLaiDuoc(dangGhi: dangGhi))
                    }
                    oGoTay
                    // Bản 28: hạn dùng theo loại quà; chủ hệ thống đổi được hạn.
                    VoucherHanThe()
                }
            }
            .padding(MT.gutter)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(NenTren())
        .toolbar(.hidden, for: .navigationBar)
        .sensoryFeedback(.impact(weight: .light), trigger: rung)
        .task { await store.hoiQuyen() }
        .task { await hoiCamera() }
        .onChange(of: phase) { _, p in if p == .active, camera == .tuChoi { Task { await hoiCamera() } } }
        .sheet(item: Binding(get: { xemLichSu.map { ToLS(to: $0) } }, set: { if $0 == nil { xemLichSu = nil } })) { t in
            VoucherLichSuPhieu(to: t.to).presentationDetents([.large])
        }
        .sheet(item: Binding(get: { chonPos.map { ChonPos(ds: $0) } }, set: { if $0 == nil { chonPos = nil } })) { c in
            chonCuaHang(c.ds).presentationDetents([.medium, .large])
        }
        #if DEBUG
        .task { await thuTuDong() }
        #endif
    }

    /// Đang ghi (phát, gỡ phát, đính, gỡ đính): khoá quét tờ khác và kiểm mã khác.
    private var dangGhi: Bool { dangPhat || dangGo || dangDinh || dangGoDinh || dangDung }

    private struct ToLS: Identifiable { let to: String; var id: String { to } }
    private struct ChonPos: Identifiable { let ds: [VoucherCuaHang]; var id: String { ds.map(\.pos).joined(separator: ",") } }

    // Khung ngắm vuông giữa màn, kiểu Thẻ xanh.
    private var khungQuet: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Quét QR trên voucher").coChu(18, .bold)
                Text("Ô QR ở mặt sau của tờ, mã chữ ở mặt trước.").coChu(13.5).foregroundStyle(.white.opacity(0.85))
            }
            ZStack {
                RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Color.black.opacity(0.55))
                switch camera {
                case .duoc where dangQuet:
                    VoucherCameraView(found: { s in daQuet(s) }, ngoai: { ngoai = $0 })
                        .clipShape(.rect(cornerRadius: 20, style: .continuous))
                    // Bốn góc khung ngắm nằm đúng mép vùng nhận mã (VoucherNgam.vung).
                    GeometryReader { g in
                        KhungNgam().stroke(.white, style: StrokeStyle(lineWidth: 4, lineCap: .round))
                            .padding(min(g.size.width, g.size.height) * (0.5 - VoucherNgam.vung))
                    }.accessibilityHidden(true)
                case .duoc:
                    HStack(spacing: 8) {
                        Ico("pause.circle.fill", size: 22).foregroundStyle(.white.opacity(0.9))
                        Text("Đã dừng camera").coChu(15, .semibold).foregroundStyle(.white)
                    }
                case .tuChoi:
                    VStack(spacing: 10) {
                        Ico("camera.fill", size: 30).foregroundStyle(.white.opacity(0.9))
                        Text("App chưa được dùng camera").coChu(15, .semibold).foregroundStyle(.white).multilineTextAlignment(.center)
                        Button {
                            if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
                        } label: { Text("Mở Cài đặt") }
                        .buttonStyle(NutPhuStyle(full: false))
                        Text("Hoặc gõ 6 ký tự cuối của mã ở dưới.").coChu(12.5).foregroundStyle(.white.opacity(0.8))
                    }.padding(16)
                case .khongCo:
                    VStack(spacing: 8) {
                        Ico("camera.badge.ellipsis", size: 30).foregroundStyle(.white.opacity(0.9))
                        Text("Máy này không có camera").coChu(15, .semibold).foregroundStyle(.white)
                        Text("Gõ 6 ký tự cuối của mã ở dưới.").coChu(12.5).foregroundStyle(.white.opacity(0.8))
                    }.padding(16)
                case .chuaHoi:
                    ProgressView().tint(.white)
                }
            }
            // Đã dừng camera thì thu khung lại để thẻ kết quả lên gần đầu màn.
            .aspectRatio(camera == .duoc && !dangQuet ? 4 : 1, contentMode: .fit)
            .frame(maxWidth: 360)
            .frame(maxWidth: .infinity)
            // Bản 28: câu nhắc nằm dưới khung hình, không đè lên hình camera. Câu đổi theo thứ camera đang thấy.
            if camera == .duoc && dangQuet {
                Text(lac ? "QR này không phải voucher" : ngoai ? "Thấy ô QR rồi, đưa vào giữa khung" : "Lật mặt sau của tờ, đưa ô QR vào giữa khung, cách máy chừng một gang tay")
                    .coChu(13.5, .semibold).foregroundStyle(.white).multilineTextAlignment(.center)
                    .padding(.horizontal, 12).padding(.vertical, 6)
                    .background(lac ? Palette.mtWarningInk.opacity(0.85) : Color.black.opacity(ngoai ? 0.45 : 0.22), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .frame(maxWidth: .infinity)
                    .accessibilityAddTraits(.updatesFrequently)
            }
        }
        .theXanh()
    }

    private func theKetQua(_ k: VoucherKiem) -> some View {
        let m = k.kieu
        return VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 12) {
                Ico(m.hinh, size: 26).foregroundStyle(m.chu)
                    .frame(width: 48, height: 48).background(m.nen, in: .rect(cornerRadius: 14, style: .continuous))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 4) {
                    Text(k.tieuDe).coChu(20, .bold).foregroundStyle(m.chu).fixedSize(horizontal: false, vertical: true)
                    if let ma = k.ma, !ma.isEmpty { Text(ma).coChu(14, .semibold).monospaced().foregroundStyle(Palette.muted) }
                }
            }
            .accessibilityElement(children: .combine)
            ForEach(Array(k.dong.enumerated()), id: \.offset) { _, d in
                Text(d).coChu(15).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
            }
            if let h = hong {
                Button { Task { await kiem(h) } } label: { Label("Kiểm lại", so: "arrow.clockwise") }
                    .buttonStyle(NutPhuStyle(full: false))
            } else if k.coGhiChu, let g = k.ghiChu {
                Button {
                    UIPasteboard.general.string = g
                    daChep = true
                } label: { Label(daChep ? "Đã chép, dán vào ghi chú đơn Pancake" : "Chép ghi chú đơn", so: daChep ? "checkmark" : "doc.on.doc") }
                .buttonStyle(NutPhuStyle(full: false))
            }
            // Phát xong thì ẩn ô số đơn (như web): chỉ còn câu trả lời và nút gỡ.
            if k.choPhat, daGo == nil, phat?.ok != true, phat?.layToKhac != true { khoiPhat(k) }
            if let phat, daGo == nil { kqPhat(phat); if phat.goDuoc { khoiGo(phat) } }
            if let daGo { kqPhat(daGo) }
            khoiDinhVaLichSu(k)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardSurface()
        .overlay(alignment: .leading) { UnevenRoundedRectangle(topLeadingRadius: 20, bottomLeadingRadius: 20).fill(m.chu).frame(width: 5).accessibilityHidden(true) }
    }

    private func khoiPhat(_ k: VoucherKiem) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Số đơn của gói hàng").coChu(14, .semibold).foregroundStyle(Palette.muted)
            TextField("Số đơn của gói hàng", text: $soDon)
                .keyboardType(.numberPad).focused($oDon)
                .coChu(18, .semibold).monospacedDigit()
                .padding(.horizontal, 14).frame(height: 50)
                .background(Palette.mtSurfaceCell, in: .rect(cornerRadius: 14, style: .continuous))
                .disabled(dangPhat)
                .onChange(of: soDon) { _, v in
                    let l = VoucherMa.locDon(v); if l != v { soDon = l }
                    if phat?.ok != true { phat = nil }
                }
            Button { Task { await guiPhat(k, pos: nil) } } label: {
                if dangPhat { ProgressView().tint(.white) } else { Text("Phát tờ này") }
            }
            .buttonStyle(NutChinhStyle())
            .disabled(soDon.isEmpty || dangPhat || phat?.ok == true)
        }
    }

    private func kqPhat(_ p: VoucherPhat) -> some View {
        let m = VoucherMau(may: p.mau)
        return VStack(alignment: .leading, spacing: 6) {
            Text(p.tieuDe).coChu(16, .bold).foregroundStyle(m.chu)
            ForEach(Array(p.dong.enumerated()), id: \.offset) { _, d in Text(d).coChu(14.5).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .background(m.nen, in: .rect(cornerRadius: 14, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    /// Bản 30: mã đang đính cho ai, khối đính, câu trả lời, gỡ đính, lịch sử tờ.
    @ViewBuilder private func khoiDinhVaLichSu(_ k: VoucherKiem) -> some View {
        let d = dinhKQ?.dinh ?? (dinhKQ == nil ? k.dinh : nil)
        if let d, dinhKQ?.ok != false {
            let ds = d.dongHien
            if !ds.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Đang đính").coChu(13.5, .semibold).foregroundStyle(Palette.muted)
                    ForEach(Array(ds.enumerated()), id: \.offset) { _, s in Text(s).coChu(14.5).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }
                }
            }
        }
        // Voucher điện tử: chọn khách đang mua, giá trị đơn, Dùng / Vẫn dùng. Dùng xong thì phần dưới (gỡ, lịch sử) như đính.
        if k.dienTu != nil, dinhKQ?.ok != true {
            let lan = luot.so
            VdtKiemPhan(k: k, dangDung: $dangDung, thay: { m in
                guard luot.conLa(lan), !(m.ma ?? "").isEmpty else { return }
                ketQua = m
            }, xong: { r in
                guard luot.conLa(lan) else { return }
                dinhKQ = r
            })
            .id(lan)
        }
        if k.choDinh, dinhKQ == nil, let ma = k.ma {
            let lan = luot.so
            // Mỗi lượt kiểm một khối mới: chữ tìm và khách đã chọn của tờ trước không sót sang tờ sau.
            VoucherKhoiDinh(ma: ma, dangDinh: $dangDinh) { r in
                guard luot.conLa(lan) else { return }
                dinhKQ = r
            }
            .id(lan)
        }
        if let r = dinhKQ { VoucherHopTraLoi(mau: r.mau, tieuDe: r.tieuDe, dong: r.dong) }
        let to = dinhKQ?.to ?? k.to
        let goDuoc = dinhKQ.map(\.goDuoc) ?? k.goDuoc
        let goNhac = dinhKQ.map(\.goNhac) ?? k.goNhac
        if goDuoc, let to { khoiGoDinh(to) }
        else if let goNhac, !goNhac.isEmpty { Text(goNhac).coChu(13.5).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true) }
        if let to {
            Button { xemLichSu = to } label: { Label("Lịch sử tờ này", so: "clock.arrow.circlepath") }
                .buttonStyle(NutPhuStyle(full: false))
        }
    }

    private func khoiGoDinh(_ to: String) -> some View {
        Group {
            if hoiGoDinh {
                VStack(alignment: .leading, spacing: 8) {
                    Text(ketQua?.dienTu != nil ? "Gỡ, dùng nhầm? Mã về lại chưa dùng." : "Gỡ đính mã này khỏi khách? Mã về lại chưa dùng.").coChu(14.5, .semibold).foregroundStyle(Palette.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    if let loiGoDinh { Text(loiGoDinh).coChu(13.5).foregroundStyle(Palette.mtDangerInk).fixedSize(horizontal: false, vertical: true) }
                    HStack(spacing: 8) {
                        Button { Task { await guiGoDinh(to) } } label: {
                            if dangGoDinh { ProgressView() } else { Text(ketQua?.dienTu != nil ? "Gỡ" : "Gỡ đính") }
                        }
                        .buttonStyle(NutPhuStyle(full: true)).tint(Palette.mtDangerInk).disabled(dangGoDinh)
                        Button("Thôi") { hoiGoDinh = false; loiGoDinh = nil }.buttonStyle(NutPhuStyle(full: true)).disabled(dangGoDinh)
                    }
                }
                .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.mtDangerBg, in: .rect(cornerRadius: 14, style: .continuous))
            } else {
                Button { hoiGoDinh = true } label: { Label(ketQua?.dienTu != nil ? "Gỡ, dùng nhầm" : "Gỡ đính", so: "arrow.uturn.backward") }
                    .buttonStyle(NutPhuStyle(full: false))
            }
        }
    }

    private func guiGoDinh(_ to: String) async {
        guard !dangGoDinh else { return }
        let lan = luot.so
        dangGoDinh = true; loiGoDinh = nil
        defer { dangGoDinh = false }
        do {
            let r = try await store.goDinh(to: to)
            guard luot.conLa(lan) else { return }
            if r.ok { dinhKQ = r; hoiGoDinh = false } else { loiGoDinh = ([r.tieuDe] + r.dong).joined(separator: " ") }
        } catch {
            guard luot.conLa(lan) else { return }
            loiGoDinh = VoucherLoi.cau(error)
        }
    }

    /// Gỡ tờ phát nhầm: hỏi lại ngay trong màn rồi mới gửi.
    private func khoiGo(_ p: VoucherPhat) -> some View {
        Group {
            if hoiGo {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Gỡ tờ này khỏi đơn \(soDon)? Tờ về lại chưa phát.").coChu(14.5, .semibold).foregroundStyle(Palette.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    if let loiGo { Text(loiGo).coChu(13.5).foregroundStyle(Palette.mtDangerInk).fixedSize(horizontal: false, vertical: true) }
                    HStack(spacing: 8) {
                        Button { Task { await guiGo(p) } } label: {
                            if dangGo { ProgressView() } else { Text("Gỡ khỏi đơn") }
                        }
                        .buttonStyle(NutPhuStyle(full: true)).tint(Palette.mtDangerInk).disabled(dangGo)
                        Button("Thôi") { hoiGo = false }.buttonStyle(NutPhuStyle(full: true)).disabled(dangGo)
                    }
                }
                .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.mtDangerBg, in: .rect(cornerRadius: 14, style: .continuous))
            } else {
                Button { hoiGo = true } label: { Label("Gỡ khỏi đơn này", so: "arrow.uturn.backward") }
                    .buttonStyle(NutPhuStyle(full: false))
            }
        }
    }

    private var oGoTay: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("QR mờ, không quét được?").coChu(15, .semibold)
            Text("Gõ 6 ký tự cuối của mã ở mặt trước.").coChu(13.5).foregroundStyle(Palette.muted)
            HStack(spacing: 8) {
                // Không lọc chữ: gõ có dấu thì máy chủ nhắc tắt bộ gõ tiếng Việt (câu của máy chủ).
                TextField("6 ký tự cuối", text: $goTay)
                    .textInputAutocapitalization(.characters).autocorrectionDisabled()
                    .focused($oGo).submitLabel(.search).onSubmit { kiemGoTay() }
                    .disabled(dangGhi)
                    .coChu(20, .bold).monospaced()
                    .padding(.horizontal, 14).frame(height: 50)
                    .background(Palette.mtSurfaceCell, in: .rect(cornerRadius: 14, style: .continuous))
                    .onChange(of: goTay) { _, v in if v.count > 40 { goTay = String(v.prefix(40)) } }
                Button { kiemGoTay() } label: { Text("Kiểm") }
                    .buttonStyle(NutChinhStyle(full: false))
                    .disabled(!VoucherDieuKhien.kiemDuoc(goTay, dangHoi: dangHoi, dangGhi: dangGhi))
            }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
        .cardSurface()
    }

    private func chonCuaHang(_ ds: [VoucherCuaHang]) -> some View {
        NavigationStack {
            List(ds) { c in
                Button {
                    chonPos = nil
                    if let k = ketQua { Task { await guiPhat(k, pos: c.pos) } }
                } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(c.ten).coChu(16, .semibold).foregroundStyle(Palette.ink)
                        if let kh = c.khach, !kh.isEmpty { Text(kh).coChu(13.5).foregroundStyle(Palette.muted) }
                    }
                }
            }
            .navigationTitle("Chọn cửa hàng").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .topBarLeading) { Button("Huỷ") { chonPos = nil } } }
        }
    }

    // MARK: Việc

    private func hoiCamera() async {
        #if DEBUG
        if let c = ProcessInfo.processInfo.environment["MEGATECH_VOUCHER_CAMERA"] {
            camera = c == "tu-choi" ? .tuChoi : c == "khong-co" ? .khongCo : .duoc
            return
        }
        #endif
        guard AVCaptureDevice.default(for: .video) != nil else { camera = .khongCo; return }
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: camera = .duoc
        case .notDetermined: camera = await AVCaptureDevice.requestAccess(for: .video) ? .duoc : .tuChoi
        default: camera = .tuChoi
        }
    }

    /// Camera đọc được một QR. Trả true khi nhận (camera dừng), false để quét tiếp.
    @discardableResult
    private func daQuet(_ s: String) -> Bool {
        guard dangQuet, !dangHoi else { return false }
        guard let q = VoucherMa.tuQR(s) else {
            // Không phải voucher: nhắc trong khung, không gọi máy chủ, không dừng camera.
            lac = true
            lanLac += 1
            let lan = lanLac
            Task { try? await Task.sleep(for: .seconds(2.5)); if lanLac == lan { lac = false } }
            return false
        }
        lac = false
        rung += 1
        dangQuet = false
        Task { await kiem(q) }
        return true
    }

    private func kiemGoTay() {
        let q = goTay.trimmingCharacters(in: .whitespacesAndNewlines)
        // Đang phát hay đang gỡ thì không kiểm mã khác: kiểm lúc này là mất câu trả lời của lần phát.
        guard VoucherDieuKhien.kiemDuoc(q, dangHoi: dangHoi, dangGhi: dangGhi) else { return }
        oGo = false
        dangQuet = false
        Task { await kiem(q) }
    }

    private func kiem(_ q: String) async {
        let lan = luot.moi()
        dangHoi = true; ketQua = nil; phat = nil; soDon = ""; daChep = false; hoiGo = false; daGo = nil; hong = nil; loiGo = nil
        dinhKQ = nil; hoiGoDinh = false; loiGoDinh = nil
        let kq: VoucherKiem?
        var hongMoi: String?
        do { kq = try await store.kiem(q) }
        catch let e as API.APIError where e.status == 403 { kq = store.khongQuyen ? nil : VoucherLoi.kiem(e) }
        catch is CancellationError { kq = nil }
        catch { kq = VoucherLoi.kiem(error); hongMoi = q }
        // Lượt đã cũ (bấm Quét tờ khác hay kiểm mã khác trong lúc chờ): bỏ câu trả lời này.
        guard luot.conLa(lan) else { return }
        ketQua = kq; hong = hongMoi
        dangHoi = false
    }

    private func guiPhat(_ k: VoucherKiem, pos: String?) async {
        guard let ma = k.ma, !soDon.isEmpty else { return }
        guard !dangPhat else { return }
        oDon = false
        let lan = luot.so
        dangPhat = true
        defer { dangPhat = false }
        let p: VoucherPhat
        do { p = try await store.phat(ma: ma, don: soDon, pos: pos) }
        catch { p = VoucherLoi.phat(error) }
        guard luot.conLa(lan) else { return }
        phat = p
        if p.phaiChonPos { chonPos = p.chonPos }
        if p.suaDon { boiDenSoDon() }
    }

    /// canSua = "don": đưa con trỏ vào ô số đơn và bôi đen cả ô để gõ đè.
    private func boiDenSoDon() {
        oDon = true
        Task {
            try? await Task.sleep(for: .milliseconds(250))
            UIApplication.shared.sendAction(#selector(UIResponder.selectAll(_:)), to: nil, from: nil, for: nil)
        }
    }

    private func guiGo(_ p: VoucherPhat) async {
        guard let to = p.to, !dangGo else { return }
        let lan = luot.so
        dangGo = true; loiGo = nil
        defer { dangGo = false }
        do {
            // Gỡ lần hai: máy chủ trả ok kèm "Tờ số N đang chưa phát", coi là xong.
            let r = try await store.go(to: to)
            guard luot.conLa(lan) else { return }
            if r.ok { daGo = r; hoiGo = false; phat = nil } else { loiGo = ([r.tieuDe] + r.dong).joined(separator: " ") }
        } catch {
            guard luot.conLa(lan) else { return }
            loiGo = VoucherLoi.cau(error)
        }
    }

    private func quetLai() {
        guard VoucherDieuKhien.quetLaiDuoc(dangGhi: dangGhi) else { return }
        _ = luot.moi()
        dangHoi = false; hong = nil; loiGo = nil
        ketQua = nil; phat = nil; goTay = ""; soDon = ""; daChep = false; hoiGo = false; daGo = nil; lac = false; ngoai = false
        dinhKQ = nil; hoiGoDinh = false; loiGoDinh = nil
        dangQuet = true
    }

    #if DEBUG
    /// Lượt chụp ảnh (số ảo): MEGATECH_VOUCHER_THU=<mã> kiểm sẵn một mã; MEGATECH_VOUCHER_DON=<số> phát luôn.
    private func thuTuDong() async {
        let env = ProcessInfo.processInfo.environment
        if let qr = env["MEGATECH_VOUCHER_QR_LA"] {
            try? await Task.sleep(for: .milliseconds(900))
            daQuet(qr)
            return
        }
        guard let ma = env["MEGATECH_VOUCHER_THU"], !ma.isEmpty else { return }
        try? await Task.sleep(for: .milliseconds(400))
        dangQuet = false
        await kiem(ma)
        if let don = env["MEGATECH_VOUCHER_DON"], let k = ketQua, k.choPhat {
            soDon = don
            await guiPhat(k, pos: env["MEGATECH_VOUCHER_POS"])
            if let g = env["MEGATECH_VOUCHER_GO"], let p = phat, p.goDuoc {
                hoiGo = true
                if g == "1" { await guiGo(p) }
            }
        }
    }
    #endif
}

/// Bốn góc của khung ngắm.
private struct KhungNgam: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        let l = min(r.width, r.height) * 0.18
        for (x, y, dx, dy) in [(r.minX, r.minY, 1.0, 1.0), (r.maxX, r.minY, -1.0, 1.0), (r.minX, r.maxY, 1.0, -1.0), (r.maxX, r.maxY, -1.0, -1.0)] {
            p.move(to: CGPoint(x: x, y: y + dy * l)); p.addLine(to: CGPoint(x: x, y: y)); p.addLine(to: CGPoint(x: x + dx * l, y: y))
        }
        return p
    }
}

/// Camera quét QR: chỉ nhận loại qr, zoom 2x (QR in chừng 13 mm), lấy nét gần; quét trúng thì dừng camera.
/// Bản 28: KHÔNG đặt rectOfInterest. Bản 24–27 đặt nó trong viewDidLayoutSubviews, lúc camera chưa chạy: phép đổi toạ độ
/// khi đó chưa biết khổ hình nên vùng đọc sai, máy thật không đọc được mã nào. Giờ camera đọc cả khung hình,
/// VoucherNgam.xet chọn mã theo vị trí ô QR trên màn (đổi toạ độ lúc đã có hình nên luôn đúng).
struct VoucherCameraView: UIViewControllerRepresentable {
    let found: (String) -> Bool
    /// true = đang thấy ô QR của voucher nhưng nằm ngoài vùng giữa khung.
    var ngoai: (Bool) -> Void = { _ in }
    func makeUIViewController(context: Context) -> VC { let vc = VC(); vc.found = found; vc.ngoai = ngoai; return vc }
    func updateUIViewController(_ vc: VC, context: Context) { vc.found = found; vc.ngoai = ngoai }

    final class VC: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
        var found: (String) -> Bool = { _ in false }
        var ngoai: (Bool) -> Void = { _ in }
        private var dangNgoai = false
        private var henNgoai: DispatchWorkItem?
        private var daBo = ""
        private let session = AVCaptureSession()
        private var preview: AVCaptureVideoPreviewLayer?
        private let out = AVCaptureMetadataOutput()
        private var xong = false

        override func viewDidLoad() {
            super.viewDidLoad()
            view.backgroundColor = .black
            let loai: [AVCaptureDevice.DeviceType] = [.builtInTripleCamera, .builtInDualWideCamera, .builtInWideAngleCamera]
            guard let dev = AVCaptureDevice.DiscoverySession(deviceTypes: loai, mediaType: .video, position: .back).devices.first,
                  let input = try? AVCaptureDeviceInput(device: dev), session.canAddInput(input) else { return }
            session.sessionPreset = .high
            session.addInput(input)
            guard session.canAddOutput(out) else { return }
            session.addOutput(out)
            out.setMetadataObjectsDelegate(self, queue: .main)
            out.metadataObjectTypes = [.qr]
            Self.chinh(dev)
            let p = AVCaptureVideoPreviewLayer(session: session); p.videoGravity = .resizeAspectFill
            view.layer.addSublayer(p); preview = p
            let s = session
            DispatchQueue.global(qos: .userInitiated).async {
                s.startRunning()
                // Đặt lại zoom và lấy nét sau khi camera đã chạy: lúc camera chọn khổ hình, zoom có thể quay về 1x
                // (máy nhiều camera thì 1x là góc siêu rộng, ô QR 13 mm nhỏ quá không đọc được).
                Self.chinh(dev)
            }
        }

        /// Zoom 2x so với camera thường (máy nhiều camera thì 1x của nó là camera góc rộng), lấy nét gần, nét liên tục.
        private static func chinh(_ dev: AVCaptureDevice) {
            guard (try? dev.lockForConfiguration()) != nil else { return }
            defer { dev.unlockForConfiguration() }
            // Camera ảo nhiều ống kính: 1x của camera thường nằm ở mốc chuyển ống kính đầu tiên (thường là 2).
            let mot: CGFloat = {
                if #available(iOS 18.0, *) { let h = dev.displayVideoZoomFactorMultiplier; return h > 0 ? 1 / h : 1 }
                return dev.virtualDeviceSwitchOverVideoZoomFactors.first.map { CGFloat(truncating: $0) } ?? 1
            }()
            let muon = 2 * mot
            dev.videoZoomFactor = max(dev.minAvailableVideoZoomFactor, min(muon, dev.maxAvailableVideoZoomFactor))
            if dev.isAutoFocusRangeRestrictionSupported { dev.autoFocusRangeRestriction = .near }
            if dev.isFocusModeSupported(.continuousAutoFocus) { dev.focusMode = .continuousAutoFocus }
        }

        override func viewDidLayoutSubviews() {
            super.viewDidLayoutSubviews()
            preview?.frame = view.bounds
        }
        override func viewWillDisappear(_ animated: Bool) { super.viewWillDisappear(animated); henNgoai?.cancel(); dung() }
        /// Báo màn hình khi đổi trạng thái. Tờ ra khỏi khung hình thì camera không gọi lại nữa, nên câu nhắc tự tắt sau 1,5 giây.
        private func baoNgoai(_ co: Bool) {
            henNgoai?.cancel(); henNgoai = nil
            if co != dangNgoai { dangNgoai = co; ngoai(co) }
            guard co else { return }
            let w = DispatchWorkItem { [weak self] in self?.baoNgoai(false) }
            henNgoai = w
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5, execute: w)
        }
        private func dung() { let s = session; DispatchQueue.global().async { s.stopRunning() } }

        func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objs: [AVMetadataObject], from connection: AVCaptureConnection) {
            guard !xong else { return }
            let b = view.bounds
            var ds: [VoucherNgam.Ma] = []
            for o in objs {
                guard let r = o as? AVMetadataMachineReadableCodeObject, r.type == .qr, let v = r.stringValue else { continue }
                // Tâm ô QR trên màn. Không đổi được toạ độ thì coi như ở giữa khung: thà nhận còn hơn không quét được.
                if b.width > 1, b.height > 1, let t = preview?.transformedMetadataObject(for: r) {
                    ds.append(.init(chu: v, x: t.bounds.midX / b.width, y: t.bounds.midY / b.height))
                } else {
                    ds.append(.init(chu: v, x: 0.5, y: 0.5))
                }
            }
            switch VoucherNgam.xet(ds) {
            case .voucher(let v):
                baoNgoai(false)
                if found(v) { xong = true; dung() }
            case .la(let v):
                baoNgoai(false)
                // QR không phải voucher: báo một lần cho tới khi thấy QR khác, camera vẫn chạy.
                if v != daBo { daBo = v; _ = found(v) }
            case .ngoai: baoNgoai(true)
            case .khong: baoNgoai(false)
            }
        }
    }
}
