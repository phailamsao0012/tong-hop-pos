package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// Linh kiện đợt 2 "Android giống iPhone", dựng trên TheXanh.kt của đợt 1 (không làm bản thẻ xanh thứ hai).
// 29/12: chép theo iPhone bản 32 (MTPortfolioHero, ThanhKy, MTDrilldownRow trong MTSignal.swift).

/**
 * Thẻ xanh số chính của một tab (MTPortfolioHero): nhãn có con mắt, dòng phạm vi, số lớn 40 chạy lên, viên tỷ lệ
 * (đỏ khi [vienYeu]), dải chỉ số ở chân thẻ. [onSo] mở trang tính ra số lớn; [onInfo] mở phần giải thích cách tính.
 * [so] null: khung chờ. [money] = số tiền (ẩn khi bật con mắt).
 */
@Composable fun TheXanhChinh(
    nhan: String, phu: String?, so: Double?, dang: (Double) -> String, money: Boolean = true,
    vien: String? = null, vienYeu: Boolean = false, vienGhiChu: String? = null, onVien: (() -> Unit)? = null,
    stats: List<ChiSoChan> = emptyList(), onInfo: (() -> Unit)? = null, onSo: (() -> Unit)? = null,
    extra: (@Composable ColumnScope.() -> Unit)? = null,
) {
    val chan: (@Composable () -> Unit)? = if (stats.isNotEmpty()) { { TheXanhChanSo(stats) } } else null
    TheXanh(chan = chan) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                TheXanhNhan(nhan)
                if (!phu.isNullOrEmpty()) T(phu, 13.sp, color = Color.White.copy(alpha = .86f), maxLines = 2)
            }
            if (onInfo != null) Box(Modifier.offset(10.dp, (-10).dp).size(44.dp).clip(CircleShape).clickable(role = Role.Button) { onInfo() }
                .semantics { contentDescription = "Giải thích cách tính" }, contentAlignment = Alignment.Center) {
                Icon(Icons.Outlined.Info, null, Modifier.size(19.dp), tint = Color.White)
            }
        }
        if (so == null) Box(Modifier.padding(vertical = 4.dp)) { ChoSo(150.dp, 40.dp, onDark = true) }
        else Box(if (onSo != null) Modifier.clickable(role = Role.Button) { onSo() } else Modifier) {
            TheXanhSo(dang(so), money = money, size = 40.sp, so = so, dang = dang)
        }
        if (vien != null) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            // Viên: trắng 18%; yếu (vượt ngưỡng đỏ) thì nền hồng chữ đỏ, như iPhone ép nền sáng.
            Box(Modifier.height(25.dp).clip(CircleShape).background(if (vienYeu) Color(0xFFFFECED) else Color.White.copy(alpha = .18f))
                .then(if (onVien != null) Modifier.clickable(role = Role.Button) { onVien() } else Modifier).padding(horizontal = 10.dp), contentAlignment = Alignment.Center) {
                T(vien, 13.sp, FontWeight.Bold, if (vienYeu) Color(0xFFC2253F) else Color.White, 1)
            }
            if (vienGhiChu != null) T(vienGhiChu, 12.5.sp, color = Color.White.copy(alpha = .86f), maxLines = 2, modifier = Modifier.weight(1f, fill = false))
        }
        extra?.invoke(this)
        if (stats.isNotEmpty()) Spacer(Modifier.height(4.dp))
    }
}

/**
 * Thanh kỳ dùng chung của các tab bộ phận (ThanhKy của iPhone): Hôm nay | 7 ngày | Tháng | Khác. "Khác" mở bảng có các kỳ
 * còn lại (Hôm qua, Tháng trước, 30, 60, 90 ngày), đủ các kỳ của dải chip cũ.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun ThanhKyChon(period: Period, onPick: (Period) -> Unit) {
    var khac by remember { mutableStateOf(false) }
    ThanhChon(KyChon.ma(period), KyChon.nut(period)) { ma ->
        val p = KyChon.tuMa(ma)
        if (p != null) onPick(p) else { khac = true }
    }
    if (khac) SafeSheet({ khac = false }, containerColor = P.bg) {
        Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 30.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            T("Chọn kỳ", 20.sp, FontWeight.Bold, P.ink)
            TheTrang(padding = PaddingValues(0.dp)) {
                KyChon.khac.forEachIndexed { i, p ->
                    Row(Modifier.fillMaxWidth().heightIn(min = 52.dp).clickable(role = Role.Button) { onPick(p); khac = false }.padding(horizontal = 16.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        T(p.title, 16.sp, if (p == period) FontWeight.Bold else FontWeight.Medium, if (p == period) P.accent else P.ink, 1, Modifier.weight(1f))
                        val (a, b) = p.range
                        T(Fmt.dayRange(a, b), 13.sp, color = P.muted, maxLines = 1)
                    }
                    if (i < KyChon.khac.lastIndex) Box(Modifier.padding(start = 16.dp).fillMaxWidth().height(1.dp).background(P.vien))
                }
            }
        }
    }
}

/** Một dòng trang chuyên sâu (MTDrilldownRow): ô hình 38 màu, tên 14,5 đậm, dòng giải thích, viên số, mũi tên. */
@Composable fun DongChuyenSau(icon: ImageVector, tint: Color, title: String, sub: String?, badge: String? = null, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).clickable(role = Role.Button) { onClick() }.padding(horizontal = 14.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(38.dp).clip(RoundedCornerShape(12.dp)).background(tint.copy(alpha = .13f)), contentAlignment = Alignment.Center) {
            Icon(icon, null, Modifier.size(21.dp), tint = tint)
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            T(title, 14.5.sp, FontWeight.Bold, P.ink)
            if (sub != null) T(sub, 12.sp, color = P.muted, maxLines = 3)
        }
        if (badge != null) Box(Modifier.clip(CircleShape).background(P.vien).padding(horizontal = 8.dp, vertical = 4.dp)) { T(badge, 12.sp, FontWeight.Bold, P.muted, 1) }
        Icon(Icons.Filled.ChevronRight, null, Modifier.size(18.dp), tint = P.muted)
    }
}

/** Nhóm dòng chuyên sâu trong một thẻ trắng có vạch ngăn. */
@Composable fun NhomChuyenSau(title: String, rows: List<@Composable () -> Unit>) {
    if (rows.isEmpty()) return
    TenMuc(title)
    TheTrang(padding = PaddingValues(0.dp)) {
        rows.forEachIndexed { i, r -> r(); if (i < rows.lastIndex) Box(Modifier.padding(start = 64.dp).fillMaxWidth().height(1.dp).background(P.vien)) }
    }
}

/** Dòng phạm vi nhỏ dưới thẻ xanh (chữ mờ trên nền trang). */
@Composable fun GhiChuNho(text: String, bao: Boolean = false) { T(text, 12.sp, color = if (bao) P.baoA else P.muted, modifier = Modifier.padding(horizontal = 4.dp)) }

/** Thẻ trắng bản 23 (TheTrang) có khoảng cách 10 giữa các dòng, thay Panel cũ trên các tab đợt 2. */
@Composable fun TheTrangKhoi(padding: PaddingValues = PaddingValues(16.dp), content: @Composable ColumnScope.() -> Unit) {
    TheTrang(padding = padding) { Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp), content = content) }
}
