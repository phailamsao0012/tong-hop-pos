package vn.megatech.tonghoppos

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.Info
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

// Đợt 2 Android "đủ như iPhone": các mục số liệu Sale, CSKH, Marketing, Vận đơn (Tổng quan ở Overview.kt).
// Mỗi mục: dải kỳ một chạm (Hôm nay | Hôm qua | 7 ngày | Tháng này | Tháng trước | Khác…), chọn POS, dòng "Đang xem…",
// rồi các khối số; kỳ và POS chung giữa các mục (AppPos, như AppNav của iPhone) và truyền vào mọi khối.
// Bấm vào số mở danh sách đơn đúng kỳ, đúng POS. Không cộng Sale với CSKH. Vận đơn không gọi là bán hàng / chốt / doanh thu.
// Tài khoản xem mình / team: máy chủ tự thu số về mình / team; khối nào bị 403 thì ẩn, không báo lỗi.

/** Số POS được cấp (tài khoản không phải chủ): dòng phạm vi ghi "N POS được cấp" thay "Tất cả POS". */
private fun grantedPos(): Int = Auth.info?.takeIf { it.role != "owner" }?.posIds?.size ?: 0

/** Bộ chọn kỳ + POS + dòng phạm vi dùng chung (ThanhKy + PosChipRow + ScopeLine của iPhone). */
// 29/12: chép theo iPhone bản 32: thanh kỳ 4 ô (Hôm nay | 7 ngày | Tháng | Khác) thay dải chip; các kỳ khác trong bảng "Khác".
@Composable fun ScopeBar(pos: Boolean = true, team: Boolean = false) {
    val ps = posScope()
    val period = ps.period
    ThanhKyChon(period) { ps.period = it }
    val coTeam = team && !ps.scoped
    if (pos || coTeam) Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (pos) Box(Modifier.weight(1f)) { PosChipRow(ps.pos.ifEmpty { null }, label = null, allLabel = "Mọi POS") { ps.pos = it ?: "" } }
        else Spacer(Modifier.weight(1f))
        if (coTeam) HrTeamChip()
    }
    ScopeStrip(ScopeText.line(period, if (pos) ps.pos else null, ps.product, grantedPos()))
}

@Composable fun ScopeStrip(text: String) {
    // 29/12: chép theo iPhone bản 32: dòng "Đang xem" trên thẻ trắng bo 14, chữ mờ.
    val shape = RoundedCornerShape(14.dp)
    Box(Modifier.fillMaxWidth().bongNhe(shape).clip(shape).background(P.card).padding(horizontal = 14.dp, vertical = 10.dp)) { T(text, 12.5.sp, color = P.muted) }
}

/** 403 / 404 / 405: khối ẩn (vai trò không được xem hoặc máy chủ cũ), không phải lỗi tải. */
private fun hidden(e: Throwable) = e is ApiError && (e.code == 403 || e.code == 404 || e.code == 405)

/** /api/reports/sections theo kỳ, POS, nhóm đơn đang chọn; null khi khối bị ẩn. */
@Composable private fun loadSections(): Loader<J?> {
    val ps = posScope()
    val period = ps.period; val (a, b) = period.range
    val ids = ps.ids; val product = ps.product
    return load("sections", period.key, ps.pos, product) {
        try { Api.sections(a, b, ids, product) } catch (e: Exception) { if (hidden(e)) null else throw e }
    }
}

/** Ô số chạm được: nhãn ghi rõ là số gì, số, dòng phụ; đỏ khi vượt ngưỡng. */
@Composable fun NumCell(label: String, value: String, note: String? = null, red: Boolean = false, modifier: Modifier = Modifier, extra: (@Composable () -> Unit)? = null, onClick: (() -> Unit)? = null) {
    Column(modifier.clip(RoundedCornerShape(12.dp)).background(C.cell).then(if (onClick != null) Modifier.clickable { onClick() } else Modifier).padding(10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            T(label, 12.sp, color = C.inkSoft, maxLines = 2, modifier = Modifier.weight(1f))
            if (onClick != null) Icon(Icons.Filled.ChevronRight, null, Modifier.size(14.dp), tint = C.inkSoft)
        }
        if (extra != null) extra() else T(value, 17.sp, FontWeight.Bold, if (red) C.bad else C.ink, 1)
        if (note != null) T(note, 11.sp, color = C.inkSoft, maxLines = 2)
    }
}

