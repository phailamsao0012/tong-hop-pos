package vn.megatech.tonghoppos

// Logic thuần của phần Đợt 2 còn thiếu (chép từ iPhone): Vận đơn theo người (VanDonChiTiet.swift), thẻ theo hãng vận chuyển
// (VanDonTabView.swift), khối "Đơn MKT do CSKH chốt" (MktCskh.swift), trang chi tiết một nhân viên (StaffDetail.swift).
// Không android.*, không compose: bài kiểm JVM chạy được.
// Vận đơn không gọi là bán hàng / chốt / doanh thu: "Đơn chuyển đi", "Doanh số chuyển đi", "Người lên đơn".

/** Lỗi khiến một khối tự ẩn (như MktCskhChu.an của iPhone): máy chủ cũ chưa có đường (404/405) hoặc không có quyền (403). */
object KhoiAn {
    fun an(e: Throwable): Boolean = e is ApiError && (e.code == 403 || e.code == 404 || e.code == 405)
}

// ---------- Vận đơn theo người: GET /api/reports/van-don/chi-tiet ----------

data class VdctCap(val don: Double?, val tien: Double?) {
    companion object { fun from(j: J): VdctCap? = if (j.isObject) VdctCap(j["don"].dn, j["tien"].dn) else null }
}

/** Dòng số dùng chung cho `tong`, `ngoai` và từng người (dòng người có thêm ma, ten). */
data class VdctSo(
    val ma: String?, val ten: String?,
    val chuyenDi: VdctCap?, val daNhan: VdctCap?, val dangGiao: VdctCap?, val hoan: VdctCap?, val daLen: VdctCap?, val daLenDaChuyen: VdctCap?,
    val tiLeDaNhan: VdctCap?, val tiLeDangGiao: VdctCap?, val tiLeHoan: VdctCap?, val tiLeDaChuyen: VdctCap?,
) {
    val id: String get() = ma ?: ten ?: "tong"
    companion object {
        fun from(j: J): VdctSo? = if (!j.isObject) null else VdctSo(
            j["ma"].str, j["ten"].str,
            VdctCap.from(j["chuyenDi"]), VdctCap.from(j["daNhan"]), VdctCap.from(j["dangGiao"]), VdctCap.from(j["hoan"]),
            VdctCap.from(j["daLen"]), VdctCap.from(j["daLenDaChuyen"]),
            VdctCap.from(j["tiLe"]["daNhan"]), VdctCap.from(j["tiLe"]["dangGiao"]), VdctCap.from(j["tiLe"]["hoan"]), VdctCap.from(j["tiLe"]["daChuyen"]),
        )
    }
}

data class VdctKhoi(val ma: String, val ten: String?, val tong: VdctSo?, val nguoi: List<VdctSo>)

data class VdctBao(val start: String?, val end: String?, val theoNgayGui: Boolean?, val ngoai: VdctSo?, val khoi: List<VdctKhoi>) {
    companion object {
        fun from(j: J): VdctBao? = if (!j.isObject) null else VdctBao(
            j["ky"]["start"].str, j["ky"]["end"].str, j["theoNgayGui"].bn, VdctSo.from(j["ngoai"]),
            j["khoi"].list.mapNotNull { k -> k["ma"].str?.let { VdctKhoi(it, k["ten"].str, VdctSo.from(k["tong"]), k["nguoi"].list.mapNotNull { n -> VdctSo.from(n) }) } },
        )
    }
}

data class VdctDon(val id: String, val orderId: String?, val pos: String?, val nguoi: String?, val status: String?, val tien: Double?, val luc: String?)

data class VdctDonBao(val tong: Double?, val don: List<VdctDon>) {
    companion object {
        fun from(j: J) = VdctDonBao(j["tong"].dn, j["don"].list.mapNotNull { o ->
            o["id"].str?.let { VdctDon(it, o["orderId"].sn, o["pos"].str, o["nguoi"].str, o["status"].str, o["tien"].dn, o["luc"].str) }
        })
    }
}

