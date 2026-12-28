package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test

class ChatMoreTest {
    private val now = 1_800_000_000_000L
    private val people = listOf(ChatPerson("u2", "Đức Mẫu", "Team Sale Mẫu 1", "Sale"), ChatPerson("u1", "An Mẫu", "CSKH", null), ChatPerson("u3", "Bình Mẫu", "Kho", "Thủ kho"))
    private val group = ChatRoomM("g1", ChatKind.Group, "Nhóm Mẫu", listOf("me", "u1"), adminIds = listOf("me"))

    @Test fun nhom() {
        assertFalse(ChatGroups.canCreate("  ", listOf("a", "b"))); assertFalse(ChatGroups.canCreate("Nhóm", listOf("a"))); assertTrue(ChatGroups.canCreate("Nhóm", listOf("a", "b")))
        assertEquals(listOf("u1", "u3", "u2"), ChatGroups.filter(people, "").map { it.id })
        assertEquals(listOf("u2"), ChatGroups.filter(people, "duc").map { it.id })
        assertEquals(listOf("u3"), ChatGroups.filter(people, "thu kho").map { it.id })
        assertEquals(listOf("u2", "u3"), ChatGroups.addable(people, group).map { it.id })
        assertTrue(ChatGroups.canRemove(group, "me", "u1")); assertFalse(ChatGroups.canRemove(group, "me", "me")); assertFalse(ChatGroups.canRemove(group, "u1", "me"))
        assertFalse(ChatGroups.canRemove(group.copy(kind = ChatKind.Direct), "me", "u1"))
        val more = ChatGroups.withAdded(group, listOf("u1", "u3"), people)
        assertEquals(listOf("me", "u1", "u3"), more.memberIds); assertEquals("Bình Mẫu", more.memberNames["u3"])
        assertEquals(listOf("me", "u3"), ChatGroups.withRemoved(more, "u1").memberIds)
        assertEquals(mapOf("name" to "Nhóm", "uids" to listOf("u1", "u2")), ChatMorePaths.groupBody(" Nhóm ", listOf("u1", "u2")))
        assertEquals("/api/phong/g%201/thanh-vien/u1", ChatMorePaths.member("g 1", "u1"))
    }

    @Test fun chuyenTiep() {
        val bot = ChatRoomM("b", ChatKind.Bot, "Bot Sale", emptyList())
        val old = group.copy(id = "g2", name = "Cũ", messages = listOf(ChatMsg("x", "u1", "a", now - 9000)))
        val pinned = ChatRoomM("d", ChatKind.Direct, "An Mẫu", listOf("me", "u1"), pinnedRoom = true)
        val fresh = group.copy(messages = listOf(ChatMsg("y", "u1", "b", now)))
        assertEquals(listOf("d", "g1", "g2"), ChatForward.targets(listOf(bot, old, pinned, fresh), "") { it.name }.map { it.id })
        assertEquals(listOf("g2"), ChatForward.targets(listOf(bot, old, pinned, fresh), "cu") { it.name }.map { it.id })
        val m = ChatMsg("m1", "u1", "Chào", now)
        assertTrue(ChatForward.can(m)); assertFalse(ChatForward.can(m.copy(state = MsgState.Sending))); assertFalse(ChatForward.can(m.copy(recalled = true)))
        // Tệp đã lên máy chủ thì gửi lại fileId; tệp chưa gửi (tam-) thì không.
        val f = ChatFile("f9", "a.pdf", 10, "application/pdf")
        assertEquals("f9", ChatForward.body("c1", m.copy(file = f))["fileId"])
        assertNull(ChatForward.body("c1", m.copy(file = f.copy(fileId = "tam-1")))["fileId"])
        val don = ChatForward.body("c1", m.copy(text = "", card = ChatCard.Don("pos:1", "1", "pos", null, "Mới")))
        assertEquals("don", don["kind"]); assertEquals("1", (don["payload"] as Map<*, *>)["orderId"]); assertNull(don["text"])
        // Thẻ báo cáo: chép giữ mục đã chọn, ghi chuyển từ.
        val bc = DemoChat.baoCaoMau()
        val z = ChatCard.Zbs("Bot Sale", "Sale hôm nay", "", emptyList(), "Mở", "app://sale", baoCao = bc)
        val c = ChatForward.copyReport(z, listOf("so"))
        assertEquals(listOf("so"), c.baoCao!!.muc.map { it.id }); assertEquals("Bot Sale", c.chuyenTu)
        assertEquals(bc.muc.size, ChatForward.copyReport(z, null).baoCao!!.muc.size)
        assertEquals(mapOf("msgId" to "m1", "clientId" to "c", "muc" to listOf("so")), ChatMorePaths.forwardReportBody("m1", "c", listOf("so"), ""))
        assertEquals("Hi", ChatMorePaths.forwardReportBody("m1", "c", null, "Hi")["text"])
    }

