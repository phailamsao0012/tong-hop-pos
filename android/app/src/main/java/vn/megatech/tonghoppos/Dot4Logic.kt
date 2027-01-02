package vn.megatech.tonghoppos

import java.text.Normalizer

// Đợt 4 (chép từ iPhone): Kiểm mã voucher (Voucher.swift), Nhân sự (HR.swift, HRViews.swift), Tìm mọi thứ (GlobalSearch.swift),
// Trang cá nhân (ProfileView.swift), mục Khác (Tabs.swift MoreHome). Tệp thuần (không android.*): bài kiểm JVM chạy được.

// ---------- Voucher ----------

/** Màu thẻ kết quả theo `mau` của máy chủ. Giá trị lạ coi như "thuong" (xám). App chỉ hiện tieuDe + dong, không tự suy luận. */
enum class VoucherMau { Tot, LuuY, Xau, Thuong;
    companion object { fun of(s: String?) = when (s) { "tot" -> Tot; "luu_y" -> LuuY; "xau" -> Xau; else -> Thuong } }
}

data class VoucherKiem(
    val mau: String?, val tieuDe: String, val dong: List<String>, val ma: String? = null, val ghiChu: String? = null, val phatDuoc: Boolean = false,
    val ketQua: String? = null, val to: String? = null, val dinhDuoc: Boolean = false, val goDuoc: Boolean = false, val goNhac: String? = null,
    /** Mã đang đính cho ai (Bản 30). */
    val dinh: VoucherDinhTT? = null,
    /** Voucher điện tử (02/01/2027): có thì theo VdtLuong.nut, không có là voucher giấy như cũ. */
    val dienTu: VdtKiem? = null,
) {
    /** Nút "Đính cho khách": máy chủ cho đính và có mã (voucher điện tử dùng nút Dùng riêng). */
    val choDinh get() = dinhDuoc && !ma.isNullOrEmpty() && dienTu == null
    val kieu get() = VoucherMau.of(mau)
    /** Nút "Chép ghi chú đơn" chỉ khi máy chủ gửi ghi chú và tờ không ở bước phát. */
    val coGhiChu get() = !phatDuoc && !ghiChu.isNullOrBlank()
    /** Ô "Số đơn của gói hàng" + nút "Phát tờ này" chỉ khi máy chủ cho phát và có mã. */
    val choPhat get() = phatDuoc && !ma.isNullOrEmpty()
    companion object {
        fun from(j: J) = VoucherKiem(j["mau"].str, j["tieuDe"].str ?: "", j["dong"].list.mapNotNull { it.str }, j["ma"].str, j["ghiChu"].str, j["phatDuoc"].b,
            j["ketQua"].str, j["to"].str, j["dinhDuoc"].b, j["goDuoc"].b, j["goNhac"].str, VoucherDinhTT.from(j["dinh"]), VdtKiem.from(j["dienTu"]))
    }
}

data class VoucherCuaHang(val pos: String, val ten: String, val khach: String?)

data class VoucherPhat(val ok: Boolean, val mau: String?, val tieuDe: String, val dong: List<String>, val chonPos: List<VoucherCuaHang>? = null, val to: String? = null, val canSua: String? = null) {
    /** Phải lấy tờ khác: ẩn ô số đơn. */
    val layToKhac get() = !ok && canSua == "ma"
    /** Số đơn sai: bôi đen ô số đơn để gõ lại. */
    val suaDon get() = !ok && canSua == "don"
    /** Phát xong và có khoá tờ: hiện nút gỡ. */
    val goDuoc get() = ok && !to.isNullOrEmpty()
    /** Phải chọn một cửa hàng rồi gửi lại (một cửa hàng cũng hỏi, không tự chọn). */
    val phaiChonPos get() = !chonPos.isNullOrEmpty()
    companion object {
        fun from(j: J) = VoucherPhat(j["ok"].b, j["mau"].str, j["tieuDe"].str ?: "", j["dong"].list.mapNotNull { it.str },
            j["chonPos"].takeIf { it.isArray }?.list?.mapNotNull { c -> c["pos"].str?.let { VoucherCuaHang(it, c["ten"].str ?: it, c["khach"].str) } },
            j["to"].str, j["canSua"].str)
    }
}

