package vn.megatech.tonghoppos

// Việc 9, 10, 11 (plan docs/plans/2027-01-01-danh-muc-sep, anh duyệt 01/01/2027). Logic thuần, có bài kiểm JVM (DanhMucSepTest).
// App không tự tính số: chỉ đọc đúng trường máy chủ trả, sắp xếp và ghi chữ. Leader, Mentor: máy chủ chỉ trả người trong team.

// ---------- Việc 10, 11: Xếp hạng MKT hôm nay (GET /api/reports/marketing, như bảng Xếp hạng marketer web) ----------

/**
 * Một marketer. Bốn số lấy đúng trường của bảng web (basis=created, stage=confirmed):
 * Số về = createdNewPhones, Đơn New = newConfirmed, DT chốt = newNet, Kho XN = newWhConfirmed. Thiếu trường thì null, hiện "—".
 */
data class XhMkt(val id: String, val ten: String, val team: String?, val soVe: Double?, val donChot: Double?, val doanhSo: Double?, val khoXn: Double?) {
    companion object {
        fun from(j: J): XhMkt? = j["marketerId"].str?.takeIf { it.isNotEmpty() }?.let { id ->
            XhMkt(id, j["marketerName"].str ?: "NV ${id.take(8)}", j["marketingTeamName"].str,
                j["createdNewPhones"].dn, j["newConfirmed"].dn, j["newNet"].dn, j["newWhConfirmed"].dn)
        }
        fun list(j: J): List<XhMkt> = j["byMarketer"].list.mapNotNull { from(it) }
    }
}

object XhMktChu {
    data class Cot(val ma: String, val ten: String)
    /** Bốn ô theo thứ tự hiện; ma là tên ô của /api/reports/marketing/don. */
    val COT = listOf(Cot("ve", "Số ĐT về"), Cot("new", "Đơn chốt"), Cot("dt", "Doanh số"), Cot("xnKho", "Kho XN"))
    const val TIEU_DE = "Xếp hạng MKT · Hôm nay"
    const val GIAI_THICH = "Hôm nay, theo ngày tạo đơn. Số ĐT về: số điện thoại khác nhau trên đơn chia cho Sale. Đơn chốt: đơn Sale chốt, kể cả hủy hoặc hoàn sau đó. Doanh số: tiền các đơn chốt đó. Kho XN: trong đó đơn kho đã nhận đóng hàng trở đi. Cùng số với bảng Xếp hạng marketer trên web."
    const val RONG = "Hôm nay chưa có số điện thoại hay đơn chốt nào."

    fun path(ngay: String, pos: String, teamId: String?): String =
        "/api/reports/marketing?start=${Q.value(ngay)}&end=${Q.value(ngay)}&posIds=${Q.value(pos)}&basis=created&stage=confirmed" +
            (teamId?.takeIf { it.isNotEmpty() }?.let { "&marketingTeamId=${Q.value(it)}" } ?: "")
    fun donPath(ngay: String, pos: String, cell: String, marketerId: String): String =
        "/api/reports/marketing/don?start=${Q.value(ngay)}&end=${Q.value(ngay)}&posIds=${Q.value(pos)}&basis=created&stage=confirmed&cell=${Q.value(cell)}&row=${Q.value("m:$marketerId")}"

    /** Hạng như web: doanh số Sale chốt, rồi đơn New, rồi tên. Bỏ người hôm nay chưa có số nào. */
    fun xep(ds: List<XhMkt>): List<XhMkt> = ds
        .filter { (it.soVe ?: 0.0) > 0 || (it.donChot ?: 0.0) > 0 || (it.doanhSo ?: 0.0) > 0 }
        .sortedWith(compareByDescending<XhMkt> { it.doanhSo ?: 0.0 }.thenByDescending { it.donChot ?: 0.0 }.thenBy { it.ten })

