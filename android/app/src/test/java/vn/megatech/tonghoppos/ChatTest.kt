package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test

class ChatTest {
    private val now = ChatTime.parse("2026-12-28T10:00:00+07:00")!!

    @Test fun docTinVaPhong() {
        val room = ChatWire.room(J.parse("""
            {"id":"r1","kind":"nhom","name":"Team Mẫu","members":[{"uid":"a","name":"NV Mẫu 1","role":"truong"},{"uid":"me","name":"Bạn"}],
             "unread":2,"muted":true,"pinned":true,"readUpTo":{"a":"m0002"},"pinnedMessages":[{"id":"m0001","from":{"uid":"a"},"at":"2026-12-28T02:00:00Z"}],
             "lastMessage":{"id":"m0002","roomId":"r1","from":{"uid":"a","name":"NV Mẫu 1"},"at":"2026-12-28T02:59:00Z","text":"Chào",
               "reactions":{"👍":["me"],"❤️":[]}}}""".trimIndent()))!!
        assertEquals(ChatKind.Group, room.kind); assertEquals(2, room.unread); assertTrue(room.muted); assertTrue(room.pinnedRoom)
        assertEquals(listOf("a"), room.adminIds); assertEquals(setOf("m0001"), room.pinnedIds); assertEquals("m0002", room.readUpTo["a"])
        val m = room.messages.single()
        assertEquals("Chào", m.text); assertEquals(mapOf("👍" to listOf("me")), m.reactions); assertEquals("09:59", ChatTime.hm(m.atMs))
        // Phòng bot báo cáo lấy tên máy chủ; phòng Hệ thống cũ giữ tên "Hệ thống".
        assertEquals("Bot Sale", ChatWire.room(J.parse("""{"id":"b","kind":"rieng","name":"Bot Sale","bot":"sale","members":[]}"""))!!.name)
        val sys = ChatWire.room(J.parse("""{"id":"h","kind":"rieng","name":"x","members":[{"uid":"he-thong","name":"Hệ thống"}]}"""))!!
        assertEquals(ChatKind.Bot, sys.kind); assertEquals("Hệ thống", sys.name); assertFalse(sys.canType)
        // Tin thu hồi không mang tệp / thẻ.
        val rc = ChatWire.message(J.parse("""{"id":"x","from":{"uid":"a"},"at":"2026-12-28T02:00:00Z","recalled":true,"file":{"fileId":"f","name":"a.jpg","size":1,"mime":"image/jpeg"}}"""))!!
        assertTrue(rc.recalled); assertNull(rc.file)
        val f = ChatWire.message(J.parse("""{"id":"y","from":{"uid":"a"},"at":"2026-12-28T02:00:00Z","file":{"fileId":"f","name":"thoai-12s.m4a","size":100,"mime":"audio/mp4"}}"""))!!.file!!
        assertEquals(FileKind.Voice, f.kind); assertEquals(12, ChatText.voiceSeconds(f.name))
        assertEquals(FileKind.Image, ChatText.fileKind("a.png", "image/png")); assertEquals(FileKind.File, ChatText.fileKind("a.pdf", "application/pdf"))
        // Thẻ khách luôn che số, kể cả khi máy chủ lỡ gửi đủ.
        val k = ChatWire.card("khach", J.parse("""{"ref":"r","posId":"p","name":"Khách Mẫu","maskedPhone":"0901234567"}""")) as ChatCard.Khach
        assertEquals("090•••567", k.maskedPhone)
        assertNull(ChatWire.card("don", J.parse("""{"posId":"p"}""")))
    }

