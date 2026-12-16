import SwiftUI

/// Tạo nhóm: đặt tên, chọn người từ danh bạ.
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
                Section { TextField("Tên nhóm", text: $name) }
                Section("Chọn thành viên (\(picked.count))") {
                    ForEach(PeoplePicker.filter(store.people, query)) { p in
                        Button { if picked.contains(p.id) { picked.remove(p.id) } else { picked.insert(p.id) } } label: {
                            HStack { PersonRow(p: p); Spacer(); Image(systemName: picked.contains(p.id) ? "checkmark.circle.fill" : "circle").foregroundStyle(Color.mtBrandPrimary) }
                        }.buttonStyle(.plain)
                    }
                }
            }
            .searchable(text: $query, prompt: "Tìm người")
            .navigationTitle("Nhóm mới").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Hủy") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Tạo") { Task { created(await store.createGroup(name: name.trimmingCharacters(in: .whitespaces), members: Array(picked))) } }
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
        return k.isEmpty ? s : s.filter { ($0.name + " " + $0.team).folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN")).contains(k) }
    }
}

struct PersonRow: View {
    let p: ChatPerson
    var body: some View {
        HStack(spacing: 12) {
            ChatAvatar(text: p.initials, size: 38)
            VStack(alignment: .leading, spacing: 1) {
                Text(p.name).font(.system(size: 15, weight: .semibold)).foregroundStyle(Color.mtTextPrimary)
                Text([p.title, p.team].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")).font(.system(size: 12)).foregroundStyle(Color.mtTextSecondary)
            }
        }
    }
}

/// Tab "Danh bạ": người trong công ty theo team (lấy từ nhân sự web tổng); chạm để nhắn riêng.
struct ChatContacts: View {
    @Environment(AuthModel.self) private var auth
    @Environment(AppNav.self) private var nav
    @Environment(\.dismiss) private var dismiss
    @State private var store = ChatStore.shared
    @State private var query = ""
    private var teams: [(String, [ChatPerson])] {
        Dictionary(grouping: PeoplePicker.filter(store.people, query)) { $0.team.isEmpty ? "Khác" : $0.team }.sorted { $0.key < $1.key }.map { ($0.key, $0.value) }
    }
    var body: some View {
        NavigationStack {
            List {
                if store.canSeeDepts(auth.me) {
                    Section {
                        Button { dismiss(); nav.tab = .depts } label: { Label("Phòng ban và nhân sự", systemImage: "building.2.fill").foregroundStyle(Color.mtBrandPrimary) }
                    }
                }
                ForEach(teams, id: \.0) { team, ppl in
                    Section(team) {
                        ForEach(ppl) { p in
                            Button { Task { if let id = await store.directRoom(with: p) { store.openRoomId = id; nav.tab = .chat; dismiss() } } } label: {
                                HStack { PersonRow(p: p); Spacer(); if store.blocked.contains(p.id) { Text("Đã chặn").mtFont(.caption).foregroundStyle(Color.mtDangerInk) } }
                            }.buttonStyle(.plain)
                        }
                    }
                }
            }
            .searchable(text: $query, prompt: "Tìm người")
            .navigationTitle("Danh bạ")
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
    func canSeeDepts(_ me: API.Me?) -> Bool { me?.canView("people") == true || me?.canView("overview") == true || me?.role == "owner" }
}

/// Thông tin cuộc trò chuyện: thành viên, tắt thông báo, ghim, thêm người, rời nhóm, chặn, báo cáo.
struct RoomInfoView: View {
    let roomId: String
    @Environment(\.dismiss) private var dismiss
    @State private var store = ChatStore.shared
    @State private var adding = false
    @State private var picked: Set<String> = []
    @State private var reporting = false
    @State private var notice: String?
    @State private var leaving = false
    private var room: ChatRoom? { store.rooms.first { $0.id == roomId } }

    var body: some View {
        NavigationStack {
            if let room {
                List {
                    Section {
                        HStack { Spacer(); VStack(spacing: 8) { ChatAvatar(text: room.initials, bot: room.kind == .bot, size: 72); Text(room.name).font(.title3.bold()) }; Spacer() }
                            .listRowBackground(Color.clear)
                    }
                    Section {
                        Toggle("Tắt thông báo", isOn: Binding(get: { room.muted }, set: { _ in store.toggleMute(roomId) }))
                        Toggle("Ghim cuộc trò chuyện", isOn: Binding(get: { room.pinnedRoom }, set: { _ in store.togglePinRoom(roomId) }))
                    }.tint(Color.mtBrandPrimary)
                    if room.kind == .group {
                        Section("Thành viên (\(room.memberIds.count))") {
                            ForEach(room.memberIds, id: \.self) { id in
                                HStack {
                                    if let p = store.person(id) { PersonRow(p: p) } else { Text(store.name(id)) }
                                    Spacer()
                                    if room.adminIds.contains(id) { Text("Trưởng nhóm").mtFont(.caption).foregroundStyle(Color.mtBrandPrimary) }
                                }
                                .swipeActions {
                                    if room.adminIds.contains(store.me.id) && id != store.me.id {
                                        Button(role: .destructive) { store.removeMember(roomId, id) } label: { Label("Mời ra", systemImage: "person.fill.xmark") }
                                    }
                                }
                            }
                            Button { adding = true } label: { Label("Thêm thành viên", systemImage: "person.badge.plus") }
                        }
                    }
                    Section {
                        if room.kind == .direct, let other = room.memberIds.first(where: { $0 != store.me.id }) {
                            if store.blocked.contains(other) {
                                Button("Bỏ chặn \(store.name(other))") { store.unblock(other) }
                            } else {
                                Button("Chặn \(store.name(other))", role: .destructive) { store.block(other); notice = "Đã chặn. Người này không nhắn được cho bạn nữa." }
                            }
                        }
                        if room.kind != .bot { Button("Báo cáo cuộc trò chuyện", role: .destructive) { reporting = true } }
                        if room.kind == .group && !room.teamRoom { Button("Rời nhóm", role: .destructive) { leaving = true } }
                    }
                }
                .navigationTitle("Thông tin").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Xong") { dismiss() } } }
                .sheet(isPresented: $adding) {
                    NavigationStack {
                        List(store.people.filter { !room.memberIds.contains($0.id) }) { p in
                            Button { if picked.contains(p.id) { picked.remove(p.id) } else { picked.insert(p.id) } } label: {
                                HStack { PersonRow(p: p); Spacer(); Image(systemName: picked.contains(p.id) ? "checkmark.circle.fill" : "circle").foregroundStyle(Color.mtBrandPrimary) }
                            }.buttonStyle(.plain)
                        }
                        .navigationTitle("Thêm thành viên").navigationBarTitleDisplayMode(.inline)
                        .toolbar {
                            ToolbarItem(placement: .cancellationAction) { Button("Hủy") { adding = false } }
                            ToolbarItem(placement: .confirmationAction) { Button("Thêm") { store.addMembers(roomId, Array(picked)); picked = []; adding = false }.disabled(picked.isEmpty) }
                        }
                    }
                }
                .sheet(isPresented: $reporting) { ReportSheet(roomId: roomId, message: nil) { notice = $0 } }
                .confirmationDialog("Rời nhóm \(room.name)?", isPresented: $leaving, titleVisibility: .visible) {
                    Button("Rời nhóm", role: .destructive) { store.leave(roomId); dismiss() }
                }
                .alert(notice ?? "", isPresented: Binding(get: { notice != nil }, set: { if !$0 { notice = nil } })) { Button("OK") { notice = nil } }
            }
        }
    }
}

/// Báo cáo tin nhắn / cuộc trò chuyện (Apple 1.2): chọn lý do, gửi chủ hệ thống xử lý trên web.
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
                if let m = message, !m.text.isEmpty { Section("Tin nhắn") { Text(m.text).lineLimit(4) } }
                Section("Lý do") {
                    Picker("Lý do", selection: $reason) { ForEach(Self.reasons, id: \.self) { Text($0) } }.pickerStyle(.inline).labelsHidden()
                }
                if let m = message, m.senderId != store.me.id {
                    Toggle("Chặn \(store.name(m.senderId))", isOn: $blockToo).tint(Color.mtBrandPrimary)
                }
                Section { Text("Chủ hệ thống sẽ xem tin bị báo cáo và xử lý. Người bị báo cáo không biết ai báo cáo.").mtFont(.caption).foregroundStyle(Color.mtTextSecondary) }
            }
            .navigationTitle("Báo cáo").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Hủy") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(busy ? "Đang gửi…" : "Gửi") {
                        Task {
                            busy = true
                            let ok = await store.report(roomId: roomId, messageId: message?.id, reason: reason)
                            if blockToo, let m = message { store.block(m.senderId) }
                            busy = false; dismiss()
                            done(ok ? "Đã gửi báo cáo. Cảm ơn bạn." : "Chưa gửi được, thử lại sau.")
                        }
                    }.disabled(busy)
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}

