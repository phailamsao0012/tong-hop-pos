package vn.megatech.tonghoppos

import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId

// Tin nhắn nội bộ (Đợt 3), phần thuần: kiểu dữ liệu, đọc JSON máy chủ chat, luật thu hồi / cảm xúc / chưa đọc.
// Theo iPhone Chat/ChatLive.swift (Wire), ChatModels.swift, BaoCaoCard.swift. Không import android để chạy bài kiểm JVM.

enum class ChatKind { Direct, Group, Bot }
enum class MsgState { Sending, Sent, Seen, Failed }
enum class FileKind { Image, File, Voice }

data class ChatPerson(val id: String, val name: String, val team: String = "", val title: String? = null, val online: Boolean? = null, val lastSeenAt: String? = null) {
    val initials: String get() = ChatText.initials(name)
}

data class ChatFile(val fileId: String, val name: String, val size: Long, val mime: String, val width: Int? = null, val height: Int? = null) {
    val kind: FileKind get() = ChatText.fileKind(name, mime)
}

/** Thẻ Khách / Đơn / thông báo (zbs) gửi qua máy chủ chat. Thẻ khách không bao giờ mang SĐT đầy đủ. */
sealed interface ChatCard {
    data class Khach(val ref: String, val posId: String, val posName: String?, val name: String, val maskedPhone: String, val summary: String?) : ChatCard
    data class Don(val id: String?, val orderId: String, val posId: String, val posName: String?, val statusName: String?) : ChatCard
    data class Zbs(
        val senderTag: String, val title: String, val intro: String, val rows: List<ZbsRow>, val primaryTitle: String, val primaryAction: String,
        val secondaryTitle: String? = null, val secondaryAction: String? = null, val baoCao: BaoCao? = null, val chuyenTu: String? = null,
    ) : ChatCard
}
data class ZbsRow(val label: String, val value: String, val alert: Boolean = false)

data class ChatMsg(
    val id: String, val senderId: String, val text: String, val atMs: Long,
    val replyTo: String? = null, val file: ChatFile? = null, val card: ChatCard? = null,
    val reactions: Map<String, List<String>> = emptyMap(), val recalled: Boolean = false, val pinned: Boolean = false,
    val state: MsgState = MsgState.Sent, val seenBy: Int = 0, val clientId: String? = null, val senderName: String? = null,
    /** Tệp trên máy đang chờ gửi (đường dẫn trong bộ nhớ đệm). */
    val localPath: String? = null, val isSystem: Boolean = false,
)

data class ChatRoomM(
    val id: String, val kind: ChatKind, val name: String, val memberIds: List<String>,
    val adminIds: List<String> = emptyList(), val memberNames: Map<String, String> = emptyMap(),
    val messages: List<ChatMsg> = emptyList(), val unread: Int = 0, val muted: Boolean = false, val pinnedRoom: Boolean = false,
    val readUpTo: Map<String, String> = emptyMap(), val pinnedIds: Set<String> = emptySet(), val bot: String? = null, val teamRoom: Boolean = false,
    val typing: List<String> = emptyList(), val loaded: Boolean = false, val more: Boolean = false, val peerOnline: Boolean? = null,
) {
    val lastAt: Long get() = messages.lastOrNull()?.atMs ?: 0L
    val canType: Boolean get() = kind != ChatKind.Bot
}

data class ChatTicket(val token: String, val expiresAtMs: Long, val chatUrl: String, val wsUrl: String)

/** Đường gọi máy chủ chat (REST Bearer vé). */
object ChatPaths {
    const val TICKET = "/api/chat/ve"
    const val ME = "/api/toi"
    const val RULES = "/api/noi-quy"
    const val PEOPLE = "/api/danh-ba"
    const val ROOMS = "/api/phong"
    const val BLOCKED = "/api/chan"
    const val UPLOAD = "/api/tep"
    fun messages(roomId: String, before: String? = null) = "/api/phong/${Q.value(roomId)}/tin" + (before?.let { "?truoc=${Q.value(it)}" } ?: "")
    fun send(roomId: String) = "/api/phong/${Q.value(roomId)}/tin"
    fun room(roomId: String) = "/api/phong/${Q.value(roomId)}"
    fun reaction(msgId: String) = "/api/tin/${Q.value(msgId)}/cam-xuc"
    fun recall(msgId: String) = "/api/tin/${Q.value(msgId)}/thu-hoi"
    fun pin(msgId: String) = "/api/tin/${Q.value(msgId)}/ghim"
    fun file(fileId: String, small: Boolean) = "/tep/${Q.value(fileId)}" + if (small) "/nho" else ""
    fun direct() = "/api/phong/rieng"
    /** Nối đường tương đối vào chatUrl (chatUrl có thể có hoặc không có "/" cuối). */
    fun join(base: String, path: String) = base.trimEnd('/') + path
    /** WebSocket: thêm token vào wsUrl (bỏ token cũ nếu có). */
    fun ws(wsUrl: String, token: String): String {
        val (head, query) = wsUrl.split('?', limit = 2).let { it[0] to it.getOrNull(1) }
        val keep = query?.split('&')?.filter { it.isNotEmpty() && !it.startsWith("token=") }.orEmpty()
        return head + "?" + (keep + "token=${Q.value(token)}").joinToString("&")
    }
}

