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
    private enum K: String, CodingKey { case mau, tieuDe, dong, ma, ghiChu, phatDuoc }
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
    }
    var kieu: VoucherMau { VoucherMau(may: mau) }
    /// Nút "Chép ghi chú đơn" chỉ hiện khi máy chủ gửi ghi chú và tờ không ở bước phát (như web quet-ma.tsx).
    var coGhiChu: Bool { !phatDuoc && !(ghiChu ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    /// Ô "Số đơn của gói hàng" + nút "Phát tờ này" chỉ khi máy chủ cho phát và có mã.
    var choPhat: Bool { phatDuoc && !(ma ?? "").isEmpty }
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
    private enum K: String, CodingKey { case ok, mau, tieuDe, dong, chonPos, to }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        ok = (try? c.decode(Bool.self, forKey: .ok)) ?? false
        mau = try? c.decode(String.self, forKey: .mau)
        tieuDe = (try? c.decode(String.self, forKey: .tieuDe)) ?? ""
        dong = ((try? c.decode([Lenient<String>].self, forKey: .dong)) ?? []).compactMap(\.value)
        chonPos = (try? c.decode([Lenient<VoucherCuaHang>].self, forKey: .chonPos))?.compactMap(\.value)
        to = try? c.decode(String.self, forKey: .to)
    }
    /// Phát xong và có khoá tờ: hiện nút gỡ.
    var goDuoc: Bool { ok && !(to ?? "").isEmpty }
    /// Phải chọn một cửa hàng rồi gửi lại.
    var phaiChonPos: Bool { !(chonPos ?? []).isEmpty }
}

enum VoucherMa {
    /// Ký tự chỉ có trong đường link, không có trong mã voucher (như laQrVoucher ở lib/voucher/vung-quet.ts).
    static let kyTuCam: Set<Character> = [":", "/", "?", "=", "&", "@"]
    /// QR của tờ voucher chỉ chứa mã: dài 6–40 ký tự và không có : / ? = & @. Link hay đoạn chữ dài là QR của thứ khác.
    static func laQrVoucher(_ s: String) -> Bool {
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        return (6...40).contains(t.count) && !t.contains(where: { kyTuCam.contains($0) })
    }
    /// Chữ đọc từ QR: là voucher thì gửi nguyên văn (bỏ khoảng trắng đầu cuối), không phải thì nil (không gọi máy chủ).
    static func tuQR(_ s: String) -> String? {
        laQrVoucher(s) ? s.trimmingCharacters(in: .whitespacesAndNewlines) : nil
    }
    /// Gõ tay 6 ký tự cuối của mã: viết hoa, bỏ dấu cách, gạch; đủ đúng 6 chữ hoặc số mới gửi.
    static func goTay(_ s: String) -> String? {
        let t = s.uppercased().filter { $0.isASCII && ($0.isLetter || $0.isNumber) }
        return t.count == 6 ? t : nil
    }
    /// Lọc ô gõ tay khi đang gõ: chỉ chữ, số ASCII viết hoa, tối đa 6 ký tự.
    static func locGo(_ s: String) -> String {
        String(s.uppercased().filter { $0.isASCII && ($0.isLetter || $0.isNumber) }.prefix(6))
    }
    /// Số đơn của gói hàng: chỉ giữ chữ số.
    static func locDon(_ s: String) -> String { String(s.filter { $0.isASCII && $0.isNumber }.prefix(20)) }
}

@MainActor @Observable
final class VoucherStore {
    static let shared = VoucherStore()
    /// Máy chủ trả 403: tài khoản không được tick trang "voucher", ẩn lối vào.
    var khongQuyen = false

    static func coLoiVao(_ me: API.Me) -> Bool { me.canView("voucher") && !shared.khongQuyen }

    func kiem(_ q: String) async throws -> VoucherKiem {
        do {
            let r = try await API.request("/api/voucher/kiem?q=\(API.encodeParam(q))", as: VoucherKiem.self)
            khongQuyen = false
            return r
        } catch let e as API.APIError where e.status == 403 {
            khongQuyen = true
            throw e
        }
    }

    func phat(ma: String, don: String, pos: String?) async throws -> VoucherPhat {
        var body: [String: Any] = ["ma": ma, "don": don]
        if let pos { body["pos"] = pos }
        do {
            return try await API.request("/api/voucher/phat", method: "POST", body: body, as: VoucherPhat.self)
        } catch let e as API.APIError where e.status == 403 {
            khongQuyen = true
            throw e
        }
    }

