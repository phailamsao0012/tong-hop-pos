package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class Dot2Test {
    private val day = LocalDate.of(2026, 12, 28)
    private fun get(path: String, role: String = "owner") = DemoData.respond(role, path, "GET", day)
    private fun j(path: String, role: String = "owner") = get(path, role).also { assertEquals(path, 200, it.code) }.let { J.parse(it.body) }
    private fun table(team: String, a: String, b: String, pos: String = "") =
        StaffTable.fromJson(j(ApiPaths.staffTablePath(a, b, if (pos.isEmpty()) emptyList() else listOf(pos), team, if (team == "cskh") "care" else "seller")).v as org.json.JSONObject)

    @Test fun oTyLeChotKhopBangTungNguoi() {
        // Mục 3: ô Tỷ lệ chốt đầu trang Sale và bảng từng người cùng phạm vi trong bản thử (Tháng, Hôm nay, có POS).
        for ((a, b, pos) in listOf(Triple("2026-12-01", "2026-12-28", ""), Triple("2026-12-28", "2026-12-28", ""), Triple("2026-12-01", "2026-12-28", "thuy-san"))) {
            val sec = j(DataPaths.sections(a, b, if (pos.isEmpty()) emptyList() else listOf(pos)))
            val sale = table("sale", a, b, pos)
            assertEquals(sale.staff.sumOf { it.created ?: 0.0 }, sec["sale"]["created"].d, 0.0)
            assertEquals(sale.staff.sumOf { it.createdClosed ?: 0.0 }, sec["sale"]["closedNow"].d, 0.0)
            assertEquals(sale.staff.sumOf { it.closed ?: 0.0 }, sec["sale"]["orders"].d, 0.0)
            assertEquals(sale.staff.sumOf { it.closedNet ?: 0.0 }, sec["sale"]["net"].d, 0.0)
            assertEquals(sale.staffTotal!!.created!!, sec["sale"]["created"].d, 0.0)
            val cskh = table("cskh", a, b, pos)
            assertEquals(cskh.staff.sumOf { it.closed ?: 0.0 }, sec["cskh"]["orders"].d, 0.0)
            assertEquals(sec["cskh"]["orders"].d, sec["cskh"]["self"]["orders"].d + sec["cskh"]["fromMkt"]["orders"].d, 0.0)
        }
    }

    @Test fun bamDonChotRaDuDon() {
        // Mục 2: "168 đơn chốt" mở ra đúng 168 đơn; đường gọi như iPhone (product-groups + staffId).
        val t = table("sale", "2026-12-01", "2026-12-28")
        val nv1 = t.staff.first { it.sellerId == "emp-demo-1" }
        assertEquals(168.0, nv1.closed!!, 0.0)
        val q = StaffOrderQuery("sale", "seller", "2026-12-01", "2026-12-28", emptyList(), "emp-demo-1")
        assertEquals("/api/reports/product-groups?start=2026-12-01&end=2026-12-28&posIds=&team=sale&dim=tag&basis=both&by=seller&staffId=emp-demo-1", ApiPaths.staffOrdersPath(q))
        val orders = StaffTable.fromJson(j(ApiPaths.staffOrdersPath(q)).v as org.json.JSONObject).orders!!
        assertEquals(168, orders.size); assertTrue(orders.all { it.id != null && it.net != null })
        val packed = StaffTable.fromJson(j(ApiPaths.staffOrdersPath(q.copy(packed = true))).v as org.json.JSONObject).orders!!
        assertEquals(nv1.packed!!.toInt(), packed.size)
        // Đơn theo người ở danh sách đơn: đủ số, chia trang 50.
        val p1 = j("/api/raw/orders?posIds=&start=2026-12-01&end=2026-12-28&basis=created&group=closed&sellerId=emp-demo-1&page=1&size=50")
        assertEquals(50, p1["orders"].size); assertTrue(p1["hasMore"].b)
        val p4 = j("/api/raw/orders?posIds=&start=2026-12-01&end=2026-12-28&basis=created&group=closed&sellerId=emp-demo-1&page=4&size=50")
        assertEquals(18, p4["orders"].size); assertFalse(p4["hasMore"].b)
    }

    @Test fun soCungKyCoSoAo() {
        val path = ApiPaths.staffComparePath("2026-12-01", "2026-12-28", emptyList(), "sale", "seller", "previous", 2)
        val c = StaffCompare.fromJson(j(path).v as org.json.JSONObject)
        assertEquals("previous", c.mode); assertEquals(2, c.step)
        assertEquals("2026-10-06", c.compare?.start); assertEquals("2026-11-02", c.compare?.end)
        val t = table("sale", "2026-12-01", "2026-12-28")
        assertEquals(t.staff.map { it.sellerId }.toSet(), c.staff.map { it.sellerId }.toSet())
        assertEquals(t.staff.sumOf { it.closed ?: 0.0 }, c.current!!.total!!.closed!!, 0.0)
        assertEquals(c.staff.sumOf { it.current!!.closed!! }, c.rowsTotal!!.current!!.closed!!, 0.0)
        // Kỳ Tháng: đủ 28 ngày (QA 28/12: trước chỉ 7 điểm 01/12–07/12).
        assertEquals(28, c.chart!!.len); assertEquals(28, c.chart!!.current.size); assertEquals(28, c.staff[0].series!!.current.size)
        assertNotNull(c.chart!!.current.last()); assertNotNull(c.chart!!.previous.last())
        val w = StaffCompare.fromJson(j(ApiPaths.staffComparePath("2026-12-28", "2026-12-28", emptyList(), "cskh", "care", "weekday", 1)).v as org.json.JSONObject)
        assertEquals("2026-12-21", w.compare?.start); assertEquals(1, w.chart!!.len)
        val cu = StaffCompare.fromJson(j(ApiPaths.staffComparePath("2026-12-01", "2026-12-28", emptyList(), "sale", "seller", "custom", 1, "2026-08-01", "2026-08-15")).v as org.json.JSONObject)
        assertEquals("custom", cu.mode); assertEquals(1, cu.step); assertEquals("2026-08-15", cu.compare?.end)
        assertEquals(400, get(ApiPaths.staffComparePath("2026-12-01", "2026-12-28", emptyList(), "sale", "seller", "custom", 1, "", "")).code)
    }

    @Test fun soCungKyDuKyVaGop() {
        // Tháng này đến 28/12, kỳ so là cả tháng 11 (30 ngày): 30 điểm, kỳ này null sau ngày 28.
        val m = StaffCompare.fromJson(j(ApiPaths.staffComparePath("2026-12-01", "2026-12-28", emptyList(), "sale", "seller", "custom", 1, "2026-11-01", "2026-11-30")).v as org.json.JSONObject)
        assertEquals(30, m.chart!!.len); assertEquals(1, m.group)
        assertNotNull(m.chart!!.current[27]); assertNull(m.chart!!.current[28]); assertNotNull(m.chart!!.previous[29])
        // Cộng dồn điểm cuối bằng tổng đơn chốt từng ngày.
        val pts = m.chart!!.current.filterNotNull()
        assertEquals(pts.sumOf { it.closed ?: 0.0 }, pts.last().cumClosed!!, 0.0)
        // Kỳ dài (90 ngày): gộp 3 ngày một điểm, không quá 31 điểm như máy chủ.
        val q = StaffCompare.fromJson(j(ApiPaths.staffComparePath("2026-09-30", "2026-12-28", emptyList(), "sale", "seller", "previous", 1)).v as org.json.JSONObject)
        assertEquals(3, q.group); assertEquals(30, q.chart!!.len)
        assertEquals(1, DemoData.DemoChart.group(31, 31)); assertEquals(2, DemoData.DemoChart.group(32, 10)); assertEquals(16, DemoData.DemoChart.len(32, 10, 2))
    }

    @Test fun teamCuaLeaderChiSoTrongTeam() {
        // QA 28/12: màn Team của leader Sale ra số cả bộ phận. Máy chủ thu theo team của leader; bản thử cũng vậy.
        assertEquals(listOf("NV Mẫu 1", "NV Mẫu 2"), DemoData.tenTrongPhamVi("lead-sale", "sale"))
        val path = ApiPaths.staffComparePath("2026-12-01", "2026-12-28", emptyList(), "sale", "seller", "previous", 1)
        val lead = StaffCompare.fromJson(j(path, "lead-sale").v as org.json.JSONObject)
        val owner = StaffCompare.fromJson(j(path).v as org.json.JSONObject)
        assertEquals(setOf("emp-demo-1", "emp-demo-2"), lead.staff.map { it.sellerId }.toSet())
        assertTrue(lead.current!!.total!!.closed!! < owner.current!!.total!!.closed!!)
        val t = StaffTable.fromJson(j(ApiPaths.staffTablePath("2026-12-01", "2026-12-28", emptyList(), "sale", "seller"), "lead-sale").v as org.json.JSONObject)
        assertEquals(t.staff.sumOf { it.closed ?: 0.0 }, lead.current!!.total!!.closed!!, 0.0)
        assertEquals(t.staff.sumOf { it.closed ?: 0.0 }, j(DataPaths.sections("2026-12-01", "2026-12-28", emptyList()), "lead-sale")["sale"]["orders"].d, 0.0)
        assertEquals(4, StaffTable.fromJson(j(ApiPaths.staffTablePath("2026-12-01", "2026-12-28", emptyList(), "sale", "seller")).v as org.json.JSONObject).staff.size)
    }

    @Test fun vanDonTheoNguoi() {
        val b = VdctBao.from(j(VdctChu.path("2026-12-01", "2026-12-28", "")))!!
        assertEquals(listOf("sale", "cskh", "mkt"), b.khoi.map { it.ma }); assertEquals(true, b.theoNgayGui)
        assertEquals(6, VdctChu.cot.size)
        assertEquals(listOf("Đơn chuyển đi", "Đã nhận", "Đang giao", "Hoàn", "Đơn đã lên", "Trong đó đã chuyển đi"), VdctChu.cot.map { it.ten })
        for (k in b.khoi) for (c in VdctChu.cot) assertEquals(k.ma + c.ma, k.nguoi.sumOf { VdctChu.cap(it, c.ma)?.don ?: 0.0 }, VdctChu.cap(k.tong!!, c.ma)!!.don!!, 0.0)
        val sale = b.khoi.first { it.ma == "sale" }
        assertTrue(VdctChu.hoanDo(sale.nguoi.first { it.ma == "emp-demo-3" })); assertFalse(VdctChu.hoanDo(sale.nguoi.first { it.ma == "emp-demo-1" }))
        assertEquals("Sale", VdctChu.tenKhoi(VdctKhoi("sale", null, null, emptyList()))); assertEquals("XY", VdctChu.tenKhoi(VdctKhoi("xy", "", null, emptyList())))
        assertTrue(VdctChu.tomTat(sale.tong!!, true).contains("•••")); assertNotNull(VdctChu.ngoai(b.ngoai)); assertNull(VdctChu.ngoai(null))
        // Bấm một số: tổng bằng con số, 50 đơn một trang.
        val nv1 = sale.nguoi.first { it.ma == "emp-demo-1" }
        val path = VdctChu.donPath("2026-12-01", "2026-12-28", "", "chuyenDi", "sale", "emp-demo-1", 0)
        assertEquals("/api/reports/van-don/chi-tiet?start=2026-12-01&end=2026-12-28&posIds=&cot=chuyenDi&bp=sale&nguoi=emp-demo-1", path)
        val d0 = VdctDonBao.from(j(path))
        assertEquals(nv1.chuyenDi!!.don!!, d0.tong!!, 0.0); assertEquals(50, d0.don.size)
        val d1 = VdctDonBao.from(j(VdctChu.donPath("2026-12-01", "2026-12-28", "", "chuyenDi", "sale", "emp-demo-1", 150)))
        assertEquals(nv1.chuyenDi!!.don!!.toInt() - 150, d1.don.size)
        assertEquals(400, get(VdctChu.donPath("2026-12-01", "2026-12-28", "", "x", "sale", null, 0)).code)
    }

    @Test fun theoHangVanChuyen() {
        val s3 = j(CarrierChu.path("2026-12-22", "2026-12-28", ""))
        val src = CarrierChu.source(s3, month = false)
        val vd = VdLine.from(j(DataPaths.vanDon("2026-12-22", "2026-12-28", emptyList()))["total"])
        assertEquals(vd.sent, CarrierChu.total(src), 0.0)
        val cards = CarrierChu.cards(src)
        assertEquals(listOf("VTP", "SPX", "J&T", "GHN", "GHTK", "Khác"), cards.map { it.carrier })
        assertEquals(vd.sent, cards.sumOf { it.orders }, 0.0)
        assertTrue(Nguong.hoanDo(CarrierChu.returnPct(cards.first { it.carrier == "J&T" })))
        assertTrue(CarrierChu.otherNote(s3).startsWith("Tên gốc trên Pancake: "))
        assertEquals("Giao Hàng Tiết Kiệm", CarrierChu.fullName("GHTK"))
        assertTrue(CarrierChu.total(CarrierChu.source(s3, month = true)) > CarrierChu.total(src))
        val q = OrderQuery("a", "b", group = "shipped", basis = "sent", dem = "chuyen-di", carrier = "J&T")
        assertEquals("posIds=&start=a&end=b&basis=sent&group=shipped&dem=chuyen-di&loc=%5B%7B%22f%22%3A%22carrier%22%2C%22m%22%3A%22in%22%2C%22v%22%3A%5B%22J%26T%22%5D%7D%5D", q.queryString)
        assertTrue(q.contextLine.contains("theo ngày chuyển đi") && q.contextLine.contains("ĐVVC J&T"))
    }

    @Test fun donMktDoCskhChot() {
        val b = MktCskhBao.from(j(MktCskhChu.path("2026-12-01", "2026-12-28", "", "all")))
        assertFalse(MktCskhChu.an(b))
        val t = b.total!!
        assertEquals(t.orders, t.cskhOrders + t.saleOrders + t.otherOrders, 0.0)
        assertEquals(t.orders, b.marketers.sumOf { it.orders }, 0.0); assertEquals(t.orders, b.teams.sumOf { it.orders }, 0.0)
        assertEquals("m:m-2", MktCskhChu.dongXem("m-2", "A")); assertEquals("t:A", MktCskhChu.dongXem(null, "A")); assertEquals("all", MktCskhChu.dongXem("", null))
        assertEquals(b.marketers.first { it.id == "m-2" }, MktCskhChu.dong(b, "m:m-2"))
        assertEquals(0.0, MktCskhChu.dong(b, "m:khong-co")!!.orders, 0.0); assertNull(MktCskhChu.dong(b, "m:khong-co")!!.cskhOrderRate)
        assertEquals(listOf("Sản phẩm"), MktCskhChu.cacMuc("m:x")); assertEquals(3, MktCskhChu.cacMuc("all").size)
        assertTrue(MktCskhChu.an(MktCskhBao(true, t, emptyList(), emptyList(), emptyList(), null, emptyMap())))
        assertTrue(MktCskhChu.an(MktCskhBao(false, null, emptyList(), emptyList(), emptyList(), null, emptyMap())))
        for (c in listOf(403, 404, 405)) assertTrue(MktCskhChu.an(ApiError("x", c)))
        assertFalse(MktCskhChu.an(ApiError("x", 500))); assertFalse(MktCskhChu.an(RuntimeException()))
        assertEquals("–", MktCskhChu.tiLe(null))
        val don = MktDonBao.from(j(MktCskhChu.donPath("2026-12-01", "2026-12-28", "", "chotCskh", "all")))
        assertEquals(t.cskhOrders, don.count!!, 0.0); assertEquals(minOf(200, t.cskhOrders.toInt()), don.orders.size)
        assertEquals("/api/reports/marketing/don?start=a&end=b&posIds=&basis=created&cell=chot&row=m%3Am-1&sp=qua", MktCskhChu.donPath("a", "b", "", "chot", "m:m-1", "qua"))
        // Đơn của một marketer (bảng xếp hạng): số dòng bằng đơn đã xác nhận của người đó.
        val m1 = j(DataPaths.marketing("2026-12-01", "2026-12-28", "", null))["byMarketer"].list.first { it["marketerId"].s == "m-1" }
        val q = OrderQuery("2026-12-01", "2026-12-28", group = "closed", basis = "created", marketerId = "m-1", mktOnly = true)
        assertTrue(q.queryString.endsWith("&marketerId=m-1&mkt=1"))
        assertEquals(m1["orders"].d, b.marketers.first { it.id == "m-1" }.orders, 0.0)
        assertEquals(minOf(50, m1["orders"].i), j("/api/raw/orders?" + q.queryString + "&page=1&size=50")["orders"].size)
    }

    @Test fun trangMotNhanVien() {
        val q = StaffDetailQuery("2026-12-01", "2026-12-28", "", "sale", "all", null, "emp-demo-1", "NV Mẫu 1", "sale")
        assertEquals("/api/reports/staff-detail?start=2026-12-01&end=2026-12-28&posIds=&team=sale&productSegment=all&sellerId=emp-demo-1", q.path)
        assertTrue(q.copy(hrTeam = "t 1").path.endsWith("&hrTeam=t%201"))
        assertEquals("posIds=&start=2026-12-01&end=2026-12-28&basis=created&group=closed&sellerId=emp-demo-1&team=sale&dem=tong-quan", q.closedOrders.queryString)
        assertEquals("posIds=&start=2026-12-01&end=2026-12-28&basis=assigned&sellerId=emp-demo-1&team=sale", q.orders("assigned", "Đơn chia").queryString)
        assertEquals("Sale", q.teamLabel); assertTrue(q.isSale)
        val d = j(q.path)
        val t = table("sale", "2026-12-01", "2026-12-28").staff.first { it.sellerId == "emp-demo-1" }
        assertEquals(t.closed!!, d["summary"]["closedOrders"].d, 0.0); assertEquals(t.created!!, d["summary"]["orders"].d, 0.0)
        assertEquals(d["base"]["open"].d, d["statuses"].list.filter { !it["closed"].b }.sumOf { it["n"].d }, 0.0)
        assertEquals(d["base"]["open"].d, d["reasons"].list.sumOf { it["n"].d }, 0.0)
        assertTrue(d["hasMore"].b); assertEquals(30, d["orders"].size)
        assertEquals(404, get(StaffDetailQuery("a", "b", "", "sale", "all", null, "khong-co", "", "").path).code)
        assertEquals("40 chốt / 100 tạo", StaffDetailChu.fraction(40.0, 100.0, false)); assertEquals("—", StaffDetailChu.fraction(null, 1.0, true))
        assertEquals("Mới 3 · Hủy 1", StaffDetailChu.counts(3.0, 1.0)); assertEquals("Hủy 1", StaffDetailChu.counts(0.0, 1.0))
        assertEquals("So kỳ trước +2,0 điểm", StaffDetailChu.delta(42.0, 40.0))
    }

    @Test fun khongCoSoThatTrongBanThu() {
        val paths = listOf(VdctChu.path("2026-12-01", "2026-12-28", ""), CarrierChu.path("2026-12-01", "2026-12-28", ""), MktCskhChu.path("2026-12-01", "2026-12-28", "", "all"),
            MktCskhChu.donPath("2026-12-01", "2026-12-28", "", "chot", "all"), StaffDetailQuery("2026-12-01", "2026-12-28", "", "sale", "all", null, "emp-demo-1", "", "").path,
            "/api/raw/orders/detail?id=sieu-vo-gao%3AMT9010")
        val all = paths.joinToString { get(it).body }
        assertFalse(Regex("\\b0\\d{9}\\b").containsMatchIn(all)); assertFalse(Regex("@").containsMatchIn(all))
    }
}
