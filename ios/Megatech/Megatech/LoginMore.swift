import SwiftUI
import AuthenticationServices
import CryptoKit

// Đăng nhập nhiều cách (plan docs/plans/2026-12-12-app-ios-duyet-apple-dang-nhap, bước B1–B4):
// tạo tài khoản bằng email (mã 6 số), Đăng nhập bằng Apple, Đăng nhập bằng Google. Tài khoản mới vào trạng thái
// "Chờ duyệt" trên máy chủ: app chỉ hiện màn chờ, không tab số liệu nào, cho tới khi chủ hệ thống duyệt trên web.

extension API {
    /// B1: gửi tên, email, mật khẩu; máy chủ gửi mã 6 số về email, trả bước "otp" kèm challengeId.
    static func signup(name: String, email: String, password: String) async throws -> LoginStep {
        try await request("/api/auth/signup", method: "POST", body: ["name": name, "email": email, "password": password])
    }
    /// B1: mã đúng thì máy chủ tạo tài khoản Chờ duyệt và mở phiên (bước "done").
    static func signupVerify(challengeId: String, code: String) async throws -> LoginStep {
        try await request("/api/auth/signup/verify", method: "POST", body: ["challengeId": challengeId, "code": code])
    }
    /// B2: token Apple + nonce gốc (Apple chỉ nhận bản băm SHA-256 của nonce). Tên chỉ có ở lần đầu người dùng cho phép.
    static func apple(identityToken: String, nonce: String, name: String?, authorizationCode: String?, remember: Bool) async throws -> LoginStep {
        var body: [String: Any] = ["identityToken": identityToken, "nonce": nonce, "remember": remember]
        // Mã một lần để máy chủ đổi lấy refresh token, dùng thu hồi khi xoá tài khoản (Apple bắt buộc).
        if let authorizationCode, !authorizationCode.isEmpty { body["authorizationCode"] = authorizationCode }
        if let name, !name.isEmpty { body["name"] = name }
        return try await request("/api/auth/apple", method: "POST", body: body)
    }
    /// B3: mã dùng một lần máy chủ trả về megatech://login?code=… đổi lấy phiên.
    static func appExchange(code: String) async throws -> LoginStep {
        try await request("/api/auth/app-exchange", method: "POST", body: ["code": code])
    }
    static func googleAppURL(remember: Bool) -> URL {
        var c = URLComponents(url: base.appendingPathComponent("api/auth/google/app"), resolvingAgainstBaseURL: false)!
        c.queryItems = [URLQueryItem(name: "remember", value: remember ? "1" : "0")]
        return c.url!
    }
}

/// Nonce cho Đăng nhập bằng Apple: chuỗi ngẫu nhiên gửi máy chủ, bản băm gửi Apple.
enum AppleNonce {
    static func make() -> String {
        let chars = Array("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-._")
        var g = SystemRandomNumberGenerator()
        return String((0..<32).map { _ in chars.randomElement(using: &g)! })
    }
    static func sha256(_ s: String) -> String {
        SHA256.hash(data: Data(s.utf8)).map { b in
            let h = String(b, radix: 16)
            return h.count == 1 ? "0" + h : h
        }.joined()
    }
}

/// B3: mở trang Google trong ASWebAuthenticationSession (không dùng WebView, không giữ cookie trình duyệt),
/// chờ máy chủ chuyển về megatech://login?code=… rồi trả mã.
@MainActor final class GoogleAppLogin: NSObject, ASWebAuthenticationPresentationContextProviding {
    private var session: ASWebAuthenticationSession?
    enum Outcome { case code(String), cancelled, failed(String) }

    func start(remember: Bool) async -> Outcome {
        await withCheckedContinuation { (cont: CheckedContinuation<Outcome, Never>) in
            let s = ASWebAuthenticationSession(url: API.googleAppURL(remember: remember), callbackURLScheme: "megatech") { url, error in
                if let e = error as? ASWebAuthenticationSessionError, e.code == .canceledLogin { cont.resume(returning: .cancelled); return }
                if let error { cont.resume(returning: .failed(error.localizedDescription)); return }
                let items = url.flatMap { URLComponents(url: $0, resolvingAgainstBaseURL: false)?.queryItems } ?? []
                if let code = items.first(where: { $0.name == "code" })?.value, !code.isEmpty { cont.resume(returning: .code(code)) }
                else { cont.resume(returning: .failed(items.first(where: { $0.name == "error" })?.value ?? "Google không trả về kết quả. Thử lại.")) }
            }
            s.presentationContextProvider = self
            s.prefersEphemeralWebBrowserSession = true
            session = s
            if !s.start() { cont.resume(returning: .failed("Không mở được trang Google.")) }
        }
    }
    nonisolated func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first ?? ASPresentationAnchor()
        }
    }
}

