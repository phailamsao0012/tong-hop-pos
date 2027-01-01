package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope

// Android 1.0 bước A3: tab Tổng quan như Home.swift / OverviewParts.swift / Departments.swift của iPhone 1.0.
// Một pill lọc chung (kỳ, POS, nhóm đơn, team) và 3 phần: Bốn bộ phận, Số liệu & KH, Theo POS.
// Mọi số lấy từ API web; chọn POS nào chỉ tính dữ liệu POS đó và nhân sự POS đó (anh Vũ).

private fun productName(p: String) = when (p) { "gentadox" -> "Gentadox"; "skgk" -> "SK + GK"; else -> "Tất cả" }

/** Hậu tố bộ phận Marketing ở cuối tên như máy chủ: "… MKT" hoặc "… MKT _n". */
private fun mktSuffix(name: String): Boolean {
    val w = name.lowercase().split(Regex("\\s+")).filter { it.isNotEmpty() }
    val last = w.lastOrNull() ?: return false
    return last == "mkt" || (last == "_n" && w.size >= 2 && w[w.size - 2] == "mkt")
}

/** KPI tháng của một bộ phận: cộng KPI các team (Mọi POS) hoặc KPI từng người làm ở POS đang chọn; mốc tới hôm nay như lib/kpi/kpi-pace.ts. */
internal class DeptKpi(val goal: Double, val pace: Double, val multiPos: Int = 0)

internal fun kpiSum(rows: List<J>, day: Int, dim: Int): Pair<Double, Double> {
    var goal = 0.0; var pace = 0.0
    rows.forEach { t ->
        val days = t["workingDays"].d.takeIf { it > 0 } ?: dim.toDouble()
        goal += t["revenue"].d; pace += t["revenue"].d / days * minOf(day.toDouble(), days)
    }
    return goal to pace
}

internal class KpiSource(val targets: List<J>, val teams: List<HrTeamItem>, val sale: List<J>?, val cskh: List<J>?, val all: List<J>?, val error: String?)

internal fun deptKpi(src: KpiSource, dept: String, pos: String, day: Int, dim: Int): DeptKpi? {
    if (pos.isEmpty()) {
        val ids = src.teams.filter { it.dept == dept }.mapNotNull { it.id }.toSet()
        val mine = src.targets.filter { it["scope"].s == "team" && it["refId"].s in ids && it["revenue"].d > 0 }
        if (mine.isEmpty()) return null
        val (g, p) = kpiSum(mine, day, dim); return DeptKpi(g, p)
    }
    val staff = when (dept) { "sale" -> src.sale; "cskh" -> src.cskh; else -> src.all?.filter { mktSuffix(it["name"].s) } } ?: return null
    val inPos = staff.filter { pos in it["posIds"].strings }
    val ids = inPos.map { it["id"].s }.toSet()
    val mine = src.targets.filter { it["scope"].s == "employee" && it["refId"].s in ids && it["revenue"].d > 0 }
    if (mine.isEmpty()) return null
    val withGoal = mine.map { it["refId"].s }.toSet()
    val multi = inPos.count { it["id"].s in withGoal && it["posIds"].size > 1 }
    val (g, p) = kpiSum(mine, day, dim); return DeptKpi(g, p, multi)
}

private class DeptData(val sections: J, val mkt: J?)

@Composable fun OverviewTab() {
    val nav = LocalNav.current
    LaunchedEffect(Unit) { HideMoney.load() }
    var seg by rememberSaveable { mutableStateOf("departments") }
    val period = AppPos.period; val pos = AppPos.pos; val product = AppPos.product
    var filterOpen by remember { mutableStateOf(false) }
    val scroll = rememberScrollState()
    val anchors = remember { mutableMapOf<String, Int>() }
    TourScroll(scroll, anchors)
    // 29/12: chép theo iPhone bản 32: thanh "Chi tiết" nằm giữa trang nên đổi phần không cuộn về đầu.
    if (BuildConfig.DEBUG && DebugTour.tour == "giaodien") LaunchedEffect(DebugTour.tick) {
        val t = DebugTour.target
        when {
            t.startsWith("seg:") -> seg = t.removePrefix("seg:")
            t == "loc-mo" -> filterOpen = true
            t == "loc-dong" -> filterOpen = false
            t.startsWith("pos:") -> AppPos.pos = t.removePrefix("pos:")
        }
    }
    val (a, b) = period.range
    val ids = AppPos.ids
    val canMkt = Auth.canView("mkt-roas")
    // Bốn bộ phận: /api/reports/sections (và số Marketing cùng nguồn trang Marketing).
    val dept = load("bo-phan", period.key, pos, product) {
        coroutineScope {
            val m = async { if (canMkt) runCatching { Api.mktAnalytics(a, b, ids) }.getOrNull() else null }
            DeptData(Api.sections(a, b, ids, product), m.await())
        }
    }
    // Số liệu & KH, Theo POS: chỉ tải khi mở một trong hai phần (rồi giữ).
    var wantCenter by remember { mutableStateOf(false) }
    if (seg != "departments") wantCenter = true
    val applied = HrUnit.applies(TeamState.unit, "all")
    val center = load("trung-tam", wantCenter, period.key, pos, product, applied?.id) {
        if (!wantCenter) return@load null
        val today = VNDate.today().toString()
        coroutineScope {
            val o = async { Api.overview(a, b, ids, product = product, hrTeam = applied?.id) }
            val tr = async { runCatching { Api.overview(VNDate.add(-29).toString(), today, ids, compare = "none", product = product, hrTeam = applied?.id) }.getOrNull() }
            val sh = async { runCatching { Api.shift(today, "auto", ids) }.getOrNull() }
            val pl = async { runCatching { Api.pipeline(a, b, "confirmed", ids, "all", product) }.getOrNull() }
            val tg = async { runCatching { Api.targets(b.take(7)) }.getOrNull() }
            val rp = async { runCatching { Api.repurchase(a, b, "", ids, "all", product) }.getOrNull() }
            val bt = async { runCatching { Api.batches(a, b, ids) }.getOrNull() }
            val cu = async { runCatching { Api.customers("", "spend", "", 1, 1) }.getOrNull() }
            HomeData(o.await(), null, null, tr.await(), sh.await(), pl.await(), tg.await(), rp.await(), bt.await(), cu.await())
        }
    }
    val refreshing = if (seg == "departments") dept.loading && dept.data != null else center.loading && center.data != null
    // Kéo xuống tải lại: tải lại cả thẻ xanh (số Pancake, đường trong ngày) và Cần chú ý.
    var lamMoi by remember { mutableIntStateOf(0) }
    // 29/12: chép theo iPhone bản 32 (Home.swift): đầu trang chào + ảnh đại diện + "Tìm" + chuông; thẻ xanh Doanh thu công ty,
    // thanh kỳ, bộ lọc, ô hay dùng, 4 bộ phận, Cần chú ý, rồi "Chi tiết" với ba phần cũ. Con mắt nằm trên thẻ xanh.
    TabPage(refreshing = refreshing, onRefresh = { dept.reload(); center.reload(); lamMoi++ }, scrollState = scroll, header = { DauTongQuan() }) {
        if (!Auth.canView("overview")) {
            Card18 { T("Chưa được cấp quyền", 16.sp, FontWeight.Bold); T("Tài khoản này chưa được xem Tổng quan POS. Các phần khác xem ở Hôm nay và Phòng ban.", 13.sp, color = C.inkSoft) }
            return@TabPage
        }
        if (TeamState.unit != null) WarnLine("Bảng bộ phận chưa lọc theo team")
        TheDoanhThuCongTy(period, pos, dept.data?.sections, lamMoi)
        ThanhKy { filterOpen = true }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Box(Modifier.weight(1f)) { ScopeFilterPill(pos, product) { filterOpen = true } }
            CapNhatLuc(dept.data?.sections?.get("syncedAt")?.sn, dept.loading)
        }
        LuoiChucNang(period, pos)
        // 31/12/2026: Leader, Mentor chỉ thấy bộ phận của mình và Vận đơn: tên khối nói đúng phần đang hiện.
        val me = Auth.info
        TenMuc(TongQuanPhamVi.tieuDe(me))
        if (dept.error != null && dept.data == null) ErrorLine(dept.error)
        BonTheBoPhan(dept.data, product, dept.error != null && dept.data == null)
        CanChuY(lamMoi)
        TenMuc("Chi tiết")
        ThanhChon(seg, listOf("departments" to TongQuanPhamVi.nhanDoan(me), "metrics" to "Số liệu & KH", "pos" to "Theo POS")) { seg = it }
        when (seg) {
            "departments" -> {
                DeptProgressCard(dept.data, period, pos)
                DeptBoards(dept.data, period, pos, product, dept.error != null, anchors)
                dept.data?.let { DeptFootnote(it.sections, me) }
            }
            "metrics" -> MetricsSegment(center, period, pos, product, anchors)
            else -> PosSegment(center, period, product)
        }
    }
    if (filterOpen) ScopeSheet { filterOpen = false }
}

