package vn.megatech.tonghoppos

import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId

// Chế độ dùng thử bằng số ảo (chép phần cần của DemoMode.swift). CHỈ bản debug bật được (Api kiểm BuildConfig.DEBUG).
// Repo công khai: mọi tên, số ở đây là ảo ("NV Mẫu 1", email @megatech.test), không có số thật, SĐT hay khoá nào.
// Vai trò chọn được như iPhone MEGATECH_PHAM_VI: nv-sale, nv-cskh, nv-mkt, lead-sale, chua-cap, owner.
// Tệp thuần (org.json, java.time): bài kiểm JVM chạy được.

object DemoData {
    val ROLES = listOf("owner", "nv-sale", "nv-cskh", "nv-mkt", "lead-sale", "chua-cap")
    fun roleTitle(r: String) = when (r) {
        "owner" -> "Chủ hệ thống (xem tất cả)"; "nv-sale" -> "Nhân viên Sale"; "nv-cskh" -> "Nhân viên CSKH"; "nv-mkt" -> "Nhân viên MKT"
        "lead-sale" -> "Leader Sale (xem team)"; "chua-cap" -> "Chưa được cấp quyền"; else -> r
    }

    class Reply(val code: Int, val body: String)

    private fun o(vararg p: Pair<String, Any?>): JSONObject = JSONObject().apply { p.forEach { (k, v) -> put(k, v ?: JSONObject.NULL) } }
    private fun a(vararg v: Any?): JSONArray = JSONArray().apply { v.forEach { put(it ?: JSONObject.NULL) } }
    private fun a(list: List<Any?>): JSONArray = JSONArray().apply { list.forEach { put(it ?: JSONObject.NULL) } }

    private fun phamVi(role: String): Pair<String, JSONObject>? = when (role) {
        "nv-sale" -> "NV Mẫu 1" to o("vaiTro" to "nhan_vien", "boPhan" to "sale", "xem" to "minh", "muc" to a("cua-toi", "sale", "tin-nhan"), "trangThai" to "ok", "team" to a(o("id" to "t1", "ten" to "Team Sale Mẫu 1", "boPhan" to "sale")), "nguoi" to a(o("id" to "emp-demo-1", "ten" to "NV Mẫu 1")))
        "nv-cskh" -> "CSKH Mẫu 1" to o("vaiTro" to "nhan_vien", "boPhan" to "cskh", "xem" to "minh", "muc" to a("cua-toi", "cskh", "tin-nhan", "voucher"), "trangThai" to "ok", "team" to a(o("id" to "t2", "ten" to "Team CSKH Mẫu", "boPhan" to "cskh")))
        "nv-mkt" -> "MKT Mẫu 1" to o("vaiTro" to "nhan_vien", "boPhan" to "mkt", "xem" to "minh", "muc" to a("cua-toi", "mkt", "tin-nhan"), "trangThai" to "ok", "team" to a())
        "lead-sale" -> "Leader Mẫu" to o("vaiTro" to "leader", "boPhan" to "sale", "xem" to "team", "muc" to a("team", "sale", "van-don", "tin-nhan"), "trangThai" to "ok", "team" to a(o("id" to "t1", "ten" to "Team Sale Mẫu 1", "boPhan" to "sale")))
        "chua-cap" -> "NV Mẫu mới" to o("vaiTro" to "nhan_vien", "xem" to "khong", "muc" to a(), "trangThai" to "chua_cap_quyen", "ly_do" to "chua_ro_bo_phan")
        else -> null
    }

    private fun query(path: String): Map<String, String> = path.substringAfter('?', "").split('&').filter { '=' in it }
        .associate { it.substringBefore('=') to java.net.URLDecoder.decode(it.substringAfter('='), "UTF-8") }

    /**
     * Người ảo dùng chung cho mọi bảng (bảng Sale / CSKH, ô Tỷ lệ chốt, So cùng kỳ, trang một nhân viên, danh sách đơn):
     * mỗi số tính từ cùng một chỗ nên ô đầu trang luôn bằng cộng các dòng của bảng. chia / chot / giá là số một ngày, một POS.
     */
    private data class Nv(val id: String, val ten: String, val team: String, val chia: Double, val chot: Double, val gia: Double, val nhom: String)
    private val NV = listOf(
        Nv("emp-demo-1", "NV Mẫu 1", "sale", 14.0, 6.0, 400_000.0, "t1"), Nv("emp-demo-2", "NV Mẫu 2", "sale", 12.0, 5.0, 410_000.0, "t1"),
        Nv("emp-demo-3", "NV Mẫu 3", "sale", 10.0, 4.0, 390_000.0, "t3"), Nv("emp-demo-4", "NV Mẫu 4", "sale", 8.0, 3.0, 420_000.0, "t3"),
        Nv("emp-cskh-1", "CSKH Mẫu 1", "cskh", 5.0, 3.0, 370_000.0, "t2"), Nv("emp-cskh-2", "CSKH Mẫu 2", "cskh", 4.0, 2.0, 360_000.0, "t2"),
        Nv("emp-cskh-3", "CSKH Mẫu 3", "cskh", 3.0, 1.0, 350_000.0, "t2"),
    )
    private fun nvTeam(team: String) = NV.filter { it.team == (if (team == "cskh") "cskh" else "sale") }
    /**
     * Người trong phạm vi của tài khoản, như máy chủ thu số theo phamVi: leader / mentor (xem = team) chỉ thấy người trong team mình
     * (Leader Mẫu cầm Team Sale Mẫu 1 = NV Mẫu 1, NV Mẫu 2). Chủ hệ thống thấy cả bộ phận.
     */
    private fun nvPhamVi(role: String, team: String): List<Nv> {
        val pv = phamVi(role)?.second ?: return nvTeam(team)
        if (pv.optString("xem") != "team") return nvTeam(team)
        val ids = (0 until (pv.optJSONArray("team")?.length() ?: 0)).map { pv.getJSONArray("team").getJSONObject(it).optString("id") }.toSet()
        return nvTeam(team).filter { it.nhom in ids }
    }
    /** Cho bài kiểm: tên người trong phạm vi của một vai trò. */
    fun tenTrongPhamVi(role: String, team: String) = nvPhamVi(role, team).map { it.ten }

    /** Số một người trong kỳ: đơn chia (số chia), đơn chốt, doanh thu; f thu nhỏ cho kỳ so. */
    private class So(val created: Double, val closed: Double, val net: Double, val packed: Double)
    private fun so(n: Nv, k: (Double) -> Double, f: Double = 1.0): So {
        val created = k(n.chia * f); val closed = minOf(created, k(n.chot * f))
        return So(created, closed, closed * n.gia, closed - Math.round(closed * 0.1).toDouble())
    }

    /** Trả lời một lời gọi API bằng số ảo. Đường chưa có bản ảo: 404 (màn tự ẩn khối hoặc báo chưa tải được). */
    fun respond(role: String, path: String, method: String, today: LocalDate = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")), body: JSONObject? = null): Reply {
        val p = path.substringBefore('?')
        val q = query(path)
        // Đợt 4 (voucher, Nhân sự, Tìm mọi thứ, Trang cá nhân) và Đợt 3 (Tin nhắn): tệp riêng.
        val pvMuc = phamVi(role)?.second?.optJSONArray("muc")
        val coVoucher = role == "owner" || (0 until (pvMuc?.length() ?: 0)).any { pvMuc!!.optString(it) == "voucher" }
        if (p.startsWith("/api/") && p != "/api/auth/me") {
            val me = if (p == "/api/app/ca-nhan") JSONObject(respond(role, "/api/auth/me", "GET", today).body) else null
            DemoDot4.respond(role, p, q, method, body, coVoucher, me)?.let { return it }
            DemoChat.respond(role, p, q, method, body)?.let { return it }
        }
        val t = today.toString()
        val start = q["start"]?.takeIf { it.isNotEmpty() } ?: t
        val end = q["end"]?.takeIf { it.isNotEmpty() } ?: t
        val pv = phamVi(role)
        val boPhan = pv?.second?.optString("boPhan", "sale")?.ifEmpty { "sale" } ?: "sale"
        // Nhân số theo độ dài kỳ để đổi kỳ thì số đổi theo (ảo, nhất quán trong một lần xem).
        val days = soNgay(start, end)
        val posK = if ((q["posIds"] ?: "").isNotEmpty()) 0.3 else 1.0
        fun k(n: Double) = Math.round(n * days * posK).toDouble()
        val body: Any = when (p) {
            "/api/auth/me" -> if (pv != null) o("userId" to "pv-demo", "email" to "pv-demo@megatech.test", "displayName" to pv.first, "role" to "staff",
                    "views" to a(), "posIds" to a(), "mfaEnabled" to true, "hasPassword" to true, "status" to "active", "phamVi" to pv.second)
                else o("userId" to "owner-demo", "email" to "demo@megatech.test", "displayName" to "Chủ Mẫu · NV100", "role" to "owner",
                    "title" to "Chủ hệ thống", "views" to a(), "posIds" to a(), "mfaEnabled" to true, "hasPassword" to true, "status" to "active")
            "/api/auth/logout", "/api/auth/delete-account" -> o("ok" to true)
            "/api/prefs/metrics" -> o("rateBase" to "created", "returnBase" to "shipped", "success" to "delivered")
            "/api/sync/pos" -> a(Pos.order.map { o("posId" to it, "lastSyncAt" to "${t}T01:00:00Z", "lastError" to null) })
            "/api/teams" -> o("teams" to a(o("id" to "t1", "name" to "Team Sale Mẫu 1", "dept" to "sale", "people" to 5), o("id" to "t2", "name" to "Team CSKH Mẫu", "dept" to "cskh", "people" to 4)))
            "/api/targets" -> o("targets" to a(), "items" to a(o("scope" to "employee", "refId" to "m-1", "revenue" to 12_000_000), o("scope" to "employee", "refId" to "m-2", "revenue" to 9_000_000)))
            "/api/app/ca-nhan" -> caNhan(q["thang"] ?: t.take(7), boPhan, t) ?: return Reply(400, o("error" to "Tháng không hợp lệ.").toString())
            "/api/top" -> top(q["boPhan"] ?: "", pv?.second?.optString("xem") == "team", start, end) ?: return Reply(400, o("error" to "Bộ phận không hợp lệ.").toString())
            "/api/reports/sections" -> sections(::k, start, end, nvPhamVi(role, "sale"), nvPhamVi(role, "cskh"))
            // 29/12: thẻ xanh Doanh thu công ty và đường trong ngày của Tổng quan (bản iPhone 32) cần hai đường này.
            "/api/reports/pancake-ref" -> pancakeRef(::k, q["posIds"] ?: "")
            "/api/reports/shift" -> shiftDay(q["date"] ?: t, t, posK)
            // 29/12: bấm số thẻ xanh Doanh thu công ty mở Tổng quan POS; số ảo khớp tổng thẻ xanh (pancake-ref).
            "/api/reports/overview" -> reportOverview(::k, q["posIds"] ?: "", start, end)
            "/api/marketing/analytics" -> mktAnalytics(::k, q["product"], start, end, q["marketerId"], q["teamId"])
            "/api/reports/van-don" -> vanDon(::k, start, end)
            "/api/reports/van-don/chi-tiet" -> if (q["cot"] != null) vdctDon(::k, q, t) ?: return Reply(400, o("error" to "Cột không hợp lệ.").toString()) else vdct(::k, start, end)
            "/api/app/van-don-s3" -> q["carrier"]?.takeIf { it.isNotEmpty() }?.let { hangChiTiet(::k, it, start, end, q["posIds"] ?: "", t) } ?: vanDonS3(::k, start, end, t, posK)
            "/api/reports/marketing" -> marketing(::k)
            // Việc 9 (01/01/2027): các khối mới của tab CSKH (số ảo; người theo phạm vi của vai trò).
            "/api/reports/calls" -> callsAo(::k, nvPhamVi(role, q["team"] ?: "cskh"), start, end)
            "/api/reports/care" -> careAo(nvPhamVi(role, "cskh"), q["canNote"] == "1")
            "/api/reports/cskh-badge" -> o("callsToday" to callsAo(::k, nvPhamVi(role, "cskh"), t, t).getJSONArray("staff").let { st -> (0 until st.length()).sumOf { st.getJSONObject(it).optDouble("notes", 0.0) } },
                "over20" to careSoCan(nvPhamVi(role, "cskh")), "luc" to "${t}T01:00:00Z")
            "/api/app/cskh-s2" -> o("day" to (q["day"] ?: t), "oldClosed" to o("orders" to 1, "net" to 360_000), "callLogsAvailable" to false, "summary" to null,
                "callbacks" to a(o("id" to "hen-1", "customerRef" to "demo:1", "posId" to Pos.order[0], "posName" to Pos.name(Pos.order[0]), "customerName" to "Khách Mẫu 1",
                    "maskedPhone" to "09xx xxx 101", "callbackAt" to "15:30", "note" to "Hẹn gọi lại sau giờ trưa")))
            "/api/reports/cskh-origin" -> o("totalCustomers" to k(6.0), "groups" to a(o("label" to "Kháng sinh", "customers" to k(3.0)), o("label" to "Sát khuẩn", "customers" to k(2.0)), o("label" to "Khác", "customers" to k(1.0))),
                "staff" to a())
            "/api/reports/marketing/cskh" -> mktCskh(::k, q["row"] ?: "all", start, end)
            "/api/reports/marketing/don" -> mktDon(::k, q, t) ?: return Reply(400, o("error" to "Ô số không hợp lệ.").toString())
            "/api/reports/product-groups" -> staffTable(::k, nvPhamVi(role, q["team"] ?: "sale"), q["team"] ?: "sale", start, end, q["staffId"], q["packed"] == "1", q["posIds"] ?: "")
            "/api/reports/staff-compare" -> staffCompare(nvPhamVi(role, q["team"] ?: "sale"), q, start, end, posK) ?: return Reply(400, o("error" to "Kỳ so không hợp lệ.").toString())
            "/api/reports/staff-detail" -> staffDetail(::k, q["sellerId"] ?: "", start, end, t, q["posIds"] ?: "") ?: return Reply(404, o("error" to "Không thấy nhân viên.").toString())
            "/api/raw/orders" -> rawOrders(::k, q, t)
            "/api/raw/orders/detail" -> orderDetail(q["id"] ?: "", t)
            "/api/reports/customers/detail" -> customerDetail(q["posId"] ?: "", q["phone"] ?: "", today)
            else -> return Reply(404, o("error" to "Bản thử chưa có số này.").toString())
        }
        return Reply(200, body.toString())
    }

