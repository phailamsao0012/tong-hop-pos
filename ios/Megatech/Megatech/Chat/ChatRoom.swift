import SwiftUI
import PhotosUI
import UniformTypeIdentifiers

/// Phòng chat: bong bóng tin, trả lời trích dẫn, thả cảm xúc, thu hồi (24 giờ), ghim, đã gửi / đã xem, đang soạn tin,
/// gửi chữ, emoji (bàn phím), ảnh, file; tìm trong phòng; báo cáo tin, chặn người.
struct ChatRoomView: View {
    let roomId: String
    @State private var store = ChatStore.shared
    @State private var draft = ""
    @State private var replyTo: ChatMessage?
    @State private var photo: PhotosPickerItem?
    @State private var pickFile = false
    @State private var info = false
    @State private var reporting: ChatMessage?
    @State private var searching = false
    @State private var query = ""
    @State private var jump: String?
    @State private var notice: String?
    @FocusState private var typing: Bool

    private static let quick = ["👍", "❤️", "😆", "😮", "😢", "😡"]
    private var room: ChatRoom? { store.rooms.first { $0.id == roomId } }

    var body: some View {
        if let room {
            content(room)
        } else {
            ContentUnavailableView("Không còn cuộc trò chuyện này", systemImage: "bubble.left.and.exclamationmark.bubble.right")
        }
    }

