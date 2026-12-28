package vn.megatech.tonghoppos

import java.text.Normalizer

// Tin nhắn phần 2 (iPhone ChatModels.swift forward/createGroup/addMembers, ChatExtras.swift NewGroupView/ForwardSheet,
// ChatVoiceEngine): chuyển tiếp tin và thẻ báo cáo, tạo nhóm, thành viên nhóm, tin thoại. Tệp thuần: bài kiểm JVM chạy được.

object ChatMorePaths {
    const val GROUP = "/api/phong/nhom"
    fun members(roomId: String) = "/api/phong/${Q.value(roomId)}/thanh-vien"
    fun member(roomId: String, uid: String) = "/api/phong/${Q.value(roomId)}/thanh-vien/${Q.value(uid)}"
    fun forwardReport(roomId: String) = "/api/phong/${Q.value(roomId)}/chuyen-tiep"
    fun groupBody(name: String, uids: List<String>): Map<String, Any?> = mapOf("name" to name.trim(), "uids" to uids)
    fun membersBody(uids: List<String>): Map<String, Any?> = mapOf("uids" to uids)
    /** Thẻ báo cáo: máy chủ chép lại từ tin gốc, chỉ các mục đã chọn (muc null = cả thẻ), lời nhắn gửi ngay sau. */
    fun forwardReportBody(msgId: String, clientId: String, muc: List<String>?, text: String): Map<String, Any?> = buildMap {
        put("msgId", msgId); put("clientId", clientId)
        if (muc != null) put("muc", muc)
        if (text.isNotEmpty()) put("text", text)
    }
}

/** Gấp chữ để tìm: bỏ dấu, chữ thường, đ → d. */
object ChatFold {
    fun fold(s: String): String = Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").replace('đ', 'd').replace('Đ', 'D').lowercase()
}

object ChatGroups {
    /** Tên không rỗng và ít nhất 2 người khác (nhóm 3 người trở lên), như NewGroupView của iPhone. */
    fun canCreate(name: String, picked: Collection<String>) = name.isNotBlank() && picked.size >= 2
    fun isAdmin(r: ChatRoomM, me: String) = me in r.adminIds
    /** Trưởng nhóm mời được người khác ra, không tự mời mình. */
    fun canRemove(r: ChatRoomM, me: String, id: String) = r.kind == ChatKind.Group && isAdmin(r, me) && id != me
    /** Người thêm được: chưa ở trong nhóm. */
    fun addable(people: List<ChatPerson>, r: ChatRoomM) = people.filter { it.id !in r.memberIds }
    /** Danh bạ xếp theo tên, lọc không dấu theo tên, team, chức danh. */
    fun filter(list: List<ChatPerson>, q: String): List<ChatPerson> {
        val k = ChatFold.fold(q.trim())
        val s = list.sortedBy { it.name }
        return if (k.isEmpty()) s else s.filter { ChatFold.fold(it.name + " " + it.team + " " + (it.title ?: "")).contains(k) }
    }
    fun withAdded(r: ChatRoomM, ids: List<String>, people: List<ChatPerson>) =
        r.copy(memberIds = r.memberIds + ids.filter { it !in r.memberIds }, memberNames = r.memberNames + ids.mapNotNull { id -> people.firstOrNull { it.id == id }?.let { id to it.name } })
    fun withRemoved(r: ChatRoomM, id: String) = r.copy(memberIds = r.memberIds - id, adminIds = r.adminIds - id)
}

object ChatForward {
    /** Chỉ chuyển tiếp tin đã tới máy chủ, chưa thu hồi. */
    fun can(m: ChatMsg) = !m.recalled && (m.state == MsgState.Sent || m.state == MsgState.Seen)
    /** Phòng nhận: không phòng bot, ghim lên đầu rồi mới nhất, lọc không dấu theo tên. */
    fun targets(rooms: List<ChatRoomM>, q: String, title: (ChatRoomM) -> String): List<ChatRoomM> {
        val k = ChatFold.fold(q.trim())
        return rooms.filter { it.kind != ChatKind.Bot }
            .sortedWith(compareByDescending<ChatRoomM> { it.pinnedRoom }.thenByDescending { it.lastAt })
            .filter { k.isEmpty() || ChatFold.fold(title(it)).contains(k) }
    }
    fun isReport(m: ChatMsg) = m.card is ChatCard.Zbs
    /** Bản số ảo: chép thẻ, giữ mục đã chọn, ghi "chuyển từ". */
    fun copyReport(z: ChatCard.Zbs, muc: List<String>?): ChatCard.Zbs {
        val bc = z.baoCao?.let { b -> if (muc == null) b else b.copy(muc = b.muc.filter { it.id in muc }) }
        return z.copy(baoCao = bc, chuyenTu = z.chuyenTu ?: z.senderTag)
    }
    /** Kind + payload của thẻ khách / đơn khi gửi lại như tin thường (thẻ báo cáo đi đường chuyen-tiep). */
    fun cardWire(c: ChatCard?): Pair<String, Map<String, Any?>>? = when (c) {
        is ChatCard.Khach -> "khach" to mapOf("ref" to c.ref, "posId" to c.posId, "posName" to c.posName, "name" to c.name, "maskedPhone" to c.maskedPhone, "summary" to c.summary)
        is ChatCard.Don -> "don" to mapOf("id" to c.id, "orderId" to c.orderId, "posId" to c.posId, "posName" to c.posName, "statusName" to c.statusName)
        else -> null
    }
    /** Thân gửi tin chuyển tiếp: chữ, tệp có sẵn trên máy chủ (fileId), thẻ khách / đơn. */
    fun body(clientId: String, m: ChatMsg): Map<String, Any?> = buildMap {
        putAll(ChatWire.sendBody(clientId, m.text, null, m.file?.fileId?.takeIf { !it.startsWith("tam-") }))
        cardWire(m.card)?.let { (k, p) -> put("kind", k); put("payload", p) }
    }
    fun failText(n: Int) = "Chưa chuyển được $n tin. Kiểm tra mạng rồi thử lại."
}

/** Tin thoại như ChatVoiceEngine của iPhone: AAC trong MP4 (.m4a), 16 kHz, một kênh; tên tệp mang số giây. */
object ChatVoice {
    const val MIME = "audio/mp4"
    const val SAMPLE_RATE = 16_000
    const val CHANNELS = 1
    const val BIT_RATE = 32_000
    /** Tối thiểu 1 giây (iPhone max(1, giây)). iPhone không đặt giới hạn trên. */
    fun seconds(elapsedMs: Long) = (elapsedMs / 1000).toInt().coerceAtLeast(1)
    fun fileName(sec: Int) = "tin-nhan-thoai-${sec.coerceAtLeast(1)}s.m4a"
    /** Sóng âm: biên độ MediaRecorder (0…32767) thành 0,15…1. */
    fun level(amp: Int): Float = (amp / 12000f).coerceIn(0.15f, 1f)
}
