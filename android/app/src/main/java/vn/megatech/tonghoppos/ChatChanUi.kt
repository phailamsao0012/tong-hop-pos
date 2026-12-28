package vn.megatech.tonghoppos

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Backspace
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.Poll
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

// Tin nhắn: báo cáo vi phạm và chặn (iPhone ReportSheet, ChatStore.block), kho "Ảnh, file, link" của phòng
// (iPhone ChatMediaVaultView). Logic thuần ở ChatMore.kt (ChatChan, ChatKho).

/** Báo cáo một tin (msg) hoặc cả phòng (msg null: tin cuối của người khác). Có thể chặn luôn người gửi. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun ReportSheet(roomId: String, msg: ChatMsg?, dismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    val room = ChatStore.room(roomId)
    var reason by remember { mutableStateOf(ChatChan.LY_DO[0]) }
    var blockToo by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    val me = ChatStore.me.id
    // Người bị báo cáo: người gửi tin, hoặc người kia của phòng 1-1.
    val who = msg?.senderId?.takeIf { it != me } ?: room?.let { ChatChan.nguoiKia(it, me) }
    SafeSheet({ if (!busy) dismiss() }, rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = C.card) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                TextButton({ dismiss() }, enabled = !busy) { T("Huỷ", 14.sp) }
                T("Báo cáo", 17.sp, FontWeight.Bold, modifier = Modifier.weight(1f), align = TextAlign.Center)
                TextButton({
                    busy = true
                    scope.launch {
                        val ok = ChatStore.report(roomId, msg?.id, reason)
                        if (blockToo && who != null) ChatStore.setBlocked(who, true)
                        busy = false
                        Notice.show(ChatChan.ketQua(ok), !ok)
                        dismiss()
                    }
                }, enabled = !busy) { T(if (busy) "Đang gửi…" else "Gửi", 14.sp, FontWeight.Bold, C.brand) }
            }
            if (msg != null && msg.text.isNotEmpty()) {
                T("Tin nhắn", 12.sp, FontWeight.SemiBold, C.inkSoft)
                Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(C.cell).padding(10.dp)) { T(msg.text, 14.sp, maxLines = 4) }
            }
            T("Lý do báo cáo", 12.sp, FontWeight.SemiBold, C.inkSoft)
            ChatChan.LY_DO.forEach { r ->
                Row(Modifier.fillMaxWidth().clickable(enabled = !busy) { reason = r }, verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(reason == r, { reason = r }, enabled = !busy, colors = RadioButtonDefaults.colors(selectedColor = C.brand)); T(r, 14.sp)
                }
            }
            if (who != null && who !in ChatStore.blocked) Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                T("Chặn luôn ${ChatStore.name(who, room)}", 14.sp, modifier = Modifier.weight(1f))
                Switch(blockToo, { blockToo = it }, enabled = !busy, colors = SwitchDefaults.colors(checkedTrackColor = C.brand))
            }
            T(ChatChan.GHI_CHU, 12.sp, color = C.inkSoft)
        }
    }
}

/** Hỏi lại trước khi chặn / bỏ chặn người kia của phòng 1-1. */
@Composable fun BlockConfirm(uid: String, room: ChatRoomM?, dismiss: () -> Unit) {
    val on = uid !in ChatStore.blocked
    val ten = ChatStore.name(uid, room)
    SafeAlert(dismiss, confirmButton = {
        TextButton({ ChatStore.setBlocked(uid, on); if (on) Notice.show(ChatChan.DA_CHAN) else Notice.show("Đã bỏ chặn $ten."); dismiss() }) {
            T(if (on) "Chặn" else "Bỏ chặn", 14.sp, FontWeight.Bold, if (on) C.bad else C.brand)
        }
    }, dismissButton = { TextButton(dismiss) { T("Huỷ", 14.sp) } },
        title = { T(if (on) "Chặn tin nhắn từ $ten?" else "Bỏ chặn $ten?", 17.sp, FontWeight.Bold) },
        text = { T(if (on) "Người này sẽ không gửi tin cho bạn được. Bạn bỏ chặn lại được bất cứ lúc nào." else "Người này lại nhắn tin cho bạn được.", 14.sp, color = C.inkSoft) })
}

