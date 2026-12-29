package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

// Số ảo, không dữ liệu thật. 29/12: phần còn lại chép theo iPhone bản 32.
class ConLaiTest {
    @Test fun hangMoDonChuyenDiCuaHang() {
        val q = HangBang.don("2026-12-01", "2026-12-29", "mgt-apex", "returned", "VTP", HangBang.tieuDe("returned", "VTP"))
        assertEquals("sent", q.basis); assertEquals("chuyen-di", q.dem); assertEquals("returned", q.group); assertEquals("VTP", q.carrier)
        assertEquals(listOf("mgt-apex"), q.posIds)
        assertEquals("Đơn hoàn · Viettel Post", q.title)
        assertTrue(q.queryString.contains("group=returned")); assertTrue(q.queryString.contains("dem=chuyen-di")); assertTrue(q.queryString.contains("loc="))
        assertTrue(HangBang.don("a", "b", "", "shipped", "SPX", "x").posIds.isEmpty())
        assertEquals(listOf("shipped", "delivered", "returned", "cancelled"), HangBang.COT.map { it.first })
    }

    @Test fun hangTuNgayVaPhanDon() {
        assertEquals("01/12", HangBang.tuNgay("2026-12-01"))
        val r = CarrierRow("VTP", 25.0, 5.0, 15.0, 3.0, 2.0, 9_000_000.0)
        assertEquals(25.0, HangBang.phanDon(r, 100.0), 1e-9)
        assertEquals(2500.0, HangBang.phanDon(r, 0.0), 1e-9)
        val src = J.parse("""{"rows":[{"carrier":"SPX","orders":3},{"carrier":"VTP","orders":5},{"x":1}]}""")
        assertEquals(listOf("SPX", "VTP"), HangBang.dong(src).map { it.carrier })
    }

    @Test fun danhBaNhomTheoTeam() {
        val ds = listOf(ChatPerson("1", "NV Mẫu 7", "Team Sale A", "Sale"), ChatPerson("2", "NV Mẫu 2", ""), ChatPerson("3", "NV Mẫu 3", "Team Sale A"))
        val g = DanhBa.nhom(ds, "")
        assertEquals(listOf("Khác", "Team Sale A"), g.map { it.first })
        assertEquals(listOf("NV Mẫu 3", "NV Mẫu 7"), g[1].second.map { it.name })
        assertEquals(listOf("Team Sale A"), DanhBa.nhom(ds, "mau 7").map { it.first })
        assertEquals("Sale · Team Sale A", DanhBa.dongPhu(ds[0]))
        assertEquals("Danh bạ (3)", DanhBa.tieuDe(3))
        assertTrue(DanhBa.thayPhongBan(false) { it == "people" }); assertFalse(DanhBa.thayPhongBan(false) { false }); assertTrue(DanhBa.thayPhongBan(true) { false })
    }

    @Test fun theChuKhayCong() {
        val nh = ChatRich.nhacHen("Họp | chốt số", "15:00 · Hôm nay", "")
        assertEquals(ChatRich.NhacHen("Họp / chốt số", "15:00 · Hôm nay", ""), ChatRich.parse(nh))
        assertEquals("[Nhắc hẹn] Họp / chốt số", ChatRich.preview(ChatRich.parse(nh)!!))
        assertNull(ChatRich.parse("[NHẮC HẸN]  | x"))
        val dt = ChatRich.danhThiep(ChatPerson("u-7", "NV Mẫu 7", "Team Sale A", null))
        assertEquals(ChatRich.DanhThiep("u-7", "NV Mẫu 7", "Nhân sự", "Team Sale A"), ChatRich.parse(dt))
        assertNull(ChatRich.parse("[DANH THIẾP] chi-co-id"))
        val bp = ChatRich.posSnap("Tất cả POS · Hôm nay", "1.000.000 ₫", "3 đơn chốt", "+5,0% so với kỳ trước")
        assertEquals(ChatRich.BaoCaoPos("Tất cả POS · Hôm nay", "1.000.000 ₫", "3 đơn chốt", "+5,0% so với kỳ trước"), ChatRich.parse(bp))
        assertNull(ChatRich.parse("[BÁO CÁO POS] a | b"))
    }