/// Ảnh trên máy chủ chat: tải ảnh nhỏ bằng vé (Bearer), chạm xem ảnh gốc.
struct ChatRemoteImage: View {
    let fileId: String
    @State private var img: UIImage?
    @State private var full: UIImage?
    @State private var fullData: Data?
    @State private var showFull = false
    var body: some View {
        Group {
            if let img {
                Image(uiImage: img).resizable().scaledToFit()
            } else {
                ProgressView().frame(width: 200, height: 130).background(Color.mtSurfaceCell)
            }
        }
        .frame(maxWidth: 230, maxHeight: 300).clipShape(.rect(cornerRadius: 10))
        .onTapGesture { showFull = true }
        .task(id: fileId) { if img == nil, let d = await ChatStore.shared.live.fetchFile(fileId, small: true) { img = UIImage(data: d) } }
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

/// Khung xem ảnh toàn màn hình có nút Lưu / Chia sẻ và nút Đóng.
struct ChatImageViewer: View {
    let image: UIImage?
    let rawData: Data?
    let close: () -> Void
    @State private var shareURL: URL?

    var body: some View {
        ZStack(alignment: .top) {
            Color.black.ignoresSafeArea()
            if let image {
                ZoomImage(image: image).ignoresSafeArea()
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
                            .background(.black.opacity(0.6), in: .capsule)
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

/// Mở tệp đã tải (Lưu vào Tệp, mở bằng app khác).
struct ChatShareSheet: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: [url], applicationActivities: nil) }
    func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}


/// Chọn phòng để chuyển tiếp (nhiều phòng, có ô tìm).
struct ForwardSheet: View {
    let count: Int
    let done: ([String]) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var store = ChatStore.shared
    @State private var query = ""
    @State private var picked: Set<String> = []
    private var rooms: [ChatRoom] {
        let k = query.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
        return store.rooms.filter { $0.kind != .bot }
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
                        ChatAvatar(text: r.initials, size: 36)
                        Text(r.name).foregroundStyle(Color.mtTextPrimary).lineLimit(1)
                        Spacer()
                        Image(systemName: picked.contains(r.id) ? "checkmark.circle.fill" : "circle")
                            .font(.system(size: 22)).foregroundStyle(picked.contains(r.id) ? Color.mtBrandPrimary : Color.mtTextSecondary)
                    }
                }.buttonStyle(.plain)
            }
            .listStyle(.plain)
            .searchable(text: $query, prompt: "Tìm người, nhóm")
            .navigationTitle("Chuyển tiếp \(count) tin").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Gửi (\(picked.count))") { done(Array(picked)); dismiss() }.disabled(picked.isEmpty)
                }
            }
        }
    }
}

