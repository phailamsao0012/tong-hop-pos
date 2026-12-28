import SwiftUI
import UIKit
import AVFoundation

// MARK: - Giao Diện & Hệ Màu Chuẩn Zalo iOS (Chuyển Đổi Sang Sắc Xanh Lục Bảo MEGATECH)

enum ZaloTheme {
    /// Bản 23 (D4): tin của mình nền xanh đậm, chữ trắng (nội dung bong bóng đọc theo nền tối).
    static func myBubbleFill(_ scheme: ColorScheme) -> Color {
        // Cùng một màu xanh đậm ở cả hai chế độ để chữ trắng luôn đủ tương phản.
        Color(hex: 0x186932)
    }

    static func myBubbleStroke(_ scheme: ColorScheme) -> Color {
        .clear
    }

    /// Bong bóng tin người khác gửi đến: trắng tinh viền mảnh trên nền canvas xám-lam dịu như Zalo.
    static func peerBubbleFill(_ scheme: ColorScheme) -> Color {
        Palette.mtSurfaceCard
    }

    static func peerBubbleStroke(_ scheme: ColorScheme) -> Color {
        Palette.mtCardBorder
    }

    /// Nền viên thời gian cụm tin & nhãn Đã gửi / Đã xem màu xám-lam chuẩn Zalo.
    static func statusPillFill(_ scheme: ColorScheme) -> Color {
        // Bản 23 (D4): viên ngày giờ nền nhạt, chữ xám đậm như mau/phong.
        Palette.dynamic(0xE0E9E2, 0xFFFFFF, lightAlpha: 0.95, darkAlpha: 0.12)
    }

    static let statusPillInk = Palette.dynamic(0x3F5247, 0xD3DED7)

    /// Nền dòng hội thoại đã ghim trên danh sách tin nhắn.
    static func pinnedRowFill(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x12211C) : Color(hex: 0xF0F7F4)
    }

    /// Màu tên thành viên trong nhóm (mỗi người một màu riêng dễ phân biệt như Zalo Group).
    /// Bản 23: cặp sáng / tối cùng thứ tự cũ (không ai bị đổi màu), đủ tương phản 4,5 ở cả hai chế độ.
    private static let memberHexes: [(UInt32, UInt32)] = [
        (0x0F766E, 0x5EEAD4), (0x1D4ED8, 0x93C5FD), (0xB45309, 0xFCD34D), (0xBE185D, 0xF9A8D4),
        (0x6D28D9, 0xC4B5FD), (0x047857, 0x6EE7B7), (0xB91C1C, 0xFCA5A5), (0x0369A1, 0x7DD3FC)
    ]
    static func senderColor(for id: String) -> Color {
        let hash = abs(id.unicodeScalars.reduce(0) { ($0 &* 31) &+ Int($1.value) })
        let p = memberHexes[hash % memberHexes.count]
        return Palette.dynamic(p.0, p.1)
    }

    /// Bảng màu nền Avatar tròn đa sắc theo tên (như danh bạ Zalo).
    private static let avatarPairs: [(UInt32, UInt32)] = [
        (0x0E7490, 0xECFEFF), (0x047857, 0xECFDF5), (0x1D4ED8, 0xEFF6FF),
        (0xB45309, 0xFFFBEB), (0xBE185D, 0xFDF2F8), (0x6D28D9, 0xF5F3FF),
        (0x0F766E, 0xF0FDFA), (0xC2410C, 0xFFF7ED)
    ]
    static func avatarColors(for seed: String) -> (bg: Color, fg: Color) {
        let hash = abs(seed.unicodeScalars.reduce(0) { ($0 &* 33) &+ Int($1.value) })
        let p = avatarPairs[hash % avatarPairs.count]
        // Chế độ tối: chữ trong ảnh đại diện dùng tám màu tối của tên người.
        let toi = memberHexes[hash % memberHexes.count].1
        return (Palette.dynamic(p.0, toi), Color(hex: p.1))
    }
}

// MARK: - Phân Loại Hội Thoại & Hình Nền Phòng Chat Kiểu Zalo

enum ChatFolder: String, CaseIterable, Codable {
    case priority = "Ưu tiên"
    case other = "Khác"
}

enum ChatTag: String, CaseIterable, Codable, Identifiable {
    case work, urgent, report, customer, follow
    var id: String { rawValue }
    var title: String {
        switch self {
        case .work: return "Công việc"
        case .urgent: return "Khẩn cấp"
        case .report: return "Báo cáo"
        case .customer: return "Khách hàng"
        case .follow: return "Theo dõi"
        }
    }
    var color: Color {
        switch self {
        case .work: return Color(hex: 0x059669)
        case .urgent: return Color(hex: 0xE11D48)
        case .report: return Color(hex: 0x0284C7)
        case .customer: return Color(hex: 0xD97706)
        case .follow: return Color(hex: 0x7C3AED)
        }
    }
}

enum ChatWallpaper: String, CaseIterable, Codable, Identifiable {
    case defaultMint, skyMist, warmSand, forestGlow, lavenderFog, pureSlate
    var id: String { rawValue }
    var title: String {
        switch self {
        case .defaultMint: return "Ngọc MEGATECH"
        case .skyMist: return "Sương lam Zalo"
        case .warmSand: return "Cát ấm dịu mắt"
        case .forestGlow: return "Rừng trúc sớm"
        case .lavenderFog: return "Mây tím nhạt"
        case .pureSlate: return "Xám tối giản"
        }
    }
    func color(_ scheme: ColorScheme) -> Color {
        switch (self, scheme == .dark) {
        case (.defaultMint, false): return Color(hex: 0xEDF4EA) // Bản 23 (D4): nền phòng #edf4ea
        case (.defaultMint, true):  return Color(hex: 0x0D1216)
        case (.skyMist, false):     return Color(hex: 0xE2E8F0)
        case (.skyMist, true):      return Color(hex: 0x0C121A)
        case (.warmSand, false):    return Color(hex: 0xECE8DF)
        case (.warmSand, true):     return Color(hex: 0x15130E)
        case (.forestGlow, false):  return Color(hex: 0xD7EBE0)
        case (.forestGlow, true):   return Color(hex: 0x091913)
        case (.lavenderFog, false): return Color(hex: 0xE7E4F0)
        case (.lavenderFog, true):  return Color(hex: 0x120F1A)
        case (.pureSlate, false):   return Color(hex: 0xE5E7EB)
        case (.pureSlate, true):    return Color(hex: 0x101214)
        }
    }
}

// MARK: - Thẻ Tin Nhắn Tương Tác Giàu Nội Dung (Sticker · Nhắc Hẹn · Bình Chọn · Danh Thiếp · Báo Cáo POS)

enum ChatRichCard: Equatable {
    case sticker(emoji: String, label: String)
    case reminder(title: String, whenText: String, note: String)
    case poll(id: String, question: String, options: [String])
    case contactCard(personId: String, name: String, role: String, team: String)
    case posSnapshot(title: String, revenue: String, orders: String, delta: String)

    static func encodeSticker(emoji: String, label: String) -> String {
        "[STICKER] \(emoji) | \(label)"
    }
    static func encodeReminder(title: String, whenText: String, note: String) -> String {
        "[NHẮC HẸN] \(title) | \(whenText) | \(note)"
    }
    static func encodePoll(id: String, question: String, options: [String]) -> String {
        "[BÌNH CHỌN:\(id)] \(question) | \(options.joined(separator: " || "))"
    }
    static func encodeContact(person: ChatPerson) -> String {
        "[DANH THIẾP] \(person.id) | \(person.name) | \(person.title ?? "Nhân sự") | \(person.team)"
    }
    static func encodePosSnapshot(title: String, revenue: String, orders: String, delta: String) -> String {
        "[BÁO CÁO POS] \(title) | \(revenue) | \(orders) | \(delta)"
    }

