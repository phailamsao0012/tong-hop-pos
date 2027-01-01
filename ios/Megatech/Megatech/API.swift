import Foundation

extension API {
    /// Chỉ các số tổng hợp của người lên đơn, từ cùng phản hồi Vận đơn đang gọi.
    struct VanDonSellerRow: Decodable, Identifiable {
        let key: String; let label: String; let dept: String?
        let closed: Double; let sent: Double; let sentNet: Double
        let returned: Double; let returnedNet: Double
        let returnRate: Double?; let returnRateNet: Double?
        // Bản 31: trang một người lên đơn đọc thêm các ô này (máy chủ có sẵn); máy chủ cũ thiếu thì để trống.
        var team: String? = nil
        var confirmed: Double? = nil; var failed: Double? = nil; var delivered: Double? = nil
        var confirmRate: Double? = nil
        var id: String { key }
    }
}
import UniformTypeIdentifiers

/// Gọi API của web posmegatech.com (12/12/2026: trỏ thẳng, bỏ chuyển hướng 307 từ tên miền io.vn). Phiên đăng nhập là cookie `thp_session`; app giữ token trong Keychain
/// (SessionStore) và tự gắn vào header Cookie, kèm X-Megatech-Client / X-Megatech-Device để máy chủ ghi đúng tên máy.
enum API {
    /// Bản DEBUG (hoặc máy ảo Simulator khi kiểm thử tự động bản Release với máy chủ DEMO_MODE=1 cục bộ) cho phép trỏ sang MEGATECH_BASE;
    /// bản phát hành trên thiết bị thật / TestFlight / App Store (`iphoneos` Release) luôn khoá cứng vào `https://posmegatech.com`.
    static let base: URL = {
        #if DEBUG || targetEnvironment(simulator)
        if let s = ProcessInfo.processInfo.environment["MEGATECH_BASE"], let u = URL(string: s) { return u }
        #endif
        return URL(string: "https://posmegatech.com")!
    }()
    /// Hạn mỗi request: 45 giây; bản Debug khi chạy lượt tự xem (MEGATECH_TOUR) 120 giây, vì web ảo một luồng trên máy CI có lúc
    /// trả một báo cáo mất gần 90 giây. Bản phát hành không đổi.
    static let requestTimeout: TimeInterval = {
        #if DEBUG
        if ProcessInfo.processInfo.environment["MEGATECH_TOUR"]?.isEmpty == false { return 120 }
        #endif
        return 45
    }()
    /// G1.2 (Lần 8 — 18/12/2026): Không cho `URLSession` tự đi theo chuyển hướng 3xx (ví dụ máy chủ đẩy đường mới chưa mở hoặc phiên hết hạn về `/login`),
    /// để `API.request` phân biệt rõ đường chưa có trên máy chủ với hết phiên đăng nhập.
    private final class NoRedirectSessionDelegate: NSObject, URLSessionTaskDelegate, Sendable {
        func urlSession(
            _ session: URLSession,
            task: URLSessionTask,
            willPerformHTTPRedirection response: HTTPURLResponse,
            newRequest request: URLRequest,
            completionHandler: @escaping (URLRequest?) -> Void
        ) {
            completionHandler(nil)
        }
    }
    private static let noRedirectDelegate = NoRedirectSessionDelegate()

