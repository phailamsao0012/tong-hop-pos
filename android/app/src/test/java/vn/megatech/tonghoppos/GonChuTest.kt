package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test

class GonChuTest {
    private fun row(id: String, ten: String, chia: Double?, chot: Double?, tien: Double?, tl: Double? = null) =
        StaffRow(id, ten, "CSKH", chia, chot, chot, tien, tl, null, null, null, null, null, null, null, null, null)

    @Test fun chuVaoNutI() {
        assertEquals("a\n\nb", GonChu.ghep("a", null, " ", "b"))
        val sale = GonChu.theXanhSale("Định nghĩa máy chủ", true, TeamScope.hero("Sale", false))
        assertTrue(sale.startsWith("Định nghĩa máy chủ")); assertTrue(sale.contains(GonChu.SALE_CACH_TINH)); assertTrue(sale.contains(GonChu.SALE_DO))
        assertTrue(sale.contains("hậu tố Sale"))
        assertFalse(GonChu.theXanhSale(null, false, "p").contains(GonChu.SALE_DO))
        assertEquals(GonChu.CSKH_CACH_TINH + "\n\np", GonChu.theXanhCskh(null, "p"))
        assertEquals("DT New = doanh thu MKT từ khách mới · Đơn lên = đơn MKT tạo trong kỳ · Giá trị TB = doanh thu ÷ đơn XN · chi phí quảng cáo chưa có số liệu",
            GonChu.mktGhiChu(true, true, true))
        assertEquals("Đơn lên = đơn MKT tạo trong kỳ · Giá trị TB = doanh thu ÷ đơn XN · chi phí quảng cáo là của mọi POS", GonChu.mktGhiChu(false, false, true))
        val vd = GonChu.theXanhVanDon("Cách tính", VdBasis.SHORT_NOTE, null)
        assertEquals("Cách tính\n\n${VdBasis.SHORT_NOTE}\n\n${GonChu.VD_CHAM}", vd)
        val bang = GonChu.bangInfo("cskh", "Hôm nay · Tất cả POS")
        assertTrue(bang.startsWith("Số từng người · Hôm nay · Tất cả POS. Chạm số để xem đơn của người đó."))
        assertTrue(bang.contains("NV chăm sóc trên đơn")); assertTrue(bang.endsWith(GonChu.BANG_CACH_TINH))
        assertTrue(GonChu.bangInfo("sale", null).startsWith("Đơn chốt trong kỳ của từng người bán"))
        assertEquals("Từng nhân viên CSKH", GonChu.tenBang("cskh")); assertEquals("Từng nhân viên Sale", GonChu.tenBang("sale"))
        assertTrue(XhMktChu.GIAI_THICH.contains("Kho XN"))
    }

    @Test fun xepHangCskh() {
        assertEquals(listOf("Nhân sự", "Đơn chốt", "TL chốt", "Doanh thu"), CskhXepHang.COT)
        val ds = listOf(row("a", "B", 4.0, 2.0, 1_000_000.0, 50.0), row("b", "A", 3.0, 3.0, 1_000_000.0), row("c", "C", 0.0, 0.0, 0.0),
            row("d", "D", 5.0, 1.0, 2_000_000.0), row("e", "E", null, null, null))
        assertEquals(listOf("d", "b", "a"), CskhXepHang.xep(ds).map { it.sellerId })
        assertEquals(10, CskhXepHang.xep((1..15).map { row("x$it", "N$it", 1.0, 1.0, it.toDouble()) }).size)
        val a = ds[0]
        assertEquals(Fmt.int(2.0), CskhXepHang.don(a)); assertEquals(Fmt.pct(50.0), CskhXepHang.tl(a))
        assertEquals(Fmt.short(1_000_000.0), CskhXepHang.tien(a, false)); assertEquals("•••", CskhXepHang.tien(a, true))
        assertEquals("—", CskhXepHang.don(ds[4])); assertEquals("—", CskhXepHang.tien(ds[4], false))
    }

    /** Số ảo của bảng xếp hạng CSKH hôm nay (cùng đường bảng từng nhân viên). */
    @Test fun demoXepHangCskh() {
        val r = DemoData.respond("owner", "/api/reports/product-groups?start=2027-01-01&end=2027-01-01&posIds=&team=cskh&by=care", "GET", java.time.LocalDate.of(2027, 1, 1))
        assertEquals(200, r.code)
        val t = StaffTable.fromJson(org.json.JSONObject(r.body))
        assertTrue(CskhXepHang.xep(t.staff).isNotEmpty())
    }

    @Test fun saleXepHangTheoKy() {
        assertEquals("Xếp hạng Sale · Tháng này", SaleXepHang.tieuDe(Period.Month))
        assertEquals("Chưa có đơn chốt Sale trong kỳ hôm nay.", SaleXepHang.rong(Period.Today))
    }
}