object VoucherMa {
    const val DAI_MA = 6
    private val dau = Regex("^[A-Z0-9]{2}-[A-Z0-9]{2}-")
    /** Voucher điện tử (02/01/2027): đầu mã dài bao nhiêu cũng được (đợt đầu 4 ký tự), có thể nhiều đoạn, rồi đúng 6 ký tự ngẫu nhiên. Phải có ít nhất một chữ cái để không nhận nhầm SĐT. */
    private val dauDienTu = Regex("^[A-Z0-9]{1,12}(?:-[A-Z0-9]{1,12})*-([A-Z0-9]{6})$")
    private fun ascii(c: Char) = c in 'A'..'Z' || c in 'a'..'z' || c in '0'..'9'
    /** QR của tờ là "XX-YY-" rồi đúng 6 ký tự, hoặc chỉ 6 ký tự; 6 ký tự gồm cả chữ lẫn số. Mã vận đơn, SĐT, link là QR khác. */
    fun laQrVoucher(chu: String): Boolean {
        val s = chu.trim().uppercase()
        if (dau.find(s) == null && dauDienTu.matches(s) && s.any { it in 'A'..'Z' }) return true
        val ma = dau.find(s)?.let { s.substring(it.range.last + 1) } ?: s
        return ma.length == DAI_MA && ma.all(::ascii) && ma.any { it.isDigit() } && ma.any { it.isLetter() }
    }
    /** Chữ đọc từ QR: là voucher thì gửi nguyên văn (bỏ khoảng trắng đầu cuối), không thì null (không gọi máy chủ). */
    fun tuQR(s: String): String? = if (laQrVoucher(s)) s.trim() else null
    /** 2 = đủ (6 ký tự cuối, hoặc đủ số điện thoại); 1 = chữ có dấu từ 3 ký tự (để máy chủ nhắc tắt bộ gõ); 0 = chưa đủ. */
    fun mucGo(q: String): Int {
        val s = Normalizer.normalize(q, Normalizer.Form.NFC).trim()
        if (s.isNotEmpty() && s.all { it.isDigit() || it in " .+-" }) return if (s.count { it.isDigit() } >= 9) 2 else 0
        fun gon(x: String) = x.filter { it.isLetterOrDigit() }.uppercase()
        val hoa = s.uppercase()
        val ma = dau.find(hoa)?.let { gon(hoa.substring(it.range.last + 1)) } ?: gon(s.split("-").last())
        if (ma.length >= DAI_MA) return 2
        return if (ma.length >= 3 && ma.any { !ascii(it) }) 1 else 0
    }
    fun duGo(q: String) = mucGo(q) > 0
    /** Số đơn của gói hàng: chỉ giữ chữ số, tối đa 20. */
    fun locDon(s: String) = s.filter { it in '0'..'9' }.take(20)
    fun kiemDuoc(q: String, dangHoi: Boolean, dangGhi: Boolean) = duGo(q.trim()) && !dangHoi && !dangGhi
    /** Mở máy quét được khi không đang kiểm hay đang ghi (iPhone VoucherDieuKhien.quetLaiDuoc). */
    fun quetDuoc(dangHoi: Boolean, dangGhi: Boolean) = !dangHoi && !dangGhi
    /** Đính hay phát xong tờ này: nút chính là quét luôn tờ tiếp (như iPhone bật lại camera). */
    fun quetTiepLaChinh(phatOk: Boolean, dinhOk: Boolean) = phatOk || dinhOk
}

/** Lỗi gọi máy chủ thành câu trả lời trong thẻ (như VoucherLoi của iPhone). */
object VoucherLoi {
    const val TIEU_DE_MANG = "Chưa nhận được trả lời"
    const val CAU_MANG = "Mạng chập chờn. Bấm lại sau vài giây."
    fun thuLai(e: Throwable) = if (e is ApiError) e.code >= 500 || e.code == 0 else e is java.io.IOException
    fun cau(e: Throwable) = when { thuLai(e) -> CAU_MANG; e is ApiError && !e.message.isNullOrEmpty() -> e.message!!; else -> "Không gửi được, thử lại." }
    fun kiem(e: Throwable) = VoucherKiem("xau", if (thuLai(e)) TIEU_DE_MANG else "Chưa kiểm được mã", listOf(cau(e)))
    fun phat(e: Throwable) = VoucherPhat(false, "xau", if (thuLai(e)) TIEU_DE_MANG else "Chưa gửi được", listOf(cau(e)))
}

