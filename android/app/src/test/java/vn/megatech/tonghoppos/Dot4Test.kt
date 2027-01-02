package vn.megatech.tonghoppos

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class Dot4Test {
    private val day = LocalDate.of(2026, 12, 28)
    private fun call(path: String, role: String = "owner", method: String = "GET", body: Map<String, Any?>? = null) =
        DemoData.respond(role, path, method, day, body?.let { JSONObject(it) })
    private fun j(path: String, role: String = "owner", method: String = "GET", body: Map<String, Any?>? = null) =
        call(path, role, method, body).also { assertEquals(path, 200, it.code) }.let { J.parse(it.body) }

    @Test fun quetTiepSauKhiDinh() {
        assertTrue(VoucherMa.quetDuoc(false, false)); assertFalse(VoucherMa.quetDuoc(true, false)); assertFalse(VoucherMa.quetDuoc(false, true))
        assertTrue(VoucherMa.quetTiepLaChinh(false, true)); assertTrue(VoucherMa.quetTiepLaChinh(true, false)); assertFalse(VoucherMa.quetTiepLaChinh(false, false))
    }

    @Test fun maVoucher() {
        assertTrue(VoucherMa.laQrVoucher("AO-QT-CHU004")); assertTrue(VoucherMa.laQrVoucher(" chu004 "))
        assertFalse(VoucherMa.laQrVoucher("123456")); assertFalse(VoucherMa.laQrVoucher("ABCDEF")); assertFalse(VoucherMa.laQrVoucher("https://x.vn/a"))
        assertFalse(VoucherMa.laQrVoucher("SPXVN0123456789"))
        // 2/1: đầu mã điện tử không cố định độ dài (đợt đầu 4 ký tự), có thể nhiều đoạn; SĐT có gạch không nhận.
        assertTrue(VoucherMa.laQrVoucher("AB12-Q3M8VT")); assertTrue(VoucherMa.laQrVoucher("X-Q3M8VT")); assertTrue(VoucherMa.laQrVoucher("ABCDEFGH1-QQ-Q3M8VT"))
        assertFalse(VoucherMa.laQrVoucher("0901-234-5678")); assertFalse(VoucherMa.laQrVoucher("GHN-12AB34CD"))
        assertEquals("AO-QT-CHU004", VoucherMa.tuQR(" AO-QT-CHU004\n")); assertNull(VoucherMa.tuQR("0901234567"))
        assertEquals(2, VoucherMa.mucGo("chu004")); assertEquals(2, VoucherMa.mucGo("AO-QT-CHU004")); assertEquals(0, VoucherMa.mucGo("chu"))
        assertEquals(1, VoucherMa.mucGo("chữ")); assertEquals(2, VoucherMa.mucGo("090 123 4567")); assertEquals(0, VoucherMa.mucGo("0901"))
        assertEquals("1234", VoucherMa.locDon("12a3-4")); assertEquals(20, VoucherMa.locDon("1".repeat(30)).length)
        assertFalse(VoucherMa.kiemDuoc("chu004", dangHoi = false, dangGhi = true)); assertTrue(VoucherMa.kiemDuoc(" chu004 ", false, false))
        val l = VoucherLuot(); val a = l.moi(); l.moi(); assertFalse(l.conLa(a))
        assertEquals(VoucherLoi.CAU_MANG, VoucherLoi.kiem(ApiError("x", 503)).dong[0]); assertEquals("Hết lượt", VoucherLoi.phat(ApiError("Hết lượt", 400)).dong[0])
    }

    @Test fun kiemPhatGoBangSoAo() {
        DemoDot4.reset()
        val k = VoucherKiem.from(j(VoucherPaths.KIEM, method = "POST", body = mapOf("ma" to "chu004")))
        assertEquals(VoucherMau.LuuY, k.kieu); assertTrue(k.choPhat); assertFalse(k.coGhiChu)
        val tot = VoucherKiem.from(j(VoucherPaths.kiemCu("AO-QT-TOT001")))
        assertTrue(tot.coGhiChu); assertFalse(tot.choPhat); assertEquals(VoucherMau.Tot, tot.kieu)
        assertEquals("Chữ đang có dấu", VoucherKiem.from(j(VoucherPaths.KIEM, method = "POST", body = mapOf("ma" to "chữ004"))).tieuDe)
        assertEquals(VoucherMau.Thuong, VoucherKiem.from(j(VoucherPaths.KIEM, method = "POST", body = mapOf("ma" to "zzz999"))).kieu)
        // Chọn cửa hàng, sửa số đơn, lấy tờ khác.
        val chon = VoucherPhat.from(j(VoucherPaths.PHAT, method = "POST", body = VoucherPaths.phatBody("AO-QT-CHU004", "1111", null)))
        assertTrue(chon.phaiChonPos); assertEquals(2, chon.chonPos!!.size)
        assertTrue(VoucherPhat.from(j(VoucherPaths.PHAT, method = "POST", body = VoucherPaths.phatBody("AO-QT-CHU004", "9999", null))).suaDon)
        assertTrue(VoucherPhat.from(j(VoucherPaths.PHAT, method = "POST", body = VoucherPaths.phatBody("AO-QT-CHU004", "8888", null))).layToKhac)
        val p = VoucherPhat.from(j(VoucherPaths.PHAT, method = "POST", body = VoucherPaths.phatBody("AO-QT-CHU004", "1111", "pos-a")))
        assertTrue(p.ok); assertTrue(p.goDuoc); assertTrue(p.dong[0].contains("pos-a"))
        assertFalse(VoucherKiem.from(j(VoucherPaths.KIEM, method = "POST", body = mapOf("ma" to "CHU004"))).choPhat)
        assertTrue(VoucherPhat.from(j(VoucherPaths.PHAT, method = "POST", body = VoucherPaths.goBody(p.to!!))).ok)
        assertTrue(VoucherKiem.from(j(VoucherPaths.KIEM, method = "POST", body = mapOf("ma" to "CHU004"))).choPhat)
        // Quyền: tài khoản có "voucher" trong muc (nv-cskh) và chủ hệ thống; người khác 403.
        assertEquals(200, call(VoucherPaths.BO, "nv-cskh").code); assertEquals(403, call(VoucherPaths.BO, "nv-sale").code)
        DemoDot4.reset()
    }

    @Test fun nhanSu() {
        assertEquals(403, call(HrPaths.PEOPLE, "nv-sale").code)
        val d = HrPeople.from(j(HrPaths.PEOPLE))
        assertEquals(6, HrText.rows(d, HrFilter()).size)
        assertEquals(7, HrText.rows(d, HrFilter(status = "all")).size)
        assertEquals(listOf("NV Mẫu 2", "MKT Mẫu 1"), HrText.rows(d, HrFilter(status = "thu_viec")).map { it.name })
        assertEquals(3, HrText.rows(d, HrFilter(dept = "d-sale")).size) // gồm phòng con Team Sale Mẫu 1
        assertEquals(listOf("MKT Mẫu 1"), HrText.rows(d, HrFilter(dept = "__none")).map { it.name })
        assertEquals(listOf("CSKH Mẫu 2"), HrText.rows(d, HrFilter(status = "paused")).map { it.name })
        assertEquals(listOf("Leader Mẫu"), HrText.rows(d, HrFilter(q = "leader mau")).map { it.name })
        assertEquals(listOf("CSKH Mẫu 1", "CSKH Mẫu 2"), HrText.rows(d, HrFilter(office = "tn")).map { it.name })
        assertEquals(1, HrText.rows(d, HrFilter(q = "444")).size)
        val live = d.departments.map { it.id }.toSet()
        assertEquals("Chưa xếp phòng" to true, HrText.roleLine(d.people.first { it.id == "hr-6" }, live) { it })
        assertEquals("Đã nghỉ từ 2026-11-30" to false, HrText.roleLine(d.people.first { it.id == "hr-7" }, live) { it })
        assertEquals(mapOf("d-sale" to 0, "d-sale-1" to 1, "d-cskh" to 0), HrText.depths(d.departments.map { it.id to it.parentId }))
        assertEquals(mapOf("b" to 1, "a" to 0), HrText.depths(listOf("b" to "a", "a" to null)))
        val p = j(HrPaths.person("hr-1"))
        assertEquals("NV Mẫu 1", p["employee"]["full_name"].s); assertEquals(1, p["chain"].size); assertEquals(6, p["performance"]["series"].size)
        assertEquals(404, call(HrPaths.person("x")).code)
        // Trường nhạy cảm không có trong số ảo (CCCD, ngân hàng, địa chỉ, mã số thuế).
        val body = call(HrPaths.PEOPLE).body + call(HrPaths.person("hr-1")).body
        listOf("cccd", "bank", "address", "tax").forEach { assertFalse(it, body.contains(it)) }
        assertEquals("0901", HrText.dial("090 1")); assertNull(HrText.dial("—")); assertEquals("Có thời hạn", HrText.contract("xac_dinh"))
    }

    @Test fun timMoiThu() {
        assertFalse(GlobalSearchLogic.canSearch(" a ")); assertTrue(GlobalSearchLogic.canSearch("ab"))
        assertEquals("/api/app/khach-tim?q=kh%C3%A1ch%20m", GlobalSearchLogic.path(" khách m ", ""))
        assertEquals("/api/app/khach-tim?q=ab&posIds=thuy-san", GlobalSearchLogic.path("ab", "thuy-san"))
        val r = SearchResult.from(j(GlobalSearchLogic.path("khach mau", "")))
        assertEquals(3, r.customers.size); assertTrue(r.orders.isNotEmpty()); assertTrue(r.orders.all { it.trackingCode != null })
        assertEquals(listOf("Nguyễn Khách Mẫu"), SearchResult.from(j(GlobalSearchLogic.path("nguyen", ""))).customers.map { it.name })
        assertEquals(1, SearchResult.from(j(GlobalSearchLogic.path("khach", "thuy-san"))).customers.size)
        assertEquals("nguyen duc", SearchFold.fold(" Nguyễn Đức "))
    }

    @Test fun trangCaNhan() {
        val p = MyProfile.from(j("/api/app/ca-nhan", "nv-sale"))!!
        assertEquals("Sale", p.department); assertEquals("Team Sale Mẫu 1", p.teamName); assertEquals("Leader Mẫu", p.leaderName)
        assertEquals("NV Mẫu 1 · NV100", p.immutableName); assertNull(p.pending)
        // Đường số tháng vẫn trả số tháng.
        assertNotNull(SoThang.from(j("/api/app/ca-nhan?so=1&thang=2026-12", "nv-sale")["soThang"]))
        assertEquals("090•••567", Mask.phone("0901234567")); assertEquals("090•••111", Mask.phone("090•••111")); assertEquals("t•••@megatech.test", Mask.email("ten@megatech.test"))
        val me = MeInfo.from(j("/api/auth/me"))!!
        assertEquals("Chủ hệ thống", MyProfile.fromMe(me).roleLabel)
        assertEquals(1, j(HrPaths.MODULES)["modules"].size); assertEquals(0, j(HrPaths.MODULES, "nv-sale")["modules"].size)
    }

    @Test fun banMoiCuaApp() {
        val u = AppUpdate.from(j(AppUpdateLogic.path(3)))!!
        assertEquals(9999, u.maBan); assertTrue(u.coMoi); assertEquals("/api/app/android/tai", u.tai); assertEquals(2, u.ghiChu.size)
        assertTrue(AppUpdateLogic.show(u, 3)); assertFalse(AppUpdateLogic.show(u, 9999))
        assertFalse(AppUpdate.from(j(AppUpdateLogic.path(9999)))!!.coMoi)
        assertNull(AppUpdate.from(J.parse("""{"coBan":false}""")))
        // Thiếu sha256 hợp lệ hoặc đường tải lạ: không coi là có bản.
        assertNull(AppUpdate.from(J.parse("""{"coBan":true,"maBan":5,"sha256":"abc","tai":"/api/app/android/tai","coMoi":true}""")))
        assertNull(AppUpdate.from(J.parse("""{"coBan":true,"maBan":5,"sha256":"${"a".repeat(64)}","tai":"https://lạ.example/x.apk","coMoi":true}""")))
        assertTrue(AppUpdateLogic.due(null, 0)); assertFalse(AppUpdateLogic.due(1000, 1000 + AppUpdateLogic.GAP_MS - 1)); assertTrue(AppUpdateLogic.due(1000, 1000 + AppUpdateLogic.GAP_MS))
        assertEquals("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", AppUpdateLogic.sha256Hex(ByteArray(0)))
        assertEquals("12,0 MB", AppUpdateLogic.sizeText(12_582_912))
        assertEquals(404, call("/api/app/android/tai").code)
    }

    @Test fun dangKyThongBaoChuaBat() {
        assertFalse(PushRegistration.ENABLED)
        assertEquals(mapOf("loai" to "android", "token" to "tk", "bundle" to "vn.megatech.tonghoppos"), PushRegistration.body("tk", false))
        assertEquals("vn.megatech.tonghoppos.test", PushRegistration.bundle(true))
        assertEquals("/api/thiet-bi/a%3Ab%20c", PushRegistration.deletePath("a:b c"))
    }
}