    static func parse(_ raw: String) -> ChatRichCard? {
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.hasPrefix("[STICKER]") {
            let body = String(s.dropFirst("[STICKER]".count)).trimmingCharacters(in: .whitespaces)
            let parts = body.split(separator: "|", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
            guard let first = parts.first, !first.isEmpty else { return nil }
            return .sticker(emoji: first, label: parts.count > 1 ? parts[1] : "")
        }
        if s.hasPrefix("[NHẮC HẸN]") {
            let body = String(s.dropFirst("[NHẮC HẸN]".count)).trimmingCharacters(in: .whitespaces)
            let parts = body.split(separator: "|", maxSplits: 2).map { $0.trimmingCharacters(in: .whitespaces) }
            guard !parts.isEmpty else { return nil }
            return .reminder(title: parts[0], whenText: parts.count > 1 ? parts[1] : "Hôm nay", note: parts.count > 2 ? parts[2] : "")
        }
        if s.hasPrefix("[BÌNH CHỌN:") {
            guard let closeIdx = s.firstIndex(of: "]") else { return nil }
            let idStart = s.index(s.startIndex, offsetBy: "[BÌNH CHỌN:".count)
            let pollId = String(s[idStart..<closeIdx])
            let rest = String(s[s.index(after: closeIdx)...]).trimmingCharacters(in: .whitespaces)
            let parts = rest.split(separator: "|", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
            guard parts.count == 2 else { return nil }
            let opts = parts[1].components(separatedBy: "||").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
            guard opts.count >= 2 else { return nil }
            return .poll(id: pollId, question: parts[0], options: opts)
        }
        if s.hasPrefix("[DANH THIẾP]") {
            let body = String(s.dropFirst("[DANH THIẾP]".count)).trimmingCharacters(in: .whitespaces)
            let parts = body.split(separator: "|", maxSplits: 3).map { $0.trimmingCharacters(in: .whitespaces) }
            guard parts.count >= 2 else { return nil }
            return .contactCard(personId: parts[0], name: parts[1], role: parts.count > 2 ? parts[2] : "Nhân sự", team: parts.count > 3 ? parts[3] : "")
        }
        if s.hasPrefix("[BÁO CÁO POS]") {
            let body = String(s.dropFirst("[BÁO CÁO POS]".count)).trimmingCharacters(in: .whitespaces)
            let parts = body.split(separator: "|", maxSplits: 3).map { $0.trimmingCharacters(in: .whitespaces) }
            guard parts.count >= 3 else { return nil }
            return .posSnapshot(title: parts[0], revenue: parts[1], orders: parts[2], delta: parts.count > 3 ? parts[3] : "")
        }
        return nil
    }

    var previewText: String {
        switch self {
        case .sticker(let e, let l): return "[Nhãn dán] \(e) \(l)"
        case .reminder(let t, _, _): return "[Nhắc hẹn] \(t)"
        case .poll(_, let q, _): return "[Bình chọn] \(q)"
        case .contactCard(_, let n, _, _): return "[Danh thiếp] \(n)"
        case .posSnapshot(let t, let rev, _, _): return "[Báo cáo] \(t): \(rev)"
        }
    }
}

// MARK: - Bộ Ghi Âm & Phát Tin Nhắn Thoại Sóng Âm Kiểu Zalo ("Nhấn Giữ Để Nói")

enum ChatVoiceMeta {
    static func parseSeconds(from filename: String) -> Int? {
        let lower = filename.lowercased()
        guard let range = lower.range(of: #"(\d+)s\.(m4a|aac|wav|caf)"#, options: .regularExpression) else { return nil }
        let digits = lower[range].prefix { $0.isNumber }
        return Int(digits)
    }

    static func formatDuration(_ sec: Int) -> String {
        let s = max(1, sec)
        return String(format: "%d:%02d", s / 60, s % 60)
    }
}

@MainActor @Observable final class ChatVoiceEngine: NSObject, AVAudioPlayerDelegate {
    static let shared = ChatVoiceEngine()

    var isRecording = false
    var isLockedHandsFree = false
    var elapsedSeconds = 0
    var liveLevels: [CGFloat] = Array(repeating: 0.22, count: 24)

    var playingMsgId: String?
    var playProgress: Double = 0

    private var recorder: AVAudioRecorder?
    private var recordingURL: URL?
    private var meterTask: Task<Void, Never>?

    private var player: AVAudioPlayer?
    private var playTimerTask: Task<Void, Never>?

    func startRecording() {
        stopPlayback()
        isRecording = true
        isLockedHandsFree = false
        elapsedSeconds = 0
        liveLevels = Array(repeating: 0.2, count: 24)

        let url = FileManager.default.temporaryDirectory.appendingPathComponent("voice-\(UUID().uuidString).m4a")
        recordingURL = url

        Task { @MainActor in
            let session = AVAudioSession.sharedInstance()
            var granted = false
            if #available(iOS 17.0, *) {
                granted = await AVAudioApplication.requestRecordPermission()
            } else {
                granted = true
            }
            guard self.isRecording else { return }
            if granted {
                try? session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothHFP])
                try? session.setActive(true)
                let settings: [String: Any] = [
                    AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
                    AVSampleRateKey: 16000,
                    AVNumberOfChannelsKey: 1,
                    AVEncoderAudioQualityKey: AVAudioQuality.medium.rawValue
                ]
                if let rec = try? AVAudioRecorder(url: url, settings: settings) {
                    rec.isMeteringEnabled = true
                    rec.record()
                    self.recorder = rec
                }
            }
            self.startMeterLoop()
        }
    }

    private func startMeterLoop() {
        meterTask?.cancel()
        meterTask = Task { @MainActor in
            var ticks = 0
            while !Task.isCancelled && self.isRecording {
                try? await Task.sleep(for: .milliseconds(100))
                guard self.isRecording else { break }
                ticks += 1
                if ticks % 10 == 0 { self.elapsedSeconds += 1 }
                let level: CGFloat
                if let rec = self.recorder, rec.isRecording {
                    rec.updateMeters()
                    let db = rec.averagePower(forChannel: 0) // -60 ... 0
                    let norm = max(0.15, min(1.0, CGFloat((db + 52) / 46)))
                    level = norm
                } else {
                    // Máy ảo không có mic vật lý: tạo sóng âm phản hồi tự nhiên để trải nghiệm mượt
                    let wave = 0.35 + 0.45 * abs(sin(Double(ticks) * 0.45))
                    level = CGFloat(min(0.95, max(0.18, wave)))
                }
                self.liveLevels.removeFirst()
                self.liveLevels.append(level)
            }
        }
    }

    func cancelRecording() {
        meterTask?.cancel(); meterTask = nil
        recorder?.stop(); recorder = nil
        if let u = recordingURL { try? FileManager.default.removeItem(at: u) }
        recordingURL = nil
        isRecording = false
        isLockedHandsFree = false
        elapsedSeconds = 0
    }

    func finishRecording() -> ChatAttachment? {
        guard isRecording else { return nil }
        let dur = max(1, elapsedSeconds)
        meterTask?.cancel(); meterTask = nil
        recorder?.stop(); recorder = nil
        isRecording = false
        isLockedHandsFree = false
        elapsedSeconds = 0

        let data: Data
        if let u = recordingURL, let raw = try? Data(contentsOf: u), !raw.isEmpty {
            data = raw
            try? FileManager.default.removeItem(at: u)
        } else {
            data = Data("DEMO_VOICE_\(dur)S".utf8)
        }
        recordingURL = nil
        return ChatAttachment(
            kind: .voice,
            name: "tin-nhan-thoai-\(dur)s.m4a",
            bytes: max(2048, data.count),
            localData: data,
            url: nil,
            durationSec: dur
        )
    }

    func togglePlay(message: ChatMessage) async {
        if playingMsgId == message.id {
            stopPlayback()
            return
        }
        stopPlayback()
        guard let att = message.attachment else { return }
        let dur = Double(max(1, att.durationSec ?? ChatVoiceMeta.parseSeconds(from: att.name) ?? 6))

        var audioData = att.localData
        if audioData == nil, let fid = att.url {
            audioData = await ChatStore.shared.live.fetchFile(fid, small: false)
        }

        playingMsgId = message.id
        playProgress = 0

        if let d = audioData, d.count > 64, let p = try? AVAudioPlayer(data: d) {
            try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
            try? AVAudioSession.sharedInstance().setActive(true)
            p.delegate = self
            p.play()
            player = p
            let total = max(0.5, p.duration)
            playTimerTask = Task { @MainActor in
                while !Task.isCancelled, let pl = self.player, pl.isPlaying {
                    self.playProgress = min(1.0, max(0, pl.currentTime / total))
                    try? await Task.sleep(for: .milliseconds(60))
                }
            }
        } else {
            // Phát sóng âm mô phỏng mượt cho dữ liệu mẫu DemoChat
            playTimerTask = Task { @MainActor in
                let steps = max(10, Int(dur * 15))
                for step in 1...steps {
                    if Task.isCancelled || self.playingMsgId != message.id { return }
                    self.playProgress = Double(step) / Double(steps)
                    try? await Task.sleep(for: .milliseconds(66))
                }
                if self.playingMsgId == message.id {
                    self.playingMsgId = nil
                    self.playProgress = 0
                }
            }
        }
    }

    func stopPlayback() {
        playTimerTask?.cancel(); playTimerTask = nil
        player?.stop(); player = nil
        playingMsgId = nil
        playProgress = 0
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in
            self.playingMsgId = nil
            self.playProgress = 0
            self.player = nil
        }
    }
}

// MARK: - Mô Hình Dữ Liệu Cốt Lõi Của Phân Hệ Chat

enum ChatKind: String, Codable { case direct, group, bot }

struct ChatPerson: Identifiable, Hashable, Codable {
    let id: String
    var name: String
    var team: String
    var title: String?
    var online: Bool? = nil
    var lastSeenAt: String? = nil
    var initials: String {
        let base = name.components(separatedBy: "(").first ?? name
        let parts = base
            .split(separator: " ")
            .map { String($0.filter(\.isLetter)) }
            .filter { !$0.isEmpty }
        if parts.count >= 2 {
            return (String(parts[parts.count - 2].prefix(1)) + String(parts.last!.prefix(1))).uppercased()
        }
        let fallback = String(name.filter(\.isLetter).prefix(2))
        return (parts.first.map { String($0.prefix(2)) } ?? (fallback.isEmpty ? "NV" : fallback)).uppercased()
    }
}

struct ChatAttachment: Hashable, Codable {
    enum Kind: String, Codable { case image, file, voice }
    var kind: Kind
    var name: String
    var bytes: Int
    /// Ảnh / ghi âm trên máy (chỉ giữ trong bộ nhớ lúc chờ gửi). Tệp từ máy chủ đọc qua url.
    var localData: Data?
    var url: String?
    var durationSec: Int? = nil
    var width: Int? = nil
    var height: Int? = nil
}

struct ChatCustomerCardPayload: Hashable, Codable {
    var ref: String
    var posId: String
    var posName: String?
    var name: String
    var maskedPhone: String
    var summary: String?
}

struct ChatOrderCardPayload: Hashable, Codable {
    var id: String?
    var orderId: String
    var posId: String
    var posName: String?
    var statusName: String?
}

/// Thẻ Khách (Z15) và Thẻ Đơn (E2.1) gửi qua máy chủ chat với kind = "khach" | "don", không bao giờ mang SĐT đầy đủ.
enum ChatAttachedCard: Hashable, Codable {
    case khach(ChatCustomerCardPayload)
    case don(ChatOrderCardPayload)
    case zbs(ZbsCardData)

    var wireKind: String {
        switch self {
        case .khach: return "khach"
        case .don: return "don"
        case .zbs: return "zbs"
        }
    }

