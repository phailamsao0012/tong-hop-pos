package vn.megatech.tonghoppos

// Tệp thuần (không android.*, không compose): phần còn lại của "Android giống iPhone" (29/12), chép theo iPhone bản 32:
// bảng theo hãng ở tab Vận đơn (VanDonTabView.swift), Danh bạ (ChatExtras.swift ChatContacts), trang phân tích Marketing
// (MarketingView.swift), khay "+" của phòng chat (ChatRoom.swift toolsGridDrawer), ô mật khẩu ở tấm duyệt QR (Approvals.swift).
// Không đổi số hay cách tính. Có bài kiểm JVM (ConLaiTest.kt).

// ---------- Vận đơn theo hãng ----------

/** Bảng "Theo hãng" và "Theo hãng vận chuyển" của tab Vận đơn: mỗi số mở đúng danh sách đơn chuyển đi của hãng đó. */
object HangBang {
    /** Đơn chuyển đi theo ngày gửi hàng của một hãng (OrderQuery của iPhone: basis=sent, dem=chuyen-di, group, carrier). */
    fun don(start: String, end: String, pos: String, group: String, carrier: String, title: String) =
        OrderQuery(start, end, if (pos.isEmpty()) emptyList() else listOf(pos), group = group, basis = "sent", dem = "chuyen-di", title = title, carrier = carrier)
    /** Bốn cột bấm được của bảng tháng: (nhóm đơn, tiền tố tiêu đề). */
    val COT = listOf("shipped" to "Đơn chuyển đi", "delivered" to "Đã nhận", "returned" to "Đơn hoàn", "cancelled" to "Đơn hủy")
    fun tieuDe(group: String, carrier: String): String = (COT.firstOrNull { it.first == group }?.second ?: "Đơn chuyển đi") + " · " + CarrierChu.fullName(carrier)
    /** "từ 01/MM" theo ngày đầu tháng của gói số. */
    fun tuNgay(monthStart: String): String = "01/" + monthStart.drop(5).take(2)
    /** Dòng của bảng, giữ thứ tự máy chủ trả. */
    fun dong(source: J): List<CarrierRow> = source["rows"].list.mapNotNull { CarrierRow.from(it) }
    /** Phần đơn của một hãng trên tổng đơn chuyển đi của kỳ (tổng 0 thì chia cho 1, như iPhone). */
    fun phanDon(r: CarrierRow, total: Double): Double = r.orders / maxOf(1.0, total) * 100
}

// ---------- Danh bạ ----------

/** Danh bạ nội bộ (ChatContacts của iPhone): lọc không dấu theo tên, team, chức danh; nhóm theo team (trống là "Khác"), xếp theo tên nhóm. */
object DanhBa {
    fun nhom(people: List<ChatPerson>, q: String): List<Pair<String, List<ChatPerson>>> =
        ChatGroups.filter(people, q).groupBy { it.team.ifEmpty { "Khác" } }.toSortedMap().map { (k, v) -> k to v }
    fun tieuDe(n: Int) = "Danh bạ ($n)"
    fun tenNhom(team: String, n: Int) = "$team ($n)"
    /** Thấy dòng "Sơ đồ Phòng ban & Nhân sự": xem được people hoặc overview, hoặc là chủ hệ thống. */
    fun thayPhongBan(owner: Boolean, canView: (String) -> Boolean) = owner || canView("people") || canView("overview")
    fun dongPhu(p: ChatPerson) = listOfNotNull(p.title, p.team).filter { it.isNotBlank() }.joinToString(" · ")
}

// ---------- Khay "+" của phòng chat ----------

/** Báo cáo nhanh POS (sendLivePosReport của iPhone): lấy số thật từ /api/reports/overview đúng POS, kỳ đang chọn. */
object BaoCaoNhanh {
    fun tieuDe(pos: String, period: Period) = (if (pos.isEmpty()) "Tất cả POS" else Pos.name(pos)) + " · " + period.title
    /** Lệch so kỳ trước: kỳ trước 0 hoặc tăng vọt quá 200% (kỳ trước chưa đủ ngày) thì không hiện % lệch. */
    fun lech(now: Double, prev: Double?): String? {
        if (prev == null || prev <= 0) return null
        val d = (now - prev) / prev * 100
        if (d > 200) return null
        return (if (d >= 0) "+" else "") + Fmt.pct(d)
    }
    /** Chữ thẻ "[BÁO CÁO POS] …" từ trả lời của /api/reports/overview; thiếu tổng thì null (không gửi số mẫu). */
    fun tuOverview(j: J, pos: String, period: Period): String? {
        val t = j["current"]["total"].takeIf { it.isObject } ?: return null
        val net = t["closedNet"].d; val orders = t["closedOrders"].d
        val delta = lech(net, j["compare"]["total"]["closedNet"].dn)?.let { "$it so với kỳ trước" }
            ?: "Tỷ lệ chốt ${Fmt.pct(t["rate"].dn ?: t["closeRate"].dn ?: (if (t["orders"].d > 0) orders / t["orders"].d * 100 else null))}"
        return ChatRich.posSnap(tieuDe(pos, period), Fmt.money(net), "${Fmt.int(orders)} đơn chốt", delta)
    }
}