    @Test fun veVaDuongGoi() {
        val t = ChatWire.ticket(J.parse("""{"token":"tk","expiresAt":"2026-12-28T04:00:00Z","chatUrl":"https://chat.example.test/","wsUrl":"wss://chat.example.test/ws?a=1&token=cu"}"""), now)!!
        assertEquals("https://chat.example.test/api/phong", ChatPaths.join(t.chatUrl, ChatPaths.ROOMS))
        assertEquals("wss://chat.example.test/ws?a=1&token=tk", ChatPaths.ws(t.wsUrl, t.token))
        assertNull(ChatWire.ticket(J.parse("""{"token":"tk","chatUrl":"javascript:x"}"""), now))
        assertEquals("/api/phong/r%201/tin?truoc=m1", ChatPaths.messages("r 1", "m1"))
        assertEquals("/tep/f1/nho", ChatPaths.file("f1", true))
        assertEquals(mapOf("clientId" to "c", "text" to "hi", "replyTo" to "m1"), ChatWire.sendBody("c", "hi", "m1", null))
        assertEquals(mapOf("clientId" to "c", "fileId" to "f"), ChatWire.sendBody("c", "", null, "f"))
    }

    @Test fun luatThaoTac() {
        val mine = ChatMsg("m5", "me", "a", now - 1000)
        assertTrue(ChatRules.canRecall(mine, "me", now))
        assertFalse(ChatRules.canRecall(mine.copy(atMs = now - ChatRules.RECALL_MS - 1), "me", now))
        assertFalse(ChatRules.canRecall(mine.copy(senderId = "a"), "me", now))
        assertFalse(ChatRules.canRecall(mine.copy(state = MsgState.Sending), "me", now))
        // Một cảm xúc mỗi người; bấm lại thì bỏ.
        val (r1, e1) = ChatRules.toggleReaction(mapOf("👍" to listOf("me", "a")), "me", "❤️")
        assertEquals(mapOf("👍" to listOf("a"), "❤️" to listOf("me")), r1); assertEquals("❤️", e1)
        val (r2, e2) = ChatRules.toggleReaction(r1, "me", "❤️")
        assertEquals(mapOf("👍" to listOf("a")), r2); assertEquals("", e2)
        val rc = ChatRules.recalled(mine.copy(reactions = r1, pinned = true))
        assertTrue(rc.recalled); assertEquals("", rc.text); assertTrue(rc.reactions.isEmpty()); assertFalse(rc.pinned)
    }

    @Test fun chuaDocVaDaXem() {
        val msgs = listOf(ChatMsg("1", "a", "", 0), ChatMsg("2", "me", "", 1), ChatMsg("3", "a", "", 2), ChatMsg("4", "b", "", 3))
        assertEquals(2, ChatRules.unreadMarker(msgs, 2, "me"))
        assertEquals(0, ChatRules.unreadMarker(msgs, 3, "me"))
        assertEquals(0, ChatRules.unreadMarker(msgs, 9, "me"))
        assertNull(ChatRules.unreadMarker(msgs, 0, "me"))
        val seen = ChatRules.seen(msgs, mapOf("a" to "3", "b" to "1", "me" to "4"), "me")
        assertEquals(MsgState.Seen, seen[1].state); assertEquals(1, seen[1].seenBy)
        // Ghép trang: tin tạm cùng clientId được thay, tin lỗi chưa lên máy chủ được giữ.
        val tam = ChatMsg("tam-x", "me", "hi", 5, state = MsgState.Sending, clientId = "x", localPath = "/tmp/a")
        val loi = ChatMsg("tam-y", "me", "lỗi", 6, state = MsgState.Failed, clientId = "y")
        val got = listOf(ChatMsg("5", "me", "hi", 5, clientId = "x"))
        val merged = ChatRules.merge(msgs + tam + loi, got, older = false)
        assertEquals(listOf("5", "tam-y"), merged.map { it.id })
        val abs = ChatRules.absorbOwn(msgs + tam, got[0])
        assertEquals("5", abs.last().id); assertEquals("/tmp/a", abs.last().localPath)
        assertEquals(listOf("0", "1", "2"), ChatRules.merge(listOf(ChatMsg("2", "a", "", 0)), listOf(ChatMsg("1", "a", "", 0), ChatMsg("0", "a", "", 0)), older = true).map { it.id })
    }