// ---------- Pill lọc và bảng chọn ----------

/** Viên bộ lọc (ScopeFilterPill của iPhone, ẩn kỳ vì đã có thanh kỳ): "Mọi POS · Tất cả", thêm team nếu có; mở bảng Bộ lọc. */
@Composable private fun ScopeFilterPill(pos: String, product: String, open: () -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clip(shape).background(P.card).border(1.dp, C.line, shape).clickable(role = Role.Button) { open() }.padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Icon(Icons.Filled.Tune, null, Modifier.size(18.dp), tint = P.accent); Spacer(Modifier.width(8.dp))
        val parts = listOf(if (pos.isEmpty()) "Mọi POS" else Pos.short(pos), productName(product)) + listOfNotNull(TeamState.unit?.shortName?.let { "team $it" })
        T(parts.joinToString(" · "), 16.sp, FontWeight.SemiBold, P.ink, 1, Modifier.weight(1f))
        Icon(Icons.Filled.KeyboardArrowDown, null, Modifier.size(20.dp), tint = P.muted)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun ScopeSheet(dismiss: () -> Unit) {
    SafeSheet(dismiss, containerColor = C.cream) {
        Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 30.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            T("Bộ lọc", 20.sp, FontWeight.Bold)
            Cell {
                T("Đang xem", 12.sp, color = C.inkSoft)
                T(listOf(AppPos.period.label, if (AppPos.pos.isEmpty()) "Mọi POS" else Pos.name(AppPos.pos), productName(AppPos.product)).joinToString(" · "), 14.sp, FontWeight.SemiBold)
            }
            T("Kỳ", 13.sp, FontWeight.Bold, C.inkSoft)
            ChipRow { Period.presets.forEach { p -> Chip(p.title, AppPos.period == p) { AppPos.period = p } } }
            T("POS", 13.sp, FontWeight.Bold, C.inkSoft)
            PosChipRow(AppPos.pos.ifEmpty { null }, label = null, allLabel = "Mọi POS") { AppPos.pos = it ?: "" }
            T("Nhóm đơn", 13.sp, FontWeight.Bold, C.inkSoft)
            ChipRow { listOf("all", "gentadox", "skgk").forEach { p -> Chip(productName(p), AppPos.product == p) { AppPos.product = p } } }
            HrTeamChip()
            PrimaryButton("Xong") { dismiss() }
        }
    }
}

// ---------- Bốn bộ phận ----------

@Composable private fun DeptProgressCard(data: DeptData?, period: Period, pos: String) {
    val today = VNDate.today()
    val ym = today.toString().take(7)
    val day = today.dayOfMonth; val dim = today.lengthOfMonth()
    val monthView = period == Period.Month
    val me = Auth.info
    val chi = TongQuanPhamVi.boPhan(me)
    val src = load("kpi", ym, pos.isEmpty()) {
        coroutineScope {
            val t = async { runCatching { Api.targets(ym) } }
            val l = async { runCatching { Api.hrTeams() } }
            val need = pos.isNotEmpty()
            val s = async { if (need) runCatching { Api.employees("sale") } else null }
            val c = async { if (need) runCatching { Api.employees("cskh") } else null }
            val e = async { if (need) runCatching { Api.employees() } else null }
            val parts = listOf(t.await(), l.await(), s.await(), c.await(), e.await())
            val err = parts.firstNotNullOfOrNull { it?.exceptionOrNull() }?.let { loadErrorText(it) }
            KpiSource(t.await().getOrNull()?.get("items")?.list ?: emptyList(), l.await().getOrNull() ?: emptyList(),
                s.await()?.getOrNull()?.list, c.await()?.getOrNull()?.list, e.await()?.getOrNull()?.list, err)
        }
    }.data
    // 29/12: chép theo iPhone bản 32: kỳ khác Tháng này thì chỉ một dòng gọn (KPI tháng nếu có), không ba hàng trống.
    if (!monthView) {
        val parts = listOf("Sale" to "sale", "CSKH" to "cskh", "MKT" to "mkt").filter { it.second in chi }.mapNotNull { (n, k) -> src?.let { deptKpi(it, k, pos, day, dim) }?.let { "$n ${HideMoney.money(it.goal)}" } }
        val text = if (parts.isEmpty()) "Tiến độ tháng · Chọn kỳ Tháng này để so với KPI tháng" else "KPI tháng (${parts.joinToString(" · ")}) · Chọn Tháng này để so tiến độ"
        Row(Modifier.fillMaxWidth().heightIn(min = 38.dp).clip(RoundedCornerShape(14.dp)).background(P.card).border(1.dp, C.line, RoundedCornerShape(14.dp)).padding(horizontal = 12.dp, vertical = 9.dp),
            verticalAlignment = Alignment.Top) {
            Icon(Icons.Filled.TrackChanges, null, Modifier.padding(top = 1.dp).size(14.dp), tint = P.accent); Spacer(Modifier.width(8.dp))
            T(text, 12.sp, FontWeight.SemiBold, P.ink)
        }
        return
    }
    Card18 {
        CardTitle(TongQuanPhamVi.tienDo(me))
        val s = data?.sections
        if (s == null) { repeat(3) { Skeleton(44.dp, border = false) }; return@Card18 }
        val m = data.mkt?.get("current")
        val rows = listOf(
            Triple("sale", "Sale · ${Fmt.int(s["sale"]["orders"].d)} đơn chốt", s["sale"]["net"].d),
            Triple("cskh", "CSKH · ${Fmt.int(s["cskh"]["orders"].d)} đơn chốt", s["cskh"]["net"].d),
            Triple("mkt", "Marketing · ${Fmt.int(m?.get("closed")?.dn ?: s["mkt"]["orders"].d)} đơn XN", m?.get("net")?.dn ?: s["mkt"]["net"].d),
        ).filter { it.first in chi }
        var multi = 0
        rows.forEach { (key, label, net) ->
            val k = src?.let { deptKpi(it, key, pos, day, dim) }
            if (k != null) multi += k.multiPos
            val tint = when (key) { "sale" -> DeptColor.sale; "cskh" -> DeptColor.cskh; else -> DeptColor.mkt }
            Cell(padding = 10.dp) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(8.dp).clip(CircleShape).background(tint)); Spacer(Modifier.width(6.dp))
                    T(label, 14.sp, FontWeight.Bold, maxLines = 1, modifier = Modifier.weight(1f))
                    val done = if (monthView) HideMoney.money(net) else "—"
                    T(when { k == null -> "$done / —"; !monthView -> "— / ${HideMoney.money(k.goal)}"; else -> "$done / ${HideMoney.money(k.goal)} (${Fmt.pct0(net / k.goal * 100)})" }, 14.sp, FontWeight.Bold, maxLines = 1)
                }
                if (k != null && monthView) Bar(minOf(1.0, net / k.goal), tint, 6.dp)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    T("Mốc tới hôm nay: ${k?.let { HideMoney.money(it.pace) } ?: "—"}", 12.sp, color = C.inkSoft, modifier = Modifier.weight(1f))
                    if (k != null && monthView) {
                        val ok = net >= k.pace
                        Icon(if (ok) Icons.Filled.Check else Icons.Filled.ArrowDropDown, null, Modifier.size(14.dp), tint = if (ok) C.good else C.bad)
                        T(if (ok) "Đúng tiến độ" else "Chậm tiến độ", 12.sp, FontWeight.SemiBold, if (ok) C.good else C.bad)
                    } else if (k == null && src != null) T("Chưa giao KPI", 12.sp, color = C.inkSoft)
                }
            }
        }
        if (pos.isNotEmpty()) T("KPI của ${Pos.short(pos)} = cộng KPI từng người của POS này." + if (multi > 0) " $multi người làm nhiều POS: KPI người chưa chia theo POS nên đang tính đủ." else "", 12.sp, color = C.inkSoft)
        src?.error?.let { T("Chưa tải được KPI team: $it", 12.sp, color = C.warn) }
    }
}

