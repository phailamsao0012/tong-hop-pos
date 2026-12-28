import SwiftUI

// Mở khoá bằng Face ID trên nền thương hiệu (không để lộ màn nhập mật mã xám của iOS).
// Face ID không dùng được / bị huỷ → ở lại màn của app, đưa lựa chọn "Nhập mật khẩu MEGATECH" hoặc "Dùng mật mã iPhone".

enum Brand {
    // Build 21: màn vào nền sáng. Nền sáng: nút xanh logo #186932 chữ trắng, chữ xanh đậm; nền tối giữ xanh chanh như cũ.
    static let lime = Palette.dynamic(0x186932, 0xd9f36d), limeInk = Palette.dynamic(0xFFFFFF, 0x14372d), mint = Palette.dynamic(0x4E685D, 0xa7c6b3)
    /// Chữ chính trên màn vào.
    static let ink = Palette.dynamic(0x13261A, 0xFFFFFF)
    static let danger = Palette.dynamic(0xB3261E, 0xFFB4A8)
    /// Nền ô nhập / nút viền và đường viền trên màn vào.
    static let field = Palette.dynamic(0xFFFFFF, 0xFFFFFF, lightAlpha: 0.92, darkAlpha: 0.08)
    static let line = Palette.dynamic(0x186932, 0xFFFFFF, lightAlpha: 0.22, darkAlpha: 0.18)
}

/// Logo + chữ MEGATECH dùng ở đầu các màn nền xanh.
struct BrandHeader: View {
    var body: some View {
        HStack(spacing: 10) {
            MegatechLogo(size: 42)
            VStack(alignment: .leading, spacing: 1) {
                Text("MEGATECH").font(.system(size: 18, weight: .heavy, design: .rounded)).foregroundStyle(Brand.ink)
                Text("Tổng hợp POS").font(.system(size: 12)).foregroundStyle(Brand.mint)
            }
        }
    }
}

/// Màn chờ lúc mở app (đang kiểm tra phiên).
struct BrandSplash: View {
    var body: some View {
        ZStack {
            EntryBackdrop()
            VStack(spacing: 14) {
                MegatechLogo(size: 72)
                Text("MEGATECH").font(.system(size: 20, weight: .heavy, design: .rounded)).foregroundStyle(Brand.ink)
            }
        }
    }
}

/// Việc xảy ra trong ô mở khoá, để linh vật phản ứng (nhắm mắt khi gõ mật khẩu, buồn khi không khớp).
enum UnlockEvent { case typing(Bool), failed }

/// Ô Face ID lớn + nút vàng chanh + lựa chọn dự phòng. Dùng cho "Chào mừng trở lại" và "App đang khóa".
struct UnlockControls: View {
    let reason: String
    var buttonTitle = "Đăng nhập bằng \(Biometric.name)"
    /// Tự hỏi Face ID một lần khi giá trị này thành true (sau màn mở đầu, khi app đang mở trên màn hình).
    var autoStart = true
    /// Màn "Chào mừng trở lại" (mở app từ đầu): trong lúc hộp Face ID đang hiện thì tải trước phiên và số của tab đầu
    /// (UnlockPrefetch, kế hoạch 1.2b). Chỉ giữ trong bộ nhớ; Face ID đúng mới được dùng, sai / hủy / rời app thì bỏ ngay.
    var warmUp = false
    /// Face ID / mật khẩu / mật mã máy đã qua.
    let unlocked: () async -> Void
    /// Phiên trên máy chủ đã hết hạn → phải đăng nhập lại bằng email + mật khẩu.
    let expired: () -> Void
    var onEvent: ((UnlockEvent) -> Void)? = nil
    @Environment(AppLock.self) private var lock
    @State private var busy = false
    @State private var autoTried = false
    @State private var error: String?
    @State private var loaiBao: LoaiBaoVao = .thongTin
    @State private var fallback = false
    @State private var askPassword = false
    @State private var password = ""
    @State private var showPassword = false
    @FocusState private var focused: Bool