/** Kho "Ảnh, file, link" của phòng: 3 tab, mới nhất trước. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun MediaVaultSheet(roomId: String, dismiss: () -> Unit) {
    val ctx = LocalContext.current
    val room = ChatStore.room(roomId) ?: return
    val kho = remember(room.messages) { ChatKho.collect(room.messages) }
    var tab by remember { mutableIntStateOf(0) }
    var viewer by remember { mutableStateOf<ChatMsg?>(null) }
    SafeSheet(dismiss, rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = C.card) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            T("Ảnh, file, link", 17.sp, FontWeight.Bold, modifier = Modifier.weight(1f))
            TextButton(dismiss) { T("Đóng", 14.sp, FontWeight.SemiBold, C.brand) }
        }
        Box(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) { Segmented(tab, ChatKho.tab(kho).mapIndexed { i, s -> i to s }) { tab = it } }
        HorizontalDivider(color = C.line)
        Box(Modifier.fillMaxWidth().heightIn(min = 260.dp, max = 560.dp)) {
            when (tab) {
                0 -> if (kho.images.isEmpty()) KhoRong("Chưa có hình ảnh", "Hình ảnh gửi trong cuộc trò chuyện sẽ tự động lưu tại đây.")
                    else LazyVerticalGrid(GridCells.Fixed(3), Modifier.fillMaxWidth(), contentPadding = PaddingValues(4.dp),
                        horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        items(kho.images, key = { it.id }) { m ->
                            val f = m.file ?: return@items
                            ChatImage(m, f, Modifier.fillMaxWidth().aspectRatio(1f).clickable { viewer = m }, tile = true)
                        }
                    }
                1 -> if (kho.files.isEmpty()) KhoRong("Chưa có tài liệu / ghi âm", "Các tệp Excel, PDF, Word và tin nhắn thoại sẽ xuất hiện tại đây.")
                    else LazyColumn(Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(kho.files, key = { it.id }) { m ->
                            val f = m.file ?: return@items
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                if (f.kind == FileKind.Voice) VoiceRow(f) else FileRow(m, f)
                                T("${ChatStore.name(m.senderId, room)} · ${ChatTime.dayLabel(m.atMs, System.currentTimeMillis())}", 11.sp, color = C.inkSoft)
                            }
                        }
                    }
                else -> if (kho.links.isEmpty()) KhoRong("Chưa có liên kết", "Mọi đường dẫn web chia sẻ trong phòng sẽ được tổng hợp tại đây.")
                    else LazyColumn(Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(kho.links, key = { it.id }) { l ->
                            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable {
                                runCatching { AppLock.expectExternal(); ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(l.url))) }
                                    .onFailure { AppLock.finishExternal(); Notice.show("Máy chưa có app mở được liên kết này.", true) }
                            }.padding(6.dp), verticalAlignment = Alignment.Top) {
                                Box(Modifier.size(42.dp).clip(RoundedCornerShape(12.dp)).background(C.brand.copy(alpha = .14f)), contentAlignment = Alignment.Center) {
                                    Icon(Icons.Filled.Language, null, tint = C.brand)
                                }
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    T(l.host, 14.sp, FontWeight.Bold, C.brand, 1)
                                    T(l.url, 13.sp, maxLines = 2)
                                    T("${ChatStore.name(l.msg.senderId, room)} · ${ChatTime.dayLabel(l.msg.atMs, System.currentTimeMillis())}", 11.sp, color = C.inkSoft)
                                }
                            }
                        }
                    }
            }
        }
        Spacer(Modifier.height(16.dp))
    }
    viewer?.let { m -> ImageViewer(m) { viewer = null } }
}

@Composable private fun KhoRong(title: String, sub: String) {
    Column(Modifier.fillMaxWidth().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        T(title, 15.sp, FontWeight.SemiBold, align = TextAlign.Center); T(sub, 12.sp, color = C.inkSoft, align = TextAlign.Center)
    }
}

/** Dải báo phòng 1-1 với người mình đã chặn, thay ô nhập (máy chủ cũng không nhận tin). */
@Composable fun BlockedBar(uid: String, room: ChatRoomM, unblock: () -> Unit) {
    Row(Modifier.fillMaxWidth().background(C.card).padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        T("Bạn đã chặn ${ChatStore.name(uid, room)}.", 13.sp, color = C.inkSoft, modifier = Modifier.weight(1f))
        TextButton(unblock) { T("Bỏ chặn", 14.sp, FontWeight.Bold, C.brand) }
    }
}

