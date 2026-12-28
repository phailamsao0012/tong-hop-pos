package vn.megatech.tonghoppos

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class VoucherDinhTest {
    private fun body(m: Map<String, Any?>) = JSONObject().apply { m.forEach { (k, v) -> put(k, v ?: JSONObject.NULL) } }
    private fun j(path: String, role: String = "nv-cskh", method: String = "POST", b: Map<String, Any?> = emptyMap()): J {
        val r = DemoData.respond(role, path, method, java.time.LocalDate.of(2026, 12, 28), body(b))
        assertEquals(r.body, 200, r.code)
        return J.parse(r.body)
    }

    @Test fun timKhachKhongDau() {
        DemoDot4.reset()
        // QA 28/12: gõ "mau" phải ra "Khách Mẫu".
        assertEquals(2, VoucherTimKhach.from(j(VoucherDinhPaths.KHACH, b = VoucherDinhPaths.tim("mau"))).khach.size)
        assertEquals(2, VoucherTimKhach.from(j(VoucherDinhPaths.KHACH, b = VoucherDinhPaths.tim("KHACH MAU"))).khach.size)
    }

    @Test fun dinhXongDongDauDoiTheo() {
        DemoDot4.reset()
        val truoc = VoucherKiem.from(j("/api/voucher/kiem", b = mapOf("ma" to "AO-QT-DIN005")))
        assertEquals("Chưa dùng, đính được cho khách", truoc.tieuDe)
        val kh = VoucherTimKhach.from(j(VoucherDinhPaths.KHACH, b = VoucherDinhPaths.tim("111"))).khach.single()
        assertTrue(VoucherDinhKQ.from(j(VoucherDinhPaths.DINH, b = VoucherDinhPaths.dinh(truoc.ma!!, VoucherChon.Khach(kh), null))).ok)
        val sau = VoucherKiem.from(j("/api/voucher/kiem", b = mapOf("ma" to truoc.ma)))
        assertTrue(VoucherDinhLuong.thayDau(truoc, sau)); assertEquals("Đã dùng: đính cho Khách Mẫu 1", sau.tieuDe)
        assertFalse(VoucherDinhLuong.thayDau(truoc, sau.copy(ma = "AO-QT-TOT001"))); assertFalse(VoucherDinhLuong.thayDau(null, sau))
        DemoDot4.reset()
    }

    @Test fun timKhachDuChu() {
        assertFalse(VoucherTim.du("09")); assertTrue(VoucherTim.du("091")); assertTrue(VoucherTim.du("0 9.1"))
        assertFalse(VoucherTim.du("a")); assertTrue(VoucherTim.du("Mẫ")); assertFalse(VoucherTim.du("  "))
    }

    @Test fun dongDangDinhBoPhanChe() {
        val d = VoucherDinhTT("Khách Mẫu 1", "090•••111", false, "5001", "2026-12-26", "10:32", "NV Mẫu")
        assertEquals(listOf("Khách: Khách Mẫu 1 · 090•••111", "Đơn: 5001", "Người đính: NV Mẫu, lúc 10:32 26/12/2026"), d.dongHien)
        // Người xem không được biết khách: máy chủ gửi null, chỉ còn giờ đính.
        assertEquals(listOf("Đang chờ đơn: đơn về web thì tự gắn", "Đính lúc 10:32"), VoucherDinhTT(null, null, true, null, null, "10:32", null).dongHien)
        assertNull(VoucherDinhTT.from(J(null)))
    }

    @Test fun dinhGoVaLichSuBangSoAo() {
        DemoDot4.reset()
        val k = VoucherKiem.from(j("/api/voucher/kiem", b = mapOf("ma" to "AO-QT-DIN005")))
        assertTrue(k.choDinh); assertNull(k.dinh); assertEquals("1-5", k.to)
        val tim = VoucherTimKhach.from(j(VoucherDinhPaths.KHACH, b = VoucherDinhPaths.tim("111")))
        val kh = tim.khach.single(); assertEquals("Khách Mẫu 1", kh.ten); assertEquals("090•••111 · Cửa hàng mẫu A · 1 đơn hôm nay", kh.phu)
        assertEquals("Đơn 5001 · 09:15 · Mới", kh.don.single().nhan)
        // Số mới đủ 10 chữ số: đính theo số + cửa hàng.
        val moi = VoucherTimKhach.from(j(VoucherDinhPaths.KHACH, b = VoucherDinhPaths.tim("0900000999"))).soMoi!!
        assertEquals(2, moi.pos.size)
        assertNotNull(VoucherTimKhach.from(j(VoucherDinhPaths.KHACH, b = VoucherDinhPaths.tim("zz"))).goiY)
        // Đính và gắn đơn hôm nay.
        val r = VoucherDinhKQ.from(j(VoucherDinhPaths.DINH, b = VoucherDinhPaths.dinh(k.ma!!, VoucherChon.Khach(kh), kh.don.single().id)))
        assertTrue(r.ok); assertTrue(r.goDuoc); assertTrue(VoucherDinhLuong.xong(r)); assertEquals("5001", r.dinh?.don)
        assertEquals(r.dinh, VoucherDinhLuong.dangDinh(null, r))
        // Kiểm lại: đã dùng, có thông tin đính.
        val k2 = VoucherKiem.from(j("/api/voucher/kiem", b = mapOf("ma" to "DIN005")))
        assertFalse(k2.choDinh); assertTrue(k2.goDuoc); assertEquals("Khách Mẫu 1", k2.dinh?.khach)
        // Đính cho khách khác: phải lấy mã khác.
        val r2 = VoucherDinhKQ.from(j(VoucherDinhPaths.DINH, b = VoucherDinhPaths.dinh("AO-QT-DIN005", VoucherChon.Moi("0900000999", moi.pos[0]), null)))
        assertFalse(r2.ok); assertEquals("ma", r2.canSua); assertTrue(VoucherDinhLuong.xong(r2)); assertNull(VoucherDinhLuong.dangDinh(k2.dinh, r2))
        // Gỡ đính rồi lịch sử: mới nhất ở trên.
        val g = VoucherDinhKQ.from(j(VoucherDinhPaths.DINH, b = VoucherDinhPaths.goDinh("1-5")))
        assertTrue(g.ok); assertFalse(g.goDuoc)
        val ls = VoucherLichSu.from(j(VoucherDinhPaths.LICH_SU, b = VoucherDinhPaths.lichSu("1-5")))
        assertEquals(listOf("Gỡ đính", "Đính cho khách", "In và nhập kho"), ls.dong.map { it.nhan })
        assertEquals(listOf("Web tự làm"), ls.dong.last().phu)
        assertEquals("08:10 20/12/2026", ls.dong.last().luc)
        assertEquals(404, DemoData.respond("nv-cskh", VoucherDinhPaths.LICH_SU, "POST", java.time.LocalDate.of(2026, 12, 28), body(mapOf("to" to "khac"))).code)
        // Chờ đơn: gửi don = null.
        val c = VoucherDinhKQ.from(j(VoucherDinhPaths.DINH, b = VoucherDinhPaths.dinh("AO-QT-DIN005", VoucherChon.Moi("0900000999", moi.pos[1]), null)))
        assertTrue(c.ok); assertTrue(c.dinh!!.choDon); assertEquals("Số 0900000999 · Cửa hàng mẫu B", VoucherChon.Moi("0900000999", moi.pos[1]).ten)
        DemoDot4.reset()
    }

    @Test fun luongKhoiDinh() {
        val d = listOf(VoucherDon("a:1", "1", null, null))
        val chonDon = VoucherDinhKQ(false, "luu_y", "Chọn đơn", emptyList(), canSua = "don", chonDon = d)
        assertFalse(VoucherDinhLuong.xong(chonDon)); assertEquals(d, VoucherDinhLuong.donMoi(chonDon, emptyList()))
        assertTrue(VoucherDinhLuong.boChon(VoucherDinhKQ(false, null, "", emptyList(), canSua = "khach")))
        assertEquals("Chưa đính được", VoucherDinhKQ.loi(ApiError("x", 400)).tieuDe)
        assertEquals(VoucherLoi.TIEU_DE_MANG, VoucherDinhKQ.loi(ApiError("x", 503)).tieuDe)
        // Đọc sự kiện lạ: nhãn theo viec, id thiếu vẫn có khoá.
        val e = VoucherSuKien.from(J.parse("""{"viec":"la","ai":"NV Mẫu","don":"9"}"""), 3)!!
        assertEquals("la", e.nhan); assertEquals("e3", e.id); assertEquals(listOf("NV Mẫu", "Đơn: 9"), e.phu)
    }

    @Test fun hanDung() {
        assertTrue(VoucherHan.ngayHopLe("2027-03-31")); assertFalse(VoucherHan.ngayHopLe("2027-02-30")); assertFalse(VoucherHan.ngayHopLe("2027-3-1"))
        assertEquals("31/03/2027", VoucherHan.hien("2027-03-31"))
        assertEquals("đã hết hạn", VoucherHan.conLai(-1)); assertEquals("hôm nay là ngày cuối", VoucherHan.conLai(0)); assertEquals("còn 95 ngày", VoucherHan.conLai(95))
        assertEquals(95, VoucherHan.soNgay("2026-12-26", "2027-03-31"))
        assertEquals(listOf(VoucherHan.CanhBao.DaQua, VoucherHan.CanhBao.SomHon), VoucherHan.canhBao("2026-12-01", "2026-12-26", listOf("2027-03-31")))
        assertTrue(VoucherHan.canhBao("2027-06-30", "2026-12-26", listOf("2027-03-31")).isEmpty())
        assertEquals(mapOf("action" to "doi_han", "han" to "2027-06-30"), VoucherHan.than("2027-06-30", null))
        assertEquals(2, VoucherHan.than("2027-06-30", 2)["bo"])
        // Một loại quà sai kiểu thì bỏ loại đó.
        val ds = VoucherBoDs.from(J.parse("""{"bat":true,"sua":true,"bo":[{"id":1,"ten":"A","han":"2027-03-31","conNgay":95},{"id":"2","han":"2027-01-15"},{"id":3,"han":"sai"}]}"""))
        assertEquals(listOf(1, 2), ds.bo.map { it.id }); assertFalse(VoucherHan.cungHan(ds.bo)); assertEquals("Loại quà 2", ds.bo[1].ten)
        assertEquals("2027-03-31", VoucherHan.macDinh(ds, "2026-12-26")); assertEquals(listOf("2027-01-15"), VoucherHan.dangDung(ds, 2))
        assertFalse(VoucherBoDs.from(J.parse("""{"bat":false}""")).hien)
    }

    @Test fun doiHanSoAo() {
        DemoDot4.reset()
        val ds = VoucherBoDs.from(j("/api/voucher/bo", "owner", "GET"))
        assertTrue(ds.hien); assertTrue(ds.sua); assertTrue(VoucherHan.cungHan(ds.bo)); assertEquals(95, ds.bo[0].conNgay)
        assertFalse(VoucherBoDs.from(j("/api/voucher/bo", "nv-cskh", "GET")).sua)
        assertEquals(403, DemoData.respond("nv-cskh", "/api/voucher/bo", "POST", java.time.LocalDate.of(2026, 12, 28), body(VoucherHan.than("2027-06-30", null))).code)
        assertTrue(j("/api/voucher/bo", "owner", "POST", VoucherHan.than("2027-01-15", 2))["ok"].b)
        val sau = VoucherBoDs.from(j("/api/voucher/bo", "owner", "GET"))
        assertFalse(VoucherHan.cungHan(sau.bo)); assertEquals("2027-01-15", sau.bo[1].han)
        assertEquals(400, DemoData.respond("owner", "/api/voucher/bo", "POST", java.time.LocalDate.of(2026, 12, 28), body(VoucherHan.than("sai", null))).code)
        DemoDot4.reset()
    }
}
