package vn.megatech.tonghoppos

import java.time.LocalDate
import java.time.ZoneId

// Màn "Của tôi" / "Team" (chép CuaToi.swift, anh duyệt 28/12). Số lấy từ GET /api/app/ca-nhan?so=1 (soThang) và GET /api/top.
// Máy chủ cũ chưa có thì ẩn khối, không đoán số. Tên chỉ số xếp hạng lấy theo `ten` máy chủ trả.
// Tệp thuần (không android.*): bài kiểm JVM chạy được.

data class SoThangKpi(val mucTieu: Double?, val denNay: Double?, val phanTram: Double?) {
    companion object { fun from(j: J): SoThangKpi? = if (!j.isObject) null else SoThangKpi(j["mucTieu"].dn, j["denNay"].dn, j["phanTram"].dn) }
}

/** Tiền là đồng; tỉ lệ là phần trăm (35.5 = 35,5%); null = chưa có mẫu số. */
data class SoThang(val j: J) {
    val boPhan get() = j["boPhan"].str
    val thang get() = j["thang"].str
    val start get() = j["start"].str
    val end get() = j["end"].str
    val cach: Map<String, String> get() = j["cach"].keys.mapNotNull { k -> j["cach"][k].str?.let { k to it } }.toMap()
    val kpi get() = SoThangKpi.from(j["kpi"])
    val kpiSoVe get() = SoThangKpi.from(j["kpiSoVe"])
    fun n(k: String): Double? = j[k].dn
    companion object { fun from(j: J): SoThang? = if (j.isObject) SoThang(j) else null }
}

data class TopDong(val hang: Int?, val ten: String?, val minh: Boolean?, val so: J, val id: String?, val lyDo: String?) {
    companion object {
        fun from(j: J): TopDong? = if (!j.isObject) null else
            TopDong(j["hang"].dn?.toInt(), j["ten"].str, j["minh"].bn, j["so"], j["id"].str, j["lyDo"].str)
    }
}

data class TopBao(
    val boPhan: String?, val caBang: Boolean?, val chiSo: String?, val ten: String?, val donVi: String?, val cach: String?,
    val toiThieu: Double?, val start: String?, val end: String?, val dong: List<TopDong>, val minh: TopDong?, val soNguoi: Double?,
    /** 31/12/2026: máy chủ đã xếp hạng lại chỉ trong team của người xem (nhân viên, mentor, leader). null = máy chủ cũ. */
    val trongTeam: Boolean? = null,
) {
    companion object {
        fun from(j: J): TopBao? = if (!j.isObject) null else TopBao(
            j["boPhan"].str, j["caBang"].bn, j["chiSo"].str, j["ten"].str, j["donVi"].str, j["cach"].str, j["toiThieu"].dn,
            j["start"].str, j["end"].str, j["dong"].list.mapNotNull { TopDong.from(it) }, TopDong.from(j["minh"]), j["soNguoi"].dn,
            j["trongTeam"].bn,
        )
    }
}

/** Một ô số: nhãn ghi rõ là số gì, giá trị, dòng nhỏ, tô đỏ. */
data class OSo(val nhan: String, val giaTri: String, val dong: String, val do_: Boolean)

object CuaToiChu {
    fun caNhanSoPath(thang: String?): String = "/api/app/ca-nhan?so=1" + (thang?.let { "&thang=${Q.value(it)}" } ?: "")
    fun topPath(boPhan: String, start: String, end: String, pos: String): String =
        "/api/top?boPhan=${Q.value(boPhan)}&start=${Q.value(start)}&end=${Q.value(end)}&posIds=${Q.value(pos)}"

