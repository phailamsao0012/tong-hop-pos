package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

// Phần Đợt 2 còn thiếu, chép từ iPhone: Vận đơn theo người (VanDonChiTiet.swift), thẻ theo hãng vận chuyển (VanDonTabView.swift),
// "Đơn MKT do CSKH chốt" (MktCskh.swift), trang một nhân viên (StaffDetail.swift). Logic thuần ở Dot2Logic.kt.
// Vận đơn: "Đơn chuyển đi", "Doanh số chuyển đi", "Người lên đơn"; không gọi là bán hàng / chốt / doanh thu.

/** Dòng số chạm được: nhãn, số đơn, tiền, mũi tên. */
@Composable private fun SoRow(label: String, sub: String? = null, value: String, note: String? = null, red: Boolean = false, small: Boolean = false, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable { onClick() }.padding(vertical = 8.dp, horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            T(label, if (small) 12.sp else 13.sp, color = if (small) C.inkSoft else C.ink, maxLines = 2)
            if (sub != null) T(sub, 10.sp, color = C.inkSoft, maxLines = 1)
        }
        Column(horizontalAlignment = Alignment.End) {
            T(value, 13.sp, FontWeight.SemiBold, if (red) C.bad else C.ink, 1)
            if (note != null) T(note, 11.sp, color = if (red) C.bad else C.inkSoft, maxLines = 1)
        }
        Icon(Icons.Filled.ChevronRight, null, Modifier.size(16.dp), tint = C.inkSoft)
    }
}

// ---------- Vận đơn theo người ----------

/** Khối "Vận đơn theo người" ở tab Vận đơn, theo kỳ và POS của tab. Máy chủ chưa có đường (403/404/405) thì ẩn cả khối. */
@Composable fun VanDonNguoiBlock(start: String, end: String, pos: String) {
    val nav = LocalNav.current
    var hidden by remember(start, end, pos) { mutableStateOf(false) }
    val d = load("vdct", start, end, pos) {
        try { VdctBao.from(Api.get(VdctChu.path(start, end, pos))).also { if (it == null) hidden = true } }
        catch (e: Exception) { if (KhoiAn.an(e)) { hidden = true; null } else throw e }
    }
    var khoi by remember(start, end, pos) { mutableStateOf("") }
    var open by remember(start, end, pos, khoi) { mutableStateOf<String?>(null) }
    var all by remember(start, end, pos, khoi) { mutableStateOf(false) }
    if (hidden) return
    val b = d.data
    // 29/12: chép theo iPhone bản 32 (VanDonChiTietKhoi): thẻ trắng, tên 16 đậm.
    TheTrangKhoi {
        T("Vận đơn theo người", 16.sp, FontWeight.Bold, P.ink)
        T(VdctChu.MO_TA, 12.sp, color = P.muted)
        val theoTeam = PhamViChu.theoTeam(Auth.info?.phamVi)
        T("Người lên đơn · ${PhamViChu.kem(Auth.info?.phamVi, ScopeText.text(posScope().period, pos))}", 12.sp, color = P.muted)
        if (b == null) {
            if (d.error != null) { ErrorLine(d.error); OutlineButton("Tải lại") { d.reload() } } else Thinking()
            return@TheTrangKhoi
        }
        if (b.khoi.isEmpty()) T(PhamViChu.vdTrong(theoTeam), 13.sp, color = C.inkSoft)
        else {
            if (b.khoi.size > 1) Segmented(b.khoi.firstOrNull { it.ma == khoi }?.ma ?: b.khoi[0].ma, b.khoi.map { it.ma to VdctChu.tenKhoi(it) }) { khoi = it }
            val k = b.khoi.firstOrNull { it.ma == khoi } ?: b.khoi[0]
            k.tong?.let { t ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    T(PhamViChu.vdTong(VdctChu.tenKhoi(k), theoTeam), 13.sp, FontWeight.Bold, modifier = Modifier.weight(1f))
                    T(VdctChu.tomTat(t, HideMoney.on), 11.sp, color = if (VdctChu.hoanDo(t)) C.bad else C.inkSoft, maxLines = 2)
                }
            }
            val ds = if (all) k.nguoi else k.nguoi.take(8)
            ds.forEach { n ->
                val mo = open == n.id
                Column {
                    Row(Modifier.fillMaxWidth().clickable { open = if (mo) null else n.id }.padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            T(n.ten ?: n.ma ?: "–", 13.sp, FontWeight.SemiBold, maxLines = 1)
                            T(VdctChu.tomTat(n, HideMoney.on), 11.sp, color = if (VdctChu.hoanDo(n)) C.bad else C.inkSoft, maxLines = 1)
                        }
                        Icon(if (mo) Icons.Filled.KeyboardArrowUp else Icons.Filled.KeyboardArrowDown, if (mo) "Thu gọn" else "Mở đủ cột", tint = C.inkSoft)
                    }
                    if (mo) VdctChu.cot.forEach { c ->
                        val v = VdctChu.cap(n, c.ma); val tl = VdctChu.tiLe(n, c.ma)
                        val red = c.ma == "hoan" && VdctChu.hoanDo(n)
                        val note = listOfNotNull(if (c.ma == "chuyenDi") "Doanh số chuyển đi" else null, HideMoney.money(v?.tien ?: 0.0), tl?.let { VdctChu.tiLeChu(it.don) }).joinToString(" · ")
                        Box(Modifier.padding(start = 8.dp)) {
                            SoRow(c.ten, c.cu, "${Fmt.int(v?.don ?: 0.0)} đơn", note, red) {
                                nav.push(Screen.VdctOrders(start, end, pos, c.ma, k.ma, n.ma, "${c.ten} · ${n.ten.orEmpty()}"))
                            }
                        }
                    }
                    Divider0()
                }
            }
            if (k.nguoi.size > 8) OutlineButton(if (all) "Thu gọn" else "Xem hết ${k.nguoi.size} người") { all = !all }
            T("Hoàn từ 7% tô đỏ. Chạm một người để xem đủ 6 cột, chạm số để xem từng đơn.", 11.sp, color = C.inkSoft)
        }
        VdctChu.ngoai(b.ngoai)?.let { T(it, 11.sp, color = C.inkSoft) }
    }
}

