package vn.megatech.tonghoppos

import java.time.LocalDate
import java.time.temporal.ChronoUnit

// Logic thuần của các mục số liệu (Đợt 2): ngưỡng tô đỏ, chữ phạm vi, kỳ nhanh, dòng Vận đơn, bộ lọc khi bấm vào số.
// Chép đúng từ iPhone (Departments.swift, PeriodChips.swift, CuaToi.swift). Không android.*: bài kiểm JVM chạy được.

/** Ngưỡng màu dùng chung toàn app (như iPhone, web). */
object Nguong {
    /** Tỉ lệ chốt Sale dưới 40% tô đỏ. */
    fun chotSaleDo(r: Double?): Boolean = r != null && r < 40
    /** Tỉ lệ hoàn từ 7% tô đỏ. */
    fun hoanDo(r: Double?): Boolean = r != null && r >= 7
    /** Tỉ lệ hủy từ 5% tô đỏ. */
    fun huyDo(r: Double?): Boolean = r != null && r >= 5
    /** Mức tỉ lệ hoàn (returnTone): 2 = cao (≥7%), 1 = cần để ý (5–7%), 0 = tốt, -1 = chưa có. */
    fun mucHoan(r: Double?): Int = when { r == null -> -1; r >= 7 -> 2; r >= 5 -> 1; else -> 0 }
    /** Mức tỉ lệ chốt Sale: 2 = đỏ (<40%), 0 = được, -1 = chưa có. */
    fun mucChot(r: Double?): Int = when { r == null -> -1; r < 40 -> 2; else -> 0 }
}

/** Dải chọn kỳ một chạm: Hôm nay | Hôm qua | 7 ngày | Tháng này | Tháng trước (+ "Khác…"). */
val QUICK_PERIODS: List<Period> get() = listOf(Period.Today, Period.Yesterday, Period.Week, Period.Month, Period.Last)

/** Chữ phạm vi: "Tháng này · 01/12–28/12/2026 · POS Thủy sản Megatech". pos null: số không chia theo POS. */
object ScopeText {
    fun text(period: Period, pos: String?, product: String = "all", granted: Int = 0): String {
        val (a, b) = period.range
        val parts = mutableListOf<String>()
        if (period is Period.Custom) parts.add(Fmt.dayRange(a, b)) else { parts.add(period.title); parts.add(Fmt.dayRange(a, b)) }
        if (pos != null) parts.add(when { pos.isNotEmpty() -> "POS ${Pos.name(pos)}"; granted > 0 -> "$granted POS được cấp"; else -> "Tất cả POS" })
        if (product != "all") parts.add("nhóm " + when (product) { "gentadox" -> "Gentadox"; "skgk" -> "SK + GK"; else -> product })
        return parts.joinToString(" · ")
    }
    fun line(period: Period, pos: String?, product: String = "all", granted: Int = 0) = "Đang xem: " + text(period, pos, product, granted)
}

/** Một dòng của /api/reports/van-don (lib/van-don.ts). Vận đơn không bán hàng: đơn chuyển đi, doanh số chuyển đi. */
data class VdLine(
    val key: String, val label: String, val closed: Double, val confirmed: Double, val waiting: Double, val failed: Double,
    val sent: Double, val sentNet: Double, val delivered: Double, val returned: Double, val returnedNet: Double,
    val confirmRate: Double?, val failRate: Double?, val returnRate: Double?, val returnRateNet: Double?,
) {
    companion object {
        fun from(j: J): VdLine = VdLine(
            j["key"].s, j["label"].s, j["closed"].d, j["confirmed"].d, j["waiting"].d, j["failed"].d,
            j["sent"].d, j["sentNet"].d, j["delivered"].d, j["returned"].d, j["returnedNet"].d,
            j["confirmRate"].dn, j["failRate"].dn, j["returnRate"].dn, j["returnRateNet"].dn,
        )
    }
}

/** Cách tính Vận đơn máy chủ trả (sentBasis): "sent" = theo ngày gửi hàng; còn lại theo ngày vào Chờ xác nhận. */
object VdBasis {
    fun sent(raw: String?) = raw == "sent"
    /** Kỳ ≤14 ngày tính theo ngày gửi hàng: tỷ lệ hoàn còn thấp vì đơn mới gửi chưa kịp hoàn. */
    fun short(start: String?, end: String?, raw: String?): Boolean {
        if (!sent(raw)) return false
        val days = runCatching { ChronoUnit.DAYS.between(LocalDate.parse(start), LocalDate.parse(end)).toInt() + 1 }.getOrNull() ?: 99
        return days <= 14
    }
    const val SHORT_NOTE = "Kỳ ngắn: đơn mới gửi chưa kịp hoàn nên tỷ lệ hoàn còn thấp."
}

