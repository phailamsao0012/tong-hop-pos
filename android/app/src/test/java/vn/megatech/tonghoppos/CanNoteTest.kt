package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class CanNoteTest {
    private val day = LocalDate.of(2027, 1, 1)
    private fun get(role: String, path: String) = J.parse(DemoData.respond(role, path, "GET", day).body)

    @Test fun docCanHoacCachCu() {
        val moi = J.parse("""{"total":9,"neverNoted":2,"over20":5,"can":3}""")
        val cu = J.parse("""{"total":9,"neverNoted":2,"over20":5}""")
        assertEquals(3.0, CanNote.so(moi), 0.0); assertTrue(CanNote.coTruong(moi))
        assertEquals(7.0, CanNote.so(cu), 0.0); assertFalse(CanNote.coTruong(cu))
        val nv = J.parse("""{"id":"a","over20":3,"neverNoted":1,"can":2}""")
        val nvCu = J.parse("""{"id":"b","over20":3,"neverNoted":1}""")
        assertEquals(2.0, CanNote.soNguoi(nv), 0.0); assertEquals(4.0, CanNote.soNguoi(nvCu), 0.0)
        assertEquals(2.0, CanNote.soO(moi, nv), 0.0); assertEquals(3.0, CanNote.soO(moi, null), 0.0)
        assertEquals(0.0, CanNote.so(J.parse("{}")), 0.0)
        assertEquals("Cần note", CanNote.NHAN)
        assertEquals("Cần note 12 khách", CanNote.dongTongQuan(12.0))
    }

    @Test fun duongCare() {
        assertEquals("/api/reports/care?posIds=p1&assigned=all&sort=note_old&minDays=20&q=&page=1&size=50&canNote=1",
            CanNote.carePath("", "note_old", 20, "", 1, listOf("p1"), canNote = true))
        assertFalse(CanNote.carePath("x", "note_old", 0, "", 1).contains("canNote"))
        assertTrue(CanNote.careCanNote("20")); assertFalse(CanNote.careCanNote("7")); assertFalse(CanNote.careCanNote(""))
    }

    /** Tổng quan (cskh-badge), ô CSKH (summary.can, can từng người) và danh sách canNote=1 ra cùng một số ảo. */
    @Test fun soAoKhop() {
        for (role in listOf("owner", "lead-sale", "nv-cskh")) {
            val badge = get(role, "/api/reports/cskh-badge?posIds=")
            val care = get(role, CanNote.carePath("", "note_old", 0, "", 1))
            val ds = get(role, CanNote.carePath("", "note_old", 20, "", 1, canNote = true))
            val can = CanNote.so(care["summary"])
            assertTrue(role, CanNote.coTruong(care["summary"]))
            assertEquals(role, can, CanNote.huyHieu(badge), 0.0)
            assertEquals(role, can, ds["total"].d, 0.0)
            assertEquals(role, can, ds["rows"].size.toDouble(), 0.0)
            assertEquals(12.0, care["summary"]["total"].d, 0.0)
            if (care["staff"].list.isNotEmpty()) assertEquals(role, can, care["staff"].list.sumOf { CanNote.soNguoi(it) }, 0.0)
            // Khác cách cũ (quá 20 ngày + chưa note = 5): chứng tỏ app đọc đúng trường can.
            assertNotEquals(care["summary"]["over20"].d + care["summary"]["neverNoted"].d, can, 0.0)
            assertTrue(ds["rows"].list.all { (it["daysSinceNote"].dn ?: 99.0) >= CanNote.HAN_NGAY })
        }
    }
}
