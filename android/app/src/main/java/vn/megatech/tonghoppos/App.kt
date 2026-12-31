package vn.megatech.tonghoppos

import android.content.Intent
import android.os.SystemClock
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.isTraversalGroup
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.withResumed
import kotlinx.coroutines.delay
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.zIndex
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.launch

class MainActivity : FragmentActivity() {
    var lockSheetGeneration by mutableIntStateOf(0)
        private set
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(statusBarStyle = SystemBarStyle.auto(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT), navigationBarStyle = SystemBarStyle.auto(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT))
        Api.init(this)
        AppLock.init(this)
        Privacy.init(this)
        debugExtras(intent)
        setContent {
            // Android 1.0: nền sáng/tối theo máy, bộ màu Gemini (C đọc Theme.dark).
            Theme.dark = androidx.compose.foundation.isSystemInDarkTheme()
            val scheme = if (Theme.dark) darkColorScheme(primary = C.brand, secondary = C.brandDeep, surface = C.card, background = C.cream, onSurface = C.ink, onBackground = C.ink)
                else lightColorScheme(primary = C.brand, secondary = C.brandDeep, surface = C.card, background = C.cream, onSurface = C.ink, onBackground = C.ink)
            MaterialTheme(colorScheme = scheme) { Root(this) }
        }
    }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); debugExtras(intent) }
    override fun onResume() { super.onResume(); Privacy.apply(this) }
    /** Bản debug: máy thử truyền máy chủ, phiên và mã duyệt qua intent (adb shell am start -e base … -e session … -e approve <id>). */
    private fun debugExtras(i: Intent?) {
        if (!BuildConfig.DEBUG || i == null) return
        i.getStringExtra("base")?.let { HostList.debugBase(it, BuildConfig.DEBUG) }?.let { Api.base = it }
        i.getStringExtra("session")?.let { Api.session = it }
        i.getStringExtra("secure")?.let { Privacy.set(this, it != "0") }
        i.getStringExtra("approve")?.let { Approvals.pendingOpen = it }
        i.getStringExtra("tour")?.let { DebugTour.tour = it }
        // Dùng thử bằng số ảo theo vai trò: -e demo nv-sale|nv-cskh|nv-mkt|lead-sale|chua-cap|owner (-e demo off để tắt).
        i.getStringExtra("demo")?.let { r -> if (r == "off") Demo.set(null) else { Demo.set(r); Auth.state = Auth.State.Checking; Auth.me = null } }
        // CI mở lại hộp thử sau PIN; không đổi trạng thái khóa hay xác thực.
        if (DebugTour.tour == "1-khoa" && i.getStringExtra("lockSheet") == "open") lockSheetGeneration++
    }
}

// ---------- Đăng nhập ----------
object Auth {
    /** Welcome = đã có phiên lưu trên máy, chờ mở bằng vân tay / khuôn mặt. */
    enum class State { Checking, SignedOut, Welcome, SignedIn }
    var state by mutableStateOf(State.Checking)
    var me by mutableStateOf<J?>(null)
    /** Phần đã đọc của /api/auth/me (phamVi, trạng thái chờ duyệt…). */
    val info: MeInfo? get() = me?.let { MeInfo.from(it) }
    /** Phiên đã lưu hết hạn → form mật khẩu kèm dòng nhắc. */
    var expired by mutableStateOf(false)
    /** Phiên đã lưu luôn cần xác thực trước khi khôi phục. */
    suspend fun start() {
        if (Demo.role != null) { restore(); return }
        val result = AppLock.policy.start(Api.session != null, AppLock.canUse, emptyMap())
        AppLock.prefs.edit().also { edit -> result.removeKeys.forEach { edit.remove(it) } }.commit()
        state = if (result.screen == LockPolicy.Screen.Login) State.SignedOut else State.Welcome
    }
    suspend fun restore() {
        state = try { me = Api.me(); expired = false; State.SignedIn }
        catch (e: ApiError) { if (e.code == 401) { Api.session = null; expired = true }; State.SignedOut }
        catch (e: Exception) { if (Api.session != null) State.SignedIn.also { me = me } else State.SignedOut }
    }
    /** Lý do hiện khi mật khẩu đúng nhưng app không vào được (logic thuần, có bài kiểm). */
    fun loiSauDangNhap(coPhien: Boolean): String =
        if (coPhien) "Đã đăng nhập nhưng không tải được thông tin tài khoản. Kiểm tra mạng rồi thử lại."
        else "Máy chủ nhận mật khẩu nhưng app không giữ được phiên. Thử lại; vẫn lỗi thì báo quản trị (mã: PHIEN)."
    suspend fun signOut() { Push.unregister(); ChatStore.reset(); AppUpdates.reset(); Api.logout(); me = null; MetricPrefs.clear(); TeamState.clear(); Demo.set(null); AppPos.reset(); state = State.SignedOut }
    /** Đã xoá tài khoản trên máy chủ: quên phiên và email đã nhớ. */
    suspend fun forgetAccount() { Api.session = null; Api.lastEmail = null; me = null; MetricPrefs.clear(); TeamState.clear(); Demo.set(null); AppPos.reset(); state = State.SignedOut }
    /**
     * Hỏi lại /api/auth/me mỗi lần mở app hoặc quay lại app (hợp đồng phamVi). Phạm vi đổi thì bỏ POS đang chọn;
     * giao diện dựng lại theo khoá phạm vi (key ở Root). 401 = hết phiên; lỗi mạng giữ nguyên.
     */
    suspend fun refreshMe() {
        if (state != State.SignedIn) return
        val before = info?.phamVi?.khoa
        try {
            val fresh = Api.me()
            if (MeInfo.from(fresh)?.phamVi?.khoa != before) AppPos.reset()
            me = fresh
        } catch (e: ApiError) { if (e.code == 401) { Api.session = null; expired = true; me = null; state = State.SignedOut } }
        catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (_: Exception) { }
    }
    val role get() = me?.get("role")?.s ?: ""
    val isOwner get() = role == "owner"
    /** Cùng quy tắc với web và iPhone (MeInfo.canView: pages, trang suy ra). */
    fun canView(v: String): Boolean = info?.canView(v) == true
}

