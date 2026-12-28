package vn.megatech.tonghoppos

// Nhân sự phần 2 (iPhone HR.swift, HRViews.swift HROrgView / HRApprovalsView): sơ đồ tổ chức và duyệt thay đổi.
// Chỉ đọc trường web nhân sự gửi qua web tổng (/api/sat/hr/org, /api/sat/hr/approvals); không có trường nhạy cảm. Tệp thuần.

object HrMorePaths {
    const val ORG = "/api/sat/hr/org"
    const val APPROVALS = "/api/sat/hr/approvals"
    /** state: pending (đang chờ) · done (100 yêu cầu xử lý gần nhất). */
    fun approvals(state: String) = "$APPROVALS?state=${Q.value(state)}"
    /** Duyệt / từ chối nhiều yêu cầu; từ chối bắt buộc có lý do. */
    fun decideBody(ids: List<String>, approve: Boolean, note: String?): Map<String, Any?> = buildMap {
        put("ids", ids); put("decision", if (approve) "approve" else "reject")
        if (!note.isNullOrBlank()) put("note", note.trim())
    }
}

data class HrMember(val id: String, val fullName: String?, val levelName: String?, val titleName: String?, val isPrimary: Boolean?) {
    val name get() = HrText.displayName(fullName)
    /** "Cấp · Chức danh", kiêm nhiệm thì ghi thêm. */
    val sub: String get() {
        val role = listOfNotNull(levelName, titleName).filter { it.isNotEmpty() }.joinToString(" · ")
        return if (isPrimary == false) (if (role.isEmpty()) "Kiêm nhiệm" else "$role · kiêm nhiệm") else role
    }
}
data class HrOrgUnit(val id: String, val name: String, val parentId: String?, val kind: String?, val officeId: String?, val officeName: String?,
                     val headId: String?, val headName: String?, val members: List<HrMember>)
data class HrBranch(val id: String, val name: String, val units: List<HrOrgUnit>)
/** Một dòng của cây đã trải phẳng: phòng, hoặc một người trong phòng đang mở. */
data class HrOrgLine(val id: String, val depth: Int, val unit: HrOrgUnit?, val member: HrMember?, val isHead: Boolean = false)

object HrOrg {
    fun from(j: J): List<HrOrgUnit> = j["units"].list.mapNotNull { u ->
        val id = u["id"].sn ?: return@mapNotNull null
        HrOrgUnit(id, u["name"].str ?: "Phòng", u["parent_id"].sn, u["kind"].str, u["office_id"].sn, u["office_name"].str,
            u["head"]["id"].sn, u["head"]["full_name"].str,
            u["members"].list.mapNotNull { m -> m["id"].sn?.let { HrMember(it, m["full_name"].str, m["level_name"].str, m["title_name"].str, m["is_primary"].bn) } })
    }
    /** Nhóm theo chi nhánh: phòng chưa gắn chi nhánh (thường là Ban Giám đốc) lên đầu, rồi theo thứ tự xuất hiện. */
    fun branches(units: List<HrOrgUnit>): List<HrBranch> {
        val order = mutableListOf<String>(); val groups = mutableMapOf<String, MutableList<HrOrgUnit>>(); val names = mutableMapOf<String, String>()
        for (u in units) {
            val k = u.officeId ?: ""
            if (k !in groups) order.add(k)
            groups.getOrPut(k) { mutableListOf() }.add(u)
            u.officeName?.let { names[k] = it }
        }
        return (order.filter { it.isEmpty() } + order.filter { it.isNotEmpty() }).map { k ->
            HrBranch(if (k.isEmpty()) "__none" else k, if (k.isEmpty()) "Chung · chưa gắn chi nhánh" else names[k] ?: "Chi nhánh", groups[k].orEmpty())
        }
    }
    /** Số người (không trùng) của mỗi phòng, gồm cả phòng con; vòng lặp cha–con không làm treo. */
    fun headcounts(units: List<HrOrgUnit>): Map<String, Int> {
        val kids = units.filter { it.parentId != null }.groupBy({ it.parentId!! }, { it.id })
        val byId = units.associateBy { it.id }
        val memo = mutableMapOf<String, Set<String>>()
        fun people(id: String, path: Set<String>): Set<String> {
            memo[id]?.let { return it }
            if (id in path) return emptySet()
            val s = byId[id]?.members.orEmpty().map { it.id }.toMutableSet()
            for (k in kids[id].orEmpty()) s.addAll(people(k, path + id))
            memo[id] = s
            return s
        }
        return units.associate { it.id to people(it.id, emptySet()).size }
    }
    /** Trải cây của một chi nhánh thành các dòng; chỉ đi vào phòng đang mở. */
    fun lines(units: List<HrOrgUnit>, open: Set<String>): List<HrOrgLine> {
        val ids = units.map { it.id }.toSet()
        val kids = mutableMapOf<String, MutableList<HrOrgUnit>>(); val roots = mutableListOf<HrOrgUnit>()
        for (u in units) { val p = u.parentId; if (p != null && p in ids && p != u.id) kids.getOrPut(p) { mutableListOf() }.add(u) else roots.add(u) }
        val out = mutableListOf<HrOrgLine>(); val seen = mutableSetOf<String>()
        fun walk(u: HrOrgUnit, depth: Int) {
            if (!seen.add(u.id)) return
            out.add(HrOrgLine("u:${u.id}", depth, u, null))
            if (u.id !in open) return
            for (m in u.members) out.add(HrOrgLine("m:${u.id}:${m.id}", depth + 1, null, m, m.id == u.headId))
            for (k in kids[u.id].orEmpty()) walk(k, depth + 1)
        }
        roots.forEach { walk(it, 0) }
        // Phòng nằm trong vòng lặp cha–con (không tới được từ gốc nào) vẫn hiện như một gốc.
        val reach = mutableSetOf<String>()
        fun mark(u: HrOrgUnit) { if (reach.add(u.id)) kids[u.id].orEmpty().forEach(::mark) }
        roots.forEach(::mark)
        for (u in units) if (u.id !in reach) { mark(u); walk(u, 0) }
        return out
    }
    /** Kết quả tìm (không dấu): phòng khớp tên, người khớp tên (mỗi người một lần, kèm tên phòng đầu tiên). */
    fun matches(units: List<HrOrgUnit>, q: String): Pair<List<HrOrgUnit>, List<Pair<HrMember, String>>> {
        val t = SearchFold.fold(q.trim())
        if (t.isEmpty()) return emptyList<HrOrgUnit>() to emptyList()
        val us = units.filter { SearchFold.fold(it.name).contains(t) }
        val seen = mutableSetOf<String>(); val people = mutableListOf<Pair<HrMember, String>>()
        for (u in units) for (m in u.members) if (SearchFold.fold(m.fullName ?: "").contains(t) && seen.add(m.id)) people.add(m to u.name)
        return us to people
    }
    /** Đường từ gốc tới phòng (để mở sẵn trong cây khi chạm kết quả tìm). */
    fun pathTo(units: List<HrOrgUnit>, id: String): Set<String> {
        val parents = units.associate { it.id to it.parentId }
        val path = mutableSetOf(id); var cur = parents[id]
        while (cur != null && path.add(cur)) cur = parents[cur]
        return path
    }
}

