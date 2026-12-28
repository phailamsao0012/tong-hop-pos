package vn.megatech.tonghoppos

import java.net.URI
import java.net.URLDecoder

// Đăng nhập Google trên Android (Đợt 1). Dùng lại đúng luồng máy chủ đã có cho app iPhone, không cần đường mới:
//  1. GET /api/auth/google/app?remember=1|0 (không theo chuyển hướng): máy chủ đặt cookie thp_google (nonce.state.@app1)
//     và trả Location tới Google có nonce, state.
//  2. Credential Manager lấy ID token Google với serverClientId = mã client web của máy chủ (GOOGLE_CLIENT_ID) và đúng nonce đó.
//  3. POST /api/auth/google { credential, state } kèm cookie thp_google: máy chủ trả { step: "app", redirect: "megatech://login?code=…" }
//     hoặc { step: "totp", challengeId }.
//  4. POST /api/auth/app-exchange { code } mở phiên như iPhone.
// Tệp thuần: bài kiểm JVM chạy được.

object GoogleLogic {
    data class Start(val nonce: String, val state: String)
    data class Redirect(val code: String?, val error: String?)

    private fun query(raw: String?): Map<String, String> = (raw ?: "").split('&').filter { '=' in it }.associate {
        val i = it.indexOf('=')
        URLDecoder.decode(it.substring(0, i), "UTF-8") to URLDecoder.decode(it.substring(i + 1), "UTF-8")
    }

    /** Đọc nonce, state trong Location tới accounts.google.com; Location là megatech://login?error=… thì trả lỗi đó. */
    fun parseStart(location: String?): Result<Start> {
        if (location.isNullOrBlank()) return Result.failure(IllegalStateException("Máy chủ chưa bật đăng nhập Google."))
        val uri = runCatching { URI(location) }.getOrNull() ?: return Result.failure(IllegalStateException("Máy chủ trả địa chỉ Google sai dạng."))
        if (uri.scheme == "megatech") {
            val r = parseRedirect(location)
            return Result.failure(IllegalStateException(r.error ?: "Máy chủ chưa bật đăng nhập Google."))
        }
        val q = query(uri.rawQuery)
        val nonce = q["nonce"]; val state = q["state"]
        if (uri.host != "accounts.google.com" || nonce.isNullOrEmpty() || state.isNullOrEmpty())
            return Result.failure(IllegalStateException("Máy chủ trả địa chỉ Google sai dạng."))
        return Result.success(Start(nonce, state))
    }

    /** megatech://login?code=… hoặc ?error=… */
    fun parseRedirect(url: String?): Redirect {
        val raw = url ?: return Redirect(null, "Google không trả về kết quả. Thử lại.")
        val i = raw.indexOf('?')
        val q = query(if (i >= 0) raw.substring(i + 1) else "")
        val code = q["code"]?.takeIf { it.isNotEmpty() }
        return Redirect(code, if (code == null) q["error"]?.takeIf { it.isNotEmpty() } ?: "Google không trả về kết quả. Thử lại." else null)
    }

    /** Giá trị cookie [name] trong các dòng Set-Cookie. */
    fun cookie(setCookies: List<String>, name: String): String? = setCookies.firstNotNullOfOrNull { line ->
        val first = line.substringBefore(';').trim()
        if (first.startsWith("$name=")) first.substring(name.length + 1).takeIf { it.isNotEmpty() } else null
    }

    /** Nút Google chỉ hiện khi bản dựng có mã client (BuildConfig.GOOGLE_SERVER_CLIENT_ID, mặc định rỗng). */
    fun enabled(clientId: String?): Boolean = !clientId.isNullOrBlank() && clientId.trim().endsWith(".apps.googleusercontent.com")
}
