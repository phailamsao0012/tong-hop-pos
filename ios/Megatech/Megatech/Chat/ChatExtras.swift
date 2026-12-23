import SwiftUI
import UIKit

// MARK: - Tạo Nhóm Mới Chuẩn Zalo

struct NewGroupView: View {
    let created: (String?) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var store = ChatStore.shared
    @State private var name = ""
    @State private var picked: Set<String> = []
    @State private var query = ""

    var body: some View {
        NavigationStack {
            List {
                Section("Đặt tên nhóm") {
                    HStack(spacing: 12) {
                        ZStack {
                            Circle()
                                .fill(Palette.mtBrandPrimary.opacity(0.14))
                                .frame(width: 46, height: 46)
                            Image(systemName: "camera.fill")
                                .font(.system(size: 18))
                                .foregroundStyle(Palette.mtBrandPrimary)
                        }
                        TextField("Nhập tên nhóm công việc...", text: $name)
                            .font(.system(size: 16, weight: .medium))
                    }
                    .padding(.vertical, 4)
                }

                Section("Chọn thành viên (\(picked.count) đã chọn · tối thiểu 2)") {
                    ForEach(PeoplePicker.filter(store.people, query)) { p in
                        Button {
                            if picked.contains(p.id) { picked.remove(p.id) } else { picked.insert(p.id) }
                        } label: {
                            HStack {
                                PersonRow(p: p)
                                Spacer()
                                Image(systemName: picked.contains(p.id) ? "checkmark.circle.fill" : "circle")
                                    .font(.system(size: 22))
                                    .foregroundStyle(picked.contains(p.id) ? Palette.mtBrandPrimary : Color.mtTextSecondary)
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .searchable(text: $query, prompt: "Tìm đồng nghiệp theo tên, bộ phận")
            .navigationTitle("Tạo nhóm mới")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Tạo nhóm") {
                        Task {
                            created(await store.createGroup(name: name.trimmingCharacters(in: .whitespaces), members: Array(picked)))
                        }
                    }
                    .fontWeight(.bold)
                    .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty || picked.count < 2)
                }
            }
        }
    }
}

enum PeoplePicker {
    static func filter(_ list: [ChatPerson], _ q: String) -> [ChatPerson] {
        let k = q.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
        let s = list.sorted { $0.name < $1.name }
        return k.isEmpty ? s : s.filter {
            ($0.name + " " + $0.team + " " + ($0.title ?? ""))
                .folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
                .contains(k)
        }
    }
}

struct PersonRow: View {
    let p: ChatPerson
    var body: some View {
        HStack(spacing: 12) {
            ChatAvatar(text: p.initials, seed: p.id, size: 40, showOnline: ChatStore.shared.isPersonOnline(p.id))
            VStack(alignment: .leading, spacing: 2) {
                Text(p.name)
                    .font(.system(size: 15.5, weight: .semibold))
                    .foregroundStyle(Color.mtTextPrimary)
                Text([p.title, p.team].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(.system(size: 12.5))
                    .foregroundStyle(Color.mtTextSecondary)
            }
        }
    }
}

// MARK: - Danh Bạ Nội Bộ Theo Phòng Ban Kiểu Zalo Contacts

struct ChatContacts: View {
    @Environment(AuthModel.self) private var auth
    @Environment(AppNav.self) private var nav
    @Environment(\.dismiss) private var dismiss
    @State private var store = ChatStore.shared
    @State private var query = ""

    private var teams: [(String, [ChatPerson])] {
        Dictionary(grouping: PeoplePicker.filter(store.people, query)) { $0.team.isEmpty ? "Khác" : $0.team }
            .sorted { $0.key < $1.key }
            .map { ($0.key, $0.value) }
    }