/** Danh sách đơn sau một con số của bảng Vận đơn theo người: 50 đơn một trang, `tong` bằng con số vừa bấm. */
@Composable fun VdctOrdersScreen(s: Screen.VdctOrders) {
    val scope = rememberCoroutineScope()
    var tong by remember { mutableStateOf<Double?>(null) }
    var don by remember { mutableStateOf<List<VdctDon>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    suspend fun tai(them: Boolean) {
        busy = true; error = null
        try {
            val b = VdctDonBao.from(Api.get(VdctChu.donPath(s.start, s.end, s.pos, s.cot, s.bp, s.nguoi, if (them) don.size else 0)))
            don = if (them) don + b.don else b.don
            tong = b.tong ?: don.size.toDouble()
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { error = loadErrorText(e) ?: "Chưa tải được danh sách đơn." }
        finally { busy = false }
    }
    LaunchedEffect(s) { tai(false) }
    SubPage(s.title, busy && tong != null, { scope.launch { tai(false) } }) {
        T("${Fmt.dayRange(s.start, s.end)} · ${if (s.pos.isEmpty()) "Tất cả POS" else "POS " + Pos.name(s.pos)} · Vận đơn tính riêng", 11.sp, color = C.inkSoft)
        val t = tong
        if (t == null) {
            if (error != null) { ErrorLine(error); OutlineButton("Tải lại") { scope.launch { tai(false) } } } else Thinking()
            return@SubPage
        }
        T("${Fmt.int(t)} đơn", 17.sp, FontWeight.Bold)
        if (don.isEmpty()) Panel { T("Không có đơn.", 13.sp, color = C.inkSoft) }
        else Panel(0.dp) {
            don.forEachIndexed { i, o ->
                Column(Modifier.padding(12.dp)) {
                    Row { T(listOfNotNull(o.orderId, o.pos).filter { it.isNotEmpty() }.joinToString(" · "), 13.sp, FontWeight.SemiBold, modifier = Modifier.weight(1f)); T(HideMoney.money(o.tien ?: 0.0), 13.sp) }
                    T(listOfNotNull(o.nguoi, o.status, o.luc?.let { Fmt.dateTime(it) }).filter { it.isNotEmpty() }.joinToString(" · "), 11.sp, color = C.inkSoft, maxLines = 1)
                }
                if (i < don.lastIndex) Divider0()
            }
        }
        ErrorLine(error)
        if (don.size < t) OutlineButton(if (busy) "Đang tải…" else "Tải thêm") { if (!busy) scope.launch { tai(true) } }
    }
}

// ---------- Theo hãng vận chuyển (S3) ----------

/** Một ô số bấm được của bảng theo hãng: chữ căn phải, mở đúng danh sách đơn. */
@Composable private fun HangO(text: String, width: androidx.compose.ui.unit.Dp, red: Boolean = false, bold: Boolean = false, onClick: () -> Unit) {
    Box(Modifier.width(width).heightIn(min = 42.dp).clickable(role = androidx.compose.ui.semantics.Role.Button) { onClick() }, contentAlignment = Alignment.CenterEnd) {
        T(text, 13.5.sp, if (red || bold) FontWeight.Bold else FontWeight.Normal, if (red) C.bad else P.ink, 1, align = TextAlign.End)
    }
}

/** Tiêu đề cột của bảng theo hãng (chữ 11,5 mờ, vạch dưới). */
@Composable private fun HangDauCot(cols: List<Pair<String, androidx.compose.ui.unit.Dp>>) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp).padding(bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        T("Hãng", 11.5.sp, FontWeight.SemiBold, P.muted, 1, Modifier.weight(1f))
        cols.forEach { (t, w) -> T(t, 11.5.sp, FontWeight.SemiBold, P.muted, 1, Modifier.width(w), align = TextAlign.End) }
    }
    Box(Modifier.fillMaxWidth().height(1.dp).background(P.vien))
}

