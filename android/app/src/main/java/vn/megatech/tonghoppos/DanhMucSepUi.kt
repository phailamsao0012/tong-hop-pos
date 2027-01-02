package vn.megatech.tonghoppos

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope

// Việc 9, 10, 11 (plan docs/plans/2027-01-01-danh-muc-sep, anh duyệt 01/01/2027): các khối mới của tab CSKH và MKT.
// Logic thuần ở DanhMucSepLogic.kt. Khối bị 403/404/405 thì ẩn (máy chủ chặn theo quyền, app không mở rộng).

private fun hom() = VNDate.str(VNDate.today())

/** Nút "i" nhỏ cạnh tên khối (như InfoButton của iPhone): bấm mở chữ giải thích. Vùng chạm 44. */
@Composable fun NutI(ten: String, onClick: () -> Unit) {
    Box(Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button) { onClick() }
        .semantics { contentDescription = "Giải thích: $ten" }, contentAlignment = Alignment.Center) {
        Icon(Icons.Outlined.Info, null, Modifier.size(18.dp), tint = P.muted)
    }
}

// ---------- Việc 9 (sếp 01/01/2027): Xếp hạng CSKH hôm nay, bảng ngay dưới tiêu đề như iPhone ----------

/**
 * Bảng Nhân sự · Đơn chốt · TL chốt · Doanh thu (hôm nay, cùng POS và team). Số lấy đúng dòng bảng từng nhân viên.
 * "So sánh ›" mở bảng đủ cột có So cùng kỳ ngay dưới; chữ giải thích nằm ở nút "i".
 */
@Composable fun CskhXepHangBlock(pos: String, scope: String) =
    XepHangNvBlock("cskh", Period.Today, pos, scope, CskhHomNayChu.XEP_HANG, CskhXepHang.RONG)

/** Bảng xếp hạng gọn của một bộ phận (CSKH hôm nay, Sale theo kỳ); "So sánh ›" mở bảng đủ cột có So cùng kỳ ngay dưới. */
@Composable fun XepHangNvBlock(team: String, period: Period, pos: String, scope: String, tieuDe: String, rong: String) {
    val nav = LocalNav.current
    val (start, end) = period.range
    val positions = if (pos.isEmpty()) emptyList() else listOf(pos)
    val hrTeam = HrUnit.applies(currentTeam(), team)?.id
    val by = if (team == "cskh") "care" else "seller"
    var info by remember { mutableStateOf(false) }
    // Lượt máy thử "xnkho" đi qua bảng đủ cột và So cùng kỳ của Sale: mở sẵn.
    var soSanh by remember { mutableStateOf(BuildConfig.DEBUG && team == "sale" && DebugTour.tour == "xnkho") }
    val d = load("$team-xep-hang", start, end, pos, hrTeam) { Api.staffTable(start, end, positions, team, by, hrTeam) }
    TenMuc(tieuDe, if (soSanh) CskhXepHang.THU_GON else CskhXepHang.SO_SANH, onTrailing = { soSanh = !soSanh },
        extra = { NutI(tieuDe) { info = true } })
    TheTrangKhoi {
        Row(verticalAlignment = Alignment.CenterVertically) {
            CskhXepHang.COT.forEachIndexed { i, c ->
                T(c, 11.5.sp, FontWeight.SemiBold, C.inkSoft, 1, if (i == 0) Modifier.weight(1f) else Modifier.width(if (i == 3) 76.dp else 60.dp),
                    align = if (i == 0) TextAlign.Start else TextAlign.End)
            }
        }
        Divider0()
        val t = d.data
        if (t == null) {
            if (d.error != null) { ErrorLine(d.error); OutlineButton("Tải lại") { d.reload() } } else Thinking()
            return@TheTrangKhoi
        }
        val ds = CskhXepHang.xep(t.staff)
        if (ds.isEmpty()) T(rong, 13.sp, color = C.inkSoft)
        ds.forEachIndexed { i, s ->
            val id = s.sellerId
            Row(Modifier.fillMaxWidth().then(if (id != null) Modifier.clickable {
                nav.push(Screen.StaffOrders(StaffOrderQuery(team, by, start, end, positions, id, false, hrTeam = hrTeam, title = "${s.name.orEmpty()} · tất cả đơn chốt")))
            } else Modifier).padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
                    if (i < 3) { T("Top ${i + 1}", 11.sp, FontWeight.Bold, C.good, 1); Spacer(Modifier.width(6.dp)) }
                    T(s.name.orEmpty(), 13.sp, FontWeight.SemiBold, P.ink, 2)
                }
                T(CskhXepHang.don(s), 13.sp, color = P.ink, maxLines = 1, modifier = Modifier.width(60.dp), align = TextAlign.End)
                T(CskhXepHang.tl(s), 13.sp, color = P.ink, maxLines = 1, modifier = Modifier.width(60.dp), align = TextAlign.End)
                T(CskhXepHang.tien(s, HideMoney.on), 13.sp, FontWeight.Bold, P.ink, 1, Modifier.width(76.dp), align = TextAlign.End)
            }
            if (i < ds.lastIndex) Divider0()
        }
    }
    if (soSanh) StaffTableBlock(team, period, pos, scope = scope, tieuDe = false)
    if (info) InfoSheet(tieuDe, GonChu.bangInfo(team, scope)) { info = false }
}

