import SwiftUI
import UIKit

// Nhắn tin trong app (anh 12/12/2026 "y như zalo... thông báo, đủ mọi thứ", plan Artifact 1BthvAy2xVjSJByAvhBLYx, đợt 1).
// Giao diện MEGATECH (xanh lá), thao tác quen tay như app chat phổ biến, KHÔNG chép logo/màu/hình app khác (Apple 4.1).
// Máy chủ chat (Tổ web tổng) chưa xong: ChatStore chạy bằng dữ liệu ảo (DemoChat) cho tới khi /api/chat trả lời được.

enum ChatKind: String, Codable { case direct, group, bot }

struct ChatPerson: Identifiable, Hashable, Codable {
    let id: String
    var name: String
    var team: String
    var title: String?
    var initials: String {
        let parts = name.split(separator: " ")
        let s = (parts.count >= 2 ? String(parts[parts.count - 2].prefix(1)) + String(parts.last!.prefix(1)) : String(name.prefix(2)))
        return s.uppercased()
    }
}

struct ChatAttachment: Hashable, Codable {
    enum Kind: String, Codable { case image, file }
    var kind: Kind
    var name: String
    var bytes: Int
    /// Ảnh chụp/chọn trên máy (chỉ giữ trong bộ nhớ lúc chờ gửi). Ảnh từ máy chủ đọc qua url.
    var localData: Data?
    var url: String?
}

struct ChatMessage: Identifiable, Hashable {
    enum State: String { case sending, sent, seen, failed }
    let id: String
    var senderId: String
    var text: String
    var at: Date
    var replyTo: String?
    var attachment: ChatAttachment?
    var reactions: [String: [String]] = [:]   // emoji → người thả
    var recalled = false
    var pinned = false
    var state: State = .sent
    var seenBy = 0
    var isBot = false
    /// Mã app tự đặt khi gửi (máy chủ trả lại trong da-nhan để ghép tin đang gửi).
    var clientId: String?
    var senderName: String?
}

struct ChatRoom: Identifiable, Hashable {
    let id: String
    var kind: ChatKind
    var name: String
    var memberIds: [String]
    var adminIds: [String] = []
    var messages: [ChatMessage] = []
    var unread = 0
    var muted = false
    var pinnedRoom = false
    var typing: [String] = []
    /// Nhóm theo team (máy chủ tự tạo, không tự rời được).
    var teamRoom = false
    /// Người nào đã xem tới tin nào (mã ULID, so chuỗi được).
    var readUpTo: [String: String] = [:]
    var pinnedMessages: [ChatMessage] = []
    var memberNames: [String: String] = [:]
    /// Đã tải tin của phòng từ máy chủ (danh sách phòng chỉ có tin cuối); còn tin cũ hơn không.
    var loaded = false
    var more = false
    var lastAt: Date { messages.last?.at ?? .distantPast }
    var initials: String {
        let w = name.split(separator: " ")
        return w.count >= 2 ? (String(w[0].prefix(1)) + String(w[1].prefix(1))).uppercased() : String(name.prefix(2)).uppercased()
    }
}

/// Kho chat dùng chung cho cả app: danh sách phòng, danh bạ, người bị chặn, số chưa đọc (badge).
@MainActor @Observable final class ChatStore {
    static let shared = ChatStore()
    var me: ChatPerson = ChatPerson(id: "me", name: "Bạn", team: "")
    var people: [ChatPerson] = []
    var rooms: [ChatRoom] = []
    var blocked: Set<String> = []
    /// Đang dùng dữ liệu ảo (máy chủ chat chưa bật). Màn chat hiện dòng báo nhỏ.
    var demo = true
    var loaded = false
    /// Phòng cần mở ngay (bấm thông báo).
    var openRoomId: String?
    /// Phòng đang mở trên màn hình (không hiện thông báo của chính phòng này).
    var visibleRoomId: String?

    var unreadTotal: Int { rooms.filter { !$0.muted }.reduce(0) { $0 + $1.unread } }

    func person(_ id: String) -> ChatPerson? { id == me.id ? me : people.first { $0.id == id } }
    func name(_ id: String) -> String { person(id)?.name ?? "Người dùng" }