private fun canOpenDept(d: String) = when (d) {
    "sale" -> Auth.canView("sale-overview") || Auth.canView("overview")
    "cskh" -> Auth.canView("cskh-overview") || Auth.canView("overview")
    "mkt" -> Auth.canView("mkt-roas")
    "vandon" -> Auth.canView("van-don") || Auth.canView("pipeline")
    else -> false
}

/** Khung một bảng bộ phận: tên, (i), số lớn trái, ghi chú phải, các ô bên dưới. */
@Composable private fun DeptBoard(title: String, heroMoney: Double?, heroNote: String, definition: String?, caption: String? = null, compactHero: Boolean = false, onClick: (() -> Unit)?, tiles: @Composable ColumnScope.() -> Unit) {
    var info by remember { mutableStateOf(false) }
    Card18(onClick = onClick) {
        Row(verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f)) {
                T(title, 17.sp, FontWeight.SemiBold)
                if (caption != null) T(caption, 12.sp, color = C.inkSoft)
            }
            if (compactHero && heroMoney != null) { T(HideMoney.money(heroMoney), 18.sp, FontWeight.Bold, maxLines = 1); Spacer(Modifier.width(8.dp)) }
            if (definition != null) CornerSquare(Icons.Outlined.Info) { info = true }
        }
        if (!compactHero) Row(verticalAlignment = Alignment.Bottom) {
            Rolling(heroMoney?.let { HideMoney.money(it) } ?: "—", 30.sp)
            Spacer(Modifier.weight(1f).widthIn(min = 6.dp))
            T(heroNote, 12.sp, FontWeight.SemiBold, C.ink, 2, align = TextAlign.End)
        }
        tiles()
    }
    if (info && definition != null) InfoSheet(title, definition) { info = false }
}

