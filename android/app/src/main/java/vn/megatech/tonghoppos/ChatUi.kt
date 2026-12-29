package vn.megatech.tonghoppos

import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaPlayer
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Forward
import androidx.compose.material.icons.automirrored.filled.InsertDriveFile
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material.icons.automirrored.filled.Reply
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.foundation.interaction.collectIsDraggedAsState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

// Tin nhắn nội bộ (Đợt 3): danh sách phòng và phòng chat, theo iPhone Chat/ChatList.swift, ChatRoom.swift, BaoCaoCard.swift.

/** Đang mở phòng chat thì ẩn thanh dưới (như iPhone), để ô nhập nằm sát bàn phím. */
object BarState { var hidden by mutableIntStateOf(0) }

private val ZaloBlue = Color(0xFF0068FF)
private val Mine get() = if (Theme.dark) Color(0xFF1F4B3A) else Color(0xFFDDF4E7)
private val Theirs get() = C.card

// ---------- Danh sách phòng ----------

@OptIn(ExperimentalMaterial3Api::class, ExperimentalFoundationApi::class)
@Composable fun ChatListScreen() {
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val owner = LocalLifecycleOwner.current
    LaunchedEffect(Unit) {
        ChatStore.load()
        var first = true
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { if (!first) ChatStore.foreground(); first = false }
    }
    var q by rememberSaveable { mutableStateOf("") }
    var filter by rememberSaveable { mutableStateOf(ChatRules.Filter.All) }
    var refreshing by remember { mutableStateOf(false) }
    var newGroup by remember { mutableStateOf(false) }
    HideMoney.load()
    var soan by remember { mutableStateOf(false) }
    var danhBa by remember { mutableStateOf(false) }
    val timFocus = remember { FocusRequester() }
    // 29/12: chép theo iPhone bản 32 (ChatList): nền NenTren, tên trang 30 chữ mực, nút tìm tròn trắng; danh sách trong thẻ trắng bo góc;
    // viên "Soạn tin" nổi góc dưới (menu: Tạo nhóm mới, Lọc hội thoại & tin nhắn) thay nút tạo nhóm ở đầu trang.
    Box(Modifier.fillMaxSize()) {
        NenTren()
        Column(Modifier.fillMaxSize()) {
            Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 16.dp).padding(top = 10.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                T("Tin nhắn", 30.sp, FontWeight.Bold, P.ink, 1, Modifier.weight(1f))
                if (ChatStore.demo) Tag("Số ảo", Tone.Orange)
                if (!ChatStore.demo && ChatStore.loaded) { Spacer(Modifier.width(8.dp)); Box(Modifier.size(8.dp).clip(CircleShape).background(if (ChatStore.connected) C.good else C.gray)) }
                Spacer(Modifier.width(8.dp))
                // 29/12: chép theo iPhone bản 32: Tìm và Danh bạ chung một viên trắng.
                val vien = CircleShape
                Row(Modifier.height(44.dp).bongNhe(vien).clip(vien).background(P.card).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(46.dp, 44.dp).clickable { nav.push(Screen.Search) }.semantics { contentDescription = "Tìm kiếm" }, contentAlignment = Alignment.Center) {
                        Icon(Icons.Filled.Search, null, Modifier.size(21.dp), tint = P.ink)
                    }
                    Box(Modifier.size(46.dp, 44.dp).clickable { danhBa = true }.semantics { contentDescription = "Danh bạ công ty" }, contentAlignment = Alignment.Center) {
                        Icon(Icons.Filled.Contacts, null, Modifier.size(21.dp), tint = P.ink)
                    }
                }
            }
            if (danhBa) DanhBaSheet { danhBa = false }
            if (newGroup) NewGroupSheet({ newGroup = false }) { id -> newGroup = false; if (id != null) nav.push(Screen.ChatRoom(id)) else Notice.show(ChatStore.problem ?: "Chưa tạo được nhóm.", true) }
            when {
                ChatStore.needRules -> { RulesGate { scope.launch { ChatStore.acceptRules() } }; return@Column }
                ChatStore.loading && ChatStore.rooms.isEmpty() -> { Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) { repeat(5) { Skeleton(64.dp) } }; return@Column }
            }
            Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SearchBox(q, "Tìm phòng, tin nhắn", Modifier.fillMaxWidth().focusRequester(timFocus), onChange = { q = it }, onSubmit = {})
                ChipRow {
                    ChatRules.Filter.entries.forEach { f ->
                        Chip(f.label, filter == f, badge = if (f == ChatRules.Filter.Unread) ChatStore.unreadTotal.takeIf { it > 0 } else null) { filter = f }
                    }
                }
                ChatStore.problem?.let { ErrorLine(it) }
            }
            val list = ChatRules.filter(ChatStore.rooms, filter, q, ChatStore.me.id) { ChatStore.name(it) }
            PullToRefreshBox(refreshing, { scope.launch { refreshing = true; if (ChatStore.loaded) ChatStore.refreshAll() else ChatStore.load(force = true); refreshing = false } }, Modifier.fillMaxSize()) {
                // Chừa lề đáy cho viên "Soạn tin" nổi, không che dòng cuối.
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 100.dp)) {
                    if (list.isEmpty()) item {
                        Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(P.card)) {
                            T(if (!ChatStore.loaded) "Kéo xuống để tải lại." else if (q.isNotBlank()) "Không có phòng nào khớp \"$q\"." else "Chưa có cuộc trò chuyện nào.",
                                13.sp, color = P.muted, modifier = Modifier.fillMaxWidth().padding(32.dp), align = TextAlign.Center)
                        }
                    }
                    itemsIndexed(list, key = { _, r -> r.id }) { i, r ->
                        val top = if (i == 0) 20.dp else 0.dp
                        val bottom = if (i == list.lastIndex) 20.dp else 0.dp
                        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(topStart = top, topEnd = top, bottomStart = bottom, bottomEnd = bottom)).background(P.card)) {
                            RoomRow(r) { nav.push(Screen.ChatRoom(r.id)) }
                            if (i < list.lastIndex) Box(Modifier.padding(start = 78.dp).fillMaxWidth().height(1.dp).background(P.vien))
                        }
                    }
                }
            }
        }
        if (ChatStore.loaded && !ChatStore.needRules) Box(Modifier.align(Alignment.BottomEnd).padding(end = 16.dp, bottom = 30.dp)) {
            val shape = CircleShape
            Row(Modifier.height(56.dp).shadow(12.dp, shape, clip = false, ambientColor = P.brand.copy(alpha = .32f), spotColor = P.brand.copy(alpha = .32f))
                .clip(shape).background(P.brand).clickable(role = androidx.compose.ui.semantics.Role.Button) { soan = true }
                .semantics { contentDescription = "Soạn tin" }.padding(horizontal = 22.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.Edit, null, Modifier.size(20.dp), tint = Color.White); Spacer(Modifier.width(8.dp))
                T("Soạn tin", 17.sp, FontWeight.Bold, Color.White, 1)
            }
            DropdownMenu(soan, { soan = false }) {
                DropdownMenuItem({ T("Tạo nhóm mới", 14.sp) }, { soan = false; newGroup = true }, leadingIcon = { Icon(Icons.Filled.GroupAdd, null) })
                DropdownMenuItem({ T("Danh bạ nội bộ", 14.sp) }, { soan = false; danhBa = true }, leadingIcon = { Icon(Icons.Filled.ContactPage, null) })
                DropdownMenuItem({ T("Lọc hội thoại & tin nhắn", 14.sp) }, { soan = false; runCatching { timFocus.requestFocus() } }, leadingIcon = { Icon(Icons.Filled.FilterList, null) })
            }
        }
    }
}

