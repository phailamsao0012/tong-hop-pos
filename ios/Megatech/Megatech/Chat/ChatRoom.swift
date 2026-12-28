import SwiftUI
import PhotosUI
import UniformTypeIdentifiers

// MARK: - Kích Hoạt Cử Chỉ Vuốt Cạnh Trái Quay Lại Khi Dùng Header Tuỳ Chỉnh Kiểu Zalo

private struct ZaloSwipeBackEnabler: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> EnablerVC { EnablerVC() }
    func updateUIViewController(_ uiViewController: EnablerVC, context: Context) {}

    final class EnablerVC: UIViewController {
        override func didMove(toParent parent: UIViewController?) {
            super.didMove(toParent: parent)
            parent?.navigationController?.interactivePopGestureRecognizer?.isEnabled = true
            parent?.navigationController?.interactivePopGestureRecognizer?.delegate = nil
        }
    }
}

// MARK: - Màn Hình Phòng Chat Chuẩn Zalo iOS 1:1 (Hệ Màu Xanh Lục Bảo MEGATECH)

struct ChatRoomView: View {
    let roomId: String

    enum BottomDrawer: Equatable {
        case none, stickerEmoji, voice, tools
    }

    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme
    @Environment(AppNav.self) private var nav: AppNav?
    /// Build 21 (C7): tab Tin nhắn đẩy thêm trang chi tiết của thẻ báo cáo.
    @Environment(\.chatPushRoute) private var chatPushRoute
    /// Build 21 (C8): thẻ báo cáo đang mở bảng Chuyển tiếp.
    @State private var forwardingReport: ChuyenTiepThe?
    /// Bản 23 (C3): bot báo cáo lấy từ web; phím hỏi số đang mở; mở cài đặt bot.
    @State private var bots = BotStore.shared
    @State private var hoiSo: BotPhim?
    @State private var moCaiDatBot = false
    @Environment(AuthModel.self) private var auth: AuthModel?

    @State private var store = ChatStore.shared
    @State private var voice = ChatVoiceEngine.shared
    @State private var sendingPosReport = false

    @State private var draft = ""
    @State private var replyTo: ChatMessage?
    @State private var photo: PhotosPickerItem?
    @State private var pickFile = false
    @State private var info = false
    @State private var reporting: ChatMessage?

    enum SearchFilterKind: String, CaseIterable {
        case all = "Tất cả"
        case khach = "Thẻ khách"
        case don = "Thẻ đơn"
    }

    enum OpenedCardTarget: Identifiable {
        case customer(ref: String, posId: String, maskedPhone: String)
        case order(id: String)
        var id: String {
            switch self {
            case .customer(let ref, _, _): return "khach:\(ref)"
            case .order(let id): return "don:\(id)"
            }
        }
    }

    // Tìm kiếm trong phòng có nhảy qua lại từng kết quả + lọc Thẻ khách / Thẻ đơn (Z13 + Z15 + E2.1)
    @State private var searching = false
    @State private var query = ""
    @State private var searchFilter: SearchFilterKind = .all
    @State private var searchHitIndex = 0

    // Ghim đa tin đầu phòng kiểu Bảng tin nhóm Zalo
    @State private var pinsExpanded = false

    @State private var jump: String?
    @State private var notice: String?
    @State private var atBottom = true
    @State private var newBelow = 0
    @State private var lastMsgId: String?
    @State private var knownLastCount = 0
    @State private var viewMaxY: CGFloat = 0
    @State private var endY: CGFloat = 0

    // Khay dưới ô nhập: Nhãn dán/Emoji · Ghi âm thoại · Tiện ích +
    @State private var drawer: BottomDrawer = .none
    @State private var stickerTab = 0
    @State private var recentEmoji: [String] = UserDefaults.standard.stringArray(forKey: "thp_chat_emoji_gan_day") ?? []

    // Neo tin chưa đọc & cử chỉ vuốt trả lời
    @State private var unreadAnchor: String?
    @State private var swipeId: String?
    @State private var swipeOffset: CGFloat = 0
    @State private var swipeArmed = false
    @State private var failedPick: ChatMessage?

    // Chọn nhiều tin
    @State private var selecting = false
    @State private var selected: Set<String> = []
    @State private var forwarding: [ChatMessage] = []

    // Các bảng tương tác Zalo (Lịch ngày, Menu nhấn giữ, Chi tiết cảm xúc, Chi tiết tin, Tạo nhắc hẹn, Bình chọn, Danh thiếp, Gọi nhanh)
    @State private var pickDay = false
    @State private var day = Date.now
    @State private var pressed: ChatMessage?
    @State private var reactionDetailMsg: ChatMessage?
    @State private var detailMsg: ChatMessage?
    @State private var showCreateReminder = false
    @State private var showCreatePoll = false
    @State private var showSendContact = false
    @State private var showQuickCall = false
    @State private var cardPickerMode: ZaloUnifiedCardPickerSheet.TabMode? = nil
    @State private var openedCardTarget: OpenedCardTarget? = nil
    @State private var tappedTimeId: String? = nil

    @State private var undoIds: [String] = []
    @State private var previewImage: UIImage?
    @State private var shareURL: URL?
    @FocusState private var typing: Bool

    /// Bản 26 F9: tin chuyển tiếp chưa tới (tin, phòng), để báo "x tin chưa chuyển được" và thử lại.
    @State private var chuyenHong: [(ChatMessage, String)] = []
    private func chuyenTiep(_ viec: [(ChatMessage, [String])]) async {
        var hong: [(ChatMessage, String)] = []
        var phong = Set<String>()
        for (m, ids) in viec {
            phong.formUnion(ids)
            hong += await store.forward([m], to: ids, from: roomId)
        }
        chuyenHong = hong
        notice = hong.isEmpty ? "Đã chuyển tiếp tới \(phong.count) cuộc trò chuyện." : "\(hong.count) tin chưa chuyển được."
    }

    private static let quickReactions = ["❤️", "👍", "😂", "😮", "😢", "😡"] // Bản 26 F8: đúng 6 cảm xúc máy chủ nhận
    private static let emojis = Array("😀😁😂🤣😊😍😘😎🤔😴😅😭😡👍👎👏🙏💪🤝👌✌️❤️🧡💚💙💯🔥🎉✅❌⚠️📌📞📦💰📈📉🐔🐷🐟🌾💊🙌😢😮🥰😇🤗😬🙄😤").map(String.init)
    private static let officeStickers: [(emoji: String, label: String)] = [
        ("👍", "Đã nhận, chuẩn rồi!"),
        ("🔥", "Chốt đơn rực rỡ!"),
        ("⏳", "Đang kiểm tra ngay"),
        ("❤️", "Cảm ơn đồng đội!"),
        ("⚡", "Xử lý gấp giúp nhé"),
        ("🎉", "Vượt KPI xuất sắc!"),
        ("✅", "Đồng ý phương án"),
        ("📞", "Vào họp ngay nhé"),
    ]

    private static let linkDetector = try? NSDataDetector(
        types: NSTextCheckingResult.CheckingType.link.rawValue | NSTextCheckingResult.CheckingType.phoneNumber.rawValue
    )

    static func linkedText(_ text: String) -> AttributedString {
        var attr = AttributedString(text)
        guard !text.isEmpty else { return attr }

        // Tô nổi @All và @Tên thành viên kiểu Zalo Group
        if let regex = try? NSRegularExpression(pattern: #"@[A-Za-zÀ-ỹ0-9_]+"#) {
            let nsRange = NSRange(text.startIndex..<text.endIndex, in: text)
            for match in regex.matches(in: text, range: nsRange) {
                if let r = Range(match.range, in: text),
                   let lo = AttributedString.Index(r.lowerBound, within: attr),
                   let hi = AttributedString.Index(r.upperBound, within: attr),
                   lo < hi {
                    attr[lo..<hi].foregroundColor = Palette.mtBrandPrimary
                    attr[lo..<hi].font = .system(size: 16, weight: .semibold)
                }
            }
        }

        if let detector = linkDetector {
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
        }
        return attr
    }

    private var room: ChatRoom? { store.rooms.first { $0.id == roomId } }

    var body: some View {
        if let room {
            content(room)
        } else {
            TrangRong("Không còn cuộc trò chuyện này", icon: "bubble.left.and.exclamationmark.bubble.right")
                .frame(maxWidth: .infinity, maxHeight: .infinity).brandNav()
        }
    }

    // MARK: - Bố Cục Tổng Thể Phòng Chat

