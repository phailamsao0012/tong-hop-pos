package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// Đợt 1 Android "đủ như iPhone": màn Chờ duyệt / Chưa cấp quyền (LoginMore.swift PendingApprovalView),
// màn Của tôi / Team + Top 3 (CuaToi.swift), Xoá tài khoản (AccountDelete.swift). Logic thuần ở CuaToiLogic.kt, PhamVi.kt.

// ---------- Chờ duyệt / Chưa cấp quyền ----------

/** Không tab, không số. Hỏi lại /api/auth/me mỗi 15 giây hoặc bấm "Kiểm tra ngay"; được duyệt thì vào app ngay. */
@Composable fun PendingScreen() {
    TabStack { PendingContent() }
}

@Composable private fun PendingContent() {
    val nav = LocalNav.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val owner = LocalLifecycleOwner.current
    var checking by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var note by remember { mutableStateOf<String?>(null) }
    val me = Auth.info
    suspend fun check(manual: Boolean) {
        if (checking) return
        if (manual) { checking = true; error = null; note = null }
        try {
            val fresh = Api.me()
            val m = MeInfo.from(fresh)
            if (m != null && m.userId.isNotEmpty()) {
                Auth.me = fresh; error = null
                if (manual && m.pending) note = "Tài khoản vẫn đang chờ chủ hệ thống duyệt."
                else if (manual && m.chuaCapQuyen) note = "Tài khoản vẫn chưa được cấp quyền."
            }
        } catch (e: ApiError) {
            if (e.code == 401) { Api.session = null; Auth.expired = true; Auth.me = null; Auth.state = Auth.State.SignedOut }
            else if (manual) error = e.message
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { if (manual) error = loadErrorText(e) }
        finally { if (manual) checking = false }
    }
    LaunchedEffect(Unit) { owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { while (true) { delay(15_000); check(false) } } }
    val chuaCap = me?.pending != true && me?.chuaCapQuyen == true
    Column(Modifier.fillMaxSize().background(C.cream).statusBarsPadding().navigationBarsPadding().verticalScroll(rememberScrollState())
        .wrapContentWidth().widthIn(max = 480.dp).fillMaxWidth().padding(horizontal = 24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Spacer(Modifier.height(40.dp))
        Box(Modifier.size(88.dp).clip(CircleShape).background(C.cell), contentAlignment = Alignment.Center) { Icon(Icons.Filled.HourglassTop, null, tint = C.brand, modifier = Modifier.size(40.dp)) }
        T(if (chuaCap) "Tài khoản chưa được cấp quyền" else "Tài khoản đang chờ duyệt", 22.sp, FontWeight.Bold, align = TextAlign.Center)
        T(if (chuaCap) me?.loiNhacQuyen ?: "" else "Chủ hệ thống MEGATECH sẽ duyệt và cấp quyền cho tài khoản của bạn. Khi được duyệt, app tự mở, không cần đăng nhập lại.",
            14.sp, color = C.inkSoft, align = TextAlign.Center)
        me?.email?.takeIf { it.isNotEmpty() }?.let { T(maskEmail(it), 12.sp, color = C.inkSoft) }
        if (error != null) ErrorLine(error) else note?.let { T(it, 12.sp, color = C.inkSoft, align = TextAlign.Center) }
        Box(Modifier.thinkingBorder(checking, RoundedCornerShape(12.dp))) {
            PrimaryButton(if (checking) "Đang kiểm tra…" else "Kiểm tra ngay", Icons.Filled.Refresh, C.brandDeep) { if (!checking) scope.launch { check(true) } }
        }
        OutlinedButton({ scope.launch { Auth.signOut() } }, Modifier.fillMaxWidth()) { T("Đăng xuất", 14.sp, FontWeight.SemiBold) }
        OutlinedButton({ nav.push(Screen.DeleteAccount) }, Modifier.fillMaxWidth()) { T("Xoá tài khoản", 14.sp, FontWeight.SemiBold, C.bad) }
        T("Chính sách bảo mật", 12.sp, color = C.inkSoft, modifier = Modifier.clickable { openUrl(ctx, Api.base + "/privacy") })
        Spacer(Modifier.height(24.dp))
    }
}

// ---------- Của tôi / Team ----------

/** Mục đầu thanh dưới của tài khoản giới hạn ("cua-toi" / "team"). */
@Composable fun CuaToiScreen() {
    val selectTab = LocalSelectTab.current
    val me = Auth.info
    val pv = me?.phamVi
    val laTeam = pv?.xem == "team"
    val boPhan = pv?.boPhan ?: ""
    var muc by rememberSaveable { mutableStateOf("team") }
    var truoc by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(Unit) { HideMoney.load() }
    TabPage(header = {
        BigHeader(if (laTeam) "Team" else "Của tôi", "Xin chào") {
            SquareAction(if (HideMoney.on) Icons.Filled.VisibilityOff else Icons.Filled.Visibility) { HideMoney.toggle() }
        }
    }) {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            T(me?.displayName ?: "", 20.sp, FontWeight.Bold)
            val sub = listOfNotNull(pv?.tenBoPhan, pv?.team?.firstNotNullOfOrNull { it.ten }).filter { it.isNotEmpty() }.joinToString(" · ")
            if (sub.isNotEmpty()) T(sub, 12.sp, color = C.inkSoft)
        }
        if (laTeam) Segmented(muc, listOf("team" to "Team", "toi" to "Của tôi", "hang" to "Xếp hạng")) { muc = it }
        Segmented(truoc, listOf(false to "Tháng này", true to "Tháng trước")) { truoc = it }
        when (if (laTeam) muc else "toi") {
            "team" -> when (boPhan) {
                // Máy chủ đã thu số về team của leader / mentor.
                "sale", "cskh" -> {
                    T("Số từng người trong team · ${if (truoc) "Tháng trước" else "Tháng này"} · ${if (AppPos.pos.isEmpty()) "Tất cả POS" else "POS " + Pos.name(AppPos.pos)}", 12.sp, color = C.inkSoft)
                    StaffTableBlock(boPhan, if (truoc) Period.Last else Period.Month, AppPos.pos)
                }
                "mkt" -> Panel {
                    T("Người trong team MKT", 15.sp, FontWeight.Bold)
                    T("Số của từng marketer trong team nằm ở mục MKT.", 12.sp, color = C.inkSoft)
                    OutlineButton("Mở mục MKT") { selectTab(MainTab.Mkt) }
                }
                else -> Panel { T("Tài khoản chưa rõ bộ phận.", 13.sp, color = C.inkSoft) }
            }
            "hang" -> TopBlock(boPhan, truoc, caBang = true)
            else -> {
                SoThangBlock(CuaToiChu.thang(truoc))
                if (boPhan in listOf("sale", "cskh", "mkt")) TopBlock(boPhan, truoc, caBang = false)
                if (pv?.muc?.contains("voucher") == true) Panel {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.QrCodeScanner, null, tint = C.brand); Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) { T("Kiểm mã voucher", 15.sp, FontWeight.Bold); T("Sắp có trên Android (đợt sau). Dùng trên iPhone hoặc web.", 12.sp, color = C.inkSoft) }
                    }
                }
            }
        }
    }
}

