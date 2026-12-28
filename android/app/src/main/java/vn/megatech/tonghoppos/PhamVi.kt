package vn.megatech.tonghoppos

// Quyền xem theo vai trò, chép từ iPhone PhamVi.swift + API.Me (anh duyệt 28/12). Hợp đồng: `phamVi` trong /api/auth/me.
// App KHÔNG tự suy quyền từ `pages`: máy chủ nói tài khoản xem mình, team hay tất cả, và mục nào được mở.
// Tệp thuần (không android.*, không compose) để bài kiểm JVM chạy được.

data class PhamVi(
    /** nhan_vien · mentor · leader · giam_doc · chu */
    val vaiTro: String? = null,
    /** sale · cskh · mkt · tat_ca · null (chưa rõ) */
    val boPhan: String? = null,
    /** minh · team · tat_ca · khong */
    val xem: String? = null,
    val nguoi: List<Nguoi> = emptyList(),
    val team: List<TeamRef> = emptyList(),
    /** Mục app được mở, đúng thứ tự: cua-toi, team, tong-quan, sale, cskh, mkt, van-don, voucher, tin-nhan. */
    val muc: List<String>? = null,
    /** ok · chua_cap_quyen */
    val trangThai: String? = null,
    val lyDo: String? = null,
    val loiNhac: String? = null,
) {
    data class Nguoi(val id: String, val ten: String?)
    data class TeamRef(val id: String, val ten: String?, val boPhan: String?)

    val chuaCapQuyen: Boolean get() = trangThai == "chua_cap_quyen" || xem == "khong"
    /** Tài khoản bị giới hạn (xem mình hoặc team): thanh dưới theo `muc` của máy chủ. */
    val gioiHan: Boolean get() = xem == "minh" || xem == "team"
    /** Đổi phạm vi thì dựng lại giao diện, bỏ trang và số đang xem. */
    val khoa: String get() = listOf(vaiTro ?: "", boPhan ?: "", xem ?: "", (muc ?: emptyList()).joinToString(","), team.joinToString(",") { it.id }, trangThai ?: "").joinToString("|")
    val tenBoPhan: String get() = when (boPhan) { "sale" -> "Sale"; "cskh" -> "CSKH"; "mkt" -> "MKT"; else -> "" }

    companion object {
        /** Đọc dễ dãi: một ô sai kiểu thì bỏ ô đó, không làm hỏng cả /api/auth/me. Không phải object thì null. */
        fun from(j: J): PhamVi? {
            if (!j.isObject) return null
            val muc = j["muc"].takeIf { it.isArray }?.list?.mapNotNull { it.str }
            return PhamVi(
                vaiTro = j["vaiTro"].str, boPhan = j["boPhan"].str, xem = j["xem"].str,
                nguoi = j["nguoi"].list.mapNotNull { n -> n["id"].str?.let { Nguoi(it, n["ten"].str) } },
                team = j["team"].list.mapNotNull { t -> t["id"].str?.let { TeamRef(it, t["ten"].str, t["boPhan"].str) } },
                muc = muc, trangThai = j["trangThai"].str, lyDo = j["ly_do"].str, loiNhac = j["loiNhac"].str,
            )
        }
    }
}

