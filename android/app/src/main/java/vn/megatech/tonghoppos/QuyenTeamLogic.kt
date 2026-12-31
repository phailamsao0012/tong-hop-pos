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