/// Xem ảnh phóng to (ảnh báo cáo dài): vừa chiều ngang, cuộn dọc, chụm hai ngón để phóng, chạm hai lần để phóng nhanh.
struct ZoomImage: UIViewRepresentable {
    let image: UIImage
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
        return sv
    }
    func updateUIView(_ sv: UIScrollView, context: Context) {
        if context.coordinator.imageView?.image !== image {
            context.coordinator.imageView?.image = image
            context.coordinator.imageView?.frame = CGRect(origin: .zero, size: image.size)
            (sv as? FitScrollView)?.fitted = false
            sv.setNeedsLayout()
        }
    }
    final class FitScrollView: UIScrollView {
        var fitted = false
        override func layoutSubviews() {
            super.layoutSubviews()
            guard let iv = subviews.compactMap({ $0 as? UIImageView }).first, let img = iv.image, bounds.width > 0 else { return }
            if !fitted {
                iv.frame = CGRect(origin: .zero, size: img.size)
                contentSize = img.size
                let fit = bounds.width / max(1, img.size.width)
                minimumZoomScale = fit
                maximumZoomScale = max(fit * 4, 1)
                zoomScale = fit
                contentOffset = .zero
                fitted = true
            }
            // Ảnh thấp hơn màn hình thì canh giữa theo chiều dọc.
            let h = iv.frame.height
            contentInset.top = max(0, (bounds.height - h) / 2)
        }
    }
    final class Coordinator: NSObject, UIScrollViewDelegate {
        weak var imageView: UIImageView?
        func viewForZooming(in scrollView: UIScrollView) -> UIView? { imageView }
        func scrollViewDidZoom(_ sv: UIScrollView) { sv.setNeedsLayout() }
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
