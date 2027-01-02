package vn.megatech.tonghoppos

import org.json.JSONArray
import org.json.JSONObject

// Số ảo Đợt 4 (chép phần cần của VoucherDemo.swift, DemoMode.swift): voucher, Nhân sự, Tìm mọi thứ, Trang cá nhân.
// Repo công khai: mã "AO-QT-…", tên "Mẫu", SĐT đã che sẵn ("090•••111"), email @megatech.test. Tệp thuần: bài kiểm JVM chạy được.
// Voucher giữ trạng thái phát trong bộ nhớ của lần chạy (như iPhone), không ghi đi đâu.

object DemoDot4 {
    private fun o(vararg p: Pair<String, Any?>): JSONObject = JSONObject().apply { p.forEach { (k, v) -> put(k, v ?: JSONObject.NULL) } }
    private fun a(list: List<Any?>): JSONArray = JSONArray().apply { list.forEach { put(it ?: JSONObject.NULL) } }

    private val daPhat = mutableSetOf<String>()
    /** Bài kiểm: về trạng thái đầu. */
    fun reset() { DemoVdt.reset(); synchronized(daPhat) { daPhat.clear(); dinhAo = null; suKien.clear(); suKien.addAll(SU_KIEN_DAU); han.clear(); quyet.clear() } }

    /** Trả lời đường Đợt 4; không phải đường của Đợt 4 thì null. */
    fun respond(role: String, p: String, q: Map<String, String>, method: String, body: JSONObject?, coVoucher: Boolean, me: JSONObject?): DemoData.Reply? {
        fun ok(x: Any) = DemoData.Reply(200, x.toString())
        fun err(code: Int, m: String) = DemoData.Reply(code, o("error" to m).toString())
        return when (p) {
            "/api/voucher/bo", "/api/voucher/kiem", "/api/voucher/phat", "/api/voucher/khach", "/api/voucher/dinh", "/api/voucher/lich-su",
            VdtPaths.DS, VdtPaths.HUY, VdtPaths.ANH -> {
                if (!coVoucher) return err(403, "Tài khoản chưa được mở trang voucher")
                // Voucher điện tử (02/01/2027): số ảo ở DemoVdt (DemoData.kt); mã không phải điện tử thì đi tiếp phần voucher giấy.
                val bb = body ?: JSONObject()
                DemoVdt.respond(role, p, method, bb)?.let { return it }
                if (method == "POST") {
                    if (p == "/api/voucher/kiem") DemoVdt.kiem(role, bb)?.let { return ok(it) }
                    if (p == "/api/voucher/dinh") DemoVdt.dinh(role, bb)?.let { return ok(it) }
                    if (p == "/api/voucher/lich-su") DemoVdt.lichSu(role, bb.optString("to"))?.let { return ok(it) }
                }
                synchronized(daPhat) {
                    if (p == "/api/voucher/bo") return boReply(method, body ?: JSONObject(), role == "owner").let { (x, c) -> if (c == 200) ok(x) else DemoData.Reply(c, x.toString()) }
                    if (p == "/api/voucher/lich-su") return if ((body ?: JSONObject()).optString("to") == TO_DIN) ok(lichSu()) else err(404, "Không thấy tờ này.")
                    voucher(p, method, q, body ?: JSONObject())?.let { ok(it) } ?: err(404, "Không có")
                }
            }
            "/api/app/modules" -> ok(o("modules" to a(if (role == "owner") listOf(o("id" to "hr", "title" to "Nhân sự", "subtitle" to "Web nhân sự (số ảo)", "status" to "ok", "badge" to 2)) else emptyList())))
            "/api/sat/hr/people" -> if (role == "owner") ok(hrPeople()) else err(403, "Tài khoản chưa được xem Nhân sự")
            "/api/sat/hr/org" -> if (role == "owner") ok(hrOrg()) else err(403, "Tài khoản chưa được xem Nhân sự")
            "/api/sat/hr/approvals" -> if (role != "owner") err(403, "Tài khoản chưa được xem Nhân sự") else synchronized(daPhat) {
                if (method == "POST") ok(hrDecide(body ?: JSONObject())) else ok(o("requests" to a(hrRequests(q["state"] ?: "pending"))))
            }
            "/api/sat/hr/overview" -> if (role == "owner") ok(hrOverview(q["from"] ?: "", q["to"] ?: "")) else err(403, "Tài khoản chưa được xem Nhân sự")
            "/api/recruit/candidates" -> if (role != "owner") err(403, "Tài khoản chưa được xem Tuyển dụng")
                else if (q["id"] != null) UV.firstOrNull { it.optString("id") == q["id"] }?.let { ok(o("candidate" to it, "events" to a(emptyList()), "cv" to null)) } ?: err(404, "Không thấy ứng viên.")
                else ok(o("candidates" to a(UV), "statusLabels" to o(*TuyenDung.THU_TU.zip(listOf("Mới nhận", "Đang xem", "Đã hẹn PV", "Đã đến PV", "Đạt PV", "Thử việc", "Trượt PV", "Từ chối")).toTypedArray()),
                    "sources" to a(listOf(o("fileId" to "ao-sheet-1", "fileName" to "Ứng viên mẫu", "lastSnapshotAt" to null, "lastChangeAt" to null)))))
            "/api/sat/hr/person" -> if (role == "owner") hrPerson(q["id"] ?: "")?.let { ok(it) } ?: err(404, "Không thấy nhân sự này.") else err(403, "Tài khoản chưa được xem Nhân sự")
            // Bản mới của app: số ảo luôn báo có bản 9999 để xem banner; tải tệp thì 404 (bản thử không có tệp cài).
            "/api/app/android" -> ok(o("coBan" to true, "maBan" to 9999, "tenBan" to "9.9 (bản ảo)", "ngay" to "2026-12-28", "ghiChu" to a(listOf("Bản ảo để xem nút Cập nhật.", "Bản thử không tải tệp cài.")),
                "dungLuong" to 12_582_912, "sha256" to "0".repeat(64), "tai" to "/api/app/android/tai", "coMoi" to (q["maBan"]?.toIntOrNull()?.let { it < 9999 } ?: false), "batBuoc" to false))
            "/api/app/android/tai" -> err(404, "Bản thử không có tệp cài.")
            "/api/app/khach-tim" -> ok(khachTim(q["q"] ?: "", q["posIds"] ?: ""))
            // Duyệt đăng nhập máy tính (số ảo): mã QR "…/qr/ao-qr-…" mở một yêu cầu hạn 2 phút; số đúng là 27. Không tự bật yêu cầu khi hỏi định kỳ.
            "/api/auth/approvals" -> if (method == "POST") ok(duyet(body ?: JSONObject())) else q["id"]?.let { id ->
                if (id.startsWith("ao-qr")) ok(o("item" to duyetItem(id))) else err(404, "Mã đã hết hạn hoặc đã dùng.") } ?: ok(o("items" to a(emptyList())))
            // Số ảo: xác thực lại bằng mật khẩu luôn qua (máy ảo không có khoá màn hình), để kiểm được bước duyệt số.
            "/api/auth/reauth" -> if (method == "POST") ok(o("ok" to true)) else null
            "/api/app/ca-nhan" -> if (q["so"] == "1") null else if (method == "GET") ok(profile(role, me)) else ok(o("ok" to false, "message" to "Bản thử không gửi yêu cầu đi đâu.", "profile" to profile(role, me)))
            else -> null
        }
    }

