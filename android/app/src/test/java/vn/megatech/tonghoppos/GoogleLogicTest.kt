package vn.megatech.tonghoppos

import org.junit.Assert.*
import org.junit.Test

class GoogleLogicTest {
    @Test fun docNonceState() {
        val s = GoogleLogic.parseStart("https://accounts.google.com/o/oauth2/v2/auth?client_id=x&redirect_uri=https%3A%2F%2Fa%2Flogin&response_type=id_token&scope=openid+email+profile&nonce=N1&state=S1&prompt=select_account").getOrThrow()
        assertEquals("N1", s.nonce); assertEquals("S1", s.state)
        assertEquals("Máy chủ chưa bật đăng nhập Google.", GoogleLogic.parseStart("megatech://login?error=M%C3%A1y+ch%E1%BB%A7+ch%C6%B0a+b%E1%BA%ADt+%C4%91%C4%83ng+nh%E1%BA%ADp+Google.").exceptionOrNull()?.message)
        assertTrue(GoogleLogic.parseStart("https://evil.example/?nonce=a&state=b").isFailure)
        assertTrue(GoogleLogic.parseStart(null).isFailure)
    }

    @Test fun docMaTraVe() {
        assertEquals("abc", GoogleLogic.parseRedirect("megatech://login?code=abc").code)
        val e = GoogleLogic.parseRedirect("megatech://login?error=T%C3%A0i+kho%E1%BA%A3n+%C4%91%C3%A3+kh%C3%B3a")
        assertNull(e.code); assertEquals("Tài khoản đã khóa", e.error)
        assertNotNull(GoogleLogic.parseRedirect("megatech://login").error)
    }

    @Test fun cookieVaNut() {
        assertEquals("n.s.@app1", GoogleLogic.cookie(listOf("a=1; Path=/", "thp_google=n.s.@app1; Path=/api/auth/google; HttpOnly"), "thp_google"))
        assertNull(GoogleLogic.cookie(listOf("thp_google=; Max-Age=0"), "thp_google"))
        assertFalse(GoogleLogic.enabled("")); assertFalse(GoogleLogic.enabled(null)); assertFalse(GoogleLogic.enabled("abc"))
        assertTrue(GoogleLogic.enabled("123-abc.apps.googleusercontent.com"))
    }
}
