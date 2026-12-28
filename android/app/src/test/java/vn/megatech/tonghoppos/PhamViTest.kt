package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test

class PhamViTest {
    private fun me(json: String) = MeInfo.from(J.parse(json))!!

    @Test fun docPhamViDeDai() {
        val m = me("""{"userId":"u","email":"a@megatech.test","displayName":"NV Mẫu","role":"staff","phamVi":{"vaiTro":"nhan_vien","boPhan":"cskh","xem":"minh","nguoi":[{"id":"p1","ten":"CSKH ảo 1"}],"team":[],"muc":["cua-toi","cskh","tin-nhan"],"trangThai":"ok","loiNhac":null}}""")
        val p = m.phamVi!!
        assertEquals("cskh", p.boPhan); assertEquals(listOf("cua-toi", "cskh", "tin-nhan"), p.muc)
        assertEquals("p1", p.nguoi.single().id); assertTrue(p.gioiHan); assertFalse(m.manCho)
        // Một ô sai kiểu không làm hỏng cả bản ghi.
        val bad = me("""{"userId":"u","role":"staff","phamVi":{"vaiTro":5,"xem":"team","muc":"sai","team":[{"id":"t1"}]}}""")
        assertNull(bad.phamVi!!.vaiTro); assertNull(bad.phamVi!!.muc); assertEquals("t1", bad.phamVi!!.team.single().id)
        assertNull(bad.mucGioiHan)
        // Máy chủ cũ: không có phamVi.
        assertNull(me("""{"userId":"u","role":"owner"}""").phamVi)
    }

    @Test fun choDuyetVaChuaCap() {
        assertTrue(me("""{"userId":"u","role":"staff","status":"cho_duyet"}""").manCho)
        val c = me("""{"userId":"u","role":"staff","phamVi":{"xem":"khong","trangThai":"chua_cap_quyen","ly_do":"chua_ro_bo_phan"}}""")
        assertTrue(c.chuaCapQuyen); assertTrue(c.loiNhacQuyen.startsWith("Tài khoản chưa rõ thuộc bộ phận"))
        val n = me("""{"userId":"u","role":"staff","phamVi":{"trangThai":"chua_cap_quyen","loiNhac":"  Nhờ chủ hệ thống nối hồ sơ.  "}}""")
        assertEquals("Nhờ chủ hệ thống nối hồ sơ.", n.loiNhacQuyen)
        assertTrue(me("""{"userId":"u","role":"staff","phamVi":{"trangThai":"chua_cap_quyen"}}""").loiNhacQuyen.startsWith("Tài khoản chưa được cấp quyền xem số"))
    }

    @Test fun thanhDuoiTheoMuc() {
        val nv = me("""{"userId":"u","role":"staff","phamVi":{"xem":"minh","boPhan":"sale","muc":["cua-toi","sale","tin-nhan"],"trangThai":"ok"}}""")
        assertEquals(listOf("Của tôi", "Sale", "Khác"), PhamViTab.barItems(nv).map { it.title })
        assertEquals(listOf("Của tôi", "Sale", "Tin nhắn", "Khác"), PhamViTab.barItems(nv, chat = true).map { it.title })
        val lead = me("""{"userId":"u","role":"staff","phamVi":{"xem":"team","boPhan":"sale","muc":["team","sale","van-don","tin-nhan"],"trangThai":"ok"}}""")
        assertEquals(listOf("Team", "Sale", "Vận đơn", "Khác"), PhamViTab.barItems(lead).map { it.title })
        assertTrue(lead.coCuaToi)
        // Không lặp tab, bỏ mục lạ, voucher không thành tab.
        assertEquals(listOf(MainTab.Overview, MainTab.Cskh), PhamViTab.tabs(listOf("cua-toi", "tong-quan", "cskh", "voucher", "la")))
        val owner = me("""{"userId":"u","role":"owner"}""")
        assertEquals(listOf("Tổng quan", "Sale", "CSKH", "MKT", "Vận đơn", "Khác"), PhamViTab.barItems(owner).map { it.title })
        // Xem tất cả (giám đốc): theo quyền trang, không theo muc.
        val gd = me("""{"userId":"u","role":"director","views":["compare","van-don"],"phamVi":{"xem":"tat_ca","muc":["tong-quan"]}}""")
        assertEquals(listOf("Tổng quan", "Sale", "CSKH", "Vận đơn", "Khác"), PhamViTab.barItems(gd).map { it.title })
        assertFalse(gd.coCuaToi)
    }

    @Test fun quyenTrangNhuWeb() {
        val s = me("""{"userId":"u","role":"staff","views":["calls"],"team":"sale"}""")
        assertTrue(s.canView("origin")); assertTrue(s.canView("cskh-overview")); assertFalse(s.canView("compare")); assertTrue(s.canView("security")); assertFalse(s.canView("config")); assertFalse(s.canView("recruit"))
        assertTrue(s.canSeeCskhTab)
        val pages = me("""{"userId":"u","role":"staff","views":["compare"],"pages":["van-don"]}""")
        assertFalse(pages.canView("compare")); assertTrue(pages.canView("van-don"))
        assertFalse(me("""{"userId":"u","role":"owner","status":"cho_duyet"}""").canView("overview"))
    }

    @Test fun khoaDoiKhiPhamViDoi() {
        val a = PhamVi(vaiTro = "leader", xem = "team", muc = listOf("team", "sale"), team = listOf(PhamVi.TeamRef("t1", null, null)))
        val b = a.copy(team = listOf(PhamVi.TeamRef("t2", null, null)))
        assertNotEquals(a.khoa, b.khoa); assertEquals(a.khoa, a.copy(loiNhac = "x").khoa)
    }
}