    /** Số điểm biểu đồ So cùng kỳ (thuần, có bài kiểm): tối đa 31 điểm như máy chủ. */
    object DemoChart {
        const val SERIES_MAX = 31
        fun group(dc: Int, dp: Int) = maxOf(1, (maxOf(dc, dp) + SERIES_MAX - 1) / SERIES_MAX)
        fun len(dc: Int, dp: Int, group: Int) = (maxOf(dc, dp) + group - 1) / group
    }

    private fun soNgay(start: String, end: String) =
        runCatching { java.time.temporal.ChronoUnit.DAYS.between(LocalDate.parse(start), LocalDate.parse(end)).toInt() + 1 }.getOrDefault(1).coerceIn(1, 400)

    /** Một đơn ảo (mã, POS, giờ) theo số thứ tự: cùng tham số thì ra cùng đơn. */
    private fun posOf(i: Int, posIds: String) = posIds.split(',').firstOrNull { it.isNotEmpty() } ?: Pos.order[i % Pos.order.size]
    private fun gio(t: String, i: Int) = "${t}T${(1 + i % 12).toString().padStart(2, '0')}:${(i * 7 % 60).toString().padStart(2, '0')}:00Z"

    private fun caNhan(th: String, bp: String, t: String): JSONObject? {
        if (!Regex("\\d{4}-\\d{2}").matches(th)) return null
        val so = when (bp) {
            "cskh" -> o("boPhan" to "cskh", "thang" to th, "start" to "$th-01", "end" to t,
                "kpi" to o("mucTieu" to 15_000_000, "denNay" to 13_500_000, "phanTram" to 65), "doanhThu" to 9_800_000, "donChot" to 27, "giaTriDon" to 363_000,
                "donHoan" to 1, "tiLeHoan" to 3.7, "donHuy" to 0, "tiLeHuy" to 0, "cuocGoi" to 46, "khongNgheMay" to 8, "ghiChu" to 38,
                "khachDangCam" to 120, "khachChuaGhiChu" to 7, "khachQua20Ngay" to 2, "khachCanGoiLai" to 9)
            "mkt" -> o("boPhan" to "mkt", "thang" to th, "start" to "$th-01", "end" to t,
                "kpi" to o("mucTieu" to 30_000_000, "denNay" to 27_000_000, "phanTram" to 72), "dtNew" to 21_500_000, "donNew" to 74, "soVe" to 212,
                "chiPhi" to 6_200_000, "roas" to 3.5, "chiPhiMoiSo" to 29_000, "donMkt" to 74, "donCskhChot" to 21, "tiLeCskhChotDon" to 28.4, "tiLeCskhChotDoanhThu" to 30.1)
            else -> o("boPhan" to "sale", "thang" to th, "start" to "$th-01", "end" to t,
                "cach" to o("doanhThu" to "Doanh thu đơn chốt theo ngày tạo đơn, chỉ đơn của bạn.", "tiLeChot" to "Đơn chốt chia số được chia."),
                "kpi" to o("mucTieu" to 18_000_000, "denNay" to 16_200_000, "phanTram" to 69),
                "doanhThu" to 12_400_000, "donChot" to 31, "giaTriDon" to 400_000, "soDuocChia" to 84, "tiLeChot" to 36.9, "kpiTiLeChot" to 40,
                "donHoan" to 2, "tiLeHoan" to 6.5, "donHuy" to 1, "tiLeHuy" to 3.2)
        }
        return o("userId" to "demo", "soThang" to so)
    }

    private fun top(bp: String, team: Boolean, start: String, end: String): JSONObject? {
        val (ten, so, toi, tong) = when (bp) {
            "mkt" -> Quad(listOf("MKT Mẫu 2", "MKT Mẫu 5", "MKT Mẫu 1", "MKT Mẫu 4", "MKT Mẫu 3"), listOf(34_000_000, 27_300_000, 21_500_000, 18_900_000, 15_200_000), 2, 9)
            "cskh" -> Quad(listOf("CSKH Mẫu 4", "CSKH Mẫu 8", "CSKH Mẫu 2", "CSKH Mẫu 6", "CSKH Mẫu 1"), listOf(14_600_000, 12_900_000, 11_000_000, 10_200_000, 9_800_000), 4, 14)
            "sale" -> Quad(listOf("NV Mẫu 7", "NV Mẫu 3", "NV Mẫu 9", "NV Mẫu 2", "NV Mẫu 1"), listOf(19_200_000, 17_800_000, 16_100_000, 14_000_000, 12_400_000), 4, 18)
            else -> return null
        }
        val dong = ten.indices.map { i -> o("hang" to i + 1, "ten" to ten[i], "minh" to (i == toi), "so" to o("doanhThu" to so[i], "don" to 40 - i * 3)) }
        return if (team) o("boPhan" to bp, "caBang" to true, "chiSo" to "doanhThu", "ten" to "Doanh thu", "donVi" to "tien", "start" to start, "end" to end, "dong" to a(dong), "minh" to dong[toi], "soNguoi" to 5)
        else o("boPhan" to bp, "caBang" to false, "chiSo" to "doanhThu", "ten" to if (bp == "mkt") "DT New" else "Doanh thu", "donVi" to "tien",
            "cach" to if (bp == "mkt") "Xếp theo DT New trong kỳ (số ảo)." else "Xếp theo doanh thu đơn chốt trong kỳ (số ảo).", "toiThieu" to 0,
            "start" to start, "end" to end, "dong" to a(dong.take(3)), "minh" to dong[toi], "soNguoi" to tong)
    }
    private data class Quad(val a: List<String>, val b: List<Int>, val c: Int, val d: Int)

    private fun ship(orders: Double, net: Double, ret: Double, retNet: Double) =
        o("orders" to orders, "net" to net, "returned" to ret, "returnedNet" to retNet,
            "rateOrders" to if (orders > 0) ret / orders * 100 else null, "rateNet" to if (net > 0) retNet / net * 100 else null)

    private fun sections(k: (Double) -> Double, start: String, end: String, saleNv: List<Nv>, cskhNv: List<Nv>): JSONObject {
        // Sale, CSKH: cộng đúng các dòng của bảng từng người (cùng người ảo, cùng phạm vi), để ô đầu trang khớp dòng Tổng của bảng.
        val sale = saleNv.map { so(it, k) }; val cskh = cskhNv.map { so(it, k) }
        val sOrders = sale.sumOf { it.closed }; val sCreated = sale.sumOf { it.created }; val sNet = sale.sumOf { it.net }
        val cOrders = cskh.sumOf { it.closed }; val cNet = cskh.sumOf { it.net }
        val selfOrders = Math.round(cOrders * 2 / 3.0).toDouble(); val selfNet = Math.round(cNet * 2 / 3.0).toDouble()
        return o(
            "sale" to o("orders" to sOrders, "net" to sNet, "created" to sCreated, "closedNow" to sOrders, "rate" to if (sCreated > 0) sOrders / sCreated * 100 else null),
            "cskh" to o("orders" to cOrders, "net" to cNet, "aov" to if (cOrders > 0) cNet / cOrders else null, "self" to o("orders" to selfOrders, "net" to selfNet), "fromMkt" to o("orders" to cOrders - selfOrders, "net" to cNet - selfNet)),
            "mkt" to o("orders" to k(14.0), "net" to k(5_400_000.0), "newNet" to k(4_300_000.0), "aov" to 385_000, "cost" to k(1_740_000.0), "created" to k(52.0), "closedNow" to k(14.0), "rate" to 26.9),
            "shipping" to o("total" to ship(k(24.0), k(9_100_000.0), k(2.0), k(700_000.0)), "sale" to ship(k(16.0), k(6_200_000.0), k(1.0), k(380_000.0)),
                "cskh" to ship(k(8.0), k(2_900_000.0), k(1.0), k(320_000.0)), "other" to ship(0.0, 0.0, 0.0, 0.0)),
            "definitions" to o("Sale" to "Đơn chốt của người có hậu tố SALE, theo ngày tạo đơn (số ảo).", "CSKH" to "Đơn chốt của người có hậu tố CSKH (số ảo).", "MKT" to "Đơn có Marketer, chốt = đã xác nhận (số ảo)."),
            "syncedAt" to "${end}T01:00:00Z", "period" to o("start" to start, "end" to end), "sentBasis" to "sent", "productSegment" to "all",
        )
    }