/** Dòng kẻ xanh mờ (mtGreenRow): dòng lẻ nền nhạt, vạch mảnh dưới trừ dòng cuối. */
@Composable private fun HangDongKe(i: Int, last: Boolean, content: @Composable RowScope.() -> Unit) {
    Row(Modifier.fillMaxWidth().background(if (i % 2 == 1) P.brand.copy(alpha = .06f) else Color.Transparent).padding(horizontal = 14.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically, content = content)
    if (!last) Box(Modifier.fillMaxWidth().height(1.dp).background(P.vien))
}

/**
 * Phần theo hãng của tab Vận đơn (VanDonTabView.swift): bảng "Theo hãng vận chuyển" của kỳ (khi không phải Tháng này),
 * bảng "Theo hãng · từ 01/MM" (chuyển đi, đã nhận, hoàn, hủy; mỗi số mở đúng đơn chuyển đi của hãng, basis=sent, dem=chuyen-di),
 * rồi thẻ từng hãng (chạm thẻ mở trang riêng của hãng). Giữ kỳ và POS đang chọn.
 */
@Composable fun CarrierCards(period: Period, pos: String) {
    val nav = LocalNav.current
    val (a, b) = period.range
    val d = load("s3", period.key, pos) {
        try { Api.get(CarrierChu.path(a, b, pos)) } catch (e: Exception) { if (KhoiAn.an(e)) null else throw e }
    }
    val bundle = d.data ?: run { if (d.error != null) ErrorLine(d.error) else if (d.loading) Skeleton(120.dp); return }
    val month = period == Period.Month
    val ms = bundle["monthStart"].str ?: a
    val today = bundle["today"].str ?: b
    val an = HideMoney.on
    fun mo(s: String, e: String, group: String, carrier: String, title: String) = nav.push(Screen.Orders(HangBang.don(s, e, pos, group, carrier, title)))

    // Bảng theo kỳ (Hôm nay, Hôm qua, 7 ngày…): đơn chuyển đi, doanh số chuyển đi, phần đơn.
    if (!month) {
        val rows = HangBang.dong(bundle["periodCarriers"])
        val tong = CarrierChu.total(bundle["periodCarriers"])
        TheTrang(padding = PaddingValues(0.dp)) {
            Row(Modifier.fillMaxWidth().padding(start = 14.dp, end = 14.dp, top = 14.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                T("Theo hãng vận chuyển · ${period.title}", 15.sp, FontWeight.Bold, P.ink, 2, Modifier.weight(1f))
                T(period.label, 12.sp, color = P.muted, maxLines = 1)
            }
            HangDauCot(listOf("Đơn chuyển đi" to 78.dp, "Doanh số" to 80.dp, "Phần đơn" to 56.dp))
            if (rows.isEmpty()) T("Không có đơn chuyển đi trong ${period.title.lowercase()}.", 13.sp, color = P.muted, modifier = Modifier.padding(14.dp))
            rows.forEachIndexed { i, r ->
                val ten = CarrierChu.fullName(r.carrier)
                HangDongKe(i, i == rows.lastIndex) {
                    Row(Modifier.weight(1f).heightIn(min = 42.dp).clickable { mo(a, b, "shipped", r.carrier, HangBang.tieuDe("shipped", r.carrier)) }, verticalAlignment = Alignment.CenterVertically) {
                        T(ten, 13.5.sp, FontWeight.Medium, P.ink, 2)
                    }
                    HangO(Fmt.int(r.orders), 78.dp) { mo(a, b, "shipped", r.carrier, HangBang.tieuDe("shipped", r.carrier)) }
                    HangO(if (an) "•••" else Fmt.short(r.net), 80.dp) { mo(a, b, "shipped", r.carrier, "Doanh số chuyển đi · $ten") }
                    HangO(Fmt.pct0(HangBang.phanDon(r, tong)), 56.dp) { mo(a, b, "shipped", r.carrier, HangBang.tieuDe("shipped", r.carrier)) }
                }
            }
        }
    }

    // Bảng tháng: Hãng | Chuyển đi | Đã nhận | Hoàn | Hủy, từ ngày 01 tới hôm nay.
    val mRows = HangBang.dong(bundle["monthCarriers"])
    TheTrang(padding = PaddingValues(0.dp)) {
        T("Theo hãng · từ ${HangBang.tuNgay(ms)}", 15.sp, FontWeight.Bold, P.ink, modifier = Modifier.padding(start = 14.dp, end = 14.dp, top = 14.dp, bottom = 10.dp))
        HangDauCot(listOf("Chuyển đi" to 64.dp, "Đã nhận" to 56.dp, "Hoàn" to 44.dp, "Hủy" to 40.dp))
        if (mRows.isEmpty()) T("Chưa có đơn xuất đi theo hãng trong tháng.", 13.sp, color = P.muted, modifier = Modifier.padding(14.dp))
        mRows.forEachIndexed { i, r ->
            val ret = CarrierChu.returnPct(r)
            HangDongKe(i, i == mRows.lastIndex) {
                Row(Modifier.weight(1f).heightIn(min = 42.dp).clickable { nav.push(Screen.Carrier(CarrierQuery(r.carrier, ms, today, pos))) }, verticalAlignment = Alignment.CenterVertically) {
                    T(CarrierChu.fullName(r.carrier), 13.sp, FontWeight.Medium, P.ink, 2)
                }
                HangO(Fmt.int(r.orders), 64.dp) { mo(ms, today, "shipped", r.carrier, HangBang.tieuDe("shipped", r.carrier)) }
                HangO(Fmt.int(r.delivered), 56.dp) { mo(ms, today, "delivered", r.carrier, HangBang.tieuDe("delivered", r.carrier)) }
                HangO(Fmt.int(r.returned), 44.dp, red = Nguong.hoanDo(ret)) { mo(ms, today, "returned", r.carrier, HangBang.tieuDe("returned", r.carrier)) }
                HangO(Fmt.int(r.cancelled), 40.dp) { mo(ms, today, "cancelled", r.carrier, HangBang.tieuDe("cancelled", r.carrier)) }
            }
        }
    }
    GhiChuNho("Đơn chuyển đi là đơn giao cho hãng vận chuyển lần đầu trong tháng, tính theo ngày chuyển đi. Đây là số riêng của Vận đơn, không cộng vào doanh thu. Bấm vào số nào thì ra danh sách đơn của số đó.")

    // Thẻ từng hãng (S3b): Tháng này lấy bảng tháng, kỳ khác lấy bảng theo kỳ.
    val src = CarrierChu.source(bundle, month)
    val cards = CarrierChu.cards(src)
    if (cards.isEmpty()) return
    val total = CarrierChu.total(src).coerceAtLeast(1.0)
    val start = if (month) ms else a
    val end = if (month) today else b
    Row(Modifier.padding(top = 6.dp), verticalAlignment = Alignment.Bottom) {
        T("Theo từng đơn vị vận chuyển (${period.title})", 15.sp, FontWeight.Bold, P.ink, modifier = Modifier.weight(1f))
        T("Chạm thẻ mở trang riêng", 12.sp, color = P.muted)
    }
    cards.forEach { r ->
        val ret = CarrierChu.returnPct(r)
        val name = CarrierChu.fullName(r.carrier)
        run {
            TheTrang(Modifier.clickable { nav.push(Screen.Carrier(CarrierQuery(r.carrier, start, end, pos))) }, padding = PaddingValues(14.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        T(name, 15.sp, FontWeight.Bold, P.ink, 1, Modifier.weight(1f))
                        Box(Modifier.clip(RoundedCornerShape(50)).background(P.vien).padding(horizontal = 8.dp, vertical = 3.dp)) {
                            T("${Fmt.pct(r.orders / total * 100)} tổng đơn", 11.5.sp, FontWeight.SemiBold, P.muted, 1)
                        }
                        Icon(Icons.Filled.ChevronRight, null, Modifier.size(16.dp), tint = P.muted)
                    }
                    Row(verticalAlignment = Alignment.Bottom) {
                        Column(Modifier.weight(1f)) { T("Đơn chuyển đi", 12.sp, color = P.muted); T(Fmt.int(r.orders), 20.sp, FontWeight.ExtraBold, P.ink) }
                        Column(horizontalAlignment = Alignment.End) { T("Doanh số chuyển đi", 12.sp, color = P.muted); T(if (an) "•••" else Fmt.shortMoney(r.net), 17.sp, FontWeight.Bold, P.ink) }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(Triple("Đang giao", r.shipping, false), Triple("Đã nhận", r.delivered, false), Triple("Hoàn (${Fmt.pct(ret)})", r.returned, Nguong.hoanDo(ret)), Triple("Huỷ", r.cancelled, false)).forEach { (l, v, red) ->
                            Column(Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).background(if (red) C.badSoft else P.vien).padding(horizontal = 8.dp, vertical = 6.dp)) {
                                T(l, 10.5.sp, FontWeight.Medium, if (red) C.bad else P.muted, 1); T(Fmt.int(v), 13.5.sp, FontWeight.Bold, if (red) C.bad else P.ink, 1)
                            }
                        }
                    }
                    if (r.carrier == "Khác") Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(P.vien).padding(horizontal = 10.dp, vertical = 7.dp)) { T(CarrierChu.otherNote(bundle), 11.5.sp, FontWeight.Medium, P.muted) }
                }
            }
        }
    }
}

