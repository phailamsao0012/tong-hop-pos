package vn.megatech.tonghoppos

// Trang riêng một hãng vận chuyển (iPhone CarrierDetailView trong VanDonTabView.swift) và lọc Marketing theo sản phẩm
// (iPhone MarketingView, tham số `sp` của thẻ báo cáo). Tệp thuần (không android.*): bài kiểm JVM chạy được.
// Luật gọi tên Vận đơn: "Đơn chuyển đi", "Doanh số chuyển đi"; không dùng chữ bán, chốt, doanh thu.

/** Hãng + kỳ + POS của trang riêng một hãng (CarrierDetailQuery của iPhone). pos rỗng = mọi POS được xem. */
data class CarrierQuery(val carrier: String, val start: String, val end: String, val pos: String = "")

data class CarrierDayRow(val day: String, val orders: Double, val shipping: Double, val delivered: Double, val returned: Double, val cancelled: Double, val net: Double) {
    companion object {
        fun from(j: J): CarrierDayRow? = j["day"].str?.takeIf { it.isNotEmpty() }?.let {
            CarrierDayRow(it, j["orders"].d, j["shipping"].d, j["delivered"].d, j["returned"].d, j["cancelled"].d, j["net"].d)
        }
    }
}

data class CarrierPosRow(val posId: String, val posName: String?, val orders: Double, val shipping: Double, val delivered: Double, val returned: Double, val cancelled: Double, val net: Double) {
    companion object {
        fun from(j: J): CarrierPosRow? = j["posId"].str?.takeIf { it.isNotEmpty() }?.let {
            CarrierPosRow(it, j["posName"].str, j["orders"].d, j["shipping"].d, j["delivered"].d, j["returned"].d, j["cancelled"].d, j["net"].d)
        }
    }
}

data class CarrierDetail(val carrier: String, val summary: CarrierRow, val byDay: List<CarrierDayRow>, val byPos: List<CarrierPosRow>,
                         val otherPartners: List<Pair<String, Double>>, val luc: String?) {
    companion object {
        /** Máy chủ cũ chưa có `carrier=` thì trả gói thẻ (không có summary): null để trang báo chưa có. */
        fun from(j: J, carrier: String): CarrierDetail? {
            val s = j["summary"]
            if (!s.isObject) return null
            val sum = CarrierRow.from(s) ?: CarrierRow(carrier, s["orders"].d, s["shipping"].d, s["delivered"].d, s["returned"].d, s["cancelled"].d, s["net"].d)
            return CarrierDetail(j["carrier"].str ?: carrier, sum,
                j["byDay"].list.mapNotNull(CarrierDayRow::from).sortedByDescending { it.day },
                j["byPos"].list.mapNotNull(CarrierPosRow::from).sortedByDescending { it.orders },
                j["otherPartners"].list.mapNotNull { p -> p["name"].str?.let { it to p["orders"].d } }, j["luc"].str)
        }
    }
}