@Composable private fun RulesGate(accept: () -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Panel {
            T("Nội quy nhắn tin nội bộ", 17.sp, FontWeight.Bold)
            listOf(
                "Chỉ trao đổi việc công ty, lịch sự với đồng nghiệp.",
                "Không gửi số điện thoại, địa chỉ khách ra ngoài. Thẻ khách trong app luôn che số.",
                "Tin nhắn thu hồi được trong 24 giờ. Bị báo cáo vi phạm thì quản trị xem lại.",
            ).forEach { Row { T("•  ", 13.sp); T(it, 13.sp, color = C.inkSoft) } }
        }
        PrimaryButton("Tôi đồng ý", Icons.Filled.Check, onClick = accept)
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable private fun RoomRow(r: ChatRoomM, open: () -> Unit) {
    var menu by remember { mutableStateOf(false) }
    val now = System.currentTimeMillis()
    val title = ChatStore.title(r)
    Box {
        Row(Modifier.fillMaxWidth().combinedClickable(onClick = open, onLongClick = { menu = true }).padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            RoomAvatar(r, title, 50.dp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (r.pinnedRoom) { Icon(Icons.Filled.PushPin, "Đã ghim", Modifier.size(13.dp), tint = C.inkSoft); Spacer(Modifier.width(3.dp)) }
                    T(title, 15.sp, if (r.unread > 0) FontWeight.Bold else FontWeight.SemiBold, C.ink, 1, Modifier.weight(1f))
                    T(ChatTime.listLabel(r.lastAt, now), 11.sp, color = if (r.unread > 0 && !r.muted) C.ink else C.inkSoft)
                }
                Spacer(Modifier.height(2.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    val typing = r.typing.firstOrNull()
                    T(if (typing != null) "${ChatStore.name(typing, r)} đang soạn tin…" else ChatText.preview(r.messages.lastOrNull(), ChatStore.me.id, HideMoney.on, { ChatStore.name(it, r) }, r.kind == ChatKind.Group),
                        13.sp, if (r.unread > 0) FontWeight.SemiBold else FontWeight.Normal, if (typing != null) C.brand else if (r.unread > 0) C.ink else C.inkSoft, 1, Modifier.weight(1f))
                    if (r.muted) Icon(Icons.Filled.NotificationsOff, "Đã tắt thông báo", Modifier.padding(start = 4.dp).size(14.dp), tint = C.gray)
                    if (r.unread > 0) {
                        Spacer(Modifier.width(6.dp))
                        Box(Modifier.clip(CircleShape).background(if (r.muted) C.gray else C.bad).padding(horizontal = 6.dp, vertical = 1.dp)) { T(if (r.unread > 99) "99+" else "${r.unread}", 11.sp, FontWeight.Bold, Color.White) }
                    }
                }
            }
        }
        DropdownMenu(menu, { menu = false }) {
            DropdownMenuItem({ T(if (r.pinnedRoom) "Bỏ ghim" else "Ghim lên đầu", 14.sp) }, { menu = false; ChatStore.togglePinRoom(r.id) }, leadingIcon = { Icon(Icons.Filled.PushPin, null) })
            DropdownMenuItem({ T(if (r.muted) "Bật thông báo" else "Tắt thông báo", 14.sp) }, { menu = false; ChatStore.toggleMute(r.id) }, leadingIcon = { Icon(if (r.muted) Icons.Filled.Notifications else Icons.Filled.NotificationsOff, null) })
            if (r.unread > 0) DropdownMenuItem({ T("Đánh dấu đã đọc", 14.sp) }, { menu = false; ChatStore.markRead(r.id) }, leadingIcon = { Icon(Icons.Filled.DoneAll, null) })
            else DropdownMenuItem({ T("Đánh dấu chưa đọc", 14.sp) }, { menu = false; ChatStore.markUnread(r.id) }, leadingIcon = { Icon(Icons.Filled.MarkChatUnread, null) })
        }
    }
}

@Composable fun RoomAvatar(r: ChatRoomM, title: String, size: androidx.compose.ui.unit.Dp) {
    when (r.kind) {
        ChatKind.Bot -> Box(Modifier.size(size).clip(CircleShape).background(C.brandSoft), contentAlignment = Alignment.Center) {
            Icon(when { r.bot == "sale" -> Icons.Filled.Phone; r.bot == "cskh" -> Icons.Filled.HeadsetMic; r.bot == "mkt" -> Icons.Filled.Campaign
                r.bot == "vandon" -> Icons.Filled.LocalShipping; r.bot == "viec" -> Icons.Filled.Checklist; else -> Icons.Filled.SmartToy }, null, Modifier.size(size * .5f), tint = C.brand)
        }
        ChatKind.Group -> Box(Modifier.size(size).clip(CircleShape).background(C.blue.copy(alpha = .14f)), contentAlignment = Alignment.Center) {
            Icon(Icons.Filled.Groups, null, Modifier.size(size * .52f), tint = C.blue)
        }
        ChatKind.Direct -> Box {
            Avatar(title, size)
            if (r.peerOnline == true) Box(Modifier.align(Alignment.BottomEnd).size(12.dp).clip(CircleShape).background(C.card).padding(2.dp).clip(CircleShape).background(Color(0xFF22C55E)))
        }
    }
}

// ---------- Phòng chat ----------

@OptIn(ExperimentalFoundationApi::class)
@Composable fun ChatRoomScreen(roomId: String) {
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val keyboard = LocalSoftwareKeyboardController.current
    val focus = LocalFocusManager.current
    DisposableEffect(roomId) {
        BarState.hidden++; ChatStore.visibleRoomId = roomId
        onDispose { BarState.hidden--; if (ChatStore.visibleRoomId == roomId) ChatStore.visibleRoomId = null }
    }
    val room = ChatStore.room(roomId)
    if (room == null) { SubPage("Tin nhắn") { T("Phòng này không còn.", 14.sp, color = C.inkSoft) }; return }
    val me = ChatStore.me.id
    // Vạch "Tin chưa đọc": tính một lần lúc mở phòng.
    val markerId = remember(roomId) { ChatRules.unreadMarker(room.messages, room.unread, me)?.let { room.messages[it].id } }
    LaunchedEffect(roomId) { ChatStore.open(roomId); ChatStore.markRead(roomId) }
    LaunchedEffect(room.messages.size) { if (room.unread > 0) ChatStore.markRead(roomId) }

    var reply by remember(roomId) { mutableStateOf<ChatMsg?>(null) }
    var action by remember { mutableStateOf<ChatMsg?>(null) }
    var viewer by remember { mutableStateOf<ChatMsg?>(null) }
    var forwarding by remember { mutableStateOf<ChatMsg?>(null) }
    var members by remember { mutableStateOf(false) }
    var voice by remember(roomId) { mutableStateOf(false) }
    // Báo cáo: Pair(tin hoặc null = cả phòng). Chặn: người kia của phòng 1-1.
    var reporting by remember { mutableStateOf(false) }
    var reportMsg by remember { mutableStateOf<ChatMsg?>(null) }
    var blockAsk by remember { mutableStateOf<String?>(null) }
    var vault by remember { mutableStateOf(false) }
    var nenSheet by remember { mutableStateOf(false) }
    val ctxNen = LocalContext.current
    LaunchedEffect(Unit) { ChatNenKho.doc(ctxNen) }
    val nen = ChatNen.cua(ChatNenKho.map, roomId)
    val peer = ChatChan.nguoiKia(room, me)
    val list = room.messages
    val listState = rememberLazyListState()
    // Tin mới (của mình hoặc khi đang ở cuối) thì cuộn về tin cuối; danh sách đảo chiều nên tin cuối là mục 0.
    LaunchedEffect(list.lastOrNull()?.id) { if (listState.firstVisibleItemIndex <= 2 || list.lastOrNull()?.senderId == me) listState.animateScrollToItem(0) }
    // Kéo tay trên danh sách thì cất bàn phím. Mac kiểm 28/12: nestedScroll gắn trên chính LazyColumn không nhận cuộn của nó,
    // nên nghe trạng thái kéo của danh sách.
    val dangKeo by listState.interactionSource.collectIsDraggedAsState()
    LaunchedEffect(dangKeo) { if (dangKeo) { keyboard?.hide(); focus.clearFocus() } }
    // Gần tới tin cũ nhất thì tải trang cũ hơn.
    val nearTop by remember { derivedStateOf { listState.layoutInfo.visibleItemsInfo.lastOrNull()?.index?.let { it >= listState.layoutInfo.totalItemsCount - 3 } ?: false } }
    LaunchedEffect(nearTop, room.more) { if (nearTop && room.more) ChatStore.open(roomId, older = true) }

    val title = ChatStore.title(room)
    Column(Modifier.fillMaxSize().background(C.cream).imePadding().navigationBarsPadding()) {
        // Thanh đầu
        Row(Modifier.fillMaxWidth().background(C.card).statusBarsPadding().padding(horizontal = 4.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton({ nav.pop() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Quay lại", tint = C.ink) }
            RoomAvatar(room, title, 36.dp)
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                T(title, 16.sp, FontWeight.Bold, C.ink, 1)
                val sub = when {
                    room.typing.isNotEmpty() -> "${ChatStore.name(room.typing.first(), room)} đang soạn tin…"
                    room.kind == ChatKind.Bot -> "Tin tự động · chỉ đọc"
                    room.kind == ChatKind.Direct -> if (room.peerOnline == true) "Đang hoạt động" else ""
                    else -> "${room.memberIds.size} thành viên"
                }
                if (sub.isNotEmpty()) T(sub, 12.sp, color = if (room.typing.isNotEmpty()) C.brand else C.inkSoft, maxLines = 1)
            }
            var menu by remember { mutableStateOf(false) }
            Box {
                IconButton({ menu = true }) { Icon(Icons.Filled.MoreVert, "Thêm", tint = C.ink) }
                DropdownMenu(menu, { menu = false }) {
                    DropdownMenuItem({ T(if (room.muted) "Bật thông báo" else "Tắt thông báo", 14.sp) }, { menu = false; ChatStore.toggleMute(roomId) })
                    DropdownMenuItem({ T(if (room.pinnedRoom) "Bỏ ghim phòng" else "Ghim phòng lên đầu", 14.sp) }, { menu = false; ChatStore.togglePinRoom(roomId) })
                    if (room.kind == ChatKind.Group) DropdownMenuItem({ T("Thành viên (${room.memberIds.size})", 14.sp) }, { menu = false; members = true })
                    DropdownMenuItem({ T("Ảnh, file, link đã gửi", 14.sp) }, { menu = false; vault = true })
                    DropdownMenuItem({ T("Hình nền cuộc trò chuyện", 14.sp) }, { menu = false; nenSheet = true })
                    if (peer != null) DropdownMenuItem({ T(if (peer in ChatStore.blocked) "Bỏ chặn ${ChatStore.name(peer, room)}" else "Chặn tin nhắn từ ${ChatStore.name(peer, room)}", 14.sp, color = if (peer in ChatStore.blocked) C.ink else C.bad) },
                        { menu = false; blockAsk = peer })
                    if (ChatChan.phongBaoCaoDuoc(room)) DropdownMenuItem({ T("Báo cáo vi phạm", 14.sp, color = C.bad) }, { menu = false; reportMsg = null; reporting = true })
                }
            }
        }
        // Tin đang ghim
        room.messages.lastOrNull { it.pinned && !it.recalled }?.let { p ->
            Row(Modifier.fillMaxWidth().background(C.card).padding(horizontal = 14.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.PushPin, null, Modifier.size(14.dp), tint = ZaloBlue); Spacer(Modifier.width(6.dp))
                T(ChatText.preview(p, "", HideMoney.on, { ChatStore.name(it, room) }, false), 12.sp, color = C.inkSoft, maxLines = 1)
            }
        }
        HorizontalDivider(color = C.line)
        ChatStore.problem?.let { Box(Modifier.padding(horizontal = 12.dp, vertical = 4.dp)) { ErrorLine(it) } }
        Box(Modifier.weight(1f).fillMaxWidth().background(Color(nen.mau(Theme.dark)))) {
            val shown = list.asReversed()
            LazyColumn(Modifier.fillMaxSize(), state = listState, reverseLayout = true, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp)) {
                items(shown.size, key = { shown[it].id }) { ri ->
                    val i = list.size - 1 - ri
                    val m = list[i]
                    Column {
                        if (ChatRules.newDay(list, i)) DaySep(ChatTime.dayLabel(m.atMs, System.currentTimeMillis()))
                        if (m.id == markerId) UnreadSep()
                        MessageRow(room, list, i, onLong = { if (!m.recalled || m.state == MsgState.Failed) action = m }, onImage = { viewer = m }, onForward = { forwarding = m },
                            onReplyTap = { id -> val k = list.indexOfFirst { it.id == id }; if (k >= 0) scope.launch { listState.animateScrollToItem(list.size - 1 - k) } })
                    }
                }
                if (room.more) item { Box(Modifier.fillMaxWidth().padding(8.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp, color = C.brand) } }
            }
            val atBottom by remember { derivedStateOf { listState.firstVisibleItemIndex <= 1 } }
            if (!atBottom) SmallFloatingActionButton({ scope.launch { listState.animateScrollToItem(0) } }, Modifier.align(Alignment.BottomEnd).padding(12.dp), containerColor = C.card) {
                Icon(Icons.Filled.KeyboardArrowDown, "Xuống tin mới nhất", tint = C.brand)
            }
        }
        if (peer != null && peer in ChatStore.blocked) BlockedBar(peer, room) { ChatStore.setBlocked(peer, false); Notice.show("Đã bỏ chặn ${ChatStore.name(peer, room)}.") }
        else if (room.canType && voice) VoiceDrawer({ voice = false }) { out -> ChatStore.send(roomId, "", reply?.id, out); reply = null }
        else if (room.canType) Composer(room, reply, { reply = null }, onMic = { keyboard?.hide(); focus.clearFocus(); voice = true }) { text, out ->
            ChatStore.send(roomId, text, reply?.id, out); reply = null
        } else Box(Modifier.fillMaxWidth().background(C.card).padding(14.dp), contentAlignment = Alignment.Center) { T("Phòng tin tự động, không nhắn vào được.", 12.sp, color = C.inkSoft) }
    }

    action?.let { m -> MessageActions(room, m, onDismiss = { action = null }, onReply = { reply = m; action = null }, onForward = { action = null; forwarding = m },
        onReport = { action = null; reportMsg = m; reporting = true }) }
    if (reporting) ReportSheet(roomId, reportMsg) { reporting = false; reportMsg = null }
    blockAsk?.let { uid -> BlockConfirm(uid, room) { blockAsk = null } }
    if (vault) MediaVaultSheet(roomId) { vault = false }
    if (nenSheet) WallpaperSheet(roomId) { nenSheet = false }
    forwarding?.let { m ->
        val report = (m.card as? ChatCard.Zbs)?.baoCao
        ForwardSheet(1, if (m.card is ChatCard.Zbs) report ?: BaoCao("", null, "", null, emptyList(), null, emptyList()) else null, { forwarding = null }) { ids, muc, note ->
            forwarding = null
            scope.launch {
                val hong = if (m.card is ChatCard.Zbs) ids.count { !ChatStore.forwardReport(m, it, muc, note) } else ChatStore.forward(listOf(m), ids, roomId)
                Notice.show(if (hong == 0) "Đã chuyển tiếp tới ${ids.size} phòng." else ChatForward.failText(hong), hong > 0)
            }
        }
    }
    if (members) MembersSheet(roomId, { members = false }) { members = false; nav.pop() }
    viewer?.let { m -> ImageViewer(m) { viewer = null } }
}

@Composable private fun DaySep(label: String) {
    Box(Modifier.fillMaxWidth().padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
        Box(Modifier.clip(CircleShape).background(C.line).padding(horizontal = 10.dp, vertical = 3.dp)) { T(label, 11.sp, FontWeight.SemiBold, C.inkSoft) }
    }
}
@Composable private fun UnreadSep() {
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        HorizontalDivider(Modifier.weight(1f), color = ZaloBlue.copy(alpha = .4f)); T("  Tin chưa đọc  ", 11.sp, FontWeight.Bold, ZaloBlue); HorizontalDivider(Modifier.weight(1f), color = ZaloBlue.copy(alpha = .4f))
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable private fun MessageRow(room: ChatRoomM, list: List<ChatMsg>, i: Int, onLong: () -> Unit, onImage: () -> Unit, onForward: () -> Unit, onReplyTap: (String) -> Unit) {
    val m = list[i]
    val me = ChatStore.me.id
    val mine = m.senderId == me
    val showName = ChatRules.showSender(list, i, room, me)
    val wideCard = m.card is ChatCard.Zbs
    val rich = remember(m.text, m.file, m.card) { if (m.file == null && m.card == null && !m.recalled) ChatRich.parse(m.text) else null }
    Row(Modifier.fillMaxWidth().padding(top = if (showName) 8.dp else 2.dp), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start, verticalAlignment = Alignment.Bottom) {
        if (!mine && room.kind != ChatKind.Bot) {
            if (showName || room.kind == ChatKind.Direct && ChatRules.newDay(list, i)) Avatar(ChatStore.name(m.senderId, room), 30.dp) else Spacer(Modifier.width(30.dp))
            Spacer(Modifier.width(6.dp))
        }
        Column(Modifier.then(if (wideCard) Modifier.fillMaxWidth() else Modifier.widthIn(max = 300.dp)), horizontalAlignment = if (mine) Alignment.End else Alignment.Start) {
            if (showName && room.kind == ChatKind.Group) T(ChatStore.name(m.senderId, room), 11.sp, FontWeight.SemiBold, C.inkSoft, 1, Modifier.padding(start = 4.dp, bottom = 2.dp))
            val shape = RoundedCornerShape(16.dp)
            val bubbleMod = Modifier.clip(shape).combinedClickable(onClick = { if (m.state == MsgState.Failed) onLong() }, onLongClick = onLong)
            when {
                m.recalled -> Box(bubbleMod.border(1.dp, C.line, shape).padding(horizontal = 12.dp, vertical = 8.dp)) { T("Tin nhắn đã thu hồi", 13.sp, color = C.gray) }
                m.card is ChatCard.Zbs -> Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End) {
                    Box(bubbleMod) { ZbsCardView(m.card, ChatTime.hm(m.atMs)) }
                    // C8: thẻ báo cáo có nút Chuyển tiếp riêng (chọn mục, thêm lời nhắn).
                    if (ChatForward.can(m)) TextButton(onForward) { Icon(Icons.AutoMirrored.Filled.Forward, null, Modifier.size(16.dp), tint = ZaloBlue); Spacer(Modifier.width(4.dp)); T("Chuyển tiếp", 12.sp, FontWeight.SemiBold, ZaloBlue) }
                }
                rich is ChatRich.Sticker -> Column(bubbleMod.padding(4.dp), horizontalAlignment = if (mine) Alignment.End else Alignment.Start) {
                    StickerView(rich); T(ChatTime.hm(m.atMs), 10.sp, color = C.gray)
                }
                rich is ChatRich.Poll -> Box(bubbleMod) { PollCard(rich, ChatTime.hm(m.atMs)) }
                rich is ChatRich.NhacHen -> Box(bubbleMod) { NhacHenCard(rich, ChatTime.hm(m.atMs)) }
                rich is ChatRich.DanhThiep -> Box(bubbleMod) { DanhThiepCard(rich, ChatTime.hm(m.atMs)) }
                rich is ChatRich.BaoCaoPos -> Box(bubbleMod) { BaoCaoPosCard(rich, ChatTime.hm(m.atMs)) }
                else -> Column(bubbleMod.background(if (mine) Mine else Theirs).border(1.dp, if (mine) Color.Transparent else C.line, shape).padding(if (m.file?.kind == FileKind.Image && m.text.isEmpty()) 3.dp else 10.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    m.replyTo?.let { rid -> list.firstOrNull { it.id == rid }?.let { q -> QuoteBox(q, room) { onReplyTap(rid) } } }
                    m.file?.let { f -> when (f.kind) {
                        FileKind.Image -> ChatImage(m, f, Modifier.clickable { onImage() })
                        FileKind.Voice -> VoiceRow(f)
                        FileKind.File -> FileRow(m, f)
                    } }
                    when (val c = m.card) {
                        is ChatCard.Khach -> KhachCard(c)
                        is ChatCard.Don -> DonCard(c)
                        else -> {}
                    }
                    if (m.text.isNotEmpty()) T(m.text, 15.sp, color = C.ink)
                    if (m.file?.kind != FileKind.Image || m.text.isNotEmpty()) T(ChatTime.hm(m.atMs), 10.sp, color = C.gray)
                }
            }
            if (m.reactions.isNotEmpty()) ReactionPills(m, room)
            if (mine) StateLine(m, room, list, i)
        }
    }
}

@Composable private fun StateLine(m: ChatMsg, room: ChatRoomM, list: List<ChatMsg>, i: Int) {
    val lastMine = list.subList(i + 1, list.size).none { it.senderId == m.senderId }
    when {
        m.state == MsgState.Failed -> Row(Modifier.padding(top = 2.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.ErrorOutline, null, Modifier.size(13.dp), tint = C.bad); Spacer(Modifier.width(3.dp)); T("Gửi lỗi · Bấm để thử lại", 11.sp, FontWeight.SemiBold, C.bad)
        }
        !lastMine -> {}
        m.state == MsgState.Sending -> T("Đang gửi…", 11.sp, color = C.gray, modifier = Modifier.padding(top = 2.dp))
        m.state == MsgState.Seen -> T(if (room.kind == ChatKind.Direct) "Đã xem" else "Đã xem · ${m.seenBy}", 11.sp, color = C.gray, modifier = Modifier.padding(top = 2.dp))
        else -> T("Đã gửi", 11.sp, color = C.gray, modifier = Modifier.padding(top = 2.dp))
    }
}

@Composable private fun ReactionPills(m: ChatMsg, room: ChatRoomM) {
    Row(Modifier.padding(top = 2.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        m.reactions.forEach { (e, who) ->
            val minePick = ChatStore.me.id in who
            Row(Modifier.clip(CircleShape).background(if (minePick) C.brandSoft else C.card).border(1.dp, C.line, CircleShape).clickable { ChatStore.toggleReaction(room.id, m.id, e) }.padding(horizontal = 6.dp, vertical = 1.dp),
                verticalAlignment = Alignment.CenterVertically) { T(e, 12.sp); if (who.size > 1) T(" ${who.size}", 11.sp, FontWeight.SemiBold, C.inkSoft) }
        }
    }
}

@Composable private fun QuoteBox(q: ChatMsg, room: ChatRoomM, onTap: () -> Unit) {
    Row(Modifier.clip(RoundedCornerShape(8.dp)).background(C.cell).clickable { onTap() }.height(IntrinsicSize.Min).padding(end = 8.dp)) {
        Box(Modifier.width(3.dp).fillMaxHeight().background(ZaloBlue))
        Column(Modifier.padding(start = 6.dp, top = 4.dp, bottom = 4.dp)) {
            T(ChatStore.name(q.senderId, room), 11.sp, FontWeight.Bold, C.ink, 1)
            T(ChatText.preview(q, "", HideMoney.on, { "" }, false), 12.sp, color = C.inkSoft, maxLines = 2)
        }
    }
}

// ---------- Ảnh, tệp, thoại ----------

/** Ảnh mẫu của bản số ảo: vẽ khối màu có chữ, không tải gì. */
@Composable private fun DemoPicture(w: Int, h: Int, label: String, modifier: Modifier) {
    Box(modifier.aspectRatio(w.toFloat() / h).background(Color(0xFFEEF5F0))) {
        Canvas(Modifier.fillMaxSize()) {
            drawRect(Color(0xFF17684B), size = Size(size.width, size.height * 150f / h.coerceAtLeast(1)))
            var y = size.height * 200f / h
            while (y < size.height * .85f) { drawRect(Color(0x4017684B), Offset(size.width * .04f, y), Size(size.width * .92f, size.height * 60f / h)); y += size.height * 110f / h }
        }
        T(label, 11.sp, FontWeight.Bold, Color.White, 1, Modifier.padding(8.dp))
    }
}

@Composable internal fun ChatImage(m: ChatMsg, f: ChatFile, modifier: Modifier, tile: Boolean = false) {
    val w = f.width ?: 4; val h = f.height ?: 3
    val ratio = (w.toFloat() / h).coerceIn(0.5f, 2.2f)
    // tile: ô vuông trong kho "Ảnh, file, link" (cắt giữa ảnh).
    if (tile) {
        Box(modifier.clip(RoundedCornerShape(6.dp)).background(C.cell)) {
            DemoChat.IMAGES[f.fileId]?.let { (dw, dh, label) -> DemoPicture(dw, dh, label, Modifier.fillMaxWidth()); return@Box }
            val bmp by produceState<Bitmap?>(null, f.fileId, m.localPath) {
                value = withContext(Dispatchers.IO) {
                    val bytes = m.localPath?.let { runCatching { File(it).readBytes() }.getOrNull() } ?: if (ChatStore.demo) null else ChatTransport.file(f.fileId, small = true)
                    bytes?.let { decodeSampled(it, 360) }
                }
            }
            bmp?.let { Image(it.asImageBitmap(), "Ảnh", Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
                ?: Icon(Icons.Filled.Image, "Ảnh đang tải", Modifier.align(Alignment.Center), tint = C.gray)
        }
        return
    }
    val base = Modifier.width(220.dp).clip(RoundedCornerShape(13.dp)).then(modifier)
    DemoChat.IMAGES[f.fileId]?.let { (dw, dh, label) -> DemoPicture(dw, dh, label, base.heightIn(max = 320.dp)); return }
    val bmp by produceState<Bitmap?>(null, f.fileId, m.localPath) {
        value = withContext(Dispatchers.IO) {
            val bytes = m.localPath?.let { runCatching { File(it).readBytes() }.getOrNull() } ?: if (ChatStore.demo) null else ChatTransport.file(f.fileId, small = true)
            bytes?.let { decodeSampled(it, 720) }
        }
    }
    val b = bmp
    if (b != null) Image(b.asImageBitmap(), "Ảnh", base.aspectRatio(b.width.toFloat() / b.height.coerceAtLeast(1)).heightIn(max = 360.dp), contentScale = ContentScale.Crop)
    else Box(base.aspectRatio(ratio).background(C.cell), contentAlignment = Alignment.Center) { Icon(Icons.Filled.Image, "Ảnh đang tải", tint = C.gray) }
}

/** Giải mã ảnh thu nhỏ (cạnh dài ≤ maxSide) để không tràn bộ nhớ với ảnh báo cáo dài. */
fun decodeSampled(bytes: ByteArray, maxSide: Int): Bitmap? {
    val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o)
    var s = 1
    while (o.outWidth / (s * 2) >= maxSide || o.outHeight / (s * 2) >= maxSide * 4) s *= 2
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = s })
}

@Composable internal fun ImageViewer(m: ChatMsg, close: () -> Unit) {
    val f = m.file ?: return
    Dialog(close, DialogProperties(usePlatformDefaultWidth = false)) {
        Box(Modifier.fillMaxSize().background(Color.Black)) {
            val demo = DemoChat.IMAGES[f.fileId]
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.Center) {
                if (demo != null) DemoPicture(demo.first, demo.second, demo.third, Modifier.fillMaxWidth())
                else {
                    val bmp by produceState<Bitmap?>(null, f.fileId) {
                        value = withContext(Dispatchers.IO) {
                            (m.localPath?.let { runCatching { File(it).readBytes() }.getOrNull() } ?: if (ChatStore.demo) null else ChatTransport.file(f.fileId, small = false))?.let { decodeSampled(it, 1600) }
                        }
                    }
                    bmp?.let { Image(it.asImageBitmap(), "Ảnh", Modifier.fillMaxWidth(), contentScale = ContentScale.FillWidth) }
                        ?: Box(Modifier.fillMaxWidth().height(240.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Color.White) }
                }
            }
            IconButton(close, Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(8.dp)) { Icon(Icons.Filled.Close, "Đóng", tint = Color.White) }
        }
    }
}

/** Tải tệp của máy chủ chat vào bộ nhớ đệm rồi trả đường dẫn (bản số ảo không có tệp thật). */
private suspend fun fetchToCache(ctx: android.content.Context, f: ChatFile): File? {
    if (ChatStore.demo) { Notice.show("Bản thử số ảo không có tệp thật."); return null }
    val bytes = ChatTransport.file(f.fileId, small = false) ?: run { Notice.show("Chưa tải được tệp.", true); return null }
    return withContext(Dispatchers.IO) { File(ChatStore.cacheDir(ctx), f.fileId.filter { it.isLetterOrDigit() || it == '-' } + "-" + f.name.replace(Regex("[^\\w.\\-]"), "_")).apply { writeBytes(bytes) } }
}

@Composable internal fun FileRow(m: ChatMsg, f: ChatFile) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    Row(Modifier.widthIn(min = 200.dp).clip(RoundedCornerShape(10.dp)).background(C.cell).clickable(enabled = !busy) {
        scope.launch {
            busy = true
            val file = m.localPath?.let { File(it) } ?: fetchToCache(ctx, f)
            busy = false
            if (file != null) runCatching {
                val uri = FileProvider.getUriForFile(ctx, BuildConfig.APPLICATION_ID + ".files", file)
                AppLock.expectExternal()
                ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_VIEW).setDataAndType(uri, f.mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "Mở tệp"))
            }.onFailure { AppLock.finishExternal(); Notice.show("Máy chưa có app mở được tệp này.", true) }
        }
    }.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(Icons.AutoMirrored.Filled.InsertDriveFile, null, Modifier.size(30.dp), tint = ZaloBlue); Spacer(Modifier.width(8.dp))
        Column(Modifier.weight(1f, fill = false)) { T(f.name, 13.sp, FontWeight.SemiBold, C.ink, 2); T(ChatText.size(f.size), 11.sp, color = C.inkSoft) }
        if (busy) { Spacer(Modifier.width(8.dp)); CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp) }
    }
}