/** Khoá lượt: câu trả lời về muộn của lượt cũ bị bỏ, không hiện đè lên tờ sau. */
class VoucherLuot { var so = 0; private set; fun moi(): Int { so++; return so }; fun conLa(lan: Int) = lan == so }

object VoucherPaths {
    const val BO = "/api/voucher/bo"
    const val KIEM = "/api/voucher/kiem"
    const val PHAT = "/api/voucher/phat"
    /** Máy chủ cũ chưa có POST kiểm: GET cũ (mã trên địa chỉ). */
    fun kiemCu(q: String) = "$KIEM?q=${Q.value(q)}"
    fun phatBody(ma: String, don: String, pos: String?): Map<String, Any?> = buildMap { put("ma", ma); put("don", don); if (pos != null) put("pos", pos) }
    fun goBody(to: String): Map<String, Any?> = mapOf("to" to to, "huy" to true)
}

// ---------- Tìm chữ không dấu ----------

object SearchFold {
    /** "Nguyễn Đức" → "nguyen duc": so khớp không dấu. */
    fun fold(s: String): String = Normalizer.normalize(s.replace('đ', 'd').replace('Đ', 'D'), Normalizer.Form.NFD)
        .replace(Regex("\\p{Mn}+"), "").lowercase().trim()
}

// ---------- Tìm mọi thứ (/api/app/khach-tim) ----------

data class CustomerHit(val ref: String, val posId: String, val posName: String, val name: String, val maskedPhone: String, val assignedName: String?,
    val orderCount: Double, val totalNet: Double, val lastOrderId: String?, val lastOrderAt: String?, val fallbackPhone: String?) {
    companion object {
        fun from(j: J) = CustomerHit(j["ref"].s, j["posId"].s, j["posName"].sn ?: Pos.name(j["posId"].s), j["name"].sn ?: "Khách", j["maskedPhone"].s,
            j["assignedName"].str, j["orderCount"].d, j["totalNet"].d, j["lastOrderId"].sn, j["lastOrderAt"].str, j["fallbackPhone"].str)
    }
}
data class OrderHit(val id: String, val orderId: String, val posId: String, val posName: String, val statusCode: Int?, val statusName: String, val net: Double,
    val customerName: String?, val maskedPhone: String, val carrierName: String?, val trackingCode: String?) {
    companion object {
        fun from(j: J) = OrderHit(j["id"].s, j["orderId"].s, j["posId"].s, j["posName"].sn ?: Pos.name(j["posId"].s), j["statusCode"].dn?.toInt(), j["statusName"].s,
            j["net"].d, j["customerName"].str, j["maskedPhone"].s, j["carrierName"].str, j["trackingCode"].sn)
    }
}
data class SearchResult(val customers: List<CustomerHit>, val orders: List<OrderHit>) {
    companion object { fun from(j: J) = SearchResult(j["customers"].list.map(CustomerHit::from), j["orders"].list.map(OrderHit::from)) }
}
object GlobalSearchLogic {
    /** Gõ ít nhất 2 chữ mới hỏi máy chủ. */
    fun canSearch(q: String) = q.trim().length >= 2
    fun path(q: String, pos: String): String = "/api/app/khach-tim?q=${Q.value(q.trim())}" + if (pos.isNotEmpty()) "&posIds=${Q.value(pos)}" else ""
}

// ---------- Trang cá nhân (/api/app/ca-nhan) ----------

