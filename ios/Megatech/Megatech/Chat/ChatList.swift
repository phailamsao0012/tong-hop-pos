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
    /// Bản 23 (D4): thanh lọc Tất cả / Chưa đọc / Người / Bot (thay Ưu tiên / Khác; mục Khác thành dòng cuối danh sách).
    @State private var loc: ChatLoc = .all
    @State private var selectedTag: ChatTag? = nil

    @State private var newGroup = false
    @State private var contacts = false
    @State private var rules = false
    @State private var moreActionRoom: ChatRoom? = nil
    /// Bản 23 (B): hàng đang hé lần đầu (gợi ý vuốt).
    @State private var heId: String?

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
            if !loc.chua(r) { return false }
            if let tag = selectedTag, store.tag(for: r.id) != tag { return false }
            return true
        }
    }

    private var priorityUnread: Int {
        store.rooms
            .filter { !store.hiddenRooms.contains($0.id) && store.folder(for: $0.id) == .priority && !$0.muted }
            .reduce(0) { $0 + $1.unread }
    }

    /// Số hội thoại đang nằm ở mục Khác (không tính đã ẩn).
    private var otherCount: Int {
        store.rooms.filter { !store.hiddenRooms.contains($0.id) && store.folder(for: $0.id) == .other }.count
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
                        .overlay(alignment: .bottomTrailing) { soanTinButton }
                }
            }
            .background { NenTren() }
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
        #if DEBUG
        // Lượt chụp ảnh (số ảo): MEGATECH_DBG_TIM_TN=<chữ> mở sẵn ô tìm trong Tin nhắn với chữ đó.
        .task { if let q = ProcessInfo.processInfo.environment["MEGATECH_DBG_TIM_TN"] { query = q } }
        #endif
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
                    Ico("magnifyingglass")
                        .coChu(15.5, .semibold)
                        .foregroundStyle(Palette.muted)

                    TextField("", text: $query, prompt: Text("Tìm hội thoại, tin nhắn…").foregroundStyle(Palette.muted))
                        .coChu(15.5)
                        .foregroundStyle(Palette.ink)
                        .tint(Palette.mtBrandPrimary)
                        .focused($searchFocused)
                        .submitLabel(.search)

                    if !query.isEmpty {
                        Button { query = "" } label: {
                            Ico("xmark.circle.fill")
                                .coChu(15)
                                .foregroundStyle(Palette.muted)
                        }
                        .buttonStyle(.bam)
                    }
                }
                .padding(.horizontal, 11)
                .frame(height: 44)
                .background(Palette.mtSurfaceCard, in: .capsule)

                Button {
                    query = ""
                    searchFocused = false
                } label: {
                    Text("Đóng").coChu(15, .semibold).foregroundStyle(Palette.mtBrandPrimary).chuTrenVet()
                }
            } else {
                // Bản 23 khuôn "Danh sách": tên trang 30 chữ mực, nút tròn trắng bên phải.
                Text("Tin nhắn")
                    .coChu(30, .bold)
                    .foregroundStyle(Palette.ink)
                    .chuTrenVet()
                    .accessibilityAddTraits(.isHeader)

                Spacer(minLength: 8)

                // Bản 23 (D4): Tìm và Danh bạ chung một viên trắng như mau/tin-nhan; nút soạn tin là viên nổi góc dưới.
                HStack(spacing: 0) {
                    Button { GlobalSearchCenter.shared.open() } label: {
                        Ico("magnifyingglass", kieu: .net).coChu(19).frame(width: 46, height: 44).contentShape(.rect)
                    }
                    .buttonStyle(.bam)
                    .accessibilityLabel("Tìm kiếm")
                    Button { contacts = true } label: {
                        Ico("person.crop.rectangle.stack", kieu: .net).coChu(19).frame(width: 46, height: 44).contentShape(.rect)
                    }
                    .buttonStyle(.bam)
                    .accessibilityLabel("Danh bạ công ty")
                }
                .foregroundStyle(Palette.ink)
                .padding(.horizontal, 4)
                .background(Palette.mtSurfaceCard, in: .capsule)
                .modifier(BongNhe())
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .padding(.bottom, 10)
    }

    // MARK: 2. Thanh Sub-Tab "Ưu Tiên | Khác" & Bộ Lọc "Chưa Đọc / Phân Loại Thẻ Màu" Kiểu Zalo

    private var zaloFolderFilterBar: some View {
        HStack(spacing: 8) {
            if activeFolder == .other {
                Button {
                    withAnimation(.snappy(duration: 0.2)) { activeFolder = .priority }
                } label: {
                    Label("Mục Khác", so: "chevron.left")
                }
                .buttonStyle(NutPhuStyle(full: false, nho: true))
                .accessibilityHint("Quay lại danh sách chính")
            }
            MTSegmentedControl(selection: $loc, options: [
                (.all, "Tất cả"), (.unread, "Chưa đọc"), (.people, "Người"), (.bots, "Bot")
            ])

            // Nút ⇅ giữ phần lọc theo thẻ phân loại.
            Menu {
                Button { selectedTag = nil } label: {
                    Label("Mọi thẻ", so: selectedTag == nil ? "checkmark" : "tray.full")
                }
                Section("Theo thẻ phân loại") {
                    ForEach(ChatTag.allCases) { tag in
                        Button {
                            selectedTag = (selectedTag == tag) ? nil : tag
                        } label: {
                            Label(tag.title, so: selectedTag == tag ? "checkmark.circle.fill" : "bookmark.fill")
                        }
                    }
                }
            } label: {
                ZStack(alignment: .topTrailing) {
                    Ico("arrow.up.arrow.down")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(selectedTag != nil ? Palette.mtBrandPrimary : Color.mtTextSecondary)
                        .frame(width: 36, height: 44)
                    if let tag = selectedTag {
                        Circle().fill(tag.color).frame(width: 8, height: 8).offset(x: -4, y: 8)
                    }
                }
                .contentShape(.rect)
            }
            .accessibilityLabel(selectedTag.map { "Lọc theo thẻ \($0.title)" } ?? "Lọc theo thẻ phân loại")
        }
        .padding(.horizontal, 16)
        .padding(.bottom, 8)
    }

    /// Menu của nút soạn tin (giữ đúng các mục của nút "+" bản 22).
    @ViewBuilder private var soanTinMenu: some View {
        Button { newGroup = true } label: {
            Label("Tạo nhóm mới", so: "person.3.fill")
        }
        Button { contacts = true } label: {
            Label("Danh bạ nội bộ", so: "person.crop.circle.badge.checkmark")
        }
        Button { searchFocused = true } label: {
            Label("Lọc hội thoại & tin nhắn", so: "line.3.horizontal.decrease.circle")
        }
        if store.unreadTotal > 0 {
            Divider()
            Button { store.markAllRead() } label: {
                Label("Đánh dấu đã đọc tất cả", so: "checkmark.message.fill")
            }
        }
        if !store.hiddenRooms.isEmpty {
            Divider()
            Button { store.hiddenRooms = [] } label: {
                Label("Hiện \(store.hiddenRooms.count) trò chuyện đã ẩn", so: "eye.fill")
            }
        }
    }

    private var soanTinButton: some View {
        Menu { soanTinMenu } label: {
            Label("Soạn tin", so: "pencil")
                .coChu(17, .bold)
                .foregroundStyle(.white)
                .padding(.horizontal, 22)
                .frame(height: 56)
                .background(Palette.mtBrandPrimary, in: .capsule)
                .shadow(color: Palette.mtBrandPrimary.opacity(0.32), radius: 12, y: 6)
                .contentShape(.capsule)
        }
        .accessibilityLabel("Soạn tin")
        .padding(.trailing, 16)
        .padding(.bottom, 30)
    }

    @ViewBuilder private var statusBanners: some View {
        if let p = store.problem {
            HStack(spacing: 8) {
                Ico("wifi.exclamationmark")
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

    private var dangTaiDau: Bool { !store.loaded && store.problem == nil && store.rooms.isEmpty }

    private var conversationList: some View {
        List {
            if visibleRooms.isEmpty {
                Group {
                    // Bản 23 (D6): mẫu chung TrangRong cho mất kết nối và danh sách rỗng.
                    if dangTaiDau {
                        DongChatCho()
                    } else if let p = store.problem, store.rooms.isEmpty {
                        TrangRong(title: "Chưa mở được Tin nhắn", icon: "bubble.left.and.exclamationmark.bubble.right", mota: p, bao: true) {
                            Button {
                                Task {
                                    store.loaded = false
                                    await store.load(me: auth.me)
                                }
                            } label: { Label("Thử lại", so: "arrow.clockwise") }
                            .buttonStyle(NutPhuStyle(full: false))
                        }
                    } else if activeFolder == .other {
                        TrangRong("Chưa có hội thoại nào trong mục Khác", icon: "tray.full.fill",
                                  mota: "Vuốt trái một cuộc trò chuyện ở mục Ưu tiên, chọn Thêm rồi Chuyển sang Khác để tách nhóm ít quan trọng.")
                    } else {
                        TrangRong(title: "Không có cuộc trò chuyện khớp bộ lọc", icon: "bubble.left.and.bubble.right") {
                            Button("Bỏ lọc") { loc = .all; selectedTag = nil }.buttonStyle(NutPhuStyle(full: false))
                        }
                    }
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, dangTaiDau ? 0 : 64)
                .listRowInsets(EdgeInsets(top: 0, leading: 14, bottom: 0, trailing: 14))
                .listRowSeparator(.hidden)
                // Khung tải: nền thẻ đặc như dòng thật để lúc có dữ liệu không nhảy lề.
                .listRowBackground(dangTaiDau ? Color.mtSurfaceCard : Color.clear)
            } else {
                ForEach(visibleRooms) { r in
                    ZStack {
                        NavigationLink(value: r.id) { EmptyView() }.opacity(0)
                        if heId == r.id { goiYVuot.frame(maxWidth: .infinity, alignment: .trailing).padding(.trailing, -14) }
                        ChatRow(room: r)
                            .background(heId == r.id ? (r.pinnedRoom ? Palette.mtRowStripe : Color.mtSurfaceCard) : .clear)
                            .offset(x: heId == r.id ? -164 : 0)
                    }
                    .listRowInsets(EdgeInsets(top: 0, leading: 14, bottom: 0, trailing: 14))
                    .listRowBackground(Color.mtSurfaceCard.overlay(r.pinnedRoom ? Palette.mtRowStripe : .clear)) // Bản 25: sọc ghim trong suốt, lót nền thẻ để nét khắc không xuyên
                    .listRowSeparatorTint(Palette.mtRowDivider)
                    .alignmentGuide(.listRowSeparatorLeading) { _ in 66 }
                    // Bản 23 (B): vuốt trái Ghim, Tắt báo, Thêm (Ẩn nằm trong Thêm và menu bấm giữ).
                    .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                        Button {
                            moreActionRoom = r
                        } label: {
                            Label("Thêm", so: "ellipsis")
                        }
                        .tint(Palette.muted)

                        Button {
                            store.toggleMute(r.id)
                            let tat = store.rooms.first { $0.id == r.id }?.muted == true
                            HoanTac.shared.bao(tat ? "Đã tắt báo \(r.name)" : "Đã bật báo \(r.name)") { store.toggleMute(r.id) }
                        } label: {
                            Label(r.muted ? "Bật báo" : "Tắt báo", so: r.muted ? "bell.fill" : "bell.slash.fill")
                        }
                        .tint(Palette.warn)

                        Button {
                            store.togglePinRoom(r.id)
                        } label: {
                            Label(r.pinnedRoom ? "Bỏ ghim" : "Ghim", so: r.pinnedRoom ? "pin.slash.fill" : "pin.fill")
                        }
                        .tint(Palette.mtBrandPrimary)
                    }
                    // Vuốt phải hết cỡ: Đã đọc / Chưa đọc, có Hoàn tác 5 giây.
                    .swipeActions(edge: .leading, allowsFullSwipe: true) {
                        if r.unread > 0 {
                            Button {
                                store.markRead(r.id)
                                HoanTac.shared.bao("Đã đánh dấu đã đọc") { store.markUnread(r.id) }
                            } label: {
                                Label("Đã đọc", so: "envelope.open.fill")
                            }
                            .tint(Palette.mtBrandPrimary)
                        } else {
                            Button {
                                store.markUnread(r.id)
                                HoanTac.shared.bao("Đã đánh dấu chưa đọc") { store.markRead(r.id) }
                            } label: {
                                Label("Chưa đọc", so: "envelope.badge.fill")
                            }
                            .tint(Palette.mtBrandPrimary)
                        }
                    }
                    .contextMenu {
                        Button { store.togglePinRoom(r.id) } label: {
                            Label(r.pinnedRoom ? "Bỏ ghim trò chuyện" : "Ghim trò chuyện", so: r.pinnedRoom ? "pin.slash" : "pin")
                        }
                        Button { store.toggleMute(r.id) } label: {
                            Label(r.muted ? "Bật thông báo" : "Tắt thông báo", so: r.muted ? "bell" : "bell.slash")
                        }
                        Button {
                            let next: ChatFolder = store.folder(for: r.id) == .priority ? .other : .priority
                            store.setFolder(next, for: r.id)
                        } label: {
                            Label(store.folder(for: r.id) == .priority ? "Chuyển sang mục Khác" : "Chuyển về Ưu tiên", so: "folder")
                        }
                        Menu("Phân loại thẻ màu") {
                            ForEach(ChatTag.allCases) { tag in
                                Button { store.setTag(tag, for: r.id) } label: {
                                    Label(tag.title, so: store.tag(for: r.id) == tag ? "checkmark" : "bookmark.fill")
                                }
                            }
                            if store.tag(for: r.id) != nil {
                                Divider()
                                Button(role: .destructive) { store.setTag(nil, for: r.id) } label: {
                                    Label("Bỏ thẻ phân loại", so: "xmark.circle")
                                }
                            }
                        }
                        if r.unread > 0 {
                            Button { store.markRead(r.id) } label: { Label("Đánh dấu đã đọc", so: "envelope.open") }
                        } else {
                            Button { store.markUnread(r.id) } label: { Label("Đánh dấu chưa đọc", so: "envelope.badge") }
                        }
                        Button {
                            store.hideRoom(r.id)
                            HoanTac.shared.bao("Đã ẩn \(r.name)") { store.hiddenRooms.remove(r.id) }
                        } label: { Label("Ẩn trò chuyện", so: "eye.slash") }
                        if r.kind == .group && !r.teamRoom {
                            Button(role: .destructive) { store.leave(r.id) } label: { Label("Rời nhóm", so: "rectangle.portrait.and.arrow.right") }
                        }
                    } preview: {
                        // Bản 23 (B): bấm giữ xem nhanh phòng (vài tin cuối) cùng menu.
                        XemNhanhPhong(room: r)
                    }
                }
            }
            // Bản 23 (D4): mục Khác thành một dòng cuối danh sách, bấm vào xem.
            if activeFolder == .priority && otherCount > 0 {
                Section {
                    Button {
                        withAnimation(.snappy(duration: 0.2)) { activeFolder = .other }
                    } label: {
                        HStack(spacing: 12) {
                            Ico("tray", kieu: .haiMau).soMau(Palette.hinhA, Palette.hinhB)
                                .coChu(20)
                                .frame(width: 44, height: 44)
                                .background(Palette.oHinh, in: .rect(cornerRadius: 15, style: .continuous))
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Mục Khác").coChu(16, .semibold).foregroundStyle(Palette.ink)
                                Text("\(otherCount) hội thoại đã chuyển sang Khác").coChu(13.5).foregroundStyle(Palette.muted)
                            }
                            Spacer(minLength: 4)
                            if otherHasUnread {
                                Circle().fill(Palette.baoA).frame(width: 9, height: 9).accessibilityLabel("Có tin chưa đọc")
                            }
                            Ico("chevron.right").coChu(13, .semibold).foregroundStyle(Palette.muted)
                        }
                        .padding(.vertical, 6)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.bam)
                    .listRowBackground(Color.mtSurfaceCard)
                }
            }
        }
        // Bản 23: danh sách nằm trong một thẻ trắng bo góc (khuôn Danh sách).
        .listStyle(.insetGrouped)
        .listSectionSpacing(.compact)
        .contentMargins(.top, 4, for: .scrollContent)
        // Chừa lề đáy cho viên "Soạn tin" nổi, không che dòng cuối.
        .contentMargins(.bottom, 100, for: .scrollContent)
        .scrollContentBackground(.hidden)
        .refreshable { await store.refreshAll() }
        .task(id: visibleRooms.first?.id) { await heLanDau() }
    }

    /// Gợi ý vuốt: các nút sẽ lộ khi vuốt trái (chỉ để nhìn, lúc hé hàng đầu).
    private var goiYVuot: some View {
        HStack(spacing: 0) {
            ForEach([("Ghim", "pin.fill", Palette.mtBrandPrimary), ("Tắt báo", "bell.slash.fill", Palette.warn)], id: \.0) { t in
                VStack(spacing: 4) {
                    Ico(t.1, kieu: .net).coChu(17)
                    Text(t.0).coChu(11.5, .semibold)
                }
                .foregroundStyle(.white).frame(width: 75).frame(maxHeight: .infinity).background(t.2)
            }
        }
        .accessibilityHidden(true)
    }

    /// Lần đầu trên máy này: hé hàng đầu sang trái rồi trả về, một lần.
    private func heLanDau() async {
        guard !HeVuot.daHe, let id = visibleRooms.first?.id, !UIAccessibility.isReduceMotionEnabled else { return }
        try? await Task.sleep(for: .milliseconds(700))
        guard !Task.isCancelled else { return }
        HeVuot.daHe = true
        withAnimation(.spring(duration: 0.45, bounce: 0.2)) { heId = id }
        try? await Task.sleep(for: .milliseconds(ProcessInfo.processInfo.environment["MEGATECH_HE_VUOT"] == "1" ? 4000 : 1100))
        withAnimation(.spring(duration: 0.4)) { heId = nil }
    }

    // MARK: 4. Giao Diện Tìm Kiếm Toàn Cục Tức Thì Kiểu Zalo (Tìm Liên Hệ, Nhóm & Nội Dung Tin Nhắn)

    private var zaloSearchOverlay: some View {
        let k = fold(query.trimmingCharacters(in: .whitespaces))
        let matchedRooms = k.isEmpty ? Array(sortedRooms.prefix(8)) : sortedRooms.filter { fold($0.name).contains(k) }
        let matchedPeople = k.isEmpty ? [] : store.people.filter { fold($0.name + " " + $0.team).contains(k) }
        let matchedMessages = k.isEmpty ? [] : store.search(query)

        return List {
            if !matchedRooms.isEmpty {
                Section {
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
                        .buttonStyle(.bam)
                    }
                } header: { MucDau(k.isEmpty ? "Tìm gần đây / Hội thoại ghim" : "Nhóm & Trò chuyện (\(matchedRooms.count))") }
            }

            if !matchedPeople.isEmpty {
                Section {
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
                        .buttonStyle(.bam)
                    }
                } header: { MucDau("Đồng nghiệp trong danh bạ (\(matchedPeople.count))") }
            }

            if !matchedMessages.isEmpty {
                Section {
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
                        .buttonStyle(.bam)
                    }
                } header: { MucDau("Tin nhắn khớp nội dung (\(matchedMessages.count))") }
            }

            if !k.isEmpty && matchedRooms.isEmpty && matchedPeople.isEmpty && matchedMessages.isEmpty {
                TrangRong("Không tìm thấy kết quả", icon: "magnifyingglass", mota: "Thử tìm bằng từ khoá khác hoặc tên đồng nghiệp không dấu.")
                    .listRowSeparator(.hidden).listRowBackground(Color.clear)
            }
        }
        // Bản 25: ẩn nền trơn của List để thấy nền khắc như danh sách hội thoại.
        .listStyle(.insetGrouped).scrollContentBackground(.hidden)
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
                                    colors: [Palette.mtBrandPrimary, Palette.chinhAn],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                )
                            )
                        Ico("chart.bar.doc.horizontal.fill")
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
                Ico("checkmark.seal.fill")
                    .font(.system(size: max(12, size * 0.30)))
                    .foregroundStyle(Palette.hinhA, .white)
                    .offset(x: 2, y: 2)
            } else if showOnline {
                Circle()
                    .fill(Palette.mtBrandPrimary)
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
            ReportBotAvatar(room: room, size: size)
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
                        Ico("bookmark.fill")
                            .font(.system(size: 11, weight: .bold))
                            .foregroundStyle(tag.color)
                    }
                    Text(room.name)
                        .font(.system(size: 16.5, weight: room.unread > 0 ? .bold : .medium))
                        .foregroundStyle(Color.mtTextPrimary)
                        .lineLimit(1)

                    if room.muted {
                        Ico("bell.slash.fill")
                            .font(.system(size: 11))
                            .foregroundStyle(Color.mtTextSecondary.opacity(0.75))
                    }

                    Spacer(minLength: 6)

                    if room.pinnedRoom {
                        Ico("pin.fill")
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
            (Text("[Bản nháp] ").foregroundStyle(Palette.baoA).fontWeight(.semibold)
             + Text(d).foregroundStyle(Color.mtTextSecondary))
                .font(.system(size: 14))
        } else if mention {
            (Text("[Có nhắc bạn] ").foregroundStyle(Palette.baoA).fontWeight(.semibold)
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
                    .fill(Palette.muted)
                    .frame(width: 9, height: 9)
            } else {
                Text(room.unread > 5 ? "5+" : "\(room.unread)")
                    .font(.system(size: 11.5, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(.white)
                    .padding(.horizontal, 6)
                    .frame(minWidth: 20, minHeight: 20)
                    .background(Palette.baoA, in: Capsule())
            }
        } else if let last = room.messages.last, last.senderId == store.me.id, !last.recalled {
            Text(last.state == .seen ? "✓✓" : last.state == .sent ? "✓" : last.state == .failed ? "!" : "…")
                .font(.system(size: 11, weight: .bold))
                .foregroundStyle(last.state == .failed ? Palette.baoA : last.state == .seen ? Palette.mtBrandPrimary : Color.mtTextSecondary)
        }
    }

    private var rawPreviewText: String {
        guard let m = room.messages.last else { return "Chưa có tin nhắn" }
        return ChatRow.tomTat(m, room: room, store: store)
    }

    /// Một dòng tóm tắt tin (dùng ở dòng chat và xem nhanh phòng).
    static func tomTat(_ m: ChatMessage, room: ChatRoom, store: ChatStore) -> String {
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

/// Bản 23 (B): khung xem nhanh khi bấm giữ một dòng chat: tên phòng và năm tin cuối.
struct XemNhanhPhong: View {
    let room: ChatRoom
    @State private var store = ChatStore.shared
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                ZaloRoomAvatarView(room: room, size: 38)
                Text(room.name).coChu(16.5, .semibold).foregroundStyle(Palette.ink).lineLimit(1)
                Spacer(minLength: 0)
            }
            let cuoi = room.messages.filter { !$0.recalled }.suffix(5)
            if cuoi.isEmpty {
                Text("Chưa có tin nhắn").coChu(14).foregroundStyle(Palette.muted)
            }
            ForEach(Array(cuoi)) { m in
                let minh = m.senderId == store.me.id
                Text(ChatRow.tomTat(m, room: room, store: store))
                    .coChu(14).foregroundStyle(Palette.ink).lineLimit(3)
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    .background(minh ? Palette.oHinh : Color.mtSurfaceCard, in: .rect(cornerRadius: 14, style: .continuous))
                    .overlay { RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Palette.vien, lineWidth: minh ? 0 : 1) }
                    .frame(maxWidth: .infinity, alignment: minh ? .trailing : .leading)
            }
        }
        .padding(16)
        .frame(width: 320)
        .background(Palette.bg)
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
                            Label("Bật lại thông báo", so: "bell.fill")
                        }
                    } else {
                        ForEach(["Trong 1 giờ", "Trong 4 giờ", "Cho đến 8:00 sáng", "Cho đến khi mở lại"], id: \.self) { opt in
                            Button {
                                store.muteWithLabel(room.id, label: opt)
                                dismiss()
                            } label: {
                                Label("Tắt thông báo · \(opt)", so: "bell.slash")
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
                                Ico("bookmark.fill").foregroundStyle(tag.color)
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
                        Label(store.folder(for: room.id) == .priority ? "Chuyển sang tab Khác" : "Chuyển về tab Ưu tiên", so: "arrow.left.arrow.right.square")
                    }

                    Button {
                        store.togglePinRoom(room.id)
                        dismiss()
                    } label: {
                        Label(room.pinnedRoom ? "Bỏ ghim hội thoại" : "Ghim lên đầu danh sách", so: room.pinnedRoom ? "pin.slash" : "pin")
                    }

                    Button {
                        store.hideRoom(room.id)
                        dismiss()
                    } label: {
                        Label("Ẩn cuộc trò chuyện", so: "eye.slash")
                            .foregroundStyle(Palette.baoA)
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
                }.buttonStyle(.bam).padding(16).background(Palette.card)
            }
        }
        .interactiveDismissDisabled()
    }
}