object ChatTime {
    val VN: ZoneId = ZoneId.of("Asia/Ho_Chi_Minh")
    fun parse(s: String?): Long? {
        if (s.isNullOrBlank()) return null
        return runCatching { OffsetDateTime.parse(s).toInstant().toEpochMilli() }.getOrNull() ?: runCatching { Instant.parse(s).toEpochMilli() }.getOrNull()
    }
    fun hm(ms: Long): String = Instant.ofEpochMilli(ms).atZone(VN).let { "%02d:%02d".format(it.hour, it.minute) }
    fun day(ms: Long): LocalDate = Instant.ofEpochMilli(ms).atZone(VN).toLocalDate()
    /** Nhãn ngày giữa các tin: Hôm nay / Hôm qua / Thứ… dd/MM. */
    fun dayLabel(ms: Long, now: Long): String {
        val d = day(ms); val t = day(now)
        return when {
            d == t -> "Hôm nay"
            d == t.minusDays(1) -> "Hôm qua"
            d.year == t.year -> "%02d/%02d".format(d.dayOfMonth, d.monthValue)
            else -> "%02d/%02d/%d".format(d.dayOfMonth, d.monthValue, d.year)
        }
    }
    /** Giờ ở danh sách phòng: hôm nay ghi giờ, trong 7 ngày ghi thứ, xa hơn ghi ngày. */
    fun listLabel(ms: Long, now: Long): String {
        if (ms <= 0) return ""
        val d = day(ms); val t = day(now)
        return when {
            d == t -> hm(ms)
            d == t.minusDays(1) -> "Hôm qua"
            d.isAfter(t.minusDays(7)) -> when (d.dayOfWeek.value) { 7 -> "CN"; else -> "T${d.dayOfWeek.value + 1}" }
            else -> "%02d/%02d".format(d.dayOfMonth, d.monthValue)
        }
    }
}

object ChatText {
    val SYSTEM_IDS = setOf("he-thong", "he_thong", "system", "bot", "u_he_thong")
    fun initials(name: String): String {
        val base = name.substringBefore("(")
        val parts = base.split(' ').map { w -> w.filter { it.isLetter() } }.filter { it.isNotEmpty() }
        if (parts.size >= 2) return (parts[parts.size - 2].take(1) + parts.last().take(1)).uppercase()
        val fb = name.filter { it.isLetter() }.take(2)
        return (parts.firstOrNull()?.take(2) ?: fb.ifEmpty { "NV" }).uppercase()
    }
    fun fileKind(name: String, mime: String): FileKind {
        val low = name.lowercase()
        return when {
            mime.startsWith("image/") -> FileKind.Image
            mime.startsWith("audio/") || listOf(".m4a", ".aac", ".wav", ".caf").any { low.endsWith(it) } -> FileKind.Voice
            else -> FileKind.File
        }
    }
    fun size(b: Long): String = when {
        b < 1024 -> "$b B"
        b < 1024 * 1024 -> "${(b + 512) / 1024} KB"
        else -> String.format(java.util.Locale.US, "%.1f MB", b / 1_048_576.0).replace('.', ',')
    }
    /** Giây của tin thoại lấy từ tên tệp kiểu "thoai-12s.m4a"; không có thì null. */
    fun voiceSeconds(name: String): Int? = Regex("(\\d{1,3})s\\.[a-z0-9]+$").find(name.lowercase())?.groupValues?.get(1)?.toIntOrNull()
    fun mmss(sec: Int) = "%d:%02d".format(sec / 60, sec % 60)