    @ViewBuilder private func content(_ room: ChatRoom) -> some View {
        let blocked = room.kind == .direct && room.memberIds.contains { store.blocked.contains($0) }
        let msgs = room.messages.filter { !store.hidden.contains($0.id) }

        VStack(spacing: 0) {
            zaloRoomHeader(room)
            zaloPinnedBanner(room)
            if searching { searchPanel(room) }

            ScrollViewReader { proxy in
                scroller(room, msgs, proxy)
            }
        }
        .background(ZaloSwipeBackEnabler().frame(width: 0, height: 0))
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if blocked {
                HStack(spacing: 8) {
                    Ico("hand.raised.slash.fill").foregroundStyle(Palette.baoA)
                    Text("Bạn đã chặn người này. Mở Tuỳ chọn (☰) để bỏ chặn.")
                        .font(.system(size: 13))
                        .foregroundStyle(Color.mtTextSecondary)
                }
                .frame(maxWidth: .infinity).padding(14).background(Color.mtSurfaceCard)
            } else if room.kind == .bot, !BotPhimHoi.phim(bots.bot(room.bot), ds: bots.ds, khong: bots.khongHoiSo).isEmpty {
                // C3: phòng bot không có ô gõ tin; thay bằng phím hỏi số.
                BotPhimHoi(room: room) { hoiSo = $0 }
            } else if room.kind == .bot {
                HStack(spacing: 8) {
                    Ico("checkmark.seal.fill").foregroundStyle(Palette.mtBrandPrimary)
                    Text("Bot chỉ gửi báo cáo, không nhận tin trả lời.")
                        .font(.system(size: 13))
                        .foregroundStyle(Color.mtTextSecondary)
                }
                .frame(maxWidth: .infinity).padding(14).background(Color.mtSurfaceCard)
            } else if selecting {
                selectBar(room)
            } else {
                inputBar(room)
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .hidesMainBar()
        .sheet(isPresented: $info) {
            RoomInfoView(roomId: roomId) {
                info = false
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                    withAnimation(.easeOut(duration: 0.2)) { searching = true }
                }
            }
        }
        .fullScreenCover(item: $pressed) { m in
            pressMenu(m, in: room).presentationBackground(.clear)
        }
        .sheet(item: $reactionDetailMsg) { m in
            ZaloReactionDetailSheet(room: room, message: m)
        }
        .sheet(item: $detailMsg) { m in
            ZaloMessageInfoSheet(room: room, message: m)
        }
        .sheet(isPresented: $showCreateReminder) {
            ZaloCreateReminderSheet { title, whenText, note in
                let raw = ChatRichCard.encodeReminder(title: title, whenText: whenText, note: note)
                store.send(roomId, text: raw, replyTo: nil, attachment: nil)
                drawer = .none
            }
        }
        .sheet(isPresented: $showCreatePoll) {
            ZaloCreatePollSheet { question, options in
                let pid = "poll-\(UUID().uuidString.prefix(6))"
                let raw = ChatRichCard.encodePoll(id: pid, question: question, options: options)
                store.send(roomId, text: raw, replyTo: nil, attachment: nil)
                drawer = .none
            }
        }
        .sheet(isPresented: $showSendContact) {
            ZaloSendContactSheet(roomId: roomId) { person in
                let raw = ChatRichCard.encodeContact(person: person)
                store.send(roomId, text: raw, replyTo: nil, attachment: nil)
                drawer = .none
            }
        }
        .sheet(isPresented: $showQuickCall) {
            ZaloQuickCallSheet(room: room)
        }
        .sheet(item: Binding(
            get: { cardPickerMode.map { PickerModeBox(mode: $0) } },
            set: { if $0 == nil { cardPickerMode = nil } }
        )) { box in
            ZaloUnifiedCardPickerSheet(initialMode: box.mode) { attachedCard, note in
                store.send(roomId, text: note, replyTo: replyTo?.id, attachment: nil, card: attachedCard)
                replyTo = nil
                drawer = .none
            }
        }
        .sheet(item: $hoiSo) { p in
            if let bot = room.bot {
                BotSoSheet(roomId: roomId, botId: bot, phim: p) { den, title in openReportLink(den, title: title) }
                    .presentationDetents([.large]).presentationDragIndicator(.visible)
            }
        }
        .navigationDestination(isPresented: $moCaiDatBot) {
            if let bot = room.bot { BotCaiDatView(id: bot) }
        }
        .task(id: room.bot) { if ReportBot.isReportBot(room.bot) { await bots.tai() } }
        .sheet(item: $forwardingReport) { ct in
            let m = ct.m
            if case .zbs(let z)? = m.card, let r = z.baoCao {
                BaoCaoForwardSheet(roomId: roomId, message: m, report: r, chiMuc: ct.muc) { msg in if let msg { notice = msg } }
                    .presentationDragIndicator(.visible)
            }
        }
        .sheet(item: $openedCardTarget) { target in
            NavigationStack {
                Group {
                    switch target {
                    case .customer(let ref, let posId, let masked):
                        CustomerDetailView(posId: posId, phone: masked, ref: ref, fromChat: true)
                    case .order(let oid):
                        OrderDetailView(id: oid)
                    }
                }
                .appRoutes()
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Đóng") { openedCardTarget = nil }
                    }
                }
            }
        }
        .overlay(alignment: .bottom) {
            if !undoIds.isEmpty {
                HStack(spacing: 12) {
                    Text("Đã xoá \(undoIds.count) tin phía bạn").foregroundStyle(.white)
                    Divider().frame(height: 16).overlay(Color.white.opacity(0.4))
                    Button("Khôi phục") {
                        undoIds.forEach { store.hidden.remove($0) }
                        undoIds = []
                    }
                    .foregroundStyle(Palette.hinhA).bold()
                }
                .font(.system(size: 13.5))
                .padding(.horizontal, 16).padding(.vertical, 10)
                .background(Color.black.opacity(0.84), in: Capsule())
                .padding(.bottom, 76)
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.easeOut(duration: 0.2), value: undoIds)
        .sheet(isPresented: Binding(get: { !forwarding.isEmpty }, set: { if !$0 { forwarding = [] } })) {
            ForwardSheet(count: forwarding.count) { ids in
                let msgs = forwarding
                selecting = false; selected = []
                Task { await chuyenTiep(msgs.map { ($0, ids) }) }
            }
        }
        .sheet(isPresented: $pickDay) {
            NavigationStack {
                DatePicker("Ngày", selection: $day, in: (room.messages.first?.at ?? .now)...Date.now, displayedComponents: .date)
                    .datePickerStyle(.graphical)
                    .environment(\.locale, Locale(identifier: "vi_VN"))
                    .padding()
                    .navigationTitle("Nhảy tới ngày")
                    .navigationBarTitleDisplayMode(.inline)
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
        .sheet(isPresented: Binding(get: { shareURL != nil }, set: { if !$0 { shareURL = nil } })) {
            if let u = shareURL { ChatShareSheet(url: u) }
        }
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
            store.send(
                roomId,
                text: "",
                replyTo: replyTo?.id,
                attachment: ChatAttachment(kind: .file, name: url.lastPathComponent, bytes: size, localData: try? Data(contentsOf: url))
            )
            replyTo = nil
            drawer = .none
        }
        .onChange(of: photo) { _, item in
            guard let item else { return }
            Task {
                if let data = try? await item.loadTransferable(type: Data.self) {
                    let shrunk = UIImage(data: data).map { Self.shrink($0) }
                    let jpg = shrunk?.jpegData(compressionQuality: 0.72) ?? data
                    store.send(
                        roomId,
                        text: "",
                        replyTo: replyTo?.id,
                        attachment: ChatAttachment(
                            kind: .image,
                            name: "anh-\(Int(Date.now.timeIntervalSince1970)).jpg",
                            bytes: jpg.count,
                            localData: jpg,
                            width: shrunk.map { Int($0.size.width) },
                            height: shrunk.map { Int($0.size.height) }
                        )
                    )
                    replyTo = nil
                    drawer = .none
                }
                photo = nil
            }
        }
        .alert(notice ?? "", isPresented: Binding(get: { notice != nil }, set: { if !$0 { notice = nil } })) {
            if !chuyenHong.isEmpty {
                Button("Thử lại") {
                    let lai = chuyenHong; chuyenHong = []; notice = nil
                    Task { await chuyenTiep(lai.map { ($0.0, [$0.1]) }) }
                }
                Button("Để sau", role: .cancel) { chuyenHong = []; notice = nil }
            } else {
                Button("OK") { notice = nil }
            }
        } message: {
            if !chuyenHong.isEmpty { Text("Máy chủ chưa nhận các tin này. Ảnh, tệp của người khác hoặc của bot có thể bị máy chủ từ chối chuyển tiếp.") }
        }
        .onAppear {
            draft = store.drafts[roomId] ?? ""
            if room.unread > 0, room.messages.count >= room.unread {
                unreadAnchor = room.messages[room.messages.count - room.unread].id
            }
            store.markRead(roomId)
            store.visibleRoomId = roomId
            #if DEBUG || targetEnvironment(simulator)
            if nav?.chatOpenToolsOnAppear == true {
                nav?.chatOpenToolsOnAppear = false
                drawer = .tools
            }
            #endif
        }
        #if DEBUG || targetEnvironment(simulator)
        .onChange(of: nav?.chatActionTrigger ?? 0) { _, _ in
            guard let act = nav?.chatPendingAction, !act.isEmpty else { return }
            nav?.chatPendingAction = ""
            if act == "tools" {
                drawer = .tools
            } else if act == "pos-report", canSendPosReport {
                Task { await sendLivePosReport() }
            }
            #if DEBUG
            if act.hasPrefix("send:") {
                let textToSend = String(act.dropFirst(5))
                if !textToSend.isEmpty {
                    store.send(roomId, text: textToSend, replyTo: nil, attachment: nil)
                }
            }
            #endif
        }
        #endif
        .task(id: roomId) {
            if !room.loaded { await store.openRoom(roomId) }
            store.markRead(roomId)
        }
        .onChange(of: draft) { _, v in
            if !v.isEmpty { store.typing(roomId) }
        }
        #if DEBUG
        .onChange(of: DebugTap.shared.tick) { _, _ in
            switch DebugTap.shared.target {
            case "chat-tools":
                info = false
                withAnimation(.easeOut(duration: 0.2)) { drawer = .tools }
            case "chat-info":
                drawer = .none
                info = true
            case "chat-close-sheets":
                info = false
                drawer = .none
            default:
                break
            }
        }
        #endif
        .onDisappear {
            voice.stopPlayback()
            if voice.isRecording { voice.cancelRecording() }
            let d = draft.trimmingCharacters(in: .whitespacesAndNewlines)
            store.drafts[roomId] = d.isEmpty ? nil : draft
            if store.visibleRoomId == roomId { store.visibleRoomId = nil }
        }
        .confirmationDialog("Tin chưa gửi được", isPresented: Binding(get: { failedPick != nil }, set: { if !$0 { failedPick = nil } }), titleVisibility: .visible) {
            Button("Gửi lại") { if let m = failedPick { store.retry(roomId, m.id) } }
            Button("Xoá tin này", role: .destructive) { if let m = failedPick { store.discard(roomId, m.id) } }
        }
    }

    // MARK: - 1. Thanh Header Đặc Xanh Lục Bảo Chuẩn Phòng Chat Zalo (Nút Back + Tên 2 Dòng + Gọi + Tìm + 3 Gạch ☰)

    private func zaloRoomHeader(_ room: ChatRoom) -> some View {
        let otherUnread = max(0, store.unreadTotal - room.unread)
        let tag = store.tag(for: room.id)

        return HStack(spacing: 6) {
            Button {
                dismiss()
            } label: {
                HStack(spacing: 3) {
                    Image(systemName: "chevron.left")
                        .font(.system(size: 19, weight: .semibold))
                    if otherUnread > 0 {
                        Text(otherUnread > 99 ? "99+" : "\(otherUnread)")
                            .font(.system(size: 11.5, weight: .bold, design: .rounded))
                            .padding(.horizontal, 5)
                            .frame(minWidth: 18, minHeight: 18)
                            .foregroundStyle(.white)
                            .background(Palette.mtBrandPrimary, in: Capsule())
                    }
                }
                .foregroundStyle(Palette.ink)
                .frame(minWidth: 36, minHeight: 40)
                .contentShape(.rect)
            }
            .buttonStyle(.bam)
            .accessibilityLabel("Quay lại danh sách tin nhắn")

            Button {
                typing = false
                info = true
            } label: {
                HStack(spacing: 10) {
                ZaloRoomAvatarView(room: room, size: 40)
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 5) {
                        Text(room.name)
                            .coChu(17, .bold)
                            .foregroundStyle(Palette.ink)
                            .lineLimit(1)
                            .chuTrenVet()
                        if let tag {
                            Ico("bookmark.fill")
                                .font(.system(size: 10.5))
                                .foregroundStyle(tag.color)
                                .padding(3)
                                .background(Palette.mtSurfaceCard, in: Circle())
                        }
                        if room.muted {
                            Ico("bell.slash.fill")
                                .font(.system(size: 11))
                                .foregroundStyle(Palette.muted)
                        }
                    }

                    headerSubtitle(room).chuTrenVet()
                }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(.rect)
            }
            .buttonStyle(.bam)

            if selecting {
                Button {
                    withAnimation(.easeOut(duration: 0.2)) {
                        selecting = false
                        selected = []
                    }
                } label: {
                    Text("Xong").font(.system(size: 15, weight: .bold)).foregroundStyle(Palette.mtBrandPrimary).chuTrenVet()
                }
                .padding(.horizontal, 8)
            } else {
                HStack(spacing: 0) {
                if room.kind != .bot {
                    Button { showQuickCall = true } label: {
                        Ico("phone")
                            .font(.system(size: 18, weight: .medium))
                            .foregroundStyle(Palette.ink)
                            .frame(width: 40, height: 44)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.bam)
                    .accessibilityLabel("Gọi thoại")
                }

                Button {
                    withAnimation(.easeOut(duration: 0.2)) {
                        searching.toggle()
                        if !searching { query = "" }
                    }
                } label: {
                    Ico("magnifyingglass")
                        .font(.system(size: 18, weight: .medium))
                        .foregroundStyle(Palette.ink)
                        .frame(width: 40, height: 44)
                        .contentShape(.rect)
                }
                .buttonStyle(.bam)
                .accessibilityLabel("Tìm tin nhắn")

                if room.kind == .bot, bots.bot(room.bot) != nil {
                    // C3: bánh răng mở cài đặt bot; bấm tên phòng vẫn mở Tuỳ chọn.
                    Button { moCaiDatBot = true } label: {
                        Ico("gearshape.fill")
                            .font(.system(size: 19, weight: .medium))
                            .foregroundStyle(Palette.ink)
                            .frame(width: 40, height: 44)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.bam)
                    .accessibilityLabel("Cài đặt bot")
                } else {
                Button {
                    typing = false
                    info = true
                } label: {
                    Ico("list.bullet")
                        .font(.system(size: 19, weight: .medium))
                        .foregroundStyle(Palette.ink)
                        .frame(width: 40, height: 44)
                        .contentShape(.rect)
                }
                .buttonStyle(.bam)
                .accessibilityLabel("Tuỳ chọn cuộc trò chuyện")
                }
                }
                // Bản 23 (D4): các nút đầu phòng nằm chung một viên trắng như mau/phong.
                .padding(.horizontal, 4)
                .background(Palette.mtSurfaceCard, in: .capsule)
                .modifier(BongNhe())
            }
        }
        .padding(.horizontal, 10)
        .padding(.top, 6)
        .padding(.bottom, 9)
        // Bản 23 (D4): đầu phòng sáng, nền trang nhạt dần như mau/phong (bỏ mảng xanh cũ).
        .background { NenTren().ignoresSafeArea(edges: .top) }
    }

    @ViewBuilder private func headerSubtitle(_ room: ChatRoom) -> some View {
        if !room.typing.isEmpty {
            let who = room.typing.map { store.name($0).split(separator: " ").last.map(String.init) ?? "" }.joined(separator: ", ")
            Text("\(who) đang nhập...")
                .font(.system(size: 12, weight: .medium))
                .foregroundStyle(Palette.mtBrandPrimary)
                .lineLimit(1)
        } else if room.kind == .group {
            HStack(spacing: 4) {
                Ico("person.2.fill").font(.system(size: 10))
                Text("\(room.memberIds.count) thành viên")
                    .font(.system(size: 12))
            }
            .foregroundStyle(Palette.muted)
        } else if room.kind == .bot {
            Text(bots.bot(room.bot).map { BotGio.moTa($0, lich: bots.ds?.lich) } ?? "Báo cáo tự động")
                .font(.system(size: 12))
                .foregroundStyle(Palette.muted)
                .lineLimit(1)
        } else if let presence = store.peerPresence(in: room) {
            HStack(spacing: 5) {
                if presence.isOnline {
                    Circle().fill(Palette.hinhA).frame(width: 6.5, height: 6.5)
                }
                Text(presence.text)
                    .font(.system(size: 12))
                    .foregroundStyle(Palette.muted)
                    .lineLimit(1)
            }
        }
    }

    // MARK: - 2. Thanh Ghim Đầu Phòng Mở Rộng Đa Tin Kiểu Bảng Tin Nhóm Zalo

    @ViewBuilder private func zaloPinnedBanner(_ room: ChatRoom) -> some View {
        let pins = room.messages.filter { $0.pinned && !$0.recalled }
        let wpColor = store.wallpaper(for: roomId).color(scheme)
        if let latest = pins.last {
            VStack(spacing: 0) {
                HStack(spacing: 10) {
                    Button {
                        jump = latest.id
                        withAnimation(.easeOut(duration: 0.18)) { pinsExpanded = false }
                    } label: {
                        HStack(spacing: 10) {
                            Ico("ellipsis.bubble")
                                .font(.system(size: 19, weight: .regular))
                                .foregroundStyle(Palette.mtBrandPrimary)
                                .frame(width: 24)

                            VStack(alignment: .leading, spacing: 2) {
                                Text(pinPreviewText(latest))
                                    .font(.system(size: 13.5, weight: .medium))
                                    .foregroundStyle(Color.mtTextPrimary)
                                    .lineLimit(1)
                                Text("Tin nhắn của \(store.name(in: room, latest.senderId))")
                                    .font(.system(size: 11.5))
                                    .foregroundStyle(Color.mtTextSecondary)
                                    .lineLimit(1)
                            }
                            Spacer(minLength: 4)

                            if latest.attachment?.kind == .image {
                                Ico("photo.fill")
                                    .font(.system(size: 13.5))
                                    .foregroundStyle(Palette.muted)
                                    .frame(width: 31, height: 31)
                                    .background(scheme == .dark ? Color.mtSurfaceCell : Palette.vien, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                            }
                        }
                        .contentShape(.rect)
                    }
                    .buttonStyle(.bam)

                    Rectangle()
                        .fill(Color.mtCardBorder)
                        .frame(width: 0.8, height: 26)

                    Button {
                        if pins.count > 1 {
                            withAnimation(.spring(duration: 0.25)) { pinsExpanded.toggle() }
                        } else {
                            withAnimation(.spring(duration: 0.25)) { pinsExpanded.toggle() }
                        }
                    } label: {
                        Ico(pinsExpanded ? "chevron.up" : "chevron.down")
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundStyle(Color.mtTextSecondary)
                            .frame(width: 24, height: 24)
                            .overlay { Circle().strokeBorder(Color.mtTextSecondary.opacity(0.45), lineWidth: 1) }
                            .frame(width: 32, height: 32)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.bam)
                    .accessibilityLabel("Mở danh sách tin đã ghim")
                }
                .padding(.leading, 12)
                .padding(.trailing, 8)
                .padding(.vertical, 8)
                .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .strokeBorder(Color.black.opacity(scheme == .dark ? 0.22 : 0.06), lineWidth: 0.6)
                }
                .shadow(color: .black.opacity(scheme == .dark ? 0.22 : 0.06), radius: 4, y: 1.5)
                .padding(.horizontal, 6)
                .padding(.top, 5)
                .padding(.bottom, 3)

                if pinsExpanded {
                    VStack(spacing: 0) {
                        ForEach(pins.reversed()) { p in
                            HStack(spacing: 10) {
                                Button {
                                    jump = p.id
                                    withAnimation(.easeOut(duration: 0.18)) { pinsExpanded = false }
                                } label: {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text("\(store.name(in: room, p.senderId)) · \(Fmt.chatTime(p.at))")
                                            .font(.system(size: 11.5, weight: .semibold))
                                            .foregroundStyle(Color.mtTextSecondary)
                                        Text(pinPreviewText(p))
                                            .font(.system(size: 13.5))
                                            .foregroundStyle(Color.mtTextPrimary)
                                            .lineLimit(1)
                                    }
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .contentShape(.rect)
                                }
                                .buttonStyle(.bam)

                                Button {
                                    store.togglePin(roomId, p.id)
                                    if pins.count <= 1 { pinsExpanded = false }
                                } label: {
                                    Text("Bỏ ghim")
                                        .font(.system(size: 11.5, weight: .semibold))
                                        .foregroundStyle(Palette.baoA)
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 4)
                                        .background(Palette.baoA.opacity(0.10), in: Capsule())
                                }
                                .buttonStyle(.bam)
                            }
                            .padding(.horizontal, 14)
                            .padding(.vertical, 8)
                            Divider().padding(.leading, 14)
                        }
                    }
                    .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .padding(.horizontal, 6)
                    .padding(.bottom, 4)
                }
            }
            .background { wpColor.overlay { HoaTietNenNeo() } }
        }
    }

    private struct PickerModeBox: Identifiable {
        let mode: ZaloUnifiedCardPickerSheet.TabMode
        var id: String { mode.rawValue }
    }

    private func pinPreviewText(_ m: ChatMessage) -> String {
        if let card = m.card {
            return m.text.isEmpty ? card.previewText : "\(card.previewText) · \(m.text)"
        }
        if let rich = ChatRichCard.parse(m.text) { return rich.previewText }
        if !m.text.isEmpty { return m.text }
        if let a = m.attachment {
            switch a.kind {
            case .image: return "[Hình ảnh]"
            case .voice: return "[Tin nhắn thoại]"
            case .file: return "[Tài liệu] \(a.name)"
            }
        }
        return "Tin đã ghim"
    }

    // MARK: - 3. Nền Canvas Hình Nền Zalo & Danh Sách Bong Bóng Tin Nhắn

    @ViewBuilder private func scroller(_ room: ChatRoom, _ msgs: [ChatMessage], _ proxy: ScrollViewProxy) -> some View {
        let wpColor = store.wallpaper(for: roomId).color(scheme)

        ScrollView {
            VStack(spacing: 0) {
                LazyVStack(spacing: 0) {
                    if room.more {
                        Button("Tải thêm tin nhắn cũ hơn") {
                            Task { await store.openRoom(roomId, older: true) }
                        }
                        .font(.system(size: 12.5, weight: .semibold))
                        .foregroundStyle(Palette.mtBrandPrimary)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 6)
                        .background(Color.mtSurfaceCard.opacity(0.9), in: Capsule())
                        .padding(.vertical, 8)
                    }

                    ForEach(Array(msgs.enumerated()), id: \.element.id) { i, _ in
                        messageRow(i, msgs, room)
                    }

                    if !room.typing.isEmpty {
                        HStack(spacing: 6) {
                            ProgressView().controlSize(.mini)
                            Text("\(room.typing.map { store.name($0).split(separator: " ").last.map(String.init) ?? "" }.joined(separator: ", ")) đang soạn tin...")
                                .font(.system(size: 12.5).italic())
                                .foregroundStyle(Color.mtTextSecondary)
                                .chuTrenNen(wpColor)
                            Spacer()
                        }
                        .padding(.horizontal, 8)
                        .padding(.top, 8)
                        .id("typing")
                    }
                }

                Color.clear.frame(height: 1).id("cuoi")
                    .onGeometryChange(for: CGFloat.self) { $0.frame(in: .global).minY } action: { y in endY = y; checkBottom() }
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 10)
        }
        .simultaneousGesture(
            TapGesture().onEnded {
                if drawer != .none && !voice.isRecording {
                    withAnimation(.easeOut(duration: 0.18)) { drawer = .none }
                }
            }
        )
        // Anh báo 28/12: soạn tin thì bàn phím che tin cuối. Khung danh sách co lại (bàn phím, thanh gợi ý tiếng Việt,
        // ngăn biểu tượng mở) mà đang ở cuối thì giữ tin cuối ngay trên ô soạn.
        .onGeometryChange(for: CGFloat.self) { $0.frame(in: .global).maxY } action: { y in
            let coLai = viewMaxY > 0 && y < viewMaxY - 0.5
            let dangCuoi = atBottom
            viewMaxY = y
            if coLai && dangCuoi { proxy.scrollTo("cuoi", anchor: .bottom) }
            checkBottom()
        }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in
            guard atBottom || typing else { return }
            // Bàn phím trượt lên trong ~0,25 s: cuộn theo ngay và cuộn lại một lần khi đã đứng yên.
            withAnimation(.easeOut(duration: 0.25)) { proxy.scrollTo("cuoi", anchor: .bottom) }
            Task {
                try? await Task.sleep(for: .milliseconds(320))
                withAnimation(.easeOut(duration: 0.15)) { proxy.scrollTo("cuoi", anchor: .bottom) }
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .defaultScrollAnchor(.bottom)
        .modifier(NeoCuoiKhiCo())
        .background { wpColor.overlay { HoaTietNenNeo() } }
        .overlay(alignment: .bottomTrailing) {
            if !atBottom {
                Button {
                    withAnimation(.spring(duration: 0.28)) { proxy.scrollTo("cuoi", anchor: .bottom) }
                    newBelow = 0
                } label: {
                    Image(systemName: "chevron.down")
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(Palette.mtBrandPrimary)
                        .frame(width: 38, height: 38)
                        .background(Color.mtSurfaceCard, in: Circle())
                        .overlay(Circle().stroke(Color.mtCardBorder, lineWidth: 1))
                        .shadow(color: .black.opacity(0.10), radius: 5, y: 2)
                        .overlay(alignment: .top) {
                            if newBelow > 0 {
                                Text("\(min(newBelow, 99))")
                                    .font(.system(size: 10.5, weight: .bold))
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 5)
                                    .frame(minWidth: 18, minHeight: 18)
                                    .background(Palette.baoA, in: Capsule())
                                    .offset(y: -9)
                            }
                        }
                }
                .buttonStyle(.bam)
                .accessibilityLabel("Cuộn xuống tin mới nhất")
                .padding(12)
                .transition(.scale.combined(with: .opacity))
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
                withAnimation(.spring(duration: 0.28)) { proxy.scrollTo("cuoi", anchor: .bottom) }
                Task {
                    try? await Task.sleep(for: .milliseconds(70))
                    withAnimation(.easeOut(duration: 0.2)) { proxy.scrollTo("cuoi", anchor: .bottom) }
                }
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
            withAnimation(.spring(duration: 0.3)) { proxy.scrollTo(id, anchor: .center) }
            Task {
                try? await Task.sleep(for: .milliseconds(850))
                if jump == id {
                    withAnimation(.easeOut(duration: 0.35)) { jump = nil }
                }
            }
        }
        .onChange(of: unreadAnchor) { _, a in
            guard a != nil else { return }
            Task {
                try? await Task.sleep(for: .milliseconds(80))
                proxy.scrollTo("chua-doc", anchor: .top)
            }
        }
    }

    @ViewBuilder private func messageRow(_ i: Int, _ msgs: [ChatMessage], _ room: ChatRoom) -> some View {
        let m = msgs[i]
        let prev = i > 0 ? msgs[i - 1] : nil
        let next = i + 1 < msgs.count ? msgs[i + 1] : nil
        let first = !Self.sameGroup(prev, m)
        let last = !Self.sameGroup(m, next)
        let isLastMine = m.senderId == store.me.id && m.id == msgs.last(where: { $0.senderId == store.me.id })?.id

        // Viên thời gian phân cách cụm giờ kiểu Zalo: "16:43 Hôm nay" / "14:00 14/12/2026" (khi sang ngày mới hoặc cách tin trước ≥ 8 phút)
        if prev == nil || VNDate.string(prev!.at) != VNDate.string(m.at) || abs(m.at.timeIntervalSince(prev!.at)) >= 480 {
            Button {
                day = m.at
                pickDay = true
            } label: {
                let dayLabel = VNDate.string(m.at) == VNDate.string(.now) ? "Hôm nay" : Fmt.day(VNDate.string(m.at))
                Text("\(Fmt.hm(m.at)) \(dayLabel)")
                    .font(.system(size: 11.5, weight: .medium))
                    .foregroundStyle(ZaloTheme.statusPillInk)
                    .padding(.horizontal, 11)
                    .padding(.vertical, 3.5)
                    .background(ZaloTheme.statusPillFill(scheme), in: Capsule())
            }
            .buttonStyle(.bam)
            .padding(.vertical, 10)
            .accessibilityHint("Chạm để mở lịch nhảy tới ngày khác")
        }

        if m.id == unreadAnchor {
            HStack(spacing: 10) {
                Rectangle().fill(Palette.mtBrandPrimary.opacity(0.35)).frame(height: 1)
                Text("Tin nhắn chưa đọc")
                    .font(.system(size: 11.5, weight: .bold))
                    .lineLimit(1)
                    .fixedSize()
                    .foregroundStyle(scheme == .dark ? ZaloTheme.statusPillInk : Palette.mtBrandPrimary)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 3)
                    .background(scheme == .dark ? ZaloTheme.statusPillFill(scheme) : Color.mtSurfaceCard, in: Capsule())
                Rectangle().fill(Palette.mtBrandPrimary.opacity(0.35)).frame(height: 1)
            }
            .padding(.vertical, 8)
            .id("chua-doc")
        }

        HStack(spacing: 8) {
            if selecting && !m.recalled && !(m.isBot && room.kind != .bot) {
                Ico(selected.contains(m.id) ? "checkmark.circle.fill" : "circle")
                    .font(.system(size: 22))
                    .foregroundStyle(selected.contains(m.id) ? Palette.mtBrandPrimary : Color.mtTextSecondary)
            }
            bubble(m, in: room, first: first, last: last, isLastMine: isLastMine)
                .allowsHitTesting(!selecting)
        }
        .contentShape(.rect)
        .onTapGesture {
            guard selecting, !m.recalled else { return }
            if selected.contains(m.id) { selected.remove(m.id) } else { selected.insert(m.id) }
        }
        .padding(.top, first ? 9 : 3)
        .padding(.vertical, jump == m.id ? 4 : 0)
        .padding(.horizontal, 4)
        .background(
            jump == m.id ? Palette.mtBrandPrimary.opacity(0.18) : Color.clear,
            in: RoundedRectangle(cornerRadius: 14, style: .continuous)
        )
        .id(m.id)
    }

    /// Ảnh tự nén: cạnh dài tối đa 1600 điểm ảnh.
    static func shrink(_ img: UIImage, side maxSide: CGFloat = 1600) -> UIImage {
        let s = max(img.size.width, img.size.height)
        guard s > maxSide else { return img }
        let k = maxSide / s
        let size = CGSize(width: img.size.width * k, height: img.size.height * k)
        return UIGraphicsImageRenderer(size: size).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
    }

    // MARK: - 4. Bong Bóng Tin Nhắn Chuẩn Zalo (Avatar Đầu Cụm, Màu Phấn Ngọc Dịu Mắt, Sticker Không Khung, Cảm Xúc & Vuốt Trả Lời)

    static func isPurePhoto(_ m: ChatMessage) -> Bool {
        guard !m.recalled, m.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, m.replyTo == nil, m.card == nil, let a = m.attachment else { return false }
        return a.kind == .image
    }

    /// K2 (Build 21): ảnh kèm chữ (kể cả tin trả lời, không thẻ) vẽ như Zalo: khung rộng bằng ảnh, có nút Chuyển tiếp và tim.
    static func isPhotoWithText(_ m: ChatMessage) -> Bool {
        guard !m.recalled, m.card == nil, let a = m.attachment, a.kind == .image else { return false }
        if case .some = ChatRichCard.parse(m.text) { return false }
        return !m.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    /// Bản 22: tin trước cùng người gửi, không phải thẻ, cách dưới 5 phút trong cùng ngày thì ảnh này không phải đầu cụm.
    static func startsPhotoCluster(_ m: ChatMessage, previous p: ChatMessage?) -> Bool {
        guard let p, !p.recalled, p.card == nil, p.senderId == m.senderId else { return true }
        return !(abs(m.at.timeIntervalSince(p.at)) < 300 && VNDate.string(p.at) == VNDate.string(m.at))
    }

    private func previousMessage(before m: ChatMessage, in room: ChatRoom) -> ChatMessage? {
        guard let i = room.messages.firstIndex(where: { $0.id == m.id }), i > 0 else { return nil }
        return room.messages[i - 1]
    }

    static func sameGroup(_ a: ChatMessage?, _ b: ChatMessage?) -> Bool {
        guard let a, let b else { return false }
        if a.card != nil || b.card != nil { return false }
        if isPurePhoto(a) || isPurePhoto(b) { return false }
        if ChatRichCard.parse(a.text) != nil || ChatRichCard.parse(b.text) != nil { return false }
        return a.senderId == b.senderId && !a.isBot && !b.isBot && abs(b.at.timeIntervalSince(a.at)) < 300 && VNDate.string(a.at) == VNDate.string(b.at)
    }

    private func shape(mine: Bool, first: Bool, last: Bool) -> RoundedRectangle {
        _ = (mine, first, last)
        return RoundedRectangle(cornerRadius: 14, style: .continuous)
    }

    @ViewBuilder private func bubble(_ m: ChatMessage, in room: ChatRoom, first: Bool, last: Bool, isLastMine: Bool) -> some View {
        let mine = m.senderId == store.me.id
        let showName = room.kind == .group && !mine && first

        if m.isBot && room.kind != .bot {
            Text(m.text)
                .font(.system(size: 12, weight: .medium))
                .foregroundStyle(.white)
                .padding(.horizontal, 12)
                .padding(.vertical, 4)
                .background(Color.black.opacity(scheme == .dark ? 0.38 : 0.20), in: Capsule())
                .frame(maxWidth: .infinity)
                .padding(.vertical, 4)
        } else if case .zbs(let z) = m.card, !m.recalled, let report = z.baoCao {
            // Build 21 (E): thẻ báo cáo đủ mục, bấm được, chuyển tiếp được.
            BaoCaoCardView(card: z, report: report, messageId: m.id, timeText: Fmt.hm(min(m.at, .now)),
                           onOpen: { den, title in openReportLink(den, title: title) },
                           onForward: { forwardingReport = ChuyenTiepThe(m: m) },
                           onForwardMuc: { id in forwardingReport = ChuyenTiepThe(m: m, muc: id) },
                           onCaiDat: bots.bot(room.bot) != nil ? { moCaiDatBot = true } : nil)
                .padding(.vertical, 4)
        } else if case .zbs(var zbsCard) = m.card, !m.recalled {
            let _ = { if zbsCard.timeText == nil { zbsCard.timeText = Fmt.hm(min(m.at, .now)) } }()
            MTZbsNotificationCard(card: zbsCard, showTopTimePill: false) { act in
                if let nav {
                    ZbsActionRouter.handle(act, nav: nav)
                }
            }
            .padding(.vertical, 4)
        } else {
            let offset = swipeId == m.id ? swipeOffset : 0
            let isSticker: Bool = {
                if case .sticker = ChatRichCard.parse(m.text), !m.recalled { return true }
                return false
            }()
            let isFramelessPhoto = Self.isPurePhoto(m) || Self.isPhotoWithText(m)

            // Avatar người gửi trong Group đặt ở ĐẦU cụm tin nhắn giống hệt Zalo iOS
            HStack(alignment: .top, spacing: 8) {
                if mine { Spacer(minLength: 72) }

                if !mine && room.kind == .group {
                    let initials = store.person(m.senderId)?.initials ?? String(store.name(in: room, m.senderId).prefix(2)).uppercased()
                    if first {
                        ChatAvatar(text: initials, seed: m.senderId, size: 32)
                    } else {
                        Color.clear.frame(width: 32, height: 1)
                    }
                }
                if !mine && room.kind != .group && isFramelessPhoto {
                    // K3 (Build 21): ảnh của người gửi 24 điểm bên trái, ở đầu cụm tin (phòng hai người và phòng bot).
                    // Bản 22: nhiều ảnh liền nhau của một người trong 5 phút chỉ hiện ảnh đại diện ở ảnh đầu.
                    if Self.startsPhotoCluster(m, previous: previousMessage(before: m, in: room)) {
                        let name = room.kind == .bot ? room.name : store.name(in: room, m.senderId)
                        ChatAvatar(text: String(name.replacingOccurrences(of: "Bot ", with: "").prefix(1)).uppercased(), seed: m.senderId, bot: room.kind == .bot, size: 24)
                    } else {
                        Color.clear.frame(width: 24, height: 1)
                    }
                }

                VStack(alignment: mine ? .trailing : .leading, spacing: 3) {
                    HStack(alignment: .center, spacing: 10) {
                        if mine && m.state == .failed {
                            Button { failedPick = m } label: {
                                Ico("exclamationmark.circle.fill")
                                    .font(.system(size: 21))
                                    .foregroundStyle(Palette.baoA)
                                    .frame(width: 34, height: 34)
                            }
                            .buttonStyle(.bam)
                            .accessibilityLabel("Tin chưa gửi được, chạm để gửi lại")
                        }

                        if isSticker, case .sticker(let emoji, let label) = ChatRichCard.parse(m.text) {
                            framelessStickerView(m, emoji: emoji, label: label, room: room, mine: mine, showName: showName)
                        } else if isFramelessPhoto, let att = m.attachment {
                            framelessPhotoView(m, attachment: att, room: room, mine: mine, showName: showName)
                        } else {
                            let bubbleShape = shape(mine: mine, first: first, last: last)
                            // Bản 23 (D4): tin chữ của mình nền xanh đậm chữ trắng; tin có thẻ, tệp giữ nền sáng để thẻ đọc đúng màu.
                            let xanh = mine && Self.laTinChu(m)
                            let fill = xanh ? ZaloTheme.myBubbleFill(scheme) : (mine ? Palette.mtSurfaceCard : ZaloTheme.peerBubbleFill(scheme))
                            let stroke = jump == m.id
                                ? Palette.mtBrandPrimary
                                : (mine && Self.laTinChu(m) ? ZaloTheme.myBubbleStroke(scheme) : ZaloTheme.peerBubbleStroke(scheme))

                            bubbleBody(m, in: room, mine: mine, showName: showName, last: last)
                                .environment(\.colorScheme, xanh ? .dark : scheme)
                                .background(fill, in: bubbleShape)
                                .overlay { bubbleShape.stroke(stroke, lineWidth: jump == m.id ? 2 : 0.75) }
                                .overlay(alignment: .bottomTrailing) {
                                    reactionChip(m, in: room, mine: mine, last: last)
                                }
                                .opacity(pressed?.id == m.id ? 0.05 : 1)
                                .padding(.bottom, !m.reactions.isEmpty || (last && !mine && !m.recalled) ? 10 : 0)
                                .onTapGesture(count: 2) {
                                    guard !m.recalled, !selecting else { return }
                                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                                    store.toggleReaction(roomId, m.id, "❤️")
                                }
                                .onTapGesture {
                                    guard !selecting else { return }
                                    withAnimation(.easeOut(duration: 0.16)) {
                                        tappedTimeId = (tappedTimeId == m.id) ? nil : m.id
                                    }
                                }
                                .onLongPressGesture(minimumDuration: 0.28) {
                                    openPressMenu(m)
                                }
                        }
                    }

                    if tappedTimeId == m.id {
                        Text(Fmt.hm(min(m.at, .now)))
                            .font(.system(size: 10.5, weight: .medium))
                            .foregroundStyle(ZaloTheme.statusPillInk)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 2)
                            .background(ZaloTheme.statusPillFill(scheme), in: Capsule())
                            .transition(.opacity)
                    }

                    // Nhãn trạng thái Đã gửi / Đã nhận / Đã xem dưới tin cuối của mình kiểu Zalo
                    if mine && isLastMine && !m.recalled && m.state != .failed {
                        seenReceiptRow(m, room: room)
                    }
                }

                if !mine { Spacer(minLength: 64) }
            }
            .offset(x: offset)
            .background(alignment: offset >= 0 ? .leading : .trailing) {
                if abs(offset) > 6 {
                    Ico("arrowshape.turn.up.left.fill")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(width: 32, height: 32)
                        .background(Palette.mtBrandPrimary, in: Circle())
                        .scaleEffect(swipeArmed ? 1.12 : max(0.45, min(1.0, abs(offset) / 48)))
                        .opacity(Double(min(1, abs(offset) / 42)))
                        .padding(.horizontal, 6)
                }
            }
            .simultaneousGesture(replySwipe(m))
        }
    }

    /// K1–K3 (Build 21): ảnh như Zalo. Không khung trắng (ảnh riêng) hoặc khung rộng đúng bằng ảnh (ảnh kèm chữ).
    /// Bên cạnh chỉ một nút tròn Chuyển tiếp 31 điểm, cách ảnh 13 điểm, ngang giữa ảnh; tim 22 điểm đè góc dưới phải ảnh.
    /// Nhấn giữ ảnh vẫn ra bảng chọn.
    @ViewBuilder private func framelessPhotoView(_ m: ChatMessage, attachment a: ChatAttachment, room: ChatRoom, mine: Bool, showName: Bool) -> some View {
        let forwardButton = Button {
            forwarding = [m]
        } label: {
            Ico("arrowshape.turn.up.right.fill")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(Color.mtTextPrimary.opacity(0.85))
                .frame(width: 31, height: 31)
                .background(Color.mtSurfaceCard, in: Circle())
                .shadow(color: .black.opacity(0.08), radius: 2, y: 1)
                .frame(width: 44, height: 44)
                .contentShape(Circle())
        }
        .buttonStyle(.bam)
        .accessibilityLabel("Chuyển tiếp ảnh")
        let withText = !m.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        let hd = showsHD(m, in: room)

        VStack(alignment: mine ? .trailing : .leading, spacing: 4) {
            if showName {
                Text(m.senderName ?? store.name(in: room, m.senderId))
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(ZaloTheme.senderColor(for: m.senderId))
                    .padding(.horizontal, 4)
            }

            HStack(alignment: .center, spacing: 13 - 6.5) {
                if mine { forwardButton }

                Group {
                    if withText {
                        photoTextBody(m, attachment: a, room: room, mine: mine, showHD: hd)
                    } else {
                        attachmentView(a, message: m, mine: mine, showHD: hd)
                    }
                }
                .overlay(alignment: .bottomTrailing) {
                    photoReactionBadge(m)
                }
                .padding(.bottom, 10)
                .onLongPressGesture(minimumDuration: 0.28) { openPressMenu(m) }

                if !mine { forwardButton }
            }
        }
    }

    /// K2: khung tin có ảnh và chữ rộng đúng bằng ảnh; ảnh sát mép trên, trái, phải; chữ dưới ảnh, lề 12 điểm.
    /// Khung trích dẫn tin được trả lời kiểu Zalo (thanh đứng 3pt + ảnh nhỏ nếu có). Dùng chung cho tin chữ và tin ảnh kèm chữ.
    @ViewBuilder private func replyQuote(_ m: ChatMessage, room: ChatRoom, maxWidth: CGFloat) -> some View {
        if let r = m.replyTo, let q = room.messages.first(where: { $0.id == r }) {
            // Bản 23 (D4): trong tin xanh đậm, chữ trích trắng 86%, vạch trắng (đủ tương phản 4,5).
            let xanh = m.senderId == store.me.id && Self.laTinChu(m)
            Button { jump = q.id } label: {
                HStack(spacing: 8) {
                    RoundedRectangle(cornerRadius: 1.5)
                        .fill(xanh ? Color.white : Palette.mtBrandPrimary)
                        .frame(width: 3, height: 34)

                    if !q.recalled, let att = q.attachment, att.kind == .image,
                       let d = att.localData, let uiImg = UIImage(data: d) {
                        Image(uiImage: uiImg)
                            .resizable()
                            .scaledToFill()
                            .frame(width: 34, height: 34)
                            .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
                    }

                    VStack(alignment: .leading, spacing: 1.5) {
                        Text(store.name(in: room, q.senderId))
                            .font(.system(size: 12, weight: .bold))
                            .foregroundStyle(xanh ? Color.white : Color.mtTextPrimary)
                        Text(quotedSnippet(q))
                            .font(.system(size: 12))
                            .foregroundStyle(xanh ? Color.white.opacity(0.86) : Color.mtTextSecondary)
                            .lineLimit(2)
                    }
                }
                .padding(.horizontal, 8)
                .padding(.vertical, 6)
                .frame(maxWidth: maxWidth, alignment: .leading)
                .background(xanh ? Color.black.opacity(0.16) : Color.black.opacity(scheme == .dark ? 0.22 : 0.045), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .buttonStyle(.bam)
        }
    }

    @ViewBuilder private func photoTextBody(_ m: ChatMessage, attachment a: ChatAttachment, room: ChatRoom, mine: Bool, showHD: Bool) -> some View {
        let sz = photoSize(of: a)
        let shape = RoundedRectangle(cornerRadius: 14, style: .continuous)
        VStack(alignment: .leading, spacing: 0) {
            if m.replyTo != nil {
                // Tin trả lời có ảnh kèm chữ: trích dẫn ở đầu khung, khung vẫn rộng đúng bằng ảnh.
                replyQuote(m, room: room, maxWidth: .infinity)
                    .padding(8)
            }
            attachmentView(a, message: m, mine: mine, showHD: showHD, rounded: false)
            Text(Self.linkedText(m.text))
                .font(.system(size: 15.5))
                .foregroundStyle(Color.mtTextPrimary)
                .tint(Palette.mtBrandPrimary)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
        }
        .frame(width: sz.width)
        .background(ZaloTheme.peerBubbleFill(scheme))
        .clipShape(shape)
        .overlay { shape.strokeBorder(Color.black.opacity(0.08), lineWidth: 0.6) }
    }

    @ViewBuilder private func photoReactionBadge(_ m: ChatMessage) -> some View {
        if !m.reactions.isEmpty {
            let total = m.reactions.values.reduce(0) { $0 + $1.count }
            Button {
                reactionDetailMsg = m
            } label: {
                HStack(spacing: 2) {
                    ForEach(m.reactions.keys.sorted().prefix(3), id: \.self) { e in
                        Text(e).font(.system(size: 12))
                    }
                    if total > 1 {
                        Text("\(total)")
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundStyle(Color.mtTextSecondary)
                    }
                }
                .padding(.horizontal, 7)
                .padding(.vertical, 3.5)
                .background(Color.mtSurfaceCard, in: Capsule())
                .overlay(Capsule().stroke(Color.mtCardBorder, lineWidth: 0.8))
                .shadow(color: .black.opacity(0.08), radius: 2, y: 1)
            }
            .buttonStyle(.bam)
            .offset(x: 4, y: 9)
        } else {
            Button {
                UISelectionFeedbackGenerator().selectionChanged()
                store.toggleReaction(roomId, m.id, "❤️")
            } label: {
                Ico("heart")
                    .font(.system(size: 10.5, weight: .regular))
                    .foregroundStyle(Color.mtTextSecondary)
                    .frame(width: 22, height: 22)
                    .background(Color.mtSurfaceCard, in: Circle())
                    .overlay(Circle().stroke(Color.mtCardBorder, lineWidth: 0.7))
                    .shadow(color: .black.opacity(0.08), radius: 2, y: 1)
            }
            .buttonStyle(.bam)
            .accessibilityLabel("Thả tim ảnh")
            .offset(x: 4, y: 9)
        }
    }

    @ViewBuilder private func framelessStickerView(_ m: ChatMessage, emoji: String, label: String, room: ChatRoom, mine: Bool, showName: Bool) -> some View {
        VStack(alignment: mine ? .trailing : .leading, spacing: 4) {
            if showName {
                Text(m.senderName ?? store.name(in: room, m.senderId))
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(ZaloTheme.senderColor(for: m.senderId))
                    .padding(.horizontal, 6)
            }
            Text(emoji)
                .font(.system(size: 68))
                .shadow(color: .black.opacity(0.08), radius: 4, y: 2)
            if !label.isEmpty {
                Text(label)
                    .font(.system(size: 12.5, weight: .bold))
                    .foregroundStyle(Color.mtTextPrimary)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 4)
                    .background(Color.mtSurfaceCard.opacity(0.92), in: Capsule())
                    .overlay(Capsule().stroke(Color.mtCardBorder, lineWidth: 0.8))
            }
            Text(Fmt.hm(m.at))
                .font(.system(size: 10.5, weight: .medium))
                .foregroundStyle(.white)
                .padding(.horizontal, 7)
                .padding(.vertical, 2)
                .background(Color.black.opacity(0.24), in: Capsule())
        }
        .overlay(alignment: .bottomTrailing) {
            reactionChip(m, in: room, mine: mine, last: true)
        }
        .padding(.bottom, !m.reactions.isEmpty ? 10 : 0)
        .onLongPressGesture(minimumDuration: 0.28) { openPressMenu(m) }
    }

    private func openPressMenu(_ m: ChatMessage) {
        guard !m.recalled, !selecting else { return }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        typing = false
        var t = Transaction(); t.disablesAnimations = true
        withTransaction(t) { pressed = m }
    }

    @ViewBuilder private func seenReceiptRow(_ m: ChatMessage, room: ChatRoom) -> some View {
        HStack(spacing: 4) {
            HStack(spacing: 3) {
                if m.state == .sent || m.state == .seen {
                    Image(systemName: "checkmark")
                        .font(.system(size: 8.5, weight: .bold))
                }
                Text(stateText(m, room))
                    .font(.system(size: 10.5, weight: .medium))
            }
            .foregroundStyle(ZaloTheme.statusPillInk)
            .padding(.horizontal, 8)
            .padding(.vertical, 2.5)
            .background(ZaloTheme.statusPillFill(scheme), in: Capsule())

            if m.state == .seen && room.kind == .group {
                let peers = room.memberIds.filter { $0 != store.me.id }.prefix(max(1, min(3, m.seenBy)))
                HStack(spacing: -4) {
                    ForEach(Array(peers), id: \.self) { uid in
                        let initStr = store.person(uid)?.initials ?? String(store.name(in: room, uid).prefix(1)).uppercased()
                        ChatAvatar(text: initStr, seed: uid, size: 16)
                            .overlay(Circle().stroke(Color.mtSurfaceCard, lineWidth: 1))
                    }
                }
            }
        }
    }

    /// Vuốt phải để trả lời nhanh (chuẩn Zalo iOS). Bản 23 (B): vuốt trái không làm gì.
    private func replySwipe(_ m: ChatMessage) -> some Gesture {
        let th: CGFloat = 48
        return DragGesture(minimumDistance: 20)
            .onChanged { g in
                // Bản 23 (B): chỉ vuốt phải để trả lời; vuốt trái không làm gì.
                guard !m.recalled, g.translation.width > 0, abs(g.translation.width) > abs(g.translation.height) * 1.45 else { return }
                let raw = g.translation.width
                let mag = abs(raw)
                let damped = mag <= th ? mag : min(96, th + (mag - th) * 0.28)
                swipeId = m.id
                swipeOffset = raw >= 0 ? damped : -damped
                if (mag >= th) != swipeArmed {
                    swipeArmed = mag >= th
                    if swipeArmed { UIImpactFeedbackGenerator(style: .medium).impactOccurred() }
                }
            }
            .onEnded { _ in
                if swipeArmed && swipeId == m.id {
                    replyTo = m
                    drawer = .none
                    typing = true
                }
                swipeArmed = false
                withAnimation(.spring(duration: 0.28)) { swipeOffset = 0 }
            }
    }

    // MARK: - 5. Nội Dung Bên Trong Bong Bóng (Trích Dẫn Trả Lời, Ảnh, File Màu, Ghi Âm Sóng Âm, Bình Chọn, Nhắc Hẹn, Danh Thiếp, POS)

    @ViewBuilder private func bubbleBody(_ m: ChatMessage, in room: ChatRoom, mine: Bool, showName: Bool, last: Bool = true) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            if showName {
                Text(m.senderName ?? store.name(in: room, m.senderId))
                    .font(.system(size: 12.5, weight: .semibold))
                    .foregroundStyle(ZaloTheme.senderColor(for: m.senderId))
            }

            if m.recalled {
                Text("Tin nhắn đã được thu hồi")
                    .font(.system(size: 15).italic())
                    .foregroundStyle(Color.mtTextSecondary)
            } else {
                // Khung trích dẫn tin được trả lời kiểu Zalo (thanh đứng 3pt + thumbnail ảnh nếu có)
                replyQuote(m, room: room, maxWidth: 250)

                if let a = m.attachment {
                    attachmentView(a, message: m, mine: mine)
                }

                if let card = m.card {
                    if !m.text.isEmpty {
                        Text(Self.linkedText(m.text))
                            .font(.system(size: 15))
                            .foregroundStyle(Color.mtTextPrimary)
                            .tint(mine ? Color.white : Palette.mtBrandPrimary)
                            .frame(maxWidth: 248, alignment: .leading)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    switch card {
                    case .khach(let p):
                        CustomerCardBubble(payload: p) { ref, posId, masked in
                            openedCardTarget = .customer(ref: ref, posId: posId, maskedPhone: masked)
                        }
                    case .don(let p):
                        OrderCardBubble(payload: p) { oid in
                            openedCardTarget = .order(id: oid)
                        }
                    case .zbs(let z):
                        MTZbsNotificationCard(card: z) { act in
                            if let nav {
                                ZbsActionRouter.handle(act, nav: nav)
                            }
                        }
                    }
                } else if let rich = ChatRichCard.parse(m.text) {
                    richCardView(rich, room: room)
                } else if !m.text.isEmpty {
                    if m.attachment?.kind == .image {
                        Text(Self.linkedText(m.text))
                            .font(.system(size: 15.5))
                            .foregroundStyle(Color.mtTextPrimary)
                            .tint(mine ? Color.white : Palette.mtBrandPrimary)
                            .frame(maxWidth: 246, alignment: .leading)
                            .fixedSize(horizontal: false, vertical: true)
                    } else {
                        Text(Self.linkedText(m.text))
                            .font(.system(size: 16))
                            .foregroundStyle(Color.mtTextPrimary)
                            .tint(mine ? Color.white : Palette.mtBrandPrimary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
        }
        .padding(.horizontal, 13)
        .padding(.vertical, 9.5)
    }

    /// C7: mở trang chi tiết ngay trong tab Tin nhắn (Quay lại về đúng chỗ trong thẻ); ngoài tab Tin nhắn thì dùng bộ mở đường dẫn cũ.
    private func openReportLink(_ den: String, title: String) {
        if let chatPushRoute {
            chatPushRoute(.baoCao(den: den, title: title))
        } else if let nav {
            ZbsActionRouter.handle(den, nav: nav)
        }
    }

    private func quotedSnippet(_ q: ChatMessage) -> String {
        if q.recalled { return "Tin nhắn đã được thu hồi" }
        if let card = q.card { return q.text.isEmpty ? card.previewText : "\(card.previewText) · \(q.text)" }
        if let rich = ChatRichCard.parse(q.text) { return rich.previewText }
        if !q.text.isEmpty { return q.text }
        if let a = q.attachment {
            switch a.kind {
            case .image: return "[Hình ảnh]"
            case .voice: return "[Tin nhắn thoại]"
            case .file: return "[File] \(a.name)"
            }
        }
        return "Tin nhắn"
    }

    // MARK: - 6. Thả Cảm Xúc Nhanh (Nút Tim Tròn ♡ & Viên Cảm Xúc Mở Sheet Xem Chi Tiết Ai Đã Thả)

    @ViewBuilder private func reactionChip(_ m: ChatMessage, in room: ChatRoom, mine: Bool, last: Bool) -> some View {
        if !m.recalled {
            if !m.reactions.isEmpty {
                let total = m.reactions.values.reduce(0) { $0 + $1.count }
                Button {
                    reactionDetailMsg = m
                } label: {
                    HStack(spacing: 2) {
                        ForEach(m.reactions.keys.sorted().prefix(3), id: \.self) { e in
                            Text(e).font(.system(size: 12))
                        }
                        if total > 1 {
                            Text("\(total)")
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(Color.mtTextSecondary)
                                .padding(.leading, 1)
                        }
                    }
                    .padding(.horizontal, 7)
                    .padding(.vertical, 3)
                    .background(Color.mtSurfaceCard, in: Capsule())
                    .overlay(Capsule().stroke(Color.mtCardBorder, lineWidth: 0.9))
                    .shadow(color: .black.opacity(0.06), radius: 2, y: 1)
                }
                .buttonStyle(.bam)
                .offset(x: 4, y: 11)
            } else if last && !mine {
                Button {
                    UISelectionFeedbackGenerator().selectionChanged()
                    store.toggleReaction(roomId, m.id, "❤️")
                } label: {
                    Ico("heart")
                        .font(.system(size: 10.5, weight: .semibold))
                        .foregroundStyle(Color.mtTextSecondary.opacity(0.8))
                        .frame(width: 22, height: 22)
                        .background(Color.mtSurfaceCard, in: Circle())
                        .overlay(Circle().stroke(Color.mtCardBorder, lineWidth: 0.8))
                        .padding(8)
                        .contentShape(.rect)
                }
                .buttonStyle(.bam)
                .accessibilityLabel("Thả tim nhanh")
                .offset(x: 12, y: 18)
            }
        }
    }

    private func stateText(_ m: ChatMessage, _ room: ChatRoom) -> String {
        switch m.state {
        case .sending: return "Đang gửi..."
        case .failed: return "Chưa gửi được"
        case .sent: return room.kind == .direct ? "Đã gửi" : "Đã nhận"
        case .seen: return room.kind == .direct ? "Đã xem" : "Đã xem (\(max(1, m.seenBy)))"
        }
    }

    /// K1 (Build 21): cỡ ảnh như Zalo, chung một hàm với ảnh tải từ máy chủ.
    private func fittedPhotoSize(for image: UIImage) -> CGSize {
        ChatPhotoSize.fit(image.size.width, image.size.height)
    }

    /// K2: cỡ ảnh khi chưa giải mã ảnh (dựa vào cỡ máy chủ gửi kèm).
    private func photoSize(of a: ChatAttachment) -> CGSize {
        if let d = a.localData, let img = UIImage(data: d) { return fittedPhotoSize(for: img) }
        if let w = a.width, let h = a.height, w > 0, h > 0 { return ChatPhotoSize.fit(CGFloat(w), CGFloat(h)) }
        return CGSize(width: ChatPhotoSize.portraitWidth, height: 280)
    }

    /// K3: chữ HD chỉ cho ảnh người gửi, không cho ảnh của bot hay phòng bot.
    private func showsHD(_ m: ChatMessage, in room: ChatRoom) -> Bool {
        !m.isBot && room.kind != .bot && !ChatRoom.systemIds.contains(m.senderId)
    }

    // MARK: - 7. Đính Kèm Ảnh, Thẻ Tài Liệu Theo Đuôi File & Bong Bóng Sóng Âm Tin Nhắn Thoại Zalo

    @ViewBuilder private func attachmentView(_ a: ChatAttachment, message: ChatMessage, mine: Bool, showHD: Bool = true, rounded: Bool = true) -> some View {
        switch a.kind {
        case .image:
            if let d = a.localData, let img = UIImage(data: d) {
                let sz = fittedPhotoSize(for: img)
                ChatPhotoFrame(image: img, size: sz, showHD: showHD, rounded: rounded)
                .onTapGesture { previewImage = img }
            } else if let fid = a.url {
                ChatRemoteImage(fileId: fid, hintWidth: a.width, hintHeight: a.height, showHD: showHD, rounded: rounded)
            } else {
                Ico("photo")
                    .font(.system(size: 36))
                    .foregroundStyle(Color.mtTextSecondary)
                    .frame(width: 200, height: 130)
                    .background(Color.mtSurfaceCell, in: RoundedRectangle(cornerRadius: 14))
            }

        case .file:
            Button {
                Task { await openFile(a) }
            } label: {
                zaloFileCard(a)
            }
            .buttonStyle(.bam)

        case .voice:
            zaloVoiceBubble(a, message: message, mine: mine)
        }
    }

    private func zaloFileCard(_ a: ChatAttachment) -> some View {
        let ext = (a.name as NSString).pathExtension.lowercased()
        let badge: (label: String, color: Color) = {
            switch ext {
            case "xls", "xlsx", "csv": return ("XLS", Color(hex: 0x16A34A))
            case "pdf": return ("PDF", Color(hex: 0xDC2626))
            case "doc", "docx": return ("DOC", Color(hex: 0x2563EB))
            case "ppt", "pptx": return ("PPT", Color(hex: 0xEA580C))
            case "zip", "rar": return ("ZIP", Color(hex: 0x7C3AED))
            default: return (ext.isEmpty ? "FILE" : String(ext.prefix(4)).uppercased(), Palette.mtBrandPrimary)
            }
        }()

        return HStack(spacing: 11) {
            ZStack {
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(badge.color)
                    .frame(width: 42, height: 46)
                Text(badge.label)
                    .font(.system(size: 11.5, weight: .heavy, design: .rounded))
                    .foregroundStyle(.white)
            }

            VStack(alignment: .leading, spacing: 3) {
                Text(a.name)
                    .font(.system(size: 14.5, weight: .semibold))
                    .foregroundStyle(Color.mtTextPrimary)
                    .lineLimit(2)
                HStack(spacing: 6) {
                    Text(Fmt.bytes(a.bytes))
                    Text("•")
                    Text("Chạm để mở")
                        .foregroundStyle(Palette.mtBrandPrimary)
                }
                .font(.system(size: 12))
                .foregroundStyle(Color.mtTextSecondary)
            }
            Spacer(minLength: 0)
        }
        .padding(8)
        .frame(width: 238, alignment: .leading)
        .background(Color.black.opacity(scheme == .dark ? 0.20 : 0.035), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private func zaloVoiceBubble(_ a: ChatAttachment, message: ChatMessage, mine: Bool) -> some View {
        let playing = voice.playingMsgId == message.id
        let progress = playing ? voice.playProgress : 0
        let totalSec = a.durationSec ?? ChatVoiceMeta.parseSeconds(from: a.name) ?? 6
        let displaySec = playing ? max(0, Int(round(Double(totalSec) * (1.0 - progress)))) : totalSec
        let bars: [CGFloat] = [0.32, 0.55, 0.78, 0.45, 0.92, 0.64, 0.38, 0.85, 0.96, 0.58, 0.42, 0.76, 0.88, 0.52, 0.36, 0.72, 0.90, 0.62, 0.48, 0.70, 0.44, 0.30]

        return HStack(spacing: 10) {
            Button {
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
                Task { await voice.togglePlay(message: message) }
            } label: {
                ZStack {
                    Circle()
                        .fill(Palette.mtBrandPrimary)
                        .frame(width: 36, height: 36)
                    Ico(playing ? "pause.fill" : "play.fill")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(.white)
                        .offset(x: playing ? 0 : 1)
                }
            }
            .buttonStyle(.bam)
            .accessibilityLabel(playing ? "Tạm dừng tin nhắn thoại" : "Phát tin nhắn thoại")

            HStack(alignment: .center, spacing: 2.5) {
                ForEach(Array(bars.enumerated()), id: \.offset) { idx, h in
                    let frac = Double(idx + 1) / Double(bars.count)
                    let active = playing && frac <= progress
                    Capsule()
                        .fill(active ? Palette.mtBrandPrimary : Color.mtTextSecondary.opacity(0.38))
                        .frame(width: 3, height: max(6, h * 24))
                }
            }
            .frame(height: 26)

            Text(ChatVoiceMeta.formatDuration(displaySec))
                .font(.system(size: 12.5, weight: .semibold, design: .rounded))
                .monospacedDigit()
                .foregroundStyle(Color.mtTextPrimary)
                .frame(minWidth: 32, alignment: .trailing)
        }
        .padding(.vertical, 3)
    }

    // MARK: - 8. Thẻ Tương Tác Nhóm Chuẩn Zalo (Nhắc Hẹn · Bình Chọn Trực Tiếp · Danh Thiếp · Báo Cáo POS)

    @ViewBuilder private func richCardView(_ card: ChatRichCard, room: ChatRoom) -> some View {
        switch card {
        case .sticker(let emoji, let label):
            HStack(spacing: 8) {
                Text(emoji).font(.system(size: 32))
                Text(label).font(.system(size: 14, weight: .semibold))
            }

        case .reminder(let title, let whenText, let note):
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 6) {
                    Ico("alarm.fill")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(Palette.baoA)
                    Text("Nhắc hẹn nhóm")
                        .font(.system(size: 12.5, weight: .semibold))
                        .foregroundStyle(Palette.baoA)
                    Spacer()
                }
                Text(title)
                    .font(.system(size: 15.5, weight: .bold))
                    .foregroundStyle(Color.mtTextPrimary)

                HStack(spacing: 6) {
                    Ico("calendar.badge.clock")
                        .font(.system(size: 13))
                        .foregroundStyle(Palette.mtBrandPrimary)
                    Text(whenText)
                        .font(.system(size: 13.5, weight: .semibold))
                        .foregroundStyle(Palette.mtBrandPrimary)
                }

                if !note.isEmpty {
                    Text(note)
                        .font(.system(size: 12.5))
                        .foregroundStyle(Color.mtTextSecondary)
                }
            }
            .padding(11)
            .frame(width: 244, alignment: .leading)
            .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Color.mtCardBorder, lineWidth: 1))

        case .poll(let pollId, let question, let options):
            let votesMap = store.pollVotes[pollId] ?? [:]
            let totalVotes = max(1, votesMap.values.reduce(0) { $0 + $1.count })
            let rawTotal = votesMap.values.reduce(0) { $0 + $1.count }

            VStack(alignment: .leading, spacing: 9) {
                HStack(spacing: 6) {
                    Ico("chart.bar.xaxis")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(Palette.mtBrandPrimary)
                    Text("Bình chọn nhóm")
                        .font(.system(size: 12.5, weight: .semibold))
                        .foregroundStyle(Palette.mtBrandPrimary)
                    Spacer()
                    Text("\(rawTotal) lượt")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundStyle(Color.mtTextSecondary)
                }

                Text(question)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(Color.mtTextPrimary)

                VStack(spacing: 6) {
                    ForEach(Array(options.enumerated()), id: \.offset) { idx, opt in
                        let voters = votesMap[idx] ?? []
                        let mineVoted = voters.contains(store.me.id)
                        let ratio = rawTotal == 0 ? 0 : CGFloat(voters.count) / CGFloat(totalVotes)

                        Button {
                            UISelectionFeedbackGenerator().selectionChanged()
                            store.toggleVote(pollId: pollId, optionIndex: idx)
                        } label: {
                            HStack(spacing: 8) {
                                Ico(mineVoted ? "checkmark.circle.fill" : "circle")
                                    .font(.system(size: 15))
                                    .foregroundStyle(mineVoted ? Palette.mtBrandPrimary : Color.mtTextSecondary)
                                Text(opt)
                                    .font(.system(size: 13.5, weight: mineVoted ? .semibold : .regular))
                                    .foregroundStyle(Color.mtTextPrimary)
                                    .lineLimit(1)
                                Spacer(minLength: 4)
                                Text("\(voters.count)")
                                    .font(.system(size: 12, weight: .bold, design: .rounded))
                                    .monospacedDigit()
                                    .foregroundStyle(mineVoted ? Palette.mtBrandPrimary : Color.mtTextSecondary)
                            }
                            .padding(.horizontal, 10)
                            .padding(.vertical, 8)
                            .background(alignment: .leading) {
                                GeometryReader { geo in
                                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                                        .fill(Palette.mtBrandPrimary.opacity(mineVoted ? 0.22 : 0.11))
                                        .frame(width: geo.size.width * ratio)
                                }
                            }
                            .background(Color.mtSurfaceCell, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 14, style: .continuous)
                                    .stroke(mineVoted ? Palette.mtBrandPrimary.opacity(0.6) : Color.mtCardBorder, lineWidth: 0.9)
                            )
                        }
                        .buttonStyle(.bam)
                    }
                }

                Text("Chạm vào phương án để bình chọn trực tiếp")
                    .font(.system(size: 11))
                    .foregroundStyle(Color.mtTextSecondary)
            }
            .padding(11)
            .frame(width: 252, alignment: .leading)
            .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Color.mtCardBorder, lineWidth: 1))

        case .contactCard(let personId, let name, let role, let team):
            VStack(alignment: .leading, spacing: 9) {
                HStack(spacing: 10) {
                    let initStr = name.split(separator: " ").suffix(2).map { String($0.prefix(1)) }.joined().uppercased()
                    ChatAvatar(text: initStr.isEmpty ? "NV" : initStr, seed: personId, size: 42)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(name)
                            .font(.system(size: 15, weight: .bold))
                            .foregroundStyle(Color.mtTextPrimary)
                        Text([role, team].filter { !$0.isEmpty }.joined(separator: " · "))
                            .font(.system(size: 12))
                            .foregroundStyle(Color.mtTextSecondary)
                            .lineLimit(1)
                    }
                }
                Divider()
                HStack {
                    Text("Danh thiếp MEGATECH")
                        .font(.system(size: 12.5, weight: .semibold))
                        .foregroundStyle(Color.mtTextSecondary)
                    Spacer()
                    if personId != store.me.id {
                        Button {
                            let p = store.person(personId) ?? ChatPerson(id: personId, name: name, team: team, title: role)
                            Task {
                                if let rid = await store.directRoom(with: p) {
                                    store.openRoomId = rid
                                    dismiss()
                                }
                            }
                        } label: {
                            Text("Nhắn tin")
                                .font(.system(size: 12, weight: .bold))
                                .foregroundStyle(Palette.mtBrandPrimary)
                        }
                        .buttonStyle(.bam)
                    }
                }
            }
            .padding(11)
            .frame(width: 242, alignment: .leading)
            .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Color.mtCardBorder, lineWidth: 1))

        case .posSnapshot(let title, let revenue, let orders, let delta):
            // Bản 23 (D4): thẻ xanh chung của app, icon biểu đồ cột (không dùng hình tia sét).
            VStack(alignment: .leading, spacing: 8) {
                Label("Báo cáo nhanh POS", so: "chart.bar.fill")
                    .coChu(13, .semibold)
                    .foregroundStyle(.white.opacity(0.86))
                Text(title)
                    .coChu(13.5, .semibold)
                    .foregroundStyle(.white.opacity(0.86))
                Text(revenue)
                    .font(.system(size: 26, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(.white)
                HStack(spacing: 8) {
                    Text(orders)
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3.5)
                        .background(Color.white.opacity(0.18), in: Capsule())
                    if !delta.isEmpty {
                        Text(delta)
                            .font(.system(size: 12, weight: .bold))
                            .foregroundStyle(.white)
                    }
                }
            }
            .frame(width: 222, alignment: .leading)
            .theXanh(pad: 13)
        }
    }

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

    // MARK: - 9. Thanh Chọn Nhiều Tin & Menu Nhấn Giữ Lưới 4 Cột Đậm Chất Zalo

    @ViewBuilder private func selectBar(_ room: ChatRoom) -> some View {
        let picked = room.messages.filter { selected.contains($0.id) }
        HStack {
            Button {
                UIPasteboard.general.string = picked
                    .filter { !$0.text.isEmpty }
                    .map { "\(store.name(in: room, $0.senderId)): \($0.text)" }
                    .joined(separator: "\n")
                notice = "Đã sao chép \(picked.count) tin."
                selecting = false; selected = []
            } label: {
                VStack(spacing: 3) {
                    Ico("doc.on.doc")
                    Text("Sao chép").font(.system(size: 11))
                }
            }
            .disabled(picked.allSatisfy { $0.text.isEmpty })

            Spacer()
            Text("Đã chọn \(picked.count) tin")
                .font(.system(size: 14, weight: .bold))
                .foregroundStyle(Color.mtTextPrimary)
            Spacer()

            Button {
                forwarding = picked.filter { $0.state == .sent || $0.state == .seen }
            } label: {
                VStack(spacing: 3) {
                    Ico("arrowshape.turn.up.right")
                    Text("Chuyển tiếp").font(.system(size: 11))
                }
            }
            .disabled(picked.isEmpty)
            .padding(.trailing, 14)

            Button(role: .destructive) {
                let ids = picked.map(\.id)
                selecting = false; selected = []
                hideForMe(ids)
            } label: {
                VStack(spacing: 3) {
                    Ico("trash")
                    Text("Xoá").font(.system(size: 11))
                }
            }
            .disabled(picked.isEmpty)
        }
        .font(.system(size: 16))
        .tint(Palette.mtBrandPrimary)
        .padding(.horizontal, 20)
        .padding(.vertical, 10)
        .background(Color.mtSurfaceCard)
        .overlay(alignment: .top) { Divider() }
    }

    private func hideForMe(_ ids: [String]) {
        ids.forEach { store.hidden.insert($0) }
        undoIds = ids
        Task {
            try? await Task.sleep(for: .seconds(4))
            if undoIds == ids { undoIds = [] }
        }
    }

    private struct PressItem: Identifiable {
        let id: String
        let title: String
        let icon: String
        let tint: Color
        let run: () -> Void
    }

    private func closePress() {
        var t = Transaction(); t.disablesAnimations = true
        withTransaction(t) { pressed = nil }
    }

    private func pressItems(_ m: ChatMessage, mine: Bool) -> [PressItem] {
        let close = closePress
        var items: [PressItem] = [
            PressItem(id: "tl", title: "Trả lời", icon: "arrowshape.turn.up.left.fill", tint: Palette.hinhA) {
                replyTo = m; close(); drawer = .none; typing = true
            },
            PressItem(id: "ct", title: "Chuyển tiếp", icon: "arrowshape.turn.up.right.fill", tint: Palette.hinhA) {
                close(); forwarding = [m]
            },
            PressItem(id: "sc", title: "Sao chép", icon: "doc.on.doc.fill", tint: Palette.hinhA) {
                UIPasteboard.general.string = m.text; close()
            },
            PressItem(id: "gh", title: m.pinned ? "Bỏ ghim" : "Ghim tin", icon: m.pinned ? "pin.slash.fill" : "pin.fill", tint: Palette.hinhA) {
                store.togglePin(roomId, m.id); close()
            },
            PressItem(id: "cn", title: "Chọn nhiều", icon: "checklist", tint: Palette.hinhA) {
                close(); withAnimation { selecting = true; selected = [m.id] }
            },
            PressItem(id: "nh", title: "Nhắc hẹn", icon: "alarm.fill", tint: Palette.hinhA) {
                close(); showCreateReminder = true
            },
            PressItem(id: "dt", title: "Chi tiết", icon: "info.circle.fill", tint: Palette.hinhA) {
                close(); detailMsg = m
            },
        ]
        if store.canRecall(m) {
            items.append(PressItem(id: "th", title: "Thu hồi", icon: "arrow.uturn.backward.circle.fill", tint: Palette.baoA) {
                store.recall(roomId, m.id); close()
            })
        }
        items.append(PressItem(id: "xo", title: "Xoá phía tôi", icon: "trash.fill", tint: Palette.baoA) {
            close(); hideForMe([m.id])
        })
        if !mine {
            items.append(PressItem(id: "bc", title: "Báo cáo", icon: "exclamationmark.bubble.fill", tint: Palette.baoA) {
                close(); reporting = m
            })
        }
        return items.filter {
            !(($0.id == "sc") && (m.text.isEmpty || ChatRichCard.parse(m.text) != nil))
            && !(($0.id == "ct") && (m.state == .sending || m.state == .failed))
        }
    }

    @ViewBuilder private func pressMenu(_ m: ChatMessage, in room: ChatRoom) -> some View {
        let mine = m.senderId == store.me.id
        let shown = pressItems(m, mine: mine)
        let myReacted = m.reactions.values.contains { $0.contains(store.me.id) }

        ZStack {
            Color.black.opacity(0.72).ignoresSafeArea().onTapGesture { closePress() }

            VStack(alignment: mine ? .trailing : .leading, spacing: 12) {
                ViewThatFits(in: .vertical) {
                    bubbleBody(m, in: room, mine: mine, showName: room.kind == .group && !mine)
                        .environment(\.colorScheme, mine && Self.laTinChu(m) ? .dark : scheme)
                    ScrollView {
                        bubbleBody(m, in: room, mine: mine, showName: room.kind == .group && !mine)
                            .environment(\.colorScheme, mine && Self.laTinChu(m) ? .dark : scheme)
                    }
                }
                .frame(maxHeight: 240)
                .background(
                    mine && Self.laTinChu(m) ? ZaloTheme.myBubbleFill(scheme) : ZaloTheme.peerBubbleFill(scheme),
                    in: RoundedRectangle(cornerRadius: 14, style: .continuous)
                )
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                .frame(maxWidth: 300, alignment: mine ? .trailing : .leading)

                // Thanh 6 biểu cảm Zalo: ❤️ 👍 😆 😮 😢 😠 + nút xoá cảm xúc ✖
                HStack(spacing: 6) {
                    ForEach(Self.quickReactions, id: \.self) { e in
                        let active = m.reactions[e]?.contains(store.me.id) ?? false
                        Button {
                            UISelectionFeedbackGenerator().selectionChanged()
                            store.toggleReaction(roomId, m.id, e)
                            closePress()
                        } label: {
                            Text(e)
                                .font(.system(size: 28))
                                .frame(width: 40, height: 40)
                                .background(active ? Palette.mtBrandPrimary.opacity(0.20) : Color.clear, in: Circle())
                        }
                        .buttonStyle(.bam)
                    }

                    if myReacted {
                        Button {
                            store.clearMyReactions(roomId, m.id)
                            closePress()
                        } label: {
                            Ico("xmark.circle.fill")
                                .font(.system(size: 20))
                                .foregroundStyle(Color.mtTextSecondary)
                                .frame(width: 34, height: 40)
                        }
                        .buttonStyle(.bam)
                        .accessibilityLabel("Gỡ cảm xúc đã thả")
                    }
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(Color.mtSurfaceCard, in: Capsule())

                // Lưới 4 cột công cụ có icon màu đặc trưng của Zalo
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 4), spacing: 14) {
                    ForEach(shown) { it in
                        Button(action: it.run) {
                            VStack(spacing: 6) {
                                // Kiểm D5: hình hai màu trên ô oHinh; chỉ Xoá, Thu hồi, Báo cáo dùng màu báo.
                                let bao = ["th", "xo", "bc"].contains(it.id)
                                Ico(it.icon, kieu: .haiMau)
                                    .soMau(bao ? Palette.baoA : Palette.hinhA, bao ? Palette.baoB : Palette.hinhB)
                                    .font(.system(size: 18, weight: .semibold))
                                    .frame(width: 44, height: 44)
                                    .background(bao ? Palette.oBao : Palette.oHinh, in: .rect(cornerRadius: 14, style: .continuous))
                                Text(it.title)
                                    .font(.system(size: 12, weight: .medium))
                                    .foregroundStyle(Color.mtTextPrimary)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.8)
                            }
                            .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.bam)
                    }
                }
                .padding(.vertical, 16)
                .padding(.horizontal, 10)
                .background(Color.mtSurfaceCard, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            }
            .padding(.horizontal, 16)
        }
    }

    // MARK: - 10. Thanh Nhập Liệu Zalo, Gợi Ý @Mention Nhóm & 3 Khay Tiện Ích Dưới Đáy (Sticker · Ghi Âm · Lưới +)

    private func mentionCandidates(in room: ChatRoom) -> [(tag: String, subtitle: String)] {
        guard room.kind == .group else { return [] }
        guard let atIdx = draft.lastIndex(of: "@") else { return [] }
        if atIdx > draft.startIndex {
            let prevChar = draft[draft.index(before: atIdx)]
            if !prevChar.isWhitespace && !prevChar.isNewline { return [] }
        }
        let queryPart = String(draft[draft.index(after: atIdx)...])
        if queryPart.contains(" ") || queryPart.contains("\n") { return [] }
        let k = queryPart.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))

        var list: [(String, String)] = [("All", "Nhắc tất cả \(room.memberIds.count) thành viên")]
        for uid in room.memberIds where uid != store.me.id {
            let full = store.name(in: room, uid)
            let short = full.split(separator: " ").last.map(String.init) ?? full
            let team = store.person(uid)?.team ?? ""
            list.append((short, full + (team.isEmpty ? "" : " · \(team)")))
        }
        if k.isEmpty { return list }
        return list.filter {
            ($0.0 + " " + $0.1).folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN")).contains(k)
        }
    }

    private func insertMention(_ tag: String) {
        guard let atIdx = draft.lastIndex(of: "@") else { return }
        draft = String(draft[..<atIdx]) + "@\(tag) "
    }

    @ViewBuilder private func inputBar(_ room: ChatRoom) -> some View {
        let mentions = mentionCandidates(in: room)

        VStack(spacing: 0) {
            // Gợi ý @All / @Thành viên khi gõ "@" trong nhóm
            if !mentions.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(mentions, id: \.tag) { item in
                            Button {
                                insertMention(item.tag)
                            } label: {
                                HStack(spacing: 6) {
                                    Text("@\(item.tag)")
                                        .font(.system(size: 13, weight: .bold))
                                        .foregroundStyle(Palette.mtBrandPrimary)
                                    Text(item.subtitle)
                                        .font(.system(size: 12))
                                        .foregroundStyle(Color.mtTextSecondary)
                                        .lineLimit(1)
                                }
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(Color.mtSurfaceCell, in: Capsule())
                                .overlay(Capsule().stroke(Color.mtCardBorder, lineWidth: 0.8))
                            }
                            .buttonStyle(.bam)
                        }
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 7)
                }
                .background(Color.mtSurfaceCard)
                Divider()
            }

            // Thanh trích dẫn đang trả lời
            if let r = replyTo {
                HStack(spacing: 9) {
                    RoundedRectangle(cornerRadius: 1.5)
                        .fill(Palette.mtBrandPrimary)
                        .frame(width: 3, height: 32)
                    VStack(alignment: .leading, spacing: 1.5) {
                        Text("Đang trả lời \(store.name(in: room, r.senderId))")
                            .font(.system(size: 12, weight: .bold))
                            .foregroundStyle(Palette.mtBrandPrimary)
                        Text(quotedSnippet(r))
                            .font(.system(size: 12.5))
                            .foregroundStyle(Color.mtTextSecondary)
                            .lineLimit(1)
                    }
                    Spacer()
                    Button { replyTo = nil } label: {
                        Ico("xmark.circle.fill")
                            .font(.system(size: 18))
                            .foregroundStyle(Color.mtTextSecondary)
                            .frame(width: 38, height: 38)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.bam)
                    .accessibilityLabel("Huỷ trả lời")
                }
                .padding(.leading, 12)
                .padding(.trailing, 6)
                .padding(.top, 5)
            }

            // Hàng ô nhập phẳng không viền hộp chuẩn Zalo 1:1: [😊] Tin nhắn... [•••] [🎤] [🖼️] hoặc [Gửi]
            HStack(alignment: .bottom, spacing: 2) {
                Button {
                    toggleDrawer(.stickerEmoji)
                } label: {
                    Ico(drawer == .stickerEmoji ? "keyboard" : "face.smiling")
                        .font(.system(size: 24, weight: .regular))
                        .foregroundStyle(drawer == .stickerEmoji ? Palette.mtBrandPrimary : Palette.muted)
                        .frame(width: 40, height: 44)
                        .contentShape(.rect)
                }
                .buttonStyle(.bam)
                .accessibilityLabel("Nhãn dán và biểu tượng cảm xúc")

                TextField("Tin nhắn", text: $draft, axis: .vertical)
                    .font(.system(size: 16.5))
                    .lineLimit(1...5)
                    .focused($typing)
                    .onKeyPress(.return, phases: .down) { k in
                        if k.modifiers.contains(.shift) { return .ignored }
                        sendDraft()
                        return .handled
                    }
                    .padding(.horizontal, 4)
                    .padding(.vertical, 11)

                if draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    Button {
                        toggleDrawer(.tools)
                    } label: {
                        Ico(drawer == .tools ? "xmark.circle.fill" : "ellipsis")
                            .font(.system(size: 19, weight: .semibold))
                            .foregroundStyle(drawer == .tools ? Palette.mtBrandPrimary : Palette.muted)
                            .frame(width: 38, height: 44)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.bam)
                    .accessibilityLabel("Mở khay tiện ích đính kèm")

                    Button {
                        toggleDrawer(.voice)
                    } label: {
                        Ico(drawer == .voice || voice.isRecording ? "mic.fill" : "mic")
                            .font(.system(size: 20, weight: .regular))
                            .foregroundStyle(drawer == .voice || voice.isRecording ? Palette.mtBrandPrimary : Palette.muted)
                            .frame(width: 38, height: 44)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.bam)
                    .accessibilityLabel("Ghi âm tin nhắn thoại")

                    PhotosPicker(selection: $photo, matching: .images) {
                        Ico("photo.fill", kieu: .haiMau).soMau(Palette.hinhA, Palette.hinhB)
                            .font(.system(size: 21, weight: .regular))
                            .frame(width: 38, height: 44)
                            .contentShape(.rect)
                    }
                    .accessibilityLabel("Chọn ảnh gửi nhanh")
                } else {
                    Button(action: sendDraft) {
                        Ico("paperplane.fill")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundStyle(.white)
                            .frame(width: 36, height: 36)
                            .background(Palette.mtBrandPrimary, in: Circle())
                            .padding(.bottom, 4)
                            .padding(.trailing, 4)
                    }
                    .buttonStyle(.bam)
                    .accessibilityLabel("Gửi tin nhắn")
                    .transition(.scale.combined(with: .opacity))
                }
            }
            .animation(.easeOut(duration: 0.15), value: draft.isEmpty)
            .padding(.horizontal, 6)
            .padding(.vertical, 3)

            switch drawer {
            case .none: EmptyView()
            case .stickerEmoji: stickerAndEmojiDrawer
            case .voice: voiceRecorderDrawer
            case .tools: toolsGridDrawer(room)
            }
        }
        .background(Color.mtSurfaceCard)
        .overlay(alignment: .top) { Divider() }
        .onChange(of: typing) { _, focused in
            if focused && drawer != .none && !voice.isRecording {
                drawer = .none
            }
        }
    }

    private func toggleDrawer(_ target: BottomDrawer) {
        if drawer == target {
            drawer = .none
            typing = true
        } else {
            typing = false
            withAnimation(.easeOut(duration: 0.18)) { drawer = target }
        }
    }

    private func checkBottom() {
        guard viewMaxY > 0 else { return }
        let b = endY - viewMaxY < 42
        if b != atBottom { atBottom = b }
        if b { newBelow = 0 }
    }

    private func sendDraft() {
        let t = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        withAnimation(.spring(duration: 0.28)) {
            store.send(roomId, text: t, replyTo: replyTo?.id, attachment: nil)
        }
        draft = ""
        replyTo = nil
        typing = true
    }

    // MARK: - Khay 1: Nhãn Dán Công Việc 1 Chạm & Bảng Emoji Gần Đây

    private var stickerAndEmojiDrawer: some View {
        VStack(spacing: 0) {
            Divider()
            HStack(spacing: 8) {
                Button {
                    stickerTab = 0
                } label: {
                    Label("Nhãn dán nhanh", so: "sparkles")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(stickerTab == 0 ? Palette.mtBrandPrimary : Color.mtTextSecondary)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(stickerTab == 0 ? Palette.mtBrandPrimary.opacity(0.14) : Color.clear, in: Capsule())
                }
                .buttonStyle(.bam)

                Button {
                    stickerTab = 1
                } label: {
                    Label("Emoji", so: "face.smiling")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(stickerTab == 1 ? Palette.mtBrandPrimary : Color.mtTextSecondary)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(stickerTab == 1 ? Palette.mtBrandPrimary.opacity(0.14) : Color.clear, in: Capsule())
                }
                .buttonStyle(.bam)

                Spacer()

                if stickerTab == 1 {
                    Button {
                        if !draft.isEmpty { draft.removeLast() }
                    } label: {
                        Ico("delete.left")
                            .font(.system(size: 18))
                            .foregroundStyle(Color.mtTextSecondary)
                            .frame(width: 40, height: 30)
                    }
                    .buttonStyle(.bam)
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)

            if stickerTab == 0 {
                ScrollView {
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 4), spacing: 10) {
                        ForEach(Self.officeStickers, id: \.label) { item in
                            Button {
                                UIImpactFeedbackGenerator(style: .light).impactOccurred()
                                let raw = ChatRichCard.encodeSticker(emoji: item.emoji, label: item.label)
                                store.send(roomId, text: raw, replyTo: replyTo?.id, attachment: nil)
                                replyTo = nil
                            } label: {
                                VStack(spacing: 5) {
                                    Text(item.emoji).font(.system(size: 38))
                                    Text(item.label)
                                        .font(.system(size: 11, weight: .semibold))
                                        .foregroundStyle(Color.mtTextPrimary)
                                        .multilineTextAlignment(.center)
                                        .lineLimit(2)
                                        .minimumScaleFactor(0.85)
                                }
                                .padding(.vertical, 8)
                                .padding(.horizontal, 4)
                                .frame(maxWidth: .infinity, minHeight: 88)
                                .background(Color.mtSurfaceCell, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            }
                            .buttonStyle(.bam)
                        }
                    }
                    .padding(.horizontal, 12)
                    .padding(.bottom, 12)
                }
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: 8) {
                        if !recentEmoji.isEmpty {
                            Text("Gần đây")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundStyle(Color.mtTextSecondary)
                            emojiGrid(recentEmoji)
                            Text("Tất cả")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundStyle(Color.mtTextSecondary)
                        }
                        emojiGrid(Self.emojis)
                    }
                    .padding(.horizontal, 12)
                    .padding(.bottom, 12)
                }
            }
        }
        .frame(height: 256)
    }

    private func emojiGrid(_ list: [String]) -> some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 8), spacing: 8) {
            ForEach(list, id: \.self) { e in
                Button {
                    draft += e
                    recentEmoji = Array(([e] + recentEmoji.filter { $0 != e }).prefix(16))
                    UserDefaults.standard.set(recentEmoji, forKey: "thp_chat_emoji_gan_day")
                } label: {
                    Text(e).font(.system(size: 29))
                }
                .buttonStyle(.bam)
            }
        }
    }

    // MARK: - Khay 2: Ghi Âm Tin Nhắn Thoại Rảnh Tay & Sóng Âm Trực Tiếp Kiểu Zalo

    private var voiceRecorderDrawer: some View {
        VStack(spacing: 14) {
            Divider()

            if voice.isRecording {
                Text("Đang thu âm · \(ChatVoiceMeta.formatDuration(voice.elapsedSeconds))")
                    .font(.system(size: 15, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(Palette.baoA)

                HStack(alignment: .center, spacing: 4) {
                    ForEach(Array(voice.liveLevels.enumerated()), id: \.offset) { _, lv in
                        Capsule()
                            .fill(Palette.mtBrandPrimary)
                            .frame(width: 4, height: max(8, lv * 46))
                    }
                }
                .frame(height: 50)
                .animation(.easeOut(duration: 0.09), value: voice.liveLevels)

                HStack(spacing: 28) {
                    Button {
                        UIImpactFeedbackGenerator(style: .light).impactOccurred()
                        voice.cancelRecording()
                    } label: {
                        Label("Huỷ bỏ", so: "trash.fill")
                            .font(.system(size: 14, weight: .bold))
                            .foregroundStyle(Palette.baoA)
                            .padding(.horizontal, 18)
                            .padding(.vertical, 11)
                            .background(Palette.baoA.opacity(0.12), in: Capsule())
                    }
                    .buttonStyle(.bam)

                    Button {
                        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                        if let att = voice.finishRecording() {
                            store.send(roomId, text: "", replyTo: replyTo?.id, attachment: att)
                            replyTo = nil
                            drawer = .none
                        }
                    } label: {
                        Label("Gửi tin thoại", so: "paperplane.fill")
                            .font(.system(size: 14, weight: .bold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 22)
                            .padding(.vertical, 11)
                            .background(Palette.mtBrandPrimary, in: Capsule())
                    }
                    .buttonStyle(.bam)
                }
            } else {
                Text("Chạm để thu âm rảnh tay (không cần giữ ngón tay)")
                    .font(.system(size: 13.5, weight: .medium))
                    .foregroundStyle(Color.mtTextSecondary)
                    .padding(.top, 6)

                Button {
                    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                    voice.startRecording()
                    voice.isLockedHandsFree = true
                } label: {
                    ZStack {
                        Circle()
                            .fill(Palette.mtBrandPrimary.opacity(0.14))
                            .frame(width: 92, height: 92)
                        Circle()
                            .fill(Palette.mtBrandPrimary)
                            .frame(width: 68, height: 68)
                            .shadow(color: Palette.mtBrandPrimary.opacity(0.35), radius: 8, y: 4)
                        Ico("mic.fill")
                            .font(.system(size: 28, weight: .bold))
                            .foregroundStyle(.white)
                    }
                }
                .buttonStyle(.bam)
                .accessibilityLabel("Bắt đầu thu âm tin nhắn thoại")

                Text("Hỗ trợ phát lại sóng âm trực tiếp trong bong bóng chat")
                    .font(.system(size: 12))
                    .foregroundStyle(Color.mtTextSecondary.opacity(0.8))
            }

            Spacer(minLength: 4)
        }
        .frame(height: 230)
    }

    // MARK: - Khay 3: Lưới Tiện Ích Công Việc "+" (Ảnh · Tài Liệu · Báo Cáo POS · Nhắc Hẹn · Bình Chọn · Danh Thiếp)

    private func toolsGridDrawer(_ room: ChatRoom) -> some View {
        VStack(spacing: 0) {
            Divider()
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 4), spacing: 14) {
                Button { cardPickerMode = .customer } label: {
                    toolTile(title: "Khách", icon: "person.crop.rectangle.stack.fill", tint: Palette.hinhA)
                }
                .buttonStyle(.bam)

                Button { cardPickerMode = .order } label: {
                    toolTile(title: "Đơn hàng", icon: "shippingbox.fill", tint: Palette.hinhA)
                }
                .buttonStyle(.bam)

                PhotosPicker(selection: $photo, matching: .images) {
                    toolTile(title: "Ảnh", icon: "photo.on.rectangle.angled", tint: Palette.hinhA)
                }
                .buttonStyle(.bam)

                Button { pickFile = true } label: {
                    toolTile(title: "Tài liệu", icon: "doc.fill", tint: Palette.hinhA)
                }
                .buttonStyle(.bam)

                if canSendPosReport {
                    Button {
                        guard !sendingPosReport else { return }
                        Task { await sendLivePosReport() }
                    } label: {
                        toolTile(
                            title: sendingPosReport ? "Đang lấy số…" : "Báo cáo POS",
                            icon: "chart.line.uptrend.xyaxis",
                            tint: Palette.hinhA
                        )
                    }
                    .buttonStyle(.bam)
                    .disabled(sendingPosReport)
                }

                Button { showCreateReminder = true } label: {
                    toolTile(title: "Nhắc hẹn", icon: "alarm.fill", tint: Palette.hinhA)
                }
                .buttonStyle(.bam)

                Button { showCreatePoll = true } label: {
                    toolTile(title: "Bình chọn", icon: "chart.bar.xaxis", tint: Palette.hinhA)
                }
                .buttonStyle(.bam)

                Button { showSendContact = true } label: {
                    toolTile(title: "Danh thiếp", icon: "person.crop.rectangle.fill", tint: Palette.hinhA)
                }
                .buttonStyle(.bam)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 16)
        }
        .frame(height: 228)
    }

    private var canSendPosReport: Bool {
        if let me = auth?.me { return me.canView("overview") }
        #if DEBUG
        return DemoMode.isActive
        #else
        return false
        #endif
    }

    /// A1 (17/12/2026): Lấy số thật từ `/api/reports/overview` theo đúng POS và Kỳ đang chọn; lỗi thì báo rõ, tuyệt đối không gửi số mẫu.
    @MainActor private func sendLivePosReport() async {
        sendingPosReport = true
        defer { sendingPosReport = false }
        let period = nav?.period ?? .today
        let pos = nav?.pos ?? ""
        let posIds = pos.isEmpty ? [] : [pos]
        let r = period.range
        do {
            let ov = try await API.overview(
                start: r.0,
                end: r.1,
                posIds: posIds,
                product: nav?.product ?? "all",
                hrTeam: nav?.hrUnit?.id
            )
            let t = ov.current.total
            let scopeTitle = pos.isEmpty ? "Tất cả POS" : (PosBreakdown.names[pos] ?? pos)
            let title = "\(scopeTitle) · \(period.title)"
            let revenue = Fmt.money(t.closedNet)
            let orders = "\(Fmt.int(t.closedOrders)) đơn chốt"
            let deltaText: String
            // Lần 6 #4: Khi kỳ trước quá nhỏ (tăng vọt > 200%, ví dụ dữ liệu kỳ trước chưa đủ ngày) thì không hiện % lệch ảo mà hiện tỷ lệ chốt.
            if let prev = ov.compare?.total.closedNet, let d = Fmt.reasonableDelta(t.closedNet, prev) {
                deltaText = "\(d) so với kỳ trước"
            } else {
                deltaText = "Tỷ lệ chốt \(Fmt.pct(t.rate ?? t.closeRate))"
            }
            let raw = ChatRichCard.encodePosSnapshot(
                title: title,
                revenue: revenue,
                orders: orders,
                delta: deltaText
            )
            store.send(roomId, text: raw, replyTo: replyTo?.id, attachment: nil)
            replyTo = nil
            drawer = .none
        } catch {
            notice = "Chưa lấy được số liệu POS từ máy chủ (\(LoadError.text(error) ?? error.localizedDescription))."
        }
    }

    private func toolTile(title: String, icon: String, tint: Color) -> some View {
        VStack(spacing: 8) {
            ZStack {
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(Palette.oHinh)
                    .frame(width: 54, height: 54)
                Ico(icon, kieu: .haiMau)
                    .soMau(Palette.hinhA, Palette.hinhB)
                    .font(.system(size: 22, weight: .semibold))
            }
            Text(title)
                .font(.system(size: 12.5, weight: .medium))
                .foregroundStyle(Color.mtTextPrimary)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity)
    }

    // MARK: - 11. Tìm Kiếm Trong Phòng Có Bộ Đếm & Điều Hướng Lên / Xuống Kiểu Zalo

    @ViewBuilder private func searchPanel(_ room: ChatRoom) -> some View {
        let k = query.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
        let hits = (k.isEmpty && searchFilter == .all) ? [] : room.messages.filter { m in
            guard !m.recalled, !store.hidden.contains(m.id) else { return false }
            switch searchFilter {
            case .all: break
            case .khach:
                guard case .khach = m.card else { return false }
            case .don:
                guard case .don = m.card else { return false }
            }
            guard !k.isEmpty else { return true }
            let hay = (m.text + " " + (m.card?.searchTokens ?? ""))
                .folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN"))
            return hay.contains(k)
        }
        let safeIdx = hits.isEmpty ? 0 : min(max(0, searchHitIndex), hits.count - 1)

        VStack(spacing: 0) {
            HStack(spacing: 8) {
                HStack(spacing: 6) {
                    Ico("magnifyingglass")
                        .font(.system(size: 14))
                        .foregroundStyle(Color.mtTextSecondary)
                    TextField("Tìm tin nhắn, thẻ khách, thẻ đơn...", text: $query)
                        .font(.system(size: 14.5))
                        .textInputAutocapitalization(.never).autocorrectionDisabled()
                        .onChange(of: query) { _, _ in
                            searchHitIndex = 0
                            if let lastHit = hits.last { jump = lastHit.id }
                        }
                    if !query.isEmpty {
                        Button { query = "" } label: {
                            Ico("xmark.circle.fill")
                                .font(.system(size: 14))
                                .foregroundStyle(Color.mtTextSecondary)
                        }
                        .buttonStyle(.bam)
                    }
                }
                .padding(.horizontal, 10)
                .frame(height: 34)
                .background(Color.mtSurfaceCell, in: RoundedRectangle(cornerRadius: 14, style: .continuous))

                if !hits.isEmpty {
                    Text("\(safeIdx + 1)/\(hits.count)")
                        .font(.system(size: 12, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Palette.mtBrandPrimary)

                    Button {
                        let next = (safeIdx + 1) % hits.count
                        searchHitIndex = next
                        jump = hits.reversed()[next].id
                    } label: {
                        Image(systemName: "chevron.up")
                            .font(.system(size: 13, weight: .bold))
                            .frame(width: 28, height: 30)
                    }
                    .buttonStyle(.bam)

                    Button {
                        let prev = (safeIdx - 1 + hits.count) % hits.count
                        searchHitIndex = prev
                        jump = hits.reversed()[prev].id
                    } label: {
                        Image(systemName: "chevron.down")
                            .font(.system(size: 13, weight: .bold))
                            .frame(width: 28, height: 30)
                    }
                    .buttonStyle(.bam)
                }

                Button("Đóng") {
                    withAnimation(.easeOut(duration: 0.18)) {
                        searching = false
                        query = ""
                        searchFilter = .all
                    }
                }
                .font(.system(size: 13.5, weight: .semibold))
                .foregroundStyle(Palette.mtBrandPrimary)
            }
            .padding(.horizontal, 12)
            .padding(.top, 8)
            .padding(.bottom, 6)

            HStack(spacing: 8) {
                ForEach(SearchFilterKind.allCases, id: \.rawValue) { item in
                    let active = searchFilter == item
                    Button {
                        searchFilter = item
                        searchHitIndex = 0
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
                            let filtered = room.messages.filter { m in
                                guard !m.recalled, !store.hidden.contains(m.id) else { return false }
                                switch item {
                                case .all: return !k.isEmpty && (m.text + " " + (m.card?.searchTokens ?? "")).folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN")).contains(k)
                                case .khach: if case .khach = m.card { return true }; return false
                                case .don: if case .don = m.card { return true }; return false
                                }
                            }
                            if let lastHit = filtered.last { jump = lastHit.id }
                        }
                    } label: {
                        Text(item.rawValue)
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(active ? .white : Color.mtTextPrimary)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(active ? Palette.mtBrandPrimary : Color.mtSurfaceCell, in: Capsule())
                    }
                    .buttonStyle(.bam)
                }
                Spacer()
            }
            .padding(.horizontal, 12)
            .padding(.bottom, 8)

            if (!k.isEmpty || searchFilter != .all) && hits.isEmpty {
                TrangRong(title: "Không tìm thấy tin nhắn khớp bộ lọc", icon: "magnifyingglass", gon: true) {
                    Button("Bỏ lọc") { query = ""; searchFilter = .all }.buttonStyle(NutPhuStyle(full: false, nho: true))
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 8)
                .environment(\.trongThe, true)  // thanh tìm nền trơn
            }
            Divider()
        }
        .background(Color.mtSurfaceCard)
    }
}

