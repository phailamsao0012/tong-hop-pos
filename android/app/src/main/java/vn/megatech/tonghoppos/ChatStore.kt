package vn.megatech.tonghoppos

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.UUID

/**
 * Kho chat dùng chung cả app (ChatStore của iPhone): danh sách phòng, tin, chưa đọc.
 * Bản số ảo dựng từ DemoChat và không gọi mạng; bản thật gọi máy chủ chat qua ChatTransport.
 * Máy chủ chat 404 ngoài bản số ảo: không dựng phòng mẫu, chỉ báo "chưa mở" (Q7 iPhone 17/12).
 */
object ChatStore {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    var me by mutableStateOf(ChatPerson("me", "Bạn"))
        private set
    var people by mutableStateOf<List<ChatPerson>>(emptyList())
        private set
    var rooms by mutableStateOf<List<ChatRoomM>>(emptyList())
        private set
    var demo by mutableStateOf(false)
        private set
    var loaded by mutableStateOf(false)
        private set
    var loading by mutableStateOf(false)
        private set
    var needRules by mutableStateOf(false)
        private set
    var connected by mutableStateOf(false)
        private set
    var problem by mutableStateOf<String?>(null)
    /** Người mình đã chặn (GET /api/chan). Bản số ảo chỉ nhớ trong lần chạy. */
    var blocked by mutableStateOf<Set<String>>(emptySet())
        private set
    /** Phòng đang mở trên màn (tin mới vào phòng này thì đánh dấu đã đọc luôn). */
    var visibleRoomId: String? = null
    var drafts = mutableMapOf<String, String>()

    val unreadTotal get() = ChatRules.unreadTotal(rooms)
    fun room(id: String) = rooms.firstOrNull { it.id == id }
    fun person(id: String) = if (id == me.id) me else people.firstOrNull { it.id == id }
    fun name(id: String, room: ChatRoomM? = null): String = when {
        id in ChatText.SYSTEM_IDS -> "MEGATECH Hệ thống"
        id == me.id -> me.name
        else -> room?.memberNames?.get(id)?.takeIf { it.isNotEmpty() } ?: room?.messages?.firstOrNull { it.senderId == id }?.senderName ?: person(id)?.name ?: "Đồng nghiệp"
    }
    fun title(r: ChatRoomM) = ChatRules.title(r, me.id) { name(it, r) }

    private fun edit(roomId: String, f: (ChatRoomM) -> ChatRoomM) { rooms = rooms.map { if (it.id == roomId) f(it) else it } }
    private fun editMsg(roomId: String, msgId: String, f: (ChatMsg) -> ChatMsg) = edit(roomId) { r -> r.copy(messages = r.messages.map { if (it.id == msgId) f(it) else it }) }

    private fun fail(e: Exception) { if (e is kotlinx.coroutines.CancellationException) throw e; problem = e.message ?: "Mất kết nối máy chủ chat." }

    suspend fun load(force: Boolean = false) {
        if ((loaded && !force) || loading) return
        loading = true
        try {
            val info = Auth.info
            val meId = info?.userId?.ifEmpty { null } ?: "me"
            me = ChatPerson(meId, info?.displayName?.ifEmpty { null } ?: "Bạn")
            if (Demo.role != null) {
                val d = DemoChat.make(me.id, me.name, System.currentTimeMillis(), DemoChat.teamOf(info?.phamVi?.boPhan, me.name))
                me = d.me; people = d.people; rooms = d.rooms; demo = true; problem = null; needRules = false; loaded = true
                return
            }
            demo = false
            val t = ChatTransport.get(ChatPaths.ME)
            me = ChatPerson(t["uid"].str ?: me.id, t["name"].str ?: me.name)
            if (!t["rulesAccepted"].b) { needRules = true; rulesVersion = t["rulesVersion"].str ?: rulesVersion; loaded = true; return }
            needRules = false
            refreshAll()
            loaded = true
            problem = null
            connect()
            // TODO(FCM): Push.register(token) sau khi có Firebase (Push.kt).
        } catch (e: ChatError) {
            if (e.needRules) { needRules = true; loaded = true; problem = null }
            else { rooms = emptyList(); people = emptyList(); loaded = false
                problem = if (e.unavailable) "Tin nhắn nội bộ chưa được mở trên máy chủ này. Kéo xuống để thử lại." else (e.message ?: "Mất kết nối máy chủ chat.") }
        } catch (e: Exception) {
            if (e is kotlinx.coroutines.CancellationException) throw e
            loaded = false; problem = "Mất kết nối máy chủ chat. Kéo xuống để thử lại."
        } finally { loading = false }
    }