object VdctChu {
    /** Thứ tự cột và tên hiện trên màn; dòng nhỏ là chữ trong bảng của sếp (6 cột như iPhone). */
    data class Cot(val ma: String, val ten: String, val cu: String)
    val cot = listOf(
        Cot("chuyenDi", "Đơn chuyển đi", "Tổng đơn xuất đi"),
        Cot("daNhan", "Đã nhận", "Đơn thành công"),
        Cot("dangGiao", "Đang giao", "Đang xử lý + vận chuyển"),
        Cot("hoan", "Hoàn", "Tỉ lệ hoàn"),
        Cot("daLen", "Đơn đã lên", "Tổng đơn chốt"),
        Cot("daLenDaChuyen", "Trong đó đã chuyển đi", "Tổng đơn chuyển"),
    )
    const val MO_TA = "Đơn chuyển đi, đã nhận, đang giao, hoàn tính theo ngày gửi hàng. Đơn đã lên tính theo ngày vào Chờ xác nhận, kể cả đơn hủy sau đó."
    const val TRONG = "Không có đơn của người Sale, CSKH, MKT trong kỳ và POS đang chọn."

    fun cap(s: VdctSo, ma: String): VdctCap? = when (ma) {
        "chuyenDi" -> s.chuyenDi; "daNhan" -> s.daNhan; "dangGiao" -> s.dangGiao; "hoan" -> s.hoan
        "daLen" -> s.daLen; "daLenDaChuyen" -> s.daLenDaChuyen; else -> null
    }
    /** Tỉ lệ đi kèm cột (phần trăm, máy chủ tính). Cột đơn đã lên không có tỉ lệ riêng. */
    fun tiLe(s: VdctSo, ma: String): VdctCap? = when (ma) {
        "daNhan" -> s.tiLeDaNhan; "dangGiao" -> s.tiLeDangGiao; "hoan" -> s.tiLeHoan; "daLenDaChuyen" -> s.tiLeDaChuyen; else -> null
    }
    /** Hoàn từ 7% (theo số đơn) tô đỏ. */
    fun hoanDo(s: VdctSo): Boolean = Nguong.hoanDo(s.tiLeHoan?.don)
    fun tenKhoi(k: VdctKhoi): String = k.ten?.takeIf { it.isNotEmpty() } ?: when (k.ma) { "sale" -> "Sale"; "cskh" -> "CSKH"; "mkt" -> "MKT"; else -> k.ma.uppercase() }
    fun tiLeChu(v: Double?): String = if (v == null) "–" else Fmt.pct(v)
    /** "12 đơn chuyển đi · 4,8 tr ₫ · hoàn 8,3%" (tiền che khi bật ẩn tiền). */
    fun tomTat(s: VdctSo, anTien: Boolean): String =
        "${Fmt.int(s.chuyenDi?.don ?: 0.0)} đơn chuyển đi · ${if (anTien) "•••" else Fmt.shortMoney(s.chuyenDi?.tien ?: 0.0)} · hoàn ${tiLeChu(s.tiLeHoan?.don)}"
    fun ngoai(s: VdctSo?): String? {
        val n = s ?: return null
        val chuyen = n.chuyenDi?.don ?: 0.0; val len = n.daLen?.don ?: 0.0
        if (chuyen + len <= 0) return null
        return "Ngoài bảng: ${Fmt.int(chuyen)} đơn chuyển đi, ${Fmt.int(len)} đơn đã lên của người không có hậu tố SALE, CSKH, MKT."
    }

    fun path(start: String, end: String, pos: String) =
        "/api/reports/van-don/chi-tiet?start=${Q.value(start)}&end=${Q.value(end)}&posIds=${Q.value(pos)}"
    fun donPath(start: String, end: String, pos: String, cot: String, bp: String, nguoi: String?, offset: Int): String {
        var s = path(start, end, pos) + "&cot=${Q.value(cot)}&bp=${Q.value(bp)}"
        if (!nguoi.isNullOrEmpty()) s += "&nguoi=${Q.value(nguoi)}"
        if (offset > 0) s += "&offset=$offset"
        return s
    }
}

// ---------- Thẻ theo hãng vận chuyển: GET /api/app/van-don-s3 ----------

data class CarrierRow(val carrier: String, val orders: Double, val shipping: Double, val delivered: Double, val returned: Double, val cancelled: Double, val net: Double) {
    companion object {
        fun from(j: J): CarrierRow? = j["carrier"].str?.let { CarrierRow(it, j["orders"].d, j["shipping"].d, j["delivered"].d, j["returned"].d, j["cancelled"].d, j["net"].d) }
    }
}