data class PendingContact(val phone: String?, val email: String?, val requestedAt: String, val status: String)
data class MyProfile(val userId: String, val immutableName: String, val displayName: String, val employeeCode: String?, val role: String, val roleLabel: String,
    val department: String, val teamName: String?, val mentorName: String?, val leaderName: String?, val posNames: List<String>, val email: String, val phone: String?,
    val pending: PendingContact?) {
    companion object {
        fun from(j: J): MyProfile? {
            if (!j.isObject || j["userId"].str == null) return null
            val p = j["pendingRequest"]
            return MyProfile(j["userId"].s, j["immutableName"].sn ?: j["displayName"].s, j["displayName"].s, j["employeeCode"].str, j["role"].s, j["roleLabel"].sn ?: j["role"].s,
                j["department"].sn ?: "Hệ thống", j["teamName"].str, j["mentorName"].str, j["leaderName"].str, j["posNames"].list.mapNotNull { it.str }, j["email"].s, j["phone"].str,
                if (p.isObject) PendingContact(p["phone"].str, p["email"].str, p["requestedAt"].s, p["status"].s) else null)
        }
        /** Máy chủ cũ chưa có /api/app/ca-nhan: dựng từ /api/auth/me như iPhone. */
        fun fromMe(m: MeInfo): MyProfile {
            val names = mapOf("owner" to "Chủ hệ thống", "director" to "Giám đốc", "leader" to "Trưởng nhóm", "mentor" to "Mentor", "staff" to "Nhân viên", "viewer" to "Nhân viên")
            return MyProfile(m.userId, m.displayName, m.displayName, null, m.role, m.title ?: names[m.role] ?: m.role, m.team ?: "Hệ thống", m.team, null, null, emptyList(), m.email, null, null)
        }
    }
}
object Mask {
    /** "0901234567" → "090•••567"; đã che sẵn thì giữ. */
    fun phone(p: String?): String {
        val s = p ?: return "—"
        if ('•' in s || '*' in s) return s
        val d = s.filter { it.isDigit() }
        return if (d.length < 7) s else d.take(3) + "•••" + d.takeLast(3)
    }
    /** "ten@megatech.test" → "t•••@megatech.test". */
    fun email(e: String?): String {
        val s = e ?: return "—"
        val at = s.indexOf('@'); if (at <= 0 || '•' in s) return s
        return s.take(1) + "•••" + s.substring(at)
    }
}

// ---------- Nhân sự (web vệ tinh qua web tổng /api/sat/hr/*). Không có trường nhạy cảm: app chỉ hiện trường máy chủ gửi. ----------