    let live = ChatLive()
    /// Lỗi gần nhất (hiện dòng nhỏ trên danh sách chat).
    var problem: String?
    var connected = false
    private var typingClear: [String: Task<Void, Never>] = [:]
    @ObservationIgnored private var loadingNow = false
    /// Bản nội quy máy chủ đang dùng (GET /api/toi). Gửi đúng bản này khi đồng ý, sai bản máy chủ trả 409.
    @ObservationIgnored private var rulesVersion = "2026-12-12"

    private static func isNotFound(_ error: Error) -> Bool {
        if let e = error as? API.APIError, e.status == 404 { return true }
        if let e = error as? ChatLiveError, e.status == 404 { return true }
        return false
    }

    private func syncBadge() {
        PushCenter.shared.setBadge(demo ? 0 : unreadTotal)
    }

    func load(me m: API.Me?) async {
        if let m { me = ChatPerson(id: m.userId.isEmpty ? "me" : m.userId, name: m.displayName.isEmpty ? "Bạn" : m.displayName, team: m.team ?? "") }
        guard !loaded, !loadingNow else { return }
        // Thanh dưới và tab Tin nhắn cùng gọi lúc mở app: chỉ một lần nối.
        loadingNow = true
        defer { loadingNow = false }
        do {
            let t: Wire.Me = try await live.call("GET", "/api/toi")
            me = ChatPerson(id: t.uid, name: t.name, team: me.team)
            demo = false
            problem = nil
            if let v = t.rulesVersion, !v.isEmpty { rulesVersion = v }
            if t.rulesAccepted { ChatRules.accepted = true } else { ChatRules.accepted = false }
            loaded = true
            await refreshAll()
            live.onEvent = { [weak self] e in self?.handle(e) }
            live.connect()
            await PushCenter.shared.uploadAgain()
        } catch ChatLiveError.needRules {
            demo = false; ChatRules.accepted = false; problem = nil; loaded = true
        } catch where Self.isNotFound(error) {
            // Web tổng chưa có vé (404) hoặc máy chủ chat chưa triển khai: dùng dữ liệu ảo.
            let d = DemoChat.make(me: me)
            people = d.people; rooms = d.rooms; demo = true; problem = nil; loaded = true
        } catch {
            // Lỗi mạng tạm thời (URLError, 5xx…): không kẹt ở DemoChat, kéo xuống sẽ thử nối lại.
            demo = false
            loaded = false
            problem = "Mất kết nối máy chủ chat. Kéo xuống để thử lại."
        }
        syncBadge()
    }

    /// Đồng ý nội quy: báo máy chủ rồi tải lại.
    func acceptRules() async {
        ChatRules.accepted = true
        guard !demo else { return }
        do {
            _ = try await live.call("POST", "/api/noi-quy", body: ["version": rulesVersion], as: AnyDecodable.self)
        } catch {
            pushLog("dong y noi quy loi: \(error)")
        }
        loaded = false
        await load(me: nil)
    }

    func refreshAll() async {
        if demo || !loaded {
            if !loadingNow {
                loaded = false
                await load(me: nil)
            }
            return
        }
        async let ppl: Wire.People = live.call("GET", "/api/danh-ba")
        async let rs: Wire.Rooms = live.call("GET", "/api/phong")
        async let bl: Wire.Blocked = live.call("GET", "/api/chan")
        do {
            people = try await ppl.people.map { ChatPerson(id: $0.uid, name: $0.name, team: $0.team ?? "", title: $0.title) }
            let fresh = try await rs.rooms.map { ChatRoom(wire: $0, me: me.id) }
            rooms = fresh.map { f in
                guard let old = rooms.first(where: { $0.id == f.id }), old.loaded else { return f }
                var r = f; r.messages = old.messages; r.loaded = true; r.more = old.more
                if let last = f.messages.last,
                   !r.messages.contains(where: { $0.id == last.id || (last.clientId != nil && $0.clientId == last.clientId) }) {
                    if let idx = r.messages.firstIndex(where: { $0.state == .sending || $0.state == .failed }) {
                        r.messages.insert(last, at: idx)
                    } else {
                        r.messages.append(last)
                    }
                }
                return r
            }
            blocked = Set((try? await bl.blocked) ?? [])
            problem = nil
        } catch { problem = error.localizedDescription }
        syncBadge()
    }