/** Hình nền phòng (iPhone ChatWallpaperPicker): xem thử hai bong bóng, lưới 2 cột 6 nền. Chỉ lưu trên máy này. */
object ChatNenKho {
    var map by mutableStateOf<Map<String, String>>(emptyMap())
    private var docRoi = false
    fun doc(ctx: android.content.Context) {
        if (docRoi) return
        docRoi = true
        map = ChatNen.decode(ctx.getSharedPreferences("megatech", 0).getString(ChatNen.KEY, null))
    }
    fun dat(ctx: android.content.Context, roomId: String, nen: ChatNen) {
        map = ChatNen.dat(map, roomId, nen)
        ctx.getSharedPreferences("megatech", 0).edit().putString(ChatNen.KEY, ChatNen.encode(map)).apply()
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable fun WallpaperSheet(roomId: String, dismiss: () -> Unit) {
    val ctx = LocalContext.current
    val dangChon = ChatNen.cua(ChatNenKho.map, roomId)
    var xem by remember { mutableStateOf(dangChon) }
    SafeSheet(dismiss, rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = C.card) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            T("Hình nền cuộc trò chuyện", 17.sp, FontWeight.Bold)
            T("Chỉ đổi trên máy này, người khác không thấy.", 12.sp, color = C.inkSoft)
            // Xem thử
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(androidx.compose.ui.graphics.Color(xem.mau(Theme.dark))).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.clip(RoundedCornerShape(14.dp)).background(C.card).padding(horizontal = 12.dp, vertical = 8.dp)) { T("Chào cả nhóm, số hôm nay đã lên.", 13.sp) }
                Box(Modifier.align(Alignment.End).clip(RoundedCornerShape(14.dp)).background(C.brandSoft).padding(horizontal = 12.dp, vertical = 8.dp)) { T("Em xem rồi ạ.", 13.sp) }
            }
            xem.let { n -> T(n.ten, 13.sp, FontWeight.SemiBold, C.inkSoft) }
            ChatNen.entries.chunked(2).forEach { hang ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    hang.forEach { n ->
                        val chon = n == xem
                        Column(Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).background(if (chon) C.brandSoft else C.cell).clickable { xem = n }.padding(8.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Box(Modifier.fillMaxWidth().height(56.dp).clip(RoundedCornerShape(10.dp)).background(androidx.compose.ui.graphics.Color(n.mau(Theme.dark))))
                            T(n.ten, 12.sp, if (chon) FontWeight.Bold else FontWeight.Normal, if (chon) C.brand else C.ink, 1)
                        }
                    }
                    if (hang.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            Button({ ChatNenKho.dat(ctx, roomId, xem); dismiss() }, Modifier.fillMaxWidth(), enabled = xem != dangChon,
                colors = ButtonDefaults.buttonColors(containerColor = C.brand)) { Text("Dùng hình nền này") }
        }
    }
}

/** Lượt bình chọn, như iPhone pollVotes: giữ trên máy trong lần chạy này (máy chủ chưa lưu lượt bầu). */
object ChatBau {
    var votes by mutableStateOf<Map<String, Map<Int, Set<String>>>>(emptyMap())
    fun bau(pollId: String, idx: Int) { votes = votes + (pollId to ChatRich.bau(votes[pollId].orEmpty(), idx, ChatStore.me.id)) }
}

@Composable fun StickerView(s: ChatRich.Sticker) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(s.emoji, fontSize = 56.sp)
        if (s.nhan.isNotEmpty()) Box(Modifier.clip(RoundedCornerShape(10.dp)).background(C.card.copy(alpha = .9f)).padding(horizontal = 8.dp, vertical = 3.dp)) { T(s.nhan, 12.sp, FontWeight.SemiBold) }
    }
}

@Composable fun PollCard(p: ChatRich.Poll, time: String) {
    val v = ChatBau.votes[p.id].orEmpty()
    val me = ChatStore.me.id
    Column(Modifier.width(260.dp).clip(RoundedCornerShape(14.dp)).background(C.card).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.Poll, null, Modifier.size(15.dp), tint = C.brand); Spacer(Modifier.width(6.dp))
            T("Bình chọn nhóm", 12.sp, FontWeight.SemiBold, C.brand, modifier = Modifier.weight(1f))
            T("${ChatRich.tong(v)} lượt", 11.sp, FontWeight.SemiBold, C.inkSoft)
        }
        T(p.cauHoi, 15.sp, FontWeight.Bold)
        p.luaChon.forEachIndexed { i, opt ->
            val nguoi = v[i].orEmpty()
            val cua = me in nguoi
            val tl = ChatRich.tiLe(v, i)
            Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(C.cell).clickable { ChatBau.bau(p.id, i) }) {
                Box(Modifier.matchParentSize()) { Box(Modifier.fillMaxHeight().fillMaxWidth(tl).background(C.brand.copy(alpha = if (cua) .22f else .11f))) }
                Row(Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(if (cua) Icons.Filled.CheckCircle else Icons.Filled.RadioButtonUnchecked, null, Modifier.size(16.dp), tint = if (cua) C.brand else C.inkSoft)
                    Spacer(Modifier.width(8.dp))
                    T(opt, 13.sp, if (cua) FontWeight.SemiBold else FontWeight.Normal, C.ink, 1, Modifier.weight(1f))
                    T("${nguoi.size}", 12.sp, FontWeight.Bold, if (cua) C.brand else C.inkSoft)
                }
            }
        }
        T("Chạm vào phương án để bình chọn · $time", 11.sp, color = C.inkSoft)
    }
}