    @Test fun tinThoai() {
        assertEquals(1, ChatVoice.seconds(300)); assertEquals(12, ChatVoice.seconds(12_900))
        assertEquals("tin-nhan-thoai-12s.m4a", ChatVoice.fileName(12)); assertEquals("tin-nhan-thoai-1s.m4a", ChatVoice.fileName(0))
        // Tên tệp đọc lại được số giây, nhận là tin thoại.
        assertEquals(12, ChatText.voiceSeconds(ChatVoice.fileName(12)))
        assertEquals(FileKind.Voice, ChatText.fileKind(ChatVoice.fileName(12), ChatVoice.MIME))
        assertEquals(0.15f, ChatVoice.level(0), 0f); assertEquals(1f, ChatVoice.level(32767), 0f)
    }

    @Test fun chanVaBaoCao() {
        val now = 1_766_900_000_000L
        val d = DemoChat.make("me", "NV Mẫu", now)
        val direct = d.rooms.first { it.id == "d-lead" }; val team = d.rooms.first { it.id == "g-sale1" }; val bot = d.rooms.first { it.id == "bot-sale" }
        assertEquals("u-lead", ChatChan.nguoiKia(direct, "me")); assertNull(ChatChan.nguoiKia(team, "me"))
        assertEquals("/api/chan/u-lead", ChatChan.path("u-lead"))
        assertEquals(setOf("a", "b"), ChatChan.danhSach(J.parse("""{"blocked":["a","b",3]}""")))
        // Báo cả phòng: tin cuối của người khác.
        assertEquals("t-008", ChatChan.tinBaoCao(team, "me", null)); assertEquals("t-002", ChatChan.tinBaoCao(team, "me", "t-002"))
        assertEquals("l-002", ChatChan.tinBaoCao(direct, "me", null))
        assertFalse(ChatChan.baoCaoDuoc(team.messages.first { it.id == "t-002" }, "me"))
        assertFalse(ChatChan.baoCaoDuoc(team.messages.first { it.recalled }, "me"))
        assertTrue(ChatChan.baoCaoDuoc(team.messages.first { it.id == "t-008" }, "me"))
        assertFalse(ChatChan.phongBaoCaoDuoc(bot)); assertTrue(ChatChan.phongBaoCaoDuoc(team))
        assertEquals(mapOf("msgId" to "t-008", "reason" to "Khác"), ChatChan.reportBody("t-008", "Khác"))
        assertEquals(5, ChatChan.LY_DO.size)
    }

    @Test fun khoAnhFileLink() {
        val now = 1_766_900_000_000L
        val d = DemoChat.make("me", "NV Mẫu", now)
        val team = ChatKho.collect(d.rooms.first { it.id == "g-sale1" }.messages)
        assertEquals(listOf("t-003"), team.images.map { it.id }); assertEquals(listOf("t-005"), team.files.map { it.id })
        val direct = ChatKho.collect(d.rooms.first { it.id == "d-lead" }.messages)
        assertEquals(listOf("l-002"), direct.files.map { it.id }); assertEquals("THOẠI", ChatKho.duoi(direct.files[0].file!!))
        assertEquals(listOf("megatech.test"), direct.links.map { it.host }); assertEquals("https://megatech.test/tai-lieu-mau", direct.links[0].url)
        assertEquals(listOf("Ảnh (0)", "File (1)", "Link (1)"), ChatKho.tab(direct)); assertEquals(2, direct.total)
        val m = listOf(ChatMsg("1", "a", "xem https://www.vi-du.test/a?b=1, và http://x.test.", 1), ChatMsg("2", "a", "https://thu-hoi.test", 2, recalled = true))
        val k = ChatKho.collect(m)
        assertEquals(listOf("https://www.vi-du.test/a?b=1", "http://x.test"), k.links.map { it.url }); assertEquals("vi-du.test", k.links[0].host)
        assertEquals("PDF", ChatKho.duoi(ChatFile("f", "bang.pdf", 1, "application/pdf"))); assertEquals("FILE", ChatKho.duoi(ChatFile("f", "khong-duoi", 1, "x")))
    }

