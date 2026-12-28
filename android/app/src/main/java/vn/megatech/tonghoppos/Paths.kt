package vn.megatech.tonghoppos

// Tệp thuần: đường dẫn API dựng sẵn để bài kiểm JVM so được (không android.*).
object ApiPaths {
    // Giá trị mã hóa riêng; dấu phẩy giữa các POS giữ nguyên theo hợp đồng app.
    private fun staffValue(value: String): String =
        Q.enc(value).replace("+", "%20").replace("%7E", "~").replace("*", "%2A")
    fun staffTeamSuffix(hrTeam: String?): String =
        hrTeam?.takeIf { it.isNotEmpty() }?.let { "&hrTeam=${staffValue(it)}" } ?: ""

    fun staffTablePath(start: String, end: String, posIds: List<String>, team: String, by: String, hrTeam: String? = null): String =
        "/api/reports/product-groups?start=${staffValue(start)}&end=${staffValue(end)}&posIds=${posIds.joinToString(",") { staffValue(it) }}&team=${staffValue(team)}&dim=tag&basis=both&by=${staffValue(by)}" + staffTeamSuffix(hrTeam)


    fun staffOrdersPath(q: StaffOrderQuery): String =
        staffTablePath(q.start, q.end, q.posIds, q.team, q.by, q.hrTeam) +
            "&staffId=${staffValue(q.staffId)}" + if (q.packed) "&packed=1" else ""


    fun staffComparePath(
        start: String, end: String, posIds: List<String>, team: String, by: String,
        mode: String, step: Int, cstart: String? = null, cend: String? = null, hrTeam: String? = null
    ): String {
        val prefix = "/api/reports/staff-compare?start=${staffValue(start)}&end=${staffValue(end)}&posIds=${posIds.joinToString(",") { staffValue(it) }}&team=${staffValue(team)}&by=${staffValue(by)}&mode=${staffValue(mode)}"
        val range = if (mode == "custom") {
            // Thiếu ngày để máy chủ báo lỗi; app không tự tính ngày kỳ so.
            "&cstart=${staffValue(cstart ?: "")}&cend=${staffValue(cend ?: "")}"
        } else {
            val levels = when (mode) {
                "previous" -> listOf(1, 2, 3, 4)
                "weekday" -> listOf(1, 2, 3, 4, 8)
                "monthday" -> listOf(1, 2, 3, 6, 12)
                "year" -> listOf(1, 2)
                else -> emptyList()
            }
            "&step=${if (step in levels) step else 1}"
        }
        return prefix + range + staffTeamSuffix(hrTeam)
    }

}