    /// Khi app quay lại tiền cảnh: kiểm tra WebSocket và đồng bộ lại phòng.
    func handleForeground() async {
        if demo || !loaded {
            if !loadingNow {
                loaded = false
                await load(me: nil)
            }
            return
        }
        live.checkOrReconnect()
        await refreshAll()
        if let rid = visibleRoomId { await openRoom(rid) }
    }

    /// Mở phòng: tải 50 tin mới nhất (hoặc tin cũ hơn khi bấm "Xem tin cũ hơn").
    func openRoom(_ roomId: String, older: Bool = false) async {
        guard !demo, let i = index(roomId) else { return }
        let first = rooms[i].messages.first(where: { $0.state != .sending && $0.state != .failed })?.id ?? rooms[i].messages.first?.id
        let path = "/api/phong/\(roomId)/tin" + (older && first != nil ? "?truoc=\(first!)" : "")
        guard let r: Wire.Messages = try? await live.call("GET", path), let k = index(roomId) else { return }
        let pins = Set(rooms[k].pinnedMessages.map(\.id))
        let got = r.messages.map { ChatMessage(wire: $0, pinnedIds: pins) }.sorted { $0.id < $1.id }
        let matchesServer: (ChatMessage) -> Bool = { m in
            got.contains { g in
                g.id == m.id || (m.clientId != nil && !(m.clientId?.isEmpty ?? true) && g.clientId == m.clientId)
            }
        }
        if older {
            rooms[k].messages = got + rooms[k].messages.filter { !matchesServer($0) }
        } else {
            rooms[k].messages = got + rooms[k].messages.filter { m in
                (m.state == .sending || m.state == .failed) && !matchesServer(m)
            }
        }
        rooms[k].more = r.more ?? false
        rooms[k].loaded = true
        recomputeSeen(roomId)
    }

    /// Tin đã "Xoá phía tôi" (chỉ ẩn trên máy này, người khác vẫn thấy). Lưu tối đa 2000 mã.
    var hidden: Set<String> = Set(UserDefaults.standard.stringArray(forKey: "thp_chat_hidden_v1") ?? []) {
        didSet { UserDefaults.standard.set(Array(hidden.prefix(2000)), forKey: "thp_chat_hidden_v1") }
    }
    /// Trò chuyện đã ẩn khỏi danh sách (trên máy này); tin mới đến thì tự hiện lại.
    var hiddenRooms: Set<String> = Set(UserDefaults.standard.stringArray(forKey: "thp_chat_hidden_rooms_v1") ?? []) {
        didSet { UserDefaults.standard.set(Array(hiddenRooms), forKey: "thp_chat_hidden_rooms_v1") }
    }
    func hideRoom(_ id: String) { hiddenRooms.insert(id) }
    /// Đánh dấu chưa đọc (chỉ trên máy này): hiện số 1.
    func markUnread(_ id: String) { if let i = index(id), rooms[i].unread == 0 { rooms[i].unread = 1 } }
    /// Tin đang soạn dở theo phòng (danh sách hiện "Bản nháp: …" màu đỏ).
    var drafts: [String: String] = [:]
    func index(_ id: String) -> Int? { rooms.firstIndex { $0.id == id } }

    func markRead(_ roomId: String) {
        guard let i = index(roomId) else { return }
        rooms[i].unread = 0
        syncBadge()
        if !demo, let last = rooms[i].messages.last(where: { $0.state != .sending && $0.state != .failed }) {
            live.send(["t": "da-xem", "roomId": roomId, "msgId": last.id])
        }
    }

    func typing(_ roomId: String) { if !demo { live.typing(roomId) } }

    func send(_ roomId: String, text: String, replyTo: String?, attachment: ChatAttachment?) {
        guard let i = index(roomId) else { return }
        let cid = UUID().uuidString
        var m = ChatMessage(id: "tam-" + cid, senderId: me.id, text: text, at: .now, replyTo: replyTo, attachment: attachment, state: .sending)
        m.clientId = cid
        rooms[i].messages.append(m)
        drafts[roomId] = nil
        deliver(roomId, m)
    }