/** Phần dùng của /api/auth/me (như API.Me của iPhone). */
data class MeInfo(
    val userId: String, val email: String, val displayName: String, val role: String, val title: String?,
    val views: List<String>?, val posIds: List<String>?, val team: String?,
    /** "cho_duyet" = tài khoản mới chưa được chủ hệ thống duyệt. */
    val status: String?,
    /** false = tài khoản chỉ đăng nhập bằng Google / Apple. */
    val hasPassword: Boolean?, val providers: List<String>?,
    /** Danh sách trang thật sự mở được (máy chủ đã tính); có thì ưu tiên hơn `views`. */
    val pages: List<String>?,
    val phamVi: PhamVi?,
) {
    val pending: Boolean get() = status == "cho_duyet"
    val chuaCapQuyen: Boolean get() = phamVi?.chuaCapQuyen == true
    /** Màn chờ (chưa duyệt) hoặc chưa cấp quyền: không gọi đường số liệu nào. */
    val manCho: Boolean get() = pending || chuaCapQuyen
    /** Câu nhắc của máy chủ; thiếu thì câu chung theo lý do. */
    val loiNhacQuyen: String get() {
        phamVi?.loiNhac?.trim()?.takeIf { it.isNotEmpty() }?.let { return it }
        return when (phamVi?.lyDo) {
            "chua_noi_ho_so" -> "Tài khoản chưa nối với hồ sơ nhân viên trên POS. Nhờ chủ hệ thống nối hồ sơ rồi bấm Kiểm tra ngay."
            "chua_ro_bo_phan" -> "Tài khoản chưa rõ thuộc bộ phận nào. Nhờ chủ hệ thống gán bộ phận rồi bấm Kiểm tra ngay."
            "chua_gan_team" -> "Tài khoản leader, mentor chưa được gán team. Nhờ chủ hệ thống gán team rồi bấm Kiểm tra ngay."
            else -> "Tài khoản chưa được cấp quyền xem số. Nhờ chủ hệ thống cấp quyền rồi bấm Kiểm tra ngay."
        }
    }
    /** Mục máy chủ mở cho tài khoản giới hạn; null = theo quyền cũ (máy chủ cũ, giám đốc, chủ hệ thống). */
    val mucGioiHan: List<String>? get() { val p = phamVi ?: return null; return if (p.gioiHan) p.muc else null }
    /** Chỗ đầu thanh là màn Của tôi / Team (thay Tổng quan) với tài khoản giới hạn. */
    val coCuaToi: Boolean get() = mucGioiHan?.let { "cua-toi" in it || "team" in it } ?: false
    val laTeam: Boolean get() = phamVi?.xem == "team"

    /** Cùng quy tắc với web (lib/access.ts), chép từ API.Me.canView của iPhone. */
    fun canView(v: String): Boolean {
        if (pending) return false
        if (v == "security" || v == "metrics") return true
        if (role == "owner") return true
        pages?.let { return v in it }
        if (v in DIRECTOR_VIEWS) return role == "director"
        if (v in OWNER_VIEWS) return false
        val granted = views ?: emptyList()
        return (listOf(v) + (IMPLIED[v] ?: emptyList())).any { it in granted }
    }
    /** Ai thấy mục CSKH ở thanh dưới: người thuộc CSKH và cấp quản lý (anh Vũ 16/12). */
    val canSeeCskhTab: Boolean get() {
        if (pending) return false
        if (role == "owner" || role == "director") return true
        if ((team ?: "").lowercase() == "cskh") return true
        return CSKH_VIEWS.any { canView(it) }
    }

    companion object {
        val DIRECTOR_VIEWS = setOf("recruit", "people", "person", "levels", "org")
        val OWNER_VIEWS = setOf("config", "audit", "dispatch", "cskh-kpi", "sale-kpi")
        private val CSKH_VIEWS = listOf("cskh-overview", "calls", "care", "origin", "repurchase", "dormant", "cskh-analytics")
        val IMPLIED: Map<String, List<String>> = mapOf(
            "origin" to listOf("calls", "care"),
            "cskh-overview" to listOf("calls", "care", "origin", "repurchase", "dormant"),
            "sale-overview" to listOf("compare", "batches", "overview"),
            "sale-teams" to listOf("sale-overview", "compare", "batches", "overview", "sale-analytics"),
            "cskh-teams" to listOf("cskh-overview", "calls", "care", "origin", "repurchase", "dormant", "cskh-analytics"),
            "mkt-roas" to listOf("marketing"),
            "products" to listOf("overview", "center", "pipeline"),
            "van-don" to listOf("pipeline"),
            "uncounted" to listOf("overview"),
            "customer360" to listOf("customers", "repurchase", "dormant", "care"),
            "sale-analytics" to listOf("compare", "batches", "overview", "sale-overview", "shift"),
            "sale-quality" to listOf("sale-analytics", "compare", "sale-overview"),
            "cskh-analytics" to listOf("calls", "care", "origin", "repurchase", "dormant", "cskh-overview"),
        )

        fun from(j: J): MeInfo? {
            if (!j.isObject) return null
            fun strs(k: String) = j[k].takeIf { it.isArray }?.list?.mapNotNull { it.str }
            return MeInfo(
                userId = j["userId"].s, email = j["email"].s, displayName = j["displayName"].s, role = j["role"].s, title = j["title"].str,
                views = strs("views"), posIds = strs("posIds"), team = j["team"].str, status = j["status"].str,
                hasPassword = j["hasPassword"].bn, providers = strs("providers"), pages = strs("pages"), phamVi = PhamVi.from(j["phamVi"]),
            )
        }
    }
}