    var body: some View {
        VStack(spacing: 14) {
            if !askPassword {
                // Bản 23 (D5): ô Face ID hình hai màu trên nền xanh nhạt, bấm để thử lại; đang chờ thì vòng tải nhỏ.
                Button { Task { await faceID() } } label: {
                    ZStack {
                        Ico(Biometric.icon, kieu: .haiMau).soMau(Palette.hinhA, Palette.hinhB)
                            .font(.system(size: 44, weight: .light))
                            .opacity(busy ? 0.35 : 1)
                        if busy { ProgressView().controlSize(.regular).tint(Palette.mtBrandPrimary) }
                    }
                    .frame(width: 92, height: 92)
                    .background(Palette.oHinh, in: .rect(cornerRadius: 28, style: .continuous))
                }
                .buttonStyle(.bam)
                .disabled(busy || !Biometric.available)
                .padding(.vertical, 6)
                .accessibilityLabel("Thử lại \(Biometric.name)")
            }
            if let error {
                CauBaoVao(text: error, loai: loaiBao, giua: true)
            }
            Color.clear.frame(height: 0)
                .onChange(of: password) { _, _ in if loaiBao == .sai { error = nil; loaiBao = .thongTin } }
            if askPassword {
                HStack(spacing: 8) {
                    Group {
                        if showPassword {
                            TextField("", text: $password, prompt: Text("Mật khẩu MEGATECH").foregroundStyle(Brand.ink.opacity(0.45)))
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                        } else {
                            SecureField("", text: $password, prompt: Text("Mật khẩu MEGATECH").foregroundStyle(Brand.ink.opacity(0.45)))
                        }
                    }
                    .textContentType(.password)
                    .focused($focused)
                    .submitLabel(.go)
                    .onSubmit { Task { await checkPassword() } }
                    .font(.system(size: 16))
                    .foregroundStyle(Brand.ink)
                    .tint(Brand.lime)

                    Button {
                        let wasFocused = focused
                        showPassword.toggle()
                        if wasFocused { Task { @MainActor in focused = true } }
                    } label: {
                        Ico(showPassword ? "eye.slash" : "eye")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(Brand.mint)
                            .frame(width: 44, height: 44)
                    }
                    .buttonStyle(.bam)
                    .accessibilityLabel(showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu")
                }
                .padding(.leading, 18).padding(.trailing, 6)
                .oNhapVao(focused, sai: error != nil && loaiBao == .sai)

                limeButton(busy ? "Đang kiểm tra…" : "Xác nhận mật khẩu", icon: "key.fill", disabled: password.isEmpty) { await checkPassword() }
                if Biometric.available {
                    outline("Dùng \(Biometric.name)") {
                        askPassword = false
                        password = ""
                        showPassword = false
                        error = nil
                        focused = false
                        Task { await faceID() }
                    }
                }
            } else {
                Spacer(minLength: 10)
                limeButton(busy ? "Đang xác thực…" : buttonTitle, icon: Biometric.icon, disabled: false) { await faceID() }
            }
            if fallback {
                if !askPassword { outline("Nhập mật khẩu MEGATECH") { askPassword = true; error = nil; focused = true } }
                if Biometric.hasPasscode {
                    outline("Dùng mật mã iPhone") { Task { await passcode() } }
                }
            }
        }
        .onAppear {
            if !Biometric.available {
                fallback = true
                askPassword = true
                error = "Máy không dùng được \(Biometric.name). Nhập mật khẩu MEGATECH để mở."
            }
        }
        // Chỉ tự hỏi một lần cho mỗi lần hiện màn: huỷ hộp Face ID thì không bật lại liên tục, chạm nút để thử lại.
        // Chạy trong Task riêng: hộp Face ID làm app tạm "inactive" nên autoStart đổi ngay; nếu gắn với .task(id:) thì
        // SwiftUI huỷ việc đang chạy và lệnh mở phiên sau khi Face ID khớp bị huỷ theo (báo "đã huỷ", không vào được app).
        .onChange(of: autoStart, initial: true) { _, on in
            guard on, !autoTried, Biometric.available else { return }
            autoTried = true
            Task { await faceID() }
        }
        // Mỗi lần rời app rồi quay lại (màn này vẫn đang hiện) thì lại tự hỏi Face ID một lần.
        .onChange(of: lock.backgrounds) { _, _ in autoTried = false }
        .onChange(of: focused) { _, f in onEvent?(.typing(f)) }
    }
    private func limeButton(_ title: String, icon: String, disabled: Bool, _ action: @escaping () async -> Void) -> some View {
        Button { Task { await action() } } label: { NhanNutVao(title: title, icon: icon, busy: busy) }
            .buttonStyle(NutChinhStyle(cao: 54)).disabled(busy || disabled)
    }
    private func outline(_ title: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) { Text(title) }.buttonStyle(NutPhuStyle()).disabled(busy)
    }
    @MainActor private func faceID() async {
        guard !busy else { return }
        busy = true; error = nil; loaiBao = .thongTin
        // Xác thực xong sau khi app đã vào nền (ví dụ rời app lúc đang chờ) thì không tính: quay lại phải xác thực lại.
        let since = lock.backgrounds
        if warmUp && Biometric.available { UnlockPrefetch.shared.begin() }
        let r = await Biometric.check(reason)
        let ok = r == .ok && lock.backgrounds == since && UIApplication.shared.applicationState != .background
        // Số tải trước chỉ được dùng khi Face ID đúng và chưa rời app; còn lại bỏ ngay, không giữ lại trong bộ nhớ.
        if warmUp { if ok { UnlockPrefetch.shared.release() } else { UnlockPrefetch.shared.discard() } }
        switch r {
        case .ok: if ok { await unlocked() }
        case .cancelled: fallback = true
        case .failed(let m): fallback = true; error = m; onEvent?(.failed)
        case .unavailable(let m):
            fallback = true
            askPassword = true
            error = m + " Nhập mật khẩu MEGATECH để mở."
            focused = true
        }
        busy = false
    }
    @MainActor private func passcode() async {
        busy = true; error = nil; loaiBao = .thongTin
        let since = lock.backgrounds
        let ok = await Biometric.passcode(reason)
        // Giữ "đang xác thực" tới khi mở xong, để không tự hỏi thêm Face ID chồng lên.
        if ok && lock.backgrounds == since && UIApplication.shared.applicationState != .background { await unlocked() }
        busy = false
    }
    @MainActor private func checkPassword() async {
        guard !password.isEmpty else { return }
        busy = true; error = nil; loaiBao = .thongTin
        let since = lock.backgrounds
        let r = await API.reauth(password: password)
        switch r {
        case .ok:
            password = ""
            showPassword = false
            if lock.backgrounds == since && UIApplication.shared.applicationState != .background { await unlocked() }
        case .wrong(let m): error = m; loaiBao = .sai; onEvent?(.failed)
        case .expired: password = ""; showPassword = false; expired()
        }
        busy = false
    }
}