    /** Dòng xem trước ở danh sách phòng. */
    fun preview(m: ChatMsg?, meId: String, hideMoney: Boolean, nameOf: (String) -> String, group: Boolean): String {
        if (m == null) return "Chưa có tin nhắn"
        val who = when { m.senderId == meId -> "Bạn: "; group && !m.isSystem && m.senderId !in SYSTEM_IDS -> nameOf(m.senderId) + ": "; else -> "" }
        val body = when {
            m.recalled -> "Tin nhắn đã thu hồi"
            m.card != null -> cardPreview(m.card, hideMoney)
            m.file?.kind == FileKind.Image -> "[Hình ảnh]" + if (m.text.isNotBlank()) " ${m.text}" else ""
            m.file?.kind == FileKind.Voice -> "[Tin nhắn thoại]"
            m.file != null -> "[Tệp] ${m.file.name}"
            else -> ChatRich.parse(m.text)?.let { ChatRich.preview(it) } ?: m.text
        }
        return who + body.replace('\n', ' ')
    }
    fun cardPreview(c: ChatCard, hideMoney: Boolean): String = when (c) {
        is ChatCard.Khach -> "[Khách] ${c.name} · ${c.maskedPhone}"
        is ChatCard.Don -> "[Đơn] #${c.orderId}" + (c.statusName?.let { " · $it" } ?: "")
        is ChatCard.Zbs -> c.baoCao?.xemTruoc(hideMoney) ?: c.title
    }
}

/** Đọc JSON máy chủ chat (Wire của iPhone). Trường hỏng thì bỏ riêng trường đó. */
object ChatWire {
    fun ticket(j: J, now: Long): ChatTicket? {
        val token = j["token"].str ?: return null
        val chat = j["chatUrl"].str?.takeIf { it.startsWith("https://") || it.startsWith("http://") } ?: return null
        return ChatTicket(token, ChatTime.parse(j["expiresAt"].str) ?: (now + 3_600_000), chat, j["wsUrl"].str ?: "")
    }

    fun person(j: J): ChatPerson? {
        val uid = j["uid"].str ?: return null
        return ChatPerson(uid, j["name"].s, j["team"].str ?: "", j["title"].str, j["online"].v as? Boolean, j["lastSeenAt"].str)
    }

    fun file(j: J): ChatFile? {
        val id = j["fileId"].str ?: return null
        return ChatFile(id, j["name"].str ?: "tệp", j["size"].dn?.toLong() ?: 0, j["mime"].str ?: "application/octet-stream", j["width"].dn?.toInt(), j["height"].dn?.toInt())
    }

    fun card(kind: String?, p: J): ChatCard? {
        if (p.v == null) return null
        return when (kind) {
            "khach" -> {
                val ref = p["ref"].str; val pos = p["posId"].str; val name = p["name"].str; val phone = p["maskedPhone"].str
                if (ref == null || pos == null || name == null || phone == null) null
                else ChatCard.Khach(ref, pos, p["posName"].str, name, Mask.phone(phone), p["summary"].str)
            }
            "don" -> {
                val oid = p["orderId"].sn; val pos = p["posId"].str
                if (oid == null || pos == null) null else ChatCard.Don(p["id"].sn, oid, pos, p["posName"].str, p["statusName"].str)
            }
            "zbs" -> {
                val tag = p["senderTag"].str; val title = p["title"].str; val pt = p["primaryTitle"].str; val pa = p["primaryAction"].str
                val rowsJ = p["rows"]
                if (tag == null || title == null || pt == null || pa == null || rowsJ.v == null) null
                else ChatCard.Zbs(
                    tag, title, p["intro"].str ?: "",
                    rowsJ.list.mapNotNull { r -> val l = r["label"].str; val v = r["value"].sn; if (l == null || v == null) null else ZbsRow(l, v, r["alert"].b) },
                    pt, pa, p["secondaryTitle"].str, p["secondaryAction"].str,
                    BaoCao.from(p["baoCao"])?.takeIf { it.shownMuc.isNotEmpty() }, p["chuyenTu"]["ten"].str,
                )
            }
            else -> null
        }
    }

    fun message(j: J, pinned: Set<String> = emptySet()): ChatMsg? {
        val id = j["id"].sn ?: return null
        val from = j["from"]
        val recalled = j["recalled"].b
        val reactions = (j["reactions"].v as? org.json.JSONObject)?.let { o ->
            o.keys().asSequence().associateWith { k -> J(o.opt(k)).list.mapNotNull { it.str } }.filterValues { it.isNotEmpty() }
        } ?: emptyMap()
        return ChatMsg(
            id = id, senderId = from["uid"].str ?: "", text = j["text"].str ?: "", atMs = ChatTime.parse(j["at"].str) ?: 0L,
            replyTo = j["replyTo"]["id"].sn, file = if (recalled) null else file(j["file"]),
            card = if (recalled) null else card(j["kind"].str, j["payload"]),
            reactions = reactions, recalled = recalled, pinned = id in pinned, clientId = j["clientId"].str, senderName = from["name"].str,
            isSystem = from["uid"].str in ChatText.SYSTEM_IDS,
        )
    }

