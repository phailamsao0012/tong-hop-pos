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

    /** Sóng âm trong bong bóng, cùng 22 vạch như iPhone zaloVoiceBubble. */
    val BARS = listOf(0.32f, 0.55f, 0.78f, 0.45f, 0.92f, 0.64f, 0.38f, 0.85f, 0.96f, 0.58f, 0.42f, 0.76f, 0.88f, 0.52f, 0.36f, 0.72f, 0.90f, 0.62f, 0.48f, 0.70f, 0.44f, 0.30f)
    /** Vạch thứ idx đã phát qua chưa (tô màu thương hiệu). */
    fun vachDaPhat(idx: Int, progress: Float) = (idx + 1).toFloat() / BARS.size <= progress
    /** Giây còn lại khi đang phát (iPhone làm tròn), không phát thì tổng giây. */
    fun conLai(total: Int, progress: Float?) = if (progress == null) total else Math.round(total * (1f - progress.coerceIn(0f, 1f))).coerceAtLeast(0)
    /** Giữ nút micro: nhả sau ít nhất GIU_TOI_THIEU_MS thì gửi luôn; chạm nhanh thì thu rảnh tay. */
    const val GIU_TOI_THIEU_MS = 400L
    fun laGiu(nhanMs: Long) = nhanMs >= GIU_TOI_THIEU_MS
    /** Kéo ngón tay lên quá HUY_KEO_DP khi đang giữ thì huỷ. */
    const val HUY_KEO_DP = 80f
    fun keoHuy(doiYdp: Float) = -doiYdp >= HUY_KEO_DP
}

// ---------- Chặn và báo cáo vi phạm (iPhone ChatStore.block/unblock/report, ReportSheet) ----------

object ChatChan {
    /** POST /api/chan/<uid> chặn, DELETE bỏ chặn; cả hai trả { blocked: [...] }. */
    fun path(uid: String) = "${ChatPaths.BLOCKED}/${Q.value(uid)}"
    const val REPORT = "/api/bao-cao"
    val LY_DO = listOf("Quấy rối, xúc phạm", "Nội dung đồi truỵ, bạo lực", "Lừa đảo, spam", "Lộ thông tin khách hàng", "Khác")
    fun danhSach(j: J): Set<String> = j["blocked"].list.mapNotNull { it.str }.toSet()
    /** Người kia của phòng 1-1 (phòng nhóm, bot thì null). */
    fun nguoiKia(r: ChatRoomM, me: String): String? = if (r.kind == ChatKind.Direct) r.memberIds.firstOrNull { it != me && it !in ChatText.SYSTEM_IDS } else null
    /** Báo cáo cả phòng: nhắm vào tin cuối của người khác (như iPhone). Không có thì không gửi được. */
    fun tinBaoCao(r: ChatRoomM, me: String, msgId: String?): String? = msgId ?: r.messages.lastOrNull { it.senderId != me && !it.isSystem }?.id
    fun reportBody(msgId: String, reason: String): Map<String, Any?> = mapOf("msgId" to msgId, "reason" to reason)
    /** Báo cáo được tin của người khác, không phải tin hệ thống, không phải tin đã thu hồi. */
    fun baoCaoDuoc(m: ChatMsg, me: String) = m.senderId != me && !m.isSystem && m.senderId !in ChatText.SYSTEM_IDS && !m.recalled && m.state == MsgState.Sent
    /** Phòng báo cáo được: không phải phòng bot (tin tự động). */
    fun phongBaoCaoDuoc(r: ChatRoomM) = r.kind != ChatKind.Bot
    const val GHI_CHU = "Quản trị viên hệ thống sẽ rà soát báo cáo này. Người bị báo cáo không biết danh tính người gửi."
    const val DA_CHAN = "Đã chặn. Người này không thể gửi tin cho bạn."
    fun ketQua(ok: Boolean) = if (ok) "Đã gửi báo cáo. Cảm ơn bạn." else "Chưa gửi được, thử lại sau."
}

// ---------- Kho "Ảnh, file, link" của phòng (iPhone ChatMediaHelper, ChatMediaVaultView) ----------

data class ChatLink(val id: String, val url: String, val host: String, val msg: ChatMsg)

data class ChatKhoTom(val images: List<ChatMsg>, val files: List<ChatMsg>, val links: List<ChatLink>) {
    val total get() = images.size + files.size + links.size
}