/** Thẻ số chính của một mục: tiêu đề, số lớn, dòng phạm vi, (i) cách tính. */
@Composable fun HeroCard(title: String, value: String, scope: String, definition: String?, onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit = {}) {
    var info by remember { mutableStateOf(false) }
    Card18(onClick = onClick) {
        Row(verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f)) { T(title, 15.sp, FontWeight.SemiBold); T(scope, 11.sp, color = C.inkSoft) }
            if (definition != null) CornerSquare(Icons.Outlined.Info) { info = true }
        }
        Rolling(value, 30.sp)
        content()
    }
    if (info && definition != null) InfoSheet(title, definition) { info = false }
}

/** Trang phụ cũ của Sale / CSKH (Trong ca, Data, Cuộc gọi…) mở như trang con có nút quay lại. */
@Composable fun SubTabContent(dept: String, page: String) {
    TabPage {
        when (page) {
            "shift" -> ShiftContent(); "batches" -> BatchesContent(); "pipeline" -> PipelineContent()
            "calls" -> CallsContent(dept); "care" -> CareContent(); "repurchase" -> RepurchaseContent(); "dormant" -> DormantContent(); "cskh-kpi" -> KpiContent()
            else -> CompareContent(dept)
        }
    }
}

@Composable private fun HideMoneyAction() {
    LaunchedEffect(Unit) { HideMoney.load() }
    SquareAction(if (HideMoney.on) Icons.Filled.VisibilityOff else Icons.Filled.Visibility) { HideMoney.toggle() }
}

// ---------- Sale ----------

