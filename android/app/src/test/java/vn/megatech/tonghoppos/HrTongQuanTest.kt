package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class HrTongQuanTest {
    private val day = LocalDate.of(2026, 12, 28)
    private fun get(path: String, role: String = "owner") = DemoData.respond(role, path, "GET", day)

    @Test fun kyBaoCao() {
        assertEquals("2026-12-01" to "2026-12-28", HrKy.Month.range(day))
        assertEquals("2026-11-01" to "2026-11-30", HrKy.Last.range(day))
        assertEquals("2026-10-01" to "2026-12-28", HrKy.M3.range(day))
        assertEquals("2026-07-01" to "2026-12-28", HrKy.M6.range(day))
        assertEquals("2026-01-01" to "2026-12-28", HrKy.Year.range(day))
        assertEquals("2026-02-01" to "2026-02-28", HrKy.Last.range(LocalDate.of(2026, 3, 5)))
        assertEquals("/api/sat/hr/overview?from=2026-12-01&to=2026-12-28", HrTongQuanChu.path(HrKy.Month, day))
        assertEquals("01/12/2026 – 28/12/2026", HrTongQuanChu.kyChu(HrKy.Month, day))
    }

    @Test fun bienDongVaChu() {
        assertEquals(0 to "+2 · Nghỉ 1,5%", HrTongQuanChu.bienDong(HrTong(10, 12, 2, 0, 1.5)))
        assertEquals(3 to "Nghỉ 12,0%", HrTongQuanChu.bienDong(HrTong(10, 10, 1, 1, 12.0)))
        assertEquals(2 to "Ổn định", HrTongQuanChu.bienDong(HrTong(10, 10, null, null, null)))
        assertEquals(3 to "-3 người", HrTongQuanChu.bienDong(HrTong(10, 7, null, null, null)))
        assertEquals("T12/26", HrTongQuanChu.thang("2026-12")); assertEquals("—", HrTongQuanChu.num(null))
        assertEquals("Chưa xếp phòng", HrTongQuanChu.noi(HrLuot("a", null, null, null, "", null), false))
        assertEquals("Phòng A · Hà Nội", HrTongQuanChu.noi(HrLuot("a", null, null, "Phòng A", "Hà Nội", null), true))
    }

    @Test fun soAoTongQuan() {
        val thang = HrTongQuanBao.from(J.parse(get(HrTongQuanChu.path(HrKy.Month, day)).body))
        assertEquals("2026-12-01", thang.from); assertEquals(6, thang.total.end); assertEquals(2, thang.total.joined); assertEquals(0, thang.total.left)
        assertEquals(listOf("hr-2", "hr-6"), thang.joined.map { it.employeeId }); assertEquals(1, thang.unplaced); assertEquals(2, thang.probation)
        assertEquals(listOf("d-sale", "d-cskh"), HrTongQuanChu.goc(thang.departments).map { it.id })
        assertEquals(listOf("hn", "tn"), thang.offices.map { it.id }); assertEquals(6, thang.series.size)
        val truoc = HrTongQuanBao.from(J.parse(get(HrTongQuanChu.path(HrKy.Last, day)).body))
        assertEquals(1, truoc.total.left); assertEquals("hr-7", truoc.left.single().employeeId); assertTrue(truoc.joined.isEmpty())
        assertEquals(403, get(HrTongQuanChu.path(HrKy.Month, day), "nv-sale").code)
    }

    @Test fun tuyenDungLoc() {
        val j = J.parse(get("/api/recruit/candidates").body)
        val all = j["candidates"].list.mapNotNull(UngVien::from)
        assertEquals(6, all.size); assertEquals("Mới nhận", j["statusLabels"]["new"].str)
        assertEquals(2, TuyenDung.dem(all, listOf("new", "review")))
        assertEquals(listOf("Ứng viên Mẫu 1", "Ứng viên Mẫu 2"), TuyenDung.loc(all, "new,review", "", "", false).map { it.name })
        assertEquals(2, TuyenDung.loc(all, "", "Nhân viên CSKH", "", true).size)
        assertTrue("Ứng viên Mẫu 3" in TuyenDung.loc(all, "", "", "mau 3", true).map { it.name })
        assertEquals(listOf("Ứng viên Mẫu 5"), TuyenDung.loc(all, "", "", "nhan vien mkt", true).map { it.name })
        assertEquals(listOf("Ứng viên Mẫu 4"), TuyenDung.loc(all, "", "", "103", true).map { it.name })
        assertEquals(6, TuyenDung.loc(all, "", "", "hr mau", true).size)
        assertEquals("Ứng viên Mẫu 6", TuyenDung.loc(all, "", "", "", true).first().name)
        assertEquals("Đang xét duyệt", TuyenDung.tenLoc("new,review", emptyMap())); assertEquals("Mới nhận", TuyenDung.tenLoc("new", mapOf("new" to "Mới nhận")))
        assertEquals("Tất cả", TuyenDung.tenLoc("", emptyMap())); assertEquals(listOf("Nhân viên CSKH", "Nhân viên MKT", "Nhân viên Sale"), TuyenDung.viTri(all))
        assertEquals(403, get("/api/recruit/candidates", "nv-sale").code)
        assertEquals(200, get("/api/recruit/candidates?id=uv-1").code)
    }
}