// MARK: - Các Sheet Bổ Trợ Tương Tác Chuẩn Zalo Trong Phòng Chat

private struct ZaloReactionDetailSheet: View {
    let room: ChatRoom
    let message: ChatMessage
    @Environment(\.dismiss) private var dismiss
    @State private var store = ChatStore.shared

    var body: some View {
        let pairs: [(emoji: String, uid: String)] = message.reactions.keys.sorted().flatMap { emoji in
            (message.reactions[emoji] ?? []).map { (emoji, $0) }
        }
        NavigationStack {
            List {
                ForEach(Array(pairs.enumerated()), id: \.offset) { _, item in
                    HStack(spacing: 12) {
                        let name = store.name(in: room, item.uid)
                        let initStr = store.person(item.uid)?.initials ?? String(name.prefix(2)).uppercased()
                        ChatAvatar(text: initStr, seed: item.uid, size: 38)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.uid == store.me.id ? "\(name) (Bạn)" : name)
                                .font(.system(size: 15, weight: .semibold))
                            if let team = store.person(item.uid)?.team, !team.isEmpty {
                                Text(team).font(.system(size: 12)).foregroundStyle(Color.mtTextSecondary)
                            }
                        }
                        Spacer()
                        Text(item.emoji).font(.system(size: 24))
                    }
                }
            }
            .navigationTitle("Biểu cảm (\(pairs.count))")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Đóng") { dismiss() } }
            }
        }
        .presentationDetents([.medium])
    }
}