    @Test fun soAoBoPhanCuaMinh() {
        // QA 28/12: CSKH Mẫu 1 bị ghi "Sale" trong danh sách thành viên.
        assertEquals("CSKH", DemoChat.make("me", "CSKH Mẫu 1", now, DemoChat.teamOf("cskh", "CSKH Mẫu 1")).me.team)
        assertEquals("CSKH", DemoChat.teamOf(null, "CSKH Mẫu 1")); assertEquals("Sale", DemoChat.teamOf("sale", "NV Mẫu 1"))
        assertEquals("Hệ thống", DemoChat.teamOf(null, "Chủ Mẫu"))
        assertEquals("Sale", DemoChat.make("me", "NV Mẫu", now).me.team)
    }

    @Test fun soAoDanhSachVaXemTruoc() {
        val d = DemoChat.make("me", "NV Mẫu", now)
        // Phòng ghim lên đầu, phòng tắt thông báo không cộng vào số chưa đọc.
        assertEquals("bot-sale", ChatRules.sort(d.rooms).first().id)
        assertEquals(1 + 3, ChatRules.unreadTotal(d.rooms))
        val name = { id: String -> d.people.firstOrNull { it.id == id }?.name ?: id }
        assertEquals(listOf("g-sale1", "g-cskh"), ChatRules.filter(d.rooms, ChatRules.Filter.Groups, "", "me", name).map { it.id })
        assertEquals(listOf("g-sale1", "g-cskh", "bot-sale").sorted(), ChatRules.filter(d.rooms, ChatRules.Filter.Unread, "", "me", name).map { it.id }.sorted())
        assertEquals(listOf("g-sale1"), ChatRules.filter(d.rooms, ChatRules.Filter.All, "ke hang", "me", name).map { it.id })
        assertEquals("Leader Mẫu", ChatRules.title(d.rooms.first { it.id == "d-lead" }, "me", name))
        val team = d.rooms.first { it.id == "g-sale1" }
        assertEquals("Leader Mẫu: Tốt lắm 👍", ChatText.preview(team.messages.last(), "me", false, name, true).replace("u-lead", "Leader Mẫu"))
        assertEquals("Tin nhắn đã thu hồi", ChatText.preview(team.messages.first { it.recalled }, "me", false, name, false))
        assertEquals("[Tệp] bang-gia-mau-thang-12.pdf", ChatText.preview(team.messages.first { it.file?.kind == FileKind.File }, "me", false, name, false))
        // Xem trước thẻ báo cáo nói số chính; ẩn số tiền thì chỉ ghi tên báo cáo.
        val bot = d.rooms.first { it.id == "bot-sale" }.messages.last()
        assertEquals("Doanh thu Sale 52,4 tr, tăng 6,1 tr so hôm qua", ChatText.preview(bot, "me", false, name, false))
        assertEquals("Sale hôm nay", ChatText.preview(bot, "me", true, name, false))
        // Vạch chưa đọc của phòng team đứng ở tin thứ 3 từ cuối (không tính tin của mình).
        assertEquals(team.messages.size - 3, ChatRules.unreadMarker(team.messages, team.unread, "me"))
        assertTrue(ChatRules.showSender(team.messages, 0, team, "me")); assertFalse(ChatRules.showSender(team.messages, 1, team, "me"))
        // Không có SĐT đầy đủ trong số ảo chat.
        val digits = Regex("0\\d{9}")
        d.rooms.flatMap { it.messages }.forEach { assertFalse(it.text, digits.containsMatchIn(it.text)) }
    }