/** Ô gọn trong bảng: nhãn nhỏ, số, dòng phụ. */
@Composable private fun BoardCell(label: String, value: String?, note: String? = null, modifier: Modifier = Modifier, extra: (@Composable () -> Unit)? = null) {
    Column(modifier.clip(RoundedCornerShape(12.dp)).background(C.cell).padding(10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
        T(label, 12.sp, color = C.inkSoft, maxLines = 1)
        if (value != null) T(value, 15.sp, FontWeight.Bold, maxLines = 1)
        extra?.invoke()
        if (note != null) T(note, 11.sp, color = C.inkSoft, maxLines = 2)
    }
}

/** Viên tỷ lệ: Sale chốt dưới 40% đỏ; hoàn ≥7% đỏ, ≥5% vàng, dưới 5% xanh. */
@Composable fun RateChip(rate: Double?, kind: String) {
    val level = if (kind == "close") Nguong.mucChot(rate) else Nguong.mucHoan(rate)
    val ink = when (level) { 2 -> C.bad; 1 -> C.warn; 0 -> C.good; else -> C.inkSoft }
    val fill = when (level) { 2 -> C.badSoft; 1 -> C.warnSoft; 0 -> C.good.copy(alpha = .14f); else -> C.cell }
    Box(Modifier.clip(CircleShape).background(fill).padding(horizontal = 8.dp, vertical = 3.dp)) { T(Fmt.pct(rate), 13.sp, FontWeight.Bold, ink, 1) }
}

fun vanDonDefinitionText(sent: Boolean) = if (sent)
    "Vận đơn tính riêng, không cộng vào tổng công ty. Đơn chuyển đi = đơn giao cho đơn vị vận chuyển trong kỳ, theo ngày gửi hàng lần đầu (đã gửi, đã nhận, đã thu tiền, hoàn): đơn vào Chờ xác nhận từ kỳ trước mà trong kỳ mới gửi thì tính vào kỳ này. Doanh số chuyển đi = tiền các đơn đó, sau giảm giá, không cộng phí ship, không cộng vào tổng công ty. Đã nhận, hoàn (đang hoàn, hoàn một phần, đã hoàn), giá trị hoàn, tỷ lệ hoàn theo số đơn và theo giá trị tính trên các đơn chuyển đi đó; kỳ ngắn thì tỷ lệ hoàn còn thấp vì đơn mới gửi chưa kịp hoàn. Đơn vào Chờ xác nhận, đã xác nhận, không xác nhận được vẫn theo ngày vào Chờ xác nhận lần đầu."
else "Vận đơn tính riêng, không cộng vào tổng công ty. Đơn vào Chờ xác nhận trong kỳ (Sale, CSKH đưa sang, theo ngày vào Chờ xác nhận lần đầu), xét trạng thái hiện tại. Đơn chuyển đi = đã giao cho đơn vị vận chuyển (đã gửi, đã nhận, đã thu tiền, hoàn); doanh số chuyển đi = tiền các đơn đó, sau giảm giá, không cộng phí ship, không cộng vào tổng công ty. Hoàn = đang hoàn, hoàn một phần, đã hoàn; giá trị hoàn = tiền các đơn hoàn. Tỷ lệ hoàn theo số đơn và theo giá trị."

@Composable private fun DeptBoards(data: DeptData?, period: Period, pos: String, product: String, failed: Boolean, anchors: MutableMap<String, Int>) {
    val nav = LocalNav.current
    val s = data?.sections
    val chi = TongQuanPhamVi.boPhan(Auth.info)
    if (s == null) { if (!failed) repeat(chi.size) { Skeleton(150.dp) }; return }
    val defs = s["definitions"]
    val selectTab = LocalSelectTab.current
    fun open(d: String): (() -> Unit)? = if (canOpenDept(d)) ({ selectTab(when (d) { "sale" -> MainTab.Sale; "cskh" -> MainTab.Cskh; "mkt" -> MainTab.Mkt; else -> MainTab.Ops }) }) else null
    val gap = Arrangement.spacedBy(8.dp)
    // Sale
    val sale = s["sale"]
    if ("sale" in chi) DeptBoard("Doanh thu · Sale", sale["net"].d, "", defs["Sale"].sn, onClick = open("sale")) {
        Row(horizontalArrangement = gap) {
            BoardCell("Đơn chốt", "${Fmt.int(sale["orders"].d)} đơn", "chờ XN + đã XN", Modifier.weight(1f))
            BoardCell("Tỷ lệ chốt", null, "${Fmt.int(sale["closedNow"].d)} ÷ ${Fmt.int(sale["created"].d)}", Modifier.weight(1f)) { RateChip(sale["rate"].dn, "close") }
            BoardCell("AOV", if (sale["orders"].d > 0) HideMoney.money(sale["net"].d / sale["orders"].d) else "—", "doanh thu ÷ đơn chốt", Modifier.weight(1f))
        }
    }
    // CSKH
    val c = s["cskh"]
    if ("cskh" in chi) DeptBoard("CSKH", c["net"].d, "${Fmt.int(c["orders"].d)} đơn chốt · AOV ${c["aov"].dn?.let { HideMoney.money(it) } ?: "—"}", defs["CSKH"].sn, onClick = open("cskh")) {
        Row(horizontalArrangement = gap) {
            BoardCell("Tự upsell", "${Fmt.int(c["self"]["orders"].d)} đơn · ${HideMoney.money(c["self"]["net"].d)}", modifier = Modifier.weight(1f))
            BoardCell("Từ MKT", "${Fmt.int(c["fromMkt"]["orders"].d)} đơn · ${HideMoney.money(c["fromMkt"]["net"].d)}", modifier = Modifier.weight(1f))
        }
    }
    // Marketing
    val posLimited = pos.isNotEmpty() || (!Auth.isOwner && (Auth.me?.get("posIds")?.strings ?: emptyList()).isNotEmpty())
    val a = data.mkt?.get("current")
    if ("mkt" in chi) Box(Modifier.anchor(anchors, "bo-phan-2")) {
        if (a != null && !a.isNull) {
            DeptBoard("Marketing", a["net"].d, "${Fmt.int(a["closed"].d)} đơn đã xác nhận", defs["MKT"].sn, onClick = open("mkt")) {
                val r = !posLimited
                val split = "chi phí không chia POS"
                Row(horizontalArrangement = gap) {
                    BoardCell("ROAS", if (r) a["roas"].dn?.let { Fmt.dec2(it) } ?: "—" else "—", if (r) null else split, Modifier.weight(1f))
                    BoardCell("Chi phí QC", if (a["cost"].d > 0) HideMoney.money(a["cost"].d) else "—", if (a["cost"].d > 0) (if (r) null else "của mọi POS") else "chưa có số liệu", Modifier.weight(1f))
                }
                Row(horizontalArrangement = gap) {
                    BoardCell("Chi phí / số", if (r) a["costPerLead"].dn?.let { HideMoney.money(it) } ?: "—" else "—", if (r) null else split, Modifier.weight(1f))
                    BoardCell("Chi phí / đơn chốt", if (r) a["costPerClosed"].dn?.let { HideMoney.money(it) } ?: "—" else "—", if (r) null else split, Modifier.weight(1f))
                }
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(C.cell).padding(10.dp)) {
                    T("Số về MKT:", 12.sp, color = C.inkSoft, modifier = Modifier.weight(1f))
                    T("${Fmt.int(a["phones"].d)} số · ${Fmt.int(a["orders"].d)} đơn lên", 12.sp, FontWeight.SemiBold)
                }
                if (product != "all") T("MKT chưa lọc được theo nhóm đơn: số của mọi sản phẩm.", 12.sp, color = C.inkSoft)
            }
        } else {
            val m = s["mkt"]
            DeptBoard("Marketing", m["net"].d, "${Fmt.int(m["orders"].d)} đơn đã xác nhận", defs["MKT"].sn, onClick = open("mkt")) {
                Row(horizontalArrangement = gap) {
                    BoardCell("Đơn lên", Fmt.int(m["created"].d), "đơn MKT tạo trong kỳ", Modifier.weight(1f))
                    BoardCell("Tỷ lệ chốt", Fmt.pct(m["rate"].dn), "${Fmt.int(m["closedNow"].d)} ÷ ${Fmt.int(m["created"].d)} đơn lên", Modifier.weight(1f))
                }
                Row(horizontalArrangement = gap) {
                    BoardCell("Chi phí QC", m["cost"].dn?.let { HideMoney.money(it) } ?: "—", if (m["cost"].isNull) "chưa có số liệu" else if (posLimited) "mọi POS, mọi nhóm đơn" else "mọi nhóm đơn", Modifier.weight(1f))
                    BoardCell("AOV", m["aov"].dn?.let { HideMoney.money(it) } ?: "—", "doanh thu ÷ đơn XN", Modifier.weight(1f))
                }
            }
        }
    }
    // Vận đơn: đơn chuyển đi, doanh số chuyển đi (không phải doanh thu, không cộng vào tổng công ty).
    val sh = s["shipping"]
    val sent = s["sentBasis"].s == "sent"
    val days = s["period"].let { p -> runCatching { java.time.temporal.ChronoUnit.DAYS.between(java.time.LocalDate.parse(p["start"].s), java.time.LocalDate.parse(p["end"].s)).toInt() + 1 }.getOrNull() } ?: 99
    DeptBoard("Vận đơn", sh["total"]["net"].d, "", vanDonDefinitionText(sent), "Tính riêng, không cộng vào tổng công ty" + if (sent) " · theo ngày gửi hàng" else "", compactHero = true, onClick = open("vandon")) {
        val rows = buildList {
            add("Sale" to sh["sale"]); add("CSKH" to sh["cskh"])
            if (sh["other"]["orders"].d > 0) add("Khác" to sh["other"])
            add("Tổng" to sh["total"])
        }
        ShipTable(rows)
        if (sent && days <= 14) T("Kỳ ngắn: đơn mới gửi chưa kịp hoàn nên tỷ lệ hoàn còn thấp.", 12.sp, color = C.inkSoft)
        val shown = s["productSegment"].sn ?: product
        if (shown != "all") T("Số của nhóm ${productName(shown)}. Trang Vận đơn chưa lọc được theo nhóm đơn: mở ra là số của mọi sản phẩm.", 12.sp, color = C.warn)
    }
}

