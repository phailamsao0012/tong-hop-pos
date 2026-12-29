package vn.megatech.tonghoppos

// Tệp thuần (không android.*, không compose): logic giao diện đợt 2 "Android giống iPhone" (Sale, CSKH, MKT, Vận đơn, Tin nhắn, Khác).
// 29/12: chép theo iPhone bản 32 (ThanhKy, MTPortfolioHero, MTDrilldownRow, ChatList, MoreHome). Không đổi số hay cách tính. Có bài kiểm JVM.

/** Thanh kỳ (ThanhKy của iPhone): Hôm nay, 7 ngày, Tháng, Khác. Các kỳ còn lại (Hôm qua, Tháng trước, 30/60/90 ngày) nằm trong "Khác". */
object KyChon {
    const val KHAC = "khac"
    /** Mã ô đang sáng của một kỳ. */
    fun ma(p: Period): String = when (p) { Period.Today -> "today"; Period.Week -> "week"; Period.Month -> "month"; else -> KHAC }
    /** Bốn ô; ô "Khác" ghi tên kỳ đang chọn khi kỳ đó nằm trong "Khác". */
    fun nut(p: Period): List<Pair<String, String>> =
        listOf("today" to "Hôm nay", "week" to "7 ngày", "month" to "Tháng", KHAC to if (ma(p) == KHAC) p.title else "Khác")
    /** Kỳ của một ô; null là ô "Khác" (mở bảng chọn). */
    fun tuMa(ma: String): Period? = when (ma) { "today" -> Period.Today; "week" -> Period.Week; "month" -> Period.Month; else -> null }
    /** Các kỳ trong bảng "Khác": đủ các kỳ của dải chip cũ (Hôm qua, Tháng trước, 30, 60, 90 ngày). */
    val khac: List<Period> get() = listOf(Period.Yesterday, Period.Last, Period.D30, Period.D60, Period.D90)
}

/** Chữ trên thẻ xanh đợt 2. */
object TheXanhChu {
    /** Dòng phụ dưới nhãn (như iPhone): "Tháng này · Mọi POS", thêm nhóm đơn; tài khoản được cấp POS ghi "N POS được cấp". */
    fun phamVi(period: Period, pos: String, product: String = "all", granted: Int = 0): String {
        val p = when { pos.isNotEmpty() -> Pos.name(pos); granted > 0 -> "$granted POS được cấp"; else -> "Mọi POS" }
        val nhom = when (product) { "all" -> null; "gentadox" -> "nhóm Gentadox"; "skgk" -> "nhóm SK + GK"; else -> "nhóm $product" }
        return listOfNotNull(period.title, p, nhom).joinToString(" · ")
    }
    /** Viên tỷ lệ chốt: "Chốt 42,5%"; chưa có tỷ lệ thì không có viên. */
    fun vienChot(rate: Double?): String? = rate?.takeIf { !it.isNaN() }?.let { "Chốt ${Fmt.pct(it)}" }
    /** Viên tỷ lệ hoàn của Vận đơn: "Hoàn 6,2%". */
    fun vienHoan(rate: Double?): String? = rate?.takeIf { !it.isNaN() }?.let { "Hoàn ${Fmt.pct(it)}" }
    /** Số đơn: "12 đơn". */
    fun don(n: Double): String = "${Fmt.int(n)} đơn"
    /** Giá trị TB đơn = doanh thu ÷ đơn chốt; không có đơn thì null (hiện "—"). */
    fun aov(net: Double, orders: Double): Double? = if (orders > 0) net / orders else null
}

/** Dòng "Nghiệp vụ & Phân tích chuyên sâu" (MTDrilldownRow của iPhone): tên và dòng giải thích của từng trang phụ. */
object NghiepVu {
    data class Dong(val id: String, val title: String, val sub: String?)
    /** Trang phụ Sale (SALE_TABS trừ "compare"), tên theo iPhone; trang iPhone không có dòng riêng thì giữ tên cũ. */
    fun sale(id: String, cu: String): Dong = when (id) {
        "batches" -> Dong(id, "Độ phủ Data được chia trong kỳ", "Kiểm tra lượng số được chia, tỷ lệ mua và doanh thu trên từng tệp data")
        "shift" -> Dong(id, "Điều hành nhịp chốt trong ca", "Theo dõi tốc độ nhận số và chốt đơn trực tiếp theo từng khung giờ ca")
        else -> Dong(id, cu, null)
    }
    /** Trang phụ CSKH (CSKH_TABS trừ "compare"), tên theo khối "Quản lý chuyên sâu CSKH" của iPhone. */
    fun cskh(id: String, cu: String): Dong = when (id) {
        "repurchase" -> Dong(id, "Phễu Mua lại & Upsell 30 / 60 / 90 ngày", "Tỷ lệ quay lại lần 2, lần 3 và nhóm sản phẩm khách mua lại nhiều")
        "dormant" -> Dong(id, "Khách ngủ đông lâu chưa mua", "Khai thác tệp khách từng mua thành công quá 30 / 60 / 90 ngày")
        "cskh-kpi" -> Dong(id, "Thiết lập & Lịch sử KPI 6 tháng CSKH", "Điều chỉnh chỉ tiêu cá nhân và theo dõi biểu đồ 6 tháng")
        else -> Dong(id, cu, null)
    }
    const val TEN_SALE = "Nghiệp vụ & Phân tích chuyên sâu"
    const val TEN_CSKH = "Quản lý chuyên sâu CSKH"
    const val DON_CHOT_TEN = "Đơn chốt & Lịch sử người xác nhận"
    const val DON_CHOT_PHU = "Xem chi tiết từng đơn chốt, ai lên đơn, ai gọi xác nhận và thời điểm chốt"
}

/** Thẻ hồ sơ ở mục Khác (profileHero của iPhone). */
object HoSoThe {
    /** Tên (phần trước " · ") và dòng dưới: mã NV rồi chức vụ. */
    fun tach(displayName: String, chuc: String): Pair<String, String> {
        val parts = displayName.split(" · ")
        return parts.first() to (parts.drop(1) + chuc).filter { it.isNotBlank() }.joinToString(" · ")
    }
    /** Hai chữ cái đầu của hai từ cuối tên; tên rỗng thì "?". */
    fun chuCai(ten: String): String = ten.split(" ").filter { it.isNotBlank() }.takeLast(2).joinToString("") { it.take(1).uppercase() }.ifEmpty { "?" }
}