// ---------- Đơn MKT do CSKH chốt ----------

private class MkDong(val id: String, val ten: String, val phu: String, val tiLe: String, val mo: () -> Unit)

/** Khối ở tab MKT, theo kỳ và POS của tab; đang xem một team thì theo team đó. 403/404/405 hoặc limited: ẩn khối. */
@Composable fun MktCskhBlock(start: String, end: String, pos: String, teamId: String?) {
    val nav = LocalNav.current
    val row = MktCskhChu.dongXem(null, teamId)
    var hidden by remember(start, end, pos, row) { mutableStateOf(false) }
    val d = load("mkt-cskh", start, end, pos, row) {
        try { MktCskhBao.from(Api.get(MktCskhChu.path(start, end, pos, row))).also { hidden = MktCskhChu.an(it) } }
        catch (e: Exception) { if (MktCskhChu.an(e)) { hidden = true; null } else throw e }
    }
    val cacMuc = MktCskhChu.cacMuc(row)
    var muc by remember(row) { mutableStateOf(cacMuc[0]) }
    var all by remember(row, muc) { mutableStateOf(false) }
    var info by remember { mutableStateOf(false) }
    if (hidden) return
    fun mo(title: String, cell: String, r: String, sp: String? = null) = nav.push(Screen.MktOrders(MktCskhChu.donPath(start, end, pos, cell, r, sp), title))
    // 29/12: chép theo iPhone bản 32 (MktCskhKhoi): thẻ trắng, tên 16 đậm, nút (i) giải thích.
    TheTrangKhoi {
        Row(verticalAlignment = Alignment.CenterVertically) {
            T("Đơn MKT do CSKH chốt", 16.sp, FontWeight.Bold, P.ink, modifier = Modifier.weight(1f)); CornerSquare(Icons.Outlined.Info) { info = true }
        }
        val b = d.data
        val dong = b?.let { MktCskhChu.dong(it, row) }
        if (b == null || dong == null) {
            if (d.error != null) { ErrorLine(d.error); OutlineButton("Tải lại") { d.reload() } } else Thinking()
            return@TheTrangKhoi
        }
        T(MktCskhChu.phamVi(start, end, pos), 11.sp, color = C.inkSoft)
        Row(horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.Bottom) {
            Column { Rolling(MktCskhChu.tiLe(dong.cskhOrderRate), 26.sp); T("theo số đơn", 11.sp, color = C.inkSoft) }
            Column { Rolling(MktCskhChu.tiLe(dong.cskhNetRate), 20.sp, FontWeight.SemiBold); T("theo doanh thu", 11.sp, color = C.inkSoft) }
        }
        SoRow("Đơn MKT đã chốt", value = "${Fmt.int(dong.orders)} đơn", note = HideMoney.money(dong.net)) { mo("Đơn MKT đã chốt", "chot", dong.row) }
        SoRow("CSKH chốt", value = "${Fmt.int(dong.cskhOrders)} đơn", note = HideMoney.money(dong.cskhNet)) { mo("Đơn MKT do CSKH chốt", "chotCskh", dong.row) }
        SoRow("Sale chốt", value = "${Fmt.int(dong.saleOrders)} đơn", note = HideMoney.money(dong.saleNet)) { mo("Đơn MKT do Sale chốt", "chotSale", dong.row) }
        if (dong.otherOrders > 0) SoRow("Người bán khác (không tính vào Sale)", value = "${Fmt.int(dong.otherOrders)} đơn", note = HideMoney.money(dong.otherNet), small = true) {
            mo("Đơn MKT do người bán khác chốt", "chotKhac", dong.row)
        }
        if (cacMuc.size > 1) Segmented(if (muc in cacMuc) muc else cacMuc[0], cacMuc.map { it to it }) { muc = it }
        val m = if (muc in cacMuc) muc else cacMuc[0]
        val ds: List<MkDong> = when (m) {
            "Team" -> b.teams.map { x -> MkDong(x.row, x.name, MktCskhChu.dongPhu(x, HideMoney.on, false), MktCskhChu.tiLe(x.cskhOrderRate)) { mo("CSKH chốt · ${x.name}", "chotCskh", x.row) } }
            "Marketer" -> b.marketers.map { x -> MkDong(x.row, x.name, MktCskhChu.dongPhu(x, HideMoney.on, row == "all"), MktCskhChu.tiLe(x.cskhOrderRate)) { mo("CSKH chốt · ${x.name}", "chotCskh", x.row) } }
            else -> b.products.map { p ->
                MkDong("sp:${p.key}", p.name, "CSKH chốt ${Fmt.int(p.cskhOrders)}/${Fmt.int(p.orders)} đơn" + (p.cskhQuantity?.let { " · SL ${Fmt.int(it)}" } ?: "") +
                    (p.cskhLineTotal?.let { " · ${HideMoney.money(it)}" } ?: ""), MktCskhChu.tiLe(p.cskhOrderRate)) { mo("CSKH chốt · ${p.name}", "chotCskh", row, p.key) }
            } + listOfNotNull(b.gifts?.let { g ->
                MkDong("sp:${g.key}", "${g.name} (để riêng, không tính tiền)", "CSKH chốt ${Fmt.int(g.cskhOrders)}/${Fmt.int(g.orders)} đơn" + (g.cskhQuantity?.let { " · SL ${Fmt.int(it)}" } ?: ""),
                    MktCskhChu.tiLe(g.cskhOrderRate)) { mo("CSKH chốt · ${g.name}", "chotCskh", row, "qua") }
            })
        }
        if (ds.isEmpty()) T("Chưa có đơn chốt trong kỳ.", 12.sp, color = C.inkSoft)
        (if (all) ds else ds.take(8)).forEachIndexed { i, x ->
            Row(Modifier.fillMaxWidth().clickable { x.mo() }.padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) { T(x.ten, 13.sp, maxLines = 1); T(x.phu, 11.sp, color = C.inkSoft, maxLines = 2) }
                T(x.tiLe, 13.sp, FontWeight.SemiBold)
            }
            if (i < (if (all) ds.size else minOf(8, ds.size)) - 1) Divider0()
        }
        if (ds.size > 8) OutlineButton(if (all) "Thu gọn" else "Xem hết ${ds.size}") { all = !all }
        if (m == "Sản phẩm") T("Một đơn nhiều sản phẩm được đếm ở từng sản phẩm, nên cộng cột đơn ở đây lớn hơn tổng đơn MKT.", 11.sp, color = C.inkSoft)
    }
    if (info) InfoSheet("Đơn MKT do CSKH chốt", (listOf(MktCskhChu.GIAI_THICH) + (d.data?.definitions?.toSortedMap()?.values ?: emptyList())).joinToString("\n\n")) { info = false }
}