/** Các mục thanh dưới (MainTab của iPhone). Tin nhắn (Đợt 3) chưa có trên Android. */
enum class MainTab { Overview, Sale, Cskh, Mkt, Ops, Chat, More }

/** icon: khoá biểu tượng, phần giao diện đổi sang ImageVector. */
data class BarItem(val tab: MainTab, val title: String, val icon: String)

object PhamViTab {
    /** Đổi tên mục của máy chủ sang tab có sẵn trong app. "cua-toi", "team" dùng chỗ đầu thanh (màn Của tôi / Team). */
    fun tab(muc: String): MainTab? = when (muc) {
        "cua-toi", "team", "tong-quan" -> MainTab.Overview
        "sale" -> MainTab.Sale
        "cskh" -> MainTab.Cskh
        "mkt" -> MainTab.Mkt
        "van-don" -> MainTab.Ops
        "tin-nhan" -> MainTab.Chat
        else -> null
    }
    fun tabs(muc: List<String>): List<MainTab> {
        val out = mutableListOf<MainTab>()
        for (m in muc) { val t = tab(m); if (t != null && t !in out) out.add(t) }
        return out
    }

    private fun item(t: MainTab, me: MeInfo?): BarItem = when (t) {
        MainTab.Sale -> BarItem(t, "Sale", "sale")
        MainTab.Cskh -> BarItem(t, "CSKH", "cskh")
        MainTab.Mkt -> BarItem(t, "MKT", "mkt")
        MainTab.Ops -> BarItem(t, "Vận đơn", "van-don")
        MainTab.Chat -> BarItem(t, "Tin nhắn", "tin-nhan")
        MainTab.More -> BarItem(t, "Khác", "khac")
        MainTab.Overview -> if (me?.coCuaToi == true) {
            if (me.laTeam) BarItem(t, "Team", "team") else BarItem(t, "Của tôi", "cua-toi")
        } else BarItem(t, "Tổng quan", "tong-quan")
    }

    /**
     * Như RootTabs.barItems của iPhone: tài khoản giới hạn theo `muc` của máy chủ (đúng thứ tự), còn lại theo quyền trang.
     * [chat] = app đã có Tin nhắn chưa (Android: Đợt 3, tạm ẩn).
     */
    fun barItems(me: MeInfo?, chat: Boolean = false): List<BarItem> {
        val muc = me?.mucGioiHan
        val tabs = if (muc != null) tabs(muc) else buildList {
            add(MainTab.Overview)
            if (me == null || me.canView("compare")) add(MainTab.Sale)
            if (me?.canSeeCskhTab ?: true) add(MainTab.Cskh)
            if (me == null || me.canView("mkt-roas")) add(MainTab.Mkt)
            if (me == null || me.canView("van-don") || me.canView("pipeline")) add(MainTab.Ops)
            add(MainTab.Chat)
        }
        return (tabs.filter { chat || it != MainTab.Chat } + MainTab.More).map { item(it, me) }
    }
}