    @Test fun baoCaoNhanhTuOverview() {
        val j = J.parse("""{"current":{"total":{"closedNet":1100000,"closedOrders":4,"orders":10}},"compare":{"total":{"closedNet":1000000}}}""")
        val r = ChatRich.parse(BaoCaoNhanh.tuOverview(j, "", Period.Today)!!) as ChatRich.BaoCaoPos
        assertEquals("Tất cả POS · Hôm nay", r.tieuDe); assertEquals("1.100.000 ₫", r.doanhThu); assertEquals("4 đơn chốt", r.don)
        assertEquals("+10,0% so với kỳ trước", r.lech)
        // Kỳ trước quá nhỏ: hiện tỷ lệ chốt thay % lệch ảo.
        val j2 = J.parse("""{"current":{"total":{"closedNet":1000000,"closedOrders":4,"orders":10}},"compare":{"total":{"closedNet":100000}}}""")
        assertEquals("Tỷ lệ chốt 40,0%", (ChatRich.parse(BaoCaoNhanh.tuOverview(j2, "", Period.Today)!!) as ChatRich.BaoCaoPos).lech)
        assertNull(BaoCaoNhanh.tuOverview(J.parse("{}"), "", Period.Today))
        assertNull(BaoCaoNhanh.lech(5.0, 0.0))
    }

    @Test fun nhacHenLuc() {
        val t = LocalDate.of(2026, 12, 29)
        assertEquals("09:05 · Hôm nay", NhacHenChu.luc(9, 5, t, t))
        assertEquals("15:00 · Ngày mai", NhacHenChu.luc(15, 0, t.plusDays(1), t))
        assertEquals("15:00 · 05/01/2027", NhacHenChu.luc(15, 0, LocalDate.of(2027, 1, 5), t))
        assertFalse(NhacHenChu.taoDuoc("  "))
    }

    @Test fun duyetBangMatKhau() {
        assertTrue(DuyetMatKhau.duoc(3, "x", false, false))
        assertFalse(DuyetMatKhau.duoc(null, "x", false, false)); assertFalse(DuyetMatKhau.duoc(3, "", false, false))
        assertFalse(DuyetMatKhau.duoc(3, "x", true, false)); assertFalse(DuyetMatKhau.duoc(3, "x", false, true))
    }

    private val phanTich = J.parse("""{"period":{"start":"2026-12-01","end":"2026-12-29"},"previous":{"start":"2026-11-01","end":"2026-11-29","costUntil":"2026-11-28"},
        "bucket":"day","filters":{},"current":{"cost":100,"net":1000,"closed":5,"orders":9,"phones":20,"coveredNet":900,"roas":9,"newNet":600,"cskhNet":400},
        "prev":{"cost":80,"net":800,"closed":4,"orders":8,"phones":18},
        "timeline":[{"key":"2026-12-01","net":10,"phones":2},{"key":"2026-12-02","net":20,"phones":3}],
        "people":[{"id":"m-1","name":"MKT Mẫu 1","teamId":"A","net":300,"phones":9,"cost":50,"costPerLead":5,"newNet":200},
                  {"id":"m-2","name":"MKT Mẫu 2","teamId":"B","picked":false,"net":700,"phones":9,"cost":40,"costPerLead":4,"newNet":400},
                  {"id":"m-3","name":"MKT Mẫu 3","teamId":"A","net":0,"phones":2,"cost":0}],
        "teams":[{"id":"A","name":"Team MKT A","people":2,"net":300,"phones":11}],
        "products":[{"product":"Sản phẩm Mẫu A","linked":true,"matched":["SP Mẫu A"],"net":500},{"product":"","linked":false,"net":10}]}""")

    @Test fun phanTichDocSo() {
        val d = MktPhanTich.from(phanTich)!!
        assertEquals(3, d.people.size); assertFalse(d.people[1].picked); assertTrue(d.current.partial)
        assertEquals("Ngày", MktPhanTichChu.donVi(d.bucket))
        assertNull(MktPhanTich.from(J.parse("{}")))
        assertTrue(MktPhanTichChu.nguon(d, "mọi POS").contains("tính tới hết 28/11/2026"))
    }