    private var rulesVersion = "1"
    suspend fun acceptRules() {
        if (demo) { needRules = false; return }
        try { ChatTransport.post(ChatPaths.RULES, mapOf("version" to rulesVersion)) } catch (e: Exception) { fail(e); return }
        needRules = false; loaded = false
        load()
    }

    suspend fun refreshAll() {
        if (demo) return
        if (!loaded && !loading) { load(); return }
        try {
            people = ChatTransport.get(ChatPaths.PEOPLE)["people"].list.mapNotNull(ChatWire::person)
            // Máy chủ cũ chưa có /api/chan: giữ danh sách cũ, không báo lỗi.
            runCatching { ChatChan.danhSach(ChatTransport.get(ChatPaths.BLOCKED)) }.onSuccess { blocked = it }
            val fresh = ChatTransport.get(ChatPaths.ROOMS)["rooms"].list.mapNotNull(ChatWire::room)
            rooms = fresh.map { f ->
                val old = rooms.firstOrNull { it.id == f.id }
                if (old == null || !old.loaded) f else {
                    val last = f.messages.lastOrNull()
                    val msgs = if (last != null && old.messages.none { it.id == last.id || (last.clientId != null && it.clientId == last.clientId) }) old.messages + last else old.messages
                    f.copy(messages = ChatRules.seen(msgs, f.readUpTo, me.id), loaded = true, more = old.more, typing = old.typing)
                }
            }
            problem = null
        } catch (e: Exception) { fail(e) }
    }

    /** Tải tin của phòng (older = trang cũ hơn). */
    suspend fun open(roomId: String, older: Boolean = false) {
        if (demo) return
        val r = room(roomId) ?: return
        val first = r.messages.firstOrNull { it.state != MsgState.Sending && it.state != MsgState.Failed }?.id
        try {
            val j = ChatTransport.get(ChatPaths.messages(roomId, if (older) first else null))
            val got = j["messages"].list.mapNotNull { ChatWire.message(it, r.pinnedIds) }
            edit(roomId) { cur -> cur.copy(messages = ChatRules.seen(ChatRules.merge(cur.messages, got, older), cur.readUpTo, me.id), more = j["more"].b, loaded = true) }
        } catch (e: Exception) { fail(e) }
    }

    fun markRead(roomId: String) {
        val r = room(roomId) ?: return
        if (r.unread != 0) edit(roomId) { it.copy(unread = 0) }
        if (!demo) r.messages.lastOrNull { it.state != MsgState.Sending && it.state != MsgState.Failed }?.let {
            ChatTransport.send(mapOf("t" to "da-xem", "roomId" to roomId, "msgId" to it.id))
        }
    }
    fun markUnread(roomId: String) = edit(roomId) { if (it.unread == 0) it.copy(unread = 1) else it }

    private val lastTyping = mutableMapOf<String, Long>()
    fun typing(roomId: String) {
        if (demo) return
        val now = System.currentTimeMillis()
        if (now - (lastTyping[roomId] ?: 0) < 3000) return
        lastTyping[roomId] = now
        ChatTransport.send(mapOf("t" to "dang-soan", "roomId" to roomId))
    }

    /** Tệp chờ gửi: byte đọc từ máy, tên, mime. */
    class Outgoing(val bytes: ByteArray, val name: String, val mime: String, val thumb: ByteArray?, val localPath: String?)