object HrPaths {
    const val PEOPLE = "/api/sat/hr/people"
    const val MODULES = "/api/app/modules"
    fun person(id: String) = "/api/sat/hr/person?id=${Q.value(id)}"
}
data class HrOffice(val id: String, val name: String)
data class HrDept(val id: String, val name: String, val parentId: String?)
data class HrPerson(val id: String, val code: String?, val fullName: String?, val nickname: String?, val phone: String?, val officeId: String?, val status: String?,
    val statusLabel: String?, val leftOn: String?, val departmentId: String?, val roleLabel: String?, val concurrent: Int, val placed: Boolean?) {
    val name get() = HrText.displayName(fullName, code)
    /** Chưa xếp phòng: không có `placed` thì xét phòng của vai trò chính (thiếu, hoặc phòng đã ngừng dùng). */
    fun unplaced(live: Set<String>): Boolean = placed?.let { !it } ?: (departmentId == null || departmentId !in live)
    companion object {
        fun from(j: J) = HrPerson(j["id"].s, j["code"].str, j["full_name"].str, j["nickname"].str, j["phone"].str, j["office_id"].str, j["status"].str, j["status_label"].str,
            j["left_on"].str, j["department_id"].str, j["role_label"].str, j["concurrent"].i, j["placed"].bn)
    }
}
data class HrPeople(val offices: List<HrOffice>, val departments: List<HrDept>, val people: List<HrPerson>) {
    companion object {
        fun from(j: J) = HrPeople(j["offices"].list.map { HrOffice(it["id"].s, it["name"].s) }, j["departments"].list.map { HrDept(it["id"].s, it["name"].s, it["parent_id"].str) },
            j["people"].list.map(HrPerson::from))
    }
}
/** Bộ lọc danh sách: chi nhánh ("" tất cả, "__none" chưa rõ), trạng thái, phòng ("__none" chưa xếp phòng), ô tìm. */
data class HrFilter(val q: String = "", val office: String = "", val status: String = "working", val dept: String = "") {
    val dangLoc get() = q.isNotEmpty() || office.isNotEmpty() || status != "working" || dept.isNotEmpty()
}
object HrText {
    val STATUSES = listOf("working" to "Đang làm", "thu_viec" to "Thử việc", "chinh_thuc" to "Chính thức", "paused" to "Tạm nghỉ / thai sản", "da_nghi" to "Đã nghỉ", "all" to "Tất cả")
    fun displayName(name: String?, fallback: String? = null) = name?.takeIf { it.isNotBlank() } ?: fallback?.takeIf { it.isNotEmpty() } ?: "Chưa có tên"
    /** Khoá màu: green · orange · blue · purple · gray (giao diện đổi sang Tone). */
    fun tone(status: String?) = when (status) { "thu_viec" -> "orange"; "chinh_thuc" -> "green"; "tam_nghi" -> "blue"; "thai_san" -> "purple"; else -> "gray" }
    fun gender(g: String?) = when (g) { null, "" -> null; "nam" -> "Nam"; "nu" -> "Nữ"; "khac" -> "Khác"; else -> g }
    private val contracts = mapOf("thu_viec" to "Thử việc", "xac_dinh" to "Có thời hạn", "khong_xac_dinh" to "Không thời hạn", "cong_tac_vien" to "Cộng tác viên", "thuc_tap" to "Thực tập")
    val SOURCES = mapOf("pos" to "theo ngày tạo tài khoản POS", "pos_activity" to "theo ngày đầu có đơn trên POS", "manual" to "HR nhập", "form" to "theo file hồ sơ")
    fun contract(c: String?) = c?.let { contracts[it] ?: it }
    fun state(s: String?) = when (s) { "pending" -> "Chờ duyệt" to "orange"; "approved" -> "Đã duyệt" to "green"; "rejected" -> "Từ chối" to "red"; else -> (s ?: "—") to "gray" }
    fun kind(k: String?) = when (k) { "assignment.create" -> "Thêm chức vụ"; "assignment.update" -> "Đổi chức vụ"; "status.change" -> "Đổi trạng thái"; else -> "Thay đổi hồ sơ" }
    /** Số gọi được (chỉ chữ số và dấu +), không có thì null. */
    fun dial(phone: String?) = (phone ?: "").filter { it.isDigit() || it == '+' }.ifEmpty { null }
    /** Độ sâu từng phòng trong cây (đúng cả khi phòng con nằm trước phòng cha). */
    fun depths(rows: List<Pair<String, String?>>): Map<String, Int> {
        val known = rows.map { it.first }.toSet()
        val out = rows.associate { it.first to 0 }.toMutableMap()
        var changed = true; var steps = 0
        while (changed && steps < rows.size) {
            changed = false; steps++
            for ((id, parent) in rows) {
                val next = if (parent != null && parent in known && parent != id) minOf(rows.size, (out[parent] ?: 0) + 1) else 0
                if (out[id] != next) { out[id] = next; changed = true }
            }
        }
        return out
    }
    /** Dòng vai trò dưới tên: người đã nghỉ ghi ngày nghỉ; người đang làm chưa xếp phòng thì cảnh báo (second = true). */
    fun roleLine(p: HrPerson, live: Set<String>, day: (String) -> String): Pair<String, Boolean> {
        val role = p.roleLabel ?: ""
        if (p.status == "da_nghi") return (role.ifEmpty { p.leftOn?.let { "Đã nghỉ từ ${day(it)}" } ?: "Đã nghỉ việc" }) to false
        if (p.unplaced(live)) return (if (role.isEmpty()) "Chưa xếp phòng" else "$role · chưa xếp phòng") to true
        return role.ifEmpty { "Chưa ghi chức danh" } to false
    }
    /** Lọc theo chi nhánh, trạng thái, phòng (cả phòng con) và ô tìm (không dấu, mã, biệt danh, SĐT từ 3 số). */
    fun rows(d: HrPeople, f: HrFilter): List<HrPerson> {
        val known = d.offices.map { it.id }.toSet(); val live = d.departments.map { it.id }.toSet()
        val scope = mutableSetOf(f.dept)
        if (f.dept.isNotEmpty() && f.dept != "__none") {
            var added = true
            while (added) { added = false; for (x in d.departments) if (x.parentId != null && x.parentId in scope && scope.add(x.id)) added = true }
        }
        val t = SearchFold.fold(f.q)
        val digits = f.q.filter { it.isDigit() }
        return d.people.filter { p ->
            val s = p.status ?: ""
            val okStatus = when (f.status) { "working" -> s != "da_nghi"; "paused" -> s == "tam_nghi" || s == "thai_san"; "all" -> true; else -> s == f.status }
            if (!okStatus) return@filter false
            if (f.office == "__none") { if (p.officeId != null && p.officeId in known) return@filter false }
            else if (f.office.isNotEmpty() && p.officeId != f.office) return@filter false
            if (f.dept == "__none") { if (!p.unplaced(live)) return@filter false }
            else if (f.dept.isNotEmpty() && (p.departmentId == null || p.departmentId !in scope)) return@filter false
            if (t.isEmpty()) return@filter true
            if (SearchFold.fold(p.name).contains(t) || SearchFold.fold(p.code ?: "").contains(t) || SearchFold.fold(p.nickname ?: "").contains(t)) return@filter true
            digits.length >= 3 && (p.phone ?: "").filter { it.isDigit() }.contains(digits)
        }
    }
    /** Có người đang làm mà chi nhánh không rõ: hiện thêm chip "Chưa rõ chi nhánh". */
    fun hasNoOffice(d: HrPeople): Boolean { val known = d.offices.map { it.id }.toSet(); return d.people.any { it.status != "da_nghi" && (it.officeId == null || it.officeId !in known) } }
}