    static let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.httpCookieStorage = nil
        c.httpShouldSetCookies = false
        c.urlCache = nil
        c.requestCachePolicy = .reloadIgnoringLocalCacheData
        c.timeoutIntervalForRequest = requestTimeout
        return URLSession(configuration: c, delegate: noRedirectDelegate, delegateQueue: nil)
    }()
    /// Như `session` nhưng chờ tới 90 giây (bot hỏi số lần đầu có thể mất vài chục giây).
    static let slowSession: URLSession = {
        let c = URLSessionConfiguration.default
        c.httpCookieStorage = nil
        c.httpShouldSetCookies = false
        c.urlCache = nil
        c.requestCachePolicy = .reloadIgnoringLocalCacheData
        c.timeoutIntervalForRequest = max(90, requestTimeout)
        return URLSession(configuration: c, delegate: noRedirectDelegate, delegateQueue: nil)
    }()
    /// Như `session` nhưng không có bộ nhớ đệm phản hồi (không ghi gì xuống máy, kể cả Cache.db): phần tải trước lúc hộp Face ID
    /// đang hiện (UnlockPrefetch) dùng, để số tải trước khi mở khóa chỉ nằm trong bộ nhớ, kể cả với đường dẫn máy chủ chưa gửi no-store.
    static let memoryOnlySession: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.httpCookieStorage = nil
        c.httpShouldSetCookies = false
        c.urlCache = nil
        c.requestCachePolicy = .reloadIgnoringLocalCacheData
        c.timeoutIntervalForRequest = requestTimeout
        return URLSession(configuration: c, delegate: noRedirectDelegate, delegateQueue: nil)
    }()

    /// Phiên bản app (MARKETING_VERSION + số build) gửi trong User-Agent, ví dụ "MEGATECH-iOS/0.2 (20)".
    static let userAgent: String = {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "0"
        let build = info?["CFBundleVersion"] as? String ?? "0"
        return "MEGATECH-iOS/\(version) (\(build))"
    }()

    /// Phản hồi thô từ `transfer(...)`, giữ đủ mã HTTP, `Content-Type`, `Location` và đường dẫn cuối cùng để kiểm tra G1.
    struct TransferReply: Sendable {
        let data: Data
        let status: Int
        let contentType: String?
        let location: String?
        let requestedPath: String
        let finalPath: String
        /// Bản 26 F3: đầu trả lời `x-thp-long: 1` (máy chủ đang tính kỳ dài, trả 202).
        var thpLong: Bool = false

        var isRedirect: Bool { (300..<400).contains(status) }
        var isPathChanged: Bool {
            !requestedPath.isEmpty && !finalPath.isEmpty && requestedPath != finalPath
        }
        var isLoginRedirect: Bool {
            let loc = (location ?? "").lowercased()
            let fin = finalPath.lowercased()
            if fin == "/login" || fin.hasPrefix("/login/") || fin == "/dang-nhap" { return true }
            guard isRedirect, !loc.isEmpty else { return false }
            if let u = URL(string: loc) {
                let p = u.path.lowercased()
                if p == "/login" || p.hasPrefix("/login/") || p == "/dang-nhap" { return true }
            }
            return loc == "/login" || loc.hasPrefix("/login?") || loc.hasPrefix("/login/") || loc.contains("/login?")
        }
    }

    enum FailureReason: Equatable, Sendable {
        case httpStatus(Int)
        case unauthorized
        case forbidden
        case notFound
        case methodNotAllowed
        case rateLimited
        case serverError
        case redirected(status: Int, location: String?)
        case pathMismatch(requested: String, final: String)
        case nonJSONContentType(String?)
        case invalidJSON(hasFallback: Bool)
    }

    struct APIError: LocalizedError, Sendable {
        let message: String
        var status = 0
        var reason: FailureReason? = nil
        /// Bản 26 F7: thân trả lời 403 (một số đường như /api/app/don-the gửi kèm thẻ rút gọn).
        var body: Data? = nil
        var errorDescription: String? { message }
    }
    /// Máy chủ báo phiên hết hạn (401 hoặc đường cũ bị đẩy về `/login`) khi app đang dùng: AuthModel nghe để quay về màn đăng nhập.
    static let sessionExpired = Notification.Name("megatech.sessionExpired")

    /// Kiểm tra `Content-Type` có phải JSON không (`application/json` hoặc `application/*+json`, ví dụ `application/vnd.megatech.customer-detail+json`).
    static func isJSONContentType(_ raw: String?) -> Bool {
        guard let raw else { return false }
        let mediaType = raw
            .split(separator: ";", maxSplits: 1)
            .first?
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased() ?? ""
        if mediaType == "application/json" || mediaType == "text/json" { return true }
        if mediaType.hasPrefix("application/"), mediaType.hasSuffix("+json") { return true }
        return false
    }

    /// G1.1 (Lần 8 — 18/12/2026): Hàm dùng chung DUY NHẤT quyết định "đường mới trên máy chủ chưa có / chưa mở".
    /// Dùng ở mọi chỗ trước đây kiểm `where err.status == 404`. Coi là "chưa có" khi gặp bất kỳ điều nào:
    /// - mã 404 (hoặc 405 cho các đường thao tác chưa mở khi `allowMethodNotAllowed == true`);
    /// - mã 3xx chuyển hướng, hoặc URL cuối cùng khác đường đã gọi (ví dụ bị đẩy về `/login`);
    /// - `Content-Type` trả về không phải JSON (ví dụ trang HTML mã 200);
    /// - giải mã JSON hỏng (`DecodingError`) trên một đường mới có khai đường dự phòng (`hasFallback: true`).
    /// Câu "error" máy chủ gửi kèm mã lỗi, nguyên văn (bản 25: 403 hiện đúng câu này, không đổi thành lỗi mạng).
    /// Bản 26 F5: câu máy chủ dùng khi Mentor chưa được gán team (thân `mentorReport: true` hoặc 403).
    static let cauMentor = "Tài khoản Mentor này chưa được gán team."
    static func laMentorChuaGan(_ data: Data) -> Bool {
        ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any])?["mentorReport"] as? Bool == true
    }
    static func loiMayChu(_ data: Data) -> String? {
        guard let t = ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any])?["error"] as? String,
              !t.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
        return t
    }

    static func isEndpointUnavailable(_ error: Error, allowMethodNotAllowed: Bool = false) -> Bool {
        if error is ServerEndpointOutdatedError { return true }
        if let chatErr = error as? ChatLiveError {
            switch chatErr {
            case .endpointUnavailable:
                return true
            case .http(let status, _):
                if status == 404 || (300..<400).contains(status) { return true }
                if allowMethodNotAllowed && status == 405 { return true }
                return false
            case .needRules, .noTicket:
                return false
            }
        }
        guard let apiErr = error as? APIError else { return false }
        if apiErr.status == 404 { return true }
        if allowMethodNotAllowed && apiErr.status == 405 { return true }
        if (300..<400).contains(apiErr.status) { return true }
        if let reason = apiErr.reason {
            switch reason {
            case .notFound, .redirected, .pathMismatch, .nonJSONContentType:
                return true
            case .methodNotAllowed:
                return allowMethodNotAllowed
            case .invalidJSON(let hasFallback):
                return hasFallback
            case .unauthorized, .forbidden, .rateLimited, .serverError, .httpStatus:
                return false
            }
        }
        return false
    }

    /// Mã hoá an toàn giá trị tham số trên query string (kể cả dấu +, &, =, #, ?, khoảng trắng, dấu tiếng Việt).
    private static let queryParamAllowed: CharacterSet = {
        var cs = CharacterSet.urlQueryAllowed
        cs.remove(charactersIn: "&=+#?;")
        return cs
    }()
    static func encodeParam(_ s: String) -> String {
        s.addingPercentEncoding(withAllowedCharacters: queryParamAllowed) ?? s
    }
    /// Các đường dẫn xác thực / đổi mật khẩu / 2FA / xoá tài khoản trả 401 khi người dùng gõ sai mật khẩu hay mã xác thực —
    /// không được phát thông báo hết phiên làm đăng xuất nhầm.
    private static let authCheckPrefixes = [
        "/api/auth/login",
        "/api/auth/verify",
        "/api/auth/me",
        "/api/auth/reauth",
        "/api/auth/password",
        "/api/auth/totp",
        "/api/auth/delete-account",
        "/api/auth/signup",
        "/api/auth/apple",
        "/api/auth/app-exchange",
    ]

    static func makeRequest(_ path: String, method: String = "GET", body: [String: Any]? = nil) throws -> URLRequest {
        var path = path
        // Cách tính dùng chung với web (tài khoản chọn ở "Cách tính"): gắn vào mọi báo cáo.
        if path.hasPrefix("/api/reports/") { path += (path.contains("?") ? "&" : "?") + MetricPrefs.queryString }
        guard let url = URL(string: path, relativeTo: base) else {
            throw APIError(message: "Đường dẫn không hợp lệ.")
        }
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        req.setValue("ios", forHTTPHeaderField: "X-Megatech-Client")
        req.setValue(DeviceName.current, forHTTPHeaderField: "X-Megatech-Device")
        if let cookie = SessionStore.cookieHeader(for: url) { req.setValue(cookie, forHTTPHeaderField: "Cookie") }
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        return req
    }

    /// Các đường mới / tùy chọn có thể chưa mở trên máy chủ hiện hành dù phiên `thp_session` vẫn hợp lệ:
    /// gặp 3xx về `/login` hay HTML mã 200 ở đây thì coi là đường chưa có (lùi về đường cũ hoặc ẩn khối phụ), KHÔNG đăng xuất nhầm.
    private static let optionalFeaturePrefixes = [
        "/api/app/",
        "/api/chat/",
        "/api/sat/",
        "/api/kpi2",
        "/api/staff-tenure",
        "/api/reports/staff-profile",
        "/api/reports/staff-detail",
    ]
    private static func isOptionalFeaturePath(_ path: String) -> Bool {
        let clean = path.split(separator: "?", maxSplits: 1).first.map(String.init) ?? path
        return optionalFeaturePrefixes.contains { clean == $0 || clean.hasPrefix($0) }
    }

    static func notifySessionExpiredIfCurrent(sent: String?, inDemo: Bool, isAuthCheck: Bool) {
        if !inDemo && !isAuthCheck && SessionStore.hasSession && SessionStore.token == sent {
            NotificationCenter.default.post(name: sessionExpired, object: nil)
        }
    }

    /// G1.3: Khi một đường cũ trả HTML không phải JSON (hoặc toàn bộ đường dự phòng rỗng sau khi đường mới bị đẩy về `/login`),
    /// hỏi nhanh `/api/auth/me` (không theo redirect) để biết chắc phiên đã hết hay máy chủ chỉ trả trang lỗi.
    private static func confirmSessionExpired(sent: String?, inDemo: Bool, isAuthCheck: Bool) async -> Bool {
        guard !inDemo && !isAuthCheck && SessionStore.hasSession && SessionStore.token == sent else { return false }
        guard let probeReq = try? makeRequest("/api/auth/me") else { return false }
        guard let probe = try? await transfer(probeReq, sent: sent, via: memoryOnlySession) else { return false }
        if probe.status == 401 || probe.isLoginRedirect {
            notifySessionExpiredIfCurrent(sent: sent, inDemo: inDemo, isAuthCheck: false)
            return true
        }
        return false
    }

    /// Bản 26 F3: kỳ dài (hơn 62 ngày) máy chủ trả 202 kèm `x-thp-long: 1` hoặc thân `longJob`, bản mới trả 409 "Kỳ dài đang tính…".
    /// Gặp thì chờ 3 giây rồi hỏi lại, tối đa 5 phút; thoát màn (huỷ task) thì dừng. Trong lúc chờ app hiện dải "Kỳ dài đang tính".
    static func request<T: Decodable>(
        _ path: String,
        method: String = "GET",
        body: [String: Any]? = nil,
        as: T.Type = T.self,
        hasFallback: Bool = false,
        timeout: TimeInterval? = nil
    ) async throws -> T {
        let batDau = Date.now
        var dangBao = false
        defer { if dangBao { Task { @MainActor in KyDai.shared.xong() } } }
        while true {
            do {
                return try await requestMot(path, method: method, body: body, as: T.self, hasFallback: hasFallback, timeout: timeout)
            } catch is KyDai.DangTinh {
                if !dangBao { dangBao = true; await MainActor.run { KyDai.shared.bat() } }
                if Date.now.timeIntervalSince(batDau) >= KyDai.choToiDa {
                    throw APIError(message: KyDai.cauHetGio, status: 202, reason: .serverError)
                }
                try await Task.sleep(for: .seconds(KyDai.nghi))
            }
        }
    }

    private static func requestMot<T: Decodable>(
        _ path: String,
        method: String,
        body: [String: Any]?,
        as: T.Type,
        hasFallback: Bool,
        timeout: TimeInterval?
    ) async throws -> T {
        let sent = SessionStore.token
        var req = try makeRequest(path, method: method, body: body)
        if let timeout { req.timeoutInterval = timeout }
        // GET đã tải trước lúc hộp Face ID đang hiện (UnlockPrefetch, chỉ lấy được sau khi Face ID đúng): dùng luôn kết quả đó.
        let reply: TransferReply
        if let warm = UnlockPrefetch.shared.take(req) { reply = try await warm.value }
        else { reply = try await transfer(req, sent: sent, via: timeout.map { $0 > requestTimeout ? slowSession : session } ?? session) }
        let data = reply.data, code = reply.status
        if KyDai.laDangTinh(status: code, thpLong: reply.thpLong, data: data) { throw KyDai.DangTinh() }
        #if DEBUG
        let inDemo = DemoMode.isActive
        #else
        let inDemo = false
        #endif
        let isAuthCheck = authCheckPrefixes.contains { path.hasPrefix($0) }
        let isOptionalOrFallback = hasFallback || isOptionalFeaturePath(path)

        // G1.1 + G1.2 + G1.3: Xử lý chuyển hướng 3xx hoặc URL cuối cùng lệch khỏi đường đã gọi.
        if reply.isRedirect || reply.isPathChanged {
            if !isOptionalOrFallback && reply.isLoginRedirect {
                notifySessionExpiredIfCurrent(sent: sent, inDemo: inDemo, isAuthCheck: isAuthCheck)
                throw APIError(message: "Phiên đã hết, đăng nhập lại", status: 401, reason: .unauthorized)
            }
            let reason: FailureReason = reply.isRedirect
                ? .redirected(status: code, location: reply.location)
                : .pathMismatch(requested: reply.requestedPath, final: reply.finalPath)
            throw APIError(message: "Máy chủ chưa hỗ trợ tính năng này", status: code, reason: reason)
        }

        guard (200..<300).contains(code) else {
            let msg = loiMayChu(data)
            switch code {
            case 401:
                notifySessionExpiredIfCurrent(sent: sent, inDemo: inDemo, isAuthCheck: isAuthCheck)
                throw APIError(message: msg ?? "Phiên đã hết, đăng nhập lại", status: code, reason: .unauthorized)
            case 403:
                throw APIError(message: msg ?? "Tài khoản chưa được xem phần này", status: code, reason: .forbidden, body: data)
            case 404:
                throw APIError(message: msg ?? "Máy chủ chưa hỗ trợ tính năng này", status: code, reason: .notFound)
            case 405:
                throw APIError(message: msg ?? "Máy chủ chưa hỗ trợ thao tác này", status: code, reason: .methodNotAllowed)
            case 429:
                throw APIError(message: msg ?? "Thao tác quá nhanh, thử lại sau ít giây", status: code, reason: .rateLimited)
            case 408, 500...599:
                throw APIError(message: msg ?? "Máy chủ chậm, thử lại sau ít giây", status: code, reason: .serverError)
            default:
                throw APIError(message: msg ?? "Máy chủ trả lỗi \(code).", status: code, reason: .httpStatus(code))
            }
        }

        // G1.1 + G1.3: Mã 2xx nhưng Content-Type không phải JSON (ví dụ máy chủ trả trang HTML mã 200).
        let isEmptyNoContent = (code == 204 && data.isEmpty)
        if !isEmptyNoContent && !isJSONContentType(reply.contentType) {
            if !isOptionalOrFallback, await confirmSessionExpired(sent: sent, inDemo: inDemo, isAuthCheck: isAuthCheck) {
                throw APIError(message: "Phiên đã hết, đăng nhập lại", status: 401, reason: .unauthorized)
            }
            throw APIError(
                message: "Máy chủ chưa hỗ trợ tính năng này",
                status: code,
                reason: .nonJSONContentType(reply.contentType)
            )
        }

        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch let loi as DecodingError where laMentorChuaGan(data) {
            // Bản 26 F5: Mentor chưa được gán team: máy chủ trả gói {mentorReport: true, ...} khác gói báo cáo thường.
            _ = loi
            throw APIError(message: cauMentor, status: 403, reason: .forbidden)
        } catch let loi as DecodingError {
            #if DEBUG
            // Bản 26: chỉ in đường dẫn (bỏ phần ?…), vị trí trường và kiểu lỗi. Không in giá trị, không in số tiền.
            print("[GIAIMA] \(path.split(separator: "?", maxSplits: 1).first.map(String.init) ?? path) \(Self.giaiMaMoTa(loi))")
            #endif
            throw APIError(
                message: hasFallback ? "Máy chủ chưa hỗ trợ tính năng này" : "Dữ liệu máy chủ trả về chưa đúng định dạng",
                status: code,
                reason: .invalidJSON(hasFallback: hasFallback)
            )
        }
    }

    #if DEBUG
    /// "<codingPath> <kiểu lỗi>" của một DecodingError, chỉ tên trường và tên kiểu.
    static func giaiMaMoTa(_ e: DecodingError) -> String {
        func duong(_ p: [CodingKey]) -> String {
            p.isEmpty ? "(gốc)" : p.map { $0.intValue.map { "[\($0)]" } ?? $0.stringValue }.joined(separator: ".")
        }
        switch e {
        case .typeMismatch(let t, let c): return "\(duong(c.codingPath)) typeMismatch(\(t))"
        case .valueNotFound(let t, let c): return "\(duong(c.codingPath)) valueNotFound(\(t))"
        case .keyNotFound(let k, let c): return "\(duong(c.codingPath + [k])) keyNotFound"
        case .dataCorrupted(let c): return "\(duong(c.codingPath)) dataCorrupted"
        @unknown default: return "(không rõ) khác"
        }
    }
    #endif

    /// Gửi một request lên máy chủ, nhận Set-Cookie (SessionStore.absorb), trả dữ liệu + metadata HTTP (mã, Content-Type, Location, đường dẫn cuối).
    /// Dùng chung cho request() và phần tải trước lúc hộp Face ID đang hiện (UnlockPrefetch, qua memoryOnlySession).
    static func transfer(_ req: URLRequest, sent: String?, via urlSession: URLSession = API.session) async throws -> TransferReply {
        let requestedPath = req.url?.path ?? ""
        #if DEBUG
        // Máy thử: MEGATECH_SLOW_MS làm chậm mỗi request để xem hiệu ứng đang tải.
        if let ms = ProcessInfo.processInfo.environment["MEGATECH_SLOW_MS"].flatMap(Int.init), ms > 0 { try? await Task.sleep(for: .milliseconds(ms)) }
        // S15: Chế độ Demo gọi luồng `/api/demo-app/` trên bộ nhớ RAM (không đụng phiên thật trong Keychain), mất mạng báo "Demo cần có mạng".
        if DemoMode.isActive {
            // Bản 23 (D6): máy thử chụp màn lỗi bằng số ảo (MEGATECH_FAIL_NET=1 cùng MEGATECH_DEMO=1).
            if DebugNet.shouldFail(req) { throw URLError(.notConnectedToInternet) }
            let demoReply = try await DemoMode.fetch(req)
            return TransferReply(
                data: demoReply.data,
                status: demoReply.status,
                contentType: "application/json; charset=utf-8",
                location: nil,
                requestedPath: requestedPath,
                finalPath: requestedPath,
                thpLong: demoReply.status == 202
            )
        }
        // Máy thử: MEGATECH_FAIL_NET giả mất mạng (xem DebugNet).
        if DebugNet.shouldFail(req) { throw URLError(.notConnectedToInternet) }
        #endif
        let (data, resp) = try await urlSession.data(for: req)
        SessionStore.absorb(resp, sent: sent)
        let http = resp as? HTTPURLResponse
        return TransferReply(
            data: data,
            status: http?.statusCode ?? 0,
            contentType: http?.value(forHTTPHeaderField: "Content-Type"),
            location: http?.value(forHTTPHeaderField: "Location"),
            requestedPath: requestedPath,
            finalPath: http?.url?.path ?? requestedPath,
            thpLong: http?.value(forHTTPHeaderField: "x-thp-long")?.trimmingCharacters(in: .whitespaces) == "1"
        )
    }

    /// Tải một file (CV ứng viên…) bằng phiên đăng nhập của app về thư mục tạm để xem bằng Quick Look.
    /// Tên file: tên truyền vào → Content-Disposition → "file"; thiếu đuôi thì lấy theo Content-Type.
    static func download(_ path: String, filename: String? = nil) async throws -> URL {
        let sent = SessionStore.token
        var req = try makeRequest(path)
        req.setValue("*/*", forHTTPHeaderField: "Accept")
        req.timeoutInterval = 90
        let (data, resp) = try await session.data(for: req)
        SessionStore.absorb(resp, sent: sent)
        let http = resp as? HTTPURLResponse
        let code = http?.statusCode ?? 0
        #if DEBUG
        let inDemo = DemoMode.isActive
        #else
        let inDemo = false
        #endif
        if (300..<400).contains(code) {
            let loc = http?.value(forHTTPHeaderField: "Location") ?? ""
            if loc.lowercased().contains("/login") {
                notifySessionExpiredIfCurrent(sent: sent, inDemo: inDemo, isAuthCheck: false)
                throw APIError(message: "Phiên đã hết, đăng nhập lại", status: 401, reason: .unauthorized)
            }
            if let nextURL = URL(string: loc, relativeTo: req.url) {
                var followReq = URLRequest(url: nextURL)
                followReq.timeoutInterval = 90
                let (fData, fResp) = try await URLSession.shared.data(for: followReq)
                let fHttp = fResp as? HTTPURLResponse
                let fCode = fHttp?.statusCode ?? 0
                guard (200..<300).contains(fCode) else {
                    throw APIError(message: "Máy chủ trả lỗi \(fCode).", status: fCode, reason: .httpStatus(fCode))
                }
                return try writeDownloadedTempFile(data: fData, http: fHttp, filename: filename)
            }
        }
        guard (200..<300).contains(code) else {
            let msg = loiMayChu(data)
            if code == 401 {
                notifySessionExpiredIfCurrent(sent: sent, inDemo: inDemo, isAuthCheck: false)
                throw APIError(message: msg ?? "Phiên đã hết, đăng nhập lại", status: 401, reason: .unauthorized)
            }
            throw APIError(message: msg ?? "Máy chủ trả lỗi \(code).", status: code, reason: .httpStatus(code))
        }
        return try writeDownloadedTempFile(data: data, http: http, filename: filename)
    }
    private static func writeDownloadedTempFile(data: Data, http: HTTPURLResponse?, filename: String?) throws -> URL {
        let fromHeader = http?.value(forHTTPHeaderField: "Content-Disposition").flatMap { dispositionName($0) }
        var name = [filename, fromHeader].compactMap { $0?.trimmingCharacters(in: .whitespaces) }.first { !$0.isEmpty } ?? "file"
        name = name.replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: ":", with: "_")
        if (name as NSString).pathExtension.isEmpty {
            let mime = http?.mimeType ?? ""
            name += "." + (UTType(mimeType: mime)?.preferredFilenameExtension ?? "pdf")
        }
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("files", isDirectory: true).appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let file = dir.appendingPathComponent(name)
        try data.write(to: file, options: [.atomic, .completeFileProtection])
        return file
    }
    /// filename trong header Content-Disposition (inline; filename="cv.pdf").
    private static func dispositionName(_ header: String) -> String? {
        guard let r = header.range(of: "filename=") else { return nil }
        let value = header[r.upperBound...].split(separator: ";").first.map { String($0) } ?? ""
        let s = value.trimmingCharacters(in: CharacterSet(charactersIn: "\" "))
        return s.isEmpty ? nil : s
    }

    // MARK: Đăng nhập
    struct LoginStep: Decodable {
        let step: String; let challengeId: String?; let to: String?; let minutes: Int?
        // Bước 'approve': duyệt trên app khác đang đăng nhập
        let requestId: String?; let pollToken: String?; let number: Int?; let seconds: Int?; let fallback: String?
    }
    struct Me: Codable {
        let userId: String; let email: String; let displayName: String; let role: String; let title: String?
        let views: [String]?; let posIds: [String]?; let team: String?; let mfaEnabled: Bool?
        /// Plan 2026-12-12 (S1): "cho_duyet" = tài khoản mới chưa được chủ hệ thống duyệt, không xem số nào.
        /// hasPassword false = tài khoản chỉ đăng nhập bằng Apple / Google; providers: "apple", "google".
        let status: String?; let hasPassword: Bool?; let providers: [String]?
        /// Bản 26 F5: danh sách trang tài khoản thật sự mở được (máy chủ đã tính quyền suy ra); có thì ưu tiên hơn `views`.
        var pages: [String]? = nil
        /// Plan quyền xem theo vai trò (anh duyệt 28/12): máy chủ trả loại giao diện; thiếu (máy chủ cũ) thì giữ như cũ.
        var phamVi: PhamVi? = nil
        var pending: Bool { status == "cho_duyet" }
        /// Cùng quy tắc với web (lib/access.ts): chủ hệ thống xem hết; Tuyển dụng và Nhân sự (recruit, people, person, levels, org)
        /// chỉ giám đốc; các trang chỉ chủ (config, audit, dispatch, cskh-kpi, sale-kpi) người khác không thấy.
        static let directorViews: Set<String> = ["recruit", "people", "person", "levels", "org"]
        static let ownerViews: Set<String> = ["config", "audit", "dispatch", "cskh-kpi", "sale-kpi"]
        /// Trang tự mở theo trang đã được cấp (IMPLIED trong lib/access.ts): xem được một trang ở vế phải là xem được trang ở vế trái.
        static let implied: [String: [String]] = [
            "origin": ["calls", "care"],
            "cskh-overview": ["calls", "care", "origin", "repurchase", "dormant"],
            "sale-overview": ["compare", "batches", "overview"],
            "sale-teams": ["sale-overview", "compare", "batches", "overview", "sale-analytics"],
            "cskh-teams": ["cskh-overview", "calls", "care", "origin", "repurchase", "dormant", "cskh-analytics"],
            "mkt-roas": ["marketing"],
            "products": ["overview", "center", "pipeline"],
            "van-don": ["pipeline"],
            "uncounted": ["overview"],
            "customer360": ["customers", "repurchase", "dormant", "care"],
            "sale-analytics": ["compare", "batches", "overview", "sale-overview", "shift"],
            "sale-quality": ["sale-analytics", "compare", "sale-overview"],
            "cskh-analytics": ["calls", "care", "origin", "repurchase", "dormant", "cskh-overview"],
        ]
        func canView(_ v: String) -> Bool {
            if pending { return false }
            if v == "security" || v == "metrics" { return true }
            if role == "owner" { return true }
            if let pages { return pages.contains(v) }
            if Self.directorViews.contains(v) { return role == "director" }
            if Self.ownerViews.contains(v) { return false }
            let granted = views ?? []
            return ([v] + (Self.implied[v] ?? [])).contains { granted.contains($0) }
        }
        /// S2 (anh Vũ 16/12): Ai thấy tab CSKH ở thanh dưới — người thuộc CSKH và cấp quản lý (Mentor/Leader CSKH, Giám đốc, Chủ hệ thống).
        /// Người Sale/MKT không có quyền CSKH thì không hiện tab này (thanh dưới còn 4 tab).
        var canSeeCskhTab: Bool {
            if pending { return false }
            if role == "owner" || role == "director" { return true }
            let lowTeam = (team ?? "").lowercased()
            let cskhViews = ["cskh-overview", "calls", "care", "origin", "repurchase", "dormant", "cskh-analytics"]
            if lowTeam == "sale" || lowTeam == "mkt" || lowTeam == "marketing" {
                return cskhViews.contains { canView($0) }
            }
            if lowTeam == "cskh" { return true }
            return cskhViews.contains { canView($0) }
        }
    }

    static func login(email: String, password: String, remember: Bool = true) async throws -> LoginStep {
        try await request("/api/auth/login", method: "POST", body: ["email": email, "password": password, "remember": remember])
    }
    static func verify(challengeId: String, code: String, kind: String) async throws -> LoginStep {
        try await request("/api/auth/verify", method: "POST", body: ["challengeId": challengeId, "code": code, "kind": kind])
    }
    struct PollResult: Decodable { let status: String }
    /// Chờ duyệt trên app khác: pending | done (đã có cookie) | denied | expired | invalid | consumed.
    static func pollLogin(id: String, pollToken: String) async throws -> PollResult {
        try await request("/api/auth/qr", method: "POST", body: ["action": "poll", "id": id, "pollToken": pollToken])
    }
    /// Không mở được app kia: nhận mã qua email thay thế.
    static func loginByEmail(id: String, pollToken: String) async throws -> LoginStep {
        try await request("/api/auth/qr", method: "POST", body: ["action": "email", "id": id, "pollToken": pollToken])
    }
    static func me() async throws -> Me {
        #if DEBUG || targetEnvironment(simulator)
        // Máy thử / máy ảo Simulator: nạp sẵn phiên qua biến môi trường MEGATECH_SESSION (token cookie thp_session) để kiểm thử tự động.
        if let t = ProcessInfo.processInfo.environment["MEGATECH_SESSION"], !t.isEmpty, SessionStore.token == nil { SessionStore.token = t }
        #endif
        return try await request("/api/auth/me")
    }
    enum Reauth { case ok, wrong(String), expired }
    /// Xác nhận lại bằng mật khẩu MEGATECH khi không dùng được Face ID (phiên còn hạn).
    static func reauth(password: String) async -> Reauth {
        do { _ = try await request("/api/auth/reauth", method: "POST", body: ["password": password]) as AnyDecodable; return .ok }
        catch let e as APIError where e.status == 401 {
            // 401: mật khẩu sai hoặc phiên đã hết hạn — hỏi /me để phân biệt; rớt mạng tạm thời không được xoá nhầm phiên.
            do {
                _ = try await me()
                return .wrong(e.message)
            } catch let meErr as APIError where meErr.status == 401 {
                return .expired
            } catch {
                return .wrong(e.message)
            }
        } catch { return .wrong(error.localizedDescription) }
    }
    static func logout() async {
        _ = try? await request("/api/auth/logout", method: "POST", body: [:]) as [String: Bool]
        SessionStore.clear()
        purgeLocal()
    }
    /// Đăng xuất: xoá toàn bộ file tạm app đã tạo trên máy (CSV xuất Excel, CV tải về, tệp đính kèm chat…) và bộ nhớ đệm phản hồi API.
    static func purgeLocal() {
        let fm = FileManager.default
        for u in (try? fm.contentsOfDirectory(at: fm.temporaryDirectory, includingPropertiesForKeys: nil)) ?? [] {
            try? fm.removeItem(at: u)
        }
        session.configuration.urlCache?.removeAllCachedResponses()
        URLCache.shared.removeAllCachedResponses()
        // Số tải trước lúc hộp Face ID đang hiện (chỉ trong bộ nhớ): bỏ luôn.
        UnlockPrefetch.shared.discard()
        // Bản thăm dò widget: xoá thư mục widget-probe trong App Group (nếu có).
        WidgetProbeBridge.purge()
    }

    /// Trang chính sách bảo mật trên web, mở bằng Safari.
    static var privacyURL: URL { base.appendingPathComponent("privacy") }
    /// Báo máy chủ app vừa xuất dữ liệu (ghi nhật ký truy cập: ai xuất file gì, bao nhiêu dòng). Chạy nền, lỗi bỏ qua:
    /// không bao giờ chặn việc xuất file. Đồng thời ghi nhật ký S17 (`/api/app/nhat-ky-xuat`).
    static func logExport(view: String, file: String, rows: Int) {
        let listType = (view.contains("customer") || view.contains("care") || view.contains("repurchase")) ? "export_customers" : "export_orders"
        auditListShare(listType: listType, rowCount: rows, target: "\(view):\(file)")
        Task.detached(priority: .utility) {
            _ = try? await request("/api/activity", method: "POST", body: ["view": view, "export": ["file": file, "rows": rows]]) as AnyDecodable
        }
    }

    /// S17 (17/12/2026): Ghi nhật ký máy chủ khi xuất, chép, hoặc chia sẻ danh sách/mã có đơn hoặc khách.
    static func auditListShare(listType: String, rowCount: Int = 1, target: String = "") {
        Task.detached(priority: .utility) {
            _ = try? await request(
                "/api/app/nhat-ky-xuat",
                method: "POST",
                body: ["listType": listType, "rowCount": max(1, rowCount), "target": target]
            ) as AnyDecodable
        }
    }

    // MARK: Duyệt đăng nhập máy tính (QR / bước hai)
    struct Approval: Decodable, Identifiable {
        let id: String; let kind: String; let device: String?; let place: String?; let ip: String?
        let createdAt: String?; let expiresAt: String?; let choices: [Int]
    }
    struct ApprovalItem: Decodable { let item: Approval }
    struct Approvals: Decodable { let items: [Approval] }
    struct Decision: Decodable { let ok: Bool?; let status: String? }
    static func approvals() async throws -> [Approval] { try await request("/api/auth/approvals", as: Approvals.self).items }
    static func approval(id: String) async throws -> Approval {
        try await request("/api/auth/approvals?id=\(encodeParam(id))", as: ApprovalItem.self).item
    }
    static func decide(id: String, number: Int?, approve: Bool) async throws -> Decision {
        try await request("/api/auth/approvals", method: "POST", body: ["id": id, "number": number.map { $0 as Any } ?? NSNull(), "decision": approve ? "approve" : "deny"])
    }

    // MARK: Thiết bị đang đăng nhập
    struct LoginSession: Decodable, Identifiable {
        let id: String; let userId: String; let name: String?; let email: String?; let client: String; let device: String
        let method: String?; let methodLabel: String?; let ip: String?; let place: String?
        let createdAt: String?; let lastSeenAt: String?; let expiresAt: String?; let current: Bool
    }
    struct Sessions: Decodable { let sessions: [LoginSession] }
    static func sessions(all: Bool = false) async throws -> [LoginSession] { try await request("/api/auth/sessions\(all ? "?scope=all" : "")", as: Sessions.self).sessions }
    static func revokeSession(id: String) async throws { _ = try await request("/api/auth/sessions?id=\(encodeParam(id))", method: "DELETE") as AnyDecodable }
    static func revokeOtherSessions() async throws { _ = try await request("/api/auth/sessions?others=1", method: "DELETE") as AnyDecodable }

    // MARK: Báo cáo tổng quan
    struct Group: Decodable { let orders: Double; let net: Double }
    struct Metrics: Decodable {
        let orders: Double
        let closedOrders: Double
        let closedNet: Double
        let closedDiscount: Double
        let closedGross: Double?
        let averageOrder: Double?
        let customers: Double?
        let closedCustomers: Double?
        let closeRate: Double?
        /// Tỷ lệ chốt theo cách tính đang chọn; tỷ lệ hoàn / hủy (máy chủ tính, %).
        var rateTop: Double? = nil; var rateDen: Double? = nil; var rate: Double? = nil
        var assignedOrders: Double? = nil
        var returnRatio: Double? = nil
        var cancelRatio: Double? = nil
        let groups: [String: Group]
    }
    struct PosRow: Decodable { let posId: String; let closedOrders: Double; let closedNet: Double; let orders: Double; var assignedOrders: Double? = nil; var rate: Double? = nil; var returnRatio: Double? = nil; var cancelRatio: Double? = nil }
    struct EmployeeRow: Decodable, Identifiable { let sellerId: String; let name: String?; let department: String?; let orders: Double; let closedOrders: Double; let closedNet: Double; let assignedOrders: Double; let closeRate: Double?; let assignedCloseRate: Double?; let averageOrder: Double?; var rateTop: Double? = nil; var rateDen: Double? = nil; var rate: Double? = nil; var returnRatio: Double? = nil; var cancelRatio: Double? = nil; var id: String { sellerId } }
    struct Reconcile: Decodable { let orders: Double; let gross: Double; let net: Double; let discount: Double }
    struct SeriesRow: Decodable { let bucket: String; let posId: String; let orders: Double; let closedOrders: Double; let closedNet: Double; var rate: Double? = nil; let groups: [String: Group] }
    struct Period: Decodable { let total: Metrics; let byPos: [PosRow]; let byEmployee: [EmployeeRow]?; let series: [SeriesRow]?; let reconcile: Reconcile? }
    struct Overview: Decodable { let current: Period; let compare: Period?; let syncedAt: String? }

    static func overview(start: String, end: String, posIds: [String] = [], groupBy: String = "day", team: String = "all", compare: String = "previous", employeeIds: [String] = [], product: String = "all", hrTeam: String? = nil) async throws -> Overview {
        try await request(overviewPath(start: start, end: end, posIds: posIds, groupBy: groupBy, team: team, compare: compare, employeeIds: employeeIds, product: product, hrTeam: hrTeam))
    }
    /// Đường dẫn của overview(); UnlockPrefetch dùng để tải trước đúng request này.
    static func overviewPath(start: String, end: String, posIds: [String] = [], groupBy: String = "day", team: String = "all", compare: String = "previous", employeeIds: [String] = [], product: String = "all", hrTeam: String? = nil) -> String {
        let pos = posIds.map(encodeParam).joined(separator: ",")
        let emp = employeeIds.map(encodeParam).joined(separator: ",")
        return "/api/reports/overview?posIds=\(pos)&start=\(encodeParam(start))&end=\(encodeParam(end))&compare=\(encodeParam(compare))&groupBy=\(encodeParam(groupBy))&team=\(encodeParam(team))&employeeIds=\(emp)&productSegment=\(encodeParam(product))" + HrUnit.suffix(hrTeam)
    }

    // MARK: Đơn nguồn (danh sách cấu thành một con số, chi tiết một đơn)
    /// Bộ đọc JSON chịu lỗi kiểu dữ liệu Pancake (S4): số hoặc chữ đều đọc được, kiểu lạ (mảng/object/bool) thì bỏ qua trường đó thay vì làm hỏng cả màn.
    enum FlexDecode {
        static func string<K: CodingKey>(_ c: KeyedDecodingContainer<K>, _ key: K) -> String? {
            if let s = try? c.decodeIfPresent(String.self, forKey: key) {
                return s
            }
            if let i = try? c.decodeIfPresent(Int.self, forKey: key) {
                return String(i)
            }
            if let d = try? c.decodeIfPresent(Double.self, forKey: key), d.isFinite {
                return d.truncatingRemainder(dividingBy: 1) == 0 ? String(Int(d)) : String(d)
            }
            return nil
        }
        static func int<K: CodingKey>(_ c: KeyedDecodingContainer<K>, _ key: K) -> Int? {
            if let i = try? c.decodeIfPresent(Int.self, forKey: key) { return i }
            if let d = try? c.decodeIfPresent(Double.self, forKey: key), d.isFinite { return Int(d) }
            if let s = try? c.decodeIfPresent(String.self, forKey: key) { return Int(s.trimmingCharacters(in: .whitespaces)) }
            return nil
        }
        static func double<K: CodingKey>(_ c: KeyedDecodingContainer<K>, _ key: K) -> Double? {
            if let d = try? c.decodeIfPresent(Double.self, forKey: key) { return d }
            if let i = try? c.decodeIfPresent(Int.self, forKey: key) { return Double(i) }
            if let s = try? c.decodeIfPresent(String.self, forKey: key) { return Double(s.trimmingCharacters(in: .whitespaces)) }
            return nil
        }
        static func bool<K: CodingKey>(_ c: KeyedDecodingContainer<K>, _ key: K) -> Bool? {
            if let b = try? c.decodeIfPresent(Bool.self, forKey: key) { return b }
            if let i = try? c.decodeIfPresent(Int.self, forKey: key) { return i != 0 }
            if let s = try? c.decodeIfPresent(String.self, forKey: key) {
                let low = s.lowercased()
                if low == "true" || low == "1" { return true }
                if low == "false" || low == "0" { return false }
            }
            return nil
        }
    }

    struct RawPartnerInfo: Decodable {
        let partnerName: String?
        let extendCode: String?
        private enum CodingKeys: String, CodingKey {
            case partner_name, name, partnerName, extend_code, tracking_code, trackingCode, extendCode
        }
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            partnerName = FlexDecode.string(c, .partner_name) ?? FlexDecode.string(c, .partnerName) ?? FlexDecode.string(c, .name)
            extendCode = FlexDecode.string(c, .extend_code) ?? FlexDecode.string(c, .extendCode) ?? FlexDecode.string(c, .tracking_code) ?? FlexDecode.string(c, .trackingCode)
        }
    }

    struct OrderRow: Decodable, Identifiable {
        let id: String; let orderId: String; let posId: String; let posName: String
        let phone: String?; let customer: String?; let createdAt: String?
        let statusCode: Int?; let statusName: String
        let marketerName: String?; let sellerName: String?; let closerName: String?
        let currentTotal: Double?; let net: Double?; let firstConfirmedAt: String?; let deliveredAt: String?
        let carrierName: String?; let trackingCode: String?

        private enum CodingKeys: String, CodingKey {
            case id, orderId, posId, posName, phone, customer, createdAt, statusCode, statusName
            case marketerName, sellerName, closerName, currentTotal, net, firstConfirmedAt, deliveredAt
            case carrierName, carrier, trackingCode, partner
        }

        init(
            id: String, orderId: String, posId: String, posName: String,
            phone: String?, customer: String?, createdAt: String?,
            statusCode: Int?, statusName: String,
            marketerName: String?, sellerName: String?, closerName: String?,
            currentTotal: Double?, net: Double?, firstConfirmedAt: String?, deliveredAt: String?,
            carrierName: String? = nil, trackingCode: String? = nil
        ) {
            self.id = id; self.orderId = orderId; self.posId = posId; self.posName = posName
            self.phone = phone; self.customer = customer; self.createdAt = createdAt
            self.statusCode = statusCode; self.statusName = statusName
            self.marketerName = marketerName; self.sellerName = sellerName; self.closerName = closerName
            self.currentTotal = currentTotal; self.net = net; self.firstConfirmedAt = firstConfirmedAt; self.deliveredAt = deliveredAt
            self.carrierName = carrierName; self.trackingCode = trackingCode
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            id = FlexDecode.string(c, .id) ?? ""
            orderId = FlexDecode.string(c, .orderId) ?? id
            posId = FlexDecode.string(c, .posId) ?? ""
            posName = FlexDecode.string(c, .posName) ?? posId
            phone = FlexDecode.string(c, .phone)
            customer = FlexDecode.string(c, .customer)
            createdAt = FlexDecode.string(c, .createdAt)
            statusCode = FlexDecode.int(c, .statusCode)
            statusName = FlexDecode.string(c, .statusName) ?? "—"
            marketerName = FlexDecode.string(c, .marketerName)
            sellerName = FlexDecode.string(c, .sellerName)
            closerName = FlexDecode.string(c, .closerName)
            currentTotal = FlexDecode.double(c, .currentTotal)
            net = FlexDecode.double(c, .net)
            firstConfirmedAt = FlexDecode.string(c, .firstConfirmedAt)
            deliveredAt = FlexDecode.string(c, .deliveredAt)
            let p = try? c.decodeIfPresent(RawPartnerInfo.self, forKey: .partner)
            carrierName = FlexDecode.string(c, .carrierName) ?? FlexDecode.string(c, .carrier) ?? p?.partnerName
            trackingCode = FlexDecode.string(c, .trackingCode) ?? p?.extendCode
        }
    }
    struct OrderPage: Decodable { let page: Int; let hasMore: Bool; let orders: [OrderRow] }
    static func orders(_ q: OrderQuery, page: Int) async throws -> OrderPage {
        try await request("/api/raw/orders?" + q.queryString + "&page=\(page)&size=50")
    }
    /// Bản 26 phần 4 (A): tổng của cả danh sách (`only=total`): `{total:{orders,phones,net}}`. Web cũ không có ô `total` thì nil.
    struct OrderTotal: Decodable {
        struct T: Decodable {
            let orders: Double?; let phones: Double?; let net: Double?
            private enum K: String, CodingKey { case orders, phones, net }
            init(from d: Decoder) throws {
                let c = try d.container(keyedBy: K.self)
                orders = FlexDecode.double(c, .orders); phones = FlexDecode.double(c, .phones); net = FlexDecode.double(c, .net)
            }
        }
        let total: T?
    }
    static func orderTotal(_ q: OrderQuery) async -> OrderTotal.T? {
        let r: OrderTotal? = try? await request("/api/raw/orders?" + q.queryString + "&only=total", hasFallback: true)
        guard let t = r?.total, t.orders != nil else { return nil }
        return t
    }
    struct OrderItem: Decodable {
        let name: String?; let quantity: Double?; let price: Double?; let discount: Double?; let total: Double?; let returned: Double?; let bonus: Bool?
        private enum CodingKeys: String, CodingKey { case name, quantity, price, discount, total, returned, bonus }
        init(name: String?, quantity: Double?, price: Double?, discount: Double?, total: Double?, returned: Double?, bonus: Bool?) {
            self.name = name; self.quantity = quantity; self.price = price; self.discount = discount; self.total = total; self.returned = returned; self.bonus = bonus
        }
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            name = FlexDecode.string(c, .name)
            quantity = FlexDecode.double(c, .quantity)
            price = FlexDecode.double(c, .price)
            discount = FlexDecode.double(c, .discount)
            total = FlexDecode.double(c, .total)
            returned = FlexDecode.double(c, .returned)
            bonus = FlexDecode.bool(c, .bonus)
        }
    }
    struct OrderHistory: Decodable {
        let fromName: String?; let toName: String?; let by: String?; let at: String?
        private enum CodingKeys: String, CodingKey { case fromName, toName, by, at }
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            fromName = FlexDecode.string(c, .fromName)
            toName = FlexDecode.string(c, .toName)
            by = FlexDecode.string(c, .by)
            at = FlexDecode.string(c, .at)
        }
    }
    struct OrderCallLog: Decodable, Identifiable {
        let id: String
        let user_id: String?
        let outcome: String
        let kenh: String?
        let content: String?
        let created_at: String
    }
    struct RawOrderEnvelope: Decodable {
        let partner: RawPartnerInfo?
    }

    struct OrderDetail: Decodable {
        let id: String; let orderId: String; let posId: String; let posName: String; let pancakeUrl: String?
        let phone: String?; let maskedPhone: String?; let phoneRef: String?; let dialPhone: String?
        let customer: String?; let createdAt: String?; let updatedAt: String?
        let statusCode: Int?; let statusName: String; let subStatus: String?
        let sellerName: String?; let sellerAssignedAt: String?; let careName: String?; let closerName: String?; let firstConfirmedAt: String?
        let responseMinutes: Int?; let firstSentAt: String?
        let deliveredAt: String?; let returnedAt: String?; let cancelledAt: String?
        let creatorName: String?; let marketerName: String?
        let gross: Double?; let discount: Double?; let net: Double?; let shippingFee: Double?; let cod: Double?; let quantity: Double?
        let note: String?; let source: String?; let warehouse: String?
        let address: String?; let province: String?; let receiver: String?
        let returnedReason: String?; let trackingCode: String?; let carrierName: String?; let trackingLink: String?
        let items: [OrderItem]; let history: [OrderHistory]; let calls: [OrderCallLog]?
        // S16 (17/12/2026): Quyền bấm Gọi theo người cầm khách + công tắc `goi_cap_quyen_v1` (mặc định tắt).
        let canDial: Bool?; let holderCode: String?; let holderName: String?
        let goiCapQuyenEnabled: Bool?; let canManageCallGrant: Bool?; let grantedUntil: String?

        private enum CodingKeys: String, CodingKey {
            case id, orderId, posId, posName, pancakeUrl
            case phone, maskedPhone, phoneRef, dialPhone
            case customer, createdAt, updatedAt
            case statusCode, statusName, subStatus
            case sellerName, sellerAssignedAt, careName, closerName, firstConfirmedAt
            case responseMinutes, firstSentAt
            case deliveredAt, returnedAt, cancelledAt
            case creatorName, marketerName
            case gross, discount, net, shippingFee, cod, quantity
            case note, source, warehouse
            case address, province, receiver
            case returnedReason, trackingCode, carrierName, carrier, trackingLink, partner, raw
            case items, history, calls
            case canDial, holderCode, holderName, goiCapQuyenEnabled, canManageCallGrant, grantedUntil
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            id = FlexDecode.string(c, .id) ?? ""
            orderId = FlexDecode.string(c, .orderId) ?? id
            posId = FlexDecode.string(c, .posId) ?? ""
            posName = FlexDecode.string(c, .posName) ?? posId
            pancakeUrl = FlexDecode.string(c, .pancakeUrl)
            phone = FlexDecode.string(c, .phone)
            maskedPhone = FlexDecode.string(c, .maskedPhone)
            phoneRef = FlexDecode.string(c, .phoneRef)
            dialPhone = FlexDecode.string(c, .dialPhone)
            customer = FlexDecode.string(c, .customer)
            createdAt = FlexDecode.string(c, .createdAt)
            updatedAt = FlexDecode.string(c, .updatedAt)
            statusCode = FlexDecode.int(c, .statusCode)
            statusName = FlexDecode.string(c, .statusName) ?? "—"
            // S4: subStatus trên web là integer (sub_status), đọc được cả số lẫn chữ; kiểu lạ thì bỏ qua.
            subStatus = FlexDecode.string(c, .subStatus)
            sellerName = FlexDecode.string(c, .sellerName)
            sellerAssignedAt = FlexDecode.string(c, .sellerAssignedAt)
            careName = FlexDecode.string(c, .careName)
            closerName = FlexDecode.string(c, .closerName)
            firstConfirmedAt = FlexDecode.string(c, .firstConfirmedAt)
            responseMinutes = FlexDecode.int(c, .responseMinutes)
            firstSentAt = FlexDecode.string(c, .firstSentAt)
            deliveredAt = FlexDecode.string(c, .deliveredAt)
            returnedAt = FlexDecode.string(c, .returnedAt)
            cancelledAt = FlexDecode.string(c, .cancelledAt)
            creatorName = FlexDecode.string(c, .creatorName)
            marketerName = FlexDecode.string(c, .marketerName)
            gross = FlexDecode.double(c, .gross)
            discount = FlexDecode.double(c, .discount)
            net = FlexDecode.double(c, .net)
            shippingFee = FlexDecode.double(c, .shippingFee)
            cod = FlexDecode.double(c, .cod)
            quantity = FlexDecode.double(c, .quantity)
            note = FlexDecode.string(c, .note)
            source = FlexDecode.string(c, .source)
            warehouse = FlexDecode.string(c, .warehouse)
            address = FlexDecode.string(c, .address)
            province = FlexDecode.string(c, .province)
            receiver = FlexDecode.string(c, .receiver)
            returnedReason = FlexDecode.string(c, .returnedReason)
            let partner = (try? c.decodeIfPresent(RawPartnerInfo.self, forKey: .partner))
                ?? (try? c.decodeIfPresent(RawOrderEnvelope.self, forKey: .raw))?.partner
            trackingCode = FlexDecode.string(c, .trackingCode) ?? partner?.extendCode
            carrierName = FlexDecode.string(c, .carrierName) ?? FlexDecode.string(c, .carrier) ?? partner?.partnerName
            trackingLink = FlexDecode.string(c, .trackingLink)
            items = (try? c.decodeIfPresent([OrderItem].self, forKey: .items)) ?? []
            history = (try? c.decodeIfPresent([OrderHistory].self, forKey: .history)) ?? []
            calls = try? c.decodeIfPresent([OrderCallLog].self, forKey: .calls)
            canDial = try? c.decodeIfPresent(Bool.self, forKey: .canDial)
            holderCode = FlexDecode.string(c, .holderCode)
            holderName = FlexDecode.string(c, .holderName)
            goiCapQuyenEnabled = try? c.decodeIfPresent(Bool.self, forKey: .goiCapQuyenEnabled)
            canManageCallGrant = try? c.decodeIfPresent(Bool.self, forKey: .canManageCallGrant)
            grantedUntil = FlexDecode.string(c, .grantedUntil)
        }
    }
    static func orderDetail(id: String) async throws -> OrderDetail {
        try await appOrderDetail(id: id, dial: false)
    }
    /// Hồ sơ đơn hàng E1 kiểm quyền 5 cấp ở máy chủ (/api/app/don-chi-tiet); máy chủ cũ chưa lên nhánh mới (G1: 404, 3xx, HTML, lỗi JSON) thì rơi về /api/raw/orders/detail.
    static func appOrderDetail(id: String, dial: Bool = false) async throws -> OrderDetail {
        do {
            return try await request("/api/app/don-chi-tiet?id=\(encodeParam(id))\(dial ? "&dial=1" : "")", hasFallback: true)
        } catch where isEndpointUnavailable(error) {
            return try await request("/api/raw/orders/detail?id=\(encodeParam(id))")
        }
    }

    // MARK: Hồ sơ khách
    struct CustomerStats: Decodable {
        let name: String?; let sellerName: String?; let orders: Double; let closedOrders: Double; let successOrders: Double
        let successNet: Double; let averageOrder: Double?; let returnedOrders: Double; let cancelledOrders: Double
        let firstOrderAt: String?; let lastOrderAt: String?; let lastSuccessAt: String?
    }
    struct CustomerProfile: Decodable {
        let address: String?; let province: String?; let customerSince: String?
        let tags: [String]; let notes: [String]; let sources: [String]; let marketers: [String]
    }
    struct CustomerOrder: Decodable, Identifiable {
        let id: String; let sourceOrderId: String; let createdAt: String?; let statusCode: Int?; let statusName: String
        let sellerName: String?; let closerName: String?; let confirmedAt: String?; let deliveredAt: String?
        let gross: Double?; let net: Double; let note: String?; let successRank: Int?
        let items: [OrderItem]
    }
    struct CustomerDetail: Decodable {
        let phone: String?; let maskedPhone: String?; let phoneRef: String?; let customerId: String?
        let posId: String?; let posName: String?
        let stats: CustomerStats?; let profile: CustomerProfile?; let orders: [CustomerOrder]
        let callLogsAvailable: Bool?; let calls: [OrderCallLog]?
        // S16 (17/12/2026): Quyền bấm Gọi theo người cầm khách + công tắc `goi_cap_quyen_v1` (mặc định tắt).
        let canDial: Bool?; let holderCode: String?; let holderName: String?
        let goiCapQuyenEnabled: Bool?; let canManageCallGrant: Bool?; let grantedUntil: String?
    }
    /// A2 (17/12/2026): Khi đường `/api/app/khach-chi-tiet` chưa lên web thật (404), thử quay về đường cũ (`/api/reports/customers/detail` hoặc `/api/reports/customer-detail`);
    /// nếu máy chủ cũ chưa mở quyền hoặc cũng trả 404 thì báo rõ "Máy chủ chưa cập nhật" để màn hình hiển thị gọn, không vỡ.
    struct ServerEndpointOutdatedError: LocalizedError {
        let endpoint: String
        var errorDescription: String? {
            "Máy chủ chưa cập nhật tính năng này cho ứng dụng (\(endpoint)). Vui lòng thử lại sau khi máy chủ cập nhật."
        }
    }

    static func customer(posId: String, phone: String, ref: String? = nil, fromChat: Bool = false) async throws -> CustomerDetail {
        let sent = SessionStore.token
        let primaryPath: String
        if let ref, !ref.isEmpty {
            primaryPath = "/api/app/khach-chi-tiet?ref=\(encodeParam(ref))\(fromChat ? "&from=chat" : "")"
        } else {
            primaryPath = "/api/app/khach-chi-tiet?posId=\(encodeParam(posId))&phone=\(encodeParam(phone))\(fromChat ? "&from=chat" : "")"
        }
        do {
            return try await request(primaryPath, hasFallback: true)
        } catch where isEndpointUnavailable(error) {
            var effectivePosId = posId.trimmingCharacters(in: .whitespacesAndNewlines)
            var cleanPhone = phone.trimmingCharacters(in: .whitespacesAndNewlines)
            if let ref, ref.hasPrefix("live:") {
                let parts = ref.dropFirst(5).split(separator: ":", maxSplits: 1).map(String.init)
                if parts.count == 2 {
                    if effectivePosId.isEmpty { effectivePosId = parts[0] }
                    let candidatePhone = parts[1].trimmingCharacters(in: .whitespacesAndNewlines)
                    if cleanPhone.isEmpty || cleanPhone.contains("•") || cleanPhone.contains("*") {
                        cleanPhone = candidatePhone
                    }
                }
            }
            let isMasked = cleanPhone.contains("•") || cleanPhone.contains("*")
            var fallbackPaths: [String] = []
            if !effectivePosId.isEmpty && !cleanPhone.isEmpty && !isMasked {
                fallbackPaths.append("/api/reports/customers/detail?posId=\(encodeParam(effectivePosId))&phone=\(encodeParam(cleanPhone))")
            }
            if let ref, !ref.isEmpty, !ref.hasPrefix("live:"), !ref.hasPrefix("care:"), !ref.hasPrefix("order:") {
                fallbackPaths.append("/api/reports/customers/detail?ref=\(encodeParam(ref))")
                fallbackPaths.append("/api/reports/customer-detail?ref=\(encodeParam(ref))")
            }
            for legacyPath in fallbackPaths {
                do {
                    return try await request(legacyPath)
                } catch let legacyErr as APIError where legacyErr.status == 401 {
                    throw legacyErr
                } catch let legacyErr as APIError where isEndpointUnavailable(legacyErr) || legacyErr.status == 403 || legacyErr.status == 400 {
                    continue
                }
            }
            #if DEBUG
            let inDemo = DemoMode.isActive
            #else
            let inDemo = false
            #endif
            if await confirmSessionExpired(sent: sent, inDemo: inDemo, isAuthCheck: false) {
                throw APIError(message: "Phiên đã hết, đăng nhập lại", status: 401, reason: .unauthorized)
            }
            throw ServerEndpointOutdatedError(endpoint: "/api/app/khach-chi-tiet")
        }
    }

    // MARK: Tìm Khách & Đơn Thống Nhất + Thẻ Khách (Z15) + Thẻ Đơn (E2.1) + Trang Cá Nhân Pha 1 (E3.5)
    struct CustomerSearchHit: Decodable, Identifiable, Hashable {
        let ref: String; let posId: String; let posName: String; let name: String; let maskedPhone: String
        let assignedName: String?; let orderCount: Double; let totalNet: Double
        let lastOrderId: String?; let lastOrderAt: String?; let lastOrderNet: Double?
        let fallbackPhone: String?
        var id: String { ref }

        init(
            ref: String, posId: String, posName: String, name: String, maskedPhone: String,
            assignedName: String?, orderCount: Double, totalNet: Double,
            lastOrderId: String?, lastOrderAt: String?, lastOrderNet: Double? = nil, fallbackPhone: String? = nil
        ) {
            self.ref = ref; self.posId = posId; self.posName = posName; self.name = name; self.maskedPhone = maskedPhone
            self.assignedName = assignedName; self.orderCount = orderCount; self.totalNet = totalNet
            self.lastOrderId = lastOrderId; self.lastOrderAt = lastOrderAt; self.lastOrderNet = lastOrderNet
            self.fallbackPhone = fallbackPhone
        }

        private enum CodingKeys: String, CodingKey {
            case ref, posId, posName, name, maskedPhone, assignedName, orderCount, totalNet, lastOrderId, lastOrderAt, lastOrderNet, fallbackPhone
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            ref = try c.decode(String.self, forKey: .ref)
            posId = try c.decode(String.self, forKey: .posId)
            posName = try c.decode(String.self, forKey: .posName)
            name = (try? c.decode(String.self, forKey: .name)) ?? "Khách hàng"
            maskedPhone = (try? c.decode(String.self, forKey: .maskedPhone)) ?? ""
            assignedName = try? c.decodeIfPresent(String.self, forKey: .assignedName)
            orderCount = FlexDecode.double(c, .orderCount) ?? 0
            totalNet = FlexDecode.double(c, .totalNet) ?? 0
            lastOrderId = FlexDecode.string(c, .lastOrderId)
            lastOrderAt = FlexDecode.string(c, .lastOrderAt)
            lastOrderNet = FlexDecode.double(c, .lastOrderNet)
            fallbackPhone = try? c.decodeIfPresent(String.self, forKey: .fallbackPhone)
        }
    }
    struct OrderSearchHit: Decodable, Identifiable, Hashable {
        let id: String; let orderId: String; let posId: String; let posName: String
        let statusCode: Int?; let statusName: String; let net: Double
        let primaryProduct: String?; let sellerName: String?; let createdAt: String?
        let customerName: String?; let maskedPhone: String
        let carrierName: String?; let trackingCode: String?
        init(id: String, orderId: String, posId: String, posName: String, statusCode: Int?, statusName: String, net: Double,
             primaryProduct: String?, sellerName: String?, createdAt: String?, customerName: String?, maskedPhone: String,
             carrierName: String?, trackingCode: String?) {
            self.id = id; self.orderId = orderId; self.posId = posId; self.posName = posName; self.statusCode = statusCode
            self.statusName = statusName; self.net = net; self.primaryProduct = primaryProduct; self.sellerName = sellerName
            self.createdAt = createdAt; self.customerName = customerName; self.maskedPhone = maskedPhone
            self.carrierName = carrierName; self.trackingCode = trackingCode
        }
        private enum K: String, CodingKey {
            case id, orderId, posId, posName, statusCode, statusName, net, primaryProduct, sellerName, createdAt, customerName, maskedPhone, carrierName, trackingCode
        }
        /// Bản 26 F12: mã vận đơn (và các mã khác) có thể là số; đọc mềm như các trường khác.
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            id = FlexDecode.string(c, .id) ?? ""
            orderId = FlexDecode.string(c, .orderId) ?? ""
            posId = FlexDecode.string(c, .posId) ?? ""
            posName = FlexDecode.string(c, .posName) ?? ""
            statusCode = FlexDecode.double(c, .statusCode).map { Int($0) }
            statusName = FlexDecode.string(c, .statusName) ?? ""
            net = FlexDecode.double(c, .net) ?? 0
            primaryProduct = FlexDecode.string(c, .primaryProduct)
            sellerName = FlexDecode.string(c, .sellerName)
            createdAt = FlexDecode.string(c, .createdAt)
            customerName = FlexDecode.string(c, .customerName)
            maskedPhone = FlexDecode.string(c, .maskedPhone) ?? ""
            carrierName = FlexDecode.string(c, .carrierName)
            trackingCode = FlexDecode.string(c, .trackingCode)
        }
    }
    struct UnifiedFindResult: Decodable {
        let customers: [CustomerSearchHit]
        let orders: [OrderSearchHit]
    }
    static func findCustomerAndOrder(q: String, posIds: [String] = []) async throws -> UnifiedFindResult {
        var path = "/api/app/khach-tim?q=\(encodeParam(q))"
        if !posIds.isEmpty {
            path += "&posIds=\(posIds.map(encodeParam).joined(separator: ","))"
        }
        do {
            return try await request(path, hasFallback: true)
        } catch where isEndpointUnavailable(error) {
            // S8: Dự phòng trên web thật khi `/api/app/khach-tim` chưa triển khai: gộp hồ sơ khách, danh sách chăm sóc CSKH (khớp 3–4 số SĐT/tên) và đơn hàng;
            // tuyệt đối không nuốt lỗi im lặng nếu cả 3 nguồn đều lỗi mạng/máy chủ.
            let trimmed = q.trimmingCharacters(in: .whitespacesAndNewlines)
            guard trimmed.count >= 2 else { return UnifiedFindResult(customers: [], orders: []) }
            let today = VNDate.string(.now)
            let start90 = VNDate.string(VNDate.add(-89))
            let parsed = SearchText.parse(trimmed)
            let canDateless = parsed.term.map { $0.kind == .phone || ($0.kind == .code && SearchText.codesByKey) } ?? false
            let oq = OrderQuery(
                start: canDateless ? "" : start90,
                end: canDateless ? "" : today,
                posIds: posIds,
                q: parsed.term?.value ?? SearchText.clean(trimmed),
                title: "Tìm kiếm"
            )

            async let custRes: Result<CustomerPage, Error> = {
                do { return .success(try await customerSearch(trimmed, posIds: posIds)) }
                catch { return .failure(error) }
            }()
            async let careRes: Result<Care, Error> = {
                do { return .success(try await care(assigned: "", sort: "note_old", minDays: 0, q: trimmed, page: 1, posIds: posIds)) }
                catch { return .failure(error) }
            }()
            async let ordRes: Result<OrderPage, Error> = {
                do { return .success(try await orders(oq, page: 1)) }
                catch { return .failure(error) }
            }()
            let (cR, caR, oR) = await (custRes, careRes, ordRes)
            if case .failure(let firstErr) = cR, case .failure = caR, case .failure = oR {
                throw firstErr
            }

            var seenCustomerKeys = Set<String>()
            var custs: [CustomerSearchHit] = []
            if case .success(let custPage) = cR {
                for c in custPage.customers.prefix(10) {
                    let key = "\(c.posId)|\(c.phone)"
                    guard seenCustomerKeys.insert(key).inserted else { continue }
                    let cRef = (c.phoneRef?.isEmpty == false) ? c.phoneRef! : "live:\(c.posId):\(c.phone)"
                    custs.append(CustomerSearchHit(
                        ref: cRef,
                        posId: c.posId,
                        posName: c.posName,
                        name: c.name ?? "Khách hàng",
                        maskedPhone: Fmt.maskedPhone(c.phone),
                        assignedName: c.sellerName,
                        orderCount: c.successOrders,
                        totalNet: c.successNet,
                        lastOrderId: nil,
                        lastOrderAt: c.lastOrderAt,
                        fallbackPhone: c.phone
                    ))
                }
            }
            if case .success(let carePage) = caR {
                for r in carePage.rows.prefix(10) {
                    let rawPhone = r.phone ?? ""
                    let key = "\(r.posId)|\(rawPhone.isEmpty ? r.id : rawPhone)"
                    guard seenCustomerKeys.insert(key).inserted else { continue }
                    let rRef = (r.phoneRef?.isEmpty == false) ? r.phoneRef! : (rawPhone.isEmpty ? r.id : "live:\(r.posId):\(rawPhone)")
                    custs.append(CustomerSearchHit(
                        ref: rRef,
                        posId: r.posId,
                        posName: r.posName,
                        name: r.name ?? "Khách hàng",
                        maskedPhone: Fmt.maskedPhone(rawPhone),
                        assignedName: r.assignedName,
                        orderCount: r.orderCount,
                        totalNet: r.purchased,
                        lastOrderId: r.lastOrderId,
                        lastOrderAt: r.lastOrderAt,
                        lastOrderNet: r.lastOrderNet,
                        fallbackPhone: rawPhone.isEmpty ? nil : rawPhone
                    ))
                }
            }

            var ords: [OrderSearchHit] = []
            if case .success(let ordPage) = oR {
                ords = ordPage.orders.prefix(12).map { o in
                    OrderSearchHit(
                        id: o.id,
                        orderId: o.orderId,
                        posId: o.posId,
                        posName: o.posName,
                        statusCode: o.statusCode,
                        statusName: o.statusName,
                        net: o.net ?? o.currentTotal ?? 0,
                        primaryProduct: nil,
                        sellerName: o.sellerName,
                        createdAt: o.createdAt,
                        customerName: o.customer,
                        maskedPhone: Fmt.maskedPhone(o.phone),
                        carrierName: o.carrierName,
                        trackingCode: o.trackingCode
                    )
                }
            }
            return UnifiedFindResult(customers: Array(custs.prefix(12)), orders: ords)
        }
    }

    struct AppCustomerCard: Decodable {
        let authorized: Bool
        let ref: String?
        let posId: String
        let posName: String
        let name: String?
        let maskedPhone: String?
        let orderCount: Double?
        let totalNet: Double?
        let lastOrderAt: String?
        let lastOrderDaysAgo: Int?
        let assignedName: String?
        let lastCallOutcome: String?
        let lastCallAt: String?
        let message: String?
    }
    /// Lấy tóm tắt Thẻ Khách theo quyền của người xem (/api/app/khach-the?ref=...). Trả về cả trạng thái 403 (authorized = false) mà không ném lỗi.
    /// G1: Máy chủ cũ chưa có `/api/app/khach-the` thì lùi về `API.customer(...)`.
    static func appCustomerCard(ref: String) async throws -> AppCustomerCard {
        do {
            return try await request("/api/app/khach-the?ref=\(encodeParam(ref))", hasFallback: true)
        } catch let e as APIError where e.status == 403 {
            return AppCustomerCard(
                authorized: false, ref: nil, posId: "", posName: "POS ngoài phạm vi",
                name: nil, maskedPhone: nil, orderCount: nil, totalNet: nil,
                lastOrderAt: nil, lastOrderDaysAgo: nil, assignedName: nil,
                lastCallOutcome: nil, lastCallAt: nil,
                message: e.message.isEmpty ? "Bạn không có quyền xem khách POS này" : e.message
            )
        } catch where isEndpointUnavailable(error) {
            do {
                let d = try await customer(posId: "", phone: "", ref: ref, fromChat: true)
                let pId = d.posId ?? ""
                return AppCustomerCard(
                    authorized: true,
                    ref: d.phoneRef ?? ref,
                    posId: pId,
                    posName: d.posName ?? pId,
                    name: d.stats?.name,
                    maskedPhone: d.maskedPhone ?? Fmt.maskedPhone(d.phone),
                    orderCount: d.stats?.orders,
                    totalNet: d.stats?.successNet,
                    lastOrderAt: d.stats?.lastOrderAt,
                    lastOrderDaysAgo: nil,
                    assignedName: d.stats?.sellerName,
                    lastCallOutcome: d.calls?.first?.outcome,
                    lastCallAt: d.calls?.first?.created_at,
                    message: nil
                )
            } catch let e as APIError where e.status == 403 {
                return AppCustomerCard(
                    authorized: false, ref: nil, posId: "", posName: "POS ngoài phạm vi",
                    name: nil, maskedPhone: nil, orderCount: nil, totalNet: nil,
                    lastOrderAt: nil, lastOrderDaysAgo: nil, assignedName: nil,
                    lastCallOutcome: nil, lastCallAt: nil,
                    message: e.message.isEmpty ? "Bạn không có quyền xem khách POS này" : e.message
                )
            }
        }
    }

    struct AppOrderCard: Decodable {
        let authorized: Bool
        let id: String
        let orderId: String
        let posId: String
        let posName: String
        let statusCode: Int?
        let statusName: String
        let net: Double?
        let primaryProduct: String?
        let itemCount: Double?
        let sellerName: String?
        let closerName: String?
        let createdAt: String?
        let firstConfirmedAt: String?
    }
    /// Lấy tóm tắt Thẻ Đơn theo quyền 5 cấp của người xem (/api/app/don-the). Trả về cả trạng thái 403 (authorized = false, chỉ mã đơn + trạng thái).
    /// G1: Máy chủ cũ chưa có `/api/app/don-the` thì lùi về `API.orderDetail(...)` (`/api/raw/orders/detail`).
    static func appOrderCard(id: String?, posId: String, orderId: String) async throws -> AppOrderCard {
        let path: String
        if let id, !id.isEmpty, id.contains(":") {
            path = "/api/app/don-the?id=\(encodeParam(id))"
        } else {
            path = "/api/app/don-the?posId=\(encodeParam(posId))&orderId=\(encodeParam(orderId))"
        }
        let fallbackPk = (id?.contains(":") == true) ? id! : "\(posId):\(orderId)"
        do {
            return try await request(path, hasFallback: true)
        } catch let e as APIError where e.status == 403 {
            // Bản 26 F7: 403 có kèm thẻ rút gọn (mã đơn, cửa hàng, trạng thái thật) thì dùng thẻ đó.
            if let b = e.body, let the = try? JSONDecoder().decode(AppOrderCard.self, from: b) { return the }
            return AppOrderCard(
                authorized: false, id: fallbackPk, orderId: orderId,
                posId: posId, posName: posId,
                statusCode: nil, statusName: "Hạn chế quyền xem",
                net: nil, primaryProduct: nil, itemCount: nil, sellerName: nil, closerName: nil, createdAt: nil, firstConfirmedAt: nil
            )
        } catch where isEndpointUnavailable(error) {
            do {
                let d = try await orderDetail(id: fallbackPk)
                return AppOrderCard(
                    authorized: true,
                    id: d.id,
                    orderId: d.orderId,
                    posId: d.posId,
                    posName: d.posName,
                    statusCode: d.statusCode,
                    statusName: d.statusName,
                    net: d.net,
                    primaryProduct: d.items.first?.name,
                    itemCount: d.quantity ?? Double(d.items.count),
                    sellerName: d.sellerName,
                    closerName: d.closerName,
                    createdAt: d.createdAt,
                    firstConfirmedAt: d.firstConfirmedAt
                )
            } catch let e as APIError where e.status == 403 {
                return AppOrderCard(
                    authorized: false, id: fallbackPk, orderId: orderId,
                    posId: posId, posName: posId,
                    statusCode: nil, statusName: "Hạn chế quyền xem",
                    net: nil, primaryProduct: nil, itemCount: nil, sellerName: nil, closerName: nil, createdAt: nil, firstConfirmedAt: nil
                )
            }
        }
    }

    struct PendingContactRequest: Decodable {
        let phone: String?
        let email: String?
        let requestedAt: String
        let status: String
    }
    struct MyProfilePhase1: Decodable {
        let userId: String
        let immutableName: String
        let displayName: String
        let employeeCode: String?
        let role: String
        let roleLabel: String
        let department: String
        let teamName: String?
        let mentorName: String?
        let leaderName: String?
        let posNames: [String]
        let email: String
        let phone: String?
        let avatarDataUrl: String?
        let pendingRequest: PendingContactRequest?
        let notifications: [AppInAppNotification]?
    }

    // MARK: S16 — Quyền gọi khách, cấp quyền gọi tạm thời & chuyển khách (sau công tắc `goi_cap_quyen_v1`)
    struct CustomerDialResponse: Decodable {
        let dialPhone: String?
        let maskedPhone: String?
        let holderCode: String?
        let holderName: String?
    }
    struct CallGrantEntry: Decodable, Identifiable {
        let id: String
        let posId: String
        let posName: String?
        let customerRef: String?
        let customerId: String?
        let customerName: String
        let maskedPhone: String
        let grantedByUserId: String
        let grantedByName: String
        let recipientUserId: String
        let recipientName: String
        let duration: String
        let createdAt: String
        let expiresAt: String?
    }
    struct EligibleCallRecipient: Decodable, Identifiable {
        let userId: String
        let name: String
        let code: String?
        let role: String
        let hasPosAccount: Bool
        var id: String { userId }
    }
    struct AppInAppNotification: Decodable, Identifiable {
        let id: String
        let at: String
        let kind: String
        let title: String
        let body: String
        let posId: String
        let customerRef: String
        let read: Bool
    }
    struct CallDelegationState: Decodable {
        let enabled: Bool
        let grantedByMe: [CallGrantEntry]
        let grantedToMe: [CallGrantEntry]
        let eligibleStaff: [EligibleCallRecipient]
        let notifications: [AppInAppNotification]?
    }
    struct CallGrantMutationResult: Decodable {
        let ok: Bool
        let grant: CallGrantEntry?
        let posId: String?
        let newHolderCode: String?
        let newHolderName: String?
    }
    static func dialCustomerByRef(ref: String, fromChat: Bool = false) async throws -> CustomerDialResponse {
        try await request("/api/app/khach-goi?ref=\(encodeParam(ref))\(fromChat ? "&from=chat" : "&from=app")")
    }
    static func callDelegationState(posId: String? = nil) async throws -> CallDelegationState {
        let suffix = (posId?.isEmpty == false) ? "?posId=\(encodeParam(posId!))" : ""
        return try await request("/api/app/goi-quyen\(suffix)")
    }
    static func grantCallPermission(customerRef: String?, orderPk: String?, recipientUserId: String, duration: String) async throws -> CallGrantMutationResult {
        var body: [String: Any] = [
            "action": "grant",
            "recipientUserId": recipientUserId,
            "duration": duration,
        ]
        if let customerRef, !customerRef.isEmpty { body["customerRef"] = customerRef }
        if let orderPk, !orderPk.isEmpty { body["orderId"] = orderPk }
        return try await request("/api/app/goi-quyen", method: "POST", body: body)
    }
    static func revokeCallPermission(grantId: String) async throws -> CallGrantMutationResult {
        try await request("/api/app/goi-quyen", method: "POST", body: ["action": "revoke", "grantId": grantId])
    }
    static func transferCustomer(customerRef: String?, orderPk: String?, recipientUserId: String, reason: String) async throws -> CallGrantMutationResult {
        var body: [String: Any] = [
            "action": "transfer",
            "recipientUserId": recipientUserId,
            "reason": reason,
        ]
        if let customerRef, !customerRef.isEmpty { body["customerRef"] = customerRef }
        if let orderPk, !orderPk.isEmpty { body["orderId"] = orderPk }
        return try await request("/api/app/goi-quyen", method: "POST", body: body)
    }
    struct ProfileActionResult: Decodable {
        let ok: Bool
        let message: String?
        let profile: MyProfilePhase1
    }
    static func myProfile() async throws -> MyProfilePhase1 {
        do {
            return try await request("/api/app/ca-nhan", hasFallback: true)
        } catch where isEndpointUnavailable(error) {
            let sent = SessionStore.token
            do {
                let m = try await me()
                let roleNames: [String: String] = [
                    "owner": "Chủ hệ thống",
                    "director": "Giám đốc",
                    "leader": "Trưởng nhóm",
                    "mentor": "Mentor",
                    "staff": "Nhân viên",
                    "viewer": "Nhân viên",
                ]
                return MyProfilePhase1(
                    userId: m.userId,
                    immutableName: m.displayName,
                    displayName: m.displayName,
                    employeeCode: nil,
                    role: m.role,
                    roleLabel: m.title ?? roleNames[m.role] ?? m.role,
                    department: m.team ?? "Hệ thống",
                    teamName: m.team,
                    mentorName: nil,
                    leaderName: nil,
                    posNames: (m.posIds ?? []).map { PosInfo.ten($0) },
                    email: m.email,
                    phone: nil,
                    avatarDataUrl: SessionStore.cachedAvatarDataUrl,
                    pendingRequest: nil,
                    notifications: nil
                )
            } catch let meErr as APIError where meErr.status == 401 {
                #if DEBUG
                let inDemo = DemoMode.isActive
                #else
                let inDemo = false
                #endif
                notifySessionExpiredIfCurrent(sent: sent, inDemo: inDemo, isAuthCheck: false)
                throw meErr
            }
        }
    }
    static func saveAvatar(dataUrl: String?) async throws -> ProfileActionResult {
        try await request("/api/app/ca-nhan", method: "POST", body: ["action": "avatar", "avatarDataUrl": dataUrl as Any? ?? NSNull()])
    }
    static func requestContactChange(phone: String?, email: String?) async throws -> ProfileActionResult {
        var body: [String: Any] = ["action": "request_contact_change"]
        if let phone, !phone.trimmingCharacters(in: .whitespaces).isEmpty { body["phone"] = phone }
        if let email, !email.trimmingCharacters(in: .whitespaces).isEmpty { body["email"] = email }
        return try await request("/api/app/ca-nhan", method: "POST", body: body)
    }

    // MARK: Điều hành trong ca
    struct ShiftStaff: Decodable, Identifiable {
        let employeeId: String; let name: String; let department: String?
        let received: Double; let closed: Double; let rate: Double?; let hotValue: Double; let pending: Double
        let posIds: [String]; let yesterday: ShiftTotal?; let assignedHidden: Bool?
        var id: String { employeeId }
    }
    struct ShiftTotal: Decodable { let received: Double; let closed: Double; let rate: Double? }
    struct ShiftFeed: Decodable, Identifiable { let id: String; let orderId: String; let posName: String; let customer: String?; let closer: String; let at: String; let net: Double }
    struct ShiftAlert: Decodable { let level: String; let title: String; let detail: String; let at: String? }
    struct Shift: Decodable {
        let date: String; let shift: String; let hours: Hours; let isToday: Bool; let syncedAt: String?
        let total: ShiftTotal; let yesterday: ShiftTotal; let staff: [ShiftStaff]; let feed: [ShiftFeed]; let alerts: [ShiftAlert]
        let hourly: [Hour]
        struct Hour: Decodable { let hour: String; let received: Double; let closed: Double; let value: Double }
        struct Hours: Decodable { let start: Int; let end: Int }
    }
    static func shift(date: String, shift: String, posIds: [String] = [], team: String = "all") async throws -> Shift {
        try await request("/api/reports/shift?posIds=\(posIds.map(encodeParam).joined(separator: ","))&date=\(encodeParam(date))&shift=\(encodeParam(shift))&team=\(encodeParam(team))")
    }

    // MARK: Marketing
    struct MktSummary: Decodable {
        let orders: Double; let phones: Double; let net: Double; let refundNet: Double?; let netAfterRefund: Double?
        let averageOrder: Double?; let revenuePerPhone: Double?
        let createdOrders: Double; let createdPhones: Double; let confirmedOrders: Double; let confirmationRate: Double?
        let deliveredOrders: Double; let deliveryRate: Double?; let returnedOrders: Double; let cancelledOrders: Double
    }
    struct Marketer: Decodable, Identifiable {
        let marketerId: String; let marketerName: String; let marketingTeamName: String
        let orders: Double; let phones: Double; let net: Double; let refundNet: Double?; let netAfterRefund: Double?
        let averageOrder: Double?; let revenuePerPhone: Double?
        let createdOrders: Double; let createdPhones: Double; let confirmedOrders: Double; let confirmationRate: Double?
        let deliveredOrders: Double; let returnedOrders: Double; let cancelledOrders: Double
        var id: String { marketerId }
    }
    struct Marketing: Decodable { let summary: MktSummary; let byMarketer: [Marketer] }
    static func marketing(start: String, end: String, posIds: [String] = []) async throws -> Marketing {
        try await request("/api/reports/marketing?posIds=\(posIds.map(encodeParam).joined(separator: ","))&start=\(encodeParam(start))&end=\(encodeParam(end))&basis=created&stage=all")
    }

    // MARK: Vận hành đơn
    struct Bucket: Decodable { let orders: Double; let net: Double; let gross: Double }
    struct PipelineEmployee: Decodable, Identifiable { let sellerId: String; let name: String; let department: String?; let posIds: [String]; let buckets: [String: Bucket]; var id: String { sellerId } }
    struct PipelinePos: Decodable, Identifiable { let posId: String; let posName: String; let buckets: [String: Bucket]; var id: String { posId } }
    struct Pipeline: Decodable { let basis: String; let total: [String: Bucket]; let byEmployee: [PipelineEmployee]; let byPos: [PipelinePos] }
    static func pipeline(start: String, end: String, basis: String, posIds: [String] = [], team: String = "all", product: String = "all") async throws -> Pipeline {
        try await request("/api/reports/pipeline?posIds=\(posIds.map(encodeParam).joined(separator: ","))&start=\(encodeParam(start))&end=\(encodeParam(end))&basis=\(encodeParam(basis))&team=\(encodeParam(team))&productSegment=\(encodeParam(product))")
    }

    // MARK: Tuyển dụng
    struct Candidate: Decodable, Identifiable {
        let id: String; let fileName: String; let tab: String; let rowNum: Int
        let name: String; let phone: String?; let position: String?; let team: String?; let handler: String?
        let birthYear: String?; let receivedOn: String?; let cvUrl: String?; let status: String
        let data: [String: String]; let firstSeenAt: String; let updatedAt: String; let deletedAt: String?
        let cvViewable: Bool?
    }
    struct RecruitList: Decodable { let candidates: [Candidate]; let statusLabels: [String: String]; let sources: [RecruitSource]? }
    struct RecruitEvent: Decodable, Identifiable { let id: Int; let kind: String; let changes: [Change]; let createdAt: String
        /// Bản 26 F11: máy chủ đang chạy trả `col`, bản sắp lên trả cả `field` lẫn `col`; giá trị có thể là số.
        struct Change: Decodable {
            let field: String?; let from: String?; let to: String?
            init(field: String?, from: String?, to: String?) { self.field = field; self.from = from; self.to = to }
            private enum K: String, CodingKey { case field, col, from, to }
            init(from d: Decoder) throws {
                let c = try d.container(keyedBy: K.self)
                func chu(_ k: K) -> String? {
                    if let v = try? c.decodeIfPresent(String.self, forKey: k) { return v }
                    if let v = try? c.decodeIfPresent(Double.self, forKey: k) { return v.rounded() == v ? String(Int(v)) : String(v) }
                    if let v = try? c.decodeIfPresent(Bool.self, forKey: k) { return v ? "có" : "không" }
                    return nil
                }
                field = chu(.field) ?? chu(.col); from = chu(.from); to = chu(.to)
            }
        }
    }
    struct RecruitCv: Decodable { let name: String; let mime: String; let size: Double; let viewable: Bool }
    struct CandidateDetail: Decodable { let candidate: Candidate; let events: [RecruitEvent]; let cv: RecruitCv? }
    static func recruit() async throws -> RecruitList { try await request("/api/recruit/candidates") }
    static func candidate(id: String) async throws -> CandidateDetail { try await request("/api/recruit/candidates?id=\(encodeParam(id))") }

    // MARK: Trung tâm: tình trạng đồng bộ, việc cần xử lý
    /// Bản 34 (31/12/2026): bản nhẹ (?lite=1) không có records, errors24h (chỉ giờ đồng bộ, lỗi, trạng thái): hai ô đó là nil.
    struct SyncPos: Decodable, Identifiable { let posId: String; let records: Double?; let lastSyncAt: String?; let lastError: String?; let status: String; let errors24h: Double?; var id: String { posId } }
    /// Tài khoản giới hạn (Leader, Mentor, nhân viên) chỉ được bản nhẹ; bản đủ trả 403 cho họ (lib/auth/staff-paths.ts staffOpen).
    static func syncStatusPath(lite: Bool) -> String { lite ? "/api/sync/pos?lite=1" : "/api/sync/pos" }
    static func syncStatus(lite: Bool = false) async throws -> [SyncPos] { try await request(syncStatusPath(lite: lite)) }
    /// 01/01/2027 (web 837b6024): `over20` giờ là số "Cần note" (chưa note hoặc quá 20 ngày, từng mua kháng sinh), bằng summary.can của care.
    struct CskhBadge: Decodable { let callsToday: Double; let over20: Double }
    /// posIds: máy chủ chưa nhận tham số này (Tổ web tổng đang sửa) thì bỏ qua, trả số mọi POS như cũ.
    static func cskhBadge(posIds: [String] = []) async throws -> CskhBadge { try await request("/api/reports/cskh-badge?posIds=\(posIds.map(encodeParam).joined(separator: ","))") }
    struct Employee: Decodable, Identifiable { let id: String; let name: String; let department: String?; let posIds: [String]?; let active: Bool? }
    static func employees() async throws -> [Employee] { try await request("/api/employees") }

    // MARK: Khách theo nhân viên (CSKH)
    /// Bản 34 (01/01/2027): `can` = khách Cần note (chưa note hoặc quá 20 ngày, từng mua kháng sinh), cùng cách đếm với
    /// cskh-badge `over20` và danh sách `canNote=1` (web lib/reports/can-note.ts). Máy chủ cũ không có `can` thì nil, dùng CanNote để đọc.
    struct CareSummary: Decodable { let total: Double; let neverNoted: Double; let over20: Double; var can: Double? = nil; let buyers: Double; let purchased: Double; let closedOrders: Double; let closedNet: Double }
    struct CareStaff: Decodable, Identifiable { let id: String; let name: String; let department: String?; let assigned: Double; let neverNoted: Double; let over7: Double; let over20: Double; let notedToday: Double; var can: Double? = nil }
    struct CareNote: Decodable { let id: String?; let author: String?; let message: String?; let createdAt: String? }
    struct CareRow: Decodable, Identifiable {
        let id: String; let posId: String; let posName: String; let name: String?; let phone: String?; var phoneRef: String? = nil; let assignedName: String?
        let orderCount: Double; let succeedOrders: Double; let purchased: Double; let lastOrderAt: String?
        let lastOrderId: String?; let lastOrderNet: Double?
        let noteCount: Double; let lastNoteAt: String?; let daysSinceNote: Double?; let notes: [CareNote]
    }
    struct Care: Decodable { let total: Double; let summary: CareSummary; let staff: [CareStaff]; let rows: [CareRow] }
    /// Số "Cần note" (01/01/2027): ưu tiên `can` của máy chủ; máy chủ cũ thiếu trường thì lấy cách cũ (quá 20 ngày + chưa note).
    enum CanNote {
        static let nhan = "Cần note"
        static func so(_ s: CareSummary) -> Double { s.can ?? (s.over20 + s.neverNoted) }
        static func so(_ s: CareStaff) -> Double { s.can ?? (s.over20 + s.neverNoted) }
        /// Cộng theo từng người; người nào thiếu `can` thì lấy cách cũ cho riêng người đó.
        static func tong(_ ds: [CareStaff]) -> Double { ds.reduce(0) { $0 + so($1) } }
        /// Máy chủ có trả `can` không (để biết bấm ô có lọc canNote=1 được hay phải dùng minDays 20 như cũ).
        static func coTruong(_ s: CareSummary) -> Bool { s.can != nil }
    }
    static func care(assigned: String, sort: String, minDays: Int, q: String, page: Int, posIds: [String] = [], canNote: Bool = false) async throws -> Care {
        try await request(carePath(assigned: assigned, sort: sort, minDays: minDays, q: q, page: page, posIds: posIds, canNote: canNote))
    }
    /// canNote: chỉ khách Cần note (máy chủ lọc đúng biểu thức của ô `can`, nên `total` khớp số trên ô).
    static func carePath(assigned: String, sort: String, minDays: Int, q: String, page: Int, posIds: [String] = [], canNote: Bool = false) -> String {
        "/api/reports/care?posIds=\(posIds.map(encodeParam).joined(separator: ","))&assigned=\(encodeParam(assigned.isEmpty ? "all" : assigned))&sort=\(encodeParam(sort))&minDays=\(minDays)&q=\(encodeParam(q))&page=\(page)&size=50" + (canNote ? "&canNote=1" : "")
    }

    // MARK: Cuộc gọi CSKH (D1 + Lần 6 #8 + Lần 7 B4: đồng nhất số cuộc sau gộp `cuoc ?? notes`, tách 2 số Nghe / Không nghe và Sim / Zalo ở mọi kỳ)
    struct CallDay: Decodable {
        let notes: Double; let customers: Double; let orders: Double; let net: Double; let cuoc: Double?
        let goiDuoc: Double?; let khongNgheMay: Double?
        let sim: Double?; let zalo: Double?
        init(
            notes: Double, customers: Double, orders: Double, net: Double,
            cuoc: Double? = nil, goiDuoc: Double? = nil, khongNgheMay: Double? = nil,
            sim: Double? = nil, zalo: Double? = nil
        ) {
            self.notes = notes; self.customers = customers; self.orders = orders; self.net = net
            self.cuoc = cuoc; self.goiDuoc = goiDuoc; self.khongNgheMay = khongNgheMay
            self.sim = sim; self.zalo = zalo
        }
        var callCount: Double { cuoc ?? notes }
    }
    struct CallStaff: Decodable, Identifiable {
        let authorId: String; let name: String; let department: String?; let assigned: Double; let notes: Double; let customers: Double; let orders: Double; let net: Double; let activeDays: Double; let byDay: [String: CallDay]?; let cuoc: Double?
        let goiDuoc: Double?; let khongNgheMay: Double?
        let sim: Double?; let zalo: Double?
        /// Bản 25: chữ nhỏ dưới tên người ("web mới lấy tới 13:05"), nguyên văn máy chủ. Thiếu, null, hỏng thì không hiện.
        var duToiNhan: Lenient<String>? = nil
        var mocNhan: String? { CallDuToi.gon(duToiNhan?.value) }
        init(
            authorId: String, name: String, department: String?, assigned: Double, notes: Double,
            customers: Double, orders: Double, net: Double, activeDays: Double,
            byDay: [String: CallDay]?, cuoc: Double?,
            goiDuoc: Double? = nil, khongNgheMay: Double? = nil,
            sim: Double? = nil, zalo: Double? = nil
        ) {
            self.authorId = authorId; self.name = name; self.department = department
            self.assigned = assigned; self.notes = notes; self.customers = customers
            self.orders = orders; self.net = net; self.activeDays = activeDays
            self.byDay = byDay; self.cuoc = cuoc
            self.goiDuoc = goiDuoc; self.khongNgheMay = khongNgheMay
            self.sim = sim; self.zalo = zalo
        }
        var id: String { authorId }
        var callCount: Double { cuoc ?? notes }
        var answeredCount: Double {
            if let g = goiDuoc { return max(0, min(callCount, g)) }
            if let byDay, byDay.values.contains(where: { $0.goiDuoc != nil }) {
                let sum = byDay.values.reduce(0.0) { $0 + ($1.goiDuoc ?? 0) }
                return max(0, min(callCount, sum))
            }
            if let k = khongNgheMay { return max(0, callCount - k) }
            if let byDay, byDay.values.contains(where: { $0.khongNgheMay != nil }) {
                let sumKnm = byDay.values.reduce(0.0) { $0 + ($1.khongNgheMay ?? 0) }
                return max(0, callCount - sumKnm)
            }
            return callCount
        }
        var unansweredCount: Double {
            max(0, callCount - answeredCount)
        }
        var hasChannelCounts: Bool {
            sim != nil || zalo != nil || (byDay?.values.contains(where: { $0.sim != nil || $0.zalo != nil }) == true)
        }
        var simCount: Double {
            if let s = sim { return max(0, min(callCount, s)) }
            if let byDay, byDay.values.contains(where: { $0.sim != nil }) {
                let sum = byDay.values.reduce(0.0) { $0 + ($1.sim ?? 0) }
                return max(0, min(callCount, sum))
            }
            if let z = zalo { return max(0, callCount - z) }
            return 0
        }
        var zaloCount: Double {
            if let z = zalo { return max(0, min(callCount, z)) }
            if let byDay, byDay.values.contains(where: { $0.zalo != nil }) {
                let sum = byDay.values.reduce(0.0) { $0 + ($1.zalo ?? 0) }
                return max(0, min(callCount, sum))
            }
            if sim != nil { return max(0, callCount - simCount) }
            return 0
        }
    }
    struct CallCoverage: Decodable {
        let customers: Double; let notes: Double; let firstNote: String?; let lastFetch: String?
        /// Bản 25: mốc giờ web đã đếm tới. Đọc mềm: hỏng thì coi như không có.
        var duToi: Lenient<CallDuToi>? = nil
        var moc: CallDuToi? { duToi?.value.flatMap { $0.coChu ? $0 : nil } }
    }
    struct CallPeriod: Decodable { let days: [String] }
    struct Calls: Decodable { let staff: [CallStaff]; let coverage: CallCoverage?; let period: CallPeriod? }
    static func calls(start: String, end: String, team: String = "cskh", posIds: [String] = []) async throws -> Calls { try await request("/api/reports/calls?posIds=\(posIds.map(encodeParam).joined(separator: ","))&start=\(encodeParam(start))&end=\(encodeParam(end))&team=\(encodeParam(team))") }

    // MARK: Mua lại & Upsell
    struct Level: Decodable { let level: Int; let label: String; let customers: Double; let orders: Double; let net: Double }
    struct RepTotal: Decodable { let customers: Double; let orders: Double; let net: Double }
    struct RepEmployee: Decodable, Identifiable { let sellerId: String; let name: String; let levels: [Level]; let repurchase: RepTotal; var id: String { sellerId } }
    struct RepRecent: Decodable { let posName: String; let posId: String; let phone: String; let createdAt: String?; let net: Double; let level: Int; let prior: Double; let sellerName: String; let tags: [String] }
    struct RepTag: Decodable { let tag: String; let orders: Double; let customers: Double; let net: Double; let resaleOrders: Double; let resaleCustomers: Double; let resaleNet: Double; let resaleRate: Double? }
    struct Repurchase: Decodable {
        struct Summary: Decodable { let levels: [Level]; let repurchase: RepTotal; let successOrders: Double }
        struct Funnel: Decodable { let once: Double; let twice: Double; let thrice: Double }
        let summary: Summary; let funnel: Funnel; let byEmployee: [RepEmployee]; let byTag: [RepTag]; let recent: [RepRecent]
    }
    static func repurchase(start: String, end: String, sellerId: String = "", posIds: [String] = [], team: String = "all", product: String = "all") async throws -> Repurchase {
        try await request("/api/reports/repurchase?posIds=\(posIds.map(encodeParam).joined(separator: ","))&start=\(encodeParam(start))&end=\(encodeParam(end))&sellerId=\(encodeParam(sellerId))&team=\(encodeParam(team))&productSegment=\(encodeParam(product))")
    }

    // MARK: Hồ sơ khách hàng (danh sách theo nhóm)
    struct CustomerRow: Decodable, Identifiable {
        let posId: String; let posName: String; let phone: String; var phoneRef: String? = nil; let name: String?; let sellerName: String?
        let lastOrderAt: String?; let successOrders: Double; let successNet: Double; let lastSuccessAt: String?; let daysSinceSuccess: Double?
        var id: String { posId + ":" + phone }
    }
    struct CustomerPage: Decodable { let page: Int; let hasMore: Bool; let total: Double; let segments: [String: Double]?; let groups: [String: Double]?; let groupNets: [String: Double]?; let customers: [CustomerRow] }
    static func customers(segment: String, sort: String, q: String, page: Int, size: Int = 50, posIds: [String] = [], group: String? = nil) async throws -> CustomerPage {
        // Bản 27: group (30-45, 46-60, 61-90, 90+, active) luôn mã hoá: "90+" không mã hoá thì máy chủ bỏ bộ lọc.
        let g = group.map { "&group=\(encodeParam($0))" } ?? ""
        return try await request("/api/reports/customers?posIds=\(posIds.map(encodeParam).joined(separator: ","))&segment=\(encodeParam(segment))&sort=\(encodeParam(sort))&q=\(encodeParam(q))&page=\(page)&size=\(size)\(g)")
    }
    /// Ô tìm Hồ sơ khách (kế hoạch 1.5): tìm trong bảng khách theo SĐT đã chuẩn hóa hoặc tên, tối đa 20 dòng, không lọc ngày.
    static func customerSearch(_ q: String, posIds: [String]) async throws -> CustomerPage {
        try await request("/api/reports/customers?posIds=\(posIds.map(encodeParam).joined(separator: ","))&q=\(SearchText.urlValue(q))&sort=recent&page=1&size=20")
    }

    // MARK: Data được cấp
    struct Batch: Decodable, Identifiable {
        let posId: String; let posName: String; let month: String; let sellerId: String; let sellerName: String
        let received: Double; let buyers: Double; let repeatBuyers: Double; let buyRate: Double?; let orders: Double; let net: Double
        var id: String { posId + month + sellerId }
    }
    struct Batches: Decodable { let batches: [Batch] }
    static func batches(start: String, end: String, posIds: [String] = [], team: String = "all") async throws -> Batches { try await request("/api/reports/batches?posIds=\(posIds.map(encodeParam).joined(separator: ","))&start=\(encodeParam(start))&end=\(encodeParam(end))&team=\(encodeParam(team))") }

    // MARK: Bảo mật
    struct Passkey: Decodable, Identifiable { let id: String; let name: String?; let created_at: String? }
    struct Device: Decodable, Identifiable { let id: String; let created_at: String?; let last_used_at: String?; let user_agent: String?; let expires_at: String?; let current: Bool }
    struct Security: Decodable { let totpEnabled: Bool; let passkeys: [Passkey]; let devices: [Device]; let mfaRequired: Bool; let mfaEnabled: Bool }
    static func security() async throws -> Security { try await request("/api/auth/security") }
    static func removeDevice(id: String) async throws { _ = try await request("/api/auth/security?device=\(encodeParam(id))", method: "DELETE") as [String: Bool] }

    // MARK: Nhật ký hoạt động
    struct AuditItem: Decodable, Identifiable { let id: String; let at: String; let email: String?; let name: String?; let action: String; let target: String?; let detail: String?; let status: Int?; let ip: String?; let device: String? }
    struct Audit: Decodable { let items: [AuditItem]; let total: Double; let page: Int; let labels: [String: String]?; let groups: [AuditGroup]? }
    struct AuditGroup: Decodable, Identifiable { let id: String; let label: String; let actions: [String] }
    static func audit(q: String, page: Int, group: String = "", from: String = "", to: String = "") async throws -> Audit { try await request("/api/audit?size=60&page=\(page)&group=\(encodeParam(group))&from=\(encodeParam(from))&to=\(encodeParam(to))&q=\(encodeParam(q))") }
    struct ConfigAlert: Codable { var enabled: Bool; var threshold: Int; var minReceived: Int; var cooldownMinutes: Int; var shiftStart: String; var shiftEnd: String; var `repeat`: Bool; var chatId: String?; var employeeIds: [String] }
    struct ConfigShop: Decodable, Identifiable { let id: String; let name: String; let shopId: String?; let status: String?; let lastSyncAt: String?; let historyStart: String?; let lastError: String? }
    struct Config: Decodable { let alert: ConfigAlert; let shops: [ConfigShop] }
    static func config() async throws -> Config { try await request("/api/config") }
    static func saveShop(id: String, shopId: String) async throws { _ = try await request("/api/config", method: "PUT", body: ["type": "shop", "id": id, "shopId": shopId]) as Ok }
    static func saveAlert(_ a: ConfigAlert) async throws {
        let body: [String: Any] = ["type": "alert", "alert": ["enabled": a.enabled, "threshold": a.threshold, "minReceived": a.minReceived, "cooldownMinutes": a.cooldownMinutes, "shiftStart": a.shiftStart, "shiftEnd": a.shiftEnd, "repeat": a.repeat, "chatId": a.chatId ?? "", "employeeIds": a.employeeIds]]
        _ = try await request("/api/config", method: "PUT", body: body) as Ok
    }
    // Người dùng (chủ hệ thống)
    struct User: Decodable, Identifiable { let id: String; let email: String; let name: String; let role: String; let disabled: Bool; let lastLoginAt: String?; let title: String?; let views: [String]; let posIds: [String]; let team: String? }
    static func users() async throws -> [User] { try await request("/api/users") }
    static func updateUser(_ body: [String: Any]) async throws { _ = try await request("/api/users", method: "PUT", body: body) as Ok }
    static func createUser(_ body: [String: Any]) async throws { _ = try await request("/api/users", method: "POST", body: body) as AnyDecodable }
    // Team marketing
    struct MktTeam: Codable, Identifiable { var id: String; var name: String; var memberIds: [String] }
    struct MktPerson: Decodable, Identifiable { let id: String; let name: String; let department: String?; let active: Bool?; let marketer: Bool? }
    struct MktTeams: Decodable { let teams: [MktTeam]; let people: [MktPerson] }
    static func marketingTeams() async throws -> MktTeams { try await request("/api/marketing-teams") }
    static func saveMarketingTeams(_ teams: [MktTeam]) async throws { _ = try await request("/api/marketing-teams", method: "PUT", body: ["teams": teams.map { ["id": $0.id, "name": $0.name, "memberIds": $0.memberIds] }]) as AnyDecodable }
    // Telegram
    struct TgChat: Decodable, Identifiable { let chat_id: String; let name: String?; let role: String?; var id: String { chat_id } }
    struct TgRecent: Decodable, Identifiable { let id: String; let type: String?; let name: String? }
    struct TgBot: Decodable { let username: String?; let first_name: String? }
    struct Telegram: Decodable { let hasToken: Bool; let bot: TgBot?; let botError: String?; let chats: [TgRecent]; let allowed: [TgChat]; let hasPassword: Bool; let pairingCode: String? }
    static func telegram() async throws -> Telegram { try await request("/api/telegram") }
    static func telegramAction(_ body: [String: Any]) async throws { _ = try await request("/api/telegram", method: "POST", body: body) as AnyDecodable }
    // Ca cá nhân
    struct StaffSetting: Decodable, Identifiable { let userId: String; let shiftStart: Int?; let shiftEnd: Int?; var id: String { userId } }
    struct StaffSettings: Decodable { let items: [StaffSetting] }
    static func staffSettings() async throws -> StaffSettings { try await request("/api/staff-settings") }
    static func saveStaffSettings(_ items: [[String: Any]]) async throws { _ = try await request("/api/staff-settings", method: "PUT", body: ["items": items]) as StaffSettings }
    struct RecruitSource: Decodable, Identifiable { let fileId: String; let fileName: String; let lastSnapshotAt: String?; let lastChangeAt: String?; var id: String { fileId } }

    // MARK: KPI (mục tiêu tháng)
    struct Target: Decodable { let scope: String; let refId: String; let revenue: Double; let closedOrders: Double; let workingDays: Double? }
    struct Targets: Decodable { let month: String; let items: [Target] }
    static func targets(month: String) async throws -> Targets { try await request("/api/targets?month=\(encodeParam(month))") }
    static func saveTargets(month: String, only: [String], items: [[String: Any]]) async throws {
        _ = try await request("/api/targets", method: "PUT", body: ["month": month, "only": only, "items": items]) as Targets
    }
    static func employees(team: String) async throws -> [Employee] { try await request("/api/employees?team=\(encodeParam(team))") }

    // MARK: Đồng bộ (chủ hệ thống)
    struct SyncResult: Decodable { let ok: Bool; let records: Double? }
    static func syncNow(posId: String) async throws -> SyncResult { try await request("/api/sync/pos", method: "POST", body: ["posId": posId, "action": "recent"]) }

    // MARK: Bảo mật riêng của app: đổi mật khẩu, mã ứng dụng, passkey
    struct Ok: Decodable { let ok: Bool?; let reLogin: Bool? }
    static func changePassword(current: String, next: String) async throws -> Ok { try await request("/api/auth/password", method: "PUT", body: ["current": current, "next": next]) }
    struct TotpSetup: Decodable { let secret: String; let uri: String }
    static func totpSetup() async throws -> TotpSetup { try await request("/api/auth/totp", method: "POST", body: ["action": "setup"]) }
    static func totp(action: String, code: String) async throws -> Ok { try await request("/api/auth/totp", method: "POST", body: ["action": action, "code": code]) }
    static func removePasskey(id: String) async throws { _ = try await request("/api/auth/passkey?id=\(encodeParam(id))", method: "DELETE") as Ok }
}

