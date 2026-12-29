package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

// Nhân sự · Tổng quan quân số (iPhone HROverviewView): chọn kỳ, quân số cuối kỳ, vào / nghỉ, thử việc, chưa xếp phòng,
// cơ cấu chi nhánh và khối, quân số theo tháng, danh sách vào / nghỉ. Chạm số nào thì mở Danh sách lọc đúng phần đó.

/** go(trang, chi nhánh, phòng): chuyển sang trang con khác của Nhân sự, kèm bộ lọc Danh sách. */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable fun HrOverviewPage(tabs: @Composable () -> Unit, decidable: Int, go: (String, String, String) -> Unit) {
    val nav = LocalNav.current
    var ky by rememberSaveable { mutableStateOf(HrKy.Month) }
    var menu by remember { mutableStateOf(false) }
    var allIn by remember { mutableStateOf(false) }
    var allOut by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val toiVao = remember { BringIntoViewRequester() }
    val toiNghi = remember { BringIntoViewRequester() }
    val today = VNDate.today()
    val l = load("hr-overview", ky) { HrTongQuanBao.from(Api.get(HrTongQuanChu.path(ky, today))) }
    SubPage("Nhân sự", l.loading && l.data != null, { l.reload() }) {
        tabs()
        Row(verticalAlignment = Alignment.CenterVertically) {
            T("Kỳ báo cáo: ${HrTongQuanChu.kyChu(ky, today)}", 12.sp, FontWeight.SemiBold, C.inkSoft, modifier = Modifier.weight(1f))
            Box {
                DatePill(ky.title) { menu = true }
                DropdownMenu(menu, { menu = false }) {
                    HrKy.entries.forEach { k -> DropdownMenuItem({ T((if (k == ky) "✓ " else "") + k.title, 14.sp) }, { ky = k; menu = false }) }
                }
            }
        }
        val d = l.data
        // Đổi kỳ: không để số của kỳ trước hiện dưới tên kỳ mới (Loader giữ số cũ khi đang tải).
        val cu = d != null && d.from != null && d.from != ky.range(today).first
        if (d == null || cu) {
            if (l.error != null) { ErrorLine(if (cu) "Không tải được số ${ky.title.lowercase()}. ${l.error}" else l.error); OutlineButton("Thử lại") { l.reload() } }
            else { Skeleton(190.dp); Skeleton(150.dp); Skeleton(180.dp) }
            return@SubPage
        }
        val t = d.total
        val (muc, chu) = HrTongQuanChu.bienDong(t)
        Card18(onClick = { go("list", "", "") }) {
            T("Quân số MEGATECH", 12.sp, FontWeight.SemiBold, C.inkSoft)
            T("${HrTongQuanChu.kyChu(ky, today)} · ${maxOf(1, d.offices.size)} chi nhánh · Cuối kỳ", 11.sp, color = C.inkSoft)
            Row(verticalAlignment = Alignment.CenterVertically) {
                T("${HrTongQuanChu.num(t.end)} nhân sự", 28.sp, FontWeight.Bold, modifier = Modifier.weight(1f))
                Box(Modifier.clip(RoundedCornerShape(50)).background(mucMau(muc).copy(alpha = .14f)).padding(horizontal = 10.dp, vertical = 4.dp)) { T(chu, 12.sp, FontWeight.Bold, mucMau(muc)) }
            }
            val spark = d.series.mapNotNull { it.headcount?.toDouble() }
            if (spark.size > 1) Sparkline(spark, C.good, Modifier.fillMaxWidth().height(36.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                // 29/12 luật "bấm số ra đúng số": ba ô là ba nút. Tuyển mới / Nghỉ việc cuộn tới đúng danh sách máy chủ trả sẵn
                // (số trên ô = số dòng), Thử việc mở Danh sách lọc trạng thái thử việc (số hiện tại, không theo kỳ).
                NumCell("Tuyển mới", "+${d.joined.size} người", modifier = Modifier.weight(1f), onClick = { allIn = true; scope.launch { toiVao.bringIntoView() } })
                NumCell("Nghỉ việc", "${d.left.size} người", red = (t.turnover ?: 0.0) >= 7.0, modifier = Modifier.weight(1f), onClick = { allOut = true; scope.launch { toiNghi.bringIntoView() } })
                NumCell("Thử việc hiện tại", "${HrTongQuanChu.num(d.probation)} người", modifier = Modifier.weight(1f), onClick = { go("list-thu_viec", "", "") })
            }
        }
        d.unplaced?.takeIf { it > 0 }?.let { n ->
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(C.warn.copy(alpha = .08f)).clickable { go("list", "", "__none") }.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(40.dp).clip(CircleShape).background(C.warn), contentAlignment = Alignment.Center) { Icon(Icons.Filled.Warning, null, tint = Color.White) }
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    T("$n nhân sự đang làm chưa xếp phòng ban", 14.sp, FontWeight.Bold, C.warn)
                    T("Chạm để xem danh sách và cập nhật phòng ban / chi nhánh chính xác.", 11.sp, color = C.inkSoft)
                }
                Icon(Icons.Filled.ChevronRight, null, tint = C.warn)
            }
        }
        Panel {
            Row { T("Cơ cấu Chi nhánh & Khối bộ phận", 15.sp, FontWeight.Bold, modifier = Modifier.weight(1f)); T("Chạm để lọc", 11.sp, color = C.inkSoft) }
            d.offices.chunked(2).forEach { hang ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    hang.forEach { o ->
                        Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(C.cell).clickable { go("list", o.id, "") }.padding(11.dp)) {
                            T(o.name, 12.sp, FontWeight.SemiBold, if (o.id == "__none") C.warn else C.inkSoft, 1)
                            Row(verticalAlignment = Alignment.Bottom) {
                                T("${HrTongQuanChu.num(o.headcount)} người", 15.sp, FontWeight.Bold, modifier = Modifier.weight(1f))
                                T(Fmt.pct0(HrTongQuanChu.tiLe(o.headcount, t.end) * 100), 11.sp, FontWeight.SemiBold, C.inkSoft)
                            }
                        }
                    }
                    if (hang.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            HrTongQuanChu.goc(d.departments).forEach { x ->
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(C.cell).clickable { go("list", "", x.id) }.padding(horizontal = 12.dp, vertical = 9.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        T(x.name, 13.sp, FontWeight.SemiBold, maxLines = 1, modifier = Modifier.weight(1f)); T("${HrTongQuanChu.num(x.headcount)} người", 13.sp, FontWeight.Bold)
                        Icon(Icons.Filled.ChevronRight, null, Modifier.size(14.dp), tint = C.inkSoft)
                    }
                    Bar(HrTongQuanChu.tiLe(x.headcount, t.end).coerceIn(0.0, 1.0), C.brand, 5.dp)
                }
            }
        }
        Panel {
            T("Phân hệ Quản trị Nhân sự", 15.sp, FontWeight.Bold)
            HrLoiVao(Icons.Filled.Badge, "Danh bạ & Tìm kiếm hồ sơ nhân sự", "${HrTongQuanChu.num(t.end)} hồ sơ") { go("list", "", "") }
            HrLoiVao(Icons.Filled.AccountTree, "Sơ đồ tổ chức cây phòng ban", "${d.departments.size} đơn vị") { go("org", "", "") }
            HrLoiVao(Icons.Filled.Verified, "Duyệt thay đổi hồ sơ", if (decidable == 0) "Không tồn đọng" else "$decidable chờ duyệt") { go("approvals", "", "") }
            if (Auth.canView("recruit")) HrLoiVao(Icons.Filled.PersonAdd, "Phễu Tuyển dụng & Lịch phỏng vấn", null) { go("recruit", "", "") }
        }
        if (d.series.isNotEmpty()) Panel {
            Row { T("Quân số theo tháng", 15.sp, FontWeight.Bold, modifier = Modifier.weight(1f)); Hint("Cuối mỗi tháng") }
            val pts = d.series.map { HrTongQuanChu.thang(it.month) to (it.headcount ?: 0).toDouble() }
            if (pts.size > 1) LineChart(pts, C.good, 120.dp)
            T("Vào / nghỉ theo tháng", 13.sp, FontWeight.SemiBold)
            val maxFlow = d.series.maxOf { maxOf(it.joined ?: 0, it.left ?: 0) }.coerceAtLeast(1).toFloat()
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.Bottom) {
                d.series.forEach { m ->
                    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                        Row(Modifier.height(44.dp), horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.Bottom) {
                            Box(Modifier.width(6.dp).height((44f * (m.joined ?: 0) / maxFlow).coerceAtLeast(2f).dp).background(C.good))
                            Box(Modifier.width(6.dp).height((44f * (m.left ?: 0) / maxFlow).coerceAtLeast(2f).dp).background(C.bad))
                        }
                        T(HrTongQuanChu.thang(m.month), 9.sp, color = C.inkSoft, maxLines = 1)
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.size(7.dp).clip(CircleShape).background(C.good)); Spacer(Modifier.width(4.dp)); T("Vào", 11.sp, color = C.inkSoft) }
                Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.size(7.dp).clip(CircleShape).background(C.bad)); Spacer(Modifier.width(4.dp)); T("Nghỉ", 11.sp, color = C.inkSoft) }
            }
        }
        HrLuotPanel("Nhân sự mới gia nhập", d.joined, false, allIn, { allIn = !allIn }, Modifier.bringIntoViewRequester(toiVao)) { nav.push(Screen.HrPerson(it)) }
        HrLuotPanel("Nhân sự nghỉ việc trong kỳ", d.left, true, allOut, { allOut = !allOut }, Modifier.bringIntoViewRequester(toiNghi)) { nav.push(Screen.HrPerson(it)) }
        T(HrTongQuanChu.CACH_TINH, 11.sp, color = C.inkSoft)
    }
}

