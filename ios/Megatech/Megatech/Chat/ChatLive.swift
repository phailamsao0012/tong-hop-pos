import Foundation
import UIKit

// Nối máy chủ chat thật (plan docs/plans/2026-12-12-nhan-tin-trong-app/plan.md mục 5–7, nhánh claude/nhan-tin-trong-app):
// vé 1 giờ lấy ở web tổng POST /api/chat/ve (phiên đăng nhập) → REST Bearer tới chatUrl, WebSocket wsUrl?token=.
// Web tổng chưa có /api/chat/ve (404) hoặc máy chủ chat không trả lời thì ChatStore giữ dữ liệu ảo.

enum ChatLiveError: LocalizedError {
    case http(Int, String), needRules, noTicket, endpointUnavailable(String)
    var errorDescription: String? {
        switch self {
        case .http(_, let m): return m
        case .needRules: return "Cần đồng ý nội quy nhắn tin."
        case .noTicket: return "Chưa vào được máy chủ chat."
        case .endpointUnavailable(let m): return m
        }
    }
    var status: Int {
        switch self {
        case .http(let s, _): return s
        case .endpointUnavailable: return 404
        case .needRules, .noTicket: return 0
        }
    }
}

/// Dữ liệu máy chủ chat (mục 6 + G2 trạng thái truy cập thật `online` / `lastSeenAt`).
enum Wire {
    struct Ticket: Decodable { let token: String; let expiresAt: String; let chatUrl: String; let wsUrl: String }
    struct Me: Decodable { let uid: String; let name: String; let rulesAccepted: Bool; let rulesVersion: String?; let unreadTotal: Int? }
    struct Person: Decodable { let uid: String; let name: String; let title: String?; let team: String?; let avatarText: String?; let online: Bool?; let lastSeenAt: String? }
    struct People: Decodable { let people: [Person] }
    struct Member: Decodable { let uid: String; let name: String; let role: String?; let online: Bool?; let lastSeenAt: String? }
    struct From: Decodable { let uid: String; let name: String? }
    struct File: Decodable { let fileId: String; let name: String; let size: Int; let mime: String; let width: Int?; let height: Int? }
    struct Reply: Decodable { let id: String }
    struct CardWirePayload: Decodable {
        let ref: String?
        let id: String?
        let orderId: String?
        let posId: String?
        let posName: String?
        let name: String?
        let maskedPhone: String?
        let summary: String?
        let statusName: String?
        // Thẻ thông báo ZBS (S6)
        let senderTag: String?
        let title: String?
        let intro: String?
        let rows: [ZbsCardRowItem]?
        let primaryTitle: String?
        let primaryAction: String?
        let secondaryTitle: String?
        let secondaryAction: String?
        let pushSummary: String?
        // Build 21 (E): đọc mềm, trường hỏng thì bỏ, vẫn còn thẻ 5 dòng.
        let baoCao: Lenient<BaoCao>?
        let chuyenTu: Lenient<BaoCaoChuyenTu>?
    }
    struct Message: Decodable {
        let id: String; let roomId: String?; let clientId: String?; let from: From; let at: String
        let text: String?; let file: File?; let kind: String?; let payload: CardWirePayload?
        let replyTo: Reply?; let reactions: [String: [String]]?; let recalled: Bool?
    }
    struct Room: Decodable {
        let id: String; let kind: String; let name: String; let members: [Member]
        let lastMessage: Message?; let unread: Int?; let muted: Bool?; let pinned: Bool?
        let pinnedMessages: [Message]?; let readUpTo: [String: String]?
        let online: Bool?; let lastSeenAt: String?
        let peerOnline: Bool?; let peerLastSeenAt: String?
        /// Build 21 (C1): phòng của bot báo cáo (tong, sale, cskh, mkt, vandon, viec, hop, canh-bao, he-thong).
        let bot: String?
        /// Bản 23 (C): hình, màu bot đặt trên web (máy chủ chat cũ không trả).
        let botIcon: String?
        let botMau: String?
    }
    struct Rooms: Decodable { let rooms: [Room]; let more: Bool? }
    struct Messages: Decodable { let messages: [Message]; let more: Bool? }
    struct Blocked: Decodable { let blocked: [String] }
    struct Uploaded: Decodable { let fileId: String; let name: String; let size: Int; let mime: String }
}

@MainActor final class ChatLive {
    private var ticket: Wire.Ticket?
    private var ticketExp = Date.distantPast
    private var ws: URLSessionWebSocketTask?
    private var wsTask: Task<Void, Never>?
    private var lastTyping: [String: Date] = [:]
    var onEvent: (@MainActor ([String: Any]) -> Void)?
    var chatBase: URL? { ticket.flatMap { URL(string: $0.chatUrl) } }

