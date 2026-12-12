import SwiftUI

// Xoá tài khoản ngay trong app (Apple 5.1.1(v), plan 2026-12-12 bước A3). Gọi POST /api/auth/delete-account;
// máy chủ xoá thật tài khoản, ghi nhật ký, thu hồi đăng nhập Apple nếu có. Máy chủ chưa có chức năng thì báo rõ, không giả vờ đã xoá.

extension API {
    static func deleteAccount(password: String) async throws {
        _ = try await request("/api/auth/delete-account", method: "POST", body: ["password": password, "confirm": "XOA"]) as AnyDecodable
    }
}

struct DeleteAccountView: View {
    @Environment(AuthModel.self) private var auth
    @State private var password = ""
    @State private var typed = ""
    @State private var error: String?
    @State private var busy = false
    @State private var asking = false

    private var ready: Bool { !password.isEmpty && typed.trimmingCharacters(in: .whitespaces).uppercased() == "XOA" && !busy }

    var body: some View {
        Form {
            Section {
                Text("Xoá tài khoản sẽ xoá hẳn tài khoản đăng nhập MEGATECH của anh/chị trên máy chủ: email đăng nhập, mật khẩu, mã 2 lớp, thiết bị và phiên đăng nhập, liên kết Apple / Google. Mọi máy đang đăng nhập sẽ bị đăng xuất. Không khôi phục được.")
                    .font(.footnote)
                Text("Đơn hàng, doanh số và hồ sơ nhân sự là dữ liệu của công ty, không bị xoá theo tài khoản; nhật ký chỉ giữ dòng \"đã xoá tài khoản\" theo quy định.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            Section("Xác nhận") {
                SecureField("Mật khẩu hiện tại", text: $password).textContentType(.password)
                TextField("Gõ XOA để xác nhận", text: $typed).textInputAutocapitalization(.characters).autocorrectionDisabled()
            }
            if let error { Text(error).font(.caption).foregroundStyle(Color.bad) }
            Section {
                Button(role: .destructive) { asking = true } label: {
                    Text(busy ? "Đang xoá…" : "Xoá tài khoản vĩnh viễn").frame(maxWidth: .infinity)
                }.disabled(!ready)
            } footer: {
                Text("Tài khoản đăng nhập bằng Apple hoặc Google chưa đặt mật khẩu: để trống mật khẩu không được, hãy đặt mật khẩu ở Bảo mật trước, hoặc nhờ chủ hệ thống xoá trên web.")
            }
        }
        .navigationTitle("Xoá tài khoản").navigationBarTitleDisplayMode(.inline)
        .confirmationDialog("Xoá hẳn tài khoản này?", isPresented: $asking, titleVisibility: .visible) {
            Button("Xoá vĩnh viễn", role: .destructive) { Task { await run() } }
            Button("Hủy", role: .cancel) {}
        } message: { Text("Không khôi phục được.") }
    }

    @MainActor private func run() async {
        busy = true; defer { busy = false }
        error = nil
        do {
            try await API.deleteAccount(password: password)
            await auth.forgetAccount()
            auth.notice = "Đã xoá tài khoản."
        } catch let e as API.APIError where e.status == 404 || e.status == 405 {
            error = "Máy chủ chưa có chức năng xoá tài khoản. Chưa có gì bị xoá."
        } catch {
            self.error = error.localizedDescription
        }
    }
}