    @ViewBuilder private func content(_ room: ChatRoom) -> some View {
        let blocked = room.kind == .direct && room.memberIds.contains { store.blocked.contains($0) }
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 6) {
                    if room.more {
                        Button("Xem tin cũ hơn") { Task { await store.openRoom(roomId, older: true) } }
                            .font(.system(size: 13, weight: .semibold)).foregroundStyle(Color.mtBrandPrimary).padding(.vertical, 6)
                    }
                    ForEach(Array(room.messages.enumerated()), id: \.element.id) { i, m in
                        let prev = i > 0 ? room.messages[i - 1] : nil
                        if prev == nil || VNDate.string(prev!.at) != VNDate.string(m.at) {
                            Text(Fmt.weekday(m.at)).font(.system(size: 12, weight: .medium)).foregroundStyle(Color.mtTextSecondary)
                                .padding(.horizontal, 10).padding(.vertical, 3).background(Color.mtSurfaceCell, in: .capsule).padding(.vertical, 6)
                        }
                        bubble(m, in: room, showName: room.kind == .group && m.senderId != store.me.id && prev?.senderId != m.senderId, isLastMine: m.senderId == store.me.id && m.id == room.messages.last(where: { $0.senderId == store.me.id })?.id)
                            .id(m.id)
                            .background(jump == m.id ? Color.mtWarningBg.opacity(0.7) : .clear, in: .rect(cornerRadius: 12))
                    }
                    if !room.typing.isEmpty {
                        HStack { Text("\(room.typing.map { store.name($0).split(separator: " ").last.map(String.init) ?? "" }.joined(separator: ", ")) đang soạn tin…").font(.system(size: 13).italic()).foregroundStyle(Color.mtTextSecondary); Spacer() }
                            .padding(.horizontal, 4).id("typing")
                    }
                }
                .padding(.horizontal, 12).padding(.vertical, 8)
            }
            .scrollDismissesKeyboard(.interactively)
            .defaultScrollAnchor(.bottom)
            .background(Color.mtBackground)
            .onChange(of: room.messages.count) { _, _ in withAnimation { proxy.scrollTo(room.messages.last?.id, anchor: .bottom) } }
            .onChange(of: jump) { _, id in
                guard let id else { return }
                withAnimation { proxy.scrollTo(id, anchor: .center) }
                Task { try? await Task.sleep(for: .seconds(1.5)); if jump == id { jump = nil } }
            }
            .safeAreaInset(edge: .top, spacing: 0) {
                VStack(spacing: 0) {
                    if let p = room.messages.last(where: { $0.pinned && !$0.recalled }) {
                        Button { jump = p.id } label: {
                            HStack(spacing: 8) {
                                Image(systemName: "pin.fill").foregroundStyle(Color.mtBrandPrimary)
                                Text(p.text.isEmpty ? (p.attachment?.name ?? "Tin đã ghim") : p.text).lineLimit(1).foregroundStyle(Color.mtTextPrimary)
                                Spacer()
                            }.font(.system(size: 13)).padding(.horizontal, 14).padding(.vertical, 8).background(Color.mtSurfaceCard)
                        }.buttonStyle(.plain)
                        Divider()
                    }
                    if searching { searchPanel(room) }
                }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if blocked {
                Text("Bạn đã chặn người này. Bỏ chặn ở thông tin cuộc trò chuyện.").mtFont(.caption).foregroundStyle(Color.mtTextSecondary)
                    .frame(maxWidth: .infinity).padding(14).background(.bar)
            } else if room.kind == .bot {
                Text("Bot chỉ gửi báo cáo, không trả lời tin nhắn.").mtFont(.caption).foregroundStyle(Color.mtTextSecondary)
                    .frame(maxWidth: .infinity).padding(14).background(.bar)
            } else {
                inputBar(room)
            }
        }
        .navigationTitle(room.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Button { withAnimation { searching.toggle(); if !searching { query = "" } } } label: { Image(systemName: "magnifyingglass") }.accessibilityLabel("Tìm trong cuộc trò chuyện")
                Button { info = true } label: { Image(systemName: "info.circle") }.accessibilityLabel("Thông tin")
            }
        }
        .toolbar(.hidden, for: .tabBar)
        .sheet(isPresented: $info) { RoomInfoView(roomId: roomId) }
        .sheet(item: $reporting) { m in ReportSheet(roomId: roomId, message: m) { notice = $0 } }
        .sheet(isPresented: Binding(get: { shareURL != nil }, set: { if !$0 { shareURL = nil } })) { if let u = shareURL { ChatShareSheet(url: u) } }
        .fileImporter(isPresented: $pickFile, allowedContentTypes: [.item]) { result in
            guard case .success(let url) = result else { return }
            let ok = url.startAccessingSecurityScopedResource(); defer { if ok { url.stopAccessingSecurityScopedResource() } }
            let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
            guard size <= 50 * 1024 * 1024 else { notice = "File quá 50 MB, chưa gửi được."; return }
            store.send(roomId, text: "", replyTo: replyTo?.id, attachment: ChatAttachment(kind: .file, name: url.lastPathComponent, bytes: size, localData: try? Data(contentsOf: url)))
            replyTo = nil
        }
        .onChange(of: photo) { _, item in
            guard let item else { return }
            Task {
                if let data = try? await item.loadTransferable(type: Data.self) {
                    let jpg = UIImage(data: data).flatMap { Self.shrink($0).jpegData(compressionQuality: 0.7) } ?? data
                    store.send(roomId, text: "", replyTo: replyTo?.id, attachment: ChatAttachment(kind: .image, name: "anh.jpg", bytes: jpg.count, localData: jpg))
                    replyTo = nil
                }
                photo = nil
            }
        }
        .alert(notice ?? "", isPresented: Binding(get: { notice != nil }, set: { if !$0 { notice = nil } })) { Button("OK") { notice = nil } }
        .onAppear { store.markRead(roomId); store.visibleRoomId = roomId }
        .task(id: roomId) { if !(room.loaded) { await store.openRoom(roomId) }; store.markRead(roomId) }
        .onChange(of: draft) { _, v in if !v.isEmpty { store.typing(roomId) } }
        .onDisappear { if store.visibleRoomId == roomId { store.visibleRoomId = nil } }
    }

    /// Ảnh tự nén: cạnh dài tối đa 1600 điểm ảnh (plan: tiết kiệm ổ PC).
    static func shrink(_ img: UIImage, side maxSide: CGFloat = 1600) -> UIImage {
        let s = max(img.size.width, img.size.height)
        guard s > maxSide else { return img }
        let k = maxSide / s
        let size = CGSize(width: img.size.width * k, height: img.size.height * k)
        return UIGraphicsImageRenderer(size: size).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
    }

    // MARK: Bong bóng
    @ViewBuilder private func bubble(_ m: ChatMessage, in room: ChatRoom, showName: Bool, isLastMine: Bool) -> some View {
        let mine = m.senderId == store.me.id
        if m.isBot && room.kind != .bot {
            Text(m.text).font(.system(size: 12)).foregroundStyle(Color.mtTextSecondary).frame(maxWidth: .infinity).padding(.vertical, 4)
        } else {
            HStack(alignment: .bottom, spacing: 6) {
                if mine { Spacer(minLength: 48) }
                if !mine && room.kind == .group { ChatAvatar(text: store.person(m.senderId)?.initials ?? "?", size: 28).opacity(showName ? 1 : 0) }
                VStack(alignment: mine ? .trailing : .leading, spacing: 3) {
                    VStack(alignment: .leading, spacing: 4) {
                        if showName { Text(m.senderName ?? store.name(in: room, m.senderId)).font(.system(size: 12, weight: .semibold)).foregroundStyle(Color.mtBrandPrimary) }
                        if m.recalled {
                            Text("Tin nhắn đã thu hồi").font(.system(size: 15).italic()).foregroundStyle(Color.mtTextSecondary)
                        } else {
                            if let r = m.replyTo, let q = room.messages.first(where: { $0.id == r }) {
                                Button { jump = q.id } label: {
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(store.name(q.senderId)).font(.system(size: 12, weight: .semibold))
                                        Text(q.recalled ? "Tin nhắn đã thu hồi" : q.text.isEmpty ? (q.attachment?.kind == .image ? "[Ảnh]" : "[File]") : q.text).font(.system(size: 12)).lineLimit(2)
                                    }
                                    .foregroundStyle(Color.mtTextSecondary).padding(.leading, 8)
                                    .overlay(alignment: .leading) { Rectangle().fill(Color.mtBrandPrimary).frame(width: 3) }
                                }.buttonStyle(.plain)
                            }
                            if let a = m.attachment { attachment(a) }
                            if !m.text.isEmpty { Text(m.text).font(.system(size: 16)).foregroundStyle(Color.mtTextPrimary).textSelection(.enabled) }
                        }
                        Text(Fmt.hm(m.at)).font(.system(size: 11)).foregroundStyle(Color.mtTextSecondary)
                    }
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    .background(mine ? Color.mtSuccessBg : Color.mtSurfaceCard, in: .rect(cornerRadius: 16))
                    .overlay { if !mine { RoundedRectangle(cornerRadius: 16).stroke(Color.mtCardBorder) } }
                    .contextMenu { if !m.recalled { menu(m) } }
                    if !m.reactions.isEmpty {
                        HStack(spacing: 4) {
                            ForEach(m.reactions.keys.sorted(), id: \.self) { e in
                                Button { store.toggleReaction(roomId, m.id, e) } label: {
                                    Text("\(e) \(m.reactions[e]?.count ?? 0)").font(.system(size: 12)).padding(.horizontal, 7).padding(.vertical, 2)
                                        .background(Color.mtSurfaceCard, in: .capsule).overlay(Capsule().stroke(Color.mtCardBorder))
                                }.buttonStyle(.plain)
                            }
                        }
                    }
                    if mine && isLastMine && !m.recalled {
                        Text(stateText(m, room)).font(.system(size: 11)).foregroundStyle(m.state == .failed ? Color.mtDangerInk : Color.mtTextSecondary)
                    }
                }
                if !mine { Spacer(minLength: 48) }
            }
        }
    }

    private func stateText(_ m: ChatMessage, _ room: ChatRoom) -> String {
        switch m.state {
        case .sending: return "Đang gửi…"
        case .failed: return "Chưa gửi được"
        case .sent: return "Đã gửi"
        case .seen: return room.kind == .direct ? "Đã xem" : "Đã xem \(m.seenBy)"
        }
    }

    @ViewBuilder private func attachment(_ a: ChatAttachment) -> some View {
        switch a.kind {
        case .image:
            if let d = a.localData, let img = UIImage(data: d) {
                Image(uiImage: img).resizable().scaledToFit().frame(maxWidth: 230, maxHeight: 300).clipShape(.rect(cornerRadius: 10))
            } else if let fid = a.url {
                ChatRemoteImage(fileId: fid)
            } else {
                Image(systemName: "photo").font(.system(size: 40)).foregroundStyle(Color.mtTextSecondary)
                    .frame(width: 200, height: 130).background(Color.mtSurfaceCell, in: .rect(cornerRadius: 10))
            }
        case .file:
            Button { if let fid = a.url { Task { await openFile(fid, name: a.name) } } } label: { fileLabel(a) }.buttonStyle(.plain)
        }
    }

    @State private var shareURL: URL?
    private func openFile(_ fid: String, name: String) async {
        guard let d = await store.live.fetchFile(fid, small: false) else { notice = "Chưa tải được tệp."; return }
        let u = FileManager.default.temporaryDirectory.appendingPathComponent((name as NSString).lastPathComponent.isEmpty ? "tep" : (name as NSString).lastPathComponent)
        try? d.write(to: u)
        shareURL = u
    }

    @ViewBuilder private func fileLabel(_ a: ChatAttachment) -> some View {
        switch a.kind {
        case .image: EmptyView()
        case .file:
            HStack(spacing: 10) {
                Image(systemName: "doc.fill").font(.system(size: 26)).foregroundStyle(Color.mtBrandPrimary)
                VStack(alignment: .leading, spacing: 2) {
                    Text(a.name).font(.system(size: 14, weight: .semibold)).foregroundStyle(Color.mtTextPrimary).lineLimit(2)
                    Text(Fmt.bytes(a.bytes)).font(.system(size: 12)).foregroundStyle(Color.mtTextSecondary)
                }
            }.frame(maxWidth: 240, alignment: .leading)
        }
    }

    @ViewBuilder private func menu(_ m: ChatMessage) -> some View {
        ControlGroup {
            ForEach(Self.quick, id: \.self) { e in Button(e) { store.toggleReaction(roomId, m.id, e) } }
        }
        Button { replyTo = m; typing = true } label: { Label("Trả lời", systemImage: "arrowshape.turn.up.left") }
        if !m.text.isEmpty { Button { UIPasteboard.general.string = m.text } label: { Label("Sao chép", systemImage: "doc.on.doc") } }
        Button { store.togglePin(roomId, m.id) } label: { Label(m.pinned ? "Bỏ ghim" : "Ghim", systemImage: m.pinned ? "pin.slash" : "pin") }
        if store.canRecall(m) { Button(role: .destructive) { store.recall(roomId, m.id) } label: { Label("Thu hồi", systemImage: "arrow.uturn.backward") } }
        if m.senderId != store.me.id { Button(role: .destructive) { reporting = m } label: { Label("Báo cáo", systemImage: "exclamationmark.bubble") } }
    }

    // MARK: Ô nhập
    @ViewBuilder private func inputBar(_ room: ChatRoom) -> some View {
        VStack(spacing: 0) {
            if let r = replyTo {
                HStack(spacing: 8) {
                    Rectangle().fill(Color.mtBrandPrimary).frame(width: 3)
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Trả lời \(store.name(r.senderId))").font(.system(size: 12, weight: .semibold)).foregroundStyle(Color.mtBrandPrimary)
                        Text(r.text.isEmpty ? (r.attachment?.kind == .image ? "[Ảnh]" : "[File]") : r.text).font(.system(size: 12)).foregroundStyle(Color.mtTextSecondary).lineLimit(1)
                    }
                    Spacer()
                    Button { replyTo = nil } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Color.mtTextSecondary) }.accessibilityLabel("Bỏ trả lời")
                }
                .frame(height: 38).padding(.horizontal, 12).padding(.top, 6)
            }
            HStack(alignment: .bottom, spacing: 8) {
                Menu {
                    Button { pickFile = true } label: { Label("Gửi file", systemImage: "paperclip") }
                } label: {
                    Image(systemName: "plus.circle.fill").font(.system(size: 26)).foregroundStyle(Color.mtBrandPrimary)
                }.accessibilityLabel("Thêm")
                PhotosPicker(selection: $photo, matching: .images) {
                    Image(systemName: "photo.fill").font(.system(size: 22)).foregroundStyle(Color.mtBrandPrimary)
                }.accessibilityLabel("Gửi ảnh")
                TextField("Nhập tin nhắn", text: $draft, axis: .vertical)
                    .lineLimit(1...5).focused($typing)
                    .padding(.horizontal, 12).padding(.vertical, 9)
                    .background(Color.mtSurfaceCell, in: .rect(cornerRadius: 20))
                    .overlay(RoundedRectangle(cornerRadius: 20).stroke(Color.mtCardBorder))
                Button {
                    let t = draft.trimmingCharacters(in: .whitespacesAndNewlines)
                    guard !t.isEmpty else { return }
                    store.send(roomId, text: t, replyTo: replyTo?.id, attachment: nil)
                    draft = ""; replyTo = nil
                } label: {
                    Image(systemName: "paperplane.fill").font(.system(size: 20)).foregroundStyle(draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? Color.mtTextSecondary : Color.mtBrandPrimary)
                        .frame(width: 36, height: 36)
                }.accessibilityLabel("Gửi")
            }
            .padding(.horizontal, 10).padding(.vertical, 8)
        }
        .background(.bar)
    }

    // MARK: Tìm trong phòng
    @ViewBuilder private func searchPanel(_ room: ChatRoom) -> some View {
        let k = query.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
        let hits = k.isEmpty ? [] : room.messages.filter { !$0.recalled && $0.text.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN")).contains(k) }
        VStack(spacing: 0) {
            TextField("Tìm trong cuộc trò chuyện", text: $query).textFieldStyle(.roundedBorder).padding(10)
            if !hits.isEmpty {
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(hits.reversed()) { m in
                            Button { jump = m.id; searching = false; query = "" } label: {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("\(store.name(m.senderId)) · \(Fmt.chatTime(m.at))").font(.system(size: 12)).foregroundStyle(Color.mtTextSecondary)
                                    Text(m.text).font(.system(size: 14)).foregroundStyle(Color.mtTextPrimary).lineLimit(2)
                                }.frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 14).padding(.vertical, 8)
                            }.buttonStyle(.plain)
                            Divider()
                        }
                    }
                }.frame(maxHeight: 220)
            } else if !k.isEmpty {
                Text("Không thấy tin nào.").mtFont(.caption).foregroundStyle(Color.mtTextSecondary).padding(.bottom, 10)
            }
            Divider()
        }
        .background(Color.mtSurfaceCard)
    }
}
