package vn.megatech.tonghoppos

import android.app.Activity
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.CookieJar
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject

/**
 * Đăng nhập Google bằng Credential Manager (Đợt 1). Luồng máy chủ xem GoogleLogic.kt: dùng lại đúng đường của app iPhone
 * (/api/auth/google/app → /api/auth/google → /api/auth/app-exchange), không cần đường mới.
 * Mã client lấy từ BuildConfig.GOOGLE_SERVER_CLIENT_ID (mặc định rỗng → ẩn nút). Không tự đặt mã.
 * Cần bên Google Cloud: một "Android client" (tên gói + SHA-1 khoá ký) cùng dự án với mã client web của máy chủ.
 */
object GoogleLogin {
    val enabled: Boolean get() = GoogleLogic.enabled(BuildConfig.GOOGLE_SERVER_CLIENT_ID) && Demo.role == null

    /** Không gửi cookie phiên: chỉ cookie thp_google của lượt này (tự gắn tay), không theo chuyển hướng. */
    private val plain by lazy { Api.http.newBuilder().cookieJar(CookieJar.NO_COOKIES).followRedirects(false).followSslRedirects(false).build() }

    private fun base(path: String) = Request.Builder().url(Api.base + path).header("Accept", "application/json")
        .header("User-Agent", "MEGATECH-Android/${BuildConfig.VERSION_NAME}").header("X-Megatech-Client", "android").header("X-Megatech-Device", Api.deviceName)

    /**
     * Trả bước đăng nhập như /api/auth/login: {step:"done"} (đã có phiên), {step:"totp", challengeId} …;
     * null khi người dùng tự hủy. Lỗi ném ApiError với câu tiếng Việt.
     */
    suspend fun signIn(act: Activity, remember: Boolean): J? {
        // 1. Lấy nonce, state và cookie thp_google từ máy chủ.
        val (start, cookie) = withContext(Dispatchers.IO) {
            plain.newCall(base("/api/auth/google/app?remember=${if (remember) 1 else 0}").get().build()).execute().use { res ->
                if (res.code == 404) throw ApiError("Máy chủ chưa bật Đăng nhập bằng Google cho app.", 404)
                val st = GoogleLogic.parseStart(res.header("Location")).getOrElse { throw ApiError(it.message ?: "Máy chủ chưa bật đăng nhập Google.") }
                val c = GoogleLogic.cookie(res.headers("Set-Cookie"), "thp_google") ?: throw ApiError("Máy chủ chưa trả phiên chọn tài khoản Google.")
                st to c
            }
        }
        // 2. Chọn tài khoản Google trên máy, lấy ID token có đúng nonce máy chủ vừa phát.
        val token = try {
            val option = GetSignInWithGoogleOption.Builder(BuildConfig.GOOGLE_SERVER_CLIENT_ID.trim()).setNonce(start.nonce).build()
            val result = CredentialManager.create(act).getCredential(act, GetCredentialRequest.Builder().addCredentialOption(option).build())
            val c = result.credential
            if (c is CustomCredential && c.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) GoogleIdTokenCredential.createFrom(c.data).idToken
            else throw ApiError("Google không trả mã đăng nhập. Thử lại.")
        } catch (e: GetCredentialCancellationException) { return null }
        catch (e: NoCredentialException) { throw ApiError("Máy chưa có tài khoản Google nào. Thêm tài khoản trong Cài đặt rồi thử lại.") }
        catch (e: GetCredentialException) { throw ApiError("Google không xác nhận được: ${e.message ?: e.type}") }
        // 3. Gửi ID token cho máy chủ kèm cookie thp_google.
        val step = withContext(Dispatchers.IO) {
            val body = JSONObject().put("credential", token).put("state", start.state).toString().toRequestBody("application/json".toMediaType())
            plain.newCall(base("/api/auth/google").header("Cookie", "thp_google=$cookie").post(body).build()).execute().use { res ->
                val j = J.parse(res.body.string())
                if (!res.isSuccessful) throw ApiError(j["error"].sn ?: "Máy chủ trả lỗi ${res.code}.", res.code)
                j
            }
        }
        return finish(step)
    }

    /** Bước "app" (megatech://login?code=…) đổi mã lấy phiên; bước khác (totp…) trả nguyên cho màn đăng nhập. */
    suspend fun finish(step: J): J {
        if (step["step"].s != "app") return step
        val r = GoogleLogic.parseRedirect(step["redirect"].sn)
        val code = r.code ?: throw ApiError(r.error ?: "Google không trả về kết quả. Thử lại.")
        return Api.appExchange(code)
    }
}