private struct ZaloMessageInfoSheet: View {
    let room: ChatRoom
    let message: ChatMessage
    @Environment(\.dismiss) private var dismiss
    @State private var store = ChatStore.shared

    var body: some View {
        NavigationStack {
            List {
                Section("Người gửi") {
                    LabeledContent("Họ tên", value: store.name(in: room, message.senderId))
                    LabeledContent("Thời gian", value: "\(Fmt.hm(message.at)) · \(Fmt.chatDay(message.at))")
                    LabeledContent("Trạng thái", value: message.state == .seen ? "Đã xem" : message.state == .sent ? "Đã nhận" : "Đang gửi")
                }
                if let card = message.card {
                    Section("Thẻ đính kèm") {
                        Text(card.previewText).font(.system(size: 14.5, weight: .semibold))
                    }
                }
                if !message.text.isEmpty {
                    Section("Nội dung gốc") {
                        Text(ChatRichCard.parse(message.text)?.previewText ?? message.text)
                            .font(.system(size: 14.5))
                    }
                }
                if let a = message.attachment {
                    Section("Tệp đính kèm") {
                        LabeledContent("Tên tệp", value: a.name)
                        LabeledContent("Dung lượng", value: Fmt.bytes(a.bytes))
                    }
                }
            }
            .navigationTitle("Chi tiết tin nhắn")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Đóng") { dismiss() } }
            }
        }
        .presentationDetents([.medium])
    }
}

