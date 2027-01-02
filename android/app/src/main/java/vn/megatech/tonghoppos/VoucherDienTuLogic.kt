package vn.megatech.tonghoppos

// Voucher điện tử gửi khách qua Zalo (plan 2027-01-02-voucher-dien-tu, anh Vũ duyệt 02/01/2027).
// CSKH chọn khách, bấm Tạo: máy chủ sinh mã ngẫu nhiên và gắn luôn cho khách đó. Khách mua thì kiểm mã kèm khách đang mua:
// đúng khách xanh; sai khách đỏ "Thông tin khách hàng không đúng" mà vẫn có nút "Vẫn dùng" (anh 02/01: không chặn, có lịch sử).
// Hợp đồng: GET/POST /api/voucher/dien-tu, GET /api/voucher/dien-tu/anh?to=&mat=, POST /api/voucher/dien-tu/huy,
// POST /api/voucher/kiem, /dinh, /lich-su (thêm trường). Mức giảm, tên chương trình lấy từ máy chủ, không viết cứng.
// App chỉ hiện tieuDe + dong máy chủ gửi. Tệp thuần (không android.*): bài kiểm JVM chạy được.

/** Một mức giảm theo giá trị đơn. den null = không có trần. */
data class VdtMuc(val tu: Double, val tuHon: Boolean, val den: Double?, val denHet: Boolean, val giam: Double) {
    /** "Từ 1,2tr đến dưới 1,8tr: giảm 50.000đ" (chữ số lấy từ máy chủ). */
    val chu: String get() {
        val a = (if (tuHon) "Trên " else "Từ ") + VdtChu.tien(tu)
        val b = den?.let { (if (denHet) " đến hết " else " đến dưới ") + VdtChu.tien(it) } ?: ""
        return "$a$b: giảm ${VdtChu.tien(giam)}"
    }
    companion object {
        fun from(j: J): VdtMuc? {
            if (!j.isObject) return null
            val tu = j["tu"].dn ?: return null
            val giam = j["giam"].dn ?: return null
            return VdtMuc(tu, j["tuHon"].b, j["den"].dn, j["denHet"].b, giam)
        }
    }
}

/** Loại voucher (chương trình) chủ hệ thống đặt trên web. */
data class VdtLoai(val id: Int, val ten: String, val dau: String?, val tu: String?, val han: String?, val qua: String?, val coForm: Boolean, val tt: String?, val muc: List<VdtMuc>) {
    /** Tạo được: chương trình chưa hết và đã có form ảnh. Loại "chua_toi" vẫn tạo và gửi trước được. */
    val taoDuoc get() = tt != "het" && coForm
    /** "01/02/2027 – 28/02/2027". */
    val ngay: String get() = listOfNotNull(tu?.let(VoucherHan::hien), han?.let(VoucherHan::hien)).joinToString(" – ")
    companion object {
        fun from(j: J): VdtLoai? {
            if (!j.isObject) return null
            val id = (j["id"].v as? Number)?.toInt() ?: j["id"].str?.toIntOrNull() ?: return null
            return VdtLoai(id, j["ten"].str ?: "Loại $id", j["dau"].str, j["tu"].str, j["han"].str, j["qua"].str?.takeIf { it.isNotBlank() }, j["coForm"].b, j["tt"].str,
                j["muc"].list.mapNotNull(VdtMuc::from))
        }
    }
}

data class VdtTong(val tao: Int, val chuaDung: Int, val daDung: Int, val saiKhach: Int, val quaHan: Int, val huy: Int) {
    companion object {
        fun from(j: J): VdtTong? = if (!j.isObject) null else
            VdtTong(j["tao"].i, j["chuaDung"].i, j["daDung"].i, j["saiKhach"].i, j["quaHan"].i, j["huy"].i)
    }
}

