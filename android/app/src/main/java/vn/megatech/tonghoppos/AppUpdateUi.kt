package vn.megatech.tonghoppos

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.Request
import java.io.File

/**
 * Báo bản mới (api.md của Tổ web tổng, 28/12): hỏi /api/app/android lúc mở app và khi quay lại app, cách nhau ít nhất 3 giờ.
 * Lỗi mạng thì bỏ qua, không khoá app. Tải tệp cài kèm cookie phiên, so sha256 rồi mới mở trình cài của Android.
 */
object AppUpdates {
    var info by mutableStateOf<AppUpdate?>(null)
        private set
    var busy by mutableStateOf(false)
        private set
    private var lastAt: Long? = null
    suspend fun check(force: Boolean = false) {
        val now = System.currentTimeMillis()
        if (!force && !AppUpdateLogic.due(lastAt, now)) return
        lastAt = now
        info = try { AppUpdate.from(Api.get(AppUpdateLogic.path(BuildConfig.VERSION_CODE))) }
            catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (_: Exception) { info }
    }
    fun reset() { info = null; lastAt = null }
    /** Tải tệp cài vào bộ nhớ đệm, so sha256, rồi mở trình cài. Bản thử số ảo không tải. */
    suspend fun install(ctx: android.content.Context) {
        val u = info ?: return
        if (busy) return
        if (Demo.role != null) { Notice.show("Bản thử số ảo không tải tệp cài."); return }
        busy = true
        try {
            val f = withContext(Dispatchers.IO) {
                val dir = File(ctx.cacheDir, "exports").apply { mkdirs() }
                val out = File(dir, "megatech-${u.maBan}.apk")
                val req = Request.Builder().url(Api.base + u.tai).header("User-Agent", "MEGATECH-Android/${BuildConfig.VERSION_NAME}").header("X-Megatech-Client", "android").header("X-Megatech-Device", Api.deviceName).build()
                Api.http.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) throw ApiError(if (res.code == 404) "Chưa có bản để tải." else "Máy chủ trả lỗi ${res.code}.", res.code)
                    out.outputStream().use { o -> res.body.byteStream().copyTo(o) }
                }
                // Tệp hỏng hoặc chép dở: không mở trình cài.
                if (AppUpdateLogic.sha256Hex(out.readBytes()) != u.sha256) { out.delete(); throw ApiError("Tệp tải về không khớp mã kiểm tra, thử lại.", 0) }
                out
            }
            val uri = FileProvider.getUriForFile(ctx, BuildConfig.APPLICATION_ID + ".files", f)
            AppLock.expectExternal()
            ctx.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { AppLock.finishExternal(); Notice.show(e.message ?: "Chưa tải được bản mới.", true) }
        finally { busy = false }
    }
}

/** Dải "Cập nhật" khi có bản mới (đầu tab Khác và đầu màn chính). */
@Composable fun AppUpdateBanner() {
    val u = AppUpdates.info
    if (!AppUpdateLogic.show(u, BuildConfig.VERSION_CODE) || u == null) return
    val ctx = LocalContext.current; val scope = rememberCoroutineScope()
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(if (u.batBuoc) C.bad.copy(alpha = .12f) else C.brandSoft).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(Icons.Filled.SystemUpdate, null, tint = if (u.batBuoc) C.bad else C.good); Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            T("Có bản mới ${u.tenBan}" + (AppUpdateLogic.sizeText(u.dungLuong)?.let { " · $it" } ?: ""), 14.sp, FontWeight.Bold)
            T(if (u.batBuoc) "Cần cập nhật để dùng tiếp." else u.ghiChu.firstOrNull() ?: "Bấm Cập nhật để tải và cài.", 12.sp, color = C.inkSoft, maxLines = 2)
        }
        Button({ scope.launch { AppUpdates.install(ctx) } }, enabled = !AppUpdates.busy, colors = ButtonDefaults.buttonColors(containerColor = C.brandDeep)) {
            T(if (AppUpdates.busy) "Đang tải…" else "Cập nhật", 13.sp, FontWeight.Bold, Color.White)
        }
    }
}