    /// Gỡ tờ phát nhầm: tờ về lại chưa phát.
    func go(to: String) async throws -> VoucherPhat {
        do {
            return try await API.request("/api/voucher/phat", method: "POST", body: ["to": to, "huy": true], as: VoucherPhat.self)
        } catch let e as API.APIError where e.status == 403 {
            khongQuyen = true
            throw e
        }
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
    @State private var loi: String?
    @State private var goTay = ""
    @State private var soDon = ""
    @State private var dangPhat = false
    @State private var phat: VoucherPhat?
    @State private var chonPos: [VoucherCuaHang]?
    @State private var daChep = false
    @State private var rung = 0
    /// QR vừa thấy không phải voucher: nhắc trong khung, vẫn quét tiếp.
    @State private var lac = false
    @State private var lanLac = 0
    @State private var hoiGo = false
    @State private var dangGo = false
    @State private var daGo: VoucherPhat?
    @FocusState private var oGo: Bool
    @FocusState private var oDon: Bool
    @Environment(\.scenePhase) private var phase

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: MT.cardGap) {
                ChildHeader(title: "Quét voucher", eye: false)
                if store.khongQuyen {
                    TrangRong("Chưa dùng được Quét voucher", icon: "lock.fill", mota: "Tài khoản này chưa được mở trang voucher.").cardSurface()
                } else {
                    khungQuet
                    if dangHoi { HStack(spacing: 10) { ProgressView(); Text("Đang kiểm mã…").coChu(15).foregroundStyle(Palette.muted) }.padding(.horizontal, 6) }
                    if let loi { TrangRong("Chưa kiểm được", icon: "wifi.exclamationmark", mota: loi, bao: true).cardSurface() }
                    if let ketQua { theKetQua(ketQua) }
                    if !dangQuet { Button { quetLai() } label: { Label("Quét tờ khác", so: "qrcode.viewfinder") }.buttonStyle(NutChinhStyle()) }
                    oGoTay
                }
            }
            .padding(MT.gutter)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(NenTren())
        .toolbar(.hidden, for: .navigationBar)
        .sensoryFeedback(.impact(weight: .light), trigger: rung)
        .task { await hoiCamera() }
        .onChange(of: phase) { _, p in if p == .active, camera == .tuChoi { Task { await hoiCamera() } } }
        .sheet(item: Binding(get: { chonPos.map { ChonPos(ds: $0) } }, set: { if $0 == nil { chonPos = nil } })) { c in
            chonCuaHang(c.ds).presentationDetents([.medium, .large])
        }
        #if DEBUG
        .task { await thuTuDong() }
        #endif
    }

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
                    VoucherCameraView { s in daQuet(s) }
                        .clipShape(.rect(cornerRadius: 20, style: .continuous))
                    KhungNgam().stroke(.white, style: StrokeStyle(lineWidth: 4, lineCap: .round)).padding(28).accessibilityHidden(true)
                    VStack {
                        Spacer()
                        Text(lac ? "QR này không phải voucher" : "Lật mặt sau của tờ, đưa ô QR vào khung")
                            .coChu(13.5, .semibold).foregroundStyle(.white).multilineTextAlignment(.center)
                            .padding(.horizontal, 12).padding(.vertical, 6)
                            .background(lac ? Palette.mtWarningInk.opacity(0.85) : Color.black.opacity(0.45), in: Capsule())
                            .padding(.bottom, 10).padding(.horizontal, 8)
                            .accessibilityAddTraits(.updatesFrequently)
                    }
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
            if k.coGhiChu, let g = k.ghiChu {
                Button {
                    UIPasteboard.general.string = g
                    daChep = true
                } label: { Label(daChep ? "Đã chép, dán vào ghi chú đơn Pancake" : "Chép ghi chú đơn", so: daChep ? "checkmark" : "doc.on.doc") }
                .buttonStyle(NutPhuStyle(full: false))
            }
            // Phát xong thì ẩn ô số đơn (như web): chỉ còn câu trả lời và nút gỡ.
            if k.choPhat, daGo == nil, phat?.ok != true { khoiPhat(k) }
            if let phat, daGo == nil { kqPhat(phat); if phat.goDuoc { khoiGo(phat) } }
            if let daGo { kqPhat(daGo) }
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
                .onChange(of: soDon) { _, v in let l = VoucherMa.locDon(v); if l != v { soDon = l } }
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

    /// Gỡ tờ phát nhầm: hỏi lại ngay trong màn rồi mới gửi.
    private func khoiGo(_ p: VoucherPhat) -> some View {
        Group {
            if hoiGo {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Gỡ tờ này khỏi đơn \(soDon)? Tờ về lại chưa phát.").coChu(14.5, .semibold).foregroundStyle(Palette.ink)
                        .fixedSize(horizontal: false, vertical: true)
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
            Text("Gõ 6 ký tự cuối của mã in dưới QR.").coChu(13.5).foregroundStyle(Palette.muted)
            HStack(spacing: 8) {
                TextField("6 ký tự", text: $goTay)
                    .textInputAutocapitalization(.characters).autocorrectionDisabled().keyboardType(.asciiCapable)
                    .focused($oGo).submitLabel(.search).onSubmit { kiemGoTay() }
                    .coChu(20, .bold).monospaced()
                    .padding(.horizontal, 14).frame(height: 50)
                    .background(Palette.mtSurfaceCell, in: .rect(cornerRadius: 14, style: .continuous))
                    .onChange(of: goTay) { _, v in let l = VoucherMa.locGo(v); if l != v { goTay = l } }
                Button { kiemGoTay() } label: { Text("Kiểm") }
                    .buttonStyle(NutChinhStyle(full: false))
                    .disabled(VoucherMa.goTay(goTay) == nil || dangHoi)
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
        guard let q = VoucherMa.goTay(goTay), !dangHoi else { return }
        oGo = false
        dangQuet = false
        Task { await kiem(q) }
    }

    private func kiem(_ q: String) async {
        dangHoi = true; loi = nil; ketQua = nil; phat = nil; soDon = ""; daChep = false; hoiGo = false; daGo = nil
        defer { dangHoi = false }
        do { ketQua = try await store.kiem(q) }
        catch let e as API.APIError where e.status == 403 { }
        catch { loi = LoadError.text(error) ?? "Chưa kiểm được mã, thử lại." }
    }

    private func guiPhat(_ k: VoucherKiem, pos: String?) async {
        guard let ma = k.ma, !soDon.isEmpty else { return }
        oDon = false
        dangPhat = true
        defer { dangPhat = false }
        do {
            let p = try await store.phat(ma: ma, don: soDon, pos: pos)
            if p.phaiChonPos { chonPos = p.chonPos } else { phat = p }
        } catch {
            phat = nil
            loi = LoadError.text(error) ?? "Chưa phát được, thử lại."
        }
    }

    private func guiGo(_ p: VoucherPhat) async {
        guard let to = p.to else { return }
        dangGo = true
        defer { dangGo = false }
        do {
            daGo = try await store.go(to: to)
            hoiGo = false
            if daGo?.ok == true { phat = nil }
        } catch {
            loi = LoadError.text(error) ?? "Chưa gỡ được, thử lại."
        }
    }

    private func quetLai() {
        ketQua = nil; phat = nil; loi = nil; goTay = ""; soDon = ""; daChep = false; hoiGo = false; daGo = nil; lac = false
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
struct VoucherCameraView: UIViewControllerRepresentable {
    let found: (String) -> Bool
    func makeUIViewController(context: Context) -> VC { let vc = VC(); vc.found = found; return vc }
    func updateUIViewController(_ vc: VC, context: Context) { vc.found = found }

    final class VC: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
        var found: (String) -> Bool = { _ in false }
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
            DispatchQueue.global(qos: .userInitiated).async { s.startRunning() }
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
            // Chỉ đọc mã trong khung ngắm (lề 28 pt mỗi bên).
            if let p = preview, view.bounds.width > 60 {
                out.rectOfInterest = p.metadataOutputRectConverted(fromLayerRect: view.bounds.insetBy(dx: 28, dy: 28))
            }
        }
        override func viewWillDisappear(_ animated: Bool) { super.viewWillDisappear(animated); dung() }
        private func dung() { let s = session; DispatchQueue.global().async { s.stopRunning() } }

        func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objs: [AVMetadataObject], from connection: AVCaptureConnection) {
            guard !xong else { return }
            for o in objs {
                guard let r = o as? AVMetadataMachineReadableCodeObject, r.type == .qr, let v = r.stringValue else { continue }
                // QR không phải voucher: báo một lần cho tới khi thấy QR khác, camera vẫn chạy.
                if VoucherMa.tuQR(v) == nil { if v != daBo { daBo = v; _ = found(v) }; continue }
                if found(v) { xong = true; dung(); return }
            }
        }
    }
}
