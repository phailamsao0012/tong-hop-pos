package vn.megatech.tonghoppos

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.NorthEast
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SouthEast
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.roundToInt

// Bản 23 "Thẻ xanh" của iPhone (TheXanh.swift, Palette.swift, MTKit.swift, Nut.swift, WowKit.swift).
// 29/12: chép theo iPhone bản 32. Linh kiện dùng chung: Tổng quan dùng trước, sau này Sale / CSKH / MKT dùng lại.

// ---------- Nền trang ----------

private object NenKhacCache { var sang: ImageBitmap? = null; var toi: ImageBitmap? = null }

/** Ảnh hoạ tiết khắc chìm (NenKhac của iPhone, 1320×2868), giải mã một lần cho cả app, ngoài luồng chính. */
@Composable private fun nenKhac(dark: Boolean): ImageBitmap? {
    val res = LocalContext.current.resources
    val cached = if (dark) NenKhacCache.toi else NenKhacCache.sang
    val s = produceState(cached, dark) {
        if (value != null) return@produceState
        value = withContext(Dispatchers.Default) {
            runCatching { ImageBitmap.imageResource(res, if (dark) R.drawable.nen_khac_toi else R.drawable.nen_khac) }.getOrNull()
        }?.also { if (dark) NenKhacCache.toi = it else NenKhacCache.sang = it }
    }
    return s.value
}

/**
 * Nền trang (NenTren của iPhone): nền mtBackground, vệt xanh đầu trang (sáng 340, tối 260) và hoạ tiết vân ruộng 68%
 * neo mép trên, co theo bề ngang 440. Đứng yên khi cuộn.
 */
@Composable fun NenTren(modifier: Modifier = Modifier, hoaTiet: Float = 1f) {
    val dark = Theme.dark
    val img = nenKhac(dark)
    val bg = P.bg
    Canvas(modifier.fillMaxSize().clearAndSetSemantics { }) {
        drawRect(bg)
        if (dark) {
            drawRect(Brush.verticalGradient(listOf(Color(0xFF123321), bg), startY = 0f, endY = 260.dp.toPx()), size = Size(size.width, 260.dp.toPx()))
        } else {
            val h = 340.dp.toPx()
            drawRect(Brush.verticalGradient(0f to Color(0xFFCFEEB0), (110f / 340f) to Color(0xFFE4F5D3), (210f / 340f) to Color(0xFFEEF6EC), 1f to bg, startY = 0f, endY = h), size = Size(size.width, h))
        }
        if (img != null && hoaTiet > 0f) {
            val k = maxOf(1f, size.width / 440.dp.toPx())
            val w = 440.dp.toPx() * k
            val h = 956.dp.toPx() * k
            drawImage(img, srcOffset = IntOffset.Zero, srcSize = IntSize(img.width, img.height),
                dstOffset = IntOffset(((size.width - w) / 2).roundToInt(), 0), dstSize = IntSize(w.roundToInt(), h.roundToInt()), alpha = 0.68f * hoaTiet)
        }
    }
}

// ---------- Thẻ xanh ----------

/**
 * Thẻ xanh (TheXanhNen): dải xanh 3 mốc chạy từ (0; 0,68) tới (1; 0,32), vệt tròn xanh lá góc trên phải, bo 24, bóng xanh.
 * Chân thẻ ([chan]) tràn sát hai mép và đáy, như lề âm của iPhone.
 */