private struct ZaloCreateReminderSheet: View {
    let onSave: (String, String, String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var title = ""
    @State private var date = Date.now.addingTimeInterval(3600)
    @State private var note = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Nội dung nhắc hẹn") {
                    TextField("Ví dụ: Họp chốt số ca chiều", text: $title)
                    DatePicker("Thời gian", selection: $date)
                        .environment(\.locale, Locale(identifier: "vi_VN"))
                }
                Section("Ghi chú thêm") {
                    TextField("Thành phần tham gia / chuẩn bị số liệu...", text: $note, axis: .vertical)
                        .lineLimit(2...4)
                }
            }
            .navigationTitle("Tạo nhắc hẹn nhóm")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
            }
            // Bản 23 (E12): "Tạo" là nút chính đầy chiều ngang, không còn chữ mờ trên thanh.
            .safeAreaInset(edge: .bottom) {
                Button("Tạo nhắc hẹn") {
                    let whenStr = "\(Fmt.hm(date)) · \(Fmt.chatDay(date))"
                    onSave(title.trimmingCharacters(in: .whitespaces), whenStr, note.trimmingCharacters(in: .whitespaces))
                    dismiss()
                }
                .buttonStyle(.nutChinh)
                .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty)
                .padding(.horizontal, MT.gutter)
                .padding(.vertical, 10)
                .background(Palette.card)
            }
        }
        .presentationDetents([.medium, .large])
    }
}