/** Yêu cầu thay đổi (thêm / đổi chức vụ, đổi trạng thái) HR gửi lên chờ duyệt. */
data class HrChange(
    val id: String, val employeeId: String?, val employeeName: String?, val kind: String?, val kindLabel: String?, val summary: String?, val state: String?,
    val approverName: String?, val requestedByName: String?, val requestedAt: String?, val decidedByName: String?, val decidedAt: String?, val decisionNote: String?,
    /** Người đang dùng app duyệt được yêu cầu này (máy chủ quyết). */
    val canDecide: Boolean,
) {
    val name get() = HrText.displayName(employeeName)
    val kindText get() = kindLabel ?: HrText.kind(kind)
    companion object {
        fun from(j: J): HrChange? = j["id"].sn?.let {
            HrChange(it, j["employee_id"].sn, j["employee_name"].str, j["kind"].str, j["kind_label"].str, j["summary"].str, j["state"].str, j["approver_name"].str,
                j["requested_by_name"].str, j["requested_at"].str, j["decided_by_name"].str, j["decided_at"].str, j["decision_note"].str, j["can_decide"].bn == true)
        }
        fun list(j: J) = j["requests"].list.mapNotNull(::from)
    }
}

object HrApprovals {
    /** Yêu cầu đang chờ mà người dùng này duyệt được (nút "Duyệt tất cả", số trên chip). */
    fun mine(pending: List<HrChange>) = pending.filter { it.state == "pending" && it.canDecide }
    fun toast(done: Int, skipped: Int, approve: Boolean): Pair<Boolean, String> {
        var t = if (approve) "Đã duyệt $done yêu cầu." else "Đã từ chối $done yêu cầu."
        if (skipped > 0) t += " Bỏ qua $skipped yêu cầu (đã có người xử lý hoặc không thuộc quyền bạn)."
        return (done > 0) to t
    }
    fun confirmText(n: Int) = if (n > 1) "Cả $n thay đổi được áp dụng ngay vào hồ sơ nhân sự." else "Thay đổi được áp dụng ngay vào hồ sơ nhân sự."
    /** Dòng sau khi xử lý: ai duyệt / từ chối, lý do. */
    fun decidedLine(r: HrChange, day: (String?) -> String): String? = r.decidedByName?.takeIf { it.isNotEmpty() }?.let { "${if (r.state == "rejected") "Từ chối" else "Duyệt"} bởi $it · ${day(r.decidedAt)}" }
    fun noteLine(r: HrChange): String? = r.decisionNote?.takeIf { it.isNotEmpty() }?.let { "${if (r.state == "rejected") "Lý do" else "Ghi chú"}: $it" }
}
