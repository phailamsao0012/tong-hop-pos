package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

/** Việc 9, 10, 11 (plan 2027-01-01-danh-muc-sep). Số ảo. */
class DanhMucSepTest {
    private val day = LocalDate.of(2027, 1, 1)
    private fun get(role: String, path: String) = DemoData.respond(role, path, "GET", day)

    private val mkt = J.parse("""{"byMarketer":[
        {"marketerId":"m-a","marketerName":"MKT Mẫu A","marketingTeamName":"Team ảo","createdNewPhones":12,"newConfirmed":4,"newNet":2400000,"newWhConfirmed":3,"net":9},
        {"marketerId":"m-b","marketerName":"MKT Mẫu B","createdNewPhones":20,"newConfirmed":6,"newNet":3000000},
        {"marketerId":"m-c","marketerName":"MKT Mẫu C","createdNewPhones":0,"newConfirmed":0,"newNet":0,"newWhConfirmed":0},
        {"marketerId":"m-d","marketerName":"MKT Mẫu D","createdNewPhones":5,"newConfirmed":6,"newNet":3000000,"newWhConfirmed":1},
        {"marketerName":"không mã"}]}""")

    @Test fun xepHangMktLayDungTruongWeb() {
        val ds = XhMkt.list(mkt)
        assertEquals(4, ds.size)
        val a = ds.first { it.id == "m-a" }
        // Đúng bốn trường của bảng Xếp hạng marketer web, không lấy "net" (Doanh thu MKT cả khách cũ).
        assertEquals(12.0, a.soVe!!, 0.0); assertEquals(4.0, a.donChot!!, 0.0); assertEquals(2_400_000.0, a.doanhSo!!, 0.0); assertEquals(3.0, a.khoXn!!, 0.0)
        assertEquals(listOf("m-b", "m-d", "m-a"), XhMktChu.xep(ds).map { it.id })
    }

    @Test fun xepHangMktThieuTruongKhongDoan() {
        val b = XhMkt.list(mkt).first { it.id == "m-b" }
        assertNull(b.khoXn)
        assertEquals("—", XhMktChu.chu(b, "xnKho", false)); assertFalse(XhMktChu.moDuoc(b, "xnKho")); assertTrue(XhMktChu.moDuoc(b, "ve"))
        val a = XhMkt.list(mkt).first { it.id == "m-a" }
        assertEquals("•••", XhMktChu.chu(a, "dt", true)); assertEquals(Fmt.short(2_400_000.0), XhMktChu.chu(a, "dt", false)); assertEquals(Fmt.int(4.0), XhMktChu.chu(a, "new", true))
        assertEquals(listOf("ve", "new", "dt", "xnKho"), XhMktChu.COT.map { it.ma })
    }

    @Test fun xepHangMktDuongDan() {
        assertEquals("/api/reports/marketing?start=2027-01-01&end=2027-01-01&posIds=&basis=created&stage=confirmed", XhMktChu.path("2027-01-01", "", null))
        assertTrue(XhMktChu.path("2027-01-01", "p1", "t1").endsWith("&marketingTeamId=t1"))
        assertEquals("/api/reports/marketing/don?start=2027-01-01&end=2027-01-01&posIds=p1&basis=created&stage=confirmed&cell=xnKho&row=m%3Am-a",
            XhMktChu.donPath("2027-01-01", "p1", "xnKho", "m-a"))
    }

    @Test fun oSoVeRaDanhSachSo() {
        val b = MktDonBao.from(J.parse("""{"cell":"ve","kind":"phones","count":2,"money":0,"truncated":false,"orders":[],"phones":[{"phone":"09x","firstAt":"2027-01-01T01:00:00Z","seller":"Sale Mẫu","orders":2,"closed":true}]}"""))
        assertTrue(b.laSo); assertEquals(1, b.phones.size); assertTrue(b.phones[0].closed)
        val cu = MktDonBao.from(J.parse("""{"count":1,"orders":[{"id":"x","net":1}]}"""))
        assertFalse(cu.laSo); assertEquals(1, cu.orders.size)
    }