/** Khóa ngay khi vào nền, từ chối kết quả xác thực của lượt cũ. */
object AppLock {
    val policy = LockPolicy()
    lateinit var prefs: android.content.SharedPreferences
        private set
    private val authenticators get() = (if (Build.VERSION.SDK_INT >= 30) BiometricManager.Authenticators.BIOMETRIC_STRONG else BiometricManager.Authenticators.BIOMETRIC_WEAK) or BiometricManager.Authenticators.DEVICE_CREDENTIAL
    var locked by mutableStateOf(false)
    var canUse = false; private set
    var authing by mutableStateOf(false)
    class PasswordRequest(val title: String, val ticket: Long, val done: (Boolean) -> Unit)
    var passwordRequest by mutableStateOf<PasswordRequest?>(null)
        private set
    private var prompt: BiometricPrompt? = null
    private var attempt = 0L
    private var waiting: kotlinx.coroutines.Job? = null
    fun init(ctx: android.content.Context) {
        prefs = ctx.getSharedPreferences("megatech", 0)
        canUse = BiometricManager.from(ctx).canAuthenticate(authenticators) == BiometricManager.BIOMETRIC_SUCCESS
    }
    fun expectExternal() { policy.expectExternal(SystemClock.elapsedRealtime()) }
    fun finishExternal() { onStart(); policy.finishExternal() }
    fun onStart() { if (policy.onStart(SystemClock.elapsedRealtime())) lockForBackground() }
    fun onStop(changingConfigurations: Boolean = false) {
        if (policy.onStop(SystemClock.elapsedRealtime(), changingConfigurations)) lockForBackground()
    }
    private fun lockForBackground() {
        policy.onBackground()
        if (Api.session != null) locked = true
        attempt++
        waiting?.cancel(); waiting = null
        prompt?.cancelAuthentication(); prompt = null
        passwordRequest = null; authing = false
    }
    fun available(act: FragmentActivity): Boolean {
        canUse = BiometricManager.from(act).canAuthenticate(authenticators) == BiometricManager.BIOMETRIC_SUCCESS
        return canUse
    }
    fun authenticate(act: FragmentActivity, title: String, subtitle: String, done: (Boolean) -> Unit) {
        if (authing) return
        if (!policy.canStartAuthentication(act.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED), act.supportFragmentManager.isStateSaved)) {
            if (waiting?.isActive == true) return
            DebugLog.authenticationState("xac-thuc-cho")
            waiting = act.lifecycleScope.launch {
                while (act.supportFragmentManager.isStateSaved) delay(100)
                act.lifecycle.withResumed {
                    waiting = null
                    authenticate(act, title, subtitle, done)
                }
            }
            return
        }
        authing = true
        val ticket = policy.beginAuthentication()
        val current = ++attempt
        DebugLog.authentication(ticket)
        if (!available(act)) { passwordRequest = PasswordRequest(title, ticket, done); return }
        val next = BiometricPrompt(act, ContextCompat.getMainExecutor(act), object : BiometricPrompt.AuthenticationCallback() {
            private fun finish(success: Boolean) {
                if (current != attempt) return
                finishExternal()
                if (current != attempt) return
                authing = false; prompt = null
                done(policy.acceptsAuthentication(ticket, success))
            }
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) { DebugLog.authenticationState("xac-thuc-dung"); finish(true) }
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) { DebugLog.authenticationState("xac-thuc-loi", errorCode); finish(false) }
        })
        prompt = next
        DebugLog.authenticationState("xac-thuc-mo")
        if (Build.VERSION.SDK_INT < 30) expectExternal()
        try { next.authenticate(BiometricPrompt.PromptInfo.Builder().setTitle(title).setSubtitle(subtitle).setAllowedAuthenticators(authenticators).build()) }
        catch (e: RuntimeException) {
            if (current == attempt) {
                finishExternal()
                if (current == attempt) { authing = false; prompt = null; done(false) }
            }
        }
    }
    fun finishPassword(request: PasswordRequest, success: Boolean) {
        if (passwordRequest !== request) return
        passwordRequest = null; authing = false
        request.done(policy.acceptsAuthentication(request.ticket, success))
    }
    fun unlock(act: FragmentActivity, done: (Boolean) -> Unit) = authenticate(act, "Mở khoá MEGATECH", "Xác thực để xem số liệu") { ok -> if (ok) locked = false; done(ok) }
}

