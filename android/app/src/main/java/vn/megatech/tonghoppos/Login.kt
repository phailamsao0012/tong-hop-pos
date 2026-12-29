package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// 29/12: chép theo iPhone bản 32 (LoginShell / LoginView / Unlock / Nut / LoginMore): nền sáng, linh vật logo đứng trên thẻ.
// Không chép: "Quên mật khẩu?" (iPhone chỉ hiện thông báo, máy chủ không có đường riêng), nút Apple, "Tạo tài khoản mới".

/** Màu riêng màn vào (Brand của iPhone, Unlock.swift). */
private object Brand {
    val ink get() = if (Theme.dark) Color.White else Color(0xFF13261A)
    val mint get() = if (Theme.dark) Color(0xFFA7C6B3) else Color(0xFF4E685D)
    val field get() = if (Theme.dark) Color.White.copy(alpha = .08f) else Color.White.copy(alpha = .92f)
    val line get() = if (Theme.dark) Color.White.copy(alpha = .18f) else Color(0x38186932)
    val lime get() = if (Theme.dark) Color(0xFFD9F36D) else Color(0xFF186932)
    val limeInk get() = if (Theme.dark) Color(0xFF14372D) else Color.White
}

/** vuvanvu@gmail.com → vu***@gmail.com */
fun maskEmail(e: String): String { val at = e.indexOf('@'); return if (at <= 0) e else e.take(minOf(2, at)) + "***" + e.substring(at) }

/** Nút chính (NutChinhStyle): nền xanh thương hiệu, chữ trắng 16 đậm, cao 54, bo 16; bấm thì sẫm lại; tắt thì xám. */
@Composable private fun NutChinh(title: String, icon: ImageVector? = null, enabled: Boolean = true, busy: Boolean = false, onClick: () -> Unit) {
    val src = remember { MutableInteractionSource() }
    val pressed by src.collectIsPressedAsState()
    val on = enabled || busy
    val shape = RoundedCornerShape(16.dp)
    Row(Modifier.fillMaxWidth().heightIn(min = 54.dp)
        .then(if (on && !Theme.dark) Modifier.shadow(8.dp, shape, clip = false, ambientColor = P.brand.copy(alpha = .28f), spotColor = P.brand.copy(alpha = .28f)) else Modifier)
        .thinkingBorder(busy, shape).clip(shape).background(if (!on) P.vien else if (pressed) P.chinhAn else P.brand)
        .clickable(src, ind(), enabled = enabled && !busy, role = Role.Button) { onClick() }.padding(horizontal = 16.dp),
        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        val ink = if (on) Color.White else P.muted
        if (icon != null) { Icon(icon, null, tint = ink, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(8.dp)) }
        T(if (busy) "Đang xử lý…" else title, 16.sp, FontWeight.Bold, ink, 1)
    }
}

/** Nút phụ (NutPhuStyle): nền xanh nhạt, chữ xanh đậm 16, cao 50 (nhỏ: 44, chữ 14). */
@Composable private fun NutPhu(title: String, icon: ImageVector? = null, nho: Boolean = false, enabled: Boolean = true, onClick: () -> Unit) {
    val src = remember { MutableInteractionSource() }
    val pressed by src.collectIsPressedAsState()
    val shape = RoundedCornerShape(16.dp)
    Row(Modifier.fillMaxWidth().heightIn(min = if (nho) 44.dp else 50.dp).clip(shape).background(if (pressed) P.phuAn else P.oHinh)
        .clickable(src, ind(), enabled = enabled, role = Role.Button) { onClick() }.padding(horizontal = 14.dp),
        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        if (icon != null) { Icon(icon, null, tint = P.chuPhu, modifier = Modifier.size(if (nho) 16.dp else 18.dp)); Spacer(Modifier.width(6.dp)) }
        T(title, if (nho) 14.sp else 16.sp, FontWeight.SemiBold, P.chuPhu, 2, align = TextAlign.Center)
    }
}

@Composable private fun ind() = androidx.compose.foundation.LocalIndication.current

/** Nhãn trên ô nhập (mtFont .cardHeader). */
@Composable private fun NhanO(text: String) { T(text, 15.sp, FontWeight.SemiBold, Brand.ink, 1) }