/** Nghe tin thoại (ghi âm ở khay VoiceDrawer). */
@Composable internal fun VoiceRow(f: ChatFile) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope()
    var player by remember { mutableStateOf<MediaPlayer?>(null) }
    DisposableEffect(f.fileId) { onDispose { player?.release(); player = null } }
    val sec = ChatText.voiceSeconds(f.name)
    var progress by remember(f.fileId) { mutableFloatStateOf(0f) }
    LaunchedEffect(player) {
        val p = player ?: run { progress = 0f; return@LaunchedEffect }
        while (player === p) {
            runCatching { if (p.duration > 0) progress = p.currentPosition.toFloat() / p.duration }
            delay(100)
        }
    }
    Row(Modifier.widthIn(min = 200.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton({
            val p = player
            if (p != null) { p.release(); player = null; return@IconButton }
            scope.launch {
                val file = fetchToCache(ctx, f) ?: return@launch
                runCatching { MediaPlayer().apply { setDataSource(file.path); setOnCompletionListener { it.release(); player = null }; prepare(); start() } }
                    .onSuccess { player = it }.onFailure { Notice.show("Chưa phát được tin thoại.", true) }
            }
        }, Modifier.size(36.dp).clip(CircleShape).background(ZaloBlue)) { Icon(if (player != null) Icons.Filled.Stop else Icons.Filled.PlayArrow, if (player != null) "Dừng" else "Nghe", tint = Color.White) }
        Spacer(Modifier.width(8.dp))
        Row(Modifier.height(26.dp), horizontalArrangement = Arrangement.spacedBy(2.5.dp), verticalAlignment = Alignment.CenterVertically) {
            ChatVoice.BARS.forEachIndexed { i, h ->
                val on = player != null && ChatVoice.vachDaPhat(i, progress)
                Box(Modifier.width(3.dp).height((h * 24).coerceAtLeast(6f).dp).clip(CircleShape).background(if (on) C.brand else C.inkSoft.copy(alpha = .38f)))
            }
        }
        Spacer(Modifier.width(8.dp))
        T(sec?.let { ChatText.mmss(ChatVoice.conLai(it, if (player != null) progress else null)) } ?: ChatText.size(f.size), 12.sp, FontWeight.SemiBold, C.ink)
    }
}