/** Cho chụp màn hình (anh Vũ 06/11/2026: app chỉ cho sếp, cần chụp gửi đi). Màn chuyển app vẫn che số liệu.
 *  Bản debug: máy thử vẫn bật được chặn chụp qua intent "secure". */
object Privacy {
    private var secure = false
    fun init(act: FragmentActivity) { apply(act) }
    fun set(act: FragmentActivity, on: Boolean) { if (BuildConfig.DEBUG) secure = on; apply(act) }
    fun apply(act: FragmentActivity) {
        if (secure) act.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE) else act.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        if (Build.VERSION.SDK_INT >= 33) act.setRecentsScreenshotEnabled(false)
    }
}
@Composable fun Root(act: MainActivity) {
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val obs = LifecycleEventObserver { _, e -> when (e) {
            Lifecycle.Event.ON_STOP -> AppLock.onStop(act.isChangingConfigurations)
            Lifecycle.Event.ON_START -> AppLock.onStart()
            else -> Unit
        } }
        owner.lifecycle.addObserver(obs); onDispose { owner.lifecycle.removeObserver(obs) }
    }
    // Chỉ lần mở app đầu tiên (đổi giao diện sáng/tối, xoay máy tạo lại Activity nhưng giữ trạng thái đăng nhập).
    LaunchedEffect(Auth.state) { if (Auth.state == Auth.State.Checking) Auth.start() }
    LaunchedEffect(Auth.state) { if (Auth.state != Auth.State.SignedIn) TeamState.clear() }
    val signedIn = Auth.state == Auth.State.SignedIn
    // Duyệt đăng nhập máy tính: hỏi mỗi 5 giây khi app đang mở, đã đăng nhập và không khoá.
    val manCho = signedIn && Auth.info?.manCho == true
    LaunchedEffect(signedIn, manCho) {
        if (!signedIn || manCho || Demo.role != null) return@LaunchedEffect
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) { if (!AppLock.locked) Approvals.poll(); delay(5000) }
        }
    }
    // Mỗi lần quay lại app: hỏi lại /api/auth/me (phạm vi xem có thể vừa đổi trên web).
    LaunchedEffect(signedIn) {
        if (!signedIn) return@LaunchedEffect
        var first = true
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { if (!first) Auth.refreshMe(); first = false }
    }
    // Bản mới của app: hỏi lúc mở app và mỗi lần quay lại app (cách nhau ít nhất 3 giờ, trong AppUpdates).
    LaunchedEffect(signedIn) {
        if (!signedIn || Auth.info?.manCho == true) return@LaunchedEffect
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { AppUpdates.check() }
    }
    // Cách tính chỉ số (dùng chung với web) — tải khi đăng nhập xong / mở app.
    LaunchedEffect(signedIn) { if (signedIn) MetricPrefs.load() }
    val pendingId = Approvals.pendingOpen
    LaunchedEffect(signedIn, pendingId) { if (signedIn && pendingId != null) { Approvals.open(pendingId); Approvals.pendingOpen = null } }
    val locked = AppLock.locked && signedIn
    Box(Modifier.fillMaxSize().background(C.cream)) {
        Box(Modifier.fillMaxSize().then(if (locked) Modifier.clearAndSetSemantics { } else Modifier)) {
            when (Auth.state) {
                Auth.State.Checking -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Thinking(listOf("Đang kiểm tra phiên đăng nhập…", "Đang kết nối máy chủ…", "Sắp xong…")) }
                Auth.State.SignedOut, Auth.State.Welcome -> LoginScreen(act)
                Auth.State.SignedIn -> {
                    val info = Auth.info
                    if (info?.manCho == true) PendingScreen()
                    else key(info?.phamVi?.khoa ?: "") { RootTabs() }
                }
            }
            if (BuildConfig.DEBUG) {
                key(if (DebugTour.tour == "1-khoa") act.lockSheetGeneration else 0) { DebugTour.Content() }
            }
            if (BuildConfig.DEBUG && DebugTour.tour == "1-khoa" && signedIn) {
                LockPopupChecks()
            }
        }
        if (locked) LockScreen(act)
        if (signedIn && !locked && AppLock.passwordRequest == null) Approvals.current?.let { ApprovalSheet(act, it) }
        if (!locked && AppLock.passwordRequest == null) NoticeBanner()
        AppLock.passwordRequest?.let { PasswordAuthentication(it) }
    }
}