    var wirePayload: [String: String] {
        switch self {
        case .khach(let p):
            var out: [String: String] = [
                "ref": p.ref,
                "posId": p.posId,
                "name": p.name,
                "maskedPhone": Fmt.maskedPhone(p.maskedPhone)
            ]
            if let posName = p.posName, !posName.isEmpty { out["posName"] = posName }
            if let summary = p.summary, !summary.isEmpty { out["summary"] = summary }
            return out
        case .don(let p):
            var out: [String: String] = [
                "orderId": p.orderId,
                "posId": p.posId
            ]
            if let id = p.id, !id.isEmpty { out["id"] = id }
            if let posName = p.posName, !posName.isEmpty { out["posName"] = posName }
            if let statusName = p.statusName, !statusName.isEmpty { out["statusName"] = statusName }
            return out
        case .zbs(let z):
            return ["senderTag": z.senderTag, "title": z.title]
        }
    }

    var previewText: String {
        switch self {
        case .khach(let p): return "[Khách] \(p.name) · \(Fmt.maskedPhone(p.maskedPhone))"
        case .don(let p): return "[Đơn] #\(p.orderId)\(p.statusName.map { " · \($0)" } ?? "")"
        // Bản 23 (D4): bỏ chữ "[Thông báo]"; thẻ báo cáo ghi số chính.
        case .zbs(let z):
            if let bc = z.baoCao { return bc.xemTruoc(anSo: UserDefaults.standard.bool(forKey: "thp_hide_money")) }
            return z.title
        }
    }

    var searchTokens: String {
        switch self {
        case .khach(let p): return "khach the khach \(p.name) \(p.maskedPhone) \(p.posName ?? p.posId) \(p.summary ?? "")"
        case .don(let p): return "don the don #\(p.orderId) \(p.orderId) \(p.posName ?? p.posId) \(p.statusName ?? "")"
        case .zbs(let z): return "thong bao zbs \(z.senderTag) \(z.title) \(z.intro)"
        }
    }
}

struct ChatMessage: Identifiable, Hashable {
    enum State: String { case sending, sent, seen, failed }
    let id: String
    var senderId: String
    var text: String
    var at: Date
    var replyTo: String?
    var attachment: ChatAttachment?
    var card: ChatAttachedCard? = nil
    var reactions: [String: [String]] = [:]   // emoji → người thả
    var recalled = false
    var pinned = false
    var state: State = .sent
    var seenBy = 0
    var isBot = false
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
    var teamRoom = false
    var readUpTo: [String: String] = [:]
    var pinnedMessages: [ChatMessage] = []
    var memberNames: [String: String] = [:]
    var peerOnline: Bool? = nil
    var peerLastSeenAt: String? = nil
    var memberOnline: [String: Bool] = [:]
    var memberLastSeenAt: [String: String] = [:]
    var loaded = false
    var more = false
    /// Build 21 (C1): mã bot báo cáo của phòng (nil = phòng thường).
    var bot: String? = nil
    /// Bản 23 (C): mã hình, mã màu của bot trên web.
    var botIcon: String? = nil
    var botMau: String? = nil
    var lastAt: Date { messages.last?.at ?? .distantPast }
    var initials: String {
        let w = name.split(separator: " ")
        return w.count >= 2 ? (String(w[0].prefix(1)) + String(w[1].prefix(1))).uppercased() : String(name.prefix(2)).uppercased()
    }
}

/// Kho chat dùng chung cho cả app: danh sách phòng, phân loại Ưu tiên/Khác, thẻ màu, hình nền, bình chọn, danh bạ, số chưa đọc.
@MainActor @Observable final class ChatStore {
    static let shared = ChatStore()
    var me: ChatPerson = ChatPerson(id: "me", name: "Bạn", team: "")
    var people: [ChatPerson] = []
    var rooms: [ChatRoom] = []
    var blocked: Set<String> = []
    var demo = true
    var loaded = false
    var openRoomId: String?
    var visibleRoomId: String?

    var unreadTotal: Int { rooms.filter { !$0.muted }.reduce(0) { $0 + $1.unread } }

    func person(_ id: String) -> ChatPerson? { id == me.id ? me : people.first { $0.id == id } }
    func name(_ id: String) -> String {
        if id == "bot" || id == "he-thong" { return "MEGATECH Hệ thống" }
        if id == me.id || id == "me" { return Fmt.cleanPerson(me.name).name }
        return person(id).map { Fmt.cleanPerson($0.name).name } ?? "Đồng nghiệp"
    }

    /// G2 (Lần 8 — 18/12/2026): Trạng thái truy cập thật của một đồng nghiệp (ưu tiên dữ liệu phòng, sau đó danh bạ).
    /// Khi máy chủ chưa gửi `online` / `lastSeenAt` (hoặc người đó đang bị chặn) thì trả `nil` — tuyệt đối không hiện chữ hay chấm xanh giả.
    func personPresence(_ uid: String, in room: ChatRoom? = nil, now: Date = .now) -> (isOnline: Bool, text: String)? {
        guard !uid.isEmpty, !blocked.contains(uid), !ChatRoom.systemIds.contains(uid) else { return nil }
        let p = person(uid)
        let isDirectPeer = (room?.kind == .direct && uid != me.id)
        let online = room?.memberOnline[uid] ?? (isDirectPeer ? room?.peerOnline : nil) ?? p?.online
        let lastSeen = room?.memberLastSeenAt[uid] ?? (isDirectPeer ? room?.peerLastSeenAt : nil) ?? p?.lastSeenAt
        return Fmt.chatPresence(online: online, lastSeenAt: lastSeen, now: now)
    }

    func peerPresence(in room: ChatRoom, now: Date = .now) -> (isOnline: Bool, text: String)? {
        guard room.kind == .direct else { return nil }
        if let peerId = room.memberIds.first(where: { $0 != me.id }) {
            return personPresence(peerId, in: room, now: now)
        }
        return Fmt.chatPresence(online: room.peerOnline, lastSeenAt: room.peerLastSeenAt, now: now)
    }

    func isPersonOnline(_ uid: String, in room: ChatRoom? = nil) -> Bool {
        personPresence(uid, in: room)?.isOnline == true
    }

    let live = ChatLive()
    var problem: String?
    var connected = false
    private var typingClear: [String: Task<Void, Never>] = [:]
    @ObservationIgnored private var loadingNow = false
    @ObservationIgnored private var rulesVersion = "2026-12-12"

    // MARK: Tuỳ chọn tổ chức kiểu Zalo (Ưu tiên / Khác, Thẻ phân loại màu, Hình nền từng phòng, Bình chọn)

    /// Danh sách phòng được xếp vào tab "Khác" (mặc định mọi phòng ở "Ưu tiên").
    var otherRooms: Set<String> = Set(UserDefaults.standard.stringArray(forKey: "thp_chat_other_rooms_v1") ?? []) {
        didSet { UserDefaults.standard.set(Array(otherRooms), forKey: "thp_chat_other_rooms_v1") }
    }

    func folder(for roomId: String) -> ChatFolder {
        otherRooms.contains(roomId) ? .other : .priority
    }

    func setFolder(_ folder: ChatFolder, for roomId: String) {
        if folder == .other { otherRooms.insert(roomId) } else { otherRooms.remove(roomId) }
    }

    /// Thẻ phân loại màu gắn cho từng phòng chat.
    var roomTags: [String: String] = (UserDefaults.standard.dictionary(forKey: "thp_chat_room_tags_v1") as? [String: String]) ?? [:] {
        didSet { UserDefaults.standard.set(roomTags, forKey: "thp_chat_room_tags_v1") }
    }

    func tag(for roomId: String) -> ChatTag? {
        roomTags[roomId].flatMap(ChatTag.init(rawValue:))
    }

    func setTag(_ tag: ChatTag?, for roomId: String) {
        if let tag { roomTags[roomId] = tag.rawValue } else { roomTags.removeValue(forKey: roomId) }
    }

    /// Hình nền riêng của từng phòng chat.
    var roomWallpapers: [String: String] = (UserDefaults.standard.dictionary(forKey: "thp_chat_wallpapers_v1") as? [String: String]) ?? [:] {
        didSet { UserDefaults.standard.set(roomWallpapers, forKey: "thp_chat_wallpapers_v1") }
    }

    func wallpaper(for roomId: String) -> ChatWallpaper {
        roomWallpapers[roomId].flatMap(ChatWallpaper.init(rawValue:)) ?? .defaultMint
    }

    func setWallpaper(_ wp: ChatWallpaper, for roomId: String) {
        roomWallpapers[roomId] = wp.rawValue
    }

    /// Ghi chú thời hạn tắt thông báo hiển thị kiểu Zalo ("1 giờ", "Đến 8:00", "Cho đến khi mở lại").
    var muteLabels: [String: String] = [:]

    func muteWithLabel(_ roomId: String, label: String?) {
        guard let i = index(roomId) else { return }
        let shouldMute = label != nil
        if rooms[i].muted != shouldMute {
            toggleMute(roomId)
        }
        muteLabels[roomId] = label
    }

    /// Lượt bình chọn cho thẻ Poll: pollId -> [optionIndex: Set<userId>].
    var pollVotes: [String: [Int: Set<String>]] = [
        "poll-pos": [0: ["p1", "p2", "p5"], 1: ["p3"], 2: ["p4", "p6"]]
    ]

    func toggleVote(pollId: String, optionIndex: Int) {
        var map = pollVotes[pollId] ?? [:]
        var voters = map[optionIndex] ?? []
        if voters.contains(me.id) {
            voters.remove(me.id)
        } else {
            voters.insert(me.id)
        }
        map[optionIndex] = voters
        pollVotes[pollId] = map
    }

