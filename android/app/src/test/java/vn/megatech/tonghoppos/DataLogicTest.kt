package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test

class DataLogicTest {
    @Test fun nguongDo() {
        assertTrue(Nguong.chotSaleDo(39.9)); assertFalse(Nguong.chotSaleDo(40.0)); assertFalse(Nguong.chotSaleDo(null))
        assertTrue(Nguong.hoanDo(7.0)); assertFalse(Nguong.hoanDo(6.99))
        assertTrue(Nguong.huyDo(5.0)); assertFalse(Nguong.huyDo(4.9))
        assertEquals(listOf(-1, 0, 1, 2), listOf(null, 4.9, 5.0, 7.0).map { Nguong.mucHoan(it) })
    }

    @Test fun tienGonNhuIphone() {
        assertEquals("0\u00A0đ", Fmt.shortVnd(0.0)); assertEquals("488k", Fmt.shortVnd(488_000.0)); assertEquals("1\u00A0tr", Fmt.shortVnd(999_600.0))
        assertEquals("1,45\u00A0tr", Fmt.shortVnd(1_450_000.0)); assertEquals("12,4\u00A0tr", Fmt.shortVnd(12_400_000.0))
        assertEquals("3,59\u00A0tỷ", Fmt.shortVnd(3_590_000_000.0)); assertEquals("—", Fmt.shortVnd(null)); assertEquals("-2\u00A0tr", Fmt.shortVnd(-2_000_000.0))
        assertEquals("–", Fmt.tiLe(null))
    }

    @Test fun kyNhanhVaChuPhamVi() {
        assertEquals(listOf("Hôm nay", "Hôm qua", "7 ngày", "Tháng này", "Tháng trước"), QUICK_PERIODS.map { it.title })
        val c = Period.Custom("2026-12-01", "2026-12-28")
        assertEquals("01/12–28/12/2026 · Tất cả POS", ScopeText.text(c, ""))
        assertEquals("01/12–28/12/2026 · POS Thủy sản Megatech · nhóm Gentadox", ScopeText.text(c, "thuy-san", "gentadox"))
        assertEquals("01/12–28/12/2026 · 2 POS được cấp", ScopeText.text(c, "", granted = 2))
        assertEquals("01/12–28/12/2026", ScopeText.text(c, null))
        assertTrue(ScopeText.line(Period.Today, "").startsWith("Đang xem: Hôm nay · "))
    }

    @Test fun boLocKhiBamSo() {
        val c = Period.Custom("2026-12-01", "2026-12-28")
        val vd = DrillDown.vanDon(c, "thuy-san")
        assertEquals("posIds=thuy-san&start=2026-12-01&end=2026-12-28&basis=confirmed&dem=vao-cho-xn", vd.queryString)
        assertEquals("posIds=thuy-san&start=2026-12-01&end=2026-12-28&basis=sent&dem=chuyen-di", DrillDown.chuyenDi(c, "thuy-san").queryString)
        assertEquals("posIds=&start=2026-12-01&end=2026-12-28&basis=confirmed&team=sale", DrillDown.saleClosed(c, "").queryString)
        assertEquals("posIds=&start=2026-12-01&end=2026-12-28&basis=confirmed&team=cskh&productSegment=skgk", DrillDown.cskhClosed(c, "", "skgk").queryString)
    }

    @Test fun vanDon() {
        val l = VdLine.from(J.parse("""{"key":"sale","label":"Sale","sent":20,"sentNet":5000000,"returned":2,"returnRate":10,"failRate":null}"""))
        assertEquals(20.0, l.sent, 0.0); assertEquals(10.0, l.returnRate); assertNull(l.failRate)
        assertTrue(VdBasis.short("2026-12-22", "2026-12-28", "sent")); assertFalse(VdBasis.short("2026-12-01", "2026-12-28", "sent"))
        assertFalse(VdBasis.short("2026-12-22", "2026-12-28", "closed"))
        assertEquals("/api/reports/van-don?start=a&end=b&posIds=x,y&hrTeam=t%201", DataPaths.vanDon("a", "b", listOf("x", "y"), "t 1"))
        assertEquals("/api/reports/sections?start=a&end=b&posIds=&productSegment=all", DataPaths.sections("a", "b", emptyList()))
        assertEquals("/api/reports/marketing?start=a&end=b&posIds=&basis=confirmed&stage=confirmed&marketingTeamId=__all", DataPaths.marketing("a", "b", ""))
    }

    @Test fun xepHangMarketer() {
        val rows = J.parse("""[{"marketerName":"A","net":100,"confirmationRate":null,"returnedOrders":1,"cancelledOrders":2},{"marketerName":"B","net":300,"confirmationRate":40}]""").list
        assertEquals(listOf("B", "A"), MktSort.sort(rows, MktSort.Net).map { MktSort.name(it) })
        assertEquals(listOf("B", "A"), MktSort.sort(rows, MktSort.Rate).map { MktSort.name(it) })
        assertEquals("—", MktSort.Rate.display(rows[0])); assertEquals("1 / 2", MktSort.Returned.display(rows[0])); assertEquals("•••", MktSort.Net.display(rows[0], true))
        assertEquals("0", MktSort.Created.display(rows[0]))
    }
}

class XoaTaiKhoanTest {
    @Test fun goXoa() {
        assertTrue(XoaTaiKhoan.xacNhan("XOA")); assertTrue(XoaTaiKhoan.xacNhan(" xoá ")); assertTrue(XoaTaiKhoan.xacNhan("XÓA"))
        assertFalse(XoaTaiKhoan.xacNhan("XO")); assertFalse(XoaTaiKhoan.xacNhan(""))
        val g = MeInfo.from(J.parse("""{"userId":"u","role":"staff","hasPassword":false,"providers":["google"]}"""))
        assertFalse(XoaTaiKhoan.dungMatKhau(g)); assertTrue(XoaTaiKhoan.dungMatKhau(null))
        assertTrue(XoaTaiKhoan.dungMatKhau(MeInfo.from(J.parse("""{"userId":"u","providers":["email"]}"""))))
    }
}
