package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test

// Số ảo, không dữ liệu thật. 29/12: chép theo iPhone bản 32.
class GiongIphoneLogicTest {
    @Test fun thanhKyBonO() {
        assertEquals(listOf("today", "week", "month", KyChon.KHAC), KyChon.nut(Period.Today).map { it.first })
        assertEquals("Khác", KyChon.nut(Period.Month).last().second)
        assertEquals("Tháng", KyChon.nut(Period.Month)[2].second)
    }

    @Test fun kyKhacGhiTenKyDangChon() {
        assertEquals(KyChon.KHAC, KyChon.ma(Period.Yesterday))
        assertEquals("Hôm qua", KyChon.nut(Period.Yesterday).last().second)
        assertEquals("90 ngày", KyChon.nut(Period.D90).last().second)
    }

    @Test fun maRaKy() {
        assertEquals(Period.Today, KyChon.tuMa("today"))
        assertEquals(Period.Week, KyChon.tuMa("week"))
        assertEquals(Period.Month, KyChon.tuMa("month"))
        assertNull(KyChon.tuMa(KyChon.KHAC))
        KyChon.khac.forEach { assertEquals(KyChon.KHAC, KyChon.ma(it)) }
    }

    @Test fun bangKhacDuKyCuaDaiChipCu() {
        // Dải chip cũ: Hôm nay, Hôm qua, 7 ngày, Tháng này, Tháng trước + 30/60/90 ngày.
        val cu = QUICK_PERIODS + listOf(Period.D30, Period.D60, Period.D90)
        val moi = listOf(Period.Today, Period.Week, Period.Month) + KyChon.khac
        assertEquals(cu.toSet(), moi.toSet())
    }

    @Test fun phamViTheXanh() {
        assertEquals("Tháng này · Mọi POS", TheXanhChu.phamVi(Period.Month, ""))
        assertEquals("Hôm nay · Thủy sản Megatech · nhóm Gentadox", TheXanhChu.phamVi(Period.Today, "thuy-san", "gentadox"))
        assertEquals("7 ngày · 2 POS được cấp", TheXanhChu.phamVi(Period.Week, "", granted = 2))
    }

    @Test fun vienVaAov() {
        assertEquals("Chốt 42,5%", TheXanhChu.vienChot(42.5))
        assertNull(TheXanhChu.vienChot(null))
        assertNull(TheXanhChu.vienChot(Double.NaN))
        assertEquals("Hoàn 7,0%", TheXanhChu.vienHoan(7.0))
        assertEquals(250.0, TheXanhChu.aov(1000.0, 4.0)!!, 0.0)
        assertNull(TheXanhChu.aov(1000.0, 0.0))
        assertEquals("12 đơn", TheXanhChu.don(12.0))
    }

    @Test fun dongChuyenSau() {
        assertEquals("Độ phủ Data được chia trong kỳ", NghiepVu.sale("batches", "Data").title)
        assertEquals(NghiepVu.Dong("pipeline", "Đơn hàng", null), NghiepVu.sale("pipeline", "Đơn hàng"))
        assertEquals("Khách ngủ đông lâu chưa mua", NghiepVu.cskh("dormant", "x").title)
        assertEquals(NghiepVu.Dong("calls", "Cuộc gọi CSKH", null), NghiepVu.cskh("calls", "Cuộc gọi CSKH"))
    }

    @Test fun theHoSo() {
        assertEquals("Nguyễn Văn A" to "NV01 · Chủ hệ thống", HoSoThe.tach("Nguyễn Văn A · NV01", "Chủ hệ thống"))
        assertEquals("Lê B" to "Giám đốc", HoSoThe.tach("Lê B", "Giám đốc"))
        assertEquals("VA", HoSoThe.chuCai("Nguyễn Văn A"))
        assertEquals("?", HoSoThe.chuCai(""))
    }
}