    // ---------- Voucher ----------
    /** 6 ký tự cuối, viết hoa (nhận cả nguyên văn QR lẫn 6 ký tự gõ tay). */
    fun duoi(q: String) = q.uppercase().filter { it.isLetterOrDigit() }.takeLast(6)

    private fun voucher(p: String, method: String, q: Map<String, String>, b: JSONObject): JSONObject? {
        if (p == "/api/voucher/khach") return if (method == "POST") timKhach(b.optString("q")) else null
        if (p == "/api/voucher/dinh") return if (method == "POST") dinhReply(b) else null
        if (p == "/api/voucher/kiem") {
            val raw = (if (method == "POST") b.optString("ma") else q["q"] ?: "").trim()
            if (raw.any { it.code > 127 }) return o("mau" to "luu_y", "tieuDe" to "Chữ đang có dấu", "dong" to a(listOf("Chữ đang có dấu: tắt bộ gõ tiếng Việt rồi gõ lại.")), "ketQua" to "khac", "phatDuoc" to false)
            return kiem(duoi(raw))
        }
        if (method != "POST") return null
        if (b.optBoolean("huy")) {
            if (b.optString("to") != "to-ao-chu004") return o("ok" to false, "mau" to "xau", "tieuDe" to "Không gỡ được", "dong" to a(listOf("Không thấy tờ này.")))
            if (!daPhat.remove("AO-QT-CHU004")) return o("ok" to true, "mau" to "thuong", "tieuDe" to "Tờ số 4 đang chưa phát", "dong" to a(listOf("Không phải gỡ nữa.")))
            return o("ok" to true, "mau" to "thuong", "tieuDe" to "Đã gỡ, tờ về lại chưa phát", "dong" to a(listOf("Tờ AO-QT-CHU004 không còn gắn với đơn nào (số ảo).")))
        }
        val ma = b.optString("ma"); val don = b.optString("don"); val pos = if (b.has("pos")) b.optString("pos") else null
        if (ma != "AO-QT-CHU004") return o("ok" to false, "mau" to "xau", "tieuDe" to "Không phát được", "dong" to a(listOf("Tờ này không ở trạng thái chưa phát.")))
        if (don == "1111" && pos == null) return o("ok" to false, "mau" to "luu_y", "tieuDe" to "Chọn cửa hàng", "dong" to a(listOf("Số đơn này có ở hai cửa hàng.")),
            "chonPos" to a(listOf(o("pos" to "pos-a", "ten" to "Cửa hàng mẫu A", "khach" to "Khách Mẫu 1"), o("pos" to "pos-b", "ten" to "Cửa hàng mẫu B", "khach" to "Khách Mẫu 2"))))
        if (don == "9999") return o("ok" to false, "mau" to "xau", "tieuDe" to "Không thấy đơn 9999", "dong" to a(listOf("Xem lại số đơn trên gói hàng.")), "canSua" to "don")
        if (don == "8888") return o("ok" to false, "mau" to "xau", "tieuDe" to "Tờ này không dùng được", "dong" to a(listOf("Lấy tờ khác bỏ vào gói.")), "canSua" to "ma")
        daPhat.add(ma)
        return o("ok" to true, "mau" to "tot", "tieuDe" to "Đã phát tờ này", "dong" to a(listOf("Gắn với đơn $don${pos?.let { " · $it" } ?: ""}.", "Hạn dùng tới 31/03/2027.")), "to" to "to-ao-chu004")
    }