    fun room(j: J): ChatRoomM? {
        val id = j["id"].sn ?: return null
        val kind = j["kind"].s
        val members = j["members"].list
        val bot = j["bot"].str?.takeIf { it.isNotEmpty() }
        val system = kind in setOf("he-thong", "he_thong", "system", "bot") ||
            (kind == "rieng" && members.any { it["uid"].str in ChatText.SYSTEM_IDS || it["name"].str == "Hệ thống" }) || bot != null
        val pins = j["pinnedMessages"].list.mapNotNull { it["id"].sn }.toSet()
        val name = j["name"].s
        val reportBot = bot != null && bot != "he-thong" && name.isNotEmpty()
        val readUpTo = (j["readUpTo"].v as? org.json.JSONObject)?.let { o -> o.keys().asSequence().associateWith { o.optString(it) } } ?: emptyMap()
        return ChatRoomM(
            id = id,
            kind = if (system) ChatKind.Bot else if (kind == "rieng") ChatKind.Direct else ChatKind.Group,
            name = if (system) (if (reportBot) name else "Hệ thống") else name,
            memberIds = members.mapNotNull { it["uid"].str },
            adminIds = members.filter { it["role"].str == "truong" }.mapNotNull { it["uid"].str },
            memberNames = members.mapNotNull { m -> m["uid"].str?.let { it to m["name"].s } }.toMap(),
            messages = listOfNotNull(message(j["lastMessage"], pins)),
            unread = j["unread"].i, muted = j["muted"].b, pinnedRoom = j["pinned"].b, readUpTo = readUpTo, pinnedIds = pins,
            bot = bot, teamRoom = kind == "team", peerOnline = (j["peerOnline"].v ?: j["online"].v) as? Boolean,
        )
    }

    /** Thân gửi tin (POST /api/phong/<id>/tin). */
    fun sendBody(clientId: String, text: String, replyTo: String?, fileId: String?): Map<String, Any?> = buildMap {
        put("clientId", clientId)
        if (text.isNotEmpty()) put("text", text)
        if (replyTo != null) put("replyTo", replyTo)
        if (fileId != null) put("fileId", fileId)
    }
}

/** Luật thao tác tin (giống ChatStore iPhone). */
object ChatRules {
    /** Bản 26 F8: đúng 6 cảm xúc máy chủ nhận. */
    val REACTIONS = listOf("❤️", "👍", "😂", "😮", "😢", "😡")
    const val RECALL_MS = 24L * 3600 * 1000

    fun canRecall(m: ChatMsg, meId: String, now: Long) = m.senderId == meId && !m.recalled && m.state != MsgState.Sending && m.state != MsgState.Failed && now - m.atMs < RECALL_MS

    /** Bật / tắt một cảm xúc của mình; trả lại bảng mới và cảm xúc gửi máy chủ ("" = bỏ). */
    fun toggleReaction(r: Map<String, List<String>>, meId: String, emoji: String): Pair<Map<String, List<String>>, String> {
        val out = r.toMutableMap()
        val who = (out[emoji] ?: emptyList()).toMutableList()
        val mine = meId !in who
        // Máy chủ giữ một cảm xúc mỗi người: thả cái mới thì bỏ cái cũ.
        if (mine) { out.keys.toList().forEach { k -> out[k] = out[k]!!.filter { it != meId } }; who.removeAll { it == meId }; who.add(meId) } else who.remove(meId)
        out[emoji] = who
        return out.filterValues { it.isNotEmpty() } to (if (mine) emoji else "")
    }

    fun recalled(m: ChatMsg) = m.copy(recalled = true, text = "", file = null, card = null, reactions = emptyMap(), pinned = false)

    /** Vị trí tin đầu tiên chưa đọc (để vẽ vạch "Tin chưa đọc"), tính lúc mở phòng; tin của mình không tính. */
    fun unreadMarker(messages: List<ChatMsg>, unread: Int, meId: String): Int? {
        if (unread <= 0) return null
        var left = unread
        for (i in messages.indices.reversed()) {
            if (messages[i].senderId == meId) continue
            left--
            if (left == 0) return i
        }
        return messages.indexOfFirst { it.senderId != meId }.takeIf { it >= 0 }
    }

    /** Tin của mình đã có bao nhiêu người xem (readUpTo: uid → mã tin cuối đã xem; mã tin tăng dần). */
    fun seen(messages: List<ChatMsg>, readUpTo: Map<String, String>, meId: String): List<ChatMsg> {
        val others = readUpTo.filterKeys { it != meId }.values
        return messages.map { m ->
            if (m.senderId != meId || m.state == MsgState.Sending || m.state == MsgState.Failed) m
            else { val n = others.count { it >= m.id }; m.copy(seenBy = n, state = if (n > 0) MsgState.Seen else MsgState.Sent) }
        }
    }