    /// Kiểm tra phòng có tin chưa đọc nhắc tên mình (@All hoặc @Tên) không.
    func hasUnreadMention(in room: ChatRoom) -> Bool {
        guard room.unread > 0 else { return false }
        let tail = room.messages.suffix(room.unread)
        let myShort = me.name.split(separator: " ").last.map(String.init)?.lowercased() ?? ""
        return tail.contains { m in
            guard m.senderId != me.id, !m.recalled else { return false }
            let low = m.text.lowercased()
            return low.contains("@all") || low.contains("@mọi người") || (!myShort.isEmpty && low.contains("@\(myShort)"))
        }
    }

    /// Xoá lịch sử tin nhắn phía máy này cho một phòng.
    func clearLocalHistory(_ roomId: String) {
        guard let i = index(roomId) else { return }
        for m in rooms[i].messages { hidden.insert(m.id) }
    }

    /// Q8 #10: Đồng bộ một trạng thái duy nhất từ đơn hàng cho mọi thẻ đơn trong bộ nhớ Chat (thẻ + dòng xem trước danh sách chat).
    func syncOrderCardStatus(orderId: String, posId: String?, statusName: String) {
        guard !orderId.isEmpty, !statusName.isEmpty else { return }
        for rIdx in rooms.indices {
            for mIdx in rooms[rIdx].messages.indices {
                if case .don(var p) = rooms[rIdx].messages[mIdx].card,
                   p.orderId == orderId,
                   (posId == nil || posId?.isEmpty == true || p.posId == posId),
                   p.statusName != statusName {
                    p.statusName = statusName
                    rooms[rIdx].messages[mIdx].card = .don(p)
                }
            }
            for pIdx in rooms[rIdx].pinnedMessages.indices {
                if case .don(var p) = rooms[rIdx].pinnedMessages[pIdx].card,
                   p.orderId == orderId,
                   (posId == nil || posId?.isEmpty == true || p.posId == posId),
                   p.statusName != statusName {
                    p.statusName = statusName
                    rooms[rIdx].pinnedMessages[pIdx].card = .don(p)
                }
            }
        }
    }

    /// Đánh dấu đã đọc toàn bộ phòng chat.
    func markAllRead() {
        for r in rooms where r.unread > 0 {
            markRead(r.id)
        }
    }

    private static func isNotFound(_ error: Error) -> Bool {
        API.isEndpointUnavailable(error, allowMethodNotAllowed: true)
    }

    private func syncBadge() {
        PushCenter.shared.setBadge(demo ? 0 : unreadTotal)
    }

    #if DEBUG
    var simulate404ForTesting = false

    func refreshDemoSnapshotMessagesIfNeeded() {
        guard demo, DemoMode.isActive, loaded else { return }
        let snap = DemoMode.zbsAlertSnapshot()
        if let rIdx = index("g-cskh"), let mIdx = rooms[rIdx].messages.firstIndex(where: { $0.id == "c1" }) {
            rooms[rIdx].messages[mIdx].text = "Hôm nay đội CSKH đã gọi \(snap.todayCskhCallCount) cuộc, chốt \(snap.todayCskhClosedCount) đơn chăm sóc khách cũ (\(snap.todayCskhClosedNetText)) ạ."
        }
        if let rIdx = index("g-vandon"), let mIdx = rooms[rIdx].messages.firstIndex(where: { $0.id == "v1" }) {
            rooms[rIdx].messages[mIdx].text = "Hiện còn \(snap.todayUnconfirmedCount) đơn chờ xác nhận trong ngày, tổ VĐ đang chia nhau gọi dứt điểm trong 15 phút tới ạ."
        }
        if let rIdx = index("d-p3"), let mIdx = rooms[rIdx].messages.firstIndex(where: { $0.id == "m1" }) {
            rooms[rIdx].messages[mIdx].text = "ROAS toàn hệ thống hôm nay lên \(snap.todayRoasText) rồi anh ơi!"
        }
    }
    #endif

    func load(me m: API.Me?) async {
        if let m { me = ChatPerson(id: m.userId.isEmpty ? "me" : m.userId, name: m.displayName.isEmpty ? "Bạn" : m.displayName, team: m.team ?? "") }
        guard !loaded, !loadingNow else { return }
        loadingNow = true
        defer { loadingNow = false }
        #if DEBUG
        if !simulate404ForTesting, DemoMode.isActive {
            // Máy thử: MEGATECH_SLOW_MS làm chậm cả số ảo Tin nhắn để chụp khung đang tải.
            if let ms = ProcessInfo.processInfo.environment["MEGATECH_SLOW_MS"].flatMap(Int.init), ms > 0 { try? await Task.sleep(for: .milliseconds(ms)) }
            let d = DemoChat.make(me: me)
            people = d.people; rooms = d.rooms; demo = true; problem = nil; loaded = true
            seedDemoTagsIfNeeded()
            syncBadge()
            return
        }
        #endif
        do {
            #if DEBUG
            if simulate404ForTesting {
                throw ChatLiveError.http(404, "Not Found")
            }
            #endif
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
            // Q7 (17/12/2026): Khi máy chủ chat trả 404 ngoài chế độ Demo (và trên toàn bộ bản phát hành Release),
            // TUYỆT ĐỐI không dựng phòng chat mẫu hay số viết sẵn.
            people = []
            rooms = []
            demo = false
            loaded = false
            problem = "Tin nhắn nội bộ chưa được mở trên máy chủ này. Kéo xuống để thử lại."
        } catch {
            demo = false
            loaded = false
            problem = "Mất kết nối máy chủ chat. Kéo xuống để thử lại."
        }
        syncBadge()
    }

    private func seedDemoTagsIfNeeded() {
        if roomTags.isEmpty {
            roomTags["bot"] = ChatTag.report.rawValue
            roomTags["g-sale1"] = ChatTag.urgent.rawValue
            roomTags["d-p5"] = ChatTag.work.rawValue
            roomTags["g-cskh"] = ChatTag.customer.rawValue
        }
    }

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
            people = try await ppl.people.map {
                ChatPerson(id: $0.uid, name: $0.name, team: $0.team ?? "", title: $0.title, online: $0.online, lastSeenAt: $0.lastSeenAt)
            }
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

    var hidden: Set<String> = Set(UserDefaults.standard.stringArray(forKey: "thp_chat_hidden_v1") ?? []) {
        didSet { UserDefaults.standard.set(Array(hidden.prefix(2000)), forKey: "thp_chat_hidden_v1") }
    }
    var hiddenRooms: Set<String> = Set(UserDefaults.standard.stringArray(forKey: "thp_chat_hidden_rooms_v1") ?? []) {
        didSet { UserDefaults.standard.set(Array(hiddenRooms), forKey: "thp_chat_hidden_rooms_v1") }
    }
    func hideRoom(_ id: String) { hiddenRooms.insert(id) }
    func markUnread(_ id: String) { if let i = index(id), rooms[i].unread == 0 { rooms[i].unread = 1 } }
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

    func send(_ roomId: String, text: String, replyTo: String?, attachment: ChatAttachment?, card: ChatAttachedCard? = nil) {
        guard let i = index(roomId) else { return }
        let cid = UUID().uuidString
        var m = ChatMessage(id: "tam-" + cid, senderId: me.id, text: text, at: .now, replyTo: replyTo, attachment: attachment, card: card, state: .sending)
        m.clientId = cid
        rooms[i].messages.append(m)
        drafts[roomId] = nil
        deliver(roomId, m)
    }

    /// Bản 26 F9: chuyển tiếp chờ máy chủ nhận từng tin; trả về các cặp (tin, phòng) chưa chuyển được để báo và thử lại.
    /// Thẻ báo cáo đi đường `chuyen-tiep` (forwardReport), không gửi lại như tin thường.
    func forward(_ msgs: [ChatMessage], to roomIds: [String], from sourceRoom: String = "") async -> [(ChatMessage, String)] {
        var hong: [(ChatMessage, String)] = []
        for r in roomIds {
            for m in msgs where !m.recalled {
                if case .zbs? = m.card {
                    if !(await forwardReport(from: sourceRoom, message: m, to: r, muc: nil, text: "")) { hong.append((m, r)) }
                    continue
                }
                var a = m.attachment
                if a?.url != nil { a?.localData = nil }
                let keep = drafts[r]
                guard let i = index(r) else { hong.append((m, r)); continue }
                let cid = UUID().uuidString
                var tam = ChatMessage(id: "tam-" + cid, senderId: me.id, text: m.text, at: .now, replyTo: nil, attachment: a, card: m.card, state: .sending)
                tam.clientId = cid
                rooms[i].messages.append(tam)
                drafts[r] = keep
                if !(await deliverCho(r, tam)) { hong.append((m, r)) }
            }
        }
        return hong
    }

    /// C8 (Build 21): chuyển tiếp thẻ báo cáo. Máy chủ chép lại từ tin gốc, chỉ các mục đã chọn (muc nil = cả thẻ), lời nhắn gửi ngay sau.
    /// Trả true khi máy chủ (hoặc bản demo) nhận tin chuyển tiếp; false khi không gửi được (lỗi ghi vào `problem`).
    @discardableResult
    func forwardReport(from sourceRoom: String, message m: ChatMessage, to roomId: String, muc: [String]?, text: String) async -> Bool {
        guard index(roomId) != nil, case .zbs(let z)? = m.card else { return false }
        let cid = UUID().uuidString
        if demo {
            var copy = z
            if var b = copy.baoCao, let muc { b.muc = b.muc.filter { muc.contains($0.id) }; copy.baoCao = b }
            copy.chuyenTu = copy.chuyenTu ?? BaoCaoChuyenTu(ten: z.senderTag, luc: nil)
            copy.timeText = Fmt.hm(.now)
            guard let i = index(roomId) else { return false }
            var msg = ChatMessage(id: "fw-" + cid, senderId: me.id, text: "", at: .now, replyTo: nil, attachment: nil, card: .zbs(copy), state: .sent)
            msg.clientId = cid
            rooms[i].messages.append(msg)
            if !text.isEmpty { send(roomId, text: text, replyTo: nil, attachment: nil) }
            return true
        }
        do {
            var body: [String: Any] = ["msgId": m.id, "clientId": cid]
            if let muc { body["muc"] = muc }
            if !text.isEmpty { body["text"] = text }
            struct Out: Decodable { let message: Wire.Message; let loiNhan: Wire.Message? }
            let out: Out = try await live.call("POST", "/api/phong/\(roomId)/chuyen-tiep", body: body)
            absorbOwn(roomId, out.message)
            if let l = out.loiNhan { absorbOwn(roomId, l) }
            return true
        } catch {
            problem = error.localizedDescription
            return false
        }
    }