private fun mucMau(m: Int): Color = when (m) { 0, 1 -> C.good; 2 -> C.warn; else -> C.bad }

@Composable private fun HrLoiVao(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, badge: String?, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable(onClick = onClick).padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        IconBox(icon, C.brand); Spacer(Modifier.width(10.dp))
        T(title, 13.sp, FontWeight.SemiBold, modifier = Modifier.weight(1f))
        badge?.let { Hint(it) }
        Icon(Icons.Filled.ChevronRight, null, tint = C.inkSoft)
    }
}

@Composable private fun HrLuotPanel(title: String, rows: List<HrLuot>, roi: Boolean, all: Boolean, toggle: () -> Unit, modifier: Modifier = Modifier, open: (String) -> Unit) {
    // Luôn hiện (cả khi trống) để ô Tuyển mới / Nghỉ việc có chỗ cuộn tới.
    Box(modifier) { Panel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            T("$title · ${rows.size}", 15.sp, FontWeight.Bold, modifier = Modifier.weight(1f))
            if (rows.size > HrTongQuanChu.HIEN_TOI_DA) T(if (all) "Thu gọn" else "Xem tất cả", 13.sp, FontWeight.SemiBold, C.brand, modifier = Modifier.clickable(onClick = toggle))
        }
        if (rows.isEmpty()) T(if (roi) "Không ai nghỉ trong kỳ." else "Chưa có người mới trong kỳ.", 13.sp, color = C.inkSoft)
        (if (all) rows else rows.take(HrTongQuanChu.HIEN_TOI_DA)).forEach { f ->
            Row(Modifier.fillMaxWidth().clickable { open(f.employeeId) }.padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Avatar(f.name ?: "?", 34.dp, if (roi) C.bad else C.good); Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    T(f.name?.takeIf { it.isNotBlank() } ?: "Chưa có tên", 13.sp, FontWeight.SemiBold, maxLines = 1)
                    T(HrTongQuanChu.noi(f, roi), 11.sp, color = C.inkSoft, maxLines = 1)
                    if (roi && !f.reason.isNullOrEmpty()) T("Lý do: ${f.reason}", 11.sp, color = C.bad, maxLines = 1)
                }
                T(Fmt.day(f.day), 11.sp, color = C.inkSoft)
                Icon(Icons.Filled.ChevronRight, null, Modifier.size(16.dp), tint = C.inkSoft)
            }
        }
    } }
}