    /** Số tham chiếu Pancake ảo theo POS: kỳ này và kỳ trước (đã cắt cùng giờ). */
    private fun pancakeRef(k: (Double) -> Double, posIds: String): JSONObject {
        val ids = posIds.split(',').filter { it.isNotEmpty() }.ifEmpty { Pos.order }
        fun part(f: Double): JSONObject {
            fun b(x: Double) = o("orders" to k(9.0 * f * x), "sales" to k(4_100_000.0 * f * x), "revenue" to k(3_800_000.0 * f * x), "profit" to null, "quantity" to k(14.0 * f * x))
            return o("total" to b(1.0), "online" to b(0.7), "counter" to b(0.3), "returned" to o("quantity" to k(1.0 * f)))
        }
        fun rows(f: Double) = a(ids.mapIndexed { i, id -> o("posId" to id, "source" to "pancake", "pancake" to part(f * (1.0 + 0.25 * (i % 3))), "web" to null) })
        return o("current" to rows(1.0), "previous" to rows(0.88), "prevCutoff" to true)
    }

    /** Tổng quan POS ảo: doanh thu chốt mỗi POS = doanh thu thẻ xanh (pancakeRef) để bấm số ra đúng số. */
    private fun reportOverview(k: (Double) -> Double, posIds: String, start: String, end: String): JSONObject {
        val ids = posIds.split(',').filter { it.isNotEmpty() }.ifEmpty { Pos.order }
        fun tot(rows: List<JSONObject>): JSONObject {
            val net = rows.sumOf { it.getDouble("closedNet") }; val closed = rows.sumOf { it.getDouble("closedOrders") }; val orders = rows.sumOf { it.getDouble("orders") }
            fun g(x: Double) = o("orders" to Math.round(orders * x).toDouble())
            return o("orders" to orders, "closedOrders" to closed, "closedNet" to net, "customers" to Math.round(orders * 0.9).toDouble(), "closedCustomers" to Math.round(closed * 0.95).toDouble(),
                "groups" to o("new" to g(0.2), "confirmed" to g(0.25), "shipping" to g(0.2), "delivered" to g(0.25), "cancelled" to g(0.07), "returned" to g(0.03)))
        }
        fun rows(f: Double) = ids.mapIndexed { i, id -> val x = f * (1.0 + 0.25 * (i % 3))
            o("posId" to id, "closedNet" to k(3_800_000.0 * x), "closedOrders" to k(9.0 * x), "orders" to k(22.0 * x)) }
        val cur = rows(1.0); val prev = rows(0.88)
        val d0 = java.time.LocalDate.parse(start); val d1 = java.time.LocalDate.parse(end)
        val days = generateSequence(d0) { it.plusDays(1) }.takeWhile { !it.isAfter(d1) }.toList().takeLast(31)
        val net = cur.sumOf { it.getDouble("closedNet") }
        val series = a(days.mapIndexed { i, d -> o("bucket" to d.toString(), "closedNet" to Math.round(net / days.size * (0.8 + 0.4 * ((i * 7) % 5) / 4.0)).toDouble()) })
        return o("current" to o("total" to tot(cur), "byPos" to a(cur), "series" to series, "reconcile" to null), "compare" to o("total" to tot(prev)), "syncedAt" to null)
    }