    /// Chuyển tiếp tin tới nhiều phòng: gửi lại chữ + tệp (không kèm trích dẫn).
    func forward(_ msgs: [ChatMessage], to roomIds: [String]) {
        for r in roomIds {
            for m in msgs where !m.recalled {
                var a = m.attachment
                if a?.url != nil { a?.localData = nil }
                let keep = drafts[r]
                send(r, text: m.text, replyTo: nil, attachment: a)
                drafts[r] = keep
            }
        }
    }

    /// Gửi lại tin lỗi (chấm than đỏ): đưa xuống cuối, giữ nội dung.
    func retry(_ roomId: String, _ msgId: String) {
        guard let i = index(roomId), let j = rooms[i].messages.firstIndex(where: { $0.id == msgId }) else { return }
        var m = rooms[i].messages.remove(at: j)
        m.state = .sending; m.at = .now
        rooms[i].messages.append(m)
        deliver(roomId, m)
    }

    /// Xoá tin chưa gửi được (chỉ trên máy này).
    func discard(_ roomId: String, _ msgId: String) {
        guard let i = index(roomId) else { return }
        rooms[i].messages.removeAll { $0.id == msgId && $0.state == .failed }
    }

    private func deliver(_ roomId: String, _ m: ChatMessage) {
        let id = m.id, cid = m.clientId ?? UUID().uuidString, text = m.text, replyTo = m.replyTo, attachment = m.attachment
        if demo {
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(450))
                self.update(roomId, id) { $0.state = .sent }
                try? await Task.sleep(for: .seconds(2))
                self.update(roomId, id) { $0.state = .seen; $0.seenBy = max(1, (self.rooms.first { $0.id == roomId }?.memberIds.count ?? 2) - 1) }
            }
            return
        }
        Task { @MainActor in
            do {
                var body: [String: Any] = ["clientId": cid]
                if !text.isEmpty { body["text"] = text }
                if let replyTo { body["replyTo"] = replyTo }
                if let a = attachment, let d = a.localData {
                    let isImg = a.kind == .image
                    let thumb = isImg ? UIImage(data: d).map { ChatRoomView.shrink($0, side: 320) }?.jpegData(compressionQuality: 0.7) : nil
                    let up = try await self.live.upload(data: d, name: a.name, mime: isImg ? "image/jpeg" : "application/octet-stream", kind: isImg ? "anh" : "tep", thumb: thumb)
                    body["fileId"] = up.fileId
                } else if let fid = attachment?.url {
                    body["fileId"] = fid   // chuyển tiếp: dùng lại tệp đã có trên máy chủ
                }
                let saved: Wire.Message = try await self.live.call("POST", "/api/phong/\(roomId)/tin", body: body)
                self.absorbOwn(roomId, saved)
            } catch {
                self.update(roomId, id) { $0.state = .failed }
                self.problem = error.localizedDescription
            }
        }
    }

    /// Tin của mình máy chủ đã lưu: thay tin tạm (giữ ảnh trên máy để khỏi tải lại).
    private func absorbOwn(_ roomId: String, _ w: Wire.Message) {
        guard let i = index(roomId) else { return }
        var m = ChatMessage(wire: w)
        if let cid = w.clientId, !cid.isEmpty, let j = rooms[i].messages.firstIndex(where: { $0.clientId == cid }) {
            m.attachment?.localData = rooms[i].messages[j].attachment?.localData
            rooms[i].messages[j] = m
        } else if !rooms[i].messages.contains(where: { $0.id == m.id }) {
            rooms[i].messages.append(m)
        }
        recomputeSeen(roomId)
    }

    func update(_ roomId: String, _ msgId: String, _ change: (inout ChatMessage) -> Void) {
        guard let i = index(roomId), let j = rooms[i].messages.firstIndex(where: { $0.id == msgId }) else { return }
        change(&rooms[i].messages[j])
    }

    /// Dùng tin máy chủ trả về (cảm xúc, thu hồi).
    private func replace(_ w: Wire.Message) {
        guard let rid = w.roomId ?? rooms.first(where: { $0.messages.contains { $0.id == w.id } })?.id else { return }
        let pins = Set(rooms.first { $0.id == rid }?.pinnedMessages.map(\.id) ?? [])
        update(rid, w.id) { m in let local = m.attachment?.localData; m = ChatMessage(wire: w, pinnedIds: pins); m.attachment?.localData = local }
    }

    private func remote<T: Decodable>(_ method: String, _ path: String, _ body: [String: Any]? = nil, as: T.Type = T.self, then: @escaping (T) -> Void) {
        Task { @MainActor in
            do { then(try await self.live.call(method, path, body: body, as: T.self)) }
            catch { self.problem = error.localizedDescription }
        }
    }

    func toggleReaction(_ roomId: String, _ msgId: String, _ emoji: String) {
        let meId = me.id
        var mine = false
        update(roomId, msgId) { m in
            var who = m.reactions[emoji] ?? []
            if let k = who.firstIndex(of: meId) { who.remove(at: k) } else { who.append(meId); mine = true }
            m.reactions[emoji] = who.isEmpty ? nil : who
        }
        if !demo { remote("POST", "/api/tin/\(msgId)/cam-xuc", ["emoji": mine ? emoji : ""], as: Wire.Message.self) { self.replace($0) } }
    }

    /// Thu hồi: chỉ tin của mình, trong 24 giờ.
    func canRecall(_ m: ChatMessage) -> Bool { m.senderId == me.id && !m.recalled && m.state != .sending && Date.now.timeIntervalSince(m.at) < 86400 }
    func recall(_ roomId: String, _ msgId: String) {
        update(roomId, msgId) { $0.recalled = true; $0.text = ""; $0.attachment = nil; $0.reactions = [:]; $0.pinned = false }
        if !demo { remote("POST", "/api/tin/\(msgId)/thu-hoi", as: Wire.Message.self) { self.replace($0) } }
    }
    func togglePin(_ roomId: String, _ msgId: String) {
        var now = false
        update(roomId, msgId) { $0.pinned.toggle(); now = $0.pinned }
        if !demo { remote(now ? "POST" : "DELETE", "/api/tin/\(msgId)/ghim", as: Wire.Room.self) { self.absorbRoom($0) } }
    }
    func toggleMute(_ roomId: String) {
        guard let i = index(roomId) else { return }
        rooms[i].muted.toggle(); syncBadge()
        if !demo { remote("PATCH", "/api/phong/\(roomId)", ["muted": rooms[i].muted], as: Wire.Room.self) { self.absorbRoom($0) } }
    }
    func togglePinRoom(_ roomId: String) {
        guard let i = index(roomId) else { return }
        rooms[i].pinnedRoom.toggle()
        if !demo { remote("PATCH", "/api/phong/\(roomId)", ["pinned": rooms[i].pinnedRoom], as: Wire.Room.self) { self.absorbRoom($0) } }
    }

    /// Phòng máy chủ gửi về (đổi tên, thêm bớt người, ghim): giữ tin đã tải.
    func absorbRoom(_ w: Wire.Room) {
        var r = ChatRoom(wire: w, me: me.id)
        if let i = index(w.id) {
            let old = rooms[i]
            if old.loaded { r.messages = old.messages; r.loaded = true; r.more = old.more }
            let pins = Set(r.pinnedMessages.map(\.id))
            for k in r.messages.indices { r.messages[k].pinned = pins.contains(r.messages[k].id) }
            r.typing = old.typing
            rooms[i] = r
        } else { rooms.append(r) }
        recomputeSeen(w.id)
    }

    /// Phòng 1-1 với một người (có sẵn thì mở lại).
    func directRoom(with p: ChatPerson) async -> String? {
        if let r = rooms.first(where: { $0.kind == .direct && Set($0.memberIds) == Set([me.id, p.id]) }) { return r.id }
        if demo {
            let r = ChatRoom(id: "d-\(p.id)", kind: .direct, name: p.name, memberIds: [me.id, p.id])
            rooms.append(r)
            return r.id
        }
        do { let w: Wire.Room = try await live.call("POST", "/api/phong/rieng", body: ["uid": p.id]); absorbRoom(w); return w.id }
        catch { problem = error.localizedDescription; return nil }
    }
    func createGroup(name: String, members: [String]) async -> String? {
        if demo {
            let r = ChatRoom(id: "g-\(UUID().uuidString.prefix(8))", kind: .group, name: name, memberIds: [me.id] + members, adminIds: [me.id],
                             messages: [ChatMessage(id: UUID().uuidString, senderId: me.id, text: "\(me.name) đã tạo nhóm", at: .now, isBot: true)])
            rooms.append(r)
            return r.id
        }
        do { let w: Wire.Room = try await live.call("POST", "/api/phong/nhom", body: ["name": name, "uids": members]); absorbRoom(w); return w.id }
        catch { problem = error.localizedDescription; return nil }
    }
    func leave(_ roomId: String) {
        rooms.removeAll { $0.id == roomId }
        if !demo { remote("DELETE", "/api/phong/\(roomId)/thanh-vien/\(me.id)", as: AnyDecodable.self) { _ in } }
    }
    func addMembers(_ roomId: String, _ ids: [String]) {
        if let i = index(roomId) { rooms[i].memberIds += ids.filter { !rooms[i].memberIds.contains($0) } }
        if !demo { remote("POST", "/api/phong/\(roomId)/thanh-vien", ["uids": ids], as: Wire.Room.self) { self.absorbRoom($0) } }
    }
    func removeMember(_ roomId: String, _ id: String) {
        if let i = index(roomId) { rooms[i].memberIds.removeAll { $0 == id } }
        if !demo { remote("DELETE", "/api/phong/\(roomId)/thanh-vien/\(id)", as: Wire.Room.self) { self.absorbRoom($0) } }
    }
    func block(_ id: String) {
        blocked.insert(id)
        if !demo { remote("POST", "/api/chan/\(id)", as: Wire.Blocked.self) { self.blocked = Set($0.blocked) } }
    }
    func unblock(_ id: String) {
        blocked.remove(id)
        if !demo { remote("DELETE", "/api/chan/\(id)", as: Wire.Blocked.self) { self.blocked = Set($0.blocked) } }
    }

    /// Báo cáo tin xấu (Apple 1.2): gửi máy chủ để chủ hệ thống xử lý trên web.
    func report(roomId: String, messageId: String?, reason: String) async -> Bool {
        if demo { try? await Task.sleep(for: .milliseconds(300)); return true }
        let target = messageId ?? rooms.first { $0.id == roomId }?.messages.last { $0.senderId != me.id }?.id
        guard let target else { return false }
        do { _ = try await live.call("POST", "/api/bao-cao", body: ["msgId": target, "reason": reason], as: AnyDecodable.self); return true }
        catch { return false }
    }

    /// Tìm tin nhắn trong mọi phòng (đã tải trên máy; máy chủ: /api/tim).
    func search(_ q: String) -> [(room: ChatRoom, msg: ChatMessage)] {
        let k = q.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
        guard !k.isEmpty else { return [] }
        return rooms.flatMap { r in r.messages.filter { !$0.recalled && $0.text.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN")).contains(k) }.map { (r, $0) } }
    }

    func name(in room: ChatRoom?, _ id: String) -> String { room?.memberNames[id] ?? name(id) }

    /// "Đã xem N": số người khác đã xem tới tin cuối của mình (readUpTo so theo mã ULID).
    func recomputeSeen(_ roomId: String) {
        guard !demo, let i = index(roomId) else { return }
        let others = rooms[i].readUpTo.filter { $0.key != me.id }
        for k in rooms[i].messages.indices where rooms[i].messages[k].senderId == me.id && rooms[i].messages[k].state != .sending && rooms[i].messages[k].state != .failed {
            let id = rooms[i].messages[k].id
            let n = others.values.filter { $0 >= id }.count
            rooms[i].messages[k].seenBy = n
            rooms[i].messages[k].state = n > 0 ? .seen : .sent
        }
    }

    // MARK: Sự kiện WebSocket (mục 7)
    func handle(_ e: [String: Any]) {
        guard let t = e["t"] as? String else { return }
        func decode<T: Decodable>(_ key: String, _ type: T.Type) -> T? {
            guard let o = e[key], let d = try? JSONSerialization.data(withJSONObject: o) else { return nil }
            return try? JSONDecoder().decode(T.self, from: d)
        }
        switch t {
        case "xin-chao":
            connected = true
            Task { await refreshAll(); for r in rooms where r.loaded { await openRoom(r.id) } }
        case "mat-ket-noi":
            connected = false
        case "da-nhan":
            if let m = decode("message", Wire.Message.self), let rid = m.roomId { absorbOwn(rid, m) }
        case "tin":
            guard let w = decode("message", Wire.Message.self), let rid = w.roomId else { return }
            if w.from.uid == me.id { absorbOwn(rid, w); return }
            guard let i = index(rid) else { Task { await refreshAll() }; return }
            if !rooms[i].messages.contains(where: { $0.id == w.id }) { rooms[i].messages.append(ChatMessage(wire: w)) }
            rooms[i].typing.removeAll { $0 == w.from.uid }
            hiddenRooms.remove(rid)
            if visibleRoomId == rid { markRead(rid) } else { rooms[i].unread += 1 }
            syncBadge()
        case "tin-doi":
            if let w = decode("message", Wire.Message.self) { replace(w) }
        case "dang-soan":
            guard let rid = e["roomId"] as? String, let uid = e["uid"] as? String, uid != me.id, let i = index(rid) else { return }
            if !rooms[i].typing.contains(uid) { rooms[i].typing.append(uid) }
            let key = rid + "|" + uid
            typingClear[key]?.cancel()
            typingClear[key] = Task { @MainActor in
                try? await Task.sleep(for: .seconds(5))
                if !Task.isCancelled, let k = self.index(rid) { self.rooms[k].typing.removeAll { $0 == uid } }
            }
        case "da-xem":
            guard let rid = e["roomId"] as? String, let uid = e["uid"] as? String, let mid = e["msgId"] as? String, let i = index(rid) else { return }
            rooms[i].readUpTo[uid] = mid
            recomputeSeen(rid)
        case "phong":
            if let r = decode("room", Wire.Room.self) { absorbRoom(r) }
        case "roi-phong":
            if let rid = e["roomId"] as? String { rooms.removeAll { $0.id == rid } }
        case "loi":
            problem = e["error"] as? String
            if let cid = e["clientId"] as? String, !cid.isEmpty {
                for i in rooms.indices { if let j = rooms[i].messages.firstIndex(where: { $0.clientId == cid }) { rooms[i].messages[j].state = .failed } }
            }
        default: break
        }
    }

    /// Đăng xuất: bỏ token thông báo trên máy chủ chat rồi ngắt.
    func signOut() async {
        if !demo, let tok = PushCenter.shared.token { _ = try? await live.call("DELETE", "/api/thiet-bi/\(tok)", as: AnyDecodable.self) }
    }
    func reset() { live.reset(); rooms = []; people = []; blocked = []; loaded = false; demo = true; connected = false; problem = nil; openRoomId = nil; PushCenter.shared.setBadge(0) }
}

/// Nội quy nhắn tin: hiện một lần đầu mở (luật BVDLCN 91/2025, Apple 1.2).
enum ChatRules {
    static let key = "thp_chat_rules_v1"
    static var accepted: Bool {
        get { UserDefaults.standard.bool(forKey: key) }
        set { UserDefaults.standard.set(newValue, forKey: key) }
    }
}

/// Bộ dữ liệu ảo cho màn chat (tên ảo, không người thật).
enum DemoChat {
    static func make(me: ChatPerson) -> (people: [ChatPerson], rooms: [ChatRoom]) {
        let ppl = [
            ChatPerson(id: "p1", name: "Nguyễn Thu Lan", team: "Sale 1", title: "Sale"),
            ChatPerson(id: "p2", name: "Trần Văn Minh", team: "Sale 1", title: "Sale"),
            ChatPerson(id: "p3", name: "Lê Hoàng Hùng", team: "MKT", title: "Marketing"),
            ChatPerson(id: "p4", name: "Phạm Thị Hoa", team: "CSKH Hà Nội", title: "CSKH"),
            ChatPerson(id: "p5", name: "Đỗ Quang Nghĩa", team: "Ban giám đốc", title: "Giám đốc"),
            ChatPerson(id: "p6", name: "Vũ Ngọc Anh", team: "CSKH Hà Nội", title: "CSKH"),
            ChatPerson(id: "p7", name: "Bùi Đức Long", team: "MKT", title: "Marketing"),
        ]
        let t = Date.now
        func ago(_ m: Double) -> Date { t.addingTimeInterval(-m * 60) }
        func msg(_ id: String, _ who: String, _ text: String, _ m: Double, reply: String? = nil, bot: Bool = false, att: ChatAttachment? = nil, react: [String: [String]] = [:], state: ChatMessage.State = .sent, seen: Int = 0) -> ChatMessage {
            ChatMessage(id: id, senderId: who, text: text, at: ago(m), replyTo: reply, attachment: att, reactions: react, state: state, seenBy: seen, isBot: bot)
        }
        let rooms = [
            ChatRoom(id: "bot", kind: .bot, name: "Báo cáo sếp", memberIds: [me.id], messages: [
                msg("b1", "bot", "Bot báo cáo 12h: Đơn New 46 · TL chốt 41% (số ảo)", 300, bot: true),
                msg("b2", "bot", "Bot báo cáo 17h: Đơn New 88 · TL chốt 43% (số ảo)", 20, bot: true),
            ], unread: 2),
            ChatRoom(id: "g-sale1", kind: .group, name: "Team Sale 1", memberIds: [me.id, "p1", "p2", "p5"], adminIds: [me.id], messages: [
                msg("s1", "p1", "Em chốt thêm 3 đơn rồi ạ", 50),
                msg("s2", me.id, "Tốt lắm, chiều cố lên 👍", 49, reply: "s1", state: .seen, seen: 3),
                msg("s3", "p2", "Ảnh đơn hàng", 45, att: ChatAttachment(kind: .image, name: "don-hang.jpg", bytes: 182_000), react: ["❤️": ["p1", "p5", me.id]]),
                msg("s4", me.id, "Bảng giá tháng 12", 40, att: ChatAttachment(kind: .file, name: "Bang-gia-T12.xlsx", bytes: 48_000), state: .sent),
                msg("s5", "p1", "Dạ em nhận rồi ạ", 6),
            ], unread: 1, typing: ["p2"]),
            ChatRoom(id: "d-p5", kind: .direct, name: "Đỗ Quang Nghĩa", memberIds: [me.id, "p5"], messages: [
                msg("n1", "p5", "Gửi anh file tổng hợp tuần nhé", 130),
                msg("n2", me.id, "Dạ em gửi file rồi anh", 120, state: .seen, seen: 1),
            ]),
            ChatRoom(id: "g-cskh", kind: .group, name: "CSKH Hà Nội", memberIds: [me.id, "p4", "p6"], messages: [
                msg("c1", "p4", "Chiều nay ai trực khách cũ ạ?", 200),
                msg("c2", "p6", "Em trực ạ", 190),
            ], muted: true),
            ChatRoom(id: "g-mkt", kind: .group, name: "Team MKT", memberIds: [me.id, "p3", "p7"], messages: [
                msg("m1", "p3", "Mẫu quảng cáo mới", 1500, att: ChatAttachment(kind: .image, name: "mau-qc.png", bytes: 240_000)),
            ]),
        ]
        return (ppl, rooms)
    }
}

extension Fmt {
    /// "48 KB", "1,2 MB" cho file đính kèm.
    static func bytes(_ n: Int) -> String {
        if n < 1024 * 1024 { return "\(int(Double(n) / 1024)) KB" }
        return dec1(Double(n) / 1024 / 1024) + " MB"
    }
    static func dec1(_ n: Double) -> String { let r = (n * 10).rounded() / 10; let i = Int(r); let d = Int(((r - Double(i)) * 10).rounded()); return "\(i),\(d)" }
    /// Giờ cho danh sách chat: hôm nay "16:40", hôm qua "Hôm qua", cũ hơn "05/12".
    /// Thanh ngăn ngày trong phòng chat: "Hôm nay", "Hôm qua", "Thứ Năm, 10/12".
    static func chatDay(_ d: Date) -> String {
        let day = VNDate.string(d)
        if day == VNDate.string(.now) { return "Hôm nay" }
        if day == VNDate.string(VNDate.add(-1)) { return "Hôm qua" }
        return weekday(d)
    }
    static func chatTime(_ d: Date) -> String {
        let today = VNDate.string(.now), day = VNDate.string(d)
        if day == today { return hm(d) }
        if day == VNDate.string(VNDate.add(-1)) { return "Hôm qua" }
        return dm(day)
    }
}