/// Bản 23 (D4): bộ lọc trên thanh danh sách tin nhắn.
enum ChatLoc: Hashable {
    case all, unread, people, bots
    func chua(_ r: ChatRoom) -> Bool {
        switch self {
        case .all: true
        case .unread: r.unread > 0
        case .people: r.kind != .bot
        case .bots: r.kind == .bot
        }
    }
}

/// Bản 23 (D6): khung đang tải của danh sách Tin nhắn, đúng dáng dòng thật (ô hình tròn, tên, dòng tin, giờ bên phải).
struct DongChatCho: View {
    @Environment(\.accessibilityReduceMotion) private var reduce
    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30, paused: reduce)) { t in
            let o = reduce ? 0.5 : (sin(t.date.timeIntervalSinceReferenceDate * 3.2) + 1) / 2
            VStack(spacing: 0) {
                ForEach(0..<7, id: \.self) { i in
                    HStack(spacing: 12) {
                        RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Palette.oHinh).frame(width: 52, height: 52)
                        VStack(alignment: .leading, spacing: 9) {
                            Capsule().fill(Palette.muted.opacity(0.22)).frame(width: [150, 120, 170, 110, 140, 160, 130][i], height: 13)
                            Capsule().fill(Palette.muted.opacity(0.14)).frame(maxWidth: .infinity).frame(height: 11).padding(.trailing, 30)
                        }
                        Capsule().fill(Palette.muted.opacity(0.14)).frame(width: 40, height: 10)
                    }
                    .padding(.vertical, 11)
                    .overlay(alignment: .bottom) {
                        if i < 6 { Rectangle().fill(Palette.mtRowDivider).frame(height: 0.5).padding(.leading, 64) }
                    }
                }
            }
            .opacity(0.7 + 0.3 * o)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Đang tải tin nhắn")
    }
}
