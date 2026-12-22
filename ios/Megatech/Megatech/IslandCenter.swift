import Foundation
import ActivityKit

/// Dynamic Island / màn khoá (giao diện 2.0 đợt 5, theo bộ Antigravity anh duyệt 12/12/2026).
/// App bật Live Activity khi tab Hôm nay tải xong số và cập nhật mỗi lần tải lại. Máy chủ có thể cập nhật khi app đóng
/// qua push liveactivity (token gửi lên máy chủ chat). Ẩn số tiền thì chỉ gửi "•••". Tắt ở Thêm › Cài đặt.
@MainActor final class IslandCenter {
    static let shared = IslandCenter()
    static let enabledKey = "thp_island_on"
    private var hide = false
    private var demoStarted = false
    private var tokenTask: Task<Void, Never>?
    private var lastToken: (hex: String, scope: String, hide: Bool)?

    var enabled: Bool {
        get { UserDefaults.standard.object(forKey: Self.enabledKey) as? Bool ?? false }
        set { UserDefaults.standard.set(newValue, forKey: Self.enabledKey); if !newValue { Task { await endAll() } } }
    }

    struct Numbers {
        var revenue: Double?
        var nowSame: Double?      // số Tổng cộng Pancake tới giờ này (Build 21: không cộng Sale với CSKH)
        var prevSame: Double?     // cùng nguồn, cùng giờ hôm qua (pancake-ref prevCutoff)
        var saleRate: Double?     // %
        var cskhRate: Double?     // %
        var roas: Double?
        var scope: String
    }

    /// MEGATECH_DEMO_ISLAND=revenue|shift|alert|chat (chỉ bản Debug): bật đảo bằng số ảo để chụp ảnh trước/sau,
    /// không đọc số thật, không gửi token lên máy chủ; số thật từ tab Hôm nay không ghi đè.
    static var demoMode: String? {
        #if DEBUG
        return ProcessInfo.processInfo.environment["MEGATECH_DEMO_ISLAND"]
        #else
        return nil
        #endif
    }

    #if DEBUG
    func startDemo() async {
        guard let m = Self.demoMode else { return }
        let on = ActivityAuthorizationInfo().areActivitiesEnabled
        pushLog("island demo \(m) bat=\(on) dang co=\(Activity<MegatechActivityAttributes>.activities.count)")
        if demoStarted { return }
        var s = MegatechActivityAttributes.ContentState.sample
        s.updatedAt = .now
        switch m {
        case "shift":
            s.mode = .shift; s.headlineValue = "42 đơn"; s.compactValue = "42"; s.deltaText = "↗ +6"
            s.primaryProgress = 0.55; s.primaryLabel = "ca chiều"
        case "alert":
            s.mode = .alert; s.isWarning = true; s.saleText = "36%"; s.secondaryProgress = 0.36
            s.alertTitle = "Chốt Sale dưới 40%"; s.alertDetail = "Team A · 36% · cần thêm 9 đơn"
        case "chat":
            s.mode = .chat; s.alertTitle = "Leader Team A (ảo)"; s.alertDetail = "@Sếp duyệt gấp đơn hoàn #A-1029"
        default: break
        }
        await endAll()
        do {
            _ = try Activity.request(attributes: MegatechActivityAttributes(posScope: "Mọi POS"),
                                     content: ActivityContent(state: s, staleDate: nil), pushType: nil)
            demoStarted = true
            pushLog("island demo da bat")
        } catch {
            pushLog("island demo loi: \(error)")
        }
    }
    #endif

    func update(_ n: Numbers, hideMoney: Bool) async {
        guard Self.demoMode == nil else { return }
        // Lượt chụp CI (MEGATECH_TOUR): không bật Live Activity, để màn Hôm nay chạy đúng nhịp như trước khi có đảo.
        guard ProcessInfo.processInfo.environment["MEGATECH_TOUR"]?.isEmpty != false else { return }
        guard enabled, ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        let state = Self.state(n, hideMoney: hideMoney)
        // Đổi "Ẩn số tiền": báo máy chủ để số đẩy khi app đóng cũng che tiền.
        if let t = lastToken, t.hide != hideMoney { lastToken?.hide = hideMoney; await PushCenter.shared.uploadActivityToken(t.hex, scope: t.scope, hide: hideMoney) }
        hide = hideMoney
        let content = ActivityContent(state: state, staleDate: Date.now.addingTimeInterval(30 * 60))
        let activities = Activity<MegatechActivityAttributes>.activities
        if let a = activities.first(where: { $0.attributes.posScope == n.scope }) {
            for extra in activities where extra.id != a.id {
                await extra.end(nil, dismissalPolicy: .immediate)
            }
            if tokenTask == nil { watchToken(a) }
            await a.update(content)
            return
        }
        for old in activities {
            await old.end(nil, dismissalPolicy: .immediate)
        }
        tokenTask?.cancel()
        tokenTask = nil
        do {
            let a = try Activity.request(attributes: MegatechActivityAttributes(posScope: n.scope), content: content, pushType: .token)
            watchToken(a)
        } catch {
            pushLog("island loi: \(error)")
        }
    }

    func endAll() async {
        tokenTask?.cancel()
        tokenTask = nil
        lastToken = nil
        for a in Activity<MegatechActivityAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
    }

    /// Token riêng của Live Activity: gửi lên máy chủ chat để máy chủ đẩy số mới khi app đóng (apns-push-type liveactivity).
    private func watchToken(_ a: Activity<MegatechActivityAttributes>) {
        tokenTask?.cancel()
        tokenTask = Task {
            for await data in a.pushTokenUpdates {
                let hex = data.map { b in let h = String(b, radix: 16); return h.count == 1 ? "0" + h : h }.joined()
                let hide = await MainActor.run { self.hide }
                await MainActor.run { self.lastToken = (hex, a.attributes.posScope, hide) }
                await PushCenter.shared.uploadActivityToken(hex, scope: a.attributes.posScope, hide: hide)
            }
        }
    }

    static func state(_ n: Numbers, hideMoney: Bool) -> MegatechActivityAttributes.ContentState {
        let sale = n.saleRate
        var delta = ""
        if !hideMoney, let now = n.nowSame, let d = Fmt.delta(now, n.prevSame) { delta = (d.hasPrefix("-") || d.hasPrefix("−") ? "↘ " : "↗ ") + d }
        return .init(mode: .revenue,
                     headlineValue: hideMoney ? "•••\u{00A0}tr\u{00A0}₫" : n.revenue.map { Fmt.shortMoney($0) } ?? "—",
                     compactValue: hideMoney ? "•••" : n.revenue.map { Fmt.short($0) } ?? "—",
                     deltaText: delta,
                     primaryProgress: (sale ?? 0) / 100, primaryLabel: "chốt Sale",
                     secondaryProgress: (sale ?? 0) / 100,
                     isWarning: (sale ?? 100) < Kit20.saleRedBelow,
                     saleText: Fmt.pct0(sale), cskhText: Fmt.pct0(n.cskhRate), mktText: n.roas == nil ? "—" : Fmt.roas(n.roas),
                     alertTitle: nil, alertDetail: nil, updatedAt: .now)
    }
}
