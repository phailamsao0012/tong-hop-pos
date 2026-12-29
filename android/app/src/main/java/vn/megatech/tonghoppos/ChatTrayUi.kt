package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.InsertDriveFile
import androidx.compose.material.icons.filled.Alarm
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.EventAvailable
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Poll
import androidx.compose.material.icons.filled.RecentActors
import androidx.compose.material.icons.filled.ShowChart
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneOffset

// Khay "+" của phòng chat (iPhone ChatRoom.swift toolsGridDrawer, 29/12 bản 32): Ảnh, Tài liệu, Báo cáo POS, Nhắc hẹn, Bình chọn, Danh thiếp;
// bảng tạo nhắc hẹn (ZaloCreateReminderSheet) và các thẻ Nhắc hẹn / Danh thiếp / Báo cáo nhanh POS trong bong bóng. Logic thuần ở ConLaiLogic.kt.

@Composable private fun OCongCu(title: String, icon: ImageVector, enabled: Boolean = true, modifier: Modifier, onClick: () -> Unit) {
    Column(modifier.clip(RoundedCornerShape(14.dp)).clickable(enabled = enabled, role = Role.Button) { onClick() }.padding(vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(Modifier.size(54.dp).clip(RoundedCornerShape(18.dp)).background(P.oHinh), contentAlignment = Alignment.Center) {
            Icon(icon, null, Modifier.size(24.dp), tint = if (enabled) P.hinhA else P.muted)
        }
        T(title, 12.5.sp, FontWeight.Medium, P.ink, 1, align = TextAlign.Center)
    }
}

/** Ai gửi được Báo cáo POS: tài khoản xem được Tổng quan (bản số ảo luôn được). */
fun guiDuocBaoCaoPos(): Boolean = Auth.canView("overview") || Demo.role != null

/** Lưới tiện ích "+" bốn cột. Báo cáo POS lấy số thật đúng POS, kỳ đang chọn; lỗi thì báo, không gửi số mẫu. */
@Composable fun ChatToolsTray(onImage: () -> Unit, onFile: () -> Unit, onPoll: () -> Unit, onReminder: () -> Unit, onContact: () -> Unit, send: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    val ps = posScope()
    var dangLay by remember { mutableStateOf(false) }
    val items = buildList<Triple<String, ImageVector, () -> Unit>> {
        add(Triple("Ảnh", Icons.Filled.Image, onImage))
        add(Triple("Tài liệu", Icons.AutoMirrored.Filled.InsertDriveFile, onFile))
        if (guiDuocBaoCaoPos()) add(Triple(if (dangLay) "Đang lấy số…" else "Báo cáo POS", Icons.Filled.ShowChart) {
            if (!dangLay) {
                dangLay = true
                val period = ps.period; val pos = ps.pos; val (a, b) = period.range
                scope.launch {
                    try {
                        val raw = BaoCaoNhanh.tuOverview(Api.overview(a, b, if (pos.isEmpty()) emptyList() else listOf(pos), product = ps.product), pos, period)
                        if (raw == null) Notice.show("Chưa lấy được số liệu POS từ máy chủ.", true) else send(raw)
                    } catch (e: kotlinx.coroutines.CancellationException) { throw e }
                    catch (e: Exception) { Notice.show("Chưa lấy được số liệu POS từ máy chủ (${loadErrorText(e) ?: e.message ?: "lỗi không rõ"}).", true) }
                    finally { dangLay = false }
                }
            }
        })
        add(Triple("Nhắc hẹn", Icons.Filled.Alarm, onReminder))
        add(Triple("Bình chọn", Icons.Filled.Poll, onPoll))
        add(Triple("Danh thiếp", Icons.Filled.RecentActors, onContact))
    }
    Column(Modifier.fillMaxWidth().background(C.card)) {
        HorizontalDivider(color = C.line)
        Column(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            items.chunked(4).forEach { hang ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    hang.forEach { (t, ic, go) -> OCongCu(t, ic, modifier = Modifier.weight(1f), onClick = go) }
                    repeat(4 - hang.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

/** Tạo nhắc hẹn nhóm: nội dung (bắt buộc), ngày, giờ, ghi chú; nút chính "Tạo nhắc hẹn" đầy chiều ngang. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun NhacHenSheet(dismiss: () -> Unit, save: (String) -> Unit) {
    val homNay = VNDate.today()
    val sau = LocalTime.now(Fmt.tz).plusHours(1)
    var title by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var ngay by remember { mutableStateOf(if (sau.hour == 0 && LocalTime.now(Fmt.tz).hour == 23) homNay.plusDays(1) else homNay) }
    var gio by remember { mutableIntStateOf(sau.hour) }
    var phut by remember { mutableIntStateOf(sau.minute / 15 * 15) }
    var chonNgay by remember { mutableStateOf(false) }
    SafeSheet(dismiss, rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = P.bg) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                TextButton(dismiss) { T("Huỷ", 14.sp, color = P.ink) }
                T("Tạo nhắc hẹn nhóm", 16.sp, FontWeight.Bold, P.ink, 1, Modifier.weight(1f), align = TextAlign.Center)
                Spacer(Modifier.width(64.dp))
            }
            T("Nội dung nhắc hẹn", 13.sp, FontWeight.SemiBold, P.muted)
            OutlinedTextField(title, { title = it.take(120) }, Modifier.fillMaxWidth(), singleLine = true, placeholder = { T("Ví dụ: Họp chốt số ca chiều", 15.sp, color = C.gray) })
            T("Thời gian", 13.sp, FontWeight.SemiBold, P.muted)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Chip("Hôm nay", ngay == homNay) { ngay = homNay }
                Chip("Ngày mai", ngay == homNay.plusDays(1)) { ngay = homNay.plusDays(1) }
                Chip(if (ngay != homNay && ngay != homNay.plusDays(1)) Fmt.day(ngay.toString()) else "Chọn ngày", ngay != homNay && ngay != homNay.plusDays(1), chevron = true) { chonNgay = true }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                SelectMenu("%02d giờ".format(gio), (0..23).map { it to "%02d giờ".format(it) }, Icons.Filled.Alarm, Modifier.weight(1f)) { gio = it }
                SelectMenu("%02d phút".format(phut), listOf(0, 15, 30, 45).map { it to "%02d phút".format(it) }, null, Modifier.weight(1f)) { phut = it }
            }
            T("Ghi chú thêm", 13.sp, FontWeight.SemiBold, P.muted)
            OutlinedTextField(note, { note = it.take(300) }, Modifier.fillMaxWidth(), minLines = 2, maxLines = 4, placeholder = { T("Thành phần tham gia / chuẩn bị số liệu...", 15.sp, color = C.gray) })
            val ok = NhacHenChu.taoDuoc(title)
            Box(Modifier.fillMaxWidth().height(50.dp).clip(RoundedCornerShape(14.dp)).background(if (ok) P.brand else P.brand.copy(alpha = .35f))
                .clickable(enabled = ok, role = Role.Button) { save(ChatRich.nhacHen(title.trim(), NhacHenChu.luc(gio, phut, ngay, homNay), note.trim())); dismiss() },
                contentAlignment = Alignment.Center) { T("Tạo nhắc hẹn", 15.sp, FontWeight.Bold, Color.White) }
        }
    }
    if (chonNgay) {
        val st = rememberDatePickerState(initialSelectedDateMillis = ngay.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())
        SafeDatePicker({ chonNgay = false }, confirmButton = {
            TextButton({ st.selectedDateMillis?.let { ngay = java.time.Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate() }; chonNgay = false }) { T("Chọn", 14.sp, FontWeight.Bold, P.accent) }
        }, dismissButton = { TextButton({ chonNgay = false }) { T("Huỷ", 14.sp) } }) { DatePicker(st) }
    }
}

// ---------- Thẻ trong bong bóng ----------

private fun vienThe(): Modifier = Modifier.clip(RoundedCornerShape(14.dp)).background(C.card).border(1.dp, C.line, RoundedCornerShape(14.dp))

@Composable fun NhacHenCard(r: ChatRich.NhacHen, time: String) {
    Column(Modifier.width(244.dp).then(vienThe()).padding(11.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.Alarm, null, Modifier.size(14.dp), tint = P.baoA); Spacer(Modifier.width(6.dp))
            T("Nhắc hẹn nhóm", 12.5.sp, FontWeight.SemiBold, P.baoA)
        }
        T(r.tieuDe, 15.5.sp, FontWeight.Bold, C.ink)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.EventAvailable, null, Modifier.size(14.dp), tint = P.brand); Spacer(Modifier.width(6.dp))
            T(r.luc, 13.5.sp, FontWeight.SemiBold, P.brand)
        }
        if (r.ghiChu.isNotEmpty()) T(r.ghiChu, 12.5.sp, color = C.inkSoft)
        T(time, 10.sp, color = C.gray)
    }
}

/** Danh thiếp: chữ cái đầu, tên, chức danh · team; "Nhắn tin" mở phòng riêng với người đó (không hiện với chính mình). */
@Composable fun DanhThiepCard(r: ChatRich.DanhThiep, time: String) {
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    Column(Modifier.width(242.dp).then(vienThe()).padding(11.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(r.ten, 42.dp); Spacer(Modifier.width(10.dp))
            Column {
                T(r.ten, 15.sp, FontWeight.Bold, C.ink, 1)
                T(listOf(r.chuc, r.team).filter { it.isNotEmpty() }.joinToString(" · "), 12.sp, color = C.inkSoft, maxLines = 1)
            }
        }
        HorizontalDivider(color = C.line)
        Row(verticalAlignment = Alignment.CenterVertically) {
            T("Danh thiếp MEGATECH", 12.5.sp, FontWeight.SemiBold, C.inkSoft, 1, Modifier.weight(1f))
            if (r.id != ChatStore.me.id) T("Nhắn tin", 12.sp, FontWeight.Bold, P.brand, modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable {
                val p = ChatStore.person(r.id) ?: ChatPerson(r.id, r.ten, r.team, r.chuc)
                scope.launch { ChatStore.directRoom(p)?.let { nav.push(Screen.ChatRoom(it)) } ?: Notice.show(ChatStore.problem ?: "Chưa mở được phòng chat.", true) }
            }.padding(4.dp))
        }
        T(time, 10.sp, color = C.gray)
    }
}

/** Báo cáo nhanh POS: thẻ xanh chung của app, hình biểu đồ cột. */
@Composable fun BaoCaoPosCard(r: ChatRich.BaoCaoPos, time: String) {
    TheXanh(Modifier.width(222.dp), pad = 13.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.BarChart, null, Modifier.size(15.dp), tint = Color.White.copy(alpha = .86f)); Spacer(Modifier.width(6.dp))
            T("Báo cáo nhanh POS", 13.sp, FontWeight.SemiBold, Color.White.copy(alpha = .86f))
        }
        T(r.tieuDe, 13.5.sp, FontWeight.SemiBold, Color.White.copy(alpha = .86f))
        T(if (HideMoney.on) "•••" else r.doanhThu, 26.sp, FontWeight.Bold, Color.White, 1)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(Modifier.clip(RoundedCornerShape(50)).background(Color.White.copy(alpha = .18f)).padding(horizontal = 8.dp, vertical = 3.dp)) { T(r.don, 12.sp, FontWeight.SemiBold, Color.White, 1) }
            if (r.lech.isNotEmpty()) T(r.lech, 12.sp, FontWeight.Bold, Color.White, 2, Modifier.weight(1f, fill = false))
        }
        T(time, 10.sp, color = Color.White.copy(alpha = .7f))
    }
}