private struct ZaloCreatePollSheet: View {
    let onSave: (String, [String]) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var question = ""
    @State private var opt1 = ""
    @State private var opt2 = ""
    @State private var opt3 = ""

    private var validOptions: [String] {
        [opt1, opt2, opt3].map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Chủ đề bình chọn") {
                    TextField("Đặt câu hỏi cho nhóm...", text: $question)
                }
                Section("Các phương án (tối thiểu 2)") {
                    TextField("Phương án 1", text: $opt1)
                    TextField("Phương án 2", text: $opt2)
                    TextField("Phương án 3 (tuỳ chọn)", text: $opt3)
                }
            }
            .navigationTitle("Tạo bình chọn")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Đăng") {
                        onSave(question.trimmingCharacters(in: .whitespaces), validOptions)
                        dismiss()
                    }
                    .disabled(question.trimmingCharacters(in: .whitespaces).isEmpty || validOptions.count < 2)
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}

private struct ZaloSendContactSheet: View {
    let roomId: String
    let onPick: (ChatPerson) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var store = ChatStore.shared
    @State private var query = ""

    var body: some View {
        NavigationStack {
            List(PeoplePicker.filter(store.people, query)) { p in
                Button {
                    onPick(p)
                    dismiss()
                } label: {
                    PersonRow(p: p)
                }
                .buttonStyle(.bam)
            }
            .searchable(text: $query, prompt: "Tìm đồng nghiệp")
            .navigationTitle("Gửi danh thiếp")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
            }
        }
    }
}