// ---------- Thẻ khách, đơn ----------

@Composable private fun KhachCard(c: ChatCard.Khach) {
    Column(Modifier.widthIn(min = 220.dp).clip(RoundedCornerShape(10.dp)).background(C.cell).padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) { Icon(Icons.Filled.Person, null, Modifier.size(16.dp), tint = C.brand); Spacer(Modifier.width(4.dp)); T("Thẻ khách", 11.sp, FontWeight.Bold, C.brand) }
        T(c.name, 14.sp, FontWeight.Bold); T(c.maskedPhone + " · " + (c.posName ?: c.posId), 12.sp, color = C.inkSoft)
        c.summary?.let { T(it, 12.sp, color = C.inkSoft) }
    }
}

@Composable private fun DonCard(c: ChatCard.Don) {
    val nav = LocalNav.current
    Column(Modifier.widthIn(min = 220.dp).clip(RoundedCornerShape(10.dp)).background(C.cell).clickable { nav.push(Screen.Order(c.id ?: "${c.posId}:${c.orderId}")) }.padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) { Icon(Icons.AutoMirrored.Filled.ReceiptLong, null, Modifier.size(16.dp), tint = C.brand); Spacer(Modifier.width(4.dp)); T("Thẻ đơn", 11.sp, FontWeight.Bold, C.brand) }
        T("#${c.orderId}", 14.sp, FontWeight.Bold); T(listOfNotNull(c.posName ?: c.posId, c.statusName).joinToString(" · "), 12.sp, color = C.inkSoft)
        T("Xem đơn ›", 12.sp, FontWeight.SemiBold, ZaloBlue)
    }
}