/// Hàng nút đăng nhập Apple + Google dưới form email (khung đăng nhập).
struct SocialLoginButtons: View {
    let busy: Bool
    let remember: Bool
    /// Trả bước đăng nhập (done / totp / otp…) cho LoginView xử lý như đăng nhập mật khẩu.
    let handle: (API.LoginStep) async -> Void
    let fail: (String) -> Void
    @Environment(\.colorScheme) private var scheme
    @State private var nonce = ""
    @State private var google = GoogleAppLogin()
    @State private var working = false

    var body: some View {
        VStack(spacing: 10) {
            HStack(spacing: 10) {
                Rectangle().fill(.white.opacity(0.18)).frame(height: 1)
                Text("hoặc").mtFont(.caption).foregroundStyle(Brand.mint)
                Rectangle().fill(.white.opacity(0.18)).frame(height: 1)
            }
            SignInWithAppleButton(.signIn) { req in
                nonce = AppleNonce.make()
                req.requestedScopes = [.fullName, .email]
                req.nonce = AppleNonce.sha256(nonce)
            } onCompletion: { result in
                Task { await apple(result) }
            }
            .signInWithAppleButtonStyle(scheme == .dark ? .white : .black)
            .frame(height: 48).clipShape(.rect(cornerRadius: 14))
            .disabled(busy || working)

            Button { Task { await googleLogin() } } label: {
                HStack(spacing: 10) {
                    Text("G").font(.system(size: 18, weight: .bold)).foregroundStyle(.white)
                    Text("Đăng nhập bằng Google").font(.system(size: 15, weight: .semibold)).foregroundStyle(.white)
                }
                .frame(maxWidth: .infinity, minHeight: 48)
                .background(.white.opacity(0.05), in: .rect(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(.white.opacity(0.28), lineWidth: 1.2))
                .contentShape(.rect)
            }
            .buttonStyle(.plain).disabled(busy || working)
        }
    }

    @MainActor private func apple(_ result: Result<ASAuthorization, Error>) async {
        switch result {
        case .failure(let e):
            if (e as? ASAuthorizationError)?.code == .canceled { return }
            fail("Apple không xác nhận được: \(e.localizedDescription)")
        case .success(let a):
            guard let c = a.credential as? ASAuthorizationAppleIDCredential, let t = c.identityToken, let token = String(data: t, encoding: .utf8) else {
                fail("Apple không trả mã đăng nhập. Thử lại."); return
            }
            let name = [c.fullName?.familyName, c.fullName?.middleName, c.fullName?.givenName].compactMap { $0 }.joined(separator: " ")
            working = true; defer { working = false }
            let code = c.authorizationCode.flatMap { String(data: $0, encoding: .utf8) }
            SessionStore.rememberSession = remember
            do { await handle(try await API.apple(identityToken: token, nonce: nonce, name: name, authorizationCode: code, remember: remember)) }
            catch where API.isEndpointUnavailable(error, allowMethodNotAllowed: true) { fail("Máy chủ chưa bật Đăng nhập bằng Apple.") }
            catch { fail(error.localizedDescription) }
        }
    }

    @MainActor private func googleLogin() async {
        working = true; defer { working = false }
        switch await google.start(remember: remember) {
        case .cancelled: return
        case .failed(let m): fail(m)
        case .code(let code):
            SessionStore.rememberSession = remember
            do { await handle(try await API.appExchange(code: code)) }
            catch where API.isEndpointUnavailable(error, allowMethodNotAllowed: true) { fail("Máy chủ chưa bật Đăng nhập bằng Google cho app.") }
            catch { fail(error.localizedDescription) }
        }
    }
}

/// B1: form tạo tài khoản. Gửi xong máy chủ trả bước mã 6 số; LoginView dùng lại màn nhập mã.
struct SignupForm: View {
    let busy: Bool
    let submit: (_ name: String, _ email: String, _ password: String) async -> Void
    let back: () -> Void
    @State private var name = ""
    @State private var email = ""
    @State private var password = ""
    @State private var again = ""
    @State private var showPassword = false