/** Danh sách đơn của một số trong khối Đơn MKT do CSKH chốt (GET /api/reports/marketing/don). */
@Composable fun MktOrdersScreen(path: String, title: String) {
    val d = load(path) { MktDonBao.from(Api.get(path)) }
    SubPage(title, d.loading && d.data != null, { d.reload() }) {
        val b = d.data
        if (b == null) { if (d.error != null) { ErrorLine(d.error); OutlineButton("Tải lại") { d.reload() } } else Thinking(); return@SubPage }
        if (b.laSo) {
            // Ô Số ĐT về (việc 11): danh sách số điện thoại, như bấm ô Số về trên web.
            T("${Fmt.int(b.count ?: b.phones.size.toDouble())} số điện thoại", 17.sp, FontWeight.Bold)
            if (b.truncated) T("Hiện ${Fmt.int(b.phones.size)} số đầu.", 11.sp, color = C.inkSoft)
            if (b.phones.isEmpty()) Panel { T("Không có số.", 13.sp, color = C.inkSoft) }
            else Panel(0.dp) {
                b.phones.forEachIndexed { i, p ->
                    Column(Modifier.padding(12.dp)) {
                        Row { T(p.phone, 13.sp, FontWeight.SemiBold, modifier = Modifier.weight(1f)); T(if (p.closed) "Đã chốt" else "Chưa chốt", 12.sp, color = if (p.closed) C.good else C.inkSoft) }
                        T(listOfNotNull(p.seller?.let { "Sale $it" }, p.orders?.let { "${Fmt.int(it)} đơn" }, p.firstAt?.let { Fmt.day(it) }).joinToString(" · "), 11.sp, color = C.inkSoft, maxLines = 1)
                    }
                    if (i < b.phones.lastIndex) Divider0()
                }
            }
            return@SubPage
        }
        T("${Fmt.int(b.count ?: b.orders.size.toDouble())} đơn · ${if (HideMoney.on) "•••" else Fmt.money(b.money ?: 0.0)}", 17.sp, FontWeight.Bold)
        if (b.truncated) T("Hiện ${Fmt.int(b.orders.size)} đơn đầu.", 11.sp, color = C.inkSoft)
        if (b.orders.isEmpty()) Panel { T("Không có đơn.", 13.sp, color = C.inkSoft) }
        else Panel(0.dp) {
            b.orders.forEachIndexed { i, o ->
                Column(Modifier.padding(12.dp)) {
                    Row { T(listOfNotNull(o.orderId, o.pos).filter { it.isNotEmpty() }.joinToString(" · "), 13.sp, FontWeight.SemiBold, modifier = Modifier.weight(1f)); T(HideMoney.money(o.net ?: 0.0), 13.sp) }
                    if (o.items.isNotEmpty()) T(o.items.joinToString(", ") { "${it.first} ×${Fmt.int(it.second)}" }, 11.sp, color = C.inkSoft, maxLines = 2)
                    T(listOfNotNull(o.seller?.let { "Người bán $it" }, o.status, o.createdAt?.let { Fmt.day(it) }).joinToString(" · "), 11.sp, color = if (o.bad) C.bad else C.inkSoft, maxLines = 1)
                }
                if (i < b.orders.lastIndex) Divider0()
            }
        }
    }
}

