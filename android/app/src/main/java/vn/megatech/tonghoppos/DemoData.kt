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

    /** Trả lời một lời gọi API bằng số ảo. Đường chưa có bản ảo: 404 (màn tự ẩn khối hoặc báo chưa tải được). */
    fun respond(role: String, path: String, method: String, today: LocalDate = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"))): Reply {
        val p = path.substringBefore('?')
        val q = query(path)
        val t = today.toString()
        val start = q["start"]?.takeIf { it.isNotEmpty() } ?: t
        val end = q["end"]?.takeIf { it.isNotEmpty() } ?: t
        val pv = phamVi(role)
        val boPhan = pv?.second?.optString("boPhan", "sale")?.ifEmpty { "sale" } ?: "sale"
        // Nhân số theo độ dài kỳ để đổi kỳ thì số đổi theo (ảo, nhất quán trong một lần xem).
        val days = runCatching { java.time.temporal.ChronoUnit.DAYS.between(LocalDate.parse(start), LocalDate.parse(end)).toInt() + 1 }.getOrDefault(1).coerceIn(1, 400)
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
            "/api/targets" -> o("targets" to a())
            "/api/app/ca-nhan" -> caNhan(q["thang"] ?: t.take(7), boPhan, t) ?: return Reply(400, o("error" to "Tháng không hợp lệ.").toString())
            "/api/top" -> top(q["boPhan"] ?: "", pv?.second?.optString("xem") == "team", start, end) ?: return Reply(400, o("error" to "Bộ phận không hợp lệ.").toString())
            "/api/reports/sections" -> sections(::k, start, end)
            "/api/marketing/analytics" -> o("current" to o("net" to k(5_400_000.0), "closed" to k(14.0), "roas" to 3.1, "cost" to k(1_740_000.0), "costPerLead" to 29_000, "costPerClosed" to 124_000, "phones" to k(60.0), "orders" to k(52.0)))
            "/api/reports/van-don" -> vanDon(::k, start, end)
            "/api/reports/marketing" -> marketing(::k)
            "/api/reports/product-groups" -> staffTable(::k, q["team"] ?: "sale", start, end)
            "/api/raw/orders" -> o("orders" to a((1..8).map { i -> o("id" to "sieu-vo-gao:MT9010$i", "orderId" to "MT9010$i", "statusName" to "Đã xác nhận", "statusCode" to 1, "net" to 350_000 + i * 20_000, "customer" to "Khách Mẫu $i", "posId" to Pos.order[i % 6], "sellerName" to "NV Mẫu ${i % 5 + 1}", "createdAt" to "${t}T0${i}:00:00Z") }), "page" to 1, "hasMore" to false)
            else -> return Reply(404, o("error" to "Bản thử chưa có số này.").toString())
        }
        return Reply(200, body.toString())
    }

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

    private fun sections(k: (Double) -> Double, start: String, end: String): JSONObject {
        val sOrders = k(18.0); val sCreated = k(52.0); val sNet = k(7_200_000.0)
        val cOrders = k(9.0); val cNet = k(3_300_000.0)
        return o(
            "sale" to o("orders" to sOrders, "net" to sNet, "created" to sCreated, "closedNow" to k(19.0), "rate" to k(19.0) / sCreated * 100),
            "cskh" to o("orders" to cOrders, "net" to cNet, "aov" to cNet / cOrders, "self" to o("orders" to k(6.0), "net" to k(2_100_000.0)), "fromMkt" to o("orders" to k(3.0), "net" to k(1_200_000.0))),
            "mkt" to o("orders" to k(14.0), "net" to k(5_400_000.0), "newNet" to k(4_300_000.0), "aov" to 385_000, "cost" to k(1_740_000.0), "created" to k(52.0), "closedNow" to k(14.0), "rate" to 26.9),
            "shipping" to o("total" to ship(k(24.0), k(9_100_000.0), k(2.0), k(700_000.0)), "sale" to ship(k(16.0), k(6_200_000.0), k(1.0), k(380_000.0)),
                "cskh" to ship(k(8.0), k(2_900_000.0), k(1.0), k(320_000.0)), "other" to ship(0.0, 0.0, 0.0, 0.0)),
            "definitions" to o("Sale" to "Đơn chốt của người có hậu tố SALE, theo ngày chốt (số ảo).", "CSKH" to "Đơn chốt của người có hậu tố CSKH (số ảo).", "MKT" to "Đơn có Marketer, chốt = đã xác nhận (số ảo)."),
            "syncedAt" to "${end}T01:00:00Z", "period" to o("start" to start, "end" to end), "sentBasis" to "sent", "productSegment" to "all",
        )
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
            "newOrders" to confirmed, "newNet" to net * 0.8, "cskhNet" to net * 0.2, "averageOrder" to if (confirmed > 0) net / confirmed else null,
            "revenuePerPhone" to net / maxOf(1.0, k(13.0 * f)))
    }

    private fun marketing(k: (Double) -> Double): JSONObject {
        val rows = listOf(mktRow("MKT Mẫu 2", "Team MKT A", k, 1.4), mktRow("MKT Mẫu 1", "Team MKT A", k, 1.0), mktRow("MKT Mẫu 3", "Team MKT B", k, 0.8))
        return o("summary" to mktRow("Tất cả", "", k, 3.2), "byMarketer" to a(rows),
            "byTeam" to a(mktRow("Team MKT A", "Team MKT A", k, 2.4).apply { remove("marketerName") }, mktRow("Team MKT B", "Team MKT B", k, 0.8).apply { remove("marketerName") }),
            "definitions" to o("net" to "Doanh thu đơn có Marketer, đã xác nhận (số ảo)."))
    }

    private fun staffTable(k: (Double) -> Double, team: String, start: String, end: String): JSONObject {
        val names = if (team == "cskh") listOf("CSKH Mẫu 1", "CSKH Mẫu 2", "CSKH Mẫu 3") else listOf("NV Mẫu 1", "NV Mẫu 2", "NV Mẫu 3", "NV Mẫu 4")
        val rows = names.mapIndexed { i, n ->
            val created = k(14.0 - i * 2); val closed = k(6.0 - i); val net = closed * 400_000
            o("sellerId" to "emp-demo-${i + 1}", "name" to n, "department" to team, "created" to created, "createdClosed" to closed, "closed" to closed,
                "closedNet" to net, "closeRate" to if (created > 0) closed / created * 100 else null, "aov" to 400_000, "packed" to closed, "packedRate" to 100,
                "confirmedNotPacked" to 0, "cancelledBeforePack" to 0, "waiting" to 0, "closedFromCreated" to closed, "closedFromEarlier" to 0, "createdOpen" to created - closed)
        }
        fun sum(key: String) = rows.sumOf { it.optDouble(key, 0.0) }
        return o("period" to o("start" to start, "end" to end), "team" to team, "staff" to a(rows),
            "definitions" to o("closed" to "Đơn chốt trong kỳ theo ngày chốt (số ảo).", "packed" to "Đơn đã vào Đang đóng hàng (số ảo)."),
            "staffTotal" to o("people" to rows.size, "created" to sum("created"), "createdClosed" to sum("createdClosed"), "closed" to sum("closed"),
                "closedNet" to sum("closedNet"), "closeRate" to sum("closed") / maxOf(1.0, sum("created")) * 100, "aov" to 400_000, "packed" to sum("packed"), "packedRate" to 100))
    }
}