    /** Một ngày theo giờ (ca "day") ảo: đơn chốt mỗi giờ; hôm nay chỉ có số tới giờ hiện tại. */
    private fun shiftDay(date: String, today: String, posK: Double): JSONObject {
        val isToday = date == today
        val now = java.time.LocalTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).hour
        val seed = if (isToday) 1.0 else 0.9
        val hourly = (8..21).map { h ->
            val on = !isToday || h <= now
            val closed = if (on) Math.round((2 + (h * 7) % 5) * seed * posK).toDouble() else 0.0
            o("hour" to "%02d:00".format(h), "received" to if (on) closed * 3 else 0.0, "closed" to closed)
        }
        val closed = hourly.sumOf { it.getDouble("closed") }; val received = hourly.sumOf { it.getDouble("received") }
        return o("shift" to "day", "date" to date, "isToday" to isToday, "total" to o("received" to received, "closed" to closed, "rate" to if (received > 0) closed / received * 100 else null), "hourly" to a(hourly))
    }

    private fun vdLine(key: String, label: String, k: (Double) -> Double, f: Double): JSONObject {
        val sent = k(12.0 * f); val ret = Math.round(sent * 0.075).toDouble(); val closed = k(15.0 * f); val failed = k(1.0 * f)
        return o("key" to key, "label" to label, "closed" to closed, "closedNet" to k(5_200_000.0 * f), "confirmed" to k(13.0 * f), "waiting" to k(1.0 * f),
            "failed" to failed, "cancelledAfter" to 0, "sent" to sent, "sentNet" to k(4_600_000.0 * f), "delivered" to k(8.0 * f), "returned" to ret,
            "returnedNet" to ret * 380_000, "confirmRate" to 86.7, "failRate" to if (closed > 0) failed / closed * 100 else null,
            "returnRate" to if (sent > 0) ret / sent * 100 else null, "returnRateNet" to if (sent > 0) ret / sent * 100 else null)
    }

    private fun vanDon(k: (Double) -> Double, start: String, end: String) = o(
        "total" to vdLine("total", "Tổng", k, 2.0),
        "sellerDepts" to a(vdLine("sale", "Sale", k, 1.3), vdLine("cskh", "CSKH", k, 0.7)),
        "confirmers" to a((1..4).map { vdLine("c$it", "Vận đơn Mẫu $it", k, 0.5) }),
        "reasons" to a(o("reason" to "Khách không nghe máy", "n" to k(1.0)), o("reason" to "Khách hẹn gọi lại", "n" to k(0.5))),
        "syncedAt" to "${end}T01:00:00Z", "period" to o("start" to start, "end" to end), "sentBasis" to "sent",
    )

    private fun mktRow(name: String, team: String, k: (Double) -> Double, f: Double): JSONObject {
        val created = k(14.0 * f); val confirmed = k(4.0 * f); val net = k(1_500_000.0 * f)
        return o("marketerId" to "m-" + name.takeLast(1), "marketerName" to name, "marketingTeamId" to team.takeLast(1), "marketingTeamName" to team,
            "orders" to confirmed, "phones" to k(13.0 * f), "net" to net, "createdOrders" to created, "createdPhones" to k(13.0 * f),
            "confirmedOrders" to confirmed, "confirmationRate" to if (created > 0) confirmed / created * 100 else null, "shippedOrders" to k(3.0 * f),
            "deliveredOrders" to k(2.0 * f), "deliveryRate" to 66.7, "returnedOrders" to 0, "cancelledOrders" to 0, "refundNet" to 0, "netAfterRefund" to net,
            // Việc 11: bốn trường của bảng Xếp hạng marketer web (Số về, Đơn New, Kho XN), số ảo.
            "createdNewPhones" to k(10.0 * f), "newConfirmed" to confirmed, "newWhConfirmed" to Math.round(confirmed * 0.7).toDouble(),
            "newOrders" to confirmed, "newNet" to net * 0.8, "cskhNet" to net * 0.2, "averageOrder" to if (confirmed > 0) net / confirmed else null,
            "revenuePerPhone" to net / maxOf(1.0, k(13.0 * f)))
    }

    private fun marketing(k: (Double) -> Double): JSONObject {
        val rows = listOf(mktRow("MKT Mẫu 2", "Team MKT A", k, 1.4), mktRow("MKT Mẫu 1", "Team MKT A", k, 1.0), mktRow("MKT Mẫu 3", "Team MKT B", k, 0.8))
        return o("summary" to mktRow("Tất cả", "", k, 3.2), "byMarketer" to a(rows),
            "byTeam" to a(mktRow("Team MKT A", "Team MKT A", k, 2.4).apply { remove("marketerName") }, mktRow("Team MKT B", "Team MKT B", k, 0.8).apply { remove("marketerName") }),
            "definitions" to o("net" to "Doanh thu đơn có Marketer, đã xác nhận (số ảo)."))
    }

    private fun callsAo(k: (Double) -> Double, people: List<Nv>, start: String, end: String): JSONObject = o("period" to o("start" to start, "end" to end, "days" to a(start)),
        "staff" to a(people.mapIndexed { i, n -> o("authorId" to n.id, "name" to n.ten, "department" to "CSKH", "notes" to k(12.0 - i * 3), "customers" to k(9.0 - i * 2),
            "assigned" to 40 - i * 5, "orders" to so(n, k).closed, "net" to so(n, k).net, "activeDays" to 1) }))

    // 01/01/2027: "Cần note" ảo như web (lib/reports/can-note.ts): chưa note hoặc quá 20 ngày, và từng mua kháng sinh (khách ảo 1, 2, 3).
    // summary.can, can từng người, canNote=1 (total) và cskh-badge over20 cùng đếm bằng careCan, nên luôn bằng nhau.
    private fun careDsn(i: Int): Double? = if (i == 1) null else 30.0 - i * 4
    private fun careCan(i: Int): Boolean = i <= 3 && (careDsn(i)?.let { it >= CanNote.HAN_NGAY } ?: true)
    private fun careNguoi(people: List<Nv>, i: Int) = people.getOrNull(i % maxOf(1, people.size))
    private fun careSoCan(people: List<Nv>) = (1..6).count { careCan(it) }

    private fun careAo(people: List<Nv>, canNote: Boolean = false): JSONObject {
        val ids = (1..6).filter { !canNote || careCan(it) }
        val can = careSoCan(people)
        return o("total" to (if (canNote) can else 12), "canNote" to canNote,
            "summary" to o("total" to (if (canNote) can else 12), "buyers" to 8, "closedNet" to 3_200_000, "over20" to 3, "neverNoted" to 2, "can" to can),
            "staff" to a(people.map { n -> o("id" to n.id, "name" to n.ten, "assigned" to 4, "over20" to 1, "neverNoted" to 0,
                "can" to (1..6).count { careCan(it) && careNguoi(people, it)?.id == n.id }) }),
            "rows" to a(ids.map { i -> o("id" to "care-$i", "posId" to Pos.order[i % Pos.order.size], "posName" to Pos.name(Pos.order[i % Pos.order.size]), "name" to "Khách Mẫu $i",
                "phone" to DemoVdt.soAo(i), "daysSinceNote" to careDsn(i), "assignedName" to careNguoi(people, i)?.ten, "succeedOrders" to 1, "purchased" to 380_000) }))
    }

    private fun staffTable(k: (Double) -> Double, people: List<Nv>, team: String, start: String, end: String, staffId: String?, packed: Boolean, posIds: String): JSONObject {
        val rows = people.map { n ->
            val x = so(n, k)
            o("sellerId" to n.id, "name" to n.ten, "department" to n.team, "created" to x.created, "createdClosed" to x.closed, "closed" to x.closed,
                "closedNet" to x.net, "closeRate" to if (x.created > 0) x.closed / x.created * 100 else null, "aov" to n.gia, "packed" to x.packed,
                "packedRate" to if (x.closed > 0) x.packed / x.closed * 100 else null, "confirmedNotPacked" to x.closed - x.packed, "cancelledBeforePack" to 0,
                "waiting" to 0, "closedFromCreated" to x.closed, "closedFromEarlier" to 0, "createdOpen" to x.created - x.closed)
        }
        fun sum(key: String) = rows.sumOf { it.optDouble(key, 0.0) }
        val res = o("period" to o("start" to start, "end" to end), "team" to team, "staff" to a(rows),
            "definitions" to o("closed" to "Đơn chốt trong kỳ theo ngày tạo đơn (số ảo).", "packed" to "Đơn đã vào Đang đóng hàng (số ảo)."),
            "staffTotal" to o("people" to rows.size, "created" to sum("created"), "createdClosed" to sum("createdClosed"), "closed" to sum("closed"),
                "closedNet" to sum("closedNet"), "closeRate" to sum("closed") / maxOf(1.0, sum("created")) * 100, "aov" to sum("closedNet") / maxOf(1.0, sum("closed")),
                "packed" to sum("packed"), "packedRate" to sum("packed") / maxOf(1.0, sum("closed")) * 100))
        // Bấm số của một người: trả đủ từng đơn, số dòng bằng đúng con số vừa bấm (như iPhone).
        val nv = people.firstOrNull { it.id == staffId }
        if (nv != null) {
            val x = so(nv, k); val n = (if (packed) x.packed else x.closed).toInt()
            res.put("orders", a((0 until n).map { i ->
                o("id" to "demo:${nv.id}:$i", "source_order_id" to "MT${5000 + i}", "pos_id" to posOf(i, posIds), "posName" to Pos.name(posOf(i, posIds)),
                    "created_at" to gio(start, i), "first_confirmed_at" to gio(end, i), "net" to nv.gia, "products" to a(if (i % 3 == 0) "Gentadox" else "SK + GK"))
            }))
        }
        return res
    }

    /** Kỳ so theo cách so (như máy chủ): lùi n kỳ, cùng thứ n tuần trước, cùng ngày n tháng trước, cùng kỳ n năm trước, tự chọn. */
    private fun kySo(mode: String, step: Int, start: String, end: String, cs: String?, ce: String?): Pair<String, String>? {
        val a = runCatching { LocalDate.parse(start) }.getOrNull() ?: return null
        val b = runCatching { LocalDate.parse(end) }.getOrNull() ?: return null
        val len = soNgay(start, end).toLong()
        return when (mode) {
            "custom" -> { val x = runCatching { LocalDate.parse(cs) }.getOrNull() ?: return null; val y = runCatching { LocalDate.parse(ce) }.getOrNull() ?: return null; if (x > y) null else x.toString() to y.toString() }
            "weekday" -> a.minusWeeks(step.toLong()).toString() to b.minusWeeks(step.toLong()).toString()
            "monthday" -> a.minusMonths(step.toLong()).toString() to b.minusMonths(step.toLong()).toString()
            "year" -> a.minusYears(step.toLong()).toString() to b.minusYears(step.toLong()).toString()
            else -> a.minusDays(len * step).toString() to b.minusDays(len * step).toString()
        }
    }

    private fun staffCompare(people: List<Nv>, q: Map<String, String>, start: String, end: String, posK: Double): JSONObject? {
        val mode = q["mode"] ?: "previous"
        val step = q["step"]?.toIntOrNull() ?: 1
        val (ps, pe) = kySo(mode, step, start, end, q["cstart"], q["cend"]) ?: return null
        val dc = soNgay(start, end); val dp = soNgay(ps, pe)
        val kc = { n: Double -> Math.round(n * dc * posK).toDouble() }
        val kp = { n: Double -> Math.round(n * dp * posK * 0.85).toDouble() }
        fun cell(x: So) = o("closed" to x.closed, "closedNet" to x.net, "created" to x.created, "createdClosed" to x.closed, "closeRate" to if (x.created > 0) x.closed / x.created * 100 else null)
        // Như máy chủ (lib/reports/staff-compare-report.ts): mỗi ngày của kỳ một điểm, kỳ dài hơn 31 ngày thì gộp `group` ngày một điểm.
        // Điểm sau ngày cuối của kỳ ngắn hơn là null (kỳ này đến hôm nay, kỳ so đủ tháng).
        val group = DemoChart.group(dc, dp)
        val len = DemoChart.len(dc, dp, group)
        fun day(n: Nv, i: Int, f: Double) = Math.round(n.chot * posK * f * (1 + ((i % 3) - 1) * 0.2)).toDouble()
        fun days(i: Int, total: Int) = (i * group until minOf(total, (i + 1) * group))
        fun chart(people: List<Nv>): JSONObject {
            fun side(f: Double, total: Int): JSONArray { var cum = 0.0; var cumNet = 0.0
                return a((0 until len).map { i -> val ds = days(i, total); if (ds.isEmpty()) null else {
                    val c = ds.sumOf { d -> people.sumOf { day(it, d, f) } }; val net = ds.sumOf { d -> people.sumOf { day(it, d, f) * it.gia } }
                    val cr = ds.count() * people.sumOf { Math.round(it.chia * posK * f).toDouble() }
                    cum += c; cumNet += net; o("closed" to c, "closedNet" to net, "closeRate" to if (cr > 0) minOf(100.0, c / cr * 100) else null, "cumClosed" to cum, "cumClosedNet" to cumNet) } }) }
            return o("len" to len, "current" to side(1.0, dc), "previous" to side(0.85, dp))
        }
        fun series(people: List<Nv>, f: Double, total: Int) = a((0 until len).mapNotNull { i -> val ds = days(i, total); if (ds.isEmpty()) null else
            a(ds.sumOf { d -> people.sumOf { day(it, d, f) } }, ds.sumOf { d -> people.sumOf { day(it, d, f) * it.gia } }) })
        fun rates(people: List<Nv>, f: Double, total: Int) = a((0 until len).mapNotNull { i -> val ds = days(i, total); if (ds.isEmpty()) null else {
            val c = ds.sumOf { d -> people.sumOf { day(it, d, f) } }; val cr = ds.count() * people.sumOf { Math.round(it.chia * posK * f).toDouble() }; if (cr > 0) minOf(100.0, c / cr * 100) else 0.0 } })
        fun tong(xs: List<So>) = So(xs.sumOf { it.created }, xs.sumOf { it.closed }, xs.sumOf { it.net }, 0.0)
        val cur = tong(people.map { so(it, kc) }); val prev = tong(people.map { so(it, kp) })
        return o("mode" to mode, "step" to step, "bucket" to "day", "group" to group, "period" to o("start" to start, "end" to end), "compare" to o("start" to ps, "end" to pe),
            "current" to o("total" to cell(cur)), "previous" to o("total" to cell(prev)),
            "staff" to a(people.map { n -> o("sellerId" to n.id, "current" to cell(so(n, kc)), "previous" to cell(so(n, kp)),
                "series" to o("current" to series(listOf(n), 1.0, dc), "previous" to series(listOf(n), 0.85, dp)),
                "seriesRate" to o("current" to rates(listOf(n), 1.0, dc), "previous" to rates(listOf(n), 0.85, dp)), "chart" to chart(listOf(n))) }),
            "rowsTotal" to o("current" to cell(cur), "previous" to cell(prev), "series" to o("current" to series(people, 1.0, dc), "previous" to series(people, 0.85, dp)),
                "seriesRate" to o("current" to rates(people, 1.0, dc), "previous" to rates(people, 0.85, dp))),
            "chart" to chart(people))
    }

    private fun staffDetail(k: (Double) -> Double, sellerId: String, start: String, end: String, t: String, posIds: String): JSONObject? {
        val n = NV.firstOrNull { it.id == sellerId } ?: return null
        val x = so(n, k); val px = so(n, k, 0.85)
        val open = x.created - x.closed; val huy = Math.round(open * 0.25).toDouble(); val moi = open - huy
        fun sum(s: So) = o("orders" to s.created, "closedOrders" to s.closed, "closedNet" to s.net, "averageOrder" to if (s.closed > 0) s.net / s.closed else null,
            "assignedOrders" to s.created, "assignedHidden" to false, "rate" to if (s.created > 0) s.closed / s.created * 100 else null, "rateTop" to s.closed, "rateDen" to s.created,
            "createdPhones" to Math.round(s.created * 0.9).toDouble(), "assignedPhones" to Math.round(s.created * 0.9).toDouble())
        val moi1 = Math.ceil(moi * 0.6)
        val reasons = listOf(Triple("Khách không nghe máy", "tag", moi1 to huy), Triple("Khách hẹn gọi lại", "note", (moi - moi1) to 0.0)).filter { it.third.first + it.third.second > 0 }
        val shown = minOf(open.toInt(), 30)
        val orders = (0 until shown).map { i ->
            val cancelled = i < huy.toInt()
            o("id" to "demo:${n.id}:m$i", "orderId" to "MT${7000 + i}", "posId" to posOf(i, posIds), "posName" to Pos.name(posOf(i, posIds)), "phone" to null,
                "at" to gio(t, i), "statusCode" to if (cancelled) 6 else 0, "statusName" to if (cancelled) "Đã hủy" else "Mới", "group" to if (cancelled) "cancelled" else "new",
                "reason" to if (cancelled || i % 5 != 4) "Khách không nghe máy" else "Khách hẹn gọi lại", "reasonKind" to "tag", "tags" to a("Gọi lại"),
                "note" to "Giao giờ hành chính (ghi chú ảo)", "marketerName" to "MKT Mẫu ${i % 3 + 1}", "net" to n.gia)
        }
        return o("person" to o("sellerId" to n.id, "name" to n.ten, "department" to n.team), "rateBase" to "created", "assignedVisible" to true,
            "summary" to sum(x), "previousSummary" to sum(px), "base" to o("kind" to "created", "total" to x.created, "closed" to x.closed, "open" to open),
            "statuses" to a(o("key" to "closed", "label" to "Đã chốt", "n" to x.closed, "closed" to true), o("key" to "new", "label" to "Mới", "n" to moi, "closed" to false),
                o("key" to "cancelled", "label" to "Đã hủy", "n" to huy, "closed" to false)),
            "reasons" to a(reasons.map { (r, kind, c) -> o("reason" to r, "kind" to kind, "n" to c.first + c.second, "byStatus" to o("new" to c.first, "cancelled" to c.second)) }),
            "reasonsPartial" to false, "otherTags" to a(o("tag" to "Gọi lại", "n" to open)), "orders" to a(orders), "hasMore" to (open > shown),
            "definitions" to o("closed" to "Đơn chốt theo ngày tạo đơn (số ảo).", "reasons" to "Lý do lấy từ thẻ và ghi chú trên đơn (số ảo)."))
    }

    // ---------- Vận đơn theo người (VanDonChiTiet.swift): đơn chuyển đi, đã nhận, đang giao, hoàn, đơn đã lên ----------
    private class VdP(val ma: String, val ten: String, val len: Double, val lenChuyen: Double, val chuyen: Double, val nhan: Double, val giao: Double, val hoan: Double, val gia: Double)
    private fun vdP(ma: String, ten: String, k: (Double) -> Double, base: Double, hoanTi: Double, gia: Double): VdP {
        val len = k(base); val chuyen = k(base * 0.9); val nhan = Math.round(chuyen * 0.6).toDouble(); val hoan = Math.round(chuyen * hoanTi).toDouble()
        return VdP(ma, ten, len, minOf(len, Math.round(len * 0.85).toDouble()), chuyen, nhan, chuyen - nhan - hoan, hoan, gia)
    }
    private fun vdKhoi(k: (Double) -> Double): List<Triple<String, String, List<VdP>>> = listOf(
        // NV Mẫu 3 hoàn cao (≥7%) để thấy tô đỏ.
        Triple("sale", "Sale", nvTeam("sale").map { vdP(it.id, it.ten, k, it.chot, if (it.id == "emp-demo-3") 0.09 else 0.03, it.gia) }),
        Triple("cskh", "CSKH", nvTeam("cskh").map { vdP(it.id, it.ten, k, it.chot, 0.03, it.gia) }),
        Triple("mkt", "MKT", listOf(1.4 to 2, 1.0 to 1, 0.8 to 3).map { (f, i) -> vdP("m-$i", "MKT Mẫu $i", k, 2.0 * f, 0.04, 380_000.0) }),
    )
    private fun vdSoJson(ma: String?, ten: String?, xs: List<VdP>): JSONObject {
        fun c(don: Double, tien: Double) = o("don" to don, "tien" to tien)
        fun r(a: Double, b: Double) = if (b > 0) a / b * 100 else null
        val len = xs.sumOf { it.len }; val lc = xs.sumOf { it.lenChuyen }; val ch = xs.sumOf { it.chuyen }; val nh = xs.sumOf { it.nhan }; val gi = xs.sumOf { it.giao }; val ho = xs.sumOf { it.hoan }
        val chT = xs.sumOf { it.chuyen * it.gia }; val nhT = xs.sumOf { it.nhan * it.gia }; val giT = xs.sumOf { it.giao * it.gia }; val hoT = xs.sumOf { it.hoan * it.gia }
        val lenT = xs.sumOf { it.len * it.gia }; val lcT = xs.sumOf { it.lenChuyen * it.gia }
        return o("ma" to ma, "ten" to ten, "chuyenDi" to c(ch, chT), "daNhan" to c(nh, nhT), "dangGiao" to c(gi, giT), "hoan" to c(ho, hoT), "daLen" to c(len, lenT), "daLenDaChuyen" to c(lc, lcT),
            "tiLe" to o("daNhan" to o("don" to r(nh, ch), "tien" to r(nhT, chT)), "dangGiao" to o("don" to r(gi, ch), "tien" to r(giT, chT)),
                "hoan" to o("don" to r(ho, ch), "tien" to r(hoT, chT)), "daChuyen" to o("don" to r(lc, len), "tien" to r(lcT, lenT))))
    }
    private fun vdct(k: (Double) -> Double, start: String, end: String) = o(
        "ky" to o("start" to start, "end" to end), "theoNgayGui" to true, "guiUocTinh" to null,
        "ngoai" to vdSoJson(null, null, listOf(vdP("ngoai", "", k, 0.3, 0.0, 300_000.0))),
        "khoi" to a(vdKhoi(k).map { (ma, ten, xs) -> o("ma" to ma, "ten" to ten, "tong" to vdSoJson(null, null, xs), "nguoi" to a(xs.map { vdSoJson(it.ma, it.ten, listOf(it)) })) }),
    )
    private fun vdctDon(k: (Double) -> Double, q: Map<String, String>, t: String): JSONObject? {
        val cot = q["cot"] ?: return null
        if (VdctChu.cot.none { it.ma == cot }) return null
        val khoi = vdKhoi(k).firstOrNull { it.first == q["bp"] } ?: return null
        val xs = q["nguoi"]?.takeIf { it.isNotEmpty() }?.let { id -> khoi.third.filter { it.ma == id } } ?: khoi.third
        val tong = xs.sumOf { when (cot) { "chuyenDi" -> it.chuyen; "daNhan" -> it.nhan; "dangGiao" -> it.giao; "hoan" -> it.hoan; "daLen" -> it.len; else -> it.lenChuyen } }
        val off = q["offset"]?.toIntOrNull()?.coerceAtLeast(0) ?: 0
        val status = when (cot) { "daNhan" -> "Đã nhận"; "dangGiao" -> "Đang giao"; "hoan" -> "Đang hoàn"; "daLen" -> "Đã xác nhận"; else -> "Đã gửi hàng" }
        val gia = xs.firstOrNull()?.gia ?: 380_000.0
        return o("tong" to tong, "don" to a((off until minOf(tong.toInt(), off + 50)).map { i ->
            o("id" to "demo:vd:$cot:$i", "orderId" to "MT${8000 + i}", "pos" to Pos.short(Pos.order[i % Pos.order.size]), "nguoi" to (xs.getOrNull(i % xs.size)?.ten ?: ""),
                "status" to status, "tien" to gia, "luc" to gio(t, i))
        }))
    }

    // ---------- Vận đơn S3 (VanDonTabView.swift): theo hãng vận chuyển ----------
    private val HANG = listOf("VTP" to 0.4, "SPX" to 0.25, "J&T" to 0.15, "GHN" to 0.1, "GHTK" to 0.05)
    private fun hangRows(total: Double): JSONObject {
        var left = total
        val rows = (HANG.map { (c, f) -> val n = Math.round(total * f).toDouble().coerceAtMost(left); left -= n; c to n } + ("Khác" to left)).map { (c, n) ->
            val ret = Math.round(n * if (c == "J&T") 0.1 else 0.05).toDouble(); val del = Math.round(n * 0.6).toDouble()
            o("carrier" to c, "orders" to n, "shipping" to n - ret - del, "delivered" to del, "returned" to ret, "cancelled" to 0, "net" to n * 380_000)
        }
        fun sum(key: String) = rows.sumOf { it.optDouble(key, 0.0) }
        return o("rows" to a(rows), "total" to o("carrier" to "Tổng", "orders" to sum("orders"), "shipping" to sum("shipping"), "delivered" to sum("delivered"),
            "returned" to sum("returned"), "cancelled" to 0, "net" to sum("net")))
    }
    private fun vanDonS3(k: (Double) -> Double, start: String, end: String, t: String, posK: Double): JSONObject {
        val ms = t.take(8) + "01"
        val km = { n: Double -> Math.round(n * soNgay(ms, t) * posK).toDouble() }
        val month = hangRows(km(24.0)); val period = hangRows(k(24.0))
        val khac = period.getJSONArray("rows").getJSONObject(5).optDouble("orders", 0.0)
        return o("luc" to "${t}T01:00:00Z", "today" to t, "monthStart" to ms, "period" to o("start" to start, "end" to end),
            "sentToday" to o("day" to t, "until" to "${t}T10:00:00Z", "today" to Math.round(24 * posK).toDouble(), "yesterday" to Math.round(22 * posK).toDouble(), "carriers" to a()),
            "monthByPos" to o("rows" to a(), "total" to o("name" to "Tổng", "sale" to 0, "cskh" to 0, "other" to 0, "total" to month.getJSONObject("total").optDouble("orders"), "net" to month.getJSONObject("total").optDouble("net")), "other" to a()),
            "monthCarriers" to month, "periodCarriers" to period, "saleMonth" to o("packed" to km(14.0), "returned" to km(0.6), "cancelled" to km(0.3)),
            "otherPartners" to if (khac > 0) a(o("name" to "Đối tác giao Mẫu", "orders" to khac)) else a())
    }

    /** Trang riêng một hãng (CarrierDetailView): tổng của hãng, theo POS, theo ngày (tối đa 14 ngày cuối kỳ). */
    private fun hangChiTiet(k: (Double) -> Double, carrier: String, start: String, end: String, posIds: String, t: String): JSONObject {
        fun row(c: String, tong: Double): JSONObject = hangRows(tong).getJSONArray("rows").let { arr -> (0 until arr.length()).map { arr.getJSONObject(it) }.firstOrNull { it.optString("carrier") == c } }
            ?: o("carrier" to c, "orders" to 0, "shipping" to 0, "delivered" to 0, "returned" to 0, "cancelled" to 0, "net" to 0)
        val sum = row(carrier, k(24.0))
        val pos = if (posIds.isEmpty()) Pos.order else posIds.split(',').filter { it.isNotEmpty() }
        val w = listOf(0.3, 0.25, 0.18, 0.12, 0.1, 0.05)
        val byPos = pos.mapIndexed { i, id ->
            val f = if (pos.size == 1) 1.0 else w.getOrElse(i) { 0.05 }
            val n = Math.round(sum.optDouble("orders", 0.0) * f).toDouble()
            val del = Math.round(n * 0.6).toDouble(); val ret = Math.round(n * 0.05).toDouble()
            o("posId" to id, "posName" to Pos.name(id), "orders" to n, "shipping" to n - del - ret, "delivered" to del, "returned" to ret, "cancelled" to 0, "net" to n * 380_000)
        }.filter { it.optDouble("orders") > 0 }
        val a0 = runCatching { java.time.LocalDate.parse(start) }.getOrNull(); val b0 = runCatching { java.time.LocalDate.parse(end) }.getOrNull()
        val days = if (a0 == null || b0 == null || b0 < a0) emptyList() else (0..minOf(13L, java.time.temporal.ChronoUnit.DAYS.between(a0, b0))).map { b0.minusDays(it).toString() }
        val byDay = days.mapIndexed { i, d ->
            val r = row(carrier, 24.0 + (i % 3) * 2); r.put("day", d); r.remove("carrier"); r
        }.filter { it.optDouble("orders") > 0 }
        return o("carrier" to carrier, "period" to o("start" to start, "end" to end), "summary" to sum, "byDay" to a(byDay), "byPos" to a(byPos),
            "otherPartners" to if (carrier == "Khác" && sum.optDouble("orders") > 0) a(o("name" to "Đối tác giao Mẫu", "orders" to sum.optDouble("orders"))) else a(), "luc" to "${t}T01:00:00Z")
    }

    /** /api/marketing/analytics: số chung và từng sản phẩm của sheet chi phí; `product` lọc đúng một sản phẩm ("" = chưa ghi sản phẩm). */
    private val MKT_SP = listOf(Triple("Sản phẩm Mẫu A", true, 0.5), Triple("Sản phẩm Mẫu B", true, 0.35), Triple("", false, 0.15))
    private fun mktSo(k: (Double) -> Double, f: Double) = o("net" to k(5_400_000.0 * f), "closed" to k(14.0 * f), "roas" to 3.1, "cost" to k(1_740_000.0 * f), "costPerLead" to 29_000,
        "costPerClosed" to 124_000, "phones" to k(60.0 * f), "orders" to k(52.0 * f), "coveredNet" to k(5_400_000.0 * f),
        "newNet" to k(3_500_000.0 * f), "cskhNet" to k(1_620_000.0 * f), "otherNet" to k(280_000.0 * f))
    /** Ba marketer ảo trong hai team (MKT Mẫu 1–3), cùng tên với khối Đơn MKT do CSKH chốt. */
    private val MKT_NGUOI = listOf(Triple("m-1", "A", 0.45), Triple("m-2", "A", 0.35), Triple("m-3", "B", 0.2))
    /** /api/marketing/analytics đủ như iPhone MarketingView: kỳ, kỳ trước, mốc, từng marketer, team, sản phẩm; lọc marketer / team / sản phẩm. */
    private fun mktAnalytics(k: (Double) -> Double, product: String?, start: String, end: String, marketerId: String?, teamId: String?): JSONObject {
        val fSp = product?.let { p -> MKT_SP.firstOrNull { it.first == p }?.third ?: 0.0 } ?: 1.0
        val fNg = marketerId?.let { id -> MKT_NGUOI.firstOrNull { it.first == id }?.third ?: 0.0 }
            ?: teamId?.let { t -> MKT_NGUOI.filter { it.second == t }.sumOf { it.third } } ?: 1.0
        val f = fSp * fNg
        val d0 = runCatching { LocalDate.parse(start) }.getOrNull(); val d1 = runCatching { LocalDate.parse(end) }.getOrNull()
        val days = if (d0 == null || d1 == null || d1 < d0) emptyList() else generateSequence(d0) { it.plusDays(1) }.takeWhile { !it.isAfter(d1) }.toList().takeLast(31)
        val len = days.size.coerceAtLeast(1)
        val prev0 = d0?.minusDays(len.toLong()); val prev1 = d0?.minusDays(1)
        val timeline = days.mapIndexed { i, d -> mktSo(k, f / len * (0.7 + 0.6 * ((i * 5) % 7) / 6.0)).put("key", d.toString()) }
        val people = MKT_NGUOI.map { (id, tm, w) -> mktSo(k, fSp * w).put("id", id).put("name", "MKT Mẫu ${id.takeLast(1)}").put("teamId", tm)
            .put("picked", teamId == null || teamId == tm).put("prevNet", k(4_800_000.0 * w)) }
        val teams = MKT_NGUOI.groupBy { it.second }.map { (tm, xs) -> mktSo(k, fSp * xs.sumOf { it.third }).put("id", tm).put("name", "Team MKT $tm").put("people", xs.size).put("prevNet", 0) }
        return o("period" to o("start" to start, "end" to end), "previous" to o("start" to (prev0?.toString() ?: start), "end" to (prev1?.toString() ?: end)),
            "bucket" to "day", "filters" to o("marketerName" to marketerId?.let { "MKT Mẫu ${it.takeLast(1)}" }, "teamName" to teamId?.let { "Team MKT $it" }),
            "current" to mktSo(k, f), "prev" to mktSo(k, f * 0.88), "timeline" to a(timeline), "people" to a(people), "teams" to a(teams),
            "products" to a(MKT_SP.map { (p, linked, w) -> mktSo(k, w * fNg).put("product", p).put("linked", linked).put("matched", if (linked) a("Mẫu ${p.takeLast(1)}") else a()) }))
    }

    // ---------- Đơn MKT do CSKH chốt (MktCskh.swift) ----------
    private class MkD(val row: String, val id: String, val name: String, val team: String?, val orders: Double, val cskh: Double, val sale: Double, val other: Double)
    private fun mkNguoi(k: (Double) -> Double) = listOf(Triple("2", "A", 1.4), Triple("1", "A", 1.0), Triple("3", "B", 0.8)).map { (i, tm, f) ->
        val orders = k(4.0 * f); val cskh = Math.round(orders * 0.3).toDouble(); val other = if (i == "3") Math.round(orders * 0.1).toDouble() else 0.0
        MkD("m:m-$i", "m-$i", "MKT Mẫu $i", "Team MKT $tm", orders, cskh, orders - cskh - other, other)
    }
    private fun mkGop(row: String, id: String, name: String, xs: List<MkD>) = MkD(row, id, name, null, xs.sumOf { it.orders }, xs.sumOf { it.cskh }, xs.sumOf { it.sale }, xs.sumOf { it.other })
    private fun mkJson(d: MkD): JSONObject {
        val g = 380_000.0
        return o("row" to d.row, "id" to d.id, "name" to d.name, "teamName" to d.team, "orders" to d.orders, "net" to d.orders * g, "cskhOrders" to d.cskh, "cskhNet" to d.cskh * g,
            "saleOrders" to d.sale, "saleNet" to d.sale * g, "otherOrders" to d.other, "otherNet" to d.other * g,
            "cskhOrderRate" to if (d.orders > 0) d.cskh / d.orders * 100 else null, "cskhNetRate" to if (d.orders > 0) d.cskh / d.orders * 100 else null)
    }
    private fun mkSp(k: (Double) -> Double): List<JSONObject> = listOf(Triple("gentadox", "Gentadox", 0.6), Triple("sk-gk", "SK + GK", 0.5)).map { (key, name, f) ->
        val all = mkNguoi(k); val orders = Math.round(all.sumOf { it.orders } * f).toDouble(); val cskh = Math.round(all.sumOf { it.cskh } * f).toDouble()
        o("key" to key, "name" to name, "orders" to orders, "quantity" to orders * 2, "lineTotal" to orders * 300_000, "cskhOrders" to cskh, "cskhQuantity" to cskh * 2,
            "cskhLineTotal" to cskh * 300_000, "cskhOrderRate" to if (orders > 0) cskh / orders * 100 else null)
    }
    private fun mktCskh(k: (Double) -> Double, row: String, start: String, end: String): JSONObject {
        val ng = mkNguoi(k)
        val teams = ng.groupBy { it.team!! }.map { (tm, xs) -> mkGop("t:${tm.takeLast(1)}", tm.takeLast(1), tm, xs) }
        val qua = Math.round(ng.sumOf { it.cskh } * 0.2).toDouble()
        return o("period" to o("start" to start, "end" to end), "basis" to "created", "limited" to false, "row" to row, "total" to mkJson(mkGop("all", "all", "Tất cả", ng)),
            "teams" to a(teams.map { mkJson(it) }), "marketers" to a(ng.map { mkJson(it) }), "products" to a(mkSp(k)),
            "gifts" to o("key" to "qua", "name" to "Quà tặng", "orders" to qua * 2, "cskhOrders" to qua, "cskhQuantity" to qua, "cskhOrderRate" to 50.0),
            "definitions" to o("chot" to "Đơn có Marketer đã xác nhận lần đầu trong kỳ, theo ngày tạo đơn (số ảo)."))
    }
    private fun mktDon(k: (Double) -> Double, q: Map<String, String>, t: String): JSONObject? {
        val cell = q["cell"] ?: return null
        val row = q["row"] ?: "all"
        val ng = mkNguoi(k)
        val d = when { row.startsWith("m:") -> ng.firstOrNull { it.row == row }; row.startsWith("t:") -> mkGop(row, "", "", ng.filter { it.team?.takeLast(1) == row.drop(2) }); else -> mkGop("all", "", "", ng) } ?: mkGop(row, "", "", emptyList())
        // Việc 11 (1/1): bốn ô Xếp hạng MKT lấy đúng số của dòng marketer trong /api/reports/marketing ảo, để danh sách khớp số trên thẻ.
        val mr = if (row.startsWith("m:")) marketing(k).getJSONArray("byMarketer").let { arr -> (0 until arr.length()).map { arr.getJSONObject(it) }.firstOrNull { it.optString("marketerId") == row.drop(2) } } else null
        if (cell == "ve") {
            // Việc 11: ô Số ĐT về ra danh sách số điện thoại (số ảo, đã che).
            val n = mr?.optDouble("createdNewPhones")?.toInt() ?: Math.round(d.orders * 2.5).toInt()
            return o("cell" to cell, "kind" to "phones", "count" to n, "money" to 0, "truncated" to false, "limit" to 200, "orders" to a(),
                "phones" to a((0 until n).map { i -> o("phone" to "09xx xxx ${200 + i}", "firstAt" to gio(t, i), "seller" to "NV Mẫu ${i % 3 + 1}", "orders" to 1, "closed" to (i % 3 == 0)) }))
        }
        var n = when (cell) { "chot" -> d.orders; "chotCskh" -> d.cskh; "chotSale" -> d.sale; "chotKhac" -> d.other
            "new", "dt" -> mr?.optDouble("newConfirmed") ?: d.sale; "xnKho" -> mr?.optDouble("newWhConfirmed") ?: Math.round(d.sale * 0.7).toDouble(); else -> return null }
        val tongNew = if (mr != null && (cell == "new" || cell == "dt")) mr.optDouble("newNet") else null
        q["sp"]?.let { sp -> n = if (sp == "qua") Math.round(d.cskh * 0.2).toDouble() else Math.round(n * if (sp == "gentadox") 0.6 else 0.5).toDouble() }
        val limit = 200; val shown = minOf(n.toInt(), limit)
        val seller = when (cell) { "chotCskh" -> "CSKH Mẫu"; "chotSale" -> "NV Mẫu"; "chotKhac" -> "Người bán khác Mẫu"; else -> "NV Mẫu" }
        val moiDon = tongNew?.let { if (n > 0) it / n else 0.0 } ?: 380_000.0
        return o("count" to n, "money" to (tongNew ?: n * 380_000), "truncated" to (n > limit), "limit" to limit, "orders" to a((0 until shown).map { i ->
            o("id" to "demo:mk:$i", "orderId" to "MT${9000 + i}", "pos" to Pos.short(Pos.order[i % Pos.order.size]), "createdAt" to gio(t, i), "closedAt" to gio(t, i + 1),
                "customer" to "Khách Mẫu ${i + 1}", "items" to a(o("name" to if (i % 2 == 0) "Gentadox" else "SK + GK", "qty" to 1 + i % 2)),
                "seller" to "$seller ${i % 3 + 1}", "status" to if (i % 9 == 8) "Hoàn" else "Đã xác nhận", "bad" to (i % 9 == 8), "net" to moiDon)
        }))
    }

    // ---------- Danh sách đơn /api/raw/orders: số dòng khớp con số vừa bấm ----------
    private fun rawOrders(k: (Double) -> Double, q: Map<String, String>, t: String): JSONObject {
        val seller = NV.firstOrNull { it.id == q["sellerId"] }
        val marketer = mkNguoi(k).firstOrNull { it.id == q["marketerId"] }
        val n = when {
            seller != null -> so(seller, k).let { if ((q["group"] ?: "") == "closed") it.closed else it.created }.toInt()
            marketer != null -> marketer.orders.toInt()
            else -> 8
        }
        val page = q["page"]?.toIntOrNull()?.coerceAtLeast(1) ?: 1; val size = 50
        val pos = q["posIds"] ?: ""
        val rows = ((page - 1) * size until minOf(n, page * size)).map { i ->
            val id = posOf(i, pos)
            o("id" to "$id:MT${9010 + i}", "orderId" to "MT${9010 + i}", "statusName" to "Đã xác nhận", "statusCode" to 1, "net" to (seller?.gia ?: (350_000.0 + i % 8 * 20_000)),
                "customer" to "Khách Mẫu ${i + 1}", "posId" to id, "sellerName" to (seller?.ten ?: "NV Mẫu ${i % 4 + 1}"), "marketerName" to marketer?.name, "createdAt" to gio(t, i))
        }
        return o("orders" to a(rows), "page" to page, "hasMore" to (n > page * size))
    }

    /** Hồ sơ khách ảo (Api.customer, 02/01/2027): đủ trường CustomerScreen đọc (stats, profile, orders, phoneRef, maskedPhone).
     *  Số đuôi 111 / 222 là Khách Mẫu 1 / 2 của voucher điện tử ảo (DemoVdt), có phoneRef để nút "Tạo voucher" tạo được ngay.
     *  Số khác: khách ảo không có phoneRef (app tự tìm lại theo số, không ra thì để người dùng chọn). */
    fun customerDetail(posId: String, phone: String, today: LocalDate): JSONObject {
        val kh = DemoVdt.khachTheoSo(phone)
        val duoi = phone.filter { it.isDigit() }.takeLast(3)
        val ten = kh?.second ?: duoi.takeIf { it.length == 3 && it.all { c -> c == it[0] } }?.let { "Khách Mẫu ${it[0]}" } ?: "Khách Mẫu"
        val pos = posId.ifEmpty { Pos.order[0] }
        fun ngay(n: Long, gio: Int) = "${today.minusDays(n)}T${gio.toString().padStart(2, '0')}:15:00Z"
        val don = listOf(Triple("MT9301", 45L, 3), Triple("MT9302", 20L, 3), Triple("MT9303", 2L, 1)).mapIndexed { i, (code, n, st) ->
            o("id" to "$pos:$code", "sourceOrderId" to code, "posId" to pos, "createdAt" to ngay(n, 2 + i), "net" to 380_000 + i * 20_000,
                "statusCode" to st, "statusName" to if (st == 3) "Đã nhận" else "Đã xác nhận", "successRank" to if (st == 3) i + 1 else null,
                "items" to a(o("name" to "Sản phẩm mẫu", "quantity" to 1)), "note" to if (i == 0) "Đơn ảo của bản thử." else null)
        }.reversed()
        return o("posId" to pos, "posName" to Pos.name(pos), "phone" to phone, "phoneRef" to kh?.first, "maskedPhone" to (kh?.third ?: "090•••$duoi"),
            "stats" to o("name" to ten, "orders" to 3, "closedOrders" to 3, "successOrders" to 2, "successNet" to 780_000, "averageOrder" to 390_000,
                "returnedOrders" to 0, "cancelledOrders" to 0, "sellerName" to "CSKH Mẫu 1", "firstOrderAt" to ngay(45, 2)),
            "profile" to o("address" to "Địa chỉ mẫu", "province" to "Tỉnh mẫu", "customerSince" to ngay(45, 2), "marketers" to a("MKT Mẫu 1"),
                "sources" to a("Nguồn mẫu"), "tags" to a("Khách mẫu"), "notes" to a("Ghi chú ảo của bản thử.")),
            "orders" to a(don))
    }

    private fun orderDetail(id: String, t: String): JSONObject {
        val code = id.substringAfterLast(':').ifEmpty { "MT0000" }
        val pos = Pos.order.firstOrNull { id.startsWith(it) } ?: Pos.order[0]
        return o("id" to id, "orderId" to code, "posId" to pos, "posName" to Pos.name(pos), "statusName" to "Đã xác nhận", "statusCode" to 1,
            "gross" to 420_000, "discount" to 20_000, "net" to 400_000, "items" to a(o("name" to "Gentadox (sản phẩm mẫu)", "quantity" to 1, "price" to 420_000)),
            "customer" to "Khách Mẫu", "sellerName" to "NV Mẫu 1", "marketerName" to "MKT Mẫu 1", "createdAt" to "${t}T02:00:00Z", "firstConfirmedAt" to "${t}T03:00:00Z",
            "note" to "Đơn ảo của bản thử, không phải đơn thật.")
    }
}