/**
 * Ô nhập (oNhapVao): cao tối thiểu 54, bo 18, nền trắng 92%; đang gõ viền xanh 2, sai viền đỏ 2, thường viền nhạt 1.
 * `trailing`: nút con mắt của ô mật khẩu.
 */
@Composable private fun ONhap(value: String, placeholder: String, keyboard: KeyboardType, onChange: (String) -> Unit, modifier: Modifier = Modifier,
    password: Boolean = false, shown: Boolean = false, sai: Boolean = false, ime: ImeAction = ImeAction.Done, onIme: () -> Unit = {},
    onFocus: (Boolean) -> Unit = {}, trailing: (@Composable () -> Unit)? = null) {
    var focused by remember { mutableStateOf(false) }
    val shape = RoundedCornerShape(18.dp)
    val border = when { focused -> P.brand; sai -> P.baoA; else -> Brand.line }
    BasicTextField(value, onChange, modifier.fillMaxWidth().onFocusChanged { focused = it.isFocused; onFocus(it.isFocused) },
        singleLine = true, textStyle = TextStyle(color = Brand.ink, fontSize = 17.sp), cursorBrush = SolidColor(P.brand),
        visualTransformation = if (password && !shown) PasswordVisualTransformation() else VisualTransformation.None,
        keyboardOptions = KeyboardOptions(keyboardType = if (password && shown) KeyboardType.Text else keyboard, imeAction = ime, autoCorrectEnabled = false),
        keyboardActions = KeyboardActions(onAny = { onIme() }),
        decorationBox = { inner ->
            Row(Modifier.fillMaxWidth().heightIn(min = 54.dp).clip(shape).background(Brand.field).border(if (focused || sai) 2.dp else 1.dp, border, shape)
                .padding(start = 18.dp, end = if (trailing != null) 4.dp else 18.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.weight(1f)) {
                    if (value.isEmpty()) T(placeholder, 17.sp, color = Brand.ink.copy(alpha = .45f), maxLines = 1)
                    inner()
                }
                trailing?.invoke()
            }
        })
}

/** Câu báo dưới ô (CauBaoVao): sai đỏ, thông tin xám. */
@Composable private fun CauBao(msg: String?, sai: Boolean = true, giua: Boolean = false) {
    if (msg == null) return
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (giua) Arrangement.Center else Arrangement.Start, verticalAlignment = Alignment.CenterVertically) {
        val c = if (sai) P.baoA else P.muted
        Icon(if (sai) Icons.Filled.Warning else Icons.Filled.Info, null, Modifier.size(16.dp), tint = c); Spacer(Modifier.width(6.dp))
        T(msg, 13.5.sp, FontWeight.SemiBold, c, align = if (giua) TextAlign.Center else null)
    }
}

/** Tiêu đề chữ chuyển màu (LoginTitle): sáng xanh 0x1D7A3A → 0x0F4A24, tối xanh chanh → bạc hà. */
@Composable private fun LoginTitle(text: String, size: Int = 30) {
    val brush = if (Theme.dark) Brush.verticalGradient(listOf(Color(0xFFE4F99A), Color(0xFF8BD5AB))) else Brush.verticalGradient(listOf(Color(0xFF1D7A3A), Color(0xFF0F4A24)))
    Text(text, Modifier.fillMaxWidth().semantics { heading() }, style = TextStyle(brush = brush, fontSize = size.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.5).sp, textAlign = TextAlign.Center))
}

/**
 * Khung màn vào (LoginShell): nền EntryBackdrop, linh vật logo đứng trên mép thẻ trắng; sai thì thẻ và linh vật cùng rung.
 * Khoảng trên co theo chiều cao màn hình (88…156).
 */