    /// Lấy vé (còn dưới 10 phút thì lấy mới). G1: Đường `/api/chat/ve` chưa có (404, 3xx, HTML, JSON lỗi) thì báo `.endpointUnavailable`.
    func ensureTicket(force: Bool = false) async throws -> Wire.Ticket {
        if !force, let t = ticket, ticketExp.timeIntervalSinceNow > 600 { return t }
        do {
            let t: Wire.Ticket = try await API.request("/api/chat/ve", method: "POST", body: [:], hasFallback: true)
            ticket = t
            ticketExp = Fmt.parseISO(t.expiresAt) ?? Date.now.addingTimeInterval(3600)
            return t
        } catch where API.isEndpointUnavailable(error, allowMethodNotAllowed: true) {
            throw ChatLiveError.endpointUnavailable("Tin nhắn nội bộ chưa được mở trên máy chủ này.")
        }
    }

    /// REST tới máy chủ chat, Bearer vé; 401 thì lấy vé mới một lần.
    func call<T: Decodable>(_ method: String, _ path: String, body: [String: Any]? = nil, as: T.Type = T.self, retry: Bool = true) async throws -> T {
        let t = try await ensureTicket()
        guard let url = URL(string: path, relativeTo: URL(string: t.chatUrl)) else { throw ChatLiveError.noTicket }
        let requestedPath = url.path
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.setValue("Bearer \(t.token)", forHTTPHeaderField: "Authorization")
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, resp) = try await API.session.data(for: req)
        let http = resp as? HTTPURLResponse
        let code = http?.statusCode ?? 0
        let finalPath = http?.url?.path ?? requestedPath
        if (300..<400).contains(code) || (!requestedPath.isEmpty && !finalPath.isEmpty && requestedPath != finalPath) {
            throw ChatLiveError.endpointUnavailable("Máy chủ chat chưa mở đường dẫn này.")
        }
        if code == 401 && retry { _ = try await ensureTicket(force: true); return try await call(method, path, body: body, as: T.self, retry: false) }
        if code == 404 {
            throw ChatLiveError.endpointUnavailable("Máy chủ chat chưa mở đường dẫn này.")
        }
        guard (200..<300).contains(code) else {
            let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
            if obj?["needRules"] as? Bool == true { throw ChatLiveError.needRules }
            throw ChatLiveError.http(code, obj?["error"] as? String ?? "Máy chủ chat trả lỗi \(code).")
        }
        guard (code == 204 && data.isEmpty) || API.isJSONContentType(http?.value(forHTTPHeaderField: "Content-Type")) else {
            throw ChatLiveError.endpointUnavailable("Máy chủ chat trả dữ liệu không phải JSON.")
        }
        return try JSONDecoder().decode(T.self, from: data)
    }

    /// Tải tệp / ảnh lên (multipart), trả fileId.
    func upload(data: Data, name: String, mime: String, kind: String, thumb: Data?) async throws -> Wire.Uploaded {
        let t = try await ensureTicket()
        guard let url = URL(string: "/api/tep", relativeTo: URL(string: t.chatUrl)) else { throw ChatLiveError.noTicket }
        let boundary = "mt-\(UUID().uuidString)"
        var body = Data()
        func part(_ field: String, _ filename: String?, _ type: String?, _ content: Data) {
            body.append(Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(field)\"".utf8))
            if let filename { body.append(Data("; filename=\"\(filename.replacingOccurrences(of: "\"", with: ""))\"".utf8)) }
            body.append(Data("\r\n".utf8))
            if let type { body.append(Data("Content-Type: \(type)\r\n".utf8)) }
            body.append(Data("\r\n".utf8)); body.append(content); body.append(Data("\r\n".utf8))
        }
        part("kind", nil, nil, Data(kind.utf8))
        part("file", name, mime, data)
        if let thumb { part("thumb", "nho.jpg", "image/jpeg", thumb) }
        body.append(Data("--\(boundary)--\r\n".utf8))
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("Bearer \(t.token)", forHTTPHeaderField: "Authorization")
        req.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        let (d, resp) = try await API.session.upload(for: req, from: body)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code) else {
            let obj = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
            throw ChatLiveError.http(code, obj?["error"] as? String ?? (code == 413 ? "Tệp quá lớn." : "Chưa tải tệp lên được."))
        }
        return try JSONDecoder().decode(Wire.Uploaded.self, from: d)
    }

    /// Ảnh / tệp trên máy chủ chat (cần Bearer, nên không dùng AsyncImage).
    func fetchFile(_ fileId: String, small: Bool) async -> Data? {
        #if DEBUG
        // Bản demo: ảnh "tải từ máy chủ" giả, ảnh nhỏ về ngay, ảnh đủ về sau 1,5 giây (thử K4: đổi ảnh khi đang xem).
        if let d = await DemoChat.remoteFile(fileId, small: small) { return d }
        #endif
        guard let t = try? await ensureTicket(), let url = URL(string: "/tep/\(fileId)\(small ? "/nho" : "")", relativeTo: URL(string: t.chatUrl)) else { return nil }
        var req = URLRequest(url: url)
        req.setValue("Bearer \(t.token)", forHTTPHeaderField: "Authorization")
        guard let res = try? await API.session.data(for: req), (res.1 as? HTTPURLResponse)?.statusCode == 200 else { return nil }
        return res.0
    }

    // MARK: WebSocket (mục 7)
    func connect() {
        guard wsTask == nil else { return }
        wsTask = Task { [weak self] in
            let waits: [UInt64] = [1, 2, 5, 10, 30]
            var attempt = 0
            while !Task.isCancelled {
                guard let self else { return }
                do {
                    let t = try await self.ensureTicket()
                    var c = URLComponents(string: t.wsUrl)
                    var items = (c?.queryItems ?? []).filter { $0.name != "token" }
                    items.append(URLQueryItem(name: "token", value: t.token))
                    c?.queryItems = items
                    guard let url = c?.url else { return }
                    var req = URLRequest(url: url)
                    req.setValue("Bearer \(t.token)", forHTTPHeaderField: "Authorization")
                    let task = API.session.webSocketTask(with: req)
                    self.ws = task
                    task.resume()
                    let pingTask = Task {
                        while !Task.isCancelled {
                            try? await Task.sleep(for: .seconds(25))
                            if Task.isCancelled { break }
                            task.sendPing { err in
                                if err != nil { task.cancel(with: .goingAway, reason: nil) }
                            }
                        }
                    }
                    defer {
                        pingTask.cancel()
                        task.cancel(with: .goingAway, reason: nil)
                    }
                    while !Task.isCancelled {
                        let msg = try await task.receive()
                        attempt = 0
                        var text: String?
                        switch msg {
                        case .string(let s): text = s
                        case .data(let d): text = String(data: d, encoding: .utf8)
                        @unknown default: text = nil
                        }
                        if let text, let obj = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any] {
                            if obj["t"] as? String == "het-ve" { _ = try? await self.ensureTicket(force: true); task.cancel(with: .normalClosure, reason: nil); break }
                            self.onEvent?(obj)
                        }
                    }
                } catch {}
                self.ws = nil
                if Task.isCancelled { return }
                self.onEvent?(["t": "mat-ket-noi"])
                let delay = waits[min(attempt, waits.count - 1)]
                attempt += 1
                try? await Task.sleep(nanoseconds: delay * 1_000_000_000)
            }
        }
    }
    /// Kiểm tra kết nối khi quay lại tiền cảnh; đứt hoặc đang chờ ngủ backoff thì nối lại ngay.
    func checkOrReconnect() {
        guard let ws, wsTask != nil else {
            disconnect()
            connect()
            return
        }
        ws.sendPing { [weak self] err in
            if err != nil {
                Task { @MainActor in
                    self?.disconnect()
                    self?.connect()
                }
            }
        }
    }
    func disconnect() {
        wsTask?.cancel(); wsTask = nil
        ws?.cancel(with: .goingAway, reason: nil); ws = nil
    }
    func send(_ obj: [String: Any]) {
        guard let ws, let d = try? JSONSerialization.data(withJSONObject: obj), let s = String(data: d, encoding: .utf8) else { return }
        ws.send(.string(s)) { _ in }
    }
    /// Đang soạn: tối đa 1 lần / 3 giây mỗi phòng.
    func typing(_ roomId: String) {
        if let last = lastTyping[roomId], Date.now.timeIntervalSince(last) < 3 { return }
        lastTyping[roomId] = .now
        send(["t": "dang-soan", "roomId": roomId])
    }
    func reset() { disconnect(); ticket = nil; ticketExp = .distantPast }
}

