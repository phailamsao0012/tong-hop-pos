package vn.megatech.tonghoppos

import java.time.LocalDate
import java.time.temporal.ChronoUnit

// Voucher phần 2 (chép từ iPhone VoucherDinh.swift, VoucherHan.swift): đính mã cho khách, lịch sử tờ, hạn dùng theo loại quà.
// Hợp đồng: POST /api/voucher/khach, /dinh, /lich-su (mã nằm trong thân, không nằm trong địa chỉ); GET/POST /api/voucher/bo.
// App chỉ hiện tieuDe + dong máy chủ gửi, không tự viết câu kết quả. Tệp thuần (không android.*): bài kiểm JVM chạy được.

/** Mã đang đính cho ai. Người xem không được biết thì khach, sdt, don, ai là null. */
data class VoucherDinhTT(val khach: String?, val sdt: String?, val choDon: Boolean, val don: String?, val ngay: String?, val gio: String?, val ai: String?) {
    /** Các dòng hiện trong thẻ, bỏ phần bị che. */
    val dongHien: List<String> get() = buildList {
        val ten = listOf(khach, sdt).filter { !it.isNullOrEmpty() }.joinToString(" · ")
        if (ten.isNotEmpty()) add("Khách: $ten")
        if (!don.isNullOrEmpty()) add("Đơn: $don") else if (choDon) add("Đang chờ đơn: đơn về web thì tự gắn")
        val luc = listOfNotNull(gio, ngay?.let(VoucherHan::hien)).joinToString(" ")
        if (!ai.isNullOrEmpty()) add(if (luc.isEmpty()) "Người đính: $ai" else "Người đính: $ai, lúc $luc")
        else if (luc.isNotEmpty()) add("Đính lúc $luc")
    }
    companion object {
        fun from(j: J): VoucherDinhTT? = if (!j.isObject) null else
            VoucherDinhTT(j["khach"].str, j["sdt"].str, j["choDon"].b, j["don"].str, j["ngay"].str, j["gio"].str, j["ai"].str)
    }
}

/** Đơn khách tạo hôm nay, còn sống. */
/** giaTri (voucher điện tử): tiền hàng trước giảm của đơn, chọn đơn xong thì gửi số này. */
data class VoucherDon(val id: String, val so: String, val gio: String?, val trangThai: String?, val giaTri: Long? = null) {
    val nhan: String get() = listOf("Đơn $so", gio, trangThai).filter { !it.isNullOrEmpty() }.joinToString(" · ")
    companion object {
        fun from(j: J): VoucherDon? = j["id"].str?.takeIf { it.isNotEmpty() }?.let { VoucherDon(it, j["so"].str ?: it, j["gio"].str, j["trangThai"].str, j["giaTri"].dn?.toLong()) }
    }
}

data class VoucherKhach(val ref: String, val ten: String, val sdt: String?, val tenPos: String?, val don: List<VoucherDon>, val pos: String? = null) {
    val phu: String get() = listOf(sdt, tenPos, if (don.isEmpty()) null else "${don.size} đơn hôm nay").filter { !it.isNullOrEmpty() }.joinToString(" · ")
    companion object {
        fun from(j: J): VoucherKhach? = j["ref"].str?.takeIf { it.isNotEmpty() }?.let {
            VoucherKhach(it, j["ten"].str ?: "Khách", j["sdt"].str, j["tenPos"].str, j["don"].list.mapNotNull(VoucherDon::from), j["pos"].str)
        }
    }
}

/** Gõ đủ số mà không ra khách: đính bằng số điện thoại + cửa hàng. */
data class VoucherSoMoi(val sdt: String, val pos: List<VoucherCuaHang>)

data class VoucherTimKhach(val khach: List<VoucherKhach>, val soMoi: VoucherSoMoi?, val goiY: String?) {
    companion object {
        fun from(j: J): VoucherTimKhach {
            val s = j["soMoi"]
            val soMoi = if (!s.isObject) null else VoucherSoMoi(s["sdt"].str ?: "", s["pos"].list.mapNotNull { c -> c["pos"].str?.let { VoucherCuaHang(it, c["ten"].str ?: it, c["khach"].str) } })
                .takeIf { it.sdt.isNotEmpty() && it.pos.isNotEmpty() }
            return VoucherTimKhach(j["khach"].list.mapNotNull(VoucherKhach::from), soMoi, j["goiY"].str)
        }
    }
}

