package vn.megatech.tonghoppos

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import org.json.JSONTokener
import java.util.concurrent.TimeUnit

/** Lỗi máy chủ chat. needRules: phải đồng ý nội quy trước; unavailable: máy chủ chưa mở Tin nhắn (404). */
class ChatError(message: String, val code: Int = 0, val needRules: Boolean = false, val unavailable: Boolean = false) : Exception(message)

/**
 * Nối máy chủ chat (ChatLive.swift): vé 1 giờ lấy ở web tổng POST /api/chat/ve (phiên đăng nhập) → REST Bearer tới chatUrl,
 * WebSocket wsUrl?token=. Bản số ảo không bao giờ gọi tới đây (ChatStore dùng DemoChat).
 */
object ChatTransport {
    private var ticket: ChatTicket? = null
    private val ws = Api.http.newBuilder().pingInterval(25, TimeUnit.SECONDS).readTimeout(0, TimeUnit.SECONDS).build()
    private var socket: WebSocket? = null

    private fun guard() { if (Demo.role != null) throw ChatError("Bản thử số ảo không nối máy chủ chat.") }

    /** Lấy vé (còn dưới 10 phút thì lấy mới). Web tổng chưa có đường vé (404/405) thì báo Tin nhắn chưa mở. */
    suspend fun ensureTicket(force: Boolean = false): ChatTicket {
        guard()
        val now = System.currentTimeMillis()
        ticket?.let { if (!force && it.expiresAtMs - now > 600_000) return it }
        val j = try { Api.send(ChatPaths.TICKET, "POST", emptyMap()) } catch (e: ApiError) {
            if (e.code == 404 || e.code == 405) throw ChatError("Tin nhắn nội bộ chưa được mở trên máy chủ này.", 404, unavailable = true)
            throw e
        }
        val t = ChatWire.ticket(j, now) ?: throw ChatError("Tin nhắn nội bộ chưa được mở trên máy chủ này.", 404, unavailable = true)
        ticket = t
        return t
    }

    private fun Request.Builder.auth(t: ChatTicket) = header("Authorization", "Bearer ${t.token}").header("Accept", "application/json")
        .header("User-Agent", "MEGATECH-Android/${BuildConfig.VERSION_NAME}")

    private fun read(res: Response): J {
        val text = res.body.string()
        val parsed = runCatching { JSONTokener(text).nextValue() }.getOrNull()
        val code = res.code
        if (code in 300..399 || code == 404) throw ChatError("Máy chủ chat chưa mở đường dẫn này.", 404, unavailable = true)
        if (code !in 200..299) {
            val o = parsed as? JSONObject
            if (o?.optBoolean("needRules") == true) throw ChatError("Cần đồng ý nội quy nhắn tin.", code, needRules = true)
            throw ChatError(o?.optString("error")?.takeIf { it.isNotEmpty() } ?: "Máy chủ chat trả lỗi $code.", code)
        }
        return J(parsed)
    }

    /** REST tới máy chủ chat, Bearer vé; 401 thì lấy vé mới một lần. */
    suspend fun call(method: String, path: String, body: Map<String, Any?>? = null, retry: Boolean = true): J {
        val t = ensureTicket()
        val res = withContext(Dispatchers.IO) {
            val rb = body?.let { Api.toJson(it).toString().toRequestBody("application/json".toMediaType()) }
            val req = Request.Builder().url(ChatPaths.join(t.chatUrl, path)).auth(t)
                .method(method, if (method == "GET") null else (rb ?: if (method == "DELETE") null else "{}".toRequestBody("application/json".toMediaType()))).build()
            Api.http.newBuilder().followRedirects(false).build().newCall(req).execute().use { r ->
                if (r.code == 401 && retry) null else read(r)
            }
        }
        if (res == null) { ensureTicket(force = true); return call(method, path, body, retry = false) }
        return res
    }
    suspend fun get(path: String) = call("GET", path)
    suspend fun post(path: String, body: Map<String, Any?> = emptyMap()) = call("POST", path, body)
    suspend fun delete(path: String) = call("DELETE", path)

    /** Tải tệp / ảnh lên (multipart: kind, file, thumb), trả fileId. */
    suspend fun upload(bytes: ByteArray, name: String, mime: String, kind: String, thumb: ByteArray?): String {
        val t = ensureTicket()
        return withContext(Dispatchers.IO) {
            val mb = MultipartBody.Builder().setType(MultipartBody.FORM)
                .addFormDataPart("kind", kind)
                .addFormDataPart("file", name.replace("\"", ""), bytes.toRequestBody(mime.toMediaType()))
            if (thumb != null) mb.addFormDataPart("thumb", "nho.jpg", thumb.toRequestBody("image/jpeg".toMediaType()))
            val req = Request.Builder().url(ChatPaths.join(t.chatUrl, ChatPaths.UPLOAD)).auth(t).post(mb.build()).build()
            Api.http.newCall(req).execute().use { r ->
                if (r.code == 413) throw ChatError("Tệp quá lớn.", 413)
                read(r)["fileId"].str ?: throw ChatError("Chưa tải tệp lên được.")
            }
        }
    }

    /** Ảnh / tệp trên máy chủ chat (cần Bearer). Lỗi thì null. */
    suspend fun file(fileId: String, small: Boolean): ByteArray? = try {
        val t = ensureTicket()
        withContext(Dispatchers.IO) {
            Api.http.newCall(Request.Builder().url(ChatPaths.join(t.chatUrl, ChatPaths.file(fileId, small))).auth(t).build()).execute().use { r ->
                if (r.code == 200) r.body.bytes() else null
            }
        }
    } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (_: Exception) { null }

    /** WebSocket: sự kiện JSON đẩy vào [onEvent]; đứt thì báo {"t":"mat-ket-noi"} (kho chat tự nối lại). */
    suspend fun connect(onEvent: (JSONObject) -> Unit) {
        if (socket != null) return
        val t = ensureTicket()
        if (t.wsUrl.isEmpty()) return
        val req = Request.Builder().url(ChatPaths.ws(t.wsUrl, t.token)).header("Authorization", "Bearer ${t.token}").build()
        socket = ws.newWebSocket(req, object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) {
                val o = runCatching { JSONObject(text) }.getOrNull() ?: return
                if (o.optString("t") == "het-ve") { ticket = null; webSocket.close(1000, null); return }
                onEvent(o)
            }
            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) { if (socket === webSocket) { socket = null; onEvent(JSONObject().put("t", "mat-ket-noi")) } }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) { if (socket === webSocket) { socket = null; onEvent(JSONObject().put("t", "mat-ket-noi")) } }
        })
    }
    val connected get() = socket != null
    fun send(obj: Map<String, Any?>) { socket?.send(Api.toJson(obj).toString()) }
    fun disconnect() { socket?.close(1000, null); socket = null }
    fun reset() { disconnect(); ticket = null }
}