/** Bảng đơn chuyển đi / hoàn theo bộ phận người lên đơn: cột đầu cố định, phần số cuộn ngang trong bảng. */
@Composable private fun ShipTable(rows: List<Pair<String, J>>) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row {
            Column(Modifier.width(72.dp)) {
                Box(Modifier.height(32.dp), contentAlignment = Alignment.CenterStart) { T("Bộ phận", 11.sp, FontWeight.Bold, C.inkSoft) }
                rows.forEach { (label, _) -> Box(Modifier.height(48.dp), contentAlignment = Alignment.CenterStart) { T(label, 13.sp, if (label == "Tổng") FontWeight.Bold else FontWeight.SemiBold) } }
            }
            Row(Modifier.weight(1f).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                listOf("Chuyển đi", "Hoàn", "% hoàn đơn · giá trị").forEachIndexed { col, head ->
                    Column(horizontalAlignment = Alignment.End) {
                        Box(Modifier.height(32.dp), contentAlignment = Alignment.CenterEnd) { T(head, 11.sp, FontWeight.Bold, C.inkSoft, 1) }
                        rows.forEach { (label, r) ->
                            val bold = if (label == "Tổng") FontWeight.Bold else FontWeight.SemiBold
                            Box(Modifier.height(48.dp), contentAlignment = Alignment.CenterEnd) {
                                when (col) {
                                    0 -> Column(horizontalAlignment = Alignment.End) { T(Fmt.int(r["orders"].d), 13.sp, bold); T(HideMoney.money(r["net"].d), 11.sp, color = C.inkSoft) }
                                    1 -> Column(horizontalAlignment = Alignment.End) { T(Fmt.int(r["returned"].d), 13.sp, bold); T(HideMoney.money(r["returnedNet"].d), 11.sp, color = C.inkSoft) }
                                    else -> Row(verticalAlignment = Alignment.CenterVertically) { RateChip(r["rateOrders"].dn, "refund"); T(" · ", 12.sp, color = C.inkSoft); RateChip(r["rateNet"].dn, "refund") }
                                }
                            }
                        }
                    }
                }
            }
        }
        T("Số lớn: số đơn · số nhỏ: doanh số chuyển đi, giá trị hoàn", 11.sp, color = C.inkSoft, maxLines = 1)
    }
}

@Composable private fun DeptFootnote(s: J, me: MeInfo?) {
    val chi = TongQuanPhamVi.boPhan(me)
    val tieuDe = TongQuanPhamVi.tieuDe(me)
    var info by remember { mutableStateOf(false) }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            T("Cách tính $tieuDe", 15.sp, FontWeight.Bold)
            T("Chạm vào bộ phận để xem chi tiết" + (s["syncedAt"].sn?.let { " · số Pancake đồng bộ ${Fmt.time(it).take(5)}" } ?: ""), 12.sp, color = C.inkSoft)
        }
        CornerSquare(Icons.Outlined.Info) { info = true }
    }
    if (info) {
        val defs = s["definitions"]
        val body = listOf("sale" to defs["Sale"].sn, "cskh" to defs["CSKH"].sn, "mkt" to defs["MKT"].sn, "vandon" to vanDonDefinitionText(s["sentBasis"].s == "sent"))
            .filter { it.first in chi }.map { (k, d) -> TongQuanPhamVi.ten(k) to d }
            .mapNotNull { (t, d) -> d?.let { "$t\n$it" } }.joinToString("\n\n")
        InfoSheet("Cách tính $tieuDe", body) { info = false }
    }
}

// ---------- Số liệu & KH ----------

private fun filterSuffix(pos: String, product: String) = buildString {
    if (pos.isNotEmpty()) append(" · " + Pos.short(pos))
    if (product != "all") append(" · " + productName(product))
    TeamState.unit?.let { append(" · team ${it.shortName}") }
}