// ---------- Việc 10, 11: Xếp hạng MKT hôm nay ----------

@Composable fun XepHangMktBlock(pos: String, teamId: String?) {
    val nav = LocalNav.current
    val ngay = hom()
    val path = XhMktChu.path(ngay, pos, teamId)
    var an by remember(path) { mutableStateOf(false) }
    var het by remember(path) { mutableStateOf(false) }
    var info by remember { mutableStateOf(false) }
    val d = load("xh-mkt", path) {
        try { XhMktChu.xep(XhMkt.list(Api.get(path))) } catch (e: Exception) { if (KhoiAn.an(e)) { an = true; null } else throw e }
    }
    if (an) return
    TheTrangKhoi {
        // 01/01/2027: đoạn giải thích chuyển vào nút "i".
        Row(verticalAlignment = Alignment.CenterVertically) {
            T(XhMktChu.TIEU_DE, 16.sp, FontWeight.Bold, P.ink, 1)
            NutI(XhMktChu.TIEU_DE) { info = true }
            Spacer(Modifier.weight(1f))
            T(if (pos.isEmpty()) "Mọi POS" else Pos.short(pos), 12.sp, color = C.inkSoft)
        }
        if (info) InfoSheet(XhMktChu.TIEU_DE, XhMktChu.GIAI_THICH) { info = false }
        val ds = d.data
        if (ds == null) {
            if (d.error != null) { ErrorLine(d.error); OutlineButton("Tải lại") { d.reload() } } else Thinking()
            return@TheTrangKhoi
        }
        if (ds.isEmpty()) { T(XhMktChu.RONG, 12.sp, color = C.inkSoft); return@TheTrangKhoi }
        val hien = if (het) ds else ds.take(10)
        hien.forEachIndexed { i, x ->
            Column(Modifier.padding(vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (i < 3) { T("Top ${i + 1}", 11.sp, FontWeight.Bold, C.good); Spacer(Modifier.width(6.dp)) }
                    T(x.ten, 13.sp, FontWeight.SemiBold, maxLines = 1, modifier = Modifier.weight(1f))
                    x.team?.let { T(it, 11.sp, color = C.inkSoft, maxLines = 1) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    XhMktChu.COT.forEach { c ->
                        val mo = XhMktChu.moDuoc(x, c.ma)
                        Column(Modifier.weight(1f).then(if (mo) Modifier.clickable {
                            nav.push(Screen.MktOrders(XhMktChu.donPath(ngay, pos, c.ma, x.id), XhMktChu.tieuDeDon(c.ma, x.ten)))
                        } else Modifier).padding(vertical = 2.dp)) {
                            T(XhMktChu.chu(x, c.ma, HideMoney.on), 14.sp, if (c.ma == "dt") FontWeight.Bold else FontWeight.SemiBold, maxLines = 1)
                            T(c.ten, 11.sp, color = C.inkSoft, maxLines = 1)
                        }
                    }
                }
            }
            if (i < hien.lastIndex) Divider0()
        }
        if (ds.size > 10) OutlineButton(if (het) "Thu gọn" else "Xem hết ${ds.size} người") { het = !het }
    }
}

// ---------- Việc 9: các khối tab CSKH ----------

/** Cuộc gọi hôm nay (luôn hôm nay). Bấm mở trang Cuộc gọi CSKH (mặc định Hôm nay). */
@Composable fun CskhGoiHomNayBlock(pos: String = "") {
    val nav = LocalNav.current
    val ngay = hom()
    var an by remember { mutableStateOf(false) }
    val d = load("cskh-goi-hom-nay", ngay, pos) { try { CskhHomNayChu.goi(Api.calls(ngay, ngay, "cskh", if (pos.isEmpty()) emptyList() else listOf(pos))) } catch (e: Exception) { if (KhoiAn.an(e)) { an = true; null } else throw e } }
    if (an) return
    TenMuc(CskhHomNayChu.CUOC_GOI, "Chi tiết ›", onTrailing = { nav.push(Screen.Calls("cskh")) })
    TheTrangKhoi {
        val g = d.data
        if (g == null) { if (d.error != null) { ErrorLine(d.error); OutlineButton("Tải lại") { d.reload() } } else Thinking(); return@TheTrangKhoi }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            NumCell("Tổng cuộc gọi", Fmt.int(g.cuocGoi), "${g.nguoiGoi} người gọi", modifier = Modifier.weight(1f)) { nav.push(Screen.Calls("cskh")) }
            NumCell("Số khách đã gọi", Fmt.int(g.khach), "hôm nay", modifier = Modifier.weight(1f)) { nav.push(Screen.Calls("cskh")) }
        }
        g.top.forEachIndexed { i, (_, ten, n) ->
            Row(Modifier.fillMaxWidth().clickable { nav.push(Screen.Calls("cskh")) }.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                T(ten, 13.sp, maxLines = 1, modifier = Modifier.weight(1f)); T("${Fmt.int(n)} cuộc gọi", 13.sp, FontWeight.SemiBold)
            }
            if (i < g.top.lastIndex) Divider0()
        }
        GhiChuNho("Cuộc gọi = một ghi chú trên hồ sơ khách ở Pancake · hôm nay · " + (if (pos.isEmpty()) "mọi POS được xem" else "POS " + Pos.name(pos)))
    }
}