/** Chỉ lượt CI khóa: dùng đúng menu kỳ và hộp đổi mật khẩu của app. */
@Composable private fun LockPopupChecks() {
    var password by remember { mutableStateOf(false) }
    Column(Modifier.statusBarsPadding().padding(16.dp)) {
        PeriodMenu(Period.Today, prefix = "Kiểm kỳ: ") { }
        TextButton({ password = true }) { T("Kiểm đổi mật khẩu") }
    }
    if (password) PasswordDialog({ password = false }, { password = false })
}

@Composable fun LockScreen(act: FragmentActivity) {
    val scope = rememberCoroutineScope()
    var failed by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { AppLock.unlock(act) { failed = !it } }
    Box(Modifier.fillMaxSize().semantics { isTraversalGroup = true }.background(C.cream).pointerInput(Unit) { detectTapGestures { } }.padding(horizontal = 24.dp), contentAlignment = Alignment.Center) {
        Column(Modifier.widthIn(max = 440.dp).fillMaxWidth().shadow(18.dp, RoundedCornerShape(22.dp), ambientColor = Color(0x40113C30), spotColor = Color(0x40113C30)).clip(RoundedCornerShape(22.dp)).background(Color.White.copy(alpha = .95f)).padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(Icons.Filled.Fingerprint, null, tint = C.brand, modifier = Modifier.size(44.dp))
            Spacer(Modifier.height(8.dp))
            T("App đang khóa", 18.sp, FontWeight.Bold)
            Spacer(Modifier.height(4.dp))
            T("Số liệu được che cho tới khi mở khóa.", 12.sp, color = C.inkSoft, align = TextAlign.Center)
            Spacer(Modifier.height(16.dp))
            Box(Modifier.thinkingBorder(AppLock.authing, RoundedCornerShape(12.dp))) { PrimaryButton(if (AppLock.canUse) "Mở bằng vân tay / khuôn mặt" else "Nhập mật khẩu MEGATECH", Icons.Filled.Fingerprint, C.brand) { AppLock.unlock(act) { failed = !it } } }
            if (failed) { Spacer(Modifier.height(6.dp)); T("Chưa xác thực được, thử lại.", 12.sp, color = C.bad) }
            TextButton({ scope.launch { Auth.signOut(); AppLock.locked = false } }) { T("Đăng xuất", 12.sp, color = C.bad) }
        }
    }
}

