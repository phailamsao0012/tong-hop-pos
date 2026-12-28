import Foundation
import LocalAuthentication
import Security
import CommonCrypto
import UIKit
import Observation

/// Lưu phiên đăng nhập (token cookie thp_session) trong Keychain, chỉ đọc được trên máy này khi máy đang mở khoá.
/// Không lưu mật khẩu. Bản cũ để cookie trong HTTPCookieStorage → tự chuyển sang Keychain lần đầu mở app.
enum SessionStore {
    private static let service = "vn.megatech.pos.session"
    private static let tokenKey = "thp_session"
    private static let cachedMeKey = "thp_cached_me"
    private static let emailKey = "thp_last_email"
    private static let rememberKey = "thp_remember_session"
    private static let avatarKey = "thp_cached_avatar"
    private static let lock = NSLock()
    /// Phiên chỉ giữ trong bộ nhớ khi người dùng tắt "Nhớ máy này" ở màn đăng nhập (đóng hẳn app là tự xoá).
    private static var transientToken: String?

    static var rememberSession: Bool {
        get { UserDefaults.standard.object(forKey: rememberKey) as? Bool ?? true }
        set {
            lock.lock(); defer { lock.unlock() }
            UserDefaults.standard.set(newValue, forKey: rememberKey)
            if !newValue {
                if let saved = Keychain.read(service: service, account: tokenKey), !saved.isEmpty {
                    transientToken = saved
                }
                Keychain.delete(service: service, account: tokenKey)
            } else if let mem = transientToken, !mem.isEmpty {
                Keychain.write(mem, service: service, account: tokenKey)
                transientToken = nil
            }
        }
    }

    private static func unlockedReadToken() -> String? {
        if let t = transientToken, !t.isEmpty { return t }
        return Keychain.read(service: service, account: tokenKey)
    }

    private static func unlockedWriteToken(_ newValue: String?) {
        let remember = UserDefaults.standard.object(forKey: rememberKey) as? Bool ?? true
        if let newValue, !newValue.isEmpty {
            if remember {
                transientToken = nil
                Keychain.write(newValue, service: service, account: tokenKey)
            } else {
                transientToken = newValue
                Keychain.delete(service: service, account: tokenKey)
            }
        } else {
            transientToken = nil
            Keychain.delete(service: service, account: tokenKey)
            Keychain.delete(service: service, account: cachedMeKey)
        }
    }

    /// Hồ sơ phiên gần nhất lưu trong Keychain để mở app dưới 2 giây (E2.3: Stale-While-Revalidate khi đã tắt hỏi Face ID lúc mở app).
    static var cachedMe: API.Me? {
        get {
            lock.lock(); defer { lock.unlock() }
            guard unlockedReadToken() != nil,
                  let raw = Keychain.read(service: service, account: cachedMeKey),
                  let data = raw.data(using: .utf8) else { return nil }
            return try? JSONDecoder().decode(API.Me.self, from: data)
        }
        set {
            lock.lock(); defer { lock.unlock() }
            let remember = UserDefaults.standard.object(forKey: rememberKey) as? Bool ?? true
            guard remember, let newValue, let data = try? JSONEncoder().encode(newValue),
                  let raw = String(data: data, encoding: .utf8) else {
                Keychain.delete(service: service, account: cachedMeKey)
                return
            }
            Keychain.write(raw, service: service, account: cachedMeKey)
        }
    }

    /// Ảnh đại diện cắt tròn của tài khoản hiện tại (Data URL JPEG lưu trên máy để hiện tức thì ở tab Thêm & Cá nhân).
    static var cachedAvatarDataUrl: String? {
        get { UserDefaults.standard.string(forKey: avatarKey) }
        set {
            if let newValue, !newValue.isEmpty { UserDefaults.standard.set(newValue, forKey: avatarKey) }
            else { UserDefaults.standard.removeObject(forKey: avatarKey) }
        }
    }

    static var token: String? {
        get { lock.lock(); defer { lock.unlock() }; return unlockedReadToken() }
        set { lock.lock(); defer { lock.unlock() }; unlockedWriteToken(newValue) }
    }
    static var hasSession: Bool { token != nil }
    /// Email lần đăng nhập gần nhất (để chào "Chào mừng trở lại"). Không phải bí mật, để trong UserDefaults.
    static var lastEmail: String? {
        get { UserDefaults.standard.string(forKey: emailKey) }
        set { UserDefaults.standard.set(newValue, forKey: emailKey) }
    }