    @Test fun demoXepHangMktVaCacO() {
        val ds = XhMkt.list(J.parse(get("owner", XhMktChu.path("2027-01-01", "", null)).body))
        assertTrue(ds.isNotEmpty()); assertTrue(ds.all { it.soVe != null && it.donChot != null && it.doanhSo != null && it.khoXn != null })
        val x = ds.first()
        for (c in XhMktChu.COT) assertEquals(200, get("owner", XhMktChu.donPath("2027-01-01", "", c.ma, x.id)).code)
        assertTrue(MktDonBao.from(J.parse(get("owner", XhMktChu.donPath("2027-01-01", "", "ve", x.id)).body)).laSo)
        assertEquals(400, get("owner", XhMktChu.donPath("2027-01-01", "", "la", x.id)).code)
    }

    @Test fun cskhThuTuKhoi() {
        assertEquals(listOf("xep-hang", "cuoc-goi", "khach-cam", "kpi-thang", "hen-goi", "mua-dau", "cong-cu"), CskhHomNayChu.THU_TU)
        assertTrue(CskhHomNayChu.XEP_HANG.endsWith("Hôm nay")); assertTrue(CskhHomNayChu.CUOC_GOI.endsWith("Hôm nay"))
    }

    @Test fun cskhCuocGoiBoTaiKhoanHeThong() {
        val g = CskhHomNayChu.goi(J.parse("""{"staff":[{"authorId":"a","name":"CSKH Mẫu 1","notes":5,"customers":4},{"authorId":"s","name":"api_connection","notes":50,"customers":50},{"authorId":"b","name":"CSKH Mẫu 2","notes":0,"customers":0}]}"""))
        assertEquals(5.0, g.cuocGoi, 0.0); assertEquals(4.0, g.khach, 0.0); assertEquals(1, g.nguoiGoi); assertEquals(listOf("a"), g.top.map { it.first })
    }

    @Test fun cskhHenVaMuaDau() {
        val j = J.parse("""{"callbacks":[{"id":"1","posId":"p1","customerName":"","maskedPhone":"09x","callbackAt":"15:30"},{"id":"2","posId":"p2","customerName":"K","maskedPhone":"09y","callbackAt":"16:00","note":"n"},{"posId":"p1"}]}""")
        assertEquals(listOf("1", "2"), CskhHomNayChu.hen(j, "").map { it.id }); assertEquals(listOf("2"), CskhHomNayChu.hen(j, "p2").map { it.id })
        assertEquals("Khách hàng", CskhHomNayChu.hen(j, "p1")[0].ten)
        val m = CskhHomNayChu.muaDau(J.parse("""{"totalCustomers":4,"groups":[{"label":"Kháng sinh","customers":3}]}"""))!!
        assertEquals(4.0, m.tong, 0.0); assertEquals("Kháng sinh" to 3.0, m.nhom[0]); assertEquals(Fmt.pct(75.0), CskhHomNayChu.tyTrong(3.0, 4.0))
        assertNull(CskhHomNayChu.muaDau(J.parse("[]")))
        assertEquals("/api/app/cskh-s2?day=2027-01-01&posIds=p1", CskhHomNayChu.s2Path("2027-01-01", "p1"))
    }

    @Test fun demoKhoiCskh() {
        for (p in listOf("/api/reports/calls?posIds=&start=2027-01-01&end=2027-01-01&team=cskh", "/api/reports/care?posIds=&assigned=all&sort=note_old&minDays=0&q=&page=1&size=50",
            CskhHomNayChu.s2Path("2027-01-01", ""), CskhHomNayChu.originPath("2027-01-01", "2027-01-01", ""))) assertEquals(p, 200, get("owner", p).code)
        assertTrue(CskhHomNayChu.goi(J.parse(get("owner", "/api/reports/calls?posIds=&start=2027-01-01&end=2027-01-01&team=cskh").body)).cuocGoi > 0)
        val (tong, rows) = CskhHomNayChu.khachCam(J.parse(get("owner", "/api/reports/care?posIds=&assigned=all&sort=note_old&minDays=0&q=&page=1&size=50").body))
        assertEquals(12.0, tong, 0.0); assertEquals(5, rows.size)
        assertEquals(1, CskhHomNayChu.hen(J.parse(get("owner", CskhHomNayChu.s2Path("2027-01-01", "")).body), "").size)
    }
}