@Composable private fun MetricsSegment(center: Loader<HomeData?>, period: Period, pos: String, product: String, anchors: MutableMap<String, Int>) {
    val nav = LocalNav.current
    val data = center.data
    val (a, b) = period.range
    val ids = AppPos.ids
    fun q(group: String, basis: String, title: String) = Screen.Orders(OrderQuery(a, b, ids, group, basis = basis, title = title, product = product))
    HrTeamNotice(TeamState.unit != null, "Tất cả")
    if (center.error != null && data == null) ErrorLine(center.error)
    val t = data?.today?.get("current")?.get("total")
    if (t == null || data == null) { if (center.error == null) { Skeleton(220.dp); Skeleton(120.dp) }; return }
    val p = data.today["compare"]["total"]
    // Hero "DOANH THU ĐƠN CHỐT": số lớn, biểu đồ trong kỳ, lưới 2×2, ô Chốt nóng.
    Card18 {
        Column(Modifier.clickable { nav.push(q("closed", "confirmed", "Đơn chốt")) }, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.Top) {
                T("DOANH THU ĐƠN CHỐT", 12.sp, FontWeight.Bold, C.inkSoft, modifier = Modifier.weight(1f))
                if (!HideMoney.on) Fmt.delta(t["closedNet"].d, p["closedNet"].dn)?.let { TrendPill(it) }
            }
            Rolling(HideMoney.money(t["closedNet"].d), 32.sp)
            val s = data.today["current"]["series"].list
            if (s.isNotEmpty()) LineChart(byDay(s, "closedNet").map { Fmt.day(it.first).take(5) to it.second }, C.brand, 130.dp)
        }
        val dl = t["groups"]["delivered"]
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            BoardCell("Đơn tạo mới (khách)", "${Fmt.int(t["orders"].d)} đơn", "${Fmt.int(t["customers"].d)} khách", Modifier.weight(1f).clickable { nav.push(q("", "created", "Đơn tạo mới")) })
            BoardCell("Đơn chốt (Tỷ lệ chốt)", "${Fmt.int(t["closedOrders"].d)} đơn", "Tỷ lệ chốt ${Fmt.pct(t.rate)} · ${t.rateFrac}", Modifier.weight(1f).clickable { nav.push(q("closed", "confirmed", "Đơn chốt")) })
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            BoardCell("Giá trị TB đơn (AOV)", HideMoney.money(t["averageOrder"].d), "GTTB đơn chốt", Modifier.weight(1f))
            BoardCell("Giao thành công", HideMoney.money(dl["net"].d), "${Fmt.int(dl["orders"].d)} đơn đã giao · theo ngày tạo", Modifier.weight(1f).clickable { nav.push(q("delivered", "created", "Giao thành công")) })
        }
        val shift = data.shift
        val shiftName = mapOf("morning" to "ca sáng", "afternoon" to "ca chiều", "evening" to "ca tối", "day" to "cả ngày")[shift?.get("shift")?.s] ?: "ca hiện tại"
        BoardCell("Chốt nóng $shiftName hôm nay", Fmt.pct(shift?.get("total")?.get("rate")?.dn), shift?.let { "${Fmt.int(it["total"]["closed"].d)} chốt / ${Fmt.int(it["total"]["received"].d)} số nhận" } ?: "—", Modifier.fillMaxWidth().clickable { nav.push(Screen.Page("shift")) })
    }
    if (TeamState.unit != null) T("Chốt nóng chưa lọc theo team.", 12.sp, color = C.inkSoft)
    // Mục tiêu tháng · POS
    Box(Modifier.anchor(anchors, "so-lieu-2")) {
        if (TeamState.unit != null) T("Mục tiêu tháng chưa tính theo team", 13.sp, color = C.inkSoft)
        else {
            val goal = data.targets?.get("items")?.list?.filter { it["scope"].s == "pos" && (pos.isEmpty() || it["refId"].s == pos) }?.sumOf { it["revenue"].d } ?: 0.0
            val day = b.takeLast(2).toIntOrNull() ?: 1
            val dim = VNDate.monthEnd(b).takeLast(2).toIntOrNull() ?: 30
            val net = t["closedNet"].d
            Card18(onClick = { nav.push(Screen.Page("cskh-kpi")) }) {
                Row(verticalAlignment = Alignment.CenterVertically) { T("Mục tiêu tháng · POS", 17.sp, FontWeight.SemiBold, modifier = Modifier.weight(1f)); CornerLink("Xem KPI") { nav.push(Screen.Page("cskh-kpi")) } }
                Cell(padding = 10.dp) {
                    Row { T("Đã đạt / Mục tiêu", 12.sp, color = C.inkSoft, modifier = Modifier.weight(1f)); T(if (goal > 0) "${HideMoney.money(net)} / ${HideMoney.money(goal)} (${Fmt.pct0(net / goal * 100)})" else "${HideMoney.money(net)} / —", 14.sp, FontWeight.Bold, maxLines = 1) }
                    if (goal > 0) { Bar(net / goal, C.brand, 7.dp); T("Mốc cần đạt tới hôm nay: ${HideMoney.money(goal * day / dim)}", 12.sp, color = C.inkSoft) }
                    else T("Chưa đặt mục tiêu (Cấu hình → Mục tiêu tháng)", 12.sp, color = C.inkSoft)
                }
            }
        }
    }
    PancakeRefBlock(a, b, ids)
    if (TeamState.unit != null) T("Số tham chiếu Pancake chưa lọc theo team.", 12.sp, color = C.inkSoft)
    CenterBlocks(period, "all", pos, product, data, skipTop = true)
}

// ---------- Theo POS ----------

@Composable private fun PosSegment(center: Loader<HomeData?>, period: Period, product: String) {
    val nav = LocalNav.current
    val r = center.data?.today
    if (center.error != null && r == null) { ErrorLine(center.error); return }
    if (r == null) { Skeleton(260.dp); return }
    val t = r["current"]["total"]
    val (a, b) = period.range
    Card18 {
        Row(verticalAlignment = Alignment.Top) {
            T("DOANH THU THEO POS", 12.sp, FontWeight.Bold, C.inkSoft, modifier = Modifier.weight(1f))
            if (!HideMoney.on) Fmt.delta(t["closedNet"].d, r["compare"]["total"]["closedNet"].dn)?.let { TrendPill(it) }
        }
        Box(Modifier.fillMaxWidth().clickable { nav.push(Screen.Orders(OrderQuery(a, b, AppPos.ids, "closed", basis = "confirmed", title = "Đơn chốt", product = product))) }) { Rolling(HideMoney.money(t["closedNet"].d), 32.sp) }
        r["current"]["byPos"].list.sortedByDescending { it["closedNet"].d }.forEach { row -> PosSumRow(row) { AppPos.pos = row["posId"].s } }
        T("${period.label}${if (AppPos.pos.isEmpty()) " · mọi POS" else ""}${filterSuffix(AppPos.pos, product)}", 12.sp, color = C.inkSoft)
    }
    val s = r["current"]["series"].list
    if (s.isNotEmpty()) Card18 {
        T("Trong kỳ", 17.sp, FontWeight.SemiBold)
        LineChart(byDay(s, "closedNet").map { Fmt.day(it.first).take(5) to it.second }, C.brand, 150.dp)
    }
    if (TeamState.unit != null) T("Số theo team đang chọn.", 12.sp, color = C.inkSoft)
}

/** Một hàng POS: "POS · 60 chốt / 90 đơn" và tiền bên phải; chạm lọc riêng POS đó. */
@Composable private fun PosSumRow(row: J, pick: () -> Unit) {
    val id = row["posId"].s
    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clip(RoundedCornerShape(12.dp)).background(C.cell).clickable { pick() }.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(8.dp).clip(CircleShape).background(posColor(id))); Spacer(Modifier.width(8.dp))
        T("${Pos.short(id)} · ${Fmt.int(row["closedOrders"].d)} chốt / ${Fmt.int(row["orders"].d)} đơn", 14.sp, FontWeight.SemiBold, maxLines = 1, modifier = Modifier.weight(1f))
        T(HideMoney.money(row["closedNet"].d), 14.sp, FontWeight.Bold, maxLines = 1)
    }
}


// ---------- Bản 23 (iPhone bản 32): đầu trang, thẻ xanh, thanh kỳ, ô hay dùng, bốn thẻ bộ phận, Cần chú ý ----------

/** Đầu Tổng quan (TabHeader kiểu chào của iPhone): ảnh đại diện 44, lời chào, tên; viên "Tìm" và chuông tròn nổi. */
@Composable private fun DauTongQuan() {
    val nav = LocalNav.current
    val name = Auth.me?.get("displayName")?.sn?.takeIf { it.isNotBlank() } ?: "MEGATECH"
    Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 16.dp).padding(top = 10.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Avatar(name, 44.dp, P.brand)
        Column(Modifier.weight(1f).semantics(mergeDescendants = true) { }, verticalArrangement = Arrangement.spacedBy(1.dp)) {
            T(hello().removeSuffix(","), 14.sp, color = P.muted, maxLines = 1)
            T(name, 17.sp, FontWeight.Bold, P.ink, 1, Modifier.semantics { heading() })
        }
        VienTim { nav.push(Screen.Search) }
        NutTron(Icons.Filled.Notifications, "Thông báo", Alerts.count()) { nav.push(Screen.Alerts) }
    }
}

/**
 * Thẻ xanh "Doanh thu công ty" (TheDoanhThuCongTy của iPhone): tổng total.revenue các POS của /api/reports/pancake-ref,
 * không lấy Sale cộng CSKH. So kỳ trước chỉ khi máy chủ báo đã cắt cùng giờ. Hôm nay có đường đơn chốt cộng dồn theo giờ
 * (nét liền hôm nay, nét đứt hôm qua). Chân thẻ: doanh thu Sale và CSKH, bấm mở tab bộ phận.
 */
