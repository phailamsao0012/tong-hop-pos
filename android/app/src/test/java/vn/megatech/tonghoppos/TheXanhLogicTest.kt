package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test

// Số ảo, không dữ liệu thật.
class TheXanhLogicTest {
    private fun ref(cut: Boolean?, cur: List<Pair<String, Double>>, prev: List<Pair<String, Double>>): J {
        fun pos(id: String, rev: Double, pancake: Boolean = true) =
            """{"posId":"$id","source":"${if (pancake) "pancake" else "web"}","web":{"total":{"revenue":${rev / 2}}},"pancake":${if (pancake) """{"total":{"revenue":$rev}}""" else "null"}}"""
        val c = cur.joinToString(",") { pos(it.first, it.second) }
        val p = prev.joinToString(",") { pos(it.first, it.second) }
        val cutPart = if (cut == null) "" else "\"prevCutoff\":$cut,"
        return J.parse("""{$cutPart"current":[$c],"previous":[$p]}""")
    }

    @Test fun doanhThuCongTyCongPancakeTungPos() {
        val (now, diff) = DoanhThuCongTy.tinh(ref(true, listOf("a" to 100.0, "b" to 50.0), listOf("a" to 80.0)))
        assertEquals(150.0, now, 0.0)
        assertEquals(70.0, diff!!, 0.0)
    }

    @Test fun khongCatCungGioThiKhongSo() {
        assertNull(DoanhThuCongTy.tinh(ref(false, listOf("a" to 100.0), listOf("a" to 80.0))).second)
        assertNull(DoanhThuCongTy.tinh(ref(null, listOf("a" to 100.0), listOf("a" to 80.0))).second)
        assertNull(DoanhThuCongTy.tinh(ref(true, listOf("a" to 100.0), emptyList())).second)
    }

    @Test fun thieuPancakeThiLaySoWeb() {
        val row = J.parse("""[{"posId":"x","source":"web","web":{"total":{"revenue":40}},"pancake":null}]""")
        assertEquals(40.0, DoanhThuCongTy.tong(row.list), 0.0)
    }

    @Test fun congDonVaDenGio() {
        val h = J.parse("""[{"hour":"08:00","closed":2},{"hour":"09:00","closed":3},{"hour":"10:00","closed":1}]""").list
        assertEquals(listOf(2.0, 5.0, 6.0), DoanhThuCongTy.congDon(h))
        assertEquals(2, DoanhThuCongTy.denGio(h, 9))
        assertEquals(3, DoanhThuCongTy.denGio(h, 23))
        assertEquals(0, DoanhThuCongTy.denGio(h, 7))
    }

    @Test fun chieuChenhNhuIphone() {
        assertEquals(1, chieuChenh("+1,2 tr ₫"))
        assertEquals(-1, chieuChenh("−1,2 tr ₫"))
        assertEquals(-1, chieuChenh("-3"))
        assertEquals(0, chieuChenh("+0 ₫"))
        assertEquals(0, chieuChenh("—"))
        assertTrue(DoanhThuCongTy.chenh(-1_200_000.0).startsWith("−"))
        assertTrue(DoanhThuCongTy.chenh(0.0).startsWith("+"))
    }

    @Test fun soMktUuTienDtNew() {
        val a = J.parse("""{"net":500,"newNet":300}""")
        val s = J.parse("""{"net":400,"newNet":200}""")
        assertEquals(SoMkt.Ket("DT New", 300.0, true), SoMkt.chon(a, s))
        assertEquals(SoMkt.Ket("DT New", 200.0, true), SoMkt.chon(J.parse("""{"net":500}"""), s))
        assertEquals(SoMkt.Ket("Doanh thu MKT", 500.0, false), SoMkt.chon(J.parse("""{"net":500}"""), J.parse("""{"net":400}""")))
        assertEquals(SoMkt.Ket("Doanh thu MKT", 400.0, false), SoMkt.chon(null, J.parse("""{"net":400}""")))
        assertEquals(SoMkt.Ket("Doanh thu MKT", null, false), SoMkt.chon(null, null))
    }