    var body: some View {
        NavigationStack {
            List {
                if store.canSeeDepts(auth.me) {
                    Section {
                        Button {
                            dismiss()
                            nav.tab = .depts
                        } label: {
                            HStack(spacing: 12) {
                                ZStack {
                                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                                        .fill(Palette.mtBrandPrimary.opacity(0.14))
                                        .frame(width: 38, height: 38)
                                    Image(systemName: "building.2.fill")
                                        .foregroundStyle(Palette.mtBrandPrimary)
                                }
                                VStack(alignment: .leading, spacing: 1) {
                                    Text("Sơ đồ Phòng ban & Nhân sự")
                                        .font(.system(size: 15, weight: .semibold))
                                        .foregroundStyle(Color.mtTextPrimary)
                                    Text("Xem KPI và hiệu suất từng bộ phận")
                                        .font(.system(size: 12))
                                        .foregroundStyle(Color.mtTextSecondary)
                                }
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }

                ForEach(teams, id: \.0) { team, ppl in
                    Section("\(team) (\(ppl.count))") {
                        ForEach(ppl) { p in
                            Button {
                                Task {
                                    if let id = await store.directRoom(with: p) {
                                        store.openRoomId = id
                                        nav.tab = .chat
                                        dismiss()
                                    }
                                }
                            } label: {
                                HStack {
                                    PersonRow(p: p)
                                    Spacer()
                                    if store.blocked.contains(p.id) {
                                        Text("Đã chặn")
                                            .font(.system(size: 11.5, weight: .semibold))
                                            .foregroundStyle(Color(hex: 0xEF4444))
                                    } else {
                                        Image(systemName: "message.fill")
                                            .font(.system(size: 14))
                                            .foregroundStyle(Palette.mtBrandPrimary.opacity(0.8))
                                    }
                                }
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            .searchable(text: $query, prompt: "Tìm đồng nghiệp, phòng ban")
            .navigationTitle("Danh bạ (\(store.people.count))")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Đóng") { dismiss() }
                }
            }
        }
        .task { await store.load(me: auth.me) }
    }
}

extension ChatStore {
    func canSeeDepts(_ me: API.Me?) -> Bool {
        me?.canView("people") == true || me?.canView("overview") == true || me?.role == "owner"
    }
}

// MARK: - Màn Hình "Tuỳ Chọn" (Nút 3 Gạch ☰ Góc Phải) Chuẩn Zalo iOS 1:1

struct RoomInfoView: View {
    let roomId: String
    var onStartSearch: (() -> Void)? = nil

    @Environment(\.dismiss) private var dismiss
    @State private var store = ChatStore.shared
    @State private var adding = false
    @State private var picked: Set<String> = []
    @State private var reporting = false
    @State private var notice: String?
    @State private var leaving = false
    @State private var confirmClearHistory = false
    @State private var showMuteDialog = false
    @State private var showWallpaperPicker = false

    private var room: ChatRoom? { store.rooms.first { $0.id == roomId } }

    var body: some View {
        NavigationStack {
            if let room {
                let mediaSummary = ChatMediaHelper.collect(from: room, hidden: store.hidden)
                let pinnedCount = room.messages.filter { $0.pinned && !$0.recalled }.count
                let boardItems = room.messages.filter {
                    guard !$0.recalled else { return false }
                    if case .reminder = ChatRichCard.parse($0.text) { return true }
                    if case .poll = ChatRichCard.parse($0.text) { return true }
                    return false
                }

                List {
                    // 1. Header trung tâm chuẩn Zalo: Avatar lớn + Tên phòng + 4 nút tròn tác vụ nhanh
                    Section {
                        VStack(spacing: 12) {
                            ZaloRoomAvatarView(room: room, size: 78)

                            VStack(spacing: 4) {
                                Text(room.name)
                                    .font(.system(size: 19, weight: .bold))
                                    .foregroundStyle(Color.mtTextPrimary)
                                    .multilineTextAlignment(.center)

                                HStack(spacing: 6) {
                                    Text(room.kind == .group ? "Nhóm nội bộ · \(room.memberIds.count) thành viên" : room.kind == .bot ? "Tài khoản OA Hệ thống" : "Trò chuyện cá nhân")
                                        .font(.system(size: 12.5))
                                        .foregroundStyle(Color.mtTextSecondary)

                                    if let tag = store.tag(for: roomId) {
                                        Text(tag.title)
                                            .font(.system(size: 11, weight: .bold))
                                            .foregroundStyle(tag.color)
                                            .padding(.horizontal, 7)
                                            .padding(.vertical, 2)
                                            .background(tag.color.opacity(0.13), in: Capsule())
                                    }
                                }
                            }

                            // 4 Nút tròn thao tác nhanh đặc trưng Zalo: Tìm tin nhắn · Thêm TV · Đổi hình nền · Tắt thông báo
                            HStack(alignment: .top, spacing: 18) {
                                zaloQuickCircle(
                                    icon: "magnifyingglass",
                                    label: "Tìm\ntin nhắn",
                                    active: false
                                ) {
                                    if let onStartSearch {
                                        onStartSearch()
                                    } else {
                                        dismiss()
                                    }
                                }

                                if room.kind == .group {
                                    zaloQuickCircle(
                                        icon: "person.badge.plus",
                                        label: "Thêm\nthành viên",
                                        active: false
                                    ) {
                                        adding = true
                                    }
                                } else {
                                    zaloQuickCircle(
                                        icon: room.pinnedRoom ? "pin.fill" : "pin",
                                        label: room.pinnedRoom ? "Đã ghim\nhội thoại" : "Ghim\nhội thoại",
                                        active: room.pinnedRoom
                                    ) {
                                        store.togglePinRoom(roomId)
                                    }
                                }

                                zaloQuickCircle(
                                    icon: "paintbrush.fill",
                                    label: "Đổi\nhình nền",
                                    active: store.wallpaper(for: roomId) != .defaultMint
                                ) {
                                    showWallpaperPicker = true
                                }

                                zaloQuickCircle(
                                    icon: room.muted ? "bell.slash.fill" : "bell",
                                    label: room.muted ? "Bật lại\nthông báo" : "Tắt\nthông báo",
                                    active: room.muted
                                ) {
                                    if room.muted {
                                        store.muteWithLabel(roomId, label: nil)
                                    } else {
                                        showMuteDialog = true
                                    }
                                }
                            }
                            .padding(.top, 4)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .listRowBackground(Color.mtSurfaceCard)
                    }

                    // 2. Kho lưu trữ "Ảnh, file, link đã gửi" kèm dải 4 thumbnail xem trước chuẩn Zalo
                    Section {
                        NavigationLink {
                            ChatMediaVaultView(roomId: roomId)
                        } label: {
                            VStack(alignment: .leading, spacing: 10) {
                                HStack {
                                    Label("Ảnh, file, link đã gửi", systemImage: "photo.on.rectangle.angled")
                                        .font(.system(size: 15.5, weight: .medium))
                                        .foregroundStyle(Color.mtTextPrimary)
                                    Spacer()
                                    Text("\(mediaSummary.totalCount)")
                                        .font(.system(size: 13, weight: .semibold))
                                        .foregroundStyle(Color.mtTextSecondary)
                                }

                                if mediaSummary.totalCount > 0 {
                                    HStack(spacing: 8) {
                                        ForEach(Array(mediaSummary.previewTiles.prefix(4).enumerated()), id: \.offset) { _, tile in
                                            mediaPreviewTile(tile)
                                        }
                                        Spacer(minLength: 0)
                                    }
                                } else {
                                    Text("Chưa có ảnh, tài liệu hoặc liên kết nào trong cuộc trò chuyện này.")
                                        .font(.system(size: 12.5))
                                        .foregroundStyle(Color.mtTextSecondary)
                                }
                            }
                            .padding(.vertical, 4)
                        }
                    }

                    // 3. Bảng tin nhóm, Tin nhắn đã ghim & Lịch nhắc hẹn / Bình chọn
                    Section("Bảng tin & Nội dung quan trọng") {
                        NavigationLink {
                            ZaloPinnedMessagesScreen(roomId: roomId)
                        } label: {
                            HStack {
                                Label("Tin nhắn đã ghim", systemImage: "pin.fill")
                                Spacer()
                                Text("\(pinnedCount)")
                                    .font(.system(size: 13.5))
                                    .foregroundStyle(Color.mtTextSecondary)
                            }
                        }

                        NavigationLink {
                            ZaloGroupBoardScreen(roomId: roomId)
                        } label: {
                            HStack {
                                Label("Lịch nhắc hẹn & Bình chọn", systemImage: "calendar.badge.clock")
                                Spacer()
                                Text("\(boardItems.count)")
                                    .font(.system(size: 13.5))
                                    .foregroundStyle(Color.mtTextSecondary)
                            }
                        }
                    }

                    // 4. Thành viên nhóm (khi là phòng Group)
                    if room.kind == .group {
                        Section("Thành viên nhóm") {
                            NavigationLink {
                                ZaloGroupMembersScreen(roomId: roomId)
                            } label: {
                                HStack {
                                    Label("Xem thành viên", systemImage: "person.3.fill")
                                    Spacer()
                                    Text("\(room.memberIds.count) người")
                                        .font(.system(size: 13.5))
                                        .foregroundStyle(Color.mtTextSecondary)
                                }
                            }

                            Button {
                                adding = true
                            } label: {
                                Label("Thêm thành viên vào nhóm", systemImage: "person.badge.plus")
                                    .foregroundStyle(Palette.mtBrandPrimary)
                            }
                        }
                    }

                    // 5. Phân loại thẻ màu, Tab Ưu tiên/Khác & Cài đặt ghim/ẩn kiểu Zalo
                    Section("Tổ chức & Cá nhân hoá") {
                        Menu {
                            ForEach(ChatTag.allCases) { tag in
                                Button {
                                    store.setTag(tag, for: roomId)
                                } label: {
                                    Label(tag.title, systemImage: store.tag(for: roomId) == tag ? "checkmark" : "bookmark.fill")
                                }
                            }
                            if store.tag(for: roomId) != nil {
                                Divider()
                                Button(role: .destructive) {
                                    store.setTag(nil, for: roomId)
                                } label: {
                                    Label("Bỏ thẻ phân loại", systemImage: "xmark.circle")
                                }
                            }
                        } label: {
                            HStack {
                                Label("Thẻ phân loại", systemImage: "bookmark.fill")
                                    .foregroundStyle(Color.mtTextPrimary)
                                Spacer()
                                if let tag = store.tag(for: roomId) {
                                    Text(tag.title)
                                        .font(.system(size: 13, weight: .bold))
                                        .foregroundStyle(tag.color)
                                } else {
                                    Text("Chưa gắn")
                                        .font(.system(size: 13.5))
                                        .foregroundStyle(Color.mtTextSecondary)
                                }
                            }
                        }

                        Button {
                            let next: ChatFolder = store.folder(for: roomId) == .priority ? .other : .priority
                            store.setFolder(next, for: roomId)
                        } label: {
                            HStack {
                                Label("Hiển thị tại mục", systemImage: "tray.full.fill")
                                    .foregroundStyle(Color.mtTextPrimary)
                                Spacer()
                                Text(store.folder(for: roomId).rawValue)
                                    .font(.system(size: 13.5, weight: .semibold))
                                    .foregroundStyle(Palette.mtBrandPrimary)
                            }
                        }

                        Button {
                            showWallpaperPicker = true
                        } label: {
                            HStack {
                                Label("Hình nền cuộc trò chuyện", systemImage: "paintbrush")
                                    .foregroundStyle(Color.mtTextPrimary)
                                Spacer()
                                Text(store.wallpaper(for: roomId).title)
                                    .font(.system(size: 13.5))
                                    .foregroundStyle(Color.mtTextSecondary)
                            }
                        }

                        Toggle("Ghim trò chuyện lên đầu", isOn: Binding(
                            get: { room.pinnedRoom },
                            set: { _ in store.togglePinRoom(roomId) }
                        ))

                        Toggle("Ẩn khỏi danh sách chính", isOn: Binding(
                            get: { store.hiddenRooms.contains(roomId) },
                            set: { hide in
                                if hide { store.hideRoom(roomId) } else { store.hiddenRooms.remove(roomId) }
                            }
                        ))
                    }
                    .tint(Palette.mtBrandPrimary)

                    // 6. Quản lý dữ liệu, chặn & rời nhóm
                    Section("Quyền riêng tư & Bảo mật") {
                        Button(role: .destructive) {
                            confirmClearHistory = true
                        } label: {
                            Label("Xoá lịch sử trò chuyện (chỉ trên máy này)", systemImage: "trash")
                        }

                        if room.kind == .direct, let other = room.memberIds.first(where: { $0 != store.me.id }) {
                            if store.blocked.contains(other) {
                                Button {
                                    store.unblock(other)
                                } label: {
                                    Label("Bỏ chặn \(store.name(other))", systemImage: "hand.raised")
                                }
                            } else {
                                Button(role: .destructive) {
                                    store.block(other)
                                    notice = "Đã chặn. Người này không thể gửi tin cho bạn."
                                } label: {
                                    Label("Chặn tin nhắn từ \(store.name(other))", systemImage: "hand.raised.slash")
                                }
                            }
                        }

                        if room.kind != .bot {
                            Button(role: .destructive) {
                                reporting = true
                            } label: {
                                Label("Báo cáo vi phạm", systemImage: "exclamationmark.triangle")
                            }
                        }

                        if room.kind == .group && !room.teamRoom {
                            Button(role: .destructive) {
                                leaving = true
                            } label: {
                                Label("Rời khỏi nhóm", systemImage: "rectangle.portrait.and.arrow.right")
                            }
                        }
                    }
                }
                .navigationTitle("Tuỳ chọn")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Xong") { dismiss() }
                            .fontWeight(.semibold)
                    }
                }
                .confirmationDialog("Tắt thông báo cuộc trò chuyện", isPresented: $showMuteDialog, titleVisibility: .visible) {
                    ForEach(["Trong 1 giờ", "Trong 4 giờ", "Cho đến 8:00 sáng", "Cho đến khi mở lại"], id: \.self) { opt in
                        Button(opt) { store.muteWithLabel(roomId, label: opt) }
                    }
                    Button("Huỷ", role: .cancel) {}
                }
                .confirmationDialog("Xoá lịch sử trò chuyện trên máy này?", isPresented: $confirmClearHistory, titleVisibility: .visible) {
                    Button("Xoá lịch sử", role: .destructive) {
                        store.clearLocalHistory(roomId)
                        notice = "Đã dọn sạch lịch sử tin nhắn trên thiết bị này."
                    }
                    Button("Huỷ", role: .cancel) {}
                }
                .sheet(isPresented: $showWallpaperPicker) {
                    ZaloWallpaperPickerSheet(roomId: roomId)
                }
                .sheet(isPresented: $adding) {
                    NavigationStack {
                        List(store.people.filter { !room.memberIds.contains($0.id) }) { p in
                            Button {
                                if picked.contains(p.id) { picked.remove(p.id) } else { picked.insert(p.id) }
                            } label: {
                                HStack {
                                    PersonRow(p: p)
                                    Spacer()
                                    Image(systemName: picked.contains(p.id) ? "checkmark.circle.fill" : "circle")
                                        .font(.system(size: 22))
                                        .foregroundStyle(picked.contains(p.id) ? Palette.mtBrandPrimary : Color.mtTextSecondary)
                                }
                            }
                            .buttonStyle(.plain)
                        }
                        .navigationTitle("Thêm thành viên")
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar {
                            ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { adding = false } }
                            ToolbarItem(placement: .confirmationAction) {
                                Button("Thêm (\(picked.count))") {
                                    store.addMembers(roomId, Array(picked))
                                    picked = []
                                    adding = false
                                }
                                .disabled(picked.isEmpty)
                            }
                        }
                    }
                }
                .sheet(isPresented: $reporting) {
                    ReportSheet(roomId: roomId, message: nil) { notice = $0 }
                }
                .confirmationDialog("Rời nhóm \(room.name)?", isPresented: $leaving, titleVisibility: .visible) {
                    Button("Rời nhóm", role: .destructive) {
                        store.leave(roomId)
                        dismiss()
                    }
                }
                .alert(notice ?? "", isPresented: Binding(get: { notice != nil }, set: { if !$0 { notice = nil } })) {
                    Button("OK") { notice = nil }
                }
            }
        }
    }

    private func zaloQuickCircle(icon: String, label: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 6) {
                ZStack {
                    Circle()
                        .fill(active ? Palette.mtBrandPrimary.opacity(0.16) : Color.mtSurfaceCell)
                        .frame(width: 44, height: 44)
                    Image(systemName: icon)
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundStyle(active ? Palette.mtBrandPrimary : Color.mtTextPrimary)
                }
                Text(label)
                    .font(.system(size: 11.5))
                    .foregroundStyle(Color.mtTextSecondary)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(width: 68)
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder private func mediaPreviewTile(_ tile: ChatMediaHelper.PreviewTile) -> some View {
        switch tile {
        case .localImage(let img):
            Image(uiImage: img)
                .resizable()
                .scaledToFill()
                .frame(width: 58, height: 58)
                .clipShape(RoundedRectangle(cornerRadius: 9, style: .continuous))
        case .fileBadge(let ext, let color):
            ZStack {
                RoundedRectangle(cornerRadius: 9, style: .continuous)
                    .fill(color.opacity(0.14))
                    .frame(width: 58, height: 58)
                VStack(spacing: 2) {
                    Image(systemName: "doc.fill")
                        .font(.system(size: 16))
                        .foregroundStyle(color)
                    Text(ext)
                        .font(.system(size: 10, weight: .heavy, design: .rounded))
                        .foregroundStyle(color)
                }
            }
        case .linkBadge(let host):
            ZStack {
                RoundedRectangle(cornerRadius: 9, style: .continuous)
                    .fill(Palette.mtBrandPrimary.opacity(0.12))
                    .frame(width: 58, height: 58)
                VStack(spacing: 3) {
                    Image(systemName: "link")
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(Palette.mtBrandPrimary)
                    Text(host)
                        .font(.system(size: 9, weight: .semibold))
                        .foregroundStyle(Palette.mtBrandPrimary)
                        .lineLimit(1)
                        .padding(.horizontal, 3)
                }
            }
        }
    }
}

// MARK: - Kho Lưu Trữ 3 Tab "Ảnh · File · Link" Chuẩn Zalo iOS

private enum ChatMediaHelper {
    enum PreviewTile {
        case localImage(UIImage)
        case fileBadge(String, Color)
        case linkBadge(String)
    }

    struct LinkEntry: Identifiable {
        let id: String
        let url: URL
        let host: String
        let contextText: String
        let senderId: String
        let at: Date
    }

    struct Summary {
        var images: [ChatMessage]
        var files: [ChatMessage]
        var links: [LinkEntry]
        var previewTiles: [PreviewTile]
        var totalCount: Int { images.count + files.count + links.count }
    }

    private static let urlDetector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue)

    static func collect(from room: ChatRoom, hidden: Set<String>) -> Summary {
        let visible = room.messages.filter { !$0.recalled && !hidden.contains($0.id) }.reversed()
        var imgs: [ChatMessage] = []
        var fls: [ChatMessage] = []
        var lnks: [LinkEntry] = []
        var tiles: [PreviewTile] = []

        for m in visible {
            if let a = m.attachment {
                switch a.kind {
                case .image:
                    imgs.append(m)
                    if tiles.count < 4, let d = a.localData, let ui = UIImage(data: d) {
                        tiles.append(.localImage(ui))
                    }
                case .file, .voice:
                    fls.append(m)
                    if tiles.count < 4 {
                        let ext = a.kind == .voice ? "THOẠI" : ((a.name as NSString).pathExtension.uppercased())
                        let col = a.kind == .voice ? Palette.mtBrandPrimary : (ext == "PDF" ? Color(hex: 0xDC2626) : Color(hex: 0x16A34A))
                        tiles.append(.fileBadge(ext.isEmpty ? "FILE" : String(ext.prefix(5)), col))
                    }
                }
            }
            if !m.text.isEmpty, let det = urlDetector {
                let ns = NSRange(m.text.startIndex..<m.text.endIndex, in: m.text)
                for match in det.matches(in: m.text, options: [], range: ns) {
                    if let u = match.url, let scheme = u.scheme?.lowercased(), (scheme == "http" || scheme == "https") {
                        let host = u.host ?? "Liên kết"
                        lnks.append(LinkEntry(id: "\(m.id)-\(u.absoluteString)", url: u, host: host, contextText: m.text, senderId: m.senderId, at: m.at))
                        if tiles.count < 4 {
                            tiles.append(.linkBadge(host.replacingOccurrences(of: "www.", with: "")))
                        }
                    }
                }
            }
        }
        return Summary(images: imgs, files: fls, links: lnks, previewTiles: tiles)
    }
}

struct ChatMediaVaultView: View {
    let roomId: String
    @State private var store = ChatStore.shared
    @State private var tab = 0
    @State private var previewImage: UIImage?
    @State private var shareURL: URL?

    private var room: ChatRoom? { store.rooms.first { $0.id == roomId } }

    var body: some View {
        if let room {
            let summary = ChatMediaHelper.collect(from: room, hidden: store.hidden)

            VStack(spacing: 0) {
                Picker("Loại lưu trữ", selection: $tab) {
                    Text("Ảnh (\(summary.images.count))").tag(0)
                    Text("File (\(summary.files.count))").tag(1)
                    Text("Link (\(summary.links.count))").tag(2)
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(Color.mtSurfaceCard)

                Divider()

                if tab == 0 {
                    if summary.images.isEmpty {
                        ContentUnavailableView("Chưa có hình ảnh", systemImage: "photo.on.rectangle", description: Text("Hình ảnh gửi trong cuộc trò chuyện sẽ tự động lưu tại đây."))
                    } else {
                        ScrollView {
                            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 3), spacing: 4) {
                                ForEach(summary.images) { m in
                                    if let d = m.attachment?.localData, let ui = UIImage(data: d) {
                                        Button { previewImage = ui } label: {
                                            Image(uiImage: ui)
                                                .resizable()
                                                .scaledToFill()
                                                .frame(minWidth: 0, maxWidth: .infinity)
                                                .frame(height: 118)
                                                .clipped()
                                        }
                                        .buttonStyle(.plain)
                                    } else if let fid = m.attachment?.url {
                                        ChatRemoteImage(fileId: fid)
                                            .frame(height: 118)
                                            .clipped()
                                    }
                                }
                            }
                            .padding(4)
                        }
                    }
                } else if tab == 1 {
                    if summary.files.isEmpty {
                        ContentUnavailableView("Chưa có tài liệu / ghi âm", systemImage: "doc", description: Text("Các tệp Excel, PDF, Word và tin nhắn thoại sẽ xuất hiện tại đây."))
                    } else {
                        List(summary.files) { m in
                            if let a = m.attachment {
                                Button {
                                    exportAttachment(a)
                                } label: {
                                    HStack(spacing: 12) {
                                        let isVoice = a.kind == .voice
                                        let ext = isVoice ? "M4A" : (a.name as NSString).pathExtension.uppercased()
                                        let badgeColor = isVoice ? Palette.mtBrandPrimary : (ext == "PDF" ? Color(hex: 0xDC2626) : Color(hex: 0x16A34A))
                                        ZStack {
                                            RoundedRectangle(cornerRadius: 10, style: .continuous)
                                                .fill(badgeColor)
                                                .frame(width: 42, height: 44)
                                            Text(ext.isEmpty ? "FILE" : String(ext.prefix(4)))
                                                .font(.system(size: 11, weight: .heavy, design: .rounded))
                                                .foregroundStyle(.white)
                                        }
                                        VStack(alignment: .leading, spacing: 3) {
                                            Text(a.name)
                                                .font(.system(size: 14.5, weight: .semibold))
                                                .foregroundStyle(Color.mtTextPrimary)
                                                .lineLimit(1)
                                            Text("\(Fmt.bytes(a.bytes)) · \(store.name(in: room, m.senderId)) · \(Fmt.chatTime(m.at))")
                                                .font(.system(size: 12))
                                                .foregroundStyle(Color.mtTextSecondary)
                                        }
                                        Spacer()
                                        Image(systemName: "square.and.arrow.up")
                                            .font(.system(size: 14))
                                            .foregroundStyle(Palette.mtBrandPrimary)
                                    }
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .listStyle(.plain)
                    }
                } else {
                    if summary.links.isEmpty {
                        ContentUnavailableView("Chưa có liên kết", systemImage: "link", description: Text("Mọi đường dẫn web chia sẻ trong phòng sẽ được tổng hợp tại đây."))
                    } else {
                        List(summary.links) { item in
                            Link(destination: item.url) {
                                HStack(alignment: .top, spacing: 12) {
                                    ZStack {
                                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                                            .fill(Palette.mtBrandPrimary.opacity(0.14))
                                            .frame(width: 42, height: 42)
                                        Image(systemName: "safari.fill")
                                            .font(.system(size: 18))
                                            .foregroundStyle(Palette.mtBrandPrimary)
                                    }
                                    VStack(alignment: .leading, spacing: 3) {
                                        Text(item.host)
                                            .font(.system(size: 14.5, weight: .bold))
                                            .foregroundStyle(Palette.mtBrandPrimary)
                                        Text(item.url.absoluteString)
                                            .font(.system(size: 13))
                                            .foregroundStyle(Color.mtTextPrimary)
                                            .lineLimit(2)
                                        Text("\(store.name(in: room, item.senderId)) · \(Fmt.chatTime(item.at))")
                                            .font(.system(size: 11.5))
                                            .foregroundStyle(Color.mtTextSecondary)
                                    }
                                }
                            }
                        }
                        .listStyle(.plain)
                    }
                }
            }
            .navigationTitle("Ảnh, file, link")
            .navigationBarTitleDisplayMode(.inline)
            .fullScreenCover(isPresented: Binding(get: { previewImage != nil }, set: { if !$0 { previewImage = nil } })) {
                if let img = previewImage {
                    ChatImageViewer(image: img, rawData: nil) { previewImage = nil }
                }
            }
            .sheet(isPresented: Binding(get: { shareURL != nil }, set: { if !$0 { shareURL = nil } })) {
                if let u = shareURL { ChatShareSheet(url: u) }
            }
        }
    }

    private func exportAttachment(_ a: ChatAttachment) {
        guard let d = a.localData else { return }
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("files", isDirectory: true)
            .appendingPathComponent(UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let u = dir.appendingPathComponent((a.name as NSString).lastPathComponent)
        if (try? d.write(to: u, options: [.atomic, .completeFileProtection])) != nil {
            shareURL = u
        }
    }
}

// MARK: - Các Màn Con Trong "Tuỳ Chọn" Zalo: Đổi Hình Nền · Tin Đã Ghim · Bảng Tin Nhóm · Thành Viên Nhóm

struct ZaloWallpaperPickerSheet: View {
    let roomId: String
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme
    @State private var store = ChatStore.shared

    var body: some View {
        let current = store.wallpaper(for: roomId)
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    // Bản xem trước trực tiếp bong bóng chat trên nền đang chọn
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Text("BẢN XEM TRƯỚC PHÒNG CHAT")
                                .font(.system(size: 11, weight: .heavy))
                                .foregroundStyle(.white)
                                .padding(.horizontal, 9)
                                .padding(.vertical, 3)
                                .background(Color.black.opacity(0.26), in: Capsule())
                            Spacer()
                        }

                        Text("Chào cả nhóm, chúc ca làm việc hôm nay hiệu quả nhé!")
                            .font(.system(size: 14.5))
                            .foregroundStyle(Color.mtTextPrimary)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 9)
                            .background(ZaloTheme.peerBubbleFill(scheme), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(ZaloTheme.peerBubbleStroke(scheme), lineWidth: 0.9))

                        HStack {
                            Spacer()
                            Text("Tuyệt vời, giữ nhịp này cho ca chiều nhé!")
                                .font(.system(size: 14.5))
                                .foregroundStyle(Color.mtTextPrimary)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 9)
                                .background(ZaloTheme.myBubbleFill(scheme), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(ZaloTheme.myBubbleStroke(scheme), lineWidth: 0.9))
                        }
                    }
                    .padding(14)
                    .background(current.color(scheme), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Color.mtCardBorder, lineWidth: 1))

                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
                        ForEach(ChatWallpaper.allCases) { wp in
                            let selected = wp == current
                            Button {
                                UISelectionFeedbackGenerator().selectionChanged()
                                store.setWallpaper(wp, for: roomId)
                            } label: {
                                VStack(spacing: 8) {
                                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                                        .fill(wp.color(scheme))
                                        .frame(height: 76)
                                        .overlay {
                                            if selected {
                                                Image(systemName: "checkmark.circle.fill")
                                                    .font(.system(size: 24))
                                                    .foregroundStyle(Palette.mtBrandPrimary)
                                            }
                                        }
                                        .overlay(
                                            RoundedRectangle(cornerRadius: 14, style: .continuous)
                                                .stroke(selected ? Palette.mtBrandPrimary : Color.mtCardBorder, lineWidth: selected ? 2.2 : 1)
                                        )
                                    Text(wp.title)
                                        .font(.system(size: 13, weight: selected ? .bold : .medium))
                                        .foregroundStyle(selected ? Palette.mtBrandPrimary : Color.mtTextPrimary)
                                }
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .padding(16)
            }
            .navigationTitle("Đổi hình nền chat")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Xong") { dismiss() }
                        .fontWeight(.semibold)
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}

private struct ZaloPinnedMessagesScreen: View {
    let roomId: String
    @State private var store = ChatStore.shared

    var body: some View {
        let room = store.rooms.first { $0.id == roomId }
        let pins = (room?.messages.filter { $0.pinned && !$0.recalled } ?? []).reversed()

        Group {
            if pins.isEmpty {
                ContentUnavailableView("Chưa có tin nhắn ghim", systemImage: "pin.slash", description: Text("Nhấn giữ bất kỳ tin nhắn nào trong phòng rồi chọn 'Ghim tin' để lưu lên đầu phòng."))
            } else {
                List(Array(pins)) { m in
                    VStack(alignment: .leading, spacing: 5) {
                        HStack {
                            Text(store.name(in: room, m.senderId))
                                .font(.system(size: 13.5, weight: .bold))
                                .foregroundStyle(Palette.mtBrandPrimary)
                            Spacer()
                            Text("\(Fmt.hm(m.at)) · \(Fmt.chatDay(m.at))")
                                .font(.system(size: 12))
                                .foregroundStyle(Color.mtTextSecondary)
                        }
                        Text(m.card?.previewText ?? ChatRichCard.parse(m.text)?.previewText ?? (m.text.isEmpty ? (m.attachment?.name ?? "Tệp đính kèm") : m.text))
                            .font(.system(size: 14.5))
                            .foregroundStyle(Color.mtTextPrimary)
                    }
                    .swipeActions {
                        Button(role: .destructive) {
                            store.togglePin(roomId, m.id)
                        } label: {
                            Label("Bỏ ghim", systemImage: "pin.slash")
                        }
                    }
                }
            }
        }
        .navigationTitle("Tin nhắn đã ghim")
        .navigationBarTitleDisplayMode(.inline)
    }
}

private struct ZaloGroupBoardScreen: View {
    let roomId: String
    @State private var store = ChatStore.shared

    var body: some View {
        let room = store.rooms.first { $0.id == roomId }
        let items = (room?.messages.filter {
            guard !$0.recalled else { return false }
            if case .reminder = ChatRichCard.parse($0.text) { return true }
            if case .poll = ChatRichCard.parse($0.text) { return true }
            return false
        } ?? []).reversed()

        Group {
            if items.isEmpty {
                ContentUnavailableView("Chưa có nhắc hẹn hoặc bình chọn", systemImage: "calendar.badge.clock", description: Text("Mở nút (+) trong phòng chat để tạo Nhắc hẹn hoặc Bình chọn nhóm."))
            } else {
                List(Array(items)) { m in
                    if let card = ChatRichCard.parse(m.text) {
                        VStack(alignment: .leading, spacing: 6) {
                            switch card {
                            case .reminder(let title, let whenText, let note):
                                Label("NHẮC HẸN · \(whenText)", systemImage: "alarm.fill")
                                    .font(.system(size: 11.5, weight: .bold))
                                    .foregroundStyle(Color(hex: 0xE11D48))
                                Text(title).font(.system(size: 15.5, weight: .bold))
                                if !note.isEmpty {
                                    Text(note).font(.system(size: 13)).foregroundStyle(Color.mtTextSecondary)
                                }
                            case .poll(_, let question, let options):
                                Label("BÌNH CHỌN NHÓM", systemImage: "chart.bar.xaxis")
                                    .font(.system(size: 11.5, weight: .bold))
                                    .foregroundStyle(Palette.mtBrandPrimary)
                                Text(question).font(.system(size: 15.5, weight: .bold))
                                Text(options.joined(separator: " • "))
                                    .font(.system(size: 13))
                                    .foregroundStyle(Color.mtTextSecondary)
                            default:
                                EmptyView()
                            }
                        }
                        .padding(.vertical, 4)
                    }
                }
            }
        }
        .navigationTitle("Nhắc hẹn & Bình chọn")
        .navigationBarTitleDisplayMode(.inline)
    }
}

private struct ZaloGroupMembersScreen: View {
    let roomId: String
    @State private var store = ChatStore.shared

    var body: some View {
        if let room = store.rooms.first(where: { $0.id == roomId }) {
            List {
                ForEach(room.memberIds, id: \.self) { id in
                    HStack {
                        if let p = store.person(id) {
                            PersonRow(p: p)
                        } else {
                            let n = store.name(in: room, id)
                            ChatAvatar(text: String(n.prefix(2)).uppercased(), seed: id, size: 40)
                            Text(n).font(.system(size: 15.5, weight: .semibold))
                        }
                        Spacer()
                        if room.adminIds.contains(id) {
                            Text("Trưởng nhóm")
                                .font(.system(size: 11.5, weight: .bold))
                                .foregroundStyle(Palette.mtBrandPrimary)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 3)
                                .background(Palette.mtBrandPrimary.opacity(0.13), in: Capsule())
                        }
                    }
                    .swipeActions {
                        if room.adminIds.contains(store.me.id) && id != store.me.id {
                            Button(role: .destructive) {
                                store.removeMember(roomId, id)
                            } label: {
                                Label("Mời ra", systemImage: "person.fill.xmark")
                            }
                        }
                    }
                }
            }
            .navigationTitle("Thành viên (\(room.memberIds.count))")
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}

// MARK: - Báo Cáo Vi Phạm · Tải Ảnh Từ Xa · Trình Xem Ảnh Phóng To · Chuyển Tiếp Tin

struct ReportSheet: View {
    let roomId: String
    let message: ChatMessage?
    let done: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var store = ChatStore.shared
    @State private var reason = "Quấy rối, xúc phạm"
    @State private var blockToo = false
    @State private var busy = false
    private static let reasons = ["Quấy rối, xúc phạm", "Nội dung đồi truỵ, bạo lực", "Lừa đảo, spam", "Lộ thông tin khách hàng", "Khác"]

    var body: some View {
        NavigationStack {
            Form {
                if let m = message, !m.text.isEmpty {
                    Section("Tin nhắn") { Text(m.text).lineLimit(4) }
                }
                Section("Lý do báo cáo") {
                    Picker("Lý do", selection: $reason) {
                        ForEach(Self.reasons, id: \.self) { Text($0) }
                    }
                    .pickerStyle(.inline)
                    .labelsHidden()
                }
                if let m = message, m.senderId != store.me.id {
                    Toggle("Chặn luôn \(store.name(m.senderId))", isOn: $blockToo)
                        .tint(Palette.mtBrandPrimary)
                }
                Section {
                    Text("Quản trị viên hệ thống sẽ rà soát báo cáo này. Người bị báo cáo không biết danh tính người gửi.")
                        .mtFont(.caption)
                        .foregroundStyle(Color.mtTextSecondary)
                }
            }
            .navigationTitle("Báo cáo")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(busy ? "Đang gửi…" : "Gửi") {
                        Task {
                            busy = true
                            let ok = await store.report(roomId: roomId, messageId: message?.id, reason: reason)
                            if blockToo, let m = message { store.block(m.senderId) }
                            busy = false
                            dismiss()
                            done(ok ? "Đã gửi báo cáo. Cảm ơn bạn." : "Chưa gửi được, thử lại sau.")
                        }
                    }
                    .disabled(busy)
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}

struct ChatRemoteImage: View {
    let fileId: String
    var hintWidth: Int? = nil
    var hintHeight: Int? = nil
    var maxSideWidth: CGFloat = 246
    var maxSideHeight: CGFloat = 310
    /// K3 (Build 21): chữ HD chỉ cho ảnh người gửi; ảnh báo cáo của bot không gắn.
    var showHD = true
    /// K2: ảnh nằm trong khung tin có chữ thì khung ngoài bo góc, ảnh không bo riêng.
    var rounded = true
    @State private var img: UIImage?
    @State private var full: UIImage?
    @State private var fullData: Data?
    @State private var showFull = false

    private func computeSize(iw: CGFloat, ih: CGFloat) -> CGSize {
        ChatPhotoSize.fit(iw, ih)
    }

    private func fittedSize(for image: UIImage) -> CGSize {
        computeSize(iw: image.size.width, ih: image.size.height)
    }

    private var placeholderSize: CGSize {
        if let hw = hintWidth, let hh = hintHeight, hw > 0, hh > 0 {
            return computeSize(iw: CGFloat(hw), ih: CGFloat(hh))
        }
        return CGSize(width: ChatPhotoSize.portraitWidth, height: 280)
    }

    var body: some View {
        Group {
            if let img {
                let sz = fittedSize(for: img)
                ChatPhotoFrame(image: img, size: sz, showHD: showHD, rounded: rounded)
            } else {
                let psz = placeholderSize
                ProgressView()
                    .frame(width: psz.width, height: psz.height)
                    .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: rounded ? 12 : 0, style: .continuous))
            }
        }
        .onTapGesture { showFull = true }
        .task(id: fileId) {
            if img == nil, let d = await ChatStore.shared.live.fetchFile(fileId, small: true) {
                img = UIImage(data: d)
            }
        }
        .fullScreenCover(isPresented: $showFull) {
            ChatImageViewer(image: full ?? img, rawData: fullData) { showFull = false }
                .task {
                    if full == nil, let d = await ChatStore.shared.live.fetchFile(fileId, small: false) {
                        fullData = d
                        full = UIImage(data: d)
                    }
                }
        }
    }
}

struct ChatImageViewer: View {
    let image: UIImage?
    let rawData: Data?
    let close: () -> Void
    @State private var shareURL: URL?
    @State private var chromeHidden = false

    var body: some View {
        ZStack(alignment: .top) {
            Color.black.ignoresSafeArea()
            if let image {
                ZoomImage(image: image, onSingleTap: { withAnimation(.easeOut(duration: 0.18)) { chromeHidden.toggle() } })
                    .ignoresSafeArea()
            } else {
                ProgressView().tint(.white).frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            HStack {
                if let image {
                    Button { prepareShare(image) } label: {
                        Label("Lưu / Chia sẻ", systemImage: "square.and.arrow.up")
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 14)
                            .frame(minHeight: 44)
                            .background(.black.opacity(0.6), in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Chia sẻ hoặc lưu ảnh")
                }
                Spacer()
                Button(action: close) {
                    Image(systemName: "xmark.circle.fill")
                        .font(.system(size: 30))
                        .foregroundStyle(.white, .black.opacity(0.6))
                        .frame(width: 44, height: 44)
                        .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Đóng")
            }
            .padding(.horizontal, 16)
            .padding(.top, 12)
            .opacity(chromeHidden ? 0 : 1)
            .allowsHitTesting(!chromeHidden)
        }
        .sheet(isPresented: Binding(get: { shareURL != nil }, set: { if !$0 { shareURL = nil } })) {
            if let u = shareURL { ChatShareSheet(url: u) }
        }
    }

    private func prepareShare(_ img: UIImage) {
        let isPNG = rawData.map { $0.starts(with: [0x89, 0x50, 0x4E, 0x47]) } ?? false
        guard let d = rawData ?? img.jpegData(compressionQuality: 0.95) else { return }
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("files", isDirectory: true)
            .appendingPathComponent(UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let u = dir.appendingPathComponent(isPNG ? "anh-bao-cao.png" : "anh-bao-cao.jpg")
        try? d.write(to: u, options: [.atomic, .completeFileProtection])
        shareURL = u
    }
}

struct ChatShareSheet: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [url], applicationActivities: nil)
    }
    func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}

struct ForwardSheet: View {
    let count: Int
    let done: ([String]) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var store = ChatStore.shared
    @State private var query = ""
    @State private var picked: Set<String> = []

    private var rooms: [ChatRoom] {
        let k = query.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
        return store.rooms
            .filter { $0.kind != .bot }
            .sorted { a, b in a.pinnedRoom != b.pinnedRoom ? a.pinnedRoom : a.lastAt > b.lastAt }
            .filter { k.isEmpty || $0.name.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN")).contains(k) }
    }

    var body: some View {
        NavigationStack {
            List(rooms) { r in
                Button {
                    if picked.contains(r.id) { picked.remove(r.id) } else { picked.insert(r.id) }
                } label: {
                    HStack(spacing: 12) {
                        ZaloRoomAvatarView(room: r, size: 40)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(r.name)
                                .font(.system(size: 15.5, weight: .semibold))
                                .foregroundStyle(Color.mtTextPrimary)
                                .lineLimit(1)
                            Text(r.kind == .group ? "\(r.memberIds.count) thành viên" : "Cá nhân")
                                .font(.system(size: 12))
                                .foregroundStyle(Color.mtTextSecondary)
                        }
                        Spacer()
                        Image(systemName: picked.contains(r.id) ? "checkmark.circle.fill" : "circle")
                            .font(.system(size: 22))
                            .foregroundStyle(picked.contains(r.id) ? Palette.mtBrandPrimary : Color.mtTextSecondary)
                    }
                }
                .buttonStyle(.plain)
            }
            .listStyle(.plain)
            .searchable(text: $query, prompt: "Tìm người, nhóm nhận")
            .navigationTitle("Chuyển tiếp \(count) tin")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Gửi (\(picked.count))") {
                        done(Array(picked))
                        dismiss()
                    }
                    .fontWeight(.bold)
                    .disabled(picked.isEmpty)
                }
            }
        }
    }
}

struct ZoomImage: UIViewRepresentable {
    let image: UIImage
    /// K5 (Build 21): chạm một lần vào ảnh thì ẩn hoặc hiện nút Lưu / Đóng.
    var onSingleTap: (() -> Void)? = nil
    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeUIView(context: Context) -> UIScrollView {
        let sv = FitScrollView()
        sv.delegate = context.coordinator
        sv.backgroundColor = .black
        sv.showsHorizontalScrollIndicator = false
        sv.contentInsetAdjustmentBehavior = .never
        let iv = UIImageView(image: image)
        iv.contentMode = .scaleAspectFit
        sv.addSubview(iv)
        context.coordinator.imageView = iv
        let tap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.doubleTap(_:)))
        tap.numberOfTapsRequired = 2
        sv.addGestureRecognizer(tap)
        let one = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.singleTap(_:)))
        one.numberOfTapsRequired = 1
        one.require(toFail: tap)
        sv.addGestureRecognizer(one)
        context.coordinator.onSingleTap = onSingleTap
        return sv
    }
    func updateUIView(_ sv: UIScrollView, context: Context) {
        context.coordinator.onSingleTap = onSingleTap
        guard let fit = sv as? FitScrollView, let iv = context.coordinator.imageView, iv.image !== image else { return }
        fit.replaceImage(image, in: iv)
    }
    /// K4 (Build 21): mức nhỏ nhất luôn là "vừa bề ngang màn". Đổi ảnh (ảnh ô chat → ảnh tải đủ) thì bỏ hẳn mức thu phóng cũ
    /// trước khi gán khung mới, rồi đưa về đúng tỉ lệ và điểm đang xem.
    final class FitScrollView: UIScrollView {
        var fitted = false
        private var fittedWidth: CGFloat = 0
        private var pending: (ratio: CGFloat, center: CGPoint)?