    func retry(_ roomId: String, _ msgId: String) {
        guard let i = index(roomId), let j = rooms[i].messages.firstIndex(where: { $0.id == msgId }) else { return }
        var m = rooms[i].messages.remove(at: j)
        m.state = .sending; m.at = .now
        rooms[i].messages.append(m)
        deliver(roomId, m)
    }

    func discard(_ roomId: String, _ msgId: String) {
        guard let i = index(roomId) else { return }
        rooms[i].messages.removeAll { $0.id == msgId && $0.state == .failed }
    }

    private func deliver(_ roomId: String, _ m: ChatMessage) {
        Task { @MainActor in _ = await self.deliverCho(roomId, m) }
    }

    /// Gửi một tin và chờ máy chủ trả lời; true khi máy chủ (hoặc bản demo) đã nhận.
    @discardableResult
    private func deliverCho(_ roomId: String, _ m: ChatMessage) async -> Bool {
        let id = m.id, cid = m.clientId ?? UUID().uuidString, text = m.text, replyTo = m.replyTo, attachment = m.attachment, card = m.card
        if demo {
            try? await Task.sleep(for: .milliseconds(350))
            #if DEBUG
            if ProcessInfo.processInfo.environment["MEGATECH_DBG_CHUYEN_HONG"] == "1" {
                self.update(roomId, id) { $0.state = .failed }
                return false
            }
            #endif
            self.update(roomId, id) { $0.state = .sent }
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(1600))
                self.markDemoMessageSeen(roomId, id)
            }
            return true
        }
        do {
                var body: [String: Any] = ["clientId": cid]
                if !text.isEmpty { body["text"] = text }
                if let replyTo { body["replyTo"] = replyTo }
                if let card {
                    body["kind"] = card.wireKind
                    body["payload"] = card.wirePayload
                }
                if let a = attachment, let d = a.localData {
                    let isImg = a.kind == .image
                    let isVoice = a.kind == .voice
                    let mime = isImg ? "image/jpeg" : isVoice ? "audio/mp4" : "application/octet-stream"
                    let thumb = isImg ? UIImage(data: d).map { ChatRoomView.shrink($0, side: 320) }?.jpegData(compressionQuality: 0.7) : nil
                    let up = try await self.live.upload(data: d, name: a.name, mime: mime, kind: isImg ? "anh" : "tep", thumb: thumb)
                    body["fileId"] = up.fileId
                } else if let fid = attachment?.url {
                    body["fileId"] = fid
                }
                let saved: Wire.Message = try await self.live.call("POST", "/api/phong/\(roomId)/tin", body: body)
                self.absorbOwn(roomId, saved)
                return true
            } catch {
                self.update(roomId, id) { $0.state = .failed }
                self.problem = error.localizedDescription
                return false
            }
    }

    private func absorbOwn(_ roomId: String, _ w: Wire.Message) {
        guard let i = index(roomId) else { return }
        var m = ChatMessage(wire: w)
        if let cid = w.clientId, !cid.isEmpty, let j = rooms[i].messages.firstIndex(where: { $0.clientId == cid }) {
            m.attachment?.localData = rooms[i].messages[j].attachment?.localData
            if m.attachment?.durationSec == nil {
                m.attachment?.durationSec = rooms[i].messages[j].attachment?.durationSec
            }
            rooms[i].messages[j] = m
        } else if !rooms[i].messages.contains(where: { $0.id == m.id }) {
            rooms[i].messages.append(m)
        }
        recomputeSeen(roomId)
    }

    /// A4 (17/12/2026): Tách việc đọc số thành viên phòng ra biến tạm trước khi ghi `rooms`, và sửa bản sao cục bộ trước khi gán lại để không bao giờ tranh chấp truy cập bộ nhớ Swift (`Simultaneous accesses`).
    func markDemoMessageSeen(_ roomId: String, _ msgId: String) {
        let seenCount = max(1, (rooms.first { $0.id == roomId }?.memberIds.count ?? 2) - 1)
        update(roomId, msgId) {
            $0.state = .seen
            $0.seenBy = seenCount
        }
    }

    func update(_ roomId: String, _ msgId: String, _ change: (inout ChatMessage) -> Void) {
        guard let i = index(roomId), let j = rooms[i].messages.firstIndex(where: { $0.id == msgId }) else { return }
        var copy = rooms[i].messages[j]
        change(&copy)
        rooms[i].messages[j] = copy
    }

    private func replace(_ w: Wire.Message) {
        guard let rid = w.roomId ?? rooms.first(where: { $0.messages.contains { $0.id == w.id } })?.id else { return }
        let pins = Set(rooms.first { $0.id == rid }?.pinnedMessages.map(\.id) ?? [])
        update(rid, w.id) { m in
            let local = m.attachment?.localData
            let dur = m.attachment?.durationSec
            m = ChatMessage(wire: w, pinnedIds: pins)
            m.attachment?.localData = local
            if m.attachment?.durationSec == nil { m.attachment?.durationSec = dur }
        }
    }

    private func remote<T: Decodable>(_ method: String, _ path: String, _ body: [String: Any]? = nil, as: T.Type = T.self, failed: (() -> Void)? = nil, then: @escaping (T) -> Void) {
        Task { @MainActor in
            do { then(try await self.live.call(method, path, body: body, as: T.self)) }
            catch { failed?(); self.problem = error.localizedDescription }
        }
    }

    /// Bản 26 F8: đúng 6 cảm xúc máy chủ nhận.
    nonisolated static let camXucMayChu: Set<String> = ["❤️", "👍", "😂", "😮", "😢", "😡"]
    /// Bản 26 F8: máy chủ từ chối thì trả lại cảm xúc cũ của tin.
    private func traLaiCamXuc(_ roomId: String, _ msgId: String, _ cu: [String: [String]]?) {
        guard let cu else { return }
        update(roomId, msgId) { $0.reactions = cu }
    }
    private func camXucCu(_ roomId: String, _ msgId: String) -> [String: [String]]? {
        guard let i = index(roomId) else { return nil }
        return rooms[i].messages.first { $0.id == msgId }?.reactions
    }

    func toggleReaction(_ roomId: String, _ msgId: String, _ emoji: String) {
        let meId = me.id
        var mine = false
        let cu = camXucCu(roomId, msgId)
        update(roomId, msgId) { m in
            var who = m.reactions[emoji] ?? []
            if let k = who.firstIndex(of: meId) { who.remove(at: k) } else { who.append(meId); mine = true }
            m.reactions[emoji] = who.isEmpty ? nil : who
        }
        if !demo {
            remote("POST", "/api/tin/\(msgId)/cam-xuc", ["emoji": mine ? emoji : ""], as: Wire.Message.self,
                   failed: { [weak self] in self?.traLaiCamXuc(roomId, msgId, cu) }) { self.replace($0) }
        }
    }

    /// Xoá toàn bộ cảm xúc của mình trên 1 tin nhắn (nút ✖ trong dải cảm xúc Zalo).
    func clearMyReactions(_ roomId: String, _ msgId: String) {
        let meId = me.id
        let cu = camXucCu(roomId, msgId)
        update(roomId, msgId) { m in
            for key in Array(m.reactions.keys) {
                var who = m.reactions[key] ?? []
                who.removeAll { $0 == meId }
                m.reactions[key] = who.isEmpty ? nil : who
            }
        }
        if !demo {
            remote("POST", "/api/tin/\(msgId)/cam-xuc", ["emoji": ""], as: Wire.Message.self,
                   failed: { [weak self] in self?.traLaiCamXuc(roomId, msgId, cu) }) { self.replace($0) }
        }
    }

    func canRecall(_ m: ChatMessage) -> Bool { m.senderId == me.id && !m.recalled && m.state != .sending && Date.now.timeIntervalSince(m.at) < 86400 }
    func recall(_ roomId: String, _ msgId: String) {
        update(roomId, msgId) { $0.recalled = true; $0.text = ""; $0.attachment = nil; $0.card = nil; $0.reactions = [:]; $0.pinned = false }
        if !demo { remote("POST", "/api/tin/\(msgId)/thu-hoi", as: Wire.Message.self) { self.replace($0) } }
    }
    func togglePin(_ roomId: String, _ msgId: String) {
        var now = false
        update(roomId, msgId) { $0.pinned.toggle(); now = $0.pinned }
        if !demo { remote(now ? "POST" : "DELETE", "/api/tin/\(msgId)/ghim", as: Wire.Room.self) { self.absorbRoom($0) } }
    }
    func toggleMute(_ roomId: String) {
        guard let i = index(roomId) else { return }
        rooms[i].muted.toggle()
        if !rooms[i].muted { muteLabels.removeValue(forKey: roomId) }
        syncBadge()
        if !demo { remote("PATCH", "/api/phong/\(roomId)", ["muted": rooms[i].muted], as: Wire.Room.self) { self.absorbRoom($0) } }
    }
    func togglePinRoom(_ roomId: String) {
        guard let i = index(roomId) else { return }
        rooms[i].pinnedRoom.toggle()
        if !demo { remote("PATCH", "/api/phong/\(roomId)", ["pinned": rooms[i].pinnedRoom], as: Wire.Room.self) { self.absorbRoom($0) } }
    }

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

    func report(roomId: String, messageId: String?, reason: String) async -> Bool {
        if demo { try? await Task.sleep(for: .milliseconds(300)); return true }
        let target = messageId ?? rooms.first { $0.id == roomId }?.messages.last { $0.senderId != me.id }?.id
        guard let target else { return false }
        do { _ = try await live.call("POST", "/api/bao-cao", body: ["msgId": target, "reason": reason], as: AnyDecodable.self); return true }
        catch { return false }
    }

    func search(_ q: String) -> [(room: ChatRoom, msg: ChatMessage)] {
        let k = q.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
        guard !k.isEmpty else { return [] }
        return rooms.flatMap { r in
            r.messages.filter { m in
                guard !m.recalled, !hidden.contains(m.id) else { return false }
                let hay = (m.text + " " + (m.card?.searchTokens ?? ""))
                    .folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
                return hay.contains(k)
            }
            .map { (r, $0) }
        }
    }

    func name(in room: ChatRoom?, _ id: String) -> String {
        if id == "bot" || id == "he-thong" { return "MEGATECH Hệ thống" }
        if let mapped = room?.memberNames[id], !mapped.isEmpty { return Fmt.cleanPerson(mapped).name }
        if let fromMsg = room?.messages.first(where: { $0.senderId == id })?.senderName, !fromMsg.isEmpty {
            return Fmt.cleanPerson(fromMsg).name
        }
        return name(id)
    }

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

    // MARK: Sự kiện WebSocket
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
        case "trang-thai", "presence":
            guard let uid = e["uid"] as? String, !uid.isEmpty else { return }
            let on = e["online"] as? Bool
            let ls = e["lastSeenAt"] as? String
            if let pIdx = people.firstIndex(where: { $0.id == uid }) {
                if let on { people[pIdx].online = on }
                if let ls { people[pIdx].lastSeenAt = ls }
            }
            for rIdx in rooms.indices where rooms[rIdx].memberIds.contains(uid) {
                if let on { rooms[rIdx].memberOnline[uid] = on }
                if let ls { rooms[rIdx].memberLastSeenAt[uid] = ls }
                if rooms[rIdx].kind == .direct, uid != me.id {
                    if let on { rooms[rIdx].peerOnline = on }
                    if let ls { rooms[rIdx].peerLastSeenAt = ls }
                }
            }
        case "loi":
            problem = e["error"] as? String
            if let cid = e["clientId"] as? String, !cid.isEmpty {
                for i in rooms.indices { if let j = rooms[i].messages.firstIndex(where: { $0.clientId == cid }) { rooms[i].messages[j].state = .failed } }
            }
        default: break
        }
    }

    func signOut() async {
        ChatVoiceEngine.shared.stopPlayback()
        if !demo, let tok = PushCenter.shared.token { _ = try? await live.call("DELETE", "/api/thiet-bi/\(tok)", as: AnyDecodable.self) }
    }
    func reset() {
        ChatVoiceEngine.shared.stopPlayback()
        live.reset(); rooms = []; people = []; blocked = []; loaded = false; demo = true; connected = false; problem = nil; openRoomId = nil; PushCenter.shared.setBadge(0)
    }
}