// ---------- Điều hướng ----------
sealed interface Screen {
    data class StaffOrders(val q: StaffOrderQuery) : Screen
    data class Orders(val q: OrderQuery) : Screen
    data class Order(val id: String) : Screen
    data class Customer(val posId: String, val phone: String) : Screen
    data class Overview(val pos: String? = null, val period: Period = Period.Today) : Screen
    data class Page(val id: String) : Screen
    data object Alerts : Screen
    data class Calls(val team: String) : Screen
    data class Compare(val team: String) : Screen
    data class Candidate(val id: String) : Screen
    /** Trang phòng ban mở từ tab Phòng ban: "sale", "cskh", "mkt". */
    data class Dept(val id: String, val page: String? = null) : Screen
    data object DeleteAccount : Screen
    /** Trang phụ cũ của Sale / CSKH (Trong ca, Data, Cuộc gọi…) mở từ mục số liệu. */
    data class SubTabPage(val dept: String, val page: String) : Screen
    /** Trang một nhân viên (StaffDetail.swift), mở từ tên trong bảng từng nhân viên. */
    data class StaffDetail(val q: StaffDetailQuery, val period: Period) : Screen
    /** Đơn sau một con số của bảng Vận đơn theo người. */
    data class VdctOrders(val start: String, val end: String, val pos: String, val cot: String, val bp: String, val nguoi: String?, val title: String) : Screen
    /** Đơn sau một con số của khối Đơn MKT do CSKH chốt. */
    data class MktOrders(val path: String, val title: String) : Screen
    /** Đợt 4: Trang cá nhân, Tìm mọi thứ, hồ sơ một nhân sự. */
    data object Profile : Screen
    data object Search : Screen
    data class HrPerson(val id: String) : Screen
    /** Đợt 3: một phòng chat. */
    data class ChatRoom(val id: String) : Screen
    /** Trang số mở từ một ô / dòng của thẻ báo cáo, với kỳ và POS của thẻ. */
    data class Report(val d: BaoCaoDich) : Screen
    /** Trang riêng một hãng vận chuyển (iPhone CarrierDetailView). */
    data class Carrier(val q: CarrierQuery) : Screen
    /** Sơ đồ phòng ban mở từ Danh bạ (dòng "Sơ đồ Phòng ban & Nhân sự"). */
    data object DeptsPage : Screen
    /** Trang phân tích Marketing (MarketingView.detailSheet của iPhone): bảng tách theo marketer, team, sản phẩm, mốc thời gian. */
    data class MktPhanTichPage(val tach: MktTach, val marketerId: String?, val teamId: String?, val product: String?) : Screen
}
class Navigator { val stack = mutableStateListOf<Screen>(); fun push(s: Screen) { stack.add(s) }; fun pop() { if (stack.isNotEmpty()) stack.removeAt(stack.lastIndex) } }
val LocalNav = staticCompositionLocalOf { Navigator() }

/** Lớp phủ đục chặn chạm xuống lớp dưới. */
private val Blocker = Modifier.fillMaxSize().background(C.cream).pointerInput(Unit) { detectTapGestures { } }

@Composable fun TabStack(root: @Composable () -> Unit) {
    val nav = remember { Navigator() }
    CompositionLocalProvider(LocalNav provides nav) {
        Box(Modifier.fillMaxSize()) {
            Box(Blocker) { root() }
            nav.stack.forEachIndexed { i, s -> key(i, s) { Box(Blocker.zIndex(i + 1f)) { ScreenView(s) } } }
        }
        BackHandler(nav.stack.isNotEmpty()) { nav.pop() }
    }
}

@Composable fun ScreenView(s: Screen) {
    when (s) {
        is Screen.StaffOrders -> StaffOrdersScreen(s.q)
        is Screen.Orders -> OrderListScreen(s.q)
        is Screen.Order -> OrderDetailScreen(s.id)
        is Screen.Customer -> CustomerScreen(s.posId, s.phone)
        is Screen.Overview -> OverviewScreen(s.pos, s.period)
        is Screen.Page -> PageScreen(s.id)
        Screen.DeptsPage -> DeptsTab()
        is Screen.MktPhanTichPage -> MktPhanTichScreen(s)
        Screen.Alerts -> AlertsScreen()
        is Screen.Calls -> SubPage(if (s.team == "sale") "Cuộc gọi & đơn chốt Sale" else "Cuộc gọi CSKH") { CallsContent(s.team) }
        is Screen.Compare -> SubPage("So sánh nhân viên") { CompareContent(s.team) }
        is Screen.Candidate -> CandidateScreen(s.id)
        Screen.DeleteAccount -> DeleteAccountScreen()
        is Screen.StaffDetail -> StaffDetailScreen(s.q, s.period)
        is Screen.VdctOrders -> VdctOrdersScreen(s)
        is Screen.MktOrders -> MktOrdersScreen(s.path, s.title)
        Screen.Profile -> ProfileScreen()
        Screen.Search -> GlobalSearchScreen()
        is Screen.HrPerson -> HrPersonScreen(s.id)
        is Screen.ChatRoom -> ChatRoomScreen(s.id)
        is Screen.Report -> BaoCaoDestination(s.d)
        is Screen.Carrier -> CompositionLocalProvider(LocalBackTitle provides "Vận đơn") { CarrierDetailScreen(s.q) }
        is Screen.SubTabPage -> CompositionLocalProvider(LocalBackTitle provides ((SALE_TABS + CSKH_TABS).firstOrNull { it.id == s.page }?.title ?: "")) { SubTabContent(s.dept, s.page) }
        is Screen.Dept -> CompositionLocalProvider(LocalBackTitle provides DEPT_TITLES[s.id]) { when (s.id) { "sale" -> SaleTab(s.page); "cskh" -> CskhTab(s.page); else -> MktTab() } }
    }
}

