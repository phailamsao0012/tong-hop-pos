package vn.megatech.tonghoppos

// 01/01/2027 (danh mục sếp): màn chỉ hiện số và nhãn ngắn; chữ giải thích chuyển vào nút "i" (InfoSheet), không bỏ chữ nào.
// Logic thuần, có bài kiểm JVM (GonChuTest).

object GonChu {
    /** Ghép phần giải thích của nút "i": bỏ dòng trống, mỗi ý một đoạn. */
    fun ghep(vararg y: String?): String = y.mapNotNull { it?.trim()?.takeIf { s -> s.isNotEmpty() } }.joinToString("\n\n")

    // ---------- Chữ dưới thẻ xanh ----------
    const val SALE_CACH_TINH = "Đơn chốt = chờ XN + đã XN · Giá trị TB = doanh thu Sale ÷ đơn chốt Sale"
    const val SALE_DO = "Tỷ lệ chốt dưới 40%: tô đỏ."
    const val CSKH_CACH_TINH = "Giá trị TB = doanh thu CSKH ÷ đơn chốt"
    const val VD_CHAM = "Chạm số đơn để xem danh sách đơn vào Chờ xác nhận trong kỳ."

    /** Nút "i" của thẻ xanh Sale: định nghĩa máy chủ, cách tính, ngưỡng đỏ (khi đang đỏ), phạm vi thẻ. */
    fun theXanhSale(def: String?, doDo: Boolean, phamVi: String): String = ghep(def, SALE_CACH_TINH, if (doDo) SALE_DO else null, phamVi)
    fun theXanhCskh(def: String?, phamVi: String): String = ghep(def, CSKH_CACH_TINH, phamVi)
    fun mktGhiChu(laNew: Boolean, chuaCoChiPhi: Boolean, motPos: Boolean): String = listOfNotNull(
        if (laNew) "DT New = doanh thu MKT từ khách mới" else null, "Đơn lên = đơn MKT tạo trong kỳ", "Giá trị TB = doanh thu ÷ đơn XN",
        if (chuaCoChiPhi) "chi phí quảng cáo chưa có số liệu" else if (motPos) "chi phí quảng cáo là của mọi POS" else null,
    ).joinToString(" · ")
    fun theXanhMkt(def: String?, ghiChu: String): String = ghep(def, ghiChu)
    fun theXanhVanDon(def: String, ngayNgan: String?, phamVi: String?): String = ghep(def, ngayNgan, VD_CHAM, phamVi)

    // ---------- Chữ trên bảng từng nhân viên ----------
    fun soTungNguoi(scope: String) = "Số từng người · $scope. Chạm số để xem đơn của người đó."
    const val BANG_CSKH = "Đơn chốt trong kỳ của từng người (NV chăm sóc trên đơn, trống thì người bán) · so cùng kỳ chọn ngay dưới · bấm số để xem từng đơn"
    const val BANG_SALE = "Đơn chốt trong kỳ của từng người bán · Số chia = đơn lên trong kỳ (như ô Tất cả trên Pancake) · tỷ lệ chốt = số chia đã chốt ÷ số chia (không vượt 100%) · bấm số để xem từng đơn"
    const val BANG_CACH_TINH = "Tỷ lệ chốt ở bảng này không theo Cách tính"
    fun tenBang(team: String) = if (team == "cskh") "Từng nhân viên CSKH" else "Từng nhân viên Sale"
    fun bang(team: String) = (if (team == "cskh") BANG_CSKH else BANG_SALE) + " · " + BANG_CACH_TINH
    /** Nút "i" của bảng: dòng phạm vi (nếu có) rồi đoạn giải thích của bảng. */
    fun bangInfo(team: String, scope: String?): String = ghep(scope?.let { soTungNguoi(it) }, bang(team))
}

/**
 * Việc 9 (sếp 01/01/2027): bảng "Xếp hạng CSKH · Hôm nay" ngay dưới tiêu đề, như iPhone (CskhHubView.rankingTodaySection):
 * cột Nhân sự, Đơn chốt, TL chốt, Doanh thu. Số lấy nguyên dòng bảng từng nhân viên (/api/reports/product-groups), app không tự tính.
 */
object CskhXepHang {
    val COT = listOf("Nhân sự", "Đơn chốt", "TL chốt", "Doanh thu")
    const val RONG = "Chưa có đơn chốt CSKH hôm nay."
    const val SO_SANH = "So sánh ›"
    const val THU_GON = "Thu gọn"
    const val TOI_DA = 10

    /** Bỏ người chưa có đơn nào, xếp doanh thu giảm dần (rồi đơn chốt, rồi tên), lấy 10 người đầu. */
    fun xep(ds: List<StaffRow>): List<StaffRow> = ds
        .filter { (it.closed ?: 0.0) > 0 || (it.created ?: 0.0) > 0 }
        .sortedWith(compareByDescending<StaffRow> { it.closedNet ?: 0.0 }.thenByDescending { it.closed ?: 0.0 }.thenBy { it.name.orEmpty() })
        .take(TOI_DA)
    fun don(s: StaffRow) = s.closed?.let { Fmt.int(it) } ?: "—"
    fun tl(s: StaffRow) = Fmt.pct(s.closeRate)
    fun tien(s: StaffRow, an: Boolean) = s.closedNet?.let { if (an) "•••" else Fmt.short(it) } ?: "—"
}

/**
 * 02/01/2027: tab Sale làm như tab CSKH: bảng xếp hạng (Nhân sự · Đơn chốt · TL chốt · Doanh thu) ngay dưới "Theo nhân viên Sale",
 * bảng đủ cột có So cùng kỳ nằm sau nút "So sánh ›". Sale theo kỳ đang chọn trên thanh kỳ (CSKH luôn hôm nay).
 */
object SaleXepHang {
    fun tieuDe(p: Period) = "Xếp hạng Sale · ${p.title}"
    fun rong(p: Period) = "Chưa có đơn chốt Sale trong kỳ ${p.title.lowercase()}."
}
