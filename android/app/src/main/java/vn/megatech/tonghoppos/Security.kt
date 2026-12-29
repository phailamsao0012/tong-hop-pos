package vn.megatech.tonghoppos

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch

/** Thông báo ngắn nổi ở đầu màn hình. */
object Notice {
    var text by mutableStateOf<String?>(null)
    var bad by mutableStateOf(false)
    fun show(msg: String?, error: Boolean = false) { text = msg; bad = error }
}

@Composable fun NoticeBanner() {
    val msg = Notice.text
    LaunchedEffect(msg) { if (msg != null) { delay(4000); if (Notice.text == msg) Notice.text = null } }
    AnimatedVisibility(msg != null, enter = slideInVertically { -it } + fadeIn(), exit = slideOutVertically { -it } + fadeOut()) {
        Box(Modifier.fillMaxWidth().statusBarsPadding().padding(12.dp)) {
            Row(Modifier.fillMaxWidth().shadow(10.dp, RoundedCornerShape(14.dp)).clip(RoundedCornerShape(14.dp)).background(if (Notice.bad) C.bad else C.brand).clickable { Notice.text = null }.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(if (Notice.bad) Icons.Filled.GppBad else Icons.Filled.VerifiedUser, null, tint = if (Notice.bad) Color.White else C.lime, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(10.dp))
                T(msg ?: "", 13.sp, FontWeight.SemiBold, Color.White)
            }
        }
    }
}

/**
 * Duyệt đăng nhập máy tính: yêu cầu 'approve' (bước hai sau mật khẩu) app tự hỏi mỗi 5 giây khi đang mở,
 * và yêu cầu 'qr' khi quét mã trên máy tính. Id đã xử lý / đã đóng được nhớ để không hiện lại.
 */
object Approvals {
    var current by mutableStateOf<J?>(null)
    // Trạng thái của tấm duyệt đang mở (xem ApprovalSheet).
    var pick by mutableStateOf<Int?>(null)
    var busy by mutableStateOf(false)
    var result by mutableStateOf<DuyetKetQua?>(null)
    var nhac by mutableStateOf<String?>(null)
    /** Vân tay / khuôn mặt bị huỷ hoặc lỗi: hiện ô mật khẩu MEGATECH để xác nhận (như iPhone ApprovalSheet). */
    var fallback by mutableStateOf(false)
    var password by mutableStateOf("")
    private var stateId: String? = null
    fun stateFor(id: String) { if (stateId != id) { stateId = id; pick = null; busy = false; result = null; nhac = null; fallback = false; password = "" } }
    /** Bản debug: id nhận qua intent, mở khi đã đăng nhập. */
    var pendingOpen by mutableStateOf<String?>(null)
    private val seen = mutableSetOf<String>()
    fun parse(raw: String): String? = DuyetDangNhap.qrId(raw)
    fun close() { current?.let { seen += it["id"].s }; current = null }
    suspend fun poll() {
        if (current != null) return
        val items = runCatching { Api.get("/api/auth/approvals")["items"].list }.getOrNull() ?: return
        items.firstOrNull { it["id"].s !in seen }?.let { if (current == null) current = it }
    }
    /** Mở một yêu cầu theo id (sau khi quét QR). */
    suspend fun open(id: String) {
        try { val item = Api.get("/api/auth/approvals?id=" + Api.enc(id))["item"]; if (item.isNull) Notice.show("Mã đã hết hạn hoặc đã dùng.", true) else { seen -= id; current = item } }
        catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { Notice.show(e.message ?: "Không kết nối được máy chủ.", true) }
    }
    /** Quét QR trên máy tính bằng máy quét của Google Play services (không cần quyền camera). */
    fun scan(act: FragmentActivity, scope: CoroutineScope) {
        val opts = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build()
        AppLock.expectExternal()
        try { GmsBarcodeScanning.getClient(act, opts).startScan()
            .addOnSuccessListener { b -> AppLock.finishExternal(); val id = parse(b.rawValue ?: ""); if (id == null) Notice.show("Đây không phải mã đăng nhập MEGATECH", true) else scope.launch { open(id) } }
            .addOnCanceledListener { AppLock.finishExternal() }
            .addOnFailureListener { e -> AppLock.finishExternal(); Notice.show("Không mở được máy quét: ${e.message ?: "lỗi không rõ"}", true) }
        } catch (e: RuntimeException) { AppLock.finishExternal(); Notice.show("Không mở được máy quét", true) }
    }
    /** Gửi quyết định; kết quả hiện trong tấm duyệt (như iPhone), người dùng bấm "Xong" mới đóng. */
    suspend fun decide(id: String, number: Int?, approve: Boolean): DuyetKetQua = try {
        val r = Api.send("/api/auth/approvals", "POST", DuyetDangNhap.than(id, number, approve))
        if (approve) DuyetDangNhap.ketQua(r["status"].str) else DuyetKetQua(false, "Đã chặn")
    } catch (e: kotlinx.coroutines.CancellationException) { throw e }
    catch (e: ApiError) { DuyetKetQua(false, e.message ?: "Yêu cầu đã hết hạn.") }
    catch (e: Exception) { DuyetKetQua(false, "Không kết nối được máy chủ.") }
}