    /** Giá trị của dòng xếp hạng theo chỉ số máy chủ đặt. */
    fun giaTri(d: TopDong, chiSo: String?): Double? {
        val s = d.so
        if (!s.isObject) return null
        return when (chiSo) {
            "doanhThu", "don", "giaTriDon", "tiLeChot", "soVe" -> s[chiSo].dn
            else -> s["doanhThu"].dn ?: s["don"].dn ?: s["soVe"].dn
        }
    }
    fun chu(v: Double?, donVi: String?, hideMoney: Boolean): String {
        if (v == null) return "–"
        return when (donVi) {
            "tien" -> if (hideMoney) "•••" else Fmt.shortVnd(v)
            "phan_tram" -> Fmt.pct(v)
            else -> Fmt.int(v)
        }
    }
    fun lyDo(s: String?): String? = when (s) { "chua_co_so" -> "chưa có số"; "chua_du_mau" -> "chưa đủ mẫu"; else -> null }
    /** "yyyy-MM" của tháng này hoặc tháng trước theo giờ Việt Nam. */
    fun thang(truoc: Boolean, today: LocalDate = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"))): String {
        val d = if (truoc) today.minusMonths(1) else today
        return "%04d-%02d".format(d.year, d.monthValue)
    }
    /** Ô số theo bộ phận. Ngưỡng đỏ: tỉ lệ chốt Sale <40%; hoàn ≥7% hoặc hủy ≥5%. CSKH không có tỉ lệ chốt. */
    fun o(s: SoThang, hideMoney: Boolean): List<OSo> {
        fun t(k: String) = if (hideMoney) "•••" else Fmt.shortVnd(s.n(k))
        fun n(k: String) = s.n(k)?.let { Fmt.int(it) } ?: "–"
        fun p(k: String) = Fmt.tiLe(s.n(k))
        val hoanHuy = OSo("Hoàn · hủy", "${n("donHoan")} · ${n("donHuy")}", "${p("tiLeHoan")} · ${p("tiLeHuy")} đơn chốt",
            Nguong.hoanDo(s.n("tiLeHoan")) || Nguong.huyDo(s.n("tiLeHuy")))
        return when (s.boPhan) {
            "sale" -> listOf(
                OSo("Số được chia", n("soDuocChia"), "số khách chia cho tôi", false),
                OSo("Đơn chốt", n("donChot"), "giá trị đơn ${t("giaTriDon")}", false),
                OSo("Tỉ lệ chốt", p("tiLeChot"), s.n("kpiTiLeChot")?.let { "KPI ${Fmt.pct(it)}" } ?: "đơn chốt ÷ số được chia", Nguong.chotSaleDo(s.n("tiLeChot"))),
                hoanHuy,
            )
            "cskh" -> listOf(
                OSo("Cuộc gọi (theo ghi chú Pancake)", n("cuocGoi"), "${n("khongNgheMay")} không nghe máy · ${n("ghiChu")} ghi chú", false),
                OSo("Đơn chốt", n("donChot"), "giá trị đơn ${t("giaTriDon")}", false),
                OSo("Khách cần gọi lại", n("khachCanGoiLai"), "${n("khachChuaGhiChu")} chưa ghi chú · ${n("khachQua20Ngay")} quá 20 ngày", false),
                hoanHuy,
            )
            "mkt" -> listOf(
                OSo("Chi phí quảng cáo", t("chiPhi"), "ROAS ${s.n("roas")?.let { String.format(java.util.Locale.US, "%.1f", it).replace('.', ',') } ?: "–"}", false),
                OSo("Số về", n("soVe"), "số chia cho Sale · ${t("chiPhiMoiSo")}/số", false),
                OSo("Đơn New", n("donNew"), "${n("donMkt")} đơn MKT", false),
                OSo("CSKH chốt đơn của tôi", p("tiLeCskhChotDon"), "${n("donCskhChot")} đơn · ${p("tiLeCskhChotDoanhThu")} doanh thu", false),
            )
            else -> emptyList()
        }
    }
    /** Số lớn trên thẻ xanh. */
    fun chinh(s: SoThang): Pair<String, Double?> = when (s.boPhan) {
        "mkt" -> "Doanh thu MKT của tôi (DT New)" to s.n("dtNew")
        "cskh" -> "Doanh thu CSKH của tôi" to s.n("doanhThu")
        else -> "Doanh thu chốt của tôi" to s.n("doanhThu")
    }
    /** Dòng KPI dưới số lớn. */
    fun kpiDong(k: SoThangKpi?, hideMoney: Boolean): String {
        val muc = k?.mucTieu ?: return "Chưa đặt KPI tháng."
        fun m(v: Double) = if (hideMoney) "•••" else Fmt.shortVnd(v)
        return "KPI tháng ${m(muc)} · đạt ${Fmt.tiLe(k.phanTram)}" + (k.denNay?.let { " · đến hôm nay cần ${m(it)}" } ?: "")
    }
    fun tenBoPhan(boPhan: String) = when (boPhan) { "sale" -> "Sale"; "cskh" -> "CSKH"; "mkt" -> "MKT"; else -> "" }
    /** "Hạng của tôi": "5/18 · 12,4 tr" hoặc lý do chưa xếp. */
    fun hangCuaToi(b: TopBao, hideMoney: Boolean): String? {
        val m = b.minh ?: b.dong.firstOrNull { it.minh == true } ?: return null
        val hang = m.hang?.let { "$it" + (b.soNguoi?.let { n -> "/${Fmt.int(n)}" } ?: "") } ?: lyDo(m.lyDo) ?: "–"
        return "$hang · ${chu(giaTri(m, b.chiSo), b.donVi, hideMoney)}"
    }
}