        var imageView: UIImageView? { subviews.compactMap { $0 as? UIImageView }.first }

        func replaceImage(_ image: UIImage, in iv: UIImageView) {
            var ratio: CGFloat = 1
            var center = CGPoint(x: 0.5, y: 0)
            if fitted, minimumZoomScale > 0, iv.frame.width > 0, iv.frame.height > 0 {
                ratio = zoomScale / minimumZoomScale
                let mid = CGPoint(x: contentOffset.x + bounds.width / 2, y: contentOffset.y + bounds.height / 2)
                center = CGPoint(x: min(1, max(0, mid.x / iv.frame.width)), y: min(1, max(0, mid.y / iv.frame.height)))
            }
            minimumZoomScale = 1
            maximumZoomScale = 1
            zoomScale = 1
            iv.transform = .identity
            iv.image = image
            iv.frame = CGRect(origin: .zero, size: image.size)
            contentSize = image.size
            pending = ratio > 1.01 ? (ratio, center) : nil
            fitted = false
            setNeedsLayout()
            layoutIfNeeded()
        }

        override func layoutSubviews() {
            super.layoutSubviews()
            guard let iv = imageView, let img = iv.image, bounds.width > 0 else { return }
            if fitted && abs(bounds.width - fittedWidth) > 0.5 {
                // Xoay máy, chia màn: tính lại mức vừa màn.
                fitted = false
                zoomScale = 1
                iv.transform = .identity
                iv.frame = CGRect(origin: .zero, size: img.size)
                contentSize = img.size
            }
            if !fitted {
                let fit = bounds.width / max(1, img.size.width)
                minimumZoomScale = fit
                maximumZoomScale = max(fit * 4, 1)
                fittedWidth = bounds.width
                fitted = true
                if let p = pending {
                    pending = nil
                    zoomScale = min(maximumZoomScale, fit * p.ratio)
                    applyInsets(iv)
                    let x = p.center.x * iv.frame.width - bounds.width / 2
                    let y = p.center.y * iv.frame.height - bounds.height / 2
                    contentOffset = CGPoint(x: min(max(-contentInset.left, x), max(0, contentSize.width - bounds.width)),
                                            y: min(max(-contentInset.top, y), max(-contentInset.top, contentSize.height - bounds.height + contentInset.bottom)))
                } else {
                    zoomScale = fit
                    applyInsets(iv)
                    contentOffset = CGPoint(x: 0, y: -contentInset.top)
                }
                return
            }
            applyInsets(iv)
        }
        /// K5: lề trên = số lớn hơn giữa "canh giữa" và "mép an toàn + 56" (nút Lưu / Đóng không che đầu ảnh).
        /// Cuối ảnh cuộn lên trên vạch Home.
        private func applyInsets(_ iv: UIImageView) {
            let h = iv.frame.height
            let safeTop = safeAreaInsets.top + 56
            let centered = (bounds.height - h) / 2
            let top = max(centered, safeTop)
            let bottom = max(centered, safeAreaInsets.bottom + 12)
            let inset = UIEdgeInsets(top: top, left: 0, bottom: bottom, right: 0)
            if contentInset != inset { contentInset = inset }
        }
    }
    final class Coordinator: NSObject, UIScrollViewDelegate {
        weak var imageView: UIImageView?
        func viewForZooming(in scrollView: UIScrollView) -> UIView? { imageView }
        func scrollViewDidZoom(_ sv: UIScrollView) { sv.setNeedsLayout() }
        var onSingleTap: (() -> Void)?
        @objc func singleTap(_ g: UITapGestureRecognizer) { onSingleTap?() }
        @objc func doubleTap(_ g: UITapGestureRecognizer) {
            guard let sv = g.view as? UIScrollView else { return }
            if sv.zoomScale > sv.minimumZoomScale * 1.01 {
                sv.setZoomScale(sv.minimumZoomScale, animated: true)
            } else {
                let p = g.location(in: imageView)
                let s = min(sv.maximumZoomScale, sv.minimumZoomScale * 2.5)
                let w = sv.bounds.width / s, h = sv.bounds.height / s
                sv.zoom(to: CGRect(x: p.x - w / 2, y: p.y - h / 2, width: w, height: h), animated: true)
            }
        }
    }
}


/// K1 (Build 21): cỡ ảnh trong tin nhắn như Zalo, dùng chung cho ảnh trên máy và ảnh tải từ máy chủ.
/// Ảnh dọc, vuông: rộng 224 điểm, cao theo tỉ lệ, tối đa 448 (dài hơn thì lấy từ đầu ảnh). Ảnh ngang: rộng 246 điểm.
enum ChatPhotoSize {
    static let portraitWidth: CGFloat = 224
    static let landscapeWidth: CGFloat = 246
    static let maxHeight: CGFloat = 448
    static let minHeight: CGFloat = 80

