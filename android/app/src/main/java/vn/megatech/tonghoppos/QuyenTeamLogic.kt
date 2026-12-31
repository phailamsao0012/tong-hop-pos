package vn.megatech.tonghoppos

// Leader, Mentor chỉ còn số của team mình (31/12/2026, anh Vũ "không ai được xem của team khác cả"; máy chủ:
// plan 2026-12-31-quyen-xem-theo-team). Đường số cả công ty (/api/reports/pancake-ref, kpi-day, data-moi, advisor…) trả 403
// cho tài khoản giới hạn: app không gọi, khối số cả công ty tự ẩn, không hiện "Thử lại". Như PhamVi.swift bản 34 của iPhone.
// Tệp thuần (không android.*, không compose) để bài kiểm JVM chạy được.

object ChanQuyen {
    /** Câu của màn MKT khi máy chủ trả 403. */
    const val KHONG_CO_SO = "Không có số cho tài khoản này"
    /** Tài khoản giới hạn (xem mình hoặc team): không có số cả công ty. */
    fun khongSoCongTy(me: MeInfo?): Boolean = me?.phamVi?.gioiHan == true
    /** Máy chủ từ chối theo quyền (403). */
    fun la403(e: Throwable?): Boolean = e is ApiError && e.code == 403
    /** Trang chủ hỏi Doanh thu hôm nay (pancake-ref): có quyền trang và không phải tài khoản giới hạn. */
    fun hoiRef(coQuyenTrang: Boolean, me: MeInfo?): Boolean = coQuyenTrang && !khongSoCongTy(me)
    /** Trạng thái đồng bộ: tài khoản giới hạn chỉ được bản nhẹ ?lite=1 (bản đủ trả 403, lib/auth/staff-paths.ts staffOpen). */
    fun syncPath(lite: Boolean): String = if (lite) "/api/sync/pos?lite=1" else "/api/sync/pos"
    /** Đuôi " · N bản ghi"; bản nhẹ không có records thì bỏ, không ghi "0 bản ghi". */
    fun banGhi(records: Double?): String = records?.let { " · ${Fmt.int(it)} bản ghi" } ?: ""
}

/** Chữ phạm vi cho tài khoản xem theo team (Vận đơn, Top): không để chữ "mọi POS" đứng một mình như số cả công ty. */
object PhamViChu {
    fun theoTeam(p: PhamVi?): Boolean = p?.xem == "team"
    /** "Team A" khi máy chủ gửi tên một team, không thì "Team của bạn". */
    fun tenTeam(p: PhamVi?): String {
        val ten = (p?.team ?: emptyList()).mapNotNull { it.ten?.trim()?.takeIf { s -> s.isNotEmpty() } }
        return if (ten.size == 1) ten[0] else "Team của bạn"
    }
    /** Thêm tên team trước nhãn phạm vi khi xem theo team. ("Tháng này · Mọi POS" → "Team A · Tháng này · Mọi POS") */
    fun kem(p: PhamVi?, nhan: String): String = if (theoTeam(p)) "${tenTeam(p)} · $nhan" else nhan
    /** Câu thêm ở màn Vận đơn khi xem theo team. */
    fun vanDonGhiChu(p: PhamVi?): String? =
        if (theoTeam(p)) "Tài khoản của bạn chỉ xem đơn của team mình (${tenTeam(p)}), không phải số cả công ty." else null

    /** Tiêu đề khối Top: máy chủ xếp trong team thì ghi "trong team". */
    fun topTieuDe(caBang: Boolean, trongTeam: Boolean, tenBoPhan: String): String =
        if (caBang) (if (trongTeam) "Xếp hạng trong team" else "Xếp hạng")
        else if (trongTeam) "Top $tenBoPhan trong team" else "Top $tenBoPhan"
    /** Dòng phạm vi dưới tiêu đề Top: tháng, team (khi xếp trong team), POS. */
    fun topPhamVi(truoc: Boolean, trongTeam: Boolean, tenTeam: String, posNhan: String): String =
        listOfNotNull(if (truoc) "Tháng trước" else "Tháng này", if (trongTeam) "chỉ người trong $tenTeam" else null, posNhan).joinToString(" · ")

    /** Dòng tổng của khối Vận đơn theo người: "Cả team Sale" khi xem theo team. */
    fun vdTong(tenKhoi: String, theoTeam: Boolean): String = if (theoTeam) "Cả team $tenKhoi" else "Cả $tenKhoi"
    fun vdTrong(theoTeam: Boolean): String =
        if (theoTeam) "Không có đơn của người trong team trong kỳ và POS đang chọn." else VdctChu.TRONG
}

/** Tổng quan của Leader, Mentor chỉ còn bộ phận của mình và Vận đơn (máy chủ thu số về team, ô MKT của team Sale / CSKH để trống).
 *  Chữ trên màn nói đúng bộ phận đang hiện, không ghi "4 bộ phận" như cả công ty. Khoá bộ phận: sale, cskh, mkt, vandon. */
object TongQuanPhamVi {
    val TAT_CA = listOf("sale", "cskh", "mkt", "vandon")
    fun ten(k: String): String = when (k) { "sale" -> "Sale"; "cskh" -> "CSKH"; "mkt" -> "MKT"; "vandon" -> "Vận đơn"; else -> k }
    /** Bộ phận hiện ở Tổng quan, đúng thứ tự. Tài khoản không giới hạn: đủ 4. */
    fun boPhan(me: MeInfo?): List<String> {
        if (!ChanQuyen.khongSoCongTy(me)) return TAT_CA
        return when (me?.phamVi?.boPhan) { "sale" -> listOf("sale", "vandon"); "cskh" -> listOf("cskh", "vandon"); "mkt" -> listOf("mkt", "vandon"); else -> listOf("sale", "cskh", "vandon") }
    }
    /** "Sale và Vận đơn", "Sale, CSKH và Vận đơn". */
    fun tenDs(ds: List<String>): String {
        val t = ds.map { ten(it) }
        return if (t.size <= 1) t.firstOrNull() ?: "" else t.dropLast(1).joinToString(", ") + " và " + t.last()
    }
    /** "4 bộ phận" hoặc "Team A · Sale và Vận đơn". */
    fun tieuDe(me: MeInfo?): String {
        if (!ChanQuyen.khongSoCongTy(me)) return "4 bộ phận"
        val ds = tenDs(boPhan(me))
        return if (PhamViChu.theoTeam(me?.phamVi)) "${PhamViChu.tenTeam(me?.phamVi)} · $ds" else ds
    }
    fun nhanDoan(me: MeInfo?): String = if (ChanQuyen.khongSoCongTy(me)) "Bộ phận" else "Bốn bộ phận"
    /** "Tiến độ tháng, ba bộ phận" hoặc "Tiến độ tháng, Sale (team)". */
    fun tienDo(me: MeInfo?): String {
        if (!ChanQuyen.khongSoCongTy(me)) return "Tiến độ tháng, ba bộ phận"
        val ds = boPhan(me).filter { it != "vandon" }
        return if (ds.isEmpty()) "Tiến độ tháng" else "Tiến độ tháng, ${tenDs(ds)}" + if (PhamViChu.theoTeam(me?.phamVi)) " (team)" else ""
    }
}