data class Tab(val title: String, val icon: ImageVector)
/** Đổi mục thanh dưới từ trong trang (ví dụ chạm bảng Sale ở Tổng quan mở mục Sale). */
val LocalSelectTab = staticCompositionLocalOf<(MainTab) -> Unit> { {} }
fun barIcon(key: String): ImageVector = when (key) {
    "cua-toi" -> Icons.Filled.Person; "team" -> Icons.Filled.Groups; "sale" -> Icons.Filled.PhoneInTalk; "cskh" -> Icons.Filled.HeadsetMic
    "mkt" -> Icons.Filled.Campaign; "van-don" -> Icons.Filled.LocalShipping; "tin-nhan" -> Icons.Filled.Chat; "khac" -> Icons.Filled.Widgets
    else -> Icons.Filled.BarChart
}
val DEPT_TITLES = mapOf("sale" to "Sale", "cskh" to "CSKH", "mkt" to "Marketing")
/** Tiêu đề trang khi một tab cũ (Sale, CSKH, MKT) được mở như trang con: có nút quay lại. */
val LocalBackTitle = staticCompositionLocalOf<String?> { null }
/** Trang con đặt làm gốc của một tab (Đơn hàng, Tổng quan): không có nút quay lại. */
val LocalNoBack = staticCompositionLocalOf { false }

@Composable fun OrdersTab() {
    val today = Period.Today.range
    CompositionLocalProvider(LocalNoBack provides true) { OrderListScreen(OrderQuery(today.first, today.second, title = "Đơn hàng"), filterable = true) }
}


/** Tab Phòng ban (khung 07 Gemini): mỗi phòng một thẻ, nút tới từng trang con. */
@Composable fun DeptsTab() {
    val nav = LocalNav.current
    Column(Modifier.fillMaxSize().background(C.cream)) {
        Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 16.dp).padding(top = 12.dp, bottom = 4.dp)) { T("Phòng ban", 26.sp, FontWeight.Bold, C.ink) }
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            DeptCard("Sale", "Sale", { nav.push(Screen.Dept("sale")) }, SALE_TABS.filter { Auth.canView(it.id) }.map { t -> t.title to { nav.push(Screen.Dept("sale", t.id)) } })
            DeptCard("CSKH", "Tổng quan CSKH", { nav.push(Screen.Dept("cskh")) }, CSKH_TABS.filter { Auth.canView(it.id) }.map { t -> t.title to { nav.push(Screen.Dept("cskh", t.id)) } })
            DeptCard("Marketing", "Phân tích", { nav.push(Screen.Dept("mkt")) }, emptyList())
        }
    }
}

