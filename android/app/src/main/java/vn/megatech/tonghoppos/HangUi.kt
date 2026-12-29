package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.HorizontalDivider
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

// Trang riêng một hãng vận chuyển (iPhone CarrierDetailView): tổng của hãng, theo dự án, theo ngày, đơn gần đây.
// Mở từ thẻ hãng ở tab Vận đơn và từ thẻ báo cáo `app://hang?ma=…`. Logic thuần ở Hang.kt.

@Composable fun CarrierDetailScreen(q: CarrierQuery) {
    val nav = LocalNav.current
    val ten = CarrierDetailChu.ten(q)
    var moi by remember { mutableStateOf(false) }
    val d = load("hang", q, moi) {
        val j = Api.get(CarrierDetailChu.path(q, moi))
        CarrierDetail.from(j, q.carrier) ?: throw IllegalStateException("Máy chủ chưa có trang riêng của hãng. Xem trên web.")
    }
    val don = load("hang-don", q) { runCatching { Api.orders(CarrierDetailChu.donTatCa(q), 1)["orders"].list }.getOrDefault(emptyList()) }
    SubPage(ten, refreshing = d.loading && d.data != null, onRefresh = { moi = true; d.reload(); don.reload() }) {
        Card18 {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    T(ten, 17.sp, FontWeight.Bold)
                    T(CarrierDetailChu.ky(q) + " · " + (if (q.pos.isEmpty()) "Tất cả POS" else "POS " + Pos.name(q.pos)), 11.sp, color = C.inkSoft)
                }
                Box(Modifier.clip(RoundedCornerShape(50)).background(C.good).clickable { nav.push(Screen.Orders(CarrierDetailChu.donTatCa(q))) }.padding(horizontal = 12.dp, vertical = 7.dp)) {
                    T("Danh sách đơn", 12.sp, FontWeight.SemiBold, Color.White)
                }
            }
        }
        val v = d.data
        if (v == null) {
            if (d.error != null) { ErrorLine(d.error); OutlineButton("Tải lại") { d.reload() } }
            else { Skeleton(150.dp); Skeleton(180.dp); Skeleton(220.dp) }
            return@SubPage
        }
        v.luc?.let { T("Số tính lúc ${Fmt.dateTime(it)}", 11.sp, color = C.inkSoft) }
        val s = v.summary
        val ret = CarrierDetailChu.hoanPct(s.orders, s.returned)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            NumCell("Đơn chuyển đi", Fmt.int(s.orders), "Đang giao ${Fmt.int(s.shipping)}", modifier = Modifier.weight(1f)) { nav.push(Screen.Orders(CarrierDetailChu.donTatCa(q))) }
            NumCell("Doanh số chuyển đi", HideMoney.money(s.net), "Đã nhận ${Fmt.int(s.delivered)}", modifier = Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            NumCell("Đơn hoàn", "${Fmt.int(s.returned)} (${Fmt.pct(ret)})", if (Nguong.hoanDo(ret)) "Vượt ngưỡng 7%" else "Trong ngưỡng an toàn", red = Nguong.hoanDo(ret), modifier = Modifier.weight(1f))
            NumCell("Đơn huỷ", Fmt.int(s.cancelled), "Sau khi chuyển đi", modifier = Modifier.weight(1f))
        }
        if (q.carrier == "Khác" && v.otherPartners.isNotEmpty()) Panel(0.dp) {
            T("Tên đối tác gốc trên Pancake", 15.sp, FontWeight.Bold, modifier = Modifier.padding(14.dp))
            v.otherPartners.forEach { (n, c) ->
                HorizontalDivider(color = C.line)
                Row(Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) { T(n, 14.sp, FontWeight.Medium, modifier = Modifier.weight(1f)); T("${Fmt.int(c)} đơn", 14.sp, FontWeight.Bold) }
            }
        }
        Panel(0.dp) {
            T("Theo dự án", 15.sp, FontWeight.Bold, modifier = Modifier.padding(start = 14.dp, top = 14.dp, end = 14.dp, bottom = 6.dp))
            HangBangDau("Dự án")
            if (v.byPos.isEmpty()) T("Chưa có dữ liệu theo dự án trong kỳ.", 13.sp, color = C.inkSoft, modifier = Modifier.padding(14.dp))
            v.byPos.forEach { r ->
                val tenPos = r.posName?.takeIf { it.isNotEmpty() && Pos.name(r.posId) == r.posId } ?: Pos.name(r.posId)
                HangDong(tenPos, r.orders, r.delivered, r.returned, r.net, Nguong.hoanDo(CarrierDetailChu.hoanPct(r.orders, r.returned))) {
                    nav.push(Screen.Orders(CarrierDetailChu.donPos(q, r, tenPos)))
                }
            }
        }
        Panel(0.dp) {
            T("Theo ngày", 15.sp, FontWeight.Bold, modifier = Modifier.padding(start = 14.dp, top = 14.dp, end = 14.dp, bottom = 6.dp))
            val cot = CarrierDetailChu.cot(v.byDay)
            if (cot.isNotEmpty()) Box(Modifier.padding(horizontal = 14.dp)) { BarChart(cot) }
            HangBangDau("Ngày")
            if (v.byDay.isEmpty()) T("Chưa có dữ liệu theo ngày trong kỳ.", 13.sp, color = C.inkSoft, modifier = Modifier.padding(14.dp))
            v.byDay.forEach { r -> HangDong(Fmt.day(r.day), r.orders, r.delivered, r.returned, r.net, false) { nav.push(Screen.Orders(CarrierDetailChu.donNgay(q, r))) } }
        }
        Panel(0.dp) {
            Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                T("Danh sách đơn ${CarrierDetailChu.maNgan(q.carrier)}", 15.sp, FontWeight.Bold, modifier = Modifier.weight(1f))
                T("Xem tất cả ›", 13.sp, FontWeight.SemiBold, C.good, modifier = Modifier.clickable { nav.push(Screen.Orders(CarrierDetailChu.donTatCa(q))) })
            }
            val ds = don.data.orEmpty()
            if (ds.isEmpty() && !don.loading) T("Bấm \"Xem tất cả\" để duyệt toàn bộ đơn của $ten.", 13.sp, color = C.inkSoft, modifier = Modifier.padding(14.dp))
            ds.take(8).forEach { o ->
                HorizontalDivider(color = C.line)
                Row(Modifier.fillMaxWidth().clickable { o["id"].str?.let { nav.push(Screen.Order(it)) } }.padding(horizontal = 14.dp, vertical = 9.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        T(listOfNotNull(o["orderId"].sn, o["customer"].str ?: o["customerName"].str).joinToString(" · "), 13.sp, FontWeight.SemiBold, maxLines = 1)
                        T(listOfNotNull(o["statusName"].str, o["posName"].str, o["trackingCode"].str).joinToString(" · "), 11.sp, color = C.inkSoft, maxLines = 1)
                    }
                    T(HideMoney.money(o["net"].d), 13.sp, FontWeight.Bold)
                    Icon(Icons.Filled.ChevronRight, null, Modifier.size(16.dp), tint = C.inkSoft)
                }
            }
        }
        T("Số riêng của Vận đơn, không cộng vào tổng công ty.", 11.sp, color = C.inkSoft)
    }
}

