package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class CuaToiTest {
    @Test fun duongDan() {
        assertEquals("/api/app/ca-nhan?so=1", CuaToiChu.caNhanSoPath(null))
        assertEquals("/api/app/ca-nhan?so=1&thang=2026-11", CuaToiChu.caNhanSoPath("2026-11"))
        assertEquals("/api/top?boPhan=sale&start=2026-12-01&end=2026-12-28&posIds=", CuaToiChu.topPath("sale", "2026-12-01", "2026-12-28", ""))
        assertEquals("/api/top?boPhan=cskh&start=a%20b&end=c&posIds=thuy-san", CuaToiChu.topPath("cskh", "a b", "c", "thuy-san"))
    }

    @Test fun thangTheoGioVietNam() {
        assertEquals("2026-12", CuaToiChu.thang(false, LocalDate.of(2026, 12, 28)))
        assertEquals("2026-11", CuaToiChu.thang(true, LocalDate.of(2026, 12, 28)))
        assertEquals("2025-12", CuaToiChu.thang(true, LocalDate.of(2026, 1, 5)))
    }

    @Test fun oSoSale() {
        val s = SoThang.from(J.parse("""{"boPhan":"sale","doanhThu":12400000,"donChot":31,"giaTriDon":400000,"soDuocChia":84,"tiLeChot":36.9,"kpiTiLeChot":40,"donHoan":2,"tiLeHoan":6.5,"donHuy":1,"tiLeHuy":3.2}"""))!!
        val o = CuaToiChu.o(s, false)
        assertEquals(listOf("Số được chia", "Đơn chốt", "Tỉ lệ chốt", "Hoàn · hủy"), o.map { it.nhan })
        assertEquals("36,9%", o[2].giaTri); assertTrue(o[2].do_); assertEquals("KPI 40,0%", o[2].dong)
        assertFalse(o[3].do_); assertEquals("2 · 1", o[3].giaTri); assertEquals("6,5% · 3,2% đơn chốt", o[3].dong)
        assertEquals("giá trị đơn 400k", o[1].dong)
        assertEquals("giá trị đơn •••", CuaToiChu.o(s, true)[1].dong)
        assertEquals("Doanh thu chốt của tôi" to 12_400_000.0, CuaToiChu.chinh(s))
    }

    @Test fun oSoCskhKhongCoTiLeChotVaHoanDo() {
        val s = SoThang.from(J.parse("""{"boPhan":"cskh","doanhThu":1,"tiLeHoan":7,"tiLeHuy":null,"cuocGoi":46,"khachCanGoiLai":9}"""))!!
        val o = CuaToiChu.o(s, false)
        assertTrue(o.none { it.nhan.contains("Tỉ lệ chốt") })
        assertEquals("Cuộc gọi (theo ghi chú Pancake)", o[0].nhan)
        assertTrue(o[3].do_); assertEquals("7,0% · – đơn chốt", o[3].dong)
        val huy = SoThang.from(J.parse("""{"boPhan":"cskh","tiLeHoan":1,"tiLeHuy":5}"""))!!
        assertTrue(CuaToiChu.o(huy, false)[3].do_)
        assertEquals("Doanh thu CSKH của tôi", CuaToiChu.chinh(s).first)
    }

    @Test fun oSoMkt() {
        val s = SoThang.from(J.parse("""{"boPhan":"mkt","dtNew":21500000,"chiPhi":6200000,"roas":3.5,"soVe":212,"chiPhiMoiSo":29000,"donNew":74,"donMkt":74,"donCskhChot":21,"tiLeCskhChotDon":28.4,"tiLeCskhChotDoanhThu":30.1}"""))!!
        val o = CuaToiChu.o(s, false)
        assertEquals("6,2\u00A0tr", o[0].giaTri); assertEquals("ROAS 3,5", o[0].dong)
        assertEquals("số chia cho Sale · 29k/số", o[1].dong)
        assertEquals("Doanh thu MKT của tôi (DT New)" to 21_500_000.0, CuaToiChu.chinh(s))
        assertTrue(CuaToiChu.o(SoThang.from(J.parse("""{"boPhan":"x"}"""))!!, false).isEmpty())
    }

    @Test fun kpi() {
        assertEquals("Chưa đặt KPI tháng.", CuaToiChu.kpiDong(SoThangKpi(null, null, null), false))
        assertEquals("KPI tháng 18\u00A0tr · đạt 69,0% · đến hôm nay cần 16,2\u00A0tr", CuaToiChu.kpiDong(SoThangKpi(18_000_000.0, 16_200_000.0, 69.0), false))
    }

    @Test fun topBang() {
        val b = TopBao.from(J.parse("""{"boPhan":"sale","caBang":false,"chiSo":"doanhThu","ten":"Doanh thu","donVi":"tien","dong":[{"hang":1,"ten":"NV Mẫu 7","so":{"doanhThu":19200000}},{"hang":2.0,"ten":"NV Mẫu 3","so":{"doanhThu":17800000}}],"minh":{"hang":5,"ten":"NV Mẫu 1","minh":true,"so":{"doanhThu":12400000}},"soNguoi":18}"""))!!
        assertEquals(2, b.dong[1].hang)
        assertEquals("19,2\u00A0tr", CuaToiChu.chu(CuaToiChu.giaTri(b.dong[0], b.chiSo), b.donVi, false))
        assertEquals("5/18 · 12,4\u00A0tr", CuaToiChu.hangCuaToi(b, false))
        assertEquals("–", CuaToiChu.chu(null, "tien", false)); assertEquals("35,5%", CuaToiChu.chu(35.5, "phan_tram", false)); assertEquals("12", CuaToiChu.chu(12.0, "so", false))
        assertEquals("chưa đủ mẫu", CuaToiChu.lyDo("chua_du_mau")); assertNull(CuaToiChu.lyDo("x"))
        val chuaXep = b.copy(minh = TopDong(null, "NV", true, J.parse("{}"), null, "chua_co_so"))
        assertEquals("chưa có số · –", CuaToiChu.hangCuaToi(chuaXep, false))
    }
}