/**
 * Số ảo voucher điện tử (02/01/2027): danh sách, tạo, huỷ, kiểm kèm khách đang mua, dùng / vẫn dùng, gỡ dùng nhầm, lịch sử.
 * Repo công khai: mã "AO27-…", tên "Khách Mẫu", số đã che. Mức giảm ảo, không phải chương trình thật. Ảnh hai mặt do app tự vẽ (DemoVdtAnh).
 * Giữ trạng thái trong bộ nhớ của lần chạy. Gọi từ DemoDot4 (cùng chỗ số ảo voucher giấy).
 */
object DemoVdt {
    private fun o(vararg p: Pair<String, Any?>): JSONObject = JSONObject().apply { p.forEach { (k, v) -> put(k, v ?: JSONObject.NULL) } }
    private fun a(list: List<Any?>): JSONArray = JSONArray().apply { list.forEach { put(it ?: JSONObject.NULL) } }
    const val HOM_NAY = "2027-01-02"
    const val DAU = "AO27-"
    private class Kh(val ref: String, val ten: String, val sdt: String, val pos: String, val tenPos: String)
    private val KH = listOf(Kh("ref-ao-1", "Khách Mẫu 1", "090•••111", "pos-a", "Cửa hàng mẫu A"), Kh("ref-ao-2", "Khách Mẫu 2", "090•••222", "pos-b", "Cửa hàng mẫu B"))
    private class V(val to: String, val ma: String, val khRef: String?, val khach: String, val sdt: String, val tenPos: String, var tt: String, val ngay: String, val gio: String,
                    var saiKhach: Boolean = false, var don: String? = null, val ai: String = "CSKH Mẫu 1", val ngoaiTeam: Boolean = false)
    private val MUC = listOf(o("tu" to 500_000, "tuHon" to false, "den" to 1_000_000, "denHet" to false, "giam" to 20_000), o("tu" to 1_000_000, "tuHon" to false, "den" to null, "denHet" to false, "giam" to 60_000))
    private val MA_MOI = listOf("M5V3KQ", "P8W2RN", "T6Y4HX", "C9D3FG", "W7X2KP", "Q4R8ZN")
    private val ds = mutableListOf<V>()
    private val su = mutableMapOf<String, MutableList<JSONObject>>()
    private var tat = false

