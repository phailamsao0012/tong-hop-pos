package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Store
import androidx.compose.material.icons.filled.SwapVert
import androidx.compose.material.icons.filled.ViewModule
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// Trang Marketing đầy đủ như iPhone (MarketingView.swift, 29/12 bản 32): dải "Đang xem", bảng DT New theo người và KPI tháng,
// biểu đồ số về và đơn chốt, "Cơ cấu doanh thu & Chuyển đổi", "Phân tích & Bảng xếp hạng chuyên sâu" (trang tách theo marketer,
// team, sản phẩm, mốc thời gian), dòng nguồn số. Cùng nguồn với web: /api/marketing/analytics. Logic thuần ở ConLaiLogic.kt.

private fun mktGranted(): Int = Auth.info?.takeIf { it.role != "owner" }?.posIds?.size ?: 0
/** Phạm vi đơn: một POS đang lọc, các POS được cấp, hoặc mọi POS. */
fun mktPosScope(pos: String): String = if (pos.isNotEmpty()) "POS ${Pos.name(pos)}" else mktGranted().takeIf { it > 0 }?.let { "$it POS được cấp" } ?: "mọi POS"
private fun tien(v: Double?, an: Boolean) = v?.let { if (an) "•••" else Fmt.shortMoney(it) } ?: "—"
private fun tienVnd(v: Double?, an: Boolean) = v?.let { if (an) "•••" else Fmt.shortVnd(it) } ?: "—"

/** Tải số phân tích Marketing theo kỳ, POS và bộ lọc; 403/404/405 thì null (khối ẩn).
 *  bao403: 403 để lại thành lỗi (Loader.code = 403) để màn MKT ghi "Không có số cho tài khoản này" (31/12/2026). */
@Composable fun loadMktPhanTich(start: String, end: String, pos: String, marketerId: String?, teamId: String?, product: String?, bao403: Boolean = false): Loader<MktPhanTich?> =
    load("mkt-pt", start, end, pos, marketerId, teamId, product, bao403) {
        try { MktPhanTich.from(Api.get(MktPhanTichChu.path(start, end, pos, marketerId, teamId, product))) }
        catch (e: Exception) { if (KhoiAn.an(e) && !(bao403 && ChanQuyen.la403(e))) null else throw e }
    }

// ---------- Đang xem ----------

@Composable private fun ChipLoc(icon: ImageVector, text: String, bo: () -> Unit) {
    Row(Modifier.clip(CircleShape).background(P.brand.copy(alpha = .12f)).clickable { bo() }.padding(horizontal = 10.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(14.dp), tint = P.accent); Spacer(Modifier.width(4.dp))
        T(text, 12.5.sp, FontWeight.SemiBold, P.accent, 1); Spacer(Modifier.width(4.dp))
        Icon(Icons.Filled.Close, "Bỏ lọc", Modifier.size(14.dp), tint = P.accent)
    }
}

/** Dải "Đang xem" (filterLine): POS, marketer hoặc team, sản phẩm đang lọc; chạm một viên để bỏ, "Bỏ lọc" bỏ hết. */
@Composable fun MktDangXem(d: MktPhanTich?, pos: String, marketerId: String?, teamId: String?, product: String?,
                           boPos: () -> Unit, boNguoi: () -> Unit, boSp: () -> Unit, boHet: () -> Unit) {
    if (pos.isEmpty() && marketerId == null && teamId == null && product == null) return
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        T("Đang xem", 13.sp, color = P.muted)
        if (pos.isNotEmpty()) ChipLoc(Icons.Filled.Store, Pos.name(pos), boPos)
        if (marketerId != null) ChipLoc(Icons.Filled.Person, d?.marketerName ?: d?.people?.firstOrNull { it.id == marketerId }?.name ?: "Marketer", boNguoi)
        else if (teamId != null) ChipLoc(Icons.Filled.Groups, d?.teamName ?: d?.teams?.firstOrNull { it.id == teamId }?.name ?: "Team", boNguoi)
        if (product != null) ChipLoc(Icons.Filled.Inventory2, MktPhanTichChu.tenSp(product), boSp)
        T("Bỏ lọc", 13.sp, color = P.muted, modifier = Modifier.clickable { boHet() }.padding(4.dp))
    }
}

