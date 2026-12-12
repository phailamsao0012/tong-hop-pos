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

    func load(me m: API.Me?) async {
        if let m { me = ChatPerson(id: m.userId.isEmpty ? "me" : m.userId, name: m.displayName.isEmpty ? "Bạn" : m.displayName, team: m.team ?? "") }
        guard !loaded else { return }
        // TODO(đợt 1, khi Tổ web tổng đẩy hợp đồng): gọi /api/chat/rooms; 404 thì giữ dữ liệu ảo.
        let d = DemoChat.make(me: me)
        people = d.people; rooms = d.rooms; demo = true; loaded = true
        PushCenter.shared.setBadge(unreadTotal)
    }

    func index(_ id: String) -> Int? { rooms.firstIndex { $0.id == id } }

    func markRead(_ roomId: String) {
        guard let i = index(roomId) else { return }
        rooms[i].unread = 0
        PushCenter.shared.setBadge(unreadTotal)
    }

    func send(_ roomId: String, text: String, replyTo: String?, attachment: ChatAttachment?) {
        guard let i = index(roomId) else { return }
        let m = ChatMessage(id: UUID().uuidString, senderId: me.id, text: text, at: .now, replyTo: replyTo, attachment: attachment, state: .sending)
        rooms[i].messages.append(m)
        let id = m.id
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(450))
            self.update(roomId, id) { $0.state = .sent }
            if self.demo {
                try? await Task.sleep(for: .seconds(2))
                self.update(roomId, id) { $0.state = .seen; $0.seenBy = max(1, (self.rooms.first { $0.id == roomId }?.memberIds.count ?? 2) - 1) }
            }
        }
    }

    func update(_ roomId: String, _ msgId: String, _ change: (inout ChatMessage) -> Void) {
        guard let i = index(roomId), let j = rooms[i].messages.firstIndex(where: { $0.id == msgId }) else { return }
        change(&rooms[i].messages[j])
    }

    func toggleReaction(_ roomId: String, _ msgId: String, _ emoji: String) {
        let meId = me.id
        update(roomId, msgId) { m in
            var who = m.reactions[emoji] ?? []
            if let k = who.firstIndex(of: meId) { who.remove(at: k) } else { who.append(meId) }
            m.reactions[emoji] = who.isEmpty ? nil : who
        }
    }

    /// Thu hồi: chỉ tin của mình, trong 24 giờ.
    func canRecall(_ m: ChatMessage) -> Bool { m.senderId == me.id && !m.recalled && Date.now.timeIntervalSince(m.at) < 86400 }
    func recall(_ roomId: String, _ msgId: String) { update(roomId, msgId) { $0.recalled = true; $0.text = ""; $0.attachment = nil; $0.reactions = [:]; $0.pinned = false } }
    func togglePin(_ roomId: String, _ msgId: String) { update(roomId, msgId) { $0.pinned.toggle() } }
    func toggleMute(_ roomId: String) { if let i = index(roomId) { rooms[i].muted.toggle(); PushCenter.shared.setBadge(unreadTotal) } }
    func togglePinRoom(_ roomId: String) { if let i = index(roomId) { rooms[i].pinnedRoom.toggle() } }

    /// Phòng 1-1 với một người (có sẵn thì mở lại).
    func directRoom(with p: ChatPerson) -> String {
        if let r = rooms.first(where: { $0.kind == .direct && Set($0.memberIds) == Set([me.id, p.id]) }) { return r.id }
        let r = ChatRoom(id: "d-\(p.id)", kind: .direct, name: p.name, memberIds: [me.id, p.id])
        rooms.append(r)
        return r.id
    }
    func createGroup(name: String, members: [String]) -> String {
        let r = ChatRoom(id: "g-\(UUID().uuidString.prefix(8))", kind: .group, name: name, memberIds: [me.id] + members, adminIds: [me.id],
                         messages: [ChatMessage(id: UUID().uuidString, senderId: me.id, text: "\(me.name) đã tạo nhóm", at: .now, isBot: true)])
        rooms.append(r)
        return r.id
    }
    func leave(_ roomId: String) { rooms.removeAll { $0.id == roomId } }
    func addMembers(_ roomId: String, _ ids: [String]) { if let i = index(roomId) { rooms[i].memberIds += ids.filter { !rooms[i].memberIds.contains($0) } } }
    func removeMember(_ roomId: String, _ id: String) { if let i = index(roomId) { rooms[i].memberIds.removeAll { $0 == id } } }
    func block(_ id: String) { blocked.insert(id) }
    func unblock(_ id: String) { blocked.remove(id) }

    /// Báo cáo tin xấu (Apple 1.2): gửi máy chủ để chủ hệ thống xử lý trên web.
    func report(roomId: String, messageId: String?, reason: String) async -> Bool {
        // TODO(đợt 1): POST /api/chat/report khi máy chủ có.
        try? await Task.sleep(for: .milliseconds(300))
        return true
    }

    /// Tìm tin nhắn trong mọi phòng (chữ thường, bỏ dấu).
    func search(_ q: String) -> [(room: ChatRoom, msg: ChatMessage)] {
        let k = q.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
        guard !k.isEmpty else { return [] }
        return rooms.flatMap { r in r.messages.filter { !$0.recalled && $0.text.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN")).contains(k) }.map { (r, $0) } }
    }

    func reset() { rooms = []; people = []; loaded = false; openRoomId = nil; PushCenter.shared.setBadge(0) }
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
    static func chatTime(_ d: Date) -> String {
        let today = VNDate.string(.now), day = VNDate.string(d)
        if day == today { return hm(d) }
        if day == VNDate.string(VNDate.add(-1)) { return "Hôm qua" }
        return dm(day)
    }
}