@Composable private fun TheDoanhThuCongTy(period: Period, pos: String, sections: J?, lamMoi: Int) {
    val nav = LocalNav.current
    val selectTab = LocalSelectTab.current
    val (a, b) = period.range
    val ids = if (pos.isEmpty()) emptyList() else listOf(pos)
    val hom = period == Period.Today
    val key = "${period.key}|$a|$b|$pos"
    // 31/12/2026: Leader, Mentor không có Doanh thu công ty (máy chủ đóng pancake-ref): không gọi, thẻ ẩn hẳn.
    if (ChanQuyen.khongSoCongTy(Auth.info)) return
    val ref = load("dtct", key, lamMoi) { key to DoanhThuCongTy.tinh(Api.pancakeRef(a, b, ids)) }
    // 403: số không mở cho tài khoản này, không phải lỗi mạng: ẩn thẻ, không hiện "Bấm để thử lại".
    if (ref.code == 403 && ref.error != null) return
    // Số của bộ lọc đang chọn; đang tải bộ lọc mới thì để khung chờ, không để số chênh của kỳ cũ dưới nhãn kỳ mới.
    val so = ref.data?.takeIf { it.first == key }?.second
    val loi = so == null && ref.error != null && !ref.loading
    val canShift = Auth.canView("shift")
    val duong = load("dtct-duong", key, hom, canShift, lamMoi) {
        if (!hom || !canShift) return@load null
        coroutineScope {
            val qua = async { runCatching { Api.shift(VNDate.add(-1).toString(), "day", ids) }.getOrNull() }
            val x = runCatching { Api.shift(a, "day", ids) }.getOrNull() ?: return@coroutineScope null
            val hourly = x["hourly"].list
            var nay = DoanhThuCongTy.congDon(hourly)
            // Hôm nay chỉ vẽ tới giờ hiện tại, theo giờ Việt Nam.
            if (x["isToday"].b) nay = nay.take(DoanhThuCongTy.denGio(hourly, java.time.LocalTime.now(Fmt.tz).hour))
            Triple(key, nay, qua.await()?.get("hourly")?.list?.let { DoanhThuCongTy.congDon(it) } ?: emptyList())
        }
    }.data?.takeIf { it.first == key }
    fun oChan(d: String, title: String, icon: androidx.compose.ui.graphics.vector.ImageVector, v: Double?): TheXanhO {
        val text = if (v == null) "…" else if (HideMoney.on) "•••" else Fmt.shortMoney(v)
        return TheXanhO(icon, "$title $text", "Doanh thu $title ${if (v == null) "đang tải" else text}",
            if (canOpenDept(d)) ({ selectTab(if (d == "sale") MainTab.Sale else MainTab.Cskh) }) else null)
    }
    TheXanh(chan = {
        TheXanhChan(listOf(oChan("sale", "Sale", Icons.Filled.PhoneInTalk, sections?.get("sale")?.get("net")?.dn),
            oChan("cskh", "CSKH", Icons.Filled.HeadsetMic, sections?.get("cskh")?.get("net")?.dn)))
    }) {
        // Hàng số cao cố định 80: đổi Hôm nay / Tháng (có hay không có đường) thẻ không đổi cao.
        Row(Modifier.fillMaxWidth().heightIn(min = 80.dp), verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                TheXanhNhan("Doanh thu công ty")
                when {
                    loi -> Row(Modifier.clickable(role = Role.Button) { ref.reload() }.semantics(mergeDescendants = true) { contentDescription = "Chưa tải được Doanh thu công ty, bấm để thử lại" },
                        verticalAlignment = Alignment.CenterVertically) {
                        TheXanhSo("—", money = false); Spacer(Modifier.width(8.dp)); T("Bấm để thử lại", 13.5.sp, FontWeight.SemiBold, androidx.compose.ui.graphics.Color.White)
                    }
                    so == null -> Box(Modifier.padding(vertical = 4.dp)) { ChoSo(150.dp, 44.dp, onDark = true) }
                    else -> Box(Modifier.clickable(role = Role.Button) { nav.push(Screen.Overview(pos.ifEmpty { null }, period)) }) {
                        TheXanhSo(Fmt.shortMoney(so.first), so = so.first, dang = { Fmt.shortMoney(it) })
                    }
                }
            }
            if (hom && duong != null) TheXanhDuong(duong.second, duong.third, Modifier.padding(top = 30.dp).size(130.dp, 50.dp))
        }
        val c = so?.second
        val note = if (hom) "so cùng giờ hôm qua" else "so cùng thời điểm kỳ trước"
        if (c != null) TheXanhSoSanh(DoanhThuCongTy.chenh(c), note)
        else if (!loi && so == null) ChoSo(200.dp, 25.dp, onDark = true)
    }
}

/** Thanh kỳ (ThanhKy của iPhone): Hôm nay, 7 ngày, Tháng, Khác; "Khác" mở bảng Bộ lọc. */
@Composable private fun ThanhKy(khac: () -> Unit) {
    val p = AppPos.period
    val chon = when (p) { Period.Today -> "today"; Period.Week -> "week"; Period.Month -> "month"; else -> "khac" }
    ThanhChon(chon, listOf("today" to "Hôm nay", "week" to "7 ngày", "month" to "Tháng", "khac" to if (chon == "khac") p.title else "Khác")) { v ->
        when (v) {
            "today" -> AppPos.period = Period.Today
            "week" -> AppPos.period = Period.Week
            "month" -> AppPos.period = Period.Month
            else -> khac()
        }
    }
}