    fun reset() = synchronized(ds) {
        ds.clear(); su.clear(); tat = false
        ds += V("1-1", "${DAU}Q3M8VT", "ref-ao-1", "Khách Mẫu 1", "090•••111", "Cửa hàng mẫu A", "chua_dung", HOM_NAY, "09:05")
        ds += V("1-2", "${DAU}H3N8WX", null, "Khách Mẫu 3", "090•••333", "Cửa hàng mẫu A", "da_dung", "2027-01-01", "15:20", saiKhach = true, don = "5002")
        ds += V("1-3", "${DAU}R4T9YZ", null, "Khách Mẫu 4", "090•••444", "Cửa hàng mẫu B", "huy", "2027-01-01", "11:40")
        ds += V("1-4", "${DAU}B6C5DE", null, "Khách Mẫu 5", "090•••555", "Cửa hàng mẫu B", "qua_han", "2026-12-20", "08:30", ai = "CSKH Mẫu 2", ngoaiTeam = true)
        ds.forEach { ghi(it, "tao", "Tạo voucher điện tử", "tot", null) }
        ghi(ds[1], "kiem", "Kiểm mã sai khách", "xau", "Cấp cho Khách Mẫu 3, khách đang mua Khách Mẫu 2")
        ghi(ds[1], "dung", "Vẫn dùng khi sai khách", "xau", "Đơn 5002")
        ghi(ds[2], "huy", "Huỷ voucher", "xau", null)
    }
    init { reset() }