    /** Ghép trang tin vừa tải với tin đang có: giữ tin đang gửi / gửi lỗi chưa có trên máy chủ. */
    fun merge(current: List<ChatMsg>, got: List<ChatMsg>, older: Boolean): List<ChatMsg> {
        fun onServer(m: ChatMsg) = got.any { g -> g.id == m.id || (!m.clientId.isNullOrEmpty() && g.clientId == m.clientId) }
        val sorted = got.sortedBy { it.id }
        return if (older) sorted + current.filter { !onServer(it) }
        else sorted + current.filter { (it.state == MsgState.Sending || it.state == MsgState.Failed) && !onServer(it) }
    }

    /** Tin máy chủ trả cho tin mình gửi: thay tin tạm cùng clientId, chưa có thì thêm. */
    fun absorbOwn(current: List<ChatMsg>, w: ChatMsg): List<ChatMsg> {
        val j = if (!w.clientId.isNullOrEmpty()) current.indexOfFirst { it.clientId == w.clientId } else -1
        return when {
            j >= 0 -> current.toMutableList().also { it[j] = w.copy(localPath = current[j].localPath) }
            current.any { it.id == w.id } -> current
            else -> current + w
        }
    }

    /** Thứ tự danh sách phòng: phòng ghim trước, rồi tin mới nhất. */
    fun sort(rooms: List<ChatRoomM>): List<ChatRoomM> = rooms.sortedWith(compareByDescending<ChatRoomM> { it.pinnedRoom }.thenByDescending { it.lastAt })

    fun unreadTotal(rooms: List<ChatRoomM>) = rooms.filter { !it.muted }.sumOf { it.unread }

    enum class Filter(val label: String) { All("Tất cả"), Unread("Chưa đọc"), Groups("Nhóm"), Reports("Báo cáo") }
    fun filter(rooms: List<ChatRoomM>, f: Filter, q: String, meId: String, nameOf: (String) -> String): List<ChatRoomM> {
        val k = SearchFold.fold(q)
        return sort(rooms).filter { r ->
            when (f) {
                Filter.All -> true
                Filter.Unread -> r.unread > 0
                Filter.Groups -> r.kind == ChatKind.Group
                Filter.Reports -> r.kind == ChatKind.Bot
            } && (k.isEmpty() || SearchFold.fold(title(r, meId, nameOf)).contains(k) ||
                r.messages.any { !it.recalled && SearchFold.fold(it.text).contains(k) })
        }
    }

    /** Tên phòng: phòng riêng lấy tên người kia. */
    fun title(r: ChatRoomM, meId: String, nameOf: (String) -> String): String =
        if (r.kind == ChatKind.Direct) r.memberIds.firstOrNull { it != meId }?.let { r.memberNames[it]?.takeIf { n -> n.isNotEmpty() } ?: nameOf(it) } ?: r.name else r.name

    /** Có hiện tên người gửi trên bong bóng: phòng nhóm, tin người khác, khác người với tin trước hoặc cách trên 5 phút. */
    fun showSender(list: List<ChatMsg>, i: Int, room: ChatRoomM, meId: String): Boolean {
        val m = list[i]
        if (room.kind == ChatKind.Direct || m.senderId == meId) return false
        val p = list.getOrNull(i - 1) ?: return true
        return p.senderId != m.senderId || m.atMs - p.atMs > 5 * 60_000 || ChatTime.day(p.atMs) != ChatTime.day(m.atMs)
    }
    fun newDay(list: List<ChatMsg>, i: Int): Boolean = i == 0 || ChatTime.day(list[i - 1].atMs) != ChatTime.day(list[i].atMs)
}

// ---------- Thẻ báo cáo (BaoCaoCard.swift, khuôn lib/chat/the-bao-cao.ts): app chỉ đọc, không tính lại số ----------