@Composable private fun HangBangDau(dau: String) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        T(dau, 11.sp, FontWeight.SemiBold, C.inkSoft, modifier = Modifier.weight(1f))
        listOf("Đơn chuyển đi" to 78, "Đã nhận" to 54, "Hoàn" to 44, "DS chuyển đi" to 78).forEach { (t, w) -> T(t, 11.sp, FontWeight.SemiBold, C.inkSoft, 1, Modifier.width(w.dp), TextAlign.End) }
    }
    HorizontalDivider(color = C.line)
}

@Composable private fun HangDong(ten: String, orders: Double, delivered: Double, returned: Double, net: Double, hoanDo: Boolean, mo: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable { mo() }.padding(horizontal = 14.dp, vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        T(ten, 13.sp, FontWeight.Medium, modifier = Modifier.weight(1f))
        T(Fmt.int(orders), 13.sp, modifier = Modifier.width(78.dp), align = TextAlign.End)
        T(Fmt.int(delivered), 13.sp, modifier = Modifier.width(54.dp), align = TextAlign.End)
        T(Fmt.int(returned), 13.sp, color = if (hoanDo) C.bad else C.ink, modifier = Modifier.width(44.dp), align = TextAlign.End)
        T(if (HideMoney.on) "•••" else Fmt.short(net), 13.sp, modifier = Modifier.width(78.dp), align = TextAlign.End)
    }
}