@Composable private fun LoginShell(mood: MascotMood, gaze: Pair<Float, Float>, shakes: Int, content: @Composable ColumnScope.() -> Unit) {
    val shake by rememberShake(shakes)
    Box(Modifier.fillMaxSize()) {
        EntryBackdrop()
        BoxWithConstraints(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()) {
            val (top, mascotW, innerTop) = loginTopSpace(maxHeight.value)
            val minH = maxHeight
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                Box(Modifier.fillMaxWidth().heightIn(min = minH).padding(horizontal = 16.dp, vertical = 12.dp), contentAlignment = Alignment.Center) {
                    Box(Modifier.widthIn(max = 420.dp).fillMaxWidth().offset(x = shake.dp), contentAlignment = Alignment.TopCenter) {
                        val shape = RoundedCornerShape(24.dp)
                        Column(Modifier.padding(top = top.dp).fillMaxWidth()
                            .then(if (Theme.dark) Modifier else Modifier.shadow(20.dp, shape, clip = false, ambientColor = Color(0x1F0A2A15), spotColor = Color(0x1F0A2A15)))
                            .clip(shape).background(if (Theme.dark) Color(0xF712211B) else Color(0xE6FFFFFF))
                            .border(1.dp, if (Theme.dark) Color(0x33A7C6B3) else Color(0x1F186932), shape)
                            .padding(start = 18.dp, end = 18.dp, top = innerTop.dp, bottom = 20.dp),
                            verticalArrangement = Arrangement.spacedBy(14.dp), content = content)
                        PoppingMascot(mood, gaze, mascotW.dp)
                    }
                }
            }
        }
    }
}

/** 6 ô số to cho mã xác minh: ô đang nhập viền xanh 2, đủ 6 số thì gọi onDone. */
@Composable private fun CodeBoxes(value: String, busy: Boolean, onFocus: (Boolean) -> Unit, onChange: (String) -> Unit) {
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
    BasicTextField(value, { onChange(it.filter(Char::isDigit).take(6)) }, Modifier.fillMaxWidth().focusRequester(focus).onFocusChanged { onFocus(it.isFocused) }.semantics { contentDescription = "Mã 6 số" },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword), singleLine = true,
        decorationBox = { _ ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                repeat(6) { i ->
                    val ch = value.getOrNull(i)
                    val active = i == value.length.coerceAtMost(5)
                    val shape = RoundedCornerShape(18.dp)
                    Box(Modifier.weight(1f).heightIn(min = 60.dp).thinkingBorder(busy, shape).clip(shape).background(Brand.field)
                        .border(if (active && !busy) 2.dp else 1.dp, if (active && !busy) Brand.lime else Brand.line, shape),
                        contentAlignment = Alignment.Center) { T(ch?.toString() ?: "", 28.sp, FontWeight.Bold, Brand.ink, 1) }
                }
            }
        })
}

/**
 * Màn đăng nhập: "Chào mừng trở lại" khi đã từng đăng nhập (mở phiên đã lưu bằng vân tay / khuôn mặt), form email + mật khẩu.
 * Sau mật khẩu có thể là: mã ứng dụng (totp), mã email (otp), hoặc duyệt trên app khác (approve).
 * Linh vật nhìn theo email, che mắt khi gõ mật khẩu, hé mắt khi hiện mật khẩu, buồn và rung thẻ khi sai.
 */