// ---------- Thẻ thông báo / báo cáo ----------

/**
 * Mở đường dẫn `app://…` của thẻ (C6/C7 của iPhone): đẩy thêm một trang trong tab Tin nhắn, mang đúng kỳ và POS của thẻ;
 * bộ lọc chung của app không đổi. Trang chưa có trên Android thì báo.
 */
@Composable fun rememberDenOpener(): (String, String) -> Unit {
    val nav = LocalNav.current
    return { den, title ->
        val d: BaoCaoDich? = BaoCaoLink.parse(den)?.dich(title)
        if (d == null) Notice.show("Đường dẫn này không mở được.", true)
        else when (d) {
            is BaoCaoDich.ChuaCo -> Notice.show("Trang ${d.pageName} chưa có trên Android, xem trên web hoặc iPhone.")
            is BaoCaoDich.Don -> nav.push(Screen.Orders(d.q))
            is BaoCaoDich.Hang -> nav.push(Screen.Carrier(d.q))
            is BaoCaoDich.Viec -> ChatStore.rooms.firstOrNull { it.bot == "viec" }?.let { nav.push(Screen.ChatRoom(it.id)) }
                ?: Notice.show("Xem việc quá hạn ở mục Giao việc trên web.")
            is BaoCaoDich.TongQuan -> nav.push(Screen.Overview(d.pos.ifEmpty { null }, d.period))
            is BaoCaoDich.NhanVien -> {
                val r = d.period.range
                nav.push(Screen.StaffDetail(StaffDetailQuery(r.first, r.second, d.pos, d.team, "all", null, d.id, d.name, d.department), d.period))
            }
            is BaoCaoDich.Marketer -> {
                val r = d.period.range
                nav.push(Screen.Orders(OrderQuery(r.first, r.second, if (d.pos.isEmpty()) emptyList() else listOf(d.pos), "closed", basis = "created",
                    title = "Đơn MKT · ${d.name}", marketerId = d.id, mktOnly = true)))
            }
            else -> nav.push(Screen.Report(d))
        }
    }
}