/** Một voucher điện tử (một dòng `ds`). to = khoá, không phải mã. */
data class VdtVoucher(
    val to: String, val bo: Int?, val loai: String?, val ma: String?, val tt: String?, val tu: String?, val han: String?,
    val khach: String?, val sdt: String?, val tenPos: String?, val ai: String?, val ngay: String?, val gio: String?,
    val saiKhach: Boolean, val don: String?, val choDon: Boolean, val huyDuoc: Boolean, val goDuoc: Boolean, val coAnh: Boolean,
) {
    val ttChu: String get() = VdtChu.tt(tt)
    val ttMau: String get() = VdtChu.ttMau(tt)
    /** Dòng phụ trong danh sách: khách · cửa hàng · người tạo, lúc. Phần bị che (null) thì bỏ. */
    val phu: String get() = listOf(listOf(khach, sdt).filter { !it.isNullOrEmpty() }.joinToString(" "), tenPos,
        listOfNotNull(ai, listOfNotNull(gio, ngay?.let(VoucherHan::hien)).joinToString(" ").ifEmpty { null }).joinToString(", ").ifEmpty { null })
        .filter { !it.isNullOrEmpty() }.joinToString(" · ")
    /** Đã dùng thì không mời gửi lại ảnh. */
    val guiDuoc get() = coAnh && tt != "da_dung" && tt != "huy"
    companion object {
        fun from(j: J): VdtVoucher? {
            if (!j.isObject) return null
            val to = j["to"].str?.takeIf { it.isNotEmpty() } ?: return null
            return VdtVoucher(to, (j["bo"].v as? Number)?.toInt(), j["loai"].str, j["ma"].str, j["tt"].str, j["tu"].str, j["han"].str,
                j["khach"].str, j["sdt"].str, j["tenPos"].str, j["ai"].str, j["ngay"].str, j["gio"].str,
                j["saiKhach"].b, j["don"].str ?: j["don"].sn, j["choDon"].b, j["huyDuoc"].b, j["goDuoc"].b, j["coAnh"].b)
        }
    }
}

/** GET /api/voucher/dien-tu. Máy chủ đã lọc theo quyền; app không lọc thêm theo người. */
data class VdtDs(val bat: Boolean, val homNay: String?, val tao: Boolean, val sua: Boolean, val loai: List<VdtLoai>, val tong: VdtTong?, val ds: List<VdtVoucher>) {
    /** Loại hiện trong phiếu Tạo. */
    val loaiTao get() = loai.filter { it.taoDuoc }
    /** Hiện nút "Tạo voucher": máy chủ cho tạo (tao:false = tạm ngừng tạo mới) và có loại tạo được. */
    val coNutTao get() = tao && loaiTao.isNotEmpty()
    companion object {
        fun from(j: J) = VdtDs(j["bat"].bn ?: true, j["homNay"].str, j["tao"].b, j["sua"].b, j["loai"].list.mapNotNull(VdtLoai::from),
            VdtTong.from(j["tong"]), j["ds"].list.mapNotNull(VdtVoucher::from))
    }
}

/** Trả lời của Tạo. ok:true, moi:false = khách đã có voucher loại này (voucher cũ, mở để gửi lại). */
data class VdtTaoKQ(val ok: Boolean, val moi: Boolean, val mau: String?, val tieuDe: String, val dong: List<String>, val voucher: VdtVoucher?) {
    /** Có ảnh để gửi: tạo được (mới hoặc cũ) và voucher chưa dùng. */
    val moAnh get() = ok && voucher != null && voucher.guiDuoc
    companion object {
        fun from(j: J) = VdtTaoKQ(j["ok"].b, j["moi"].b, j["mau"].str, j["tieuDe"].str ?: "", j["dong"].list.mapNotNull { it.str }, VdtVoucher.from(j["voucher"]))
        fun loi(e: Throwable) = VdtTaoKQ(false, false, "xau", if (VoucherLoi.thuLai(e)) VoucherLoi.TIEU_DE_MANG else "Chưa tạo được", listOf(VoucherLoi.cau(e)), null)
    }
}

/** Phần `dienTu` trong trả lời kiểm mã (và dùng khi bị từ chối). Không có = voucher giấy. */
data class VdtKiem(
    val khachDung: Boolean?, val canhBao: List<String>, val dungDuoc: Boolean, val loai: String?, val qua: String?, val tu: String?, val han: String?,
    val muc: List<VdtMuc>, val giam: Double?, val cauGiam: String?, val capCho: String?,
) {
    companion object {
        fun from(j: J): VdtKiem? {
            if (!j.isObject) return null
            // capCho: khách được cấp mã, chỉ có khi người xem được xem khách đó. Nhận chữ hoặc { khach|ten, sdt }.
            val c = j["capCho"]
            val capCho = c.str?.takeIf { it.isNotBlank() } ?: if (c.isObject) listOf(c["khach"].str ?: c["ten"].str, c["sdt"].str, c["tenPos"].str)
                .filter { !it.isNullOrEmpty() }.joinToString(" · ").ifEmpty { null } else null
            return VdtKiem(j["khachDung"].bn, j["canhBao"].list.mapNotNull { it.str }, j["dungDuoc"].b, j["loai"].str, j["qua"].str?.takeIf { it.isNotBlank() },
                j["tu"].str, j["han"].str, j["muc"].list.mapNotNull(VdtMuc::from), j["giam"].dn, j["cauGiam"].str?.takeIf { it.isNotBlank() }, capCho)
        }
    }
}

