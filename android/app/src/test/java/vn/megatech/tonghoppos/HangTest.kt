package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class HangTest {
    private val day = LocalDate.of(2026, 12, 28)
    private fun get(path: String, role: String = "owner") = DemoData.respond(role, path, "GET", day).let { assertEquals(it.body, 200, it.code); J.parse(it.body) }

    @Test fun duongVaDon() {
        val q = CarrierQuery("J&T", "2026-12-01", "2026-12-28", "")
        assertEquals("/api/app/van-don-s3?start=2026-12-01&end=2026-12-28&posIds=&carrier=J%26T", CarrierDetailChu.path(q))
        assertTrue(CarrierDetailChu.path(q, moi = true).endsWith("&moi=1"))
        assertEquals("J&T Express", CarrierDetailChu.ten(q)); assertEquals("01/12/2026 – 28/12/2026", CarrierDetailChu.ky(q))
        val all = CarrierDetailChu.donTatCa(q)
        assertEquals("shipped", all.group); assertEquals("sent", all.basis); assertEquals("chuyen-di", all.dem); assertEquals("J&T", all.carrier); assertEquals(emptyList<String>(), all.posIds)
        val ngay = CarrierDetailChu.donNgay(q.copy(pos = "megaroot"), CarrierDayRow("2026-12-20", 3.0, 0.0, 0.0, 0.0, 0.0, 0.0))
        assertEquals("2026-12-20", ngay.start); assertEquals("2026-12-20", ngay.end); assertEquals(listOf("megaroot"), ngay.posIds)
        assertEquals(listOf("bio-nano"), CarrierDetailChu.donPos(q, CarrierPosRow("bio-nano", null, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0), "BIO NANO").posIds)
        assertEquals(10.0, CarrierDetailChu.hoanPct(20.0, 2.0), 1e-9); assertEquals(0.0, CarrierDetailChu.hoanPct(0.0, 2.0), 1e-9)
        assertNull(CarrierDetailChu.tuLink(" ", Period.Today, "")); assertEquals("SPX", CarrierDetailChu.tuLink("SPX", Period.Today, "")!!.carrier)
    }

    @Test fun soAoTrangHang() {
        val q = CarrierQuery("VTP", "2026-12-01", "2026-12-28")
        val d = CarrierDetail.from(get(CarrierDetailChu.path(q)), "VTP")!!
        assertEquals("VTP", d.carrier); assertTrue(d.summary.orders > 0)
        assertEquals(6, d.byPos.size); assertEquals(14, d.byDay.size)
        assertTrue(d.byDay.zipWithNext().all { (a, b) -> a.day > b.day })
        assertEquals(14, CarrierDetailChu.cot(d.byDay).size); assertEquals("15/12", CarrierDetailChu.cot(d.byDay).first().first)
        // Một POS: chỉ dòng POS đó. Nhóm Khác có tên đối tác gốc.
        assertEquals(listOf("megaroot"), CarrierDetail.from(get(CarrierDetailChu.path(q.copy(pos = "megaroot"))), "VTP")!!.byPos.map { it.posId })
        assertEquals("Đối tác giao Mẫu", CarrierDetail.from(get(CarrierDetailChu.path(q.copy(carrier = "Khác"))), "Khác")!!.otherPartners.single().first)
        // Không có carrier: gói thẻ cũ, không phải trang hãng.
        assertNull(CarrierDetail.from(get(CarrierChu.path("2026-12-01", "2026-12-28", "")), "VTP"))
    }

    @Test fun mktLocSanPham() {
        assertEquals("/api/marketing/analytics?start=a&end=b&posIds=", MktSpChu.path("a", "b", "", null))
        assertEquals("/api/marketing/analytics?start=a&end=b&posIds=&product=S%E1%BA%A3n%20ph%E1%BA%A9m", MktSpChu.path("a", "b", "", "Sản phẩm"))
        assertTrue(MktSpChu.path("a", "b", "", "").endsWith("&product="))
        assertEquals("Chưa ghi sản phẩm", MktSpChu.ten("")); assertNull(MktSpChu.chon("A", "A")); assertEquals("B", MktSpChu.chon("A", "B"))
        val all = MktSpBao.from(get(MktSpChu.path("2026-12-01", "2026-12-28", "", null)))
        assertEquals(listOf("Sản phẩm Mẫu A", "Sản phẩm Mẫu B", ""), all.products.map { it.product })
        assertNotNull(MktSpChu.phu(all.products.last()).let { if (it == null) "" else null })
        val a = MktSpBao.from(get(MktSpChu.path("2026-12-01", "2026-12-28", "", "Sản phẩm Mẫu A"))).current!!
        assertTrue(a.net > 0 && a.net < all.current!!.net)
    }
}
