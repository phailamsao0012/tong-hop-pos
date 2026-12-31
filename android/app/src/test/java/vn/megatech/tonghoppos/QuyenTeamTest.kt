package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test

class QuyenTeamTest {
    private fun me(json: String) = MeInfo.from(J.parse(json))!!
    private val lead = me("""{"userId":"u2","role":"lead","pages":["overview","van-don"],"phamVi":{"vaiTro":"leader","boPhan":"sale","xem":"team","team":[{"id":"t1","ten":"Team ảo","boPhan":"sale"}],"muc":["team","tong-quan","van-don"],"trangThai":"ok"}}""")
    private val nv = me("""{"userId":"u1","role":"staff","phamVi":{"vaiTro":"nhan_vien","boPhan":"sale","xem":"minh","muc":["cua-toi","sale"],"trangThai":"ok"}}""")
    private val gd = me("""{"userId":"u3","role":"director","pages":["overview"],"phamVi":{"vaiTro":"giam_doc","xem":"tat_ca","trangThai":"ok"}}""")
    private val cu = me("""{"userId":"u4","role":"owner"}""")

    @Test fun khongSoCongTy() {
        assertTrue(ChanQuyen.khongSoCongTy(lead)); assertTrue(ChanQuyen.khongSoCongTy(nv))
        assertFalse(ChanQuyen.khongSoCongTy(gd)); assertFalse(ChanQuyen.khongSoCongTy(cu)); assertFalse(ChanQuyen.khongSoCongTy(null))
        // Trang chủ không hỏi pancake-ref cho Leader dù có quyền trang Tổng quan.
        assertFalse(ChanQuyen.hoiRef(true, lead)); assertTrue(ChanQuyen.hoiRef(true, gd)); assertFalse(ChanQuyen.hoiRef(false, gd))
    }

    @Test fun loi403() {
        assertTrue(ChanQuyen.la403(ApiError("x", 403)))
        assertFalse(ChanQuyen.la403(ApiError("x", 500))); assertFalse(ChanQuyen.la403(java.net.SocketTimeoutException())); assertFalse(ChanQuyen.la403(null))
        assertEquals("Không có số cho tài khoản này", ChanQuyen.KHONG_CO_SO)
    }

    @Test fun chuTeam() {
        assertEquals("Team ảo · Tháng này · Mọi POS", PhamViChu.kem(lead.phamVi, "Tháng này · Mọi POS"))
        assertEquals("Mọi POS", PhamViChu.kem(gd.phamVi, "Mọi POS")); assertEquals("Mọi POS", PhamViChu.kem(null, "Mọi POS"))
        assertEquals("Team của bạn", PhamViChu.tenTeam(PhamVi(xem = "team", team = listOf(PhamVi.TeamRef("a", "A", null), PhamVi.TeamRef("b", "B", null)))))
        assertEquals("Team của bạn", PhamViChu.tenTeam(PhamVi(xem = "team", team = listOf(PhamVi.TeamRef("a", "  ", null)))))
        val gc = PhamViChu.vanDonGhiChu(lead.phamVi)!!
        assertTrue(gc.contains("Team ảo")); assertFalse(gc.lowercase().contains("doanh thu"))
        assertNull(PhamViChu.vanDonGhiChu(gd.phamVi)); assertNull(PhamViChu.vanDonGhiChu(nv.phamVi))
    }

    @Test fun top() {
        assertEquals("Xếp hạng trong team", PhamViChu.topTieuDe(true, true, "Sale"))
        assertEquals("Xếp hạng", PhamViChu.topTieuDe(true, false, "Sale"))
        assertEquals("Top Sale trong team", PhamViChu.topTieuDe(false, true, "Sale"))
        assertEquals("Top CSKH", PhamViChu.topTieuDe(false, false, "CSKH"))
        assertEquals("Tháng này · chỉ người trong Team ảo · mọi POS", PhamViChu.topPhamVi(false, true, "Team ảo", "mọi POS"))
        assertEquals("Tháng trước · POS A", PhamViChu.topPhamVi(true, false, "team", "POS A"))
        assertEquals(true, TopBao.from(J.parse("""{"boPhan":"sale","caBang":true,"trongTeam":true,"dong":[]}"""))?.trongTeam)
        assertNull(TopBao.from(J.parse("""{"boPhan":"sale","dong":[]}"""))?.trongTeam)
    }

    @Test fun vanDonTheoNguoi() {
        assertEquals("Cả team Sale", PhamViChu.vdTong("Sale", true)); assertEquals("Cả Sale", PhamViChu.vdTong("Sale", false))
        assertTrue(PhamViChu.vdTrong(true).contains("trong team")); assertEquals(VdctChu.TRONG, PhamViChu.vdTrong(false))
        // Vận đơn không gọi là bán hàng, chốt hay doanh thu.
        listOf(PhamViChu.vdTrong(true), PhamViChu.vdTong("CSKH", true)).forEach { s -> listOf("bán", "doanh thu", "chốt").forEach { assertFalse(s.lowercase().contains(it)) } }
    }

    @Test fun dongBoBanNhe() {
        assertEquals("/api/sync/pos?lite=1", ChanQuyen.syncPath(ChanQuyen.khongSoCongTy(lead)))
        assertEquals("/api/sync/pos", ChanQuyen.syncPath(ChanQuyen.khongSoCongTy(gd)))
        assertEquals("/api/sync/pos", ChanQuyen.syncPath(ChanQuyen.khongSoCongTy(null)))
        // Bản nhẹ không có records: không ghi "0 bản ghi".
        val lite = J.parse("""[{"posId":"p1","fetchedAt":null,"lastSyncAt":"2026-12-31T01:00:00Z","lastError":null,"status":"ok","backfillCursor":null}]""").list.first()
        assertEquals("", ChanQuyen.banGhi(lite["records"].dn)); assertEquals(0.0, lite["errors24h"].d, 0.0)
        assertEquals(" · 12 bản ghi", ChanQuyen.banGhi(12.0))
    }

    @Test fun tongQuan() {
        assertEquals(listOf("sale", "vandon"), TongQuanPhamVi.boPhan(lead)); assertEquals(TongQuanPhamVi.TAT_CA, TongQuanPhamVi.boPhan(gd))
        assertEquals("Team ảo · Sale và Vận đơn", TongQuanPhamVi.tieuDe(lead)); assertEquals("4 bộ phận", TongQuanPhamVi.tieuDe(gd)); assertEquals("4 bộ phận", TongQuanPhamVi.tieuDe(null))
        assertEquals("Sale, CSKH và Vận đơn", TongQuanPhamVi.tenDs(listOf("sale", "cskh", "vandon")))
        assertEquals("Bộ phận", TongQuanPhamVi.nhanDoan(lead)); assertEquals("Bốn bộ phận", TongQuanPhamVi.nhanDoan(gd))
        assertEquals("Tiến độ tháng, Sale (team)", TongQuanPhamVi.tienDo(lead)); assertEquals("Tiến độ tháng, ba bộ phận", TongQuanPhamVi.tienDo(gd))
        val cskhAll = me("""{"userId":"u5","role":"lead","phamVi":{"xem":"team","boPhan":"tat_ca","team":[],"trangThai":"ok"}}""")
        assertEquals(listOf("sale", "cskh", "vandon"), TongQuanPhamVi.boPhan(cskhAll)); assertEquals("Team của bạn · Sale, CSKH và Vận đơn", TongQuanPhamVi.tieuDe(cskhAll))
    }
}