object CarrierDetailChu {
    fun path(q: CarrierQuery, moi: Boolean = false) = CarrierChu.path(q.start, q.end, q.pos) + "&carrier=${Q.value(q.carrier)}" + if (moi) "&moi=1" else ""
    fun ten(q: CarrierQuery) = CarrierChu.fullName(q.carrier)
    /** Mã ngắn trên tiêu đề danh sách đơn ("Danh sách đơn VTP"); nhóm Khác ghi "khác". */
    fun maNgan(carrier: String) = if (carrier == "Khác") "khác" else carrier
    fun ky(q: CarrierQuery) = if (q.start == q.end) Fmt.day(q.start) else "${Fmt.day(q.start)} – ${Fmt.day(q.end)}"
    fun hoanPct(orders: Double, returned: Double) = if (orders > 0) returned / orders * 100 else 0.0
    private fun ids(pos: String) = if (pos.isEmpty()) emptyList() else listOf(pos)
    /** Mọi đơn chuyển đi của hãng trong kỳ (nút "Danh sách đơn", "Xem tất cả"). */
    fun donTatCa(q: CarrierQuery) = OrderQuery(q.start, q.end, ids(q.pos), "shipped", basis = "sent", dem = "chuyen-di", title = "Đơn ${ten(q)}", carrier = q.carrier)
    /** Một dòng "Theo dự án": cùng kỳ, đúng POS đó. */
    fun donPos(q: CarrierQuery, r: CarrierPosRow, tenPos: String) =
        OrderQuery(q.start, q.end, listOf(r.posId), "shipped", basis = "sent", dem = "chuyen-di", title = "${ten(q)} · $tenPos", carrier = q.carrier)
    /** Một dòng "Theo ngày": đúng ngày đó, giữ POS của trang. */
    fun donNgay(q: CarrierQuery, r: CarrierDayRow) =
        OrderQuery(r.day, r.day, ids(q.pos), "shipped", basis = "sent", dem = "chuyen-di", title = "${ten(q)} · ${Fmt.day(r.day)}", carrier = q.carrier)
    /** Biểu đồ theo ngày: cũ trước mới sau, nhãn dd/MM. Một ngày thì không vẽ. */
    fun cot(rows: List<CarrierDayRow>): List<Pair<String, Double>> = if (rows.size <= 1) emptyList() else rows.sortedBy { it.day }.map { Fmt.day(it.day).take(5) to it.orders }
    /** Thẻ báo cáo `app://hang?ma=VTP&period=…&pos=…`: thiếu mã hãng thì không mở được. */
    fun tuLink(ma: String?, period: Period, pos: String): CarrierQuery? {
        val c = ma?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val (a, b) = period.range
        return CarrierQuery(c, a, b, pos)
    }
}

// ---------- Marketing lọc theo sản phẩm (cột Sản phẩm của sheet chi phí) ----------

data class MktSoSp(val cost: Double, val net: Double, val closed: Double, val orders: Double, val phones: Double, val roas: Double?, val costPerClosed: Double?, val costPerLead: Double?) {
    companion object {
        fun from(j: J) = MktSoSp(j["cost"].d, j["net"].d, j["closed"].d, j["orders"].d, j["phones"].d, j["roas"].dn, j["costPerClosed"].dn, j["costPerLead"].dn)
    }
}

data class MktSpDong(val product: String, val linked: Boolean, val so: MktSoSp)

data class MktSpBao(val current: MktSoSp?, val products: List<MktSpDong>) {
    companion object {
        fun from(j: J) = MktSpBao(j["current"].takeIf { it.isObject }?.let(MktSoSp::from),
            j["products"].list.mapNotNull { p -> p["product"].v?.let { MktSpDong(p["product"].str ?: "", p["linked"].b, MktSoSp.from(p)) } })
    }
}

object MktSpChu {
    /** product null = mọi sản phẩm; "" = chi phí chưa ghi sản phẩm (như iPhone mktAnalyticsPath). */
    fun path(start: String, end: String, pos: String, product: String?): String =
        "/api/marketing/analytics?start=${Q.value(start)}&end=${Q.value(end)}&posIds=${Q.value(pos)}" + (product?.let { "&product=${Q.value(it)}" } ?: "")
    fun ten(p: String) = p.ifEmpty { "Chưa ghi sản phẩm" }
    /** Chạm lại sản phẩm đang chọn thì bỏ lọc. */
    fun chon(dang: String?, bam: String): String? = if (dang == bam) null else bam
    const val GHI_CHU_XEP_HANG = "Xếp hạng không lọc theo sản phẩm của sheet chi phí."
    const val CACH_TINH = "Sản phẩm theo cột Sản phẩm của sheet chi phí; số về, đơn, doanh thu lấy từ đơn Pancake có nhãn hoặc tên sản phẩm khớp. Một đơn nhiều sản phẩm được tính ở mỗi sản phẩm."
    fun phu(d: MktSpDong): String? = if (!d.linked && d.product.isNotEmpty()) "Chưa khớp nhãn / sản phẩm nào trên đơn Pancake" else null
}