    fun send(roomId: String, text: String, replyTo: String?, out: Outgoing? = null) {
        val cid = UUID.randomUUID().toString()
        val file = out?.let { ChatFile("tam-$cid", it.name, it.bytes.size.toLong(), it.mime) }
        val m = ChatMsg("tam-$cid", me.id, text, System.currentTimeMillis(), replyTo, file, state = MsgState.Sending, clientId = cid, localPath = out?.localPath)
        edit(roomId) { it.copy(messages = it.messages + m) }
        drafts.remove(roomId)
        deliver(roomId, m, out)
    }

    private fun deliver(roomId: String, m: ChatMsg, out: Outgoing?) = scope.launch {
        if (demo) {
            delay(350)
            editMsg(roomId, m.id) { it.copy(state = MsgState.Sent) }
            delay(1600)
            val seen = ((room(roomId)?.memberIds?.size ?: 2) - 1).coerceAtLeast(1)
            editMsg(roomId, m.id) { it.copy(state = MsgState.Seen, seenBy = seen) }
            return@launch
        }
        try {
            val fileId = out?.let { ChatTransport.upload(it.bytes, it.name, it.mime, if (it.mime.startsWith("image/")) "anh" else "tep", it.thumb) }
            val saved = ChatWire.message(ChatTransport.post(ChatPaths.send(roomId), ChatWire.sendBody(m.clientId!!, m.text, m.replyTo, fileId)))
            if (saved != null) edit(roomId) { r -> r.copy(messages = ChatRules.seen(ChatRules.absorbOwn(r.messages, saved), r.readUpTo, me.id)) }
        } catch (e: Exception) {
            if (e is kotlinx.coroutines.CancellationException) throw e
            editMsg(roomId, m.id) { it.copy(state = MsgState.Failed) }
            problem = e.message
        }
    }
    fun retry(roomId: String, msgId: String) {
        val r = room(roomId) ?: return
        val m = r.messages.firstOrNull { it.id == msgId } ?: return
        if (m.file != null && m.localPath == null && m.file.fileId.startsWith("tam-")) { Notice.show("Tệp không còn trên máy, chọn lại tệp để gửi.", true); return }
        val again = m.copy(state = MsgState.Sending, atMs = System.currentTimeMillis())
        edit(roomId) { it.copy(messages = it.messages.filter { x -> x.id != msgId } + again) }
        val out = m.localPath?.let { p -> runCatching { java.io.File(p).readBytes() }.getOrNull()?.let { Outgoing(it, m.file?.name ?: "tep", m.file?.mime ?: "application/octet-stream", null, p) } }
        deliver(roomId, again, out)
    }
    fun discard(roomId: String, msgId: String) = edit(roomId) { r -> r.copy(messages = r.messages.filter { !(it.id == msgId && it.state == MsgState.Failed) }) }

    fun toggleReaction(roomId: String, msgId: String, emoji: String) {
        val m = room(roomId)?.messages?.firstOrNull { it.id == msgId } ?: return
        val old = m.reactions
        val (next, sendEmoji) = ChatRules.toggleReaction(old, me.id, emoji)
        editMsg(roomId, msgId) { it.copy(reactions = next) }
        if (demo) return
        scope.launch {
            try { ChatWire.message(ChatTransport.post(ChatPaths.reaction(msgId), mapOf("emoji" to sendEmoji)))?.let { w -> editMsg(roomId, msgId) { it.copy(reactions = w.reactions) } } }
            catch (e: Exception) { editMsg(roomId, msgId) { it.copy(reactions = old) }; fail(e) }
        }
    }

    fun recall(roomId: String, msgId: String) {
        editMsg(roomId, msgId) { ChatRules.recalled(it) }
        if (demo) return
        scope.launch { try { ChatTransport.post(ChatPaths.recall(msgId)) } catch (e: Exception) { fail(e) } }
    }

    fun togglePin(roomId: String, msgId: String) {
        var now = false
        editMsg(roomId, msgId) { now = !it.pinned; it.copy(pinned = now) }
        edit(roomId) { it.copy(pinnedIds = if (now) it.pinnedIds + msgId else it.pinnedIds - msgId) }
        if (demo) return
        scope.launch { try { ChatTransport.call(if (now) "POST" else "DELETE", ChatPaths.pin(msgId)) } catch (e: Exception) { fail(e) } }
    }