object CarrierChu {
    /** Thứ tự và tên đầy đủ như ShippingCarrier của iPhone. */
    val ALL = listOf("VTP" to "Viettel Post", "SPX" to "Shopee Express", "J&T" to "J&T Express", "GHN" to "Giao Hàng Nhanh", "GHTK" to "Giao Hàng Tiết Kiệm", "Khác" to "Khác")
    fun fullName(key: String) = ALL.firstOrNull { it.first == key }?.second ?: key
    fun path(start: String, end: String, pos: String) = "/api/app/van-don-s3?start=${Q.value(start)}&end=${Q.value(end)}&posIds=${Q.value(pos)}"
    /** Tháng này: lấy bảng tháng (monthCarriers), kỳ khác: bảng theo kỳ (periodCarriers), như iPhone. */
    fun source(bundle: J, month: Boolean): J = if (month) bundle["monthCarriers"] else bundle["periodCarriers"]
    /** Thẻ có đơn, theo thứ tự hãng; hãng lạ gộp sau cùng. */
    fun cards(source: J): List<CarrierRow> {
        val rows = source["rows"].list.mapNotNull { CarrierRow.from(it) }.filter { it.orders > 0 }
        val known = ALL.map { it.first }
        return ALL.mapNotNull { (k, _) -> rows.firstOrNull { it.carrier == k } } + rows.filter { it.carrier !in known }
    }
    fun total(source: J): Double = source["total"]["orders"].dn ?: source["rows"].list.sumOf { it["orders"].d }
    fun returnPct(r: CarrierRow): Double = if (r.orders > 0) r.returned / r.orders * 100 else 0.0
    fun otherNote(bundle: J): String {
        val raw = bundle["otherPartners"].list
        return if (raw.isEmpty()) "Nhóm Khác: đối tác ngoài 5 hãng chính trên Pancake (chạm thẻ để soát từng đơn)."
        else "Tên gốc trên Pancake: " + raw.joinToString(" · ") { "${it["name"].s} (${Fmt.int(it["orders"].d)})" }
    }
}

// ---------- Đơn MKT do CSKH chốt: GET /api/reports/marketing/cskh ----------

data class MktCskhDong(
    val row: String, val id: String, val name: String, val teamName: String?,
    val orders: Double, val net: Double, val cskhOrders: Double, val cskhNet: Double, val saleOrders: Double, val saleNet: Double,
    val otherOrders: Double, val otherNet: Double, val cskhOrderRate: Double?, val cskhNetRate: Double?,
) {
    companion object {
        fun from(j: J): MktCskhDong? = if (!j.isObject) null else MktCskhDong(
            j["row"].s, j["id"].s, j["name"].s, j["teamName"].str, j["orders"].d, j["net"].d, j["cskhOrders"].d, j["cskhNet"].d,
            j["saleOrders"].d, j["saleNet"].d, j["otherOrders"].d, j["otherNet"].d, j["cskhOrderRate"].dn, j["cskhNetRate"].dn,
        )
        fun rong(row: String, id: String) = MktCskhDong(row, id, "", null, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, null, null)
    }
}

data class MktCskhSp(val key: String, val name: String, val orders: Double, val cskhOrders: Double, val cskhQuantity: Double?, val cskhLineTotal: Double?, val cskhOrderRate: Double?) {
    companion object {
        fun from(j: J): MktCskhSp? = j["key"].str?.let { MktCskhSp(it, j["name"].s, j["orders"].d, j["cskhOrders"].d, j["cskhQuantity"].dn, j["cskhLineTotal"].dn, j["cskhOrderRate"].dn) }
    }
}

data class MktCskhBao(val limited: Boolean?, val total: MktCskhDong?, val teams: List<MktCskhDong>, val marketers: List<MktCskhDong>,
                      val products: List<MktCskhSp>, val gifts: MktCskhSp?, val definitions: Map<String, String>) {
    companion object {
        fun from(j: J) = MktCskhBao(j["limited"].bn, MktCskhDong.from(j["total"]), j["teams"].list.mapNotNull { MktCskhDong.from(it) },
            j["marketers"].list.mapNotNull { MktCskhDong.from(it) }, j["products"].list.mapNotNull { MktCskhSp.from(it) }, MktCskhSp.from(j["gifts"]),
            j["definitions"].keys.associateWith { j["definitions"][it].s })
    }
}