    /** Số ảo đầy đủ (chỉ để mở hồ sơ khách trong bản thử): 1 → "0900000111", 2 → "0900000222". Đuôi khớp số che ở trên. */
    fun soAo(i: Int) = "0900000" + "$i".repeat(3).takeLast(3)
    /** Khách ảo theo số (đuôi 3 chữ số, như ô tìm khách): (ref, tên, số che), hoặc null. */
    fun khachTheoSo(phone: String): Triple<String, String, String>? {
        val duoi = phone.filter { it.isDigit() }.takeLast(3)
        if (duoi.length < 3) return null
        return KH.firstOrNull { it.sdt.endsWith(duoi) }?.let { Triple(it.ref, it.ten, it.sdt) }
    }
    private fun chuTon(role: String) = role == "owner"
    private fun ghi(v: V, viec: String, nhan: String, mau: String, chiTiet: String?) {
        val l = su.getOrPut(v.to) { mutableListOf() }
        l += o("id" to l.size + 1, "ngay" to HOM_NAY, "gio" to "10:%02d".format(10 + l.size), "viec" to viec, "nhan" to nhan, "ai" to "CSKH Mẫu 1",
            "khach" to v.khach, "sdt" to v.sdt, "don" to v.don, "chiTiet" to chiTiet, "mau" to mau)
    }
    private fun an(v: V, role: String) = v.ngoaiTeam && !chuTon(role)
    private fun dong(v: V, role: String): JSONObject {
        val che = an(v, role)
        return o("to" to v.to, "bo" to 1, "loai" to "Cảm ơn khách (mẫu)", "ma" to v.ma, "tt" to v.tt, "tu" to HOM_NAY, "han" to "2027-01-31",
            "khach" to if (che) null else v.khach, "sdt" to if (che) null else v.sdt, "tenPos" to v.tenPos, "ai" to if (che) null else v.ai, "ngay" to v.ngay, "gio" to v.gio,
            "saiKhach" to v.saiKhach, "don" to v.don, "choDon" to false, "huyDuoc" to (v.tt == "chua_dung" || v.tt == "chua_toi"), "goDuoc" to (v.tt == "da_dung"), "coAnh" to (v.tt != "huy"))
    }
    private fun tong() = o("tao" to ds.size, "chuaDung" to ds.count { it.tt == "chua_dung" || it.tt == "chua_toi" }, "daDung" to ds.count { it.tt == "da_dung" },
        "saiKhach" to ds.count { it.saiKhach }, "quaHan" to ds.count { it.tt == "qua_han" }, "huy" to ds.count { it.tt == "huy" })
    private fun loai() = o("id" to 1, "ten" to "Cảm ơn khách (mẫu)", "dau" to DAU, "tu" to HOM_NAY, "han" to "2027-01-31", "qua" to "", "coForm" to true, "tt" to "dang", "muc" to a(MUC))

    /** Mã điện tử ảo: chữ từ QR, gõ tay 6 ký tự, có hoặc không có đầu "AO27-". */
    private fun tim(raw: String): V? { val d = DemoDot4.duoi(raw); return if (d.length == 6) ds.firstOrNull { it.ma.endsWith(d) } else null }
    fun laMa(raw: String) = synchronized(ds) { tim(raw) != null }