object ChatKho {
    private val URL = Regex("""https?://[^\s<>"']+""", RegexOption.IGNORE_CASE)
    /** Mới nhất trước; bỏ tin đã thu hồi. Thoại xếp chung với tệp. Link http/https trong chữ tin. */
    fun collect(messages: List<ChatMsg>): ChatKhoTom {
        val vis = messages.filter { !it.recalled }.asReversed()
        val links = vis.flatMap { m ->
            URL.findAll(m.text).map { it.value.trimEnd('.', ',', ')', ';', ':', '!', '?') }.distinct().map { u -> ChatLink("${m.id}-$u", u, host(u), m) }.toList()
        }
        return ChatKhoTom(vis.filter { it.file?.kind == FileKind.Image }, vis.filter { it.file?.kind == FileKind.File || it.file?.kind == FileKind.Voice }, links)
    }
    fun host(u: String): String = u.substringAfter("://").substringBefore('/').substringBefore('?').substringBefore(':').removePrefix("www.").ifEmpty { "Liên kết" }
    /** Nhãn đuôi tệp trên ô màu: thoại "THOẠI", không đuôi "FILE", tối đa 4 ký tự. */
    fun duoi(f: ChatFile): String = if (f.kind == FileKind.Voice) "THOẠI" else f.name.substringAfterLast('.', "").uppercase().take(4).ifEmpty { "FILE" }
    fun tab(t: ChatKhoTom) = listOf("Ảnh (${t.images.size})", "File (${t.files.size})", "Link (${t.links.size})")
}

/** Hình nền phòng chat, như iPhone ChatWallpaper: lưu riêng từng phòng trên máy (khoá thp_chat_wallpapers_v1). */
enum class ChatNen(val id: String, val ten: String, val sang: Long, val toi: Long) {
    NgocMegatech("defaultMint", "Ngọc MEGATECH", 0xFFEDF4EA, 0xFF0D1216),
    SuongLam("skyMist", "Sương lam Zalo", 0xFFE2E8F0, 0xFF0C121A),
    CatAm("warmSand", "Cát ấm dịu mắt", 0xFFECE8DF, 0xFF15130E),
    RungTruc("forestGlow", "Rừng trúc sớm", 0xFFD7EBE0, 0xFF091913),
    MayTim("lavenderFog", "Mây tím nhạt", 0xFFE7E4F0, 0xFF120F1A),
    XamToiGian("pureSlate", "Xám tối giản", 0xFFE5E7EB, 0xFF101214);

    fun mau(toiMau: Boolean) = if (toiMau) toi else sang

    companion object {
        const val KEY = "thp_chat_wallpapers_v1"
        val MAC_DINH = NgocMegatech
        fun tuId(id: String?) = entries.firstOrNull { it.id == id } ?: MAC_DINH
        fun cua(map: Map<String, String>, roomId: String) = tuId(map[roomId])

        /** Chuỗi lưu: "phòng=id" mỗi dòng. Id phòng có dấu = hay xuống dòng thì bỏ. */
        fun encode(map: Map<String, String>) = map.entries.filter { (k, v) -> k.isNotBlank() && '=' !in k && '\n' !in k && entries.any { it.id == v } }
            .sortedBy { it.key }.joinToString("\n") { "${it.key}=${it.value}" }

        fun decode(raw: String?): Map<String, String> = raw.orEmpty().lines().mapNotNull { l ->
            val i = l.indexOf('='); if (i <= 0) null else l.substring(0, i) to l.substring(i + 1)
        }.filter { (_, v) -> entries.any { it.id == v } }.toMap()

        /** Chọn nền mặc định thì xoá khỏi bảng cho gọn. */
        fun dat(map: Map<String, String>, roomId: String, nen: ChatNen) = if (nen == MAC_DINH) map - roomId else map + (roomId to nen.id)
    }
}

/** Thẻ chữ giàu nội dung như iPhone ChatRichCard: nhãn dán "[STICKER] 👍 | nhãn", bình chọn "[BÌNH CHỌN:id] câu | a || b". */
sealed interface ChatRich {
    data class Sticker(val emoji: String, val nhan: String) : ChatRich
    data class Poll(val id: String, val cauHoi: String, val luaChon: List<String>) : ChatRich
    /** Nhắc hẹn nhóm "[NHẮC HẸN] tiêu đề | lúc | ghi chú" (ChatRichCard.reminder của iPhone). */
    data class NhacHen(val tieuDe: String, val luc: String, val ghiChu: String) : ChatRich
    /** Danh thiếp "[DANH THIẾP] id | tên | chức danh | team". */
    data class DanhThiep(val id: String, val ten: String, val chuc: String, val team: String) : ChatRich
    /** Báo cáo nhanh POS "[BÁO CÁO POS] tiêu đề | doanh thu | đơn | lệch". */
    data class BaoCaoPos(val tieuDe: String, val doanhThu: String, val don: String, val lech: String) : ChatRich

