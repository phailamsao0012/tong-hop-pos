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
    /// Cách đáy dưới 40 điểm coi như đang ở cuối (số đo theo Telegram iOS); xa hơn thì hiện nút mũi tên xuống + số tin mới.
    @State private var atBottom = true
    @State private var newBelow = 0
    @State private var lastMsgId: String?
    @State private var knownLastCount = 0
    @State private var viewMaxY: CGFloat = 0
    @State private var endY: CGFloat = 0
    @State private var recentEmoji: [String] = UserDefaults.standard.stringArray(forKey: "thp_chat_emoji_gan_day") ?? []
    @State private var emojiPanel = false
    private static let emojis = Array("😀😁😂🤣😊😍😘😎🤔😴😅😭😡👍👎👏🙏💪🤝👌✌️❤️🧡💚💙💯🔥🎉✅❌⚠️📌📞📦💰📈📉🐔🐷🐟🌾💊🙌😢😮🥰😇🤗😬🙄😤").map(String.init)
    /// Tin chưa đọc đầu tiên lúc mở phòng: thanh "Tin chưa đọc" và mở phòng nhảy tới đây.
    @State private var unreadAnchor: String?
    /// Vuốt trái 1 tin để trả lời.
    @State private var swipeId: String?
    @State private var swipeDX: CGFloat = 0
    @State private var swipeArmed = false
    @State private var failedPick: ChatMessage?
    /// Chọn nhiều tin (vòng tròn bên trái), thanh dưới: Sao chép · Chuyển tiếp.
    @State private var selecting = false
    @State private var selected: Set<String> = []
    @State private var forwarding: [ChatMessage] = []
    /// Chạm thanh ngày mở lịch để nhảy tới ngày.
    @State private var pickDay = false
    /// Nhấn giữ 1 tin: màn mờ tối, hàng cảm xúc dưới tin, menu lưới 4 cột (cách Zalo làm).
    @State private var pressed: ChatMessage?
    /// "Đã xoá N tin | Khôi phục" (4 giây).
    @State private var undoIds: [String] = []
    @State private var day = Date.now
    @State private var previewImage: UIImage?
    @FocusState private var typing: Bool

    private static let linkDetector = try? NSDataDetector(
        types: NSTextCheckingResult.CheckingType.link.rawValue | NSTextCheckingResult.CheckingType.phoneNumber.rawValue
    )
    private static func linkedText(_ text: String) -> AttributedString {
        var attr = AttributedString(text)
        guard let detector = linkDetector, !text.isEmpty else { return attr }
        let nsRange = NSRange(text.startIndex..<text.endIndex, in: text)
        for match in detector.matches(in: text, options: [], range: nsRange) {
            guard let strRange = Range(match.range, in: text),
                  let lo = AttributedString.Index(strRange.lowerBound, within: attr),
                  let hi = AttributedString.Index(strRange.upperBound, within: attr),
                  lo < hi else { continue }
            var target: URL?
            if match.resultType == .link {
                target = match.url
            } else if match.resultType == .phoneNumber, let phone = match.phoneNumber {
                let digits = phone.filter { $0.isNumber || $0 == "+" }
                if !digits.isEmpty { target = URL(string: "tel:\(digits)") }
            }
            if let target {
                attr[lo..<hi].link = target
                attr[lo..<hi].underlineStyle = .single
            }
        }
        return attr
    }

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
        let msgs = room.messages.filter { !store.hidden.contains($0.id) }
        ScrollViewReader { proxy in
            scroller(room, msgs, proxy)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if blocked {
                Text("Bạn đã chặn người này. Bỏ chặn ở thông tin cuộc trò chuyện.").mtFont(.caption).foregroundStyle(Color.mtTextSecondary)
                    .frame(maxWidth: .infinity).padding(14).background(.bar)
            } else if room.kind == .bot {
                Text("Hệ thống chỉ gửi báo cáo và nhắc việc, không nhận tin trả lời.").mtFont(.caption).foregroundStyle(Color.mtTextSecondary)
                    .frame(maxWidth: .infinity).padding(14).background(.bar)
            } else if selecting {
                selectBar(room)
            } else {
                inputBar(room)
            }
        }
        .navigationTitle(room.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                if selecting { Button("Xong") { withAnimation { selecting = false; selected = [] } } } else {
                Button { withAnimation { searching.toggle(); if !searching { query = "" } } } label: { Image(systemName: "magnifyingglass") }.accessibilityLabel("Tìm trong cuộc trò chuyện")
                Button { info = true } label: { Image(systemName: "info.circle") }.accessibilityLabel("Thông tin")
                }
            }
        }
        .toolbar(.hidden, for: .tabBar)
        .sheet(isPresented: $info) { RoomInfoView(roomId: roomId) }
        .fullScreenCover(item: $pressed) { m in
            pressMenu(m, in: room).presentationBackground(.clear)
        }
        .overlay(alignment: .bottom) {
            if !undoIds.isEmpty {
                HStack(spacing: 12) {
                    Text("Đã xoá \(undoIds.count) tin").foregroundStyle(.white)
                    Divider().frame(height: 16).overlay(Color.white.opacity(0.4))
                    Button("Khôi phục") { undoIds.forEach { store.hidden.remove($0) }; undoIds = [] }.foregroundStyle(Color.green).bold()
                }
                .font(.system(size: 14)).padding(.horizontal, 16).padding(.vertical, 10)
                .background(Color.black.opacity(0.8), in: .capsule).padding(.bottom, 80)
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.easeOut(duration: 0.2), value: undoIds)
        .sheet(isPresented: Binding(get: { !forwarding.isEmpty }, set: { if !$0 { forwarding = [] } })) {
            ForwardSheet(count: forwarding.count) { ids in
                store.forward(forwarding, to: ids)
                notice = "Đã chuyển tiếp tới \(ids.count) cuộc trò chuyện."
                selecting = false; selected = []
            }
        }
        .sheet(isPresented: $pickDay) {
            NavigationStack {
                DatePicker("Ngày", selection: $day, in: (room.messages.first?.at ?? .now)...Date.now, displayedComponents: .date)
                    .datePickerStyle(.graphical).environment(\.locale, Locale(identifier: "vi_VN")).padding()
                    .navigationTitle("Nhảy tới ngày").navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { pickDay = false } }
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Đi tới") {
                                let k = VNDate.string(day)
                                jump = room.messages.first { VNDate.string($0.at) >= k }?.id ?? room.messages.last?.id
                                pickDay = false
                            }
                        }
                    }
            }.presentationDetents([.medium, .large])
        }
        .sheet(item: $reporting) { m in ReportSheet(roomId: roomId, message: m) { notice = $0 } }
        .sheet(isPresented: Binding(get: { shareURL != nil }, set: { if !$0 { shareURL = nil } })) { if let u = shareURL { ChatShareSheet(url: u) } }
        .fullScreenCover(isPresented: Binding(get: { previewImage != nil }, set: { if !$0 { previewImage = nil } })) {
            if let img = previewImage {
                ChatImageViewer(image: img, rawData: nil) { previewImage = nil }
            }
        }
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
        .onAppear {
            draft = store.drafts[roomId] ?? ""
            if room.unread > 0, room.messages.count >= room.unread { unreadAnchor = room.messages[room.messages.count - room.unread].id }
            store.markRead(roomId); store.visibleRoomId = roomId
        }
        .task(id: roomId) { if !(room.loaded) { await store.openRoom(roomId) }; store.markRead(roomId) }
        .onChange(of: draft) { _, v in
            if !v.isEmpty { store.typing(roomId) }
        }
        .onDisappear {
            let d = draft.trimmingCharacters(in: .whitespacesAndNewlines)
            store.drafts[roomId] = d.isEmpty ? nil : draft
            if store.visibleRoomId == roomId { store.visibleRoomId = nil }
        }
        .confirmationDialog("Tin chưa gửi được", isPresented: Binding(get: { failedPick != nil }, set: { if !$0 { failedPick = nil } }), titleVisibility: .visible) {
            Button("Gửi lại") { if let m = failedPick { store.retry(roomId, m.id) } }
            Button("Xoá tin này", role: .destructive) { if let m = failedPick { store.discard(roomId, m.id) } }
        }
    }

    @ViewBuilder private func messageRow(_ i: Int, _ msgs: [ChatMessage], _ room: ChatRoom) -> some View {
        let m = msgs[i]
        let prev = i > 0 ? msgs[i - 1] : nil
        let next = i + 1 < msgs.count ? msgs[i + 1] : nil
        let first = !Self.sameGroup(prev, m), last = !Self.sameGroup(m, next)
        if prev == nil || VNDate.string(prev!.at) != VNDate.string(m.at) {
            Button { day = m.at; pickDay = true } label: {
                Text(Fmt.chatDay(m.at)).font(.system(size: 12, weight: .medium)).foregroundStyle(Color.mtTextSecondary)
                    .padding(.horizontal, 10).padding(.vertical, 3).background(Color.mtTextSecondary.opacity(0.14), in: .capsule)
            }.buttonStyle(.plain).padding(.vertical, 8).accessibilityHint("Chọn ngày để nhảy tới")
        }
        if m.id == unreadAnchor {
            Text("Tin chưa đọc").font(.system(size: 12, weight: .semibold)).foregroundStyle(Color.mtTextSecondary)
                .frame(maxWidth: .infinity, minHeight: 25).background(Color.mtSurfaceCell).padding(.vertical, 6).id("chua-doc")
        }
        HStack(spacing: 8) {
            if selecting && !m.recalled && !(m.isBot && room.kind != .bot) {
                Image(systemName: selected.contains(m.id) ? "checkmark.circle.fill" : "circle").font(.system(size: 22))
                    .foregroundStyle(selected.contains(m.id) ? Color.mtBrandPrimary : Color.mtTextSecondary)
            }
            bubble(m, in: room, first: first, last: last, isLastMine: m.senderId == store.me.id && m.id == msgs.last(where: { $0.senderId == store.me.id })?.id)
                .allowsHitTesting(!selecting)
        }
        .contentShape(.rect)
        .onTapGesture {
            guard selecting, !m.recalled else { return }
            if selected.contains(m.id) { selected.remove(m.id) } else { selected.insert(m.id) }
        }
            .padding(.top, first ? 8 : 2)
            .padding(.horizontal, 12).background(jump == m.id ? Color.mtBrandPrimary.opacity(0.14) : .clear).padding(.horizontal, -12)
            .id(m.id)
            .transition(.asymmetric(insertion: .move(edge: .bottom).combined(with: .opacity), removal: .opacity))
    }

    @ViewBuilder private func messageList(_ room: ChatRoom, _ msgs: [ChatMessage]) -> some View {
        ScrollView {
            VStack(spacing: 0) {
                LazyVStack(spacing: 0) {
                    if room.more {
                        Button("Xem tin cũ hơn") { Task { await store.openRoom(roomId, older: true) } }
                            .font(.system(size: 13, weight: .semibold)).foregroundStyle(Color.mtBrandPrimary).padding(.vertical, 6)
                    }
                    ForEach(Array(msgs.enumerated()), id: \.element.id) { i, m in
                        messageRow(i, msgs, room)
                    }
                    if !room.typing.isEmpty {
                        HStack { Text("\(room.typing.map { store.name($0).split(separator: " ").last.map(String.init) ?? "" }.joined(separator: ", ")) đang soạn tin…").font(.system(size: 13).italic()).foregroundStyle(Color.mtTextSecondary); Spacer() }
                            .padding(.horizontal, 4).padding(.top, 6).id("typing")
                    }
                }
                Color.clear.frame(height: 1).id("cuoi")
                    .onGeometryChange(for: CGFloat.self) { $0.frame(in: .global).minY } action: { y in endY = y; checkBottom() }
            }
            .padding(.horizontal, 12).padding(.vertical, 8)
        }
    }

    @ViewBuilder private func scroller(_ room: ChatRoom, _ msgs: [ChatMessage], _ proxy: ScrollViewProxy) -> some View {
        messageList(room, msgs)
            .simultaneousGesture(TapGesture().onEnded { if emojiPanel { withAnimation(.easeOut(duration: 0.2)) { emojiPanel = false } } })
        .onGeometryChange(for: CGFloat.self) { $0.frame(in: .global).maxY } action: { viewMaxY = $0; checkBottom() }
        .scrollDismissesKeyboard(.interactively)
        .defaultScrollAnchor(.bottom)
        .background(Color.mtBackground)
        .overlay(alignment: .bottomTrailing) {
            if !atBottom {
                Button { withAnimation(.spring(duration: 0.3)) { proxy.scrollTo("cuoi", anchor: .bottom) }; newBelow = 0 } label: {
                    Image(systemName: "chevron.down").font(.system(size: 16, weight: .semibold)).foregroundStyle(Color.mtTextSecondary)
                        .frame(width: 40, height: 40).background(Color.mtSurfaceCard, in: .circle)
                        .overlay(Circle().stroke(Color.mtCardBorder)).shadow(color: .black.opacity(0.08), radius: 4, y: 2)
                        .overlay(alignment: .top) {
                            if newBelow > 0 {
                                Text("\(min(newBelow, 99))").font(.system(size: 11, weight: .bold)).foregroundStyle(.white)
                                    .padding(.horizontal, 5).frame(minWidth: 18, minHeight: 18).background(Color.mtBrandPrimary, in: .capsule).offset(y: -9)
                            }
                        }
                }
                .buttonStyle(.plain).accessibilityLabel("Xuống tin mới nhất").padding(12).transition(.scale.combined(with: .opacity))
            }
        }
        .animation(.easeOut(duration: 0.2), value: atBottom)
        .onChange(of: room.messages.last?.id, initial: true) { oldId, newId in
            let count = room.messages.count
            defer { lastMsgId = newId; knownLastCount = count }
            guard let newId, let oldId, newId != oldId else { return }
            let mineLast = room.messages.last?.senderId == store.me.id
            if atBottom || mineLast {
                newBelow = 0
                withAnimation(.spring(duration: 0.3)) { proxy.scrollTo("cuoi", anchor: .bottom) }
                // Lần 2 sau khi bong bóng mới dựng xong (tránh tin vừa gửi bị ô nhập che).
                Task { try? await Task.sleep(for: .milliseconds(60)); withAnimation(.easeOut(duration: 0.2)) { proxy.scrollTo("cuoi", anchor: .bottom) } }
            } else if count >= knownLastCount {
                if let prevIdx = room.messages.firstIndex(where: { $0.id == oldId }) {
                    let added = count - 1 - prevIdx
                    if added > 0 { newBelow += added }
                } else {
                    newBelow += 1
                }
            }
        }
        .onChange(of: jump) { _, id in
            guard let id else { return }
            withAnimation { proxy.scrollTo(id, anchor: .center) }
            // Nháy sáng tin được nhảy tới 0,7 giây rồi mờ dần 0,3 giây (theo Telegram iOS).
            Task { try? await Task.sleep(for: .seconds(0.7)); if jump == id { withAnimation(.easeOut(duration: 0.3)) { jump = nil } } }
        }
        .onChange(of: unreadAnchor) { _, a in
            guard a != nil else { return }
            Task { try? await Task.sleep(for: .milliseconds(80)); proxy.scrollTo("chua-doc", anchor: .top) }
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

    /// Ảnh tự nén: cạnh dài tối đa 1600 điểm ảnh (plan: tiết kiệm ổ PC).
    static func shrink(_ img: UIImage, side maxSide: CGFloat = 1600) -> UIImage {
        let s = max(img.size.width, img.size.height)
        guard s > maxSide else { return img }
        let k = maxSide / s
        let size = CGSize(width: img.size.width * k, height: img.size.height * k)
        return UIGraphicsImageRenderer(size: size).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
    }

    // MARK: Bong bóng
    /// Gộp bong bóng: cùng người gửi, cách nhau dưới 10 phút, cùng ngày (theo Telegram iOS).
    static func sameGroup(_ a: ChatMessage?, _ b: ChatMessage?) -> Bool {
        guard let a, let b else { return false }
        return a.senderId == b.senderId && !a.isBot && !b.isBot && abs(b.at.timeIntervalSince(a.at)) < 600 && VNDate.string(a.at) == VNDate.string(b.at)
    }

    /// Bo góc cụm tin nhắn liên tiếp (16/5 điểm).
    private func shape(mine: Bool, first: Bool, last: Bool) -> UnevenRoundedRectangle {
        let big: CGFloat = 16, small: CGFloat = 5
        return mine
            ? UnevenRoundedRectangle(topLeadingRadius: big, bottomLeadingRadius: big, bottomTrailingRadius: last ? big : small, topTrailingRadius: first ? big : small)
            : UnevenRoundedRectangle(topLeadingRadius: first ? big : small, bottomLeadingRadius: last ? big : small, bottomTrailingRadius: big, topTrailingRadius: big)
    }

    @ViewBuilder private func bubble(_ m: ChatMessage, in room: ChatRoom, first: Bool, last: Bool, isLastMine: Bool) -> some View {
        let mine = m.senderId == store.me.id
        let showName = room.kind == .group && !mine && first
        if m.isBot && room.kind != .bot {
            Text(m.text).font(.system(size: 12)).foregroundStyle(Color.mtTextSecondary).frame(maxWidth: .infinity).padding(.vertical, 4)
        } else {
            let dx = swipeId == m.id ? swipeDX : 0
            let th: CGFloat = mine ? 60 : 45
            HStack(alignment: .bottom, spacing: 6) {
                if mine { Spacer(minLength: 48) }
                if !mine && room.kind == .group { ChatAvatar(text: store.person(m.senderId)?.initials ?? "?", size: 28).opacity(last ? 1 : 0) }
                VStack(alignment: mine ? .trailing : .leading, spacing: 3) {
                    HStack(alignment: .center, spacing: 6) {
                        if mine && m.state == .failed {
                            Button { failedPick = m } label: {
                                Image(systemName: "exclamationmark.circle.fill").font(.system(size: 22)).foregroundStyle(Color.mtDangerInk)
                                    .frame(width: 44, height: 44).contentShape(.rect)
                            }
                            .buttonStyle(.plain).accessibilityLabel("Tin chưa gửi được, chạm để gửi lại")
                        }
                        bubbleBody(m, in: room, mine: mine, showName: showName, last: last)
                            .background(mine ? Color.mtSuccessBg : Color.mtSurfaceCard, in: shape(mine: mine, first: first, last: last))
                            .overlay { shape(mine: mine, first: first, last: last).stroke(jump == m.id ? Color.mtBrandPrimary : mine ? .clear : Color.mtCardBorder, lineWidth: jump == m.id ? 1.5 : 1) }
                            .overlay(alignment: .bottomTrailing) { reactionChip(m, in: room, mine: mine, last: last) }
                            .opacity(pressed?.id == m.id ? 0 : 1)
                            .padding(.bottom, !m.reactions.isEmpty || (last && !mine && !m.recalled) ? 10 : 0)
                            .onLongPressGesture(minimumDuration: 0.3) {
                                guard !m.recalled, !selecting else { return }
                                UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                                typing = false
                                var t = Transaction(); t.disablesAnimations = true
                                withTransaction(t) { pressed = m }
                            }
                    }
                    if mine && isLastMine && !m.recalled && m.state != .failed {
                        Text(stateText(m, room)).font(.system(size: 11)).foregroundStyle(Color.mtTextSecondary)
                            .padding(.horizontal, 8).padding(.vertical, 2).background(Color.mtSurfaceCell, in: .capsule)
                    }
                }
                if !mine { Spacer(minLength: 48) }
            }
            .offset(x: -dx)
            .background(alignment: .trailing) {
                if dx > 4 {
                    Image(systemName: "arrowshape.turn.up.left.fill").font(.system(size: 15)).foregroundStyle(Color.mtBrandPrimary)
                        .frame(width: 33, height: 33).background(Color.mtBrandPrimary.opacity(0.15), in: .circle)
                        .scaleEffect(swipeArmed ? 1.1 : max(0.4, min(1, dx / th)))
                        .opacity(min(1, dx / th)).offset(x: 40 - min(dx, th + 40) / 2)
                }
            }
            .simultaneousGesture(replySwipe(m, th: th))
        }
    }

    /// Vuốt trái 1 tin để trả lời: quá ngưỡng thì rung mạnh 1 lần, thả tay là mở khung trả lời.
    private func replySwipe(_ m: ChatMessage, th: CGFloat) -> some Gesture {
        DragGesture(minimumDistance: 18)
            .onChanged { g in
                guard !m.recalled, abs(g.translation.width) > abs(g.translation.height) * 1.4 else { return }
                let d = max(0, -g.translation.width)
                // Quá ngưỡng thì kéo nặng tay (dây chun), tối đa 120 điểm.
                let v = d <= th ? d : min(120, th + (d - th) * 0.3)
                swipeId = m.id; swipeDX = v
                if (d >= th) != swipeArmed {
                    swipeArmed = d >= th
                    if swipeArmed { UIImpactFeedbackGenerator(style: .heavy).impactOccurred() }
                }
            }
            .onEnded { _ in
                if swipeArmed && swipeId == m.id { replyTo = m; typing = true }
                swipeArmed = false
                withAnimation(.spring(duration: 0.3)) { swipeDX = 0 }
            }
    }

    @ViewBuilder private func bubbleBody(_ m: ChatMessage, in room: ChatRoom, mine: Bool, showName: Bool, last: Bool = true) -> some View {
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
                if !m.text.isEmpty {
                    Text(Self.linkedText(m.text))
                        .font(.system(size: 16))
                        .foregroundStyle(Color.mtTextPrimary)
                        .tint(mine ? Palette.mtBrandPrimary : Palette.accent)
                }
            }
            if last { Text(Fmt.hm(m.at)).font(.system(size: 11)).foregroundStyle(Color.mtTextSecondary) }
        }
        .padding(.horizontal, 12).padding(.vertical, 8)
    }

    /// Viên cảm xúc đè mép dưới bong bóng; chưa có cảm xúc thì tin cuối cụm có nút tim tròn để thả nhanh (cách Zalo làm).
    @ViewBuilder private func reactionChip(_ m: ChatMessage, in room: ChatRoom, mine: Bool, last: Bool) -> some View {
        if !m.recalled {
            if !m.reactions.isEmpty {
                let total = m.reactions.values.reduce(0) { $0 + $1.count }
                HStack(spacing: 1) {
                    ForEach(m.reactions.keys.sorted().prefix(3), id: \.self) { Text($0).font(.system(size: 12)) }
                    if total > 1 { Text("\(total)").font(.system(size: 11)).foregroundStyle(Color.mtTextSecondary).padding(.leading, 2) }
                }
                .padding(.horizontal, 6).padding(.vertical, 2)
                .background(Color.mtSurfaceCard, in: .capsule).overlay(Capsule().stroke(Color.mtCardBorder))
                .contextMenu {
                    ForEach(m.reactions.keys.sorted(), id: \.self) { e in
                        ForEach(m.reactions[e] ?? [], id: \.self) { who in Text("\(e) \(store.name(in: room, who))") }
                    }
                }
                .offset(x: 6, y: 10)
            } else if last && !mine {
                Button { UISelectionFeedbackGenerator().selectionChanged(); store.toggleReaction(roomId, m.id, "❤️") } label: {
                    Image(systemName: "heart").font(.system(size: 11)).foregroundStyle(Color.mtTextSecondary)
                        .frame(width: 24, height: 24).background(Color.mtSurfaceCard, in: .circle).overlay(Circle().stroke(Color.mtCardBorder))
                        .padding(10).contentShape(.rect)
                }
                .buttonStyle(.plain).accessibilityLabel("Thả tim")
                .offset(x: 16, y: 20)
            }
        }
    }

    private func stateText(_ m: ChatMessage, _ room: ChatRoom) -> String {
        switch m.state {
        case .sending: return "Đang gửi"
        case .failed: return "Chưa gửi được"
        case .sent: return "✓ Đã gửi"
        case .seen: return room.kind == .direct ? "✓✓ Đã xem" : "✓✓ Đã xem \(m.seenBy)"
        }
    }

    @ViewBuilder private func attachment(_ a: ChatAttachment) -> some View {
        switch a.kind {
        case .image:
            if let d = a.localData, let img = UIImage(data: d) {
                Image(uiImage: img).resizable().scaledToFit().frame(maxWidth: 230, maxHeight: 300).clipShape(.rect(cornerRadius: 10))
                    .onTapGesture { previewImage = img }
            } else if let fid = a.url {
                ChatRemoteImage(fileId: fid)
            } else {
                Image(systemName: "photo").font(.system(size: 40)).foregroundStyle(Color.mtTextSecondary)
                    .frame(width: 200, height: 130).background(Color.mtSurfaceCell, in: .rect(cornerRadius: 10))
            }
        case .file:
            Button { Task { await openFile(a) } } label: { fileLabel(a) }.buttonStyle(.plain)
        }
    }

    @State private var shareURL: URL?
    private func openFile(_ a: ChatAttachment) async {
        let data: Data?
        if let local = a.localData {
            data = local
        } else if let fid = a.url {
            data = await store.live.fetchFile(fid, small: false)
        } else {
            data = nil
        }
        guard let d = data else { notice = "Chưa tải được tệp."; return }
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("files", isDirectory: true)
            .appendingPathComponent(UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let cleanName = (a.name as NSString).lastPathComponent
        let u = dir.appendingPathComponent(cleanName.isEmpty ? "tep" : cleanName)
        do {
            try d.write(to: u, options: [.atomic, .completeFileProtection])
            shareURL = u
        } catch {
            notice = "Không lưu được tệp tạm."
        }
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
        if m.state != .sending && m.state != .failed { Button { forwarding = [m] } label: { Label("Chuyển tiếp", systemImage: "arrowshape.turn.up.right") } }
        Button { withAnimation { selecting = true; selected = [m.id]; typing = false } } label: { Label("Chọn", systemImage: "checkmark.circle") }
        if store.canRecall(m) { Button(role: .destructive) { store.recall(roomId, m.id) } label: { Label("Thu hồi", systemImage: "arrow.uturn.backward") } }
        if m.senderId != store.me.id { Button(role: .destructive) { reporting = m } label: { Label("Báo cáo", systemImage: "exclamationmark.bubble") } }
    }

    @ViewBuilder private func selectBar(_ room: ChatRoom) -> some View {
        let picked = room.messages.filter { selected.contains($0.id) }
        HStack {
            Button {
                UIPasteboard.general.string = picked.filter { !$0.text.isEmpty }.map { "\(store.name(in: room, $0.senderId)): \($0.text)" }.joined(separator: "\n")
                notice = "Đã sao chép \(picked.count) tin."
                selecting = false; selected = []
            } label: { Label("Sao chép", systemImage: "doc.on.doc") }.disabled(picked.allSatisfy { $0.text.isEmpty })
            Spacer()
            Text("Đã chọn \(picked.count)").font(.system(size: 14, weight: .semibold)).foregroundStyle(Color.mtTextPrimary)
            Spacer()
            Button(role: .destructive) { let ids = picked.map(\.id); selecting = false; selected = []; hideForMe(ids) } label: { Image(systemName: "trash") }
                .disabled(picked.isEmpty).accessibilityLabel("Xoá phía tôi")
            Button { forwarding = picked.filter { $0.state == .sent || $0.state == .seen } } label: { Label("Chuyển tiếp", systemImage: "arrowshape.turn.up.right") }
                .disabled(picked.isEmpty)
        }
        .font(.system(size: 15)).tint(Color.mtBrandPrimary)
        .padding(.horizontal, 16).padding(.vertical, 12).background(.bar)
    }

    /// Ẩn tin trên máy này, hiện "Đã xoá N tin | Khôi phục" 4 giây.
    private func hideForMe(_ ids: [String]) {
        ids.forEach { store.hidden.insert($0) }
        undoIds = ids
        Task { try? await Task.sleep(for: .seconds(4)); if undoIds == ids { undoIds = [] } }
    }

    private struct PressItem: Identifiable { let id: String; let title: String; let icon: String; let tint: Color; let run: () -> Void }

    private func closePress() { var t = Transaction(); t.disablesAnimations = true; withTransaction(t) { pressed = nil } }

    private func pressItems(_ m: ChatMessage, mine: Bool) -> [PressItem] {
        let close = closePress
        var items: [PressItem] = [
            PressItem(id: "tl", title: "Trả lời", icon: "arrowshape.turn.up.left.fill", tint: .blue) { replyTo = m; close(); typing = true },
            PressItem(id: "ct", title: "Chuyển tiếp", icon: "arrowshape.turn.up.right.fill", tint: .blue) { close(); forwarding = [m] },
            PressItem(id: "sc", title: "Sao chép", icon: "doc.on.doc.fill", tint: .blue) { UIPasteboard.general.string = m.text; close() },
            PressItem(id: "gh", title: m.pinned ? "Bỏ ghim" : "Ghim", icon: m.pinned ? "pin.slash.fill" : "pin.fill", tint: .orange) { store.togglePin(roomId, m.id); close() },
            PressItem(id: "cn", title: "Chọn nhiều", icon: "checklist", tint: .teal) { close(); withAnimation { selecting = true; selected = [m.id] } },
        ]
        items += (store.canRecall(m) ? [PressItem(id: "th", title: "Thu hồi", icon: "arrow.uturn.backward", tint: .red) { store.recall(roomId, m.id); close() }] : [])
        items += [PressItem(id: "xo", title: "Xoá phía tôi", icon: "trash.fill", tint: .red) { close(); hideForMe([m.id]) }]
        items += (mine ? [] : [PressItem(id: "bc", title: "Báo cáo", icon: "exclamationmark.bubble.fill", tint: .red) { close(); reporting = m }])
        return items.filter { !(($0.id == "sc") && m.text.isEmpty) && !(($0.id == "ct") && (m.state == .sending || m.state == .failed)) }
    }

    /// Nhấn giữ tin: nền tối mờ, tin nổi giữa màn, hàng cảm xúc dưới tin, menu lưới 4 cột có biểu tượng màu (cách Zalo làm).
    @ViewBuilder private func pressMenu(_ m: ChatMessage, in room: ChatRoom) -> some View {
        let mine = m.senderId == store.me.id
        let shown = pressItems(m, mine: mine)
        ZStack {
            Color.black.opacity(0.72).ignoresSafeArea().onTapGesture { closePress() }
            VStack(alignment: mine ? .trailing : .leading, spacing: 10) {
                ViewThatFits(in: .vertical) {
                    bubbleBody(m, in: room, mine: mine, showName: room.kind == .group && !mine)
                    ScrollView {
                        bubbleBody(m, in: room, mine: mine, showName: room.kind == .group && !mine)
                    }
                }
                .frame(maxHeight: 260)
                .background(mine ? Color.mtSuccessBg : Color.mtSurfaceCard, in: .rect(cornerRadius: 12))
                .clipShape(.rect(cornerRadius: 12))
                .frame(maxWidth: 300, alignment: mine ? .trailing : .leading)
                HStack(spacing: 6) {
                    ForEach(Self.quick, id: \.self) { e in
                        Button { UISelectionFeedbackGenerator().selectionChanged(); store.toggleReaction(roomId, m.id, e); closePress() } label: {
                            Text(e).font(.system(size: 28)).frame(width: 40, height: 40)
                                .background((m.reactions[e]?.contains(store.me.id) ?? false) ? Color.mtSuccessBg : .clear, in: .circle)
                        }.buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, 8).padding(.vertical, 4).background(Color.mtSurfaceCard, in: .capsule)
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 4), spacing: 14) {
                    ForEach(shown) { it in
                        Button(action: it.run) {
                            VStack(spacing: 6) {
                                Image(systemName: it.icon).font(.system(size: 18)).foregroundStyle(it.tint)
                                    .frame(width: 44, height: 44).background(it.tint.opacity(0.12), in: .circle)
                                Text(it.title).font(.system(size: 12)).foregroundStyle(Color.mtTextPrimary).lineLimit(1).minimumScaleFactor(0.8)
                            }.frame(maxWidth: .infinity)
                        }.buttonStyle(.plain)
                    }
                }
                .padding(.vertical, 16).padding(.horizontal, 8).background(Color.mtSurfaceCard, in: .rect(cornerRadius: 16))
            }
            .padding(.horizontal, 16)
        }
    }

    // MARK: Ô nhập
    @ViewBuilder private func inputBar(_ room: ChatRoom) -> some View {
        VStack(spacing: 0) {
            if let r = replyTo {
                HStack(spacing: 8) {
                    Rectangle().fill(Color.mtBrandPrimary).frame(width: 3, height: 30)
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Trả lời \(store.name(r.senderId))").font(.system(size: 12, weight: .semibold)).foregroundStyle(Color.mtBrandPrimary)
                        Text(r.text.isEmpty ? (r.attachment?.kind == .image ? "[Ảnh]" : "[File]") : r.text).font(.system(size: 12)).foregroundStyle(Color.mtTextSecondary).lineLimit(1)
                    }
                    Spacer()
                    Button { replyTo = nil } label: {
                        Image(systemName: "xmark.circle.fill").font(.system(size: 18)).foregroundStyle(Color.mtTextSecondary)
                            .frame(width: 44, height: 44).contentShape(.rect)
                    }.accessibilityLabel("Bỏ trả lời")
                }
                .frame(minHeight: 44).padding(.leading, 12).padding(.trailing, 4).padding(.top, 4)
            }
            HStack(alignment: .bottom, spacing: 4) {
                Button { if emojiPanel { emojiPanel = false; typing = true } else { typing = false; emojiPanel = true } } label: {
                    Image(systemName: emojiPanel ? "keyboard" : "face.smiling").font(.system(size: 24)).foregroundStyle(Color.mtTextSecondary)
                        .frame(width: 42, height: 44).contentShape(.rect)
                }.accessibilityLabel("Biểu tượng cảm xúc")
                TextField("Tin nhắn", text: $draft, axis: .vertical)
                    .lineLimit(1...5).focused($typing)
                    // Bàn phím rời / Phản chiếu iPhone: Enter gửi, Shift+Enter xuống dòng.
                    .onKeyPress(.return, phases: .down) { k in
                        if k.modifiers.contains(.shift) { return .ignored }
                        sendDraft(); return .handled
                    }
                    .padding(.horizontal, 12).padding(.vertical, 9)
                    .background(Color.mtSurfaceCell, in: .rect(cornerRadius: 20))
                    .overlay(RoundedRectangle(cornerRadius: 20).stroke(Color.mtCardBorder))
                if draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    Menu {
                        Button { pickFile = true } label: { Label("Gửi file", systemImage: "paperclip") }
                    } label: {
                        Image(systemName: "ellipsis").font(.system(size: 20, weight: .semibold)).foregroundStyle(Color.mtTextSecondary)
                            .frame(width: 42, height: 44).contentShape(.rect)
                    }.accessibilityLabel("Thêm")
                    PhotosPicker(selection: $photo, matching: .images) {
                        Image(systemName: "photo").font(.system(size: 22)).foregroundStyle(Color.mtBrandPrimary)
                            .frame(width: 42, height: 44).contentShape(.rect)
                    }.accessibilityLabel("Gửi ảnh")
                } else {
                    Button(action: sendDraft) {
                        Image(systemName: "paperplane.fill").font(.system(size: 22)).foregroundStyle(Color.mtBrandPrimary)
                            .frame(width: 44, height: 44).contentShape(.rect)
                    }.accessibilityLabel("Gửi").transition(.scale.combined(with: .opacity))
                }
            }
            .animation(.easeOut(duration: 0.15), value: draft.isEmpty)
            .padding(.horizontal, 6).padding(.vertical, 6)
            if emojiPanel { emojiBoard }
        }
        .background(.bar)
        .onChange(of: typing) { _, f in if f { emojiPanel = false } }
    }

    /// Cách đáy dưới 40 điểm = đang ở cuối (tính lại khi cả khung lẫn đáy nội dung đổi, phòng ít tin vẫn đúng).
    private func checkBottom() {
        guard viewMaxY > 0 else { return }
        let b = endY - viewMaxY < 40
        if b != atBottom { atBottom = b }
        if b { newBelow = 0 }
    }

    private func sendDraft() {
        let t = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        withAnimation(.spring(duration: 0.3)) { store.send(roomId, text: t, replyTo: replyTo?.id, attachment: nil) }
        draft = ""; replyTo = nil
        typing = true   // giữ con trỏ trong ô nhập để gõ tiếp
    }

    /// Bảng cảm xúc nằm dưới ô nhập (chỗ bàn phím), hàng "Gần đây" trên cùng, nút xoá lùi (cách Zalo làm).
    private var emojiBoard: some View {
        VStack(spacing: 0) {
            Divider()
            ScrollView {
                VStack(alignment: .leading, spacing: 8) {
                    if !recentEmoji.isEmpty {
                        Text("Gần đây").font(.system(size: 12, weight: .semibold)).foregroundStyle(Color.mtTextSecondary)
                        emojiGrid(recentEmoji)
                        Text("Tất cả").font(.system(size: 12, weight: .semibold)).foregroundStyle(Color.mtTextSecondary)
                    }
                    emojiGrid(Self.emojis)
                }.padding(.horizontal, 12).padding(.vertical, 10)
            }
            HStack {
                Spacer()
                Button { if !draft.isEmpty { draft.removeLast() } } label: {
                    Image(systemName: "delete.left").font(.system(size: 20)).foregroundStyle(Color.mtTextSecondary).frame(width: 52, height: 36)
                }.accessibilityLabel("Xoá lùi")
            }.padding(.horizontal, 8).padding(.bottom, 4)
        }
        .frame(height: 270)
        .transition(.move(edge: .bottom))
    }

    private func emojiGrid(_ list: [String]) -> some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 8), spacing: 8) {
            ForEach(list, id: \.self) { e in
                Button {
                    draft += e
                    recentEmoji = Array(([e] + recentEmoji.filter { $0 != e }).prefix(16))
                    UserDefaults.standard.set(recentEmoji, forKey: "thp_chat_emoji_gan_day")
                } label: { Text(e).font(.system(size: 30)) }.buttonStyle(.plain)
            }
        }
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