    fun toggleMute(roomId: String) {
        val r = room(roomId) ?: return
        edit(roomId) { it.copy(muted = !r.muted) }
        if (!demo) scope.launch { try { ChatTransport.call("PATCH", ChatPaths.room(roomId), mapOf("muted" to !r.muted)) } catch (e: Exception) { fail(e) } }
    }
    /** Chặn / bỏ chặn một người (iPhone block/unblock): đổi ngay trên máy, máy chủ trả danh sách mới. */
    fun setBlocked(uid: String, on: Boolean) {
        blocked = if (on) blocked + uid else blocked - uid
        if (demo) return
        scope.launch {
            try { blocked = ChatChan.danhSach(ChatTransport.call(if (on) "POST" else "DELETE", ChatChan.path(uid))) }
            catch (e: Exception) { if (e is kotlinx.coroutines.CancellationException) throw e; blocked = if (on) blocked - uid else blocked + uid; fail(e) }
        }
    }
    /** Báo cáo vi phạm một tin (hoặc tin cuối của người khác trong phòng). Số ảo: không gửi đi đâu, báo đã gửi. */
    suspend fun report(roomId: String, msgId: String?, reason: String): Boolean {
        if (demo) { delay(300); return true }
        val r = room(roomId) ?: return false
        val target = ChatChan.tinBaoCao(r, me.id, msgId) ?: return false
        return try { ChatTransport.call("POST", ChatChan.REPORT, ChatChan.reportBody(target, reason)); true }
        catch (e: Exception) { if (e is kotlinx.coroutines.CancellationException) throw e; false }
    }
    fun togglePinRoom(roomId: String) {
        val r = room(roomId) ?: return
        edit(roomId) { it.copy(pinnedRoom = !r.pinnedRoom) }
        if (!demo) scope.launch { try { ChatTransport.call("PATCH", ChatPaths.room(roomId), mapOf("pinned" to !r.pinnedRoom)) } catch (e: Exception) { fail(e) } }
    }

    /** Mở (hoặc tạo) phòng riêng với một người. */
    suspend fun directRoom(p: ChatPerson): String? {
        rooms.firstOrNull { it.kind == ChatKind.Direct && it.memberIds.toSet() == setOf(me.id, p.id) }?.let { return it.id }
        if (demo) {
            val r = ChatRoomM("d-${p.id}", ChatKind.Direct, p.name, listOf(me.id, p.id), memberNames = mapOf(p.id to p.name), loaded = true)
            rooms = rooms + r; return r.id
        }
        return try { ChatWire.room(ChatTransport.post(ChatPaths.direct(), mapOf("uid" to p.id)))?.also { w -> rooms = rooms.filter { it.id != w.id } + w }?.id } catch (e: Exception) { fail(e); null }
    }

    // ---------- Chuyển tiếp, nhóm (ChatModels.swift của iPhone) ----------

    /** Chuyển tiếp chờ máy chủ nhận từng tin; trả về số cặp (tin, phòng) chưa chuyển được. Thẻ báo cáo đi đường chuyen-tiep. */
    suspend fun forward(msgs: List<ChatMsg>, roomIds: List<String>, sourceRoom: String): Int {
        var hong = 0
        for (r in roomIds) for (m in msgs.filter(ChatForward::can)) {
            if (ChatForward.isReport(m)) { if (!forwardReport(m, r, null, "")) hong++; continue }
            if (room(r) == null) { hong++; continue }
            val cid = UUID.randomUUID().toString()
            val tam = ChatMsg("tam-$cid", me.id, m.text, System.currentTimeMillis(), null, m.file, m.card, state = MsgState.Sending, clientId = cid)
            val keep = drafts[r]
            edit(r) { it.copy(messages = it.messages + tam) }
            if (keep != null) drafts[r] = keep
            if (demo) { delay(350); editMsg(r, tam.id) { it.copy(state = MsgState.Sent) }; continue }
            try {
                val saved = ChatWire.message(ChatTransport.post(ChatPaths.send(r), ChatForward.body(cid, m)))
                if (saved != null) edit(r) { x -> x.copy(messages = ChatRules.absorbOwn(x.messages, saved)) }
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                editMsg(r, tam.id) { it.copy(state = MsgState.Failed) }; problem = e.message; hong++
            }
        }
        return hong
    }