/** "Cập nhật 10:12" cạnh bộ lọc: chấm trạng thái đồng bộ (đang tải: vòng nhỏ); bấm mở Thông báo. */
@Composable private fun CapNhatLuc(syncedAt: String?, loading: Boolean) {
    val nav = LocalNav.current
    LaunchedEffect(Unit) { Sync.refresh() }
    Row(Modifier.heightIn(min = 44.dp).clickable(role = Role.Button) { nav.push(Screen.Alerts) }.padding(horizontal = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        if (loading) androidx.compose.material3.CircularProgressIndicator(Modifier.size(10.dp), color = P.brand, strokeWidth = 1.5.dp)
        else Box(Modifier.size(8.dp).clip(CircleShape).background(Sync.tone))
        Spacer(Modifier.width(6.dp))
        T(syncedAt?.let { "Cập nhật ${Fmt.time(it).take(5)}" } ?: "Đang tải số", 13.sp, FontWeight.Medium, P.muted, 1)
    }
}

private fun oHinh(id: String) = when (id) {
    "voucher" -> Icons.Filled.QrCodeScanner; "khach" -> Icons.Filled.Groups; "don" -> Icons.Filled.Inventory2; "goi" -> Icons.Filled.PhoneInTalk
    "nv" -> Icons.Filled.Badge; "ca" -> Icons.Filled.Schedule; "thang" -> Icons.Filled.CalendarMonth; "data" -> Icons.Filled.MoveToInbox
    "tuy" -> Icons.Filled.Tune; "mua" -> Icons.Filled.Autorenew; else -> Icons.Filled.HourglassBottom
}

/** Trang của từng ô (route của LuoiChucNang.tatCa trên iPhone), đều là màn Android đã có. */
private fun oManHinh(id: String, a: String, b: String, ids: List<String>): Screen = when (id) {
    "voucher" -> Screen.Page("voucher"); "khach" -> Screen.Page("customers"); "don" -> Screen.Orders(OrderQuery(a, b, ids))
    "goi" -> Screen.SubTabPage("cskh", "calls"); "nv" -> Screen.Page("compare"); "ca" -> Screen.Page("shift"); "thang" -> Screen.Page("monthly")
    "data" -> Screen.SubTabPage("sale", "batches"); "tuy" -> Screen.Page("custom"); "mua" -> Screen.Page("repurchase"); else -> Screen.Page("dormant")
}

/** Lưới 4 cột của ô hay dùng; null là ô "Xem tất cả". */
@Composable private fun LuoiO(items: List<OHayDung.O?>, onPick: (OHayDung.O?) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        items.chunked(4).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                row.forEach { o ->
                    if (o == null) OChucNang("Xem tất cả", Icons.Filled.Apps, Modifier.weight(1f)) { onPick(null) }
                    else OChucNang(o.title, oHinh(o.id), Modifier.weight(1f)) { onPick(o) }
                }
                repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

/** Ô hay dùng (LuoiChucNang của iPhone): 4 cột, 7 ô đầu tài khoản được mở, ô cuối "Xem tất cả". */
@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun LuoiChucNang(period: Period, pos: String) {
    val nav = LocalNav.current
    val all = OHayDung.tatCa({ Auth.canView(it) }, VoucherAccess.coLoiVao(Auth.info))
    if (all.isEmpty()) return
    val (a, b) = period.range
    val ids = if (pos.isEmpty()) emptyList() else listOf(pos)
    var tatCa by remember { mutableStateOf(false) }
    TheTrang(padding = PaddingValues(horizontal = 10.dp, vertical = 16.dp)) {
        LuoiO(OHayDung.dangDung(all) + listOf(null)) { o -> if (o == null) tatCa = true else nav.push(oManHinh(o.id, a, b, ids)) }
    }
    if (tatCa) SafeSheet({ tatCa = false }, containerColor = P.bg) {
        Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 30.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            T("Tất cả chức năng", 20.sp, FontWeight.Bold, P.ink)
            TheTrang(padding = PaddingValues(horizontal = 10.dp, vertical = 16.dp)) {
                LuoiO(all) { o -> tatCa = false; if (o != null) nav.push(oManHinh(o.id, a, b, ids)) }
            }
        }
    }
}

/** Bốn thẻ bộ phận hai cột (BonTheBoPhan của iPhone): Sale, CSKH, MKT (DT New), Đơn chuyển đi. Bấm mở tab bộ phận. */
@Composable private fun BonTheBoPhan(data: DeptData?, product: String, failed: Boolean) {
    val selectTab = LocalSelectTab.current
    fun open(d: String): (() -> Unit)? = if (canOpenDept(d)) ({ selectTab(when (d) { "sale" -> MainTab.Sale; "cskh" -> MainTab.Cskh; "mkt" -> MainTab.Mkt; else -> MainTab.Ops }) }) else null
    val s = data?.sections
    fun v(x: Double?) = if (s == null) (if (failed) "—" else null) else x?.let { Fmt.shortMoney(it) } ?: "—"
    val mkt = data?.mkt?.get("current")?.takeIf { !it.isNull }
    val k = SoMkt.chon(if (product == "all") mkt else null, s?.get("mkt"))
    val gap = Arrangement.spacedBy(12.dp)
    // 31/12/2026: Leader, Mentor chỉ có thẻ bộ phận của mình và Vận đơn; xếp hai cột theo đúng số thẻ.
    val chi = TongQuanPhamVi.boPhan(Auth.info)
    Column(verticalArrangement = gap) {
        chi.chunked(2).forEach { hang ->
            Row(horizontalArrangement = gap) {
                hang.forEach { d ->
                    when (d) {
                        "sale" -> TheBoPhan("Sale", v(s?.get("sale")?.get("net")?.dn), Icons.Filled.PhoneInTalk, Modifier.weight(1f),
                            phu = s?.get("sale")?.get("orders")?.d?.takeIf { it > 0 }?.let { "${Fmt.int(it)} đơn chốt" }, onClick = open("sale"))
                        "cskh" -> TheBoPhan("CSKH", v(s?.get("cskh")?.get("net")?.dn), Icons.Filled.HeadsetMic, Modifier.weight(1f),
                            phu = s?.get("cskh")?.get("orders")?.d?.takeIf { it > 0 }?.let { "${Fmt.int(it)} đơn chốt" }, onClick = open("cskh"))
                        // Số mkt-analytics là mọi sản phẩm; đang chọn nhóm đơn thì dùng số của bảng chung (đã lọc nhóm), bỏ dòng "số new".
                        "mkt" -> TheBoPhan("MKT, ${k.nhan}", v(k.so), Icons.Filled.Campaign, Modifier.weight(1f),
                            phu = if (product == "all") mkt?.get("phones")?.d?.takeIf { it > 0 }?.let { "${Fmt.int(it)} số new" } else null, onClick = open("mkt"))
                        else -> {
                            val sh = s?.get("shipping")?.get("total")
                            TheBoPhan("Đơn chuyển đi", if (s == null) (if (failed) "—" else null) else Fmt.int(sh?.get("orders")?.d ?: 0.0), Icons.Filled.LocalShipping, Modifier.weight(1f), money = false,
                                phu = sh?.get("net")?.d?.takeIf { it > 0 }?.let { "${Fmt.shortMoney(it)} chuyển đi" }, phuMoney = true, onClick = open("vandon"))
                        }
                    }
                }
                // Hàng lẻ (3 thẻ): ô trống giữ thẻ cuối đúng nửa bề ngang.
                if (hang.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

/** Cần chú ý (CanChuY của iPhone): tối đa 5 việc, mỗi việc một dòng có ô hình (đỏ khi khẩn); "Tất cả" mở Thông báo. */
@Composable private fun CanChuY(lamMoi: Int) {
    val nav = LocalNav.current
    LaunchedEffect(AppPos.pos, lamMoi) { runCatching { Alerts.refresh(if (lamMoi > 0) 0 else 30) } }
    val items = Alerts.items()
    if (items.isEmpty()) return
    val shown = items.take(5)
    TenMuc("Cần chú ý", if (items.size > shown.size) "Tất cả (${items.size})" else "Tất cả", { nav.push(Screen.Alerts) })
    TheTrang(padding = PaddingValues(0.dp)) {
        shown.forEachIndexed { i, it ->
            val r = it.route
            DongSo(it.icon, it.title.ifEmpty { it.label }, it.sub, bao = it.tone == C.bad, chevron = r != null, onClick = if (r != null) ({ nav.push(r) }) else null)
            if (i < shown.lastIndex) Box(Modifier.padding(start = 66.dp).fillMaxWidth().height(1.dp).background(P.vien))
        }
    }
}