/** Thẻ xanh "Doanh thu … của tôi" + 4 ô số theo bộ phận. Máy chủ chưa trả (soThang null, 403/404) thì báo ẩn, không đoán số. */
@Composable fun SoThangBlock(thang: String) {
    var info by remember { mutableStateOf(false) }
    val l = load("so-thang", thang) {
        try { SoThang.from(Api.get(CuaToiChu.caNhanSoPath(thang))["soThang"]) }
        catch (e: ApiError) { if (e.code == 403 || e.code == 404 || e.code == 405) null else throw e }
    }
    val s = l.data
    when {
        s != null -> {
            val (nhan, v) = CuaToiChu.chinh(s)
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(C.brandDeep).padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    T("$nhan · tháng ${s.thang?.takeLast(2) ?: ""}", 13.sp, color = Color.White.copy(alpha = .85f), modifier = Modifier.weight(1f))
                    Icon(Icons.Outlined.Info, "Cách tính", tint = Color.White, modifier = Modifier.size(22.dp).clickable { info = true })
                }
                T(if (HideMoney.on) "•••" else Fmt.shortVnd(v), 34.sp, FontWeight.Bold, Color.White, 1)
                val k = s.kpi
                if (k?.mucTieu != null) LinearProgressIndicator({ ((k.phanTram ?: 0.0) / 100).coerceIn(0.0, 1.0).toFloat() }, Modifier.fillMaxWidth().height(6.dp).clip(CircleShape), color = C.lime, trackColor = Color.White.copy(alpha = .25f))
                T(CuaToiChu.kpiDong(k, HideMoney.on), 12.sp, color = Color.White.copy(alpha = .9f))
            }
            val o = CuaToiChu.o(s, HideMoney.on)
            o.chunked(2).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    row.forEach { c ->
                        Column(Modifier.weight(1f).heightIn(min = 92.dp).clip(RoundedCornerShape(16.dp)).background(C.card).padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            T(c.nhan, 12.sp, color = C.inkSoft, maxLines = 2)
                            T(c.giaTri, 22.sp, FontWeight.Bold, if (c.do_) C.bad else C.ink, 1)
                            T(c.dong, 11.sp, color = C.inkSoft, maxLines = 2)
                        }
                    }
                    if (row.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            if (s.start != null && s.end != null) T("Số của chính bạn, từ ${Fmt.day(s.start)} đến ${Fmt.day(s.end)}.", 12.sp, color = C.inkSoft)
            if (info) InfoSheet("Cách tính", s.cach.entries.joinToString("\n\n") { "${it.key}: ${it.value}" }.ifEmpty { "Máy chủ chưa gửi cách tính cho các số này." }) { info = false }
        }
        l.error != null -> Panel { T(l.error ?: "Chưa tải được số tháng của bạn.", 12.sp, color = C.inkSoft); OutlineButton("Tải lại") { l.reload() } }
        l.loading -> Skeleton(160.dp)
        else -> Panel { T("Chưa có số tháng của bạn. Máy chủ chưa trả số này, hoặc tài khoản chưa nối với người trên POS.", 12.sp, color = C.inkSoft) }
    }
}