    @Test fun oHayDungTheoQuyen() {
        val all = OHayDung.tatCa({ it in setOf("customers", "raw-orders", "shift") }, coVoucher = false)
        assertEquals(listOf("khach", "don", "ca"), all.map { it.id })
        val full = OHayDung.tatCa({ true }, coVoucher = true)
        assertEquals("voucher", full.first().id)
        assertEquals(7, OHayDung.dangDung(full).size)
    }

    @Test fun thanhDuoiChiaDeuVaNhanKhongCat() {
        assertEquals(50f, MainBarDims.slot(362f, 7), 0.001f)
        assertEquals(6f + 25f, MainBarDims.cx(362f, 7, 0), 0.001f)
        assertEquals(6f + 50f * 6.5f, MainBarDims.cx(362f, 7, 6), 0.001f)
        assertEquals(10f, MainBarDims.labelSize(7), 0f)
        assertEquals(11f, MainBarDims.labelSize(5), 0f)
        assertNull(MainBarDims.badge(0))
        assertEquals("7", MainBarDims.badge(7))
        assertEquals("99+", MainBarDims.badge(120))
    }

    @Test fun linhVatTheoODangGo() {
        assertEquals(MascotMood.Cover, MascotPick.mood(null, MascotPick.Field.Password, false))
        assertEquals(MascotMood.Peek, MascotPick.mood(null, MascotPick.Field.Password, true))
        assertEquals(MascotMood.Watch, MascotPick.mood(null, MascotPick.Field.Email, false))
        assertEquals(MascotMood.Idle, MascotPick.mood(null, null, false))
        assertEquals(MascotMood.Sad, MascotPick.mood(MascotMood.Sad, MascotPick.Field.Email, false))
        assertEquals(-0.8f to 0.8f, MascotPick.gaze(MascotPick.Field.Email, 0, 0))
        assertEquals(0.8f, MascotPick.gaze(MascotPick.Field.Email, 40, 0).first, 0.0001f)
        assertEquals(0f to 0f, MascotPick.gaze(null, 10, 0))
    }

    @Test fun motionKeyframesVaBezier() {
        assertEquals(0.0, Motion.bezier(0.42, 0.0, 0.58, 1.0, 0.0), 0.0)
        assertEquals(1.0, Motion.bezier(0.42, 0.0, 0.58, 1.0, 1.0), 0.0)
        assertEquals(0.5, Motion.cssEaseInOut(0.5), 0.001)
        val f = listOf(0.0 to -2.5, 0.5 to 2.5, 1.0 to -2.5)
        assertEquals(-2.5, Motion.keyframes(0.0, f, Motion::cssEaseInOut), 1e-9)
        assertEquals(2.5, Motion.keyframes(0.5, f, Motion::cssEaseInOut), 1e-9)
        assertEquals(0.0, Motion.keyframes(0.25, f, Motion::cssEaseInOut), 0.001)
        assertNull(Motion.loop(0.5, 2.0, delay = 1.0))
        assertEquals(0.75, Motion.loop(1.5, 2.0)!!, 1e-9)
        assertEquals(0.25, Motion.loop(2.5, 2.0)!!, 1e-9)
        assertNull(Motion.pass(2.0, 0.5, count = 3.0))
        assertEquals(0.5, Motion.pass(0.75, 0.5, count = 3.0)!!, 1e-9)
    }

    @Test fun demoDoanhThuCongTyVaDuongNgay() {
        val day = java.time.LocalDate.of(2026, 12, 29)
        val r = DemoData.respond("owner", "/api/reports/pancake-ref?start=2026-12-29&end=2026-12-29&posIds=", "GET", day)
        assertEquals(200, r.code)
        val (now, c) = DoanhThuCongTy.tinh(J(org.json.JSONObject(r.body)))
        assertTrue(now > 0)
        assertTrue(c!! > 0)
        val s = DemoData.respond("owner", "/api/reports/shift?posIds=&date=2026-12-28&shift=day&team=all", "GET", day)
        assertEquals(200, s.code)
        val h = J(org.json.JSONObject(s.body))["hourly"].list
        assertEquals(14, h.size)
        val cd = DoanhThuCongTy.congDon(h)
        assertTrue(cd.last() > cd.first())
        assertEquals(h.size, DoanhThuCongTy.denGio(h, 23))
    }
}