data class BaoCaoKpi(val dat: Double?, val can: Double?, val cham: Boolean?, val t: String?) {
    companion object { fun phan(v: Double?) = ((v ?: 0.0) / 100).coerceIn(0.0, 1.0) }
}
data class BaoCaoCell(val t: String, val sac: String?, val nen: Boolean?)
data class BaoCaoO(
    val nhan: String, val so: String, val lech: String?, val sac: String?, val phu: String?, val doFlag: Boolean?, val den: String?,
    val phan: String?, val tt: String?, val ly: String?, val kpi: BaoCaoKpi?,
) { val xau: Boolean get() = tt == "xau" || (tt == null && doFlag == true) }
data class BaoCaoDong(
    val ten: String?, val t: String?, val so: String?, val phu: String?, val lech: String?, val sac: String?, val chip: String?, val chipXau: Boolean,
    val den: String?, val tt: String?, val nhom: String?, val c: List<BaoCaoCell>?, val ngan: String?,
) {
    val title: String get() = ten ?: t ?: ""
    val tenCot: String get() = ngan?.takeIf { it.isNotEmpty() } ?: title
}
data class BaoCaoMuc(val id: String, val kieu: String, val ten: String, val o: List<BaoCaoO>?, val dong: List<BaoCaoDong>?, val hien: Int?, val ghiChu: String?, val cot: List<String>?, val tab: String?) {
    val known: Boolean get() = when (kieu) { "o" -> !o.isNullOrEmpty(); "dong", "chu-y" -> !dong.isNullOrEmpty(); else -> false }
    val nhanTab: String get() = if (kieu == "chu-y") ten else tab?.takeIf { it.isNotEmpty() } ?: when (id) {
        "pos" -> "POS"; "team" -> "Team"; "nguoi" -> "Nhân viên"; "san-pham" -> "Sản phẩm"; "du-an" -> "Dự án"; "hang" -> "Hãng"; "hang-thang" -> "Hãng tháng"; else -> ten
    }
    /** Bảng theo cột khi mục có `cot` (từ 2 cột) và ít nhất một dòng có `c`. */
    val cotBang: List<String>? get() = if (kieu == "dong" && (cot?.size ?: 0) > 1 && dong.orEmpty().any { it.c != null }) cot else null
}
data class BaoCaoNut(val ten: String, val den: String)

data class BaoCao(val loai: String, val ngay: String?, val tieuDe: String, val phu: String?, val muc: List<BaoCaoMuc>, val ghiChu: String?, val nut: List<BaoCaoNut>) {
    val shownMuc: List<BaoCaoMuc> get() = muc.filter { it.known }
    val oDau: BaoCaoO? get() = shownMuc.firstOrNull { it.kieu == "o" }?.o?.firstOrNull()
    val oPhu: List<BaoCaoO> get() = shownMuc.filter { it.kieu == "o" }.flatMap { it.o.orEmpty() }.drop(1)
    val tabs: List<BaoCaoMuc> get() = shownMuc.filter { it.kieu != "o" }.let { ds -> ds.filter { it.kieu == "chu-y" } + ds.filter { it.kieu != "chu-y" } }
    fun dem(tt: String): Int = shownMuc.sumOf { m -> when (m.kieu) { "o" -> m.o.orEmpty().count { it.tt == tt }; "dong" -> m.dong.orEmpty().count { it.tt == tt }; else -> 0 } }
    val vienDo: String? get() = shownMuc.firstOrNull { it.kieu == "chu-y" }?.let { m -> m.dong?.size?.takeIf { it > 0 }?.let { "$it ${m.ten.lowercase()}" } }
    val vienDem: List<String> get() = buildList {
        dem("tot").takeIf { it > 0 }?.let { add("$it tốt") }
        dem("theo-doi").takeIf { it > 0 }?.let { add("$it theo dõi") }
        vienDo?.let { add(it) }
    }
    /** Dòng xem trước: số chính, không nói tên báo cáo; đang ẩn số tiền thì chỉ ghi tên báo cáo. */
    fun xemTruoc(anSo: Boolean): String {
        val o = oDau
        if (anSo || o == null) return tieuDe
        var t = "${o.nhan} ${o.so}"
        val l = o.lech?.trim()
        if (!l.isNullOrEmpty()) {
            val hq = if ((phu ?: "").contains("hôm qua")) " so hôm qua" else ""
            t += when { l.startsWith("+") -> ", tăng ${l.drop(1).trim()}$hq"; l.startsWith("−") || l.startsWith("-") -> ", giảm ${l.drop(1).trim()}$hq"; else -> ", $l" }
        }
        return t
    }