    private var trimmedEmail: String { email.trimmingCharacters(in: .whitespaces) }
    private var validEmail: Bool {
        let parts = trimmedEmail.split(separator: "@", omittingEmptySubsequences: false)
        return parts.count == 2 && !parts[0].isEmpty && parts[1].contains(".")
    }
    private var ready: Bool {
        !name.trimmingCharacters(in: .whitespaces).isEmpty && validEmail && password.count >= 10 && password == again && !busy
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Tài khoản mới phải được chủ hệ thống duyệt mới xem được số liệu.")
                .mtFont(.caption).foregroundStyle(Brand.mint)
            box { TextField("", text: $name, prompt: Text("Họ và tên").foregroundStyle(.white.opacity(0.45))).textContentType(.name) }
            box {
                TextField("", text: $email, prompt: Text("Email").foregroundStyle(.white.opacity(0.45)))
                    .textContentType(.username).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
            }
            if !trimmedEmail.isEmpty && !validEmail {
                Text(trimmedEmail.contains("@") ? "Email chưa hợp lệ (ví dụ: ten@congty.vn)." : "Email cần có ký tự @ (ví dụ: ten@congty.vn).")
                    .mtFont(.caption).foregroundStyle(Color(hex: 0xffb4a8))
            }
            HStack(spacing: 8) {
                Group {
                    if showPassword {
                        TextField("", text: $password, prompt: Text("Mật khẩu (từ 10 ký tự)").foregroundStyle(.white.opacity(0.45)))
                            .textInputAutocapitalization(.never).autocorrectionDisabled()
                    } else {
                        SecureField("", text: $password, prompt: Text("Mật khẩu (từ 10 ký tự)").foregroundStyle(.white.opacity(0.45)))
                    }
                }
                .textContentType(.newPassword)
                .font(.body).foregroundStyle(.white).tint(Brand.lime)
                Button { showPassword.toggle() } label: {
                    Image(systemName: showPassword ? "eye.slash" : "eye")
                        .mtFont(.cardHeader).foregroundStyle(Brand.mint).frame(width: 44, height: 44)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu")
            }
            .padding(.leading, 16).padding(.trailing, 6).padding(.vertical, 3)
            .background(.white.opacity(0.08), in: .rect(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(.white.opacity(0.18)))
            if !password.isEmpty && password.count < 10 {
                Text("Mật khẩu cần ít nhất 10 ký tự (hiện có \(password.count)/10).")
                    .mtFont(.caption).foregroundStyle(Color(hex: 0xffb4a8))
            }
            box {
                Group {
                    if showPassword {
                        TextField("", text: $again, prompt: Text("Nhập lại mật khẩu").foregroundStyle(.white.opacity(0.45)))
                            .textInputAutocapitalization(.never).autocorrectionDisabled()
                    } else {
                        SecureField("", text: $again, prompt: Text("Nhập lại mật khẩu").foregroundStyle(.white.opacity(0.45)))
                    }
                }
                .textContentType(.newPassword)
            }
            if !again.isEmpty && password != again {
                Text("Hai mật khẩu chưa khớp.").mtFont(.caption).foregroundStyle(Color(hex: 0xffb4a8))
            }
            Button { Task { await submit(name.trimmingCharacters(in: .whitespaces), trimmedEmail, password) } } label: {
                Text(busy ? "Đang gửi…" : "Tạo tài khoản")
                    .font(.system(size: 16, weight: .bold)).foregroundStyle(Brand.limeInk)
                    .frame(maxWidth: .infinity).padding(.vertical, 15)
                    .background(Brand.lime.opacity(ready ? 1 : 0.45), in: .rect(cornerRadius: 14))
            }.buttonStyle(.plain).disabled(!ready).padding(.top, 6)
            Button(action: back) {
                Text("Đã có tài khoản? Đăng nhập").mtFont(.cardHeader).underline().foregroundStyle(Brand.mint).frame(maxWidth: .infinity, minHeight: 44)
            }.buttonStyle(.plain)
        }
    }
    private func box<C: View>(@ViewBuilder _ c: () -> C) -> some View {
        c().font(.body).foregroundStyle(.white).tint(Brand.lime)
            .padding(.horizontal, 16).padding(.vertical, 13)
            .background(.white.opacity(0.08), in: .rect(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(.white.opacity(0.18)))
    }
}

/// B4: màn Chờ duyệt. Không tab, không số. Hỏi lại /api/auth/me mỗi 15 giây hoặc bấm "Kiểm tra ngay"; được duyệt thì vào app ngay.
struct PendingApprovalView: View {
    @Environment(AuthModel.self) private var auth
    @Environment(\.scenePhase) private var phase
    @State private var checking = false
    @State private var error: String?
    @State private var statusNote: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 18) {
                    Image(systemName: "hourglass").font(.system(size: 40, weight: .semibold)).foregroundStyle(Color.mtBrandPrimary)
                        .frame(width: 88, height: 88).background(Color.mtSurfaceCell, in: .circle).padding(.top, 40)
                    Text("Tài khoản đang chờ duyệt").font(.title2.bold()).foregroundStyle(Color.mtTextPrimary)
                    Text("Chủ hệ thống MEGATECH sẽ duyệt và cấp quyền cho tài khoản của bạn. Khi được duyệt, app tự mở, không cần đăng nhập lại.")
                        .mtFont(.body).foregroundStyle(Color.mtTextSecondary).multilineTextAlignment(.center)
                    if let m = auth.me {
                        Text(SessionStore.mask(m.email)).mtFont(.caption).foregroundStyle(Color.mtTextSecondary)
                    }
                    if let error {
                        Label(error, systemImage: "wifi.exclamationmark")
                            .mtFont(.caption).foregroundStyle(Color.bad).multilineTextAlignment(.center)
                    } else if let statusNote {
                        Text(statusNote).mtFont(.caption).foregroundStyle(Color.mtTextSecondary).multilineTextAlignment(.center)
                    }
                    VStack(spacing: 10) {
                        Button {
                            Task { await checkNow(manual: true) }
                        } label: {
                            HStack(spacing: 8) {
                                if checking { ProgressView().tint(Palette.onFill) }
                                Text(checking ? "Đang kiểm tra…" : "Kiểm tra ngay")
                            }
                            .mtFont(.body).fontWeight(.bold).foregroundStyle(Palette.onFill)
                            .frame(maxWidth: .infinity, minHeight: 46)
                            .background(Color.mtBrandPrimary.opacity(checking ? 0.65 : 1), in: .rect(cornerRadius: MT.rCell))
                        }
                        .buttonStyle(MTPressStyle())
                        .disabled(checking)

                        Button { Task { await auth.logout() } } label: { MoreButtonLabel(title: "Đăng xuất") }.buttonStyle(MTPressStyle())
                        NavigationLink { DeleteAccountView() } label: { MoreButtonLabel(title: "Xoá tài khoản", danger: true) }.buttonStyle(MTPressStyle())
                    }.padding(.top, 8)
                    Link("Chính sách bảo mật", destination: API.privacyURL).mtFont(.caption).underline().foregroundStyle(Color.mtTextSecondary)
                }
                .padding(.horizontal, 24).frame(maxWidth: 480).frame(maxWidth: .infinity)
            }
            .refreshable { await checkNow(manual: true) }
            .background(Color.mtBackground.ignoresSafeArea())
        }
        .task(id: phase == .active) {
            guard phase == .active else { return }
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(15))
                await checkNow(manual: false)
            }
        }
    }

    @MainActor private func checkNow(manual: Bool) async {
        guard !checking else { return }
        if manual { checking = true; error = nil; statusNote = nil }
        defer { if manual { checking = false } }
        do {
            let m = try await API.me()
            if !m.userId.isEmpty {
                auth.me = m
                error = nil
                if manual && m.pending {
                    statusNote = "Tài khoản vẫn đang chờ chủ hệ thống duyệt."
                }
            }
        } catch let e as API.APIError where e.status == 401 {
            auth.expired()
        } catch {
            if manual { self.error = error.localizedDescription }
        }
    }
}