    fun so(d: XhMkt, ma: String): Double? = when (ma) { "ve" -> d.soVe; "new" -> d.donChot; "dt" -> d.doanhSo; "xnKho" -> d.khoXn; else -> null }
    fun chu(d: XhMkt, ma: String, anTien: Boolean): String {
        val v = so(d, ma) ?: return "—"
        return if (ma == "dt") (if (anTien) "•••" else Fmt.short(v)) else Fmt.int(v)
    }
    fun moDuoc(d: XhMkt, ma: String) = so(d, ma) != null
    fun tieuDeDon(ma: String, ten: String) = when (ma) {
        "ve" -> "Số ĐT về · $ten"; "new" -> "Đơn chốt · $ten"; "dt" -> "Doanh số · $ten"; else -> "Đơn kho đã xác nhận · $ten"
    }
}

// ---------- Việc 9: tab CSKH xếp lại ----------

object CskhHomNayChu {
    /** Thứ tự khối của tab CSKH (dưới thẻ xanh): hai khối "hôm nay" luôn tính hôm nay. */
    val THU_TU = listOf("xep-hang", "cuoc-goi", "khach-cam", "kpi-thang", "hen-goi", "mua-dau", "cong-cu")
    const val XEP_HANG = "Xếp hạng CSKH · Hôm nay"
    const val CUOC_GOI = "Cuộc gọi · Hôm nay"

    /** Cuộc gọi hôm nay từ /api/reports/calls: cộng dòng máy chủ trả (như trang Cuộc gọi CSKH), bỏ tài khoản hệ thống. */
    data class Goi(val cuocGoi: Double, val khach: Double, val nguoiGoi: Int, val top: List<Triple<String, String, Double>>)
    private val HE_THONG = Regex("api[_ ]?connection|^api\\b|webhook|system", RegexOption.IGNORE_CASE)
    fun goi(j: J): Goi {
        val rows = j["staff"].list.filter { !HE_THONG.containsMatchIn(it["name"].s) }
        val top = rows.filter { it["notes"].d > 0 }.sortedByDescending { it["notes"].d }.take(5).map { Triple(it["authorId"].s, it["name"].s, it["notes"].d) }
        return Goi(rows.sumOf { it["notes"].d }, rows.sumOf { it["customers"].d }, rows.count { it["notes"].d > 0 }, top)
    }

    /** Hẹn gọi lại hôm nay (GET /api/app/cskh-s2): chỉ lịch hẹn thật máy chủ trả, lọc POS đang chọn. */
    data class Hen(val id: String, val posId: String, val ten: String, val so: String, val luc: String, val ghiChu: String?)
    fun hen(j: J, pos: String): List<Hen> = j["callbacks"].list.mapNotNull { c ->
        val id = c["id"].str ?: return@mapNotNull null
        Hen(id, c["posId"].s, c["customerName"].s.ifEmpty { "Khách hàng" }, c["maskedPhone"].s, c["callbackAt"].s, c["note"].str)
    }.filter { pos.isEmpty() || it.posId == pos }
    fun s2Path(ngay: String, pos: String) = "/api/app/cskh-s2?day=${Q.value(ngay)}&posIds=${Q.value(pos)}"

    /** Khách CSKH mua lần đầu gì (GET /api/reports/cskh-origin), theo kỳ đang chọn. */
    data class MuaDau(val tong: Double, val nhom: List<Pair<String, Double>>)
    fun muaDau(j: J): MuaDau? = if (!j.isObject) null else MuaDau(j["totalCustomers"].d, j["groups"].list.map { it["label"].s to it["customers"].d })
    fun tyTrong(n: Double, tong: Double): String = Fmt.pct(n / maxOf(1.0, tong) * 100)
    fun originPath(start: String, end: String, pos: String) = "/api/reports/cskh-origin?start=${Q.value(start)}&end=${Q.value(end)}&posIds=${Q.value(pos)}"

    /** Khách đang cầm (/api/reports/care, lâu chưa chăm lên đầu): tổng và năm khách đầu. */
    fun khachCam(j: J): Pair<Double, List<J>> = j["summary"]["total"].d to j["rows"].list.take(5)
}