@Composable fun DeptCard(title: String, link: String, open: () -> Unit, items: List<Pair<String, () -> Unit>>) {
    Panel {
        Row(Modifier.fillMaxWidth().clickable { open() }, verticalAlignment = Alignment.CenterVertically) {
            T(title, 17.sp, FontWeight.Bold, C.ink, modifier = Modifier.weight(1f))
            T(link, 13.sp, FontWeight.SemiBold, C.brand); Icon(Icons.Filled.ChevronRight, null, Modifier.size(16.dp), tint = C.brand)
        }
        items.chunked(2).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { (label, go) ->
                    Row(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(C.cell).border(1.dp, C.line, RoundedCornerShape(12.dp)).clickable { go() }.padding(vertical = 12.dp, horizontal = 8.dp),
                        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                        T(label, 13.sp, FontWeight.SemiBold, C.ink, 1); Icon(Icons.Filled.ChevronRight, null, Modifier.size(14.dp), tint = C.ink)
                    }
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

/**
 * Thanh dưới như iPhone (Tabs.swift barItems): tài khoản xem mình / team theo `muc` của máy chủ (Của tôi / Team ở chỗ đầu),
 * còn lại Tổng quan, Sale, CSKH, MKT, Vận đơn theo quyền trang, Khác ở cuối. Tin nhắn là Đợt 3 (chưa có trên Android).
 * Máy gập mở / máy rộng: thanh tab dọc bên trái.
 */
@Composable fun RootTabs() {
    val items = PhamViTab.barItems(Auth.info, chat = true)
    var tab by rememberSaveable { mutableStateOf(items.first().tab) }
    if (items.none { it.tab == tab }) tab = items.first().tab
    val visited = remember { mutableStateListOf(tab) }
    fun select(t: MainTab) { tab = t; if (t !in visited) visited.add(t) }
    val wide = isWide()
    // Số chưa đọc trên tab Tin nhắn: tải kho chat ngay khi có tab này.
    val hasChat = items.any { it.tab == MainTab.Chat }
    LaunchedEffect(hasChat) { if (hasChat) ChatStore.load() }
    // Gập / mở máy không làm mất trang con đang mở ở từng tab.
    val pages = remember { movableContentOf<Modifier> { mod ->
        Box(mod) {
            CompositionLocalProvider(LocalSelectTab provides { t: MainTab -> if (items.any { it.tab == t }) select(t) }) {
                visited.forEach { t ->
                    key(t) {
                        Box(Modifier.fillMaxSize().zIndex(if (tab == t) 1f else 0f).then(if (tab == t) Modifier else Modifier.background(C.cream))) {
                            TabStack {
                                if (BuildConfig.DEBUG && DebugTour.tour == "xnkho") DebugTour.Warehouse()
                                else if (BuildConfig.DEBUG && DebugTour.tour == "team") DebugTour.Team()
                                else when (t) {
                                    MainTab.Overview -> if (Auth.info?.coCuaToi == true) CuaToiScreen() else OverviewTab()
                                    MainTab.Sale -> SaleDataTab()
                                    MainTab.Cskh -> CskhDataTab()
                                    MainTab.Mkt -> MktDataTab()
                                    MainTab.Ops -> VanDonTab()
                                    MainTab.Chat -> ChatListScreen()
                                    MainTab.More -> MoreTab()
                                }
                            }
                        }
                    }
                }
            }
        }
    } }
    if (wide) {
        Row(Modifier.fillMaxSize().background(C.cream)) {
            NavigationRail(containerColor = C.card, header = { Spacer(Modifier.height(8.dp)) }) {
                Spacer(Modifier.weight(1f))
                items.forEach { b ->
                    NavigationRailItem(selected = tab == b.tab, onClick = { select(b.tab) }, icon = { Icon(barIcon(b.icon), null) }, label = { T(b.title, 11.sp, FontWeight.SemiBold, if (tab == b.tab) C.brand else C.inkSoft) },
                        colors = NavigationRailItemDefaults.colors(selectedIconColor = C.brand, indicatorColor = C.brandSoft, unselectedIconColor = C.inkSoft))
                    Spacer(Modifier.height(6.dp))
                }
                Spacer(Modifier.weight(1f))
            }
            pages(Modifier.weight(1f).fillMaxHeight().windowInsetsPadding(WindowInsets.navigationBars.only(WindowInsetsSides.Bottom + WindowInsetsSides.End)))
        }
        return
    }
    // Thanh dưới đo thật (kể cả phần thanh điều hướng của máy): trang trên chừa đúng chiều cao đó, nên dòng cuối của mọi tab
    // (ví dụ "Hạng của tôi" ở Của tôi) không bị thanh che (QA 28/12). Lần vẽ đầu dùng 80dp + thanh điều hướng.
    val navInset = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    var barHeight by remember { mutableStateOf<androidx.compose.ui.unit.Dp?>(null) }
    Box(Modifier.fillMaxSize().background(C.cream)) {
        // Phòng chat đang mở thì ẩn thanh dưới (ô nhập sát bàn phím, như iPhone).
        val hideBar = BarState.hidden > 0
        // 29/12: chép theo iPhone bản 32: thanh dưới vẽ riêng (MainTabBar.kt). Phần trên mép thanh (25dp) trong suốt, nên trang
        // kéo xuống dưới phần đó; trang tự chừa lề dưới 40dp nên dòng cuối không bị che.
        val edge = MainBarDims.edge.dp
        pages(Modifier.fillMaxSize().padding(bottom = if (hideBar) 0.dp else (barHeight ?: (MainBarDims.height.dp + navInset)) - edge))
        if (!hideBar) MainTabBar(items, tab, { select(it) }, Modifier.align(Alignment.BottomCenter)) { barHeight = it }
    }
}

// ---------- Tải dữ liệu ----------
class Loader<V> {
    var data by mutableStateOf<V?>(null); var error by mutableStateOf<String?>(null); var loading by mutableStateOf(false); var tick by mutableIntStateOf(0)
    /** Mã HTTP của lượt lỗi gần nhất (0: không lỗi hoặc lỗi mạng). 31/12/2026: 403 = số không mở cho tài khoản này, khối tự ẩn. */
    var code by mutableIntStateOf(0)
    fun reload() { tick++ }
}

@Composable fun <V> load(vararg keys: Any?, block: suspend () -> V): Loader<V> {
    val l = remember { Loader<V>() }
    // Khoá thêm "Cách tính": đổi cách tính là mọi màn báo cáo tải lại.
    LaunchedEffect(*keys, MetricPrefs.query, l.tick) {
        l.loading = true
        try { l.data = block(); l.error = null; l.code = 0 }
        catch (e: ApiError) { l.error = loadErrorText(e); l.code = e.code; if (e.code == 401) Auth.state = Auth.State.SignedOut }
        catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { l.error = loadErrorText(e); l.code = 0 }
        finally { l.loading = false }
    }
    return l
}

/** Trang gốc của tab: thanh đầu xanh + nội dung cuộn trên nền kem, kéo xuống để làm mới. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun TabPage(tagline: String = "Bán hàng tốt hơn mỗi ngày", refreshing: Boolean = false, onRefresh: () -> Unit = {}, header: (@Composable () -> Unit)? = null, scrollState: androidx.compose.foundation.ScrollState? = null, content: @Composable ColumnScope.() -> Unit) {
    val back = LocalBackTitle.current
    val st = scrollState ?: rememberScrollState()
    // 29/12: chép theo iPhone bản 32: nền NenTren (vệt xanh đầu trang + hoạ tiết vân ruộng) thay nền kem trơn.
    Box(Modifier.fillMaxSize()) {
        NenTren()
        Column(Modifier.fillMaxSize()) {
            if (back != null) BackBar(back) else if (header != null) header() else AppHeader(tagline)
            PullToRefreshBox(refreshing, onRefresh, Modifier.fillMaxSize()) {
                CompositionLocalProvider(LocalRefreshing provides refreshing) {
                    Column(Modifier.fillMaxSize().verticalScroll(st).padding(16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(14.dp), content = content)
                }
            }
        }
    }
}

/** Thanh đầu trang con kiểu Gemini: nền trang, nút quay lại, tiêu đề đậm. */
@Composable fun BackBar(title: String, actions: (@Composable RowScope.() -> Unit)? = null) {
    val nav = LocalNav.current
    Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 6.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton({ nav.pop() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, null, tint = C.ink) }
        T(title, 20.sp, FontWeight.Bold, C.ink, 1, Modifier.weight(1f))
        if (actions != null) Row(verticalAlignment = Alignment.CenterVertically, content = actions)
    }
}

/** Trang con: thanh đầu có nút quay lại. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun SubPage(title: String, refreshing: Boolean = false, onRefresh: () -> Unit = {}, actions: (@Composable RowScope.() -> Unit)? = null, scroll: Boolean = true, scrollState: androidx.compose.foundation.ScrollState? = null, content: @Composable ColumnScope.() -> Unit) {
    val nav = LocalNav.current
    val st = scrollState ?: rememberScrollState()
    // 29/12: chép theo iPhone bản 32: trang con cùng nền NenTren với trang gốc của tab.
    Box(Modifier.fillMaxSize()) {
        NenTren()
        Column(Modifier.fillMaxSize()) {
            if (LocalNoBack.current) Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 16.dp).padding(top = 12.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                T(title, 30.sp, FontWeight.Bold, C.ink, 1, Modifier.weight(1f))
                if (actions != null) Row(verticalAlignment = Alignment.CenterVertically, content = actions)
            } else BackBar(title, actions)
            PullToRefreshBox(refreshing, onRefresh, Modifier.fillMaxSize()) {
                CompositionLocalProvider(LocalRefreshing provides refreshing) {
                    Column(Modifier.fillMaxSize().then(if (scroll) Modifier.verticalScroll(st) else Modifier).padding(16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp), content = content)
                }
            }
        }
    }
}