extension ChatMessage {
    init(wire m: Wire.Message, pinnedIds: Set<String> = []) {
        let att: ChatAttachment? = m.file.map { f in
            let low = f.name.lowercased()
            let isImg = f.mime.hasPrefix("image/")
            let isVoice = f.mime.hasPrefix("audio/") || low.hasSuffix(".m4a") || low.hasSuffix(".aac") || low.hasSuffix(".wav") || low.hasSuffix(".caf")
            return ChatAttachment(
                kind: isImg ? .image : isVoice ? .voice : .file,
                name: f.name,
                bytes: f.size,
                localData: nil,
                url: f.fileId,
                durationSec: isVoice ? (ChatVoiceMeta.parseSeconds(from: f.name) ?? 6) : nil,
                width: f.width,
                height: f.height
            )
        }
        var parsedCard: ChatAttachedCard? = nil
        if !(m.recalled ?? false), let p = m.payload {
            if m.kind == "khach", let ref = p.ref, let posId = p.posId, let name = p.name, let masked = p.maskedPhone {
                parsedCard = .khach(ChatCustomerCardPayload(ref: ref, posId: posId, posName: p.posName, name: name, maskedPhone: masked, summary: p.summary))
            } else if m.kind == "don", let orderId = p.orderId, let posId = p.posId {
                parsedCard = .don(ChatOrderCardPayload(id: p.id, orderId: orderId, posId: posId, posName: p.posName, statusName: p.statusName))
            } else if m.kind == "zbs", let z = ZbsCardData(wire: p, time: Fmt.hm(Fmt.parseISO(m.at) ?? .now)) {
                parsedCard = .zbs(z)
            }
        }
        self.init(id: m.id, senderId: m.from.uid, text: m.text ?? "", at: Fmt.parseISO(m.at) ?? .now, replyTo: m.replyTo?.id,
                  attachment: att, card: parsedCard,
                  reactions: m.reactions ?? [:], recalled: m.recalled ?? false, pinned: pinnedIds.contains(m.id), state: .sent)
        clientId = m.clientId
        senderName = m.from.name
    }
}