@Composable fun TheXanh(modifier: Modifier = Modifier, pad: Dp = 17.dp, onClick: (() -> Unit)? = null, chan: (@Composable () -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    val shape = RoundedCornerShape(24.dp)
    val dark = Theme.dark
    Column(modifier.fillMaxWidth()
        .then(if (dark) Modifier else Modifier.shadow(12.dp, shape, clip = false, ambientColor = Color(0x4D186932), spotColor = Color(0x4D186932)))
        .clip(shape)
        .drawBehind {
            drawRect(Brush.linearGradient(0f to Color(0xFF0D4D27), 0.48f to Color(0xFF186932), 1f to Color(0xFF26803B),
                start = Offset(0f, size.height * 0.68f), end = Offset(size.width, size.height * 0.32f)))
            val r = size.width * 0.62f
            val glow = Color(0xFF96D642).copy(alpha = if (dark) 0.25f else 0.55f)
            if (r > 0f) drawRect(Brush.radialGradient(listOf(glow, glow.copy(alpha = 0f)), center = Offset(size.width, 0f), radius = r))
        }
        .then(if (onClick != null) Modifier.clickable { onClick() } else Modifier)) {
        Column(Modifier.fillMaxWidth().padding(start = pad, end = pad, top = pad, bottom = if (chan != null) 14.dp else pad), verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
        chan?.invoke()
    }
}

/** Nhãn 14 kèm con mắt (ẩn số tiền, cùng khoá thp_hide_money). */
@Composable fun TheXanhNhan(text: String, eye: Boolean = true) {
    LaunchedEffect(Unit) { HideMoney.load() }
    Row(verticalAlignment = Alignment.CenterVertically) {
        T(text, 14.sp, FontWeight.Medium, Color.White.copy(alpha = .86f), 1)
        if (eye) Box(Modifier.size(44.dp, 32.dp).clickable(role = Role.Button) { HideMoney.toggle() }
            .semantics { contentDescription = if (HideMoney.on) "Hiện số tiền" else "Ẩn số tiền" }, contentAlignment = Alignment.Center) {
            Icon(if (HideMoney.on) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, null, Modifier.size(17.dp), tint = Color.White.copy(alpha = .86f))
        }
    }
}

/**
 * Số chạy lên (SoChay của iPhone): lần đầu hiện ra và sau khi mở khoá app chạy từ 0 trong 0,8 giây; số đổi thì chạy từ số
 * đang hiện trong 0,45 giây. Đang khoá giữ 0 dưới màn che. Tắt hiệu ứng: hiện thẳng số cuối.
 */
@Composable fun soChay(so: Double): Double {
    val still = reduceMotion()
    var shown by remember { mutableDoubleStateOf(if (still) so else 0.0) }
    var ran by remember { mutableStateOf(false) }
    val locked = AppLock.locked
    LaunchedEffect(so, locked, still) {
        if (still) { shown = so; return@LaunchedEffect }
        if (locked) { shown = 0.0; ran = false; return@LaunchedEffect }
        val from = if (ran) shown else 0.0
        val spec = if (ran) tween<Float>(450, easing = FastOutSlowInEasing) else tween(800, easing = CubicBezierEasing(0.16f, 1f, 0.3f, 1f))
        ran = true
        animate(0f, 1f, animationSpec = spec) { v, _ -> shown = from + (so - from) * v }
        shown = so
    }
    return shown
}

/** Số lớn của thẻ xanh: 46 đậm, chữ trắng. Có `so` thì số chạy; ẩn tiền thì chấm. */
@Composable fun TheXanhSo(value: String, money: Boolean = true, size: TextUnit = 46.sp, so: Double? = null, dang: ((Double) -> String)? = null) {
    LaunchedEffect(Unit) { HideMoney.load() }
    val an = money && HideMoney.on
    val text = when {
        an -> "•••••"
        so != null && dang != null -> dang(soChay(so))
        else -> value
    }
    androidx.compose.material3.Text(text, color = Color.White, fontSize = size, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false,
        lineHeight = size * 1.1f, modifier = Modifier.semantics { contentDescription = if (an) "Số đang ẩn" else value })
}

/** Dòng so sánh: viên trắng 18% cao 25 kèm chữ 13,5. */
@Composable fun TheXanhSoSanh(delta: String, note: String? = null) {
    val chieu = chieuChenh(delta)
    val an = HideMoney.on
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(Modifier.height(25.dp).clip(CircleShape).background(Color.White.copy(alpha = .18f)).padding(horizontal = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            if (chieu != 0) { Icon(if (chieu < 0) Icons.Filled.SouthEast else Icons.Filled.NorthEast, null, Modifier.size(13.dp), tint = Color.White); Spacer(Modifier.width(4.dp)) }
            T(if (an) "•••" else delta, 13.5.sp, FontWeight.Bold, Color.White, 1)
        }
        if (note != null) T(note, 13.5.sp, color = Color.White.copy(alpha = .86f), maxLines = 1)
    }
}

/** Một ô ở chân thẻ xanh: hình, chữ (người gọi tự che số khi ẩn tiền), bấm được. */
class TheXanhO(val icon: ImageVector, val text: String, val label: String? = null, val onClick: (() -> Unit)? = null)

/** Chân thẻ: dải cao 47, nền xanh rất đậm 30%, các ô bằng nhau có vạch ngăn. */
@Composable fun TheXanhChan(items: List<TheXanhO>) {
    Row(Modifier.fillMaxWidth().height(47.dp).background(P.chanThe), verticalAlignment = Alignment.CenterVertically) {
        items.forEachIndexed { i, o ->
            if (i > 0) Box(Modifier.width(1.dp).height(22.dp).background(Color.White.copy(alpha = .22f)))
            Row(Modifier.weight(1f).fillMaxHeight().then(if (o.onClick != null) Modifier.clickable(role = Role.Button) { o.onClick.invoke() } else Modifier)
                .semantics(mergeDescendants = true) { o.label?.let { contentDescription = it } }, horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                Icon(o.icon, null, Modifier.size(17.dp), tint = Color.White); Spacer(Modifier.width(8.dp))
                T(o.text, 15.sp, FontWeight.SemiBold, Color.White, 1)
            }
        }
    }
}

/** Một ô số ở chân thẻ xanh (ChiSoChan): tên nhỏ trên, số đậm dưới; bao = vượt ngưỡng (viên đỏ). */
class ChiSoChan(val label: String, val value: String, val bao: Boolean = false, val onClick: (() -> Unit)? = null)

/** Dải chỉ số ở chân thẻ xanh (2–3 ô), chữ trắng. */
@Composable fun TheXanhChanSo(items: List<ChiSoChan>) {
    Row(Modifier.fillMaxWidth().heightIn(min = 58.dp).background(P.chanThe), verticalAlignment = Alignment.CenterVertically) {
        items.forEachIndexed { i, st ->
            if (i > 0) Box(Modifier.width(1.dp).height(30.dp).background(Color.White.copy(alpha = .22f)))
            Column(Modifier.weight(1f).heightIn(min = 58.dp).then(if (st.onClick != null) Modifier.clickable { st.onClick.invoke() } else Modifier).padding(horizontal = 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                T(st.label, 12.sp, color = Color.White.copy(alpha = .86f), maxLines = 1)
                if (st.bao) Box(Modifier.clip(CircleShape).background(Color(0xFFFFECED)).padding(horizontal = 7.dp, vertical = 1.dp)) { T(st.value, 15.sp, FontWeight.Bold, Color(0xFFC2253F), 1) }
                else T(st.value, 15.sp, FontWeight.Bold, Color.White, 1)
            }
        }
    }
}

/** Đường nhỏ ở góc thẻ xanh: hôm nay nét liền, hôm qua nét đứt; lần đầu nét chạy trái sang phải 0,7 giây, chấm cuối hiện sau. */
@Composable fun TheXanhDuong(nay: List<Double>, qua: List<Double>, modifier: Modifier = Modifier) {
    val hi = (nay + qua).maxOrNull() ?: 0.0
    if (nay.size < 2 || hi <= 0) return
    val still = reduceMotion()
    var started by remember { mutableStateOf(still) }
    LaunchedEffect(Unit) { started = true }
    val tien by animateFloatAsState(if (started) 1f else 0f, tween(if (still) 0 else 700, easing = FastOutSlowInEasing), label = "duong")
    Canvas(modifier.clearAndSetSemantics { }) {
        val net = (tien / 0.85f).coerceIn(0f, 1f)
        val cham = ((tien - 0.85f) / 0.15f).coerceIn(0f, 1f)
        val n = maxOf(nay.size, qua.size)
        fun pt(i: Int, v: Double) = Offset(7.dp.toPx() + (size.width - 14.dp.toPx()) * i / maxOf(1, n - 1), 7.dp.toPx() + (size.height - 14.dp.toPx()) * (1 - (v / hi).toFloat()))
        fun path(v: List<Double>): Path {
            // Vẽ tới tỉ lệ `net` theo số điểm (gần đúng trimmedPath của iPhone).
            val upto = (v.size - 1) * net
            val p = Path()
            v.forEachIndexed { i, x ->
                if (i == 0) p.moveTo(pt(0, x).x, pt(0, x).y)
                else if (i <= upto) p.lineTo(pt(i, x).x, pt(i, x).y)
                else if (i - 1 < upto) { val a = pt(i - 1, v[i - 1]); val b = pt(i, x); val f = upto - (i - 1); p.lineTo(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f) }
            }
            return p
        }
        if (net > 0f) {
            if (qua.size >= 2) drawPath(path(qua), Color.White.copy(alpha = .45f), style = Stroke(1.5.dp.toPx(), cap = StrokeCap.Round, pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 4.dp.toPx()))))
            drawPath(path(nay), Color.White, style = Stroke(2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
        if (cham > 0f) {
            val c = pt(nay.size - 1, nay.last())
            val r = 5.dp.toPx() * (0.4f + 0.6f * cham)
            drawCircle(Color(0xFFC8F08F), r, c, alpha = cham)
            drawCircle(Color.White, r, c, alpha = cham, style = Stroke(2.dp.toPx()))
        }
    }
}

/** Khung chờ của thẻ xanh khi chưa có số lần đầu: giữ chỗ để thanh kỳ không nhảy. */
@Composable fun TheXanhCho() {
    TheXanh(Modifier.semantics { contentDescription = "Đang tải số" }) {
        Box(Modifier.size(130.dp, 14.dp).clip(RoundedCornerShape(6.dp)).background(Color.White.copy(alpha = .22f)))
        Box(Modifier.size(200.dp, 12.dp).clip(RoundedCornerShape(6.dp)).background(Color.White.copy(alpha = .16f)))
        Box(Modifier.padding(top = 6.dp).size(180.dp, 40.dp).clip(RoundedCornerShape(10.dp)).background(Color.White.copy(alpha = .22f)))
        Spacer(Modifier.height(70.dp))
    }
}

/** Mảng xám có dải sáng quét (khung chờ "redacted" của iPhone) cho một con số đang tải. */
@Composable fun ChoSo(width: Dp, height: Dp, onDark: Boolean = false) {
    val still = reduceMotion()
    val p by (if (still) remember { mutableFloatStateOf(.5f) } else rememberInfiniteTransition(label = "cho").animateFloat(0f, 1f, infiniteRepeatable(tween(1400, easing = LinearEasing)), label = "p"))
    val base = if (onDark) Color.White.copy(alpha = .22f) else P.vien
    Box(Modifier.size(width, height).clip(RoundedCornerShape(8.dp)).background(base).drawBehind {
        val w = size.width; val x = -w + p * 2.2f * w
        drawRect(Brush.linearGradient(listOf(Color.Transparent, Color.White.copy(alpha = if (onDark) .18f else .55f), Color.Transparent), start = Offset(x, 0f), end = Offset(x + w * .9f, size.height)))
    })
}

// ---------- Thẻ trắng, dòng, tên mục ----------

/** Thẻ bộ phận (TheBoPhan): tên, số 25 đậm, dòng phụ; hình 72 cắt ở góc dưới phải; cao tối thiểu 112, bo 20. */
@Composable fun TheBoPhan(title: String, value: String?, icon: ImageVector, modifier: Modifier = Modifier, money: Boolean = true, phu: String? = null, phuMoney: Boolean = false, bao: Boolean = false, onClick: (() -> Unit)? = null) {
    val shape = RoundedCornerShape(20.dp)
    val an = HideMoney.on
    Box(modifier.heightIn(min = 112.dp).bongNhe(shape).clip(shape).background(P.card).then(if (onClick != null) Modifier.clickable(role = Role.Button) { onClick() } else Modifier)
        .semantics(mergeDescendants = true) { }) {
        if (value != null) Icon(icon, null, Modifier.align(Alignment.BottomEnd).offset(14.dp, 14.dp).size(72.dp), tint = P.hinhB.copy(alpha = .95f))
        Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            T(title, 14.sp, FontWeight.Medium, P.muted, 1)
            if (value == null) ChoSo(96.dp, 28.dp)
            else T(if (money && an) "•••••" else value, 25.sp, FontWeight.Bold, if (bao) P.baoA else P.ink, 1)
            if (phu != null && value != null) T(if (phuMoney && an) "•••" else phu, 13.5.sp, FontWeight.Medium, P.muted, 1)
        }
    }
}

/** Ô chứa hình: bo 31% cạnh, hình chiếm 62%. bao = ô báo động đỏ. */
@Composable fun OHinh(icon: ImageVector, size: Dp = 44.dp, bao: Boolean = false) {
    Box(Modifier.size(size).clip(RoundedCornerShape(size * 0.31f)).background(if (bao) P.oBao else P.oHinh), contentAlignment = Alignment.Center) {
        Icon(icon, null, Modifier.size(size * 0.62f), tint = if (bao) P.baoA else P.hinhA)
    }
}

/** Một ô của lưới chức năng: hình 31 trong ô 50 bo 18, chữ 12,5 tối đa hai dòng. */
@Composable fun OChucNang(title: String, icon: ImageVector, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Column(modifier.clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button) { onClick() }.semantics(mergeDescendants = true) { }.padding(vertical = 2.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(7.dp)) {
        Box(Modifier.size(50.dp).clip(RoundedCornerShape(18.dp)).background(P.oHinh), contentAlignment = Alignment.Center) { Icon(icon, null, Modifier.size(31.dp), tint = P.hinhA) }
        T(title, 12.5.sp, FontWeight.Medium, P.ink, 2, align = TextAlign.Center)
    }
}

/** Dòng số (DongSo): hình 40, tên và dòng phụ, mũi tên khi bấm được. */
@Composable fun DongSo(icon: ImageVector?, title: String, sub: String? = null, bao: Boolean = false, chevron: Boolean = false, onClick: (() -> Unit)? = null) {
    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).then(if (onClick != null) Modifier.clickable { onClick() } else Modifier).padding(horizontal = 14.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        if (icon != null) OHinh(icon, 40.dp, bao)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            T(title, 16.sp, FontWeight.SemiBold, P.ink, 2)
            if (sub != null) T(sub, 13.5.sp, color = P.muted, maxLines = 2)
        }
        if (chevron) Icon(Icons.Filled.ChevronRight, null, Modifier.size(18.dp), tint = P.muted)
    }
}

/** Thẻ trắng bản 23 (cardSurface): nền thẻ, bo 20, bóng nhẹ, viền chỉ ở nền tối. */
@Composable fun TheTrang(modifier: Modifier = Modifier, padding: PaddingValues = PaddingValues(16.dp), content: @Composable ColumnScope.() -> Unit) {
    val shape = RoundedCornerShape(20.dp)
    Column(modifier.fillMaxWidth().bongNhe(shape).clip(shape).background(P.card).then(if (Theme.dark) Modifier.border(1.dp, P.line, shape) else Modifier).padding(padding), content = content)
}

/** Tên mục giữa các thẻ ("4 bộ phận", "Cần chú ý" + "Tất cả"). */
@Composable fun TenMuc(title: String, trailing: String? = null, onTrailing: (() -> Unit)? = null, extra: (@Composable () -> Unit)? = null) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp).padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        T(title, 15.sp, FontWeight.SemiBold, P.muted, 1, Modifier.semantics { heading() })
        extra?.let { Spacer(Modifier.width(6.dp)); it() }
        Spacer(Modifier.weight(1f))
        if (trailing != null) {
            if (onTrailing != null) Box(Modifier.heightIn(min = 44.dp).clickable(role = Role.Button) { onTrailing() }, contentAlignment = Alignment.CenterEnd) { T(trailing, 15.sp, FontWeight.SemiBold, P.accent, 1) }
            else T(trailing, 15.sp, FontWeight.SemiBold, P.muted, 1)
        }
    }
}