/// Giải mã mọi JSON (chỉ để bỏ qua kết quả).
struct AnyDecodable: Decodable { init(from decoder: Decoder) throws {} }

#if DEBUG
/// Bản Debug (kế hoạch 1.3): MEGATECH_FAIL_NET=1 làm mọi request báo mất mạng; =once chỉ request đầu tiên của mỗi đường dẫn
/// (không tính tham số) báo mất mạng, lần sau đi bình thường, để xem khung lỗi và nút "Thử lại". Request đăng nhập (/api/auth/)
/// không bị chặn để vào được app. Không ghi log gì.
enum DebugNet {
    private static let mode = ProcessInfo.processInfo.environment["MEGATECH_FAIL_NET"] ?? ""
    static func shouldFail(_ req: URLRequest) -> Bool {
        guard mode == "1" || mode == "once" else { return false }
        let path = req.url?.path ?? ""
        if path.hasPrefix("/api/auth/") { return false }
        return mode == "1" || FailBook.shared.first(path)
    }
    private final class FailBook: @unchecked Sendable {
        static let shared = FailBook()
        private let lock = NSLock()
        private var seen = Set<String>()
        func first(_ path: String) -> Bool {
            lock.lock(); defer { lock.unlock() }
            return seen.insert(path).inserted
        }
    }
}
#endif

/// Bản 26 F3: số request đang chờ máy chủ tính kỳ dài; khác 0 thì app hiện dải "Kỳ dài đang tính, khoảng 2 đến 4 phút".
@MainActor @Observable final class KyDai {
    static let shared = KyDai()
    private(set) var dangCho = 0
    func bat() { dangCho += 1 }
    func xong() { dangCho = max(0, dangCho - 1) }

    struct DangTinh: Error {}
    nonisolated static let choToiDa: TimeInterval = 300
    nonisolated static let nghi: Double = 3
    nonisolated static let cauCho = "Kỳ dài đang tính, khoảng 2 đến 4 phút"
    nonisolated static let cauHetGio = "Kỳ dài đang tính, thử lại sau 1 đến 2 phút."
    /// 202 kèm `x-thp-long: 1` hoặc thân có `longJob`; hoặc 409 với câu "Kỳ dài đang tính".
    nonisolated static func laDangTinh(status: Int, thpLong: Bool, data: Data) -> Bool {
        switch status {
        case 202:
            if thpLong { return true }
            return ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any])?["longJob"] != nil
        case 409:
            return API.loiMayChu(data)?.localizedCaseInsensitiveContains("kỳ dài đang tính") == true
        default:
            return false
        }
    }
}