    companion object {
        private val MUC3 = setOf("tot", "theo-doi", "xau")
        private fun muc3(s: String?) = s?.takeIf { it in MUC3 }
        fun muiTen(s: String): String {
            val t = s.trim(); val f = t.firstOrNull() ?: return t
            val bo = t.drop(1).trim()
            return when (f) { '+' -> "▲ $bo"; '−', '-' -> "▼ $bo"; else -> t }
        }
        fun oRong(o: BaoCaoO) = o.kpi == null && (o.phu?.length ?: 0) > 36
        /** Xếp ô thành hàng: ô rộng một hàng riêng; đúng 3 ô thường thì 3 cột, còn lại 2 cột. */
        fun hangO(ds: List<BaoCaoO>, chuLon: Boolean = false): List<List<BaoCaoO>> {
            val per = if (chuLon) 1 else if (ds.count { !oRong(it) } == 3) 3 else 2
            val out = mutableListOf<List<BaoCaoO>>(); var cho = mutableListOf<BaoCaoO>()
            for (o in ds) {
                if (oRong(o)) { if (cho.isNotEmpty()) { out.add(cho); cho = mutableListOf() }; out.add(listOf(o)) }
                else { cho.add(o); if (cho.size == per) { out.add(cho); cho = mutableListOf() } }
            }
            if (cho.isNotEmpty()) out.add(cho)
            return out
        }
        /** Quá 10 dòng thì hiện 8 và nút Xem hết. */
        fun soDongHien(n: Int, moHet: Boolean) = if (n > 10 && !moHet) 8 else n

        private fun o(j: J): BaoCaoO? {
            val nhan = j["nhan"].str ?: return null; val so = j["so"].str ?: return null
            val k = j["kpi"]
            val kpi = if (k.v is org.json.JSONObject) BaoCaoKpi(k["dat"].dn, k["can"].dn, k["cham"].v as? Boolean, k["t"].str) else null
            return BaoCaoO(nhan, so, j["lech"].str, j["sac"].str, j["phu"].str, j["do"].v as? Boolean, j["den"].str, j["phan"].str, muc3(j["tt"].str), j["ly"].str, kpi)
        }
        private fun dong(j: J): BaoCaoDong? {
            if (j.v !is org.json.JSONObject) return null
            val c = j["c"].v?.let { j["c"].list.mapNotNull { x -> if (x.v is org.json.JSONObject) BaoCaoCell(x["t"].str ?: "", muc3(x["sac"].str), x["nen"].v as? Boolean) else null } }
            return BaoCaoDong(j["ten"].str, j["t"].str, j["so"].str, j["phu"].str, j["lech"].str, j["sac"].str, j["chip"]["t"].str, j["chip"]["xau"].b,
                j["den"].str, muc3(j["tt"].str), j["nhom"].str, c, j["ngan"].str)
        }
        private fun muc(j: J): BaoCaoMuc? {
            val id = j["id"].str ?: return null; val kieu = j["kieu"].str ?: return null
            return BaoCaoMuc(id, kieu, j["ten"].str ?: "", j["o"].v?.let { j["o"].list.mapNotNull(::o) }, j["dong"].v?.let { j["dong"].list.mapNotNull(::dong) },
                j["hien"].dn?.toInt(), j["ghiChu"].str, j["cot"].v?.let { j["cot"].list.mapNotNull { it.str } }, j["tab"].str)
        }
        fun from(j: J): BaoCao? {
            if (j.v !is org.json.JSONObject) return null
            val tieuDe = j["tieuDe"].str ?: return null
            if (j["muc"].v !is org.json.JSONArray) return null
            return BaoCao(j["loai"].str ?: "", j["ngay"].str, tieuDe, j["phu"].str, j["muc"].list.mapNotNull(::muc), j["ghiChu"].str,
                j["nut"].list.mapNotNull { n -> val t = n["ten"].str; val d = n["den"].str; if (t == null || d == null) null else BaoCaoNut(t, d) })
        }
    }
}

/** Đường dẫn trong thẻ `app://<trang>?period=…&ngay=…&pos=…` (BaoCaoLink của iPhone). */
data class BaoCaoLink(val host: String, val q: Map<String, String>) {
    val pos: String get() = q["pos"]?.takeIf { it != "all" } ?: ""
    val pageName: String get() = when (host) {
        "tong-quan" -> "Tổng quan"; "sale" -> "Sale"; "sale-team" -> "So sánh team Sale"; "cskh" -> "CSKH"; "mkt", "marketing" -> "Marketing"
        "van-don", "ops" -> "Vận đơn"; "nhan-vien" -> "Hồ sơ nhân viên"; "don" -> "Danh sách đơn"; "hang" -> "Hãng vận chuyển"; "viec" -> "Giao việc"; else -> "Tổng quan"
    }
    /** C5: có `ngay` thì today/yesterday là đúng ngày đó, month là từ ngày 1 của tháng đó tới `ngay` (BaoCaoLink.period của iPhone). */
    fun period(today: String = VNDate.today().toString()): Period = period(q["period"], q["ngay"], today)