// ---------- Bản mới của app Android (/api/app/android, máy chủ bản thử 28/12) ----------

data class AppUpdate(val maBan: Int, val tenBan: String, val ngay: String?, val ghiChu: List<String>, val dungLuong: Long?, val sha256: String, val tai: String, val coMoi: Boolean, val batBuoc: Boolean) {
    companion object {
        /** `{ coBan: false }` hoặc đủ trường; thiếu sha256 / đường tải thì coi như chưa có bản (không phát tệp không kiểm được). */
        fun from(j: J): AppUpdate? {
            if (!j["coBan"].b) return null
            val sha = j["sha256"].str?.lowercase()?.takeIf { Regex("[0-9a-f]{64}").matches(it) } ?: return null
            val tai = j["tai"].str?.takeIf { it.startsWith("/api/") } ?: return null
            return AppUpdate(j["maBan"].i, j["tenBan"].sn ?: j["maBan"].s, j["ngay"].str, j["ghiChu"].list.mapNotNull { it.str }, j["dungLuong"].dn?.toLong(), sha, tai, j["coMoi"].b, j["batBuoc"].b)
        }
    }
}
object AppUpdateLogic {
    /** Gọi lúc mở app và khi quay lại app, cách nhau ít nhất 3 giờ. */
    const val GAP_MS = 3L * 60 * 60 * 1000
    fun path(versionCode: Int) = "/api/app/android?maBan=$versionCode"
    fun due(lastAt: Long?, now: Long) = lastAt == null || now - lastAt >= GAP_MS || now < lastAt
    /** Banner chỉ khi máy chủ báo máy cũ hơn bản đang phát. */
    fun show(u: AppUpdate?, versionCode: Int) = u != null && u.coMoi && u.maBan > versionCode
    fun sha256Hex(bytes: ByteArray): String = java.security.MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
    fun sizeText(b: Long?) = b?.let { String.format(java.util.Locale.US, "%.1f MB", it / 1_048_576.0).replace('.', ',') }
}

// ---------- Đăng ký máy nhận thông báo (máy chủ chat, chưa bật: chưa có Firebase) ----------

object PushRegistration {
    /** TẮT cho tới khi có Firebase (FCM). Bật thì gọi [body] lúc đăng nhập và khi token đổi, qua vé chat như iPhone. */
    const val ENABLED = false
    const val PATH = "/api/thiet-bi"
    const val CHANNEL_ID = "tin-nhan"
    fun bundle(debug: Boolean) = if (debug) "vn.megatech.tonghoppos.test" else "vn.megatech.tonghoppos"
    fun body(token: String, debug: Boolean): Map<String, Any?> = mapOf("loai" to "android", "token" to token, "bundle" to bundle(debug))
    /** Đăng xuất: DELETE /api/thiet-bi/<token đã mã hoá URL>. */
    fun deletePath(token: String) = "$PATH/${Q.value(token)}"
}