// ---------- KPI theo người ----------

/** Bảng doanh thu theo người (PersonKpiTableCard): tên, số đạt, thanh chỉ tiêu nếu có; chạm một người mở đơn đúng phạm vi bảng. */
@Composable fun MktKpiThe(title: String, phamVi: String?, items: List<MktPhanTichChu.Kpi>, open: (MktPhanTichChu.Kpi) -> Unit) {
    if (items.isEmpty()) return
    var all by remember(title) { mutableStateOf(false) }
    val an = HideMoney.on
    TheTrangKhoi {
        T(title, 16.sp, FontWeight.Bold, P.ink)
        if (phamVi != null) T(phamVi, 12.sp, color = P.muted)
        Column {
            val ds = if (all) items else items.take(8)
            ds.forEachIndexed { i, k ->
                Column(Modifier.fillMaxWidth().clickable { open(k) }.padding(vertical = 9.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (i < 3) { Medal(i + 1); Spacer(Modifier.width(8.dp)) }
                        T(k.name, 14.sp, FontWeight.SemiBold, P.ink, 1, Modifier.weight(1f))
                        T(tien(k.dat, an), 14.sp, FontWeight.Bold, P.ink, 1)
                        k.tiLe?.let { Spacer(Modifier.width(6.dp)); T(Fmt.pct0(it), 12.sp, FontWeight.Bold, if (it >= 100) C.good else P.muted, 1) }
                        Icon(Icons.Filled.ChevronRight, null, Modifier.size(16.dp), tint = P.muted)
                    }
                    k.tiLe?.let { tl ->
                        Box(Modifier.fillMaxWidth().height(6.dp).clip(CircleShape).background(P.vien)) {
                            Box(Modifier.fillMaxHeight().fillMaxWidth((tl / 100).toFloat().coerceIn(0.03f, 1f)).clip(CircleShape).background(C.good))
                        }
                        T("Chỉ tiêu ${tien(k.goal, an)}", 11.5.sp, color = P.muted)
                    }
                }
                if (i < ds.lastIndex) Box(Modifier.fillMaxWidth().height(1.dp).background(P.vien))
            }
        }
        if (items.size > 8) T(if (all) "Thu gọn" else "Xem hết ${items.size} người", 13.sp, FontWeight.SemiBold, P.accent,
            modifier = Modifier.fillMaxWidth().clickable { all = !all }.padding(vertical = 6.dp), align = TextAlign.Center)
    }
}

// ---------- Biểu đồ ----------

/** Số về và đơn chốt theo ngày / tuần / tháng (MktChart): cột số ĐT về; chạm một cột xem số của mốc đó. */
@Composable fun MktBieuDo(d: MktPhanTich) {
    if (d.timeline.isEmpty()) return
    val word = MktPhanTichChu.donVi(d.bucket).lowercase()
    var chon by remember(d.start, d.end, d.bucket) { mutableStateOf<Int?>(null) }
    TheTrangKhoi {
        T("Số về và đơn chốt theo $word", 16.sp, FontWeight.Bold, P.ink)
        BarChart(d.timeline.map { MktPhanTichChu.nhanMoc(it.key, d.bucket).removePrefix("Tuần ").removePrefix("Tháng ") to it.m.phones }, tint = P.brand) { chon = it }
        val m = chon?.let { d.timeline.getOrNull(it) }
        if (m != null) T("${MktPhanTichChu.nhanMoc(m.key, d.bucket)}: ${Fmt.int(m.m.phones)} số · ${Fmt.int(m.m.closed)} đơn chốt · chi phí ${tienVnd(m.m.cost.takeIf { it > 0 }, HideMoney.on)} · CP/số ${tienVnd(m.m.costPerLead, HideMoney.on)}",
            13.sp, FontWeight.SemiBold, P.ink)
        else T("Chạm một cột để xem chi tiết từng $word.", 12.sp, color = P.muted)
    }
}

// ---------- Cơ cấu doanh thu ----------