    /** Trang mở ra khi bấm một ô / một dòng của thẻ (BaoCaoDestination của iPhone), kèm đúng kỳ và POS của thẻ. */
    fun dich(title: String, today: String = VNDate.today().toString()): BaoCaoDich {
        val p = period(today); val ten = personName(title)
        fun nz(k: String) = q[k]?.takeIf { it.isNotEmpty() }
        return when (host) {
            "sale" -> BaoCaoDich.Bo("sale", p, pos)
            "cskh" -> BaoCaoDich.Bo("cskh", p, pos)
            "van-don", "ops" -> BaoCaoDich.Bo("van-don", p, pos)
            "mkt", "marketing" -> when {
                nz("marketer") != null -> BaoCaoDich.Marketer(nz("marketer")!!, ten.ifEmpty { "Marketer" }, p, pos)
                // sp có mặt (kể cả rỗng = "Chưa ghi sản phẩm") thì mở Marketing lọc đúng sản phẩm đó, như iPhone.
                else -> BaoCaoDich.Bo("mkt", p, pos, team = nz("team"), product = q["sp"])
            }
            "sale-team" -> {
                val dept = if (q["dept"] == "cskh") "cskh" else "sale"
                BaoCaoDich.BangNhanVien(dept, nz("team"), if (nz("team") == null) "Bảng nhân viên" else ten, p, pos)
            }
            "nhan-vien" -> when {
                q["dept"] == "mkt" -> nz("id")?.let { BaoCaoDich.Marketer(it, ten.ifEmpty { "Marketing" }, p, pos) } ?: BaoCaoDich.Bo("mkt", p, pos)
                else -> {
                    val dept = q["dept"] ?: ""
                    BaoCaoDich.NhanVien(q["id"] ?: "", ten, dept, if (dept == "sale" || dept == "cskh") dept else "all", p, pos)
                }
            }
            "don" -> {
                val group = q["group"] ?: ""; val r = p.range
                BaoCaoDich.Don(OrderQuery(r.first, r.second, if (pos.isEmpty()) emptyList() else listOf(pos), group, basis = q["basis"] ?: "created",
                    title = orderTitle(group, title), team = if (q["team"] == "sale" || q["team"] == "cskh") q["team"]!! else "all", dem = nz("dem") ?: ""))
            }
            "viec" -> BaoCaoDich.Viec
            "hang" -> CarrierDetailChu.tuLink(q["ma"], p, pos)?.let { BaoCaoDich.Hang(it) } ?: BaoCaoDich.Bo("van-don", p, pos)
            else -> BaoCaoDich.TongQuan(p, pos)
        }
    }

    companion object {
        fun isDay(s: String) = Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(s)
        fun period(raw: String?, ngay: String?, today: String): Period {
            if (ngay != null && isDay(ngay)) {
                if (raw == "month") return if (ngay == today) Period.Month else Period.Custom(ngay.take(8) + "01", ngay)
                if (ngay == today && (raw == null || raw == "today")) return Period.Today
                return Period.Custom(ngay, ngay)
            }
            return when (raw) { "yesterday" -> Period.Yesterday; "week", "7d" -> Period.Week; "month" -> Period.Month; else -> Period.Today }
        }
        /** "Tên NV SALE: 12 đơn" → "Tên NV SALE". */
        fun personName(s: String) = s.substringBefore(':').trim()
        fun orderTitle(group: String, fallback: String) = when (group) {
            "di" -> "Đơn đi"; "di-hoan" -> "Đơn hoàn"; "di-huy" -> "Đơn hủy"; else -> fallback.ifEmpty { "Đơn hàng" }
        }
        fun parse(den: String): BaoCaoLink? {
            val s = den.trim()
            val rest = s.substringAfter("://", "").ifEmpty { return null }
            val host = rest.substringBefore('?').substringBefore('/').lowercase()
            val q = rest.substringAfter('?', "").split('&').filter { '=' in it }.associate { kv ->
                val (k, v) = kv.split('=', limit = 2); java.net.URLDecoder.decode(k, "UTF-8") to java.net.URLDecoder.decode(v, "UTF-8")
            }
            return BaoCaoLink(host, q)
        }
    }
}

/** Trang đích của một đường dẫn trong thẻ báo cáo; mỗi trang mang kỳ và POS riêng của thẻ, không đổi bộ lọc chung của app. */
sealed interface BaoCaoDich {
    /** Trang số của một bộ phận: "sale", "cskh", "mkt", "van-don". Marketing có thể đặt sẵn team / nhóm sản phẩm. */
    data class Bo(val dept: String, val period: Period, val pos: String, val team: String? = null, val product: String? = null) : BaoCaoDich
    /** Bảng từng nhân viên của bộ phận, lọc đúng team của thẻ (mã team kể cả wt_…). */
    data class BangNhanVien(val dept: String, val team: String?, val title: String, val period: Period, val pos: String) : BaoCaoDich
    data class NhanVien(val id: String, val name: String, val department: String, val team: String, val period: Period, val pos: String) : BaoCaoDich
    /** Marketer không bán hàng: mở đơn MKT của người đó (trang nhân viên chỉ có số bán hàng). */
    data class Marketer(val id: String, val name: String, val period: Period, val pos: String) : BaoCaoDich
    data class Don(val q: OrderQuery) : BaoCaoDich
    data object Viec : BaoCaoDich
    data class TongQuan(val period: Period, val pos: String) : BaoCaoDich
    data class ChuaCo(val pageName: String) : BaoCaoDich
    data class Hang(val q: CarrierQuery) : BaoCaoDich
}