@Composable fun LoginScreen(act: FragmentActivity) {
    val scope = rememberCoroutineScope()
    val ctx = LocalContext.current
    val focusManager = LocalFocusManager.current
    val welcome = Auth.state == Auth.State.Welcome
    val last = Api.lastEmail
    var form by remember(welcome) { mutableStateOf(!welcome) }
    var email by remember { mutableStateOf(last ?: "") }
    var password by remember { mutableStateOf("") }
    var keep by remember { mutableStateOf(Api.remember) }
    var prompted by remember { mutableStateOf(false) }
    var code by remember { mutableStateOf("") }
    var challenge by remember { mutableStateOf<J?>(null) }
    var approve by remember { mutableStateOf<J?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    // Linh vật: ô đang gõ, hiện mật khẩu, cảm xúc tạm (buồn khi sai), số lần rung.
    var focus by remember { mutableStateOf<MascotPick.Field?>(null) }
    var showPassword by remember { mutableStateOf(false) }
    var feel by remember { mutableStateOf<MascotMood?>(null) }
    var shakes by remember { mutableIntStateOf(0) }
    val passwordFocus = remember { FocusRequester() }
    LaunchedEffect(error) {
        if (error != null) { feel = MascotMood.Sad; shakes++; delay(1600); if (feel == MascotMood.Sad) feel = null }
    }

    fun signedIn() = scope.launch {
        if (keep) Api.lastEmail = email.trim().lowercase().ifEmpty { Api.lastEmail }
        feel = MascotMood.Happy
        Auth.restore()
        // 29/12: máy chủ vừa nhận mật khẩu mà hỏi lại phiên vẫn trượt thì báo rõ, không quay về "Phiên đã hết hạn".
        if (Auth.state != Auth.State.SignedIn) {
            Auth.expired = false; form = true; feel = null
            error = Auth.loiSauDangNhap(Api.session != null)
        }
    }
    fun bio() {
        AppLock.authenticate(act, "Đăng nhập MEGATECH", "Xác thực để mở phiên đã lưu trên máy này") { ok ->
            if (ok) scope.launch { AppLock.locked = false; busy = true; Auth.restore(); busy = false; if (Auth.state != Auth.State.SignedIn) { form = true; if (!Auth.expired) error = "Không kết nối được máy chủ." } }
        }
    }
    fun submit() = scope.launch {
        focusManager.clearFocus()
        busy = true; error = null
        try {
            Api.remember = keep
            val step0 = challenge?.let { Api.send("/api/auth/verify", "POST", mapOf("challengeId" to it["challengeId"].s, "code" to code, "kind" to if (it["step"].s == "totp") "totp" else "otp")) }
                ?: Api.send("/api/auth/login", "POST", mapOf("email" to email.trim(), "password" to password, "remember" to keep))
            // Mã ứng dụng sau đăng nhập Google trên app: máy chủ có thể trả megatech://login?code=… (bước "app").
            val step = GoogleLogin.finish(step0)
            when (step["step"].s) {
                "done" -> signedIn()
                "approve" -> { approve = step; challenge = null }
                else -> { challenge = step; code = "" }
            }
        } catch (e: Exception) { error = e.message ?: "Không kết nối được máy chủ."; if (challenge != null) code = "" } finally { busy = false }
    }
    fun google() = scope.launch {
        busy = true; error = null
        try {
            Api.remember = keep
            val step = GoogleLogin.signIn(act, keep) ?: return@launch
            when (step["step"].s) {
                "done" -> signedIn()
                "approve" -> { approve = step; challenge = null }
                else -> { challenge = step; code = "" }
            }
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { error = e.message ?: "Không kết nối được máy chủ." } finally { busy = false }
    }
    fun switchAccount() = scope.launch { Api.logout(); Api.lastEmail = null; email = ""; password = ""; Auth.expired = false; form = true; Auth.state = Auth.State.SignedOut }

    // Chờ duyệt trên app khác: hỏi mỗi 2 giây.
    approve?.let { ap ->
        LaunchedEffect(ap) {
            val until = System.currentTimeMillis() + ap["seconds"].i.coerceAtLeast(30) * 1000L
            while (true) {
                delay(2000)
                if (System.currentTimeMillis() > until) { approve = null; error = "Yêu cầu đã hết hạn, đăng nhập lại."; break }
                val st = runCatching { Api.send("/api/auth/qr", "POST", mapOf("action" to "poll", "id" to ap["requestId"].s, "pollToken" to ap["pollToken"].s))["status"].s }.getOrNull() ?: continue
                when (st) {
                    "done" -> { signedIn(); break }
                    "denied" -> { approve = null; error = "Yêu cầu bị từ chối."; break }
                    "expired", "invalid", "consumed" -> { approve = null; error = "Yêu cầu đã hết hạn, đăng nhập lại."; break }
                }
            }
        }
    }

    val ap = approve
    val ch = challenge
    val mood = MascotPick.mood(feel, focus, showPassword)
    val gaze = MascotPick.gaze(focus, email.length, code.length)
    LoginShell(mood, gaze, shakes) {
        // Phần đầu: tiêu đề + email đã che.
        Column(Modifier.fillMaxWidth().padding(bottom = 4.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            LoginTitle(when { ap != null -> "Duyệt trên điện thoại"; ch != null -> "Xác minh 2 lớp"; else -> "MEGATECH" })
            when {
                ap != null -> T("Mở app MEGATECH trên điện thoại kia và chọn số bên dưới.", 16.sp, color = Brand.mint, align = TextAlign.Center)
                ch != null -> T(if (ch["step"].s == "totp") "Nhập mã 6 số trong ứng dụng xác thực." else "Nhập mã 6 số đã gửi tới ${ch["to"].sn ?: "email"}.", 16.sp, color = Brand.mint, align = TextAlign.Center)
                else -> {
                    T(if (!last.isNullOrEmpty()) "Chào mừng trở lại · Hệ thống điều hành MEGATECH" else "Hệ thống điều hành MEGATECH", 16.sp, color = Brand.mint, align = TextAlign.Center)
                    if (!last.isNullOrEmpty()) Row(verticalAlignment = Alignment.CenterVertically) {
                        T(maskEmail(last) + "  ·  ", 16.sp, color = Brand.mint, maxLines = 1)
                        Text("Dùng tài khoản khác", color = Brand.ink, fontSize = 16.sp, textDecoration = TextDecoration.Underline,
                            modifier = Modifier.heightIn(min = 44.dp).wrapContentHeight().clickable(role = Role.Button) { switchAccount() })
                    }
                }
            }
        }
        when {
            ap != null -> {
                Column(Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Box(Modifier.padding(vertical = 6.dp).size(128.dp).thinkingBorder(true, RoundedCornerShape(28.dp), 2.5.dp).clip(RoundedCornerShape(28.dp)).background(Brand.lime), contentAlignment = Alignment.Center) {
                        T(ap["number"].s, 54.sp, FontWeight.Bold, Brand.limeInk, 1)
                    }
                    T("Đang chờ duyệt…", 16.sp, color = Brand.mint)
                }
                T("Trên app đang đăng nhập (iPhone hoặc Android), một bảng \"Có người đang đăng nhập?\" sẽ hiện ra. Chọn đúng số này rồi xác nhận.", 13.sp, color = Brand.mint, modifier = Modifier.fillMaxWidth(), align = TextAlign.Center)
                Spacer(Modifier.height(8.dp))
                when (ap["fallback"].s) {
                    "totp" -> NutPhu("Nhập mã ứng dụng xác thực", enabled = !busy) { challenge = J(org.json.JSONObject().put("step", "totp").put("challengeId", ap["challengeId"].s)); code = ""; approve = null }
                    "otp" -> NutPhu("Nhận mã qua email", enabled = !busy) {
                        scope.launch {
                            busy = true; error = null
                            try { challenge = Api.send("/api/auth/qr", "POST", mapOf("action" to "email", "id" to ap["requestId"].s, "pollToken" to ap["pollToken"].s)); code = ""; approve = null }
                            catch (e: Exception) { error = e.message } finally { busy = false }
                        }
                    }
                }
                CauBao(error, giua = true)
                NutPhu("Đăng nhập lại") { approve = null; error = null }
            }
            ch != null -> {
                val totp = ch["step"].s == "totp"
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Brand.field).border(1.dp, Brand.line, RoundedCornerShape(18.dp)).padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Box(Modifier.size(44.dp).clip(RoundedCornerShape(14.dp)).background(P.oHinh), contentAlignment = Alignment.Center) {
                        Icon(if (totp) Icons.Filled.Shield else Icons.Filled.MarkEmailUnread, null, Modifier.size(22.dp), tint = P.hinhA)
                    }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        T(if (totp) "Ứng dụng xác thực" else "Mã gửi qua email", 15.sp, FontWeight.SemiBold, Brand.ink)
                        T(if (totp) "Google Authenticator, 1Password… · mã đổi mỗi 30 giây" else "Kiểm tra hộp thư, cả mục Quảng cáo / Spam", 13.sp, color = Brand.mint)
                    }
                }
                CodeBoxes(code, busy, { focus = if (it) MascotPick.Field.Code else null }) { code = it; if (it.length == 6 && !busy) submit() }
                CauBao(error)
                NutChinh(if (busy) "Đang kiểm tra…" else "Xác minh", enabled = !busy && code.length == 6, busy = busy) { submit() }
                Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Button) { challenge = null; code = ""; error = null }, horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.AutoMirrored.Filled.Undo, null, Modifier.size(18.dp), tint = Brand.mint); Spacer(Modifier.width(6.dp)); T("Đăng nhập lại", 15.sp, FontWeight.SemiBold, Brand.mint)
                }
            }
            !form -> {
                // Ô vân tay / khuôn mặt 92×92 bo 28 nền xanh nhạt; bấm để thử lại (UnlockControls của iPhone).
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(Modifier.padding(vertical = 6.dp).size(92.dp).thinkingBorder(busy || AppLock.authing, RoundedCornerShape(28.dp), 2.5.dp).clip(RoundedCornerShape(28.dp)).background(P.oHinh)
                        .clickable(role = Role.Button) { bio() }.semantics { contentDescription = if (AppLock.canUse) "Thử lại vân tay / khuôn mặt" else "Nhập mật khẩu MEGATECH" }, contentAlignment = Alignment.Center) {
                        Icon(Icons.Filled.Fingerprint, null, tint = P.hinhA, modifier = Modifier.size(48.dp))
                    }
                    T(if (AppLock.canUse) "Chạm để mở bằng vân tay / khuôn mặt" else "Chạm để nhập mật khẩu MEGATECH", 13.5.sp, color = Brand.mint, align = TextAlign.Center)
                }
                CauBao(error, giua = true)
                NutPhu("Dùng email và mật khẩu", enabled = !busy) { email = ""; password = ""; error = null; form = true }
                LaunchedEffect(Unit) { if (!prompted) { prompted = true; bio() } }
            }
            else -> {
                if (Auth.expired) CauBao("Phiên đã hết hạn, nhập mật khẩu một lần.", sai = false)
                Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    NhanO("Email")
                    ONhap(email, "Email công ty", KeyboardType.Email, { email = it; if (error != null) error = null }, sai = error != null,
                        ime = ImeAction.Next, onIme = { runCatching { passwordFocus.requestFocus() } },
                        onFocus = { if (it) focus = MascotPick.Field.Email else if (focus == MascotPick.Field.Email) focus = null })
                    NhanO("Mật khẩu")
                    ONhap(password, "Nhập mật khẩu", KeyboardType.Password, { password = it; if (error != null) error = null }, Modifier.focusRequester(passwordFocus),
                        password = true, shown = showPassword, sai = error != null, ime = ImeAction.Go, onIme = { if (email.isNotBlank() && password.isNotEmpty() && !busy) submit() },
                        onFocus = { if (it) focus = MascotPick.Field.Password else if (focus == MascotPick.Field.Password) focus = null }) {
                        Box(Modifier.size(44.dp).clickable(role = Role.Button) { showPassword = !showPassword }
                            .semantics { contentDescription = if (showPassword) "Ẩn mật khẩu" else "Hiện mật khẩu" }, contentAlignment = Alignment.Center) {
                            Icon(if (showPassword) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, null, Modifier.size(20.dp), tint = Brand.mint)
                        }
                    }
                    CauBao(error)
                    Row(Modifier.fillMaxWidth().padding(top = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                        T("Nhớ máy này", 15.sp, FontWeight.SemiBold, Brand.ink, 1, Modifier.weight(1f))
                        Switch(keep, { keep = it }, colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = P.accent, checkedBorderColor = P.accent,
                            uncheckedTrackColor = P.vien, uncheckedBorderColor = Brand.line, uncheckedThumbColor = Brand.mint))
                    }
                    if (!keep) T("Chỉ giữ phiên trong lần mở app này; đóng hẳn app sẽ cần đăng nhập lại.", 13.sp, color = Brand.mint)
                    Spacer(Modifier.height(4.dp))
                    NutChinh("Đăng nhập", enabled = !busy && email.isNotBlank() && password.isNotEmpty(), busy = busy) { submit() }
                    if (welcome) NutPhu("Dùng vân tay / khuôn mặt", enabled = !busy) { form = false; error = null }
                    // Đăng nhập Google: chỉ hiện khi bản dựng có mã client (BuildConfig.GOOGLE_SERVER_CLIENT_ID).
                    if (GoogleLogin.enabled) {
                        Row(Modifier.padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.weight(1f).height(1.dp).background(Brand.line)); T("  hoặc  ", 13.sp, color = Brand.mint); Box(Modifier.weight(1f).height(1.dp).background(Brand.line))
                        }
                        Row(Modifier.fillMaxWidth().height(54.dp).clip(CircleShape).background(Brand.field).border(1.dp, Brand.line, CircleShape)
                            .clickable(enabled = !busy, role = Role.Button) { google() }, horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                            T("G", 18.sp, FontWeight.Bold, Brand.ink); Spacer(Modifier.width(10.dp)); T("Đăng nhập bằng Google", 15.sp, FontWeight.SemiBold, Brand.ink, 1)
                        }
                        T("Tài khoản Google mới sẽ chờ chủ hệ thống duyệt trước khi xem được số.", 12.sp, color = Brand.mint, modifier = Modifier.fillMaxWidth(), align = TextAlign.Center)
                    }
                }
            }
        }
        if (ap == null && ch == null) {
            if (BuildConfig.DEBUG) DemoPicker()
            Text("Chính sách bảo mật", color = Brand.mint, fontSize = 13.sp, textDecoration = TextDecoration.Underline, textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth().heightIn(min = 44.dp).wrapContentHeight().clickable(role = Role.Button) { openUrl(ctx, Api.base + "/privacy") })
        }
    }
}