// 29/12: chép theo iPhone bản 32 (CompareView .summary): thẻ xanh Doanh thu Sale trên cùng, rồi thanh kỳ, bộ lọc,
// bảng từng nhân viên, khối "Nghiệp vụ & Phân tích chuyên sâu". Số và chỗ bấm giữ như cũ.
@Composable fun SaleDataTab() {
    val ps = posScope()
    val nav = LocalNav.current
    val period = ps.period; val pos = ps.pos; val product = ps.product
    val sec = loadSections()
    val def = sec.data?.get("definitions")?.get("Sale")?.sn
    var info by remember { mutableStateOf(false) }
    TabPage(refreshing = sec.loading && sec.data != null, onRefresh = { sec.reload() }, header = { BigHeader("Sale", "Bộ phận Sale · chốt từ Chờ xác nhận") { HideMoneyAction() } }) {
        val s = sec.data?.get("sale")?.takeIf { !it.isNull }
        val closed = { nav.push(Screen.Orders(DrillDown.saleClosed(period, pos, product))) }
        val created = { nav.push(Screen.Orders(DrillDown.saleCreated(period, pos, product))) }
        if (s != null) {
            val rate = s["rate"].dn
            val aov = TheXanhChu.aov(s["net"].d, s["orders"].d)
            TheXanhChinh("Doanh thu Sale", PhamViChu.kem(Auth.info?.phamVi, TheXanhChu.phamVi(period, pos, product, grantedPos())), s["net"].d, { Fmt.shortMoney(it) },
                vien = TheXanhChu.vienChot(rate), vienYeu = Nguong.chotSaleDo(rate),
                vienGhiChu = "${Fmt.int(s["closedNow"].d)} ÷ ${Fmt.int(s["created"].d)} số chia · " + (if (PhamViChu.theoTeam(Auth.info?.phamVi)) "cả " + PhamViChu.tenTeam(Auth.info?.phamVi) else "cả bộ phận Sale"), onVien = created,
                stats = listOf(
                    ChiSoChan("Đơn chốt", TheXanhChu.don(s["orders"].d), onClick = closed),
                    ChiSoChan("Giá trị TB", aov?.let { if (HideMoney.on) "•••" else Fmt.shortMoney(it) } ?: "—"),
                    ChiSoChan("Số chia", Fmt.int(s["created"].d), onClick = created),
                ),
                onInfo = if (def != null) ({ info = true }) else null, onSo = closed)
            GhiChuNho("Đơn chốt = chờ XN + đã XN · Giá trị TB = doanh thu Sale ÷ đơn chốt Sale")
            if (Nguong.chotSaleDo(rate)) GhiChuNho("Tỷ lệ chốt dưới 40%: tô đỏ.", bao = true)
            // Thẻ này tính mọi người bán có hậu tố SALE; bảng dưới chỉ người có mã (và theo team khi đang chọn team).
            GhiChuNho(TeamScope.hero("Sale", HrUnit.applies(currentTeam(), "sale") != null))
        } else if (sec.loading) TheXanhCho()
        ScopeBar(team = true)
        HrTeamNotice(HrUnit.applies(currentTeam(), "sale") != null, "Sale")
        ErrorLine(sec.error.takeIf { sec.data == null })
        TenMuc("Theo nhân viên Sale")
        GhiChuNho("Số từng người · ${ScopeText.text(period, pos, product, grantedPos())}. Chạm số để xem đơn của người đó.")
        StaffTableBlock("sale", period, pos)
        val links = SALE_TABS.filter { it.id != "compare" && Auth.canView(it.id) }
        NhomChuyenSau(NghiepVu.TEN_SALE, buildList<@Composable () -> Unit> {
            links.forEach { t ->
                val d = NghiepVu.sale(t.id, t.title)
                val (icon, tint) = when (t.id) {
                    "batches" -> Icons.Filled.MoveToInbox to DeptColor.cskh
                    "shift" -> Icons.Filled.Timeline to Color(0xFFD97706)
                    else -> Icons.Filled.Inventory2 to P.brand
                }
                val row: @Composable () -> Unit = { DongChuyenSau(icon, tint, d.title, d.sub) { nav.push(Screen.SubTabPage("sale", t.id)) } }
                add(row)
            }
            if (s != null) {
                val row: @Composable () -> Unit = { DongChuyenSau(Icons.Filled.FindInPage, C.blue, NghiepVu.DON_CHOT_TEN, NghiepVu.DON_CHOT_PHU, TheXanhChu.don(s["orders"].d), closed) }
                add(row)
            }
        })
    }
    if (info && def != null) InfoSheet("Doanh thu Sale", def) { info = false }
}

// ---------- CSKH ----------