/** Trả lời của đính và gỡ đính. */
data class VoucherDinhKQ(
    val ok: Boolean, val mau: String?, val tieuDe: String, val dong: List<String>, val to: String? = null, val canSua: String? = null,
    val chonDon: List<VoucherDon>? = null, val goDuoc: Boolean = false, val goNhac: String? = null, val dinh: VoucherDinhTT? = null,
    /** Voucher điện tử bị từ chối vì còn cảnh báo (chưa gửi vanDung): có dienTu để hiện nút "Vẫn dùng". */
    val dienTu: VdtKiem? = null,
) {
    companion object {
        fun from(j: J) = VoucherDinhKQ(j["ok"].b, j["mau"].str, j["tieuDe"].str ?: "", j["dong"].list.mapNotNull { it.str }, j["to"].str, j["canSua"].str,
            j["chonDon"].takeIf { it.isArray }?.list?.mapNotNull(VoucherDon::from), j["goDuoc"].b, j["goNhac"].str, VoucherDinhTT.from(j["dinh"]), VdtKiem.from(j["dienTu"]))
        fun loi(e: Throwable) = VoucherDinhKQ(false, "xau", if (VoucherLoi.thuLai(e)) VoucherLoi.TIEU_DE_MANG else "Chưa đính được", listOf(VoucherLoi.cau(e)))
    }
}

/** Lựa chọn trong khối đính: khách có sẵn, hoặc số mới + cửa hàng. */
sealed interface VoucherChon {
    val ten: String
    data class Khach(val k: VoucherKhach) : VoucherChon {
        override val ten get() = listOf(k.ten, k.sdt, k.tenPos).filter { !it.isNullOrEmpty() }.joinToString(" · ")
    }
    data class Moi(val sdt: String, val pos: VoucherCuaHang) : VoucherChon { override val ten get() = "Số $sdt · ${pos.ten}" }
}

/** Sau khi gửi đính: thẻ cha nhận câu trả lời (ok, hoặc phải lấy mã khác), hay khối đính tự xử lý (bỏ khách / chọn đơn). */
object VoucherDinhLuong {
    fun xong(r: VoucherDinhKQ) = r.ok || r.canSua == "ma"
    /** Máy chủ bảo chọn khách khác thì bỏ lựa chọn. */
    fun boChon(r: VoucherDinhKQ) = !r.ok && r.canSua == "khach"
    /** Máy chủ gửi danh sách đơn để chọn. */
    fun donMoi(r: VoucherDinhKQ, cu: List<VoucherDon>): List<VoucherDon> = if (!r.ok && r.canSua == "don") r.chonDon ?: cu else cu
    /** "Đang đính": câu trả lời đính mới nhất, hoặc của lượt kiểm khi chưa đính. Đính lỗi thì không hiện. */
    fun dangDinh(kiem: VoucherDinhTT?, kq: VoucherDinhKQ?): VoucherDinhTT? = if (kq == null) kiem else if (kq.ok) kq.dinh else null
    /** Lượt kiểm lại sau đính chỉ thay thẻ khi cùng mã (người dùng chưa chuyển sang tờ khác). */
    fun thayDau(cu: VoucherKiem?, moi: VoucherKiem): Boolean = cu != null && !cu.ma.isNullOrEmpty() && cu.ma == moi.ma
}

data class VoucherSuKien(val id: String, val ngay: String?, val gio: String?, val viec: String?, val nhan: String, val ai: String?,
                         val khach: String?, val sdt: String?, val don: String?, val chiTiet: String?, val mau: String?) {
    val luc: String get() = listOfNotNull(gio, ngay?.let(VoucherHan::hien)).joinToString(" ")
    val phu: List<String> get() {
        val kh = listOf(khach, sdt).filter { !it.isNullOrEmpty() }.joinToString(" · ")
        return listOf(ai?.let { if (it == "Web") "Web tự làm" else it }, if (kh.isEmpty()) null else "Khách: $kh", don?.let { "Đơn: $it" }, chiTiet).filter { !it.isNullOrEmpty() }.map { it!! }
    }
    companion object {
        fun from(j: J, i: Int): VoucherSuKien? {
            if (!j.isObject) return null
            val id = (j["id"].v as? Number)?.toLong()?.toString() ?: j["id"].str ?: j["luc"].str ?: "e$i"
            val viec = j["viec"].str
            // Việc lạ vẫn hiện nhãn máy chủ gửi.
            return VoucherSuKien(id, j["ngay"].str, j["gio"].str, viec, j["nhan"].str ?: viec ?: "Việc khác", j["ai"].str, j["khach"].str, j["sdt"].str, j["don"].str, j["chiTiet"].str, j["mau"].str)
        }
    }
}

data class VoucherLichSu(val ma: String?, val qua: String?, val dong: List<VoucherSuKien>) {
    companion object {
        fun from(j: J) = VoucherLichSu(j["ma"].str, j["qua"].str, j["dong"].list.mapIndexedNotNull { i, e -> VoucherSuKien.from(e, i) })
    }
}

object VoucherTim {
    /** Từ 3 chữ số điện thoại, hoặc từ 2 chữ của tên. */
    fun du(q: String): Boolean {
        val s = q.trim()
        if (s.isNotEmpty() && s.all { it.isDigit() || it in " .+-" }) return s.count { it.isDigit() } >= 3
        return s.count { it.isLetter() } >= 2
    }
    /** Gõ dừng 400 ms rồi mới hỏi máy chủ. */
    const val CHO_MS = 400L
    const val DAI_TOI_DA = 40
}