/** Màn nhập mật khẩu khi app hỏi lại (thay vân tay): nền sáng như màn vào. Dùng trong cửa sổ gốc hoặc ngay trong sheet duyệt. */
@Composable fun PasswordAuthentication(request: AppLock.PasswordRequest) {
    val scope = rememberCoroutineScope()
    var password by remember(request) { mutableStateOf("") }
    var busy by remember(request) { mutableStateOf(false) }
    var error by remember(request) { mutableStateOf<String?>(null) }
    var shown by remember(request) { mutableStateOf(false) }
    DisposableEffect(request) { onDispose { AppLock.finishPassword(request, false) } }
    androidx.activity.compose.BackHandler { AppLock.finishPassword(request, false) }
    Box(Modifier.fillMaxSize().clickable(enabled = true, onClick = {})) {
        EntryBackdrop()
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()
            .verticalScroll(rememberScrollState()).wrapContentWidth().widthIn(max = 520.dp).fillMaxWidth().padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            T(request.title, 24.sp, FontWeight.Bold, Brand.ink)
            T("Nhập mật khẩu MEGATECH để xác thực.", 15.sp, color = Brand.mint)
            ONhap(password, "Mật khẩu MEGATECH", KeyboardType.Password, { password = it }, password = true, shown = shown, sai = error != null) {
                Box(Modifier.size(44.dp).clickable(role = Role.Button) { shown = !shown }.semantics { contentDescription = if (shown) "Ẩn mật khẩu" else "Hiện mật khẩu" }, contentAlignment = Alignment.Center) {
                    Icon(if (shown) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, null, Modifier.size(20.dp), tint = Brand.mint)
                }
            }
            CauBao(error)
            NutChinh(if (busy) "Đang kiểm tra…" else "Xác thực", Icons.Filled.Key, enabled = password.isNotEmpty() && !busy, busy = busy) {
                scope.launch {
                    busy = true; error = null
                    val submitted = password; password = ""
                    try {
                        Api.reauth(submitted)
                        AppLock.finishPassword(request, true)
                    } catch (e: kotlinx.coroutines.CancellationException) { throw e }
                    catch (e: ApiError) {
                        if (e.code == 401) {
                            // Mật khẩu sai và hết phiên cùng trả 401: kiểm tra phiên để phân biệt.
                            try { Api.me(); error = "Mật khẩu chưa đúng, thử lại." }
                            catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
                            catch (expired: ApiError) {
                                if (expired.code == 401 && AppLock.passwordRequest === request) {
                                    AppLock.finishPassword(request, false)
                                    Api.session = null; Auth.me = null; Auth.expired = true; Auth.state = Auth.State.SignedOut
                                } else error = "Không kết nối được máy chủ."
                            } catch (network: Exception) { error = "Không kết nối được máy chủ." }
                        } else error = "Chưa xác thực được, thử lại."
                    } catch (e: Exception) { error = "Không kết nối được máy chủ." }
                    finally { busy = false }
                }
            }
            NutPhu("Hủy") { AppLock.finishPassword(request, false) }
        }
    }
}

/** Bản debug: xem thử bằng số ảo theo vai trò (như MEGATECH_PHAM_VI của iPhone). Không gọi máy chủ thật. Bản phát hành không có. */
@Composable private fun DemoPicker() {
    if (!BuildConfig.DEBUG) return
    val scope = rememberCoroutineScope()
    var open by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        NutPhu("Xem thử giao diện V3 (Dữ liệu mẫu)", Icons.Filled.AutoAwesome, nho = true) { open = true }
        SafeMenu(open, { open = false }, containerColor = C.card) {
            DemoData.ROLES.forEach { r ->
                DropdownMenuItem({ T(DemoData.roleTitle(r), 14.sp) }, { open = false; Demo.set(r); scope.launch { Auth.restore() } })
            }
        }
    }
}