/** Nhắc hẹn nhóm (ZaloCreateReminderSheet): "HH:mm · ngày", tiêu đề bắt buộc. */
object NhacHenChu {
    fun taoDuoc(title: String) = title.isNotBlank()
    fun luc(gio: Int, phut: Int, ngay: java.time.LocalDate, today: java.time.LocalDate): String {
        val hm = "%02d:%02d".format(gio, phut)
        val d = when (ngay) { today -> "Hôm nay"; today.plusDays(1) -> "Ngày mai"; today.minusDays(1) -> "Hôm qua"; else -> "%02d/%02d/%d".format(ngay.dayOfMonth, ngay.monthValue, ngay.year) }
        return "$hm · $d"
    }
}

// ---------- Tấm duyệt QR: xác nhận bằng mật khẩu ----------

object DuyetMatKhau {
    /** Nút "Xác nhận" của ô mật khẩu: đã chọn số, có mật khẩu, không đang gửi, chưa hết hạn. */
    fun duoc(pick: Int?, password: String, busy: Boolean, het: Boolean) = pick != null && password.isNotEmpty() && !busy && !het
    const val NHAC = "Chưa xác thực được bằng vân tay / khuôn mặt. Có thể xác nhận bằng mật khẩu MEGATECH."
}

// ---------- Trang phân tích Marketing (/api/marketing/analytics) ----------

/** Một ô số Marketing (RoasMetrics). ROAS, chi phí / đơn, chi phí / số chỉ tính marketer có chi phí (coveredNet…). */
data class MktSo(
    val cost: Double, val net: Double, val closed: Double, val orders: Double, val phones: Double,
    val coveredNet: Double?, val roas: Double?, val costPerClosed: Double?, val costPerLead: Double?,
    val newNet: Double?, val cskhNet: Double?, val otherNet: Double?,
) {
    /** Một phần doanh thu thuộc marketer chưa có chi phí nên không vào ROAS. */
    val partial: Boolean get() = net > (coveredNet ?: net) + 0.5
    companion object {
        fun from(j: J) = MktSo(j["cost"].d, j["net"].d, j["closed"].d, j["orders"].d, j["phones"].d, j["coveredNet"].dn, j["roas"].dn,
            j["costPerClosed"].dn, j["costPerLead"].dn, j["newNet"].dn, j["cskhNet"].dn, j["otherNet"].dn)
    }
}

data class MktNguoiA(val id: String, val name: String, val teamId: String, val picked: Boolean, val m: MktSo)
data class MktTeamA(val id: String, val name: String, val people: Double, val m: MktSo)
data class MktSpA(val product: String, val matched: List<String>, val linked: Boolean, val m: MktSo)
data class MktMoc(val key: String, val m: MktSo)

data class MktPhanTich(
    val start: String, val end: String, val prevStart: String, val prevEnd: String, val cutoff: String?, val costUntil: String?,
    val bucket: String, val marketerName: String?, val teamName: String?, val current: MktSo, val prev: MktSo,
    val timeline: List<MktMoc>, val people: List<MktNguoiA>, val teams: List<MktTeamA>, val products: List<MktSpA>,
) {
    companion object {
        fun from(j: J): MktPhanTich? {
            if (!j["current"].isObject) return null
            return MktPhanTich(j["period"]["start"].s, j["period"]["end"].s, j["previous"]["start"].s, j["previous"]["end"].s,
                j["previous"]["cutoff"].str, j["previous"]["costUntil"].str, j["bucket"].str ?: "day",
                j["filters"]["marketerName"].str, j["filters"]["teamName"].str, MktSo.from(j["current"]), MktSo.from(j["prev"]),
                j["timeline"].list.mapNotNull { p -> p["key"].str?.let { MktMoc(it, MktSo.from(p)) } },
                j["people"].list.mapNotNull { p -> p["id"].str?.let { MktNguoiA(it, p["name"].s, p["teamId"].s, p["picked"].bn ?: true, MktSo.from(p)) } },
                j["teams"].list.mapNotNull { p -> p["id"].str?.let { MktTeamA(it, p["name"].s, p["people"].d, MktSo.from(p)) } },
                j["products"].list.map { p -> MktSpA(p["product"].str ?: "", p["matched"].strings, p["linked"].b, MktSo.from(p)) })
        }
    }
}

