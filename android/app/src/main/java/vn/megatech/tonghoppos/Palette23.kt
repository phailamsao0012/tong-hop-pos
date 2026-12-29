package vn.megatech.tonghoppos

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

// Bảng màu bản 23 của iPhone (Palette.swift). 29/12: chép theo iPhone bản 32, dùng cho màn vào, Tổng quan, thanh dưới.

private fun pd(light: Long, dark: Long) = if (Theme.dark) Color(dark) else Color(light)

/** Bảng màu bản 23 (Palette.swift của iPhone): mỗi màu có bản sáng và tối. */
object P {
    val brand get() = pd(0xFF186932, 0xFF26803B)
    val bg get() = pd(0xFFF2F6F3, 0xFF08120F)
    val card get() = pd(0xFFFFFFFF, 0xFF12211B)
    /** Viền thẻ: nền sáng không viền, nền tối xanh bạc hà 18%. */
    val line get() = pd(0x000C2A1E, 0x2E6EE7B7)
    val ink get() = pd(0xFF0C2219, 0xFFF2FAF6)
    val muted get() = pd(0xFF4E685D, 0xFF93B3A5)
    val accent get() = pd(0xFF186932, 0xFF8FD048)
    val oHinh get() = pd(0xFFE4F5D5, 0xFF1F3327)
    val hinhA get() = pd(0xFF186932, 0xFFA9DD6A)
    val hinhB get() = pd(0xFF8FD048, 0xFF4F8F3D)
    val chuPhu get() = pd(0xFF125028, 0xFFCDEFA0)
    val oBao get() = pd(0xFFFFECED, 0xFF3A1A20)
    val baoA get() = pd(0xFFC2253F, 0xFFFF9AA8)
    val chinhAn get() = pd(0xFF11502A, 0xFF1E6B31)
    val phuAn get() = pd(0xFFCFEAB8, 0xFF2A4634)
    val vien get() = pd(0xFFF1F6F2, 0xFF1A2B22)
    val badge get() = pd(0xFFC92A37, 0xFFDC2626)
    val warn get() = pd(0xFF78350F, 0xFFFDE68A)
    /** Chân thẻ xanh: xanh rất đậm 30%. */
    val chanThe = Color(0x4D042813)
}

/** Bóng nhẹ của thẻ trắng (BongNhe): nền tối không bóng. */
fun Modifier.bongNhe(shape: androidx.compose.ui.graphics.Shape): Modifier =
    if (Theme.dark) this else this.shadow(6.dp, shape, clip = false, ambientColor = Color(0x1A0C321C), spotColor = Color(0x1A0C321C))