// ---------- Trang một nhân viên ----------

/** Trang chi tiết một nhân viên (StaffDetail.swift): tỷ lệ chốt, doanh thu chốt, số chia / đơn tạo, trạng thái và lý do chưa chốt. */
@Composable fun StaffDetailScreen(opened: StaffDetailQuery, openedPeriod: Period) {
    val nav = LocalNav.current
    var period by remember { mutableStateOf(openedPeriod) }
    var pos by remember { mutableStateOf(opened.pos) }
    val (a, b) = period.range
    val query = opened.copy(start = a, end = b, pos = pos)
    var missing by remember(query) { mutableStateOf(false) }
    val d = load("staff-detail", query.path) {
        try { Api.get(query.path) } catch (e: Exception) { if (e is ApiError && (e.code == 404 || e.code == 405)) { missing = true; null } else throw e }
    }
    var reason by remember(query) { mutableStateOf<String?>(null) }
    var status by remember(query) { mutableStateOf<String?>(null) }
    SubPage("${opened.name} · ${query.teamLabel}", d.loading && d.data != null, { d.reload() }) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            PeriodMenu(period) { period = it }
            PosSelectMenu(pos, modifier = Modifier.weight(1f)) { pos = it }
        }
        ScopeStrip(ScopeText.line(period, pos, opened.product))
        if (missing) {
            Panel { T(StaffDetailChu.MISSING, 13.sp, color = C.inkSoft); OutlineButton("Xem đơn chốt") { nav.push(Screen.Orders(query.closedOrders)) } }
            return@SubPage
        }
        val r = d.data
        if (r == null) { if (d.error != null) { ErrorLine(d.error); OutlineButton("Tải lại") { d.reload() } } else { Thinking(); Skeleton() }; return@SubPage }
        val s = r["summary"]; val p = r["previousSummary"]; val base = r["base"]
        // Thẻ tỷ lệ chốt + doanh thu chốt.
        Card18 {
            Row(verticalAlignment = Alignment.Top) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    T("Tỷ lệ chốt", 12.sp, FontWeight.Bold, C.inkSoft)
                    if (query.isSale) RateChip(s["rate"].dn, "close") else T(Fmt.pct(s["rate"].dn), 20.sp, FontWeight.Bold)
                    T(StaffDetailChu.fraction(s["rateTop"].dn, s["rateDen"].dn, r["rateBase"].s == "assigned"), 11.sp, color = C.inkSoft)
                    StaffDetailChu.delta(s["rate"].dn, p["rate"].dn)?.let { T(it, 11.sp, color = C.inkSoft) }
                }
                Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    T("Doanh thu chốt", 12.sp, color = C.inkSoft)
                    Rolling(if (s.isObject) HideMoney.money(s["closedNet"].d) else "—", 24.sp)
                    T("Giá trị TB đơn ${s["averageOrder"].dn?.let { if (HideMoney.on) "•••" else Fmt.short(it) } ?: "—"} · ${StaffDetailChu.phones(s["assignedPhones"].dn)}", 11.sp, color = C.inkSoft)
                }
            }
            PrimaryButton("Xem đơn chốt (${s["closedOrders"].dn?.let { Fmt.int(it) } ?: "—"})", tint = C.brand) { nav.push(Screen.Orders(query.closedOrders)) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (s["assignedHidden"].b) NumCell("Số chia", "—", StaffDetailChu.HIDDEN, modifier = Modifier.weight(1f))
                else NumCell("Số chia", s["assignedOrders"].dn?.let { Fmt.int(it) } ?: "—", StaffDetailChu.phones(s["assignedPhones"].dn), modifier = Modifier.weight(1f)) { nav.push(Screen.Orders(query.orders("assigned", "Đơn chia"))) }
                NumCell("Đơn tạo", s["orders"].dn?.let { Fmt.int(it) } ?: "—", StaffDetailChu.phones(s["createdPhones"].dn), modifier = Modifier.weight(1f)) { nav.push(Screen.Orders(query.orders("created", "Đơn tạo"))) }
            }
        }
        // Trạng thái đơn chưa chốt.
        val statuses = r["statuses"].list
        val open = statuses.filter { !it["closed"].b }
        fun tint(key: String): Color = when (key) { "new" -> C.blue; "cancelled" -> C.bad; "confirmed" -> C.warn; "returned" -> C.bad; else -> C.inkSoft }
        Card18 {
            Row(verticalAlignment = Alignment.Top) {
                T(StaffDetailChu.statusTitle(base["kind"].s), 14.sp, FontWeight.Bold, modifier = Modifier.weight(1f))
                T("Chưa chốt · ${Fmt.int(base["open"].d)} đơn", 11.sp, FontWeight.SemiBold, C.brand)
            }
            StackedBar(open.map { Triple(it["label"].s, it["n"].d, tint(it["key"].s)) })
            open.chunked(2).forEach { pair ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    pair.forEach { st ->
                        val key = st["key"].s; val tap = key == "new" || key == "cancelled"; val on = status == key
                        Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(C.cell).border(if (on) 2.dp else 1.dp, if (on) C.brand else C.line, RoundedCornerShape(12.dp))
                            .clickable(enabled = tap) { status = if (on) null else key }.padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            T(st["label"].s, 11.sp, color = C.inkSoft); T("${Fmt.int(st["n"].d)} đơn", 13.sp, FontWeight.Bold)
                        }
                    }
                    if (pair.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            T(StaffDetailChu.base(base["total"].d, base["closed"].d, base["open"].d), 11.sp, color = C.inkSoft)
            r["definitions"]["closed"].str?.takeIf { it.isNotEmpty() }?.let { T(it, 11.sp, color = C.inkSoft) }
        }
        // Lý do chưa chốt và các đơn chưa chốt.
        val orders = r["orders"].list
        val visible = orders.filter { (reason == null || it["reason"].s == reason) && (status == null || it["group"].s == status) }
        Card18 {
            T(StaffDetailChu.reasons(base["open"].d), 14.sp, FontWeight.Bold)
            if (base["open"].d == 0.0) T(StaffDetailChu.NO_OPEN, 11.sp, color = C.inkSoft)
            r["reasons"].list.forEach { x ->
                val on = reason == x["reason"].s
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(C.cell).clickable { reason = if (on) null else x["reason"].s }.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(7.dp).clip(RoundedCornerShape(4.dp)).background(when (x["kind"].s) { "tag" -> C.warn; "note" -> C.brand; else -> C.inkSoft }))
                    Spacer(Modifier.width(6.dp))
                    T(x["reason"].s, 13.sp, FontWeight.SemiBold, maxLines = 2, modifier = Modifier.weight(1f))
                    T(StaffDetailChu.counts(x["byStatus"]["new"].d, x["byStatus"]["cancelled"].d), 11.sp, FontWeight.Bold)
                    if (on) T(" ✓", 12.sp, FontWeight.Bold, C.brand)
                }
            }
            r["otherTags"].list.takeIf { it.isNotEmpty() }?.let { tags ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(C.cell).padding(10.dp)) {
                    T("Thẻ khác trên đơn chưa chốt", 13.sp, FontWeight.SemiBold, modifier = Modifier.weight(1f))
                    T(tags.joinToString(", ") { "${it["tag"].s} · ${Fmt.int(it["n"].d)}" }, 11.sp, FontWeight.Bold)
                }
            }
            if (r["reasonsPartial"].b) T(StaffDetailChu.PARTIAL, 11.sp, color = C.inkSoft)
            r["definitions"]["reasons"].str?.takeIf { it.isNotEmpty() }?.let { T(it, 11.sp, color = C.inkSoft) }
            reason?.let { OutlineButton("Đang lọc: $it ✕") { reason = null } }
            status?.let { k -> OutlineButton("Đang lọc: ${statuses.firstOrNull { it["key"].s == k }?.get("label")?.s ?: k} ✕") { status = null } }
            T("Đơn chưa chốt", 13.sp, FontWeight.Bold)
            visible.forEach { o ->
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(C.cell).clickable { nav.push(Screen.Order(o["id"].s)) }.padding(10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        T("Đơn #${o["orderId"].s} · ${o["statusName"].s}", 13.sp, FontWeight.SemiBold, maxLines = 1, modifier = Modifier.weight(1f))
                        T(HideMoney.money(o["net"].d), 13.sp, FontWeight.Bold); Icon(Icons.Filled.ChevronRight, null, Modifier.size(14.dp), tint = C.inkSoft)
                    }
                    T(listOfNotNull(o["posName"].str ?: Pos.short(o["posId"].s), o["marketerName"].str, Fmt.dateTime(o["at"].str), o["reason"].str).filter { it.isNotEmpty() }.joinToString(" · "), 11.sp, color = C.inkSoft, maxLines = 2)
                    o["tags"].strings.takeIf { it.isNotEmpty() }?.let { T("Thẻ: " + it.joinToString(", "), 11.sp, color = C.inkSoft) }
                    o["note"].str?.takeIf { it.isNotEmpty() }?.let { T("Ghi chú đơn: $it", 11.sp, color = C.inkSoft) }
                }
            }
            if (r["hasMore"].b) T(StaffDetailChu.more(orders.size, base["open"].d), 11.sp, color = C.inkSoft)
        }
    }
}