    @Test fun theBaoCao() {
        val b = DemoChat.baoCaoMau()
        assertEquals(4, b.shownMuc.size); assertEquals("Doanh thu Sale", b.oDau!!.nhan); assertEquals(3, b.oPhu.size)
        assertEquals(listOf("can-kem", "nguoi", "pos"), b.tabs.map { it.id })
        assertEquals(listOf("Cần kèm", "Nhân viên", "POS"), b.tabs.map { it.nhanTab })
        assertEquals(listOf("4 tốt", "2 theo dõi", "2 cần kèm"), b.vienDem)
        assertEquals(listOf("Nhân viên", "Chốt", "Doanh thu"), b.tabs[1].cotBang); assertNull(b.tabs[2].cotBang)
        assertTrue(b.oPhu.last().xau)
        assertEquals(listOf(3), BaoCao.hangO(b.oPhu).map { it.size })
        assertEquals("▲ 6,1 tr", BaoCao.muiTen("+6,1 tr")); assertEquals("▼ 2", BaoCao.muiTen("−2")); assertEquals("0", BaoCao.muiTen("0"))
        assertEquals(8, BaoCao.soDongHien(11, false)); assertEquals(11, BaoCao.soDongHien(11, true)); assertEquals(10, BaoCao.soDongHien(10, false))
        assertEquals(0.64, BaoCaoKpi.phan(64.0), 1e-9); assertEquals(1.0, BaoCaoKpi.phan(150.0), 1e-9)
        // Mục kiểu lạ / dòng hỏng bị bỏ, thẻ vẫn đọc được.
        val lenient = BaoCao.from(J.parse("""{"tieuDe":"X","muc":[{"id":"a","kieu":"la"},{"id":"b","kieu":"dong","dong":[1,{"ten":"A","so":"1"}]},{"kieu":"o"}]}"""))!!
        assertEquals(listOf("b"), lenient.shownMuc.map { it.id }); assertEquals(1, lenient.shownMuc[0].dong!!.size)
        assertNull(BaoCao.from(J.parse("""{"muc":[]}""")))
        val l = BaoCaoLink.parse("app://sale-team?period=month&ngay=2026-12-27&pos=all&team=t%201")!!
        assertEquals("sale-team", l.host); assertEquals("", l.pos); assertEquals("t 1", l.q["team"]); assertEquals("So sánh team Sale", l.pageName)
        assertNull(BaoCaoLink.parse("khong-phai-link"))
        // Thẻ zbs từ máy chủ có baoCao.
        val z = ChatWire.card("zbs", J.parse("""{"senderTag":"Bot Sale","title":"T","rows":[{"label":"A","value":"1"}],"primaryTitle":"Mở","primaryAction":"app://sale",
            "baoCao":{"tieuDe":"Sale","muc":[{"id":"so","kieu":"o","o":[{"nhan":"N","so":"1"}]}]},"chuyenTu":{"ten":"Bot Sale"}}""")) as ChatCard.Zbs
        assertEquals("Sale", z.baoCao!!.tieuDe); assertEquals("Bot Sale", z.chuyenTu); assertEquals(1, z.rows.size)
    }

    @Test fun thoiGian() {
        assertEquals("Hôm nay", ChatTime.dayLabel(now - 3600_000, now))
        assertEquals("Hôm qua", ChatTime.dayLabel(now - 24 * 3600_000, now))
        assertEquals("20/12", ChatTime.dayLabel(now - 8 * 24 * 3600_000L, now))
        assertEquals("10:00", ChatTime.listLabel(now, now)); assertEquals("Hôm qua", ChatTime.listLabel(now - 24 * 3600_000, now))
        assertEquals("T6", ChatTime.listLabel(now - 3 * 24 * 3600_000L, now)) // 25/12/2026 là thứ Sáu
        assertEquals("T7", ChatTime.listLabel(now - 2 * 24 * 3600_000L, now))
        assertEquals("ĐL", ChatText.initials("Đức Lâm")); assertEquals("NM", ChatText.initials("NV Mẫu 1"))
        assertEquals("NV", ChatText.initials("123"))
        assertEquals("1,5 MB", ChatText.size(1_572_864)); assertEquals("180 KB", ChatText.size(184_320))
    }

