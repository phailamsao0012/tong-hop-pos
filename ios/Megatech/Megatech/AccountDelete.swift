import SwiftUI
import AuthenticationServices

// Xoá tài khoản ngay trong app (Apple 5.1.1(v), plan 2026-12-12 bước A3 + B5). Gọi POST /api/auth/delete-account;
// máy chủ xoá thật tài khoản, ghi nhật ký, thu hồi đăng nhập Apple nếu có. Máy chủ chưa có chức năng thì báo rõ, không giả vờ đã xoá.
// Tài khoản có mật khẩu: xác nhận bằng mật khẩu. Chỉ đăng nhập bằng Apple: đăng nhập Apple lại một lần (gửi identityToken).
// Chỉ đăng nhập bằng Google: máy chủ chỉ nhận khi phiên vừa đăng nhập trong 10 phút, không thì báo đăng nhập lại.

extension API {
    static func deleteAccount(password: String?, appleToken: String? = nil, nonce: String? = nil, authorizationCode: String? = nil) async throws {
        var body: [String: Any] = ["confirm": "XOA"]
        if let password, !password.isEmpty { body["password"] = password }
        if let appleToken { body["identityToken"] = appleToken; body["nonce"] = nonce ?? "" }
        if let authorizationCode, !authorizationCode.isEmpty { body["authorizationCode"] = authorizationCode }
        _ = try await request("/api/auth/delete-account", method: "POST", body: body) as AnyDecodable
    }
}

struct DeleteAccountView: View {
    @Environment(AuthModel.self) private var auth
    @Environment(\.colorScheme) private var scheme
    @State private var password = ""
    @State private var typed = ""
    @State private var error: String?
    @State private var busy = false
    @State private var asking = false
    @State private var nonce = ""

    private var usesPassword: Bool { auth.me?.hasPassword != false }
    private var appleOnly: Bool { !usesPassword && (auth.me?.providers ?? []).contains("apple") }
    private var confirmed: Bool { typed.trimmingCharacters(in: .whitespaces).uppercased() == "XOA" && !busy }
    private var ready: Bool { confirmed && (!usesPassword || !password.isEmpty) }

    var body: some View {
        Form {
            Section {
                Text("Xoá tài khoản sẽ xoá hẳn tài khoản đăng nhập MEGATECH của bạn trên máy chủ: email đăng nhập, mật khẩu, mã 2 lớp, thiết bị và phiên đăng nhập, liên kết Apple / Google. Mọi máy đang đăng nhập sẽ bị đăng xuất. Không khôi phục được.")
                    .font(.footnote)
                Text("Đơn hàng, doanh số và hồ sơ nhân sự là dữ liệu của công ty, không bị xoá theo tài khoản; nhật ký chỉ giữ dòng \"đã xoá tài khoản\" theo quy định.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            Section("Xác nhận") {
                if usesPassword { SecureField("Mật khẩu hiện tại", text: $password).textContentType(.password) }
                TextField("Gõ XOA để xác nhận", text: $typed).textInputAutocapitalization(.characters).autocorrectionDisabled()
            }
            if let error { Text(error).font(.caption).foregroundStyle(Color.bad) }
            Section {
                if appleOnly {
                    SignInWithAppleButton(.continue) { req in
                        nonce = AppleNonce.make()
                        req.requestedScopes = []
                        req.nonce = AppleNonce.sha256(nonce)
                    } onCompletion: { result in
                        Task { await withApple(result) }
                    }
                    .signInWithAppleButtonStyle(scheme == .dark ? .white : .black)
                    .frame(height: 44).disabled(!confirmed)
                } else {
                    Button(role: .destructive) { asking = true } label: {
                        Text(busy ? "Đang xoá…" : "Xoá tài khoản vĩnh viễn").frame(maxWidth: .infinity)
                    }.disabled(!ready)
                }
            } footer: {
                if appleOnly { Text("Tài khoản đăng nhập bằng Apple: xác nhận bằng Apple một lần nữa để xoá.") }
                else if !usesPassword { Text("Tài khoản đăng nhập bằng Google: nếu máy chủ báo cần đăng nhập lại, hãy đăng xuất, đăng nhập Google rồi xoá ngay.") }
            }
        }
        .navigationTitle("Xoá tài khoản").navigationBarTitleDisplayMode(.inline)
        .confirmationDialog("Xoá hẳn tài khoản này?", isPresented: $asking, titleVisibility: .visible) {
            Button("Xoá vĩnh viễn", role: .destructive) { Task { await run(password: usesPassword ? password : nil) } }
            Button("Hủy", role: .cancel) {}
        } message: { Text("Không khôi phục được.") }
    }

    @MainActor private func withApple(_ result: Result<ASAuthorization, Error>) async {
        switch result {
        case .failure(let e):
            if (e as? ASAuthorizationError)?.code != .canceled { error = e.localizedDescription }
        case .success(let a):
            guard let c = a.credential as? ASAuthorizationAppleIDCredential, let t = c.identityToken, let token = String(data: t, encoding: .utf8) else {
                error = "Apple không trả mã xác nhận. Thử lại."; return
            }
            await run(password: nil, appleToken: token, code: c.authorizationCode.flatMap { String(data: $0, encoding: .utf8) })
        }
    }

    @MainActor private func run(password: String?, appleToken: String? = nil, code: String? = nil) async {
        busy = true; defer { busy = false }
        error = nil
        do {
            try await API.deleteAccount(password: password, appleToken: appleToken, nonce: appleToken == nil ? nil : nonce, authorizationCode: code)
            await auth.forgetAccount()
            auth.notice = "Đã xoá tài khoản."
        } catch let e as API.APIError where e.status == 404 || e.status == 405 {
            error = "Máy chủ chưa có chức năng xoá tài khoản. Chưa có gì bị xoá."
        } catch {
            self.error = error.localizedDescription
        }
    }
}