/** Thanh chọn bản 23 (MTSegmentedControl): nền trắng bo 16, mục đang chọn xanh đậm chữ trắng, cao 44. */
@Composable fun <V> ThanhChon(selection: V, options: List<Pair<V, String>>, onSelect: (V) -> Unit) {
    val shape = RoundedCornerShape(16.dp)
    Row(Modifier.fillMaxWidth().bongNhe(shape).clip(shape).background(P.card).padding(5.dp), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        options.forEach { (v, label) ->
            val on = v == selection
            val bg by animateColorAsState(if (on) P.brand else Color.Transparent, tween(250), label = "chon")
            Box(Modifier.weight(1f).heightIn(min = 44.dp).clip(RoundedCornerShape(11.dp)).background(bg).clickable(role = Role.Tab) { onSelect(v) }
                .semantics { selected = on }.padding(horizontal = 4.dp), contentAlignment = Alignment.Center) {
                T(label, 15.5.sp, if (on) FontWeight.SemiBold else FontWeight.Medium, if (on) Color.White else P.muted, 2, align = TextAlign.Center)
            }
        }
    }
}

/** Nút tròn trắng 44 có bóng nhẹ ở đầu trang (HeaderSquare). */
@Composable fun NutTron(icon: ImageVector, label: String, badge: Int = 0, onClick: () -> Unit) {
    Box(Modifier.size(44.dp)) {
        Box(Modifier.fillMaxSize().bongNhe(CircleShape).clip(CircleShape).background(P.card).clickable(role = Role.Button) { onClick() }.semantics { contentDescription = label }, contentAlignment = Alignment.Center) {
            Icon(icon, null, Modifier.size(21.dp), tint = P.ink)
        }
        MainBarDims.badge(badge)?.let { b ->
            Box(Modifier.align(Alignment.TopEnd).offset(4.dp, (-4).dp).heightIn(min = 18.dp).widthIn(min = 18.dp).clip(CircleShape).background(P.badge).padding(horizontal = 4.dp), contentAlignment = Alignment.Center) {
                T(b, 10.sp, FontWeight.Bold, Color.White, 1)
            }
        }
    }
}

/** Viên trắng "Tìm" ở đầu Tổng quan (GlobalSearchHeaderButton pill). */
@Composable fun VienTim(onClick: () -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Row(Modifier.height(44.dp).bongNhe(shape).clip(shape).background(P.card).clickable(role = Role.Button) { onClick() }
        .semantics(mergeDescendants = true) { contentDescription = "Tìm khách hàng và đơn hàng" }.padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(Icons.Filled.Search, null, Modifier.size(18.dp), tint = P.ink); Spacer(Modifier.width(7.dp)); T("Tìm", 16.sp, FontWeight.Medium, P.ink, 1)
    }
}