/**
 * Sheet duyệt đăng nhập (iPhone ApprovalSheet): máy nào, ở đâu, chọn đúng số rồi xác nhận bằng vân tay / khuôn mặt
 * (máy không có khoá màn hình thì mật khẩu MEGATECH). Kết quả hiện ngay trong tấm; hết hạn thì khoá nút xác nhận.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun ApprovalSheet(act: FragmentActivity, item: J) {
    val y = DuyetYeuCau.from(item) ?: run { LaunchedEffect(Unit) { Approvals.close() }; return }
    val id = y.id
    // Mac kiểm 29/12: máy không có khoá màn hình thì màn mật khẩu MEGATECH che app, tấm này bị gỡ rồi dựng lại, mất số đã chọn
    // và việc đang chạy. Trạng thái tấm nằm ở Approvals (sống lâu hơn tấm), việc gửi chạy trên vùng của Activity.
    remember(id) { Approvals.stateFor(id); true }
    var now by remember(id) { mutableStateOf(java.time.Instant.now()) }
    LaunchedEffect(id) { while (true) { now = java.time.Instant.now(); delay(1000) } }
    val conLai = DuyetDangNhap.conLai(y, now)
    val het = DuyetDangNhap.hetHan(y, now)
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true, confirmValueChange = { !Approvals.busy })
    SafeSheet({ if (!Approvals.busy) Approvals.close() }, sheetState = state, containerColor = C.card) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 18.dp).padding(bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            val phone = Regex("iPhone|iPad|Android", RegexOption.IGNORE_CASE).containsMatchIn(y.device ?: "")
            T(DuyetDangNhap.tieuDe(y), 18.sp, FontWeight.Bold, modifier = Modifier.fillMaxWidth(), align = TextAlign.Center)
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(C.cell).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(if (phone) Icons.Filled.PhoneIphone else Icons.Filled.Computer, null, tint = C.brand, modifier = Modifier.size(32.dp)); Spacer(Modifier.width(12.dp))
                Column {
                    T(y.device ?: "Máy không rõ", 14.sp, FontWeight.Bold, maxLines = 2)
                    T(DuyetDangNhap.dongPhu(y, y.createdAt?.let { Fmt.ago(it) }), 12.sp, color = C.inkSoft, maxLines = 2)
                    T(DuyetDangNhap.cachDen(y), 11.sp, color = C.inkSoft)
                }
            }
            val r = Approvals.result
            if (r != null) {
                Column(Modifier.fillMaxWidth().padding(vertical = 14.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(if (r.ok) Icons.Filled.CheckCircle else Icons.Filled.Block, null, tint = if (r.ok) C.good else C.bad, modifier = Modifier.size(44.dp))
                    T(r.cau, 14.sp, FontWeight.SemiBold, align = TextAlign.Center)
                }
                Box(Modifier.fillMaxWidth().height(50.dp).clip(RoundedCornerShape(14.dp)).background(C.brand).clickable { Approvals.close() }, contentAlignment = Alignment.Center) {
                    T("Xong", 15.sp, FontWeight.Bold, Color.White)
                }
                return@Column
            }
            T(if (y.laQr) "Chọn số đang hiện trên máy tính" else "Chọn số đang hiện trên màn đăng nhập", 13.sp, color = C.inkSoft, modifier = Modifier.fillMaxWidth(), align = TextAlign.Center)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterHorizontally)) {
                y.choices.forEach { n ->
                    val on = Approvals.pick == n
                    Box(Modifier.size(72.dp).clip(RoundedCornerShape(18.dp)).background(if (on) C.brand else C.card).border(if (on) 2.dp else 1.dp, if (on) C.brand else C.line, RoundedCornerShape(18.dp))
                        .clickable(enabled = !Approvals.busy && !het) { Approvals.pick = n }, contentAlignment = Alignment.Center) {
                        T(n.toString(), 30.sp, FontWeight.ExtraBold, if (on) Color.White else C.ink)
                    }
                }
            }
            if (het) T(DuyetDangNhap.HET_HAN, 13.sp, FontWeight.SemiBold, C.bad, modifier = Modifier.fillMaxWidth(), align = TextAlign.Center)
            else conLai?.let { T(DuyetDangNhap.demNguoc(it), 12.sp, color = C.inkSoft, modifier = Modifier.fillMaxWidth(), align = TextAlign.Center) }
            val ready = DuyetDangNhap.xacNhanDuoc(Approvals.pick, Approvals.busy, het)
            Row(Modifier.fillMaxWidth().height(50.dp).thinkingBorder(Approvals.busy, RoundedCornerShape(14.dp)).clip(RoundedCornerShape(14.dp)).background(if (ready || Approvals.busy) C.brand else C.brand.copy(alpha = .35f)).clickable(enabled = ready) {
                val so = Approvals.pick ?: return@clickable
                Approvals.nhac = null
                // Luôn xác thực, dùng mật khẩu MEGATECH nếu máy không có khóa màn hình.
                AppLock.authenticate(act, "Cho máy tính đăng nhập", "Xác thực để duyệt đăng nhập MEGATECH") { ok ->
                    if (!ok) { Approvals.nhac = DuyetMatKhau.NHAC; Approvals.fallback = true; return@authenticate }
                    act.lifecycleScope.launch { Approvals.busy = true; Approvals.result = Approvals.decide(id, so, true); Approvals.busy = false }
                }
            }, horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.Fingerprint, null, tint = Color.White, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(8.dp))
                T(if (Approvals.busy) "Đang xác nhận…" else "Xác nhận bằng vân tay / khuôn mặt", 14.sp, FontWeight.Bold, Color.White)
            }
            Box(Modifier.fillMaxWidth().height(50.dp).clip(RoundedCornerShape(14.dp)).background(C.card).border(1.5.dp, C.bad.copy(alpha = .5f), RoundedCornerShape(14.dp))
                .clickable(enabled = !Approvals.busy) { act.lifecycleScope.launch { Approvals.busy = true; Approvals.result = Approvals.decide(id, null, false); Approvals.busy = false } }, contentAlignment = Alignment.Center) {
                T("Không phải tôi · chặn", 14.sp, FontWeight.Bold, C.bad)
            }
            if (Approvals.fallback) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                var hien by remember(id) { mutableStateOf(false) }
                OutlinedTextField(Approvals.password, { Approvals.password = it }, Modifier.weight(1f), singleLine = true, enabled = !Approvals.busy,
                    placeholder = { T("Mật khẩu MEGATECH", 14.sp, color = C.gray) },
                    visualTransformation = if (hien) androidx.compose.ui.text.input.VisualTransformation.None else androidx.compose.ui.text.input.PasswordVisualTransformation(),
                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Password),
                    trailingIcon = { IconButton({ hien = !hien }) { Icon(if (hien) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, if (hien) "Ẩn mật khẩu" else "Hiện mật khẩu") } },
                    shape = RoundedCornerShape(14.dp))
                val duoc = DuyetMatKhau.duoc(Approvals.pick, Approvals.password, Approvals.busy, het)
                Box(Modifier.height(50.dp).clip(RoundedCornerShape(14.dp)).background(if (duoc) C.brand else C.brand.copy(alpha = .4f)).clickable(enabled = duoc) {
                    val so = Approvals.pick ?: return@clickable
                    val pw = Approvals.password
                    Approvals.nhac = null
                    act.lifecycleScope.launch {
                        Approvals.busy = true
                        try {
                            Api.reauth(pw)
                            Approvals.password = ""
                            Approvals.result = Approvals.decide(id, so, true)
                        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
                        catch (e: ApiError) { if (e.code == 401 && runCatching { Api.get("/api/auth/me") }.isFailure) Approvals.close() else Approvals.nhac = e.message ?: "Mật khẩu không đúng." }
                        catch (e: Exception) { Approvals.nhac = loadErrorText(e) ?: "Không kết nối được máy chủ." }
                        finally { Approvals.busy = false }
                    }
                }.padding(horizontal = 14.dp), contentAlignment = Alignment.Center) { T("Xác nhận", 13.sp, FontWeight.Bold, Color.White) }
            }
            Approvals.nhac?.let { T(it, 12.sp, color = C.bad, modifier = Modifier.fillMaxWidth(), align = TextAlign.Center) }
        }
    }
}

/** Dòng "Quét đăng nhập máy tính" (tab Thêm, màn Bảo mật). */
@Composable fun ScanQrRow(act: FragmentActivity) {
    val scope = rememberCoroutineScope()
    // Số ảo: máy quét Google không đọc được mã ảo trên máy ảo, nên mở thẳng một yêu cầu ảo để kiểm tấm duyệt (Mac kiểm 29/12).
    Row(Modifier.fillMaxWidth().clickable { if (Demo.role != null) scope.launch { Approvals.open("ao-qr-" + System.currentTimeMillis()) } else Approvals.scan(act, scope) }.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
        IconBox(Icons.Filled.QrCodeScanner, C.brand); Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) { T("Quét đăng nhập máy tính", 14.sp, FontWeight.SemiBold); T("Quét mã QR trên trang đăng nhập web để vào không cần mật khẩu", 10.sp, color = C.inkSoft, maxLines = 2) }
        Icon(Icons.Filled.ChevronRight, null, tint = C.inkSoft)
    }
}