// MARK: Bản 23 (D5): ô nhập của màn vào theo mẫu Thẻ xanh (mau/nut-3). Nút dùng NutChinhStyle / NutPhuStyle chung. Nền màn vào giữ nguyên.
extension View {
    /// Ô nhập: nền trắng bo 18, cao 54, viền mảnh; đang gõ viền xanh 2; sai viền đỏ (câu báo nằm dưới ô).
    func oNhapVao(_ dangGo: Bool = false, sai: Bool = false) -> some View {
        frame(minHeight: 54)
            .background(Brand.field, in: .rect(cornerRadius: 18, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(sai ? Palette.baoA : dangGo ? Palette.mtBrandPrimary : Brand.line, lineWidth: sai || dangGo ? 2 : 1))
            .animation(.snappy(duration: 0.18), value: dangGo)
            .animation(.snappy(duration: 0.18), value: sai)
    }
}

/// Nhãn nút chính của màn vào: vòng tải nhỏ khi đang chờ (không dùng dải màu chạy quanh nút).
struct NhanNutVao: View {
    let title: String
    var icon: String? = nil
    var busy = false
    var body: some View {
        HStack(spacing: 8) {
            if busy { ProgressView().tint(.white) } else if let icon { Ico(icon) }
            Text(title)
        }
    }
}

/// Bản 23 (kiểm D5): ba loại câu báo ở màn vào. Chỉ sai email / mật khẩu mới tô đỏ ô nhập.
enum LoaiBaoVao {
    case sai, mang, thongTin
    static func tu(_ e: Error) -> LoaiBaoVao {
        if e is URLError { return .mang }
        if let a = e as? API.APIError {
            if a.status == 0 { return .mang }
            if [400, 401, 422].contains(a.status) { return .sai }  // 403 (khoá, chưa có), 429: thongTin
        }
        return .thongTin
    }
}

/// Câu báo dưới ô nhập: sai thì đỏ kèm tam giác; mất mạng màu cảnh báo kèm hình mất mạng; còn lại xám kèm hình thông tin.
struct CauBaoVao: View {
    let text: String
    var loai: LoaiBaoVao = .thongTin
    var giua = false
    var body: some View {
        Label(text, so: loai == .sai ? "exclamationmark.triangle.fill" : loai == .mang ? "wifi.exclamationmark" : "info.circle")
            .coChu(13.5, .semibold)
            .foregroundStyle(loai == .sai ? Palette.baoA : loai == .mang ? Palette.warn : Palette.muted)
            .multilineTextAlignment(giua ? .center : .leading)
            .frame(maxWidth: .infinity, alignment: giua ? .center : .leading)
    }
}