// 29/12: chép theo iPhone bản 32 (CskhHubHome): thẻ xanh Doanh thu CSKH (chân: Đơn chốt, Tự chăm lại, Từ Marketing),
// rồi thanh kỳ, bộ lọc, bảng từng nhân viên, "Quản lý chuyên sâu CSKH". Số CSKH tính riêng, không cộng với Sale.
@Composable fun CskhDataTab() {
    val ps = posScope()
    val nav = LocalNav.current
    val period = ps.period; val pos = ps.pos; val product = ps.product
    val sec = loadSections()
    val def = sec.data?.get("definitions")?.get("CSKH")?.sn
    var info by remember { mutableStateOf(false) }
    TabPage(refreshing = sec.loading && sec.data != null, onRefresh = { sec.reload() }, header = { BigHeader("CSKH", "Khách cũ và khách MKT đưa về") { HideMoneyAction() } }) {
        val c = sec.data?.get("cskh")?.takeIf { !it.isNull }
        val closed = { nav.push(Screen.Orders(DrillDown.cskhClosed(period, pos, product))) }
        if (c != null) {
            val an = HideMoney.on
            fun tien(v: Double) = if (an) "•••" else Fmt.shortMoney(v)
            TheXanhChinh("Doanh thu CSKH", PhamViChu.kem(Auth.info?.phamVi, TheXanhChu.phamVi(period, pos, product, grantedPos())), c["net"].d, { Fmt.shortMoney(it) },
                stats = listOf(
                    ChiSoChan("Đơn chốt", TheXanhChu.don(c["orders"].d), onClick = closed),
                    ChiSoChan("Tự chăm lại", tien(c["self"]["net"].d)),
                    ChiSoChan("Từ Marketing", tien(c["fromMkt"]["net"].d)),
                ),
                onInfo = if (def != null) ({ info = true }) else null, onSo = closed) {
                T("Tự chăm lại ${TheXanhChu.don(c["self"]["orders"].d)} · Từ Marketing ${TheXanhChu.don(c["fromMkt"]["orders"].d)} · Giá trị TB ${c["aov"].dn?.let { tien(it) } ?: "—"}",
                    13.sp, color = Color.White.copy(alpha = .86f), maxLines = 2)
            }
            GhiChuNho("Giá trị TB = doanh thu CSKH ÷ đơn chốt")
            GhiChuNho(TeamScope.hero("CSKH", HrUnit.applies(currentTeam(), "cskh") != null))
        } else if (sec.loading) TheXanhCho()
        ScopeBar(team = true)
        HrTeamNotice(HrUnit.applies(currentTeam(), "cskh") != null, "CSKH")
        ErrorLine(sec.error.takeIf { sec.data == null })
        // Việc 9 (plan 2027-01-01-danh-muc-sep): Xếp hạng CSKH hôm nay, Cuộc gọi hôm nay, Khách đang cầm, KPI tháng CSKH,
        // rồi Hẹn gọi lại, Mua lần đầu, công cụ. Hai khối "hôm nay" luôn tính hôm nay, không theo thanh kỳ.
        TenMuc(CskhHomNayChu.XEP_HANG)
        GhiChuNho("Số từng người · ${ScopeText.text(Period.Today, pos, product, grantedPos())}. Chạm số để xem đơn của người đó.")
        StaffTableBlock("cskh", Period.Today, pos)
        CskhGoiHomNayBlock(pos)
        CskhKhachCamBlock(pos)
        CskhKpiThangBlock(pos, ps.ids)
        CskhHenGoiBlock(pos)
        CskhMuaDauBlock(period, pos)
        val links = CSKH_TABS.filter { it.id != "compare" && Auth.canView(it.id) }
        NhomChuyenSau(NghiepVu.TEN_CSKH, links.map<SubTab, @Composable () -> Unit> { t ->
            val d = NghiepVu.cskh(t.id, t.title)
            val (icon, tint) = when (t.id) {
                "calls" -> Icons.Filled.PhoneInTalk to P.brand
                "care" -> Icons.Filled.Groups to DeptColor.cskh
                "repurchase" -> Icons.Filled.Autorenew to C.good
                "dormant" -> Icons.Filled.HourglassBottom to Color(0xFFD97706)
                else -> Icons.Filled.TrackChanges to C.purple
            }
            val row: @Composable () -> Unit = { DongChuyenSau(icon, tint, d.title, d.sub) { nav.push(Screen.SubTabPage("cskh", t.id)) } }
            row
        })
    }
    if (info && def != null) InfoSheet("Doanh thu CSKH", def) { info = false }
}

// ---------- Marketing ----------