/** Top 1-2-3 của bộ phận (nhân viên) hoặc cả bảng (leader, mentor). 403/404 thì ẩn. */
@Composable fun TopBlock(boPhan: String, truoc: Boolean, caBang: Boolean) {
    // Màn nhân viên: Top cùng phạm vi với số "Của tôi" (mọi POS). Bảng đầy đủ của leader, mentor theo POS đang chọn.
    val posLoc = if (caBang) AppPos.pos else ""
    val (a, b) = (if (truoc) Period.Last else Period.Month).range
    val l = load("top", boPhan, truoc, posLoc) {
        try { TopBao.from(Api.get(CuaToiChu.topPath(boPhan, a, b, posLoc))) }
        catch (e: ApiError) { if (e.code == 403 || e.code == 404 || e.code == 405) null else throw e }
    }
    val bao = l.data
    if (bao == null) {
        if (l.error != null) Panel { T(l.error ?: "Chưa tải được bảng xếp hạng.", 12.sp, color = C.inkSoft); OutlineButton("Tải lại") { l.reload() } }
        else if (l.loading) Skeleton(120.dp)
        return
    }
    Panel {
        Row(verticalAlignment = Alignment.Bottom) {
            T(if (bao.caBang == true) "Xếp hạng" else "Top ${CuaToiChu.tenBoPhan(boPhan)}", 15.sp, FontWeight.Bold, modifier = Modifier.weight(1f))
            T("theo ${(bao.ten ?: "chỉ số đang đặt").lowercase()}", 12.sp, color = C.inkSoft)
        }
        T("${if (truoc) "Tháng trước" else "Tháng này"} · ${if (posLoc.isEmpty()) "mọi POS" else "POS ${Pos.name(posLoc)}"}", 11.sp, color = C.inkSoft)
        if (bao.caBang == true) {
            bao.dong.forEach { d ->
                Row(Modifier.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    T(d.hang?.let { "$it." } ?: "–", 13.sp, color = C.inkSoft, modifier = Modifier.width(32.dp))
                    T(d.ten ?: "–", 13.sp, if (d.minh == true) FontWeight.Bold else FontWeight.Normal, maxLines = 1, modifier = Modifier.weight(1f))
                    T(if (d.hang == null) CuaToiChu.lyDo(d.lyDo) ?: "–" else CuaToiChu.chu(CuaToiChu.giaTri(d, bao.chiSo), bao.donVi, HideMoney.on), 13.sp)
                }
            }
        } else {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                bao.dong.filter { (it.hang ?: 9) <= 3 }.take(3).forEach { d ->
                    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Box(Modifier.size(24.dp).clip(CircleShape).background(medal(d.hang)), contentAlignment = Alignment.Center) { T("${d.hang ?: 0}", 12.sp, FontWeight.Bold, Color.White) }
                        T(d.ten ?: "–", 12.sp, FontWeight.Bold, maxLines = 1)
                        T(CuaToiChu.chu(CuaToiChu.giaTri(d, bao.chiSo), bao.donVi, HideMoney.on), 12.sp, color = C.inkSoft, maxLines = 1)
                    }
                }
            }
        }
        CuaToiChu.hangCuaToi(bao, HideMoney.on)?.let { h ->
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(C.brand.copy(alpha = .08f)).padding(horizontal = 10.dp, vertical = 7.dp)) {
                T("Hạng của tôi", 13.sp, FontWeight.Bold, C.brand, modifier = Modifier.weight(1f)); T(h, 13.sp)
            }
        }
        bao.cach?.takeIf { it.isNotEmpty() }?.let { T(it, 11.sp, color = C.inkSoft) }
    }
}

