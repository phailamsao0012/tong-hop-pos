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
    fun reset() { synchronized(daPhat) { daPhat.clear() } }

    /** Trả lời đường Đợt 4; không phải đường của Đợt 4 thì null. */
    fun respond(role: String, p: String, q: Map<String, String>, method: String, body: JSONObject?, coVoucher: Boolean, me: JSONObject?): DemoData.Reply? {
        fun ok(x: Any) = DemoData.Reply(200, x.toString())
        fun err(code: Int, m: String) = DemoData.Reply(code, o("error" to m).toString())
        return when (p) {
            "/api/voucher/bo", "/api/voucher/kiem", "/api/voucher/phat" -> {
                if (!coVoucher) return err(403, "Tài khoản chưa được mở trang voucher")
                synchronized(daPhat) { voucher(p, method, q, body ?: JSONObject())?.let { ok(it) } ?: err(404, "Không có") }
            }
            "/api/app/modules" -> ok(o("modules" to a(if (role == "owner") listOf(o("id" to "hr", "title" to "Nhân sự", "subtitle" to "Web nhân sự (số ảo)", "status" to "ok", "badge" to 2)) else emptyList())))
            "/api/sat/hr/people" -> if (role == "owner") ok(hrPeople()) else err(403, "Tài khoản chưa được xem Nhân sự")
            "/api/sat/hr/person" -> if (role == "owner") hrPerson(q["id"] ?: "")?.let { ok(it) } ?: err(404, "Không thấy nhân sự này.") else err(403, "Tài khoản chưa được xem Nhân sự")
            // Bản mới của app: số ảo luôn báo có bản 9999 để xem banner; tải tệp thì 404 (bản thử không có tệp cài).
            "/api/app/android" -> ok(o("coBan" to true, "maBan" to 9999, "tenBan" to "9.9 (bản ảo)", "ngay" to "2026-12-28", "ghiChu" to a(listOf("Bản ảo để xem nút Cập nhật.", "Bản thử không tải tệp cài.")),
                "dungLuong" to 12_582_912, "sha256" to "0".repeat(64), "tai" to "/api/app/android/tai", "coMoi" to (q["maBan"]?.toIntOrNull()?.let { it < 9999 } ?: false), "batBuoc" to false))
            "/api/app/android/tai" -> err(404, "Bản thử không có tệp cài.")
            "/api/app/khach-tim" -> ok(khachTim(q["q"] ?: "", q["posIds"] ?: ""))
            "/api/app/ca-nhan" -> if (q["so"] == "1") null else if (method == "GET") ok(profile(role, me)) else ok(o("ok" to false, "message" to "Bản thử không gửi yêu cầu đi đâu.", "profile" to profile(role, me)))
            else -> null
        }
    }

    // ---------- Voucher ----------
    /** 6 ký tự cuối, viết hoa (nhận cả nguyên văn QR lẫn 6 ký tự gõ tay). */
    fun duoi(q: String) = q.uppercase().filter { it.isLetterOrDigit() }.takeLast(6)

    private fun voucher(p: String, method: String, q: Map<String, String>, b: JSONObject): JSONObject? {
        if (p == "/api/voucher/bo") return o("bat" to true, "homNay" to "2026-12-26", "sua" to false, "bo" to a(listOf(o("id" to 1, "ten" to "Bộ quà mẫu A", "han" to "2027-03-31", "conNgay" to 95))))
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
        "TOT001" -> o("mau" to "tot", "tieuDe" to "Dùng được", "dong" to a(listOf("Quà: Bộ quà mẫu A", "Phát cho đơn 10001 · Khách Mẫu 1", "Hạn dùng tới 31/03/2027")),
            "ma" to "AO-QT-TOT001", "ghiChu" to "Voucher AO-QT-TOT001 · đổi Bộ quà mẫu A", "phatDuoc" to false)
        "DOI002" -> o("mau" to "xau", "tieuDe" to "Đã đổi quà", "dong" to a(listOf("Đã đổi lúc 10:15 ngày 20/12/2026", "Người đổi: NV Mẫu 2")), "ma" to "AO-QT-DOI002", "phatDuoc" to false)
        "HET003" -> o("mau" to "xau", "tieuDe" to "Hết hạn", "dong" to a(listOf("Hạn dùng tới 30/11/2026", "Phát cho đơn 10003 · Khách Mẫu 3")), "ma" to "AO-QT-HET003", "phatDuoc" to false)
        "CHU004" -> if ("AO-QT-CHU004" in daPhat) o("mau" to "tot", "tieuDe" to "Dùng được", "dong" to a(listOf("Vừa phát trong phiên này (số ảo)")), "ma" to "AO-QT-CHU004", "phatDuoc" to false)
            else o("mau" to "luu_y", "tieuDe" to "Chưa phát", "dong" to a(listOf("Tờ này chưa gắn với đơn nào.", "Nhập số đơn của gói hàng để phát.")), "ma" to "AO-QT-CHU004", "phatDuoc" to true)
        else -> o("mau" to "thuong", "tieuDe" to "Không có mã này", "dong" to a(listOf("Mã không nằm trong 300 voucher đã in. Xem lại chữ in dưới QR.")), "ma" to null, "phatDuoc" to false)
    }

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
                "orderCount" to 3, "totalNet" to 1_200_000, "lastOrderId" to "MT9101", "lastOrderAt" to "2026-12-20T03:00:00Z", "lastOrderNet" to 400_000) }),
            "orders" to a(don.map { (code, k, i) -> o("id" to "${k.pos}:$code", "orderId" to code, "posId" to k.pos, "posName" to Pos.name(k.pos), "statusCode" to if (i % 2 == 0) 3 else 1,
                "statusName" to if (i % 2 == 0) "Đã giao" else "Đã xác nhận", "net" to 380_000 + i * 20_000, "primaryProduct" to "Sản phẩm mẫu", "sellerName" to "NV Mẫu 1",
                "createdAt" to "2026-12-2${i}T03:00:00Z", "customerName" to k.ten, "maskedPhone" to k.phone, "carrierName" to "SPX", "trackingCode" to "SPXAO00$i") }),
        )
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