@Composable fun MktDataTab(initialTeam: String? = null, initialProduct: String? = null) {
    val ps = posScope()
    val nav = LocalNav.current
    val period = ps.period; val pos = ps.pos
    val (a, b) = period.range
    // Bộ lọc của trang (MarketingView): một marketer hoặc một team, một sản phẩm của sheet chi phí ("" = chưa ghi sản phẩm).
    var marketerId by rememberSaveable { mutableStateOf<String?>(null) }
    var teamId by rememberSaveable { mutableStateOf(initialTeam) }
    var product by rememberSaveable { mutableStateOf(initialProduct) }
    val sec = loadSections()
    val an0 = loadMktPhanTich(a, b, pos, marketerId, teamId, product, bao403 = true)
    // Bảng KPI tháng luôn theo cả tháng này, mọi người (cùng POS); kỳ đang xem là cả tháng và không lọc thì dùng chung số.
    val today = VNDate.str(VNDate.today())
    val kpiYM = today.take(7)
    val mStart = "$kpiYM-01"
    val laThang = a == mStart && b == today && marketerId == null && teamId == null && product == null
    val thang = loadMktPhanTich(mStart, today, pos, null, null, null)
    val targets = load("mkt-targets", kpiYM) { try { Api.targets(kpiYM) } catch (e: Exception) { if (KhoiAn.an(e)) null else throw e } }
    var mktInfo by remember { mutableStateOf(false) }
    TabPage(refreshing = (sec.loading || an0.loading) && an0.data != null, onRefresh = { sec.reload(); an0.reload(); thang.reload() }, header = { BigHeader("Marketing", "Đơn có Marketer · chốt = đã xác nhận") { HideMoneyAction() } }) {
        // 29/12: chép theo iPhone bản 32 (MarketingView.hero): thẻ xanh trên cùng, số lớn DT New (thiếu thì Doanh thu MKT),
        // dòng phụ Doanh thu MKT cả khách cũ, viên tỷ lệ chốt, chân thẻ Chi phí quảng cáo / Đơn lên / Giá trị TB; rồi thanh kỳ, bộ lọc.
        // Số lớn không bấm được, như iPhone.
        val m = sec.data?.get("mkt")?.takeIf { !it.isNull }
        val mktDef = sec.data?.get("definitions")?.get("MKT")?.sn
        if (m != null) {
            val an = HideMoney.on
            fun tien(v: Double?) = v?.let { if (an) "•••" else Fmt.shortMoney(it) } ?: "—"
            val k = SoMkt.chon(null, m)
            val phu = (if (k.laNew) "Doanh thu MKT ${tien(m["net"].d)}, cả khách cũ · " else "") +
                "${Fmt.int(m["orders"].d)} đơn đã xác nhận · " + PhamViChu.kem(Auth.info?.phamVi, TheXanhChu.phamVi(period, pos, "all", grantedPos()))
            TheXanhChinh(k.nhan, phu, k.so ?: m["net"].d, { Fmt.shortMoney(it) },
                vien = TheXanhChu.vienChot(m["rate"].dn), vienGhiChu = "${Fmt.int(m["closedNow"].d)} ÷ ${Fmt.int(m["created"].d)} đơn lên",
                stats = listOf(
                    ChiSoChan("Chi phí quảng cáo", tien(m["cost"].dn)),
                    ChiSoChan("Đơn lên", Fmt.int(m["created"].d)) { nav.push(Screen.Orders(DrillDown.mktCreated(period, pos))) },
                    ChiSoChan("Giá trị TB", tien(m["aov"].dn)),
                ),
                onInfo = if (mktDef != null) ({ mktInfo = true }) else null)
            GhiChuNho(listOfNotNull(if (k.laNew) "DT New = doanh thu MKT từ khách mới" else null, "Đơn lên = đơn MKT tạo trong kỳ", "Giá trị TB = doanh thu ÷ đơn XN",
                if (m["cost"].isNull) "chi phí quảng cáo chưa có số liệu" else if (pos.isNotEmpty()) "chi phí quảng cáo là của mọi POS" else null).joinToString(" · "))
        } else if (sec.loading) TheXanhCho()
        ScopeBar()
        // Việc 10, 11 (01/01/2027): Xếp hạng MKT hôm nay lên đầu các khối; luôn hôm nay, cùng POS (và team đang lọc).
        // Đang xem riêng một marketer thì không hiện bảng xếp hạng.
        if (marketerId == null) XepHangMktBlock(pos, teamId)
        val d = an0.data
        MktDangXem(d, pos, marketerId, teamId, product, { ps.pos = "" }, { marketerId = null; teamId = null }, { product = null },
            { marketerId = null; teamId = null; product = null; ps.pos = "" })
        // 31/12/2026: máy chủ trả 403 (tài khoản không có số MKT): ghi rõ, không báo như lỗi mạng.
        val chan = d == null && an0.code == 403 && an0.error != null
        if (chan) TheTrangKhoi { T(ChanQuyen.KHONG_CO_SO, 13.sp, color = P.muted) }
        else ErrorLine(an0.error.takeIf { d == null })
        if (d != null) {
            val periodLabel = "${period.title} · ${Fmt.dayRange(d.start, d.end)}" + if (marketerId != null || teamId != null || product != null || pos.isNotEmpty()) " · đang lọc" else ""
            // Danh sách theo người đi theo kỳ đang chọn; bảng KPI tháng tách riêng ngay dưới (anh báo 28/12).
            if (d.people.isNotEmpty() && !laThang) {
                val coNew = MktPhanTichChu.coNew(d.people)
                MktKpiThe(if (coNew) "DT New theo người" else "Doanh thu MKT theo người", periodLabel, MktPhanTichChu.kpi(d.people, emptyMap())) { kp ->
                    nav.push(Screen.Orders(MktPhanTichChu.donNguoi(d.start, d.end, pos, kp.id, kp.name, coNew)))
                }
            }
            val src = if (laThang) d else thang.data
            if (src != null && src.people.isNotEmpty()) {
                val coNew = MktPhanTichChu.coNew(src.people)
                val goals = targets.data?.let { MktPhanTichChu.goals(it) } ?: emptyMap()
                MktKpiThe("KPI tháng ${kpiYM.drop(5)}/${kpiYM.take(4)} · " + if (coNew) "DT New theo người" else "Doanh thu MKT theo người", null,
                    MktPhanTichChu.kpi(src.people, if (coNew) goals else emptyMap())) { kp ->
                    nav.push(Screen.Orders(MktPhanTichChu.donNguoi(src.start, src.end, pos, kp.id, kp.name, coNew)))
                }
            }
            MktBieuDo(d)
            MktCoCau(d.current, periodLabel)
        } else if (an0.loading) Skeleton(200.dp)
        // Đơn MKT do CSKH chốt (MktCskh.swift): theo team khi đang xem riêng một team; 403/404/405 thì ẩn.
        MktCskhBlock(a, b, pos, teamId)
        MktSpBlock(a, b, pos, product) { product = it }
        if (d != null) {
            MktChuyenSau(d, marketerId, teamId, product)
            GhiChuNho(MktPhanTichChu.nguon(d, mktPosScope(pos)))
        }
    }
    if (mktInfo) sec.data?.get("definitions")?.get("MKT")?.sn?.let { InfoSheet("Doanh thu MKT", it) { mktInfo = false } }
}

