import SwiftUI

// MARK: - Màn Hình Danh Sách Tin Nhắn Chuẩn Zalo iOS 1:1 (Hệ Màu Xanh Lục Bảo MEGATECH)

struct ChatHome: View {
    @Environment(AuthModel.self) private var auth
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.colorScheme) private var scheme
    @State private var store = ChatStore.shared
    /// Build 21 (C7): đường đi chứa cả phòng chat (String) lẫn trang mở từ thẻ báo cáo (Route).
    @State private var path = NavigationPath()
    @State private var query = ""
    @FocusState private var searchFocused: Bool

    @State private var activeFolder: ChatFolder = .priority
    @State private var unreadOnly = false
    @State private var selectedTag: ChatTag? = nil

    @State private var newGroup = false
    @State private var contacts = false
    @State private var rules = false
    @State private var moreActionRoom: ChatRoom? = nil

    private func fold(_ s: String) -> String {
        s.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
    }

    private var sortedRooms: [ChatRoom] {
        store.rooms.sorted { a, b in
            if a.pinnedRoom != b.pinnedRoom { return a.pinnedRoom }
            if (a.kind == .bot) != (b.kind == .bot) { return a.kind == .bot }
            return a.lastAt > b.lastAt
        }
    }

    private var visibleRooms: [ChatRoom] {
        let base = sortedRooms.filter { !store.hiddenRooms.contains($0.id) }
        return base.filter { r in
            guard store.folder(for: r.id) == activeFolder else { return false }
            if unreadOnly && r.unread == 0 { return false }
            if let tag = selectedTag, store.tag(for: r.id) != tag { return false }
            return true
        }
    }

    private var priorityUnread: Int {
        store.rooms
            .filter { !store.hiddenRooms.contains($0.id) && store.folder(for: $0.id) == .priority && !$0.muted }
            .reduce(0) { $0 + $1.unread }
    }

    private var otherHasUnread: Bool {
        store.rooms.contains { !store.hiddenRooms.contains($0.id) && store.folder(for: $0.id) == .other && $0.unread > 0 }
    }

    private var isSearching: Bool {
        searchFocused || !query.trimmingCharacters(in: .whitespaces).isEmpty
    }

    var body: some View {
        NavigationStack(path: $path) {
            VStack(spacing: 0) {
                zaloTopSearchHeader

                if !isSearching {
                    zaloFolderFilterBar
                    statusBanners
                }

                if isSearching {
                    zaloSearchOverlay
                } else {
                    conversationList
                }
            }
            .background(Color.mtSurfaceCard)
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: String.self) { ChatRoomView(roomId: $0) }
            .appRoutes()
            .sheet(isPresented: $contacts) { ChatContacts() }
            .sheet(isPresented: $newGroup) {
                NewGroupView { id in newGroup = false; if let id { path = NavigationPath([id]) } }
            }
            .sheet(isPresented: $rules) {
                ChatRulesSheet {
                    rules = false
                    Task { await store.acceptRules(); await PushCenter.shared.requestAndRegister() }
                }
            }
            .sheet(item: $moreActionRoom) { room in
                ZaloRoomMoreSheet(room: room)
            }
        }
        // C7: gắn ở NavigationStack để phòng chat đã đẩy vào vẫn đẩy thêm được trang chi tiết.
        .environment(\.chatPushRoute, { route in path.append(route) })
        .onAppear {
            #if DEBUG
            store.refreshDemoSnapshotMessagesIfNeeded()
            #endif
        }
        .task {
            await store.load(me: auth.me)
            openPendingRoom()
            if !ChatRules.accepted {
                rules = true
            } else if ProcessInfo.processInfo.environment["MEGATECH_SHOT"] == nil {
                await PushCenter.shared.requestAndRegister()
            }
        }
        .onChange(of: store.openRoomId, initial: true) { _, _ in openPendingRoom() }
        .onChange(of: store.rooms.count) { _, _ in openPendingRoom() }
        .onChange(of: scenePhase) { old, phase in
            if phase == .active && old != .active {
                Task {
                    await store.handleForeground()
                    openPendingRoom()
                }
            }
        }
    }

    // MARK: 1. Thanh Header Đặc Tràn Đỉnh Tích Hợp Ô Tìm Kiếm + Nút Danh Bạ + Menu "+" Kiểu Zalo

    private var zaloTopSearchHeader: some View {
        HStack(spacing: 10) {
            if isSearching {
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass")
                        .font(.system(size: 15.5, weight: .semibold))
                        .foregroundStyle(.white.opacity(0.92))

                    TextField("", text: $query, prompt: Text("Tìm hội thoại, tin nhắn…").foregroundStyle(.white.opacity(0.75)))
                        .font(.system(size: 15.5))
                        .foregroundStyle(.white)
                        .tint(.white)
                        .focused($searchFocused)
                        .submitLabel(.search)

                    if !query.isEmpty {
                        Button { query = "" } label: {
                            Image(systemName: "xmark.circle.fill")
                                .font(.system(size: 15))
                                .foregroundStyle(.white.opacity(0.8))
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, 11)
                .frame(height: 36)
                .background(Color.white.opacity(0.16), in: RoundedRectangle(cornerRadius: 10, style: .continuous))

                Button("Đóng") {
                    query = ""
                    searchFocused = false
                }
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(.white)
            } else {
                Text("Tin nhắn")
                    .font(.system(size: 21, weight: .bold))
                    .foregroundStyle(.white)

                Spacer(minLength: 8)

                // S2.3 & S11.8: Chỉ giữ 1 biểu tượng kính lúp duy nhất ở thanh trên cùng (bỏ ô Tìm kiếm trùng nhau).
                GlobalSearchHeaderButton(onDarkBar: true)

                Button { contacts = true } label: {
                    Image(systemName: "person.crop.rectangle.stack")
                        .font(.system(size: 19, weight: .medium))
                        .foregroundStyle(.white)
                        .frame(width: 36, height: 36)
                        .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Danh bạ công ty")

                Menu {
                    Button { newGroup = true } label: {
                        Label("Tạo nhóm mới", systemImage: "person.3.fill")
                    }
                    Button { contacts = true } label: {
                        Label("Danh bạ nội bộ", systemImage: "person.crop.circle.badge.checkmark")
                    }
                    Button { searchFocused = true } label: {
                        Label("Lọc hội thoại & tin nhắn", systemImage: "line.3.horizontal.decrease.circle")
                    }
                    if store.unreadTotal > 0 {
                        Divider()
                        Button { store.markAllRead() } label: {
                            Label("Đánh dấu đã đọc tất cả", systemImage: "checkmark.message.fill")
                        }
                    }
                    if !store.hiddenRooms.isEmpty {
                        Divider()
                        Button { store.hiddenRooms = [] } label: {
                            Label("Hiện \(store.hiddenRooms.count) trò chuyện đã ẩn", systemImage: "eye.fill")
                        }
                    }
                } label: {
                    Image(systemName: "plus")
                        .font(.system(size: 21, weight: .medium))
                        .foregroundStyle(.white)
                        .frame(width: 36, height: 36)
                        .contentShape(.rect)
                }
                .accessibilityLabel("Tiện ích mở rộng")
            }
        }
        .padding(.horizontal, 14)
        .padding(.top, 8)
        .padding(.bottom, 10)
        .background(ZaloTheme.headerGradient(scheme).ignoresSafeArea(edges: .top))
    }

    // MARK: 2. Thanh Sub-Tab "Ưu Tiên | Khác" & Bộ Lọc "Chưa Đọc / Phân Loại Thẻ Màu" Kiểu Zalo

    private var zaloFolderFilterBar: some View {
        VStack(spacing: 0) {
            HStack(spacing: 20) {
                folderTabButton(.priority, badgeCount: priorityUnread, showDot: false)
                folderTabButton(.other, badgeCount: 0, showDot: otherHasUnread)

                Spacer()

                if unreadOnly || selectedTag != nil {
                    Button {
                        withAnimation(.snappy(duration: 0.2)) {
                            unreadOnly = false
                            selectedTag = nil
                        }
                    } label: {
                        HStack(spacing: 4) {
                            if let tag = selectedTag {
                                Circle().fill(tag.color).frame(width: 7, height: 7)
                                Text(tag.title)
                            } else {
                                Text("Chưa đọc")
                            }
                            Image(systemName: "xmark")
                                .font(.system(size: 9, weight: .bold))
                        }
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(Palette.mtBrandPrimary)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 4)
                        .background(Palette.mtBrandPrimary.opacity(0.12), in: Capsule())
                    }
                    .buttonStyle(.plain)
                }

                Menu {
                    Button {
                        unreadOnly = false
                        selectedTag = nil
                    } label: {
                        if !unreadOnly && selectedTag == nil {
                            Label("Tất cả tin nhắn", systemImage: "checkmark")
                        } else {
                            Label("Tất cả tin nhắn", systemImage: "tray.full")
                        }
                    }

                    Button {
                        unreadOnly.toggle()
                    } label: {
                        if unreadOnly {
                            Label("Tin nhắn chưa đọc", systemImage: "checkmark")
                        } else {
                            Label("Tin nhắn chưa đọc", systemImage: "envelope.badge")
                        }
                    }

                    Divider()

                    Section("Theo thẻ phân loại") {
                        ForEach(ChatTag.allCases) { tag in
                            Button {
                                selectedTag = (selectedTag == tag) ? nil : tag
                            } label: {
                                Label(tag.title, systemImage: selectedTag == tag ? "checkmark.circle.fill" : "bookmark.fill")
                            }
                        }
                    }
                } label: {
                    Image(systemName: (unreadOnly || selectedTag != nil) ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle((unreadOnly || selectedTag != nil) ? Palette.mtBrandPrimary : Color.mtTextSecondary)
                        .frame(width: 36, height: 36)
                        .contentShape(.rect)
                }
                .accessibilityLabel("Phân loại và lọc tin nhắn")
            }
            .padding(.horizontal, 16)
            .frame(height: 43)
            .background(Color.mtSurfaceCard)

            Divider()
        }
    }

    private func folderTabButton(_ folder: ChatFolder, badgeCount: Int, showDot: Bool) -> some View {
        let active = activeFolder == folder
        return Button {
            withAnimation(.snappy(duration: 0.22)) { activeFolder = folder }
        } label: {
            VStack(spacing: 0) {
                Spacer()
                HStack(spacing: 5) {
                    Text(folder.rawValue)
                        .font(.system(size: 15, weight: active ? .bold : .medium))
                        .foregroundStyle(active ? Palette.mtBrandPrimary : Color.mtTextSecondary)

                    if badgeCount > 0 {
                        Text(badgeCount > 99 ? "99+" : "\(badgeCount)")
                            .font(.system(size: 11, weight: .bold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 5)
                            .frame(minWidth: 17, minHeight: 17)
                            .background(Color(hex: 0xEF4444), in: Capsule())
                    } else if showDot {
                        Circle()
                            .fill(Color(hex: 0xEF4444))
                            .frame(width: 7, height: 7)
                    }
                }
                Spacer()
                Capsule()
                    .fill(active ? Palette.mtBrandPrimary : .clear)
                    .frame(height: 2.5)
            }
            .frame(height: 43)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder private var statusBanners: some View {
        if let p = store.problem {
            HStack(spacing: 8) {
                Image(systemName: "wifi.exclamationmark")
                Text(p).lineLimit(1)
                Spacer()
            }
            .font(.system(size: 12.5, weight: .medium))
            .foregroundStyle(Color.mtDangerInk)
            .padding(.horizontal, 14)
            .padding(.vertical, 7)
            .background(Color.mtDangerBg)
        }
    }

    // MARK: 3. Danh Sách Hội Thoại Với Thao Tác Vuốt 3 Ô Chuẩn Zalo ("Thêm · Ghim · Ẩn")

    private var conversationList: some View {
        List {
            if visibleRooms.isEmpty {
                VStack(spacing: 12) {
                    if let p = store.problem, store.rooms.isEmpty {
                        Image(systemName: "bubble.left.and.exclamationmark.bubble.right")
                            .font(.system(size: 38))
                            .foregroundStyle(Palette.mtBrandPrimary.opacity(0.75))
                        Text("Chưa mở kết nối Tin nhắn nội bộ")
                            .font(.system(size: 15, weight: .bold))
                            .foregroundStyle(Palette.ink)
                        Text(p)
                            .font(.system(size: 13))
                            .foregroundStyle(Color.mtTextSecondary)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 28)
                        Button {
                            Task {
                                store.loaded = false
                                await store.load(me: auth.me)
                            }
                        } label: {
                            Label("Thử kết nối lại", systemImage: "arrow.clockwise")
                                .font(.system(size: 13.5, weight: .bold))
                                .foregroundStyle(.white)
                                .padding(.horizontal, 16)
                                .padding(.vertical, 9)
                                .background(Palette.mtBrandPrimary, in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .padding(.top, 2)
                    } else {
                        Image(systemName: activeFolder == .other ? "tray" : "bubble.left.and.bubble.right")
                            .font(.system(size: 36))
                            .foregroundStyle(Color.mtTextSecondary.opacity(0.5))
                        Text(activeFolder == .other ? "Chưa có hội thoại nào trong mục Khác" : "Không có cuộc trò chuyện khớp bộ lọc")
                            .font(.system(size: 14.5, weight: .medium))
                            .foregroundStyle(Color.mtTextSecondary)
                        if activeFolder == .other {
                            Text("Vuốt trái một cuộc trò chuyện ở mục Ưu tiên › chọn Thêm › Chuyển sang Khác để tách nhóm ít quan trọng.")
                                .font(.system(size: 12.5))
                                .foregroundStyle(Color.mtTextSecondary.opacity(0.8))
                                .multilineTextAlignment(.center)
                                .padding(.horizontal, 28)
                        }
                    }
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 64)
                .listRowSeparator(.hidden)
                .listRowBackground(Color.clear)
            } else {
                ForEach(visibleRooms) { r in
                    ZStack {
                        NavigationLink(value: r.id) { EmptyView() }.opacity(0)
                        ChatRow(room: r)
                    }
                    .listRowInsets(EdgeInsets(top: 0, leading: 14, bottom: 0, trailing: 14))
                    .listRowBackground(r.pinnedRoom ? ZaloTheme.pinnedRowFill(scheme) : Color.mtSurfaceCard)
                    .alignmentGuide(.listRowSeparatorLeading) { _ in 66 }
                    .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                        Button(role: .destructive) {
                            store.hideRoom(r.id)
                        } label: {
                            Label("Ẩn", systemImage: "trash")
                        }
                        .tint(Color(hex: 0xEF4444))

                        Button {
                            store.togglePinRoom(r.id)
                        } label: {
                            Label(r.pinnedRoom ? "Bỏ ghim" : "Ghim", systemImage: r.pinnedRoom ? "pin.slash.fill" : "pin.fill")
                        }
                        .tint(Palette.mtBrandPrimary)

                        Button {
                            moreActionRoom = r
                        } label: {
                            Label("Thêm", systemImage: "ellipsis")
                        }
                        .tint(Color(hex: 0x64748B))
                    }
                    .swipeActions(edge: .leading, allowsFullSwipe: true) {
                        if r.unread > 0 {
                            Button { store.markRead(r.id) } label: {
                                Label("Đã đọc", systemImage: "envelope.open.fill")
                            }
                            .tint(Color(hex: 0x0284C7))
                        } else {
                            Button { store.markUnread(r.id) } label: {
                                Label("Chưa đọc", systemImage: "envelope.badge.fill")
                            }
                            .tint(Color(hex: 0x0284C7))
                        }
                    }
                    .contextMenu {
                        Button { store.togglePinRoom(r.id) } label: {
                            Label(r.pinnedRoom ? "Bỏ ghim trò chuyện" : "Ghim trò chuyện", systemImage: r.pinnedRoom ? "pin.slash" : "pin")
                        }
                        Button { store.toggleMute(r.id) } label: {
                            Label(r.muted ? "Bật thông báo" : "Tắt thông báo", systemImage: r.muted ? "bell" : "bell.slash")
                        }
                        Button {
                            let next: ChatFolder = store.folder(for: r.id) == .priority ? .other : .priority
                            store.setFolder(next, for: r.id)
                        } label: {
                            Label(store.folder(for: r.id) == .priority ? "Chuyển sang mục Khác" : "Chuyển về Ưu tiên", systemImage: "folder")
                        }
                        Menu("Phân loại thẻ màu") {
                            ForEach(ChatTag.allCases) { tag in
                                Button { store.setTag(tag, for: r.id) } label: {
                                    Label(tag.title, systemImage: store.tag(for: r.id) == tag ? "checkmark" : "bookmark.fill")
                                }
                            }
                            if store.tag(for: r.id) != nil {
                                Divider()
                                Button(role: .destructive) { store.setTag(nil, for: r.id) } label: {
                                    Label("Bỏ thẻ phân loại", systemImage: "xmark.circle")
                                }
                            }
                        }
                        if r.unread > 0 {
                            Button { store.markRead(r.id) } label: { Label("Đánh dấu đã đọc", systemImage: "envelope.open") }
                        } else {
                            Button { store.markUnread(r.id) } label: { Label("Đánh dấu chưa đọc", systemImage: "envelope.badge") }
                        }
                        Button { store.hideRoom(r.id) } label: { Label("Ẩn trò chuyện", systemImage: "eye.slash") }
                        if r.kind == .group && !r.teamRoom {
                            Button(role: .destructive) { store.leave(r.id) } label: { Label("Rời nhóm", systemImage: "rectangle.portrait.and.arrow.right") }
                        }
                    }
                }
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .refreshable { await store.refreshAll() }
    }

    // MARK: 4. Giao Diện Tìm Kiếm Toàn Cục Tức Thì Kiểu Zalo (Tìm Liên Hệ, Nhóm & Nội Dung Tin Nhắn)

    private var zaloSearchOverlay: some View {
        let k = fold(query.trimmingCharacters(in: .whitespaces))
        let matchedRooms = k.isEmpty ? Array(sortedRooms.prefix(8)) : sortedRooms.filter { fold($0.name).contains(k) }
        let matchedPeople = k.isEmpty ? [] : store.people.filter { fold($0.name + " " + $0.team).contains(k) }
        let matchedMessages = k.isEmpty ? [] : store.search(query)

        return List {
            if !matchedRooms.isEmpty {
                Section(k.isEmpty ? "Tìm gần đây / Hội thoại ghim" : "Nhóm & Trò chuyện (\(matchedRooms.count))") {
                    ForEach(matchedRooms) { r in
                        Button {
                            searchFocused = false
                            query = ""
                            path = NavigationPath([r.id])
                        } label: {
                            HStack(spacing: 12) {
                                ZaloRoomAvatarView(room: r, size: 42)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(r.name)
                                        .font(.system(size: 15.5, weight: .semibold))
                                        .foregroundStyle(Color.mtTextPrimary)
                                    Text(r.kind == .group ? "\(r.memberIds.count) thành viên" : r.kind == .bot ? "Kênh hệ thống" : "Trò chuyện cá nhân")
                                        .font(.system(size: 12.5))
                                        .foregroundStyle(Color.mtTextSecondary)
                                }
                                Spacer()
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            if !matchedPeople.isEmpty {
                Section("Đồng nghiệp trong danh bạ (\(matchedPeople.count))") {
                    ForEach(matchedPeople) { p in
                        Button {
                            Task {
                                if let rid = await store.directRoom(with: p) {
                                    searchFocused = false
                                    query = ""
                                    path = NavigationPath([rid])
                                }
                            }
                        } label: {
                            PersonRow(p: p)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            if !matchedMessages.isEmpty {
                Section("Tin nhắn khớp nội dung (\(matchedMessages.count))") {
                    ForEach(matchedMessages.prefix(30), id: \.msg.id) { hit in
                        Button {
                            searchFocused = false
                            query = ""
                            path = NavigationPath([hit.room.id])
                        } label: {
                            HStack(alignment: .top, spacing: 11) {
                                ZaloRoomAvatarView(room: hit.room, size: 40)
                                VStack(alignment: .leading, spacing: 3) {
                                    HStack {
                                        Text(hit.room.name)
                                            .font(.system(size: 14.5, weight: .semibold))
                                            .foregroundStyle(Color.mtTextPrimary)
                                            .lineLimit(1)
                                        Spacer()
                                        Text(Fmt.chatTime(hit.msg.at))
                                            .font(.system(size: 11.5))
                                            .foregroundStyle(Color.mtTextSecondary)
                                    }
                                    Text("\(store.name(hit.msg.senderId)): \(hit.msg.card?.previewText ?? ChatRichCard.parse(hit.msg.text)?.previewText ?? hit.msg.text)")
                                        .font(.system(size: 13))
                                        .foregroundStyle(Color.mtTextSecondary)
                                        .lineLimit(2)
                                }
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            if !k.isEmpty && matchedRooms.isEmpty && matchedPeople.isEmpty && matchedMessages.isEmpty {
                ContentUnavailableView("Không tìm thấy kết quả", systemImage: "magnifyingglass", description: Text("Thử tìm bằng từ khoá khác hoặc tên đồng nghiệp không dấu."))
                    .listRowSeparator(.hidden)
            }
        }
        .listStyle(.plain)
    }

    private func openPendingRoom() {
        if store.openRoomId == "__root__" {
            path = NavigationPath()
            store.openRoomId = nil
            return
        }
        if let id = store.openRoomId, store.index(id) != nil {
            store.hiddenRooms.remove(id)
            path = NavigationPath([id])
            store.openRoomId = nil
        }
    }
}

// MARK: - Avatar Cá Nhân, OA Hệ Thống & Cluster Avatar Ghép 4 Ô Nhóm Chuẩn Zalo iOS

struct ChatAvatar: View {
    let text: String
    var seed: String = ""
    var bot = false
    var size: CGFloat = 48
    var showOnline = false

    var body: some View {
        let pair = ZaloTheme.avatarColors(for: seed.isEmpty ? text : seed)
        ZStack(alignment: .bottomTrailing) {
            Group {
                if bot {
                    ZStack {
                        Circle()
                            .fill(
                                LinearGradient(
                                    colors: [Color(hex: 0x0C6349), Color(hex: 0x16936E)],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                )
                            )
                        Image(systemName: "chart.bar.doc.horizontal.fill")
                            .font(.system(size: size * 0.40, weight: .semibold))
                            .foregroundStyle(.white)
                    }
                } else {
                    ZStack {
                        Circle().fill(pair.bg.opacity(0.18))
                        Circle().strokeBorder(pair.bg.opacity(0.32), lineWidth: 1)
                        Text(text)
                            .font(.system(size: size * 0.34, weight: .bold, design: .rounded))
                            .foregroundStyle(pair.bg)
                    }
                }
            }
            .frame(width: size, height: size)

            if bot {
                Image(systemName: "checkmark.seal.fill")
                    .font(.system(size: max(12, size * 0.30)))
                    .foregroundStyle(Color(hex: 0xF59E0B), .white)
                    .offset(x: 2, y: 2)
            } else if showOnline {
                Circle()
                    .fill(Color(hex: 0x10B981))
                    .frame(width: max(10, size * 0.23), height: max(10, size * 0.23))
                    .overlay { Circle().stroke(Color.mtSurfaceCard, lineWidth: 2) }
                    .offset(x: 1, y: 1)
            }
        }
    }
}

/// Avatar phòng tự động chọn: Cluster 2×2 kiểu nhóm Zalo khi là Group >= 3 người, Avatar Online cho 1-1, OA Badge cho Hệ thống.
struct ZaloRoomAvatarView: View {
    let room: ChatRoom
    var size: CGFloat = 52
    @State private var store = ChatStore.shared

    var body: some View {
        if room.kind == .bot, ReportBot.isReportBot(room.bot) {
            ReportBotAvatar(bot: room.bot, size: size)
        } else if room.kind == .bot {
            ChatAvatar(text: "HT", seed: room.id, bot: true, size: size)
        } else if room.kind == .group && room.memberIds.count >= 3 {
            let mini = size * 0.47
            let members = room.memberIds.prefix(3).map { uid -> (String, String) in
                let p = store.person(uid)
                let name = p?.name ?? room.memberNames[uid] ?? uid
                let initStr = p?.initials ?? String(name.prefix(2)).uppercased()
                return (initStr, uid)
            }
            let extraCount = room.memberIds.count
            VStack(spacing: size * 0.04) {
                HStack(spacing: size * 0.04) {
                    miniCircle(members.indices.contains(0) ? members[0] : ("N1", "1"), diameter: mini)
                    miniCircle(members.indices.contains(1) ? members[1] : ("N2", "2"), diameter: mini)
                }
                HStack(spacing: size * 0.04) {
                    miniCircle(members.indices.contains(2) ? members[2] : ("N3", "3"), diameter: mini)
                    ZStack {
                        Circle().fill(Color.mtSurfaceCell)
                        Circle().strokeBorder(Color.mtCardBorder, lineWidth: 0.8)
                        Text("\(min(99, extraCount))")
                            .font(.system(size: mini * 0.42, weight: .bold, design: .rounded))
                            .foregroundStyle(Color.mtTextSecondary)
                    }
                    .frame(width: mini, height: mini)
                }
            }
            .frame(width: size, height: size)
        } else {
            let peerId = room.memberIds.first { $0 != store.me.id } ?? room.id
            ChatAvatar(text: room.initials, seed: peerId, bot: false, size: size, showOnline: store.isPersonOnline(peerId, in: room))
        }
    }

    private func miniCircle(_ item: (String, String), diameter: CGFloat) -> some View {
        let pair = ZaloTheme.avatarColors(for: item.1)
        return ZStack {
            Circle().fill(pair.bg.opacity(0.20))
            Text(item.0)
                .font(.system(size: diameter * 0.38, weight: .bold, design: .rounded))
                .foregroundStyle(pair.bg)
        }
        .frame(width: diameter, height: diameter)
    }
}

// MARK: - Một Dòng Hội Thoại Chuẩn Từng Chi Tiết Zalo iOS

struct ChatRow: View {
    let room: ChatRoom
    @State private var store = ChatStore.shared

    var body: some View {
        let tag = store.tag(for: room.id)
        let mention = store.hasUnreadMention(in: room)
        let draft = store.drafts[room.id]

        HStack(spacing: 13) {
            ZaloRoomAvatarView(room: room, size: 52)

            VStack(alignment: .leading, spacing: 4) {
                // Dòng 1: Thẻ phân loại màu + Tên phòng + Icon tắt chuông + Giờ tin cuối
                HStack(alignment: .center, spacing: 5) {
                    if let tag {
                        Image(systemName: "bookmark.fill")
                            .font(.system(size: 11, weight: .bold))
                            .foregroundStyle(tag.color)
                    }
                    Text(room.name)
                        .font(.system(size: 16.5, weight: room.unread > 0 ? .bold : .medium))
                        .foregroundStyle(Color.mtTextPrimary)
                        .lineLimit(1)

                    if room.muted {
                        Image(systemName: "bell.slash.fill")
                            .font(.system(size: 11))
                            .foregroundStyle(Color.mtTextSecondary.opacity(0.75))
                    }

                    Spacer(minLength: 6)

                    if room.pinnedRoom {
                        Image(systemName: "pin.fill")
                            .font(.system(size: 10))
                            .rotationEffect(.degrees(45))
                            .foregroundStyle(Color.mtTextSecondary.opacity(0.7))
                    }

                    if let last = room.messages.last {
                        Text(Fmt.chatTime(last.at))
                            .font(.system(size: 12.5, weight: room.unread > 0 ? .semibold : .regular))
                            .foregroundStyle(room.unread > 0 && !room.muted ? Palette.mtBrandPrimary : Color.mtTextSecondary)
                    }
                }

                // Dòng 2: [Bản nháp] / [Có nhắc bạn] / Đang nhập... / Nội dung tin cuối + Badge số chưa đọc
                HStack(alignment: .center, spacing: 8) {
                    previewLine(draft: draft, mention: mention)
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)

                    trailingStatus
                }
            }
        }
        .padding(.vertical, 10)
        .contentShape(.rect)
    }

    @ViewBuilder private func previewLine(draft: String?, mention: Bool) -> some View {
        if !room.typing.isEmpty {
            let typer = store.name(room.typing[0]).split(separator: " ").last.map(String.init) ?? "Ai đó"
            Text("\(typer) đang nhập...")
                .font(.system(size: 14, weight: .medium))
                .foregroundStyle(Palette.mtBrandPrimary)
        } else if let d = draft, !d.isEmpty {
            (Text("[Bản nháp] ").foregroundStyle(Color(hex: 0xEF4444)).fontWeight(.semibold)
             + Text(d).foregroundStyle(Color.mtTextSecondary))
                .font(.system(size: 14))
        } else if mention {
            (Text("[Có nhắc bạn] ").foregroundStyle(Color(hex: 0xEF4444)).fontWeight(.semibold)
             + Text(rawPreviewText).foregroundStyle(Color.mtTextPrimary).fontWeight(.medium))
                .font(.system(size: 14))
        } else {
            Text(rawPreviewText)
                .font(.system(size: 14, weight: room.unread > 0 ? .semibold : .regular))
                .foregroundStyle(room.unread > 0 ? Color.mtTextPrimary : Color.mtTextSecondary)
        }
    }

    @ViewBuilder private var trailingStatus: some View {
        if room.unread > 0 {
            if room.muted {
                Circle()
                    .fill(Color(hex: 0x94A3B8))
                    .frame(width: 9, height: 9)
            } else {
                Text(room.unread > 5 ? "5+" : "\(room.unread)")
                    .font(.system(size: 11.5, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(.white)
                    .padding(.horizontal, 6)
                    .frame(minWidth: 20, minHeight: 20)
                    .background(Color(hex: 0xEF4444), in: Capsule())
            }
        } else if let last = room.messages.last, last.senderId == store.me.id, !last.recalled {
            Text(last.state == .seen ? "✓✓" : last.state == .sent ? "✓" : last.state == .failed ? "!" : "…")
                .font(.system(size: 11, weight: .bold))
                .foregroundStyle(last.state == .failed ? Color(hex: 0xEF4444) : last.state == .seen ? Palette.mtBrandPrimary : Color.mtTextSecondary)
        }
    }

    private var rawPreviewText: String {
        guard let m = room.messages.last else { return "Chưa có tin nhắn" }
        let shortSender = (m.senderName ?? store.name(in: room, m.senderId)).split(separator: " ").last.map(String.init) ?? ""
        let who = m.senderId == store.me.id ? "Bạn: " : (room.kind == .group && !m.isBot && !shortSender.isEmpty ? "\(shortSender): " : "")
        if m.recalled { return who + "Tin nhắn đã được thu hồi" }
        if let card = m.card { return who + (m.text.isEmpty ? card.previewText : "\(card.previewText) · \(m.text)") }
        if let rich = ChatRichCard.parse(m.text) { return who + rich.previewText }
        if let a = m.attachment {
            switch a.kind {
            case .image: return who + "[Hình ảnh]"
            case .voice:
                let dur = ChatVoiceMeta.formatDuration(a.durationSec ?? ChatVoiceMeta.parseSeconds(from: a.name) ?? 6)
                return who + "[Tin nhắn thoại \(dur)]"
            case .file: return who + "[File] \(a.name)"
            }
        }
        return who + m.text
    }
}

// MARK: - Sheet "Thêm (•••)" Khi Vuốt Hội Thoại Chuẩn Zalo (Tắt Thông Báo Theo Giờ, Phân Loại Thẻ, Ưu Tiên/Khác)

struct ZaloRoomMoreSheet: View {
    let room: ChatRoom
    @Environment(\.dismiss) private var dismiss
    @State private var store = ChatStore.shared

    var body: some View {
        NavigationStack {
            List {
                Section {
                    HStack(spacing: 12) {
                        ZaloRoomAvatarView(room: room, size: 46)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(room.name).font(.system(size: 16, weight: .bold))
                            Text(store.folder(for: room.id) == .priority ? "Đang ở mục Ưu tiên" : "Đang ở mục Khác")
                                .font(.system(size: 12.5))
                                .foregroundStyle(Color.mtTextSecondary)
                        }
                    }
                }

                Section("Thông báo (kiểu Zalo)") {
                    if room.muted {
                        Button {
                            store.muteWithLabel(room.id, label: nil)
                            dismiss()
                        } label: {
                            Label("Bật lại thông báo", systemImage: "bell.fill")
                        }
                    } else {
                        ForEach(["Trong 1 giờ", "Trong 4 giờ", "Cho đến 8:00 sáng", "Cho đến khi mở lại"], id: \.self) { opt in
                            Button {
                                store.muteWithLabel(room.id, label: opt)
                                dismiss()
                            } label: {
                                Label("Tắt thông báo · \(opt)", systemImage: "bell.slash")
                            }
                        }
                    }
                }

                Section("Phân loại thẻ màu") {
                    ForEach(ChatTag.allCases) { tag in
                        Button {
                            store.setTag(store.tag(for: room.id) == tag ? nil : tag, for: room.id)
                            dismiss()
                        } label: {
                            HStack {
                                Image(systemName: "bookmark.fill").foregroundStyle(tag.color)
                                Text(tag.title).foregroundStyle(Color.mtTextPrimary)
                                Spacer()
                                if store.tag(for: room.id) == tag {
                                    Image(systemName: "checkmark").fontWeight(.bold).foregroundStyle(Palette.mtBrandPrimary)
                                }
                            }
                        }
                    }
                }

                Section("Quản lý hội thoại") {
                    Button {
                        let next: ChatFolder = store.folder(for: room.id) == .priority ? .other : .priority
                        store.setFolder(next, for: room.id)
                        dismiss()
                    } label: {
                        Label(store.folder(for: room.id) == .priority ? "Chuyển sang tab Khác" : "Chuyển về tab Ưu tiên", systemImage: "arrow.left.arrow.right.square")
                    }

                    Button {
                        store.togglePinRoom(room.id)
                        dismiss()
                    } label: {
                        Label(room.pinnedRoom ? "Bỏ ghim hội thoại" : "Ghim lên đầu danh sách", systemImage: room.pinnedRoom ? "pin.slash" : "pin")
                    }

                    Button {
                        store.hideRoom(room.id)
                        dismiss()
                    } label: {
                        Label("Ẩn cuộc trò chuyện", systemImage: "eye.slash")
                            .foregroundStyle(Color(hex: 0xEF4444))
                    }
                }
            }
            .navigationTitle("Tuỳ chọn nhanh")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Đóng") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}

/// Nội quy nhắn tin lần đầu mở (luật 91/2025; Apple 1.2).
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
                        Text("• Xem thêm ở Chính sách bảo mật. Bạn có thể xoá tài khoản ở Khác › Xoá tài khoản.")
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