    private fun kiem(d: String): JSONObject = when (d) {
        "DIN005" -> dinhAo?.let { da -> o("mau" to "xau", "tieuDe" to "Đã dùng: đính cho ${da.optString("khach", "khách")}", "dong" to a(listOf("Tặng Bộ quà mẫu A")), "ma" to "AO-QT-DIN005",
                "ghiChu" to null, "phatDuoc" to false, "ketQua" to "da_dung", "to" to TO_DIN, "dinhDuoc" to false, "goDuoc" to true, "dinh" to JSONObject(da.toString())) }
            ?: o("mau" to "tot", "tieuDe" to "Chưa dùng, đính được cho khách", "dong" to a(listOf("Tặng Bộ quà mẫu A", "Hạn đến hết 31/03/2027")), "ma" to "AO-QT-DIN005",
                "ghiChu" to "ĐỔI AO-QT-DIN005, tặng Bộ quà mẫu A", "phatDuoc" to false, "ketQua" to "chua_dung", "to" to TO_DIN, "dinhDuoc" to true, "goDuoc" to false, "dinh" to null)
        "TOT001" -> o("mau" to "tot", "tieuDe" to "Dùng được", "dong" to a(listOf("Quà: Bộ quà mẫu A", "Phát cho đơn 10001 · Khách Mẫu 1", "Hạn dùng tới 31/03/2027")),
            "ma" to "AO-QT-TOT001", "ghiChu" to "Voucher AO-QT-TOT001 · đổi Bộ quà mẫu A", "phatDuoc" to false)
        "DOI002" -> o("mau" to "xau", "tieuDe" to "Đã đổi quà", "dong" to a(listOf("Đã đổi lúc 10:15 ngày 20/12/2026", "Người đổi: NV Mẫu 2")), "ma" to "AO-QT-DOI002", "phatDuoc" to false)
        "HET003" -> o("mau" to "xau", "tieuDe" to "Hết hạn", "dong" to a(listOf("Hạn dùng tới 30/11/2026", "Phát cho đơn 10003 · Khách Mẫu 3")), "ma" to "AO-QT-HET003", "phatDuoc" to false)
        "CHU004" -> if ("AO-QT-CHU004" in daPhat) o("mau" to "tot", "tieuDe" to "Dùng được", "dong" to a(listOf("Vừa phát trong phiên này (số ảo)")), "ma" to "AO-QT-CHU004", "phatDuoc" to false)
            else o("mau" to "luu_y", "tieuDe" to "Chưa phát", "dong" to a(listOf("Tờ này chưa gắn với đơn nào.", "Nhập số đơn của gói hàng để phát.")), "ma" to "AO-QT-CHU004", "phatDuoc" to true)
        else -> o("mau" to "thuong", "tieuDe" to "Không có mã này", "dong" to a(listOf("Mã không nằm trong 300 voucher đã in. Xem lại chữ in dưới QR.")), "ma" to null, "phatDuoc" to false)
    }

    // ---------- Hạn dùng theo loại quà (VoucherHan / VoucherDemo.boReply của iPhone) ----------
    const val HOM_NAY_AO = "2026-12-26"
    private val han = sortedMapOf<Int, String>()
    private val TEN_BO = mapOf(1 to "Bộ quà mẫu A", 2 to "Bộ quà mẫu B")
    /** Chủ hệ thống đổi được hạn; tài khoản khác chỉ xem. Đổi trong bộ nhớ của lần chạy. */
    private fun boReply(method: String, b: JSONObject, sua: Boolean): Pair<JSONObject, Int> {
        if (han.isEmpty()) { han[1] = "2027-03-31"; han[2] = "2027-03-31" }
        if (method == "POST") {
            if (!sua) return o("ok" to false, "error" to "Chỉ chủ hệ thống được đổi hạn dùng.") to 403
            val h = b.optString("han")
            if (b.optString("action") != "doi_han" || !VoucherHan.ngayHopLe(h)) return o("ok" to false, "error" to "Ngày không hợp lệ.") to 400
            if (b.has("bo")) {
                val id = b.optInt("bo", -1)
                if (han[id] == null) return o("ok" to false, "error" to "Không thấy loại quà này.") to 404
                han[id] = h
                return o("ok" to true, "han" to h, "soBo" to 1) to 200
            }
            han.keys.toList().forEach { han[it] = h }
            return o("ok" to true, "han" to h, "soBo" to han.size) to 200
        }
        return o("bat" to true, "homNay" to HOM_NAY_AO, "sua" to sua, "bo" to a(han.map { (id, h) -> o("id" to id, "ten" to (TEN_BO[id] ?: "Bộ quà mẫu"), "han" to h, "conNgay" to VoucherHan.soNgay(HOM_NAY_AO, h)) })) to 200
    }