data class MktDon(val id: String, val orderId: String?, val pos: String?, val createdAt: String?, val items: List<Pair<String, Double>>, val seller: String?, val status: String?, val bad: Boolean, val net: Double?)
/** Ô "Số về" (cell=ve, việc 11): máy chủ trả kind "phones" và danh sách số đã che giữa. */
data class MktDonSo(val phone: String, val firstAt: String?, val seller: String?, val orders: Double?, val closed: Boolean)
data class MktDonBao(val count: Double?, val money: Double?, val truncated: Boolean, val orders: List<MktDon>, val kind: String? = null, val phones: List<MktDonSo> = emptyList()) {
    val laSo: Boolean get() = kind == "phones"
    companion object {
        fun from(j: J) = MktDonBao(j["count"].dn, j["money"].dn, j["truncated"].b, j["orders"].list.mapNotNull { o ->
            o["id"].str?.let { MktDon(it, o["orderId"].sn, o["pos"].str, o["createdAt"].str, o["items"].list.map { i -> i["name"].s to (i["qty"].dn ?: 1.0) },
                o["seller"].str, o["status"].str, o["bad"].b, o["net"].dn) }
        }, j["kind"].str, j["phones"].list.map { p -> MktDonSo(p["phone"].str ?: "—", p["firstAt"].str, p["seller"].str, p["orders"].dn, p["closed"].b) })
    }
}

object MktCskhChu {
    fun tiLe(v: Double?): String = if (v == null) "–" else Fmt.pct(v)
    /** Dòng đang xem: marketer thì m:id, team MKT thì t:id, còn lại cả bộ phận. */
    fun dongXem(marketerId: String?, teamId: String?): String = when {
        !marketerId.isNullOrEmpty() -> "m:$marketerId"
        !teamId.isNullOrEmpty() -> "t:$teamId"
        else -> "all"
    }
    /** Ẩn khối: lỗi 403/404/405 (máy chủ cũ, không quyền), hoặc tài khoản chỉ xem được một bên (limited / không có tổng). */
    fun an(e: Throwable) = KhoiAn.an(e)
    fun an(b: MktCskhBao): Boolean = b.limited == true || b.total == null
    /** Các mục xem theo của dòng đang xem (như iPhone): cả bộ phận có Team / Marketer / Sản phẩm. */
    fun cacMuc(row: String): List<String> = when { row == "all" -> listOf("Team", "Marketer", "Sản phẩm"); row.startsWith("t:") -> listOf("Marketer", "Sản phẩm"); else -> listOf("Sản phẩm") }
    fun dong(b: MktCskhBao, row: String): MktCskhDong? = when {
        row.startsWith("m:") -> b.marketers.firstOrNull { it.row == row } ?: b.total?.let { MktCskhDong.rong(row, row.drop(2)) }
        row.startsWith("t:") -> b.teams.firstOrNull { it.row == row } ?: b.total?.let { MktCskhDong.rong(row, row.drop(2)) }
        else -> b.total
    }
    fun phamVi(start: String, end: String, pos: String): String =
        "Đơn có Marketer, đã chốt (xác nhận lần đầu, kể cả hủy hay hoàn sau đó), theo ngày tạo đơn, ${Fmt.dayRange(start, end)}, ${if (pos.isEmpty()) "mọi POS được xem" else "POS ${Pos.name(pos)}"}. Tỉ lệ = phần CSKH chốt trên tổng đơn MKT đã chốt."
    const val GIAI_THICH = "Tỉ lệ đơn MKT do CSKH chốt = số đơn có Marketer do người bán thuộc CSKH chốt, chia cho mọi đơn có Marketer đã chốt trong kỳ. Đơn do người bán không thuộc Sale lẫn CSKH ghi riêng là \"Người bán khác\", không cộng vào Sale."
    fun dongPhu(x: MktCskhDong, anTien: Boolean, coTeam: Boolean): String {
        var phu = "CSKH chốt ${Fmt.int(x.cskhOrders)}/${Fmt.int(x.orders)} đơn · ${if (anTien) "•••" else Fmt.shortMoney(x.cskhNet)}"
        if (coTeam && !x.teamName.isNullOrEmpty()) phu = "${x.teamName} · $phu"
        if (x.otherOrders > 0) phu += " · người bán khác ${Fmt.int(x.otherOrders)}"
        return phu
    }
    private fun query(start: String, end: String, pos: String) = "start=${Q.value(start)}&end=${Q.value(end)}&posIds=${Q.value(pos)}&basis=created"
    fun path(start: String, end: String, pos: String, row: String) = "/api/reports/marketing/cskh?${query(start, end, pos)}&row=${Q.value(row)}"
    /** cell: chot · chotCskh · chotSale · chotKhac; sp: key sản phẩm hoặc "qua". */
    fun donPath(start: String, end: String, pos: String, cell: String, row: String, sp: String? = null): String =
        "/api/reports/marketing/don?${query(start, end, pos)}&cell=$cell&row=${Q.value(row)}" + (sp?.let { "&sp=${Q.value(it)}" } ?: "")
}

