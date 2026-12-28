package vn.megatech.tonghoppos

import java.time.LocalDate

// Nhân sự: "Tổng quan quân số" theo kỳ (iPhone HRViews.swift HROverviewView, HR.swift hrOverview) và bộ lọc Tuyển dụng
// (iPhone RecruitView.swift). Chỉ đọc trường web nhân sự gửi qua web tổng, không có trường nhạy cảm. Tệp thuần: bài kiểm JVM chạy được.

/** Kỳ xem tổng quan nhân sự (HRPeriod của iPhone). */
enum class HrKy(val title: String) {
    Month("Tháng này"), Last("Tháng trước"), M3("3 tháng"), M6("6 tháng"), Year("Năm nay");
    /** (từ, đến) yyyy-MM-dd theo ngày Việt Nam. */
    fun range(today: LocalDate): Pair<String, String> = when (this) {
        Month -> today.withDayOfMonth(1).toString() to today.toString()
        Last -> today.withDayOfMonth(1).minusMonths(1).let { it.toString() to it.withDayOfMonth(it.lengthOfMonth()).toString() }
        M3 -> today.withDayOfMonth(1).minusMonths(2).toString() to today.toString()
        M6 -> today.withDayOfMonth(1).minusMonths(5).toString() to today.toString()
        Year -> today.withDayOfYear(1).toString() to today.toString()
    }
}

data class HrTong(val start: Int?, val end: Int?, val joined: Int?, val left: Int?, val turnover: Double?)
data class HrChiNhanhSo(val id: String, val name: String, val headcount: Int?, val joined: Int?, val left: Int?, val probation: Int?)
data class HrPhongSo(val id: String, val name: String, val parentId: String?, val kind: String?, val headcount: Int?, val joined: Int?, val left: Int?)
data class HrThang(val month: String, val headcount: Int?, val joined: Int?, val left: Int?)
data class HrLuot(val employeeId: String, val name: String?, val day: String?, val department: String?, val office: String?, val reason: String?)

data class HrTongQuanBao(
    val from: String?, val to: String?, val total: HrTong, val probation: Int?, val unplaced: Int?, val pending: Int?,
    val offices: List<HrChiNhanhSo>, val departments: List<HrPhongSo>, val series: List<HrThang>, val joined: List<HrLuot>, val left: List<HrLuot>,
) {
    companion object {
        private fun i(j: J): Int? = (j.v as? Number)?.toInt()
        private fun luot(j: J) = j["employee_id"].str?.let { HrLuot(it, j["name"].str, j["day"].str, j["department"].str, j["office"].str, j["reason"].str) }
        fun from(j: J): HrTongQuanBao {
            val t = j["total"]
            return HrTongQuanBao(j["from"].str, j["to"].str, HrTong(i(t["start"]), i(t["end"]), i(t["joined"]), i(t["left"]), t["turnover"].dn),
                i(j["probation"]), i(j["unplaced"]), i(j["pending"]),
                j["offices"].list.mapNotNull { o -> o["id"].str?.let { HrChiNhanhSo(it, o["name"].str ?: it, i(o["headcount"]), i(o["joined"]), i(o["left"]), i(o["probation"])) } },
                j["departments"].list.mapNotNull { d -> d["id"].str?.let { HrPhongSo(it, d["name"].str ?: it, d["parent_id"].str, d["kind"].str, i(d["headcount"]), i(d["joined"]), i(d["left"])) } },
                j["series"].list.mapNotNull { m -> m["month"].str?.let { HrThang(it, i(m["headcount"]), i(m["joined"]), i(m["left"])) } },
                j["joined"].list.mapNotNull(::luot), j["left"].list.mapNotNull(::luot))
        }
    }
}