    // ---------- Đính cho khách (Bản 30): DIN005 = chưa dùng, đính được ----------
    const val TO_DIN = "1-5"
    private var dinhAo: JSONObject? = null
    private val SU_KIEN_DAU = listOf(o("id" to 1, "ngay" to "2026-12-20", "gio" to "08:10", "viec" to "mo_to", "nhan" to "In và nhập kho", "ai" to "Web", "mau" to "thuong"))
    private val suKien = SU_KIEN_DAU.toMutableList()
    private class KhAo(val ref: String, val ten: String, val sdt: String, val pos: String, val tenPos: String, val don: List<JSONObject>)
    private val KHACH_AO = listOf(
        KhAo("ref-ao-1", "Khách Mẫu 1", "090•••111", "pos-a", "Cửa hàng mẫu A", listOf(o("id" to "pos-a:5001", "so" to "5001", "gio" to "09:15", "trangThai" to "Mới"))),
        KhAo("ref-ao-2", "Khách Mẫu 2", "090•••222", "pos-b", "Cửa hàng mẫu B", emptyList()),
    )
    private fun khJson(k: KhAo) = o("ref" to k.ref, "ten" to k.ten, "sdt" to k.sdt, "pos" to k.pos, "tenPos" to k.tenPos, "don" to a(k.don))
    private fun them(viec: String, nhan: String, chiTiet: String?, mau: String) {
        val e = o("id" to suKien.size + 1, "ngay" to HOM_NAY_AO, "gio" to "10:%02d".format(10 + suKien.size), "viec" to viec, "nhan" to nhan, "ai" to "NV Mẫu", "mau" to mau)
        dinhAo?.let { d -> e.put("khach", d.opt("khach")); e.put("sdt", d.opt("sdt")); e.put("don", d.opt("don")) }
        if (chiTiet != null) e.put("chiTiet", chiTiet)
        suKien.add(e)
    }
    private fun timKhach(q: String): JSONObject {
        // So khớp không dấu như tìm Nhân sự: "mau" ra "Mẫu".
        val s = SearchFold.fold(q); val so = q.filter { it.isDigit() }
        val ds = KHACH_AO.filter { k -> (so.length >= 3 && k.sdt.contains(so.takeLast(3))) || (s.isNotEmpty() && so.isEmpty() && SearchFold.fold(k.ten).contains(s)) }
        if (ds.isEmpty() && so.length >= 10) return o("khach" to a(emptyList()), "soMoi" to o("sdt" to so, "pos" to a(listOf(o("pos" to "pos-a", "ten" to "Cửa hàng mẫu A"), o("pos" to "pos-b", "ten" to "Cửa hàng mẫu B")))), "goiY" to null)
        return o("khach" to a(ds.map(::khJson)), "soMoi" to null, "goiY" to if (ds.isEmpty()) "Không thấy khách nào (số ảo). Thử \"mẫu\" hoặc \"111\"." else null)
    }
    private fun dinhReply(b: JSONObject): JSONObject {
        if (b.optBoolean("huy")) {
            if (b.optString("to") != TO_DIN || dinhAo == null) return o("ok" to false, "mau" to "thuong", "tieuDe" to "Tờ này đang không đính cho ai", "dong" to a(emptyList()), "goDuoc" to false)
            them("go", "Gỡ đính", null, "luu_y"); dinhAo = null
            return o("ok" to true, "mau" to "thuong", "tieuDe" to "Đã gỡ đính", "dong" to a(listOf("Mã về lại chưa dùng (số ảo).")), "to" to TO_DIN, "goDuoc" to false, "dinh" to null)
        }
        if (duoi(b.optString("ma")) != "DIN005") return o("ok" to false, "mau" to "xau", "tieuDe" to "Mã này không đính được", "dong" to a(listOf("Kiểm lại mã.")), "canSua" to "ma", "goDuoc" to false)
        val k = KHACH_AO.firstOrNull { it.ref == b.optString("ref") }
        val ten = k?.ten ?: "Khách mới"
        val sdt = k?.sdt ?: b.optString("sdt").let { if (it.length >= 6) it.take(3) + "•••" + it.takeLast(3) else it }
        dinhAo?.let { d ->
            return if (d.optString("khach") == ten) o("ok" to true, "mau" to "tot", "tieuDe" to "Đã đính cho $ten rồi", "dong" to a(listOf("Không cần làm gì nữa.")), "to" to TO_DIN, "goDuoc" to true, "dinh" to JSONObject(d.toString()))
            else o("ok" to false, "mau" to "xau", "tieuDe" to "Mã đã đính cho khách khác", "dong" to a(listOf("Mỗi mã chỉ dùng một lần.")), "canSua" to "ma", "goDuoc" to false)
        }
        if (!b.has("don")) return o("ok" to false, "mau" to "luu_y", "tieuDe" to "Chọn đơn để gắn", "dong" to a(listOf("Khách có đơn hôm nay.")), "canSua" to "don", "chonDon" to a(k?.don ?: emptyList()), "goDuoc" to false)
        val don = if (b.isNull("don")) null else b.optString("don")
        dinhAo = o("khach" to ten, "sdt" to sdt, "choDon" to (don == null), "don" to don?.substringAfterLast(':'), "ngay" to HOM_NAY_AO, "gio" to "10:32", "ai" to "NV Mẫu")
        them("dinh", "Đính cho khách", if (don == null) "Chờ đơn" else null, "tot")
        return o("ok" to true, "mau" to "tot", "tieuDe" to "Đã đính cho $ten", "dong" to a(listOf("Tặng Bộ quà mẫu A", if (don == null) "Đang chờ đơn: đơn về web thì tự gắn" else "Đã gắn đơn")),
            "to" to TO_DIN, "canSua" to null, "goDuoc" to true, "goNhac" to null, "dinh" to JSONObject(dinhAo.toString()))
    }
    private fun lichSu() = o("to" to TO_DIN, "ma" to "AO-QT-•••005", "qua" to "Bộ quà mẫu A", "dong" to a(suKien.reversed().map { JSONObject(it.toString()) }))