/** Trang số mở từ thẻ: Sale / CSKH / Marketing / Vận đơn hoặc bảng nhân viên một team, với bộ lọc riêng của thẻ. */
@Composable fun BaoCaoDestination(d: BaoCaoDich) {
    val scope = remember(d) {
        when (d) {
            // Sản phẩm của thẻ Marketing là cột sheet chi phí, không phải nhóm đơn: trang MKT tự lọc, bộ lọc chung giữ "all".
            is BaoCaoDich.Bo -> PosScope(d.pos, d.period, if (d.dept == "mkt") "all" else d.product ?: "all", scoped = true)
            is BaoCaoDich.BangNhanVien -> PosScope(d.pos, d.period, "all", scoped = true)
            else -> PosScope(scoped = true)
        }
    }
    CompositionLocalProvider(LocalPosScope provides scope) {
        when (d) {
            is BaoCaoDich.Bo -> CompositionLocalProvider(LocalBackTitle provides when (d.dept) { "sale" -> "Sale"; "cskh" -> "CSKH"; "mkt" -> "Marketing"; else -> "Vận đơn" }) {
                when (d.dept) { "sale" -> SaleDataTab(); "cskh" -> CskhDataTab(); "mkt" -> MktDataTab(d.team, d.product); else -> VanDonTab() }
            }
            is BaoCaoDich.BangNhanVien -> SubPage(d.title) {
                ScopeBar()
                StaffTableBlock(d.dept, scope.period, scope.pos, d.team?.let { HrUnit(it, d.title, d.dept) })
            }
            else -> SubPage("Tin nhắn") { T("Trang này chưa có trên Android.", 13.sp, color = C.inkSoft) }
        }
    }
}

@Composable private fun ZbsCardView(c: ChatCard.Zbs, time: String) {
    val open = rememberDenOpener()
    val bc = c.baoCao
    if (bc != null) { BaoCaoCardView(bc, c.senderTag, c.chuyenTu, time, open); return }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(C.card).border(1.dp, C.line, RoundedCornerShape(16.dp)).padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        T(if (c.senderTag.startsWith("gửi ")) "MEGATECH ${c.senderTag}" else c.senderTag, 11.sp, FontWeight.Bold, C.brand)
        T(c.title, 15.sp, FontWeight.Bold, maxLines = 2)
        if (c.intro.isNotEmpty()) T(c.intro, 12.sp, color = C.inkSoft)
        c.rows.take(5).forEach { r ->
            Row { T(r.label, 13.sp, color = C.inkSoft, modifier = Modifier.weight(1f)); T(r.value, 13.sp, FontWeight.Bold, if (r.alert) C.bad else C.ink) }
            HorizontalDivider(color = C.line)
        }
        Button({ open(c.primaryAction, c.primaryTitle) }, Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = C.brandDeep)) { T(c.primaryTitle, 14.sp, FontWeight.Bold, Color.White) }
        val st = c.secondaryTitle; val sa = c.secondaryAction
        if (st != null && sa != null) OutlinedButton({ open(sa, st) }, Modifier.fillMaxWidth()) { T(st, 14.sp, FontWeight.SemiBold, C.brand) }
        T(time, 10.sp, color = C.gray, modifier = Modifier.align(Alignment.End))
    }
}

private fun sacColor(sac: String?): Color = when (sac) { "tot" -> C.good; "xau" -> C.bad; "theo-doi" -> C.warn; else -> C.ink }
private fun lechColor(l: String): Color = when { l.trim().startsWith("+") -> C.good; l.trim().startsWith("−") || l.trim().startsWith("-") -> C.bad; else -> C.inkSoft }

/** Thẻ báo cáo bấm được (BaoCaoCard.swift kiểu B): khối xanh số chính, lưới ô số, các tab mục, nút. Chỉ đọc số máy chủ gửi. */
@Composable fun BaoCaoCardView(bc: BaoCao, senderTag: String, chuyenTu: String?, time: String, open: (String, String) -> Unit) {
    val anSo = HideMoney.on
    fun so(s: String) = if (anSo) "•••" else s
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(C.card).border(1.dp, C.line, RoundedCornerShape(16.dp))) {
        // Khối xanh
        Column(Modifier.fillMaxWidth().background(C.brandDeep).padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            chuyenTu?.let { T("Chuyển tiếp từ $it", 11.sp, color = Color.White.copy(alpha = .8f)) }
            Row(verticalAlignment = Alignment.CenterVertically) {
                T(senderTag, 11.sp, FontWeight.Bold, Color.White.copy(alpha = .85f), 1, Modifier.weight(1f)); T(time, 11.sp, color = Color.White.copy(alpha = .75f))
            }
            T(bc.tieuDe, 16.sp, FontWeight.Bold, Color.White, 2)
            bc.phu?.let { T(it, 12.sp, color = Color.White.copy(alpha = .85f)) }
            bc.oDau?.let { o ->
                Column(Modifier.padding(top = 6.dp).then(if (o.den != null) Modifier.clickable { open(o.den, o.nhan) } else Modifier)) {
                    T(o.nhan, 12.sp, color = Color.White.copy(alpha = .85f))
                    Row(verticalAlignment = Alignment.Bottom) {
                        T(so(o.so), 28.sp, FontWeight.Bold, Color.White)
                        o.lech?.takeIf { it.isNotBlank() && !anSo }?.let { Spacer(Modifier.width(8.dp)); T(BaoCao.muiTen(it), 14.sp, FontWeight.Bold, C.lime, modifier = Modifier.padding(bottom = 4.dp)) }
                    }
                    o.kpi?.let { k ->
                        Box(Modifier.padding(top = 4.dp).fillMaxWidth().height(6.dp).clip(CircleShape).background(Color.White.copy(alpha = .25f))) {
                            Box(Modifier.fillMaxWidth(BaoCaoKpi.phan(k.dat).toFloat()).fillMaxHeight().clip(CircleShape).background(C.lime))
                        }
                        k.t?.let { T(it, 11.sp, color = Color.White.copy(alpha = .85f), modifier = Modifier.padding(top = 2.dp)) }
                    }
                }
            }
            if (bc.vienDem.isNotEmpty()) Row(Modifier.padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                bc.vienDem.forEach { v -> Box(Modifier.clip(CircleShape).background(Color.White.copy(alpha = .18f)).padding(horizontal = 8.dp, vertical = 2.dp)) { T(v, 11.sp, FontWeight.SemiBold, Color.White) } }
            }
        }
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            // Lưới ô số
            BaoCao.hangO(bc.oPhu).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    row.forEach { o ->
                        Column(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).background(if (o.xau) C.badSoft else C.cell)
                            .then(if (o.den != null) Modifier.clickable { open(o.den, o.nhan) } else Modifier).padding(10.dp)) {
                            T(o.nhan, 11.sp, color = C.inkSoft, maxLines = 2)
                            T(so(o.so), 17.sp, FontWeight.Bold, if (o.xau) C.bad else sacColor(o.tt ?: o.sac))
                            o.lech?.takeIf { it.isNotBlank() && !anSo }?.let { T(BaoCao.muiTen(it), 11.sp, FontWeight.SemiBold, lechColor(it)) }
                            o.phu?.let { T(it, 11.sp, color = C.inkSoft) }
                            o.ly?.let { T(it, 11.sp, color = C.bad) }
                        }
                    }
                }
            }
            // Tab các mục
            val tabs = bc.tabs
            if (tabs.isNotEmpty()) {
                var sel by remember(bc) { mutableIntStateOf(0) }
                val m = tabs[sel.coerceIn(0, tabs.size - 1)]
                if (tabs.size > 1) Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    tabs.forEachIndexed { k, t ->
                        val on = k == sel
                        Box(Modifier.clip(CircleShape).background(if (on) C.brandDeep else C.cell).clickable { sel = k }.padding(horizontal = 10.dp, vertical = 5.dp)) {
                            T(t.nhanTab + if (t.kieu == "chu-y") " · ${t.dong?.size ?: 0}" else "", 12.sp, FontWeight.SemiBold, if (on) Color.White else if (t.kieu == "chu-y") C.bad else C.ink, 1)
                        }
                    }
                }
                MucView(m, anSo, open)
            }
            bc.ghiChu?.takeIf { it.isNotBlank() }?.let { T(it, 11.sp, color = C.inkSoft) }
            bc.nut.forEach { n -> OutlinedButton({ open(n.den, n.ten) }, Modifier.fillMaxWidth()) { T(n.ten, 13.sp, FontWeight.SemiBold, C.brand) } }
        }
    }
}