@Composable private fun OCoCau(label: String, value: String, note: String?, tint: Color, modifier: Modifier) {
    Column(modifier.clip(RoundedCornerShape(14.dp)).background(tint.copy(alpha = .1f)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
        T(label, 12.sp, FontWeight.SemiBold, P.muted, 1); T(value, 18.sp, FontWeight.Bold, P.ink, 1)
        if (note != null) T(note, 11.5.sp, color = P.muted, maxLines = 2)
    }
}

/** "Cơ cấu doanh thu & Chuyển đổi" (revenueSplit): doanh thu khách mới, khách cũ, dải tỷ trọng Sale mới / CSKH / Khác. */
@Composable fun MktCoCau(m: MktSo, scope: String) {
    val an = HideMoney.on
    TheTrangKhoi {
        Row(verticalAlignment = Alignment.CenterVertically) {
            T("Cơ cấu doanh thu & Chuyển đổi", 16.sp, FontWeight.Bold, P.ink, 2, Modifier.weight(1f))
            T("CP/đơn chốt: ${tienVnd(m.costPerClosed, an)}", 12.sp, FontWeight.Bold, P.muted, 1)
        }
        T(scope, 12.sp, color = P.muted)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OCoCau("Doanh thu khách mới", tien(m.newNet, an), MktPhanTichChu.phan(m.newNet, m.net, an), C.good, Modifier.weight(1f))
            OCoCau("Doanh thu khách cũ", tien(m.cskhNet, an), MktPhanTichChu.phan(m.cskhNet, m.net, an), DeptColor.cskh, Modifier.weight(1f))
        }
        val moi = m.newNet; val cu = m.cskhNet
        if (!an && moi != null && cu != null && m.net > 0) {
            val khac = m.otherNet ?: 0.0
            StackedBar(listOf(Triple("Sale mới ${Fmt.shortMoney(moi)}", moi, C.good), Triple("CSKH ${Fmt.shortMoney(cu)}", cu, DeptColor.cskh)) +
                (if (khac > 0) listOf(Triple("Khác ${Fmt.shortMoney(khac)}", khac, C.purple)) else emptyList()))
        }
    }
}

// ---------- Phân tích chuyên sâu ----------

/** Bốn dòng "Phân tích & Bảng xếp hạng chuyên sâu" (drilldownMenu); mỗi dòng mở trang tách, giữ kỳ, POS và bộ lọc. */
@Composable fun MktChuyenSau(d: MktPhanTich, marketerId: String?, teamId: String?, product: String?) {
    val nav = LocalNav.current
    fun mo(t: MktTach) = nav.push(Screen.MktPhanTichPage(t, marketerId, teamId, product))
    val unit = MktPhanTichChu.donVi(d.bucket)
    NhomChuyenSau("Phân tích & Bảng xếp hạng chuyên sâu", listOf<@Composable () -> Unit>(
        { DongChuyenSau(Icons.Filled.ViewModule, Color(0xFFD97706), "Xếp hạng & Hiệu suất từng Marketer", "So sánh chi phí quảng cáo, tỷ suất ROAS, số điện thoại về, đơn xác nhận và chạm lọc từng người", "${d.people.size} nhân sự") { mo(MktTach.People) } },
        { DongChuyenSau(Icons.Filled.Groups, P.brand, "Phân tích theo Team Marketing", "Đối chiếu tổng chi phí quảng cáo, doanh thu và hiệu suất giữa các team", "${d.teams.size} team") { mo(MktTach.Teams) } },
        { DongChuyenSau(Icons.Filled.Inventory2, DeptColor.cskh, "Hiệu quả quảng cáo theo Sản phẩm", "Đối chiếu chi phí quảng cáo với doanh thu đơn Pancake khớp theo dòng sản phẩm", "${d.products.size} nhóm") { mo(MktTach.Products) } },
        { DongChuyenSau(Icons.Filled.CalendarMonth, C.purple, "Bảng đối chiếu chi tiết theo $unit", "Tra cứu biến động chi phí quảng cáo, số điện thoại về, chi phí mỗi số và ROAS qua từng mốc", "${d.timeline.size} mốc") { mo(MktTach.Time) } },
    ))
}

// ---------- Trang tách ----------