    // ---------- Nhân sự ----------
    private class Ns(val id: String, val code: String, val ten: String, val office: String, val dept: String?, val status: String, val role: String, val phone: String)
    private val NS = listOf(
        Ns("hr-1", "NV101", "NV Mẫu 1", "hn", "d-sale-1", "chinh_thuc", "Nhân viên Sale", "090•••111"),
        Ns("hr-2", "NV102", "NV Mẫu 2", "hn", "d-sale-1", "thu_viec", "Nhân viên Sale", "090•••222"),
        Ns("hr-3", "NV103", "Leader Mẫu", "hn", "d-sale-1", "chinh_thuc", "Leader Sale", "090•••333"),
        Ns("hr-4", "NV104", "CSKH Mẫu 1", "tn", "d-cskh", "chinh_thuc", "Nhân viên CSKH", "090•••444"),
        Ns("hr-5", "NV105", "CSKH Mẫu 2", "tn", "d-cskh", "thai_san", "Nhân viên CSKH", "090•••555"),
        Ns("hr-6", "NV106", "MKT Mẫu 1", "hn", null, "thu_viec", "", "090•••666"),
        Ns("hr-7", "NV107", "NV Mẫu cũ", "hn", null, "da_nghi", "", "090•••777"),
    )
    private val STATUS_LABEL = mapOf("chinh_thuc" to "Chính thức", "thu_viec" to "Thử việc", "thai_san" to "Thai sản", "da_nghi" to "Đã nghỉ", "tam_nghi" to "Tạm nghỉ")
    private fun hrPeople() = o(
        "offices" to a(listOf(o("id" to "hn", "name" to "Hà Nội"), o("id" to "tn", "name" to "Thái Nguyên"))),
        "departments" to a(listOf(o("id" to "d-sale", "name" to "Phòng Sale", "parent_id" to null, "kind" to "dept"), o("id" to "d-sale-1", "name" to "Team Sale Mẫu 1", "parent_id" to "d-sale", "kind" to "team"),
            o("id" to "d-cskh", "name" to "Phòng CSKH", "parent_id" to null, "kind" to "dept"))),
        "people" to a(NS.map { n -> o("id" to n.id, "code" to n.code, "full_name" to n.ten, "nickname" to null, "phone" to n.phone, "email" to "${n.code.lowercase()}@megatech.test",
            "office_id" to n.office, "status" to n.status, "status_label" to STATUS_LABEL[n.status], "joined_on" to "2026-03-01", "left_on" to if (n.status == "da_nghi") "2026-11-30" else null,
            "department_id" to n.dept, "role_label" to n.role.ifEmpty { null }, "manager_name" to if (n.dept == "d-sale-1" && n.id != "hr-3") "Leader Mẫu" else null,
            "concurrent" to if (n.id == "hr-3") 1 else 0, "placed" to (n.dept != null)) }),
    )
    /** Sơ đồ tổ chức ảo: Ban Giám đốc chưa gắn chi nhánh, Sale Hà Nội (có team con), CSKH Thái Nguyên. Leader Mẫu kiêm nhiệm ở CSKH. */
    private fun hrOrg(): JSONObject {
        fun m(id: String, title: String?, primary: Boolean = true): JSONObject {
            val n = NS.first { it.id == id }
            return o("id" to n.id, "full_name" to n.ten, "level_name" to null, "title_name" to title, "is_primary" to primary)
        }
        fun u(id: String, name: String, parent: String?, kind: String, office: String?, head: String?, members: List<JSONObject>) = o("id" to id, "name" to name, "parent_id" to parent, "kind" to kind,
            "office_id" to office, "office_name" to when (office) { "hn" -> "Hà Nội"; "tn" -> "Thái Nguyên"; else -> null },
            "head" to head?.let { h -> o("id" to h, "full_name" to NS.first { it.id == h }.ten) }, "members" to a(members))
        return o("units" to a(listOf(
            u("d-bgd", "Ban Giám đốc", null, "board", null, null, emptyList()),
            u("d-sale", "Phòng Sale", null, "dept", "hn", "hr-3", listOf(m("hr-3", "Leader Sale"))),
            u("d-sale-1", "Team Sale Mẫu 1", "d-sale", "team", "hn", "hr-3", listOf(m("hr-3", "Leader Sale"), m("hr-1", "Nhân viên Sale"), m("hr-2", "Nhân viên Sale"))),
            u("d-cskh", "Phòng CSKH", null, "dept", "tn", null, listOf(m("hr-4", "Nhân viên CSKH"), m("hr-5", "Nhân viên CSKH"), m("hr-3", "Hỗ trợ CSKH", primary = false))),
        )))
    }
    /** Yêu cầu ảo chờ duyệt; duyệt / từ chối chỉ đổi trong bộ nhớ của lần chạy. */
    private class Yc(val id: String, val emp: String, val kind: String, val summary: String, val canDecide: Boolean, val at: String)
    private val YC = listOf(
        Yc("rq-1", "hr-2", "status.change", "Đổi Thử việc → Chính thức từ 01/01/2027", true, "2026-12-27T03:00:00Z"),
        Yc("rq-2", "hr-6", "assignment.create", "Thêm chức vụ Nhân viên MKT · Phòng Sale", true, "2026-12-27T08:30:00Z"),
        Yc("rq-3", "hr-5", "status.change", "Đổi Thai sản → Chính thức từ 05/01/2027", false, "2026-12-28T02:00:00Z"),
    )
    /** id → (duyệt?, ghi chú). */
    private val quyet = mutableMapOf<String, Pair<Boolean, String?>>()
    private fun hrRequests(state: String): List<JSONObject> {
        val cu = o("id" to "rq-0", "employee_id" to "hr-1", "employee_name" to "NV Mẫu 1", "kind" to "status.change", "kind_label" to null, "summary" to "Đổi Thử việc → Chính thức từ 01/05/2026",
            "state" to "approved", "approver_name" to "Chủ Mẫu", "requested_by_name" to "HR Mẫu", "requested_at" to "2026-04-28T03:00:00Z", "decided_by_name" to "Chủ Mẫu",
            "decided_at" to "2026-04-29T03:00:00Z", "decision_note" to null, "can_decide" to false)
        val rows = YC.map { y ->
            val q = quyet[y.id]
            o("id" to y.id, "employee_id" to y.emp, "employee_name" to NS.first { it.id == y.emp }.ten, "kind" to y.kind, "kind_label" to null, "summary" to y.summary,
                "state" to when (q?.first) { null -> "pending"; true -> "approved"; false -> "rejected" }, "approver_name" to if (y.canDecide) "Chủ Mẫu" else "Giám đốc Mẫu",
                "requested_by_name" to "HR Mẫu", "requested_at" to y.at, "decided_by_name" to q?.let { "Chủ Mẫu" }, "decided_at" to q?.let { "2026-12-28T04:00:00Z" },
                "decision_note" to q?.second, "can_decide" to (q == null && y.canDecide))
        }
        return if (state == "done") rows.filter { it.optString("state") != "pending" }.reversed() + cu else rows.filter { it.optString("state") == "pending" }
    }
    private fun hrDecide(b: JSONObject): JSONObject {
        val ids = b.optJSONArray("ids")?.let { arr -> List(arr.length()) { arr.optString(it) } }.orEmpty()
        val approve = b.optString("decision") == "approve"
        val note = b.optString("note").takeIf { it.isNotBlank() && b.has("note") && !b.isNull("note") }
        var done = 0; var skipped = 0
        for (id in ids) {
            val y = YC.firstOrNull { it.id == id }
            if (y == null || !y.canDecide || id in quyet) { skipped++; continue }
            quyet[id] = approve to note; done++
        }
        return o("done" to done, "skipped" to skipped)
    }
    private fun hrPerson(id: String): JSONObject? {
        val n = NS.firstOrNull { it.id == id } ?: return null
        val office = if (n.office == "hn") "Hà Nội" else "Thái Nguyên"
        val sale = n.dept == "d-sale-1"
        return o(
            "employee" to o("id" to n.id, "code" to n.code, "full_name" to n.ten, "nickname" to null, "gender" to "nam", "birth_date" to null, "phone" to n.phone,
                "email" to "${n.code.lowercase()}@megatech.test", "office_id" to n.office, "office_name" to office, "joined_on" to "2026-03-01", "joined_source" to "pos",
                "contract_type" to if (n.status == "thu_viec") "thu_viec" else "xac_dinh", "status" to n.status, "status_label" to STATUS_LABEL[n.status],
                "left_on" to if (n.status == "da_nghi") "2026-11-30" else null, "official_on" to if (n.status == "chinh_thuc") "2026-05-01" else null,
                "education" to null, "note" to "Hồ sơ ảo của bản thử.", "role_label" to n.role.ifEmpty { null }),
            "assignments" to a(if (n.dept == null) emptyList() else listOf(o("id" to "as-${n.id}", "department_name" to if (sale) "Team Sale Mẫu 1" else "Phòng CSKH", "level_name" to null,
                "title_name" to n.role, "manager_name" to if (sale && n.id != "hr-3") "Leader Mẫu" else null, "is_primary" to true, "start_on" to "2026-03-01", "end_on" to null, "open" to true))),
            "statusHistory" to a(listOf(o("status" to n.status, "status_label" to STATUS_LABEL[n.status], "effective_on" to "2026-05-01", "reason" to null, "note" to null),
                o("status" to "thu_viec", "status_label" to "Thử việc", "effective_on" to "2026-03-01", "reason" to null, "note" to null))),
            "chain" to a(if (sale && n.id != "hr-3") listOf(o("id" to "hr-3", "full_name" to "Leader Mẫu", "role_label" to "Leader Sale")) else emptyList()),
            "reports" to a(if (n.id == "hr-3") listOf(o("id" to "hr-1", "full_name" to "NV Mẫu 1", "role_label" to "Nhân viên Sale"), o("id" to "hr-2", "full_name" to "NV Mẫu 2", "role_label" to "Nhân viên Sale")) else emptyList()),
            "posAccounts" to a(emptyList()),
            "requests" to a(if (n.id == "hr-2") listOf(o("id" to "rq-1", "kind" to "status.change", "summary" to "Đổi Thử việc → Chính thức từ 01/01/2027", "state" to "pending",
                "requested_by_name" to "HR Mẫu", "requested_at" to "2026-12-27T03:00:00Z", "can_decide" to true)) else emptyList()),
            "performance" to if (sale) o("posUserId" to "pos-ao-${n.id}", "month" to "2026-12", "revenue" to 12_400_000, "closedOrders" to 31, "rank" to 3, "peers" to 9, "prevSameDays" to 11_200_000,
                "lifetime" to o("revenue" to 96_000_000, "closedOrders" to 240, "firstDay" to "2026-03-02"),
                "series" to a(listOf("2026-07" to 9.1, "2026-08" to 10.4, "2026-09" to 11.0, "2026-10" to 12.8, "2026-11" to 13.5, "2026-12" to 12.4).map { (m, v) -> o("month" to m, "revenue" to v * 1_000_000, "closedOrders" to v * 2.5) }))
                else null,
        )
    }