private fun medal(h: Int?) = when (h) { 1 -> Color(0xFFC9A326); 2 -> Color(0xFF99A6A1); else -> Color(0xFFBA783D) }

// ---------- Xoá tài khoản ----------

/** Máy chủ xoá thật tài khoản (POST /api/auth/delete-account). Chưa có chức năng thì báo rõ, không giả vờ đã xoá. */
@Composable fun DeleteAccountScreen() {
    val act = LocalContext.current as FragmentActivity
    val scope = rememberCoroutineScope()
    var password by remember { mutableStateOf("") }
    var typed by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var asking by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { if (Auth.info?.hasPassword == null) runCatching { Api.me() }.onSuccess { if (MeInfo.from(it)?.userId?.isNotEmpty() == true) Auth.me = it } }
    val me = Auth.info
    val usesPassword = XoaTaiKhoan.dungMatKhau(me)
    val prov = me?.providers ?: emptyList()
    val appleOnly = !usesPassword && "apple" in prov && "google" !in prov
    val googleOnly = !usesPassword && !appleOnly
    val confirmed = XoaTaiKhoan.xacNhan(typed) && !busy
    val ready = confirmed && (!usesPassword || password.isNotEmpty())
    fun run() = scope.launch {
        busy = true; error = null; notice = null
        try {
            Api.deleteAccount(if (usesPassword) password else null)
            Auth.forgetAccount(); Notice.show("Đã xoá tài khoản.")
        } catch (e: ApiError) {
            error = if (e.code == 404 || e.code == 405) "Máy chủ chưa có chức năng xoá tài khoản. Chưa có gì bị xoá." else e.message
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { error = loadErrorText(e) }
        finally { busy = false }
    }
    SubPage("Xoá tài khoản") {
        Panel {
            T("Xoá tài khoản sẽ xoá hẳn tài khoản đăng nhập MEGATECH của bạn trên máy chủ: email đăng nhập, mật khẩu, mã 2 lớp, thiết bị và phiên đăng nhập, liên kết Apple / Google. Mọi máy đang đăng nhập sẽ bị đăng xuất. Không khôi phục được.", 13.sp)
            T("Đơn hàng, doanh số và hồ sơ nhân sự là dữ liệu của công ty, không bị xoá theo tài khoản; nhật ký chỉ giữ dòng \"đã xoá tài khoản\" theo quy định.", 12.sp, color = C.inkSoft)
        }
        T("Xác nhận", 13.sp, FontWeight.Bold, C.inkSoft)
        if (usesPassword) Field(password, "Mật khẩu hiện tại", password = true) { password = it }
        Field(typed, "Gõ chữ XOA để xác nhận") { typed = it }
        T("Gõ chữ XOA để xác nhận xoá vĩnh viễn tài khoản (chấp nhận cả XOÁ / XÓA khi bật bộ gõ tiếng Việt).", 11.sp, color = C.inkSoft)
        notice?.let { T(it, 12.sp, color = C.good) }
        error?.let { T(it, 12.sp, color = C.bad) }
        if (appleOnly) {
            T("Tài khoản chỉ đăng nhập bằng Apple: xoá trên app iPhone (xác nhận bằng Apple) hoặc nhờ chủ hệ thống.", 12.sp, color = C.inkSoft)
        } else {
            if (googleOnly) {
                OutlinedButton({
                    scope.launch {
                        busy = true; error = null; notice = null
                        try {
                            val step = GoogleLogin.signIn(act, Api.remember)
                            if (step != null) {
                                if (step["step"].s == "done") {
                                    runCatching { Api.me() }.onSuccess { Auth.me = it }
                                    notice = "Đã xác thực lại Google. Bạn có thể bấm \"Xoá tài khoản vĩnh viễn\" bên dưới."
                                    if (XoaTaiKhoan.xacNhan(typed)) asking = true
                                } else error = "Tài khoản bật mã ứng dụng: đăng xuất rồi đăng nhập lại bằng Google, sau đó xoá trong 10 phút."
                            }
                        } catch (e: ApiError) { error = e.message } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { error = loadErrorText(e) }
                        finally { busy = false }
                    }
                }, Modifier.fillMaxWidth(), enabled = !busy && GoogleLogin.enabled) { T("Đăng nhập lại Google để xác nhận xoá", 13.sp, FontWeight.SemiBold) }
                T("Tài khoản đăng nhập bằng Google: máy chủ yêu cầu phiên Google mới trong vòng 10 phút. Nếu phiên đã cũ, bấm \"Đăng nhập lại Google để xác nhận xoá\" ngay tại đây.", 11.sp, color = C.inkSoft)
            }
            Button({ asking = true }, Modifier.fillMaxWidth(), enabled = ready, colors = ButtonDefaults.buttonColors(containerColor = C.bad)) {
                T(if (busy) "Đang xoá…" else "Xoá tài khoản vĩnh viễn", 14.sp, FontWeight.Bold, Color.White)
            }
        }
    }
    if (asking) SafeAlert({ asking = false },
        confirmButton = { TextButton({ asking = false; run() }) { T("Xoá vĩnh viễn", 14.sp, FontWeight.Bold, C.bad) } },
        dismissButton = { TextButton({ asking = false }) { T("Hủy", 14.sp) } },
        title = { T("Xoá hẳn tài khoản này?", 17.sp, FontWeight.Bold) }, text = { T("Hành động này không thể khôi phục.", 13.sp) })
}