/** Nút sau khi kiểm (api.md mục 4, xét theo thứ tự). */
enum class VdtNut { Giay, KhongDung, ChonKhach, Dung, VanDung }

object VdtLuong {
    fun nut(d: VdtKiem?): VdtNut = when {
        d == null -> VdtNut.Giay
        !d.dungDuoc -> VdtNut.KhongDung
        d.khachDung == null -> VdtNut.ChonKhach
        d.canhBao.isEmpty() -> VdtNut.Dung
        else -> VdtNut.VanDung
    }
    /** Đỏ sai khách: có cảnh báo sai_khach, hoặc máy chủ báo khachDung false. */
    fun saiKhach(d: VdtKiem?) = d != null && (d.khachDung == false || "sai_khach" in d.canhBao)
    /** Dùng bị từ chối vì còn cảnh báo (chưa gửi vanDung): hiện câu đỏ và nút "Vẫn dùng", gửi lại kèm vanDung. */
    fun phaiVanDung(r: VoucherDinhKQ) = !r.ok && r.dienTu != null && r.dienTu.dungDuoc && r.dienTu.canhBao.isNotEmpty()
    /** Nhãn nút dùng: "Dùng" / "Vẫn dùng", kèm đơn nếu chọn. */
    fun nhanDung(van: Boolean, don: VoucherDon?) = (if (van) "Vẫn dùng" else "Dùng") + (don?.let { " cho ${it.nhan}" } ?: "")
}

/** Lọc danh sách (tab lọc trên trang Voucher điện tử). */
enum class VdtLoc(val nhan: String) {
    TatCa("Tất cả"), ChuaDung("Chưa dùng"), DaDung("Đã dùng"), SaiKhach("Dùng sai khách"), QuaHan("Quá hạn"), Huy("Đã huỷ");
    fun hop(v: VdtVoucher): Boolean = when (this) {
        TatCa -> true
        ChuaDung -> v.tt == "chua_dung" || v.tt == "chua_toi"
        DaDung -> v.tt == "da_dung"
        SaiKhach -> v.saiKhach
        QuaHan -> v.tt == "qua_han"
        Huy -> v.tt == "huy"
    }
    /** Số trên viên lọc: lấy từ tong của máy chủ (chưa có thì đếm trong danh sách). */
    fun dem(ds: VdtDs): Int {
        val t = ds.tong
        return when {
            t == null -> ds.ds.count(::hop)
            this == TatCa -> t.tao
            this == ChuaDung -> t.chuaDung
            this == DaDung -> t.daDung
            this == SaiKhach -> t.saiKhach
            this == QuaHan -> t.quaHan
            else -> t.huy
        }
    }
    companion object {
        /** Tìm trong danh sách theo mã, tên khách, số che (không dấu). */
        fun tim(ds: List<VdtVoucher>, loc: VdtLoc, q: String): List<VdtVoucher> {
            val s = SearchFold.fold(q)
            return ds.filter { loc.hop(it) && (s.isEmpty() || listOfNotNull(it.ma, it.khach, it.sdt, it.loai).any { x -> SearchFold.fold(x).contains(s) }) }
        }
    }
}