    fun respond(role: String, p: String, method: String, b: JSONObject): DemoData.Reply? = synchronized(ds) {
        fun ok(x: Any) = DemoData.Reply(200, x.toString())
        when (p) {
            VdtPaths.DS -> if (method == "GET") ok(o("bat" to true, "homNay" to HOM_NAY, "tao" to !tat, "sua" to chuTon(role), "loai" to a(listOf(loai())), "tong" to tong(),
                    "ds" to a(ds.sortedByDescending { it.ngay + it.gio }.map { dong(it, role) })))
                else ok(tao(role, b))
            VdtPaths.HUY -> ok(huy(b.optString("to")))
            // Ảnh số ảo do app tự vẽ; đường này chỉ để bài kiểm thấy 404 khi không có tờ.
            VdtPaths.ANH -> DemoData.Reply(404, o("error" to "Bản thử tự vẽ ảnh trên máy.").toString())
            else -> null
        }
    }

    private fun tao(role: String, b: JSONObject): JSONObject {
        val k = KH.firstOrNull { it.ref == b.optString("ref") }
            ?: return o("ok" to false, "mau" to "xau", "tieuDe" to "Chưa chọn khách", "dong" to a(listOf("Chọn khách từ ô tìm khách (số ảo).")), "voucher" to null)
        ds.firstOrNull { it.khRef == k.ref && it.tt != "huy" && it.tt != "qua_han" }?.let { cu ->
            ghi(cu, "mo_lai", "Mở lại voucher để gửi lại", "thuong", null)
            return o("ok" to true, "moi" to false, "mau" to "luu_y", "tieuDe" to "${k.ten} đã có voucher này", "dong" to a(listOf(if (cu.tt == "da_dung") "Voucher đã dùng, không gửi lại." else "Mở ảnh để gửi lại. Muốn mã mới thì huỷ mã cũ.")), "voucher" to dong(cu, role))
        }
        val n = ds.size + 1
        val v = V("dt-$n", DAU + MA_MOI[(n - 1) % MA_MOI.size], k.ref, k.ten, k.sdt, k.tenPos, "chua_dung", HOM_NAY, "10:32")
        ds += v
        ghi(v, "tao", "Tạo voucher điện tử", "tot", null)
        return o("ok" to true, "moi" to true, "mau" to "tot", "tieuDe" to "Đã tạo cho ${k.ten}", "dong" to a(emptyList()), "voucher" to dong(v, role))
    }

    private fun huy(to: String): JSONObject {
        val v = ds.firstOrNull { it.to == to } ?: return o("ok" to false, "mau" to "xau", "tieuDe" to "Không thấy voucher này", "dong" to a(emptyList()))
        if (v.tt != "chua_dung" && v.tt != "chua_toi") return o("ok" to false, "mau" to "xau", "tieuDe" to "Không huỷ được", "dong" to a(listOf("Voucher ${VdtChu.tt(v.tt).lowercase()}.")))
        v.tt = "huy"; ghi(v, "huy", "Huỷ voucher", "xau", null)
        return o("ok" to true, "mau" to "thuong", "tieuDe" to "Đã huỷ voucher", "dong" to a(listOf("Khách không dùng mã này được nữa (số ảo).")))
    }

    private fun giam(giaTri: Long?): Pair<Long?, String?> {
        if (giaTri == null) return null to null
        val m = when { giaTri >= 1_000_000 -> 60_000L; giaTri >= 500_000 -> 20_000L; else -> null }
        return m to m?.let { "Giảm ${VdtChu.tien(it.toDouble())}" }
    }

    /** Kiểm mã điện tử. Không có mã điện tử này thì null (để phần voucher giấy trả lời). */
    fun kiem(role: String, b: JSONObject): JSONObject? = synchronized(ds) {
        val v = tim(b.optString("ma")) ?: return null
        val ref = b.optString("ref").takeIf { it.isNotEmpty() }
        val giaTri = if (b.has("giaTri")) b.optLong("giaTri") else null
        val (g, cau) = giam(giaTri)
        val dung = v.tt == "chua_dung" || v.tt == "chua_toi" || v.tt == "qua_han"
        val khachDung: Boolean? = if (ref == null) null else ref == v.khRef
        val canhBao = buildList { if (khachDung == false) add("sai_khach"); if (v.tt == "qua_han") add("qua_han") }
        val cap = if (chuTon(role) || !v.ngoaiTeam) "${v.khach} · ${v.sdt}" else null
        if (khachDung == false) ghi(v, "kiem", "Kiểm mã sai khách", "xau", "Khách đang mua: ${KH.firstOrNull { it.ref == ref }?.ten ?: "khách khác"}")
        else ghi(v, "kiem", "Kiểm mã", "thuong", null)
        val (mau, tieuDe, dong) = when {
            v.tt == "da_dung" -> Triple("xau", "Đã dùng ở đơn ${v.don ?: "chờ đơn"}, ngày ${VoucherHan.hien(v.ngay)}", listOf("Mỗi mã dùng một lần."))
            v.tt == "huy" -> Triple("xau", "Voucher đã huỷ", listOf("Mã này không dùng được nữa."))
            khachDung == null -> Triple("luu_y", "Voucher điện tử: chọn khách đang mua", listOf("Cảm ơn khách (mẫu) · hạn đến hết 31/01/2027"))
            khachDung == false -> Triple("xau", "Thông tin khách hàng không đúng", listOfNotNull("Mã này cấp cho khách khác.", if (v.tt == "qua_han") "Voucher quá hạn từ ngày 01/01/2027" else null))
            v.tt == "qua_han" -> Triple("xau", "Voucher quá hạn từ ngày 01/01/2027", listOf("Vẫn dùng được nếu anh chị đồng ý."))
            else -> Triple("tot", "Đúng khách, chưa dùng", listOfNotNull(cau ?: if (giaTri != null) VdtChu.CHUA_DU_MUC else null))
        }
        return o("mau" to mau, "tieuDe" to tieuDe, "dong" to a(dong), "ma" to v.ma, "ghiChu" to null, "phatDuoc" to false, "ketQua" to if (v.tt == "da_dung") "da_dung" else if (v.tt == "huy") "da_bo" else "chua_dung",
            "to" to v.to, "dinhDuoc" to false, "goDuoc" to (v.tt == "da_dung"), "goNhac" to null, "dinh" to null,
            "dienTu" to o("khachDung" to khachDung, "canhBao" to a(canhBao), "dungDuoc" to dung, "loai" to "Cảm ơn khách (mẫu)", "qua" to "", "tu" to HOM_NAY, "han" to "2027-01-31",
                "muc" to a(MUC), "giam" to g, "cauGiam" to cau, "capCho" to if (khachDung == false) cap else null))
    }

    /** Dùng (POST /api/voucher/dinh có mã điện tử) và gỡ dùng nhầm ({ to, huy }). Không phải của phần điện tử thì null. */
    fun dinh(role: String, b: JSONObject): JSONObject? = synchronized(ds) {
        if (b.optBoolean("huy")) {
            val v = ds.firstOrNull { it.to == b.optString("to") } ?: return null
            if (v.tt != "da_dung") return o("ok" to false, "mau" to "thuong", "tieuDe" to "Voucher đang chưa dùng", "dong" to a(emptyList()), "goDuoc" to false)
            v.tt = "chua_dung"; v.don = null; v.saiKhach = false; ghi(v, "go", "Gỡ dùng nhầm", "luu_y", null)
            return o("ok" to true, "mau" to "thuong", "tieuDe" to "Đã gỡ, mã về lại chưa dùng", "dong" to a(listOf("Số ảo.")), "to" to v.to, "goDuoc" to false, "dinh" to null)
        }
        val v = tim(b.optString("ma")) ?: return null
        val k = KH.firstOrNull { it.ref == b.optString("ref") }
            ?: return o("ok" to false, "mau" to "xau", "tieuDe" to "Chọn khách đang mua", "dong" to a(emptyList()), "canSua" to "khach", "goDuoc" to false)
        if (v.tt == "da_dung" || v.tt == "huy") return o("ok" to false, "mau" to "xau", "tieuDe" to if (v.tt == "huy") "Voucher đã huỷ" else "Đã dùng ở đơn ${v.don ?: "chờ đơn"}",
            "dong" to a(listOf("Mỗi mã dùng một lần.")), "canSua" to "ma", "goDuoc" to false)
        val canhBao = buildList { if (k.ref != v.khRef) add("sai_khach"); if (v.tt == "qua_han") add("qua_han") }
        if (canhBao.isNotEmpty() && !b.optBoolean("vanDung")) return o("ok" to false, "mau" to "xau", "tieuDe" to if ("sai_khach" in canhBao) "Thông tin khách hàng không đúng" else "Voucher quá hạn từ ngày 01/01/2027",
            "dong" to a(listOf("Bấm Vẫn dùng nếu anh chị đồng ý.")), "goDuoc" to false,
            "dienTu" to o("khachDung" to (k.ref == v.khRef), "canhBao" to a(canhBao), "dungDuoc" to true, "muc" to a(MUC), "giam" to null, "cauGiam" to null, "capCho" to null))
        if (!b.has("don") && k.ref == "ref-ao-1") return o("ok" to false, "mau" to "luu_y", "tieuDe" to "Chọn đơn để dùng", "dong" to a(listOf("Khách có đơn hôm nay.")), "canSua" to "don",
            "chonDon" to a(listOf(o("id" to "pos-a:5001", "so" to "5001", "gio" to "09:15", "trangThai" to "Mới", "giaTri" to 1_250_000))), "goDuoc" to false)
        val don = if (!b.has("don") || b.isNull("don")) null else b.optString("don").substringAfterLast(':')
        v.tt = "da_dung"; v.don = don; v.saiKhach = "sai_khach" in canhBao
        ghi(v, "dung", if (v.saiKhach) "Vẫn dùng khi sai khách" else "Dùng voucher", if (v.saiKhach) "xau" else "tot",
            if (v.saiKhach) "Cấp cho ${v.khach}, khách đang mua ${k.ten}" else don?.let { "Đơn $it" } ?: "Chờ đơn")
        val (_, cau) = giam(if (b.has("giaTri")) b.optLong("giaTri") else null)
        return o("ok" to true, "mau" to "tot", "tieuDe" to "Đã dùng cho ${k.ten}", "dong" to a(listOfNotNull(cau, "Nhớ nhập tiền giảm vào đơn trên Pancake.")),
            "to" to v.to, "canSua" to null, "goDuoc" to true, "goNhac" to null,
            "dinh" to o("khach" to k.ten, "sdt" to k.sdt, "choDon" to (don == null), "don" to don, "ngay" to HOM_NAY, "gio" to "10:40", "ai" to "CSKH Mẫu 1"))
    }

    /** Lịch sử một voucher điện tử; không phải của phần điện tử thì null. */
    fun lichSu(role: String, to: String): JSONObject? = synchronized(ds) {
        val v = ds.firstOrNull { it.to == to } ?: return null
        val che = an(v, role)
        o("to" to v.to, "ma" to v.ma.dropLast(3) + "•••", "qua" to "Cảm ơn khách (mẫu)", "dong" to a((su[v.to] ?: mutableListOf()).reversed().map { e ->
            JSONObject(e.toString()).apply { if (che) { put("khach", JSONObject.NULL); put("sdt", JSONObject.NULL); put("ai", JSONObject.NULL) } } }))
    }

    /** Chữ in trên ảnh số ảo (tên khách, mã). */
    fun anh(to: String): Pair<String, String>? = synchronized(ds) { ds.firstOrNull { it.to == to }?.let { it.khach to it.ma } }
}