object HrTongQuanChu {
    fun path(ky: HrKy, today: LocalDate): String { val (a, b) = ky.range(today); return "/api/sat/hr/overview?from=$a&to=$b" }
    fun num(n: Int?) = n?.toString() ?: "—"
    fun kyChu(ky: HrKy, today: LocalDate): String { val (a, b) = ky.range(today); return "${Fmt.day(a)} – ${Fmt.day(b)}" }
    /** Đổi quân số đầu → cuối kỳ và tỷ lệ nghỉ (như turnoverSignal của iPhone). Mức: 0 rất tốt · 1 tốt · 2 vừa · 3 xấu. */
    fun bienDong(t: HrTong): Pair<Int, String> {
        val change = (t.end ?: 0) - (t.start ?: 0)
        val part = if (change == 0) null else if (change > 0) "+$change" else "$change"
        val turn = t.turnover
        if (turn != null && turn.isFinite()) {
            val tier = when { turn < 3.0 -> 0; turn < 6.0 -> 1; turn < 10.0 -> 2; else -> 3 }
            return tier to (if (part != null) "$part · Nghỉ ${Fmt.pct(turn)}" else "Nghỉ ${Fmt.pct(turn)}")
        }
        return (if (change > 0) 1 else if (change == 0) 2 else 3) to (part?.let { "$it người" } ?: "Ổn định")
    }
    /** Khối gốc: phòng không có cha, hoặc cha không còn trong danh sách. */
    fun goc(ds: List<HrPhongSo>): List<HrPhongSo> { val ids = ds.map { it.id }.toSet(); return ds.filter { it.parentId == null || it.parentId !in ids } }
    fun tiLe(n: Int?, tong: Int?): Double = (n ?: 0).toDouble() / (tong ?: 0).coerceAtLeast(1)
    fun noi(l: HrLuot, roi: Boolean): String = listOfNotNull(l.department, l.office).filter { it.isNotEmpty() }.joinToString(" · ").ifEmpty { if (roi) "Không rõ phòng" else "Chưa xếp phòng" }
    /** Nhãn tháng "2026-12" → "T12/26". */
    fun thang(m: String): String { val p = m.split("-"); return if (p.size >= 2) "T${p[1].trimStart('0')}/${p[0].takeLast(2)}" else m }
    const val CACH_TINH = "Quân số = nhân sự đang làm việc ở cuối kỳ. Tỷ lệ biến động (nghỉ việc) = số nghỉ trong kỳ ÷ quân số bình quân đầu và cuối kỳ."
    const val HIEN_TOI_DA = 8
}

// ---------- Tuyển dụng ----------

data class UngVien(val id: String, val name: String, val phone: String?, val position: String?, val team: String?, val handler: String?,
                   val status: String, val receivedOn: String?, val firstSeenAt: String?, val updatedAt: String, val cvViewable: Boolean) {
    companion object {
        fun from(j: J): UngVien? = j["id"].sn?.let {
            UngVien(it, j["name"].str ?: "Chưa có tên", j["phone"].str, j["position"].str, j["team"].str, j["handler"].str, j["status"].str ?: "",
                j["receivedOn"].str, j["firstSeenAt"].str, j["updatedAt"].str ?: "", j["cvViewable"].b)
        }
    }
}

object TuyenDung {
    val THU_TU = listOf("new", "review", "booked", "interviewed", "passed", "trial", "failed", "rejected")
    /** Nhóm trạng thái của thẻ số (như iPhone): "new,review" = Đang xét duyệt… */
    val NHOM = listOf("new,review" to "Đang xét duyệt", "booked,interviewed" to "Phỏng vấn", "passed,trial" to "Đã tuyển")
    fun tenLoc(status: String, labels: Map<String, String>): String = when (status) {
        "" -> "Tất cả"
        else -> NHOM.firstOrNull { it.first == status }?.second ?: status.split(',').joinToString(" + ") { labels[it] ?: it }
    }
    fun dem(ds: List<UngVien>, keys: List<String>) = ds.count { it.status in keys }
    fun viTri(ds: List<UngVien>) = ds.mapNotNull { it.position?.takeIf { p -> p.isNotEmpty() } }.distinct().sorted()
    /** Lọc như iPhone: nhiều trạng thái (phẩy), vị trí, chữ không dấu ở tên / vị trí / người phụ trách, hoặc chữ số trong SĐT. */
    fun loc(ds: List<UngVien>, status: String, position: String, q: String, moiNhat: Boolean): List<UngVien> {
        val t = SearchFold.fold(q.trim()); val so = q.filter { it.isDigit() }
        val st = if (status.isEmpty()) emptySet() else status.split(',').toSet()
        val r = ds.filter { c ->
            (st.isEmpty() || c.status in st) && (position.isEmpty() || c.position == position) &&
                (t.isEmpty() || SearchFold.fold(c.name).contains(t) || (c.phone ?: "").lowercase().contains(t) ||
                    (so.isNotEmpty() && (c.phone ?: "").filter { it.isDigit() }.contains(so)) ||
                    SearchFold.fold(c.position ?: "").contains(t) || SearchFold.fold(c.handler ?: "").contains(t))
        }
        return if (moiNhat) r.sortedByDescending { it.updatedAt } else r.sortedWith(compareBy(java.text.Collator.getInstance(java.util.Locale.forLanguageTag("vi"))) { it.name })
    }
    const val TRANG = 80
}