@Composable private fun MucView(m: BaoCaoMuc, anSo: Boolean, open: (String, String) -> Unit) {
    var all by remember(m) { mutableStateOf(false) }
    var noteOpen by remember(m) { mutableStateOf(false) }
    val rows = m.dong.orEmpty()
    val n = BaoCao.soDongHien(rows.size, all)
    fun so(s: String) = if (anSo) "•••" else s
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        if (m.kieu == "chu-y") rows.take(n).forEach { d ->
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).then(if (d.den != null) Modifier.clickable { open(d.den, d.ten ?: "") } else Modifier).padding(vertical = 6.dp), verticalAlignment = Alignment.Top) {
                Box(Modifier.padding(top = 5.dp).size(7.dp).clip(CircleShape).background(C.bad)); Spacer(Modifier.width(8.dp))
                T(d.title, 13.sp, color = C.ink, modifier = Modifier.weight(1f))
                if (d.den != null) Icon(Icons.Filled.ChevronRight, null, Modifier.size(16.dp), tint = C.gray)
            }
        } else {
            val cot = m.cotBang
            if (cot != null) {
                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    T(cot[0], 11.sp, FontWeight.Bold, C.inkSoft, 1, Modifier.weight(1.4f))
                    cot.drop(1).forEach { T(it, 11.sp, FontWeight.Bold, C.inkSoft, 1, Modifier.weight(1f), TextAlign.End) }
                }
                HorizontalDivider(color = C.line)
            }
            rows.take(n).forEach { d ->
                Row(Modifier.fillMaxWidth().then(if (d.den != null) Modifier.clickable { open(d.den, d.ten ?: "") } else Modifier).padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (d.tt != null) { Box(Modifier.size(7.dp).clip(CircleShape).background(sacColor(d.tt))); Spacer(Modifier.width(6.dp)) }
                    if (cot != null) {
                        T(d.tenCot, 13.sp, FontWeight.SemiBold, C.ink, 1, Modifier.weight(1.4f))
                        val cells = d.c.orEmpty()
                        cot.drop(1).forEachIndexed { k, _ -> val cell = cells.getOrNull(k); T(cell?.t?.let(::so) ?: "", 13.sp, FontWeight.SemiBold, sacColor(cell?.sac), 1, Modifier.weight(1f), TextAlign.End) }
                    } else {
                        Column(Modifier.weight(1f)) {
                            T(d.title, 13.sp, FontWeight.SemiBold, C.ink, 2)
                            listOfNotNull(d.phu, d.nhom).takeIf { it.isNotEmpty() }?.let { T(it.joinToString(" · "), 11.sp, color = C.inkSoft) }
                            d.chip?.let { T(it, 11.sp, color = if (d.chipXau) C.bad else C.inkSoft) }
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            d.so?.let { T(so(it), 14.sp, FontWeight.Bold, sacColor(d.sac)) }
                            d.lech?.takeIf { it.isNotBlank() && !anSo }?.let { T(BaoCao.muiTen(it), 11.sp, FontWeight.SemiBold, lechColor(it)) }
                        }
                    }
                    if (d.den != null) Icon(Icons.Filled.ChevronRight, null, Modifier.size(16.dp), tint = C.gray)
                }
                HorizontalDivider(color = C.line.copy(alpha = .6f))
            }
        }
        if (rows.size > n || (all && rows.size > 10)) T(if (all) "Thu gọn" else "Xem hết ${rows.size} dòng", 12.sp, FontWeight.SemiBold, ZaloBlue, modifier = Modifier.clickable { all = !all }.padding(vertical = 6.dp))
        m.ghiChu?.trim()?.takeIf { it.isNotEmpty() }?.let { T(it, 11.sp, color = C.inkSoft, maxLines = if (noteOpen) Int.MAX_VALUE else 2, modifier = Modifier.clickable { noteOpen = !noteOpen }) }
    }
}

// ---------- Thao tác tin ----------

@Composable private fun MessageActions(room: ChatRoomM, m: ChatMsg, onDismiss: () -> Unit, onReply: () -> Unit, onForward: () -> Unit, onReport: () -> Unit) {
    val clip = androidx.compose.ui.platform.LocalClipboardManager.current
    val now = System.currentTimeMillis()
    var confirmRecall by remember { mutableStateOf(false) }
    Dialog(onDismiss) {
        Column(Modifier.clip(RoundedCornerShape(18.dp)).background(C.card).padding(vertical = 10.dp).widthIn(min = 260.dp)) {
            if (m.state == MsgState.Failed) {
                ActionLine(Icons.Filled.Refresh, "Gửi lại") { ChatStore.retry(room.id, m.id); onDismiss() }
                ActionLine(Icons.Filled.Delete, "Xoá tin chưa gửi", C.bad) { ChatStore.discard(room.id, m.id); onDismiss() }
                return@Column
            }
            if (!m.recalled && m.state != MsgState.Sending) Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                ChatRules.REACTIONS.forEach { e ->
                    val on = ChatStore.me.id in (m.reactions[e] ?: emptyList())
                    Box(Modifier.size(40.dp).clip(CircleShape).background(if (on) C.brandSoft else Color.Transparent).clickable { ChatStore.toggleReaction(room.id, m.id, e); onDismiss() }, contentAlignment = Alignment.Center) { T(e, 22.sp) }
                }
            }
            HorizontalDivider(color = C.line)
            if (room.canType && !m.recalled) ActionLine(Icons.AutoMirrored.Filled.Reply, "Trả lời", onClick = onReply)
            if (ChatForward.can(m)) ActionLine(Icons.AutoMirrored.Filled.Forward, "Chuyển tiếp", onClick = onForward)
            if (m.text.isNotEmpty()) ActionLine(Icons.Filled.ContentCopy, "Sao chép") { clip.setText(androidx.compose.ui.text.AnnotatedString(m.text)); Notice.show("Đã chép tin nhắn."); onDismiss() }
            if (!m.recalled && m.state != MsgState.Sending) ActionLine(Icons.Filled.PushPin, if (m.pinned) "Bỏ ghim" else "Ghim tin") { ChatStore.togglePin(room.id, m.id); onDismiss() }
            if (ChatRules.canRecall(m, ChatStore.me.id, now)) ActionLine(Icons.AutoMirrored.Filled.Undo, "Thu hồi", C.bad) { confirmRecall = true }
            if (ChatChan.phongBaoCaoDuoc(room) && ChatChan.baoCaoDuoc(m, ChatStore.me.id)) ActionLine(Icons.Filled.Report, "Báo cáo", C.bad, onReport)
        }
    }
    if (confirmRecall) AlertDialog({ confirmRecall = false },
        confirmButton = { TextButton({ ChatStore.recall(room.id, m.id); confirmRecall = false; onDismiss() }) { T("Thu hồi", 14.sp, FontWeight.Bold, C.bad) } },
        dismissButton = { TextButton({ confirmRecall = false }) { T("Huỷ", 14.sp, FontWeight.SemiBold, C.ink) } },
        title = { T("Thu hồi tin nhắn?", 17.sp, FontWeight.Bold) },
        text = { T("Mọi người trong phòng sẽ thấy \"Tin nhắn đã thu hồi\".", 14.sp, color = C.inkSoft) })
}

