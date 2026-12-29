package vn.megatech.tonghoppos

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asAndroidPath
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// Thanh dưới vẽ riêng (MainTabBar.swift của iPhone, anh Vũ chốt kiểu 2 ngày 22/12/2026). 29/12: chép theo iPhone bản 32.
// Một dải liền sát hai mép và đáy; mục đang mở nằm trong chấm tròn xanh nổi, mép thanh cong lên ôm chấm; đổi mục thì chấm
// trượt sang có nảy nhẹ (lò xo độ cứng 576, giảm chấn 21,4; tắt hiệu ứng: đổi ngay). Chữ không bao giờ bị cắt "…".
// Không chép: hình hai màu (Android một màu), bấm lại mục đang mở để cuộn về đầu.

private object BarColor {
    val dot get() = if (Theme.dark) Color(0xFF26803B) else Color(0xFF186932)
    val offA get() = if (Theme.dark) Color(0xFF93B3A5) else Color(0xFF4D7A60)
}

/** Đường dải thanh (MainBarShape): mép phẳng ở y = edge, cong lên tới y = bump quanh tâm cx; đơn vị px. */
private fun barPath(cx: Float, w: Float, h: Float, u: Float, closed: Boolean): Path {
    val y = MainBarDims.edge * u; val top = MainBarDims.bump * u
    return Path().apply {
        moveTo(if (closed) -60 * u else -2 * u, y)
        lineTo(cx - 48 * u, y)
        cubicTo(cx - 26 * u, y, cx - 30 * u, top, cx, top)
        cubicTo(cx + 30 * u, top, cx + 26 * u, y, cx + 48 * u, y)
        lineTo(w + (if (closed) 60 else 2) * u, y)
        if (closed) { lineTo(w + 60 * u, h + 60 * u); lineTo(-60 * u, h + 60 * u); close() }
    }
}

/**
 * Thanh dưới: cao 82 trên vùng thanh điều hướng của máy. `onHeight` báo chiều cao thật (kể cả vùng thanh điều hướng) để trang
 * chừa đủ chỗ. Số chưa đọc của Tin nhắn hiện ở góc hình.
 */
@Composable fun MainTabBar(items: List<BarItem>, selected: MainTab, onSelect: (MainTab) -> Unit, modifier: Modifier = Modifier, onHeight: (androidx.compose.ui.unit.Dp) -> Unit = {}) {
    val density = LocalDensity.current
    val still = reduceMotion()
    val n = maxOf(1, items.size)
    val index = items.indexOfFirst { it.tab == selected }.coerceAtLeast(0)
    var widthDp by remember { mutableFloatStateOf(0f) }
    // Tâm chấm (dp) chạy theo lò xo; lần đầu và khi đổi bề ngang (xoay máy) thì đặt thẳng.
    val target = MainBarDims.cx(widthDp, n, index)
    val cx = remember { Animatable(target) }
    var lastWidth by remember { mutableFloatStateOf(widthDp) }
    LaunchedEffect(target, still) {
        if (still || lastWidth != widthDp || cx.value == 0f) { lastWidth = widthDp; cx.snapTo(target) }
        else cx.animateTo(target, spring(dampingRatio = 0.446f, stiffness = 576f))
    }
    val card = P.card
    val line = P.line
    val dot = BarColor.dot
    val navInset = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    Box(modifier.fillMaxWidth().height(MainBarDims.height.dp + navInset)
        .onSizeChanged { with(density) { widthDp = it.width.toDp().value; onHeight(it.height.toDp()) } }
        .semantics { contentDescription = "Thanh mục" }) {
        // Phần vẽ (dải thanh, viền, chấm): không phải nút.
        Canvas(Modifier.matchParentSize().clearAndSetSemantics { }) {
            val u = density.density
            val x = cx.value * u
            val p = barPath(x, size.width, size.height, u, closed = true)
            // Bóng mềm hướng lên (0x0A2A15 13%, bán kính 4,5, lệch −3); máy Android 9 trở lên mới vẽ bóng cho hình.
            drawIntoCanvas { c ->
                val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
                    color = card.toArgb()
                    if (!Theme.dark) setShadowLayer(4.5f * u, 0f, -3f * u, Color(0x210A2A15).toArgb())
                }
                c.nativeCanvas.drawPath(p.asAndroidPath(), paint)
            }
            if (line.alpha > 0f) drawPath(barPath(x, size.width, size.height, u, closed = false), line, style = Stroke(1f * u))
            val r = MainBarDims.dot / 2 * u
            drawCircle(dot, r, Offset(x, (MainBarDims.dotTop * u) + r))
        }
        Row(Modifier.fillMaxWidth().height(MainBarDims.height.dp).padding(horizontal = MainBarDims.inset.dp)) {
            items.forEach { item ->
                val on = item.tab == selected
                val badge = MainBarDims.badge(if (item.tab == MainTab.Chat) ChatStore.unreadTotal else 0)
                MainTabButton(item, on, n, badge, Modifier.weight(1f), still) { onSelect(item.tab) }
            }
        }
    }
}

@Composable private fun MainTabButton(item: BarItem, on: Boolean, count: Int, badge: String?, modifier: Modifier, still: Boolean, onClick: () -> Unit) {
    val lift by animateFloatAsState(if (on) -18.5f else 0f, if (still) snap() else spring(dampingRatio = 0.446f, stiffness = 576f), label = "nhac")
    val tint by animateColorAsState(if (on) Color.White else BarColor.offA, if (still) snap() else tween(180), label = "mau")
    val size = MainBarDims.labelSize(count)
    Box(modifier.fillMaxHeight()
        // Vùng chạm: cả bề ngang của mục, từ mép thanh (mục đang mở: từ đỉnh chấm) xuống đáy.
        .padding(top = if (on) MainBarDims.dotTop.dp else MainBarDims.edge.dp)
        .clickable(remember { MutableInteractionSource() }, null, role = Role.Tab) { onClick() }
        .semantics(mergeDescendants = true) {
            role = Role.Tab; selected = on
            contentDescription = item.title
            if (badge != null) stateDescription = "$badge tin chưa đọc"
        }) {
        val topPad = if (on) MainBarDims.dotTop else MainBarDims.edge
        Box(Modifier.align(Alignment.TopCenter).padding(top = (38f - topPad).dp).offset(y = lift.dp).size(26.dp, 24.dp), contentAlignment = Alignment.Center) {
            Icon(barIcon(item.icon), null, Modifier.size(24.dp), tint = tint)
            if (badge != null) Box(Modifier.align(Alignment.TopEnd).offset(x = 9.dp, y = (-6).dp).wrapContentWidth(unbounded = true).heightIn(min = 17.dp).widthIn(min = 17.dp)
                .background(P.badge, CircleShape).border(1.5.dp, P.card, CircleShape).padding(horizontal = 4.5.dp), contentAlignment = Alignment.Center) {
                Text(badge, color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false)
            }
        }
        // Chữ không xuống dòng, không cắt "…": cho tràn rộng hơn ô nếu cần (như fixedSize của iPhone).
        Text(item.title, Modifier.align(Alignment.TopCenter).padding(top = (66f - topPad).dp).wrapContentWidth(unbounded = true),
            color = if (on) BarColor.dot else P.muted, fontSize = size.sp, fontWeight = if (on) FontWeight.Bold else FontWeight.Medium,
            letterSpacing = (-0.2).sp, maxLines = 1, softWrap = false, overflow = TextOverflow.Visible)
    }
}