private val COT_SO: List<Pair<String, (MktSo, Boolean) -> String>> = listOf(
    "Chi phí quảng cáo" to { m: MktSo, an: Boolean -> if (an) "•••" else Fmt.shortMoney(m.cost) },
    "Doanh thu MKT" to { m: MktSo, an: Boolean -> if (an) "•••" else Fmt.shortMoney(m.net) },
    "Doanh thu mới" to { m: MktSo, an: Boolean -> tien(m.newNet, an) },
    "Doanh thu CSKH" to { m: MktSo, an: Boolean -> tien(m.cskhNet, an) },
    "Khác" to { m: MktSo, an: Boolean -> tien(m.otherNet, an) },
    "Số ĐT về" to { m: MktSo, _: Boolean -> Fmt.int(m.phones) },
    "Đơn chốt" to { m: MktSo, _: Boolean -> Fmt.int(m.closed) },
    "ROAS" to { m: MktSo, _: Boolean -> MktPhanTichChu.roas(m.roas) },
    "Chi phí / số ĐT" to { m: MktSo, an: Boolean -> tienVnd(m.costPerLead, an) },
    "Chi phí / đơn" to { m: MktSo, an: Boolean -> tienVnd(m.costPerClosed, an) },
)

/** Bảng có cột tên cố định, phần số cuộn ngang (MTStickyColumnTable): bảng Sản phẩm và bảng theo mốc. */
@Composable private fun BangCuon(first: String, rows: List<MktPhanTichChu.Dong>, total: MktPhanTichChu.Dong?, tap: ((MktPhanTichChu.Dong) -> Unit)?) {
    val an = HideMoney.on
    val all = rows + listOfNotNull(total)
    val h: Dp = 54.dp
    TheTrang(padding = PaddingValues(0.dp)) {
        Row {
            Column(Modifier.width(148.dp)) {
                Box(Modifier.height(40.dp).fillMaxWidth().background(P.brand.copy(alpha = .1f)).padding(horizontal = 10.dp), contentAlignment = Alignment.CenterStart) { T(first, 12.sp, FontWeight.SemiBold, P.ink, 1) }
                all.forEachIndexed { i, r ->
                    val tong = total != null && i == all.lastIndex
                    Column(Modifier.height(h).fillMaxWidth().background(if (i % 2 == 1) P.brand.copy(alpha = .06f) else Color.Transparent)
                        .then(if (tap != null && !tong) Modifier.clickable { tap(r) } else Modifier).padding(horizontal = 10.dp), verticalArrangement = Arrangement.Center) {
                        T(r.name, 13.sp, if (tong) FontWeight.Bold else FontWeight.SemiBold, if (r.active) P.accent else P.ink, 2)
                        r.sub?.let { T(it, 11.sp, color = P.muted, maxLines = 1) }
                    }
                }
            }
            Row(Modifier.weight(1f).horizontalScroll(rememberScrollState())) {
                COT_SO.forEach { (ten, f) ->
                    Column(Modifier.width(104.dp)) {
                        Box(Modifier.height(40.dp).fillMaxWidth().background(P.brand.copy(alpha = .1f)).padding(horizontal = 8.dp), contentAlignment = Alignment.CenterEnd) { T(ten, 11.5.sp, FontWeight.SemiBold, P.ink, 2, align = TextAlign.End) }
                        all.forEachIndexed { i, r ->
                            Box(Modifier.height(h).fillMaxWidth().background(if (i % 2 == 1) P.brand.copy(alpha = .06f) else Color.Transparent).padding(horizontal = 8.dp), contentAlignment = Alignment.CenterEnd) {
                                T(f(r.m, an), 13.sp, if (total != null && i == all.lastIndex) FontWeight.Bold else FontWeight.Normal, P.ink, 1)
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Trang tách số Marketing (detailSheet + breakdown của iPhone): Marketer | Team | Sản phẩm | mốc thời gian, xếp theo cột chọn.
 * Chạm một dòng lọc cả trang theo dòng đó (chạm lại để bỏ); chạm doanh thu của một marketer mở đơn MKT của người đó, đúng kỳ, POS.
 */
@Composable fun MktPhanTichScreen(s: Screen.MktPhanTichPage) {
    val nav = LocalNav.current
    val ps = posScope()
    val period = ps.period; val pos = ps.pos
    val (a, b) = period.range
    var tach by rememberSaveable { mutableStateOf(s.tach) }
    var marketerId by rememberSaveable { mutableStateOf(s.marketerId) }
    var teamId by rememberSaveable { mutableStateOf(s.teamId) }
    var product by rememberSaveable { mutableStateOf(s.product) }
    var xepRaw by rememberSaveable { mutableStateOf(MktXep.Phones.name) }
    var all by remember(tach) { mutableStateOf(false) }
    val xep = MktXep.tu(xepRaw)
    val dl = loadMktPhanTich(a, b, pos, marketerId, teamId, product)
    val d = dl.data
    SubPage(MktPhanTichChu.tieuDe(tach, d?.bucket ?: "day"), dl.loading && d != null, { dl.reload() }) {
        ThanhKyChon(period) { ps.period = it }
        ScopeStrip(ScopeText.line(period, pos, "all", mktGranted()))
        MktDangXem(d, pos, marketerId, teamId, product, { ps.pos = "" }, { marketerId = null; teamId = null }, { product = null },
            { marketerId = null; teamId = null; product = null; ps.pos = "" })
        if (d == null) {
            if (dl.error != null) { ErrorLine(dl.error); OutlineButton("Tải lại") { dl.reload() } }
            else if (dl.loading) Skeleton(240.dp)
            else TheTrangKhoi { T("Tài khoản này chưa được xem số Marketing.", 13.sp, color = P.muted) }
            return@SubPage
        }
        val unit = MktPhanTichChu.donVi(d.bucket)
        Row(verticalAlignment = Alignment.CenterVertically) {
            T("Tách theo", 16.sp, FontWeight.Bold, P.ink, modifier = Modifier.weight(1f))
            if (tach == MktTach.People || tach == MktTach.Teams)
                SelectMenu("Xếp theo: ${xep.label}", MktXep.entries.map { it to it.label }, Icons.Filled.SwapVert, Modifier.widthIn(max = 220.dp)) { xepRaw = it.name }
        }
        ThanhChon(tach, listOf(MktTach.People to "Marketer", MktTach.Teams to "Team", MktTach.Products to "Sản phẩm", MktTach.Time to unit)) { tach = it }
        if (tach == MktTach.Products) GhiChuNho(MktSpChu.CACH_TINH)
        if (d.current.cost <= 0 && period == Period.Today) T("Sheet CPQC hôm nay chưa cập nhật chi phí · chọn Hôm qua, 7 ngày hoặc Tháng này để đối chiếu chi phí đã về từ web.", 12.sp, color = C.good)
        val rows = MktPhanTichChu.dong(d, tach, xep, marketerId, teamId, product)
        if (tach != MktTach.Time && rows.isNotEmpty()) GhiChuNho("Chạm một dòng để xem riêng, chạm lại để bỏ. " + if (tach == MktTach.People) "Chạm doanh thu để xem đơn của người đó." else "")
        fun chon(r: MktPhanTichChu.Dong) {
            val (m, t, p) = MktPhanTichChu.chon(tach, r.id, marketerId, teamId, product)
            marketerId = m; teamId = t; product = p
        }
        if (rows.isEmpty()) { TheTrangKhoi { T("Không có chi phí hoặc đơn Marketing trong phạm vi đang chọn.", 13.sp, color = P.muted) }; return@SubPage }
        val shown = if (all) rows else rows.take(12)
        val an = HideMoney.on
        if (tach == MktTach.People || tach == MktTach.Teams) {
            val maxV = maxOf(1.0, rows.maxOfOrNull { xep.value(it.m) ?: it.m.net } ?: 1.0)
            val coNew = MktPhanTichChu.coNew(d.people)
            TheTrang(padding = PaddingValues(0.dp)) {
                shown.forEachIndexed { i, r ->
                    val v = xep.value(r.m) ?: r.m.net
                    Column(Modifier.fillMaxWidth().background(if (i % 2 == 1) P.brand.copy(alpha = .06f) else Color.Transparent).clickable { chon(r) }
                        .padding(horizontal = 14.dp, vertical = 11.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                        Row(verticalAlignment = Alignment.Top) {
                            if (i < 3) { Medal(i + 1); Spacer(Modifier.width(8.dp)) }
                            Column(Modifier.weight(1f)) {
                                T(r.name, 14.5.sp, FontWeight.SemiBold, if (r.dim) P.muted else P.ink, 2)
                                r.sub?.let { T(it, 12.sp, color = P.muted, maxLines = 1) }
                            }
                            Column(horizontalAlignment = Alignment.End, modifier = if (tach == MktTach.People) Modifier.clickable {
                                nav.push(Screen.Orders(MktPhanTichChu.donNguoi(d.start, d.end, pos, r.id, r.name, false)))
                            } else Modifier) {
                                T(if (an) "•••" else Fmt.shortMoney(r.m.net), 15.sp, FontWeight.Bold, if (r.active) C.good else P.ink, 1)
                                r.m.roas?.takeIf { !it.isNaN() && !it.isInfinite() }?.let { T("ROAS ${MktPhanTichChu.roas(it)}", 11.5.sp, FontWeight.Bold, C.good, 1) }
                            }
                        }
                        Box(Modifier.fillMaxWidth().height(6.dp).clip(CircleShape).background(P.vien)) {
                            Box(Modifier.fillMaxHeight().fillMaxWidth((v / maxV).toFloat().coerceIn(0.04f, 1f)).clip(CircleShape).background(C.good))
                        }
                        Row {
                            T("Chi phí quảng cáo: ${if (r.m.cost > 0) tienVnd(r.m.cost, an) else "—"}", 12.sp, FontWeight.Medium, P.muted, 1, Modifier.weight(1f))
                            T("${Fmt.int(r.m.phones)} số ĐT · ${Fmt.int(r.m.closed)} đơn chốt", 12.sp, FontWeight.Medium, P.muted, 1)
                        }
                    }
                    Box(Modifier.fillMaxWidth().height(1.dp).background(P.vien))
                }
                // Dòng tổng: chạm mở mọi đơn MKT đã chốt của kỳ, POS đang xem.
                val tot = d.current
                Row(Modifier.fillMaxWidth().clickable {
                    nav.push(Screen.Orders(OrderQuery(d.start, d.end, if (pos.isEmpty()) emptyList() else listOf(pos), "closed", basis = "created", title = "Đơn MKT", mktOnly = true)))
                }.padding(horizontal = 14.dp, vertical = 11.dp), verticalAlignment = Alignment.CenterVertically) {
                    T("Tổng cộng", 14.sp, FontWeight.ExtraBold, P.ink, modifier = Modifier.weight(1f))
                    Column(horizontalAlignment = Alignment.End) {
                        T(if (an) "•••" else Fmt.shortMoney(tot.net), 14.5.sp, FontWeight.ExtraBold, C.good, 1)
                        T("Chi phí quảng cáo ${if (tot.cost > 0) tienVnd(tot.cost, an) else "—"} · ${Fmt.int(tot.phones)} số ĐT · ${Fmt.int(tot.closed)} đơn", 11.5.sp, FontWeight.SemiBold, P.muted, 1)
                    }
                }
            }
            if (coNew && tach == MktTach.People) GhiChuNho("Doanh thu ở đây là Doanh thu MKT (cả khách cũ); DT New của từng người xem ở bảng KPI trên trang Marketing.")
        } else {
            BangCuon(if (tach == MktTach.Products) "Sản phẩm" else unit, shown, if (tach == MktTach.Products) null else MktPhanTichChu.Dong("__tong", "Tổng", null, d.current),
                if (tach == MktTach.Products) ({ r: MktPhanTichChu.Dong -> chon(r) }) else null)
        }
        if (rows.size > 12) T(if (all) "Thu gọn" else "Xem tất cả ${rows.size} dòng", 13.5.sp, FontWeight.SemiBold, C.good,
            modifier = Modifier.fillMaxWidth().clickable { all = !all }.padding(vertical = 11.dp), align = TextAlign.Center)
        GhiChuNho(MktPhanTichChu.nguon(d, mktPosScope(pos)))
    }
}