/** Khay dưới ô nhập (iPhone stickerAndEmojiDrawer): tab Nhãn dán nhanh và Emoji. */
@Composable fun StickerDrawer(onSticker: (String) -> Unit, onEmoji: (String) -> Unit, onBack: () -> Unit) {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    var ganDay by remember { mutableStateOf(listOf<String>()) }
    Column(Modifier.fillMaxWidth().height(256.dp)) {
        HorizontalDivider(color = C.line)
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("Nhãn dán nhanh", "Emoji").forEachIndexed { i, ten ->
                Box(Modifier.clip(RoundedCornerShape(50)).background(if (tab == i) C.brandSoft else androidx.compose.ui.graphics.Color.Transparent).clickable { tab = i }.padding(horizontal = 12.dp, vertical = 6.dp)) {
                    T(ten, 13.sp, FontWeight.Bold, if (tab == i) C.brand else C.inkSoft)
                }
            }
            Spacer(Modifier.weight(1f))
            if (tab == 1) IconButton(onBack) { Icon(Icons.AutoMirrored.Filled.Backspace, "Xoá", tint = C.inkSoft) }
        }
        if (tab == 0) LazyVerticalGrid(GridCells.Fixed(4), Modifier.fillMaxSize(), contentPadding = PaddingValues(12.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(ChatRich.NHAN_DAN) { (e, nhan) ->
                Column(Modifier.fillMaxWidth().heightIn(min = 88.dp).clip(RoundedCornerShape(14.dp)).background(C.cell).clickable { onSticker(ChatRich.sticker(e, nhan)) }.padding(6.dp),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    Text(e, fontSize = 34.sp)
                    T(nhan, 11.sp, FontWeight.SemiBold, C.ink, 2, Modifier.fillMaxWidth(), align = TextAlign.Center)
                }
            }
        } else LazyVerticalGrid(GridCells.Fixed(8), Modifier.fillMaxSize(), contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp)) {
            val ds = (ganDay + ChatRich.EMOJI).distinct()
            items(ds) { e ->
                Box(Modifier.aspectRatio(1f).clip(RoundedCornerShape(8.dp)).clickable { onEmoji(e); ganDay = (listOf(e) + ganDay).distinct().take(8) }, contentAlignment = Alignment.Center) { Text(e, fontSize = 26.sp) }
            }
        }
    }
}

/** Tạo bình chọn: câu hỏi và 2 đến 6 phương án. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun PollCreateSheet(dismiss: () -> Unit, send: (String) -> Unit) {
    var hoi by remember { mutableStateOf("") }
    val chon = remember { mutableStateListOf("", "") }
    SafeSheet(dismiss, rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = C.card) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            T("Tạo bình chọn", 17.sp, FontWeight.Bold)
            OutlinedTextField(hoi, { hoi = it.take(200) }, Modifier.fillMaxWidth(), label = { Text("Câu hỏi") })
            chon.forEachIndexed { i, v ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(v, { chon[i] = it.take(80) }, Modifier.weight(1f), singleLine = true, label = { Text("Phương án ${i + 1}") })
                    if (chon.size > 2) IconButton({ chon.removeAt(i) }) { Icon(Icons.Filled.Close, "Bỏ phương án", tint = C.inkSoft) }
                }
            }
            if (chon.size < ChatRich.TOI_DA_LUA_CHON) TextButton({ chon.add("") }) { Text("+ Thêm phương án") }
            T("Mọi người chạm vào phương án để bình chọn, chọn được nhiều phương án.", 12.sp, color = C.inkSoft)
            Button({ send(ChatRich.poll("p${System.currentTimeMillis()}", hoi, chon.toList())); dismiss() }, Modifier.fillMaxWidth(),
                enabled = ChatRich.taoDuoc(hoi, chon), colors = ButtonDefaults.buttonColors(containerColor = C.brand)) { Text("Gửi bình chọn") }
        }
    }
}
