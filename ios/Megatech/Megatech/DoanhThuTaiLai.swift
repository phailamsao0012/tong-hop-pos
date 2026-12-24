import Foundation

// Bản 25 (việc 4): ô "Doanh thu công ty" tự tải lại. Máy chủ hỏi Pancake tới 28 lần mỗi lượt, có lúc trả sau vài giây:
// lỗi mạng, hết giờ, 5xx thì tự gọi lại sau 2 giây rồi 6 giây (tối đa 3 lượt); 401/403 không gọi lại.
// Đang có một lượt chạy cho cùng bộ lọc thì dùng chung lượt đó, không gọi thêm.

enum TaiLaiDoanhThu {
    /// Chờ trước lượt 2 và lượt 3.
    static let cho: [Double] = [2, 6]
    static var toiDa: Int { cho.count + 1 }

    /// Lỗi mạng, hết giờ, máy chủ bận (5xx) thì gọi lại được. 401, 403 và lỗi khác thì không.
    static func goiLaiDuoc(_ e: Error) -> Bool {
        if e is CancellationError { return false }
        if let u = e as? URLError { return u.code != .cancelled && u.code != .userAuthenticationRequired }
        if let a = e as? API.APIError {
            if a.status == 401 || a.status == 403 { return false }
            return a.status >= 500 || a.status == 0
        }
        return false
    }

    /// Mã lỗi để ghi log (không có số tiền, không có nội dung trả về).
    static func maLoi(_ e: Error) -> String {
        if let u = e as? URLError { return "URLError \(u.code.rawValue)" }
        if let a = e as? API.APIError { return "HTTP \(a.status)" }
        if e is CancellationError { return "huy" }
        return String(describing: type(of: e))
    }

    /// Đang lỗi đúng bộ lọc đang xem: mở lại app hay số bộ phận vừa về thì tải lại một lượt.
    static func nenTaiLai(loiKhoa: String?, key: String) -> Bool { loiKhoa == key }

    /// Số đã nhớ còn dùng được khi tải lỗi: cùng bộ lọc (khoá của bộ nhớ) và cùng ngày theo giờ Việt Nam, kể cả quá hạn.
    static func giuSoCu(luc: Date, bayGio: Date = .now) -> Bool { VNDate.string(luc) == VNDate.string(bayGio) }

    /// "số lúc 17:55" theo giờ Việt Nam.
    static func soLuc(_ t: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "vi_VN"); f.timeZone = VNDate.tz; f.dateFormat = "HH:mm"
        return "số lúc \(f.string(from: t))"
    }

    /// Gọi `lay` tối đa `toiDa` lượt. Lỗi gọi lại được thì chờ `cho[i]` giây rồi gọi tiếp; lỗi khác hay hết lượt thì ném lỗi cuối.
    /// `ghi(lượt, lỗi, số giây của lượt đó)` để ghi log.
    static func chay<T>(
        toiDa: Int = TaiLaiDoanhThu.toiDa,
        cho: [Double] = TaiLaiDoanhThu.cho,
        lay: () async throws -> T,
        ngu: (Double) async throws -> Void,
        ghi: (Int, Error, Double) -> Void = { _, _, _ in }
    ) async throws -> T {
        var lan = 0
        while true {
            lan += 1
            let bd = Date.now
            do { return try await lay() } catch {
                if error is CancellationError || Task.isCancelled { throw error }
                ghi(lan, error, Date.now.timeIntervalSince(bd))
                guard goiLaiDuoc(error), lan < toiDa else { throw error }
                try await ngu(cho[min(lan - 1, cho.count - 1)])
            }
        }
    }
}

/// Mỗi khoá chỉ một lượt gọi chạy cùng lúc; ai gọi trùng thì chờ chung kết quả.
actor MotLuotChung<T: Sendable> {
    private var dangChay: [String: Task<T, Error>] = [:]
    private(set) var soLuotGoi = 0

    func lay(_ k: String, _ f: @escaping @Sendable () async throws -> T) async throws -> T {
        if let t = dangChay[k] { return try await t.value }
        soLuotGoi += 1
        let t = Task { try await f() }
        dangChay[k] = t
        defer { dangChay[k] = nil }
        return try await t.value
    }
}

enum DoanhThuChung {
    static let ref = MotLuotChung<API.PancakeRef>()
}
