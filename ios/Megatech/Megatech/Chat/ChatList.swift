import SwiftUI

/// Tab "Tin nhắn": ô tìm, danh sách phòng (ghim lên đầu, mới nhất trước), số chưa đọc, nút tạo nhóm.
struct ChatHome: View {
    @Environment(AuthModel.self) private var auth
    @Environment(\.scenePhase) private var scenePhase
    @State private var store = ChatStore.shared
    @State private var path: [String] = []
    @State private var query = ""
    @State private var newGroup = false
    @State private var rules = false
    /// Danh bạ (giao diện 2.0): nút trên thanh đầu tab Tin nhắn thay cho ô Danh bạ cũ ở thanh dưới.
    @State private var contacts = false

    private var sorted: [ChatRoom] {
        // Phòng Hệ thống (báo cáo) luôn ở đầu, rồi phòng ghim, rồi mới nhất.
        store.rooms.sorted { a, b in
            if (a.kind == .bot) != (b.kind == .bot) { return a.kind == .bot }
            return a.pinnedRoom != b.pinnedRoom ? a.pinnedRoom : a.lastAt > b.lastAt
        }
    }
    private var filtered: [ChatRoom] {
        let k = fold(query)
        return k.isEmpty ? sorted.filter { !store.hiddenRooms.contains($0.id) } : sorted.filter { fold($0.name).contains(k) }
    }
    private func fold(_ s: String) -> String { s.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN")) }

    var body: some View {
        NavigationStack(path: $path) {
            List {
                if let p = store.problem {
                    Text(p).mtFont(.caption).foregroundStyle(Color.mtDangerInk).listRowBackground(Color.mtDangerBg)
                }
                if store.demo {
                    Text("Máy chủ chat chưa bật: đang xem bằng tin nhắn ảo.").mtFont(.caption).foregroundStyle(Color.mtWarningInk)
                        .listRowBackground(Color.mtWarningBg)
                }
                ForEach(filtered) { r in
                    // Không mũi tên ">" kiểu màn Cài đặt: lớp NavigationLink trong suốt dưới dòng chat.
                    ZStack { NavigationLink(value: r.id) { EmptyView() }.opacity(0); ChatRow(room: r) }
                        .swipeActions(edge: .trailing) {
                            Button { store.toggleMute(r.id) } label: { Label(r.muted ? "Bật tiếng" : "Tắt tiếng", systemImage: r.muted ? "bell" : "bell.slash") }.tint(.gray)
                            Button { store.togglePinRoom(r.id) } label: { Label(r.pinnedRoom ? "Bỏ ghim" : "Ghim", systemImage: r.pinnedRoom ? "pin.slash" : "pin") }.tint(Color.mtBrandPrimary)
                        }
                        .contextMenu {
                            Button { store.togglePinRoom(r.id) } label: { Label(r.pinnedRoom ? "Bỏ ghim" : "Ghim", systemImage: r.pinnedRoom ? "pin.slash" : "pin") }
                            Button { store.toggleMute(r.id) } label: { Label(r.muted ? "Bật thông báo" : "Tắt thông báo", systemImage: r.muted ? "bell" : "bell.slash") }
                            if r.unread > 0 { Button { store.markRead(r.id) } label: { Label("Đánh dấu đã đọc", systemImage: "envelope.open") } }
                            else { Button { store.markUnread(r.id) } label: { Label("Đánh dấu chưa đọc", systemImage: "envelope.badge") } }
                            Button { store.hideRoom(r.id) } label: { Label("Ẩn trò chuyện", systemImage: "eye.slash") }
                            if r.kind == .group && !r.teamRoom { Button(role: .destructive) { store.leave(r.id) } label: { Label("Rời nhóm", systemImage: "rectangle.portrait.and.arrow.right") } }
                        }
                        .swipeActions(edge: .leading) {
                            if r.unread > 0 { Button { store.markRead(r.id) } label: { Label("Đã đọc", systemImage: "envelope.open") }.tint(.blue) }
                            else { Button { store.markUnread(r.id) } label: { Label("Chưa đọc", systemImage: "envelope.badge") }.tint(.blue) }
                        }
                }
                if !query.isEmpty {
                    let hits = store.search(query)
                    if !hits.isEmpty {
                        Section("Tin nhắn") {
                            ForEach(hits.prefix(30), id: \.msg.id) { h in
                                NavigationLink(value: h.room.id) {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(h.room.name).mtFont(.cardHeader).foregroundStyle(Color.mtTextPrimary)
                                        Text("\(store.name(h.msg.senderId)): \(h.msg.text)").mtFont(.caption).foregroundStyle(Color.mtTextSecondary).lineLimit(2)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            .listStyle(.plain)
            .safeAreaInset(edge: .bottom) {
                if !store.hiddenRooms.isEmpty && query.isEmpty {
                    Button("Hiện \(store.hiddenRooms.count) trò chuyện đã ẩn") { store.hiddenRooms = [] }
                        .font(.system(size: 13)).foregroundStyle(Color.mtTextSecondary).padding(8)
                }
            }
            .searchable(text: $query, prompt: "Tìm người, nhóm, tin nhắn")
            .navigationTitle("Tin nhắn")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { contacts = true } label: { Image(systemName: "person.2") }.accessibilityLabel("Danh bạ")
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button { newGroup = true } label: { Image(systemName: "square.and.pencil") }.accessibilityLabel("Tạo nhóm")
                }
            }
            .navigationDestination(for: String.self) { ChatRoomView(roomId: $0) }
            .sheet(isPresented: $contacts) { ChatContacts() }
            .sheet(isPresented: $newGroup) {
                NewGroupView { id in newGroup = false; if let id { path = [id] } }
            }
            .sheet(isPresented: $rules) { ChatRulesSheet { rules = false; Task { await store.acceptRules(); await PushCenter.shared.requestAndRegister() } } }
            .refreshable { await store.refreshAll() }
        }
        .task {
            await store.load(me: auth.me)
            openPendingRoom()
            if !ChatRules.accepted { rules = true } else { await PushCenter.shared.requestAndRegister() }
        }
        .onChange(of: store.openRoomId, initial: true) { _, _ in
            openPendingRoom()
        }
        .onChange(of: store.rooms.count) { _, _ in
            openPendingRoom()
        }
        .onChange(of: scenePhase) { old, phase in
            if phase == .active && old != .active {
                Task {
                    await store.handleForeground()
                    openPendingRoom()
                }
            }
        }
    }

    private func openPendingRoom() {
        if let id = store.openRoomId, store.index(id) != nil {
            store.hiddenRooms.remove(id)
            path = [id]
            store.openRoomId = nil
        }
    }
}

struct ChatAvatar: View {
    let text: String
    var bot = false
    var size: CGFloat = 46
    var body: some View {
        Group {
            if bot { Image(systemName: "chart.bar.doc.horizontal.fill").font(.system(size: size * 0.4, weight: .semibold)).foregroundStyle(.white) }
            else { Text(text).font(.system(size: size * 0.34, weight: .bold)) }
        }
        .foregroundStyle(Color.mtBrandPrimary)
        .frame(width: size, height: size).background(bot ? Color.mtBrandPrimary : Color.mtSuccessBg, in: .circle)
    }
}

struct ChatRow: View {
    let room: ChatRoom
    @State private var store = ChatStore.shared
    var body: some View {
        HStack(spacing: 12) {
            ChatAvatar(text: room.initials, bot: room.kind == .bot)
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 4) {
                    Text(room.name).font(.system(size: 16, weight: room.unread > 0 ? .bold : .semibold)).foregroundStyle(Color.mtTextPrimary).lineLimit(1)
                    if room.pinnedRoom { Image(systemName: "pin.fill").font(.system(size: 10)).foregroundStyle(Color.mtTextSecondary) }
                    if room.muted { Image(systemName: "bell.slash.fill").font(.system(size: 10)).foregroundStyle(Color.mtTextSecondary) }
                }
                if room.typing.isEmpty, let d = store.drafts[room.id], !d.isEmpty {
                    (Text("Bản nháp: ").foregroundStyle(Color.mtDangerInk) + Text(d).foregroundStyle(Color.mtTextSecondary)).font(.system(size: 14)).lineLimit(1)
                } else {
                    Text(preview).font(.system(size: 14, weight: room.unread > 0 ? .semibold : .regular))
                        .foregroundStyle(!room.typing.isEmpty ? Color.mtBrandPrimary : room.unread > 0 ? Color.mtTextPrimary : Color.mtTextSecondary).lineLimit(1)
                }
            }
            Spacer(minLength: 4)
            VStack(alignment: .trailing, spacing: 5) {
                if let last = room.messages.last { Text(Fmt.chatTime(last.at)).font(.system(size: 12)).foregroundStyle(Color.mtTextSecondary) }
                if room.unread > 0 {
                    Text(room.unread > 99 ? "99+" : "\(room.unread)").font(.system(size: 12, weight: .bold)).foregroundStyle(.white)
                        .padding(.horizontal, 6).frame(minWidth: 20, minHeight: 20).background(room.muted ? Color.gray : Color.red, in: .capsule)
                }
            }
        }
        .padding(.vertical, 4)
    }
    private var preview: String {
        if !room.typing.isEmpty { return "\(store.name(room.typing[0]).split(separator: " ").last.map(String.init) ?? "") đang soạn tin…" }
        guard let m = room.messages.last else { return "Chưa có tin nhắn" }
        let who = m.senderId == store.me.id ? "Bạn: " : room.kind == .group && !m.isBot ? "\(store.name(m.senderId).split(separator: " ").last.map(String.init) ?? ""): " : ""
        if m.recalled { return who + "Tin nhắn đã thu hồi" }
        if let a = m.attachment { return who + (a.kind == .image ? "[Ảnh]" : "[File] \(a.name)") }
        return who + m.text
    }
}

/// Nội quy nhắn tin lần đầu mở (luật 91/2025; Apple 1.2). Đồng ý mới dùng được chat.
struct ChatRulesSheet: View {
    let agree: () -> Void
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Nội quy nhắn tin MEGATECH").font(.title3.bold())
                    Group {
                        Text("• Chat trong app dùng cho công việc. Không gửi nội dung xúc phạm, quấy rối, đồi truỵ, lừa đảo hay vi phạm pháp luật.")
                        Text("• Tin nhắn và file được công ty lưu trên máy chủ của công ty để phục vụ công việc, mã hoá khi truyền.")
                        Text("• Không ai đọc tin riêng của người khác, kể cả chủ hệ thống. Chỉ tin bị báo cáo mới được người quản trị xem để xử lý.")
                        Text("• Bạn có thể báo cáo tin nhắn xấu (nhấn giữ tin › Báo cáo) và chặn người làm phiền. Người vi phạm có thể bị khoá chat.")
                        Text("• Không chia sẻ số liệu, thông tin khách hàng ra ngoài công ty.")
                        Text("• Xem thêm ở Chính sách bảo mật. Bạn có thể xoá tài khoản ở Cá nhân › Xoá tài khoản.")
                    }.mtFont(.body).foregroundStyle(Color.mtTextPrimary)
                    Link("Chính sách bảo mật", destination: API.privacyURL).mtFont(.caption).underline()
                }.padding(20)
            }
            .safeAreaInset(edge: .bottom) {
                Button { ChatRules.accepted = true; agree() } label: {
                    Text("Tôi đồng ý").font(.headline).foregroundStyle(Palette.onFill).frame(maxWidth: .infinity).padding(.vertical, 15)
                        .background(Color.mtBrandPrimary, in: .rect(cornerRadius: 14))
                }.buttonStyle(.plain).padding(16).background(.bar)
            }
        }
        .interactiveDismissDisabled()
    }
}