    @Test fun baoCaoLinkMoTrangDungKyVaPos() {
        val today = "2026-12-28"
        fun d(den: String, title: String = "") = BaoCaoLink.parse(den)!!.dich(title, today)
        // C5: ngày của thẻ là ngày đó; month là từ ngày 1 tới ngày của thẻ; hôm nay giữ mốc nhanh.
        assertEquals(Period.Custom("2026-12-27", "2026-12-27"), BaoCaoLink.parse("app://sale?ngay=2026-12-27")!!.period(today))
        assertEquals(Period.Custom("2026-12-01", "2026-12-27"), BaoCaoLink.parse("app://sale?period=month&ngay=2026-12-27")!!.period(today))
        assertEquals(Period.Month, BaoCaoLink.parse("app://sale?period=month&ngay=2026-12-28")!!.period(today))
        assertEquals(Period.Today, BaoCaoLink.parse("app://sale?ngay=2026-12-28")!!.period(today))
        assertEquals(Period.Week, BaoCaoLink.parse("app://sale?period=7d")!!.period(today))
        assertEquals(Period.Today, BaoCaoLink.parse("app://sale?ngay=sai")!!.period(today))
        assertEquals(BaoCaoDich.Bo("cskh", Period.Custom("2026-12-27", "2026-12-27"), "mgt-apex"), d("app://cskh?ngay=2026-12-27&pos=mgt-apex"))
        assertEquals(BaoCaoDich.Bo("van-don", Period.Yesterday, ""), d("app://ops?period=yesterday&pos=all"))
        assertEquals(BaoCaoDich.Bo("mkt", Period.Today, "", team = "mt1", product = "gentadox"), d("app://mkt?team=mt1&sp=gentadox"))
        assertEquals(BaoCaoDich.Marketer("mk9", "MKT Mẫu 2", Period.Today, ""), d("app://mkt?marketer=mk9", "MKT Mẫu 2: 12 đơn"))
        assertEquals(BaoCaoDich.Marketer("mk9", "MKT Mẫu 2", Period.Today, ""), d("app://nhan-vien?dept=mkt&id=mk9", "MKT Mẫu 2"))
        assertEquals(BaoCaoDich.BangNhanVien("cskh", "wt_1", "Team Mẫu", Period.Today, ""), d("app://sale-team?dept=cskh&team=wt_1", "Team Mẫu: 30 đơn"))
        assertEquals(BaoCaoDich.BangNhanVien("sale", null, "Bảng nhân viên", Period.Today, ""), d("app://sale-team"))
        assertEquals(BaoCaoDich.NhanVien("s1", "NV Mẫu 1 SALE", "sale", "sale", Period.Today, "bio-nano"), d("app://nhan-vien?id=s1&dept=sale&pos=bio-nano", "NV Mẫu 1 SALE: 3 đơn"))
        assertEquals("all", (d("app://nhan-vien?id=s1&dept=khac") as BaoCaoDich.NhanVien).team)
        val don = (d("app://don?group=di-hoan&ngay=2026-12-20&pos=megaroot&team=cskh&dem=chot-don-cu", "Hoàn") as BaoCaoDich.Don).q
        assertEquals("2026-12-20", don.start); assertEquals("2026-12-20", don.end); assertEquals(listOf("megaroot"), don.posIds)
        assertEquals("Đơn hoàn", don.title); assertEquals("cskh", don.team); assertEquals("chot-don-cu", don.dem); assertEquals("created", don.basis)
        assertEquals("Đơn đi lạ", (d("app://don?group=khac&team=mkt", "Đơn đi lạ") as BaoCaoDich.Don).q.title)
        assertEquals("all", (d("app://don?team=mkt") as BaoCaoDich.Don).q.team)
        assertEquals(BaoCaoDich.Viec, d("app://viec"))
        assertEquals("VTP", (d("app://hang?ma=VTP&pos=megaroot") as BaoCaoDich.Hang).q.carrier)
        assertEquals("megaroot", (d("app://hang?ma=VTP&pos=megaroot") as BaoCaoDich.Hang).q.pos)
        assertEquals(BaoCaoDich.Bo("van-don", Period.Today, ""), d("app://hang"))
        // sp rỗng = "Chưa ghi sản phẩm": vẫn lọc (như iPhone q["sp"] != nil).
        assertEquals("", (d("app://mkt?sp=") as BaoCaoDich.Bo).product)
        assertEquals(BaoCaoDich.TongQuan(Period.Today, "thuy-san"), d("app://tong-quan?pos=thuy-san"))
        assertEquals(BaoCaoDich.TongQuan(Period.Today, ""), d("app://la-lam"))
    }
}