    /** Chuyển tiếp thẻ báo cáo (muc null = cả thẻ), lời nhắn gửi ngay sau. true khi máy chủ (hoặc số ảo) đã nhận. */
    suspend fun forwardReport(m: ChatMsg, roomId: String, muc: List<String>?, text: String): Boolean {
        val z = m.card as? ChatCard.Zbs ?: return false
        if (room(roomId) == null) return false
        val cid = UUID.randomUUID().toString()
        if (demo) {
            val msg = ChatMsg("fw-$cid", me.id, "", System.currentTimeMillis(), card = ChatForward.copyReport(z, muc), state = MsgState.Sent, clientId = cid)
            edit(roomId) { it.copy(messages = it.messages + msg) }
            if (text.isNotEmpty()) send(roomId, text, null)
            return true
        }
        return try {
            val out = ChatTransport.post(ChatMorePaths.forwardReport(roomId), ChatMorePaths.forwardReportBody(m.id, cid, muc, text))
            listOfNotNull(ChatWire.message(out["message"]), ChatWire.message(out["loiNhan"])).forEach { w ->
                edit(roomId) { r -> r.copy(messages = ChatRules.absorbOwn(r.messages, w)) }
            }
            true
        } catch (e: Exception) { fail(e); false }
    }

    suspend fun createGroup(name: String, members: List<String>): String? {
        if (demo) {
            val id = "g-" + UUID.randomUUID().toString().take(8)
            val r = ChatRoomM(id, ChatKind.Group, name.trim(), listOf(me.id) + members, adminIds = listOf(me.id),
                memberNames = members.mapNotNull { uid -> person(uid)?.let { uid to it.name } }.toMap() + (me.id to me.name),
                messages = listOf(ChatMsg(UUID.randomUUID().toString(), me.id, "${me.name} đã tạo nhóm", System.currentTimeMillis(), isSystem = true)), loaded = true)
            rooms = rooms + r
            return id
        }
        return try { ChatWire.room(ChatTransport.post(ChatMorePaths.GROUP, ChatMorePaths.groupBody(name, members)))?.also { absorbRoom(it) }?.id } catch (e: Exception) { fail(e); null }
    }
    fun addMembers(roomId: String, ids: List<String>) {
        if (ids.isEmpty()) return
        edit(roomId) { ChatGroups.withAdded(it, ids, people) }
        if (!demo) scope.launch { try { ChatWire.room(ChatTransport.post(ChatMorePaths.members(roomId), ChatMorePaths.membersBody(ids)))?.let { absorbRoom(it) } } catch (e: Exception) { fail(e) } }
    }
    fun removeMember(roomId: String, id: String) {
        edit(roomId) { ChatGroups.withRemoved(it, id) }
        if (!demo) scope.launch { try { ChatWire.room(ChatTransport.delete(ChatMorePaths.member(roomId, id)))?.let { absorbRoom(it) } } catch (e: Exception) { fail(e) } }
    }
    fun leave(roomId: String) {
        rooms = rooms.filter { it.id != roomId }
        if (!demo) scope.launch { try { ChatTransport.delete(ChatMorePaths.member(roomId, me.id)) } catch (e: Exception) { fail(e) } }
    }
    /** Phòng máy chủ gửi về: giữ tin đã tải. */
    private fun absorbRoom(w: ChatRoomM) {
        val old = room(w.id)
        rooms = if (old == null) rooms + w.copy(loaded = true) else rooms.map { if (it.id == w.id) w.copy(messages = if (old.loaded) old.messages else w.messages, loaded = old.loaded, more = old.more, typing = old.typing) else it }
    }