@Composable private fun ActionLine(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, tint: Color = C.ink, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 18.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(20.dp), tint = tint); Spacer(Modifier.width(14.dp)); T(label, 15.sp, FontWeight.Medium, tint)
    }
}

// ---------- Ô nhập ----------

@Composable private fun Composer(room: ChatRoomM, reply: ChatMsg?, cancelReply: () -> Unit, onMic: () -> Unit, send: (String, ChatStore.Outgoing?) -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var text by remember(room.id) { mutableStateOf(ChatStore.drafts[room.id] ?: "") }
    var attach by remember { mutableStateOf(false) }
    var drawer by remember { mutableStateOf(false) }
    var poll by remember { mutableStateOf(false) }
    var nhacHen by remember { mutableStateOf(false) }
    var danhThiep by remember { mutableStateOf(false) }
    val keyboardC = LocalSoftwareKeyboardController.current
    suspend fun read(uri: Uri, image: Boolean): ChatStore.Outgoing? = withContext(Dispatchers.IO) {
        runCatching {
            val cr = ctx.contentResolver
            var name = "tep"; var size = -1L
            cr.query(uri, null, null, null, null)?.use { c -> if (c.moveToFirst()) {
                c.getColumnIndex(OpenableColumns.DISPLAY_NAME).takeIf { it >= 0 }?.let { name = c.getString(it) ?: name }
                c.getColumnIndex(OpenableColumns.SIZE).takeIf { it >= 0 }?.let { size = c.getLong(it) }
            } }
            if (size > 25L * 1024 * 1024) throw ChatError("Tệp quá lớn (tối đa 25 MB).")
            val mime = cr.getType(uri) ?: "application/octet-stream"
            var bytes = cr.openInputStream(uri)!!.use { it.readBytes() }
            var thumb: ByteArray? = null
            var outMime = mime; var outName = name
            if (image) {
                // Ảnh gửi đi: thu về cạnh dài 2048, JPEG; ảnh nhỏ 320 cho danh sách (như iPhone).
                decodeSampled(bytes, 2048)?.let { b ->
                    bytes = java.io.ByteArrayOutputStream().also { b.compress(Bitmap.CompressFormat.JPEG, 82, it) }.toByteArray()
                    val s = 320f / maxOf(b.width, b.height)
                    thumb = java.io.ByteArrayOutputStream().also { Bitmap.createScaledBitmap(b, (b.width * s).toInt().coerceAtLeast(1), (b.height * s).toInt().coerceAtLeast(1), true).compress(Bitmap.CompressFormat.JPEG, 70, it) }.toByteArray()
                    outMime = "image/jpeg"; outName = name.substringBeforeLast('.') + ".jpg"
                }
            }
            val local = File(ChatStore.cacheDir(ctx), "gui-${System.currentTimeMillis()}-" + outName.replace(Regex("[^\\w.\\-]"), "_")).apply { writeBytes(bytes) }
            ChatStore.Outgoing(bytes, outName, outMime, thumb, local.path)
        }.onFailure { withContext(Dispatchers.Main) { Notice.show(it.message ?: "Chưa đọc được tệp.", true) } }.getOrNull()
    }
    val pickImage = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        AppLock.finishExternal()
        if (uri != null) scope.launch { read(uri, true)?.let { send("", it) } }
    }
    val pickFile = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        AppLock.finishExternal()
        if (uri != null) scope.launch { read(uri, false)?.let { send("", it) } }
    }
    Column(Modifier.fillMaxWidth().background(C.card)) {
        HorizontalDivider(color = C.line)
        reply?.let { r ->
            Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 4.dp, top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.width(3.dp).height(32.dp).background(ZaloBlue)); Spacer(Modifier.width(8.dp))
                Column(Modifier.weight(1f)) {
                    T("Trả lời ${ChatStore.name(r.senderId, room)}", 12.sp, FontWeight.Bold, C.ink, 1)
                    T(ChatText.preview(r, "", HideMoney.on, { "" }, false), 12.sp, color = C.inkSoft, maxLines = 1)
                }
                IconButton(cancelReply) { Icon(Icons.Filled.Close, "Bỏ trả lời", tint = C.inkSoft) }
            }
        }
        Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 6.dp), verticalAlignment = Alignment.Bottom) {
            // 29/12: chép theo iPhone bản 32 (toolsGridDrawer): nút "+" mở lưới tiện ích dưới ô nhập thay menu nhỏ.
            IconButton({ attach = !attach; if (attach) { drawer = false; keyboardC?.hide() } }) {
                Icon(if (attach) Icons.Filled.Close else Icons.Filled.AddCircleOutline, if (attach) "Đóng tiện ích" else "Tiện ích", tint = ZaloBlue)
            }
            OutlinedTextField(text, { text = it; ChatStore.drafts[room.id] = it; if (it.isNotEmpty()) ChatStore.typing(room.id) },
                Modifier.weight(1f).heightIn(min = 44.dp, max = 140.dp), placeholder = { T("Tin nhắn", 15.sp, color = C.gray) },
                shape = RoundedCornerShape(22.dp), textStyle = androidx.compose.ui.text.TextStyle(fontSize = 15.sp, color = C.ink),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = C.line, unfocusedBorderColor = C.line, focusedContainerColor = C.cell, unfocusedContainerColor = C.cell))
            IconButton({ drawer = !drawer; if (drawer) { attach = false; keyboardC?.hide() } }) {
                Icon(if (drawer) Icons.Filled.Keyboard else Icons.Filled.EmojiEmotions, "Nhãn dán và biểu tượng cảm xúc", tint = if (drawer) C.brand else C.inkSoft)
            }
            val can = text.isNotBlank()
            // Ô trống: nút micro mở khay ghi âm (như iPhone); có chữ: nút gửi.
            if (can) IconButton({ send(text.trim(), null); text = "" }) { Icon(Icons.AutoMirrored.Filled.Send, "Gửi", tint = ZaloBlue) }
            else IconButton(onMic) { Icon(Icons.Filled.Mic, "Ghi âm tin thoại", tint = ZaloBlue) }
        }
        if (attach) ChatToolsTray(
            onImage = { attach = false; AppLock.expectExternal(); pickImage.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
            onFile = { attach = false; AppLock.expectExternal(); pickFile.launch(arrayOf("*/*")) },
            onPoll = { poll = true }, onReminder = { nhacHen = true }, onContact = { danhThiep = true },
            send = { raw -> attach = false; send(raw, null) })
        if (drawer) StickerDrawer(onSticker = { raw -> send(raw, null) },
            onEmoji = { e -> text += e; ChatStore.drafts[room.id] = text },
            onBack = { if (text.isNotEmpty()) { text = text.dropLastGrapheme(); ChatStore.drafts[room.id] = text } })
    }
    if (poll) PollCreateSheet({ poll = false }) { raw -> attach = false; send(raw, null) }
    if (nhacHen) NhacHenSheet({ nhacHen = false }) { raw -> attach = false; send(raw, null) }
    if (danhThiep) DanhThiepSheet({ danhThiep = false }) { p -> attach = false; send(ChatRich.danhThiep(p), null) }
}


/** Biểu tượng tab có số tin chưa đọc (tab Tin nhắn). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun ChatBadge(tab: MainTab, icon: @Composable () -> Unit) {
    val n = if (tab == MainTab.Chat) ChatStore.unreadTotal else 0
    if (n <= 0) { icon(); return }
    BadgedBox(badge = { Badge(containerColor = C.bad) { Text(if (n > 99) "99+" else "$n", color = Color.White, fontSize = 10.sp) } }) { icon() }
}