    /** Tổng quan quân số ảo: đếm từ NS; người vào / nghỉ theo ngày vào / ngày nghỉ nằm trong kỳ. */
    private fun hrOverview(from: String, to: String): JSONObject {
        fun trong(d: String?) = d != null && d >= from && d <= to
        val vao = NS.filter { trong("2026-12-02") && it.id in setOf("hr-2", "hr-6") }
        val nghi = NS.filter { it.status == "da_nghi" && trong("2026-11-30") }
        val dangLam = NS.filter { it.status != "da_nghi" }
        val end = dangLam.size; val start = end - vao.size + nghi.size
        fun theoPhong(id: String) = dangLam.count { it.dept == id || (id == "d-sale" && it.dept == "d-sale-1") }
        return o("from" to from, "to" to to,
            "total" to o("start" to start, "end" to end, "joined" to vao.size, "left" to nghi.size, "turnover" to if (start + end > 0) nghi.size * 200.0 / (start + end) else null),
            "probation" to dangLam.count { it.status == "thu_viec" }, "unplaced" to dangLam.count { it.dept == null }, "pending" to YC.count { it.canDecide && it.id !in quyet },
            "offices" to a(listOf("hn" to "Hà Nội", "tn" to "Thái Nguyên").map { (id, n) -> o("id" to id, "name" to n, "headcount" to dangLam.count { it.office == id },
                "joined" to vao.count { it.office == id }, "left" to nghi.count { it.office == id }, "probation" to dangLam.count { it.office == id && it.status == "thu_viec" }) }),
            "departments" to a(listOf(Triple("d-sale", "Phòng Sale", null), Triple("d-sale-1", "Team Sale Mẫu 1", "d-sale"), Triple("d-cskh", "Phòng CSKH", null)).map { (id, n, p) ->
                o("id" to id, "name" to n, "parent_id" to p, "kind" to if (p == null) "dept" else "team", "office_id" to null, "headcount" to theoPhong(id), "joined" to 0, "left" to 0, "turnover" to 0) }),
            "series" to a(listOf("2026-07" to 4, "2026-08" to 5, "2026-09" to 5, "2026-10" to 6, "2026-11" to 5, "2026-12" to end).map { (m, h) -> o("month" to m, "headcount" to h, "joined" to if (m == "2026-12") 2 else 1, "left" to if (m == "2026-11") 1 else 0) }),
            "joined" to a(vao.map { o("employee_id" to it.id, "name" to it.ten, "day" to "2026-12-02", "department" to if (it.dept == null) null else "Team Sale Mẫu 1", "office" to "Hà Nội", "reason" to null) }),
            "left" to a(nghi.map { o("employee_id" to it.id, "name" to it.ten, "day" to "2026-11-30", "department" to null, "office" to "Hà Nội", "reason" to "Lý do mẫu") }))
    }