/** Cách xếp của bảng Marketer / Team (MktSort của iPhone). Tên, chi phí / đơn, chi phí / số xếp tăng dần. */
enum class MktXep(val label: String) {
    Name("Tên"), Cost("Chi phí quảng cáo"), Net("Doanh thu"), Roas("ROAS"), Closed("Đơn chốt"), Phones("Số ĐT về"), Cpc("Chi phí / đơn"), Cpl("Chi phí / số ĐT");
    val ascending: Boolean get() = this == Name || this == Cpc || this == Cpl
    fun value(m: MktSo): Double? = when (this) { Name -> null; Cost -> m.cost; Net -> m.net; Roas -> m.roas; Closed -> m.closed; Phones -> m.phones; Cpc -> m.costPerClosed; Cpl -> m.costPerLead }
    companion object { fun tu(raw: String?) = entries.firstOrNull { it.name == raw } ?: Phones }
}

/** Bốn bảng tách của trang phân tích: Marketer, Team, Sản phẩm, theo mốc thời gian. */
enum class MktTach { People, Teams, Products, Time }

object MktPhanTichChu {
    data class Dong(val id: String, val name: String, val sub: String?, val m: MktSo, val active: Boolean = false, val dim: Boolean = false)

    fun path(start: String, end: String, pos: String, marketerId: String?, teamId: String?, product: String?): String =
        "/api/marketing/analytics?start=${Q.value(start)}&end=${Q.value(end)}&posIds=${Q.value(pos)}" +
            (if (marketerId != null) "&marketerId=${Q.value(marketerId)}" else if (teamId != null) "&teamId=${Q.value(teamId)}" else "") +
            (product?.let { "&product=${Q.value(it)}" } ?: "")
    fun donVi(bucket: String) = when (bucket) { "week" -> "Tuần"; "month" -> "Tháng"; else -> "Ngày" }
    /** Nhãn một mốc: "Tháng MM/YYYY", "Tuần dd/MM" hoặc "dd/MM". */
    fun nhanMoc(key: String, bucket: String): String {
        val p = key.split("-")
        if (bucket == "month" && p.size >= 2) return "Tháng ${p[1]}/${p[0]}"
        if (p.size == 3) return (if (bucket == "week") "Tuần " else "") + "${p[2]}/${p[1]}"
        return key
    }
    fun tieuDe(t: MktTach, bucket: String) = when (t) {
        MktTach.People -> "Xếp hạng Marketer"; MktTach.Teams -> "Phân tích Team MKT"; MktTach.Products -> "Hiệu quả theo Sản phẩm"; MktTach.Time -> "Đối chiếu theo ${donVi(bucket)}"
    }
    fun tenSp(p: String) = p.ifEmpty { "Chưa ghi sản phẩm" }
    fun roas(v: Double?) = if (v == null || v.isNaN() || v.isInfinite()) "—" else Fmt.dec2(v)

    /** Dòng của bảng đang chọn, xếp như iPhone: theo cột xếp, rồi số ĐT về giảm dần, rồi tên, rồi mã. */
    fun dong(d: MktPhanTich, t: MktTach, xep: MktXep, marketerId: String?, teamId: String?, product: String?): List<Dong> {
        val r = when (t) {
            MktTach.People -> d.people.filter { teamId == null || marketerId != null || it.picked }
                .map { Dong(it.id, it.name, null, it.m, it.id == marketerId, marketerId != null && it.id != marketerId) }
            MktTach.Teams -> d.teams.map { Dong(it.id, it.name, "${Fmt.int(it.people)} marketer", it.m, it.id == teamId && marketerId == null) }
            MktTach.Products -> d.products.map { x ->
                val sub = if (x.linked) "Khớp đơn: " + x.matched.take(3).joinToString(", ") else if (x.product.isNotEmpty()) "Chưa khớp nhãn / sản phẩm nào trên đơn Pancake" else null
                Dong(x.product, tenSp(x.product), sub, x.m, x.product == product)
            }
            MktTach.Time -> d.timeline.reversed().map { Dong(it.key, nhanMoc(it.key, d.bucket), null, it.m) }
        }
        if (t != MktTach.People && t != MktTach.Teams) return r
        return r.sortedWith { a, b ->
            val names = a.name.compareTo(b.name)
            if (xep == MktXep.Name) { if (names != 0) return@sortedWith names }
            else {
                val av = xep.value(a.m); val bv = xep.value(b.m)
                if (av != null && bv != null && av != bv) return@sortedWith if (xep.ascending) av.compareTo(bv) else bv.compareTo(av)
                if (av != null && bv == null) return@sortedWith -1
                if (av == null && bv != null) return@sortedWith 1
            }
            if (a.m.phones != b.m.phones) return@sortedWith b.m.phones.compareTo(a.m.phones)
            if (names != 0) return@sortedWith names
            a.id.compareTo(b.id)
        }
    }