/** Dải "Đang xem" của tab Marketing khi lọc một sản phẩm (iPhone MarketingView.filterLine). */
@Composable fun MktSpDangXem(product: String, bo: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        T("Đang xem", 12.sp, color = C.inkSoft); Spacer(Modifier.width(6.dp))
        Row(Modifier.clip(RoundedCornerShape(50)).background(C.cell).clickable { bo() }.padding(horizontal = 10.dp, vertical = 5.dp), verticalAlignment = Alignment.CenterVertically) {
            T(MktSpChu.ten(product), 12.sp, FontWeight.SemiBold, maxLines = 1); Spacer(Modifier.width(4.dp)); Icon(Icons.Filled.Close, null, Modifier.size(14.dp), tint = C.inkSoft)
        }
        Spacer(Modifier.width(8.dp))
        T("Bỏ lọc", 12.sp, color = C.inkSoft, modifier = Modifier.clickable { bo() })
    }
}

/** Khối "Hiệu quả theo sản phẩm" (/api/marketing/analytics): số của sản phẩm đang lọc và danh sách sản phẩm để chạm lọc. */
@Composable fun MktSpBlock(start: String, end: String, pos: String, product: String?, chon: (String?) -> Unit) {
    val all = load("mkt-sp", start, end, pos) { try { MktSpBao.from(Api.get(MktSpChu.path(start, end, pos, null))) } catch (e: Exception) { if (KhoiAn.an(e)) null else throw e } }
    val mot = load("mkt-sp1", start, end, pos, product) { if (product == null) null else MktSpBao.from(Api.get(MktSpChu.path(start, end, pos, product))) }
    val ds = all.data?.products.orEmpty()
    if (ds.isEmpty() && product == null) return
    // 29/12: chép theo iPhone bản 32 (MarketingView, bảng Sản phẩm): thẻ trắng, tên 16 đậm, dòng kẻ mảnh, dòng đang chọn tô xanh.
    TheTrangKhoi {
        T("Hiệu quả theo sản phẩm", 16.sp, FontWeight.Bold, P.ink)
        T(MktSpChu.CACH_TINH, 12.sp, color = P.muted)
        if (product != null) {
            val c = mot.data?.current
            if (c == null) { if (mot.error != null) ErrorLine(mot.error) else Skeleton(90.dp) }
            else {
                T(MktSpChu.ten(product) + " · ${Fmt.dayRange(start, end)}", 12.sp, FontWeight.SemiBold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NumCell("Doanh thu MKT", HideMoney.money(c.net), "${Fmt.int(c.closed)} đơn chốt", modifier = Modifier.weight(1f))
                    NumCell("Chi phí quảng cáo", HideMoney.money(c.cost), c.roas?.let { "ROAS " + Fmt.dec2(it) }, modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NumCell("Số về", Fmt.int(c.phones), c.costPerLead?.let { "CP/số " + HideMoney.money(it) }, modifier = Modifier.weight(1f))
                    NumCell("Chi phí / đơn chốt", c.costPerClosed?.let { HideMoney.money(it) } ?: "—", modifier = Modifier.weight(1f))
                }
            }
        }
        Column {
            ds.forEachIndexed { i, p ->
                val dang = p.product == product
                Row(Modifier.fillMaxWidth().heightIn(min = 52.dp).clip(RoundedCornerShape(12.dp)).background(if (dang) P.brand.copy(alpha = .1f) else Color.Transparent).clickable { chon(MktSpChu.chon(product, p.product)) }.padding(horizontal = 8.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        T(MktSpChu.ten(p.product), 14.sp, FontWeight.SemiBold, if (dang) P.accent else P.ink, 1)
                        MktSpChu.phu(p)?.let { T(it, 12.sp, color = P.muted, maxLines = 2) }
                        T("${Fmt.int(p.so.phones)} số ĐT · ${Fmt.int(p.so.closed)} đơn chốt · ROAS ${p.so.roas?.let { Fmt.dec2(it) } ?: "—"}", 12.sp, color = P.muted, maxLines = 1)
                    }
                    T(HideMoney.money(p.so.net), 14.sp, FontWeight.Bold, if (dang) P.accent else P.ink)
                }
                if (i < ds.lastIndex) Box(Modifier.fillMaxWidth().height(1.dp).background(P.vien))
            }
        }
        T("Chạm một dòng để xem riêng, chạm lại để bỏ.", 12.sp, color = P.muted)
    }
}
