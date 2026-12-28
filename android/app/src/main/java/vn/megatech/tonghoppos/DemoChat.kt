package vn.megatech.tonghoppos

import org.json.JSONObject

/**
 * Số ảo Tin nhắn (Đợt 3): phòng và tin ảo, tên "Mẫu", số không thật. Tệp thuần.
 * Bản số ảo không gọi máy chủ chat: kho chat dựng thẳng từ đây (như DemoChat.make của iPhone).
 */
object DemoChat {
    /** Máy chủ web tổng ảo không trả gì cho đường chat (vé chat không phát trong bản thử). */
    fun respond(role: String, p: String, q: Map<String, String>, method: String, body: JSONObject?): DemoData.Reply? = null

    data class Data(val me: ChatPerson, val people: List<ChatPerson>, val rooms: List<ChatRoomM>)

    /** Ảnh mẫu: mã tệp → (rộng, cao, chữ) để giao diện tự vẽ, không tải gì. */
    val IMAGES = mapOf(
        "demo-file-ngang" to Triple(1200, 600, "ẢNH NGANG MẪU"),
        "demo-file-doc" to Triple(720, 1040, "ẢNH DỌC MẪU"),
        "demo-file-bao-cao" to Triple(1080, 2400, "BÁO CÁO NGÀY · SỐ ẢO"),
    )

    private const val MIN = 60_000L

    fun baoCaoMau(): BaoCao = BaoCao.from(J.parse("""
        {"v":1,"loai":"sale-ngay","ngay":"2026-12-28","tieuDe":"Sale hôm nay","phu":"Hôm nay so hôm qua · mọi POS",
         "muc":[
          {"id":"so","kieu":"o","ten":"Số chính","o":[
            {"nhan":"Doanh thu Sale","so":"52,4 tr","lech":"+6,1 tr","tt":"tot","den":"app://sale?period=today&pos=all",
             "kpi":{"dat":64,"can":82,"t":"Đạt 64% KPI tháng"}},
            {"nhan":"Đơn chốt Sale","so":"18","lech":"+3","tt":"tot","den":"app://sale?period=today"},
            {"nhan":"Tỷ lệ chốt","so":"40,9%","phu":"18 đơn chốt ÷ 44 số chia","tt":"theo-doi"},
            {"nhan":"Đơn huỷ","so":"2","lech":"+1","tt":"xau","ly":"Tăng so hôm qua"}]},
          {"id":"can-kem","kieu":"chu-y","ten":"Cần kèm","dong":[
            {"t":"NV Mẫu 3 chưa chốt đơn nào từ 9 giờ","den":"app://nhan-vien?id=emp-demo-3"},
            {"t":"Team Sale Mẫu 2 tỷ lệ chốt 28%, dưới mức 35%"}]},
          {"id":"nguoi","kieu":"dong","ten":"Theo nhân viên","cot":["Nhân viên","Chốt","Doanh thu"],"dong":[
            {"ten":"NV Mẫu 1","ngan":"NV Mẫu 1","tt":"tot","c":[{"t":"8"},{"t":"23,1 tr","sac":"tot"}],"den":"app://sale?period=today"},
            {"ten":"NV Mẫu 2","ngan":"NV Mẫu 2","tt":"tot","c":[{"t":"6"},{"t":"17,8 tr"}]},
            {"ten":"NV Mẫu 3","ngan":"NV Mẫu 3","tt":"xau","c":[{"t":"0"},{"t":"0 tr","sac":"xau"}]},
            {"ten":"NV Mẫu 4","ngan":"NV Mẫu 4","tt":"theo-doi","c":[{"t":"4"},{"t":"11,5 tr"}]}]},
          {"id":"pos","kieu":"dong","ten":"Theo POS","dong":[
            {"ten":"POS Mẫu A","so":"31,2 tr","phu":"11 đơn chốt","lech":"+4,0 tr"},
            {"ten":"POS Mẫu B","so":"21,2 tr","phu":"7 đơn chốt","lech":"+2,1 tr"}]}],
         "ghiChu":"Số ảo để thử thẻ báo cáo. Doanh thu Sale chỉ tính người có hậu tố SALE.",
         "nut":[{"ten":"Mở trang Sale","den":"app://sale?period=today"}]}
    """.trimIndent()))!!