/** Bộ lọc mang theo khi bấm vào một con số: mở danh sách đơn đúng kỳ, đúng POS (luật: bấm số ra trang tính số đó). */
object DrillDown {
    private fun ids(pos: String) = if (pos.isEmpty()) emptyList() else listOf(pos)
    fun saleClosed(period: Period, pos: String, product: String = "all"): OrderQuery {
        val (a, b) = period.range
        return OrderQuery(a, b, ids(pos), basis = "confirmed", team = "sale", product = product, title = "Đơn chốt Sale")
    }
    fun saleCreated(period: Period, pos: String, product: String = "all"): OrderQuery {
        val (a, b) = period.range
        return OrderQuery(a, b, ids(pos), basis = "created", team = "sale", product = product, title = "Số chia Sale (đơn lên)")
    }
    fun cskhClosed(period: Period, pos: String, product: String = "all"): OrderQuery {
        val (a, b) = period.range
        return OrderQuery(a, b, ids(pos), basis = "confirmed", team = "cskh", product = product, title = "Đơn chốt CSKH")
    }
    fun mktCreated(period: Period, pos: String): OrderQuery {
        val (a, b) = period.range
        return OrderQuery(a, b, ids(pos), basis = "created", title = "Số về MKT (đơn tạo)")
    }
    /** Vận đơn (bản 26 phần 4): đơn vào Chờ xác nhận trong kỳ, basis=confirmed&dem=vao-cho-xn, không gửi group. */
    fun vanDon(period: Period, pos: String): OrderQuery {
        val (a, b) = period.range
        return OrderQuery(a, b, ids(pos), basis = "confirmed", dem = "vao-cho-xn", title = "Danh sách Vận đơn")
    }
    /** 29/12 theo iPhone (OrderQuery.chuyenDi): số lớn "Đơn chuyển đi" theo ngày gửi hàng mở basis=sent&dem=chuyen-di. */
    fun chuyenDi(period: Period, pos: String): OrderQuery {
        val (a, b) = period.range
        return OrderQuery(a, b, ids(pos), basis = "sent", dem = "chuyen-di", title = "Đơn chuyển đi")
    }
}

object DataPaths {
    fun sections(start: String, end: String, posIds: List<String>, product: String = "all") =
        "/api/reports/sections?start=$start&end=$end&posIds=${posIds.joinToString(",")}&productSegment=$product"
    fun vanDon(start: String, end: String, posIds: List<String>, hrTeam: String? = null) =
        "/api/reports/van-don?start=$start&end=$end&posIds=${posIds.joinToString(",")}" + ApiPaths.staffTeamSuffix(hrTeam)
    /** Trang Marketing theo marketer (MarketingRank.swift). */
    fun marketing(start: String, end: String, pos: String, team: String? = null) =
        "/api/reports/marketing?start=${Q.value(start)}&end=${Q.value(end)}&posIds=${Q.value(pos)}&basis=confirmed&stage=confirmed&marketingTeamId=${Q.value(team ?: "__all")}"
}

/** Xếp hạng marketer (MarketingRank.swift): cột, tên, tiền hay không. Dòng là phần tử byMarketer / byTeam của /api/reports/marketing. */
enum class MktSort(val title: String, val field: String, val money: Boolean = false) {
    Created("Đơn tạo", "createdOrders"), Phones("Số điện thoại", "createdPhones"), Confirmed("Đơn xác nhận", "confirmedOrders"),
    Rate("Tỷ lệ xác nhận", "confirmationRate"), Orders("Đơn theo mốc", "orders"), Net("Doanh thu", "net", true),
    NewNet("Doanh thu khách mới", "newNet", true), CskhNet("Doanh thu CSKH", "cskhNet", true), Refund("Tiền hoàn / hủy", "refundNet", true),
    AfterRefund("Doanh thu sau hoàn hủy", "netAfterRefund", true), PerPhone("Doanh thu / SĐT", "revenuePerPhone", true),
    Aov("Giá trị TB đơn", "averageOrder", true), Shipped("Đã cho ĐVVC", "shippedOrders"), Delivered("Đã nhận", "deliveredOrders"),
    Delivery("Tỷ lệ giao thành công", "deliveryRate"), Returned("Hoàn / hủy", "");

    private val nullable get() = field in setOf("confirmationRate", "deliveryRate", "averageOrder", "revenuePerPhone")
    fun value(row: J): Double? = if (this == Returned) row["returnedOrders"].d + row["cancelledOrders"].d
        else row[field].dn ?: if (nullable) null else 0.0
    fun display(row: J, hideMoney: Boolean = false): String {
        if (this == Returned) return "${Fmt.int(row["returnedOrders"].d)} / ${Fmt.int(row["cancelledOrders"].d)}"
        if (this == Rate || this == Delivery) return Fmt.pct(value(row))
        val v = value(row) ?: return "—"
        if (money) return if (hideMoney) "•••" else Fmt.shortVnd(v)
        return Fmt.int(v)
    }
    companion object {
        fun name(row: J): String = row["marketerName"].str ?: row["marketingTeamName"].str ?: "—"
        /** Xếp giảm dần, dòng chưa có số xuống cuối. */
        fun sort(rows: List<J>, by: MktSort): List<J> = rows.sortedWith(compareBy<J> { by.value(it) == null }.thenByDescending { by.value(it) ?: 0.0 })
    }
}

/** Xoá tài khoản (AccountDelete.swift): gõ XOA để xác nhận, nhận cả XOÁ / XÓA khi bật bộ gõ tiếng Việt. */
object XoaTaiKhoan {
    fun xacNhan(typed: String): Boolean =
        java.text.Normalizer.normalize(typed, java.text.Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").trim().lowercase() == "xoa"
    /** Có dùng mật khẩu: theo hasPassword, thiếu thì theo providers, thiếu nữa thì coi như có. */
    fun dungMatKhau(me: MeInfo?): Boolean = me?.hasPassword ?: me?.providers?.takeIf { it.isNotEmpty() }?.let { "password" in it || "email" in it } ?: true
}