    @Test fun hinhNenTheoPhong() {
        assertEquals(6, ChatNen.entries.size)
        assertEquals(ChatNen.NgocMegatech, ChatNen.cua(emptyMap(), "r1"))
        var m = ChatNen.dat(emptyMap(), "r1", ChatNen.CatAm)
        m = ChatNen.dat(m, "r2", ChatNen.MayTim)
        val back = ChatNen.decode(ChatNen.encode(m))
        assertEquals(ChatNen.CatAm, ChatNen.cua(back, "r1"))
        assertEquals(ChatNen.MayTim, ChatNen.cua(back, "r2"))
        assertFalse("r1" in ChatNen.dat(back, "r1", ChatNen.MAC_DINH))
        assertEquals(emptyMap<String, String>(), ChatNen.decode("x=khongco\n=bad\nrac"))
        assertEquals(0xFF0D1216, ChatNen.NgocMegatech.mau(true))
    }

    @Test fun nhanDanVaBinhChon() {
        val raw = ChatRich.sticker("👍", "Đã nhận, chuẩn rồi!")
        assertEquals("[STICKER] 👍 | Đã nhận, chuẩn rồi!", raw)
        assertEquals(ChatRich.Sticker("👍", "Đã nhận, chuẩn rồi!"), ChatRich.parse(raw))
        assertNull(ChatRich.parse("[STICKER]  "))
        assertNull(ChatRich.parse("chào cả nhóm"))
        val p = ChatRich.poll("p1", "Họp mấy giờ?", listOf("9h", " ", "10h | sáng"))
        assertEquals("[BÌNH CHỌN:p1] Họp mấy giờ? | 9h || 10h / sáng", p)
        assertEquals(ChatRich.Poll("p1", "Họp mấy giờ?", listOf("9h", "10h / sáng")), ChatRich.parse(p))
        assertNull(ChatRich.parse("[BÌNH CHỌN:p2] Chỉ một | a"))
        assertEquals("[Bình chọn] Họp mấy giờ?", ChatRich.preview(ChatRich.parse(p)!!))
        assertFalse(ChatRich.taoDuoc("Hỏi", listOf("a", "")))
        assertTrue(ChatRich.taoDuoc("Hỏi", listOf("a", "b")))
        var v = ChatRich.bau(emptyMap(), 0, "me")
        v = ChatRich.bau(v, 1, "u2")
        assertEquals(2, ChatRich.tong(v)); assertEquals(0.5f, ChatRich.tiLe(v, 0), 0.001f)
        v = ChatRich.bau(v, 0, "me")
        assertEquals(1, ChatRich.tong(v)); assertEquals(0f, ChatRich.tiLe(v, 0), 0.001f)
        assertEquals("ab", "ab❤️".dropLastGrapheme())
        assertEquals("", "".dropLastGrapheme())
    }

    @Test fun songAmVaGiuDeNoi() {
        assertEquals(22, ChatVoice.BARS.size)
        assertFalse(ChatVoice.vachDaPhat(0, 0f))
        assertTrue(ChatVoice.vachDaPhat(10, 0.5f))
        assertFalse(ChatVoice.vachDaPhat(11, 0.5f))
        assertTrue(ChatVoice.vachDaPhat(21, 1f))
        assertEquals(10, ChatVoice.conLai(10, null))
        assertEquals(5, ChatVoice.conLai(10, 0.5f))
        assertEquals(0, ChatVoice.conLai(10, 1.2f))
        assertFalse(ChatVoice.laGiu(150)); assertTrue(ChatVoice.laGiu(400))
        assertTrue(ChatVoice.keoHuy(-90f)); assertFalse(ChatVoice.keoHuy(-20f)); assertFalse(ChatVoice.keoHuy(120f))
    }
}