private fun clientIcon(client: String): ImageVector = when (client) { "ios" -> Icons.Filled.PhoneIphone; "android" -> Icons.Filled.PhoneAndroid; else -> Icons.Filled.Computer }

/** "Thiết bị đang đăng nhập": phiên của mình (chủ hệ thống: mọi tài khoản), đăng xuất từng máy / mọi máy khác. */
@Composable fun SessionsSection() {
    val scope = rememberCoroutineScope()
    var all by remember { mutableStateOf(false) }
    var confirmOthers by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf(setOf<String>()) }
    val d = load(all) { Api.get("/api/auth/sessions" + if (all) "?scope=all" else "")["sessions"].list }
    val list = d.data ?: emptyList()
    Row(verticalAlignment = Alignment.CenterVertically) {
        T("Thiết bị đang đăng nhập", 13.sp, FontWeight.Bold, modifier = Modifier.weight(1f))
        if (Auth.isOwner) { T("Mọi tài khoản", 11.sp, color = C.inkSoft); Spacer(Modifier.width(6.dp)); Switch(all, { all = it }, colors = SwitchDefaults.colors(checkedTrackColor = C.good)) }
        else T("${list.size} thiết bị", 11.sp, color = C.inkSoft)
    }
    ErrorLine(d.error)
    if (d.data == null && d.error == null) { Thinking(listOf("Đang tải thiết bị đang đăng nhập…", "Sắp xong…")); return }
    val groups = if (all) list.groupBy { it["userId"].s }.values.sortedByDescending { g -> g.any { it["current"].b } } else listOf(list)
    groups.forEach { g ->
        if (all) Row(verticalAlignment = Alignment.CenterVertically) { Avatar(g.first()["name"].s, 24.dp); Spacer(Modifier.width(8.dp)); T(g.first()["name"].sn ?: g.first()["email"].s, 12.sp, FontWeight.Bold); T("  ${g.first()["email"].s} · ${g.size} máy", 10.sp, color = C.inkSoft, maxLines = 1) }
        Panel(0.dp) {
            g.forEachIndexed { i, s ->
                val cur = s["current"].b; val sid = s["id"].s
                Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    IconBox(clientIcon(s["client"].s), if (cur) C.good else C.ink); Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            T(s["device"].sn ?: "Không rõ", 13.sp, FontWeight.SemiBold, maxLines = 1, modifier = Modifier.weight(1f, false))
                            if (cur) { Spacer(Modifier.width(6.dp)); Tag("Máy này", Tone.Green) }
                        }
                        s["methodLabel"].sn?.let { Tag(it, Tone.Gray) }
                        T(listOfNotNull(s["place"].sn, s["ip"].sn, "lần cuối " + Fmt.ago(s["lastSeenAt"].sn)).joinToString(" · "), 10.sp, color = C.inkSoft, maxLines = 2)
                    }
                    if (!cur) TextButton({ scope.launch { removing = removing + sid; try { Api.delete("/api/auth/sessions?id=" + Api.enc(sid)); Notice.show("Đã đăng xuất ${s["device"].s}.") } catch (e: Exception) { Notice.show(e.message, true) }; removing = removing - sid; d.reload() } }, enabled = sid !in removing) {
                        T(if (sid in removing) "…" else "Đăng xuất", 12.sp, FontWeight.Bold, C.bad)
                    }
                }
                if (i < g.lastIndex) Divider0(56.dp)
            }
        }
    }
    val mine = list.firstOrNull { it["current"].b }?.get("userId")?.s
    val others = list.count { !it["current"].b && (mine == null || it["userId"].s == mine) }
    Panel(0.dp) {
        Row(Modifier.fillMaxWidth().clickable(enabled = others > 0) { confirmOthers = true }.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.AutoMirrored.Filled.Logout, null, tint = if (others > 0) C.bad else C.gray); Spacer(Modifier.width(12.dp))
            T("Đăng xuất mọi máy khác", 13.sp, FontWeight.SemiBold, if (others > 0) C.ink else C.inkSoft, modifier = Modifier.weight(1f)); Icon(Icons.Filled.ChevronRight, null, tint = C.inkSoft)
        }
    }
    if (confirmOthers) SafeAlert({ confirmOthers = false }, title = { T("Đăng xuất mọi máy khác?", 15.sp, FontWeight.Bold) }, text = { T("Mọi máy khác đang vào tài khoản của bạn sẽ phải đăng nhập lại. Máy này vẫn giữ đăng nhập.", 13.sp) },
        confirmButton = { TextButton({ confirmOthers = false; scope.launch { try { val r = Api.delete("/api/auth/sessions?others=1"); Notice.show("Đã đăng xuất ${r["removed"].i} máy khác.") } catch (e: Exception) { Notice.show(e.message, true) }; d.reload() } }) { T("Đăng xuất", 14.sp, FontWeight.Bold, C.bad) } },
        dismissButton = { TextButton({ confirmOthers = false }) { T("Hủy", 14.sp) } }, containerColor = C.card)
}
