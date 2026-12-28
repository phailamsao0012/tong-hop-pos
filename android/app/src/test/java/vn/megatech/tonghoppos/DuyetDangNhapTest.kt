package vn.megatech.tonghoppos

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.time.Instant
import java.time.LocalDate

class DuyetDangNhapTest {
    private val day = LocalDate.of(2026, 12, 28)

    @Test fun maQr() {
        assertEquals("abc123", DuyetDangNhap.qrId("https://web.test/qr/abc123"))
        assertEquals("ab-c_12", DuyetDangNhap.qrId("https://web.test/qr/ab-c_12?x=1"))
        assertNull(DuyetDangNhap.qrId("https://web.test/qr/abc")) // dưới 6 ký tự
        assertNull(DuyetDangNhap.qrId("AO-QT-TOT001")); assertNull(DuyetDangNhap.qrId("https://web.test/qr/"))
        assertEquals("abcdef", DuyetDangNhap.qrId("x/qr/abcdefé"))
    }

    @Test fun chuVaHan() {
        val now = Instant.parse("2026-12-28T03:00:00Z")
        val y = DuyetYeuCau.from(J.parse(DemoDot4.duyetItem("ao-qr-123456", now).toString()))!!
        assertTrue(y.laQr); assertEquals(listOf(14, 27, 63), y.choices)
        assertEquals("Đăng nhập trên máy tính?", DuyetDangNhap.tieuDe(y))
        assertEquals("Có người đang đăng nhập?", DuyetDangNhap.tieuDe(y.copy(kind = "approve")))
        assertEquals("Hà Nội · IP 10.0.0.1 · vừa xong", DuyetDangNhap.dongPhu(y, "vừa xong"))
        assertEquals(120L, DuyetDangNhap.conLai(y, now)); assertEquals("Còn 2 phút 0 giây", DuyetDangNhap.demNguoc(120)); assertEquals("Còn 9 giây", DuyetDangNhap.demNguoc(9))
        assertFalse(DuyetDangNhap.hetHan(y, now)); assertTrue(DuyetDangNhap.hetHan(y, now.plusSeconds(500)))
        assertNull(DuyetDangNhap.conLai(y.copy(expiresAt = null), now)); assertFalse(DuyetDangNhap.hetHan(y.copy(expiresAt = null), now))
        assertTrue(DuyetDangNhap.xacNhanDuoc(27, false, false)); assertFalse(DuyetDangNhap.xacNhanDuoc(null, false, false))
        assertFalse(DuyetDangNhap.xacNhanDuoc(27, true, false)); assertFalse(DuyetDangNhap.xacNhanDuoc(27, false, true))
        assertNull(DuyetYeuCau.from(J.parse("{}")))
    }

    @Test fun soAoQuyetDinh() {
        fun post(n: Int?, approve: Boolean) = J.parse(DemoData.respond("owner", "/api/auth/approvals", "POST", day,
            JSONObject().put("id", "ao-qr-123456").put("number", n ?: JSONObject.NULL).put("decision", if (approve) "approve" else "deny")).body)["status"].str
        assertEquals(DuyetKetQua(true, "Đã cho máy tính đăng nhập"), DuyetDangNhap.ketQua(post(27, true)))
        assertFalse(DuyetDangNhap.ketQua(post(14, true)).ok); assertTrue(DuyetDangNhap.ketQua(post(14, true)).cau.startsWith("Sai số"))
        assertEquals("denied", post(null, false))
        assertEquals(0, J.parse(DemoData.respond("owner", "/api/auth/approvals", "GET", day).body)["items"].size)
        assertEquals(404, DemoData.respond("owner", "/api/auth/approvals?id=khac123", "GET", day).code)
        assertEquals("ao-qr-123456", J.parse(DemoData.respond("owner", "/api/auth/approvals?id=ao-qr-123456", "GET", day).body)["item"]["id"].str)
    }
}