    /// Chuyển phiên cũ từ HTTPCookieStorage sang Keychain rồi xoá cookie đó khỏi kho cookie; nâng mức bảo vệ Keychain.
    static func migrate() {
        lock.lock(); defer { lock.unlock() }
        let remember = UserDefaults.standard.object(forKey: rememberKey) as? Bool ?? true
        if !remember {
            unlockedWriteToken(nil)
            UserDefaults.standard.removeObject(forKey: rememberKey)
        } else if let existing = Keychain.read(service: service, account: tokenKey), !existing.isEmpty {
            Keychain.write(existing, service: service, account: tokenKey)
        }
        let jar = HTTPCookieStorage.shared
        for c in jar.cookies ?? [] where c.name == tokenKey {
            if unlockedReadToken() == nil, !c.value.isEmpty, (c.expiresDate ?? .distantFuture) > .now {
                unlockedWriteToken(c.value)
            }
            jar.deleteCookie(c)
        }
    }
    /// Đọc Set-Cookie của phản hồi: thp_session → Keychain; cookie khác (thp_device…) → HTTPCookieStorage.
    /// Tự tách header (HTTPCookie bỏ cookie Secure khi thử trên http://localhost).
    /// `sent`: token đã gửi kèm request. Phiên trên máy đổi trong lúc chờ (đăng xuất, đăng nhập lại) thì bỏ qua thp_session
    /// của phản hồi cũ, để phản hồi chậm không xoá phiên mới.
    static func absorb(_ resp: URLResponse?, sent: String?) {
        guard let http = resp as? HTTPURLResponse, let url = http.url, let raw = http.value(forHTTPHeaderField: "Set-Cookie"), !raw.isEmpty else { return }
        lock.lock(); defer { lock.unlock() }
        let parts = raw.replacingOccurrences(of: #",(?=\s*[A-Za-z0-9_\-]+=)"#, with: "\u{1}", options: .regularExpression).split(separator: "\u{1}")
        for part in parts {
            let attrs = part.split(separator: ";").map { $0.trimmingCharacters(in: .whitespaces) }
            guard let first = attrs.first, let eq = first.firstIndex(of: "=") else { continue }
            let name = String(first[..<eq]), value = String(first[first.index(after: eq)...])
            var expires: Date? = nil
            for a in attrs.dropFirst() {
                let kv = a.split(separator: "=", maxSplits: 1).map(String.init)
                guard kv.count == 2 else { continue }
                if kv[0].lowercased() == "max-age", let n = Double(kv[1]) { expires = Date().addingTimeInterval(n) }
                else if kv[0].lowercased() == "expires", expires == nil { expires = Fmt.httpDate(kv[1]) }
            }
            let dead = value.isEmpty || (expires.map { $0 <= .now } ?? false)
            if name == tokenKey {
                if unlockedReadToken() == sent { unlockedWriteToken(dead ? nil : value) }
                continue
            }
            let host = url.host ?? ""
            HTTPCookieStorage.shared.cookies?.filter { $0.name == name }.forEach { HTTPCookieStorage.shared.deleteCookie($0) }
            if !dead, let c = HTTPCookie(properties: [.name: name, .value: value, .domain: host, .path: "/", .expires: expires ?? Date().addingTimeInterval(86400 * 180)]) { HTTPCookieStorage.shared.setCookie(c) }
        }
    }
    /// Header Cookie gửi kèm mỗi request (kể cả trên http://localhost khi thử, nơi cookie Secure không được URLSession tự gửi).
    static func cookieHeader(for url: URL) -> String? {
        lock.lock(); defer { lock.unlock() }
        let host = url.host ?? ""
        var parts = (HTTPCookieStorage.shared.cookies ?? []).filter { c in
            c.name != tokenKey && (c.expiresDate ?? .distantFuture) > .now && (host == c.domain || host.hasSuffix(c.domain.hasPrefix(".") ? c.domain : "." + c.domain))
        }.map { "\($0.name)=\($0.value)" }
        if let t = unlockedReadToken() { parts.append("\(tokenKey)=\(t)") }
        return parts.isEmpty ? nil : parts.joined(separator: "; ")
    }
    static func clear() {
        lock.lock(); defer { lock.unlock() }
        unlockedWriteToken(nil)
        Keychain.delete(service: service, account: cachedMeKey)
        UserDefaults.standard.removeObject(forKey: rememberKey)
        UserDefaults.standard.removeObject(forKey: avatarKey)
        let jar = HTTPCookieStorage.shared
        for c in jar.cookies ?? [] { jar.deleteCookie(c) }
    }
    /// "vu***@gmail.com": 2 ký tự đầu + *** + @tên miền.
    static func mask(_ email: String) -> String {
        let p = email.split(separator: "@", maxSplits: 1)
        guard p.count == 2 else { return email }
        return String(p[0].prefix(2)) + "***@" + p[1]
    }
}

enum Keychain {
    static func read(service: String, account: String) -> String? {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account, kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }
    static func write(_ value: String, service: String, account: String) {
        let data = Data(value.utf8)
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
        let attrs: [String: Any] = [kSecValueData as String: data, kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        let status = SecItemUpdate(q as CFDictionary, attrs as CFDictionary)
        if status == errSecSuccess { return }
        if status == errSecItemNotFound {
            SecItemAdd(q.merging(attrs) { $1 } as CFDictionary, nil)
        } else if status != errSecInteractionNotAllowed {
            SecItemDelete(q as CFDictionary)
            SecItemAdd(q.merging(attrs) { $1 } as CFDictionary, nil)
        }
    }
    static func delete(service: String, account: String) {
        SecItemDelete([kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account] as CFDictionary)
    }
}

/// Tên máy gửi lên máy chủ (X-Megatech-Device) để danh sách thiết bị dễ đọc: "iPhone 15 Pro".
enum DeviceName {
    static let current: String = {
        var id = ProcessInfo.processInfo.environment["SIMULATOR_MODEL_IDENTIFIER"] ?? ""
        if id.isEmpty {
            var u = utsname(); uname(&u)
            id = withUnsafeBytes(of: &u.machine) { b in String(decoding: b.prefix { $0 != 0 }, as: UTF8.self) }
        }
        return models[id] ?? UIDevice.current.model
    }()
    private static let models: [String: String] = [
        "iPhone12,1": "iPhone 11", "iPhone12,3": "iPhone 11 Pro", "iPhone12,5": "iPhone 11 Pro Max", "iPhone12,8": "iPhone SE",
        "iPhone13,1": "iPhone 12 mini", "iPhone13,2": "iPhone 12", "iPhone13,3": "iPhone 12 Pro", "iPhone13,4": "iPhone 12 Pro Max",
        "iPhone14,4": "iPhone 13 mini", "iPhone14,5": "iPhone 13", "iPhone14,2": "iPhone 13 Pro", "iPhone14,3": "iPhone 13 Pro Max", "iPhone14,6": "iPhone SE",
        "iPhone14,7": "iPhone 14", "iPhone14,8": "iPhone 14 Plus", "iPhone15,2": "iPhone 14 Pro", "iPhone15,3": "iPhone 14 Pro Max",
        "iPhone15,4": "iPhone 15", "iPhone15,5": "iPhone 15 Plus", "iPhone16,1": "iPhone 15 Pro", "iPhone16,2": "iPhone 15 Pro Max",
        "iPhone17,3": "iPhone 16", "iPhone17,4": "iPhone 16 Plus", "iPhone17,1": "iPhone 16 Pro", "iPhone17,2": "iPhone 16 Pro Max", "iPhone17,5": "iPhone 16e",
        "iPhone18,3": "iPhone 17", "iPhone18,1": "iPhone 17 Pro", "iPhone18,2": "iPhone 17 Pro Max", "iPhone18,4": "iPhone Air",
    ]
}

/// Xác thực sinh trắc học. Chỉ dùng Face ID / Touch ID (không để iOS tự hiện màn nhập mật mã xám);
/// khi không dùng được thì màn của app đưa ra lựa chọn "Nhập mật khẩu MEGATECH" hoặc "Dùng mật mã iPhone".
/// Đang hiện hộp Face ID của chính app (app tạm "inactive") → không phủ màn che đa nhiệm lên trên.
/// Face ID đúng thì app còn "inactive" thêm một lúc trong khi hộp mờ dần (máy chậm có khi quá nửa giây): giữ cờ tới khi
/// app active lại (tối đa `hold`), để màn che không chớp lên giữa lúc vừa vào app. Sai, huỷ hay app vào nền thì bỏ cờ ngay
/// (màn đa nhiệm phải che).
@Observable final class BiometricPrompt {
    static let shared = BiometricPrompt()
    var active = false
    @ObservationIgnored private var asking = false
    @ObservationIgnored private var round = 0
    @ObservationIgnored private var sceneActive = true
    @MainActor func begin() { round += 1; asking = true; active = true }
    @MainActor func end(ok: Bool) {
        asking = false
        if !ok || sceneActive { active = false; return }
        let r = round
        Task { @MainActor in
            try? await Task.sleep(for: Self.hold)
            if self.round == r && !self.asking && self.active {
                self.active = false
                // Bản Debug: hết trần mà app chưa active lại (màn che sẽ hiện tới khi active), để log cho thấy lần nào chạm trần.
                LaunchClock.mark("co-face-id-het-tran")
            }
        }
    }
    /// Gọi mỗi lần trạng thái app đổi (MegatechApp, onChange của scenePhase).
    @MainActor func sceneChanged(active isActive: Bool, background: Bool) {
        // Bản Debug: lúc app active lại sau Face ID đúng (cờ còn giữ), để đo app "inactive" bao lâu sau "face-id-dung".
        if isActive && !sceneActive && active && !asking { LaunchClock.mark("active-lai-sau-face-id") }
        sceneActive = isActive
        if background || (isActive && !asking) { active = false }
    }
    /// Trần giữ cờ sau Face ID đúng: 1 giây trên iPhone (khe màn đa nhiệm QA chấp nhận). Máy ảo trên máy chạy CI (chậm, nhiều việc
    /// cùng lúc) có lúc giữ hộp Face ID mờ dần hơn 1 giây (log "co-face-id-het-tran"), làm video xem trước chớp màn che,
    /// nên riêng máy ảo trần là 3 giây. Bản cài lên iPhone luôn là 1 giây.
    #if targetEnvironment(simulator)
    private static let hold: Duration = .seconds(3)
    #else
    private static let hold: Duration = .seconds(1)
    #endif
}

enum Biometric {
    enum Outcome: Equatable { case ok, cancelled, failed(String), unavailable(String) }
    static var name: String {
        let c = LAContext(); _ = c.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
        switch c.biometryType { case .faceID: return "Face ID"; case .touchID: return "Touch ID"; case .opticID: return "Optic ID"; default: return "Face ID" }
    }
    static var icon: String { let c = LAContext(); _ = c.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil); return c.biometryType == .touchID ? "touchid" : "faceid" }
    static var available: Bool { LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) }
    static var hasPasscode: Bool { LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) }

    @MainActor static func check(_ reason: String) async -> Outcome {
        #if DEBUG
        // Lượt chụp CI đoạn 12–15 (MEGATECH_SKIP_FACEID=1): máy ảo chậm làm lệnh giả lập Face ID kẹt, nên coi như khớp ngay,
        // vẫn ghi đủ mốc hoi-face-id / face-id-dung để workflow chờ như cũ. Bản phát hành không có đoạn này.
        if ProcessInfo.processInfo.environment["MEGATECH_SKIP_FACEID"] == "1" {
            BiometricPrompt.shared.begin()
            LaunchClock.mark("hoi-face-id")
            LaunchClock.mark("face-id-dung")
            BiometricPrompt.shared.end(ok: true)
            return .ok
        }
        #endif
        let ctx = LAContext(); ctx.localizedCancelTitle = "Để sau"; ctx.localizedFallbackTitle = ""
        var err: NSError?
        guard ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err) else {
            switch LAError.Code(rawValue: err?.code ?? 0) {
            case .biometryNotEnrolled: return .unavailable("Máy chưa cài \(name).")
            case .biometryLockout: return .unavailable("\(name) đang bị khoá do thử sai nhiều lần.")
            default: return .unavailable("Máy không dùng được \(name).")
            }
        }
        BiometricPrompt.shared.begin()
        var passed = false
        defer { BiometricPrompt.shared.end(ok: passed) }
        // Mốc thời gian lúc mở app (chỉ bản Debug ghi log, kế hoạch 1.2).
        LaunchClock.mark("hoi-face-id")
        do {
            let ok = try await ctx.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: reason)
            passed = ok
            if ok { LaunchClock.mark("face-id-dung") }
            return ok ? .ok : .failed("Chưa xác thực được, thử lại.")
        }
        catch let e as LAError {
            switch e.code {
            case .userCancel, .appCancel, .systemCancel, .userFallback: return .cancelled
            case .biometryLockout: return .unavailable("\(name) đang bị khoá do thử sai nhiều lần.")
            default: return .failed("Chưa xác thực được, thử lại.")
            }
        } catch { return .failed("Chưa xác thực được, thử lại.") }
    }
    @MainActor static func verify(_ reason: String) async -> Bool { await check(reason) == .ok }
    /// Lựa chọn cuối: mật mã iPhone (màn hệ thống).
    @MainActor static func passcode(_ reason: String) async -> Bool {
        let ctx = LAContext(); ctx.localizedCancelTitle = "Để sau"
        BiometricPrompt.shared.begin()
        var passed = false
        defer { BiometricPrompt.shared.end(ok: passed) }
        do { passed = try await ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason); return passed } catch { return false }
    }
}