// ---------- Chi tiết một nhân viên: GET /api/reports/staff-detail ----------

data class StaffDetailQuery(
    val start: String, val end: String, val pos: String, val team: String, val product: String, val hrTeam: String?,
    val sellerId: String, val name: String, val department: String,
) {
    val path: String get() = "/api/reports/staff-detail?start=$start&end=$end&posIds=${Q.value(pos)}&team=${Q.value(team)}&productSegment=${Q.value(product)}&sellerId=${Q.value(sellerId)}" +
        ApiPaths.staffTeamSuffix(hrTeam)
    private val ids get() = if (pos.isEmpty()) emptyList() else listOf(pos)
    /** Đơn chốt của người này: nhóm đã chốt, theo ngày tạo, đếm như Tổng quan (như OrderQuery.donChot của iPhone). */
    val closedOrders: OrderQuery get() = OrderQuery(start, end, ids, "closed", sellerId, "created", title = name, team = team, product = product, dem = "tong-quan", hrTeam = hrTeam)
    fun orders(basis: String, title: String) = OrderQuery(start, end, ids, "", sellerId, basis, title = "$title · $name", team = team, product = product, hrTeam = hrTeam)
    val teamLabel: String get() = when (team) { "cskh" -> "CSKH"; "sale" -> "Sale"; else -> department.ifEmpty { "Nhân viên" } }
    val isSale: Boolean get() = team == "sale" || department.lowercase() == "sale"
}

object StaffDetailChu {
    const val MISSING = "Máy chủ chưa có trang chi tiết nhân viên."
    const val HIDDEN = "Số chia của CSKH chỉ chủ hệ thống, giám đốc xem"
    const val NO_OPEN = "Không còn đơn chưa chốt trong kỳ."
    const val PARTIAL = "Chỉ đếm 2.000 đơn mới nhất."
    fun phones(n: Double?) = (n?.let { Fmt.int(it) } ?: "—") + " SĐT khác nhau"
    fun fraction(top: Double?, den: Double?, assigned: Boolean): String =
        if (top == null || den == null) "—" else "${Fmt.int(top)} chốt / ${Fmt.int(den)} " + if (assigned) "chia" else "tạo"
    fun base(total: Double, closed: Double, open: Double) = "Đã chốt ${Fmt.int(closed)} / ${Fmt.int(total)} · Chưa chốt ${Fmt.int(open)}"
    fun statusTitle(kind: String) = (if (kind == "assigned") "Đơn chia trong kỳ theo trạng thái hiện tại" else "Đơn tạo trong kỳ theo trạng thái hiện tại") + " (Chưa chốt)"
    fun reasons(n: Double) = "Lý do chưa chốt (${Fmt.int(n)} đơn)"
    fun counts(new: Double, cancelled: Double) = listOfNotNull(if (new > 0) "Mới ${Fmt.int(new)}" else null, if (cancelled > 0) "Hủy ${Fmt.int(cancelled)}" else null).joinToString(" · ")
    fun more(n: Int, total: Double) = "Hiện ${Fmt.int(n)} trên ${Fmt.int(total)} đơn chưa chốt, mới nhất trước."
    fun delta(now: Double?, prev: Double?): String? = if (now == null || prev == null) null else "So kỳ trước " + Fmt.points(now - prev)
}

/** Phạm vi thẻ đầu trang Sale / CSKH so với bảng từng người (mục 3, QA 28/12). */
object TeamScope {
    fun hero(dept: String, team: Boolean): String =
        "Thẻ này tính mọi người bán có hậu tố $dept trong kỳ và POS đang chọn" +
            if (team) ", chưa lọc theo team; bảng Từng nhân viên $dept bên dưới chỉ tính người trong team đang chọn." else "; bảng Từng nhân viên $dept bên dưới tính cùng phạm vi."
}