    // ---------- WebSocket ----------
    private fun connect() {
        scope.launch {
            try { ChatTransport.connect { e -> scope.launch { handle(e) } } } catch (e: Exception) { if (e is kotlinx.coroutines.CancellationException) throw e }
        }
    }
    private var backoff = 0
    /** Quay lại app: nối lại nếu đứt, tải lại phòng và phòng đang mở. */
    suspend fun foreground() {
        if (demo || !loaded) { load(); return }
        if (!ChatTransport.connected) connect()
        refreshAll()
        visibleRoomId?.let { open(it) }
    }

    private suspend fun handle(e: JSONObject) {
        val j = J(e)
        when (j["t"].s) {
            "xin-chao" -> { connected = true; backoff = 0; refreshAll(); rooms.filter { it.loaded }.forEach { open(it.id) } }
            "mat-ket-noi" -> {
                connected = false
                if (!loaded || demo) return
                val waits = listOf(1L, 2, 5, 10, 30)
                delay(waits[backoff.coerceAtMost(waits.size - 1)] * 1000); backoff++
                connect()
            }
            "da-nhan" -> ChatWire.message(j["message"])?.let { w -> j["message"]["roomId"].str?.let { rid -> edit(rid) { r -> r.copy(messages = ChatRules.seen(ChatRules.absorbOwn(r.messages, w), r.readUpTo, me.id)) } } }
            "tin" -> {
                val rid = j["message"]["roomId"].str ?: return
                val w = ChatWire.message(j["message"]) ?: return
                if (w.senderId == me.id) { edit(rid) { r -> r.copy(messages = ChatRules.absorbOwn(r.messages, w)) }; return }
                if (room(rid) == null) { refreshAll(); return }
                edit(rid) { r -> r.copy(messages = if (r.messages.any { it.id == w.id }) r.messages else r.messages + w, typing = r.typing - w.senderId, unread = if (visibleRoomId == rid) 0 else r.unread + 1) }
                if (visibleRoomId == rid) markRead(rid)
            }
            "tin-doi" -> {
                val w = ChatWire.message(j["message"]) ?: return
                val rid = j["message"]["roomId"].str ?: rooms.firstOrNull { r -> r.messages.any { it.id == w.id } }?.id ?: return
                editMsg(rid, w.id) { old -> w.copy(pinned = old.pinned || w.pinned, localPath = old.localPath) }
            }
            "dang-soan" -> {
                val rid = j["roomId"].str ?: return; val uid = j["uid"].str ?: return
                if (uid == me.id) return
                edit(rid) { if (uid in it.typing) it else it.copy(typing = it.typing + uid) }
                scope.launch { delay(5000); edit(rid) { it.copy(typing = it.typing - uid) } }
            }
            "da-xem" -> {
                val rid = j["roomId"].str ?: return; val uid = j["uid"].str ?: return; val mid = j["msgId"].str ?: return
                edit(rid) { r -> val ru = r.readUpTo + (uid to mid); r.copy(readUpTo = ru, messages = ChatRules.seen(r.messages, ru, me.id)) }
            }
            "phong" -> ChatWire.room(j["room"])?.let { w ->
                val old = room(w.id)
                rooms = if (old == null) rooms + w else rooms.map { if (it.id == w.id) w.copy(messages = if (old.loaded) old.messages else w.messages, loaded = old.loaded, more = old.more, typing = old.typing) else it }
            }
            "roi-phong" -> j["roomId"].str?.let { rid -> rooms = rooms.filter { it.id != rid } }
            "loi" -> {
                problem = j["error"].str
                j["clientId"].str?.takeIf { it.isNotEmpty() }?.let { cid -> rooms = rooms.map { r -> r.copy(messages = r.messages.map { if (it.clientId == cid) it.copy(state = MsgState.Failed) else it }) } }
            }
        }
    }

    fun reset() {
        ChatTransport.reset()
        rooms = emptyList(); people = emptyList(); loaded = false; demo = false; connected = false; problem = null; needRules = false; visibleRoomId = null; drafts.clear(); blocked = emptySet()
    }

    /** Thư mục tệp chat tạm (ảnh chụp, tệp tải về để mở). */
    fun cacheDir(ctx: Context) = java.io.File(ctx.cacheDir, "exports/chat").apply { mkdirs() }
}