/** Khách đang cầm: lâu chưa chăm lên đầu; bấm khách ra hồ sơ, bấm tiêu đề ra trang Khách theo nhân viên. */
@Composable fun CskhKhachCamBlock(pos: String = "") {
    val nav = LocalNav.current
    var an by remember { mutableStateOf(false) }
    val d = load("cskh-khach-cam", pos) { try { Api.care("", "note_old", 0, "", 1, if (pos.isEmpty()) emptyList() else listOf(pos)) } catch (e: Exception) { if (KhoiAn.an(e)) { an = true; null } else throw e } }
    if (an) return
    val (tong, rows) = d.data?.let { CskhHomNayChu.khachCam(it) } ?: (null to emptyList())
    // 01/01/2027: số Cần note = summary.can (như Tổng quan và danh sách canNote=1); bấm mở danh sách đó.
    val can = d.data?.let { CanNote.so(it["summary"]) }
    TenMuc("Khách đang cầm" + (tong?.let { " (${Fmt.int(it)})" } ?: ""), "Xem hết ›", onTrailing = { nav.push(Screen.SubTabPage("cskh", "care")) })
    TheTrangKhoi {
        if (d.data == null) { if (d.error != null) { ErrorLine(d.error); OutlineButton("Tải lại") { d.reload() } } else Thinking(); return@TheTrangKhoi }
        if (can != null && can > 0) T(CanNote.dongKhachCam(can), 13.sp, FontWeight.SemiBold, C.bad, modifier = Modifier.clickable { nav.push(Screen.Page(CanNote.TRANG)) })
        if (rows.isEmpty()) T("Chưa có khách được giao.", 12.sp, color = C.inkSoft)
        rows.forEachIndexed { i, r ->
            val dn = r["daysSinceNote"].dn
            Row(Modifier.fillMaxWidth().clickable { nav.push(Screen.Customer(r["posId"].s, r["phone"].s)) }.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    T(r["name"].sn ?: r["phone"].s, 13.sp, FontWeight.SemiBold, maxLines = 1)
                    T(listOfNotNull(r["posName"].sn, r["assignedName"].sn).joinToString(" · "), 11.sp, color = C.inkSoft, maxLines = 1)
                }
                T(if (dn != null) "${Fmt.int(dn)} ngày chưa chăm" else "chưa note", 12.sp, FontWeight.SemiBold, if (dn == null || dn > 20) C.bad else if (dn > 7) C.warn else C.good)
            }
            if (i < rows.lastIndex) Divider0()
        }
    }
}

