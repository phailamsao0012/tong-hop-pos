package vn.megatech.tonghoppos

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.MediaRecorder
import android.os.Build
import android.os.SystemClock
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.io.File

// Tin nhắn phần 2 (iPhone ChatExtras.swift, ChatRoom.swift): chuyển tiếp, tạo nhóm, thành viên nhóm, ghi âm tin thoại.
// Logic thuần ở ChatMore.kt. Bản số ảo không gọi máy chủ chat.

@Composable private fun PickMark(on: Boolean) =
    Icon(if (on) Icons.Filled.CheckCircle else Icons.Filled.RadioButtonUnchecked, null, Modifier.size(24.dp), tint = if (on) C.brand else C.gray)

@Composable private fun PersonPickRow(p: ChatPerson, on: Boolean, toggle: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = toggle).padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Avatar(p.name, 38.dp); Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) { T(p.name, 15.sp, FontWeight.SemiBold, maxLines = 1); T(listOfNotNull(p.team.ifEmpty { null }, p.title).joinToString(" · "), 12.sp, color = C.inkSoft, maxLines = 1) }
        if (p.id in ChatStore.blocked) { T("Đã chặn", 11.sp, FontWeight.SemiBold, C.bad); Spacer(Modifier.width(8.dp)) }
        PickMark(on)
    }
}

/** Thanh đầu của bảng: Huỷ · tiêu đề · nút chính. */
@Composable private fun SheetBar(title: String, action: String, enabled: Boolean, cancel: () -> Unit, go: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        TextButton(cancel) { T("Huỷ", 14.sp, color = C.ink) }
        T(title, 16.sp, FontWeight.Bold, maxLines = 1, modifier = Modifier.weight(1f), align = androidx.compose.ui.text.style.TextAlign.Center)
        TextButton(go, enabled = enabled) { T(action, 14.sp, FontWeight.Bold, if (enabled) C.brand else C.gray) }
    }
}

// ---------- Chuyển tiếp ----------