// ---------- Vận đơn ----------

/**
 * Vận đơn tính riêng, không cộng vào tổng công ty. Đơn chuyển đi, doanh số chuyển đi, người lên đơn; không gọi là bán hàng,
 * chốt hay doanh thu. Số từ /api/reports/van-don; cách tính theo sentBasis (ngày gửi hàng hoặc ngày vào Chờ xác nhận).
 */
@Composable fun VanDonTab() {
    val ps = posScope()
    val nav = LocalNav.current
    val period = ps.period; val pos = ps.pos
    val (a, b) = period.range
    val applied = HrUnit.applies(currentTeam(), "all")
    val d = load("van-don", period.key, pos, applied?.id) {
        try { Api.vanDonReport(a, b, ps.ids, applied?.id) } catch (e: Exception) { if (hidden(e)) null else throw e }
    }
    // 31/12/2026: Leader, Mentor chỉ có đơn của team: ghi tên team trước phạm vi, không để như số cả công ty.
    val pv = Auth.info?.phamVi
    val scope = PhamViChu.kem(pv, ScopeText.text(period, pos, "all", grantedPos()))
    var info by remember { mutableStateOf(false) }
    TabPage(refreshing = d.loading && d.data != null, onRefresh = { d.reload() }, header = { BigHeader("Vận đơn", "Tính riêng, không cộng vào tổng công ty") { HideMoneyAction() } }) {
        // 29/12: chép theo iPhone bản 32 (VanDonTabView.theXanh): thẻ xanh Đơn chuyển đi trên cùng, rồi thanh kỳ, POS.
        val v = d.data
        val sent = v?.let { VdBasis.sent(it["sentBasis"].str) } ?: false
        val t = v?.let { VdLine.from(it["total"]) }
        val moDon = { nav.push(Screen.Orders(if (sent) DrillDown.chuyenDi(period, pos) else DrillDown.vanDon(period, pos))) }
        if (v != null && t != null) {
            val an = HideMoney.on
            TheXanhChinh("Đơn chuyển đi", PhamViChu.kem(pv, TheXanhChu.phamVi(period, pos, "all", grantedPos())) + (if (sent) " · theo ngày gửi hàng" else " · theo ngày vào Chờ xác nhận") + " · tính riêng",
                t.sent, { TheXanhChu.don(it) }, money = false,
                vien = TheXanhChu.vienHoan(t.returnRate), vienYeu = Nguong.hoanDo(t.returnRate), vienGhiChu = if (t.returnRate != null) "tỷ lệ hoàn theo số đơn" else null,
                stats = listOf(
                    ChiSoChan("Doanh số chuyển đi", if (an) "•••" else Fmt.shortMoney(t.sentNet)),
                    ChiSoChan("Đã giao nhận", Fmt.int(t.delivered)),
                    ChiSoChan("Không XN được", Fmt.int(t.failed)),
                ),
                onInfo = { info = true }, onSo = moDon) {
                T("Đơn vào Chờ xác nhận ${Fmt.int(t.closed)} · ${Fmt.int(t.waiting)} còn chờ" +
                    (if (t.sent > 0) " · đã giao nhận ${Fmt.pct(t.delivered / t.sent * 100)} đơn chuyển đi" else "") +
                    (t.failRate?.let { " · không XN được ${Fmt.pct(it)} đơn vào chờ XN" } ?: ""), 13.sp, color = Color.White.copy(alpha = .86f), maxLines = 3)
            }
            if (VdBasis.short(v["period"]["start"].str, v["period"]["end"].str, v["sentBasis"].str)) GhiChuNho(VdBasis.SHORT_NOTE)
            GhiChuNho("Chạm số đơn để xem danh sách đơn vào Chờ xác nhận trong kỳ.")
            PhamViChu.vanDonGhiChu(pv)?.let { GhiChuNho(it) }
        } else if (d.loading) TheXanhCho()
        ScopeBar(team = true)
        HrTeamNotice(applied != null, "Tất cả")
        ErrorLine(d.error.takeIf { d.data == null })
        if (v == null || t == null) {
            if (d.loading) Skeleton(140.dp)
            else if (d.error == null) TheTrangKhoi { T("Tài khoản này chưa được xem Vận đơn.", 13.sp, color = P.muted) }
            return@TabPage
        }
        // Đối soát hoàn theo bộ phận người lên đơn (mỗi dòng riêng, không cộng Sale với CSKH).
        val depts = v["sellerDepts"].list.map { VdLine.from(it) }.filter { it.label == "Sale" || it.label == "CSKH" || it.sent > 0 }
        if (depts.isNotEmpty()) TheTrangKhoi {
            T("Đối soát hoàn theo bộ phận người lên đơn", 16.sp, FontWeight.Bold, P.ink)
            T(if (sent) "Đơn gửi & tỷ lệ hoàn theo ngày gửi hàng" else "Theo ngày vào Chờ xác nhận", 12.sp, color = P.muted)
            VdTable(depts)
        }
        // Theo từng hãng vận chuyển (S3) và Vận đơn theo người (anh duyệt 28/12): máy chủ chưa có thì tự ẩn.
        CarrierCards(period, pos)
        VanDonNguoiBlock(a, b, pos)
        // Người gọi xác nhận đơn (từng người).
        val conf = v["confirmers"].list.map { VdLine.from(it) }
        if (conf.isNotEmpty()) TheTrangKhoi {
            T("Người gọi xác nhận đơn", 16.sp, FontWeight.Bold, P.ink)
            T("Đơn vào Chờ xác nhận theo người gọi xác nhận · $scope", 12.sp, color = P.muted)
            conf.sortedByDescending { it.closed }.forEachIndexed { i, c ->
                Row(Modifier.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        T(c.label, 13.sp, FontWeight.SemiBold, maxLines = 1)
                        T("${Fmt.int(c.closed)} vào chờ XN · ${Fmt.int(c.confirmed)} đã XN · ${Fmt.int(c.failed)} không XN được", 11.sp, color = C.inkSoft, maxLines = 1)
                    }
                    T(Fmt.pct(c.confirmRate), 13.sp, FontWeight.Bold)
                }
                if (i < conf.lastIndex) Divider0()
            }
        }
        val reasons = v["reasons"].list
        if (reasons.isNotEmpty()) TheTrangKhoi {
            T("Lý do chưa xác nhận được", 16.sp, FontWeight.Bold, P.ink)
            reasons.forEach { r -> Row { T(r["reason"].s, 13.sp, modifier = Modifier.weight(1f)); T(Fmt.int(r["n"].d) + " đơn", 13.sp, FontWeight.SemiBold) } }
        }
        v["syncedAt"].sn?.let { GhiChuNho("Số Pancake · đồng bộ ${Fmt.dateTime(it)}") }
        if (info) InfoSheet("Cách tính Vận đơn", vanDonDefinitionText(sent)) { info = false }
    }
}