enum ChatRules {
    static let key = "thp_chat_rules_v1"
    static var accepted: Bool {
        get { UserDefaults.standard.bool(forKey: key) }
        set { UserDefaults.standard.set(newValue, forKey: key) }
    }
}

// MARK: - Bộ Dữ Liệu Trải Nghiệm Chỉ Dành Cho Chế Độ Demo Bản Debug (Q7: Không Bao Giờ Biên Dịch Vào Bản Phát Hành Release)

#if DEBUG
enum DemoChat {
    /// K4 (Build 21): ảnh demo tải "từ máy chủ": bản nhỏ rộng 440, bản đủ rộng 1080 về chậm 1,5 giây.
    static func remoteFile(_ fileId: String, small: Bool) async -> Data? {
        guard fileId.hasPrefix("demo-file-") else { return nil }
        let full: Data?
        switch fileId {
        case "demo-file-bao-cao": full = makeSampleLongReportImage()
        case "demo-file-ngang": full = makeSampleBlockImage(width: 1200, height: 600, title: "ẢNH NGANG MẪU")
        case "demo-file-vuong": full = makeSampleBlockImage(width: 900, height: 900, title: "ẢNH VUÔNG MẪU")
        case "demo-file-doc": full = makeSampleBlockImage(width: 720, height: 1040, title: "ẢNH DỌC MẪU")
        case "demo-file-cao4": full = makeSampleBlockImage(width: 600, height: 2400, title: "ẢNH CAO GẤP 4")
        default: full = nil
        }
        guard let full, let img = UIImage(data: full) else { return nil }
        if !small {
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            return full
        }
        let w: CGFloat = 440
        let h = (img.size.height * w / max(1, img.size.width)).rounded()
        let f = UIGraphicsImageRendererFormat(); f.scale = 1
        let s = UIGraphicsImageRenderer(size: CGSize(width: w, height: h), format: f).image { _ in img.draw(in: CGRect(x: 0, y: 0, width: w, height: h)) }
        return s.jpegData(compressionQuality: 0.6)
    }

    /// Ảnh mẫu một màu có chữ ở đầu ảnh và cuối ảnh, toàn dữ liệu ảo.
    static func makeSampleBlockImage(width: CGFloat, height: CGFloat, title: String) -> Data? {
        let size = CGSize(width: width, height: height)
        let f = UIGraphicsImageRendererFormat(); f.scale = 1
        let img = UIGraphicsImageRenderer(size: size, format: f).image { ctx in
            UIColor(red: 0.93, green: 0.96, blue: 0.94, alpha: 1).setFill(); ctx.fill(CGRect(origin: .zero, size: size))
            UIColor(red: 0.09, green: 0.41, blue: 0.2, alpha: 1).setFill(); ctx.fill(CGRect(x: 0, y: 0, width: width, height: 150))
            let attrs: [NSAttributedString.Key: Any] = [.font: UIFont.boldSystemFont(ofSize: 52), .foregroundColor: UIColor.white]
            ("\(title) · DÒNG ĐẦU" as NSString).draw(at: CGPoint(x: 36, y: 44), withAttributes: attrs)
            UIColor(red: 0.09, green: 0.41, blue: 0.2, alpha: 0.25).setFill()
            var y: CGFloat = 200
            while y < height - 200 { ctx.fill(CGRect(x: 36, y: y, width: width - 72, height: 60)); y += 110 }
            ("DÒNG CUỐI · DỮ LIỆU ẢO" as NSString).draw(at: CGPoint(x: 36, y: height - 110),
                withAttributes: [.font: UIFont.boldSystemFont(ofSize: 46), .foregroundColor: UIColor.darkGray])
        }
        return img.jpegData(compressionQuality: 0.75)
    }

    /// Ảnh báo cáo dài ảo cùng cỡ ảnh hệ thống gửi vào chat (1080×9076, ghép nhiều bảng), toàn số ảo, để thử ô ảnh và màn xem ảnh.
    static func makeSampleLongReportImage() -> Data? {
        let size = CGSize(width: 1080, height: 9076)
        let fmt = UIGraphicsImageRendererFormat()
        fmt.scale = 1
        let img = UIGraphicsImageRenderer(size: size, format: fmt).image { ctx in
            let cg = ctx.cgContext
            UIColor(red: 0.96, green: 0.97, blue: 0.96, alpha: 1).setFill()
            cg.fill(CGRect(origin: .zero, size: size))
            let green = UIColor(red: 0.09, green: 0.41, blue: 0.20, alpha: 1)
            func text(_ s: String, _ x: CGFloat, _ y: CGFloat, _ f: CGFloat, _ w: UIFont.Weight = .regular, _ c: UIColor = .darkGray) {
                (s as NSString).draw(at: CGPoint(x: x, y: y), withAttributes: [.font: UIFont.systemFont(ofSize: f, weight: w), .foregroundColor: c])
            }
            green.setFill()
            cg.fill(CGRect(x: 0, y: 0, width: 1080, height: 220))
            text("BÁO CÁO NGÀY · DỮ LIỆU ẢO", 60, 60, 54, .heavy, .white)
            text("Ảnh mẫu 1080×9076 để thử xem ảnh dài trong chat", 60, 140, 32, .regular, .white)
            var y: CGFloat = 270
            var block = 0
            while y < 8900 {
                block += 1
                let card = UIBezierPath(roundedRect: CGRect(x: 40, y: y, width: 1000, height: 820), cornerRadius: 28)
                UIColor.white.setFill(); card.fill()
                text("Bảng \(block) · POS mẫu \(block)", 80, y + 40, 42, .bold, green)
                for r in 0..<12 {
                    let ry = y + 130 + CGFloat(r) * 55
                    if r % 2 == 0 { UIColor(white: 0.96, alpha: 1).setFill(); cg.fill(CGRect(x: 70, y: ry - 6, width: 940, height: 52)) }
                    text("NV9\(String(format: "%02d", r)) · Nhân viên mẫu \(r + 1)", 90, ry, 30)
                    text("\((r * 7 + block * 3) % 19 + 1) đơn", 640, ry, 30)
                    text("\((r * 13 + block * 5) % 40 + 2),\((r + block) % 10) tr", 840, ry, 30, .semibold, .black)
                }
                y += 880
            }
            text("Hết báo cáo · dòng cuối cùng", 60, 9000, 34, .bold, green)
        }
        return img.jpegData(compressionQuality: 0.7)
    }