    /** Chạm một dòng: chạm lại dòng đang chọn thì bỏ lọc. Trả (marketer, team, sản phẩm) mới. */
    fun chon(t: MktTach, id: String, marketerId: String?, teamId: String?, product: String?): Triple<String?, String?, String?> = when (t) {
        MktTach.People -> Triple(if (id == marketerId) null else id, null, product)
        MktTach.Teams -> Triple(null, if (id == teamId) null else id, product)
        MktTach.Products -> Triple(marketerId, teamId, if (id == product) null else id)
        MktTach.Time -> Triple(marketerId, teamId, product)
    }

    /** Đơn MKT của một marketer (PersonKpiItem của iPhone): DT New thì chỉ đơn người bán Sale. */
    fun donNguoi(start: String, end: String, pos: String, id: String, name: String, coNew: Boolean) = OrderQuery(start, end,
        if (pos.isEmpty()) emptyList() else listOf(pos), "closed", basis = "created", title = if (coNew) "Đơn DT New · $name" else "Đơn MKT · $name",
        team = if (coNew) "sale" else "all", marketerId = id, mktOnly = true)

    /** Bảng KPI tháng: DT New (thiếu thì Doanh thu MKT) từng người, xếp giảm dần, kèm chỉ tiêu nếu có. */
    data class Kpi(val id: String, val name: String, val dat: Double, val goal: Double?) { val tiLe: Double? get() = goal?.takeIf { it > 0 }?.let { dat / it * 100 } }
    fun coNew(people: List<MktNguoiA>) = people.isNotEmpty() && people.all { it.m.newNet != null }
    fun kpi(people: List<MktNguoiA>, goals: Map<String, Double>): List<Kpi> {
        val n = coNew(people)
        return people.map { Kpi(it.id, it.name, if (n) it.m.newNet ?: 0.0 else it.m.net, if (n) goals[it.id] else null) }.sortedByDescending { it.dat }
    }
    /** Chỉ tiêu doanh thu từng nhân viên từ /api/targets (scope employee). */
    fun goals(targets: J): Map<String, Double> = targets["items"].list.filter { it["scope"].s == "employee" }.associate { it["refId"].s to it["revenue"].d }

    /** Phần trăm của một phần trên doanh thu MKT; ẩn tiền hoặc chưa có số thì null. */
    fun phan(part: Double?, net: Double, hide: Boolean): String? = if (hide || part == null || net <= 0) null else "${Fmt.pct0(part / net * 100)} tổng doanh thu MKT"

    fun nguon(d: MktPhanTich, posScope: String): String {
        var s = "Chi phí quảng cáo từ Google Sheet CPQC Daily (và chi phí nhập tay trên web), chia theo $posScope. Số về, đơn lên từ đơn Pancake có Marketer tạo trong kỳ; " +
            "đơn chốt và doanh thu MKT là đơn có Marketer tạo trong kỳ và đã xác nhận, tính theo ngày tạo đơn, sau giảm giá, gồm cả đơn hủy hoặc hoàn sau đó; $posScope. " +
            "Chi phí mỗi số, mỗi đơn chỉ tính marketer có chi phí. So với kỳ trước ${Fmt.dayRange(d.prevStart, d.prevEnd)}"
        d.cutoff?.let { s += " tới $it" }
        d.costUntil?.let { u -> if (u < d.prevEnd) s += "; hôm nay chưa có chi phí nên chi phí kỳ trước tính tới hết ${Fmt.day(u)}" }
        return "$s."
    }
}