/** Bảng theo bộ phận người lên đơn: cột đầu cố định, phần số cuộn ngang. */
@Composable private fun VdTable(rows: List<VdLine>) {
    Row {
        Column(Modifier.width(64.dp)) {
            Box(Modifier.height(30.dp), contentAlignment = Alignment.CenterStart) { T("Bộ phận", 11.sp, FontWeight.Bold, C.inkSoft) }
            rows.forEach { r -> Box(Modifier.height(46.dp), contentAlignment = Alignment.CenterStart) { T(r.label, 13.sp, FontWeight.SemiBold) } }
        }
        Row(Modifier.weight(1f).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            listOf("Vào chờ XN", "Đơn chuyển đi", "Doanh số chuyển đi", "Hoàn", "% hoàn đơn", "% hoàn giá trị").forEachIndexed { col, head ->
                Column(horizontalAlignment = Alignment.End) {
                    Box(Modifier.height(30.dp), contentAlignment = Alignment.CenterEnd) { T(head, 11.sp, FontWeight.Bold, C.inkSoft, 1) }
                    rows.forEach { r ->
                        Box(Modifier.height(46.dp), contentAlignment = Alignment.CenterEnd) {
                            when (col) {
                                0 -> T(Fmt.int(r.closed), 13.sp, FontWeight.SemiBold)
                                1 -> T(Fmt.int(r.sent), 13.sp, FontWeight.SemiBold)
                                2 -> T(HideMoney.money(r.sentNet), 13.sp)
                                3 -> Column(horizontalAlignment = Alignment.End) { T(Fmt.int(r.returned), 13.sp, FontWeight.SemiBold); T(HideMoney.money(r.returnedNet), 11.sp, color = C.inkSoft) }
                                4 -> RateChip(r.returnRate, "refund")
                                else -> RateChip(r.returnRateNet, "refund")
                            }
                        }
                    }
                }
            }
        }
    }
    T("Hoàn từ 7% tô đỏ, từ 5% tô vàng.", 11.sp, color = C.inkSoft)
}