/** KPI tháng CSKH: doanh thu CSKH cả tháng này so KPI tháng (cùng hàm KPI của Tổng quan). Bấm số ra đơn chốt CSKH tháng này. */
@Composable fun CskhKpiThangBlock(pos: String, ids: List<String>) {
    val nav = LocalNav.current
    val today = VNDate.today()
    val ym = today.toString().take(7); val day = today.dayOfMonth; val dim = today.lengthOfMonth()
    val d = load("cskh-kpi-thang", ym, pos) {
        coroutineScope {
            val sec = async { runCatching { Api.sections("$ym-01", today.toString(), ids, "all") }.getOrNull() }
            val t = async { runCatching { Api.targets(ym) } }
            val l = async { runCatching { Api.hrTeams() } }
            val c = async { if (pos.isNotEmpty()) runCatching { Api.employees("cskh") } else null }
            val src = KpiSource(t.await().getOrNull()?.get("items")?.list ?: emptyList(), l.await().getOrNull() ?: emptyList(), null, c.await()?.getOrNull()?.list, null,
                t.await().exceptionOrNull()?.let { loadErrorText(it) })
            sec.await()?.get("cskh")?.takeIf { !it.isNull } to deptKpi(src, "cskh", pos, day, dim)
        }
    }
    val (c, k) = d.data ?: (null to null)
    if (d.data != null && c == null) return
    TheTrangKhoi {
        val net = c?.get("net")?.d ?: 0.0
        Row(verticalAlignment = Alignment.CenterVertically) {
            T("KPI tháng CSKH", 16.sp, FontWeight.Bold, P.ink, modifier = Modifier.weight(1f))
            T("tháng ${ym.drop(5)}/${ym.take(4)}", 12.sp, color = C.inkSoft)
        }
        if (c == null) { if (d.error != null) ErrorLine(d.error) else Thinking(); return@TheTrangKhoi }
        SoDong("Đạt", HideMoney.money(net) + (k?.let { " / ${HideMoney.money(it.goal)}" } ?: "")) {
            nav.push(Screen.Orders(DrillDown.cskhClosed(Period.Month, pos)))
        }
        if (k != null && k.goal > 0) {
            Bar(minOf(1.0, net / k.goal), DeptColor.cskh, 8.dp)
            val ok = net + 1 >= k.pace
            T((if (ok) "Đạt ${Fmt.pct0(net / k.goal * 100)} · KPI thực tế tới nay " else "${Fmt.pct0(net / k.goal * 100)} · chậm hơn KPI thực tế (") + HideMoney.money(k.pace) + if (ok) "" else ")",
                12.sp, FontWeight.SemiBold, if (ok) C.good else C.bad)
        } else T("KPI tháng chưa chia chỉ tiêu trên web.", 12.sp, color = C.inkSoft)
    }
}

@Composable private fun SoDong(nhan: String, so: String, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable { onClick() }.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        T(nhan, 13.sp, color = C.inkSoft, modifier = Modifier.weight(1f)); T(so, 15.sp, FontWeight.Bold)
    }
}

/** Hẹn gọi lại hôm nay (lịch hẹn thật máy chủ trả). */
@Composable fun CskhHenGoiBlock(pos: String) {
    val ngay = hom()
    var an by remember { mutableStateOf(false) }
    val d = load("cskh-hen", ngay, pos) { try { CskhHomNayChu.hen(Api.get(CskhHomNayChu.s2Path(ngay, pos)), pos) } catch (e: Exception) { if (KhoiAn.an(e)) { an = true; null } else throw e } }
    if (an) return
    TheTrangKhoi {
        T("Hẹn gọi lại hôm nay", 16.sp, FontWeight.Bold, P.ink)
        val ds = d.data
        if (ds == null) { if (d.error != null) ErrorLine(d.error) else Thinking(); return@TheTrangKhoi }
        if (ds.isEmpty()) T("Chưa có lịch hẹn gọi lại nào đến giờ trong hôm nay.", 12.sp, color = C.inkSoft)
        ds.forEachIndexed { i, h ->
            Row(Modifier.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    T(h.ten, 13.sp, FontWeight.SemiBold, maxLines = 1)
                    T(listOfNotNull(h.so, Pos.short(h.posId), h.ghiChu).joinToString(" · "), 11.sp, color = C.inkSoft, maxLines = 1)
                }
                T(h.luc, 13.sp, FontWeight.Bold, C.good)
            }
            if (i < ds.lastIndex) Divider0()
        }
    }
}

/** Khách CSKH mua lần đầu gì (theo kỳ đang chọn). */
@Composable fun CskhMuaDauBlock(period: Period, pos: String) {
    val (a, b) = period.range
    var an by remember(a, b, pos) { mutableStateOf(false) }
    val d = load("cskh-mua-dau", a, b, pos) { try { CskhHomNayChu.muaDau(Api.get(CskhHomNayChu.originPath(a, b, pos))) } catch (e: Exception) { if (KhoiAn.an(e)) { an = true; null } else throw e } }
    val m = d.data
    if (an || (m != null && m.nhom.isEmpty())) return
    TheTrangKhoi {
        T("Khách CSKH mua lần đầu gì", 16.sp, FontWeight.Bold, P.ink)
        if (m == null) { if (d.error != null) ErrorLine(d.error) else Thinking(); return@TheTrangKhoi }
        T("Đơn đầu tiên trong đời của ${Fmt.int(m.tong)} khách mua lại · ${period.title}", 11.sp, color = C.inkSoft)
        m.nhom.forEachIndexed { i, (ten, n) ->
            Row(Modifier.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                T(ten, 13.sp, maxLines = 1, modifier = Modifier.weight(1f))
                T(Fmt.int(n), 13.sp, FontWeight.Bold, modifier = Modifier.width(56.dp))
                T(CskhHomNayChu.tyTrong(n, m.tong), 12.sp, color = C.good, modifier = Modifier.width(56.dp))
            }
            if (i < m.nhom.lastIndex) Divider0()
        }
    }
}