    @Test fun phanTichXepVaChon() {
        val d = MktPhanTich.from(phanTich)!!
        // Chi phí / số xếp tăng dần; người chưa có số xuống cuối.
        assertEquals(listOf("m-2", "m-1", "m-3"), MktPhanTichChu.dong(d, MktTach.People, MktXep.Cpl, null, null, null).map { it.id })
        assertEquals(listOf("m-2", "m-1", "m-3"), MktPhanTichChu.dong(d, MktTach.People, MktXep.Net, null, null, null).map { it.id })
        // Đang xem một team: chỉ người được chọn (picked).
        assertEquals(listOf("m-1", "m-3"), MktPhanTichChu.dong(d, MktTach.People, MktXep.Phones, null, "A", null).map { it.id })
        val sp = MktPhanTichChu.dong(d, MktTach.Products, MktXep.Phones, null, null, "")
        assertEquals("Chưa ghi sản phẩm", sp[1].name); assertTrue(sp[1].active); assertEquals("Khớp đơn: SP Mẫu A", sp[0].sub)
        assertEquals(listOf("02/12", "01/12"), MktPhanTichChu.dong(d, MktTach.Time, MktXep.Phones, null, null, null).map { it.name })
        assertEquals(Triple(null, null, null), MktPhanTichChu.chon(MktTach.People, "m-1", "m-1", null, null))
        assertEquals(Triple<String?, String?, String?>(null, "A", "x"), MktPhanTichChu.chon(MktTach.Teams, "A", "m-1", null, "x"))
        assertEquals(MktXep.Phones, MktXep.tu("khong-co"))
    }

    @Test fun phanTichKpiVaDuongDan() {
        val d = MktPhanTich.from(phanTich)!!
        val k = MktPhanTichChu.kpi(d.people.take(2), mapOf("m-2" to 800.0))
        assertEquals(listOf("m-2", "m-1"), k.map { it.id }); assertEquals(50.0, k[0].tiLe!!, 1e-9); assertNull(k[1].tiLe)
        assertFalse(MktPhanTichChu.coNew(d.people))
        assertEquals(mapOf("m-2" to 800.0), MktPhanTichChu.goals(J.parse("""{"items":[{"scope":"employee","refId":"m-2","revenue":800},{"scope":"team","refId":"A","revenue":9}]}""")))
        val p = MktPhanTichChu.path("2026-12-01", "2026-12-29", "", "m 1", "A", "")
        assertTrue(p.contains("marketerId=m%201")); assertFalse(p.contains("teamId")); assertTrue(p.endsWith("&product="))
        val q = MktPhanTichChu.donNguoi("a", "b", "", "m-1", "MKT Mẫu 1", true)
        assertEquals("sale", q.team); assertTrue(q.mktOnly); assertEquals("m-1", q.marketerId); assertEquals("closed", q.group)
        assertEquals("Tháng 12/2026", MktPhanTichChu.nhanMoc("2026-12", "month")); assertEquals("Tuần 07/12", MktPhanTichChu.nhanMoc("2026-12-07", "week"))
        assertEquals("60% tổng doanh thu MKT", MktPhanTichChu.phan(600.0, 1000.0, false)); assertNull(MktPhanTichChu.phan(600.0, 1000.0, true))
    }

    @Test fun soAoPhanTichMarketing() {
        val t = LocalDate.of(2026, 12, 29)
        fun lay(path: String) = MktPhanTich.from(J.parse(DemoData.respond("owner", path, "GET", t).body))!!
        val all = lay(MktPhanTichChu.path("2026-12-01", "2026-12-29", "", null, null, null))
        assertEquals(3, all.people.size); assertEquals(2, all.teams.size); assertEquals(29, all.timeline.size)
        assertEquals("2026-11-02", all.prevStart); assertTrue(MktPhanTichChu.coNew(all.people))
        val mot = lay(MktPhanTichChu.path("2026-12-01", "2026-12-29", "", "m-1", null, null))
        assertEquals("MKT Mẫu 1", mot.marketerName); assertTrue(mot.current.net < all.current.net)
        val tm = lay(MktPhanTichChu.path("2026-12-01", "2026-12-29", "", null, "B", null))
        assertEquals(listOf("m-3"), MktPhanTichChu.dong(tm, MktTach.People, MktXep.Phones, null, "B", null).map { it.id })
        assertEquals(12_000_000.0, MktPhanTichChu.goals(J.parse(DemoData.respond("owner", "/api/targets?month=2026-12", "GET", t).body))["m-1"]!!, 0.1)
    }
}