    /** Ứng viên ảo (tên "Ứng viên Mẫu", SĐT đã che). */
    private val UV = listOf(
        Triple("Ứng viên Mẫu 1", "new", "Nhân viên Sale"), Triple("Ứng viên Mẫu 2", "review", "Nhân viên Sale"), Triple("Ứng viên Mẫu 3", "booked", "Nhân viên CSKH"),
        Triple("Ứng viên Mẫu 4", "interviewed", "Nhân viên CSKH"), Triple("Ứng viên Mẫu 5", "trial", "Nhân viên MKT"), Triple("Ứng viên Mẫu 6", "rejected", "Nhân viên Sale"),
    ).mapIndexed { i, (n, s, p) -> o("id" to "uv-${i + 1}", "fileName" to "Ứng viên mẫu", "tab" to "T12", "rowNum" to i + 2, "name" to n, "phone" to "091•••${100 + i}",
        "position" to p, "team" to null, "handler" to "HR Mẫu", "birthYear" to "2000", "receivedOn" to "2026-12-${10 + i}", "cvUrl" to null, "status" to s, "data" to JSONObject(),
        "firstSeenAt" to "2026-12-${10 + i}T02:00:00Z", "updatedAt" to "2026-12-${20 + i}T02:00:00Z", "deletedAt" to null, "cvViewable" to (i % 2 == 0)) }