    static func fit(_ iw: CGFloat, _ ih: CGFloat) -> CGSize {
        let ratio = max(1, iw) / max(1, ih)
        let w = ratio > 1.0001 ? landscapeWidth : portraitWidth
        let h = min(maxHeight, max(minHeight, (w / ratio).rounded()))
        return CGSize(width: w, height: h)
    }
}

/// K1/K3: ảnh cắt từ đầu, bo góc 12, viền mảnh; chữ HD góc trên trái cách mép 6 điểm, cỡ 25×16, nền đen mờ.
struct ChatPhotoFrame: View {
    let image: UIImage
    let size: CGSize
    var showHD = true
    var rounded = true

    var body: some View {
        Image(uiImage: image)
            .resizable()
            .scaledToFill()
            .frame(width: size.width, height: size.height, alignment: .top)
            .clipped()
            .overlay(alignment: .topLeading) {
                if showHD {
                    Text("HD")
                        .font(.system(size: 9.5, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(width: 25, height: 16)
                        .background(Color.black.opacity(0.45), in: RoundedRectangle(cornerRadius: 4, style: .continuous))
                        .padding(6)
                        .accessibilityHidden(true)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: rounded ? 12 : 0, style: .continuous))
            .overlay {
                if rounded {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(Color.black.opacity(0.08), lineWidth: 0.6)
                }
            }
    }
}