object VdtChu {
    const val TAO = "Tạo voucher"
    const val TIEU_DE = "Voucher điện tử"
    const val HOI_HUY = "Huỷ xong khách không dùng mã này được nữa."
    const val CHUA_DU_MUC = "Chưa đủ mức giảm"
    fun tt(t: String?) = when (t) { "chua_toi" -> "Chưa tới ngày"; "chua_dung" -> "Chưa dùng"; "da_dung" -> "Đã dùng"; "qua_han" -> "Quá hạn"; "huy" -> "Đã huỷ"; else -> t ?: "—" }
    fun ttMau(t: String?) = when (t) { "chua_dung" -> "tot"; "chua_toi" -> "luu_y"; "da_dung" -> "thuong"; "qua_han", "huy" -> "xau"; else -> "thuong" }
    /** 50000 → "50.000đ". */
    fun tien(v: Double): String = Fmt.int(v) + "đ"
    /** Ô giá trị đơn: chỉ giữ chữ số; rỗng hoặc 0 = không gửi. */
    fun giaTri(s: String): Long? = s.filter { it in '0'..'9' }.take(12).toLongOrNull()?.takeIf { it > 0 }
    /** Hiện lại ô giá trị đơn có dấu chấm: "1300000" → "1.300.000". */
    fun giaTriHien(s: String): String = giaTri(s)?.let { Fmt.int(it.toDouble()) } ?: ""
    /** Ô giá lưu bản chỉ chữ số (bỏ số 0 đầu, tối đa 12); dấu chấm chỉ thêm lúc vẽ (VisualTransformation),
     *  nên gõ nhanh không lệch con trỏ hay mất số (2/1/2027). */
    fun chuSo(s: String): String = s.filter { it in '0'..'9' }.dropWhile { it == '0' }.take(12)
    /** Nhóm nghìn bằng dấu chấm, giữ đúng từng chữ số: "1300000" → "1.300.000". */
    fun nhomSo(so: String): String = buildString {
        so.forEachIndexed { i, ch -> if (i > 0 && (so.length - i) % 3 == 0) append('.'); append(ch) }
    }
    /** Vị trí con trỏ: chữ số thứ k trong bản thô → vị trí trong bản có dấu chấm. */
    fun viTriHien(so: String, k: Int): Int {
        val n = so.length; val kk = k.coerceIn(0, n)
        return kk + (1 until kk).count { (n - it) % 3 == 0 }
    }
    /** Ngược lại: vị trí trong bản có dấu chấm → số chữ số đứng trước nó. */
    fun viTriGoc(so: String, t: Int): Int { val h = nhomSo(so); return h.take(t.coerceIn(0, h.length)).count { it != '.' } }
    /** Câu mức giảm: lấy cauGiam máy chủ; có mức mà không có cauGiam thì "Chưa đủ mức giảm"; không có mức thì null. */
    fun cauGiam(d: VdtKiem?): String? = d?.cauGiam ?: if (d != null && d.giam == null && d.muc.isNotEmpty()) CHUA_DU_MUC else null
    /** Tên tệp ảnh chia sẻ (không chứa mã). */
    fun tepAnh(mat: String) = "voucher-$mat.png"
}

object VdtPaths {
    const val DS = "/api/voucher/dien-tu"
    const val HUY = "/api/voucher/dien-tu/huy"
    const val ANH = "/api/voucher/dien-tu/anh"
    val MAT = listOf("truoc", "sau")
    fun anh(to: String, mat: String) = "$ANH?to=${Q.value(to)}&mat=${Q.value(mat)}"
    /** bo bỏ được khi chỉ có một loại; ref lấy từ tìm khách. Chủ hệ thống có thể gửi sdt + pos. */
    fun tao(bo: Int?, chon: VoucherChon): Map<String, Any?> = buildMap { if (bo != null) put("bo", bo); khach(chon) }
    fun huy(to: String): Map<String, Any?> = mapOf("to" to to)
    /** Kiểm kèm khách đang mua và giá trị đơn (tiền hàng trước giảm; không có thì bỏ). */
    fun kiem(ma: String, chon: VoucherChon?, giaTri: Long?): Map<String, Any?> = buildMap {
        put("ma", ma); if (chon != null) khach(chon); if (giaTri != null) put("giaTri", giaTri)
    }
    /** Dùng: như đính, thêm vanDung khi bấm "Vẫn dùng" và giaTri nếu có. don null = chờ đơn. */
    fun dung(ma: String, chon: VoucherChon, don: String?, vanDung: Boolean, giaTri: Long?): Map<String, Any?> = buildMap {
        putAll(VoucherDinhPaths.dinh(ma, chon, don))
        if (vanDung) put("vanDung", true)
        if (giaTri != null) put("giaTri", giaTri)
    }
    private fun MutableMap<String, Any?>.khach(chon: VoucherChon) {
        when (chon) { is VoucherChon.Khach -> put("ref", chon.k.ref); is VoucherChon.Moi -> { put("sdt", chon.sdt); put("pos", chon.pos.pos) } }
    }
}

/** Nhận ra máy chủ mới: GET /api/voucher/dien-tu trả 200 JSON. 404 hay không phải JSON thì ẩn hết phần điện tử. */
object VdtMayChu {
    /** Lỗi khi hỏi danh sách: true = ẩn hẳn (máy chủ cũ, hoặc không được xem trang). Lỗi mạng, 5xx thì không ẩn hẳn, cho tải lại. */
    fun an(e: Throwable): Boolean = e is ApiError && (e.code == 404 || e.code == 405 || e.code == 403 || e.code in 300..399)
    /** Trả lời 200 nhưng không phải đối tượng JSON (trang HTML của máy chủ cũ). */
    fun hopLe(j: J) = j.isObject
    /** Khách của hồ sơ tìm lại bằng số điện thoại: chọn đúng một khách cùng cửa hàng, không đoán khi có nhiều. */
    fun khachHoSo(kq: VoucherTimKhach, pos: String?): VoucherKhach? {
        val cung = if (pos.isNullOrEmpty()) kq.khach else kq.khach.filter { it.pos == pos }
        return cung.singleOrNull() ?: kq.khach.singleOrNull()
    }
}