extension ChatRoom {
    /// Mã người "Hệ thống" trên máy chủ chat (tổ web tổng đặt).
    static let systemIds: Set<String> = ["he-thong", "he_thong", "system", "bot", "u_he_thong"]
    init(wire r: Wire.Room, me: String) {
        let pins = Set((r.pinnedMessages ?? []).map(\.id))
        // Phòng "Hệ thống" (báo cáo Zalo của anh chuyển sang app, 13/12/2026): máy chủ gửi ảnh báo cáo, nhắc việc;
        // app coi như phòng bot: ghim đầu, biểu tượng riêng, không có ô nhập.
        let system = ["he-thong", "he_thong", "system", "bot"].contains(r.kind)
            || (r.kind == "rieng" && r.members.contains { ChatRoom.systemIds.contains($0.uid) || $0.name == "Hệ thống" })
            || (r.bot.map { !$0.isEmpty } ?? false)
        // C1 (Build 21): bot báo cáo lấy tên từ máy chủ ("Bot Sale"…); phòng Hệ thống cũ giữ tên "Hệ thống".
        let botName = ReportBot.isReportBot(r.bot) && !r.name.isEmpty ? r.name : "Hệ thống"
        self.init(id: r.id, kind: system ? .bot : r.kind == "rieng" ? .direct : .group, name: system ? botName : r.name,
                  memberIds: r.members.map(\.uid),
                  adminIds: r.members.filter { $0.role == "truong" }.map(\.uid),
                  messages: r.lastMessage.map { [ChatMessage(wire: $0, pinnedIds: pins)] } ?? [],
                  unread: r.unread ?? 0, muted: r.muted ?? false, pinnedRoom: r.pinned ?? false)
        teamRoom = r.kind == "team"
        bot = r.bot
        botIcon = r.botIcon
        botMau = r.botMau
        readUpTo = r.readUpTo ?? [:]
        pinnedMessages = (r.pinnedMessages ?? []).map { ChatMessage(wire: $0, pinnedIds: pins) }
        memberNames = Dictionary(r.members.map { ($0.uid, $0.name) }, uniquingKeysWith: { a, _ in a })
        peerOnline = r.peerOnline ?? r.online
        peerLastSeenAt = r.peerLastSeenAt ?? r.lastSeenAt
        for m in r.members {
            if let on = m.online { memberOnline[m.uid] = on }
            if let ls = m.lastSeenAt, !ls.isEmpty { memberLastSeenAt[m.uid] = ls }
        }
        _ = me
    }
}

extension ZbsCardData {
    /// Thẻ từ payload máy chủ. Thiếu phần gọn 5 dòng thì không có thẻ (như Build 20).
    init?(wire p: Wire.CardWirePayload, time: String?) {
        guard let tag = p.senderTag, let title = p.title, let rows = p.rows, let pTitle = p.primaryTitle, let pAct = p.primaryAction else { return nil }
        self.init(senderTag: tag, title: title, intro: p.intro ?? "", rows: rows, primaryTitle: pTitle, primaryAction: pAct,
                  secondaryTitle: p.secondaryTitle, secondaryAction: p.secondaryAction, pushSummary: p.pushSummary, timeText: time,
                  baoCao: p.baoCao?.value.flatMap { $0.shownMuc.isEmpty ? nil : $0 }, chuyenTu: p.chuyenTu?.value)
    }
}