private struct ZaloQuickCallSheet: View {
    let room: ChatRoom
    @Environment(\.dismiss) private var dismiss
    @State private var store = ChatStore.shared

    var body: some View {
        NavigationStack {
            List {
                Section {
                    HStack(spacing: 12) {
                        ZaloRoomAvatarView(room: room, size: 52)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(room.name).font(.system(size: 16.5, weight: .bold))
                            Text(room.kind == .group ? "Họp nhanh nhóm \(room.memberIds.count) thành viên" : "Liên hệ trực tiếp nội bộ")
                                .font(.system(size: 13))
                                .foregroundStyle(Color.mtTextSecondary)
                        }
                    }
                }
                Section("Thành viên trong cuộc trò chuyện") {
                    ForEach(room.memberIds.filter { $0 != store.me.id }, id: \.self) { uid in
                        if let p = store.person(uid) {
                            PersonRow(p: p)
                        } else {
                            Text(store.name(in: room, uid))
                        }
                    }
                }
            }
            .navigationTitle("Liên hệ nhanh")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Đóng") { dismiss() } }
            }
        }
        .presentationDetents([.medium])
    }
}

extension ChatRoomView {
    /// Tin chỉ có chữ (không thẻ, không tệp, không thẻ dựng từ chữ): bong bóng của mình nền xanh đậm chữ trắng.
    static func laTinChu(_ m: ChatMessage) -> Bool {
        m.card == nil && m.attachment == nil && ChatRichCard.parse(m.text) == nil
    }
}

/// Bản 23 (B): thẻ đang chuyển tiếp, cả thẻ (muc nil) hoặc một mục.
struct ChuyenTiepThe: Identifiable {
    let m: ChatMessage
    var muc: String? = nil
    var id: String { m.id + "|" + (muc ?? "") }
}


/// iOS 18 trở lên: khung danh sách đổi cỡ (bàn phím mở, ô soạn cao lên) thì giữ neo ở cuối.
private struct NeoCuoiKhiCo: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 18.0, *) {
            content.defaultScrollAnchor(.bottom, for: .sizeChanges)
        } else {
            content
        }
    }
}