/**
 * Bảng chọn phòng nhận (ForwardSheet của iPhone). Thẻ báo cáo: chọn mục muốn gửi và thêm lời nhắn (C8);
 * done(phòng, mục (null = cả thẻ), lời nhắn).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun ForwardSheet(count: Int, report: BaoCao?, dismiss: () -> Unit, done: (List<String>, List<String>?, String) -> Unit) {
    var q by remember { mutableStateOf("") }
    var picked by remember { mutableStateOf(setOf<String>()) }
    val all = report?.shownMuc.orEmpty()
    var muc by remember { mutableStateOf(all.map { it.id }.toSet()) }
    var note by remember { mutableStateOf("") }
    val targets = ChatForward.targets(ChatStore.rooms, q) { ChatStore.title(it) }
    SafeSheet(dismiss, rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        SheetBar(if (report != null) "Chuyển tiếp thẻ báo cáo" else "Chuyển tiếp $count tin", "Gửi (${picked.size})", picked.isNotEmpty() && (report == null || all.isEmpty() || muc.isNotEmpty()), dismiss) {
            done(picked.toList(), if (report == null || muc.size == all.size) null else all.map { it.id }.filter { it in muc }, note.trim())
        }
        Box(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) { SearchBox(q, "Tìm người, nhóm nhận", onChange = { q = it }, onSubmit = {}) }
        LazyColumn(Modifier.fillMaxWidth().heightIn(max = 560.dp)) {
            if (report != null && all.size > 1) {
                item { T("Mục gửi đi", 13.sp, FontWeight.SemiBold, C.inkSoft, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) }
                items(all, key = { "muc-" + it.id }) { m ->
                    Row(Modifier.fillMaxWidth().clickable { muc = if (m.id in muc) muc - m.id else muc + m.id }.padding(horizontal = 16.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        T(m.ten.ifEmpty { "Mục" }, 14.sp, modifier = Modifier.weight(1f)); PickMark(m.id in muc)
                    }
                }
            }
            if (report != null) item {
                OutlinedTextField(note, { note = it.take(1000) }, Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp), placeholder = { T("Lời nhắn kèm (không bắt buộc)", 14.sp, color = C.gray) }, maxLines = 3)
            }
            item { T("Gửi tới", 13.sp, FontWeight.SemiBold, C.inkSoft, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) }
            if (targets.isEmpty()) item { T("Không có phòng nào khớp.", 13.sp, color = C.inkSoft, modifier = Modifier.padding(16.dp)) }
            items(targets, key = { it.id }) { r ->
                val on = r.id in picked
                Row(Modifier.fillMaxWidth().clickable { picked = if (on) picked - r.id else picked + r.id }.padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    RoomAvatar(r, ChatStore.title(r), 40.dp); Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        T(ChatStore.title(r), 15.sp, FontWeight.SemiBold, maxLines = 1)
                        T(if (r.kind == ChatKind.Group) "${r.memberIds.size} thành viên" else "Cá nhân", 12.sp, color = C.inkSoft)
                    }
                    PickMark(on)
                }
            }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }
}

// ---------- Tạo nhóm, thành viên ----------

/** Tạo nhóm mới (NewGroupView): tên nhóm, chọn tối thiểu 2 người. created(id phòng mới hoặc null khi lỗi). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun NewGroupSheet(dismiss: () -> Unit, created: (String?) -> Unit) {
    val scope = rememberCoroutineScope()
    var name by remember { mutableStateOf("") }
    var q by remember { mutableStateOf("") }
    var picked by remember { mutableStateOf(setOf<String>()) }
    var busy by remember { mutableStateOf(false) }
    SafeSheet(dismiss, rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        SheetBar("Tạo nhóm mới", if (busy) "Đang tạo…" else "Tạo nhóm", !busy && ChatGroups.canCreate(name, picked), dismiss) {
            busy = true
            scope.launch { val id = ChatStore.createGroup(name, picked.toList()); busy = false; created(id) }
        }
        Row(Modifier.padding(horizontal = 16.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(46.dp).clip(CircleShape).background(C.brand.copy(alpha = .14f)), contentAlignment = Alignment.Center) { Icon(Icons.Filled.Groups, null, tint = C.brand) }
            Spacer(Modifier.width(12.dp))
            OutlinedTextField(name, { name = it.take(80) }, Modifier.weight(1f), singleLine = true, placeholder = { T("Nhập tên nhóm công việc...", 15.sp, color = C.gray) })
        }
        Box(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) { SearchBox(q, "Tìm đồng nghiệp theo tên, bộ phận", onChange = { q = it }, onSubmit = {}) }
        T("Chọn thành viên (${picked.size} đã chọn · tối thiểu 2)", 13.sp, FontWeight.SemiBold, C.inkSoft, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
        LazyColumn(Modifier.fillMaxWidth().heightIn(max = 520.dp)) {
            items(ChatGroups.filter(ChatStore.people.filter { it.id != ChatStore.me.id }, q), key = { it.id }) { p ->
                PersonPickRow(p, p.id in picked) { picked = if (p.id in picked) picked - p.id else picked + p.id }
            }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }
}

/** Thành viên nhóm: trưởng nhóm có nhãn; trưởng nhóm mời người khác ra (hỏi lại); thêm thành viên; rời nhóm. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun MembersSheet(roomId: String, dismiss: () -> Unit, left: () -> Unit) {
    val room = ChatStore.room(roomId) ?: return
    val me = ChatStore.me.id
    var adding by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf<String?>(null) }
    var leaving by remember { mutableStateOf(false) }
    SafeSheet(dismiss, rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            T("Thành viên (${room.memberIds.size})", 17.sp, FontWeight.Bold, modifier = Modifier.weight(1f))
            TextButton({ adding = true }) { T("Thêm", 14.sp, FontWeight.Bold, C.brand) }
        }
        LazyColumn(Modifier.fillMaxWidth().heightIn(max = 520.dp)) {
            items(room.memberIds, key = { it }) { id ->
                val n = ChatStore.name(id, room)
                Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Avatar(n, 38.dp); Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        T(if (id == me) "$n (bạn)" else n, 15.sp, FontWeight.SemiBold, maxLines = 1)
                        ChatStore.person(id)?.team?.takeIf { it.isNotEmpty() }?.let { T(it, 12.sp, color = C.inkSoft, maxLines = 1) }
                    }
                    if (id in room.adminIds) Box(Modifier.clip(CircleShape).background(C.brand.copy(alpha = .13f)).padding(horizontal = 8.dp, vertical = 3.dp)) { T("Trưởng nhóm", 11.sp, FontWeight.Bold, C.brand) }
                    if (ChatGroups.canRemove(room, me, id)) TextButton({ removing = id }) { T("Mời ra", 13.sp, FontWeight.SemiBold, C.bad) }
                }
            }
            item { TextButton({ leaving = true }, Modifier.padding(horizontal = 8.dp)) { T("Rời nhóm", 15.sp, FontWeight.SemiBold, C.bad) } }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }
    if (adding) AddMembersSheet(room, { adding = false }) { ids -> ChatStore.addMembers(roomId, ids); adding = false }
    removing?.let { id ->
        SafeAlert({ removing = null }, confirmButton = { TextButton({ ChatStore.removeMember(roomId, id); removing = null }) { T("Mời ra", 14.sp, FontWeight.Bold, C.bad) } },
            dismissButton = { TextButton({ removing = null }) { T("Huỷ", 14.sp) } }, title = { T("Mời ${ChatStore.name(id, room)} ra khỏi nhóm?", 16.sp, FontWeight.Bold) })
    }
    if (leaving) SafeAlert({ leaving = false }, confirmButton = { TextButton({ leaving = false; ChatStore.leave(roomId); left() }) { T("Rời nhóm", 14.sp, FontWeight.Bold, C.bad) } },
        dismissButton = { TextButton({ leaving = false }) { T("Huỷ", 14.sp) } }, title = { T("Rời nhóm ${room.name}?", 16.sp, FontWeight.Bold) })
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun AddMembersSheet(room: ChatRoomM, dismiss: () -> Unit, add: (List<String>) -> Unit) {
    var q by remember { mutableStateOf("") }
    var picked by remember { mutableStateOf(setOf<String>()) }
    SafeSheet(dismiss, rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        SheetBar("Thêm thành viên", "Thêm (${picked.size})", picked.isNotEmpty(), dismiss) { add(picked.toList()) }
        Box(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) { SearchBox(q, "Tìm đồng nghiệp", onChange = { q = it }, onSubmit = {}) }
        val list = ChatGroups.filter(ChatGroups.addable(ChatStore.people, room), q)
        LazyColumn(Modifier.fillMaxWidth().heightIn(max = 520.dp)) {
            if (list.isEmpty()) item { T("Mọi người đã ở trong nhóm.", 13.sp, color = C.inkSoft, modifier = Modifier.padding(16.dp)) }
            items(list, key = { it.id }) { p -> PersonPickRow(p, p.id in picked) { picked = if (p.id in picked) picked - p.id else picked + p.id } }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }
}

// ---------- Ghi âm tin thoại ----------

/** Ghi âm bằng MediaRecorder: AAC trong MP4 (.m4a), 16 kHz, một kênh (như iPhone). Không giữ tệp sau khi gửi xong / huỷ. */
class VoiceRecorder(private val ctx: Context) {
    private var rec: MediaRecorder? = null
    private var file: File? = null
    private var startedAt = 0L
    val elapsedMs: Long get() = if (rec == null) 0 else SystemClock.elapsedRealtime() - startedAt
    fun amplitude(): Int = runCatching { rec?.maxAmplitude ?: 0 }.getOrDefault(0)