    static func makeSampleVerticalDiagramImage() -> Data? {
        let size = CGSize(width: 360, height: 520)
        let img = UIGraphicsImageRenderer(size: size).image { ctx in
            let cg = ctx.cgContext
            UIColor(red: 0.93, green: 0.95, blue: 0.94, alpha: 1).setFill()
            cg.fill(CGRect(origin: .zero, size: size))
            let cabinet = UIBezierPath(roundedRect: CGRect(x: 24, y: 22, width: 312, height: 476), cornerRadius: 18)
            UIColor(red: 0.98, green: 0.98, blue: 0.97, alpha: 1).setFill()
            cabinet.fill()
            UIColor(red: 0.78, green: 0.82, blue: 0.80, alpha: 1).setStroke()
            cabinet.lineWidth = 3
            cabinet.stroke()

            let tag = "SƠ ĐỒ MẪU KHO POS · TỦ KỆ A1" as NSString
            tag.draw(at: CGPoint(x: 52, y: 44), withAttributes: [
                .font: UIFont.systemFont(ofSize: 15, weight: .bold),
                .foregroundColor: UIColor(red: 0.06, green: 0.35, blue: 0.26, alpha: 1)
            ])

            for row in 0..<3 {
                let y = CGFloat(98 + row * 124)
                let rail = UIBezierPath(roundedRect: CGRect(x: 46, y: y, width: 268, height: 88), cornerRadius: 14)
                UIColor(red: 0.90, green: 0.93, blue: 0.92, alpha: 1).setFill()
                rail.fill()
                for col in 0..<6 {
                    let bx = CGFloat(58 + col * 42)
                    let mod = UIBezierPath(roundedRect: CGRect(x: bx, y: y + 18, width: 32, height: 52), cornerRadius: 5)
                    UIColor(red: 0.16, green: 0.22, blue: 0.25, alpha: 1).setFill()
                    mod.fill()
                    let bar = UIBezierPath(rect: CGRect(x: bx + 4, y: y + 34, width: 24, height: 8))
                    (col % 2 == 0 ? UIColor(red: 0.08, green: 0.56, blue: 0.40, alpha: 1) : UIColor(red: 0.88, green: 0.32, blue: 0.24, alpha: 1)).setFill()
                    bar.fill()
                }
            }

            let foot = "Ảnh mô phỏng kỹ thuật (dữ liệu ảo)" as NSString
            foot.draw(at: CGPoint(x: 68, y: 462), withAttributes: [
                .font: UIFont.systemFont(ofSize: 13, weight: .medium),
                .foregroundColor: UIColor(red: 0.42, green: 0.48, blue: 0.52, alpha: 1)
            ])
        }
        return img.jpegData(compressionQuality: 0.86)
    }