/// Mã PIN 6 số riêng của ứng dụng (E1 + E3.5: Cá nhân › Bảo mật › Đổi PIN), băm PBKDF2-HMAC-SHA256 lưu trong Keychain.
enum AppPinStore {
    private static let service = "vn.megatech.pos.pin"
    private static let hashAccount = "thp_pin_hash"
    private static let saltAccount = "thp_pin_salt"
    private static let rounds: UInt32 = 120_000

    static var hasPin: Bool {
        Keychain.read(service: service, account: hashAccount) != nil &&
        Keychain.read(service: service, account: saltAccount) != nil
    }

    static func save(pin: String) -> Bool {
        let clean = pin.filter(\.isNumber)
        guard clean.count == 6 else { return false }
        var saltBytes = [UInt8](repeating: 0, count: 16)
        guard SecRandomCopyBytes(kSecRandomDefault, saltBytes.count, &saltBytes) == errSecSuccess else { return false }
        let salt = Data(saltBytes)
        guard let derived = derive(pin: clean, salt: salt) else { return false }
        Keychain.write(salt.base64EncodedString(), service: service, account: saltAccount)
        Keychain.write(derived.base64EncodedString(), service: service, account: hashAccount)
        return true
    }

    static func verify(pin: String) -> Bool {
        let clean = pin.filter(\.isNumber)
        guard clean.count == 6,
              let saltB64 = Keychain.read(service: service, account: saltAccount),
              let hashB64 = Keychain.read(service: service, account: hashAccount),
              let salt = Data(base64Encoded: saltB64),
              let expected = Data(base64Encoded: hashB64),
              let actual = derive(pin: clean, salt: salt),
              actual.count == expected.count else { return false }
        var diff: UInt8 = 0
        for i in 0..<actual.count { diff |= actual[i] ^ expected[i] }
        return diff == 0
    }

    static func clear() {
        Keychain.delete(service: service, account: hashAccount)
        Keychain.delete(service: service, account: saltAccount)
    }

    private static func derive(pin: String, salt: Data) -> Data? {
        let passwordData = Data(pin.utf8)
        var out = [UInt8](repeating: 0, count: 32)
        let status = passwordData.withUnsafeBytes { pwPtr in
            salt.withUnsafeBytes { saltPtr in
                CCKeyDerivationPBKDF(
                    CCPBKDFAlgorithm(kCCPBKDF2),
                    pwPtr.baseAddress?.assumingMemoryBound(to: Int8.self),
                    passwordData.count,
                    saltPtr.baseAddress?.assumingMemoryBound(to: UInt8.self),
                    salt.count,
                    CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
                    rounds,
                    &out,
                    out.count
                )
            }
        }
        return status == kCCSuccess ? Data(out) : nil
    }
}