    /** Bộ phận ghi cạnh tên mình trong danh sách thành viên, theo phạm vi của tài khoản số ảo. */
    fun teamOf(boPhan: String?, name: String): String = when (boPhan) {
        "sale" -> "Sale"; "cskh" -> "CSKH"; "mkt" -> "MKT"
        else -> when { name.contains("CSKH") -> "CSKH"; name.contains("MKT") -> "MKT"; name.contains("Sale") || name.contains("Leader") -> "Sale"; else -> "Hệ thống" }
    }
    /** meTeam: bộ phận của tài khoản số ảo (CSKH Mẫu 1 là CSKH, không ghi "Sale"). */
    fun make(meId: String, meName: String, now: Long, meTeam: String = "Sale"): Data {
        val me = ChatPerson(meId, meName.ifEmpty { "Bạn" }, meTeam.ifEmpty { "Sale" })
        val people = listOf(
            ChatPerson("u-nv1", "NV Mẫu 1", "Team Sale Mẫu 1", "Sale", online = true),
            ChatPerson("u-nv2", "NV Mẫu 2", "Team Sale Mẫu 1", "Sale", online = false, lastSeenAt = null),
            ChatPerson("u-lead", "Leader Mẫu", "Team Sale Mẫu 1", "Leader Sale", online = true),
            ChatPerson("u-cskh", "CSKH Mẫu 1", "CSKH", "CSKH"),
        )
        fun m(id: String, from: String, minsAgo: Long, text: String = "", file: ChatFile? = null, card: ChatCard? = null,
              reactions: Map<String, List<String>> = emptyMap(), recalled: Boolean = false, replyTo: String? = null, state: MsgState = MsgState.Sent, seenBy: Int = 0) =
            ChatMsg(id, from, text, now - minsAgo * MIN, replyTo, file, card, reactions, recalled, state = state, seenBy = seenBy,
                senderName = people.firstOrNull { it.id == from }?.name, isSystem = from in ChatText.SYSTEM_IDS)

        val bc = baoCaoMau()
        val botSale = ChatRoomM(
            "bot-sale", ChatKind.Bot, "Bot Sale", listOf(meId, "bot"), bot = "sale", loaded = true, unread = 1, pinnedRoom = true,
            messages = listOf(
                m("b-001", "bot", 60 * 24, card = ChatCard.Zbs("Bot Sale", "Sale hôm qua", "", emptyList(), "Mở trang Sale", "app://sale?period=yesterday",
                    baoCao = bc.copy(tieuDe = "Sale hôm qua", ngay = "2026-12-27"))),
                m("b-002", "bot", 12, card = ChatCard.Zbs("Bot Sale", bc.tieuDe, "", emptyList(), "Mở trang Sale", "app://sale?period=today", baoCao = bc)),
            ),
        )
        val heThong = ChatRoomM(
            "he-thong", ChatKind.Bot, "Hệ thống", listOf(meId, "he-thong"), loaded = true,
            messages = listOf(
                m("h-001", "he-thong", 60 * 30, "Báo cáo ngày 27/12 (số ảo).", file = ChatFile("demo-file-bao-cao", "bao-cao-27-12.jpg", 812_000, "image/jpeg", 1080, 2400)),
                m("h-002", "he-thong", 60 * 2, card = ChatCard.Zbs("gửi nhắc việc", "Nhắc việc: gọi lại 3 khách hẹn", "Khách hẹn gọi lại trong hôm nay (số ảo).",
                    listOf(ZbsRow("Khách hẹn", "3"), ZbsRow("Quá hạn", "1", alert = true)), "Xem danh sách", "app://don?period=today")),
            ),
        )
        val team = ChatRoomM(
            "g-sale1", ChatKind.Group, "Team Sale Mẫu 1", listOf(meId, "u-nv1", "u-nv2", "u-lead"), adminIds = listOf("u-lead"), teamRoom = true, loaded = true,
            memberNames = mapOf("u-nv1" to "NV Mẫu 1", "u-nv2" to "NV Mẫu 2", "u-lead" to "Leader Mẫu", meId to me.name),
            unread = 3,
            messages = listOf(
                m("t-001", "u-lead", 60 * 26, "Chào cả team, hôm nay mình tập trung gọi lại khách cũ nhé."),
                m("t-002", meId, 60 * 26 - 3, "Dạ em nhận ạ.", state = MsgState.Seen, seenBy = 3),
                m("t-003", "u-nv1", 60 * 3, "Ảnh kệ hàng mới ở POS Mẫu A", file = ChatFile("demo-file-ngang", "ke-hang.jpg", 245_000, "image/jpeg", 1200, 600),
                    reactions = mapOf("👍" to listOf("u-lead", meId), "❤️" to listOf("u-nv2"))),
                m("t-004", "u-nv2", 60 * 2, recalled = true),
                m("t-005", "u-nv2", 60 * 2 - 1, "Bảng giá mẫu tháng 12", file = ChatFile("demo-tep-bang-gia", "bang-gia-mau-thang-12.pdf", 184_320, "application/pdf")),
                m("t-006", "u-lead", 25, "Đơn này khách hỏi lại phí ship, ai trực thì trả lời giúp anh.",
                    card = ChatCard.Don("ord-demo-1", "100234", "pos-mau-a", "POS Mẫu A", "Chờ xác nhận")),
                m("t-007", "u-nv1", 8, "Em gọi rồi anh, khách đồng ý giữ đơn.", replyTo = "t-006"),
                m("t-008", "u-lead", 5, "Tốt lắm 👍"),
            ),
        )
        val direct = ChatRoomM(
            "d-lead", ChatKind.Direct, "Leader Mẫu", listOf(meId, "u-lead"), loaded = true, peerOnline = true,
            memberNames = mapOf("u-lead" to "Leader Mẫu", meId to me.name),
            messages = listOf(
                m("l-001", "u-lead", 60 * 5, "Chiều nay em qua phòng họp một chút nhé. Tài liệu ở https://megatech.test/tai-lieu-mau"),
                m("l-002", "u-lead", 60 * 5 - 1, file = ChatFile("demo-thoai-1", "thoai-12s.m4a", 48_000, "audio/mp4")),
                m("l-003", meId, 60 * 4, "Dạ vâng anh.", state = MsgState.Seen, seenBy = 1),
            ),
        )
        val cskh = ChatRoomM(
            "g-cskh", ChatKind.Group, "CSKH Mẫu", listOf(meId, "u-cskh", "u-nv1"), muted = true, loaded = true, unread = 2,
            memberNames = mapOf("u-cskh" to "CSKH Mẫu 1", "u-nv1" to "NV Mẫu 1", meId to me.name),
            messages = listOf(
                m("c-001", "u-cskh", 60 * 50, "Khách này cần tư vấn thêm về cách dùng.",
                    card = ChatCard.Khach("ref-demo-1", "pos-mau-a", "POS Mẫu A", "Khách Mẫu 1", "090•••111", "2 đơn đã nhận")),
                m("c-002", "u-cskh", 60 * 49, "Ai rảnh nhận giúp mình với."),
            ),
        )
        return Data(me, people, listOf(botSale, heThong, team, direct, cskh))
    }
}