    static func make(me: ChatPerson) -> (people: [ChatPerson], rooms: [ChatRoom]) {
        let ppl = [
            ChatPerson(id: "p1", name: "NV Mẫu Thu Lan SALE", team: "Sale 1", title: "Trưởng nhóm Sale"),
            ChatPerson(id: "p2", name: "NV Mẫu Văn Minh SALE", team: "Sale 1", title: "Chuyên viên Sale"),
            ChatPerson(id: "p3", name: "NV Mẫu Hoàng Hùng MKT", team: "Marketing", title: "Leader MKT"),
            ChatPerson(id: "p4", name: "NV Mẫu Thị Hoa CSKH", team: "CSKH", title: "Trưởng nhóm CSKH"),
            ChatPerson(id: "p5", name: "NV Mẫu Quang Nghĩa GĐ", team: "Ban giám đốc", title: "Giám đốc vận hành"),
            ChatPerson(id: "p6", name: "NV Mẫu Ngọc Anh CSKH", team: "CSKH", title: "CSKH Khách VIP"),
            ChatPerson(id: "p7", name: "NV Mẫu Đức Long VĐ", team: "Vận đơn", title: "Điều phối Vận đơn"),
        ]
        #if DEBUG
        let t = DemoMode.sessionAnchorDate()
        #else
        let t = Date.now
        #endif
        let verticalImg = makeSampleVerticalDiagramImage()
        let longReport = makeSampleLongReportImage()
        func ago(_ m: Double) -> Date { t.addingTimeInterval(-m * 60) }
        func msg(_ id: String, _ who: String, _ text: String, _ m: Double, reply: String? = nil, bot: Bool = false, pin: Bool = false, att: ChatAttachment? = nil, card: ChatAttachedCard? = nil, react: [String: [String]] = [:], state: ChatMessage.State = .sent, seen: Int = 0) -> ChatMessage {
            ChatMessage(id: id, senderId: who, text: text, at: ago(m), replyTo: reply, attachment: att, card: card, reactions: react, pinned: pin, state: state, seenBy: seen, isBot: bot)
        }

        let mt90101Status = DemoMode.orderStatusName(pk: "sieu-vo-gao:MT90101") ?? "Đã nhận"
        let customer01Summary = DemoMode.customerCardSummary(ref: "ref_demo_01")
        let livePosSnap = DemoMode.todayPosSnapshot()

        let demoCustomerCard = ChatAttachedCard.khach(ChatCustomerCardPayload(
            ref: "ref_demo_svg_01",
            posId: "sieu-vo-gao",
            posName: "Siêu Vô Gạo",
            name: "Khách Mẫu Đồng Tháp 01",
            maskedPhone: "090•••1101",
            summary: customer01Summary
        ))
        let demoOrderCard = ChatAttachedCard.don(ChatOrderCardPayload(
            id: "sieu-vo-gao:MT90101",
            orderId: "MT90101",
            posId: "sieu-vo-gao",
            posName: "Siêu Vô Gạo",
            statusName: mt90101Status
        ))
        let demoLockedCustomerCard = ChatAttachedCard.khach(ChatCustomerCardPayload(
            ref: "ref_demo_locked_pos",
            posId: "oxytetra",
            posName: "Oxytetra",
            name: "Khách Mẫu Ngoài POS",
            maskedPhone: "091•••9099"
        ))
        let demoLockedOrderCard = ChatAttachedCard.don(ChatOrderCardPayload(
            id: "oxytetra:MT90999",
            orderId: "MT90999",
            posId: "oxytetra",
            posName: "Oxytetra",
            statusName: "Đang giao"
        ))

        let demoSnap = DemoMode.zbsAlertSnapshot()
        let todayShipCountText = "\(demoSnap.todayShippedCount) đơn"
        let todayShipNetText = demoSnap.todayShippedNetText
        let todayRetCanText = "\(demoSnap.todayReturnedCount) / \(demoSnap.todayCancelledCount)"
        let monthSummaryText = "\(demoSnap.monthShippedCount) đơn · \(demoSnap.monthShippedNetText)"
        let oxyReturnPctText = demoSnap.oxyMonthReturnRateText
        let oxyShipCountText = "\(demoSnap.oxyMonthShippedCount) đơn"
        let oxyShipNetText = demoSnap.oxyMonthShippedNetText
        let oxyUnconfirmedText = "\(demoSnap.oxyMonthUnconfirmedCount) đơn"
        let todayRoasMsgText = demoSnap.todayRoasText
        let todayUnconfirmedMsgCount = demoSnap.todayUnconfirmedCount
        let todayCskhCallsCount = demoSnap.todayCskhCallCount
        let todayCskhClosedCount = demoSnap.todayCskhClosedCount
        let todayCskhClosedNetText = demoSnap.todayCskhClosedNetText
        let customer01LastOrderText = demoSnap.customer01LastOrderText

        let zbsVanDonCard = ChatAttachedCard.zbs(ZbsCardData(
            senderTag: "Bot Vận đơn",
            title: "Báo cáo bộ phận Vận đơn",
            intro: "Số tính trong ngày hôm nay theo ngày chuyển đi (số liệu ảo).",
            rows: [
                ZbsCardRowItem(label: "Đơn chuyển đi", value: todayShipCountText),
                ZbsCardRowItem(label: "Doanh số chuyển đi", value: todayShipNetText),
                ZbsCardRowItem(label: "Hoàn / Hủy", value: todayRetCanText, alert: true),
                ZbsCardRowItem(label: "Tháng này", value: monthSummaryText),
            ],
            primaryTitle: "Mở tab Vận đơn",
            primaryAction: "app://van-don?period=today",
            secondaryTitle: "Xem chi tiết",
            secondaryAction: "app://van-don?period=month",
            timeText: Fmt.hm(ago(85))
        ))

        let zbsCallbackCard = ChatAttachedCard.zbs(ZbsCardData(
            senderTag: "Bot Nhắc việc",
            title: "Đến giờ gọi lại khách hàng",
            intro: "Lịch hẹn chăm sóc khách tại Siêu Vô Gạo hôm nay.",
            rows: [
                ZbsCardRowItem(label: "Khách hàng", value: "Khách Mẫu Đồng Tháp 01", sensitive: true),
                ZbsCardRowItem(label: "Số điện thoại", value: "090•••1101", sensitive: true),
                ZbsCardRowItem(label: "Đơn gần nhất", value: customer01LastOrderText),
                ZbsCardRowItem(label: "Ghi chú trước", value: "Hẹn báo số lượng vụ mới", sensitive: true),
            ],
            primaryTitle: "Mở CSKH",
            primaryAction: "app://cskh?period=today&pos=sieu-vo-gao",
            secondaryTitle: "Ghi cuộc gọi",
            secondaryAction: "app://cskh?log=1&ref=ref_demo_svg_01&posId=sieu-vo-gao&posName=Si%C3%AAu%20V%C3%B4%20G%E1%BA%A1o&name=Kh%C3%A1ch%20M%E1%BA%ABu%20%C4%90%E1%BB%93ng%20Th%C3%A1p%2001&phone=090%E2%80%A2%E2%80%A2%E2%80%A21101",
            timeText: Fmt.hm(ago(35))
        ))

        let zbsReturnAlertCard = ChatAttachedCard.zbs(ZbsCardData(
            senderTag: "Bot Cảnh báo",
            title: "Cảnh báo tỉ lệ hoàn Oxytetra \(oxyReturnPctText)",
            intro: "Shop Oxytetra đang vượt ngưỡng hoàn 7% trong tháng này.",
            rows: [
                ZbsCardRowItem(label: "Tỉ lệ hoàn", value: "\(oxyReturnPctText) (ngưỡng 7%)", alert: true),
                ZbsCardRowItem(label: "Đơn chuyển đi", value: oxyShipCountText),
                ZbsCardRowItem(label: "Doanh số chuyển đi", value: oxyShipNetText),
                ZbsCardRowItem(label: "Đơn chờ xác nhận", value: oxyUnconfirmedText),
            ],
            primaryTitle: "Mở tab Vận đơn",
            primaryAction: "app://van-don?period=month&pos=oxytetra",
            secondaryTitle: "Xem chi tiết",
            secondaryAction: "app://unconfirmed?pos=oxytetra&period=month",
            timeText: Fmt.hm(ago(12))
        ))

        let rooms = [
            ChatRoom(id: "bot", kind: .bot, name: "Hệ thống Báo cáo POS", memberIds: [me.id], messages: [
                msg("b1", "bot", "", 85, bot: true, card: zbsVanDonCard),
                msg("b2", "bot", "", 35, bot: true, card: zbsCallbackCard),
                msg("b3", "bot", "", 12, bot: true, pin: true, card: zbsReturnAlertCard),
                msg("b4", "bot", "", 6, bot: true, att: ChatAttachment(kind: .image, name: "bao-cao-ngay-mau.jpg", bytes: longReport?.count ?? 900_000, localData: longReport, width: 1080, height: 9076)),
                // K2/K4 (Build 21): ảnh báo cáo tải từ "máy chủ" (ảnh nhỏ trước, ảnh đủ sau) kèm một dòng chữ như bot thật gửi.
                msg("b5", "bot", "Báo cáo 17h · ảnh mẫu, số ảo", 5, bot: true, att: ChatAttachment(kind: .image, name: "bao-cao-17h.jpg", bytes: 900_000, url: "demo-file-bao-cao", width: 1080, height: 9076)),
            ], unread: 1, pinnedRoom: true),

            ChatRoom(id: "g-sale1", kind: .group, name: "Điều hành Sale & MKT", memberIds: [me.id, "p1", "p2", "p3", "p5"], adminIds: [me.id, "p1"], messages: [
                msg("s0", "p5", ChatRichCard.encodeReminder(title: "Họp rà soát tỷ lệ chốt các POS", whenText: Fmt.hm(ago(180)) + " Hôm nay", note: "Đủ mặt các trưởng nhóm Sale, MKT, Vận đơn"), 180, pin: true),
                msg("s1", "p1", "Sáng nay Siêu Vô Gạo và MGT APEX số về rất đều, tiến độ chốt đơn đang bám sát mục tiêu ngày 🔥", 55, react: ["❤️": ["p5", me.id], "👍": ["p2", "p3"]]),
                msg("s2", me.id, "Tuyệt vời, giữ nhịp này cho ca chiều nhé! Xem link đối soát tại https://posmegatech.com", 52, reply: "s1", pin: true, state: .seen, seen: 4),
                msg("s3", "p2", ChatRichCard.encodePosSnapshot(title: livePosSnap.title, revenue: livePosSnap.revenue, orders: livePosSnap.orders, delta: livePosSnap.delta), 44, react: ["❤️": ["p1", "p5", me.id]]),
                msg("s6", "p1", "Nhờ tổ CSKH chăm thêm khách đại lý này giúp em nhé ạ:", 14, card: demoCustomerCard, react: ["👍": [me.id]]),
                msg("s7", me.id, "Anh gửi thẻ đơn #MT90101 (\(mt90101Status)) để tổ đối chiếu thông tin giao nhận:", 6, card: demoOrderCard, state: .seen, seen: 4),
                msg("s8", "p7", "Đơn và khách dưới đây thuộc POS ngoài phạm vi để kiểm thử che quyền 403 từ máy chủ:", 3, card: demoLockedOrderCard),
                msg("s9", "p7", "", 2, card: demoLockedCustomerCard),
            ], unread: 2, pinnedRoom: true),

            ChatRoom(id: "d-p5", kind: .direct, name: "NV Mẫu Quang Nghĩa GĐ", memberIds: [me.id, "p5"], messages: [
                msg("n1", "p5", "Em vừa kiểm tra lại bảng đối soát đơn nguồn Pancake tháng 12 rồi anh nhé.", 135),
                msg("n2", me.id, "", 54, pin: true, att: ChatAttachment(kind: .image, name: "so-do-mau-kho-pos.jpg", bytes: verticalImg?.count ?? 124_000, localData: verticalImg, width: 360, height: 520), state: .seen, seen: 1),
                msg("n3", me.id, "Sơ đồ mẫu nè anh", 53, state: .seen, seen: 1),
                msg("n4", me.id, "Hello anh", 1, state: .sent, seen: 0),
                // K1/K2 (Build 21): ảnh dọc, ngang, vuông, cao gấp 4; ảnh kèm chữ một dòng và năm dòng.
                msg("n5", "p5", "", 0.95, att: ChatAttachment(kind: .image, name: "ngang.jpg", bytes: 1, url: "demo-file-ngang", width: 1200, height: 600)),
                msg("n6", "p5", "", 0.9, att: ChatAttachment(kind: .image, name: "vuong.jpg", bytes: 1, url: "demo-file-vuong", width: 900, height: 900)),
                msg("n7", "p5", "", 0.85, att: ChatAttachment(kind: .image, name: "cao4.jpg", bytes: 1, url: "demo-file-cao4", width: 600, height: 2400)),
                msg("n8", "p5", "Sơ đồ kho mẫu", 0.8, att: ChatAttachment(kind: .image, name: "doc.jpg", bytes: 1, url: "demo-file-doc", width: 720, height: 1040)),
                msg("n9", me.id, "Anh xem giúp em ảnh này. Dòng hai của lời nhắn. Dòng ba để thử chữ dài trong khung tin có ảnh. Dòng bốn. Dòng năm hết.", 0.75, att: ChatAttachment(kind: .image, name: "ngang2.jpg", bytes: 1, url: "demo-file-ngang", width: 1200, height: 600), state: .sent),
                msg("n10", "p5", "Em xem rồi, ảnh này bản mới nhé.", 0.7, reply: "n9", att: ChatAttachment(kind: .image, name: "vuong2.jpg", bytes: 1, url: "demo-file-vuong", width: 900, height: 900)),
            ]),

            ChatRoom(id: "g-vandon", kind: .group, name: "Tổ Xác nhận & Vận đơn", memberIds: [me.id, "p7", "p1", "p4"], adminIds: [me.id, "p7"], messages: [
                msg("v1", "p7", "Hiện còn \(todayUnconfirmedMsgCount) đơn chờ xác nhận trong ngày, tổ VĐ đang chia nhau gọi dứt điểm trong 15 phút tới ạ.", 38),
                msg("v2", "p7", "Em gắn thẻ đơn #MT90101 (\(mt90101Status)) để đối chiếu mã vận đơn:", 20, card: demoOrderCard),
            ], unread: 1),

            ChatRoom(id: "g-cskh", kind: .group, name: "Đội CSKH & Tái mua VIP", memberIds: [me.id, "p4", "p6"], adminIds: [me.id, "p4"], messages: [
                msg("c1", "p4", "Hôm nay đội CSKH đã gọi \(todayCskhCallsCount) cuộc, chốt \(todayCskhClosedCount) đơn chăm sóc khách cũ (\(todayCskhClosedNetText)) ạ.", 24),
                msg("c2", "p6", "Hồ sơ khách tái mua vụ Đông Xuân:", 18, card: demoCustomerCard),
            ], muted: true),

            ChatRoom(id: "d-p3", kind: .direct, name: "NV Mẫu Hoàng Hùng MKT", memberIds: [me.id, "p3"], messages: [
                msg("m1", "p3", "ROAS toàn hệ thống hôm nay lên \(todayRoasMsgText) rồi anh ơi!", 320, react: ["🔥": [me.id]]),
            ]),
        ]
        return (ppl, rooms + DemoReportBots.rooms(me: me.id, ago: ago))
    }
}
#endif

extension Fmt {
    static func bytes(_ n: Int) -> String {
        if n < 1024 * 1024 { return "\(max(1, Int((Double(n) / 1024).rounded()))) KB" }
        return dec1(Double(n) / 1024 / 1024) + " MB"
    }
    static func dec1(_ n: Double) -> String {
        let r = (n * 10).rounded() / 10
        let i = Int(r)
        let d = Int(((r - Double(i)) * 10).rounded())
        return "\(i),\(d)"
    }
    static func chatDay(_ d: Date) -> String {
        let day = VNDate.string(d)
        if day == VNDate.string(.now) { return "Hôm nay" }
        if day == VNDate.string(VNDate.add(-1)) { return "Hôm qua" }
        return weekday(d)
    }
    /// Thời gian rút gọn chuẩn danh sách hội thoại Zalo iOS: "Vừa xong", "5 phút", "2 giờ", "Hôm qua", "12/12".
    static func chatTime(_ d: Date) -> String {
        let diff = Date.now.timeIntervalSince(d)
        let today = VNDate.string(.now), day = VNDate.string(d)
        if day == today {
            if diff < 60 { return "Vừa xong" }
            if diff < 3600 { return "\(max(1, Int(diff / 60))) phút" }
            if diff < 21600 { return "\(Int(diff / 3600)) giờ" }
            return hm(d)
        }
        if day == VNDate.string(VNDate.add(-1)) { return "Hôm qua" }
        return dm(day)
    }
}