    companion object {
        private const val ST = "[STICKER]"
        private const val BC = "[BÌNH CHỌN:"
        private const val NH = "[NHẮC HẸN]"
        private const val DT = "[DANH THIẾP]"
        private const val BP = "[BÁO CÁO POS]"
        /** Nhãn dán nhanh, cùng bộ với iPhone. */
        val NHAN_DAN = listOf("👍" to "Đã nhận, chuẩn rồi!", "🔥" to "Chốt đơn rực rỡ!", "⏳" to "Đang kiểm tra ngay", "❤️" to "Cảm ơn đồng đội!",
            "⚡" to "Xử lý gấp giúp nhé", "🎉" to "Vượt KPI xuất sắc!", "✅" to "Đồng ý phương án", "📞" to "Vào họp ngay nhé")
        val EMOJI = listOf("😀", "😂", "😍", "🥰", "😎", "🤔", "😅", "😭", "😡", "👍", "👏", "🙏", "💪", "🔥", "🎉", "❤️", "✅", "❌", "⏰", "📦", "🚚", "💰", "📈", "📞")
        const val TOI_DA_LUA_CHON = 6

        fun sticker(emoji: String, nhan: String) = "$ST $emoji | $nhan"
        fun poll(id: String, cauHoi: String, luaChon: List<String>) = "$BC$id] ${cauHoi.replace("|", "/").trim()} | " +
            luaChon.map { it.replace("|", "/").trim() }.filter { it.isNotEmpty() }.joinToString(" || ")

        private fun sach(v: String) = v.replace("|", "/").trim()
        fun nhacHen(tieuDe: String, luc: String, ghiChu: String) = "$NH ${sach(tieuDe)} | ${sach(luc)} | ${sach(ghiChu)}"
        fun danhThiep(p: ChatPerson) = "$DT ${p.id} | ${sach(p.name)} | ${sach(p.title ?: "Nhân sự")} | ${sach(p.team)}"
        fun posSnap(tieuDe: String, doanhThu: String, don: String, lech: String) = "$BP ${sach(tieuDe)} | ${sach(doanhThu)} | ${sach(don)} | ${sach(lech)}"
        private fun phan(s: String, tien: String, toi: Int) = s.removePrefix(tien).trim().split("|", limit = toi).map { it.trim() }

        fun parse(raw: String): ChatRich? {
            val s = raw.trim()
            if (s.startsWith(NH)) {
                val p = phan(s, NH, 3)
                if (p.isEmpty() || p[0].isEmpty()) return null
                return NhacHen(p[0], p.getOrNull(1)?.ifEmpty { null } ?: "Hôm nay", p.getOrNull(2).orEmpty())
            }
            if (s.startsWith(DT)) {
                val p = phan(s, DT, 4)
                if (p.size < 2) return null
                return DanhThiep(p[0], p[1], p.getOrNull(2)?.ifEmpty { null } ?: "Nhân sự", p.getOrNull(3).orEmpty())
            }
            if (s.startsWith(BP)) {
                val p = phan(s, BP, 4)
                if (p.size < 3) return null
                return BaoCaoPos(p[0], p[1], p[2], p.getOrNull(3).orEmpty())
            }
            if (s.startsWith(ST)) {
                val parts = s.removePrefix(ST).trim().split("|", limit = 2).map { it.trim() }
                val e = parts.firstOrNull().orEmpty()
                return if (e.isEmpty()) null else Sticker(e, parts.getOrNull(1).orEmpty())
            }
            if (s.startsWith(BC)) {
                val close = s.indexOf(']'); if (close < 0) return null
                val id = s.substring(BC.length, close)
                val parts = s.substring(close + 1).trim().split("|", limit = 2).map { it.trim() }
                if (parts.size != 2) return null
                val opts = parts[1].split("||").map { it.trim() }.filter { it.isNotEmpty() }
                return if (opts.size < 2) null else Poll(id, parts[0], opts)
            }
            return null
        }

        fun preview(r: ChatRich) = when (r) {
            is Sticker -> "[Nhãn dán] ${r.emoji} ${r.nhan}".trim()
            is Poll -> "[Bình chọn] ${r.cauHoi}"
            is NhacHen -> "[Nhắc hẹn] ${r.tieuDe}"
            is DanhThiep -> "[Danh thiếp] ${r.ten}"
            is BaoCaoPos -> "[Báo cáo] ${r.tieuDe}: ${r.doanhThu}"
        }

        /** Tạo bình chọn được khi có câu hỏi và ít nhất 2 phương án khác rỗng. */
        fun taoDuoc(cauHoi: String, luaChon: List<String>) = cauHoi.isNotBlank() && luaChon.count { it.isNotBlank() } >= 2

        /** Bấm phương án: bật/tắt lượt của mình (như iPhone, chọn được nhiều phương án). */
        fun bau(votes: Map<Int, Set<String>>, idx: Int, me: String): Map<Int, Set<String>> {
            val v = votes[idx].orEmpty()
            return votes + (idx to (if (me in v) v - me else v + me))
        }
        fun tong(votes: Map<Int, Set<String>>) = votes.values.sumOf { it.size }
        fun tiLe(votes: Map<Int, Set<String>>, idx: Int): Float { val t = tong(votes); return if (t == 0) 0f else votes[idx].orEmpty().size.toFloat() / t }
    }
}

/** Xoá một ký tự nhìn thấy (emoji nhiều mã như ❤️ xoá một lần), cho nút xoá trong khay emoji. */
fun String.dropLastGrapheme(): String {
    if (isEmpty()) return this
    val bi = java.text.BreakIterator.getCharacterInstance()
    bi.setText(this)
    bi.last()
    val start = bi.previous()
    return if (start == java.text.BreakIterator.DONE) "" else substring(0, start)
}
