package vn.megatech.tonghoppos

import org.json.JSONArray
import org.json.JSONObject

// Tệp thuần (không android.*, không compose): chạy được bài kiểm JVM. org.json có sẵn trong android.jar,
// bài kiểm thêm org.json:json (testImplementation).

/** Bọc JSON động: j["a"]["b"].d, j.list, j.s … trả giá trị mặc định khi thiếu, không bao giờ ném lỗi giải mã. */
class J(val v: Any?) {
    operator fun get(key: String): J = J((v as? JSONObject)?.opt(key).takeIf { it != JSONObject.NULL })
    operator fun get(i: Int): J = J((v as? JSONArray)?.opt(i).takeIf { it != JSONObject.NULL })
    val isNull get() = v == null || v == JSONObject.NULL
    val d: Double get() = when (v) { is Number -> v.toDouble(); is String -> v.toDoubleOrNull() ?: 0.0; is Boolean -> if (v) 1.0 else 0.0; else -> 0.0 }
    val dn: Double? get() = when (v) { is Number -> v.toDouble(); is String -> v.toDoubleOrNull(); else -> null }
    val i: Int get() = d.toInt()
    val s: String get() = when (v) { null -> ""; is String -> v; else -> v.toString() }
    val sn: String? get() = (v as? String)?.takeIf { it.isNotEmpty() } ?: (v as? Number)?.toString()
    val b: Boolean get() = v == true || (v as? Number)?.toInt() == 1
    /** Chỉ đúng khi là chuỗi (không đổi số thành chữ): dùng cho trường chữ của hợp đồng. */
    val str: String? get() = v as? String
    val bn: Boolean? get() = v as? Boolean
    val list: List<J> get() = (v as? JSONArray)?.let { a -> List(a.length()) { J(a.opt(it).takeIf { x -> x != JSONObject.NULL }) } } ?: emptyList()
    val keys: List<String> get() = (v as? JSONObject)?.keys()?.asSequence()?.toList() ?: emptyList()
    val strings: List<String> get() = list.map { it.s }
    val size: Int get() = (v as? JSONArray)?.length() ?: 0
    val isObject get() = v is JSONObject
    val isArray get() = v is JSONArray

    companion object {
        /** Đọc chuỗi JSON; sai dạng thì J(null). */
        fun parse(text: String): J = J(runCatching { org.json.JSONTokener(text).nextValue() }.getOrNull())
    }
}

/** Mã hoá giá trị trên đường dẫn như API.queryValue của iPhone: dấu cách là %20, giữ ~. */
object Q {
    fun enc(s: String): String = java.net.URLEncoder.encode(s, "UTF-8")
    fun value(s: String): String = enc(s).replace("+", "%20").replace("%7E", "~").replace("*", "%2A")
}

/** Lỗi trả về từ máy chủ (thông điệp tiếng Việt lấy từ trường "error"). */
class ApiError(message: String, val code: Int = 0) : Exception(message)

/** Câu báo lỗi tải ngắn gọn cho người dùng; null khi lượt tải bị hủy. */
internal fun loadErrorText(error: Throwable): String? = when (error) {
    is kotlinx.coroutines.CancellationException -> null
    is ApiError -> when (error.code) {
        401 -> "Phiên đã hết, đăng nhập lại"
        403 -> "Tài khoản chưa được xem phần này"
        429 -> "Thao tác quá nhanh, thử lại sau ít giây"
        in 500..599 -> "Máy chủ chậm, thử lại sau ít giây"
        else -> "Không tải được"
    }
    is java.net.SocketTimeoutException -> "Máy chủ chậm, thử lại sau ít giây"
    is java.net.UnknownHostException, is java.net.ConnectException, is java.net.NoRouteToHostException ->
        "Mất mạng, kiểm tra kết nối"
    else -> "Không tải được"
}
