package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class DemoDataTest {
    private val day = LocalDate.of(2026, 12, 28)
    private fun get(role: String, path: String) = DemoData.respond(role, path, "GET", day)

    @Test fun moiVaiTroCoMeDung() {
        val bars = DemoData.ROLES.associateWith { r -> MeInfo.from(J.parse(get(r, "/api/auth/me").body))!! }
        assertEquals(listOf("Của tôi", "Sale", "Khác"), PhamViTab.barItems(bars.getValue("nv-sale")).map { it.title })
        assertEquals(listOf("Của tôi", "CSKH", "Khác"), PhamViTab.barItems(bars.getValue("nv-cskh")).map { it.title })
        assertEquals(listOf("Của tôi", "MKT", "Khác"), PhamViTab.barItems(bars.getValue("nv-mkt")).map { it.title })
        assertEquals(listOf("Team", "Sale", "Vận đơn", "Khác"), PhamViTab.barItems(bars.getValue("lead-sale")).map { it.title })
        assertTrue(bars.getValue("chua-cap").manCho)
        assertEquals("owner", bars.getValue("owner").role)
    }

    @Test fun soThangVaTop() {
        val s = SoThang.from(J.parse(get("nv-cskh", "/api/app/ca-nhan?so=1&thang=2026-12").body)["soThang"])!!
        assertEquals("cskh", s.boPhan); assertEquals(4, CuaToiChu.o(s, false).size)
        assertEquals(400, get("nv-sale", "/api/app/ca-nhan?so=1&thang=12-2026").code)
        val nv = TopBao.from(J.parse(get("nv-sale", "/api/top?boPhan=sale&start=2026-12-01&end=2026-12-28&posIds=").body))!!
        assertEquals(3, nv.dong.size); assertEquals(false, nv.caBang); assertEquals("5/18 · 12,4\u00A0tr", CuaToiChu.hangCuaToi(nv, false))
        val lead = TopBao.from(J.parse(get("lead-sale", "/api/top?boPhan=sale&start=a&end=b&posIds=").body))!!
        assertEquals(true, lead.caBang); assertEquals(5, lead.dong.size)
        assertEquals(400, get("nv-sale", "/api/top?boPhan=x").code)
    }

    @Test fun soLieuVaDuongChuaCo() {
        val sec = J.parse(get("owner", "/api/reports/sections?start=2026-12-01&end=2026-12-28&posIds=&productSegment=all").body)
        assertTrue(sec["sale"]["net"].d > 0); assertEquals("sent", sec["sentBasis"].s)
        val vd = J.parse(get("owner", "/api/reports/van-don?start=2026-12-28&end=2026-12-28&posIds=").body)
        assertEquals(2, vd["sellerDepts"].size); assertTrue(VdLine.from(vd["total"]).sent > 0)
        assertEquals(3, J.parse(get("owner", "/api/reports/marketing?start=a&end=b").body)["byMarketer"].size)
        assertEquals(404, get("owner", "/api/khong-co").code)
        // Kho công khai: không có SĐT hay email thật trong số ảo.
        val all = DemoData.ROLES.joinToString { get(it, "/api/auth/me").body }
        assertFalse(Regex("0\\d{9}").containsMatchIn(all)); assertTrue(Regex("@[a-z.]+").findAll(all).all { it.value == "@megatech.test" })
    }

    @Test fun xepHangMktKhopDanhSach() {
        val d = "start=2026-12-28&end=2026-12-28&posIds=&basis=created&stage=confirmed"
        val m = J.parse(get("owner", "/api/reports/marketing?$d&marketingTeamId=__all").body)["byMarketer"].list.first { it["marketerId"].s == "m-2" }
        fun don(cell: String) = J.parse(get("owner", "/api/reports/marketing/don?$d&cell=$cell&row=m%3Am-2").body)
        assertEquals(m["createdNewPhones"].d, don("ve")["count"].d, 0.0)
        assertEquals(m["newConfirmed"].d, don("new")["count"].d, 0.0)
        assertEquals(m["newNet"].d, don("dt")["money"].d, 1.0)
        assertEquals(m["newWhConfirmed"].d, don("xnKho")["count"].d, 0.0)
    }
}