object VoucherDinhPaths {
    const val KHACH = "/api/voucher/khach"
    const val DINH = "/api/voucher/dinh"
    const val LICH_SU = "/api/voucher/lich-su"
    fun tim(q: String): Map<String, Any?> = mapOf("q" to q)
    /** don: id đơn hôm nay để gắn luôn; null = để chờ đơn (gửi null, máy chủ không hỏi lại). */
    fun dinh(ma: String, chon: VoucherChon, don: String?): Map<String, Any?> = buildMap {
        put("ma", ma); put("don", don)
        when (chon) { is VoucherChon.Khach -> put("ref", chon.k.ref); is VoucherChon.Moi -> { put("sdt", chon.sdt); put("pos", chon.pos.pos) } }
    }
    fun goDinh(to: String): Map<String, Any?> = mapOf("to" to to, "huy" to true)
    fun lichSu(to: String): Map<String, Any?> = mapOf("to" to to)
}

// ---------- Hạn dùng theo loại quà ----------

data class VoucherBo(val id: Int, val ten: String, val han: String, val conNgay: Int) {
    companion object {
        fun from(j: J): VoucherBo? {
            val id = (j["id"].v as? Number)?.toInt() ?: j["id"].str?.toIntOrNull() ?: return null
            val han = j["han"].str ?: return null
            if (!VoucherHan.ngayHopLe(han)) return null
            return VoucherBo(id, j["ten"].str ?: "Loại quà $id", han, j["conNgay"].dn?.toInt() ?: 0)
        }
    }
}

data class VoucherBoDs(val bat: Boolean, val homNay: String?, val sua: Boolean, val bo: List<VoucherBo>) {
    /** Có hiện thẻ không: máy chủ bật và có ít nhất một loại quà. */
    val hien get() = bat && bo.isNotEmpty()
    companion object {
        // Một loại quà sai kiểu thì bỏ loại đó, không vỡ cả thẻ.
        fun from(j: J) = VoucherBoDs(j["bat"].b, j["homNay"].str, j["sua"].b, j["bo"].list.mapNotNull(VoucherBo::from))
    }
}

object VoucherHan {
    fun tuChu(s: String): LocalDate? = if (s.length == 10 && Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(s)) runCatching { LocalDate.parse(s) }.getOrNull() else null
    fun ngayHopLe(s: String) = tuChu(s) != null
    /** "2027-03-31" → "31/03/2027". */
    fun hien(s: String): String { val p = s.split("-"); return if (p.size == 3) "${p[2]}/${p[1]}/${p[0]}" else s }
    fun conLai(n: Int) = when { n < 0 -> "đã hết hạn"; n == 0 -> "hôm nay là ngày cuối"; else -> "còn ${Fmt.int(n.toDouble())} ngày" }
    fun dong(b: VoucherBo) = "Đến hết ${hien(b.han)} · ${conLai(b.conNgay)}"
    /** Mọi loại quà cùng hạn: một dòng chung. */
    fun cungHan(ds: List<VoucherBo>) = ds.map { it.han }.toSet().size <= 1
    fun than(han: String, bo: Int?): Map<String, Any?> = buildMap { put("action", "doi_han"); put("han", han); if (bo != null) put("bo", bo) }
    enum class CanhBao(val cau: String) {
        DaQua("Ngày này đã qua: tờ chưa đổi quà thành hết hạn ngay."),
        SomHon("Sớm hơn hạn đang dùng: tờ khách đang giữ ghi hạn muộn hơn sẽ bị báo hết hạn."),
    }
    /** Cảnh báo ngay trong phiếu, không chặn lưu. */
    fun canhBao(moi: String, homNay: String, dangDung: List<String>): List<CanhBao> = buildList {
        if (moi < homNay) add(CanhBao.DaQua)
        if (dangDung.any { moi < it }) add(CanhBao.SomHon)
    }
    /** Ngày mặc định của phiếu đổi hạn: hạn muộn nhất đang dùng. */
    fun macDinh(ds: VoucherBoDs, homNay: String): String = ds.bo.maxOfOrNull { it.han } ?: homNay
    /** Ngày đang dùng của phạm vi chọn (null = cả các loại quà). */
    fun dangDung(ds: VoucherBoDs, chon: Int?): List<String> = if (chon == null) ds.bo.map { it.han } else ds.bo.filter { it.id == chon }.map { it.han }
    /** Số ngày còn lại từ homNay tới han (số ảo dùng). */
    fun soNgay(homNay: String, han: String): Int {
        val a = tuChu(homNay) ?: return 0; val b = tuChu(han) ?: return 0
        return ChronoUnit.DAYS.between(a, b).toInt()
    }
}