    fun start(): Boolean {
        cancel()
        val f = File(ChatStore.cacheDir(ctx), "thoai-${System.currentTimeMillis()}.m4a")
        val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(ctx) else @Suppress("DEPRECATION") MediaRecorder()
        return try {
            r.setAudioSource(MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setAudioSamplingRate(ChatVoice.SAMPLE_RATE)
            r.setAudioChannels(ChatVoice.CHANNELS)
            r.setAudioEncodingBitRate(ChatVoice.BIT_RATE)
            r.setOutputFile(f.path)
            r.prepare(); r.start()
            rec = r; file = f; startedAt = SystemClock.elapsedRealtime(); true
        } catch (_: Exception) { runCatching { r.release() }; f.delete(); false }
    }

    /** Dừng và trả tệp chờ gửi; ghi chưa ra gì (máy ảo không có mic) thì null. */
    fun finish(): ChatStore.Outgoing? {
        val r = rec ?: return null
        val sec = ChatVoice.seconds(elapsedMs)
        val ok = runCatching { r.stop() }.isSuccess
        runCatching { r.release() }
        rec = null
        val f = file ?: return null
        file = null
        val bytes = if (ok) runCatching { f.readBytes() }.getOrNull() else null
        if (bytes == null || bytes.isEmpty()) { f.delete(); return null }
        // Giữ tệp ở bộ nhớ đệm để "Gửi lại" khi mạng lỗi (như tệp đính kèm khác).
        return ChatStore.Outgoing(bytes, ChatVoice.fileName(sec), ChatVoice.MIME, null, f.path)
    }

    fun cancel() {
        rec?.let { r -> runCatching { r.stop() }; runCatching { r.release() } }
        rec = null
        file?.delete(); file = null
    }
}

/** Khay ghi âm (Khay 2 của iPhone): chạm để thu rảnh tay, hiện thời gian và sóng âm, Huỷ bỏ / Gửi tin thoại. Xin quyền micro lúc cần.
 *  Thêm trên Android: giữ nút micro để nói, nhả tay thì gửi luôn, kéo lên để huỷ. */
@Composable fun VoiceDrawer(close: () -> Unit, send: (ChatStore.Outgoing) -> Unit) {
    val ctx = LocalContext.current
    val recorder = remember { VoiceRecorder(ctx.applicationContext) }
    var recording by remember { mutableStateOf(false) }
    var holding by remember { mutableStateOf(false) }
    var dangHuy by remember { mutableStateOf(false) }
    var elapsed by remember { mutableLongStateOf(0L) }
    val levels = remember { mutableStateListOf<Float>().apply { repeat(24) { add(0.2f) } } }
    val sendNow by rememberUpdatedState(send)
    val closeNow by rememberUpdatedState(close)
    DisposableEffect(Unit) { onDispose { recorder.cancel() } }
    fun begin(): Boolean {
        if (recorder.start()) { recording = true; elapsed = 0; return true }
        Notice.show("Chưa mở được micro. Thử lại sau.", true); return false
    }
    fun finishAndSend() {
        recording = false; holding = false
        val out = recorder.finish()
        if (out == null) Notice.show("Chưa ghi được tiếng. Kiểm tra micro rồi thử lại.", true) else { sendNow(out); closeNow() }
    }
    fun huy() { recorder.cancel(); recording = false; holding = false; dangHuy = false }
    val askMic = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        AppLock.finishExternal()
        if (granted) begin() else Notice.show("Cần quyền micro để ghi tin thoại. Bật trong Cài đặt của máy.", true)
    }
    LaunchedEffect(recording) {
        while (recording) {
            delay(100)
            elapsed = recorder.elapsedMs
            levels.removeAt(0); levels.add(ChatVoice.level(recorder.amplitude()))
        }
    }
    val micGesture = Modifier.pointerInput(Unit) {
        awaitEachGesture {
            val down = awaitFirstDown()
            if (recording) return@awaitEachGesture
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                waitForUpOrCancellation()
                AppLock.expectExternal(); askMic.launch(Manifest.permission.RECORD_AUDIO)
                return@awaitEachGesture
            }
            val t0 = SystemClock.uptimeMillis()
            if (!begin()) return@awaitEachGesture
            holding = true; dangHuy = false
            while (true) {
                val ev = awaitPointerEvent()
                val c = ev.changes.firstOrNull { it.id == down.id } ?: break
                dangHuy = ChatVoice.keoHuy((c.position.y - down.position.y) / density)
                if (!c.pressed) break
            }
            when {
                !ChatVoice.laGiu(SystemClock.uptimeMillis() - t0) -> { holding = false; dangHuy = false } // chạm nhanh: thu rảnh tay
                dangHuy -> huy()
                else -> finishAndSend()
            }
        }
    }
    Column(Modifier.fillMaxWidth().background(C.card).padding(vertical = 12.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (recording) {
            T("Đang thu âm · ${ChatText.mmss(ChatVoice.seconds(elapsed))}", 15.sp, FontWeight.Bold, C.bad)
            Row(Modifier.height(50.dp), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                levels.forEach { lv -> Box(Modifier.width(4.dp).height((lv * 46).coerceAtLeast(8f).dp).clip(CircleShape).background(if (dangHuy) C.bad else C.brand)) }
            }
        } else T("Chạm để thu âm rảnh tay, hoặc giữ để nói rồi nhả tay để gửi", 13.sp, color = C.inkSoft)
        if (recording && !holding) {
            Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                OutlinedButton({ huy() }) { Icon(Icons.Filled.Delete, null, Modifier.size(18.dp), tint = C.bad); Spacer(Modifier.width(6.dp)); T("Huỷ bỏ", 14.sp, FontWeight.Bold, C.bad) }
                Button({ finishAndSend() }, colors = ButtonDefaults.buttonColors(containerColor = C.brand)) { Icon(Icons.AutoMirrored.Filled.Send, null, Modifier.size(18.dp), tint = Color.White); Spacer(Modifier.width(6.dp)); T("Gửi tin thoại", 14.sp, FontWeight.Bold, Color.White) }
            }
        } else {
            Box(Modifier.size(92.dp).clip(CircleShape).background((if (dangHuy) C.bad else C.brand).copy(alpha = if (holding) .28f else .14f)).then(micGesture), contentAlignment = Alignment.Center) {
                Box(Modifier.size(68.dp).clip(CircleShape).background(if (dangHuy) C.bad else C.brand), contentAlignment = Alignment.Center) {
                    Icon(if (dangHuy) Icons.Filled.Delete else Icons.Filled.Mic, "Thu âm: chạm để thu rảnh tay, giữ để nói", Modifier.size(30.dp), tint = Color.White)
                }
            }
            if (holding) T(if (dangHuy) "Thả tay để huỷ" else "Nhả tay để gửi · kéo lên để huỷ", 12.sp, FontWeight.SemiBold, if (dangHuy) C.bad else C.inkSoft)
            else TextButton(close) { T("Đóng", 13.sp, color = C.inkSoft) }
        }
    }
}
