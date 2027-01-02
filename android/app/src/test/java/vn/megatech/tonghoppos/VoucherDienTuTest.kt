package vn.megatech.tonghoppos

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class VoucherDienTuTest {
    private fun body(m: Map<String, Any?>) = JSONObject().apply { m.forEach { (k, v) -> put(k, v ?: JSONObject.NULL) } }
    private fun r(path: String, role: String = "nv-cskh", method: String = "POST", b: Map<String, Any?> = emptyMap()) =
        DemoData.respond(role, path, method, java.time.LocalDate.of(2027, 1, 2), body(b))
    private fun j(path: String, role: String = "nv-cskh", method: String = "POST", b: Map<String, Any?> = emptyMap()): J {
        val x = r(path, role, method, b)
        assertEquals(x.body, 200, x.code)
        return J.parse(x.body)
    }
    private fun khach(q: String, role: String = "nv-cskh") = VoucherTimKhach.from(j(VoucherDinhPaths.KHACH, role, b = VoucherDinhPaths.tim(q))).khach.single()

    @Test fun docDanhSach() {
        DemoDot4.reset()
        val ds = VdtDs.from(j(VdtPaths.DS, method = "GET"))
        assertTrue(ds.bat); assertTrue(ds.coNutTao); assertEquals(1, ds.loaiTao.size)
        assertEquals(2, ds.loai.single().muc.size)
        assertEquals(4, ds.tong?.tao); assertEquals(1, ds.tong?.saiKhach)
        // Khách team khác: nhân viên không thấy tên, số, người tạo.
        val ngoai = ds.ds.single { it.tt == "qua_han" }
        assertNull(ngoai.khach); assertNull(ngoai.sdt); assertNull(ngoai.ai)
        assertEquals("Khách Mẫu 5", VdtDs.from(j(VdtPaths.DS, "owner", "GET")).ds.single { it.tt == "qua_han" }.khach)
        assertEquals(1, VdtLoc.SaiKhach.dem(ds)); assertEquals(1, VdtLoc.tim(ds.ds, VdtLoc.SaiKhach, "").size)
        assertEquals(1, VdtLoc.tim(ds.ds, VdtLoc.TatCa, "q3m8").size)
        assertEquals(1, VdtLoc.tim(ds.ds, VdtLoc.TatCa, "khach mau 1").size)
    }

    @Test fun truongLaVaThieu() {
        val d = VdtDs.from(J.parse("""{"tao":true,"loai":[{"id":"x"},{"id":2,"ten":"B","coForm":false,"tt":"dang"},{"id":3,"ten":"C","coForm":true,"tt":"het"},{"id":4,"ten":"D","coForm":true,"tt":"chua_toi","muc":[{"tu":1,"giam":2},{"giam":3}]}],"ds":[{"ma":"thiếu to"},{"to":"4-1","la":1}]}"""))
        assertEquals(listOf(2, 3, 4), d.loai.map { it.id }); assertEquals(listOf(4), d.loaiTao.map { it.id })
        assertEquals(1, d.loai.last().muc.size); assertEquals(1, d.ds.size); assertTrue(d.bat)
        assertFalse(VdtDs.from(J.parse("""{"tao":false,"loai":[{"id":1,"coForm":true,"tt":"dang"}]}""")).coNutTao)
        assertFalse(VdtMayChu.hopLe(J.parse("<html>"))); assertTrue(VdtMayChu.hopLe(J.parse("{}")))
        assertTrue(VdtMayChu.an(ApiError("x", 404))); assertTrue(VdtMayChu.an(ApiError("x", 403)))
        assertFalse(VdtMayChu.an(ApiError("x", 500))); assertFalse(VdtMayChu.an(java.io.IOException()))
    }

    @Test fun chuMuc() {
        assertEquals("Từ ${Fmt.int(500000.0)}đ đến dưới ${Fmt.int(1000000.0)}đ: giảm ${Fmt.int(20000.0)}đ", VdtMuc(500000.0, false, 1000000.0, false, 20000.0).chu)
        assertEquals("Trên ${Fmt.int(6000000.0)}đ: giảm ${Fmt.int(9000.0)}đ", VdtMuc(6000000.0, true, null, false, 9000.0).chu)
        assertEquals("Từ ${Fmt.int(1.0)}đ đến hết ${Fmt.int(2.0)}đ: giảm ${Fmt.int(3.0)}đ", VdtMuc(1.0, false, 2.0, true, 3.0).chu)
        assertEquals(1300000L, VdtChu.giaTri("1.300.000đ")); assertNull(VdtChu.giaTri("")); assertNull(VdtChu.giaTri("0"))
        assertEquals(Fmt.int(1300000.0), VdtChu.giaTriHien("1300000"))
        // Ô giá gõ nhanh: lưu chữ số thô, vẽ dấu chấm; từng bước gõ 1300000 không mất số.
        var o = ""
        "1300000".forEach { ch -> o = VdtChu.chuSo(o + ch) }
        assertEquals("1300000", o); assertEquals("1.300.000", VdtChu.nhomSo(o)); assertEquals(Fmt.int(1300000.0), VdtChu.nhomSo(o))
        assertEquals("", VdtChu.chuSo("0")); assertEquals("13000", VdtChu.chuSo("1.300" + "0")); assertEquals("", VdtChu.nhomSo(""))
        assertEquals("123.456.789.012", VdtChu.nhomSo(VdtChu.chuSo("1234567890123")))
        for (so in listOf("", "1", "12", "123", "1234", "12345", "1300000")) {
            val h = VdtChu.nhomSo(so)
            assertEquals(h.length, VdtChu.viTriHien(so, so.length))
            for (k in 0..so.length) {
                val t = VdtChu.viTriHien(so, k)
                assertTrue(t in 0..h.length); assertEquals(k, VdtChu.viTriGoc(so, t))
                if (k > 0) assertEquals(so[k - 1], h[t - 1])
            }
            for (t in 0..h.length) assertTrue(VdtChu.viTriGoc(so, t) in 0..so.length)
        }
    }

    @Test fun nutTheoThuTu() {
        fun k(khach: Boolean?, cb: List<String>, dung: Boolean) = VdtKiem(khach, cb, dung, null, null, null, null, emptyList(), null, null, null)
        assertEquals(VdtNut.Giay, VdtLuong.nut(null))
        assertEquals(VdtNut.KhongDung, VdtLuong.nut(k(null, listOf("sai_khach"), false)))
        assertEquals(VdtNut.ChonKhach, VdtLuong.nut(k(null, emptyList(), true)))
        assertEquals(VdtNut.Dung, VdtLuong.nut(k(true, emptyList(), true)))
        assertEquals(VdtNut.VanDung, VdtLuong.nut(k(false, listOf("sai_khach"), true)))
        assertEquals(VdtNut.VanDung, VdtLuong.nut(k(true, listOf("qua_han", "chua_toi"), true)))
        assertTrue(VdtLuong.saiKhach(k(false, emptyList(), true))); assertFalse(VdtLuong.saiKhach(k(true, listOf("qua_han"), true)))
        assertEquals("Vẫn dùng", VdtLuong.nhanDung(true, null)); assertEquals("Dùng cho Đơn 5", VdtLuong.nhanDung(false, VoucherDon("a:5", "5", null, null)))
        assertEquals(VdtChu.CHUA_DU_MUC, VdtChu.cauGiam(VdtKiem(true, emptyList(), true, null, null, null, null, listOf(VdtMuc(1.0, false, null, false, 1.0)), null, null, null)))
        assertNull(VdtChu.cauGiam(k(true, emptyList(), true)))
    }

    @Test fun capChoNhanChuHoacDoiTuong() {
        assertEquals("Khách A", VdtKiem.from(J.parse("""{"capCho":"Khách A","dungDuoc":true}"""))?.capCho)
        assertEquals("Khách A · 098•••321", VdtKiem.from(J.parse("""{"capCho":{"khach":"Khách A","sdt":"098•••321"}}"""))?.capCho)
        assertNull(VdtKiem.from(J.parse("""{"capCho":null}"""))?.capCho)
        assertNull(VdtKiem.from(J.parse("""{"khachDung":null}"""))?.khachDung)
        assertEquals(false, VdtKiem.from(J.parse("""{"khachDung":false}"""))?.khachDung)
    }

    @Test fun duongVaThan() {
        assertEquals("/api/voucher/dien-tu/anh?to=4-12&mat=truoc", VdtPaths.anh("4-12", "truoc"))
        val kh = VoucherKhach("r1", "Khách Mẫu 1", null, null, emptyList())
        assertEquals(mapOf("bo" to 4, "ref" to "r1"), VdtPaths.tao(4, VoucherChon.Khach(kh)))
        assertEquals(mapOf("ref" to "r1"), VdtPaths.tao(null, VoucherChon.Khach(kh)))
        assertEquals(mapOf("ma" to "Q3M8VT", "ref" to "r1", "giaTri" to 1300000L), VdtPaths.kiem("Q3M8VT", VoucherChon.Khach(kh), 1300000L))
        assertEquals(mapOf("ma" to "Q3M8VT"), VdtPaths.kiem("Q3M8VT", null, null))
        assertEquals(mapOf("ma" to "M", "don" to null, "ref" to "r1", "vanDung" to true), VdtPaths.dung("M", VoucherChon.Khach(kh), null, true, null))
        assertEquals(mapOf("ma" to "M", "don" to "a:1", "sdt" to "0900000001", "pos" to "p", "giaTri" to 5L),
            VdtPaths.dung("M", VoucherChon.Moi("0900000001", VoucherCuaHang("p", "P", null)), "a:1", false, 5L))
        assertEquals(mapOf("to" to "4-12"), VdtPaths.huy("4-12"))
    }

    @Test fun qrDienTu() {
        assertTrue(VoucherMa.laQrVoucher("AO27-Q3M8VT")); assertTrue(VoucherMa.laQrVoucher("ao27-kqprmx"))
        assertEquals("AO27-Q3M8VT", VoucherMa.tuQR(" AO27-Q3M8VT "))
        assertFalse(VoucherMa.laQrVoucher("AO27-Q3M8V")); assertFalse(VoucherMa.laQrVoucher("AO27/Q3M8VT")); assertFalse(VoucherMa.laQrVoucher("TOT-01"))
        assertTrue(VoucherMa.laQrVoucher("AO-QT-TOT001")); assertFalse(VoucherMa.laQrVoucher("KQPRMX"))
        assertEquals(2, VoucherMa.mucGo("AO27-Q3M8VT")); assertEquals(2, VoucherMa.mucGo("Q3M8VT"))
    }

    @Test fun taoMoiRoiMoLai() {
        DemoDot4.reset()
        val kh = khach("222")
        val moi = VdtTaoKQ.from(j(VdtPaths.DS, b = VdtPaths.tao(1, VoucherChon.Khach(kh))))
        assertTrue(moi.ok); assertTrue(moi.moi); assertTrue(moi.moAnh); assertEquals("Khách Mẫu 2", moi.voucher?.khach)
        val lai = VdtTaoKQ.from(j(VdtPaths.DS, b = VdtPaths.tao(1, VoucherChon.Khach(kh))))
        assertTrue(lai.ok); assertFalse(lai.moi); assertEquals(moi.voucher?.to, lai.voucher?.to)
        assertNotNull(DemoVdt.anh(moi.voucher!!.to))
        // Huỷ: mã cũ hết dùng; tạo lại thì ra mã mới.
        assertTrue(j(VdtPaths.HUY, b = VdtPaths.huy(moi.voucher.to))["ok"].b)
        val sau = VdtTaoKQ.from(j(VdtPaths.DS, b = VdtPaths.tao(1, VoucherChon.Khach(kh))))
        assertTrue(sau.moi); assertNotEquals(moi.voucher.ma, sau.voucher?.ma)
        assertFalse(j(VdtPaths.HUY, b = VdtPaths.huy(moi.voucher.to))["ok"].b)
        DemoDot4.reset()
    }

    @Test fun kiemSaiKhachVanDungCoLichSu() {
        DemoDot4.reset()
        val ma = "AO27-Q3M8VT"
        val chua = VoucherKiem.from(j(VoucherPaths.KIEM, b = VdtPaths.kiem(ma, null, null)))
        assertEquals(VdtNut.ChonKhach, VdtLuong.nut(chua.dienTu)); assertFalse(chua.choDinh)
        val kh2 = khach("222")
        val sai = VoucherKiem.from(j(VoucherPaths.KIEM, b = VdtPaths.kiem(ma, VoucherChon.Khach(kh2), 1_300_000)))
        assertEquals("Thông tin khách hàng không đúng", sai.tieuDe); assertEquals("xau", sai.mau)
        assertEquals(VdtNut.VanDung, VdtLuong.nut(sai.dienTu)); assertTrue(VdtLuong.saiKhach(sai.dienTu))
        // Không gửi vanDung: bị từ chối, có dienTu để hiện "Vẫn dùng".
        val tuChoi = VoucherDinhKQ.from(j(VoucherDinhPaths.DINH, b = VdtPaths.dung(ma, VoucherChon.Khach(kh2), null, false, null)))
        assertFalse(tuChoi.ok); assertTrue(VdtLuong.phaiVanDung(tuChoi))
        val dung = VoucherDinhKQ.from(j(VoucherDinhPaths.DINH, b = VdtPaths.dung(ma, VoucherChon.Khach(kh2), null, true, 1_300_000)))
        assertTrue(dung.ok); assertTrue(dung.goDuoc); assertEquals("1-1", dung.to)
        val ls = VoucherLichSu.from(j(VoucherDinhPaths.LICH_SU, b = VoucherDinhPaths.lichSu("1-1")))
        assertEquals("Vẫn dùng khi sai khách", ls.dong.first().nhan); assertTrue(ls.dong.any { it.nhan == "Kiểm mã sai khách" })
        // Dùng lần hai: không có nút dùng.
        val lan2 = VoucherKiem.from(j(VoucherPaths.KIEM, b = VdtPaths.kiem(ma, VoucherChon.Khach(kh2), null)))
        assertEquals(VdtNut.KhongDung, VdtLuong.nut(lan2.dienTu))
        // Gỡ dùng nhầm: mã về lại chưa dùng.
        assertTrue(VoucherDinhKQ.from(j(VoucherDinhPaths.DINH, b = VoucherDinhPaths.goDinh("1-1"))).ok)
        assertEquals(VdtNut.ChonKhach, VdtLuong.nut(VoucherKiem.from(j(VoucherPaths.KIEM, b = VdtPaths.kiem(ma, null, null))).dienTu))
        DemoDot4.reset()
    }

    @Test fun dungKhachChonDonTheoGiaTri() {
        DemoDot4.reset()
        val ma = "AO27-Q3M8VT"
        val kh1 = khach("111")
        val dung = VoucherKiem.from(j(VoucherPaths.KIEM, b = VdtPaths.kiem(ma, VoucherChon.Khach(kh1), 1_250_000)))
        assertEquals("tot", dung.mau); assertEquals(VdtNut.Dung, VdtLuong.nut(dung.dienTu)); assertNotNull(dung.dienTu?.cauGiam)
        val hoi = VoucherDinhKQ.from(J.parse(r(VoucherDinhPaths.DINH, b = mapOf("ma" to ma, "ref" to kh1.ref)).body))
        assertEquals("don", hoi.canSua); assertEquals(1_250_000L, hoi.chonDon?.single()?.giaTri)
        val xong = VoucherDinhKQ.from(j(VoucherDinhPaths.DINH, b = VdtPaths.dung(ma, VoucherChon.Khach(kh1), "pos-a:5001", false, 1_250_000)))
        assertTrue(xong.ok); assertEquals("5001", xong.dinh?.don)
        DemoDot4.reset()
    }

    @Test fun maGiayKhongDoi() {
        DemoDot4.reset()
        val k = VoucherKiem.from(j(VoucherPaths.KIEM, b = mapOf("ma" to "AO-QT-DIN005")))
        assertNull(k.dienTu); assertTrue(k.choDinh); assertEquals(VdtNut.Giay, VdtLuong.nut(k.dienTu))
        // Tài khoản không có trang voucher: 403 cả phần điện tử.
        assertEquals(403, r(VdtPaths.DS, "nv-sale", "GET").code)
    }

    @Test fun khachHoSo() {
        fun kh(ref: String, pos: String?) = VoucherKhach(ref, "K", null, null, emptyList(), pos)
        assertEquals("b", VdtMayChu.khachHoSo(VoucherTimKhach(listOf(kh("a", "p1"), kh("b", "p2")), null, null), "p2")?.ref)
        assertNull(VdtMayChu.khachHoSo(VoucherTimKhach(listOf(kh("a", "p1"), kh("b", "p1")), null, null), "p1"))
        assertEquals("a", VdtMayChu.khachHoSo(VoucherTimKhach(listOf(kh("a", "x")), null, null), "p1")?.ref)
    }

    /** Hồ sơ khách ảo (Api.customer) có đủ trường CustomerScreen đọc, và nút "Tạo voucher" trên hồ sơ chạy trọn trong bản thử. */
    @Test fun hoSoKhachAoTaoVoucher() {
        for (role in listOf("owner", "nv-cskh")) {
            DemoDot4.reset()
            for ((i, ten) in listOf(1 to "Khách Mẫu 1", 2 to "Khách Mẫu 2")) {
                val sdt = DemoVdt.soAo(i)
                val x = r("/api/reports/customers/detail?posId=pos-x&phone=$sdt", role, "GET")
                assertEquals(x.body, 200, x.code)
                val c = J.parse(x.body)
                // Đúng các trường Orders.kt CustomerScreen đọc.
                assertEquals(ten, c["stats"]["name"].sn)
                listOf("successOrders", "successNet", "orders", "closedOrders", "averageOrder", "returnedOrders", "cancelledOrders").forEach { assertTrue(it, c["stats"][it].dn != null) }
                assertNotNull(c["stats"]["firstOrderAt"].sn); assertNotNull(c["stats"]["sellerName"].sn)
                assertNotNull(c["profile"]["address"].sn); assertTrue(c["profile"]["notes"].size > 0)
                assertEquals(3, c["orders"].list.size); assertTrue(c["orders"].list.all { it["id"].s.startsWith("pos-x:") && it["sourceOrderId"].sn != null && it["createdAt"].sn != null })
                assertEquals("ref-ao-$i", c["phoneRef"].str); assertEquals("090•••${"$i".repeat(3)}", c["maskedPhone"].str)
                // Giống CustomerScreen → VdtTaoSheet: có phoneRef thì tạo thẳng bằng ref, không tìm lại theo số.
                val ds = VdtDs.from(j(VdtPaths.DS, role, "GET"))
                assertTrue(ds.coNutTao)
                val chon = VoucherChon.Khach(VoucherKhach(c["phoneRef"].str!!, c["stats"]["name"].sn!!, c["maskedPhone"].str, null, emptyList(), "pos-x"))
                val kq = VdtTaoKQ.from(j(VdtPaths.DS, role, b = VdtPaths.tao(ds.loaiTao.first().id, chon)))
                assertTrue(kq.tieuDe, kq.ok); assertEquals(ten, kq.voucher?.khach)
                // Khách Mẫu 1 đã có voucher chưa dùng: mở lại mã cũ. Khách Mẫu 2: mã mới.
                assertEquals(i == 2, kq.moi)
            }
        }
        // Số khác: vẫn mở được hồ sơ, không có phoneRef (app tự tìm lại theo số).
        val khac = J.parse(r("/api/reports/customers/detail?posId=pos-a&phone=${DemoVdt.soAo(5)}", "nv-cskh", "GET").body)
        assertEquals("Khách Mẫu 5", khac["stats"]["name"].sn); assertNull(khac["phoneRef"].str); assertEquals("090•••555", khac["maskedPhone"].str)
        // Các lối mở hồ sơ trong bản thử dùng số ảo đầy đủ có đuôi khớp.
        assertEquals("0900000111", DemoVdt.soAo(1)); assertEquals("ref-ao-2", DemoVdt.khachTheoSo("0900000222")?.first); assertNull(DemoVdt.khachTheoSo("12"))
        DemoDot4.reset()
    }
}