    // ---------- Tìm mọi thứ ----------
    private class Kh(val ref: String, val ten: String, val phone: String, val pos: String)
    private val KH = listOf(Kh("ref-ao-1", "Khách Mẫu 1", "090•••111", "thuy-san"), Kh("ref-ao-2", "Khách Mẫu 2", "090•••222", "sieu-vo-gao"), Kh("ref-ao-3", "Nguyễn Khách Mẫu", "090•••333", "bio-nano"))
    private fun khachTim(raw: String, posIds: String): JSONObject {
        val t = SearchFold.fold(raw); val digits = raw.filter { it.isDigit() }
        val kh = KH.filter { (posIds.isEmpty() || it.pos in posIds.split(',')) && (SearchFold.fold(it.ten).contains(t) || (digits.length >= 3 && it.phone.filter { c -> c.isDigit() }.endsWith(digits.takeLast(3)))) }
        val don = (1..4).map { i -> Triple("MT${9100 + i}", KH[i % KH.size], i) }
            .filter { (code, k, _) -> (posIds.isEmpty() || k.pos in posIds.split(',')) && (code.lowercase().contains(t) || k in kh || (digits.length >= 3 && "SPXAO$digits".isNotEmpty() && code.contains(digits))) }
        return o(
            "customers" to a(kh.map { k -> o("ref" to k.ref, "posId" to k.pos, "posName" to Pos.name(k.pos), "name" to k.ten, "maskedPhone" to k.phone, "assignedName" to "CSKH Mẫu 1",
                "orderCount" to 3, "totalNet" to 1_200_000, "lastOrderId" to "MT9101", "lastOrderAt" to "2026-12-20T03:00:00Z", "lastOrderNet" to 400_000,
                // Số ảo đầy đủ để bấm mở hồ sơ khách ảo (DemoData.customerDetail); đuôi khớp số che.
                "fallbackPhone" to DemoVdt.soAo(k.phone.last().digitToInt())) }),
            "orders" to a(don.map { (code, k, i) -> o("id" to "${k.pos}:$code", "orderId" to code, "posId" to k.pos, "posName" to Pos.name(k.pos), "statusCode" to if (i % 2 == 0) 3 else 1,
                "statusName" to if (i % 2 == 0) "Đã giao" else "Đã xác nhận", "net" to 380_000 + i * 20_000, "primaryProduct" to "Sản phẩm mẫu", "sellerName" to "NV Mẫu 1",
                "createdAt" to "2026-12-2${i}T03:00:00Z", "customerName" to k.ten, "maskedPhone" to k.phone, "carrierName" to "SPX", "trackingCode" to "SPXAO00$i") }),
        )
    }

    // ---------- Duyệt đăng nhập (số ảo) ----------
    const val SO_DUNG_AO = 27
    fun duyetItem(id: String, now: java.time.Instant = java.time.Instant.now()) = o("id" to id, "kind" to "qr", "device" to "Chrome · Windows (máy ảo)", "place" to "Hà Nội", "ip" to "10.0.0.1",
        "createdAt" to now.toString(), "expiresAt" to now.plusSeconds(120).toString(), "choices" to a(listOf(14, SO_DUNG_AO, 63)))
    private fun duyet(b: JSONObject): JSONObject = when {
        b.optString("decision") != "approve" -> o("ok" to true, "status" to "denied")
        b.optInt("number", -1) == SO_DUNG_AO -> o("ok" to true, "status" to "approved")
        else -> o("ok" to true, "status" to "wrong-number")
    }

    // ---------- Trang cá nhân ----------
    private fun profile(role: String, me: JSONObject?): JSONObject {
        val name = me?.optString("displayName")?.substringBefore(" · ")?.ifEmpty { null } ?: "Chủ Mẫu"
        val pv = me?.optJSONObject("phamVi")
        val bp = pv?.optString("boPhan").orEmpty()
        return o("userId" to (me?.optString("userId") ?: "demo"), "immutableName" to "$name · NV100", "displayName" to name, "employeeCode" to "NV100", "role" to (me?.optString("role") ?: "staff"),
            "roleLabel" to when (role) { "owner" -> "Chủ hệ thống"; "lead-sale" -> "Leader"; else -> "Nhân viên" },
            "department" to when (bp) { "sale" -> "Sale"; "cskh" -> "CSKH"; "mkt" -> "Marketing"; else -> "Hệ thống" },
            "teamName" to pv?.optJSONArray("team")?.optJSONObject(0)?.optString("ten"), "mentorName" to null, "leaderName" to if (bp == "sale" && role != "lead-sale") "Leader Mẫu" else null,
            "posNames" to a(listOf("Thủy sản", "Siêu vỗ gạo")), "email" to (me?.optString("email") ?: "demo@megatech.test"), "phone" to "090•••100", "avatarDataUrl" to null, "pendingRequest" to null)
    }
}
